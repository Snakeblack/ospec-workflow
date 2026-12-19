"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const {
  resolveModel,
  validateAgentProfile,
  validateSddModelPolicy,
  validateUserModels,
  REQUIRED_SDD_AGENTS,
  REQUIRED_QUALITY_REVIEW_AGENTS,
  OMIT,
} = require("./model-resolver.js");

const MODELS = {
  agents: {
    "sdd-design": "premium",
    "sdd-apply": "default",
    _default: "default",
  },
  tiers: {
    premium: {
      claude: "opus",
      vscode: ["Claude Opus 4.5 (copilot)", "GPT-5.5 (copilot)"],
      "copilot-cli": "inherit",
    },
    default: {
      claude: "sonnet",
      vscode: ["Claude Sonnet 4.5 (copilot)"],
      "copilot-cli": "inherit",
    },
    cheap: { claude: "haiku" },
  },
};

test("listed agent resolves its tier model per target", () => {
  assert.equal(resolveModel("sdd-design", "claude", MODELS), "opus");
  assert.deepEqual(resolveModel("sdd-design", "vscode", MODELS), [
    "Claude Opus 4.5 (copilot)",
    "GPT-5.5 (copilot)",
  ]);
});

test("unlisted agent falls back to the _default tier", () => {
  assert.equal(resolveModel("sdd-onboard", "claude", MODELS), "sonnet");
});

test("inherit yields the OMIT sentinel", () => {
  assert.equal(resolveModel("sdd-design", "copilot-cli", MODELS), OMIT);
});

test("the session tier inherits on every target until the user assigns it a model", () => {
  const models = {
    agents: { ...MODELS.agents, "idd-worker": "session" },
    tiers: { ...MODELS.tiers, default: { ...MODELS.tiers.default, codex: { model_reasoning_effort: "high" } }, session: { claude: "inherit", antigravity: "inherit" } },
  };
  const others = { ...models, userModels: { premium: "user-premium", default: "user-default", cheap: "user-cheap" } };
  for (const target of ["claude", "vscode", "copilot-cli", "codex", "antigravity"]) {
    assert.equal(resolveModel("idd-worker", target, models), OMIT, target);
    assert.equal(resolveModel("idd-worker", target, others), OMIT, `${target} with the other tiers assigned`);
    assert.equal(resolveModel("idd-worker", target, { ...models, userModels: { session: "flash" } }), "flash", `${target} with a session model`);
  }
  // The tier carries no reasoning effort, so Codex gets the bare model.
  assert.deepEqual(resolveModel("sdd-apply", "codex", others), { model_reasoning_effort: "high", model: "user-default" });
  assert.deepEqual(validateUserModels({ session: "flash" }), { valid: true, errors: [] });
});

test("missing tier/target entry yields OMIT without throwing", () => {
  assert.equal(resolveModel("sdd-design", "unknown-target", MODELS), OMIT);
  assert.equal(resolveModel("sdd-design", "vscode", { tiers: { premium: {} } }), OMIT);
});

test("absent or malformed config yields OMIT", () => {
  assert.equal(resolveModel("x", "claude", null), OMIT);
  assert.equal(resolveModel("x", "claude", {}), OMIT);
  assert.equal(resolveModel("x", "claude", "nope"), OMIT);
});

test("the user's model for a tier takes precedence on its target only", () => {
  const models = { ...MODELS, userModels: { premium: "temporary-model" } };

  assert.equal(resolveModel("sdd-design", "claude", models), "temporary-model");
  assert.equal(resolveModel("sdd-apply", "claude", models), "sonnet");
  assert.equal(MODELS.tiers.premium.claude, "opus");
});

test("a user model keeps the tier's settings that are not a model name", () => {
  const models = {
    agents: { "sdd-apply": "cheap" },
    tiers: { cheap: { codex: { model_reasoning_effort: "low", model_verbosity: "low" } } },
  };
  assert.equal(resolveModel("sdd-apply", "codex", models), OMIT, "effort without a model inherits");
  assert.deepEqual(resolveModel("sdd-apply", "codex", { ...models, userModels: { cheap: " gpt-x " } }), {
    model_reasoning_effort: "low",
    model_verbosity: "low",
    model: "gpt-x",
  });
  assert.equal(resolveModel("sdd-apply", "cursor", { ...models, userModels: { cheap: "composer" } }), "composer");
  assert.equal(resolveModel("sdd-apply", "cursor", { ...models, userModels: { cheap: "  " } }), OMIT);
});

