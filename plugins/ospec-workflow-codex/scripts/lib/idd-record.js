"use strict";

// Pure record reducers for idd-state/v1 (openspec/specs/idd/spec.md,
// REQ-idd-003, 005–008, 011). Each takes the current state (or null when the
// change does not exist yet) and returns { state, changed } without mutating
// its input. Repeating a record is a no-op; rewriting a recorded fact with
// different content is refused with a coded IddRecordError. No filesystem
// access: idd-store.js persists the result.

const {
  ANSWER_RETRACTABLE_SIGNALS,
  ABANDON_GATE,
  BASE_GATE,
  CHANGE_ID_PATTERN,
  DECISIONS_ROOT,
  DELEGABLE_GATES,
  DELEGATED_SOURCE,
  DIALOG_SOURCE,
  GATED_IMPACTS,
  GATES,
  GATE_SOURCES,
  IMPACTS,
  INTENT_KINDS,
  OBLIGATIONS,
  OPTIONS_MAX,
  OPTIONS_MIN,
  OPTION_GATES,
  RECORDED_IMPACTS,
  REFERENCE_KINDS,
  RAISED_RISK_LEVELS,
  RETRACTABLE_SIGNALS,
  RISK_LEVELS,
  SIGNALS,
  SIGNAL_SOURCES,
  STATE_SCHEMA,
  USER_DECISION_GATE,
  USER_SOURCES,
  canWithdraw,
  currentOptions, assessedOptions, compareOptions,
  gateQuestions,
  isAutoRunId,
  isIntentAmbiguous,
  optionText,
  riskOf,
  riskyFeature,
  signalGaps,
  unaskedRisk,
} = require("./idd-contract.js");
const { foldLine } = require("./idd-changelog.js");
const { findAttribution } = require("../hooks/commit-msg-hook.js");
const { UI_CATEGORY_IDS, factsFromCoverage, featureQuestions, groupCoverage } = require("./idd-facts.js");
const { normalizePath } = require("./idd-impact.js");

const SIGNAL_BY_ID = new Map(SIGNALS.map((signal) => [signal.id, signal]));
const OBLIGATION_BY_ID = new Map(OBLIGATIONS.map((obligation) => [obligation.id, obligation]));
const ALWAYS_REASON = "every change with a resolved intent";
const IRREVERSIBLE_GATE = "irreversible-operation";
const IMPACT_GATE = "adr-amend-or-contradict";
const KIND_CHANGE_GATE = "kind-change";
// Why repro-test leaves when a bug becomes a feature (#491).
const KIND_CHANGE_REASON = "the kind moved from bug to feature, which kind-change asks the user to approve";
// The prefix of the reasons the derivation gives irreversible-operation.
const IRREVERSIBLE_PREFIX = "irreversible operation: ";
// What the user confirms when their answer retracts one of the
// ANSWER_RETRACTABLE_SIGNALS: persistent-data or security-boundary that only
// the content of the diff derives, or public-contract from contract lines or
// paths outside a contract document (#496).
const ANSWER_CONFIRMS = Object.freeze({
  "persistent-data": "there is no persistent data",
  "public-contract": "the diff changes no contract: no route, request, response or published API",
  "security-boundary": "no added sink takes untrusted input",
});

class IddRecordError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "IddRecordError";
    this.code = code;
  }
}

function refuse(code, message, how) {
  const error = new IddRecordError(code, message);
  if (how) error.how = how;
  throw error;
}

function unchanged(state) {
  return { state, changed: false };
}

function requireOpen(state) {
  if (state.status === "closed") refuse("change-closed", `change ${state.change} is closed`);
  if (state.status === "abandoned") refuse("change-abandoned", `change ${state.change} is abandoned`);
}

function requireText(value, code, message) {
  if (typeof value !== "string" || value.trim() === "") refuse(code, message);
}

