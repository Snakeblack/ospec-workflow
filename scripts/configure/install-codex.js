"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { scanTomlLine, enabledPluginLine } = require("../lib/codex-config.js");
const { runConfigure } = require("./cli.js");
const { runEngramStep, withEngramStep } = require("./engram-setup.js");
const { assertSafeDest } = require("./install-target.js");
const { removeRouterBlock, writeRouterBlock } = require("./instruction-block.js");
const { RUNTIME_DIR_MARKER, SHARED_DIR_MARKER, ospecCliValue, renderRuntimeDir, renderSharedDir, runtimeDirValue, sharedDirValue } = require("./shared-dir.js");
const {
  readOwnershipManifest,
  writeOwnershipManifest,
  withTransientFsRetries,
  mutateFs,
  pruneStaleFiles,
  toPosix,
} = require("./install-engine.js");
const { parseSddFlag, previousInstallHasSdd, resolveWithSdd } = require("./sdd-package.js");
const { DRY_RUN_ROW, PHASE_BUILD, PHASE_FILES, packagesRow, reportBuildFailure, reportModels, reporterFor, restartHint } = require("./install-output.js");
const { warnIfUvxMissing } = require("./mcp-prereqs.js");
const { ensureOspecGitignore } = require("../lib/ospec-gitignore.js");

const PHASE_REPAIR = "Reparar config.toml";
const PHASE_MCP = "Registrar servidores MCP";


function usage() {
  return (
    "uso: install-codex [<destRepo>] [--native|--marketplace <directorio>] [--dry-run] [--repair-config] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--no-router] [--source <sourceRepo>] [--model <tier>=<modelo>] [--verbose]\n" +
    "  --no-router      no escribe el router en AGENTS.md y quita el que escribió una instalación anterior\n" +
    "  --repair-config  solo instalación global: quita la asignación heredada exacta service_tier = \"default\" del nivel superior, con copia de seguridad y vuelta atrás\n" +
    "  --verbose        muestra el detalle (ficheros, salida de los validadores y de la CLI)\n" +
    "  p. ej. npm run install:codex -- ../my-project\n"
  );
}

function parseArgs(argv) {
  const args = { dryRun: false, repairConfig: false, validate: true, source: undefined, destRepo: undefined };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--native") args.native = true;
    else if (arg === "--marketplace") {
      const dir = argv[++i];
      if (!dir || dir.startsWith("-")) return { error: "missing value for --marketplace" };
      args.marketplace = dir;
    }
    else if (arg === "--repair-config") args.repairConfig = true;
    else if (arg === "--no-validate") args.validate = false;
    else if (arg === "--with-extras") args.withExtras = true;
    else if (arg === "--no-router") args.noRouter = true;
    else if (parseSddFlag(arg, args)) {
      if (args.error) return args;
    }
    else if (arg === "--source") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args.error = "missing value for --source";
        return args;
      }
      args.source = next;
      i += 1;
    }
    else if (arg.startsWith("-")) {
      args.error = `unknown option: ${arg}`;
      return args;
    }
    else positional.push(arg);
  }
  if (positional.length > 1) {
    args.error = "only one destination repository may be provided";
    return args;
  }
  [args.destRepo] = positional;
  if (args.marketplace && args.withSdd) args.error = "--marketplace cannot be combined with --with-sdd. Usa --native --with-sdd.";
  if (args.marketplace && (args.native || args.destRepo)) args.error = "--marketplace cannot be combined with --native or a repository";
  return args;
}

function resolveBinFromPath(binName) {
  const pathEnv = process.env.PATH || "";
  const delimiter = process.platform === "win32" ? ";" : ":";
  const extensions = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];

  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    for (const ext of extensions) {
      const fullPath = path.join(dir, binName + ext);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.isFile()) {
          return fullPath;
        }
      } catch {
        // ignore access/existence errors
      }
    }
  }
  return null;
}

function resolveCodexInvocation(bin, args, deps = {}) {
  const platform = deps.platform || process.platform;
  const execPath = deps.execPath || process.execPath;
  const fsImpl = deps.fs || fs;
  if (platform === "win32" && /\.(?:cmd|bat|ps1)$/i.test(bin)) {
    const cliPath = path.join(
      path.dirname(bin),
      "node_modules",
      "@openai",
      "codex",
      "bin",
      "codex.js",
    );
    if (fsImpl.existsSync(cliPath)) {
      return { command: execPath, args: [cliPath, ...args] };
    }
  }
  return { command: bin, args };
}

function findCodexBin(deps = {}) {
  const spawn = deps.spawnSync || spawnSync;
  const resolveBin = deps.resolveBinFromPath || resolveBinFromPath;
  const resolveInvocation = deps.resolveCodexInvocation || resolveCodexInvocation;
  const resolved = resolveBin("codex");
  if (resolved) {
    const invocation = resolveInvocation(resolved, ["--version"], deps);
    const probe = spawn(invocation.command, invocation.args, { stdio: "ignore", shell: false, windowsHide: true });
    if (!probe.error) {
      return resolved;
    }
  }
  return null;
}

function copyTree(sourceDir, destDir, fsImpl = fs) {
  fsImpl.mkdirSync(path.dirname(destDir), { recursive: true });
  fsImpl.cpSync(sourceDir, destDir, { recursive: true, force: true });
}

function copyCodexRuntime(outDir, runtimeDir, deps = {}) {
  const fsImpl = deps.fs || fs;
  const result = { updated: [], unchanged: [] };
  const scriptsSource = path.join(outDir, "scripts");
  if (fsImpl.existsSync(scriptsSource)) {
    syncTreeByContent(scriptsSource, path.join(runtimeDir, "scripts"), fsImpl, result);
  }
  const schemasSource = path.join(outDir, "schemas");
  const schemasDestination = path.join(runtimeDir, "schemas");
  if (fsImpl.existsSync(schemasSource)) {
    pruneManagedTree(schemasSource, schemasDestination, fsImpl);
    syncTreeByContent(schemasSource, schemasDestination, fsImpl, result);
  }
  // E1.45: the ospec shims the IDD protocol names, beside scripts/.
  const binSource = path.join(outDir, "bin");
  const binDestination = path.join(runtimeDir, "bin");
  if (fsImpl.existsSync(binSource)) {
    pruneManagedTree(binSource, binDestination, fsImpl);
    syncTreeByContent(binSource, binDestination, fsImpl, result);
  }
  // E1.94: the CLI reads each agent's floor from models.yaml beside scripts/.
  const modelsSource = path.join(outDir, "models.yaml");
  if (fsImpl.existsSync(modelsSource)) {
    fsImpl.mkdirSync(runtimeDir, { recursive: true });
    syncFileByContent(modelsSource, path.join(runtimeDir, "models.yaml"), fsImpl, result);
  }
  return result;
}

function filesMatch(source, destination, fsImpl = fs) {
  try {
    return fsImpl.readFileSync(source).equals(fsImpl.readFileSync(destination));
  } catch {
    return false;
  }
}

function syncTreeByContent(sourceDir, destDir, fsImpl = fs, result = { updated: [], unchanged: [] }) {
  fsImpl.mkdirSync(destDir, { recursive: true });
  for (const entry of fsImpl.readdirSync(sourceDir, { withFileTypes: true })) {
    const source = path.join(sourceDir, entry.name);
    const destination = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      syncTreeByContent(source, destination, fsImpl, result);
    } else if (entry.isFile()) {
      syncFileByContent(source, destination, fsImpl, result);
    }
  }
  return result;
}

function syncFileByContent(source, destination, fsImpl = fs, result = { updated: [], unchanged: [] }) {
  if (filesMatch(source, destination, fsImpl)) {
    result.unchanged.push(destination);
  } else {
    fsImpl.copyFileSync(source, destination);
    result.updated.push(destination);
  }
  return result;
}

