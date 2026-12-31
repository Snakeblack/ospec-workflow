"use strict";

// Pure, deterministic reads of idd-state/v1 and supplied check and knowledge
// context for `ospec next` and `ospec status` (REQ-idd-011, REQ-idd-021). The
// same inputs yield the same output, whatever order the state's signals were
// recorded in.

const { ANSWER_RETRACTABLE_SIGNALS, CHANGE_ROOT, DECISIONS_ROOT, GATES, GATE_QUESTIONS, IMPACTS, INTENT_KINDS, LIVING_DOC_FILE, OBLIGATIONS, OPTIONS_MAX, OPTIONS_MIN, OPTION_GATES, RECORDED_IMPACTS, RUN_EVIDENCE, SIGNALS, USER_DECISION_GATE, changeSize, assessedOptions, delegatedAnswers, executionProfile, explorerProfile, gateQuestions, owedQuestion, riskOf } = require("./idd-contract.js");
const { configureChecksStep } = require("./idd-checks-config.js");
const { COVERAGE_RULES, citePath, featureCommand, featureQuestions, projectCategories, recordedCoverageArgs, recordedFeatureCommand, shellArg } = require("./idd-facts.js");
const { REVIEW_BUDGET_LINES } = require("./team-profile.js");
const { ANSWER_CONFIRMS } = require("./idd-record.js");
const { classifyPath } = require("./idd-signals.js");
const { delegationOutcome, reconcileDelegation, recoveryDiagnostic } = require("./delegation-outcomes.js");
const { incompleteReview, requestLog, reviewDelegation, trustReason } = require("./idd-review.js");

// Order in which pending obligations are worked: evidence produced while
// building comes first, checks run on the finished diff, and the living
// document is confirmed current at close (REQ-idd-004).
const WORK_ORDER = Object.freeze([
  "repro-test",
  "tdd-red-green",
  "boundary-tests",
  "contract-spec-and-test",
  "migration-compat-and-test",
  "adr-impact-declaration",
  "trust-review",
  "checks-pass",
  "living-doc",
]);

const EVIDENCE_BY_OBLIGATION = new Map(OBLIGATIONS.map((obligation) => [obligation.id, obligation.evidence]));

// The ospec command that records each obligation's evidence (REQ-idd-014).
const HOW = Object.freeze({
  "checks-pass": (change) => `ospec check --change ${change}; a run that reports tests 0 is not evidence`,
  "boundary-tests": (change) =>
    `ospec check --change ${change} after the diff adds a test for the product code; the output must report tests greater than 0, and the test must fail against the base product`,
  "repro-test": (change) =>
    `ospec run --change ${change} --obligation repro-test --command "<test>": once failing before the fix, again passing after it, with the test in a test file of the diff; it must also fail against the base product`,
  "tdd-red-green": (change) =>
    `ospec run --change ${change} --obligation tdd-red-green --command "<test>" [--unit <name>]: failing before the code, passing after it, with the test in a test file of the diff; it must also fail against the base product`,
  // The project's own patterns, so the agent need not read the CLI to learn
  // what counts as a contract document (#400).
  "contract-spec-and-test": (change, { contractPatterns } = {}) =>
    contractPatterns
      ? `in one diff, touch a contract document (${contractPatterns.documents.join(", ")}) and its test (${contractPatterns.tests.join(", ")}), then ospec check --change ${change}; if the project keeps its contract elsewhere, write contracts.documents to idd/config.yaml and run ospec check, which opens checks-changed for the user's approval`
      : `in one diff, touch a contract document and its test (contracts.documents and contracts.tests of idd/config.yaml), then ospec check --change ${change}`,
  "living-doc": (change) =>
    `the CLI writes the Plan of idd/${change}/change.md from --path and its Decisions from --decision "<text>"; add by hand what they leave out, then ospec close --change ${change}`,
  "trust-review": (change) =>
    `ospec review start --change ${change}, dispatch review-trust on the returned paths with the returned profile, as references/delegation.md of the idd skill says, then ospec review record --change ${change} --result '<findings json>'`,
  "migration-compat-and-test": (change) =>
    `ospec run --change ${change} --obligation migration-compat-and-test --command "<migration test>" --plan "<compatibility or rollback>"`,
  "adr-impact-declaration": (change) =>
    `ospec record impact --change ${change} (--adr <id> | --quality <id>) --impact <none|conforms|amends|supersedes|contradicts> --reason "<why>" [--record <new ADR>], then ospec check --change ${change}`,
});

// The literal command of each step (E1.45, B5): the agent runs it as written,
// filling in only the <placeholders> the CLI cannot know. After a red run, the
// command of that run replaces "<test>", so the green run repeats it exactly.
const INTENT_FACTS = '((--open-fact "<question>")... (--compare <n>=<JSON|preference> --option <n>="<label>: <why>")... | --no-open-facts --basis "<why>")';
const INTENT_FIELDS = `--kind <${INTENT_KINDS.join("|")}> --summary "<what>" --acceptance "<observable result>" ${INTENT_FACTS}`;
const USER_ANSWER = '--answer "<the user\'s words>" --source user';

// The run purpose of each obligation `ospec run` proves.
const RUN_PURPOSE = Object.freeze({
  "repro-test": RUN_EVIDENCE["repro-run-pair"],
  "tdd-red-green": RUN_EVIDENCE["tdd-red-green"],
  "migration-compat-and-test": RUN_EVIDENCE["migration-test"],
});

