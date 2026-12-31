"use strict";

// E1.2 ospec-cli-core: pure record reducers over the idd-state/v1 contract
// (openspec/specs/idd/spec.md, REQ-idd-003, 005–008, 011). Each reducer returns
// { state, changed }, never mutates its input, repeats as a no-op and refuses
// conflicting rewrites with a coded error.

const test = require("node:test");
const assert = require("node:assert");

const { GATES, owedQuestion, riskOf, unaskedRisk, validateState } = require("./idd-contract.js");
const {
  IddRecordError,
  requireAskedRisk,
  recordAssumption,
  recordChangelog,
  recordCommitMessage,
  recordCompletes,
  recordAttestation,
  recordBase,
  recordEvidence,
  recordGate,
  recordImpact,
  recordIntent,
  recordPause,
  recordReferences,
  recordRetract,
  recordRisk,
  recordSignal,
  recordWithdraw,
  reopenDerived,
} = require("./idd-record.js");

// The open-facts declaration every resolved intent needs (REQ-idd-018).
const NO_OPEN_FACTS = Object.freeze({ noOpenFacts: true, basis: "The request fixes every behavior." });

const BUG_INTENT = Object.freeze({
  change: "fix-pagination",
  kind: "bug",
  summary: "Fix the last page.",
  acceptance: "Two full pages.",
  ...NO_OPEN_FACTS,
});

function opened(input = BUG_INTENT) {
  return recordIntent(null, input).state;
}

test("pause and resume preserve review attempts, decisions and pending work", () => {
  const state = recordGate(opened(), { id: "user-decision", action: "open", reason: "Which date?" }).state;
  state.reviews = [{ schema_version: 2, lineage_id: "r1", status: "reviewing", generation: 2, correction_history: [{ attempt: 1 }] }];
  const before = structuredClone(state);
  const paused = recordPause(state, { reason: " Wait for Friday " }).state;
  assertValid(paused);
  assert.deepStrictEqual(paused, { ...before, pause_reason: "Wait for Friday" });
  assert.deepStrictEqual(state, before);
  assert.strictEqual(recordPause(paused, { reason: "Wait for Friday" }).changed, false);
  assert.deepStrictEqual(recordPause(paused, { resume: true }).state, before);
  assert.strictEqual(recordPause(state, { resume: true }).changed, false);
  assertCode(() => recordPause(paused, { reason: " " }), "reason-required");
  for (const status of ["abandoned", "closed"]) {
    assertCode(() => recordPause({ ...state, status }, { reason: "later" }), `change-${status}`);
    assertCode(() => recordPause({ ...paused, status }, { resume: true }), `change-${status}`);
  }
});

function assertCode(fn, code) {
  assert.throws(fn, (error) => error instanceof IddRecordError && error.code === code);
}

function assertValid(state) {
  assert.deepStrictEqual(validateState(state), { ok: true, errors: [] });
}

// ---------------------------------------------------------------------------
// record intent
// ---------------------------------------------------------------------------

test("a resolved intent opens the change with the always signal and checks-pass", () => {
  const { state, changed } = recordIntent(null, BUG_INTENT);
  assert.strictEqual(changed, true);
  assertValid(state);
  assert.strictEqual(state.mode, "idd");
  assert.strictEqual(state.status, "open");
  assert.deepStrictEqual(state.intent, { kind: "bug", summary: "Fix the last page.", acceptance: "Two full pages." });
  assert.deepStrictEqual(state.signals.map((s) => [s.id, s.source]), [["always", "declaration"]]);
  assert.deepStrictEqual(state.obligations, [{ id: "checks-pass", signal: "always", status: "pending", evidence: [] }]);
  assert.deepStrictEqual(state.gates, []);
});

test("an ambiguous intent opens the gate, keeps the request and derives nothing", () => {
  const { state } = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." });
  assertValid(state);
  assert.deepStrictEqual(state.intent, { request: "Improve the login.", kind: null, summary: null, acceptance: null });
  assert.deepStrictEqual(state.gates, [{ id: "ambiguous-intent", status: "open" }]);
  assert.deepStrictEqual(state.signals, []);
  assert.deepStrictEqual(state.obligations, []);
});

test("repeating the same intent is a no-op and a different one is refused", () => {
  const state = opened();
  const repeat = recordIntent(state, BUG_INTENT);
  assert.strictEqual(repeat.changed, false);
  assert.deepStrictEqual(repeat.state, state);
  assertCode(() => recordIntent(state, { ...BUG_INTENT, summary: "Something else." }), "intent-conflict");
});

test("resolving an ambiguous intent needs the user's answer and its source", () => {
  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;
  const resolution = {
    change: "improve-login",
    kind: "bug",
    summary: "Fix the timeout.",
    acceptance: "Login in < 2s.",
    ...NO_OPEN_FACTS,
  };
  assertCode(() => recordIntent(ambiguous, resolution), "gate-answer-required");

  const { state, changed } = recordIntent(ambiguous, { ...resolution, answer: "the timeout bug", source: "user" });
  assert.strictEqual(changed, true);
  assertValid(state);
  assert.deepStrictEqual(state.intent, {
    request: "Improve the login.",
    kind: "bug",
    summary: "Fix the timeout.",
    acceptance: "Login in < 2s.",
  });
  assert.deepStrictEqual(state.gates, [
    { id: "ambiguous-intent", status: "resolved", answer: "the timeout bug", source: "user" },
  ]);
  assert.deepStrictEqual(state.obligations.map((o) => o.id), ["checks-pass"]);
});

// #343: the source of a user's answer is one of GATE_SOURCES. The agent still
// declares it; the CLI only refuses a value outside the list.
test("a user's answer comes from user or user-unverified, in a gate and in the ambiguous intent", () => {
  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;
  const resolution = { change: "improve-login", kind: "bug", summary: "Fix the timeout.", acceptance: "Login in < 2s.", answer: "the timeout bug", ...NO_OPEN_FACTS };
  assertCode(() => recordIntent(ambiguous, { ...resolution, source: "banana" }), "invalid-source");
  assert.strictEqual(recordIntent(ambiguous, { ...resolution, source: "user-unverified" }).changed, true);

  const open = recordGate(opened(), { id: "irreversible-operation", action: "open", reason: "drops fax_number" }).state;
  const answer = { id: "irreversible-operation", action: "resolve", answer: "approve the data loss" };
  assertCode(() => recordGate(open, { ...answer, source: "banana" }), "invalid-source");
  for (const source of ["user", "user-unverified"]) {
    assert.deepStrictEqual(recordGate(open, { ...answer, source }).state.gates[0].source, source);
  }
});

// E1.82: the answer the user gave in the dialog of the Claude Code mod
// ospec-workflow-mod, verified by the CLI, on any gate that
// record gate resolves; the ambiguous intent and a retraction stay in text.
test("[E1.82] user-dialog resolves a gate only with a verified dialog proof, and never the ambiguous intent or a retraction", () => {
  const refusedWith = (fn, cause) =>
    assert.throws(fn, (error) => error instanceof IddRecordError && error.code === "dialog-refused" && cause.test(error.message), String(cause));
  const irreversible = recordGate(opened(), { id: "irreversible-operation", action: "open", reason: "drops fax_number" }).state;
  const asked = recordIntent(null, { ...BUG_INTENT, noOpenFacts: undefined, basis: undefined, openFacts: ["Is an unknown code an error?"] }).state;
  for (const [open, id] of [[irreversible, "irreversible-operation"], [asked, "open-facts"]]) {
    const answer = { id, action: "resolve", answer: "Q → Yes", source: "user-dialog" };
    for (const dialog of [undefined, false, "1"]) {
      refusedWith(() => recordGate(open, { ...answer, dialog }), /only the dialog of the Claude Code mod ospec-workflow-mod records --source user-dialog/);
    }
    for (const view of [{}, { shown: "A" }, { showing: () => "A" }, { shown: "A", showing: () => "B" }]) {
      assertCode(() => recordGate(open, { ...answer, dialog: true, ...view }), "gate-changed");
    }
    const { state, changed } = recordGate(open, { ...answer, dialog: true, shown: "A", showing: (entry) => (entry.id === id ? "A" : "B") });
    assert.strictEqual(changed, true);
    const gate = state.gates.find((entry) => entry.id === id);
    assert.deepStrictEqual([gate.status, gate.source, gate.answer], ["resolved", "user-dialog", "Q → Yes"]);
    assertValid(state);
    assertValid({ ...state, gates: state.gates.map((entry) => (entry === gate ? { ...entry, opened_turn: 3, resolved_turn: 3 } : entry)) });
    assert.strictEqual(recordGate(state, { ...answer, dialog: true }).changed, false, "the same answer again changes nothing");
    assertCode(() => recordGate(state, { ...answer, source: "user" }), "gate-conflict");
  }

  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;
  refusedWith(
    () => recordIntent(ambiguous, { change: "improve-login", kind: "bug", summary: "s", acceptance: "a", answer: "x", source: "user-dialog", dialog: true, ...NO_OPEN_FACTS }),
    /ambiguous-intent takes the user's answer in text/,
  );
  refusedWith(() => recordRetract(opened(), { id: "persistent-data", reason: "no data", answer: "No data.", source: "user-dialog" }), /the retraction of persistent-data takes the user's answer in text/);
});

// ---------------------------------------------------------------------------
// open facts (REQ-idd-018)
// ---------------------------------------------------------------------------

const FEATURE = Object.freeze({
  change: "discount-codes",
  kind: "feature",
  summary: "Discount codes.",
  acceptance: "VERANO10 takes 10%.",
});

test("a resolved intent must declare its open facts or why there are none", () => {
  assertCode(() => recordIntent(null, FEATURE), "facts-undeclared");
  assertCode(() => recordIntent(null, { ...FEATURE, noOpenFacts: true }), "facts-undeclared");
  assertCode(() => recordIntent(null, { ...FEATURE, noOpenFacts: true, basis: "  " }), "facts-undeclared");
  assertCode(() => recordIntent(null, { ...FEATURE, openFacts: [] }), "facts-undeclared");
  assertCode(() => recordIntent(null, { ...FEATURE, openFacts: ["Case?"], ...NO_OPEN_FACTS }), "facts-undeclared");
  assertCode(() => recordIntent(null, { ...FEATURE, openFacts: [" "] }), "facts-undeclared");
});

test("a feature is refused until every category is covered", () => {
  const { citedCoverage } = require("./idd-facts.js");
  let thrown;
  try {
    recordIntent(null, { ...FEATURE, ...NO_OPEN_FACTS });
  } catch (error) {
    thrown = error;
  }
  assert.strictEqual(thrown.code, "facts-undeclared");
  assert.match(thrown.how, /--open-fact inputs:/);
  const covered = recordIntent(null, { ...FEATURE, coverage: citedCoverage() });
  assertValid(covered.state);
  assert.deepStrictEqual(covered.state.gates, []);
  const asked = citedCoverage().map((entry, index) =>
    index === 0 ? { category: "inputs", question: "¿el título admite más de 200 caracteres?" } : entry,
  );
  const open = recordIntent(null, { ...FEATURE, change: "other-codes", coverage: asked }).state;
  assert.deepStrictEqual(
    open.gates.map((gate) => gate.id),
    ["open-facts"],
  );
  assert.strictEqual(recordAssumption(open, { text: "El título admite 200 caracteres." }).state.assumptions[0], "El título admite 200 caracteres.");
});

// E4.16: a project without a UI covers the five core categories; the stored
// state stays valid without url-state and accessibility, and not with less.
test("a feature without url-state and accessibility records and validates", () => {
  const { CORE_CATEGORY_IDS, citedCoverage } = require("./idd-facts.js");
  const core = citedCoverage()
    .filter((entry) => CORE_CATEGORY_IDS.includes(entry.category))
    .map((entry, index) => (index === 0 ? { category: "inputs", question: "¿el título admite más de 200 caracteres?" } : entry));
  const { state } = recordIntent(null, { ...FEATURE, coverage: core });
  assertValid(state);
  assert.deepStrictEqual(state.facts.coverage.map((entry) => entry.category), [...CORE_CATEGORY_IDS]);
  const fewer = { ...state, facts: { coverage: state.facts.coverage.filter((entry) => entry.category !== "errors") } };
  assert.ok(validateState(fewer).errors.includes("facts.coverage must cover every feature category"));
});

// E1.75: a feature asks at least one category only with a public contract,
// persistent data or a security boundary. One that joins a feature that cited
// every category leaves the question owed: the repeated intent that asks turns
// cited categories into questions, keeps the rest, and opens open-facts.
const RISK_ASKS = "a feature with a public contract, persistent data or a security boundary asks at least one category";

test("a feature owes a question once a risk signal joins its cites, and asks it through the repeated intent (E1.75)", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const cited = recordIntent(null, { ...FEATURE, coverage: citedCoverage() }).state;
  assert.strictEqual(unaskedRisk(cited), null);
  assert.doesNotThrow(() => requireAskedRisk(cited, "the template"));
  const question = "¿Un código caducado en codes.json se lee como inválido?";
  const asked = citedCoverage().map((entry) => (entry.category === "persistence" ? { category: "persistence", question } : entry));
  // Without a risk signal the facts stay as recorded.
  assertCode(() => recordIntent(cited, { ...FEATURE, coverage: asked }), "intent-conflict");
  assert.strictEqual(unaskedRisk(recordSignal(cited, { id: "multi-unit-or-decision", reason: "declared 2 work units", source: "declaration" }).state), null);

  const signal = { id: "persistent-data", reason: "persistent data: touches db/migrations/001.sql", source: "diff" };
  const risky = recordSignal(cited, signal).state;
  assert.deepStrictEqual(unaskedRisk(risky), { level: "high", source: "signal", signal: signal.id, reason: signal.reason });
  assert.deepStrictEqual(risky.gates, [], "the signal opens no gate without a question");
  let thrown;
  try {
    requireAskedRisk(risky, "the template");
  } catch (error) {
    thrown = error;
  }
  assert.deepStrictEqual([thrown.code, thrown.how], ["facts-undeclared", "the template"]);
  assert.strictEqual(thrown.message, `${signal.reason}: ${RISK_ASKS.replace("asks", "must ask")} with --open-fact; cites and quotes cover the rest`);

  // The replay of the cites changes nothing; another cite, a category more or
  // less, or another summary stay conflicts.
  assert.strictEqual(recordIntent(risky, { ...FEATURE, coverage: citedCoverage() }).changed, false);
  const recited = asked.map((entry) => (entry.category === "copy" ? { category: "copy", cite: { kind: "path", path: "README.md", line: 3 } } : entry));
  assertCode(() => recordIntent(risky, { ...FEATURE, coverage: recited }), "intent-conflict");
  assertCode(() => recordIntent(risky, { ...FEATURE, coverage: asked.filter((entry) => entry.category !== "url-state") }), "intent-conflict");
  assertCode(() => recordIntent(risky, { ...FEATURE, summary: "Other codes.", coverage: asked }), "intent-conflict");

  const { state, changed } = recordIntent(risky, { ...FEATURE, coverage: asked });
  assert.strictEqual(changed, true);
  assertValid(state);
  assert.strictEqual(unaskedRisk(state), null);
  assert.deepStrictEqual(state.facts.coverage.find((entry) => entry.category === "persistence"), { category: "persistence", question });
  assert.deepStrictEqual(state.gates, [{ id: "open-facts", status: "open", reason: `${signal.reason}: ${RISK_ASKS}` }]);
  // Once asked, the facts stay as recorded again.
  const answered = recordGate(state, { id: "open-facts", action: "resolve", answer: "Sí, inválido.", source: "user" }).state;
  const more = asked.map((entry) => (entry.category === "copy" ? { category: "copy", question: '¿El aviso dice "código caducado"?' } : entry));
  assertCode(() => recordIntent(answered, { ...FEATURE, coverage: more }), "intent-conflict");
  // A bug owes no category.
  assert.strictEqual(unaskedRisk(recordSignal(opened(), signal).state), null);
});

