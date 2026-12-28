"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { runConfigure } = require("../configure/cli.js");
const { delegationOutcome, reconcileDelegation } = require("./delegation-outcomes.js");
const { buildReceipt } = require("./review-receipt.js");
const { citedCoverage } = require("./idd-facts.js");
const { nextForChange, nextForProject, reconcileNext, statusOf } = require("./idd-next.js");
const { recordGate, recordIntent, recordPlan, recordSignal } = require("./idd-record.js");
const { buildCandidate, startTrustReview, recordTrustFindings, settleReviewFreshness, correctTrustReview, validateTrustCorrection } = require("./idd-review.js");

function pendingReview() {
  const intent = recordIntent(null, { change: "sample", kind: "feature", summary: "Check access.",
    acceptance: "Check the policy.", coverage: citedCoverage().map(entry =>
      entry.category === "inputs" ? { category: "inputs", question: "Check every request?" } : entry) });
  const answered = recordGate(intent.state, { id: "open-facts", action: "resolve", answer: "Yes.", source: "user" });
  const { state } = recordSignal(answered.state, { id: "security-boundary", reason: "policy", source: "diff" });
  const candidate = buildCandidate({ baseTree: "a".repeat(40), candidateTree: "b".repeat(40),
    numstat: [{ path: "a.js", added: 5, deleted: 1 }], baseBlobs: new Map(), candidateBlobs: new Map([["a.js", "c".repeat(40)]]) });
  const started = startTrustReview(state, { candidate });
  const result = { request_digest: started.request.request_digest, reviewed: [{ path: "a.js", cites: ["a.js:1"] }], findings: [] };
  return { state: started.state, result };
}

const unknown = { stage: "unknown", process: "unknown", cause: "unknown", result: "unknown", evidence: "pending" };
const targets = ["claude", "codex", "antigravity", "cursor", "opencode", "github-copilot", "vscode"];

const workspace = { tree: () => "b".repeat(40), receiptFor: () => null, lineCounter: () => () => 5 };
const denied = { exclusive: true, process: "denied", stage: "launch", cause: "permission-denied" };

test("only a confirmed pre-launch failure permits the existing fallback", () => {
  const project = nextForProject([], { delegation: "auto" });
  const explorer = { ...denied, role: "idd-explorer" };
  const reading = reconcileNext(project, null, explorer);
  assert.equal(reading.recovery.action, "fallback");
  assert.equal(reading.next_step.action, "open-change");
  assert.equal(reading.delegation, undefined);
  const worker = { ...denied, role: "idd-worker", change: "sample" };
  const intent = recordIntent(null, { change: worker.change, kind: "bug", summary: "Fix dispatch.",
    acceptance: "Resume locally.", noOpenFacts: true, basis: "The contract defines recovery." });
  const { state } = recordPlan(intent.state, { paths: ["src/a.js"] });
  const next = nextForChange(state, { delegation: "auto" });
  assert.equal(next.delegation.agent, worker.role);
  const local = reconcileNext(next, state, worker);
  assert.equal(local.recovery.action, "fallback");
  assert.equal(local.delegation, undefined);
  assert.deepEqual(local.next_step, next.next_step);
  for (const change of [{ exclusive: false }, { exclusive: undefined }, { stage: "execution" }, { change: "other" },
    { process: "timed-out" }, { process: "running" }, { process: "unknown" }, { stage: undefined }]) {
    const view = reconcileNext(next, state, { ...worker, ...change });
    assert.equal(view.recovery.action, "blocked");
    assert.equal(view.next_step.command, null);
    assert.equal(view.delegation, undefined);
  }
});

test("a denial is not permission to repeat a review or bypass a pause or gate", () => {
  const { state, result } = pendingReview();
  const observation = { ...denied, role: "review-trust", change: state.change, request_digest: result.request_digest,
    first_dispatch: true, authorized: true };
  const resume = (fields, context = workspace) => reconcileNext(nextForChange(state), state, { ...observation, ...fields }, context);
  assert.match(nextForChange(state).next_step.command, /next .*--reconcile/);
  assert.equal(resume({}).recovery.action, "first-dispatch");
  for (const fields of [{ first_dispatch: false }, { authorized: undefined }, { exclusive: false }, { request_digest: "old" },
    { role: "review-correction" }, { stage: "execution" }, { cause: "timeout" }, { exit_code: 0 }, { partial: true }]) {
    const view = resume(fields);
    assert.equal(view.recovery.action, "blocked");
    assert.equal(view.next_step.command, null);
    assert.equal(view.delegation, undefined);
  }
  assert.equal(resume({}, { ...workspace, receiptFor: () => buildReceipt({ agent: observation.role, result }) }).recovery.action, "blocked");
  state.pause_reason = "Wait";
  assert.equal(resume({}).next_step.action, "paused");
  delete state.pause_reason;
  state.gates.push({ id: "review-limit", status: "open" });
  assert.equal(resume({}).next_step.action, "resolve-gate");
});

