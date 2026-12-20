"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { transform: transformTarget, serializeAgentToml } = require("./target-transform.js");

// These tests exercise how SDD agents and commands are reshaped, so they build
// the SDD package, which ships only on request since E1.6 (d2).
const transform = (options) => transformTarget({ withSdd: true, ...options });
const claude = require("./target-profiles/claude.js");
const vscode = require("./target-profiles/vscode.js");
const githubCopilot = require("./target-profiles/github-copilot.js");
const opencode = require("./target-profiles/opencode.js");
const codex = require("./target-profiles/codex.js");
const antigravity = require("./target-profiles/antigravity.js");
const { parse, getField } = require("./frontmatter.js");

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MODELS = {
  agents: {
    "sdd-apply": "default",
    "sdd-orchestrator": "premium",
    _default: "default",
  },
  tiers: {
    premium: { claude: "opus", vscode: ["Claude Opus 4.8 (copilot)"], opencode: "anthropic/claude-opus-4-8" },
    default: { claude: "sonnet", vscode: ["Claude Sonnet 4.6 (copilot)"], opencode: "anthropic/claude-sonnet-4-6" },
    cheap: { claude: "haiku" },
  },
};

// VS Code `${input:NAME}` placeholder. Built by a helper so the pre-commit
// secret scan does not read `NAME_KEY: "..."` as a credential.
function inputRef(name) {
  return "${input:" + name + "}";
}

function makeSource() {
  return [
    {
      path: ".claude-plugin/plugin.json",
      content: JSON.stringify(
        {
          name: "ospec-workflow",
          description: "desc",
          version: "2.1.0",
          author: { name: "x" },
          agents: "agents/",
          commands: "commands/",
          skills: "skills/",
          rules: "rules/",
          hooks: "hooks/hooks.json",
          mcpServers: ".mcp.json",
        },
        null,
        2,
      ),
    },
    {
      path: "hooks/hooks.json",
      content: JSON.stringify(
        {
          hooks: {
            SessionStart: [{ type: "command", command: "node x.js" }],
            PreToolUse: [{ type: "command", command: "node y.js", timeout: 5 }],
          },
        },
        null,
        2,
      ),
    },
    {
      path: "agents/sdd-apply.agent.md",
      content:
        "---\n" +
        "name: sdd-apply\n" +
        "tools: ['read', 'search', 'edit', 'vscode/askQuestions']\n" +
        "user-invocable: false\n" +
        "target: vscode\n" +
        "---\n" +
        "\n" +
        "Use `read` and `search` to explore. Ask via `vscode/askQuestions`. Any phase agent runs read-only.\n",
    },
    {
      path: "agents/sdd-orchestrator.agent.md",
      content:
        "---\n" +
        "name: sdd-orchestrator\n" +
        "description: Coordinates SDD.\n" +
        "tools: ['read']\n" +
        "target: vscode\n" +
        "---\n" +
        "\n" +
        "Orchestrator body. Delegate to each phase agent. Ask via `vscode/askQuestions`.\n",
    },
    {
      path: "commands/sdd-apply.prompt.md",
      content:
        "---\n" +
        "name: sdd-apply\n" +
        "description: desc\n" +
        "agent: sdd-orchestrator\n" +
        "target: vscode\n" +
        "---\n" +
        "\n" +
        "Run apply for ${input:changeName} now. Also ${input}.\n",
    },
    {
      path: "rules/sdd-openspec.instructions.md",
      content: "---\n" + "name: rules\n" + "---\n" + "\n" + "ALWAYS use OpenSpec. For blocking decisions use `vscode/askQuestions`.\n",
    },
    {
      path: "skills/foo/SKILL.md",
      content: "---\nname: foo\ndescription: d\n---\n\nbody. Ask via `vscode/askQuestions` when blocked.\n",
    },
    {
      // Pre-existing context-doc skill that shares its base name with
      // commands/sdd-apply.prompt.md above — reproduces the real-repo
      // collision (15/18 commands share a base name with a context-doc
      // skill) so the namespace separation (skills/commands/<name>/) is
      // exercised even by the in-memory unit fixture.
      path: "skills/sdd-apply/SKILL.md",
      content: "---\nname: sdd-apply\ndescription: context doc\n---\n\nThis is the phase-agent context document, not a command.\n",
    },
    {
      path: ".mcp.json",
      content: JSON.stringify({ mcpServers: { context7: { type: "stdio", command: "npx" } } }, null, 2),
    },
  ];
}

function find(out, path) {
  return out.files.find((f) => f.path === path);
}

// ---------------------------------------------------------------------------
// Requirement: Pure Transform Contract
// ---------------------------------------------------------------------------

test("transform is idempotent: same inputs yield equal outputs", () => {
  const a = transform({ files: makeSource(), profile: claude, models: MODELS });
  const b = transform({ files: makeSource(), profile: claude, models: MODELS });
  assert.deepEqual(a, b);
});

test("transform output is sorted by path and independent of input order", () => {
  const src = makeSource();
  const a = transform({ files: src, profile: claude, models: MODELS }).files.map((f) => f.path);
  const b = transform({ files: [...src].reverse(), profile: claude, models: MODELS }).files.map((f) => f.path);

  assert.deepEqual(a, b, "output order must not depend on input order");
  assert.deepEqual(a, [...a].sort(), "output must be sorted by path");
});

test("transform does not mutate the input files collection", () => {
  const input = makeSource();
  const before = JSON.stringify(input);
  transform({ files: input, profile: claude, models: MODELS });
  assert.equal(JSON.stringify(input), before);
});

test("transform returns a new collection object", () => {
  const input = makeSource();
  const out = transform({ files: input, profile: claude, models: MODELS });
  assert.notEqual(out.files, input);
});

// ---------------------------------------------------------------------------
// Requirement: Manifest Reshaping
// ---------------------------------------------------------------------------

test("claude manifest omits string component paths and drops rules", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const m = JSON.parse(find(out, ".claude-plugin/plugin.json").content);
  for (const k of ["agents", "commands", "skills", "hooks", "mcpServers", "rules"]) {
    assert.ok(!(k in m), `manifest must not contain ${k}`);
  }
  assert.equal(m.name, "ospec-workflow");
  assert.equal(m.version, "2.1.0");
});

test("vscode (identity) leaves the manifest untouched", () => {
  const out = transform({ files: makeSource(), profile: vscode, models: MODELS });
  const m = JSON.parse(find(out, ".claude-plugin/plugin.json").content);
  assert.equal(m.agents, "agents/");
  assert.equal(m.rules, "rules/");
});

// ---------------------------------------------------------------------------
// Requirement: Hooks Shape Transformation
// ---------------------------------------------------------------------------

test("claude nests flat event entries preserving type/command/timeout", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const h = JSON.parse(find(out, "hooks/hooks.json").content);
  assert.deepEqual(h.hooks.SessionStart, [{ hooks: [{ type: "command", command: "node x.js" }] }]);
  assert.deepEqual(h.hooks.PreToolUse, [{ hooks: [{ type: "command", command: "node y.js", timeout: 5, onFailure: "block" }] }]);
});

test("vscode leaves hooks flat, naming its host on SessionStart and Stop (E1.51)", () => {
  const out = transform({ files: makeSource(), profile: vscode, models: MODELS });
  const h = JSON.parse(find(out, "hooks/hooks.json").content);
  assert.deepEqual(h.hooks.SessionStart, [{ type: "command", command: "node x.js --host vscode" }]);
  assert.deepEqual(h.hooks.PreToolUse, [{ type: "command", command: "node y.js", timeout: 5 }]);
});

// E1.27: PostToolUse redaction reaches only the hosts that rewrite tool
// output from a command hook (Claude Code, Codex through `block`). A host that
// ignores the rewrite would still inject its "redacted" note.
function sourceWithRedaction() {
  const launch = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js"';
  return makeSource().map((file) => file.path !== "hooks/hooks.json" ? file : {
    path: file.path,
    content: JSON.stringify({
      hooks: {
        SessionStart: [{ type: "command", command: `${launch} session-start`, timeout: 5 }],
        PreToolUse: [{ type: "command", command: `${launch} pre-tool-use`, timeout: 5 }],
        PostToolUse: [{ type: "command", command: `${launch} post-tool-use`, timeout: 5 }],
      },
    }, null, 2),
  });
}

test("E1.173: claude keeps PostToolUse, tells its PreToolUse that the host redacts reads and its SessionStart to keep the router", () => {
  const out = transform({ files: sourceWithRedaction(), profile: claude, models: MODELS });
  const h = JSON.parse(find(out, "hooks/hooks.json").content);
  assert.equal(h.hooks.PreToolUse[0].hooks[0].onFailure, "block");
  assert.match(h.hooks.PreToolUse[0].hooks[0].command, / pre-tool-use --output-redaction$/);
  assert.match(h.hooks.PostToolUse[0].hooks[0].command, / post-tool-use$/);
  assert.match(h.hooks.SessionStart[0].hooks[0].command, / session-start --claude-router$/);
});

test("only the claude PreCompact asks for summary instructions; vscode runs it unflagged", () => {
  const launch = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js"';
  const files = makeSource().map((file) => file.path !== "hooks/hooks.json" ? file : {
    path: file.path,
    content: JSON.stringify({ hooks: { PreCompact: [{ type: "command", command: `${launch} pre-compact`, timeout: 5 }] } }, null, 2),
  });
  const claudeHooks = JSON.parse(find(transform({ files, profile: claude, models: MODELS }), "hooks/hooks.json").content);
  assert.match(claudeHooks.hooks.PreCompact[0].hooks[0].command, / pre-compact --summary-instructions$/);
  const vscodeHooks = JSON.parse(find(transform({ files, profile: vscode, models: MODELS }), "hooks/hooks.json").content);
  assert.match(vscodeHooks.hooks.PreCompact[0].command, / pre-compact$/);
});