// E1.79: the model raises the level of a change with its reason, and the level
// only rises. A feature it raises to high owes the question as a risk signal
// does (E1.75).
const DOCS = Object.freeze({ change: "fix-typo", kind: "docs", summary: "Fix a typo.", acceptance: "The word reads right.", ...NO_OPEN_FACTS });

test("record risk raises the level with its reason, and the current level records nothing (E1.79)", () => {
  const docs = opened(DOCS);
  assert.strictEqual(riskOf(docs).level, "passive");
  const standard = recordRisk(docs, { level: "standard", reason: "the typo is in the release notes" });
  assert.strictEqual(standard.changed, true);
  assertValid(standard.state);
  assert.deepStrictEqual(standard.state.risk_raise, { level: "standard", reason: "the typo is in the release notes" });
  assert.deepStrictEqual(riskOf(standard.state), { level: "standard", source: "model", reason: "the typo is in the release notes" });
  assert.strictEqual(docs.risk_raise, undefined, "the input is not mutated");
  // The current level, whatever its reason, records nothing.
  const again = recordRisk(standard.state, { level: "standard", reason: "another reason" });
  assert.strictEqual(again.changed, false);
  assert.strictEqual(again.state, standard.state);
  assert.strictEqual(recordRisk(opened(), { level: "standard", reason: "a bug is standard" }).changed, false);
  const high = recordRisk(standard.state, { level: "high", reason: "it ships the changelog" }).state;
  assert.deepStrictEqual(high.risk_raise, { level: "high", reason: "it ships the changelog" });
});

test("record risk refuses a lower level with what sustains the current one, passive and a missing reason (E1.79)", () => {
  const contract = recordSignal(opened(), { id: "public-contract", reason: "public contract: touches src/api/pages.js", source: "diff" }).state;
  let thrown;
  try {
    recordRisk(contract, { level: "standard", reason: "only a comment" });
  } catch (error) {
    thrown = error;
  }
  assert.strictEqual(thrown.code, "risk-lowered");
  assert.strictEqual(thrown.message, "the risk of fix-pagination is high, from signal public-contract (public contract: touches src/api/pages.js); it never goes down to standard");
  assert.match(thrown.how, /^the level only rises: leave it at high; only ospec record retract --change fix-pagination --signal public-contract --reason "<why>"/);
  const raised = recordRisk(opened(DOCS), { level: "high", reason: "it ships the changelog" }).state;
  try {
    recordRisk(raised, { level: "standard", reason: "smaller than thought" });
  } catch (error) {
    thrown = error;
  }
  assert.strictEqual(thrown.code, "risk-lowered");
  assert.match(thrown.message, /is high, from the model's raise \(it ships the changelog\)/);
  assert.match(thrown.how, /a raise never goes down/);
  assertCode(() => recordRisk(opened(DOCS), { level: "passive", reason: "r" }), "invalid-risk-level");
  assertCode(() => recordRisk(opened(DOCS), { level: "critical", reason: "r" }), "invalid-risk-level");
  assertCode(() => recordRisk(opened(DOCS), { level: "high" }), "reason-required");
  assertCode(() => recordRisk(opened(DOCS), { level: "high", reason: "  " }), "reason-required");
  const ambiguous = recordIntent(null, { change: "vague", ambiguous: true, request: "improve it" }).state;
  assertCode(() => recordRisk(ambiguous, { level: "high", reason: "r" }), "ambiguous-intent-open");
  // A retraction lowers the part the signal gave, never the raise.
  const kept = recordRisk(opened(DOCS), { level: "standard", reason: "kept" }).state;
  const both = recordSignal(kept, { id: "public-contract", reason: "public contract: docs/api/x.md", source: "declaration" }).state;
  assert.strictEqual(recordRisk(both, { level: "high", reason: "r" }).changed, false, "high already");
  assert.strictEqual(riskOf(both).level, "high");
  const retracted = recordRetract(both, { id: "public-contract", reason: "the file is prose" }).state;
  assert.deepStrictEqual(riskOf(retracted), { level: "standard", source: "model", reason: "kept" });
});

test("a feature the model raises to high owes a question, and a raise to standard owes none (E1.79)", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const cited = recordIntent(null, { ...FEATURE, coverage: citedCoverage() }).state;
  assert.strictEqual(owedQuestion(recordRisk(cited, { level: "standard", reason: "touches the cart" }).state), null);
  const raised = recordRisk(cited, { level: "high", reason: "touches billing" }).state;
  const owed = "risk high, raised by the model (touches billing): a feature of risk high asks at least one category";
  assert.deepStrictEqual(owedQuestion(raised), { risk: "high", reason: owed });
  assertCode(() => requireAskedRisk(raised, "the template"), "facts-undeclared");
  const question = "¿Un código caducado en codes.json se lee como inválido?";
  const asked = citedCoverage().map((entry) => (entry.category === "persistence" ? { category: "persistence", question } : entry));
  const { state } = recordIntent(raised, { ...FEATURE, coverage: asked });
  assert.strictEqual(owedQuestion(state), null);
  assert.deepStrictEqual(state.gates, [{ id: "open-facts", status: "open", reason: owed }]);
});

// E1.117: the UI categories a feature lacks join it once the change touches a
// UI file; everything else it recorded stays.
test("a recorded feature takes only the UI categories it lacks, and a question of them opens open-facts (E1.117)", () => {
  const { UI_CATEGORY_IDS, citedCoverage } = require("./idd-facts.js");
  const all = citedCoverage();
  const core = all.filter((entry) => !UI_CATEGORY_IDS.includes(entry.category));
  const cited = recordIntent(null, { ...FEATURE, coverage: core }).state;
  assert.strictEqual(recordIntent(cited, { ...FEATURE, coverage: core }).changed, false);

  // Cited, they join without a gate.
  const joined = recordIntent(cited, { ...FEATURE, coverage: all });
  assert.strictEqual(joined.changed, true);
  assertValid(joined.state);
  assert.deepStrictEqual(joined.state.facts.coverage, all);
  assert.deepStrictEqual(joined.state.gates, []);

  // Asked, they open open-facts, after the answer to what was already asked.
  const ask = (coverage, category, question) => coverage.map((entry) => (entry.category === category ? { category, question } : entry));
  const asking = ask(core, "inputs", "¿Se admiten más de 200 códigos?");
  const open = recordIntent(null, { ...FEATURE, coverage: asking }).state;
  const withUi = ask(ask(all, "inputs", "¿Se admiten más de 200 códigos?"), "url-state", '¿El código va en "?code="?');
  assertCode(() => recordIntent(open, { ...FEATURE, coverage: withUi }), "open-facts-open");
  const answered = recordGate(open, { id: "open-facts", action: "resolve", answer: "No.", source: "user" }).state;
  const { state } = recordIntent(answered, { ...FEATURE, coverage: withUi });
  assertValid(state);
  assert.deepStrictEqual(state.gates, [
    answered.gates[0],
    { id: "open-facts", status: "open", reason: "the change touches a UI file: url-state joins the feature, and the questions already answered keep their answer", questions: ['¿El código va en "?code="?'] },
  ]);

  // Nothing recorded changes or leaves with them, nor the intent.
  assertCode(() => recordIntent(answered, { ...FEATURE, coverage: ask(withUi, "copy", '¿Dice "código caducado"?') }), "intent-conflict");
  assertCode(() => recordIntent(answered, { ...FEATURE, coverage: all }), "intent-conflict");
  assertCode(() => recordIntent(joined.state, { ...FEATURE, coverage: core }), "intent-conflict");
  assertCode(() => recordIntent(cited, { ...FEATURE, summary: "Other codes.", coverage: all }), "intent-conflict");

  // A risk signal that owes its question takes it from a UI category too.
  const signal = { id: "persistent-data", reason: "persistent data: touches db/migrations/001.sql", source: "diff" };
  const risky = recordIntent(recordSignal(cited, signal).state, { ...FEATURE, coverage: ask(all, "accessibility", "¿El aviso se lee con role=alert?") }).state;
  assertValid(risky);
  assert.strictEqual(unaskedRisk(risky), null);
  assert.deepStrictEqual(risky.gates, [{ id: "open-facts", status: "open", reason: `${signal.reason}: ${RISK_ASKS}` }]);
});

test("no open facts records the basis and opens no gate", () => {
  const { state } = recordIntent(null, { ...FEATURE, kind: "bug", ...NO_OPEN_FACTS });
  assertValid(state);
  assert.deepStrictEqual(state.facts, { basis: "The request fixes every behavior." });
  assert.deepStrictEqual(state.gates, []);
});

test("open facts open the open-facts gate, which only the user's answer resolves", () => {
  const questions = ["Is the threshold checked after the discount?", "Is an unknown code an error?"];
  const { state } = recordIntent(null, { ...FEATURE, kind: "bug", openFacts: [...questions, questions[0]] });
  assertValid(state);
  assert.deepStrictEqual(state.facts, { open: questions });
  assert.deepStrictEqual(state.gates, [{ id: "open-facts", status: "open" }]);
  assert.deepStrictEqual(state.obligations.map((o) => o.id), ["checks-pass"]);

  assert.strictEqual(recordIntent(state, { ...FEATURE, kind: "bug", openFacts: questions }).changed, false);
  assertCode(() => recordIntent(state, { ...FEATURE, kind: "bug", openFacts: ["Other?"] }), "intent-conflict");
  assertCode(() => recordGate(state, { id: "open-facts", action: "open" }), "gate-managed-by-intent");
  assertCode(() => recordGate(state, { id: "open-facts", action: "resolve" }), "gate-answer-required");

  const answer = "After the discount; an unknown code throws.";
  const resolved = recordGate(state, { id: "open-facts", action: "resolve", answer, source: "user" });
  assertValid(resolved.state);
  assert.deepStrictEqual(resolved.state.gates, [{ id: "open-facts", status: "resolved", answer, source: "user" }]);
});

test("resolving an ambiguous intent also declares its open facts", () => {
  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;
  const resolution = {
    change: "improve-login",
    kind: "bug",
    summary: "Fix the timeout.",
    acceptance: "Login in < 2s.",
    answer: "the timeout bug",
    source: "user",
  };
  assertCode(() => recordIntent(ambiguous, resolution), "facts-undeclared");
  const { state } = recordIntent(ambiguous, { ...resolution, openFacts: ["Which timeout?"] });
  assertValid(state);
  assert.deepStrictEqual(
    state.gates.map((g) => [g.id, g.status]),
    [
      ["ambiguous-intent", "resolved"],
      ["open-facts", "open"],
    ],
  );
});

test("the state validator checks the facts declaration", () => {
  const { state } = recordIntent(null, { ...FEATURE, kind: "bug", openFacts: ["Case?"] });
  assert.strictEqual(validateState({ ...state, facts: { open: [] } }).ok, false);
  assert.strictEqual(validateState({ ...state, facts: { open: ["Case?"], basis: "both" } }).ok, false);
  assert.strictEqual(validateState({ ...state, facts: { basis: "" }, gates: [] }).ok, false);
  assert.strictEqual(validateState({ ...state, facts: { basis: "fixed" } }).ok, false, "open-facts needs open facts");
  const legacy = structuredClone(opened());
  delete legacy.facts;
  assertValid(legacy);
});

test("an incomplete or malformed intent is refused", () => {
  assertCode(() => recordIntent(null, { change: "fix-it", kind: "bug", summary: "x" }), "intent-incomplete");
  assertCode(() => recordIntent(null, { ...BUG_INTENT, kind: "chore" }), "intent-incomplete");
  assertCode(() => recordIntent(null, { change: "improve-login", ambiguous: true }), "intent-incomplete");
  assertCode(() => recordIntent(null, { ...BUG_INTENT, change: "Fix Pagination" }), "invalid-change-id");
});

test("reducers never mutate their input", () => {
  const state = opened();
  const snapshot = structuredClone(state);
  recordSignal(state, { id: "bug-fix", reason: "intent kind bug", source: "declaration" });
  recordGate(state, { id: "irreversible-operation", action: "open", reason: "drops a column" });
  assert.deepStrictEqual(state, snapshot);
});

// ---------------------------------------------------------------------------
// record signal (REQ-idd-005, REQ-idd-006, REQ-idd-008)
// ---------------------------------------------------------------------------

test("a signal adds its catalog obligation once, however often it is recorded", () => {
  const first = recordSignal(opened(), { id: "bug-fix", reason: "intent kind bug", source: "declaration" });
  assert.strictEqual(first.changed, true);
  assertValid(first.state);
  assert.deepStrictEqual(first.state.obligations.map((o) => [o.id, o.signal, o.status]), [
    ["checks-pass", "always", "pending"],
    ["repro-test", "bug-fix", "pending"],
  ]);

  const again = recordSignal(first.state, { id: "bug-fix", reason: "seen in the diff", source: "diff" });
  assert.strictEqual(again.changed, false);
  assert.deepStrictEqual(again.state, first.state);
});

test("a signal needs a reason and a known source, and must be in the catalog", () => {
  const state = opened();
  assertCode(() => recordSignal(state, { id: "bug-fix", source: "declaration" }), "reason-required");
  assertCode(() => recordSignal(state, { id: "bug-fix", reason: "r", source: "guess" }), "invalid-source");
  assertCode(() => recordSignal(state, { id: "size-large", reason: "r", source: "diff" }), "unknown-signal");
});

