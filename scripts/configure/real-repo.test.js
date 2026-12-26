"use strict";

// Real-repo integration: the golden snapshots exercise a reduced fixture tree,
// so these tests generate from the actual repository root to catch issues that
// only surface against the full source (e.g. a skill file with namespace/path
// residue, or a phase agent that references a skill the target drops). No
// external CLI is required, so this runs cross-platform in CI.

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runConfigure, PROFILES } = require("./cli.js");
const { validate } = require("./validate-github-copilot.js");
const { validate: validateOpencode } = require("./validate-opencode.js");
const { validate: validateCodex } = require("./validate-codex.js");
const { validate: validateCursor } = require("./validate-cursor.js");
const {
  matchConditions,
  parseRoutingTable,
  validateRouteTable,
  selectRoute,
} = require("../lib/route-dispatcher.js");
const { parse, getField } = require("../lib/frontmatter.js");
// The optional extras package ships only with --with-extras (E0.3 b2; skill-extras.test.js).
const { isExtraSkillPath } = require("../lib/skill-extras.js");
const ROOT = path.resolve(__dirname, "..", "..");

function tmpOut(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-real-repo-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function walk(root, relDir = "", acc = []) {
  const absDir = path.join(root, relDir);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    return acc;
  }
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      walk(root, rel, acc);
    } else if (entry.isFile()) {
      acc.push(rel);
    }
  }
  return acc;
}

test("real repo: all seven targets ship the engineering and review references", (t) => {
  for (const target of ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor", "antigravity"]) {
    const out = tmpOut(t);
    const result = runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    assert.ok(result.files.length > 0, `${target} produced no files`);
    for (const reference of ["engineering-judgment.md", "review-judgment.md"]) {
      assert.ok(
        result.files.some((file) => file.path.endsWith(`/skills/_shared/${reference}`) || file.path === `skills/_shared/${reference}`),
        `${target} dropped required shared reference ${reference}`,
      );
    }
  }
});

test("[E1.70] all seven targets compare ADR failures and offer brownfield alternatives", (t) => {
  assert.equal(Object.keys(PROFILES).length, 7);
  for (const target of Object.keys(PROFILES)) {
    const out = tmpOut(t);
    const { files } = runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false });
    const skill = files.find((file) => file.path.endsWith("foundation/SKILL.md"));
    assert.ok(skill, target);
    const text = fs.readFileSync(path.join(out, skill.path), "utf8").replace(/\s+/g, " ");
    assert.match(text, /existing project, run each proposed `- Check:` .*before recording it/, target);
    assert.match(text, /open_questions.*wait for results.*offer a ratchet .*or a manual check/, target);
    const { fitnessReason, fitnessWarnings } = require(path.join(out, "scripts/lib/idd-fitness.js"));
    const base = "a".repeat(40);
    const baseline = { base, ref: "adr:0002", command: "node boundary.js", exit_code: 1, output_sha256: `sha256:${"f".repeat(64)}` };
    const run = { purpose: "fitness", ...baseline, baseline };
    assert.equal(fitnessReason([run], base), null, target);
    assert.match(fitnessWarnings([run], base)[0], /ADR 0002.*base/, target);
    assert.match(fitnessReason([{ ...run, exit_code: 2 }], base), /ADR 0002.*failed/, target);
  }
});

test("real repo: generated phase validator executes in every target", (t) => {
  for (const target of Object.keys(PROFILES)) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    const validator = path.join(out, "scripts/validate-phase.js");
    assert.ok(fs.existsSync(validator), `${target} must ship validator`);
    assert.ok(!fs.existsSync(path.join(out, "scripts/configure/validate-phase.js")));
    const instructions = walk(out).filter((file) => !file.startsWith("scripts/"))
      .map((file) => fs.readFileSync(path.join(out, file), "utf8")).join("\n");
    assert.ok(!instructions.includes("node scripts/configure/validate-phase.js"), `${target} must not reference excluded validator`);
    assert.match(
      instructions,
      /(?:\$\{CLAUDE_PLUGIN_ROOT\}|__OSPEC_RUNTIME_DIR__)\/bin\/ospec sdd validate-phase PHASE_NAME ACTUAL_ROUTE_NAME CHANGE_NAME --workspace <projectRoot>/,
    );
    assert.doesNotMatch(
      instructions,
      /(?:node scripts\/validate-phase\.js|sdd validate-phase) PHASE_NAME ACTUAL_ROUTE_NAME CHANGE_NAME(?!\s+--workspace)/,
    );
    const change = `generated-validator-${process.pid}`;
    const changeDir = path.join(out, "openspec/changes", change);
    fs.mkdirSync(changeDir, { recursive: true });
    fs.mkdirSync(path.join(out, "openspec"), { recursive: true });
    if (target === "codex") {
      const rejects = (route, diagnostic) => assert.throws(
        () => execFileSync(process.execPath, [validator, "sdd-tasks", route, change], { cwd: out, stdio: "pipe" }),
        (error) => error.status === 1 && diagnostic.test(error.stderr.toString()),
      );
      rejects("standard", /openspec\/config.yaml/);
      fs.writeFileSync(path.join(out, "openspec/config.yaml"), fs.readFileSync(path.join(ROOT, "openspec/config.yaml")));
      rejects("removed-route", /removed-route/);
      rejects("None", /None/);
      fs.writeFileSync(path.join(changeDir, "state.yaml"), "route:\n  actual_route: removed-route\n");
      rejects("removed-route", /removed-route/);
      fs.unlinkSync(path.join(changeDir, "state.yaml"));
    } else {
      fs.writeFileSync(path.join(out, "openspec/config.yaml"), fs.readFileSync(path.join(ROOT, "openspec/config.yaml")));
    }
    assert.throws(() => execFileSync(process.execPath, [validator, "sdd-tasks", "standard", change], { cwd: out, stdio: "pipe" }),
      (error) => error.status === 1, `${target} must reject missing design`);
    fs.writeFileSync(path.join(changeDir, "design.md"), "# Design\n");
    assert.match(execFileSync(process.execPath, [path.join(out, "scripts/ospec.js"), "sdd", "validate-phase", "sdd-tasks", "standard", change, "--workspace", out], { cwd: out, encoding: "utf8" }), /\[OK\]/);
  }
});

test("real repo: codex output passes its own validator", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  const result = validateCodex(out);

  assert.deepEqual(result.errors, [], `validator errors:\n${result.errors.join("\n")}`);
  assert.ok(!fs.existsSync(path.join(out, ".codex", "config.toml")), "codex output must not emit .codex/config.toml");
});

