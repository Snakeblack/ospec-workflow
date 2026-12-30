"use strict";

// `ospec doctor` (openspec/specs/idd/spec.md, REQ-idd-019): a read-only
// diagnosis of the installed hosts and the project. Every check reports a
// status (ok, info, warn, error); warnings and errors carry their cause and the
// action that fixes them. Nothing here writes: state files are parsed, never
// read through the store (which recovers interrupted writes), and the only
// processes spawned are `git rev-parse`, `git ls-files`, `git check-ignore`, `claude --version`,
// the read-only Engram probes, `opencode models --standalone` (which writes only OpenCode's
// own data and leaves no process behind) and the installed PreToolUse hook, run on a
// harmless Read outside the project. The one exception is `--repair`, which
// moves an unreadable IDD state aside so its change can resume (E1.46).
//
// The Claude Code checks live here; the other six hosts, in ospec-doctor-hosts.js.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { DEFAULT_MODE, STATE_FILE, resolveMode, validateState } = require("./idd-contract.js");
const { CONFIG_FILE, CONFIG_KEYS, IddConfigError, parseIddConfig } = require("./idd-config.js");
const { checkDeliveryOrder } = require("./idd-workspace.js");
const { statusOf } = require("./idd-next.js");
const { candidateCheckCommand, configureChecksStep } = require("./idd-checks-config.js");
const { readPrecommitStrict } = require("./precommit-strict.js");
const { gitHooksDir, GIT_HOOK_LINES } = require("./git-hooks-dir.js");
const { TARGETS: ENGRAM_TARGETS, isConfigured, isUnknown, detectEngram, parseJsonc } = require("./engram-detect.js");
const { missingAntigravityEngramAllowRules, missingEngramAllowRules } = require("./engram-claude-allow.js");
const { binaryCandidates, hostBinarySuffix } = require("../hooks/ospec-hooks-launch.js");
const { status: routerStatus } = require("./claude-router.js");
const { claudeGuardSettings, claudeHookArgs, guardConfigDir } = require("./claude-guard.js");
const { modelVocabulary } = require("./model-vocabulary.js");
const hosts = require("./ospec-doctor-hosts.js");
const { readUserModels } = require("./user-models.js");
const { INFERRED_PROFILE, readUserProfiles } = require("./user-profiles.js");

const DOCTOR_TARGETS = ["claude", ...hosts.HOST_TARGETS];
const ROUTER_BEGIN = "<!-- ospec-workflow:router:begin -->";
const ROUTER_END = "<!-- ospec-workflow:router:end -->";
// E0.4: what a host loads before any work starts must fit in 4 KB per target.
const ALWAYS_ON_BUDGET_BYTES = 4000;
const HOOK_GUARDS = [
  "DISABLE_AGENT_SHIELD",
  "DISABLE_GIT_COLLABORATION_GUARD",
  "DISABLE_OSPEC_ATTRIBUTION_CHECK",
  "DISABLE_OSPEC_PRECOMMIT",
  "DISABLE_SPEC_DRIFT_GUARD",
];
const SKILL_REFERENCE = /ospec-workflow:(?:sdd-orchestrator|idd)\b/;
const SDD_AGENT = /^sdd-[a-z0-9-]+\.md$/;
const ENGRAM_TIMEOUT_MS = 30000;
// The PreToolUse timeout of hooks/hooks.json; the launcher stops its child at 4 s.
const HOOK_PROBE_TIMEOUT_MS = 5000;
// Claude Code applies a PostToolUse `updatedToolOutput` to every tool since
// 2.1.121; before it, the secret a redacted Read exempts reaches the model.
const OUTPUT_REDACTION_MIN_CLAUDE = [2, 1, 121];

class DoctorUsageError extends Error {
  constructor(message) {
    super(message);
    this.code = "usage";
  }
}

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  } catch {
    return null;
  }
}

