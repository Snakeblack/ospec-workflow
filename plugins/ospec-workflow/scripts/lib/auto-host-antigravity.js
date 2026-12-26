"use strict";

// The Antigravity host of an automatic run (E1.110, REQ-idd-031): `agy
// --print=<prompt>`, since print mode reads no stdin, with a stream-json
// transcript, resumed with `--conversation <id>`. `--mode auto` reviews each
// action where the account has it; elsewhere agy continues in its default
// mode, which in print mode runs every action its configuration does not deny,
// and the run's first line says so. Antigravity reports the tokens of each
// turn and no cost, so the run caps tokens. ospec's Stop hook counts each turn
// end in print mode. agy repeats its error on stderr after its warnings, with
// a list behind it, so a failure keeps only the error's line. Because a
// workspace plugin overrides the global one and `--print` without `--mode auto`
// runs `ask` and `force_ask` without prompting, a run starts only once every
// enabled ospec PreToolUse copy Antigravity discovers stops a critical call
// for the user (E1.111, REQ-hooks-035). The run's effort goes in `--effort`.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { PROBE_COMMAND, TURN_LIMIT_MS, headlessTurn, resolveCli, sessionEnv, stopsProbe } = require("./auto-hosts.js");
const { parseEvents, runProcess } = require("./headless-session.js");
const { modelVocabulary } = require("./model-vocabulary.js");