// Minimal parser for the constrained TOML subset serializeAgentToml emits
// (scalar `key = "…"` lines, a multiline `developer_instructions` block, and
// optional settings tables) — enough to assert syntactic validity and
// required-key presence per REQ-agents-010, without adding a runtime TOML
// dependency.
function parseAgentToml(content) {
  const fields = {};
  const multilineMatch = content.match(/developer_instructions = """\n([\s\S]*?)"""/);
  let head = content;
  if (multilineMatch) {
    fields.developer_instructions = multilineMatch[1];
    head = content.slice(0, multilineMatch.index);
  }
  for (const line of head.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*"((?:[^"\\]|\\.)*)"\s*$/);
    if (!m) {
      throw new Error(`malformed TOML line: ${JSON.stringify(line)}`);
    }
    const [, key, rawValue] = m;
    fields[key] = rawValue.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return fields;
}

test("real repo: every generated .codex/agents/*.toml file is syntactically valid and carries required autodetection keys", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  const agentsDir = path.join(out, ".codex", "agents");
  const tomlFiles = fs.readdirSync(agentsDir).filter((name) => name.endsWith(".toml"));
  assert.ok(tomlFiles.length > 0, "codex output must emit at least one TOML agent");

  for (const name of tomlFiles) {
    const content = fs.readFileSync(path.join(agentsDir, name), "utf8");
    let fields;
    assert.doesNotThrow(() => {
      fields = parseAgentToml(content);
    }, `${name} must be syntactically valid TOML`);
    assert.ok(fields.name, `${name} missing required 'name' key`);
    assert.ok(typeof fields.description === "string", `${name} missing required 'description' key`);
    assert.ok(
      typeof fields.developer_instructions === "string" && fields.developer_instructions.length > 0,
      `${name} missing required 'developer_instructions' key`,
    );
    assert.ok(fields.sandbox_mode, `${name} missing 'sandbox_mode' key`);
  }
});

test("real repo: the codex orchestrator skill dispatches phase sub-agents with no manifest or hooks warnings", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  assert.ok(fs.existsSync(path.join(out, "AGENTS.md")), "the router AGENTS.md must be generated");
  const skillPath = path.join(out, "skills", "sdd-orchestrator", "SKILL.md");
  assert.ok(fs.existsSync(skillPath), "the orchestrator skill must be generated");
  const orchestratorPath = path.join(out, ".codex", "agents", "sdd-orchestrator.toml");
  assert.ok(!fs.existsSync(orchestratorPath), "orchestrator TOML agent must not be generated");

  const content = fs.readFileSync(skillPath, "utf8");
  assert.doesNotMatch(
    content,
    /do not ask blocking workflow questions as plain chat text/i,
    "a target that degrades gates to chat must not also prohibit chat gates",
  );
  assert.ok(
    content.includes("sdd-propose") || content.includes("sdd-explore") || content.includes("Propose") || content.includes("Explore"),
    "the orchestrator skill must retain delegation to phase sub-agents",
  );

  const result = validateCodex(out);
  assert.deepEqual(result.errors, [], `codex payload must validate cleanly:\n${result.errors.join("\n")}`);
});

test("validate-codex rejects AskUserQuestion residue in an existing codex tree", (t) => {
  const out = tmpOut(t);

  fs.mkdirSync(path.join(out, ".codex", "agents"), { recursive: true });
  fs.mkdirSync(path.join(out, "skills", "foo"), { recursive: true });

  fs.writeFileSync(
    path.join(out, "agent.md"),
    "# Orchestrator\n"
  );
  fs.writeFileSync(
    path.join(out, ".codex", "agents", "sdd-apply.toml"),
    'name = "sdd-apply"\ndescription = "d"\nsandbox_mode = "workspace-write"\ndeveloper_instructions = """clean"""\n'
  );
  fs.writeFileSync(path.join(out, "skills", "foo", "SKILL.md"), "AskUserQuestion must not survive here.\n");

  const result = validateCodex(out);

  assert.match(result.errors.join("\n"), /AskUserQuestion/i);
});

test("real repo: codex ships every source context-doc skill file unchanged, regardless of command-name overlap", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  const sourceSkills = walk(ROOT, "skills").filter((rel) => rel.endsWith(".md") && !isExtraSkillPath(rel));
  assert.ok(sourceSkills.length > 0, "source must contain skills to test");
  for (const rel of sourceSkills) {
    // skills/commands/ is the reserved namespace for command-derived skills
    // (REQ-codex-target-004); no real source skill lives there today, but the
    // separation itself is what prevents the collision this test guards.
    assert.ok(fs.existsSync(path.join(out, rel)), `context-doc skill dropped from codex output: ${rel}`);
  }
});

