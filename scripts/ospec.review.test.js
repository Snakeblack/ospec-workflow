"use strict";

// End-to-end contract of the ospec CLI, run as a child process against a
// temporary project root: the trust review on the bounded review lineage
// (E1.4 b2) and the files it keeps watching (E1.50). The helpers the parts
// share are in scripts/lib/test-support/ospec-cli.js.

const test = require("node:test");
const assert = require("node:assert");
const {
  ospec,
  ospecWith,
  assertGateStep,
  writeFile,
  stateOf,
  openRotation,
  review,
  BLOCKER,
  answer,
  recordAnswer,
} = require("./lib/test-support/ospec-cli.js");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { saveUserProfile } = require("./lib/user-profiles.js");

// E1.4 (b2): the trust review on the bounded review lineage (REQ-idd-016).

test("reconciliation preserves work and offers a complete result only until registration", t => {
  const root = openRotation(t);
  const change = "rotate-tokens";
  const before = stateOf(root, change);
  const reconcile = (observation, ...args) => ospec(root, "next", "--change", change, "--json",
    "--reconcile", JSON.stringify({ change, exclusive: true, ...observation }), ...args).json;
  const worker = { role: "idd-worker", stage: "execution", process: "failed", cause: "interrupted" };
  const interrupted = reconcile(worker);
  assert.strictEqual(interrupted.recovery.action, "inspect-work");
  assert.ok(interrupted.recovery.paths.includes("src/auth/tokens.js"));
  assert.deepStrictEqual(interrupted.recovery.evidence_ids, before.evidence.map(entry => entry.id));
  assert.strictEqual(fs.readFileSync(path.join(root, "src/pages.txt"), "utf8"), "2");
  assert.deepStrictEqual(stateOf(root, change), before);

  const result = answer(root);
  const request = { role: "review-trust", request_digest: JSON.parse(result).request_digest };
  const pending = stateOf(root, change);
  const denied = { ...request, stage: "launch", process: "denied", first_dispatch: true, authorized: true };
  assert.strictEqual(reconcile(denied).recovery.action, "first-dispatch");
  const complete = { ...request, stage: "registration", process: "completed" };
  const inspect = () => reconcile(complete, "--result", result);
  assert.strictEqual(inspect().recovery.action, "record");
  assert.strictEqual(reconcile(complete, "--result", JSON.stringify({ ...JSON.parse(result), reviewed: [] })).recovery.action, "blocked");
  assert.deepStrictEqual(stateOf(root, change), pending);
  writeFile(root, "src/pages.txt", "3");
  assert.strictEqual(inspect().recovery.action, "blocked");
  assert.strictEqual(reconcile(denied).recovery.action, "blocked");
  writeFile(root, "src/pages.txt", "2");
  assert.strictEqual(review(root, "record", "--result", result).code, 0);
  const after = stateOf(root, change);
  assert.strictEqual(inspect().recovery.action, "already-recorded");
  assert.strictEqual(after.evidence.filter(entry => entry.kind === "frozen-review").length, 1);
  assert.deepStrictEqual(stateOf(root, change), after);
});

