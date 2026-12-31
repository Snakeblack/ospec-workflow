"use strict";

// Build + sync installer for the targets that have NO plugin marketplace:
// opencode and github-copilot. Unlike Claude Code (register marketplace +
// `plugin install`), these tools consume the workflow by having the generated
// tree copied into the ROOT of a destination repo, where they auto-discover it
// (.opencode/ + opencode.json for opencode; .github/ + .mcp.json for copilot).
//
// This collapses "build to dist/, then copy the right folders by hand" into one
// command:
//   node scripts/configure/install-target.js opencode <destRepo>
//   node scripts/configure/install-target.js github-copilot <destRepo>
//
// Cada destino conserva las huellas de los archivos que instaló. Una colisión
// o una edición local queda fuera de las siguientes actualizaciones y bajas.

const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { runConfigure, loadTree, PROFILES, SOURCE_ROOTS } = require("./cli.js");
const { transform } = require("../lib/target-transform.js");
const { prepareUserModels, unlistedNotice } = require("../lib/user-models.js");
const { unlistedProfileNotice, unsupportedEffortNotice } = require("../lib/user-profiles.js");
const {
  TARGET_APPS, mutateFs, mergeJsonFile, safeParseJsonc, MANIFEST_FILENAME,
  readOwnershipManifest, writeOwnershipManifest, toPosix, createRollbackJournal, readSettingsFile, publishSettings,
} = require("./install-engine.js");
const { parseSddFlag, previousInstallHasSdd, resolveWithSdd, sddKeptNote } = require("./sdd-package.js");
const { renderRuntimeDir, renderSharedDir, sharedDirValue } = require("./shared-dir.js");
const { cleanGlobalInstructions, mergeOpencodeConfigDoc, nativeReceipt, opencodeConfigDir, opencodeConfigFile } = require("../lib/opencode-config.js");

const TARGETS = new Set(["opencode", "github-copilot"]);

// Detect the host platform suffix used in CI-compiled binary names.
function hostBinarySuffix() {
  const platform = process.platform;
  const archName = process.arch;
  const goos = platform === "win32" ? "windows" : platform === "darwin" ? "darwin" : "linux";
  const arch = archName === "x64" ? "amd64" : archName === "arm64" ? "arm64" : archName;
  const ext = platform === "win32" ? ".exe" : "";
  return { os: goos, arch, ext };
}

// The Go sources the hooks binary is built from (E1.22).
const GO_SOURCE_ROOTS = ["cmd", "internal", "go.mod", "go.sum"];

function newestGoSourceMtime(sourceDir, fsImpl) {
  let newest = 0;
  const visit = (entry) => {
    let stat;
    try {
      stat = fsImpl.statSync(entry);
    } catch {
      return;
    }
    if (stat.isDirectory()) {
      for (const name of fsImpl.readdirSync(entry)) {
        visit(path.join(entry, name));
      }
    } else if (stat.mtimeMs > newest) {
      newest = stat.mtimeMs;
    }
  };
  for (const root of GO_SOURCE_ROOTS) {
    visit(path.join(sourceDir, root));
  }
  return newest;
}

// Compile the ospec-hooks Go binary when it is missing or older than the Go
// sources (E1.22) and go is installed. Without go, a stale binary is left out,
// so the hooks run on Node (REQ-install-042); `allowStale` keeps it, with a
// warning, for a target that has no Node fallback.
function ensureRuntimeBinary(sourceDir, deps = {}) {
  const fsImpl = deps.fs || fs;
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
  const spawnSyncImpl = deps.spawnSync || spawnSync;
  const { os: goos, arch, ext } = hostBinarySuffix();
  const distDir = path.join(sourceDir, "release", "dist");
  const srcBin = path.join(distDir, `ospec-hooks-${goos}-${arch}${ext}`);

  const exists = fsImpl.existsSync(srcBin);
  let stale = false;
  if (exists) {
    try {
      stale = fsImpl.statSync(srcBin).mtimeMs < newestGoSourceMtime(sourceDir, fsImpl);
    } catch {
      // Without a readable mtime, reuse the binary as before.
    }
  }
  if (exists && !stale) {
    return srcBin;
  }

  const cmdDir = path.join(sourceDir, "cmd", "ospec-hooks");
  if (fsImpl.existsSync(cmdDir)) {
    try {
      const probe = spawnSyncImpl("go", ["version"], { stdio: "ignore", shell: false });
      if (!probe.error && probe.status === 0) {
        const action = stale ? "Recompiling outdated" : "Compiling";
        stdout.write(`  * ${action} ospec-hooks binary for ${goos}-${arch} with local Go toolchain...\n`);
        fsImpl.mkdirSync(distDir, { recursive: true });
        const buildResult = spawnSyncImpl("go", ["build", "-o", srcBin, "./cmd/ospec-hooks"], {
          cwd: sourceDir,
          stdio: "inherit",
          shell: false,
        });
        if (buildResult.status === 0 && fsImpl.existsSync(srcBin)) {
          stdout.write(`  + Successfully compiled ${srcBin}\n`);
          return srcBin;
        }
      }
    } catch {
      // Best-effort Go compilation failed
    }
  }

  if (exists) {
    const use = deps.allowStale
      ? "este target no tiene fallback Node, así que se usa igualmente"
      : "no se usa: los hooks usan Node";
    stderr.write(
      `aviso: el binario ospec-hooks de ${srcBin} es anterior al código Go y puede estar desfasado; ${use}.\n` +
        "  Instala Go o ejecuta 'npm run build:hooks' para recompilarlo.\n",
    );
    return deps.allowStale ? srcBin : null;
  }
  return null;
}

