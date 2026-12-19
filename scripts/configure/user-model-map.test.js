"use strict";

// E4.12 acceptance: a fresh install writes no model name the user did not
// choose. Claude uses only its aliases, and an unassigned tier inherits the
// session model without error, Cursor included.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runConfigure } = require("./cli.js");
const { withEngramStep } = require("./engram-setup.js");
const { userModelsPath, readUserModels } = require("../lib/user-models.js");

const ROOT = path.resolve(__dirname, "..", "..");
const AGENT_DIRS = {
  claude: "agents",
  vscode: "agents",
  "github-copilot": path.join(".github", "agents"),
  opencode: path.join(".opencode", "agents"),
  codex: path.join(".codex", "agents"),
  cursor: "agents",
  antigravity: "agents",
};
const CLAUDE_ALIASES = new Set(["opus", "sonnet", "haiku"]);
const ANTIGRAVITY_ALIASES = new Set(["pro", "flash", "flash_lite"]);

function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Every `model` an installed agent declares, TOML or frontmatter.
function declaredModels(out, target) {
  const dir = path.join(out, AGENT_DIRS[target]);
  const models = [];
  for (const name of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, name), "utf8");
    const head = name.endsWith(".toml") ? text : (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [, ""])[1];
    const match = head.match(/^model\s*[:=]\s*(.*)$/m);
    if (match) models.push(match[1].trim().replace(/^"|"$/g, ""));
  }
  return models;
}

for (const target of Object.keys(AGENT_DIRS)) {
  test(`${target}: a fresh build writes ${target === "claude" ? "only Claude's aliases" : target === "antigravity" ? "only Antigravity's tier aliases" : "no model name"} and the user's models once assigned`, (t) => {
    const fresh = tempDir(t, `ospec-e412-${target}-`);
    // Cursor's own validator runs: an agent without model must pass it.
    const validate = target === "cursor";
    const first = runConfigure({ sourceDir: ROOT, target, outDir: fresh, validate, withSdd: true });
    assert.equal(first.exitCode, 0, first.validation?.stderr);
    const names = declaredModels(fresh, target);
    const allowed = target === "claude" ? CLAUDE_ALIASES : target === "antigravity" ? ANTIGRAVITY_ALIASES : null;
    if (allowed) {
      assert.ok(names.length > 0 && names.every((name) => allowed.has(name)), names.join(", "));
      if (target === "antigravity") assert.doesNotMatch(fs.readFileSync(path.join(fresh, "agents", "sdd-apply.agent.md"), "utf8"), /^model:/m);
    } else {
      assert.deepEqual(names, [], `${target} must inherit until the user assigns a model`);
    }

    const assigned = tempDir(t, `ospec-e412-${target}-user-`);
    const userModels = target === "antigravity" ? { premium: "PRO", default: "INHERIT", cheap: "flash_lite" } : { premium: "user-premium", default: "user-default", cheap: "user-cheap" };
    const second = runConfigure({ sourceDir: ROOT, target, outDir: assigned, validate, withSdd: true, userModels });
    assert.equal(second.exitCode, 0, second.validation?.stderr);
    const chosen = declaredModels(assigned, target);
    const expected = target === "antigravity" ? ["pro", "flash_lite"] : Object.values(userModels);
    assert.ok(chosen.length > 0 && chosen.every((name) => expected.includes(name)), chosen.join(", "));
    if (target === "antigravity") assert.doesNotMatch(fs.readFileSync(path.join(assigned, "agents", "sdd-apply.agent.md"), "utf8"), /^model:/m);
  });
}

test("an installer takes --model, saves it for its host and reports the tiers left to inherit", (t) => {
  const home = tempDir(t, "ospec-e412-home-");
  const out = [];
  const stream = { write: (text) => out.push(String(text)) };
  let seen;
  const main = withEngramStep("codex", (argv, deps) => {
    seen = { argv, models: deps.models };
    return 0;
  });
  const code = main(["--with-sdd", "--model", "premium=gpt-sol"], { homedir: () => home, stdout: stream, stderr: stream });
  assert.equal(code, 0);
  assert.deepEqual(seen.argv, ["--with-sdd"]);
  assert.deepEqual(seen.models.userModels, { premium: "gpt-sol" });
  assert.deepEqual(readUserModels({ homedir: () => home, env: {} }).models, { codex: { premium: "gpt-sol" } });
  assert.equal(userModelsPath({ homedir: () => home, env: {} }), seen.models.file);
});