test("partial review and validation survive new processes and only the original execution can complete each", t => {
  const root = openRotation(t);
  const change = "rotate-tokens";
  const read = command => ospec(root, command, "--change", change, "--json").json;
  const reviewResult = JSON.parse(answer(root, [BLOCKER]));
  function recover(role, action, result) {
    const identity = { role, request_digest: result.request_digest };
    const summary = { ...identity, verified: ["expiry at src/auth/tokens.js:1"], pending: ["revocation"], cause: "host limit" };
    const complete = JSON.stringify(result);
    const id = role + "-original";
    const mark = review(root, "incomplete", "--result", JSON.stringify(summary), "--execution-id", id);
    assert.strictEqual(mark.code, 0, mark.stdout);
    assert.strictEqual(mark.json.evidence, undefined);
    const before = stateOf(root, change);
    assert.ok(!JSON.stringify(before).includes(id));
    const next = read("next");
    const outcome = next.review_outcome;
    assert.deepStrictEqual(outcome, read("status").changes[0].review_outcome);
    assert.strictEqual(outcome.result, "incomplete");
    assert.strictEqual(outcome.incomplete.role, role);
    assert.strictEqual(outcome.incomplete.request_digest, result.request_digest);
    assert.deepStrictEqual(outcome.incomplete.verified, summary.verified);
    assert.deepStrictEqual(outcome.incomplete.pending, summary.pending);
    assert.strictEqual(outcome.incomplete.cause, summary.cause);
    assert.strictEqual(review(root, "start").json.error.code, "review-refused");
    assert.strictEqual(review(root, action, "--result", complete).json.error.code, "review-refused");
    const submit = execution => review(root, action, "--result", complete, "--execution-id", execution);
    const reconcile = execution_id => ospec(root, "next", "--change", change, "--json", "--result", complete,
      "--reconcile", JSON.stringify({ ...identity, execution_id, change, exclusive: true, stage: "result", process: "completed" })).json;
    assert.strictEqual(reconcile("different").recovery.action, "blocked");
    assert.strictEqual(submit("different").json.error.code, "review-refused");
    assert.strictEqual(reconcile(id).recovery.action, action);
    assert.match(reconcile(id).next_step.command, /--execution-id <id>/);
    writeFile(root, "notes.txt", "unrelated");
    assert.strictEqual(review(root, "start").json.error.code, "review-refused");
    assert.strictEqual(submit(id).json.error.code, "review-refused");
    fs.unlinkSync(path.join(root, "notes.txt"));
    assert.deepStrictEqual(stateOf(root, change), before);
    assert.strictEqual(read("check").verdict, "missing");
    assert.strictEqual(read("close").error.code, "close-refused");
    const recovered = submit(id);
    assert.strictEqual(recovered.code, 0, recovered.stdout);
    assert.strictEqual(reconcile(id).recovery.action, "already-recorded");
    assert.strictEqual(read("next").review_outcome.incomplete, undefined);
    return recovered.json.review.status;
  }
  assert.strictEqual(recover("review-trust", "record", reviewResult), "correction-required");
  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 60 };\n");
  const { validate } = review(root, "correct").json.review;
  const result = { request_digest: validate.request_digest, reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:1"] }],
    outcomes: validate.finding_ids.map(id => ({ id, status: "resolved" })), regression: { detected: false, evidence: ["expiry"] } };
  assert.strictEqual(recover("review-correction", "validate", result), "approved");
  assert.strictEqual(stateOf(root, change).incomplete_reviews.length, 2);
  assert.strictEqual(read("check").verdict, "ready");
});

test("a partial advisory validation compares successors against its own tree and blocks the old approval", t => {
  const root = openRotation(t);
  recordAnswer(root, [{ ...BLOCKER, severity: "WARNING" }]);
  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 60 };\n");
  const { validate } = review(root, "correct").json.review;
  const summary = { role: validate.validator, request_digest: validate.request_digest, verified: [], pending: validate.finding_ids, cause: "interrupted" };
  assert.strictEqual(review(root, "incomplete", "--result", JSON.stringify(summary)).code, 0);
  assert.strictEqual(review(root, "start").json.error.code, "review-refused");
  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 3600 };\n");
  assert.strictEqual(ospec(root, "check", "--change", "rotate-tokens", "--json").json.verdict, "missing");
  assert.strictEqual(review(root, "start").json.review.generation, 2);
  const state = stateOf(root, "rotate-tokens");
  assert.strictEqual(state.reviews[0].status, "approved");
  assert.strictEqual(state.advisory_corrections[0].status, "validating");
  assert.strictEqual(state.incomplete_reviews.length, 1);
});