function pruneManagedTree(sourceDir, destDir, fsImpl = fs) {
  if (!fsImpl.existsSync(destDir)) return;
  const sourceEntries = new Map(fsImpl.readdirSync(sourceDir, { withFileTypes: true }).map((entry) => [entry.name, entry]));
  for (const entry of fsImpl.readdirSync(destDir, { withFileTypes: true })) {
    const sourceEntry = sourceEntries.get(entry.name);
    const source = path.join(sourceDir, entry.name);
    const destination = path.join(destDir, entry.name);
    if (!sourceEntry || sourceEntry.isDirectory() !== entry.isDirectory()) {
      fsImpl.rmSync(destination, { recursive: true, force: true });
    } else if (sourceEntry.isDirectory()) {
      pruneManagedTree(source, destination, fsImpl);
    }
  }
}

// The preflight only reads, so one pass resolves the approved root and each
// shared parent once instead of once per entry (slow on Windows).
function preflightManagedTree(sourceDir, destDir, approvedRoot, fsImpl = fs, canonical = new Map()) {
  const sourceStat = lstatIfExists(sourceDir, fsImpl);
  if (!sourceStat?.isDirectory() || sourceStat.isSymbolicLink()) {
    throw new Error(`generated Codex skills root must be a real directory: ${sourceDir}`);
  }

  for (const entry of fsImpl.readdirSync(sourceDir, { withFileTypes: true })) {
    const source = path.join(sourceDir, entry.name);
    const destination = path.join(destDir, entry.name);
    assertManagedPathSafe(approvedRoot, destination, "Codex skill destination", fsImpl, canonical);
    if (entry.isDirectory()) {
      preflightManagedTree(source, destination, approvedRoot, fsImpl, canonical);
    } else if (!entry.isFile()) {
      throw new Error(`generated Codex skill entry must be a regular file or directory: ${source}`);
    }
  }
}

function syncCodexSkills(outDir, skillsRoot, deps = {}) {
  const fsImpl = deps.fs || fs;
  const source = path.join(outDir, "skills");
  const approvedRoot = deps.approvedRoot || path.dirname(path.dirname(skillsRoot));
  preflightManagedTree(source, skillsRoot, approvedRoot, fsImpl);
  return syncTreeByContent(source, skillsRoot, fsImpl);
}

function appendAgentSkillConfig(agentPath, skillPath, fsImpl = fs) {
  const text = fsImpl.readFileSync(agentPath, "utf8");
  const config = `\n[[skills.config]]\npath = ${JSON.stringify(skillPath)}\nenabled = true\n`;
  fsImpl.writeFileSync(agentPath, text.replace(/\n?\[\[skills\.config\]\][\s\S]*$/m, "").replace(/\s*$/, "\n") + config);
}

function isManagedHook(hook) {
  return [hook?.command, hook?.commandWindows].some(command =>
    typeof command === "string" && command.includes("ospec-workflow") &&
    (command.includes("OSPEC_TARGET=codex") || command.includes("ospec-codex-hook.js")),
  );
}

function installCodexHooks(outDir, codexRoot, runtimeDir, deps = {}) {
  const fsImpl = deps.fs || fs;
  const sourcePath = path.join(outDir, "hooks.json");
  const destPath = path.join(codexRoot, "hooks.json");
  if (!fsImpl.existsSync(sourcePath)) {
    return;
  }

  const generated = JSON.parse(fsImpl.readFileSync(sourcePath, "utf8"));
  if (!generated.hooks || typeof generated.hooks !== "object" || Array.isArray(generated.hooks)) {
    throw new Error("generated Codex hooks.json must contain a hooks object");
  }

  let existing = { hooks: {} };
  if (fsImpl.existsSync(destPath)) {
    existing = JSON.parse(fsImpl.readFileSync(destPath, "utf8"));
    if (!existing.hooks || typeof existing.hooks !== "object" || Array.isArray(existing.hooks)) {
      throw new Error("existing Codex hooks.json must contain a hooks object");
    }
  }

  const renderCommand = deps.renderCommand || ((value, key) => {
    const runtime = path.resolve(runtimeDir).split(path.sep).join(key === "commandWindows" ? "\\" : "/");
    return value.replaceAll("__OSPEC_RUNTIME__", runtime);
  });
  const renderValue = (value, key) => {
    if (typeof value === "string") {
      return renderCommand(value, key);
    }
    if (Array.isArray(value)) {
      return value.map((entry) => renderValue(entry));
    }
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        renderValue(childValue, childKey),
      ]));
    }
    return value;
  };
  for (const [event, groups] of Object.entries(generated.hooks)) {
    const rendered = renderValue(groups);
    const preserved = Array.isArray(existing.hooks[event])
      ? existing.hooks[event].flatMap(group => {
        if (!Array.isArray(group?.hooks)) return [group];
        const hooks = group.hooks.filter(hook => !isManagedHook(hook));
        if (hooks.length === group.hooks.length) return [group];
        return hooks.length ? [{ ...group, hooks }] : [];
      })
      : [];
    existing.hooks[event] = [...preserved, ...rendered];
  }
  fsImpl.mkdirSync(codexRoot, { recursive: true });
  fsImpl.writeFileSync(destPath, JSON.stringify(existing, null, 2) + "\n");
}



function normalizeCodexMcpName(name) {
  const leaf = String(name).split("/").filter(Boolean).pop() || "mcp";
  const normalized = leaf.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  if (!normalized) {
    throw new Error("source .mcp.json contains an unsupported Codex MCP definition");
  }
  return normalized;
}

function readCodexMcpDefinitions(sourceDir, fsImpl = fs) {
  const mcpPath = path.join(sourceDir, ".mcp.json");
  if (!fsImpl.existsSync(mcpPath)) {
    return [];
  }
  const parsed = JSON.parse(fsImpl.readFileSync(mcpPath, "utf8"));
  const servers = parsed?.mcpServers || parsed?.mcp_servers || parsed;
  if (!servers || typeof servers !== "object" || Array.isArray(servers)) {
    throw new Error("source .mcp.json must contain an MCP server map");
  }

  const definitions = [];
  const names = new Set();
  for (const [sourceName, server] of Object.entries(servers)) {
    if (!server || typeof server !== "object" || typeof server.command !== "string") {
      throw new Error("source .mcp.json contains an unsupported Codex MCP definition");
    }
    const name = normalizeCodexMcpName(sourceName);
    const args = Array.isArray(server.args) ? server.args.map(String) : [];
    const env = server.env && typeof server.env === "object" ? { ...server.env } : {};
    const definition = { name, command: server.command, args, env };
    if (names.has(name)) {
      throw new Error(`multiple MCP definitions normalize to the Codex name: ${name}`);
    }
    names.add(name);
    definitions.push(definition);
  }
  return definitions;
}

function sameStringArray(left, right) {
  return Array.isArray(left) && Array.isArray(right) &&
    left.length === right.length && left.every((value, index) => value === right[index]);
}

function sameEnv(left = {}, right = {}) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  if (!sameStringArray(leftKeys, rightKeys)) return false;
  return leftKeys.every((key) => String(left[key]) === String(right[key]));
}

function sameMcpIdentity(existing, definition) {
  const transport = existing?.transport || existing;
  return transport?.type !== "http" &&
    transport?.command === definition.command &&
    sameStringArray(transport?.args || [], definition.args || []) &&
    sameEnv(transport?.env || existing?.env || {}, definition.env || {});
}

function createMcpMutationJournal(codexBin, deps, stderr) {
  const addedNames = [];
  let active = true;
  return {
    record(name) {
      if (active && !addedNames.includes(name)) addedNames.push(name);
    },
    forget(name) {
      const index = addedNames.indexOf(name);
      if (index >= 0) addedNames.splice(index, 1);
    },
    commit() {
      active = false;
      addedNames.length = 0;
    },
    rollback() {
      if (!active) return;
      active = false;
      const names = addedNames.splice(0).reverse();
      const runCodexCommand = deps.runCodexCommand || defaultRunCodexCommand;
      for (const name of names) {
        let removed;
        try {
          removed = runCodexCommand(codexBin, ["mcp", "remove", name], deps);
        } catch {
          stderr.write("failed to roll back a newly added Codex MCP server; pre-existing servers were preserved\n");
          continue;
        }
        const exitCode = removed.status === null || removed.status === undefined ? 1 : removed.status;
        if (exitCode !== 0) {
          stderr.write("failed to roll back a newly added Codex MCP server; pre-existing servers were preserved\n");
        }
      }
    },
  };
}