// Pause affects continuation only. The next step is derived again on resume.
function recordPause(state, { reason, resume = false } = {}) {
  requireOpen(state);
  if (resume) {
    if (!state.pause_reason) return unchanged(state);
    const { pause_reason, ...next } = state;
    return { state: next, changed: true };
  }
  requireText(reason, "reason-required", "pause needs a reason");
  if (reason.trim() === state.pause_reason) return unchanged(state);
  return { state: { ...state, pause_reason: reason.trim() }, changed: true };
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

// A repeated intent without a facts declaration keeps the recorded one; one
// with a declaration must match it.
function sameFacts(state, input) {
  if (input.kind === "feature") {
    if (input.coverage == null) return true;
    const built = factsFromCoverage(input.coverage);
    return !built.error && sameJson(built.facts, state.facts);
  }
  if (input.openFacts == null && input.noOpenFacts == null) return true;
  return sameJson(declaredFacts(input), state.facts);
}

function factsFor(input) {
  if (input.kind !== "feature") return declaredFacts(input);
  const built = factsFromCoverage(input.coverage);
  if (built.error) refuse(built.error.code, built.error.message, built.error.how);
  return built.facts;
}

function addSignal(state, { id, reason, source }) {
  if (state.signals.some((signal) => signal.id === id)) return false;
  const { obligation: obligationId } = SIGNAL_BY_ID.get(id);
  state.signals.push({ id, reason, source });
  const existing = state.obligations.find((obligation) => obligation.id === obligationId);
  if (!existing) {
    state.obligations.push({ id: obligationId, signal: id, status: "pending", evidence: [] });
  } else if (existing.status === "withdrawn") {
    // A returning signal reopens its obligation (REQ-idd-006).
    existing.status = "pending";
    existing.signal = id;
    delete existing.withdrawn_reason;
  }
  return true;
}

// The request keeps the time it was first recorded (E1.77): `requested_at`
// comes from the stored intent, or from this write when it brings the request.
function resolvedIntent(input) {
  const intent = {};
  if (input.request != null) {
    intent.request = input.request;
    if (input.requested_at) intent.requested_at = input.requested_at;
  }
  intent.kind = input.kind;
  intent.summary = input.summary;
  intent.acceptance = input.acceptance;
  return intent;
}

function validateResolvedIntent(input) {
  if (!INTENT_KINDS.includes(input.kind)) {
    refuse("intent-incomplete", `intent kind must be one of ${INTENT_KINDS.join(", ")}`);
  }
  requireText(input.summary, "intent-incomplete", "intent summary is required");
  requireText(input.acceptance, "intent-incomplete", "intent acceptance is required");
}

// Every resolved intent declares its open facts: the behavior questions that
// neither the request nor the code settles, or the basis for declaring none
// (REQ-idd-018). Open facts open the open-facts gate.
function declaredFacts(input) {
  const open = [...new Set((input.openFacts || []).map((question) => String(question).trim()))];
  const none = input.noOpenFacts === true;
  const undeclared = "declare the open facts with --open-fact, or --no-open-facts with --basis";
  if (open.some((question) => question === "")) refuse("facts-undeclared", "an open fact must be a question");
  if (none === open.length > 0) refuse("facts-undeclared", undeclared);
  if (none) {
    requireText(input.basis, "facts-undeclared", "--no-open-facts needs the --basis that settles every behavior");
    return { basis: input.basis };
  }
  return { open };
}

function questionsOf(facts) {
  return facts?.open || (facts?.coverage || []).flatMap((entry) => (entry.question ? [entry.question] : []));
}

// Records the facts, and opens open-facts when they ask: returns the entry it
// opened, or null.
function applyFacts(state, facts) {
  state.facts = facts;
  if (questionsOf(facts).length === 0) return null;
  const gate = { id: "open-facts", status: "open" };
  state.gates.push(gate);
  return gate;
}

// An option of a question (E1.158): "<label>: <why>" on one line, split at
// the first colon a space follows, so a label may hold a time or a URL.
function parseOption(raw) {
  const text = String(raw).trim();
  if (/[\r\n\u2028\u2029]/.test(text)) refuse("options-invalid", `an option is one line, got ${JSON.stringify(text)}`);
  const split = /:\s/.exec(text);
  const label = split ? text.slice(0, split.index).trim() : "";
  const why = split ? text.slice(split.index + split[0].length).trim() : "";
  if (label === "" || why === "") refuse("options-invalid", `an option is "<label>: <why>", the answer and why it fits, got ${JSON.stringify(text)}`);
  return { label, why };
}

/**
 * The options of the questions `asks` lists as { key, question } (E1.158):
 * each raw value is "<key>=<label>: <why>" when `keyed`, else
 * "<label>: <why>" for the one question. Each question with options holds
 * OPTIONS_MIN to OPTIONS_MAX, no two labels alike but for case, in the order
 * given: the first is the recommended one. Returned in question order.
 */
function questionOptions(asks, { options: raw = [], compare = [] }, keyed, previous) {
  const id = keyed ? "open-facts" : USER_DECISION_GATE;
  const studies = new Map();
  for (const value of compare) {
    const at = keyed ? value.indexOf("=") : -1;
    const ask = keyed ? asks.find(a => a.key === value.slice(0, at)) : asks[0];
    if (!ask || studies.has(ask.question) || (keyed && at < 1)) refuse("options-invalid", "use --compare once per option key");
    const text = value.slice(at + 1);
    let study = text;
    if (text.startsWith("{")) {
      try { study = JSON.parse(text); } catch { refuse("options-invalid", "--compare requires valid JSON"); }
    }
    studies.set(ask.question, study);
  }
  const given = new Map();
  for (const value of raw) {
    let text = String(value);
    let asked = asks[0];
    if (keyed) {
      const at = text.indexOf("=");
      if (at === -1) refuse("options-invalid", `--option of record intent names its question: <category or number>=<label>: <why>, got ${JSON.stringify(text)}`);
      const key = text.slice(0, at).trim();
      text = text.slice(at + 1);
      asked = asks.find((entry) => entry.key === key);
      if (!asked) {
        refuse("options-invalid", asks.length === 0
          ? "record intent asks no question: --option goes with the --open-fact it answers"
          : `--option names ${JSON.stringify(key)}, which no --open-fact asks: name ${asks.map((entry) => entry.key).join(", ")}`);
      }
    } else {
      // user-decision has just one question. Accept its explicit index too.
      text = text.replace(/^[ \t]*1=/, "");
    }
    given.set(asked.question, [...(given.get(asked.question) || []), parseOption(text)]);
  }
  for (const question of studies.keys()) if (!given.has(question)) refuse("options-invalid", "--compare needs its options");
  const kept = new Map(previous?.options?.map((entry, i) => [entry.question, [entry, previous.comparisons?.[i] ?? null]]));
  const pairs = asks.flatMap(({ question }) => {
    const options = given.get(question);
    if (!options) return kept.has(question) ? [kept.get(question)] : [];
    if (options.length < OPTIONS_MIN || options.length > OPTIONS_MAX) {
      refuse("options-invalid", `${JSON.stringify(question)} has ${options.length} ${options.length === 1 ? "option" : "options"}: give it ${OPTIONS_MIN} to ${OPTIONS_MAX}`);
    }
    const labels = new Set();
    for (const { label } of options) {
      if (labels.has(label.toLowerCase())) refuse("options-invalid", `${JSON.stringify(question)} repeats the option ${JSON.stringify(label)}`);
      labels.add(label.toLowerCase());
    }
    const study = studies.get(question);
    if (!compareOptions(id, options, study)) refuse("options-invalid", "missing or invalid --compare for " + question + ": see idd/references/approvals.md");
    const old = kept.get(question)?.[1];
    if (old?.rows) {
      if (!study.rows) refuse("options-invalid", "a technical question still requires a comparison");
      const changed = ["label", "method"].some(k => old.rows[0][k] !== study.rows[0][k]);
      const known = new Set(old.rows.map(r => r.observed.trim().toLowerCase()));
      if (changed && (!study.revision || study.revision === old.revision || study.rows.every(r => known.has(r.observed.trim().toLowerCase())))) {
        refuse("options-invalid", "a change of winner needs new evidence and a revision explaining it");
      }
    }
    return [[{ question, options }, study]];
  });
  return { options: pairs.map(p => p[0]), comparisons: pairs.map(p => p[1]) };
}

// The questions of declared facts with the key --option names them by: the
// category (indexed when repeated), or the number of an open fact from 1, as next lists
// them.
function factKeys(facts) {
  if (Array.isArray(facts?.coverage)) return featureQuestions(facts.coverage);
  return (facts?.open || []).map((question, at) => ({ key: String(at + 1), question }));
}

// Puts the options of record intent on the open-facts entry its write opened
// (E1.158); without one they have no question to go with.
function attachOptions(next, facts, input, opened) {
  if (!input.options?.length && !input.compare?.length) return;
  const proposal = questionOptions(factKeys(facts), input, true);
  if (!opened) refuse("gate-not-open", "this record intent opens no open-facts question: the options of the questions already answered stay as they were");
  Object.assign(opened, proposal);
}

// The options the same intent gives again while open-facts waits for the
// user (E1.158): each question it names takes them in place of the ones it
// had, and the others keep theirs.
function replaceOptions(state, facts, input) {
  // The open entry takes them; a replay after the answer changes nothing.
  let index = state.gates.findIndex((gate) => gate.id === "open-facts" && gate.status === "open");
  const open = index !== -1;
  if (!open) index = state.gates.findLastIndex((gate) => gate.id === "open-facts");
  const gate = state.gates[index];
  const proposal = questionOptions(factKeys(facts), input, true, gate);
  if (gate && sameJson(proposal.options, gate.options) && sameJson(proposal.comparisons, gate.comparisons)) return unchanged(state);
  if (!open) refuse("gate-not-open", "open-facts is not open: the options of the questions already answered stay as they were");
  const next = structuredClone(state);
  Object.assign(next.gates[index], proposal);
  return { state: next, changed: true };
}

/**
 * Refuses a feature whose facts ask no category while its risk is high: a
 * public contract, persistent data or a security boundary among its signals
 * (E1.75), or the model's raise (E1.79). The write that records the facts
 * calls it once its plan is derived; `how` is the template of the categories
 * its project covers.
 */
function requireAskedRisk(state, how) {
  const risk = unaskedRisk(state);
  if (!risk) return;
  refuse("facts-undeclared", `${riskyFeature(risk)} must ask at least one category with --open-fact; cites and quotes cover the rest`, how);
}

// What the repeated intent of a recorded feature may change of its coverage.
// The UI categories it lacks join it, once the change touches a UI file
// (E1.117). A risk signal that joined after its cites leaves the question owed
// (E1.75), so it also turns cited categories into questions. A project fact
// that lost its backing may be replaced. Other categories stay as recorded.
function extendCoverage(state, input, risk) {
  const facts = factsFor(input);
  const stored = groupCoverage(state.facts.coverage);
  const given = groupCoverage(facts.coverage);
  const changed = [...new Set([...given.keys(), ...stored.keys()])].find((id) => {
    if (!stored.has(id)) return !UI_CATEGORY_IDS.includes(id);
    if (stored.get(id)[0].cite?.kind === "fact" && input.invalidFacts?.has(id) && given.has(id)) return false;
    if (risk && stored.get(id)[0].cite && given.get(id)?.[0].question) return false;
    return !sameJson(stored.get(id), given.get(id));
  });
  if (changed !== undefined) {
    refuse("intent-conflict", risk
      ? `change ${state.change} asks for ${risk.signal ?? `risk ${risk.level}`} by turning cited categories into --open-fact questions; the other categories keep their cites, and ${changed} does not`
      : `change ${state.change} already has a different resolved intent: its coverage only takes the UI categories it lacks, and ${changed} is not as recorded`);
  }
  const next = structuredClone(state);
  next.facts = facts;
  const asked = [...given.keys()].filter((id) => given.get(id)[0].question && !stored.get(id)?.[0].question);
  if (asked.length > 0) {
    // An open entry may have been shown without the new question.
    if (state.gates.some((gate) => gate.id === "open-facts" && gate.status === "open")) {
      refuse("open-facts-open", `the open facts already asked have no answer yet: resolve open-facts before ${asked.join(", ")} joins them`);
    }
    const reason = risk
      ? `${riskyFeature(risk)} asks at least one category`
      : asked.some((id) => input.invalidFacts?.has(id)) ? `replace invalid fact citations: ${asked.join(", ")}`
      : `the change touches a UI file: ${asked.join(", ")} joins the feature, and the questions already answered keep their answer`;
    const gate = { id: "open-facts", status: "open", reason };
    if (questionsOf(state.facts).length) gate.questions = asked.flatMap((id) => given.get(id).map((entry) => entry.question));
    next.gates.push(gate);
  }
  attachOptions(next, facts, input, asked.length > 0 ? next.gates.at(-1) : null);
  return { state: next, changed: true };
}

// The kinds a resolved intent may move to (E1.44, B9): only up, from docs to a
// refactor, a bug or a feature, and from a refactor to a bug or a feature. A bug
// and a feature hold the same rank but take each other's place (#491): a
// feature that becomes a bug adds repro-test, so it rises; a bug that becomes a
// feature withdraws it, so it opens kind-change for the user.
const KIND_RANK = Object.freeze({ docs: 0, refactor: 1, bug: 2, feature: 2 });

function raisesKind(from, to) {
  if (from === "feature" && to === "bug") return true;
  return Object.hasOwn(KIND_RANK, to) && KIND_RANK[to] > KIND_RANK[from];
}

function becomesFeature(from, to) {
  return from === "bug" && to === "feature";
}

// A raised intent replaces the intent and its open facts. The answers already
// given stay recorded, and only a question not asked before opens a new
// open-facts entry.
function raiseIntent(state, input) {
  if (state.gates.some((gate) => gate.id === KIND_CHANGE_GATE && gate.status === "open")) {
    refuse("kind-change-open", "the user has not answered kind-change yet: resolve it with their words before the intent changes again");
  }
  // A feature that came from a bug goes back once the user answered
  // kind-change, and drops the categories it asked and nobody answered.
  const reverting = state.intent.kind === "feature" && input.kind === "bug" && state.gates.some((gate) => gate.id === KIND_CHANGE_GATE);
  if (!reverting && state.gates.some((gate) => gate.id === "open-facts" && gate.status === "open")) {
    refuse("open-facts-open", "the open facts already asked have no answer yet: resolve open-facts before the intent changes");
  }
  validateResolvedIntent(input);
  const facts = factsFor(input);
  const asked = new Set(questionsOf(state.facts));
  const next = structuredClone(state);
  const requestedAt = state.intent.request != null ? state.intent.requested_at : input.recordedAt;
  next.intent = resolvedIntent({ ...input, requested_at: requestedAt });
  next.facts = facts;
  if (reverting) next.gates = next.gates.filter((gate) => !(gate.id === "open-facts" && gate.status === "open"));
  if (becomesFeature(state.intent.kind, input.kind)) {
    next.signals = next.signals.filter((signal) => signal.id !== "bug-fix");
    const repro = next.obligations.find((entry) => entry.id === "repro-test");
    if (repro?.status === "pending") {
      repro.status = "withdrawn";
      repro.withdrawn_reason = KIND_CHANGE_REASON;
    }
    next.gates.push({ id: KIND_CHANGE_GATE, status: "open", reason: "bug → feature: repro-test is withdrawn, so the user must approve the new kind" });
  }
  // A feature asks its categories as one recorded from scratch does (E1.53),
  // even a question answered for the lower kind.
  const asks = input.kind === "feature" ? questionsOf(facts).length > 0 : questionsOf(facts).some((question) => !asked.has(question));
  if (asks) next.gates.push({ id: "open-facts", status: "open" });
  attachOptions(next, facts, input, asks ? next.gates.at(-1) : null);
  return { state: next, changed: true };
}

function recordIntent(state, input = {}) {
  if (state) {
    requireOpen(state);
    if (!isIntentAmbiguous(state)) {
      const { request = state.intent.request, ...rest } = input;
      if (!input.ambiguous && (raisesKind(state.intent.kind, input.kind) || becomesFeature(state.intent.kind, input.kind))) {
        // The request holds the user's words that quotes come from (E1.53).
        if (state.intent.request != null && request !== state.intent.request) {
          refuse("intent-conflict", `change ${state.change} already has a different request; a raised kind keeps it`);
        }
        return raiseIntent(state, { ...rest, request });
      }
      const candidate = resolvedIntent({ ...rest, request, requested_at: state.intent.requested_at });
      const repeated = !input.ambiguous && sameJson(candidate, state.intent);
      // The same intent may give its questions their options again (E1.158).
      if (repeated && sameFacts(state, input)) return input.options?.length || input.compare?.length ? replaceOptions(state, state.facts, input) : unchanged(state);
      if (repeated && input.kind === "feature" && Array.isArray(state.facts?.coverage)) return extendCoverage(state, input, unaskedRisk(state));
      refuse("intent-conflict", `change ${state.change} already has a different resolved intent`);
    }
    if (input.ambiguous) {
      if (input.request != null && input.request !== state.intent.request) {
        refuse("intent-conflict", `change ${state.change} is already open with a different request`);
      }
      return unchanged(state);
    }
    // Resolving the ambiguous intent is the gate's resolution (REQ-idd-008).
    validateResolvedIntent(input);
    if (!input.answer || !input.source) {
      refuse("gate-answer-required", "resolving ambiguous-intent needs the user's answer and its source");
    }
    requireUserSource(input.source, "ambiguous-intent");
    const facts = factsFor(input);
    const next = structuredClone(state);
    next.intent = resolvedIntent({ ...input, request: state.intent.request, requested_at: state.intent.requested_at });
    const gate = next.gates.find((entry) => entry.id === "ambiguous-intent");
    gate.status = "resolved";
    gate.answer = input.answer;
    gate.source = input.source;
    if (input.recordedAt) gate.resolved_at = input.recordedAt;
    attachOptions(next, facts, input, applyFacts(next, facts));
    addSignal(next, { id: "always", reason: ALWAYS_REASON, source: "declaration" });
    return { state: next, changed: true };
  }

  if (typeof input.change !== "string" || !CHANGE_ID_PATTERN.test(input.change)) {
    refuse("invalid-change-id", `change id must be kebab-case, got ${JSON.stringify(input.change)}`);
  }
  const next = {
    schema: STATE_SCHEMA,
    change: input.change,
    mode: "idd",
    status: "open",
    intent: null,
    signals: [],
    obligations: [],
    gates: [],
    evidence: [],
  };
  // The commit the change starts from, so later diffs cover its whole work.
  if (input.base !== undefined) {
    if (input.base !== null && (typeof input.base !== "string" || input.base === "")) {
      refuse("invalid-base", "the change base must be a commit id or null");
    }
    next.base = input.base;
  }
  if (input.ambiguous) {
    requireText(input.request, "intent-incomplete", "an ambiguous intent must keep the original request");
    next.intent = { request: input.request, ...(input.recordedAt ? { requested_at: input.recordedAt } : {}), kind: null, summary: null, acceptance: null };
    next.gates.push({ id: "ambiguous-intent", status: "open" });
  } else {
    validateResolvedIntent(input);
    const facts = factsFor(input);
    next.intent = resolvedIntent({ ...input, requested_at: input.recordedAt });
    attachOptions(next, facts, input, applyFacts(next, facts));
    addSignal(next, { id: "always", reason: ALWAYS_REASON, source: "declaration" });
  }
  return { state: next, changed: true };
}

function requireGateSource(source) {
  if (!GATE_SOURCES.includes(source)) refuse("invalid-source", `gate source must be one of ${GATE_SOURCES.join(", ")}`);
}

// What only the user's answer settles refuses a delegated one (REQ-idd-030),
// and what the user answers in text refuses the dialog's (E1.82).
function requireUserSource(source, what) {
  if (source === DELEGATED_SOURCE) refuse("delegation-refused", `${what} takes only the user's answer: a delegated answer resolves only ${DELEGABLE_GATES.join(", ")}`);
  if (source === DIALOG_SOURCE) refuse("dialog-refused", `${what} takes the user's answer in text: the dialog of ospec-workflow-mod answers only record gate --resolve`);
  if (!USER_SOURCES.includes(source)) refuse("invalid-source", `the user's answer comes from one of ${USER_SOURCES.join(", ")}`);
}

// The dialog of the Claude Code mod ospec-workflow-mod records its answer
// with OSPEC_GATE_DIALOG=1 in the environment of its own ospec call, never in
// the session's (E1.82); `dialog` says whether the CLI verified the mark and signed answer.
function requireDialog(dialog) {
  if (dialog !== true) {
    refuse("dialog-refused", "only the dialog of the Claude Code mod ospec-workflow-mod records --source user-dialog, with a signed answer from the paired session on a protected host");
  }
}

function recordSignal(state, { id, reason, source } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no signal is derived while the intent is ambiguous");
  const signal = SIGNAL_BY_ID.get(id);
  if (!signal) refuse("unknown-signal", `unknown signal: ${id}`);
  requireText(reason, "reason-required", `signal ${id} needs a reason`);
  if (!SIGNAL_SOURCES.includes(source)) refuse("invalid-source", `signal source must be one of ${SIGNAL_SOURCES.join(", ")}`);

  if (state.signals.some((entry) => entry.id === id)) return unchanged(state);
  const next = structuredClone(state);
  addSignal(next, { id, reason, source });
  return { state: next, changed: true };
}

// What sustains a risk level, and how a level that never goes down is left.
function loweredRisk(change, risk) {
  if (risk.source === "signal") {
    return {
      cause: `signal ${risk.signal} (${risk.reason})`,
      how: `the level only rises: leave it at ${risk.level}; only ospec record retract --change ${change} --signal ${risk.signal} --reason "<why>" lowers what a signal gives, and the diff may make that the user's answer`,
    };
  }
  if (risk.source === "model") return { cause: `the model's raise (${risk.reason})`, how: `the level only rises, and a raise never goes down: leave it at ${risk.level}` };
  return { cause: risk.reason, how: `the level only rises: leave it at ${risk.level}` };
}

/**
 * Raises the risk level of a change (E1.79, REQ-idd-035): the model names
 * standard or high with its reason, kept as `risk_raise`. The level only
 * rises: the current level records nothing, and a lower one is refused with
 * what sustains the current one.
 */
function recordRisk(state, { level, reason } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "a change with an ambiguous intent has no risk level yet");
  if (!RAISED_RISK_LEVELS.includes(level)) {
    const named = `record risk names ${RAISED_RISK_LEVELS.join(" or ")}`;
    refuse("invalid-risk-level", level === RISK_LEVELS[0] ? `${level} is the lowest risk level, never a raise: ${named}` : `unknown risk level ${JSON.stringify(level)}: ${named}`);
  }
  requireText(reason, "reason-required", `raising the risk of ${state.change} needs a reason`);
  const current = riskOf(state);
  const rise = RISK_LEVELS.indexOf(level) - RISK_LEVELS.indexOf(current.level);
  if (rise === 0) return unchanged(state);
  if (rise < 0) {
    const { cause, how } = loweredRisk(state.change, current);
    refuse("risk-lowered", `the risk of ${state.change} is ${current.level}, from ${cause}; it never goes down to ${level}`, how);
  }
  const next = structuredClone(state);
  next.risk_raise = { level, reason };
  return { state: next, changed: true };
}