test("a trust review without blockers satisfies trust-review until the reviewed paths change", (t) => {
  const root = openRotation(t);
  const started = review(root, "start");
  assert.strictEqual(started.code, 0, started.stderr);
  const { request_digest: digest, result_contract: contract, profile, ...request } = started.json.review.request;
  assert.deepStrictEqual(request, {
    lineage_id: started.json.review.lineage_id,
    generation: 1,
    lens: "trust",
    reviewer: "review-trust",
    paths: ["src/auth/tokens.js", "src/auth/tokens.test.js", "src/pages.txt"],
  });
  assert.match(digest, /^sha256:[0-9a-f]{64}$/);
  // The reviewer runs on its floor, premium, with the effort capped at xhigh (E1.94).
  assert.strictEqual(profile.tier, "premium");
  assert.strictEqual(profile.effort_cap, "xhigh");
  assert.match(contract, /reviewed/);

  const recorded = recordAnswer(root);
  assert.strictEqual(recorded.code, 0, recorded.stderr);
  assert.strictEqual(recorded.json.review.status, "approved");
  assert.ok(recorded.json.evidence);
  assert.strictEqual(ospec(root, "check", "--change", "rotate-tokens", "--json").json.verdict, "ready");

  writeFile(root, "notes.md", "unrelated\n");
  assert.strictEqual(ospec(root, "check", "--change", "rotate-tokens", "--json").json.verdict, "ready", "other paths keep the review");

  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 60 };\n");
  const stale = ospec(root, "check", "--change", "rotate-tokens", "--json");
  assert.match(stale.json.missing.find((entry) => entry.obligation === "trust-review").reason, /reviewed paths changed after the review/);
  const successor = review(root, "start");
  assert.strictEqual(successor.json.review.generation, 2);
  assert.strictEqual(stateOf(root, "rotate-tokens").reviews.length, 2);
  assert.strictEqual(successor.json.review.request.reviewer, "review-trust");
});

// E1.50: a file that gains a security sink after the approval is watched like
// a security path, whether or not the review saw it.
test("[E1.50] a file that gains a security sink after the approval leaves the trust review stale", (t) => {
  const root = openRotation(t);
  recordAnswer(root);
  const trust = () => ospec(root, "check", "--change", "rotate-tokens", "--json").json.missing?.find((entry) => entry.obligation === "trust-review");
  assert.strictEqual(trust(), undefined);
  writeFile(root, "src/report.js", "module.exports = (rows) => rows.length;\n");
  writeFile(root, "src/report.test.js", "test('rows', () => {});\n");
  assert.strictEqual(trust(), undefined, "a file without a sink keeps the review");
  writeFile(root, "src/report.js", "module.exports = (rows, id) => db.query(`SELECT * FROM rows WHERE id = ${id}`);\n");
  assert.match(trust()?.reason ?? "", /reviewed paths changed after the review/);
  assert.strictEqual(review(root, "start").json.review.generation, 2);
});

test("an IDD successor needs no approval, and an unchanged or exhausted review is refused", (t) => {
  const root = openRotation(t);
  review(root, "start");
  recordAnswer(root);
  const same = review(root, "start");
  assert.strictEqual(same.code, 1);
  assert.strictEqual(same.json.error.code, "review-current");
  assert.strictEqual(stateOf(root, "rotate-tokens").reviews.length, 1);

  for (let generation = 2; generation <= 3; generation += 1) {
    writeFile(root, "src/auth/tokens.js", `module.exports = { ttl: ${generation} };\n`);
    ospec(root, "check", "--change", "rotate-tokens", "--json");
    const started = review(root, "start");
    assert.strictEqual(started.code, 0, started.stderr);
    assert.strictEqual(started.json.review.generation, generation);
    recordAnswer(root);
  }
  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 4 };\n");
  const stale = ospec(root, "check", "--change", "rotate-tokens", "--json");
  assert.strictEqual(stale.code, 0, stale.stderr);
  const exhausted = review(root, "start");
  assert.strictEqual(exhausted.code, 1);
  assert.strictEqual(exhausted.json.error.code, "review-limit");
  assert.strictEqual(stateOf(root, "rotate-tokens").reviews.length, 3);
  ospec(root, "check", "--change", "rotate-tokens", "--json");
  assert.strictEqual(stateOf(root, "rotate-tokens").reviews.length, 3, "check does not open another review");
});

