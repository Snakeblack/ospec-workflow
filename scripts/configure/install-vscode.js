"use strict";

// One-shot, idempotent installer for VS Code target. Builds the vscode target,
// copies platform-appropriate hooks binaries, and modifies user's settings.json
// cleanly using fail-closed JSONC merger.
//
// Usage:
//   node scripts/configure/install-vscode.js [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--source <sourceRepo>] [--verbose]

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const { runConfigure } = require("./cli.js");
const { runEngramStep, withEngramStep } = require("./engram-setup.js");
const { copyBinaryToTree } = require("./install-target.js");
const { renderRuntimeDir, renderSharedDir, runtimeDirValue, sharedDirValue } = require("./shared-dir.js");
const { safeParseJsonc, mutateFs } = require("./install-engine.js");
const { parseSddFlag, previousInstallHasSdd, resolveWithSdd } = require("./sdd-package.js");
const { packagesRow, reportBuildFailure, reportModels, reporterFor } = require("./install-output.js");
const { commandsFromSourceMcp, warnIfUvxMissing } = require("./mcp-prereqs.js");

const PHASES = { build: "Generar y validar", register: "Registrar en VS Code" };

function getSettingsPaths(deps = {}) {
  const home = deps.homedir ? deps.homedir() : os.homedir();
  const env = deps.env || process.env;
  const platform = deps.platform || process.platform;
  // Match vscodeSettingsFiles in ospec-doctor-hosts for both editions.
  const absolute = (dir, fallback) => path.isAbsolute(dir?.trim() || "") ? dir.trim() : fallback;
  let base;
  if (platform === "win32") base = absolute(env.APPDATA, path.join(home, "AppData", "Roaming"));
  else if (platform === "darwin") base = path.join(home, "Library", "Application Support");
  else base = absolute(env.XDG_CONFIG_HOME, path.join(home, ".config"));
  return [
    { name: "VS Code", path: path.join(base, "Code", "User", "settings.json") },
    { name: "VS Code Insiders", path: path.join(base, "Code - Insiders", "User", "settings.json") },
  ];
}

function parseArgs(argv) {
  const args = { dryRun: false, validate: true, source: undefined };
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
    } else {
      args.error = `unknown argument: ${arg}`;
      return args;
    }
  }
  return args;
}

const LOCATIONS = "chat.pluginLocations";

// Keep offsets into the original JSONC. Only a key at depth one can register
// plugins, even when its spelling is escaped or also appears inside a comment.
function readSettings(raw) {
  const tokens = [];
  const syntax = /"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|[^\s"/{}[\],:]+|\S/g;
  for (const match of raw.matchAll(syntax)) {
    const value = match[0];
    if (value === "/" || value === '"') throw new Error("Failed to parse JSONC in settings.json");
    if (value.startsWith("/")) continue;
    if (value === "," && ["[", "{"].includes(tokens.at(-1)?.value)) throw new Error("Invalid comma in settings.json");
    tokens.push({ value, index: match.index });
  }
  const doc = safeParseJsonc(tokens.map((token) => token.value).join(" "), "settings.json");
  if (!doc || Array.isArray(doc) || typeof doc !== "object") throw new Error("Expected an object in settings.json");

  let depth = 0;
  let start;
  let end;
  for (const [i, { value }] of tokens.entries()) {
    if (value === ":" && depth === 1 && JSON.parse(tokens[i - 1].value) === LOCATIONS) {
      if (start !== undefined) throw new Error("Duplicate chat.pluginLocations in settings.json");
      start = i + 1;
    }
    if (value === "{" || value === "[") depth++;
    if (value === "}" || value === "]") depth--;
    if (start !== undefined && i >= start && depth === 1 && end === undefined) end = i;
  }
  return { tokens, start, end, locations: doc[LOCATIONS] };
}