function runCommand(state, obligation, placeholder, extra = "") {
  const stale = state.obligations.find((entry) => entry.id === obligation)?.stale_pairs?.[0];
  const runs = (state.runs || []).filter((run) => run.purpose === RUN_PURPOSE[obligation]);
  const prior = stale ? runs.find((run) => run.id === stale.green) : runs.findLast((run) => run.exit_code !== 0);
  let unit = obligation === "tdd-red-green" && !stale ? " --unit <name>" : "";
  if (prior?.unit && (stale || obligation === "tdd-red-green")) unit = ` --unit ${/^[\w.-]+$/.test(prior.unit) ? prior.unit : shellArg(prior.unit)}`;
  return `ospec run --change ${state.change} --obligation ${obligation} --command ${prior ? shellArg(prior.command) : `"${placeholder}"`}${unit}${extra}`;
}

// The first declared reference without its impact, then the first ADR amended
// or superseded without its new ADR, or the check that settles the rest of
// the declaration.
function impactCommand(state) {
  const impacts = state.impacts || [];
  const next = impacts.find((entry) => entry.impact == null);
  if (next) return `ospec record impact --change ${state.change} --${next.kind === "adr" ? "adr" : "quality"} ${next.id} --impact <${IMPACTS.join("|")}> --reason "<why>"`;
  const unrecorded = impacts.find((entry) => entry.kind === "adr" && RECORDED_IMPACTS.includes(entry.impact) && !entry.record);
  if (unrecorded) return `ospec record impact --change ${state.change} --adr ${unrecorded.id} --record "<new ADR under ${DECISIONS_ROOT}/>"`;
  return `ospec check --change ${state.change}`;
}

const OBLIGATION_COMMAND = Object.freeze({
  "repro-test": (state) => runCommand(state, "repro-test", "<test>"),
  "tdd-red-green": (state) => runCommand(state, "tdd-red-green", "<test>"),
  "migration-compat-and-test": (state) => runCommand(state, "migration-compat-and-test", "<migration test>", ' --plan "<compatibility or rollback>"'),
  "adr-impact-declaration": impactCommand,
  "trust-review": (state) => `ospec review start --change ${state.change}`,
  "living-doc": (state) => `ospec close --change ${state.change}`,
});

// The obligations ospec check settles. Once only they and the living document
// are pending, with every declared impact recorded, the check closes the
// change in the same call (E4.15).
const CHECK_SETTLED = Object.freeze(["boundary-tests", "contract-spec-and-test", "adr-impact-declaration", "checks-pass"]);

function closesWithCheck(state, pending) {
  const impacts = state.impacts || [];
  const settled = (id) => CHECK_SETTLED.includes(id) && (id !== "adr-impact-declaration" || (impacts.length > 0 && impacts.every((entry) => entry.impact != null)));
  return pending.every(({ id }) => id === "living-doc" || settled(id));
}

function obligationCommand(state, obligation, pending) {
  const check = `ospec check --change ${state.change}`;
  let command = OBLIGATION_COMMAND[obligation] ? OBLIGATION_COMMAND[obligation](state) : check;
  // ospec check asks for a missing declaration before it runs anything
  // (E1.113), so the step that would run it records the declaration first.
  if (command === check && pending.some(({ id }) => id === "adr-impact-declaration")) command = impactCommand(state);
  return command === check && closesWithCheck(state, pending) ? `${check} --close` : command;
}

// The active signal the user's answer may retract (#416, E1.58, E1.50) that
// derives `obligation`, or null. Only the diff says whether the answer
// applies: ospec next reads it, the session hooks name the way out.
function answerSignalOf(state, obligation) {
  const signal = state.signals.find(({ id }) => ANSWER_RETRACTABLE_SIGNALS.includes(id) && SIGNALS.find((entry) => entry.id === id).obligation === obligation);
  return signal ? signal.id : null;
}

// The retraction the user's answer makes instead of the obligation, for the
// hits it covers: the agent asks, and never answers for the user.
function retractStep(change, { signal, hits }) {
  return {
    signal,
    confirms: ANSWER_CONFIRMS[signal],
    hits: [...hits],
    command: `ospec record retract --change ${change} --signal ${signal} --reason "<why>" ${USER_ANSWER}`,
  };
}

function retractOffer({ signal, confirms, command }) {
  return `or, if the user confirms ${confirms}, retract ${signal} with their words: ${command}`;
}

function gateCommand(state, gate) {
  if (gate === "ambiguous-intent") {
    return `ospec record intent --change ${state.change} --request ${shellArg(state.intent.request)} ${INTENT_FIELDS} ${USER_ANSWER}`;
  }
  return `ospec record gate --change ${state.change} --gate ${gate} --resolve ${USER_ANSWER}`;
}

// Obligations whose evidence runs the declared checks: without one, the next
// step is to configure them.
const CHECKS_REQUIRED = Object.freeze(["checks-pass", "contract-spec-and-test"]);

// Signals that mark an architecture boundary: a change that crosses one and
// declares no ADR may be making an architecture decision (E3.1).
const BOUNDARY_SIGNALS = Object.freeze(["public-contract", "persistent-data", "security-boundary"]);

