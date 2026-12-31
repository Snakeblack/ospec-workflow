# Spec: install

## Domain

Per-target installation and distribution of the ospec-workflow plugin. Covers how each supported tool target receives the generated output tree, the npm commands that drive each path, the safety constraints on output directories and destinations, the idempotency contract, and the test infrastructure that validates generated outputs against real CLIs.

## Scope

- npm scripts:
  - Claude: `build:claude`, `setup:claude`, `reload:claude`
  - GitHub Copilot: `build:copilot`, `setup:copilot`, `reload:copilot`, `install:global:copilot`
  - OpenCode: `build:opencode`, `setup:opencode`, `reload:opencode`, `install:opencode`, `install:global:opencode`
  - Codex: `build:codex`, `setup:codex`, `install:codex`
  - VS Code: `build:vscode`, `setup:vscode`, `reload:vscode`
  - Cursor: `build:cursor`, `setup:cursor`, `reload:cursor`
  - Antigravity: `build:antigravity`, `setup:antigravity`, `reload:antigravity`
  - Compiler Hooks: `build:hooks`, `ensure:hooks`
- Source modules: `scripts/configure/install-engine.js`, `scripts/configure/claude-marketplace.js`, `scripts/configure/install-claude.js`, `scripts/configure/install-target.js`, `scripts/configure/install-global-copilot.js`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-codex.js`, `scripts/configure/install-vscode.js`, `scripts/configure/install-cursor.js`, `scripts/configure/install-antigravity.js`
- Generated distribution roots: `dist/claude-marketplace/`, `dist/github-copilot/`, `dist/opencode/`, `dist/codex/`, `dist/vscode/`, `dist/cursor/`, `dist/antigravity/`
- Test files: `scripts/configure/install-engine.test.js`, `scripts/configure/claude-marketplace.test.js`, `scripts/configure/install-codex.test.js`, `scripts/configure/install-vscode.test.js`, `scripts/configure/install-cursor.test.js`, `scripts/configure/install-antigravity.test.js`, `tests/integration/installation-convergence.test.js`

---

## 1. Target Install Models

There are three primary distribution mechanisms across supported AI assistants:

### 1.1 Claude Code — Marketplace Registration

Claude Code discovers plugins through a local marketplace registered with its CLI. Installation therefore has two steps: (a) build the marketplace tree and (b) register/update it via the `claude` binary.

**npm commands**

| Command | Script | Effect |
|---|---|---|
| `npm run build:claude` | `scripts/configure/claude-marketplace.js` | Build `dist/claude-marketplace/` only |
| `npm run setup:claude` | `scripts/configure/install-claude.js` | Build + register marketplace + install plugin |
| `npm run reload:claude` | `scripts/configure/install-claude.js --build-only` | Build only; user applies via `/reload-plugins` |

### 1.2 GitHub Copilot and OpenCode — Global Home and Repo Sync

Copilot (`~/.copilot/` or `.github/`) and OpenCode (`OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode/`, or `.opencode/`) consume the workflow through structured folders. Global setups use `install-engine.js` with `.ospec-workflow-install.json` manifest tracking, subfolder prefix preservation, and stale file pruning.

**npm commands**

| Command | Script | Effect |
|---|---|---|
| `npm run build:copilot` | `scripts/configure/cli.js --target github-copilot --out dist/github-copilot` | Build `dist/github-copilot/` only |
| `npm run setup:copilot` | `scripts/configure/install-global-copilot.js` | Build + install into global Copilot config (`~/.copilot/`) |
| `npm run reload:copilot` | `scripts/configure/install-global-copilot.js` | Re-run global Copilot installation |
| `npm run install:global:copilot` | `scripts/configure/install-global-copilot.js` | Alias for `setup:copilot` |
| `npm run build:opencode` | `scripts/configure/cli.js --target opencode --out dist/opencode` | Build `dist/opencode/` only |
| `npm run setup:opencode` | `scripts/configure/install-global-opencode.js` | Build + install into global OpenCode config (`OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode/`) |
| `npm run install:opencode -- <destRepo>` | `scripts/configure/install-target.js opencode <destRepo>` | Build + sync into destination repository |

### 1.3 Codex — Native Global Installation & Ownership

`npm run setup:codex` MUST install the generated router into `~/.codex/AGENTS.md` as a marked block (REQ-install-033), and `.codex/agents/*.toml`, skills (including the `sdd-orchestrator` skill), runtime scripts and native `hooks.json` under the user's `~/.codex/` and `~/.agents/skills/`, without a plugin or marketplace. It MUST register only missing global MCP definitions through `codex mcp add`, deduplicating by command plus ordered arguments and preserving name collisions. It MUST merge its own hook groups while preserving user-owned groups. `npm run install:codex -- <destRepo>` targets `<destRepo>/.codex/agents/`, writes the router block into `<destRepo>/AGENTS.md`, the IDD protocol, its reviewers and (with SDD) the orchestrator skill into `<destRepo>/.agents/skills/` and its own runtime into `<destRepo>/.codex/ospec-workflow/` (REQ-install-041), and MUST NOT modify the destination project's `.codex/config.toml`.

The generated Codex tree MUST contain `agent.md`, `.codex/agents/*.toml`, `skills/`, runtime `scripts/` and `hooks.json`, and MUST NOT contain `.codex-plugin/`, `.codex/config.toml` or `.mcp.json`. The Codex validator MUST reject generated config and plugin artifacts, and require a valid native hooks payload with the runtime placeholder. It maintains `.ospec-workflow-install.json`, and prunes stale agents/scripts upon upgrade.

### 1.4 VS Code — Settings Configuration & Plugin Root

`npm run setup:vscode` builds `dist/vscode` and updates VS Code's `settings.json` (`chat.pluginLocations` array) non-destructively, preserving existing comments and syntax while guaranteeing fail-closed execution on unparseable configurations.

### 1.5 Cursor — Native Global Home & Hook Adapter

`npm run setup:cursor` builds `dist/cursor` and deploys into `~/.cursor`, configuring `mcp.json` with sanitized environment variables, non-destructively merging `hooks.json`, and managing rollback journals.

### 1.6 Antigravity — Native Configuration & Hooks

`npm run setup:antigravity` builds `dist/antigravity` and deploys into `~/.gemini/config`, non-destructively merging `hooks.json` and tracking installed files via `.ospec-workflow-install.json`. The generated `hooks.json` holds the groups `ospec-session-start`, `ospec-pre-tool-use` and `ospec-stop`: `SessionStart` and `Stop` list their handlers directly, and only `PreToolUse` wraps them in a `{ matcher: "*", hooks }` group, because agy 1.4.2 discards the whole file when a flat event holds a matcher group. agy has no `PreCompact` or `SubagentStop` event, and its `PostToolUse` cannot rewrite tool output, so those events are not generated. The merge MUST replace the generated groups, remove any other `ospec-*` group left by an earlier release, and keep every other group. `validate-antigravity` MUST reject invalid hook shapes, forbidden dead paths (`commands`, `.mcp.json`), unmapped `${input:...}`, invalid agent frontmatter (`name`/`description`, tools outside the AGY 1.5+ catalog, invalid `model` tiers, missing `review-*` isolation fields), invalid rule `trigger`/relative `globs` without `**/`, and (in `validateInstalled`) unrendered install placeholders in owned files.

---

## 2. Claude Marketplace Build (`claude-marketplace.js`)

### 2.1 Output Structure

`buildClaudeMarketplace` produces the following layout under `dist/claude-marketplace/` (the `outDir`):

```
dist/claude-marketplace/
  .claude-plugin/
    marketplace.json       # marketplace registration manifest
  plugins/
    ospec-workflow/        # plugin tree (generated for target: claude)
      .claude-plugin/
        plugin.json
      .mcp.json
      agents/
      commands/
      hooks/
        hooks.json
      scripts/
        hooks/
        lib/
      skills/
    ospec-workflow-mod/    # optional Claude Code mod (REQ-install-048)
      .claude-plugin/
        plugin.json
      hooks/
        hooks.json
        register.ts
```

The `marketplace.json` registers `name: "ospec-tools"` and lists the plugin entry with `name: "ospec-workflow"` and `source: "./plugins/ospec-workflow"`, followed, when the source has `mods/claude/ospec-workflow-mod/`, by the entry with `name: "ospec-workflow-mod"` and `source: "./plugins/ospec-workflow-mod"`.

### 2.2 Build Sequence

1. Resolve and validate `outDir` with `assertSafeOutDir`.
2. `fs.rmSync(outDir, { recursive: true, force: true })` — full wipe of any prior build.
3. Call `runConfigure({ target: "claude", outDir: pluginDir, validate: true })` to generate the plugin tree into `dist/claude-marketplace/plugins/ospec-workflow/`.
4. Copy the mod into `dist/claude-marketplace/plugins/ospec-workflow-mod/` as REQ-install-048 says, when the source has it.
5. Write `dist/claude-marketplace/.claude-plugin/marketplace.json` with owner and plugin metadata.
6. Return `{ outDir, pluginDir, modDir, exitCode, validation }`, with `modDir` `null` without the mod.

If `validate: false` is passed, the plugin validator is skipped. Validation is enabled by default in the production path.

### 2.3 Safe-Output Guard (`assertSafeOutDir`)

`assertSafeOutDir(outDir, sourceDir)` MUST be called before any destructive write. It throws with a descriptive message in each of the following cases:

| Condition | Error text |
|---|---|
| `outDir` resolves to the filesystem root | `"filesystem root"` |
| `outDir` resolves to the user home directory | `"home directory"` |
| `outDir` equals `sourceDir` | `"equals --source"` |
| `outDir` is an ancestor of `sourceDir` or `cwd` | `"is an ancestor of …"` |
| `outDir` is non-empty and has no `.claude-plugin/marketplace.json` | `"non-empty and not a previous marketplace build"` |

A prior build is identified by the presence of `.claude-plugin/marketplace.json` at the root of `outDir`. Re-running against a prior build is allowed (idempotency).

### 2.4 CLI Arguments

When invoked directly (`npm run build:claude`):

| Flag | Default | Description |
|---|---|---|
| `--source <dir>` | `process.cwd()` | Source repo root |
| `--out <dir>` | `dist/claude-marketplace` | Output root |
| `--marketplace-name <n>` | `ospec-tools` | Name field in marketplace.json |
| `--plugin-name <n>` | `ospec-workflow` | Plugin directory and name field |
| `--no-validate` | (omit) | Skip plugin validation |

---

## 3. Claude Installation (`install-claude.js`)

### 3.1 Full Install Sequence (`npm run setup:claude`)

1. Call `buildClaudeMarketplace` with `source: cwd, out: dist/claude-marketplace, validate: true, marketplaceName: "ospec-tools", pluginName: "ospec-workflow"`.
2. If build `exitCode !== 0`, write to stderr and set `process.exitCode`; do not touch marketplace state.
3. Resolve the `claude` binary with `resolveClaudeBin()`.
4. If no binary is found, print the artifact path and return (non-fatal; build artifact is ready).
5. Probe `claude plugin marketplace list`. If `"ospec-tools"` appears in output, run `claude plugin marketplace update ospec-tools`; otherwise run `claude plugin marketplace add <outDir> --scope user`.
6. Probe `claude plugin list`. If `"ospec-workflow@ospec-tools"` appears in output, run `claude plugin update ospec-workflow@ospec-tools`; otherwise run `claude plugin install ospec-workflow@ospec-tools`.
7. Install the router of the built plugin as the user rules file of REQ-install-045 (`--no-router` turns it off instead).
8. Print "Done. Restart Claude Code or run /reload-plugins to apply."

### 3.2 Build-Only Mode (`npm run reload:claude`)

Passes `--build-only`. Steps 1-2 execute. On success, prints "Built. Run /reload-plugins in your Claude Code session to apply." and returns without touching the marketplace or plugin state.

### 3.3 Claude Binary Resolution (`resolveClaudeBin`)

Tries the candidates `["claude", "claude.cmd", "claude.exe"]` in PATH using `spawnSync(bin, ["--version"], { stdio: "ignore", shell: false })`. Returns the first candidate that does not produce a spawn error.
On Windows, if not found on PATH, it additionally checks the WinGet packages folder under `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Anthropic.ClaudeCode*\claude.exe`.
If no binary is found after these checks, it returns `null`.

The `.cmd` variant is required on Windows because PowerShell does not resolve `.cmd` shims when `shell: false` is set.

### 3.4 Idempotency Contract

`setup:claude` MUST be safe to re-run. The detection logic (probe list output → choose add-vs-update) ensures:
- First run: adds the marketplace at `--scope user`; installs the plugin.
- Subsequent runs: updates both. The plugin id `ospec-workflow@ospec-tools` is used for both detection and update because the bare plugin name is ambiguous to the Claude CLI.

---

## 4. Filesystem-Sync Installation (`install-target.js`)

### 4.1 Install Sequence

Given `node scripts/configure/install-target.js <target> <destRepo>`:

1. Parse arguments: positional `target` and `dest`, plus `--dry-run`, `--no-validate`, `--source <dir>`. `--source` without a following non-flag value MUST exit with code 2.
2. Reject unsupported targets (only `"opencode"` and `"github-copilot"` are accepted).
3. Resolve `destDir = path.resolve(dest)` and call `assertSafeDest(destDir, sourceDir)`.
4. Verify `destDir` exists and is a directory; exit with code 2 otherwise.
5. Build into `dist/<target>/` via `runConfigure({ target, outDir, validate })`. Validation is enabled by default (pure-Node validators require no external CLI).
6. If `exitCode !== 0`, write to stderr and return; nothing is synced.
7. `fs.readdirSync(outDir)` — enumerate top-level entries.
8. Unless `--dry-run`, sync those entries through `syncEntriesTransactional`: snapshot each destination entry into a temp backup, copy all entries (for `opencode`, merge `opencode.json` or existing `opencode.jsonc` in place in V2 format preserving user entries, migrating V1 MCP entries to `mcp.servers`, and deduplicating `instructions` rather than overwriting), and on any failure roll back every mutated entry (restore backups or remove newly created paths) before exiting with code 2. Unrelated destination entries MUST NOT be included in the snapshot/rollback set.
9. If `--dry-run`, print preview lines but write nothing.
10. For `opencode`, with or without `--dry-run`, when `<opencodeConfigDir>/plugins/ospec.js` exists (resolving `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode`), write a warning to stderr and still exit 0. OpenCode 2.x loads one plugin per id, so the global plugin shadows the repository's `.opencode/plugins/ospec.js`, even when both files are identical: the global runtime and hooks are the ones that run. The warning MUST name both paths and the `npm run setup:opencode` action.

(Previously: step 8 used a best-effort per-entry `fs.cpSync` without transactional rollback.)

### 4.2 Safe-Destination Guard (`assertSafeDest`)

`assertSafeDest(destDir, sourceDir)` resolves both directories to their canonical absolute paths (using `fs.realpathSync` to prevent symlink bypasses) and checks for safety. It throws in these cases:

| Condition | Error text |
|---|---|
| `destDir` is the filesystem root | `"filesystem root"` |
| `destDir` equals the user home directory (case-insensitive on Windows/Darwin) | `"home directory"` |
| `destDir` equals `sourceDir` (case-insensitive on Windows/Darwin) | `"equals the source repo (would overwrite the harness)"` |
| `destDir` is inside `sourceDir` (descendant) | `"inside the source repository (nested target write)"` |
| `destDir` contains `sourceDir` (ancestor) | `"contains the source repository (would overwrite the harness root)"` |

The source-repo check prevents syncing a generated github-copilot tree (which contains `.github/` and `scripts/`) back into the workflow repo, which would overwrite the harness files.

### 4.3 CLI Interface

```
install-target <opencode|github-copilot> <destRepo> [--dry-run] [--no-validate] [--source <dir>]
```

npm aliases:
- `npm run install:opencode -- <destRepo>` → `install-target.js opencode <destRepo>`
- `npm run install:copilot -- <destRepo>` → `install-target.js github-copilot <destRepo>`

### 4.4 Copy Semantics

- Granularity: top-level entries of `dist/<target>/` are enumerated; each is recursively copied inside one transactional batch.
- Overwrite: existing same-path files are replaced after a pre-copy snapshot.
- Preservation: files in `destDir` that have no counterpart in `dist/<target>/` are left untouched and are outside the rollback set.
- Atomicity: a mid-sync failure MUST restore snapshotted destinations and remove newly created synced entries; a rollback failure MUST surface both the primary and rollback errors.
- Idempotency: re-running replaces all generated files with fresh copies; on success nothing is deleted from `destDir` but the `ospec-hooks` binary an earlier install left where this tree ships none (REQ-install-042).

### 4.5 Binary Integration (`copyBinaryToTree`)

The installation process integrates the platform-appropriate pre-compiled Go binary (`ospec-hooks`) into the target distribution tree before syncing to the destination.

- **Best-Effort Delivery (default)**: If the source binary is absent under `release/dist/` (e.g. pre-CI development environment), a warning is written to stderr and installation proceeds without failure unless callers set `required: true`.
- **Required Delivery**: When `deps.required` is true, a missing source binary or copy failure MUST throw and abort the install path.
- **Platform Detection**: Platform and architecture are resolved (`hostBinarySuffix()`) to locate the source binary `ospec-hooks-${goos}-${arch}${ext}`.
- **Freshness (E1.22)**: `ensureRuntimeBinary` MUST treat the source binary as stale when its modification time is older than the newest file under `cmd/`, `internal/`, `go.mod` or `go.sum` of the source checkout. A missing or stale binary MUST be compiled with the local Go toolchain when `go` is available; a fresh one MUST be reused without compiling. Without Go, a stale binary MUST NOT be returned, so no tree gets it and the hooks run on Node, and a warning naming it as possibly outdated MUST be written to stderr; a caller that explicitly passes `allowStale` gets it back with the warning. If the modification time cannot be read, the binary is reused as before.
- **Target-Specific Destination**:
  - For target `opencode`, the binary is copied to `release/dist/ospec-hooks${ext}` in the output tree.
  - For all other targets (including `claude`, `vscode`, `github-copilot`), the binary is copied to `scripts/hooks/ospec-hooks${ext}`.
- **Permissions**: On POSIX (non-win32) platforms, the copied binary's permissions are updated to `0755` (executable) using `chmodSync`.

(Previously: an existing binary under `release/dist/` was always reused, so local installs kept shipping a Go hook compiled months earlier after the Go sources changed. Until REQ-install-042, a stale binary was still used without Go.)

#### Scenario: Stale binary is rebuilt with Go

- GIVEN `release/dist/ospec-hooks-<goos>-<arch>` is older than a file under `internal/`
- AND `go version` succeeds
- WHEN `ensureRuntimeBinary` runs
- THEN it MUST run `go build` and return the rebuilt binary

#### Scenario: Stale binary without Go is left out with a warning

- GIVEN a stale source binary AND `go` is unavailable
- WHEN `ensureRuntimeBinary` runs
- THEN it MUST return `null` AND write a warning that it may be outdated and that the hooks use Node
- AND with `allowStale` it MUST return the existing binary with that warning

#### Scenario: Transactional sync rolls back on mid-copy failure

- GIVEN `destDir` already contains one of the top-level generated entries
- AND copying a later entry throws
- WHEN `syncEntriesTransactional` runs
- THEN previously overwritten entries MUST be restored from the backup snapshot
- AND newly created synced entries from this attempt MUST be removed
- AND the installer MUST exit non-zero without leaving a partial sync

#### Scenario: Missing --source value fails closed

- GIVEN argv ends with `--source` and no following path value
- WHEN `parseArgs` runs
- THEN it MUST throw / the CLI MUST exit with code 2 before any configure or sync work

---

## 5. Generated Distribution Contents

### 5.1 Claude (`dist/claude-marketplace/plugins/ospec-workflow/`)

Contains the complete Claude Code plugin tree: `.claude-plugin/plugin.json`, `.mcp.json`, `agents/`, `commands/`, `hooks/hooks.json`, `scripts/hooks/`, `scripts/lib/`, `skills/`.

### 5.2 GitHub Copilot (`dist/github-copilot/`)

Root layout copied directly into `destRepo/`:
- `.github/agents/` — all phase agent `.agent.md` files
- `.github/instructions/` — instruction files
- `.mcp.json`
- `scripts/hooks/`, `scripts/lib/`
- `skills/`

### 5.3 Opencode (`dist/opencode/`)

Root layout copied directly into `destRepo/`:
- `.opencode/agents/` — phase/reviewer agent `.md` files (no `name:`, least-privilege `permission:` map)
- `.opencode/commands/` — slash-command `.md` files (with `--with-sdd`)
- `.opencode/instructions/` — project instruction files referenced by `opencode.json`
- `.opencode/plugins/ospec.js` — plugin bridge that references `scripts/hooks/pre-tool-use.js` and `scripts/hooks/session-start.js`
- `.opencode/skills/` — skills under OpenCode's native project discovery path (`setup:opencode` remaps these to `<opencodeConfigDir>/skills/`)
- `opencode.json` — V2 config with `$schema`, `mcp.servers`, and `instructions`
- `scripts/hooks/`, `scripts/lib/`, `bin/`, `schemas/`

The opencode plugin bridge MUST reference both hook scripts at their relative paths, and both scripts MUST be present in the synced tree.

---

## 6. Test Coverage

### 6.1 Unit Tests (`claude-marketplace.test.js`)

Cover `assertSafeOutDir` boundary conditions and `buildClaudeMarketplace` core behavior:

- MUST refuse filesystem root, ancestor of source, equals-source.
- MUST refuse a non-empty non-prior-build directory.
- MUST allow a fresh/empty directory.
- MUST allow re-running against a directory containing `.claude-plugin/marketplace.json`.
- MUST write `.claude-plugin/marketplace.json` and set `pluginDir` to `<out>/plugins/<pluginName>`.
- MUST leave pre-existing data untouched when `assertSafeOutDir` throws (no partial writes).
- MUST publish the mod of REQ-install-048 as the second entry, and only the main plugin from a source without it, keeping the `ospec-workflow` entry unchanged when a rebuild adds or drops the mod.

### 6.2 Real-Repo Integration Tests (`real-repo.test.js`)

Generate from the actual repository root without external CLIs:

- All six supported targets (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`,
  `cursor`) MUST produce a non-empty file tree.