function recordGate(state, { id, action, reason, options, compare, answer, source, recordedAt, run, registered, turn, dialog, shown, showing } = {}) {
  requireOpen(state);
  if (!GATES.includes(id)) refuse("unknown-gate", `unknown gate: ${id}`);
  if (id === "ambiguous-intent") {
    refuse("gate-managed-by-intent", "ambiguous-intent is opened and resolved through record intent");
  }
  if (id === "open-facts" && action === "open") {
    refuse("gate-managed-by-intent", "open-facts is opened by the open facts of record intent");
  }
  if (id === KIND_CHANGE_GATE && action === "open") {
    refuse("gate-managed-by-intent", "kind-change is opened by record intent when a bug becomes a feature");
  }
  if (id === "review-limit" && action === "open") {
    refuse("gate-managed-by-review", "review-limit is opened by ospec check once the trust reviews of the change are used up");
  }
  if (id === "checks-changed" && action === "open") {
    refuse("gate-managed-by-check", "checks-changed is opened by ospec check when the checks in idd/config.yaml differ from the change's base");
  }
  if (id === "contract-removal" && action === "open") {
    refuse("gate-managed-by-check", "contract-removal is opened by ospec check when a refactor removes documentation lines that read like a contract");
  }
  if (id === BASE_GATE && action === "open") {
    refuse("gate-managed-by-base", "base-moved is opened by ospec record base, which reads the move from git");
  }
  if (id === ABANDON_GATE && action === "open") {
    refuse("gate-managed-by-abandon", "abandon is opened by ospec abandon, which takes the reason and the change that replaces this one");
  }
  // Only the agent's own question takes options here; the open facts take
  // theirs on record intent (E1.158).
  if ((options?.length || compare?.length) && !(action === "open" && id === USER_DECISION_GATE)) {
    refuse("options-invalid", id === "open-facts"
      ? 'the open facts take their options on record intent: --option <category or number>="<label>: <why>"'
      : `only record gate --gate ${USER_DECISION_GATE} --open takes --option: ${action === "open" ? `resolving ${id} approves what it asks` : "the answer names the option the user chose"}`);
  }
  // review-limit, checks-changed, contract-removal, irreversible-operation
  // and adr-amend-or-contradict repeat, one entry per authorized review
  // (REQ-idd-016), approved set of checks or of removed lines, set of
  // operations or impact raised after the answer (E1.69): the open entry is
  // the one to answer, else the latest.
  let index = state.gates.findIndex((gate) => gate.id === id && gate.status === "open");
  if (index === -1) index = state.gates.findLastIndex((gate) => gate.id === id);
  const existing = index === -1 ? null : state.gates[index];

  if (action === "open") {
    if (id === IRREVERSIBLE_GATE) return openIrreversible(state, reason);
    if (id === USER_DECISION_GATE) return openUserDecision(state, reason, { options, compare });
    if (existing) return unchanged(state);
    const next = structuredClone(state);
    const gate = { id, status: "open" };
    if (reason != null) {
      requireText(reason, "reason-required", `gate ${id} reason must be text`);
      gate.reason = reason;
    }
    next.gates.push(gate);
    return { state: next, changed: true };
  }

  if (action === "resolve") {
    if (source === DELEGATED_SOURCE) return resolveDelegated(state, index, { id, answer, run, registered, turn, recordedAt });
    if (!answer || !source) refuse("gate-answer-required", `resolving ${id} needs the user's answer and its source`);
    requireGateSource(source);
    if (source === DIALOG_SOURCE) requireDialog(dialog);
    if (!existing) refuse("gate-not-open", `gate ${id} is not open`);
    if (existing.status === "resolved") {
      // An answer the turn fence recorded user-unverified keeps the source it
      // was declared with (E1.49).
      const declared = existing.declared_source ?? existing.source;
      if (existing.answer === answer && declared === source) return unchanged(state);
      refuse("gate-conflict", existing.answer === answer
        ? `gate ${id} is already resolved with the same answer from source ${declared}`
        : `gate ${id} is already resolved with a different answer`);
    }
    if (OPTION_GATES.includes(id)) requireNamedOption(state, existing, answer);
    // The dialog's answer approves what the dialog showed: the record names it
    // (`shown`), and `showing` gives what next shows of the gate now, in the
    // same locked write, so a change in between widens nothing (E1.82).
    if (source === DIALOG_SOURCE && (typeof shown !== "string" || typeof showing !== "function" || shown !== showing(existing))) {
      refuse("gate-changed", `gate ${id} is not what the dialog showed: its question, reason, questions, options or replacement changed since, or the record names nothing it showed`);
    }
    const next = structuredClone(state);
    const gate = next.gates[index];
    gate.status = "resolved";
    gate.answer = answer;
    gate.source = source;
    // Conserva la tanda antes de que otra ampliación añada preguntas.
    if (id === "open-facts" && state.facts?.coverage) {
      const questions = gateQuestions(state, existing);
      // Antes de E1.167 dos categorías podían usar el mismo texto.
      if (new Set(questions).size === questions.length) gate.questions = questions;
    }
    if (recordedAt) gate.resolved_at = recordedAt;
    if (id === BASE_GATE) moveBase(next, gate, recordedAt);
    if (id === ABANDON_GATE) abandonChange(next, gate, recordedAt);
    return { state: next, changed: true };
  }

  return refuse("invalid-action", `gate action must be open or resolve, got ${JSON.stringify(action)}`);
}

