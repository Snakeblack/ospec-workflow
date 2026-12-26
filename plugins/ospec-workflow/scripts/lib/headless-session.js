"use strict";

// One headless Claude Code turn (`claude -p --output-format stream-json`), as
// the automatic run of `ospec auto` and the bench drive it: the process that
// runs it, and what its transcript says. Usage comes from the final `result`
// event's `modelUsage`, which adds the subagents' consumption to the main
// thread's (`usage` covers the main thread only).

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { finished: streamFinished } = require("node:stream/promises");

const { resolveClaudeBin } = require("./claude-bin.js");

const STDERR_TAIL = 2000;
// The longest delay a timer of Node holds; a longer one fires at once.
const MAX_TIMER_MS = 2 ** 31 - 1;
const TIMERS = Object.freeze({ setTimeout, clearTimeout });
// After the SIGTERM of a cut or a stop, the time a process has to close, as a
// CLI that saves its session on SIGTERM does, before SIGKILL; and after
// SIGKILL, the time its pipes may stay open, held by a descendant, before the
// run ends without them.
const KILL_GRACE_MS = 5000;
const CLOSE_GRACE_MS = 2000;

const USAGE_KEYS = Object.freeze({
  input: "inputTokens",
  output: "outputTokens",
  cache_read: "cacheReadInputTokens",
  cache_creation: "cacheCreationInputTokens",
});

function emptyUsage() {
  return { input: 0, output: 0, cache_read: 0, cache_creation: 0 };
}

function addUsage(a, b) {
  return Object.fromEntries(Object.keys(USAGE_KEYS).map((key) => [key, (a[key] || 0) + (b[key] || 0)]));
}

function tokenTotal(usage) {
  return Object.keys(USAGE_KEYS).reduce((sum, key) => sum + (usage[key] || 0), 0);
}

function parseEvents(text) {
  return String(text).split("\n").flatMap((line) => {
    try {
      const event = JSON.parse(line);
      return event && typeof event === "object" ? [event] : [];
    } catch {
      return [];
    }
  });
}

/**
 * @param {string|Buffer} bytes The raw stream-json transcript of one turn.
 */
function summarizeTurn(bytes) {
  const events = parseEvents(bytes);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const result = [...events].reverse().find((event) => event.type === "result");
  const init = events.find((event) => event.type === "system" && event.subtype === "init");
  if (!result) {
    return {
      session_id: init ? init.session_id : null,
      final_text: "",
      usage: emptyUsage(),
      cost_usd: 0,
      duration_ms: 0,
      agent_turns: 0,
      subagents: 0,
      is_error: true,
      error: "no result event in the transcript",
      sha256,
    };
  }
  const usage = Object.values(result.modelUsage || {}).reduce((sum, model) => addUsage(sum, Object.fromEntries(
    Object.entries(USAGE_KEYS).map(([key, source]) => [key, Number(model[source]) || 0]),
  )), emptyUsage());
  const turn = {
    session_id: result.session_id || (init && init.session_id) || null,
    final_text: typeof result.result === "string" ? result.result : "",
    usage,
    cost_usd: Number(result.total_cost_usd) || 0,
    duration_ms: Number(result.duration_ms) || 0,
    agent_turns: Number(result.num_turns) || 0,
    subagents: Number(result.subagent_stats && result.subagent_stats.spawned) || 0,
    is_error: result.is_error === true,
    // HTTP 429 at the end of a turn: the account's usage quota (for example
    // a subscription session limit) is spent. Retrying only burns the next turn.
    quota_exhausted: result.is_error === true && Number(result.api_error_status) === 429,
    // `--max-budget-usd` ended the turn.
    budget_exhausted: result.subtype === "error_max_budget_usd",
    sha256,
  };
  if (turn.is_error) {
    turn.error = turn.quota_exhausted ? turn.final_text || "usage quota exhausted" : turn.budget_exhausted && Array.isArray(result.errors) && result.errors.length ? String(result.errors[0]) : result.subtype || "error";
  }
  return turn;
}

/** The binary behind `claude`: on Windows the npm .cmd shim cannot be spawned without a shell. */
function resolveClaudeExecutable(bin = resolveClaudeBin()) {
  if (!bin) throw new Error("claude CLI not found on PATH");
  if (!/\.(cmd|bat)$/i.test(bin)) return bin;
  const native = path.join(path.dirname(bin), "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
  if (!fs.existsSync(native)) throw new Error(`could not find the native binary behind ${bin}`);
  return native;
}

function canKillTree(child, platform) {
  return platform === "win32" && Number.isInteger(child.pid) && child.pid > 0;
}

function signalProcessTree(child, signal = "SIGTERM", { platform = process.platform, taskkill = spawnSync } = {}) {
  if (signal === "SIGKILL" && canKillTree(child, platform)) {
    try {
      taskkill("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore", windowsHide: true });
    } catch {
      // The child signal below still runs.
    }
  }
  try {
    child.kill(signal);
  } catch {
    // The process is already gone.
  }
}

