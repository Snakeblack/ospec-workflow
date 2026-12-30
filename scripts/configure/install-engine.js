"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MANIFEST_FILENAME = ".ospec-workflow-install.json";
const TRANSIENT_FS_CODES = new Set(["EPERM", "EACCES", "EBUSY"]);

// E1.9: a failed mutation names the host to close, not just "the application".
const TARGET_APPS = {
  claude: "Claude Code",
  vscode: "VS Code",
  "github-copilot": "GitHub Copilot CLI",
  opencode: "OpenCode",
  codex: "Codex",
  cursor: "Cursor",
  antigravity: "Antigravity",
};

// Operation ids stay in English for observers and tests; the message reads them
// in Spanish by their first matching keyword.
const OPERATION_LABELS = [
  [/^rollback/, "restaurar"],
  [/^(mkdir|create)/, "crear el directorio"],
  [/^rename/, "renombrar"],
  [/^(copy|snapshot)/, "copiar"],
  [/^write/, "escribir"],
  [/^(remove|rm|prune|cleanup)/, "borrar"],
  [/^chmod/, "cambiar los permisos de"],
  [/^symlink/, "crear el enlace"],
];

function describeOperation(operation) {
  const found = OPERATION_LABELS.find(([pattern]) => pattern.test(String(operation)));
  return found ? found[1] : "modificar";
}

function closeAction(target) {
  const app = TARGET_APPS[target];
  return app
    ? `Cierra ${app} (o el proceso que use esa ruta) y reintenta la instalación.`
    : "Cierra la aplicación o el proceso que use esa ruta y reintenta la instalación.";
}

function sleepSync(milliseconds) {
  if (milliseconds > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

function withTransientFsRetries(operation, options = {}) {
  const maxRetries = Math.min(5, Math.max(0, options.maxRetries ?? 3));
  const retryDelay = Math.max(1, options.retryDelay ?? 10);
  const sleep = options.sleep || sleepSync;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return operation();
    } catch (error) {
      if (!TRANSIENT_FS_CODES.has(error?.code)) throw error;
      if (attempt < maxRetries) {
        sleep(retryDelay * (attempt + 1));
        continue;
      }
      const target = options.target || "installer";
      const operationName = options.operation || "filesystem mutation";
      const targetPath = options.path || error.path || "ruta desconocida";
      const attempts = attempt + 1;
      const enriched = new Error(
        `${target}: no se pudo ${describeOperation(operationName)} ${targetPath} tras ${attempts} ${attempts === 1 ? "intento" : "intentos"} ` +
        `(${error.code}): la ruta está en uso o bloqueada. ${closeAction(target)}`,
        { cause: error },
      );
      enriched.code = error.code;
      enriched.attempts = attempt + 1;
      enriched.operation = operationName;
      enriched.path = targetPath;
      enriched.target = target;
      throw enriched;
    }
  }
}

function mutateFs(operation, targetPath, action, options = {}) {
  return withTransientFsRetries(action, { ...options, operation, path: targetPath });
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

// `canonical` memoizes, for one sync, the paths that exist: the sync creates
// directories between checks, so a missing path is resolved again each time.
function realpathIfExists(targetPath, fsImpl = fs, canonical = null) {
  const resolved = path.resolve(targetPath);
  if (canonical?.has(resolved)) return canonical.get(resolved);
  try {
    const real = fsImpl.realpathSync(resolved);
    canonical?.set(resolved, real);
    return real;
  } catch (error) {
    if (error.code === "ENOENT") {
      const parent = path.dirname(resolved);
      if (parent === resolved) return resolved;
      return path.join(realpathIfExists(parent, fsImpl, canonical), path.basename(resolved));
    }
    throw error;
  }
}

function assertPathSafe(targetRoot, managedPath = targetRoot, fsImpl = fs, canonical = null) {
  const resolvedRoot = path.resolve(targetRoot);
  if (resolvedRoot === path.parse(resolvedRoot).root) {
    throw new Error(`refusing to sync into filesystem root: ${resolvedRoot}`);
  }

  const rootStat = lstatIfExists(resolvedRoot, fsImpl);
  if (rootStat && rootStat.isSymbolicLink()) {
    throw new Error(`refusing symlinked target root: ${resolvedRoot}`);
  }

  const resolvedManaged = path.resolve(managedPath);
  const managedStat = lstatIfExists(resolvedManaged, fsImpl);
  if (managedStat && managedStat.isSymbolicLink()) {
    throw new Error(`refusing symlinked destination path: ${resolvedManaged}`);
  }

  const canonicalRoot = realpathIfExists(resolvedRoot, fsImpl, canonical);
  const parentOfManaged = path.dirname(resolvedManaged);
  const canonicalManagedParent = realpathIfExists(parentOfManaged, fsImpl, canonical);

  if (path.resolve(managedPath) !== resolvedRoot) {
    const relative = path.relative(
      canonicalRoot,
      path.join(canonicalManagedParent, path.basename(resolvedManaged)),
    );
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(`refusing path that escapes target root: ${resolvedManaged}`);
    }
  }
  return canonicalRoot;
}

