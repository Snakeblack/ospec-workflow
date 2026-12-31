"use strict";

// Idempotent installer to register ospec-workflow globally in OpenCode's
// configuration directory (OPENCODE_CONFIG_DIR > $XDG_CONFIG_HOME/opencode >
// ~/.config/opencode). Builds the opencode target, copies agents, commands,
// plugins, skills, and runtime to the global directory, writes global rules
// into a marked block of AGENTS.md, merges opencode.json(c) in V2 format
// fail-closed, tracks the ownership manifest, and prunes stale files.
//
// Usage:
//   node scripts/configure/install-global-opencode.js [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--source <sourceRepo>] [--dest <targetDir>] [--verbose]

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const { runConfigure } = require("./cli.js");
const { runEngramStep, withEngramStep } = require("./engram-setup.js");
const { copyBinaryToTree, hostBinarySuffix, writeOpencodeConfig, repoFileExists } = require("./install-target.js");
const { hash, seal, edit, installation } = require("../lib/opencode-router.js");
const { warnIfUvxMissing } = require("./mcp-prereqs.js");
const { RUNTIME_DIR_MARKER, renderRuntimeDir, renderSharedDir, runtimeDirValue, sharedDirValue } = require("./shared-dir.js");
const {
  MANIFEST_FILENAME,
  readSettingsFile, publishSettings,
  lstatIfExists,
  filesMatch,
  assertPathSafe,
  createRollbackJournal,
  readOwnershipManifest,
  writeOwnershipManifest,
  pruneStaleFiles,
  syncTargetFile,
} = require("./install-engine.js");
const {
  opencodeConfigDir,
  opencodeConfigFile,
} = require("../lib/opencode-config.js");
const { parseSddFlag, previousInstallHasSdd, resolveWithSdd } = require("./sdd-package.js");
const { DRY_RUN_ROW, PHASE_BUILD, PHASE_FILES, filesRow, packagesRow, reportAborted, reportBuildFailure, reportModels, reporterFor } = require("./install-output.js");

function usage() {
  return "uso: install-global-opencode [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--source <sourceRepo>] [--dest <targetDir>] [--model <tier>=<modelo>] [--verbose]\n";
}

function parseArgs(argv) {
  const args = { dryRun: false, validate: true, source: undefined, dest: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--no-validate") args.validate = false;
    else if (arg === "--with-extras") args.withExtras = true;
    else if (parseSddFlag(arg, args)) {
      if (args.error) return args;
    } else if (arg === "--source") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args.error = "missing value for --source";
        return args;
      }
      args.source = next;
      i += 1;
    } else if (arg === "--dest") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args.error = "missing value for --dest";
        return args;
      }
      args.dest = next;
      i += 1;
    } else {
      args.error = `unknown argument: ${arg}`;
      return args;
    }
  }
  return args;
}

