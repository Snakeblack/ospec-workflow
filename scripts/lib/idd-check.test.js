"use strict";

// E1.4 (a) ospec check and ospec run: CLI-observed runs, checks settled
// against the current tree, red → green pairs and the check verdict
// (openspec/specs/idd/spec.md, REQ-idd-007, REQ-idd-014).

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const { RUN_PURPOSES, validateState } = require("./idd-contract.js");
const {
  PRODUCT_FREE_SKIP,
  ceremonyConfig,
  checkVerdict,
  counterproofWarnings,
  currentFitnessRuns,
  deferImpacts,
  missingDeclarations,
  priorControl,
  priorCounterproof,
  recordRuns,
  scopeChecks,
  settleBoundary,
  settleChecks,
  settleChecksChange,
  settleContract,
  settleImpacts,
  settleMigration,
  settlePair,
  settleTreeBound,
  skippedCheckWarnings,
  testCountWarnings,
} = require("./idd-check.js");
const { IddRecordError, recordGate, recordImpact, recordIntent, recordReferences, recordSignal } = require("./idd-record.js");

const TREE_A = `sha256:${"a".repeat(64)}`;
const TREE_B = `sha256:${"b".repeat(64)}`;
const DIGEST = `sha256:${"0".repeat(64)}`;
const AT = "2026-10-05T08:00:00.000Z";

function openBug() {
  let { state } = recordIntent(null, {
    change: "fix-pagination",
    kind: "bug",
    summary: "Fix the last page.",
    acceptance: "Two full pages.",
    noOpenFacts: true, basis: "The request fixes every behavior.",
  });
  ({ state } = recordSignal(state, { id: "bug-fix", reason: "the intent is a bug fix", source: "declaration" }));
  return state;
}

function checkRun(overrides = {}) {
  return { purpose: "checks", name: "test", command: "npm test", exit_code: 0, output_sha256: DIGEST, tree: TREE_A, recorded_at: AT, ...overrides };
}

function reproRun(overrides = {}) {
  return { purpose: "repro-test", command: "node --test test/paginate.test.js", exit_code: 1, output_sha256: DIGEST, tree: TREE_A, recorded_at: AT, ...overrides };
}

const BASE = "c".repeat(40);
const MOUNT = `sha256:${"d".repeat(64)}`;

// A counterproof run on the change's base (E1.48), failing by default.
function counterproofRun(overrides = {}) {
  return { purpose: "counterproof", obligation: "repro-test", command: "node --test test/paginate.test.js", exit_code: 1, output_sha256: DIGEST, tree: TREE_B, base: BASE, mount: MOUNT, recorded_at: AT, ...overrides };
}

// Its control (E1.48): the same command on the base without the tests of the
// diff, passing by default.
const OTHER_DIGEST = `sha256:${"9".repeat(64)}`;
function controlRun(overrides = {}) {
  return counterproofRun({ control: true, exit_code: 0, output_sha256: OTHER_DIGEST, mount: `sha256:${"e".repeat(64)}`, ...overrides });
}

// The test the diff adds, which a pair needs since E1.48.
const PAIR_TESTS = Object.freeze({ "test/paginate.test.js": MOUNT });

function assertCode(fn, code) {
  assert.throws(fn, (error) => error instanceof IddRecordError && error.code === code);
}

function obligation(state, id) {
  return state.obligations.find((entry) => entry.id === id);
}

test("runs get sequential ids and never replace earlier runs", () => {
  const { state, ids } = recordRuns(openBug(), [checkRun(), checkRun({ name: "lint", command: "npm run lint" })]);
  assert.deepStrictEqual(ids, ["run-1", "run-2"]);
  const again = recordRuns(state, [checkRun()]);
  assert.deepStrictEqual(again.ids, ["run-3"]);
  assert.strictEqual(again.state.runs.length, 3);
  assert.ok(validateState(again.state).ok, validateState(again.state).errors.join("; "));
});

test("checks-pass is satisfied only when every declared check passed on the current tree", () => {
  const { state, ids } = recordRuns(openBug(), [checkRun(), checkRun({ name: "lint", command: "npm run lint" })]);
  const settled = settleChecks(state, { tree: TREE_A, runIds: ids, recordedAt: AT });
  assert.strictEqual(obligation(settled.state, "checks-pass").status, "satisfied");
  const [entry] = settled.state.evidence;
  assert.deepStrictEqual(entry, {
    id: "ev-1",
    kind: "check-run",
    obligation: "checks-pass",
    recorded_at: AT,
    detail: { tree: TREE_A, runs: ["run-1", "run-2"] },
  });
  assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));
});

test("[E1.67] a scoped check runs while a path of the diff matches one of its paths, or while the change adds or changes it", () => {
  const lint = { name: "lint", command: "pnpm lint" };
  const e2e = { name: "e2e", command: "pnpm test:e2e", paths: ["src/**", "tests/e2e/**"] };
  const reason = "no path of the diff matches its paths (src/**, tests/e2e/**)";
  const scope = (paths, baseChecks = [lint, e2e]) => scopeChecks([lint, e2e], { paths, baseChecks });
  const names = (checks) => checks.map((check) => check.name);

  const docs = scope(["docs/guide.md", "README.md"]);
  assert.deepStrictEqual([names(docs.run), docs.skipped], [["lint"], [{ name: "e2e", reason }]]);
  for (const paths of [["src/app.ts"], ["SRC/App.ts"], ["./tests/e2e/login.spec.ts"], ["src\\app.ts"]]) {
    assert.deepStrictEqual(names(scope(paths).run), ["lint", "e2e"], `${paths} touches the check (glob of impact, case-insensitive)`);
  }
  // A deleted file and either side of a rename are paths of the diff too.
  assert.deepStrictEqual(names(scope(["lib/app.ts", "src/app.ts"]).run), ["lint", "e2e"]);
  assert.deepStrictEqual(names(scope([]).run), ["lint"], "an empty diff runs the unscoped checks only");
  assert.deepStrictEqual(scope([]).skipped, [{ name: "e2e", reason }]);

  // A check the change adds, or whose command or paths differ from the base, runs once anyway.
  assert.deepStrictEqual(names(scope(["docs/guide.md"], [lint]).run), ["lint", "e2e"]);
  assert.deepStrictEqual(names(scope(["docs/guide.md"], [lint, { ...e2e, command: "pnpm e2e" }]).run), ["lint", "e2e"]);
  assert.deepStrictEqual(names(scope(["docs/guide.md"], [lint, { ...e2e, paths: ["src/**"] }]).run), ["lint", "e2e"]);
  assert.deepStrictEqual(names(scope(["docs/guide.md"], [e2e, lint]).run), ["lint"], "the declared order alone changes no check");
  // Without paths nothing changes.
  assert.deepStrictEqual(scopeChecks([lint], { paths: [] }), { run: [lint], skipped: [] });
});

test("[E1.67] the check-run evidence names the skipped checks, and close lists them", () => {
  const { state, ids } = recordRuns(openBug(), [checkRun()]);
  const skipped = [{ name: "e2e", reason: "no path of the diff matches its paths (src/**)" }];
  const settled = settleChecks(state, { tree: TREE_A, runIds: ids, recordedAt: AT, skipped });
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail, { tree: TREE_A, runs: ["run-1"], skipped });
  assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));
  assert.deepStrictEqual(skippedCheckWarnings(settled.state), ["check e2e did not run: no path of the diff matches its paths (src/**)"]);

  // The next check that runs every check leaves nothing to list.
  const again = recordRuns(settled.state, [checkRun()]);
  const full = settleChecks(again.state, { tree: TREE_A, runIds: again.ids, recordedAt: AT });
  assert.deepStrictEqual(skippedCheckWarnings(full.state), []);
  // A failing check returns checks-pass to pending: no evidence, nothing listed.
  const failed = recordRuns(settled.state, [checkRun({ exit_code: 1 })]);
  assert.deepStrictEqual(skippedCheckWarnings(settleChecks(failed.state, { tree: TREE_A, runIds: failed.ids, recordedAt: AT, skipped }).state), []);

  for (const bad of [[], [{ name: "e2e" }], [{ name: "e2e", reason: "" }], [{ name: "e2e", reason: "r", extra: 1 }], "e2e"]) {
    const broken = structuredClone(settled.state);
    broken.evidence.at(-1).detail.skipped = bad;
    assert.match(validateState(broken).errors.join("; "), /skipped must list the checks it skipped, each with its name and reason/, JSON.stringify(bad));
  }
});

