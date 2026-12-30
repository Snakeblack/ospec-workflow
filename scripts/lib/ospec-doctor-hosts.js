"use strict";

// `ospec doctor` for the hosts other than Claude Code (REQ-idd-019, E1.7 b):
// Codex, Cursor, Antigravity, OpenCode and GitHub Copilot CLI, which their
// installers own through `.ospec-workflow-install.json`, and VS Code, which
// loads a plugin tree named in `chat.pluginLocations`. Read-only, like the rest
// of the doctor: files are parsed, never written. The session-memory probe of
// each host stays in ospec-doctor.js (adr-20261002-003), which passes it in as
// `context.memoryCheck`, with `context.parseJsonc` for VS Code's settings.

const fs = require("node:fs");
const { enabledBundle } = require("./codex-config.js");
const os = require("node:os");
const path = require("node:path");
const { BROKEN_GLOBAL_INSTRUCTIONS_GLOB, opencodeConfigDir, opencodeHook } = require("./opencode-config.js");
const { compareEntriesWithList, knownAlias, listHostModels, modelVocabulary, unlistedModels, unlistedProviders, writableModel } = require("./model-vocabulary.js");
const { INFERRED_PROFILE, PROFILE_ROLES } = require("./user-profiles.js");
const HOOK_PROBE_TIMEOUT_MS = 5000;

// The label and the setup script of each host, as the installers name them.
const HOST_SETUP = {
  claude: { label: "Claude Code", script: "setup:claude" },
  codex: { label: "Codex", script: "setup:codex" },
  cursor: { label: "Cursor", script: "setup:cursor" },
  antigravity: { label: "Antigravity", script: "setup:antigravity" },
  opencode: { label: "OpenCode", script: "setup:opencode" },
  "github-copilot": { label: "Copilot CLI", script: "setup:copilot" },
  vscode: { label: "VS Code", script: "setup:vscode" },
};

const MANIFEST = ".ospec-workflow-install.json";
// Placeholders an installer must render before a host can use the files: the
// installed runtime and `_shared` directories (E0.4 b, E1.6 a) and the source
// form of the ospec CLI command, which only an unbuilt tree still carries.
// Spelled in parts: the installers substitute the whole markers in every file
// they copy, and this module ships in the runtime.
const MARKERS = [["__OSPEC_", "RUNTIME_DIR__"], ["__OSPEC_", "SHARED_DIR__"], ["{{ospec", "-cli}}"]].map((parts) => parts.join(""));
const TEXT_FILE = /\.(?:md|mdc|toml)$/;
const SDD_AGENT = /^sdd-[a-z0-9-]+\.(?:md|toml)$/;
const LEGACY_ORCHESTRATOR = /^# SDD Orchestrator$/m;
const ROUTER_BEGIN = "<!-- ospec-workflow:router:begin -->";
const ROUTER_END = "<!-- ospec-workflow:router:end -->";
const OPENCODE_INSTRUCTIONS = BROKEN_GLOBAL_INSTRUCTIONS_GLOB;

function absEnv(env, name) {
  const value = env[name] && String(env[name]).trim();
  return value && path.isAbsolute(value) ? value : null;
}

// Where each global installer (scripts/configure/install-*.js) leaves its files.
const MANIFEST_HOSTS = {
  codex: {
    root: ({ home, env }) => absEnv(env, "CODEX_HOME") || path.join(home, ".codex"),
    runtime: "ospec-workflow/scripts/ospec.js",
    skills: ({ home }) => path.join(home, ".agents", "skills"),
    router: { block: "AGENTS.md" },
    hooks: "hooks.json",
  },
  cursor: {
    root: ({ home }) => path.join(home, ".cursor"),
    runtime: "scripts/ospec.js",
    router: { file: "rules/ospec-router.mdc" },
    hooks: "hooks.json",
  },
  antigravity: {
    root: ({ home }) => path.join(home, ".gemini", "config", "plugins", "ospec-workflow"),
    legacyRoot: ({ home }) => path.join(home, ".gemini", "config"),
    runtime: "scripts/ospec.js",
    router: { file: "rules/ospec-router.instructions.md" },
    hooks: "hooks.json",
  },
  opencode: {
    root: ({ home, env, root }) => opencodeConfigDir({ homedir: () => home, env, cwd: root || process.cwd() }),
    runtime: "scripts/ospec.js",
    router: { block: "AGENTS.md", rejectGlobalGlob: OPENCODE_INSTRUCTIONS },
    hooks: "plugins/ospec.js",
  },
  "github-copilot": {
    root: ({ home }) => path.join(home, ".copilot"),
    runtime: "scripts/ospec.js",
    router: { file: "instructions/ospec-router.instructions.md" },
    hooks: "hooks/hooks.json",
  },
};

const VSCODE = {
  runtime: "scripts/ospec.js",
  router: { file: "rules/ospec-router.instructions.md" },
  hooks: "hooks/hooks.json",
};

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

