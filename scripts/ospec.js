#!/usr/bin/env node
"use strict";

// `ospec` CLI core for IDD changes (openspec/specs/idd/spec.md, REQ-idd-011):
// status, next and record over idd/<change-id>/state.yaml, plus signals, which
// derives impact signals from the declaration and the diff (REQ-idd-012), and
// check and run, which execute the declared checks and test commands and
// record what they observed (REQ-idd-014), the fitness checks of the ADRs and
// quality scenarios the change touches included (REQ-idd-022). `record` never
// takes obligation evidence: the CLI records it only from executions it
// observes (REQ-idd-007). `doctor`
// diagnoses the installation and the project without writing (REQ-idd-019);
// `--repair` moves an unreadable IDD state aside so its change resumes.
// `team` resolves the team profile of the active mode, the defaults it
// decides and the delivery options, with their reasons (REQ-idd-023). `close`
// writes the changelog entry and proposes the release they declare
// (REQ-idd-025). `snapshot` exports the progress snapshot of the project on
// demand; no IDD or SDD step runs it (REQ-idd-026), and `content` exports the
// marked sections of docs/ and the ADRs the same way (REQ-idd-033). `router` installs,
// turns off, removes and reports the Claude Code or global OpenCode router.
//
// Exit codes: 0 ok, 1 refused by the IDD contract (or doctor found an error),
// 2 usage error.

const { isUtf8 } = require("node:buffer");
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { parseArgs } = require("node:util");

const {
  COUNTERPROOF,
  PAIR_OBLIGATIONS,
  PRODUCT_FREE_SKIP,
  RUN_OBLIGATIONS,
  ceremonyConfig,
  checkVerdict,
  checksApproved,
  counterproofWarnings,
  currentFitnessRuns,
  deferImpacts,
  missingDeclarations,
  pairRed,
  priorControl,
  priorCounterproof,
  recordRuns,
  scopeChecks,
  settleBoundary,
  settleChecks,
  settleChecksChange,
  settleContractRemoval,
  settleContract,
  settleImpacts,
  settleMigration,
  settlePair,
  settleTreeBound,
  skippedCheckWarnings,
  testCountWarnings,
} = require("./lib/idd-check.js");
const { classifyContractPaths } = require("./lib/idd-contracts.js");
const { addEntry, changelogEntry, proposeRelease, replaceUnreleasedEntry, unreleasedEntry } = require("./lib/idd-changelog.js");
const { archiveChange, checksCover, closeChange, knowledgeRecords, livingDocStatus, renderEvidence, requireResumable, staleEvidence } = require("./lib/idd-close.js");
const { CONFIG_FILE, IddConfigError, parseIddConfig } = require("./lib/idd-config.js");
const { ABANDON_GATE, ARCHIVE_ROOT, CHANGE_ID_PATTERN, DECISIONS_ROOT, LIVING_DOC_FILE, STATE_FILE, changeSize, counterproofDetects, delegatedAnswers, executionProfile, isIntentAmbiguous, riskOf, validWorker } = require("./lib/idd-contract.js");
const { TIMED_OUT_EXIT, captureCommand, checkLines, dropRunOutputs, keepRunOutput, keptRunOutput, masked } = require("./lib/idd-exec.js");
const { CATEGORY_IDS, FACTS_FILE, UI_CATEGORY_IDS, changedCiteWarning, changedCites, featureCoverageHow, hasLoadError, projectCategories, resolveFeatureCoverage, testCounts } = require("./lib/idd-facts.js");
const { activeFacts, factCites, invalidCites, publishFacts, requireFacts, retireFact } = require("./lib/idd-fact-ledger.js");
const { fitnessPlan, fitnessWarnings } = require("./lib/idd-fitness.js");
const { memoryQuery, resolveReferences, touchedComponents } = require("./lib/idd-knowledge.js");
const { CHECKS_REQUIRED, FOUNDATION_STEPS, answerSignalOf, dialogView, nextForChange, nextForProject, reconcileNext, retractOffer, splitCandidate, statusOf, unoptionedWarnings } = require("./lib/idd-next.js");
const { refusalHow } = require("./lib/idd-refusals.js");
const {
  IddRecordError,
  recordAbandon,
  recordAssumption,
  recordChangelog,
  recordCommitMessage,
  recordCompletes,
  requireCompletable,
  recordAttestation,
  recordBase,
  recordGate,
  recordImpact,
  recordIntent,
  recordPause,
  recordRetract,
  recordRisk,
  recordSignal,
  recordWithdraw,
  reopenDerived,
  requireAskedRisk,
} = require("./lib/idd-record.js");
const {
  advisoryCorrection,
  buildCandidate,
  candidateDiffHash,
  correctTrustReview,
  currentReview,
  incompleteReview,
  recordIncompleteReview,
  recordTrustFindings,
  reviewedTree,
  settleReviewFreshness,
  startTrustReview,
  validateTrustCorrection,
} = require("./lib/idd-review.js");
const { resolveModelTier } = require("./hooks/lib/model-tier.js");
const { activeRoleOverride, readUserProfiles } = require("./lib/user-profiles.js");
const { IddImpactError, matchImpact } = require("./lib/idd-impact.js");
const { readReceipt } = require("./lib/review-receipt.js");
const { unverifiedGateWarnings, unverifiedRetractWarnings, workspaceTurn } = require("./lib/turn-fence.js");
const { DEFAULT_ROADMAP, SnapshotError, buildSnapshot } = require("./lib/progress-snapshot.js");
const { DEFAULT_PROGRESS, buildSnapshotV2 } = require("./lib/progress-snapshot-v2.js");
const { buildSnapshotV3 } = require("./lib/progress-snapshot-v3.js");
const { buildSnapshotV4 } = require("./lib/progress-snapshot-v4.js");
const { buildContent } = require("./lib/content-export.js");
const { DecisionGapError, nextRound, recordAnswer } = require("./lib/decision-gap.js");
const { DoctorUsageError, renderDoctor, runDoctor } = require("./lib/ospec-doctor.js");
const { RegistryError, renderRegistry, runRegistry } = require("./lib/ospec-registry.js");
const claudeRouter = require("./lib/claude-router.js");
const { IRREVERSIBLE_OPERATIONS, addedTests, answerHits, applyDerivation, citesOutsidePlan, classifyPath, deriveSignals, inlineTests, refactorContractWarning, requireCitesInPlan, requireDeclaredCeremony, securityHits } = require("./lib/idd-signals.js");
const { CHANGELOG_NONE, TeamProfileError, resolveTeam } = require("./lib/team-profile.js");
const { writeFileAtomic } = require("./lib/atomic-write.js");
const { blockHints, blockQuestions, resumeRun, spent, startRun, stopRun, timingsAt } = require("./lib/auto-conductor.js");
const { createHost } = require("./lib/auto-hosts.js");
const { SESSION_ENV, visible } = require("./lib/auto-permission.js");
const { deliveryPlan, executionMode } = require("./lib/auto-queue.js");
const { AutoError, activeRun, recordAlert, runDir, saveCloseTree, selectRun, runIsRunning } = require("./lib/auto-run.js");
const { reservation } = require("./lib/auto-start.js");
const { IddStoreError, changeDir, listChanges, mutateChange, readChange, renderLivingDoc, serializeState } = require("./lib/idd-store.js");
const { withFileLock } = require("./lib/ospec-state.js");
const {
  EMPTY_TREE,
  IddWorkspaceError,
  changesNoProduct,
  commitTree,
  checkDeliveryOrder,
  counterproofMount,
  counterproofPaths,
  mountCounterproof,
  readArchitecture,
  readBaseConfig,
  readCheckFingerprints,
  readCheckTreeFingerprint,
  readComponentMap,
  readDecisionRecords,
  readFitnessSources,
  readGitDiff,
  readBaseMove,
  readHead,
  readIddConfig,
  readKnowledgeSources,
  readProjectConfig,
  readProjectContext,
  readProjectFiles,
  readTreeFingerprint,
  requireWorkTree,
  snapshotTree,
  treeBlobs,
  treeLineCounter,
  treeNumstat,
  workerOutside,
} = require("./lib/idd-workspace.js");

const USAGE = `Usage:
  ospec status [--change <id>] [--json]
  ospec next [--change <id>] [--path <file>]... [--reconcile <json> [--result <json>|@<file>]] [--json]
  ospec facts retire <id> --reason <text> [--json]
  ospec pause --change <id> --reason <text>
              pause automatic continuation of this open change, keeping manual checks available
  ospec resume --change <id>
              restore automatic continuation and show the current step
  ospec record worker-start --change <id> [--unit <n> --groups <json>]
  ospec record worker-return --change <id>
  ospec record intent --change <id> --kind <bug|feature|refactor|docs> --summary <text> --acceptance <text>
                      ((--open-fact <question>)... (--compare <n>=<JSON|preference> --option <n>=<label>: <why>)... | --no-open-facts --basis <text>)
                      [--request <text>] [--answer <text> --source user|user-unverified] [<plan>]
  ospec record intent --change <id> --kind feature --summary <text> --acceptance <text> --request <text>
                      (--open-fact [<category>:]<question> | --cite <category>=<path:line> | --cite <category>=fact:<id> | --quote <category>=<fragment>)...
                      (--option <category>=<label>: <why>)...
                      repeat questions with distinct text; for scope use no prefix or scope: in addition to coverage
                      when a category repeats, index every option key from 1 within it (inputs.1, inputs.2)
                      each question takes 2 to 4 options, the recommended one first, each its label and why;
                      --compare <key>=<JSON|preference> per question (idd/references/approvals.md)
                      <n> numbers the open facts from 1, in the order given
                      categories: ${CATEGORY_IDS.join(", ")}; at least one is an --open-fact with
                      public-contract, persistent-data or security-boundary among the signals;
                      ${UI_CATEGORY_IDS.join(" and ")} only with a UI file in the plan or the diff,
                      or in a project without other code (ospec next prints the template)
                      [<plan>]: [--path <file>]... [--work-units <n>] [--decision <text>]... [--operation <op>]...
                                [--adr <id>]... [--quality <id>]... [--security], declared as ospec signals does
  ospec record intent --change <id> --ambiguous --request <text>
  ospec record assumption --change <id> --text <text>
  ospec record changelog --change <id> (--line <text> | --clear)
                         the line ospec close writes to the changelog in place of the summary of the intent
  ospec record commit-message --change <id> (--subject <text> [--body <text>] | --clear)
                              the commit message ospec auto commits the closed change with, and close returns:
                              a Conventional Commits subject and a body, neither crediting an AI model or tool
  ospec record completes --change <id> (--of <closed change> | --clear)
                         a follow-up of a closed change whose entry is still under [Unreleased]:
                         it passes its whole ceremony and adds no changelog entry of its own
  ospec record signal --change <id> --signal <id> --reason <text> [--source declaration|diff]
  ospec record gate --change <id> --gate <id> (--open [--reason <text>] | --resolve --answer <text> --source user|user-unverified)
                    --gate user-decision --open --reason <question> (--option [1=]<label>: <why>)... asks the user a
                    question no other gate asks, --compare <JSON|preference|permission>, with 2 to 4 options, the recommended one first; the answer to a
                    question with options is the option chosen, <question> → <label>: <why>, or the user's words,
                    never a bare yes or no;
                    only an automatic run resolves open-facts with --resolve --source delegated, under
                    OSPEC_AUTO_RUN=<run>: its answer is the recommended option of each question, so no --answer;
                    only the dialog of the Claude Code mod ospec-workflow-mod resolves a gate with
                    --source user-dialog --stdin, under OSPEC_GATE_DIALOG=1, with
                    {"answer": <text>, "shown": <json>, "signature": <Ed25519 base64>} on standard input: shown is what it showed,
                    [gate, question, reason, questions, superseded_by] as next gives them, and options
                    after them when the gate has options
  ospec record base --change <id> (--to <rev> --reason <text> | --cancel)
                    asks the user, at the base-moved gate, to move the base of the change to <rev>:
                    a commit that descends from the base and is HEAD or one of its ancestors
  ospec record withdraw --change <id> --obligation <id> --reason <text>
  ospec record retract --change <id> --signal <id> --reason <text> [--answer <text> --source user|user-unverified]
  ospec record risk --change <id> --level <standard|high> --reason <text>
                    raises the risk level the CLI computes from the kind and the signals; it only rises,
                    and passive, the lowest, is never named
  ospec record impact --change <id> (--adr <id> | --quality <id>)
                      [--impact <none|conforms|amends|supersedes|contradicts> --reason <text>] [--record <new ADR>]
  ospec record fitness --change <id> (--adr <id> | --quality <id>) --evidence <text>
  ospec signals --change <id> [--path <file>]... [--work-units <n>] [--decision <text>]...
                [--operation <op>]... [--adr <id>]... [--quality <id>]... [--security] [--diff] [--base <ref>]
                operations: ${IRREVERSIBLE_OPERATIONS.join(", ")}; open irreversible-operation
                with ospec record gate for any other destructive or irreversible step
  ospec check --change <id> [--base <ref>] [--close]
  ospec run --change <id> --obligation <repro-test|tdd-red-green|migration-compat-and-test> --command <cmd>
            [--unit <name>] [--plan <compatibility or rollback plan>]
            a --command equal to the only declared check also counts as that check
  ospec review start --change <id> [--base <ref>]
  ospec review correct --change <id> [--finding <id>]... [--base <ref>]
  ospec review incomplete|record|validate --change <id> --result <json>|@<file> [--execution-id <id>]
  ospec close --change <id>
  ospec abandon --change <id> (--reason <text> [--superseded-by <id>] | --cancel)
                asks the user, at the abandon gate, to give up a change that was replaced, discarded or
                opened by mistake; only when the user asked for it, never to get past an obligation.
                Their answer archives it as abandoned, without checks, reviews or a changelog entry;
                without --reason or --cancel it finishes an archive that was interrupted
  ospec auto start --item <request>... [--host <host>] [--model <model>] [--effort <level>] [--max-turns <n>]
                   [--max-cost-usd <usd> | --max-tokens <n> | --max-ai-credits <credits>]
                   [--turn-idle-minutes <n>] [--turn-max-minutes <n>] [--driver-review]
                   works each request as one IDD change in a new headless session, in order: answers
                   open-facts with the recommended options, stops at any other gate and commits each closed change;
                   --driver-review hands independent reviews to the driving session before dispatch
                   --host is claude (the default), cursor, opencode, codex, github-copilot or antigravity;
                   --effort is a level the host's CLI lists, kept on resume; cursor and opencode take none, since
                   the name of their --model carries it; a spending cap is optional:
                   --max-cost-usd on a host that reports its cost, which Claude Code also applies inside each turn,
                   --max-tokens on one that does not, --max-ai-credits on GitHub Copilot, which also applies it from 30 credits;
                   a turn is cut once its transcript has not grown for --turn-idle-minutes (by default 15 on claude,
                   none elsewhere) or past --turn-max-minutes (by default 240), both kept on resume; a cut turn that
                   moved the change or the tree on is no host error
  ospec auto plan --item <json>...
                  estimates batches without starting a run. Each item takes id and optional group, lines, risk and pair
  ospec auto status [--run <id>]
                    shows the reservation during initial checks, or an admitted run
  ospec auto resume [--run <id>] [--allow] [--answer <text>] [--max-turns <n>] [--max-cost-usd <usd> | --max-tokens <n> | --max-ai-credits <credits>]
                    continues a run that stopped; --answer goes to the session as the user's reply to its block;
                    at a permission block, --allow approves exactly the calls it stopped for, for the next turn alone,
                    and --answer without it declines them
  ospec auto stop [--run <id>]
                  cancels a reservation after the current check or stops an admitted run
  ospec auto alert --reason <problem>
                   only in a session of an automatic run in progress: records a problem of the task or the
                   environment the session cannot solve; once its turn ends, the run stops on the item, blocked at alert
  ospec doctor [--target <host>] [--repair] [--json]
  ospec registry [--json]
                 builds the skill registry cache of an OpenSpec project, as the SessionStart hook does,
                 and lists the skills that give SDD sub-agents no rules or match by name only
  ospec router install|remove [--scope user|project] [--force] [--json]
  ospec router off [--force] [--json]
  ospec router status [--json]
  ospec router install|remove|off|status --target opencode [--json]
  ospec team [--mode <idd|sdd>] [--json]
  ospec snapshot [--schema-version <1|2|3|4>] [--roadmap <path>] [--progress <path>] [--out <file>] [--json]
  ospec content [--schema-version 1] [--out <file>] [--json]
                exports the sections of docs/ marked with <!-- ospec:section <id> --> right before their heading,
                and the accepted or superseded ADRs as adr.NNNN, in version 1 of the content contract
  ospec foundation next [--profile <id>] [--map <path>] [--json]
  ospec foundation record --slot <id> --state <confirmed|assumed|n/a|deferred>
                          [--source-kind <user|document|repository>] [--source-ref <text>]
                          [--review-trigger <text>] [--reason <text>] [--owner <text>]
                          [--map <path>] [--json]
  ospec sdd <op> [runner arguments | @file]  function arguments default to a JSON array on stdin

Options:
  --root <dir>  project root (default: current directory)
  --json        machine-readable output
  --diff        signals: also read the git diff against --base
  --base <ref>  diff base (default: the commit the change started from, else HEAD)
  --close       check: close the change in the same call when the verdict is ready
  --schema-version <1|2|3|4>
                snapshot: the version to emit (default: 1); the v3 reads the changelog
                that delivery.changelog declares in idd/config.yaml, and the v4 also
                the ADRs of docs/architecture/decisions/; content: only 1
  --roadmap     snapshot: the roadmap to read (default: ${DEFAULT_ROADMAP})
  --progress    snapshot v2, v3 and v4: the progress file to read (default: ${DEFAULT_PROGRESS}, when it exists)
  --out <file>  snapshot and content: write the document to this file instead of stdout
`;

// E1.45 (B5): a usage error prints the entries of its subcommand, each with
// its continuation lines, not the whole usage; an unknown command, the list
// of commands.
const USAGE_ENTRIES = USAGE.split("\nOptions:")[0]
  .split("\n")
  .slice(1)
  .filter((line) => line.trim() !== "")
  .reduce((entries, line) => {
    const words = /^ {2}ospec (\S+)(?: ([a-z|]+)(?= |$))?/.exec(line);
    if (words) entries.push({ command: words[1], sub: words[2] ? words[2].split("|") : [], lines: [line] });
    else entries.at(-1).lines.push(line);
    return entries;
  }, []);
const COMMANDS = [...new Set(USAGE_ENTRIES.map((entry) => entry.command))];

function usageFor([command, sub] = []) {
  const entries = USAGE_ENTRIES.filter((entry) => entry.command === command);
  if (entries.length === 0) return `commands: ${COMMANDS.join(", ")}`;
  const exact = entries.filter((entry) => entry.sub.includes(sub));
  return (exact.length > 0 ? exact : entries).flatMap((entry) => entry.lines).join("\n");
}

const OPTIONS = {
  change: { type: "string" },
  kind: { type: "string" },
  summary: { type: "string" },
  acceptance: { type: "string" },
  request: { type: "string" },
  ambiguous: { type: "boolean" },
  "open-fact": { type: "string", multiple: true },
  compare: { type: "string", multiple: true },
  option: { type: "string", multiple: true },
  "no-open-facts": { type: "boolean" },
  basis: { type: "string" },
  cite: { type: "string", multiple: true },
  quote: { type: "string", multiple: true },
  text: { type: "string" },
  line: { type: "string" },
  subject: { type: "string" },
  body: { type: "string" },
  clear: { type: "boolean" },
  of: { type: "string" },
  answer: { type: "string" },
  level: { type: "string" },
  allow: { type: "boolean" },
  source: { type: "string" },
  stdin: { type: "boolean" },
  signal: { type: "string" },
  reason: { type: "string" },
  gate: { type: "string" },
  open: { type: "boolean" },
  resolve: { type: "boolean" },
  to: { type: "string" },
  cancel: { type: "boolean" },
  "superseded-by": { type: "string" },
  obligation: { type: "string" },
  path: { type: "string", multiple: true },
  "work-units": { type: "string" },
  decision: { type: "string", multiple: true },
  operation: { type: "string", multiple: true },
  security: { type: "boolean" },
  adr: { type: "string", multiple: true },
  quality: { type: "string", multiple: true },
  impact: { type: "string" },
  record: { type: "string" },
  evidence: { type: "string" },
  diff: { type: "boolean" },
  base: { type: "string" },
  close: { type: "boolean" },
  command: { type: "string" },
  groups: { type: "string" },
  unit: { type: "string" },
  plan: { type: "string" },
  result: { type: "string" },
  "execution-id": { type: "string" },
  reconcile: { type: "string" },
  finding: { type: "string", multiple: true },
  root: { type: "string" },
  target: { type: "string" },
  repair: { type: "boolean" },
  scope: { type: "string" },
  force: { type: "boolean" },
  mode: { type: "string" },
  profile: { type: "string" },
  map: { type: "string" },
  slot: { type: "string" },
  state: { type: "string" },
  "source-kind": { type: "string" },
  "source-ref": { type: "string" },
  "review-trigger": { type: "string" },
  owner: { type: "string" },
  roadmap: { type: "string" },
  "schema-version": { type: "string" },
  progress: { type: "string" },
  out: { type: "string" },
  item: { type: "string", multiple: true },
  host: { type: "string" },
  model: { type: "string" },
  effort: { type: "string" },
  "max-turns": { type: "string" },
  "max-cost-usd": { type: "string" },
  "max-tokens": { type: "string" },
  "max-ai-credits": { type: "string" },
  "turn-idle-minutes": { type: "string" },
  "turn-max-minutes": { type: "string" },
  "driver-review": { type: "boolean" },
  run: { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
};

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.code = "usage";
  }
}