// Where copyBinaryToTree puts the binary in a target's tree, POSIX-relative:
//   opencode   -> release/dist/ospec-hooks[.exe]  (local plugin runtime)
//   everything -> scripts/hooks/ospec-hooks[.exe]  (CLAUDE_PLUGIN_ROOT-relative shell hook)
function treeBinaryPath(target, ext = hostBinarySuffix().ext) {
  return target === "opencode" ? `release/dist/ospec-hooks${ext}` : `scripts/hooks/ospec-hooks${ext}`;
}

// Copy the platform-appropriate ospec-hooks binary into the generated output
// tree. For claude/vscode/github-copilot the binary lands in scripts/hooks/;
// for opencode it lands in release/dist/ (where the plugin
// looks first). If the source binary is absent (pre-CI dev environment),
// attempt local compilation. OpenCode and Copilot have local Node hooks.
function copyBinaryToTree(outDir, target, sourceDir, deps = {}) {
  const fsImpl = deps.fs || fs;
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
  const required = Boolean(deps.required);
  const { os: goos, arch, ext } = hostBinarySuffix();
  const sourceBin = path.join(sourceDir, "release", "dist", `ospec-hooks-${goos}-${arch}${ext}`);
  const srcBin = ensureRuntimeBinary(sourceDir, { ...deps, allowStale: false });

  if (!srcBin) {
    const previous = path.join(outDir, treeBinaryPath(target, ext));
    if (target === "opencode" && fsImpl.existsSync(previous) && repoFileExists(outDir, treeBinaryPath(target, ext), fsImpl)) {
      fsImpl.unlinkSync(previous);
    }
    if (fsImpl.existsSync(sourceBin)) {
      return;
    }
    if (required) {
      throw new Error(`no se encontró el binario ospec-hooks, obligatorio para este target, en ${sourceBin}. Ejecuta 'npm run build:hooks' (o el build de CI build-hooks.yml) y reintenta.`);
    }
    stderr.write(
      `aviso: no se encontró el binario ospec-hooks en ${sourceBin}; se omite la copia.${target === "opencode" ? " Los hooks usan Node." : ""}\n` +
        "  Ejecuta 'npm run build:hooks' (o el build de CI build-hooks.yml) y reintenta.\n",
    );
    return;
  }

  const destinations = [path.join(outDir, ...treeBinaryPath(target, ext).split("/"))];

  for (const dest of destinations) {
    try {
      const retryOptions = { target, ...(deps.retryOptions || {}) };
      mutateFs("mkdir", path.dirname(dest), () => fsImpl.mkdirSync(path.dirname(dest), { recursive: true }), retryOptions);
      mutateFs("copy binary", dest, () => fsImpl.copyFileSync(srcBin, dest), retryOptions);
      // Set executable bit on POSIX systems so the shell can invoke the binary.
      if (process.platform !== "win32") {
        fsImpl.chmodSync(dest, 0o755);
      }
      stdout.write(`  + ospec-hooks${ext} -> ${path.relative(outDir, dest)}\n`);
      return true;
    } catch (err) {
      if (required || target === "opencode") {
        throw err;
      }
      stderr.write(`aviso: no se pudo copiar ospec-hooks a ${dest}: ${err.message}. Se continúa.\n`);
    }
  }
}

