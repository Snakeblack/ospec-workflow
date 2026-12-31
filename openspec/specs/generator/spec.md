# Domain Spec: generator

## Overview

The generator is the build pipeline that transforms the canonical source plugin tree into target-native file distributions for seven supported targets: `claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, and `antigravity`. It is composed of a pure transform layer (`scripts/lib/target-transform.js`) and an IO shell (`scripts/configure/cli.js`) that handles filesystem reads, writes, and validation.

## Source files

- `scripts/configure/cli.js` — IO shell: loads source tree, invokes transform, writes output, runs validator
- `scripts/lib/target-transform.js` — pure transform: reshapes files according to target profile
- `scripts/lib/target-profiles/claude.js` — Claude Code target profile
- `scripts/lib/target-profiles/vscode.js` — VS Code target profile
- `scripts/lib/target-profiles/github-copilot.js` — GitHub Copilot target profile
- `scripts/lib/target-profiles/opencode.js` — opencode target profile
- `scripts/lib/target-profiles/opencode-plugin.js` — opencode JS plugin source shim
- `scripts/lib/opencode-config.js` — opencode config directory, JSON/JSONC selection, and V2 MCP merge helpers
- `scripts/lib/frontmatter.js` — YAML-lite frontmatter parser / serializer
- `scripts/lib/model-resolver.js` — model resolution from models.yaml data
- `scripts/configure/validate-github-copilot.js` — GitHub Copilot output validator
- `scripts/configure/validate-opencode.js` — opencode output validator
- `scripts/configure/validate-cursor.js` — Cursor output validator
- `scripts/lib/target-profiles/cursor.js` — Cursor target profile
- `scripts/configure/claude-marketplace.js` — Claude marketplace build helper

## Scenarios

### Requirement: Source tree loading ampliado

#### Scenario: Carga del árbol fuente con entry scripts de skill

- GIVEN the generator is invoked with a `sourceDir` and a set of `SOURCE_ROOTS`
- WHEN `loadTree` runs
- THEN it MUST collect files from each root that exists, recursing into directories and reading file contents as UTF-8 strings into `{ path, content }` objects
- AND it MUST additionally invoke `gatherRuntimeScripts` to include both (a) the runtime hook scripts and (b) the skill entry-point scripts listed below as additional BFS roots, resolving the full transitive `require()` closure of both groups (resolved statically by regex, no dynamic evaluation)

**Skill entry-point allowlist** (additional BFS roots alongside `hooks/*.js`):

| Script | Role |
|--------|------|
| `scripts/lib/review-dimensions.js` | quality review evidence normalization |
| `scripts/lib/review-gate-state.js` | 4R gate `next_action` adapter |
| `scripts/lib/review-lineage.js` | bounded review lineage reducer |
| `scripts/lib/federation-marker.js` | enroll runtime |
| `scripts/lib/federation-explore.js` | explore runtime |
| `scripts/lib/workspace-general-baseline.js` | general-baseline runtime |
| `scripts/lib/federation-baseline-orchestrator.js` | baseline-orchestrator runtime |
| `scripts/lib/strict-tdd-evidence-remediation.js` | Strict TDD evidence remediation reducer |

All eight scripts and their transitive `require()` dependencies MUST be present in the dist of ALL seven targets (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`) under `scripts/lib/`.
And it MUST NOT include test files (`.test.js`) or generator-only modules (`target-*`, `frontmatter`, `model-resolver`, `configure/`) in the runtime script bundle. Transitive dependencies are subjected to the same exclusion check, preventing excluded files from being resolved or bundled.
When `loadTree` reads files under `SOURCE_ROOTS` or a profile's optional `sourceRoots`, I/O failures MUST propagate and fail the configure run (no warn-and-skip).
And it MUST silently skip any root that does not exist on disk.
When a target profile declares `sourceRoots`, `runConfigure` MUST load those roots in addition to the canonical `SOURCE_ROOTS`.

The canonical `SOURCE_ROOTS` are:
`.claude-plugin/plugin.json`, `hooks/hooks.json`, `.mcp.json`, `agents/`, `commands/`, `rules/`, `skills/`.

(Previously: four federation entry scripts and five targets; entry allowlist now includes review-lineage and Strict TDD remediation modules, and `cursor` remains a sixth target.)

#### Scenario: Skill entry-point scripts present in dist

- GIVEN the source tree contains the eight skill entry-point scripts under `scripts/lib/`
- WHEN `gatherRuntimeScripts` runs during generation for any of the seven targets (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`)
- THEN `review-dimensions.js`, `review-gate-state.js`, `review-lineage.js`, `federation-marker.js`, `federation-explore.js`, `workspace-general-baseline.js`, `federation-baseline-orchestrator.js`, and `strict-tdd-evidence-remediation.js` MUST each appear in the collected runtime file set
- AND they MUST be emitted under `scripts/lib/` in the output dist

#### Scenario: Generator-only modules excluded from dist

- GIVEN the source tree contains generator modules such as `scripts/lib/target-transform.js` and `scripts/configure/cli.js`
- WHEN `gatherRuntimeScripts` collects the runtime script bundle
- THEN no file matching `target-*`, `frontmatter.js`, `model-resolver.js`, any `configure/` module, or `*.test.js` MUST appear in the output
- AND this exclusion applies regardless of whether those modules are transitively required by any non-excluded script

#### Scenario: Transitive dependency of an entry script included

- GIVEN `scripts/lib/federation-marker.js` contains a static `require('./some-dep')` call and `some-dep.js` is not itself an excluded module
- WHEN `gatherRuntimeScripts` resolves the transitive closure from `federation-marker.js`
- THEN `scripts/lib/some-dep.js` MUST also be present in the collected runtime file set
- AND resolution MUST use only static regex matching on `require()` calls — no script execution

### Scenario 2: Pure transform — file routing

Given a loaded file collection, a target profile, and models data,
When `transform` is called,
Then each file MUST be routed through exactly one handler in this priority order:
1. Dropped files (profile `drop` list) — removed from output.
2. Plugin manifest (`profile.manifest.location`) — field-stripped via `reshapeManifest`.
3. Hooks file with `shape: "nested"` — wrapped in an outer group array via `nestHooks`.
4. Hooks file with `format: "copilot"` — reshaped to Copilot schema via `copilotHooks`.
5. Hooks file with `format: "codex"` — reshaped via `codexHooks`.
6. Hooks file with `format: "cursor"` — reshaped via cursor hooks (REQ-generator-007).
7. Rules files (`rules/` prefix) — inlined, instruction files, config-referenced, or `.mdc` per `profile.rules.strategy` (including `to-mdc` per REQ-generator-006).
8. Agent files (matching `profile.agentFile.from`) — handled via `handleAgent` (frontmatter strip, model injection, optional `readonly`, tool name substitution); or emitted as an orchestrator skill when the profile sets `orchestrator.emitAs: "skill"`; or emitted as a TOML file per `agentFile.format: "toml"` (REQ-generator-001), excluded from the plugin manifest bundle in that case.
9. Command files (matching `profile.commandFile.from`) — handled via `handleCommand` (frontmatter strip, variable substitution); or emitted as an invocable skill per `commandFile.format: "skill"` (REQ-generator-002).
10. **`.mcp.json` for profiles with MCP placeholder normalization enabled** (`profile.mcpPlaceholders` truthy) — every `${input:NAME}` occurrence in `env`, `args`, `url`, and `headers` string values MUST be rewritten to `${NAME:-}` before the file is added to the output tree; intercepted here and MUST NOT reach step 11.
11. Passthrough (skills, shared docs with `.md` extension) — tool name substitution in prose applied; binary/other files copied as-is.

And synthesized files (e.g. `opencode.json`, the opencode JS plugin shim) MUST be appended after the per-file pass.
And the output file array MUST be sorted deterministically by path (lexicographic ascending) regardless of OS filesystem read order.

(Previously: routing listed nested + copilot hooks only and three rules strategies; now includes explicit `codex`/`cursor` hooks formats and `to-mdc` rules, with step renumbering.)

### Scenario 3: Rules strategy dispatch

Given a profile with a `rules.strategy` field,
When a `rules/*.md` file is processed,
Then:
- If `strategy` is `"inline-into-orchestrator"`: the file MUST be dropped from output (content is folded into the orchestrator agent/skill by a separate collector).
- If `strategy` is `"to-instructions"`: the file MUST be emitted under `profile.rules.dir/` with the target extension and the host's scope field (`applyTo`, or `trigger` plus `globs`) per REQ-generator-020.
- If `strategy` is `"to-instructions-config"`: a global rule MUST be emitted under `profile.rules.dir/` and referenced from the synthesized config file (e.g. `opencode.json`); no `applyTo` key is added. Scoped rules follow REQ-generator-020.
- If `strategy` is `"to-mdc"`: the file MUST be emitted as `.mdc` per REQ-generator-006.

(Previously: every `to-instructions` rule received `applyTo: "**"` and every `to-instructions-config` rule was always applied; since E0.2 the source scope is kept.)

### Scenario 4: Orchestrator skill emission (Claude target)

Given the claude profile with `orchestrator.emitAs: "skill"`,
When the agent file matching `orchestrator.agent` (i.e. `agents/sdd-orchestrator.agent.md`) is processed,
Then the generator MUST emit it at `orchestrator.skillPath` (`skills/sdd-orchestrator/SKILL.md`),
And MUST prepend the collected rules content (from all `rules/*.md` files) into that file,
And MUST NOT also emit the agent file at its default agent path.

### Scenario 5: Tool name substitution

Given a target profile with a `toolMap` (abstract-name → target-name mapping),
When any `.md` file passes through the transform (agent, command, or passthrough),
Then every occurrence of an abstract tool name (e.g. `Read`, `Edit`, `Bash`, `Grep`, `Glob`, `Agent`, `AskUserQuestion`) in the prose MUST be replaced with the target-specific name.
And when an abstract name maps to an array (e.g. `edit: ["Edit", "Write"]`), prose references MUST collapse to the primary (first) name.

### Scenario 6: Model injection from models.yaml

Given a `models.yaml` file that maps each agent to a tier, and the user's model for each tier of the target when an installer passes one (`userModels`, E4.12),
When a target profile sets `model.format`,
Then the generator MUST parse `models.yaml` without any YAML library dependency (custom parser),
And MUST inject the resolved model name into each agent's frontmatter `model:` field.
And the user's model for the agent's tier MUST take precedence; otherwise only a model name that `models.yaml` declares for the tier and target (Claude's aliases) MUST be used.
And for the `claude` target with `format: "alias"`, model values MUST be emitted as alias strings.
And for the `opencode` target with `format: "provider-slug"`, the user's model MUST be emitted as written (a provider-prefixed slug such as `provider/model`).
And if a model resolves to the `OMIT` sentinel, the `model:` field MUST be omitted entirely from the output frontmatter.
And a plain build (`dist/`, CI, the published marketplace) MUST NOT read the user's assignment.

### Scenario 7: Hooks reshaping — nested format (Claude)

Given the claude profile with `hooks.shape: "nested"`,
When `hooks/hooks.json` is processed,
Then each event's array of hook entries MUST be wrapped in `[{ hooks: ...] }]`,
So the output JSON has the shape `{ hooks: { EventName: [{ hooks: [...] }], ... } }`.

### Scenario 8: Hooks reshaping — Copilot format

Given the github-copilot profile with `hooks.format: "copilot"`,
When `hooks/hooks.json` is processed,
Then:
- The output file MUST be placed at `profile.hooks.location` (`.github/hooks/hooks.json`).
- Event names MUST be remapped using `profile.hooks.eventMap` (e.g. `SessionStart` → `sessionStart`).
- Events with no entry in the event map (e.g. `PreCompact`) MUST be dropped.
- The `${CLAUDE_PLUGIN_ROOT}/` prefix in command strings MUST be stripped.
- Timeout fields MUST be renamed from `timeout` to `timeoutSec`.

### Scenario 9: opencode synthesis

Given the opencode profile,
When `synthesizeFiles` runs after the per-file pass,
Then the generator MUST produce:
1. `opencode.json` — containing `$schema`, `mcp.servers.<name>` (V2 format transformed from `.mcp.json` entries into `{type, command, environment}` for stdio or `{type, url, headers}` for remote, omitting `enabled` and setting `disabled: true` only when disabled), and `instructions` (glob path referencing `.opencode/instructions/*.md`).
2. `.opencode/plugins/ospec.js` — the JS hook bridge shim (verbatim from `opencode-plugin.js`).
And `.mcp.json` itself MUST be dropped from the opencode output (consumed by the config synthesizer).
And skills MUST be emitted under `.opencode/skills/` (native project-local discovery in OpenCode 1.x and 2.x) instead of root `skills/`.
And generated agent files under `.opencode/agents/*.md` MUST omit `name:` and `tools:`, emitting a least-privilege `permission:` block map starting with `"*": deny` followed by `allow` entries for the agent's mapped V2 tool permissions (`read`, `grep`, `glob`, `edit`, `shell`, `subagent`, `question`).
Only agents that need a separate skill MAY allow `skill`, restricted to its ID. In particular, `idd-worker` MUST allow only `idd`. Reviewers and `idd-explorer` MUST retain only `read`, `grep` and `glob`.
Repository installs MUST use `.opencode/skills/idd/SKILL.md` for fallback without external access. Global installs MUST restrict `external_directory` to the canonical runtime subdirectories each role needs, including `bin` for agents running the installed CLI, and deny `edit` under that runtime. Destinations containing permission wildcards MUST fail before installation.
The OpenCode SDD orchestrator MUST instruct 2.3+ hosts to launch the independent specialists in one frozen `planLineageGate` `run-lenses` dispatch in parallel, once each, and collect every result before freezing findings. Routing, correction and validation MUST retain their order. Older or unknown versions MUST dispatch sequentially.
After registering idle on a known 2.3+ service, the bridge MUST advertise parallel execution only in the orchestrator's existing `subagent` tool description, without granting tools or changing other agents' context.
Generated tool references MUST use `subagent` and `shell`. Validation MUST reject legacy `task` and `bash` tool names in agent permissions and Markdown instructions while accepting ordinary task prose and Bash code fences.

The OpenCode bridge MUST invoke each hook without a shell, with `windowsHide`, a 4-second timeout, `SIGKILL` and a 1 MiB `maxBuffer`. This applies to both the local binary and the Node fallback. Never execute a Windows `.cmd` shim or search PATH for ospec-hooks.
On timeout, output overflow or process failure the bridge MUST discard even syntactically complete partial output. `pre-tool-use` MUST deny the call with a reason. `post-tool-use` MUST let the tool finish and replace every result string with a notice if redaction fails. The notice MUST NOT quote raw hook output. `session-start` and `stop` MUST continue without injecting context or requesting another turn from a failed response.

### Scenario 10: Stale artifact pruning

Given a prior generation run that produced files in `outDir`,
When `writeTree` runs with a new set of desired files,
Then it MUST identify every managed root (top-level directories or files owned by the generator, including those automatically derived from desired file output paths and any additional roots explicitly declared via `profile.managedRoots`),
And MUST delete any file in those roots that is NOT in the desired output set (if a managed root itself is a file, the generator prunes it when it is not in the desired set),
And MUST then prune any directory left empty after deletion.
And it MUST NOT delete or touch files or directories that the generator never produces (non-managed roots).
And it MUST NOT use a whole-directory `rmSync` to avoid destructive blast radius.

### Scenario 11: Validation gate

Given a target profile with a `validate` field (argv array),
When the generator finishes writing the output tree,
Then it MUST spawn the validator as a child process with `shell: false` (no shell interpretation of arguments),
And it MUST substitute the `{out}` placeholder in validator args with the actual output path.
And if the command is `claude`, it resolves the binary path using the same PATH and WinGet LocalAppData fallbacks as the installation module.
And if spawning the validator child process fails (e.g. spawn error / file not found), the validation MUST return status code 1 and write the execution error to stderr rather than throwing an uncaught exception.
And if the validator exits with non-zero status OR its stdout matches `/(\d+)\s+errors?,\s*(\d+)\s+warnings?/i` with any error or warning count > 0, the validation MUST be considered failed.
And it MUST be possible to skip validation via `--no-validate` flag.

### Scenario 12: CLI entry point

Given the CLI is invoked as `node scripts/configure/cli.js --target <target> [--out dir] [--source dir] [--no-validate]`,
When arguments are parsed,
Then:
- `--target` MUST be one of `claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`; an unknown target causes exit code 2.
- `--out` defaults to `dist/<target>` relative to cwd.
- `--source` defaults to the checkout root that owns the CLI (resolved from the script location), so the CLI works from any cwd.
- If `--target` is missing or invalid, the CLI MUST write a usage hint to stderr and set `process.exitCode = 2`.
- On success, the CLI MUST print a summary of generated file paths to stdout.
- On validation failure, the validator's output MUST be forwarded to stdout/stderr and the CLI exit code MUST reflect the validator's exit code (non-zero).
- If the CLI execution encounters an uncaught error, it MUST write the fatal error stack or message to stderr and terminate with exit code 1.

(Previously: five accepted targets; `cursor` is the sixth, validated by `scripts/configure/validate-cursor.js`; `--source` defaulted to `process.cwd()`.)

### Scenario 13: MCP Placeholder Normalization (Per-Profile Opt-In)

A target profile MAY declare MCP placeholder normalization by setting `mcpPlaceholders` (or an equivalent profile config key) to a truthy value. When a profile opts in, the transform MUST rewrite every `${input:NAME}` substring found in `.mcp.json` `env`, `args`, `url`, and `headers` string values to `${NAME:-}` before adding the file to the output tree. Profiles that do not opt in — notably `vscode` — MUST NOT have their `.mcp.json` modified.

#### Scenario: All four string fields normalized
- GIVEN a profile opts in and the source `.mcp.json` has `${input:KEY}` in `env`, `args`, `url`, and `headers` values
- WHEN `transform` rewrites `.mcp.json`
- THEN every occurrence in all four fields MUST be rewritten to `${KEY:-}`
- AND no `${input:` substring MUST remain in any of those fields

#### Scenario: github-copilot profile opts in
- GIVEN the github-copilot profile has MCP placeholder normalization enabled
- AND the source `.mcp.json` contains `${input:DOCS_API_KEY}` in an `env` block
- WHEN the generator produces the github-copilot output
- THEN the output `.mcp.json` MUST contain `${DOCS_API_KEY:-}` and MUST NOT contain `${input:`

#### Scenario: No input placeholders in source — output unchanged
- GIVEN a profile opts in but the source `.mcp.json` contains no `${input:` occurrences
- WHEN `transform` processes `.mcp.json`
- THEN the output MUST be identical to the source (no spurious mutations)

#### Scenario: vscode profile does not opt in — source preserved
- GIVEN the vscode profile does NOT declare MCP placeholder normalization
- WHEN the generator produces the vscode output
- THEN the output `.mcp.json` MUST preserve every `${input:NAME}` occurrence verbatim

### Scenario 14: No Residual Input Placeholders (Post-Generation Invariant)

After the generator writes the output tree, no `${input:` substring MUST remain in any generated `.mcp.json` for `claude` or `github-copilot`, nor in any `opencode.json` for `opencode`. The `opencode` guarantee is provided by the existing `${input:NAME}` → `{env:NAME}` transform in `transformMcpServers` and MUST remain intact. The `vscode` output is exempt — `${input:}` is its native syntax and MUST be preserved.

#### Scenario: claude output contains no residual placeholders
- GIVEN the source `.mcp.json` contains one or more `${input:NAME}` values
- WHEN the generator produces the claude output
- THEN the generated `.mcp.json` MUST NOT contain any `${input:` substring

#### Scenario: github-copilot output contains no residual placeholders
- GIVEN the source `.mcp.json` contains one or more `${input:NAME}` values
- WHEN the generator produces the github-copilot output
- THEN the generated `.mcp.json` MUST NOT contain any `${input:` substring

#### Scenario: opencode output — existing transform remains correct
- GIVEN the source `.mcp.json` contains `${input:NAME}` in an `env` block
- WHEN the generator produces the opencode `opencode.json`
- THEN all MCP server `environment` values MUST use `{env:NAME}` form
- AND the `opencode.json` MUST NOT contain any `${input:` substring

#### Scenario: vscode output — input placeholders preserved
- GIVEN the source `.mcp.json` contains `${input:DOCS_API_KEY}` in an `env` block
- WHEN the generator produces the vscode output
- THEN the output `.mcp.json` MUST retain `${input:DOCS_API_KEY}` unchanged

### Scenario 15: Validator MCP Residual Placeholder Detection

`validate-github-copilot.js` and `validate-opencode.js` MUST each include a check that fails — emitting at least one error and exiting with non-zero status — when any `${input:` substring is found in the validated output tree. This catch ensures that a misconfigured or new profile that omits the opt-in flag is detected at the validation gate rather than silently shipping broken config to users.

#### Scenario: validate-github-copilot fails on residual placeholder
- GIVEN the github-copilot output tree contains a `.mcp.json` with a `${input:KEY}` value
- WHEN `validate-github-copilot.js` runs against that output
- THEN the validator MUST emit at least one error and MUST exit with non-zero status

#### Scenario: validate-opencode fails on residual placeholder
- GIVEN the opencode output tree contains an `opencode.json` with a `${input:KEY}` value
- WHEN `validate-opencode.js` runs against that output
- THEN the validator MUST emit at least one error and MUST exit with non-zero status

#### Scenario: clean output passes the placeholder check
- GIVEN the output tree contains no `${input:` substrings
- WHEN the relevant validator runs
- THEN the validator MUST NOT report an error from the MCP residual placeholder check

### Scenario 16: Source Fixture MCP Env Block (Test Coverage)

The source test fixture `__fixtures__/source/.mcp.json` MUST contain at least one MCP server entry with an `env` block whose values use `${input:NAME}` syntax. This ensures that golden-comparison tests and transform-unit tests exercise the placeholder normalization path; without this fixture entry, CI passes even when normalization is missing because the path is never triggered.

#### Scenario: Fixture triggers placeholder rewrite in transform tests
- GIVEN `__fixtures__/source/.mcp.json` contains an `env` block with a `${input:NAME}` value
- WHEN the transform test runs for the claude or github-copilot target
- THEN the test MUST assert the generated `.mcp.json` contains `${NAME:-}` and no `${input:` substring

#### Scenario: Fixture triggers {env:NAME} rewrite in opencode tests
- GIVEN `__fixtures__/source/.mcp.json` contains an `env` block with a `${input:NAME}` value
- WHEN the transform test runs for the opencode target
- THEN the test MUST assert `opencode.json` contains `{env:NAME}` and no `${input:` substring

### Requirement: Agent Files May Emit TOML For Codex-Style Profiles {#REQ-generator-001}

A target profile MAY declare `agentFile.format: "toml"`. When declared, step 6 of the
transform pipeline (agent file handling) MUST, instead of stripping frontmatter into
markdown, convert the agent's frontmatter `name`/`description` into top-level TOML keys,
fold the markdown body into a `developer_instructions` TOML string, resolve `model` and
`model_reasoning_effort` using the existing model-injection mechanism (generator
Scenario 6, including the `OMIT` sentinel behavior): the model comes from the user's
assignment, and the tier's reasoning effort from `models.yaml` is emitted only with it, and assign `sandbox_mode`
from the agent's declared capability marker. The emitted file MUST be written to
`profile.agentFile.to` and MUST NOT be included in the profile's plugin manifest bundle
(`profile.manifest`) — agent files emitted in TOML format are shipped outside the bundle.
The emitted TOML file's path, and every path it references, MUST additionally satisfy
the safe `./`-relative path contract (generator Requirement REQ-generator-004).
(Previously: no explicit path-safety contract was cross-referenced for the emitted TOML
path.)

#### Scenario: Agent frontmatter converted to TOML fields

- GIVEN an agent file with frontmatter `name`, `description`, and a capability marker
- WHEN a profile with `agentFile.format: "toml"` processes it
- THEN the output MUST be a TOML file at `profile.agentFile.to` with `name`,
  `description`, `developer_instructions`, and `sandbox_mode` keys populated from the
  source frontmatter, body, and capability marker respectively

#### Scenario: Missing models.yaml column omits model field

- GIVEN `models.yaml` has no column for the current target
- WHEN the TOML emitter resolves `model` for an agent
- THEN the `model` key MUST be omitted entirely from the TOML output (fail-soft, no error)

#### Scenario: TOML agents excluded from plugin bundle

- GIVEN a profile with `agentFile.format: "toml"` and a `profile.manifest` bundle
- WHEN the generator reshapes the manifest via `reshapeManifest`
- THEN the manifest output MUST NOT reference agent files or an `agents` key

#### Scenario: Emitted TOML path is safe and `./`-relative

- GIVEN a profile with `agentFile.format: "toml"` targets the codex payload
- WHEN the generator writes the TOML agent file
- THEN its output path MUST be `./`-relative with no `..` traversal segment

### Requirement: Command Files May Emit Invocable Skills For Codex-Style Profiles {#REQ-generator-002}

A target profile MAY declare `commandFile.format: "skill"`. When declared, step 7 of the
transform pipeline (command file handling) MUST emit each `commands/*.prompt.md` under a
`skills/commands/<name>/SKILL.md` path — namespaced under a `commands/` subdirectory,
never at the bare `skills/<name>/SKILL.md` path — instead of a passthrough command file.
This namespacing is REQUIRED because `skills/<name>/SKILL.md` is already the established
output path for existing context-doc skills (passed through unchanged by step 9), and a
command source file frequently shares its base name with one of those (e.g. both
`commands/sdd-apply.prompt.md` and `skills/sdd-apply/SKILL.md` exist in the source tree);
emitting the command-derived skill at the bare path would silently collide with, and
overwrite or be overwritten by, the unrelated context doc, with no error signal. The
transform MUST also rewrite `${input:x}` variables as the `opencode` profile does
(REQ-generator-026: a single named input and bare `${input}` become `$ARGUMENTS`,
several named inputs become positional `$1`/`$2`), and MUST translate any
`agent:` frontmatter routing key into an explicit prose instruction directing the reader
to spawn the named agent — the routing key itself MUST NOT appear in the emitted skill's
frontmatter. The emitted `name:` frontmatter field (and therefore the `$sdd-*` invocation
name) MUST be derived from the command's own base name, unaffected by the `commands/`
directory prefix.

#### Scenario: Command emitted as invocable skill

- GIVEN a command file `commands/sdd-spec.prompt.md` with `agent: sdd-spec` in
  frontmatter and one `${input:changeName}` reference in its body
- WHEN a profile with `commandFile.format: "skill"` processes it
- THEN the output MUST be `skills/commands/sdd-spec/SKILL.md` with frontmatter
  `name: sdd-spec` (invocable as `$sdd-spec`), the body MUST contain an explicit
  instruction to spawn the `sdd-spec` agent, and `${input:changeName}` MUST become `$ARGUMENTS`

#### Scenario: Command-derived skill does not collide with an existing context-doc skill of the same base name

- GIVEN a source tree containing both `commands/sdd-apply.prompt.md` and the existing
  context-doc skill `skills/sdd-apply/SKILL.md`
- WHEN a profile with `commandFile.format: "skill"` transforms the full tree
- THEN the output MUST contain both `skills/commands/sdd-apply/SKILL.md` (the
  command-derived skill) and `skills/sdd-apply/SKILL.md` (the untouched context doc) as
  two distinct files — neither MUST overwrite the other

#### Scenario: No prompts directory produced

- GIVEN a profile with `commandFile.format: "skill"`
- WHEN the generator writes the output tree
- THEN no file MUST be emitted under a `prompts/` path for any command source file

### Requirement: Tool Map May Declare Degraded Prose Substitution For Ask-Tool-Less Targets {#REQ-generator-003}

A profile's `toolMap` entry for an abstract tool name MAY declare a degradation marker
instead of a literal tool name. When a degradation marker is declared for an abstract
name, every prose occurrence of that abstract name (agent, command, or passthrough
files) MUST be replaced with the profile-declared fallback instruction text describing
the equivalent manual protocol, rather than with a bare tool name substitution. Profiles
that map the abstract name to a literal string or array (the four existing targets)
MUST continue to receive plain tool-name substitution, unaffected by this requirement.

#### Scenario: AskUserQuestion degrades to chat protocol text

- GIVEN a profile declares a degradation marker for the abstract `AskUserQuestion` name
- WHEN an agent file references `AskUserQuestion` in prose
- THEN the emitted output MUST contain the profile's declared chat-protocol instruction
  text in place of `AskUserQuestion`, and MUST NOT contain a bare tool-name substitution

#### Scenario: Existing targets unaffected

- GIVEN the `claude`, `vscode`, `github-copilot`, and `opencode` profiles, none of which
  declare a degradation marker
- WHEN their outputs are generated
- THEN `AskUserQuestion` (or `vscode/askQuestions`) substitution MUST remain identical to
  current behavior (a literal target tool name)

### Requirement: Codex Published Payload Path and Metadata Safety {#REQ-generator-004}

When the generator produces the `codex` target's published payload (the tree consumed
by `install-codex.js` / `codex-marketplace.js`), every file path referenced inside
generated manifest/config artifacts (`.codex-plugin/plugin.json`, TOML
agent files) MUST be emitted as a safe relative path rooted at `./` (e.g.
`./scripts/hooks/session-start.js`), MUST NOT contain `..` path-traversal segments, and
MUST NOT resolve to an absolute filesystem path. The Codex payload MUST NOT contain
`.mcp.json` or a manifest `mcpServers` field: Codex scopes plugin MCPs independently
from user MCPs, so bundling the canonical definitions would start duplicate processes.
The canonical source `.mcp.json` remains installer input and is registered through the
native `codex mcp` CLI with valid normalized names.

#### Scenario: Safe relative paths emitted for codex payload

- GIVEN the generator produces the `codex` target's published payload
- WHEN a hook or plugin manifest entry references a runtime script path
- THEN the emitted path MUST be `./`-relative, contain no `..` segment, and MUST NOT be
  an absolute filesystem path

#### Scenario: Bundled MCP configuration fails validation

- GIVEN a generated Codex payload contains `.mcp.json` or declares `mcpServers` in the
  plugin manifest
- WHEN the codex validator runs against the generated payload
- THEN it MUST emit at least one error and MUST exit with non-zero status

#### Scenario: Conformant payload passes validation

- GIVEN all payload paths are `./`-relative with no traversal and no bundled MCP
  configuration is present
- WHEN the codex validator runs
- THEN it MUST NOT report an error from this check

### Requirement: Intentional SDD Agent Model-Tier Migration {#REQ-generator-005}

`models.yaml` MUST be the single source of truth for which SDD agent maps to
which cost tier (`premium`, `default`, or `cheap`). A fourth tier, `session`,
is for work the main session hands over: it MUST declare no alias that names a
model and no Codex setting, so its agents inherit the session model on every
target until the user assigns that tier a model. The IDD worker (`idd-worker`)
maps to it, since it builds what the session would build, and so does the IDD
explorer (`idd-explorer`), which reads what the session would read before a
change opens. The validator MUST NOT
hardcode or restore a prior agent→tier partition. It MUST only enforce
structural invariants: the complete 17-agent SDD roster is present, each SDD
agent and reviewer uses a known tier, no unexpected `sdd-*` agents appear, no
unknown tier is declared, and duplicate YAML keys are rejected.

ospec MUST NOT ship model names that age (E4.12). A tier entry in `models.yaml`
MAY declare only Claude's aliases (`opus`, `sonnet`, `haiku`), which the host
resolves to its latest model, and Codex's `model_reasoning_effort` and
`model_verbosity`. Every other model comes from the user's assignment of a model
to each tier and host, which the installers save in the user's configuration
(REQ-install-019) and pass to the generator. The generator MUST apply the
agent's tier consistently for every model-capable target: the user's model for
that tier when assigned (with the tier's Codex effort), otherwise Claude's alias,
otherwise no `model` at all, so the agent inherits the session model without
error. Contract tests MUST derive the agent→tier partition from `models.yaml`
and verify generated model parity against it with and without a user
assignment, for the SDD agents and for the six quality reviewers.
(Previously: `models.yaml` pinned a model per tier and target, including Codex's
Sol/Terra/Luna pairs, and the validator enforced those pins.)

#### Scenario: Complete SDD agent roster is accepted from models.yaml

- GIVEN `models.yaml` assigns every required SDD agent to a known tier
- WHEN the model-tier contract is validated
- THEN every listed SDD agent MUST occur in exactly one known tier
- AND the validator MUST accept the mapping without comparing it to a hardcoded prior partition

#### Scenario: The session tier inherits until the user assigns it

- GIVEN `models.yaml` maps `idd-worker` and `idd-explorer` to `session` and the user assigned a model to `premium`, `default` and `cheap` only
- WHEN the targets are generated, with and without the SDD package
- THEN the generated `idd-worker` and `idd-explorer` MUST carry no `model` on any target
- AND with a model assigned to `session` it MUST carry that model, and on Codex no reasoning effort or verbosity

#### Scenario: Reviewer tier in models.yaml reaches every model-capable target

- GIVEN `models.yaml` maps the six quality reviewers to a known tier
- WHEN model-capable target outputs are generated
- THEN each generated reviewer MUST carry the model that tier resolves to, like any SDD agent
- AND the validator MUST accept any known tier for a reviewer

#### Scenario: Agent tier reassignment in models.yaml is honored

- GIVEN `sdd-propose` is reassigned from one known tier to another in `models.yaml`
- WHEN model-capable target outputs are generated
- THEN each output MUST resolve `sdd-propose` from the newly declared tier
- AND validation MUST NOT fail solely because the assignment differs from a previous policy

#### Scenario: A fresh build writes no model the user did not choose

- GIVEN no user assignment
- WHEN Claude, Codex, OpenCode, Cursor, VS Code and GitHub Copilot outputs are generated
- THEN Claude agents MUST carry only the alias of their tier
- AND every other agent MUST omit `model` (and, on Codex, its reasoning effort and verbosity)
- AND Cursor's validator MUST accept those agents

#### Scenario: The user's model of a tier reaches every agent of that tier

- GIVEN the user assigned a model to a tier for a target
- WHEN that target is generated with the assignment
- THEN every agent of that tier MUST carry that model as written
- AND on Codex it MUST carry the tier's `model_reasoning_effort` from `models.yaml`

#### Scenario: Structural policy defects fail the contract

- GIVEN a policy is missing a required SDD agent, uses an unknown tier, or adds an unexpected `sdd-*` agent
- WHEN the complete mapping contract runs
- THEN validation MUST fail with the matching structural error code
- AND generation parity MUST NOT be reported as passing

### Requirement: Rules May Emit Cursor MDC Files {#REQ-generator-006}

A target profile MAY declare `rules.strategy: "to-mdc"`. When declared, each
`rules/*.instructions.md` (or profile-equivalent rules source) that REQ-generator-020
places in its own file MUST be emitted under `profile.rules.dir/` as a `.mdc` file
with Cursor rule frontmatter containing `description` and `alwaysApply`, plus `globs`
when the rule is path-scoped. The repository's own `AGENTS.md` (release flow of this
repository) MUST NOT be distributed to Cursor or any other target. Other strategies
(`inline-into-orchestrator`, `to-instructions`, `to-instructions-config`) keep their
own emission rules.

#### Scenario: Global rule emitted as an always-applied mdc

- GIVEN a profile with `rules.strategy: "to-mdc"` and a source rule with `applyTo: '**'`
- WHEN the transform processes that rules file
- THEN the output MUST be a `.mdc` under `profile.rules.dir/` with `description` and
  `alwaysApply: true`, and without `applyTo`

#### Scenario: Path rule emitted as an auto-attached mdc

- GIVEN a source rule with `applyTo: 'openspec/**'`
- WHEN the transform processes that rules file
- THEN the `.mdc` MUST carry `globs: ["openspec/**"]` and `alwaysApply: false`

#### Scenario: Repository AGENTS.md is not distributed

- GIVEN the source repository has an `AGENTS.md` with its release flow
- WHEN any target is generated
- THEN no generated file carries that release flow, and no `agents-protocol.mdc` exists

(Previously: every `.mdc` was `alwaysApply: true` with `globs: ["*"]`, and Cursor
synthesized `agents-protocol.mdc` from the repository `AGENTS.md`; removed in E0.2.)

### Requirement: Hooks May Emit Cursor CamelCase Event Map {#REQ-generator-007}

A target profile MAY declare `hooks.format: "cursor"`. When declared, the transform
MUST reshape `hooks/hooks.json` into Cursor schema: top-level `version: 1`, camelCase
event keys via `profile.hooks.eventMap`, and command strings that invoke
`ospec-hooks-launch.js` with the mapped phase under the runtime placeholder
`__OSPEC_CURSOR_ROOT__`. Source events absent from the event map (including
`SubagentStop`) MUST be dropped. Nested/copilot/codex hook formats MUST remain
unaffected.

#### Scenario: Cursor hooks emit mapped camelCase events

- GIVEN the cursor profile with `hooks.format: "cursor"` and a verified eventMap
- WHEN `hooks/hooks.json` is transformed
- THEN output MUST use camelCase events from the map, retain `version: 1`, and embed
  `__OSPEC_CURSOR_ROOT__` in launcher commands
- AND `SubagentStop` MUST NOT appear when unmapped

#### Scenario: Unmapped source events are dropped

- GIVEN a source hooks file contains an event with no eventMap entry
- WHEN cursor hooks reshape runs
- THEN that event MUST be absent from the emitted `hooks.json`

### Requirement: Review Agents May Emit Readonly Frontmatter {#REQ-generator-008}

A target profile MAY declare an agent-readonly policy. When declared, each listed review agent MUST emit `readonly: true` in output frontmatter. For the `cursor` profile the six quality-review agents MUST be covered: `review-trust`, `review-runtime`, `review-evolution`, `review-efficiency`, `review-change`, and `review-correction`, and so MUST the read-only IDD explorer (`idd-explorer`), which the `antigravity` profile also keeps from the user's MCP tools as it keeps the reviewers.

(Previously: six `review-*` agents referenced the 4R specialist roster.)

#### Scenario: Cursor quality specialists are readonly

- GIVEN the cursor readonly policy lists the six quality-review agents
- WHEN those agents are transformed
- THEN each emitted agent file MUST include `readonly: true`

#### Scenario: Retired 4R agents are not required readonly targets

- GIVEN configure runs after roster migration
- WHEN readonly policy is validated
- THEN it MUST NOT require `review-risk`, `review-reliability`, `review-resilience`, or `review-readability` as live readonly targets

### Requirement: Cursor Target Profile And Tool Map {#REQ-generator-009}

The generator MUST register `cursor` among the seven supported targets in the CLI profile
registry. The cursor profile MUST declare a Cursor-native `toolMap`: `read→Read`,
`edit→Write`+`StrReplace` (primary `Write`), `search→Grep`+`Glob` (primary `Grep`),
`execute→Shell`, `agent→Task`, and degradation markers for `vscode/askQuestions` and
`AskUserQuestion` per REQ-generator-003 describing a structured numbered chat
question_gate, STOP-and-wait, and `state.yaml` approval persistence. Cursor output
MUST inject `model:` for every SDD agent that resolves a model (the user's model for
its tier, E4.12) and omit it otherwise: Cursor's `model` is optional and defaults to
`inherit`, so the cursor validator MUST accept an agent without `model` and reject an
empty one. The cursor validator MUST fail on leftover `vscode/` ask-tool
residue, bare `AskUserQuestion`, or unmapped abstract tool names in emitted **agent**
bodies and agent frontmatter. Command files MAY retain `${input:…}` and `agent:`
frontmatter in this change; `validate-cursor` MUST NOT fail solely because commands
still contain `${input:…}`. Command `${input:}` / `agent:` strip is out of scope.

#### Scenario: Cursor is accepted as CLI target

- GIVEN `node scripts/configure/cli.js --target cursor`
- WHEN arguments are parsed
- THEN the CLI MUST accept `cursor` and default `--out` to `dist/cursor`

#### Scenario: Cursor toolMap substitutes native names

- GIVEN an agent prose reference to an abstract edit/search/execute/agent tool
- WHEN the cursor profile transforms the file
- THEN prose MUST use Cursor-native primary names (`Write`, `Grep`, `Shell`, `Task`)

#### Scenario: Ask tools degrade on cursor

- GIVEN agent prose references `vscode/askQuestions` or `AskUserQuestion`
- WHEN the cursor profile transforms the file
- THEN output MUST contain the degrade chat-gate instruction and MUST NOT retain those
  literal tool names

#### Scenario: Cursor model column injected

- GIVEN `models.yaml` defines a `cursor:` value for an SDD agent tier
- WHEN cursor generation runs
- THEN each resolved SDD agent frontmatter MUST include `model:` from that column

#### Scenario: Validator rejects vscode ask residue

- GIVEN a generated cursor **agent** still contains `vscode/askQuestions`, bare
  `AskUserQuestion`, or an unmapped abstract tool name in its body or frontmatter
- WHEN `validate-cursor.js` runs
- THEN it MUST emit an error and exit non-zero
- AND leftover `${input:…}` or `agent:` keys in **command** files alone MUST NOT
  cause validation failure

### Requirement: models.yaml List Parsing And Pre-Transform Policy Gate {#REQ-generator-010}

`parseModels` MUST accept YAML list items (`- value`) under the current mapping parent, converting an empty nested object into an array when the first list item appears. Duplicate mapping keys MUST throw with a line-numbered error. Before invoking `transform`, `runConfigure` MUST call `validateSddModelPolicy(models)` and, when `valid` is false, MUST return `exitCode: 1` with empty `files` and a stderr message containing the structured policy errors — it MUST NOT write an output tree for an invalid policy.

#### Scenario: YAML list items are parsed under a parent key

- GIVEN `models.yaml` contains a mapping key whose children are `- item` list entries
- WHEN `parseModels` runs
- THEN that key's value MUST be an array of the parsed list scalars
- AND subsequent non-list siblings MUST continue to parse under the correct parent

#### Scenario: Duplicate key fails closed

- GIVEN `models.yaml` repeats the same mapping key at one indent level
- WHEN `parseModels` runs
- THEN it MUST throw an error naming the duplicate key and 1-based line number

#### Scenario: Invalid SDD model policy aborts configure

- GIVEN `validateSddModelPolicy` returns `{ valid: false, errors: [...] }`
- WHEN `runConfigure` proceeds past model load
- THEN it MUST return `exitCode: 1` without writing transformed files
- AND `validation.stderr` MUST include the serialized policy errors

### Requirement: Codex Review And Apply/Verify Sandbox Validator Rules {#REQ-generator-011}

For the Codex target, `validate-codex.js` MUST require every generated agent TOML whose basename starts with `review-` to declare `approval_policy = "never"`. This MUST apply to the quality-domain roster and `review-change` / `review-correction`. For `sdd-apply.toml` and `sdd-verify.toml` it MUST require a `[sandbox_workspace_write]` table and `network_access = false`.

(Previously: example referenced `review-risk.toml`.)

#### Scenario: Quality review agent TOML missing approval_policy fails

- GIVEN a Codex agent file `review-trust.toml` lacks `approval_policy = "never"`
- WHEN the Codex validator runs
- THEN it MUST emit an error naming that file and the missing policy

#### Scenario: Apply/verify sandbox network must be disabled

- GIVEN `sdd-apply.toml` or `sdd-verify.toml` omits `[sandbox_workspace_write]` or leaves network access enabled
- WHEN the Codex validator runs
- THEN it MUST emit an error for the missing table and/or disabled-network requirement

### Requirement: Copilot Validator Skips Binary Content And Accepts Injectable FS {#REQ-generator-012}

`validate-github-copilot.js` MUST accept an optional filesystem injection for tests. When scanning for forbidden text, it MUST skip buffers that match known binary magic prefixes, contain a NUL byte, or fail fatal UTF-8 decode, rather than treating them as text. Each validation check MUST be wrapped so an unexpected throw becomes a labeled error instead of aborting the whole validate call.

#### Scenario: Binary file is not scanned as forbidden text

- GIVEN the output tree contains a PE/ELF/Mach-O binary or a file with embedded NUL bytes
- WHEN forbidden-text validation runs
- THEN that file MUST be skipped without a decode error
- AND text files MUST still be scanned for forbidden residues

### Requirement: Cursor Installed-Tree Validator {#REQ-generator-013}

In addition to generated-tree validation, `validate-cursor.js` MUST export `validateInstalled` that re-checks required paths, agents, and rules; rejects unresolved `__OSPEC_CURSOR_ROOT__` placeholders in installed `hooks.json`; requires each hook command to point inside the installed Cursor root's `scripts/hooks/`; forbids `SubagentStop` events; and requires the platform `ospec-hooks` binary to exist (and be executable on non-Windows). Generated-tree `validate` MUST still require version `1`, allowlisted Cursor hook events, and `__OSPEC_CURSOR_ROOT__` in generated commands.

#### Scenario: Installed hooks retain unresolved placeholder

- GIVEN an installed Cursor `hooks.json` still contains `__OSPEC_CURSOR_ROOT__`
- WHEN `validateInstalled` runs
- THEN it MUST emit an error for the unresolved placeholder

#### Scenario: Required binary missing under installed root

- GIVEN the installed Cursor tree lacks `scripts/hooks/ospec-hooks` (with host extension)
- WHEN `validateInstalled` runs
- THEN it MUST emit a required-binary-missing error

## Invariants

- The transform function (`transform`) MUST be pure: it MUST NOT read from the filesystem, network, or process environment; the input `files` array MUST NOT be mutated.
- Output files MUST be sorted lexicographically by path so generation is deterministic across operating systems and CI runners.
- The runtime script bundler MUST resolve `require()` paths statically (regex match only) without executing the scripts.
- The custom `models.yaml` parser MUST have zero external runtime dependencies (no `yaml` / `js-yaml` package).
- Validator commands MUST always be spawned with `shell: false` to prevent path injection.
- Stale pruning MUST be scoped to managed roots only; unrelated destination files MUST NOT be removed.

### Requirement: Quality Review Runtime Script Parity {#REQ-generator-014}

Cross-target generation MUST preserve semantic and byte parity for `scripts/lib/review-dimensions.js`, `scripts/lib/review-gate-state.js`, and `scripts/lib/review-lineage.js` relative to source behavior after the quality-domain migration. Generated copies embedded in target trees MUST reflect deterministic-first routing, `sufficient|ambiguous` classification, union domain selection, removal of `normal-signal-overflow`, quality-domain specialist maps, and mixed-taxonomy fail-closed guards.

#### Scenario: Generated review-dimensions matches source contract

- GIVEN configure emits a target tree containing `review-dimensions.js`
- WHEN parity tests compare source and generated copies
- THEN normalized evidence for identical input MUST yield identical domain selection and classification status

#### Scenario: Generated review-lineage rejects mixed taxonomy

- GIVEN generated `review-lineage.js` receives classifier domains with 4R lineage owners
- WHEN validation runs
- THEN it MUST fail closed
- AND MUST NOT dispatch or complete archive under mixed identities


## Generator Runtime Inventory (merged)

The generator runtime inventory MUST continue to include `review-dimensions.js`, `review-gate-state.js`, and `review-lineage.js` for every supported target. `models.yaml` mappings MUST list the four quality specialists and retain `review-change` tier as configuration data, not spec-prescribed premium/default policy.

#### Scenario: Configure collects quality review runtime modules

- GIVEN configure runs for any supported target
- WHEN runtime modules are collected
- THEN `review-dimensions.js`, `review-gate-state.js`, and `review-lineage.js` MUST appear in the emitted runtime set

#### Scenario: models.yaml maps quality specialists

- GIVEN `models.yaml` defines model tiers for review agents
- WHEN configure validates policy
- THEN entries for `review-trust`, `review-runtime`, `review-evolution`, and `review-efficiency` MUST be present
- AND validation MUST fail if any required quality specialist mapping is missing

### Requirement: Canonical Presets, Catalogs, and Model Capabilities {#REQ-generator-015}

`models.yaml` MUST remain the authoritative static source for target model defaults,
preset assignments, catalog entries, and model capabilities. Presets MUST identify
only known phases/agents and catalog choices; catalog entries MUST use target-scoped
opaque IDs or values and MAY declare supported `effort`, `model_reasoning_effort`,
`variant`, and runtime capabilities. The parser and policy validator MUST reject
duplicate keys, malformed capability values, unknown target references, and preset
references that cannot resolve. Static tier aliases for host-resolved targets
(such as Claude and Antigravity) MUST be emitted only when the target profile
declares `model.format`.

#### Scenario: Valid preset and capability data is accepted

- GIVEN `models.yaml` contains presets and target catalog entries that resolve to known phases and targets
- WHEN model policy validation runs
- THEN validation MUST succeed
- AND the adapter/generator MUST be able to retrieve the declared capabilities without mutating the source

#### Scenario: Broken preset reference fails closed

- GIVEN a preset references an unknown phase, target, or catalog choice
- WHEN the configure policy is validated
- THEN validation MUST return a structured error
- AND no generated output tree MUST be written

#### Scenario: Profile without model.format omits model metadata

- GIVEN `models.yaml` contains tier entries for a target whose profile omits `model.format`
- WHEN the generator runs
- THEN generated files for that target MUST omit model-selection metadata

### Requirement: Target-Compatible Reasoning Metadata and Stale-Value Safety {#REQ-generator-016}

The generator MUST validate every selected model metadata object against the target
profile and the model's declared capabilities before transformation. It MUST emit only
supported fields: Claude `effort`, Codex `model_reasoning_effort`, OpenCode `variant`,
or other fields explicitly declared by a target profile. Unsupported or invalid values
MUST fail closed before writes. Default or absent reasoning values MUST clear stale
configuration according to the target contract; in particular an OpenCode assignment
without a variant MUST emit an explicit empty variant when deep merging could retain a
previous value. Targets without a supported reasoning field MUST omit it rather than
leaking it into generated frontmatter/configuration.

#### Scenario: Claude emits a supported effort

- GIVEN a Claude model declares `effort: high` as supported
- WHEN the Claude target is generated
- THEN the agent frontmatter MUST contain `effort: high`

#### Scenario: Codex emits its native reasoning field

- GIVEN a Codex choice contains a supported `model_reasoning_effort`
- WHEN the Codex target is generated
- THEN the generated agent configuration MUST contain `model_reasoning_effort`
- AND it MUST NOT invent an OpenCode `variant` field

#### Scenario: OpenCode clears a stale variant

- GIVEN the selected OpenCode model declares no variant while a prior configuration contains `variant: high`
- WHEN the OpenCode target is generated
- THEN the generated assignment MUST clear the prior value with the target's explicit default representation

#### Scenario: Unsupported reasoning value aborts generation

- GIVEN a selected model requests an effort, reasoning effort, or variant not declared compatible
- WHEN configure validates the model policy
- THEN it MUST return non-zero with a structured validation error
- AND MUST NOT write transformed files

#### Scenario: Unsupported fields do not leak to targets

- GIVEN a model object contains metadata for another target's control
- WHEN a target that does not declare that control is generated
- THEN the unrelated field MUST be absent from the emitted output

### Requirement: Lite Contract Cross-Target Parity {#REQ-generator-017}

Generation and validation MUST preserve the lite artifact contract across `claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, and `antigravity`. Every generated target MUST retain equivalent route-aware producer, consumer, recovery, and archive instructions: a valid lite flow accepts absent spec/design artifacts, preserves `apply-progress` continuity and verification evidence, and does not add routes or merge phases. Target validation MUST fail when a target requires nonexistent lite spec/design artifacts or diverges from the source lite phase order and dependency behavior.

#### Scenario: All targets accept a complete lite inventory

- GIVEN each target is generated from the same source contract
- WHEN its lite lifecycle fixture omits spec and design artifacts legitimately
- THEN every target accepts the five-phase lite inventory
- AND every target preserves the source phase order and evidence obligations

#### Scenario: Target with an unconditional spec read fails parity

- GIVEN a generated target requires a spec or design artifact for a lite consumer
- WHEN target contract validation runs
- THEN validation MUST fail for that target
- AND generation parity MUST NOT be reported as passing

#### Scenario: Normal target contract remains complete

- GIVEN a generated target handles a standard route
- WHEN it resolves planning dependencies
- THEN it requires proposal, specs, and design as before
- AND lite compatibility MUST NOT weaken the standard contract
# Delta for generator

## ADDED Requirements

### Requirement: Engram Addendum Ships to Every Target {#REQ-generator-018}

The generator MUST include the host-neutral Engram session-memory addendum rule in the output of every target profile; no profile MAY drop it. Generated output of every target MUST NOT contain an Engram MCP server entry or Engram memory hook. Tests MUST self-generate output in a temporary directory (not read the root `dist/`).

#### Scenario: Every target includes the addendum

- GIVEN a build is generated for each target
- WHEN each tree is searched for the addendum heading
- THEN exactly one file carries it, on the target's orchestrator instruction surface

#### Scenario: No Engram registration in generated config

- GIVEN builds for each target
- WHEN each MCP config and hooks file is searched for `engram`

### Requirement: Worker Agents Embed Their Skill References {#REQ-generator-019}

Every generated worker agent (SDD phase and review agents; any agent with a matching `skills/<agent>/SKILL.md` in the source) MUST be self-contained, because a consumer project has no `skills/` tree. The generator MUST embed, under a final `## Embedded references` section, the agent's own skill body (without frontmatter or orchestrator gate), every file in that skill's directory that the skill names (followed transitively within the directory), and every `skills/_shared/` file named by the agent, its skill, or those modules. References between embedded `_shared` files MUST NOT be followed. Each reference to an embedded file MUST be rewritten to the marker `«id»` of its section; a reference to another ospec skill file that is not embedded MUST be relabelled as living in the installed ospec skills, never left as a relative `skills/` path. Coordinators without a matching skill MUST be emitted unchanged. The rule applies identically to every target, including TOML agents.

Exception to the shared-leaf rule: the existing conditional `review-judgment.md` → `sdd-phase-common.md` return-envelope dependency MUST be embedded when `withSdd` is enabled. Discovery reviewers use the dispatch contract from `review-judgment.md`; the default build MUST NOT embed the SDD phase procedure in those reviewers. IDD's findings payload and the canonical SDD envelope remain unchanged. The full SDD common protocol MUST be embedded for those reviewers when the build requests SDD.

#### Scenario: Review context follows the requested build mode

- GIVEN default and `withSdd` builds for each of the seven targets
- WHEN the four discovery reviewers are inspected
- THEN both retain their finding schema, read-only boundary and bounded lineage rules
- AND only the SDD build embeds `sdd-phase-common`, including its result envelope and reply language protocol
- AND the default review context is smaller and has no reference to an absent SDD orchestrator
- AND the canonical shared file and the correction validator's payload are unchanged

#### Scenario: No generated worker agent depends on a relative skills path

- GIVEN a build is generated in memory for each of the 7 targets
- WHEN every worker agent is searched for a path into a skill ospec ships (`skills/<ospec-skill>/`, `../_shared/`, `./references/`)
- THEN no match is found
- AND every `«id»` marker has a matching `### «id»` section in the same agent

#### Scenario: Each worker agent carries its hard rules

- GIVEN a build for a target
- WHEN a worker agent is compared with its generated skill
- THEN the agent embeds its own skill section and every line of the skill's `Rules` or `Hard Rules` section that contains no path reference

#### Scenario: Context measurement does not double count embedded files

- GIVEN a worker agent with an `## Embedded references` section
- WHEN the context baseline measures it
- THEN the embedded bytes count as agent bytes and references named inside embedded sections are not followed

### Requirement: Rules Keep Their Source Scope {#REQ-generator-020}

Every target that emits rules one by one (`to-mdc`, `to-instructions`, `to-instructions-config`) MUST keep the scope the source rule declares in its `applyTo`, instead of turning it into an always-on instruction:

- **Global** (`applyTo: '**'`, or no `applyTo`): emitted with the host's always-on mechanism (`alwaysApply: true` in Cursor, `applyTo: "**"` in Copilot, `trigger: always_on` in Antigravity, the `opencode.json` instructions in OpenCode).
- **Orchestrator** (every pattern under `agents/`): the rule is ospec's protocol for its own agents. It MUST be embedded at the end of the generated `sdd-orchestrator` agent and MUST NOT be emitted as a standalone rule, matching Claude's `inline-into-orchestrator`.
- **Path** (any other glob): emitted with the host's path mechanism (`globs` with `alwaysApply: false` in Cursor, `applyTo` in Copilot, `trigger: glob` with `globs` in Antigravity). Brace groups MUST be expanded, because Copilot and Antigravity split patterns on commas. OpenCode has no path scope: a path rule with `activation: conditional` MUST NOT be emitted (as on Claude, apply and verify carry those modules), and any other path rule MUST be embedded in the orchestrator.

VS Code keeps its identity strategy. Claude and Codex fold every non-global rule into the orchestrator skill and emit their global rules apart (REQ-generator-022).

#### Scenario: No scoped rule becomes always-on

- GIVEN a build is generated in memory for each of the 7 targets
- WHEN every file the context baseline classifies as always-on, other than an orchestrator, is searched for the heading of a rule whose source scope is not global
- THEN no match is found

#### Scenario: Orchestrator-scoped rule lives only in the orchestrator

- GIVEN a source rule with `applyTo: 'agents/**/*.agent.md'`
- WHEN Cursor, Copilot, Antigravity or OpenCode is generated
- THEN exactly one generated file carries its heading, and it is the orchestrator agent