function checkWorker(root, state) {
  if (!state.worker) return;
  const outside = workerOutside(root, state.worker);
  if (outside.length) throw new IddRecordError("worker-outside", `outside worker unit ${state.worker.unit}: ${JSON.stringify(outside)}`);
}

function requireWorkerReturn(state) {
  if (state.worker) throw new IddRecordError("worker-active", `run ospec record worker-return --change ${state.change} first`);
}

function reducerFor(type, values, root) {
  switch (type) {
    case "intent": {
      if (values.kind !== "feature" && (values.cite?.length || values.quote?.length)) {
        throw new UsageError("--cite and --quote cover the categories of a feature");
      }
      const feature = values.kind === "feature";
      // The plan rides on the intent (E4.15): one write records both, or
      // neither when the intent is refused.
      const plan = declaresPlan(values) || declaredReferences(values).length > 0 || values.security ? planContext(root, values) : null;
      if (plan && values.ambiguous) throw new UsageError("an ambiguous intent declares no plan: declare it with the record intent that resolves it");
      // Run again with --ambiguous, the fields that resolve the intent were
      // dropped and the gate stayed open.
      const resolving = ["kind", "summary", "acceptance", "answer", "source", "open-fact", "option", "compare", "no-open-facts", "basis", "cite", "quote"].filter((flag) => values[flag] !== undefined);
      if (values.ambiguous && resolving.length > 0) {
        const error = new UsageError(`--ambiguous takes only --request, not ${resolving.map((flag) => `--${flag}`).join(", ")}`);
        error.how = `resolve it with the record intent that ospec next --change ${values.change ?? "<id>"} prints, without --ambiguous`;
        throw error;
      }
      const answered = values.answer !== undefined || values.source !== undefined;
      return (state) => {
        // The user's answer resolves only an ambiguous intent; a replay of
        // that resolution stays idempotent.
        if (answered && !state?.gates.some((gate) => gate.id === "ambiguous-intent")) {
          throw new UsageError(`--answer and --source resolve an ambiguous intent: change ${values.change} has none`);
        }
        const covered = feature ? featureCoverage(root, values, state) : null;
        const recorded = recordIntent(state, {
          base: state ? undefined : readHead(root),
          change: values.change,
          kind: values.kind,
          summary: values.summary,
          acceptance: values.acceptance,
          request: values.request,
          ambiguous: values.ambiguous === true,
          openFacts: feature ? undefined : values["open-fact"],
          options: values.option, compare: values.compare,
          noOpenFacts: feature ? undefined : values["no-open-facts"],
          basis: feature ? undefined : values.basis,
          coverage: covered?.coverage,
          invalidFacts: covered?.invalidFacts,
          answer: values.answer,
          source: values.source,
          recordedAt: new Date().toISOString(),
        });
        const written = plan ? declarePlan(recorded.state, plan) : null;
        const result = written ? { ...written, changed: recorded.changed || written.changed } : recorded;
        if (covered?.available) requireFacts(result.state, covered.available);
        // The facts this write records ask a category once its plan has a
        // public contract, persistent data or a security boundary (E1.75).
        if (covered && JSON.stringify(state?.facts) !== JSON.stringify(recorded.state.facts)) requireAskedRisk(result.state, featureCoverageHow(covered.categories));
        // A cite outside the plan of this write and the diff is refused here,
        // as ospec check refuses it, before any code is built (E1.118). The
        // diff is read only for a cite the plan leaves out.
        if (covered && citesOutsidePlan(result.state, {}).length > 0) {
          requireCitesInPlan(result.state, readGitDiff(root, { base: diffBase({}, result.state) }), { opening: !state });
        }
        // The warnings of the maps the plan read, as signals returns them.
        return plan?.warnings.length ? { ...result, planWarnings: plan.warnings } : result;
      };
    }
    case "worker-start":
      return existing(state => {
        requireWorkerReturn(state);
        const handOff = changeNext(root, state).delegation;
        if (handOff?.agent !== "idd-worker") throw new IddRecordError("no-worker", "no worker delegation is pending");
        let groups;
        try {
          groups = values.groups === undefined ? [handOff.paths] : JSON.parse(values.groups);
        } catch {
          throw new UsageError("--groups needs a JSON array of path arrays");
        }
        if (values.unit !== undefined && !/^[1-9]\d*$/.test(values.unit)) throw new UsageError("--unit needs a positive integer");
        const unit = values.unit === undefined && handOff.work_units === 1 ? 1 : Number(values.unit);
        const worker = { groups, unit, tree: snapshotTree(root) };
        if (!validWorker(state.plan, worker)) throw new UsageError("select --unit (from 1) and partition all planned paths exactly once in --groups");
        return { changed: true, state: { ...state, worker } };
      });
    case "worker-return":
      return existing(state => {
        if (!state.worker) throw new IddRecordError("no-worker", "no active worker");
        checkWorker(root, state);
        const { worker, ...rest } = state;
        return { changed: true, state: rest };
      });
    case "assumption":
      if (!values.text) throw new UsageError("record assumption needs --text <text>");
      return existing((state) => recordAssumption(state, { text: values.text }));
    case "changelog":
      if (Boolean(values.clear) === (values.line !== undefined)) throw new UsageError("record changelog needs --line <text> or --clear");
      return existing((state) => recordChangelog(state, { line: values.line, clear: values.clear }));
    case "commit-message":
      if (Boolean(values.clear) === (values.subject !== undefined)) throw new UsageError("record commit-message needs --subject <text> [--body <text>] or --clear");
      if (values.clear && values.body !== undefined) throw new UsageError("record commit-message --clear takes no --body");
      return existing((state) => recordCommitMessage(state, { subject: values.subject, body: values.body, clear: values.clear }));
    case "completes":
      if (Boolean(values.clear) === (values.of !== undefined)) throw new UsageError("record completes needs --of <closed change> or --clear");
      // The closed change and its entry are read from the project; a change
      // closed or ambiguous is refused by recordCompletes first.
      return existing((state) => recordCompletes(state, { of: values.of, clear: values.clear, target: values.clear || !values.of.trim() ? undefined : readCompleted(root, values.of) }));
    case "signal":
      return existing((state) =>
        recordSignal(state, { id: values.signal, reason: values.reason, source: values.source || "declaration" }),
      );
    case "gate": {
      if (values.open === values.resolve) throw new UsageError("record gate needs exactly one of --open or --resolve");
      if (values.open && (values.answer !== undefined || values.source !== undefined)) {
        throw new UsageError("record gate --open takes no --answer or --source: resolve the gate with --resolve once the user answers");
      }
      if (values.resolve && values.reason !== undefined) throw new UsageError("record gate --resolve takes no --reason: the gate keeps the reason it was opened with");
      if (values.stdin && values.source !== "user-dialog") throw new UsageError("record gate --stdin goes only with --source user-dialog: the dialog of ospec-workflow-mod sends its answer and what it showed there");
      if (values.stdin && values.answer !== undefined) throw new UsageError("record gate --stdin takes no --answer: the answer comes on standard input");
      const dialogAnswer = values.stdin ? dialogInput() : {};
      const action = values.open ? "open" : "resolve";
      // A delegated answer names the automatic run the conductor set in its
      // environment, registered as running in .ospec/auto, and needs a turn
      // end since the gate opened (REQ-idd-030, REQ-idd-031). The answer of
      // the dialog of ospec-workflow-mod comes with the mark the mod sets in
      // the environment of its own call (E1.82).
      const delegated = values.source === "delegated";
      return existing((state) =>
        recordGate(state, {
          id: values.gate,
          action,
          reason: values.reason,
          options: values.option, compare: values.compare,
          answer: values.stdin ? dialogAnswer.answer : values.answer,
          source: values.source,
          recordedAt: new Date().toISOString(),
          dialog: values.source === "user-dialog" && verifiedDialog(root, state, values.gate, dialogAnswer),
          shown: dialogAnswer.shown,
          showing: (entry) => dialogView(state, entry),
          ...(delegated ? { run: process.env.OSPEC_AUTO_RUN, registered: runIsRunning(root, process.env.OSPEC_AUTO_RUN), turn: workspaceTurn(root) } : {}),
        }),
      );
    }
    case "base": {
      if ((values.to !== undefined) === (values.cancel === true)) throw new UsageError("record base needs exactly one of --to <rev> or --cancel");
      if (values.cancel) {
        if (values.reason !== undefined) throw new UsageError("record base --cancel takes no --reason");
        return existing((state) => recordBase(state, { cancel: true }));
      }
      if (!values.reason?.trim()) throw new UsageError('record base --to needs --reason "<why the commits in between are not work of this change>"');
      // The move is read from git against the base the state holds; a change
      // without one, or closed, is refused by recordBase first.
      return existing((state) =>
        recordBase(state, { reason: values.reason.trim(), ...(state.status === "open" && state.base != null ? readBaseMove(root, state.base, values.to) : {}) }),
      );
    }
    case "withdraw":
      return existing((state) => recordWithdraw(state, { obligation: values.obligation, reason: values.reason }));
    case "retract":
      if (!values.signal) throw new UsageError("record retract needs --signal <id>");
      return existing((state) =>
        recordRetract(state, { id: values.signal, reason: values.reason, answer: values.answer, source: values.source, recordedAt: new Date().toISOString(), ...diffConfirmation(root, state, values.signal) }),
      );
    case "risk":
      if (values.level === undefined) throw new UsageError("record risk needs --level <standard|high> and --reason <text>");
      return existing((state) => recordRisk(state, { level: values.level, reason: values.reason }));
    case "impact": {
      const refs = declaredReferences(values);
      if (refs.length !== 1) throw new UsageError("record impact needs exactly one --adr <id> or --quality <id>");
      if (values.impact === undefined && values.record === undefined) throw new UsageError("record impact needs --impact <value>, or --record to attach the new ADR");
      return existing((state) => recordImpact(state, { ...refs[0], impact: values.impact, reason: values.reason, record: values.record }));
    }
    case "fitness": {
      const refs = declaredReferences(values);
      if (refs.length !== 1) throw new UsageError("record fitness needs exactly one --adr <id> or --quality <id>");
      if (values.evidence === undefined) throw new UsageError("record fitness needs --evidence <text>");
      return existing((state) => {
        const { manual } = changeFitness(root, state);
        const isManual = manual.some((item) => item.kind === refs[0].kind && item.id === refs[0].id);
        return recordAttestation(state, { ...refs[0], evidence: values.evidence, recordedAt: new Date().toISOString(), manual: isManual });
      });
    }
    default:
      throw new UsageError(`unknown record type: ${type ?? "(none)"}; expected intent, assumption, signal, gate, base, withdraw, retract, risk, impact or fitness`);
  }
}

// An ADR is named by its four-digit id, with or without the ADR- prefix
// (E3.1); a quality scenario by its id in the knowledge map.
function adrId(raw) {
  const id = String(raw).trim().replace(/^adr-?/i, "");
  if (!/^[0-9]{4}$/.test(id)) throw new UsageError(`--adr takes a four-digit ADR id such as 0004, got ${JSON.stringify(raw)}`);
  return id;
}

function declaredReferences(values) {
  return [
    ...(values.adr || []).map((id) => ({ kind: "adr", id: adrId(id) })),
    ...(values.quality || []).map((id) => ({ kind: "scenario", id: String(id).trim() })),
  ];
}

// Every declared reference must exist on disk: an ADR under
// docs/architecture/decisions/, a scenario in the knowledge map.
function requireKnownReferences(root, refs) {
  if (refs.length === 0) return;
  const { adrs, scenarios } = readArchitecture(root);
  for (const ref of refs) {
    if (ref.kind === "adr" && !adrs.has(ref.id)) {
      throw new IddRecordError("unknown-reference", `ADR ${ref.id} is not under ${DECISIONS_ROOT}/`);
    }
    if (ref.kind === "scenario" && !scenarios.has(ref.id)) {
      throw new IddRecordError("unknown-reference", `quality scenario ${ref.id} is not in the knowledge map`);
    }
  }
}

// The reason the current diff derives a signal, or null (E1.11), and whether
// the user may retract it with the hits they saw (`answerable`): persistent-data
// (#416) or security-boundary (E1.50) that only the content of the diff
// derives, and public-contract from contract lines (E1.58) or from paths
// (#496). A changed contract document (REQ-idd-015), by a contract line or as
// a path, is the contract itself, and a path the diff holds no line of gives
// the answer nothing to cover: both refuse the answer and say why.
// Only the diff confirms a declared signal, so a retraction reads it against
// the change's base and needs git, as `ospec check` does.
function diffConfirmation(root, state, signalId) {
  if (state.status !== "open" || !state.signals.some((signal) => signal.id === signalId)) return { confirmedBy: null, answerable: false, hits: [] };
  const context = readProjectContext(root);
  const diff = readGitDiff(root, { base: diffBase({}, state) });
  const { map, sources } = readKnowledgeSources(root);
  const { signals: derived } = deriveSignals({ intent: state.intent, diff, patterns: context.patterns, knowledge: { map, sources }, retracted: state.retracted });
  const confirmedBy = derived.find((signal) => signal.id === signalId && signal.source === "diff")?.reason ?? null;
  const byPath = signalId !== "public-contract" && diff.paths.some((file) => matchImpact(file, context.patterns).some((hit) => hit.signal === signalId));
  const hits = confirmedBy !== null && !byPath ? answerHits(signalId, diff, context.patterns) : [];
  const documents = new Set(signalId === "public-contract" ? classifyContractPaths(hits.map((hit) => hit.file), context.contractPatterns).documents : []);
  const document = hits.find((hit) => documents.has(hit.file))?.file;
  if (document) return { confirmedBy, answerable: false, hits: [], refusedBecause: `${document} is a contract document, so the contract itself changes` };
  const unread = hits.find((hit) => hit.lines === false)?.file;
  if (unread) return { confirmedBy, answerable: false, hits: [], refusedBecause: `${unread} changes no line the diff can read (renamed or binary), so the answer has nothing to cover` };
  return { confirmedBy, answerable: hits.length > 0, hits: hits.map((hit) => hit.key) };
}

function existing(reducer) {
  return (state) => {
    if (!state) throw new IddRecordError("unknown-change", "no such change; open it with record intent first");
    return reducer(state);
  };
}

function parseWorkUnits(raw) {
  if (raw === undefined) return 1;
  if (!/^[1-9]\d*$/.test(raw)) throw new UsageError(`--work-units must be a positive integer, got ${JSON.stringify(raw)}`);
  return Number(raw);
}

// A call that names paths, work units, a decision or an operation declares the
// plan; one that only reads the diff does not (E1.11).
function declaresPlan(values) {
  return Boolean(values.path?.length || values["work-units"] !== undefined || values.decision?.length || values.operation?.length);
}

// What a declaration of the plan reads before the state lock: the declared
// plan and references, which must exist, the project's patterns and its
// knowledge. `signals` and `record intent` take the same flags (E4.15).
function planContext(root, values) {
  const refs = declaredReferences(values);
  // Each --decision carries its text, which the CLI writes to the Decisions
  // of change.md (E4.16).
  const decisions = (values.decision || []).map((text) => text.trim());
  if (decisions.includes("")) throw new UsageError('--decision needs the text of the decision: --decision "<text>"');
  // Only an operation the CLI knows opens irreversible-operation; any other
  // would be declared and ignored (REQ-idd-012).
  const unknown = (values.operation || []).find((op) => !IRREVERSIBLE_OPERATIONS.includes(op));
  if (unknown !== undefined) {
    const error = new UsageError(`unknown --operation ${JSON.stringify(unknown)}: the irreversible operations are ${IRREVERSIBLE_OPERATIONS.join(", ")}`);
    error.how = `for any other destructive or irreversible step: ospec record gate --change ${values.change ?? "<id>"} --gate irreversible-operation --open --reason "<operation>"`;
    throw error;
  }
  const declaration = {
    paths: values.path || [],
    workUnits: parseWorkUnits(values["work-units"]),
    nonObviousDecision: decisions.length > 0,
    decisions,
    operations: values.operation || [],
    // --security declares the signal without widening the plan (E1.50).
    security: values.security === true,
    adrs: refs.filter((ref) => ref.kind === "adr").map((ref) => ref.id),
    scenarios: refs.filter((ref) => ref.kind === "scenario").map((ref) => ref.id),
  };
  requireKnownReferences(root, refs);
  const { map, sources, warnings } = readKnowledgeSources(root);
  return { declaration, plan: declaresPlan(values), diff: {}, context: readProjectContext(root), knowledge: { map, sources }, warnings };
}

// Derives the signals of the declaration and the diff on `current` and records
// them, with the plan when the call declares one.
function declarePlan(current, { declaration, plan, diff, context, knowledge }) {
  const intent = current.intent && current.intent.kind ? current.intent : null;
  const derivation = deriveSignals({ intent, strictTdd: context.strictTdd, declaration, diff, patterns: context.patterns, knowledge, retracted: current.retracted });
  return { ...applyDerivation(current, derivation, { plan: plan ? declaration : null }), derivation };
}

// The signals a declaration derived, as `signals` reports them.
function derivationView({ added, derivation: { signals: derived, gates, floor } }) {
  return { added, signals: derived, gates, floor };
}

async function signals(root, values) {
  if (!values.change) throw new UsageError("signals needs --change <id>");
  const plan = planContext(root, values);
  if (values.diff || values.base) plan.diff = readGitDiff(root, { base: diffBase(values, await readChange(root, values.change)) });
  const declared = await mutateChange(root, values.change, existing((current) => declarePlan(current, plan)));
  const result = { change: declared.state.change, changed: declared.changed, ...derivationView(declared), risk: riskOf(declared.state), next: nextAfterWrite(root, declared.state) };
  const contract = refactorContractWarning(declared.state, plan.context.contractPatterns);
  const warnings = [...plan.warnings, ...(contract ? [contract] : [])];
  if (warnings.length) result.warnings = warnings;
  return result;
}

// The change's own base keeps its committed work in the diff (REQ-idd-014).
// A change opened before the first commit (base null) diffs against the empty
// tree, so commits made during the change stay in its diff.
function diffBase(values, state) {
  if (values.base) return values.base;
  if (state?.base === null) return EMPTY_TREE;
  return state?.base || "HEAD";
}

async function openChange(root, changeId) {
  const state = await readChange(root, changeId);
  if (!state) throw new IddRecordError("unknown-change", "no such change; open it with record intent first");
  if (state.status === "closed") throw new IddRecordError("change-closed", `change ${changeId} is closed`);
  return state;
}

function changedFrom(stored, state) {
  return JSON.stringify(stored) !== JSON.stringify(state);
}

// The fitness functions of a change (E3.3, REQ-idd-022): those of the
// references in its impacts, read from its base, while adr-impact-declaration
// is active. `checks` run in ospec check; `manual` items never block.
function changeFitness(root, state) {
  const active = state.obligations.some((entry) => entry.id === "adr-impact-declaration" && entry.status !== "withdrawn");
  if (!active || (state.impacts || []).length === 0) return { checks: [], manual: [], warnings: [] };
  const { sources, warnings } = readFitnessSources(root, diffBase({}, state));
  return { ...fitnessPlan(state, sources), warnings };
}

function fitnessView({ checks, manual }, runs = null) {
  if (checks.length === 0 && manual.length === 0) return null;
  return {
    checks: checks.map(({ kind, id, path: file, command }, index) => {
      const entry = { kind, id, path: file, command };
      if (runs) Object.assign(entry, { exit_code: runs[index].exit_code, output_tail: runs[index].output_tail });
      return entry;
    }),
    manual,
  };
}

// An execution failure is not evidence of an ADR violation (E1.70).
function fitnessError({ result, output, interrupted }) {
  if (interrupted) return interrupted;
  if ([126, 127, 9009].includes(result.exit_code)) return "the shell could not run the command";
  if (hasLoadError(checkLines(output))) return "load or import error";
  return null;
}

// Compare the entire diagnostic, masking only the project root as in a
// counterproof. Leave the displayed tail and non-UTF-8 bytes intact.
function fitnessDigest({ output, result }, cwd) {
  if (!isUtf8(output)) return result.output_sha256;
  const comparable = masked(output, [path.resolve(cwd), fs.realpathSync(cwd)]);
  return `sha256:${crypto.createHash("sha256").update(comparable).digest("hex")}`;
}

function runFitness(root, base, { kind, id, command }) {
  const current = captureCommand(command, { cwd: root });
  const ref = `${kind}:${id}`;
  const run = { purpose: "fitness", ref, command, ...current.result };
  if (kind !== "adr" || run.exit_code === 0) return run;
  const inconclusive = (error) => ({ ...run, baseline: { error } });
  const error = fitnessError(current);
  if (error) return inconclusive(error);
  if (!base) return inconclusive("the change has no base commit");

  // No tests from the diff or side effects from earlier checks on the base.
  let where;
  try {
    where = mountCounterproof(root, { base, paths: [] });
    const prior = captureCommand(command, { cwd: where.cwd, env: where.env, timeoutMs: COUNTERPROOF_TIMEOUT_MS });
    const failure = fitnessError(prior);
    if (failure) return inconclusive(failure);
    const baseline = { base, ref, command, exit_code: prior.result.exit_code, output_sha256: fitnessDigest(prior, where.cwd) };
    return { ...run, output_sha256: fitnessDigest(current, root), baseline };
  } catch (error) {
    return inconclusive(error.message);
  } finally {
    where?.remove();
  }
}