function isDir(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function label(target) {
  return HOST_SETUP[target].label;
}

function setupAction(target, extra = "") {
  return `Run \`npm run ${HOST_SETUP[target].script}\` in the ospec-workflow checkout${extra}.`;
}

function hasSddPackage(agentsDir) {
  try {
    return fs.readdirSync(agentsDir).some((name) => SDD_AGENT.test(name));
  } catch {
    return false;
  }
}

// --- detection ----------------------------------------------------------------

function detectManifestHost(target, context) {
  const spec = MANIFEST_HOSTS[target];
  let root = spec.root(context);
  let manifestFile = path.join(root, MANIFEST);
  let text = readText(manifestFile);
  let layout = spec.legacyRoot ? "plugin" : null;
  let legacyManifest = null;
  if (text !== null && spec.legacyRoot) {
    const legacyFile = path.join(spec.legacyRoot(context), MANIFEST);
    if (fs.existsSync(legacyFile)) legacyManifest = legacyFile;
  } else if (text === null && spec.legacyRoot) {
    root = spec.legacyRoot(context);
    manifestFile = path.join(root, MANIFEST);
    text = readText(manifestFile);
    layout = "legacy";
  }
  if (text === null && target === "codex" && !fs.existsSync(manifestFile)) {
    const bundle = enabledBundle(fs, path.join(root, "config.toml"), "ospec-workflow", "ospec-tools");
    if (!bundle || bundle.manifest.hooks !== "./hooks/hooks.json") return null;
    return {
      ...bundle, target, layout: "plugin",
      skills: path.join(bundle.root, "skills"),
      agents: path.join(bundle.root, "agents"),
      spec: { runtime: "scripts/ospec.js", router: { file: "AGENTS.md" }, hooks: "hooks/hooks.json" },
    };
  }
  if (text === null) return null;
  let manifest = null;
  try {
    manifest = JSON.parse(text);
  } catch {
    // Reported by the install check.
  }
  return {
    target,
    root,
    manifestFile,
    manifest,
    layout,
    legacyManifest,
    version: manifest && typeof manifest.version === "string" ? manifest.version : null,
    skills: spec.skills ? spec.skills(context) : path.join(root, "skills"),
    agents: path.join(root, "agents"),
    spec,
  };
}

function vscodeSettingsFiles({ home, env, platform }) {
  const editions = ["Code", "Code - Insiders"];
  let base;
  if (platform === "win32") base = absEnv(env, "APPDATA") || path.join(home, "AppData", "Roaming");
  else if (platform === "darwin") base = path.join(home, "Library", "Application Support");
  else base = absEnv(env, "XDG_CONFIG_HOME") || path.join(home, ".config");
  return editions.map((edition) => path.join(base, edition, "User", "settings.json"));
}

// `chat.pluginLocations` and `chat.agentFilesLocations` are an array of paths
// in older settings and a { path: enabled } map in Agent Plugins 1.0.
function locationList(value) {
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === "string");
  if (value && typeof value === "object") return Object.keys(value).filter((key) => value[key] !== false);
  return typeof value === "string" ? [value] : [];
}

function pluginName(dir) {
  for (const file of [path.join(dir, ".claude-plugin", "plugin.json"), path.join(dir, ".plugin.json")]) {
    const manifest = readJson(file);
    if (manifest?.name) return { name: manifest.name, version: manifest.version || null };
  }
  return null;
}

function isSourceCheckout(dir) {
  return readJson(path.join(dir, "package.json"))?.name === "ospec-workflow" && fs.existsSync(path.join(dir, "scripts", "configure", "cli.js"));
}

function detectVscode(context) {
  const { parseJsonc } = context;
  const settings = [];
  for (const file of vscodeSettingsFiles(context)) {
    const text = readText(file);
    if (text === null) continue;
    let doc = null;
    try {
      doc = parseJsonc(text);
    } catch {
      settings.push({ file, unreadable: true, entries: [], agentFiles: [] });
      continue;
    }
    const entries = locationList(doc["chat.pluginLocations"]).map((location) => {
      const dir = path.resolve(location);
      const exists = isDir(dir);
      const plugin = exists ? pluginName(dir) : null;
      const kind = !exists ? (/ospec-workflow/i.test(location) ? "missing" : null)
        : isSourceCheckout(dir) ? "source"
        : plugin?.name === "ospec-workflow" ? "build" : null;
      return kind ? { location, dir, kind, version: plugin?.version || null } : null;
    }).filter(Boolean);
    settings.push({ file, entries, agentFiles: locationList(doc["chat.agentFilesLocations"]) });
  }
  if (!settings.some((entry) => entry.unreadable || entry.entries.length)) return null;
  const builds = settings.flatMap((entry) => entry.entries).filter((entry) => entry.kind === "build");
  const primary = builds[0] || null;
  return {
    target: "vscode",
    settings,
    primary,
    version: primary?.version || null,
    root: primary?.dir || null,
    skills: primary ? path.join(primary.dir, "skills") : null,
    agents: primary ? path.join(primary.dir, "agents") : null,
    spec: VSCODE,
  };
}

function detectHosts(context) {
  const hosts = {};
  for (const target of Object.keys(MANIFEST_HOSTS)) {
    const host = detectManifestHost(target, context);
    if (host) hosts[target] = host;
  }
  const vscode = context.parseJsonc ? detectVscode(context) : null;
  if (vscode) hosts.vscode = vscode;
  return hosts;
}

// --- checks -------------------------------------------------------------------

function installCheck(host, add) {
  const { target } = host;
  if (!host.manifest) {
    add({
      id: "install",
      status: "error",
      cause: `${host.manifestFile} is not readable JSON`,
      action: setupAction(target, "; it rewrites the manifest"),
    });
  } else if (!host.version || host.version === "0.0.0") {
    add({
      id: "install",
      status: "error",
      cause: `${host.manifestFile} records version ${host.version || "none"} and ${(host.manifest.files || []).length} files: it was not written by a release install (a stub or test install left it)`,
      action: setupAction(target, `; if you do not use ospec in ${label(target)}, delete the manifest and the files it lists`),
    });
  } else {
    add({ id: "install", status: "ok", detail: host.version });
  }
}

// E1.45 (B5): the protocol runs the shim beside the runtime's scripts/, the
// Windows one on Windows; a POSIX shell runs bin/ospec only with its execute bit.
function shimProblem(runtimeFile, platform) {
  const shim = path.join(path.dirname(path.dirname(runtimeFile)), "bin", platform === "win32" ? "ospec.cmd" : "ospec");
  let stat;
  try {
    stat = fs.statSync(shim);
  } catch {
    return `${shim} is missing`;
  }
  if (platform !== "win32" && process.platform !== "win32" && (stat.mode & 0o111) === 0) return `${shim} is not executable`;
  return null;
}

function runtimeCheck(host, add, platform) {
  const file = path.join(host.root, host.spec.runtime);
  const problem = fs.existsSync(file) ? shimProblem(file, platform) : `${file} is missing`;
  add(problem === null
    ? { id: "runtime", status: "ok" }
    : {
        id: "runtime",
        status: "error",
        cause: `${problem}, so the IDD protocol cannot run the ospec CLI in ${label(host.target)}`,
        action: setupAction(host.target, "; it installs the runtime"),
      });
}

function markerFiles(dir, found, limit) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (found.length >= limit) return;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) markerFiles(full, found, limit);
    else if (TEXT_FILE.test(entry.name)) {
      const text = readText(full) || "";
      const marker = MARKERS.find((value) => text.includes(value));
      if (marker) found.push({ file: full, marker });
    }
  }
}