#### Scenario: Path rule keeps its globs natively

- GIVEN a source rule with `applyTo: '**/*.{spec.ts,test.ts}'`
- WHEN Copilot and Antigravity are generated
- THEN Copilot's rule has `applyTo: "**/*.spec.ts,**/*.test.ts"` and Antigravity's has `trigger: glob` with `globs: "**/*.spec.ts, **/*.test.ts"` and no `applyTo`

### Requirement: Optional Extras Package Ships Only On Request {#REQ-generator-021}

The generator MUST keep the skills of the optional extras package (`EXTRA_SKILLS` in `scripts/lib/skill-extras.js`: `issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day`, `stack-webmcp`) out of every target's output unless the build is asked for them (`withExtras` in `runConfigure`, `--with-extras` on the CLI). A whole skill directory is in or out; no file of an extra skill MAY ship in a default build. The context baseline (E0.0) measures the default build.

#### Scenario: Default build leaves the extras out

- GIVEN a build generated in memory for each of the 7 targets without `withExtras`
- WHEN its paths are listed
- THEN no path starts with `skills/<extra>/` for any skill of the package

#### Scenario: Extras on request

- GIVEN the same build with `withExtras: true`
- WHEN its paths are listed
- THEN every skill of the package is present

### Requirement: Router Is The Only Always-On Entry To SDD {#REQ-generator-022}