function readCiteFile(root, file) {
  const full = path.resolve(root, file);
  const relative = path.relative(root, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  try {
    return fs.readFileSync(full, "utf8");
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") return null;
    throw error;
  }
}

// The file a cite reaches, relative to the root with symlinks resolved (B6),
// or null when it is missing or outside the project.
function citeTarget(root, file) {
  let relative;
  try {
    relative = path.relative(fs.realpathSync(root), fs.realpathSync(path.resolve(root, file)));
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  }
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return relative.split(path.sep).join("/");
}

// The categories of the project's profile (E4.16): its files and the plan of
// the intent decide whether url-state and accessibility apply. A change that
// becomes a feature counts the plan it already declared (E1.117); repeating
// the intent of a feature changes nothing, so there ospec check asks for what
// a later plan adds. Returns the coverage and those categories.
function featureCoverage(root, values, state) {
  const recorded = state?.intent?.kind === "feature";
  const planPaths = [...(values.path || []), ...(recorded ? [] : state?.plan?.paths || [])];
  const { categories } = projectCategories({ files: readProjectFiles(root), planPaths, classify: classifyPath });
  const resolved = resolveFeatureCoverage({
    categories,
    recorded: recorded ? state.facts?.coverage : undefined,
    openFacts: values["open-fact"] || [],
    cites: values.cite || [],
    quotes: values.quote || [],
    request: values.request,
    readFile: (file) => readCiteFile(root, file),
    classify: classifyPath,
    canonical: (file) => citeTarget(root, file),
  });
  if (resolved.error) {
    const error = new IddRecordError(resolved.error.code, resolved.error.message);
    error.how = resolved.error.how;
    throw error;
  }
  const { coverage } = resolved;
  const previous = state?.facts?.coverage;
  if (!factCites(coverage).length && !factCites(previous).length) return { coverage, categories };
  const base = state ? diffBase({}, state) : readHead(root) ?? EMPTY_TREE;
  const paths = [...(state?.plan?.paths || []), ...(values.path || []), ...readGitDiff(root, { base }).paths];
  const available = activeFacts(root, touchedComponents(readComponentMap(root), paths));
  const invalidFacts = new Set(invalidCites(previous, available).map(({ category }) => category));
  return { coverage, categories, available, invalidFacts };
}

function countedCheck(name, command, result, output) {
  const counts = testCounts(checkLines(output));
  return { name, command, ...result, counts, ...(counts.tests == null ? {} : { tests: counts.tests }) };
}

function runRecord(purpose, command, result, tree, recordedAt, extra = {}) {
  return { purpose, ...extra, command, exit_code: result.exit_code, output_sha256: result.output_sha256, tree, recorded_at: recordedAt, ...(result.counts ?? testCounts(result.output_tail)) };
}

// --- counterproof (E1.48) ------------------------------------------------------

const COUNTERPROOF_TIMEOUT_MS = 10 * 60 * 1000;

// Fingerprint only the tests that can prove the pair, including inline tests
// and pairs whose counterproof is skipped. Use the same raw bytes as the mount.
function pairTestHashes(root, diff) {
  return Object.fromEntries(addedTests(diff).map((file) => [file, counterproofMount(root, [file])]));
}

/**
 * Runs `commands` in order on a worktree of the change's base with the tests
 * of the diff on top, until one fails where its control, the same command on
 * a worktree of the base alone, passed or failed another way (E1.48). When the
 * control failed another way, the declared `checks` run as controls too: one
 * failing means the worktree cannot run the tests or the base already has the
 * failure the change fixes, so the counterproof is inconclusive. A command
 * already counterproved on the same base and mount, or controlled on the same
 * base, reuses that run. It runs outside the state
 * lock; without a base, when the diff adds code to a Rust inline test or
 * changes no product code, or when the base cannot be mounted, it is skipped
 * with the reason. A document or a CI path the project `context` declares is
 * product (E1.65, E1.127).
 */
function runCounterproof(root, state, { diff, commands, checks = [], context }) {
  if (!state.base) return { skipped: "the change has no base commit to run it on" };
  const inline = inlineTests(diff);
  if (inline.length > 0) return { skipped: `the inline tests of ${inline.join(", ")} share the file with the product, so the base cannot run them without the change` };
  // A fix confined to its tests leaves the base product as the candidate's,
  // so nothing tells the two apart; check reopens the pair once the diff
  // changes product code.
  if (changesNoProduct(diff, context)) return { skipped: PRODUCT_FREE_SKIP };
  const paths = counterproofPaths(diff);
  const mount = counterproofMount(root, paths);
  const controlMount = counterproofMount(root, []);
  const results = [];
  const mounted = {};
  const on = (key, files) => (mounted[key] ??= mountCounterproof(root, { base: state.base, paths: files }));
  // The masked output rides along so that a failing run keeps it once it has an id (E1.90).
  const execute = (where, command) => {
    const { result, output } = captureCommand(command, { cwd: where.cwd, env: where.env, timeoutMs: COUNTERPROOF_TIMEOUT_MS, mask: where.mask });
    return { ...result, output };
  };
  const reused = (prior) => ({
    id: prior.id,
    reused: true,
    command: prior.command,
    exit_code: prior.exit_code,
    output_sha256: prior.output_sha256,
    ...(prior.control ? { control: true } : {}),
    ...(prior.timed_out ? { timed_out: true } : {}),
  });
  const controls = new Map();
  // The control of a command on the base alone, reused or run once per call.
  const controlOf = ({ command, name }) => {
    if (!controls.has(command)) {
      const prior = priorControl(state.runs, { base: state.base, command });
      const control = prior ? reused(prior) : { command, ...(name ? { name } : {}), control: true, ...execute(on("base", []), command) };
      controls.set(command, control);
      results.push(control);
    }
    return controls.get(command);
  };
  let inconclusive = null;
  try {
    for (const { command, name } of commands) {
      const prior = priorCounterproof(state.runs, { base: state.base, mount, command });
      const result = prior ? reused(prior) : { command, ...(name ? { name } : {}), ...execute(on("tests", paths), command) };
      results.push(result);
      if (result.exit_code === 0) continue;
      const control = controlOf({ command, name });
      if (!counterproofDetects(result, control)) continue;
      if (control.exit_code !== 0) {
        // A declared check is its own control; any other one runs as well.
        const failing = checks.find((check) => check.command.trim() === command.trim()) ?? checks.find((check) => controlOf(check).exit_code !== 0);
        if (checks.length === 0 || failing) inconclusive = failing ? { check: failing } : {};
      }
      break;
    }
  } catch (error) {
    if (error instanceof IddWorkspaceError) return { skipped: error.message };
    throw error;
  } finally {
    for (const where of Object.values(mounted)) where.remove();
  }
  return { base: state.base, mount, controlMount, results, ...(inconclusive ? { inconclusive } : {}) };
}

// Why a counterproof that ran proves nothing (E1.48): a declared check fails
// on the base alone, or no check says whether it runs its own tests. A check
// that fails on the base tells no missing build from the defect the change
// fixes (E1.127).
function inconclusiveReason(inconclusive, results) {
  if (!inconclusive.check) return "no declared check tells whether the base runs its own tests, so the red of the counterproof proves nothing";
  const control = results.find((result) => result.control && result.command.trim() === inconclusive.check.command.trim());
  return `check ${inconclusive.check.name} fails on the base without the tests of the diff (counterproof ${control.id}): the worktree lacks something the tests need, such as a build or a dependency it does not link, or the base already has the failure the change fixes, so the red proves nothing`;
}

/**
 * Records the new runs of a counterproof for `obligation` and returns the
 * proof the settle reducers read: the runs that make it up, or why it was
 * skipped. The outcome it returns carries the id of every run, so the same
 * counterproof can prove another obligation of the same call.
 */
function recordCounterproof(state, outcome, { obligation, tree, recordedAt }) {
  if (outcome.skipped) return { state, proof: { skipped: outcome.skipped }, outcome };
  const fresh = outcome.results.filter((result) => !result.id);
  const extra = (result) => ({
    obligation,
    ...(result.name ? { name: result.name } : {}),
    base: outcome.base,
    mount: result.control ? outcome.controlMount : outcome.mount,
    ...(result.control ? { control: true } : {}),
    ...(result.timed_out ? { timed_out: true } : {}),
    ...(!result.control && result.exit_code !== 0 && hasLoadError(checkLines(result.output)) ? { load_error: true } : {}),
  });
  const recorded = recordRuns(state, fresh.map((result) => runRecord(COUNTERPROOF, result.command, result, tree, recordedAt, extra(result))));
  const ids = [...recorded.ids];
  const results = outcome.results.map((result) => (result.id ? result : { ...result, id: ids.shift() }));
  // An inconclusive counterproof keeps its runs for reuse; the evidence marks it skipped.
  if (outcome.inconclusive) {
    const skipped = inconclusiveReason(outcome.inconclusive, results);
    return { state: recorded.state, proof: { skipped }, outcome: { ...outcome, results, skipped } };
  }
  return { state: recorded.state, proof: { runs: results.map((result) => result.id) }, outcome: { ...outcome, results } };
}

// The whole output of a failing counterproof or control stays local, as a
// failing check's does (E1.90): a fresh run writes it under its id once
// recorded, and a reused one cites the file its run left, while it lasts.
function keepCounterproofOutputs(root, change, outcome) {
  for (const result of outcome?.results || []) {
    if (result.exit_code === 0) continue;
    const file = result.output ? keepRunOutput(root, change, result.id, result.output) : keptRunOutput(root, change, result.id);
    if (file) result.output_file = file;
  }
}

// What run and check report of a counterproof, and its warnings.
function counterproofView(outcome) {
  const skipped = outcome.skipped ? [`counterproof skipped: ${outcome.skipped}`] : [];
  if (!outcome.results) return { view: { skipped: outcome.skipped }, warnings: skipped };
  const runs = outcome.results.map(({ id, exit_code, control, timed_out, reused, output_file }) => ({
    id,
    exit_code,
    ...(control ? { control } : {}),
    ...(timed_out ? { timed_out } : {}),
    ...(reused ? { reused } : {}),
    ...(output_file ? { output_file } : {}),
  }));
  const warnings = runs
    .filter((run) => run.timed_out && !run.control)
    .map((run) => `counterproof ${run.id} timed out after ${COUNTERPROOF_TIMEOUT_MS / 60000} minutes on the base (exit ${TIMED_OUT_EXIT}): it counts as failing`);
  return { view: { base: outcome.base, runs, ...(outcome.skipped ? { skipped: outcome.skipped } : {}) }, warnings: [...skipped, ...warnings] };
}

// What checks-changed contrasts (B7, E1.53): the checks and the ceremony
// settings of idd/config.yaml against the ones it declared at `base`.
function readConfigChange(root, base, context) {
  const baseConfig = readBaseConfig(root, base);
  return { baseChecks: baseConfig.checks, checks: context.checks, baseConfig: ceremonyConfig(baseConfig), config: ceremonyConfig(context) };
}

// The checks a check runs and the ones it skips (E1.67): a scoped check
// follows the paths of the change's diff against its base, whatever --base
// `diff` takes, so no --base skips a check.
function readCheckScope(root, values, current, context, { diff, baseChecks = readBaseConfig(root, diffBase({}, current)).checks }) {
  const scopeDiff = values.base ? readGitDiff(root, { base: diffBase({}, current) }) : diff;
  return scopeChecks(context.checks, { paths: scopeDiff.paths, baseChecks });
}

// The signals, gates and references the diff derives, recorded on `stored` as
// a check records them (REQ-idd-006), with the obligations they reopen.
function deriveFromDiff(stored, { context, inputs }) {
  const derived = applyDerivation(
    stored,
    deriveSignals({ intent: stored.intent, strictTdd: context.strictTdd, diff: inputs.diff, patterns: context.patterns, knowledge: inputs.knowledge, retracted: stored.retracted }),
  );
  return { state: reopenDerived(derived.state).state, added: derived.added };
}

// What a check reads before it runs anything: the diff against the change's
// base, the configuration it contrasts, the fitness checks of the references
// the diff derives and the declarations they still lack (E1.113). It refuses
// what check refuses (E1.44).
function readCheckInputs(root, values, current, context) {
  const diff = readGitDiff(root, { base: diffBase(values, current) });
  const { removal } = requireDeclaredCeremony(current, { diff, contractPatterns: context.contractPatterns, openRemoval: true });
  // The checks are contrasted with the change's base, whatever --base the
  // diff takes, so no --base runs checks the user has not approved.
  const configChange = readConfigChange(root, diffBase({}, current), context);
  const scope = readCheckScope(root, values, current, context, { diff, baseChecks: configChange.baseChecks });
  const { map, sources, warnings } = readKnowledgeSources(root);
  if (factCites(current.facts?.coverage).length) {
    requireFacts(current, activeFacts(root, touchedComponents(map, [...(current.plan?.paths || []), ...diff.paths])));
  }
  // The fitness checks follow the references this check's diff derives.
  const derivation = deriveSignals({ intent: current.intent, strictTdd: context.strictTdd, diff, patterns: context.patterns, knowledge: { map, sources }, retracted: current.retracted });
  const preview = applyDerivation(current, derivation).state;
  const fitness = changeFitness(root, preview);
  warnings.push(...fitness.warnings);
  // A cite whose line no longer reads as recorded warns (E1.118).
  for (const cite of changedCites(current.facts?.coverage, (file) => readCiteFile(root, file))) warnings.push(changedCiteWarning(current.change, cite));
  const records = readDecisionRecords(root, (preview.impacts || []).filter((entry) => entry.record).map((entry) => entry.record));
  const declarations = missingDeclarations(preview, { references: derivation.references, records });
  return { diff, configChange, scope, knowledge: { map, sources }, fitness, warnings, removal, declarations };
}

// What a check reads once its commands ran: the contract paths of the diff,
// the new ADRs the impacts attach, whether the reviewed paths changed and
// the changes since a candidate that waits for its correction, or that an
// approved review could still correct for its advisory findings (E1.63).
function readCheckOutcome(root, values, current, context, diff) {
  const reviewed = currentReview(current);
  let reviewedChanged = false;
  let correctionChanges;
  if (reviewed) {
    const trees = reviewTrees(root, values, current);
    reviewedChanged = reviewedPathsChanged(root, reviewed, reviewedTree(current), trees.tree, trees.numstat, context.patterns, diff);
    if (reviewed.status === "correction-required" || reviewed.status === "approved") {
      correctionChanges = treeNumstat(root, reviewed.current_candidate.candidate_tree, trees.tree);
    }
  }
  return {
    contractPaths: classifyContractPaths(diff.paths, context.contractPatterns),
    testHashes: current.obligations.some((entry) => PAIR_OBLIGATIONS.includes(entry.id)) ? pairTestHashes(root, diff) : {},
    records: readDecisionRecords(root, (current.impacts || []).filter((entry) => entry.record).map((entry) => entry.record)),
    reviewedChanged,
    correctionChanges,
  };
}

// Whether a check whose checks returned `results` would satisfy
// boundary-tests, so its counterproof has to run first (E1.48).
function settlesBoundary(state, diff, results) {
  const target = state.obligations.find((entry) => entry.id === "boundary-tests");
  return Boolean(target && target.status !== "withdrawn" && addedTests(diff).length > 0 && results.some((result) => result.exit_code === 0 && result.tests !== 0));
}

// Settles on `stored` what a check observed: the signals of the diff, the
// checks-changed gate, the check and fitness runs and every obligation they
// prove, with the counterproof of boundary-tests (E1.48). A run that counts as
// the check (E4.15) runs no fitness checks, so with some to run the impact
// declaration keeps only evidence of this tree. `skipped` names the checks the
// diff's paths left out (E1.67).
function settleCheck(stored, { context, inputs, outcome, checks, fitnessRuns, checkTreeBefore, checkTree, tree, recordedAt, fitnessDeferred = false, counterproof = null, skipped = [] }) {
  const reasons = {};
  const derived = deriveFromDiff(stored, { context, inputs });
  const gated = settleContractRemoval(settleChecksChange(derived.state, inputs.configChange), null);
  const runs = checks.map((result) => runRecord("checks", result.command, result, checkTreeBefore, recordedAt, { name: result.name }));
  const recorded = recordRuns(gated, runs);
  const fitnessRecorded = recordRuns(recorded.state, fitnessRuns.map((result) =>
    runRecord("fitness", result.command, result, checkTreeBefore, recordedAt, { ref: result.ref, ...(result.baseline ? { baseline: result.baseline } : {}) })));
  const counterproved = counterproof ? recordCounterproof(fitnessRecorded.state, counterproof, { obligation: "boundary-tests", tree, recordedAt }) : null;
  const settled = settleChecks(counterproved?.state ?? fitnessRecorded.state, { tree: checkTree, runIds: recorded.ids, recordedAt, skipped });
  const tested = settleBoundary(settled.state, { tree: checkTree, runIds: recorded.ids, recordedAt, tests: addedTests(inputs.diff), counterproof: counterproved?.proof ?? null });
  if (tested.reason) reasons["boundary-tests"] = tested.reason;
  const bound = settleTreeBound(tested.state, { tree, testHashes: outcome.testHashes, productFree: changesNoProduct(inputs.diff, context) });
  const contract = settleContract(bound, { tree: checkTree, checkEvidence: settled.evidence, ...outcome.contractPaths, recordedAt });
  if (contract.reason) reasons["contract-spec-and-test"] = contract.reason;
  const impacts = fitnessDeferred
    ? deferImpacts(contract.state, { tree: checkTree })
    : settleImpacts(contract.state, { records: outcome.records, fitness: { tree: checkTree, runIds: fitnessRecorded.ids }, recordedAt });
  if (impacts.reason) reasons["adr-impact-declaration"] = impacts.reason;
  const fresh = settleReviewFreshness(impacts.state, { reviewedChanged: outcome.reviewedChanged, correctionChanges: outcome.correctionChanges });
  return { state: fresh, added: derived.added, reasons, runIds: recorded.ids, evidence: settled.evidence, counterproof: counterproved?.outcome ?? null };
}

// The warning of a check, or of a run that counts as one, that stops for the
// declarations the diff derives (E1.113).
const UNDECLARED_WARNING = "adr-impact-declaration waits for the declarations the diff derives; once they are recorded, one ospec check runs every check and settles them";

// Checks or ceremony settings the user has not approved run nothing (E1.49):
// the check opens checks-changed with them and stops, so a command written to
// idd/config.yaml runs only after the user's answer. A refactor that removes
// documentation lines that read like a contract stops the same way at
// contract-removal (B9), since check refuses a kind before it runs anything.
// So does a diff that derives architecture references without their
// declaration (E1.113): the check records what the diff derives, so record
// impact takes those references, and asks for every declaration at once
// instead of running the checks twice.
async function awaitBeforeRun(root, values, context, inputs) {
  const undeclared = inputs.declarations.length > 0;
  let added = { signals: [], gates: [] };
  const { state, changed } = await mutateChange(
    root,
    values.change,
    existing((stored) => {
      const derived = undeclared ? deriveFromDiff(stored, { context, inputs }) : { state: stored, added };
      added = derived.added;
      const gated = settleContractRemoval(settleChecksChange(derived.state, inputs.configChange), inputs.removal);
      return { state: gated, changed: changedFrom(stored, gated) };
    }),
  );
  const unapproved = !checksApproved(state, inputs.configChange);
  const reasons = undeclared ? { "adr-impact-declaration": inputs.declarations.join("; ") } : {};
  const verdict = checkVerdict(state, { checks: context.checks, candidateCommand: context.candidateCommand, unapproved, undeclared, reasons, livingDoc: readLivingDoc(root, state) });
  const warnings = [...inputs.warnings];
  if (unapproved) warnings.push("no check ran: checks-changed waits for the user's approval of the checks and settings of idd/config.yaml");
  if (inputs.removal) warnings.push("no check ran: contract-removal waits for the user's answer on the documentation lines this refactor removes");
  if (undeclared) warnings.push(`no check ran: ${UNDECLARED_WARNING}`);
  return { change: state.change, changed, added, checks: [], ...verdict, next: nextAfterWrite(root, state), warnings };
}

// Runs every declared check on the working tree, but a scoped one whose paths
// the diff does not touch (E1.67), recomputes the signals from the diff and
// settles checks-pass on the tree the checks finished on.
async function check(root, values) {
  if (!values.change) throw new UsageError("check needs --change <id>");
  // The configuration comes before the change (E1.137).
  const context = readProjectContext(root);
  const current = await openChange(root, values.change);
  checkWorker(root, current);
  if (isIntentAmbiguous(current)) {
    const verdict = checkVerdict(current);
    return { change: current.change, changed: false, added: { signals: [], gates: [] }, checks: [], ...verdict, next: nextForChange(current) };
  }

  const inputs = readCheckInputs(root, values, current, context);
  if (!checksApproved(current, inputs.configChange) || inputs.removal || inputs.declarations.length > 0) return awaitBeforeRun(root, values, context, inputs);
  const { tree: treeBefore, checkTree: checkTreeBefore } = readCheckFingerprints(root, context.checks);
  const { run: scoped, skipped } = inputs.scope;
  const outputs = [];
  const checks = scoped.map(({ name, command }) => {
    const captured = captureCommand(command, { cwd: root });
    outputs.push(captured.output);
    return countedCheck(name, command, captured.result, captured.output);
  });
  const fitnessRuns = inputs.fitness.checks.map((check) => runFitness(root, current.base, check));
  // A skipped check runs nowhere in this check, its counterproof included.
  const counterproof = settlesBoundary(current, inputs.diff, checks) ? runCounterproof(root, current, { diff: inputs.diff, commands: scoped, checks: scoped, context }) : null;
  const { tree, checkTree } = readCheckFingerprints(root);
  const recordedAt = new Date().toISOString();
  const outcome = readCheckOutcome(root, values, current, context, inputs.diff);

  let settled;
  const { state, changed } = await mutateChange(
    root,
    values.change,
    existing((stored) => {
      settled = settleCheck(stored, { context, inputs, outcome, checks, fitnessRuns, checkTreeBefore, checkTree, tree, recordedAt, counterproof, skipped });
      return { state: settled.state, changed: changedFrom(stored, settled.state) };
    }),
  );
  // The state keeps the tail; the whole output of a failing check stays local (#511).
  checks.forEach((run, index) => {
    if (run.exit_code !== 0) run.output_file = keepRunOutput(root, state.change, settled.runIds[index], outputs[index]);
  });
  keepCounterproofOutputs(root, state.change, settled.counterproof);
  const verdict = checkVerdict(state, {
    checks: context.checks,
    candidateCommand: context.candidateCommand,
    results: checks,
    treeChanged: tree !== treeBefore || checkTree !== checkTreeBefore,
    reasons: settled.reasons,
    livingDoc: readLivingDoc(root, state),
  });
  const result = { change: state.change, changed, added: settled.added, checks: checks.map(({ counts, ...view }) => view), ...(skipped.length > 0 ? { skipped } : {}), tree: checkTree, ...verdict, next: nextAfterWrite(root, state) };
  const view = fitnessView(inputs.fitness, fitnessRuns);
  if (view) result.fitness = view;
  const warnings = [...inputs.warnings, ...fitnessWarnings(fitnessRuns, state.base)];
  if (settled.counterproof) {
    const counterproved = counterproofView(settled.counterproof);
    result.counterproof = counterproved.view;
    warnings.push(...counterproved.warnings);
  }
  if (warnings.length) result.warnings = warnings;
  return result;
}

// check --close (E4.15): the check, then the close once its verdict is ready.
// Any other verdict, or a refused close, refuses as ospec close does, and the
// refusal carries the check's result, whose evidence stays recorded.
async function checkAndClose(root, values) {
  const result = await check(root, values);
  const refuse = (error) => {
    error.check = result;
    return error;
  };
  if (result.verdict !== "ready") {
    const pending = [...result.missing.map((entry) => entry.obligation), ...(result.decision ? [`gate ${result.decision.gate}`] : [])];
    const error = new IddRecordError("close-refused", `close refused: the check answered ${result.verdict} (${pending.join(", ")})`);
    if (result.next.next_step.command) error.how = result.next.next_step.command;
    throw refuse(error);
  }
  let closed;
  try {
    closed = await close(root, values);
  } catch (error) {
    if (error instanceof IddRecordError) throw refuse(error);
    throw error;
  }
  const { next, ...checked } = result;
  // The close removed the outputs of the change, so the check cites none.
  for (const run of [...checked.checks, ...(checked.counterproof?.runs || [])]) delete run.output_file;
  return { ...checked, close: closed };
}

// Runs one test command for an obligation `ospec run` proves and records the
// run: a passing run after a failing one on another tree records a red → green
// pair once the diff adds a line to a test and its counterproof fails on the
// base (E1.48), and a passing migration test records its evidence with the
// plan. A command equal to the only declared check also counts as that check
// (E4.15): it settles what ospec check settles, but runs no fitness check.
async function runObligation(root, values) {
  const purpose = RUN_OBLIGATIONS[values.obligation];
  if (!purpose) {
    throw new UsageError(`run proves ${Object.keys(RUN_OBLIGATIONS).join(", ")}; the declared checks run with ospec check`);
  }
  const migration = values.obligation === "migration-compat-and-test";
  if (!values.change) throw new UsageError("run needs --change <id>");
  if (!values.command) throw new UsageError("run needs --command <cmd>");
  if (migration && !values.plan?.trim()) throw new UsageError("a migration test run needs --plan <compatibility or rollback plan>");
  // The configuration comes before the change (E1.137).
  const context = readProjectContext(root);
  const current = await openChange(root, values.change);
  checkWorker(root, current);
  if (isIntentAmbiguous(current)) throw new IddRecordError("ambiguous-intent-open", "nothing runs while the intent is ambiguous");
  const target = current.obligations.find((entry) => entry.id === values.obligation);
  if (!target) throw new IddRecordError("unknown-obligation", `change ${current.change} has no obligation ${values.obligation}; derive its signals with ospec signals`);
  if (target.status === "withdrawn") throw new IddRecordError("obligation-withdrawn", `obligation ${values.obligation} is withdrawn`);

  const [onlyCheck] = context.checks.length === 1 && context.checks[0].command.trim() === values.command.trim() ? context.checks : [];
  const warnings = [];
  let inputs = null;
  let undeclared = null;
  if (onlyCheck) {
    // What check would refuse leaves the run as a test run only.
    try {
      inputs = readCheckInputs(root, values, current, context);
    } catch (error) {
      if (!(error instanceof IddRecordError)) throw error;
      warnings.push(`not counted as check ${onlyCheck.name}: ${error.message}${error.how ? `; ${error.how}` : ""}`);
    }
    // So do the declarations check asks for before it runs anything (E1.113):
    // the run records what the diff derives, as that check does.
    if (inputs?.declarations.length > 0) {
      warnings.push(`not counted as check ${onlyCheck.name}: ${UNDECLARED_WARNING}`);
      [undeclared, inputs] = [inputs, null];
    }
  }
  const { tree, checkTree: checkTreeBefore } = inputs
    ? readCheckFingerprints(root, context.checks)
    : { tree: readTreeFingerprint(root), checkTree: null };
  const pairing = !migration && pairRed(current.runs || [], { purpose, command: values.command, unit: values.unit, tree });
  const pairDiff = pairing ? inputs?.diff ?? readGitDiff(root, { base: diffBase(values, current) }) : null;
  const tests = pairDiff ? pairTestHashes(root, pairDiff) : {};
  const { result, output: wholeOutput } = captureCommand(values.command, { cwd: root });
  const recordedAt = new Date().toISOString();
  const extra = values.unit ? { unit: values.unit } : {};
  const after = inputs
    ? { ...readCheckFingerprints(root), outcome: readCheckOutcome(root, values, current, context, inputs.diff) }
    : null;
  const checkResult = inputs ? countedCheck(onlyCheck.name, onlyCheck.command, result, wholeOutput) : null;
  // E1.48: a passing run that would close its pair needs a test in the diff
  // and its counterproof; as the only check, the same counterproof proves
  // boundary-tests.
  let pairCounterproof = null;
  if (result.exit_code === 0 && Object.keys(tests).length > 0) {
    // The checks control the counterproof, but a scoped one the diff leaves out (E1.67).
    const controls = inputs?.scope.run ?? readCheckScope(root, values, current, context, { diff: pairDiff }).run;
    pairCounterproof = runCounterproof(root, current, { diff: pairDiff, commands: [{ command: values.command }], checks: controls, context });
  }
  const boundaryCounterproof =
    inputs && settlesBoundary(current, inputs.diff, [checkResult])
      ? (pairCounterproof ?? runCounterproof(root, current, { diff: inputs.diff, commands: [{ command: onlyCheck.command, name: onlyCheck.name }], checks: inputs.scope.run, context }))
      : null;

  let runId;
  let evidence;
  let settledCheck = null;
  let pairRecorded = null;
  const { state } = await mutateChange(
    root,
    values.change,
    existing((stored) => {
      const recorded = recordRuns(stored, [runRecord(purpose, values.command, result, tree, recordedAt, extra)]);
      [runId] = recorded.ids;
      let pairState = recorded.state;
      let proof = null;
      if (pairCounterproof) {
        const counterproved = recordCounterproof(pairState, pairCounterproof, { obligation: values.obligation, tree, recordedAt });
        ({ state: pairState, proof, outcome: pairRecorded } = counterproved);
        // The green run names its counterproof, so a refused pair says why.
        if (proof.runs) pairState.runs.find((run) => run.id === runId).counterproof = [...proof.runs];
      }
      const settled = migration
        ? settleMigration(pairState, { runId, plan: values.plan.trim(), recordedAt })
        : settlePair(pairState, { obligation: values.obligation, runId, recordedAt, tests, counterproof: proof });
      evidence = settled.evidence;
      if (undeclared) return { state: deriveFromDiff(settled.state, { context, inputs: undeclared }).state, changed: true };
      if (!inputs) return { state: settled.state, changed: true };
      const fitnessDeferred = inputs.fitness.checks.length > 0;
      const counterproof = boundaryCounterproof && boundaryCounterproof === pairCounterproof ? pairRecorded : boundaryCounterproof;
      settledCheck = settleCheck(settled.state, { context, inputs, outcome: after.outcome, checks: [checkResult], fitnessRuns: [], checkTreeBefore, checkTree: after.checkTree, tree: after.tree, recordedAt, fitnessDeferred, counterproof });
      return { state: settledCheck.state, changed: true };
    }),
  );
  const counted = settledCheck
    ? { results: [checkResult], treeChanged: after.tree !== tree || after.checkTree !== checkTreeBefore, reasons: settledCheck.reasons }
    : undeclared
      ? { undeclared: true, reasons: { "adr-impact-declaration": undeclared.declarations.join("; ") } }
      : {};
  const verdict = checkVerdict(state, { ...context, ...counted, livingDoc: readLivingDoc(root, state) });
  const output = { change: state.change, run: { id: runId, ...extra, ...result }, evidence };
  if (result.exit_code !== 0) output.run.output_file = keepRunOutput(root, state.change, runId, wholeOutput);
  if (settledCheck) output.check = { name: onlyCheck.name, run: settledCheck.runIds[0], evidence: settledCheck.evidence, added: settledCheck.added };
  const counterproved = pairRecorded ?? settledCheck?.counterproof;
  keepCounterproofOutputs(root, state.change, counterproved);
  if (counterproved) {
    const view = counterproofView(counterproved);
    output.counterproof = view.view;
    warnings.push(...view.warnings);
  }
  if (warnings.length) output.warnings = warnings;
  // A passing run that closes no pair says why, as ospec check does (#510).
  const refused = !migration && !evidence && result.exit_code === 0 ? verdict.missing.find((entry) => entry.obligation === values.obligation)?.reason : null;
  if (refused) output.reason = refused;
  return { ...output, ...verdict, next: nextAfterWrite(root, state) };
}

// --- close (REQ-idd-009, REQ-idd-017) ---------------------------------------

function livingDocFile(root, changeId) {
  return path.join(changeDir(root, changeId), LIVING_DOC_FILE);
}

// Decisions may stay empty only when the declared plan holds no decision
// (E4.16); a change without a plan keeps needing them.
function readLivingDoc(root, state) {
  if (!state.obligations.some((entry) => entry.id === "living-doc" && entry.status !== "withdrawn")) return null;
  try {
    // Validated as the CLI writes it: a document opened before the log gets
    // its section on the next write (E1.77).
    return livingDocStatus(renderLivingDoc(fs.readFileSync(livingDocFile(root, state.change), "utf8"), state), { decisionRequired: state.plan?.decision !== false });
  } catch (error) {
    if (error.code === "ENOENT") return livingDocStatus(null);
    throw error;
  }
}

function writeEvidenceSection(root, state) {
  const file = livingDocFile(root, state.change);
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  const rendered = renderEvidence(text, state);
  if (rendered !== text) fs.writeFileSync(file, rendered);
}

// The tree-bound evidence must come from the tree being closed: the last check
// settled it on that tree (B2: a hand edit could restore an older one).
function requireFreshEvidence(root, state, diff) {
  const read = (fingerprint) => {
    let value;
    return () => (value ??= fingerprint(root));
  };
  const stale = staleEvidence(state, { tree: read(readTreeFingerprint), checkTree: read(readCheckTreeFingerprint), tests: read(() => pairTestHashes(root, diff())) });
  if (stale.length === 0) return;
  const what = stale.includes("checks-pass") ? "the tree changed after the last ospec check" : `${stale.join(", ")} holds evidence of another tree`;
  throw new IddRecordError("evidence-stale", `${what}: run ospec check before closing`);
}

// close derives the signals again as ospec check does (B2): a signal, gate or
// reference the diff derives and the state lacks was removed by hand, and
// check records it again. It refuses what check refuses (E1.44).
function requireDerived(root, state, diff) {
  const context = readProjectContext(root);
  requireDeclaredCeremony(state, { diff, contractPatterns: context.contractPatterns });
  // A check against another --base may have counted older tests as added (B3),
  // or older contract documents and tests as touched (E1.53).
  const satisfied = (id) => state.obligations.some((entry) => entry.id === id && entry.status === "satisfied");
  const contract = classifyContractPaths(diff.paths, context.contractPatterns);
  const inflated = [
    satisfied("boundary-tests") && addedTests(diff).length === 0 && "boundary-tests is satisfied, but the diff against the change's base adds no line to a test",
    satisfied("contract-spec-and-test") &&
      (contract.documents.length === 0 || contract.tests.length === 0) &&
      "contract-spec-and-test is satisfied, but the diff against the change's base touches no contract document or no test of the contract",
  ].find(Boolean);
  if (inflated) {
    const error = new IddRecordError("close-refused", `close refused: ${inflated}`);
    error.how = `ospec check --change ${state.change} reads the diff against the change's base`;
    throw error;
  }
  const { map, sources } = readKnowledgeSources(root);
  const derived = applyDerivation(state, deriveSignals({ intent: state.intent, strictTdd: context.strictTdd, diff, patterns: context.patterns, knowledge: { map, sources }, retracted: state.retracted }));
  const known = new Set((state.impacts || []).map((entry) => `${entry.kind}:${entry.id}`));
  const gated = settleChecksChange(state, readConfigChange(root, diffBase({}, state), context));
  const lacking = [
    ...derived.added.signals.map((id) => `signal ${id}`),
    ...derived.added.gates.map((id) => `gate ${id}`),
    ...(derived.state.impacts || []).filter((entry) => !known.has(`${entry.kind}:${entry.id}`)).map((entry) => `${entry.kind} ${entry.id}`),
    ...(JSON.stringify(gated.gates) === JSON.stringify(state.gates) ? [] : ["gate checks-changed"]),
  ];
  if (lacking.length === 0) return map;
  const error = new IddRecordError("close-refused", `close refused: the diff derives ${lacking.join(", ")}, which the state lacks`);
  error.how = `ospec check --change ${state.change} records it`;
  throw error;
}

// The archived states of `changeId`, oldest first: an id closed or abandoned
// may be opened again, so the archive can hold it more than once.
function readArchives(root, changeId) {
  const archive = path.join(root, ...ARCHIVE_ROOT.split("/"));
  let names = [];
  try {
    names = fs.readdirSync(archive);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return names
    .filter((entry) => /^\d{4}-\d{2}-\d{2}-/.test(entry) && entry.slice(11) === changeId)
    .sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(archive, name, STATE_FILE), "utf8")))
    .filter((state) => state.change === changeId);
}

