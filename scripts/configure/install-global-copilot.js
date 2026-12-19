"use strict";

// Idempotent installer to register the ospec-workflow globally under ~/.copilot/
// directory. Builds the github-copilot target, copies agents, prompts, instructions,
// hooks, and skills to the global directories, merges MCP config fail-closed,
// tracks ownership manifest, and prunes stale files.
//
// Usage:
//   node scripts/configure/install-global-copilot.js [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--source <sourceRepo>] [--dest <targetDir>] [--verbose]

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const { runConfigure } = require("./cli.js");
const { runEngramStep, withEngramStep } = require("./engram-setup.js");
const { copyBinaryToTree } = require("./install-target.js");
const { renderRuntimeDir, renderSharedDir, runtimeDirValue, sharedDirValue } = require("./shared-dir.js");
const {
  MANIFEST_FILENAME,
  toPosix,
  assertPathSafe,
  createRollbackJournal,
  readOwnershipManifest,
  writeOwnershipManifest,
  pruneStaleFiles,
  mergeJsonFile,
  syncTargetFile,
  syncTargetTree,
} = require("./install-engine.js");
const { parseSddFlag, previousInstallHasSdd, resolveWithSdd } = require("./sdd-package.js");
const { DRY_RUN_ROW, PHASE_BUILD, PHASE_FILES, filesRow, packagesRow, reportAborted, reportBuildFailure, reportModels, reporterFor, restartHint } = require("./install-output.js");
const { warnIfUvxMissing } = require("./mcp-prereqs.js");

function usage() {
  return "uso: install-global-copilot [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--source <sourceRepo>] [--dest <targetDir>] [--model <tier>=<modelo>] [--verbose]\n";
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

// E1.49: Copilot CLI runs a personal hook from the user's repository, so the
// installed hooks name the runtime by its absolute path instead of the
// repo-relative one the build writes, quoted for each shell (PowerShell also
// closes a string on the typographic single quotes). Rendered just before
// syncing and restored afterwards, like the markers of shared-dir.js. A
// command left relative would run the repository's own script: it fails.
const HOOK_SHELL_QUOTES = {
  bash: (value) => `'${value.split("'").join("'\\''")}'`,
  powershell: (value) => `'${value.replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&")}'`,
};

const RELATIVE_SCRIPT = /"(scripts\/[^"]+)"/g;

function renderGlobalHooks(outDir, globalDir, fsImpl) {
  const file = path.join(outDir, ".github", "hooks", "hooks.json");
  if (!fsImpl.existsSync(file)) return { restore() {} };
  const original = fsImpl.readFileSync(file, "utf8");
  const root = path.resolve(globalDir).split(path.sep).join("/");
  const doc = JSON.parse(original);
  for (const hooks of Object.values(doc.hooks || {})) {
    for (const hook of hooks) {
      for (const [shell, quote] of Object.entries(HOOK_SHELL_QUOTES)) {
        if (typeof hook[shell] === "string") {
          if (/scripts[\\/]/.test(hook[shell].replace(RELATIVE_SCRIPT, ""))) {
            throw new Error(`a Copilot hook command names a repository-relative script ospec cannot render: ${hook[shell]}`);
          }
          hook[shell] = hook[shell].replace(RELATIVE_SCRIPT, (_match, script) => quote(`${root}/${script}`));
        }
      }
    }
  }
  fsImpl.writeFileSync(file, JSON.stringify(doc, null, 2));
  return {
    restore() {
      fsImpl.writeFileSync(file, original);
    },
  };
}