Every target MUST emit `rules/ospec-router.instructions.md` as a global rule: the router says that code changes go through IDD by default (REQ-generator-024) and that SDD runs only when the user invokes a `/sdd-*` command or asks for spec-driven work explicitly, and, when SDD is not installed (REQ-generator-025), to ask for a reinstall with `--with-sdd`, that a new project with no code yet, or a request to define a system's architecture, starts with the host's `foundation` skill, named through the `{{foundation-entry}}` placeholder (`profile.foundation.entry`, by default ``skill `foundation` ``), and names the host's own orchestrator through the `{{orchestrator-entry}}` placeholder, which the generator replaces with `profile.orchestrator.entry` (a skill on Claude and Codex) or, by default, the orchestrator agent under the name the host gives it. No placeholder MAY survive in the output.

Claude and Codex give their global rules a file of their own (`rules.globalFile`): `global-instructions/CLAUDE.md` on Claude, because a plugin never loads a root `CLAUDE.md` and its validator rejects one (`setup:claude` and `ospec router install` copy it to the rules file of REQ-install-045), and `AGENTS.md` on Codex. Every other always-active rule joins the orchestrator, and Codex emits the orchestrator as the `skills/sdd-orchestrator/SKILL.md` skill, never as `AGENTS.md`. A Codex command routed to the orchestrator MUST tell the model to load that skill, since there is no orchestrator agent to spawn.

