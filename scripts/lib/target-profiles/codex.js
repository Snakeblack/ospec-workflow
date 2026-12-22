"use strict";

// Declarative OpenAI Codex CLI target profile (Bloque 5.1). Consumed by
// target-transform.js. Layout is closest to `claude` (a real plugin bundle),
// but with two emission branches that do not exist for any other target:
// agents are emitted as TOML (outside the plugin bundle) and commands are
// emitted as invocable skills (never as deprecated "prompts"). See design.md
// "Codex target profile" and decisions/adr-001.md for the rules strategy.
//   - agents   -> .codex/agents/<name>.toml (agentFile.format:"toml"), never
//     referenced from the plugin manifest.
//   - commands -> skills/commands/<name>/SKILL.md (commandFile.format:"skill"),
//     invocable as $sdd-*; no `prompts/` path is ever emitted (deprecated).
//   - rules    -> global ones into a synthesized AGENTS.md at the output root,
//     Codex's native layered-instructions file, read for the main thread and
//     every spawned subagent; the rest into the orchestrator skill (E0.4).
//   - orchestrator -> skills/sdd-orchestrator/SKILL.md, loaded on demand.
//   - manifest -> .codex-plugin/plugin.json, reshaped via an allowlist
//     (keepFields) + interface injection + rename (NOT the omit/drop deny-list
//     used by claude): future-proof against new canonical manifest keys, and
//     agents are naturally absent since they are not in the allowlist.
//   - question_gate -> resolve the live host's question capability and mode
//     through the shared protocol. Availability differs between desktop, CLI,
//     and planning modes; a build cannot pin one question channel for all.

const trustCoverage = verdict =>
  "Complete the static defensive assessment in one pass across every requested path. " +
  "Do not add open-ended searches, running tests or scans, external provenance or hypothetical deployments. " +
  "Assess every obligation independently. Merely reading all paths is insufficient. " +
  "Identify explicit defensive requirements without narrowing scope. Same file: check each control. " +
  "Use permitted source, diff, test assertions and supplied results before declaring a gap.\n\n" +
  verdict +
  "IDD: return result_contract JSON only. Copy request_digest. Include every path in reviewed with actual line cites.\n\n" +
  "Only if essential evidence remains inaccessible or a required check is undecidable under host limits, " +
  "finish all permitted checks and return plain text headed 'Incomplete trust review' " +
  "with the limit, separate verified and pending lists, no approval or JSON. " +
  "For each verified item cite file:line or identifiable supplied evidence (assertion or result). " +
  "List every unchecked obligation as pending. " +
  "Include 'Show both lists to the user. Leave the review pending. Never retry, replace the reviewer or submit to ospec review record or ospec review validate.'";

module.exports = {
  id: "codex",
  layout: "dot-codex",

  agentFile: { from: ".agent.md", to: ".toml", format: "toml" },
  agentDir: ".codex/agents",

  agentInstructions: {
    "review-trust": trustCoverage(
      "Consult request_log if supplied and permitted local contracts (e.g. README). Check exact boundaries. " +
      "Trace applicable controls and predecessor findings. Assess missing controls. " +
      "Coverage can be complete even with blocking findings. Use findings: [] only when clean. "),
    "review-correction": "Apply this only to IDD trust corrections or owner `trust` within frozen IDs and criteria. " +
      trustCoverage("Return one outcome per frozen ID. A demonstrated failure is unresolved. Include regression evidence. "),
  },

  // Codex custom-agent TOML files are configuration layers. Pin the maximum
  // depth in every generated agent so an SDD coordinator can dispatch a phase
  // worker, but that worker cannot fan out another layer of agents. This keeps
  // the coordinator/worker boundary enforceable even when a user's global
  // config has raised the default for a different workflow.
  agentSettings: { max_depth: 1 },
  nativeModelFields: ["model_reasoning_effort", "model_verbosity"],

  commandFile: { from: ".prompt.md", format: "skill" },

  // E0.4: AGENTS.md carries only the global rules (router, attribution); the
  // installer writes it as a marked block. Every other always-active rule joins
  // the orchestrator, which is a skill loaded only on entering SDD.
  rules: { strategy: "inline-into-orchestrator", globalFile: "AGENTS.md" },

  idd: {
    questions: [
      "Main thread only, outside approvals and `ospec auto`: for interactive",
      "clarifications and `open-facts` or `user-decision` with options, prefer",
      "`request_user_input` or `functions.request_user_input_async` if exposed",
      "and allowed in this mode. Follow its schema, recommendation first, allow",
      "free text. Else ask in chat. Wait for an explicit user reply. Neither",
      "preselection nor async return counts. For gates read",
      "`references/approvals.md` first and end your turn.",
    ],
  },

  orchestrator: {
    agent: "sdd-orchestrator",
    emitAs: "skill",
    skillPath: "skills/sdd-orchestrator/SKILL.md",
    entry: "skill `sdd-orchestrator`",
    description:
      "SDD orchestrator — coordinate phases, delegate to the sdd-* phase agents, enforce review/TDD gates, and persist OpenSpec state. Load only for /sdd-* commands or an explicit spec-driven request.",
  },

  // sandbox_mode derives from the tools[] capability declaration (edit ->
  // workspace-write; everything else, e.g. the 4R reviewers' read/search-only
  // grants, -> read-only). No new frontmatter field is introduced.
  sandboxByCapability: { writeTool: "edit", write: "workspace-write", read: "read-only" },

  // A protocol reference avoids duplicating a long fallback at every gate.
  // rules/sdd-common.instructions.md defines native selection and chat fallback.
  toolMap: {
    "vscode/askQuestions": {
      degrade: "the active host question protocol",
    },
    AskUserQuestion: {
      degrade: "the active host question protocol",
    },
    read: "read",
    search: "read",
    edit: "edit",
    execute: "shell",
    agent: "spawn a subagent",
  },

  // Rewrite ${input:NAME} -> ${NAME:-} in .mcp.json env/args/url/headers, same
  // env-expansion convention as claude/github-copilot.
  mcpPlaceholders: { style: "env-expansion" },

  // Codex loads native lifecycle hooks from hooks.json.  The installer expands
  // the runtime placeholder to ~/.codex/ospec-workflow, so this remains a
  // plugin-free global installation.
  hooks: { format: "codex", source: "hooks/hooks.json", location: "hooks.json" },

  // Drop the Claude/VS Code/plugin specific files since Codex is no longer a plugin.
  drop: [".claude-plugin/", ".mcp.json"],
  managedRoots: [".mcp.json"],

  validate: ["node", "scripts/configure/validate-codex.js", "{out}"],
};