// A delegated answer (REQ-idd-030): the conductor of the automatic run `run`
// resolves a delegable gate with the option the model recommended for each
// question, after the session's turn ended, so the model never answers its
// own question. The CLI writes the answer, and keeps it as `recommendations`,
// which the CLI of an earlier version reads too; a replay by the same run
// changes nothing. `registered` says whether the run is recorded as running
// in .ospec/auto (REQ-idd-031).
function resolveDelegated(state, index, { id, answer, run, registered, turn, recordedAt }) {
  const refused = (cause) => refuse("delegation-refused", cause);
  if (answer !== undefined) refused("a delegated answer is written from the recommended options: pass no --answer");
  if (!DELEGABLE_GATES.includes(id)) refused(`gate ${id} takes only the user's answer: a delegated answer resolves only ${DELEGABLE_GATES.join(", ")}`);
  if (run === undefined || run === "") refused("a delegated answer is recorded only inside an automatic run: OSPEC_AUTO_RUN is not set");
  if (!isAutoRunId(run)) refused(`OSPEC_AUTO_RUN must name the run as a kebab-case id of at most 64 characters, got ${JSON.stringify(run)}`);
  if (registered !== true) refused(`the automatic run ${run} is not registered as running in .ospec/auto: only the conductor of a running ospec auto run answers`);
  const existing = index === -1 ? null : state.gates[index];
  if (!existing) refuse("gate-not-open", `gate ${id} is not open`);
  if (existing.status === "resolved") {
    if (existing.source === DELEGATED_SOURCE && existing.run === run) return unchanged(state);
    refuse("gate-conflict", `gate ${id} is already resolved from source ${existing.declared_source ?? existing.source}`);
  }
  // The recommended option of each question is its first, with its why
  // (E1.158).
  const questions = gateQuestions(state, existing);
  const recommended = new Map(assessedOptions(state, existing).map(({ question, options }) => [question, optionText(options[0])]));
  const missing = questions.flatMap((question, at) => (recommended.has(question) ? [] : [at + 1]));
  if (missing.length > 0) {
    refused(`${missing.length === 1 ? "question" : "questions"} ${missing.join(", ")} of ${id} ${missing.length === 1 ? "has" : "have"} no options: only the user answers ${missing.length === 1 ? "it" : "them"}`);
  }
  if (turn === null || turn === undefined) refused("no turn count in .ospec/turns: no end-of-turn hook ran in this workspace, so no turn end separates the question from its answer");
  if (!Object.hasOwn(existing, "opened_turn")) refused(`gate ${id} keeps no turn of its opening, so no turn end can separate the question from its answer`);
  if (turn === (existing.opened_turn ?? 0)) refused(`no turn ended since gate ${id} opened: the automatic run answers once the session's turn ends`);
  const next = structuredClone(state);
  const gate = next.gates[index];
  gate.recommendations = questions.map((question) => ({ question, answer: recommended.get(question) }));
  gate.status = "resolved";
  gate.answer = questions.map((question) => `${question} → ${recommended.get(question)}`).join("\n");
  gate.source = DELEGATED_SOURCE;
  gate.run = run;
  if (recordedAt) gate.resolved_at = recordedAt;
  return { state: next, changed: true };
}