test("zero tests are not evidence, and boundary-tests needs a test the diff adds (B3)", () => {
  const { recordSignal } = require("./idd-record.js");
  const state = recordSignal(openBug(), { id: "untested-product", reason: "product code without a test: touches index.html", source: "diff" }).state;
  const tests = ["test/index.test.js"];
  const empty = recordRuns(state, [checkRun({ tests: 0 })]);
  assert.strictEqual(obligation(settleChecks(empty.state, { tree: TREE_A, runIds: empty.ids, recordedAt: AT }).state, "checks-pass").status, "pending");
  assert.strictEqual(obligation(settleBoundary(empty.state, { tree: TREE_A, runIds: empty.ids, recordedAt: AT, tests }).state, "boundary-tests").status, "pending");
  const ran = recordRuns(state, [checkRun({ tests: 2 })]);
  const checked = settleChecks(ran.state, { tree: TREE_A, runIds: ran.ids, recordedAt: AT }).state;
  const suiteOnly = settleBoundary(checked, { tree: TREE_A, runIds: ran.ids, recordedAt: AT });
  assert.strictEqual(obligation(suiteOnly.state, "boundary-tests").status, "pending", "the suite that already passed is not evidence");
  assert.match(suiteOnly.reason, /^the diff adds no line to a test: .*ospec check --change fix-pagination$/);
  assert.match(suiteOnly.reason, /code or SQL extension.*not a comment, a fixture or a golden file/, "#488: it says what counts as a test");
  const skipped = { skipped: "the change has no base commit to run it on" };
  const settled = settleBoundary(checked, { tree: TREE_A, runIds: ran.ids, recordedAt: AT, tests, counterproof: skipped });
  assert.strictEqual(obligation(settled.state, "checks-pass").status, "satisfied");
  assert.strictEqual(obligation(settled.state, "boundary-tests").status, "satisfied");
  assert.strictEqual(settled.reason, null);
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail, { tree: TREE_A, run: "run-1", tests, counterproof_skipped: skipped.skipped });
  const unknown = recordRuns(state, [checkRun()]);
  const byFile = settleBoundary(unknown.state, { tree: TREE_A, runIds: unknown.ids, recordedAt: AT, tests, counterproof: skipped }).state;
  assert.strictEqual(obligation(byFile, "boundary-tests").status, "satisfied", "an uncounted run passes with a test in the diff");
  assert.ok(validateState(byFile).ok, validateState(byFile).errors.join("; "));
  assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));

  // A state recorded before B3 marks an uncounted run with has_test.
  const legacy = structuredClone(byFile);
  legacy.evidence.at(-1).detail = { tree: TREE_A, run: "run-1", has_test: true };
  assert.ok(validateState(legacy).ok, validateState(legacy).errors.join("; "));
  legacy.evidence.at(-1).detail = { tree: TREE_A, run: "run-1", tests: [] };
  assert.ok(!validateState(legacy).ok, "an uncounted run needs a test in the diff");
});

test("a failing check, a changed tree or no declared check leaves checks-pass pending", () => {
  const failing = recordRuns(openBug(), [checkRun({ exit_code: 1 })]);
  assert.strictEqual(obligation(settleChecks(failing.state, { tree: TREE_A, runIds: failing.ids, recordedAt: AT }).state, "checks-pass").status, "pending");

  const moved = recordRuns(openBug(), [checkRun({ tree: TREE_A })]);
  assert.strictEqual(obligation(settleChecks(moved.state, { tree: TREE_B, runIds: moved.ids, recordedAt: AT }).state, "checks-pass").status, "pending");

  assert.strictEqual(obligation(settleChecks(openBug(), { tree: TREE_A, runIds: [], recordedAt: AT }).state, "checks-pass").status, "pending");
});

test("passing checks on a new tree replace the evidence of the old one, and a later failure reopens", () => {
  const first = recordRuns(openBug(), [checkRun({ tree: TREE_A })]);
  const onA = settleChecks(first.state, { tree: TREE_A, runIds: first.ids, recordedAt: AT }).state;
  const second = recordRuns(onA, [checkRun({ tree: TREE_B })]);
  const onB = settleChecks(second.state, { tree: TREE_B, runIds: second.ids, recordedAt: AT }).state;
  assert.deepStrictEqual(obligation(onB, "checks-pass"), { id: "checks-pass", signal: "always", status: "satisfied", evidence: ["ev-2"] });
  assert.strictEqual(onB.evidence.length, 2, "earlier evidence stays as history");

  const third = recordRuns(onB, [checkRun({ tree: TREE_B, exit_code: 1 })]);
  const reopened = settleChecks(third.state, { tree: TREE_B, runIds: third.ids, recordedAt: AT }).state;
  assert.deepStrictEqual(obligation(reopened, "checks-pass"), { id: "checks-pass", signal: "always", status: "pending", evidence: [] });
  assert.ok(validateState(reopened).ok);
});

test("a failing run then a passing run of the same command on another tree satisfies repro-test", () => {
  const red = recordRuns(openBug(), [reproRun()]);
  const afterRed = settlePair(red.state, { obligation: "repro-test", runId: red.ids[0], recordedAt: AT });
  assert.strictEqual(afterRed.evidence, null);
  assert.strictEqual(obligation(afterRed.state, "repro-test").status, "pending");

  const green = recordRuns(afterRed.state, [reproRun({ exit_code: 0, tree: TREE_B }), counterproofRun(), controlRun()]);
  const paired = settlePair(green.state, { obligation: "repro-test", runId: green.ids[0], recordedAt: AT, tests: PAIR_TESTS, counterproof: { runs: ["run-3", "run-4"] } });
  assert.strictEqual(paired.evidence, "ev-1");
  assert.deepStrictEqual(paired.state.evidence[0].detail, { red: "run-1", green: "run-2", test_hashes: PAIR_TESTS, counterproof: ["run-3", "run-4"] });
  assert.strictEqual(obligation(paired.state, "repro-test").status, "satisfied");
  assert.ok(validateState(paired.state).ok, validateState(paired.state).errors.join("; "));
});

test("[E1.176] check binds a pair to its own test files even without a counterproof", () => {
  const runs = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B })]);
  const paired = settlePair(runs.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, tests: PAIR_TESTS, counterproof: { skipped: "no base" } }).state;
  const check = (testHashes) => settleTreeBound(paired, { tree: TREE_A, testHashes });
  assert.strictEqual(obligation(check({ ...PAIR_TESTS, "other.test.js": DIGEST }), "repro-test").status, "satisfied");
  for (const hashes of [{ "test/paginate.test.js": OTHER_DIGEST }, { "test/new.test.js": MOUNT }, {}]) {
    const changed = check(hashes);
    assert.strictEqual(obligation(changed, "repro-test").status, "pending");
    assert.match(checkVerdict(changed).missing[0].reason, /test.*changed.*run the same command again/);
    assert.ok(validateState(changed).ok);
  }
  delete paired.evidence[0].detail.test_hashes;
  assert.ok(validateState(paired).ok, "old evidence can still be read");
  const legacy = check(PAIR_TESTS);
  assert.strictEqual(obligation(legacy, "repro-test").status, "pending");
  obligation(legacy, "repro-test").stale_pairs[0].green = "run-1";
  assert.match(validateState(legacy).errors.join(" "), /stale_pairs/);
  paired.evidence[0].detail.test_hashes = { "test/site.js": "broken" };
  assert.match(validateState(paired).errors.join(" "), /test_hashes/);
});