function markersCheck(host, add) {
  const found = [];
  for (const dir of [host.skills, host.agents]) markerFiles(dir, found, 3);
  add(found.length
    ? {
        id: "markers",
        status: "error",
        cause: `unrendered placeholders: ${found.map(({ file, marker }) => `${marker} in ${file}`).join("; ")}; the skills cannot find the ospec runtime or their shared files`,
        action: setupAction(host.target, "; the installer renders them"),
      }
    : { id: "markers", status: "ok" });
}

function routerText(host) {
  const { router } = host.spec;
  if (router.block) {
    const file = path.join(host.root, router.block);
    const text = readText(file) || "";
    const start = text.indexOf(ROUTER_BEGIN);
    const end = start === -1 ? -1 : text.indexOf(ROUTER_END, start);
    if (end !== -1) return { file, text: `${text.slice(start, end + ROUTER_END.length)}\n` };
    return { file, text: null, legacy: LEGACY_ORCHESTRATOR.test(text) };
  }
  const file = path.join(host.root, router.file);
  return { file, text: readText(file) };
}

function readJsonOrJsonc(file, parseJsonc) {
  const text = readText(file);
  if (text === null) return null;
  try {
    return parseJsonc ? parseJsonc(text) : JSON.parse(text);
  } catch {
    return null;
  }
}

function opencodeBrokenGlobFile(rootDir, parseJsonc) {
  for (const name of ["opencode.jsonc", "opencode.json"]) {
    const file = path.join(rootDir, name);
    const doc = readJsonOrJsonc(file, parseJsonc);
    if (Array.isArray(doc?.instructions) && doc.instructions.includes(OPENCODE_INSTRUCTIONS)) {
      return file;
    }
  }
  return null;
}

function routerChecks(host, add, budgetBytes, parseJsonc) {
  const { target } = host;
  const router = routerText(host);
  const brokenGlobFile = host.spec.router.rejectGlobalGlob ? opencodeBrokenGlobFile(host.root, parseJsonc) : null;
  if (router.text === null) {
    const status = host.spec.router.rejectGlobalGlob ? "error" : "warn";
    add({
      id: "router",
      status,
      cause: brokenGlobFile
        ? `${brokenGlobFile} lists the relative glob "${OPENCODE_INSTRUCTIONS}" and ${router.file} has no ospec router block, so ${label(target)} skips the global instructions inside project repositories`
        : router.legacy
          ? `${router.file} holds the pre-E0.4 orchestrator copy instead of the router block`
          : `${router.file} has no ospec router, so IDD is not the default flow in ${label(target)}`,
      action: setupAction(target, "; it writes the router"),
    });
  } else if (brokenGlobFile) {
    add({
      id: "router",
      status: "error",
      cause: `${brokenGlobFile} still lists the relative glob "${OPENCODE_INSTRUCTIONS}", which ${label(target)} resolves against the project repository instead of ${host.root}`,
      action: setupAction(target, "; it cleans the broken relative instructions entry"),
    });
  } else {
    add({ id: "router", status: "ok" });
  }
  const bytes = router.text === null ? 0 : Buffer.byteLength(router.text);
  add(bytes > budgetBytes
    ? {
        id: "budget",
        status: "warn",
        detail: `${bytes} B`,
        cause: `the router is ${bytes} B, over the ${budgetBytes} B always-on budget of E0.4`,
        action: setupAction(target, "; if it is still over budget, report it"),
      }
    : { id: "budget", status: "ok", detail: `${bytes} B` });
}

// A script without a shebang can still be interpreted by a POSIX shell.
function nativeImage(file, platform) {
  const fd = fs.openSync(file, "r");
  try {
    const bytes = Buffer.alloc(64);
    if (fs.readSync(fd, bytes, 0, 64, 0) !== 64) return false;
    if (platform === "win32") return bytes.readUInt16LE() === 0x5a4d;
    const size = fs.fstatSync(fd).size, magic = bytes.readUInt32BE();
    if (platform === "darwin") {
      if (magic === 0xcffaedfe) return bytes.readUInt32LE(12) === 2 && bytes.readUInt32LE(16) > 0 && 32 + bytes.readUInt32LE(20) <= size;
      const count = bytes.readUInt32BE(4);
      return [0xcafebabe, 0xcafebabf].includes(magic) && count > 0 && count <= 32 && 8 + count * (magic === 0xcafebabe ? 20 : 32) < size;
    }
    const offset = Number(bytes.readBigUInt64LE(32)), count = bytes.readUInt16LE(56);
    return magic === 0x7f454c46 && bytes[4] === 2 && bytes[5] === 1 && bytes[6] === 1 &&
      [2, 3].includes(bytes.readUInt16LE(16)) && bytes.readUInt16LE(52) === 64 &&
      offset >= 64 && bytes.readUInt16LE(54) === 56 && count > 0 && offset + count * 56 <= size;
  } finally { fs.closeSync(fd); }
}

function outsideProject(root, file) {
  const project = fs.realpathSync.native(root);
  function outside(base, candidate) {
    const rel = path.relative(base, candidate);
    return path.isAbsolute(rel) || rel === ".." || rel.startsWith(".." + path.sep);
  }
  return outside(root, file) && outside(project, file) && outside(project, fs.realpathSync.native(file));
}

function npmImage(file, platform, stat) {
  if (stat.nlink === 1n) return true;
  const modules = path.resolve(file, "../../../..");
  if (stat.nlink !== 2n || !stat.ino || path.basename(modules) !== "node_modules" ||
      path.join(modules, "@opencode/cli/bin/opencode.exe") !== file) return false;
  for (const dir of [modules, path.join(modules, "@opencode/cli/node_modules")]) {
    for (const suffix of ["", "-baseline", "-musl", "-baseline-musl"]) {
      const peer = path.join(dir, "@opencode/cli-" + platform + "-" + process.arch + suffix, "bin/opencode");
      const other = fs.lstatSync(peer, { bigint: true, throwIfNoEntry: false });
      if (other?.isFile() && other.dev === stat.dev && other.ino === stat.ino && fs.realpathSync(peer) === peer) return true;
    }
  }
  return false;
}

