"use strict";

// Resolve an agent's model per target from the `models` config (agent -> tier
// in models.yaml) and the user's tier -> model assignment for that target
// (`userModels`, from scripts/lib/user-models.js). Pure and fail-soft: any gap
// yields OMIT so the generator simply writes no `model:` key (host inherits).
//
// ospec ships no model names (E4.12): a tier entry in models.yaml carries only
// what does not age, Claude's aliases and Codex's reasoning effort. This module
// validates structural invariants (complete SDD roster and known tiers) and
// never re-asserts configurable agent, model, or reasoning-effort choices.
// The `session` tier has no alias on any target: without a user model its
// agents inherit, and that is its intended state, not a missing assignment.
// What each host takes as a model lives in model-vocabulary.js (E1.156): a
// user's model the host cannot take is left out, never rejected.

const { KNOWN_TIERS, SESSION_TIER, modelVocabulary, writableModel } = require("./model-vocabulary.js");
const { PROFILE_EFFORTS, PROFILE_ROLES, roleForAgent } = require("./user-profiles.js");

const OMIT = Symbol("model-omit");
const INHERIT = "inherit";
const REQUIRED_QUALITY_REVIEW_AGENTS = [
  "review-change",
  "review-correction",
  "review-trust",
  "review-runtime",
  "review-evolution",
  "review-efficiency",
];
const REQUIRED_SDD_AGENTS = [
  "sdd-apply",
  "sdd-archive",
  "sdd-baseline",
  "sdd-clarify",
  "sdd-design",
  "handbook",
  "sdd-explore",
  "foundation",
  "sdd-init",
  "sdd-onboard",
  "sdd-orchestrator",
  "sdd-propose",
  "sdd-reconcile",
  "sdd-spec",
  "sdd-tasks",
  "sdd-verify",
  "sdd-workspace",
];
function sddAgentsByTier(agents) {
  const partition = Object.fromEntries(KNOWN_TIERS.map(tier => [tier, []]));
  const source = agents && typeof agents === "object" ? agents : {};
  for (const agent of REQUIRED_SDD_AGENTS) {
    const tier = source[agent];
    if (KNOWN_TIERS.includes(tier)) partition[tier].push(agent);
  }
  return partition;
}

function resolveTierModel(base, assigned, target) {
  if (typeof assigned === "string" && assigned.trim()) {
    const model = writableModel(target, assigned);
    if (model === null) return OMIT;
    // The user's model keeps the tier's settings that are not a model name
    // (Codex's reasoning effort).
    return base && typeof base === "object" && !Array.isArray(base) ? { ...base, model } : model;
  }

  if (base === undefined || base === null || base === INHERIT) {
    return OMIT;
  }

  // Settings without a model belong to a model the user has not assigned.
  if (typeof base === "object" && !Array.isArray(base) && !base.model) {
    return OMIT;
  }

  return base;
}

function resolveModel(agentName, target, models) {
  if (!models || typeof models !== "object") {
    return OMIT;
  }

  const agents = models.agents || {};
  const tier = agents[agentName] || agents._default;

  if (!tier) {
    return OMIT;
  }

  const tierEntry = models.tiers && models.tiers[tier];
  const base = tierEntry && typeof tierEntry === "object" ? tierEntry[target] : undefined;
  const assigned = models.userModels && typeof models.userModels === "object" ? models.userModels[tier] : undefined;
  const tierResult = resolveTierModel(base, assigned, target);

  const role = roleForAgent(agentName);
  const override = role && models.agentProfile && typeof models.agentProfile === "object" ? models.agentProfile[role] : undefined;
  if (!override || (override.model === undefined && override.effort === undefined)) {
    return tierResult;
  }

  const hasOverrideModel = typeof override.model === "string" && override.model.trim().length > 0;
  let modelValue;
  if (hasOverrideModel) {
    modelValue = writableModel(target, override.model);
  } else if (tierResult !== OMIT) {
    modelValue = typeof tierResult === "object" && !Array.isArray(tierResult) ? tierResult.model : tierResult;
  }

  const extra = {};
  if (tierResult !== OMIT && typeof tierResult === "object" && !Array.isArray(tierResult)) {
    for (const [key, value] of Object.entries(tierResult)) {
      if (key !== "model") extra[key] = value;
    }
  } else if (hasOverrideModel && modelValue !== null && base && typeof base === "object" && !Array.isArray(base)) {
    for (const [key, value] of Object.entries(base)) {
      if (key !== "model") extra[key] = value;
    }
  }

  if (typeof override.effort === "string" && override.effort.trim()) {
    const effortField = modelVocabulary(target).agentEffortField;
    if (effortField) extra[effortField] = override.effort.trim();
  }

  if (Object.keys(extra).length > 0) {
    return modelValue !== undefined && modelValue !== null ? { ...extra, model: modelValue } : extra;
  }
  return modelValue !== undefined && modelValue !== null ? modelValue : OMIT;
}