test("no signal is recorded while the intent is ambiguous", () => {
  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;
  assertCode(() => recordSignal(ambiguous, { id: "always", reason: "r", source: "declaration" }), "ambiguous-intent-open");
});

test("a returning signal reopens its withdrawn obligation", () => {
  const state = opened();
  state.obligations.push({
    id: "repro-test",
    signal: "bug-fix",
    status: "withdrawn",
    evidence: [],
    withdrawn_reason: "not a bug",
  });
  const { state: next } = recordSignal(state, { id: "bug-fix", reason: "diff touches a repro", source: "diff" });
  assert.deepStrictEqual(next.obligations[1], { id: "repro-test", signal: "bug-fix", status: "pending", evidence: [] });
});

// ---------------------------------------------------------------------------
// record gate (REQ-idd-008)
// ---------------------------------------------------------------------------

test("a gate opens once with its reason and resolves only with an answer and a source", () => {
  const open = recordGate(opened(), { id: "irreversible-operation", action: "open", reason: "drops fax_number" });
  assertValid(open.state);
  assert.deepStrictEqual(open.state.gates, [{ id: "irreversible-operation", status: "open", reason: "drops fax_number", operations: ["drops fax_number"] }]);
  assert.strictEqual(recordGate(open.state, { id: "irreversible-operation", action: "open", reason: "drops fax_number" }).changed, false);

  assertCode(() => recordGate(open.state, { id: "irreversible-operation", action: "resolve" }), "gate-answer-required");
  const resolved = recordGate(open.state, {
    id: "irreversible-operation",
    action: "resolve",
    answer: "approve the data loss",
    source: "user",
  });
  assertValid(resolved.state);
  assert.deepStrictEqual(resolved.state.gates[0], {
    id: "irreversible-operation",
    status: "resolved",
    reason: "drops fax_number",
    operations: ["drops fax_number"],
    answer: "approve the data loss",
    source: "user",
  });

  const repeat = { id: "irreversible-operation", action: "resolve", answer: "approve the data loss", source: "user" };
  assert.strictEqual(recordGate(resolved.state, repeat).changed, false);
  assertCode(() => recordGate(resolved.state, { ...repeat, answer: "reject" }), "gate-conflict");
  // The refusal names what differs: the answer, or only its source.
  assert.throws(() => recordGate(resolved.state, { ...repeat, answer: "reject" }), /already resolved with a different answer$/);
  assert.throws(() => recordGate(resolved.state, { ...repeat, source: "user-unverified" }), /already resolved with the same answer from source user$/);
});

test("an answered irreversible operation approves only the operations it was asked about (gate bypass)", () => {
  const gate = (reason) => ({ id: "irreversible-operation", action: "open", reason });
  const open = recordGate(opened(), gate("drops fax_number")).state;
  // Another operation while the entry waits joins it, asked again with both.
  const joined = recordGate(open, gate("purges the cache"));
  assert.strictEqual(joined.changed, true);
  assertValid(joined.state);
  assert.deepStrictEqual(joined.state.gates, [{
    id: "irreversible-operation",
    status: "open",
    reason: "irreversible operation: drops fax_number; purges the cache",
    operations: ["drops fax_number", "purges the cache"],
  }]);
  assert.strictEqual(recordGate(joined.state, gate("purges the cache")).changed, false);

  const resolved = recordGate(joined.state, { id: "irreversible-operation", action: "resolve", answer: "Approve both.", source: "user" }).state;
  // An approved operation changes nothing, with or without the reason prefix.
  assert.strictEqual(recordGate(resolved, gate("purges the cache")).changed, false);
  assert.strictEqual(recordGate(resolved, gate("irreversible operation: purges the cache")).changed, false);
  // Any other one opens its own entry.
  const again = recordGate(resolved, gate("rewrite published history"));
  assert.strictEqual(again.changed, true);
  assertValid(again.state);
  assert.deepStrictEqual(again.state.gates.map(({ status, reason }) => [status, reason]), [
    ["resolved", "irreversible operation: drops fax_number; purges the cache"],
    ["open", "rewrite published history"],
  ]);
});

test("an irreversible entry recorded before the operations list approves the operation of its reason (gate bypass)", () => {
  const state = opened();
  state.gates.push({ id: "irreversible-operation", status: "resolved", reason: "irreversible operation: declared drop-table", answer: "Yes.", source: "user" });
  assertValid(state);
  assert.strictEqual(recordGate(state, { id: "irreversible-operation", action: "open", reason: "irreversible operation: declared drop-table" }).changed, false);
  const other = recordGate(state, { id: "irreversible-operation", action: "open", reason: "irreversible operation: declared drop-column" });
  assert.deepStrictEqual(other.state.gates.map((entry) => entry.status), ["resolved", "open"]);
});

test("[E1.112] user-decision asks one question at a time, named by its reason", () => {
  const gate = (reason) => ({ id: "user-decision", action: "open", reason });
  assertCode(() => recordGate(opened(), { id: "user-decision", action: "open" }), "reason-required");
  assertCode(() => recordGate(opened(), gate("  ")), "reason-required");

  const open = recordGate(opened(), gate("Widen Copilot's permissions with --add-dir?"));
  assert.strictEqual(open.changed, true);
  assertValid(open.state);
  assert.deepStrictEqual(open.state.gates, [{ id: "user-decision", status: "open", reason: "Widen Copilot's permissions with --add-dir?" }]);
  // The same question again changes nothing; another one waits for the answer.
  assert.strictEqual(recordGate(open.state, gate("Widen Copilot's permissions with --add-dir?")).changed, false);
  assertCode(() => recordGate(open.state, gate("Split E1.111 per host?")), "gate-open");

  const resolved = recordGate(open.state, { id: "user-decision", action: "resolve", answer: "Yes, only the repository.", source: "user" }).state;
  assertValid(resolved);
  // Once answered, the next question opens its own entry.
  const again = recordGate(resolved, gate("Split E1.111 per host?"));
  assert.strictEqual(again.changed, true);
  assertValid(again.state);
  assert.deepStrictEqual(again.state.gates.map(({ status, reason }) => [status, reason]), [
    ["resolved", "Widen Copilot's permissions with --add-dir?"],
    ["open", "Split E1.111 per host?"],
  ]);
  // No delegated answer: only the user answers it.
  assertCode(() => recordGate(again.state, { id: "user-decision", action: "resolve", source: "delegated", run: "run-7", registered: true, turn: 4 }), "delegation-refused");
});

test("[E1.112] a user-decision entry without its question is invalid", () => {
  const state = opened();
  state.gates.push({ id: "user-decision", status: "open" });
  assert.match(validateState(state).errors.join("\n"), /gate user-decision must name the question it asks the user/);
});

test("gate records reject unknown gates, unopened resolutions and the intent-owned gate", () => {
  const state = opened();
  assertCode(() => recordGate(state, { id: "size-review", action: "open" }), "unknown-gate");
  assertCode(
    () => recordGate(state, { id: "irreversible-operation", action: "resolve", answer: "a", source: "user" }),
    "gate-not-open",
  );
  assertCode(() => recordGate(state, { id: "ambiguous-intent", action: "open" }), "gate-managed-by-intent");
  assertCode(() => recordGate(state, { id: "irreversible-operation", action: "skip" }), "invalid-action");
});

// ---------------------------------------------------------------------------
// options and delegated answers (E1.158, REQ-idd-030)
// ---------------------------------------------------------------------------

const QUESTIONS = Object.freeze(["Is the threshold checked after the discount?", "Is an unknown code an error?"]);
const AFTER = Object.freeze({ label: "After the discount", why: "the threshold reads what the customer pays" });
const BEFORE = Object.freeze({ label: "Before the discount", why: "the threshold reads the list price" });
const ERROR = Object.freeze({ label: "An error", why: "an unknown code is a typo the customer fixes" });
const IGNORED = Object.freeze({ label: "Ignored", why: "the order goes through without a discount" });
const option = (key, { label, why }) => `${key}=${label}: ${why}`;
const OPTIONS = Object.freeze([option(1, AFTER), option(1, BEFORE), option(2, ERROR), option(2, IGNORED)]);
const OPTIONED = Object.freeze([
  { question: QUESTIONS[0], options: [AFTER, BEFORE] },
  { question: QUESTIONS[1], options: [ERROR, IGNORED] },
]);
const ASKED = Object.freeze({ ...FEATURE, kind: "bug", openFacts: [...QUESTIONS] });

// An open-facts gate as the turn fence leaves it: opened at turn 3.
const preferences = options => [...new Set(options?.map(o => o.split("=")[0] + "=preference"))];
function askedFacts(options) {
  const state = structuredClone(recordIntent(null, { ...ASKED, options, compare: preferences(options) }).state);
  state.gates[0].opened_turn = 3;
  return state;
}

const DELEGATED = Object.freeze({ id: "open-facts", action: "resolve", source: "delegated", run: "run-7", registered: true, turn: 4, recordedAt: "2026-11-25T10:00:00.000Z" });

test("[E1.209] a native choice has no privileged source and passes through the turn fence", () => {
  const { fenceGates } = require("./turn-fence.js");
  const decision = recordGate(opened(), {
    id: "user-decision", action: "open", reason: QUESTIONS[0],
    compare: ["preference"], options: [AFTER, BEFORE].map(({ label, why }) => `${label}: ${why}`),
  }).state;
  for (const state of [askedFacts([...OPTIONS]), decision]) {
    fenceGates(null, state, 3);
    const { id, options } = state.gates[0];
    const answer = options.map(({ question, options: [choice] }) => `${question} → ${choice.label}: ${choice.why}`).join("\n");
    const resolve = (source) => recordGate(state, { id, action: "resolve", answer, source }).state;
    assertCode(() => resolve("user-dialog"), "dialog-refused");
    assertCode(() => resolve("delegated"), "delegation-refused");
    assertCode(() => resolve("codex"), "invalid-source");
    for (const [source, turn, expected] of [
      ["user", 4, "user"], ["user", 3, "user-unverified"],
      ["user", null, "user-unverified"], ["user-unverified", 4, "user-unverified"],
    ]) {
      const after = resolve(source);
      fenceGates(state, after, turn);
      assertValid(after);
      const [gate] = after.gates;
      assert.strictEqual(gate.answer, answer);
      assert.strictEqual(gate.source, expected);
      assert.strictEqual(gate.declared_source, expected === source ? undefined : source);
    }
  }
});

test("[E1.158] record intent gives each open fact its options, the recommended one first, and the same intent gives them again while open-facts waits", () => {
  const { state, changed } = recordIntent(null, { ...ASKED, compare: preferences(OPTIONS), options: [...OPTIONS] });
  assert.strictEqual(changed, true);
  assertValid(state);
  assert.deepStrictEqual(state.gates, [{ id: "open-facts", status: "open", options: OPTIONED, comparisons: ["preference", "preference"] }]);
  assert.strictEqual(recordIntent(state, { ...ASKED, compare: preferences(OPTIONS), options: [...OPTIONS] }).changed, false, "the same options change nothing");
  assert.strictEqual(recordIntent(state, ASKED).changed, false, "the intent without options keeps them");
  // The options given again replace those of the questions they name.
  const swapped = recordIntent(state, { ...ASKED, compare: ["2=preference"], options: [option(2, IGNORED), option(2, ERROR)] });
  assert.strictEqual(swapped.changed, true);
  assert.deepStrictEqual(swapped.state.gates[0].options, [OPTIONED[0], { question: QUESTIONS[1], options: [IGNORED, ERROR] }]);
  // An intent that asked without options gets them the same way.
  const later = recordIntent(recordIntent(null, ASKED).state, { ...ASKED, compare: preferences(OPTIONS), options: [...OPTIONS] }).state;
  assert.deepStrictEqual(later.gates[0].options, OPTIONED);
  // Once answered, they stay as they were; the replay changes nothing.
  const answered = recordGate(state, { id: "open-facts", action: "resolve", answer: `${QUESTIONS[0]} → ${AFTER.label}: ${AFTER.why}\n${QUESTIONS[1]} → Sólo en el carrito.`, source: "user" }).state;
  assertValid(answered);
  assert.strictEqual(recordIntent(answered, { ...ASKED, compare: preferences(OPTIONS), options: [...OPTIONS] }).changed, false);
  assertCode(() => recordIntent(answered, { ...ASKED, compare: ["1=preference"], options: [option(1, BEFORE), option(1, AFTER)] }), "gate-not-open");

  // A feature names the question of each option by its category.
  const { citedCoverage } = require("./idd-facts.js");
  const coverage = citedCoverage().map((entry) => (entry.category === "errors" ? { category: "errors", question: QUESTIONS[1] } : entry));
  const feature = recordIntent(null, { ...FEATURE, coverage, compare: ["errors=preference"], options: [option("errors", ERROR), option("errors", IGNORED)] }).state;
  assertValid(feature);
  assert.deepStrictEqual(feature.gates[0].options, [OPTIONED[1]]);
  assertCode(() => recordIntent(null, { ...FEATURE, coverage, compare: ["errors=preference"], options: [option("inputs", ERROR), option("inputs", IGNORED)] }), "options-invalid");
  assertCode(() => recordIntent(null, { ...FEATURE, coverage, compare: ["errors=preference"], options: [option(1, ERROR), option(1, IGNORED)] }), "options-invalid");

  const invalid = [
    [option(1, AFTER)],
    [option(1, AFTER), option(1, BEFORE), option(1, ERROR), option(1, IGNORED), option(1, { label: "Never", why: "no threshold" })],
    [option(1, AFTER), option(1, { label: "after THE discount", why: "the same label" })],
    [option(1, AFTER), "1=Before the discount"],
    [option(1, AFTER), "1=Before the discount: "],
    [option(1, AFTER), "1=: the list price"],
    [option(1, AFTER), "1=Before:\nthe list price"],
    [option(1, AFTER), option(3, BEFORE)],
    [option(1, AFTER), `${BEFORE.label}: ${BEFORE.why}`],
  ];
  for (const options of invalid) assertCode(() => recordIntent(null, { ...ASKED, options, compare: preferences(options) }), "options-invalid");
  assertCode(() => recordIntent(null, { ...BUG_INTENT, options: [option(1, AFTER), option(1, BEFORE)] }), "options-invalid");
  // A label may hold a colon: the option splits at the first one a space follows.
  const timed = recordIntent(null, { ...ASKED, compare: ["1=preference"], openFacts: [QUESTIONS[0]], options: ["1=At 10:30: the shop opens then", "1=At noon: lunch"] }).state;
  assert.deepStrictEqual(timed.gates[0].options[0].options[0], { label: "At 10:30", why: "the shop opens then" });
});