// Resolved design-mismatch (see apply-progress.md / appr-003): commandFile.format:"skill"
// now emits every commands/<name>.prompt.md to skills/commands/<name>/SKILL.md,
// namespaced away from the repo's pre-existing skills/<name>/SKILL.md convention
// (phase-agent-loaded context docs, referenced by literal path from agent prose
// across ALL targets). 15 of the 18 SDD commands share their base name with an
// existing skills/<name>/ folder; this test asserts BOTH files coexist at two
// distinct paths with distinct content, per REQ-codex-target-004 Scenario
// "Command-derived skill does not collide with existing context-doc skill".
test("real repo: codex command-derived skill coexists with an existing context-doc skill of the same base name, without collision", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  const sourceSkillNames = new Set(walk(ROOT, "skills").map((rel) => rel.split("/")[1]));
  const collidingCommands = walk(ROOT, "commands")
    .filter((rel) => rel.endsWith(".prompt.md"))
    .map((rel) => rel.slice("commands/".length, rel.length - ".prompt.md".length))
    .filter((base) => sourceSkillNames.has(base));

  assert.ok(collidingCommands.length > 0, "fixture assumption: at least one command must collide with an existing skill name");

  for (const base of collidingCommands) {
    const commandSkillPath = path.join(out, "skills", "commands", base, "SKILL.md");
    const contextDocPath = path.join(out, "skills", base, "SKILL.md");
    assert.ok(fs.existsSync(commandSkillPath), `command-derived skill missing: skills/commands/${base}/SKILL.md`);
    assert.ok(fs.existsSync(contextDocPath), `context-doc skill missing: skills/${base}/SKILL.md`);
    const commandSkill = fs.readFileSync(commandSkillPath, "utf8");
    assert.match(
      commandSkill,
      /Spawn the `[^`]+` agent|Load the `sdd-orchestrator` skill once/,
      `skills/commands/${base}/SKILL.md must carry the command-derived routing instruction`
    );
  }
});

test("real repo: codex emits every source agent as TOML outside the plugin bundle", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  const sourceAgents = walk(ROOT, "agents").filter((rel) => rel.endsWith(".agent.md"));
  assert.ok(sourceAgents.length > 0, "source must contain agents to test");
  for (const rel of sourceAgents) {
    const base = rel.slice("agents/".length, rel.length - ".agent.md".length);
    if (base === "sdd-orchestrator") {
      assert.ok(
        fs.existsSync(path.join(out, "skills", "sdd-orchestrator", "SKILL.md")),
        `orchestrator agent must be emitted as the sdd-orchestrator skill`
      );
      continue;
    }
    assert.ok(
      fs.existsSync(path.join(out, ".codex", "agents", `${base}.toml`)),
      `agent not emitted as TOML: .codex/agents/${base}.toml`
    );
  }
});

test("real repo: codex synthesizes AGENTS.md from the global rules only", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  assert.ok(fs.existsSync(path.join(out, "AGENTS.md")), "AGENTS.md must be synthesized in codex output (E0.4)");
  assert.ok(!fs.existsSync(path.join(out, "rules")), "rules/ must not survive in codex output");
});

test("real repo: no AskUserQuestion residue survives anywhere in the codex tree", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false, withSdd: true });

  for (const file of walk(out)) {
    if (!file.endsWith(".md") && !file.endsWith(".toml")) {
      continue;
    }
    const text = fs.readFileSync(path.join(out, file), "utf8");
    assert.doesNotMatch(text, /AskUserQuestion/, `AskUserQuestion residue in ${file}`);
  }
});

test("real repo: github-copilot output passes its own validator", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "github-copilot", outDir: out, validate: false, withSdd: true });

  const result = validate(out);

  assert.deepEqual(result.errors, [], `validator errors:\n${result.errors.join("\n")}`);
});

test("real repo: cursor output passes its own validator with no agent ask/abstract residue", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "cursor", outDir: out, validate: false, withSdd: true });

  const result = validateCursor(out);
  assert.deepEqual(result.errors, [], `validator errors:\n${result.errors.join("\n")}`);

  const agentsDir = path.join(out, "agents");
  const agentFiles = fs.readdirSync(agentsDir).filter((name) => name.endsWith(".md"));
  assert.ok(agentFiles.length > 0, "cursor must emit agents");
  for (const name of agentFiles) {
    const text = fs.readFileSync(path.join(agentsDir, name), "utf8");
    assert.doesNotMatch(text, /vscode\//i, `vscode residue in ${name}`);
    assert.doesNotMatch(text, /\bAskUserQuestion\b/, `AskUserQuestion residue in ${name}`);
    assert.doesNotMatch(text, /`(read|edit|search|execute|agent)`/, `abstract tool residue in ${name}`);
    const fm = parse(text).frontmatter;
    // E4.12: ospec ships no Cursor model, so every agent inherits.
    assert.equal(getField(fm, "model"), null, `${name} must inherit the session model`);
  }
  assert.ok(!fs.existsSync(path.join(out, "rules", "agents-protocol.mdc")), "the repository's AGENTS.md is not distributed (E0.2)");
});

test("real repo: cursor commands may retain ${input:} without failing the validator", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "cursor", outDir: out, validate: false, withSdd: true });
  const commandsDir = path.join(out, "commands");
  const commandFiles = fs.readdirSync(commandsDir).filter((name) => name.endsWith(".md"));
  assert.ok(commandFiles.some((name) => /\$\{input:/.test(fs.readFileSync(path.join(commandsDir, name), "utf8"))), "fixture expects ${input:} in at least one command");
  assert.deepEqual(validateCursor(out).errors, []);
});

test("real repo: opencode output passes its own validator", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true });

  const result = validateOpencode(out);

  assert.deepEqual(result.errors, [], `validator errors:\n${result.errors.join("\n")}`);
});

test("real repo: opencode ships every source skill file under .opencode/skills", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true });

  const sourceSkills = walk(ROOT, "skills").filter((rel) => rel.endsWith(".md") && !isExtraSkillPath(rel));
  assert.ok(sourceSkills.length > 0, "source must contain skills to test");
  for (const rel of sourceSkills) {
    assert.ok(fs.existsSync(path.join(out, ".opencode", rel)), `skill dropped from opencode output: .opencode/${rel}`);
  }
});

test("real repo: opencode plugin bridges ospec-hooks binary with correct subcommands", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true });

  const plugin = fs.readFileSync(path.join(out, ".opencode", "plugins", "ospec.js"), "utf8");
  // The plugin now calls the Go binary via spawnSync — not require() of JS files.
  assert.match(plugin, /spawnSync/, "plugin must use spawnSync to invoke the binary");
  assert.match(plugin, /ospec-hooks/, "plugin must reference the ospec-hooks binary");
  assert.match(plugin, /pre-tool-use/, "plugin must bridge the pre-tool-use subcommand");
  assert.match(plugin, /session-start/, "plugin must bridge the session-start subcommand");
  // JS hook scripts still ship in the tree (fallback). Verify they are present.
  for (const rel of ["scripts/hooks/pre-tool-use.js", "scripts/hooks/session-start.js"]) {
    assert.ok(fs.existsSync(path.join(out, rel)), `fallback script not shipped: ${rel}`);
  }
});

test("real repo: github-copilot ships every source skill file", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "github-copilot", outDir: out, validate: false, withSdd: true });

  const sourceSkills = walk(ROOT, "skills").filter((rel) => rel.endsWith(".md") && !isExtraSkillPath(rel));
  assert.ok(sourceSkills.length > 0, "source must contain skills to test");
  for (const rel of sourceSkills) {
    assert.ok(fs.existsSync(path.join(out, rel)), `skill dropped from github-copilot output: ${rel}`);
  }
});

test("real repo: every skill a phase agent says to load exists in github-copilot output", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "github-copilot", outDir: out, validate: false, withSdd: true });

  const agentDir = path.join(out, ".github", "agents");
  // The orchestrator names its _shared handlers through the install-time marker (E0.4 b).
  const reference = /`((?:skills\/|__OSPEC_SHARED_DIR__\/)[^`]+\.md)`/g;
  let checked = 0;
  for (const file of walk(agentDir)) {
    const text = fs.readFileSync(path.join(agentDir, file), "utf8");
    for (const match of text.matchAll(reference)) {
      const rel = match[1].replace(/^__OSPEC_SHARED_DIR__\//, "skills/_shared/");
      assert.ok(fs.existsSync(path.join(out, rel)), `${file} loads ${rel}, but it is not shipped`);
      checked += 1;
    }
  }
  assert.ok(checked > 0, "expected at least one agent to reference a skill file");
});

test("real repo: no foreign vscode/ namespace survives in the claude tree", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "claude", outDir: out, validate: false, withSdd: true });

  for (const file of walk(out)) {
    if (!file.endsWith(".md")) {
      continue;
    }
    const text = fs.readFileSync(path.join(out, file), "utf8");
    assert.doesNotMatch(text, /vscode\//, `vscode/ namespace residue in ${file}`);
  }
});

test("real repo: sdd-clarify agent propagates to all four targets", (t) => {
  const targetPaths = {
    claude: "agents/sdd-clarify.md",
    vscode: "agents/sdd-clarify.agent.md",
    "github-copilot": ".github/agents/sdd-clarify.agent.md",
    opencode: ".opencode/agents/sdd-clarify.md",
  };

  for (const [target, expectedPath] of Object.entries(targetPaths)) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    assert.ok(
      fs.existsSync(path.join(out, expectedPath)),
      `sdd-clarify agent missing from ${target} output at ${expectedPath}`
    );
  }
});