No file the context baseline classifies as always-on MAY carry the orchestrator, and each target's always-on total MUST stay within 4 KB.

#### Scenario: Always-on stays within 4 KB with the router

- GIVEN a build generated in memory for each of the 7 targets
- WHEN the context baseline measures it
- THEN its always-on bytes are at most 4096, the router and the attribution rule are always-on exactly once, and no always-on file carries the `# SDD Orchestrator` heading

#### Scenario: Codex loads the orchestrator on demand

- GIVEN the Codex build
- WHEN `AGENTS.md` and `skills/sdd-orchestrator/SKILL.md` are read
- THEN `AGENTS.md` carries the router and the attribution rule, and the skill carries the orchestrator with the orchestrator-scoped and always-active path rules

### Requirement: Orchestrator Names The Installed Shared Handlers {#REQ-generator-023}

The orchestrator reads its `_shared` handlers on demand, and a consumer project has no `skills/_shared/`. In every target's orchestrator (agent or skill, including the rules folded into it), each `skills/_shared/<name>.md` or bare `_shared/<name>.md` reference and each `skills/_shared/` directory reference MUST be rewritten to `<sharedDir>/`, where `<sharedDir>` is `profile.orchestrator.sharedDir` when the host substitutes a path itself (`${CLAUDE_SKILL_DIR}/../_shared` on Claude, whose plugin ships `_shared` beside the skill) and otherwise the `__OSPEC_SHARED_DIR__` marker, which the installer renders (REQ-install-034). No other generated file MAY carry the marker, and every `_shared` file the orchestrator names MUST ship in the target's `skills/_shared/`.