// The last close of `changeId` in the archive; an abandoned one is no close.
function readArchived(root, changeId) {
  return readArchives(root, changeId).findLast((state) => state.status === "closed") ?? null;
}

async function findArchived(root, changeId) {
  return readArchived(root, changeId);
}

// What a follow-up needs of the change it completes (#513): the changelog
// the project declares, the archived state of that change and whether its
// entry is still under ## [Unreleased].
function readCompleted(root, changeId) {
  changeDir(root, changeId);
  const team = readTeam(root, "idd");
  const file = team.changelog.source === CONFIG_FILE && team.changelog.value !== CHANGELOG_NONE ? team.changelog.value : null;
  const archived = readArchived(root, changeId);
  const unreleased = file && archived ? unreleasedEntry(readText(path.join(root, ...file.split("/"))), changeId) : null;
  return { changelog: file, archived, unreleased };
}

// The configuration comes before the change and anything close writes
// (E1.137), but the close that resumes a closed change skips an invalid one,
// as its changelog entry does (REQ-idd-025).
async function requireCloseConfig(root, changeId) {
  try {
    readProjectConfig(root);
  } catch (error) {
    if (!(error instanceof IddConfigError)) throw error;
    const state = await readChange(root, changeId);
    if (!(state ? state.status === "closed" : readArchived(root, changeId))) throw error;
  }
}

async function close(root, values) {
  if (!values.change) throw new UsageError("close needs --change <id>");
  changeDir(root, values.change);
  await requireCloseConfig(root, values.change);
  await fsp.mkdir(path.join(root, ...ARCHIVE_ROOT.split("/")), { recursive: true });
  const lockTarget = path.join(root, ...ARCHIVE_ROOT.split("/"), `${values.change}.close`);
  let cover;
  const result = await withFileLock(lockTarget, async () => {
    let state = await readChange(root, values.change);
    let delivery = null;
    let wroteFacts = false;
    // Only the close that compared the tree with the evidence names what covers it.
    let verified = false;
    if (!state) {
      const archived = await findArchived(root, values.change);
      if (!archived) {
        if (readArchives(root, values.change).length > 0) throw new IddRecordError("change-abandoned", `change ${values.change} is abandoned`);
        throw new IddRecordError("unknown-change", "no such change; open it with record intent first");
      }
      state = archived;
    } else if (state.status === "abandoned") {
      throw new IddRecordError("change-abandoned", `change ${state.change} is abandoned`);
    } else if (state.status === "open") {
      requireWorkerReturn(state);
      let closingDiff;
      const diff = () => (closingDiff ??= readGitDiff(root, { base: diffBase({}, state) }));
      if (factCites(state.facts?.coverage).length) {
        requireFacts(state, activeFacts(root, touchedComponents(readComponentMap(root), [...(state.plan?.paths || []), ...diff().paths])));
      }
      requireFreshEvidence(root, state, diff);
      const livingDoc = readLivingDoc(root, state);
      const closedAt = new Date().toISOString();
      // A refused close leaves the changelog as it was, so it is refused first,
      // and so is an unreadable delivery configuration.
      const closed = closeChange(state, { closedAt, livingDoc }).state;
      const map = requireDerived(root, state, diff());
      if (closed.facts?.coverage) {
        const components = touchedComponents(map, [...(state.plan?.paths || []), ...diff().paths]);
        if (components.length) closed.facts.components = components;
      }
      readTeam(root, "idd");
      // A follow-up closes only while the entry it leans on is unpublished (#513).
      if (state.completes) requireCompletable(state.completes, readCompleted(root, state.completes));
      const validated = serializeState(state);
      wroteFacts = await publishFacts(root, closed, async () => {
        ({ state } = await mutateChange(root, values.change, existing((stored) => {
          // El estado que se cierra debe seguir siendo el que se validó antes de tomar el lock.
          if (serializeState(stored) !== validated) {
            throw new IddRecordError("state-changed", "state.yaml changed while close validated it: run ospec close again");
          }
          return { state: closed, changed: true };
        })));
      });
      // The entry follows the closed state: a state that fails to save leaves
      // the changelog as it was, so the tree keeps the evidence fresh.
      delivery = closeDelivery(root, state, { write: true });
      verified = true;
    } else {
      requireResumable(state);
      wroteFacts = await publishFacts(root, state);
      // A close that saved the state but not its entry writes it now.
      delivery = closeDelivery(root, state, { write: true, strict: false });
    }
    if (await fsp.stat(changeDir(root, state.change)).then(() => true, () => false)) writeEvidenceSection(root, state);
    const archive = await archiveChange(root, state);
    dropRunOutputs(root, state.change);
    const changelog = delivery?.changelog;
    cover = { state, verified, wrote: [archive.destination, ...(wroteFacts ? [FACTS_FILE] : []), ...(changelog?.written ? [changelog.path] : [])] };
    const queue = executionMode(root);
    const warnings = [...skippedCheckWarnings(state), ...testCountWarnings(state), ...counterproofWarnings(state), ...unverifiedGateWarnings(state), ...unverifiedRetractWarnings(state), ...queue.warnings];
    warnings.push(...fitnessWarnings(currentFitnessRuns(state), state.base));
    return {
      change: state.change,
      status: state.status,
      closed_at: state.closed_at,
      archive,
      checks_cover: null,
      assumptions: state.assumptions || [],
      reviews: reviewAttestations(state),
      // Each answer an automatic run recorded (REQ-idd-030); compact JSON
      // leaves the empty list out.
      delegated_answers: delegatedAnswers(state),
      // The message the change recorded for its commit (E1.140).
      ...(state.commit_message ? { commit_message: state.commit_message } : {}),
      ...(warnings.length ? { warnings } : {}),
      records: readKnowledgeRecords(root, state, archive.destination),
      ...(delivery ?? closeDelivery(root, state, { write: false })),
      // Read once the change is archived, so its phase counts as done.
      ...(queue.executionMode ? { execution_mode: queue.executionMode } : {}),
    };
  });
  // The lock file is no part of the tree close leaves: it is read once released.
  const run = cover.verified && owningRun(root, result.change);
  const parent = run && readHead(root);
  let attempted = false;
  const tree = () => {
    attempted = true;
    return snapshotTree(root, { state: true });
  };
  result.checks_cover = checksCover(cover.state, { ...cover, tree });
  // Un check omitido impide acreditar cobertura pero el cierre sí comparó la evidencia.
  if (run && run.items[run.current].status === "running" && (!attempted || result.checks_cover.tree)) {
    await saveCloseTree(root, run, result.archive.destination + "/" + STATE_FILE, parent, result.checks_cover.tree || tree());
  }
  return result;
}