test("a tree back on the approved candidate satisfies trust-review again", (t) => {
  const root = openRotation(t);
  review(root, "start");
  recordAnswer(root);
  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 60 };\n");
  assert.strictEqual(ospec(root, "check", "--change", "rotate-tokens", "--json").json.verdict, "missing");

  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 3600 };\n");
  const restored = ospec(root, "check", "--change", "rotate-tokens", "--json");
  assert.strictEqual(restored.json.verdict, "ready");
  assert.strictEqual(stateOf(root, "rotate-tokens").reviews.length, 1);
});

test("after the last review the person authorizes one more through the review-limit gate", (t) => {
  const root = openRotation(t);
  const reviewLimit = () => stateOf(root, "rotate-tokens").gates.filter((gate) => gate.id === "review-limit");
  for (let generation = 1; generation <= 3; generation += 1) {
    writeFile(root, "src/auth/tokens.js", `module.exports = { ttl: ${generation} };\n`);
    ospec(root, "check", "--change", "rotate-tokens", "--json");
    review(root, "start");
    recordAnswer(root);
  }
  assert.deepStrictEqual(reviewLimit(), [], "an approved last review opens nothing");

  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 4 };\n");
  const stale = ospec(root, "check", "--change", "rotate-tokens", "--json");
  assert.match(stale.json.missing.find((entry) => entry.obligation === "trust-review").reason, /review-limit/);
  assert.deepStrictEqual(reviewLimit().map((gate) => gate.status), ["open"]);
  assertGateStep(ospec(root, "next", "--change", "rotate-tokens", "--json").json.next_step, "review-limit");
  assert.strictEqual(review(root, "start").json.error.code, "review-limit");
  const manual = ospec(root, "record", "gate", "--change", "rotate-tokens", "--gate", "review-limit", "--open", "--reason", "more", "--json");
  assert.strictEqual(manual.json.error.code, "gate-managed-by-review");

  ospec(root, "record", "gate", "--change", "rotate-tokens", "--gate", "review-limit", "--resolve", "--answer", "One more review.", "--source", "user", "--json");
  const fourth = review(root, "start");
  assert.strictEqual(fourth.code, 0, fourth.stderr);
  assert.strictEqual(fourth.json.review.generation, 4);
  recordAnswer(root);
  assert.strictEqual(ospec(root, "check", "--change", "rotate-tokens", "--json").json.verdict, "ready");

  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 5 };\n");
  ospec(root, "check", "--change", "rotate-tokens", "--json");
  assert.deepStrictEqual(reviewLimit().map((gate) => gate.status), ["resolved", "open"], "each authorization buys one review");
  assert.strictEqual(review(root, "start").json.error.code, "review-limit");
});