// Structural validation for an active saved profile's per-role overrides
// passed into the generator by an installer (E1.171).
function validateAgentProfile(agentProfile) {
  if (agentProfile === undefined) return { valid: true, errors: [] };
  if (!agentProfile || typeof agentProfile !== "object" || Array.isArray(agentProfile)) {
    return { valid: false, errors: [{ code: "invalid-agent-profile" }] };
  }
  const errors = [];
  for (const [role, entry] of Object.entries(agentProfile)) {
    if (!PROFILE_ROLES.includes(role)) {
      errors.push({ code: "unknown-role", role });
      continue;
    }
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push({ code: "invalid-role-entry", role });
      continue;
    }
    for (const key of Object.keys(entry)) {
      if (key !== "model" && key !== "effort") errors.push({ code: "unknown-field", role, field: key });
    }
    if (entry.model !== undefined && (typeof entry.model !== "string" || !entry.model.trim())) {
      errors.push({ code: "invalid-model", role });
    }
    if (entry.effort !== undefined && (typeof entry.effort !== "string" || !PROFILE_EFFORTS.includes(entry.effort))) {
      errors.push({ code: "invalid-effort", role, effort: entry.effort });
    }
  }
  return { valid: errors.length === 0, errors };
}

// The shape of the user's assignment, the same on every host: a model name the
// host may not know is not an error (resolveModel leaves out what it cannot write).
function validateUserModels(userModels) {
  if (userModels === undefined) return { valid: true, errors: [] };
  if (!userModels || typeof userModels !== "object" || Array.isArray(userModels)) return { valid: false, errors: [{ code: "invalid-user-models" }] };
  const errors = [];
  for (const [tier, value] of Object.entries(userModels)) {
    if (!KNOWN_TIERS.includes(tier)) errors.push({ code: "unknown-tier", tier });
    else if (typeof value !== "string" || !value.trim()) errors.push({ code: "invalid-model", tier });
  }
  return { valid: errors.length === 0, errors };
}

function validateSddModelPolicy(models) {
  const errors = [];
  const agents = models && typeof models === "object" && models.agents && typeof models.agents === "object" ? models.agents : {};
  const tiers = models && typeof models === "object" && models.tiers && typeof models.tiers === "object" ? models.tiers : {};
  const required = new Set(REQUIRED_SDD_AGENTS);

  for (const agent of REQUIRED_SDD_AGENTS) if (agents[agent] === undefined) errors.push({ code: "missing-agent", agent });
  for (const agent of REQUIRED_QUALITY_REVIEW_AGENTS) if (agents[agent] === undefined) errors.push({ code: "missing-agent", agent });
  for (const [agent, actual] of Object.entries(agents).sort(([left], [right]) => left.localeCompare(right))) if (!KNOWN_TIERS.includes(actual)) errors.push({ code: "unknown-tier", agent, actual });
  for (const agent of Object.keys(agents).filter(name => name.startsWith("sdd-") && !required.has(name)).sort()) errors.push({ code: "unexpected-agent", agent, actual: agents[agent] });
  for (const tier of Object.keys(tiers).filter(name => !KNOWN_TIERS.includes(name)).sort()) errors.push({ code: "unknown-tier", tier, actual: tier });
  return { valid: errors.length === 0, errors };
}

module.exports = {
  resolveModel,
  validateAgentProfile,
  validateSddModelPolicy,
  validateUserModels,
  sddAgentsByTier,
  REQUIRED_SDD_AGENTS,
  REQUIRED_QUALITY_REVIEW_AGENTS,
  KNOWN_TIERS,
  SESSION_TIER,
  OMIT,
};