#### Scenario: No orchestrator reference stays relative to the project

- GIVEN a build generated for each of the 7 targets
- WHEN its orchestrator is read
- THEN it holds no `skills/_shared/` or bare `_shared/<name>.md` reference, names its handlers through `${CLAUDE_SKILL_DIR}/../_shared/` on Claude and `__OSPEC_SHARED_DIR__/` elsewhere, and each named file exists under the build's `skills/_shared/`

#### Scenario: Only the orchestrator carries the marker

- GIVEN the same builds
- WHEN every generated file is searched for `__OSPEC_SHARED_DIR__`
- THEN only the orchestrator matches, and nothing matches on Claude

### Requirement: IDD Protocol Ships As An On-Demand Skill {#REQ-generator-024}

Every target MUST ship the IDD protocol as the `skills/idd/SKILL.md` skill, at most 12 KB, loaded on demand like any other skill. The protocol works the change through the `ospec` CLI (REQ-idd-011 to REQ-idd-017): it follows `ospec next`, records evidence only through `ospec run`, `ospec check` and `ospec review`, stops for the user only at the gates of REQ-idd-008, asks the open facts of REQ-idd-018 in one batch before building, and names `work-unit-commits`, `branch-pr` and `chained-pr` for delivery, which stays the user's decision. It names the CLI as one word through the `{{ospec-cli}}` placeholder (E1.45), never as `node "<path>"`, which an agent that keeps it in a variable cannot run in zsh: the shim beside the runtime. The generator replaces the placeholder in `skills/**` with `profile.idd.ospecCli` when the host substitutes a path itself (`${CLAUDE_SKILL_DIR}/../../bin/ospec` on Claude, whose plugin ships the runtime `scripts/` and `bin/` at its root) and otherwise with `__OSPEC_RUNTIME_DIR__/bin/ospec`, which the installer renders (REQ-install-035). The `foundation` skill, which runs `ospec foundation`, names it the same way. Every target MUST ship `scripts/ospec.js` and the shims from the source's `bin/`: `bin/ospec`, a POSIX `sh` script with LF endings written with its execute bit, and `bin/ospec.cmd`, with CRLF endings for cmd, both running the `scripts/ospec.js` beside them with the same arguments from any working directory, a path with spaces included. No generated file other than those two skills, and the agents that embed them, MAY carry `__OSPEC_RUNTIME_DIR__`.