// Archives the change the user's answer just abandoned (REQ-idd-028), or
// finishes that archive after an interruption: nothing runs, the changelog
// and the working tree stay as they are, and no knowledge record is returned.
async function archiveAbandoned(root, state) {
  const archive = await archiveChange(root, state);
  dropRunOutputs(root, state.change);
  const gate = state.gates.findLast((entry) => entry.id === ABANDON_GATE && entry.status === "resolved");
  const warnings = unverifiedGateWarnings({ ...state, gates: gate ? [gate] : [] });
  return {
    change: state.change,
    status: state.status,
    abandoned: { ...state.abandoned, answer: gate?.answer ?? null, source: gate?.source ?? null },
    archive,
    pending_obligations: state.obligations.filter((entry) => entry.status === "pending").map((entry) => entry.id),
    ...(warnings.length ? { warnings } : {}),
  };
}

// `ospec abandon` (REQ-idd-028) asks the user, at the abandon gate, to give
// the change up, withdraws that question, or finishes the archive of a
// change already abandoned. It archives nothing itself: the answer does,
// through record gate.
async function abandon(root, values) {
  if (!values.change) throw new UsageError("abandon needs --change <id>");
  changeDir(root, values.change);
  const asks = values.reason !== undefined || values["superseded-by"] !== undefined;
  if (values.cancel && asks) throw new UsageError("abandon --cancel takes no --reason or --superseded-by");
  // The configuration comes before the change (E1.137), also when abandon
  // only finishes an archive.
  readProjectConfig(root);
  const current = await readChange(root, values.change);
  if (!current) {
    const last = readArchives(root, values.change).at(-1);
    if (!last) throw new IddRecordError("unknown-change", "no such change; ospec status lists the open ones");
    if (last.status === "abandoned" && !asks && !values.cancel) return { abandon: "archived", ...(await archiveAbandoned(root, last)) };
    throw new IddRecordError(last.status === "abandoned" ? "change-abandoned" : "change-closed", `change ${values.change} is ${last.status}`);
  }
  if (current.status === "abandoned" && !asks && !values.cancel) return { abandon: "archived", ...(await archiveAbandoned(root, current)) };
  if (!values.cancel && !values.reason?.trim()) {
    throw new UsageError('abandon needs --reason "<why the change is given up>", or --cancel to withdraw the question');
  }
  const supersededBy = values["superseded-by"];
  const known = (id) => CHANGE_ID_PATTERN.test(id) && (fs.existsSync(path.join(changeDir(root, id), STATE_FILE)) || readArchives(root, id).length > 0);
  const recorded = await mutateChange(root, values.change, existing((state) =>
    recordAbandon(state, values.cancel ? { cancel: true } : { reason: values.reason, supersededBy, supersededKnown: supersededBy !== undefined && known(supersededBy) })));
  return { abandon: values.cancel ? "cancelled" : "asked", change: recorded.state.change, changed: recorded.changed, next: nextAfterWrite(root, recorded.state) };
}

// The changelog entry and the release of a closing change (REQ-idd-025), only
// for what idd/config.yaml declares: the profile recommends, never writes.
// Closing writes the entry once, and a resumed close writes it if it is
// missing; closing an archived change reads the file and reports it. An
// unreadable configuration refuses the first close and is skipped after it.
function closeDelivery(root, state, { write, strict = write }) {
  let team;
  try {
    team = readTeam(root, "idd");
  } catch (error) {
    if (!strict && (error instanceof IddConfigError || error instanceof TeamProfileError)) return {};
    throw error;
  }
  const declared = (option) => (option.source === CONFIG_FILE ? option.value : null);
  const file = declared(team.changelog);
  const result = {};
  let text = null;
  if (file && file !== CHANGELOG_NONE) {
    const target = path.join(root, ...file.split("/"));
    text = readText(target);
    if (state.completes) {
      // A follow-up adds no entry (#513): the one of the change it completes
      // stands, with the line the follow-up declared when it declared one.
      let entry = unreleasedEntry(text, state.completes);
      let written = false;
      if (write && entry && state.changelog_line) {
        const replaced = replaceUnreleasedEntry(text, state.completes, state.changelog_line);
        if (replaced.written) fs.writeFileSync(target, replaced.text);
        ({ text, written, entry } = replaced);
      }
      result.changelog = { path: file, completes: state.completes, section: entry?.section ?? null, entry: entry?.line ?? null, written };
    } else {
      const entry = changelogEntry(state);
      let written = false;
      if (write) {
        const added = addEntry(text, entry);
        if (added.written) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, added.text);
        }
        ({ text, written } = added);
      }
      result.changelog = { path: file, section: entry.section, entry: entry.line, written };
    }
  }
  if (declared(team.release) === "per-change") {
    // Without a changelog nothing gives the version or the notes.
    const proposal = text == null ? (result.changelog ? null : { version: null, bump: null, tag: null, notes: null }) : proposeRelease(text);
    if (proposal) result.release = proposal;
  }
  // With an integration branch the release waits for the promotion: close
  // returns where the merge goes and when the version is proposed (#458).
  // With a written order, close returns it so the delivery follows it.
  if (team.integration || team.order) result.delivery = deliveryBlock(team);
  return result;
}

// How each trust review evidence of the change was attested (OSP-029); null
// for evidence recorded before attestation existed.
function reviewAttestations(state) {
  return state.evidence
    .filter((entry) => entry.kind === "frozen-review")
    .map((entry) => ({ evidence: entry.id, lineage_id: entry.detail?.lineage_id ?? null, attestation: entry.detail?.attestation ?? null }));
}

// The knowledge records of REQ-idd-024, read from the archived change and the
// new ADRs it attached; a missing ADR keeps its id as the title.
function readKnowledgeRecords(root, state, destination) {
  const livingDoc = readText(path.join(root, ...destination.split("/"), LIVING_DOC_FILE));
  const adrTitles = new Map();
  for (const { record } of state.impacts || []) {
    if (!record) continue;
    const heading = /^# +(.+?)\s*$/m.exec(readText(path.join(root, ...record.split("/"))) || "");
    if (heading) adrTitles.set(record, heading[1]);
  }
  return knowledgeRecords({ state, livingDoc, destination, adrTitles });
}

// The answer of the dialog of ospec-workflow-mod and what the dialog showed,
// as JSON on standard input (E1.82): their free text never goes through the
// arguments, which a batch file on the way (ospec.cmd, a shim of node) would
// read again.
function dialogInput() {
  const needs = 'record gate --stdin needs {"answer": <text>, "shown": <text>} as JSON on standard input';
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch (error) {
    throw new UsageError(`${needs}: ${error.message}`);
  }
  if (input === null || typeof input !== "object" || typeof input.answer !== "string" || typeof input.shown !== "string") throw new UsageError(needs);
  return { answer: input.answer, shown: input.shown, signature: input.signature };
}

// Linux glibc dev_t encoding (sys/sysmacros.h) for comparing fstatSync().dev
// with /proc/self/mountinfo's major:minor column.
function linuxDev(dev) {
  const v = BigInt(dev);
  return `${((v >> 8n) & 0xfffn) | ((v >> 32n) & 0xfffff000n)}:${(v & 0xffn) | ((v >> 12n) & 0xffffff00n)}`;
}

function parseMountinfo(text) {
  return text.split("\n").map((line) => {
    const f = line.split(" "), sep = f.indexOf("-", 6);
    return sep >= 6 && f.length >= sep + 3 ? { id: f[0], parent: f[1], dev: f[2], root: f[3], target: f[4], options: f[5].split(","), fstype: f[sep + 1] } : null;
  }).filter(Boolean);
}

// Inspect opened descriptors on genuine non-overmounted procfs and bind
// /proc/self/fdinfo live to this process (random read offset + ENOENT on close)
// so neither a replacement nor unshare(CLONE_NEWUSER) /proc bind-mounts can forge the key.
function dialogKey() {
  if (process.platform !== "linux") return null;
  const file = "/run/ospec-dialog/session.pub", PROC_MAGIC = 0x9fa0;
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK, O_DIRECTORY } = fs.constants;
  const fileFlags = O_RDONLY | O_NOFOLLOW | O_NONBLOCK, dirFlags = O_RDONLY | O_DIRECTORY | O_NOFOLLOW;
  const fds = new Set();
  const open = (target, flags) => { const fd = fs.openSync(target, flags); fds.add(fd); return fd; };
  const close = (fd) => { fds.delete(fd); fs.closeSync(fd); };
  const closedInProc = (fd) => {
    try { fs.lstatSync(`/proc/self/fdinfo/${fd}`); return false; } catch (error) { return error?.code === "ENOENT"; }
  };
  try {
    if (fs.statfsSync("/proc").type !== PROC_MAGIC) return null;
    const procFd = open("/proc", dirFlags), procStat = fs.fstatSync(procFd, { bigint: true });
    if (!procStat.isDirectory() || fs.lstatSync("/proc", { bigint: true }).dev !== procStat.dev) return null;
    const selfPid = fs.readlinkSync("/proc/self");
    if (!/^\d+$/.test(selfPid)) return null;
    let procMntId = null;
    const readFdinfo = (targetFd, checkSelf = false) => {
      const infoPath = `/proc/self/fdinfo/${targetFd}`;
      if (fs.statfsSync(infoPath).type !== PROC_MAGIC) return null;
      const infoFd = open(infoPath, fileFlags);
      try {
        const infoStat = fs.fstatSync(infoFd, { bigint: true });
        if (!infoStat.isFile() || infoStat.dev !== procStat.dev) return null;
        if (checkSelf) {
          const selfInfo = readFdinfo(infoFd, false);
          if (!selfInfo || selfInfo.mntId !== procMntId || selfInfo.ino !== infoStat.ino) return null;
        }
        const text = fs.readFileSync(infoFd, "utf8");
        const pos = /^pos:\s+(\d+)$/m.exec(text)?.[1];
        const mntId = /^mnt_id:\s+(\d+)$/m.exec(text)?.[1];
        const ino = /^ino:\s+(\d+)$/m.exec(text)?.[1];
        return pos && mntId && ino ? { pos: BigInt(pos), mntId, ino: BigInt(ino) } : null;
      } finally {
        close(infoFd);
      }
    };
    const procInfo = readFdinfo(procFd, false);
    if (!procInfo || procInfo.ino !== procStat.ino) return null;
    procMntId = procInfo.mntId;
    if (fs.statfsSync("/proc/self/fdinfo").type !== PROC_MAGIC) return null;
    const fiDir = open("/proc/self/fdinfo", dirFlags), fiStat = fs.fstatSync(fiDir, { bigint: true }), fiInfo = readFdinfo(fiDir, false);
    if (!fiStat.isDirectory() || fiStat.dev !== procStat.dev || !fiInfo || fiInfo.mntId !== procMntId || fiInfo.ino !== fiStat.ino) return null;
    close(fiDir);
    if (!closedInProc(fiDir)) return null;
    // Read sequentially while verifying /proc/self/fdinfo tracks this process's
    // live file offset across a random step and returns ENOENT on close.
    const readLive = (fd, stat, expectedMntId) => {
      const before = readFdinfo(fd, true);
      if (!before || before.pos !== 0n || before.ino !== stat.ino) return null;
      if (expectedMntId !== null && before.mntId !== expectedMntId) return null;
      const step = crypto.randomInt(1, 10), first = Buffer.alloc(step);
      const n1 = fs.readSync(fd, first, 0, step, null);
      if (n1 !== step) return null;
      const mid = readFdinfo(fd, true);
      if (!mid || mid.pos !== BigInt(n1) || mid.ino !== stat.ino || mid.mntId !== before.mntId) return null;
      const chunks = [first], chunk = Buffer.alloc(4096);
      let total = n1;
      for (;;) {
        const n = fs.readSync(fd, chunk, 0, chunk.length, null);
        if (n === 0) break;
        chunks.push(Buffer.from(chunk.subarray(0, n)));
        total += n;
      }
      if (total <= n1) return null;
      const after = readFdinfo(fd, true);
      if (!after || after.pos !== BigInt(total) || after.ino !== stat.ino || after.mntId !== before.mntId) return null;
      close(fd);
      if (!closedInProc(fd)) return null;
      return { text: Buffer.concat(chunks).toString("utf8"), mntId: before.mntId };
    };
    const readProc = (rel) => {
      const target = `/proc/self/${rel}`;
      if (fs.statfsSync(target).type !== PROC_MAGIC) return null;
      const pfd = open(target, fileFlags), pstat = fs.fstatSync(pfd, { bigint: true });
      if (!pstat.isFile() || pstat.dev !== procStat.dev) return null;
      return readLive(pfd, pstat, procMntId)?.text ?? null;
    };
    // Require the initial UID mapping and no effective or permitted SYS_ADMIN.
    const uidMap = readProc("uid_map");
    if (!uidMap || uidMap.trim().split(/\s+/).join(" ") !== "0 0 4294967295") return null;
    const status = readProc("status");
    if (!status || /^Pid:\s+(\d+)$/m.exec(status)?.[1] !== selfPid) return null;
    for (const field of ["CapEff", "CapPrm"]) {
      const bits = new RegExp(`^${field}:\\s+([0-9a-f]+)$`, "m").exec(status)?.[1];
      if (!bits || (BigInt("0x" + bits) & (1n << 21n))) return null;
    }
    const fd = open(file, fileFlags), stat = fs.fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.size < 60n || stat.size > 61n) return null;
    const keyRead = readLive(fd, stat, null);
    if (!keyRead) return null;
    const mountinfo = readProc("mountinfo");
    if (!mountinfo) return null;
    const mounts = parseMountinfo(mountinfo), procMount = mounts.find((m) => m.id === procMntId);
    if (!procMount || procMount.target !== "/proc" || procMount.root !== "/" || procMount.fstype !== "proc" || procMount.dev !== linuxDev(procStat.dev)) return null;
    if (mounts.some((m) => (m.id !== procMntId && m.target === "/proc") || m.target === "/proc/self" || m.target.startsWith("/proc/self/") || m.target === `/proc/${selfPid}` || m.target.startsWith(`/proc/${selfPid}/`))) return null;
    const mount = mounts.find((m) => m.id === keyRead.mntId);
    if (!mount || mount.target !== file || mount.dev !== linuxDev(stat.dev) || !mount.options.includes("ro")) return null;
    const key = keyRead.text.trimEnd();
    return /^[A-Za-z0-9+/]{59}=$/.test(key) ? key : null;
  } catch {
    return null;
  } finally {
    for (const fd of fds) { try { fs.closeSync(fd); } catch {} }
  }
}

function dialogBinding(root, state) {
  return crypto.createHash("sha256").update(JSON.stringify([fs.realpathSync(root), state])).digest("hex");
}

function verifiedDialog(root, state, gate, { answer, shown, signature }) {
  if (process.env.OSPEC_GATE_DIALOG !== "1" || typeof signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
  const pin = dialogKey();
  if (!pin) return false;
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(pin, "base64"), format: "der", type: "spki" });
    const data = JSON.stringify(["ospec-dialog-v1", dialogBinding(root, state), state.change, gate, shown, answer]);
    return key.asymmetricKeyType === "ed25519" && crypto.verify(null, Buffer.from(data), key, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

// --- trust review on the bounded review lineage (REQ-idd-016) --------------

function resultText(raw) {
  if (!raw.startsWith("@")) return raw;
  try {
    return fs.readFileSync(raw.slice(1), "utf8");
  } catch (error) {
    throw new UsageError(`cannot read ${raw.slice(1)}: ${error.message}`);
  }
}

function readResult(raw) {
  if (!raw) throw new UsageError("review incomplete, record and validate need --result <json> or --result @<file>");
  const text = resultText(raw);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new UsageError(`--result is not JSON: ${error.message}`);
  }
}

// Whether the reviewed paths, any security-boundary path the diff now touches
// or any file whose added lines hold a security sink (E1.50) differ from
// `approvedTree`, the tree the approval of the last review covers: its
// candidate, or the tree of its validated advisory correction (E1.63).
function reviewedPathsChanged(root, lineage, approvedTree, tree, numstat, patterns, diff) {
  if (!lineage) return true;
  const paths = new Set([...lineage.genesis.paths, ...securityHits(diff, patterns).map((hit) => hit.file)]);
  for (const { path: file } of numstat) {
    if (matchImpact(file, patterns).some((hit) => hit.signal === "security-boundary")) paths.add(file);
  }
  const reviewed = treeBlobs(root, approvedTree);
  const current = treeBlobs(root, tree);
  return [...paths].some((file) => reviewed.get(file) !== current.get(file));
}

// A change opened before the first commit (base null) reviews against the
// empty tree, as its diff does, so what it commits stays in the review.
function reviewTrees(root, values, state) {
  const baseTree = commitTree(root, values.base || (state.base === null ? null : state.base || readHead(root)));
  const tree = snapshotTree(root);
  return { baseTree, tree, numstat: treeNumstat(root, baseTree, tree) };
}

async function review(root, positionals, values) {
  const [action] = positionals;
  if (!["start", "incomplete", "record", "correct", "validate"].includes(action)) {
    throw new UsageError(`unknown review action: ${action ?? "(none)"}; expected start, incomplete, record, correct or validate`);
  }
  if (!values.change) throw new UsageError(`review ${action} needs --change <id>`);
  const sessionDir = process.env[SESSION_ENV];
  if (sessionDir && path.resolve(sessionDir) === runDir(root, path.basename(sessionDir)) &&
      selectRun(root, path.basename(sessionDir)).driver_review) {
    throw new AutoError("run-active", "independent review belongs to the driving session", "end this turn without dispatching a reviewer");
  }
  const result = ["incomplete", "record", "validate"].includes(action) ? readResult(values.result) : null;
  const executionId = values["execution-id"];
  // The configuration comes before the change (E1.137).
  const context = readProjectContext(root);
  const current = await openChange(root, values.change);
  requireWorkerReturn(current);
  if (isIntentAmbiguous(current)) throw new IddRecordError("ambiguous-intent-open", "no review runs while the intent is ambiguous");
  const recordedAt = new Date().toISOString();
  const trees = action === "start" || action === "correct" ? reviewTrees(root, values, current) : null;
  // A start reads the diff for the files that gained a security sink (E1.50).
  const startDiff = action === "start" ? readGitDiff(root, { base: diffBase(values, current) }) : {};
  // The SubagentStop hook's receipt of a reviewer result (REQ-hooks-027).
  const receiptFor = (digest) => readReceipt(root, digest);

  let outcome;
  const { state } = await mutateChange(
    root,
    values.change,
    existing((stored) => {
      const lineage = currentReview(stored);
      if (action === "start") {
        const { baseTree, tree, numstat } = trees;
        const candidate = buildCandidate({
          baseTree,
          candidateTree: tree,
          numstat,
          baseBlobs: treeBlobs(root, baseTree),
          candidateBlobs: treeBlobs(root, tree),
        });
        const reviewedChanged = reviewedPathsChanged(root, lineage, reviewedTree(stored), tree, numstat, context.patterns, startDiff);
        // A review waiting for its correction: the changes since the reviewed
        // candidate decide whether they still fit one bounded correction.
        const correctionChanges = lineage && lineage.status === "correction-required"
          ? treeNumstat(root, lineage.current_candidate.candidate_tree, tree)
          : undefined;
        outcome = startTrustReview(stored, { candidate, reviewedChanged, correctionChanges });
      } else if (action === "incomplete") {
        outcome = recordIncompleteReview(stored, { result, executionId, recordedAt });
      } else if (action === "record") {
        // Cites resolve in the frozen candidate, or in its base for a deleted path.
        const frozen = lineage ? [lineage.genesis.candidate.candidate_tree, lineage.genesis.candidate.base_tree] : [];
        outcome = recordTrustFindings(stored, { result, recordedAt, lineCount: treeLineCounter(root, frozen), receiptFor,
          executionId, tree: incompleteReview(stored) ? snapshotTree(root) : undefined });
      } else if (action === "correct") {
        if (!lineage) throw new IddRecordError("review-refused", "no trust review to correct: run ospec review start");
        const { tree } = trees;
        const changes = treeNumstat(root, lineage.current_candidate.candidate_tree, tree);
        const diffHash = candidateDiffHash(lineage.genesis.paths, treeBlobs(root, lineage.genesis.candidate.base_tree), treeBlobs(root, tree));
        outcome = correctTrustReview(stored, { changes, candidateTree: tree, diffHash, findingIds: values.finding || [], recordedAt });
      } else {
        // Cites resolve in the corrected tree, or in the reviewed one for a path the correction deletes.
        const advisory = advisoryCorrection(stored, lineage);
        const corrected = advisory && advisory.status === "validating" ? advisory.candidate_tree : lineage?.current_candidate.candidate_tree;
        const trees = lineage ? [corrected, lineage.genesis.candidate.candidate_tree] : [];
        outcome = validateTrustCorrection(stored, { result, recordedAt, lineCount: treeLineCounter(root, trees), receiptFor,
          executionId, tree: incompleteReview(stored) ? snapshotTree(root) : undefined });
      }
      return { state: outcome.state, changed: outcome.changed !== false };
    }),
  );
  const lineage = currentReview(state);
  const summary = { lineage_id: lineage.lineage_id, generation: lineage.generation, status: lineage.status };
  if (outcome.request) summary.request = profiled(state, outcome.request, outcome.request.reviewer, trees.numstat);
  if (outcome.validate) summary.validate = profiled(state, outcome.validate, outcome.validate.validator, trees.numstat);
  if (lineage.findings.length) summary.findings = lineage.findings.map(({ id, severity, summary: text, blocking }) => ({ id, severity, summary: text, blocking }));
  const correction = advisoryCorrection(state, lineage);
  if (correction) summary.correction = { kind: "advisory", status: correction.status, finding_ids: correction.finding_ids };
  return {
    change: state.change,
    action,
    review: summary,
    evidence: outcome.evidence ?? null,
    ...(outcome.warnings?.length ? { warnings: outcome.warnings } : {}),
    ...checkVerdict(state, { checks: context.checks, candidateCommand: context.candidateCommand, livingDoc: readLivingDoc(root, state) }),
    next: nextAfterWrite(root, state),
  };
}