function opencodeCli({ root, platform, env }) {
  const pathEnv = env.PATH ?? env.Path ?? "";
  const found = require("./auto-hosts.js").resolveCli("opencode", { root, platform, pathEnv });
  if (!path.isAbsolute(found) || !outsideProject(root, found)) throw new Error("Use an external OpenCode CLI");
  if (platform === "win32") return found;
  // Arch packages put a shell wrapper on PATH. Only use the fixed native path.
  let file = fs.realpathSync(found);
  if (file === "/usr/bin/opencode" && !nativeImage(file, platform)) file = "/usr/lib/opencode/opencode";
  const stat = fs.lstatSync(file, { bigint: true });
  if (!stat.isFile() || !npmImage(file, platform, stat) || !outsideProject(root, file) || !nativeImage(file, platform)) {
    throw new Error("Expected a native OpenCode executable outside the project");
  }
  return fs.realpathSync(file);
}

function printableCheck(emit) {
  const escape = text => text.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  return row => emit(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "string" ? escape(v) : v])));
}

function compatibilitySkills(context, add) {
  const dirs = require("./auto-host-opencode.js").configDirs(context);
  const skill = (dir, name) => path.join(dir, "skills", name, "SKILL.md");
  function content(file) {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    return stat?.isFile() && stat.size <= 1024 * 1024 ? readText(file) : null;
  }
  const others = [context.home, context.root].flatMap(base => [".claude", ".agents"].map(c => path.join(base, c)));
  for (const dir of others) {
    const compat = path.basename(dir);
    let names;
    try { names = fs.readdirSync(path.join(dir, "skills")); } catch { continue; }
    for (const name of names) {
      const file = skill(dir, name);
      try {
        const text = content(file);
        if (text === null) continue;
        const sources = [...dirs, ...others].map(d => skill(d, name)).filter(f => f !== file && fs.existsSync(f));
        if (!sources.length || (!/^(idd|foundation)$/.test(name) && !/ospec/i.test(text) && !sources.some(f => /ospec/i.test(content(f))))) continue;
        const difference = sources.some(f => content(f) !== text) ? "different content" : "same content";
        add({ id: "opencode-compat", subject: name, status: "warn",
          cause: file + " duplicates " + sources.join(", ") + " (" + difference + ")",
          action: "Align the ospec installations." + (compat === ".claude" ? " Optionally set OPENCODE_DISABLE_CLAUDE_CODE_SKILLS=1 to hide all Claude skills." : "") });
      } catch { /* An unreadable skill cannot be compared. */ }
    }
  }
}

function opencodeChecks(context, emit) {
  const add = printableCheck(emit);
  const { root, home, platform, spawn } = context;
  const { ospecPluginCopies, pluginBinaries, guardsCalls, stopsCriticalCall } = require("./auto-host-opencode.js");
  const failed = [];
  const copies = ospecPluginCopies(context, failed);
  const action = setupAction("opencode") + " For a repository install, run npm run install:opencode -- <repo>.";
  if (copies.length > 1) add({ id: "opencode-copies", status: "warn",
    cause: "Only one plugin with id ospec loads from " + copies.join(", "), action: "Keep one current copy. " + action });
  compatibilitySkills(context, add);
  add({ id: "opencode-service", status: "info", detail: "A running background service does not inherit terminal variables (OSPEC_*, DISABLE_*, OPENCODE_CONFIG_DIR).",
    action: "Use opencode run --standalone or restart the service with those variables." });
  let cwd;
  try {
    const temp = os.tmpdir();
    if (!path.isAbsolute(temp) || !outsideProject(root, temp)) throw new Error("Set an absolute temporary directory outside the project");
    const interpreter = process.execPath;
    if (!path.isAbsolute(interpreter) || !outsideProject(root, interpreter)) throw new Error("Run doctor with Node outside the project");
    cwd = fs.mkdtempSync(path.join(temp, "ospec-doctor-"));
    const baseEnv = { HOME: cwd, USERPROFILE: cwd, PATH: path.dirname(process.execPath),
      ...(process.platform === "win32" && { SystemRoot: process.env.SystemRoot, TEMP: cwd, TMP: cwd }),
      OPENCODE_DISABLE_AUTOUPDATE: "1", OPENCODE_DISABLE_MODELS_FETCH: "1", OPENCODE_DISABLE_PROJECT_CONFIG: "1",
      OPENCODE_DISABLE_DEFAULT_PLUGINS: "1", OPENCODE_CONFIG_DIR: cwd };
    // execve never retries malformed native images through a POSIX shell.
    const launch = (file, args, options) => platform === "win32" || file === interpreter
      ? spawn(file, args, options)
      : spawn(interpreter, ["-e", "process.execve(process.argv[1], process.argv.slice(1), process.env)", "--", file, ...args], options);
    let cli;
    const id = "opencode-version", upgrade = "Install OpenCode >= 2.0.32 on PATH outside the project.";
    try {
      cli = opencodeCli(context);
      const result = launch(cli, ["--version"], { cwd, env: baseEnv, shell: false, windowsHide: true, timeout: 5000, killSignal: "SIGKILL", maxBuffer: 4096 });
      const version = result.stdout?.trim().replace(/^(?:opencode )?v/, "");
      if (result.status !== 0 || result.error || result.signal || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
        throw new Error("No stable version from " + cli + " --version");
      }
      const supported = require("./progress-snapshot-v3.js").compareVersions(version, "2.0.32") >= 0;
      add(supported
        ? { id, status: "ok", detail: version + " at " + cli }
        : { id, status: "error", cause: "Unsupported OpenCode " + version, action: upgrade });
      if (!supported) cli = null;
    } catch (error) { cli = null; add({ id, status: "error", cause: error.message, action: upgrade }); }
    for (const plugin of copies) {
      const binaries = guardsCalls(plugin) ? pluginBinaries(plugin, { extension: platform === "win32" ? ".exe" : "", home }) : [];
      const denied = binaries.map(file => {
        if (!file.endsWith(".js") && (!outsideProject(root, home) || !nativeImage(file, platform))) return false;
        return stopsCriticalCall(file, { root, home, baseEnv, cwd, spawn: launch, interpreter });
      });
      const ok = denied.length && denied.every(Boolean);
      if (!ok) failed.push(plugin);
      add({ id: "opencode-copy", subject: plugin, ...(ok ? { status: "ok", detail: binaries.join(", ") }
        : { status: "error", cause: binaries.length ? "No recorded critical denial from " + binaries.join(", ") : "Unverified plugin or guard at " + plugin, action }) });
    }
    add(copies.length && !failed.length
      ? { id: "hook-responds", status: "ok", detail: "All verified guards denied and recorded the synthetic shell request" }
      : { id: "hook-responds", status: "error", cause: failed.length ? "Cannot confirm denial for " + failed.join(", ") : "Missing ospec plugin", action });
    // Both consumers use the same result, never a second lookup on the original PATH.
    let listing;
    const isolated = { ...context, spawn: (_, args, options) => {
      if (!cli) return { status: 1 };
      return listing ??= launch(cli, args, { ...options, cwd, env: baseEnv, shell: false });
    } };
    modelsCheck("opencode", isolated, add);
    profileCheck("opencode", isolated, add);
  } catch (error) {
    add({ id: "hook-responds", status: "error", cause: error.message, action });
  } finally { if (cwd) fs.rmSync(cwd, { force: true, recursive: true }); }
}