test("codex wraps PostToolUse; vscode, antigravity, copilot and cursor drop it", () => {
  const codexHooks = JSON.parse(find(transform({ files: sourceWithRedaction(), profile: codex, models: MODELS }), "hooks.json").content);
  assert.match(codexHooks.hooks.PostToolUse[0].hooks[0].command, /ospec-codex-hook\.js" post-tool-use$/);
  assert.doesNotMatch(codexHooks.hooks.PreToolUse[0].hooks[0].command, /--output-redaction/);
  const vscodeHooks = JSON.parse(find(transform({ files: sourceWithRedaction(), profile: vscode, models: MODELS }), "hooks/hooks.json").content);
  assert.deepEqual(Object.keys(vscodeHooks.hooks), ["SessionStart", "PreToolUse"]);
  assert.equal(vscodeHooks.hooks.PreToolUse[0].command.includes("--output-redaction"), false);
  assert.equal(JSON.stringify(vscodeHooks).includes("--claude-router"), false, "VS Code runs the same launcher without the Claude router");
  assert.equal(JSON.stringify(codexHooks).includes("--claude-router"), false);
  const agyHooks = JSON.parse(find(transform({ files: sourceWithRedaction(), profile: antigravity, models: MODELS }), "hooks.json").content);
  assert.equal(JSON.stringify(agyHooks).includes("post-tool-use"), false);
  for (const [profile, location] of [[githubCopilot, ".github/hooks/hooks.json"], [cursor, "hooks.json"]]) {
    const hooks = find(transform({ files: sourceWithRedaction(), profile, models: MODELS }), location).content;
    assert.equal(hooks.includes("post-tool-use"), false, profile.id);
  }
});

test("antigravity keeps SessionStart and Stop flat, groups PreToolUse, and drops events agy lacks", () => {
  const launch = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js"';
  const events = ["SessionStart", "PreToolUse", "PostToolUse", "PreCompact", "SubagentStop", "Stop"];
  const subcommands = ["session-start", "pre-tool-use", "post-tool-use", "pre-compact", "subagent-stop", "stop"];
  const files = makeSource().map((file) => file.path !== "hooks/hooks.json" ? file : {
    path: file.path,
    content: JSON.stringify({
      hooks: Object.fromEntries(events.map((event, i) => [event, [{ type: "command", command: `${launch} ${subcommands[i]}`, timeout: 5 }]])),
    }),
  });
  const hooks = JSON.parse(find(transform({ files, profile: antigravity, models: MODELS }), "hooks.json").content);
  const wrapper = 'node "./scripts/hooks/ospec-antigravity-hook.js"';
  assert.deepEqual(Object.keys(hooks), ["ospec-session-start", "ospec-pre-tool-use", "ospec-stop"]);
  assert.deepEqual(hooks["ospec-session-start"].SessionStart, [{ type: "command", command: `${wrapper} session-start`, timeout: 5 }]);
  assert.deepEqual(hooks["ospec-stop"].Stop, [{ type: "command", command: `${wrapper} stop`, timeout: 5 }]);
  assert.deepEqual(hooks["ospec-pre-tool-use"].PreToolUse, [
    { matcher: "*", hooks: [{ type: "command", command: `${wrapper} pre-tool-use`, timeout: 5 }] },
  ]);
});

// ---------------------------------------------------------------------------
// Requirement: File Extension Mapping
// ---------------------------------------------------------------------------

test("claude renames agent and command files to .md", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  assert.ok(find(out, "agents/sdd-apply.md"));
  assert.ok(find(out, "commands/sdd-apply.md"));
  assert.ok(!find(out, "agents/sdd-apply.agent.md"));
  assert.ok(!find(out, "commands/sdd-apply.prompt.md"));
});

test("vscode preserves the agent and command suffixes (identity)", () => {
  const out = transform({ files: makeSource(), profile: vscode, models: MODELS });
  assert.ok(find(out, "agents/sdd-apply.agent.md"));
  assert.ok(find(out, "commands/sdd-apply.prompt.md"));
});

// ---------------------------------------------------------------------------
// Requirement: Tool-Name Substitution (context-aware)
// ---------------------------------------------------------------------------

test("claude substitutes tool names in the frontmatter grant, expanding one-to-many", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const fm = parse(find(out, "agents/sdd-apply.md").content).frontmatter;
  assert.deepEqual(getField(fm, "tools").value, ["Read", "Grep", "Glob", "Edit", "Write", "AskUserQuestion"]);
});

test("claude substitutes backticked tool references in prose, primary for one-to-many", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const agent = find(out, "agents/sdd-apply.md").content;
  assert.match(agent, /Use `Read` and `Grep` to explore/);
  assert.match(agent, /Ask via `AskUserQuestion`/);
});

test("claude does NOT corrupt the generic word 'agent' in bare prose", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const agent = find(out, "agents/sdd-apply.md").content;
  assert.match(agent, /Any phase agent runs read-only/); // unchanged concept word
  assert.doesNotMatch(agent, /phase Agent/);
});

test("no vscode/ namespaced strings remain anywhere in a claude tree (agents, commands, skills, inlined rules)", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const all = out.files.map((f) => f.content).join("\n");
  assert.doesNotMatch(all, /vscode\//);
});

test("skills passthrough content is tool-substituted (CRITICAL-1 guard)", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const skill = find(out, "skills/foo/SKILL.md").content;
  assert.match(skill, /Ask via `AskUserQuestion`/);
  assert.doesNotMatch(skill, /vscode\//);
});

// ---------------------------------------------------------------------------
// Requirement: Command Variable and Routing Transformation
// ---------------------------------------------------------------------------

test("claude rewrites ${input} to $ARGUMENTS", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const cmd = find(out, "commands/sdd-apply.md").content;
  assert.match(cmd, /\$ARGUMENTS/);
  assert.doesNotMatch(cmd, /\$\{input\}/);
});

test("claude gives a command's only ${input:name} the whole argument string and keeps the name as the hint", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const cmd = find(out, "commands/sdd-apply.md").content;
  assert.match(cmd, /apply for \$ARGUMENTS now/);
  assert.doesNotMatch(cmd, /\$changeName|\$\{input:changeName\}/);
  const fm = parse(cmd).frontmatter;
  // No `arguments`: a named argument takes one position and drops the rest of the text.
  assert.equal(getField(fm, "arguments"), null);
  // argument-hint is the autocomplete hint (plain name, not a YAML array)
  assert.equal(getField(fm, "argument-hint").value, "changeName");
});

const TWO_INPUT_COMMAND = {
  path: "commands/sdd-pair.prompt.md",
  content: "---\nname: sdd-pair\ndescription: Pair\nagent: sdd-orchestrator\n---\n\nPair ${input:left} with ${input:right}.\n",
};

test("claude declares several named inputs in the arguments frontmatter", () => {
  const out = transform({ files: [...makeSource(), TWO_INPUT_COMMAND], profile: claude, models: MODELS });
  const cmd = find(out, "commands/sdd-pair.md").content;
  assert.match(cmd, /Pair \$left with \$right\./);
  const fm = parse(cmd).frontmatter;
  // `arguments` is what actually enables `$name` substitution in Claude
  assert.equal(getField(fm, "arguments").value, "left right");
  assert.equal(getField(fm, "argument-hint").value, "left right");
});

test("opencode and codex map several named inputs to positional $1/$2", () => {
  const files = [...makeSource(), TWO_INPUT_COMMAND];
  const opencodeCmd = find(transform({ files, profile: opencode, models: MODELS }), ".opencode/commands/sdd-pair.md").content;
  assert.match(opencodeCmd, /Pair \$1 with \$2\./);
  const codexSkill = find(transform({ files, profile: codex, models: MODELS }), "skills/commands/sdd-pair/SKILL.md").content;
  assert.match(codexSkill, /Pair \$1 with \$2\./);
});

test("claude drops the inert agent:/context: command routing keys", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const fm = parse(find(out, "commands/sdd-apply.md").content).frontmatter;
  assert.equal(getField(fm, "agent"), null);
  assert.equal(getField(fm, "context"), null);
});

// ---------------------------------------------------------------------------
// Requirement: Frontmatter Key Stripping
// ---------------------------------------------------------------------------

test("claude strips target but preserves user-invocable in agent frontmatter", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const fm = parse(find(out, "agents/sdd-apply.md").content).frontmatter;
  assert.equal(getField(fm, "target"), null);
  assert.equal(getField(fm, "user-invocable").value, "false");
});

// ---------------------------------------------------------------------------
// Requirement: Orchestrator Delivery (claude → skill)
// ---------------------------------------------------------------------------

test("claude emits the orchestrator as a skill, not a sub-agent", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  assert.ok(find(out, "skills/sdd-orchestrator/SKILL.md"), "orchestrator skill must exist");
  assert.ok(!find(out, "agents/sdd-orchestrator.md"), "orchestrator must NOT be a sub-agent");
});

test("the orchestrator skill carries name + description, with no model/tools/target, and global rules go to the router file", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const skill = find(out, "skills/sdd-orchestrator/SKILL.md").content;
  const fm = parse(skill).frontmatter;
  assert.equal(getField(fm, "name").value, "sdd-orchestrator");
  assert.ok(getField(fm, "description"));
  assert.equal(getField(fm, "model"), null);
  assert.equal(getField(fm, "tools"), null);
  assert.equal(getField(fm, "target"), null);
  // The synthetic rule declares no applyTo, so it is global (E0.4).
  assert.doesNotMatch(skill, /ALWAYS use OpenSpec/);
  const router = find(out, "global-instructions/CLAUDE.md").content;
  assert.match(router, /ALWAYS use OpenSpec/);
  assert.doesNotMatch(router, /vscode\//); // the global rule was tool-substituted
});

test("claude inlines a non-global rule into the orchestrator skill", () => {
  const files = makeSource().map((file) =>
    file.path === "rules/sdd-openspec.instructions.md" ? { ...file, content: file.content.replace("name: rules\n", "name: rules\napplyTo: 'openspec/**'\n") } : file,
  );
  const out = transform({ files, profile: claude, models: MODELS });
  assert.match(find(out, "skills/sdd-orchestrator/SKILL.md").content, /ALWAYS use OpenSpec/);
  assert.equal(find(out, "global-instructions/CLAUDE.md"), undefined, "no global rule, no router file");
});

// ---------------------------------------------------------------------------
// Requirement: Rules Inlining
// ---------------------------------------------------------------------------

test("claude drops the rules dir (content inlined into the orchestrator skill)", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  assert.ok(!out.files.some((f) => f.path.startsWith("rules/")));
});

test("vscode keeps the rules directory (identity transform)", () => {
  const out = transform({ files: makeSource(), profile: vscode, models: MODELS });
  assert.ok(out.files.some((f) => f.path === "rules/sdd-openspec.instructions.md"));
});

// ---------------------------------------------------------------------------
// Model resolution
// ---------------------------------------------------------------------------

test("claude adds the resolved model alias to phase agents", () => {
  const out = transform({ files: makeSource(), profile: claude, models: MODELS });
  const fm = parse(find(out, "agents/sdd-apply.md").content).frontmatter;
  assert.equal(getField(fm, "model").value, "sonnet");
});

test("vscode injects resolved model keys from models.yaml", () => {
  const out = transform({ files: makeSource(), profile: vscode, models: MODELS });
  const fm = parse(find(out, "agents/sdd-apply.agent.md").content).frontmatter;
  assert.deepEqual(getField(fm, "model").value, ["Claude Sonnet 4.6 (copilot)"]);
});