- GitHub Copilot output MUST pass the pure-Node `validate-github-copilot` validator (zero errors).
- Opencode output MUST pass the pure-Node `validate-opencode` validator (zero errors).
- Codex output MUST pass the pure-Node `validate-codex` validator when validation is enabled for that target.
- Cursor output MUST pass the pure-Node `validate-cursor` validator (zero errors).
- Opencode output MUST contain every source `skills/**/*.md` file.
- Opencode output MUST contain the plugin bridge, and the bridge MUST reference both hook scripts at paths that exist in the output.
- GitHub Copilot output MUST contain every source `skills/**/*.md` file.
- Every skill path referenced by a phase agent in the github-copilot output MUST exist in the output tree.
- Claude output MUST NOT contain `vscode/` namespace residue in any `.md` file.
- Cursor agent output MUST NOT contain `vscode/askQuestions`, bare `AskUserQuestion`,
  or unmapped abstract tool-name residue in agent bodies/frontmatter.
- Command-file `${input:…}` / `agent:` retention is out of scope for this change;
  `validate-cursor` MUST NOT fail solely because commands still contain `${input:…}`.

(Previously: wording required "all four targets"; coverage now enumerates all six supported targets including `cursor`.)

#### Scenario: Six-target real-repo generation succeeds

- GIVEN the repository root is used as generator source
- WHEN real-repo generation runs for all six targets
- THEN each target MUST emit a non-empty tree
- AND cursor MUST pass `validate-cursor`

### 6.3 E2E Tests (`e2e.test.js`)

Drive the real `claude` CLI (self-skips when not installed):