function readJson(file) {
  const text = readText(file);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function listDirs(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
}

function defaultSpawn(bin, args, options = {}) {
  return spawnSync(bin, args, { encoding: "utf8", shell: false, windowsHide: true, ...options });
}

// The version of the plugin or checkout the running CLI belongs to.
function runtimeVersion(runtimeRoot) {
  const plugin = readJson(path.join(runtimeRoot, ".claude-plugin", "plugin.json"));
  if (plugin?.version) return plugin.version;
  const pkg = readJson(path.join(runtimeRoot, "package.json"));
  return pkg?.name === "ospec-workflow" ? pkg.version : null;
}

function checkoutVersion(root) {
  const pkg = readJson(path.join(root, "package.json"));
  if (pkg?.name !== "ospec-workflow" || !fs.existsSync(path.join(root, "scripts", "configure", "cli.js"))) return null;
  return pkg.version;
}

function findRouterBlock(text) {
  const start = text.indexOf(ROUTER_BEGIN);
  if (start === -1) return null;
  const end = text.indexOf(ROUTER_END, start);
  if (end === -1) return null;
  const stop = end + ROUTER_END.length;
  return {
    body: text.slice(start + ROUTER_BEGIN.length, end).trim(),
    bytes: Buffer.byteLength(`${text.slice(start, stop)}\n`),
    outside: text.slice(0, start) + text.slice(stop),
  };
}

// --- Claude Code --------------------------------------------------------------

// `claudeDir` is the Claude Code configuration directory: CLAUDE_CONFIG_DIR
// or ~/.claude, as Claude Code and the router resolve it.
function detectClaude(claudeDir) {
  const file = path.join(claudeDir, "plugins", "installed_plugins.json");
  if (!fs.existsSync(file)) return null;
  const doc = readJson(file);
  if (!doc || typeof doc.plugins !== "object") return { file, installs: [], unreadable: true };
  const installs = [];
  for (const [id, entries] of Object.entries(doc.plugins)) {
    if (!id.startsWith("ospec-workflow@") || !Array.isArray(entries)) continue;
    for (const entry of entries) installs.push({ id, scope: entry.scope, version: entry.version, installPath: entry.installPath });
  }
  if (installs.length === 0) return null;
  for (const install of installs) {
    const manifest = install.installPath ? readJson(path.join(install.installPath, ".claude-plugin", "plugin.json")) : null;
    install.valid = Boolean(manifest);
    if (manifest?.version) install.version = manifest.version;
  }
  return { file, installs, primary: installs.find((install) => install.valid) || null };
}

function hasSddPackage(installPath) {
  try {
    return fs.readdirSync(path.join(installPath, "agents")).some((name) => SDD_AGENT.test(name));
  } catch {
    return false;
  }
}

// The same lookup as setup:claude: an npm `.cmd` shim cannot be spawned without
// a shell, so on Windows the WinGet package's claude.exe is the fallback.
function resolveClaudeCli({ spawn, env, platform }) {
  const candidates = ["claude", "claude.exe", "claude.cmd"];
  if (platform === "win32" && env.LOCALAPPDATA) {
    const packages = path.join(env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages");
    for (const entry of listDirs(packages).filter((name) => name.startsWith("Anthropic.ClaudeCode"))) {
      candidates.push(path.join(packages, entry, "claude.exe"));
    }
  }
  for (const bin of candidates) {
    const result = spawn(bin, ["--version"], { timeout: 10000, windowsHide: true }) || {};
    if (!result.error && result.status === 0) {
      const match = /(\d+)\.(\d+)\.(\d+)/.exec(result.stdout || "");
      return { bin, version: match ? match.slice(1).map(Number) : null };
    }
  }
  return null;
}

function claudePluginChecks(claude, add) {
  const label = (install) => `${install.id} (${install.scope || "?"}, ${install.version || "?"})`;
  const broken = claude.installs.filter((install) => !install.valid);
  if (claude.unreadable || broken.length) {
    add({
      id: "plugin",
      status: "error",
      cause: claude.unreadable
        ? `${claude.file} is not readable JSON`
        : broken.map((install) => `${label(install)} points to ${install.installPath}, which has no .claude-plugin/plugin.json`).join("; "),
      action: "Reinstall the plugin: `npm run setup:claude` in the ospec-workflow checkout, or `claude plugin install ospec-workflow@<marketplace>`.",
    });
  } else if (claude.installs.length > 1) {
    add({
      id: "plugin",
      status: "warn",
      detail: claude.primary.version,
      cause: `${claude.installs.length} installations: ${claude.installs.map(label).join(", ")}; Claude Code may load the outdated one`,
      action: "Keep one: `claude plugin uninstall <id> --scope <scope>` for the others.",
    });
  } else {
    add({ id: "plugin", status: "ok", detail: claude.primary.version });
  }
}

// The launcher answers a failed child with exit 0 and a fail-closed `ask`
// (ADR 0008), so only its `[ospec error]` line tells a broken hook apart.
function hookProbeFailure(result) {
  if (result.error) return String(result.error.code || result.error.message);
  if (result.signal) return result.signal;
  if (result.status !== 0) return `exit ${result.status}${result.stderr ? `: ${result.stderr.trim().slice(0, 200)}` : ""}`;
  const reported = /\[ospec error\][^\r\n]*/.exec(result.stderr || "");
  return reported ? reported[0] : null;
}

function claudeHookProbe(launcher, entry, { spawn, env, execPath }, add) {
  const cwd = os.tmpdir();
  const input = JSON.stringify({
    session_id: "ospec-doctor-probe",
    hook_event_name: "PreToolUse",
    tool_name: "Read",
    tool_input: { file_path: path.join(cwd, "ospec-doctor-probe") },
    cwd,
  });
  const started = Date.now();
  const options = {
    input,
    cwd,
    env: { ...env, OSPEC_TARGET: "" },
    timeout: HOOK_PROBE_TIMEOUT_MS,
    killSignal: "SIGKILL",
    windowsHide: true,
  };
  // Only replay the two commands we ship. Never evaluate manifest text in a shell.
  const command = claudeHookArgs(entry);
  const args = [launcher, "pre-tool-use"];
  let failure = hookProbeFailure(spawn(execPath, args, options) || {});
  if (!failure) {
    if (!command) {
      failure = "unrecognized PreToolUse command";
    } else {
      failure = hookProbeFailure(spawn("node", [launcher, ...command], options) || {});
    }
  }
  add(failure === null
    ? { id: "hook-responds", status: "ok", detail: `${Date.now() - started} ms` }
    : {
        id: "hook-responds",
        status: "error",
        cause: `the installed PreToolUse hook does not answer a harmless Read: ${failure}`,
        action: "Make sure node runs on the PATH used by Claude Code, then reinstall the plugin (`npm run setup:claude`) if needed.",
      });
}

function claudeRedactionCheck(hooksJson, cli, add) {
  if (!hooksJson.includes("--output-redaction")) return;
  const minimum = OUTPUT_REDACTION_MIN_CLAUDE.join(".");
  const version = cli?.version;
  const differs = version ? version.findIndex((part, index) => part !== OUTPUT_REDACTION_MIN_CLAUDE[index]) : -1;
  if (version && (differs === -1 || version[differs] > OUTPUT_REDACTION_MIN_CLAUDE[differs])) {
    add({ id: "output-redaction", status: "ok", detail: `Claude Code ${version.join(".")}` });
    return;
  }
  add({
    id: "output-redaction",
    status: "warn",
    cause: version
      ? `Claude Code ${version.join(".")} predates ${minimum}, which applies the PostToolUse redaction; a Read of a sensitive file runs without a prompt and its secret reaches the model`
      : `the version of the claude CLI could not be read; the hooks skip the prompt for a Read of a sensitive file because Claude Code ${minimum} or later redacts its output`,
    action: version
      ? `Update Claude Code to ${minimum} or later (\`claude update\`).`
      : `Make sure \`claude --version\` runs on PATH and reports ${minimum} or later, then run \`ospec doctor\` again.`,
  });
}

const CURSOR_GUARD_EVENTS = Object.freeze(["beforeShellExecution", "beforeReadFile", "preToolUse", "subagentStart"]);
const CURSOR_OSPEC_HOOK = /\b(?:ospec-hooks(?:\.exe|-launch\.js)?|pre-tool-use\.js)\b/i;

function cursorHookFailureCheck(installation, add) {
  const file = path.join(installation.root, installation.spec.hooks);
  if (!fs.existsSync(file)) return;
  const manifest = readJson(file);
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)
    || (manifest.hooks !== undefined && (!manifest.hooks || typeof manifest.hooks !== "object" || Array.isArray(manifest.hooks)))) {
    add({
      id: "hook-failure",
      status: "warn",
      cause: `${file} cannot be read as JSON; Cursor PreToolUse failClosed policy cannot be verified.`,
      action: "Reinstall Cursor hooks (`npm run setup:cursor`) so PreToolUse entries set failClosed: true.",
    });
    return;
  }
  const hooks = manifest.hooks || {};
  const missing = CURSOR_GUARD_EVENTS.filter((event) => {
    const entries = Array.isArray(hooks[event]) ? hooks[event] : [];
    return entries.some((entry) => typeof entry?.command === "string" && CURSOR_OSPEC_HOOK.test(entry.command) && entry.failClosed !== true);
  });
  if (missing.length > 0) {
    add({
      id: "hook-failure",
      status: "warn",
      cause: `Cursor PreToolUse hook(s) ${missing.join(", ")} in ${file} do not set failClosed: true, so launch or timeout failures may allow uninspected calls.`,
      action: "Reinstall Cursor hooks (`npm run setup:cursor`) so PreToolUse entries set failClosed: true.",
    });
  }
}