test("[E1.158] user-decision takes the options of its question on open, and the same question given again replaces them", () => {
  const question = "Widen Copilot's permissions with --add-dir?";
  const ask = (options) => ({ id: "user-decision", action: "open", reason: question, options, compare: options && ["permission"] });
  const yes = { label: "Sí, solo el repositorio", why: "el agente lee lo que necesita y nada más" };
  const no = { label: "No", why: "Copilot pide permiso para cada carpeta" };
  const { state, changed } = recordGate(opened(), ask([`${yes.label}: ${yes.why}`, `${no.label}: ${no.why}`]));
  assert.strictEqual(changed, true);
  assertValid(state);
  assert.deepStrictEqual(state.gates, [{ id: "user-decision", status: "open", reason: question, options: [{ question, options: [yes, no] }], comparisons: ["permission"] }]);
  assert.strictEqual(recordGate(state, ask(undefined)).changed, false);
  assert.strictEqual(recordGate(state, ask([`${yes.label}: ${yes.why}`, `${no.label}: ${no.why}`])).changed, false);
  const swapped = recordGate(state, ask([`${no.label}: ${no.why}`, `${yes.label}: ${yes.why}`]));
  assert.strictEqual(swapped.changed, true);
  assert.deepStrictEqual(swapped.state.gates[0].options, [{ question, options: [no, yes] }]);
  assertCode(() => recordGate(opened(), ask([`${yes.label}: ${yes.why}`])), "options-invalid");

  // Only the open of user-decision takes them.
  const two = [`${yes.label}: ${yes.why}`, `${no.label}: ${no.why}`];
  assertCode(() => recordGate(opened(), { id: "irreversible-operation", action: "open", reason: "drops fax_number", options: two }), "options-invalid");
  assertCode(() => recordGate(state, { id: "user-decision", action: "resolve", answer: "No", source: "user", options: two }), "options-invalid");
  assertCode(() => recordGate(askedFacts(), { id: "open-facts", action: "resolve", answer: "x", source: "user", options: two }), "options-invalid");
  // An option that says no answers it.
  const resolved = recordGate(state, { id: "user-decision", action: "resolve", answer: "no", source: "user" }).state;
  assertValid(resolved);
});

test("[E1.158] a question with options takes one of them or the user's words, never a bare yes or no none of them says", () => {
  const state = askedFacts([...OPTIONS]);
  const answer = (text, source = "user") => recordGate(state, { id: "open-facts", action: "resolve", answer: text, source });
  for (const text of ["Sí", "yes.", " OK! ", "vale", "No", "«Si»", "y"]) assertCode(() => answer(text), "bare-yes-no");
  // Other words that only say yes or no, and phrases made of them alone once
  // the punctuation is gone.
  for (const text of ["Claro.", "¡Dale!", "venga", "Adelante", "perfecto", "Correcto", "okey", "Sure", "yep", "Yeah!", "nope", "De acuerdo.", "Sí, claro", "vale, adelante", "ok... ¡perfecto!"]) {
    assertCode(() => answer(text), "bare-yes-no");
  }
  assertCode(() => answer(`${QUESTIONS[0]} → ok\n${QUESTIONS[1]} → ${ERROR.label}: ${ERROR.why}`), "bare-yes-no");
  assertCode(() => answer(`${QUESTIONS[0]} → ${AFTER.label}: ${AFTER.why}\n${QUESTIONS[1]} → Sí.`, "user-unverified"), "bare-yes-no");
  // The refusal names each question so answered, and no other, so the agent
  // asks again only those.
  const refused = (text) => {
    try {
      answer(text);
    } catch (error) {
      return error.message;
    }
    return assert.fail("answered");
  };
  assert.strictEqual(
    refused(`${QUESTIONS[0]} → ${AFTER.label}: ${AFTER.why}\n${QUESTIONS[1]} → Sí.`),
    `gate open-facts asks questions with options, and a bare "si" to ${JSON.stringify(QUESTIONS[1])} names none of its options`,
  );
  assert.strictEqual(
    refused(`${QUESTIONS[0]} → ok\n${QUESTIONS[1]} → no`),
    `gate open-facts asks questions with options, and a bare "ok" to ${JSON.stringify(QUESTIONS[0])} and a bare "no" to ${JSON.stringify(QUESTIONS[1])} name none of their options`,
  );
  assert.strictEqual(
    refused(`${QUESTIONS[0]} → Sí, claro.\n${QUESTIONS[1]} → ${ERROR.label}: ${ERROR.why}`),
    `gate open-facts asks questions with options, and a bare "si claro" to ${JSON.stringify(QUESTIONS[0])} names none of its options`,
  );
  // An answer with any other word says more than yes or no.
  for (const text of [`${QUESTIONS[0]} → ${AFTER.label}: ${AFTER.why}\n${QUESTIONS[1]} → ${ERROR.label}: ${ERROR.why}`, "Sí, como recomiendas.", "Depende del cliente.", "Claro que sí, la recomendada", "Vale, la primera"]) {
    assertValid(answer(text).state);
  }
  // An option whose label is such a phrase answers its question.
  const agreed = recordGate(opened(), { id: "user-decision", action: "open", reason: "¿Lo publico hoy?", compare: ["permission"], options: ["De acuerdo: está listo", "Mañana: tras la revisión"] }).state;
  assertValid(recordGate(agreed, { id: "user-decision", action: "resolve", answer: "de acuerdo", source: "user" }).state);
  // A question without options takes a bare yes as before.
  assertValid(recordGate(askedFacts(), { id: "open-facts", action: "resolve", answer: "Sí", source: "user" }).state);
});

test("[REQ-idd-030] an automatic run answers open-facts with the recommended option of each question, after a turn end, once", () => {
  const { state, changed } = recordGate(askedFacts([...OPTIONS]), DELEGATED);
  assert.strictEqual(changed, true);
  assert.deepStrictEqual(state.gates, [
    {
      id: "open-facts",
      status: "resolved",
      options: OPTIONED, comparisons: ["preference", "preference"],
      opened_turn: 3,
      recommendations: [
        { question: QUESTIONS[0], answer: `${AFTER.label}: ${AFTER.why}` },
        { question: QUESTIONS[1], answer: `${ERROR.label}: ${ERROR.why}` },
      ],
      answer: `${QUESTIONS[0]} → ${AFTER.label}: ${AFTER.why}\n${QUESTIONS[1]} → ${ERROR.label}: ${ERROR.why}`,
      source: "delegated",
      run: "run-7",
      resolved_at: DELEGATED.recordedAt,
    },
  ]);
  // The turn fence stamps the turn of the answer.
  assertValid({ ...state, gates: [{ ...state.gates[0], resolved_turn: 4 }] });
  assert.strictEqual(recordGate(state, { ...DELEGATED, turn: 5 }).changed, false, "a replay by the same run changes nothing");
  assertCode(() => recordGate(state, { ...DELEGATED, run: "run-8" }), "gate-conflict");
  assertCode(() => recordGate(state, { id: "open-facts", action: "resolve", answer: "No.", source: "user" }), "gate-conflict");
});

test("[REQ-idd-030] a delegated answer is refused with its cause outside a run, on a gate only the user answers, without the options of every question or before a turn end", () => {
  const optioned = askedFacts([...OPTIONS]);
  const refusedWith = (fn, cause) =>
    assert.throws(fn, (error) => error instanceof IddRecordError && error.code === "delegation-refused" && cause.test(error.message), String(cause));
  refusedWith(() => recordGate(optioned, { ...DELEGATED, answer: "Mine." }), /pass no --answer/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, run: undefined }), /only inside an automatic run: OSPEC_AUTO_RUN is not set/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, run: "" }), /OSPEC_AUTO_RUN is not set/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, run: "Run_7" }), /kebab-case id of at most 64 characters/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, run: "r".repeat(65) }), /kebab-case id of at most 64 characters/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, registered: false }), /run run-7 is not registered as running in \.ospec\/auto/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, registered: undefined }), /not registered as running/);
  for (const id of GATES.filter((gate) => gate !== "open-facts" && gate !== "ambiguous-intent")) {
    refusedWith(() => recordGate(optioned, { ...DELEGATED, id }), new RegExp(`gate ${id} takes only the user's answer`));
  }
  refusedWith(
    () => recordIntent(recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state, { change: "improve-login", kind: "bug", summary: "s", acceptance: "a", answer: "x", source: "delegated", ...NO_OPEN_FACTS }),
    /ambiguous-intent takes only the user's answer/,
  );
  refusedWith(() => recordRetract(opened(), { id: "persistent-data", reason: "no data", answer: "No data.", source: "delegated" }), /the retraction of persistent-data takes only the user's answer/);

  refusedWith(() => recordGate(askedFacts([option(1, AFTER), option(1, BEFORE)]), DELEGATED), /question 2 of open-facts has no options/);
  refusedWith(() => recordGate(askedFacts(), DELEGATED), /questions 1, 2 of open-facts have no options/);

  refusedWith(() => recordGate(optioned, { ...DELEGATED, turn: null }), /no turn count in \.ospec\/turns/);
  refusedWith(() => recordGate(optioned, { ...DELEGATED, turn: 3 }), /no turn ended since gate open-facts opened/);
  const unfenced = structuredClone(optioned);
  delete unfenced.gates[0].opened_turn;
  refusedWith(() => recordGate(unfenced, DELEGATED), /keeps no turn of its opening/);
});

// ---------------------------------------------------------------------------
// record base (REQ-idd-014)
// ---------------------------------------------------------------------------

const MOVE = Object.freeze({ to: "b".repeat(40), reason: "add-paginate merged behind the opening", commits: 2, paths: ["src/paginate.js"], archived: ["2026-01-02-add-paginate"] });

function withBase() {
  return { ...opened(), base: "a".repeat(40) };
}

test("record base asks at base-moved and moves nothing until the user answers", () => {
  const asked = recordBase(withBase(), MOVE);
  assertValid(asked.state);
  assert.strictEqual(asked.state.base, "a".repeat(40));
  assert.deepStrictEqual(asked.state.gates, [{ id: "base-moved", status: "open", reason: MOVE.reason, from: "a".repeat(40), to: MOVE.to, commits: 2, paths: MOVE.paths, archived: MOVE.archived }]);
  assert.strictEqual(recordBase(asked.state, MOVE).changed, false);
  assert.strictEqual(recordBase(asked.state, { ...MOVE, to: "a".repeat(40) }).changed, false, "the base it has moves nothing");

  // Another target replaces the question, with no turn of its own yet.
  const fenced = structuredClone(asked.state);
  fenced.gates[0].opened_turn = 3;
  assert.strictEqual(recordBase(fenced, MOVE).changed, false);
  const retargeted = recordBase(fenced, { ...MOVE, to: "c".repeat(40), commits: 3 }).state;
  assert.deepStrictEqual(retargeted.gates.map((gate) => [gate.to, gate.commits, "opened_turn" in gate]), [["c".repeat(40), 3, false]]);

  const cancelled = recordBase(asked.state, { cancel: true }).state;
  assert.deepStrictEqual(cancelled.gates, []);
  assertCode(() => recordBase(cancelled, { cancel: true }), "gate-not-open");
});

test("the answer to base-moved moves the base, keeps the move and returns checks-pass to pending", () => {
  const tree = `sha256:${"a".repeat(64)}`;
  const ran = structuredClone(recordBase(withBase(), MOVE).state);
  ran.runs = [{ id: "run-1", purpose: "checks", name: "test", command: "npm test", exit_code: 0, output_sha256: `sha256:${"0".repeat(64)}`, tree, recorded_at: "2026-01-02T00:00:00Z" }];
  const checked = recordEvidence(ran, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "2026-01-02T00:00:00Z", detail: { tree, runs: ["run-1"] } }).state;
  assert.strictEqual(checked.obligations.find((entry) => entry.id === "checks-pass").status, "satisfied");
  const answer = { id: "base-moved", action: "resolve", answer: "Yes, they are add-paginate's.", source: "user", recordedAt: "2026-01-03T00:00:00.000Z" };
  const { state } = recordGate(checked, answer);
  assertValid(state);
  assert.strictEqual(state.base, MOVE.to);
  assert.deepStrictEqual(state.base_moves, [{ from: "a".repeat(40), to: MOVE.to, reason: MOVE.reason, moved_at: "2026-01-03T00:00:00.000Z" }]);
  assert.deepStrictEqual(state.obligations.find((entry) => entry.id === "checks-pass"), { id: "checks-pass", signal: "always", status: "pending", evidence: [] });
  assert.strictEqual(recordGate(state, answer).changed, false, "the same answer moves nothing again");

  // A second move starts from the base the first one left.
  const second = recordBase(state, { ...MOVE, to: "c".repeat(40), commits: 1 }).state;
  assert.strictEqual(second.gates.at(-1).from, MOVE.to);
  const moved = recordGate(second, { ...answer, answer: "Yes, again." }).state;
  assertValid(moved);
  assert.deepStrictEqual(moved.base_moves.map((move) => move.to), [MOVE.to, "c".repeat(40)]);
});

test("record base refuses a change without a base, a closed one, a move without its reason and a gate opened by hand", () => {
  assertCode(() => recordBase({ ...opened(), base: null }, MOVE), "base-missing");
  assertCode(() => recordBase(opened(), MOVE), "base-missing");
  assertCode(() => recordBase({ ...withBase(), status: "closed" }, MOVE), "change-closed");
  assertCode(() => recordBase(withBase(), { ...MOVE, reason: " " }), "reason-required");
  assertCode(() => recordGate(withBase(), { id: "base-moved", action: "open", reason: "r" }), "gate-managed-by-base");
});

// ---------------------------------------------------------------------------
// record withdraw (REQ-idd-006)
// ---------------------------------------------------------------------------

test("a withdrawal is refused while a signal still derives the obligation", () => {
  const state = recordSignal(opened(), { id: "bug-fix", reason: "intent kind bug", source: "declaration" }).state;
  assertCode(() => recordWithdraw(state, { obligation: "repro-test", reason: "not a bug" }), "withdraw-refused");
  assert.strictEqual(state.obligations[1].status, "pending");
});