function parseArgs(argv) {
  const args = { dryRun: false, validate: true };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--no-validate") args.validate = false;
    else if (arg === "--with-extras") args.withExtras = true;
    else if (parseSddFlag(arg, args)) {
      if (args.error) throw new Error(args.error);
    } else if (arg === "--source") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--source requires a value");
      }
      args.source = value;
      i += 1;
    }
    else positional.push(arg);
  }
  [args.target, args.dest] = positional;
  return args;
}

// `removals` are POSIX-relative destination files to delete after the copy;
// `merges` are `{ entry, apply }` entries merged in place instead of overwritten.
// Si faltan directorios, el rollback retira desde el primero que hubo que crear.
function syncEntriesTransactional(outDir, destDir, entries, fsImpl, retryOptions = {}, removals = [], merges = [], finish) {
  const backupRoot = fsImpl.mkdtempSync(path.join(os.tmpdir(), "ospec-target-sync-"));
  const manifest = [];
  let primaryError = null;
  let preserveBackup = false;

  try {
    // Snapshot every destination entry before the first mutation. Unrelated
    // destination entries are deliberately absent from the manifest.
    const touched = new Set();
    for (let file of [...entries, ...removals, ...merges.map(item => item.entry)]) {
      while (path.dirname(file) !== "." && !fsImpl.existsSync(path.dirname(path.join(destDir, file)))) {
        file = path.dirname(file);
      }
      touched.add(file);
    }
    for (const entry of touched) {
      const destination = path.join(destDir, entry);
      const existed = fsImpl.existsSync(destination);
      const backup = path.join(backupRoot, entry);
      if (existed) {
        mutateFs("snapshot", backup, () => fsImpl.cpSync(destination, backup, { recursive: true, force: true, preserveTimestamps: true }), retryOptions);
      }
      manifest.push({ entry, destination, backup, existed });
    }

    for (const entry of entries) {
      const destination = path.join(destDir, entry);
      mutateFs("copy entry", destination, () => fsImpl.cpSync(path.join(outDir, entry), destination, { recursive: true, force: true }), retryOptions);
    }
    for (const item of merges) {
      item.apply();
    }
    for (const file of removals) {
      const destination = path.join(destDir, ...file.split("/"));
      mutateFs("remove", destination, () => fsImpl.rmSync(destination, { force: true }), retryOptions);
    }
    finish?.();
  } catch (error) {
    primaryError = error;
    const rollbackErrors = [];
    for (const item of [...manifest].reverse()) {
      try {
        const merge = merges.find(m => m.entry === item.entry);
        if (merge?.rollback) {
          merge.rollback();
          continue;
        }
        mutateFs("rollback remove", item.destination, () => fsImpl.rmSync(item.destination, { recursive: true, force: true }), retryOptions);
        if (item.existed) {
          mutateFs("rollback restore", item.destination, () => fsImpl.cpSync(item.backup, item.destination, {
            recursive: true,
            force: true,
            preserveTimestamps: true,
          }), retryOptions);
        }
      } catch (rollbackError) {
        rollbackErrors.push(`${item.entry}: ${rollbackError.message}`);
      }
    }
    if (rollbackErrors.length > 0) {
      preserveBackup = true;
      throw new Error(`${error.message}; rollback failed: ${rollbackErrors.join("; ")}; recovery backup preserved at ${backupRoot}`);
    }
    throw new Error(`${error.message}; changes rolled back`);
  } finally {
    try {
      // A failed restoration leaves the snapshot as the user's recovery copy.
      if (!preserveBackup) {
        mutateFs("cleanup transaction", backupRoot, () => fsImpl.rmSync(backupRoot, { recursive: true, force: true }), retryOptions);
      }
    } catch (cleanupError) {
      if (!primaryError) {
        throw new Error(`failed to clean transaction backup: ${cleanupError.message}`);
      }
    }
  }
}