test("vscode unwraps structured model entries without stringifying the object", () => {
  const models = {
    ...MODELS,
    tiers: {
      ...MODELS.tiers,
      default: {
        ...MODELS.tiers.default,
        vscode: { model: "GPT-5.6 Luna (copilot)" },
      },
    },
  };
  const out = transform({ files: makeSource(), profile: vscode, models });
  const content = find(out, "agents/sdd-apply.agent.md").content;
  const fm = parse(content).frontmatter;

  assert.equal(getField(fm, "model").value, "GPT-5.6 Luna (copilot)");
  assert.doesNotMatch(content, /\[object Object\]/);
});

// ---------------------------------------------------------------------------
// Target: github-copilot (.github/ layout)
// ---------------------------------------------------------------------------

test("github-copilot emits agents under .github/agents with target: github-copilot", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  const agent = find(out, ".github/agents/sdd-apply.agent.md");
  assert.ok(agent, "agent must be under .github/agents/");
  assert.ok(!find(out, "agents/sdd-apply.agent.md"));
  assert.ok(!find(out, "agents/sdd-apply.md"));
  const fm = parse(agent.content).frontmatter;
  assert.equal(getField(fm, "target").value, "github-copilot");
  assert.equal(getField(fm, "model"), null); // no model injection
});

test("github-copilot keeps valid tool aliases and maps vscode/askQuestions to ask_user", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  const fm = parse(find(out, ".github/agents/sdd-apply.agent.md").content).frontmatter;
  assert.deepEqual(getField(fm, "tools").value, ["read", "search", "edit", "ask_user"]);
  const body = find(out, ".github/agents/sdd-apply.agent.md").content;
  assert.match(body, /`ask_user`/);
});

test("github-copilot orchestrator stays a normal agent (not a skill)", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  assert.ok(find(out, ".github/agents/sdd-orchestrator.agent.md"));
  assert.ok(!find(out, "skills/sdd-orchestrator/SKILL.md"));
});

test("github-copilot emits prompts under .github/prompts, keeping ${input:..} and agent routing", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  const cmd = find(out, ".github/prompts/sdd-apply.prompt.md");
  assert.ok(cmd, "command must be under .github/prompts/");
  assert.match(cmd.content, /\$\{input:changeName\}/); // prompt-file variable syntax preserved
  const fm = parse(cmd.content).frontmatter;
  assert.equal(getField(fm, "agent").value, "sdd-orchestrator"); // routing kept (valid here)
  assert.equal(getField(fm, "target"), null); // not a prompt-file field
});

test("github-copilot turns rules into .github/instructions/*.instructions.md with applyTo", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  const instr = find(out, ".github/instructions/sdd-openspec.instructions.md");
  assert.ok(instr, "rule must become an instruction file");
  assert.ok(!out.files.some((f) => f.path.startsWith("rules/")));
  const fm = parse(instr.content).frontmatter;
  assert.equal(getField(fm, "applyTo").value, "**");
  assert.match(instr.content, /ALWAYS use OpenSpec/);
});

test("github-copilot drops the plugin manifest but preserves skills (agents read them as files)", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  assert.ok(!find(out, ".claude-plugin/plugin.json"));
  // Every SDD phase agent has a "Skills to load before work" section pointing at
  // skills/<phase>/SKILL.md and skills/_shared/*.md. If skills are dropped those
  // references dangle, so the Copilot distribution MUST ship the skill tree.
  const skill = find(out, "skills/foo/SKILL.md");
  assert.ok(skill, "skills must ship so agent 'Skills to load' references resolve");
  assert.doesNotMatch(skill.content, /vscode\//); // tool-substituted on the way through
});

test("github-copilot keeps .mcp.json unchanged (project-level MCP)", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  const mcp = find(out, ".mcp.json");
  assert.ok(mcp, ".mcp.json must be kept at the repo root");
  assert.deepEqual(JSON.parse(mcp.content), { mcpServers: { context7: { type: "stdio", command: "npx" } } });
});

test("github-copilot reshapes hooks into .github/hooks/hooks.json with the Copilot schema", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  assert.ok(!find(out, "hooks/hooks.json"));
  const hooks = find(out, ".github/hooks/hooks.json");
  assert.ok(hooks, "hooks must move to .github/hooks/hooks.json");
  const parsed = JSON.parse(hooks.content);
  assert.equal(parsed.version, 1);
  // PascalCase events -> camelCase
  assert.ok(parsed.hooks.sessionStart, "SessionStart -> sessionStart");
  // The guard keeps Claude Code's name: Copilot sends a PreToolUse hook
  // tool_name and tool_input, which it reads, and a preToolUse hook toolName
  // and toolArgs, which it would let through.
  assert.ok(parsed.hooks.PreToolUse, "PreToolUse stays PreToolUse");
  assert.equal(parsed.hooks.preToolUse, undefined);
  // command -> bash/powershell, timeout -> timeoutSec
  assert.equal(parsed.hooks.sessionStart[0].type, "command");
  // E1.51: Copilot CLI reads the sessionStart context at the top level.
  assert.equal(parsed.hooks.sessionStart[0].bash, "node x.js --host github-copilot");
  assert.equal(parsed.hooks.PreToolUse[0].timeoutSec, 5);
});

test("no vscode/ namespaced strings remain anywhere in a github-copilot tree", () => {
  const out = transform({ files: makeSource(), profile: githubCopilot, models: MODELS });
  const all = out.files.map((f) => f.content).join("\n");
  assert.doesNotMatch(all, /vscode\//);
});

test("github-copilot does not mutate the input collection", () => {
  const input = makeSource();
  const before = JSON.stringify(input);
  transform({ files: input, profile: githubCopilot, models: MODELS });
  assert.equal(JSON.stringify(input), before);
});

// ---------------------------------------------------------------------------
// Requirement: opencode target
// ---------------------------------------------------------------------------

test("opencode remaps agents/commands under .opencode/ as flat .md", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  assert.ok(find(out, ".opencode/agents/sdd-apply.md"), "agent under .opencode/agents");
  assert.ok(find(out, ".opencode/commands/sdd-apply.md"), "command under .opencode/commands");
  assert.equal(find(out, "agents/sdd-apply.agent.md"), undefined, "no source-path residue");
});

test("opencode emits the permission map with '*': deny and expands abstract tools", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  const apply = find(out, ".opencode/agents/sdd-apply.md").content;
  // read/search/edit/vscode/askQuestions -> "*": deny + read, grep, glob, edit, question
  assert.match(apply, /permission:\n  "\*": deny\n(?:\s{2}\w+: allow\n)+/);
  for (const tool of ["read", "grep", "glob", "edit", "question"]) {
    assert.match(apply, new RegExp(`\n {2}${tool}: allow\n`), `permission map must allow ${tool}`);
  }
  assert.doesNotMatch(apply, /\ntools:/, "tools map is replaced by permission map");
  assert.doesNotMatch(apply, /\nname:/, "name is stripped (filename is id and display name)");
});

test("opencode derives mode from user-invocable (subagent worker vs primary entry)", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  assert.match(find(out, ".opencode/agents/sdd-apply.md").content, /\nmode: subagent\n/);
  assert.match(find(out, ".opencode/agents/ospec-workflow.md").content, /\nmode: primary\n/);
});

test("opencode injects provider/model slugs by tier", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  assert.match(find(out, ".opencode/agents/ospec-workflow.md").content, /\nmodel: anthropic\/claude-opus-4-8\n/);
  assert.match(find(out, ".opencode/agents/sdd-apply.md").content, /\nmodel: anthropic\/claude-sonnet-4-6\n/);
});

test("opencode clears a stale variant when the selected model declares none", () => {
  const files = [{ path: "agents/sdd-apply.agent.md", content: "---\nname: sdd-apply\nvariant: stale\n---\nbody\n" }];
  const models = { agents: { "sdd-apply": "default", _default: "default" }, tiers: { default: { opencode: "provider/model" } } };
  const out = transform({ files, profile: opencode, models });
  assert.match(find(out, ".opencode/agents/sdd-apply.md").content, /^variant: ""$/m);
});

test("opencode commands keep agent routing, drop name, and use positional/$ARGUMENTS", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  const cmd = find(out, ".opencode/commands/sdd-apply.md").content;
  assert.match(cmd, /\nagent: ospec-workflow\n/, "keep agent routing");
  assert.doesNotMatch(cmd, /\nname:/, "drop name (filename is the id)");
  assert.match(cmd, /apply for \$ARGUMENTS now/, "the only named input takes the whole argument string");
  assert.doesNotMatch(cmd, /\$1/);
  assert.match(cmd, /Also \$ARGUMENTS\./, "bare ${input} -> $ARGUMENTS");
  assert.doesNotMatch(cmd, /\$\{input/, "no VS Code input placeholders remain");
});

test("opencode renames orchestrator agent and substitutes its name in prose/commands", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  // check agent file renamed
  assert.ok(find(out, ".opencode/agents/ospec-workflow.md"), "orchestrator agent renamed");
  assert.ok(!find(out, ".opencode/agents/sdd-orchestrator.md"), "old orchestrator name removed");
  
  // check frontmatter omits name (filename is id and display name)
  const agentContent = find(out, ".opencode/agents/ospec-workflow.md").content;
  const fm = parse(agentContent).frontmatter;
  assert.equal(getField(fm, "name"), null);

  // check body prose substitution
  assert.match(agentContent, /Orchestrator body\. Delegate to each phase agent/);
  
  // check commands routing name update and body/description substitution
  const cmdContent = find(out, ".opencode/commands/sdd-apply.md").content;
  const cmdFm = parse(cmdContent).frontmatter;
  assert.equal(getField(cmdFm, "agent").value, "ospec-workflow");
  assert.equal(getField(cmdFm, "description").value, "desc");
});

test("opencode synthesizes opencode.json with V2 mcp.servers (from .mcp.json) and instructions glob", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  const cfg = JSON.parse(find(out, "opencode.json").content);
  assert.equal(cfg.$schema, "https://opencode.ai/config.json");
  assert.deepEqual(cfg.mcp.servers.context7, { type: "local", command: ["npx"] });
  assert.deepEqual(cfg.instructions, [".opencode/instructions/*.md"]);
  assert.equal(find(out, ".mcp.json"), undefined, ".mcp.json is consumed, not shipped");
});

test("opencode rules become plain instruction files (frontmatter dropped)", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  const rule = find(out, ".opencode/instructions/sdd-openspec.instructions.md");
  assert.ok(rule, "rule emitted under .opencode/instructions");
  assert.doesNotMatch(rule.content, /^---/, "instruction file carries no frontmatter");
  assert.match(rule.content, /^ALWAYS use OpenSpec/, "body preserved");
});