function updateSettingsJsoncPreservingComments(rawContent, pluginPath) {
  const { tokens, start, end, locations } = readSettings(rawContent);
  const map = locations && typeof locations === "object" && !Array.isArray(locations);
  const registered = map ? Object.hasOwn(locations, pluginPath)
    : Array.isArray(locations) ? locations.includes(pluginPath) : locations === pluginPath;
  if (registered) {
    return { content: rawContent, updated: false };
  }

  const entry = JSON.stringify(pluginPath);
  const setting = `"chat.pluginLocations": [${entry}]`;
  const newline = rawContent.includes("\r\n") ? "\r\n" : "\n";
  let content;
  if (!tokens.length) {
    content = [rawContent, "{", `  ${setting}`, "}", ""].join(newline);
  } else if (typeof locations === "string") {
    const { index, value } = tokens[start];
    content = rawContent.slice(0, index) + `[${value}, ${entry}]` + rawContent.slice(index + value.length);
  } else {
    if (start !== undefined && !map && !Array.isArray(locations)) throw new Error("Invalid chat.pluginLocations in settings.json");
    const closing = end ?? tokens.length - 1;
    const last = tokens[closing - 1];
    const pos = last.index + last.value.length;
    const empty = closing === (start ?? 0) + 1;
    const comma = empty || last.value === "," ? "" : ",";
    const item = start === undefined ? setting : map ? `${entry}: true` : entry;
    const indent = start === undefined ? "  " : "    ";
    // Put the separator before any line comment and the entry after it.
    const comments = rawContent.slice(pos, tokens[closing].index).trimEnd();
    content = rawContent.slice(0, pos) + comma + comments + newline + indent + item + rawContent.slice(pos + comments.length);
  }

  const check = safeParseJsonc(content.replace(/^\uFEFF/, ""), "settings.json (post-edit)")[LOCATIONS];
  if (!(map ? check[pluginPath] === true : check.includes(pluginPath))) {
    throw new Error("Failed to verify updated settings.json: plugin path missing in modified JSONC");
  }
  return { content, updated: true };
}