test("[E1.176] every TDD unit keeps its latest pair when another unit is renewed", () => {
  const obligationId = "tdd-red-green";
  const { citedCoverage } = require("./idd-facts.js");
  let state = recordIntent(null, { change: "add-pages", kind: "feature", summary: "Pages.", acceptance: "Two pages.", coverage: citedCoverage() }).state;
  state = recordSignal(state, { id: "strict-tdd", reason: "strict", source: "declaration" }).state;
  state = require("./idd-record.js").recordPlan(state, { paths: ["test/paginate.test.js", "test/other.js"], workUnits: 2 }).state;
  const pair = (unit, tests) => {
    const red = reproRun({ purpose: obligationId, unit });
    const runs = recordRuns(state, [red, { ...red, exit_code: 0, tree: TREE_B }]);
    state = settlePair(runs.state, { obligation: obligationId, runId: runs.ids[1], recordedAt: AT, tests, counterproof: { skipped: "no base" } }).state;
  };
  const check = (testHashes) => {
    state = settleTreeBound(state, { tree: TREE_B, testHashes });
    return obligation(state, obligationId).status;
  };
  pair("pages", PAIR_TESTS);
  const other = { "test/other.js": DIGEST };
  pair("other", other);
  assert.strictEqual(check({ ...PAIR_TESTS, ...other }), "satisfied");
  const changed = { "test/paginate.test.js": OTHER_DIGEST };
  assert.strictEqual(check({ ...changed, ...other }), "pending");
  assert.ok(validateState(state).ok);
  assert.match(require("./idd-next.js").nextForChange(state).next_step.command, /--unit pages$/);
  pair("other", other);
  assert.strictEqual(check({ ...changed, ...other }), "pending");
  pair("pages", changed);
  assert.strictEqual(check({ ...changed, ...other }), "satisfied");
});

test("[E1.176] a load error warns only for the failing repro counterproof, never its control", () => {
  const runs = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B }), counterproofRun(), controlRun({ load_error: true })]);
  const paired = settlePair(runs.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, tests: PAIR_TESTS, counterproof: { runs: ["run-3", "run-4"] } }).state;
  assert.deepStrictEqual(counterproofWarnings(paired), []);
  assert.match(validateState(paired).errors.join(" "), /load_error/);
  delete paired.runs[3].load_error;
  paired.runs[2].load_error = true;
  assert.ok(validateState(paired).ok);
  assert.match(counterproofWarnings(paired).join(" "), /run-3.*repro-test.*load/);
});

test("a passing run without an earlier failure on another tree proves nothing", () => {
  const sameTree = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0 })]);
  assert.strictEqual(settlePair(sameTree.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT }).evidence, null);

  const otherCommand = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B, command: "node -e 0" })]);
  assert.strictEqual(settlePair(otherCommand.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT }).evidence, null);

  const greenOnly = recordRuns(openBug(), [reproRun({ exit_code: 0 })]);
  assert.strictEqual(settlePair(greenOnly.state, { obligation: "repro-test", runId: "run-1", recordedAt: AT }).evidence, null);
});

test("TDD pairs stay within their unit of work", () => {
  let state = openBug();
  ({ state } = recordSignal(state, { id: "strict-tdd", reason: "the project declares strict_tdd", source: "declaration" }));
  const tdd = (overrides) => ({ ...reproRun(overrides), purpose: "tdd-red-green" });
  const runs = recordRuns(state, [
    tdd({ unit: "parser" }),
    tdd({ unit: "printer", exit_code: 0, tree: TREE_B }),
    counterproofRun({ obligation: "tdd-red-green" }),
    controlRun({ obligation: "tdd-red-green" }),
  ]);
  const proven = { tests: PAIR_TESTS, counterproof: { runs: ["run-3", "run-4"] } };
  assert.strictEqual(settlePair(runs.state, { obligation: "tdd-red-green", runId: "run-2", recordedAt: AT, ...proven }).evidence, null);
  const same = recordRuns(runs.state, [tdd({ unit: "parser", exit_code: 0, tree: TREE_B })]);
  assert.strictEqual(settlePair(same.state, { obligation: "tdd-red-green", runId: "run-5", recordedAt: AT, ...proven }).evidence, "ev-1");
});

// E1.48 base-counterproof: a pair and boundary-tests hold only when the same
// command fails on the change's base with the tests of the diff.

test("[E1.48] a pair needs a test in the diff and a counterproof that failed on the base", () => {
  const runs = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B })]);
  const settle = (state, extra) => settlePair(state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, ...extra });
  const marked = (state, proof) => {
    const next = structuredClone(state);
    next.runs.find((run) => run.id === "run-2").counterproof = proof;
    return next;
  };

  const untested = settle(runs.state, { tests: {}, counterproof: { skipped: "no base" } });
  assert.strictEqual(untested.evidence, null, "test -f marker: the diff adds no test");
  assert.match(checkVerdict(untested.state, { checks: [] }).missing[0].reason, /^the diff adds no line to a test: .*write the test in a test file, then run the same command again$/);
  assert.match(checkVerdict(untested.state, { checks: [] }).missing[0].reason, /code or SQL extension.*not a comment, a fixture or a golden file/, "#488: it says what counts as a test");

  const passing = recordRuns(runs.state, [counterproofRun({ exit_code: 0 })]);
  const refused = settle(marked(passing.state, ["run-3"]), { tests: PAIR_TESTS, counterproof: { runs: ["run-3"] } });
  assert.strictEqual(refused.evidence, null, "the test passes against the base product too");
  assert.strictEqual(obligation(refused.state, "repro-test").status, "pending");
  assert.strictEqual(
    checkVerdict(refused.state, { checks: [] }).missing[0].reason,
    "the test passes against the base product too (counterproof run-3): it does not detect the change; make it fail on the base, then run the same command again",
  );
  assert.strictEqual(settle(passing.state, { tests: PAIR_TESTS, counterproof: null }).evidence, null, "no counterproof proves nothing");

  const timedOut = recordRuns(runs.state, [counterproofRun({ exit_code: 124, timed_out: true }), controlRun()]);
  const slow = settle(timedOut.state, { tests: PAIR_TESTS, counterproof: { runs: ["run-3", "run-4"] } });
  assert.strictEqual(slow.evidence, "ev-1", "a timeout on the base counts as failing");
  assert.ok(validateState(slow.state).ok, validateState(slow.state).errors.join("; "));
  assert.deepStrictEqual(counterproofWarnings(slow.state), ["counterproof run-3 of repro-test timed out on the base and counts as failing"]);

  const skipped = settle(runs.state, { tests: PAIR_TESTS, counterproof: { skipped: "the change has no base commit to run it on" } });
  assert.deepStrictEqual(skipped.state.evidence[0].detail, { red: "run-1", green: "run-2", test_hashes: PAIR_TESTS, counterproof_skipped: "the change has no base commit to run it on" });
  assert.ok(validateState(skipped.state).ok, validateState(skipped.state).errors.join("; "));
  assert.deepStrictEqual(counterproofWarnings(skipped.state), ["counterproof skipped for repro-test (ev-1): the change has no base commit to run it on"]);
});

// E1.127 counterproof-ci-paths: the reason of a pair skipped for a diff
// without product code names CI configuration, and a pair recorded with the
// reason before it reopens the same way once the diff changes product code.
test("[E1.127] a pair skipped for a diff without product code reopens by its reason, before and since it names CI configuration", () => {
  const before = "the diff changes no product code, only tests, test data or documentation, so the base runs the same product and its red would prove nothing";
  assert.match(PRODUCT_FREE_SKIP, /^the diff changes no product code, only tests, test data, documentation or CI configuration, /);
  const runs = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B })]);
  for (const skipped of [PRODUCT_FREE_SKIP, before]) {
    const paired = settlePair(runs.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, tests: PAIR_TESTS, counterproof: { skipped } });
    assert.strictEqual(paired.evidence, "ev-1", skipped);
    assert.strictEqual(obligation(settleTreeBound(paired.state, { testHashes: PAIR_TESTS, productFree: true }), "repro-test").status, "satisfied", skipped);
    const reopened = settleTreeBound(paired.state, { testHashes: PAIR_TESTS, productFree: false });
    assert.strictEqual(obligation(reopened, "repro-test").status, "pending", skipped);
    assert.strictEqual(
      checkVerdict(reopened, { checks: [] }).missing.find((entry) => entry.obligation === "repro-test").reason,
      "its pair ev-1 ran while the diff changed no product code, and the diff changes product code now: run the same command again so its counterproof runs on the base",
      skipped,
    );
  }
});