// The floor of an agent's execution profile (E1.94): its tier in the
// models.yaml beside this CLI, "unknown" when that file cannot be read.
function agentFloor(agent) {
  return resolveModelTier(agent, path.resolve(__dirname, ".."));
}

// The active saved user profile's floor for one agent (E1.171), or null when
// `inferido` is active or the role is left inferred.
function activeAgentProfile(agent) {
  return activeRoleOverride(agent, readUserProfiles());
}

// A review or validation request with the profile its agent is launched with
// (E1.94, E1.170, E1.171, REQ-idd-036): computed from the current state, the
// candidate tree's diff and the active saved profile on every start and
// correct, outside the request digest.
function profiled(state, request, agent, numstat) {
  const diffSize = { paths: numstat.map((entry) => entry.path), lines: numstat.reduce((sum, entry) => sum + entry.added + entry.deleted, 0) };
  return { ...request, profile: executionProfile({ level: riskOf(state)?.level, floor: agentFloor(agent), ...changeSize(state, diffSize), userProfile: activeAgentProfile(agent) }) };
}

// The knowledge references of an open change (E3.2, REQ-idd-021): those of the
// components its declared plan and its current diff touch, each with the
// currency read from disk now. A diff that cannot be read narrows the paths to
// the plan and says so.
function offeredFacts(root, map, paths, warnings, state) {
  const components = touchedComponents(map, paths);
  let facts = [];
  try {
    if (components.length) facts = activeFacts(root, components);
  } catch (error) {
    if (error.code !== "facts-invalid") throw error;
    warnings.push(error.message);
  }
  for (const { category, cite } of invalidCites(state?.facts?.coverage, facts)) {
    warnings.push(`replace ${category}=fact:${cite.id} with ospec record intent: no active fact for this category and component`);
  }
  return facts;
}

function changeKnowledge(root, state, extraPaths = []) {
  if (!state || state.status !== "open" || isIntentAmbiguous(state)) return null;
  const { map, sources, warnings } = readKnowledgeSources(root);
  const fitness = changeFitness(root, state);
  const view = fitnessView(fitness);
  warnings.push(...fitness.warnings);
  if (!map && !factCites(state.facts?.coverage).length) return { references: [], warnings, ...(view ? { fitness: view } : {}) };
  let diffPaths = [];
  try {
    diffPaths = readGitDiff(root, { base: diffBase({}, state) }).paths;
  } catch (error) {
    if (!(error instanceof IddWorkspaceError)) throw error;
    warnings.push(`references use the declared plan only: ${error.message}`);
  }
  const paths = [...(state.plan?.paths || []), ...diffPaths];
  const resolved = resolveReferences({ map, paths, sources });
  const project_facts = offeredFacts(root, map, [...paths, ...extraPaths], warnings, state);
  return { references: resolved.references, project_facts, warnings: [...warnings, ...resolved.warnings], ...(view ? { fitness: view } : {}) };
}

// The memory query hint of a resolved intent (E1.47, REQ-idd-024): the ADRs
// and components of the paths the change already names (its plan, its diff
// and the cites of a feature), then the words of its request. A diff that
// cannot be read leaves the other paths, and a query without terms is left
// out. The CLI reads no memory (ADR 0006).
function intentMemoryQuery(root, state) {
  if (isIntentAmbiguous(state)) return null;
  const { map, sources } = readKnowledgeSources(root);
  let diffPaths = [];
  try {
    diffPaths = readGitDiff(root, { base: diffBase({}, state) }).paths;
  } catch (error) {
    if (!(error instanceof IddWorkspaceError)) throw error;
  }
  const cites = (state.facts?.coverage || []).filter((entry) => entry.cite?.kind === "path").map((entry) => entry.cite.path);
  const paths = [...(state.plan?.paths || []), ...diffPaths, ...cites];
  const adrs = map ? resolveReferences({ map, paths, sources }).references.filter((ref) => ref.kind === "adr").map((ref) => ref.id) : [];
  return memoryQuery({ intent: state.intent, adrs, components: touchedComponents(map, paths) });
}

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// The team profile of the active mode, or of the --mode given, and its
// defaults (REQ-idd-023): IDD reads idd/config.yaml, SDD reads
// openspec/config.yaml (ADR 0011).
function readTeam(root, mode = null) {
  if (mode !== null && !["idd", "sdd"].includes(mode)) throw new UsageError(`team --mode must be idd or sdd, got ${mode}`);
  const iddText = mode === "sdd" ? null : readIddConfig(root);
  return resolveTeam({
    idd: iddText == null ? null : checkDeliveryOrder(root, parseIddConfig(iddText)),
    openspecText: mode === "idd" ? null : readText(path.join(root, "openspec", "config.yaml")),
    mode,
  });
}

// The delivery block of ospec next, and of ospec close with an integration
// branch or a written order: the branching flattened, the changelog, the
// release, and the integration branch, the language and the order when
// declared.
function deliveryBlock(team) {
  const { value, ...branching } = team.branching;
  return {
    branching: value,
    ...branching,
    changelog: team.changelog,
    release: team.release,
    ...(team.integration ? { integration: team.integration } : {}),
    ...(team.language ? { language: team.language } : {}),
    ...(team.order ? { order: team.order } : {}),
  };
}

// The team and delivery blocks of ospec next: team only for an IDD profile,
// delivery for every IDD project. A configuration that does not parse leaves
// both out, since the next step never depends on them.
function nextTeamContext(root) {
  let team;
  try {
    team = readTeam(root);
  } catch (error) {
    if (error instanceof IddConfigError || error instanceof TeamProfileError) return {};
    throw error;
  }
  if (team.mode !== "idd") return {};
  const delivery = deliveryBlock(team);
  if (!team.profile) return { delivery };
  return {
    team: {
      ...team.profile,
      source: team.source,
      // A written delivery order replaces the strategy the profile proposes.
      ...(team.order ? {} : { delivery_strategy: team.defaults.delivery_strategy }),
      mentorship: team.defaults.mentorship,
    },
    delivery,
  };
}

// The `delegation` of idd/config.yaml, which decides whether ospec next hands
// the build to the worker, and the reading before a change to the explorer.
// A configuration that does not parse leaves it out,
// as it leaves out the team.
function nextDelegation(root) {
  try {
    return { delegation: parseIddConfig(readIddConfig(root) ?? "").delegation };
  } catch (error) {
    if (error instanceof IddConfigError) return {};
    throw error;
  }
}

// The bounds an agent is launched within, as the end of its line (E1.94, E1.171).
function describeProfile(profile) {
  if (!profile) return "";
  if (!profile.saved_profile) return `; profile ${profile.tier}, effort up to ${profile.effort_cap}`;
  const floors = [];
  if (profile.model) floors.push(`model ${profile.model}`);
  if (profile.effort_floor) floors.push(`effort from ${profile.effort_floor}`);
  return `; profile ${profile.saved_profile} (${floors.join(", ")}; floor ${profile.tier}, effort up to ${profile.effort_cap})`;
}

// Who works the step, when ospec next delegates it.
function describeDelegation(next) {
  if (next.worker) return [`worker unit ${next.worker.unit}: ${JSON.stringify(next.worker.paths)}; ${next.worker.command}`];
  return next.delegation ? [`delegate: ${next.delegation.agent}: ${next.delegation.how}${describeProfile(next.delegation.profile)}`] : [];
}

function owningRun(root, change) {
  const run = activeRun(root);
  const item = run?.items[run.current];
  return item && (item.change === change || (run.status === "running" && !item.change)) ? run : null;
}

// Share one diff between the worker profile and the pre-build suggestion.
// An unreadable diff leaves the profile on the plan and proves no clean tree.
function buildContext(root, state, bare) {
  const agent = bare.delegation?.agent;
  const candidate = splitCandidate(state, bare.next_step);
  const automatic = candidate && Boolean(process.env[SESSION_ENV]?.trim() || process.env.OSPEC_AUTO_RUN || owningRun(root, state.change));
  if (!agent && (!candidate || automatic)) return {};
  const context = agent ? { workerFloor: agentFloor(agent), workerProfile: activeAgentProfile(agent) } : {};
  try {
    const diff = readGitDiff(root, { base: diffBase({}, state) });
    const lines = diff.paths.reduce((sum, file) => sum + (diff.addedLines[file]?.length || 0) + (diff.removedLines[file]?.length || 0), 0);
    context.diffSize = { paths: diff.paths, lines };
  } catch (error) {
    if (!(error instanceof IddWorkspaceError)) throw error;
  }
  return { ...context, automatic };
}

// A refactor checks the unchanged base first. Its passing evidence stays
// recorded, but the next instruction must still lead through the edit.
function refactorCheck(root, state, step) {
  if (state.intent?.kind !== "refactor") return;
  const closing = step.action === "close" || step.obligation === "living-doc";
  if (!closing && step.command !== `ospec check --change ${state.change} --close` && step.obligation !== "checks-pass") return;
  try {
    const edited = readGitDiff(root, { base: diffBase({}, state) }).paths.length > 0;
    if (!edited) return closing ? "edit" : "before";
    if (closing && staleEvidence(state, {
      tree: () => readTreeFingerprint(root),
      checkTree: () => readCheckTreeFingerprint(root),
    }).includes("checks-pass")) return "recheck";
  } catch (error) {
    if (!(error instanceof IddWorkspaceError)) throw error;
    return closing ? "recheck" : "before";
  }
}

// The next step of one change with everything `ospec next` adds to it: the
// knowledge of the touched components, the team and delivery, the foundation
// suggestion and, only where check evidence is next, the check configuration.
// Every command that writes a change returns it (E4.15), so `ospec next` is
// needed only to resume.
function changeNext(root, state, paths) {
  const delegation = nextDelegation(root);
  const initial = nextForChange(state, delegation);
  const phase = refactorCheck(root, state, initial.next_step);
  const bare = phase ? nextForChange(state, { ...delegation, refactorPhase: phase }) : initial;
  // The project's files feed the foundation suggestion, read only on the
  // steps that offer it (E4.10).
  const projectFiles = FOUNDATION_STEPS.includes(bare.next_step.action) ? readProjectFiles(root) : undefined;
  const context = { knowledge: changeKnowledge(root, state, paths), projectFiles, ...nextTeamContext(root), ...delegation, ...buildContext(root, state, bare), refactorPhase: phase, ...answerRetract(root, state, bare.next_step) };
  // Intent gates and change selection do not depend on configuration.
  if (bare.next_step.action !== "satisfy-obligation" || !CHECKS_REQUIRED.includes(bare.next_step.obligation)) return nextForChange(state, context);
  return nextForChange(state, { ...context, ...readProjectContext(root) });
}

// The execution mode choice of ospec next without an open change (E1.109,
// REQ-idd-032): the queue of the roadmap, and why the roadmap offers none.
function withExecutionMode(root, result) {
  const { executionMode: mode, warnings } = executionMode(root);
  return {
    ...result,
    ...(mode ? { execution_mode: mode } : {}),
    ...(warnings.length ? { warnings: [...(result.warnings || []), ...warnings] } : {}),
  };
}

// The retraction the user's answer may make in place of the obligation next
// (REQ-idd-011): the one record retract would take, read from the diff as it
// reads it. A diff git cannot read offers none; record retract says why.
function answerRetract(root, state, step) {
  const signal = step.action === "satisfy-obligation" ? answerSignalOf(state, step.obligation) : null;
  if (!signal) return {};
  try {
    const { answerable, hits } = diffConfirmation(root, state, signal);
    return answerable ? { retract: { signal, hits } } : {};
  } catch (error) {
    if (!(error instanceof IddWorkspaceError)) throw error;
    return {};
  }
}

// The next of a command that writes (E4.15) leaves out the intent, which the
// agent has just recorded or already holds (E4.16); ospec next keeps it.
// The step after a write, without the intent and the risk: record and signals
// return the risk on their own (E1.79).
function nextAfterWrite(root, state) {
  const { intent, risk, ...next } = changeNext(root, state);
  return next;
}

// `ospec router` (claude-router). The router comes from the plugin this CLI
// belongs to; OSPEC_PLUGIN_ROOT names another, as it does for the hooks.
const ROUTER_SUBCOMMANDS = ["install", "off", "remove", "status"];

const AUTO_SUBCOMMANDS = Object.freeze(["start", "status", "resume", "stop", "alert", "plan"]);

// A number of a flag of ospec auto, or undefined when the flag is absent.
function autoNumber(values, flag, integer) {
  const text = values[flag];
  if (text === undefined) return undefined;
  const value = Number(text);
  if (!/^\d+(\.\d+)?$/.test(text) || (integer && !Number.isSafeInteger(value))) {
    throw new UsageError(`--${flag} takes ${integer ? "a whole number" : "an amount"}, got ${JSON.stringify(text)}`);
  }
  return value;
}

// A time limit of a turn of ospec auto start, in minutes, or undefined when
// the flag is absent.
function turnMinutes(values, flag) {
  const text = values[flag];
  if (text === undefined) return undefined;
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < 1) {
    throw new UsageError(`--${flag} takes a whole number of minutes from 1, got ${JSON.stringify(text)}`);
  }
  return value;
}

// The automatic run (E1.108, REQ-idd-031). start and resume print a line per
// step as they go, unless --json, and exit 0 only when the run is done.
async function auto(root, [sub], values, startEvidence) {
  if (!AUTO_SUBCOMMANDS.includes(sub)) throw new UsageError(`auto takes one of ${AUTO_SUBCOMMANDS.join(", ")}`);
  if (sub === "plan") {
    const plan = deliveryPlan(values.item, readTeam(root));
    if (plan.error) throw new UsageError(`auto plan: ${plan.error}`);
    return { auto: sub, ...plan, exit_code: 0 };
  }
  if (sub === "status") {
    const pending = reservation(root, values.run);
    if (pending) return { auto: sub, reservation: pending, exit_code: 0 };
    const run = selectRun(root, values.run);
    if (run.timings) run.timings = timingsAt(run);
    return { auto: sub, run, exit_code: 0 };
  }
  if (sub === "stop") return { auto: sub, ...(await stopRun({ root, id: values.run })), exit_code: 0 };
  // The session's alert finds its run by the directory the conductor gave its turn.
  if (sub === "alert") {
    if (typeof values.reason !== "string" || values.reason.trim() === "") throw new UsageError('auto alert needs --reason "<problem>": what the session cannot solve');
    const alert = await recordAlert(process.env[SESSION_ENV], values.reason.trim());
    return { auto: sub, run: alert.id, reason: alert.reason, exit_code: 0 };
  }
  requireWorkTree(root);
  const limits = { maxTurns: autoNumber(values, "max-turns", true), maxCostUsd: autoNumber(values, "max-cost-usd", false), maxTokens: autoNumber(values, "max-tokens", true), maxAiCredits: autoNumber(values, "max-ai-credits", false) };
  const onEvent = values.json ? () => {} : (line) => process.stdout.write(`${line}\n`);
  let run;
  if (sub === "start") {
    if (!values.item) throw new UsageError("auto start needs --item <request>, once per request");
    if (values.effort === "") throw new UsageError('--effort takes a level of the host\'s CLI, got ""');
    const turnIdleMinutes = turnMinutes(values, "turn-idle-minutes");
    const turnMaxMinutes = turnMinutes(values, "turn-max-minutes");
    if (turnIdleMinutes !== undefined && turnMaxMinutes !== undefined && turnIdleMinutes >= turnMaxMinutes) {
      throw new UsageError(`--turn-idle-minutes must be less than --turn-max-minutes, got ${turnIdleMinutes} and ${turnMaxMinutes}`);
    }
    const host = values.host ?? "claude";
    const options = { model: values.model ?? null, effort: values.effort ?? null, turnIdleMinutes, turnMaxMinutes };
    run = await startRun({ root, items: values.item, host, driverReview: values["driver-review"], ...options, ...limits, deps: { host: createHost(host, options), onEvent, startEvidence } });
  } else {
    const pending = reservation(root, values.run);
    if (pending?.status === "interrupted") throw new AutoError("no-run", "start was interrupted before admission", "repeat ospec auto start");
    if (pending) throw new AutoError("run-active", `reservation ${pending.id} is ${pending.status}`, "check ospec auto status");
    const stored = selectRun(root, values.run);
    await refusePausedAutoResume(root, stored);
    const options = { model: stored.model, effort: stored.effort, turnIdleMinutes: stored.turn_idle_minutes, turnMaxMinutes: stored.turn_max_minutes };
    run = await resumeRun({ root, id: stored.id, answer: values.answer, allow: values.allow === true, ...limits, deps: { host: createHost(stored.host, options), onEvent } });
  }
  return { auto: sub, run, exit_code: run.status === "done" ? 0 : 1 };
}

// A paused change hides open gates from `ospec next` until explicit interactive
// resume, so `ospec auto resume` refuses to drive a run while its change is paused.
async function refusePausedAutoResume(root, stored) {
  if (stored.status === "done") return;
  const item = stored.items[stored.current];
  if (!item) return;
  const paused = (await listChanges(root)).find((state) => state.status === "open" && state.pause_reason
    && (item.change ? state.change === item.change : item.status === "running"));
  if (paused) {
    throw new AutoError(
      "change-paused",
      `change ${paused.change} of automatic run ${stored.id} is paused`,
      `resume it with ospec resume --change ${paused.change} before ospec auto resume`,
    );
  }
}

function describeAutoRun(run) {
  const closed = run.items.filter((item) => item.status === "closed").length;
  const at = run.status === "done" ? "" : ` at item ${Math.min(run.current + 1, run.items.length)}/${run.items.length}`;
  const reason = run.reason && !["gate", "permission", "alert", "driver-review"].includes(run.reason) ? ` (${run.reason}${run.detail ? `: ${run.detail}` : ""})` : "";
  const lines = [`run ${run.id}: ${run.status}${reason}${at}, ${closed}/${run.items.length} closed, ${spent(run)} on ${run.host}`];
  if (run.timings) {
    const { initial_check_ms, turns_ms, wait_ms } = run.timings;
    lines.push(`timings (ms): initial check ${initial_check_ms ?? "unknown"}, turns ${turns_ms ?? "unknown"}, wait ${wait_ms ?? "unknown"}`);
  }
  if (run.reply) lines.push(`last reply: ${run.reply}`);
  if (run.status === "blocked" && run.block) {
    lines.push(`blocked at ${run.block.gate}${run.block.cause ? ` (${run.block.cause})` : ""}`, ...blockQuestions(run.block));
    if (run.block.file) lines.push(`each call in full: ${run.block.file}`);
    lines.push(...blockHints(run.block));
  }
  run.items.forEach((item, index) => {
    const what = item.change ? `${item.change} (${item.turns} turns, ${spent(run, item)})` : item.text.replace(/\s+/g, " ").slice(0, 80);
    const extra = [
      item.commit ? `commit ${item.commit.slice(0, 7)}` : null,
      item.status === "running" && item.session_id ? `session ${item.session_id}` : null,
      item.delegated ? `open-facts delegated ${item.delegated}` : null,
    ].filter(Boolean);
    lines.push(`item ${index + 1}/${run.items.length} ${item.status}: ${what}${extra.length ? `, ${extra.join(", ")}` : ""}`);
  });
  return lines.join("\n");
}

function describeAuto(result) {
  if (result.auto === "plan") return [
    `review budget: ${result.budget_lines ?? "unknown"} lines`,
    ...result.batches.map(({ ids, lines, reason }, i) => `batch ${i + 1}: ${ids.join(", ")} (${lines ?? "unknown"} lines, ${reason})`),
    result.guidance,
  ].join("\n");
  if (result.reservation) {
    const { id, pid, status, created_at } = result.reservation;
    return `reservation ${id}: ${status} (pid ${pid}, started ${created_at}), no run admitted`;
  }
  if (result.auto === "stop") {
    return result.stopping ? `run ${result.run.id}: stop requested; its conductor ends the turn in progress and stops` : `run ${result.run.id}: stopped`;
  }
  if (result.auto === "status") return describeAutoRun(result.run);
  if (result.auto === "alert") return `run ${result.run}: alert recorded; end your turn: the run stops on this item and shows it to the user`;
  return describeAutoRun(result.run).split("\n")[0];
}

function routerCommand(root, [sub], values) {
  if (!ROUTER_SUBCOMMANDS.includes(sub)) throw new UsageError(`router takes one of ${ROUTER_SUBCOMMANDS.join(", ")}`);
  if (values.target !== undefined) {
    if (values.target !== "opencode" || values.force || (values.scope ?? "user") !== "user") throw new UsageError("router --target opencode is global only, without --force");
    try { return require("./lib/opencode-router.js").router(sub); }
    catch (error) { throw new claudeRouter.RouterError("opencode-router", error.message); }
  }
  const scope = values.scope ?? "user";
  if (!["user", "project"].includes(scope)) throw new UsageError(`--scope takes user or project, not ${JSON.stringify(scope)}`);
  const options = {
    pluginRoot: process.env.OSPEC_PLUGIN_ROOT || path.resolve(__dirname, ".."),
    configDir: claudeRouter.claudeConfigDir(),
    root: path.resolve(root),
    scope,
    force: values.force === true,
  };
  if (sub === "status") return { router: sub, ...claudeRouter.status(options) };
  if (sub === "install") return { router: sub, ...claudeRouter.install(options) };
  if (sub === "off") return { router: sub, ...claudeRouter.off(options) };
  return { router: sub, ...claudeRouter.remove(options) };
}