test("user model validation accepts known tiers with a model and rejects the rest", () => {
  assert.deepEqual(validateUserModels(undefined), { valid: true, errors: [] });
  assert.deepEqual(validateUserModels({ premium: "gpt", cheap: "Gemini 3.8 Flash (copilot)" }), { valid: true, errors: [] });
  assert.equal(validateUserModels({ ultra: "gpt" }).valid, false);
  assert.equal(validateUserModels({ premium: "" }).valid, false);
  assert.equal(validateUserModels({ premium: ["a"] }).valid, false);
  assert.equal(validateUserModels(["premium"]).valid, false);
});

// E1.156: no closed list. A new alias is written without a code change; a
// value that is not an alias is left out, so the agent uses the session model.
test("antigravity writes any tier alias, normalizes overrides, and omits inherit or a concrete model ID", () => {
  const models = {
    agents: { "sdd-design": "premium", "sdd-apply": "default", "sdd-init": "cheap", _default: "default" },
    tiers: { premium: { antigravity: "pro" }, default: { antigravity: "inherit" }, cheap: { antigravity: "flash" } },
  };
  assert.deepEqual(["sdd-design", "sdd-apply", "sdd-init"].map(a => resolveModel(a, "antigravity", models)), ["pro", OMIT, "flash"]);
  assert.equal(resolveModel("sdd-init", "antigravity", { ...models, userModels: { cheap: " FLASH_LITE " } }), "flash_lite");
  assert.equal(resolveModel("sdd-design", "antigravity", { ...models, userModels: { premium: "INHERIT" } }), OMIT);
  assert.equal(resolveModel("sdd-design", "antigravity", { ...models, userModels: { premium: "Pro_Max" } }), "pro_max");
  for (const concrete of ["gemini-4-neon-high", "gemini4", "pro.1", "_pro"]) {
    assert.equal(resolveModel("sdd-design", "antigravity", { ...models, userModels: { premium: concrete } }), OMIT, concrete);
  }
  // The same name is any other host's model, as written.
  assert.equal(resolveModel("sdd-design", "cursor", { ...models, userModels: { premium: "gemini-4-neon-high" } }), "gemini-4-neon-high");
  for (const target of ["antigravity", "codex"]) {
    assert.deepEqual(validateUserModels({ premium: "gemini-4-neon-high", cheap: "flash_lite" }, target), { valid: true, errors: [] }, target);
  }
});

test("canonical validator accepts model, effort, reviewer, and default choices from models.yaml", () => {
  const agents = Object.fromEntries(REQUIRED_SDD_AGENTS.map(agent => [agent, "default"]));
  for (const agent of REQUIRED_QUALITY_REVIEW_AGENTS) {
    agents[agent] = agent === "review-change" ? "premium" : "default";
  }
  agents._default = "premium";

  const result = validateSddModelPolicy({
    agents,
    tiers: {
      premium: { codex: { model: "future-premium-model", model_reasoning_effort: "high" } },
      default: { codex: { model: "future-default-model", model_reasoning_effort: "xhigh" } },
      cheap: { codex: { model: "future-cheap-model", model_reasoning_effort: "low" } },
    },
  });

  assert.deepEqual(result, { valid: true, errors: [] });
});