test("[E1.48] the state refuses a counterproof that never failed, and keeps evidence recorded before it", () => {
  const proven = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B }), counterproofRun(), checkRun(), controlRun()]);
  const paired = settlePair(proven.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, tests: PAIR_TESTS, counterproof: { runs: ["run-3", "run-5"] } }).state;
  assert.ok(validateState(paired).ok, validateState(paired).errors.join("; "));
  const forged = (detail, runs = paired.runs) => {
    const next = structuredClone(paired);
    next.runs = runs;
    Object.assign(next.evidence[0].detail, detail);
    return validateState(next);
  };
  const failing = /needs a counterproof run that failed on the change's base/;
  assert.match(forged({}, paired.runs.map((run) => (run.id === "run-3" ? { ...run, exit_code: 0 } : run))).errors.join("; "), failing);
  assert.match(forged({ counterproof: ["run-4"] }).errors.join("; "), failing, "a check run is no counterproof");
  assert.match(forged({ counterproof: [] }).errors.join("; "), failing);
  assert.match(forged({ counterproof_skipped: "no base" }).errors.join("; "), /names a counterproof and the reason it was skipped/);
  assert.match(forged({ counterproof: undefined, counterproof_skipped: " " }).errors.join("; "), /needs the reason its counterproof was skipped/);

  const legacy = structuredClone(paired);
  legacy.evidence[0].detail = { red: "run-1", green: "run-2" };
  assert.ok(validateState(legacy).ok, "a pair recorded before E1.48 stays valid");
  assert.deepStrictEqual(counterproofWarnings(legacy), []);
});

test("[E1.48] boundary-tests holds only when the counterproof of the checks fails on the base", () => {
  const state = recordSignal(openBug(), { id: "untested-product", reason: "product code without a test: touches index.html", source: "diff" }).state;
  const tests = ["test/index.test.js"];
  const passing = recordRuns(state, [checkRun({ tests: 2 }), counterproofRun({ obligation: "boundary-tests", command: "npm test", exit_code: 0, name: "test" })]);
  const refused = settleBoundary(passing.state, { tree: TREE_A, runIds: ["run-1"], recordedAt: AT, tests, counterproof: { runs: ["run-2"] } });
  assert.strictEqual(obligation(refused.state, "boundary-tests").status, "pending");
  assert.strictEqual(
    refused.reason,
    "the tests the diff adds pass against the base product too (counterproof run-2): they do not detect the change; make them fail on the base, then ospec check --change fix-pagination",
  );
  const boundary = { obligation: "boundary-tests", command: "npm test", name: "test" };
  const failing = recordRuns(state, [checkRun({ tests: 2 }), counterproofRun(boundary), controlRun(boundary)]);
  const settled = settleBoundary(failing.state, { tree: TREE_A, runIds: ["run-1"], recordedAt: AT, tests, counterproof: { runs: ["run-2", "run-3"] } });
  assert.strictEqual(obligation(settled.state, "boundary-tests").status, "satisfied");
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail, { tree: TREE_A, run: "run-1", tests, counterproof: ["run-2", "run-3"] });
  assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));
});

test("[E1.48] a counterproof is reused only on the same base, mount and command", () => {
  const runs = [counterproofRun({ id: "run-1" }), counterproofRun({ id: "run-2", exit_code: 0 }), reproRun({ id: "run-3", exit_code: 0 })];
  const key = { base: BASE, mount: MOUNT, command: "node --test test/paginate.test.js" };
  assert.strictEqual(priorCounterproof(runs, key).id, "run-2", "the latest one");
  assert.strictEqual(priorCounterproof(runs, { ...key, mount: `sha256:${"e".repeat(64)}` }), null, "the tests changed");
  assert.strictEqual(priorCounterproof(runs, { ...key, base: "f".repeat(40) }), null);
  assert.strictEqual(priorCounterproof(runs, { ...key, command: "npm test" }), null);
  assert.strictEqual(priorCounterproof(undefined, key), null);
});

test("[E1.48] a counterproof counts only when its control, without the tests of the diff, passed or failed another way", () => {
  const runs = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B })]);
  const settle = (control, ...checks) => {
    const proof = recordRuns(runs.state, [counterproofRun(), controlRun(control), ...checks]);
    const state = structuredClone(proof.state);
    const ids = state.runs.slice(2).map((run) => run.id);
    state.runs.find((run) => run.id === "run-2").counterproof = ids;
    return settlePair(state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, tests: PAIR_TESTS, counterproof: { runs: ids } });
  };
  const same = settle({ exit_code: 1, output_sha256: DIGEST });
  assert.strictEqual(same.evidence, null, "test -f marker beside a filler test");
  assert.strictEqual(
    checkVerdict(same.state, { checks: [] }).missing[0].reason,
    "the test fails the same way on the base without the tests of the diff (counterproof run-3, control run-4): the red does not come from them; make the command run the test the diff adds, then run the same command again",
  );
  // A control that failed another way needs the checks to pass on the base.
  const check = controlRun({ command: "npm test" });
  for (const [control, ...checks] of [[{}], [{ exit_code: 2, output_sha256: DIGEST }, check], [{ exit_code: 1 }, check]]) {
    const settled = settle(control, ...checks);
    assert.strictEqual(settled.evidence, "ev-1", JSON.stringify(control));
    assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));
  }

  const settled = settle({}).state;
  const apart = /needs a counterproof run that failed on the change's base where its control, without the tests of the diff, passed or failed another way/;
  const forged = structuredClone(settled);
  Object.assign(forged.runs.find((run) => run.id === "run-4"), { exit_code: 1, output_sha256: DIGEST });
  assert.match(validateState(forged).errors.join("; "), apart);
  const uncontrolled = structuredClone(settled);
  uncontrolled.evidence[0].detail.counterproof = ["run-3"];
  assert.match(validateState(uncontrolled).errors.join("; "), apart, "a counterproof without its control");

  const state = recordSignal(openBug(), { id: "untested-product", reason: "product code without a test: touches index.html", source: "diff" }).state;
  const boundary = { obligation: "boundary-tests", command: "npm test", name: "test" };
  const checks = recordRuns(state, [checkRun({ tests: 2 }), counterproofRun(boundary), controlRun({ ...boundary, exit_code: 1, output_sha256: DIGEST })]);
  const refused = settleBoundary(checks.state, { tree: TREE_A, runIds: ["run-1"], recordedAt: AT, tests: ["test/index.test.js"], counterproof: { runs: ["run-2", "run-3"] } });
  assert.strictEqual(obligation(refused.state, "boundary-tests").status, "pending");
  assert.strictEqual(
    refused.reason,
    "the checks fail the same way on the base without the tests the diff adds (counterproof run-2, control run-3): the red does not come from them; make the checks run them, then ospec check --change fix-pagination",
  );
});