- The `claude plugin validate --strict --json` command against a freshly generated claude plugin tree MUST report no error and no warning other than the one whose `path` is `bin`, and MUST exit 0 or fail only because of that warning. Claude Code 2.1.336 and later warn that claude.ai refuses a plugin with files in `bin/`; the plugin keeps `bin/ospec` because Claude Code puts `bin/` on the session PATH, where `! ospec router install` runs (#590).

The E2E suite uses the same binary probe order as `resolveClaudeBin` (`claude`, `claude.cmd`, `claude.exe`).

---

## 7. Behavioral Scenarios

**Scenario: First-time Claude setup on a machine with the claude CLI**

Given the claude CLI is installed and `dist/claude-marketplace/` does not exist
When `npm run setup:claude` is executed
Then `dist/claude-marketplace/` is created with the marketplace manifest and plugin tree
And `claude plugin marketplace add dist/claude-marketplace --scope user` is invoked
And `claude plugin install ospec-workflow@ospec-tools` is invoked
And the process exits 0
And the user is instructed to restart Claude Code or run `/reload-plugins`

**Scenario: Subsequent run of Claude setup (idempotent update)**

Given `dist/claude-marketplace/` exists from a prior build
And the marketplace `ospec-tools` is already listed in `claude plugin marketplace list`
And the plugin `ospec-workflow@ospec-tools` is already listed in `claude plugin list`
When `npm run setup:claude` is executed
Then the marketplace tree is rebuilt (old tree wiped, new tree written)
And `claude plugin marketplace update ospec-tools` is invoked
And `claude plugin update ospec-workflow@ospec-tools` is invoked
And the process exits 0

**Scenario: Build-only for hot-reload**

Given a Claude Code session is open
When `npm run reload:claude` is executed
Then the marketplace tree is rebuilt
And no `claude` CLI commands are invoked
And the user is instructed to run `/reload-plugins`

**Scenario: Claude setup when the claude CLI is not on PATH**

Given the `claude`, `claude.cmd`, and `claude.exe` binaries are all absent from PATH
When `npm run setup:claude` is executed
And the build step succeeds
Then the process exits 0
And a message is printed indicating that the built artifact is ready and the CLI was not found
And no marketplace or plugin commands are attempted

**Scenario: Install opencode workflow into a destination repository**

Given `<destRepo>` is an existing directory
And `<destRepo>` is not the source repo root and not the filesystem root
When `npm run install:opencode -- <destRepo>` is executed
Then `dist/opencode/` is (re)built from the source tree
And all top-level entries of `dist/opencode/` are synced into `<destRepo>`, placing skills under `.opencode/skills/` and merging `opencode.json` (or existing `opencode.jsonc`) in V2 format without overwriting user settings
And files in `<destRepo>` that are not part of the generated tree are left untouched
And the process exits 0

**Scenario: Dry-run preview for opencode install**

Given `<destRepo>` is a valid existing directory
When `npm run install:opencode -- <destRepo> --dry-run` is executed
Then the build runs
And the sync plan is printed (one line per top-level entry, prefixed with `·`)
And no files are written to `<destRepo>`
And the output ends with `[dry-run] no files written.`

**Scenario: Refused install into source repo**

Given `<destRepo>` resolves to the same absolute path as the source repo root
When `npm run install:copilot -- <destRepo>` is executed
Then `assertSafeDest` throws with a message containing `"equals the source repo"`
And the process exits 2
And no files are written

**Scenario: Build failure aborts sync**

Given the generator or validator reports a non-zero exit code
When `npm run install:opencode -- <destRepo>` is executed
Then the error is written to stderr
And no files are copied to `<destRepo>`
And the process exits with a non-zero code

**Scenario: Refused claude marketplace build into a non-prior-build directory**

Given `outDir` is a non-empty directory without `.claude-plugin/marketplace.json`
When `buildClaudeMarketplace` is called with that `out`
Then `assertSafeOutDir` throws before any files are modified
And the non-empty directory is left untouched

---

## 8. Requirements for Codex Installation

### Requirement: Native Codex Global Installation Is Idempotent {#REQ-install-001}

`install-codex.js` MUST install the generated AGENTS guidance, TOML agents, skills, hook runtime,
native hook configuration, and required global MCP definitions without using a plugin or marketplace.
The native installation MUST be idempotent: re-running the same install command a second time MUST
converge to the same final state without duplicating managed hook groups or corrupting prior output.
The MCP channel MUST use the native Codex CLI, reuse an existing server with the same
command and ordered arguments even when its name differs, and preserve an existing
same-name server with a different identity. The repository-local install MUST leave the
destination `.codex/config.toml` byte-for-byte unchanged.

#### Scenario: First install writes the native global runtime

- GIVEN no prior Codex install exists at the destination
- WHEN `npm run setup:codex` (or `install:codex -- <destRepo>`) runs
- THEN the router block in `AGENTS.md`, `.codex/agents/*.toml`, skills, runtime scripts and `hooks.json`
  are installed under the global Codex home
- AND the hook configuration contains no unresolved runtime placeholder

#### Scenario: Re-running install is idempotent

- GIVEN a prior successful Codex install exists at the destination
- WHEN the same install command is re-run unchanged
- THEN the resulting managed files are identical to the prior run (no duplicate
  TOML entries, hook groups, or drift in unrelated hook groups)
- AND each required MCP command identity exists at most once

#### Scenario: Project config.toml never touched

- GIVEN a destination repository `.codex/config.toml` exists with user-authored content
- WHEN the repository-local agent-TOML channel installs or updates
- THEN `.codex/config.toml` MUST remain byte-for-byte unchanged

### Requirement: Codex Installation and Operational Documentation {#REQ-install-002}

`docs/codex/README.md` MUST document, as part of the installation documentation surface:
(a) the install and update flow (`setup:codex` / `install:codex`), (b) how to review and
trust the `/hooks` cache entries for the codex payload, (c) the "new task" flow — a fresh
Codex task invoking the orchestrator via a TOML agent and receiving `SessionStart`
context, and (d) the rollback procedure (reverting to a previously published payload
without touching `.codex/config.toml`). Absence of any one of these four sections MUST
be treated as an incomplete documentation deliverable for this change.

#### Scenario: All four documentation sections present

- GIVEN `docs/codex/README.md` is read
- WHEN each of the four required topics is checked
- THEN install/update, `/hooks` review, new-task flow, and rollback sections are all
  present with concrete command examples

#### Scenario: Missing rollback section fails documentation review

- GIVEN `docs/codex/README.md` omits the rollback procedure
- WHEN the change's documentation deliverable is checked against this requirement
- THEN the documentation MUST be considered incomplete

### Requirement: Codex Smoke Test — Skill to Orchestrator to SessionStart {#REQ-install-003}

A minimal smoke test MUST exercise the published codex payload end-to-end at the
narrowest useful scope: a skill entry point invokes the orchestrator (via a TOML agent),
and the orchestrator's session initialization receives a valid `SessionStart` response
(hooks Requirement REQ-hooks-007). The smoke test MUST run against the actual generated
and installed payload (not a hand-authored fixture) and MUST be part of the standard
`npm test` suite. This smoke test is explicitly narrower than a full E2E apply/verify/4R
cycle (out of scope for this change).

#### Scenario: Smoke test passes over the published payload

- GIVEN the codex payload has been generated and installed
- WHEN the smoke test invokes the entry skill and follows the orchestrator dispatch to
  `SessionStart`
- THEN the `SessionStart` response is well-formed per REQ-hooks-007 and the test exits 0

#### Scenario: Smoke test runs in the standard suite

- GIVEN a contributor runs `npm test`
- WHEN the suite executes
- THEN the codex smoke test runs alongside existing install/generator tests with no
  separate invocation required

### Requirement: Native Cursor Global Installation Is Idempotent {#REQ-install-004}

The system MUST expose `npm run build:cursor` and `npm run setup:cursor` as the supported
Cursor install entry points. `build:cursor` MUST generate `dist/cursor` via
`runConfigure({ target: "cursor", validate: true })`. `setup:cursor` MUST build when
needed, validate, and sync the generated tree into the user's global Cursor home
`path.join(os.homedir(), ".cursor")`. The installer MUST expand every
`__OSPEC_CURSOR_ROOT__` placeholder in installed `hooks.json` to an absolute launcher
root (forward slashes allowed on Windows), copy the `ospec-hooks` binary into the
managed tree, and support `--dry-run` that performs no filesystem writes. Re-running
`setup:cursor` MUST converge to the same managed state (overwrite managed same-path
files; preserve unrelated user files). Repo-local `.cursor/` install and `mcp.json`
emit/merge are out of scope.

#### Scenario: First setup installs into global Cursor home

- GIVEN no prior managed install exists under `~/.cursor`
- WHEN `npm run setup:cursor` runs
- THEN `dist/cursor` MUST be produced and synced into `~/.cursor`
- AND installed `hooks.json` MUST contain absolute launcher paths with no unresolved
  `__OSPEC_CURSOR_ROOT__`

#### Scenario: Re-running setup is idempotent

- GIVEN a prior successful `setup:cursor`
- WHEN `setup:cursor` is re-run unchanged
- THEN managed files MUST match the prior run and unrelated user files under `~/.cursor`
  MUST remain intact
- AND each required MCP command identity exists at most once

#### Scenario: Hooks of other tools survive and pass validation

- GIVEN `~/.cursor/hooks.json` holds hooks of another tool, on events ospec maps and on
  events it does not
- WHEN `setup:cursor` runs
- THEN those hooks MUST be kept, and the installed validation MUST check only the ospec
  entries (a command naming `ospec-hooks`) against the mapped events and the installed
  root, so the install succeeds

#### Scenario: Dry-run writes nothing

- GIVEN `setup:cursor --dry-run` is invoked
- WHEN the installer completes
- THEN no files under `~/.cursor` MUST be created or modified

### Requirement: Cursor Home-Directory Install Safety {#REQ-install-005}

`install-cursor.js` MUST treat `~/.cursor` as an explicitly allowed managed global
destination. It MUST NOT reuse `install-target.js` `assertSafeDest` (which refuses
`$HOME`). The installer MUST apply a managed-path safety check equivalent in spirit to
Codex `assertManagedPathSafe`: refuse filesystem roots, refuse paths outside the
intended `~/.cursor` managed root, and throw synchronously before any destructive write.

#### Scenario: Managed ~/.cursor destination is allowed

- GIVEN the resolved destination equals the user's `~/.cursor`
- WHEN the Cursor installer safety check runs
- THEN it MUST allow the destination

#### Scenario: Unsafe destination is refused before writes

- GIVEN a destination outside the managed `~/.cursor` root (e.g. filesystem root)
- WHEN the Cursor installer safety check runs
- THEN it MUST throw before any copy/delete occurs

### Requirement: sync-cursor Ad-Hoc Installer Is Retired {#REQ-install-006}

After generator-first Cursor install lands, `scripts/sync-cursor.js` MUST NOT remain the
implementation of `setup:cursor` / `reload:cursor`. Those npm scripts MUST invoke
`install-cursor.js` (directly or via a one-cycle thin wrapper that delegates to
`install-cursor.js`). The ad-hoc source→`~/.cursor` copy path without `toolMap`
substitution MUST be removed from the supported install surface.

#### Scenario: setup:cursor uses install-cursor

- GIVEN `package.json` scripts for `setup:cursor` / `reload:cursor`
- WHEN those scripts are inspected after this change
- THEN they MUST resolve to `install-cursor.js` behavior (not an independent sync
  transform of source files)

#### Scenario: Ad-hoc sync is not required for install

- GIVEN a contributor runs `npm run setup:cursor`
- WHEN install completes successfully
- THEN a separate manual `sync-cursor.js` source copy MUST NOT be required

### Requirement: Cursor Install Matrix Coverage {#REQ-install-007}

`real-repo.test.js`, `check.js`, and related parity suites MUST include `cursor` in the
supported target matrix. Cursor generation MUST produce a non-empty tree that passes
`validate-cursor.js`. Documentation touched by this change MUST describe `build:cursor`
and `setup:cursor` as the supported Cursor path.

#### Scenario: Real-repo matrix includes cursor

- GIVEN the real-repo / check target matrix runs
- WHEN targets are enumerated
- THEN `cursor` MUST be present and MUST produce a non-empty validated tree

#### Scenario: Docs mention Cursor native install commands

- GIVEN install documentation updated by this change
- WHEN Cursor installation is described
- THEN `build:cursor` and `setup:cursor` MUST be documented as the supported flow

---

## 9. Constraints and Invariants

- Node.js >=22 is REQUIRED. All install scripts use CommonJS (`"use strict"`, `require`).
- External CLI dependencies (`claude`) MUST be treated as optional: their absence MUST NOT cause a build failure or a non-zero exit code when the build itself succeeds.
- The `install-target.js` MUST NOT support the `claude` target (the TARGETS set is limited to `"opencode"` and `"github-copilot"`).
- `assertSafeOutDir` and `assertSafeDest` MUST throw synchronously before any destructive filesystem operation occurs.
- `spawnSync` MUST be used with `shell: false` for all CLI invocations to avoid .cmd shim resolution issues on Windows.
- The `dist/` directory is NOT committed to version control; it is generated on demand and is gitignored.
- Running any install command multiple times MUST produce the same final state (idempotency).

---

## 10. Unified Installation Engine Requirements

### Requirement: Unified Installation Ownership Manifest & Convergence {#REQ-install-008}

All global filesystem target installers (Cursor, Copilot, OpenCode, Codex, Antigravity) MUST persist an installation manifest (`.ospec-workflow-install.json` in their managed global root, as well as in `~/.agents/skills/` for Codex skills) recording the installed version, target, timestamp, and array of all files owned by OSpec Workflow. On subsequent executions, the installer MUST compute `stale = previous_owned - current_owned` and delete stale files while strictly preserving all user-created or third-party files. VS Code manages plugin registration via its `settings.json` `chat.pluginLocations` array.

#### Scenario: Stale agent or script removed after version upgrade
- GIVEN a previous installation recorded `agents/old-agent.md` in its ownership manifest
- WHEN the new version of OSpec Workflow no longer includes `old-agent.md` and `npm run setup:<target>` is executed
- THEN `agents/old-agent.md` MUST be deleted from the target destination
- AND all files belonging to the new version MUST be present and updated
- AND the ownership manifest MUST be updated with the current file list

#### Scenario: User-created custom files are preserved
- GIVEN the target home contains a user-created file `agents/my-custom-agent.md` not present in `.ospec-workflow-install.json`
- WHEN `npm run setup:<target>` runs
- THEN `agents/my-custom-agent.md` MUST NOT be deleted or overwritten

---

### Requirement: Fail-Closed Zero-Write User Config Parsing {#REQ-install-009}

When modifying existing target configuration files (`opencode.json`, `mcp-config.json`, `settings.json`, `hooks.json`), the installer MUST parse the configuration safely. If the existing file is unparseable or malformed, the installer MUST abort immediately with a diagnostic error and MUST NOT write to the file (zero-write fail-closed guarantee).

#### Scenario: Corrupted JSON configuration prevents destructive overwrite
- GIVEN a target user configuration file exists with invalid syntax (e.g. truncated JSON)
- WHEN `npm run setup:<target>` runs
- THEN the installer MUST fail with exit code non-zero
- AND the target configuration file MUST remain completely unmodified

#### Scenario: Valid existing configuration is merged non-destructively
- GIVEN a valid user configuration file with custom MCP servers or hooks
- WHEN `npm run setup:<target>` runs
- THEN OSpec keys MUST be added or updated under OSpec namespace/groups
- AND existing non-OSpec user keys MUST be preserved intact

---

### Requirement: Antigravity Target Profile & Standard Compiler Pipeline {#REQ-install-010}

Antigravity MUST be a first-class compiler target defined in `scripts/lib/target-profiles/antigravity.js` and registered in `PROFILES` (`scripts/configure/cli.js`). `npm run build:antigravity` and `npm run setup:antigravity` MUST build a native plugin bundle into `dist/antigravity` and install it into `~/.gemini/config/plugins/ospec-workflow` (plus any detected Windows root under WSL) using the standard transformation, model mapping, runtime script closure, validator, and transactional installer. Global setup MUST atomically migrate a legacy loose `~/.gemini/config/.ospec-workflow-install.json` installation after validating the new plugin—removing only legacy owned files and `ospec-*` hook groups in `~/.gemini/config/hooks.json` while preserving user files, foreign hooks, and `--with-sdd`. Passing `--workspace <repo>` (mutually exclusive with `--dest`) MUST install into `<repo>/.agents/plugins/ospec-workflow` with portable relative `.agents/plugins/ospec-workflow` runtime/shared paths without touching `~/.gemini/config` or running global Engram setup. The legacy script `scripts/sync-antigravity.js` MUST be removed.

#### Scenario: Antigravity builds and validates through standard CLI
- GIVEN the canonical repository source
- WHEN `npm run build:antigravity` is executed
- THEN `dist/antigravity` MUST contain `.antigravity-plugin/plugin.json`, `assets/logo.svg`, transformed agents, skills, rules, relative hooks, and runtime scripts
- AND validation MUST pass with 0 errors

#### Scenario: Antigravity global installation migrates legacy layout transactionally
- GIVEN a legacy `~/.gemini/config/.ospec-workflow-install.json`, user files, and mixed hooks in `~/.gemini/config/hooks.json`
- WHEN `npm run setup:antigravity` is executed
- THEN the native plugin MUST be deployed into `~/.gemini/config/plugins/ospec-workflow` with its `.ospec-workflow-install.json`
- AND legacy owned files and `ospec-*` groups MUST be removed while user files and foreign hooks stay intact
- AND a migration failure MUST roll back both the new plugin and legacy state atomically

---

### Requirement: Cursor MCP Synchronization & Non-Destructive Hook Merging {#REQ-install-011}

`scripts/configure/install-cursor.js` and the Cursor target transformer MUST translate canonical `.mcp.json` into Cursor's configuration format, and MUST merge OSpec hooks into `~/.cursor/hooks.json` while preserving all user-defined hook events and commands.

#### Scenario: Canonical MCP servers configured in Cursor
- GIVEN canonical `.mcp.json` contains `markitdown`
- WHEN `npm run setup:cursor` runs
- THEN Cursor configuration MUST include equivalent MCP definitions

#### Scenario: Existing Cursor hooks preserved
- GIVEN `~/.cursor/hooks.json` contains pre-existing user hooks under `beforeShellExecution`
- WHEN `npm run setup:cursor` runs
- THEN OSpec hook commands MUST be present
- AND the user's pre-existing hook commands MUST remain in `~/.cursor/hooks.json`

---

### Requirement: OpenCode Fail-Closed Security Policy & Local Fallback {#REQ-install-012}

OpenCode global and repository installers MUST prefer a fresh local binary. Without one after optional local compilation, both MUST warn and install the Node hooks. A copy error MUST abort. When the guard fails, the plugin MUST block the tool.

#### Scenario: Fresh clone without Go
- GIVEN no platform binary and no Go
- WHEN `npm run setup:opencode` runs
- THEN installation succeeds and the local Node guard denies a critical command in a marked automatic session

#### Scenario: Plugin denies tool execution when hook process returns non-zero error
- GIVEN OpenCode plugin intercepts `tool.execute.before`
- WHEN `spawnSync` to `ospec-hooks pre-tool-use` encounters a policy deny or critical execution failure
- THEN the plugin MUST throw an Error blocking tool execution

---

### Requirement: Codex MCP Canonical Parity & Environment Variable Support {#REQ-install-013}

Codex MCP installation in `scripts/configure/install-codex.js` MUST derive server definitions dynamically from canonical `.mcp.json` without hardcoded static tables, and MUST forward declared `env` variables to `codex mcp add` / configuration.

#### Scenario: MCP server with environment variables registered in Codex
- GIVEN `.mcp.json` defines `docs-api` with `env: { DOCS_API_KEY: ... }`
- WHEN `npm run setup:codex` runs
- THEN the registered Codex MCP definition MUST preserve the environment variable mapping

---

### Requirement: Claude Setup Strict CLI Exit Code Verification {#REQ-install-014}

`scripts/configure/install-claude.js` MUST check the exit code of every invocation of `claude plugin marketplace` and `claude plugin install/update`. If any CLI sub-command returns a non-zero exit code, the installer MUST abort immediately and exit with non-zero code.

#### Scenario: Claude CLI failure aborts installation
- GIVEN `claude plugin install` fails with exit code 1
- WHEN `npm run setup:claude` is executed
- THEN the script MUST abort immediately and exit with code 1 without printing a false success message

---

### Requirement: Fresh-Clone Automated Binary Provisioning {#REQ-install-015}

`npm run setup:*` and `copyBinaryToTree` MUST ensure the required `ospec-hooks` executable is provisioned. If the target platform binary is absent under `release/dist/`, the provisioning logic MUST attempt to compile it using the host's `go` compiler (`go build -o release/dist/ospec-hooks-... ./cmd/ospec-hooks`). If `go` is unavailable and the pre-built binary is absent, it MUST fail-closed when `required: true`.

#### Scenario: Fresh clone builds binary when Go is installed
- GIVEN a fresh repository clone where `release/dist/` has no pre-compiled binaries
- AND `go` is available on PATH
- WHEN `npm run setup:opencode` is executed
- THEN `ospec-hooks` binary MUST be automatically compiled to `release/dist/` and copied to the target tree

---

### Requirement: Transient Filesystem Error Resilience Across Installer Targets {#REQ-install-016}

All installer targets (Antigravity, Cursor, GitHub Copilot, OpenCode, Codex, VS Code, and repository sync) MUST execute leaf filesystem mutations (writes, copies, deletions, and directory creations) through a centralized transient retry policy. The system MUST retry filesystem operations encountering transient error codes `EPERM`, `EACCES`, and `EBUSY` with bounded attempts (at most 5 attempts, default 3 retries) and backoff. The system MUST NOT retry non-transient or permanent errors (such as `ENOENT`, `ENOSPC`, or malformed configurations), and MUST fail immediately on the initial attempt. Merges, JSON/JSONC parsing, and content computation MUST execute prior to retry loops to ensure only minimal, idempotent filesystem mutations are repeated. External CLI processes and non-idempotent operations MUST NOT be wrapped in retry loops.

#### Scenario: Transient lock succeeds within retry budget

- GIVEN a destination file or directory encounters a transient `EPERM`, `EACCES`, or `EBUSY` lock
- WHEN an installer target performs a filesystem write, copy, remove, or directory creation
- THEN the operation MUST retry with incremental backoff
- AND succeed once the lock clears without failing the installation

#### Scenario: Permanent error fails immediately without retries

- GIVEN an operation encounters a non-transient filesystem error such as `ENOENT`
- WHEN a filesystem mutation or read is executed
- THEN the installer MUST fail immediately on the initial attempt without sleeping or retrying
- AND the original error code and stack MUST be preserved

#### Scenario: Transient lock exhaustion fails closed

- GIVEN a file lock persists across all configured retry attempts
- WHEN the mutation reaches maximum attempts
- THEN the installer MUST terminate and throw an enriched error
- AND the error MUST preserve the original error `code` (`EPERM`, `EACCES`, `EBUSY`) and `cause`

---

### Requirement: Resilient Rollback on Transient Filesystem Locks {#REQ-install-017}

When an installation step aborts or encounters a fatal error mid-execution, rollback mechanisms across all targets—including `createRollbackJournal` and Codex `createFilesystemTransaction.rollback()` / `restorePath`—MUST apply the transient filesystem retry policy to every individual rollback mutation (file restoration, newly created file removal, mode restoration, and directory cleanup). Rollback steps MUST NOT fail immediately on transient `EPERM`, `EACCES`, or `EBUSY` locks. If rollback mutations exhaust all retries or encounter unrecoverable errors, the rollback handler MUST aggregate and surface all unrestored paths and error causes in diagnostic reporting rather than silently masking unrestored state.

#### Scenario: Rollback succeeds despite transient lock on restored file

- GIVEN an installation encounters an error after modifying managed destination files
- AND a transient `EBUSY`, `EPERM`, or `EACCES` lock is encountered during file restoration
- WHEN rollback executes via `createRollbackJournal` or `createFilesystemTransaction`
- THEN the restoration step MUST retry with backoff and successfully restore original contents once the lock clears

#### Scenario: Rollback removes newly created paths under transient lock

- GIVEN newly created files or directories were added during an aborted installation attempt
- AND a temporary lock occurs when removing a newly created path during rollback
- WHEN the rollback process cleans up newly created entries
- THEN the removal MUST retry with backoff and remove the paths without leaving dangling files

#### Scenario: Exhausted rollback surfaces unrestored paths

- GIVEN a persistent filesystem lock prevents restoration or removal of paths during rollback
- WHEN all retry attempts in rollback are exhausted
- THEN the installer MUST record every failed path restoration
- AND the diagnostic output MUST explicitly list each unrestored path and its failure reason

---

### Requirement: Actionable Diagnostics and Target Identity Preservation {#REQ-install-018}

When filesystem mutations fail or exhaust retries across any installer phase (including target tree sync, hook merges, settings updates, manifest writes, and stale file pruning via `pruneStaleFiles`), the diagnostic error MUST explicitly identify the specific installer target (e.g. `antigravity`, `cursor`, `codex`, `vscode`, `opencode`, `github-copilot`). The error message and metadata MUST structure and expose: (a) target identifier, (b) operation name, (c) target path, (d) total attempt count, and (e) actionable user remediation advice instructing the user to close locking host applications or background processes. Stale file pruning (`pruneStaleFiles`) MUST propagate the target context and retry options to prevent defaulting to a generic untargeted diagnostic.

#### Scenario: Mutation exhaustion emits structured diagnostic with target name and remedy

- GIVEN a mutation fails after exhausting all retries on a specific target
- WHEN the enriched error is generated
- THEN the error message MUST include the target name, failed operation name, target path, attempt count, and error code
- AND the error MUST provide actionable advice to close processes locking the path
- AND the error object MUST attach `code`, `attempts`, `operation`, `path`, and `target` properties

#### Scenario: Stale file pruning exhaustion preserves target identity

- GIVEN stale file pruning (`pruneStaleFiles`) executes during `install-antigravity`, `install-cursor`, or `install-codex`
- AND a stale file removal exhausts transient retries due to a persistent lock
- WHEN the pruning operation fails
- THEN the diagnostic error MUST identify the exact calling installer target

---

## 11. Guided TUI and Adapter Plan Requirements

### Requirement: Guided Single-Target Installer TUI {#REQ-install-019}

The system MUST provide a Go TUI that receives seven supported targets from its
adapter and schedules exactly one target per run. An assignable target (Claude,
Codex, OpenCode, Cursor, VS Code, GitHub Copilot) MUST flow through one model entry
per tier (`premium`, `default`, `cheap`, `session`) and review; Antigravity MUST show
inheritance and go straight to review. Back from any non-initial step MUST retain
what the user typed.
(Previously: the TUI flowed through presets, grouped per-agent model choices and
reasoning controls, E4.12.)

#### Scenario: Select one target

- GIVEN the installer starts without a target
- WHEN the user selects one adapter-supplied target and continues
- THEN subsequent steps MUST use that target only

#### Scenario: Type a model per tier

- GIVEN the user selected an assignable target
- WHEN the model screen is displayed
- THEN it MUST list every tier with the agents each one serves and the user's current model
- AND typing MUST edit only the focused tier, with every printable character (including `q`, `j` and `k`) part of the name

#### Scenario: Inherited host omits model entry

- GIVEN the user selects a target marked `inherited: true`
- WHEN target configuration is displayed
- THEN the TUI MUST show inherited host behavior
- AND MUST NOT offer a model entry

#### Scenario: Back retains typed models

- GIVEN the user typed models for one or more tiers
- WHEN the user goes Back and continues without changes
- THEN the same models MUST be displayed

---

### Requirement: User Tier Model Assignment {#REQ-install-020}

ospec MUST NOT choose a model name for the user outside Claude's and Antigravity's tier aliases (E4.12).
The user assigns a model to each tier and host, either with an installer's
`--model <tier>=<model>` flag (an empty model clears that tier) or in the TUI. The
assignment MUST be saved in the user's configuration, outside any project
(`$XDG_CONFIG_HOME/ospec/models.yaml` or `~/.config/ospec/models.yaml`, and
`%APPDATA%\ospec\models.yaml` on Windows), keeping the other hosts' entries. A model
is free text as the host spells it, one line of at most 200 characters on every host,
never refused for a name the host may not know (E1.156); Antigravity's is stored in
lowercase, and the generator leaves out a value it cannot write (REQ-generator-029).
On a host whose vocabulary entry in `scripts/lib/model-vocabulary.js` names a
command that lists its models (OpenCode, `opencode models --standalone`, which changes
no host configuration and leaves no process behind; it only writes OpenCode's own
data), the installer MUST run it without a shell and within 30 s. Only a
`<provider>/<model>` line without spaces counts as a model, and the list holds only
the providers the user has configured: the installer MUST leave out of that run every
model the list lacks while it holds a model of its provider (the part before its
first `/`, or the whole name without one), comparing the name before any `#` variant
exactly: its agents inherit the session model and the installer MUST warn, naming the
model, its tier and `--model <tier>=<model>`, while the saved assignment keeps the
name. A model whose provider the list does not hold MUST be written as it is, without
a notice. When the command is missing, fails, times out, prints no model line or is a
Windows `.cmd` shim, every name MUST be written as it is. A tier
without a model MUST degrade without error: Claude and Antigravity fall back to their
aliases in `models.yaml` (`inherit` omitting `model:`), and every other host omits
`model` so its agents inherit the session model. A file that cannot be read or parsed, or that names
an unknown host or tier, MUST be ignored with a visible warning, and MUST NOT be
overwritten. A `--dry-run` MUST apply the flags to that run only. An unassignable host always
inherits and MUST refuse `--model`. An installation with model names that ospec wrote
earlier is not migrated: its agents inherit, and the installer summary MUST list the
models it writes for each tier and say how to assign the tiers left to inherit. The `session`
tier (REQ-generator-005) inherits by design: it accepts a model like any other tier,
and without one the summary MUST NOT list it among the tiers left to assign.
(Previously: the plan declared finite per-agent model choices from the `models.yaml`
catalog, applied per run without saving them.)

#### Scenario: A flag saves the model of a tier

- GIVEN a user runs an installer with `--model premium=<model>`
- WHEN the installation runs
- THEN the user's configuration MUST hold that model for that host and tier
- AND the generated agents of that tier MUST carry it

#### Scenario: An unassigned tier inherits

- GIVEN no model is assigned to a tier on a host other than Claude
- WHEN that host is installed
- THEN its agents of that tier MUST omit `model`
- AND the summary MUST say how to assign that tier

#### Scenario: The session tier is never left to assign

- GIVEN no model is assigned to the `session` tier on any host
- WHEN a host is installed
- THEN the summary MUST show that tier as inherited and MUST NOT ask the user to assign it
- AND `--model session=<model>` MUST save that model like any other tier's

#### Scenario: A broken assignment is ignored, never overwritten

- GIVEN the user's configuration cannot be parsed
- WHEN an installer runs
- THEN it MUST warn that the file is ignored and install with inheriting agents
- AND a `--model` flag MUST fail without rewriting the file

#### Scenario: Antigravity takes any model and never refuses one

- GIVEN a user passes `--model cheap=FLASH_LITE` to the Antigravity installer
- WHEN it runs
- THEN it MUST normalize the alias to `flash_lite`, forward it to the generator, and report `Modelos` in the summary
- AND a new alias such as `--model cheap=FLASH_ULTRA`, or a concrete model ID such as `--model premium=gemini-4-neon-high`, MUST be saved in lowercase and forwarded without error
- AND the summary MUST show a tier whose value the generator leaves out (a value without the form of an alias, or `inherit`) as `heredado`
- AND the installer MUST warn, with `--model <tier>=<alias>`, of a value without the form of an alias, which is left out, and of an alias the vocabulary does not know, which is written

#### Scenario: OpenCode leaves out a model it does not list

- GIVEN `opencode models --standalone` lists `anthropic/claude-x` and `zai/glm-5`, and not `zai/glm-4`
- WHEN the OpenCode installer runs with `--model premium=anthropic/claude-x#high --model cheap=zai/glm-4`
- THEN the generator MUST receive only the `premium` model
- AND the installer MUST warn that `zai/glm-4` (tier `cheap`) is not listed, with `--model cheap=<model>`
- AND the user's configuration MUST keep both models

#### Scenario: OpenCode writes a model of a provider its list does not hold

- GIVEN `opencode models --standalone` lists only `opencode/*` models, as before `opencode auth login`
- WHEN the OpenCode installer runs with `--model premium=anthropic/claude-x`
- THEN the generator MUST receive `anthropic/claude-x` for `premium`, without a notice

---

### Requirement: Review Before Explicit Installation {#REQ-install-021}

The TUI MUST summarize the selected target and each tier's effective model (the
user's model, Claude's alias, or inheritance) before installation. The summary MUST
also list the optional packages of the plan (SDD mode and extras, REQ-install-036 and
REQ-install-032), numbered, each toggled by its digit; none is selected at first,
which keeps each installer's default. It MUST invoke no target installer or destination
write before explicit Install. Cancel, exit, and Back from summary MUST preserve or
discard the plan without installation.
(Previously: the summary listed per-agent models, preset or custom mode, and reasoning controls.)

