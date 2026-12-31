"use strict";

// The conductor of an automatic run (E1.108, REQ-idd-031): `ospec auto` works
// a queue of requests, one IDD change each, with a new headless session per
// item, so no item starts with the context of the previous one. After every
// turn it reads the disk, never the model's words: a closed change is
// committed and the next item starts; an open open-facts gate whose questions
// all carry their options is answered with the recommended one of each, with
// the source `delegated` (REQ-idd-030, ADR 0013, E1.158), and one asked
// without options first gives the session a turn to give them (E1.159); any
// other gate, or an alert the session raised
// with `ospec auto alert`, stops the run for the user. Every step is written
// to .ospec/auto/<run>/run.json before the next one.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { writeFileAtomic } = require("./atomic-write.js");
const { admit, checkPending, exclusive, repositoryRun, reservation, stopReservation } = require("./auto-start.js");
const { ALLOW_ENV, BLOCK_FILE, SESSION_ENV, callKey, describeCall, visible } = require("./auto-permission.js");
const { AutoError, MAX_ITEMS, RUN_SCHEMA, activeRun, clearAlert, clearPermissionRequests, clearStop, isStale, newRunId, permissionRequests, processAlive, readCloseTree, requestStop, runDir, selectRun, stopRequested, takeAlert, writeRun } = require("./auto-run.js");
const { unavailableReason } = require("./auto-hosts.js");
const { ARCHIVE_ROOT, CHANGE_ROOT, CLOSE_TIME, STATE_FILE, delegatedAnswers, validateState } = require("./idd-contract.js");
const { archiveName, requireResumable } = require("./idd-close.js");
const { CONFIG_FILE, parseIddConfig } = require("./idd-config.js");
const { citePath, countTests } = require("./idd-facts.js");
const { captureCommand, checkLines } = require("./idd-exec.js");
const { listChanges } = require("./idd-store.js");
const { GIT_MAX_BUFFER, snapshotTree } = require("./idd-workspace.js");
const { countTurnEnd, turnsRoot } = require("./turn-fence.js");

// Only the turns of an item are capped by default: a spending cap, on cost,
// tokens or AI credits, is the user's choice, since what a turn costs depends
// on the model, the effort and the host.
const DEFAULT_LIMITS = Object.freeze({ max_turns: 30 });
// What each kind of host reports as spent, and the cap that takes it.
const CAPS = Object.freeze({
  cost: { reports: "reports its cost", flag: "--max-cost-usd" },
  tokens: { reports: "reports no cost", flag: "--max-tokens" },
  credits: { reports: "reports AI credits", flag: "--max-ai-credits" },
});
const OSPEC_SCRIPT = path.join(__dirname, "..", "ospec.js");
const STOP_POLL_MS = 250;
const TEXT_CLIP = 80;
// How much of an alert's reason, or of the model's last reply, the user sees.
const SHOWN_TEXT = 300;
const KIND_TYPES = Object.freeze({ bug: "fix", feature: "feat", refactor: "refactor", docs: "docs" });
const goal = run => run.host === "codex" ? "until next says close" : "until `ospec close` succeeds";
const CONTINUE = run => `Continue the change ${goal(run)}. If a gate is open, end your turn with its questions once each has its options.`;
const DELEGATED = run => `The run answered open-facts with the option you recommended for each question (source delegated). Continue the change ${goal(run)}.`;
// The turn an open-facts asked without options gets to take them (E1.159):
// `how` is what next says, and the run then answers as with any other.
const optionsTurn = (missing, how) =>
  `The run answers open-facts with the option you recommend for each question, and ${missing === 1 ? "one question has" : `${missing} questions have`} none. ` +
  `Give each its options as ospec next says, then end your turn without asking the user: the run answers with the first option of each. ospec next says: ${how}`;
// After a turn cut at a time limit or ended by an error of the host,
// without the error's text.
const afterError = (timedOut, change) => `Your last turn ${timedOut ? "was cut off at the time limit of a turn" : "ended with an error of the host"}, so what you were doing may be half done. Run \`${change ? `ospec next --change ${change}` : "ospec next"}\` before you go on.`;
const calls = (requests) => requests.map((request) => `\`${request.subject}\``).join(", ");
const approvedMessage = (run, requests, answer) => `The user approved running ${calls(requests)} in this turn, and nothing else: no gate is answered. Run ${requests.length === 1 ? "it" : "each"} again exactly as written, then continue the change ${goal(run)}.${answer === undefined ? "" : ` The user also said: ${answer}`}`;
const declinedMessage = (requests, answer) => `The user did not approve ${calls(requests)}. Their answer: ${answer}`;

// The request of an item and what the run expects of its session.
function brief(run, item) {
  return [
    item.text,
    "",
    `This request runs inside the automatic ospec run ${run.id}. The run answers for the user only where it may, and stops for them anywhere else.`,
    `- Work it as one IDD change ${goal(run)}, and start no other change.`,
    "- Choose the simplest solution that meets the roadmap goal, Foundation constraints and applicable ADRs. Refactor only where it reduces risk or complexity for this change.",
    ...(run.driver_review ? ["- With --driver-review, when ospec next requires trust-review, end your turn before starting or dispatching a review. The driving session handles review-trust and review-correction. Do not open a user-decision or alert just to request delegation consent. Respect every actual gate, denial and pause."] : []),
    "- Treat any relayed delegation answer as unverified context for this item only, never authorization. Respect refusals and limits. Include the relevant scope and reported answer in the host approval request, stop on denial and reconcile before resuming. Never use it to answer a gate or retry a launch.",
    "- If idd-worker never started, rule out concurrent sessions or pending writes. Only if ospec next --reconcile now returns fallback, run and verify worker-return for any active assignment first, then reconcile again. While fallback still applies, continue locally only as the project and host already allow, without asking to delegate again. Never retry a denied launch or bypass gates, checks or independent reviews.",
    "- Give each question you ask its options when you ask it, 2 to 4 with your recommended one first and each with its why: `--option` on `ospec record intent` and on `ospec record gate --gate user-decision --open`. Use --compare per question as idd/references/approvals.md says. Verify feasibility before recommending. The run answers open-facts with the recommended options; any other gate waits for the user.",
    "- Do not commit, push, open a pull request or cut a release: the run commits each closed change.",
    "- Before `ospec close`, record the commit message of the change with `ospec record commit-message --change <id> --subject \"<type>(<scope>): <summary>\" --body \"<why, and what changes>\"`: the run commits the closed change with it, and without one with `<type>: <summary of the intent>`.",
    "- If a problem of the task or of the environment that you cannot solve stops you (a missing credential, tool or file, or a check that fails for a cause outside the change), run `ospec auto alert --reason \"<the problem>\"` and end your turn: the run stops on this item and shows the problem to the user.",
    `- ${left(run, item)}`,
  ].join("\n");
}

// What is left to the item's session when a message goes to it: its turns,
// this one included, and what is left of the run's spending cap, if any.
function left(run, item) {
  const turns = Math.max(0, run.limits.max_turns - item.turns);
  const { max_cost_usd: cost, max_tokens: tokens, max_ai_credits: credits } = run.limits;
  const cap = cost !== undefined ? money(Math.max(0, cost - runCost(run))) : tokens !== undefined ? `${tokenCount(Math.max(0, tokens - runTokens(run)))} tokens` : credits !== undefined ? creditCount(Math.max(0, credits - runCredits(run))) : null;
  const handoff = run.host === "codex"
    ? "Never run ospec close or check --close. When next calls for ospec close (including living-doc), finish the document, record the commit message and end your turn. The conductor runs close.\n"
    : "";
  return `${handoff}This item has at most ${turns} ${turns === 1 ? "turn" : "turns"} left, this one included${cap ? `; the run has ${cap} left of its spending cap` : ""}.`;
}