The router (REQ-generator-022) MUST say that, when the IDD entry is not available, ospec-workflow was uninstalled and the router is to be ignored, since a router file the user installed outlives the plugin. It MUST send code changes that are not SDD requests to the protocol by default, the IDD default of REQ-idd-001, naming it through the `{{idd-entry}}` placeholder, which the generator replaces in `rules/**` with `profile.idd.entry` (the skill `ospec-workflow:idd` on Claude) or, by default, the skill `idd`. Questions and read-only work stay direct, and a change is made directly only when the user explicitly asks for it without IDD; the router never offers that. With `mode: sdd` in `idd/config.yaml`, IDD is off: code changes are made directly and SDD runs only on request, as before E1.6. SDD stays reachable through `/sdd-*` or an explicit request, and SDD changes in flight finish in SDD.

IDD runs only inside a project (E4.8): the router MUST define it as a git work tree whose top level is neither `$HOME` nor `/`, send a system fix or a loose script outside one to direct work without loading anything of ospec, send a request to build or change a project there to the IDD entry to set up its repository first, and ask once when it cannot tell which one it is. The protocol MUST name the refusal codes `not-a-git-repo` and `git-not-found` and point to `skills/idd/references/repository.md`, shipped on demand, which asks the user where the project lives (`git init -b main` here or in a new `<name>/`), never runs `git init` inside another repository's work tree without asking, makes a baseline commit of existing code only after reviewing the `.gitignore` and the user's approval, uses `main` only in a repository it creates and never renames an existing branch.