test("a withdrawal needs a reason, is recorded once and never undoes satisfied evidence", () => {
  const state = opened();
  state.obligations.push({ id: "repro-test", signal: "bug-fix", status: "pending", evidence: [] });
  assertCode(() => recordWithdraw(state, { obligation: "repro-test" }), "reason-required");
  assertCode(() => recordWithdraw(state, { obligation: "trust-review", reason: "r" }), "unknown-obligation");

  const withdrawn = recordWithdraw(state, { obligation: "repro-test", reason: "not a bug after all" });
  assertValid(withdrawn.state);
  assert.deepStrictEqual(withdrawn.state.obligations[1], {
    id: "repro-test",
    signal: "bug-fix",
    status: "withdrawn",
    evidence: [],
    withdrawn_reason: "not a bug after all",
  });
  assert.strictEqual(recordWithdraw(withdrawn.state, { obligation: "repro-test", reason: "not a bug after all" }).changed, false);

  const satisfied = recordEvidence(opened(), {
    id: "ev-1",
    kind: "check-run",
    obligation: "checks-pass",
    recordedAt: "2026-10-05T08:00:00Z",
  }).state;
  satisfied.signals = [];
  assertCode(() => recordWithdraw(satisfied, { obligation: "checks-pass", reason: "r" }), "obligation-satisfied");
});

test("reopenDerived reopens each obligation an active signal derives that a hand edit withdrew or removed (B2)", () => {
  const state = recordSignal(opened(), { id: "bug-fix", reason: "intent kind bug", source: "declaration" }).state;
  assert.strictEqual(reopenDerived(state).changed, false);

  const edited = structuredClone(state);
  edited.obligations = [{ id: "repro-test", signal: "bug-fix", status: "withdrawn", evidence: [], withdrawn_reason: "edited by hand" }];
  const reopened = reopenDerived(edited);
  assert.strictEqual(reopened.changed, true);
  assertValid(reopened.state);
  assert.deepStrictEqual(reopened.state.obligations, [
    { id: "repro-test", signal: "bug-fix", status: "pending", evidence: [] },
    { id: "checks-pass", signal: "always", status: "pending", evidence: [] },
  ]);
  assertCode(() => reopenDerived({ ...edited, status: "closed" }), "change-closed");
});

// ---------------------------------------------------------------------------
// recordEvidence — library only until E1.4 (REQ-idd-007)
// ---------------------------------------------------------------------------

test("evidence of the catalog kind satisfies its obligation once", () => {
  const tree = `sha256:${"a".repeat(64)}`;
  const entry = {
    id: "ev-1",
    kind: "check-run",
    obligation: "checks-pass",
    recordedAt: "2026-10-05T08:00:00Z",
    detail: { tree, runs: ["run-1"] },
  };
  const withRun = opened();
  withRun.runs = [
    {
      id: "run-1",
      purpose: "checks",
      name: "test",
      command: "npm test",
      exit_code: 0,
      output_sha256: `sha256:${"0".repeat(64)}`,
      tree,
      recorded_at: "2026-10-05T08:00:00Z",
    },
  ];
  const { state, changed } = recordEvidence(withRun, entry);
  assert.strictEqual(changed, true);
  assertValid(state);
  assert.deepStrictEqual(state.evidence, [
    {
      id: "ev-1",
      kind: "check-run",
      obligation: "checks-pass",
      recorded_at: "2026-10-05T08:00:00Z",
      detail: { tree, runs: ["run-1"] },
    },
  ]);
  assert.deepStrictEqual(state.obligations[0], { id: "checks-pass", signal: "always", status: "satisfied", evidence: ["ev-1"] });

  assert.strictEqual(recordEvidence(state, entry).changed, false);
  assertCode(() => recordEvidence(state, { ...entry, detail: { exit_code: 1 } }), "evidence-conflict");
});

test("evidence of the wrong kind or for an absent obligation is refused", () => {
  const state = opened();
  assertCode(
    () => recordEvidence(state, { id: "ev-1", kind: "repro-run-pair", obligation: "checks-pass", recordedAt: "t" }),
    "evidence-kind-mismatch",
  );
  assertCode(
    () => recordEvidence(state, { id: "ev-1", kind: "repro-run-pair", obligation: "repro-test", recordedAt: "t" }),
    "unknown-obligation",
  );
});

// ---------------------------------------------------------------------------
// Closed changes are immutable
// ---------------------------------------------------------------------------

test("every record is refused on a closed change", () => {
  const state = { ...opened(), status: "closed" };
  assertCode(() => recordIntent(state, BUG_INTENT), "change-closed");
  assertCode(() => recordSignal(state, { id: "bug-fix", reason: "r", source: "diff" }), "change-closed");
  assertCode(() => recordGate(state, { id: "irreversible-operation", action: "open" }), "change-closed");
  assertCode(() => recordWithdraw(state, { obligation: "checks-pass", reason: "r" }), "change-closed");
  assertCode(
    () => recordEvidence(state, { id: "ev-1", kind: "check-run", obligation: "checks-pass", recordedAt: "t" }),
    "change-closed",
  );
});

test("opening a change records its base commit, which must be a commit id or null", () => {
  const input = BUG_INTENT;
  assert.strictEqual(recordIntent(null, { ...input, base: "3b0378e3" }).state.base, "3b0378e3");
  assert.strictEqual(recordIntent(null, { ...input, base: null }).state.base, null);
  assert.ok(!("base" in recordIntent(null, input).state));
  assertCode(() => recordIntent(null, { ...input, base: "" }), "invalid-base");

  const { state } = recordIntent(null, { ...input, base: "3b0378e3" });
  assert.strictEqual(recordIntent(state, { ...input, base: "ffffffff" }).changed, false, "the base never moves");
});

// ---------------------------------------------------------------------------
// E1.11: record plan and record retract
// ---------------------------------------------------------------------------

test("the declared plan is recorded once, widened by later declarations and kept valid", () => {
  const { recordPlan } = require("./idd-record.js");
  const first = recordPlan(opened(), { paths: ["src\\b.js", "src/a.js", "src/a.js"], workUnits: 1 });
  assert.strictEqual(first.changed, true);
  assertValid(first.state);
  assert.deepStrictEqual(first.state.plan, { paths: ["src/a.js", "src/b.js"], work_units: 1, decision: false, operations: [] });
  assert.strictEqual(recordPlan(first.state, { paths: ["src/a.js"] }).changed, false);

  const widened = recordPlan(first.state, { paths: ["src/c.js"], workUnits: 3, nonObviousDecision: true, operations: ["drop-table"] });
  assert.deepStrictEqual(widened.state.plan, {
    paths: ["src/a.js", "src/b.js", "src/c.js"],
    work_units: 3,
    decision: true,
    operations: ["drop-table"],
  });
  assert.strictEqual(recordPlan(widened.state, { paths: [], workUnits: 1 }).changed, false);
  assertCode(() => recordPlan({ ...opened(), status: "closed" }, { paths: [] }), "change-closed");

  const invalid = validateState({ ...opened(), plan: { paths: "src/a.js", work_units: 0, decision: "no", operations: [] } });
  assert.strictEqual(invalid.ok, false);
  assert.ok(invalid.errors.some((error) => /plan/.test(error)));
});

test("a declared signal the diff does not confirm is retracted with its reason", () => {
  const { recordRetract } = require("./idd-record.js");
  const state = recordSignal(opened(), { id: "public-contract", reason: "public contract: touches src/api/a.js", source: "declaration" }).state;
  const { state: retracted, changed } = recordRetract(state, { id: "public-contract", reason: "no API change", confirmedBy: null });
  assert.strictEqual(changed, true);
  assertValid(retracted);
  assert.ok(!retracted.signals.some((signal) => signal.id === "public-contract"));
  assert.deepStrictEqual(retracted.obligations.find((o) => o.id === "contract-spec-and-test"), {
    id: "contract-spec-and-test",
    signal: "public-contract",
    status: "withdrawn",
    evidence: [],
    withdrawn_reason: "no API change",
  });
  assert.deepStrictEqual(retracted.retracted, [
    { id: "public-contract", reason: "public contract: touches src/api/a.js", source: "declaration", retract_reason: "no API change" },
  ]);
  assert.deepStrictEqual(state.signals.map((s) => s.id), ["always", "public-contract"], "the input is not mutated");
  assert.strictEqual(recordRetract(retracted, { id: "public-contract", reason: "no API change" }).changed, false);
  assertCode(() => recordRetract(retracted, { id: "public-contract", reason: "other" }), "retract-conflict");

  // Declared again, it comes back pending and can be retracted again.
  const again = recordSignal(retracted, { id: "public-contract", reason: "declared again", source: "declaration" }).state;
  assert.strictEqual(again.obligations.find((o) => o.id === "contract-spec-and-test").status, "pending");
  const twice = recordRetract(again, { id: "public-contract", reason: "still no API change" }).state;
  assert.strictEqual(twice.retracted.length, 2);
  assertValid(twice);
});

test("retract is refused for confirmed, satisfied, unknown and non-path signals", () => {
  const { recordRetract } = require("./idd-record.js");
  let state = recordSignal(opened(), { id: "persistent-data", reason: "plan", source: "declaration" }).state;
  assertCode(() => recordRetract(state, { id: "persistent-data", reason: "r", confirmedBy: "persistent data: touches db/m.sql" }), "signal-confirmed-by-diff");
  assertCode(() => recordRetract(state, { id: "persistent-data", reason: " " }), "reason-required");
  assertCode(() => recordRetract(state, { id: "bug-fix", reason: "r" }), "signal-not-retractable");
  assertCode(() => recordRetract(state, { id: "always", reason: "r" }), "signal-not-retractable");
  assertCode(() => recordRetract(state, { id: "nope", reason: "r" }), "unknown-signal");
  assertCode(() => recordRetract(state, { id: "security-boundary", reason: "r" }), "signal-not-recorded");

  // #418: a signal from the diff is refused while the diff derives it, and
  // retracted once it no longer does.
  const fromDiff = recordSignal(opened(), { id: "security-boundary", reason: "diff", source: "diff" }).state;
  assertCode(() => recordRetract(fromDiff, { id: "security-boundary", reason: "r", confirmedBy: "diff" }), "signal-confirmed-by-diff");
  const undone = recordRetract(fromDiff, { id: "security-boundary", reason: "r" }).state;
  assertValid(undone);
  assert.deepStrictEqual(undone.retracted, [{ id: "security-boundary", reason: "diff", source: "diff", retract_reason: "r" }]);
  assert.strictEqual(undone.obligations.find((o) => o.id === "trust-review").status, "withdrawn");

  state = recordSignal(opened(), { id: "multi-unit-or-decision", reason: "two units", source: "declaration" }).state;
  const satisfied = structuredClone(state);
  const doc = satisfied.obligations.find((o) => o.id === "living-doc");
  doc.status = "satisfied";
  doc.evidence = ["ev-1"];
  satisfied.evidence.push({ id: "ev-1", kind: "living-doc-current", obligation: "living-doc", recorded_at: "t" });
  assertCode(() => recordRetract(satisfied, { id: "multi-unit-or-decision", reason: "r" }), "obligation-satisfied");
  assertCode(() => recordRetract({ ...state, status: "closed" }, { id: "multi-unit-or-decision", reason: "r" }), "change-closed");
});

// #416: the user's answer retracts persistent-data that only the content of the diff derives.
test("the user's answer retracts content-only persistent data, and the state keeps who answered", () => {
  const { recordRetract } = require("./idd-record.js");
  const reason = "persistent data: scripts/postbuild.mjs uses writeFile";
  const state = recordSignal(opened(), { id: "persistent-data", reason, source: "diff" }).state;
  const hits = [`${reason.replace("persistent data: ", "")}: await writeFile(path, header);`];
  const answer = { id: "persistent-data", reason: "build output", confirmedBy: reason, hits, answer: "Only dist/ is written.", source: "user" };
  assertCode(() => recordRetract(state, { ...answer, answerable: false }), "retract-answer-refused");
  assertCode(() => recordRetract(state, { ...answer, answerable: true, hits: [] }), "retract-answer-refused");
  assertCode(() => recordRetract(state, { ...answer, answerable: true, source: undefined }), "gate-answer-required");
  assertCode(() => recordRetract(state, { ...answer, answerable: true, source: "agent" }), "invalid-source");
  assertCode(() => recordRetract(state, { id: "persistent-data", reason: "build output", confirmedBy: reason, answerable: true }), "signal-confirmed-by-diff");

  const { state: retracted } = recordRetract(state, { ...answer, answerable: true });
  assertValid(retracted);
  assert.deepStrictEqual(retracted.retracted, [
    { id: "persistent-data", reason, source: "diff", retract_reason: "build output", confirmed_by: reason, hits, answer: "Only dist/ is written.", answer_source: "user" },
  ]);
  assert.strictEqual(retracted.obligations.find((o) => o.id === "migration-compat-and-test").status, "withdrawn");
  assert.strictEqual(recordRetract(retracted, { ...answer, answerable: true }).changed, false);
  assertCode(() => recordRetract(retracted, { ...answer, answerable: true, answer: "Other words." }), "retract-conflict");
  // The turn fence keeps the declared source of an answer it recorded user-unverified.
  const fenced = structuredClone(retracted);
  Object.assign(fenced.retracted[0], { answer_source: "user-unverified", declared_source: "user", unverified_reason: "no turn ended", recorded_turn: 3, resolved_turn: 3 });
  assert.strictEqual(recordRetract(fenced, { ...answer, answerable: true }).changed, false);
  assertCode(() => recordRetract(fenced, { ...answer, answerable: true, source: "user-unverified" }), "retract-conflict");

  for (const broken of [
    { answer: "" },
    { answer_source: "agent" },
    { confirmed_by: undefined },
    { hits: [] },
    { hits: [""] },
    { id: "multi-unit-or-decision" },
  ]) {
    const entry = { ...retracted.retracted[0], ...broken };
    assert.strictEqual(validateState({ ...retracted, retracted: [entry] }).ok, false, JSON.stringify(broken));
  }
});