test("real repo: sdd-clarify skill propagates to opencode and github-copilot", (t) => {
  for (const target of ["opencode", "github-copilot"]) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    const skillRel = target === "opencode" ? ".opencode/skills/sdd-clarify/SKILL.md" : "skills/sdd-clarify/SKILL.md";
    assert.ok(
      fs.existsSync(path.join(out, skillRel)),
      `sdd-clarify SKILL.md missing from ${target} output`
    );
  }
});

test("real repo: all six targets preserve the signal-driven clarify gate", (t) => {
  const orchestratorPaths = {
    claude: "skills/sdd-orchestrator/SKILL.md",
    vscode: "agents/sdd-orchestrator.agent.md",
    "github-copilot": ".github/agents/sdd-orchestrator.agent.md",
    opencode: ".opencode/agents/ospec-workflow.md",
    codex: "skills/sdd-orchestrator/SKILL.md",
    cursor: "agents/sdd-orchestrator.md",
  };

  for (const [target, relativeOrchestratorPath] of Object.entries(orchestratorPaths)) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });

    const orchestratorPath = path.join(out, relativeOrchestratorPath);
    assert.ok(fs.existsSync(orchestratorPath), `${target} orchestrator missing`);
    const orchestrator = fs.readFileSync(orchestratorPath, "utf8");
    assert.match(orchestrator, /residual_ambiguity/, `${target}: signal anchor missing`);
    assert.match(
      orchestrator,
      /validateEnvelope\(envelope, \{ phase: "sdd-spec" \}\)/,
      `${target}: phase-aware validation missing`,
    );
    assert.match(orchestrator, /sdd-spec contract remediation/i, `${target}: fail-closed reason missing`);
    assert.match(
      orchestrator,
      /dispatch neither `sdd-clarify` nor `sdd-design`/i,
      `${target}: downstream halt missing`,
    );
    assert.doesNotMatch(orchestrator, /validate-phase[^\n]*sdd-clarify/i);

    const skillsBase = target === "opencode" ? path.join(out, ".opencode", "skills") : path.join(out, "skills");
    const handler = fs.readFileSync(
      path.join(skillsBase, "_shared", "clarify-routing.md"),
      "utf8",
    );
    assert.match(handler, /function shouldRunClarify\(signals\)/, `${target}: predicate missing`);
    assert.match(
      handler,
      /\| false \+ empty arrays \| skip \| skipped \| sdd-design \|/,
      `${target}: deterministic skipped-state outcome missing`,
    );
    assert.match(
      handler,
      /\| true or any non-empty array \| run clarify \| done or blocked \| sdd-design or user gate \|/,
      `${target}: deterministic run-state outcome missing`,
    );
  }
});

test("real repo: all six targets preserve D2 intent-briefing landmarks", (t) => {
  const orchestratorPaths = {
    claude: "skills/sdd-orchestrator/SKILL.md",
    vscode: "agents/sdd-orchestrator.agent.md",
    "github-copilot": ".github/agents/sdd-orchestrator.agent.md",
    opencode: ".opencode/agents/ospec-workflow.md",
    codex: "skills/sdd-orchestrator/SKILL.md",
    cursor: "agents/sdd-orchestrator.md",
  };

  for (const [target, relativeOrchestratorPath] of Object.entries(orchestratorPaths)) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });

    const orchestratorPath = path.join(out, relativeOrchestratorPath);
    assert.ok(fs.existsSync(orchestratorPath), `${target} orchestrator missing`);
    const orchestrator = fs.readFileSync(orchestratorPath, "utf8");
    assert.doesNotMatch(orchestrator, /NOT vague/, `${target}: skip-if-specific 'NOT vague' must be gone`);
    assert.doesNotMatch(orchestrator, /skip this step/, `${target}: skip-if-specific 'skip this step' must be gone`);
    assert.doesNotMatch(
      orchestrator,
      /proceed directly to Change Classification/,
      `${target}: skip-if-specific direct classify must be gone`,
    );
    assert.match(orchestrator, /cap 2 corrections|2 corrections/i, `${target}: cap 2 missing`);
    assert.match(orchestrator, /gate:\s*intent-briefing/, `${target}: persist-before-classify gate missing`);
    assert.match(orchestrator, /BEFORE `classifyChange`/i, `${target}: persist-before-classify order missing`);
  }
});

test("real repo: the handbook skill and its web scaffold ship in every install; its delegate agent ships only with SDD", (t) => {
  const targetPaths = {
    claude: "agents/handbook.md",
    vscode: "agents/handbook.agent.md",
    "github-copilot": ".github/agents/handbook.agent.md",
    opencode: ".opencode/agents/handbook.md",
  };

  for (const [target, expectedPath] of Object.entries(targetPaths)) {
    const plain = tmpOut(t);
    const skillsBase = target === "opencode" ? path.join(plain, ".opencode", "skills") : path.join(plain, "skills");
    runConfigure({ sourceDir: ROOT, target, outDir: plain, validate: false });
    assert.ok(fs.existsSync(path.join(skillsBase, "handbook", "SKILL.md")), `${target}: the handbook skill ships in every install`);
    assert.ok(
      fs.existsSync(path.join(skillsBase, "handbook", "assets", "web-doc-template", "scripts", "sync-handbook.mjs")),
      `${target}: the web scaffold ships with the handbook skill`
    );
    assert.ok(!fs.existsSync(path.join(plain, expectedPath)), `${target}: the handbook agent is the SDD orchestrator's delegate`);
    assert.ok(!fs.existsSync(path.join(skillsBase, "sdd-document")), `${target}: sdd-document is gone`);

    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    assert.ok(fs.existsSync(path.join(out, expectedPath)), `handbook agent missing from ${target} output at ${expectedPath}`);
    assert.match(fs.readFileSync(path.join(out, expectedPath), "utf8"), /Delegated/, `${target}: the agent runs the skill's Delegated mode`);
  }
});

