"use strict";

// E1.2 ospec-cli-core: `next` and `status` are pure, deterministic reads of
// idd-state/v1 (openspec/specs/idd/spec.md, REQ-idd-011). The reference
// fixtures of E1.1 pin the expected next step of each change type.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const { HOW, answerSignalOf, foundationSuggestion, nextForChange, nextForProject, reconcileNext, statusOf } = require("./idd-next.js");
const { recordEvidence, recordGate, recordImpact, recordIntent, recordPlan, recordReferences, recordRetract, recordRisk, recordSignal } = require("./idd-record.js");
const { FEATURE_CATEGORIES } = require("./idd-facts.js");

const FIXTURES_DIR = path.join(__dirname, "..", "fixtures", "idd");
const NO_OPEN_FACTS = Object.freeze({ noOpenFacts: true, basis: "The request fixes every behavior." });

// A feature that asked one category, as one with a public contract,
// persistent data or a security boundary does (E1.75).
function askedCoverage() {
  return require("./idd-facts.js")
    .citedCoverage()
    .map((entry) => (entry.category === "inputs" ? { category: "inputs", question: "¿Se admiten más de 200 caracteres?" } : entry));
}

test("[E1.82] the dialog's view of a gate names the change that replaces an abandoned one", () => {
  const { dialogView } = require("./idd-next.js");
  const { recordAbandon } = require("./idd-record.js");
  const open = recordIntent(null, { change: "improve-login", kind: "docs", summary: "Fix a typo.", acceptance: "No typo.", ...NO_OPEN_FACTS }).state;
  const view = (supersededBy) => {
    const { state } = recordAbandon(open, { reason: "replaced", supersededBy, supersededKnown: true });
    return JSON.parse(dialogView(state, state.gates.find((gate) => gate.id === "abandon" && gate.status === "open")));
  };
  assert.deepStrictEqual(view("next-login").slice(2), ["replaced", [], "next-login"]);
  assert.notDeepStrictEqual(view("next-login"), view("other-login"));
  assert.strictEqual(view(undefined)[4], null);
});

// The mod of v2.214.0 sends the five elements of the gate as next gives them,
// [gate, question, reason, questions, superseded_by], and the CLI of that
// version compares those: a gate without options shows exactly them, so a mod
// and a CLI of either version agree on it, and only a gate with options adds
// them sixth (E1.158).
test("[E1.158] a gate without options shows the five elements of v2.214.0, and the options follow only on a gate that has them", () => {
  const { dialogView } = require("./idd-next.js");
  const v2140 = (decision) => JSON.stringify([decision.gate, decision.question, decision.reason ?? null, decision.questions ?? [], decision.superseded_by ?? null]);
  const open = recordIntent(null, { change: "improve-login", kind: "docs", summary: "Fix a typo.", acceptance: "No typo.", ...NO_OPEN_FACTS }).state;
  const gates = [
    recordGate(open, { id: "irreversible-operation", action: "open", reason: "drop the old pages" }).state,
    recordGate(open, { id: "user-decision", action: "open", reason: "Ship it today?" }).state,
    recordIntent(null, { change: "improve-login", kind: "bug", summary: "s", acceptance: "a", openFacts: ["Is it 200 at most?"] }).state,
  ];
  for (const state of gates) {
    const view = dialogView(state, state.gates[0]);
    assert.strictEqual(view, v2140(nextForChange(state).pending_decision), view);
    assert.strictEqual(JSON.parse(view).length, 5);
  }
  const optioned = recordGate(open, { id: "user-decision", action: "open", reason: "Ship it today?", compare: ["preference"], options: ["Today: the fix is ready", "Tomorrow: after the review"] }).state;
  const options = [{ question: "Ship it today?", options: [{ label: "Today", why: "the fix is ready" }, { label: "Tomorrow", why: "after the review" }] }];
  assert.strictEqual(dialogView(optioned, optioned.gates[0]), JSON.stringify([...JSON.parse(v2140(nextForChange(optioned).pending_decision)), options]));
});

function answered(state) {
  return recordGate(state, { id: "open-facts", action: "resolve", answer: "No, 200 como máximo.", source: "user" }).state;
}