function filesMatch(source, destination, fsImpl = fs) {
  try {
    return fsImpl.readFileSync(source).equals(fsImpl.readFileSync(destination));
  } catch {
    return false;
  }
}

function createRollbackJournal(targetRoot, fsImpl = fs, retryOptions = {}) {
  const entries = [];
  const captured = new Set();
  const newDirectories = new Set();
  const canonical = new Map();

  return {
    captureDirectory(targetPath) {
      const absolute = path.resolve(targetPath);
      assertPathSafe(targetRoot, absolute, fsImpl, canonical);
      const stat = lstatIfExists(absolute, fsImpl);
      if (!stat) {
        newDirectories.add(absolute);
      } else if (!stat.isDirectory()) {
        throw new Error(`refusing non-directory managed path: ${absolute}`);
      }
    },
    capture(targetPath) {
      const absolute = path.resolve(targetPath);
      if (captured.has(absolute)) return;
      assertPathSafe(targetRoot, absolute, fsImpl, canonical);
      const stat = lstatIfExists(absolute, fsImpl);
      if (stat && !stat.isFile()) {
        throw new Error(`refusing to replace non-file managed path: ${absolute}`);
      }
      entries.push({
        path: absolute,
        existed: Boolean(stat),
        bytes: stat ? fsImpl.readFileSync(absolute) : null,
        mode: stat ? stat.mode : null,
      });
      captured.add(absolute);
    },
    published(file, before, after) {
      entries.push({ path: file, before, after });
    },
    rollback() {
      const failures = [];
      for (const entry of [...entries].reverse()) {
        try {
          if (entry.after) {
            assertPathSafe(targetRoot, entry.path, fsImpl);
            publishSettings(entry.path, entry.after, entry.before?.bytes, { fs: fsImpl, retryOptions });
          } else if (entry.existed) {
            mutateFs("rollback mkdir", path.dirname(entry.path), () => fsImpl.mkdirSync(path.dirname(entry.path), { recursive: true }), retryOptions);
            mutateFs("rollback write", entry.path, () => fsImpl.writeFileSync(entry.path, entry.bytes), retryOptions);
            if (entry.mode !== null) {
              mutateFs("rollback chmod", entry.path, () => fsImpl.chmodSync(entry.path, entry.mode), retryOptions);
            }
          } else {
            mutateFs("rollback remove", entry.path, () => fsImpl.rmSync(entry.path, { force: true }), retryOptions);
          }
        } catch (error) {
          failures.push(`${entry.path}: ${error.message || error}`);
        }
      }

      const candidateDirs = [...newDirectories].sort((a, b) => b.length - a.length);
      for (const dir of candidateDirs) {
        try {
          const stat = lstatIfExists(dir, fsImpl);
          if (stat && stat.isSymbolicLink()) {
            throw new Error("refusing to follow symlink during rollback");
          }
          if (stat && stat.isDirectory() && fsImpl.readdirSync(dir).length === 0) {
            mutateFs("rollback remove directory", dir, () => fsImpl.rmdirSync(dir), retryOptions);
          }
        } catch (error) {
          failures.push(`${dir}: ${error.message || error}`);
        }
      }
      if (failures.length > 0) {
        throw new Error(`rollback incomplete: ${failures.join("; ")}`);
      }
    },
  };
}