test("[E1.48] a counterproof whose control failed another way counts only while the controls of the checks passed", () => {
  const runs = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0, tree: TREE_B })]);
  const settle = (...controls) => {
    const proof = recordRuns(runs.state, [counterproofRun(), controlRun({ exit_code: 2 }), ...controls]);
    const ids = proof.state.runs.slice(2).map((run) => run.id);
    return settlePair(proof.state, { obligation: "repro-test", runId: "run-2", recordedAt: AT, tests: PAIR_TESTS, counterproof: { runs: ids } });
  };
  assert.strictEqual(settle().evidence, null, "nothing shows the base runs its own tests");
  assert.strictEqual(settle(controlRun({ command: "npm test", exit_code: 1 })).evidence, null, "a check failing on the base");
  const settled = settle(controlRun({ command: "npm test" }));
  assert.strictEqual(settled.evidence, "ev-1");
  assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));
  const forged = structuredClone(settled.state);
  forged.evidence[0].detail.counterproof = ["run-3", "run-4"];
  assert.match(validateState(forged).errors.join("; "), /needs a counterproof run that failed on the change's base/);
});

test("[E1.48] a control is reused on the same base and command, and a counterproof never stands for one", () => {
  const runs = [controlRun({ id: "run-1" }), controlRun({ id: "run-2", exit_code: 1 }), counterproofRun({ id: "run-3" })];
  const key = { base: BASE, command: "node --test test/paginate.test.js" };
  assert.strictEqual(priorControl(runs, key).id, "run-2", "the latest one");
  assert.strictEqual(priorControl(runs, { ...key, base: "f".repeat(40) }), null);
  assert.strictEqual(priorControl(runs, { ...key, command: "npm test" }), null);
  assert.strictEqual(priorControl([counterproofRun()], key), null);
  assert.strictEqual(priorCounterproof(runs, { ...key, mount: `sha256:${"e".repeat(64)}` }), null, "a control is no counterproof");
});

test("runs are refused for a closed change", () => {
  const closed = { ...openBug(), status: "closed" };
  assertCode(() => recordRuns(closed, [checkRun()]), "change-closed");
});

test("the verdict is missing while an obligation is pending, then needs-decision, then ready", () => {
  const state = openBug();
  const missing = checkVerdict(state, { checks: [{ name: "test", command: "npm test" }] });
  assert.strictEqual(missing.verdict, "missing");
  assert.deepStrictEqual(
    missing.missing.map((entry) => entry.obligation),
    ["repro-test", "checks-pass"],
  );
  assert.match(missing.missing[0].reason, /no failing run/);

  const noChecks = checkVerdict(state, { checks: [] });
  assert.match(noChecks.missing.find((entry) => entry.obligation === "checks-pass").reason, /no checks declared in idd\/config.yaml/);

  const failed = checkVerdict(state, { checks: [{ name: "test" }], results: [{ name: "test", exit_code: 3 }] });
  assert.match(failed.missing.find((entry) => entry.obligation === "checks-pass").reason, /check test failed with exit code 3/);

  const settledState = structuredClone(state);
  for (const entry of settledState.obligations) entry.status = "withdrawn";
  settledState.gates.push({ id: "irreversible-operation", status: "open", reason: "drops a column" });
  const decision = checkVerdict(settledState, { checks: [] });
  assert.strictEqual(decision.verdict, "needs-decision");
  assert.strictEqual(decision.decision.gate, "irreversible-operation");

  settledState.gates[0] = { id: "irreversible-operation", status: "resolved", answer: "yes", source: "user" };
  assert.strictEqual(checkVerdict(settledState, { checks: [] }).verdict, "ready");
});

// E1.75: the question a feature owes is a decision, named where open-facts
// sits in the gate order.
test("a feature that owes a question needs a decision on open-facts", () => {
  const { citedCoverage } = require("./idd-facts.js");
  let state = recordIntent(null, { change: "add-codes", kind: "feature", summary: "Codes.", acceptance: "VERANO10 takes 10%.", coverage: citedCoverage() }).state;
  state = recordSignal(state, { id: "public-contract", reason: "public contract: touches src/api/codes.js", source: "diff" }).state;
  for (const entry of state.obligations) entry.status = "withdrawn";
  state.gates.push({ id: "irreversible-operation", status: "open", reason: "drops a column" });
  const verdict = checkVerdict(state, { checks: [] });
  assert.strictEqual(verdict.verdict, "needs-decision");
  assert.deepStrictEqual(verdict.decision, {
    gate: "open-facts",
    question: "Before the change is built, answer these behavior questions that neither the request nor the code settles.",
    reason: "public contract: touches src/api/codes.js: a feature with a public contract, persistent data or a security boundary asks at least one category",
  });
});

function openMigration() {
  let state = openBug();
  ({ state } = recordSignal(state, { id: "persistent-data", reason: "touches db/migrations/004.sql", source: "diff" }));
  ({ state } = recordSignal(state, { id: "public-contract", reason: "touches src/api/orders.js", source: "diff" }));
  return state;
}

function migrationRun(overrides = {}) {
  return { ...reproRun({ exit_code: 0 }), purpose: "migration-test", command: "npm run test:migrations", ...overrides };
}

test("a passing migration test with a plan satisfies the migration obligation on its tree only", () => {
  const recorded = recordRuns(openMigration(), [migrationRun()]);
  const plan = "additive column; old readers ignore it";
  const passed = settleMigration(recorded.state, { runId: recorded.ids[0], plan, recordedAt: AT });
  assert.strictEqual(passed.evidence, "ev-1");
  assert.deepStrictEqual(passed.state.evidence[0].detail, { run: "run-1", tree: TREE_A, plan });
  assert.strictEqual(obligation(passed.state, "migration-compat-and-test").status, "satisfied");
  assert.ok(validateState(passed.state).ok, validateState(passed.state).errors.join("; "));

  const same = settleTreeBound(passed.state, { tree: TREE_A });
  assert.strictEqual(obligation(same, "migration-compat-and-test").status, "satisfied");
  const moved = settleTreeBound(passed.state, { tree: TREE_B });
  assert.deepStrictEqual(obligation(moved, "migration-compat-and-test").evidence, []);
  assert.strictEqual(obligation(moved, "migration-compat-and-test").status, "pending");

  const failing = recordRuns(passed.state, [migrationRun({ exit_code: 1 })]);
  const reopened = settleMigration(failing.state, { runId: failing.ids[0], plan, recordedAt: AT });
  assert.strictEqual(reopened.evidence, null);
  assert.strictEqual(obligation(reopened.state, "migration-compat-and-test").status, "pending");
});

test("contract evidence needs a document, a test and this check's passing evidence", () => {
  const checks = recordRuns(openMigration(), [checkRun()]);
  const checked = settleChecks(checks.state, { tree: TREE_A, runIds: checks.ids, recordedAt: AT });
  const input = { tree: TREE_A, checkEvidence: checked.evidence, documents: ["api/openapi.yaml"], tests: ["src/api/orders.test.js"], recordedAt: AT };

  const settled = settleContract(checked.state, input);
  assert.strictEqual(settled.reason, null);
  assert.strictEqual(obligation(settled.state, "contract-spec-and-test").status, "satisfied");
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail, {
    tree: TREE_A,
    check: "ev-1",
    documents: ["api/openapi.yaml"],
    tests: ["src/api/orders.test.js"],
  });
  assert.ok(validateState(settled.state).ok, validateState(settled.state).errors.join("; "));

  const noDocument = settleContract(settled.state, { ...input, documents: [] });
  assert.match(noDocument.reason, /touches no contract document/);
  assert.strictEqual(obligation(noDocument.state, "contract-spec-and-test").status, "pending");
  assert.match(settleContract(checked.state, { ...input, tests: [] }).reason, /touches no test/);
  assert.match(settleContract(checked.state, { ...input, checkEvidence: null }).reason, /every check must pass/);
});

test("the verdict names how to prove the migration and contract obligations", () => {
  const verdict = checkVerdict(openMigration(), { checks: [], reasons: { "contract-spec-and-test": "the diff touches no test" } });
  const reasons = Object.fromEntries(verdict.missing.map((entry) => [entry.obligation, entry.reason]));
  assert.match(reasons["migration-compat-and-test"], /no passing migration test on the current tree/);
  assert.strictEqual(reasons["contract-spec-and-test"], "the diff touches no test");
});

