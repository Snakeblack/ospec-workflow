"use strict";

// Saved user agent profiles (E1.171, ADR 0019). Lives beside models.yaml in
// `~/.config/ospec/profiles.yaml` (or `%APPDATA%\ospec\profiles.yaml`), never
// touching models.yaml so older ospec versions keep reading it. Each profile
// sets per-role floors (explorer, worker, reviewers) for model and effort
// (low, medium, high, xhigh; never max) or leaves them inferred. The reserved
// profile `inferido` is always available, is the default, and cannot be edited
// or deleted.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  compareEntriesWithList,
  listHostModels,
  modelVocabulary,
  normalizeModel,
} = require("./model-vocabulary.js");

const INFERRED_PROFILE = "inferido";
const PROFILE_ROLES = Object.freeze(["explorer", "worker", "reviewers"]);
const PROFILE_EFFORTS = Object.freeze(["low", "medium", "high", "xhigh"]);
const PROFILE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PROFILE_NAME_MAX = 32;
const MODEL_NAME = /^[^\u0000-\u001f\u007f]{1,200}$/;

const REVIEWER_AGENTS = new Set([
  "review-change",
  "review-correction",
  "review-trust",
  "review-runtime",
  "review-evolution",
  "review-efficiency",
]);

const FILE_HEADER = [
  "# ospec: perfiles de agentes por rol (explorer, worker, reviewers).",
  "# Lo escriben `--profile <nombre>` y el TUI del instalador; «inferido» es el valor por defecto.",
];

function roleForAgent(agentName) {
  if (agentName === "idd-explorer") return "explorer";
  if (agentName === "idd-worker") return "worker";
  if (REVIEWER_AGENTS.has(agentName)) return "reviewers";
  return null;
}

function isProfileName(value) {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= PROFILE_NAME_MAX &&
    value !== INFERRED_PROFILE &&
    PROFILE_NAME.test(value)
  );
}

function isProfileEffort(value) {
  return typeof value === "string" && PROFILE_EFFORTS.includes(value);
}

function isModelName(value) {
  return typeof value === "string" && MODEL_NAME.test(value);
}

function userProfilesPath({ env = process.env, platform = process.platform, homedir = os.homedir } = {}) {
  if (env.OSPEC_PROFILES_FILE) return env.OSPEC_PROFILES_FILE;
  if (platform === "win32") {
    const appData = env.APPDATA && path.win32.isAbsolute(env.APPDATA) ? env.APPDATA : path.win32.join(homedir(), "AppData", "Roaming");
    return path.win32.join(appData, "ospec", "profiles.yaml");
  }
  const xdg = env.XDG_CONFIG_HOME && path.posix.isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : path.posix.join(homedir(), ".config");
  return path.posix.join(xdg, "ospec", "profiles.yaml");
}

function parseScalar(raw, fail) {
  if (raw.startsWith('"')) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed !== "string") fail("invalid quoted string");
      return parsed;
    } catch {
      fail("invalid quoted string");
    }
  }
  return raw;
}

function normalizeRoleEntry(role, rawEntry) {
  if (rawEntry === undefined || rawEntry === null) return {};
  if (typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
    throw new Error(`configuración no válida para el rol "${role}"`);
  }
  const unknownKeys = Object.keys(rawEntry).filter((key) => key !== "model" && key !== "effort");
  if (unknownKeys.length) throw new Error(`clave desconocida para ${role}: ${unknownKeys.join(", ")}`);
  const entry = {};
  if (rawEntry.model !== undefined && rawEntry.model !== null) {
    if (typeof rawEntry.model !== "string") throw new Error(`modelo no válido para ${role}: una línea de 1 a 200 caracteres`);
    const trimmed = rawEntry.model.trim();
    if (trimmed && trimmed !== INFERRED_PROFILE) {
      if (!isModelName(trimmed)) throw new Error(`modelo no válido para ${role}: una línea de 1 a 200 caracteres`);
      entry.model = trimmed;
    }
  }
  if (rawEntry.effort !== undefined && rawEntry.effort !== null) {
    if (typeof rawEntry.effort !== "string") throw new Error(`effort no válido para ${role}: usa ${PROFILE_EFFORTS.join(", ")} o ${INFERRED_PROFILE}`);
    const trimmed = rawEntry.effort.trim();
    if (trimmed && trimmed !== INFERRED_PROFILE) {
      if (!isProfileEffort(trimmed)) {
        throw new Error(`effort no válido para ${role} ("${trimmed}"): usa ${PROFILE_EFFORTS.join(", ")} o ${INFERRED_PROFILE} (nunca max)`);
      }
      entry.effort = trimmed;
    }
  }
  return entry;
}