// E1.156: a new Antigravity alias is assigned without a code change, and a
// concrete model ID never blocks: its agents carry no model and use the
// session's, and the generated tree passes Antigravity's validator.
test("the antigravity installer takes any model; the build writes a new alias and leaves out a concrete model ID", (t) => {
  const home = tempDir(t, "ospec-e412-home-");
  const out = [];
  const stream = { write: (text) => out.push(String(text)) };
  let seen;
  const main = withEngramStep("antigravity", (argv, deps) => { seen = { argv, models: deps.models }; return 0; });
  assert.equal(main(["--model", "premium=Gemini-4-Neon-High", "--model", "cheap=FLASH_ULTRA"], { homedir: () => home, stdout: stream, stderr: stream }), 0, out.join(""));
  assert.deepEqual(seen.models.userModels, { premium: "gemini-4-neon-high", cheap: "flash_ultra" });
  assert.deepEqual(readUserModels({ homedir: () => home, env: {} }).models, { antigravity: { premium: "gemini-4-neon-high", cheap: "flash_ultra" } });

  const built = tempDir(t, "ospec-e1156-antigravity-");
  const result = runConfigure({ sourceDir: ROOT, target: "antigravity", outDir: built, validate: true, withSdd: true, userModels: seen.models.userModels });
  assert.equal(result.exitCode, 0, result.validation?.stderr);
  assert.doesNotMatch(fs.readFileSync(path.join(built, "agents", "review-trust.agent.md"), "utf8"), /^model:/m, "premium carries no model");
  assert.match(fs.readFileSync(path.join(built, "agents", "sdd-init.agent.md"), "utf8"), /^model: flash_ultra$/m, "cheap carries the new alias");
});

test("the summary shows each tier's model and says how to assign the rest", () => {
  const { createReporter, reportModels } = require("./install-output.js");
  const out = [];
  const stream = { write: (text) => out.push(String(text)) };
  const reporter = createReporter({ target: "cursor", stdout: stream, stderr: stream });
  reportModels(reporter, { userModels: { cheap: "composer" }, unassigned: ["premium", "default"], warning: "se ignora x", file: "/h/.config/ospec/models.yaml" }, "cursor");
  reporter.finish(0);
  const text = out.join("");
  assert.match(text, /Modelos\s+premium heredado · default heredado · cheap composer · session heredado/);
  assert.match(text, /Asigna un modelo a premium, default con --model <tier>=<modelo> o con npm run setup:tui; se guarda en \/h\/\.config\/ospec\/models\.yaml/);
  assert.match(text, /aviso: se ignora x/);
});