test("REQ-idd-014 names every run purpose, run field and answer", () => {
  const spec = fs.readFileSync(path.join(__dirname, "..", "..", "openspec", "specs", "idd", "spec.md"), "utf8");
  const start = spec.indexOf("{#REQ-idd-014}");
  assert.ok(start !== -1, "REQ-idd-014 is missing");
  const end = spec.indexOf("### Requirement:", start);
  const section = spec.slice(start, end === -1 ? undefined : end);
  const runFields = ["id", "purpose", "command", "exit_code", "output_sha256", "tree", "recorded_at", "name"];
  for (const name of [...RUN_PURPOSES, ...runFields, "missing", "needs-decision", "ready", "not-a-git-repo", "base"]) {
    assert.ok(section.includes(`\`${name}\``), `REQ-idd-014 must name ${name}`);
  }
});

test("the repro reason says what the next run must show", () => {
  const red = recordRuns(openBug(), [reproRun()]).state;
  const verdict = checkVerdict(red, { checks: [] });
  assert.match(verdict.missing[0].reason, /run the same command again after the fix/);
});

// ---------------------------------------------------------------------------
// adr-impact-declaration settles at check (E3.1, REQ-idd-020)
// ---------------------------------------------------------------------------

const NEW_ADR = "docs/architecture/decisions/0012-modulos-por-eventos.md";
const GOOD_RECORD = Object.freeze({ exists: true, errors: [], id: "0012", cites: ["0002", "0012"] });

function declaring(refs = [{ kind: "adr", id: "0002" }]) {
  let { state } = recordSignal(openBug(), { id: "adr-or-quality-attribute", reason: "declared ADR 0002", source: "declaration" });
  ({ state } = recordReferences(state, refs));
  return state;
}

function impactOf(state) {
  return state.obligations.find((entry) => entry.id === "adr-impact-declaration");
}

test("a conforming declaration settles at check with the references it covers", () => {
  const state = recordImpact(declaring(), { kind: "adr", id: "0002", impact: "conforms", reason: "keeps direct calls" }).state;
  const settled = settleImpacts(state, { records: {}, recordedAt: AT });
  assert.strictEqual(settled.reason, null);
  assert.strictEqual(impactOf(settled.state).status, "satisfied");
  const evidence = settled.state.evidence.find((entry) => entry.id === settled.evidence);
  assert.deepStrictEqual(evidence.detail, { refs: ["adr:0002 conforms"], records: [] });
  assert.deepStrictEqual(validateState(settled.state), { ok: true, errors: [] });

  // A second check on the same declaration keeps the evidence it has.
  const again = settleImpacts(settled.state, { records: {}, recordedAt: AT });
  assert.strictEqual(again.evidence, settled.evidence);
  assert.strictEqual(again.state.evidence.length, settled.state.evidence.length);
});

test("a run that counts as the check keeps impact evidence of its tree only, and leaves the fitness checks to check (E4.15)", () => {
  let state = recordImpact(declaring(), { kind: "adr", id: "0002", impact: "conforms", reason: "keeps direct calls" }).state;
  state = recordRuns(state, [{ purpose: "fitness", ref: "adr:0002", command: "node boundary.js", exit_code: 0, output_sha256: DIGEST, tree: TREE_A, recorded_at: AT }]).state;
  const checked = settleImpacts(state, { records: {}, fitness: { tree: TREE_A, runIds: ["run-1"] }, recordedAt: AT });
  assert.strictEqual(impactOf(checked.state).status, "satisfied");

  const sameTree = deferImpacts(checked.state, { tree: TREE_A });
  assert.deepStrictEqual([impactOf(sameTree.state), sameTree.reason], [impactOf(checked.state), null]);

  const moved = deferImpacts(checked.state, { tree: TREE_B });
  assert.deepStrictEqual(impactOf(moved.state), { ...impactOf(checked.state), status: "pending", evidence: [] });
  assert.strictEqual(moved.reason, "its fitness checks run only in ospec check: ospec check --change fix-pagination");
  assert.strictEqual(deferImpacts(state, { tree: TREE_A }).reason, moved.reason, "never settled by a check");
  assert.deepStrictEqual(deferImpacts(openBug(), { tree: TREE_A }), { state: openBug(), reason: null }, "without the obligation");
});

test("an undeclared impact or an unanswered gate keeps the declaration pending with its reason", () => {
  const undeclared = settleImpacts(declaring(), { records: {}, recordedAt: AT });
  assert.strictEqual(impactOf(undeclared.state).status, "pending");
  assert.match(undeclared.reason, /declare the impact on ADR 0002: ospec record impact --change fix-pagination --adr 0002/);

  const amended = recordImpact(declaring(), { kind: "adr", id: "0002", impact: "amends", reason: "events" }).state;
  const waiting = settleImpacts(amended, { records: {}, recordedAt: AT });
  assert.match(waiting.reason, /ADR 0002 amends: the user answers adr-amend-or-contradict first/);

  // E1.69: a raise after the answer opened the gate again.
  let raised = recordImpact(declaring([{ kind: "adr", id: "0002" }, { kind: "adr", id: "0004" }]), { kind: "adr", id: "0002", impact: "contradicts", reason: "events" }).state;
  raised = recordImpact(raised, { kind: "adr", id: "0004", impact: "conforms", reason: "one store" }).state;
  raised = recordGate(raised, { id: "adr-amend-or-contradict", action: "resolve", answer: "accepted", source: "user" }).state;
  assert.strictEqual(settleImpacts(raised, { records: {}, recordedAt: AT }).reason, null);
  raised = recordImpact(raised, { kind: "adr", id: "0004", impact: "contradicts", reason: "two stores" }).state;
  assert.match(settleImpacts(raised, { records: {}, recordedAt: AT }).reason, /ADR 0002 contradicts: the user answers adr-amend-or-contradict first/);
  raised = recordGate(raised, { id: "adr-amend-or-contradict", action: "resolve", answer: "accepted too", source: "user" }).state;
  const settled = settleImpacts(raised, { records: {}, recordedAt: AT });
  assert.strictEqual(settled.reason, null);
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail.refs, ["adr:0002 contradicts", "adr:0004 contradicts"]);
});

// E1.64 idd-config-in-diff: a passing run on the tree of its failing run
// closes no pair, and the reason says so.
test("[E1.64] a passing run on the same tree as its failing run says nothing the tree covers changed", () => {
  const same = recordRuns(openBug(), [reproRun(), reproRun({ exit_code: 0 })]).state;
  assert.strictEqual(
    checkVerdict(same, { checks: [] }).missing[0].reason,
    "the passing run run-2 ran on the same tree as the failing run run-1: nothing git sees changed between them, so an ignored file or something outside the repository made it pass; put the fix in a file of the project, then run the same command again",
  );
  const red = recordRuns(openBug(), [reproRun()]).state;
  assert.strictEqual(checkVerdict(red, { checks: [] }).missing[0].reason, "a failing run is recorded: run the same command again after the fix");
  // A later failing run on another tree is the one to pair.
  const moved = recordRuns(same, [reproRun({ tree: TREE_B })]).state;
  assert.strictEqual(checkVerdict(moved, { checks: [] }).missing[0].reason, "a failing run is recorded: run the same command again after the fix");
});

test("an amendment needs its new ADR to exist, pass the lint, be new and cite the amended ADR", () => {
  let state = recordImpact(declaring(), { kind: "adr", id: "0002", impact: "amends", reason: "events" }).state;
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "amend it", source: "user" }).state;
  assert.match(settleImpacts(state, { records: {}, recordedAt: AT }).reason, /write the new ADR under docs\/architecture\/decisions\/ and attach it/);

  state = recordImpact(state, { kind: "adr", id: "0002", record: NEW_ADR }).state;
  const cases = [
    [{ exists: false }, /0012-modulos-por-eventos\.md does not exist/],
    [{ ...GOOD_RECORD, errors: ["/date: missing required property \"date\""] }, /fails the decision-record lint: \/date/],
    [{ ...GOOD_RECORD, id: "0002" }, /rewrites ADR 0002: an accepted ADR is never rewritten/],
    [{ ...GOOD_RECORD, cites: ["0012"] }, /must cite the ADR 0002 it amends/],
  ];
  for (const [read, reason] of cases) {
    const settled = settleImpacts(state, { records: { [NEW_ADR]: read }, recordedAt: AT });
    assert.match(settled.reason, reason);
    assert.strictEqual(impactOf(settled.state).status, "pending");
  }
  const settled = settleImpacts(state, { records: { [NEW_ADR]: GOOD_RECORD }, recordedAt: AT });
  assert.strictEqual(settled.reason, null);
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail, { refs: ["adr:0002 amends"], records: [NEW_ADR] });

  // The new ADR breaking later reopens the declaration.
  const broken = settleImpacts(settled.state, { records: { [NEW_ADR]: { exists: false } }, recordedAt: AT });
  assert.strictEqual(impactOf(broken.state).status, "pending");
});