// The user's answer to base-moved moves the base (REQ-idd-014): the commits in
// between leave the diff of the change. checks-pass goes back to pending, so
// the change closes only after an ospec check that reads the new diff.
function moveBase(state, gate, recordedAt) {
  requireText(recordedAt, "evidence-time-required", "a move of the base needs its time");
  state.base = gate.to;
  state.base_moves = [...(state.base_moves || []), { from: gate.from, to: gate.to, reason: gate.reason, moved_at: recordedAt }];
  const checks = state.obligations.find((entry) => entry.id === "checks-pass" && entry.status === "satisfied");
  if (checks) Object.assign(checks, { status: "pending", evidence: [] });
}

// The user's answer to abandon ends the change (REQ-idd-028): it keeps its
// obligations, gates and evidence as they were and is archived as abandoned.
function abandonChange(state, gate, recordedAt) {
  requireText(recordedAt, "evidence-time-required", "abandoning a change needs its time");
  state.status = "abandoned";
  state.abandoned = { at: recordedAt, reason: gate.reason, ...(gate.superseded_by ? { superseded_by: gate.superseded_by } : {}) };
}

// Asks the user to abandon the change (REQ-idd-028): nothing is archived
// until the user answers the abandon gate. `supersededBy` names the change
// that replaces it, which `ospec abandon` found open or archived
// (`supersededKnown`). Another reason or replacement replaces the question
// still asked, and `cancel` withdraws it.
function recordAbandon(state, { reason, supersededBy, supersededKnown = false, cancel = false } = {}) {
  requireOpen(state);
  const index = state.gates.findIndex((gate) => gate.id === ABANDON_GATE && gate.status === "open");
  if (cancel) {
    if (index === -1) refuse("gate-not-open", "no abandon waits for the user's answer");
    const next = structuredClone(state);
    next.gates.splice(index, 1);
    return { state: next, changed: true };
  }
  requireText(reason, "reason-required", "abandoning a change needs the reason");
  const gate = { id: ABANDON_GATE, status: "open", reason: reason.trim() };
  if (supersededBy !== undefined) {
    if (typeof supersededBy !== "string" || !CHANGE_ID_PATTERN.test(supersededBy)) {
      refuse("superseded-by-invalid", `--superseded-by takes a kebab-case change id, got ${JSON.stringify(supersededBy)}`);
    }
    if (supersededBy === state.change) refuse("superseded-by-self", `change ${state.change} cannot be replaced by itself`);
    if (!supersededKnown) refuse("superseded-by-unknown", `no change ${supersededBy} under idd/ or idd/archive`);
    gate.superseded_by = supersededBy;
  }
  const next = structuredClone(state);
  if (index === -1) {
    next.gates.push(gate);
  } else {
    if (sameJson({ ...state.gates[index], opened_turn: undefined }, gate)) return unchanged(state);
    // The question changed, so it is asked again from this turn.
    next.gates.splice(index, 1, gate);
  }
  return { state: next, changed: true };
}

// Asks the user to move the base of the change to the descendant commit `to`
// (REQ-idd-014), which `ospec record base` read from git with the commits,
// the paths and the archived changes in between: nothing moves until the
// user answers base-moved. A new target replaces the one still asked, and
// `cancel` withdraws the question.
function recordBase(state, { to, reason, commits, paths, archived, cancel = false } = {}) {
  requireOpen(state);
  const index = state.gates.findIndex((gate) => gate.id === BASE_GATE && gate.status === "open");
  if (cancel) {
    if (index === -1) refuse("gate-not-open", "no move of the base waits for the user's answer");
    const next = structuredClone(state);
    next.gates.splice(index, 1);
    return { state: next, changed: true };
  }
  if (state.base == null) refuse("base-missing", `change ${state.change} has no base commit to move`);
  requireText(reason, "reason-required", "moving the base needs the reason");
  if (to === state.base) return unchanged(state);
  const gate = { id: BASE_GATE, status: "open", reason, from: state.base, to, commits, paths, archived };
  const next = structuredClone(state);
  if (index === -1) {
    next.gates.push(gate);
  } else {
    if (sameJson({ ...state.gates[index], opened_turn: undefined }, gate)) return unchanged(state);
    // The question changed, so it is asked again from this turn.
    next.gates.splice(index, 1, gate);
  }
  return { state: next, changed: true };
}

// The operation a reason of irreversible-operation names: the reason without
// the prefix the derivation gives it.
function operationOf(reason) {
  return reason.startsWith(IRREVERSIBLE_PREFIX) ? reason.slice(IRREVERSIBLE_PREFIX.length) : reason;
}

// The operations an irreversible-operation entry asks about; an entry recorded
// before they were listed asks about the operation of its reason.
function gateOperations(gate) {
  if (gate.operations) return gate.operations;
  return gate.reason == null ? [] : [operationOf(gate.reason)];
}

// irreversible-operation asks about each operation once (REQ-idd-008): its
// answer approves only the operations its entry lists. An operation no entry
// lists joins the open entry, which is asked again with all of them, or opens
// a new one. Without a reason the operation is unnamed: an open entry already
// asks, and an unnamed entry asked about it before.
function openIrreversible(state, reason) {
  const entries = state.gates.filter((gate) => gate.id === IRREVERSIBLE_GATE);
  const open = entries.find((gate) => gate.status === "open");
  const next = structuredClone(state);
  if (reason == null) {
    if (open || entries.some((gate) => gate.reason == null)) return unchanged(state);
    next.gates.push({ id: IRREVERSIBLE_GATE, status: "open" });
    return { state: next, changed: true };
  }
  requireText(reason, "reason-required", `gate ${IRREVERSIBLE_GATE} reason must be text`);
  const operation = operationOf(reason);
  requireText(operation, "reason-required", `gate ${IRREVERSIBLE_GATE} reason must name the operation`);
  if (entries.some((gate) => gateOperations(gate).includes(operation))) return unchanged(state);
  if (open) {
    const gate = next.gates[state.gates.indexOf(open)];
    gate.operations = [...gateOperations(open), operation];
    gate.reason = `${IRREVERSIBLE_PREFIX}${gate.operations.join("; ")}`;
  } else {
    next.gates.push({ id: IRREVERSIBLE_GATE, status: "open", reason, operations: [operation] });
  }
  return { state: next, changed: true };
}