function describeRouterFile(scope) {
  const parts = [`${scope.scope}: ${scope.path} (${scope.file})`];
  if (scope.legacy) parts.push(`old block in ${scope.legacy.path} (${scope.legacy.state})`);
  if (scope.declined) parts.push("off: no notice at session start");
  if (scope.settings) {
    const settings = scope.settings;
    parts.push(settings.invalid
      ? `${settings.path} is not valid JSON`
      : `${settings.path}: marketplace ${settings.marketplace ? "declared" : "not declared"}, plugin ${settings.enabled ? "enabled" : "not enabled"}`);
  }
  return parts.join("; ");
}

function describeRouter(result) {
  if (result.target === "opencode") return `OpenCode: ${result.path} (${result.file}${result.declined ? ", off" : ""})${result.warning ? " · " + result.warning : ""}`;
  if (result.router === "status") {
    const lines = [result.source ? `router: ${result.source.path} (${result.source.version ?? "unknown version"})` : "router: none here (this ospec is not an installed Claude Code plugin)"];
    lines.push(describeRouterFile(result.user));
    if (result.project) lines.push(describeRouterFile(result.project));
    return lines.join("\n");
  }
  if (result.router === "install") {
    const lines = [result.changed ? `router ${result.version ?? ""} written to ${result.path}`.replace("  ", " ") : `router already current in ${result.path}`];
    if (result.migrated) lines.push(`moved the old block out of ${result.migrated}`);
    if (result.scope === "project") {
      const source = result.marketplace ? [result.marketplace.repo || result.marketplace.url || result.marketplace.path, result.marketplace.ref].filter(Boolean).join("#") : "kept as declared";
      lines.push(`${result.settings}: ${result.settings_changed ? "updated" : "unchanged"} (marketplace ospec-tools: ${source}; plugin enabled); each teammate still installs the plugin`);
    }
    lines.push("Claude Code loads it at the next session start or after /clear.");
    return lines.join("\n");
  }
  const removed = result.removed.length ? `removed ${result.removed.join(" and ")}` : "nothing to remove";
  if (result.router === "off") return `router off: ${removed}; no notice at session start until ospec router install`;
  return result.scope === "project"
    ? `router: ${removed}; ${result.settings_kept} keeps the marketplace and the plugin: edit it to drop them`
    : `router: ${removed}; the notice comes back at the next session start while the plugin stays installed`;
}

function withRecovery(root, values, next, state) {
  if (values.reconcile === undefined) {
    if (values.result !== undefined) throw new UsageError("next needs --reconcile with --result");
    return next;
  }
  let observation;
  try {
    observation = JSON.parse(values.reconcile);
  } catch {
    throw new UsageError("--reconcile needs a JSON object");
  }
  if (!observation || typeof observation !== "object" || Array.isArray(observation)) {
    throw new UsageError("--reconcile needs a JSON object");
  }
  observation.output = values.result === undefined ? undefined : resultText(values.result);
  return reconcileNext(next, state, observation, {
    paths: () => readGitDiff(root, { base: diffBase({}, state) }).paths,
    tree: () => snapshotTree(root),
    receiptFor: digest => readReceipt(root, digest),
    lineCounter: trees => treeLineCounter(root, trees),
  });
}

async function run(command, positionals, values, startEvidence) {
  const root = values.root || process.cwd();
  if (command === "status") {
    const states = await listChanges(root);
    let key;
    const dialog = "1" === process.env.OSPEC_GATE_DIALOG ? (state) => {
      if (key === undefined) key = dialogKey();
      return { binding: dialogBinding(root, state), key };
    } : undefined;
    return statusOf(values.change ? states.filter((s) => s.change === values.change) : states, { dialog });
  }
  if (command === "next") {
    requireWorkTree(root);
    const states = await listChanges(root);
    let next;
    try {
      next = nextForProject(states, { change: values.change });
    } catch (error) {
      if (/^unknown change/.test(error.message)) throw new IddRecordError("unknown-change", error.message);
      throw error;
    }
    if (next.change) {
      const state = states.find((entry) => entry.change === next.change);
      const result = changeNext(root, state, values.path);
      if (result.pending_decision && "1" === process.env.OSPEC_GATE_DIALOG) {
        result.dialog = { binding: dialogBinding(root, state), key: dialogKey() };
      }
      return withRecovery(root, values, result, state);
    }
    const project = nextForProject(states, {
      projectFiles: FOUNDATION_STEPS.includes(next.next_step.action) ? readProjectFiles(root) : undefined,
      ...nextDelegation(root),
      explorerFloor: agentFloor("idd-explorer"),
      explorerProfile: activeAgentProfile("idd-explorer"),
    });
    if (project.next_step.action === "open-change" && values.path?.length) {
      const warnings = [];
      const map = readComponentMap(root, warnings);
      project.project_facts = offeredFacts(root, map, values.path, warnings);
      project.warnings = warnings;
    }
    return withRecovery(root, values, project.next_step.action === "open-change" ? withExecutionMode(root, project) : project);
  }
  if (command === "facts") {
    const [operation, id] = positionals;
    if (operation !== "retire" || !id || !values.reason?.trim()) throw new UsageError("facts retire needs <id> --reason <text>");
    requireWorkTree(root);
    readProjectConfig(root);
    return { retired: id, changed: await retireFact(root, id, values.reason) };
  }
  if (command === "pause" || command === "resume") {
    if (!values.change) throw new UsageError(`${command} needs --change <id>`);
    readProjectConfig(root);
    if (String(process.env[SESSION_ENV] || "").trim()) {
      throw new AutoError("run-active", `${SESSION_ENV} is set: interactive ${command} is refused inside an automatic run`, "use ospec auto stop or ospec auto status");
    }
    const run = owningRun(root, values.change);
    if (run) {
      const detail = run.items[run.current].change === values.change
        ? `automatic run ${run.id} owns ${values.change}`
        : `automatic run ${run.id} is running`;
      throw new AutoError("run-active", detail, "check ospec auto status");
    }
    const { state, changed } = await mutateChange(root, values.change, existing((current) =>
      recordPause(current, { reason: values.reason, resume: command === "resume" })));
    return { change: state.change, changed, next: nextAfterWrite(root, state) };
  }
  if (command === "signals") return signals(root, values);
  // The sandbox may not see the conductor PID. Read the session's run directly.
  if (command === "close" || (command === "check" && values.close)) {
    const dir = process.env[SESSION_ENV];
    if (dir && path.resolve(dir) === runDir(root, path.basename(dir)) &&
        selectRun(root, path.basename(dir)).host === "codex") {
      throw new AutoError("run-active", "the Codex conductor owns close", "run check without --close and end your turn when ready");
    }
  }
  if (command === "check") return values.close ? checkAndClose(root, values) : check(root, values);
  if (command === "run") return runObligation(root, values);
  if (command === "review") return review(root, positionals, values);
  if (command === "close") return close(root, values);
  if (command === "abandon") return abandon(root, values);
  if (command === "doctor") return runDoctor({ root, target: values.target ?? null, repair: values.repair === true });
  if (command === "registry") return runRegistry({ root });
  if (command === "router") return routerCommand(root, positionals, values);
  if (command === "auto") return auto(root, positionals, values, startEvidence);
  if (command === "foundation") return foundation(root, positionals, values);
  if (command === "team") return readTeam(root, values.mode ?? null);
  if (command === "snapshot") return snapshot(root, values);
  if (command === "content") return content(root, values);
  if (command === "record") {
    const [type] = positionals;
    // A change opens only inside a project (E4.8); the other records act on
    // a change that already exists.
    if (type === "intent") requireWorkTree(root);
    const reducer = reducerFor(type, values, root);
    if (!values.change) throw new UsageError(`record ${type} needs --change <id>`);
    // The configuration comes before the change (E1.137): an invalid one
    // refuses the record with nothing written, a replay included.
    readProjectConfig(root);
    const contractPatterns = type === "intent" ? readProjectContext(root).contractPatterns : null;
    const recorded = await mutateChange(root, values.change, reducer);
    const { state, changed } = recorded;
    // The answer to the abandon gate archives the change (REQ-idd-028).
    if (type === "gate" && state.status === "abandoned") {
      return { record: type, changed, ...(await archiveAbandoned(root, state)) };
    }
    const query = type === "intent" ? intentMemoryQuery(root, state) : null;
    // The signals the plan of record intent derived, as signals reports them.
    const plan = recorded.derivation ? { plan: derivationView(recorded) } : {};
    // The maps the plan of record intent read and its contract documents, as
    // signals warns of them (E1.91), then the answers the turn fence recorded
    // user-unverified (E1.49).
    const contract = contractPatterns ? refactorContractWarning(state, contractPatterns) : null;
    const warnings = [...(recorded.planWarnings || []), ...(contract ? [contract] : [])];
    // The questions it asked without options (E1.158).
    if (type === "intent") warnings.push(...unoptionedWarnings(state, "open-facts"));
    if (type === "gate" && values.open) warnings.push(...unoptionedWarnings(state, values.gate));
    warnings.push(...(recorded.unverified || []).map(({ gate, retract, reason, remedy }) =>
      `${gate ? `gate ${gate}` : `retract ${retract}`} recorded user-unverified: ${reason}; this answer stays user-unverified and close lists it; ${remedy}`));
    return { record: type, change: state.change, changed, risk: riskOf(state), ...(query ? { memory_query: query } : {}), ...plan, ...(warnings.length ? { warnings } : {}), next: nextAfterWrite(root, state) };
  }
  throw new UsageError(`unknown command: ${command ?? "(none)"}`);
}

function describePause({ reason, resume }) {
  return `paused (${visible(JSON.stringify(reason))}). Only on explicit request: ${resume}`;
}

function describeExecution(diagnostic) {
  if (!diagnostic?.pending) return [];
  const { operation, stage, started, cause, preserved, resume } = diagnostic;
  return [`execution: ${operation} (${stage}), started ${started}, cause ${cause}. Kept ${preserved.join(", ")}. To continue, ${resume}.`];
}

function describeSuggestions(next, beforeDelegation = false) {
  const lines = [];
  for (const suggestion of next.suggestions || []) {
    if ((suggestion.id === "plan-split") !== beforeDelegation) continue;
    lines.push(`suggestion ${suggestion.id}: ${suggestion.reason}; ${suggestion.how}`);
    for (const { unit, paths } of suggestion.changes || []) {
      lines.push(`  unit ${unit}: ${paths.map(file => visible(JSON.stringify(file))).join(", ")}`);
    }
  }
  return lines;
}

function describeNext(result) {
  const step = result.next_step;
  const lines = [];
  if (result.change) lines.push(`change: ${result.change} (${result.status})`);
  if (result.recovery) lines.push(`recovery: ${result.recovery.action}`);
  lines.push(...describeExecution(result.execution_diagnostic));
  for (const paused of result.paused || []) lines.push(`${paused.change}  ${describePause(paused)}`);
  switch (step.action) {
    case "paused":
      if (result.change) lines.push(describePause(step));
      break;
    case "configure-checks":
      lines.push(`next: ${step.how}`);
      break;
    case "declare-plan":
      lines.push(`next: declare the plan: ${step.how}`);
      break;
    case "ask-open-facts":
      lines.push(`next: ask open facts: ${step.how}`);
      break;
    case "satisfy-obligation":
      lines.push(`next: satisfy ${step.obligation} with ${step.evidence} evidence`);
      if (step.how) lines.push(step.how);
      break;
    case "resolve-gate":
      lines.push(`next: resolve gate ${step.gate}`);
      if (step.how) lines.push(step.how);
      break;
    case "choose-change":
      lines.push(`next: choose a change with --change (${step.changes.join(", ")})`);
      break;
    case "open-change":
      lines.push("next: open a change with ospec record intent");
      break;
    default:
      lines.push(`next: ${step.action}`);
  }
  // The literal command of the step (E1.45).
  for (const command of step.commands || (step.command ? [step.command] : [])) lines.push(`run: ${command}`);
  for (const hit of step.retract?.hits || []) lines.push(`answer covers: ${hit}`);
  if (step.feature) {
    lines.push(`feature: ${step.feature.command}`, `  ${step.feature.how}`);
    if (step.feature.omitted) lines.push(`  left out: ${step.feature.omitted.join(", ")} (${step.feature.reason})`);
  }
  lines.push(...describeSuggestions(result, true), ...describeDelegation(result));
  if (result.pending_obligations?.length) {
    lines.push(`pending: ${result.pending_obligations.map((o) => o.id).join(", ")}`);
  }
  lines.push(...describeDecision(result.pending_decision));
  if (result.knowledge_refs?.length) lines.push(`refs: ${result.knowledge_refs.join(", ")}`);
  for (const ref of result.references || []) {
    lines.push(`ref ${ref.kind} ${ref.id} ${ref.status} (${ref.components.join(", ")})${ref.path ? `: ${ref.path}` : ""}`);
  }
  for (const fact of result.project_facts || []) {
    lines.push(`--cite ${fact.category}=fact:${fact.id} (${fact.change}, ${fact.source}, ${fact.components.join(", ")}): ${visible(JSON.stringify(fact.question))} → ${visible(JSON.stringify(fact.answer))}`);
  }
  lines.push(...describeFitness(result.fitness));
  for (const warning of result.warnings || []) lines.push(`warning: ${warning}`);
  lines.push(...describeSuggestions(result));
  if (result.team) {
    const strategy = result.team.delivery_strategy ? `; delivery ${result.team.delivery_strategy}` : "";
    lines.push(`team: ${result.team.size}${strategy}; mentorship ${result.team.mentorship}`);
  }
  if (result.delivery) lines.push(...describeDelivery({ ...result.delivery, value: result.delivery.branching }, result.delivery));
  else if (result.language) lines.push(`language: ${result.language}`);
  lines.push(...describeExecutionMode(result.execution_mode));
  return lines.join("\n");
}

// The queue of the roadmap and the two ways to work it (REQ-idd-032).
function describeExecutionMode(mode) {
  if (!mode) return [];
  const first = mode.pending > mode.queue.length ? `, the first ${mode.queue.length} in the run` : "";
  return [
    `queue: ${mode.pending} pending items in ${mode.roadmap}${first}: ${mode.queue.map((entry) => `${entry.id} ${entry.title}`).join(", ")}`,
    "mode: ask the user: interactive (default) or automatic",
    `  ${mode.how}`,
    `automatic: ${mode.command}`,
  ];
}

// The step a command that writes returns, in one line with its literal
// command, and what that step needs: the gate's questions, the warnings and
// the suggestions (E4.16). ospec next prints the rest: the pending list, the
// references, the fitness functions, the team and the delivery.
function describeStep(next) {
  const step = next.next_step;
  if (step.action === "paused") return [describePause(step)];
  const command = step.command ? `: ${step.command}` : "";
  const lines = [];
  if (step.action === "satisfy-obligation") {
    lines.push(`next (${step.obligation})${command}`);
    // A run records its own evidence; the other obligations need work first.
    if (step.how && !Object.hasOwn(RUN_OBLIGATIONS, step.obligation)) lines.push(`  ${step.how}`);
    else if (step.retract) lines.push(`  ${retractOffer(step.retract)}`);
    for (const hit of step.retract?.hits || []) lines.push(`  answer covers: ${hit}`);
  } else if (step.action === "resolve-gate") {
    lines.push(`next (gate ${step.gate})${command}`);
    if (step.how) lines.push(`  ${step.how}`);
  }
  else if (step.action === "declare-plan" || step.action === "configure-checks") lines.push(`next (${step.action}): ${step.how}`);
  else if (step.action === "ask-open-facts") lines.push(`next (${step.action})${command}`, `  ${step.how}`);
  else if (step.action === "none") lines.push(`next: none, ${next.change} is ${next.status}`);
  else lines.push(`next (${step.action})${command}`);
  lines.push(...describeSuggestions(next, true), ...describeDelegation(next));
  lines.push(...describeDecision(next.pending_decision));
  for (const warning of next.warnings || []) lines.push(`warning: ${warning}`);
  lines.push(...describeSuggestions(next));
  if (next.language) lines.push(`language: ${next.language}`);
  return lines;
}

// The decision a gate waits for (REQ-idd-011): its question, and each of its
// questions with its options, the recommended one first (E1.158).
function describeDecision(decision) {
  if (!decision) return [];
  const { gate, question, reason, questions = [], options = [] } = decision;
  const offered = new Map(options.map((entry) => [entry.question, entry.options]));
  const lines = [`decision: ${gate}: ${question}${reason ? ` (${reason})` : ""}`];
  for (const entry of questions) {
    lines.push(`  - ${entry}`);
    (offered.get(entry) || []).forEach(({ label, why }, at) => lines.push(`      ${at === 0 ? "(recommended) " : ""}${label}: ${why.split("  •  ").join("\n        ")}`));
  }
  return lines;
}

// A delivery option, why it fits and the rules that follow from it.
function describeOption(label, { value, source, reasons, how }) {
  return [`${label}: ${value} (${source}): ${reasons.join("; ")}`, `${label} rules: ${how}`];
}

function describeDelivery(branching, { changelog, release, integration, language, order }) {
  const lines = order ? describeOption("order", order) : [];
  lines.push(...describeOption("branching", branching));
  if (changelog) lines.push(...describeOption("changelog", changelog));
  if (release) lines.push(...describeOption("release", release));
  if (integration) lines.push(...describeOption("integration", integration));
  if (language) lines.push(...describeOption("language", language));
  return lines;
}

const FITNESS_LABELS = Object.freeze({ adr: "ADR", scenario: "quality scenario" });

// The fitness functions of the change (REQ-idd-022): each check, with its exit
// code once ospec check ran it, and each manual item with its evidence.
function describeFitness(fitness) {
  if (!fitness) return [];
  const lines = [];
  for (const check of fitness.checks) {
    const label = `fitness ${FITNESS_LABELS[check.kind]} ${check.id} \`${check.command}\``;
    if (check.exit_code === undefined) lines.push(`${label}: runs in ospec check`);
    else lines.push(...describeRun(label, check));
  }
  for (const item of fitness.manual) {
    const evidence = item.evidence ? `evidence: ${item.evidence}` : `no evidence recorded (ospec record fitness --${item.kind === "adr" ? "adr" : "quality"} ${item.id} --evidence <text>)`;
    lines.push(`manual fitness ${FITNESS_LABELS[item.kind]} ${item.id}: ${item.fitness} (${evidence})`);
  }
  return lines;
}

// What a declaration recorded, as part of a status line (E4.16): the signals
// and gates it added, the ceremony floor and the risk level of the change
// (E1.79); `changed` says whether the call recorded anything else, such as
// the plan.
function describeDerivation(result, changed, risk) {
  const added = [...result.added.signals, ...result.added.gates.map((g) => `gate:${g}`)];
  let recorded = "the plan and every derived signal were already recorded";
  if (added.length) recorded = `recorded ${added.join(", ")}`;
  else if (changed) recorded = "recorded the plan; every derived signal was already recorded";
  return `${recorded}${result.floor ? `; floor ${result.floor}` : ""}${risk ? `; risk ${risk.level}` : ""}`;
}

function describeSignals(result) {
  const lines = [`plan of ${result.change}: ${describeDerivation(result, result.changed, result.risk)}`];
  for (const warning of result.warnings || []) lines.push(`warning: ${warning}`);
  lines.push(...describeStep(result.next));
  return lines.join("\n");
}

// The verdict of a check; a decision it needs is the next step's.
function describeVerdict(result) {
  const lines = [];
  if (result.verdict === "ready") lines.push(`ready: ${result.change} can close`);
  for (const entry of result.missing) lines.push(`missing ${entry.obligation}: ${entry.reason}`);
  return lines;
}

function describeRun(label, run) {
  const lines = [`${label}: exit ${run.exit_code}`];
  if (run.exit_code !== 0) lines.push(...describeOutput(run));
  return lines;
}

// The last lines of a failing run and the file that keeps the rest (#511).
function describeOutput(run) {
  const lines = run.output_tail.map((line) => `  ${line}`);
  if (run.output_file) lines.push(`  full output: ${run.output_file}`);
  return lines;
}

// The verdict, one line with the exit code of every run and the output of
// the failing ones, and the manual fitness items still without evidence
// (E4.16).
function describeCheck(result) {
  const lines = describeVerdict(result);
  const runs = [
    ...result.checks.map((run) => ({ ...run, label: `check ${run.name}` })),
    ...(result.fitness?.checks || []).map((run) => ({ ...run, label: `fitness ${FITNESS_LABELS[run.kind]} ${run.id}` })),
  ];
  if (runs.length) lines.push(`ran: ${runs.map((run) => `${run.label} exit ${run.exit_code}`).join(", ")}`);
  for (const { name, reason } of result.skipped || []) lines.push(`check ${name} did not run: ${reason}`);
  for (const run of runs.filter((entry) => entry.exit_code !== 0)) lines.push(`${run.label} \`${run.command}\`:`, ...describeOutput(run));
  lines.push(...describeFitness({ checks: [], manual: (result.fitness?.manual || []).filter((item) => !item.evidence) }));
  lines.push(...describeCounterproof(result.counterproof));
  lines.push(...describeAdded(result.added));
  for (const warning of result.warnings || []) lines.push(`warning: ${warning}`);
  // check --close reports the close in place of the next step (E4.15).
  lines.push(...(result.close ? [describeClose(result.close)] : describeStep(result.next)));
  return lines.join("\n");
}