// E1.113: what check asks for before it runs anything.
test("[E1.113] the missing declarations are every reason of the references the diff derives that no fitness check decides", () => {
  const refs = [{ kind: "adr", id: "0002" }, { kind: "adr", id: "0004" }, { kind: "adr", id: "0006" }, { kind: "scenario", id: "module-integration" }];
  const fromDiff = refs.slice(1);
  let state = declaring(refs);
  const missing = (records = {}) => missingDeclarations(state, { references: fromDiff, records });
  const declare = (id) => `declare the impact on ${id}: ospec record impact --change fix-pagination ${id.startsWith("ADR") ? `--adr ${id.slice(4)}` : `--quality ${id.slice(9)}`} --impact <none|conforms|amends|supersedes|contradicts> --reason <why>`;
  assert.deepStrictEqual(missing(), [declare("ADR 0004"), declare("ADR 0006"), declare("scenario module-integration")], "all at once, not ADR 0002 of the plan only");

  state = recordImpact(state, { kind: "adr", id: "0004", impact: "amends", reason: "events" }).state;
  state = recordImpact(state, { kind: "adr", id: "0006", impact: "conforms", reason: "keeps it" }).state;
  state = recordImpact(state, { kind: "scenario", id: "module-integration", impact: "none", reason: "untouched" }).state;
  assert.deepStrictEqual(missing(), ["ADR 0004 amends: the user answers adr-amend-or-contradict first"]);
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "amend it", source: "user" }).state;
  assert.match(missing()[0], /^ADR 0004 amends: write the new ADR under docs\/architecture\/decisions\/ and attach it with ospec record impact --change fix-pagination --adr 0004 --record <path>$/);

  state = recordImpact(state, { kind: "adr", id: "0004", record: NEW_ADR }).state;
  assert.deepStrictEqual(missing(), [`${NEW_ADR} does not exist`]);
  assert.match(missing({ [NEW_ADR]: { ...GOOD_RECORD, errors: ["/date: missing"] } })[0], /fails the decision-record lint/);
  assert.deepStrictEqual(missing({ [NEW_ADR]: { ...GOOD_RECORD, cites: ["0004"] } }), [], "a valid new ADR leaves nothing to declare");
  assert.deepStrictEqual(missingDeclarations(state, { records: {} }), [], "no reference from the diff asks for nothing");
});

test("a contradiction or a scenario amendment needs only the user's answer", () => {
  let state = declaring([{ kind: "adr", id: "0002" }, { kind: "scenario", id: "deterministic-resume" }]);
  state = recordImpact(state, { kind: "adr", id: "0002", impact: "contradicts", reason: "a shortcut" }).state;
  state = recordImpact(state, { kind: "scenario", id: "deterministic-resume", impact: "amends", reason: "replays" }).state;
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "accept both", source: "user" }).state;
  const settled = settleImpacts(state, { records: {}, recordedAt: AT });
  assert.strictEqual(settled.reason, null);
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail.refs, ["adr:0002 contradicts", "scenario:deterministic-resume amends"]);
});

test("a change without the ADR signal settles nothing", () => {
  const settled = settleImpacts(openBug(), { records: {}, recordedAt: AT });
  assert.deepStrictEqual([settled.evidence, settled.reason], [null, null]);
  assert.deepStrictEqual(settled.state, openBug());
});

// ---------------------------------------------------------------------------
// Fitness runs settle with the impact declaration (E3.3, REQ-idd-022)
// ---------------------------------------------------------------------------

function fitnessRun(overrides = {}) {
  return { purpose: "fitness", ref: "adr:0002", command: "node --test boundary.test.js", exit_code: 0, output_sha256: DIGEST, tree: TREE_A, recorded_at: AT, ...overrides };
}

function conforming() {
  return recordImpact(declaring(), { kind: "adr", id: "0002", impact: "conforms", reason: "keeps direct calls" }).state;
}

test("[E1.70] only a matching ADR failure on this base settles, on the tree that ran it", () => {
  const baseline = { base: BASE, ref: "adr:0002", command: "node boundary.js", exit_code: 1, output_sha256: DIGEST };
  const failure = fitnessRun({ command: baseline.command, exit_code: 1, baseline });
  const settle = (runs, tree = TREE_A) => {
    const { state, ids } = recordRuns({ ...conforming(), base: BASE }, runs);
    return settleImpacts(state, { fitness: { tree, runIds: ids }, recordedAt: AT });
  };
  const { state } = settle([failure, fitnessRun()]);
  assert.strictEqual(impactOf(state).status, "satisfied");
  assert.deepStrictEqual(state.evidence.at(-1).detail.fitness, ["run-2"]);
  assert.deepStrictEqual(state.evidence.at(-1).detail.baseline_failures, ["run-1"]);
  assert.deepStrictEqual(validateState(state), { ok: true, errors: [] });
  assert.deepStrictEqual(currentFitnessRuns(state).map((run) => run.exit_code), [1, 0]);
  assert.match(settle([failure], TREE_B).reason, /tree changed/);
  assert.match(settle([failure, fitnessRun({ exit_code: 1 })]).reason, /node --test boundary/);
  const ref = "scenario:latency";
  assert.match(settle([{ ...failure, ref, baseline: { ...baseline, ref } }]).reason, /quality scenario latency/);
  assert.match(settle([{ ...failure, baseline: { error: "ETIMEDOUT" } }]).reason, /base.*ETIMEDOUT/);
  const moved = { ...state, base: "d".repeat(40) };
  assert.strictEqual(impactOf(deferImpacts(moved, { tree: TREE_A }).state).status, "pending");
});

test("[REQ-idd-022] passing fitness runs settle the declaration and are named in its evidence", () => {
  const { state, ids } = recordRuns(conforming(), [fitnessRun(), fitnessRun({ command: "npm run lint:deps" })]);
  const settled = settleImpacts(state, { records: {}, fitness: { tree: TREE_A, runIds: ids }, recordedAt: AT });
  assert.strictEqual(settled.reason, null);
  assert.strictEqual(impactOf(settled.state).status, "satisfied");
  assert.deepStrictEqual(settled.state.evidence.at(-1).detail, { refs: ["adr:0002 conforms"], records: [], tree: TREE_A, fitness: ["run-1", "run-2"] });
  assert.deepStrictEqual(validateState(settled.state), { ok: true, errors: [] });
});

test("[REQ-idd-022] a failing fitness run reopens the declaration with a reason naming its ADR", () => {
  const first = recordRuns(conforming(), [fitnessRun()]);
  const settled = settleImpacts(first.state, { records: {}, fitness: { tree: TREE_A, runIds: first.ids }, recordedAt: AT });
  assert.strictEqual(impactOf(settled.state).status, "satisfied");

  const second = recordRuns(settled.state, [fitnessRun({ tree: TREE_B, exit_code: 1 })]);
  const failed = settleImpacts(second.state, { records: {}, fitness: { tree: TREE_B, runIds: second.ids }, recordedAt: AT });
  assert.strictEqual(failed.evidence, null);
  assert.strictEqual(impactOf(failed.state).status, "pending");
  assert.strictEqual(failed.reason, "ADR 0002: fitness check `node --test boundary.test.js` failed with exit code 1");
  assert.match(checkVerdict(failed.state, { checks: [], reasons: { "adr-impact-declaration": failed.reason } }).missing.find((entry) => entry.obligation === "adr-impact-declaration").reason, /^ADR 0002: fitness check/);
});