// E1.58: the user's answer retracts a public contract that only the content of
// documentation derives; a contract document, or any other signal, refuses it.
test("the user's answer retracts a content-only public contract, but not one in a contract document", () => {
  const { recordRetract } = require("./idd-record.js");
  const reason = "public contract: SECURITY.md adds API";
  const state = recordSignal(opened(), { id: "public-contract", reason, source: "diff" }).state;
  const hits = ["SECURITY.md adds API: Report it through `POST /api/contact/`."];
  const answer = { id: "public-contract", reason: "it cites the existing form", confirmedBy: reason, hits, answer: "It is the existing form.", source: "user" };
  assert.throws(
    () => recordRetract(state, { id: "public-contract", reason: "cited", confirmedBy: reason, answerable: true, hits }),
    (error) => error.code === "signal-confirmed-by-diff" && /confirms the diff changes no contract: .*, add --answer/.test(error.how),
  );
  const document = "docs/api/contact.md is a contract document, so the contract itself changes";
  assert.throws(
    () => recordRetract(state, { ...answer, answerable: false, hits: [], refusedBecause: document }),
    (error) => error.code === "retract-answer-refused" && error.message.endsWith(document) && /persistent-data, public-contract or security-boundary/.test(error.message),
  );

  const { state: retracted } = recordRetract(state, { ...answer, answerable: true });
  assertValid(retracted);
  assert.deepStrictEqual(retracted.retracted, [
    { id: "public-contract", reason, source: "diff", retract_reason: "it cites the existing form", confirmed_by: reason, hits, answer: "It is the existing form.", answer_source: "user" },
  ]);
  assert.strictEqual(retracted.obligations.find((o) => o.id === "contract-spec-and-test").status, "withdrawn");

  const units = recordSignal(opened(), { id: "multi-unit-or-decision", reason: "declared 2 work units", source: "declaration" }).state;
  assertCode(() => recordRetract(units, { ...answer, id: "multi-unit-or-decision", answerable: true }), "retract-answer-refused");
});

// E1.50: the user's answer retracts a security boundary that only a sink in the
// added lines derives; one a security path derives refuses it.
test("the user's answer retracts a content-only security boundary, but not one a path derives", () => {
  const { recordRetract } = require("./idd-record.js");
  const reason = "security boundary: src/report.js adds code evaluation (CWE-94)";
  const state = recordSignal(opened(), { id: "security-boundary", reason, source: "diff" }).state;
  const hits = ["src/report.js adds code evaluation (CWE-94): const total = eval(FORMULA);"];
  const answer = { id: "security-boundary", reason: "a constant formula", confirmedBy: reason, hits, answer: "FORMULA is a constant.", source: "user" };
  assert.throws(
    () => recordRetract(state, { id: "security-boundary", reason: "constant", confirmedBy: reason, answerable: true, hits }),
    (error) => error.code === "signal-confirmed-by-diff" && /confirms no added sink takes untrusted input, add --answer/.test(error.how),
  );
  assertCode(() => recordRetract(state, { ...answer, answerable: false, hits: [] }), "retract-answer-refused");

  const { state: retracted } = recordRetract(state, { ...answer, answerable: true });
  assertValid(retracted);
  assert.deepStrictEqual(retracted.retracted, [
    { id: "security-boundary", reason, source: "diff", retract_reason: "a constant formula", confirmed_by: reason, hits, answer: "FORMULA is a constant.", answer_source: "user" },
  ]);
  assert.strictEqual(retracted.obligations.find((o) => o.id === "trust-review").status, "withdrawn");
});

// ---------------------------------------------------------------------------
// record impact: declared architecture references (E3.1, REQ-idd-020)
// ---------------------------------------------------------------------------

const ADR_0002 = Object.freeze({ kind: "adr", id: "0002" });
const RECORD = "docs/architecture/decisions/0012-modulos-por-eventos.md";

function withReferences(refs = [ADR_0002]) {
  const state = recordSignal(opened(), { id: "adr-or-quality-attribute", reason: "declared ADR 0002", source: "declaration" }).state;
  return recordReferences(state, refs).state;
}

test("declared references are recorded once, without an impact", () => {
  const state = withReferences([ADR_0002, { kind: "scenario", id: "deterministic-resume" }]);
  assertValid(state);
  assert.deepStrictEqual(state.impacts, [
    { kind: "adr", id: "0002", impact: null },
    { kind: "scenario", id: "deterministic-resume", impact: null },
  ]);
  const again = recordReferences(state, [ADR_0002]);
  assert.strictEqual(again.changed, false);
  assert.strictEqual(again.state, state);
});

test("a new reference reopens a satisfied impact declaration", () => {
  let state = withReferences();
  state = recordImpact(state, { ...ADR_0002, impact: "conforms", reason: "keeps direct calls" }).state;
  state = recordEvidence(state, { id: "ev-1", kind: "adr-impact-declaration", obligation: "adr-impact-declaration", recordedAt: "t", detail: { refs: ["adr:0002 conforms"], records: [] } }).state;
  const reopened = recordReferences(state, [{ kind: "adr", id: "0004" }]).state;
  const obligation = reopened.obligations.find((entry) => entry.id === "adr-impact-declaration");
  assert.deepStrictEqual([obligation.status, obligation.evidence], ["pending", []]);
  assertValid(reopened);
});

test("an impact needs a declared reference, a known value and a reason", () => {
  const state = withReferences();
  assertCode(() => recordImpact(state, { kind: "adr", id: "0009", impact: "conforms", reason: "r" }), "reference-not-declared");
  assertCode(() => recordImpact(state, { ...ADR_0002, impact: "improves", reason: "r" }), "invalid-impact");
  assertCode(() => recordImpact(state, { ...ADR_0002, impact: "conforms" }), "reason-required");
  assertCode(() => recordImpact(state, { kind: "module", id: "x", impact: "none", reason: "r" }), "invalid-reference");
  assertCode(() => recordImpact(state, { ...ADR_0002 }), "impact-required");
});

test("none and conforms open no gate, and an impact is declared once", () => {
  const first = recordImpact(withReferences(), { ...ADR_0002, impact: "conforms", reason: "keeps direct calls" });
  assert.strictEqual(first.changed, true);
  assert.deepStrictEqual(first.state.gates, []);
  assert.deepStrictEqual(first.state.impacts, [{ kind: "adr", id: "0002", impact: "conforms", reason: "keeps direct calls" }]);
  assertValid(first.state);
  assert.strictEqual(recordImpact(first.state, { ...ADR_0002, impact: "conforms", reason: "keeps direct calls" }).changed, false);
  assertCode(() => recordImpact(first.state, { ...ADR_0002, impact: "none", reason: "keeps direct calls" }), "impact-conflict");
  assertCode(() => recordImpact(first.state, { ...ADR_0002, impact: "conforms", reason: "other" }), "impact-conflict");
});

// E1.69 impact-raise: an impact declared too low is raised before close.
test("[E1.69] an impact is raised from none or conforms, keeping what it replaces, and never lowered", () => {
  const conforms = recordImpact(withReferences(), { ...ADR_0002, impact: "conforms", reason: "keeps direct calls" }).state;
  const raised = recordImpact(conforms, { ...ADR_0002, impact: "amends", reason: "events between modules" });
  assert.strictEqual(raised.changed, true);
  assert.deepStrictEqual(raised.state.impacts, [
    { kind: "adr", id: "0002", impact: "amends", reason: "events between modules", previous: [{ impact: "conforms", reason: "keeps direct calls" }] },
  ]);
  assert.deepStrictEqual(raised.state.gates, [{ id: "adr-amend-or-contradict", status: "open", reason: "ADR 0002 amends: events between modules" }]);
  assertValid(raised.state);
  assert.strictEqual(recordImpact(raised.state, { ...ADR_0002, impact: "amends", reason: "events between modules" }).changed, false);
  for (const impact of ["none", "conforms", "supersedes", "contradicts"]) {
    assertCode(() => recordImpact(raised.state, { ...ADR_0002, impact, reason: "other" }), "impact-conflict");
  }
  assertCode(() => recordImpact(conforms, { ...ADR_0002, impact: "amends" }), "reason-required");

  const none = recordImpact(withReferences(), { ...ADR_0002, impact: "none", reason: "untouched" }).state;
  const step = recordImpact(none, { ...ADR_0002, impact: "conforms", reason: "keeps direct calls" }).state;
  assert.deepStrictEqual(step.gates, [], "none to conforms opens no gate");
  assertCode(() => recordImpact(step, { ...ADR_0002, impact: "none", reason: "untouched" }), "impact-conflict");
  const top = recordImpact(step, { ...ADR_0002, impact: "supersedes", reason: "events", record: RECORD }).state;
  assert.deepStrictEqual(top.impacts[0], {
    kind: "adr",
    id: "0002",
    impact: "supersedes",
    reason: "events",
    previous: [{ impact: "none", reason: "untouched" }, { impact: "conforms", reason: "keeps direct calls" }],
    record: RECORD,
  });
  assertValid(top);
});

test("[E1.69] a raise reopens a satisfied declaration, and one after the user answered opens the gate again", () => {
  const SCENARIO = { kind: "scenario", id: "deterministic-resume" };
  let state = withReferences([ADR_0002, SCENARIO, { kind: "adr", id: "0004" }, { kind: "adr", id: "0005" }]);
  state = recordImpact(state, { ...ADR_0002, impact: "amends", reason: "events" }).state;
  state = recordImpact(state, { ...SCENARIO, impact: "conforms", reason: "replays the same" }).state;
  state = recordImpact(state, { kind: "adr", id: "0004", impact: "none", reason: "untouched" }).state;
  state = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "amend it", source: "user" }).state;
  state = recordEvidence(state, { id: "ev-1", kind: "adr-impact-declaration", obligation: "adr-impact-declaration", recordedAt: "t", detail: { refs: ["adr:0002 amends"], records: [] } }).state;

  const raised = recordImpact(state, { ...SCENARIO, impact: "contradicts", reason: "replays differ" }).state;
  assert.deepStrictEqual(raised.gates, [
    { id: "adr-amend-or-contradict", status: "resolved", reason: "ADR 0002 amends: events", answer: "amend it", source: "user" },
    { id: "adr-amend-or-contradict", status: "open", reason: "scenario deterministic-resume contradicts: replays differ" },
  ]);
  const obligation = raised.obligations.find((entry) => entry.id === "adr-impact-declaration");
  assert.deepStrictEqual([obligation.status, obligation.evidence], ["pending", []]);
  assertValid(raised);

  // While it is open again, another raise and a first declaration add their reasons.
  const both = recordImpact(raised, { kind: "adr", id: "0004", impact: "amends", reason: "one store" }).state;
  const three = recordImpact(both, { kind: "adr", id: "0005", impact: "contradicts", reason: "no evidence" }).state;
  assert.strictEqual(three.gates.length, 2);
  assert.strictEqual(three.gates[1].reason, "scenario deterministic-resume contradicts: replays differ; ADR 0004 amends: one store; ADR 0005 contradicts: no evidence");

  // The answer goes to the open entry; afterwards a first declaration is refused as before.
  const answered = recordGate(raised, { id: "adr-amend-or-contradict", action: "resolve", answer: "approved too", source: "user" }).state;
  assert.deepStrictEqual(answered.gates.map((gate) => [gate.status, gate.answer]), [["resolved", "amend it"], ["resolved", "approved too"]]);
  assertCode(() => recordImpact(answered, { kind: "adr", id: "0005", impact: "amends", reason: "late" }), "gate-resolved");
  assertCode(() => recordImpact(state, { kind: "adr", id: "0005", impact: "amends", reason: "late" }), "gate-resolved");
});

test("amends, supersedes and contradicts open adr-amend-or-contradict naming the reference", () => {
  for (const impact of ["amends", "supersedes", "contradicts"]) {
    const { state } = recordImpact(withReferences(), { ...ADR_0002, impact, reason: "events between modules" });
    assert.deepStrictEqual(state.gates, [{ id: "adr-amend-or-contradict", status: "open", reason: `ADR 0002 ${impact}: events between modules` }]);
    assertValid(state);
  }
});

test("a second gated impact adds its reason while the gate is open and is refused once it is resolved", () => {
  let state = withReferences([ADR_0002, { kind: "scenario", id: "deterministic-resume" }]);
  state = recordImpact(state, { ...ADR_0002, impact: "amends", reason: "events" }).state;
  const both = recordImpact(state, { kind: "scenario", id: "deterministic-resume", impact: "contradicts", reason: "replays" }).state;
  assert.strictEqual(both.gates[0].reason, "ADR 0002 amends: events; scenario deterministic-resume contradicts: replays");

  const resolved = recordGate(state, { id: "adr-amend-or-contradict", action: "resolve", answer: "amend it", source: "user" }).state;
  assertCode(() => recordImpact(resolved, { kind: "scenario", id: "deterministic-resume", impact: "amends", reason: "replays" }), "gate-resolved");
  // A non-gated impact still goes through after the answer.
  assert.strictEqual(recordImpact(resolved, { kind: "scenario", id: "deterministic-resume", impact: "none", reason: "untouched" }).changed, true);
});

test("the new ADR of an amendment is attached with the impact or later, once", () => {
  const amended = recordImpact(withReferences(), { ...ADR_0002, impact: "amends", reason: "events" }).state;
  const attached = recordImpact(amended, { ...ADR_0002, record: RECORD });
  assert.strictEqual(attached.changed, true);
  assert.strictEqual(attached.state.impacts[0].record, RECORD);
  assertValid(attached.state);
  assert.strictEqual(recordImpact(attached.state, { ...ADR_0002, record: RECORD }).changed, false);
  assertCode(() => recordImpact(attached.state, { ...ADR_0002, record: "docs/architecture/decisions/0013-x.md" }), "impact-conflict");

  const together = recordImpact(withReferences(), { ...ADR_0002, impact: "supersedes", reason: "events", record: `./${RECORD}` }).state;
  assert.strictEqual(together.impacts[0].record, RECORD);
});

test("only an ADR amended or superseded names a new ADR, under the decisions folder", () => {
  const state = withReferences([ADR_0002, { kind: "scenario", id: "deterministic-resume" }]);
  assertCode(() => recordImpact(state, { ...ADR_0002, record: RECORD }), "impact-required");
  assertCode(() => recordImpact(state, { ...ADR_0002, impact: "conforms", reason: "r", record: RECORD }), "invalid-record");
  assertCode(() => recordImpact(state, { ...ADR_0002, impact: "contradicts", reason: "r", record: RECORD }), "invalid-record");
  assertCode(() => recordImpact(state, { kind: "scenario", id: "deterministic-resume", impact: "amends", reason: "r", record: RECORD }), "invalid-record");
  for (const record of ["docs/adr/0012-x.md", "docs/architecture/decisions/../../x.md", "docs/architecture/decisions/0012-x.txt", ""]) {
    assertCode(() => recordImpact(state, { ...ADR_0002, impact: "amends", reason: "r", record }), "invalid-record");
  }
});

test("no impact is declared on a closed change or while the intent is ambiguous", () => {
  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login." }).state;
  assertCode(() => recordImpact(ambiguous, { ...ADR_0002, impact: "none", reason: "r" }), "ambiguous-intent-open");
  const closed = { ...withReferences(), status: "closed", closed_at: "t" };
  assertCode(() => recordImpact(closed, { ...ADR_0002, impact: "none", reason: "r" }), "change-closed");
});

// ---------------------------------------------------------------------------
// record fitness: manual evidence of a fitness function (E3.3, REQ-idd-022)
// ---------------------------------------------------------------------------

