"use strict";

// The OpenCode host of an automatic run (E1.110, REQ-idd-031): `opencode run
// --standalone`, with its own server, so stopping the process stops the agent,
// the prompt on stdin and the JSON events as transcript, resumed with
// `--session <id>`. OpenCode has no permission mode that reviews each action:
// `--auto` approves whatever its configuration does not deny. Its events leave
// out the cost of the turn's last step, so after each turn the session's cost
// so far comes from `opencode session export`. ospec's plugin guards each tool
// call, so a run starts only once every copy of it OpenCode loads stops a
// critical call for the user (E1.111, REQ-hooks-035).

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { PROBE_COMMAND, TURN_LIMIT_MS, headlessTurn, resolveCli, sessionEnv, stopsProbe } = require("./auto-hosts.js");
const { parseEvents, runProcess } = require("./headless-session.js");

const { opencodeConfigDir, opencodeHook, hookNode, usableHook } = require("./opencode-config.js");

const EXPORT_TIMEOUT_MS = 60 * 1000;
const QUOTA = /rate limit|usage limit|quota|\b429\b|insufficient (credits|balance)/i;
// OpenCode loads plugins from both directories of each configuration directory.
const PLUGIN_DIRS = Object.freeze(["plugin", "plugins"]);
const PROBE_TIMEOUT_MS = 4000;
// What the plugin ospec generates for OpenCode 2.x holds, which an older or
// foreign ospec.js lacks: its entry point and the hook that guards each call
// (scripts/lib/target-profiles/opencode-plugin.js).
const GUARD_MARKS = Object.freeze(["opencodeHook(here, subcommand,", "setup: setupOspecWorkflow", 'ctx.tool.hook("execute.before"']);
const PLUGIN_MAX_BYTES = 1024 * 1024;
const UPDATE = "install or update ospec in OpenCode (npm run setup:opencode), then run again";

function opencodeTurnArgs({ model = null, sessionId = null } = {}) {
  return [
    "run",
    "--standalone",
    "--format", "json",
    "--auto",
    ...(model ? ["--model", model] : []),
    ...(sessionId ? ["--session", sessionId] : []),
  ];
}

/** One turn's events: the session, the text of its last step and its error. */
function summarizeOpencodeTurn(bytes) {
  const events = parseEvents(bytes);
  const sessionId = events.find((event) => typeof event.sessionID === "string")?.sessionID || null;
  const lastStep = events.map((event) => event.type).lastIndexOf("step_start");
  const text = events.slice(lastStep + 1).filter((event) => event.type === "text" && event.part && typeof event.part.text === "string").map((event) => event.part.text).join("");
  const failure = [...events].reverse().find((event) => event.type === "error");
  if (failure) {
    const message = String(failure.error?.message || failure.error?.type || "error");
    return { session_id: sessionId, final_text: text, cost_usd: 0, is_error: true, error: message, quota_exhausted: QUOTA.test(message) };
  }
  if (events.length === 0) return { session_id: null, final_text: "", cost_usd: 0, is_error: true, error: "no event in the transcript", quota_exhausted: false };
  return { session_id: sessionId, final_text: text, cost_usd: 0, is_error: false, quota_exhausted: false };
}

/** OpenCode's configuration directories: the user's, OPENCODE_CONFIG_DIR when set and the repository's. */
function configDirs({ root, home, env }) {
  const config = vars => opencodeConfigDir({ homedir: () => home, env: vars, cwd: root });
  return [...new Set([config({ XDG_CONFIG_HOME: env.XDG_CONFIG_HOME }), config(env), path.join(root, ".opencode")])];
}

/** The copies of ospec's plugin OpenCode loads in `root`: each `ospec.js` of their plugin directories that is a regular file. */
function ospecPluginCopies({ root, home, env }, unreadable) {
  return configDirs({ root, home, env }).flatMap((dir) => PLUGIN_DIRS.map((name) => path.join(dir, name, "ospec.js"))).filter((file) => {
    try {
      return fs.statSync(file).isFile();
    } catch (error) {
      if (error.code !== "ENOENT") unreadable?.push(file);
      return false;
    }
  });
}