test("a blocker gets one bounded correction validated against its frozen id", (t) => {
  const root = openRotation(t);
  review(root, "start");
  const frozen = recordAnswer(root, [BLOCKER]);
  assert.strictEqual(frozen.json.review.status, "correction-required");
  const [finding] = frozen.json.review.findings;
  assert.strictEqual(finding.blocking, true);

  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 3600, rejectExpired: true };\n");
  const corrected = review(root, "correct");
  assert.strictEqual(corrected.code, 0, corrected.stderr);
  const { validate } = corrected.json.review;
  assert.strictEqual(validate.validator, "review-correction");
  assert.deepStrictEqual(validate.finding_ids, [finding.id]);
  assert.deepStrictEqual(validate.paths, ["src/auth/tokens.js"]);
  assert.deepStrictEqual(review(root, "start").json.review.validate, validate, "review start returns the validation request again");

  const outcomes = [{ id: finding.id, status: "resolved" }];
  const regression = { detected: false, evidence: ["expired tokens rejected"] };
  const uncited = review(root, "validate", "--result", JSON.stringify({ outcomes, regression }));
  assert.strictEqual(uncited.json.error.code, "review-refused");
  assert.match(uncited.json.error.message, /request_digest/);
  const pastEnd = { request_digest: validate.request_digest, reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:2"] }], outcomes, regression };
  assert.match(review(root, "validate", "--result", JSON.stringify(pastEnd)).json.error.message, /src\/auth\/tokens\.js:2/);

  const verdict = { ...pastEnd, reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:1"] }] };
  const validated = review(root, "validate", "--result", JSON.stringify(verdict));
  assert.strictEqual(validated.json.review.status, "approved");
  assert.match(validated.json.warnings.join("\n"), /no SubagentStop receipt of review-correction/);
  assert.strictEqual(ospec(root, "check", "--change", "rotate-tokens", "--json").json.verdict, "ready");
});

// E1.94: the profile each reviewer is launched with (REQ-idd-036), computed on
// every start and correct from the risk level, the reviewer's floor in
// models.yaml and the size of the change, outside the request digest.
test("[REQ-idd-036] review start and review correct return the profile of their agent, recomputed on resume and outside the digest", (t) => {
  const root = openRotation(t);
  const started = review(root, "start").json.review.request;
  assert.deepStrictEqual(started.profile, { tier: "premium", effort_cap: "xhigh", reason: "risk high, 3 files and 4 lines: the floor premium" });
  const text = ospec(root, "review", "start", "--change", "rotate-tokens").stdout;
  assert.match(text, /\ndispatch review-trust \(lens trust\) on: src\/auth\/tokens\.js, src\/auth\/tokens\.test\.js, src\/pages\.txt; profile premium, effort up to xhigh\n/);

  // A resumed review returns the profile the change has now, with the same digest; a large change keeps the cap.
  writeFile(root, "docs/notes.md", "note\n".repeat(500));
  const resumed = review(root, "start").json.review.request;
  assert.strictEqual(resumed.request_digest, started.request_digest);
  assert.deepStrictEqual({ tier: resumed.profile.tier, effort_cap: resumed.profile.effort_cap }, { tier: "premium", effort_cap: "xhigh" });
  assert.match(resumed.profile.reason, /^risk high, 4 files and 504 lines, large: /);
  fs.rmSync(path.join(root, "docs"), { recursive: true });

  review(root, "record", "--result", answer(root, [BLOCKER]));
  writeFile(root, "src/auth/tokens.js", "module.exports = { ttl: 3600, rejectExpired: true };\n");
  const corrected = review(root, "correct").json.review.validate;
  assert.strictEqual(corrected.validator, "review-correction");
  assert.deepStrictEqual({ tier: corrected.profile.tier, effort_cap: corrected.profile.effort_cap }, { tier: "premium", effort_cap: "xhigh" });
  const again = ospec(root, "review", "start", "--change", "rotate-tokens").stdout;
  assert.match(again, /\ndispatch review-correction for \S+ on: src\/auth\/tokens\.js; profile premium, effort up to xhigh\n/);
  assert.strictEqual(review(root, "start").json.review.validate.request_digest, corrected.request_digest);
});

test("[REQ-idd-036] an active saved profile sets reviewer floors outside the digest and appears in dispatch text (E1.171)", (t) => {
  const root = openRotation(t);
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-review-profile-"));
  t.after(() => fs.rmSync(cfg, { recursive: true, force: true }));
  const env = { ...process.env, XDG_CONFIG_HOME: cfg, APPDATA: cfg };
  saveUserProfile("profundo", { reviewers: { model: "opus", effort: "high" } }, { activate: true, env, platform: process.platform });

  const baseline = review(root, "start").json.review.request;
  const started = ospecWith(env, root, "review", "start", "--change", "rotate-tokens", "--json").json.review.request;
  assert.strictEqual(started.request_digest, baseline.request_digest, "saved profile stays outside request_digest");
  assert.strictEqual(started.profile.saved_profile, "profundo");
  assert.strictEqual(started.profile.model, "opus");
  assert.strictEqual(started.profile.effort_floor, "high");
  assert.strictEqual(started.profile.effort_cap, "xhigh");
  const text = ospecWith(env, root, "review", "start", "--change", "rotate-tokens").stdout;
  assert.match(text, /; profile profundo \(model opus, effort from high; floor premium, effort up to xhigh\)\n/);
});