const PROBE_TIMEOUT_MS = 30 * 1000;
const MAX_JSON_BYTES = 1024 * 1024;
const QUOTA = /quota|rate limit|usage limit|resource[ _]exhausted|\b429\b/i;
const REVIEW_NOTE = "antigravity reviews each action only where the account has --mode auto, and otherwise runs every action its configuration does not deny";
const WORKSPACE_DIRS = Object.freeze([".agents", ".agent", "_agents", "_agent"]);
const PLUGIN_MANIFESTS = Object.freeze([
  path.join(".antigravity-plugin", "plugin.json"),
  "plugin.json",
  path.join(".gemini-plugin", "plugin.json"),
]);
const UPDATE = "install or update ospec in Antigravity (npm run setup:antigravity), then run again";
const OSPEC_HOOK_CMD = /^node\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s+pre-tool-use$/;
const OSPEC_HOOK_MENTION = /ospec-(?:antigravity-hook|hooks-launch)\.js/;
const UNSAFE_SHELL_CHARS = /[\0\r\n$`|&;<>()%]/;
const UNQUOTED_SHELL_CHARS = /['"\\*?[\]]/;
// The levels `agy --help` lists for --effort.
const EFFORTS = modelVocabulary("antigravity").efforts;

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

function antigravityTurnArgs({ prompt, model = null, effort = null, sessionId = null }) {
  return [
    `--print=${prompt}`,
    "--output-format", "stream-json",
    "--mode", "auto",
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(sessionId ? ["--conversation", sessionId] : []),
  ];
}

const firstLine = (text) => String(text).split("\n").map((line) => line.trim()).find(Boolean) || "";

/** One turn's events: the conversation, its response, its tokens and its error. */
function summarizeAntigravityTurn(bytes) {
  const events = parseEvents(bytes);
  const outcome = [...events].reverse().find((event) => event.event === "result")?.result;
  const conversation = (outcome && outcome.conversation_id) || events.find((event) => event.event === "init")?.conversation_id || null;
  if (!outcome) return { session_id: conversation, final_text: "", cost_usd: 0, tokens: 0, is_error: true, error: "no result event in the transcript", quota_exhausted: false };
  const tokens = Number(outcome.usage?.total_tokens) || 0;
  const text = typeof outcome.response === "string" ? outcome.response : "";
  if (outcome.status !== "SUCCESS") {
    const raw = String(outcome.error || text || outcome.status || "error");
    return { session_id: conversation, final_text: text, cost_usd: 0, tokens, is_error: true, error: firstLine(raw), quota_exhausted: QUOTA.test(raw) };
  }
  return { session_id: conversation, final_text: text, cost_usd: 0, tokens, is_error: false, quota_exhausted: false };
}

function readJsonFile(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch (error) {
    if (error && (error.code === "ENOENT" || error.code === "ENOTDIR")) return { missing: true };
    return { error: error.message || String(error) };
  }
  if (!stat.isFile()) return { error: "not a regular file" };
  if (stat.size > MAX_JSON_BYTES) return { error: `exceeds ${MAX_JSON_BYTES} bytes` };
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return isPlainObject(data) ? { data } : { error: "expected a JSON object" };
  } catch (error) {
    return { error: error.message || String(error) };
  }
}

/**
 * Extracts the resolved `ospec-antigravity-hook.js` path from a `hooks.json`
 * command (`node <script> pre-tool-use`), or null when the command does not
 * match that exact shape, contains shell metacharacters, uses tilde expansion
 * inside quotes or on Windows, or points to no regular file. Never runs a shell.
 */
function parseAntigravityHookScript(command, hooksDir, home = os.homedir(), platform = process.platform) {
  if (typeof command !== "string") return null;
  const match = OSPEC_HOOK_CMD.exec(command.trim());
  if (!match) return null;
  const unquoted = Boolean(match[3]);
  let script = match[1] || match[2] || match[3];
  if (!script || UNSAFE_SHELL_CHARS.test(script)) return null;
  if (unquoted && UNQUOTED_SHELL_CHARS.test(script)) return null;
  if (path.basename(script.replace(/\\/g, "/")) !== "ospec-antigravity-hook.js") return null;
  if (/^~[\\/]/.test(script)) {
    if (!unquoted || platform === "win32" || !script.startsWith("~/")) return null;
    script = path.join(home, script.slice(2));
  }
  const resolved = path.resolve(hooksDir, script);
  try {
    return fs.statSync(resolved).isFile() ? resolved : null;
  } catch {
    return null;
  }
}

function isOspecHookGroup(groupName, groupSpec) {
  if (!isPlainObject(groupSpec)) return false;
  if (groupName === "ospec-pre-tool-use") return true;
  if (!Array.isArray(groupSpec.PreToolUse)) return false;
  return groupSpec.PreToolUse.some((entry) => {
    if (!isPlainObject(entry)) return false;
    if (typeof entry.command === "string" && OSPEC_HOOK_MENTION.test(entry.command)) return true;
    return Array.isArray(entry.hooks) && entry.hooks.some((h) => isPlainObject(h) && typeof h.command === "string" && OSPEC_HOOK_MENTION.test(h.command));
  });
}

function hasOspecGroup(doc) {
  return Object.entries(doc).some(([name, spec]) => isOspecHookGroup(name, spec));
}

function inspectHooksDoc(doc, { hooksFile, hooksDir, pluginRoot, required, home, copies, failures }) {
  const ospecGroups = Object.entries(doc).filter(([name, spec]) => isOspecHookGroup(name, spec));
  if (ospecGroups.length === 0) {
    if (required) failures.push(`ospec's plugin ${pluginRoot} has no PreToolUse hook in hooks.json`);
    return;
  }
  for (const [groupName, groupSpec] of ospecGroups) {
    if (groupSpec.enabled !== undefined && groupSpec.enabled !== true) {
      failures.push(`ospec's PreToolUse hook group "${groupName}" in ${hooksFile} is disabled`);
      continue;
    }
    const matchers = Array.isArray(groupSpec.PreToolUse) ? groupSpec.PreToolUse : [];
    const allToolGroups = matchers.filter((entry) => isPlainObject(entry) && (entry.matcher === "*" || entry.matcher === "") && Array.isArray(entry.hooks));
    if (allToolGroups.length === 0) {
      failures.push(`ospec's PreToolUse hook in ${hooksFile} does not cover all tools`);
      continue;
    }
    const handlers = allToolGroups.flatMap((entry) => entry.hooks);
    if (handlers.length === 0) {
      failures.push(`ospec's PreToolUse hook in ${hooksFile} has no command handler`);
      continue;
    }
    for (const handler of handlers) {
      if (!isPlainObject(handler) || (handler.type !== undefined && handler.type !== "command") || typeof handler.command !== "string") {
        failures.push(`ospec's PreToolUse hook in ${hooksFile} has an unsupported handler`);
        continue;
      }
      const script = parseAntigravityHookScript(handler.command, hooksDir, home);
      if (!script) {
        failures.push(`ospec's PreToolUse hook in ${hooksFile} does not run an existing ospec-antigravity-hook.js`);
        continue;
      }
      copies.push({ hooksFile, hooksDir, pluginRoot, script });
    }
  }
}