test("[REQ-idd-022] a fitness failure is reported before an undeclared impact, and a moving tree does not settle", () => {
  const { state, ids } = recordRuns(declaring(), [fitnessRun({ exit_code: 3 })]);
  assert.match(settleImpacts(state, { records: {}, fitness: { tree: TREE_A, runIds: ids }, recordedAt: AT }).reason, /^ADR 0002: fitness check .* exit code 3$/);
  const moved = recordRuns(conforming(), [fitnessRun()]);
  assert.match(settleImpacts(moved.state, { records: {}, fitness: { tree: TREE_B, runIds: moved.ids }, recordedAt: AT }).reason, /the tree changed while the fitness checks ran/);
});

test("[REQ-idd-022] fitness runs are a run purpose", () => {
  assert.ok(RUN_PURPOSES.includes("fitness"));
});

test("checks that differ from the base open one checks-changed entry per set (B7)", () => {
  const base = [{ name: "test", command: "npm test" }];
  const trivial = [{ name: "test", command: "true" }];
  const same = settleChecksChange(openBug(), { baseChecks: base, checks: base });
  assert.deepStrictEqual(same.gates, [], "the base checks need no answer");

  const opened = settleChecksChange(openBug(), { baseChecks: base, checks: trivial });
  assert.deepStrictEqual(opened.gates, [
    {
      id: "checks-changed",
      status: "open",
      reason: "idd/config.yaml declares test: true, and the base declares test: npm test",
      checks: trivial,
      config: { strict_tdd: false, impact: {}, contracts: {} },
    },
  ]);
  assert.ok(validateState(opened).ok, validateState(opened).errors.join("; "));
  assert.match(settleChecksChange(openBug(), { baseChecks: [], checks: trivial }).gates[0].reason, /the base declares no checks$/);
  // The paths of a scoped check are part of what the answer approves (E1.67).
  const scoped = [...base, { name: "e2e", command: "npm run e2e", paths: ["src/**"] }];
  const widened = [...base, { name: "e2e", command: "npm run e2e", paths: ["src/**", "lib/**"] }];
  const rescoped = settleChecksChange(openBug(), { baseChecks: scoped, checks: widened });
  assert.strictEqual(rescoped.gates[0].reason, "idd/config.yaml declares test: npm test; e2e: npm run e2e (paths src/**, lib/**), and the base declares test: npm test; e2e: npm run e2e (paths src/**)");
  assert.ok(validateState(rescoped).ok, validateState(rescoped).errors.join("; "));
  assert.deepStrictEqual(settleChecksChange(openBug(), { baseChecks: scoped, checks: scoped }).gates, [], "the same scope needs no answer");

  // An entry nobody answered follows the checks, and leaves with them.
  const lint = [...trivial, { name: "lint", command: "npm run lint" }];
  const followed = settleChecksChange(opened, { baseChecks: base, checks: lint });
  assert.deepStrictEqual(followed.gates.map((gate) => [gate.status, gate.checks]), [["open", lint]]);
  assert.deepStrictEqual(settleChecksChange(followed, { baseChecks: base, checks: base }).gates, []);

  // An answer approves the set it was asked about, and only that one.
  const resolved = recordGate(opened, { id: "checks-changed", action: "resolve", answer: "Yes, true.", source: "user" }).state;
  assert.strictEqual(settleChecksChange(resolved, { baseChecks: base, checks: trivial }).gates.length, 1);
  const again = settleChecksChange(resolved, { baseChecks: base, checks: lint });
  assert.deepStrictEqual(again.gates.map((gate) => gate.status), ["resolved", "open"]);
  assert.deepStrictEqual(settleChecksChange(again, { baseChecks: base, checks: trivial }).gates.map((gate) => gate.status), ["resolved"], "an approved set drops the open entry");
});

// E1.53: strict_tdd, impact and contracts are contrasted with the base too.
test("[E1.53] ceremony settings that differ from the base open checks-changed with the settings the answer approves", () => {
  const checks = [{ name: "test", command: "npm test" }];
  const base = ceremonyConfig({ strictTdd: true, impact: { exclude: ["b/**", "a/**"] } });
  // Who builds changes no obligation, so `delegation` is not compared.
  assert.deepStrictEqual(ceremonyConfig({ delegation: "auto" }), ceremonyConfig({ delegation: "off" }));
  assert.deepStrictEqual(base, { strict_tdd: true, impact: { exclude: ["a/**", "b/**"] }, contracts: {} }, "a list is a set");
  assert.deepStrictEqual(settleChecksChange(openBug(), { baseChecks: checks, checks, baseConfig: base, config: ceremonyConfig({ strictTdd: true, impact: { exclude: ["a/**", "b/**", "a/**"] } }) }).gates, []);

  const lowered = ceremonyConfig({ strictTdd: false, impact: { exclude: ["a/**", "b/**", "src/auth/**"] }, contracts: { defaults: false } });
  const opened = settleChecksChange(openBug(), { baseChecks: checks, checks, baseConfig: base, config: lowered });
  assert.deepStrictEqual(opened.gates.map((gate) => [gate.id, gate.status, gate.checks, gate.config]), [["checks-changed", "open", checks, lowered]]);
  assert.strictEqual(
    opened.gates[0].reason,
    "strict_tdd is false, and true at the base; impact declares exclude [a/**, b/**, src/auth/**], and the base declares exclude [a/**, b/**]; contracts declares defaults false, and the base declares nothing",
  );
  assert.ok(validateState(opened).ok, validateState(opened).errors.join("; "));

  const resolved = recordGate(opened, { id: "checks-changed", action: "resolve", answer: "Yes.", source: "user" }).state;
  assert.strictEqual(settleChecksChange(resolved, { baseChecks: checks, checks, baseConfig: base, config: lowered }).gates.length, 1, "the answer approves these settings");
  const other = settleChecksChange(resolved, { baseChecks: checks, checks, baseConfig: base, config: ceremonyConfig({ strictTdd: false }) });
  assert.deepStrictEqual(other.gates.map((gate) => gate.status), ["resolved", "open"], "other settings need another answer");

  // E1.68: the build scripts a project declares are ceremony too.
  const declared = settleChecksChange(openBug(), { baseChecks: checks, checks, baseConfig: base, config: ceremonyConfig({ strictTdd: true, impact: { exclude: ["a/**", "b/**"], build_scripts: ["scripts/**"] } }) });
  assert.strictEqual(declared.gates[0].reason, "impact declares build_scripts [scripts/**], exclude [a/**, b/**], and the base declares exclude [a/**, b/**]");

  // An entry recorded before E1.53 approved its checks with the base settings.
  const legacy = { ...structuredClone(resolved), gates: [{ ...resolved.gates[0], config: undefined }] };
  delete legacy.gates[0].config;
  assert.ok(validateState(legacy).ok);
  assert.strictEqual(settleChecksChange(legacy, { baseChecks: checks, checks, baseConfig: base, config: base }).gates.length, 1);
  assert.deepStrictEqual(settleChecksChange(legacy, { baseChecks: checks, checks, baseConfig: base, config: lowered }).gates.map((gate) => gate.status), ["resolved", "open"]);
});

test("count warnings refer only to test commands in the closing evidence", () => {
  const runs = recordRuns(openBug(), [
    checkRun(), checkRun({ name: "suite", command: "npx vitest run" }),
    checkRun({ tests: 1 }), checkRun({ name: "build", command: "npm run build" }),
  ]);
  const settled = settleChecks(runs.state, { tree: TREE_A, runIds: runs.ids.slice(1), recordedAt: AT });
  assert.deepStrictEqual(testCountWarnings(settled.state), ["check suite: could not verify the test count"]);
});