#### Scenario: Summary waits for Install

- GIVEN a valid plan and a rendered summary
- WHEN the summary is displayed before Install
- THEN no installer invocation or destination write MUST occur

#### Scenario: Edit from summary

- GIVEN the summary shows a tier's effective model
- WHEN the user chooses Back, changes that tier, and returns
- THEN the revised summary MUST retain the other tiers

---

### Requirement: Adapter Plan and Delegated Installation {#REQ-install-022}

The Node adapter MUST expose a machine-readable, read-only plan (protocol version 3):
the targets, for each assignable target its tiers with the agents each one serves, the
user's current model and what an empty tier means (Claude's alias or inheritance), the
path of the user's assignment and any warning about it. It MUST NOT change
`models.yaml` or the assignment while planning. On Install it MUST revalidate the
target, tiers and model text against a fresh plan, turn each model into a
`--model <tier>=<model>` flag, and delegate only the selected target to its existing
`main(argv, deps)` installer seam, which saves the assignment. The plan MUST list the
optional packages (`sdd`, `extras`) with a label and a description; a request MAY name
them in `packages`, each at most once, and the adapter MUST pass them to the installer
as `--with-sdd` and `--with-extras` and reject an unknown or repeated one before any
installer runs. It MUST preserve installer outcomes and diagnostics and MUST NOT
duplicate validation, transaction, rollback, manifest, or destination-write behavior.
(Previously: protocol version 2 carried presets, opaque per-agent choice IDs and
controls, passed as an in-memory override.)

#### Scenario: Planning is read-only

- GIVEN a caller requests an adapter plan
- WHEN it returns targets, tiers, the user's models and inherited states
- THEN `models.yaml`, the user's assignment and destination paths MUST remain unmodified

#### Scenario: Confirmed plan delegates once

- GIVEN a displayed plan remains valid at confirmation
- WHEN the user chooses Install
- THEN exactly the selected installer MUST run once, with one `--model` flag per tier of the request
- AND its outcome and diagnostics MUST reach the TUI

#### Scenario: Invalid request is refused

- GIVEN a request with an unknown target or tier, a model that is not one line of at most 200 characters, a model for Antigravity, or another protocol version
- WHEN the adapter revalidates it
- THEN it MUST reject before installer invocation or destination write

---

### Requirement: Installer TUI Contract Coverage {#REQ-install-023}

Automated tests MUST cover navigation retention, per-tier model entry, the no-write confirmation boundary, and selected-target delegation.

#### Scenario: Contract tests pass

- GIVEN the Go TUI and Node adapter tests run with observable installer seams
- WHEN they exercise navigation, cancellation, and confirmation
- THEN they MUST observe no pre-Install invocation and one selected-target invocation after confirmation

---

### Requirement: Free-Text Tier Models Replace Finite Choices {#REQ-install-024}

The installer MUST NOT offer a finite catalog of models, search over it, or
per-model reasoning controls (E4.12): the user types each tier's model as the host
names it. Codex's reasoning effort and verbosity stay per tier in `models.yaml` and
apply only with a model the user assigned.
(Previously: the plan exposed finite searchable model choices and compatible
`effort`, `model_reasoning_effort` or `variant` controls.)

#### Scenario: No catalog reaches the plan

- GIVEN the adapter builds a plan
- WHEN it describes an assignable target
- THEN it MUST list tiers and the user's free-text models, with no model choices or controls

---

### Requirement: Installer Model Discovery Is Retired {#REQ-install-025}

The adapter MUST NOT run a host CLI to discover models for any target: a free-text
model per tier needs no catalog to merge with (E4.12).
(Previously: the adapter MAY discover Codex and OpenCode models with a static
fallback; it was never implemented.)

#### Scenario: Planning invokes no host CLI

- GIVEN the adapter builds a plan for any target
- WHEN plan generation runs
- THEN no discovery command MUST be invoked

### Requirement: Quality Review Attribution Build Propagation {#REQ-install-026}

When the Quality Review Gate attribution-resolution behavior changes
(`scripts/lib/review-dimensions.js`, `review-gate-state.js`,
`review-lineage.js`, or their skills/rules sources), the generated build MUST
be regenerated and validated for the four in-scope targets: `claude`, `vscode`,
`github-copilot`, and `opencode`. Each target's installer and validator
(`scripts/configure/install-*.js`, `validate-*.js`) MUST cover the attribution
behavior, including each target's native tool mappings where the target
expresses tools differently from the kernel vocabulary. `codex`, `cursor`, and
`antigravity` targets MUST remain unchanged by this propagation. Generated
dist MUST be validated per target via its `validate-*` entry point, and dist
tests MUST self-generate output in a temporary directory rather than read the
gitignored root `dist/`.

#### Scenario: Four targets regenerate with attribution changes

- GIVEN kernel review-dimensions/gate-state/lineage sources changed for attribution resolution
- WHEN the build is regenerated
- THEN `claude`, `vscode`, `github-copilot`, and `opencode` dist outputs MUST reflect the change
- AND each target's `validate-*` run MUST pass

#### Scenario: Native tool mappings cover attribution behavior per target

- GIVEN a target expresses review/gate tools with native mappings
- WHEN that target's generated output is validated
- THEN the attribution-resolution behavior MUST be present through its native tool mapping
- AND unmapped kernel tool references MUST fail that target's validation

#### Scenario: Out-of-scope targets are untouched

- GIVEN the regenerated build for the four in-scope targets
- WHEN `codex`, `cursor`, and `antigravity` outputs are compared to their prior build
- THEN those targets MUST remain byte-equivalent (no attribution-driven changes)

