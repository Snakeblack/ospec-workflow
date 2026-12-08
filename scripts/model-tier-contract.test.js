"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { parseModels, runConfigure } = require("./configure/cli.js");
const { parse, getField } = require("./lib/frontmatter.js");
const {
  REQUIRED_QUALITY_REVIEW_AGENTS,
  REQUIRED_SDD_AGENTS,
  sddAgentsByTier,
  validateSddModelPolicy,
} = require("./lib/model-resolver.js");

const ROOT = path.resolve(__dirname, "..");
const MODELS_TEXT = fs.readFileSync(path.join(ROOT, "models.yaml"), "utf8");
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function modelField(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  const field = getField(parse(content).frontmatter, "model");
  return field && field.value;
}

function outputPath(out, target, agent) {
  if (target === "claude") return agent === "sdd-orchestrator" ? null : path.join(out, "agents", `${agent}.md`);
  if (target === "vscode") return path.join(out, "agents", `${agent}.agent.md`);
  if (target === "github-copilot") return path.join(out, ".github", "agents", `${agent}.agent.md`);
  if (target === "opencode") return path.join(out, ".opencode", "agents", `${agent === "sdd-orchestrator" ? "ospec-workflow" : agent}.md`);
  if (target === "cursor") return path.join(out, "agents", `${agent}.md`);
  return agent === "sdd-orchestrator" ? path.join(out, "AGENTS.md") : path.join(out, ".codex", "agents", `${agent}.toml`);
}

function treeDigest(root) {
  if (!fs.existsSync(root)) return "missing";
  const rows = [];
  const walk = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) walk(absolute);
      else if (entry.isFile()) rows.push(`${path.relative(root, absolute).replace(/\\/g, "/")}:${crypto.createHash("sha256").update(fs.readFileSync(absolute)).digest("hex")}`);
    }
  };
  walk(root);
  return crypto.createHash("sha256").update(rows.join("\n")).digest("hex");
}

test("REQ-generator-011 live quality roster mappings are required", () => {
  const models = parseModels(MODELS_TEXT);
  for (const agent of ["review-change", "review-correction", "review-trust", "review-runtime", "review-evolution", "review-efficiency"]) {
    assert.ok(models.agents[agent], `${agent} must be mapped in models.yaml`);
  }
  for (const agent of ["review-risk", "review-reliability", "review-resilience", "review-readability"]) {
    assert.equal(models.agents[agent], undefined, `retired ${agent} must not be mapped`);
  }
});

test("REQ-generator-005 models.yaml is the agent-tier source of truth with structural guards", () => {
  const models = parseModels(MODELS_TEXT);
  const partition = sddAgentsByTier(models.agents);
  assert.deepEqual(REQUIRED_SDD_AGENTS.length, 17);
  assert.deepEqual(
    [...partition.premium, ...partition.default, ...partition.cheap].sort(),
    [...REQUIRED_SDD_AGENTS].sort(),
  );
  assert.deepEqual(validateSddModelPolicy(models), { valid: true, errors: [] });
});

test("REQ-generator-005 missing, unknown, and unexpected structural mutations fail deterministically", () => {
  const base = parseModels(MODELS_TEXT);
  const cases = [
    ["missing agent", models => { delete models.agents["sdd-tasks"]; }, "missing-agent", "sdd-tasks"],
    ["unknown tier", models => { models.agents["sdd-apply"] = "mystery"; }, "unknown-tier", "sdd-apply"],
    ["unexpected agent", models => { models.agents["sdd-extra"] = "default"; }, "unexpected-agent", "sdd-extra"],
    ["unknown reviewer tier", models => { models.agents["review-trust"] = "mystery"; }, "unknown-tier", "review-trust"],
    ["unknown default tier", models => { models.agents._default = "mystery"; }, "unknown-tier", "_default"],
  ];
  for (const [label, mutate, code, identity] of cases) {
    const models = clone(base);
    mutate(models);
    const result = validateSddModelPolicy(models);
    assert.equal(result.valid, false, label);
    assert.ok(result.errors.some(error => error.code === code && (error.agent === identity || error.tier === identity)), `${label}: ${JSON.stringify(result.errors)}`);
  }
});

test("REQ-generator-005 all model routing choices in models.yaml are accepted", () => {
  const models = clone(parseModels(MODELS_TEXT));
  models.agents["sdd-propose"] = "premium";
  models.agents.handbook = "default";
  models.agents["review-trust"] = "default";
  models.agents._default = "premium";
  models.tiers.premium.codex.model_reasoning_effort = "high";
  models.tiers.default.codex.model_reasoning_effort = "xhigh";
  assert.deepEqual(validateSddModelPolicy(models), { valid: true, errors: [] });
});

test("REQ-generator-005 duplicate YAML agent keys are rejected before overwrite", () => {
  assert.throws(
    () => parseModels("agents:\n  sdd-apply: default\n  sdd-apply: cheap\ntiers:\n  default:\n    claude: sonnet\n"),
    /duplicate key.*sdd-apply.*line 3/i,
  );
});

