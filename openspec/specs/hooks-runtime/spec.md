# Delta for hooks — harness-go-migration Phase 1

## Scope Note

This delta migrates the 5 runtime hooks from per-script Node.js execution to a Go
binary dispatched by subcommand. Sections 2–6 of the main hooks spec
(`openspec/specs/hooks/spec.md` — SessionStart, PreToolUse, PreCompact,
SubagentStop, Stop per-hook behavioral contracts) are **fully preserved and not
modified**. Only the registration model and non-functional requirements change.
New cross-cutting requirements are added below.

---

## MODIFIED Requirements

### Requirement: Hook Registration

`hooks/hooks.json` is the single source of truth for hook binding for the claude
and vscode targets. It MUST list all six lifecycle events under the top-level
`hooks` key. The vscode target omits `PostToolUse`: VS Code cannot replace a tool
result, so the redaction hook would only add its note over the original output.
The claude target appends `--output-redaction` to the `pre-tool-use` command
(REQ-agent-shield-security-001's read exemption applies only there),
`--claude-router` to the `session-start` command (REQ-hooks-032: the launcher
keeps the Claude Code router) and `--summary-instructions` to the `pre-compact`
command (REQ-hooks-037: the hook prints instructions for the compaction
summary).

All entries MUST be of type `"command"`. The command template MUST invoke the Go
binary with the hook event name as its first positional argument instead of a
Node.js script.

Command template for the claude target:
`"${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks <subcommand>"`

#### Event-to-Subcommand Mapping

| Event | Subcommand | Timeout |
|---|---|---|
| `SessionStart` | `session-start` | 5 s |
| `PreToolUse` | `pre-tool-use` | 5 s |
| `PostToolUse` | `post-tool-use` (REQ-agent-shield-security-002) | 5 s |
| `PreCompact` | `pre-compact` | 5 s |
| `SubagentStop` | `subagent-stop` | 5 s |
| `Stop` | `stop` | 5 s |

#### Stdin / Stdout Contract (unchanged from main spec §1.3)

Every hook invocation MUST:
- Read its input payload as UTF-8 JSON from stdin; empty stdin resolves to `{}`.
- Write exactly one UTF-8 JSON line to stdout before exiting.
- Never crash silently; errors MUST produce a valid JSON stdout line.

(Previously: each hook was a standalone `node "…/<name>.js"` command; runtime was
Node.js 22+ CommonJS. The stdin/stdout contract is identical.)

#### Scenario: Hook registered with correct subcommand

- GIVEN `hooks/hooks.json` is updated with the Go binary command for all events
- WHEN the host reads the registration
- THEN each of the 6 events MUST map to its corresponding subcommand per the table above

#### Scenario: github-copilot both shell keys updated

- GIVEN the github-copilot `.github/hooks/hooks.json` requires `bash` and `powershell` keys
- WHEN the config is updated for the Go binary
- THEN both keys MUST contain the same repo-relative binary path and subcommand argument

---

### Requirement: Non-Functional Requirements

(Previously: "All hooks MUST be pure Node.js 22+ CommonJS with no external npm
dependencies." The other NFRs — timeouts, non-blocking, tolerating missing openspec
tree — are unchanged.)

- The Go binary MUST compile to a standalone native executable with no Node.js
  runtime dependency.
- The minimum Go toolchain version is **Go 1.26**, the `go` directive of `go.mod`. All CI pipelines read it from `go.mod` (`go-version-file`), and contributor environments MUST use Go 1.26 or later.
- The binary MUST be cross-compiled for the full platform matrix: **Windows amd64, macOS arm64, macOS amd64, Linux amd64**. Binaries MUST NOT be committed to the repo; the CI build step cross-compiles the matrix on every pull request and on `main`, and the publish workflow compiles the binaries it bundles into the `release` branch.
- The binary MUST complete within 5 seconds. All five hooks (SessionStart,
  PreToolUse, PreCompact, SubagentStop, and Stop) share the same 5-second budget.
- The binary MUST be non-blocking: it MUST write its response and exit within the
  timeout.
- The binary MUST tolerate a completely missing or malformed `openspec/` tree without
  crashing.
- The binary SHOULD depend only on the Go standard library, or fewer than 10
  transitive dependencies.
- DENY/ASK rules MUST be embedded in the binary at compile time using `go:embed`. Changing the rule policy requires recompilation; this provides parity with the currently hardcoded JS rules.
- All 5 hook behavioral contracts MUST be verified by Go table-driven tests ported
  from the 5 existing `*.test.js` files.

#### Scenario: Binary runs without Node.js

- GIVEN a machine where Node.js is not installed
- WHEN the Go binary is invoked with any valid subcommand
- THEN it MUST execute and produce valid JSON output on stdout

---

## ADDED Requirements

### Requirement: Go Binary Subcommand Dispatch

The binary MUST dispatch to the correct hook handler by inspecting `os.Args[1]`
(the subcommand). No existing handler MUST require modification when a new
subcommand is added (OCP: each hook is a self-contained handler file).

Each handler MUST implement the full behavioral contract of the corresponding JS
hook as specified in sections 2–6 of the main hooks spec. This includes, but is
not limited to:
- PreToolUse: DENY/ASK/allow precedence, command extraction, shell-tool
  normalization, error → `ask` (§3).
- SessionStart: workspace resolution, ospec detection, fingerprint cache v2,
  baseline hint, error → `{"status":"error"}` + exit 1 (§2).
- PreCompact: active change selection, YAML extraction, session summary render,
  idempotent write, always `{"continue":true}` (§4).
- Stop: latest-session trace render, always overwrite, always `{"continue":true}` (§6).
- SubagentStop: degraded resolution detection, advisory-locked JSONL append,
  `systemMessage` on warning, always `{"continue":true}` (§5).

**Exit code rules (per-subcommand):**

| Subcommand | Exit code on success | Exit code on unhandled error | Reason |
|---|---|---|---|
| `session-start` | 0 | 1 | Mirrors JS `process.exitCode = 1` on error |
| `pre-tool-use` | 0 | 0 | Error → `ask` JSON; never non-zero |
| `pre-compact` | 0 | 0 | Error → `{"continue":true,"systemMessage":"…"}`; with `OSPEC_SUMMARY_INSTRUCTIONS=1`, the general summary instructions as plain text and the error on stderr (REQ-hooks-037) |
| `stop` | 0 | 0 | Error → `{"continue":true,"systemMessage":"…"}` |
| `subagent-stop` | 0 | 0 | Error → `{"continue":true,"systemMessage":"…"}` |
| unknown | — | non-zero | Usage error; no hook JSON written |

#### Scenario: Dispatcher routes to correct handler

- GIVEN `ospec-hooks subagent-stop` is invoked with a JSON payload on stdin
- WHEN the binary reads `os.Args[1]`
- THEN it MUST route exclusively to the SubagentStop handler

#### Scenario: Unknown subcommand rejected cleanly

- GIVEN `ospec-hooks unknown-event` is invoked
- WHEN the binary inspects the argument
- THEN it MUST exit non-zero
- AND MUST NOT write a valid hook JSON response to stdout

#### Scenario: session-start exits 1 on unhandled error

- GIVEN `ospec-hooks session-start` is invoked
- WHEN an unhandled error occurs during processing
- THEN it MUST write `{"status":"error","message":"<msg>"}` to stdout
- AND MUST exit with code 1

#### Scenario: pre-tool-use exits 0 on parse error

- GIVEN malformed JSON is piped to `ospec-hooks pre-tool-use`
- WHEN the handler fails to parse input
- THEN it MUST write a valid `hookSpecificOutput` JSON with `permissionDecision: "ask"` to stdout
- AND MUST exit with code 0

---

### Requirement: Cursor Hook Launcher Path Expansion {#REQ-hooks-runtime-001}

For the `cursor` target, generated `hooks.json` MUST reference
`ospec-hooks-launch.js` under the runtime placeholder `__OSPEC_CURSOR_ROOT__`
(generator REQ-generator-007). After `setup:cursor` / `install-cursor.js` completes,
every installed hook command MUST use an absolute path to that launcher (forward
slashes MAY be used on Windows). The JSON stdin/stdout contract of the Go binary
MUST remain identical to other targets. Cursor-specific hook env markers are out of
scope for this change.

#### Scenario: Installed Cursor hooks use absolute launcher paths

- GIVEN `dist/cursor/hooks.json` still contains `__OSPEC_CURSOR_ROOT__`
- WHEN `npm run setup:cursor` installs into `~/.cursor`
- THEN installed `hooks.json` commands MUST resolve the launcher via an absolute path
- AND MUST NOT retain the unresolved placeholder

#### Scenario: Cursor stdin/stdout contract unchanged

- GIVEN a Cursor host invokes a wired hook event
- WHEN the launcher runs the Go binary subcommand
- THEN the binary MUST read UTF-8 JSON stdin and write one UTF-8 JSON stdout line
  using the same contract as other targets

---

### Requirement: Per-Target Hook Invocation Wiring

All six targets MUST invoke the Go binary via their respective extension surface.
The JSON stdin/stdout contract MUST be identical across all targets.

| Target | Config file | Invocation surface | Hooks wired |
|---|---|---|---|
| claude | `hooks/hooks.json` | Shell command via `CLAUDE_PLUGIN_ROOT` | All 6 (`pre-tool-use --output-redaction`, `session-start --claude-router`, `pre-compact --summary-instructions`) |
| vscode | inherits canonical `hooks/hooks.json` via identity transform | Shell command | 5 (`PostToolUse` omitted) |
| github-copilot | `.github/hooks/hooks.json` (`bash` + `powershell` keys, repo-relative) | Shell command | 2 (sessionStart, preToolUse) |
| opencode | `.opencode/plugins/ospec.js` (generated) | spawnSync — see Requirement: opencode SpawnSync | 3 (session.created and, on 2.x, the first prompt of a root session → session-start, tool.execute.before → pre-tool-use, tool.execute.after → post-tool-use) |
| codex | `hooks/hooks.json` (wrapper matcher + POSIX/Windows adapter) | Shell command via `$PLUGIN_ROOT` / `%PLUGIN_ROOT%` | All 6 (`PostToolUse` answers `decision: "block"` with the redacted output as reason) |
| cursor | `hooks.json` (camelCase event map + `__OSPEC_CURSOR_ROOT__` placeholder expanded at install) | Shell command via absolute `ospec-hooks-launch.js` | Mapped Cursor events (beforeSubmitPrompt, beforeShellExecution, beforeReadFile, afterFileEdit, stop); `SubagentStop` dropped |

(Previously: table covered four targets and said "All four targets"; now includes codex and cursor as first-class wiring rows.)

#### Scenario: claude and vscode wiring covers their hooks

- GIVEN the canonical `hooks/hooks.json` is updated with the Go binary command
- WHEN the claude and vscode transforms are applied
- THEN claude MUST register all 6 events and vscode the 5 other than `PostToolUse`, pointing to the binary

#### Scenario: github-copilot wiring covers only its 2 hooks

- GIVEN `.github/hooks/hooks.json` currently declares only `sessionStart` and `preToolUse`
- WHEN the Go binary is substituted
- THEN the github-copilot config MUST NOT add additional hook events beyond those 2

#### Scenario: cursor wiring uses mapped camelCase events

- GIVEN the cursor profile emits `hooks.format: "cursor"`
- WHEN generation and install complete
- THEN installed Cursor hooks MUST register the mapped camelCase events from the table
- AND MUST NOT register an unmapped `SubagentStop` event

---

### Requirement: opencode SpawnSync Invocation Contract

The opencode plugin (`.opencode/plugins/ospec.js`) MUST bridge the Go binary via
`spawnSync` because opencode has no shell-command hook surface. This implements
approval decision `opencode-coupling-O1-002` (Option A: spawnSync).

The generated plugin MUST:

1. For `session.created` events: call `spawnSync` with the binary and subcommand
   `session-start`, pass `{"cwd": directory, "plugin_root": <bundle root>}` as UTF-8
   JSON to stdin, parse stdout as JSON. Any failure MUST be swallowed; session-start
   is best-effort. On OpenCode 2.x with `ctx.session.hook` and instructions
   entries, the plugin MUST also register the session `prompt` hook. At the first
   prompt of a root session (`ctx.session.get` reads it without `parentID`) that
   neither path started in this process, the hook MUST run `session-start` with the
   `session_id` and inject its context as the `ospec-open-changes` instructions
   entry. A session that cannot be read, a subagent's session or one already started
   gets nothing. A cold `opencode run --standalone` publishes `session.created`
   before the plugin subscribes (verified live on 2.5.1). A session resumed in a new
   process gets the list again; the keyed entry replaces the previous one.
2. For `tool.execute.before` events: call `spawnSync` with subcommand `pre-tool-use`,
   pass `{"tool_name": input.tool, "tool_input": output.args || {}}` as UTF-8 JSON
   to stdin, parse stdout JSON.
3. Apply the decision from `hookSpecificOutput.permissionDecision`:
   - Empty stdout (no decision, hooks spec §3.1) or `"allow"` → return (pass through).
   - `"deny"` → throw `Error(permissionDecisionReason)`.
   - `"ask"` → when the runtime exposes `ctx.permission.assert` (OpenCode >= 2.0.29),
     become opencode's native permission prompt and MUST NOT throw: register a
     `permission.evaluate` hook (when `ctx.permission.hook` is available) that
     escalates the plugin's own action (`ospec`) back to `ask` — the host's base
     policy resolves every action to allow, so the escalation is what makes the prompt
     appear — carrying the guard's reason as the prompt message, and call
     `ctx.permission.assert` with the guarded tool plus the concrete input detail
     (`command`, `filePath`, `file_path`, `path`, `target_file`) as resources, and
     `source: { type: "tool", messageID, id }` only when both `messageID` and `id` are
     non-empty strings. An approval lets the call proceed; a rejection fails it with
     the guard's reason. An "always" choice MUST NOT silence the guard: every call is
     asked again (v1 parity). On v1, or on a v2 runtime without the permission API,
     `"ask"` MUST throw `Error(permissionDecisionReason)` like deny (hard block,
     fail-closed, ADR 0008).
4. If spawnSync fails (binary absent, non-zero exit, unparseable stdout) during
   `tool.execute.before`: throw (fail-closed, ADR 0008 — MUST block the tool call).
5. On the v2 entrypoint, pass `OSPEC_OUTPUT_REDACTION=1` to `pre-tool-use` (the v1
   entrypoint passes it empty), and for each completed `execute.after` event call
   `spawnSync` with subcommand `post-tool-use`, passing
   `{"tool_name": event.tool, "tool_response": event.result}`, and replace
   `event.result` with `hookSpecificOutput.updatedToolOutput` when present
   (REQ-agent-shield-security-002; OpenCode 2.x returns the reassigned result to
   the model, verified on 2.0.32). Empty stdout keeps the result. A failed spawn,
   a non-zero exit or an invalid output MUST replace every string of the result
   with a withheld-output notice (fail-closed, ADR 0008). The v1
   `tool.execute.after` hook applies the same redaction to the fields of `output`.

The plugin module MUST default-export `{ id: "ospec", server: <v1 entrypoint>,
setup: <v2 entrypoint> }` so one artifact loads on OpenCode 1.x (>= 1.18.29, object
entrypoint) and OpenCode 2.x (setup function).

(Previously: `"ask"` collapsed to the same hard block as deny — "opencode has no
native ask UI" — a pre-tool-use spawn failure left the tool call unblocked
(fail-open), and the module exported the v1 `server` entrypoint only, which
OpenCode v2 refuses to load.)

**Binary and bundle-root path resolution**: The plugin MUST resolve the binary using the following priority order:
1. `{plugin_dir}/../release/dist/ospec-hooks` (`.exe` suffix on Windows) — the global OpenCode layout (`~/.config/opencode/plugins` beside `release/`).
2. `{plugin_dir}/../../release/dist/ospec-hooks` (`.exe` suffix on Windows) — the project-local `.opencode/plugins` layout produced by the CI build step.
3. `ospec-hooks` on `$PATH` — fallback for developer environments that have the binary installed globally.
The bundle root (`plugin_root`) passed to `session-start` MUST follow the same global-then-project priority (`{plugin_dir}/..` when it carries `skills/`, else `{plugin_dir}/../..`, falling back to `{plugin_dir}/..`). The binary is NOT committed to the repo; it is built and archived under `release/dist/` by CI.

#### Scenario: opencode asks natively for an ask-level command

- GIVEN the plugin is loaded on OpenCode >= 2.0.29 with `ctx.permission.assert` and the binary is reachable
- WHEN `tool.execute.before` fires for `npm install` (matches ASK rule)
- THEN the plugin MUST NOT throw
- AND MUST escalate action `ospec` back to `ask` through the `permission.evaluate` hook
- AND MUST call `ctx.permission.assert` with the guarded tool and the input detail, showing the guard's reason
- AND the tool call MUST proceed on approval and fail with the guard's reason on rejection

#### Scenario: opencode blocks an ask-level command without the permission API

- GIVEN the plugin is loaded on OpenCode v1 or a v2 runtime without `ctx.permission.assert`
- WHEN `tool.execute.before` fires for `npm install` (matches ASK rule)
- THEN it MUST throw an `Error` (ASK collapses to a hard block; fail-closed)

#### Scenario: opencode blocks a deny-level command

- GIVEN the plugin is loaded and the binary is reachable
- WHEN `tool.execute.before` fires for `rm -rf /` (matches DENY rule)
- THEN the plugin MUST spawnSync `ospec-hooks pre-tool-use` with the tool payload
- AND parse `permissionDecision: "deny"` from stdout
- AND throw an `Error` containing `permissionDecisionReason`, with no permission prompt

#### Scenario: opencode injects the open changes at the first prompt when session.created came too early

- GIVEN the plugin is loaded on OpenCode 2.x with `ctx.session.hook` and instructions entries
- AND `session.created` for the root session was published before the plugin subscribed
- WHEN the session `prompt` hook fires for that session
- THEN the plugin MUST run `session-start` with its `session_id` once
- AND put the context as the `ospec-open-changes` instructions entry
- AND MUST NOT inject again for a later prompt or a late `session.created` of the same session in that process

#### Scenario: session-start failure is non-fatal

- GIVEN the binary is absent or returns an error during `session.created`
- WHEN the plugin calls spawnSync
- THEN it MUST swallow the error
- AND the session MUST start normally

#### Scenario: pre-tool-use spawn failure blocks the call (fail-closed)

- GIVEN the binary cannot be found at `tool.execute.before` time
- WHEN spawnSync fails with ENOENT or equivalent
- THEN the plugin MUST throw
- AND MUST NOT let the tool call proceed

---

### Requirement: JS Fallback Until Parity Validated

The 5 current Node.js hook scripts (`scripts/hooks/pre-tool-use.js`,
`session-start.js`, `pre-compact.js`, `stop.js`, `subagent-stop.js`) MUST remain
present and functionally unmodified throughout Phase 1. The Go binary becomes the
active wiring only after behavior parity is validated via the ported test suite.

Rollback MUST be achievable by reverting per-target command strings to their
previous `node ".../<name>.js"` form (one config change per target). No data
migration, schema change, or `.ospec/` file modification is required.

#### Scenario: Rollback restores JS hooks without data migration

- GIVEN the Go binary is active in all target configs
- WHEN a rollback decision is made
- THEN restoring `node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/<name>.js"` (claude/vscode)
  and `node "scripts/hooks/<name>.js"` (github-copilot) in each config MUST fully
  restore previous behavior
- AND no changes to `.ospec/` data files are needed

#### Scenario: JS hooks unmodified while Go binary is active

- GIVEN the Go binary wiring is deployed across targets
- WHEN Phase 1 is active
- THEN all 5 files at `scripts/hooks/*.js` MUST remain present and unmodified
- AND MUST be invocable as a functional alternative wiring at any time

---

## Clarifications

### Session 2026-06-14

- Q: Binary distribution: build-step in CI (recommended) vs. check-in binaries per target/platform? → A: Build-step in CI. CI compiles and cross-compiles `ospec-hooks` per platform; artifacts live in `release/dist`; binaries are NOT committed to the repo. The opencode plugin resolves the binary path from the known dist path (`release/dist/ospec-hooks`) or from `$PATH`.
- Q: Binary shape: single `ospec-hooks <subcommand>` dispatcher (recommended) vs. 5 separate per-hook binaries? → A: Single binary `ospec-hooks` dispatched by subcommand (`os.Args[1]`). All targets and the opencode plugin reference this single binary name. Adding a hook requires only a new subcommand file; no dispatch edits are needed (OCP).
- Q: DENY/ASK rules: compile-time `go:embed` (recommended) vs. external `rules.json` editable at runtime? → A: Embedded at compile time with `go:embed`. Changing the rule policy requires recompilation; provides parity with the currently hardcoded JS rules.
- Q: Platform matrix: Windows + macOS (arm64+amd64) + Linux amd64 day one (recommended) vs. a subset? → A: Full matrix day one — Windows amd64, macOS arm64, macOS amd64, Linux amd64.
- Q: Minimum Go version: Go 1.23+ (recommended) vs. an older version for contributor compatibility? → A: Go 1.23+.

---

### Requirement: Untrusted CWD Traversal Validation (fu-c2)

The `resolveCwd` helper MUST validate the `cwd` payload field before using it as
the workspace root. `filepath.Clean` alone is insufficient because it preserves
leading `..` segments; the helper MUST perform an explicit traversal check after
cleaning.

A `cwd` value MUST be rejected — and the helper MUST fall back to `"."` — when
any of the following is true:

| Rejection condition | Rationale |
|---|---|
| Cleaned path contains a `..` element | Traversal escape via relative segments |
| Path is not absolute | Relative paths can escape via `..` after join |
| Cleaned form is a filesystem or volume root | Write-steering to the filesystem root (see 4R CRITICAL below) |
| Resolved path is not an existing directory | Workspace must be reachable |

**validatePath policy (normative):** a path is valid only if ALL of the following hold:
1. The path is absolute (`filepath.IsAbs` is true after `filepath.Clean`)
2. The cleaned form contains no `..` segment
3. The cleaned form is NOT a filesystem or volume root
   (detection: `filepath.Dir(cleaned) == cleaned` — true for `/`, `C:\`, `\\host\share`, etc.)

The `transcript_path` validation shares the same policy (conditions 1 and 2); the
existing-directory check (condition 4 above) applies to `cwd` only via `resolveCwd`.

On rejection the helper MUST return `"."`. The calling handler MUST remain
non-blocking: it MUST write `{"continue":true}` to stdout and MUST exit 0.

The precompact, stop, and subagent-stop handlers MUST all resolve `cwd` through
this shared `resolveCwd` helper. Per-handler duplication of the traversal policy
is NOT permitted.

#### Scenario: Valid absolute cwd accepted — POSIX

- GIVEN the hook payload contains `"cwd": "/home/user/project"` and the path is an existing directory
- WHEN `resolveCwd` processes the value
- THEN it MUST return `"/home/user/project"` as the workspace root

#### Scenario: Valid absolute cwd accepted — Windows

- GIVEN the hook payload contains `"cwd": "C:\\Users\\user\\project"` and the path is an existing directory
- WHEN `resolveCwd` processes the value
- THEN it MUST return `"C:\Users\user\project"` as the workspace root

#### Scenario: POSIX traversal cwd rejected — fallback applied

- GIVEN the hook payload contains `"cwd": "../../etc"`
- WHEN `resolveCwd` processes the value
- THEN it MUST return `"."` and MUST NOT use `"../../etc"` as the workspace root

#### Scenario: Windows traversal cwd rejected — fallback applied

- GIVEN the hook payload contains `"cwd": "..\\..\\Windows\\System32"`
- WHEN `resolveCwd` processes the value
- THEN it MUST return `"."` and MUST NOT use the traversal path as the workspace root

#### Scenario: Relative non-traversal cwd rejected — fallback applied

- GIVEN the hook payload contains `"cwd": "relative/path"`
- WHEN `resolveCwd` processes the value
- THEN it MUST return `"."` because the path is not absolute

#### Scenario: Handler stays non-blocking on cwd rejection

- GIVEN the hook payload for precompact, stop, or subagent-stop contains a traversal `cwd` (e.g., `"../../../tmp"`)
- WHEN the handler processes the payload
- THEN the handler MUST write `{"continue":true}` to stdout
- AND MUST exit 0

#### Scenario: POSIX filesystem root cwd rejected — fallback applied (4R CRITICAL)

- GIVEN the hook payload contains `"cwd": "/"`
- WHEN `resolveCwd` processes the value via `validatePath`
- THEN it MUST return `"."` because `filepath.Dir("/") == "/"` (root detected)
- AND MUST NOT use `"/"` as the workspace root (doing so would steer `.ospec/` writes to the filesystem root)

#### Scenario: Windows drive root cwd rejected — fallback applied (4R CRITICAL)

- GIVEN the hook payload contains `"cwd": "C:\\"`
- WHEN `resolveCwd` processes the value via `validatePath`
- THEN it MUST return `"."` because `filepath.Dir("C:\\") == "C:\\"` (root detected)
- AND MUST NOT use `"C:\"` as the workspace root (doing so would steer `.ospec/` writes to the drive root)

#### Scenario: Windows UNC volume root cwd rejected — fallback applied (4R CRITICAL)

- GIVEN the hook payload contains `"cwd": "\\\\host\\share"`
- WHEN `resolveCwd` processes the value via `validatePath`
- THEN it MUST return `"."` because `filepath.Dir("\\\\host\\share") == "\\\\host\\share"` (root detected)
- AND MUST NOT use `"\\host\share"` as the workspace root

---

### Requirement: Untrusted Transcript Path Validation (fu-c1)

The subagent-stop handler MUST validate the `transcript_path` payload field for
path traversal before reading it. A `transcript_path` MUST be rejected — and
treated as absent — when any of the following is true:

| Rejection condition | Rationale |
|---|---|
| Path is not absolute | Relative paths from untrusted payloads are rejected; mirrors the cwd policy |
| Cleaned path contains a `..` element | Traversal escape via relative segments |

Rejected paths MUST NOT be passed to `os.ReadFile`; they MUST be treated as
absent — identical degradation to ENOENT, which `readFilePermissive` already
handles safely. A single shared validation helper MUST apply this policy for
both `transcript_path` (absolute + no `..`) and `cwd` (absolute + no `..` +
existing directory), enabling both flows to use the same validation code.

The handler MUST remain non-blocking on rejection: it MUST write
`{"continue":true}` to stdout and MUST exit 0.

#### Scenario: Valid transcript path accepted — POSIX

- GIVEN the hook payload contains `"transcript_path": "/tmp/session/transcript.jsonl"`
- WHEN the subagent-stop handler processes the value
- THEN it MUST attempt to read the file at that path via `readFilePermissive`

#### Scenario: Valid transcript path accepted — Windows

- GIVEN the hook payload contains `"transcript_path": "C:\\sessions\\transcript.jsonl"`
- WHEN the subagent-stop handler processes the value
- THEN it MUST attempt to read the file at that path via `readFilePermissive`

#### Scenario: POSIX traversal transcript path rejected — treated as absent

- GIVEN the hook payload contains `"transcript_path": "../../.env"`
- WHEN the subagent-stop handler processes the value
- THEN it MUST NOT read the file at that path
- AND MUST degrade as if the transcript were absent (skill resolution unavailable from file)

#### Scenario: Windows traversal transcript path rejected — treated as absent

- GIVEN the hook payload contains `"transcript_path": "..\\..\\secrets.txt"`
- WHEN the subagent-stop handler processes the value
- THEN it MUST NOT read the file at that path
- AND MUST degrade as if the transcript were absent

#### Scenario: Handler stays non-blocking on transcript path rejection

- GIVEN the hook payload contains a traversal `transcript_path`
- WHEN the subagent-stop handler processes the payload
- THEN the handler MUST write `{"continue":true}` to stdout
- AND MUST exit 0

---

## Clarifications (continued)

### Session 2026-06-15

- Q: transcript_path validation policy: reject-`..`-only (minimum bar) vs require-absolute + reject-`..` vs workspace-confinement. → A: Require absolute path AND reject `..` (filepath.IsAbs must be true AND cleaned form must contain no `..`). Mirrors the cwd policy so a single shared validation helper applies. Relative paths from untrusted payloads are rejected. Source: AskUserQuestion, 2026-06-15.
- Q: cwd validation: should resolveCwd include an os.Stat existing-directory check as currently specified, or stop at reject-`..` + require-absolute? → A: Include the os.Stat existing-directory check (current spec behavior). If the absolute, non-traversal cwd does not resolve to an existing directory, fall back to `.`. Source: AskUserQuestion, 2026-06-15.

### Session 2026-06-15 (4R review gate — Batch 3 refinement)

Source: 4R review gate / AskUserQuestion decision "harden-policy-now".

The 4R review gate surfaced 2 CRITICAL findings (review-reliability):
- `validatePath` accepted filesystem root `/` because it is absolute with no `..` segment.
- `validatePath` accepted Windows drive/volume root (e.g., `C:\`, `\\host\share`) for the same reason.

Both roots, if accepted as a workspace `cwd`, would steer `.ospec/` writes to the filesystem root — the exact write-steering fu-c2 aims to prevent.

Refinement (normative): the `validatePath` policy is extended. A path is valid only if:
1. absolute (`filepath.IsAbs` after `filepath.Clean`)
2. cleaned form has no `..` segment
3. cleaned form is NOT a filesystem or volume root (`filepath.Dir(cleaned) != cleaned`)

This refinement applies to both `cwd` (via `validatePath` in `resolveCwd`) and `transcript_path` (via `validatePath` in `findResolutionInTranscript`), since both share the same helper. The implementation change is a single guard added to `validatePath` in `internal/hooks/common.go`. Callers degrade as before: `resolveCwd` → `"."`, `findResolutionInTranscript` → treated as absent. Handlers remain non-blocking.