// The promotion check (E3.1): a suggestion, never a gate. It asks the agent to
// weigh an ADR when the change crosses a boundary without declaring one; a
// development decision stays in the living document.
function adrSuggestion(state) {
  if (state.status !== "open" || state.signals.some((signal) => signal.id === "adr-or-quality-attribute")) return null;
  const boundary = state.signals.find((signal) => BOUNDARY_SIGNALS.includes(signal.id));
  if (!boundary) return null;
  return {
    id: "adr-promotion",
    reason: boundary.reason,
    how: `if the change takes an architecture decision, propose an ADR under ${DECISIONS_ROOT}/ to the user and declare the ADRs it touches with ospec signals --change ${state.change} --adr <id>; a development decision stays in ${CHANGE_ROOT}/${state.change}/${LIVING_DOC_FILE}`,
  };
}

// The steps taken before anything is built: only there is the foundation
// suggestion offered (E4.10).
const FOUNDATION_STEPS = Object.freeze(["open-change", "resolve-gate", "declare-plan"]);

// The documentation foundation writes: any file under them means the project
// has started recording its product or architecture.
const FOUNDATION_ROOTS = Object.freeze(["docs/product/", "docs/architecture/"]);

// The foundation suggestion (E4.10): a suggestion, never a gate, while the
// project's files hold no source code, product or test, and nothing under
// docs/product or docs/architecture. Without a file list there is none.
function foundationSuggestion(files) {
  if (!files) return null;
  if (files.some((file) => ["product", "test"].includes(classifyPath(file)) || FOUNDATION_ROOTS.some((root) => file.startsWith(root)))) return null;
  return {
    id: "foundation",
    reason: "the project has no source code and no docs/product or docs/architecture",
    how: "offer the user the foundation skill before the first change, as an option: it records the product docs, ADRs and idd/config.yaml and writes no code; if the user declines, go on with the change",
  };
}

// The plan is declared once `ospec signals` recorded it, or once the change
// has evidence of its own: a signal the diff derived or a run the CLI observed
// (E1.11). States recorded before the plan existed are judged by the latter.
function planDeclared(state) {
  return state.plan != null || state.signals.some((signal) => signal.source === "diff") || (state.runs || []).length > 0;
}

function declarePlanStep(change) {
  return {
    action: "declare-plan",
    how: `ospec signals --change ${change} [--path <file>]... [--work-units <n>] [--decision "<text>"]... [--operation <op>]`,
    command: `ospec signals --change ${change} [--path <file>]...`,
  };
}

// The record intent a feature that owes a question runs (E1.75): its intent
// and cites as recorded, for the agent to turn one cite into a question. The
// step names the signal that owes it, or the level the model raised (E1.79).
function askOpenFactsStep(state, owed) {
  const cites = recordedCoverageArgs(state.facts.coverage);
  return {
    action: "ask-open-facts",
    ...(owed.signal ? { signal: owed.signal } : { risk: owed.risk }),
    how:
      `${owed.reason}. ` +
      'Run this record intent with the --cite or --quote of at least one category replaced by --open-fact <category>:"<question>" and its options, --compare <category>=<JSON|preference> --option <category>="<label>: <why>", 2 to 4 with the recommended first; the other categories keep their cite, and the summary, acceptance and request stay the same. ' +
      "The questions open open-facts.",
    command: `${recordedFeatureCommand(state)} ${cites.join(" ")}`,
  };
}

function byWorkOrder(left, right) {
  return WORK_ORDER.indexOf(left.id) - WORK_ORDER.indexOf(right.id);
}

function byGateOrder(left, right) {
  return GATES.indexOf(left.id) - GATES.indexOf(right.id);
}

function firstDecision(state, openGates) {
  return state.status === "open" && !state.pause_reason && openGates.length > 0 ? pendingDecision(state, openGates[0]) : null;
}

function pendingDecision(state, gate) {
  const reason = gate.id === "ambiguous-intent" ? state.intent.request : gate.reason;
  const decision = { gate: gate.id, question: GATE_QUESTIONS[gate.id] };
  if (reason) decision.reason = reason;
  if (gate.id === "open-facts") decision.questions = gateQuestions(state, gate);
  // The removed lines the answer covers: each one is the user's to judge.
  if (gate.id === "contract-removal") decision.questions = [...gate.hits];
  // The agent's own question, as it asked it.
  if (gate.id === "user-decision") decision.questions = [gate.reason];
  // The change that replaces the abandoned one, when the agent named one.
  if (gate.id === "abandon" && gate.superseded_by) decision.superseded_by = gate.superseded_by;
  // The move the user approves: nothing of it is the agent's to summarize.
  if (gate.id === "base-moved") {
    Object.assign(decision, { from: gate.from, to: gate.to, commits: gate.commits, paths: gate.paths, archived: gate.archived });
    decision.questions = [
      `the base moves from ${gate.from} to ${gate.to}, past ${gate.commits} ${gate.commits === 1 ? "commit" : "commits"}`,
      `paths that leave the diff: ${gate.paths.join(", ") || "none"}`,
      `changes archived in between: ${gate.archived.join(", ") || "none"}`,
    ];
  }
  // The options of each question, the recommended one first, each with its
  // why (E1.158): what the chat, the dialog of ospec-workflow-mod and an
  // automatic run read alike.
  const options = OPTION_GATES.includes(gate.id) ? assessedOptions(state, gate) : [];
  if (options.length > 0) decision.options = options;
  return decision;
}

