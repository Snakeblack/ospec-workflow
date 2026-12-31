"use strict";

// Machine-readable IDD contract (openspec/specs/idd/spec.md, REQ-idd-001..010).
// The catalog, state schema and layout here are the single source the ospec
// CLI (E1.2–E1.4) consumes; idd-contract.test.js keeps them in parity with the
// spec. Pure data and validators: no filesystem access.

const { CATEGORY_IDS, CORE_CATEGORY_IDS, citePath, isFactId } = require("./idd-facts.js");
const { IMPACT_SIGNALS } = require("./idd-impact.js");

const MODES = Object.freeze(["idd", "sdd"]);
// IDD is the default entry since E1.6 (REQ-idd-001).
const DEFAULT_MODE = "idd";

const CHANGE_ROOT = "idd";
const ARCHIVE_ROOT = "idd/archive";
const STATE_FILE = "state.yaml";
const CHANGE_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LIVING_DOC_FILE = "change.md";
const LIVING_DOC_SECTIONS = Object.freeze(["Intent and acceptance", "Request and answers", "Plan", "Decisions", "Evidence"]);
const EVIDENCE_MARKERS = Object.freeze({
  start: "<!-- ospec:evidence:start -->",
  end: "<!-- ospec:evidence:end -->",
});
// The CLI writes the declared plan and decisions between these (E4.16); the
// model keeps the rest of the Plan and Decisions sections.
const PLAN_MARKERS = Object.freeze({ start: "<!-- ospec:plan:start -->", end: "<!-- ospec:plan:end -->" });
const DECISIONS_MARKERS = Object.freeze({ start: "<!-- ospec:decisions:start -->", end: "<!-- ospec:decisions:end -->" });
// The CLI writes the user's request and answers between these (E1.77); the
// section belongs to it alone.
const LOG_MARKERS = Object.freeze({ start: "<!-- ospec:log:start -->", end: "<!-- ospec:log:end -->" });

const STATE_SCHEMA = "idd-state/v1";
const STATE_FIELDS = Object.freeze([
  "schema",
  "change",
  "mode",
  "status",
  "intent",
  "facts",
  "plan",
  "worker",
  "signals",
  "retracted",
  "impacts",
  "attestations",
  "obligations",
  "gates",
  "evidence",
  "base",
  "base_moves",
  "runs",
  "reviews",
  "incomplete_reviews",
  "advisory_corrections",
  "assumptions",
  "changelog_line",
  "commit_message",
  "completes",
  "risk_raise",
  "pause_reason",
  "closed_at",
  "abandoned",
]);
// `abandoned` (#409) ends a change that will not be delivered: the user's
// answer to the abandon gate archives it without evidence.
const CHANGE_STATUSES = Object.freeze(["open", "closed", "abandoned"]);
const INTENT_KINDS = Object.freeze(["bug", "feature", "refactor", "docs"]);
const SIGNAL_SOURCES = Object.freeze(["declaration", "diff"]);
const OBLIGATION_STATUSES = Object.freeze(["pending", "satisfied", "withdrawn"]);
const GATE_STATUSES = Object.freeze(["open", "resolved"]);
// Who answered a gate, as the agent declares it (#343): the CLI cannot verify
// it. `user-unverified` is an answer relayed rather than given in the session.
// Only new answers are checked; a stored state keeps the source it has.
const USER_SOURCES = Object.freeze(["user", "user-unverified"]);
// An answer the conductor of an automatic run the user authorized records from
// the option the model recommended for each question (E1.107, E1.158,
// REQ-idd-030): only on the DELEGABLE_GATES, with the id of the run, and never
// on a retraction.
const DELEGATED_SOURCE = "delegated";
// The answer the user gave in the dialog that the Claude Code mod
// ospec-workflow-mod opens on a gate (E1.82): only `record gate --resolve`
// takes it, under OSPEC_GATE_DIALOG=1, which the mod sets only in the
// environment of its own ospec call. It counts as the user's answer, and the
// turn fence leaves it as it is, since the dialog waits for the user.
const DIALOG_SOURCE = "user-dialog";
const GATE_SOURCES = Object.freeze([...USER_SOURCES, DIALOG_SOURCE, DELEGATED_SOURCE]);
const DELEGABLE_GATES = Object.freeze(["open-facts"]);
// The id of an automatic run, as OSPEC_AUTO_RUN carries it.
const AUTO_RUN_MAX = 64;
function isAutoRunId(value) {
  return typeof value === "string" && value.length <= AUTO_RUN_MAX && CHANGE_ID_PATTERN.test(value);
}
// What a CLI-observed run was for (REQ-idd-014): the declared checks, the test
// command of a red → green pair, a fitness check of an ADR or quality
// scenario the change touches (REQ-idd-022), or the counterproof of a pair or
// of boundary-tests on the change's base (E1.48).
const RUN_PURPOSES = Object.freeze(["checks", "repro-test", "tdd-red-green", "migration-test", "fitness", "counterproof"]);
// Evidence kinds proven by CLI-observed runs, and the run purpose behind each.
const RUN_EVIDENCE = Object.freeze({
  "check-run": "checks",
  "tested-check": "checks",
  "repro-run-pair": "repro-test",
  "tdd-red-green": "tdd-red-green",
  "migration-test": "migration-test",
});
const SHA256 = /^sha256:[0-9a-f]{64}$/;
// The close time the CLI records (Date#toISOString); it names the archive.
const CLOSE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

// Signal → obligation, in the spec's table order (REQ-idd-005).
const SIGNALS = Object.freeze(
  [
    { id: "always", obligation: "checks-pass" },
    { id: "strict-tdd", obligation: "tdd-red-green" },
    { id: "bug-fix", obligation: "repro-test" },
    { id: "untested-product", obligation: "boundary-tests" },
    { id: "multi-unit-or-decision", obligation: "living-doc" },
    { id: "public-contract", obligation: "contract-spec-and-test" },
    { id: "persistent-data", obligation: "migration-compat-and-test" },
    { id: "security-boundary", obligation: "trust-review" },
    { id: "adr-or-quality-attribute", obligation: "adr-impact-declaration" },
  ].map(Object.freeze),
);

const OBLIGATIONS = Object.freeze(
  [
    { id: "checks-pass", evidence: "check-run" },
    { id: "tdd-red-green", evidence: "tdd-red-green" },
    { id: "repro-test", evidence: "repro-run-pair" },
    { id: "boundary-tests", evidence: "tested-check" },
    { id: "living-doc", evidence: "living-doc-current" },
    { id: "contract-spec-and-test", evidence: "contract-spec-and-test" },
    { id: "migration-compat-and-test", evidence: "migration-test" },
    { id: "trust-review", evidence: "frozen-review" },
    { id: "adr-impact-declaration", evidence: "adr-impact-declaration" },
  ].map(Object.freeze),
);

const EVIDENCE_KINDS = Object.freeze(OBLIGATIONS.map((obligation) => obligation.evidence));

// The risk level of a change (E1.79, REQ-idd-035), from the lowest. The CLI
// computes it on every read as the highest of the level of its kind, the
// level of each recorded signal and the level the model raised it to
// (`risk_raise`, ospec record risk); internal/iddsession reads the same table
// from catalog.json.
const RISK_LEVELS = Object.freeze(["passive", "standard", "high"]);
const RISK_TABLE = Object.freeze({
  kinds: Object.freeze({ docs: "passive", refactor: "standard", bug: "standard", feature: "standard" }),
  // The planned and critical K1 floors (FLOOR_SIGNALS of idd-signals.js).
  signals: Object.freeze(Object.fromEntries(IMPACT_SIGNALS.map((id) => [id, "high"]))),
});
// The levels ospec record risk may name: the lowest is never a raise.
const RAISED_RISK_LEVELS = Object.freeze(RISK_LEVELS.slice(1));

function riskRank(level) {
  return RISK_LEVELS.indexOf(level);
}

// The execution profile of an agent ospec hands work to (E1.94, REQ-idd-036):
// the bounds the main session picks its model and effort within, from the
// risk level of the change. The agent's tier in models.yaml is the floor,
// which the profile only raises, and the effort never goes above the cap. The
// tiers rank from `session`, the main session's model, which gives the agent
// no tier of its own, to `premium`; the effort scale is neutral, and each host
// reads it as its own. catalog.json carries the same table; only this module
// computes the profile.
const PROFILE_TIERS = Object.freeze(["session", "cheap", "default", "premium"]);
const EFFORT_LEVELS = Object.freeze(["low", "medium", "high", "xhigh"]);
const EXECUTION_PROFILE = Object.freeze({
  // A change is large above either: the files of its plan and its diff, and
  // the lines its diff adds and deletes. The size only shows in the reason.
  large: Object.freeze({ files: 10, lines: 400 }),
  // The highest effort an agent is launched with, whatever the change.
  effort_cap: "xhigh",
  // The tier each level raises the floor to.
  levels: Object.freeze({
    passive: Object.freeze({}),
    standard: Object.freeze({}),
    high: Object.freeze({ tier: "premium" }),
  }),
});

// kind-change (#491) asks before open-facts: the user approves the new kind
// before answering the categories of the feature it brings.
// abandon (#409) asks first: the user may give up a change whatever else it
// still asks.
const GATES = Object.freeze(["abandon", "ambiguous-intent", "kind-change", "open-facts", "adr-amend-or-contradict", "irreversible-operation", "review-limit", "checks-changed", "contract-removal", "base-moved", "user-decision"]);
// base-moved asks before the base of a change moves to a descendant commit
// (REQ-idd-014): `ospec record base` opens it and its answer moves the base.
const BASE_GATE = "base-moved";
// abandon asks before a change is archived as abandoned (REQ-idd-028):
// `ospec abandon` opens it and its answer archives the change.
const ABANDON_GATE = "abandon";
// user-decision asks a question no other gate asks (E1.112): the agent opens
// it with the question as its reason, and an open one keeps the Stop nudge
// from asking to continue while the user has not answered.
const USER_DECISION_GATE = "user-decision";

