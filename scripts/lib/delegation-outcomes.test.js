"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { runConfigure } = require("../configure/cli.js");
const { delegationOutcome } = require("./delegation-outcomes.js");
const { citedCoverage } = require("./idd-facts.js");
const { nextForChange, statusOf } = require("./idd-next.js");
const { recordIntent, recordSignal } = require("./idd-record.js");
const { buildCandidate, startTrustReview, recordTrustFindings, settleReviewFreshness, correctTrustReview, validateTrustCorrection } = require("./idd-review.js");

function pendingReview() {
  const intent = recordIntent(null, { change: "sample", kind: "feature", summary: "Check access.",
    acceptance: "Check the policy.", coverage: citedCoverage() });
  const { state } = recordSignal(intent.state, { id: "security-boundary", reason: "policy", source: "diff" });
  const candidate = buildCandidate({ baseTree: "a".repeat(40), candidateTree: "b".repeat(40),
    numstat: [{ path: "a.js", added: 5, deleted: 1 }], baseBlobs: new Map(), candidateBlobs: new Map([["a.js", "c".repeat(40)]]) });
  const started = startTrustReview(state, { candidate });
  const result = { request_digest: started.request.request_digest, reviewed: [{ path: "a.js", cites: ["a.js:1"] }], findings: [] };
  return { state: started.state, result };
}

const unknown = { stage: "unknown", process: "unknown", cause: "unknown", result: "unknown", evidence: "pending" };
const targets = ["claude", "codex", "antigravity", "cursor", "opencode", "github-copilot", "vscode"];

for (const target of targets) {
  test(target + " ships the same delegation contract without granting approval", t => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-outcome-"));
    t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
    const build = runConfigure({ sourceDir: path.resolve(__dirname, "../.."), target, outDir, validate: false });
    assert.equal(build.exitCode, 0);
    const { delegationOutcome: project } = require(path.join(outDir, "scripts/lib/delegation-outcomes.js"));
    const { state, result } = pendingReview();
    const before = structuredClone(state);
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
    const validated = validateTrustCorrection(corrected.state, { result: answer, recordedAt, lineCount });
    assert.deepEqual(nextForChange(validated.state).review_outcome, { ...unknown, evidence });
  }
});