// What the dialog of the Claude Code mod ospec-workflow-mod shows of the open
// gate `gate` and sends to record gate --stdin as `shown` (E1.82): its id,
// question, reason, questions, the change that replaces an abandoned one and,
// when the gate has them, the options of its questions (E1.158), as next
// gives them.
function dialogView(state, gate) {
  const { gate: id, question, reason, questions, superseded_by: supersededBy, options = [] } = pendingDecision(state, gate);
  const shown = [id, question, reason ?? null, questions ?? [], supersededBy ?? null];
  // The options follow only on a gate that has them, so a gate without them
  // shows what v2.214.0 showed and a mod and a CLI of either version agree on
  // it (E1.158); their keys in the order the mod writes them.
  if (options.length > 0) shown.push(options.map((entry) => ({ question: entry.question, options: entry.options.map(({ label, why }) => ({ label, why })) })));
  return JSON.stringify(shown);
}

// How the questions the user answers in their own words are asked (E1.158):
// each with its options, as the dialog of ospec-workflow-mod and an automatic
// run read them; a question without them goes to the chat once it has them.
const ASK_WITH_OPTIONS =
  "end your turn with each question of pending_decision and its options, in the user's language, the first marked as the recommended one and each with its why; " +
  "record what they chose as one line per question, <question> → <label>: <why>, or their own words, never a bare yes or no";

// The numbers, from 1, of the questions of `gate` without options.
function unoptioned(state, gate) {
  const optioned = new Set(assessedOptions(state, gate).map((entry) => entry.question));
  return gateQuestions(state, gate).flatMap((question, at) => (optioned.has(question) ? [] : [at + 1]));
}

// What a record that asked questions without options warns (E1.158): the
// dialog of ospec-workflow-mod leaves them to the chat, and an automatic run
// answers open-facts only once each has them (E1.159) and stops at
// user-decision.
const RUN_WITHOUT_OPTIONS = Object.freeze({ "open-facts": "cannot answer", [USER_DECISION_GATE]: "stops at" });

function unoptionedWarnings(state, id) {
  if (!OPTION_GATES.includes(id)) return [];
  const gate = state.gates.find((entry) => entry.id === id && entry.status === "open");
  const missing = gate ? unoptioned(state, gate) : [];
  if (missing.length === 0) return [];
  const one = missing.length === 1;
  return [
    `gate ${id}: ${one ? "question" : "questions"} ${missing.join(", ")} ${one ? "has" : "have"} no options, so the dialog of ospec-workflow-mod leaves ${one ? "it" : "them"} to the chat and an automatic run ${RUN_WITHOUT_OPTIONS[id]} ${one ? "it" : "them"}: ` +
      `give ${one ? "it" : "each"} ${OPTIONS_MIN} to ${OPTIONS_MAX} options, the recommended one first, as next says`,
  ];
}

// The record intent that gives the questions `missing`, by their number from
// 1, their options (E1.158): the same intent, which keeps its facts, with an
// --option for each. A feature declares its categories again as recorded and
// names each question by its category; any other kind keeps its open facts
// without declaring them and names each by its number.
function optionsIntentCommand(state, missing) {
  const { change, intent, facts } = state;
  const feature = Array.isArray(facts?.coverage);
  const batch = state.gates.find((gate) => gate.id === "open-facts" && gate.status === "open")?.questions;
  const asked = feature ? featureQuestions(facts.coverage).filter(({ question }) => !batch || batch.includes(question)) : null;
  const keys = missing.map((number) => (feature ? asked[number - 1].key : number));
  const head = feature
    ? [recordedFeatureCommand(state), ...recordedCoverageArgs(facts.coverage)]
    : [`ospec record intent --change ${change} --kind ${intent.kind} --summary ${shellArg(intent.summary)} --acceptance ${shellArg(intent.acceptance)}`];
  return [...head, ...keys.map((key) => `--compare ${key}="<JSON|preference>" --option ${key}="<label>: <why>"...`)].join(" ");
}

function askHow(state, gate) {
  const missing = unoptioned(state, gate);
  if (missing.length === 0) return ASK_WITH_OPTIONS;
  const run = gate.id === USER_DECISION_GATE
    ? `ospec record gate --change ${state.change} --gate ${USER_DECISION_GATE} --open --reason ${shellArg(gate.reason)} --compare "<JSON|preference|permission>" --option "<label>: <why>"...`
    : optionsIntentCommand(state, missing);
  const which = missing.length === 1 ? `question ${missing[0]} its options` : `questions ${missing.join(", ")} their options`;
  return `first give ${which}, ${OPTIONS_MIN} to ${OPTIONS_MAX} with the recommended one first: run ${run}; then ${ASK_WITH_OPTIONS}`;
}

// The steps where the branching decides something: the work starts on a
// branch, and the change is delivered once it closes.
const DELIVERY_STEPS = Object.freeze(["declare-plan", "close"]);

// A project that declares neither a profile nor delivery.branching gets the
// recommended value as a suggestion, never as a step (REQ-idd-023).
function branchingSuggestion(delivery) {
  return {
    id: "branching-undeclared",
    reason: `delivery.branching is not declared; ${delivery.branching} is recommended`,
    how: `propose delivery.branching: ${delivery.branching} to the user with its reasons, and write it to ${CHANGE_ROOT}/config.yaml only after approval`,
  };
}