test("[REQ-idd-022] a manual fitness item keeps its evidence once", () => {
  const input = { ...ADR_0002, evidence: "skills/idd/SKILL.md:17 cites ospec next", recordedAt: "2026-10-11T00:00:00.000Z", manual: true };
  const first = recordAttestation(withReferences(), input);
  assert.strictEqual(first.changed, true);
  assert.deepStrictEqual(first.state.attestations, [{ kind: "adr", id: "0002", evidence: input.evidence, recorded_at: input.recordedAt }]);
  assertValid(first.state);
  assert.strictEqual(first.state.obligations.find((entry) => entry.id === "adr-impact-declaration").status, "pending");
  const again = recordAttestation(first.state, { ...input, recordedAt: "later" });
  assert.strictEqual(again.changed, false);
  assertCode(() => recordAttestation(first.state, { ...input, evidence: "something else" }), "attestation-conflict");
});

test("[REQ-idd-022] fitness evidence needs a manual item, a reference and text", () => {
  const state = withReferences();
  const input = { ...ADR_0002, evidence: "e", recordedAt: "t", manual: true };
  assertCode(() => recordAttestation(state, { ...input, manual: false }), "not-manual-fitness");
  assertCode(() => recordAttestation(state, { ...input, evidence: " " }), "evidence-required");
  assertCode(() => recordAttestation(state, { ...input, kind: "module" }), "invalid-reference");
  assertCode(() => recordAttestation({ ...state, status: "closed" }, input), "change-closed");
});

// ---------------------------------------------------------------------------
// E1.44: the kind of a resolved intent may only rise (B9), and only ospec
// check opens checks-changed (B7)
// ---------------------------------------------------------------------------

const DOCS_INTENT = Object.freeze({ ...BUG_INTENT, kind: "docs", summary: "Fix a typo.", acceptance: "No typo." });

test("a resolved intent rises to a kind with more ceremony, never down", () => {
  const docs = opened(DOCS_INTENT);
  const refactor = recordIntent(docs, { ...BUG_INTENT, kind: "refactor", summary: "Move the page count.", acceptance: "Two pages, as before." });
  assert.strictEqual(refactor.changed, true);
  assert.deepStrictEqual(refactor.state.intent, { kind: "refactor", summary: "Move the page count.", acceptance: "Two pages, as before." });
  assertValid(refactor.state);
  assert.strictEqual(recordIntent(refactor.state, { ...BUG_INTENT, kind: "refactor", summary: "Move the page count.", acceptance: "Two pages, as before." }).changed, false);

  assertCode(() => recordIntent(refactor.state, DOCS_INTENT), "intent-conflict");
  const bug = recordIntent(refactor.state, BUG_INTENT).state;
  assert.strictEqual(bug.intent.kind, "bug");
  assertCode(() => recordIntent(bug, { ...BUG_INTENT, kind: "refactor", summary: "Move the page count.", acceptance: "Two pages, as before." }), "intent-conflict");
  assertCode(() => recordIntent(docs, { ...BUG_INTENT, kind: "refactor", noOpenFacts: undefined, basis: undefined }), "facts-undeclared");
});

// #491: bug and feature take each other's place. A feature that becomes a bug
// adds repro-test, so it rises; a bug that becomes a feature withdraws it, so
// it opens kind-change, which only the user's answer resolves.
test("[#491] a bug becomes a feature through kind-change, and a feature becomes a bug freely", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const coverage = citedCoverage().map((entry, index) => (index === 0 ? { category: "inputs", question: "¿Cuántos jobs añade?" } : entry));
  const feature = { ...FEATURE, change: BUG_INTENT.change, request: "Add the CI jobs.", coverage };
  const repro = (state) => state.obligations.find((entry) => entry.id === "repro-test");
  const bug = recordSignal(opened(), { id: "bug-fix", reason: "the intent is a bug fix", source: "declaration" }).state;

  const moved = recordIntent(bug, feature).state;
  assert.strictEqual(moved.intent.kind, "feature");
  assert.ok(!moved.signals.some((signal) => signal.id === "bug-fix"), "bug-fix leaves with the bug");
  assert.strictEqual(repro(moved).status, "withdrawn");
  assert.match(repro(moved).withdrawn_reason, /kind-change/);
  assert.deepStrictEqual(moved.gates.map((gate) => [gate.id, gate.status]), [["kind-change", "open"], ["open-facts", "open"]]);
  assert.match(moved.gates[0].reason, /bug → feature.*repro-test/);
  assertValid(moved);
  assertCode(() => recordGate(bug, { id: "kind-change", action: "open", reason: "bug → feature" }), "gate-managed-by-intent");
  assertCode(() => recordIntent(moved, BUG_INTENT), "kind-change-open");

  // The user refuses: kind-change keeps their words, and the bug comes back
  // without the feature's unanswered categories.
  const refused = recordGate(moved, { id: "kind-change", action: "resolve", answer: "No, sigue siendo un bug.", source: "user" }).state;
  const back = recordIntent(refused, { ...BUG_INTENT, request: "Add the CI jobs." }).state;
  assert.strictEqual(back.intent.kind, "bug");
  assert.deepStrictEqual(back.gates.map((gate) => [gate.id, gate.status]), [["kind-change", "resolved"]]);
  assertValid(back);
  const reopened = recordSignal(back, { id: "bug-fix", reason: "the intent is a bug fix", source: "declaration" }).state;
  assert.strictEqual(repro(reopened).status, "pending", "the derivation brings repro-test back");

  // A satisfied repro-test keeps its evidence when the bug becomes a feature.
  const satisfied = structuredClone(bug);
  repro(satisfied).status = "satisfied";
  assert.strictEqual(repro(recordIntent(satisfied, feature).state).status, "satisfied");

  // A feature recorded as such becomes a bug like any raise.
  const answered = recordGate(opened(feature), { id: "open-facts", action: "resolve", answer: "Dos.", source: "user" }).state;
  const raised = recordIntent(answered, { ...BUG_INTENT, request: "Add the CI jobs." }).state;
  assert.strictEqual(raised.intent.kind, "bug");
  assert.ok(!raised.gates.some((gate) => gate.id === "kind-change"), "a raise needs no kind-change");
  assertValid(raised);
});

test("a raised intent asks only the questions not asked before, after the open ones are answered", () => {
  const asking = opened({ ...DOCS_INTENT, noOpenFacts: undefined, basis: undefined, openFacts: ["Does case matter?"] });
  const raise = { ...BUG_INTENT, noOpenFacts: undefined, basis: undefined, openFacts: ["Does case matter?"] };
  assertCode(() => recordIntent(asking, raise), "open-facts-open");

  const answered = recordGate(asking, { id: "open-facts", action: "resolve", answer: "No.", source: "user" }).state;
  const same = recordIntent(answered, raise).state;
  assert.deepStrictEqual(same.gates.map((gate) => [gate.id, gate.status]), [["open-facts", "resolved"]], "an answered question is not asked again");
  assertValid(same);

  const more = recordIntent(answered, { ...raise, openFacts: ["Does case matter?", "Is a blank code an error?"] }).state;
  assert.deepStrictEqual(more.gates.map((gate) => gate.status), ["resolved", "open"]);
  assertValid(more);

  const basis = recordIntent(answered, BUG_INTENT).state;
  assert.deepStrictEqual(basis.facts, { basis: NO_OPEN_FACTS.basis });
  assertValid(basis);
});

test("only ospec check opens checks-changed, and the user's answer resolves it", () => {
  const state = opened();
  assertCode(() => recordGate(state, { id: "checks-changed", action: "open", reason: "test: true" }), "gate-managed-by-check");
  const open = { ...structuredClone(state), gates: [{ id: "checks-changed", status: "open", reason: "r", checks: [{ name: "test", command: "true" }] }] };
  const resolved = recordGate(open, { id: "checks-changed", action: "resolve", answer: "Yes.", source: "user" }).state;
  assert.deepStrictEqual(resolved.gates[0], { id: "checks-changed", status: "resolved", reason: "r", checks: [{ name: "test", command: "true" }], answer: "Yes.", source: "user" });
  assertValid(resolved);
});

// E1.53: a raise to a feature asks its facts like a feature recorded from
// scratch, and never rewrites the request its quotes come from.
test("[E1.53] raising to a feature asks its facts again, even a question answered before, and keeps the request", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const question = "¿el título admite más de 200 caracteres?";
  const refactor = { ...BUG_INTENT, kind: "refactor", request: "Fix the code lookup.", noOpenFacts: undefined, basis: undefined, openFacts: [question] };
  const answered = recordGate(opened(refactor), { id: "open-facts", action: "resolve", answer: "No.", source: "user" }).state;
  const coverage = citedCoverage().map((entry, index) => (index === 0 ? { category: "inputs", question } : entry));
  const feature = { ...FEATURE, change: BUG_INTENT.change, request: "Fix the code lookup.", coverage };

  const raised = recordIntent(answered, feature).state;
  assert.deepStrictEqual(raised.gates.map((gate) => [gate.id, gate.status]), [["open-facts", "resolved"], ["open-facts", "open"]]);
  assertValid(raised);
  assertCode(() => recordIntent(answered, { ...feature, request: "Add discount codes." }), "intent-conflict");

  const unrequested = recordGate(opened({ ...refactor, request: undefined }), { id: "open-facts", action: "resolve", answer: "No.", source: "user" }).state;
  assert.strictEqual(recordIntent(unrequested, feature).state.intent.request, "Fix the code lookup.", "a raise may record a request the intent lacked");
});

// E4.16: the texts of --decision accumulate once each, in the order declared.
test("the plan keeps the texts of its decisions once each, in order", () => {
  const { recordPlan } = require("./idd-record.js");
  const first = recordPlan(opened(), { paths: ["src/a.js"], decisions: ["Keep A.", " Keep A. "] }).state;
  assert.deepStrictEqual(first.plan, { paths: ["src/a.js"], work_units: 1, decision: true, operations: [], decisions: ["Keep A."] });
  assertValid(first);
  const second = recordPlan(first, { decisions: ["Drop B.", "Keep A."] });
  assert.deepStrictEqual(second.state.plan.decisions, ["Keep A.", "Drop B."]);
  assert.strictEqual(recordPlan(second.state, { decisions: ["Drop B."] }).changed, false);
  assertCode(() => recordPlan(first, { decisions: ["  "] }), "invalid-plan");
  // A plan without texts keeps its four fields, and texts need a decision.
  assert.deepStrictEqual(Object.keys(recordPlan(opened(), { paths: ["src/a.js"] }).state.plan), ["paths", "work_units", "decision", "operations"]);
  const { validateState } = require("./idd-contract.js");
  for (const plan of [{ ...first.plan, decision: false }, { ...first.plan, decisions: [] }, { ...first.plan, decisions: [""] }]) {
    assert.strictEqual(validateState({ ...first, plan }).ok, false, JSON.stringify(plan));
  }
});

test("[REQ-idd-025] a changelog line is folded to one line, replaced by the next and refused on a closed change (#512)", () => {
  const open = recordIntent(null, { ...BUG_INTENT, change: "fix-pages" }).state;
  const declared = recordChangelog(open, { line: " Fix the\n last page. " });
  assert.deepStrictEqual([declared.changed, declared.state.changelog_line], [true, "Fix the last page."]);
  assert.strictEqual(recordChangelog(declared.state, { line: "Fix the last page." }).changed, false);
  assert.strictEqual(recordChangelog(declared.state, { line: "Fix both pages." }).state.changelog_line, "Fix both pages.");
  assert.ok(!("changelog_line" in recordChangelog(declared.state, { clear: true }).state));
  assert.deepStrictEqual(declared.state.intent, open.intent, "the intent stays as recorded");
  assertCode(() => recordChangelog(open, { line: " " }), "changelog-line-required");
  assertCode(() => recordChangelog({ ...declared.state, status: "closed" }, { line: "Late." }), "change-closed");
});

// A line that credits an AI model or tool, composed at run time so no file
// holds one literally.
const TOOL = ["Cla", "ude"].join("");
const CREDIT_TRAILER = `${["Co", "Authored", "By"].join("-")}: ${TOOL} <noreply@example.com>`;
const CREDIT_PHRASE = [["Gene", "rated"].join(""), "with", TOOL, "Code"].join(" ");

test("[REQ-idd-025] a commit message is a Conventional Commits subject and an optional body, replaced by the next (E1.140)", () => {
  const open = recordIntent(null, { ...BUG_INTENT, change: "fix-pages" }).state;
  const body = "Las entregas reescribían cada commit a mano.\n\n- `ospec auto` confirma con el mensaje registrado (E1.140).\n- Sin mensaje, sigue con el de hoy.";
  const declared = recordCommitMessage(open, { subject: "  fix(idd): confirmar el cambio con su mensaje ", body: `\r\n  \r\n${body.replace(/\n/g, "\r\n")} \r\n\r\n` });
  assert.deepStrictEqual([declared.changed, declared.state.commit_message], [true, { subject: "fix(idd): confirmar el cambio con su mensaje", body }]);
  assert.strictEqual(recordCommitMessage(declared.state, { subject: "fix(idd): confirmar el cambio con su mensaje", body }).changed, false);
  assert.deepStrictEqual(recordCommitMessage(declared.state, { subject: "test(hooks)!: aislar los tests", body: " \n " }).state.commit_message, { subject: "test(hooks)!: aislar los tests" });
  for (const subject of ["feat: añadir la orden", "docs(roadmap): poner E1.140 en done", "refactor!: quitar el alias"]) {
    assert.strictEqual(recordCommitMessage(open, { subject }).state.commit_message.subject, subject);
  }
  assert.ok(!("commit_message" in recordCommitMessage(declared.state, { clear: true }).state));
  assert.strictEqual(recordCommitMessage(open, { clear: true }).changed, false);
  assert.deepStrictEqual(declared.state.intent, open.intent, "the intent stays as recorded");

  assertCode(() => recordCommitMessage(open, { subject: " " }), "commit-subject-required");
  for (const subject of ["confirmar el cambio", "fix confirmar el cambio", "fix:confirmar", "fix(): confirmar", "fix(i dd): confirmar", "feature: confirmar", "Fix: confirmar", "fix: confirmar\notra línea"]) {
    assertCode(() => recordCommitMessage(open, { subject }), "commit-subject-invalid");
  }
  // The rule of the commit-msg hook, in the subject or in the body; naming a tool is no credit.
  assertCode(() => recordCommitMessage(open, { subject: "fix: confirmar", body: `Por qué.\n\n${CREDIT_TRAILER}` }), "commit-message-attribution");
  assertCode(() => recordCommitMessage(open, { subject: "fix: confirmar", body: CREDIT_PHRASE }), "commit-message-attribution");
  assertCode(() => recordCommitMessage(open, { subject: `fix: confirmar 🤖` }), "commit-message-attribution");
  assert.strictEqual(recordCommitMessage(open, { subject: `fix(${TOOL.toLowerCase()}): leer su transcript` }).changed, true);
  assertCode(() => recordCommitMessage({ ...declared.state, status: "closed" }, { subject: "fix: tarde" }), "change-closed");
});

