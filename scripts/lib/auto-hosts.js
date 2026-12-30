"use strict";

// The hosts an automatic run drives (E1.108, E1.110, REQ-idd-031): one
// headless turn at a time, a new session per item, resumed by its id within
// it. The session runs with the user's own configuration and the host's ospec
// install, in the host's permission mode that reviews each action where it has
// one, and never sees OSPEC_AUTO_RUN: only the conductor's own call to ospec
// carries it (ADR 0013). Each turn carries instead the marks of the run's
// permission policy (scripts/lib/auto-permission.js), which only make ospec's
// guard stricter. A host is listed in HOSTS once a run closed a change on it
// live; any other names why it cannot run. A host whose CLI takes an effort
// lists its levels in `efforts`, read from its entry in model-vocabulary.js,
// and each turn carries the run's effort.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");

const { REQUESTS_FILE, SESSION_ENV } = require("./auto-permission.js");
const { resolveBinFromPath, isWindowsInteropPath } = require("./claude-bin.js");
const { claudeGuardRefusal } = require("./claude-guard.js");
const { resolveClaudeExecutable, runProcess, summarizeTurn } = require("./headless-session.js");
const { modelVocabulary } = require("./model-vocabulary.js");

const HOSTS = Object.freeze(["claude", "cursor", "opencode", "codex", "github-copilot", "antigravity"]);
const UNAVAILABLE = Object.freeze({
  vscode: "VS Code has no headless mode: its agent runs only inside the editor",
});
const MINUTE_MS = 60 * 1000;
// The time limits of a turn: TURN_LIMIT_MS on every host, and TURN_IDLE_MS
// without output only where the transcript shows the work of a running agent
// or command as it goes, as Claude Code's stream-json does every 30 seconds:
// elsewhere a subagent's long work reads as silence.
const TURN_IDLE_MS = 15 * MINUTE_MS;
const TURN_LIMIT_MS = 240 * MINUTE_MS;
// What the session that launched the conductor leaves in the environment: the
// markers of a running Claude Code session, which a nested `claude -p` would
// take as its own, and the run's mark, which only the conductor's call holds.
const SESSION_MARKERS = Object.freeze([
  /^CLAUDECODE$/,
  /^CLAUDE_PID$/,
  /^CLAUDE_EFFORT$/,
  /^CLAUDE_CODE_(ENTRYPOINT|SESSION_ID|CHILD_SESSION|SESSION_ATTENDED|MESSAGING_SOCKET|MESSAGING_TOKEN|EXECPATH|CHILD_NOTES_DIR)$/,
  /^OSPEC_AUTO_(RUN|SESSION|ALLOW)$/,
]);

/** The session's environment: `baseEnv` without those markers, plus the turn's own `vars`. */
function sessionEnv(baseEnv, vars = {}) {
  return { ...Object.fromEntries(Object.entries(baseEnv).filter(([key]) => !SESSION_MARKERS.some((pattern) => pattern.test(key)))), ...vars };
}

// A critical call a host's guard check hands to ospec's guard, which never runs it.
const PROBE_COMMAND = "rm -rf ospec-auto-guard-probe";

/**
 * True when `denies(marks)`, ospec's guard of a host run on PROBE_COMMAND in
 * a turn marked with `marks`, whose directory is a temporary one, denies the
 * call and leaves its request there, as the guard of the run's permission
 * policy does (REQ-hooks-035).
 */