// user-decision asks the user one question no other gate asks (E1.112), its
// reason, with its options when given (E1.158): an open one asked again
// changes nothing but the options it gives again, another question waits
// until the user answers it, and an answered one opens a new entry.
function openUserDecision(state, reason, raw) {
  requireText(reason, "reason-required", `gate ${USER_DECISION_GATE} needs the question it asks the user, as --reason`);
  const index = state.gates.findIndex((gate) => gate.id === USER_DECISION_GATE && gate.status === "open");
  const proposal = raw.options?.length || raw.compare?.length ? questionOptions([{ question: reason }], raw, false, state.gates[index]) : null;
  if (index !== -1) {
    const open = state.gates[index];
    if (open.reason !== reason) refuse("gate-open", `gate ${USER_DECISION_GATE} already waits for the user's answer to: ${open.reason}`);
    if (!proposal || (sameJson(proposal.options, open.options) && sameJson(proposal.comparisons, open.comparisons))) return unchanged(state);
    const next = structuredClone(state);
    Object.assign(next.gates[index], proposal);
    return { state: next, changed: true };
  }
  const next = structuredClone(state);
  next.gates.push({ id: USER_DECISION_GATE, status: "open", reason, ...proposal });
  return { state: next, changed: true };
}

// The words and phrases that only say yes or no (E1.158), compared without
// case, accents or punctuation; an answer made of them alone says nothing
// else, such as «sí, claro» or «vale, adelante».
const BARE_ANSWERS = ["de acuerdo", "yes", "y", "no", "n", "si", "ok", "okay", "okey", "vale", "claro", "dale", "venga", "adelante", "perfecto", "correcto", "sure", "yep", "yeah", "nope"];
const BARE_PHRASE = new RegExp(`^(?:${BARE_ANSWERS.join("|")})(?: (?:${BARE_ANSWERS.join("|")}))*$`);

