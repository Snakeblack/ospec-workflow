"use strict";

// How to get past each refusal of the ospec CLI (E1.45, B5), so the agent
// follows the protocol without reading the CLI. A site that knows more (the
// change, a path, a command) passes its own `how`, which wins; a refusal that
// only a CLI defect reaches is marked by design, with why. idd-refusals.test.js
// finds every code the CLI throws and requires one of the two. `<id>` stands
// for the change and is filled in when the call names it.

const { GATES, IMPACTS, INTENT_KINDS, SIGNALS } = require("./idd-contract.js");

const NEXT = "ospec next --change <id> --json names the next step";
const ANSWER = '--answer "<the user\'s words>" --source user';
const RESTORE_STATE =
  "the CLI owns idd/<id>/state.yaml: restore it with git checkout -- idd/<id>/state.yaml, or move it aside with ospec doctor --repair and resume the change, then run the command again";
const CLI_ONLY = "only the CLI records evidence, from runs it observes; no agent input reaches it";

const AUTO_STATUS = "ospec auto status names the run and its status";
const NEW_BRANCH = "create a branch for the run first: git switch -c <type>/<name>";

const REFUSALS = Object.freeze({
  "ambiguous-intent-open": `resolve the intent first: ask the question of ospec next --change <id> --json and record the answer with ospec record intent --change <id> ${ANSWER} and the kind, summary and acceptance`,
  "answer-incomplete": "confirmed and assumed need --source-kind and --source-ref, assumed also --review-trigger, n/a needs --reason and deferred needs --owner",
  "archive-conflict": "the archive already holds other content under that name: show both to the user, who decides; ospec close never overwrites an archive",
  "archive-failed": "the change stays open: run ospec close --change <id> again, and report it with the output of ospec doctor if it fails again",
  "assumption-required": 'ospec record assumption --change <id> --text "<assumption>"',
  "completes-required": "ospec record completes --change <id> --of <the closed change it completes>, or --clear to write its own changelog entry",
  "completes-unknown": "name a change ospec close archived under idd/archive, by its id; ospec status lists the open ones",
  "completes-follow-up": "ospec record completes --change <id> --of <the change the message names>",
  "completes-released": "ospec record completes --change <id> --clear, so this change writes its own entry under [Unreleased]",
  "completes-without-changelog": "declare delivery.changelog in idd/config.yaml first, or leave the change without a follow-up declaration: close writes no entry there",
  "changelog-line-required": 'ospec record changelog --change <id> --line "<the line the changelog publishes>", or --clear to return to the summary of the intent',
  "commit-subject-required": 'ospec record commit-message --change <id> --subject "<type>(<scope>): <summary>" [--body "<why, and what changes>"], or --clear to commit with <type>: <summary of the intent>',
  "commit-subject-invalid": 'ospec record commit-message --change <id> --subject "<type>(<scope>): <summary>", one line whose type is build, chore, ci, docs, feat, fix, perf, refactor, revert, style or test; the scope and a ! before the colon are optional',
  "commit-message-attribution": "record the message again without the line that credits an AI model or tool (rules/no-model-attribution.instructions.md): naming one the change is about, as in fix(claude): …, is no credit",
  "attestation-conflict": `nothing to record: the fitness evidence already recorded stands; ${NEXT}`,
  "base-missing": "a change opened before the first commit diffs against the empty tree and has no base to move: close it as it is",
  "base-not-descendant":
    "pass --to a commit that descends from the change's base and is HEAD or one of its ancestors, such as the integration branch once this branch holds it",
  "candidate-unchanged": "fix the code the review blocked on, then ospec review correct --change <id>",
  "change-abandoned": 'an abandoned change takes no more records and never closes: open a new one with ospec record intent --change <new-id> --kind <kind> --summary "<what>" --acceptance "<observable result>"; one still under idd/ is archived by ospec abandon --change <id>',
  "change-closed": 'a closed change takes no more records: open a new one with ospec record intent --change <new-id> --kind <kind> --summary "<what>" --acceptance "<observable result>"',
  "change-mismatch": RESTORE_STATE,
  "checks-failing": "fix the failing check first, as its own change, then start the run again",
  "default-branch": NEW_BRANCH,
  "detached-head": NEW_BRANCH,
  "dirty-tree": "commit or stash the paths git status lists, then start the run again",
  "git-failed": "run git status in the project to see the error, fix it and run the command again",
  "host-guard": "install or update the host's copy of ospec (npm run setup:<host>) so its guard stops a critical call for the user, then run the command again",
  "host-not-found": "install the host's CLI and sign in to it, then run the command again",
  "host-unavailable": "pass --host with a host ospec auto drives (ospec --help lists them), or leave it out for claude",
  "invalid-allow": "--allow approves only the calls of a permission block: resume without it, or pass the user's reply with --answer",
  "invalid-answer": "pass the user's reply to the block with --answer, or resume without it",
  "invalid-items": "pass 1 to 20 --item flags, each the request of one change",
  "invalid-limit": "--max-turns takes a whole number from 1; --max-cost-usd, a positive amount, caps a host that reports its cost, --max-tokens, a whole number, one that does not, and --max-ai-credits, a positive number, GitHub Copilot",
  "no-run": `${AUTO_STATUS}; start one with ospec auto start --item "<request>"`,
  "not-in-run": "only a session of an automatic run in progress raises an alert: outside one, say the problem in your reply to the user",
  "open-change": "close or abandon it first: ospec status lists it",
  "run-active": `one automatic run at a time: ${AUTO_STATUS}; stop it with ospec auto stop, or continue it with ospec auto resume`,
  "run-done": 'every item of that run is closed: start a new one with ospec auto start --item "<request>"',
  "run-invalid": "nothing was changed: remove .ospec/auto/<run> to forget that run",
  "run-not-active": `${AUTO_STATUS}: a stopped, failed or done run has nothing to stop`,
  "still-blocked": 'answer the block with ospec auto resume --answer "<the user\'s words>", or in the session the run names, then ospec auto resume',
  "change-open": { byDesign: "only ospec close archives a change, after closing it; no agent input reaches it" },
  "changelog-invalid": "fix the changelog entry or heading at the line the message names: an entry goes once, under '## [Unreleased]' or '## [x.y.z] - YYYY-MM-DD'",
  "cite-outside-plan": "add the cited file to the plan with ospec signals --change <id> --path <file>, or with --path <file> on the record intent that opens the change, or cite a file of the plan or the diff",
  "cite-unresolved": "cite path:line of a file inside the project, from the documentation or the code that settles the category, or ask it as an --open-fact",
  "close-refused": "settle what the message lists, run ospec check --change <id>, then ospec close --change <id> again",
  "config-invalid": "fix idd/config.yaml as the message says (JSON text, valid YAML 1.2), keeping its other keys, then run the command again",
  "content-invalid": "fix each file:line the message names (the section mark, the Markdown or the ADR), then run ospec content again",
  "content-language": "declare delivery.language: es in idd/config.yaml, keeping its other keys: version 1 of the content contract takes only es",
  "counterproof-unmounted": { byDesign: "the CLI skips that counterproof with this reason, marked in the evidence and warned by run, check and close (E1.48); it never refuses a command" },
  "delegation-refused": `the gate waits for the user: end your turn with its questions and record their answer with ospec record gate --change <id> --gate <gate> --resolve ${ANSWER}; only an automatic run answers open-facts with --source delegated, once a turn ended and every question has a recommendation`,
  "decisions-invalid":
    "fix the ADR header at the line the message names ('# NNNN. <title>', '- Status:' and '- Date:'), or give its decision a reason under '## Decisions' of the progress file",
  "evidence-conflict": { byDesign: CLI_ONLY },
  "evidence-id-required": { byDesign: CLI_ONLY },
  "evidence-kind-mismatch": { byDesign: CLI_ONLY },
  "evidence-required": 'ospec record fitness --change <id> (--adr <adr> | --quality <scenario>) --evidence "<what you checked by hand>"',
  "evidence-stale": "run ospec check --change <id> on the current tree, then ospec close --change <id>",
  "evidence-time-required": { byDesign: CLI_ONLY },
  "facts-undeclared":
    'declare the open facts with one --open-fact "<question>" each, or --no-open-facts --basis "<what settles every behavior>"; a feature covers each category with an --open-fact <category>:<question>, a --cite or a --quote, and asks at least one with public-contract, persistent-data or security-boundary among its signals',
  "facts-unasked":
    'run the record intent of ospec next --change <id> --json (ask-open-facts), with the --cite or --quote of at least one category turned into --open-fact <category>:"<question>" and the rest as recorded; ask the user the questions it opens, then close again',
  "gate-answer-required": `add the user's answer: ${ANSWER}, or --source user-unverified for a relayed one`,
  "gate-conflict": `nothing to record: the gate keeps the answer it has; ${NEXT}`,
  "gate-managed-by-abandon": `ospec abandon --change <id> --reason "<why>" [--superseded-by <other change>] opens abandon, only when the user asked to give the change up; once open, resolve it with ospec record gate --change <id> --gate abandon --resolve ${ANSWER}`,
  "gate-managed-by-base": `ospec record base --change <id> --to <rev> --reason "<why>" opens base-moved; once open, resolve it with ospec record gate --change <id> --gate base-moved --resolve ${ANSWER}`,
  "gate-managed-by-check": `ospec check --change <id> opens checks-changed and contract-removal; once open, resolve it with ospec record gate --change <id> --gate <gate> --resolve ${ANSWER}`,
  "gate-managed-by-intent": `ospec record intent opens these gates: --ambiguous --request for ambiguous-intent, --open-fact for open-facts; resolve open-facts with ospec record gate --change <id> --gate open-facts --resolve ${ANSWER}`,
  "gate-managed-by-review": `ospec check --change <id> opens review-limit once the trust reviews are used up; resolve it then with ospec record gate --change <id> --gate review-limit --resolve ${ANSWER}`,
  "gate-not-open": `only an open gate is resolved: ${NEXT}; open adr-amend-or-contradict, irreversible-operation or user-decision yourself with ospec record gate --change <id> --gate <gate> --open --reason "<why>"`,
  "gate-open": `the user has not answered the open user-decision question yet: end your turn with it, resolve it with ospec record gate --change <id> --gate user-decision --resolve ${ANSWER}, then open the next one; ask several questions at once in one --reason`,
  "gate-resolved": 'the user already answered adr-amend-or-contradict for this change: take this amendment to a new change with ospec record intent --change <new-id>',
  "git-not-found": "install git and put it on PATH, then run the command again",
  "impact-config-invalid": "fix the impact: section of idd/config.yaml as the message says, keeping its other keys",
  "impact-conflict": "nothing to record: the declared impact stands; it is only raised, with its new reason, from none to conforms or from either to amends, supersedes or contradicts, and an amended or superseded ADR names its new ADR once, with --record",
  "impact-required": `add --impact <${IMPACTS.join("|")}> --reason "<why>", or --record <new ADR> once the impact amends or supersedes`,
  "intent-conflict": "record intent again with the same --summary, --acceptance and --request, or open a new change for another one; only a raised --kind, a bug that becomes a feature, a feature that owes a question (ask-open-facts) turning cites into --open-fact, or one that touches a UI file adding the url-state and accessibility it lacks, changes it; when only the changelog entry should say more, ospec record changelog --change <id> --line \"<text>\" changes that line and keeps the intent",
  "kind-change-open": 'ask the user the kind-change question of ospec next, resolve it with ospec record gate --change <id> --gate kind-change --resolve --answer "<their words>" --source user, then record the intent again',
  "intent-incomplete": `pass --kind <${INTENT_KINDS.join("|")}>, --summary "<what>" and --acceptance "<observable result>"; an ambiguous intent keeps --request "<request>"`,
  "invalid-action": "pass --open or --resolve",
  "invalid-base": { byDesign: "the CLI records the base of a change from git; no agent input reaches it" },
  "invalid-change-id": "use a kebab-case id: lowercase letters and digits joined by single hyphens, such as fix-login",
  "invalid-impact": `use one of ${IMPACTS.join(", ")}`,
  "invalid-plan": "--work-units takes a positive integer",
  "invalid-record": "--record names the new ADR's .md file under docs/architecture/decisions/, and only for an ADR the change amends or supersedes",
  "invalid-reference": "name one reference: --adr <adr> or --quality <scenario>",
  "invalid-question": "pass --question the number of a question of the gate, from 1, in the order the pending_decision of ospec next --change <id> --json lists them",
  "invalid-source": "use --source user for an answer the user gave in this session, or user-unverified for a relayed one",
  "kind-mismatch": 'raise the kind with ospec record intent --change <id> --kind <kind> and the same --summary and --acceptance; a refactor that only removes documentation lines that read like a contract gets contract-removal from ospec check instead',
  "knowledge-map-unreadable": "fix docs/architecture/knowledge-map.yaml so it is JSON text (valid YAML 1.2)",
  "lock-lost": "another CLI process took over the lock of idd/<id>/state.yaml while this command ran, so nothing was written: run the command again",
  "map-invalid": "fix the knowledge map as the message says; ospec foundation next --profile <profile> --json returns its template",
  "map-missing": "pass --map <path> to an existing knowledge map, or start one with ospec foundation next --profile <profile> --json",
  "map-unreadable": "fix the knowledge map so it is JSON text (valid YAML 1.2)",
  "registry-skills-missing": "the installed skills of ospec-workflow were not found: run ospec doctor, reinstall the plugin if it reports the installation, then run ospec registry again",
  "not-a-git-repo": "IDD works only inside a git work tree: set up the project's repository with git init -b main, then open the change again",
  "not-manual-fitness": "a fitness function with a Check: line runs in ospec check --change <id>; --evidence is only for one without it",
  "obligation-satisfied": `nothing to do: the obligation is satisfied; ${NEXT}`,
  "obligation-withdrawn": `nothing to prove: the obligation is withdrawn; ${NEXT}`,
  "open-facts-open": `ask the open facts first and resolve them with ospec record gate --change <id> --gate open-facts --resolve ${ANSWER}; then record the intent again`,
  "profile-mismatch": "drop --profile, or pass the profile the knowledge map declares",
  "profile-required": "pass the profile the first time: ospec foundation next --profile <profile> --json",
  "progress-invalid": "fix the progress file at the line the message names, or pass --progress <path>",
  "progress-missing": "pass --progress <path> to read another progress file, or leave it out to read docs/progress.md when it exists",
  "reason-required": 'pass --reason "<why>"',
  "recommendation-required": 'pass --answer "<the answer you recommend>", or --none when you recommend no answer',
  "reference-not-declared": "declare it first: ospec signals --change <id> --adr <adr> or --quality <scenario>",
  "retract-answer-refused": "the user's answer retracts only persistent-data or security-boundary that the content of the diff alone derives, and public-contract outside a contract document: keep the signal and satisfy its obligation",
  "retract-conflict": `nothing to record: the signal stays retracted with its first reason; ${NEXT}`,
  "review-current": `nothing to review: the trust review of this candidate is approved; ${NEXT}`,
  "review-limit": "the trust reviews are used up: ospec check --change <id> opens review-limit, and only the user's answer grants one more",
  "review-refused": "fix what the message names and run the same ospec review command again, passing the reviewer's JSON unchanged",
  "roadmap-invalid": "fix the roadmap at the line the message names, or pass --roadmap <path>",
  "roadmap-missing": "pass --roadmap <path> to read another roadmap",
  "roadmap-unrecognized": "give the roadmap a phase table whose rows start with '<ID>. <title>', or pass --roadmap <path>",
  "router-block-broken": "fix the router block of CLAUDE.md by hand (add its end marker or remove its begin marker), then run ospec router install again",
  "router-modified": "the router file was edited by hand: show the user the difference and, only with their OK, run the same ospec router command with --force",
  "router-source-missing": "run ospec router install from the installed Claude Code plugin (! ospec router install inside Claude Code), or npm run setup:claude in the ospec-workflow checkout",
  "settings-invalid": "fix .claude/settings.json (strict JSON: an object whose extraKnownMarketplaces and enabledPlugins are objects), then run ospec router install --scope project again",
  "signal-confirmed-by-diff": "the diff confirms the signal: satisfy the obligation it derives, or change the diff",
  "signal-not-recorded": "retract only a signal the change has: ospec status --change <id> lists them",
  "signal-not-retractable": 'satisfy the obligation it derives, or withdraw that obligation with ospec record withdraw --change <id> --obligation <obligation> --reason "<why>" once no active signal derives it',
  "snapshot-invalid": "shorten or fix the roadmap or progress file text the message names, or pass --roadmap <path>",
  "snapshot-limit": "keep the roadmap and the progress file within the limit the message names, or pass --roadmap <path>",
  "state-changed": "run ospec close --change <id> again",
  "state-invalid": `ospec foundation record takes --state confirmed, assumed, n/a or deferred; for an IDD change, ${RESTORE_STATE}`,
  "state-unreadable": RESTORE_STATE,
  "team-invalid": "fix team: in idd/config.yaml: size solo, small or multi-team; experience junior, mixed or senior",
  "unknown-base": "pass --base a commit or ref that exists, such as main or HEAD~1",
  "superseded-by-invalid": "pass --superseded-by the kebab-case id of the change that replaces this one, or leave it out",
  "superseded-by-self": "pass --superseded-by the id of another change, the one that delivers this work, or leave it out",
  "superseded-by-unknown": "name a change ospec status lists or one archived under idd/archive, by its id, or leave --superseded-by out",
  "unknown-change": 'list the changes with ospec status, or open one with ospec record intent --change <id> --kind <kind> --summary "<what>" --acceptance "<observable result>"',
  "unknown-gate": `use one of ${GATES.join(", ")}`,
  "unknown-obligation": "ospec next --change <id> --json lists the change's obligations; ospec signals --change <id> --path <file> derives the missing ones",
  "unknown-profile": "pass a profile of the foundation catalog to ospec foundation next --profile <profile>",
  "unknown-reference": "declare an ADR under docs/architecture/decisions/ or a quality scenario of docs/architecture/knowledge-map.yaml",
  "unknown-signal": `use one of ${SIGNALS.map((signal) => signal.id).join(", ")}`,
  "unknown-slot": "record a slot of the knowledge map; ospec foundation next --json names the slots of the round",
  usage: "ospec --help lists every command",
  "withdraw-conflict": `nothing to record: the obligation stays withdrawn with its first reason; ${NEXT}`,
  "withdraw-refused": 'an active signal still derives the obligation: satisfy it, or retract an overstated signal with ospec record retract --change <id> --signal <signal> --reason "<why>"',
});

function refusalHow(code, { change } = {}) {
  const entry = REFUSALS[code];
  if (typeof entry !== "string") return null;
  return change ? entry.replaceAll("<id>", change) : entry;
}

module.exports = { REFUSALS, refusalHow };
