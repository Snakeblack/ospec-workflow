"use strict";

// E1.161. SessionStart and doctor share the settings diagnosis. Only the
// conductor tests a critical call before it creates or resumes a run.
const fs = require("node:fs");
const path = require("node:path");
const { PLUGIN_ID, claudeConfigDir } = require("./claude-router.js");

const UPDATE = "install or update ospec in Claude Code (npm run setup:claude), then run again";
const ENABLE = `enable ${PLUGIN_ID} in Claude Code (claude plugin enable ${PLUGIN_ID}) and remove conflicting overrides`;
const COMMAND = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/ospec-hooks-launch\.js" pre-tool-use(?: (--output-redaction))?$/;
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// Never print parse errors: settings can contain credentials.
function readObject(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 1024 * 1024) return null;
    const value = JSON.parse(fs.readFileSync(file, "utf8"));
    return isObject(value) ? value : null;
  } catch { return null; }
}

// A relative override belongs to the child process, whose cwd is the project.
function guardConfigDir(root, env, homedir) {
  const custom = env.CLAUDE_CONFIG_DIR;
  if (typeof custom === "string" && custom.trim() && !path.isAbsolute(custom)) return path.resolve(fs.realpathSync(root), custom);
  return claudeConfigDir({ env, homedir });
}

function claudeGuardSettings(root, config) {
  const issues = [];
  let enabled = false;
  const project = path.join(root, ".claude");
  for (const dir of new Set([config, project])) {
    let names;
    try {
      names = fs.readdirSync(dir).filter((name) => name.startsWith("settings") && name.endsWith(".json"));
      // Let the filesystem decide whether a case variant is the canonical file.
      for (const name of ["settings.json", "settings.local.json"]) {
        if (names.includes(name)) continue;
        try { if (fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false })) names.push(name); }
        catch { names.push(name); } // Report unreadable files below.
      }
      names.sort();
    } catch (error) {
      if (error.code !== "ENOENT") issues.push({ reason: `cannot inspect ${dir}`, fix: "make the Claude settings directory readable" });
      continue;
    }
    for (const name of names) {
      const data = readObject(path.join(dir, name));
      const file = path.join(dir, name).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "?");
      if (!data || (data.enabledPlugins !== undefined && !isObject(data.enabledPlugins)) || (data.env !== undefined && !isObject(data.env))) {
        issues.push({ reason: `cannot verify Claude settings in ${file}`, fix: "provide a readable JSON settings object (up to 1 MiB)" });
        continue;
      }
      const active = data.enabledPlugins?.[PLUGIN_ID];
      if (active !== undefined && active !== true) issues.push({ reason: `${file}: enabledPlugins does not enable ${PLUGIN_ID}`, fix: ENABLE });
      // A backup can reveal a disabling override but cannot establish activation.
      if (active === true && (name === "settings.json" || (dir === project && name === "settings.local.json"))) enabled = true;
      if (data.disableAllHooks !== undefined && data.disableAllHooks !== false) {
        issues.push({ reason: `${file}: disableAllHooks disables PreToolUse`, fix: "remove disableAllHooks or set it to false" });
      }
      if (["true", true].includes(data.env?.DISABLE_AGENT_SHIELD)) {
        issues.push({ reason: `${file}: env.DISABLE_AGENT_SHIELD disables ospec's guard`, fix: "remove DISABLE_AGENT_SHIELD from env" });
      }
    }
  }
  return { enabled, issues };
}

// Reconstruct argv for the two commands ospec ships. Never run manifest text.
function claudeHookArgs(entry) {
  if (entry?.type !== "command" || typeof entry.command !== "string") return null;
  const match = COMMAND.exec(entry.command);
  if (!match) return null;
  return match[1] ? ["pre-tool-use", match[1]] : ["pre-tool-use"];
}

function installedGuard(installPath) {
  if (typeof installPath !== "string" || !path.isAbsolute(installPath)) return null;
  if (readObject(path.join(installPath, ".claude-plugin", "plugin.json"))?.name !== "ospec-workflow") return null;
  const launcher = path.join(installPath, "scripts", "hooks", "ospec-hooks-launch.js");
  if (!fs.statSync(launcher, { throwIfNoEntry: false })?.isFile()) return null;
  const groups = readObject(path.join(installPath, "hooks", "hooks.json"))?.hooks?.PreToolUse;
  for (const group of Array.isArray(groups) ? groups : []) {
    if (![undefined, "", "*"].includes(group?.matcher) || group?.enabled === false || group?.disabled || !Array.isArray(group?.hooks)) continue;
    for (const entry of group.hooks) {
      const args = claudeHookArgs(entry);
      if (!args || entry.async || entry.once || entry.if !== undefined || entry.enabled === false || entry.disabled) continue;
      if (entry.timeout !== undefined && (!Number.isSafeInteger(entry.timeout) || entry.timeout < 1)) continue;
      return { installPath, launcher, args, timeout: Math.min(entry.timeout ?? 5, 5) * 1000 };
    }
  }
  return null;
}

function sameProject(root, project) {
  if (typeof project !== "string" || !path.isAbsolute(project)) return false;
  if (path.relative(root, project) === "") return true;
  try { return fs.realpathSync.native(root) === fs.realpathSync.native(project); }
  catch { return false; }
}

function claudeGuardRefusal(root, env, stops) {
  const config = guardConfigDir(root, env);
  const { enabled, issues } = claudeGuardSettings(root, config);
  if (issues.length) return issues[0];
  if (env.DISABLE_AGENT_SHIELD === "true") return { reason: "DISABLE_AGENT_SHIELD disables ospec's guard", fix: "unset DISABLE_AGENT_SHIELD" };
  const registry = path.join(config, "plugins", "installed_plugins.json");
  const entries = readObject(registry)?.plugins?.[PLUGIN_ID];
  const installs = Array.isArray(entries) ? entries.filter((entry) => {
    if (entry?.scope === "user") return true;
    return ["project", "local"].includes(entry?.scope) && sameProject(root, entry.projectPath);
  }) : [];
  if (!installs.length) return { reason: `no installation of ${PLUGIN_ID} for this project in ${registry}`, fix: UPDATE };
  if (!enabled) return { reason: `enabledPlugins does not enable ${PLUGIN_ID} for this project`, fix: ENABLE };
  for (const { installPath } of installs) {
    try {
      const guard = installedGuard(installPath);
      if (!guard) return { reason: `missing plugin or invalid PreToolUse hook for ${PLUGIN_ID} in ${registry}`, fix: UPDATE };
      if (!stops(guard)) return { reason: `PreToolUse in ${installPath} did not deny the probe and record its request`, fix: UPDATE };
    } catch {
      return { reason: `cannot verify PreToolUse for ${PLUGIN_ID} in ${registry}`, fix: UPDATE };
    }
  }
  return null;
}

module.exports = { claudeGuardRefusal, claudeGuardSettings, claudeHookArgs, guardConfigDir };