test("real repo: foundation runs without SDD; its delegate agent ships with SDD and never installs a MarkItDown server", (t) => {
  const targetPaths = {
    claude: "agents/foundation.md",
    vscode: "agents/foundation.agent.md",
    "github-copilot": ".github/agents/foundation.agent.md",
    opencode: ".opencode/agents/foundation.md",
  };

  for (const [target, expectedPath] of Object.entries(targetPaths)) {
    const plain = tmpOut(t);
    const skillsBase = target === "opencode" ? path.join(plain, ".opencode", "skills") : path.join(plain, "skills");
    runConfigure({ sourceDir: ROOT, target, outDir: plain, validate: false });
    assert.ok(fs.existsSync(path.join(skillsBase, "foundation", "SKILL.md")), `${target}: the foundation skill ships in every install`);
    assert.ok(!fs.existsSync(path.join(plain, expectedPath)), `${target}: the foundation agent is the SDD orchestrator's delegate`);

    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    assert.ok(fs.existsSync(path.join(out, expectedPath)), `foundation agent missing from ${target} output at ${expectedPath}`);

    const text = fs.readFileSync(path.join(out, expectedPath), "utf8");
    assert.match(text, /convert_to_markdown/, `foundation agent (${target}) must reference the MarkItDown convert_to_markdown tool`);
    assert.match(text, /never\s+install\s+or\s+register\s+a\s+server/, `foundation agent (${target}) must not install MCP servers itself`);
  }
});

test("real repo: orchestrator brownfield route replaces standalone Baseline Advisory", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "vscode", outDir: out, validate: false, withSdd: true });

  const orchestratorPath = path.join(out, "agents", "sdd-orchestrator.agent.md");
  assert.ok(
    fs.existsSync(orchestratorPath),
    "sdd-orchestrator.agent.md missing from vscode output"
  );

  const text = fs.readFileSync(orchestratorPath, "utf8");
  assert.doesNotMatch(
    text,
    /### Baseline Advisory \(optional, brownfield repos only\)/,
    "sdd-orchestrator must NOT contain the standalone Baseline Advisory heading"
  );
  assert.match(
    text,
    /Brownfield Route Handler/,
    "sdd-orchestrator must contain Brownfield Route Handler section"
  );
});

test("real repo: E0.3 (d) retired v1 review lenses are not distributed to any target", (t) => {
  const retired = ["review-risk", "review-readability", "review-reliability", "review-resilience"];
  for (const target of ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor", "antigravity"]) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    const files = fs.readdirSync(out, { recursive: true }).map((rel) => String(rel).replace(/\\/g, "/"));
    for (const name of retired) {
      const leaked = files.filter((rel) => rel.split("/").some((part) => part === name || part.startsWith(`${name}.`)));
      assert.deepEqual(leaked, [], `${name} leaked into ${target} output`);
    }
  }
});

// config.yaml is tracked by git and normally present, but this guard self-skips the
// live-config assertion defensively when the file is absent for any reason (matching
// e2e.test.js); the matchConditions/parser behavior itself is covered deterministically
// by the route-dispatcher unit tests.
const LIVE_CONFIG_PATH = path.join(ROOT, "openspec", "config.yaml");
const HAS_LIVE_CONFIG = fs.existsSync(LIVE_CONFIG_PATH);

test(
  "real repo: live brownfield routing entry matches brownfield ctx and rejects baselined ctx",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present (unexpected; local dev only)" },
  () => {
  // (a) read live config.yaml from repo root
  const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");

  // (b) parse and find brownfield entry
  const parsed = parseRoutingTable(content);
  const brownfield = parsed.find((r) => r.name === "brownfield");
  assert.ok(brownfield, "brownfield route must exist in openspec/config.yaml");

  const { conditions } = brownfield;

  // (c) match mode is 'any'
  assert.equal(conditions.match, "any", "brownfield conditions.match must be 'any'");

  // (d) baseline.status is JS array ['pending', 'partial']
  assert.deepEqual(
    conditions["baseline.status"],
    ["pending", "partial"],
    "brownfield conditions baseline.status must deep-equal ['pending','partial']",
  );

  // (e) specs_empty_with_code is native boolean true
  assert.equal(conditions.specs_empty_with_code, true);
  assert.equal(typeof conditions.specs_empty_with_code, "boolean", "specs_empty_with_code must be a boolean");

  // (f) code_without_specs is native boolean true
  assert.equal(conditions.code_without_specs, true);
  assert.equal(typeof conditions.code_without_specs, "boolean", "code_without_specs must be a boolean");

  // (g) matchConditions with pending baseline returns true
  assert.equal(
    matchConditions(conditions, { "baseline.status": "pending" }),
    true,
    "brownfield conditions must match a pending-baseline ctx",
  );

  // (h) matchConditions with done baseline and all signals false returns false
  assert.equal(
    matchConditions(conditions, {
      "baseline.status": "done",
      specs_empty_with_code: false,
      code_without_specs: false,
    }),
    false,
    "brownfield conditions must NOT match a done-baseline ctx with all signals false",
  );

  // (i) validateRouteTable on the full parsed table returns valid: true
  const tableResult = validateRouteTable(parsed);
  assert.equal(
    tableResult.valid,
    true,
    `routing table must be valid after C1 update; errors: ${JSON.stringify(tableResult.errors)}`,
  );
});

test(
  "real repo: live bugfix/refactor/hotfix routing entries match a native-boolean ctx (I2 regression lock)",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present (unexpected; local dev only)" },
  () => {
    // (a) read live config.yaml from repo root
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");

    // (b) parse and find the three explicit-intent routes
    const parsed = parseRoutingTable(content);
    const bugfix = parsed.find((r) => r.name === "bugfix");
    const refactor = parsed.find((r) => r.name === "refactor");
    const hotfix = parsed.find((r) => r.name === "hotfix");

    assert.ok(bugfix, "bugfix route must exist in openspec/config.yaml");
    assert.ok(refactor, "refactor route must exist in openspec/config.yaml");
    assert.ok(hotfix, "hotfix route must exist in openspec/config.yaml");

    // (c) parsing already coerces the residual "true" string to a native boolean
    assert.equal(bugfix.conditions.explicit_bugfix_intent, true);
    assert.equal(typeof bugfix.conditions.explicit_bugfix_intent, "boolean");
    assert.equal(refactor.conditions.explicit_refactor_intent, true);
    assert.equal(typeof refactor.conditions.explicit_refactor_intent, "boolean");
    assert.equal(hotfix.conditions.explicit_hotfix_intent, true);
    assert.equal(typeof hotfix.conditions.explicit_hotfix_intent, "boolean");

    // (d) matchConditions returns true for a ctx carrying native booleans
    assert.equal(
      matchConditions(bugfix.conditions, { explicit_bugfix_intent: true }),
      true,
      "bugfix conditions must match a native-boolean explicit_bugfix_intent ctx",
    );
    assert.equal(
      matchConditions(refactor.conditions, { explicit_refactor_intent: true }),
      true,
      "refactor conditions must match a native-boolean explicit_refactor_intent ctx",
    );
    assert.equal(
      matchConditions(hotfix.conditions, { explicit_hotfix_intent: true }),
      true,
      "hotfix conditions must match a native-boolean explicit_hotfix_intent ctx",
    );
  },
);