function isValidCodexMcpDefinition(definition) {
  return Boolean(
    definition &&
    typeof definition.name === "string" &&
    typeof definition.command === "string" &&
    Array.isArray(definition.args),
  );
}

function ensureCodexMcps(codexBin, definitions, deps = {}) {
  if (!Array.isArray(definitions) || definitions.length === 0) {
    return 0;
  }
  const runCodexCommand = deps.runCodexCommand || defaultRunCodexCommand;
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
  if (definitions.some((definition) => !isValidCodexMcpDefinition(definition))) {
    stderr.write("unsupported Codex MCP definition; no MCP configuration was changed\n");
    return 1;
  }
  let listed;
  try {
    listed = runCodexCommand(codexBin, ["mcp", "list", "--json"], deps);
  } catch {
    stderr.write("codex command failed while listing MCP servers; no MCP configuration was changed\n");
    return 1;
  }
  if (listed.stderr) stderr.write(listed.stderr);
  const listExitCode = listed.status === null || listed.status === undefined ? 1 : listed.status;
  if (listExitCode !== 0) {
    stderr.write("codex command failed while listing MCP servers; no MCP configuration was changed\n");
    if (/unknown variant [`'"]?default[`'"]?/i.test(listed.stderr || "") && /service_tier/i.test(listed.stderr || "")) {
      stderr.write(
        "Codex rejected the legacy service_tier value. Re-run explicitly with: npm run setup:codex:repair\n",
      );
    }
    return listExitCode;
  }

  let existing;
  try {
    existing = JSON.parse(listed.stdout || "[]");
  } catch (error) {
    stderr.write(`codex mcp list returned invalid JSON: ${error.message}\n`);
    return 1;
  }
  if (!Array.isArray(existing)) {
    stderr.write("codex mcp list returned an unexpected JSON shape\n");
    return 1;
  }

  const addedNames = [];
  const rollbackAdditions = () => {
    for (const name of [...addedNames].reverse()) {
      deps.mcpMutationJournal?.forget(name);
      let removed;
      try {
        removed = runCodexCommand(codexBin, ["mcp", "remove", name], deps);
      } catch {
        stderr.write("failed to roll back a newly added Codex MCP server; pre-existing servers were preserved\n");
        continue;
      }
      const removeExitCode = removed.status === null || removed.status === undefined ? 1 : removed.status;
      if (removeExitCode !== 0) {
        stderr.write("failed to roll back a newly added Codex MCP server; pre-existing servers were preserved\n");
      }
    }
  };

  for (const definition of definitions) {
    const equivalent = existing.find((server) => sameMcpIdentity(server, definition));
    if (equivalent) {
      stdout.write(`  se reutiliza el MCP existente '${equivalent.name}' para ${definition.name}; no se añade un duplicado\n`);
      continue;
    }
    const nameCollision = existing.find((server) => server?.name === definition.name);
    if (nameCollision) {
      stderr.write(
        `MCP '${definition.name}' already exists with a different command; preserving the user-owned entry\n`,
      );
      continue;
    }

    const envArgs = [];
    if (definition.env && typeof definition.env === "object") {
      for (const [key, value] of Object.entries(definition.env)) {
        envArgs.push("--env", `${key}=${value}`);
      }
    }

    const commandArgs = ["mcp", "add", definition.name, ...envArgs, "--", definition.command, ...definition.args];
    let added;
    try {
      added = runCodexCommand(codexBin, commandArgs, deps);
    } catch {
      stderr.write("codex command failed while adding a supported MCP server\n");
      rollbackAdditions();
      return 1;
    }
    if (added.stdout) stdout.write(added.stdout);
    if (added.stderr) stderr.write(added.stderr);
    const addExitCode = added.status === null || added.status === undefined ? 1 : added.status;
    if (addExitCode !== 0) {
      stderr.write(`codex command failed: ${codexBin} ${commandArgs.join(" ")}\n`);
      rollbackAdditions();
      return addExitCode;
    }
    addedNames.push(definition.name);
    deps.mcpMutationJournal?.record(definition.name);
    existing.push({
      name: definition.name,
      transport: { type: "stdio", command: definition.command, args: definition.args, env: definition.env },
    });
  }
  return 0;
}

function copyCodexAgents(outDir, destDir, deps = {}) {
  const fsImpl = deps.fs || fs;
  const dryRun = deps.dryRun || false;
  const skillsRoot = deps.skillsRoot;
  const agentsDir = path.join(outDir, ".codex", "agents");
  const copied = [];
  if (!dryRun) fsImpl.mkdirSync(destDir, { recursive: true });
  for (const entry of fsImpl.readdirSync(agentsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".toml")) {
      continue;
    }
    const src = path.join(agentsDir, entry.name);
    const dest = path.join(destDir, entry.name);
    assertManagedPathSafe(destDir, dest, "Codex agent file destination", fsImpl);
    copied.push(dest);
    if (!dryRun) {
      fsImpl.copyFileSync(src, dest);
      if (skillsRoot) {
        appendAgentSkillConfig(dest, path.join(skillsRoot, path.basename(entry.name, ".toml")), fsImpl);
      }
    }
  }
  return copied;
}

function defaultRunCodexCommand(bin, args, deps = {}) {
  const spawn = deps.spawnSync || spawnSync;
  const invocation = resolveCodexInvocation(bin, args, deps);
  const result = spawn(invocation.command, invocation.args, { encoding: "utf8", shell: false, windowsHide: true });
  if (result.error) {
    return {
      status: 1,
      stdout: "",
      stderr: `failed to execute codex command '${bin}': ${result.error.message || result.error}\n`
    };
  }
  return result;
}

function transformLegacyServiceTier(input) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) return { matched: false, bytes };

  const hasBom = text.startsWith("\uFEFF");
  const body = hasBom ? text.slice(1) : text;
  const lines = body.match(/[^\r\n]*(?:\r\n|\n|$)/g)?.filter((line) => line.length > 0) || [];
  let topLevel = true;
  let state = "normal";
  let matches = 0;
  const kept = [];
  for (const line of lines) {
    const content = line.replace(/(?:\r\n|\n)$/, "");
    const startsInNormalState = state === "normal";
    if (startsInNormalState && /^[ \t]*\[/.test(content)) topLevel = false;
    const isLegacyAssignment = startsInNormalState && topLevel &&
      /^[ \t]*service_tier[ \t]+=[ \t]+"default"[ \t]*(?:\r\n|\n|$)$/.test(line);
    const scanned = scanTomlLine(line, state);
    if (!scanned.valid) return { matched: false, bytes };
    state = scanned.state;
    if (isLegacyAssignment) {
      matches += 1;
    } else {
      kept.push(line);
    }
  }
  if (state !== "normal" || matches !== 1) return { matched: false, bytes };
  return { matched: true, bytes: Buffer.from((hasBom ? "\uFEFF" : "") + kept.join(""), "utf8") };
}

function allocateUniqueBackup(configPath, originalMode, fsImpl) {
  for (let index = 0; index < 1000; index += 1) {
    const candidate = `${configPath}.ospec-backup${index === 0 ? "" : `.${index}`}`;
    try {
      fsImpl.copyFileSync(configPath, candidate, fs.constants.COPYFILE_EXCL);
      fsImpl.chmodSync(candidate, originalMode);
      return candidate;
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    }
  }
  throw new Error("could not allocate a unique Codex config backup path");
}

function allocateUniqueTemporary(configPath, originalMode, fsImpl) {
  for (let index = 0; index < 1000; index += 1) {
    const candidate = `${configPath}.ospec-repair-${process.pid}${index === 0 ? "" : `-${index}`}`;
    try {
      const fd = fsImpl.openSync(candidate, "wx", originalMode);
      fsImpl.closeSync(fd);
      return candidate;
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    }
  }
  throw new Error("could not allocate a unique Codex config repair path");
}

function findUniqueRecoveryPath(configPath, fsImpl) {
  for (let index = 0; index < 1000; index += 1) {
    const candidate = `${configPath}.ospec-original${index === 0 ? "" : `.${index}`}`;
    if (!fsImpl.existsSync(candidate)) return candidate;
  }
  throw new Error("could not allocate a unique Codex config recovery path");
}