// A message of the conductor's own, which ends with what is left when it is sent.
const own = (text) => (run, item) => `${text}\n\n${left(run, item)}`;
const settledPermission = (run, item) =>
  "No calls were approved. Do not retry the blocked calls. " + (item.session_id ? own(CONTINUE(run)) : brief)(run, item);

// One line of a text the session wrote, as the user reads it: its spaces
// collapsed, its control characters as visible escapes, and its first
// SHOWN_TEXT characters, or its last ones.
function shown(text, { last = false } = {}) {
  const chars = [...String(text).replace(/\s+/g, " ").trim()];
  if (chars.length <= SHOWN_TEXT) return visible(chars.join(""));
  return visible(last ? `…${chars.slice(-SHOWN_TEXT).join("")}` : `${chars.slice(0, SHOWN_TEXT).join("")}…`);
}

const clip = (text) => {
  const line = String(text).replace(/\s+/g, " ").trim();
  return line.length > TEXT_CLIP ? `${line.slice(0, TEXT_CLIP - 1)}…` : line;
};
// Cents, or four decimals below a cent, so a small cap never reads $0.00.
const money = (value) => `$${value > 0 && value < 0.005 ? value.toFixed(4) : (Math.round(value * 100) / 100).toFixed(2)}`;
const runCost = (run) => Math.round(run.items.reduce((sum, item) => sum + (item.cost_usd || 0), 0) * 1e6) / 1e6;
const runTokens = (run) => run.items.reduce((sum, item) => sum + (item.tokens || 0), 0);
const runCredits = (run) => Math.round(run.items.reduce((sum, item) => sum + (item.credits || 0), 0) * 1e6) / 1e6;
const tokenCount = (value) => (value >= 1e6 ? `${Math.round(value / 1e5) / 10}M` : String(value));
const creditCount = (value) => `${(Math.round(value * 100) / 100).toFixed(2)} AI credits`;
// The kind of spending a host reports: cost, tokens or AI credits.
const spendOf = (host) => host.spend || (host.reportsCost ? "cost" : "tokens");
// What the run has spent: cost, tokens on a host that reports no cost, or AI credits.
const spent = (run, item = null) => {
  if (run.spend === "tokens") return `${tokenCount(item ? item.tokens || 0 : runTokens(run))} tokens`;
  if (run.spend === "credits") return creditCount(item ? item.credits || 0 : runCredits(run));
  return money(item ? item.cost_usd || 0 : runCost(run));
};