#### Scenario: IDD stays inside a project

- GIVEN the same builds
- WHEN the router, the protocol and `skills/idd/references/repository.md` are read
- THEN the router defines a project as a git work tree whose top level is neither `$HOME` nor `/`, sends work outside one to direct work, and sends a project request there to the IDD entry to set up its repository
- AND the repository reference names `git init -b main`, the question about a nested repository, the approved baseline commit and `git-not-found`

#### Scenario: The protocol names the installed CLI

- GIVEN a build generated for each of the 7 targets
- WHEN `skills/idd/SKILL.md` is read
- THEN it is at most 12 KB, holds no unresolved placeholder, defines `ospec` as `${CLAUDE_SKILL_DIR}/../../bin/ospec` on Claude and `__OSPEC_RUNTIME_DIR__/bin/ospec` elsewhere, as `skills/foundation/SKILL.md` does, and never as `node "<path>"`
- AND the build ships `scripts/ospec.js`, `bin/ospec.cmd` and `bin/ospec` with its execute bit

#### Scenario: The shim runs in every shell

- GIVEN a build installed under a path with spaces and its protocol rendered
- WHEN bash, zsh, fish, PowerShell and cmd run the word the protocol names, those the machine has (zsh and fish also from a variable), with `--help` and with an argument holding a space
- THEN each one exits with the CLI's code and the argument arrives whole
- AND a shell the machine lacks is skipped, and the skip names it

#### Scenario: The router enters IDD by default

- GIVEN the same builds
- WHEN the router is read
- THEN it sends code changes to the host's IDD entry by default without naming `mode: idd`, turns IDD off with `mode: sdd` in `idd/config.yaml`, allows direct work only when the user explicitly asks for a change without IDD, still names `/sdd-*` for SDD, and only `skills/idd/SKILL.md` and `skills/foundation/SKILL.md` carry `__OSPEC_RUNTIME_DIR__` (nothing on Claude)

### Requirement: SDD Package Ships Only On Request {#REQ-generator-025}

The generator MUST keep the SDD package out of every target's output unless the build is asked for it (`withSdd` in `runConfigure` and `transform`, `--with-sdd` on the CLI). The package is every source path that `isSddPackagePath` in `scripts/lib/skill-extras.js` matches: the `skills/sdd-*/` directories, the `agents/sdd-*.agent.md` agents (the orchestrator included, and with it the Codex `sdd-orchestrator` skill and the OpenCode `ospec-workflow` agent generated from it), the `commands/sdd-*.prompt.md` commands, the `rules/sdd-*.instructions.md` rules and `agents/foundation.agent.md`, the orchestrator's delegate for the foundation route. The `foundation` skill, the `review-*` agents and skills, `skills/_shared/` and the runtime `scripts/` MUST stay in the default build: foundation runs in every mode and records what IDD builds on, because IDD's trust review uses them, and a default build MUST name no skill path it does not ship. Every target's validator MUST accept a default build, which has no commands or prompts directory. The context baseline (E0.0) measures the default build.

#### Scenario: Default build leaves SDD out

- GIVEN a build generated for each of the 7 targets without `withSdd`
- WHEN its paths are listed
- THEN no `sdd-*` skill, agent, command or rule and no orchestrator is present, `skills/idd/SKILL.md` and the `review-trust` reviewer are, and the target's validator reports no error

#### Scenario: SDD on request

- GIVEN the same build with `withSdd: true`
- WHEN its paths are listed
- THEN the phases, the commands and the orchestrator are present

### Requirement: A Command's Only Input Receives The Whole Request {#REQ-generator-026}