function normalizeProfileRoles(roles) {
  if (roles === undefined || roles === null) return {};
  if (typeof roles !== "object" || Array.isArray(roles)) {
    throw new Error("los roles del perfil deben ser un objeto");
  }
  const unknownRoles = Object.keys(roles).filter((role) => !PROFILE_ROLES.includes(role));
  if (unknownRoles.length) throw new Error(`rol desconocido: ${unknownRoles.join(", ")}`);
  const out = {};
  for (const role of PROFILE_ROLES) {
    if (!Object.prototype.hasOwnProperty.call(roles, role)) continue;
    const entry = normalizeRoleEntry(role, roles[role]);
    if (entry.model || entry.effort) out[role] = entry;
  }
  return out;
}

// Strict YAML parser for profiles.yaml: top-level `active` and `profiles`,
// then profile name (2 spaces), role (4 spaces), model/effort (6 spaces).
function parseUserProfiles(text) {
  let active = null;
  let inProfiles = false;
  let seenProfiles = false;
  const profiles = {};
  let currentProfile = null;
  let currentRole = null;

  for (const [index, line] of String(text).split(/\r?\n/).entries()) {
    const fail = (reason) => { throw new Error(`line ${index + 1}: ${reason}`); };
    if (!line.trim() || /^\s*#/.test(line)) continue;

    const activeMatch = line.match(/^active:\s*(.*?)\s*$/);
    if (activeMatch) {
      if (active !== null) fail('duplicate "active" key');
      const value = parseScalar(activeMatch[1], fail).trim();
      if (!value) fail('empty "active" profile');
      if (value !== INFERRED_PROFILE && !isProfileName(value)) fail(`invalid active profile "${value}"`);
      active = value;
      inProfiles = false;
      currentProfile = null;
      currentRole = null;
      continue;
    }

    if (/^profiles:\s*$/.test(line)) {
      if (seenProfiles) fail('duplicate "profiles" section');
      seenProfiles = true;
      inProfiles = true;
      currentProfile = null;
      currentRole = null;
      continue;
    }

    const profileMatch = line.match(/^ {2}([a-z0-9-]+):\s*$/);
    if (profileMatch) {
      if (!inProfiles) fail("a profile needs `profiles:` above it");
      const name = profileMatch[1];
      if (name === INFERRED_PROFILE) fail(`profile "${INFERRED_PROFILE}" is reserved`);
      if (!isProfileName(name)) fail(`invalid profile name "${name}"`);
      if (Object.prototype.hasOwnProperty.call(profiles, name)) fail(`duplicate profile "${name}"`);
      profiles[name] = {};
      currentProfile = name;
      currentRole = null;
      continue;
    }

    const roleMatch = line.match(/^ {4}([a-z]+):\s*$/);
    if (roleMatch) {
      if (!currentProfile) fail("a role needs its profile above it");
      const role = roleMatch[1];
      if (!PROFILE_ROLES.includes(role)) fail(`unknown role "${role}"`);
      if (Object.prototype.hasOwnProperty.call(profiles[currentProfile], role)) fail(`duplicate role "${role}" for ${currentProfile}`);
      profiles[currentProfile][role] = {};
      currentRole = role;
      continue;
    }

    const fieldMatch = line.match(/^ {6}(model|effort):\s*(.*?)\s*$/);
    if (fieldMatch) {
      if (!currentProfile || !currentRole) fail("a field needs its role above it");
      const [, key, raw] = fieldMatch;
      const target = profiles[currentProfile][currentRole];
      if (Object.prototype.hasOwnProperty.call(target, key)) fail(`duplicate ${key} for ${currentProfile}.${currentRole}`);
      const value = parseScalar(raw, fail).trim();
      if (!value || value === INFERRED_PROFILE) continue;
      if (key === "model") {
        if (!isModelName(value)) fail(`invalid model for ${currentProfile}.${currentRole}`);
        target.model = value;
      } else {
        if (!isProfileEffort(value)) fail(`invalid effort "${value}" for ${currentProfile}.${currentRole}`);
        target.effort = value;
      }
      continue;
    }

    fail("expected `active: <name>`, `profiles:`, `  <profile>:`, `    <role>:` or `      <model|effort>: <value>`");
  }

  for (const name of Object.keys(profiles)) {
    for (const role of Object.keys(profiles[name])) {
      if (!profiles[name][role].model && !profiles[name][role].effort) delete profiles[name][role];
    }
  }

  const resolvedActive = active || INFERRED_PROFILE;
  if (resolvedActive !== INFERRED_PROFILE && !Object.prototype.hasOwnProperty.call(profiles, resolvedActive)) {
    throw new Error(`active profile "${resolvedActive}" is not defined under profiles`);
  }

  return { active: resolvedActive, profiles };
}

function formatUserProfiles({ active = INFERRED_PROFILE, profiles = {} } = {}) {
  const lines = [...FILE_HEADER, `active: ${active}`];
  const names = Object.keys(profiles).sort();
  if (names.length) {
    lines.push("profiles:");
    for (const name of names) {
      lines.push(`  ${name}:`);
      const roles = profiles[name] || {};
      for (const role of PROFILE_ROLES) {
        const entry = roles[role];
        if (!entry || (!entry.model && !entry.effort)) continue;
        lines.push(`    ${role}:`);
        if (entry.model) lines.push(`      model: ${JSON.stringify(entry.model)}`);
        if (entry.effort) lines.push(`      effort: ${entry.effort}`);
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

function readUserProfiles({ fs: fsImpl = fs, ...pathOptions } = {}) {
  const file = userProfilesPath(pathOptions);
  let text;
  try {
    text = fsImpl.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { file, active: INFERRED_PROFILE, profiles: {}, exists: false, warning: null, doctorWarning: null };
    return {
      file,
      active: INFERRED_PROFILE,
      profiles: {},
      exists: true,
      warning: `no se pudo leer ${file} (${error.message}): se usa el perfil ${INFERRED_PROFILE}`,
      doctorWarning: `could not read ${file} (${error.message}): falling back to ${INFERRED_PROFILE}`,
    };
  }
  try {
    const parsed = parseUserProfiles(text);
    return { file, active: parsed.active, profiles: parsed.profiles, exists: true, warning: null, doctorWarning: null };
  } catch (error) {
    return {
      file,
      active: INFERRED_PROFILE,
      profiles: {},
      exists: true,
      warning: `se ignora ${file} (${error.message}): se usa el perfil ${INFERRED_PROFILE}`,
      doctorWarning: `ignoring ${file} (${error.message}): falling back to ${INFERRED_PROFILE}`,
    };
  }
}

function writeProfilesAtomic(file, data, fsImpl) {
  fsImpl.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fsImpl.writeFileSync(temp, formatUserProfiles(data), "utf8");
  fsImpl.renameSync(temp, file);
}

function saveUserProfile(name, roles, { activate = false, fs: fsImpl = fs, ...pathOptions } = {}) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (trimmed === INFERRED_PROFILE) {
    throw new Error(`el perfil "${INFERRED_PROFILE}" es reservado y no se puede editar`);
  }
  if (!isProfileName(trimmed)) {
    throw new Error(`nombre de perfil no válido "${trimmed}": usa kebab-case en minúsculas de 1 a ${PROFILE_NAME_MAX} caracteres (a-z, 0-9, -)`);
  }
  const normalizedRoles = normalizeProfileRoles(roles);
  const current = readUserProfiles({ fs: fsImpl, ...pathOptions });
  if (current.warning) {
    throw new Error(`no se guarda el perfil: corrige o borra antes ${current.file} (${current.warning})`);
  }
  const profiles = structuredClone(current.profiles);
  profiles[trimmed] = normalizedRoles;
  const active = activate ? trimmed : current.active;
  writeProfilesAtomic(current.file, { active, profiles }, fsImpl);
  return { file: current.file, active, profiles };
}

function setActiveProfile(name, { fs: fsImpl = fs, ...pathOptions } = {}) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  const current = readUserProfiles({ fs: fsImpl, ...pathOptions });
  if (current.warning) {
    throw new Error(`no se cambia el perfil activo: corrige o borra antes ${current.file} (${current.warning})`);
  }
  if (trimmed !== INFERRED_PROFILE && !Object.prototype.hasOwnProperty.call(current.profiles, trimmed)) {
    const available = [INFERRED_PROFILE, ...Object.keys(current.profiles).sort()].join(", ");
    throw new Error(`perfil desconocido "${trimmed}": disponibles: ${available}`);
  }
  if (trimmed === INFERRED_PROFILE && !current.exists) {
    return { file: current.file, active: INFERRED_PROFILE, profiles: {} };
  }
  writeProfilesAtomic(current.file, { active: trimmed, profiles: current.profiles }, fsImpl);
  return { file: current.file, active: trimmed, profiles: current.profiles };
}

function deleteUserProfile(name, { fs: fsImpl = fs, ...pathOptions } = {}) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (trimmed === INFERRED_PROFILE) {
    throw new Error(`el perfil "${INFERRED_PROFILE}" es reservado y no se puede borrar`);
  }
  const current = readUserProfiles({ fs: fsImpl, ...pathOptions });
  if (current.warning) {
    throw new Error(`no se borra el perfil: corrige o borra antes ${current.file} (${current.warning})`);
  }
  if (!Object.prototype.hasOwnProperty.call(current.profiles, trimmed)) {
    throw new Error(`perfil desconocido "${trimmed}"`);
  }
  const profiles = structuredClone(current.profiles);
  delete profiles[trimmed];
  const active = current.active === trimmed ? INFERRED_PROFILE : current.active;
  writeProfilesAtomic(current.file, { active, profiles }, fsImpl);
  return { file: current.file, active, profiles };
}

// Active profile floor for a single agent at runtime (`ospec next` / `ospec review`).
// Returns null when the active profile is `inferido` or does not fix that role.
function activeRoleOverride(agentName, profileData) {
  if (!profileData || !profileData.active || profileData.active === INFERRED_PROFILE) return null;
  const role = roleForAgent(agentName);
  if (!role) return null;
  const entry = profileData.profiles?.[profileData.active]?.[role];
  if (!entry || (!entry.model && !entry.effort)) return null;
  return {
    name: profileData.active,
    role,
    ...(entry.model ? { model: entry.model } : {}),
    ...(entry.effort ? { effort: entry.effort } : {}),
  };
}

// Extracts `--profile <name>` or `--profile=<name>` from an installer's argv.
function parseProfileFlag(argv) {
  const rest = [];
  let requested = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--profile") {
      const value = argv[i + 1];
      i += 1;
      if (value === undefined || !value.trim()) {
        return { argv: rest, profile: null, error: `--profile necesita un nombre de perfil (o ${INFERRED_PROFILE})` };
      }
      requested = value.trim();
    } else if (arg.startsWith("--profile=")) {
      const value = arg.slice("--profile=".length).trim();
      if (!value) {
        return { argv: rest, profile: null, error: `--profile necesita un nombre de perfil (o ${INFERRED_PROFILE})` };
      }
      requested = value;
    } else {
      rest.push(arg);
    }
  }
  return { argv: rest, profile: requested, error: null };
}

