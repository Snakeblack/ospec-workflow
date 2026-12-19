"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runConfigure } = require("./cli.js");

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n", "utf8");
}

// Guard the recursive delete that precedes every build. `--out` is attacker- or
// fat-finger-controlled; without this an `--out C:\` or `--out .` would nuke
// unrelated data. We refuse the filesystem root, the home directory, anything
// that is (or contains) --source or the cwd, and any non-empty directory that
// is not a previous marketplace build. A prior build is recognised by its
// .claude-plugin/marketplace.json marker, so re-runs stay idempotent.
function assertSafeOutDir(outDir, sourceDir) {
  const abs = path.resolve(outDir);
  const refuse = (reason) => {
    throw new Error(`refusing to clobber --out ${abs}: ${reason}`);
  };

  if (abs === path.parse(abs).root) refuse("filesystem root");
  const home = os.homedir();
  if (home && abs === path.resolve(home)) refuse("home directory");
  if (abs === path.resolve(sourceDir)) refuse("equals --source");

  for (const protectedDir of [path.resolve(sourceDir), process.cwd()]) {
    if (protectedDir === abs || protectedDir.startsWith(abs + path.sep)) {
      refuse(`is an ancestor of ${protectedDir}`);
    }
  }

  if (fs.existsSync(abs)) {
    if (!fs.statSync(abs).isDirectory()) refuse("not a directory");
    const nonEmpty = fs.readdirSync(abs).length > 0;
    const isPriorBuild = fs.existsSync(path.join(abs, ".claude-plugin", "marketplace.json"));
    if (nonEmpty && !isPriorBuild) {
      refuse("non-empty and not a previous marketplace build (missing .claude-plugin/marketplace.json)");
    }
  }
}

function parseArgs(argv) {
  const args = {
    source: process.cwd(),
    out: path.join("dist", "claude-marketplace"),
    validate: true,
    marketplaceName: "ospec-tools",
    pluginName: "ospec-workflow",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--source") args.source = argv[++i];
    else if (arg === "--out") args.out = argv[++i];
    else if (arg === "--marketplace-name") args.marketplaceName = argv[++i];
    else if (arg === "--plugin-name") args.pluginName = argv[++i];
    else if (arg === "--no-validate") args.validate = false;
    else if (arg === "--with-extras") args.withExtras = true;
    else if (arg === "--with-sdd") args.withSdd = true;
  }

  return args;
}

// INSTALL-026 (FU1): the quality-review attribution behavior must ship through
// the Claude plugin's runtime scripts and shared gate skill. The external
// `claude plugin validate` CLI cannot be extended, so the marketplace builder
// enforces the same sentinels in-repo; a stale build (or an unmapped kernel
// tool reference) fails the build.
const ATTRIBUTION_SENTINELS = [
  { rel: "scripts/lib/review-dimensions.js", needles: ["kernel-contract-change", "validateAttributionOverride"] },
  { rel: "scripts/lib/review-gate-state.js", needles: ["attributionOverride", "attribution-override-invalid"] },
  { rel: "scripts/lib/review-lineage.js", needles: ["taxonomy mismatch: a schema v2 predecessor"] },
  { rel: "scripts/route-dispatch-run.js", needles: ["extractAttributionOverride"] },
  { rel: "skills/_shared/gate-4r-review.md", needles: ["attribution_override"] },
];

function validateAttributionSentinels(pluginDir) {
  const errors = [];
  for (const { rel, needles } of ATTRIBUTION_SENTINELS) {
    const abs = path.join(pluginDir, rel);
    if (!fs.existsSync(abs)) {
      errors.push(`attribution sentinel missing (unmapped kernel tool reference): ${rel}`);
      continue;
    }
    const content = fs.readFileSync(abs, "utf8");
    for (const needle of needles) {
      if (!content.includes(needle)) errors.push(`attribution sentinel stale in ${rel}: missing ${needle}`);
    }
  }
  return errors;
}

// The legal files the published plugin carries: the marketplace entry points to
// its LICENSE, and NOTICE keeps the notices of the third-party work it derives
// from while there is one. Only this package gets them: install-target.js copies
// the root of the OpenCode and Copilot packages over the root of the user's
// repository, where a LICENSE would replace the project's own.
const REQUIRED_LEGAL_FILES = ["LICENSE"];
const OPTIONAL_LEGAL_FILES = ["NOTICE"];

function copyLegalFiles(source, pluginDir) {
  for (const name of [...REQUIRED_LEGAL_FILES, ...OPTIONAL_LEGAL_FILES]) {
    const file = path.join(source, name);
    if (fs.existsSync(file)) fs.copyFileSync(file, path.join(pluginDir, name));
  }
}

// The optional Claude Code mod (E1.80): a second plugin of the marketplace,
// copied from its source with the main manifest's version and a dependency on
// the main plugin, so installing it installs ospec-workflow too. The release
// bumps no file of its own. Claude Code writes `.claude-plugin/types/` and a
// `tsconfig.json` beside a mod it loads from a folder; those and the mod's
// tests are not published.
const MOD_NAME = "ospec-workflow-mod";
const MOD_SOURCE = path.join("mods", "claude", MOD_NAME);
const MOD_UNPUBLISHED = [path.join(".claude-plugin", "types"), "tsconfig.json", "tests"];

