"use strict";

// Utilidades compartidas de configuración de OpenCode (E1.121):
// - resolución del directorio global con la precedencia de OpenCode 2.x
//   (OPENCODE_CONFIG_DIR > $XDG_CONFIG_HOME/opencode > ~/.config/opencode)
// - selección del fichero de configuración (opencode.jsonc si existe, si no opencode.json)
// - normalización y fusión V2 de mcp.servers (migrando entradas V1 sin mezclar esquemas)
//   y limpieza del glob relativo roto `instructions/*.md`.

const fs = require("node:fs");
const os = require("node:os");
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
function mergeOpencodeMcpV2(existingMcp, generatedMcp, preferExisting = false) {
  const existing = extractMcpServersV2(existingMcp);
  const generated = extractMcpServersV2(generatedMcp);
  const mergedServers = preferExisting ? { ...generated, ...existing } : { ...existing, ...generated };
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

/**
 * Fusiona un documento `opencode.json`/`opencode.jsonc` existente con el generado:
 * - conserva claves ajenas del usuario y `$schema`
 * - normaliza y fusiona `mcp` en formato V2 (`mcp.servers`)
 * - en modo global retira el glob relativo roto `instructions/*.md`
 * - en modo proyecto conserva las entradas existentes y añade las generadas sin duplicar
 */
function mergeOpencodeConfigDoc(existingDoc, generatedDoc, { mode = "global" } = {}) {
  const existing = isPlainObject(existingDoc) ? existingDoc : {};
  const generated = isPlainObject(generatedDoc) ? generatedDoc : {};
  const next = { ...existing };

  if (typeof next.$schema !== "string" || !next.$schema) {
    next.$schema = (typeof generated.$schema === "string" && generated.$schema) || OPENCODE_SCHEMA;
  }

  const mergedMcp = mergeOpencodeMcpV2(existing.mcp, generated.mcp, mode === "project");
  if (mergedMcp !== undefined) {
    next.mcp = mergedMcp;
  }

  if (mode === "global") {
    if (Array.isArray(existing.instructions)) {
      const cleaned = existing.instructions.filter((entry) => entry !== BROKEN_GLOBAL_INSTRUCTIONS_GLOB);
      if (cleaned.length > 0) {
        next.instructions = cleaned;
      } else {
        delete next.instructions;
      }
    }
  } else if (mode === "project") {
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

module.exports = {
  BROKEN_GLOBAL_INSTRUCTIONS_GLOB,
  OPENCODE_SCHEMA,
  extractMcpServersV2,
  mergeOpencodeConfigDoc,
  mergeOpencodeMcpV2,
  normalizeMcpServerV2,
  opencodeConfigDir,
  opencodeConfigFile,
};