test("[REQ-idd-025] a changelog line keeps the spaces of its code spans and the change id it ends with (#577)", () => {
  const open = recordIntent(null, { ...BUG_INTENT, change: "fix-pages" }).state;
  const declared = recordChangelog(open, { line: " Report  `exit 1:  (none)`\n as\tit came. (fix-pages) " });
  assert.strictEqual(declared.state.changelog_line, "Report `exit 1:  (none)` as it came. (fix-pages)");
  assert.strictEqual(validateState(declared.state).ok, true, "the line is still one line");
  assert.strictEqual(recordChangelog(declared.state, { line: "Report `exit 1:  (none)` as it came. (fix-pages)" }).changed, false);
});

test("[REQ-idd-025] a follow-up names one closed change whose entry is unpublished (#513)", () => {
  const open = recordIntent(null, { ...BUG_INTENT, change: "fix-pages" }).state;
  const target = { changelog: "CHANGELOG.md", archived: { change: "fix-readme" }, unreleased: { section: "Changed", line: "- Fix a typo. (fix-readme)" } };
  const declared = recordCompletes(open, { of: "fix-readme", target });
  assert.deepStrictEqual([declared.changed, declared.state.completes], [true, "fix-readme"]);
  assert.strictEqual(recordCompletes(declared.state, { of: "fix-readme", target }).changed, false);
  assert.strictEqual(recordCompletes(declared.state, { of: "fix-other", target: { ...target, archived: { change: "fix-other" } } }).state.completes, "fix-other", "the last one replaces it");
  assert.ok(!("completes" in recordCompletes(declared.state, { clear: true }).state));
  assert.strictEqual(recordCompletes(open, { clear: true }).changed, false);
  assertCode(() => recordCompletes(open, { of: " ", target }), "completes-required");
  assertCode(() => recordCompletes(open, { of: "fix-readme", target: { ...target, changelog: null } }), "completes-without-changelog");
  assertCode(() => recordCompletes(open, { of: "fix-readme", target: { ...target, archived: null } }), "completes-unknown");
  assertCode(() => recordCompletes(open, { of: "fix-readme", target: { ...target, archived: { change: "fix-readme", completes: "first" } } }), "completes-follow-up");
  assertCode(() => recordCompletes(open, { of: "fix-readme", target: { ...target, unreleased: null } }), "completes-released");
  assertCode(() => recordCompletes({ ...open, status: "closed" }, { of: "fix-readme", target }), "change-closed");
});

// ---------------------------------------------------------------------------
// E1.77: the time of the request and of each answer of the user
// ---------------------------------------------------------------------------

test("the request keeps the time it was first recorded, and a replay or a raised kind keeps it", () => {
  const AT = "2026-11-17T10:00:00.000Z";
  const LATER = "2026-11-17T11:00:00.000Z";
  const state = recordIntent(null, { ...BUG_INTENT, request: "the last page is short", recordedAt: AT }).state;
  assertValid(state);
  assert.deepStrictEqual(state.intent, { request: "the last page is short", requested_at: AT, kind: "bug", summary: "Fix the last page.", acceptance: "Two full pages." });
  assert.strictEqual(recordIntent(state, { ...BUG_INTENT, request: "the last page is short", recordedAt: LATER }).changed, false, "a replay keeps the time");
  assert.strictEqual(recordIntent(state, { ...BUG_INTENT, recordedAt: LATER }).changed, false, "a replay without --request keeps it too");
  assert.strictEqual(opened().intent.requested_at, undefined, "no request, no time");

  const docs = recordIntent(null, { ...BUG_INTENT, kind: "docs", request: "the last page is short", recordedAt: AT }).state;
  const raised = recordIntent(docs, { ...BUG_INTENT, request: "the last page is short", recordedAt: LATER }).state;
  assert.strictEqual(raised.intent.requested_at, AT, "a raised kind keeps the time of its request");
  const late = recordIntent(recordIntent(null, { ...BUG_INTENT, kind: "docs" }).state, { ...BUG_INTENT, request: "the last page is short", recordedAt: LATER }).state;
  assert.strictEqual(late.intent.requested_at, LATER, "a request the raise brings takes the time of that write");
});

test("an ambiguous intent keeps the time of its request, and its resolution records the time of the answer", () => {
  const AT = "2026-11-17T10:00:00.000Z";
  const ANSWERED = "2026-11-17T10:05:00.000Z";
  const ambiguous = recordIntent(null, { change: "improve-login", ambiguous: true, request: "Improve the login.", recordedAt: AT }).state;
  assertValid(ambiguous);
  assert.strictEqual(ambiguous.intent.requested_at, AT);
  const resolution = { change: "improve-login", kind: "bug", summary: "Fix the timeout.", acceptance: "Login in < 2s.", ...NO_OPEN_FACTS, answer: "the timeout bug", source: "user" };
  const { state } = recordIntent(ambiguous, { ...resolution, recordedAt: ANSWERED });
  assertValid(state);
  assert.strictEqual(state.intent.requested_at, AT);
  assert.deepStrictEqual(state.gates, [{ id: "ambiguous-intent", status: "resolved", answer: "the timeout bug", source: "user", resolved_at: ANSWERED }]);
  assert.strictEqual(recordIntent(state, { ...resolution, recordedAt: "2026-11-17T12:00:00.000Z" }).changed, false, "a replay keeps both times");
});

test("each answer to a gate and each retraction with the user's answer records its time, and a replay keeps it", () => {
  const { recordRetract } = require("./idd-record.js");
  const AT = "2026-11-17T10:00:00.000Z";
  const open = recordGate(opened(), { id: "irreversible-operation", action: "open", reason: "drop the cache table" }).state;
  const { state } = recordGate(open, { id: "irreversible-operation", action: "resolve", answer: "yes, drop it", source: "user", recordedAt: AT });
  assertValid(state);
  assert.strictEqual(state.gates[0].resolved_at, AT);
  assert.strictEqual(recordGate(state, { id: "irreversible-operation", action: "resolve", answer: "yes, drop it", source: "user", recordedAt: "2026-11-17T11:00:00.000Z" }).changed, false);

  const reason = "persistent data: scripts/postbuild.mjs uses writeFile";
  const signalled = recordSignal(opened(), { id: "persistent-data", reason, source: "diff" }).state;
  const answer = { id: "persistent-data", reason: "build output", confirmedBy: reason, hits: ["scripts/postbuild.mjs: await writeFile(path, header);"], answer: "Only dist/ is written.", source: "user", answerable: true };
  const retracted = recordRetract(signalled, { ...answer, recordedAt: AT }).state;
  assertValid(retracted);
  assert.strictEqual(retracted.retracted[0].resolved_at, AT);
  assert.strictEqual(recordRetract(retracted, { ...answer, recordedAt: "2026-11-17T11:00:00.000Z" }).changed, false);
});

test("validation accepts the times only as ISO 8601 UTC timestamps of a request or a resolved answer", () => {
  const AT = "2026-11-17T10:00:00.000Z";
  const withRequest = recordIntent(null, { ...BUG_INTENT, request: "r", recordedAt: AT }).state;
  const broken = (mutate) => {
    const copy = structuredClone(withRequest);
    mutate(copy);
    return validateState(copy).ok;
  };
  assert.strictEqual(broken(() => {}), true);
  assert.strictEqual(broken((s) => { s.intent.requested_at = "yesterday"; }), false);
  assert.strictEqual(broken((s) => { delete s.intent.request; }), false, "a time without its request");
  assert.strictEqual(broken((s) => { s.gates.push({ id: "irreversible-operation", status: "open", resolved_at: AT }); }), false, "an open gate has no answer time");
  assert.strictEqual(broken((s) => { s.gates.push({ id: "irreversible-operation", status: "resolved", answer: "yes", source: "user", resolved_at: "now" }); }), false);
  assert.strictEqual(broken((s) => { s.gates.push({ id: "irreversible-operation", status: "resolved", answer: "yes", source: "user", resolved_at: AT }); }), true);
  assert.strictEqual(broken((s) => { s.retracted = [{ id: "multi-unit-or-decision", reason: "r", source: "declaration", retract_reason: "x", resolved_at: AT }]; }), false, "a retraction without the user's answer has no answer time");
});

test("a repeated intent keeps the full ordered group, even when UI categories join (E1.167)", () => {
  const { citedCoverage, UI_CATEGORY_IDS } = require("./idd-facts.js");
  const inputs = ["Allow 0 pages?", "Limit totals to 99?"].map(question => ({ category: "inputs", question }));
  const scope = { category: "scope", question: "Include drafts?" };
  const rest = citedCoverage().slice(1);
  const core = rest.filter(entry => !UI_CATEGORY_IDS.includes(entry.category));
  const open = recordIntent(null, { ...FEATURE, coverage: [...inputs, ...core, scope] }).state;
  const answered = recordGate(open, { id: "open-facts", action: "resolve", answer: "Yes to all three.", source: "user" }).state;
  const joined = recordIntent(answered, { ...FEATURE, coverage: [...inputs, ...rest, scope] }).state;
  assertValid(joined);
  assert.deepStrictEqual(joined.gates, answered.gates);
  for (const changed of [inputs.slice(1), [...inputs].reverse(), [...inputs, { category: "inputs", question: "Count 5 more?" }]]) {
    assertCode(() => recordIntent(answered, { ...FEATURE, coverage: [...changed, ...rest, scope] }), "intent-conflict");
  }
  const cited = recordIntent(null, { ...FEATURE, coverage: citedCoverage() }).state;
  assertCode(() => recordIntent(cited, { ...FEATURE, coverage: [...citedCoverage(), scope] }), "intent-conflict");
  const risky = recordSignal(cited, { id: "public-contract", reason: "API change", source: "declaration" }).state;
  const asked = recordIntent(risky, { ...FEATURE, coverage: [...inputs, ...rest] }).state;
  assertValid(asked);
  assert.strictEqual(unaskedRisk(asked), null);
});

test("[E1.213] E1.152 requires evidence from the plugin before offering or delegating recovery", () => {
  const { nextForChange } = require("./idd-next.js");
  const reason = "What if completed is missing?";
  const options = ["Recover: wait for verified events", "Skip: avoid false receipts", "Warn: diagnose missing confirmation"];
  const old = ["Skip: ignore the result", "Warn: report it at unload"];
  const study = {
    goal: "Keep real receipts", criteria: ["Safety", "Recovery"], robust: "Recover",
    wins: "Recovers late confirmations safely", uncertainty: "Events may expire", reconsider: "If the host exposes job.list",
    rows: [
      { label: "Recover", method: "Buffer and correlate events", results: ["verified", "late events"], cost: "bounded memory",
        source: "@opencode/plugin 2.5.1", observed: "job.list is client only", verified: true },
      { label: "Skip", method: "Discard pending results", results: ["safe", "lost"], cost: "missing receipt",
        source: "E1.152 missing completed test", observed: "no receipt", verified: true },
      { label: "Warn", method: "Diagnose at unload", results: ["safe", "diagnostic only"], cost: "late warning",
        source: "2.5.1 --print-logs", observed: "unload after session ends", verified: true },
    ],
  };
  const ask = (state, data, choices = options) => recordGate(state, { id: "user-decision", action: "open", reason,
    options: choices, compare: data && [JSON.stringify(data)] }).state;
  assertCode(() => ask(opened(), undefined, old), "options-invalid");
  const [a, b, c] = study.rows;
  for (const patch of [{ robust: "Unknown" }, { robust: undefined }, { wins: "" }, { reconsider: "" }, { uncertainty: "" },
    { criteria: ["safety", " Safety "] }, ...[{ method: b.method }, { results: ["safe"] }, { observed: "" },
      { source: "" }, { verified: false }].map(fields => ({ rows: [{ ...a, ...fields }, b, c] }))]) {
    assertCode(() => ask(opened(), { ...study, ...patch }), "options-invalid");
  }
  const state = ask(opened(), study);
  assertValid(state);
  const offered = s => nextForChange(s).pending_decision.options?.[0].options[0].why;
  for (const text of [study.goal, a.source, a.observed, a.cost, study.wins, study.uncertainty, study.reconsider]) assert.ok(offered(state).includes(text));
  assertCode(() => ask(state, { ...study, rows: [b, a, c] }, [options[1], options[0], options[2]]), "options-invalid");
  const revised = { ...study, revision: "Expiry precedes confirmation", wins: "Same coverage with less memory" };
  assertCode(() => ask(state, { ...revised, rows: [b, a, c] }, [options[1], options[0], options[2]]), "options-invalid");
  const late = { ...a, observed: "All completions arrive after expiry", results: ["verified", "none"] };
  assert.ok(offered(ask(state, { ...revised, rows: [b, late, c] }, [options[1], options[0], options[2]])).includes(revised.revision));
  const pair = { ...study, rows: [a, b] };
  assertCode(() => ask(opened(), pair, options.slice(0, 2)), "options-invalid");
  assertValid(ask(opened(), { ...pair, binary: "Only keep or discard, logging disabled by policy" }, options.slice(0, 2)));
  const intent = { ...ASKED, openFacts: [reason], options: options.map(o => "1=" + o) };
  assertCode(() => recordIntent(null, intent), "options-invalid");
  const facts = recordIntent(null, { ...intent, compare: ["1=" + JSON.stringify(study)] }).state;
  facts.gates[0].opened_turn = 3;
  assert.strictEqual(recordGate(facts, DELEGATED).state.gates[0].answer, reason + " → Recover: " + offered(state));
  facts.gates[0].comparisons[0].rows[0].verified = false;
  assert.strictEqual(validateState(facts).ok, false);
  assertCode(() => recordGate(facts, DELEGATED), "delegation-refused");
  delete facts.gates[0].comparisons;
  assertValid(facts);
  assert.strictEqual(offered(facts), undefined);
  assert.match(nextForChange(facts).next_step.how, /--compare/);
  assertCode(() => recordGate(facts, DELEGATED), "delegation-refused");
  assertCode(() => recordIntent(facts, { ...intent, compare: ["1=permission"] }), "options-invalid");
});