test("opencode emits the plugin shim and drops the shell hooks.json", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  const plugin = find(out, ".opencode/plugins/ospec.js");
  assert.ok(plugin, "plugin shim emitted");
  // The plugin now calls the Go binary via spawnSync — not require() of JS hook files.
  assert.match(plugin.content, /spawnSync/, "plugin must use spawnSync");
  assert.match(plugin.content, /ospec-hooks/, "plugin must reference the binary");
  assert.match(plugin.content, /pre-tool-use/, "plugin must bridge pre-tool-use subcommand");
  assert.match(plugin.content, /session-start/, "plugin must bridge session-start subcommand");
  assert.equal(find(out, "hooks/hooks.json"), undefined, "shell hooks.json dropped");
});

test("opencode drops the Claude plugin manifest", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  assert.equal(find(out, ".claude-plugin/plugin.json"), undefined);
});

test("no vscode/ namespaced strings remain anywhere in an opencode tree", () => {
  const out = transform({ files: makeSource(), profile: opencode, models: MODELS });
  const all = out.files.map((f) => f.content).join("\n");
  assert.doesNotMatch(all, /vscode\//);
});

test("opencode does not mutate the input collection", () => {
  const input = makeSource();
  const before = JSON.stringify(input);
  transform({ files: input, profile: opencode, models: MODELS });
  assert.equal(JSON.stringify(input), before);
});

// ---------------------------------------------------------------------------
// Requirement: MCP Placeholder Normalization (per-profile opt-in)
// ---------------------------------------------------------------------------

test("claude rewrites ${input:NAME} in .mcp.json env to ${NAME:-} (no ${input: residual)", () => {
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            context7: {
              type: "stdio",
              command: "npx",
              args: ["@upstash/context7-mcp"],
              env: { CONTEXT7_API_KEY: inputRef("CONTEXT7_API_KEY") },
            },
          },
        },
        null,
        2,
      ),
    },
  ];
  const out = transform({ files, profile: claude, models: MODELS });
  const mcp = find(out, ".mcp.json");
  assert.ok(mcp, ".mcp.json must be present in claude output");
  const obj = JSON.parse(mcp.content);
  assert.equal(obj.mcpServers.context7.env.CONTEXT7_API_KEY, "${CONTEXT7_API_KEY:-}");
  assert.doesNotMatch(mcp.content, /\$\{input:/, "no ${input: residual in claude .mcp.json");
});

test("github-copilot rewrites ${input:NAME} in .mcp.json env to ${NAME:-} (no ${input: residual)", () => {
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            context7: {
              type: "stdio",
              command: "npx",
              args: ["@upstash/context7-mcp"],
              env: { CONTEXT7_API_KEY: inputRef("CONTEXT7_API_KEY") },
            },
          },
        },
        null,
        2,
      ),
    },
  ];
  const out = transform({ files, profile: githubCopilot, models: MODELS });
  const mcp = find(out, ".mcp.json");
  assert.ok(mcp, ".mcp.json must be present in github-copilot output");
  const obj = JSON.parse(mcp.content);
  assert.equal(obj.mcpServers.context7.env.CONTEXT7_API_KEY, "${CONTEXT7_API_KEY:-}");
  assert.doesNotMatch(mcp.content, /\$\{input:/, "no ${input: residual in github-copilot .mcp.json");
});

test("claude normalizes ${input:KEY} across env, args, url, and headers — no ${input: in any field", () => {
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            svc: {
              type: "stdio",
              command: "node",
              args: ["--env=${input:ARG_KEY}"],
              env: { MY_KEY: inputRef("MY_KEY") },
              url: "https://host?token=${input:URL_KEY}",
              headers: { Authorization: "Bearer ${input:HDR_KEY}" },
            },
          },
        },
        null,
        2,
      ),
    },
  ];
  const out = transform({ files, profile: claude, models: MODELS });
  const mcp = find(out, ".mcp.json");
  assert.ok(mcp, ".mcp.json must be present");
  const obj = JSON.parse(mcp.content);
  assert.equal(obj.mcpServers.svc.env.MY_KEY, "${MY_KEY:-}", "env value must be rewritten");
  assert.equal(obj.mcpServers.svc.args[0], "--env=${ARG_KEY:-}", "args value must be rewritten");
  assert.equal(obj.mcpServers.svc.url, "https://host?token=${URL_KEY:-}", "url value must be rewritten");
  assert.equal(obj.mcpServers.svc.headers.Authorization, "Bearer ${HDR_KEY:-}", "headers value must be rewritten");
  assert.doesNotMatch(mcp.content, /\$\{input:/, "no ${input: residual in any field");
});

test("vscode preserves ${input:NAME} in .mcp.json verbatim — no normalization opt-in", () => {
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            context7: {
              type: "stdio",
              command: "npx",
              args: ["@upstash/context7-mcp"],
              env: { CONTEXT7_API_KEY: inputRef("CONTEXT7_API_KEY") },
            },
          },
        },
        null,
        2,
      ),
    },
  ];
  const out = transform({ files, profile: vscode, models: MODELS });
  const mcp = find(out, ".mcp.json");
  assert.ok(mcp, ".mcp.json must be present in vscode output");
  assert.match(mcp.content, /\$\{input:CONTEXT7_API_KEY\}/, "vscode must preserve ${input:NAME} verbatim");
});

test("opencode rewrites MCP env/header placeholders to {env:NAME}", () => {
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify({
        mcpServers: {
          ctx: { type: "stdio", command: "npx", args: ["x"], env: { API_KEY: inputRef("API_KEY"), BARE: "${BARE}" } },
          remote: { url: "https://h/mcp", headers: { Authorization: "Bearer ${env:TOKEN}" } },
        },
      }),
    },
    { path: "rules/r.instructions.md", content: "---\nname: r\n---\n\nbody\n" },
  ];
  const out = transform({ files, profile: opencode, models: MODELS });
  const cfg = JSON.parse(find(out, "opencode.json").content);
  assert.equal(cfg.mcp.servers.ctx.environment.API_KEY, "{env:API_KEY}");
  assert.equal(cfg.mcp.servers.ctx.environment.BARE, "{env:BARE}");
  assert.equal(cfg.mcp.servers.remote.headers.Authorization, "Bearer {env:TOKEN}");
  assert.doesNotMatch(find(out, "opencode.json").content, /\$\{/, "no VS Code ${...} placeholders remain");
});

test("normalizeMcpPlaceholders does not mutate original input file or server objects (mutation guard)", () => {
  // Uses all four rewritten fields so every assignment branch in normalizeMcpPlaceholders executes.
  const mcpContent = JSON.stringify(
    {
      mcpServers: {
        svc: {
          type: "stdio",
          command: "node",
          args: ["--env=${input:ARG_KEY}"],
          env: { MY_KEY: inputRef("MY_KEY") },
          url: "https://host?token=${input:URL_KEY}",
          headers: { Authorization: "Bearer ${input:HDR_KEY}" },
        },
      },
    },
    null,
    2,
  );
  const files = [{ path: ".mcp.json", content: mcpContent }];
  // Snapshot the original file and its parsed server before transform.
  const originalFileRef = files[0];
  const originalContentSnapshot = originalFileRef.content;
  const originalServerSnapshot = JSON.parse(originalFileRef.content).mcpServers.svc;

  transform({ files, profile: claude, models: MODELS });

  // The file object in the input array must be untouched.
  assert.equal(files[0].content, originalContentSnapshot, "original file.content must be unchanged");
  assert.equal(files[0], originalFileRef, "same file object reference — not replaced");
  // The parsed server's fields must still hold the original ${input:...} values.
  const reparsed = JSON.parse(files[0].content).mcpServers.svc;
  assert.equal(reparsed.env.MY_KEY, "${input:MY_KEY}", "original env must be unchanged");
  assert.equal(reparsed.args[0], "--env=${input:ARG_KEY}", "original args must be unchanged");
  assert.equal(reparsed.url, "https://host?token=${input:URL_KEY}", "original url must be unchanged");
  assert.equal(reparsed.headers.Authorization, "Bearer ${input:HDR_KEY}", "original headers must be unchanged");
  // Snapshot deep-equal confirms no hidden mutation on the parsed objects either.
  assert.deepEqual(reparsed, originalServerSnapshot, "server object must deep-equal pre-transform snapshot");
});

test("normalization is idempotent: running transform twice on .mcp.json yields byte-identical output", () => {
  // f(f(x)) == f(x): the ${NAME:-} form must NOT be re-matched by the ${input:NAME} regex,
  // preventing double-nesting such as ${NAME:-:-}.
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            context7: {
              type: "stdio",
              command: "npx",
              args: ["@upstash/context7-mcp", "--env=${input:CONTEXT7_API_KEY}"],
              env: { CONTEXT7_API_KEY: inputRef("CONTEXT7_API_KEY") },
            },
          },
        },
        null,
        2,
      ),
    },
  ];
  // First pass — rewrite ${input:NAME} → ${NAME:-}.
  const out1 = transform({ files, profile: githubCopilot, models: MODELS });
  const normalizedContent = find(out1, ".mcp.json").content;

  // Second pass — feed the already-normalized content back through.
  const out2 = transform({ files: [{ path: ".mcp.json", content: normalizedContent }], profile: githubCopilot, models: MODELS });
  const twiceContent = find(out2, ".mcp.json").content;

  assert.equal(twiceContent, normalizedContent, "second transform must produce byte-identical output (no double-nesting)");
  assert.doesNotMatch(twiceContent, /:-:-/, "must not contain double-nested :-:- form");
});

test("toEnvExpansion rewrites two placeholders in a single string value — both normalized (triangulation)", () => {
  // Triangulation: a value with TWO ${input:...} tokens in one string.
  const files = [
    {
      path: ".mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            svc: {
              type: "stdio",
              command: "node",
              env: { COMBINED: "${input:A}-${input:B}" },
            },
          },
        },
        null,
        2,
      ),
    },
  ];
  const out = transform({ files, profile: claude, models: MODELS });
  const obj = JSON.parse(find(out, ".mcp.json").content);
  assert.equal(obj.mcpServers.svc.env.COMBINED, "${A:-}-${B:-}", "both placeholders must be normalized in one pass");
});

// ---------------------------------------------------------------------------
// Requirement: codex target (Bloque 5.1)
// ---------------------------------------------------------------------------