function opencodeFallback(plugin, context, add) {
  const paths = new Set([plugin]);
  try { paths.add(fs.realpathSync(plugin)); } catch { /* report the local path */ }
  for (const file of paths) checkRuntime(file, context, printableCheck(add));
}

function checkRuntime(plugin, { platform, home }, add) {
  const script = opencodeHook(path.dirname(plugin), "pre-tool-use", platform === "win32" ? ".exe" : "", path, fs.existsSync);
  if (!script.endsWith(".js")) {
    if (!require("./opencode-config.js").usableHook(script, fs, home)) {
      add({ id: "opencode-fallback", status: "error", cause: "Unverified native hook: " + script, action: setupAction("opencode") });
    }
    return;
  }
  try { require("./opencode-config.js").hookFiles(path.resolve(script, "../../.."), fs); }
  catch (error) {
    add({ id: "opencode-fallback", status: "error", cause: error.message, action: setupAction("opencode") });
    return;
  }
  const missing = !require("./opencode-config.js").usableHook(script, fs, home) && path.dirname(script);
  add(missing || !require("./auto-host-opencode.js").guardsCalls(plugin)
    ? { id: "opencode-fallback", status: "error", cause: "Incomplete Node fallback: " + (missing || plugin), action: setupAction("opencode") }
    : { id: "opencode-fallback", status: "info", detail: "No native ospec-hooks. Node fallback: " + script });
}

function hooksCheck(host, add) {
  const file = path.join(host.root, host.spec.hooks);
  add(fs.existsSync(file)
    ? { id: "hooks", status: "ok" }
    : {
        id: "hooks",
        status: "error",
        cause: `${file} is missing; without hooks there is no session memory or guard in ${label(host.target)}`,
        action: setupAction(host.target, "; it installs the hooks"),
      });
}

function antigravityHookProbe(host, context, add) {
  const wrapper = path.join(host.root, "scripts", "hooks", "ospec-antigravity-hook.js");
  const hooksText = readText(path.join(host.root, host.spec.hooks)) || "";
  if (!fs.existsSync(wrapper)) {
    if (hooksText.includes("ospec-antigravity-hook.js")) {
      add({ id: "hook-responds", status: "error", cause: `${wrapper} is missing even though hooks.json references it`, action: setupAction("antigravity", "; it installs the Antigravity hook wrapper") });
    }
    return;
  }
  const cwd = os.tmpdir();
  const input = JSON.stringify({ hookEventName: "PreToolUse", cwd, toolCall: { name: "write_file", args: { Path: path.join(cwd, "idd", "ospec-doctor-probe", "state.yaml"), Content: "{}" } } });
  const started = Date.now();
  const result = context.spawn(context.execPath, [wrapper, "pre-tool-use"], { input, cwd: host.root, env: { ...context.env, OSPEC_TARGET: "" }, timeout: HOOK_PROBE_TIMEOUT_MS, killSignal: "SIGKILL", windowsHide: true }) || {};
  let failure = result.error ? String(result.error.code || result.error.message)
    : result.signal ? result.signal
    : result.status !== 0 ? `exit ${result.status}${result.stderr ? `: ${result.stderr.trim().slice(0, 200)}` : ""}`
    : (/\[ospec error\][^\r\n]*/.exec(result.stderr || "")?.[0] || null);
  if (failure === null) {
    try {
      const decision = JSON.parse(String(result.stdout || "").trim() || "{}").decision;
      if (decision !== "deny") failure = `expected decision "deny", got ${JSON.stringify(decision ?? null)}`;
    } catch (error) {
      failure = `invalid JSON output (${error.message})`;
    }
  }
  add(failure === null
    ? { id: "hook-responds", status: "ok", detail: `${Date.now() - started} ms` }
    : { id: "hook-responds", status: "error", cause: `the installed Antigravity PreToolUse hook failed the write_file guard probe: ${failure}`, action: setupAction("antigravity", ", or check that Node and ospec-hooks run on this machine") });
}

function antigravitySandboxCheck(context, add) {
  const file = path.join(context.home, ".gemini", "antigravity-cli", "settings.json");
  const text = readText(file);
  if (text === null) { add({ id: "sandbox-cli", status: "ok" }); return; }
  let doc = null;
  try { doc = JSON.parse(text); } catch { /* handled below */ }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    add({ id: "sandbox-cli", status: "warn", cause: `${file} is not a readable JSON object, so terminal sandbox compatibility cannot be checked`, action: `Fix ${file} and run \`ospec doctor --target antigravity\` again.` });
    return;
  }
  const active = [doc.enableTerminalSandbox === true ? "enableTerminalSandbox: true" : null, doc.agentMode === "auto" ? 'agentMode: "auto"' : null].filter(Boolean);
  add(active.length > 0
    ? { id: "sandbox-cli", status: "warn", cause: `${file} sets ${active.join(" and ")}; Antigravity's terminal sandbox restricts shell access outside the workspace and blocks ~/.gemini/config/plugins/ospec-workflow/bin/ospec`, action: "Use `agy --mode accept-edits` (or disable enableTerminalSandbox for ospec sessions) until ospec runs via MCP." }
    : { id: "sandbox-cli", status: "ok" });
}