// Close writes the changelog and proposes the release only once they are
// declared, so a value the profile recommends is still a suggestion
// (REQ-idd-025).
const CLOSE_ACTS_ON = Object.freeze({ changelog: "writes no changelog entry", release: "proposes no release" });

function closeOptionSuggestions(delivery) {
  return Object.entries(CLOSE_ACTS_ON)
    .filter(([key]) => delivery[key] && delivery[key].source !== "idd/config.yaml")
    .map(([key, until]) => ({
      id: `${key}-undeclared`,
      reason: `delivery.${key} is not declared; ${delivery[key].value} is recommended`,
      how: `propose delivery.${key}: ${delivery[key].value} to the user with its reasons, and write it to ${CHANGE_ROOT}/config.yaml only after approval; until then ospec close ${until}`,
    }));
}

// The language is the user's to declare: nothing recommends one, so the
// suggestion says where to read it from (REQ-idd-029).
function languageSuggestion() {
  return {
    id: "language-undeclared",
    reason: "delivery.language is not declared",
    how: "propose the language of the commit history, or the user's, as a tag (es, pt-BR)",
  };
}

// The build of a change handed to a worker with its own context window, when
// the project declares `delegation: auto`: only obligations a worker can work,
// of a change that is not docs and whose risk is above passive (E1.79). Gates,
// the trust review and close stay with the session that talks to the user,
// and so does the living document, which close confirms once nothing else is
// pending. The block carries the profile the worker is launched with
// (E1.94): from `workerFloor`, its tier in models.yaml, and the size of the
// plan and of `diffSize`, the `paths` and `lines` of the diff the caller reads.
const WORKER_AGENT = "idd-worker";
const MAIN_SESSION_OBLIGATIONS = Object.freeze(["trust-review", "living-doc"]);

// E1.169. Before the first edit the plan has paths and a unit count, but
// neither a diff nor a mapping from files to work units.
const LINES_PER_PATH = 25;

function splitCandidate(state, step) {
  return state.plan?.paths.length * LINES_PER_PATH > REVIEW_BUDGET_LINES &&
    (step.action === "configure-checks" || (step.action === "satisfy-obligation" && !MAIN_SESSION_OBLIGATIONS.includes(step.obligation))) &&
    !state.runs?.length && !state.signals.some(signal => signal.source === "diff");
}

function planSplit(plan) {
  const paths = [...new Set(plan.paths.map(file => citePath(file) ?? file))].sort();
  const estimated = paths.length * LINES_PER_PATH;
  if (estimated <= REVIEW_BUDGET_LINES) return null;
  const capacity = Math.floor(REVIEW_BUDGET_LINES / LINES_PER_PATH);
  const count = Math.min(paths.length, Math.max(plan.work_units, Math.ceil(paths.length / capacity)));
  // Keep neighbouring paths together and distribute the remainder up front.
  const changes = [];
  for (let start = 0; start < paths.length;) {
    const size = Math.ceil((paths.length - start) / (count - changes.length));
    changes.push({ unit: changes.length + 1, paths: paths.slice(start, start + size) });
    start += size;
  }
  return {
    id: "plan-split",
    reason: `estimated ${estimated} lines (${paths.length} files at ${LINES_PER_PATH} each) exceed the review budget of ${REVIEW_BUDGET_LINES}`,
    how: "before editing or delegating, propose this chain to the user and check the dependencies between units. The split is optional. Do not start another change automatically.",
    estimated_lines: estimated,
    budget_lines: REVIEW_BUDGET_LINES,
    changes,
  };
}

function delegationOf(state, nextStep, { delegation, workerFloor, diffSize, workerProfile }) {
  if (delegation !== "auto" || nextStep.action !== "satisfy-obligation" || MAIN_SESSION_OBLIGATIONS.includes(nextStep.obligation)) return null;
  const { level } = riskOf(state);
  if (state.intent.kind === "docs" || level === "passive") return null;
  return {
    agent: WORKER_AGENT,
    how: `in the main session, where the host has subagents, read references/delegation.md of the idd skill, ${state.worker ? "respect the active worker.paths" : "record worker-start before dispatch and worker-return on return"}, and hand the build to the ${WORKER_AGENT} agent with only the change id (${state.change}); if you are that worker, build here`,
    profile: executionProfile({ level, floor: workerFloor, ...changeSize(state, diffSize), userProfile: workerProfile }),
  };
}

// The reading of rule 1 before a change opens, handed under the same
// `delegation: auto` to a read-only explorer with its own context window: it
// gets the user's request and returns the paths, cites and candidate open
// facts record intent takes. Only the main session sees the request and
// can tell whether the explorer has enough context to read on its own.
const EXPLORER_AGENT = "idd-explorer";

function explorationOf(delegation, { explorerFloor, explorerProfile: userProfile } = {}) {
  if (delegation !== "auto") return null;
  const profile = explorerProfile({ floor: explorerFloor, userProfile });
  return {
    agent: EXPLORER_AGENT,
    how: `in the main session, where the host has subagents, read references/delegation.md of the idd skill. If the request depends on prior context or needs the content of a URL, skip the explorer and read in the main session, then keep the literal request in \`--request\`. Otherwise hand the reading of rule 1 to the ${EXPLORER_AGENT} agent with only the user's request, word for word, even if a URL is just a value. Open the change from its return, without rereading what it cites`,
    ...(profile ? { profile } : {}),
  };
}