function removeRepairArtifact(targetPath, fsImpl) {
  if (!targetPath) return;
  try {
    fsImpl.rmSync(targetPath, { force: true, maxRetries: 3, retryDelay: 10 });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

function acquireConfigRepairLock(configPath, mode, fsImpl) {
  const lockPath = `${configPath}.ospec-repair.lock`;
  let fd;
  try {
    fd = fsImpl.openSync(lockPath, "wx", mode);
    fsImpl.closeSync(fd);
    return lockPath;
  } catch (error) {
    if (fd !== undefined) {
      try { fsImpl.closeSync(fd); } catch {}
    }
    if (error?.code === "EEXIST") {
      throw new Error(`Codex config repair is already locked: ${lockPath}`);
    }
    throw error;
  }
}

function configMatchesSnapshot(configPath, expectedStat, expectedBytes, fsImpl) {
  const currentStat = lstatIfExists(configPath, fsImpl);
  if (!currentStat || !currentStat.isFile() || currentStat.isSymbolicLink() ||
      currentStat.dev !== expectedStat.dev || currentStat.ino !== expectedStat.ino ||
      currentStat.size !== expectedStat.size || currentStat.mtimeMs !== expectedStat.mtimeMs ||
      currentStat.mode !== expectedStat.mode) {
    return false;
  }
  try {
    return fsImpl.readFileSync(configPath).equals(expectedBytes);
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

function concurrentConfigError(message = "Codex config changed concurrently; repair stopped without overwriting the newer file") {
  const error = new Error(message);
  error.code = "CODEX_CONFIG_CHANGED_CONCURRENTLY";
  return error;
}

function assertConfigIdentityUnchanged(configPath, expectedStat, expectedBytes, fsImpl) {
  if (!configMatchesSnapshot(configPath, expectedStat, expectedBytes, fsImpl)) {
    throw concurrentConfigError();
  }
}

function sanitizeCodexDiagnostic(value) {
  return String(value || "")
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

function validationFailureMessage(validation) {
  const details = [];
  const stderr = sanitizeCodexDiagnostic(validation?.stderr);
  const stdout = sanitizeCodexDiagnostic(validation?.stdout);
  if (stderr) details.push(`stderr: ${stderr}`);
  if (stdout) details.push(`stdout: ${stdout}`);
  const suffix = details.length > 0 ? ` (${details.join("; ")})` : "";
  return `Codex config validation failed after repair${suffix}; the original configuration will be restored`;
}

function disableClaudeMod(bytes) {
  const text = bytes.toString("utf8");
  const index = enabledPluginLine(text, "ospec-workflow-mod@ospec-tools");
  if (index < 0 || !Buffer.from(text).equals(bytes)) return { matched: false };
  const lines = text.split("\n");
  lines[index] = lines[index].replace("true", "false");
  return { matched: true, bytes: Buffer.from(lines.join("\n")) };
}

function repairCodexConfig(configPath, codexBin, deps = {}, transform = transformLegacyServiceTier) {
  const fsImpl = deps.fs || fs;
  const dryRun = deps.dryRun || false;
  const runCodexCommand = deps.runCodexCommand || defaultRunCodexCommand;
  const stat = lstatIfExists(configPath, fsImpl);
  if (!stat) return { status: "no-match" };
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Codex config repair requires a regular non-symlink file: ${configPath}`);
  }
  assertManagedPathSafe(path.dirname(configPath), configPath, "Codex config repair target", fsImpl);

  const originalBytes = fsImpl.readFileSync(configPath);
  const transformed = transform(originalBytes);
  if (!transformed.matched) return { status: "no-match" };
  if (dryRun) return { status: "would-repair" };
  if (!codexBin) throw new Error("Codex CLI is required to validate --repair-config");

  const originalMode = stat.mode;
  const retryOptions = deps.retryOptions || {};
  const lockPath = acquireConfigRepairLock(configPath, originalMode, fsImpl);
  try {
    assertConfigIdentityUnchanged(configPath, stat, originalBytes, fsImpl);
    const backupPath = allocateUniqueBackup(configPath, originalMode, fsImpl);
    let temporaryPath;
    let recoveryPath;
    let originalMoved = false;
    let transformedStat;
    try {
      temporaryPath = allocateUniqueTemporary(configPath, originalMode, fsImpl);
      fsImpl.writeFileSync(temporaryPath, transformed.bytes);
      fsImpl.chmodSync(temporaryPath, originalMode);
      transformedStat = fsImpl.lstatSync(temporaryPath);
      assertConfigIdentityUnchanged(configPath, stat, originalBytes, fsImpl);

      recoveryPath = findUniqueRecoveryPath(configPath, fsImpl);
      withTransientFsRetries(() => {
        assertConfigIdentityUnchanged(configPath, stat, originalBytes, fsImpl);
        fsImpl.renameSync(configPath, recoveryPath);
      }, retryOptions);
      originalMoved = true;
      if (!configMatchesSnapshot(recoveryPath, stat, originalBytes, fsImpl)) {
        throw concurrentConfigError(
          "Codex config changed concurrently during publication; the captured bytes will be restored without publishing the stale repair",
        );
      }
      withTransientFsRetries(() => fsImpl.renameSync(temporaryPath, configPath), retryOptions);
      temporaryPath = undefined;
      if (!configMatchesSnapshot(configPath, transformedStat, transformed.bytes, fsImpl)) {
        throw concurrentConfigError();
      }

      const validation = runCodexCommand(codexBin, ["mcp", "list", "--json"], deps);
      const validationExitCode = validation?.status === null || validation?.status === undefined
        ? 1
        : validation.status;
      if (validationExitCode !== 0) {
        const error = new Error(validationFailureMessage(validation));
        error.code = "CODEX_CONFIG_VALIDATION_FAILED";
        throw error;
      }
      if (!configMatchesSnapshot(configPath, transformedStat, transformed.bytes, fsImpl)) {
        throw concurrentConfigError();
      }
      if (!configMatchesSnapshot(recoveryPath, stat, originalBytes, fsImpl)) {
        throw concurrentConfigError(
          "Codex config recovery changed concurrently; it will not be deleted",
        );
      }

      removeRepairArtifact(recoveryPath, fsImpl);
      recoveryPath = undefined;
      return { status: "repaired", backupPath };
    } catch (error) {
      const rollbackErrors = [];
      if (originalMoved) {
        try {
          const currentConfig = lstatIfExists(configPath, fsImpl);
          if (currentConfig && (!transformedStat ||
              !configMatchesSnapshot(configPath, transformedStat, transformed.bytes, fsImpl))) {
            throw concurrentConfigError(
              "Codex config changed concurrently during rollback; the newer file was preserved",
            );
          }
          if (currentConfig) removeRepairArtifact(configPath, fsImpl);
          if (recoveryPath && fsImpl.existsSync(recoveryPath)) {
            withTransientFsRetries(() => fsImpl.renameSync(recoveryPath, configPath), retryOptions);
            recoveryPath = undefined;
          } else {
            fsImpl.copyFileSync(backupPath, configPath);
            fsImpl.chmodSync(configPath, originalMode);
          }
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      try { removeRepairArtifact(temporaryPath, fsImpl); } catch (cleanupError) { rollbackErrors.push(cleanupError); }
      if (rollbackErrors.length > 0) {
        const evidence = [backupPath, recoveryPath].filter(Boolean).join(", ");
        throw new AggregateError(
          [error, ...rollbackErrors],
          `Codex config repair failed and rollback was incomplete; recovery evidence retained at ${evidence}`,
        );
      }
      throw error;
    }
  } finally {
    removeRepairArtifact(lockPath, fsImpl);
  }
}

function lstatIfExists(targetPath, fsImpl = fs) {
  try {
    return fsImpl.lstatSync(targetPath);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

// `canonical` memoizes the paths one read-only pass resolves; a missing path
// resolves under its nearest existing ancestor.
function realpathIfExists(targetPath, fsImpl = fs, canonical = null) {
  const resolved = path.resolve(targetPath);
  if (canonical?.has(resolved)) return canonical.get(resolved);
  let real;
  try {
    real = fsImpl.realpathSync(resolved);
  } catch (error) {
    const parent = path.dirname(resolved);
    if (error.code !== "ENOENT" || parent === resolved) {
      throw error;
    }
    real = path.resolve(realpathIfExists(parent, fsImpl, canonical), path.basename(resolved));
  }
  canonical?.set(resolved, real);
  return real;
}

function assertManagedPathSafe(rootPath, managedPath, label, fsImpl = fs, canonical = null) {
  const resolvedRoot = path.resolve(rootPath);
  const resolvedManaged = path.resolve(managedPath);
  const rootStat = lstatIfExists(resolvedRoot, fsImpl);
  if (rootStat?.isSymbolicLink()) {
    throw new Error(`${label} redirects through a symlinked or canonicalized root: ${resolvedRoot}`);
  }
  const managedStat = lstatIfExists(resolvedManaged, fsImpl);
  if (managedStat?.isSymbolicLink()) {
    throw new Error(`${label} redirects through a symlinked or canonicalized path: ${resolvedManaged}`);
  }
  const canonicalRoot = realpathIfExists(resolvedRoot, fsImpl, canonical);
  const canonicalManaged = realpathIfExists(path.dirname(resolvedManaged), fsImpl, canonical);
  const relative = path.relative(canonicalRoot, canonicalManaged);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`${label} escapes the approved Codex root via canonical path redirection`);
  }
}

function snapshotPath(targetPath, fsImpl) {
  const stat = lstatIfExists(targetPath, fsImpl);
  if (!stat) return { type: "missing" };
  if (stat.isFile()) {
    return { type: "file", bytes: fsImpl.readFileSync(targetPath), mode: stat.mode };
  }
  if (stat.isSymbolicLink()) {
    return { type: "symlink", link: fsImpl.readlinkSync(targetPath) };
  }
  if (stat.isDirectory()) {
    return {
      type: "directory",
      mode: stat.mode,
      entries: fsImpl.readdirSync(targetPath).map((name) => [name, snapshotPath(path.join(targetPath, name), fsImpl)]),
    };
  }
  throw new Error(`cannot transact unsupported filesystem entry: ${targetPath}`);
}

function removePathIfPresent(targetPath, fsImpl, retryOptions = {}) {
  if (lstatIfExists(targetPath, fsImpl)) {
    mutateFs("rollback remove", targetPath, () => fsImpl.rmSync(targetPath, { recursive: true, force: true }), { target: "codex", ...retryOptions });
  }
}

function restorePath(targetPath, snapshot, fsImpl, retryOptions = {}) {
  if (snapshot.type === "missing") {
    const stat = lstatIfExists(targetPath, fsImpl);
    if (!stat) return;
    if (stat.isDirectory()) {
      try {
        mutateFs("rollback rmdir", targetPath, () => fsImpl.rmdirSync(targetPath), { target: "codex", ...retryOptions });
      } catch (error) {
        if (error.code !== "ENOTEMPTY" && error.code !== "EEXIST") throw error;
      }
    } else {
      mutateFs("rollback remove", targetPath, () => fsImpl.rmSync(targetPath, { force: true }), { target: "codex", ...retryOptions });
    }
    return;
  }

  removePathIfPresent(targetPath, fsImpl, retryOptions);
  mutateFs("rollback mkdir", path.dirname(targetPath), () => fsImpl.mkdirSync(path.dirname(targetPath), { recursive: true }), { target: "codex", ...retryOptions });
  if (snapshot.type === "file") {
    mutateFs("rollback write", targetPath, () => fsImpl.writeFileSync(targetPath, snapshot.bytes), { target: "codex", ...retryOptions });
    mutateFs("rollback chmod", targetPath, () => fsImpl.chmodSync(targetPath, snapshot.mode), { target: "codex", ...retryOptions });
  } else if (snapshot.type === "symlink") {
    mutateFs("rollback symlink", targetPath, () => fsImpl.symlinkSync(snapshot.link, targetPath), { target: "codex", ...retryOptions });
  } else if (snapshot.type === "directory") {
    mutateFs("rollback mkdir", targetPath, () => fsImpl.mkdirSync(targetPath, { recursive: true }), { target: "codex", ...retryOptions });
    for (const [name, child] of snapshot.entries) {
      restorePath(path.join(targetPath, name), child, fsImpl, retryOptions);
    }
    mutateFs("rollback chmod", targetPath, () => fsImpl.chmodSync(targetPath, snapshot.mode), { target: "codex", ...retryOptions });
  }
}

function createFilesystemTransaction(fsImpl = fs, retryOptions = {}) {
  const snapshots = new Map();
  let active = true;
  const capture = (targetPath) => {
    const absolute = path.resolve(targetPath);
    if (!snapshots.has(absolute)) snapshots.set(absolute, snapshotPath(absolute, fsImpl));
  };
  const captureMissingDirectories = (targetPath) => {
    const missing = [];
    let current = path.resolve(targetPath);
    while (!lstatIfExists(current, fsImpl)) {
      missing.push(current);
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
    for (const directory of missing.reverse()) capture(directory);
  };
  const transactionalFs = new Proxy(fsImpl, {
    get(target, property) {
      if (property === "mkdirSync") {
        return (targetPath, options) => {
          captureMissingDirectories(targetPath);
          return mutateFs("mkdir", targetPath, () => target.mkdirSync(targetPath, options), { target: "codex", ...retryOptions });
        };
      }
      if (property === "copyFileSync") {
        return (source, destination, ...args) => {
          capture(destination);
          return mutateFs("copy", destination, () => target.copyFileSync(source, destination, ...args), { target: "codex", ...retryOptions });
        };
      }
      if (property === "writeFileSync") {
        return (targetPath, ...args) => {
          capture(targetPath);
          return mutateFs("write", targetPath, () => target.writeFileSync(targetPath, ...args), { target: "codex", ...retryOptions });
        };
      }
      if (property === "rmSync") {
        return (targetPath, options) => {
          capture(targetPath);
          return mutateFs("remove", targetPath, () => target.rmSync(targetPath, options), { target: "codex", ...retryOptions });
        };
      }
      return target[property];
    },
  });
  return {
    fs: transactionalFs,
    commit() {
      active = false;
      snapshots.clear();
    },
    rollback() {
      if (!active) return [];
      const errors = [];
      for (const [targetPath, snapshot] of [...snapshots.entries()].reverse()) {
        try {
          restorePath(targetPath, snapshot, fsImpl, retryOptions);
        } catch (error) {
          errors.push(error);
        }
      }
      active = false;
      snapshots.clear();
      return errors;
    },
  };
}

function preflightCodexAgents(outDir, destDir, approvedRoot, fsImpl = fs) {
  const agentsDir = path.join(outDir, ".codex", "agents");
  if (!fsImpl.existsSync(agentsDir)) {
    return;
  }
  for (const entry of fsImpl.readdirSync(agentsDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".toml")) {
      assertManagedPathSafe(approvedRoot, path.join(destDir, entry.name), "Codex agent file destination", fsImpl);
    }
  }
}

function gatherCodexOwnedFiles(outDir, fsImpl = fs) {
  // AGENTS.md is shared with the user: ospec owns only its router block (E0.4).
  const owned = ["hooks.json"];

  // Agents
  const agentsDir = path.join(outDir, ".codex", "agents");
  if (fsImpl.existsSync(agentsDir)) {
    for (const entry of fsImpl.readdirSync(agentsDir)) {
      if (entry.endsWith(".toml") && entry !== "sdd-orchestrator.toml") {
        owned.push(`agents/${entry}`);
      }
    }
  }

  // Runtime
  function walkRel(dir, baseRel) {
    if (!fsImpl.existsSync(dir)) return;
    for (const entry of fsImpl.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relPath = `${baseRel}/${entry.name}`;
      if (entry.isDirectory()) {
        walkRel(fullPath, relPath);
      } else if (entry.isFile()) {
        owned.push(relPath);
      }
    }
  }

  walkRel(path.join(outDir, "scripts"), "ospec-workflow/scripts");
  walkRel(path.join(outDir, "schemas"), "ospec-workflow/schemas");
  walkRel(path.join(outDir, "bin"), "ospec-workflow/bin");
  if (fsImpl.existsSync(path.join(outDir, "models.yaml"))) owned.push("ospec-workflow/models.yaml");

  return owned;
}

function gatherCodexSkillsFiles(outDir, fsImpl = fs) {
  const skillsDir = path.join(outDir, "skills");
  const owned = [];
  if (!fsImpl.existsSync(skillsDir)) return owned;

  function walk(currentDir, baseRel = "") {
    for (const entry of fsImpl.readdirSync(currentDir, { withFileTypes: true })) {
      const relPath = baseRel ? `${baseRel}/${entry.name}` : entry.name;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, relPath);
      } else if (entry.isFile()) {
        owned.push(relPath);
      }
    }
  }

  walk(skillsDir, "");
  return owned;
}

// A repository install has no global skills: they go to the repository's
// .agents/skills, where Codex looks for repo-scoped skills, with the `_shared`
// handlers they read on demand beside them (E0.4 b). E1.14: besides the SDD
// orchestrator (with --with-sdd), it carries the IDD protocol and the
// reviewers it dispatches, and its own runtime under .codex/ospec-workflow, so
// the repository follows IDD without a global install. Both are named relative
// to the repository root, whose files are shared.
const REPO_SKILLS_DIR = ".agents/skills";
const REPO_SKILLS = Object.freeze(["sdd-orchestrator", "idd", "review-trust", "review-correction"]);
const REPO_RUNTIME_DIR = ".codex/ospec-workflow";

// E1.49: Codex loads <repo>/.codex/hooks.json for a trusted project and runs
// it from the session's directory, which may be a subdirectory. The file is
// shared, so a hook finds the runtime from the git root, and it does so in
// Node, the same way in every shell Codex may use (sh, cmd, PowerShell).
const REPO_HOOK_LAUNCH =
  `node -e "process.argv.splice(1,0,'');let root='.';try{root=require('child_process').execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{}` +
  `require(require('path').resolve(root,'${REPO_RUNTIME_DIR}/scripts/hooks/ospec-codex-hook.js'))"`;

function renderRepoHookCommand(value) {
  const command = value.replace(/node "__OSPEC_RUNTIME__[\\/]scripts[\\/]hooks[\\/]ospec-codex-hook\.js"/, REPO_HOOK_LAUNCH);
  if (command.includes("__OSPEC_RUNTIME__")) {
    throw new Error(`unexpected Codex hook command for a repository install: ${value}`);
  }
  return command;
}

function renderRepoMarkers(content) {
  const runtimeDir = runtimeDirValue(REPO_RUNTIME_DIR, { relative: true });
  return content
    .split(SHARED_DIR_MARKER).join(sharedDirValue(REPO_SKILLS_DIR, { relative: true }))
    .split(`${RUNTIME_DIR_MARKER}/bin/ospec`).join(ospecCliValue(runtimeDir))
    .split(RUNTIME_DIR_MARKER).join(runtimeDir);
}

// Copies a generated tree, rendering the install markers in its text files.
function copyRenderedTree(sourceDir, destDir, writeFs, fsImpl) {
  writeFs.mkdirSync(destDir, { recursive: true });
  for (const entry of fsImpl.readdirSync(sourceDir, { withFileTypes: true })) {
    const source = path.join(sourceDir, entry.name);
    const destination = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyRenderedTree(source, destination, writeFs, fsImpl);
    } else if (/\.(md|toml)$/.test(entry.name)) {
      writeFs.writeFileSync(destination, renderRepoMarkers(fsImpl.readFileSync(source, "utf8")));
    } else {
      writeFs.copyFileSync(source, destination);
    }
  }
}

function repoSkillSources(outDir, fsImpl) {
  return REPO_SKILLS.map((name) => ({ name, source: path.join(outDir, "skills", name) })).filter(({ source }) => fsImpl.existsSync(source));
}

// Every repository destination is checked before anything is written.
function preflightRepoInstall(outDir, repoRoot, fsImpl = fs) {
  const skillsRoot = path.join(repoRoot, ...REPO_SKILLS_DIR.split("/"));
  for (const { name, source } of repoSkillSources(outDir, fsImpl)) {
    preflightManagedTree(source, path.join(skillsRoot, name), repoRoot, fsImpl);
  }
  const sharedSource = path.join(outDir, "skills", "_shared");
  if (fsImpl.existsSync(sharedSource)) preflightManagedTree(sharedSource, path.join(skillsRoot, "_shared"), repoRoot, fsImpl);
  const runtimeDir = path.join(repoRoot, ...REPO_RUNTIME_DIR.split("/"));
  assertManagedPathSafe(repoRoot, runtimeDir, "Codex repository runtime directory", fsImpl);
  assertManagedPathSafe(repoRoot, path.join(repoRoot, ".codex", "hooks.json"), "Codex repository hooks", fsImpl);
  for (const tree of ["scripts", "schemas", "bin"]) {
    const source = path.join(outDir, tree);
    if (fsImpl.existsSync(source)) preflightManagedTree(source, path.join(runtimeDir, tree), repoRoot, fsImpl);
  }
  assertManagedPathSafe(repoRoot, path.join(runtimeDir, "models.yaml"), "Codex repository models destination", fsImpl);
}

function installRepoSkills(outDir, repoRoot, writeFs, fsImpl = fs) {
  const skillsRoot = path.join(repoRoot, ...REPO_SKILLS_DIR.split("/"));
  for (const { name, source } of repoSkillSources(outDir, fsImpl)) {
    const destination = path.join(skillsRoot, name);
    assertManagedPathSafe(repoRoot, destination, "Codex repository skill destination", fsImpl);
    pruneManagedTree(source, destination, writeFs);
    copyRenderedTree(source, destination, writeFs, fsImpl);
  }

  const sharedSource = path.join(outDir, "skills", "_shared");
  if (!fsImpl.existsSync(sharedSource)) return;
  for (const entry of fsImpl.readdirSync(sharedSource, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const sharedDestination = path.join(skillsRoot, "_shared", entry.name);
    assertManagedPathSafe(repoRoot, sharedDestination, "Codex shared skill destination", fsImpl);
    writeFs.mkdirSync(path.dirname(sharedDestination), { recursive: true });
    writeFs.copyFileSync(path.join(sharedSource, entry.name), sharedDestination);
  }
}

// The runtime directory is owned by ospec: files the build no longer has go.
function installRepoRuntime(outDir, repoRoot, writeFs) {
  const runtimeDir = path.join(repoRoot, ...REPO_RUNTIME_DIR.split("/"));
  const scriptsSource = path.join(outDir, "scripts");
  if (writeFs.existsSync(scriptsSource)) pruneManagedTree(scriptsSource, path.join(runtimeDir, "scripts"), writeFs);
  copyCodexRuntime(outDir, runtimeDir, { fs: writeFs });
}

function reportConfigRepair(repair, reporter) {
  if (repair.status === "would-repair") {
    reporter.set("config.toml", 'simulación: se quitaría la asignación exacta service_tier = "default"; no se ha escrito nada');
  } else if (repair.status === "repaired") {
    reporter.set("config.toml", `service_tier heredado reparado; copia de seguridad conservada en ${repair.backupPath}`);
  } else {
    reporter.set("config.toml", 'sin la asignación exacta service_tier = "default"; no se ha cambiado');
  }
}

function install(argv, deps = {}) {
  const args = parseArgs(argv);
  const cwd = deps.cwd || process.cwd();
  const fsImpl = deps.fs || fs;
  const reporter = reporterFor("codex", deps);
  const stdout = reporter.out;
  const stderr = reporter.err;
  const runConfigureImpl = deps.runConfigure || runConfigure;
  const findCodexBinImpl = deps.findCodexBin || findCodexBin;
  const homedir = deps.homedir || os.homedir;
  const assertSafeDestImpl = deps.assertSafeDest || assertSafeDest;
  let fileTransaction;
  let mcpMutationJournal;

  if (args.error) {
    stderr.write(`${usage()}${args.error}\n`);
    return 2;
  }

  const sourceDir = path.resolve(args.source || cwd);
  const isRepoInstall = Boolean(args.destRepo);
  if (isRepoInstall && args.repairConfig) {
    stderr.write("--repair-config solo vale para la instalación global: no se combina con un destino de repositorio\n");
    return 2;
  }
  try {
    let codexRoot;
    if (isRepoInstall) {
      const destRepo = path.resolve(args.destRepo);
      assertSafeDestImpl(destRepo, sourceDir);
      if (!fsImpl.existsSync(destRepo) || !fsImpl.statSync(destRepo).isDirectory()) {
        stderr.write(`el destino no es un directorio existente: ${destRepo}\n`);
        return 2;
      }
      codexRoot = path.join(destRepo, ".codex");
    } else {
      const activeHome = (deps.env || process.env).CODEX_HOME;
      if (activeHome && (typeof activeHome !== "string" || !path.isAbsolute(activeHome))) {
        throw new Error("CODEX_HOME must be an absolute path");
      }
      codexRoot = activeHome ? path.resolve(activeHome) : path.join(homedir(), ".codex");
    }

    if (args.dryRun && args.repairConfig) {
      reporter.plan([PHASE_REPAIR]);
      reporter.begin(PHASE_REPAIR);
      const repair = repairCodexConfig(path.join(codexRoot, "config.toml"), null, {
        ...deps,
        fs: fsImpl,
        dryRun: true,
      });
      reportConfigRepair(repair, reporter);
      reporter.set("Modo", DRY_RUN_ROW);
      return 0;
    }

    // Programmatic consumers of the native adapter keep their original API.
    const nativeOptions = args.native || args.withSdd || args.noRouter || args.withExtras;
    if (!isRepoInstall && (args.marketplace || (!nativeOptions && deps.marketplaceDefault))) {
      return require("./codex-marketplace-install.js").installMarketplace({
        args, deps, root: codexRoot, home: path.resolve(homedir()), source: sourceDir,
        api: module.exports, reporter, repairMod: disableClaudeMod,
      });
    }
    const registersMcp = !args.dryRun && !isRepoInstall;
    reporter.plan([PHASE_BUILD, ...(!isRepoInstall && args.repairConfig ? [PHASE_REPAIR] : []), ...(registersMcp ? [PHASE_MCP] : []), PHASE_FILES]);
    reporter.begin(PHASE_BUILD);

    // Callers embedding the installer (notably concurrent integration tests)
    // may supply an owned build destination. CLI installs retain dist/codex.
    const outDir = deps.outDir || path.join(sourceDir, "dist", "codex");
    // A global install owns its files through the manifest; a repo install has
    // none, and its .codex/agents holds only what ospec put there.
    const withSdd = resolveWithSdd(args, () => previousInstallHasSdd(isRepoInstall
      ? { agentDirs: [path.join(codexRoot, "agents")], fs: fsImpl }
      : { manifestRoots: [codexRoot], fs: fsImpl }));
    const result = runConfigureImpl({ sourceDir, target: "codex", outDir, validate: args.validate, withExtras: Boolean(args.withExtras), withSdd, userModels: deps.models?.userModels, ...(deps.models?.agentProfile ? { agentProfile: deps.models.agentProfile } : {}) });
    if (reportBuildFailure(reporter, result)) return result.exitCode;
    if (deps.models) reportModels(reporter, deps.models, "codex");
    reporter.set("Destino", isRepoInstall ? path.dirname(codexRoot) : codexRoot);
    reporter.set("Paquetes", packagesRow(args, withSdd));

    const agentsDest = path.join(codexRoot, "agents");
    let agentDestFile = isRepoInstall
      ? path.join(path.dirname(codexRoot), "AGENTS.md")
      : path.join(codexRoot, "AGENTS.md");
    let agentApprovedRoot = isRepoInstall ? path.dirname(codexRoot) : codexRoot;
    // Managed homes may share the user's regular global instructions file.
    // Resolve only that exact destination; never write through an arbitrary link.
    if (!isRepoInstall && lstatIfExists(agentDestFile, fsImpl)?.isSymbolicLink()) {
      const home = path.resolve(homedir());
      const target = fsImpl.realpathSync(agentDestFile);
      const agentsRoot = path.join(home, ".agents");
      const sharedRoot = realpathIfExists(agentsRoot, fsImpl) === path.dirname(target)
        ? agentsRoot
        : path.join(home, ".codex");
      const sharedAgents = path.join(sharedRoot, "AGENTS.md");
      assertManagedPathSafe(sharedRoot, sharedAgents, "Codex shared agent file destination", fsImpl);
      if (!lstatIfExists(sharedAgents, fsImpl)?.isFile() ||
          path.relative(fsImpl.realpathSync(sharedAgents), target) !== "") {
        throw new Error("Codex AGENTS.md link must target the regular global user file");
      }
      agentDestFile = fsImpl.realpathSync(sharedAgents);
      agentApprovedRoot = fsImpl.realpathSync(sharedRoot);
    }

    let codexBin;
    if (!isRepoInstall && args.repairConfig) {
      reporter.begin(PHASE_REPAIR);
      codexBin = findCodexBinImpl();
      const repair = repairCodexConfig(path.join(codexRoot, "config.toml"), codexBin, {
        ...deps,
        fs: fsImpl,
      });
      reportConfigRepair(repair, reporter);
    }

    if (!isRepoInstall) {
      const config = path.join(codexRoot, "config.toml");
      if (lstatIfExists(config, fsImpl)?.isFile()) {
        if (!args.dryRun) codexBin = codexBin || findCodexBinImpl();
        const mod = repairCodexConfig(config, codexBin, { ...deps, dryRun: args.dryRun }, disableClaudeMod);
        if (mod.status === "repaired") reporter.set("ospec-workflow-mod", `desactivado en Codex (solo Claude Code), copia en ${mod.backupPath}`);
        if (mod.status === "would-repair") reporter.set("ospec-workflow-mod", "se desactivaría en Codex");
      }
    }

    if (registersMcp) {
      reporter.begin(PHASE_MCP);
      codexBin = codexBin || findCodexBinImpl();
      const mcpDefinitions = readCodexMcpDefinitions(sourceDir, fsImpl);
      if (!codexBin) {
        if (deps.marketplaceDefault) {
          const config = path.join(codexRoot, "config.toml");
          const cache = path.join(codexRoot, "plugins/cache/ospec-tools/ospec-workflow");
          // A cached copy alone cannot tell us whether Codex still loads it.
          if (lstatIfExists(cache, fsImpl) || (lstatIfExists(config, fsImpl)?.isFile() &&
              enabledPluginLine(fsImpl.readFileSync(config, "utf8"), "ospec-workflow@ospec-tools") >= 0)) {
            throw new Error("No se puede confirmar que el plugin ospec-workflow esté inactivo. Añade la CLI de Codex al PATH antes de instalar los componentes nativos.");
          }
        }
        stdout.write(
          "aviso: no se encontró la CLI codex en el PATH; registra los MCP a mano:\n" +
            mcpDefinitions.map((server) =>
              `  codex mcp add ${server.name} -- ${server.command} ${server.args.join(" ")}\n`,
            ).join(""),
        );
      } else {
        if (deps.marketplaceDefault) {
          const { pluginRunner, installed } = require("./codex-marketplace-install.js");
          const entry = installed(pluginRunner(codexBin, codexRoot, deps, module.exports));
          if (entry?.enabled) throw new Error("Desactiva el plugin ospec-workflow antes de instalar los componentes nativos.");
        }
        mcpMutationJournal = createMcpMutationJournal(codexBin, deps, stderr);
        const mcpExitCode = ensureCodexMcps(codexBin, mcpDefinitions, { ...deps, stdout, stderr, mcpMutationJournal });
        if (mcpExitCode !== 0) {
          return mcpExitCode;
        }
      }
      warnIfUvxMissing(mcpDefinitions.map((server) => server.command), { stderr, spawnSync: deps.spawnSync });
    }

    reporter.begin(PHASE_FILES);
    // Perform security checks immediately before writing to avoid TOCTOU window
    assertManagedPathSafe(codexRoot, agentsDest, "Codex agents destination", fsImpl);
    assertManagedPathSafe(agentApprovedRoot, agentDestFile, "Codex agent file destination", fsImpl);

    const userHome = isRepoInstall ? undefined : path.resolve(homedir());
    const globalSkillsRoot = isRepoInstall ? undefined : path.join(userHome, ".agents", "skills");
    preflightCodexAgents(outDir, agentsDest, codexRoot, fsImpl);
    if (isRepoInstall) preflightRepoInstall(outDir, path.dirname(codexRoot), fsImpl);

    if (!isRepoInstall) {
      const runtimeDir = path.join(codexRoot, "ospec-workflow");
      const runtimeSource = path.join(outDir, "scripts");
      const schemasSource = path.join(outDir, "schemas");
      const legacyRuntimeSkills = path.join(runtimeDir, "skills");
      const orchestratorAgent = path.join(agentsDest, "sdd-orchestrator.toml");

      assertManagedPathSafe(codexRoot, agentsDest, "Codex agents destination", fsImpl);
      assertManagedPathSafe(codexRoot, path.join(codexRoot, "hooks.json"), "Codex hooks destination", fsImpl);
      assertManagedPathSafe(codexRoot, runtimeDir, "Codex runtime directory", fsImpl);
      assertManagedPathSafe(codexRoot, legacyRuntimeSkills, "Codex legacy skills destination", fsImpl);
      assertManagedPathSafe(codexRoot, orchestratorAgent, "Codex orchestrator agent destination", fsImpl);
      if (fsImpl.existsSync(runtimeSource)) {
        preflightManagedTree(runtimeSource, path.join(runtimeDir, "scripts"), codexRoot, fsImpl);
      }
      if (fsImpl.existsSync(schemasSource)) {
        preflightManagedTree(schemasSource, path.join(runtimeDir, "schemas"), codexRoot, fsImpl);
      }
      if (fsImpl.existsSync(path.join(outDir, "bin"))) {
        preflightManagedTree(path.join(outDir, "bin"), path.join(runtimeDir, "bin"), codexRoot, fsImpl);
      }
      assertManagedPathSafe(codexRoot, path.join(runtimeDir, "models.yaml"), "Codex models destination", fsImpl);
      preflightManagedTree(path.join(outDir, "skills"), globalSkillsRoot, userHome, fsImpl);
    }

    const writeFs = args.dryRun ? fsImpl : (fileTransaction = createFilesystemTransaction(fsImpl)).fs;
    copyCodexAgents(outDir, agentsDest, { fs: writeFs, dryRun: args.dryRun, skillsRoot: globalSkillsRoot });

    if (!args.dryRun) {
      // E0.4: AGENTS.md gets only the router, as a marked block. The file a
      // pre-E0.4 install owned whole (the orchestrator copy) is replaced, never pruned.
      const previousManifest = isRepoInstall ? null : readOwnershipManifest(codexRoot, fsImpl);
      const ownedAgentsMd = agentApprovedRoot === codexRoot &&
        (previousManifest?.files || []).map(toPosix).includes("AGENTS.md");
      if (args.noRouter) {
        removeRouterBlock(agentDestFile, { fs: writeFs });
      } else {
        const router = fsImpl.readFileSync(path.join(outDir, "AGENTS.md"), "utf8");
        writeRouterBlock(agentDestFile, router, { fs: writeFs, replaceWhole: ownedAgentsMd });
      }
      if (isRepoInstall) {
        const repoRoot = path.dirname(codexRoot);
        installRepoSkills(outDir, repoRoot, writeFs, fsImpl);
        installRepoRuntime(outDir, repoRoot, writeFs);
        installCodexHooks(outDir, codexRoot, null, { fs: writeFs, renderCommand: renderRepoHookCommand });
        ensureOspecGitignore(repoRoot, writeFs);
      }
      if (!isRepoInstall) {
        const runtimeDir = path.join(codexRoot, "ospec-workflow");
        const hooksDest = path.join(codexRoot, "hooks.json");
        const currentOwnedFiles = gatherCodexOwnedFiles(outDir, fsImpl);
        const prunable = previousManifest && {
          ...previousManifest,
          files: (previousManifest.files || []).filter((file) => toPosix(file) !== "AGENTS.md"),
        };

        pruneStaleFiles(codexRoot, prunable, currentOwnedFiles, writeFs);

        copyCodexRuntime(outDir, runtimeDir, { fs: writeFs });
        const legacyRuntimeSkills = path.join(runtimeDir, "skills");
        if (writeFs.existsSync(legacyRuntimeSkills)) {
          writeFs.rmSync(legacyRuntimeSkills, { recursive: true, force: true });
        }

        const previousSkillsManifest = readOwnershipManifest(globalSkillsRoot, fsImpl);
        const currentSkillsFiles = gatherCodexSkillsFiles(outDir, fsImpl);
        pruneStaleFiles(globalSkillsRoot, previousSkillsManifest, currentSkillsFiles, writeFs);

        // E0.4 (b): the orchestrator skill names the installed _shared directory.
        const shared = renderSharedDir(outDir, sharedDirValue(globalSkillsRoot), fsImpl);
        // E1.6 (a): the IDD protocol names the installed ospec CLI.
        const runtime = renderRuntimeDir(outDir, runtimeDirValue(runtimeDir), fsImpl);
        try {
          syncCodexSkills(outDir, globalSkillsRoot, { fs: writeFs, approvedRoot: userHome });
        } finally {
          // Last rendered, first restored: one file can carry both markers.
          runtime.restore();
          shared.restore();
        }
        writeFs.rmSync(path.join(agentsDest, "sdd-orchestrator.toml"), { force: true });
        installCodexHooks(outDir, codexRoot, runtimeDir, { fs: writeFs });

        writeOwnershipManifest(
          codexRoot,
          {
            version: require("../../package.json").version,
            target: "codex",
            installedAt: previousManifest?.installedAt || new Date().toISOString(),
            files: currentOwnedFiles.map(toPosix),
          },
          writeFs,
        );

        writeOwnershipManifest(
          globalSkillsRoot,
          {
            version: require("../../package.json").version,
            target: "codex-skills",
            installedAt: previousSkillsManifest?.installedAt || new Date().toISOString(),
            files: currentSkillsFiles.map(toPosix),
          },
          writeFs,
        );
      }
      fileTransaction.commit();
      mcpMutationJournal?.commit();
    }

    if (args.dryRun) {
      reporter.set("Modo", DRY_RUN_ROW);
      return 0;
    }

    reporter.set("Instalado", isRepoInstall ? "AGENTS.md, agentes, protocolo IDD y runtime de Codex" : "AGENTS.md, agentes, skills y hooks nativos de Codex");
    restartHint(reporter);
    return 0;
  } catch (error) {
    const rollbackErrors = fileTransaction?.rollback() || [];
    mcpMutationJournal?.rollback();
    stderr.write(`${error.message}\n`);
    if (rollbackErrors.length > 0) {
      stderr.write(`filesystem rollback was incomplete (${rollbackErrors.length} managed path(s)); user config and auth were not targeted\n`);
    }
    return 1;
  }
}

// Optional Engram session memory runs after a successful global install
// (engram-per-target, adr-20261003-001); `--no-engram` turns it off.
const main = withEngramStep("codex", install, {
  eligible(argv) {
    const args = parseArgs(argv);
    return !args.error && !args.dryRun && !args.destRepo;
  },
  hostBin(deps) {
    const bin = (deps.findCodexBin || findCodexBin)();
    return bin ? resolveCodexInvocation(bin, [], deps) : null;
  },
});

module.exports = {
  usage,
  parseArgs,
  resolveBinFromPath,
  findCodexBin,
  resolveCodexInvocation,
  copyCodexAgents,
  copyCodexRuntime,
  syncCodexSkills,
  installCodexHooks,
  readCodexMcpDefinitions,
  ensureCodexMcps,
  assertManagedPathSafe,
  gatherCodexOwnedFiles,
  transformLegacyServiceTier,
  repairCodexConfig,
  createFilesystemTransaction,
  main,
};

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2), { engramStep: runEngramStep, marketplaceDefault: true });
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