test(
  "real repo: live routing table validates cleanly and has expanded contextual classifications and updated lite condition",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present" },
  () => {
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");
    const parsed = parseRoutingTable(content);

    const tableResult = validateRouteTable(parsed);
    assert.equal(tableResult.valid, true, `live route table must validate cleanly: ${JSON.stringify(tableResult.errors)}`);

    for (const name of ["foundation", "federated", "brownfield"]) {
      const route = parsed.find((r) => r.name === name);
      assert.ok(route, `contextual route '${name}' must exist`);
      assert.deepEqual(
        [...route.classification].sort(),
        ["high-risk", "normal", "small", "trivial"].sort(),
        `route '${name}' classification must be expanded to all tiers`
      );
    }

    const lite = parsed.find((r) => r.name === "lite");
    assert.ok(lite, "lite route must exist");
    assert.equal(lite.conditions["project.status"], "active", "lite condition must be project.status: active");
  }
);

test(
  "real repo: live route dispatch selects lite for small change in active repo and standard for normal",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present" },
  () => {
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");
    const parsed = parseRoutingTable(content);

    // small change selects lite
    const smallDecision = selectRoute(parsed, {
      classification: "small",
      "project.status": "active",
    });
    assert.equal(smallDecision.name, "lite", "small change in active repo must select lite");
    assert.equal(smallDecision.status, "success");

    // trivial change selects lite
    const trivialDecision = selectRoute(parsed, {
      classification: "trivial",
      "project.status": "active",
    });
    assert.equal(trivialDecision.name, "lite", "trivial change in active repo must select lite");

    // normal change selects standard
    const normalDecision = selectRoute(parsed, {
      classification: "normal",
      "project.status": "active",
    });
    assert.equal(normalDecision.name, "standard", "normal change in active repo must select standard");
  }
);

test(
  "real repo: live route dispatch elevates small change to standard on auth or migration floor",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present" },
  () => {
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");
    const parsed = parseRoutingTable(content);

    // auth_security elevates hotfix/lite to standard
    const authDecision = selectRoute(parsed, {
      classification: "small",
      explicit_hotfix_intent: true,
      impact: { auth_security: true },
      "project.status": "active",
    });
    assert.equal(authDecision.name, "standard", "auth impact must elevate to standard");
    assert.equal(authDecision.floor, "critical");
    assert.ok(authDecision.reasons.includes("hard_floor.auth_security"));

    // data_migration elevates to standard
    const migrationDecision = selectRoute(parsed, {
      classification: "small",
      impact: { data_migration: true },
      "project.status": "active",
    });
    assert.equal(migrationDecision.name, "standard", "migration impact must elevate to standard");
    assert.equal(migrationDecision.floor, "critical");
    assert.ok(migrationDecision.reasons.includes("hard_floor.data_migration"));

    // public_api elevates to standard
    const apiDecision = selectRoute(parsed, {
      classification: "small",
      impact: { public_api: true },
      "project.status": "active",
    });
    assert.equal(apiDecision.name, "standard", "public API impact must elevate to standard");
    assert.equal(apiDecision.floor, "planned");
    assert.ok(apiDecision.reasons.includes("hard_floor.public_api"));
  }
);

test(
  "real repo: live route dispatch preserves brownfield precedence over lite",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present" },
  () => {
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");
    const parsed = parseRoutingTable(content);

    const decision = selectRoute(parsed, {
      classification: "small",
      "baseline.status": "pending",
      "project.status": "active",
    });
    assert.equal(decision.name, "brownfield", "brownfield must take precedence over lite");
  }
);

test(
  "real repo: live route dispatch preserves persisted route on continuation and blocks on late floor violation",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present" },
  () => {
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");
    const parsed = parseRoutingTable(content);

    // continuation locks persisted standard route
    const contDecision = selectRoute(
      parsed,
      { classification: "small", "project.status": "active" },
      { persistedRoute: "standard" }
    );
    assert.equal(contDecision.name, "standard");
    assert.equal(contDecision.status, "success");

    // late discovery of auth impact on lite halts with blocker
    const blockDecision = selectRoute(
      parsed,
      { classification: "small", impact: { auth_security: true }, "project.status": "active" },
      { persistedRoute: "lite" }
    );
    assert.equal(blockDecision.status, "blocked");
    assert.equal(blockDecision.blocker_type, "needs_user_decision");
    assert.equal(blockDecision.name, "lite");
    assert.equal(blockDecision.floor, "critical");
  }
);

test(
  "real repo: orchestrator canonical route dispatch anchors present and legacy algorithm absent",
  () => {
    const orchestratorPath = path.join(ROOT, "agents", "sdd-orchestrator.agent.md");
    const text = fs.readFileSync(orchestratorPath, "utf8");

    assert.match(text, /selectRoute\(routes, ctx, \{ persistedRoute \}\)/, "must reference selectRoute canonical dispatch");
    assert.match(text, /sdd route-dispatch/, "must reference the dispatch CLI");
    assert.doesNotMatch(text, /Walk the route table top-to-bottom/i, "legacy walk-the-table algorithm must be absent");
  }
);

test(
  "real repo: live route dispatch preserves brownfield contextual prerequisite under critical floor",
  { skip: HAS_LIVE_CONFIG ? false : "openspec/config.yaml not present" },
  () => {
    const content = fs.readFileSync(LIVE_CONFIG_PATH, "utf8");
    const parsed = parseRoutingTable(content);

    const decision = selectRoute(parsed, {
      classification: "small",
      "baseline.status": "pending",
      "project.status": "active",
      impact: { auth_security: true },
    });
    assert.equal(decision.name, "brownfield", "brownfield must take precedence even under critical floor");
    assert.equal(decision.floor, "critical");
    assert.equal(decision.status, "success");
  }
);