---

# Delta for install

## ADDED Requirements
### Requirement: Global Validate-Phase Separates Plugin and Project Roots {#REQ-install-027}

When `validate-phase` runs from a globally installed target layout, it MUST resolve the plugin/runtime root independently from the project workspace root. Project-owned OpenSpec state and artifacts under the consumer project's `openspec/` MUST be resolved relative to the project workspace, not relative to the plugin install location. Plugin/runtime assets required for validation MUST be resolved from the plugin/runtime root. Collapsing both roots into a single path MUST NOT be the default behavior for global installs.

This separation MUST hold for Claude Code and for at least one other globally installed target. An in-repository or repo-relative invocation MAY continue to resolve both roots consistently with the repository layout when plugin and project coincide, without relaxing the global-install separation requirement.

Acceptance of the global-install root split MUST include an independent Node process whose current working directory (`cwd`) is a consumer project that does not contain the `validate-phase` script. Passing that process an explicit plugin script path and project `--workspace` MUST succeed at keeping plugin and project roots distinct. An in-process call such as `main({ scriptDir })` (or equivalent same-process root injection) MAY be used as a unit aid, but MUST NOT be the sole acceptance evidence for this requirement.

(Previously: Root separation was required for global installs, but acceptance did not require an independent Node process whose cwd is a project that lacks the script.)

#### Scenario: Globally installed Claude Code validates project openspec

- GIVEN Claude Code is installed globally so the plugin/runtime root differs from the consumer project workspace
- AND the project workspace contains an `openspec/` tree for the active change
- WHEN `validate-phase` runs against that project
- THEN it MUST resolve plugin/runtime assets from the plugin/runtime root
- AND MUST resolve project `openspec/` paths from the project workspace
- AND MUST NOT require `openspec/` to live under the plugin install root

#### Scenario: At least one other globally installed target keeps the same root split

- GIVEN a second globally installed target other than Claude Code whose plugin/runtime root differs from the project workspace
- WHEN `validate-phase` runs for that target against the same project workspace
- THEN it MUST apply the same plugin-root versus project-workspace separation
- AND project `openspec/` MUST resolve from the project workspace

#### Scenario: Collapsed roots on global install fail closed or misresolution is rejected

- GIVEN a globally installed layout where plugin/runtime root and project workspace differ
- WHEN `validate-phase` would otherwise treat the plugin root as the sole project root for `openspec/` lookup
- THEN that collapsed resolution MUST NOT be accepted as a successful project validation
- AND the invocation MUST fail closed or otherwise refuse to treat plugin-local paths as the project's authoritative `openspec/`

#### Scenario: In-repo invocation remains valid when roots coincide

- GIVEN an in-repository invocation where the plugin/runtime root and project workspace are the same repository root
- WHEN `validate-phase` runs
- THEN it MUST still resolve project `openspec/` correctly
- AND MUST NOT break existing repo-relative validation solely because global-install root separation is required elsewhere

#### Scenario: Independent Node process with foreign cwd proves root separation

- GIVEN a consumer project workspace that does not contain the `validate-phase` script
- AND the plugin/runtime root that does contain the script differs from that project workspace
- WHEN an independent Node process runs with `cwd` set to that project workspace and invokes `validate-phase` via the plugin install path with an explicit project `--workspace`
- THEN the process MUST resolve plugin assets from the plugin/runtime root and project `openspec/` from the project workspace
- AND an in-process `main({ scriptDir })` (or equivalent) alone MUST NOT count as sufficient acceptance for this scenario
# Delta for install

## ADDED Requirements

### Requirement: Target Installers Detect Engram Fail-Open {#REQ-install-028}

Every global target installer (`setup:claude`, `setup:codex`, `setup:antigravity`, `setup:opencode`, `setup:cursor`, `setup:vscode`, `setup:copilot`) MUST detect, by capability and not by version, whether the Engram binary is on PATH and whether the host already has both the `engram` MCP server and its memory-protocol piece (Claude/Codex: the `engram@engram` plugin; Antigravity: the marked GEMINI.md block; OpenCode: `plugins/engram.ts`; Cursor: `engram-memory-protocol.md`; VS Code: `prompts/engram.instructions.md`; Copilot CLI: no separate piece). The installers MUST NOT invoke `engram doctor`, either during initial detection or when re-checking setup; the whole-store diagnostic remains available through the explicit `ospec doctor` command (REQ-idd-019). Detection MUST be non-fatal: absence, probe failure or timeout MUST NOT change the install outcome, the exit code, or the existing REQ-install-014 exit-code checks for ospec's own steps. The step MUST NOT run on `--dry-run`, `--build-only`, a custom `--dest`/repo destination, or after a failed install. The installers MUST NOT download or install the Engram binary.

#### Scenario: Engram absent

- GIVEN no Engram binary on PATH
- WHEN any `npm run setup:<target>` runs
- THEN it prints informational install guidance only and exits 0 if ospec's own steps succeed

#### Scenario: Installation does not scan the Engram store

- GIVEN the binary exists and `engram doctor` would error or time out
- WHEN a target installer runs
- THEN it detects the host's registration without invoking `engram doctor`
- AND if setup runs, the re-check also omits `engram doctor`
- AND the host's registration and the installer exit code follow the existing setup rules

### Requirement: Engram Setup Runs Automatically Unless Disabled {#REQ-install-029}

When the Engram binary is on PATH and the host is not fully configured, the installer MUST configure it automatically: it MUST run the idempotent upstream `engram setup <agent>` for the target (`claude-code`, `codex`, `antigravity-cli`, `opencode`, `cursor`, `vscode-copilot`). Copilot CLI has no upstream setup, so the installer MUST instead merge a stdio `engram mcp --tools=agent` entry into `~/.copilot/mcp-config.json`, preserving every other key and server and never rewriting an unparseable file. `--no-engram` MUST disable every Engram mutation and print how to enable it. The legacy `--with-engram` flag MUST be accepted without effect. Any failure MUST be reported as a warning without failing ospec's own install. Embedded or test invocations of an installer `main` MUST NOT reach the real upstream setup unless the caller injects the step (the CLI entry and the TUI adapter do).

#### Scenario: Default run configures Engram

- GIVEN Engram is installed but not registered for the target host
- WHEN `npm run setup:<target>` runs without flags
- THEN the target's upstream setup (or the Copilot CLI MCP merge) runs once and the result is re-checked

#### Scenario: Opt-out

- GIVEN the user passes `--no-engram`
- WHEN the installer runs
- THEN no Engram-related command that mutates user configuration runs and guidance is printed

### Requirement: Engram Registration Is Idempotent {#REQ-install-030}

Engram counts as configured for a host only when BOTH its `engram` MCP server (the `mem_*` tools) and its memory-protocol piece are present. A single piece alone is NOT configured, and any piece that cannot be read (for example a missing `claude`/`codex` CLI or an unparseable config) MUST lead to no change. A JSON MCP config that is empty or holds only whitespace (Antigravity, OpenCode, Cursor, VS Code, Copilot CLI) is not unparseable but absent: it holds nothing to lose, so before registering the installer MUST write `{}` into it, and only while it is still blank, because `engram setup` and the Copilot merge reject a blank file. When both are present, the installer MUST NOT register anything again and MUST report it as already configured. After a setup action, the installer MUST re-check both pieces and warn (without failing) when one is still missing, naming the manual fix. Re-running MUST converge to the same state.

#### Scenario: Already registered

- GIVEN the Engram MCP server and protocol piece are already present for the host
- WHEN the installer runs
- THEN no registration command is issued and the output states it is already configured

#### Scenario: Plugin registered without MCP server

- GIVEN the Claude `engram@engram` plugin is registered but no `engram` MCP server is listed
- WHEN `setup:claude` runs
- THEN `engram setup claude-code` runs and the output confirms the configuration, or a warning names the manual fix when it is still incomplete

#### Scenario: Blank MCP config

- GIVEN `~/.gemini/config/mcp_config.json` exists and is empty
- WHEN `setup:antigravity` runs with the Engram binary on PATH
- THEN the installer writes `{}` into it, runs `engram setup antigravity-cli` and the output confirms the configuration

### Requirement: Cursor Loads the Engram Protocol as a Global Rule {#REQ-install-044}

When the Engram step is enabled and `~/.cursor/engram-memory-protocol.md` exists and its content is not empty, `setup:cursor` MUST write `~/.cursor/rules/engram-memory-protocol.mdc` with a one-line `description`, `alwaysApply: true`, and that file's body. Cursor loads a valid rule from `~/.cursor/rules`. The step MUST NOT ask the user to paste the protocol into User Rules. Detection of the Cursor protocol piece remains the markdown file (REQ-install-028). An empty or unreadable protocol MUST NOT write the rule and MUST warn without failing the install. `--no-engram` MUST NOT write the rule. A later run whose body already matches MUST NOT rewrite the file.

#### Scenario: Protocol projected

- GIVEN the Engram MCP server is registered and `~/.cursor/engram-memory-protocol.md` has a body
- WHEN the Engram step of `setup:cursor` runs
- THEN `~/.cursor/rules/engram-memory-protocol.mdc` carries `alwaysApply: true` and that body
- AND the output does not ask to paste the protocol into User Rules

#### Scenario: Empty or unreadable protocol

- GIVEN the protocol file is empty, whitespace, or unreadable
- WHEN the Engram step of `setup:cursor` runs
- THEN no rule file is written, a warning is printed, and the install is not failed

#### Scenario: Opt-out skips the rule

- GIVEN `--no-engram` and a protocol file with a body
- WHEN the Engram step of `setup:cursor` runs
- THEN `~/.cursor/rules/engram-memory-protocol.mdc` is not written

### Requirement: Installers Report a Newer Engram Release {#REQ-install-043}

When the Engram step is enabled and `engram version` reports a release version, every global target installer MUST ask the GitHub API for the latest Engram release (`repos/Gentleman-Programming/engram/releases/latest`) with a three-second bound. When that release is newer than the installed version, it MUST print one line with both versions and an upgrade route: `brew upgrade --formula gentleman-programming/tap/engram` when the binary resolves into a Homebrew Cellar (the tap also holds a legacy `engram` cask that Homebrew 7 refuses to load from an untrusted tap), `go install github.com/Gentleman-Programming/engram[/v<major>]/cmd/engram@latest` when it sits in `GOBIN` or `GOPATH/bin`, and the release page otherwise. It MUST print nothing when Engram is up to date or newer. A failed, timed-out or unreadable check MUST print nothing except a note under `--verbose`, and MUST NOT warn or change the exit code. The check MUST NOT run with `--no-engram`, with a non-empty `ENGRAM_NO_UPDATE_CHECK`, without the binary, or for a build without a release version (`dev`). The installers MUST NOT download, install or upgrade Engram, and `ospec doctor` MUST NOT make this request.

#### Scenario: Newer release available

- GIVEN Engram 3.3.2 installed with Homebrew and 3.4.0 as the latest release
- WHEN `npm run setup:<target>` runs
- THEN the Engram phase prints one line naming 3.3.2, 3.4.0 and `brew upgrade --formula gentleman-programming/tap/engram`, and nothing is upgraded

#### Scenario: Offline

- GIVEN no network
- WHEN `npm run setup:<target>` runs
- THEN the Engram phase prints no update line, `--verbose` adds a note naming the failure, and the exit code is unchanged

### Requirement: Windows Prompt-Capture Safe Mode Is Decided by Measurement {#REQ-install-031}

On Windows, after Engram is configured for Claude Code, `setup:claude` MUST decide the upstream hook's Git Bash safe mode with a bounded fork probe instead of leaving prompt capture silently disabled. When the probe succeeds within its budget, it MUST merge `ENGRAM_CLAUDE_WINDOWS_BASH_SAFE_MODE=0` into the `env` block of `~/.claude/settings.json`, preserving every other setting. When the probe is slow, fails or Git Bash is not found, it MUST keep the safe mode and print how to override it. It MUST NOT overwrite a value the user already set (in settings or the environment), MUST NOT rewrite an unparseable settings file, and MUST NOT run on other targets or platforms.

#### Scenario: Fast forks

- GIVEN Windows, Engram configured for Claude Code, and a fork probe within budget
- WHEN `setup:claude` runs
- THEN `ENGRAM_CLAUDE_WINDOWS_BASH_SAFE_MODE=0` is written and other settings are kept

#### Scenario: User already decided

- GIVEN the variable is already set by the user
- WHEN `setup:claude` runs
- THEN no probe runs and the value is left unchanged

### Requirement: Windows Engram Shell Hooks Launch With An Absolute Bash {#REQ-install-042}

On Windows, once Engram is configured for Claude Code, `setup:claude` MUST rewrite to exec form every hook command in each installed `engram@engram` plugin that has no `args` and whose executable is a `.sh` script or a bare `bash`, `bash.exe`, `sh` or `sh.exe`: `command` becomes the absolute path of the launcher, written with forward slashes, and `args` holds the remaining words with their quotes removed. A bare `bash` command can resolve to the WSL launcher, where the Windows engram binary does not exist, and exec form does not depend on the shell Claude Code picks for hooks. The bash launcher MUST be the Git Bash used by the fork probe of REQ-install-031 (`CLAUDE_CODE_GIT_BASH_PATH`, or `<git>/bin/bash.exe` from `git --exec-path`). Without it, the first `bash.exe` on `PATH` MUST be used unless it lives in `System32`, `Sysnative` or `WindowsApps` (the WSL launcher). A bare `sh` MUST use the `sh.exe` next to that bash, and MUST stay unchanged when there is none. With no usable bash, the hooks MUST stay unchanged and a warning MUST say that the engram hooks need Git Bash. A command with shell syntax other than double quotes and `${NAME}` placeholders MUST stay unchanged.

The step MUST run even when registration is skipped because Engram is already configured, and it MUST NOT wait on the fork probe's verdict: without a launcher Windows opens the script through its file association before the script can read the safe-mode variable. It MUST NOT change any other command or field, MUST NOT rewrite an unparseable `hooks.json` or an unparseable plugin registry, and MUST NOT create a missing hooks file. It MUST NOT do this on other targets, platforms, or with `--no-engram`. A missing registry or hooks file MUST be reported without failing the install. Re-running when no command needs a change MUST NOT rewrite the file.

#### Scenario: Shell hooks with Git Bash

- GIVEN Windows, Engram already configured for Claude Code, Git Bash and its `sh.exe` found, and an installed plugin whose hooks.json quotes `.sh` scripts without a launcher, plus one command led by a bare `bash`, one by a bare `sh` and one that is not a shell script
- WHEN `setup:claude` runs twice
- THEN each shell command has the absolute Git Bash (or its `sh.exe`) as `command` and the script as `args`, the other commands and fields are unchanged, and the second run does not rewrite the file

#### Scenario: Only the WSL bash

- GIVEN Windows, no Git Bash, and the first `bash.exe` on `PATH` in `System32`
- WHEN `setup:claude` runs
- THEN the hooks file is unchanged and a warning says that the engram hooks need Git Bash

#### Scenario: Unparseable hooks file

- GIVEN the installed hooks.json is not valid JSON
- WHEN `setup:claude` runs
- THEN the file is left unchanged and the install still succeeds

### Requirement: Claude Code Auto Mode Allows The Engram Write Tools {#REQ-install-046}