function install(argv = process.argv.slice(2), deps = {}) {
  const args = parseArgs(argv);
  const cwd = deps.cwd || process.cwd();
  const fsImpl = deps.fs || fs;
  const reporter = reporterFor("github-copilot", deps);
  const stderr = reporter.err;
  const homedir = deps.homedir || os.homedir;
  const runConfigureImpl = deps.runConfigure || runConfigure;
  const copyBinary = deps.copyBinaryToTree || copyBinaryToTree;

  if (args.error) {
    stderr.write(`${usage()}${args.error}\n`);
    return 2;
  }

  const sourceDir = path.resolve(args.source || cwd);
  const globalDir = path.resolve(args.dest || path.join(homedir(), ".copilot"));
  const outDir = path.join(sourceDir, "dist", "github-copilot");

  try {
    assertPathSafe(globalDir, globalDir, fsImpl);
  } catch (error) {
    stderr.write(`${error.message}\n`);
    return 1;
  }

  reporter.plan(args.dryRun ? [PHASE_BUILD] : [PHASE_BUILD, PHASE_FILES]);
  reporter.begin(PHASE_BUILD);
  const withSdd = resolveWithSdd(args, () => previousInstallHasSdd({ manifestRoots: [globalDir], fs: fsImpl }));
  const result = runConfigureImpl({
    sourceDir,
    target: "github-copilot",
    outDir,
    validate: args.validate,
    withExtras: Boolean(args.withExtras),
    withSdd,
    userModels: deps.models?.userModels,
    ...(deps.models?.agentProfile ? { agentProfile: deps.models.agentProfile } : {}),
  });
  if (reportBuildFailure(reporter, result)) return result.exitCode || 1;
  if (deps.models) reportModels(reporter, deps.models, "github-copilot");
  reporter.set("Paquetes", packagesRow(args, withSdd));

  reporter.set("Destino", globalDir);

  if (args.dryRun) {
    reporter.set("Modo", DRY_RUN_ROW);
    return 0;
  }
  reporter.begin(PHASE_FILES);

  let journal = null;
  try {
    journal = createRollbackJournal(globalDir, fsImpl);
    const previousManifest = readOwnershipManifest(globalDir, fsImpl);

    // Enforce required binary presence (fail-closed if missing)
    copyBinary(outDir, "github-copilot", sourceDir, {
      fs: fsImpl,
      stdout: reporter.detail,
      stderr,
      required: true,
    });

    const syncResult = { updated: [], unchanged: [], ownedFiles: [] };

    // Remap .github/ subfolders into global root
    const remappings = [
      { src: path.join(outDir, ".github", "agents"), dest: path.join(globalDir, "agents"), destRel: "agents" },
      { src: path.join(outDir, ".github", "prompts"), dest: path.join(globalDir, "prompts"), destRel: "prompts" },
      { src: path.join(outDir, ".github", "instructions"), dest: path.join(globalDir, "instructions"), destRel: "instructions" },
      { src: path.join(outDir, ".github", "hooks"), dest: path.join(globalDir, "hooks"), destRel: "hooks" },
      { src: path.join(outDir, "skills"), dest: path.join(globalDir, "skills"), destRel: "skills" },
      { src: path.join(outDir, "scripts"), dest: path.join(globalDir, "scripts"), destRel: "scripts" },
      // E1.45: the ospec shims the IDD protocol names, beside scripts/.
      { src: path.join(outDir, "bin"), dest: path.join(globalDir, "bin"), destRel: "bin" },
      // OSP-030: the runtime scripts require their data from ../../schemas.
      { src: path.join(outDir, "schemas"), dest: path.join(globalDir, "schemas"), destRel: "schemas" },
    ];

    if (fsImpl.existsSync(path.join(outDir, "release"))) {
      remappings.push({ src: path.join(outDir, "release"), dest: path.join(globalDir, "release"), destRel: "release" });
    }

    // E0.4 (b): the orchestrator names the installed _shared directory.
    const shared = renderSharedDir(outDir, sharedDirValue(path.join(globalDir, "skills")), fsImpl);
    // E1.6 (a): the IDD protocol names the installed ospec CLI.
    const runtime = renderRuntimeDir(outDir, runtimeDirValue(globalDir), fsImpl);
    const hooks = renderGlobalHooks(outDir, globalDir, fsImpl);
    try {
      for (const remap of remappings) {
        if (fsImpl.existsSync(remap.src)) {
          syncTargetTree(remap.src, remap.dest, fsImpl, syncResult, new Set(), globalDir, journal, remap.destRel);
        }
      }
      // E1.94: the CLI reads each agent's floor from models.yaml beside scripts/.
      const modelsSrc = path.join(outDir, "models.yaml");
      if (fsImpl.existsSync(modelsSrc)) {
        syncTargetFile(modelsSrc, path.join(globalDir, "models.yaml"), fsImpl, syncResult, globalDir, journal, "models.yaml");
      }
    } finally {
      // Last rendered, first restored: one file can carry both markers.
      hooks.restore();
      runtime.restore();
      shared.restore();
    }

    // Merge MCP configuration fail-closed
    const globalConfigPath = path.join(globalDir, "mcp-config.json");
    const generatedConfigPath = path.join(outDir, ".mcp.json");
    let generatedConfig = {};
    if (fsImpl.existsSync(generatedConfigPath)) {
      generatedConfig = JSON.parse(fsImpl.readFileSync(generatedConfigPath, "utf8"));
    }

    mergeJsonFile(
      globalConfigPath,
      (existingDoc) => {
        const next = { ...existingDoc };
        next.mcpServers = { ...(existingDoc.mcpServers || {}), ...(generatedConfig.mcpServers || {}) };
        return next;
      },
      { fs: fsImpl, journal },
    );

    let version = "0.0.0";
    try {
      version = JSON.parse(fsImpl.readFileSync(path.join(sourceDir, "package.json"), "utf8")).version;
    } catch {
      // Stub fixtures may lack package.json
    }

    const allOwned = Array.from(new Set([...syncResult.ownedFiles, "mcp-config.json", MANIFEST_FILENAME])).sort();
    const pruneResult = pruneStaleFiles(globalDir, previousManifest, allOwned, fsImpl, journal);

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
      { version, target: "github-copilot", installedAt, files: allOwned },
      fsImpl,
      journal,
    );

    warnIfUvxMissing(generatedConfig.mcpServers, { stderr, spawnSync: deps.spawnSync });
    reporter.set("Ficheros", filesRow({ updated: syncResult.updated.length, unchanged: syncResult.unchanged.length, pruned: pruneResult.deleted.length }));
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
const main = withEngramStep("github-copilot", install, {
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