test("recovery checks the actual reply, receipt, candidate and coverage without recording", () => {
  const { state, result } = pendingReview();
  const before = structuredClone(state);
  const complete = { role: "review-trust", change: state.change, stage: "result", process: "completed", exclusive: true,
    request_digest: result.request_digest, output: JSON.stringify(result) };
  const receipt = buildReceipt({ agent: complete.role, result });
  const inspect = (fields, context) => reconcileDelegation(state, { ...complete, ...fields }, { ...workspace, ...context });
  assert.equal(inspect({}, { receiptFor: () => receipt }).action, "record");
  assert.equal(inspect({}, { receiptFor: () => ({ ...receipt, result_digest: "different" }) }).action, "blocked");
  assert.equal(inspect({}, { tree: () => "d".repeat(40) }).action, "blocked");
  for (const fields of [{ exclusive: false }, { partial: true }, { process: "failed" }, { stage: "launch" },
    { process: "timed-out" }, { cause: "timeout" }, { output: "private details" }, { output: "" }, { output: undefined },
    { output: JSON.stringify({ ...result, request_digest: "sha256:" + "1".repeat(64) }) },
    { output: JSON.stringify({ ...result, reviewed: [{ path: "a.js", cites: ["a.js:6"] }] }) }]) {
    assert.equal(inspect(fields).action, "blocked");
  }
  assert.deepEqual(state, before);
});

for (const target of targets) {
  test(target + " ships the same delegation contract without granting approval", t => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-outcome-"));
    t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
    const build = runConfigure({ sourceDir: path.resolve(__dirname, "../.."), target, outDir, validate: false });
    assert.equal(build.exitCode, 0);
    const { delegationOutcome: project } = require(path.join(outDir, "scripts/lib/delegation-outcomes.js"));
    const { state, result } = pendingReview();
    const before = structuredClone(state);
    const { reconcileDelegation: recover } = require(path.join(outDir, "scripts/lib/delegation-outcomes.js"));
    assert.equal(recover(state, { ...denied, change: state.change, role: "review-trust", authorized: true,
      first_dispatch: true, request_digest: result.request_digest }, workspace).action, "first-dispatch");
    const success = { stage: "result", exit_code: 0 };
    const corpus = [
      [{ stage: "preflight", process: "not-started", cause: "stdin" }, { stage: "preflight", process: "not-started", cause: "stdin" }],
      [{ stage: "launch", process: "denied", cause: "permission-denied" }, { stage: "launch", process: "denied", cause: "permission-denied" }],
      [{ stage: "execution", process: "running" }, { stage: "execution", process: "running" }],
      [{ ...success, partial: true, output: "Pending: expiry" }, { stage: "result", process: "completed", result: "incomplete", cause: "partial-coverage" }],
      [{ ...success, output: JSON.stringify(result) }, { stage: "result", process: "completed", result: "complete" }],
      [{ ...success, output: " " }, { stage: "result", process: "completed", result: "absent", cause: "empty-result" }],
      [{ ...success, output: "{" }, { stage: "result", process: "completed", result: "invalid", cause: "malformed-result" }],
      [{ exit_code: 0, receipt: true }, { process: "completed" }],
      [{ exit_code: 2 }, { process: "failed" }],
      [{ stage: "execution", process: "timed-out", cause: "timeout" }, { stage: "execution", process: "timed-out", cause: "timeout" }],
      [{ stage: "execution", cause: "interrupted" }, { stage: "execution", cause: "interrupted" }],
      [{ stage: "private details", cause: "private details", process: "ok", evidence: "recorded", approved: true }, {}],
    ];
    for (const [observation, expected] of corpus) {
      assert.deepEqual(project({ role: "review-trust", ...observation }, state), { ...unknown, ...expected });
    }
    assert.deepEqual(state, before);
    assert.deepEqual(require(path.join(outDir, "scripts/lib/idd-next.js")).nextForChange(state).review_outcome, unknown);
  });
}

test("unobserved, incomplete and structurally valid replies have no evidence of their own", () => {
  assert.deepEqual(delegationOutcome(), { ...unknown, evidence: "unknown" });
  assert.equal(delegationOutcome({ role: "review-correction", partial: true }).result, "incomplete");
  const worker = delegationOutcome({ role: "idd-worker", output: "status: built\nnext: close\nfiles: none\nrisks: none" });
  assert.deepEqual(worker, { ...unknown, result: "complete", evidence: "unknown" });
});