function antigravityPluginChecks(host, add) {
  if (host.layout === "plugin") {
    const manifest = path.join(host.root, ".antigravity-plugin", "plugin.json");
    add(fs.existsSync(manifest)
      ? { id: "plugin-manifest", status: "ok" }
      : { id: "plugin-manifest", status: "error", cause: `${manifest} is missing; Antigravity will not discover this directory as a native plugin`, action: setupAction("antigravity", "; it installs the native plugin manifest") });
    if (host.legacyManifest) {
      add({ id: "legacy-duplicate", status: "warn", cause: `both the native plugin (${host.root}) and a legacy loose installation (${host.legacyManifest}) are present, so Antigravity may load rules, skills or hooks twice`, action: setupAction("antigravity", "; it migrates and cleans the legacy loose files") });
    }
  } else if (host.layout === "legacy") {
    add({ id: "plugin-layout", status: "info", detail: "legacy ~/.gemini/config layout; run `npm run setup:antigravity` to migrate to ~/.gemini/config/plugins/ospec-workflow" });
  }
}

function vscodeLocationChecks(host, add) {
  for (const settings of host.settings) {
    if (settings.unreadable) {
      add({
        id: "plugin-locations",
        subject: settings.file,
        status: "error",
        cause: `${settings.file} is not readable JSONC`,
        action: "Fix the syntax of VS Code's settings.json, then run `ospec doctor` again.",
      });
      continue;
    }
    for (const entry of settings.entries.filter((item) => item.kind !== "build")) {
      add(entry.kind === "source"
        ? {
            id: "plugin-locations",
            subject: entry.location,
            status: "error",
            cause: `chat.pluginLocations in ${settings.file} loads the ospec-workflow source checkout, whose skills still carry the unrendered ospec CLI placeholder and the whole SDD package`,
            action: "Remove that entry and run `npm run setup:vscode` in the ospec-workflow checkout, which builds dist/vscode and registers it.",
          }
        : {
            id: "plugin-locations",
            subject: entry.location,
            status: "error",
            cause: `chat.pluginLocations in ${settings.file} names ${entry.location}, which does not exist`,
            action: "Remove that entry; `npm run setup:vscode` in the ospec-workflow checkout registers the current build.",
          });
    }
  }
  const builds = host.settings.flatMap((settings) => settings.entries.map((entry) => ({ ...entry, file: settings.file }))).filter((entry) => entry.kind === "build");
  const distinct = [...new Map(builds.map((entry) => [entry.dir.toLowerCase(), entry])).values()];
  if (distinct.length > 1) {
    add({
      id: "plugin-locations",
      status: "warn",
      detail: host.version,
      cause: `${distinct.length} ospec-workflow plugins are registered: ${distinct.map((entry) => `${entry.location} (${entry.version || "?"})`).join(", ")}; VS Code loads every one`,
      action: "Keep only the dist/vscode of your checkout in chat.pluginLocations.",
    });
  } else if (distinct.length === 1) {
    add({ id: "plugin-locations", status: "ok", detail: host.version });
  }
  const inside = host.root
    ? host.settings.flatMap((settings) => settings.agentFiles).filter((location) => {
        const rel = path.relative(host.root, path.resolve(location));
        return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
      })
    : [];
  if (inside.length) {
    add({
      id: "agent-files",
      status: "warn",
      cause: `chat.agentFilesLocations also names ${inside.join(", ")}, inside the ospec plugin, so VS Code loads those agents twice`,
      action: "Remove those entries from chat.agentFilesLocations; the plugin already provides its agents.",
    });
  }
}

function missingHost(target, context, add) {
  if (target === "vscode") {
    add({
      id: "plugin-locations",
      status: "error",
      cause: `no ospec-workflow plugin in chat.pluginLocations of ${vscodeSettingsFiles(context).join(" or ")}`,
      action: setupAction("vscode", "; it builds dist/vscode and registers it"),
    });
    return;
  }
  add({
    id: "install",
    status: "error",
    cause: `no ospec-workflow installation in ${MANIFEST_HOSTS[target].root(context)} (${MANIFEST} not found)`,
    action: setupAction(target),
  });
}

function hostChecks(target, host, context, add) {
  if (!host) {
    missingHost(target, context, add);
    if (target === "opencode" && require("./auto-host-opencode.js").ospecPluginCopies(context).length) opencodeChecks(context, add);
    return;
  }
  if (target === "vscode") {
    vscodeLocationChecks(host, add);
    if (!host.primary) return;
  } else {
    installCheck(host, add);
  }
  runtimeCheck(host, add, context.platform);
  markersCheck(host, add);
  routerChecks(host, add, context.budgetBytes, context.parseJsonc);
  hooksCheck(host, add);
  if (target === "opencode") opencodeFallback(path.join(host.root, host.spec.hooks), context, add);
  if (target === "antigravity") {
    antigravityPluginChecks(host, add);
    if (context.spawn && context.execPath) antigravityHookProbe(host, context, add);
    antigravitySandboxCheck(context, add);
  }
  if (context.memoryCheck) context.memoryCheck(target, add);
  if (target === "opencode") return opencodeChecks(context, add);
  modelsCheck(target, context, add);
  profileCheck(target, context, add);
}