// Probe both paths a linked plugin can see. Either missing guard blocks auto.
function pluginBinaries(plugin, { extension = process.platform === "win32" ? ".exe" : "", exists = fs.existsSync, realpath = fs.realpathSync, home } = {}) {
  let real = plugin;
  try {
    real = realpath(plugin);
  } catch {
    return [];
  }
  const found = new Map();
  for (const file of new Set([path.resolve(plugin), path.resolve(real)])) {
    const binary = opencodeHook(path.dirname(file), "pre-tool-use", extension, path, exists);
    // Validate each spelling before deduplication can hide a redirected path.
    if (!exists(binary) || !usableHook(binary, fs, home)) return [];
    let key = binary;
    try {
      key = realpath(binary);
    } catch {
      // An unreadable link stays its own binary.
    }
    if (!found.has(key)) found.set(key, binary);
  }
  return [...found.values()];
}

/** True when `plugin` holds the guard of ospec's plugin for OpenCode 2.x, read only up to PLUGIN_MAX_BYTES. */
function guardsCalls(plugin) {
  try {
    const stat = fs.statSync(plugin);
    if (!stat.isFile() || stat.size > PLUGIN_MAX_BYTES) return false;
    const source = fs.readFileSync(plugin, "utf8");
    // Pin the generated bridge without executing the inspected plugin.
    return require("node:crypto").createHash("sha256").update(source.replace(/\r\n/g, "\n")).digest("hex") ===
      "bc5b37434df8fad094d2b3193c9fd783abd1cdb38b44a0949c51ad58aed026a2";
  } catch {
    return false;
  }
}

// The plugin selects Node from PATH. Pin the running interpreter first in
// both marked processes, including when Windows supplied several PATH keys.
function guardEnv(root, env) {
  if (process.platform !== "win32") return env;
  const node = fs.realpathSync.native(process.execPath);
  const dir = path.dirname(node);
  const outside = base => {
    const rel = path.relative(base, node);
    return path.isAbsolute(rel) || rel.startsWith(".." + path.sep);
  };
  if (!outside(root) || !outside(fs.realpathSync.native(root)) || dir.includes(";") ||
      path.basename(node).toLowerCase() !== "node.exe" || fs.lstatSync(node).nlink !== 1) {
    throw new Error("Run ospec with an external Node installation");
  }
  const clean = Object.fromEntries(Object.entries(env).filter(([key]) => !/^(path|node_options|node_path)$/i.test(key)));
  return { ...clean, PATH: [dir, env.PATH ?? env.Path].filter(Boolean).join(";") };
}

/**
 * True when `binary`, run as ospec's plugin runs it, denies a critical call of
 * a marked turn and leaves its request in the turn's directory, as the guard
 * of the run's permission policy does.
 */
function stopsCriticalCall(binary, { root, baseEnv, home, spawn = spawnSync, cwd = root, interpreter }) {
  return stopsProbe((marks) => {
    const input = JSON.stringify({ tool_name: "shell", tool_input: { command: PROBE_COMMAND } });
    const script = binary.endsWith(".js");
    if (!usableHook(binary, fs, home)) return false;
    try { baseEnv = guardEnv(root, baseEnv); } catch { return false; }
    const executable = script ? (interpreter ?? hookNode(baseEnv, path, fs.existsSync)) : binary;
    if (!executable) return false;
    const result = spawn(executable, [script ? binary : "pre-tool-use"], {
      cwd, input, env: sessionEnv(baseEnv, { ...marks, OSPEC_OUTPUT_REDACTION: "1" }), encoding: "utf8",
      timeout: PROBE_TIMEOUT_MS, killSignal: "SIGKILL", maxBuffer: 1024 * 1024, windowsHide: true, shell: false,
    });
    if (result.error || result.signal || result.status !== 0) return false;
    try {
      const verdict = JSON.parse(result.stdout || "{}")?.hookSpecificOutput;
      return verdict?.hookEventName === "PreToolUse" && verdict.permissionDecision === "deny";
    } catch {
      return false;
    }
  }, request => request.tool === "shell" && request.input.command === PROBE_COMMAND && Object.keys(request.input).length === 1);
}