function claudeHookChecks(primary, { platform, arch, spawn, env, execPath, cli }, add) {
  const hooksJson = readJson(path.join(primary.installPath, "hooks", "hooks.json"));
  const hooksDir = path.join(primary.installPath, "scripts", "hooks");
  const entry = hooksJson?.hooks?.PreToolUse?.[0]?.hooks?.[0];
  if (typeof entry?.command !== "string" || !entry.command.includes("ospec-hooks-launch.js") || !fs.existsSync(path.join(hooksDir, "ospec-hooks-launch.js"))) {
    add({
      id: "hooks",
      status: "error",
      cause: `the installed plugin has no hooks/hooks.json wired to scripts/hooks/ospec-hooks-launch.js (${primary.installPath})`,
      action: "Reinstall the plugin (`npm run setup:claude`); without hooks there is no session memory or guard.",
    });
    return;
  }
  const native = binaryCandidates(hooksDir, hostBinarySuffix(platform, arch)).some((file) => fs.existsSync(file));
  add(native
    ? { id: "hooks", status: "ok" }
    : {
        id: "hooks",
        status: "info",
        detail: `no native ospec-hooks binary for ${platform}/${arch}; hooks run on the Node fallback`,
        action: "Install from the marketplace release, or copy a built ospec-hooks binary into scripts/hooks/, for faster hooks.",
      });
  const [major, minor, patch] = cli?.version || [];
  const supported = major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 295)));
  if (!supported || entry?.onFailure !== "block") {
    add({
      id: "hook-failure", status: "warn",
      cause: "PreToolUse launch failures may allow uninspected calls.",
      action: "Use Claude Code 2.1.295 or later and reinstall ospec with onFailure set to block.",
    });
  }
  claudeHookProbe(path.join(hooksDir, "ospec-hooks-launch.js"), entry, { spawn, env, execPath }, add);
  claudeRedactionCheck(entry?.command || "", cli, add);
}

// claude-router: the router is <config>/rules/ospec-workflow.md, an old block
// in <config>/CLAUDE.md or the project's team file. The doctor only reads;
// `ospec router` writes.
const ROUTER_INSTALL = "Run `ospec router install` (`! ospec router install` inside Claude Code; from a checkout, `npm run setup:claude`)";

function routerCheck(user, project, version) {
  const legacy = user.legacy;
  if (user.file === "current" || user.file === "present") return { id: "router", status: "ok", detail: user.path };
  if (user.file === "outdated") {
    const origin = user.published_version ? `is the one published by ospec ${user.published_version}` : `was written by ospec ${user.written_version || "?"}`;
    return {
      id: "router",
      status: "warn",
      cause: `the router in ${user.path} ${origin} and differs from the router of the installed plugin (${version})`,
      action: "Start a new Claude Code session, which refreshes it, or run `ospec router install`.",
    };
  }
  if (user.file === "modified") {
    return {
      id: "router",
      status: "warn",
      cause: `${user.path} differs from every router ospec published up to the installed plugin (${version}), so ospec does not refresh it`,
      action: "Run `ospec router install --force` to replace it, or keep it as it is.",
    };
  }
  if (legacy?.state === "current") return { id: "router", status: "ok", detail: `old block in ${legacy.path}; \`ospec router install\` moves it to ${user.path}` };
  if (legacy?.state === "outdated") {
    return {
      id: "router",
      status: "warn",
      cause: `the router block in ${legacy.path} differs from the router of the installed plugin (${version})`,
      action: `Run \`ospec router install\`; it writes ${user.path} and takes the block out.`,
    };
  }
  if (legacy?.state === "broken") {
    return {
      id: "router",
      status: "warn",
      cause: `${legacy.path} has the router begin marker but no end marker`,
      action: "Fix the block by hand, then run `ospec router install`.",
    };
  }
  if (project?.file === "current") return { id: "router", status: "ok", detail: `team router ${project.path}` };
  if (project?.file === "differs") {
    return {
      id: "router",
      status: "warn",
      cause: `the team router ${project.path} differs from the router of the installed plugin (${version})`,
      action: "Run `ospec router install --scope project --force` and commit it, if the team agrees.",
    };
  }
  if (user.declined) {
    return { id: "router", status: "info", detail: "turned off with `ospec router off`: IDD is not the default flow", action: "Run `ospec router install` to turn it back on." };
  }
  return {
    id: "router",
    status: "warn",
    cause: `no ospec router in ${user.path}, so IDD is not the default flow in Claude Code`,
    action: `${ROUTER_INSTALL}; \`ospec router off\` stops the notice instead.`,
  };
}

function duplicateCheck(user, project, outside, claudeMd) {
  const reference = SKILL_REFERENCE.exec(outside);
  if (reference) {
    return {
      id: "router-duplicate",
      status: "warn",
      cause: `text outside the router block in ${claudeMd} also loads ospec skills (${reference[0]}), duplicating the router`,
      action: `Remove that section from ${claudeMd}; the router already routes IDD and SDD.`,
    };
  }
  if (user.file !== "absent" && user.legacy) {
    return {
      id: "router-duplicate",
      status: "warn",
      cause: `the router is both in ${user.path} and in a block of ${user.legacy.path}`,
      action: "Run `ospec router install`; it takes the block out.",
    };
  }
  if (user.file !== "absent" && project && project.file !== "absent") {
    return {
      id: "router-duplicate",
      status: "warn",
      cause: `both ${user.path} and the team router ${project.path} load in this project`,
      action: "Keep one: `ospec router remove` takes yours out.",
    };
  }
  return { id: "router-duplicate", status: "ok" };
}