To bind the session, the `PreToolUse` hook of `engram@engram` rewrites the input of every tool its matcher names (`updatedInput`), and Claude Code's auto mode can deny a call whose input changed after the classifier reviewed it (#475). A `permissions.allow` rule resolves the call before that review. On every platform, once Engram is configured for Claude Code, `setup:claude` MUST merge into `permissions.allow` of `<config>/settings.json` (`<config>` is `CLAUDE_CONFIG_DIR`, else `~/.claude`) a rule for each non-destructive write tool of that matcher (`mem_save`, `mem_update`, `mem_review`, `mem_save_prompt`, `mem_pin`, `mem_unpin`, `mem_session_summary`, `mem_session_start`, `mem_session_end`, `mem_capture_passive`, `mem_judge`, `mem_compare`) under both of its prefixes, `mcp__engram__` and `mcp__plugin_engram_engram__`. `mem_delete` and `mem_merge_projects` MUST NOT get a rule, so they keep going through the classifier.

A tool that a rule already covers (the tool itself, its server such as `mcp__engram`, or a tool-name glob after the server prefix such as `mcp__engram__*`) under `allow`, `ask` or `deny` MUST NOT get a rule: an `ask` or `deny` entry is the user's decision. The step MUST preserve every other setting, MUST create a missing settings file, MUST NOT rewrite the file when no rule is missing, and MUST NOT rewrite a file that is not a JSON object or whose `permissions` is not an object or whose rule lists are not arrays; those cases warn without failing the install. It MUST NOT run with `--no-engram`, when Engram is not configured, or on other targets (except Antigravity, where `setup:antigravity` applies the same idempotent, fail-open merge to `~/.gemini/antigravity-cli/settings.json` using explicit `mcp(engram/<tool>)` rules for non-destructive Engram read/write tools, excluding `mem_delete` and `mem_merge_projects`, and respecting `mcp(engram/*)` plus `ask`/`deny`), and `--no-engram` MUST NOT remove rules an earlier install wrote.

#### Scenario: Engram configured

- GIVEN Engram configured for Claude Code and a settings file with other settings, one allow rule of the user and `mcp__engram__mem_pin` under `deny`
- WHEN `setup:claude` runs twice
- THEN the first run appends the 23 missing rules after the user's rule and keeps everything else, and the second run does not rewrite the file

#### Scenario: Unparseable settings

- GIVEN a settings file that is not valid JSON, or whose `permissions.allow` is not an array
- WHEN `setup:claude` runs
- THEN the file is left unchanged, a warning says that auto mode can deny the Engram writes, and the install still succeeds

### Requirement: Installers Accept The Extras Package Flag {#REQ-install-032}

Every target installer (`setup:claude`, `setup:vscode`, `setup:copilot`, `setup:opencode`, `setup:codex`, `setup:cursor`, `setup:antigravity`) and the repo-local `install-target` MUST accept `--with-extras` and forward it to the build (REQ-generator-021). Without the flag they MUST install the default package. Because installs prune files of the previous install that the new build no longer has, re-running an installer without the flag removes extras installed earlier.

#### Scenario: Flag reaches the build

- GIVEN any installer run with `--with-extras`
- WHEN it builds its target
- THEN the build receives `withExtras: true`, and `false` when the flag is absent

### Requirement: Router Installs As A Marked Block {#REQ-install-033}

Where the router lands in a file the user also owns (`~/.codex/AGENTS.md` for `setup:codex`; `<destRepo>/AGENTS.md` for `install:codex -- <destRepo>`; `<opencodeConfigDir>/AGENTS.md` for `setup:opencode`), the installer MUST write it between the `<!-- ospec-workflow:router:begin -->` and `<!-- ospec-workflow:router:end -->` markers (`scripts/configure/instruction-block.js`): a reinstall replaces only that block, the text around it is preserved, and a begin marker without its end marker fails the install instead of being guessed. An `AGENTS.md` that a pre-E0.4 install owned whole (listed in the ownership manifest, or carrying the `# SDD Orchestrator` heading without markers) MUST be replaced by the block, never pruned. `--no-router` MUST skip the router and remove a block an earlier install wrote, deleting the file only when nothing else is left. Claude Code gets a file of its own instead of a block (REQ-install-045): `setup:claude` installs it only after the plugin is installed or updated, never with `--build-only` or without the `claude` CLI, and takes out the block that earlier releases wrote in `~/.claude/CLAUDE.md`. The other targets install the router as one more global rule file, which their ownership manifests already prune.

#### Scenario: User text survives install and removal

- GIVEN `~/.codex/AGENTS.md` holds the user's own instructions
- WHEN `setup:codex` runs twice and then once with `--no-router`
- THEN after each install the file holds the user's text followed by one router block, and after the last run it holds only the user's text

#### Scenario: Pre-E0.4 orchestrator copy is migrated

- GIVEN `~/.codex/AGENTS.md` is the orchestrator copy that the previous install listed in its manifest
- WHEN `setup:codex` runs
- THEN the file holds only the router block and is not deleted

### Requirement: Installers Render The Shared Handler Directory {#REQ-install-034}

Each installer that ships an orchestrator carrying `__OSPEC_SHARED_DIR__` (REQ-generator-023) MUST replace the marker with the directory where it installs `skills/_shared/` (`scripts/configure/shared-dir.js`): the absolute POSIX path for a global install (`setup:copilot`, `setup:opencode`, `setup:cursor`, `setup:codex` under `~/.agents/skills`, and `setup:antigravity` per destination root, a WSL root written as its Windows path), the absolute path of `dist/vscode` for `setup:vscode`, which VS Code loads in place, and a path relative to the repository root for a repository install (`skills/_shared` for `install-target`; `.agents/skills/_shared` for `install:codex -- <destRepo>`, which now also installs `_shared` beside the orchestrator skill). Except on VS Code, the marker MUST be rendered only for the sync and restored in the generated tree afterwards, also when the sync fails, so `dist/` stays deterministic and one build can serve several roots. An empty value or one that still holds the marker MUST fail the install. `setup:claude` renders nothing: Claude Code substitutes `${CLAUDE_SKILL_DIR}` itself.

#### Scenario: A global install names its own shared directory

- GIVEN `setup:copilot` runs with `--dest <root>`
- WHEN the installed orchestrator is read
- THEN it names `<root>/skills/_shared/gate-4r-review.md` as an absolute POSIX path, the file exists, and the generated orchestrator in `dist/` still holds the marker

#### Scenario: A repository install stays portable

- GIVEN `install:codex -- <destRepo>` runs
- WHEN `<destRepo>/.agents/skills/sdd-orchestrator/SKILL.md` is read
- THEN it names `.agents/skills/_shared/` relative to the repository, and `<destRepo>/.agents/skills/_shared/` holds the shared handlers

### Requirement: Installers Render The Runtime Directory {#REQ-install-035}

Each installer that ships the IDD protocol carrying `__OSPEC_RUNTIME_DIR__` (REQ-generator-024) MUST replace the marker with the directory that holds the installed runtime `scripts/` (`scripts/configure/shared-dir.js`): the install root as an absolute POSIX path for `setup:copilot`, `setup:opencode`, `setup:cursor` and `setup:antigravity` (a WSL root written as its Windows path), `~/.codex/ospec-workflow` for `setup:codex`, the absolute path of `dist/vscode` for `setup:vscode`, and `.` for `install-target`, which syncs the tree into the repository root. The marker follows the rendering and restore rules of REQ-install-034. An empty value or one that still holds the marker MUST fail the install. `setup:claude` renders nothing. `install:codex -- <destRepo>` installs no runtime and does not install the protocol. The runtime scripts load their data from `../../schemas/`, so every install that copies `scripts/` into a root MUST also copy the build's `schemas/` beside it, owned by the same ownership manifest, and the installed `scripts/ospec.js` MUST start from any working directory. The CLI reads the floor of each agent's execution profile from the `models.yaml` beside `scripts/` (REQ-idd-036), so every install that copies `scripts/` into a root MUST also copy the build's `models.yaml` beside it, owned the same way; a `models.yaml` already there that ospec did not install MUST be treated as any other file of the paths the installer syncs. The protocol names the CLI as one word, the shim beside the runtime (E1.45): every install that copies `scripts/` MUST also copy the build's `bin/` beside it, owned the same way, with the execute bit of `bin/ospec` kept, and `__OSPEC_RUNTIME_DIR__/bin/ospec` MUST render to `<dir>/bin/ospec.cmd` for a host on Windows (an install on win32, or a WSL root that Antigravity reads from Windows) and to `<dir>/bin/ospec` elsewhere, in double quotes only when the path holds a space. A repository install renders the shim of the platform it runs on.

#### Scenario: A global install names its own runtime

- GIVEN `setup:copilot` runs with `--dest <root>`
- WHEN the installed `skills/idd/SKILL.md` is read
- THEN it defines `ospec` as `<root>/bin/ospec` (`<root>/bin/ospec.cmd` on Windows) as an absolute POSIX path, that shim exists beside `<root>/scripts/ospec.js`, and the generated protocol in `dist/` still holds the marker

#### Scenario: The installed runtime starts

- GIVEN `setup:opencode` or `setup:copilot` runs with `--dest <root>`
- WHEN `node "<root>/scripts/ospec.js" --help` runs from another directory, and `status --json` runs from a git repository
- THEN both exit with 0, the ownership manifest lists `schemas/foundation/knowledge-map/catalog.json`, and a reinstall prunes a schema the build no longer has

#### Scenario: The installed runtime keeps the floor of each agent

- GIVEN a `models.yaml` that ospec did not install beside the runtime `scripts/`
- WHEN `setup:opencode`, `setup:copilot`, `setup:codex` or `install:codex -- <repo>` runs
- THEN the floor of `review-trust` read from each installed runtime is `premium`, the installed `models.yaml` is the build's, and the ownership manifest of each global install lists it
- AND a global install made before, without it in the runtime or the manifest, gains it at the next install, and a reinstall from a build without it prunes it

#### Scenario: A repository install stays portable

- GIVEN `install-target github-copilot <repo>` runs
- WHEN `<repo>/skills/idd/SKILL.md` is read
- THEN it defines `ospec` as `./bin/ospec`, and `<repo>/bin/ospec` and `<repo>/scripts/ospec.js` exist

### Requirement: Installers Install SDD On Request And Keep It {#REQ-install-036}

