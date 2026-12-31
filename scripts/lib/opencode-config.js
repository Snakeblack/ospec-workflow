"use strict";

// Utilidades compartidas de configuración de OpenCode (E1.121):
// - resolución del directorio global con la precedencia de OpenCode 2.x
//   (OPENCODE_CONFIG_DIR > $XDG_CONFIG_HOME/opencode > ~/.config/opencode)
// - selección del fichero de configuración (opencode.jsonc si existe, si no opencode.json)
// - normalización y fusión V2 de mcp.servers (migrando entradas V1 sin mezclar esquemas)
//   y limpieza del glob relativo roto `instructions/*.md`.

const fs = require("node:fs");
const os = require("node:os");
const { createHash } = require("node:crypto");
const path = require("node:path");

const OPENCODE_SCHEMA = "https://opencode.ai/config.json";
const BROKEN_GLOBAL_INSTRUCTIONS_GLOB = "instructions/*.md";

function trimmedEnv(env, name) {
  const raw = env && env[name];
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * Directorio global de configuración de OpenCode.
 * Precedencia verificada en OpenCode 2.x (`opencode debug paths`):
 *   1. OPENCODE_CONFIG_DIR (resuelto contra cwd si es relativo)
 *   2. $XDG_CONFIG_HOME/opencode (solo si XDG_CONFIG_HOME es absoluto)
 *   3. ~/.config/opencode
 */
function opencodeConfigDir({ homedir = os.homedir, env = process.env, cwd = process.cwd() } = {}) {
  const override = trimmedEnv(env, "OPENCODE_CONFIG_DIR");
  if (override) {
    return path.resolve(cwd, override);
  }
  const xdg = trimmedEnv(env, "XDG_CONFIG_HOME");
  if (xdg && path.isAbsolute(xdg)) {
    return path.join(xdg, "opencode");
  }
  return path.join(homedir(), ".config", "opencode");
}

/**
 * Fichero de configuración activo en `dir`: `opencode.jsonc` si existe, y en caso
 * contrario `opencode.json`.
 */
function opencodeConfigFile(dir, fsImpl = fs) {
  const jsoncPath = path.join(dir, "opencode.jsonc");
  try {
    if (fsImpl.existsSync(jsoncPath)) {
      return { file: jsoncPath, filename: "opencode.jsonc", isJsonc: true };
    }
  } catch {
    // Continúa con opencode.json.
  }
  return { file: path.join(dir, "opencode.json"), filename: "opencode.json", isJsonc: false };
}

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/** Convierte una definición MCP V1 o V2 al formato V2 (sin `enabled`, con `disabled: true` si estaba desactivado). */
function normalizeMcpServerV2(server) {
  if (!isPlainObject(server)) return server;
  const next = { ...server };
  if (Object.hasOwn(next, "enabled")) {
    if (next.enabled === false && next.disabled === undefined) {
      next.disabled = true;
    }
    delete next.enabled;
  }
  return next;
}

/** Extrae el mapa de servidores MCP desde un bloque `mcp` V1 o V2 y normaliza cada entrada a V2. */
function extractMcpServersV2(mcp) {
  const servers = Object.create(null);
  if (!isPlainObject(mcp)) return servers;
  for (const [key, value] of Object.entries(mcp)) {
    if (key === "servers" || key === "timeout") continue;
    if (isPlainObject(value)) {
      servers[key] = normalizeMcpServerV2(value);
    }
  }
  if (isPlainObject(mcp.servers)) {
    for (const [key, value] of Object.entries(mcp.servers)) {
      servers[key] = normalizeMcpServerV2(value);
    }
  }
  return servers;
}

/**
 * Fusiona la sección `mcp` existente con la generada en formato V2 (`mcp.servers`),
 * migrando cualquier entrada V1 del documento previo para no mezclar esquemas.
 */
function mergeOpencodeMcpV2(existingMcp, generatedMcp, { mode, previous, receipt, owned, stderr } = {}) {
  const existing = extractMcpServersV2(existingMcp);
  const generated = extractMcpServersV2(generatedMcp);
  const fingerprint = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  // The original global V1 pin predates receipts. Migrate only the exact
  // shipped pair, without claiming ownership for future updates or removals.
  const equal = require("node:util").isDeepStrictEqual;
  const pin = version => ({ type: "local", command: ["uvx", "markitdown-mcp@0.0.1a" + version] });
  if (mode === "global" && !existingMcp?.servers && equal(existingMcp?.markitdown, { ...pin(4), enabled: true }) &&
      equal(generated.markitdown, pin(7))) {
    existing.markitdown = generated.markitdown;
    delete generated.markitdown;
  }
  // Only unchanged V2 definitions from this file can be replaced or retired.
  for (const [name, server] of Object.entries(existingMcp?.servers ?? {})) {
    const hash = fingerprint(server);
    if (previous?.servers?.[name] === hash && receipt?.servers?.[name] === hash) delete existing[name];
  }
  for (const [name, server] of Object.entries(generated)) {
    if (Object.hasOwn(existing, name)) stderr?.write(`aviso: se conserva el MCP del usuario ${name}.\n`);
    else if (owned) owned.servers[name] = fingerprint(server);
  }
  const mergedServers = { ...generated, ...existing };
  const timeout = isPlainObject(existingMcp) && existingMcp.timeout !== undefined
    ? existingMcp.timeout
    : isPlainObject(generatedMcp) && generatedMcp.timeout !== undefined
      ? generatedMcp.timeout
      : undefined;

  const hasServers = Object.keys(mergedServers).length > 0;
  if (!hasServers && timeout === undefined) return undefined;

  const next = {};
  if (timeout !== undefined) next.timeout = timeout;
  if (hasServers) next.servers = mergedServers;
  return next;
}

function cleanGlobalInstructions(doc) {
  if (!Array.isArray(doc.instructions) || !doc.instructions.includes(BROKEN_GLOBAL_INSTRUCTIONS_GLOB)) return doc;
  const next = { ...doc, instructions: doc.instructions.filter(v => v !== BROKEN_GLOBAL_INSTRUCTIONS_GLOB) };
  if (!next.instructions.length) delete next.instructions;
  return next;
}

/**
 * Fusiona un documento `opencode.json`/`opencode.jsonc` existente con el generado:
 * - conserva claves ajenas del usuario y `$schema`
 * - normaliza y fusiona `mcp` en formato V2 (`mcp.servers`)
 * - en modo global retira el glob relativo roto `instructions/*.md`
 * - en modo proyecto conserva las entradas existentes y añade las generadas sin duplicar
 */
function mergeOpencodeConfigDoc(existingDoc, generatedDoc, { mode = "global", ...ownership } = {}) {
  const existing = isPlainObject(existingDoc) ? existingDoc : {};
  const generated = isPlainObject(generatedDoc) ? generatedDoc : {};
  const next = { ...existing };

  if (typeof next.$schema !== "string" || !next.$schema) {
    next.$schema = (typeof generated.$schema === "string" && generated.$schema) || OPENCODE_SCHEMA;
  }

  const mergedMcp = mergeOpencodeMcpV2(existing.mcp, generated.mcp, { mode, ...ownership });
  if (mergedMcp !== undefined) {
    next.mcp = mergedMcp;
  } else if (Object.keys(existing.mcp?.servers ?? {}).length) {
    delete next.mcp;
  }

  if (mode === "global") return cleanGlobalInstructions(next);
  if (mode === "project") {
    const existingList = Array.isArray(existing.instructions) ? [...existing.instructions] : [];
    const generatedList = Array.isArray(generated.instructions) ? generated.instructions : [];
    for (const entry of generatedList) {
      if (!existingList.includes(entry)) {
        existingList.push(entry);
      }
    }
    if (existingList.length > 0) {
      next.instructions = existingList;
    }
  }

  return next;
}

// Also embedded in the standalone plugin. Project skills live under
// .opencode, but its runtime lives at the repository root.
function opencodeHook(dir, subcommand, extension, paths, exists, federated = false) {
  const config = paths.dirname(dir);
  const project = paths.basename(config) === ".opencode" && !exists(paths.join(config, "scripts", "ospec.js"));
  const root = project ? paths.dirname(config) : config;
  const binary = paths.join(root, "release", "dist", "ospec-hooks" + extension);
  const node = subcommand === "subagent-stop" || (federated && ["session-start", "pre-compact", "stop"].includes(subcommand));
  return !node && exists(binary) ? binary : paths.join(root, "scripts", "hooks", subcommand + ".js");
}

// Bind the fallback to this release, not to a replaceable project manifest.
// Hash each relative name and LF-normalized source in hookFiles traversal order.
function nativeReceipt(root, io, home) {
  const real = io.realpathSync(root);
  const id = createHash("sha256").update(real).digest("hex");
  const cache = path.join(io.realpathSync(home), ".cache");
  const dir = path.join(cache, "ospec-workflow");
  const relative = path.relative(real, dir);
  if (!path.isAbsolute(relative) && !relative.startsWith(".." + path.sep)) throw new Error("Registro dentro del destino");
  for (const folder of [cache, dir]) {
    const stat = io.lstatSync(folder, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw new Error("Registro desviado");
  }
  return path.join(dir, "opencode-" + id + ".json");
}

function usableHook(file, io, home = os.homedir()) {
  try {
    const root = path.resolve(file, "../../..");
    if (!file.endsWith(".js")) {
      const proof = nativeReceipt(root, io, home);
      const record = io.lstatSync(proof);
      if (!record.isFile() || record.nlink !== 1 || record.size > 1024 * 1024 ||
          !io.lstatSync(path.join(root, "release")).isDirectory() ||
          !io.lstatSync(path.join(root, "release/dist")).isDirectory()) return false;
      const stat = io.lstatSync(file);
      if (!stat.isFile() || stat.nlink !== 1 || !stat.size || stat.size > 64 * 1024 * 1024) return false;
      const expected = JSON.parse(io.readFileSync(proof, "utf8"))["release/dist/" + path.basename(file)];
      return typeof expected === "string" && createHash("sha256").update(io.readFileSync(file)).digest("hex") === expected;
    }
    const hash = createHash("sha256");
    hookFiles(root, io, null, hash);
    return hash.digest("hex") === "9526343a9dafc6dc6ff9dc9b4dc726f508ac332529a47a209bdb2a48d5fb1a34";
  } catch { return false; }
}

// Traverse the same literal imports as configure, without loading project code.
function hookFiles(root, io, generated, hash) {
  const files = new Set(["pre-tool-use", "post-tool-use", "stop", "session-start", "pre-compact", "subagent-stop"].map(n => "scripts/hooks/" + n + ".js"));
  const dirs = new Set();
  let bytes = 0, refs = 0;
  for (const file of files) {
    const fail = () => { throw new Error("Dependencia ausente del hook: " + file); };
    if (file.startsWith("../") || (generated && !generated.has(file))) fail();
    const absolute = path.join(root, file);
    try {
      for (let dir = path.dirname(absolute); dir !== root && !dirs.has(dir); dir = path.dirname(dir)) {
        if (dir === path.dirname(dir) || !io.lstatSync(dir).isDirectory()) fail();
        dirs.add(dir);
      }
      const stat = io.lstatSync(absolute);
      if (!stat.isFile() || !stat.size || stat.size > 1024 * 1024 || (bytes += stat.size) > 8388608) fail();
      const fd = io.openSync(absolute, io.constants.O_RDONLY | (io.constants.O_NONBLOCK || 0) | (io.constants.O_NOFOLLOW || 0));
      const data = Buffer.alloc(stat.size);
      try {
        if (!io.fstatSync(fd).isFile() || io.readSync(fd, data, 0, stat.size, 0) !== stat.size) fail();
      } finally { io.closeSync(fd); }
      const source = data.toString("utf8").replace(/\r\n/g, "\n");
      if (hash) hash.update(JSON.stringify([file, source]));
      if (!file.endsWith(".js")) continue;
      for (const [, ref] of source.matchAll(/\brequire\(\s*["'](\.[^"']+)["']\s*\)/g)) {
        if (++refs > 4096 || ref.length > 512 || /[\\:]/.test(ref)) fail();
        files.add(path.posix.join(path.posix.dirname(file), /\.(js|json)$/.test(ref) ? ref : ref + ".js"));
        if (files.size > 192) fail();
      }
    } catch { fail(); }
  }
  return files;
}

// OpenCode can be a standalone executable, so its execPath need not be Node.
// An absolute executable avoids searching the workspace first on Windows.
function hookNode(env, paths, exists) {
  const key = Object.keys(env).find((key) => key.toUpperCase() === "PATH");
  return (env[key] || "").split(paths.delimiter).filter((dir) => paths.isAbsolute(dir))
    .map((dir) => paths.join(dir, paths.sep === "/" ? "node" : "node.exe")).find(exists);
}

module.exports = {
  opencodeHook,
  nativeReceipt,
  usableHook,
  hookFiles,
  hookNode,
  BROKEN_GLOBAL_INSTRUCTIONS_GLOB,
  OPENCODE_SCHEMA,
  cleanGlobalInstructions,
  extractMcpServersV2,
  mergeOpencodeConfigDoc,
  mergeOpencodeMcpV2,
  normalizeMcpServerV2,
  opencodeConfigDir,
  opencodeConfigFile,
};