Hosts assign named and positional command arguments one word each, so a free-text request split across two inputs loses everything after its first words (E1.8). When a command body names a single `${input:x}`, the targets that substitute arguments (Claude, OpenCode, Codex and Antigravity) MUST replace it with the whole argument string, `$ARGUMENTS`; Claude MUST then omit the `arguments` frontmatter and keep `x` as `argument-hint`. Bare `${input}` is always `$ARGUMENTS`. Several named inputs keep their positions: `$x` with `arguments` in Claude, `$1`/`$2` by first appearance in OpenCode, Codex and Antigravity. The other targets keep `${input:x}`.

`/sdd-new` and `/sdd-lite` MUST take one input, `${input:request}`, with the whole request, and MUST tell the orchestrator that the first word is the change name only when it is kebab-case with at least one hyphen (`add-login`); otherwise the whole request is the intent and the orchestrator derives a short kebab-case name from it.

#### Scenario: A request without a name arrives whole

- GIVEN a build generated with `withSdd: true` for each of the 7 targets
- WHEN `sdd-new` and `sdd-lite` are read
- THEN neither declares `arguments` nor takes a name and an intent separately, Claude, OpenCode, Codex and Antigravity pass `$ARGUMENTS` and the others `${input:request}`, and both say when the first word is the name and that a missing name is derived from the request

#### Scenario: Several named inputs keep their positions

- GIVEN a command whose body names `${input:left}` and `${input:right}`
- WHEN it is generated for Claude, OpenCode and Codex
- THEN Claude writes `$left`/`$right` with `arguments: left right`, and OpenCode and Codex write `$1`/`$2`

### Requirement: Antigravity Native Tool Grants, Subagent Isolation, and Internal Skill Flags {#REQ-generator-027}

The `antigravity` target profile MUST map canonical abstract tools to Antigravity 1.5+ native names (`read→read_file`, `edit→write_file`+`edit_file` with primary `write_file`, `execute→run_command`, `agent→invoke_subagent`, `vscode/askQuestions`/`AskUserQuestion→ask_question`) and MUST drop `search` from frontmatter `tools:` grants (never emitting nonexistent `grep_search`/`list_dir` or legacy `view_file`/`write_to_file`/`replace_file_content`/`multi_replace_file_content`).

For Antigravity agents, `user-invocable: false` MUST translate to `mainAgent: false` and `subagent: true` (stripping `user-invocable` while preserving `disable-model-invocation`). Agents whose canonical `tools:` grant omits `execute` MUST emit `commandExecutionPolicy: off`; agents with `execute` MUST omit `commandExecutionPolicy` so they inherit the user's session policy. The six quality-review subagents (`review-change`, `review-correction`, `review-trust`, `review-runtime`, `review-evolution`, `review-efficiency`) MUST additionally emit `inheritMcp: false` and `tools: ['read_file']`.

For Antigravity `skills/*/SKILL.md` files declaring `user-invocable: false` (`_shared`, `review-*`, and SDD phase skills), the transform MUST translate `user-invocable: false` to `disable-slash-command: true`, strip `user-invocable`, and preserve `disable-model-invocation`. These hooks MUST be opt-in per profile so the other six targets remain byte-identical.

#### Scenario: Antigravity isolates review subagents and scopes commandExecutionPolicy

- GIVEN canonical `review-*`, non-`execute` edit, `execute`, and `sdd-orchestrator` agents
- WHEN the `antigravity` target is generated
- THEN each `review-*` agent MUST emit `tools: ['read_file']`, `mainAgent: false`, `subagent: true`, `inheritMcp: false`, and `commandExecutionPolicy: off`
- AND non-`execute` subagents MUST emit `commandExecutionPolicy: off` without `inheritMcp`
- AND `execute`-capable agents MUST omit `commandExecutionPolicy`
- AND `sdd-orchestrator` MUST omit `mainAgent`, `subagent`, `inheritMcp`, and `commandExecutionPolicy`

#### Scenario: Antigravity hides internal skills from slash commands without affecting other targets

- GIVEN `skills/_shared/SKILL.md` and `skills/review-trust/SKILL.md` declaring `disable-model-invocation: true` and `user-invocable: false`
- WHEN all seven targets are generated
- THEN `antigravity` MUST emit `disable-slash-command: true`, keep `disable-model-invocation: true`, and strip `user-invocable`
- AND the other six targets MUST remain byte-identical without `mainAgent`, `subagent`, `inheritMcp`, `commandExecutionPolicy`, or `disable-slash-command`

### Requirement: Antigravity Meta-Command Skills, Absolute Rule Globs, and Dead MCP Removal {#REQ-generator-028}

For the `antigravity` target, `commands/*.prompt.md` MUST NOT be emitted. When `withSdd` is enabled, each canonical command whose base name does not collide with an existing `skills/<name>/SKILL.md` (`sdd-continue`, `sdd-ff`, `sdd-lite`, `sdd-new`) MUST be emitted as a flat slash-invocable skill at `skills/<name>/SKILL.md` with `disable-model-invocation: true`, `$ARGUMENTS` substitution, and stripped `agent`/`target`/`tools`/`argument-hint` frontmatter; colliding commands MUST be skipped so all existing phase `skills/sdd-<phase>/SKILL.md` files stay intact (`REQ-generator-019`).

Antigravity rule output (`rules/*.instructions.md` with `trigger: glob`) MUST prefix relative globs (not starting with `**/`, `/`, or a Windows drive letter, stripping any leading `./`) with `**/` so they match Antigravity's absolute file paths, leaving canonical rule sources and the other six targets unchanged. Antigravity MUST drop `.mcp.json` and declare `.mcp.json` and `commands` in `managedRoots` so regenerating prunes stale artifacts.

#### Scenario: Antigravity ships flat meta-command skills, prefixes relative globs, and drops .mcp.json

- GIVEN a canonical build with `withSdd: true`
- WHEN the `antigravity` target is generated
- THEN no `commands/*.prompt.md` or `.mcp.json` file MUST be present
- AND `skills/{sdd-continue,sdd-ff,sdd-lite,sdd-new}/SKILL.md` MUST be present with `disable-model-invocation: true` and `$ARGUMENTS`
- AND colliding `skills/sdd-apply/SKILL.md` MUST remain the phase skill with `disable-slash-command: true`
- AND `rules/sdd-openspec.instructions.md` MUST emit `globs: "**/openspec/**"`
- AND the other six targets MUST remain byte-identical

### Requirement: Antigravity Native Model Tier Aliases {#REQ-generator-029}

For the `antigravity` target, `scripts/lib/target-profiles/antigravity.js` MUST declare `model: { format: "alias" }`, and `models.yaml` MUST map `premium` to `inherit`, `default` to `inherit`, and `cheap` to `flash` so premium and default agents omit `model:` in inferred mode and never override `invoke_subagent.Model` at launch. What each host accepts MUST be data in its entry of `scripts/lib/model-vocabulary.js` (E1.156, E1.172): Antigravity's known aliases (`pro`, `inherit`, `flash`, `flash_lite`), alias shape (lowercase letters joined by `_`), `inherit` as the session alias, `staticOverridesLaunch: true` on `antigravity` and `codex` (where static agent fields override launch parameters and fix a ceiling as well as a floor), and `agentEffortField: "reasoning-effort"` on `github-copilot` (with `nativeModelFields: ["reasoning-effort"]` in `scripts/lib/target-profiles/github-copilot.js` and stale-key stripping in `scripts/lib/target-transform.js`); no validator MAY hold a closed list of model names. `scripts/lib/model-resolver.js` MUST normalize a user's value to lowercase on Antigravity, MUST emit it when it has the shape of an alias, known or not, and MUST return `OMIT` (omitting `model:` from frontmatter) when the effective value is `inherit` or lacks that shape, such as a concrete model ID, which Antigravity's loader skips: the agent uses the session model and generation never fails for it. `scripts/configure/validate-antigravity.js` MUST reject a generated `model:` that is not an alias as the resolver writes it.

#### Scenario: Antigravity omits static model on premium/default in inferred mode, keeps cheap=flash, and honors overrides

- GIVEN canonical `models.yaml` (`premium: inherit`, `default: inherit`, `cheap: flash`)
- WHEN `antigravity` is generated without user overrides
- THEN `premium` and `default` agents (including `review-*` and `sdd-propose`/`design`/`verify`/`foundation`) MUST omit `model:`, and `cheap` agents MUST emit `model: flash`
- AND overrides `premium=PRO`, `cheap=FLASH_LITE` MUST emit `model: pro` on `premium` and `model: flash_lite` on `cheap`
- AND an alias ospec does not know, such as `cheap=FLASH_ULTRA`, MUST emit `model: flash_ultra` without a code change
- AND a concrete model ID, such as `premium=gemini-4-neon-high`, MUST omit `model:` on `premium` and the generated tree MUST pass validation

### Requirement: Antigravity Native Plugin Bundle {#REQ-generator-030}

For the `antigravity` target, the generator MUST emit `.antigravity-plugin/plugin.json` (allowlisted `name`, `version`, `description`, `author`, plus `keywords`, `suggestedPrompts`, and `logo: "assets/logo.svg"`, without `.claude-plugin/` residue or unsupported component path keys), `assets/logo.svg`, and root `hooks.json` with plugin-relative commands (`./scripts/hooks/ospec-antigravity-hook.js`, never `${PLUGIN_ROOT}`) so `dist/antigravity` passes `agy plugin validate --strict --json` with zero findings. Because Antigravity exposes plugin skills without a mandatory prefix unless a collision occurs, `rules/ospec-router.instructions.md` MUST keep bare `skill \`idd\`` / `skill \`foundation\`` entries (0 B context baseline change). `validate-antigravity` MUST validate `.antigravity-plugin/plugin.json`, its logo asset, and relative hook paths.

#### Scenario: Built antigravity bundle validates cleanly in strict mode

- GIVEN a canonical build for `antigravity` (default or `--with-sdd`)
- WHEN `validate-antigravity` and `agy plugin validate --strict --json` run on the output
- THEN `.antigravity-plugin/plugin.json`, `assets/logo.svg`, and relative `./scripts/hooks/ospec-antigravity-hook.js` commands MUST be present
- AND validation MUST pass with zero findings while the other six targets remain byte-identical
