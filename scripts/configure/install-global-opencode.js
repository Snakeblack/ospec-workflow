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
const { copyBinaryToTree, hostBinarySuffix } = require("./install-target.js");
const { writeRouterBlock } = require("./instruction-block.js");
const { warnIfUvxMissing } = require("./mcp-prereqs.js");
const { RUNTIME_DIR_MARKER, renderRuntimeDir, renderSharedDir, runtimeDirValue, sharedDirValue } = require("./shared-dir.js");
const {
  MANIFEST_FILENAME,
  lstatIfExists,
  filesMatch,
  toPosix,
  assertPathSafe,
  createRollbackJournal,
  readOwnershipManifest,
  writeOwnershipManifest,
  pruneStaleFiles,
  mergeJsonFile,
  mergeJsoncFile,
  syncTargetFile,
  syncTargetTree,
} = require("./install-engine.js");
const {
  BROKEN_GLOBAL_INSTRUCTIONS_GLOB,
  mergeOpencodeConfigDoc,
  opencodeConfigDir,
  opencodeConfigFile,
} = require("../lib/opencode-config.js");
const { parseSddFlag, previousInstallHasSdd, resolveWithSdd } = require("./sdd-package.js");
const { DRY_RUN_ROW, PHASE_BUILD, PHASE_FILES, filesRow, packagesRow, reportAborted, reportBuildFailure, reportModels, reporterFor, restartHint } = require("./install-output.js");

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
    const previousManifest = readOwnershipManifest(globalDir, fsImpl);
    const native = "release/dist/ospec-hooks" + hostBinarySuffix().ext;
    const installed = path.join(globalDir, native);
    assertPathSafe(globalDir, installed, fsImpl);
    if (fsImpl.existsSync(installed) && !(Array.isArray(previousManifest?.files) && previousManifest.files.includes(native))) {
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
          syncTargetTree(remap.src, remap.dest, fsImpl, syncResult, new Set(), globalDir, journal, remap.destRel);
        }
      }
      // E1.94: the CLI reads each agent's floor from models.yaml beside scripts/.
      const modelsSrc = path.join(outDir, "models.yaml");
      if (fsImpl.existsSync(modelsSrc)) {
        const models = path.join(globalDir, "models.yaml");
        assertPathSafe(globalDir, models, fsImpl);
        const current = lstatIfExists(models, fsImpl);
        if (current && (!current.isFile() || current.nlink !== 1)) throw new Error("Ruta no segura: " + models);
        const owned = Array.isArray(previousManifest?.files) && previousManifest.files.includes("models.yaml");
        if (current && !owned && !filesMatch(modelsSrc, models, fsImpl)) {
          // Keep the user's bytes outside the managed inventory, even on rollback.
          const backup = models + ".before-ospec";
          assertPathSafe(globalDir, backup, fsImpl);
          const saved = lstatIfExists(backup, fsImpl);
          if (!saved) fsImpl.writeFileSync(backup, fsImpl.readFileSync(models), { flag: "wx", mode: 0o600 });
          else if (!saved.isFile() || !filesMatch(models, backup, fsImpl)) throw new Error("Copia previa distinta: " + backup);
          stderr.write("Se conserva la configuración anterior en " + backup + "\n");
        }
        syncTargetFile(modelsSrc, models, fsImpl, syncResult, globalDir, journal, "models.yaml");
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

    if (globalRulesBody) {
      const agentsPath = path.join(globalDir, "AGENTS.md");
      journal.captureDirectory(globalDir);
      journal.capture(agentsPath);
      writeRouterBlock(agentsPath, globalRulesBody, { fs: fsImpl });
    }

    // Merge opencode.json / opencode.jsonc configurations fail-closed in V2 format.
    const targetConfig = opencodeConfigFile(globalDir, fsImpl);
    const generatedConfigPath = path.join(outDir, "opencode.json");
    let generatedConfig = {};
    if (fsImpl.existsSync(generatedConfigPath)) {
      generatedConfig = JSON.parse(fsImpl.readFileSync(generatedConfigPath, "utf8"));
    }

    const mergeTarget = targetConfig.isJsonc ? mergeJsoncFile : mergeJsonFile;
    mergeTarget(
      targetConfig.file,
      (existingDoc) => mergeOpencodeConfigDoc(existingDoc, generatedConfig, { mode: "global" }),
      { fs: fsImpl, journal },
    );

    // If both opencode.jsonc and opencode.json exist, also strip a stale relative
    // instructions/*.md entry from opencode.json so OpenCode never loads it.
    if (targetConfig.isJsonc) {
      const siblingJson = path.join(globalDir, "opencode.json");
      if (fsImpl.existsSync(siblingJson)) {
        const rawSibling = fsImpl.readFileSync(siblingJson, "utf8");
        if (rawSibling.includes(BROKEN_GLOBAL_INSTRUCTIONS_GLOB)) {
          mergeJsonFile(
            siblingJson,
            (existingDoc) => {
              const next = { ...existingDoc };
              if (Array.isArray(next.instructions)) {
                const cleaned = next.instructions.filter((entry) => entry !== BROKEN_GLOBAL_INSTRUCTIONS_GLOB);
                if (cleaned.length > 0) next.instructions = cleaned;
                else delete next.instructions;
              }
              return next;
            },
            { fs: fsImpl, journal },
          );
        }
      }
    }

    let version = "0.0.0";
    try {
      version = JSON.parse(fsImpl.readFileSync(path.join(sourceDir, "package.json"), "utf8")).version;
    } catch {
      // Stub fixtures may lack package.json
    }

    // Never prune user-shared config or AGENTS.md even if a prior manifest listed them.
    const protectedShared = new Set(["opencode.json", "opencode.jsonc", "AGENTS.md"]);
    const prunableManifest = previousManifest
      ? {
          ...previousManifest,
          files: Array.isArray(previousManifest.files)
            ? previousManifest.files.filter((file) => !protectedShared.has(toPosix(file)))
            : [],
        }
      : null;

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

    writeOwnershipManifest(
      globalDir,
      { version, target: "opencode", installedAt, files: allOwned },
      fsImpl,
      journal,
    );

    warnIfUvxMissing(generatedConfig.mcp, { stderr, spawnSync: deps.spawnSync, env });
    reporter.set("Ficheros", filesRow({ updated: syncResult.updated.length, unchanged: syncResult.unchanged.length, pruned: pruneResult.deleted.length }));
    if (copied || previousManifest?.files?.includes(native)) {
      const proof = require("../lib/opencode-config.js").nativeReceipt(globalDir, fsImpl, homedir());
      const prior = fsImpl.lstatSync(proof, { throwIfNoEntry: false });
      if (prior && (!prior.isFile() || prior.nlink !== 1 || prior.size > 1024 * 1024 ||
          Object.keys(JSON.parse(fsImpl.readFileSync(proof, "utf8"))).some(key => key !== native))) {
        throw new Error("Registro ajeno: " + proof);
      }
      const hashes = {};
      if (copied) hashes[native] = require("node:crypto").createHash("sha256").update(fsImpl.readFileSync(path.join(outDir, native))).digest("hex");
      fsImpl.mkdirSync(path.dirname(proof), { recursive: true, mode: 0o700 });
      const tmp = proof + "." + require("node:crypto").randomUUID();
      fsImpl.writeFileSync(tmp, JSON.stringify(hashes), { flag: "wx", mode: 0o600 });
      try { fsImpl.renameSync(tmp, proof); }
      catch (error) { fsImpl.unlinkSync(tmp); throw error; }
    }
    restartHint(reporter);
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
