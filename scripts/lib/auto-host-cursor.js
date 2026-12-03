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

const { headlessTurn, resolveCli, sessionEnv } = require("./auto-hosts.js");
const { parseEvents, runProcess } = require("./headless-session.js");
const { REQUESTS_FILE, SESSION_ENV } = require("./auto-permission.js");

const TURN_TIMEOUT_MS = 60 * 60 * 1000;
const USAGE_KEYS = Object.freeze(["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"]);
const QUOTA = /rate limit|usage limit|quota|out of (credits|requests)/i;
// The command an ospec install writes for Cursor's preToolUse event.
const OSPEC_GUARD = /ospec-hooks-launch\.js["']*\s+pre-tool-use$/;
// A critical call the probe hands to the guard, which never runs it.
const PROBE_COMMAND = "rm -rf ospec-auto-guard-probe";
const PROBE_TIMEOUT_MS = 30 * 1000;
const UPDATE = "install or update ospec in Cursor (npm run setup:cursor), then run again";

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
      if (typeof entry?.command === "string" && OSPEC_GUARD.test(entry.command.trim())) found.push({ file, command: entry.command });
    }
  }
  return found;
}

/**
 * True when `command`, run as Cursor runs a hook, denies a critical call of a
 * marked turn and leaves its request in the turn's directory, as the guard of
 * the run's permission policy does.
 */
function stopsCriticalCall(command, { root, baseEnv }) {
  const session = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-guard-"));
  try {
    const input = JSON.stringify({ conversation_id: "ospec-auto-guard", generation_id: "ospec-auto-guard", hook_event_name: "preToolUse", cursor_version: "ospec-auto-guard", tool_name: "Shell", tool_input: { command: PROBE_COMMAND, cwd: "" }, cwd: "", workspace_roots: [root] });
    const result = spawnSync(command, { shell: true, cwd: root, input, env: sessionEnv(baseEnv, { [SESSION_ENV]: session }), encoding: "utf8", timeout: PROBE_TIMEOUT_MS });
    const answer = String(result.stdout || "").trim().split(/\r?\n/).pop();
    let permission = null;
    try {
      permission = JSON.parse(answer).permission;
    } catch {
      return false;
    }
    const requests = path.join(session, REQUESTS_FILE);
    if (permission !== "deny" || !fs.existsSync(requests)) return false;
    return fs.readFileSync(requests, "utf8").split("\n").some((line) => {
      try {
        return JSON.parse(line).input.command === PROBE_COMMAND;
      } catch {
        return false;
      }
    });
  } finally {
    fs.rmSync(session, { recursive: true, force: true });
  }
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

function createCursorHost({ model = null, baseEnv = process.env, resolveExecutable = () => resolveCli("cursor-agent"), run = runProcess, turnTimeoutMs = TURN_TIMEOUT_MS, home = os.homedir(), stops = stopsCriticalCall } = {}) {
  let executable = null;
  const resolve = () => {
    executable = executable || resolveExecutable();
    return executable;
  };
  const turn = async ({ cwd, prompt, sessionId = null, transcriptPath, signal = null, vars = {} }) => {
    const result = await headlessTurn({ run, executable: resolve(), args: cursorTurnArgs({ model, sessionId }), cwd, env: sessionEnv(baseEnv, vars), input: prompt, transcriptPath, timeoutMs: turnTimeoutMs, signal }, summarizeCursorTurn);
    // A spent plan comes on stderr, with exit 1 and no event.
    return result.is_error && !result.quota_exhausted && QUOTA.test(result.error || "") ? { ...result, quota_exhausted: true } : result;
  };
  const guardRefusal = (root) => cursorGuardRefusal({ root, home, baseEnv, stops });
  return { name: "cursor", reportsCost: false, reviewsActions: true, countsTurnEnds: false, resolve, turn, guardRefusal, resumeCommand: (sessionId) => `cursor-agent --resume ${sessionId}` };
}

module.exports = { createCursorHost, cursorGuardRefusal, cursorTurnArgs, ospecGuardCommands, stopsCriticalCall, summarizeCursorTurn };