Every target installer (`setup:claude`, `setup:vscode`, `setup:copilot`, `setup:opencode`, `setup:codex` global and `install:codex -- <destRepo>`, `setup:cursor`, `setup:antigravity`) and the repo-local `install-target` MUST accept `--with-sdd` and `--no-sdd` (`scripts/configure/sdd-package.js`) and pass the result to the build as `withSdd` (REQ-generator-025). `--with-sdd` installs the SDD package and `--no-sdd` leaves it out. With neither flag, the installer MUST keep SDD when its previous install held it, read before the build: from the ownership manifest where the target keeps one (`setup:copilot`, `setup:opencode`, `setup:cursor`, `setup:antigravity` per destination root, and global `setup:codex`), and otherwise from the `sdd-*` entries of the agents directory that install wrote (`dist/vscode/agents` for `setup:vscode`, the marketplace build's plugin `agents/` for `setup:claude`, `<destRepo>/.codex/agents` for `install:codex -- <destRepo>`, and `.opencode/agents` or `.github/agents` for `install-target`). Runtime scripts and `skills/_shared/` never count as the package, and an unreadable manifest holds nothing. When it keeps SDD without the flag, the installer MUST say so and name `--no-sdd`. Both flags together MUST be a usage error before any build. A first install without the flag installs no SDD; a reinstall with `--no-sdd` prunes it through the ownership manifest as any other file the build no longer has.

#### Scenario: A reinstall keeps SDD

- GIVEN any installer whose previous install held the SDD package
- WHEN it runs again without `--with-sdd` or `--no-sdd`
- THEN its build receives `withSdd: true`, and `false` when `--no-sdd` is given

#### Scenario: A first install is lean

- GIVEN any installer with no previous install
- WHEN it runs without flags
- THEN its build receives `withSdd: false`, and `true` with `--with-sdd`

### Requirement: Published Descriptions Lead With IDD {#REQ-install-037}

`package.json`, `.plugin.json` and `.claude-plugin/plugin.json` MUST publish one description that starts with `Impact-driven development (IDD)` and names Spec-Driven Development as the optional SDD mode. The Claude marketplace built by `scripts/configure/claude-marketplace.js` MUST copy that description from the source `.claude-plugin/plugin.json` into its plugin entry instead of keeping its own text.

#### Scenario: One description everywhere

- GIVEN the plugin manifests and `package.json`
- WHEN a release publishes them or builds the Claude marketplace
- THEN every description is the same IDD-first text, and the marketplace entry carries the source manifest's description

### Requirement: Installers Share One Output And Survive A Live Plugin Tree {#REQ-install-038}

Every target installer (`setup:claude`, `setup:vscode`, `setup:copilot`, `setup:opencode`, `setup:codex` global and `install:codex -- <destRepo>`, `setup:cursor`, `setup:antigravity`) MUST write through the reporter of `scripts/configure/install-output.js`, in Spanish: a header naming the host, one line per phase in the form `✓ [n/N] <fase> (<s> s)` (or `✗` when it fails), the Engram step as the last phase when it runs, and a final summary (`Listo · <host>` with destination, files, packages, next step and total time, or `✗ Instalación fallida · <host> (código N)`). On an interactive terminal (TTY, no `CI`, `TERM` not `dumb`) the running phase MUST show as `… [n/N] <fase>` and be rewritten in place when it ends; elsewhere each phase prints one line when it ends. The per-file lists, the validator output and the host CLI output MUST print only with `--verbose`, which the installer consumes before its own argument parser; warnings and errors always print, and a failed build always shows the validator output. The output change MUST NOT change what is installed. `configure --target` (`scripts/configure/cli.js`) keeps its own output.

A filesystem mutation that still fails with `EPERM`, `EACCES` or `EBUSY` after its retries MUST raise an error that keeps the code and names the operation, the path and the action, naming the host to close (`Cierra VS Code (o el proceso que use esa ruta) y reintenta la instalación.`). The build publication of `scripts/configure/cli.js` stays an atomic rename, except for the tree a host loads live (`dist/vscode` for `vscode`): when renaming that destination meets one of those codes, it MUST write the already validated tree in place (overwrite and prune within the managed roots, then validate the result), report `publication: "in-place"`, and leave no staging, backup or lock behind. If the in-place write also fails, the error MUST say that the destination is half updated and to run the installation again. Any other target fails with the actionable error and keeps its destination intact.

#### Scenario: Retry an interrupted configure publication

- GIVEN a regular, unshared destination lock with a matching absolute path, a positive PID and a valid start time no later than now
- WHEN the local process probe reports `ESRCH` and the recorded host, if present, matches
- THEN only one contender MAY reclaim that lock after checking its identity and contents again
- AND if the destination disappeared during publication, it MUST restore the identified original before rebuilding or stop and name the uncertain backup
- AND cleanup MUST preserve other staging trees, backups and replacement locks, including on failure

#### Scenario: Ownership remains uncertain

- GIVEN a live PID, a failed probe other than `ESRCH`, a malformed or mismatched record, or a link
- WHEN another build targets the same destination
- THEN it MUST leave the lock and the destination intact regardless of the lock's age

#### Scenario: Regenerate Codex under a Unicode path

- GIVEN a Codex build under a path containing `ñ` and an unmanaged file in that build
- WHEN the generator publishes the same target again, including on Windows
- THEN publication MUST finish atomically, preserve the unmanaged file and leave no staging, backup or lock behind

#### Scenario: VS Code holds dist/vscode open

- GIVEN `dist/vscode` cannot be renamed because VS Code or a shell has it open
- WHEN `setup:vscode` runs
- THEN the build is written in place, the summary says so, and the installation ends with code 0

#### Scenario: A locked destination without in-place publication

- GIVEN any other target whose destination rename fails with `EPERM`
- WHEN its build is published
- THEN the error names `renombrar`, the destination path and the host to close, and the destination is unchanged

#### Scenario: Seven installers, one format

- GIVEN any of the seven installers
- WHEN it runs without `--verbose`
- THEN it prints the header, one line per phase and the final summary, and no per-file list

### Requirement: The Live VS Code Tree Is Published Prepared Or Not At All {#REQ-install-039}

`setup:vscode` MUST never leave `dist/vscode`, the tree VS Code loads live, holding a build that is not fully prepared. `runConfigure` (`scripts/configure/cli.js`) MUST accept a `prepareTree(dir)` step and run it on the validated stage before publishing it, and on the destination after an in-place publication (REQ-install-038). `setup:vscode` uses that step to copy the hooks binary and to render `__OSPEC_SHARED_DIR__` and `__OSPEC_RUNTIME_DIR__` (REQ-install-034, REQ-install-035) with the paths of `dist/vscode`, so a failure in it leaves the previous `dist/vscode` unchanged and no staging, backup or lock behind. With `--dry-run`, `setup:vscode` MUST build, validate and render in a temporary directory that it removes afterwards, report the result as it does today, and leave `dist/vscode` byte for byte as it was (absent if it did not exist); the dry run copies no hooks binary. The SDD package of the previous install (REQ-install-036) is still read from `dist/vscode/agents`.

#### Scenario: Dry run leaves the live tree alone

- GIVEN `dist/vscode` holds a previous install, or does not exist
- WHEN `setup:vscode --dry-run` runs
- THEN the build is validated, the command ends with code 0, and `dist/vscode` is unchanged or still absent

#### Scenario: Preparing the build fails

- GIVEN `dist/vscode` holds a previous install
- WHEN `setup:vscode` builds and copying the hooks binary or rendering a marker fails
- THEN the installation fails and `dist/vscode` still holds the previous install, with no marker left unrendered

### Requirement: Setup Flags Work From Every Shell And Claude Dry Run Writes Nothing {#REQ-install-040}

`setup:claude --dry-run` MUST build and validate the marketplace in a temporary directory that it removes afterwards, report the result, and exit with code 0 without registering the marketplace or the plugin, without writing the router of REQ-install-045, without copying the hooks binary, without running the Engram step and without touching `dist/claude-marketplace`. PowerShell's `npm.ps1` shim consumes the `--` that separates `npm run` from the script flags, so every target (`claude`, `copilot`, `opencode`, `codex`, `vscode`, `cursor`, `antigravity`) MUST also have the fixed scripts `setup:<target>:sdd` and `setup:<target>:no-sdd`, which run the same installer with `--with-sdd` and `--no-sdd` and need no separator. The guides MUST say that `npm.cmd run setup:<target> -- <flags>` and a quoted `'--'` also work in PowerShell.

#### Scenario: Claude dry run installs nothing

- GIVEN `~/.claude/CLAUDE.md`, `~/.claude/rules/` and `dist/claude-marketplace` exist
- WHEN `setup:claude --dry-run` runs
- THEN the build is validated, the command ends with code 0, no `claude plugin` command runs, `~/.claude/CLAUDE.md`, `~/.claude/rules/` and `dist/claude-marketplace` are unchanged and no temporary directory is left

#### Scenario: Fixed SDD scripts need no separator

- GIVEN a PowerShell session where `npm run setup:codex -- --no-sdd` is rejected by npm
- WHEN `npm run setup:codex:no-sdd` runs
- THEN the Codex installer runs with `--no-sdd`

### Requirement: Codex Repository Install Carries The IDD Protocol And Its Runtime {#REQ-install-041}

`npm run install:codex -- <destRepo>` MUST let the repository follow IDD without a global install (E1.14). Besides the agents and the router, it MUST write into `<destRepo>/.agents/skills/` the `idd` protocol and the `review-trust` and `review-correction` skills it dispatches (plus `sdd-orchestrator` when the build has SDD), with the `_shared` handlers beside them, and MUST copy the runtime (`scripts/`, `schemas/`, the `bin/` shims, E1.45, and `models.yaml`, REQ-install-035) into `<destRepo>/.codex/ospec-workflow/`. The installed skills MUST name `_shared` as `.agents/skills/_shared` and the CLI as `.codex/ospec-workflow/bin/ospec` (`ospec.cmd` on Windows), relative to the repository root where the protocol runs `ospec`, and MUST keep no install marker. The runtime directory belongs to the install: a later install MUST remove the files the build no longer has. Every destination MUST pass the managed-path checks before anything is written, and `--dry-run` MUST write nothing. `ospec doctor` MUST report `codex-repo` as `ok` only when the runtime the repository's `idd` protocol names exists, and as `warn` with the reinstall command otherwise.

#### Scenario: A repository-only Codex install runs ospec next

- GIVEN a repository with no global Codex install
- WHEN `npm run install:codex -- <repo>` runs and the command the `idd` skill names, `.codex/ospec-workflow/bin/ospec next --json`, runs from the repository root
- THEN it exits with 0 and returns the `open-change` step
- AND `ospec doctor` reports `codex-repo` as `ok`

### Requirement: A Stale Hooks Binary Stays Out Of Trees With A Node Fallback {#REQ-install-042}

A hooks binary older than the Go sources that the installer cannot rebuild (section 4.5, E1.22) runs logic the hooks no longer have, ahead of the Node hooks that do. `copyBinaryToTree` MUST leave it out of the tree of every target whose hooks go through `ospec-hooks-launch.js` (Claude, VS Code, GitHub Copilot, Cursor and Antigravity), so they run on Node, even where the target requires the binary (`required: true`, which still fails when there is no binary at all). OpenCode MUST also omit stale binaries and warn. Only that warning is written: the one for a missing binary is not. A repository install (`install-target`) merges its tree into the repository, so when the tree ships no binary it MUST delete the `ospec-hooks` binary an earlier install left at the same path (`scripts/hooks/ospec-hooks[.exe]`, or `release/dist/ospec-hooks[.exe]` for OpenCode), and nothing else, inside the transactional sync, so a rollback restores it. `--dry-run` MUST list the deletion and delete nothing. The global installers already prune it through their ownership manifest.

#### Scenario: A repository install without Go drops the stale binary

- GIVEN a stale source binary, no `go`, and `<repo>/scripts/hooks/ospec-hooks` from an earlier install
- WHEN `install-target github-copilot <repo>` runs
- THEN the generated tree MUST hold no binary, `<repo>/scripts/hooks/ospec-hooks` MUST not exist and every other file in `<repo>/scripts/hooks/` MUST stay
- AND with `--dry-run` the output MUST name `scripts/hooks/ospec-hooks` as a deletion and the file MUST stay

#### Scenario: OpenCode excludes the stale binary

- GIVEN a stale source binary and no `go`
- WHEN `copyBinaryToTree` runs for `opencode`
- THEN the tree MUST omit `release/dist/ospec-hooks` AND the warning MUST name the Node fallback

### Requirement: The Claude Code Router Is A Rules File That `ospec router` Manages {#REQ-install-045}

A Claude Code plugin cannot carry always-on text, and installing it from the marketplace (`claude plugin marketplace add ...#release`) runs no installer, so the router of `global-instructions/CLAUDE.md` (REQ-generator-022) MUST reach the user through `scripts/lib/claude-router.js`, which `setup:claude`, the `ospec router` command, `ospec doctor` (read-only, REQ-idd-019) and the SessionStart launcher (REQ-hooks-032) share. The Claude Code configuration directory is `CLAUDE_CONFIG_DIR` when set, else `~/.claude`.

- **Where.** The user router MUST be `<config>/rules/ospec-workflow.md`, which Claude Code loads at every session start as user memory, beside `<config>/CLAUDE.md`; its content is the plugin's router, byte for byte with LF endings. Its state (the user's "no", the version and SHA-256 of what ospec wrote, and the SHA-256 of the plugin router whose notice about the rules file was given, REQ-hooks-032) MUST live in `<config>/plugins/data/ospec-workflow-ospec-tools/router.json`, the plugin data directory that Claude Code removes with the plugin; a corrupt state reads as none. The team router MUST be `<root>/.claude/rules/ospec-workflow.md`.
- **Published routers.** `scripts/lib/claude-router.js` MUST list the SHA-256 of every router the plugin has published (its text as the plugin reads it: LF endings, trimmed, one final newline) with the first version that published it, and a test MUST fail while the router the tree builds is missing from that list (E1.132). A user rules file holding one of them, other than the plugin's own, is `outdated` even with no state, so the session start refreshes it and `install`, `off` and `remove` treat it as ospec's.
- **`ospec router install [--scope user|project] [--force]`** MUST write the router of the plugin the CLI belongs to (`OSPEC_PLUGIN_ROOT` names another). A tree without `global-instructions/CLAUDE.md`, such as a checkout, MUST be refused with `router-source-missing`, pointing to `npm run setup:claude`. The user scope MUST also take out a block that earlier releases wrote in `<config>/CLAUDE.md`, keeping the user's text and deleting a file left empty, and MUST refuse a begin marker without its end marker (`router-block-broken`) before writing anything. The project scope MUST write the team router and, in `<root>/.claude/settings.json`, keep every other key, declare the `ospec-tools` marketplace under `extraKnownMarketplaces` unless one is declared already, and set `enabledPlugins["ospec-workflow@ospec-tools"]` to `true`. The marketplace source MUST be the user's registered `ospec-tools` source when it is `github`, `git` or `url`, without `headers` or `headersHelper`, and with the password, an http(s) user and the query string taken out of its URL, and the public `{ "source": "git", "url": "https://github.com/snakeblack/ospec-workflow.git", "ref": "release" }` when it is local. A settings file that is not a JSON object with object `extraKnownMarketplaces` and `enabledPlugins` MUST be refused with `settings-invalid` before anything is written.
- **Edits are the user's.** A user rules file that is neither the installed router nor what ospec wrote or published, and a team router that differs from the installed one, MUST be refused with `router-modified` by `install`, `off` and `remove` unless `--force` is given.
- **`ospec router off [--force]`** MUST take out the user router and the old block and record the "no"; **`ospec router remove [--scope user|project] [--force]`** MUST take them out and delete the state, so the notice comes back while the plugin stays. Removing the team router MUST leave `.claude/settings.json` as it is. **`ospec router status`** MUST report the source, the user scope (`absent`, `current`, `outdated`, `modified`), an old block, the "no", and the team router and settings of `--root`. `--json` prints each result; refusals exit 1 and usage errors 2.
- **`setup:claude`** MUST install the user router after the plugin, and `--no-router` MUST run `off`. A router the user edited MUST be reported as a warning without failing the install.

#### Scenario: Marketplace install gets the router from the CLI

- GIVEN the plugin installed from the marketplace and no router
- WHEN the user runs `! ospec router install` in a Claude Code session
- THEN `~/.claude/rules/ospec-workflow.md` holds the plugin's router and the state records its version and hash

#### Scenario: Old block migrates

- GIVEN `~/.claude/CLAUDE.md` holds the user's text and a router block from an earlier `setup:claude`
- WHEN `ospec router install` or `setup:claude` runs
- THEN the rules file holds the router and `CLAUDE.md` holds only the user's text

#### Scenario: Team router

- GIVEN a repository whose `.claude/settings.json` has its own permissions and the user's marketplace is a local checkout
- WHEN `ospec router install --scope project` runs there
- THEN `.claude/rules/ospec-workflow.md` holds the router, the permissions stay, the marketplace is the public release branch and the plugin is enabled

#### Scenario: Hand edits survive

- GIVEN a user rules file edited by hand
- WHEN `ospec router install` runs without `--force`
- THEN it exits 1 with `router-modified` and the file is unchanged

### Requirement: OpenCode Global And Project Discovery, V2 Config And Config Dir Precedence {#REQ-install-047}

OpenCode resolves relative `instructions` globs against the active project workspace rather than its global config directory, discovers project-local skills under `.opencode/skills/` (not root `skills/`), prefers `opencode.jsonc` when present alongside `opencode.json`, enforces the V2 `mcp.servers.<name>` schema (without `enabled`), and resolves its global config directory via `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` (when absolute) > `~/.config/opencode`.

- **Shared directory resolution (`scripts/lib/opencode-config.js`)**: `install-global-opencode.js` (unless `--dest` is given), `ospec-doctor-hosts.js`, `engram-detect.js`, and `install-target.js` (`warnGlobalPluginShadow`) MUST resolve the global OpenCode directory with the precedence `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` (absolute only) > `~/.config/opencode`.
- **Global rules (`setup:opencode`)**: `install-global-opencode.js` MUST write the generated global rules (`no-model-attribution` and `ospec-router`) into a marked block of `<configDir>/AGENTS.md` via `opencode-router.js` with rollback unless turned off, stop copying global `instructions/*.md` (so upgrades prune stale `instructions/` entries from the prior manifest while never pruning `AGENTS.md`, `opencode.json`, or `opencode.jsonc`), strip the broken relative `"instructions/*.md"` entry from `opencode.json(c)` (and from sibling `opencode.json` when `opencode.jsonc` is primary) while preserving every user instruction entry, and remap `.opencode/skills/` into `<configDir>/skills/`.
- **V2 MCP & JSONC merge**: both `setup:opencode` and `install-target opencode` MUST edit `opencode.jsonc` via `mergeProjectJsonc` when it exists (else `opencode.json`), preserve `$schema` and unrelated user keys, merge MCP entries in V2 format under `mcp.servers.<name>` (omitting `enabled`, keeping `disabled: true` only when disabled), and migrate pre-existing V1 `mcp.<name>` entries into `mcp.servers` so schemas are never mixed. `engram-detect.js` and `mcp-prereqs.js` MUST recognize both V1 and V2 MCP shapes.
- **Safe updates** in both modes MUST preserve the UTF-8 BOM, JSONC comments and CRLF, skip identical config writes and use `publishSettings` for atomic replacement. Before replacing an existing file, save its original bytes in a private, exclusively created, dated backup under `~/.cache/ospec-workflow/` outside the target. Failure to back up MUST leave the original intact. Diagnostics MUST omit config values.
- **MCP ownership** requires a matching filename, server name and definition digest in the installation manifest and, for projects, in the external receipt. Installers MUST update or retire only unchanged owned servers, preserve others and warn on collisions. A legacy manifest without digests grants no ownership. The exact legacy global V1 MarkItDown default migrates from a4 to a7 without granting ownership. Keep customized and project definitions.

#### Scenario: Global OpenCode router and uninstall

- GIVEN a global setup, `ospec router status --target opencode` MUST report the block, `off` MUST persist across setup, `remove` MUST clear that preference and remove the block, and `install` MUST restore it.
- WHEN `npm run uninstall:opencode` runs from source it MUST verify file hashes against the external receipt, preserve modified files, unrelated text and user MCPs, and refuse legacy inventories without hashes, ambiguous markers or unsafe paths before deletion.

#### Scenario: Global upgrade replaces broken instructions glob with AGENTS.md block

- GIVEN a prior OpenCode global install with `instructions/*.md` in `opencode.json`, files under `instructions/`, a user instruction `"docs/custom.md"`, and V1 `mcp.mytool` with `enabled: false`
- WHEN `setup:opencode` runs
- THEN `<configDir>/AGENTS.md` MUST contain the marked router block with both `ospec-router` and `no-model-attribution`
- AND `opencode.json` MUST NOT list `"instructions/*.md"`, MUST keep `"docs/custom.md"`, and MUST hold `mcp.servers.mytool` with `disabled: true` and no `enabled` key
- AND prior `instructions/*.md` files listed in the manifest MUST be pruned

#### Scenario: Project install preserves opencode.jsonc and exposes .opencode/skills