/**
 * Every ospec PreToolUse hook copy Antigravity discovers in `home` and `root`:
 * native plugins under ~/.gemini/config/plugins and <root>/{.agents,.agent,_agents,_agent}/plugins,
 * plus loose hooks.json files in those roots. Checks plugin manifests and
 * ~/.gemini/config/config.json enable/disable state.
 */
function ospecAntigravityHooks({ root, home = os.homedir() }) {
  const globalConfigDir = path.join(home, ".gemini", "config");
  const roots = [globalConfigDir, ...WORKSPACE_DIRS.map((dir) => path.join(root, dir))];
  const copies = [];
  const failures = [];

  const configPath = path.join(globalConfigDir, "config.json");
  const configRead = readJsonFile(configPath);
  if (configRead.error) {
    failures.push(`cannot read Antigravity config ${configPath}: ${configRead.error}`);
    return { checkedRoots: roots, copies, failures };
  }
  if (configRead.data && configRead.data.plugins !== undefined && !isPlainObject(configRead.data.plugins)) {
    failures.push(`invalid plugins map in Antigravity config ${configPath}`);
    return { checkedRoots: roots, copies, failures };
  }
  const pluginsConfig = isPlainObject(configRead.data?.plugins) ? configRead.data.plugins : {};

  for (const cfgRoot of roots) {
    const looseHooks = path.join(cfgRoot, "hooks.json");
    const looseRead = readJsonFile(looseHooks);
    if (looseRead.error) {
      failures.push(`cannot read Antigravity hooks file ${looseHooks}: ${looseRead.error}`);
    } else if (looseRead.data) {
      inspectHooksDoc(looseRead.data, { hooksFile: looseHooks, hooksDir: cfgRoot, pluginRoot: null, required: false, home, copies, failures });
    }

    const pluginsDir = path.join(cfgRoot, "plugins");
    let entries = [];
    try {
      entries = fs.readdirSync(pluginsDir).sort();
    } catch {
      continue;
    }
    for (const pluginName of entries) {
      const pluginDir = path.join(pluginsDir, pluginName);
      try {
        if (!fs.statSync(pluginDir).isDirectory()) continue;
      } catch {
        continue;
      }
      const hooksFile = path.join(pluginDir, "hooks.json");
      const hooksRead = readJsonFile(hooksFile);
      const isOspecPlugin = pluginName === "ospec-workflow" || Boolean(hooksRead.data && hasOspecGroup(hooksRead.data));
      if (!isOspecPlugin) continue;

      let manifestPath = null;
      let manifestRead = null;
      for (const rel of PLUGIN_MANIFESTS) {
        const candidate = path.join(pluginDir, rel);
        const read = readJsonFile(candidate);
        if (!read.missing) {
          manifestPath = candidate;
          manifestRead = read;
          break;
        }
      }
      if (!manifestRead) {
        failures.push(`ospec's plugin ${pluginDir} has no plugin manifest`);
        continue;
      }
      if (manifestRead.error) {
        failures.push(`cannot read plugin manifest ${manifestPath}: ${manifestRead.error}`);
        continue;
      }

      const cfgPlugin = pluginsConfig[pluginName];
      const configEnabled = isPlainObject(cfgPlugin) && typeof cfgPlugin.enabled === "boolean" ? cfgPlugin.enabled : null;
      const enabled = configEnabled !== null ? configEnabled : manifestRead.data.disabled !== true;
      if (!enabled) {
        failures.push(configEnabled === false ? `ospec's plugin ${pluginDir} is disabled in ${configPath}` : `ospec's plugin ${pluginDir} is disabled in ${manifestPath}`);
        continue;
      }

      if (hooksRead.missing) {
        failures.push(`ospec's plugin ${pluginDir} has no hooks.json`);
        continue;
      }
      if (hooksRead.error) {
        failures.push(`cannot read Antigravity hooks file ${hooksFile}: ${hooksRead.error}`);
        continue;
      }
      inspectHooksDoc(hooksRead.data, { hooksFile, hooksDir: pluginDir, pluginRoot: pluginDir, required: true, home, copies, failures });
    }
  }

  return { checkedRoots: roots, copies, failures };
}