// Refuse to copy a generated tree on top of paths we must never clobber: the
// filesystem root, the home dir, and — critically — the source repo itself.
// The copilot tree carries `.github/` and `scripts/`, so syncing into our own
// repo would overwrite the real harness. Compare resolved paths.
function assertSafeDest(destDir, sourceDir) {
  const abs = path.resolve(destDir);
  const refuse = (reason) => {
    throw new Error(`refusing to sync into ${abs}: ${reason}`);
  };

  let canonicalAbs = abs;
  let canonicalSrc = path.resolve(sourceDir);
  try {
    canonicalAbs = fs.realpathSync(abs);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  try {
    canonicalSrc = fs.realpathSync(canonicalSrc);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }

  const isCaseInsensitive = process.platform === "win32" || process.platform === "darwin";

  // Enforce safety checks on canonical paths to prevent symlink bypasses
  if (canonicalAbs === path.parse(canonicalAbs).root) refuse("filesystem root");
  const home = os.homedir();
  if (home) {
    let canonicalHome = path.resolve(home);
    try {
      canonicalHome = fs.realpathSync(canonicalHome);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    const equalsHome = isCaseInsensitive
      ? canonicalAbs.toLowerCase() === canonicalHome.toLowerCase()
      : canonicalAbs === canonicalHome;
    if (equalsHome) refuse("home directory");
  }

  const equalsSrc = isCaseInsensitive
    ? canonicalAbs.toLowerCase() === canonicalSrc.toLowerCase()
    : canonicalAbs === canonicalSrc;

  if (equalsSrc) {
    refuse("equals the source repo (would overwrite the harness)");
  }

  // Prevent directory recursion or nested overwrites
  const relative = path.relative(canonicalSrc, canonicalAbs);
  const isDescendant = relative && !relative.startsWith("..") && !path.isAbsolute(relative);
  if (isDescendant) {
    refuse("inside the source repository (nested target write)");
  }

  const relativeBack = path.relative(canonicalAbs, canonicalSrc);
  const isAncestor = relativeBack && !relativeBack.startsWith("..") && !path.isAbsolute(relativeBack);
  if (isAncestor) {
    refuse("contains the source repository (would overwrite the harness root)");
  }
}

// OpenCode 2.x loads one plugin per id: a global ospec.js (setup:opencode)
// wins over the repository's, which then never loads (`ospec doctor` reports
// it too). The install still succeeds; the user decides which one to keep.
function warnGlobalPluginShadow(destDir, homedir, env, fsImpl, stderr) {
  const global = path.join(opencodeConfigDir({ homedir, env, cwd: destDir }), "plugins", "ospec.js");
  if (!fsImpl.existsSync(global)) return;
  stderr.write(
    `\naviso: ${global} tiene el mismo id de plugin (ospec) que ${path.join(destDir, ".opencode", "plugins", "ospec.js")}; ` +
      "OpenCode carga solo el global, así que en este repositorio corren el runtime y los hooks globales. " +
      "Ejecuta `npm run setup:opencode` en el checkout de ospec-workflow para igualar la instalación global, o borra el plugin global si solo usas instalaciones de repositorio.\n",
  );
}

function requireMap(value, key) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Se esperaba un objeto en ${key}`);
  }
}

function mergeProjectConfig(existing, generated, copilot, options) {
  requireMap(existing, "config");
  if (copilot) {
    if (existing.mcpServers !== undefined) requireMap(existing.mcpServers, "mcpServers");
    return { ...generated, ...existing, mcpServers: { ...generated.mcpServers, ...existing.mcpServers } };
  }
  if (existing.mcp !== undefined) {
    requireMap(existing.mcp, "mcp");
    for (const [name, value] of Object.entries(existing.mcp)) {
      if (name !== "timeout") requireMap(value, `mcp.${name}`);
      if (name !== "servers" && name !== "timeout" && Object.hasOwn(existing.mcp.servers ?? {}, name)) {
        throw new Error("Conflicto MCP V1/V2");
      }
    }
  }
  if (existing.instructions !== undefined && !Array.isArray(existing.instructions)) {
    throw new Error("Se esperaba una lista en instructions");
  }
  return mergeOpencodeConfigDoc(existing, generated, options);
}

// Mantener los comentarios en su sitio al añadir claves y ampliar instrucciones.
// Mantener también los comentarios de bloques retirados.
function mergeProjectJsonc(raw, update, filename) {
  const syntax = /"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|[^\s"/{}[\],:]+|\S/g;
  const tokens = [];
  for (const match of raw.matchAll(syntax)) {
    const value = match[0];
    if (value === "/" || value === '"' ||
        (value === "," && ["{", "["].includes(tokens.at(-1)?.value))) {
      throw new Error(`JSONC inválido en ${filename}`);
    }
    if (!value.startsWith("/")) tokens.push({ value, index: match.index });
  }
  const doc = safeParseJsonc(tokens.map(t => t.value).join(" "), filename);
  const updated = update(doc);
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  if (!tokens.length) return updated === doc ? raw : (raw ? raw + eol : "") + JSON.stringify(updated, null, 2).replaceAll("\n", eol) + eol;

  let cursor = 0;
  const edits = [];
  function replace(start, end, value) {
    const limit = end.index + end.value.length;
    const comments = [...raw.slice(start.index, limit).matchAll(syntax)]
      .filter(m => m[0].startsWith("/")).map(m => m[0] + eol).join("");
    edits.push([start.index, limit, comments + value]);
  }
  function visit(before, after) {
    const start = tokens[cursor++];
    const array = start.value === "[";
    const object = start.value === "{";
    if (array || object) {
      const seen = new Set();
      const checkpoint = edits.length;
      let kept = 0;
      while (tokens[cursor].value !== (array ? "]" : "}")) {
        const first = cursor;
        const key = array ? seen.size : JSON.parse(tokens[cursor++].value);
        if (seen.has(key)) throw new Error(`Clave duplicada en ${filename}: ${key}`);
        seen.add(key);
        if (object) cursor++; // :
        const removed = object && after !== undefined && !Object.hasOwn(after, key);
        visit(before[key], removed ? undefined : after?.[key]);
        // Quitar solo el miembro y una coma, sin serializar las claves vecinas.
        if (removed) {
          const last = !kept && tokens[cursor].value === "," ? cursor : cursor - 1;
          replace(tokens[kept ? first - 1 : first], tokens[last], "");
        } else kept++;
        if (tokens[cursor].value === ",") cursor++;
      }
      const close = tokens[cursor++];
      if (after === undefined) return;
      if (!array || after.length >= seen.size) {
        const additions = array ? after.slice(seen.size).map(v => JSON.stringify(v))
          : Object.keys(after).filter(k => !seen.has(k)).map(k => JSON.stringify(k) + ": " + JSON.stringify(after[k]));
        if (additions.length) {
          const comma = kept && tokens[cursor - 2].value !== "," ? "," : "";
          edits.push([close.index, close.index, comma + eol + "  " + additions.join("," + eol + "  ") + eol]);
        }
        return;
      }
      edits.length = checkpoint;
    }
    if (before === after || after === undefined) return;
    replace(start, tokens[cursor - 1], JSON.stringify(after));
  }
  visit(doc, updated);
  for (const [start, end, value] of edits.reverse()) raw = raw.slice(0, start) + value + raw.slice(end);
  if (!require("node:util").isDeepStrictEqual(safeParseJsonc(raw, filename), updated)) {
    throw new Error(`Fusión JSONC inválida en ${filename}`);
  }
  return raw;
}

function backupSettings(file, before, io, home) {
  const filename = path.basename(file);
  const dir = path.dirname(file);
  const proof = nativeReceipt(dir, io, home);
  const date = new Date().toISOString().replace(/:/g, "-");
  const copy = `${proof}.${filename}.${date}.${require("node:crypto").randomUUID()}.bak`;
  io.mkdirSync(path.dirname(copy), { recursive: true, mode: 0o700 });
  io.writeFileSync(copy, before.bytes, { flag: "wx", mode: 0o600, flush: true });
  return path.basename(copy);
}

function writeOpencodeConfig({ file, filename, isJsonc }, generated, options) {
  const { fs: io, home, previous, mode, stderr } = options;
  const before = readSettingsFile(file, io);
  if (!before && (isJsonc || !generated)) throw new Error(`Edición concurrente de ${file}`);
  const raw = before?.bytes.toString() ?? "";
  const owned = { filename, servers: Object.create(null) };
  const saved = options.configs?.[filename];
  const old = saved?.mcp ?? (previous?.filename === filename ? previous : null);
  const receipt = mode === "global" ? old : options.receipt;
  let content;
  try {
    if (before && !before.bytes.equals(Buffer.from(raw))) throw new Error();
    const text = raw.replace(/^\uFEFF/, "");
    if (!isJsonc && text.trim()) JSON.parse(text);
    const merged = mergeProjectJsonc(text, doc => {
      requireMap(doc, filename);
      if (!generated) return cleanGlobalInstructions(doc);
      return mergeProjectConfig(doc, generated, false, {
        mode, previous: old, receipt: receipt?.filename === filename ? receipt : null, owned, stderr,
      });
    }, filename);
    if (!isJsonc && merged.trim()) JSON.parse(merged);
    content = text === raw ? merged : "\uFEFF" + merged;
  } catch {
    // JSON.parse puede incluir credenciales del documento en su diagnóstico.
    throw new Error(`Configuración inválida en ${filename}`);
  }
  let backup;
  if (raw !== content) {
    if (before) {
      backup = backupSettings(file, before, io, home);
    }
    publishSettings(file, before, content, options);
  }
  if (options.configs) {
    const { hash } = require("../lib/opencode-router.js");
    // A later snapshot may already contain our servers. Never bring them back.
    const original = before && saved?.after === hash(raw) ? saved.original
      : !before ? null : backup && !old ? { backup, digest: hash(raw) } : undefined;
    options.configs[filename] = { original, after: hash(content), mcp: generated ? owned : old };
  }
  return owned;
}

// Comprobar también cada directorio. Un enlace intermedio puede desviar una
// escritura o baja incluso a otro archivo del mismo repositorio.
function repoFileExists(root, file, fsImpl) {
  const parts = file.split("/");
  if (parts.some(part => !part || part === "." || part === ".." || /[\\:]/.test(part))) {
    throw new Error(`Ruta no válida: ${file}`);
  }
  let current = root;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const stat = fsImpl.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) return false;
    const safe = index < parts.length - 1 ? stat.isDirectory() : stat.isFile() && stat.nlink === 1;
    if (!safe) {
      throw new Error(`Ruta de instalación no segura: ${current}`);
    }
  }
  return true;
}

function digest(file, fsImpl) {
  return createHash("sha256").update(fsImpl.readFileSync(file)).digest("hex");
}

function repoPlan({ summary, binary, receipt, sourceDir, outDir, destDir, args, previous, withSdd, fsImpl, stderr }) {
  const generated = new Set(summary ?? fsImpl.readdirSync(outDir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => toPosix(path.relative(outDir, path.join(entry.parentPath, entry.name)))));
  const executable = treeBinaryPath(args.target);
  if (binary) generated.add(executable);
  const shadows = args.target === "opencode" ? [".opencode/" + executable, ".opencode/scripts/ospec.js"]
    : require("../hooks/ospec-hooks-launch.js").binaryCandidates("scripts/hooks").slice(0, 2).map(toPosix);
  for (const file of shadows) {
    if (repoFileExists(destDir, file, fsImpl)) throw new Error("Ejecutable ajeno: " + file);
  }
  const entries = [];
  const removals = [];
  const configName = args.target === "opencode" ? "opencode.json" : ".mcp.json";
  let dependencies = new Set();
  if (args.target === "opencode" && (generated.has(".opencode/plugins/ospec.js") || generated.has("scripts/hooks/pre-tool-use.js"))) {
    dependencies = require("../lib/opencode-config.js").hookFiles(outDir, fsImpl, generated);
    // Keep the installed CommonJS modules local to their own scopes in ESM repositories.
    if (repoFileExists(destDir, "package.json", fsImpl) &&
        JSON.parse(fsImpl.readFileSync(path.join(destDir, "package.json"), "utf8")).type === "module") {
      for (const dir of ["scripts/hooks", "scripts/lib"]) {
        const name = dir + "/package.json";
        const file = path.join(outDir, name);
        const body = '{"type":"commonjs"}\n';
        if (repoFileExists(outDir, name, fsImpl)) {
          if (fsImpl.readFileSync(file, "utf8") !== body) throw new Error("Archivo ajeno: " + name);
        } else fsImpl.writeFileSync(file, body, { flag: "wx" });
        generated.add(name);
        dependencies.add(name);
      }
    }
  }
  function intact(file) {
    const expected = previous?.hashes[file];
    if (typeof expected === "string" && expected === receipt?.[file] && expected === digest(path.join(destDir, file), fsImpl)) return true;
    if (dependencies.has(file) || file === executable || file.startsWith("scripts/hooks/") || file.startsWith(".opencode/plugins/")) {
      throw new Error("Runtime ajeno o modificado: " + file);
    }
    stderr.write(`aviso: se conserva ${file} por ser ajeno o haber cambiado.\n`);
    return false;
  }
  for (const file of generated) {
    if (file !== configName && (!repoFileExists(destDir, file, fsImpl) || intact(file))) entries.push(file);
  }

  // El manifiesto aporta huellas, nunca rutas. La diferencia incluye también
  // los agentes exclusivos de SDD que carecen del prefijo sdd-.
  const candidates = [treeBinaryPath(args.target)];
  if (previous?.withSdd && !withSdd) {
    const profile = PROFILES[args.target];
    const files = loadTree(sourceDir, [...SOURCE_ROOTS, ...(profile.sourceRoots || [])]);
    const full = transform({ files, profile, withExtras: args.withExtras, withSdd: true });
    for (const file of full.files) candidates.push(file.path);
  }
  for (const file of candidates) {
    if (!generated.has(file) && repoFileExists(destDir, file, fsImpl) && intact(file)) removals.push(file);
  }
  let config;
  if (generated.has(configName)) {
    config = args.target === "opencode" ? opencodeConfigFile(destDir, fsImpl)
      : { file: path.join(destDir, configName), filename: configName };
    repoFileExists(destDir, config.filename, fsImpl);
  }
  return { entries, removals, configName, config };
}

function main(argv, deps = {}) {
  const fsImpl = deps.fs || fs;
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
  const runConfigureImpl = deps.runConfigure || runConfigure;
  const exitCodeTarget = deps.exitCodeTarget || process;

  // `--model <tier>=<model>` (E4.12); the target is the first argument. A test
  // that fakes the home also gets a clean environment, as in the other
  // installers, so it never reads the developer's map nor runs their opencode.
  const models = prepareUserModels(argv, argv[0], {
    ...(deps.userModelsOptions || (deps.homedir ? { homedir: deps.homedir, env: deps.env || {} } : {})),
    persist: !argv.includes("--dry-run"),
  });
  if (models.error) {
    stderr.write(`error: ${models.error}\n`);
    exitCodeTarget.exitCode = 2;
    return;
  }
  if (models.warning) stderr.write(`aviso: ${models.warning}\n`);
  for (const entry of models.unlisted) stderr.write(`aviso: ${unlistedNotice(argv[0], entry)}\n`);
  if (models.profile?.warning) stderr.write(`aviso: ${models.profile.warning}\n`);
  for (const entry of models.profile?.unlisted || []) stderr.write(`aviso: ${unlistedProfileNotice(argv[0], entry)}\n`);
  if (models.profile?.unsupportedEffort?.length) {
    stderr.write(`aviso: ${unsupportedEffortNotice(argv[0], TARGET_APPS[argv[0]] || argv[0], { profile: models.profile.name, roles: models.profile.unsupportedEffort })}\n`);
  }

  let args;
  try {
    args = parseArgs(models.argv);
  } catch (error) {
    stderr.write(`${error.message}\n`);
    exitCodeTarget.exitCode = 2;
    return;
  }
  const sourceDir = path.resolve(args.source || process.cwd());

  if (!TARGETS.has(args.target) || !args.dest) {
    stderr.write(
      "usage: install-target <opencode|github-copilot> <destRepo> [--dry-run] [--no-validate] [--with-extras] [--with-sdd|--no-sdd] [--model <tier>=<model>] [--profile <name>]\n" +
        "  e.g. npm run install:opencode -- ../my-project\n",
    );
    exitCodeTarget.exitCode = 2;
    return;
  }

  const destDir = path.resolve(args.dest);
  assertSafeDest(destDir, sourceDir);
  if (!fsImpl.existsSync(destDir) || !fsImpl.statSync(destDir).isDirectory()) {
    stderr.write(`destination is not an existing directory: ${destDir}\n`);
    exitCodeTarget.exitCode = 2;
    return;
  }

  // Build into dist/<target>. The opencode/copilot validators are pure Node, so
  // validation is safe to run here (no external CLI needed, unlike claude).
  const outDir = path.join(sourceDir, "dist", args.target);
  const copilot = args.target === "github-copilot";
  const folder = copilot ? ".github" : ".opencode";
  const root = path.join(destDir, folder);
  const manifest = folder + "/" + MANIFEST_FILENAME;
  // El repositorio no puede concederse propiedad alterando su manifiesto.
  const home = (deps.homedir || os.homedir)();
  const id = createHash("sha256").update(fsImpl.realpathSync(destDir)).digest("hex");
  const local = `.cache/ospec-workflow/${args.target}-${id}.json`;
  const proof = path.join(home, local);
  let previous, receipt;
  try {
    const relative = path.relative(fsImpl.realpathSync(destDir), proof);
    if (!relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)) throw new Error("Registro local dentro del destino");
    if (repoFileExists(home, local, fsImpl)) receipt = JSON.parse(fsImpl.readFileSync(proof, "utf8"));
    if (repoFileExists(destDir, manifest, fsImpl)) {
      previous = readOwnershipManifest(root, fsImpl);
      if (previous?.target !== args.target || previous.schema !== 1 || typeof previous.withSdd !== "boolean") {
        throw new Error(`Manifiesto no válido: ${manifest}`);
      }
      requireMap(previous.hashes, manifest);
    }
  } catch (error) {
    stderr.write(`${error.message}\n`);
    exitCodeTarget.exitCode = 2;
    return;
  }
  const withSdd = resolveWithSdd(args, () => previous?.withSdd ??
    previousInstallHasSdd({ agentDirs: [path.join(root, "agents")], fs: fsImpl }));
  stdout.write(sddKeptNote(args, withSdd));
  const result = runConfigureImpl({ sourceDir, target: args.target, outDir, validate: args.validate, withExtras: Boolean(args.withExtras), withSdd, userModels: models.userModels, ...(models.agentProfile ? { agentProfile: models.agentProfile } : {}) });

  if (result.validation?.stdout) stdout.write(result.validation.stdout);
  if (result.validation?.stderr) stderr.write(result.validation.stderr);
  if (result.exitCode !== 0) {
    stderr.write("\nbuild/validation failed; nothing synced\n");
    exitCodeTarget.exitCode = result.exitCode;
    return;
  }

  let binary;
  try {
    binary = copyBinaryToTree(outDir, args.target, sourceDir, { ...deps, required: false });
  } catch (error) {
    stderr.write(`\n${error.message}\nnothing synced\n`);
    exitCodeTarget.exitCode = 2;
    return;
  }

  // Ambos destinos participan en la misma transacción que los archivos copiados.
  let plan;
  try {
    plan = repoPlan({ summary: result.summary, binary, receipt, sourceDir, outDir, destDir, args, previous, withSdd, fsImpl, stderr });
  } catch (error) {
    stderr.write(`${error.message}\n`);
    exitCodeTarget.exitCode = 2;
    return;
  }
  const { entries, removals, configName, config } = plan;
  const merges = [];
  const retryOptions = { target: args.target, ...(deps.retryOptions || {}) };
  let mcp;
  if (config) {
    const { file, filename } = config;
    const journal = createRollbackJournal(destDir, fsImpl, retryOptions);
    const options = { fs: fsImpl, retryOptions, journal };
    merges.push({
      entry: filename,
      rollback: () => journal.rollback(),
      apply() {
        const generated = JSON.parse(fsImpl.readFileSync(path.join(outDir, configName), "utf8"));
        if (copilot) mergeJsonFile(file, doc => mergeProjectConfig(doc, generated, true), options);
        else mcp = writeOpencodeConfig(config, generated, {
          ...options, mode: "project", home, stderr, previous: previous?.mcp, receipt: receipt?.mcp,
        });
      },
    });
  }
  stdout.write(`\n${args.dryRun ? "[dry-run] would sync" : "sync"} ${outDir} -> ${destDir}\n`);
  for (const entry of entries) {
    stdout.write(`  ${args.dryRun ? "·" : "+"} ${entry}\n`);
  }
  for (const item of merges) {
    stdout.write(`  ${args.dryRun ? "·" : "~"} ${item.entry} (merge)\n`);
  }
  for (const file of removals) {
    stdout.write(`  ${args.dryRun ? "[dry-run] would remove" : "- remove"} ${file}\n`);
  }
  if (args.target === "opencode") warnGlobalPluginShadow(destDir, deps.homedir || os.homedir, deps.env || process.env, fsImpl, stderr);

  if (args.dryRun) {
    stdout.write("\n[dry-run] no files written.\n");
  } else {
    // E0.4 (b): the tree lands at the repository root, so the orchestrator
    // names the repo's `_shared` directory relative to it (the files are committed and shared).
    const skillsDirRel = args.target === "opencode" ? ".opencode/skills" : "skills";
    const shared = renderSharedDir(outDir, sharedDirValue(skillsDirRel, { relative: true }), fsImpl);
    // E1.6 (a): the IDD protocol names the installed ospec CLI.
    const runtime = renderRuntimeDir(outDir, ".", fsImpl);
    try {
      let hashes;
      merges.push({
        entry: manifest,
        apply() {
          hashes = Object.fromEntries(entries.map(file => [file, digest(path.join(outDir, file), fsImpl)]));
          writeOwnershipManifest(root, { schema: 1, target: args.target, withSdd, hashes, mcp }, fsImpl, null, retryOptions);
        },
      });
      syncEntriesTransactional(outDir, destDir, entries, fsImpl, retryOptions, removals, merges, () => {
        fsImpl.mkdirSync(path.dirname(proof), { recursive: true });
        fsImpl.writeFileSync(proof, JSON.stringify(mcp ? { ...hashes, mcp } : hashes), { mode: 0o600 });
      });
    } catch (error) {
      stderr.write(`\nsync failed: ${error.message}\n`);
      exitCodeTarget.exitCode = 2;
      return;
    } finally {
      // Last rendered, first restored: one file can carry both markers.
      runtime.restore();
      shared.restore();
    }
    stdout.write(`\nDone. ${args.target} workflow synced into ${destDir}.\n`);
  }
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 2;
  }
}

module.exports = { backupSettings, repoFileExists, mergeProjectJsonc, writeOpencodeConfig, main, assertSafeDest, parseArgs, copyBinaryToTree, ensureRuntimeBinary, hostBinarySuffix, syncEntriesTransactional };