function buildClaudeMod(source, outDir, { version, dependency }) {
  const modSource = path.join(source, MOD_SOURCE);
  if (!fs.existsSync(path.join(modSource, ".claude-plugin", "plugin.json"))) return null;
  const modDir = path.join(outDir, "plugins", MOD_NAME);
  fs.cpSync(modSource, modDir, {
    recursive: true,
    filter: (file) => !MOD_UNPUBLISHED.includes(path.relative(modSource, file)),
  });
  copyLegalFiles(source, modDir);
  const manifestFile = path.join(modDir, ".claude-plugin", "plugin.json");
  const own = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  const manifest = { ...own, version, dependencies: [dependency] };
  writeJson(manifestFile, manifest);
  return { modDir, manifest };
}

function buildClaudeMarketplace(options, deps = {}) {
  const outDir = path.resolve(options.out);
  const pluginDir = path.join(outDir, "plugins", options.pluginName);

  assertSafeOutDir(outDir, options.source);
  for (const name of REQUIRED_LEGAL_FILES) {
    if (!fs.existsSync(path.join(options.source, name))) {
      throw new Error(`refusing to build the marketplace: the source has no ${name}, which the marketplace entry points to`);
    }
  }
  fs.rmSync(outDir, { recursive: true, force: true });

  const runConfigureImpl = deps.runConfigure || runConfigure;
  const validateAttributionSentinelsImpl = deps.validateAttributionSentinels || validateAttributionSentinels;
  const result = runConfigureImpl({
    sourceDir: path.resolve(options.source),
    target: "claude",
    outDir: pluginDir,
    validate: options.validate,
    withExtras: Boolean(options.withExtras),
    withSdd: Boolean(options.withSdd),
    userModels: options.userModels,
    ...(options.agentProfile ? { agentProfile: options.agentProfile } : {}),
  });

  fs.mkdirSync(pluginDir, { recursive: true });
  copyLegalFiles(options.source, pluginDir);

  const sourceManifest = JSON.parse(
    fs.readFileSync(path.join(options.source, ".claude-plugin", "plugin.json"), "utf8"),
  );
  const mod = buildClaudeMod(options.source, outDir, { version: sourceManifest.version, dependency: options.pluginName });
  const marketplace = {
    name: options.marketplaceName,
    description: "OSpec Workflow Claude Code local marketplace",
    owner: {
      name: "Manuel Michael Retamozo García",
      email: "hello@mretamozo.com",
    },
    plugins: [
      {
        name: options.pluginName,
        displayName: "OSpec Workflow",
        // REQ-install-037: one description, kept in the source manifest.
        description: sourceManifest.description,
        source: `./plugins/${options.pluginName}`,
        repository: "https://github.com/snakeblack/ospec-workflow",
        license: "SEE LICENSE IN LICENSE",
        keywords: ["idd", "sdd", "openspec", "tdd", "agents", "workflow"],
        category: "development",
      },
      ...(mod
        ? [
            {
              name: MOD_NAME,
              displayName: "OSpec Workflow Mod",
              description: mod.manifest.description,
              source: `./plugins/${MOD_NAME}`,
              repository: "https://github.com/snakeblack/ospec-workflow",
              license: "SEE LICENSE IN LICENSE",
              keywords: ["idd", "mods", "workflow"],
              category: "development",
            },
          ]
        : []),
    ],
  };

  writeJson(path.join(outDir, ".claude-plugin", "marketplace.json"), marketplace);

  const sentinelErrors = validateAttributionSentinelsImpl(pluginDir);

  return {
    outDir,
    pluginDir,
    modDir: mod ? mod.modDir : null,
    exitCode: sentinelErrors.length ? 1 : result.exitCode,
    validation: sentinelErrors.length
      ? { ...result.validation, stderr: `${(result.validation && result.validation.stderr) || ""}${sentinelErrors.map((error) => `error: ${error}\n`).join("")}` }
      : result.validation,
  };
}

function main(argv) {
  const args = parseArgs(argv);
  const result = buildClaudeMarketplace(args);

  process.stdout.write(`claude marketplace -> ${result.outDir}\n`);
  process.stdout.write(`plugin -> ${result.pluginDir}\n`);
  if (result.modDir) process.stdout.write(`mod -> ${result.modDir}\n`);

  if (result.validation?.stdout) process.stdout.write(result.validation.stdout);
  if (result.validation?.stderr) process.stderr.write(result.validation.stderr);

  process.exitCode = result.exitCode;
}

if (require.main === module) {
  main(process.argv.slice(2));
}

module.exports = {
  MOD_NAME,
  assertSafeOutDir,
  buildClaudeMarketplace,
  parseArgs,
  validateAttributionSentinels,
};