test("canonical validator reports structural errors without pinning configurable policy", () => {
  const result = validateSddModelPolicy({
    agents: { "sdd-propose": "default", "sdd-apply": "mystery", "review-change": "future", _default: "premium" },
    tiers: { premium: {}, default: {}, cheap: {} },
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "unknown-tier" && error.agent === "sdd-apply" && error.actual === "mystery"));
  assert.ok(result.errors.some(error => error.code === "unknown-tier" && error.agent === "review-change" && error.actual === "future"));
  assert.ok(!result.errors.some(error => error.agent === "_default"));
  assert.ok(result.errors.some(error => error.code === "missing-agent" && error.agent === "sdd-design"));
  // `session` is a tier like the rest; `inherit` is a value, never a tier.
  const mapped = validateSddModelPolicy({ agents: { "idd-worker": "session", other: "inherit" }, tiers: { session: {}, inherit: {} } });
  assert.ok(!mapped.errors.some(error => error.agent === "idd-worker" || error.tier === "session"));
  assert.ok(mapped.errors.some(error => error.code === "unknown-tier" && error.agent === "other"));
  assert.ok(mapped.errors.some(error => error.code === "unknown-tier" && error.tier === "inherit"));
});

test("agentProfile overrides per role across hosts, preserving effort fields where supported (E1.171)", () => {
  const models = {
    agents: { "idd-explorer": "session", "idd-worker": "session", "review-trust": "premium", "sdd-apply": "default", _default: "default" },
    tiers: {
      premium: { claude: "opus", antigravity: "pro", codex: { model_reasoning_effort: "high", model_verbosity: "medium" } },
      default: { claude: "sonnet" },
      session: { claude: "inherit", antigravity: "inherit" },
    },
    agentProfile: {
      explorer: { model: "haiku", effort: "low" },
      worker: { effort: "medium" },
      reviewers: { model: "sonnet", effort: "xhigh" },
    },
  };
  assert.deepEqual(resolveModel("idd-explorer", "claude", models), { effort: "low", model: "haiku" });
  assert.deepEqual(resolveModel("idd-worker", "claude", models), { effort: "medium" });
  assert.deepEqual(resolveModel("review-trust", "claude", models), { effort: "xhigh", model: "sonnet" });
  assert.equal(resolveModel("sdd-apply", "claude", models), "sonnet", "non-role agents keep their tier");

  const effortOnly = { ...models, agentProfile: { reviewers: { effort: "high" } } };
  assert.deepEqual(resolveModel("review-trust", "claude", effortOnly), { effort: "high", model: "opus" });

  assert.deepEqual(resolveModel("idd-worker", "codex", models), { model_reasoning_effort: "medium" });
  assert.deepEqual(resolveModel("review-trust", "codex", models), { model_reasoning_effort: "xhigh", model_verbosity: "medium", model: "sonnet" });
  assert.deepEqual(resolveModel("idd-explorer", "opencode", models), { variant: "low", model: "haiku" });
  assert.deepEqual(resolveModel("idd-worker", "opencode", models), { variant: "medium" });
  assert.deepEqual(resolveModel("idd-explorer", "github-copilot", models), { "reasoning-effort": "low", model: "haiku" });
  assert.deepEqual(resolveModel("idd-worker", "github-copilot", models), { "reasoning-effort": "medium" });
  assert.deepEqual(resolveModel("review-trust", "github-copilot", models), { "reasoning-effort": "xhigh", model: "sonnet" });

  assert.equal(resolveModel("idd-explorer", "cursor", models), "haiku");
  assert.equal(resolveModel("idd-worker", "cursor", models), OMIT);

  const agy = { ...models, agentProfile: { reviewers: { model: "gemini-4-neon", effort: "high" }, explorer: { model: "FLASH_LITE", effort: "low" } } };
  assert.equal(resolveModel("review-trust", "antigravity", agy), OMIT);
  assert.equal(resolveModel("idd-explorer", "antigravity", agy), "flash_lite");
});

test("validateAgentProfile accepts valid per-role overrides and rejects max or unknown roles", () => {
  assert.deepEqual(validateAgentProfile(undefined), { valid: true, errors: [] });
  assert.deepEqual(validateAgentProfile({ worker: { model: "sonnet", effort: "xhigh" }, reviewers: { effort: "high" } }), { valid: true, errors: [] });
  assert.equal(validateAgentProfile({ worker: { effort: "max" } }).valid, false);
  assert.equal(validateAgentProfile({ unknown: { effort: "low" } }).valid, false);
  assert.equal(validateAgentProfile({ worker: { extra: "x" } }).valid, false);
  assert.equal(validateAgentProfile([]).valid, false);
});