function claudeRouterChecks(primary, { claudeDir, root }, add) {
  const { user, project } = routerStatus({ pluginRoot: primary.installPath, configDir: claudeDir, root });
  const claudeMd = path.join(claudeDir, "CLAUDE.md");
  const text = readText(claudeMd) || "";
  const block = findRouterBlock(text);
  add(routerCheck(user, project, primary.version));
  add(duplicateCheck(user, project, block ? block.outside : text, claudeMd));
  const bytes = user.file !== "absent" ? user.bytes : block ? block.bytes : project?.bytes || 0;
  add(bytes > ALWAYS_ON_BUDGET_BYTES
    ? {
        id: "budget",
        status: "warn",
        detail: `${bytes} B`,
        cause: `the router is ${bytes} B, over the ${ALWAYS_ON_BUDGET_BYTES} B always-on budget of E0.4`,
        action: "Reinstall the current router (`ospec router install`); if it is still over budget, report it.",
      }
    : { id: "budget", status: "ok", detail: `${bytes} B` });
}

// claude-mod (E1.80): the optional ospec-workflow-mod sets OSPEC_CLAUDE_MOD, its
// version, for every process a Claude Code session starts, so a doctor run from
// the session sees it active. ospec works the same without the mod: an
// installed mod without the variable is an info, and with neither there is no
// line.
const CLAUDE_MOD_ID = "ospec-workflow-mod@";

function claudeModInstall(claudeDir) {
  const doc = readJson(path.join(claudeDir, "plugins", "installed_plugins.json"));
  if (!doc || typeof doc.plugins !== "object") return null;
  for (const [id, entries] of Object.entries(doc.plugins)) {
    if (id.startsWith(CLAUDE_MOD_ID) && Array.isArray(entries) && entries.length) return { id, version: entries[0].version };
  }
  return null;
}

function claudeModCheck({ claudeDir, env }, add) {
  if (env.OSPEC_CLAUDE_MOD) {
    add({ id: "claude-mod", status: "ok", detail: env.OSPEC_CLAUDE_MOD });
    return;
  }
  const install = claudeModInstall(claudeDir);
  if (!install) return;
  add({
    id: "claude-mod",
    status: "info",
    detail: `${install.id} ${install.version || "?"} installed, not active in this process`,
    cause: "OSPEC_CLAUDE_MOD is not set: the doctor runs outside a Claude Code session, the session started with --safe-mode, or Claude Code is older than 2.1.286, which loads no mod",
    action: "Run `! ospec doctor` in a Claude Code session, on 2.1.286 or later and without --safe-mode, to see it active.",
  });
}

function allowRulesIssueFor(file, missingFn, { script, missingCause }) {
  const text = readText(file);
  let settings = {};
  let result;
  if (text !== null) {
    try { settings = JSON.parse(text); } catch { result = { ok: false, reason: "invalid JSON" }; }
  }
  result ||= settings && typeof settings === "object" && !Array.isArray(settings)
    ? missingFn(settings)
    : { ok: false, reason: "not a JSON object" };
  if (!result.ok) {
    return { cause: `${file} cannot be read (${result.reason}), so the Engram allow rules for auto mode cannot be checked`, action: `Fix the file and run \`npm run ${script}\` again.` };
  }
  if (result.missing.length === 0) return null;
  return {
    cause: missingCause(file, result.missing.length),
    action: `Run \`npm run ${script}\` from the ospec-workflow checkout, or add the allow rules listed in the Engram section of docs/plugin-installation.md; list a tool under permissions.ask or deny to keep it reviewed.`,
  };
}

// #475: the engram@engram hook rewrites the input of its write tools, and Claude
// Code's auto mode can deny such a call unless an allow rule resolves it first.
function engramAllowRulesIssue(claudeDir) {
  return allowRulesIssueFor(path.join(claudeDir, "settings.json"), missingEngramAllowRules, {
    script: "setup:claude",
    missingCause: (file, count) => `${file} lacks ${count} allow rule(s) for Engram write tools, so Claude Code's auto mode can deny memory writes (the engram hook rewrites their input)`,
  });
}

function antigravityEngramAllowRulesIssue(home) {
  return allowRulesIssueFor(path.join(home, ".gemini", "antigravity-cli", "settings.json"), missingAntigravityEngramAllowRules, {
    script: "setup:antigravity",
    missingCause: (file, count) => `${file} lacks ${count} allow rule(s) for non-destructive Engram tools, so Antigravity may prompt on every memory call`,
  });
}

function claudeEngramCheck({ spawn, home, env, platform, cli, claudeDir }, add) {
  const detection = detectEngram({
    target: "claude",
    spawn,
    hostBin: cli?.bin || null,
    homedir: () => home,
    env,
    platform,
    timeoutMs: ENGRAM_TIMEOUT_MS,
  });
  if (!detection.binary.found) {
    add({
      id: "engram",
      status: "info",
      detail: "engram binary not found; session memory is optional",
      action: "To enable it, install Engram and run `npm run setup:claude` again.",
    });
  } else if (isUnknown(detection)) {
    add({
      id: "engram",
      status: "warn",
      cause: "the Claude Code plugin or MCP list could not be read",
      action: "Make sure the `claude` CLI is on PATH and run `ospec doctor` again.",
    });
  } else if (!isConfigured(detection)) {
    const missing = [detection.protocol !== "registered" ? "engram@engram plugin" : null, detection.mcp !== "registered" ? "MCP server" : null].filter(Boolean);
    add({
      id: "engram",
      status: "warn",
      cause: `Engram ${detection.binary.version || ""} is installed but Claude Code lacks: ${missing.join(", ")}`.replace("  ", " "),
      action: "Run `engram setup claude-code`.",
    });
  } else {
    const issues = [
      detection.doctor === "warn" || detection.doctor === "error"
        ? { cause: `\`engram doctor\` reports ${detection.doctor}`, action: "Run `engram doctor` and follow its advice." }
        : null,
      engramAllowRulesIssue(claudeDir),
    ].filter(Boolean);
    add(issues.length > 0
      ? { id: "engram", status: "warn", cause: issues.map((issue) => issue.cause).join("; "), action: issues.map((issue) => issue.action).join(" ") }
      : { id: "engram", status: "ok", detail: detection.binary.version || "" });
  }
}

// --- Engram on the other hosts ------------------------------------------------