test("E1.171: a saved profile writes per-role model and supported effort fields across all 7 targets and --profile switches active", (t) => {
  const { saveUserProfile, readUserProfiles } = require("../lib/user-profiles.js");
  const agentProfile = {
    explorer: { model: "role-exp", effort: "low" },
    worker: { model: "role-work", effort: "medium" },
    reviewers: { model: "role-rev", effort: "xhigh" },
  };
  for (const target of Object.keys(AGENT_DIRS)) {
    const out = tempDir(t, `ospec-e1171-${target}-`);
    const profileForTarget = target === "antigravity"
      ? { explorer: { model: "flash", effort: "low" }, worker: { model: "gemini-4-concrete", effort: "medium" }, reviewers: { model: "pro", effort: "xhigh" } }
      : agentProfile;
    const result = runConfigure({ sourceDir: ROOT, target, outDir: out, validate: target !== "claude", withSdd: false, agentProfile: profileForTarget });
    assert.equal(result.exitCode, 0, `${target}: ${result.validation?.stderr}`);
    const dir = path.join(out, AGENT_DIRS[target]);
    const ext = target === "codex" ? ".toml" : target === "claude" || target === "opencode" || target === "cursor" ? ".md" : ".agent.md";
    const workerText = fs.readFileSync(path.join(dir, `idd-worker${ext}`), "utf8");
    const reviewText = fs.readFileSync(path.join(dir, `review-trust${ext}`), "utf8");
    if (target === "claude") {
      assert.match(workerText, /^model: role-work$/m);
      assert.match(workerText, /^effort: medium$/m);
      assert.match(reviewText, /^model: role-rev$/m);
      assert.match(reviewText, /^effort: xhigh$/m);
    } else if (target === "codex") {
      assert.match(workerText, /^model = "role-work"$/m);
      assert.match(workerText, /^model_reasoning_effort = "medium"$/m);
      assert.match(reviewText, /^model = "role-rev"$/m);
      assert.match(reviewText, /^model_reasoning_effort = "xhigh"$/m);
    } else if (target === "opencode") {
      assert.match(workerText, /^model: role-work$/m);
      assert.match(workerText, /^variant: medium$/m);
      assert.match(reviewText, /^model: role-rev$/m);
      assert.match(reviewText, /^variant: xhigh$/m);
    } else if (target === "antigravity") {
      assert.doesNotMatch(workerText, /^model:/m, "concrete model ID omitted in Antigravity");
      assert.match(reviewText, /^model: pro$/m);
      assert.doesNotMatch(reviewText, /^effort:/m);
    } else if (target === "github-copilot") {
      assert.match(workerText, /^model:\s*"?role-work"?$/m);
      assert.match(workerText, /^reasoning-effort: medium$/m);
      assert.match(reviewText, /^model:\s*"?role-rev"?$/m);
      assert.match(reviewText, /^reasoning-effort: xhigh$/m);
    } else {
      assert.match(workerText, /^model:\s*"?role-work"?$/m, target);
      assert.doesNotMatch(workerText, /^effort:/m, target);
    }
  }

  // Installer accepts --profile <name>, persists active, and reports the Perfil row.
  const home = tempDir(t, "ospec-e1171-home-");
  saveUserProfile("rapido", { worker: { model: "sonnet", effort: "low" } }, { homedir: () => home, env: {} });
  const out = [];
  const stream = { write: (text) => out.push(String(text)) };
  let seen;
  const { reportModels } = require("./install-output.js");
  const main = withEngramStep("cursor", (argv, deps) => {
    seen = { argv, models: deps.models };
    reportModels(deps.reporter, deps.models, "cursor");
    return 0;
  });
  const code = main(["--profile", "rapido"], { homedir: () => home, stdout: stream, stderr: stream });
  assert.equal(code, 0, out.join(""));
  assert.deepEqual(seen.argv, []);
  assert.equal(readUserProfiles({ homedir: () => home, env: {} }).active, "rapido");
  assert.deepEqual(seen.models.agentProfile, { worker: { model: "sonnet" } });
  const rendered = out.join("");
  assert.match(rendered, /Perfil\s+rapido \(worker sonnet\)/);
  assert.match(rendered, /no tiene campo de effort/);
});

test("E1.172: in inferred mode antigravity omits static model on premium agents so invoke_subagent.Model is never overridden", (t) => {
  const fresh = tempDir(t, "ospec-e1172-agy-");
  const result = runConfigure({ sourceDir: ROOT, target: "antigravity", outDir: fresh, validate: true, withSdd: true });
  assert.equal(result.exitCode, 0, result.validation?.stderr);
  for (const agent of ["review-trust", "review-correction", "review-change", "idd-worker", "idd-explorer", "sdd-propose", "sdd-design", "sdd-verify", "foundation"]) {
    const content = fs.readFileSync(path.join(fresh, "agents", `${agent}.agent.md`), "utf8");
    assert.doesNotMatch(content, /^model:/m, `${agent} must omit model: in inferred mode`);
  }
  assert.match(fs.readFileSync(path.join(fresh, "agents", "sdd-init.agent.md"), "utf8"), /^model: flash$/m, "cheap keeps flash");

  // Explicit --model still writes statically when requested by the user.
  const overridden = tempDir(t, "ospec-e1172-agy-override-");
  const over = runConfigure({ sourceDir: ROOT, target: "antigravity", outDir: overridden, validate: true, withSdd: false, userModels: { premium: "pro" } });
  assert.equal(over.exitCode, 0, over.validation?.stderr);
  assert.match(fs.readFileSync(path.join(overridden, "agents", "review-trust.agent.md"), "utf8"), /^model: pro$/m);
});