// One line per counterproof run (E1.48), with the file that keeps the output
// of a failing one (E1.90); a skipped one is a warning.
function describeCounterproof(counterproof) {
  if (!counterproof?.runs) return [];
  return counterproof.runs.flatMap((run) => [
    `counterproof ${run.id}: exit ${run.exit_code} on base ${counterproof.base.slice(0, 12)}${run.control ? " without the tests of the diff" : ""}${run.reused ? " (recorded before)" : ""}`,
    ...(run.output_file ? [`  full output: ${run.output_file}`] : []),
  ]);
}

function describeAdded(added) {
  const ids = [...added.signals, ...added.gates.map((g) => `gate:${g}`)];
  return ids.length ? [`recorded from the diff: ${ids.join(", ")}`] : [];
}

function describeRunResult(result) {
  const evidence = result.evidence ? `recorded evidence ${result.evidence}` : `no evidence recorded by this run${result.reason ? `: ${result.reason}` : ""}`;
  const lines = [`${result.run.id}: exit ${result.run.exit_code}; ${evidence}`];
  if (result.run.exit_code !== 0) lines.push(...describeOutput(result.run));
  lines.push(...describeCounterproof(result.counterproof));
  if (result.check) {
    const { name, run, evidence: checked, added } = result.check;
    lines.push(`counted as check ${name} (${run}): ${checked ? `recorded evidence ${checked}` : "no check evidence"}`, ...describeAdded(added));
  }
  for (const warning of result.warnings || []) lines.push(`warning: ${warning}`);
  lines.push(...describeStep(result.next));
  return lines.join("\n");
}

function describeReview(result) {
  const { review } = result;
  const lines = [`review ${review.generation} (${review.status}) of ${result.change}`];
  if (review.request) {
    lines.push(`dispatch ${review.request.reviewer} (lens ${review.request.lens}) on: ${review.request.paths.join(", ")}${describeProfile(review.request.profile)}`);
    lines.push(`hand it request_digest ${review.request.request_digest} and: ${review.request.result_contract}`);
    lines.push(`then: ospec review record --change ${result.change} --result '{"request_digest":"...","reviewed":[...],"findings":[...]}'`);
  }
  if (review.validate) {
    lines.push(`dispatch ${review.validate.validator} for ${review.validate.finding_ids.join(", ")} on: ${review.validate.paths.join(", ")}${describeProfile(review.validate.profile)}`);
    for (const finding of review.validate.findings || []) lines.push(`${finding.id} is resolved when: ${finding.acceptance_criteria}`);
    lines.push(`hand it request_digest ${review.validate.request_digest} and: ${review.validate.result_contract}`);
    lines.push(`then: ospec review validate --change ${result.change} --result '{"request_digest":"...","reviewed":[...],"outcomes":[...],"regression":{...}}'`);
  }
  for (const finding of review.findings || []) lines.push(`${finding.id} ${finding.severity}: ${finding.summary}`);
  if (review.correction) lines.push(`advisory correction of ${review.correction.finding_ids.join(", ")}: ${review.correction.status}`);
  if (result.evidence) lines.push(`recorded evidence ${result.evidence}`);
  for (const warning of result.warnings || []) lines.push(`warning: ${warning}`);
  lines.push(...describeStep(result.next));
  return lines.join("\n");
}

function describeClose(result) {
  const { archive } = result;
  const how = archive.already_complete ? "already archived in" : "closed and archived in";
  const line = `${result.change} ${how} ${archive.destination} (${archive.files} files, ${archive.inventory_sha256})`;
  const assumptions = result.assumptions || [];
  const listed = assumptions.length ? assumptions.map((item) => `- ${item}`).join("\n") : "none declared";
  const reviews = (result.reviews || []).map((entry) => `\ntrust review ${entry.evidence}: ${entry.attestation ?? "not attested"}`).join("");
  const delegated = result.delegated_answers?.length ? `\ndelegated answers: ${describeDelegated(result.delegated_answers)}` : "";
  const body = `${line}\nassumptions:\n${listed}${reviews}${delegated}`;
  const records = result.records || [];
  const lines = [body, ...(result.warnings || []).map((warning) => `warning: ${warning}`), ...describeCloseDelivery(result), ...(result.commit_message ? [`commit: ${result.commit_message.subject}`] : []), ...describeChecksCover(result.checks_cover)];
  // Each topic, since agents read the text (E1.47); --json adds the rest.
  if (records.length) {
    lines.push(`${records.length} knowledge record(s) to keep in cross-session memory under its topic; summary and provenance: ospec close --change ${result.change} --json`);
    for (const record of records) lines.push(`- ${record.topic} | ${record.title}`);
  }
  lines.push(...describeExecutionMode(result.execution_mode));
  return lines.join("\n");
}

// Whether the checks run again before the push (REQ-idd-017, #571).
function describeChecksCover(cover) {
  if (!cover) return [];
  if (!cover.covered) return [`checks: run them before the push: ${cover.reason}`];
  return [`checks: ${cover.evidence} covers this tree; skip them before the push while git rev-parse HEAD^{tree} prints ${cover.tree}`];
}

// Each gate an automatic run answered (REQ-idd-030), with the run that did.
function describeDelegated(answers) {
  return answers.map((entry) => `${entry.gate} (run ${entry.run})`).join(", ");
}

function describeAbandoned(result) {
  const { archive, abandoned } = result;
  const how = archive.already_complete ? "already archived in" : "abandoned and archived in";
  const pending = result.pending_obligations || [];
  return [
    `${result.change} ${how} ${archive.destination} (${archive.files} files, ${archive.inventory_sha256})`,
    `reason: ${abandoned.reason}`,
    ...(abandoned.superseded_by ? [`superseded by: ${abandoned.superseded_by}`] : []),
    `answer (${abandoned.source}): ${abandoned.answer}`,
    `left without evidence: ${pending.join(", ") || "nothing pending"}`,
    "no changelog entry and no knowledge record; the working tree stays as it is",
    ...(result.warnings || []).map((warning) => `warning: ${warning}`),
  ].join("\n");
}

function describeCloseDelivery({ changelog, release, delivery }) {
  const lines = [];
  if (changelog?.completes) {
    // A follow-up (#513): no entry of its own, and what became of the other.
    const entry = changelog.entry ? `${changelog.written ? "now reads" : "stays"} under [Unreleased] ### ${changelog.section}: ${changelog.entry}` : "is no longer under [Unreleased]";
    lines.push(`changelog: ${changelog.path} gets no entry, this change completes ${changelog.completes}, whose entry ${entry}`);
  } else if (changelog) {
    const how = changelog.written ? "added" : "already holds";
    lines.push(`changelog: ${changelog.path} ${how} under [Unreleased] ### ${changelog.section}: ${changelog.entry}`);
  }
  if (release) {
    const version = release.tag ? `${release.tag} (${release.bump})` : "a version the user chooses";
    const notes = release.notes ? "the notes of [Unreleased]" : "notes the user approves";
    const cut = "ask whether it breaks compatibility (a major), and cut it only with the user's OK";
    const order = delivery?.order?.value;
    lines.push(`release: propose ${version} with ${notes}; ${order ? `cut it as ${order} says, asking the user only what it reserves to them; where it says nothing, ${cut}` : cut}`);
  }
  // The changelog line above already says what close wrote.
  if (delivery) lines.push(...describeDelivery({ ...delivery, value: delivery.branching }, { release: delivery.release, integration: delivery.integration, order: delivery.order }));
  return lines;
}

// The progress snapshot, v1 unless --schema-version asks for the v2, the v3
// or the v4, on stdout or written whole to --out; an invalid one is refused
// before anything is written (REQ-idd-026).
const SNAPSHOT_BUILDERS = Object.freeze({ 1: buildSnapshot, 2: buildSnapshotV2, 3: buildSnapshotV3, 4: buildSnapshotV4 });

async function snapshot(root, values) {
  const version = values["schema-version"] ?? "1";
  if (!Object.hasOwn(SNAPSHOT_BUILDERS, version)) throw new UsageError(`snapshot --schema-version takes 1, 2, 3 or 4, got ${JSON.stringify(version)}`);
  if (version === "1" && values.progress !== undefined) throw new UsageError("snapshot --progress needs --schema-version 2, 3 or 4");
  const built = SNAPSHOT_BUILDERS[version]({ root, roadmap: values.roadmap ?? DEFAULT_ROADMAP, progress: values.progress });
  const { roadmap, snapshot: document, text } = built;
  if (values.out === undefined) return { text };
  await writeFileAtomic(path.resolve(root, values.out), text);
  const report = { roadmap, out: values.out, phases: document.phases.length, bytes: Buffer.byteLength(text) };
  if (version === "1") return report;
  const v2 = { schema_version: Number(version), ...report, progress: built.progress };
  if (version === "2") return v2;
  const v3 = { ...v2, changelog: built.changelog };
  return version === "3" ? v3 : { ...v3, decisions: built.decisions };
}

// The content of the project in version 1 of the content contract, on stdout
// or written whole to --out; a project with any problem is refused before
// anything is written (REQ-idd-033).
async function content(root, values) {
  const version = values["schema-version"] ?? "1";
  if (version !== "1") throw new UsageError(`content --schema-version takes 1, got ${JSON.stringify(version)}`);
  for (const option of ["roadmap", "progress"]) {
    if (values[option] !== undefined) throw new UsageError(`content takes no --${option}`);
  }
  const { content: document, text } = buildContent({ root });
  if (values.out === undefined) return { text };
  await writeFileAtomic(path.resolve(root, values.out), text);
  return { schema_version: 1, out: values.out, sections: Object.keys(document.sections).length, bytes: Buffer.byteLength(text) };
}

async function foundation(root, positionals, values) {
  const action = positionals[0];
  const map = values.map ?? null;
  if (action === "next") return nextRound({ root, profile: values.profile ?? null, map });
  if (action === "record") {
    if (!values.slot) throw new UsageError("foundation record needs --slot <id>");
    if (!values.state) throw new UsageError("foundation record needs --state <confirmed|assumed|n/a|deferred>");
    return recordAnswer({
      root,
      map,
      slot: values.slot,
      state: values.state,
      sourceKind: values["source-kind"] ?? null,
      sourceRef: values["source-ref"] ?? null,
      reviewTrigger: values["review-trigger"] ?? null,
      reason: values.reason ?? null,
      owner: values.owner ?? null,
    });
  }
  throw new UsageError(`foundation needs next or record, got ${action ?? "(none)"}`);
}

function describeFoundation(result) {
  const lines = [];
  if ("changed" in result) lines.push(result.changed ? `recorded ${result.slot}` : `no change: ${result.slot} already recorded`);
  lines.push(`profile: ${result.profile}`);
  if (result.round.length === 0) {
    lines.push("round: no open gaps");
  } else {
    lines.push(`theme: ${result.theme}`);
    for (const slot of result.round) lines.push(`- ${slot.id} (priority ${slot.priority}; unblocks ${slot.decisions.join(", ")})`);
  }
  if (result.exists === false) lines.push("map: missing; template returned and not written");
  return lines.join("\n");
}

function describeTeam(result) {
  const branching = describeDelivery(result.branching, result);
  // SDD reads no delivery, so only an IDD project is told what is missing.
  if (result.mode === "idd" && !result.language) branching.push("language: not declared (delivery.language in idd/config.yaml)");
  if (!result.profile) return [`mode: ${result.mode}`, "team: no profile declared; defaults unchanged", ...branching].join("\n");
  const { profile, defaults } = result;
  return [
    `mode: ${result.mode}`,
    `team: size ${profile.size}, experience ${profile.experience ?? "unset"} (${result.source})`,
    `delivery: ${defaults.delivery_strategy} (review budget ${defaults.review.budget_lines} lines)`,
    ...branching,
    `review: quality review ${defaults.review.quality_review ? "on" : "off"}, traceability ${defaults.review.traceability}`,
    `strict tdd: ${defaults.strict_tdd} (sdd tdd_mode ${defaults.tdd_mode})`,
    `mentorship: ${defaults.mentorship}`,
  ].join("\n");
}

// What sustains a risk level, in short: its kind, its signal or the model's
// raise.
function riskSource(risk) {
  if (risk.source === "signal") return `signal ${risk.signal}`;
  return risk.source === "model" ? "the model's raise" : risk.reason;
}

// The status line of a record: what it recorded, or that it recorded nothing.
// A risk names the level it leaves, and what sustains the level it did not
// raise (REQ-idd-035).
function describeRecorded(result) {
  if (result.record === "risk") {
    return result.changed
      ? `recorded risk on ${result.change}; risk ${result.risk.level}`
      : `no change: the risk of ${result.change} is already ${result.risk.level} (${riskSource(result.risk)})`;
  }
  return result.changed ? `recorded ${result.record} on ${result.change}` : `no change: ${result.record} already recorded on ${result.change}`;
}

function describe(command, result) {
  if (command === "next") return describeNext(result);
  if (command === "facts") return `fact:${result.retired} ${result.changed ? "retired" : "already retired"}`;
  if (command === "pause" || command === "resume") {
    return [`${command} ${result.change}${result.changed ? "" : " (no change)"}`, ...describeStep(result.next)].join("\n");
  }
  if (command === "team") return describeTeam(result);
  if (command === "foundation") return describeFoundation(result);
  if (command === "close") return describeClose(result);
  if (command === "abandon" && result.abandon !== "archived") {
    const head = result.abandon === "cancelled" ? `abandon of ${result.change} withdrawn` : result.changed ? `asked to abandon ${result.change}` : `no change: ${result.change} already asks to be abandoned`;
    return [head, ...describeStep(result.next)].join("\n");
  }
  if (result.status === "abandoned" && result.archive) return describeAbandoned(result);
  if (command === "doctor") return renderDoctor(result);
  if (command === "registry") return renderRegistry(result);
  if (command === "router") return describeRouter(result);
  if (command === "auto") return describeAuto(result);
  if (command === "review") return describeReview(result);
  if (command === "signals") return describeSignals(result);
  if (command === "check") return describeCheck(result);
  if (command === "run") return describeRunResult(result);
  if (command === "snapshot") {
    const head = result.schema_version ? `snapshot v${result.schema_version}` : "snapshot";
    const sources = [result.roadmap, result.progress, result.changelog, result.decisions].filter(Boolean);
    const from = sources.length > 1 ? `${sources.slice(0, -1).join(", ")} and ${sources.at(-1)}` : sources[0];
    return `${head}: ${result.phases} phases from ${from} written to ${result.out} (${result.bytes} bytes)`;
  }
  if (command === "content") return `content v${result.schema_version}: ${result.sections} sections written to ${result.out} (${result.bytes} bytes)`;
  if (command === "status") {
    if (result.changes.length === 0) return "No IDD changes.";
    return result.changes
      .map((c) => {
        const pending = c.obligations.pending.join(", ") || "-";
        const gates = c.open_gates.join(", ") || "-";
        const signals = c.signals.join(", ") || "-";
        const delegated = c.delegated_answers?.length ? `  delegated: ${describeDelegated(c.delegated_answers)}` : "";
        const pause = c.pause ? `  ${describePause(c.pause)}` : "";
        const line = `${c.change}  ${c.status}  ${c.kind ?? "ambiguous"}  risk: ${c.risk?.level ?? "-"}  pending: ${pending}  gates: ${gates}  signals: ${signals}${delegated}${pause}`;
        return [line, ...describeExecution(c.execution_diagnostic)].join("\n");
      })
      .join("\n");
  }
  const head = describeRecorded(result);
  const lines = [result.plan ? `${head}; ${describeDerivation(result.plan, result.changed, result.risk)}` : head];
  if (result.memory_query !== undefined) lines.push(`memory query: ${result.memory_query}`);
  for (const warning of result.warnings || []) lines.push(`warning: ${warning}`);
  return [...lines, ...describeStep(result.next)].join("\n");
}

// The commands of the IDD loop leave out empty fields in JSON (E4.16): null,
// [] and {} at any depth, while false and 0 stay.
const COMPACT_JSON = Object.freeze(["status", "next", "pause", "resume", "record", "signals", "check", "run", "review", "close", "abandon"]);

function isEmpty(value) {
  return value == null || (typeof value === "object" && Object.keys(value).length === 0);
}

function compact(value) {
  if (Array.isArray(value)) return value.map(compact);
  if (value === null || typeof value !== "object") return value;
  const kept = {};
  for (const [key, entry] of Object.entries(value)) {
    const compacted = compact(entry);
    if (!isEmpty(compacted)) kept[key] = compacted;
  }
  return kept;
}

function jsonOf(command, payload) {
  return `${JSON.stringify(COMPACT_JSON.includes(command) ? compact(payload) : payload, null, 2)}\n`;
}

// The flags every command takes, besides those its usage lines name.
const GLOBAL_FLAGS = new Set(["root", "json", "help"]);

// parseArgs drops what no option takes: `--path a b` keeps only `a`, and a
// single-value flag given twice keeps its last value. Such a call is refused
// instead. How many words a command takes comes from its usage lines: the
// command, and its subcommand when it has one. A repeated boolean drops
// nothing. A flag the usage lines of the command and subcommand do not name
// would be dropped too, so it is refused as well.
function requireEveryArgument(positionals, tokens) {
  const [command] = positionals;
  const entries = USAGE_ENTRIES.filter((entry) => entry.command === command);
  if (entries.length === 0) return;
  const words = command === "facts" && positionals[1] === "retire" ? 3 : entries.some((entry) => entry.sub.length > 0) ? 2 : 1;
  const takes = positionals.slice(0, words).join(" ");
  const stray = positionals.slice(words);
  if (stray.length > 0) {
    throw new UsageError(`${takes} does not take ${stray.map((word) => JSON.stringify(word)).join(", ")}: each value needs its own flag (--path a --path b), and a value with spaces needs quotes`);
  }
  // An unknown subcommand is refused by the command itself, with its list.
  const named = entries.filter((entry) => words === 1 || entry.sub.includes(positionals[1]));
  const flags = new Set(named.flatMap((entry) => [...entry.lines.join(" ").matchAll(/--([a-z][a-z-]*)/g)].map((match) => match[1])));
  const foreign = [...new Set(tokens.filter((token) => token.kind === "option" && !GLOBAL_FLAGS.has(token.name) && !flags.has(token.name)).map((token) => token.name))];
  if (named.length > 0 && foreign.length > 0) {
    throw new UsageError(`${takes} does not take ${foreign.map((name) => `--${name}`).join(", ")}`);
  }
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== "option" || OPTIONS[token.name].type !== "string" || OPTIONS[token.name].multiple) continue;
    if (seen.has(token.name)) throw new UsageError(`--${token.name} takes one value and was given more than once`);
    seen.add(token.name);
  }
}

// The words and the change of a call that failed to parse, to point its
// refusal at the right usage and change.
function lenientArgs(argv) {
  try {
    return parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: false });
  } catch {
    return { values: {}, positionals: [] };
  }
}

async function main(argv = process.argv.slice(2), startEvidence) {
  if (argv[0] === "sdd") return require("./lib/sdd-cli.js").sdd(argv.slice(1));
  const wantsJson = argv.includes("--json");
  let command;
  try {
    const { values, positionals, tokens } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true, tokens: true });
    if (values.help) {
      process.stdout.write(USAGE);
      return 0;
    }
    command = positionals[0];
    requireEveryArgument(positionals, tokens);
    const result = await run(command, positionals.slice(1), values, startEvidence);
    // The snapshot and the content are JSON already: stdout holds them alone,
    // with or without --json.
    if ((command === "snapshot" || command === "content") && "text" in result) process.stdout.write(result.text);
    else if (wantsJson) process.stdout.write(jsonOf(command, { ok: true, command, ...result }));
    else process.stdout.write(`${describe(command, result)}\n`);
    return command === "doctor" || command === "auto" ? result.exit_code : 0;
  } catch (error) {
    const usage = error instanceof UsageError || error instanceof DoctorUsageError || error.code?.startsWith?.("ERR_PARSE_ARGS");
    const known =
      usage ||
      error instanceof IddRecordError ||
      error instanceof IddStoreError ||
      error instanceof IddConfigError ||
      error instanceof TeamProfileError ||
      error instanceof IddImpactError ||
      error instanceof IddWorkspaceError ||
      error instanceof DecisionGapError ||
      error instanceof SnapshotError ||
      error instanceof RegistryError ||
      error instanceof AutoError ||
      error instanceof claudeRouter.RouterError;
    if (!known) throw error;
    const code = usage ? "usage" : error.code;
    // A refusal says how to get past it: its own how, the usage of its
    // subcommand, or the one its code has (E1.45).
    const { values, positionals } = lenientArgs(argv);
    const how = error.how || (usage ? usageFor(positionals) : refusalHow(code, { change: typeof values.change === "string" ? values.change : undefined }));
    // A refused check --close keeps the check it ran (E4.15).
    const checked = error.check ? { check: error.check } : {};
    if (wantsJson) {
      process.stdout.write(jsonOf(command, { ok: false, command, error: { code, message: error.message, ...(how ? { how } : {}) }, ...checked }));
    } else {
      if (error.check) process.stdout.write(`${describeCheck(error.check)}\n`);
      process.stderr.write(`ospec: ${error.message} (${code})\n${how ? `${how}\n` : ""}`);
    }
    return usage ? 2 : 1;
  }
}

if (require.main === module) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      process.stderr.write(`ospec: ${error.stack || error.message}\n`);
      process.exitCode = 1;
    },
  );
}

module.exports = { main };