// The gates whose questions the user answers with their own words, so each
// question may carry its options (E1.158): the one recommended first, each
// with its why. Resolving any other gate approves what it asks.
const OPTION_GATES = Object.freeze(["open-facts", USER_DECISION_GATE]);
const OPTIONS_MIN = 2;
const OPTIONS_MAX = 4;

// What each gate asks the user (REQ-idd-011): next shows it as the pending
// decision, and the options of a gate name its questions (E1.158).
const GATE_QUESTIONS = Object.freeze({
  abandon:
    "This change is abandoned: archived as it is, without checks, reviews or a changelog entry, and the working tree stays as it is. Abandon it? If not, withdraw the question with ospec abandon --cancel.",
  "ambiguous-intent": "What must this change achieve? Confirm its kind, summary and acceptance.",
  "kind-change": "This bug became a feature, which withdraws repro-test. Does the user approve the new kind? If not, resolve this gate with their words and record the intent back as a bug.",
  "open-facts": "Before the change is built, answer these behavior questions that neither the request nor the code settles.",
  "adr-amend-or-contradict": "This change amends or contradicts an ADR. Approve the amendment?",
  "irreversible-operation": "This operation is destructive or irreversible. Approve it?",
  "review-limit": "The trust reviews of this change are used up. Authorize one more trust review?",
  "checks-changed": "The checks or the ceremony settings (strict_tdd, impact, contracts) in idd/config.yaml differ from the change's base. Approve them for this change?",
  "contract-removal":
    "This refactor removes documentation lines that read like a contract (an HTTP route or a selector). Do they state no contract, no route, request, response or published API, so the kind stays refactor? If they do, raise the kind with ospec record intent.",
  "base-moved":
    "The base of this change moves to a later commit, so the commits in between and the paths they change leave its diff. Do they all belong to other changes? If not, withdraw the question with ospec record base --cancel.",
  "user-decision": "The agent asked the user a question no other gate asks. Answer it.",
});

/**
 * The questions a gate asks, in the order next lists them (REQ-idd-011): the
 * open facts of open-facts, the removed lines of contract-removal, each the
 * user's to judge, and the one question of any other gate.
 */
function gateQuestions(state, gate) {
  if (gate.id === "open-facts") {
    if (gate.questions) return gate.questions;
    const facts = state.facts || {};
    return facts.open || (facts.coverage || []).flatMap((entry) => (entry.question ? [entry.question] : []));
  }
  if (gate.id === "contract-removal") return [...(gate.hits || [])];
  if (gate.id === USER_DECISION_GATE) return [gate.reason];
  return [GATE_QUESTIONS[gate.id]];
}

/** The options of `gate` that name one of its current questions, in their order (E1.158). */
function currentOptions(state, gate) {
  const stored = new Map((gate.options || []).map((entry) => [entry.question, entry]));
  return gateQuestions(state, gate).flatMap((question) => (stored.has(question) ? [stored.get(question)] : []));
}

/** An option as an answer names it: `<label>: <why>` (E1.158). */
function optionText({ label, why }) {
  return `${label}: ${why}`;
}

// E1.213. Validate the same comparison on write, display and delegation.
// The agent checks the sources. The CLI checks coverage and correspondence.
function compareOptions(id, options, study) {
  if (study === "preference" || (study === "permission" && id === USER_DECISION_GATE)) return options;
  if (!study || typeof study !== "object") return null;
  const { goal, criteria, rows, robust, binary, wins, uncertainty, reconsider, revision } = study;
  const line = s => typeof s === "string" && /[\p{L}\p{N}]/u.test(s) && !/[\x00-\x1f\u2028\u2029]/.test(s);
  const distinct = list => list.every(line) && new Set(list.map(s => s.trim().toLowerCase().replace(/\s+/g, " "))).size === list.length;
  if (![goal, wins, uncertainty, reconsider].every(line) || (revision !== undefined && !line(revision)) ||
      !Array.isArray(criteria) || criteria.length < 2 || !distinct(criteria) ||
      !Array.isArray(rows) || rows.length !== options.length || !distinct(rows.map(r => r?.method))) return null;
  if (rows.length === 2 ? !line(binary) : binary !== undefined) return null;
  if (!options.some(o => o.label === robust)) return null;
  if (!rows.every((r, i) => r.label === options[i].label && r.verified === true && [r.source, r.observed, r.cost].every(line) &&
      Array.isArray(r.results) && r.results.length === criteria.length && r.results.every(line))) return null;
  const [cost, evidence, objective, rationale, limit, reversal, pair, changed, resilient] = study.language === "es"
    ? ["Coste", "Evidencia", "Objetivo", "Por qué se recomienda", "Límite", "Reconsiderar", "Solo dos", "Cambio", "Opción robusta"]
    : ["Cost", "Evidence", "Goal", "Why this option", "Limit", "Reconsider", "Only two", "Changed", "Resilient option"];
  return options.map(({ label, why }, i) => {
    const r = rows[i];
    const scores = criteria.map((c, j) => c + ": " + r.results[j]);
    const detail = [why, r.method === why ? undefined : r.method, scores.join(" · "),
      cost + ": " + r.cost, evidence + ": " + r.observed + " (" + r.source + ")"];
    if (!i) detail.push(objective + ": " + goal, rationale + ": " + wins, limit + ": " + uncertainty,
      reversal + ": " + reconsider, binary && pair + ": " + binary, revision && changed + ": " + revision);
    if (label === robust) detail.push(resilient);
    return { label, why: detail.filter(Boolean).join("  •  ") };
  });
}

function assessedOptions(state, gate) {
  return currentOptions(state, gate).flatMap(entry => {
    const options = compareOptions(gate.id, entry.options, gate.comparisons?.[gate.options.indexOf(entry)]);
    return options ? [{ question: entry.question, options }] : [];
  });
}

/** Each gate a delegated answer resolved (REQ-idd-030), oldest first: what status and close list. */
function delegatedAnswers(state) {
  return (state?.gates || [])
    .filter((gate) => gate.status === "resolved" && gate.source === DELEGATED_SOURCE)
    .map((gate) => ({ gate: gate.id, run: gate.run, at: gate.resolved_at ?? null, answer: gate.answer }));
}

// Architecture references a change declares (E3.1): accepted ADRs under
// DECISIONS_ROOT and quality scenarios of the knowledge map. Each gets one
// impact; the gated impacts open adr-amend-or-contradict, and an ADR amended
// or superseded needs the new ADR that does it (REQ-idd-005, REQ-idd-008).
const DECISIONS_ROOT = "docs/architecture/decisions";
const REFERENCE_KINDS = Object.freeze(["adr", "scenario"]);
const IMPACTS = Object.freeze(["none", "conforms", "amends", "supersedes", "contradicts"]);
const GATED_IMPACTS = Object.freeze(["amends", "supersedes", "contradicts"]);
const RECORDED_IMPACTS = Object.freeze(["amends", "supersedes"]);

// Signals a declaration of planned paths or work units can overstate, so a
// declared one may be retracted while the diff does not confirm it (E1.11), as
// one from a diff that no longer derives it (#418). The rest derive from the intent or the project configuration.
const RETRACTABLE_SIGNALS = Object.freeze(["multi-unit-or-decision", "public-contract", "persistent-data", "security-boundary"]);
// Those the user's answer may retract while only the content of the diff
// derives them: persistent data (#416), a contract in documentation (E1.58)
// and a security sink in product code (E1.50).
const ANSWER_RETRACTABLE_SIGNALS = Object.freeze(["persistent-data", "public-contract", "security-boundary"]);

const SIGNAL_BY_ID = new Map(SIGNALS.map((signal) => [signal.id, signal]));
const OBLIGATION_BY_ID = new Map(OBLIGATIONS.map((obligation) => [obligation.id, obligation]));

// The turn fence of a retraction the user's answer made: the turn the signal
// was recorded in and the one of the answer, and the source an answer was
// declared with when no turn ended in between, as for a gate (E1.49).
function validateRetractFence(entry, answered, isCount, fail) {
  if (entry === null || typeof entry !== "object") return;
  const fenced = ["recorded_turn", "resolved_turn", "declared_source", "unverified_reason"].some((key) => key in entry);
  if (!fenced) return;
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  if (!answered) fail(`retracted signal ${entry.id} keeps the turn fence only for the user's answer`);
  if (entry.recorded_turn !== undefined && !isCount(entry.recorded_turn)) fail(`retracted signal ${entry.id} recorded_turn must be a turn count`);
  if (entry.resolved_turn !== undefined && !(entry.resolved_turn === null || isCount(entry.resolved_turn))) fail(`retracted signal ${entry.id} resolved_turn must be a turn count or null`);
  if (entry.resolved_turn !== undefined && entry.recorded_turn === undefined) fail(`retracted signal ${entry.id} has the turn of an answer without the turn it was recorded in`);
  if ((entry.declared_source !== undefined || entry.unverified_reason !== undefined)
    && (entry.declared_source !== "user" || entry.answer_source !== "user-unverified" || !isText(entry.unverified_reason))) {
    fail(`retracted signal ${entry.id} declared user must be recorded user-unverified with the reason`);
  }
  if (entry.answer_source === "user" && entry.resolved_turn !== undefined && !(entry.resolved_turn !== null && entry.resolved_turn !== entry.recorded_turn)) {
    fail(`retracted signal ${entry.id} is answered user without a turn end after it was recorded`);
  }
}

/**
 * The user's words the CLI keeps (E1.77): the request and every answer, to a
 * gate or to a retraction, oldest first. An answer recorded before resolved_at
 * existed has no time and goes first, so a new answer always takes the next
 * number and none is renumbered.
 */