function install(argv = process.argv.slice(2), deps = {}) {
  const args = parseArgs(argv);
  const cwd = deps.cwd || process.cwd();
  const fsImpl = deps.fs || fs;
  const env = deps.env || process.env;
  const reporter = reporterFor("opencode", deps);
  const stderr = reporter.err;
  const homedir = deps.homedir || os.homedir;
  const runConfigureImpl = deps.runConfigure || runConfigure;
  const copyBinary = deps.copyBinaryToTree || copyBinaryToTree;

  if (args.error) {
    stderr.write(`${usage()}${args.error}\n`);
    return 2;
  }

  const sourceDir = path.resolve(args.source || cwd);
  const globalDir = path.resolve(args.dest || opencodeConfigDir({ homedir, env, cwd }));
  const outDir = path.join(sourceDir, "dist", "opencode");

  let permissionRoot;
  try {
    permissionRoot = runtimeDirValue(assertPathSafe(globalDir, globalDir, fsImpl));
    // Permission resources are patterns. A wildcard or a literal POSIX
    // backslash (normalized as a separator) would authorize another path.
    if ([permissionRoot, runtimeDirValue(globalDir)].some((dir) => /[?*\\\r\n]/.test(dir) || dir.includes(RUNTIME_DIR_MARKER))) {
      throw new Error("Unsafe OpenCode permission path: wildcard, literal backslash, line break or runtime marker");
    }
  } catch (error) {
    stderr.write(`${error.message}\n`);
    return 1;
  }

  reporter.plan(args.dryRun ? [PHASE_BUILD] : [PHASE_BUILD, PHASE_FILES]);
  reporter.begin(PHASE_BUILD);
  const withSdd = resolveWithSdd(args, () => previousInstallHasSdd({ manifestRoots: [globalDir], fs: fsImpl }));
  const result = runConfigureImpl({
    sourceDir,
    target: "opencode",
    outDir,
    validate: args.validate,
    withExtras: Boolean(args.withExtras),
    withSdd,
    userModels: deps.models?.userModels,
    ...(deps.models?.agentProfile ? { agentProfile: deps.models.agentProfile } : {}),
  });
  if (reportBuildFailure(reporter, result)) return result.exitCode || 1;
  if (deps.models) reportModels(reporter, deps.models, "opencode");
  reporter.set("Paquetes", packagesRow(args, withSdd));

  reporter.set("Destino", globalDir);

  if (args.dryRun) {
    reporter.set("Modo", DRY_RUN_ROW);
    return 0;
  }
  reporter.begin(PHASE_FILES);

  let journal = null;
  try {
    if (fsImpl.existsSync(path.join(outDir, ".opencode/plugins/ospec.js"))) {
      require("../lib/opencode-config.js").hookFiles(outDir, fsImpl, result.summary && new Set(result.summary));
    }
    journal = createRollbackJournal(globalDir, fsImpl);
    repoFileExists(globalDir, MANIFEST_FILENAME, fsImpl);
    const previousManifest = readOwnershipManifest(globalDir, fsImpl);
    const receipt = fsImpl.existsSync(globalDir) &&
      readSettingsFile(require("../lib/opencode-config.js").nativeReceipt(globalDir, fsImpl, homedir()), fsImpl);
    const recorded = receipt && JSON.parse(receipt.bytes);
    const sealed = recorded?.installation;
    const trusted = previousManifest?.hashes || sealed ? installation(globalDir, homedir()).manifest : null;
    if (previousManifest && previousManifest.target !== "opencode") throw new Error("Manifiesto ajeno");
    const priorFiles = new Set(trusted ? Object.keys(trusted.hashes) : previousManifest?.files);
    if (!trusted && previousManifest?.mcp) {
      stderr.write("MCP anteriores sin verificar: revisa mcp.servers en opencode.json(c) y elimina manualmente los que ya no uses.\n");
    }
    const hashes = {};
    let recovery;
    function saveLegacy(name, before) {
      if (!recovery) {
        const proof = require("../lib/opencode-config.js").nativeReceipt(globalDir, fsImpl, homedir());
        fsImpl.mkdirSync(path.dirname(proof), { recursive: true, mode: 0o700 });
        recovery = fsImpl.mkdtempSync(proof + ".legacy-");
        stderr.write("Copia de la instalación sin huellas: " + recovery + "\n");
      }
      const copy = path.join(recovery, name);
      fsImpl.mkdirSync(path.dirname(copy), { recursive: true, mode: 0o700 });
      fsImpl.writeFileSync(copy, before.bytes, { flag: "wx", mode: 0o600, flush: true });
    }
    function syncFile(file, name, before) {
      const dest = path.join(globalDir, name);
      hashes[name] = hash(fsImpl.readFileSync(file));
      if (before) {
        if (name !== "models.yaml") {
          if (!priorFiles.has(name)) throw new Error("Archivo ajeno: " + name);
          if (!trusted) saveLegacy(name, before);
        }
        syncTargetFile(file, dest, fsImpl, syncResult, globalDir, journal, name);
      } else {
        assertPathSafe(globalDir, dest, fsImpl);
        fsImpl.copyFileSync(file, dest, fs.constants.COPYFILE_EXCL);
        journal.published(dest, null, readSettingsFile(dest, fsImpl));
        syncResult.updated.push(dest);
        syncResult.ownedFiles.push(name);
      }
    }
    function syncDirectory(src, prefix) {
      const dir = path.join(globalDir, prefix);
      journal.captureDirectory(dir);
      fsImpl.mkdirSync(dir, { recursive: true });
      for (const entry of fsImpl.readdirSync(src, { withFileTypes: true })) {
        const name = prefix + "/" + entry.name, file = path.join(src, entry.name);
        if (entry.isDirectory()) syncDirectory(file, name);
        else if (entry.isFile()) {
          const exists = repoFileExists(globalDir, name, fsImpl);
          syncFile(file, name, exists && readSettingsFile(path.join(globalDir, name), fsImpl));
        }
      }
    }
    let modelsBackup = trusted?.modelsBackup;
    const native = "release/dist/ospec-hooks" + hostBinarySuffix().ext;
    const installed = path.join(globalDir, native);
    assertPathSafe(globalDir, installed, fsImpl);
    if (fsImpl.existsSync(installed) && (!priorFiles.has(native) ||
        (!trusted && hash(readSettingsFile(installed, fsImpl).bytes) !== recorded?.[native]))) {
      throw new Error("Ejecutable ajeno: " + installed);
    }

    const copied = copyBinary(outDir, "opencode", sourceDir, {
      fs: fsImpl,
      stdout: reporter.detail,
      stderr,
      required: false,
    });

    const syncResult = { updated: [], unchanged: [], ownedFiles: [] };

    // Remap .opencode/ subfolders into global root (global rules go to AGENTS.md,
    // not global instructions/, because relative globs in opencode.json resolve
    // against the project workspace in OpenCode).
    const skillsSrc = fsImpl.existsSync(path.join(outDir, ".opencode", "skills"))
      ? path.join(outDir, ".opencode", "skills")
      : path.join(outDir, "skills");
    const remappings = [
      { src: path.join(outDir, ".opencode", "agents"), dest: path.join(globalDir, "agents"), destRel: "agents" },
      { src: path.join(outDir, ".opencode", "commands"), dest: path.join(globalDir, "commands"), destRel: "commands" },
      { src: path.join(outDir, ".opencode", "plugins"), dest: path.join(globalDir, "plugins"), destRel: "plugins" },
      { src: skillsSrc, dest: path.join(globalDir, "skills"), destRel: "skills" },
      { src: path.join(outDir, "scripts"), dest: path.join(globalDir, "scripts"), destRel: "scripts" },
      // E1.45: the ospec shims the IDD protocol names, beside scripts/.
      { src: path.join(outDir, "bin"), dest: path.join(globalDir, "bin"), destRel: "bin" },
      // OSP-030: the runtime scripts require their data from ../../schemas.
      { src: path.join(outDir, "schemas"), dest: path.join(globalDir, "schemas"), destRel: "schemas" },
    ];

    if (copied && fsImpl.existsSync(path.join(outDir, "release"))) {
      remappings.push({ src: path.join(outDir, "release"), dest: path.join(globalDir, "release"), destRel: "release" });
    }

    // E0.4 (b): the orchestrator names the installed _shared directory.
    const shared = renderSharedDir(outDir, sharedDirValue(path.join(globalDir, "skills")), fsImpl);
    // E1.6 (a): the IDD protocol names the installed ospec CLI.
    const runtime = renderRuntimeDir(outDir, runtimeDirValue(globalDir), fsImpl, { permissionRoot });
    let globalRulesBody = "";
    try {
      for (const remap of remappings) {
        if (fsImpl.existsSync(remap.src)) {
          syncDirectory(remap.src, remap.destRel);
        }
      }
      // E1.94: the CLI reads each agent's floor from models.yaml beside scripts/.
      const modelsSrc = path.join(outDir, "models.yaml");
      if (fsImpl.existsSync(modelsSrc)) {
        const models = path.join(globalDir, "models.yaml");
        assertPathSafe(globalDir, models, fsImpl);
        const current = lstatIfExists(models, fsImpl);
        if (current && (!current.isFile() || current.nlink !== 1)) throw new Error("Ruta no segura: " + models);
        const owned = trusted && priorFiles.has("models.yaml");
        if (current && !owned) {
          // Keep the user's bytes outside the managed inventory, even on rollback.
          const backup = models + ".before-ospec";
          assertPathSafe(globalDir, backup, fsImpl);
          const saved = lstatIfExists(backup, fsImpl);
          if (!saved) fsImpl.writeFileSync(backup, fsImpl.readFileSync(models), { flag: "wx", mode: 0o600 });
          else if (!saved.isFile() || !filesMatch(models, backup, fsImpl)) throw new Error("Copia previa distinta: " + backup);
          stderr.write("Se conserva la configuración anterior en " + backup + "\n");
          modelsBackup = hash(fsImpl.readFileSync(models));
        }
        syncFile(modelsSrc, "models.yaml", current);
      }
      const instructionsSrc = path.join(outDir, ".opencode", "instructions");
      if (fsImpl.existsSync(instructionsSrc)) {
        const files = fsImpl.readdirSync(instructionsSrc)
          .filter((name) => name.endsWith(".md"))
          .sort();
        globalRulesBody = files
          .map((name) => fsImpl.readFileSync(path.join(instructionsSrc, name), "utf8").trim())
          .filter(Boolean)
          .join("\n\n");
      }
    } finally {
      // Last rendered, first restored: one file can carry both markers.
      runtime.restore();
      shared.restore();
    }

    const agentsPath = path.join(globalDir, "AGENTS.md");
    const agents = readSettingsFile(agentsPath, fsImpl);
    const declined = trusted?.declined === true;
    const hadAgents = trusted?.hadAgents ?? Boolean(agents);
    if (globalRulesBody) {
      const text = agents?.bytes.toString() ?? "";
      if (agents && !agents.bytes.equals(Buffer.from(text))) throw new Error("UTF-8 inválido en AGENTS.md");
      const next = edit(text, trusted?.body, declined ? null : globalRulesBody);
      if (next !== text) publishSettings(agentsPath, agents, next, { fs: fsImpl, journal });
    }

    // Merge opencode.json / opencode.jsonc configurations fail-closed in V2 format.
    const targetConfig = opencodeConfigFile(globalDir, fsImpl);
    const generatedConfigPath = path.join(outDir, "opencode.json");
    let generatedConfig = {};
    if (fsImpl.existsSync(generatedConfigPath)) {
      generatedConfig = JSON.parse(fsImpl.readFileSync(generatedConfigPath, "utf8"));
    }

    const configs = trusted?.configs ?? {};
    const options = { fs: fsImpl, journal, mode: "global", home: homedir(), stderr, previous: trusted?.mcp, configs };
    const mcp = writeOpencodeConfig(targetConfig, generatedConfig, options);
    const sibling = path.join(globalDir, "opencode.json");
    if (targetConfig.isJsonc && fsImpl.existsSync(sibling)) {
      writeOpencodeConfig({ file: sibling, filename: "opencode.json" }, null, options);
    }

    let version = "0.0.0";
    try {
      version = JSON.parse(fsImpl.readFileSync(path.join(sourceDir, "package.json"), "utf8")).version;
    } catch {
      // Stub fixtures may lack package.json
    }

    const legacyRule = "instructions/ospec-router.instructions.md";
    const candidates = trusted ? Object.keys(trusted.hashes) : [legacyRule, native];
    const prunableManifest = { files: candidates.filter(name => {
      if (!priorFiles.has(name) || Object.hasOwn(hashes, name) || !repoFileExists(globalDir, name, fsImpl)) return false;
      const before = readSettingsFile(path.join(globalDir, name), fsImpl);
      if (!trusted && name === native) return hash(before.bytes) === recorded?.[native];
      if (hash(before.bytes) === trusted?.hashes[name]) return true;
      // Retire obsolete entry points, keeping their bytes outside the installation.
      if (name !== native && name !== legacyRule) return false;
      const backup = require("./install-target.js").backupSettings(path.join(globalDir, path.basename(name)), before, fsImpl, homedir());
      stderr.write("Copia del archivo anterior: " + backup + "\n");
      return true;
    }) };

    const allOwned = Array.from(new Set([...syncResult.ownedFiles, targetConfig.filename, MANIFEST_FILENAME])).sort();
    const pruneResult = pruneStaleFiles(globalDir, prunableManifest, allOwned, fsImpl, journal);

    const isIdentical =
      previousManifest &&
      JSON.stringify(previousManifest.files?.slice().sort()) === JSON.stringify(allOwned.slice().sort()) &&
      syncResult.updated.length === 0 &&
      pruneResult.deleted.length === 0;

    const installedAt = isIdentical && previousManifest.installedAt
      ? previousManifest.installedAt
      : new Date().toISOString();

    for (const name of syncResult.ownedFiles) {
      if (!repoFileExists(globalDir, name, fsImpl)) throw new Error("Falta " + name);
      if (!hashes[name]) throw new Error("Sin huella: " + name);
    }
    const manifest = { version, target: "opencode", installedAt, files: allOwned, mcp, configs,
      modelsBackup, hashes, body: globalRulesBody, declined, hadAgents };
    writeOwnershipManifest(globalDir, manifest, fsImpl, journal);

    warnIfUvxMissing(generatedConfig.mcp, { stderr, spawnSync: deps.spawnSync, env });
    reporter.set("Ficheros", filesRow({ updated: syncResult.updated.length, unchanged: syncResult.unchanged.length, pruned: pruneResult.deleted.length }));
    {
      const proof = require("../lib/opencode-config.js").nativeReceipt(globalDir, fsImpl, homedir());
      const prior = fsImpl.lstatSync(proof, { throwIfNoEntry: false });
      if (prior && (!prior.isFile() || prior.nlink !== 1 || prior.size > 1024 * 1024 ||
          Object.keys(JSON.parse(fsImpl.readFileSync(proof, "utf8"))).some(key => key !== native && key !== "installation"))) {
        throw new Error("Registro ajeno: " + proof);
      }
      const hashes = { installation: seal(manifest) };
      if (copied) hashes[native] = require("node:crypto").createHash("sha256").update(fsImpl.readFileSync(path.join(outDir, native))).digest("hex");
      fsImpl.mkdirSync(path.dirname(proof), { recursive: true, mode: 0o700 });
      const tmp = proof + "." + require("node:crypto").randomUUID();
      fsImpl.writeFileSync(tmp, JSON.stringify(hashes), { flag: "wx", mode: 0o600 });
      try { fsImpl.renameSync(tmp, proof); }
      catch (error) { fsImpl.unlinkSync(tmp); throw error; }
    }
    reporter.next("OpenCode 2.x: ejecuta opencode reload o, para reiniciar el servicio, opencode service restart.");
    return 0;
  } catch (error) {
    let rollbackError = null;
    if (journal) {
      try {
        journal.rollback();
      } catch (failure) {
        rollbackError = failure;
      }
    }
    reportAborted(reporter, error, rollbackError);
    return 1;
  }
}

// Optional Engram session memory runs after a successful global install
// (engram-per-target, adr-20261003-001); `--no-engram` turns it off.
const main = withEngramStep("opencode", install, {
  eligible(argv) {
    const args = parseArgs(argv);
    return !args.error && !args.dryRun && !args.dest;
  },
});

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2), { engramStep: runEngramStep });
  } catch (error) {
    process.stderr.write(`fatal: ${error.stack || error.message || error}\n`);
    process.exitCode = 1;
  }
}

module.exports = {
  parseArgs,
  main,
};