// The transcript is written to a fresh temporary file and renamed over the
// requested path on close: a symlink planted at the predictable turn path is
// refused and never followed, so it cannot overwrite a file outside the run.
function openTranscript(stdoutPath) {
  const existing = fs.lstatSync(stdoutPath, { throwIfNoEntry: false });
  if (existing?.isSymbolicLink()) {
    const error = new Error(`the turn transcript path is a symbolic link: ${stdoutPath}`);
    error.code = "ELOOP";
    throw error;
  }
  if (existing && !existing.isFile()) {
    const error = new Error(`the turn transcript path is not a regular file: ${stdoutPath}`);
    error.code = existing.isDirectory() ? "EISDIR" : "EINVAL";
    throw error;
  }
  const directory = path.dirname(stdoutPath);
  const tempPath = path.join(directory, `.${path.basename(stdoutPath)}.${process.pid}-${crypto.randomBytes(6).toString("hex")}.tmp`);
  const out = fs.createWriteStream(tempPath, { flags: "wx" });
  // A write can fail before the child closes. Keep that error until then.
  const closed = streamFinished(out).catch((error) => error);
  return { out, tempPath, closed };
}

/**
 * Runs one host process to its end, feeding `input` on stdin. Its stdout goes
 * to `stdoutPath` when given, else into the result; its stderr keeps a tail.
 * The process is killed once `timeoutMs` passes, or `idleMs` passes without
 * output on its stdout (`timedOut` in the result, and `idle` for the latter),
 * or when `signal` aborts (`aborted`). POSIX allows KILL_GRACE_MS to close
 * on SIGTERM. After SIGKILL the run waits CLOSE_GRACE_MS for the pipes.
 */
function runProcess({ executable, args, cwd, env, input, stdoutPath, timeoutMs, idleMs = null, children = null, signal = null, spawn: spawnProcess = spawn, timers = TIMERS, platform = process.platform, taskkill = spawnSync }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const transcript = stdoutPath ? openTranscript(stdoutPath) : null;
    const out = transcript ? transcript.out : null;
    const child = spawnProcess(executable, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    if (children) children.add(child);
    const chunks = [];
    let stderr = "";
    let timedOut = false;
    let idle = false;
    let aborted = false;
    let finished = false;
    let grace = null;
    // Each grace is armed before its signal, since a process may close at once.
    const force = () => {
      grace = timers.setTimeout(release, CLOSE_GRACE_MS);
      signalProcessTree(child, "SIGKILL", { platform, taskkill });
    };
    const kill = () => {
      // Windows terminates the parent even on SIGTERM. taskkill /t needs it alive.
      if (canKillTree(child, platform)) {
        if (grace === null) force();
        return;
      }
      if (grace === null) grace = timers.setTimeout(force, KILL_GRACE_MS);
      signalProcessTree(child, "SIGTERM", { platform, taskkill });
    };
    const cutAfter = (ms, byIdle) => timers.setTimeout(() => {
      if (timedOut) return;
      timedOut = true;
      idle = byIdle;
      kill();
    }, Math.min(ms, MAX_TIMER_MS));
    const timer = cutAfter(timeoutMs, false);
    let quiet = idleMs ? cutAfter(idleMs, true) : null;
    const onStdout = (chunk) => {
      if (out) out.write(chunk);
      else chunks.push(chunk);
      if (quiet === null) return;
      timers.clearTimeout(quiet);
      quiet = cutAfter(idleMs, true);
    };
    const onStderr = (chunk) => { stderr = (stderr + chunk).slice(-STDERR_TAIL); };
    child.stdout.on("data", onStdout);
    child.stderr.on("data", onStderr);
    // A descendant that keeps the pipes open holds the close back for good.
    const release = () => {
      child.stdout.removeListener("data", onStdout);
      child.stderr.removeListener("data", onStderr);
      child.stdout.destroy();
      child.stderr.destroy();
      finish(null, null);
    };
    const abort = () => {
      aborted = true;
      kill();
    };
    const finish = async (code, error) => {
      if (finished) return;
      finished = true;
      timers.clearTimeout(timer);
      if (quiet !== null) timers.clearTimeout(quiet);
      quiet = null;
      if (grace !== null) timers.clearTimeout(grace);
      if (signal) signal.removeEventListener("abort", abort);
      if (children) children.delete(child);
      if (out) {
        out.end();
        const writeError = await transcript.closed;
        try {
          if (writeError) throw writeError;
          fs.renameSync(transcript.tempPath, stdoutPath);
        } catch (publicationError) {
          error ||= publicationError;
          try { fs.rmSync(transcript.tempPath, { force: true }); } catch { /* Keep the original error. */ }
        }
      }
      resolve({
        code,
        error,
        timedOut,
        idle,
        aborted,
        stderr,
        stdout: out ? null : Buffer.concat(chunks).toString("utf8"),
        wall_ms: Date.now() - started,
      });
    };
    child.on("error", (error) => finish(null, error));
    child.on("close", (code) => finish(code, null));
    child.stdin.on("error", () => {});
    if (signal) {
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    }
    child.stdin.end(input);
  });
}

module.exports = { addUsage, emptyUsage, parseEvents, resolveClaudeExecutable, runProcess, signalProcessTree, summarizeTurn, tokenTotal };