function userLog(state) {
  const request = state?.intent?.request != null ? { text: state.intent.request, at: state.intent.requested_at ?? null } : null;
  const answers = [
    ...(state?.gates || [])
      .filter((gate) => gate.status === "resolved" && gate.answer)
      .map((gate) => ({ label: gate.id, source: gate.source === DELEGATED_SOURCE ? `${DELEGATED_SOURCE}, run ${gate.run}` : gate.source, at: gate.resolved_at ?? null, text: gate.answer })),
    ...(state?.retracted || [])
      .filter((entry) => entry?.answer)
      .map((entry) => ({ label: `retract ${entry.id}`, source: entry.answer_source, at: entry.resolved_at ?? null, text: entry.answer })),
  ];
  const time = (entry) => entry.at ?? "";
  answers.sort((left, right) => (time(left) < time(right) ? -1 : time(left) > time(right) ? 1 : 0));
  return { request, answers };
}

function resolveMode({ changeMode, projectMode } = {}) {
  for (const mode of [changeMode, projectMode]) {
    if (mode == null) continue;
    if (!MODES.includes(mode)) throw new Error(`unknown mode: ${mode}`);
    return mode;
  }
  return DEFAULT_MODE;
}

function deriveObligations(signalIds) {
  const obligations = new Set();
  for (const id of signalIds) {
    const signal = SIGNAL_BY_ID.get(id);
    if (!signal) throw new Error(`unknown signal: ${id}`);
    obligations.add(signal.obligation);
  }
  return [...obligations].sort();
}