test("real repo: orchestrator pointer-table refs resolve and handler sentinels absent from body", () => {
  // Read the orchestrator source file from ROOT (not a dist target)
  const orchestratorPath = path.join(ROOT, "agents", "sdd-orchestrator.agent.md");
  assert.ok(fs.existsSync(orchestratorPath), "sdd-orchestrator.agent.md must exist at agents/");
  const text = fs.readFileSync(orchestratorPath, "utf8");
  const lines = text.split("\n");

  // Guard: body must be below 500 lines after the C2 thinning (ratchet against re-inlining)
  assert.ok(
    lines.length < 500,
    `orchestrator body must be < 500 lines; got ${lines.length}`
  );

  // Sentinel absence: these strings must NOT appear in the orchestrator body after extraction
  assert.doesNotMatch(text, /_brownfield_advisory_shown/, "brownfield sentinel must not be inline in orchestrator body");
  assert.doesNotMatch(text, /findings_summary/, "4R sentinel must not be inline in orchestrator body");
  assert.doesNotMatch(text, /federation-baseline-orchestrator/, "federation sentinel must not be inline in orchestrator body");
  assert.doesNotMatch(text, /planExecution/, "lifecycle sentinel planExecution must not be inline in orchestrator body");
  assert.doesNotMatch(text, /before-task\.occurrences/, "lifecycle sentinel before-task.occurrences must not be inline in orchestrator body");
  assert.doesNotMatch(text, /Two-place override/, "archive sentinel Two-place override must not be inline in orchestrator body");
  assert.doesNotMatch(text, /parseQualityGates/, "archive sentinel parseQualityGates must not be inline in orchestrator body");
  assert.doesNotMatch(text, /"label": "ask-on-risk"/, "delivery-strategy question JSON must not be inline in orchestrator body");
  assert.doesNotMatch(text, /"label": "Chained PRs"/, "review-workload question JSON must not be inline in orchestrator body");
  assert.doesNotMatch(text, /"blocker_type": "needs_user_decision"/, "blocked-envelope JSON example must not be inline in orchestrator body");
  assert.doesNotMatch(text, /Intercept the block/, "gaps-resolution handler steps must not be inline in orchestrator body");
  assert.doesNotMatch(text, /questions_asked/, "clarify gate handling steps must not be inline in orchestrator body");
  assert.doesNotMatch(text, /Acknowledge and close the route anyway/, "handbook-route boundary halt gate wording must not be inline in orchestrator body");
  assert.doesNotMatch(text, /archive-transaction-run\.js|sdd archive-transaction/, "archive move-completion sentinel must not be inline in orchestrator body");
  assert.doesNotMatch(text, /halt with the source directory left intact/, "archive move-completion sentinel 'halt with the source directory left intact' must not be inline in orchestrator body");

  // Pointer table: extract skills/_shared/*.md refs and verify each resolves to an existing file
  const refRegex = /`(skills\/_shared\/[^`]+\.md)`/g;
  const refs = [...text.matchAll(refRegex)].map((m) => m[1]);
  assert.ok(refs.length > 0, "orchestrator must reference at least one skills/_shared/*.md file via pointer table");
  for (const ref of refs) {
    assert.ok(
      fs.existsSync(path.join(ROOT, ref)),
      `pointer-table ref \`${ref}\` in orchestrator must resolve to an existing file`
    );
  }

  // Sentinel migration: each sentinel must be present in its designated _shared/ file
  const sentinelFiles = [
    { sentinel: "_brownfield_advisory_shown", file: "skills/_shared/route-brownfield.md" },
    { sentinel: "findings_summary", file: "skills/_shared/gate-4r-review.md" },
    { sentinel: "federation-baseline-orchestrator", file: "skills/_shared/route-federation.md" },
    { sentinel: "planExecution", file: "skills/_shared/dispatch-lifecycle-hooks.md" },
    { sentinel: "before-task.occurrences", file: "skills/_shared/dispatch-lifecycle-hooks.md" },
    { sentinel: "Two-place override", file: "skills/_shared/gate-archive-quality.md" },
    { sentinel: "parseQualityGates", file: "skills/_shared/gate-archive-quality.md" },
    { sentinel: "sdd archive-transaction", file: "skills/_shared/gate-archive-quality.md" },
    { sentinel: "halt with the source directory left intact", file: "skills/_shared/gate-archive-quality.md" },
    { sentinel: '"label": "ask-on-risk"', file: "skills/_shared/question-shapes.md" },
    { sentinel: '"label": "Chained PRs"', file: "skills/_shared/question-shapes.md" },
    { sentinel: '"blocker_type": "needs_user_decision"', file: "skills/_shared/question-shapes.md" },
    { sentinel: "Intercept the block", file: "skills/_shared/gaps-resolution.md" },
    { sentinel: "questions_asked", file: "skills/_shared/clarify-routing.md" },
    { sentinel: "Acknowledge and close the route anyway", file: "skills/_shared/route-handbook.md" },
  ];
  for (const { sentinel, file } of sentinelFiles) {
    const filePath = path.join(ROOT, file);
    assert.ok(fs.existsSync(filePath), `${file} must exist (sentinel migration target)`);
    const fileText = fs.readFileSync(filePath, "utf8");
    const escapedSentinel = sentinel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      fileText,
      new RegExp(escapedSentinel),
      `sentinel "${sentinel}" must be present in ${file} after migration`
    );
  }
});

test("real repo: all seven targets include scripts/route-dispatch-run.js and its runtime dependencies", (t) => {
  const targets = ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor", "antigravity"];
  for (const target of targets) {
    const out = tmpOut(t);
    const result = runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    assert.ok(result.files.length > 0, `${target} produced no files`);

    const runnerRel = "scripts/route-dispatch-run.js";
    assert.ok(
      result.files.some((file) => file.path === runnerRel),
      `${target} dropped canonical dispatch runner ${runnerRel}`,
    );

    const requiredRuntimeLibs = [
      "scripts/lib/route-dispatcher.js",
      "scripts/lib/change-classification.js",
      "scripts/lib/archive-plan.js",
    ];
    for (const libRel of requiredRuntimeLibs) {
      assert.ok(
        result.files.some((file) => file.path === libRel),
        `${target} dropped runtime dependency ${libRel} required by dispatch runner`,
      );
    }
  }
});