function readOwnershipManifest(targetRoot, fsImpl = fs) {
  const manifestPath = path.join(targetRoot, MANIFEST_FILENAME);
  if (!fsImpl.existsSync(manifestPath)) {
    return null;
  }
  const raw = fsImpl.readFileSync(manifestPath, "utf8");
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse installation manifest at ${manifestPath}: ${error.message}`);
  }
}

function writeOwnershipManifest(targetRoot, manifest, fsImpl = fs, journal = null, retryOptions = {}) {
  const manifestPath = path.join(targetRoot, MANIFEST_FILENAME);
  assertPathSafe(targetRoot, manifestPath, fsImpl);
  if (journal) {
    journal.captureDirectory(targetRoot);
    journal.capture(manifestPath);
  }
  mutateFs("mkdir", targetRoot, () => fsImpl.mkdirSync(targetRoot, { recursive: true }), retryOptions);
  const content = JSON.stringify(manifest, null, 2) + "\n";
  mutateFs("write manifest", manifestPath, () => fsImpl.writeFileSync(manifestPath, content, "utf8"), retryOptions);
}

function toPosix(filePath) {
  return filePath ? filePath.split(path.sep).join("/").replace(/\\/g, "/") : "";
}

function pruneStaleFiles(targetRoot, previousManifest, currentFiles, fsImpl = fs, journal = null, retryOptions = {}) {
  if (!previousManifest || !Array.isArray(previousManifest.files)) {
    return { deleted: [] };
  }

  const currentSet = new Set(currentFiles.map((f) => toPosix(f)));
  const previousFiles = previousManifest.files.map((f) => toPosix(f));
  const deleted = [];

  for (const relFile of previousFiles) {
    if (!currentSet.has(relFile)) {
      const fullPath = path.join(targetRoot, relFile);
      try {
        assertPathSafe(targetRoot, fullPath, fsImpl);
        if (fsImpl.existsSync(fullPath)) {
          if (journal) journal.capture(fullPath);
          mutateFs("remove stale file", fullPath, () => fsImpl.rmSync(fullPath, { force: true }), retryOptions);
          deleted.push(toPosix(relFile));

          // Clean up empty directories up to targetRoot
          let parentDir = path.dirname(fullPath);
          const resolvedRoot = path.resolve(targetRoot);
          while (path.resolve(parentDir) !== resolvedRoot && path.resolve(parentDir).startsWith(resolvedRoot)) {
            const entries = fsImpl.readdirSync(parentDir);
            if (entries.length === 0) {
              mutateFs("remove empty directory", parentDir, () => fsImpl.rmdirSync(parentDir), retryOptions);
              parentDir = path.dirname(parentDir);
            } else {
              break;
            }
          }
        }
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw new Error(`Failed to prune stale file ${fullPath}: ${error.message || error}`);
        }
      }
    }
  }

  return { deleted };
}

function safeParseJson(content, filename = "config.json") {
  if (typeof content !== "string" || !content.trim()) {
    return {};
  }
  try {
    return JSON.parse(content);
  } catch (error) {
    throw new Error(`Failed to parse ${filename}: ${error.message}`);
  }
}

function stripJsoncComments(content) {
  const chars = [];
  let inString = false;
  let inSingleLineComment = false;
  let inMultiLineComment = false;
  let isEscaped = false;
  let lastCommaIndex = -1;

  for (let i = 0; i < content.length; i += 1) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (inSingleLineComment) {
      if (char === "\n" || char === "\r") {
        inSingleLineComment = false;
        chars.push(char);
      }
      continue;
    }

    if (inMultiLineComment) {
      if (char === "*" && nextChar === "/") {
        inMultiLineComment = false;
        i += 1;
      }
      continue;
    }

    if (inString) {
      chars.push(char);
      if (isEscaped) {
        isEscaped = false;
      } else if (char === "\\") {
        isEscaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      lastCommaIndex = -1;
      chars.push(char);
      continue;
    }

    if (char === "/" && nextChar === "/") {
      inSingleLineComment = true;
      i += 1;
      continue;
    }

    if (char === "/" && nextChar === "*") {
      inMultiLineComment = true;
      i += 1;
      continue;
    }

    // Outside comments and strings
    if (char === ",") {
      lastCommaIndex = chars.length;
      chars.push(char);
      continue;
    }

    if (char === "}" || char === "]") {
      if (lastCommaIndex !== -1) {
        chars.splice(lastCommaIndex, 1);
        lastCommaIndex = -1;
      }
      chars.push(char);
      continue;
    }

    if (char === " " || char === "\t" || char === "\n" || char === "\r") {
      chars.push(char);
      continue;
    }

    lastCommaIndex = -1;
    chars.push(char);
  }

  return chars.join("");
}

function safeParseJsonc(content, filename = "settings.json") {
  if (typeof content !== "string" || !content.trim()) {
    return {};
  }
  const cleaned = stripJsoncComments(content);
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    throw new Error(`Failed to parse JSONC in ${filename}: ${error.message}`);
  }
}

function readSettingsFile(file, fsImpl = fs) {
  const stat = lstatIfExists(file, fsImpl);
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1) throw new Error(`Archivo de ajustes no seguro: ${file}`);
  return { stat, bytes: fsImpl.readFileSync(file) };
}

function assertUnchanged(file, before, io) {
  const current = readSettingsFile(file, io);
  const fields = ["dev", "ino", "uid", "gid", "mode", "mtimeMs"];
  if (fields.some(key => before?.stat[key] !== current?.stat[key]) ||
      (before && !before.bytes.equals(current.bytes))) {
    throw new Error(`Edición concurrente de ${file}. Se conserva el cambio. Reintenta la instalación.`);
  }
}

// La comparación y la publicación se excluyen entre instaladores. Repetir
// la comprobación en cada intento, nunca el actualizador del usuario.
function publishSettings(file, before, content, { fs: io = fs, journal, retryOptions } = {}) {
  const mutate = (operation, action) => mutateFs(operation, file, action, retryOptions);
  const dir = path.dirname(file);
  journal?.captureDirectory(dir);
  if (!before) mutate("mkdir", () => io.mkdirSync(dir, { recursive: true }));
  const lock = file + ".ospec-lock";
  const stage = content === undefined ? null : mutate("mkdir", () => io.mkdtempSync(file + ".ospec-"));
  const temp = stage && path.join(stage, "new");
  try {
    let after;
    if (temp) {
      mutate("write settings", () => io.writeFileSync(temp, content, { mode: 0o600, flush: true }));
      if (before) {
        const { uid, gid, mode } = before.stat;
        const staged = io.lstatSync(temp);
        if (staged.uid !== uid || staged.gid !== gid) mutate("chown", () => io.chownSync(temp, uid, gid));
        mutate("chmod", () => io.chmodSync(temp, mode & 0o777));
      }
      after = { stat: io.lstatSync(temp), bytes: Buffer.from(content) };
    }

    try {
      mutate("mkdir", () => io.mkdirSync(lock, { mode: 0o700 }));
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      throw new Error(`Escritura concurrente de ${file}. Comprueba el bloqueo ${lock} antes de reintentar.`);
    }
    try {
      mutate(after ? "rename settings" : "rollback remove", () => {
        if (after) assertUnchanged(temp, after, io);
        assertUnchanged(file, before, io);
        if (!after) io.unlinkSync(file);
        else if (!before) io.linkSync(temp, file);
        else io.renameSync(temp, file);
      });
      journal?.published(file, before, after);
    } finally {
      mutate("remove lock", () => io.rmdirSync(lock));
    }
  } finally {
    if (stage) {
      mutate("cleanup", () => io.rmSync(temp, { force: true }));
      mutate("cleanup", () => io.rmdirSync(stage));
    }
  }
}

function mergeJsonFile(filePath, updaterFn, deps = {}, parse = safeParseJson) {
  const before = readSettingsFile(filePath, deps.fs);
  const updated = updaterFn(parse(before?.bytes.toString("utf8"), filePath));
  publishSettings(filePath, before, JSON.stringify(updated, null, 2) + "\n", deps);
  return updated;
}

function mergeJsoncFile(filePath, updaterFn, deps) {
  return mergeJsonFile(filePath, updaterFn, deps, safeParseJsonc);
}

function mergeHooksDoc(existingDoc, generatedDoc, format = "standard") {
  if (!existingDoc || typeof existingDoc !== "object") {
    return generatedDoc;
  }
  if (!generatedDoc || typeof generatedDoc !== "object") {
    return existingDoc;
  }

  if (format === "cursor") {
    const next = { ...existingDoc };
    next.version = generatedDoc.version || existingDoc.version || 1;
    next.hooks = { ...(existingDoc.hooks || {}) };

    const genHooks = generatedDoc.hooks || {};
    // Retired events need the same cleanup as events still generated today.
    const events = new Set([...Object.keys(next.hooks), ...Object.keys(genHooks)]);
    for (const event of events) {
      const genCommandList = genHooks[event] || [];
      const existingList = Array.isArray(next.hooks[event]) ? next.hooks[event] : [];
      // Filter out previous ospec-hooks commands
      const foreignCommands = existingList.filter((entry) => {
        const cmd = typeof entry === "string" ? entry : entry?.command || "";
        return !cmd.includes("ospec-hooks");
      });
      next.hooks[event] = [...foreignCommands, ...genCommandList];
      if (next.hooks[event].length === 0) delete next.hooks[event];
    }
    return next;
  }

  // Standard / Claude / Antigravity format: keyed by hook group name ("ospec-...")
  const next = { ...existingDoc };
  if (format === "antigravity") {
    // Retire the ospec groups a release stopped generating (agy has no
    // PreCompact or SubagentStop); foreign groups stay.
    for (const groupName of Object.keys(next)) {
      if (groupName.startsWith("ospec-") && !Object.hasOwn(generatedDoc, groupName)) delete next[groupName];
    }
  }
  for (const [groupName, groupValue] of Object.entries(generatedDoc)) {
    next[groupName] = groupValue;
  }
  return next;
}

function syncTargetTree(
  sourceDir,
  destDir,
  fsImpl = fs,
  result = { updated: [], unchanged: [], ownedFiles: [] },
  skipNames = new Set(),
  targetRoot = destDir,
  journal = null,
  relPrefix = "",
  retryOptions = {},
  canonical = new Map(),
) {
  assertPathSafe(targetRoot, destDir, fsImpl, canonical);
  if (journal) journal.captureDirectory(destDir);
  mutateFs("mkdir", destDir, () => fsImpl.mkdirSync(destDir, { recursive: true }), retryOptions);

  for (const entry of fsImpl.readdirSync(sourceDir, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) {
      continue;
    }
    const source = path.join(sourceDir, entry.name);
    const destination = path.join(destDir, entry.name);
    const relFile = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      syncTargetTree(source, destination, fsImpl, result, skipNames, targetRoot, journal, relFile, retryOptions, canonical);
    } else if (entry.isFile()) {
      syncTargetFile(source, destination, fsImpl, result, targetRoot, journal, relFile, retryOptions, canonical);
    }
  }
  return result;
}

// One generated file of the tree: owned as `relFile` and copied over the
// destination only when its bytes differ.
function syncTargetFile(
  source,
  destination,
  fsImpl = fs,
  result = { updated: [], unchanged: [], ownedFiles: [] },
  targetRoot = path.dirname(destination),
  journal = null,
  relFile = path.basename(destination),
  retryOptions = {},
  canonical = new Map(),
) {
  assertPathSafe(targetRoot, destination, fsImpl, canonical);
  result.ownedFiles.push(relFile);
  if (filesMatch(source, destination, fsImpl)) {
    result.unchanged.push(destination);
  } else {
    if (journal) journal.capture(destination);
    mutateFs("copy", destination, () => fsImpl.copyFileSync(source, destination), retryOptions);
    result.updated.push(destination);
  }
  return result;
}

module.exports = {
  MANIFEST_FILENAME,
  toPosix,
  lstatIfExists,
  filesMatch,
  assertPathSafe,
  createRollbackJournal,
  readOwnershipManifest,
  writeOwnershipManifest,
  pruneStaleFiles,
  safeParseJson,
  stripJsoncComments,
  safeParseJsonc,
  readSettingsFile,
  publishSettings,
  mergeJsonFile,
  mergeJsoncFile,
  mergeHooksDoc,
  syncTargetFile,
  syncTargetTree,
  withTransientFsRetries,
  mutateFs,
  closeAction,
  TARGET_APPS,
  TRANSIENT_FS_CODES,
};