// The IDD worker builds what the main session would build, and the IDD
// explorer reads what it would read before a change: both ship without SDD,
// in the session tier. They run on the session model on every target until
// the user assigns that tier a model, whatever the other tiers carry.
const SESSION_AGENTS = { "idd-worker": /ospec next --change <id> --json/, "idd-explorer": /at most 80 lines/ };

test("the IDD worker and explorer ship in every install and carry a model only when the user assigns the session tier", t => {
  const models = parseModels(MODELS_TEXT);
  for (const agent of Object.keys(SESSION_AGENTS)) assert.equal(models.agents[agent], "session", agent);
  assert.equal(models.tiers.session.codex, undefined, "no reasoning effort for a model ospec does not choose");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-worker-model-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const userModels = { premium: "user-premium", default: "user-default", cheap: "user-cheap" };
  for (const target of ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor"]) {
    for (const [label, options] of Object.entries({ plain: {}, others: { userModels }, sdd: { withSdd: true, userModels }, session: { userModels: { ...userModels, session: "user-session" } } })) {
      const out = path.join(base, target, label);
      assert.equal(runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, ...options }).exitCode, 0);
      for (const [agent, contract] of Object.entries(SESSION_AGENTS)) {
        const where = `${target}:${label}:${agent}`;
        const generated = outputPath(out, target, agent);
        assert.equal(fs.existsSync(generated), true, where);
        const content = fs.readFileSync(generated, "utf8");
        const expected = label === "session" ? "user-session" : undefined;
        if (target === "codex") {
          assert.doesNotMatch(content, /^model_(reasoning_effort|verbosity)\s*=/m, where);
          if (expected) assert.match(content, /^model = "user-session"$/m, where);
          else assert.doesNotMatch(content, /^model\s*=/m, where);
        } else assert.deepEqual(modelField(generated) ?? undefined, expected, where);
        assert.match(content, contract, `${where} keeps the contract`);
      }
      // The explorer only reads: Cursor marks it read-only, as the reviewers.
      if (target === "cursor") assert.equal(getField(parse(fs.readFileSync(outputPath(out, target, "idd-explorer"), "utf8")).frontmatter, "readonly")?.value, "true", `${target}:${label}`);
    }
  }
});

// E4.12: no target gets a model name the user did not choose. Claude keeps
// the alias of each tier; the rest inherit until the user assigns a model.
const USER_MODELS = { premium: "user-premium", default: "user-default", cheap: "user-cheap" };
function expectedModel(models, tier, target, userModels) {
  if (userModels) return userModels[tier];
  const declared = models.tiers[tier][target];
  return typeof declared === "string" ? declared : undefined;
}

for (const userModels of [undefined, USER_MODELS]) {
  test(`REQ-generator-005 all six temporary targets honor models.yaml tiers ${userModels ? "with the user's models" : "and inherit without them"}`, t => {
    const models = parseModels(MODELS_TEXT);
    const partition = sddAgentsByTier(models.agents);
    const allAgents = Object.values(partition).flat();
    // E1.93: the reviewers are generated with the model of their tier too.
    const tiered = Object.entries(partition).map(([tier, agents]) => [
      tier,
      [...agents, ...REQUIRED_QUALITY_REVIEW_AGENTS.filter(agent => models.agents[agent] === tier)],
    ]);
    assert.equal(tiered.flatMap(([, agents]) => agents).length, allAgents.length + REQUIRED_QUALITY_REVIEW_AGENTS.length);
    const beforeDist = treeDigest(path.join(ROOT, "dist"));
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-tier-contract-"));
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));

    for (const target of ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor"]) {
      const out = path.join(base, target);
      assert.equal(runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true, userModels }).exitCode, 0);
      for (const [tier, agents] of tiered) {
        for (const agent of agents) {
          const generated = outputPath(out, target, agent);
          if (generated === null) continue;
          assert.equal(fs.existsSync(generated), true, `${target}:${agent}`);
          const content = fs.readFileSync(generated, "utf8");
          const expected = expectedModel(models, tier, target, userModels);
          if (target === "codex" && agent === "sdd-orchestrator") {
            assert.doesNotMatch(content, /^model\s*=/m, `${target}:${agent}`);
          } else if (target === "codex" && expected === undefined) {
            assert.doesNotMatch(content, /^model(_reasoning_effort|_verbosity)?\s*=/m, `${target}:${agent} inherits with no effort of its own`);
          } else if (target === "codex") {
            assert.match(content, new RegExp(`^model = "${expected}"$`, "m"), `${target}:${agent}`);
            assert.match(content, new RegExp(`^model_reasoning_effort = "${models.tiers[tier].codex.model_reasoning_effort}"$`, "m"), `${target}:${agent}`);
          } else {
            assert.deepEqual(modelField(generated) ?? undefined, expected, `${target}:${agent}`);
          }
        }
      }
      assert.equal(allAgents.length, 17);
    }
    assert.equal(treeDigest(path.join(ROOT, "dist")), beforeDist, "temporary generation must not change dist/**");
  });
}