test("real repo: every target ships the ospec CLI and it runs from the generated output", (t) => {
  const targets = ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor", "antigravity"];
  for (const target of targets) {
    const out = tmpOut(t);
    const result = runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    for (const rel of [
      "bin/ospec",
      "bin/ospec.cmd",
      "scripts/ospec.js",
      "scripts/lib/idd-store.js",
      "scripts/lib/idd-contract.js",
      "scripts/lib/idd-signals.js",
      "scripts/lib/idd-workspace.js",
      "scripts/lib/change-classification.js",
    ]) {
      assert.ok(result.files.some((file) => file.path === rel), `${target} dropped ${rel}`);
    }
    if (target !== "claude") continue;
    const project = tmpOut(t);
    // A change opens only inside a git work tree (E4.8).
    execFileSync("git", ["-C", project, "init", "-q", "-b", "main"]);
    const output = execFileSync(process.execPath, [path.join(out, "scripts", "ospec.js"), "next", "--json", "--root", project], {
      encoding: "utf8",
    });
    assert.strictEqual(JSON.parse(output).next_step.action, "open-change");
    for (const rel of [
      "scripts/lib/decision-gap.js",
      "scripts/lib/decision-records.js",
      "scripts/lib/component-map.js",
      "scripts/lib/repository-evidence.js",
      "schemas/foundation/component-map/v1.schema.json",
      "schemas/foundation/component-map/v2.schema.json",
      "scripts/lib/idd-knowledge.js",
      "scripts/lib/idd-fitness.js",
      "schemas/foundation/knowledge-map/catalog.json",
      "schemas/foundation/knowledge-map/v1.schema.json",
      "schemas/foundation/knowledge-map/v2.schema.json",
      "schemas/foundation/decision-records/v1.schema.json",
    ]) {
      assert.ok(result.files.some((file) => file.path === rel), `${target} dropped ${rel}`);
    }
    const foundation = execFileSync(
      process.execPath,
      [path.join(out, "scripts", "ospec.js"), "foundation", "next", "--profile", "prototype", "--json", "--root", project],
      { encoding: "utf8" },
    );
    const round = JSON.parse(foundation);
    assert.equal(round.exists, false);
    assert.deepStrictEqual(round.round.map((slot) => slot.id), ["quality.drivers"]);
    assert.equal(fs.existsSync(path.join(project, "docs", "architecture", "knowledge-map.yaml")), false);
  }
});

test("real repo: route-dispatch-run executes directly from generated target output", (t) => {
  const out = tmpOut(t);
  runConfigure({ sourceDir: ROOT, target: "vscode", outDir: out, validate: false, withSdd: true });

  const runnerPath = path.join(out, "scripts", "route-dispatch-run.js");
  assert.ok(fs.existsSync(runnerPath), "generated vscode target must contain scripts/route-dispatch-run.js");

  const contextJson = JSON.stringify({ classification: "small" });
  const output = execFileSync(
    process.execPath,
    [runnerPath, `--workspace=${ROOT}`, `--context=${contextJson}`],
    { cwd: out, encoding: "utf8" }
  );

  const parsed = JSON.parse(output);
  assert.equal(parsed.status, "success", "execution from generated target output must return status: success");
  assert.equal(parsed.name, "lite", "execution from generated target output must select lite for small on active repo");
  assert.equal(parsed.classification, "small");
});

test("real repo: all seven profile outputs retain the compact lite artifact contract", (t) => {
  assert.equal(Object.keys(PROFILES).length, 7);
  assert.ok(Object.hasOwn(PROFILES, "antigravity"));
  const sourceConfig = fs.readFileSync(path.join(ROOT, "openspec", "config.yaml"), "utf8");
  const lite = parseRoutingTable(sourceConfig).find((route) => route.name === "lite");
  assert.deepEqual(lite.phases, ["sdd-propose", "sdd-tasks", "sdd-apply", "sdd-verify", "sdd-archive"]);

  for (const target of Object.keys(PROFILES)) {
    const out = tmpOut(t);
    runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    const text = walk(out).map((file) => fs.readFileSync(path.join(out, file), "utf8")).join("\n");

    assert.match(text, /state\.yaml\.route\.actual_route/, `${target} must retain persisted route authority`);
    for (const artifact of ["proposal-lite.md", "tasks.md", "apply-progress.md", "verify-report.md"]) {
      assert.match(text, new RegExp(artifact.replace(".", "\\.")), `${target} must retain ${artifact}`);
    }
  }
});

// E1.8: /sdd-new and /sdd-lite take the whole request as their only input, so a
// request without a change name is not split into "name" and "intent" words.
test("real repo: sdd-new and sdd-lite receive the whole request in all seven targets", (t) => {
  const wholeString = new Set(["claude", "opencode", "codex", "antigravity"]);
  for (const target of ["claude", "vscode", "github-copilot", "opencode", "codex", "cursor", "antigravity"]) {
    const out = tmpOut(t);
    const result = runConfigure({ sourceDir: ROOT, target, outDir: out, validate: false, withSdd: true });
    for (const command of ["sdd-new", "sdd-lite"]) {
      const file = result.files.find((entry) =>
        entry.path.endsWith(`/${command}.md`) || entry.path.endsWith(`/${command}.prompt.md`) ||
        entry.path === `skills/commands/${command}/SKILL.md` || entry.path === `skills/${command}/SKILL.md`);
      assert.ok(file, `${target} must ship ${command}`);
      const { frontmatter, body } = parse(file.content);
      assert.equal(getField(frontmatter, "arguments"), null, `${target} ${command} must not split the request into named arguments`);
      assert.doesNotMatch(body, /changeName|\$intent|input:intent|\$[12]\b/, `${target} ${command} must not take a name and an intent separately`);
      const placeholder = wholeString.has(target) ? "`$ARGUMENTS`" : "`${input:request}`";
      assert.ok(body.includes(`request: ${placeholder}`), `${target} ${command} must pass the whole request (${placeholder})`);
      // Both forms: `<name> <request>` keeps its name, a bare request gets a derived one.
      assert.match(body, /kebab-case name with at least one hyphen/, `${target} ${command} must say when the first word is the name`);
      assert.match(body, /derive a short kebab-case change name/, `${target} ${command} must derive the name when it is missing`);
    }
    if (target === "antigravity") {
      assert.deepEqual(result.files.filter((entry) => entry.path.startsWith("commands/")), []);
      assert.equal(result.files.some((entry) => entry.path === ".mcp.json"), false);
      for (const meta of ["sdd-continue", "sdd-ff", "sdd-lite", "sdd-new"]) {
        const entry = result.files.find((file) => file.path === `skills/${meta}/SKILL.md`);
        assert.ok(entry, `antigravity must emit skills/${meta}/SKILL.md`);
        assert.equal(getField(parse(entry.content).frontmatter, "disable-model-invocation")?.value, "true");
      }
      // Regenerating over a tree with stale .mcp.json and commands/*.prompt.md prunes both.
      fs.writeFileSync(path.join(out, ".mcp.json"), '{"legacy":true}\n');
      fs.mkdirSync(path.join(out, "commands"), { recursive: true });
      fs.writeFileSync(path.join(out, "commands", "sdd-new.prompt.md"), "stale\n");
      runConfigure({ sourceDir: ROOT, target: "antigravity", outDir: out, validate: false, withSdd: true });
      assert.equal(fs.existsSync(path.join(out, ".mcp.json")), false, "stale .mcp.json must be pruned");
      assert.equal(fs.existsSync(path.join(out, "commands", "sdd-new.prompt.md")), false, "stale commands/*.prompt.md must be pruned");
    }
  }
});