// E1.156: the models of the user's map for a host (`context.userModels`),
// checked against what the host has today, only when the map assigns it some.
// A host that lists its models runs that command, which changes no host
// configuration and leaves no process behind; one with known aliases is
// compared with them; any other cannot be checked. A name the host lacks never
// blocks, so the finding is a warning with the fix. The list names only the
// providers the user has configured: a model of another provider is an info,
// and the ok means every assigned model was checked and listed.
function modelsCheck(target, context, add) {
  const assigned = context.userModels?.[target] || {};
  if (!Object.keys(assigned).length) return;
  const fix = (tier, source) => `Run \`npm run ${HOST_SETUP[target].script} -- --model ${tier}=<new>\` in the ospec-workflow checkout with a model ${source}.`;
  const vocabulary = modelVocabulary(target);
  if (vocabulary.aliases) {
    const unknown = Object.entries(assigned).filter(([, model]) => !knownAlias(target, model));
    for (const [tier, model] of unknown) {
      add({
        id: "models",
        subject: tier,
        status: "warn",
        cause: `${model}, the ${label(target)} model of tier ${tier}, is not one of the aliases ospec knows (${vocabulary.aliases.join(", ")})${writableModel(target, model) === null ? "; it is not an alias either, so the agents of that tier carry no model and use the session model" : `; ${label(target)} may not resolve it`}`,
        action: fix(tier, `among ${vocabulary.aliases.join(", ")}`),
      });
    }
    if (!unknown.length) add({ id: "models", status: "ok", detail: "known aliases" });
  } else if (!vocabulary.list) {
    add({ id: "models", status: "info", detail: `${label(target)} does not list its models from its CLI, so the models of the map are not checked` });
  } else {
    const listing = listHostModels(target, { env: context.env, platform: context.platform, spawn: context.spawn });
    if (listing.unavailable) {
      add({ id: "models", status: "info", detail: `${listing.unavailable}; the models of the map are not checked` });
    } else {
      const command = `\`${[vocabulary.list.bin, ...vocabulary.list.args].join(" ")}\``;
      const unjudged = unlistedProviders(target, assigned, listing.models);
      for (const { tier, model, provider } of unjudged) {
        add({
          id: "models",
          subject: tier,
          status: "info",
          detail: `${command} lists no model of ${provider}, the provider of ${model}, the ${label(target)} model of tier ${tier}, so it is not checked`,
          action: `Configure ${provider} in ${label(target)} or log in to it (\`${vocabulary.list.login}\`), then run \`ospec doctor\` again.`,
        });
      }
      const missing = unlistedModels(target, assigned, listing.models);
      for (const { tier, model } of missing) {
        add({
          id: "models",
          subject: tier,
          status: "warn",
          cause: `${command} no longer lists ${model}, the ${label(target)} model of tier ${tier}, so the agents of that tier name a model ${label(target)} does not have`,
          action: fix(tier, `${command} lists`),
        });
      }
      if (!missing.length && !unjudged.length) add({ id: "models", status: "ok", detail: `listed by ${command}` });
    }
  }
  if (vocabulary.staticOverridesLaunch) {
    const staticTiers = Object.entries(assigned).filter(([, model]) => writableModel(target, model) !== null).map(([tier]) => tier);
    if (staticTiers.length) {
      add({
        id: "models",
        subject: "precedence",
        status: "warn",
        cause: `${label(target)} static agent fields written for tier${staticTiers.length > 1 ? "s" : ""} ${staticTiers.join(", ")} override launch parameters, so they fix a ceiling as well as a floor`,
        action: `Clear the static assignment with \`npm run ${HOST_SETUP[target].script} -- ${staticTiers.map((tier) => `--model ${tier}=`).join(" ")}\` to let the main session pick model and effort at launch.`,
      });
    }
  }
}

// E1.171: checks the active saved profile against each host's vocabulary and
// agent definition support. All diagnostics stay in English, matching the CLI.
function profileCheck(target, context, add) {
  const data = context.userProfiles;
  if (!data || !data.active || data.active === INFERRED_PROFILE) return;
  const active = data.active;
  const roles = data.profiles?.[active] || {};
  const modelEntries = PROFILE_ROLES.filter((role) => roles[role]?.model).map((role) => [role, roles[role].model]);
  const effortRoles = PROFILE_ROLES.filter((role) => roles[role]?.effort);
  if (!modelEntries.length && !effortRoles.length) return;

  const vocabulary = modelVocabulary(target);
  const switchFix = `Edit profile ${active} in \`npm run setup:tui\` or run \`npm run ${HOST_SETUP[target].script} -- --profile ${INFERRED_PROFILE}\`.`;
  let emitted = false;

  if (modelEntries.length) {
    if (vocabulary.aliases) {
      for (const [role, model] of modelEntries) {
        if (knownAlias(target, model)) continue;
        emitted = true;
        add({
          id: "profile",
          subject: role,
          status: "warn",
          cause: `${model}, the ${role} model of profile ${active}, is not one of the ${label(target)} aliases ospec knows (${vocabulary.aliases.join(", ")})${writableModel(target, model) === null ? "; it is not an alias either, so those agents carry no model and use the session model" : `; ${label(target)} may not resolve it`}`,
          action: switchFix,
        });
      }
    } else if (vocabulary.list) {
      const listing = listHostModels(target, { env: context.env, platform: context.platform, spawn: context.spawn });
      if (listing.unavailable) {
        emitted = true;
        add({ id: "profile", status: "info", detail: `${listing.unavailable}; the models of profile ${active} are not checked` });
      } else {
        const command = `\`${[vocabulary.list.bin, ...vocabulary.list.args].join(" ")}\``;
        const compared = compareEntriesWithList(target, modelEntries, listing.models);
        for (const entry of compared.filter((item) => !item.judged)) {
          emitted = true;
          add({
            id: "profile",
            subject: entry.key,
            status: "info",
            detail: `${command} lists no model of ${entry.provider}, the provider of ${entry.model} (${entry.key} in profile ${active}), so it is not checked`,
            action: `Configure ${entry.provider} in ${label(target)} or log in to it (\`${vocabulary.list.login}\`), then run \`ospec doctor\` again.`,
          });
        }
        for (const entry of compared.filter((item) => item.judged && !item.listed)) {
          emitted = true;
          add({
            id: "profile",
            subject: entry.key,
            status: "warn",
            cause: `${command} does not list ${entry.model}, the ${entry.key} model of profile ${active}, so those agents inherit the session model`,
            action: switchFix,
          });
        }
      }
    } else {
      emitted = true;
      add({ id: "profile", status: "info", detail: `${label(target)} does not list its models from its CLI, so the models of profile ${active} are not checked` });
    }
  }

  if (effortRoles.length && !vocabulary.agentEffortField) {
    emitted = true;
    add({
      id: "profile",
      subject: "effort",
      status: "warn",
      cause: `${label(target)} does not support an effort field in agent definitions, so the effort floor of profile ${active} (${effortRoles.join(", ")}) is not written to installed agents and inherits the host effort`,
      action: `Use a host with an agent effort field (Claude Code, Codex, OpenCode, Copilot CLI) or ${switchFix}`,
    });
  }

  if (vocabulary.staticOverridesLaunch) {
    const staticRoles = PROFILE_ROLES.filter((role) => {
      const entry = roles[role];
      if (!entry) return false;
      return (Boolean(entry.model) && writableModel(target, entry.model) !== null) || Boolean(entry.effort && vocabulary.agentEffortField);
    });
    if (staticRoles.length) {
      emitted = true;
      add({
        id: "profile",
        subject: "precedence",
        status: "warn",
        cause: `${label(target)} static agent fields written by profile ${active} (${staticRoles.join(", ")}) override launch parameters, so they fix a ceiling as well as a floor`,
        action: `Reinstall with \`npm run ${HOST_SETUP[target].script} -- --profile ${INFERRED_PROFILE}\` to let the main session pick model and effort at launch.`,
      });
    }
  }

  if (!emitted) {
    add({ id: "profile", status: "ok", detail: `active: ${active}` });
  }
}