// Engram binaries are probed once for every host: `engram version` and
// `engram doctor` answer the same whichever host asks.
function sharedEngramSpawn(spawn) {
  const cache = new Map();
  return (bin, args, options) => {
    if (!/^engram(?:\.exe)?$/i.test(path.basename(String(bin))) || args[0] === "hook") return spawn(bin, args, options);
    const key = [bin, ...args].join("\0");
    if (!cache.has(key)) cache.set(key, spawn(bin, args, options));
    return cache.get(key);
  };
}

// The Codex CLI lists its plugins (the Engram protocol). On Windows npm installs
// a `.cmd` shim that cannot be spawned without a shell: run its JS entry instead.
function resolveCodexBin({ spawn, env, platform, execPath }) {
  const candidates = ["codex"];
  if (platform === "win32") {
    for (const dir of String(env.PATH || env.Path || "").split(";").filter(Boolean)) {
      const exe = path.join(dir, "codex.exe");
      if (fs.existsSync(exe)) candidates.push(exe);
      const entry = path.join(dir, "node_modules", "@openai", "codex", "bin", "codex.js");
      if (fs.existsSync(path.join(dir, "codex.cmd")) && fs.existsSync(entry)) candidates.push({ command: execPath, args: [entry] });
    }
  }
  for (const bin of candidates) {
    const [command, prefix] = typeof bin === "string" ? [bin, []] : [bin.command, bin.args];
    const result = spawn(command, [...prefix, "--version"], { timeout: 10000, windowsHide: true }) || {};
    if (!result.error && result.status === 0) return bin;
  }
  return null;
}

function codexMemoryIssues(detection) {
  const issues = [];
  if (detection.doctor === "timeout") {
    issues.push({ cause: "Engram store diagnostic timed out", action: "Run engram doctor separately. This does not identify a failed hook." });
  }
  if (detection.lifecycle === "unknown") {
    const probes = detection.lifecycleChecks.filter(c => c.state === "unknown").map(c => c.action + " (" + c.reason + ")");
    issues.push({ cause: "Unverified Engram hooks: " + probes.join(", "), action: "Check Engram and review /hooks in Codex." });
  }
  const causes = {
    prompt: "UserPromptSubmit can exceed 2 s starting PowerShell",
    end: "SessionEnd can exceed the 3 s cap starting another PowerShell",
    pin: "Engram's Windows executable marker is not on the first line of config.toml",
    unreadable: "Cannot read Engram's Windows hooks",
  };
  if (detection.hookRisks?.length) {
    issues.push({
      cause: detection.hookRisks.map(key => causes[key]).join("; "),
      action: "Review Engram in /hooks. Check the installed launcher and config.toml before running engram setup codex. Optional memory can be skipped.",
    });
  }
  return issues;
}

function hostEngramCheck(target, context, add) {
  const spec = ENGRAM_TARGETS[target];
  const detection = detectEngram({
    target,
    spawn: context.engramSpawn,
    hostBin: target === "codex" ? resolveCodexBin(context) : null,
    homedir: () => context.home,
    env: context.env,
    platform: context.platform,
    timeoutMs: context.engramTimeoutMs,
  });
  const setup = spec.agent ? `\`engram setup ${spec.agent}\`` : `\`npm run ${spec.script}\` in the ospec-workflow checkout`;
  if (!detection.binary.found) {
    add({
      id: "engram",
      status: "info",
      detail: "engram binary not found; session memory is optional",
      action: `To enable it, install Engram and run \`npm run ${spec.script}\` again.`,
    });
  } else if (isUnknown(detection)) {
    add({
      id: "engram",
      status: "warn",
      cause: `the ${spec.label} Engram configuration could not be read`,
      action: target === "codex" ? "Make sure the `codex` CLI is on PATH and run `ospec doctor` again." : `Check the ${spec.label} configuration files, then run ${setup}.`,
    });
  } else if (!isConfigured(detection)) {
    const missing = [
      detection.protocol === "absent" ? spec.protocol : null,
      detection.mcp !== "registered" ? "MCP server" : null,
    ].filter(Boolean);
    add({
      id: "engram",
      status: "warn",
      cause: `Engram ${detection.binary.version || ""} is installed but ${spec.label} lacks: ${missing.join(", ")}`.replace("  ", " "),
      action: `Run ${setup}.`,
    });
  } else if (target === "codex" && detection.lifecycle === "unsupported") {
    add({
      id: "engram",
      status: "warn",
      cause: "the Engram binary does not support the Codex session hooks (`engram hook codex-*`)",
      action: "Update Engram, then run `engram setup codex`.",
    });
  } else {
    const issues = [
      detection.doctor === "warn" || detection.doctor === "error"
        ? { cause: `\`engram doctor\` reports ${detection.doctor}`, action: "Run `engram doctor` and follow its advice." }
        : null,
      ...(target === "codex" ? codexMemoryIssues(detection) : []),
      target === "antigravity" ? antigravityEngramAllowRulesIssue(context.home) : null,
    ].filter(Boolean);
    add(issues.length > 0
      ? { id: "engram", status: "warn", cause: issues.map((issue) => issue.cause).join("; "), action: issues.map((issue) => issue.action).join(" ") }
      : { id: "engram", status: "ok", detail: detection.binary.version || "" });
  }
}

// --- project ----------------------------------------------------------------

function readConfig(root, add) {
  const file = path.join(root, ...CONFIG_FILE.split("/"));
  const text = readText(file);
  if (text === null) {
    add({ id: "idd-config", status: "ok", detail: `no ${CONFIG_FILE}; defaults apply` });
    return {};
  }
  try {
    const config = checkDeliveryOrder(root, parseIddConfig(text));
    add({ id: "idd-config", status: "ok" });
    return config;
  } catch (error) {
    if (!(error instanceof IddConfigError)) throw error;
    add({
      id: "idd-config",
      status: "error",
      cause: `${CONFIG_FILE}: ${error.message}`,
      action: `Fix ${CONFIG_FILE}: its keys are ${CONFIG_KEYS.join(", ")} (REQ-idd-013).`,
    });
    return null;
  }
}