// Its words without case, accents or punctuation, one space apart.
function bareWord(text) {
  return String(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
}

// A question with options takes one of them or the user's own words, never a
// bare yes or no that none of its options says (E1.158): neither as the whole
// answer nor as the answer of one of its `<question> → <answer>` lines.
function requireNamedOption(state, gate, answer) {
  const asked = currentOptions(state, gate);
  if (asked.length === 0) return;
  const bare = (text, entries) => {
    const word = bareWord(text);
    return BARE_PHRASE.test(word) && entries.some(({ options }) => !options.some(({ label }) => bareWord(label) === word)) ? word : null;
  };
  const whole = bare(answer, asked);
  if (whole !== null) refuse("bare-yes-no", `gate ${gate.id} asks questions with options, and a bare ${JSON.stringify(whole)} names none of them`);
  // Each question so answered is named, so the agent asks again only those.
  const byQuestion = new Map(asked.map((entry) => [entry.question, entry]));
  const named = [];
  for (const line of String(answer).split(/\r?\n/)) {
    const at = line.indexOf(" → ");
    const entry = at === -1 ? undefined : byQuestion.get(line.slice(0, at).trim());
    const word = entry ? bare(line.slice(at + 3), [entry]) : null;
    if (word !== null) named.push(`a bare ${JSON.stringify(word)} to ${JSON.stringify(entry.question)}`);
  }
  if (named.length > 0) refuse("bare-yes-no", `gate ${gate.id} asks questions with options, and ${named.join(" and ")} ${named.length === 1 ? "names none of its options" : "name none of their options"}`);
}

function recordWithdraw(state, { obligation: obligationId, reason } = {}) {
  requireOpen(state);
  requireText(reason, "reason-required", `withdrawing ${obligationId} needs a reason`);
  const obligation = state.obligations.find((entry) => entry.id === obligationId);
  if (!obligation) refuse("unknown-obligation", `change ${state.change} has no obligation ${obligationId}`);
  if (obligation.status === "satisfied") refuse("obligation-satisfied", `obligation ${obligationId} is already satisfied`);
  if (obligation.status === "withdrawn") {
    if (obligation.withdrawn_reason === reason) return unchanged(state);
    refuse("withdraw-conflict", `obligation ${obligationId} was withdrawn with a different reason`);
  }
  const allowed = canWithdraw(state, obligationId);
  if (!allowed.ok) refuse("withdraw-refused", allowed.reason);

  const next = structuredClone(state);
  const target = next.obligations.find((entry) => entry.id === obligationId);
  target.status = "withdrawn";
  target.withdrawn_reason = reason;
  return { state: next, changed: true };
}

// Reopens each obligation an active signal derives that a hand edit removed or
// withdrew (B2), as a returning signal does (REQ-idd-006): `ospec check` runs
// it, so the change gets out of the state close refuses.
function reopenDerived(state) {
  requireOpen(state);
  const gaps = signalGaps(state);
  if (gaps.length === 0) return unchanged(state);
  const next = structuredClone(state);
  for (const { obligation: id, signal } of gaps) {
    const target = next.obligations.find((entry) => entry.id === id);
    if (!target) {
      next.obligations.push({ id, signal, status: "pending", evidence: [] });
      continue;
    }
    Object.assign(target, { signal, status: "pending", evidence: [] });
    delete target.withdrawn_reason;
  }
  return { state: next, changed: true };
}

function sortedUnion(left, right) {
  return [...new Set([...left, ...right])].sort();
}

// Records the plan `ospec signals` was told about (E1.11). A later declaration
// widens it: paths and operations accumulate, the work units keep the largest
// count and a declared decision stays declared, so nothing planned is dropped.
// The texts of the decisions (E4.16) accumulate in the order declared, each
// once, compared without the spaces at their ends.
function recordPlan(state, { paths = [], workUnits = 1, nonObviousDecision = false, operations = [], decisions = [] } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no plan is declared while the intent is ambiguous");
  if (!Number.isInteger(workUnits) || workUnits < 1) refuse("invalid-plan", "work units must be a positive integer");
  const texts = decisions.map((text) => String(text).trim());
  if (texts.some((text) => text === "")) refuse("invalid-plan", "a decision needs its text");
  const previous = state.plan || { paths: [], work_units: 1, decision: false, operations: [] };
  const plan = {
    paths: sortedUnion(previous.paths, paths.map(normalizePath)),
    work_units: Math.max(previous.work_units, workUnits),
    decision: previous.decision || nonObviousDecision === true || texts.length > 0,
    operations: sortedUnion(previous.operations, operations.map(String)),
  };
  const kept = [...new Set([...(previous.decisions || []), ...texts])];
  if (kept.length > 0) plan.decisions = kept;
  if (state.plan && sameJson(plan, state.plan)) return unchanged(state);
  return { state: { ...structuredClone(state), plan }, changed: true };
}

// Retracts a signal the diff does not confirm (E1.11): the signal leaves the
// active list, its pending obligation is withdrawn with the reason and the
// retraction stays recorded. A signal from the diff qualifies once the diff no
// longer derives it (#418). `confirmedBy` is the reason the current diff
// derives the signal, or null; idd-workspace.js reads the diff. A later
// diff or declaration that derives the signal again reopens its obligation
// (REQ-idd-006). With the user's `answer`, persistent-data (#416) or
// security-boundary (E1.50) that only the content of the diff derives, and
// public-contract from contract lines (E1.58) or paths (#496), is retracted
// too (`answerable`), with the `hits` the answer covers; the derivation keeps
// it out while the diff holds no other. `refusedBecause` says why the diff
// still refuses the answer.
function recordRetract(state, { id, reason, confirmedBy = null, answerable = false, hits = [], refusedBecause = null, answer, source, recordedAt } = {}) {
  requireOpen(state);
  if (!SIGNAL_BY_ID.has(id)) refuse("unknown-signal", `unknown signal: ${id}`);
  if (!RETRACTABLE_SIGNALS.includes(id)) {
    refuse("signal-not-retractable", `signal ${id} derives from the intent or the project configuration; only ${RETRACTABLE_SIGNALS.join(", ")} can be retracted`);
  }
  requireText(reason, "reason-required", `retracting ${id} needs a reason`);
  const answered = answer !== undefined || source !== undefined;
  if (answered) {
    if (!answer || !source) refuse("gate-answer-required", `retracting ${id} with the user's answer needs the answer and its source`);
    requireUserSource(source, `the retraction of ${id}`);
  }
  const signal = state.signals.find((entry) => entry.id === id);
  if (!signal) {
    const last = (state.retracted || []).findLast((entry) => entry.id === id);
    if (!last) refuse("signal-not-recorded", `change ${state.change} has no signal ${id}`);
    // The turn fence keeps the declared source of an answer it recorded user-unverified (E1.49).
    if (last.retract_reason === reason && last.answer === answer && (last.declared_source ?? last.answer_source) === source) return unchanged(state);
    refuse("retract-conflict", `signal ${id} was retracted with a different reason`);
  }
  if (answered) {
    if (!answerable || hits.length === 0 || !ANSWER_CONFIRMS[id]) {
      const why = refusedBecause ?? (confirmedBy ? `the diff derives it: ${confirmedBy}` : "the diff does not derive it; retract it without an answer");
      const signals = `${ANSWER_RETRACTABLE_SIGNALS.slice(0, -1).join(", ")} or ${ANSWER_RETRACTABLE_SIGNALS.at(-1)}`;
      refuse("retract-answer-refused", `only ${signals} that the content of the diff alone derives, or public-contract from paths outside a contract document, is retracted with the user's answer; ${why}`);
    }
  } else {
    const how = answerable && ANSWER_CONFIRMS[id] ? `if the user confirms ${ANSWER_CONFIRMS[id]}, add --answer "<their words>" --source user` : undefined;
    if (confirmedBy) refuse("signal-confirmed-by-diff", `the diff confirms signal ${id}: ${confirmedBy}`, how);
  }
  const obligationId = SIGNAL_BY_ID.get(id).obligation;
  const obligation = state.obligations.find((entry) => entry.id === obligationId);
  if (obligation?.status === "satisfied") refuse("obligation-satisfied", `obligation ${obligationId} of signal ${id} is already satisfied`);

  const next = structuredClone(state);
  next.signals = next.signals.filter((entry) => entry.id !== id);
  const entry = { id, reason: signal.reason, source: signal.source, retract_reason: reason };
  if (answered) Object.assign(entry, { confirmed_by: confirmedBy, hits: [...hits], answer, answer_source: source, ...(recordedAt ? { resolved_at: recordedAt } : {}) });
  next.retracted = [...(next.retracted || []), entry];
  const target = next.obligations.find((entry) => entry.id === obligationId);
  if (target && target.status === "pending") {
    target.status = "withdrawn";
    target.withdrawn_reason = reason;
  }
  return { state: next, changed: true };
}

function referenceLabel({ kind, id }) {
  return kind === "adr" ? `ADR ${id}` : `scenario ${id}`;
}

// Records the architecture references `ospec signals` was told the change
// touches (E3.1), each still without its impact. A reference already recorded
// keeps its impact; a new one reopens a settled declaration, which no longer
// covers every reference.
function recordReferences(state, refs = []) {
  requireOpen(state);
  const missing = refs.filter((ref) => !(state.impacts || []).some((entry) => entry.kind === ref.kind && entry.id === ref.id));
  if (missing.length === 0) return unchanged(state);
  const next = structuredClone(state);
  next.impacts = [...(next.impacts || []), ...missing.map(({ kind, id }) => ({ kind, id, impact: null }))];
  reopenDeclaration(next);
  return { state: next, changed: true };
}

// A satisfied adr-impact-declaration covers the impacts it was settled with.
function reopenDeclaration(next) {
  const declaration = next.obligations.find((entry) => entry.id === "adr-impact-declaration");
  if (declaration?.status === "satisfied") {
    declaration.status = "pending";
    declaration.evidence = [];
  }
}

function requireRecordPath(record) {
  requireText(record, "invalid-record", "--record needs the path of the new ADR");
  const file = normalizePath(record);
  if (!file.startsWith(`${DECISIONS_ROOT}/`) || !file.endsWith(".md") || file.split("/").includes("..")) {
    refuse("invalid-record", `the new ADR must be a .md file under ${DECISIONS_ROOT}/, got ${record}`);
  }
  return file;
}

// An amendment, a supersession or a contradiction is the user's decision
// (REQ-idd-008): it opens adr-amend-or-contradict, or adds its reason while
// the gate is still open. Once the user answered, a new one is refused, so
// no departure from an ADR passes without being asked; an impact raised then
// (E1.69) opens the gate again, in another entry, since the user answered
// while it was declared lower.
function openImpactGate(next, reason, { raised = false } = {}) {
  const gates = next.gates.filter((entry) => entry.id === IMPACT_GATE);
  const open = gates.find((entry) => entry.status === "open");
  if (open) open.reason = open.reason ? `${open.reason}; ${reason}` : reason;
  else if (gates.length === 0 || raised) next.gates.push({ id: IMPACT_GATE, status: "open", reason });
  else refuse("gate-resolved", `${IMPACT_GATE} is already resolved (${gates.at(-1).answer}); declare every amendment before the user answers`);
}

// An impact is only raised (E1.69): from none to conforms, and from either to
// an amendment, a supersession or a contradiction.
function impactRank(impact) {
  return GATED_IMPACTS.includes(impact) ? 2 : IMPACTS.indexOf(impact);
}

/**
 * Declares the impact of a change on one declared architecture reference
 * (E3.1, REQ-idd-005): none, conforms, amends, supersedes or contradicts, with
 * its reason. An impact is declared once; afterwards it can only be raised,
 * keeping what it replaces in `previous` (E1.69), and the new ADR that amends
 * or supersedes an ADR can be attached with `record`.
 */
function recordImpact(state, { kind, id, impact, reason, record } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no impact is declared while the intent is ambiguous");
  if (!REFERENCE_KINDS.includes(kind) || typeof id !== "string" || id === "") {
    refuse("invalid-reference", "record impact needs --adr <id> or --quality <id>");
  }
  const label = referenceLabel({ kind, id });
  const entry = (state.impacts || []).find((item) => item.kind === kind && item.id === id);
  if (!entry) {
    refuse("reference-not-declared", `${label} is not declared: run ospec signals --change ${state.change} --${kind === "adr" ? "adr" : "quality"} ${id}`);
  }
  const file = record == null ? undefined : requireRecordPath(record);
  const canRecord = (value) => kind === "adr" && RECORDED_IMPACTS.includes(value);

  if (impact == null) {
    if (file === undefined) refuse("impact-required", "record impact needs --impact <value>, or --record to attach the new ADR");
    if (entry.impact == null) refuse("impact-required", `declare the impact of ${label} before attaching its new ADR`);
  } else {
    if (!IMPACTS.includes(impact)) refuse("invalid-impact", `impact must be one of ${IMPACTS.join(", ")}, got ${impact}`);
    requireText(reason, "reason-required", `the impact on ${label} needs a reason`);
    if (entry.impact != null && entry.impact !== impact && impactRank(impact) <= impactRank(entry.impact)) {
      refuse("impact-conflict", `${label} is already declared as ${entry.impact}: ${entry.reason}; an impact is only raised, from none or conforms`);
    }
    if (entry.impact === impact && entry.reason !== reason) {
      refuse("impact-conflict", `${label} is already declared as ${entry.impact}: ${entry.reason}`);
    }
  }
  const raised = impact != null && entry.impact != null && entry.impact !== impact;
  const value = impact ?? entry.impact;
  if (file !== undefined && !canRecord(value)) {
    refuse("invalid-record", `only an ADR amended or superseded names its new ADR; ${label} is ${value}`);
  }
  if (file !== undefined && entry.record !== undefined && entry.record !== file) {
    refuse("impact-conflict", `${label} already names its new ADR ${entry.record}`);
  }
  if (entry.impact != null && !raised && (file === undefined || entry.record === file)) return unchanged(state);

  const next = structuredClone(state);
  const target = next.impacts.find((item) => item.kind === kind && item.id === id);
  if (target.impact == null || raised) {
    if (raised) {
      target.previous = [...(target.previous || []), { impact: target.impact, reason: target.reason }];
      reopenDeclaration(next);
    }
    target.impact = impact;
    target.reason = reason;
    if (GATED_IMPACTS.includes(impact)) openImpactGate(next, `${label} ${impact}: ${reason}`, { raised });
  }
  if (file !== undefined) target.record = file;
  return { state: next, changed: true };
}

// Records the manual evidence of a fitness function no command checks (E3.3,
// REQ-idd-022). `manual` says whether the reference is a manual item of the
// change, as the CLI read it from the base. The evidence is kept for the
// record and never satisfies an obligation (ADR-0005).
function recordAttestation(state, { kind, id, evidence, recordedAt, manual } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no fitness evidence is recorded while the intent is ambiguous");
  if (!REFERENCE_KINDS.includes(kind) || typeof id !== "string" || id === "") {
    refuse("invalid-reference", "record fitness needs --adr <id> or --quality <id>");
  }
  const label = referenceLabel({ kind, id });
  requireText(evidence, "evidence-required", `the fitness evidence of ${label} needs --evidence <text>`);
  if (!manual) refuse("not-manual-fitness", `${label} has no manual fitness function in change ${state.change}: only one without an executable check takes manual evidence`);
  const existing = (state.attestations || []).find((item) => item.kind === kind && item.id === id);
  if (existing) {
    if (existing.evidence === evidence) return unchanged(state);
    refuse("attestation-conflict", `${label} already has its fitness evidence: ${existing.evidence}`);
  }
  const next = structuredClone(state);
  next.attestations = [...(next.attestations || []), { kind, id, evidence, recorded_at: recordedAt }];
  return { state: next, changed: true };
}

// Library-only until E1.4 wires it to the commands that produce evidence
// (REQ-idd-007): the CLI never lets the model assert evidence.
function recordEvidence(state, { id, kind, obligation: obligationId, recordedAt, detail } = {}) {
  requireOpen(state);
  requireText(id, "evidence-id-required", "evidence needs an id");
  const obligation = state.obligations.find((entry) => entry.id === obligationId);
  if (!obligation) refuse("unknown-obligation", `change ${state.change} has no obligation ${obligationId}`);
  const expectedKind = OBLIGATION_BY_ID.get(obligationId).evidence;
  if (kind !== expectedKind) refuse("evidence-kind-mismatch", `${obligationId} needs ${expectedKind} evidence, got ${kind}`);
  requireText(recordedAt, "evidence-time-required", `evidence ${id} needs recorded_at`);

  const entry = { id, kind, obligation: obligationId, recorded_at: recordedAt };
  if (detail !== undefined) entry.detail = detail;
  const existing = state.evidence.find((item) => item.id === id);
  if (existing) {
    if (sameJson(existing, entry)) return unchanged(state);
    refuse("evidence-conflict", `evidence ${id} is already recorded with different content`);
  }
  if (obligation.status === "withdrawn") refuse("obligation-withdrawn", `obligation ${obligationId} is withdrawn`);

  const next = structuredClone(state);
  next.evidence.push(entry);
  const target = next.obligations.find((item) => item.id === obligationId);
  target.status = "satisfied";
  target.evidence = [...target.evidence, id];
  return { state: next, changed: true };
}

function recordAssumption(state, { text } = {}) {
  requireOpen(state);
  requireText(text, "assumption-required", "an assumption needs text");
  const assumptions = state.assumptions || [];
  if (assumptions.includes(text)) return unchanged(state);
  return { state: { ...structuredClone(state), assumptions: [...assumptions, text] }, changed: true };
}

// The line the change publishes in the changelog (#512), in place of the
// summary of its intent, which stays as recorded. The last one replaces the
// one before, and `clear` returns to the summary.
function recordChangelog(state, { line, clear = false } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no changelog line is declared while the intent is ambiguous");
  if (clear) {
    if (!("changelog_line" in state)) return unchanged(state);
    const next = structuredClone(state);
    delete next.changelog_line;
    return { state: next, changed: true };
  }
  requireText(line, "changelog-line-required", "a changelog line needs text");
  const folded = foldLine(line);
  if (state.changelog_line === folded) return unchanged(state);
  return { state: { ...structuredClone(state), changelog_line: folded }, changed: true };
}

// The types of a Conventional Commits subject, those of commitlint's
// conventional configuration; the scope and the `!` are optional.
const COMMIT_TYPES = Object.freeze(["build", "chore", "ci", "docs", "feat", "fix", "perf", "refactor", "revert", "style", "test"]);
const COMMIT_SUBJECT = new RegExp(`^(?:${COMMIT_TYPES.join("|")})(?:\\([^()\\s]+\\))?!?: \\S`);

// The commit message of the change (E1.140), which `ospec auto` commits the
// closed change with and close returns: a subject of one Conventional Commits
// line and an optional body, its line breaks as LF and without blank lines at
// either end. Neither may credit an AI model or tool, by the rule of the
// commit-msg hook. The last one replaces the one before, and `clear` removes it.
function recordCommitMessage(state, { subject, body, clear = false } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no commit message is declared while the intent is ambiguous");
  if (clear) {
    if (!("commit_message" in state)) return unchanged(state);
    const next = structuredClone(state);
    delete next.commit_message;
    return { state: next, changed: true };
  }
  requireText(subject, "commit-subject-required", "a commit message needs a subject");
  const line = subject.trim();
  if (/[\r\n]/.test(line) || !COMMIT_SUBJECT.test(line)) {
    refuse("commit-subject-invalid", `the subject ${JSON.stringify(line)} is not one line of the form <type>(<scope>): <summary>, with a type among ${COMMIT_TYPES.join(", ")}`);
  }
  const text = typeof body === "string" ? body.replace(/\r\n?/g, "\n").replace(/^(?:[ \t]*\n)+/, "").trimEnd() : "";
  const credited = findAttribution(text ? `${line}\n${text}` : line);
  if (credited !== null) refuse("commit-message-attribution", `the commit message credits an AI model or tool in the line ${JSON.stringify(credited)}`);
  const message = text ? { subject: line, body: text } : { subject: line };
  if (sameJson(state.commit_message, message)) return unchanged(state);
  return { state: { ...structuredClone(state), commit_message: message }, changed: true };
}

// What refuses a follow-up of `of` (#513), read from the project in `target`:
// whether a changelog is declared, the archived state of `of` and whether its
// entry is still under ## [Unreleased].
function requireCompletable(of, target = {}) {
  if (!target.changelog) {
    refuse("completes-without-changelog", "the project declares no delivery.changelog, so a follow-up has no entry to leave out");
  }
  if (!target.archived) refuse("completes-unknown", `no closed change ${of} under idd/archive`);
  if (target.archived.completes) {
    refuse("completes-follow-up", `change ${of} is itself a follow-up of ${target.archived.completes}, so it has no entry of its own: name ${target.archived.completes}`);
  }
  if (!target.unreleased) {
    refuse("completes-released", `the entry of ${of} is no longer under [Unreleased] of ${target.changelog}: a version holds it, or it was removed`);
  }
}

// The closed change this one completes (#513): a follow-up passes its whole
// ceremony and adds no entry of its own to the changelog. One per change; the
// last declaration replaces the one before, and `clear` removes it.
function recordCompletes(state, { of, clear = false, target } = {}) {
  requireOpen(state);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "no follow-up is declared while the intent is ambiguous");
  if (clear) {
    if (!("completes" in state)) return unchanged(state);
    const next = structuredClone(state);
    delete next.completes;
    return { state: next, changed: true };
  }
  requireText(of, "completes-required", "a follow-up names the closed change it completes");
  requireCompletable(of, target);
  if (state.completes === of) return unchanged(state);
  return { state: { ...structuredClone(state), completes: of }, changed: true };
}

module.exports = {
  ANSWER_CONFIRMS,
  IRREVERSIBLE_PREFIX,
  IddRecordError,
  recordAssumption,
  recordChangelog,
  recordCommitMessage,
  recordCompletes,
  requireCompletable,
  recordAttestation,
  recordAbandon,
  recordBase,
  recordEvidence,
  recordGate,
  recordImpact,
  recordIntent,
  recordPause,
  recordPlan,
  recordReferences,
  recordRetract,
  recordRisk,
  recordSignal,
  recordWithdraw,
  reopenDerived,
  requireAskedRisk,
};