/**
 * Why a run cannot start in `root` on OpenCode, or null: no configuration
 * directory holds ospec's plugin, or a copy of it is not one OpenCode 2.x
 * runs as a guard, has no guard of its own or one that does not stop a
 * critical call for the user, as one older than the run's permission policy
 * does. OpenCode 2.0.32 applies one copy, the user's when there is one, but
 * every copy must stop it.
 */
function opencodeGuardRefusal({ root, home = os.homedir(), baseEnv = process.env, stops = stopsCriticalCall }) {
  const copies = ospecPluginCopies({ root, home, env: baseEnv });
  if (copies.length === 0) return { reason: `no ospec plugin of OpenCode in ${configDirs({ root, home, env: baseEnv }).join(", ")}`, fix: UPDATE };
  const failures = copies.flatMap((plugin) => {
    if (!guardsCalls(plugin)) return [`ospec's plugin ${plugin} is not one OpenCode 2.x runs as a guard`];
    const binaries = pluginBinaries(plugin);
    if (binaries.length === 0) return [`ospec's plugin ${plugin} has no local guard`];
    return binaries.every((binary) => stops(binary, { root, baseEnv })) ? [] : [`ospec's plugin ${plugin} lets it run, as one older than the run's permission policy does`];
  });
  return failures.length === 0 ? null : { reason: failures.join("; "), fix: UPDATE };
}

function createOpencodeHost({ model = null, baseEnv = process.env, resolveExecutable, run = runProcess, turnTimeoutMs = TURN_LIMIT_MS, turnIdleMs = null, home = os.homedir(), stops = stopsCriticalCall } = {}) {
  let executable = null;
  const resolve = (root) => {
    // Checks or a previous turn may have redirected a Windows PATH entry.
    if (!resolveExecutable && process.platform === "win32") {
      return resolveCli("opencode", { root, pathEnv: baseEnv.PATH ?? baseEnv.Path ?? "" });
    }
    executable = executable || (resolveExecutable ? resolveExecutable() : resolveCli("opencode", { pathEnv: baseEnv.PATH ?? "" }));
    return executable;
  };

  // The session's cost so far, in USD.
  async function sessionCost(cwd, env, sessionId) {
    const exported = await run({ executable: resolve(cwd), args: ["session", "export", "--standalone", sessionId], cwd, env, input: "", timeoutMs: EXPORT_TIMEOUT_MS });
    if (exported.code !== 0) throw new Error(`opencode session export failed: ${exported.stderr.trim() || `exit ${exported.code}`}`);
    const cost = Number(JSON.parse(exported.stdout)?.info?.cost);
    if (!Number.isFinite(cost)) throw new Error("opencode session export gave no cost");
    return cost;
  }

  function turn({ cwd, prompt, sessionId = null, transcriptPath, signal = null, vars = {} }) {
    const env = guardEnv(cwd, sessionEnv(baseEnv, vars));
    return headlessTurn({ run, executable: resolve(cwd), args: opencodeTurnArgs({ model, sessionId }), cwd, env, input: prompt, transcriptPath, timeoutMs: turnTimeoutMs, idleMs: turnIdleMs, signal }, async (bytes) => {
      const summary = summarizeOpencodeTurn(bytes);
      if (!summary.session_id || signal?.aborted) return summary;
      try {
        return { ...summary, cost_usd: await sessionCost(cwd, env, summary.session_id) };
      } catch (error) {
        return { ...summary, is_error: true, error: summary.is_error ? `${summary.error}; ${error.message}` : error.message };
      }
    });
  }

  const guardRefusal = (root) => opencodeGuardRefusal({ root, home, baseEnv, stops });
  return { name: "opencode", reportsCost: true, reviewsActions: false, resolve, turn, guardRefusal, resumeCommand: (sessionId) => `opencode --session ${sessionId}` };
}

module.exports = { GUARD_MARKS, configDirs, createOpencodeHost, guardsCalls, opencodeGuardRefusal, opencodeTurnArgs, ospecPluginCopies, pluginBinaries, stopsCriticalCall, summarizeOpencodeTurn };