test("codex emits agents as TOML outside the plugin bundle, and the orchestrator as a skill", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const toml = find(out, ".codex/agents/sdd-apply.toml");
  assert.ok(toml, "agent must be emitted as .codex/agents/sdd-apply.toml");
  assert.match(toml.content, /name = "sdd-apply"/);
  assert.match(toml.content, /developer_instructions = """/);
  assert.ok(!find(out, "agents/sdd-apply.agent.md"), "source-path residue must not survive");

  // The orchestrator is neither a TOML agent nor always-on: it is a skill (E0.4).
  assert.equal(find(out, ".codex/agents/sdd-orchestrator.toml"), undefined);
  assert.ok(find(out, "skills/sdd-orchestrator/SKILL.md"), "orchestrator must be emitted as a skill");
});

test("codex TOML agent output path is ./-relative-safe (no leading slash, no .. segment)", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const toml = find(out, ".codex/agents/sdd-apply.toml");
  assert.ok(toml, "TOML agent file must be emitted");
  assert.ok(!toml.path.startsWith("/"), "TOML agent path must not be absolute");
  assert.ok(!toml.path.split("/").includes(".."), "TOML agent path must not contain a .. segment");
});

test("codex derives workspace-write sandbox_mode for an edit-capable agent", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const apply = find(out, ".codex/agents/sdd-apply.toml").content;
  assert.match(apply, /sandbox_mode = "workspace-write"/);
});

test("codex omits model/model_reasoning_effort when models.yaml has no codex column (fail-soft)", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const apply = find(out, ".codex/agents/sdd-apply.toml").content;
  assert.doesNotMatch(apply, /^model\s*=/m);
  assert.doesNotMatch(apply, /^model_reasoning_effort\s*=/m);
});

test("codex populates model and model_reasoning_effort when codex column is present", () => {
  const customModels = {
    agents: {
      "sdd-apply": "default",
      "sdd-orchestrator": "premium",
      _default: "default",
    },
    tiers: {
      premium: {
        codex: {
          model: "gpt-5.6-sol",
          model_reasoning_effort: "high"
        }
      },
      default: {
        codex: "gpt-5.6-terra"
      }
    }
  };

  const out = transform({ files: makeSource(), profile: codex, models: customModels });
  const apply = find(out, ".codex/agents/sdd-apply.toml").content;
  assert.match(apply, /^model = "gpt-5.6-terra"/m);
  assert.doesNotMatch(apply, /^model_reasoning_effort\s*=/m);
});

test("codex populates model, model_reasoning_effort, and model_verbosity when present in codex object", () => {
  const customModels = {
    agents: {
      "sdd-apply": "premium",
    },
    tiers: {
      premium: {
        codex: {
          model: "gpt-5.6-sol",
          model_reasoning_effort: "high",
          model_verbosity: "medium"
        }
      }
    }
  };

  const out = transform({ files: makeSource(), profile: codex, models: customModels });
  const apply = find(out, ".codex/agents/sdd-apply.toml").content;
  assert.match(apply, /^model = "gpt-5.6-sol"/m);
  assert.match(apply, /^model_reasoning_effort = "high"/m);
  assert.match(apply, /^model_verbosity = "medium"/m);
});

test("codex applies canonical Sol/Terra/Luna model and effort pairs by tier", () => {
  const files = makeSource().concat([
    { path: "agents/sdd-propose.agent.md", content: "---\nname: sdd-propose\ntools: ['read']\n---\nproposal\n" },
    { path: "agents/sdd-document.agent.md", content: "---\nname: sdd-document\ntools: ['read']\n---\ndocument\n" },
  ]);
  const models = {
    agents: { "sdd-propose": "premium", "sdd-apply": "default", "sdd-document": "cheap", _default: "default" },
    tiers: {
      premium: { codex: { model: "gpt-5.6-sol", model_reasoning_effort: "medium" } },
      default: { codex: { model: "gpt-5.6-terra", model_reasoning_effort: "medium" } },
      cheap: { codex: { model: "gpt-5.6-luna", model_reasoning_effort: "low" } },
    },
  };
  const out = transform({ files, profile: codex, models });
  const expected = [
    ["sdd-propose", "gpt-5.6-sol", "medium"],
    ["sdd-apply", "gpt-5.6-terra", "medium"],
    ["sdd-document", "gpt-5.6-luna", "low"],
  ];
  for (const [agent, model, effort] of expected) {
    const content = find(out, `.codex/agents/${agent}.toml`).content;
    assert.match(content, new RegExp(`^model = "${model}"$`, "m"), agent);
    assert.match(content, new RegExp(`^model_reasoning_effort = "${effort}"$`, "m"), agent);
  }
});


test("codex commands become invocable skills under skills/commands/, never a prompts/ path", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const skill = find(out, "skills/commands/sdd-apply/SKILL.md");
  assert.ok(skill, "command must be emitted as skills/commands/sdd-apply/SKILL.md");
  assert.ok(!out.files.some((f) => f.path.startsWith("prompts/")), "no prompts/ path must exist");
});

test("codex gives the only named ${input:x} the whole argument string and drops the agent: routing key for the orchestrator skill", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const skill = find(out, "skills/commands/sdd-apply/SKILL.md").content;
  assert.match(skill, /apply for \$ARGUMENTS now/);
  assert.doesNotMatch(skill, /\$1/);
  assert.doesNotMatch(skill, /\$\{input:/);
  const fm = parse(skill).frontmatter;
  assert.equal(getField(fm, "agent"), null, "agent: routing key must not appear in emitted frontmatter");
  assert.match(skill, /Load the `sdd-orchestrator` skill once/);
});

test("codex does not collide the command-derived skill with a pre-existing context-doc skill of the same base name", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const commandSkill = find(out, "skills/commands/sdd-apply/SKILL.md");
  const contextDoc = find(out, "skills/sdd-apply/SKILL.md");
  assert.ok(commandSkill, "command-derived skill must exist at skills/commands/sdd-apply/SKILL.md");
  assert.ok(contextDoc, "pre-existing context-doc skill must survive at skills/sdd-apply/SKILL.md");
  assert.match(commandSkill.content, /Load the `sdd-orchestrator` skill once/, "command-derived skill must route to the orchestrator skill");
  assert.match(contextDoc.content, /phase-agent context document/, "context doc must be passed through unchanged");
  const commandFm = parse(commandSkill.content).frontmatter;
  assert.equal(getField(commandFm, "name").value, "sdd-apply", "invocation name must be the bare base name, unaffected by the commands/ prefix");
});

test("codex maps foreign question aliases to the active host protocol", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const apply = find(out, ".codex/agents/sdd-apply.toml").content;
  assert.match(apply, /active host question protocol/);
  assert.doesNotMatch(apply, /do not invoke any tool to ask/);
  assert.doesNotMatch(apply, /vscode\//);
});

test("real Codex rules and fallback approval contracts use native questions with truthful chat provenance", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const paths = ["agents/sdd-orchestrator.agent.md", "rules/sdd-common.instructions.md", "rules/sdd-openspec.instructions.md", "skills/_shared/approval-ledger.md", "skills/_shared/question-shapes.md"];
  const files = paths.map((file) => ({ path: file, content: fs.readFileSync(path.join(__dirname, "../..", file), "utf8") }));
  const out = transform({ files, profile: codex, models: MODELS });
  const rules = find(out, "skills/sdd-orchestrator/SKILL.md").content;
  assert.match(rules, /request_user_input/);
  assert.match(rules, /request_user_input_async/);
  assert.match(rules, /current mode/);
  assert.match(rules, /only when available, permitted in the current mode, and allowed for that question type/);
  assert.match(rules, /when exposed and appropriate under its actual schema and host instructions/);
  assert.match(rules, /If native questioning is unavailable or disallowed, ask one concise question in chat/);
  assert.match(rules, /host instructions/);
  assert.doesNotMatch(rules, /do not invoke any tool to ask|vscode\//);
  for (const ledger of [files.find((file) => file.path.endsWith("approval-ledger.md")).content, find(out, "skills/_shared/approval-ledger.md").content]) {
    assert.match(ledger, /codex\/plain-chat/);
    assert.match(ledger, /actual tool identifier/);
    assert.doesNotMatch(ledger, /source: vscode\/askQuestions/);
  }
  const shapes = find(out, "skills/_shared/question-shapes.md").content;
  assert.match(shapes, /actual tool schema/);
  // Phase handlers are also read directly when the installed registry falls
  // back to source paths, so generation alone cannot prevent host leakage.
  const sharedDir = path.join(__dirname, "../../skills/_shared");
  for (const name of fs.readdirSync(sharedDir).filter((name) => name.endsWith(".md"))) {
    const content = fs.readFileSync(path.join(sharedDir, name), "utf8");
    assert.doesNotMatch(content, /vscode\/askQuestions/, `${name} must remain host-neutral when loaded without projection`);
  }
});

test("codex front-loads a skill description whose trigger phrase starts past the 80-char budget", () => {
  const files = [
    {
      path: "commands/sdd-tasks.prompt.md",
      content:
        "---\n" +
        "name: sdd-tasks\n" +
        "description: \"For teams who want more context on how the review workload forecast for sdd-tasks actually behaves, this command builds it.\"\n" +
        "---\n" +
        "\n" +
        "body\n",
    },
  ];
  const out = transform({ files, profile: codex, models: MODELS });
  const fm = parse(find(out, "skills/commands/sdd-tasks/SKILL.md").content).frontmatter;
  const description = getField(fm, "description").value;
  assert.ok(description.toLowerCase().indexOf("sdd-tasks") < 80, "trigger phrase must be reordered within the first 80 chars");
});

test("codex leaves an already front-loaded description unchanged", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const fm = parse(find(out, "skills/commands/sdd-apply/SKILL.md").content).frontmatter;
  assert.equal(getField(fm, "description").value, "desc");
});

test("codex folds only global rules into the synthesized AGENTS.md, never the orchestrator (E0.4)", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const agentsMd = find(out, "AGENTS.md");
  assert.ok(agentsMd, "AGENTS.md must be synthesized");
  assert.match(agentsMd.content, /ALWAYS use OpenSpec/);
  assert.doesNotMatch(agentsMd.content, /Orchestrator body/);
  assert.match(find(out, "skills/sdd-orchestrator/SKILL.md").content, /Orchestrator body/);
  assert.ok(!out.files.some((f) => f.path.startsWith("rules/")), "rules/ source files must not survive");
});

test("no vscode/ namespaced strings remain anywhere in a codex tree", () => {
  const out = transform({ files: makeSource(), profile: codex, models: MODELS });
  const all = out.files.map((f) => f.content).join("\n");
  assert.doesNotMatch(all, /vscode\//);
});

test("codex does not mutate the input collection", () => {
  const input = makeSource();
  const before = JSON.stringify(input);
  transform({ files: input, profile: codex, models: MODELS });
  assert.equal(JSON.stringify(input), before);
});

// ---------------------------------------------------------------------------
// Requirement: serializeAgentToml escaping (unit, in-memory fixtures)
// ---------------------------------------------------------------------------

test("serializeAgentToml escapes backslashes and triple-quote runs in developer_instructions", () => {
  const toml = serializeAgentToml({
    name: "x",
    description: "d",
    sandbox_mode: "read-only",
    developer_instructions: 'a \\ b """ c\n',
  });
  const tripleQuoteCount = (toml.match(/"""/g) || []).length;
  assert.equal(tripleQuoteCount, 2, "only the opening and closing delimiters may be a literal triple-quote run");
  assert.ok(toml.includes("a \\\\ b"), "backslash must be doubled");
});

test("serializeAgentToml escapes a double quote inside a scalar field", () => {
  const toml = serializeAgentToml({
    name: 'agent "x"',
    description: "d",
    sandbox_mode: "read-only",
    developer_instructions: "body\n",
  });
  assert.ok(toml.includes('name = "agent \\"x\\""'), "embedded double quote must be escaped");
});

test("serializeAgentToml omits undefined fields (e.g. model when OMIT)", () => {
  const toml = serializeAgentToml({
    name: "a",
    description: "d",
    sandbox_mode: "read-only",
    model: undefined,
    developer_instructions: "b\n",
  });
  assert.doesNotMatch(toml, /^model\s*=/m);
});

test("parseJsonFile throws a clean error when parsing JSON content that is null or a non-object", () => {
  const files = [
    {
      path: ".claude-plugin/plugin.json",
      content: "null",
    },
  ];

  assert.throws(() => {
    transform({ files, profile: claude, models: MODELS });
  }, /\.claude-plugin\/plugin\.json: JSON content must be a non-null object/);
});

test("parseJsonFile throws a clean error when JSON syntax is invalid", () => {
  const files = [
    {
      path: ".claude-plugin/plugin.json",
      content: "{ bad json }",
    },
  ];

  assert.throws(() => {
    transform({ files, profile: claude, models: MODELS });
  }, /\.claude-plugin\/plugin\.json: invalid JSON/);
});

test("transform throws TypeError when files is not an array or profile is not an object", () => {
  assert.throws(() => {
    transform({ files: null, profile: claude });
  }, TypeError);

  assert.throws(() => {
    transform({ files: [], profile: null });
  }, TypeError);
});

test("codex emits fine-grained sandbox and approval policy settings for specific agents", () => {
  const files = [
    {
      path: ".claude-plugin/plugin.json",
      content: JSON.stringify({ name: "ospec-workflow", version: "2.1.0", agents: "agents/", commands: "commands/", skills: "skills/", rules: "rules/", hooks: "hooks/hooks.json", mcpServers: ".mcp.json" })
    },
    {
      path: "agents/review-readability.agent.md",
      content: "---\nname: review-readability\ntools: ['read']\ntarget: vscode\n---\nbody\n"
    },
    {
      path: "agents/sdd-apply.agent.md",
      content: "---\nname: sdd-apply\ntools: ['read', 'edit']\ntarget: vscode\n---\nbody\n"
    },
    {
      path: "agents/sdd-verify.agent.md",
      content: "---\nname: sdd-verify\ntools: ['read', 'edit', 'execute']\ntarget: vscode\n---\nbody\n"
    }
  ];

  const out = transform({ files, profile: codex, models: MODELS });
  
  const review = find(out, ".codex/agents/review-readability.toml");
  assert.ok(review, "review-readability.toml must be emitted");
  assert.match(review.content, /^approval_policy = "never"$/m, "4R agents must have approval_policy = never");
  
  const apply = find(out, ".codex/agents/sdd-apply.toml");
  assert.ok(apply, "sdd-apply.toml must be emitted");
  assert.match(apply.content, /^\[sandbox_workspace_write\]\nnetwork_access = false$/m, "apply agent must disable network access in sandbox");

  const verify = find(out, ".codex/agents/sdd-verify.toml");
  assert.ok(verify, "sdd-verify.toml must be emitted");
  assert.match(verify.content, /^\[sandbox_workspace_write\]\nnetwork_access = false$/m, "verify agent must disable network access in sandbox");
});

// ---------------------------------------------------------------------------
// Cursor target (REQ-generator-006..009)
// ---------------------------------------------------------------------------

const cursor = require("./target-profiles/cursor.js");

const CURSOR_MODELS = {
  agents: {
    "sdd-apply": "default",
    "sdd-orchestrator": "premium",
    "review-change": "default",
    _default: "default",
  },
  tiers: {
    premium: { cursor: "claude-opus-5[effort=high]" },
    default: { cursor: "composer-2.5[fast=false]" },
  },
};

const CURSOR_ASK_GATE =
  'present blocking gate questions as a structured numbered markdown list in chat (e.g. "1) Option A  2) Option B"), then STOP and wait for the user\'s reply — do not invoke any tool to ask — and persist the accepted decision in `state.yaml`';

function makeCursorHooksSource() {
  return {
    path: "hooks/hooks.json",
    content: JSON.stringify(
      {
        hooks: {
          SessionStart: [
            {
              type: "command",
              command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js\" session-start",
              timeout: 5,
            },
          ],
          PreToolUse: [
            {
              type: "command",
              command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js\" pre-tool-use",
              timeout: 5,
            },
          ],
          PreCompact: [
            {
              type: "command",
              command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js\" pre-compact",
              timeout: 5,
            },
          ],
          SubagentStop: [
            {
              type: "command",
              command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js\" subagent-stop",
              timeout: 5,
            },
          ],
          Stop: [
            {
              type: "command",
              command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js\" stop",
              timeout: 5,
            },
          ],
        },
      },
      null,
      2,
    ),
  };
}

test("cursor to-mdc keeps each rule's source scope and drops applyTo", () => {
  const rule = (name, applyTo, body) => ({
    path: `rules/${name}.instructions.md`,
    content: "---\n" + `description: '${name} rule'\n` + `applyTo: '${applyTo}'\n` + "---\n\n" + body + "\n",
  });
  const files = [
    rule("global", "**", "Global body."),
    rule("openspec", "openspec/**", "Path body."),
    rule("common", "agents/**/*.agent.md", "ALWAYS use OpenSpec."),
    { path: "agents/sdd-orchestrator.agent.md", content: "---\nname: sdd-orchestrator\ndescription: d\n---\n\nOrchestrate.\n" },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });

  const global = parse(find(out, "rules/global.mdc").content).frontmatter;
  assert.equal(getField(global, "description").value, "global rule");
  assert.equal(getField(global, "alwaysApply").value, "true");
  assert.equal(getField(global, "globs"), null, "an always-applied rule needs no globs");
  assert.equal(getField(global, "applyTo"), null, "applyTo must be dropped");

  const scoped = parse(find(out, "rules/openspec.mdc").content).frontmatter;
  assert.equal(getField(scoped, "alwaysApply").value, "false");
  assert.deepEqual(getField(scoped, "globs").value, ["openspec/**"]);

  assert.equal(find(out, "rules/common.mdc"), undefined, "agents/** rules are not standalone rules");
  assert.match(find(out, "agents/sdd-orchestrator.md").content, /Orchestrate\.\n\nALWAYS use OpenSpec\.\n$/);
});

test("cursor to-mdc falls back to base name when source has no description", () => {
  const files = [
    {
      path: "rules/orphan.instructions.md",
      content: "---\nname: orphan\n---\n\nbody\n",
    },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });
  const rule = find(out, "rules/orphan.mdc");
  assert.ok(rule);
  assert.equal(getField(parse(rule.content).frontmatter, "description").value, "orphan");
});

test("E1.173: cursor hooks emit version 1, camelCase fan-out, drop SubagentStop, use __OSPEC_CURSOR_ROOT__", () => {
  const out = transform({ files: [makeCursorHooksSource()], profile: cursor, models: CURSOR_MODELS });
  const hooksFile = find(out, "hooks.json");
  assert.ok(hooksFile, "hooks.json must be emitted at root");
  const hooks = JSON.parse(hooksFile.content);
  assert.equal(hooks.version, 1);
  assert.ok(hooks.hooks.beforeSubmitPrompt, "SessionStart → beforeSubmitPrompt");
  assert.ok(hooks.hooks.beforeShellExecution, "PreToolUse → beforeShellExecution");
  assert.ok(hooks.hooks.beforeReadFile, "PreToolUse → beforeReadFile");
  assert.ok(hooks.hooks.afterFileEdit, "PreCompact → afterFileEdit");
  assert.ok(hooks.hooks.stop, "Stop → stop");
  assert.equal(hooks.hooks.SubagentStop, undefined, "SubagentStop must be absent");
  assert.equal(hooks.hooks.subagentStop, undefined);
  assert.equal(hooks.hooks.beforeShellExecution[0].failClosed, true);
  const cmd = hooks.hooks.beforeShellExecution[0].command;
  assert.match(cmd, /__OSPEC_CURSOR_ROOT__/);
  assert.doesNotMatch(cmd, /CLAUDE_PLUGIN_ROOT/);
  assert.equal(hooks.hooks.beforeShellExecution[0].type, undefined, "type must be dropped");
  assert.equal(hooks.hooks.beforeShellExecution[0].timeout, undefined, "timeout must be dropped");
  assert.equal(
    hooks.hooks.beforeShellExecution[0].command,
    hooks.hooks.beforeReadFile[0].command,
    "fan-out events share the same command",
  );
});

test("cursor drops unmapped source hook events", () => {
  const files = [
    {
      path: "hooks/hooks.json",
      content: JSON.stringify({
        hooks: {
          FutureEvent: [{ type: "command", command: "node ${CLAUDE_PLUGIN_ROOT}/x.js", timeout: 1 }],
          Stop: [{ type: "command", command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js\" stop", timeout: 5 }],
        },
      }),
    },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });
  const hooks = JSON.parse(find(out, "hooks.json").content);
  assert.equal(hooks.hooks.FutureEvent, undefined);
  assert.ok(hooks.hooks.stop);
});

test("cursor emits readonly:true only for listed review-* agents", () => {
  const files = [
    {
      path: "agents/review-change.agent.md",
      content: "---\nname: review-change\ndescription: d\ntools: ['read']\n---\n\nbody\n",
    },
    {
      path: "agents/sdd-apply.agent.md",
      content: "---\nname: sdd-apply\ndescription: d\ntools: ['read', 'edit']\n---\n\nbody\n",
    },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });
  const review = parse(find(out, "agents/review-change.md").content).frontmatter;
  const apply = parse(find(out, "agents/sdd-apply.md").content).frontmatter;
  assert.equal(getField(review, "readonly").value, "true");
  assert.equal(getField(apply, "readonly"), null, "non-reviewer must omit readonly key");
  assert.equal(getField(apply, "tools"), null, "tools must be stripped");
});

test("cursor toolMap substitutes native primary names in prose", () => {
  const files = [
    {
      path: "agents/sdd-apply.agent.md",
      content:
        "---\nname: sdd-apply\ndescription: d\ntools: ['read', 'edit', 'search', 'execute', 'agent']\n---\n\n" +
        "Use `edit` then `search`, run via `execute`, and spawn via `agent`.\n",
    },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });
  const body = find(out, "agents/sdd-apply.md").content;
  assert.match(body, /`Write`/);
  assert.match(body, /`Grep`/);
  assert.match(body, /`Shell`/);
  assert.match(body, /`Task`/);
  assert.doesNotMatch(body, /`edit`/);
  assert.doesNotMatch(body, /`search`/);
  assert.doesNotMatch(body, /`execute`/);
  assert.doesNotMatch(body, /`agent`/);
});

test("cursor degrades both ask tools to chat gate without literal names", () => {
  const files = [
    {
      path: "agents/sdd-orchestrator.agent.md",
      content:
        "---\nname: sdd-orchestrator\ndescription: d\ntools: ['read', 'vscode/askQuestions']\n---\n\n" +
        "Ask via `vscode/askQuestions` or AskUserQuestion and wait.\n",
    },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });
  const content = find(out, "agents/sdd-orchestrator.md").content;
  assert.match(content, /structured numbered markdown list/);
  assert.match(content, /state\.yaml/);
  assert.doesNotMatch(content, /vscode\//);
  assert.doesNotMatch(content, /AskUserQuestion/);
  assert.ok(content.includes(CURSOR_ASK_GATE) || content.includes("STOP and wait"));
});

test("cursor injects model from models.yaml cursor column", () => {
  const files = [
    {
      path: "agents/sdd-apply.agent.md",
      content: "---\nname: sdd-apply\ndescription: d\ntools: ['read']\n---\n\nbody\n",
    },
  ];
  const out = transform({ files, profile: cursor, models: CURSOR_MODELS });
  const fm = parse(find(out, "agents/sdd-apply.md").content).frontmatter;
  assert.equal(getField(fm, "model").value, "composer-2.5[fast=false]");
});

// ---------------------------------------------------------------------------
// Antigravity target (AGY 1.5.14 tools, subagent isolation, internal skills)
// ---------------------------------------------------------------------------

test("antigravity emits canonical AGY 1.5.14 tools and drops search without legacy aliases", () => {
  const files = [
    {
      path: "agents/sdd-orchestrator.agent.md",
      content:
        "---\n" +
        "name: sdd-orchestrator\n" +
        "description: Coordinates SDD.\n" +
        "tools: ['read', 'search', 'edit', 'execute', 'agent', 'vscode/askQuestions']\n" +
        "user-invocable: true\n" +
        "target: vscode\n" +
        "---\n\n" +
        "Use `read`, `edit`, `execute`, `agent`, and `vscode/askQuestions` or `AskUserQuestion`.\n",
    },
  ];
  const out = transform({ files, profile: antigravity, models: MODELS });
  const content = find(out, "agents/sdd-orchestrator.agent.md").content;
  const fm = parse(content).frontmatter;

  assert.deepEqual(getField(fm, "tools").value, [
    "read_file",
    "write_file",
    "edit_file",
    "run_command",
    "invoke_subagent",
    "ask_question",
  ]);
  assert.equal(getField(fm, "target"), null);
  assert.equal(getField(fm, "user-invocable"), null);
  assert.equal(getField(fm, "mainAgent"), null, "main agent omits mainAgent");
  assert.equal(getField(fm, "subagent"), null, "main agent omits subagent");
  assert.equal(getField(fm, "inheritMcp"), null, "orchestrator omits inheritMcp");
  assert.equal(getField(fm, "commandExecutionPolicy"), null, "execute-capable agent omits commandExecutionPolicy");
  assert.match(content, /Use `read_file`, `write_file`, `run_command`, `invoke_subagent`, and `ask_question` or `ask_question`\./);
  assert.doesNotMatch(content, /view_file|write_to_file|replace_file_content|multi_replace_file_content|grep_search|list_dir|vscode\//);
});

test("antigravity isolates review-* subagents and sets commandExecutionPolicy by execute capability", () => {
  const reviewers = [
    "review-change",
    "review-correction",
    "review-efficiency",
    "review-evolution",
    "review-runtime",
    "review-trust",
  ];
  const files = [
    ...reviewers.map((name) => ({
      path: `agents/${name}.agent.md`,
      content:
        "---\n" +
        `name: ${name}\n` +
        "description: Read-only reviewer.\n" +
        "tools: ['read', 'search']\n" +
        "user-invocable: false\n" +
        "target: vscode\n" +
        "---\n\nReview with `read`.\n",
    })),
    {
      path: "agents/sdd-design.agent.md",
      content:
        "---\n" +
        "name: sdd-design\n" +
        "description: Design phase without shell.\n" +
        "tools: ['read', 'search', 'edit']\n" +
        "user-invocable: false\n" +
        "target: vscode\n" +
        "---\n\nWrite design.\n",
    },
    {
      path: "agents/sdd-apply.agent.md",
      content:
        "---\n" +
        "name: sdd-apply\n" +
        "description: Apply phase with shell.\n" +
        "tools: ['read', 'search', 'edit', 'execute']\n" +
        "user-invocable: false\n" +
        "target: vscode\n" +
        "---\n\nRun tests.\n",
    },
  ];
  const out = transform({ files, profile: antigravity, models: MODELS });

  for (const name of reviewers) {
    const fm = parse(find(out, `agents/${name}.agent.md`).content).frontmatter;
    assert.deepEqual(getField(fm, "tools").value, ["read_file"], `${name} tools`);
    assert.equal(getField(fm, "mainAgent")?.value, "false", `${name} mainAgent`);
    assert.equal(getField(fm, "subagent")?.value, "true", `${name} subagent`);
    assert.equal(getField(fm, "inheritMcp")?.value, "false", `${name} inheritMcp`);
    assert.equal(getField(fm, "commandExecutionPolicy")?.value, "off", `${name} commandExecutionPolicy`);
    assert.equal(getField(fm, "user-invocable"), null, `${name} strips user-invocable`);
  }

  const designFm = parse(find(out, "agents/sdd-design.agent.md").content).frontmatter;
  assert.deepEqual(getField(designFm, "tools").value, ["read_file", "write_file", "edit_file"]);
  assert.equal(getField(designFm, "mainAgent")?.value, "false");
  assert.equal(getField(designFm, "subagent")?.value, "true");
  assert.equal(getField(designFm, "inheritMcp"), null, "non-reviewer omits inheritMcp");
  assert.equal(getField(designFm, "commandExecutionPolicy")?.value, "off", "non-execute phase sets policy off");

  const applyFm = parse(find(out, "agents/sdd-apply.agent.md").content).frontmatter;
  assert.deepEqual(getField(applyFm, "tools").value, ["read_file", "write_file", "edit_file", "run_command"]);
  assert.equal(getField(applyFm, "mainAgent")?.value, "false");
  assert.equal(getField(applyFm, "subagent")?.value, "true");
  assert.equal(getField(applyFm, "inheritMcp"), null);
  assert.equal(getField(applyFm, "commandExecutionPolicy"), null, "execute phase inherits user policy");
});

test("antigravity translates user-invocable:false to disable-slash-command:true on internal skills and preserves disable-model-invocation", () => {
  const internalSkill = (dir, name) => ({
    path: `skills/${dir}/SKILL.md`,
    content:
      "---\n" +
      `name: ${name}\n` +
      'description: "Internal skill."\n' +
      "disable-model-invocation: true\n" +
      "user-invocable: false\n" +
      "metadata:\n" +
      "  version: \"1.0\"\n" +
      "---\n\nUse `read` and `vscode/askQuestions`.\n",
  });
  const files = [
    internalSkill("_shared", "_shared"),
    internalSkill("review-trust", "review-trust"),
    internalSkill("sdd-apply", "sdd-apply"),
    {
      path: "skills/idd/SKILL.md",
      content: "---\nname: idd\ndescription: \"User-invocable skill.\"\n---\n\nBody.\n",
    },
    {
      path: "agents/review-trust.agent.md",
      content:
        "---\n" +
        "name: review-trust\n" +
        "description: Reviewer.\n" +
        "tools: ['read', 'search']\n" +
        "disable-model-invocation: true\n" +
        "user-invocable: false\n" +
        "target: vscode\n" +
        "---\n\nBody.\n",
    },
  ];

  const agy = transform({ files, profile: antigravity, models: MODELS });
  for (const dir of ["_shared", "review-trust", "sdd-apply"]) {
    const content = find(agy, `skills/${dir}/SKILL.md`).content;
    const fm = parse(content).frontmatter;
    assert.equal(getField(fm, "disable-slash-command")?.value, "true", `${dir} disable-slash-command`);
    assert.equal(getField(fm, "disable-model-invocation")?.value, "true", `${dir} preserves disable-model-invocation`);
    assert.equal(getField(fm, "user-invocable"), null, `${dir} strips user-invocable`);
    assert.match(content, /metadata:\n  version: "1\.0"/, `${dir} preserves nested metadata`);
    assert.match(content, /Use `read_file` and `ask_question`\./, `${dir} still substitutes prose tools`);
  }

  const iddFm = parse(find(agy, "skills/idd/SKILL.md").content).frontmatter;
  assert.equal(getField(iddFm, "disable-slash-command"), null, "user-invocable skill stays slash-invocable");

  const agentFm = parse(find(agy, "agents/review-trust.agent.md").content).frontmatter;
  assert.equal(getField(agentFm, "disable-model-invocation")?.value, "true", "disable-model-invocation is no longer stripped");

  // None of the other 6 targets receive Antigravity-only frontmatter fields.
  for (const other of [claude, vscode, githubCopilot, opencode, codex, cursor]) {
    const out = transform({ files, profile: other, models: MODELS });
    const sharedPath = other.skillDir ? `${other.skillDir}/_shared/SKILL.md` : "skills/_shared/SKILL.md";
    const shared = find(out, sharedPath).content;
    const fm = parse(shared).frontmatter;
    assert.equal(getField(fm, "disable-slash-command"), null, `${other.id} must not get disable-slash-command`);
    assert.equal(getField(fm, "user-invocable")?.value, "false", `${other.id} keeps source user-invocable`);
    for (const file of out.files) {
      assert.doesNotMatch(file.content, /^(?:mainAgent|subagent|inheritMcp|commandExecutionPolicy|disable-slash-command):/m, `${other.id} ${file.path}`);
    }
  }
});

test("antigravity emits non-colliding SDD meta-commands as flat skills, prefixes relative rule globs, and drops .mcp.json", () => {
  const files = [
    {
      path: "commands/sdd-apply.prompt.md",
      content: "---\nname: sdd-apply\ndescription: Apply phase.\nagent: sdd-orchestrator\n---\n\nApply `${input:changeName}`.\n",
    },
    {
      path: "commands/sdd-new.prompt.md",
      content: "---\nname: sdd-new\ndescription: Start a new change.\nagent: sdd-orchestrator\n---\n\nStart: `${input:request}`.\n",
    },
    {
      path: "commands/sdd-lite.prompt.md",
      content: "---\nname: sdd-lite\ndescription: Run lite mode.\nagent: sdd-orchestrator\n---\n\nClassify: `${input:request}`.\n",
    },
    {
      path: "commands/sdd-ff.prompt.md",
      content: "---\nname: sdd-ff\ndescription: Fast-forward planning.\nagent: sdd-orchestrator\nargument-hint: \"<goal>\"\ntools: ['agent', 'read', 'search', 'edit']\n---\n\nUser input: `${input}`\n",
    },
    {
      path: "commands/sdd-continue.prompt.md",
      content: "---\nname: sdd-continue\ndescription: Continue SDD phase.\nagent: sdd-orchestrator\n---\n\nContinue `${input:changeName}`.\n",
    },
    {
      path: "skills/sdd-apply/SKILL.md",
      content: "---\nname: sdd-apply\ndescription: Phase executor.\ndisable-model-invocation: true\nuser-invocable: false\n---\n\nExecutor body.\n",
    },
    {
      path: "rules/sdd-openspec.instructions.md",
      content: "---\ndescription: OpenSpec paths.\napplyTo: 'openspec/**, ./docs/**, **/*.ts, /etc/hosts, C:/abs/**'\n---\n\nRule body.\n",
    },
    {
      path: ".mcp.json",
      content: JSON.stringify({ mcpServers: { markitdown: { command: "uvx", args: ["markitdown-mcp"] } } }),
    },
  ];

  const agy = transform({ files, profile: antigravity, models: MODELS, withSdd: true });

  // A2: zero commands/*.prompt.md; 4 non-colliding meta-commands as flat skills; colliding phase skill untouched.
  assert.deepEqual(
    agy.files.filter((f) => f.path.startsWith("commands/")),
    [],
    "antigravity must omit commands/*.prompt.md",
  );
  for (const name of ["sdd-continue", "sdd-ff", "sdd-lite", "sdd-new"]) {
    const skill = find(agy, `skills/${name}/SKILL.md`);
    assert.ok(skill, `antigravity must emit skills/${name}/SKILL.md`);
    const { frontmatter, body } = parse(skill.content);
    assert.equal(getField(frontmatter, "name")?.value, name);
    assert.equal(getField(frontmatter, "disable-model-invocation")?.value, "true");
    assert.equal(getField(frontmatter, "disable-slash-command"), null, `${name} must remain slash-invocable`);
    for (const stripped of ["agent", "target", "tools", "argument-hint"]) {
      assert.equal(getField(frontmatter, stripped), null, `${name} must strip ${stripped}`);
    }
    assert.match(body, /\$ARGUMENTS/, `${name} must substitute single/bare input with $ARGUMENTS`);
    assert.doesNotMatch(body, /\$\{input/, `${name} must not leave \${input} residue`);
    assert.match(body, /Spawn the `sdd-orchestrator` agent/, `${name} must route to sdd-orchestrator`);
  }
  const applySkill = find(agy, "skills/sdd-apply/SKILL.md");
  assert.ok(applySkill, "colliding phase skill must survive intact");
  assert.match(applySkill.content, /Executor body\./, "colliding command must not overwrite phase skill");
  assert.equal(getField(parse(applySkill.content).frontmatter, "disable-slash-command")?.value, "true");
  assert.equal(find(agy, "skills/commands/sdd-new/SKILL.md"), undefined, "antigravity uses flat skills/<name>/SKILL.md");

  // A3: drop .mcp.json and keep managedRoots for stale pruning.
  assert.equal(find(agy, ".mcp.json"), undefined, "antigravity must drop .mcp.json");
  assert.ok(Array.isArray(antigravity.managedRoots) && antigravity.managedRoots.includes(".mcp.json"));
  assert.ok(antigravity.managedRoots.includes("commands"));

  // M1: prefix relative rule globs with **/ without touching already-prefixed or absolute globs.
  const ruleFm = parse(find(agy, "rules/sdd-openspec.instructions.md").content).frontmatter;
  assert.equal(getField(ruleFm, "trigger")?.value, "glob");
  assert.equal(getField(ruleFm, "globs")?.value, "**/openspec/**, **/docs/**, **/*.ts, /etc/hosts, C:/abs/**");

  // Non-regression: other targets keep their own rule globs, command paths, and .mcp.json handling.
  const copilotOut = transform({ files, profile: githubCopilot, models: MODELS, withSdd: true });
  assert.equal(
    getField(parse(find(copilotOut, ".github/instructions/sdd-openspec.instructions.md").content).frontmatter, "applyTo")?.value,
    "openspec/**,./docs/**,**/*.ts,/etc/hosts,C:/abs/**",
  );
  assert.ok(find(copilotOut, ".mcp.json"), "github-copilot keeps .mcp.json");
  const codexOut = transform({ files, profile: codex, models: MODELS, withSdd: true });
  assert.ok(find(codexOut, "skills/commands/sdd-apply/SKILL.md"), "codex still emits colliding commands under skills/commands/");
  assert.equal(getField(parse(find(codexOut, "skills/commands/sdd-new/SKILL.md").content).frontmatter, "disable-model-invocation"), null);
});

test("antigravity emits native model tier aliases, omits inherit, and respects validated overrides", () => {
  const files = [...makeSource(), { path: "agents/sdd-init.agent.md", content: "---\nname: sdd-init\ndescription: Init.\n---\nBody.\n" }];
  const models = {
    agents: { ...MODELS.agents, "sdd-init": "cheap" },
    tiers: {
      premium: { ...MODELS.tiers.premium, antigravity: "pro" },
      default: { ...MODELS.tiers.default, antigravity: "inherit" },
      cheap: { ...MODELS.tiers.cheap, antigravity: "flash" },
    },
  };
  const modelOf = (out, file) => getField(parse(find(out, file).content).frontmatter, "model")?.value ?? null;
  const defaults = transform({ files, profile: antigravity, models });
  assert.deepEqual([modelOf(defaults, "agents/sdd-orchestrator.agent.md"), modelOf(defaults, "agents/sdd-apply.agent.md"), modelOf(defaults, "agents/sdd-init.agent.md")], ["pro", null, "flash"]);
  const over = transform({ files, profile: antigravity, models: { ...models, userModels: { premium: "INHERIT", cheap: "FLASH_LITE" } } });
  assert.deepEqual([modelOf(over, "agents/sdd-orchestrator.agent.md"), modelOf(over, "agents/sdd-init.agent.md")], [null, "flash_lite"]);
});

test("antigravity emits native .antigravity-plugin/plugin.json, assets/logo.svg, and relative hooks without affecting other targets", () => {
  const files = makeSource().map((f) => (f.path === "hooks/hooks.json" ? {
    path: f.path,
    content: JSON.stringify({
      hooks: {
        SessionStart: [{ type: "command", command: 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js" session-start' }],
        PreToolUse: [{ type: "command", command: 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js" pre-tool-use' }],
      },
    }),
  } : f));
  const agy = transform({ files, profile: antigravity, models: MODELS });
  const manifest = JSON.parse(find(agy, ".antigravity-plugin/plugin.json").content);
  assert.equal(manifest.name, "ospec-workflow");
  assert.equal(manifest.version, "2.1.0");
  assert.equal(manifest.logo, "assets/logo.svg");
  assert.ok(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length > 0);
  for (const key of ["agents", "commands", "skills", "rules", "hooks", "mcpServers"]) assert.equal(Object.hasOwn(manifest, key), false);
  assert.equal(find(agy, ".claude-plugin/plugin.json"), undefined);
  assert.match(find(agy, "assets/logo.svg").content, /^<svg /);
  assert.match(find(agy, "hooks.json").content, /\.\/scripts\/hooks\/ospec-antigravity-hook\.js/);
  assert.equal(find(transform({ files, profile: claude, models: MODELS }), ".antigravity-plugin/plugin.json"), undefined);
});

test("github-copilot emits reasoning-effort from agentProfile and strips stale reasoning-effort when absent (E1.172)", () => {
  const files = [
    ...makeSource(),
    { path: "agents/idd-worker.agent.md", content: "---\nname: idd-worker\ndescription: Worker.\nreasoning-effort: low\n---\nBody.\n" },
    { path: "agents/review-trust.agent.md", content: "---\nname: review-trust\ndescription: Trust.\n---\nBody.\n" },
  ];
  const models = {
    agents: { ...MODELS.agents, "idd-worker": "session", "review-trust": "premium" },
    tiers: { ...MODELS.tiers, session: {} },
    agentProfile: {
      worker: { effort: "medium" },
      reviewers: { model: "gpt-6 Sol (copilot)", effort: "xhigh" },
    },
  };
  const out = transform({ files, profile: githubCopilot, models });
  const workerFm = parse(find(out, ".github/agents/idd-worker.agent.md").content).frontmatter;
  const reviewFm = parse(find(out, ".github/agents/review-trust.agent.md").content).frontmatter;
  assert.equal(getField(workerFm, "model"), null);
  assert.equal(getField(workerFm, "reasoning-effort")?.value, "medium");
  assert.equal(getField(reviewFm, "model")?.value, "gpt-6 Sol (copilot)");
  assert.equal(getField(reviewFm, "reasoning-effort")?.value, "xhigh");

  // When a model is resolved without effort, stale reasoning-effort is stripped.
  const withoutEffort = transform({ files, profile: githubCopilot, models: { ...models, agentProfile: undefined, userModels: { session: "gpt-6" } } });
  const cleanedFm = parse(find(withoutEffort, ".github/agents/idd-worker.agent.md").content).frontmatter;
  assert.equal(getField(cleanedFm, "model")?.value, "gpt-6");
  assert.equal(getField(cleanedFm, "reasoning-effort"), null);
});