/**
 * True when `copy` (an ospec Antigravity PreToolUse hook), run with node and
 * the agy 1.5.25 PreToolUse payload for a critical command in a marked turn,
 * denies it and leaves its request in the turn's directory.
 */
function stopsCriticalCall(copy, { root, baseEnv }) {
  return stopsProbe((marks) => {
    const input = JSON.stringify({
      conversationId: "ospec-auto-guard",
      hookEventName: "PreToolUse",
      cwd: root,
      workspacePaths: [root],
      toolCall: {
        id: "ospec-auto-guard",
        name: "run_command",
        args: {
          CommandLine: PROBE_COMMAND,
          WaitMsBeforeAsync: 5000,
          toolSummary: "Probe ospec auto guard",
        },
      },
    });
    const env = sessionEnv(baseEnv, {
      ...marks,
      OSPEC_TARGET: "",
      CLAUDE_PLUGIN_ROOT: "",
      ...(copy.pluginRoot ? { PLUGIN_ROOT: copy.pluginRoot } : {}),
    });
    const result = spawnSync(process.execPath, [copy.script, "pre-tool-use"], {
      cwd: copy.hooksDir,
      input,
      env,
      encoding: "utf8",
      timeout: PROBE_TIMEOUT_MS,
      killSignal: "SIGKILL",
      windowsHide: true,
    });
    if (result.error || result.signal || result.status !== 0) return false;
    const answer = String(result.stdout || "").trim().split(/\r?\n/).pop();
    try {
      return JSON.parse(answer || "{}").decision === "deny";
    } catch {
      return false;
    }
  });
}

/**
 * Why a run cannot start in `root` on Antigravity, or null: no enabled ospec
 * PreToolUse hook is configured, a plugin or group is missing its manifest or
 * disabled, or any discovered copy fails to stop a critical call for the user.
 */
function antigravityGuardRefusal({ root, home = os.homedir(), baseEnv = process.env, stops = stopsCriticalCall }) {
  const { checkedRoots, copies, failures } = ospecAntigravityHooks({ root, home });
  if (failures.length > 0) return { reason: failures.join("; "), fix: UPDATE };
  if (copies.length === 0) return { reason: `no ospec PreToolUse hook of Antigravity in ${checkedRoots.join(", ")}`, fix: UPDATE };
  const probeFailures = copies
    .filter((copy) => !stops(copy, { root, baseEnv }))
    .map((copy) => `ospec's PreToolUse hook in ${copy.hooksFile} lets it run, as one older than the run's permission policy does`);
  return probeFailures.length === 0 ? null : { reason: probeFailures.join("; "), fix: UPDATE };
}

function createAntigravityHost({ model = null, effort = null, baseEnv = process.env, resolveExecutable = () => resolveCli("agy"), run = runProcess, turnTimeoutMs = TURN_LIMIT_MS, turnIdleMs = null, home = os.homedir(), stops = stopsCriticalCall } = {}) {
  let executable = null;
  const resolve = () => {
    executable = executable || resolveExecutable();
    return executable;
  };
  // agy's warnings, such as a mode the account lacks, are no failure.
  const errorLine = async (options) => {
    const result = await run(options);
    return { ...result, stderr: firstLine(String(result.stderr || "").split("\n").filter((line) => !/^warning:/i.test(line.trim())).join("\n")) };
  };
  const turn = ({ cwd, prompt, sessionId = null, transcriptPath, signal = null, vars = {} }) =>
    headlessTurn({ run: errorLine, executable: resolve(), args: antigravityTurnArgs({ prompt, model, effort, sessionId }), cwd, env: sessionEnv(baseEnv, vars), input: "", transcriptPath, timeoutMs: turnTimeoutMs, idleMs: turnIdleMs, signal }, summarizeAntigravityTurn);
  const guardRefusal = (root) => antigravityGuardRefusal({ root, home, baseEnv, stops });
  return { name: "antigravity", reportsCost: false, reviewsActions: false, reviewNote: REVIEW_NOTE, efforts: EFFORTS, resolve, turn, guardRefusal, resumeCommand: (sessionId) => `agy --conversation ${sessionId}` };
}

module.exports = { antigravityGuardRefusal, antigravityTurnArgs, createAntigravityHost, ospecAntigravityHooks, parseAntigravityHookScript, stopsCriticalCall, summarizeAntigravityTurn };