// --- project and checkout -----------------------------------------------------

// `install:codex -- <repo>` writes the router into the repository and its
// agents into <repo>/.codex. Since E1.14 it also carries the IDD protocol in
// <repo>/.agents/skills/idd, naming its own runtime relative to the repository
// root; installs from before then work only through a global Codex install.
// E1.45: the protocol names the shim, `.codex/ospec-workflow/bin/ospec`; an
// install from before then names node and the script.
const REPO_PROTOCOL_CLI = /`ospec` below means `"?([^`"]+\/bin\/ospec(?:\.cmd)?)"?`|node "([^"]+\/scripts\/ospec\.js)"/;

function codexRepoCheck(root, hosts, add) {
  const agents = readText(path.join(root, "AGENTS.md")) || "";
  const repoInstall = agents.includes(ROUTER_BEGIN) || isDir(path.join(root, ".codex", "agents"));
  if (!repoInstall) return;
  const protocol = readText(path.join(root, ".agents", "skills", "idd", "SKILL.md"));
  if (protocol !== null) {
    const match = REPO_PROTOCOL_CLI.exec(protocol);
    const cli = match?.[1] ?? match?.[2];
    add(cli && fs.existsSync(path.resolve(root, cli))
      ? { id: "codex-repo", status: "ok", detail: cli }
      : {
          id: "codex-repo",
          status: "warn",
          cause: `the repository IDD protocol runs \`${cli ?? "ospec"}\`, which does not exist in this repository`,
          action: "Run `npm run install:codex -- <repo>` in the ospec-workflow checkout to reinstall the protocol with its runtime.",
        });
    return;
  }
  const global = hosts.codex;
  add(global && fs.existsSync(path.join(global.skills, "idd", "SKILL.md"))
    ? { id: "codex-repo", status: "info", detail: "repository Codex install; the IDD protocol and runtime come from the global install" }
    : {
        id: "codex-repo",
        status: "warn",
        cause: "this repository has a Codex install (`install:codex -- <repo>`), which carries no ospec runtime or IDD protocol, and no global Codex install provides them",
        action: "Run `npm run setup:codex` in the ospec-workflow checkout for the global install.",
      });
}

// OpenCode 2.x loads one plugin per id, and the global ospec.js wins over the
// one `install:opencode -- <repo>` writes: that one never loads, and the
// global runtime and hooks run instead, even when both files are identical.
function opencodeRepoCheck(root, hosts, context, add) {
  const project = path.join(root, ".opencode", "plugins", "ospec.js");
  if (!fs.existsSync(project)) return;
  const global = path.join(MANIFEST_HOSTS.opencode.root({ ...context, root }), "plugins", "ospec.js");
  if (!fs.existsSync(global)) {
    add({ id: "opencode-plugin", status: "ok", detail: project });
  } else {
    const version = hosts.opencode?.version;
    add({
      id: "opencode-plugin",
      status: "warn",
      cause: `${global}${version ? ` (ospec-workflow ${version})` : ""} has the same plugin id, ospec, as ${project}; OpenCode loads only the global one, so this repository runs the global runtime and hooks`,
      action: "Run `npm run setup:opencode` in the ospec-workflow checkout so the global install matches, or delete the global plugin if you only use repository installs.",
    });
  }
  opencodeFallback(project, context, add);
  // E1.121 (#580): earlier local installs placed skills at <repo>/skills/ where
  // OpenCode does not discover them unless .opencode/skills/ or config `skills` exists.
  const dotSkill = path.join(root, ".opencode", "skills", "idd", "SKILL.md");
  const legacySkill = path.join(root, "skills", "idd", "SKILL.md");
  if (!fs.existsSync(dotSkill) && fs.existsSync(legacySkill)) {
    const hasConfiguredSkills = ["opencode.jsonc", "opencode.json"].some((name) => {
      const doc = readJsonOrJsonc(path.join(root, name), context.parseJsonc);
      return Array.isArray(doc?.skills) && doc.skills.length > 0;
    });
    if (!hasConfiguredSkills) {
      add({
        id: "opencode-skills",
        status: "error",
        cause: `${path.join(root, "skills")} holds the repository skills outside .opencode/skills/ without a skills entry in opencode.json(c), so OpenCode discovers 0 project skills`,
        action: "Run `npm run install:opencode -- <repo>` in the ospec-workflow checkout to move skills under .opencode/skills/.",
      });
    }
  }
}

function hostsWithoutSdd(hosts) {
  return Object.values(hosts).filter((host) => host.agents && !hasSddPackage(host.agents)).map((host) => host.target);
}

function installDriftChecks(version, hosts, add) {
  for (const host of Object.values(hosts)) {
    if (!host.version) continue;
    add(host.version === version
      ? { id: "install-drift", subject: host.target, status: "ok", detail: version }
      : {
          id: "install-drift",
          subject: host.target,
          status: "warn",
          cause: `${label(host.target)} runs ospec-workflow ${host.version}; the checkout is ${version}`,
          action: setupAction(host.target, host.target === "vscode" ? ", then reload VS Code" : ""),
        });
  }
}

module.exports = {
  HOST_TARGETS: [...Object.keys(MANIFEST_HOSTS), "vscode"],
  codexRepoCheck,
  opencodeRepoCheck,
  detectHosts,
  hostChecks,
  hostsWithoutSdd,
  installDriftChecks,
  modelsCheck,
  profileCheck,
};