function validateState(state) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const isTime = (value) => typeof value === "string" && CLOSE_TIME.test(value);

  if (state == null || typeof state !== "object") {
    return { ok: false, errors: ["state must be an object"] };
  }
  for (const key of Object.keys(state)) {
    if (!STATE_FIELDS.includes(key)) fail(`unknown field: ${key}`);
  }
  if (state.schema !== STATE_SCHEMA) fail(`schema must be ${STATE_SCHEMA}`);
  if (typeof state.change !== "string" || !CHANGE_ID_PATTERN.test(state.change)) {
    fail("change must be a kebab-case id");
  }
  if (state.mode !== "idd") fail("mode must be idd");
  if (!CHANGE_STATUSES.includes(state.status)) fail(`status must be one of ${CHANGE_STATUSES.join(", ")}`);

  for (const key of ["signals", "obligations", "gates", "evidence"]) {
    if (!Array.isArray(state[key])) fail(`${key} must be a list`);
  }
  if ("runs" in state && !Array.isArray(state.runs)) fail("runs must be a list");
  if ("reviews" in state && !Array.isArray(state.reviews)) fail("reviews must be a list");
  if ("incomplete_reviews" in state && !Array.isArray(state.incomplete_reviews)) fail("incomplete_reviews must be a list");
  if ("advisory_corrections" in state && !Array.isArray(state.advisory_corrections)) fail("advisory_corrections must be a list");
  if ("retracted" in state && !Array.isArray(state.retracted)) fail("retracted must be a list");
  if ("impacts" in state && !Array.isArray(state.impacts)) fail("impacts must be a list");
  if ("attestations" in state && !Array.isArray(state.attestations)) fail("attestations must be a list");
  if (state.closed_at != null && (state.status !== "closed" || typeof state.closed_at !== "string" || !CLOSE_TIME.test(state.closed_at))) {
    fail("closed_at is the close time of a closed change, as an ISO 8601 UTC timestamp");
  }
  if (state.base != null && typeof state.base !== "string") fail("base must be a commit id");
  // Each move of the base the user approved at base-moved, oldest first.
  if ("base_moves" in state) {
    const moves = state.base_moves;
    const isMove = (move) => move != null && typeof move === "object" && [move.from, move.to, move.reason, move.moved_at].every(isText);
    if (!(Array.isArray(moves) && moves.every(isMove))) fail("base_moves must list each move with its from, to, reason and moved_at");
    else if (moves.length > 0 && moves.at(-1).to !== state.base) fail("base must be the commit of its last move");
  }
  if ("assumptions" in state) {
    const assumptions = state.assumptions;
    const text = (entry) => typeof entry === "string" && entry.trim() !== "";
    if (!Array.isArray(assumptions) || !assumptions.every(text)) fail("assumptions must be a list of text");
  }
  if ("changelog_line" in state && !(isText(state.changelog_line) && !/[\r\n]/.test(state.changelog_line))) {
    fail("changelog_line must be one line of text");
  }
  if ("commit_message" in state) {
    const message = state.commit_message;
    const shaped = message !== null && typeof message === "object" && !Array.isArray(message) && Object.keys(message).every((key) => key === "subject" || key === "body");
    if (!shaped || !(isText(message.subject) && !/[\r\n]/.test(message.subject)) || ("body" in message && !isText(message.body))) {
      fail("commit_message must hold a subject of one line of text and, optionally, a body of text");
    }
  }
  if ("completes" in state && !(isText(state.completes) && state.completes !== state.change)) fail("completes must name another change");
  // The level the model raised the change to, with its reason (E1.79).
  if ("pause_reason" in state && !isText(state.pause_reason)) fail("pause_reason must be non-empty text");
  if ("risk_raise" in state) {
    const raise = state.risk_raise;
    const shaped = isPlainObject(raise) && Object.keys(raise).every((key) => key === "level" || key === "reason");
    if (!shaped || !RAISED_RISK_LEVELS.includes(raise.level) || !isText(raise.reason)) {
      fail(`risk_raise must hold a level, ${RAISED_RISK_LEVELS.join(" or ")}, and its reason`);
    }
  }
  // An abandoned change holds when and why, the change that replaces it when
  // one does, and the answer of the user in its resolved abandon gate.
  const isReplacement = (value) => isText(value) && CHANGE_ID_PATTERN.test(value) && value !== state.change;
  if ((state.status === "abandoned") !== ("abandoned" in state)) {
    fail("abandoned holds the time and the reason of an abandoned change, and only of one");
  } else if ("abandoned" in state) {
    const block = state.abandoned;
    const shaped = block != null && typeof block === "object" && Object.keys(block).every((key) => ["at", "reason", "superseded_by"].includes(key));
    if (!(shaped && typeof block.at === "string" && CLOSE_TIME.test(block.at) && isText(block.reason) && (block.superseded_by === undefined || isReplacement(block.superseded_by)))) {
      fail("abandoned must hold at, an ISO 8601 UTC timestamp, the reason and, when another change replaces it, superseded_by");
    } else if (!(Array.isArray(state.gates) && state.gates.some((gate) => gate?.id === ABANDON_GATE && gate.status === "resolved"))) {
      fail("an abandoned change keeps the user's answer in its resolved abandon gate");
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  // While ambiguous-intent is open the intent stays unresolved, keeps the
  // original request and nothing is derived from it (REQ-idd-003, REQ-idd-008).
  const intent = state.intent || {};
  if (isIntentAmbiguous(state)) {
    if (typeof intent.request !== "string" || intent.request === "") fail("intent.request is required while the intent is ambiguous");
    for (const key of ["kind", "summary", "acceptance"]) {
      if (intent[key] != null) fail(`intent.${key} must stay null while the intent is ambiguous`);
    }
    if (state.signals.length > 0) fail("no signal may be active while the intent is ambiguous");
    if (state.obligations.length > 0) fail("no obligation may exist while the intent is ambiguous");
  } else {
    if (!INTENT_KINDS.includes(intent.kind)) fail(`intent.kind must be one of ${INTENT_KINDS.join(", ")}`);
    for (const key of ["summary", "acceptance"]) {
      if (typeof intent[key] !== "string" || intent[key] === "") fail(`intent.${key} is required`);
    }
  }
  if (intent.request != null && typeof intent.request !== "string") fail("intent.request must be text");
  // E1.77: the time the request and each answer of the user were recorded.
  if (intent.requested_at !== undefined && (intent.request == null || !isTime(intent.requested_at))) {
    fail("intent.requested_at is the time the request was recorded, as an ISO 8601 UTC timestamp");
  }
  validateFacts(state, fail);
  validatePlan(state.plan, fail);
  if (state.worker !== undefined && !validWorker(state.plan, state.worker)) fail("invalid worker unit, groups or tree");
  validateImpacts(state.impacts, fail);
  validateAttestations(state, fail);

  // The turn count the turn fence keeps: a whole number, or null for an
  // answer recorded without one.
  const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
  for (const signal of state.signals) {
    if (!SIGNAL_BY_ID.has(signal.id)) fail(`unknown signal: ${signal.id}`);
    if (typeof signal.reason !== "string" || signal.reason === "") fail(`signal ${signal.id} needs a reason`);
    if (!SIGNAL_SOURCES.includes(signal.source)) fail(`signal ${signal.id} source must be declaration or diff`);
    if (signal.recorded_turn !== undefined && !isCount(signal.recorded_turn)) fail(`signal ${signal.id} recorded_turn must be a turn count`);
  }
  for (const entry of state.retracted || []) {
    const answered = entry !== null && typeof entry === "object" && ["answer", "answer_source", "confirmed_by", "hits"].some((key) => key in entry);
    if (!RETRACTABLE_SIGNALS.includes(entry?.id)) fail(`retracted signal ${entry?.id} is not retractable`);
    else if (answered) {
      // #416, E1.58, E1.50, #496: a signal the user's answer retracted, with the hits it covered.
      if (!ANSWER_RETRACTABLE_SIGNALS.includes(entry.id) || !isText(entry.reason) || !SIGNAL_SOURCES.includes(entry.source) || !isText(entry.retract_reason)
        || !isText(entry.confirmed_by) || !Array.isArray(entry.hits) || entry.hits.length === 0 || !entry.hits.every(isText)
        || !isText(entry.answer) || !USER_SOURCES.includes(entry.answer_source)) {
        fail(`retracted signal ${entry.id} with the user's answer needs its reason, source, retract_reason, confirmed_by, hits, answer and answer_source`);
      }
    } else if (!isText(entry.reason) || !SIGNAL_SOURCES.includes(entry.source) || !isText(entry.retract_reason)) {
      fail(`retracted signal ${entry.id} needs its reason, source and the reason it was retracted`);
    }
    if (entry?.resolved_at !== undefined && (!answered || !isTime(entry.resolved_at))) {
      fail(`retracted signal ${entry.id}: resolved_at is the time of the user's answer, as an ISO 8601 UTC timestamp`);
    }
    validateRetractFence(entry, answered, isCount, fail);
  }

  const runs = state.runs || [];
  const runIndex = new Map();
  runs.forEach((run, index) => {
    validateRun(run, fail);
    if (runIndex.has(run.id)) fail(`run ${run.id} is recorded twice`);
    runIndex.set(run.id, index);
  });

  const evidenceById = new Map();
  for (const entry of state.evidence) {
    if (!EVIDENCE_KINDS.includes(entry.kind)) fail(`evidence ${entry.id} has unknown kind ${entry.kind}`);
    if (!OBLIGATION_BY_ID.has(entry.obligation)) fail(`evidence ${entry.id} names unknown obligation`);
    if (typeof entry.recorded_at !== "string") fail(`evidence ${entry.id} needs recorded_at`);
    if (entry.kind in RUN_EVIDENCE) validateRunEvidence(entry, runs, runIndex, fail);
    evidenceById.set(entry.id, entry);
  }
  const reviews = state.reviews || [];
  for (const review of reviews) {
    if (review == null || review.schema_version !== 2 || typeof review.lineage_id !== "string" || typeof review.status !== "string") {
      fail("a review must be a schema v2 review lineage with its id and status");
    }
  }
  const corrections = Array.isArray(state.advisory_corrections) ? state.advisory_corrections : [];
  validateAdvisoryCorrections(corrections, reviews, fail);
  validateIncompleteReviews(state, reviews, corrections, fail);
  for (const entry of state.evidence) {
    if (entry.kind === "contract-spec-and-test") validateContractEvidence(entry, evidenceById, fail);
    if (entry.kind === "frozen-review") validateReviewEvidence(entry, reviews, corrections, fail);
    if (entry.kind === "adr-impact-declaration") validateImpactEvidence(entry, state, runIndex, fail);
  }

  for (const obligation of state.obligations) {
    const catalog = OBLIGATION_BY_ID.get(obligation.id);
    if (!catalog) {
      fail(`unknown obligation: ${obligation.id}`);
      continue;
    }
    if (SIGNAL_BY_ID.get(obligation.signal)?.obligation !== obligation.id) {
      fail(`obligation ${obligation.id} is not derived by signal ${obligation.signal}`);
    }
    if (!OBLIGATION_STATUSES.includes(obligation.status)) fail(`obligation ${obligation.id} has unknown status`);
    const evidenceIds = Array.isArray(obligation.evidence) ? obligation.evidence : [];
    if (obligation.stale_pairs !== undefined) {
      const stale = obligation.stale_pairs;
      const known = (pair) => ["tests", "product"].includes(pair?.reason) && state.evidence.some(
        (entry) => entry.obligation === obligation.id && entry.kind === catalog.evidence && entry.detail?.green === pair.green && isText(pair.green),
      );
      if (obligation.status === "satisfied" || !Array.isArray(stale) || !stale.length || !stale.every(known)) {
        fail(`obligation ${obligation.id} stale_pairs must name the green runs to renew and why`);
      }
    }
    if (obligation.status === "satisfied" || obligation.stale_pairs) {
      if (obligation.status === "satisfied" && evidenceIds.length === 0) fail(`obligation ${obligation.id} is satisfied without recorded evidence`);
      for (const id of evidenceIds) {
        const entry = evidenceById.get(id);
        if (!entry || entry.kind !== catalog.evidence || entry.obligation !== obligation.id) {
          fail(`obligation ${obligation.id} needs ${catalog.evidence} evidence, got ${id}`);
        }
      }
    }
    if (obligation.status === "withdrawn" && !obligation.withdrawn_reason) {
      fail(`obligation ${obligation.id} is withdrawn without a reason`);
    }
  }

  for (const gate of state.gates) {
    if (!GATES.includes(gate.id)) fail(`unknown gate: ${gate.id}`);
    if (!GATE_STATUSES.includes(gate.status)) fail(`gate ${gate.id} has unknown status`);
    if (gate.reason != null && typeof gate.reason !== "string") fail(`gate ${gate.id} reason must be text`);
    if (gate.questions !== undefined && !(gate.id === "open-facts" && isTextList(gate.questions) && gate.questions.length > 0 &&
      new Set(gate.questions).size === gate.questions.length && (gate.status === "resolved" ||
        Array.isArray(state.facts?.coverage) && gate.questions.every((question) => state.facts.coverage.some((entry) => entry?.question === question))))) {
      fail("gate questions must identify a nonempty open-facts batch");
    }
    if (gate.status === "resolved" && (!gate.answer || !gate.source)) {
      fail(`gate ${gate.id} is resolved without the user's answer and its source`);
    }
    if (gate.resolved_at !== undefined && (gate.status !== "resolved" || !isTime(gate.resolved_at))) {
      fail(`gate ${gate.id}: resolved_at is the time of the user's answer, as an ISO 8601 UTC timestamp`);
    }
    // E1.49: the turn count of its opening and of its answer, and the source
    // an answer was declared with when no turn ended in between.
    const isTurn = (value) => value === null || (Number.isSafeInteger(value) && value >= 0);
    for (const key of ["opened_turn", "resolved_turn"]) {
      if (gate[key] !== undefined && !isTurn(gate[key])) fail(`gate ${gate.id} ${key} must be a turn count or null`);
    }
    if (gate.resolved_turn !== undefined && (gate.status !== "resolved" || gate.opened_turn === undefined)) {
      fail(`gate ${gate.id} has the turn of an answer without the turn it opened in`);
    }
    if ((gate.declared_source !== undefined || gate.unverified_reason !== undefined)
      && (gate.declared_source !== "user" || gate.source !== "user-unverified" || typeof gate.unverified_reason !== "string" || gate.unverified_reason.trim() === "")) {
      fail(`gate ${gate.id} declared user must be recorded user-unverified with the reason`);
    }
    if (gate.source === "user" && gate.resolved_turn !== undefined && !(gate.opened_turn !== null && gate.resolved_turn !== null && gate.resolved_turn !== gate.opened_turn)) {
      fail(`gate ${gate.id} is answered user without a turn end after it opened`);
    }
    // E1.158: the options of the questions a gate asks for the user's words.
    if (gate.options !== undefined) {
      if (!OPTION_GATES.includes(gate.id)) fail(`gate ${gate.id}: only ${OPTION_GATES.join(" and ")} hold options`);
      else if (!isQuestionOptions(gate.options)) {
        fail(`gate ${gate.id} options must name each question once, with ${OPTIONS_MIN} to ${OPTIONS_MAX} options of one line each: a label, unique in the question, and its why`);
      }
    }
    if (gate.comparisons !== undefined && !(isQuestionOptions(gate.options) && Array.isArray(gate.comparisons) &&
        gate.comparisons.length === gate.options.length && gate.comparisons.every((study, i) =>
          study === null || compareOptions(gate.id, gate.options[i].options, study)))) fail(`gate ${gate.id}: invalid comparisons`);
    // REQ-idd-030: a delegated answer comes from the recommendations, on a
    // delegable gate, with the run that recorded it, after a turn end.
    if (gate.recommendations !== undefined && !isRecommendations(gate.recommendations)) {
      fail(`gate ${gate.id} recommendations must name each question once, with its answer or none`);
    }
    if (gate.run !== undefined && !(gate.source === DELEGATED_SOURCE && isAutoRunId(gate.run))) {
      fail(`gate ${gate.id}: run names the automatic run of a delegated answer, as a kebab-case id of at most ${AUTO_RUN_MAX} characters`);
    }
    if (gate.source === DELEGATED_SOURCE) {
      if (!DELEGABLE_GATES.includes(gate.id)) fail(`gate ${gate.id} takes no delegated answer`);
      if (gate.run === undefined) fail(`gate ${gate.id} answered delegated must name its run`);
      if (!(Array.isArray(gate.recommendations) && gate.recommendations.length > 0 && gate.recommendations.every((entry) => entry?.none === undefined))) {
        fail(`gate ${gate.id} answered delegated must keep the recommendations it was answered with`);
      }
      if (!(isCount(gate.opened_turn) && isCount(gate.resolved_turn) && gate.resolved_turn !== gate.opened_turn)) {
        fail(`gate ${gate.id} is answered delegated without a turn end after it opened`);
      }
    }
    // irreversible-operation lists the operations it asks about, and its
    // answer approves only those; an entry recorded before asks about the
    // operation of its reason.
    if (gate.operations !== undefined) {
      if (gate.id !== "irreversible-operation") fail(`gate ${gate.id}: only irreversible-operation lists operations`);
      else if (!(isTextList(gate.operations) && gate.operations.length > 0)) fail("gate irreversible-operation must list the operations it asks about, each as text");
    }
    // contract-removal lists the documentation lines a refactor removes that
    // its answer covers (B9), each as "<file> removes <label>: <line>".
    if (gate.hits !== undefined && gate.id !== "contract-removal") fail(`gate ${gate.id}: only contract-removal lists hits`);
    if (gate.id === "contract-removal" && !(isTextList(gate.hits) && gate.hits.length > 0)) {
      fail("gate contract-removal must list the removed lines it asks about, each as text");
    }
    // checks-changed names the checks it approves (B7), a scoped one with its
    // paths (E1.67).
    const checks = gate.checks;
    if (gate.id === "checks-changed" && !(Array.isArray(checks) && checks.every(isApprovedCheck))) {
      fail("gate checks-changed must list the checks it approves, each with its name, its command and, when scoped, its paths");
    }
    // Since E1.53 it also names the ceremony settings it approves; an older
    // entry without them approved the base settings.
    if (gate.id === "checks-changed" && gate.config !== undefined && !isCeremonyConfig(gate.config)) {
      fail("gate checks-changed must name the settings it approves: strict_tdd, impact and contracts");
    }
    // base-moved names the move it asks about: the base it leaves, the commit
    // it moves to, and the commits, paths and archived changes in between.
    // abandon names why the change is given up and, when one does, the
    // change that replaces it.
    if (gate.id === ABANDON_GATE && !isText(gate.reason)) fail("gate abandon must name the reason the change is abandoned");
    if (gate.id === USER_DECISION_GATE && !isText(gate.reason)) fail("gate user-decision must name the question it asks the user");
    if (gate.id === ABANDON_GATE && gate.status === "resolved" && state.status !== "abandoned") fail("a resolved abandon gate belongs to an abandoned change");
    if (gate.superseded_by !== undefined && !(gate.id === ABANDON_GATE && isReplacement(gate.superseded_by))) {
      fail("superseded_by names another change, and only in the abandon gate");
    }
    if (gate.id === BASE_GATE) {
      const named = [gate.from, gate.to, gate.reason].every(isText) && gate.from !== gate.to;
      const counted = Number.isSafeInteger(gate.commits) && gate.commits > 0;
      if (!(named && counted && isTextList(gate.paths) && isTextList(gate.archived))) {
        fail("gate base-moved must name the move it asks about: from, to, reason, commits, paths and archived");
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function validateRun(run, fail) {
  const label = `run ${run?.id}`;
  if (run == null || typeof run !== "object") return fail("a run must be an object");
  if (typeof run.id !== "string" || run.id === "") fail("a run needs an id");
  if (!RUN_PURPOSES.includes(run.purpose)) fail(`${label} has unknown purpose ${run.purpose}`);
  if (typeof run.command !== "string" || run.command === "") fail(`${label} needs a command`);
  if (!Number.isInteger(run.exit_code)) fail(`${label} needs an integer exit_code`);
  if (run.baseline !== undefined) {
    const prior = run.baseline;
    const error = typeof prior?.error === "string" && prior.error.trim() && Object.keys(prior).length === 1;
    const compared = isPlainObject(prior) && Object.keys(prior).length === 5 && prior.ref === run.ref &&
      prior.command === run.command && typeof prior.base === "string" && prior.base.trim() &&
      Number.isInteger(prior.exit_code) && SHA256.test(prior.output_sha256);
    if (run.purpose !== "fitness" || !/^adr:.+/.test(run.ref) || run.exit_code === 0 || !(error || compared)) {
      fail(`${label} needs a baseline result or comparison error for a failing ADR check`);
    }
  }
  if (run.load_error !== undefined && (run.load_error !== true || run.purpose !== "counterproof" || run.control || run.exit_code === 0)) {
    fail(`${label} load_error marks only a failing counterproof`);
  }
  if (!SHA256.test(run.output_sha256 || "")) fail(`${label} needs an output_sha256 digest`);
  if (!SHA256.test(run.tree || "")) fail(`${label} needs a tree digest`);
  if (typeof run.recorded_at !== "string") fail(`${label} needs recorded_at`);
  return undefined;
}

// Run-backed evidence must name the runs that prove it (REQ-idd-014): every
// declared check passing on one tree, or a failing run followed by a passing
// run of the same command on a different tree.
function validateRunEvidence(entry, runs, runIndex, fail) {
  const purpose = RUN_EVIDENCE[entry.kind];
  const detail = entry.detail || {};
  const runOf = (id) => (runIndex.has(id) ? runs[runIndex.get(id)] : null);
  if (entry.kind === "tested-check") {
    const run = runOf(detail.run);
    // `tests` names the test paths the diff adds lines to (B3); a state
    // recorded before it marks an uncounted run with `has_test`.
    const counted = run && run.tests > 0;
    const uncounted = run && run.tests == null && (detail.has_test === true || isTextList(detail.tests) && detail.tests.length > 0);
    if (!run || run.purpose !== purpose || run.exit_code !== 0 || run.tree !== detail.tree || (!counted && !uncounted)) {
      fail(`evidence ${entry.id} needs a passing check that executed at least one test, or a test in the diff when the output has no count`);
    }
    if (detail.tests !== undefined && !isTextList(detail.tests)) fail(`evidence ${entry.id} tests must list the test paths of the diff`);
    validateCounterproof(entry, runOf, fail);
    return undefined;
  }
  if (entry.kind === "check-run") {
    const ids = Array.isArray(detail.runs) ? detail.runs : [];
    if (ids.length === 0 || !SHA256.test(detail.tree || "")) {
      return fail(`evidence ${entry.id} must name its tree and the check runs on it`);
    }
    for (const id of ids) {
      const run = runOf(id);
      if (!run || run.purpose !== purpose || run.exit_code !== 0 || run.tree !== detail.tree) {
        fail(`evidence ${entry.id} names ${id}, which is not a passing check run on its tree`);
      }
    }
    if (detail.skipped !== undefined && !isSkippedChecks(detail.skipped)) fail(`evidence ${entry.id} skipped must list the checks it skipped, each with its name and reason`);
    return undefined;
  }
  if (entry.kind === "migration-test") {
    const run = runOf(detail.run);
    const plan = typeof detail.plan === "string" && detail.plan.trim() !== "";
    if (!run || run.purpose !== purpose || run.exit_code !== 0 || run.tree !== detail.tree || !plan) {
      fail(`evidence ${entry.id} needs a passing migration test run on its tree and the declared compatibility or rollback plan`);
    }
    return undefined;
  }
  const red = runOf(detail.red);
  const green = runOf(detail.green);
  const paired =
    red &&
    green &&
    red.purpose === purpose &&
    green.purpose === purpose &&
    red.exit_code !== 0 &&
    green.exit_code === 0 &&
    red.command === green.command &&
    red.tree !== green.tree &&
    runIndex.get(red.id) < runIndex.get(green.id);
  if (!paired) fail(`evidence ${entry.id} needs a failing run followed by a passing run of the same command on another tree`);
  // Pairs recorded before E1.176 remain readable. Check reopens them.
  const hashes = detail.test_hashes;
  if (hashes !== undefined && (!isPlainObject(hashes) || !Object.keys(hashes).length || Object.values(hashes).some((hash) => typeof hash !== "string" || !SHA256.test(hash)))) {
    fail(`evidence ${entry.id} test_hashes must map test paths to SHA-256 digests`);
  }
  validateCounterproof(entry, runOf, fail);
  return undefined;
}

// A failing counterproof run detects the change when its control, the same
// command on the base without the tests of the diff, passed or failed another
// way: with another exit code or another output (E1.48).
function counterproofDetects(run, control) {
  if (!run || !control || run.exit_code === 0) return false;
  return control.exit_code === 0 || control.exit_code !== run.exit_code || control.output_sha256 !== run.output_sha256;
}

/**
 * Whether one counterproof run among `runs` detects the change, by its control
 * among them. A control that failed another way leaves the red unproven
 * unless the controls of the declared checks, the other controls, all passed:
 * the base then runs its own tests in the worktree (E1.48).
 */
function counterproofDetected(runs) {
  const controls = runs.filter((run) => run.control === true);
  return runs.some((run) => {
    const control = controls.find((entry) => entry.command === run.command);
    if (run.control || !counterproofDetects(run, control)) return false;
    const checks = controls.filter((entry) => entry.command !== run.command);
    return control.exit_code === 0 || (checks.length > 0 && checks.every((entry) => entry.exit_code === 0));
  });
}

// A pair or boundary-tests recorded since E1.48 names its counterproof: runs
// of the base, one of which detects the change against its control, or the
// reason it was skipped. Evidence recorded before it names neither and stays
// valid.
function validateCounterproof(entry, runOf, fail) {
  const { counterproof, counterproof_skipped: skipped } = entry.detail || {};
  if (counterproof === undefined && skipped === undefined) return;
  if (counterproof !== undefined && skipped !== undefined) {
    fail(`evidence ${entry.id} names a counterproof and the reason it was skipped`);
    return;
  }
  if (skipped !== undefined) {
    if (typeof skipped !== "string" || skipped.trim() === "") fail(`evidence ${entry.id} needs the reason its counterproof was skipped`);
    return;
  }
  const runs = isTextList(counterproof) ? counterproof.map(runOf) : [];
  if (runs.length === 0 || runs.some((run) => run?.purpose !== "counterproof") || !counterproofDetected(runs)) {
    fail(`evidence ${entry.id} needs a counterproof run that failed on the change's base where its control, without the tests of the diff, passed or failed another way`);
  }
}

// contract-spec-and-test needs a contract document and a test in the diff,
// with every check passing on the same tree (REQ-idd-015).
function validateContractEvidence(entry, evidenceById, fail) {
  const detail = entry.detail || {};
  const check = evidenceById.get(detail.check);
  const listed = (key) => Array.isArray(detail[key]) && detail[key].length > 0;
  if (!check || check.kind !== "check-run" || check.detail?.tree !== detail.tree || !listed("documents") || !listed("tests")) {
    fail(`evidence ${entry.id} needs a contract document, a test and a passing check on its tree`);
  }
}

// A partial report describes the checks the reviewer could and could not
// perform. Even a reviewer that read every path can leave checks pending.
function validPartialCoverage(report) {
  const line = text => typeof text === "string" && text.trim() && text.length <= 500 && !/[\r\n]/.test(text);
  return line(report?.cause) && Array.isArray(report.verified) && report.verified.every(line)
    && Array.isArray(report.pending) && report.pending.length > 0 && report.pending.every(line);
}

function validateIncompleteReviews(state, reviews, corrections, fail) {
  const seen = new Set();
  const digest = value => typeof value === "string" && /^sha256:[0-9a-f]{64}$/.test(value);
  for (const entry of state.incomplete_reviews || []) {
    const review = reviews.find(item => item?.lineage_id === entry?.lineage_id);
    const key = `${entry?.lineage_id}:${entry?.role}`;
    const advisory = corrections.find(item => item?.lineage_id === entry?.lineage_id);
    const validation = entry?.role === "review-correction";
    const correction = advisory || review?.correction_history?.at(-1);
    const tree = validation ? advisory?.candidate_tree ?? review?.current_candidate?.candidate_tree : review?.genesis?.candidate?.candidate_tree;
    if (!review || !tree || tree !== entry?.candidate_tree || review.generation !== entry.generation ||
        (validation ? !correction : entry.role !== "review-trust") || seen.has(key) ||
        !digest(entry.request_digest) || (entry.execution_digest !== undefined && !digest(entry.execution_digest)) ||
        !validPartialCoverage(entry) || typeof entry.recorded_at !== "string" || !CLOSE_TIME.test(entry.recorded_at)) {
      fail("incomplete_reviews needs one coverage report per request of its review or correction");
      continue;
    }
    seen.add(key);
    const pending = validation ? (advisory || review).status === "validating" : review.status === "reviewing";
    if (pending && review === reviews.at(-1) && (state.status === "closed" ||
        !state.obligations.some(item => item.id === "trust-review" && item.status === "pending"))) {
      fail("an incomplete review keeps trust-review pending");
    }
  }
}

// The advisory correction of an approved review (REQ-idd-016, E1.63): at most
// one per review, of a review that used no blocking correction, naming
// advisory findings it froze and paths it reviewed. A decided one keeps the
// validator's verdict, and it passed only without a regression or an
// unresolved finding.
const CORRECTION_STATUSES = Object.freeze(["validating", "passed", "failed"]);
function validateAdvisoryCorrections(corrections, reviews, fail) {
  const seen = new Set();
  const strings = (value) => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string" && item.length > 0);
  for (const correction of corrections) {
    const id = correction?.lineage_id;
    const review = reviews.find((lineage) => lineage?.lineage_id === id);
    if (!review || review.status !== "approved" || (review.correction_history || []).length > 0) {
      fail("an advisory correction needs an approved trust review that used no correction");
      continue;
    }
    if (seen.has(id)) fail("a trust review takes one advisory correction");
    seen.add(id);
    if (!CORRECTION_STATUSES.includes(correction.status)) fail(`an advisory correction status must be one of ${CORRECTION_STATUSES.join(", ")}`);
    const advisory = new Set((review.findings || []).filter((finding) => !finding.blocking).map((finding) => finding.id));
    if (!strings(correction.finding_ids) || correction.finding_ids.some((finding) => !advisory.has(finding))) {
      fail("an advisory correction names advisory findings of its review");
    }
    const frozen = new Set(review.genesis?.paths || []);
    if (!strings(correction.paths) || correction.paths.some((file) => !frozen.has(file))) {
      fail("an advisory correction stays inside the frozen paths of its review");
    }
    const budget = review.correction_budget || {};
    if (!Number.isInteger(correction.changed_lines) || correction.changed_lines < 0 || correction.changed_lines > budget.limit_lines) {
      fail("an advisory correction stays inside the line budget of its review");
    }
    if (typeof correction.candidate_tree !== "string" || typeof correction.diff_hash !== "string" || typeof correction.recorded_at !== "string") {
      fail("an advisory correction needs its candidate_tree, diff_hash and recorded_at");
    }
    const validation = correction.validation;
    if (correction.status === "validating" ? validation !== undefined : !validation || typeof validation !== "object") {
      fail("an advisory correction keeps the validator's verdict once it is decided, and only then");
    } else if (validation) {
      const outcomes = Array.isArray(validation.outcomes) ? validation.outcomes : [];
      const clean = validation.regression?.detected === false && outcomes.length === (correction.finding_ids || []).length
        && outcomes.every((outcome) => outcome?.status === "resolved");
      if ((correction.status === "passed") !== clean) fail("an advisory correction passes only without a regression or an unresolved finding");
    }
  }
}

// frozen-review must name an approved review of the candidate it names, with
// the findings it froze (REQ-idd-016). Evidence recorded before OSP-029 has no
// attestation; newer evidence says the result was relayed, or names the
// SubagentStop receipt of the same result (REQ-hooks-027).
function validateReviewEvidence(entry, reviews, corrections, fail) {
  const detail = entry.detail || {};
  const review = reviews.find((lineage) => lineage?.lineage_id === detail.lineage_id);
  const approved =
    review &&
    review.status === "approved" &&
    review.current_candidate_id === detail.candidate_id &&
    review.findings_digest === detail.findings_digest;
  if (!approved) fail(`evidence ${entry.id} needs an approved trust review of its candidate`);
  // An approval that covers a corrected tree names the advisory correction
  // that passed on it (E1.63).
  if (detail.correction !== undefined) {
    const passed = detail.correction === "advisory" && corrections.some((correction) =>
      correction?.lineage_id === detail.lineage_id && correction.status === "passed" && correction.candidate_tree === detail.candidate_tree);
    if (!passed) fail(`evidence ${entry.id} needs a passed advisory correction of its review on its tree`);
  }
  if (detail.attestation !== undefined && !["relayed", "subagent-stop"].includes(detail.attestation)) fail(`evidence ${entry.id} has an unknown attestation`);
  const receipt = detail.receipt;
  const receipted = receipt !== undefined;
  if (receipted !== (detail.attestation === "subagent-stop")) fail(`evidence ${entry.id} names a receipt only with attestation subagent-stop`);
  if (receipted && !(receipt && ["review-trust", "review-correction"].includes(receipt.agent) && typeof receipt.recorded_at === "string"
    && /^sha256:[0-9a-f]{64}$/.test(receipt.result_digest))) {
    fail(`evidence ${entry.id} needs a receipt with its reviewer, recorded_at and result_digest`);
  }
}

// The open-facts declaration (REQ-idd-018): the behavior questions neither the
// request nor the code settles, or the basis for declaring none. States
// recorded before the declaration existed have no facts and stay valid. An
// intent raised to another kind (E1.44) keeps the answered entries of the
// facts it replaced, so only an open entry needs questions.
function validateFacts(state, fail) {
  const facts = state.facts;
  const entries = state.gates.filter((entry) => entry.id === "open-facts");
  const gate = entries.length > 0;
  const asking = entries.some((entry) => entry.status === "open");
  if (facts == null) {
    if (gate) fail("the open-facts gate needs the open facts it asks");
    return;
  }
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const keys = Object.keys(facts);
  if (keys.includes("coverage") && keys.every((key) => key === "coverage" || key === "components")) {
    if ("components" in facts && !(state.status === "closed" && isTextList(facts.components) && facts.components.length > 0)) {
      fail("facts.components must list the components at close");
    }
    validateCoverage(facts.coverage, { gate, asking }, fail);
    return;
  }
  if (keys.length !== 1 || !["open", "basis"].includes(keys[0])) {
    fail("facts must hold either the open questions, the basis for none, or feature coverage");
    return;
  }
  if (keys[0] === "open") {
    if (!Array.isArray(facts.open) || facts.open.length === 0 || !facts.open.every(isText)) {
      fail("facts.open must list at least one question");
    }
    if (!gate) fail("open facts need the open-facts gate");
  } else {
    if (!isText(facts.basis)) fail("facts.basis must say why no fact is open");
    if (asking) fail("the open-facts gate needs open facts, not a basis");
  }
}

// The five core categories always; url-state and accessibility only when the
// project has a UI or no code (E4.16), so a state may leave them out.
function validateCoverage(coverage, { gate, asking }, fail) {
  if (!Array.isArray(coverage) || !CORE_CATEGORY_IDS.every((id) => coverage.some((entry) => entry?.category === id))) {
    fail("facts.coverage must cover every feature category");
    return;
  }
  const seen = new Set();
  const citedCategories = new Set();
  const texts = new Set();
  let questions = 0;
  for (const entry of coverage) {
    if (entry == null || (!CATEGORY_IDS.includes(entry.category) && entry.category !== "scope")) {
      fail("facts.coverage must list known feature categories");
      return;
    }
    const question = typeof entry.question === "string" && entry.question.trim() !== "";
    const cite = entry.cite;
    const cited = (cite?.kind === "path" && typeof cite.path === "string" && Number.isInteger(cite.line) && cite.line >= 1)
      || (cite?.kind === "fact" && isFactId(cite.id))
      || (cite?.kind === "request" && typeof cite.text === "string" && cite.text.trim() !== "");
    if (question === cited || (question && cite != null) || (cited && entry.question != null)) {
      fail(`facts.coverage ${entry.category} needs a question or a cite`);
      return;
    }
    // The fingerprint of the cited line (E1.118); a cite recorded before has none.
    if (cite?.kind === "path" && cite.sha256 !== undefined && !(typeof cite.sha256 === "string" && /^[0-9a-f]{64}$/.test(cite.sha256))) {
      fail(`facts.coverage ${entry.category} cite sha256 must be 64 hex characters`);
      return;
    }
    const id = entry.category;
    if (citedCategories.has(id) || (cited && (id === "scope" || seen.has(id)))) {
      fail(`facts.coverage ${id} cannot take this cite or repeat a cited category`);
      return;
    }
    seen.add(id);
    if (cited) citedCategories.add(id);
    if (question) {
      questions += 1;
      texts.add(entry.question.trim());
    }
  }
  // Older states could use the same text in two different categories.
  if ((seen.has("scope") || seen.size < coverage.length) && texts.size !== questions) {
    fail("facts.coverage repeats a question");
  }
  if (questions > 0 && !gate) fail("open facts need the open-facts gate");
  if (questions === 0 && asking) fail("the open-facts gate needs open facts, not only citations");
}

function isPlainObject(value) {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function isCeremonyConfig(config) {
  return (
    isPlainObject(config) &&
    Object.keys(config).sort().join() === "contracts,impact,strict_tdd" &&
    typeof config.strict_tdd === "boolean" &&
    isPlainObject(config.impact) &&
    isPlainObject(config.contracts)
  );
}

function isTextList(value) {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string" && entry !== "");
}

// The options of a gate (E1.158): each entry names a question once and holds
// OPTIONS_MIN to OPTIONS_MAX options, each a label and its why on one line,
// no two labels of a question alike but for case.
function isQuestionOptions(value) {
  const isLine = (text) => typeof text === "string" && text.trim() !== "" && !/[\r\n\u2028\u2029]/.test(text);
  const questions = new Set();
  return Array.isArray(value) && value.every((entry) => {
    if (entry === null || typeof entry !== "object" || Object.keys(entry).sort().join(",") !== "options,question") return false;
    if (typeof entry.question !== "string" || entry.question.trim() === "" || questions.has(entry.question)) return false;
    questions.add(entry.question);
    const { options } = entry;
    if (!Array.isArray(options) || options.length < OPTIONS_MIN || options.length > OPTIONS_MAX) return false;
    const labels = new Set();
    return options.every((option) => {
      if (option === null || typeof option !== "object" || Object.keys(option).sort().join(",") !== "label,why") return false;
      if (!isLine(option.label) || !isLine(option.why) || labels.has(option.label.toLowerCase())) return false;
      labels.add(option.label.toLowerCase());
      return true;
    });
  });
}

// The recommendations of a gate (REQ-idd-030): each names a question once,
// with the recommended answer or `none: true`.
function isRecommendations(value) {
  if (!Array.isArray(value)) return false;
  const questions = new Set();
  const isText = (text) => typeof text === "string" && text.trim() !== "";
  return value.every((entry) => {
    if (entry === null || typeof entry !== "object" || !isText(entry.question) || questions.has(entry.question)) return false;
    questions.add(entry.question);
    const keys = Object.keys(entry).sort().join(",");
    return (keys === "answer,question" && isText(entry.answer)) || (keys === "none,question" && entry.none === true);
  });
}

// A check as checks-changed approves it: its name and command, and the paths
// of a scoped check (E1.67).
function isApprovedCheck(entry) {
  if (!isTextList([entry?.name, entry?.command])) return false;
  const keys = Object.keys(entry).length;
  return keys === 2 || (keys === 3 && isTextList(entry.paths) && entry.paths.length > 0);
}

// The checks a check-run skipped, each with its name and reason (E1.67).
function isSkippedChecks(value) {
  return Array.isArray(value) && value.length > 0 && value.every((entry) => isTextList([entry?.name, entry?.reason]) && Object.keys(entry).length === 2);
}

// The declared plan (E1.11): what `ospec signals` was told the change touches.
// The whole partition is fixed for the duration of a hand-off. A later
// plan declaration must not grant the running worker extra files.
function validWorker(plan, worker) {
  if (!Array.isArray(plan?.paths) || !Array.isArray(worker?.groups)) return false;
  const { groups, unit, tree } = worker;
  if (Object.keys(worker).length !== 3 || typeof tree !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(tree) ||
      groups.length !== plan.work_units || !Number.isInteger(unit) || unit < 1 || unit > groups.length) return false;
  const remaining = new Set(plan.paths.map(citePath));
  for (const files of groups) {
    if (!Array.isArray(files) || !files.length) return false;
    for (const file of files) {
      if (typeof file !== "string" || !file || file !== citePath(file) || /^[a-z]:/i.test(file) ||
          file.includes("\0") || !remaining.delete(file)) return false;
    }
  }
  return remaining.size === 0;
}

// States recorded before the plan existed have none and stay valid. The texts
// of --decision (E4.16) are kept only when there is one, so older plans keep
// their four fields.
function validatePlan(plan, fail) {
  if (plan === undefined) return;
  const decisions = plan?.decisions === undefined || (isTextList(plan.decisions) && plan.decisions.length > 0 && plan.decision === true);
  const valid =
    plan !== null &&
    typeof plan === "object" &&
    isTextList(plan.paths) &&
    Number.isInteger(plan.work_units) &&
    plan.work_units >= 1 &&
    typeof plan.decision === "boolean" &&
    isTextList(plan.operations) &&
    decisions &&
    Object.keys(plan).length === (plan.decisions === undefined ? 4 : 5);
  if (!valid) fail("plan must hold its paths, work_units (at least 1), decision and operations, and the texts of its decisions if any");
}

// The declared architecture references (E3.1): an ADR or quality scenario,
// its impact once declared with the reason, and the new ADR that amends or
// supersedes an ADR. States recorded before E3.1 have none and stay valid.
function validateImpacts(impacts, fail) {
  if (impacts === undefined) return;
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const seen = new Set();
  for (const entry of impacts) {
    const label = `impact ${entry?.kind}:${entry?.id}`;
    if (entry == null || !REFERENCE_KINDS.includes(entry.kind) || !isText(entry.id)) {
      fail("an impact needs a kind (adr or scenario) and an id");
      continue;
    }
    if (seen.has(`${entry.kind}:${entry.id}`)) fail(`${label} is declared twice`);
    seen.add(`${entry.kind}:${entry.id}`);
    for (const key of Object.keys(entry)) {
      if (!["kind", "id", "impact", "reason", "previous", "record"].includes(key)) fail(`${label} has unknown field ${key}`);
    }
    if (entry.impact === null) {
      if (entry.reason !== undefined || entry.record !== undefined || entry.previous !== undefined) fail(`${label} has a reason, record or previous impact before its impact`);
      continue;
    }
    if (!IMPACTS.includes(entry.impact)) fail(`${label} must be one of ${IMPACTS.join(", ")}`);
    if (!isText(entry.reason)) fail(`${label} needs the reason for its impact`);
    // E1.69: what a raised impact replaced, oldest first, each lower than the next.
    if (entry.previous !== undefined) {
      const steps = Array.isArray(entry.previous) ? [...entry.previous, entry] : [];
      const rank = (step) => (GATED_IMPACTS.includes(step?.impact) ? 2 : ["none", "conforms"].indexOf(step?.impact));
      const raised = steps.length > 1 && steps.every((step, index) => isText(step?.reason) && (index === 0 ? rank(step) >= 0 : rank(step) > rank(steps[index - 1])));
      const plain = steps.slice(0, -1).every((step) => Object.keys(step).every((key) => ["impact", "reason"].includes(key)));
      if (!raised || !plain) fail(`${label}: previous lists the lower impacts it was raised from, each with its reason`);
    }
    if (entry.record !== undefined && (!isText(entry.record) || entry.kind !== "adr" || !RECORDED_IMPACTS.includes(entry.impact))) {
      fail(`${label}: only an ADR amended or superseded names its new record`);
    }
  }
}

// The run keeps its failure. Only an identical observation on the change's
// base permits closing with a warning (E1.70).
function sameFitnessFailure(run, base) {
  const prior = run.baseline;
  return run.purpose === "fitness" && /^adr:.+/.test(run.ref) && run.exit_code > 0 && !run.timed_out &&
    typeof base === "string" && base.length > 0 && prior?.base === base &&
    prior.ref === run.ref && prior.command === run.command && prior.exit_code === run.exit_code &&
    SHA256.test(run.output_sha256) && prior.output_sha256 === run.output_sha256 && !prior.error;
}

function validateImpactEvidence(entry, state, runIndex, fail) {
  const detail = entry.detail || {};
  if (!(Array.isArray(detail.refs) && detail.refs.length > 0)) fail(`evidence ${entry.id} must name the declared references it settles`);
  if (detail.fitness === undefined && detail.baseline_failures === undefined) {
    if (detail.tree !== undefined) fail(`evidence ${entry.id} must name its fitness runs on that tree`);
    return;
  }
  // Moving the base preserves historical evidence and reopens checks-pass.
  const current = state.obligations.some((o) => o.id === entry.obligation && Array.isArray(o.evidence) && o.evidence.includes(entry.id));
  const pending = state.obligations.some((o) => o.id === "checks-pass" && o.status === "pending");
  const valid = (id, passed) => {
    const run = runIndex.has(id) ? state.runs[runIndex.get(id)] : null;
    if (!run || run.purpose !== "fitness" || run.tree !== detail.tree) return false;
    if (passed) return run.exit_code === 0;
    if (!Array.isArray(detail.refs) || !detail.refs.some((ref) => String(ref).startsWith(`${run.ref} `))) return false;
    return sameFitnessFailure(run, state.base) || ((!current || pending) && Array.isArray(state.base_moves) &&
      state.base_moves.some((move) => sameFitnessFailure(run, move?.from)));
  };
  const matches = (ids, passed) => ids === undefined || (Array.isArray(ids) && ids.length > 0 && ids.every((id) => valid(id, passed)));
  if (!SHA256.test(detail.tree || "") || !matches(detail.fitness, true) || !matches(detail.baseline_failures, false)) {
    fail(`evidence ${entry.id} needs passing fitness runs or identical ADR failures on the base, all bound to its tree`);
  }
}

// The manual evidence of a fitness function no command checks (REQ-idd-022):
// one entry per declared reference, kept for the record, never an obligation's
// evidence. States recorded before E3.3 have none and stay valid.
function validateAttestations(state, fail) {
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const declared = new Set((state.impacts || []).map((entry) => `${entry?.kind}:${entry?.id}`));
  const seen = new Set();
  for (const entry of state.attestations || []) {
    const key = `${entry?.kind}:${entry?.id}`;
    const keys = entry && typeof entry === "object" ? Object.keys(entry) : [];
    if (!REFERENCE_KINDS.includes(entry?.kind) || !isText(entry.id) || !isText(entry.evidence) || !isText(entry.recorded_at) || keys.length !== 4) {
      fail("an attestation needs a kind (adr or scenario), an id, its evidence and recorded_at");
      continue;
    }
    if (!declared.has(key)) fail(`attestation ${key} names no declared reference`);
    if (seen.has(key)) fail(`attestation ${key} is recorded twice`);
    seen.add(key);
  }
}

function isIntentAmbiguous(state) {
  return state.gates.some((gate) => gate.id === "ambiguous-intent" && gate.status === "open");
}

/**
 * The risk level of a change and what sustains it (E1.79, REQ-idd-035):
 * `source` is `kind`, `signal`, with the `signal` id, or `model`, for the
 * level ospec record risk raised it to; on a tie the table's cause wins. Null
 * while the intent has no kind.
 */
function riskOf(state) {
  const kind = state?.intent?.kind;
  if (!Object.hasOwn(RISK_TABLE.kinds, kind ?? "")) return null;
  let risk = { level: RISK_TABLE.kinds[kind], source: "kind", reason: `kind ${kind}` };
  for (const signal of state.signals || []) {
    const level = Object.hasOwn(RISK_TABLE.signals, signal.id) ? RISK_TABLE.signals[signal.id] : null;
    if (level && riskRank(level) > riskRank(risk.level)) risk = { level, source: "signal", signal: signal.id, reason: signal.reason };
  }
  const raise = state.risk_raise;
  if (raise && riskRank(raise.level) > riskRank(risk.level)) risk = { level: raise.level, source: "model", reason: raise.reason };
  return risk;
}

/**
 * The size of a change for its execution profile (E1.94): the files of its
 * plan and of `diff.paths`, each once in the spellings citePath reads as one
 * (`./a`, `a/./b`, `a//b`, a trailing slash), and the `diff.lines` added and
 * deleted. A path with `..` or an absolute one counts as written.
 */
function changeSize(state, { paths = [], lines = 0 } = {}) {
  const files = [...(state?.plan?.paths || []), ...paths].map((file) => citePath(file) ?? file);
  return { files: new Set(files).size, lines };
}

const plural = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;

function profileFloors(userProfile) {
  if (!userProfile || typeof userProfile !== "object") return null;
  const name = typeof userProfile.name === "string" ? userProfile.name.trim() : "";
  if (!name) return null;
  const model = typeof userProfile.model === "string" && userProfile.model.trim() ? userProfile.model.trim() : undefined;
  const effort_floor = typeof userProfile.effort === "string" && EFFORT_LEVELS.includes(userProfile.effort) ? userProfile.effort : undefined;
  if (!model && !effort_floor) return null;
  const parts = [];
  if (model) parts.push(`model ${model}`);
  if (effort_floor) parts.push(`effort floor ${effort_floor}`);
  return { saved_profile: name, ...(model ? { model } : {}), ...(effort_floor ? { effort_floor } : {}), summary: parts.join(", ") };
}

/**
 * The execution profile of an agent (E1.94, E1.170, E1.171, REQ-idd-036): its
 * `tier`, the lowest the session may launch it with, never below `floor`, the
 * agent's tier in models.yaml (one outside PROFILE_TIERS counts as `session`);
 * its `effort_cap`, the highest effort; and when a saved user profile fixes
 * this role, `saved_profile`, `model` and/or `effort_floor` as floors the
 * session scales up if the task requires it. Null without a risk level.
 */
function executionProfile({ level, floor, files = 0, lines = 0, userProfile } = {}) {
  if (!Object.hasOwn(EXECUTION_PROFILE.levels, level ?? "")) return null;
  const own = PROFILE_TIERS.includes(floor) ? floor : "session";
  const large = files > EXECUTION_PROFILE.large.files || lines > EXECUTION_PROFILE.large.lines;
  const raise = EXECUTION_PROFILE.levels[level];
  const tier = raise.tier && PROFILE_TIERS.indexOf(raise.tier) > PROFILE_TIERS.indexOf(own) ? raise.tier : own;
  const size = `${plural(files, "file")} and ${plural(lines, "line")}${large ? ", large" : ""}`;
  const choice = tier === own ? `the floor ${own}` : `${tier} above the floor ${own}`;
  const saved = profileFloors(userProfile);
  if (!saved) {
    return { tier, effort_cap: EXECUTION_PROFILE.effort_cap, reason: `risk ${level}, ${size}: ${choice}` };
  }
  const { summary, ...fields } = saved;
  return {
    tier,
    effort_cap: EXECUTION_PROFILE.effort_cap,
    ...fields,
    reason: `risk ${level}, ${size}: ${choice}; profile ${saved.saved_profile} (${summary})`,
  };
}

/**
 * The execution profile of the pre-change explorer (E1.171): returned only
 * when the active saved profile fixes the `explorer` role, so `inferido` keeps
 * the explorer's delegation block unchanged.
 */
function explorerProfile({ floor = "session", userProfile } = {}) {
  const saved = profileFloors(userProfile);
  if (!saved) return null;
  const own = PROFILE_TIERS.includes(floor) ? floor : "session";
  const { summary, ...fields } = saved;
  return {
    tier: own,
    effort_cap: EXECUTION_PROFILE.effort_cap,
    ...fields,
    reason: `explorer: profile ${saved.saved_profile} (${summary})`,
  };
}

// The features that ask at least one category (E1.75, REQ-idd-018).
const RISKY_FEATURE = "a feature with a public contract, persistent data or a security boundary";

// The cause of a high level, as the refusals and the owed question name it.
function riskLabel(risk) {
  return risk.source === "signal" ? risk.reason : `risk ${risk.level}, raised by the model (${risk.reason})`;
}

// The feature that owes a question, and why.
function riskyFeature(risk) {
  return `${riskLabel(risk)}: ${risk.source === "signal" ? RISKY_FEATURE : `a feature of risk ${risk.level}`}`;
}

// The risk a feature owes a question for (E1.75, E1.79, REQ-idd-018): a
// feature of level high, from a public contract, persistent data, a security
// boundary or the model's raise, whose coverage asks no category. Null
// otherwise, and for any other kind.
function unaskedRisk(state) {
  const coverage = state?.facts?.coverage;
  if (state?.intent?.kind !== "feature" || !Array.isArray(coverage)) return null;
  if (coverage.some((entry) => entry?.category !== "scope" && typeof entry?.question === "string")) return null;
  const risk = riskOf(state);
  return risk?.level === "high" ? risk : null;
}

// The question an open feature owes, with its reason, asked where open-facts
// sits in the gate order: an open gate before it is answered first.
function owedQuestion(state) {
  const risk = state?.status === "open" ? unaskedRisk(state) : null;
  if (!risk) return null;
  if (state.gates.some((gate) => gate.status === "open" && GATES.indexOf(gate.id) < GATES.indexOf("open-facts"))) return null;
  return { ...(risk.signal ? { signal: risk.signal } : { risk: risk.level }), reason: `${riskyFeature(risk)} asks at least one category` };
}

function canWithdraw(state, obligationId) {
  for (const signal of state.signals) {
    if (SIGNAL_BY_ID.get(signal.id)?.obligation === obligationId) {
      return { ok: false, reason: `signal ${signal.id} still derives ${obligationId}` };
    }
  }
  return { ok: true };
}

// The obligations an active signal derives that the state lost or withdrew.
// The commands never leave one (addSignal adds or reopens it, canWithdraw
// refuses the withdrawal), so only a hand edit does (B2): close refuses it and
// `ospec check` reopens it.
function signalGaps(state) {
  const gaps = [];
  for (const signal of state.signals) {
    const id = SIGNAL_BY_ID.get(signal.id)?.obligation;
    const obligation = state.obligations.find((entry) => entry.id === id);
    if (!obligation || obligation.status === "withdrawn") {
      gaps.push({ obligation: id, signal: signal.id, status: obligation ? "withdrawn" : "missing" });
    }
  }
  return gaps;
}

function canClose(state) {
  const blocking = [
    ...(state.worker ? ["worker-return"] : []),
    ...state.obligations.filter((o) => o.status === "pending").map((o) => o.id),
    ...state.gates.filter((g) => g.status === "open").map((g) => `gate:${g.id}`),
  ];
  return { ok: blocking.length === 0, blocking };
}

module.exports = {
  ABANDON_GATE,
  ANSWER_RETRACTABLE_SIGNALS,
  ARCHIVE_ROOT,
  AUTO_RUN_MAX,
  BASE_GATE,
  CHANGE_ID_PATTERN,
  CHANGE_ROOT,
  CHANGE_STATUSES,
  CLOSE_TIME,
  DECISIONS_MARKERS,
  DECISIONS_ROOT,
  DEFAULT_MODE,
  DELEGABLE_GATES,
  DELEGATED_SOURCE,
  DIALOG_SOURCE,
  EFFORT_LEVELS,
  EVIDENCE_KINDS,
  EXECUTION_PROFILE,
  EVIDENCE_MARKERS,
  GATED_IMPACTS,
  GATES,
  GATE_QUESTIONS,
  GATE_SOURCES,
  GATE_STATUSES,
  IMPACTS,
  INTENT_KINDS,
  LIVING_DOC_FILE,
  LIVING_DOC_SECTIONS,
  LOG_MARKERS,
  MODES,
  OBLIGATIONS,
  OBLIGATION_STATUSES,
  OPTIONS_MAX,
  OPTIONS_MIN,
  OPTION_GATES,
  PLAN_MARKERS,
  PROFILE_TIERS,
  RECORDED_IMPACTS,
  REFERENCE_KINDS,
  RUN_EVIDENCE,
  RAISED_RISK_LEVELS,
  RETRACTABLE_SIGNALS,
  RISKY_FEATURE,
  RISK_LEVELS,
  RISK_TABLE,
  RUN_PURPOSES,
  SIGNALS,
  SIGNAL_SOURCES,
  STATE_FIELDS,
  STATE_FILE,
  STATE_SCHEMA,
  USER_DECISION_GATE,
  USER_SOURCES,
  canClose,
  canWithdraw,
  changeSize,
  counterproofDetected,
  counterproofDetects,
  currentOptions,
  assessedOptions,
  compareOptions,
  delegatedAnswers,
  deriveObligations,
  executionProfile,
  explorerProfile,
  gateQuestions,
  isAutoRunId,
  isIntentAmbiguous,
  optionText,
  owedQuestion,
  resolveMode,
  riskLabel,
  riskOf,
  riskyFeature,
  sameFitnessFailure,
  signalGaps,
  unaskedRisk,
  userLog,
  validPartialCoverage,
  validWorker,
  validateState,
};