- GIVEN a destination repository containing `opencode.jsonc` with comments, user settings, and a V1 MCP entry
- WHEN `install:opencode -- <repo>` runs
- THEN skills MUST be installed under `<repo>/.opencode/skills/` and NOT under `<repo>/skills/`
- AND `<repo>/opencode.jsonc` MUST be updated in place with user settings preserved, V1 MCP entries migrated to `mcp.servers`, and `.opencode/instructions/*.md` added without duplicates
- AND `<repo>/opencode.json` MUST NOT be created alongside `opencode.jsonc`

### Requirement: The Claude Code Mod Is An Optional Second Plugin {#REQ-install-048}

`ospec-workflow-mod` (E1.80) MUST be a second plugin of the `ospec-tools` marketplace, built from `mods/claude/ospec-workflow-mod/` and loaded only by Claude Code 2.1.286 or later, the first that loads a plugin's `modules` by default. No other target, installer or check of ospec MUST depend on it, and `setup:claude` MUST NOT install it: the user installs it with `claude plugin install ospec-workflow-mod@ospec-tools`, which also installs `ospec-workflow` through its dependency.

- **Source**: `hooks/hooks.json` MUST hold an empty `hooks` record beside `modules: ["./register.ts"]`, since Claude Code 2.1.200 to 2.1.240 refuse a hooks file without that record and mark the plugin `hook-load-failed`, while with it they load the plugin and ignore `modules`. Its `.claude-plugin/plugin.json` MUST NOT state a version, so the release bumps no file of its own, and MUST name `types/index.d.ts` under `types`: the contract that declares the session state the module keeps (`ospec-workflow-mod.band`), without which `claude plugin validate` refuses the module.
- **Build**: `buildClaudeMarketplace` MUST copy the source to `plugins/ospec-workflow-mod/` without `tests/` and without the `.claude-plugin/types/` that Claude Code writes beside a mod it loads from a folder, add the source's `LICENSE` and `NOTICE` as for the main plugin, give its manifest the main manifest's `version` and `dependencies: [<pluginName>]`, and list it after the main plugin with its manifest's description. A source without the mod MUST build the marketplace with the main plugin alone.
- **Module**: on `session.start`, `register.ts` MUST set `OSPEC_CLAUDE_MOD` to the `version` of its own manifest, or to `unknown` when that cannot be read, so every process the session starts after it carries the variable. It MUST make no network call; ospec works the same without the variable, and `ospec doctor` reports it as `claude-mod` (REQ-idd-019).
- **Band** (E1.81): the module MUST read `ospec status --json` from the `ospec` of the PATH and, when that one cannot run, by `node <root>/scripts/ospec.js` from the `ospec-workflow` plugin whose `plugin.register` it heard admitted (`allow` from the hooks beneath it), keeping that root in the session's state, and never from a registration they refused, which clears the root kept before; before each such run it MUST read the engine's list of plugins (`$.state.get({ plugin: 'engine', key: 'plugins' })`), which holds the final verdict of every `plugin.register` hook, and run only while that list holds `ospec-workflow` with state `enabled`, not when the list is undefined, lacks it, gives it another state or the read is refused, keeping the root for a later read (the list names no folder, so a copy of `ospec-workflow` from another folder that a judge above the mod admits without calling `next(e)` is not told apart from the one kept). It MUST NOT run that `node` when the root holds a character `cmd.exe` reads again when a batch file forwards `%*` (`&`, `|`, `<`, `>`, `^`, `%`, `"`, `!`, `(` or `)`) or a control character (`\p{Cc}`, tab and line break included), on any platform, since the root is one of its arguments and the `node` of the PATH may be such a batch file (a shim of a version manager): the error of the `ospec` of the PATH stands, as without a root, and the root stays kept; spaces, letters with a tilde and backslashes pass. Its `plugin.register` hook MUST pass every plugin on as it came and return the verdict it got. Each run has a limit of 10 seconds. It MUST read when the session starts, after each Bash call (of the main thread or of a subagent) whose command runs `ospec`, `bin/ospec`, `ospec.cmd` or `scripts/ospec.js`, and when a turn completes, one read at a time, without the hook that asks waiting for it but after such a Bash call in a session with a surface to ask on (**Dialog**). Above the prompt (`AbovePrompt`) it MUST draw one row per open change, by id, up to three and then `+N more`: `ospec · <change> · risk <level> · pending <obligations> · gate <gates> · failing <checks>`, each part left out when empty, truncated at the band's width, and a change id, level, obligation, gate or check that is not made of ASCII letters, digits, `_` and `-` alone (a C0 or C1 control character, a bidi mark) left out of the row and of every notice; and nothing when no change is open, while a survey holds the band, or when no `ospec` runs, one outlasts the limit or answers what is not a status with `ok: true`. A gate that opens on a change and a check that starts failing (`failing_checks`, REQ-idd-011) between two readable statuses MUST give one notice each, `ospec: gate <gate> open on <change>` and `ospec: check <check> failed on <change>`, through `$.ui.notify` or, when it is not sent or is refused, `$.ui.toast`, up to four for one status and, past four, three and then one `ospec: <n> more gates opened or checks failed` with the count of the rest; the first readable status of each load is the base and gives none. The Bash call's result MUST reach the model as the tool gave it, whatever the read does, but for the answers the dialog recorded.
- **Session pairing** (E1.174). Before asking, the mod MUST match its ephemeral public key against the key returned by a marked `status` or `next` (REQ-idd-008). The mark applies only to its own reads and write. An unpaired session leaves the gate for chat. The private key MUST stay in memory between the mod and its local signing helper. A reload starts a new pair.
- **Dialog** (E1.82) in a paired session: after a Bash call that runs `ospec` and that no hook refused, in a session with a surface to ask on (`$.session.surfaces()` not empty or, where it cannot answer, `isInteractive` true at `session.start`; none in a `-p` run), the module MUST wait for the read and, before the call's result goes back, ask on each change the call names with `--change` or, when it names none, on each change on which a gate opened since the read before it, by id, about the gate of its `pending_decision` from marked `status` (falling back to `next` on older versions), unless it is `ambiguous-intent`, once per session while that gate stays open and shows the same (E1.159): also one open when the session started, one that opened behind another and one whose questions took their options since; a change the call does not name is left alone, so one left with an open gate does not ask while another is worked on. Only the change, gate and shown text are kept in session state across reloads (E1.166). A gate is taken before it is asked, so no other call asks it, and a read that no longer lists it open forgets it, so one opened anew is asked anew. It MUST ask one `$.ui.ask` per question, with the chip `ospec <i>/<n>`, or `ospec` for one question, and never the gate's fixed question, which is in English (E1.158). On `open-facts` and `user-decision` it MUST ask one per item of `questions`, showing only that question as the agent wrote it, in the user's language, and offering its options (`pending_decision.options`, REQ-idd-018): their labels, the first marked as the recommended one with ` (recomendada)` when the `language` of Claude Code's settings (`$.settings.read({ key: 'language' })`) names Spanish (`es`, `es-*`, `Spanish`, `Español` or `Castellano`, without case or accents) and ` (Recommended)` otherwise or where the host serves no settings, with free text under Other; its `tool.call` hook on `AskUserQuestion` MUST give each option of a question it asks its why as its `description`, which `$.ui.ask` does not take, and pass every other question as it came. A question without options MUST open no dialog for its gate, give the notice `ospec: gate <gate> on <change> left for the chat: a question has no options` and give the model a context that says to give each question its options, as `ospec next` says, for the dialog to ask them, and to ask them in the chat if it does not open. On any other gate, whose resolution approves what it asks, it MUST ask one per item of `questions` for `contract-removal`, headed `ospec · <change> · <gate>`, then the gate's question and the item, and one for any other, headed the same, then the gate's question, the reason and the items `next` gives (the lines of the move of `base-moved`) and, for `abandon`, `superseded by <change>` (`sustituido por <change>` in Spanish) when `next` names a replacement. That question and its two options MUST come from a table of the module, in Spanish when the settings name it and in English otherwise, for each of `abandon`, `kind-change`, `adr-amend-or-contradict`, `irreversible-operation`, `review-limit`, `checks-changed`, `contract-removal` and `base-moved`: the first option approves what the gate asks and the second does not, each label saying what it means (on `contract-removal`, `Not a contract: stays a refactor` and `A contract: raise the kind`, or `No es contrato: sigue como refactor` and `Es contrato: subo el tipo` in Spanish), with free text under Other; a gate the table does not know MUST stay for the chat without a dialog. A gate with a control character other than a tab or a line break, a format character (bidi and zero-width marks, tags), a lone surrogate, a line or paragraph separator or any default-ignorable code point in a text the dialog would show, a label or a why included, MUST stay for the chat without a dialog. Once every question has the user's answer, the module MUST recheck the binding, pairing key and decision with `next` and, only if it gives the same gate with the same question, reason, questions, replacement and options, run `ospec record gate --change <change> --gate <gate> --resolve --source user-dialog --stdin --json` with `{"answer": <answer>, "shown": <shown>, "signature": <base64>}` on its standard input, the answer one line per question, `<question> → <label>: <why>` for an option picked, by its label with or without the mark, `<question> → <text>` for a text typed under Other and `<question> → <label>` for the option that approves an approval gate, `<question>` being the question it showed or, on `contract-removal`, the item, and `<shown>` the JSON array of the gate, question, reason (or null), questions and replacement of an abandoned change (or null) the dialog showed, followed by the options (`{question, options: [{label, why}]}` in that order of keys) only when the gate has them, as REQ-idd-008 says, so its arguments hold ids alone and no batch file on the way (`ospec.cmd` on Windows, a shim of `node`) reads the free text again, with `OSPEC_GATE_DIALOG=1` in the environment of the mod’s reads and write, never through `$.env.set`, which reaches the agent's Bash; once `ospec` takes it, the result MUST go back with a context for the model that says the user answered the gate in the dialog, with those lines, and that `ospec next` gives the next step, and the band MUST be read again. The engine's dialog may resolve without the user, so the module's own `tool.call` hook on `AskUserQuestion` MUST count an answer as the user's only when it heard the call and its result has neither `afkTimeoutMs` nor `followUp: true`, and MUST pass that result, and the model's own questions, on as they came. A closed dialog, an answer that is not the user's or is blank, a gate that changed while the dialog was open, or a record `ospec` refused or did not run MUST record nothing, give the notice `ospec: gate <gate> on <change> left for the chat: <why>` and leave the result as the tool gave it. Another answer than the option that approves an approval gate MUST record nothing either and give that notice, and the result MUST go back with a context for the model with the user's answer, saying that the gate stays open and that it takes their answer up in the chat. Answers `ospec` refused because one is a bare yes or no to a question with options (`bare-yes-no`, REQ-idd-008) MUST give that notice and a context for the model with the user's answers and the words of `ospec`, which name each such question, saying that the gate stays open and that it asks again in the chat only the questions `ospec` names. Without a surface the module MUST neither ask nor wait. ospec works the same without the dialog: the gate stays in text without the mod, in a `-p` run and in every other target.

- **Worker edits** (E1.85). For `idd-worker` and `ospec-workflow:idd-worker`,
  `agent.spawn` MUST obtain the active unit and exact `worker.paths` from
  `ospec next --change <id> --json` using the change id of the delegation.
  The session MUST bind the original assignment and working directory to the
  returned `agentId` across mod reloads and retire it on `turn.complete`.
  Before passing `Edit` or `Write` to the next hook, `tool.call` MUST verify the
  same assignment is active and the file resolves to the exact planned path.
  A new file requires a verified containing directory. Both guards MUST use
  registration-level `.catch` to deny on failure before dispatch. The main
  loop and unrelated agents retain normal permissions. REQ-hooks-039 applies
  independently and REQ-idd-034 MUST still check the tree at worker return.

- **IDD assignments** (E1.87). For the `ospec-workflow` plugin's `idd-worker`,
  `review-trust` and `review-correction`, with or without the plugin prefix,
  `agent.spawn` MUST append the change id, pending obligations, R5 paths
  and a reference to the literal request and numbered answers when available.
  It MUST preserve the entire original prompt and use `spawn_context`
  (REQ-idd-011). A request without a living document is referenced by
  `intent.request` in the change's `state.yaml`. The worker MUST receive only
  its active `worker.paths` from the assignment read. For a reviewer, the
  role and `request_digest` MUST match exactly one pending request in
  `ospec status --json`. Its complete plan is read-only context and MUST
  leave the frozen review scope intact. Other prompts MUST pass unchanged.

#### Scenario: Missing or ambiguous assignment context

- GIVEN a truncated status or two open changes matching the same request WHEN a reviewer starts THEN the original prompt MUST pass unchanged.
- GIVEN an older CLI without `spawn_context` WHEN the worker starts THEN a valid assignment MUST keep its original prompt and an unverifiable unit MUST still be denied.

#### Scenario: Two workers in one session

- GIVEN agents with distinct assignments WHEN both request the same file THEN only the one assigned that exact file MAY pass the guard.
- GIVEN a reloaded mod WHEN the CLI no longer confirms that unit or the file resolves elsewhere THEN the call MUST be denied before it writes.
- GIVEN a Bash write or a session without the mod WHEN the diff contains an unassigned file THEN the CLI MUST reject the return and retain the file and assignment.

#### Scenario: The marketplace publishes the mod with the release's version

- GIVEN a source whose `.claude-plugin/plugin.json` states version 9.8.7 and that holds the mod
- WHEN the Claude marketplace is built
- THEN `marketplace.json` MUST list `ospec-workflow` and then `ospec-workflow-mod`
- AND the published mod's manifest MUST state version 9.8.7 and depend on `ospec-workflow`
- AND the published mod MUST hold neither `tests/` nor `.claude-plugin/types/`, and MUST hold the `types/index.d.ts` its manifest names

#### Scenario: Claude Code accepts the published mod

- GIVEN the claude CLI on PATH
- WHEN `claude plugin validate --strict --json` reads the published mod and `claude plugin test` runs the mod's source
- THEN the validation MUST report no issue and the mod's tests MUST pass

#### Scenario: The dialog records the user's answer before the call's result goes back

- GIVEN a session with a surface to ask on and a Bash call that runs `ospec` and leaves `open-facts` newly open with two questions, each with two options
- WHEN the dialog shows each question alone, with its options, the first marked `(Recommended)` and each with its why as its description, and the user picks the recommended one for the first and types an answer under Other for the second
- THEN the module MUST run `ospec record gate --change <change> --gate open-facts --resolve --source user-dialog --stdin --json` with the two lines, what it showed and the session signature on its standard input with `OSPEC_GATE_DIALOG=1` in the environment of the mod’s reads and write, and the call's result MUST carry the two lines, `<question> → <label>: <why>` and `<question> → <text>`, as context
- AND a dialog closed with Esc or resolved with `afkTimeoutMs` MUST record nothing and give a notice, and in a `-p` run no dialog MUST open
- AND `Reject: do not run it` on `irreversible-operation`, whose dialog shows its question from the module's table and its reason, MUST record nothing, give a notice and give the model the user's answer, and so MUST `Es contrato: subo el tipo` on `contract-removal` in Spanish
- AND with `Español` as the language of the settings the marks MUST be `(recomendada)` and an approval's question and options Spanish, and a question without options MUST open no dialog and tell the model to give them
- AND a `bare-yes-no` refusal MUST give the model the user's answers and the words of `ospec` that name the question to ask again

#### Scenario: A gate is asked once while it stays open, wherever it opened

- GIVEN a session with a surface to ask on whose change had `open-facts` open when it started, with `user-decision` open behind it
- WHEN the first Bash call that runs `ospec` with `--change <that change>` ends
- THEN the module MUST ask `open-facts` in the dialog, and after the next call that names it, once `open-facts` is answered, `user-decision`
- AND a call that names another change, or none, MUST NOT ask a gate already open when the session started
- AND a gate the user left for the chat MUST NOT be asked again even after reloading the module while it stays open and shows the same, but once its questions take their options it MUST be asked