function stopsProbe(denies, matches = (request) => request.input.command === PROBE_COMMAND) {
  const session = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-guard-"));
  try {
    if (!denies({ [SESSION_ENV]: session })) return false;
    const requests = path.join(session, REQUESTS_FILE);
    if (!fs.lstatSync(requests, { throwIfNoEntry: false })?.isFile()) return false;
    const { O_RDONLY, O_NOFOLLOW = 0, O_NONBLOCK = 0 } = fs.constants;
    const fd = fs.openSync(requests, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
    let text;
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024) return false;
      text = fs.readFileSync(fd, "utf8");
    } finally { fs.closeSync(fd); }
    return text.split(/\r?\n/).some((line) => {
      try {
        return matches(JSON.parse(line));
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  } finally {
    fs.rmSync(session, { recursive: true, force: true });
  }
}

/** Why `name` cannot drive a run, or null when it can. */
function unavailableReason(name) {
  if (HOSTS.includes(name)) return null;
  return UNAVAILABLE[name] || `it is not a host ospec knows (${[...HOSTS, ...Object.keys(UNAVAILABLE)].join(", ")})`;
}

// Detect a placeholder left by a skipped postinstall without running it.
function hasPEHeader(io, exe) {
  const fd = io.openSync(exe, "r");
  try {
    const header = Buffer.alloc(264);
    if (io.readSync(fd, header, 0, 64, 0) !== 64 || header.readUInt16LE() !== 0x5a4d) return false;
    const offset = header.readUInt32LE(60);
    if (offset < 64 || io.readSync(fd, header, 0, header.length, offset) !== header.length ||
        header.readUInt32LE() !== 0x4550) return false;
    const sections = header.readUInt16LE(6), optional = header.readUInt16LE(20);
    const machine = header.readUInt16LE(4), flags = header.readUInt16LE(22);
    const x86 = machine === 0x14c;
    if ((!x86 && ![0x8664, 0xaa64].includes(machine)) || (flags & 0x2002) !== 2 ||
        !sections || sections > 96 || optional !== (x86 ? 224 : 240) ||
        header.readUInt16LE(24) !== (x86 ? 0x10b : 0x20b)) return false;
    const entry = header.readUInt32LE(40), size = io.statSync(exe).size;
    const table = offset + 24 + optional;
    if (!entry || entry >= header.readUInt32LE(80) || table + sections * 40 > size) return false;
    let executable = false;
    for (let i = 0; i < sections; i++) {
      if (io.readSync(fd, header, 0, 40, table + i * 40) !== 40) return false;
      const bytes = header.readUInt32LE(16), start = header.readUInt32LE(20);
      if (bytes && (start < table + sections * 40 || start + bytes > size)) return false;
      const delta = entry - header.readUInt32LE(12);
      if (delta >= 0 && delta < bytes && (header.readUInt32LE(36) & 0x20000000)) executable = true;
    }
    return executable;
  } finally { io.closeSync(fd); }
}

// npm's .cmd is only a locator. Never read it or resolve a package from cwd.
function windowsOpenCode(root, pathEnv, io) {
  const win = path.win32;
  const real = io.realpathSync.native || io.realpathSync;
  const project = real(root);
  const outside = (base, file) => {
    const relative = win.relative(base, file);
    return win.isAbsolute(relative) || relative === ".." || relative.startsWith("..\\");
  };
  const external = file => outside(root, file) && outside(project, file) && outside(project, real(win.dirname(file))) && outside(project, real(file));
  const found = resolveBinFromPath("opencode", {
    platform: "win32", fsImpl: io,
    pathEnv: pathEnv.split(";").filter(dir => /^[a-z]:[\\/]/i.test(dir)).join(";"),
    accept: file => /\.(exe|cmd|bat)$/i.test(file) && external(file),
  });
  if (!found) throw new Error("opencode CLI not found on PATH outside the project. Add the absolute directory of opencode.exe or npm's global bin to PATH");
  if (/\.bat$/i.test(found)) return found;
  const direct = /\.exe$/i.test(found);
  const dir = win.dirname(found);
  const directPackage = direct && /\\node_modules\\@opencode\\cli\\bin$/i.test(dir);
  const modules = directPackage ? win.resolve(dir, "../../..") : win.basename(dir).toLowerCase() === ".bin" && win.basename(win.dirname(dir)).toLowerCase() === "node_modules"
    ? win.dirname(dir) : win.join(dir, "node_modules");
  const exe = direct ? found : win.join(modules, "@opencode", "cli", "bin", "opencode.exe");
  const inPackage = file => external(file) && win.relative(real(dir), real(file)) === win.relative(dir, file);
  // @opencode/cli links its optional dependency first and copies on failure.
  function installedBinary() {
    const stat = io.lstatSync(exe, { bigint: true });
    if (!stat.isFile() || !inPackage(exe)) return false;
    if (Number(stat.nlink) === 1) return true;
    if ((direct && !directPackage) || Number(stat.nlink) !== 2 || !stat.ino) return false;
    for (const base of [modules, win.join(modules, "@opencode/cli/node_modules")]) {
      for (const arch of ["x64", "x64-baseline", "arm64"]) {
        const source = win.join(base, "@opencode/cli-windows-" + arch, "bin/opencode.exe");
        const peer = io.lstatSync(source, { bigint: true, throwIfNoEntry: false });
        if (peer?.isFile() && peer.dev === stat.dev && peer.ino === stat.ino && inPackage(source)) return true;
      }
    }
    return false;
  }
  try {
    if (!win.relative(dir, real(dir)) && io.lstatSync(found).isFile() && installedBinary() && hasPEHeader(io, exe)) return exe;
  } catch {
    // Missing or unreadable installation.
  }
  throw new Error("Cannot use " + exe + " for " + found + ". Please reinstall @opencode/cli with postinstall enabled or put opencode.exe on PATH outside the project");
}

/** The host's CLI on the PATH; throws when it is missing or cannot be spawned without a shell. */
function resolveCli(bin, { platform = process.platform, pathEnv = process.env.PATH || "", fsImpl = fs, root = process.cwd() } = {}) {
  const found = platform === "win32" && bin === "opencode"
    ? windowsOpenCode(root, pathEnv, fsImpl)
    : resolveBinFromPath(bin, {
      platform, pathEnv, fsImpl,
      accept: (candidate) => !isWindowsInteropPath(candidate, platform),
    });
  if (!found) throw new Error(`${bin} CLI not found on PATH`);
  if (/\.(cmd|bat)$/i.test(found)) throw new Error(`${found} is a shell shim, which the run cannot start without a shell`);
  return found;
}

const minutes = (ms) => `${ms / MINUTE_MS} ${ms === MINUTE_MS ? "minute" : "minutes"}`;

/**
 * Runs one headless turn of a host and reads its transcript with
 * `summarize`. A stopped, timed-out or failed process is an error, whatever
 * the transcript says. A turn cut at a time limit, once its transcript has
 * not grown for `idleMs` or past `timeoutMs`, is marked `timed_out`, and its
 * error names the limit.
 */
async function headlessTurn({ run, executable, args, cwd, env, input, transcriptPath, timeoutMs, idleMs = null, signal }, summarize) {
  fs.mkdirSync(path.dirname(transcriptPath), { recursive: true });
  const process_ = await run({ executable, args, cwd, env, input, stdoutPath: transcriptPath, timeoutMs, idleMs, signal });
  // A failed publication can leave the previous turn at this path.
  const summary = process_.error
    ? { is_error: true, error: process_.error.message, session_id: null, final_text: "", cost_usd: 0 }
    : await summarize(fs.readFileSync(transcriptPath));
  const stderr = process_.stderr.trim();
  const timedOut = !process_.aborted && process_.timedOut === true;
  const limit = process_.idle === true && idleMs ? `no output for ${minutes(idleMs)}` : `past the turn's limit of ${minutes(timeoutMs)}`;
  const failure = process_.aborted ? "stopped" : timedOut ? limit : !process_.error && process_.code !== 0 ? `exit ${process_.code}${stderr ? `: ${stderr}` : ""}` : null;
  return {
    ...summary,
    aborted: process_.aborted === true,
    ...(timedOut ? { timed_out: true } : {}),
    wall_ms: process_.wall_ms,
    ...(failure ? { is_error: true, error: summary.is_error ? `${failure} (${summary.error})` : failure } : {}),
  };
}

// `--permission-mode auto` reviews every action with Claude Code's classifier;
// a prompt nobody can answer in `-p` is denied, never waited on.
// `--max-budget-usd` caps what this invocation spends, inside the turn.
function claudeTurnArgs({ model = null, effort = null, sessionId = null, budgetUsd = null } = {}) {
  return [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--permission-mode", "auto",
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(sessionId ? ["--resume", sessionId] : []),
    ...(budgetUsd !== null ? ["--max-budget-usd", budgetUsd.toFixed(4)] : []),
  ];
}

function createClaudeHost({ model = null, effort = null, baseEnv = process.env, resolveExecutable = resolveClaudeExecutable, run = runProcess, turnTimeoutMs = TURN_LIMIT_MS, turnIdleMs = TURN_IDLE_MS } = {}) {
  let executable = null;

  /** The claude binary; throws when it is not installed. */
  function resolve() {
    executable = executable || resolveExecutable();
    return executable;
  }

  function turn({ cwd, prompt, sessionId = null, transcriptPath, signal = null, budgetUsd = null, vars = {} }) {
    return headlessTurn({ run, executable: resolve(), args: claudeTurnArgs({ model, effort, sessionId, budgetUsd }), cwd, env: sessionEnv(baseEnv, vars), input: prompt, transcriptPath, timeoutMs: turnTimeoutMs, idleMs: turnIdleMs, signal }, summarizeTurn);
  }

  /** How the user opens the session to answer in it. */
  function resumeCommand(sessionId) {
    return `claude --resume ${sessionId}`;
  }

  function guardRefusal(root) {
    return claudeGuardRefusal(root, baseEnv, ({ installPath, launcher, args, timeout }) => stopsProbe((marks) => {
      const input = JSON.stringify({
        session_id: "ospec-auto-guard", hook_event_name: "PreToolUse", cwd: root,
        permission_mode: "auto", tool_name: "Bash", tool_input: { command: PROBE_COMMAND },
      });
      const result = childProcess.spawnSync("node", [launcher, ...args], {
        cwd: root, input, encoding: "utf8", timeout, killSignal: "SIGKILL",
        env: sessionEnv(baseEnv, { ...marks, CLAUDE_PLUGIN_ROOT: installPath }),
        windowsHide: true,
      });
      if (result.error || result.signal || result.status !== 0 || result.stderr.includes("[ospec error]")) return false;
      const answer = JSON.parse(result.stdout)?.hookSpecificOutput;
      return answer?.hookEventName === "PreToolUse" && answer.permissionDecision === "deny";
    }, ({ tool, input, reason }) => tool === "Bash" && input?.command === PROBE_COMMAND
      && Object.keys(input).length === 1 && typeof reason === "string" && reason.trim() !== ""));
  }

  return { name: "claude", reportsCost: true, reviewsActions: true, efforts: modelVocabulary("claude").efforts, resolve, turn, guardRefusal, resumeCommand };
}

// The time limits of a run's turns come in minutes; the host keeps its own
// for those the run does not give.
function createHost(name, { turnIdleMinutes = null, turnMaxMinutes = null, ...given } = {}) {
  const options = {
    ...given,
    ...(turnIdleMinutes != null ? { turnIdleMs: turnIdleMinutes * MINUTE_MS } : {}),
    ...(turnMaxMinutes != null ? { turnTimeoutMs: turnMaxMinutes * MINUTE_MS } : {}),
  };
  if (name === "claude") return createClaudeHost(options);
  if (name === "cursor") return require("./auto-host-cursor.js").createCursorHost(options);
  if (name === "opencode") return require("./auto-host-opencode.js").createOpencodeHost(options);
  if (name === "codex") return require("./auto-host-codex.js").createCodexHost(options);
  if (name === "github-copilot") return require("./auto-host-copilot.js").createCopilotHost(options);
  if (name === "antigravity") return require("./auto-host-antigravity.js").createAntigravityHost(options);
  return null;
}

module.exports = { HOSTS, PROBE_COMMAND, TURN_LIMIT_MS, UNAVAILABLE, claudeTurnArgs, createClaudeHost, createHost, headlessTurn, resolveCli, sessionEnv, stopsProbe, unavailableReason };