// --repair moves an unreadable state aside, only from its whitelist:
// idd/<id>/state.yaml outside the archive, a regular file in a real
// directory, renamed to state.yaml.corrupt-<time> and never over an earlier
// copy. The change resumes from its .bak, which reading it restores, or from a
// new intent with the same id; change.md stays.
function quarantineState(root, id, rel, problem) {
  const dir = path.join(root, "idd", id);
  const file = path.join(dir, STATE_FILE);
  const subject = { id: "idd-change", subject: id };
  let regular = false;
  try {
    regular = fs.lstatSync(dir).isDirectory() && fs.lstatSync(file).isFile();
  } catch {}
  if (!regular) {
    return {
      ...subject,
      status: "error",
      cause: `${rel}: ${problem}; it is not a regular file, and --repair moves only a regular state`,
      action: `Restore ${rel} by hand from version control; only the ospec CLI writes it.`,
    };
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  let aside = `${file}.corrupt-${stamp}`;
  for (let copy = 2; fs.existsSync(aside); copy += 1) aside = `${file}.corrupt-${stamp}-${copy}`;
  const relAside = `idd/${id}/${path.basename(aside)}`;
  try {
    fs.renameSync(file, aside);
  } catch (error) {
    return {
      ...subject,
      status: "error",
      cause: `${rel}: ${problem}; moving it to ${relAside} failed (${error.message})`,
      action: `Restore ${rel} from version control; only the ospec CLI writes it.`,
    };
  }
  return {
    ...subject,
    status: "warn",
    cause: `${rel}: ${problem}; moved aside to ${relAside}`,
    action: fs.existsSync(`${file}.bak`)
      ? `Resume with \`ospec status --change ${id}\`; the CLI restores the last committed state from ${rel}.bak.`
      : `Resume with \`ospec record intent --change ${id} …\` (change.md stays), or restore the committed state with \`git checkout -- ${rel}\` if git tracks it.`,
  };
}

function iddChangeChecks(root, add, { repair = false } = {}) {
  const base = path.join(root, "idd");
  let openChanges = 0;
  for (const id of listDirs(base).filter((name) => name !== "archive")) {
    const file = path.join(base, id, STATE_FILE);
    const text = readText(file);
    const rel = `idd/${id}/${STATE_FILE}`;
    if (text === null) {
      add(fs.existsSync(`${file}.bak`)
        ? {
            id: "idd-change",
            subject: id,
            status: "warn",
            cause: `an interrupted write left only ${rel}.bak`,
            action: `Run \`ospec status --change ${id}\`; the CLI restores the last committed state.`,
          }
        : {
            id: "idd-change",
            subject: id,
            status: "warn",
            cause: `idd/${id}/ has no ${STATE_FILE}`,
            action: `Open it with \`ospec record intent --change ${id} …\`, or remove the directory if it is not a change.`,
          });
      continue;
    }
    let state = null;
    let problem = null;
    try {
      state = JSON.parse(text);
      const { ok, errors } = validateState(state);
      if (!ok) problem = errors.join("; ");
      else if (state.change !== id) problem = `declares change ${state.change}`;
    } catch (error) {
      problem = `not readable idd-state (${error.message})`;
    }
    if (problem) {
      add(repair
        ? quarantineState(root, id, rel, problem)
        : {
            id: "idd-change",
            subject: id,
            status: "error",
            cause: `${rel}: ${problem}`,
            action: `Move it aside with \`ospec doctor --repair\` and resume the change, or restore ${rel} from version control; only the ospec CLI writes it.`,
          });
    } else if (state.status === "closed") {
      add({
        id: "idd-change",
        subject: id,
        status: "warn",
        cause: `closed at ${state.closed_at} but still outside idd/archive/: the close was interrupted`,
        action: `Run \`ospec close --change ${id}\`; it finishes the move.`,
      });
    } else if (state.status === "abandoned") {
      add({
        id: "idd-change",
        subject: id,
        status: "warn",
        cause: `abandoned at ${state.abandoned.at} but still outside idd/archive/: the archive was interrupted`,
        action: `Run \`ospec abandon --change ${id}\`; it finishes the move.`,
      });
    } else {
      openChanges += 1;
      const [summary] = statusOf([state]).changes;
      const pending = summary.obligations.pending.join(", ") || "none";
      const gates = summary.open_gates.join(", ") || "none";
      add({
        id: "idd-change",
        subject: id,
        status: "info",
        detail: `open; pending: ${pending}; open gates: ${gates}`,
        action: `Continue with \`ospec next --change ${id}\`.`,
      });
    }
  }
  return openChanges;
}

function sddChanges(root) {
  const base = path.join(root, "openspec", "changes");
  return listDirs(base)
    .filter((name) => name !== "archive")
    .map((name) => {
      const status = /^status:\s*(.+)$/m.exec(readText(path.join(base, name, "state.yaml")) || "");
      return { name, status: status ? status[1].trim().replace(/^["']|["']$/g, "") : null };
    });
}

function sddPackageCheck({ mode, changes, hostsWithoutSdd }, add) {
  if (mode !== "sdd" && changes.length === 0) return;
  if (hostsWithoutSdd.length === 0) {
    add({ id: "sdd-package", status: "ok" });
    return;
  }
  const action = "Reinstall ospec-workflow with `--with-sdd` (for example `npm run setup:claude -- --with-sdd` in the ospec-workflow checkout).";
  const hosts = hostsWithoutSdd.join(", ");
  add(mode === "sdd"
    ? { id: "sdd-package", status: "error", cause: `mode: sdd, but ${hosts} has no SDD package installed`, action }
    : { id: "sdd-package", status: "warn", cause: `openspec/changes/ holds SDD changes, but ${hosts} has no SDD package to continue them`, action });
}

// `hooks` is gitHooksDir's answer: in a linked worktree, the main repository's
// shared folder; with core.hooksPath, that folder.
function gitHookText(hooks, name) {
  return (hooks && readText(path.join(hooks.dir, name))) || "";
}

function strictTddCheck(root, hooks, add) {
  const decision = readPrecommitStrict(root);
  const hookInstalled = gitHookText(hooks, "pre-commit").includes("pre-commit-hook.js");
  if (!hookInstalled) {
    if (decision.activeStrict) {
      add({ id: "strict-tdd-hook", status: "ok", detail: "no ospec pre-commit hook installed" });
    }
    return;
  }
  if (!decision.activeStrict && !decision.contradiction) return;
  if (decision.contradiction) {
    const followed = decision.active === "idd" ? "`strict_tdd` in idd/config.yaml" : "`testing.tdd_mode` in openspec/config.yaml";
    const other = decision.active === "idd" ? "`testing.tdd_mode` in openspec/config.yaml" : "`strict_tdd` in idd/config.yaml";
    add({
      id: "strict-tdd-hook",
      status: "warn",
      cause: `the pre-commit hook follows ${followed} and the other source, ${other}, says the opposite`,
      action: "Make the two declarations agree, or set `mode: sdd` when OpenSpec should decide the hook and leave `mode` unset when IDD should.",
    });
    return;
  }
  add({ id: "strict-tdd-hook", status: "ok" });
}

// The hooks make .ospec/ ignore itself (.ospec/.gitignore), which ignores its
// contents, not the directory: the probe is a file inside it. Ignoring never
// untracks what a commit already holds, so tracked files are named first.
function sessionDirCheck(root, spawn, add) {
  if (!fs.existsSync(path.join(root, ".ospec"))) return;
  const tracked = spawn("git", ["ls-files", "--", ".ospec"], { cwd: root, timeout: 10000, windowsHide: true }) || {};
  if (tracked.error || tracked.status !== 0) return; // not a git work tree
  if (String(tracked.stdout || "").trim() !== "") {
    add({
      id: "session-dir",
      status: "warn",
      cause: "git tracks files under .ospec/, so every hook run leaves the tree dirty",
      action: "Run `git rm -r --cached .ospec` and commit.",
    });
    return;
  }
  const result = spawn("git", ["check-ignore", "-q", ".ospec/session/latest.md"], { cwd: root, timeout: 10000, windowsHide: true }) || {};
  if (result.error || (result.status !== 0 && result.status !== 1)) return;
  add(result.status === 0
    ? { id: "session-dir", status: "ok" }
    : {
        id: "session-dir",
        status: "warn",
        cause: "the ospec hooks write session data to .ospec/, which git does not ignore",
        action: "Add `.ospec/` to .gitignore.",
      });
}

function hookGuardCheck(env, add) {
  const off = HOOK_GUARDS.filter((name) => env[name] === "true");
  add(off.length
    ? {
        id: "hook-guards",
        status: "warn",
        detail: off.join(", "),
        cause: `${off.join(", ")} switch off ospec guards for every hook run from this environment`,
        action: `Unset them (for example \`unset ${off[0]}\`) unless they are off on purpose.`,
      }
    : { id: "hook-guards", status: "ok" });
}

// --- checkout -----------------------------------------------------------------

function checkoutChecks(root, hooks, version, claude, others, add) {
  const dist = readJson(path.join(root, "dist", "claude-marketplace", "plugins", "ospec-workflow", ".claude-plugin", "plugin.json"));
  if (dist?.version) {
    add(dist.version === version
      ? { id: "dist-drift", subject: "claude", status: "ok", detail: version }
      : {
          id: "dist-drift",
          subject: "claude",
          status: "warn",
          cause: `dist/claude-marketplace was built from ${dist.version}; the checkout is ${version}`,
          action: "Run `npm run setup:claude`; it rebuilds dist/ and reinstalls.",
        });
  }
  if (claude?.primary) {
    add(claude.primary.version === version
      ? { id: "install-drift", subject: "claude", status: "ok", detail: version }
      : {
          id: "install-drift",
          subject: "claude",
          status: "warn",
          cause: `Claude Code runs ospec-workflow ${claude.primary.version}; the checkout is ${version}`,
          action: "Run `npm run setup:claude`, then /reload-plugins or restart Claude Code.",
        });
  }
  hosts.installDriftChecks(version, others, add);
  if (!hooks) return; // not a git work tree
  const missing = Object.keys(GIT_HOOK_LINES).filter((name) => !gitHookText(hooks, name).includes(`${name}-hook.js`));
  if (missing.length === 0) {
    add({ id: "git-hooks", status: "ok" });
    return;
  }
  // setup:git-hooks never writes a core.hooksPath folder: the user adds the lines.
  add(hooks.custom
    ? {
        id: "git-hooks",
        status: "warn",
        cause: `core.hooksPath points to ${hooks.dir}, where the repository's ${missing.join(" and ")} hook is not installed`,
        action: `Add ${missing.map((name) => `\`${GIT_HOOK_LINES[name]}\` to ${path.join(hooks.dir, name)}`).join(" and ")}; ospec does not write a core.hooksPath folder.`,
      }
    : {
        id: "git-hooks",
        status: "warn",
        cause: `the repository's ${missing.join(" and ")} hook is not installed`,
        action: "Run `npm run setup:git-hooks` (`npm install` runs it too).",
      });
}

// --- entry ------------------------------------------------------------------

async function runDoctor({
  root = process.cwd(),
  home = os.homedir(),
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  spawn = defaultSpawn,
  target = null,
  repair = false,
  runtimeRoot = path.resolve(__dirname, "..", ".."),
  execPath = process.execPath,
} = {}) {
  if (target && !DOCTOR_TARGETS.includes(target)) {
    throw new DoctorUsageError(`unknown target: ${target} (one of ${DOCTOR_TARGETS.join(", ")})`);
  }
  const checks = [];
  const adder = (scope) => (check) => checks.push({ scope, ...check });

  const version = runtimeVersion(runtimeRoot);
  adder("runtime")({ id: "runtime", status: "info", detail: `${version || "unknown version"} at ${runtimeRoot}` });

  const claudeDir = guardConfigDir(root, env, () => home);
  const claude = detectClaude(claudeDir);
  const others = hosts.detectHosts({ home, env, platform, root, parseJsonc });
  const checkout = checkoutVersion(root);
  const hooks = gitHooksDir(root, spawn);
  if (checkout) checkoutChecks(root, hooks, checkout, claude, others, adder("checkout"));

  const project = adder("project");
  const config = readConfig(root, project);
  const mode = config ? resolveMode({ projectMode: config.mode }) : DEFAULT_MODE;
  project({ id: "mode", status: "info", detail: mode });
  const changes = sddChanges(root);
  const hostsWithoutSdd = [
    ...(claude?.primary && !hasSddPackage(claude.primary.installPath) ? ["claude"] : []),
    ...hosts.hostsWithoutSdd(others),
  ];
  sddPackageCheck({ mode, changes, hostsWithoutSdd }, project);
  const openIddChanges = iddChangeChecks(root, project, { repair });
  if (config && openIddChanges > 0 && !config.checks?.length) {
    project({
      id: "idd-checks",
      status: "warn",
      cause: `no checks declared in ${CONFIG_FILE}; open IDD changes cannot close without check evidence`,
      action: configureChecksStep(candidateCheckCommand(root)).how,
    });
  }
  for (const change of changes) {
    project({
      id: "sdd-change",
      subject: change.name,
      status: "info",
      detail: `status ${change.status || "unknown"}`,
      action: `Continue with \`/sdd-continue ${change.name}\`.`,
    });
  }
  strictTddCheck(root, hooks, project);
  sessionDirCheck(root, spawn, project);
  hookGuardCheck(env, project);
  hosts.codexRepoCheck(root, others, project);
  hosts.opencodeRepoCheck(root, others, { home, env, platform, root, parseJsonc }, project);

  const engramSpawn = sharedEngramSpawn(spawn);
  const map = readUserModels({ env, platform, homedir: () => home });
  if (map.warning) {
    adder("runtime")({ id: "models", status: "warn", cause: map.warning, action: `Fix or delete ${map.file}, or set the tiers again with \`--model <tier>=<model>\` once it is gone.` });
  }
  const userModels = map.models;
  const userProfiles = readUserProfiles({ env, platform, homedir: () => home });
  if (userProfiles.warning) {
    adder("runtime")({ id: "profile", status: "warn", cause: userProfiles.doctorWarning, action: `Fix or delete ${userProfiles.file}, or switch back with \`--profile ${INFERRED_PROFILE}\` once it is gone.` });
  } else {
    adder("runtime")({
      id: "profile",
      status: "ok",
      detail: userProfiles.active === INFERRED_PROFILE ? `active: ${INFERRED_PROFILE} (session chooses within bounds)` : `active: ${userProfiles.active}`,
    });
  }
  if (target ? target === "claude" : claude) {
    const add = adder("claude");
    for (const { reason, fix } of claudeGuardSettings(root, claudeDir).issues) {
      add({ id: "guard-settings", status: "warn", cause: reason, action: fix });
    }
    if (!claude) {
      add({
        id: "plugin",
        status: "error",
        cause: `no ospec-workflow plugin in ${path.join(claudeDir, "plugins", "installed_plugins.json")}`,
        action: "Install it: `npm run setup:claude` in the ospec-workflow checkout, or `/plugin install` from its marketplace.",
      });
    } else {
      claudePluginChecks(claude, add);
      if (claude.primary) {
        const cli = resolveClaudeCli({ spawn: engramSpawn, env, platform });
        claudeHookChecks(claude.primary, { platform, arch, spawn, env, execPath, cli }, add);
        try {
          claudeRouterChecks(claude.primary, { claudeDir, root }, add);
        } catch {
          add({ id: "router", status: "warn", cause: "Cannot read the Claude router or settings", action: "Check file types and read permissions." });
        }
        claudeEngramCheck({ spawn: engramSpawn, home, env, platform, cli, claudeDir }, add);
      }
      hosts.modelsCheck("claude", { userModels }, add);
      hosts.profileCheck("claude", { userProfiles }, add);
    }
    claudeModCheck({ claudeDir, env }, add);
  }

  const engramContext = { home, env, platform, execPath, spawn, engramSpawn, engramTimeoutMs: ENGRAM_TIMEOUT_MS };
  const context = {
    home,
    env,
    platform,
    root,
    parseJsonc,
    spawn,
    execPath,
    budgetBytes: ALWAYS_ON_BUDGET_BYTES,
    memoryCheck: (host, add) => hostEngramCheck(host, engramContext, add),
    userModels,
    userProfiles,
  };
  for (const host of hosts.HOST_TARGETS) {
    if (target ? target !== host : !others[host]) continue;
    const add = adder(host);
    hosts.hostChecks(host, others[host], context, add);
    if (others[host]) {
      if (host === "cursor") cursorHookFailureCheck(others[host], add);
      else add({ id: "hook-failure", status: "info", detail: "This adapter cannot guarantee blocking if the guard fails to start or times out." });
    }
  }

  const errors = checks.filter((check) => check.status === "error").length;
  const warnings = checks.filter((check) => check.status === "warn").length;
  return { checks, capabilities: hostCapabilities(checks), summary: { errors, warnings }, exit_code: errors ? 1 : 0 };
}

// Only the synthetic input is tested. No doctor check witnesses a host
// dispatching a hook or a delegated role in the current session.
function hostCapabilities(checks) {
  const capabilities = {};
  for (const target of DOCTOR_TARGETS) {
    const local = checks.filter((check) => check.scope === target);
    if (!local.length) continue;
    const status = (id) => local.find((check) => check.id === id)?.status;
    const probe = status("hook-responds");
    const rows = [
      { scope: "adapter", source: "model-vocabulary", name: "agent-effort-field", value: modelVocabulary(target).agentEffortField || "undeclared" },
      { scope: "installation", source: "hooks", name: "hook-files", value: status("hooks") || "unknown" },
      { scope: "session", source: "none", name: "hook-execution", value: "unknown" },
      { scope: "session", source: "none", name: "delegation", value: "unknown" },
    ];
    if (target === "claude") {
      rows.push({ scope: "session", source: "OSPEC_CLAUDE_MOD", name: "process-marker", value: status("claude-mod") === "ok" ? "observed" : "unknown" });
    }
    const input = { claude: "Read", antigravity: "write_file denial" }[target];
    rows.push({
      scope: "operation", source: probe ? "hook-responds" : "none",
      name: input ? "PreToolUse " + input : "guard",
      value: probe === "ok" ? "verified" : probe === "error" ? "failed" : "unknown",
    });
    capabilities[target] = rows;
  }
  return capabilities;
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function renderDoctor(result) {
  const lines = [];
  for (const check of result.checks) {
    const name = `${check.scope}/${check.id}${check.subject ? ` ${check.subject}` : ""}`;
    lines.push(`${check.status.padEnd(5)}  ${name}${check.detail ? `: ${check.detail}` : ""}`);
    if (check.cause) lines.push(`       cause: ${check.cause}`);
    if (check.action && check.status !== "ok") lines.push(`       action: ${check.action}`);
  }
  for (const [target, rows] of Object.entries(result.capabilities)) {
    const summary = rows.map(({ scope, source, name, value }) =>
      `${scope} ${name}=${value}${source === "none" ? "" : ` (${source})`}`);
    lines.push(`${target}/capabilities: ${summary.join(", ")}`);
  }
  lines.push("", `${plural(result.summary.errors, "error")}, ${plural(result.summary.warnings, "warning")}`);
  return lines.join("\n");
}

module.exports = { DOCTOR_TARGETS, DoctorUsageError, renderDoctor, runDoctor };