function loadFixtures() {
  return fs
    .readdirSync(FIXTURES_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8")));
}

// Builds the state a fixture reaches through the record reducers, recording its
// expected signals in the given order.
function stateFromFixture(fixture, signalOrder = (ids) => ids) {
  const { input, expected } = fixture;
  const feature = !input.intent.ambiguous && input.intent.kind === "feature";
  const intent = input.intent.ambiguous
    ? { change: fixture.id, ambiguous: true, request: input.request }
    : {
        change: fixture.id,
        kind: input.intent.kind,
        summary: input.intent.summary,
        acceptance: input.intent.acceptance,
        ...(feature ? { coverage: askedCoverage() } : NO_OPEN_FACTS),
      };
  let state = recordIntent(null, intent).state;
  if (feature) state = answered(state);
  if (!input.intent.ambiguous) {
    state = recordPlan(state, {
      paths: input.paths,
      workUnits: input.work_units,
      nonObviousDecision: input.non_obvious_decision,
      operations: input.operations,
    }).state;
  }
  for (const id of signalOrder(expected.signals.filter((s) => s !== "always"))) {
    state = recordSignal(state, { id, reason: `fixture ${fixture.id}`, source: "declaration" }).state;
  }
  // Declared architecture references and their impacts (E3.1): a gated impact
  // opens adr-amend-or-contradict itself.
  const architecture = input.architecture;
  if (architecture) {
    const refs = [...architecture.adrs.map((id) => ({ kind: "adr", id })), ...architecture.quality.map((id) => ({ kind: "scenario", id }))];
    state = recordReferences(state, refs).state;
    for (const entry of architecture.impacts) {
      const ref = entry.adr ? { kind: "adr", id: entry.adr } : { kind: "scenario", id: entry.quality };
      state = recordImpact(state, { ...ref, impact: entry.impact, reason: entry.reason }).state;
    }
  }
  for (const id of expected.gates.filter((g) => g !== "ambiguous-intent")) {
    state = recordGate(state, { id, action: "open", reason: `fixture ${fixture.id}` }).state;
  }
  return state;
}

// An opened change whose plan is declared, so next moves on to its obligations.
function planned(input) {
  return recordPlan(recordIntent(null, input).state, { paths: ["src/a.js"] }).state;
}

test("[E1.169] estimate distinct planned paths and balance a chain without changing the next step", () => {
  const open = recordIntent(null, { change: "options", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  const files = Array.from({ length: 33 }, (_, i) => `src/${i % 3}/file-${i}.js`);
  const plan = (n, workUnits) => recordPlan(open, { paths: [...files.slice(0, n).reverse(), "./src/0/file-0.js"], workUnits }).state;
  const clean = { diffSize: { paths: [], lines: 0 } };
  const split = (state, context = clean) => nextForChange(state, context).suggestions?.find(s => s.id === "plan-split");
  assert.strictEqual(split(plan(16, 3)), undefined);
  for (const [n, units, sizes] of [[17, 1, [9, 8]], [20, 3, [7, 7, 6]], [33, 2, [11, 11, 11]], [17, 1000, Array(17).fill(1)]]) {
    const state = plan(n, units);
    const result = split(state);
    assert.strictEqual(result.estimated_lines, n * 25);
    assert.strictEqual(result.budget_lines, 400);
    assert.deepStrictEqual(result.changes.map(c => c.unit), sizes.map((_, i) => i + 1));
    assert.deepStrictEqual(result.changes.map(c => c.paths.length), sizes);
    assert.deepStrictEqual(result.changes.flatMap(c => c.paths), files.slice(0, n).sort());
    assert.deepStrictEqual(nextForChange(state, clean).next_step, nextForChange(state).next_step);
  }
  const state = plan(20, 3);
  assert.strictEqual(split({ ...state, pause_reason: "wait" }), undefined);
  assert.strictEqual(split(recordGate(state, { id: "user-decision", action: "open", reason: "Wait?" }).state), undefined);
  assert.strictEqual(split(recordSignal(state, { id: "public-contract", reason: "api", source: "diff" }).state), undefined);
  assert.strictEqual(split({ ...state, runs: [{ purpose: "checks" }] }), undefined);
});

test("[E1.87] spawn context refers to the literal log and separates a unit from the read-only plan", () => {
  const { buildCandidate, startTrustReview } = require("./idd-review.js");
  const intent = recordIntent(null, { change: "policy", kind: "refactor", summary: "s", acceptance: "a",
    request: "private request", ...NO_OPEN_FACTS }).state;
  const plan = recordPlan(intent, { paths: ["src/a.js", "src/./b.js", "src/b.js"], workUnits: 2 }).state;
  const logged = recordSignal(plan, { id: "multi-unit-or-decision", reason: "two units", source: "declaration" }).state;
  const open = recordSignal(logged, { id: "security-boundary", reason: "policy", source: "diff" }).state;
  const worker = { groups: [["src/a.js"], ["src/b.js"]], unit: 2, tree: "a".repeat(40) };
  const log = { path: "idd/policy/change.md", section: "Request and answers", entries: 1 };
  assert.strictEqual(nextForChange(open).spawn_context, undefined);
  const building = nextForChange({ ...open, worker });
  assert.deepStrictEqual(building.worker.paths, ["src/b.js"]);
  assert.deepStrictEqual(building.spawn_context, { has_request: true, request_log: log });
  assert.deepStrictEqual(nextForChange({ ...plan, worker }).spawn_context, { has_request: true });

  const candidate = buildCandidate({ candidateTree: worker.tree, baseTree: "b".repeat(40), baseBlobs: new Map(),
    candidateBlobs: new Map([["src/a.js", "c".repeat(40)]]), numstat: [{ path: "src/a.js", added: 2, deleted: 0 }] });
  const { state, request } = startTrustReview(open, { candidate });
  const [review] = statusOf([state]).changes;
  assert.deepStrictEqual(review.spawn_context, { ...building.spawn_context, paths: ["src/b.js", "src/a.js"] });
  assert.deepStrictEqual(request.paths, ["src/a.js"]);
  assert.strictEqual(review.execution_diagnostic.request_digest, request.request_digest);
  assert.doesNotMatch(JSON.stringify(review), /private request/);
  assert.strictEqual(statusOf([{ ...state, pause_reason: "wait" }]).changes[0].spawn_context, undefined);
});

test("a review summary preserves the outcome without inventing a request or allowing dispatch", () => {
  const change = planned({ change: "policy", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const state = recordSignal(change, { id: "security-boundary", reason: "policy", source: "diff" }).state;
  state.reviews = [{ schema_version: 2, lineage_id: "review-1", status: "exhausted" }];
  const next = nextForChange(state);
  const status = statusOf([state]).changes[0];
  assert.strictEqual(next.review_outcome.evidence, "pending");
  assert.deepStrictEqual(next.review_outcome, status.review_outcome);
  assert.strictEqual(next.execution_diagnostic, undefined);
  assert.strictEqual(status.execution_diagnostic, undefined);
  assert.strictEqual(next.next_step.obligation, "trust-review");
  assert.strictEqual(next.next_step.command, null);
  const resumed = reconcileNext(next, state, { change: state.change, role: "review-trust", exclusive: true,
    stage: "launch", process: "denied", first_dispatch: true, authorized: true });
  assert.strictEqual(resumed.recovery.action, "blocked");
  assert.strictEqual(resumed.next_step.command, null);
});

test("resuming a marked request blocks dispatch even after a claimed pre-launch denial", () => {
  const { buildCandidate, startTrustReview, recordIncompleteReview } = require("./idd-review.js");
  const change = "check-policy";
  const plannedChange = planned({ change, kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const open = recordSignal(plannedChange, { id: "security-boundary", reason: "policy", source: "diff" }).state;
  const tree = "a".repeat(40);
  const candidate = buildCandidate({ candidateTree: tree, baseTree: "b".repeat(40), baseBlobs: new Map(),
    candidateBlobs: new Map([["src/a.js", "c".repeat(40)]]), numstat: [{ path: "src/a.js", added: 2, deleted: 0 }] });
  const { state, request } = startTrustReview(open, { candidate });
  const identity = { role: request.reviewer, request_digest: request.request_digest };
  const observation = { ...identity, change, exclusive: true, stage: "launch", process: "denied", first_dispatch: true, authorized: true };
  const workspace = { tree: () => tree, receiptFor: () => null, lineCounter: () => () => 2 };
  const reconcile = current => reconcileNext(nextForChange(current), current, observation, workspace);
  assert.strictEqual(reconcile(state).recovery.action, "first-dispatch");
  assert.strictEqual(reconcile(state).execution_diagnostic.started, "no");
  assert.match(reconcile(state).execution_diagnostic.resume, /first dispatch/);
  const result = { ...identity, verified: ["expiry at src/a.js:1"], pending: ["revocation"], cause: "host limit" };
  const marked = recordIncompleteReview(state, { result, recordedAt: "2026-12-21T00:00:00.000Z" }).state;
  const resumed = JSON.parse(JSON.stringify(marked));
  const next = nextForChange(resumed);
  assert.deepStrictEqual(next.review_outcome, statusOf([resumed]).changes[0].review_outcome);
  assert.deepStrictEqual(next.review_outcome, { stage: "unknown", process: "unknown", cause: "partial-coverage",
    result: "incomplete", evidence: "pending", incomplete: marked.incomplete_reviews[0] });
  assert.match(next.next_step.how, /do not repeat or replace/);
  assert.strictEqual(reconcile(resumed).recovery.action, "blocked");
  assert.strictEqual(reconcile(resumed).next_step.command, null);
  assert.strictEqual(reconcile(resumed).execution_diagnostic.cause, "partial-coverage");
  assert.match(next.execution_diagnostic.resume, /cannot identify.*successor/);
  const gate = recordGate(resumed, { id: "user-decision", action: "open", reason: "private question" }).state;
  assert.match(reconcile(gate).execution_diagnostic.resume, /user-decision/);
  const resolved = recordGate(gate, { id: "user-decision", action: "resolve", answer: "private answer", source: "user" }).state;
  const diagnostic = nextForChange(resolved).execution_diagnostic;
  assert.deepStrictEqual(diagnostic, statusOf([resolved]).changes[0].execution_diagnostic);
  assert.doesNotMatch(JSON.stringify(diagnostic), /private|user-decision|dispatch/);
  assert.ok(diagnostic.preserved.includes("1 recorded answer"));
  assert.deepStrictEqual(resumed, marked);
});

test("a partial validation keeps its consumed correction and exposes only safe identity and counts", () => {
  const { buildCandidate, startTrustReview, recordTrustFindings, correctTrustReview, recordIncompleteReview } = require("./idd-review.js");
  const plannedChange = planned({ change: "policy", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const open = recordSignal(plannedChange, { id: "security-boundary", reason: "policy", source: "diff" }).state;
  const candidate = buildCandidate({ candidateTree: "a".repeat(40), baseTree: "b".repeat(40), baseBlobs: new Map(),
    candidateBlobs: new Map([["src/a.js", "c".repeat(40)]]), numstat: [{ path: "src/a.js", added: 10, deleted: 0 }] });
  const { state, request } = startTrustReview(open, { candidate });
  const recordedAt = "2026-12-21T00:00:00.000Z";
  const result = { request_digest: request.request_digest, reviewed: [{ path: "src/a.js", cites: ["src/a.js:1"] }],
    findings: [{ severity: "BLOCKER", location: "src/a.js:1", summary: "private finding", acceptance_criteria: "private check" }] };
  const frozen = recordTrustFindings(state, { result, recordedAt, lineCount: () => 10 }).state;
  assert.strictEqual(statusOf([frozen]).changes[0].spawn_context, undefined);
  const candidateTree = "d".repeat(40);
  const corrected = correctTrustReview(frozen, { changes: [{ path: "src/a.js", added: 1, deleted: 1 }],
    candidateTree, diffHash: "sha256:" + "9".repeat(64), recordedAt });
  const summary = { role: "review-correction", request_digest: corrected.validate.request_digest, verified: [],
    pending: ["private source"], cause: "private cause" };
  assert.deepStrictEqual(statusOf([corrected.state]).changes[0].spawn_context, { has_request: false, paths: ["src/a.js"] });
  const partial = recordIncompleteReview(corrected.state, { result: summary, executionId: "private id", recordedAt }).state;
  assert.strictEqual(statusOf([partial]).changes[0].spawn_context, undefined);
  const diagnostic = nextForChange(partial).execution_diagnostic;
  assert.deepStrictEqual(diagnostic, statusOf([structuredClone(partial)]).changes[0].execution_diagnostic);
  assert.strictEqual(diagnostic.operation, "review-correction");
  assert.strictEqual(diagnostic.candidate_tree, candidateTree);
  assert.strictEqual(diagnostic.request_digest, summary.request_digest);
  assert.ok(diagnostic.preserved.includes("correction consumed"));
  assert.match(diagnostic.resume, /same execution.*successor/);
  assert.doesNotMatch(JSON.stringify(diagnostic), /private|src\/a/);
});

for (const fixture of loadFixtures()) {
  test(`next is deterministic for fixture ${fixture.id}`, () => {
    const state = stateFromFixture(fixture);
    const result = nextForChange(state);
    const { expected } = fixture;

    assert.deepStrictEqual(result.pending_obligations.map((o) => o.id).sort(), expected.obligations);
    const step = { action: result.next_step.action };
    if (result.next_step.obligation) step.obligation = result.next_step.obligation;
    if (result.next_step.gate) step.gate = result.next_step.gate;
    step.pending_decision = result.pending_decision ? result.pending_decision.gate : null;
    assert.deepStrictEqual(step, expected.next);
    assert.deepStrictEqual(
      result.knowledge_refs,
      expected.living_doc ? [`idd/${fixture.id}/change.md`] : [],
    );
    // The ADR promotion check suggests, and never blocks (REQ-idd-020).
    assert.deepStrictEqual((result.suggestions || []).map((s) => s.id), expected.suggestions || []);

    const reversed = stateFromFixture(fixture, (ids) => [...ids].reverse());
    assert.strictEqual(JSON.stringify(nextForChange(reversed)), JSON.stringify(nextForChange(state)));
    assert.strictEqual(JSON.stringify(nextForChange(state)), JSON.stringify(result));
  });
}

test("next names the evidence kind of the obligation to satisfy", () => {
  const bug = loadFixtures().find((f) => f.id === "bug");
  const result = nextForChange(stateFromFixture(bug));
  assert.deepStrictEqual(result.next_step, {
    action: "satisfy-obligation",
    obligation: "repro-test",
    evidence: "repro-run-pair",
    how: `ospec run --change ${result.change} --obligation repro-test --command "<test>": once failing before the fix, again passing after it, with the test in a test file of the diff; it must also fail against the base product`,
    command: `ospec run --change ${result.change} --obligation repro-test --command "<test>"`,
  });
  assert.deepStrictEqual(result.pending_obligations, [
    { id: "repro-test", signal: "bug-fix", evidence: "repro-run-pair" },
    { id: "checks-pass", signal: "always", evidence: "check-run" },
  ]);
});

test("an ambiguous intent blocks on its gate with the original request", () => {
  const ambiguous = loadFixtures().find((f) => f.id === "ambiguous-intent");
  const result = nextForChange(stateFromFixture(ambiguous));
  assert.deepStrictEqual(result.next_step, {
    action: "resolve-gate",
    gate: "ambiguous-intent",
    command:
      'ospec record intent --change ambiguous-intent --request "Improve the login." --kind <bug|feature|refactor|docs> --summary "<what>" --acceptance "<observable result>" ((--open-fact "<question>")... (--compare <n>=<JSON|preference> --option <n>="<label>: <why>")... | --no-open-facts --basis "<why>") --answer "<the user\'s words>" --source user',
  });
  assert.strictEqual(result.pending_decision.gate, "ambiguous-intent");
  assert.ok(result.pending_decision.question.length > 0);
  assert.strictEqual(result.pending_decision.reason, "Improve the login.");
  assert.deepStrictEqual(result.pending_obligations, []);
});

test("open facts are asked before any obligation, as one batch of questions", () => {
  const questions = ["Is the threshold checked after the discount?", "Is an unknown code an error?"];
  let state = planned({ change: "discount-codes", kind: "bug", summary: "s", acceptance: "a", openFacts: questions });
  const result = nextForChange(state);
  const { how, ...step } = result.next_step;
  assert.deepStrictEqual(step, {
    action: "resolve-gate",
    gate: "open-facts",
    command: 'ospec record gate --change discount-codes --gate open-facts --resolve --answer "<the user\'s words>" --source user',
  });
  // Without options, the step says how to give them before asking (E1.158):
  // the same intent, with an --option for each question by its number.
  assert.strictEqual(
    how.split("; then ")[0],
    'first give questions 1, 2 their options, 2 to 4 with the recommended one first: run ospec record intent --change discount-codes --kind bug --summary "s" --acceptance "a" --compare 1="<JSON|preference>" --option 1="<label>: <why>"... --compare 2="<JSON|preference>" --option 2="<label>: <why>"...',
  );
  assert.match(how, /; then end your turn with each question/);
  assert.strictEqual(result.pending_decision.gate, "open-facts");
  assert.ok(result.pending_decision.question.length > 0);
  assert.deepStrictEqual(result.pending_decision.questions, questions);
  assert.strictEqual(result.pending_decision.options, undefined);
  assert.deepStrictEqual(result.pending_obligations.map((o) => o.id), ["checks-pass"]);

  state = recordGate(state, { id: "open-facts", action: "resolve", answer: "after; it throws", source: "user" }).state;
  assert.deepStrictEqual(nextForChange(state).next_step.obligation, "checks-pass");
  assert.strictEqual(nextForChange(state).pending_decision, null);
});

test("[E1.158] next gives the options of each question, the recommended one first, and how to ask them", () => {
  const { dialogView, unoptionedWarnings } = require("./idd-next.js");
  const questions = ["Is the threshold checked after the discount?", "Is an unknown code an error?"];
  const after = { label: "After the discount", why: "the threshold reads what the customer pays" };
  const before = { label: "Before the discount", why: "the threshold reads the list price" };
  const error = { label: "An error", why: "a typo the customer fixes" };
  const ignored = { label: "Ignored", why: "the order goes through" };
  const option = (key, { label, why }) => `${key}=${label}: ${why}`;
  const state = planned({ change: "discount-codes", kind: "bug", summary: "s", acceptance: "a", openFacts: questions, compare: ["1=preference", "2=preference"], options: [option(1, after), option(1, before), option(2, error), option(2, ignored)] });
  const result = nextForChange(state);
  const options = [{ question: questions[0], options: [after, before] }, { question: questions[1], options: [error, ignored] }];
  assert.deepStrictEqual(result.pending_decision.options, options);
  assert.strictEqual(
    result.next_step.how,
    "end your turn with each question of pending_decision and its options, in the user's language, the first marked as the recommended one and each with its why; " +
      "record what they chose as one line per question, <question> → <label>: <why>, or their own words, never a bare yes or no",
  );
  // The dialog of ospec-workflow-mod shows them, so they are part of what it approves.
  assert.deepStrictEqual(JSON.parse(dialogView(state, state.gates[0]))[5], options);
  assert.deepStrictEqual(unoptionedWarnings(state, "open-facts"), []);
  const partial = planned({ change: "discount-codes", kind: "bug", summary: "s", acceptance: "a", openFacts: questions, compare: ["2=preference"], options: [option(2, error), option(2, ignored)] });
  assert.deepStrictEqual(nextForChange(partial).pending_decision.options, [options[1]]);
  assert.match(nextForChange(partial).next_step.how, /^first give question 1 its options, 2 to 4 with the recommended one first: /);
  assert.deepStrictEqual(unoptionedWarnings(partial, "open-facts"), [
    "gate open-facts: question 1 has no options, so the dialog of ospec-workflow-mod leaves it to the chat and an automatic run cannot answer it: give it 2 to 4 options, the recommended one first, as next says",
  ]);

  // A feature declares its categories again as recorded, and names each
  // question without options by its category.
  const { citedCoverage } = require("./idd-facts.js");
  const asks = { inputs: "¿Se admiten más de 200 caracteres?", errors: "¿Un código desconocido es un error?" };
  const coverage = citedCoverage().map((entry) =>
    asks[entry.category] ? { category: entry.category, question: asks[entry.category] } : entry.category === "uniqueness" ? { category: "uniqueness", cite: { kind: "path", path: "src/codes.js", line: 4 } } : entry,
  );
  const feature = planned({ change: "discount-codes", kind: "feature", summary: "Codes take 10%.", acceptance: "a", request: "Add codes: the user asked for this behavior.", coverage, compare: ["inputs=preference"], options: ["inputs=No: the field holds 200", "inputs=Yes: long codes exist"] });
  const declared = feature.facts.coverage.map(({ category, question, cite }) =>
    question ? `--open-fact "${category}:${question}"` : cite.kind === "path" ? `--cite "${category}=${cite.path}:${cite.line}"` : `--quote "${category}=${cite.text}"`,
  );
  assert.strictEqual(
    nextForChange(feature).next_step.how.split("; then ")[0],
    "first give question 2 its options, 2 to 4 with the recommended one first: run " +
      `ospec record intent --change discount-codes --kind feature --summary "Codes take 10%." --acceptance "a" --request "Add codes: the user asked for this behavior." ${declared.join(" ")} --compare errors="<JSON|preference>" --option errors="<label>: <why>"...`,
  );
  assert.ok(declared.includes('--cite "uniqueness=src/codes.js:4"') && declared.includes(`--open-fact "errors:${asks.errors}"`), declared.join(" "));

  // user-decision names the open that gives its question its options.
  const reason = "¿Divido E1.111 por host?";
  const asked = recordGate(planned({ change: "split-hosts", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }), { id: "user-decision", action: "open", reason }).state;
  assert.strictEqual(
    nextForChange(asked).next_step.how.split("; then ")[0],
    'first give question 1 its options, 2 to 4 with the recommended one first: run ospec record gate --change split-hosts --gate user-decision --open --reason "¿Divido E1.111 por host?" --compare "<JSON|preference|permission>" --option "<label>: <why>"...',
  );
  const optioned = recordGate(asked, { id: "user-decision", action: "open", reason, compare: ["preference"], options: ["Sí: cada host avanza solo", "No: un ítem es más corto de revisar"] }).state;
  assert.deepStrictEqual(nextForChange(optioned).pending_decision.options, [{ question: reason, options: [{ label: "Sí", why: "cada host avanza solo" }, { label: "No", why: "un ítem es más corto de revisar" }] }]);
  assert.strictEqual(nextForChange(optioned).next_step.how, result.next_step.how);
  // An approval gate has no options and no how.
  const approval = recordGate(planned({ change: "drop-fax", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }), { id: "irreversible-operation", action: "open", reason: "drops fax_number" }).state;
  assert.strictEqual(nextForChange(approval).next_step.how, undefined);
  assert.strictEqual(nextForChange(approval).pending_decision.options, undefined);
  assert.deepStrictEqual(unoptionedWarnings(approval, "irreversible-operation"), []);
});

// E1.75: a risk signal that joins a feature whose categories are all cited
// owes a question, asked where open-facts sits in the gate order.
test("a feature that owes a question is asked to record it, with its cites and intent in the command (E1.75)", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const coverage = citedCoverage().map((entry) => (entry.category === "inputs" ? { category: "inputs", cite: { kind: "path", path: "src/codes.js", line: 4 } } : entry));
  const intent = { change: "discount-codes", kind: "feature", summary: "Codes take 10%.", acceptance: 'VERANO10 takes "10%".', request: "Add discount codes: the user asked for this behavior.", coverage };
  let state = planned(intent);
  assert.strictEqual(nextForChange(state).next_step.action, "satisfy-obligation", "no risk, no question");
  state = recordSignal(state, { id: "persistent-data", reason: "persistent data: touches db/migrations/001.sql", source: "diff" }).state;
  state = recordGate(state, { id: "irreversible-operation", action: "open", reason: "declared drop-column" }).state;
  const result = nextForChange(state);
  const cites = coverage.map((entry) => (entry.cite.kind === "path" ? `--cite "${entry.category}=${entry.cite.path}:${entry.cite.line}"` : `--quote "${entry.category}=${entry.cite.text}"`));
  assert.deepStrictEqual(result.next_step, {
    action: "ask-open-facts",
    signal: "persistent-data",
    how:
      "persistent data: touches db/migrations/001.sql: a feature with a public contract, persistent data or a security boundary asks at least one category. " +
      'Run this record intent with the --cite or --quote of at least one category replaced by --open-fact <category>:"<question>" and its options, --compare <category>=<JSON|preference> --option <category>="<label>: <why>", 2 to 4 with the recommended first; the other categories keep their cite, and the summary, acceptance and request stay the same. ' +
      "The questions open open-facts.",
    command: `ospec record intent --change discount-codes --kind feature --summary "Codes take 10%." --acceptance 'VERANO10 takes "10%".' --request "Add discount codes: the user asked for this behavior." ${cites.join(" ")}`,
  });
  assert.strictEqual(result.pending_decision.gate, "irreversible-operation");
  // A gate before open-facts in the gate order is answered first.
  const raised = { ...state, gates: [...state.gates, { id: "kind-change", status: "open", reason: "bug → feature" }] };
  assert.deepStrictEqual(nextForChange(raised).next_step.gate, "kind-change");
  // Once a category asks, the gates follow.
  const asked = recordIntent(state, { ...intent, coverage: coverage.map((entry) => (entry.category === "persistence" ? { category: "persistence", question: "¿Un código caducado se lee como inválido?" } : entry)) }).state;
  assert.deepStrictEqual(nextForChange(asked).next_step.gate, "open-facts");
  assert.deepStrictEqual(nextForChange(asked).pending_decision.questions, ["¿Un código caducado se lee como inválido?"]);
});

// E1.79: next returns the risk level of the change and what sustains it, and a
// level the model raised owes the question as a signal does.
test("[REQ-idd-035] next returns the risk level and its cause, and a feature raised to high is asked its question", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const docs = planned({ change: "fix-typo", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  assert.deepStrictEqual(nextForChange(docs).risk, { level: "passive", source: "kind", reason: "kind docs" });
  const raised = recordRisk(docs, { level: "standard", reason: "the typo is in the release notes" }).state;
  assert.deepStrictEqual(nextForChange(raised).risk, { level: "standard", source: "model", reason: "the typo is in the release notes" });
  const contract = recordSignal(raised, { id: "public-contract", reason: "public contract: touches docs/api/a.md", source: "diff" }).state;
  assert.deepStrictEqual(nextForChange(contract).risk, { level: "high", source: "signal", signal: "public-contract", reason: "public contract: touches docs/api/a.md" });
  assert.strictEqual(nextForChange(stateFromFixture(loadFixtures().find((f) => f.id === "ambiguous-intent"))).risk, null);

  const feature = planned({ change: "discount-codes", kind: "feature", summary: "s", acceptance: "a", request: "Add discount codes: the user asked for this behavior.", coverage: citedCoverage() });
  assert.strictEqual(nextForChange(recordRisk(feature, { level: "standard", reason: "touches the cart" }).state).next_step.action, "satisfy-obligation");
  const step = nextForChange(recordRisk(feature, { level: "high", reason: "touches billing" }).state).next_step;
  assert.strictEqual(step.action, "ask-open-facts");
  assert.strictEqual(step.risk, "high");
  assert.ok(!("signal" in step));
  assert.match(step.how, /^risk high, raised by the model \(touches billing\): a feature of risk high asks at least one category\. /);
});

// E1.79: the level never goes down while the signals only grow, as two
// derivations of ospec check record them; only a retraction lowers its part.
test("[REQ-idd-035] the level a signal raised stays until a retraction, and a raise stays after it", () => {
  let state = planned({ change: "fix-typo", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  state = recordRisk(state, { level: "standard", reason: "the release notes" }).state;
  state = recordSignal(state, { id: "security-boundary", reason: "security boundary: touches scripts/hooks/a.js", source: "diff" }).state;
  assert.strictEqual(nextForChange(state).risk.level, "high");
  // A later record of another signal leaves it as it is.
  state = recordSignal(state, { id: "multi-unit-or-decision", reason: "declared 2 work units", source: "declaration" }).state;
  assert.strictEqual(nextForChange(state).risk.level, "high");
  state = recordRetract(state, { id: "security-boundary", reason: "the hook is a comment" }).state;
  assert.deepStrictEqual(nextForChange(state).risk, { level: "standard", source: "model", reason: "the release notes" });
  assert.strictEqual(statusOf([state]).changes[0].risk.level, "standard");
});

test("a decision gate comes before the plan and the obligations it decides", () => {
  let state = recordIntent(null, { change: "cache-sums", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "open", reason: "ADR-0003 forbids external caches" }).state;
  assert.deepStrictEqual(nextForChange(state).next_step.gate, "adr-amend-or-contradict");

  state = recordPlan(state, { paths: ["db/migrations/drop.sql"], operations: ["drop-column"] }).state;
  state = recordSignal(state, { id: "persistent-data", reason: "touches db/migrations/drop.sql", source: "declaration" }).state;
  state = recordGate(state, { id: "irreversible-operation", action: "open", reason: "declared drop-column" }).state;
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "amend ADR-0003", source: "user" }).state;
  const result = nextForChange(state);
  assert.deepStrictEqual(result.next_step.gate, "irreversible-operation");
  assert.deepStrictEqual(result.pending_obligations.map((o) => o.id), ["migration-compat-and-test", "checks-pass"]);
  assert.strictEqual(result.pending_decision.gate, "irreversible-operation");

  state = recordGate(state, { id: "irreversible-operation", action: "resolve", answer: "approve", source: "user" }).state;
  assert.strictEqual(nextForChange(state).next_step.obligation, "migration-compat-and-test");
  // Checks are configured only after every decision is taken.
  assert.strictEqual(nextForChange(state, { checks: [] }).next_step.obligation, "migration-compat-and-test");
});

test("an open gate blocks close once obligations are settled, then close is next", () => {
  let state = planned({ change: "drop-fax", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  state = recordGate(state, { id: "irreversible-operation", action: "open", reason: "drops fax_number" }).state;
  state = recordEvidence(state, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state;
  assert.deepStrictEqual(nextForChange(state).next_step.gate, "irreversible-operation");

  state = recordGate(state, { id: "irreversible-operation", action: "resolve", answer: "ok", source: "user" }).state;
  const result = nextForChange(state);
  assert.deepStrictEqual(result.next_step, { action: "close", command: "ospec close --change drop-fax" });
  assert.strictEqual(result.pending_decision, null);
});

test("a closed change has no next step", () => {
  const state = { ...recordIntent(null, { change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state, status: "closed" };
  assert.deepStrictEqual(nextForChange(state).next_step, { action: "none", command: null });
});

test("missing checks are a prerequisite for check evidence, preserving reproduction and intent gates", () => {
  const context = { checks: [], candidateCommand: "pnpm test" };
  let state = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  assert.strictEqual(nextForChange(state, context).next_step.action, "configure-checks");
  state = recordSignal(state, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  assert.strictEqual(nextForChange(state, context).next_step.obligation, "repro-test");
  state = recordEvidence(state, { id: "ev-1", kind: "repro-run-pair", obligation: "repro-test", recordedAt: "t" }).state;
  state = recordSignal(state, { id: "public-contract", reason: "CLI", source: "declaration" }).state;
  assert.strictEqual(nextForChange(state, context).next_step.action, "configure-checks");
  assert.strictEqual(nextForProject([state], context).next_step.candidate_command, "pnpm test");
  assert.strictEqual(nextForChange({ ...state, status: "closed" }, context).next_step.action, "none");

  const ambiguous = recordIntent(null, { change: "vague", ambiguous: true, request: "Improve it" }).state;
  assert.strictEqual(nextForChange(ambiguous, context).next_step.gate, "ambiguous-intent");
  const facts = recordIntent(null, { change: "facts", kind: "bug", summary: "s", acceptance: "a", openFacts: ["Which behavior?"] }).state;
  assert.strictEqual(nextForChange(facts, context).next_step.gate, "open-facts");
  assert.deepStrictEqual(nextForProject([state, facts], context).next_step.action, "choose-change");
});

test("project next picks the only open change, asks to choose among several, or to open one", () => {
  const a = recordIntent(null, { change: "b-change", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  const b = recordIntent(null, { change: "a-change", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  const closed = { ...recordIntent(null, { change: "c-change", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state, status: "closed" };

  const { COVERAGE_RULES, featureCommand } = require("./idd-facts.js");
  assert.deepStrictEqual(nextForProject([]).next_step, {
    action: "open-change",
    command:
      'ospec record intent --change <id> --kind <bug|feature|refactor|docs> --summary "<what>" --acceptance "<observable result>" ((--open-fact "<question>")... (--compare <n>=<JSON|preference> --option <n>="<label>: <why>")... | --no-open-facts --basis "<why>")',
    feature: { command: featureCommand(), how: COVERAGE_RULES, categories: ["inputs", "uniqueness", "persistence", "copy", "url-state", "accessibility", "errors"] },
  });
  // E4.16, E1.117: a project with code, with or without a UI, gets the five
  // core categories, since there is no plan yet.
  for (const projectFiles of [["src/cli.js"], ["src/cli.js", "web/index.html"]]) {
    assert.deepStrictEqual(nextForProject([], { projectFiles }).next_step.feature, {
      command: featureCommand(["inputs", "uniqueness", "persistence", "copy", "errors"]),
      how: COVERAGE_RULES,
      categories: ["inputs", "uniqueness", "persistence", "copy", "errors"],
      omitted: ["url-state", "accessibility"],
      reason: "only a change that touches a UI file covers them; a --path with a UI file adds them",
    });
  }
  assert.strictEqual(nextForProject([], { projectFiles: ["web/index.html"] }).next_step.feature.categories.length, 7);
  assert.strictEqual(nextForProject([a, closed]).change, "b-change");
  assert.deepStrictEqual(nextForProject([a, b, closed]), {
    change: null,
    next_step: {
      action: "choose-change",
      changes: ["a-change", "b-change"],
      commands: ["ospec next --change a-change --json", "ospec next --change b-change --json"],
    },
  });
  assert.strictEqual(nextForProject([a, b], { change: "a-change" }).change, "a-change");
  assert.throws(() => nextForProject([a], { change: "missing" }), /unknown change: missing/);
});

test("status summarizes each change in id order", () => {
  let fix = recordIntent(null, { change: "fix-it", kind: "bug", summary: "Fix it.", acceptance: "a", ...NO_OPEN_FACTS }).state;
  fix = recordSignal(fix, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  fix = recordEvidence(fix, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state;
  const vague = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;

  assert.deepStrictEqual(statusOf([vague, fix]), {
    changes: [
      {
        change: "fix-it",
        status: "open",
        kind: "bug",
        risk: { level: "standard", source: "kind", reason: "kind bug" },
        summary: "Fix it.",
        signals: ["always", "bug-fix"],
        obligations: { pending: ["repro-test"], satisfied: ["checks-pass"], withdrawn: [] },
        open_gates: [],
        delegated_answers: [],
        failing_checks: [],
      },
      {
        change: "improve-login",
        status: "open",
        kind: null,
        risk: null,
        summary: null,
        signals: [],
        obligations: { pending: [], satisfied: [], withdrawn: [] },
        open_gates: ["ambiguous-intent"],
        delegated_answers: [],
        failing_checks: [],
      },
    ],
  });
});

test("status names the checks whose last run failed", () => {
  const run = (id, name, exitCode, purpose = "checks") => ({
    id, purpose, ...(name ? { name } : {}), command: `npm run ${name || "x"}`, exit_code: exitCode,
    output_sha256: `sha256:${"0".repeat(64)}`, tree: `sha256:${"1".repeat(64)}`, recorded_at: "t",
  });
  const state = recordIntent(null, { change: "fix-it", kind: "bug", summary: "Fix it.", acceptance: "a", ...NO_OPEN_FACTS }).state;
  const status = (runs) => statusOf([{ ...state, runs }]).changes[0].failing_checks;

  assert.deepStrictEqual(status(undefined), []);
  assert.deepStrictEqual(status([run("run-1", "test", 1), run("run-2", "lint", 0)]), ["test"]);
  // The last run of each check decides: one that passes again stops failing.
  assert.deepStrictEqual(status([run("run-1", "test", 1), run("run-2", "test", 0)]), []);
  assert.deepStrictEqual(status([run("run-1", "test", 0), run("run-2", "test", 2)]), ["test"]);
  // Sorted by name, each once.
  assert.deepStrictEqual(status([run("run-1", "test", 1), run("run-2", "lint", 1), run("run-3", "test", 1)]), ["lint", "test"]);
  // A red run of an obligation or a counterproof on the base is no check.
  assert.deepStrictEqual(status([run("run-1", null, 1, "tdd-red-green"), run("run-2", "test", 1, "counterproof"), run("run-3", "test", 0)]), []);
  // A name no key of the checks can have, such as one a state.yaml brings with
  // an escape sequence, is left out.
  assert.deepStrictEqual(status([run("run-1", "lint", 1), run("run-2", "\u001b]52;c;eA==\u0007", 1), run("run-3", "a b", 1), run("run-4", "t\u202e", 1)]), ["lint"]);
});

test("the work order and gate questions cover the whole catalog", () => {
  const { GATES, OBLIGATIONS } = require("./idd-contract.js");
  const { GATE_QUESTIONS, WORK_ORDER } = require("./idd-next.js");
  assert.deepStrictEqual([...WORK_ORDER].sort(), OBLIGATIONS.map((o) => o.id).sort());
  assert.deepStrictEqual(Object.keys(GATE_QUESTIONS).sort(), [...GATES].sort());
});

// The dialog of ospec-workflow-mod asks an approval gate from a table of its
// own, in English and in Spanish, and leaves a gate it does not know for the
// chat (E1.158): every gate the user approves is in it, in both.
test("[E1.158] the dialog of ospec-workflow-mod words every approval gate in English and in Spanish", () => {
  const { GATES } = require("./idd-contract.js");
  const source = fs.readFileSync(path.join(__dirname, "..", "..", "mods", "claude", "ospec-workflow-mod", "hooks", "register.ts"), "utf8");
  const answered = ["ambiguous-intent", "open-facts", "user-decision"];
  for (const gate of GATES.filter((id) => !answered.includes(id))) {
    assert.strictEqual(source.split(`['${gate}', { question: `).length - 1, 2, gate);
  }
});

test("the work order is the one REQ-idd-011 names", () => {
  const { WORK_ORDER } = require("./idd-next.js");
  const spec = fs.readFileSync(path.join(__dirname, "..", "..", "openspec", "specs", "idd", "spec.md"), "utf8");
  const section = spec.slice(spec.indexOf("{#REQ-idd-011}")).replace(/\s+/g, " ");
  const listed = WORK_ORDER.slice(0, -1).map((id) => `\`${id}\``).join(", ");
  assert.ok(section.includes(`${listed}, \`${WORK_ORDER.at(-1)}\``), "REQ-idd-011 must list the work order");
});

// E1.11: the plan is declared before any obligation is worked (REQ-idd-011).
test("next asks to declare the plan after the intent gates and before any obligation", () => {
  const { recordPlan } = require("./idd-record.js");
  const opened = recordIntent(null, { change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  const unplanned = recordSignal(opened, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  assert.deepStrictEqual(nextForChange(unplanned).next_step, {
    action: "declare-plan",
    how: "ospec signals --change fix-it [--path <file>]... [--work-units <n>] [--decision \"<text>\"]... [--operation <op>]",
    command: "ospec signals --change fix-it [--path <file>]...",
  });
  assert.strictEqual(nextForChange(unplanned, { checks: [] }).next_step.action, "declare-plan");
  assert.deepStrictEqual(nextForChange(unplanned).pending_obligations.map((o) => o.id), ["repro-test", "checks-pass"]);

  const planned = recordPlan(unplanned, { paths: ["src/a.js"] }).state;
  assert.strictEqual(nextForChange(planned).next_step.obligation, "repro-test");

  const fromDiff = recordSignal(opened, { id: "public-contract", reason: "diff", source: "diff" }).state;
  assert.strictEqual(nextForChange(fromDiff).next_step.obligation, "contract-spec-and-test");
  const withRun = { ...opened, runs: [{ id: "run-1" }] };
  assert.strictEqual(nextForChange(withRun).next_step.obligation, "checks-pass");

  const facts = recordIntent(null, { change: "facts", kind: "bug", summary: "s", acceptance: "a", openFacts: ["Which?"] }).state;
  assert.deepStrictEqual(nextForChange(facts).next_step.gate, "open-facts");
  const ambiguous = recordIntent(null, { change: "vague", ambiguous: true, request: "Improve it" }).state;
  assert.strictEqual(nextForChange(ambiguous).next_step.gate, "ambiguous-intent");
  assert.deepStrictEqual(nextForChange({ ...unplanned, status: "closed" }).next_step, { action: "none", command: null });
});

// ---------------------------------------------------------------------------
// The ADR impact declaration and the promotion suggestion (E3.1, REQ-idd-020)
// ---------------------------------------------------------------------------

test("next says how to declare an impact on the declared references", () => {
  let state = planned({ change: "evented", kind: "feature", summary: "s", acceptance: "a", coverage: require("./idd-facts.js").citedCoverage() });
  state = recordSignal(state, { id: "adr-or-quality-attribute", reason: "declared ADR 0002", source: "declaration" }).state;
  state = recordReferences(state, [{ kind: "adr", id: "0002" }]).state;
  const result = nextForChange(state);
  assert.deepStrictEqual(result.next_step, {
    action: "satisfy-obligation",
    obligation: "adr-impact-declaration",
    evidence: "adr-impact-declaration",
    how: 'ospec record impact --change evented (--adr <id> | --quality <id>) --impact <none|conforms|amends|supersedes|contradicts> --reason "<why>" [--record <new ADR>], then ospec check --change evented',
    command: 'ospec record impact --change evented --adr 0002 --impact <none|conforms|amends|supersedes|contradicts> --reason "<why>"',
  });
  assert.strictEqual(result.suggestions, undefined);
});

test("[REQ-idd-011] the obligation stays the step and the retraction the diff allows is its alternative", () => {
  let state = planned({ change: "rename-report", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  state = recordSignal(state, { id: "persistent-data", reason: "persistent data: src/a.js uses writeFile", source: "diff" }).state;
  const hits = ["src/a.js uses writeFile: fs.writeFileSync(p, d);"];
  const bare = nextForChange(state).next_step;
  assert.strictEqual(answerSignalOf(state, "migration-compat-and-test"), "persistent-data");
  assert.strictEqual(answerSignalOf(state, "checks-pass"), null);
  assert.strictEqual(bare.retract, undefined, "only the caller reads the diff");

  const step = nextForChange(state, { retract: { signal: "persistent-data", hits } }).next_step;
  const command = 'ospec record retract --change rename-report --signal persistent-data --reason "<why>" --answer "<the user\'s words>" --source user';
  assert.deepStrictEqual(step, {
    ...bare,
    how: `${bare.how}; or, if the user confirms there is no persistent data, retract persistent-data with their words: ${command}`,
    retract: { signal: "persistent-data", confirms: "there is no persistent data", hits, command },
  });
  assert.deepStrictEqual(nextForChange(state, { retract: { signal: "persistent-data", hits: [] } }).next_step, bare, "an answer with nothing to cover is not offered");
  assert.deepStrictEqual(nextForChange(state, { retract: { signal: "security-boundary", hits } }).next_step, bare, "another signal's answer is not this step's");

  // Each signal names what the user confirms; a step the checks replace offers nothing.
  let review = planned({ change: "formula", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  review = recordSignal(review, { id: "security-boundary", reason: "security boundary: src/a.js adds code evaluation (CWE-94)", source: "diff" }).state;
  const sink = nextForChange(review, { retract: { signal: "security-boundary", hits: ["src/a.js adds code evaluation (CWE-94): eval(F)"] } }).next_step;
  assert.strictEqual(sink.obligation, "trust-review");
  assert.strictEqual(sink.retract.confirms, "no added sink takes untrusted input");
  let contract = planned({ change: "docs-api", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  contract = recordSignal(contract, { id: "public-contract", reason: "public contract: README.md adds API: GET /a", source: "diff" }).state;
  const retract = { signal: "public-contract", hits: ["README.md adds API: GET /a"] };
  assert.strictEqual(nextForChange(contract, { retract }).next_step.retract.confirms, "the diff changes no contract: no route, request, response or published API");
  assert.strictEqual(nextForChange(contract, { retract, checks: [] }).next_step.action, "configure-checks");
  assert.strictEqual(nextForChange(contract, { retract, checks: [] }).next_step.retract, undefined);
});

test("the contract step names where the project's contract documents and tests live (#400)", () => {
  let state = answered(planned({ change: "orders-api", kind: "feature", summary: "s", acceptance: "a", coverage: askedCoverage() }));
  state = recordSignal(state, { id: "public-contract", reason: "diff", source: "diff" }).state;
  assert.strictEqual(
    nextForChange(state).next_step.how,
    "in one diff, touch a contract document and its test (contracts.documents and contracts.tests of idd/config.yaml), then ospec check --change orders-api",
  );
  const context = { checks: [{ name: "test", command: "npm test" }], contractPatterns: { documents: ["docs/api/**", "**/*.d.ts"], tests: ["**/*.test.*"] } };
  assert.strictEqual(
    nextForChange(state, context).next_step.how,
    "in one diff, touch a contract document (docs/api/**, **/*.d.ts) and its test (**/*.test.*), then ospec check --change orders-api; if the project keeps its contract elsewhere, write contracts.documents to idd/config.yaml and run ospec check, which opens checks-changed for the user's approval",
  );
});

test("a boundary without a declared ADR suggests one and changes nothing else", () => {
  let state = answered(planned({ change: "orders-api", kind: "feature", summary: "s", acceptance: "a", coverage: askedCoverage() }));
  state = recordSignal(state, { id: "public-contract", reason: "public contract: touches src/api/orders.js (matches **/api/**)", source: "declaration" }).state;
  const result = nextForChange(state);
  assert.deepStrictEqual(result.suggestions, [
    {
      id: "adr-promotion",
      reason: "public contract: touches src/api/orders.js (matches **/api/**)",
      how: "if the change takes an architecture decision, propose an ADR under docs/architecture/decisions/ to the user and declare the ADRs it touches with ospec signals --change orders-api --adr <id>; a development decision stays in idd/orders-api/change.md",
    },
  ]);
  assert.deepStrictEqual(result.pending_decision, null);
  assert.deepStrictEqual([result.next_step.action, result.next_step.obligation], ["satisfy-obligation", "contract-spec-and-test"]);
  assert.ok(!result.pending_obligations.some((entry) => entry.id === "adr-impact-declaration"));

  // Declaring the ADR it touches replaces the suggestion with the obligation.
  const declared = recordSignal(state, { id: "adr-or-quality-attribute", reason: "declared ADR 0002", source: "declaration" }).state;
  assert.strictEqual(nextForChange(declared).suggestions, undefined);
  // A closed change suggests nothing.
  assert.strictEqual(nextForChange({ ...state, status: "closed" }).suggestions, undefined);
});

// E4.10: the files a project with no code yet may already hold.
const GREENFIELD_FILES = ["README.md", "package.json", "package-lock.json", ".gitignore", "LICENSE", ".github/workflows/ci.yml", "openspec/config.yaml", "docs/notes.md"];
const FOUNDATION = {
  id: "foundation",
  reason: "the project has no source code and no docs/product or docs/architecture",
  how: "offer the user the foundation skill before the first change, as an option: it records the product docs, ADRs and idd/config.yaml and writes no code; if the user declines, go on with the change",
};

test("[REQ-idd-011] a project without source code or product and architecture docs suggests foundation", () => {
  assert.deepStrictEqual(foundationSuggestion([]), FOUNDATION);
  assert.deepStrictEqual(foundationSuggestion(GREENFIELD_FILES), FOUNDATION);
  // Product or test code, or anything foundation writes, means it has started.
  for (const file of ["src/app.js", "index.html", "styles/site.css", "scripts/build.sh", "main.go", "test/app.test.js", "docs/product/brief.md", "docs/architecture/knowledge-map.yaml"]) {
    assert.strictEqual(foundationSuggestion([...GREENFIELD_FILES, file]), null, file);
  }
  // Without a file list, the suggestion is left out and nothing fails.
  assert.strictEqual(foundationSuggestion(null), null);
  assert.strictEqual(foundationSuggestion(undefined), null);
});

test("[REQ-idd-011] foundation is offered only before anything is built, without changing the next step", () => {
  const projectFiles = GREENFIELD_FILES;
  assert.deepStrictEqual(nextForProject([], { projectFiles }), { ...nextForProject([]), suggestions: [FOUNDATION] });

  const questions = ["Is an empty title an error?"];
  let state = recordIntent(null, { change: "todo-list", kind: "bug", summary: "s", acceptance: "a", openFacts: questions }).state;
  const gate = nextForChange(state, { projectFiles });
  assert.deepStrictEqual([gate.next_step, gate.suggestions], [nextForChange(state).next_step, [FOUNDATION]]);

  state = recordGate(state, { id: "open-facts", action: "resolve", answer: "yes", source: "user" }).state;
  const plan = nextForChange(state, { projectFiles });
  assert.deepStrictEqual([plan.next_step.action, plan.suggestions], ["declare-plan", [FOUNDATION]]);

  // Once the plan is declared the change is being built: no more offers.
  state = recordPlan(state, { paths: ["index.html"] }).state;
  const building = nextForChange(state, { projectFiles });
  assert.deepStrictEqual([building.next_step.obligation, building.suggestions], ["checks-pass", undefined]);
  // Choosing among open changes offers nothing either.
  const other = recordIntent(null, { change: "other", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  assert.strictEqual(nextForProject([state, other], { projectFiles }).suggestions, undefined);
});

// The bench scenarios (E4.10 "Hecho cuando"): the greenfield ones get the
// suggestion, and none of the ones with code does.
test("[REQ-idd-011] foundation is suggested for the greenfield bench scenarios and for no scenario with code", () => {
  const bench = path.join(__dirname, "..", "evals", "bench");
  const filesOf = (repo) => fs.readdirSync(repo, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(repo, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
  const repos = (dir) => fs.readdirSync(path.join(bench, dir)).sort().map((id) => [id, filesOf(path.join(bench, dir, id, "repo"))]);
  const greenfield = repos("scenarios-greenfield");
  const withCode = [...repos("scenarios"), ...repos("scenarios-reserved")];
  assert.deepStrictEqual(greenfield.map(([id]) => id), ["receta-spa", "todo-spa"]);
  assert.strictEqual(withCode.length, 7);
  for (const [id, files] of greenfield) assert.deepStrictEqual(foundationSuggestion(files), FOUNDATION, id);
  for (const [id, files] of withCode) assert.strictEqual(foundationSuggestion(files), null, id);
});

test("[REQ-idd-021] next carries the knowledge references and warnings it is given, and keeps knowledge_refs", () => {
  const bug = loadFixtures().find((f) => f.id === "bug");
  const state = stateFromFixture(bug);
  const plain = nextForChange(state);
  assert.ok(!("references" in plain) && !("warnings" in plain));

  const knowledge = {
    references: [{ kind: "adr", id: "0002", status: "stale", components: ["orders"], path: "docs/architecture/decisions/0002-x.md", reason: "ADR 0002 is superseded" }],
    warnings: ["stale ADR 0002 (orders): ADR 0002 is superseded"],
  };
  const result = nextForChange(state, { knowledge });
  assert.deepStrictEqual(result.references, knowledge.references);
  assert.deepStrictEqual(result.warnings, knowledge.warnings);
  assert.deepStrictEqual(result.knowledge_refs, plain.knowledge_refs);
  assert.deepStrictEqual(result.next_step, plain.next_step);
});

test("[REQ-idd-022] next carries the fitness functions it is given without changing the next step", () => {
  const state = stateFromFixture(loadFixtures().find((f) => f.id === "bug"));
  const plain = nextForChange(state, { knowledge: { references: [], warnings: [] } });
  assert.ok(!("fitness" in plain));
  const fitness = {
    checks: [{ kind: "adr", id: "0006", path: "docs/architecture/decisions/0006-x.md", command: "node --test b.test.js" }],
    manual: [{ kind: "adr", id: "0003", path: "docs/architecture/decisions/0003-x.md", fitness: "Reviewed.", evidence: null }],
  };
  const result = nextForChange(state, { knowledge: { references: [], warnings: [], fitness } });
  assert.deepStrictEqual(result.fitness, fitness);
  assert.deepStrictEqual(result.next_step, plain.next_step);
});

test("[REQ-idd-023] next carries the team profile it is given without changing the next step", () => {
  const state = stateFromFixture(loadFixtures().find((f) => f.id === "bug"));
  const plain = nextForChange(state);
  assert.ok(!("team" in plain));
  const team = { size: "solo", experience: "senior", source: "idd/config.yaml", delivery_strategy: "single-pr", mentorship: "expert" };
  const result = nextForChange(state, { team });
  assert.deepStrictEqual(result.team, team);
  assert.deepStrictEqual(result.next_step, plain.next_step);
});

test("[REQ-idd-023] next gives the branching where it decides something and suggests it while undeclared", () => {
  const delivery = { branching: "serial", source: "recommended", reasons: ["why", "and why"], how: "the rules" };
  const intent = { change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS };
  const unplanned = recordSignal(recordIntent(null, intent).state, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  const start = nextForChange(unplanned, { delivery });
  assert.strictEqual(start.next_step.action, "declare-plan");
  assert.deepStrictEqual(start.delivery, delivery);
  assert.deepStrictEqual(start.suggestions.map((suggestion) => suggestion.id), ["branching-undeclared", "language-undeclared"]);
  assert.match(start.suggestions[0].how, /^propose delivery.branching: serial to the user with its reasons, and write it to idd\/config.yaml only after approval$/);
  // While the change is built the branching decides nothing.
  const building = nextForChange(recordPlan(unplanned, { paths: ["src/a.js"] }).state, { delivery });
  assert.strictEqual(building.next_step.action, "satisfy-obligation");
  assert.ok(!("delivery" in building) && !("suggestions" in building));
  // At close it is back; declared, or decided by the profile, it suggests nothing.
  let done = planned({ change: "tidy", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  done = recordEvidence(done, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state;
  const language = { value: "es", source: "idd/config.yaml", reasons: ["why"], how: "the rules" };
  const closing = nextForChange(done, { delivery: { ...delivery, source: "idd/config.yaml", language } });
  assert.deepStrictEqual(closing.next_step, { action: "close", command: "ospec close --change tidy" });
  assert.strictEqual(closing.delivery.source, "idd/config.yaml");
  assert.ok(!("suggestions" in closing));
  assert.ok(!("suggestions" in nextForChange(unplanned, { delivery: { ...delivery, source: "team profile", language } })));
});

test("[REQ-idd-029] next gives the declared language on every step of a live change and suggests it while undeclared", () => {
  const branching = { branching: "serial", source: "idd/config.yaml", reasons: ["why"], how: "the rules" };
  const language = { value: "pt-BR", source: "idd/config.yaml", reasons: ["why"], how: "the rules" };
  const intent = { change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS };
  const unplanned = recordSignal(recordIntent(null, intent).state, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  const building = recordPlan(unplanned, { paths: ["src/a.js"] }).state;
  let done = planned({ change: "tidy", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  done = recordEvidence(done, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state;
  // Declared: the tag on every step, and its rules where the delivery is returned.
  const steps = [unplanned, building, done].map((state) => nextForChange(state, { delivery: { ...branching, language } }));
  assert.deepStrictEqual(steps.map((step) => [step.next_step.action, step.language]), [["declare-plan", "pt-BR"], ["satisfy-obligation", "pt-BR"], ["close", "pt-BR"]]);
  assert.deepStrictEqual(steps.map((step) => step.delivery?.language), [language, undefined, language]);
  assert.ok(steps.every((step) => !("suggestions" in step)));
  // Undeclared: no tag anywhere, and the suggestion on the delivery steps only.
  const bare = [unplanned, building, done].map((state) => nextForChange(state, { delivery: branching }));
  assert.ok(bare.every((step) => !("language" in step)));
  assert.deepStrictEqual(bare.map((step) => (step.suggestions || []).map((suggestion) => suggestion.id)), [["language-undeclared"], [], ["language-undeclared"]]);
  const [suggestion] = bare[0].suggestions;
  assert.strictEqual(suggestion.reason, "delivery.language is not declared");
  assert.strictEqual(suggestion.how, "propose the language of the commit history, or the user's, as a tag (es, pt-BR)");
  // Without a delivery context (SDD, or a configuration that does not parse) nothing is said.
  assert.ok(!("language" in nextForChange(building, {})) && !("suggestions" in nextForChange(building, {})));
});

test("[REQ-idd-025] next suggests the changelog and the release until idd/config.yaml declares them, even with a profile", () => {
  const option = (value, source) => ({ value, source, reasons: ["why"], how: "the rules" });
  const branching = { branching: "serial", source: "idd/config.yaml", reasons: ["why"], how: "the rules" };
  let done = planned({ change: "tidy", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  done = recordEvidence(done, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state;
  const profiled = nextForChange(done, { delivery: { ...branching, changelog: option("CHANGELOG.md", "team profile"), release: option("batched", "team profile") } });
  assert.deepStrictEqual(profiled.next_step, { action: "close", command: "ospec close --change tidy" });
  assert.deepStrictEqual(profiled.suggestions.map((suggestion) => suggestion.id), ["changelog-undeclared", "release-undeclared", "language-undeclared"]);
  assert.strictEqual(profiled.suggestions[0].reason, "delivery.changelog is not declared; CHANGELOG.md is recommended");
  assert.match(profiled.suggestions[0].how, /^propose delivery.changelog: CHANGELOG.md to the user .* only after approval; until then ospec close writes no changelog entry$/);
  assert.match(profiled.suggestions[1].how, /until then ospec close proposes no release$/);
  const declared = nextForChange(done, { delivery: { ...branching, changelog: option("none", "idd/config.yaml"), release: option("per-change", "idd/config.yaml"), language: option("es", "idd/config.yaml") } });
  assert.strictEqual(declared.delivery.release.value, "per-change");
  assert.ok(!("suggestions" in declared));
});

test("[REQ-idd-023] a written delivery order replaces the undeclared suggestions where the delivery is returned", () => {
  const option = (value, source) => ({ value, source, reasons: ["why"], how: "the rules" });
  const order = option("AGENTS.md", "idd/config.yaml");
  // Nothing declared but the order: the branching recommended, the changelog and the release by the profile, no language.
  const delivery = { branching: "serial", source: "recommended", reasons: ["why"], how: "the rules", changelog: option("CHANGELOG.md", "team profile"), release: option("per-change", "team profile"), order };
  const intent = { change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS };
  const unplanned = recordSignal(recordIntent(null, intent).state, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  let done = planned({ change: "tidy", kind: "refactor", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  done = recordEvidence(done, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state;
  const steps = [unplanned, done].map((state) => nextForChange(state, { delivery }));
  assert.deepStrictEqual(steps.map((step) => step.next_step.action), ["declare-plan", "close"]);
  assert.ok(steps.every((step) => step.delivery.order === order && !("suggestions" in step)));
  // Without it the same delivery suggests every undeclared key.
  const unordered = { ...delivery };
  delete unordered.order;
  assert.deepStrictEqual(nextForChange(done, { delivery: unordered }).suggestions.map((suggestion) => suggestion.id), ["branching-undeclared", "changelog-undeclared", "release-undeclared", "language-undeclared"]);
});

// ---------------------------------------------------------------------------
// The literal command of every step (E1.45, B5)
// ---------------------------------------------------------------------------

// Every step but none carries the command that does it; choose-change, one per
// open change.
function assertCommand(step, label) {
  if (step.action === "none") return assert.strictEqual(step.command, null, label);
  if (step.action === "choose-change") return assert.ok(step.commands.every((command) => command.startsWith("ospec next --change ")), label);
  assert.strictEqual(typeof step.command, "string", `${label}: ${step.action} needs a command`);
  assert.match(step.command, /^ospec [a-z]/, label);
  return undefined;
}

test("every next step of every reference fixture carries its literal command", () => {
  for (const fixture of loadFixtures()) assertCommand(nextForChange(stateFromFixture(fixture)).next_step, fixture.id);
  const context = { checks: [], candidateCommand: "pnpm test" };
  const unconfigured = nextForChange(planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }), context);
  assert.strictEqual(unconfigured.next_step.action, "configure-checks");
  assert.strictEqual(unconfigured.next_step.command, "ospec check --change fix-it");
  for (const states of [[], [planned({ change: "a", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS })]]) {
    assertCommand(nextForProject(states).next_step, `project of ${states.length}`);
  }
});

test("each obligation names the command that records its evidence", () => {
  const cases = [
    ["checks-pass", "ospec check --change fix-it --close"],
    ["boundary-tests", "ospec check --change fix-it --close"],
    ["contract-spec-and-test", "ospec check --change fix-it --close"],
    ["trust-review", "ospec review start --change fix-it"],
    ["living-doc", "ospec close --change fix-it"],
    ["migration-compat-and-test", 'ospec run --change fix-it --obligation migration-compat-and-test --command "<migration test>" --plan "<compatibility or rollback>"'],
    ["tdd-red-green", 'ospec run --change fix-it --obligation tdd-red-green --command "<test>" --unit <name>'],
  ];
  const base = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  for (const [obligation, command] of cases) {
    const state = { ...base, obligations: [{ id: obligation, signal: "always", status: "pending", evidence: [] }] };
    assert.strictEqual(nextForChange(state).next_step.command, command, obligation);
  }
});

// The red run names the command to run again, so the agent need not retype it.
function withRun(state, run) {
  const runs = [...(state.runs || []), { id: `run-${(state.runs || []).length + 1}`, output_sha256: "x", tree: "y", recorded_at: "t", ...run }];
  return { ...state, runs };
}

test("after a red run, the step repeats its command instead of <test>", () => {
  let state = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  state = recordSignal(state, { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  assert.match(nextForChange(state).next_step.command, /--command "<test>"$/);

  state = withRun(state, { purpose: "checks", command: "npm test", exit_code: 1 });
  state = withRun(state, { purpose: "repro-test", command: "node --test test/page.test.js", exit_code: 1 });
  assert.strictEqual(nextForChange(state).next_step.command, 'ospec run --change fix-it --obligation repro-test --command "node --test test/page.test.js"');

  state = withRun(state, { purpose: "repro-test", command: "npm test -- --grep \"last page\"", exit_code: 1 });
  assert.strictEqual(nextForChange(state).next_step.command, "ospec run --change fix-it --obligation repro-test --command 'npm test -- --grep \"last page\"'");
  state = withRun(state, { purpose: "repro-test", command: "echo it's $HOME", exit_code: 1 });
  assert.strictEqual(nextForChange(state).next_step.command, "ospec run --change fix-it --obligation repro-test --command 'echo it'\\''s $HOME'");
  // A passing run that did not settle the pair is not the red to repeat.
  state = withRun(state, { purpose: "repro-test", command: "true", exit_code: 0 });
  assert.match(nextForChange(state).next_step.command, /--command 'echo it'/);
});

test("a red unit names its unit, and a red migration test keeps its plan placeholder", () => {
  const base = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const tdd = withRun({ ...base, obligations: [{ id: "tdd-red-green", signal: "always", status: "pending", evidence: [] }] }, { purpose: "tdd-red-green", command: "go test ./parser", exit_code: 1, unit: "parser" });
  assert.strictEqual(nextForChange(tdd).next_step.command, 'ospec run --change fix-it --obligation tdd-red-green --command "go test ./parser" --unit parser');
  const migration = withRun({ ...base, obligations: [{ id: "migration-compat-and-test", signal: "always", status: "pending", evidence: [] }] }, { purpose: "migration-test", command: "npm run migrate:test", exit_code: 1 });
  assert.strictEqual(
    nextForChange(migration).next_step.command,
    'ospec run --change fix-it --obligation migration-compat-and-test --command "npm run migrate:test" --plan "<compatibility or rollback>"',
  );
});

test("the impact step names the first declared reference without an impact, then check", () => {
  let state = planned({ change: "evented", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  state = recordSignal(state, { id: "adr-or-quality-attribute", reason: "declared", source: "declaration" }).state;
  state = recordReferences(state, [{ kind: "adr", id: "0002" }, { kind: "scenario", id: "module-integration" }]).state;
  state = recordImpact(state, { kind: "adr", id: "0002", impact: "conforms", reason: "r" }).state;
  assert.strictEqual(
    nextForChange(state).next_step.command,
    'ospec record impact --change evented --quality module-integration --impact <none|conforms|amends|supersedes|contradicts> --reason "<why>"',
  );
  state = recordImpact(state, { kind: "scenario", id: "module-integration", impact: "none", reason: "r" }).state;
  const step = nextForChange(state).next_step;
  if (step.obligation === "adr-impact-declaration") assert.strictEqual(step.command, "ospec check --change evented --close");
});

// E1.113: ospec check asks for a missing declaration before it runs anything,
// so no step sends the agent to a check that would only ask for it.
test("[E1.113] a step that would run ospec check records the missing declaration first, keeping its obligation and how", () => {
  let state = planned({ change: "evented", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  state = recordSignal(state, { id: "public-contract", reason: "declared", source: "declaration" }).state;
  state = recordSignal(state, { id: "adr-or-quality-attribute", reason: "declared", source: "declaration" }).state;
  state = recordReferences(state, [{ kind: "adr", id: "0002" }]).state;
  const step = () => nextForChange(state).next_step;
  const contractHow = nextForChange({ ...state, impacts: [] }).next_step.how;
  assert.deepStrictEqual(
    { obligation: step().obligation, how: step().how, command: step().command },
    {
      obligation: "contract-spec-and-test",
      how: contractHow,
      command: 'ospec record impact --change evented --adr 0002 --impact <none|conforms|amends|supersedes|contradicts> --reason "<why>"',
    },
  );

  // An amendment the user answered still lacks its new ADR.
  state = recordImpact(state, { kind: "adr", id: "0002", impact: "amends", reason: "events" }).state;
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "amend it", source: "user" }).state;
  assert.strictEqual(step().command, 'ospec record impact --change evented --adr 0002 --record "<new ADR under docs/architecture/decisions/>"');

  state = recordImpact(state, { kind: "adr", id: "0002", record: "docs/architecture/decisions/0003-eventos.md" }).state;
  assert.strictEqual(step().command, "ospec check --change evented --close", "with nothing left to declare, the check runs");
});

test("[REQ-idd-034] next hands a buildable obligation to the worker only under delegation: auto", () => {
  const state = stateFromFixture(loadFixtures().find((f) => f.id === "bug"));
  const plain = nextForChange(state);
  assert.strictEqual(plain.next_step.action, "satisfy-obligation");
  assert.ok(!("delegation" in plain));
  assert.deepStrictEqual(nextForChange(state, { delegation: "off" }), plain);

  const result = nextForChange(state, { delegation: "auto" });
  assert.deepStrictEqual(Object.keys(result.delegation), ["agent", "how", "profile", "work_units", "paths"]);
  assert.strictEqual(result.delegation.agent, "idd-worker");
  for (const text of ["main session", "subagents", "references/delegation.md of the idd skill", "only the change id (bug)", "if you are that worker, build here"]) {
    assert.ok(result.delegation.how.includes(text), `how must say: ${text}`);
  }
  const { delegation, ...rest } = result;
  assert.deepStrictEqual(rest, plain, "the block changes nothing else");
});

test("[REQ-idd-034] a docs change, a gate, the plan, missing checks, the trust review, the living document and close stay in the main session", () => {
  const auto = (state, context = {}) => nextForChange(state, { ...context, delegation: "auto" });
  const same = (state, action, context) => {
    assert.strictEqual(auto(state, context).next_step.action, action);
    assert.deepStrictEqual(auto(state, context), nextForChange(state, context));
  };
  const pending = (...ids) => ids.map((id) => ({ id, signal: "always", status: "pending", evidence: [] }));
  const bug = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  assert.strictEqual(auto(bug).delegation.agent, "idd-worker");

  // A docs change is passive: it costs less than the hand-off, and a raise of
  // its level keeps it in the main session, as before the level existed.
  const docs = planned({ change: "fix-typo", kind: "docs", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  same(docs, "satisfy-obligation");
  same(recordRisk(docs, { level: "high", reason: "the release notes" }).state, "satisfy-obligation");
  // A bug raised to high is still handed over.
  assert.strictEqual(auto(recordRisk(bug, { level: "high", reason: "billing" }).state).delegation.agent, "idd-worker");
  same(stateFromFixture(loadFixtures().find((f) => f.id === "ambiguous-intent")), "resolve-gate");
  same(recordGate(bug, { id: "user-decision", action: "open", reason: "which store?" }).state, "resolve-gate");
  same(recordIntent(null, { change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state, "declare-plan");
  same(bug, "configure-checks", { checks: [] });
  same({ ...bug, obligations: pending("trust-review", "checks-pass") }, "satisfy-obligation");
  // Only the living document is left: its step is ospec close.
  same({ ...bug, obligations: pending("living-doc") }, "satisfy-obligation");
  assert.strictEqual(auto({ ...bug, obligations: pending("checks-pass", "living-doc") }).delegation.agent, "idd-worker");
  same(recordEvidence(bug, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }).state, "close");

  // The worker builds up to the review and takes the build back after it.
  assert.strictEqual(auto({ ...bug, obligations: pending("boundary-tests", "trust-review", "checks-pass") }).delegation.agent, "idd-worker");
});

test("two sessions cannot take over a worker until its writes are accounted for", () => {
  const state = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const next = nextForChange(state, { delegation: "auto" });
  assert.strictEqual(next.delegation.agent, "idd-worker");
  const stopped = { change: state.change, role: "idd-worker", stage: "execution", process: "failed", cause: "interrupted" };
  const resume = exclusive => reconcileNext(next, state, { ...stopped, exclusive }, { paths: () => ["src/a.js"] });
  for (const view of [resume(false), resume(undefined)]) {
    assert.strictEqual(view.recovery.action, "blocked");
    assert.match(view.execution_diagnostic.resume, /other sessions/);
    assert.strictEqual(view.delegation, undefined);
    assert.strictEqual(view.next_step.command, null);
  }
  const view = resume(true);
  assert.strictEqual(view.recovery.action, "inspect-work");
  const diagnostic = view.execution_diagnostic;
  assert.strictEqual(diagnostic.operation, "idd-worker");
  assert.strictEqual(diagnostic.started, "yes");
  assert.strictEqual(diagnostic.cause, "interrupted");
  assert.match(diagnostic.resume, /inspect.*edits/);
  assert.doesNotMatch(JSON.stringify(diagnostic), /src\/a/);
  const conversation = "private conversation";
  const blocked = reconcileNext(next, state, { role: conversation, stage: conversation, process: conversation, cause: conversation, output: conversation });
  assert.strictEqual(blocked.execution_diagnostic.operation, "unknown");
  assert.strictEqual(blocked.execution_diagnostic.started, "unknown");
  assert.doesNotMatch(JSON.stringify(blocked.execution_diagnostic), /private/);
  const timeout = reconcileNext(next, state, { ...stopped, exclusive: true, process: "timed-out", cause: "timeout" });
  assert.strictEqual(timeout.execution_diagnostic.started, "unknown");
  assert.strictEqual(timeout.execution_diagnostic.cause, "timeout");
  assert.match(timeout.execution_diagnostic.resume, /outstanding writes/);
  assert.deepStrictEqual(view.recovery.paths, ["src/a.js"]);
  assert.deepStrictEqual(view.pending_obligations, next.pending_obligations);
  assert.strictEqual(view.delegation, undefined);
  assert.deepStrictEqual(nextForChange(state, { delegation: "auto" }), next);
});

// The profile the worker is launched with (E1.94, REQ-idd-036): its floor,
// the risk level and the size of the plan and the diff.
test("[REQ-idd-036] the delegation block carries the worker's profile, from its floor, the risk level and the size of the plan and the diff", () => {
  const auto = (state, context = {}) => nextForChange(state, { delegation: "auto", workerFloor: "session", ...context }).delegation.profile;
  const bug = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  assert.deepStrictEqual(auto(bug), { tier: "session", effort_cap: "xhigh", reason: "risk standard, 1 file and 0 lines: the floor session" });
  // The plan's paths and the diff's count once; above 10 files or 400 lines the change is large, which only the reason says.
  const many = Array.from({ length: 11 }, (_, index) => `src/f${index}.js`);
  assert.deepStrictEqual(auto(bug, { diffSize: { paths: ["src/a.js", ...many.slice(2)], lines: 400 } }), { tier: "session", effort_cap: "xhigh", reason: "risk standard, 10 files and 400 lines: the floor session" });
  assert.deepStrictEqual(auto(bug, { diffSize: { paths: many, lines: 40 } }), { tier: "session", effort_cap: "xhigh", reason: "risk standard, 12 files and 40 lines, large: the floor session" });
  assert.match(auto(bug, { diffSize: { paths: [], lines: 401 } }).reason, /, large: the floor session$/);
  // A raise of the model to high raises the tier to premium; a large change keeps the effort capped at xhigh.
  const high = recordRisk(bug, { level: "high", reason: "billing" }).state;
  assert.deepStrictEqual(auto(high), { tier: "premium", effort_cap: "xhigh", reason: "risk high, 1 file and 0 lines: premium above the floor session" });
  assert.deepStrictEqual(auto(high, { diffSize: { paths: many, lines: 900 } }), {
    tier: "premium",
    effort_cap: "xhigh",
    reason: "risk high, 12 files and 900 lines, large: premium above the floor session",
  });
  // A floor above the table stays, and a floor models.yaml does not give counts as session.
  assert.strictEqual(auto(bug, { workerFloor: "premium" }).tier, "premium");
  assert.strictEqual(auto(bug, { workerFloor: "unknown" }).tier, "session");
  // The profile changes nothing else of the result.
  const { delegation, ...rest } = nextForChange(high, { delegation: "auto", workerFloor: "session" });
  assert.deepStrictEqual(rest, nextForChange(high));
});

test("[REQ-idd-036] the step of trust-review dispatches the reviewer with the profile the review returns", () => {
  const how = HOW["trust-review"]("rotate-tokens");
  assert.match(how, /^ospec review start --change rotate-tokens, dispatch review-trust on the returned paths with the returned profile, as references\/delegation\.md of the idd skill says, then ospec review record /);
});

test("[REQ-idd-034] next hands the reading before a change to the explorer only under delegation: auto", () => {
  const projectFiles = ["src/cli.js"];
  const plain = nextForProject([], { projectFiles });
  assert.strictEqual(plain.next_step.action, "open-change");
  assert.ok(!("delegation" in plain));
  assert.deepStrictEqual(nextForProject([], { projectFiles, delegation: "off" }), plain);

  const result = nextForProject([], { projectFiles, delegation: "auto" });
  assert.deepStrictEqual(Object.keys(result.delegation), ["agent", "how"]);
  assert.strictEqual(result.delegation.agent, "idd-explorer");
  for (const text of ["main session", "subagents", "references/delegation.md of the idd skill", "reading of rule 1", "only the user's request, word for word", "without rereading what it cites"]) {
    assert.ok(result.delegation.how.includes(text), `how must say: ${text}`);
  }
  const { delegation, ...rest } = result;
  assert.deepStrictEqual(rest, plain, "the block changes nothing else");
  // The foundation suggestion of an empty project stays beside it.
  assert.deepStrictEqual(nextForProject([], { delegation: "auto" }).suggestions, nextForProject([]).suggestions);

  // With changes open there is nothing to explore: choosing one is not opening one.
  const open = (change) => recordIntent(null, { change, kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS }).state;
  const choose = nextForProject([open("a-change"), open("b-change")], { delegation: "auto" });
  assert.strictEqual(choose.next_step.action, "choose-change");
  assert.ok(!("delegation" in choose));
});

test("[REQ-idd-034] a reply that needs prior context stays in the main session", () => {
  const { delegation } = nextForProject([], { delegation: "auto" });
  assert.match(delegation.how, /If the request depends on prior context[^.]*skip the explorer and read in the main session/);
  assert.ok(delegation.how.includes("keep the literal request in `--request`"));
});

test("[REQ-idd-034] reading a linked page differs from using the URL as a value", () => {
  const { delegation } = nextForProject([], { delegation: "auto" });
  assert.match(delegation.how, /needs the content of a URL, skip the explorer and read in the main session/);
  assert.match(delegation.how, /Otherwise[^.]*only the user's request, word for word, even if a URL is just a value/);
});

test("[REQ-idd-034] the explorer agent asks for every category a feature covers", () => {
  const explorer = fs.readFileSync(path.join(__dirname, "..", "..", "agents", "idd-explorer.agent.md"), "utf8");
  for (const { id } of FEATURE_CATEGORIES) assert.ok(explorer.includes(`\`${id}\``), `the explorer names ${id}`);
  assert.match(explorer, /^tools: \['read', 'search'\]$/m, "the explorer only reads and searches");
  assert.match(explorer, /at most 80 lines/);
});

test("the check step closes in the same call only while the rest is check evidence or the living document (E4.15)", () => {
  const base = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const pending = (...ids) => ids.map((id) => ({ id, signal: "always", status: "pending", evidence: [] }));
  const command = (state) => nextForChange(state).next_step.command;

  assert.strictEqual(command({ ...base, obligations: pending("checks-pass", "living-doc") }), "ospec check --change fix-it --close");
  assert.strictEqual(command({ ...base, obligations: pending("boundary-tests", "contract-spec-and-test", "checks-pass") }), "ospec check --change fix-it --close");
  assert.strictEqual(command({ ...base, obligations: pending("boundary-tests", "trust-review", "checks-pass") }), "ospec check --change fix-it", "a trust review is still to come");

  const declared = recordReferences(base, [{ kind: "adr", id: "0002" }]).state;
  const impact = { ...declared, obligations: pending("boundary-tests", "adr-impact-declaration", "checks-pass") };
  assert.strictEqual(
    command(impact),
    'ospec record impact --change fix-it --adr 0002 --impact <none|conforms|amends|supersedes|contradicts> --reason "<why>"',
    "an impact without its value is recorded before the check that would ask for it (E1.113)",
  );
  assert.strictEqual(command({ ...base, obligations: impact.obligations }), "ospec check --change fix-it", "the references are declared first");
  const conforming = recordImpact(impact, { kind: "adr", id: "0002", impact: "conforms", reason: "r" }).state;
  assert.strictEqual(command(conforming), "ospec check --change fix-it --close");
});

test("[REQ-idd-036] next forwards a saved user profile to worker and explorer delegation blocks (E1.171)", () => {
  const bug = planned({ change: "fix-it", kind: "bug", summary: "s", acceptance: "a", ...NO_OPEN_FACTS });
  const workerRes = nextForChange(bug, {
    delegation: "auto",
    workerFloor: "session",
    workerProfile: { name: "rapido", model: "sonnet", effort: "medium" },
  });
  assert.strictEqual(workerRes.delegation.profile.saved_profile, "rapido");
  assert.strictEqual(workerRes.delegation.profile.model, "sonnet");
  assert.strictEqual(workerRes.delegation.profile.effort_floor, "medium");
  assert.strictEqual(workerRes.delegation.profile.effort_cap, "xhigh");

  const explorerRes = nextForProject([], {
    projectFiles: ["src/cli.js"],
    delegation: "auto",
    explorerProfile: { name: "rapido", model: "haiku", effort: "low" },
  });
  assert.deepStrictEqual(explorerRes.delegation.profile, {
    tier: "session",
    effort_cap: "xhigh",
    saved_profile: "rapido",
    model: "haiku",
    effort_floor: "low",
    reason: "explorer: profile rapido (model haiku, effort floor low)",
  });
});