function pauseOf(state) {
  return { reason: state.pause_reason, resume: `ospec resume --change ${state.change}` };
}

const REFACTOR_CHECK = {
  before: "Run this baseline before editing. After the edit, run the check again.",
  edit: "The baseline passed. Make the planned edit first, then run this check on the edited tree.",
  recheck: "Run this check on the edited tree before closing.",
};

function plannedPaths(state) {
  return [...new Set((state.plan?.paths ?? []).map(citePath))];
}

// E1.77 counts the request, when present, as an entry before Answer 1.
function spawnContext(state) {
  return { has_request: state.intent.request != null, ...requestLog(state) };
}

// A saved request identifies the operation, never the host process. Keep
// the diagnostic independent of report text, gate reasons and answers.
function reviewView(state, request = reviewDelegation(state)) {
  if (!state.reviews?.length) return {};
  if (!request) return { review_outcome: delegationOutcome({}, state) };
  const incomplete = incompleteReview(state);
  const outcome = delegationOutcome({ partial: Boolean(incomplete) }, state);
  const pending = state.status === "open" && state.obligations.some(o => o.id === "trust-review" && o.status === "pending");
  const preserved = ["candidate", "review history", `evidence ${outcome.evidence}`];
  if (request.role === "review-correction") preserved.push("frozen findings", "correction consumed");
  else if (state.reviews.at(-1).status === "correction-required") preserved.push("frozen findings");
  if (incomplete) preserved.push(`${incomplete.verified.length} verified`, `${incomplete.pending.length} pending`);
  const answers = state.gates.filter(g => g.status === "resolved").length;
  if (answers) preserved.push(`${answers} recorded answer${answers === 1 ? "" : "s"}`);

  const gate = state.gates.filter(g => g.status === "open").sort(byGateOrder)[0];
  const successor = "consider a successor only with changed reviewed code and available review budget";
  let resume = "follow the current step without resubmitting";
  if (pending) {
    if (state.pause_reason) resume = "wait for an explicit request to resume";
    else if (gate) resume = `wait for the existing ${gate.id} gate to be resolved`;
    else if (incomplete) {
      resume = incomplete.execution_digest
        ? `use ospec next --reconcile with the complete reply from the same execution, or ${successor}`
        : `keep the request blocked because IDD cannot identify the original execution. For new work, ${successor}`;
    } else if (request.pending) resume = "use ospec next --reconcile with host observations before acting on the existing request";
    else if (state.reviews.at(-1).status === "correction-required") resume = "correct the frozen blocking findings without repeating the review";
    else resume = successor;
  }
  return {
    // The full plan is read-only context. The frozen review paths and digest stay intact.
    ...(pending && request.pending && !state.pause_reason && !gate && !incomplete
      ? { spawn_context: { ...spawnContext(state), paths: plannedPaths(state) } } : {}),
    review_outcome: incomplete ? { ...outcome, incomplete } : outcome,
    execution_diagnostic: {
      operation: request.role, request_digest: request.digest,
      candidate_tree: typeof request.tree === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(request.tree) ? request.tree : "unknown",
      stage: outcome.stage, started: "unknown", cause: outcome.cause, preserved, pending, resume,
    },
  };
}