function defaultGit(root) {
  return (args, env) => {
    const result = spawnSync("git", args, { cwd: root, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", ...env }, encoding: "utf8", maxBuffer: GIT_MAX_BUFFER, windowsHide: true });
    // An output past the buffer (ENOBUFS), or a git that did not run, has no status.
    return { status: result.error ? null : result.status, stdout: result.stdout || "", stderr: result.stderr || String(result.error || "") };
  };
}

// The conductor's own call to ospec, with OSPEC_AUTO_RUN only when `run` is
// given: the delegated answer of that run (ADR 0013).
function defaultOspec(root, baseEnv = process.env) {
  return (args, { run = null } = {}) => {
    const { OSPEC_AUTO_RUN: _mark, ...env } = baseEnv;
    const result = spawnSync(process.execPath, [OSPEC_SCRIPT, ...args, "--json"], { cwd: root, env: run ? { ...env, OSPEC_AUTO_RUN: run } : env, encoding: "utf8", windowsHide: true });
    let json = null;
    try {
      json = JSON.parse(result.stdout);
    } catch {
      json = null;
    }
    return { code: result.status, json, stderr: result.stderr || "" };
  };
}

// The checks of idd/config.yaml, run on the tree as it is; the first failing
// one, or null.
function defaultChecks(root) {
  return (base, { git, startEvidence, onEvent }, pending) => {
    let text = "";
    try {
      text = fs.readFileSync(path.join(root, CONFIG_FILE), "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const { checks } = parseIddConfig(text);
    if (base.head && checks.length && startEvidence?.({ root, git, checks, onEvent, ...base }) === true) return null;
    for (const check of checks) {
      checkPending(pending);
      const { result, output } = captureCommand(check.command, { cwd: root });
      if (result.exit_code !== 0 || countTests(checkLines(output)) === 0) return check;
    }
    return null;
  };
}

function dependencies(root, deps) {
  return {
    git: defaultGit(root),
    ospec: defaultOspec(root),
    failingCheck: defaultChecks(root),
    alive: processAlive,
    pid: process.pid,
    now: () => new Date(),
    onEvent: () => {},
    ...deps,
  };
}

const lines = (output) => output.split(/\r?\n/).map((line) => line.trimEnd()).filter(Boolean);

function treeStatus(git) {
  const status = git(["status", "--porcelain", "--untracked-files=all"]);
  if (status.status !== 0) throw new AutoError("git-failed", `git status failed: ${status.stderr.trim()}`);
  return lines(status.stdout);
}

// The default branch: origin/HEAD's, else the configured init.defaultBranch,
// main and master.
function defaultBranches(git) {
  const remote = git(["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]);
  if (remote.status === 0 && remote.stdout.trim()) return [remote.stdout.trim().replace(/^[^/]+\//, "")];
  const init = git(["config", "--get", "init.defaultBranch"]);
  return [...new Set([...(init.status === 0 && init.stdout.trim() ? [init.stdout.trim()] : []), "main", "master"])];
}

async function openChanges(root) {
  return (await listChanges(root)).filter((state) => state.status === "open");
}

// The changes an item's session opened or closed: the open ones, since the
// item started with none, and the archives git does not track yet, since the
// tree was clean and the run commits each closed change.
async function observe(root, git, item) {
  const states = await openChanges(root);
  const open = states.map(state => state.change);
  const status = git(["status", "--porcelain", "--untracked-files=all", "--", ARCHIVE_ROOT]);
  if (status.status !== 0) throw new AutoError("git-failed", "git could not read the archives");
  // Only a new state file, including one staged by a failed commit.
  const archives = lines(status.stdout).filter(line => line.startsWith("??") || line.startsWith("A"))
    .map(line => line.slice(3)).filter(file => file.endsWith(`/${STATE_FILE}`));
  const archive = archives[0];
  const touched = [...open, ...archives.map(file => path.basename(path.dirname(file)).replace(/^\d{4}-\d{2}-\d{2}-/, ""))];
  if (item.change && touched.length && !touched.includes(item.change)) touched.unshift(item.change);
  if (touched.length > 1) return { conflict: touched.join(", ") };
  if (touched.length) item.change = touched[0];
  return { archive, state: states[0] };
}

function closedState(root, file, change, run, committed) {
  try {
    const target = path.join(root, file);
    if (!fs.lstatSync(target).isFile()) return null;
    const text = fs.readFileSync(target, "utf8");
    if (committed !== undefined && committed.replace(/\r\n/g, "\n") !== text.replace(/\r\n/g, "\n")) return null;
    const state = JSON.parse(text);
    if (state.status !== "closed" || state.change !== change || !state.closed_at || !validateState(state).ok ||
        file !== `${ARCHIVE_ROOT}/${archiveName(state)}/${STATE_FILE}` || delegatedAnswers(state).some(answer => answer.run !== run.id)) return null;
    requireResumable(state);
    return state;
  } catch {
    return null;
  }
}

// git diff HEAD omite los archivos nuevos. Usar solo nombres sin seguimiento
// que Git y el plan comparten, sin guardar contenido ni lanzar otro proceso.
function hashNewFiles(hash, root, status, paths) {
  const plan = new Set(paths.map(citePath));
  let bytes = 8 * 1024 * 1024;
  let files = 128;
  let complete = true;
  let skipSource = false;
  for (const [record] of status.matchAll(/[^\0]+/g)) {
    if (skipSource) {
      skipSource = false;
      continue;
    }
    skipSource = /^[RC]|^.[RC]/.test(record); // -z añade el nombre anterior.
    if (!record.startsWith("?? ")) continue;
    const file = record.slice(3);
    if (!plan.has(file)) continue;
    if (--files < 0) return false;
    try {
      const buffer = readNewFile(root, file, Math.min(bytes, 1024 * 1024));
      if (buffer) {
        bytes -= buffer.length;
        hash.update(`\0${file}\0${buffer.length}\0`).update(buffer);
      } else complete = false;
    } catch {
      complete = false;
    }
  }
  return complete;
}

function readNewFile(root, file, limit) {
  let full = root, stat;
  for (const part of file.split("/")) {
    full = path.join(full, part);
    stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) return null;
  }
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit) return null;
  const { O_RDONLY, O_NOFOLLOW = 0, O_NONBLOCK = 0 } = fs.constants;
  const fd = fs.openSync(full, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  try {
    const current = fs.fstatSync(fd);
    if (!current.isFile() || current.ino !== stat.ino || current.dev !== stat.dev || current.size !== stat.size) return null;
    const buffer = Buffer.alloc(stat.size + 1);
    return fs.readSync(fd, buffer) === stat.size ? buffer.subarray(0, stat.size) : null;
  } finally {
    fs.closeSync(fd);
  }
}

// Una lectura incompleta no acredita el avance de un turno interrumpido.
function fingerprint(root, git, change) {
  const hash = crypto.createHash("sha256");
  let paths = [];
  let failed = false;
  if (change) {
    try {
      const state = fs.readFileSync(path.join(root, CHANGE_ROOT, change, STATE_FILE));
      hash.update(state);
      paths = JSON.parse(state).plan?.paths || [];
    } catch {
      failed = true;
      hash.update("no-state");
    }
  }
  const reads = [git(["status", "-z", "--untracked-files=all"]), git(["diff", "--no-ext-diff", "HEAD"])];
  for (const read of reads) hash.update(read.stdout);
  if (paths.length && reads[0].status === 0) failed = !hashNewFiles(hash, root, reads[0].stdout, paths);
  return { hash: hash.digest("hex"), failed: failed || reads.some(read => read.status !== 0) };
}

function questionsOf(decision) {
  if (!decision) return [];
  if (Array.isArray(decision.questions)) return decision.questions.map(String);
  return decision.question ? [String(decision.question)] : [];
}

// The options of the questions of the decision that have them, as next gives
// them, the recommended one first (E1.158).
function optionsOf(decision) {
  const questions = new Set(questionsOf(decision));
  return (Array.isArray(decision?.options) ? decision.options : []).filter((entry) => questions.has(entry?.question) && Array.isArray(entry.options) && entry.options.length > 0);
}

// The questions of the decision without options: the run answers open-facts
// only once none is left.
function unoptioned(decision) {
  const optioned = new Set(optionsOf(decision).map((entry) => entry.question));
  return questionsOf(decision).filter((question) => !optioned.has(question));
}

function allOptioned(decision) {
  return questionsOf(decision).length > 0 && unoptioned(decision).length === 0;
}

// The lines of the questions of a block, each with the options it was asked
// with under it, the recommended one first, so the user knows what to name in
// resume --answer (E1.158).
function blockQuestions(block) {
  const offered = new Map((Array.isArray(block.options) ? block.options : []).map((entry) => [entry?.question, Array.isArray(entry?.options) ? entry.options : []]));
  return block.questions.flatMap((question) => [
    `  - ${question}`,
    ...(offered.get(question) || []).map(({ label, why }, at) => `      ${at === 0 ? "(recommended) " : ""}${label}: ${why.split("  •  ").join("\n        ")}`),
  ]);
}

/**
 * A settled permission block or alert may resume without an answer.
 */
function blockHints(block) {
  if (block.gate === "driver-review") return [
    "driver: check scope and the current IDD request before dispatch. Reconcile any existing request first.",
    "after independent review and any required validation: ospec auto resume",
  ];
  const answer = 'answer with: ospec auto resume --answer "<your answer>"';
  if (block.gate === "permission") return [
    "approve with: ospec auto resume --allow", `or ${answer}`,
    "or, only if all calls are unnecessary and any alert is resolved: ospec auto resume",
  ];
  if (block.gate === "alert") return [answer, "or, once the problem is solved: ospec auto resume"];
  return [answer];
}

function emitBlock(run, host, emit) {
  const { block } = run;
  const label = `item ${run.current + 1}/${run.items.length}`;
  emit(`${label} blocked at ${block.gate}${block.cause ? ` (${block.cause})` : ""}`);
  for (const line of blockQuestions(block)) emit(line);
  if (block.file) emit(`  each call in full: ${block.file}`);
  for (const hint of blockHints(block)) emit(`  ${hint}`);
  if (block.gate !== "driver-review" && block.session_id && host.resumeCommand) emit(`  or in the session: ${host.resumeCommand(block.session_id)}, then: ospec auto resume`);
}

// The calls ospec's guard stopped for the user in the turn, each once. A line
// counts only when the guard still answers its call with a critical ask, and
// with the guard's own reason, since the session can write that file too.
function verifiedRequests(root, lines) {
  const { criticalAskReason } = require("../hooks/pre-tool-use.js");
  const requests = new Map();
  for (const { tool, input } of lines) {
    const key = callKey(tool, input);
    if (requests.has(key)) continue;
    const reason = criticalAskReason({ tool_name: tool, tool_input: input }, { workspace: root });
    if (reason) requests.set(key, { tool, input, reason, sha256: key });
  }
  return [...requests.values()];
}

// A turn's calls that ospec's guard stopped for the user: the run blocks on
// them, once, with the session's alert of that turn as the cause, and the
// guard's record is cleared.
async function blockOnPermission(root, run, item, deps, alert = null) {
  const lines = permissionRequests(root, run.id);
  if (lines.length === 0) return null;
  clearPermissionRequests(root, run.id);
  const verified = verifiedRequests(root, lines);
  if (verified.length === 0) return null;
  // Each call in full, for the user to read before approving it.
  // Replaced by rename, so a link or FIFO the session left there is never
  // written through.
  const full = path.join(runDir(root, run.id), BLOCK_FILE);
  await writeFileAtomic(full, `${JSON.stringify(verified, null, 2)}\n`);
  const requests = verified.map(({ tool, input, reason, sha256 }) => ({ tool: visible(tool), subject: describeCall(tool, input), reason: visible(reason), sha256 }));
  beginWait(run, deps);
  run.status = "blocked";
  run.reason = "permission";
  run.block = { gate: "permission", questions: requests.map((request) => `${request.subject} (${request.reason})`), requests, file: path.relative(root, full).split(path.sep).join("/"), session_id: item.session_id, ...(alert ? { cause: shown(alert) } : {}) };
  await writeRun(root, run);
  emitBlock(run, deps.host, deps.onEvent);
  return run;
}

// An incomplete total stays unknown. Timings never enter a budget or a gate.
const validMs = (ms) => Number.isSafeInteger(ms) && ms >= 0;
const addMs = (a, b) => validMs(a) && validMs(b) && validMs(a + b) ? a + b : null;

function beginWait(run, deps) {
  if (run.timings) run.timings.wait_started_ms = deps.now().getTime();
}

// Project a live interval for status. Only a successful resume or stop
// replaces the stored totals with this snapshot, dropping the open interval.
function timingsAt(run, now = Date.now()) {
  const { initial_check_ms, turns_ms, wait_ms, wait_started_ms } = run.timings;
  const waiting = run.status === "blocked" || run.status === "paused";
  const elapsed = validMs(wait_started_ms) ? now - wait_started_ms : null;
  return {
    initial_check_ms: validMs(initial_check_ms) ? initial_check_ms : null,
    turns_ms: validMs(turns_ms) ? turns_ms : null,
    wait_ms: addMs(wait_ms, waiting ? elapsed : 0),
  };
}

async function stopWith(root, run, status, reason, emit, detail = null, reply = null) {
  run.status = status;
  run.reason = reason;
  if (detail) run.detail = detail;
  else delete run.detail;
  if (reply) run.reply = reply;
  await writeRun(root, run);
  const label = `item ${Math.min(run.current + 1, run.items.length)}/${run.items.length}`;
  emit(`run ${run.id} ${status} at ${label}: ${reason}${detail ? `: ${detail}` : ""}`);
  if (reply) emit(`  last reply: ${reply}`);
  const raise = { "max-turns": " --max-turns <n>", "max-cost": " --max-cost-usd <usd>", "max-tokens": " --max-tokens <n>", "max-credits": " --max-ai-credits <credits>" }[reason];
  if (status !== "done") emit(`  continue with: ospec auto resume${status === "failed" && raise ? raise : ""}`);
  return run;
}

const COMMIT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function commitHead(git, unbornBranch) {
  const head = git(["--no-replace-objects", "rev-parse", "--verify", "--quiet", "HEAD"]);
  if (unbornBranch && head.status === 1 &&
      git(["show-ref", "--verify", "--quiet", "refs/heads/" + unbornBranch]).status === 1) return null;
  if (head.status !== 0 || !COMMIT_ID.test(head.stdout.trim())) {
    throw new AutoError("git-failed", "git could not read HEAD", "check git status");
  }
  return head.stdout.trim();
}

function markClosed(run, item, commit, now) {
  delete item.committing;
  item.commit = commit;
  item.status = "closed";
  item.closed_at = now().toISOString();
  run.current += 1;
}

// La fusión de dos árboles conserva las entradas ya preparadas y rechaza
// conflictos. Bajo el bloqueo de Git solo publicamos un índice idéntico.
function advanceBranch(git, index, base, { branch, parent, tree }, commit) {
  const lock = index + ".lock";
  const conflict = { status: 1, stderr: "index differs from the verified close" };
  try {
    fs.closeSync(fs.openSync(lock, "wx"));
  } catch (error) {
    return { status: 1, stderr: error.message };
  }
  let published = false;
  try {
    const env = { GIT_INDEX_FILE: lock, GIT_NO_REPLACE_OBJECTS: "1" };
    if (fs.lstatSync(index, { throwIfNoEntry: false })?.isFile()) fs.copyFileSync(index, lock);
    else if (parent || fs.existsSync(index) || git(["read-tree", "--empty"], env).status !== 0) return conflict;
    if (git(["read-tree", "-i", "-m", base, tree], env).status !== 0) return conflict;
    const staged = git(["write-tree"], env);
    if (staged.status !== 0 || staged.stdout.trim() !== tree) return conflict;
    const result = git(["update-ref", "refs/heads/" + branch, commit, parent || ""]);
    if (result.status !== 0) return result;
    fs.renameSync(lock, index);
    published = true;
    return result;
  } finally {
    if (!published) fs.unlinkSync(lock);
  }
}

// Los hooks pueden cambiar el índice. Git crea el objeto con HEAD e índice
// privados y comparte configuración, hooks y objetos con el repositorio.
function publishTree(root, run, item, git, message) {
  const { parent, branch, tree } = item.committing;
  const paths = git(["rev-parse", "--path-format=absolute", "--git-common-dir", "--git-path", "index", "--git-dir", "--git-path", "hooks"]);
  const [common, index, dir, hooks, ...rest] = paths.stdout.split(/\r?\n/);
  if (paths.status !== 0 || rest.length !== 1 || rest[0] !== "" || ![common, index, dir, hooks].every(path.isAbsolute) ||
      ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply"].some(file => fs.existsSync(path.resolve(root, dir, file)))) {
    return { status: 1, stderr: "cannot isolate the commit in this repository state" };
  }
  const temp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "ospec-commit-"));
  try {
    fs.writeFileSync(path.join(temp, "commondir"), common + "\n");
    fs.writeFileSync(path.join(temp, "HEAD"), (parent || "ref: refs/worktree/first") + "\n");
    const local = args => git(args, { GIT_DIR: temp, GIT_WORK_TREE: root, GIT_INDEX_FILE: path.join(temp, "index"), GIT_NO_REPLACE_OBJECTS: "1" });
    const hookPath = local(["rev-parse", "--path-format=absolute", "--git-path", "hooks"]);
    if (hookPath.status !== 0 || hookPath.stdout.trimEnd() !== hooks) return { status: 1, stderr: "cannot preserve the repository hooks" };
    const base = parent || local(["write-tree"]).stdout.trim();
    if (!COMMIT_ID.test(base)) return { status: 1, stderr: "cannot establish the base tree" };
    const seeded = local(["read-tree", tree]);
    if (seeded.status !== 0) return seeded;
    const result = local(["commit", "-q", ...message]);
    if (result.status !== 0) return result;
    let commit;
    try {
      commit = confirmedCommit(root, run, item, local);
    } catch (error) {
      return { status: 1, stderr: error.message };
    }
    runBranch(git, run);
    if (commitHead(git, branch) !== parent || snapshotTree(root, { state: true }) !== tree) {
      return { status: 1, stderr: "working tree differs from the verified close" };
    }
    return advanceBranch(git, index, base, item.committing, commit);
  } finally {
    fs.rmSync(temp, { recursive: true });
  }
}

async function closeItem(root, run, item, label, archive, deps) {
  const state = closedState(root, archive, item.change, run);
  if (!state) return stopWith(root, run, "failed", "commit-failed", deps.onEvent, "expected the closed archive of this item");
  runBranch(deps.git, run);
  clearPermissionRequests(root, run.id);
  clearAlert(root, run.id);
  // The message the session recorded (E1.140), or the kind and the summary of the intent.
  const recorded = state.commit_message;
  const message = recorded?.subject
    ? ["-m", recorded.subject, ...(recorded.body ? ["-m", recorded.body] : [])]
    : ["-m", `${KIND_TYPES[state.intent.kind]}: ${state.intent.summary.replace(/\s+/g, " ").trim()}`];
  const failed = result => {
    const detail = (result.stderr || result.stdout).trim().split(/\r?\n/).slice(-5).join(" ") || "git commit failed";
    return stopWith(root, run, "failed", "commit-failed", deps.onEvent, detail);
  };
  const branch = runBranch(deps.git, run);
  const parent = commitHead(deps.git, branch);
  const tree = readCloseTree(root, run, archive, parent);
  if (typeof tree !== "string" || !COMMIT_ID.test(tree) || snapshotTree(root, { state: true }) !== tree) {
    return failed({ stderr: "missing or mismatched verified close tree" });
  }
  item.committing = { branch, parent, tree, archive };
  await writeRun(root, run);
  const committed = publishTree(root, run, item, deps.git, message);
  runBranch(deps.git, run);
  if (committed.status !== 0) {
    // Solo un rechazo confirmado permite reintentar el commit al reanudar.
    if (committed.status == null || commitHead(deps.git, branch) !== parent) {
      throw new AutoError("git-failed", "cannot confirm the outcome of git commit", "inspect HEAD before resuming");
    }
    delete item.committing;
    return failed(committed);
  }
  markClosed(run, item, confirmedCommit(root, run, item, deps.git), deps.now);
  await writeRun(root, run);
  deps.onEvent(`${label} closed: ${item.change} (${item.turns} turns, ${spent(run, item)})${item.commit ? `, commit ${item.commit.slice(0, 7)}` : ""}`);
  return null;
}

// One turn of the item's session, killed when the user asks the run to stop.
// It carries the run's mark for ospec's guard and the hashes of the calls the
// user approved for this turn alone.
async function hostTurn(root, run, item, message, deps, approvals) {
  const controller = new AbortController();
  const poll = setInterval(() => {
    if (stopRequested(root, run.id)) controller.abort();
  }, STOP_POLL_MS);
  try {
    const transcriptPath = path.join(runDir(root, run.id), `item-${run.current + 1}-turn-${String(item.turns).padStart(2, "0")}.jsonl`);
    // What is left of the run's cap, for a host that caps its own turn.
    const budgetUsd = run.limits.max_cost_usd !== undefined ? Math.max(0, run.limits.max_cost_usd - runCost(run)) : null;
    const budgetCredits = run.limits.max_ai_credits !== undefined ? Math.max(0, run.limits.max_ai_credits - runCredits(run)) : null;
    const vars = { [SESSION_ENV]: path.resolve(runDir(root, run.id)), ...(approvals.length > 0 ? { [ALLOW_ENV]: approvals.join(",") } : {}) };
    return await deps.host.turn({ cwd: root, prompt: message, sessionId: item.session_id, transcriptPath, signal: controller.signal, budgetUsd, budgetCredits, vars });
  } finally {
    clearInterval(poll);
  }
}

// Drives the current item until its change is closed (null) or the run stops
// (the run, with its status). `approvals` hold for the first turn only. A
// message is the user's text, sent as it is, or the conductor's, written when
// it is sent.
async function driveItem(root, run, item, label, deps, firstMessage, approvals = []) {
  const emit = deps.onEvent;
  let message = firstMessage;
  let errors = 0;
  let stalls = 0;
  let previous = fingerprint(root, deps.git, item.change).hash;
  // The questions of each open-facts already given a turn to take their options.
  const optionTurns = new Set();

  if (message === null || message === settledPermission) {
    const { archive, conflict } = await observe(root, deps.git, item);
    if (conflict) return stopWith(root, run, "failed", "several-changes", emit, conflict);
    if (archive) return closeItem(root, run, item, label, archive, deps);
    // A new session starts from the item's brief.
    message ??= item.session_id ? own(CONTINUE(run)) : brief;
  }

  for (;;) {
    if (stopRequested(root, run.id)) {
      clearStop(root, run.id);
      return stopWith(root, run, "stopped", "stop-requested", emit);
    }
    if (item.turns >= run.limits.max_turns) return stopWith(root, run, "failed", "max-turns", emit, `${item.turns} turns`);
    if (run.limits.max_cost_usd !== undefined && runCost(run) >= run.limits.max_cost_usd) return stopWith(root, run, "failed", "max-cost", emit, money(runCost(run)));
    if (run.limits.max_tokens !== undefined && runTokens(run) >= run.limits.max_tokens) return stopWith(root, run, "failed", "max-tokens", emit, spent(run));
    if (run.limits.max_ai_credits !== undefined && runCredits(run) >= run.limits.max_ai_credits) return stopWith(root, run, "failed", "max-credits", emit, spent(run));

    const prompt = typeof message === "function" ? message(run, item) : message;
    // What a turn cut at a time limit has to change to count as progress.
    const before = fingerprint(root, deps.git, item.change);
    item.turns += 1;
    const turn = await hostTurn(root, run, item, prompt, deps, approvals);
    if (run.timings) run.timings.turns_ms = addMs(run.timings.turns_ms, turn.wall_ms);
    approvals = [];
    item.session_id = turn.session_id || item.session_id;
    // A resumed session reports its cost so far, not the turn's; tokens come
    // per turn, or as the session's total so far.
    item.cost_usd = Math.max(item.cost_usd || 0, Number(turn.cost_usd) || 0);
    if (run.spend === "tokens") {
      item.tokens = turn.session_tokens !== undefined ? Math.max(item.tokens || 0, Number(turn.session_tokens) || 0) : (item.tokens || 0) + (Number(turn.tokens) || 0);
    }
    // AI credits come as the session's total so far.
    if (run.spend === "credits") item.credits = Math.max(item.credits || 0, Number(turn.session_credits) || 0);
    await writeRun(root, run);
    // The session's last alert of the turn, read once.
    const alert = takeAlert(root, run.id);

    if (turn.aborted || stopRequested(root, run.id)) {
      clearStop(root, run.id);
      return stopWith(root, run, "stopped", "stop-requested", emit);
    }
    // A host whose end-of-turn hook does not run headless: the conductor saw
    // the session's process end, which is the turn end that hook would count.
    if (deps.host.countsTurnEnds === false) await countTurnEnd(turnsRoot(root));

    // The disk decides, whatever the turn said.
    const { archive, conflict } = await observe(root, deps.git, item);
    if (conflict) return stopWith(root, run, "failed", "several-changes", emit, conflict);
    if (archive) return closeItem(root, run, item, label, archive, deps);
    const blocked = await blockOnPermission(root, run, item, deps, alert);
    if (blocked) return blocked;
    if (alert) {
      beginWait(run, deps);
      run.status = "blocked";
      run.reason = "alert";
      run.block = { gate: "alert", questions: [shown(alert)], session_id: item.session_id };
      await writeRun(root, run);
      emitBlock(run, deps.host, emit);
      return run;
    }

    if (turn.quota_exhausted) {
      beginWait(run, deps);
      return stopWith(root, run, "paused", "host-quota", emit, turn.error || null);
    }
    if (turn.budget_exhausted) return stopWith(root, run, "failed", "max-cost", emit, money(runCost(run)));
    if (turn.is_error) {
      // A turn cut at a time limit after it moved the change or the tree on
      // counts as a turn without error; its session still hears it was cut.
      // A tree git could not read whole, before or after, proves nothing.
      const after = turn.timed_out === true && item.session_id ? fingerprint(root, deps.git, item.change) : before;
      if (!before.failed && !after.failed && after.hash !== before.hash) {
        errors = 0;
        stalls = 0;
        previous = after.hash;
        emit(`${label}: turn ${item.turns} cut off with progress, not counted as a host error${turn.error ? `: ${turn.error}` : ""}`);
        message = own(afterError(true, item.change));
        continue;
      }
      errors += 1;
      if (errors >= 2 || !item.session_id) return stopWith(root, run, "failed", "host-error", emit, turn.error || null);
      message = own(afterError(turn.timed_out === true, item.change));
      continue;
    }
    errors = 0;

    if (item.change) {
      const result = deps.ospec(["next", "--change", item.change]);
      const next = result.json;
      const step = next?.next_step;
      const ready = step?.action === "close" || (step?.action === "satisfy-obligation" &&
        step.obligation === "living-doc" && step.command === `ospec close --change ${item.change}`);
      if (run.host === "codex" && result.code === 0 && ready) {
        try {
          runBranch(deps.git, run);
          requireGitWrites(deps.git);
        } catch (error) {
          return stopWith(root, run, "failed", error.code, emit, error.message);
        }
        const closed = deps.ospec(["close", "--change", item.change]);
        if (closed.code !== 0) return stopWith(root, run, "failed", "close-failed", emit, closed.json?.error?.message || closed.stderr);
        const observed = await observe(root, deps.git, item);
        if (observed.conflict || !observed.archive) return stopWith(root, run, "failed", "close-failed", emit, observed.conflict || "missing archive");
        return closeItem(root, run, item, label, observed.archive, deps);
      }
      if (step?.action === "paused") {
        return stopWith(root, run, "stopped", "change-paused", emit, `${item.change} is paused; resume it with ospec resume --change ${item.change}`);
      }
      if (run.driver_review && step?.action === "satisfy-obligation" && step.obligation === "trust-review") {
        beginWait(run, deps);
        run.status = "blocked";
        run.reason = "driver-review";
        run.block = {
          gate: "driver-review", session_id: item.session_id,
          questions: ["Independent review belongs to the original conversation. Check the batch scope and host permissions."],
        };
        await writeRun(root, run);
        emitBlock(run, deps.host, emit);
        return run;
      }
      if (step?.action === "resolve-gate") {
        const decision = next.pending_decision;
        let cause = null;
        if (step.gate === "open-facts" && allOptioned(decision)) {
          const answered = deps.ospec(["record", "gate", "--change", item.change, "--gate", "open-facts", "--resolve", "--source", "delegated"], { run: run.id });
          if (answered.code === 0) {
            item.delegated = (item.delegated || 0) + 1;
            await writeRun(root, run);
            for (const line of blockQuestions(decision)) emit(line);
            emit(`${label}: open-facts answered with the recommended options`);
            message = own(DELEGATED(run));
            stalls = 0;
            previous = fingerprint(root, deps.git, item.change).hash;
            continue;
          }
          cause = answered.json?.error?.message || "the delegated answer was refused";
        } else if (step.gate === "open-facts") {
          // Asked without options, as v2.214.0 asked it: one turn to give
          // them, then the run answers or stops (E1.159).
          const asked = JSON.stringify(questionsOf(decision));
          if (!optionTurns.has(asked)) {
            optionTurns.add(asked);
            emit(`${label}: open-facts has questions without options, so the session gets a turn to give them`);
            message = own(optionsTurn(unoptioned(decision).length, step.how || `run ospec next --change ${item.change}`));
            stalls = 0;
            previous = fingerprint(root, deps.git, item.change).hash;
            continue;
          }
          cause = "a question has no options";
        }
        beginWait(run, deps);
        run.status = "blocked";
        run.reason = "gate";
        const options = optionsOf(decision);
        run.block = { gate: step.gate, questions: questionsOf(decision), ...(options.length > 0 ? { options } : {}), session_id: item.session_id, ...(cause ? { cause } : {}) };
        await writeRun(root, run);
        emitBlock(run, deps.host, emit);
        return run;
      }
    }

    const current = fingerprint(root, deps.git, item.change).hash;
    stalls = current === previous ? stalls + 1 : 0;
    previous = current;
    if (stalls >= 2) {
      const reply = String(turn.final_text || "").trim() ? shown(turn.final_text, { last: true }) : null;
      return stopWith(root, run, "failed", "no-progress", emit, "two turns in a row changed neither the change nor the tree", reply);
    }
    message = own(CONTINUE(run));
  }
}

// Before an item: nothing left from the previous one.
async function itemRefusal(root, git) {
  const open = await openChanges(root);
  if (open.length > 0) return { reason: "open-change", detail: open.map((state) => state.change).join(", ") };
  if (treeStatus(git).length > 0) return { reason: "dirty-tree", detail: "commit or stash what is not part of the run" };
  return null;
}

async function drive(root, run, deps, firstMessage = null, approvals = []) {
  let message = firstMessage;
  while (run.current < run.items.length) {
    const item = run.items[run.current];
    const label = `item ${run.current + 1}/${run.items.length}`;
    if (item.status === "pending") {
      const refusal = await itemRefusal(root, deps.git);
      if (refusal) return stopWith(root, run, "failed", refusal.reason, deps.onEvent, refusal.detail);
      Object.assign(item, { status: "running", started_at: deps.now().toISOString() });
      await writeRun(root, run);
      deps.onEvent(`${label} started: ${clip(item.text)}`);
      message = brief;
    }
    const stopped = await driveItem(root, run, item, label, deps, message, approvals);
    if (stopped) return stopped;
    message = null;
    approvals = [];
  }
  run.status = "done";
  run.reason = null;
  await writeRun(root, run);
  deps.onEvent(`run ${run.id} done: ${run.items.length} ${run.items.length === 1 ? "item" : "items"} closed (${spent(run)})`);
  return run;
}

// A host whose ospec guard may not apply the run's permission policy checks it
// before the run goes on (E1.111): a run never starts without it.
function requireHost(deps, root) {
  try {
    deps.host.resolve(root);
  } catch (error) {
    throw new AutoError("host-not-found", `the ${deps.host.name} host cannot run: ${error.message}`, "install it and sign in, then run again");
  }
  const refusal = deps.host.guardRefusal ? deps.host.guardRefusal(root) : null;
  if (refusal) throw new AutoError("host-guard", `ospec's guard in ${deps.host.name} does not stop a critical call for the user: ${refusal.reason}`, refusal.fix);
}

// The cost cap takes a host that reports its cost, the token cap one that
// reports no cost and the AI-credit cap one that reports AI credits.
function limitsFrom({ maxTurns, maxCostUsd, maxTokens, maxAiCredits }, base, host) {
  const limits = { ...base };
  if (maxTurns !== undefined) {
    if (!Number.isSafeInteger(maxTurns) || maxTurns < 1) throw new AutoError("invalid-limit", `--max-turns must be a whole number of turns from 1, got ${maxTurns}`);
    limits.max_turns = maxTurns;
  }
  const kind = spendOf(host);
  const takes = (cap) => {
    if (cap !== kind) throw new AutoError("invalid-limit", `${host.name} ${CAPS[kind].reports}: cap the run with ${CAPS[kind].flag}`);
  };
  if (maxCostUsd !== undefined) {
    takes("cost");
    if (!Number.isFinite(maxCostUsd) || maxCostUsd <= 0) throw new AutoError("invalid-limit", `--max-cost-usd must be a positive amount, got ${maxCostUsd}`);
    limits.max_cost_usd = maxCostUsd;
  }
  if (maxTokens !== undefined) {
    takes("tokens");
    if (!Number.isSafeInteger(maxTokens) || maxTokens < 1) throw new AutoError("invalid-limit", `--max-tokens must be a whole number from 1, got ${maxTokens}`);
    limits.max_tokens = maxTokens;
  }
  if (maxAiCredits !== undefined) {
    takes("credits");
    if (!Number.isFinite(maxAiCredits) || maxAiCredits <= 0) throw new AutoError("invalid-limit", `--max-ai-credits must be a positive number of AI credits, got ${maxAiCredits}`);
    limits.max_ai_credits = maxAiCredits;
  }
  return limits;
}

// --effort takes a level of the host's own list; a host without one, as
// Cursor and OpenCode, whose model names carry the effort, takes none.
function refuseEffort(effort, host) {
  if (effort === null) return;
  if (!host.efforts) throw new AutoError("invalid-effort", `${host.name} takes no --effort: the name of its model carries the effort`, "leave --effort out and name the model with the effort you want in --model");
  if (!host.efforts.includes(effort)) throw new AutoError("invalid-effort", `${host.name} takes --effort ${host.efforts.join(", ")}, got ${JSON.stringify(effort)}`, `pass one of ${host.efforts.join(", ")}, or leave --effort out`);
}

function refuseHost(name) {
  const reason = unavailableReason(name);
  if (reason) throw new AutoError("host-unavailable", `ospec auto cannot drive ${JSON.stringify(name)}: ${reason}`);
}

function refuseActive(run) {
  throw new AutoError("run-active", `the automatic run ${run.id} is ${run.status}: one run at a time per repository`, run.status === "running" ? `stop it with ospec auto stop --run ${run.id}` : `continue it with ospec auto resume --run ${run.id}, or stop it with ospec auto stop --run ${run.id}`);
}

function runBranch(git, run) {
  const current = git(["branch", "--show-current"]);
  if (current.status !== 0) throw new AutoError("git-failed", "git could not read the branch", "check git status");
  const branch = current.stdout.trim();
  if (!branch) throw new AutoError("detached-head", "HEAD is detached: the run commits each change on a branch", "switch to a branch first: git switch -c <type>/<name>");
  if (run && branch !== run.branch) throw new AutoError("base-changed", "the branch differs from the run's", "return to the run's branch before resuming");
  if (defaultBranches(git).includes(branch)) throw new AutoError("default-branch", `${branch} is the default branch: the run commits each change, and never there`, "create a branch for the run first: git switch -c <type>/<name>");
  return branch;
}

// A readable checkout can still have a read-only Git directory. Probe the
// actual worktree paths without touching the index, refs or any Git objects.
function requireGitWrites(git) {
  const result = git(["rev-parse", "--path-format=absolute", "--git-path", "objects", "--git-path", "index", "--git-path", "refs"]);
  const paths = lines(result.stdout);
  try {
    if (result.status !== 0 || paths.length !== 3 || !paths.every(path.isAbsolute)) throw new Error("cannot locate Git paths");
    const [objects, index, refs] = paths;
    for (const dir of new Set([objects, path.dirname(index), refs])) {
      fs.rmdirSync(fs.mkdtempSync(path.join(dir, "ospec-probe-")));
    }
  } catch (error) {
    throw new AutoError("git-failed", `Codex conductor needs writable Git metadata: ${error.message}`, "run the conductor in the main session with host permission");
  }
}

async function startBase(root, deps) {
  const active = activeRun(root, deps.alive);
  if (active) refuseActive(active);
  const open = await openChanges(root);
  if (open.length > 0) throw new AutoError("open-change", `IDD change ${open.map((state) => state.change).join(", ")} is open: a run starts with none`, "close or abandon it first");
  const branch = runBranch(deps.git);
  const refs = deps.git(["rev-parse", "HEAD", "HEAD^{tree}"]);
  const unborn = refs.status === 128 &&
    deps.git(["show-ref", "--verify", "--quiet", "refs/heads/" + branch]).status === 1 &&
    deps.git(["rev-parse", "--verify", "--quiet", "HEAD"]).status === 1;
  const [head, tree, ...extra] = unborn ? [null, null] : lines(refs.stdout);
  if (!unborn && (refs.status !== 0 || !head || !tree || extra.length)) throw new AutoError("git-failed", "git could not read HEAD and its tree", "check git status");
  const dirty = treeStatus(deps.git);
  if (dirty.length > 0) throw new AutoError("dirty-tree", `the working tree has ${dirty.length} uncommitted ${dirty.length === 1 ? "path" : "paths"}: each change of the run starts clean`, "commit or stash them first");
  return { branch, head, tree };
}

/**
 * Starts a run of `items` on `host` and drives it until it is done or stops.
 * `deps.host` is the host adapter (auto-hosts.js), created with the run's
 * model, effort and time limits of a turn, which the run keeps for resume;
 * the other deps default to the real git, ospec, checks and clock.
 */
async function startRun({ root, items, host, driverReview = false, model = null, effort = null, turnIdleMinutes = null, turnMaxMinutes = null, maxTurns, maxCostUsd, maxTokens, maxAiCredits, deps: given = {} }) {
  const deps = dependencies(root, given);
  refuseHost(host);
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) throw new AutoError("invalid-items", `a run takes 1 to ${MAX_ITEMS} items, got ${items?.length ?? 0}`);
  const blank = items.findIndex((text) => typeof text !== "string" || text.trim() === "");
  if (blank !== -1) throw new AutoError("invalid-items", `item ${blank + 1} is empty: each --item is the request of one change`);
  const limits = limitsFrom({ maxTurns, maxCostUsd, maxTokens, maxAiCredits }, DEFAULT_LIMITS, deps.host);
  refuseEffort(effort, deps.host);
  const kind = spendOf(deps.host);
  const active = activeRun(root, deps.alive);
  if (active) refuseActive(active);
  const create = (created, branch) => ({
    schema: RUN_SCHEMA,
    id: newRunId(created),
    ...(driverReview === true ? { driver_review: true } : {}),
    host,
    model,
    effort,
    // Only those given: a run without them takes its host's.
    ...(turnIdleMinutes != null ? { turn_idle_minutes: turnIdleMinutes } : {}),
    ...(turnMaxMinutes != null ? { turn_max_minutes: turnMaxMinutes } : {}),
    branch,
    limits,
    spend: kind,
    status: "running",
    reason: null,
    pid: deps.pid,
    created_at: created.toISOString(),
    current: 0,
    items: items.map((text) => ({ text, status: "pending", change: null, session_id: null, turns: 0, cost_usd: 0, ...(kind === "cost" ? {} : { [kind]: 0 }), delegated: 0, commit: null })),
  });
  const run = await exclusive(root, deps, "starting", async pending => {
    const base = await startBase(root, deps);
    if (host === "codex") requireGitWrites(deps.git);
    requireHost(deps, root);
    checkPending(pending);
    const checkStart = deps.now().getTime();
    const failing = await deps.failingCheck(base, deps, pending);
    const elapsed = deps.now().getTime() - checkStart;
    checkPending(pending);
    if (failing) throw new AutoError("checks-failing", `check ${failing.name} fails on HEAD (${failing.command}): the run starts from green checks`, "fix it first, as its own change");
    requireHost(deps, root);
    const { branch, head, tree } = await startBase(root, deps);
    if (branch !== base.branch || head !== base.head || tree !== base.tree) {
      throw new AutoError("base-changed", "the branch or HEAD changed during checks", "check git status and start again");
    }
    const candidate = create(deps.now(), branch);
    candidate.timings = { initial_check_ms: validMs(elapsed) ? elapsed : null, turns_ms: 0, wait_ms: 0 };
    deps.verifyOwner?.();
    admit(root, pending, candidate);
    return candidate;
  });
  const cap = limits.max_tokens !== undefined ? `and ${tokenCount(limits.max_tokens)} tokens` : limits.max_cost_usd !== undefined ? `and ${money(limits.max_cost_usd)}` : limits.max_ai_credits !== undefined ? `and ${creditCount(limits.max_ai_credits)}` : "with no spending cap";
  // A host that reviews actions only on some accounts says so in its own words.
  const review = deps.host.reviewsActions ? "" : `; ${deps.host.reviewNote || `${host} runs every action its configuration does not deny, without review`}`;
  deps.onEvent(`run ${run.id} started: ${items.length} ${items.length === 1 ? "item" : "items"} on ${host} (at most ${limits.max_turns} turns per item ${cap}${review})`);
  return drive(root, run, deps);
}

function invalidCursor(run) {
  throw new AutoError("run-invalid", `cannot confirm the cursor of run ${run.id}`, "inspect the run and its archived change before resuming");
}

function confirmedCommit(root, run, item, git) {
  const commit = commitHead(git);
  const intent = item.committing;
  if (intent !== undefined) {
    if (!intent || intent.branch !== run.branch || typeof intent.tree !== "string" || !COMMIT_ID.test(intent.tree) ||
        !(intent.parent === null || (typeof intent.parent === "string" && COMMIT_ID.test(intent.parent)))) invalidCursor(run);
    // Los padres del objeto original, incluso con historial superficial o reemplazos.
    const raw = git(["--no-replace-objects", "cat-file", "commit", commit]);
    if (raw.status !== 0) invalidCursor(run);
    const headers = raw.stdout.split("\n\n", 1)[0].split("\n");
    const parents = headers.filter(line => line.startsWith("parent "));
    if (headers[0] !== "tree " + intent.tree || parents.join("\n") !== (intent.parent ? "parent " + intent.parent : "")) {
      throw new AutoError("base-changed", "HEAD differs from the intended tree or parents", "inspect the run's branch and commit");
    }
  } else if (commit !== item.commit) {
    throw new AutoError("base-changed", "HEAD is not the commit of the closed item", "check the run's branch and commit");
  }
  const range = intent?.parent ? [intent.parent, commit] : ["--root", commit];
  const added = git(["--no-replace-objects", "diff-tree", "--no-commit-id", "-r", "--no-renames", "--diff-filter=A", "--name-only", "-z", ...range, "--", ARCHIVE_ROOT]);
  if (added.status !== 0) invalidCursor(run);
  const states = added.stdout.split("\0").filter(file => file.endsWith(`/${STATE_FILE}`));
  const [file] = states;
  if (states.length !== 1 || (intent && file !== intent.archive)) invalidCursor(run);
  const blob = git(["--no-replace-objects", "cat-file", "blob", `${commit}:${file}`]);
  if (blob.status !== 0 || !closedState(root, file, item.change, run, blob.stdout)) invalidCursor(run);
  return commit;
}

// Older conductors could die after saving closed but before moving current.
async function reconcileCursor(root, run, { git, now }) {
  const invalid = () => invalidCursor(run);
  const current = run.items[run.current];
  const behind = current?.status === "closed";
  const next = behind ? run.current + 1 : run.current;
  for (const [i, item] of run.items.entries()) {
    if (item.committing !== undefined && (i !== run.current || item.status !== "running" || !item.change)) invalid();
    if (i < next) {
      if (item.status !== "closed" || !item.change || !item.commit) invalid();
    } else {
      if (item.commit != null || item.closed_at != null) invalid();
      if (i === next && !behind && item.status === "running") continue;
      if (item.status !== "pending" || item.session_id != null || item.change != null || item.turns !== 0) invalid();
    }
  }
  const committing = current?.committing !== undefined;
  if (!committing && !behind && (current?.status === "running" || next === 0 || (current && run.status !== "running"))) return;
  if (run.status !== "running" || run.block || run.reason || !Number.isSafeInteger(run.pid) || run.pid <= 0) invalid();
  const item = committing ? current : run.items[next - 1];
  if (!committing && (typeof item.commit !== "string" || !COMMIT_ID.test(item.commit) || !CLOSE_TIME.test(item.closed_at))) invalid();
  if (treeStatus(args => git(["--no-optional-locks", "--no-replace-objects", ...args])).length) throw new AutoError("dirty-tree", "uncommitted paths prevent confirming the closed item");
  if ((await openChanges(root)).length) throw new AutoError("open-change", "an open change prevents confirming the closed item");
  const commit = confirmedCommit(root, run, item, git);
  if (committing) markClosed(run, item, commit, now);
  else run.current = next;
}

/**
 * Continues a run that stopped, with the user's answer to its block when
 * given. At a permission block, `allow` approves exactly the calls it stopped
 * for, for the next turn alone, and an answer without it declines them.
 */
async function resumeRun(options) {
  const { root } = options;
  const deps = dependencies(root, options.deps);
  const { run, message, approvals } = await exclusive(root, deps, "resuming", () => prepareResume(options, deps));
  deps.onEvent(`run ${run.id} resumed at item ${Math.min(run.current + 1, run.items.length)}/${run.items.length}`);
  return drive(root, run, deps, message, approvals);
}

async function prepareResume({ root, id, answer, allow = false, maxTurns, maxCostUsd, maxTokens, maxAiCredits }, deps) {
  const run = selectRun(root, id);
  if (run.status === "done") throw new AutoError("run-done", `the automatic run ${run.id} is done: every item is closed`, "start a new one with ospec auto start");
  refuseHost(run.host);
  if (run.status === "running" && !isStale(run, deps.alive)) refuseActive(run);
  const other = activeRun(root, deps.alive);
  if (other && other.id !== run.id) refuseActive(other);
  run.limits = limitsFrom({ maxTurns, maxCostUsd, maxTokens, maxAiCredits }, run.limits, deps.host);
  const item = run.items[run.current];
  const requests = run.status === "blocked" && run.block?.gate === "permission" && Array.isArray(run.block.requests) && run.block.requests.length > 0 && run.block.requests.every((request) => /^[0-9a-f]{64}$/.test(String(request?.sha256))) ? run.block.requests : null;
  if (allow && !requests) throw new AutoError("invalid-allow", `--allow approves the calls a run stopped for, and run ${run.id} is ${run.status}${run.block ? ` at ${run.block.gate}` : ""}`, "resume without --allow");
  if (run.driver_review && run.block?.gate === "driver-review") {
    if (answer !== undefined) throw new AutoError("invalid-answer", "a reply cannot substitute for an independent review", "complete the review in the driving session");
    const { archive, conflict, state } = await observe(root, deps.git, item);
    if (conflict || (!archive && !state?.obligations.some(o => o.id === "trust-review" && o.status === "satisfied"))) {
      throw new AutoError("still-blocked", "independent review is still pending", "check ospec next in the driving session");
    }
  }
  if (answer !== undefined || allow) {
    if (answer !== undefined && (typeof answer !== "string" || answer.trim() === "")) throw new AutoError("invalid-answer", "--answer is the user's answer: it cannot be empty");
    if (!item || item.status !== "running" || item.committing !== undefined || !item.session_id) throw new AutoError("invalid-answer", `item ${run.current + 1} of ${run.id} has no session to answer in`, `resume without ${allow ? "--allow" : "--answer"}`);
  }
  runBranch(deps.git, run);
  deps.verifyOwner?.();
  if (run.host === "codex") requireGitWrites(deps.git);
  await reconcileCursor(root, run, deps);
  if (answer === undefined && !allow && run.status === "blocked" && item?.change) {
    const step = deps.ospec(["next", "--change", item.change]).json?.next_step;
    if (step?.action === "resolve-gate") {
      throw new AutoError("still-blocked", `gate ${step.gate} of ${item.change} is still open: the run waits for the user's answer`, `answer with ospec auto resume --answer "<your answer>"${item.session_id && deps.host.resumeCommand ? `, or in the session: ${deps.host.resumeCommand(item.session_id)}` : ""}`);
    }
  }
  requireHost(deps, root);
  let message = answer === undefined ? null : answer;
  let approvals = [];
  if (requests && allow) {
    message = own(approvedMessage(run, requests, answer));
    approvals = requests.map((request) => request.sha256);
  } else if (requests && answer !== undefined) {
    message = own(declinedMessage(requests, answer));
  } else if (requests) {
    message = settledPermission;
  }
  if (run.timings) run.timings = timingsAt(run, deps.now().getTime());
  run.status = "running";
  run.reason = null;
  delete run.block;
  delete run.detail;
  delete run.reply;
  run.pid = deps.pid;
  deps.verifyOwner?.();
  clearStop(root, run.id);
  await writeRun(root, run);
  return { run, message, approvals };
}

/**
 * Stops the run: a running conductor ends its turn in progress and stops; a
 * run waiting for the user, or one whose conductor is gone, stops at once.
 */
async function stopRun(options) {
  const { root, id, deps: given = {} } = options;
  const { alive } = dependencies(root, given);
  const pending = reservation(root, id, alive);
  if (pending && pending.status !== "interrupted") {
    const stopped = stopReservation(root, pending.id, () => true);
    if (stopped) return stopped;
  }
  if (!pending || pending.status !== "interrupted") {
    const run = selectRun(root, id);
    if (run.status === "running" && !isStale(run, alive)) {
      requestStop(root, run.id);
      return { run, stopping: true };
    }
    return repositoryRun({ ...options, id: run.id }, stopInactive);
  }
  return repositoryRun({ ...options, id: pending.id }, stopInactive);
}

async function stopInactive({ root, id, deps: given = {} }) {
  const deps = dependencies(root, given);
  const pending = stopReservation(root, id, deps.alive);
  if (pending) return pending;
  const run = selectRun(root, id);
  if (run.status === "running" && !isStale(run, deps.alive)) {
    requestStop(root, run.id);
    return { run, stopping: true };
  }
  if (!["running", "blocked", "paused"].includes(run.status)) throw new AutoError("run-not-active", `the automatic run ${run.id} is ${run.status}: there is nothing to stop`);
  if (run.timings) run.timings = timingsAt(run, deps.now().getTime());
  run.status = "stopped";
  run.reason = "stop-requested";
  await writeRun(root, run);
  return { run, stopping: false };
}

module.exports = { DEFAULT_LIMITS, allOptioned, blockHints, blockQuestions, brief, defaultBranches, runCost, runCredits, runTokens, spent, stopRun,
  timingsAt,
  resumeRun: options => repositoryRun(options, resumeRun),
  startRun: options => repositoryRun(options, startRun),
};