test("next and status project legacy IDD evidence for the current candidate only", () => {
  const { state, result } = pendingReview();
  const before = structuredClone(state);
  assert.deepEqual(nextForChange(state).review_outcome, unknown);
  assert.deepEqual(statusOf([state]).changes[0].review_outcome, unknown);
  assert.deepEqual(state, before);
  const approved = recordTrustFindings(state, { result, recordedAt: "2026-12-20T00:00:00Z", lineCount: () => 5 }).state;
  const entry = approved.evidence.at(-1);
  delete entry.detail.attestation;
  const recorded = { ...unknown, evidence: "recorded" };
  assert.deepEqual(nextForChange(approved).review_outcome, recorded);
  assert.deepEqual(statusOf([approved]).changes[0].review_outcome, recorded);
  const stale = settleReviewFreshness(approved, { reviewedChanged: true });
  assert.deepEqual(nextForChange(stale).review_outcome, unknown);
  entry.detail.candidate_tree = "e".repeat(40);
  assert.equal(nextForChange(approved).review_outcome.evidence, "unknown");
});

test("frozen blockers and their validation each consume only their own request", () => {
  const { state, result } = pendingReview();
  const recordedAt = "2026-12-20T00:00:00Z";
  const lineCount = () => 5;
  result.findings.push({ severity: "BLOCKER", location: "a.js:1", summary: "Deny access", acceptance_criteria: "Check access" });
  const frozen = recordTrustFindings(state, { result, recordedAt, lineCount }).state;
  const observation = { role: "review-trust", change: state.change, request_digest: result.request_digest,
    stage: "registration", process: "completed", exclusive: true, output: JSON.stringify(result) };
  const after = reconcileNext(nextForChange(frozen), frozen, observation, workspace);
  assert.equal(after.recovery.action, "already-recorded");
  assert.match(after.next_step.command, /review correct/);
  const tree = "d".repeat(40);
  const corrected = correctTrustReview(frozen, { changes: [{ path: "a.js", added: 1, deleted: 1 }],
    candidateTree: tree, diffHash: "sha256:" + "9".repeat(64), recordedAt });
  const answer = { request_digest: corrected.validate.request_digest, reviewed: result.reviewed,
    outcomes: corrected.validate.finding_ids.map(id => ({ id, status: "resolved" })), regression: { detected: false, evidence: ["a.js:1"] } };
  const resume = current => reconcileDelegation(current, { ...observation, role: "review-correction",
    request_digest: answer.request_digest, output: JSON.stringify(answer) }, { ...workspace, tree: () => tree });
  assert.equal(reconcileDelegation(corrected.state, observation, workspace).action, "blocked");
  assert.equal(resume(corrected.state).action, "validate");
  const validated = validateTrustCorrection(corrected.state, { result: answer, recordedAt, lineCount });
  assert.equal(resume(validated.state).action, "already-recorded");
});

test("a pending or failed advisory correction cannot use the original approval", () => {
  const { state, result } = pendingReview();
  const recordedAt = "2026-12-20T00:00:00Z";
  const lineCount = () => 5;
  result.findings.push({ severity: "SUGGESTION", summary: "Add a name", acceptance_criteria: "Use a constant" });
  const approved = recordTrustFindings(state, { result, recordedAt, lineCount }).state;
  const corrected = correctTrustReview(approved, { changes: [{ path: "a.js", added: 1, deleted: 1 }],
    candidateTree: "d".repeat(40), diffHash: "sha256:" + "9".repeat(64), recordedAt });
  assert.deepEqual(nextForChange(corrected.state).review_outcome, unknown);
  for (const [status, evidence] of [["unresolved", "rejected"], ["resolved", "recorded"]]) {
    const answer = { request_digest: corrected.validate.request_digest, reviewed: result.reviewed,
      outcomes: corrected.validate.finding_ids.map(id => ({ id, status })), regression: { detected: false, evidence: ["a.js:1"] } };
    const resume = current => reconcileDelegation(current, { role: "review-correction", change: state.change,
      request_digest: answer.request_digest, stage: "result", process: "completed", exclusive: true,
      output: JSON.stringify(answer) }, { ...workspace, tree: () => "d".repeat(40) });
    assert.equal(resume(corrected.state).action, "validate");
    const validated = validateTrustCorrection(corrected.state, { result: answer, recordedAt, lineCount });
    assert.equal(resume(validated.state).action, "already-recorded");
    assert.deepEqual(nextForChange(validated.state).review_outcome, { ...unknown, evidence });
  }
});