function nextForChange(state, { checks, candidateCommand, contractPatterns, knowledge, team, delivery, projectFiles, retract, delegation, workerFloor, diffSize, workerProfile, refactorPhase, automatic } = {}) {
  const pending = state.obligations
    .filter((obligation) => obligation.status === "pending")
    .sort(byWorkOrder)
    .map(({ id, signal }) => ({ id, signal, evidence: EVIDENCE_BY_OBLIGATION.get(id) }));
  const openGates = state.gates.filter((gate) => gate.status === "open").sort(byGateOrder);
  const livingDoc = state.obligations.some((o) => o.id === "living-doc" && o.status !== "withdrawn");
  const owed = owedQuestion(state);
  const request = reviewDelegation(state);

  let nextStep;
  if (state.status === "closed") {
    nextStep = { action: "none", command: null };
  } else if (state.status === "abandoned") {
    // Abandoned and still under idd/: the archive was interrupted.
    nextStep = { action: "abandon", command: `ospec abandon --change ${state.change}` };
  } else if (state.pause_reason) {
    nextStep = { action: "paused", command: null, ...pauseOf(state) };
  } else if (owed) {
    nextStep = askOpenFactsStep(state, owed);
  } else if (openGates.length > 0) {
    // Every gate is the user's decision, taken before the work it decides
    // (REQ-idd-008, REQ-idd-018), in gate order: ambiguous-intent first.
    nextStep = { action: "resolve-gate", gate: openGates[0].id, command: gateCommand(state, openGates[0].id) };
    if (OPTION_GATES.includes(openGates[0].id)) nextStep.how = askHow(state, openGates[0]);
  } else if (!planDeclared(state)) {
    // The plan is declared before anything is edited (E1.11).
    nextStep = declarePlanStep(state.change);
  } else if (pending.length > 0) {
    nextStep = { action: "satisfy-obligation", obligation: pending[0].id, evidence: pending[0].evidence };
    if (HOW[pending[0].id]) nextStep.how = HOW[pending[0].id](state.change, { contractPatterns });
    nextStep.command = obligationCommand(state, pending[0].id, pending);
    if (nextStep.obligation === "trust-review" && state.reviews?.length) {
      if (!request) {
        nextStep.how = "Recover the full review record before acting on this summary. Do not repeat the review.";
        nextStep.command = null;
      } else if (request.pending) {
        nextStep.how = incompleteReview(state) ? trustReason(state)
          : "On resume, use ospec next --reconcile as references/delegation.md says before acting on the existing request.";
        nextStep.command = `ospec next --change ${state.change} --reconcile '<json>' --json`;
      } else {
        nextStep.how = trustReason(state);
        if (state.reviews.at(-1).status === "correction-required") nextStep.command = `ospec review correct --change ${state.change}`;
      }
    }
    // The retraction the diff lets the user's answer make (`retract`, read by
    // the caller as record retract reads it): the obligation stays the step.
    if (retract?.hits?.length > 0 && retract.signal === answerSignalOf(state, pending[0].id)) {
      nextStep.retract = retractStep(state.change, retract);
      nextStep.how = `${nextStep.how}; ${retractOffer(nextStep.retract)}`;
    }
    if (checks?.length === 0 && CHECKS_REQUIRED.includes(pending[0].id)) {
      // The written checks run once the user approves them at checks-changed,
      // which this check opens (E1.49).
      nextStep = { ...configureChecksStep(candidateCommand), command: `ospec check --change ${state.change}` };
    }
  } else {
    nextStep = { action: "close", command: `ospec close --change ${state.change}` };
  }

  if (refactorPhase === "before" && nextStep.command?.startsWith("ospec check --change ") && nextStep.action === "satisfy-obligation") {
    nextStep.command = `ospec check --change ${state.change}`;
    nextStep.how = `${REFACTOR_CHECK.before} ${nextStep.how}`;
  } else if (refactorPhase === "edit" || refactorPhase === "recheck") {
    nextStep = {
      action: "satisfy-obligation",
      obligation: "checks-pass",
      evidence: EVIDENCE_BY_OBLIGATION.get("checks-pass"),
      command: `ospec check --change ${state.change}`,
      how: REFACTOR_CHECK[refactorPhase],
    };
  }

  const result = {
    change: state.change,
    status: state.status,
    intent: state.intent,
    // The level and what sustains it, computed on every read (E1.79).
    risk: riskOf(state),
    pending_obligations: pending,
    pending_decision: firstDecision(state, openGates),
    next_step: nextStep,
    knowledge_refs: livingDoc ? [`${CHANGE_ROOT}/${state.change}/${LIVING_DOC_FILE}`] : [],
  };
  // The ids of the knowledge of the touched components, with their currency,
  // and a warning for each stale or absent one (E3.2, REQ-idd-021). The caller
  // resolves them from disk; knowledge_refs keeps its meaning.
  const handOff = delegationOf(state, nextStep, { delegation, workerFloor, diffSize, workerProfile });
  if (handOff) {
    result.delegation = handOff;
    handOff.work_units = state.plan?.work_units ?? 1;
    handOff.paths = plannedPaths(state);
  }
  if (state.worker) {
    const { groups, unit } = state.worker;
    result.worker = { unit, paths: groups[unit - 1], command: `ospec record worker-return --change ${state.change}` };
    result.spawn_context = spawnContext(state);
  }
  Object.assign(result, reviewView(state, request));
  if (knowledge) {
    if (knowledge.project_facts?.length) result.project_facts = knowledge.project_facts;
    result.references = knowledge.references;
    result.warnings = knowledge.warnings;
    // The fitness functions of the change's references (E3.3, REQ-idd-022).
    if (knowledge.fitness) result.fitness = knowledge.fitness;
  }
  const suggestions = [!state.pause_reason && adrSuggestion(state), FOUNDATION_STEPS.includes(nextStep.action) && foundationSuggestion(projectFiles)].filter(Boolean);
  if (!automatic && diffSize?.paths?.length === 0 && splitCandidate(state, nextStep)) {
    const split = planSplit(state.plan);
    if (split) {
      suggestions.unshift(split);
      if (handOff) handOff.how = `present the plan-split suggestion first, then ${handOff.how}`;
    }
  }
  // How the change reaches the default branch, with its reasons and rules,
  // where it decides something (REQ-idd-023). A written delivery order
  // decides what an undeclared key would ask, so it suggests none.
  if (delivery && DELIVERY_STEPS.includes(nextStep.action)) {
    result.delivery = delivery;
    if (!delivery.order) {
      if (delivery.source === "recommended") suggestions.push(branchingSuggestion(delivery));
      suggestions.push(...closeOptionSuggestions(delivery));
      if (!delivery.language) suggestions.push(languageSuggestion());
    }
  }
  // The declared language on every step of a live change: documentation and
  // comments are written long before the delivery steps return its rules.
  if (delivery?.language && nextStep.action !== "none") result.language = delivery.language.value;
  if (suggestions.length > 0) result.suggestions = suggestions;
  // The delivery and mentorship the team profile decides (E3.4, REQ-idd-023).
  if (team) result.team = team;
  return result;
}