function install(argv = process.argv.slice(2), deps = {}) {
  const args = parseArgs(argv);
  const cwd = deps.cwd || process.cwd();
  const fsImpl = deps.fs || fs;
  const reporter = reporterFor("vscode", deps);
  const stdout = reporter.out;
  const stderr = reporter.err;
  const runConfigureImpl = deps.runConfigure || runConfigure;
  const copyBinary = deps.copyBinaryToTree || copyBinaryToTree;

  if (args.error) {
    stderr.write(`uso: install-vscode [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--source <sourceRepo>] [--model <tier>=<modelo>] [--verbose]\n${args.error}\n`);
    return 2;
  }

  const sourceDir = path.resolve(args.source || cwd);
  const pluginDir = path.join(sourceDir, "dist", "vscode");
  const absPluginPath = path.resolve(pluginDir);
  reporter.plan(args.dryRun ? [PHASES.build] : [PHASES.build, PHASES.register]);

  // E0.4 (b): VS Code loads the dist tree itself, so the markers are rendered
  // there and stay rendered. E1.10: they are rendered (and the hooks binary
  // copied) in the validated stage before it is published, so the live tree
  // is never left half prepared; a dry run builds in a temporary directory.
  const prepareTree = (dir) => {
    if (!args.dryRun) copyBinary(dir, "vscode", sourceDir, { fs: fsImpl, stdout: reporter.detail, stderr, required: false });
    renderSharedDir(dir, sharedDirValue(path.join(absPluginPath, "skills")), fsImpl);
    renderRuntimeDir(dir, runtimeDirValue(absPluginPath), fsImpl, { platform: deps.platform || process.platform });
  };

  // 1. Build the target vscode to dist/vscode. VS Code loads that tree, so the
  //    previous build tells whether the SDD package was installed (E1.6 d2).
  reporter.begin(PHASES.build);
  const withSdd = resolveWithSdd(args, () => previousInstallHasSdd({ agentDirs: [path.join(pluginDir, "agents")], fs: fsImpl }));
  const dryRunRoot = args.dryRun ? fsImpl.mkdtempSync(path.join(os.tmpdir(), "ospec-vscode-dry-run-")) : null;
  let result;
  try {
    const outDir = dryRunRoot ? path.join(dryRunRoot, "vscode") : pluginDir;
    result = runConfigureImpl({ sourceDir, target: "vscode", outDir, validate: args.validate, withExtras: Boolean(args.withExtras), withSdd, prepareTree, userModels: deps.models?.userModels, ...(deps.models?.agentProfile ? { agentProfile: deps.models.agentProfile } : {}) });
  } finally {
    if (dryRunRoot) fsImpl.rmSync(dryRunRoot, { recursive: true, force: true });
  }
  if (reportBuildFailure(reporter, result)) return result.exitCode;
  if (deps.models) reportModels(reporter, deps.models, "vscode");
  reporter.set("Destino", absPluginPath);
  reporter.set("Paquetes", packagesRow(args, withSdd));
  // E1.9: VS Code holds dist/vscode open, so the build may have been written in place.
  if (result.publication === "in-place") reporter.set("Publicación", "en su sitio (VS Code tenía dist/vscode abierto)");

  if (args.dryRun) {
    reporter.set("Modo", "simulación (--dry-run): build validada en un directorio temporal; no se ha tocado dist/vscode ni ningún settings.json");
    return 0;
  }

  reporter.begin(PHASES.register);
  const settingsFiles = getSettingsPaths(deps);
  const preparedWrites = [];
  let hasErrors = false;

  // Preflight validation of all candidate settings files before modifying any file on disk
  for (const file of settingsFiles) {
    const parentDir = path.dirname(file.path);
    if (fsImpl.existsSync(file.path)) {
      try {
        const raw = fsImpl.readFileSync(file.path, "utf8");
        const { content: updatedContent, updated } = updateSettingsJsoncPreservingComments(raw, absPluginPath);
        preparedWrites.push({ file, content: updatedContent, updated, exists: true });
      } catch (err) {
        stderr.write(`error: el settings.json de ${file.name} no es válido: ${err.message}\n`);
        hasErrors = true;
      }
    } else if (fsImpl.existsSync(parentDir)) {
      const initialContent = `{\n  "chat.pluginLocations": [\n    ${JSON.stringify(absPluginPath)}\n  ]\n}\n`;
      preparedWrites.push({ file, content: initialContent, updated: true, exists: false });
    }
  }

  if (hasErrors) {
    stderr.write("No se ha modificado ningún settings.json: corrige el fichero inválido y reintenta.\n");
    return 1;
  }

  if (preparedWrites.length === 0) {
    stderr.write(
      "No se encontró el directorio de ajustes de VS Code. Instala VS Code o añade a mano esta ruta a \"chat.pluginLocations\" en settings.json:\n" +
        `  "${absPluginPath}"\n`,
    );
    return 1;
  }

  const states = [];
  for (const writeItem of preparedWrites) {
    if (writeItem.updated) {
      mutateFs(
        "write settings",
        writeItem.file.path,
        () => fsImpl.writeFileSync(writeItem.file.path, writeItem.content, "utf8"),
        { target: "vscode", ...(deps.retryOptions || {}) },
      );
      states.push(`${writeItem.file.name}: ${writeItem.exists ? "actualizado" : "creado"}`);
    } else {
      states.push(`${writeItem.file.name}: ya configurado`);
    }
  }
  reporter.set("settings.json", states.join(" · "));
  reporter.next("Reinicia VS Code para cargar los cambios.");
  warnIfUvxMissing(commandsFromSourceMcp(sourceDir, { fs: fsImpl }), { stderr, spawnSync: deps.spawnSync });
  return 0;
}

// Optional Engram session memory runs after a successful global install
// (engram-per-target, adr-20261003-001); `--no-engram` turns it off.
const main = withEngramStep("vscode", install, {
  eligible(argv) {
    const args = parseArgs(argv);
    return !args.error && !args.dryRun;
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
  getSettingsPaths,
  parseArgs,
  updateSettingsJsoncPreservingComments,
  main,
};