function unlistedProfileNotice(host, { role, model, profile }) {
  const { list } = modelVocabulary(host);
  const command = list ? [list.bin, ...list.args].join(" ") : host;
  return `\`${command}\` no lista ${model} (perfil ${profile}, rol ${role}): los agentes de ese rol usan el modelo de la sesión. Cámbialo en npm run setup:tui o usa --profile ${INFERRED_PROFILE}.`;
}

function unsupportedEffortNotice(host, app, { profile, roles }) {
  return `${app} no tiene campo de effort en la definición del agente: el effort del perfil ${profile} (${roles.join(", ")}) no se escribe al instalar y hereda el del host.`;
}

// Prepares the active profile for an installer run: validates and persists
// `--profile <name>` (unless dry-run), normalizes models for the host, removes
// models the host does not list (E1.156), and flags unsupported effort fields.
function prepareUserProfile(argv, host, { persist = true, listing, ...options } = {}) {
  const flag = parseProfileFlag(argv);
  const current = readUserProfiles(options);
  const result = {
    argv: flag.argv,
    name: current.active,
    file: current.file,
    saved: null,
    warning: current.warning,
    doctorWarning: current.doctorWarning,
    roles: {},
    agentProfile: undefined,
    unlisted: [],
    unsupportedEffort: [],
    error: flag.error,
  };
  if (flag.error) return result;

  let active = current.active;
  let profiles = current.profiles;
  if (flag.profile !== null) {
    if (current.warning) {
      result.error = `no se cambia el perfil activo: corrige o borra antes ${current.file} (${current.warning})`;
      return result;
    }
    if (flag.profile !== INFERRED_PROFILE && !Object.prototype.hasOwnProperty.call(profiles, flag.profile)) {
      const available = [INFERRED_PROFILE, ...Object.keys(profiles).sort()].join(", ");
      result.error = `perfil desconocido "${flag.profile}": disponibles: ${available}`;
      return result;
    }
    active = flag.profile;
    if (persist) {
      try {
        const written = setActiveProfile(active, options);
        result.saved = written.file;
      } catch (error) {
        result.error = error.message;
        return result;
      }
    }
  }

  result.name = active;
  if (active === INFERRED_PROFILE) return result;

  const rawRoles = profiles[active] || {};
  const normalized = {};
  const modelEntries = [];
  const effortField = modelVocabulary(host).agentEffortField;
  for (const role of PROFILE_ROLES) {
    const entry = rawRoles[role];
    if (!entry) continue;
    const roleOut = {};
    if (entry.model) {
      roleOut.model = normalizeModel(host, entry.model);
      modelEntries.push([role, roleOut.model]);
    }
    if (entry.effort) {
      if (effortField) roleOut.effort = entry.effort;
      else result.unsupportedEffort.push(role);
    }
    if (roleOut.model || roleOut.effort) normalized[role] = roleOut;
  }

  result.roles = structuredClone(rawRoles);
  if (modelEntries.length) {
    const resolvedListing = listing !== undefined ? listing : listHostModels(host, options);
    if (resolvedListing?.models) {
      const missing = compareEntriesWithList(host, modelEntries, resolvedListing.models)
        .filter((entry) => entry.judged && !entry.listed)
        .map(({ key: role, model }) => ({ role, model, profile: active }));
      result.unlisted = missing;
      for (const { role } of missing) {
        if (normalized[role]) {
          delete normalized[role].model;
          if (!normalized[role].effort) delete normalized[role];
        }
      }
    }
  }

  if (Object.keys(normalized).length) result.agentProfile = normalized;
  return result;
}

module.exports = {
  INFERRED_PROFILE,
  PROFILE_EFFORTS,
  PROFILE_NAME_MAX,
  PROFILE_ROLES,
  activeRoleOverride,
  deleteUserProfile,
  formatUserProfiles,
  isModelName,
  isProfileEffort,
  isProfileName,
  normalizeProfileRoles,
  parseProfileFlag,
  parseUserProfiles,
  prepareUserProfile,
  readUserProfiles,
  roleForAgent,
  saveUserProfile,
  setActiveProfile,
  unlistedProfileNotice,
  unsupportedEffortNotice,
  userProfilesPath,
};