// A resume query must not also tell the caller to launch a second agent.
function reconcileNext(next, state, observation, workspace) {
  const step = next.next_step;
  if (["paused", "resolve-gate", "ask-open-facts", "choose-change", "abandon", "none"].includes(step.action)) return next;
  const recovery = reconcileDelegation(state, observation, workspace);
  if (["record", "validate", "first-dispatch"].includes(recovery.action) && step.obligation !== "trust-review") {
    recovery.action = "blocked";
  }
  const { delegation, ...view } = next;
  if (!["fallback", "already-recorded"].includes(recovery.action)) {
    const execution = state && incompleteReview(state) ? " --execution-id <id>" : "";
    const command = recovery.action === "first-dispatch" ? `ospec review start --change ${state.change}`
      : ["record", "validate"].includes(recovery.action) ? `ospec review ${recovery.action} --change ${state.change} --result @<file>${execution}`
        : null;
    view.next_step = { action: "reconcile-delegation", command };
  }
  const saved = state && observation.change === state.change ? next.execution_diagnostic : undefined;
  return { ...view, recovery, execution_diagnostic: recoveryDiagnostic(recovery, observation, saved) };
}

function nextForProject(states, { change, ...context } = {}) {
  if (change) {
    const state = states.find((entry) => entry.change === change);
    if (!state) throw new Error(`unknown change: ${change}`);
    return nextForChange(state, context);
  }
  const open = states.filter((state) => state.status === "open");
  if (open.length === 0) {
    // A feature gets the template of the categories its project covers
    // (E4.16), so its first record intent need not be refused to learn them.
    // There is no plan yet, so a project with code gets five (E1.117).
    const { categories, omitted, reason } = projectCategories({ files: context.projectFiles, classify: classifyPath });
    const feature = { command: featureCommand(categories), how: COVERAGE_RULES, categories };
    if (omitted.length > 0) Object.assign(feature, { omitted, reason });
    const result = { change: null, next_step: { action: "open-change", command: `ospec record intent --change <id> ${INTENT_FIELDS}`, feature } };
    const exploration = explorationOf(context.delegation, { explorerFloor: context.explorerFloor, explorerProfile: context.explorerProfile });
    if (exploration) result.delegation = exploration;
    const foundation = foundationSuggestion(context.projectFiles);
    if (foundation) result.suggestions = [foundation];
    return result;
  }
  if (open.length === 1) return nextForChange(open[0], context);
  const changes = open.filter((state) => !state.pause_reason).map((state) => state.change).sort();
  const paused = open.filter((state) => state.pause_reason).map((state) => ({ change: state.change, ...pauseOf(state) }));
  return {
    change: null,
    ...(paused.length ? { paused } : {}),
    next_step: changes.length
      ? { action: "choose-change", changes, commands: changes.map((change) => `ospec next --change ${change} --json`) }
      : { action: "paused", command: null },
  };
}

function idsWithStatus(state, status) {
  return state.obligations
    .filter((obligation) => obligation.status === status)
    .sort(byWorkOrder)
    .map((obligation) => obligation.id);
}

// The checks whose last run failed, by name: the runs of purpose `checks`,
// which ospec check records, as does an ospec run whose command is the only
// check (E4.15). Only a name a key of the checks in idd/config.yaml can have
// counts: state.yaml comes with the repository, and a reader of status may
// show the name in a terminal. Compact JSON leaves the empty list out.
const CHECK_NAME = /^[A-Za-z0-9_-]+$/;

function failingChecks(state) {
  const last = new Map();
  for (const run of state.runs || []) {
    if (run.purpose === "checks" && typeof run.name === "string" && CHECK_NAME.test(run.name)) last.set(run.name, run);
  }
  return [...last.values()]
    .filter((run) => run.exit_code !== 0)
    .map((run) => run.name)
    .sort();
}

function gateStatus(state, dialog) {
  const gates = state.gates.filter((gate) => gate.status === "open").sort(byGateOrder);
  const result = { open_gates: gates.map((gate) => gate.id) };
  const decision = dialog && firstDecision(state, gates);
  if (decision) Object.assign(result, { pending_decision: decision, dialog: dialog(state) });
  return result;
}

function statusOf(states, { dialog } = {}) {
  const changes = [...states]
    .sort((left, right) => (left.change < right.change ? -1 : left.change > right.change ? 1 : 0))
    .map((state) => ({
      change: state.change,
      status: state.status,
      ...(state.status === "open" && state.pause_reason ? { pause: pauseOf(state) } : {}),
      kind: state.intent.kind,
      risk: riskOf(state),
      summary: state.intent.summary,
      ...reviewView(state),
      signals: state.signals.map((signal) => signal.id),
      obligations: {
        pending: idsWithStatus(state, "pending"),
        satisfied: idsWithStatus(state, "satisfied"),
        withdrawn: idsWithStatus(state, "withdrawn"),
      },
      ...gateStatus(state, dialog),
      // Each answer an automatic run recorded (REQ-idd-030); compact JSON
      // leaves the empty list out.
      delegated_answers: delegatedAnswers(state),
      failing_checks: failingChecks(state),
    }));
  return { changes };
}

module.exports = {
  CHECKS_REQUIRED,
  FOUNDATION_STEPS,
  GATE_QUESTIONS,
  HOW,
  WORK_ORDER,
  answerSignalOf,
  dialogView,
  foundationSuggestion,
  nextForChange,
  planDeclared,
  nextForProject,
  reconcileNext,
  retractOffer,
  shellArg,
  splitCandidate,
  statusOf,
  unoptionedWarnings,
};
