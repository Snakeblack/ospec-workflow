"use strict";

// The Cursor host of an automatic run (E1.110, REQ-idd-031): `cursor-agent
// -p` with the prompt on stdin and a stream-json transcript, resumed with
// `--resume <chat id>`. `--auto-review` lets Cursor's classifier run the safe
// actions; one it would ask about is denied, since nobody can answer in `-p`.
// Cursor reports the tokens of each turn and no cost, so the run caps tokens.
// `-p` runs `beforeSubmitPrompt` but never `stop`, so the conductor counts
// each turn end itself. It runs the user's hooks and, with `--trust`, the
// repository's, so a run starts only once ospec's preToolUse hook among them
// stops a critical call for the user (E1.111, REQ-hooks-035).

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { PROBE_COMMAND, TURN_LIMIT_MS, headlessTurn, resolveCli, sessionEnv, stopsProbe } = require("./auto-hosts.js");
const { parseEvents, runProcess } = require("./headless-session.js");

const USAGE_KEYS = Object.freeze(["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"]);
const QUOTA = /rate limit|usage limit|quota|out of (credits|requests)/i;
const OSPEC_HOOK_CMD = /^node(?:\.exe)?\s+(?:"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s"'`$;&|<>()%\\]+))\s+pre-tool-use$/;
const PROBE_TIMEOUT_MS = 30 * 1000;
const UPDATE = "install or update ospec in Cursor (npm run setup:cursor), then run again";

function unescapeDoubleQuoted(text) {
  return text.replace(/\\(["\\$`])/g, "$1");
}

/**
 * Resolves a Cursor preToolUse command into the launcher script path, or null
 * when it is not the exact `node <ospec-hooks-launch.js> pre-tool-use` shape.
 * Never executes a shell or returns raw command text.
 */
function parseCursorHookScript(command, { root = null, home = os.homedir(), platform = process.platform } = {}) {
  if (typeof command !== "string") return null;
  const match = OSPEC_HOOK_CMD.exec(command.trim());
  if (!match) return null;
  const quoted = match[1] !== undefined || match[2] !== undefined;
  let script = match[1] !== undefined ? unescapeDoubleQuoted(match[1]) : match[2] !== undefined ? match[2] : match[3];
  if (!script || /[\0\r\n]/.test(script)) return null;
  if (path.basename(script.replace(/\\/g, "/")) !== "ospec-hooks-launch.js") return null;
  if (/^~[\\/]/.test(script)) {
    if (!quoted || platform === "win32" || !script.startsWith("~/")) return null;
    script = path.join(home, script.slice(2));
  }
  if (root && !path.isAbsolute(script)) script = path.resolve(root, script);
  return script;
}

function cursorTurnArgs({ model = null, sessionId = null } = {}) {
  return [
    "-p",
    "--output-format", "stream-json",
    "--trust",
    "--auto-review",
    ...(model ? ["--model", model] : []),
    ...(sessionId ? ["--resume", sessionId] : []),
  ];
}

/** One turn's stream-json transcript: its final `result` event. */
function summarizeCursorTurn(bytes) {
  const events = parseEvents(bytes);
  const init = events.find((event) => event.type === "system" && event.subtype === "init");
  const result = [...events].reverse().find((event) => event.type === "result");
  if (!result) return { session_id: init ? init.session_id : null, final_text: "", cost_usd: 0, tokens: 0, is_error: true, error: "no result event in the transcript", quota_exhausted: false };
  const usage = result.usage || {};
  const text = typeof result.result === "string" ? result.result : "";
  const isError = result.is_error === true;
  return {
    session_id: result.session_id || (init && init.session_id) || null,
    final_text: text,
    cost_usd: 0,
    tokens: USAGE_KEYS.reduce((sum, key) => sum + (Number(usage[key]) || 0), 0),
    is_error: isError,
    quota_exhausted: isError && QUOTA.test(text),
    ...(isError ? { error: text || result.subtype || "error" } : {}),
  };
}

/** The commands of ospec's preToolUse hook in `files`, Cursor's hook files; one that is missing, unreadable or not a regular file has none. */
function ospecGuardCommands(files) {
  const found = [];
  for (const file of files) {
    let hooks;
    try {
      if (!fs.statSync(file).isFile()) continue;
      hooks = JSON.parse(fs.readFileSync(file, "utf8"))?.hooks?.preToolUse;
    } catch {
      continue;
    }
    for (const entry of Array.isArray(hooks) ? hooks : []) {
      if (typeof entry?.command === "string" && parseCursorHookScript(entry.command)) found.push({ file, command: entry.command });
    }
  }
  return found;
}

/**
 * True when the hook command, parsed to its launcher script and run with node
 * without a shell, denies a critical call of a marked turn and leaves its
 * request in the turn's directory, as the guard of the run's permission policy
 * does.
 */
function stopsCriticalCall(command, { root, baseEnv }) {
  const script = parseCursorHookScript(command, { root });
  if (!script) return false;
  return stopsProbe((marks) => {
    const input = JSON.stringify({ conversation_id: "ospec-auto-guard", generation_id: "ospec-auto-guard", hook_event_name: "preToolUse", cursor_version: "ospec-auto-guard", tool_name: "Shell", tool_input: { command: PROBE_COMMAND, cwd: "" }, cwd: "", workspace_roots: [root] });
    const result = spawnSync(process.execPath, [script, "pre-tool-use"], { shell: false, cwd: root, input, env: sessionEnv(baseEnv, marks), encoding: "utf8", timeout: PROBE_TIMEOUT_MS, windowsHide: true });
    const answer = String(result.stdout || "").trim().split(/\r?\n/).pop();
    try {
      return JSON.parse(answer).permission === "deny";
    } catch {
      return false;
    }
  });
}

/**
 * Why a run cannot start in `root` on Cursor, or null: none of the user's or
 * the repository's hook files runs ospec's preToolUse hook, or none of those
 * hooks stops a critical call for the user, as one older than the run's
 * permission policy does.
 */
function cursorGuardRefusal({ root, home = os.homedir(), baseEnv = process.env, stops = stopsCriticalCall }) {
  const files = [path.join(home, ".cursor", "hooks.json"), path.join(root, ".cursor", "hooks.json")];
  const guards = ospecGuardCommands(files);
  if (guards.length === 0) return { reason: `no hook file of Cursor (${files.join(", ")}) runs ospec's preToolUse hook`, fix: UPDATE };
  if (guards.some(({ command }) => stops(command, { root, baseEnv }))) return null;
  return { reason: `ospec's preToolUse hook in ${[...new Set(guards.map(({ file }) => file))].join(", ")} lets it run, as one older than the run's permission policy does`, fix: UPDATE };
}

function createCursorHost({ model = null, baseEnv = process.env, resolveExecutable = () => resolveCli("cursor-agent"), run = runProcess, turnTimeoutMs = TURN_LIMIT_MS, turnIdleMs = null, home = os.homedir(), stops = stopsCriticalCall } = {}) {
  let executable = null;
  const resolve = () => {
    executable = executable || resolveExecutable();
    return executable;
  };
  const turn = async ({ cwd, prompt, sessionId = null, transcriptPath, signal = null, vars = {} }) => {
    const result = await headlessTurn({ run, executable: resolve(), args: cursorTurnArgs({ model, sessionId }), cwd, env: sessionEnv(baseEnv, vars), input: prompt, transcriptPath, timeoutMs: turnTimeoutMs, idleMs: turnIdleMs, signal }, summarizeCursorTurn);
    // A spent plan comes on stderr, with exit 1 and no event.
    return result.is_error && !result.quota_exhausted && QUOTA.test(result.error || "") ? { ...result, quota_exhausted: true } : result;
  };
  const guardRefusal = (root) => cursorGuardRefusal({ root, home, baseEnv, stops });
  return { name: "cursor", reportsCost: false, reviewsActions: true, countsTurnEnds: false, resolve, turn, guardRefusal, resumeCommand: (sessionId) => `cursor-agent --resume ${sessionId}` };
}

module.exports = { createCursorHost, cursorGuardRefusal, cursorTurnArgs, ospecGuardCommands, stopsCriticalCall, summarizeCursorTurn };
