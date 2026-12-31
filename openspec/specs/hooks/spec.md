# Spec: hooks

## Domain
Runtime lifecycle event hooks — registration, dispatch, and per-event handler behaviour.

## Scope
Five Claude lifecycle hooks are registered in `hooks/hooks.json` and implemented in
`scripts/hooks/`. Each hook runs as a standalone Node.js 22+ CommonJS script invoked
by the Claude host process. Hooks read a JSON payload from stdin and write a JSON
response to stdout. Support logic lives in `scripts/lib/ospec-state.js` and
`scripts/lib/artifact-store.js`.

---

## 1. Hook Registration

### 1.1 Registration file
`hooks/hooks.json` is the single source of truth for hook binding. It MUST list all
six lifecycle events under the top-level `hooks` key.

### 1.2 Registered events and scripts

| Event | Script | Timeout |
|---|---|---|
| `SessionStart` | `scripts/hooks/session-start.js` | 5 s |
| `PreToolUse` | `scripts/hooks/pre-tool-use.js` | 5 s |
| `PostToolUse` | `scripts/hooks/post-tool-use.js` (secret redaction, REQ-agent-shield-security-002) | 5 s |
| `PreCompact` | `scripts/hooks/pre-compact.js` | 5 s |
| `SubagentStop` | `scripts/hooks/subagent-stop.js` | 5 s |
| `Stop` | `scripts/hooks/stop.js` | 5 s |

The generated Claude Code PreToolUse command MUST set `onFailure: "block"` (Claude Code 2.1.295+). Cursor MUST set `failClosed: true` on the actions generated from PreToolUse. This applies in interactive and automatic sessions. A failed launch, unexpected exit or timeout blocks the call on supported hosts. If the PostToolUse child and the in-process redactor both fail, including a module load failure, the launcher MUST replace every string in the tool response with a withholding notice.

All entries are of type `"command"`. The host resolves the plugin root via the
`CLAUDE_PLUGIN_ROOT` environment variable, so the command template is
`node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/<name>.js"`.

### 1.3 Stdin / stdout contract
Every hook MUST:
- Read its input payload as UTF-8 JSON from stdin (empty stdin resolves to `{}`).
- Write exactly one UTF-8 JSON line to stdout before exiting.
- Never crash silently; errors MUST produce a valid JSON stdout line.

---

## 1.4 Domain Drift Detection Helper

`scripts/lib/ospec-state.js` MUST expose a domain-drift helper that, given a baseline domain's recorded manifest commit hash (from `openspec/specs/_baseline/manifest.md`'s Entries table) and that domain's source globs (from the manifest Domain Map), determines whether the domain has drifted since that hash.

The helper MUST:
- Compare `git diff --name-only <hash>..HEAD`, filtered by the domain's source globs; a non-empty filtered result means the domain is drifted.
- Resolve each domain's source globs by parsing the existing `sources: ...` list already present in that domain's Domain Map bullet in `openspec/specs/_baseline/manifest.md` (format: `- {domain}: {description} | sources: {glob1}, {glob2}, ...`) — split on `,` after the `sources:` marker, trim whitespace per entry. No new manifest field or schema change is required; all 7 recorded domains already carry this list.
- Exclude a domain from the drifted result when any currently active (non-terminal) OpenSpec change's declared scope already covers that domain — an active change already tracks it.
- Run all git probes inside a single shared timeout budget, mirroring the 5 s deadline pattern used by `resolveGitState` in `scripts/hooks/lib/git-state.js`.
- Fail-safe on any git failure (missing hash, empty repo, detached HEAD, missing git binary, non-zero exit): return "no drift data" for the affected domain rather than throwing. Callers (SessionStart, PreToolUse) MUST NOT crash or block on this failure.

### Scenarios

- **Domain has in-scope changes since hash — drifted**: GIVEN domain `hooks` was last recorded at commit `59fbfe8` AND `git diff --name-only 59fbfe8..HEAD` includes a file matching the `hooks` domain's source globs WHEN the drift helper evaluates `hooks` THEN it MUST report `hooks` as drifted
- **Domain has only out-of-scope changes — not drifted**: GIVEN `git diff --name-only <hash>..HEAD` returns files, none of which match the domain's source globs WHEN the drift helper evaluates the domain THEN it MUST report the domain as NOT drifted
- **Drift covered by an active change's declared scope — suppressed**: GIVEN a domain has in-scope changes since its recorded hash AND an active (non-terminal) OpenSpec change's declared file scope already covers that domain WHEN the drift helper evaluates the domain THEN it MUST NOT report the domain as drifted
- **git failure — fail-safe, no throw**: GIVEN the recorded hash no longer exists in history, OR git is not installed, OR the repository is empty/detached WHEN the drift helper evaluates any domain THEN it MUST return "no drift data" for that domain and MUST NOT throw or abort the calling hook
- **Source globs resolved from the existing manifest Domain Map — no new field required**: GIVEN `openspec/specs/_baseline/manifest.md`'s Domain Map already lists `sources: scripts/hooks/*.js, hooks/hooks.json, scripts/lib/ospec-state.js, scripts/lib/artifact-store.js, scripts/lib/workspace-atlas.js` for the `hooks` domain WHEN the drift helper resolves source globs for `hooks` THEN it MUST parse that existing `sources:` list (split on `,`, trimmed) as the domain's glob set AND it MUST NOT require any additional manifest field, file, or explicit glob-mapping to be introduced

---

## 1.5 ADDED Requirements

### Requirement: SubagentStop Per-Dispatch Phase Cost Recording {#REQ-hooks-001}

`SubagentStop` (JS and Go, with semantic and byte-parity across normalized fields) MUST append one normalized estimated-cost record per supported dispatch to `.ospec/session/{change}/phase-costs.jsonl`, after the existing Result Envelope Parse/Validate/Persist step and without altering its outcome. Supported dispatches are every `sdd-*` agent and exactly these review lifecycle agents: `review-change`, `review-trust`, `review-runtime`, `review-evolution`, `review-efficiency`, and `review-correction`. Arbitrary `review-*` names MUST be unsupported and MUST NOT write a phase-cost record.

Each new record MUST contain `phase`, `agent`, `estimated_prompt_tokens`, `estimated_artifact_tokens`, `estimated_tool_output_tokens`, `estimated_output_tokens`, `duration_ms`, `model_tier`, `status`, `relaunch`, and `ts`. Supported dispatch classification and the recorded `agent` value MUST be derived through the shared canonical agent resolution (agent-identity): the emitter MUST resolve the registered agent name — tolerating a host/plugin prefix — and MUST record the resolved canonical agent in `agent`. For `sdd-*`, `phase` MUST remain the key obtained by stripping `sdd-` from the canonical agent; for an allowlisted review agent, `phase` MUST be the exact allowlisted agent name. An `unresolved` name MUST NOT produce a phase-cost record. The four token fields and `duration_ms` MUST be non-negative integer estimates; `model_tier`, `status`, `relaunch`, and `ts` MUST retain their existing normalization and fallback semantics. New records MUST use `estimated_output_tokens`; `est_tokens` is accepted only when reading old records.

JS and Go MUST first normalize host-specific payloads into the same canonical dispatch context. For each token category, a valid non-negative integer supplied by the host MUST take precedence; when absent or invalid, the writer MUST apply the shared UTF-8 per-segment heuristic `ceil(UTF-8 byte length / 4)` to the corresponding canonical prompt, artifact, tool-output, or output segment. A missing or invalid segment MUST produce `0`. `duration_ms` MUST come from the normalized context and use `0` when absent or invalid. `model_tier` MUST be resolved from the observed model through `models.yaml`, otherwise it MUST be `"unknown"`. `status` MUST resolve in this order: valid envelope status, dispatch status fallback, then `"unknown"`.

When optional input is absent or invalid, the writer MUST preserve the complete shape using `0`, `"unknown"`, and `false` fallbacks. The hook MUST resolve the active change with its existing selection logic; append under its existing advisory lock; calculate relaunch only from prior successful records for the same `{change, phase}`; and include the artifact in the on-disk layout. This addition MUST be strictly additive and fail-safe: an error in agent resolution, review-agent classification, normalization, estimation, relaunch detection, or append MUST be caught, MUST NOT affect stdout or `continue: true`, and MUST NOT throw or exit non-zero.

(Previously: `agent` and dispatch classification used raw-name/prefix-string matching via per-site `derivePhaseKey`/`canonicalAgentPhase` logic; prefixed registered names failed recognition.)

#### Scenario: Allowlisted quality specialist is recorded identically

- GIVEN an active change and a `review-runtime` dispatch with valid normalized context
- WHEN JS and Go persist phase cost
- THEN both MUST append byte-identical records with `phase` and `agent` equal to `review-runtime`
- AND existing `sdd-design` phase-key behavior MUST remain `design`

#### Scenario: Missing optional context uses explicit fallbacks

- GIVEN an active change resolves for an allowlisted review or `sdd-*` dispatch whose token, duration, tier, status, and relaunch context is absent or invalid
- WHEN `SubagentStop` persists the phase-cost record
- THEN it MUST still write every required field with zero token/duration values, `model_tier: "unknown"`, `status: "unknown"`, and boolean `relaunch: false`
- AND the record MUST remain parseable JSON without changing the hook result

#### Scenario: A repeated dispatch is marked as a relaunch

- GIVEN `.ospec/session/add-x/phase-costs.jsonl` already contains one recorded dispatch for phase `review-correction`
- WHEN `SubagentStop` records another `review-correction` dispatch for the same active change
- THEN the new row MUST contain `relaunch: true` while retaining the complete normalized shape

#### Scenario: No active change — skip, no file created

- GIVEN no active OpenSpec change resolves in the workspace
- WHEN `SubagentStop` runs
- THEN it MUST NOT create `.ospec/session/` or write any `phase-costs.jsonl` file
- AND processing MUST continue unchanged to the existing `skill_resolution` behavior

#### Scenario: Retired 4R agent name is ignored fail-safely

- GIVEN an active change and an agent named `review-reliability`
- WHEN `SubagentStop` classifies the dispatch under the allowlist and canonical resolution
- THEN it MUST NOT append a phase-cost record
- AND it MUST continue existing envelope and skill-resolution behavior without error

#### Scenario: Arbitrary review name is ignored fail-safely

- GIVEN an active change and an agent named `review-invented`
- WHEN `SubagentStop` classifies the dispatch
- THEN it MUST NOT append a phase-cost record
- AND it MUST continue existing envelope and skill-resolution behavior without error

#### Scenario: Estimation or write failure — fail-safe, no crash

- GIVEN context normalization, agent resolution, review-agent classification, estimation, relaunch detection, or the JSONL append throws
- WHEN `SubagentStop` attempts to persist the phase-cost record
- THEN the hook MUST catch the error, MUST NOT propagate it, MUST NOT set a non-zero exit code
- AND it MUST still output `{\"continue\":true}` or the existing degraded `systemMessage`

#### Scenario: Host-prefixed sdd name is recognized and recorded canonically

- GIVEN an active change and a dispatch whose registered agent name is `plugin-host:sdd-spec`
- WHEN JS and Go resolve the name through the shared canonical resolution
- THEN both MUST append a record with `agent: "sdd-spec"` and `phase: "spec"`
- AND the row values MUST equal the values emitted today for the unprefixed name `sdd-spec` (regression guard for the previously unrecognized prefixed name)

#### Scenario: Unprefixed names remain byte-compatible (O1 attestation)

- GIVEN an unprefixed registered name that today yields specific `phase` and `agent` values
- WHEN the emitter uses canonical resolution instead of raw matching
- THEN the emitted `phase` and `agent` MUST be identical to today's values
- AND existing O1 rows and attestations MUST remain valid without migration

### Requirement: Cursor Host Adaptation In Hook Launcher {#REQ-hooks-014}

`scripts/hooks/ospec-hooks-launch.js` MUST detect a Cursor host via install-path (`.cursor` path segment), `OSPEC_TARGET=cursor` (explicit target precedence per REQ-hooks-022), Cursor env markers, Cursor-native stdin event names, or Cursor-native shapes (`command`+`sandbox` without `tool_input`, `file_path`+`content`, `subagent_type`/`subagent_id`). On Cursor hosts it MUST adapt `beforeShellExecution`/`beforeReadFile` stdin into the shared PreToolUse contract (`tool_name` + `tool_input`), set `OSPEC_TARGET` to `cursor` when unset, and normalize stdout through `normalizeCursorHookOutput`. Cursor checks a command with `preToolUse` and then `beforeShellExecution`, and a read with `preToolUse` and then `beforeReadFile`, so both hooks of one call MUST get the same `tool_name` and `tool_input`, which the key of an automatic run's approval binds (REQ-hooks-035): a command is `Shell` with `{command, cwd}`, its directory as Cursor sends it, and `preToolUse` drops the `timeout` that `beforeShellExecution` never receives; a read is `Read` with `{file_path}`. For `pre-tool-use`, Claude `permissionDecision: "ask"` MUST degrade to Cursor `permission: "allow"` with an `[ospec advisory]` user/agent message; `deny` MUST map to Cursor `permission: "deny"` with reason text; other decisions MUST allow. Session-start Cursor output MUST use `{ continue: true, user_message? }`.

#### Scenario: Cursor shell stdin is adapted for shared PreToolUse policy

- GIVEN the launcher receives Cursor `beforeShellExecution` stdin `{ command, cwd, sandbox }` without `tool_input`
- WHEN `adaptCursorHookInput("pre-tool-use", …)` runs
- THEN the forwarded payload MUST include `tool_name: "Shell"` and `tool_input` equal to `{command, cwd}` of the original

#### Scenario: Both Cursor hooks of one command get the same input

- GIVEN Cursor `preToolUse` stdin with `tool_name: "Shell"` and `tool_input` `{command: "rm -rf build", cwd: "", timeout: 30000}`, and `beforeShellExecution` stdin `{command: "rm -rf build", cwd: "", sandbox: false}`
- WHEN the launcher adapts each for `pre-tool-use`
- THEN both MUST forward `tool_name: "Shell"` and `tool_input` `{command: "rm -rf build", cwd: ""}`
- AND in a turn of an automatic run, a call approved by its key MUST pass both hooks, and the same command in another directory MUST be denied by both

#### Scenario: Cursor ask degrades to allow with advisory text

- GIVEN the underlying hook returns Claude-shaped `permissionDecision: "ask"` with a reason
- WHEN `normalizeCursorHookOutput("pre-tool-use", …)` runs on a Cursor host
- THEN stdout MUST be `{ permission: "allow", user_message, agent_message }` with both messages prefixed `[ospec advisory]`
- AND it MUST NOT emit Claude `hookSpecificOutput` or unsupported `permission: "ask"`

### Requirement: SubagentStop Phase-Aware Envelope And Spec Contract Fail-Closed {#REQ-hooks-015}

When persisting a result envelope or resolving dispatch status, `SubagentStop` (in `scripts/hooks/subagent-stop.js` and the Go mirror `internal/hooks/subagentstop.go`) MUST resolve the registered agent name through the shared canonical agent resolution authority (`agent-identity`) before deriving the state phase key or validating envelope contents.

In `persistResultEnvelope`, the hook MUST first search for a canonical fenced `json:result-envelope` block in input result fields or subagent transcripts. If no canonical fence is detected, `SubagentStop` MUST deliver raw result text or transcript content to `adaptLegacyEnvelope()`. When `adaptLegacyEnvelope()` produces a normalized candidate (or when an unversioned envelope is extracted), `SubagentStop` MUST validate the candidate with phase-aware validation, passing the canonical agent name (`{ phase }` in JS, `phase` string in Go `ValidateForPhase`). Only upon successful validation, `SubagentStop` MUST delegate the normalized payload to `PhaseCompletionReducer` for mechanical state projection into `state.yaml`.

Envelope persistence MUST derive the state phase key from the resolved canonical agent and skip persistence fail-safely when unsupported or unresolved. For an `sdd-spec` dispatch (including host-prefixed dispatches such as `plugin-host:sdd-spec`) whose envelope (canonical or legacy-adapted) claims `status: "success"` but fails phase-aware validation due to missing or invalid ambiguity signals, persistence MUST NOT proceed and `resolveDispatchStatus` MUST return `"blocked"` rather than accepting the success string. Root-transcript identity comparison (`sameFileIdentity`) MUST treat either side's `dev === 0` as a matching device when inode and size match.

(Previously: SubagentStop only processed envelopes with canonical json:result-envelope fences and bypassed adaptLegacyEnvelope on raw text or transcript fallbacks.)

#### Scenario: Invalid successful sdd-spec envelope becomes blocked status

- GIVEN SubagentStop receives an `sdd-spec` result with `status: "success"` that fails phase-aware envelope validation
- WHEN dispatch status is resolved in JS or Go
- THEN the resolved status MUST be `"blocked"`
- AND the hook MUST NOT treat the invalid success as a successful phase outcome

#### Scenario: Prefixed sdd-spec dispatch enforces fail-closed validation

- GIVEN SubagentStop receives a result with `status: "success"` that fails phase-aware validation for registered agent `plugin-host:sdd-spec`
- WHEN `resolveDispatchStatus` evaluates the dispatch in JS or Go
- THEN canonical resolution MUST resolve the agent to `sdd-spec`
- AND the resolved status MUST be `"blocked"`

#### Scenario: Valid envelope from prefixed dispatch projects state via PhaseCompletionReducer

- GIVEN an active change and a subagent result containing a valid result envelope for registered agent `plugin-host:sdd-design`
- WHEN `persistResultEnvelope` executes in JS or Go
- THEN canonical resolution MUST resolve the agent to `sdd-design` and phase key `design`
- AND `SubagentStop` MUST invoke `PhaseCompletionReducer` to project `state.yaml` and lifecycle state mechanically

#### Scenario: Unresolvable or foreign agent skips envelope persistence fail-safely

- GIVEN a subagent result payload for an unregistered or foreign agent name (e.g. `host:review-invented` or `foreign-worker`)
- WHEN `persistResultEnvelope` runs in JS or Go
- THEN canonical resolution MUST return `unresolved`
- AND envelope persistence MUST be skipped without throwing or altering hook stdout

#### Scenario: Zero device id still matches transcript identity

- GIVEN two file identity snapshots share `ino` and `size` and at least one reports `dev === 0`
- WHEN `sameFileIdentity` compares them
- THEN it MUST return true

#### Scenario: Legacy envelope without canonical fence is adapted and projected

- GIVEN a subagent result for `sdd-design` lacking a `json:result-envelope` fence but containing valid legacy prose or unversioned envelope text
- WHEN `persistResultEnvelope` executes in JS or Go
- THEN it MUST deliver the raw text or transcript to `adaptLegacyEnvelope()`
- AND pass the normalized candidate to `PhaseCompletionReducer` for mechanical state projection

#### Scenario: Legacy sdd-spec success without ambiguity signals fails closed

- GIVEN a subagent result for `sdd-spec` returning legacy prose claiming success without ambiguity signals
- WHEN `persistResultEnvelope` or `resolveDispatchStatus` runs in JS or Go
- THEN phase-aware validation MUST reject the adapted candidate
- AND `persistResultEnvelope` MUST NOT project phase completion
- AND `resolveDispatchStatus` MUST return `"blocked"`

### Requirement: Codex Token-Count Cost Observability {#REQ-hooks-016}

`SubagentStop` MUST prefer Codex `token_count` usage (`input_tokens` / `output_tokens` and related fields, validated as safe non-negative integers within a hard upper bound) from the dispatch payload or a readable Codex events transcript when normalizing phase-cost token fields. Each recorded row MAY include `cost_observability` with `reason` (`codex-token-count-observed` | `cost-fields-observed` | `cost-fields-unavailable`), `field_presence`, optional `token_count_presence`, and `host_binding_status`. When `cost_observability` is present, `appendPhaseCost` MUST attest the row with the `o1-row-v3` canonical form; otherwise existing v1/v2 attestation MUST remain. Relaunch detection MUST count only prior rows for the same phase whose `status` is `"success"`. Unsupported agents or missing active changes MUST return a fail-safe diagnostic (`status: "skipped"`) without writing a cost row.

#### Scenario: Codex token_count supplies prompt and output estimates

- GIVEN a Codex dispatch payload or transcript contains a valid `token_count` usage with `input_tokens` and `output_tokens`
- WHEN phase cost is normalized
- THEN `estimated_prompt_tokens` and `estimated_output_tokens` MUST use those values
- AND `cost_observability.reason` MUST be `codex-token-count-observed`

#### Scenario: Relaunch ignores non-success prior rows

- GIVEN `.ospec/session/{change}/phase-costs.jsonl` already has a row for the same phase with `status` other than `"success"`
- WHEN another allowlisted dispatch is recorded
- THEN `relaunch` MUST remain `false` until a prior success row exists for that phase

---

### Requirement: Fail-Safe CX0 Measurement Emission {#REQ-hooks-017}

`SubagentStop` and its durable state support MUST emit one CX0 measurement record for a supported dispatch after existing envelope and legacy phase-cost processing. In `persistContextMeasurement` (`scripts/hooks/subagent-stop.js`), the emitter MUST resolve the registered agent name through the shared canonical resolution authority (`resolveCanonicalAgent`) before deriving the phase key (`derivePhaseKey`). Supported dispatches with host/plugin prefixes (e.g. `plugin-host:sdd-apply`, `host:sdd-spec`) MUST resolve to their canonical harness agent and valid phase key, recording their context measurement. The emitter MUST normalize host observations into the versioned CX0 contract, preserve field-level source and coverage, and attach a stable fallback reason whenever collection degrades. It MUST preserve the existing hook stdout and `continue: true` behavior. CX0 collection, normalization, durable-write, or unsupported-agent skips MUST be isolated from envelope persistence, legacy phase-cost recording, dispatch outcome, authority, and routing.

(Previously: persistContextMeasurement derived the phase key from the raw agent name directly without resolveCanonicalAgent, causing host-prefixed dispatches to be skipped as unsupported-agent and omitting CX0 records.)

#### Scenario: Measurement emission succeeds without changing hook behavior

- GIVEN an active change and a supported dispatch with collectable host metadata
- WHEN `SubagentStop` completes its existing processing
- THEN it MUST persist one coverage-aware CX0 record after legacy processing
- AND its stdout and continuation behavior MUST remain unchanged

#### Scenario: Host-prefixed sdd dispatch emits CX0 context measurement

- GIVEN an active change and a dispatch whose registered agent name is `plugin-host:sdd-spec` with observable host context
- WHEN `persistContextMeasurement` executes in `SubagentStop`
- THEN it MUST canonicalize the agent to `sdd-spec` and derive phase key `spec`
- AND it MUST persist one versioned CX0 measurement record in `.ospec/session/{change}/context-measurements.jsonl` with `dimensions.phase: "spec"`
- AND the dispatch MUST NOT be skipped as `unsupported-agent`

#### Scenario: Unresolvable or foreign agent skips CX0 emission fail-safely

- GIVEN an active change and a dispatch with a foreign or unresolvable agent name (e.g. `host:unknown-worker`)
- WHEN `persistContextMeasurement` executes
- THEN canonical resolution MUST return `unresolved`
- AND the function MUST return status `skipped` with reason `unsupported-agent` without creating a CX0 record
- AND hook execution and stdout MUST proceed normally

#### Scenario: CX0 collector cannot read a host field

- GIVEN a supported dispatch whose host field is absent or malformed
- WHEN `SubagentStop` emits CX0 telemetry
- THEN it MUST mark that CX0 field unavailable with source, coverage, and reason
- AND it MUST NOT fail the hook or replace the field with an evidentiary zero

#### Scenario: CX0 durable write fails

- GIVEN CX0 record persistence raises an error
- WHEN `SubagentStop` handles the dispatch
- THEN the hook MUST continue its existing fail-safe output behavior
- AND legacy phase-cost and envelope outcomes MUST remain unaffected

### Requirement: SubagentStop Extracción de Tokens Desde Transcripciones Claude {#REQ-hooks-018}

En sesiones de Claude Code (incluidos endpoints compatibles Anthropic/GLM), `scripts/hooks/subagent-stop.js` MUST intentar extraer el uso de tokens del host (`input_tokens`, `output_tokens`, contadores de caché) desde la transcripción JSONL del subagente, `agent_transcript_path` o, cuando falta, `transcript_path` (REQ-hooks-033), para poblar la lane CX0 (REQ-hooks-017) con métricas `available` según REQ-context-measurement-007. La extracción MUST aceptar el formato de uso estándar (`cached_input_tokens`) y el formato Anthropic (`cache_read_input_tokens`, `cache_creation_input_tokens`). El escaneo SHOULD limitarse a las entradas recientes de la transcripción para acotar el I/O en archivos grandes. Esta extracción es estrictamente aditiva y fail-safe: una transcripción ausente, ilegible o corrupta MUST degradar las métricas afectadas a `unavailable` con razón `host-field-unavailable`, sin bloquear `SubagentStop`, sin alterar stdout (`continue: true`), la persistencia del envelope, la grabación de phase-cost ni el código de salida.

#### Scenario: Transcripción válida alimenta la lane CX0

- GIVEN un dispatch de `SubagentStop` en Claude Code con `transcript_path` hacia una transcripción JSONL con entradas de uso válidas
- WHEN `SubagentStop` procesa el dispatch
- THEN la lane CX0 MUST registrar `input_tokens`, `output_tokens` y `cached_input_tokens` como `available` con source `host-observed`
- AND stdout y `continue: true` MUST permanecer idénticos al comportamiento previo

#### Scenario: Formato Anthropic-compatible se acepta como fuente

- GIVEN una transcripción cuyas entradas exponen `cache_read_input_tokens` y `cache_creation_input_tokens` sin `cached_input_tokens`
- WHEN la extracción normaliza el uso
- THEN los contadores MUST normalizarse al triple canónico entrada/salida/caché (caché = suma de los campos Anthropic)
- AND las métricas CX0 derivadas MUST computarse desde ese triple

#### Scenario: Transcripción corrupta degrada fail-safe

- GIVEN un `transcript_path` inexistente, ilegible o con líneas JSON corruptas
- WHEN `SubagentStop` intenta extraer el uso
- THEN las métricas de tokens CX0 MUST quedar `unavailable` con razón `host-field-unavailable`
- AND el hook MUST continuar su comportamiento existente sin throw, sin exit code distinto de cero y sin alterar envelope ni phase-cost

### Requirement: Launcher Enruta SubagentStop a Node en Claude Code {#REQ-hooks-019}

`scripts/hooks/ospec-hooks-launch.js` MUST incluir en `resolveInvocation` una rama explícita para el subcomando `subagent-stop` bajo hosts Claude Code que retorne la invocación Node.js directa (`process.execPath` + `subagent-stop.js`), en espejo del precedente Codex, de modo que un binario nativo presente MUST NOT ensombrecer al productor Node para este evento. La detección del host Claude Code MAY apoyarse en marcadores de entorno (`CLAUDE_PLUGIN_ROOT`, `OSPEC_TARGET=claude`). Los demás subcomandos y hosts MUST conservar el enrutamiento existente (binario primero, fallback Node).

#### Scenario: subagent-stop con binario presente se ejecuta vía Node

- GIVEN un host Claude Code con un binario nativo presente y `ospec-hooks-launch.js subagent-stop` invocado
- WHEN `resolveInvocation` resuelve la invocación
- THEN MUST retornar el runtime Node con `subagent-stop.js`, no el binario nativo

#### Scenario: Los demás eventos conservan el enrutamiento binario

- GIVEN un host con binario nativo presente y `ospec-hooks-launch.js pre-tool-use` invocado
- WHEN `resolveInvocation` resuelve la invocación
- THEN MUST retornar el binario nativo, sin cambio de comportamiento

#### Scenario: Sin binario se mantiene el fallback Node

- GIVEN un host sin binario nativo presente
- WHEN `resolveInvocation` resuelve cualquier subcomando
- THEN MUST retornar el fallback Node existente para ese subcomando

### Requirement: SessionStart Global CX0 Skills Root y Cache-Hit Profundo {#REQ-hooks-020}

`runSessionStart` (`scripts/hooks/session-start.js`) MUST detect the global CX0
(Codex) installation layout — `OSPEC_TARGET === "codex"` AND the resolved
`pluginRoot` equals `~/.codex/ospec-workflow` — and in that case resolve the
skills root to `~/.agents/skills` instead of `<pluginRoot>/skills`, passing
`requireSkills: true` to `discoverSkills` so a broken bundle fails closed
(skill-registry REQ-skill-registry-002) instead of overwriting a working
registry. Source checkouts and generated bundles keep `<pluginRoot>/skills`
unchanged (ADR-20260905-004 treats `~/.agents/skills` as a trust boundary
equivalent to the plugin bundle).

The cache-hit predicate MUST require ALL of: `currentCache.version ===
CACHE_VERSION`, `currentCache.fingerprint === fingerprint`, AND
`isDeepStrictEqual(currentCache.skills, registry.skills)`. A cache whose
stored `skills` entries diverge from the freshly discovered entries MUST be
regenerated (`registry.status: "generated"`) even when the fingerprint
matches — repairing caches that are empty or stale despite a colliding
fingerprint hash.

#### Scenario: Instalación global CX0 usa ~/.agents/skills

- GIVEN `OSPEC_TARGET=codex` AND `pluginRoot` resolves to
  `~/.codex/ospec-workflow` with skills installed at `~/.agents/skills`
- WHEN `runSessionStart` discovers skills
- THEN discovery runs against `~/.agents/skills` with `requireSkills: true`
- AND a source checkout or generated bundle (any other pluginRoot) keeps using
  `<pluginRoot>/skills`

#### Scenario: Fingerprint coincide pero entradas difieren — regeneración

- GIVEN a version-2 cache whose `fingerprint` matches the computed fingerprint
  AND whose `skills` array is not deep-equal to the freshly discovered entries
- WHEN `runSessionStart` evaluates freshness
- THEN it MUST report `registry.status: "generated"` and rewrite the cache
- AND a cache that is version-, fingerprint-, AND entry-equal MUST still be
  reported `"reused"` without a write

### Requirement: Launcher CX0 Preserva Contexto Estructurado y Marca Errores {#REQ-hooks-021}

In `normalizeCodexHookOutput("session-start", output)`
(`scripts/hooks/ospec-hooks-launch.js`):

- When `output.status === "error"`, the launcher MUST return
  `additionalContext: "[ospec error] <message>"` (or
  `[ospec error] unknown session-start failure` when no usable message), so the
  error frame stays visible in the only channel Codex surfaces and raw
  diagnostic JSON is never leaked as context.
- On success, the launcher MUST compose `additionalContext` as the trimmed
  `systemMessage` (human-readable advisory) first, then — when the remaining
  structured fields (everything except `status` and `systemMessage`) serialize
  to a non-empty JSON object — append exactly one JSON line after a newline
  carrying those fields (notably `registry` and `capabilities`) so the
  orchestrator can still perform skill injection on Codex.
- When both are empty the launcher MUST return no `hookSpecificOutput` at all.

#### Scenario: Envelope de error con marco explícito

- GIVEN session-start returns `{"status":"error","message":"boom"}`
- WHEN the launcher normalizes it for Codex
- THEN `additionalContext` is exactly `[ospec error] boom`
- AND no raw error JSON is emitted as context

#### Scenario: Campos estructurados viajan como línea JSON

- GIVEN session-start returns `systemMessage: "advisory"` plus `registry` and
  `capabilities` objects
- WHEN the launcher normalizes it
- THEN `additionalContext` reads `advisory\n{...}` with exactly one appended
  JSON line containing those structured fields

### Requirement: OSPEC_TARGET Explícito Precede a Marcadores Heredados del Host {#REQ-hooks-022}

In `scripts/hooks/ospec-hooks-launch.js`, an explicitly set `OSPEC_TARGET`
(any non-empty value) MUST decide host detection by equality, overriding
inherited terminal/plugin markers, in all three detectors:

- `isCursorInstall` / `isCursorHost` return true only when
  `OSPEC_TARGET === "cursor"`; any other value returns false even when Cursor
  install-path or env markers are present. `VSCODE_PID` / `VSCODE_CWD` are no
  longer Cursor host markers (inherited VS Code terminal markers); only
  `CURSOR_AGENT`, `CURSOR_SESSION_ID`, and `CURSOR_HOOK` remain.
- Without `OSPEC_TARGET` and outside a Cursor install path, the hook stdin
  decides before those env markers, which a host can inherit (OSP-031): a
  payload with a string `cursor_version` or `conversation_id` is Cursor (Cursor
  sends both to its own and to third-party hooks), and one with a string
  `session_id` and a PascalCase `hook_event_name` is not. Only a payload that
  says neither falls back to the env markers and the Cursor shape checks.
- When the launcher throws after reading the stdin, its failure answer MUST
  use the same stdin for host detection and for the PostToolUse redaction
  fallback, never the env markers alone.
- `isClaudeCodeHost` returns `OSPEC_TARGET === "claude"` when the variable is
  set, taking precedence over `CLAUDE_PLUGIN_ROOT` (hosts reusing Claude plugin
  layouts, e.g. Cursor, can override).

This amends REQ-hooks-014's detection list: "Cursor/VS Code env markers" is
superseded by "Cursor env markers with explicit `OSPEC_TARGET` precedence".

#### Scenario: OSPEC_TARGET distinto de cursor desactiva detección Cursor

- GIVEN `OSPEC_TARGET=codex` AND `CURSOR_AGENT=1` inherited in the environment
- WHEN `isCursorHost` evaluates
- THEN it MUST return false — the explicit target wins over inherited markers

#### Scenario: El stdin de Claude Code gana sobre CURSOR_AGENT heredado

- GIVEN no `OSPEC_TARGET`, `CURSOR_AGENT=1` inherited in the environment, and a
  Claude Code stdin (`session_id`, `hook_event_name: "PreToolUse"`) for a Read
  of `.env`
- WHEN the launcher runs `pre-tool-use` and then `post-tool-use`
- THEN it MUST emit `hookSpecificOutput.permissionDecision: "ask"` and an
  `updatedToolOutput` with the secret redacted, and a stdin carrying
  `cursor_version` MUST still select Cursor's protocol

#### Scenario: OSPEC_TARGET=claude gana sobre CLAUDE_PLUGIN_ROOT

- GIVEN `OSPEC_TARGET=cursor` AND `CLAUDE_PLUGIN_ROOT` set
- WHEN `isClaudeCodeHost` evaluates
- THEN it MUST return false — explicit target precedence over the plugin-layout
  marker

### Requirement: Codex hooks registration format and command translation {#REQ-hooks-003}

When generating the codex target, the generator MUST emit `hooks/hooks.json` mapping
all 5 lifecycle events (`SessionStart`, `PreToolUse`, `PreCompact`, `SubagentStop`,
`Stop`) to type `"command"` with the command string replacing `${CLAUDE_PLUGIN_ROOT}`
with `$PLUGIN_ROOT` (e.g., `node "$PLUGIN_ROOT/scripts/hooks/<name>.js"`).

#### Scenario: Happy path: Codex hooks are generated matching PascalCase events and variable rewrites

- GIVEN the codex target generation is triggered
- WHEN the hooks configuration is generated
- THEN the output file `hooks/hooks.json` MUST contain all 5 lifecycle events
- AND each command string MUST have `${CLAUDE_PLUGIN_ROOT}` replaced with `$PLUGIN_ROOT`

#### Scenario: Go hooks runtime execution: The Go wrapper accepts Codex stdio payload shape and maps it safely

- GIVEN the Go hooks wrapper receives a Codex stdio payload containing standard fields
  (e.g., `session_id`, `cwd`, `transcript_path`, `tool_name`, `tool_input`)
- WHEN the wrapper is invoked for a Codex target lifecycle event
- THEN it MUST parse the payload successfully and pass it safely to the underlying hook script
- AND the wrapper MUST output a valid JSON response to stdout without blocking or crashing

### Requirement: Codex Wrapper Matcher and Hooks Generation With Cross-Platform Adapter {#REQ-hooks-004}

The generator MUST emit, for the `codex` target's published payload, a wrapper `matcher`
+ `hooks` structure in `hooks/hooks.json` covering exactly the six current Codex hook
events (`SessionStart`, `PreToolUse`, `PostToolUse`, `PreCompact`, `SubagentStop`, `Stop` —
see hooks Requirement REQ-hooks-003 for the base event/command-translation mapping). On
`PostToolUse` the launcher answers the redacted output (REQ-agent-shield-security-002)
as `{"decision": "block", "reason": "<note>\n<redacted output>"}`, since Codex replaces
the tool result with the reason and cannot rewrite it otherwise. The wrapper
MUST include a POSIX/Windows adapter so the same generated command string resolves and
executes correctly under `sh`/`bash` and under `cmd.exe`/PowerShell, and MUST propagate
the `PLUGIN_DATA` variable (the Codex analogue of `CLAUDE_PLUGIN_ROOT`-resolved payload
data) to each invoked hook script without loss or corruption. No event beyond the six
listed MUST be added by this requirement.

#### Scenario: Wrapper matcher generated for all six Codex events

- GIVEN the codex target payload is generated
- WHEN `hooks/hooks.json` is produced
- THEN each of the six events MUST carry a wrapper entry with a `matcher` and a
  `hooks` array, and no additional (seventh) event MUST be present

#### Scenario: POSIX adapter resolves and runs the wrapper

- GIVEN the generated wrapper command is invoked under a POSIX shell (`sh`/`bash`)
- WHEN the hook fires
- THEN the wrapper MUST resolve the script path and execute it without a shell-quoting
  or path-separator failure

#### Scenario: Windows adapter resolves and runs the wrapper

- GIVEN the generated wrapper command is invoked under `cmd.exe` or PowerShell
- WHEN the hook fires
- THEN the wrapper MUST resolve the script path (backslash-safe) and execute it without
  a shell-quoting or path-separator failure

#### Scenario: PLUGIN_DATA propagated intact

- GIVEN the Codex host sets `PLUGIN_DATA` before invoking a wrapped hook
- WHEN the wrapper launches the underlying hook script
- THEN the script MUST receive `PLUGIN_DATA` unmodified (no truncation, re-encoding, or
  loss of the value)

### Requirement: Codex PreToolUse Deny/Allow/Advisory Without ASK {#REQ-hooks-005}

On the `codex` target, `PreToolUse` MUST resolve every decision to exactly `deny` or
`allow`; the `ask` permission decision (baseline §3.1, §3.4) is unsupported by the
Codex host and MUST NOT be emitted. Every baseline `ask`-producing branch (AgentShield
Step 2 advisory class, Git Collaboration Guard Step 5b,
Spec Drift Advisory Step 5c, and the ASK rule table Step 6) MUST degrade to `allow` with
the original advisory text surfaced via `systemMessage` (mirroring the existing
`bypassPermissions` degradation defined in §3.4.1), rather than being omitted. DENY
(Step 5, AgentShield deny-class) MUST remain undegraded, exactly as on other targets.

#### Scenario: ASK-class rule degrades to allow with advisory

- GIVEN a command matches an ASK-class rule (e.g. dependency installation) on the codex
  target
- WHEN `PreToolUse` evaluates the call
- THEN it MUST return `allow` with the advisory text present in `systemMessage`, and
  MUST NOT return `ask`

#### Scenario: DENY still blocks on codex

- GIVEN a command matches a DENY rule (Step 5)
- WHEN `PreToolUse` evaluates the call on the codex target
- THEN it MUST return `deny`, unaffected by the ASK-removal degradation

#### Scenario: Codex target ASK degradation triggers on environment variable markers

- GIVEN the tool call runs on the codex target
- AND the environment variables `OSPEC_TARGET` is set to `"codex"` AND `OSPEC_CODEX_WRAPPER` is set to `"1"`
- WHEN `PreToolUse` evaluates a call matching an ASK-class rule (e.g. `npm install`)
- THEN it degrades the decision to `allow` and appends the warning to `systemMessage`
- AND if either environment variable is missing or has a different value, the degradation is NOT active

### Requirement: Codex SubagentStop Reads agent_transcript_path {#REQ-hooks-006}

On the `codex` target, `SubagentStop`'s existing skill-resolution extraction (baseline
§5.2) MUST additionally accept `input.agent_transcript_path` as a source for the
transcript-file fallback step, since the Codex host names this field differently. When
both fields are present, `agent_transcript_path` wins (REQ-hooks-033). JSONL-parsing
behavior (§5.2 step 3) is otherwise unchanged.

(Previously: `transcript_path` took priority when both fields were present.)

#### Scenario: Codex transcript field resolves skill_resolution

- GIVEN the subagent result payload has no direct `skill_resolution` field and no
  matching known result field, but `input.agent_transcript_path` points to a valid
  transcript JSONL file
- WHEN `SubagentStop` runs on the codex target
- THEN it MUST read and parse that file using the existing §5.2 step-3 logic

### Requirement: Codex SessionStart Context Contract {#REQ-hooks-007}

On the `codex` target, `SessionStart` MUST return the same response contract already
defined for other targets (baseline §2.1: `status`, `ospecDetected`, `registry`, and,
when applicable, `baseline.hint`, `security`, `gitCollaboration`, `specDrift`), unmodified
by target. This requirement fixes the observable contract as target-independent; it does
not introduce a codex-specific response shape.

#### Scenario: SessionStart on codex returns the standard contract

- GIVEN openspec is detected in the workspace
- WHEN `SessionStart` runs via the codex wrapper
- THEN the response MUST contain `status`, `ospecDetected: true`, and `registry`, using
  the same field names and semantics as the claude/vscode/opencode targets

## Test Contracts (Non-Normative Coverage Note)

Fixtures for REQ-hooks-005..007 MUST assert against the published codex payload (not a
hand-authored fixture), consistent with the Go/JS parity fixture pattern (baseline §8a).

---

## 2. SessionStart

**Trigger**: Claude session initialization, before any agent turn.

**Source**: `scripts/hooks/session-start.js`

### 2.1 Behaviour

Given a Claude session starts in a workspace directory,
When the hook runs,
Then it MUST:

1. Resolve the workspace from `input.cwd` if supplied; otherwise use `process.cwd()`.
2. Create an `ArtifactStore` from `openspec/config.yaml` (detecting `openspec` or
   `workspace-federated` backend).
3. Check whether openspec is initialized:
   - **openspec mode**: `openspec/config.yaml` exists.
   - **workspace-federated mode**: `openspec/workspace.yaml` exists and has at least
     one member.

Given openspec is NOT detected,
When the hook runs,
Then it MUST return:
```json
{
  "status": "ok",
  "ospecDetected": false,
  "registry": { "status": "skipped", "path": ".ospec/cache/skill-registry.cache.json" }
}
```
and MUST NOT write any file under `.ospec/`.

Given openspec IS detected,
When the hook runs,
Then it MUST:

1. Read `openspec/config.yaml` and extract the `baseline` block via `readBaselineState`.
   Errors reading baseline MUST be swallowed; a failure here MUST NOT abort session start.
2. Compute a baseline hint (see §2.2) and attach it to the result if non-null.
3. Discover all skills from the plugin root (`skills/**/*.md`, `rules/**/*.md`) using
   `discoverSkills`.
4. Compute a SHA-256 fingerprint over the fingerprint paths from step 3.
5. Read the existing cache at `.ospec/cache/skill-registry.cache.json`.
6. If the cache exists, has `version === 2`, and its `fingerprint` matches the computed
   value: report `status: "reused"` and MUST NOT rewrite the cache.
7. If the cache is absent or stale: write a new cache object (see §2.3) and report
   `status: "generated"`.
8. For `workspace-federated` mode: federate the workspace shape (members + contracts,
   sorted by `id`) into the `cache.workspace` field.
9. **AGENT SHIELD SECURITY CHECK**:
   Si la variable de entorno `DISABLE_AGENT_SHIELD=true` no está activa, el hook MUST escanear el espacio de trabajo en busca de riesgos de seguridad y adjuntar los resultados en la propiedad `security` de la respuesta JSON:
   - Verificar si archivos como `.env`, `.env.local` y `.npmrc` existen y no están incluidos en `.gitignore`.
   - Verificar si el archivo `.git/config` contiene credenciales incrustadas (patrón `https://[^:]+:[^@]+@`).
10. Return:
    ```json
    {
      "status": "ok",
      "ospecDetected": true,
      "registry": { "status": "generated|reused", "path": ".ospec/cache/skill-registry.cache.json" },
      "security": {
        "status": "warning" | "ok",
        "alerts": [
          {
            "type": "unignored-env-file" | "embedded-credentials",
            "file": ".env" | ".git/config",
            "reason": "El archivo sensible no está ignorado en Git" | "El archivo contiene credenciales en texto plano"
          }
        ]
      }
    }
    ```
    (plus `"baseline": { "hint": "..." }` when a hint is present, and `"systemMessage": "..."` containing warnings when `security.status === "warning"`).

### 2.1a Git Collaboration Advisory

After the security check (Step 9 above), the hook MUST run a git collaboration check when openspec is detected. The check evaluates TWO independent conditions: (1) whether the current branch equals the default branch, and (2) whether the working tree is dirty (`git status --porcelain` returns non-empty output). When at least one condition holds, the hook MUST include a `gitCollaboration` entry in the response JSON.

The check MUST be guarded by `DISABLE_GIT_COLLABORATION_GUARD !== "true"`; when the bypass is active, the entire check is skipped (no `gitCollaboration` key, no change to `systemMessage`).

**Response schema** (`status: "warning"` when at least one condition holds, omitted entirely when both are absent):

```json
{
  "gitCollaboration": {
    "status": "warning",
    "currentBranch": "<name>",
    "defaultBranch": "<name>",
    "dirtyTree": true,
    "message": "<human-readable advisory>"
  }
}
```

Field rules:
- `currentBranch`: always the resolved current branch name; `null` if unresolvable.
- `defaultBranch`: always the resolved default branch name; `null` if unresolvable.
- `dirtyTree`: `true` when `git status --porcelain` is non-empty; `false` when clean; **omitted if `git status` fails** (never falsely reported clean).
- `message`: content follows the same rules as the PreToolUse advisory (single message, combined if both conditions).

The advisory MUST also be appended to the existing `systemMessage` string (newline-separated) so the Claude host surfaces it to the user at session start.

When git is unavailable or any git command fails, the affected condition MUST be silently skipped; the remaining check MUST still run. The rest of SessionStart behavior (registry cache, baseline hint, security) MUST be unaffected.

#### Scenarios

- **Session on default branch, clean tree — default-branch advisory**: Given `origin/HEAD → refs/remotes/origin/main`, current branch `main`, clean working tree, When SessionStart runs, Then the response MUST include `gitCollaboration.status: "warning"` with `dirtyTree: false` AND `systemMessage` MUST mention "default branch" and "feature branch".
- **Session on feature branch, dirty tree — dirty-tree advisory**: Given current branch is `feat/my-feature` AND `git status --porcelain` returns non-empty output, When SessionStart runs, Then the response MUST include `gitCollaboration.status: "warning"` with `dirtyTree: true` AND `systemMessage` MUST mention "uncommitted changes".
- **Session on default branch AND dirty tree — combined advisory**: Given current branch is `main` (default) AND working tree is dirty, When SessionStart runs, Then the response MUST include exactly one `gitCollaboration` entry with `dirtyTree: true` AND `message` MUST mention both "default branch" and "uncommitted changes".
- **Session on feature branch, clean tree — no advisory**: Given current branch is `feat/my-feature` AND working tree is clean, When SessionStart runs, Then the response MUST NOT contain a `gitCollaboration` key AND `systemMessage` MUST NOT include any collaboration advisory text.
- **Bypass active — advisory suppressed**: Given `DISABLE_GIT_COLLABORATION_GUARD=true`, When SessionStart runs regardless of branch or working tree state, Then no `gitCollaboration` key is present in the response AND `systemMessage` is unaffected by this guard.
- **git unavailable — advisory silently omitted**: Given git is not installed or not on PATH, When SessionStart runs, Then the entire collaboration check is silently skipped AND registry cache, baseline hint, and security check behavior MUST be unaffected.
- **git status fails, branch check succeeds — partial advisory**: Given `git branch --show-current` returns `main` (= default branch) AND `git status --porcelain` exits non-zero, When SessionStart runs, Then the `gitCollaboration` entry MUST reflect the default-branch condition AND the `dirtyTree` field MUST be omitted (not falsely reported as clean).

### 2.1b Spec Drift Summary

The `SessionStart` hook MUST run the domain-drift check during its initialization sequence, after the git collaboration advisory, when openspec is detected AND `DISABLE_SPEC_DRIFT_GUARD !== "true"`. It evaluates every domain in `baseline.domains_done` that has a recorded manifest hash.

When one or more domains are drifted, the hook MUST include a `specDrift` entry in the response JSON:

```json
{
  "specDrift": {
    "status": "warning",
    "domains": [
      { "domain": "hooks", "sinceCommit": "59fbfe8", "message": "<human-readable advisory>" }
    ]
  }
}
```

and MUST append a human-readable summary line (naming the drifted domains) to `systemMessage`.

When NO domain is drifted, OR `DISABLE_SPEC_DRIFT_GUARD=true`, OR openspec is not initialized: `specDrift` MUST be entirely absent from the response (never an empty object or empty `domains` array) — mirroring the omission pattern already used by `baseline.hint` and `capabilities`.

#### Scenarios

- **Domains drifted — summary present**: GIVEN two domains report drifted from the domain-drift helper AND `DISABLE_SPEC_DRIFT_GUARD` is unset WHEN SessionStart runs THEN the response MUST include `specDrift.status: "warning"` listing both domains AND `systemMessage` MUST include a line naming both domains
- **No domain drifted — field omitted**: GIVEN the domain-drift helper reports zero drifted domains WHEN SessionStart runs THEN the response MUST NOT contain a `specDrift` key at all
- **Guard disabled — field omitted regardless of drift**: GIVEN `DISABLE_SPEC_DRIFT_GUARD=true` AND at least one domain would otherwise report drifted WHEN SessionStart runs THEN no `specDrift` key is present in the response AND no drift computation side effects (no file writes) occur
- **openspec not initialized — no drift check runs**: GIVEN `openspec/config.yaml` is absent WHEN SessionStart runs THEN the existing early-return path applies (§2.1) and the drift check MUST NOT run

### 2.2 Baseline hint logic

| `baseline.status` | `stale_domains` | Hint produced |
|---|---|---|
| `"pending"` | any | "Baseline not started. Run /sdd-baseline to seed openspec/specs/." |
| `"partial"` | any | "Baseline partial: N domain(s) pending. Run /sdd-baseline to resume." |
| `"done"` | non-empty | "Baseline done but N domain(s) stale: {list}. Run /sdd-baseline refresh to update." |
| `"done"` | empty | `null` — key omitted from result |
| config has no `baseline` block | — | `null` — key omitted from result |

### 2.3 Registry cache schema (v2)

```json
{
  "version": 2,
  "fingerprint": "sha256:<64 hex chars>",
  "generated_at": "<ISO 8601 UTC>",
  "skills": [
    {
      "id": "<skill-name>",
      "path": "skills/<name>/SKILL.md",
      "triggers": ["<trigger word>", "..."],
      "compact_rules": ["<rule text>", "..."]
    }
  ],
  "workspace": { "members": [...], "contracts": [...] }
}
```

The `workspace` key is present only in `workspace-federated` mode. In `openspec` mode it
MUST be absent.

### 2.4 Error handling
On any unhandled error the hook MUST write `{"status":"error","message":"<msg>"}` to
stdout and set `process.exitCode = 1`.

---

## 3. PreToolUse

**Trigger**: before every tool call Claude attempts to make.

**Source**: `scripts/hooks/pre-tool-use.js`

### 3.1 Behaviour

Given a tool call is about to execute,
When the hook receives `{tool_name, tool_input}`,
Then it MUST evaluate the call and, when a step objects, return:
```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "allow" | "deny" | "ask",
    "permissionDecisionReason": "<human-readable string>"
  }
}
```

When no step objects, the hook MUST make no decision: it MUST write nothing to stdout and exit 0, so the host applies its own permission mode, prompts and rules. It MUST NOT return an affirmative `allow` for a call without objection, because the host treats `allow` as an approval that skips its permission prompt (OSP-017). `allow` appears only in the bypass degradation of §3.4.1.

(Previously: a call without objection returned `permissionDecision: "allow"`, which granted in Claude Code a Write the host denies without the plugin.)

(Previously: también pedía confirmación por los tokens estimados de los ficheros que nombraba la llamada, por encima de 50,000 por llamada o de 150,000 acumulados en un cambio SDD activo: el Token Budget Advisor.)

#### Scenarios

- **Neutral call makes no decision**: GIVEN a `Write` call, a `Bash` call with `git status`, or a shell call without a command payload, with no step objecting WHEN PreToolUse evaluates THEN stdout MUST be empty AND the exit code MUST be 0, in both the Node and Go implementations.
- **Neutral call in bypass makes no decision**: GIVEN `permission_mode: bypassPermissions` AND a call without objection WHEN PreToolUse evaluates THEN stdout MUST be empty (only an `ask` is degraded to `allow`).
- **Explicit decisions keep their output**: GIVEN a DENY rule match, an ASK rule match, or an ASK degraded in bypass WHEN PreToolUse evaluates THEN stdout MUST carry `deny`, `ask` or `allow` respectively.
- **Targets keep their no-objection shape**: GIVEN the hook writes nothing WHEN the launcher normalizes the output THEN Claude-format hosts (Claude Code, VS Code, Copilot) MUST receive no output, Codex MUST receive `{}` and Cursor MUST receive `{ permission: "allow" }`.

### 3.2 Command extraction

The hook MUST extract candidate commands from `tool_input` as follows:
- If `tool_input.command` is a string: treat it as one command.
- If `tool_input.commands` is an array: treat each element that is a string or has a
  `.command` string property as a command.
- Null, undefined, non-array, and non-string elements are silently skipped.

If no commands are extracted (regardless of whether the tool is a shell tool): make no
decision (§3.1).

### 3.3 Shell tool recognition

A tool is considered a shell tool when its normalized name (non-alphanumeric chars
stripped, lower-cased) matches any of:
`runcommand`, `runinterminal`, `runterminalcommand`, `shell`, `shellcommand`, `terminal`.

Shell tool status does NOT change the allow/deny/ask outcome — it is used only for
diagnostic context in log messages. Command inspection applies to all tool types.

### 3.4 Decision rules

Evaluation MUST proceed in this order; the first match wins:

**Step 1 — BYPASS (Bypasses de Advisors).**
- Si la variable de entorno `DISABLE_AGENT_SHIELD=true` está activa: se omiten las validaciones de AgentShield descritas en el Paso 2.
- Si la variable de entorno `DISABLE_GIT_COLLABORATION_GUARD=true` está activa: se omite el Paso 5b (Git Collaboration Guard).
- Si la variable de entorno `DISABLE_SPEC_DRIFT_GUARD=true` está activa: se omite el Paso 5c (Spec Drift Advisory).

**Step 2 — AGENT SHIELD SECURITY (Protección contra Fuga de Secretos).**
Si el agente intenta leer un archivo (herramientas como `view_file` o lectura de URLs/recursos) y el archivo solicitado es sensible:
- Si es una clave privada SSH (`id_rsa`, `id_ecdsa`, `id_ed25519`), cualquier archivo `*.key`, `.git/config` o `.npmrc`, retornar `deny` con la razón: *"Acceso denegado: El archivo es una clave privada o configuración sensible del sistema y no puede ser leído por el agente."*
- Si es `.env`, `.env.*`, `secrets.json`, `credentials`, una cabecera `BEGIN … PRIVATE KEY` en el contenido leído o escrito, o archivos que contienen secretos detectados heurísticamente (como contraseñas fuertes o tokens de API usando expresiones regulares) en archivos de texto de tamaño inferior a 1MB, retornar `ask` con la razón: *"Advertencia de seguridad: Se detectó un posible archivo de entorno o secreto. ¿Está seguro de permitir su lectura?"* Un `*.pem` que solo contiene un certificado no dispara esta regla.

**Steps 3 y 4 — retirados.** El tamaño de los ficheros que nombra una llamada MUST NOT producir por sí solo decisión ni aviso: el hook no estima tokens y MUST NOT llevar un registro de tokens (`.ospec/session/<cambio>/token-events.jsonl`). Un registro que dejó una versión anterior no se lee ni se borra. AgentShield (Step 2) sigue decidiendo por nombre y por contenido; su escaneo de contenido y la denegación por el marcador de censura solo cubren ficheros de menos de 1 MB.

**Step 5 — DENY (no recovery).** Test cada comando extraído contra las reglas de denegación, leído como dice REQ-hooks-036: sin el texto que solo lleva y, aparte, cada palabra tras el `-c` de una shell.
Si algún comando coincide con una regla de denegación: retornar `deny` con la razón correspondiente.

| Pattern intent | Example |
|---|---|
| Recursive forced deletion of filesystem root | `rm -rf / --no-preserve-root`, `sudo rm -fr /`, `rm -r -f /` |
| Force-push git history | `git push --force`, `git push -f`, `git push origin +main`, `git push --force;git status`, `(git push --force)`, `git push "--force"`, `bash -c 'git push --force'` |
| Pipe download to shell | `curl ... \| bash`, `wget ... \| sudo sh` |
| Pipe download to PowerShell eval | `iwr ... \| iex`, `Invoke-RestMethod ... \| Invoke-Expression` |
| Drive-root recursive forced deletion (Windows) | `Remove-Item C:\\ -Recurse -Force` |
| Filesystem format | `mkfs.ext4 /dev/sda1` |
| Raw write to block device | `dd if=image.iso of=/dev/sda` |
| Format or clear a disk | `Clear-Disk -Number 0`, `format C:`, `Format-Volume -DriveLetter D`, `format \\?\Volume{…}`; `Clear-Disk` and `Format-Volume` deny with any arguments, in any position; `format` (or `format.com`/`format.exe`, optionally quoted or with a path, followed by whitespace, a quote, `(` or `,`) denies only as the command, with a standalone drive token or a volume GUID as its target before the next character that opens a command. It is the command when it opens the input or follows a line break, `;`, `&`, `|`, `(`, `{`, a backtick or `$x=`, after a chain of wrappers that run their operand, each optionally quoted, with a path, with the `.exe` or `.cmd` its Windows executable or shim has, or as `%ComSpec%`/`$env:ComSpec`: `sudo`, `doas`, `gsudo`, `cmd`, `start`, `Start-Process` (its valued flags such as `-WindowStyle` also after the program, and its `-ArgumentList` string or comma list, with the launched program's bare flags), `call`, `npx`, `pnpm` (whose `format` without a script falls back to the system command), `npm exec`, `yarn dlx`, `bun run`, `bunx`, `if exist`/`if defined`/`if errorlevel`/`if a==b`, `powershell`/`pwsh`, `bash`/`sh`/`zsh`/`dash`/`ksh`, `iex`/`Invoke-Expression`, `eval`, `xargs`, `command`, `builtin`, `nice`, `runas`, `timeout`, `env`, `exec`, `nohup`, `time`, `wsl` and the shell keywords `do`, `then`, `else` and `!`, with their flags, slash flags (also Git Bash's `//c`, and a value with a domain, an address, a variable or letters outside ASCII such as `/user:CORP\admin`, `/user:a@b`, `/user:%USERDOMAIN%\a` or `/user:CORP\Zoë`; a part after a `\` that names a wrapper reads as a path to it), numeric operands, `VAR=value` prefixes (also `Zoë=1`) and empty `""` titles. After whitespace, cmd's doubled quote may open the next token (`cmd /c ""C:\Windows\System32\format.com" D:"`). As an argument of another command (`rg format C:\src`, `dotnet format C:\repo`, `sudo dotnet format`, `cmd /c dotnet format`), as an option (`--output-format`), in `Format-Table` or in a signature such as `format(a: string)` it is not. In what REQ-hooks-036 leaves to read, quotes and heredoc bodies are not parsed: a separator inside quotes still opens a command, and a heredoc line counts as a command line. Launchers outside the list (for example `schtasks`, `psexec`, `wmic` or `ssh`) are not recognised, nor a quoted program path with spaces after the first wrapper, a flag value with quotes or commas, cmd's doubled quote glued to the previous token (`cmd /c""…"`), or a flag with a value inside an `-ArgumentList` string. The match stays linear in the command length |

The word a rule names whole (`/`, `--force`, `-f`, a drive root) ends at whitespace, `;`, `&`, `|`, `)` or the end of the text, and counts inside its own quotes (`rm -rf "/"`, also `git push origin "+main"`). A closing quote or a backtick alone does not end it, so a code span or a text that ends in the word (`deploy -m "no git push --force"`) does not match.

**Step 5b — GIT COLLABORATION GUARD.** Detecta estados git riesgosos durante el desarrollo y advierte al usuario antes de permitir operaciones potencialmente peligrosas. Full guard logic is specified in the `git-collaboration-guard` domain spec. The guard:
- Resolves the current branch, default branch (via `origin/HEAD`), and working tree state (via `git status --porcelain`)
- Evaluates whether the tool is a risky action: a command, read as REQ-hooks-036 says, matching `\bgit\s+commit\b` (file-write tools alone are never risky — the guard fires only at commit time, not on every edit)
- Fires when the risky action coincides with at least one of: (1) current branch = default branch, (2) working tree has uncommitted changes
- Returns exactly one `ask` response when both conditions hold (combined advisory)
- Returns `allow` if no conditions hold or the action is not risky
- Per-check fail-open: failure to resolve one condition does not suppress evaluation of others
- All three git commands share a 3 s deadline in PreToolUse, leaving time inside the 4 s launcher deadline. SessionStart keeps its 5 s budget.
- When `DISABLE_GIT_COLLABORATION_GUARD=true`, the entire guard is skipped before any git call

Advisories are in Spanish with three variants: default-branch-only, dirty-tree-only, and combined. The `permissionDecisionReason` MUST contain the current branch name, "default branch", and/or "uncommitted changes" as applicable, plus recommendations to create a feature branch or commit/stash changes.

#### Scenarios

- **DENY fires — guard not evaluated**: Given a tool call matching a DENY rule (Step 5), When PreToolUse evaluates, Then the hook returns `deny` at Step 5, AND Step 5b is never invoked.
- **DENY does not fire, guard fires on default branch**: Given no DENY match AND tool is file-write AND current branch = default branch, When PreToolUse evaluates, Then Step 5b returns `ask` with default-branch advisory.
- **DENY does not fire, guard fires on dirty working tree**: Given no DENY match AND tool is file-write AND working tree is dirty (even on a feature branch), When PreToolUse evaluates, Then Step 5b returns `ask` with dirty-tree advisory.
- **Guard silent on clean feature branch**: Given current branch ≠ default branch AND working tree is clean AND tool is file-write, When PreToolUse evaluates, Then Step 5b returns `allow` (no advisory).
- **Bypass active — guard skipped**: Given `DISABLE_GIT_COLLABORATION_GUARD=true`, When PreToolUse evaluates, Then Step 5b is skipped and evaluation proceeds to Step 6.

**Step 5c — SPEC DRIFT ADVISORY.** The `PreToolUse` decision chain MUST include a new evaluation step for the spec-drift advisory, inserted after the git collaboration guard (Step 5b) and before the existing ASK rules (Step 6).

Step 5c fires when: the command, read as REQ-hooks-036 says, matches `\bgit\s+commit\b`, AND the domain-drift helper (independently invoked by this hook, since hooks are stateless per-invocation processes — no state is shared with SessionStart) reports at least one drifted domain whose source globs overlap the staged files (`git diff --name-only --cached`), or — best-effort, when staged-file resolution fails — the command's target files. When it fires, the hook MUST return `ask` (never `deny`) with a reason string naming the drifted domain(s).

Step 1 BYPASS MUST recognize `DISABLE_SPEC_DRIFT_GUARD=true` and skip Step 5c entirely when active (existing bypass variables `DISABLE_AGENT_SHIELD` and `DISABLE_GIT_COLLABORATION_GUARD` are unaffected).

Because Step 5 (DENY) executes before Step 5c, a matching DENY rule always wins — the advisory is never reached when a command is denied.

#### Scenarios

- **Staged files overlap a drifted domain — ask fires**: GIVEN a `git commit` command AND staged files include a file matching the `hooks` domain's source globs AND the `hooks` domain is currently drifted WHEN PreToolUse evaluates the call THEN Step 5c MUST return `ask` with a reason naming `hooks`
- **No overlap — advisory does not fire**: GIVEN a `git commit` command AND staged files do not overlap any drifted domain's globs WHEN PreToolUse evaluates the call THEN Step 5c MUST NOT fire and evaluation proceeds to Step 6
- **DENY fires first — advisory never evaluated**: GIVEN a tool call matches a DENY rule (Step 5) WHEN PreToolUse evaluates the call THEN the hook returns `deny` at Step 5 AND Step 5c is never invoked
- **Bypass active — advisory skipped, no residual state**: GIVEN `DISABLE_SPEC_DRIFT_GUARD=true` WHEN PreToolUse evaluates a `git commit` command that would otherwise trigger Step 5c THEN Step 5c is skipped entirely AND no drift computation occurs and no file or state is written as a side effect

---

**Step 6 — ASK (requires user confirmation).** Test cada comando extraído, leído como en el Step 5, contra las reglas de consulta.
Si algún comando coincide con una regla de consulta: retornar `ask` con la razón correspondiente.

| Pattern intent | Example |
|---|---|
| Dependency installation | `npm install`, `pnpm add lodash`, `yarn install`, `bun install` |
| Hard git reset | `git reset --hard HEAD~1` |
| Git clean (forced) | `git clean -fd` |
| Docker Compose teardown | `docker compose down`, `docker-compose down --volumes` |
| Recursive forced deletion (non-root) | `rm -rf ./dist`, `rm -r -f ./dist` |
| Recursive permission/ownership change | `chmod -R 777 ./data`, `chown --recursive user:group .` |
| PowerShell recursive forced removal (non-drive-root) | `Remove-Item ./dist -Recurse -Force` |
| Recursive dir deletion (Windows cmd) | `rmdir /s build` |
| Force-push with lease | `git push --force-with-lease` |
| Machine restart or shutdown | `shutdown -h now`, `reboot`, `Restart-Computer` |
| Download a file and then run a shell | `curl -o /tmp/i.sh && bash /tmp/i.sh`, `wget -O /tmp/i.sh && sh /tmp/i.sh` |

**Step 7 — NO DECISION.** Ningún paso objeta: no escribir nada en stdout y salir con 0 (§3.1). En los pasos anteriores, «returns `allow`» significa que ese paso no objeta y la evaluación continúa.

**Deny beats ask**: Cuando una secuencia de comandos coincide a la vez con una regla de denegación y una de consulta (en comandos separados del array), `deny` MUST ganar.

**A critical ask beats an advisory**: un `ask` que solo avisa (el árbol sucio del Git Collaboration Guard, Spec Drift Advisory) MUST NOT cortar la cadena: si un paso posterior devuelve un `ask` crítico (reglas ASK, un commit en la rama por defecto), gana ese; si no, el hook devuelve el primer aviso.

### 3.4.1 Permission-mode degradation (bypassPermissions)

El input del hook incluye el campo común `permission_mode` (`"default"`, `"plan"`, `"acceptEdits"`, `"auto"`, `"dontAsk"`, `"bypassPermissions"`). Un `ask` devuelto por un hook tiene prioridad sobre el modo de permisos del host, por lo que sin este paso los advisories re-introducen exactamente los prompts que el usuario desactivó al elegir `bypassPermissions`.

Como post-procesamiento final de la cadena de decisión (§3.4), aplicado en un único choke point sobre el resultado ya resuelto:

- Cuando `permission_mode` es `bypassPermissions` Y la decisión resuelta es `ask`: el hook MUST degradarla a `allow`, moviendo el texto del advisory a un `systemMessage` de nivel superior con el prefijo `[ospec advisory]` y conservando `permissionDecisionReason` intacto. El aviso sigue siendo visible; deja de ser bloqueante.
- Las decisiones `deny` MUST NOT degradarse en ningún modo: son el piso de seguridad (Step 5, AgentShield deny-class, atribución en commits).
- Cuando `permission_mode` está ausente o tiene cualquier otro valor: el resultado MUST quedar intacto (compatibilidad hacia atrás con hosts que no envían el campo).
- El fallback de error de parseo (§3.5) devuelve `ask` antes de conocer `permission_mode` y queda fuera de esta degradación.
- Con la marca de un turno de una ejecución automática (`OSPEC_AUTO_SESSION`), la política de REQ-hooks-035 sustituye este paso.

Aplica de forma uniforme a todas las fuentes de `ask` de la cadena: AgentShield (Step 2), Git Collaboration Guard (Step 5b), Spec Drift Advisory (Step 5c) y reglas ASK (Step 6). Paridad Go/Node obligatoria (`scripts/hooks/pre-tool-use.js` `applyPermissionMode`, `internal/hooks/pretooluse.go` `applyPermissionMode`).

#### Scenarios

- **ASK degradado en bypass**: GIVEN `permission_mode: bypassPermissions` AND un comando que matchea una regla ASK (Step 6) WHEN PreToolUse evalúa THEN el hook devuelve `allow` AND `systemMessage` contiene la razón original del advisory.
- **DENY nunca degradado**: GIVEN `permission_mode: bypassPermissions` AND un comando que matchea una regla DENY WHEN PreToolUse evalúa THEN el hook devuelve `deny` sin `systemMessage`.
- **Modo default intacto**: GIVEN `permission_mode: default` (o ausente) AND un comando que matchea una regla ASK WHEN PreToolUse evalúa THEN el hook devuelve `ask` sin `systemMessage`.
- **Guard advisory degradado**: GIVEN `permission_mode: bypassPermissions` AND un `git commit` con árbol sucio (Step 5b) WHEN PreToolUse evalúa THEN el hook devuelve `allow` AND `systemMessage` contiene el advisory de git.

### 3.5 Error handling

En cualquier error de parseo o evaluación: retornar `ask` explicando que el hook no pudo inspeccionar la llamada, o `deny` en un turno de una ejecución automática (REQ-hooks-035). El hook MUST NOT fallar ni salir con código distinto de cero.

---

## 4. PreCompact

**Trigger**: before Claude compacts its conversation context.

**Source**: `scripts/hooks/pre-compact.js`

### 4.1 Behaviour

Given a context compaction is about to occur,
When the hook runs,
Then it MUST exit 0 and MUST NOT block compaction. Without
`OSPEC_SUMMARY_INSTRUCTIONS=1` it MUST write `{"continue":true}` to stdout
(errors include a `systemMessage` key but still set `continue: true`); with it,
it MUST write the summary instructions of REQ-hooks-037 instead.

Given no active change and no open IDD change (§4.7) exist in the workspace,
When the hook runs,
Then it MUST return `{status: "skipped", reason: "no-active-change"}` internally and
MUST NOT create any `.ospec/` files.

Given an active change exists,
When the hook runs,
Then it MUST:
1. Extract fields from the active change's `state.yaml` (see §4.2).
2. Infer the last completed artifact (see §4.3).
3. Render the session summary document (see §4.4).
4. Write (or no-op if content is unchanged) to
   `.ospec/session/{changeName}/session-summary.md`.
5. Return `{status: "written"|"fresh", change: "<name>", path: ".ospec/session/..."}`.

### 4.2 Active change selection

The hook delegates to `ArtifactStore.findActiveChanges()`, which:
- Scans `openspec/changes/*/state.yaml` (single-repo) or member workspace changes
  (federated).
- Excludes directories named `archive` and changes whose `status` field (from
  `change.status` or top-level `status`) matches: `archived`, `closed`, `complete`,
  `completed`, `done`.
- Sorts remaining changes by `state.yaml` modification time descending; ties broken
  alphabetically by directory name.
- Returns the first (most recently modified) non-terminal change.

### 4.3 YAML extraction (no external parser)

`state.yaml` is parsed by a built-in line-based extractor that handles:
- Indented key–value pairs up to two levels deep.
- Quoted and unquoted scalar values; inline comments stripped.
- YAML list items (`- value` or `- key: value`).
- Inline empty lists (`key: []`).

Fields extracted and their YAML paths (first match wins):

| Field | YAML paths tried |
|---|---|
| Change name | `change.name` → directory name fallback |
| Current phase | `change.current_phase`, `current_phase`, `phase` |
| Explicit artifact | `runtime.last_completed_artifact`, `last_completed_artifact` |
| Blockers | `blocking_questions[]` or `blockers[]` |
| Approvals | `approvals[]` (objects with `gate`/`id` and `decision`/`status`) |
| Next recommended | `next_recommended` |

### 4.4 Last completed artifact inference

If `runtime.last_completed_artifact` or `last_completed_artifact` is set in `state.yaml`:
that value is used as-is (portable path).

Otherwise, the hook scores candidate files by phase rank:

| Rank | Files |
|---|---|
| 1 | `exploration.md` |
| 2 | `proposal-lite.md`, `proposal.md` |
| 3 | `design.md`, `specs/**/spec.md` |
| 4 | `tasks.md` |
| 5 | `apply-progress.md` |
| 6 | `verify-report.md` |
| 7 | `archive-report.md` |

The hook selects the file with the highest rank that:
- Exists on disk under the active change directory.
- Has a rank strictly less than the current phase rank (i.e., is already completed).

If no candidate file exists: returns `"None"`.

### 4.5 Session summary format

```markdown
# Session Summary

## Active change
`{changeName}`

## Current phase
`{currentPhase | "unknown"}`

## Last completed artifact
`{lastCompletedArtifact}`

## Blocking decisions
- {blocker1}
- None  ← when list is empty

## Approvals
- {gate}: {decision}
- None  ← when list is empty

## Next recommended action
Run `{phase} {changeName}`.   ← or free-text from next_recommended
```

### 4.6 Idempotency
The hook MUST use an atomic write (temp file + `fs.rename`) for `session-summary.md`.
If the file already exists and content is identical: skip the write and return
`status: "fresh"`.

---

## 5. SubagentStop

**Trigger**: when a Claude subagent finishes (after each delegated turn).

**Source**: `scripts/hooks/subagent-stop.js`

### 5.0 Result Envelope Parse, Validate, and Persist

Before its existing `skill_resolution` evaluation (baseline §5.1-§5.4), `SubagentStop`
MUST attempt to extract a fenced ```` ```json:result-envelope ```` block from the
subagent's result payload, using the same field-search order already defined in §5.2:
`last_assistant_message` alone when the host passes it (REQ-hooks-033), else `result`,
`output`, `response`, `final_output`, `final_result`, `message`, `content`, then the
subagent's transcript fallback.

When the fence is present, the hook MUST validate its content against the canonical
Result Envelope Schema (skills domain, `sdd-phase-common.md` §D) using the shared,
dependency-free validator (`scripts/lib/result-envelope.js`). The validator MUST NOT
throw on malformed input; it MUST return a structured `{valid: boolean, errors: [...]}`
result.

When validation succeeds, the hook MUST resolve the active change (reusing the
`findActiveChanges` selection logic already used by PreCompact/Stop, §4.2) and the
target phase key by stripping the `sdd-` prefix from the resolved agent name (§5.2
extraction — e.g. `sdd-design` → `design`), then read-merge-update that phase's
`state.yaml` entry with the envelope's `summary` and `key_decisions` fields, per the
Phase Summary Block shape (skills domain §12).

When the fence is absent, malformed, fails schema validation, or no active change can
be resolved, the hook MUST skip persistence entirely, MUST NOT throw, and MUST proceed
unchanged to the existing `skill_resolution` behavior (§5.1-§5.4) — this step is
strictly additive and fail-safe.

When the target phase's `state.yaml` entry already carries a non-empty `summary` for
this batch (the phase agent already wrote its own Phase Summary Block), the hook MUST
NOT destructively overwrite it with conflicting content. The exact merge strategy
(atomic last-writer-wins vs. hook-writes-only-when-agent-omitted) is an open design
decision deferred to `sdd-design` for this change; this requirement only fixes the
invariant that no summary data is silently lost.

#### Scenario: Valid envelope persisted to state.yaml

- GIVEN a subagent result payload contains a valid ```` ```json:result-envelope ````
  fence with `summary: "..."` for agent `sdd-design`
- WHEN `SubagentStop` runs
- THEN it validates the fence, resolves the active change and the `design` phase key
- AND read-merge-updates `state.yaml phases.design.summary` with the envelope's summary
- AND processing continues to the existing `skill_resolution` steps afterward

#### Scenario: Missing fence — fail-safe, no persistence

- GIVEN a subagent result payload contains no ```` ```json:result-envelope ```` fence
- WHEN `SubagentStop` runs
- THEN it MUST NOT write to `state.yaml` for this step
- AND it MUST proceed to the existing `skill_resolution` extraction (§5.1) unaffected
- AND stdout MUST still contain `{"continue":true}` (or the existing degraded
  `systemMessage`) exactly as before this change

#### Scenario: Malformed fence — validation fails safely

- GIVEN a fence is present but its JSON is invalid or missing a required field
  (e.g. `status`)
- WHEN `SubagentStop` validates it
- THEN the validator MUST return `valid: false` without throwing
- AND the hook MUST skip persistence and continue with existing behavior, never
  producing a non-zero exit code or blocking the subagent's turn

#### Scenario: Agent's own summary already present — no destructive overwrite

- GIVEN `state.yaml phases.design.summary` already holds a non-empty value written
  earlier in the same batch
- WHEN `SubagentStop` attempts to persist the envelope's summary
- THEN it MUST NOT silently replace it with conflicting content in a way that loses
  information (exact resolution strategy deferred to `sdd-design`)

### 5.1 Behaviour

Given a subagent has finished,
When the hook receives its result payload,
Then it MUST extract the `skill_resolution` value from the payload (see §5.2).

Given `skill_resolution` is healthy (`"injected"`),
When the hook evaluates it,
Then it MUST return `{status: "skipped", reason: "healthy-resolution"}` and write no
file; output `{"continue":true}`.

Given `skill_resolution` is unavailable (not found in any field),
When the hook evaluates it,
Then it MUST return `{status: "skipped", reason: "resolution-unavailable"}` and write
no file; output `{"continue":true}`.

Given `skill_resolution` is degraded (`"fallback-registry"`, `"fallback-path"`, or
`"none"`),
When the hook evaluates it,
Then it MUST:
1. Build an event object:
   ```json
   {
     "timestamp": "<input.timestamp or now().toISOString()>",
     "agent": "<agent_type | agent_name | agent | agent_id | 'unknown'>",
     "skill_resolution": "<degraded value>",
     "action": "refresh-registry-next-delegation"
   }
   ```
2. Append the serialized event (one JSON line) to
   `.ospec/runtime/subagent-events.jsonl` under an advisory file lock.
3. Output `{"continue":true,"systemMessage":"Subagent skill resolution degraded; refresh the skill registry before the next delegation."}`.

### 5.2 Resolution extraction order

The hook MUST search for `skill_resolution` in this priority order:
1. `input.skill_resolution` directly (string field).
   When `input.last_assistant_message` is a string, it is then the only other source
   (REQ-hooks-033): steps 2 and 3 do not run.
2. Known result fields on `input` in order: `result`, `output`, `response`,
   `final_output`, `final_result`, `message`, `content`. Each field is searched as:
   - If the value is a string: regex match for `skill_resolution: "value"` or JSON parse
     + structured search.
   - If the value is an object/array: recursive `skill_resolution` key search
     (depth-first, reversed-values to find the last occurrence).
3. The subagent's transcript, `input.agent_transcript_path`, or `input.transcript_path`
   only when the former is absent (REQ-hooks-033): read the JSONL file, parse each line
   from the last line backward, and apply the structured search to each parsed JSON
   object.

### 5.3 Advisory append lock

Appends to `.ospec/runtime/subagent-events.jsonl` MUST use an exclusive-create lock
file (`.ospec/runtime/subagent-events.jsonl.lock`) to prevent interleaved JSONL lines
from concurrent subagent hook invocations.

Lock acquisition protocol:
- Attempt to create the lock file with `open("wx")`.
- If the lock exists: check its modification time; if older than 10 seconds (stale
  process crash), delete it and retry.
- Retry up to 100 times with 15 ms delay between attempts.
- After 100 retries still contended: proceed without the lock (best-effort) rather
  than lose the event.
- Release: close the handle and delete the lock file.

### 5.4 Error handling
Any unhandled error MUST produce `{"continue":true,"systemMessage":"SubagentStop observability failed: <msg>"}`. The hook MUST NOT exit non-zero or suppress `continue: true`.

### 4.7 Open IDD changes (E1.12)

IDD keeps its changes in `idd/<change>/state.yaml` (`idd-state/v1`, written by
the `ospec` CLI), not in `openspec/changes/`. Both hooks MUST also read the open
IDD changes: every directory under `idd/` except `archive/` whose `state.yaml`
is valid, names that directory and has `status: open`, sorted by id. The hooks
MUST read those states without writing, locking or recovering them; a state
they cannot read (missing, a directory, without permission or malformed) MUST
be skipped without failing the hook, so the SDD trace is still written; a
malformed state includes list elements that are not objects and ids or
statuses outside the `idd-state/v1` catalog, which no hook may render. The next step of each change MUST be the one
`ospec next` gives (`nextForChange` of `scripts/lib/idd-next.js`), with
`idd/config.yaml` counted as declaring checks when a top-level `checks:`
section holds at least one `name: command` line (an unreadable file declares
none), and written as one line:

| `ospec next` step | Line |
|---|---|
| `resolve-gate` | ``Resolve the `{gate}` gate with the user: `ospec next --change {id}` shows what to ask.`` |
| `declare-plan` | ``Declare the plan: `{how}`.`` |
| `configure-checks` | ``Configure the project checks before `checks-pass`: `ospec next --change {id}` proposes the command, which needs the user's approval.`` |
| `satisfy-obligation` | ``Satisfy `{obligation}` with {evidence} evidence: {how}.`` |
| `close` | ``Close it: `ospec close --change {id}`.`` |

When an active `persistent-data`, `public-contract` or `security-boundary`
derives the obligation of `satisfy-obligation`, the line MUST end with
`` If `{signal}` may be a false positive, `ospec next --change {id}` says whether the user's answer can retract it instead.``:
the hooks read no diff, and only `ospec next` says whether the answer applies
(REQ-idd-011). The Go port reads those signals from the catalog
(`answer_retractable_signals`).

Given open IDD changes,
When PreCompact runs,
Then, besides the summary of the selected SDD change (if any), it MUST write
(or leave fresh, §4.6) `.ospec/session/{id}/session-summary.md` for each one:

```markdown
# Session Summary

## Active change
`{id}` (IDD)

## Intent
{kind}: {summary}        ← or "ambiguous: {request}"

## Risk level
{passive|standard|high}  ← or "None" while the intent is ambiguous (REQ-idd-035)

## Pending obligations
- {obligation, in ospec next work order}
- None  ← when list is empty

## Open gates
- {gate, in gate order}
- None  ← when list is empty

## Next recommended action
{next step line}
```

and return the SDD result (or `{status}`, `written` when any IDD summary was
written, else `fresh`) with `idd: [{change, status, path}]`.

The Node hooks (`scripts/hooks/lib/idd-session.js`) and the Go hooks
(`internal/iddsession`) MUST write the same bytes for the golden cases of
`internal/testdata/idd-session/`.

#### Scenario: PreCompact summarizes an open IDD change

- GIVEN a workspace without `openspec/` and one open IDD change `fix-a` whose
  next step is `repro-test`
- WHEN PreCompact runs
- THEN `.ospec/session/fix-a/session-summary.md` MUST name `fix-a` (IDD), its
  risk level `standard`, its pending `repro-test` and `checks-pass`, and the
  `ospec run` step

---

## 6. Stop

**Trigger**: when a Claude session ends.

**Source**: `scripts/hooks/stop.js`

### 6.1 Behaviour

Given a Claude session is ending,
When the hook runs,
Then it MUST:
1. Resolve workspace from `input.cwd` or `process.cwd()`.
2. Find the active change using the same selection logic as PreCompact (§4.2).
3. If an active change exists: extract its name, current phase, status, and
   `next_recommended` from `state.yaml`.
4. Check whether `.ospec/session/{changeName}/session-summary.md` exists (written by
   PreCompact).
5. Render the latest-session document (see §6.2).
6. Write the document to `.ospec/session/latest.md` (always overwrite; no
   idempotency check).
7. Output `{"continue":true}` to stdout, or `{"decision":"block","reason"}` when it asks the agent to continue an open IDD change (REQ-hooks-034).

Given no active change exists when Stop fires,
When the hook renders the latest-session document,
Then all change-related fields MUST be `"None"` and next action MUST read
"Start a new session when more work is needed."

Given the session has a terminal-status change (completed, archived, etc.) but no
other active change,
When the hook evaluates active changes,
Then it MUST treat the workspace as having no active change.

### 6.2 Latest-session document format

```markdown
# Latest Session

- Ended at: `{timestamp}`
- Session: `{sessionId}`
- Active change: `{changeName | "None"}`
- Current phase: `{currentPhase | "unknown" | "None"}`
- Change status: `{status | "active" | "None"}`
- Detailed summary: `{relative path to session-summary.md | "None"}`

## Next recommended action
{formatted next action}
```

`sessionId` is resolved from `input.sessionId` or `input.session_id`; defaults to
`"unknown"`. Timestamp uses `input.timestamp` when it is a non-empty string;
any other value, such as the epoch milliseconds of GitHub Copilot's
`agentStop`, falls back to `now().toISOString()`, in the Node hook and the
native binary alike.

`Detailed summary` is set to the portable relative path of
`.ospec/session/{changeName}/session-summary.md` if that file exists; otherwise
`"None"`.

### 6.3 Error handling
On any unhandled error: output `{"continue":true,"systemMessage":"Stop hook could not write the session trace: <msg>"}`. The hook MUST NOT exit non-zero.

### 6.4 Open IDD changes (E1.12)

Without open IDD changes (§4.7), §6.1–§6.2 apply unchanged, including the
selection of one SDD change. With open IDD changes, the open changes are every
active SDD change (in §4.2 order) followed by the open IDD changes (by id):

- With exactly one open change, it MUST be the active change: its id, current
  phase `idd`, its status (`open`), its detailed summary (§6.2) and its next
  step line (§4.7) as the next recommended action.
- With several, the hook MUST NOT choose one. `Active change` MUST list every
  open change followed by `(ambiguous: {n} open changes)`, `Current phase` and
  `Change status` MUST be `multiple`, `Detailed summary` MUST be `None`, and
  the next recommended action MUST read
  `Several changes are open; choose the one to resume:` followed by one line
  per change, ``- `{name}` ({sdd|idd}): {next action}``.

The hook MUST return `activeChange` with the single change, or `null` with
`openChanges` listing them.

#### Scenario: Stop names the only open IDD change

- GIVEN a workspace without `openspec/` and one open IDD change `fix-a`
- WHEN Stop runs
- THEN `latest.md` MUST name `fix-a` as the active change, with current phase
  `idd` and the next step of `ospec next`

#### Scenario: Stop lists several open changes without choosing

- GIVEN an active SDD change `add-export` and open IDD changes `a-config`,
  `b-docs` and `c-facts`
- WHEN Stop runs
- THEN `Active change` MUST list the four, SDD first, marked ambiguous
- AND the next recommended action MUST give each one's own next step

---

## 6a. commit-msg — Traceability Trailers (git commit-msg hook, B3)

**Trigger**: `git commit`, invoked as git's native `commit-msg` hook (installed by
`scripts/setup-git-hooks.js`, outside this domain's sources).

**Source**: `scripts/hooks/commit-msg-hook.js`

This hook is distinct from the five Claude lifecycle hooks in §1–6: it is a git-native
hook receiving the commit message file path as `argv[2]`, not a Claude host hook reading
JSON from stdin.

### 6a.1 No-model-attribution check

Given a commit message,
When the hook runs,
Then it MUST scan every line against `FORBIDDEN_ATTRIBUTION_RE` and, on a match, MUST
print the offending line and remediation guidance to stderr and exit non-zero — unless
`DISABLE_OSPEC_ATTRIBUTION_CHECK=true` is set, in which case it MUST exit 0 without
scanning.

`FORBIDDEN_ATTRIBUTION_RE` (case-insensitive, identical in `commit-msg-hook.js`,
`pre-tool-use.js` and the Go hook) matches attribution, not mentions: a `*-by:` trailer
whose value names a known AI model, vendor or coding tool; a
`generated|written|created|made|built|authored|assisted|powered|produced` (or Spanish
`generado|escrito|creado|hecho|asistido|producido`, any gender and number) +
`with|by|using|con|por` phrase with such a name within the next three words; or the 🤖
emoji. Tool names sit at word boundaries.

- GIVEN `fix(claude): …`, `feat(antigravity): …` or `Co-Authored-By: <a person>` WHEN
  the hook runs THEN it MUST NOT reject the message.
- GIVEN `Co-Authored-By: Claude <noreply@anthropic.com>`, `Generated with Gemini CLI`,
  `Generado con Codex` or a 🤖 line WHEN the hook runs THEN it MUST reject the message.

The PreToolUse DENY, in `pre-tool-use.js` and the Go hook alike, MUST apply the same
pattern to every command that writes a commit message or the text of a pull request
(attribution-guard-gaps): `git commit`, `git merge`, `gh pr create|new|edit|comment|review|merge`, or
`gh pr close|reopen`, whose `-c`/`--comment` posts a PR comment.
Such a command is the program of a simple command (the words between unquoted `;`,
`&`, `|` or line breaks), found:

- after environment assignments, reserved words and groups (`if`, `then`, `elif`,
  `else`, `do`, `while`, `until`, `!`, `{`, `(`, also glued as in `(git`), with a
  leading `\` (`\git`) dropped and a backslash before a line break read as a
  continued line;
- after a wrapper (`env`, `command`, `exec`, `sudo`, `doas`, `nohup`, `time`, `timeout`,
  `nice`, `ionice`, `stdbuf`, `xargs`), whose options and values end at the first `git`,
  `gh`, shell, file reader or printer word (for `xargs`, which turns its stdin into
  arguments, only `git`, `gh` or a shell); without one, the wrapper is the program;
- before global options and the subcommand (`git -C <dir>`, `git -c <key=value>`,
  `git --no-pager`, `gh pr -R <repo>`);
- inside the script of `sh|bash|zsh|dash|ksh [options] -c <script>`, two levels deep.

A command line that only mentions such a command, wherever it sits (a word sequence
`git … commit|merge` or `gh … pr … <sub>`), still has its text checked. For a command
line that holds or mentions one, the hook MUST check:

1. the whole command text, heredoc bodies included, each quoted string and each word
   without quotes, plus the value after `=` of an `--option=value` word. Each text is
   also read as the shell or git reads it: with the `printf`, `echo -e` and `$'…'`
   escapes decoded (`\n`, `\t`, `\r`, `\xHH`, `\uHHHH`, `\UHHHHHHHH`, `\NNN`), without
   the backslashes an unquoted word drops (`Cl\aude`), and with a
   `--trailer token=value` read as `token: value`. `$'…'` follows its own quoting,
   where `\'` does not close it, and a `<<` without its delimiter line (an
   arithmetic `$((1<<2))`) hides nothing after it;
2. the file each message-file option names: `-F`, `--file`, `-t` and `--template` of
   `git commit`, `-F` and `--file` of `git merge` (git's unique abbreviations, such as
   `--fil`, included), and `-F`, `--body-file`, `-T` and `--template` of `gh pr`;
3. for a message read from stdin (`-` or `/dev/stdin`), what feeds it, read from the
   shell's directory: the files of the command's own `<` or `<>` (which win over a heredoc
   and a pipe), else the text of a heredoc or here-string, else what a pipe (`|` or
   `|&`, also broken by a line) brings. A piped file reader (`cat`, `tac`, `type`,
   `head`, `tail`, `Get-Content`) brings its operands' files and, without operands
   or with a `-` or `/dev/stdin` among them, its own stdin, followed the same way; a
   reader with nothing to read MUST be denied, since it reads the terminal. A piped `echo` or `printf` has its text in
   the command line; any other program piped in MUST be denied, since its output
   cannot be read, and so MUST a piped segment with no program. An `&` after a
   redirection (`>&`, `<&`) or before `>` (`&>`) and a `|` after `>` (`>|`) belong
   to the redirection, and a word of digits right before one is its descriptor:
   only descriptor 0 or an omitted descriptor feeds stdin for `<` and `<>`.
   A group or a `sh -c` script inherits that input, including its original directory,
   unless a command inside supplies its own input. For a parenthesized group feeding
   a pipe the hook MUST inspect the output of each pipeline in the group. Unreadable
   producers, including a brace group as producer, MUST be denied. Other readers
   of the command line are not its message.

A relative file is read from the directory git uses: the session's directory, moved
by an earlier `cd` or `pushd` of the same command line and by `git -C <dir>`; `~/` is
the home directory. When that directory cannot be told (`cd "$DIR"`, `cd -`, `popd`),
a relative file counts as unreadable. A message file that is not a readable regular
file under 1 MiB, or whose name holds an expansion (`"$BODY"`), MUST be denied
(ADR 0008), with a reason that names it and proposes `-m`, `--body`, or `-F -` or
`--body-file -` with a heredoc. That reason, and the one for a program piped in, end
saying that a text another command generates goes into a file in an earlier call,
passed then by its literal path. The file is read as it stands before the command
runs: what another segment of the same command line writes into it
(`gen > pr.md && gh pr create --body-file pr.md`) is not what the guard checks, and
the commit-msg hook and CI still check it. The recognizer is literal, not a shell
interpreter: it does not follow command substitution (`-m "$(cat f)"`), variables,
aliases or functions, `eval`, other programs' output, grouped short options
(`-aF f`) or the directory a subshell leaves behind, which the commit-msg hook and
CI still check.

- GIVEN `git commit -F - <<'EOF'` whose heredoc holds `Co-Authored-By: Claude …`, or
  `gh pr comment 12 --body "🤖 Generated with Claude Code"` WHEN PreToolUse runs THEN it
  MUST deny.
- GIVEN `git commit -F msg.txt` or `gh pr create --body-file pr.md` whose file holds
  such attribution WHEN PreToolUse runs THEN it MUST deny; a clean file MUST pass.
- GIVEN `git commit -F missing.txt` WHEN PreToolUse runs THEN it MUST deny, naming
  `missing.txt`.
- GIVEN a message fed by `(cat msg.txt; echo) |`, passed through a pipe to `sh -c`
  or read via `0<>msg.txt` WHEN PreToolUse runs THEN both implementations MUST
  deny attribution in `msg.txt` and allow a clean file.
- GIVEN `./gen.sh > pr.md && gh pr create --body-file pr.md` with no `pr.md`, or
  `./gen.sh | gh pr create --body-file -`, WHEN PreToolUse runs THEN it MUST deny,
  saying to write the file in an earlier call and pass it by its literal path; with
  a clean `pr.md` already there the first MUST pass, and with attribution in it, deny.
- GIVEN `env -i git commit -F msg.txt`, `if true; then git commit -F msg.txt; fi` or
  `bash -c 'git commit -F msg.txt'` whose file holds such attribution WHEN PreToolUse
  runs THEN it MUST deny.
- GIVEN a clean `msg.txt` in the session's directory and one with attribution in
  `sub/`, WHEN PreToolUse runs `git -C sub commit -F msg.txt` or
  `cd sub && git commit -F msg.txt` THEN it MUST deny.
- GIVEN `grep -F foo msg.txt && git commit -m "fix: x"`, or a commit message that cites
  `git commit -F missing.txt`, WHEN PreToolUse runs THEN it MUST NOT deny.

### 6a.2 Traceability trailer validation (B3)

Given an active OpenSpec change exists (resolved by scanning `openspec/changes/*` for
a `state.yaml` whose content includes `status: active`, excluding the `archive`
directory),
When the commit message does not match the exemption pattern for merge/revert/fixup/
squash commits,
Then `checkTraceabilityTrailers(message, activeChangeName)` MUST validate:
1. An `Ospec-Change: {name}` trailer is present and its value equals the active change
   name (else `status: "missing"` or `status: "mismatch"`).
2. An `Ospec-Task: N.N[, N.N...]` trailer is present (else `status: "missing-task"`).
3. Both present and matching → `status: "ok"`.

Given no active change exists, OR the commit message is exempt (merge/revert/fixup/
squash),
When the hook evaluates trailers,
Then `checkTraceabilityTrailers` MUST return `status: "ok"` without requiring any
trailer.

Given `trailerResult.status !== "ok"`,
When the hook decides enforcement,
Then it MUST read `openspec/config.yaml` for `traceability: { trailers: required }`,
as YAML (`scripts/lib/yaml-lite.js`): `trailers` counts only inside the
`traceability` section, as a block or a one-line flow mapping, quoted or not, and a
comment never declares it:
- If NOT declared (default, advisory): print an `[Advisory]`-labeled warning to stderr
  and exit 0 (never blocks the commit).
- If declared `required`: print an `[ERROR]`-labeled message to stderr and exit
  non-zero, blocking the commit.

The no-model-attribution check (§6a.1) always runs first and, on a match, exits
non-zero before the trailer check is reached — attribution is a hard floor independent
of the advisory/required traceability policy.

#### Scenarios

- **No active change — trailers not required**: GIVEN no directory under
  `openspec/changes/` has `status: active` in its `state.yaml` WHEN the commit-msg hook
  runs THEN `checkTraceabilityTrailers` returns `status: "ok"` AND the hook exits 0.
- **Active change, missing trailer, advisory mode**: GIVEN an active change `add-x` AND
  the commit message has no `Ospec-Change` trailer AND `openspec/config.yaml` does not
  declare `traceability.trailers: required` WHEN the hook runs THEN it prints an
  `[Advisory]` warning naming the missing trailer AND exits 0.
- **Active change, missing trailer, required mode**: GIVEN the same missing-trailer
  commit AND `traceability: { trailers: required }` is declared WHEN the hook runs THEN
  it prints an `[ERROR]` message AND exits non-zero, blocking the commit.
- **trailers: required in another section**: GIVEN the same missing-trailer commit AND
  `openspec/config.yaml` declares `trailers: required` only under a section other than
  `traceability`, or only in a comment, WHEN the hook runs THEN it stays advisory AND
  exits 0.
- **Trailer names the wrong change**: GIVEN an active change `add-x` AND the commit
  message trailer reads `Ospec-Change: add-y` WHEN `checkTraceabilityTrailers` runs
  THEN it returns `status: "mismatch"`.
- **Exempt commit type — no trailer required regardless of mode**: GIVEN an active
  change exists AND the commit message starts with `Merge `, `Revert `, `fixup!`, or
  `squash!` WHEN the hook runs THEN `checkTraceabilityTrailers` returns `status: "ok"`
  without requiring any trailer.
- **Attribution match wins over trailer check**: GIVEN a commit message contains both a
  forbidden attribution line AND a missing traceability trailer WHEN the hook runs THEN
  it exits non-zero on the attribution check (§6a.1) AND the trailer check is never
  reached.

---

## 7. On-disk artifact layout

All hooks resolve paths through `ArtifactStore`; no hook hardcodes `.ospec/` layout
literals directly.

| File | Owner | Write mode |
|---|---|---|
| `.ospec/cache/skill-registry.cache.json` | SessionStart | Create or overwrite (only on fingerprint miss) |
| `.ospec/session/{changeName}/session-summary.md` | PreCompact | Atomic write; no-op if unchanged |
| `.ospec/session/latest.md` | Stop | Always overwrite |
| `.ospec/runtime/subagent-events.jsonl` | SubagentStop | Append (advisory lock) |

### 7.1 Initialization guard
SessionStart and SubagentStop MUST NOT create `.ospec/` files unless openspec is
detected in the workspace. PreCompact and Stop MAY create `.ospec/` paths only when
an active change exists. If no active change is found, neither hook writes any file.

---

## 8. Support library responsibilities

| Library | Responsibilities used by hooks |
|---|---|
| `scripts/lib/ospec-state.js` | `readBaselineState`, `findActiveChanges`, `writeSessionSummary`, `appendRuntimeEvent`, `findOpenSpecRoot`, `appendPhaseCost`, `setPhaseSummary` |
| `scripts/lib/artifact-store.js` | `createArtifactStoreFromConfig`, `ARTIFACT_STORE_RELATIVE_PATHS` (canonical path constants) |
| `scripts/lib/skill-registry.js` | `discoverSkills`, `calculateFingerprint`, `readRegistryCache`, `writeRegistryCache` |
| `scripts/lib/workspace-atlas.js` | `parseAtlas`, `resolveMembers` (federated backend only) |

### 8.1 ospec-state.js Phase Cost and Summary Helpers

- `appendPhaseCost`: Appends one phase-cost estimation JSONL row to `.ospec/session/{change}/phase-costs.jsonl` under file lock, computing a row attestation SHA-256 hash. It tracks prior dispatches for the same phase to set the `relaunch` boolean and `row_index` row counter.
- `setPhaseSummary`: Surgical update helper that inserts or updates the `summary` and `key_decisions` fields under a given phase block in `state.yaml` without destructively overwriting an already non-empty summary value.

---

## 8a. Go/JS Executable Parity Contract (E1)

The Go port of the hooks (`internal/hooks/*.go`, `cmd/ospec-hooks/`) is an out-of-domain
mirror consumer: its sources are not listed in this domain's manifest globs, so this
spec documents the contract from the JS side only. The Go suite is the mirror consumer
of the same fixtures described below, for **every** hook covered by this contract — not
only `PreToolUse`.

### 8a.1 Fixture family table

| Hook | Fixture prefix | Spawned script | Fixture floor | JS Go mirror test |
|---|---|---|---|---|
| `PreToolUse` | `pre-tool-use-*.json` | `scripts/hooks/pre-tool-use.js` | 4 | `TestPreToolUse_ParityFixtures` |
| `SubagentStop` | `subagent-stop-*.json` | `scripts/hooks/subagent-stop.js` | 4 | `TestSubagentStop_ParityFixtures` |

(Previously: `SubagentStop` fixture floor was 2, covering only the valid-envelope and
malformed-envelope fixtures; the phase-cost recording step (§REQ-hooks-001) adds two
required fixtures — one covering the active-change case and one covering the
no-active-change case, as separate fixture files following the existing one-case-per-
fixture pattern — bringing the floor to 4.)

### 8a.2 Shared golden fixtures

Given `internal/testdata/parity/*.json` fixture files (each holding `description`,
`stdin`, and `expectedStdout`),
When either implementation's parity test suite runs,
Then, for each hook in the fixture family table:
- The JS suite (`scripts/hooks/parity-contract.test.js`) MUST spawn the real spawned
  script (via `child_process.spawnSync`, with all `DISABLE_*` bypass env vars stripped)
  against each of that hook's fixtures' `stdin` and assert the process exits 0.
- The JS suite MUST assert that hook's fixture set contains at least the fixture floor
  listed in the table (the set MUST NOT shrink below it).
- For every fixture EXCEPT a documented fail-open fixture, the JS suite MUST assert
  `actual === expectedStdout` byte-for-byte.
- For a documented fail-open fixture (identified for `PreToolUse` by
  `permissionDecisionReason` starting with `"The safety hook could not inspect this
  tool call:"`; for `SubagentStop` by a fixture with a missing/malformed
  `json:result-envelope` fence), the JS suite MUST compare the stable, implementation-
  independent fields exactly, and MUST assert only that any implementation-specific
  message text (e.g. a JSON-parser error suffix) shares a stable prefix — never a
  full byte-for-byte match on that text.

### 8a.3 Fixture set governance

Adding a fixture under `internal/testdata/parity/` extends the contract for both
runtimes simultaneously (both suites read the same directory). A parity mismatch MUST
NOT be resolved by editing only the fixture: the canonical behavior MUST be decided
first, the lagging implementation changed to match, and the fixture updated only if the
contract itself changed.

#### Scenarios

- **Byte-for-byte match on a DENY fixture**: GIVEN `pre-tool-use-deny.json` fixture with
  `stdin: {"tool_name":"Bash","tool_input":{"command":"rm -rf /"}}` WHEN the JS parity
  suite runs THEN the spawned hook's stdout MUST equal the fixture's `expectedStdout`
  exactly.
- **Parse-error fixture — prefix-only comparison**: GIVEN a fixture whose
  `expectedStdout` reason starts with `"The safety hook could not inspect this tool
  call:"` WHEN the JS parity suite runs THEN it MUST assert `hookEventName` and
  `permissionDecision` match exactly AND MUST assert only a shared prefix on the reason
  string, tolerating a divergent parser-error suffix.
- **Fixture set shrinks below floor — suite fails fast**: GIVEN fewer than 4 files
  matching `pre-tool-use-*.json` exist under `internal/testdata/parity/` WHEN the JS
  parity suite loads fixtures THEN it MUST fail the assertion `fixtureFiles.length >= 4`
  before running any per-fixture test.
- **SubagentStop valid-envelope fixture — byte-for-byte match**: GIVEN
  `subagent-stop-valid-envelope.json` fixture whose `stdin` carries a valid
  `json:result-envelope` fence WHEN the JS parity suite runs THEN the spawned
  `subagent-stop.js` stdout MUST equal `expectedStdout` exactly, including the
  degraded-resolution `systemMessage` (if any) unaffected by envelope persistence.
- **SubagentStop malformed-fence fixture — fail-open, prefix-only where applicable**:
  GIVEN `subagent-stop-malformed-envelope.json` fixture whose fence fails schema
  validation WHEN the JS parity suite runs THEN it MUST assert `continue: true` is
  present in `expectedStdout` AND MUST NOT assert any state.yaml write occurred.
- **SubagentStop phase-cost fixture — new required family**: GIVEN two separate
  `subagent-stop-phase-cost-<case>.json` fixture files under
  `internal/testdata/parity/` — one covering the active-change case and one covering
  the no-active-change case, each a single fixture file per the existing
  one-case-per-fixture pattern — WHEN the JS parity suite runs THEN both runtimes MUST
  produce `continue: true` byte-for-byte identical stdout for each of the two fixtures.
- **SubagentStop fixture set shrinks below floor — suite fails fast**: GIVEN fewer than
  4 files matching `subagent-stop-*.json` exist under `internal/testdata/parity/` WHEN
  the JS parity suite loads that hook's fixtures THEN it MUST fail the assertion before
  running any per-fixture test for `SubagentStop`.

---

## 8b. MODIFIED Requirements

### Requirement: Go/JS Executable Parity Contract (E1)

The Go port of the hooks (`internal/hooks/*.go`, `cmd/ospec-hooks/`) is an out-of-domain
mirror consumer: its sources are not listed in this domain's manifest globs, so this
spec documents the contract from the JS side only. The Go suite is the semantic mirror
consumer of the same fixtures described below, for **every** hook covered by this
contract — not only `PreToolUse`. Persisted phase-cost rows MUST match on every
normalized field except `ts`; `ts` MUST independently be valid ISO 8601 UTC, and JSON
member order MUST NOT be part of the parity contract.

(Previously: parity fixtures compared hook stdout, while phase-cost fixtures did not
assert the persisted record's shape or values.)

#### Fixture family table

| Hook | Fixture prefix | Spawned script | Fixture floor | JS Go mirror test |
|---|---|---|---|---|
| `PreToolUse` | `pre-tool-use-*.json` | `scripts/hooks/pre-tool-use.js` | 4 | `TestPreToolUse_ParityFixtures` |
| `SubagentStop` | `subagent-stop-*.json` | `scripts/hooks/subagent-stop.js` | 4 | `TestSubagentStop_ParityFixtures` |

(Previously: `SubagentStop` fixture floor was 2, covering only the valid-envelope and
malformed-envelope fixtures; the C3 phase-cost recording step added two required
fixtures — one active-change and one no-active-change case — bringing the floor to 4.)

#### Shared golden fixtures

Given `internal/testdata/parity/*.json` fixture files (each holding `description`,
`stdin`, and `expectedStdout`),
When either implementation's parity test suite runs,
Then, for each hook in the fixture family table:
- The JS suite (`scripts/hooks/parity-contract.test.js`) MUST spawn the real spawned
  script via `child_process.spawnSync`, with all `DISABLE_*` bypass env vars stripped,
  against each fixture's `stdin` and assert the process exits 0.
- The JS suite MUST assert that the hook's fixture set contains at least the fixture
  floor listed in the table; the set MUST NOT shrink below it.
- For every fixture EXCEPT a documented fail-open fixture, the JS suite MUST assert
  `actual === expectedStdout` byte-for-byte.
- For a documented fail-open fixture (identified for `PreToolUse` by
  `permissionDecisionReason` starting with `"The safety hook could not inspect this
  tool call:"`; for `SubagentStop` by a fixture with a missing/malformed
  `json:result-envelope` fence), the JS suite MUST compare stable,
  implementation-independent fields exactly and MUST assert only a stable prefix for
  implementation-specific message text.
- For each active-change `SubagentStop` phase-cost fixture, both runtimes MUST also
  write one phase-cost row with the required normalized field names and equal values
  for `phase`, `agent`, all four token fields, `duration_ms`, `model_tier`, `status`,
  and `relaunch`. The `ts` field MUST be valid ISO 8601 UTC in both rows; it MAY be
  excluded from row comparison when generated dynamically, and JSON member order MUST
  NOT be compared. Shared UTF-8 inputs MUST produce equal estimates in both runtimes.
  The phase-cost fixture family MUST contain two separate files: one active-change
  case and one no-active-change case.

#### Fixture set governance

Adding a fixture under `internal/testdata/parity/` extends the contract for both
runtimes simultaneously (both suites read the same directory). A parity mismatch MUST
NOT be resolved by editing only the fixture: the canonical behavior MUST be decided
first, the lagging implementation changed to match, and the fixture updated only if
the contract itself changed.

#### Scenarios

- **Byte-for-byte match on a DENY fixture**: GIVEN `pre-tool-use-deny.json` fixture with
  `stdin: {"tool_name":"Bash","tool_input":{"command":"rm -rf /"}}` WHEN the JS
  parity suite runs THEN the spawned hook's stdout MUST equal `expectedStdout` exactly.
- **Parse-error fixture — prefix-only comparison**: GIVEN a fixture whose
  `expectedStdout` reason starts with `"The safety hook could not inspect this tool
  call:"` WHEN the JS parity suite runs THEN it MUST assert `hookEventName` and
  `permissionDecision` exactly AND only a shared prefix on the reason string.
- **PreToolUse fixture set shrinks below floor — suite fails fast**: GIVEN fewer than
  4 files matching `pre-tool-use-*.json` exist under `internal/testdata/parity/` WHEN
  the parity suite loads `PreToolUse` fixtures THEN it MUST fail before per-fixture tests.
- **SubagentStop valid-envelope fixture — byte-for-byte match**: GIVEN
  `subagent-stop-valid-envelope.json` carries a valid `json:result-envelope` fence
  WHEN the parity suite runs THEN the spawned `subagent-stop.js` stdout MUST equal
  `expectedStdout` exactly, including any degraded-resolution `systemMessage`.
- **SubagentStop malformed-fence fixture — fail-open**: GIVEN
  `subagent-stop-malformed-envelope.json` has a fence that fails schema validation
  WHEN the parity suite runs THEN it MUST assert `continue: true` and MUST NOT assert
  that a `state.yaml` write occurred.
- **SubagentStop active phase-cost fixture — normalized parity**: GIVEN the shared
  active-change fixture contains a UTF-8 dispatch with deterministic context values
  WHEN JS and Go parity suites run THEN both MUST emit `continue: true` byte-for-byte
  and equivalent normalized phase-cost fields, including zero fallbacks where context
  is intentionally absent, while `ts` is checked only for ISO 8601 UTC validity and
  JSON member order is ignored.
- **SubagentStop no-active-change fixture — no side effect**: GIVEN the no-active-change
  fixture resolves no OpenSpec change WHEN both runtimes run THEN both MUST emit
  `continue: true` byte-for-byte and MUST NOT create a phase-cost file.
- **SubagentStop fixture set shrinks below floor — suite fails fast**: GIVEN fewer than
  4 files matching `subagent-stop-*.json` exist under `internal/testdata/parity/` WHEN
  the parity suite loads `SubagentStop` fixtures THEN it MUST fail before per-fixture tests.

---

## 9. Non-functional requirements

- All hooks MUST be pure Node.js 22+ CommonJS with no external npm dependencies.
- All hooks MUST complete within 5 seconds. All five hooks (SessionStart,
  PreToolUse, PreCompact, SubagentStop, Stop) share the same 5-second budget.
- All hooks MUST be non-blocking to the Claude host: they output `{"continue":true}`
  or a permission decision and MUST NOT hang.
- All hooks MUST tolerate a completely missing or malformed `openspec/` tree without
  throwing.

---

## 10. Clarifications

### Session 2026-07-01

- Q: Domain→path ownership rule for drift detection — does the drift helper need a new explicit glob mapping added to the manifest, or can it derive source globs from something already recorded there? → A: Derive them from the existing `sources: ...` list already present in each domain's Domain Map bullet in `openspec/specs/_baseline/manifest.md` (confirmed present for all 7 recorded domains: generator, routing, hooks, skills, agents, skill-registry, install). No new manifest field, file, or schema change is introduced. Parsing convention: split the text after the `| sources:` marker on `,`, trim whitespace per entry; each resulting entry is a literal path or glob pattern (`*`/`**`) relative to repo root. This is encoded as a normative bullet and scenario under "Domain Drift Detection Helper" above.
- Q: Is `DISABLE_SPEC_DRIFT_GUARD` the single kill switch for BOTH the session-start drift summary and the pre-commit advisory, or should each be independently toggleable? → A: Confirmed single kill switch for both, as already specified in this delta (SessionStart Spec Drift Summary requirement and PreToolUse Step 1 BYPASS bullet). This mirrors the existing one-variable-covers-both-hook-paths precedent already in the codebase: `DISABLE_GIT_COLLABORATION_GUARD` gates both the SessionStart advisory (`scripts/hooks/session-start.js:167`) and the PreToolUse ask-rule (`scripts/hooks/pre-tool-use.js:392`) under a single variable, and `DISABLE_AGENT_SHIELD` follows the same pattern across both hooks. Both concerns are a single logical guard spanning two hook entry points, not two independent concerns — so no independent per-hook toggle is introduced. No normative text changed as a result (the spec already reflected this); this session records the confirmed rationale.

### Session 2026-07-04

- Q: ¿Cuál es el floor correcto y el número de fixtures nuevos para la familia `subagent-stop-phase-cost-*` dado que se exigen casos active-change y no-active-change por separado? → A: Floor = 4 (2 fixtures existentes + 2 nuevos: un archivo para el caso active-change y otro para no-active-change, como archivos separados siguiendo el patrón un-caso-por-fixture).

---

## 11. Scenarios

### Scenario: SessionStart with stale skill registry
Given a workspace with `openspec/config.yaml` and an outdated cache
And a `rules/common.md` file has been modified since the cache was written
When SessionStart runs
Then the fingerprint comparison MUST fail
And a new cache MUST be written with updated `generated_at` and new `fingerprint`
And the result MUST include `registry.status: "generated"`

### Scenario: SessionStart with unchanged skills
Given a workspace with a current cache matching the fingerprint
When SessionStart runs a second time
Then the cache file MUST NOT be modified
And the result MUST include `registry.status: "reused"`

### Scenario: PreToolUse deny beats ask in a command array
Given a tool call with `commands: ["npm install", "rm -rf /"]`
When PreToolUse evaluates the array
Then DENY_RULES MUST be evaluated first across all commands
And the result MUST be `permissionDecision: "deny"`

### Scenario: PreCompact with no active change
Given a workspace where all changes have status `"completed"`
When PreCompact runs
Then it MUST return `{status: "skipped", reason: "no-active-change"}`
And MUST NOT create `.ospec/session/`

### Scenario: SubagentStop records a degraded fallback-registry event
Given a subagent result payload with `skill_resolution: "fallback-registry"`
When SubagentStop runs
Then it MUST append one JSON line to `.ospec/runtime/subagent-events.jsonl`
And the event MUST contain `"action": "refresh-registry-next-delegation"`
And stdout MUST contain a `systemMessage` advising registry refresh

### Scenario: Stop with no active change
Given a workspace with no active changes
When Stop runs
Then it MUST write `.ospec/session/latest.md` with all change fields set to `"None"`
And next action MUST read "Start a new session when more work is needed."

### Requirement: SubagentStop Mechanical Projection via PhaseCompletionReducer {#REQ-hooks-023}

`SubagentStop` (in `scripts/hooks/subagent-stop.js` and `internal/hooks/subagentstop.go`) MUST invoke `PhaseCompletionReducer` to project validated result envelope payloads into `state.yaml` and runtime state. The hook MUST NOT perform manual ad-hoc string manipulations or custom YAML edits on `state.yaml` outside the reducer. State projection MUST be executed under advisory file locking (`withFileLock`) and atomic write mechanisms (`writeFileAtomic`), ensuring Compare-And-Swap (CAS) integrity and replay idempotency. Any internal projection failure MUST be logged and handled fail-safely without altering the hook's stdout (`continue: true`) or causing a non-zero exit.

#### Scenario: SubagentStop projects valid envelope via PhaseCompletionReducer

- GIVEN a finished subagent returning a valid `result-envelope/v1` payload
- WHEN `SubagentStop` runs
- THEN it extracts and validates the envelope
- AND invokes `PhaseCompletionReducer` to update `state.yaml` mechanically under file lock

#### Scenario: Replay of SubagentStop projection is idempotent

- GIVEN a subagent completion that has already been projected by `SubagentStop`
- WHEN `SubagentStop` is re-executed with the identical payload
- THEN `PhaseCompletionReducer` MUST detect the replay
- AND MUST NOT create duplicate journal records or advance state revisions spuriously

#### Scenario: Reducer execution failure remains fail-safe

- GIVEN an unhandled error or corrupted state file during reducer execution in `SubagentStop`
- WHEN the hook catches the exception
- THEN the error MUST be logged fail-safely
- AND the hook MUST emit `{"continue":true}` without blocking the subagent's turn

### Requirement: Literal shell reads share the sensitive-file classifier {#REQ-hooks-024}

AgentShield MUST apply the existing filename classifier and bounded content scan to literal file operands of `cat`, `head`, `tail`, `less`, `more`, `type`, `Get-Content` and `gc`, and literal stdin redirections (`< file`). JS and Go MUST agree. Quoting, escaped spaces, command separators, comments and supported option values MUST preserve the difference between a read and an innocent reference; output redirections and heredoc delimiters MUST NOT count as reads. Variable expansion, globs, nested interpreters, shell functions and aliases beyond this list are outside this bounded recognizer; it MUST NOT claim complete shell inspection.

Hard command denials MUST be evaluated before advisories. All filename denials in an invocation MUST be checked before any secret advisory, so `cat .env id_rsa` and a command array containing a sensitive read and a DENY command remain denied even in bypass. ASK degradation (§3.4.1) and the explicit `DISABLE_AGENT_SHIELD` switch remain unchanged.

- GIVEN `cat .env`, `Get-Content -LiteralPath '.env'`, or `cat < .env` WHEN evaluated THEN the decision MUST be `ask` in default mode and `allow` plus advisory in bypass.
- GIVEN `echo "cat .env"`, a comment containing that text, or `cat README.md > .env` WHEN evaluated THEN the reference to `.env` MUST NOT trigger AgentShield.
- GIVEN a hard file or command denial and a secret advisory in the same invocation THEN `deny` MUST win, irrespective of operand order or bypass.
- The full JS DENY/ASK table MUST match `internal/rules/rules.json`, including regex source, flags, action and reason.
- Both engines MUST decide with the JS semantics without the `u` flag: `\w`, `\d` and `\b` are ASCII, `\s` is JS whitespace and no character outside ASCII folds onto ASCII (`İ` is not `i`, the Kelvin sign is not `k`). A pattern MUST NOT tell two characters outside ASCII apart, and the shared corpus `internal/rules/testdata/unicode-corpus.json` MUST get the same decision in both suites.

### Requirement: Launcher child deadline and explicit inspection failures {#REQ-hooks-025}

The portable launcher MUST impose a 4000 ms timeout on its direct runtime child, below the 5 s baseline host timeout, and use `SIGKILL` so a child handling `SIGTERM` cannot extend the wait. This bounds the direct child; it is not a process-tree containment guarantee. Spawn errors, termination signals, nonzero exit and invalid nonempty PreToolUse output MUST discard partial child stdout and produce a visible inspection failure, never a neutral successful decision. Empty successful PreToolUse output remains neutral.

PreToolUse failures MUST return `ask` with an inspection-error reason on the baseline protocol. When `OSPEC_AUTO_SESSION` is set, PreToolUse launcher failures MUST instead return `deny` with that inspection-error reason on every host without degrading for `bypassPermissions`, because an automatic run has no user to answer `ask` or `force_ask` (REQ-hooks-035). Outside `OSPEC_AUTO_SESSION`, when a valid input declares bypass, that ASK MUST degrade to `allow` plus advisory; Codex MUST surface additional context without unsupported ASK; Cursor MUST surface an allow advisory. Other events MUST continue with an error diagnostic; stderr MUST retain a safe error frame even where a host adapter omits event context. Launcher diagnostics MUST use the error code/signal/exit status, without echoing tool input or partial child output. An `EPIPE` error only says the child exited before reading all of its input: with a termination signal or a nonzero exit the diagnostic MUST name that signal or exit instead, and after exit 0 it MUST stay `EPIPE` with the inspection failure, because the child decided without reading the whole call. Input read/evaluation exceptions MUST use the same failure path (unknown permission mode preserves ASK outside `OSPEC_AUTO_SESSION`).

- GIVEN a child takes 8 s or handles SIGTERM THEN the launcher MUST terminate that direct child at its own deadline and return an inspection-error response.
- GIVEN a child emits an allow decision but exits nonzero THEN that partial decision MUST NOT be forwarded.
- GIVEN a malformed response, spawn failure or timeout THEN each adapter MUST retain a visible diagnostic and its supported decision format; Codex/Cursor remain advisory, not fail-closed.
- GIVEN a child that exits 1, or is killed by a signal, before reading an input larger than the pipe buffer THEN the inspection failure MUST name `exit 1` or the signal, not `EPIPE`.
- GIVEN a child that writes an allow decision and exits 0 without reading an input larger than the pipe buffer THEN that decision MUST NOT be forwarded and the inspection failure MUST name `EPIPE`.

### Requirement: Antigravity Host Adaptation In Hook Launcher {#REQ-hooks-026}

The Antigravity hooks MUST run `scripts/hooks/ospec-antigravity-hook.js`, which sets `OSPEC_TARGET=antigravity` in its own process and calls the shared launcher. agy runs a hook from the directory that holds `hooks.json` and sends `{ toolCall: { name, args }, conversationId, cwd, workspacePaths }`. On that target the launcher MUST rebuild the shared contract: `session_id` from `conversationId`, `cwd` from native `cwd` when it is an existing non-root absolute directory (without `..`), else the first `workspacePaths` entry that is an existing non-root absolute directory (rejecting filesystem/volume roots such as `/` or `C:\`), and for `pre-tool-use` `tool_name` from `toolCall.name` and `tool_input` from `toolCall.args` while preserving every distinct non-empty path among `file_path`, `Path`, `AbsolutePath`, and `TargetFile`, every non-empty written body among `content`, `Content`, `Replacement`, `CodeContent`, and `ReplacementContent` (also inside `ReplacementChunks`, excluding `Target` and `TargetContent`), and every non-empty command among `command` and `CommandLine`, without letting an empty or sibling property overwrite an existing lowercase key or forwarding type-mismatched top-level `command`/`commands` that would break typed unmarshaling in the Go hook. For `run_command`, the adapter MUST strip the scalar free-text and wait parameters that a retry after `ospec auto resume --allow` may vary (`toolSummary` and `toolAction` when string; `WaitMsBeforeAsync` and `NotificationTimeoutSeconds` when finite number) and drop `CommandLine` once copied unchanged into `command` (when `args.command` did not hold a different value), keeping `command`, `Cwd`, `IsDaemon` and any other argument bound by the approval key (REQ-hooks-035). A `pre-tool-use` payload without an object `toolCall` that has a string `name` and object `args` MUST take the inspection-failure path, never reach the policy as an empty call. For `pre-tool-use` the child MUST run in the shell command's `Cwd`, taken as is when absolute and resolved against the resolved `cwd` (or workspace) otherwise, when that directory is an existing non-root directory. Failing that it MUST run in the resolved `cwd` (or workspace), and never in the directory of `hooks.json` or a filesystem root; so `cat config` with `Cwd: ".git"` is denied as a read of `.git/config`. When neither directory exists, the call MUST take the inspection-failure path. For `stop`, when `fullyIdle` is `false` or `terminationReason` is a non-empty string other than `"NO_TOOL_CALL"` (such as `USER_CANCELED`, `ERROR`, or `MAX_INVOCATIONS`), the adapter MUST set `stop_hook_active: true` so the stop nudge does not ask to continue and does not burn the open change's `asked` entry.

The output MUST follow agy's contracts. In PreToolUse, policy `deny` and `ask` become `{ decision, reason }`, and no other policy decision is emitted, so agy's own permission flow stays in place — except when `OSPEC_AUTO_SESSION` is set, where any `ask` (policy or inspection failure) MUST fail closed to `{ decision: "deny", reason }` (since `agy --print` without `--mode auto` runs `ask` and `force_ask` without prompting) and a child `allow` with the exact automatic-approval reason (`ospec auto: the user approved this exact call for this turn.`) MUST emit `{ decision: "allow", reason }` so accounts with `--mode auto` honor the user's one-turn approval. Outside `OSPEC_AUTO_SESSION`, every PreToolUse inspection failure — whether caught by the launcher (`unreadable`, timeout, child crash or nonzero exit, invalid output) or returned by a child with the inspection-failure reason (`The safety hook could not inspect this tool call: …`) — MUST emit `{ decision: "force_ask", reason }` so cached *Always Allow* permissions cannot bypass an uninspected call. An answer with no field, such as an allow outside that automatic approval, a clean SessionStart, or a quiet Stop, writes nothing to stdout: agy reads `{}` as an empty PreToolUse decision and denies the call. For SessionStart, `injectSteps[0].systemMessage.systemMessage` MUST carry only actionable model context — `hookSpecificOutput.additionalContext` first (when present), `[ospec error]` failure lines (when present), and formatted `security.alerts` (`[ospec security] ...`, when present), or `""` when none apply — never raw diagnostic JSON (`ospecDetected`, `registry`, `gitCollaboration`, `specDrift`). When the hook produced a non-empty `systemMessage`, the adapter MUST place it in `injectSteps[0].systemMessage.metadata.user_markdown` so Antigravity renders it inline for the user without injecting user advisories into the model prompt; when neither model context nor user markdown exists, the adapter MUST return `{}` (empty stdout). A Stop that asks to continue emits `{ decision: "continue", reason }`; a quiet Stop writes nothing.

- GIVEN agy asks to `view_file` or `read_file` a `.env`, to `run_command` `cat .env` in its workspace, to `write_to_file` / `write_file` a body with a known token, or to `edit_file` a `Replacement` with a known token, THEN the hook MUST answer `{ "decision": "ask" }` with the secret reason.
- GIVEN agy asks to `write_file` or `edit_file` `idd/<change>/state.yaml` (via `Path`), or to overwrite a file holding real secrets with `[REDACTED:...]`, THEN the hook MUST answer `{ "decision": "deny" }`.
- GIVEN a `pre-tool-use` payload with no `toolCall`, a non-object `toolCall`, string `args`, no valid directory, or a failed/timed-out child THEN the launcher MUST answer `{ "decision": "deny" }` when `OSPEC_AUTO_SESSION` is set and `{ "decision": "force_ask" }` otherwise, with the inspection-failure reason and without forwarding any partial policy decision.
- GIVEN `OSPEC_AUTO_SESSION` and a `run_command` call stopped for the user THEN retrying it with `OSPEC_AUTO_ALLOW` holding its key MUST emit `{ "decision": "allow", "reason": "ospec auto: the user approved this exact call for this turn." }` even when `toolSummary`, `toolAction`, `WaitMsBeforeAsync` or `NotificationTimeoutSeconds` changes, while changing `Cwd`, `IsDaemon` or `CommandLine` MUST still deny.
- GIVEN agy asks to read a private key (`view_file` or `read_file`) THEN the hook MUST answer `{ "decision": "deny" }`, and agy blocks the tool call.
- GIVEN agy asks to `run_command` `echo hola` or `read_file` `idd/<change>/state.yaml` and ospec has no objection THEN the hook MUST write nothing to stdout, and agy runs the tool.
- GIVEN agy fires `Stop` with `terminationReason: "USER_CANCELED"` or `fullyIdle: false` while an open IDD change moved in the session THEN the hook MUST write nothing to stdout and leave `.ospec/idd-nudge.json`'s `asked` entry unburned so the next idle `NO_TOOL_CALL` stop still nudges.
- GIVEN a clean SessionStart (`status: "ok"`, no `additionalContext`, no `security` warning, no `systemMessage`) THEN agy MUST receive empty stdout (`{}`).
- GIVEN a SessionStart with user advisory `systemMessage` only THEN agy MUST receive `{ "injectSteps": [{ "systemMessage": { "systemMessage": "", "metadata": { "user_markdown": … } } }] }` with no raw diagnostic JSON.
- GIVEN a SessionStart with `additionalContext` and/or `security.alerts` THEN `systemMessage` MUST lead with `additionalContext`, include `[ospec security] ...` when present, and carry `output.systemMessage` in `metadata.user_markdown`.

### Requirement: SubagentStop Trust Review Receipt {#REQ-hooks-027}

When `review-trust` or `review-correction` (plain or with a host prefix) stops, the Node `SubagentStop` hook MUST look for its result: the input's `last_assistant_message` when it is a string, and then nothing else, because Claude Code fires the hook before the transcript holds the subagent's final message; without it, a result field of the input, else the last assistant message of the subagent's own transcript (`agent_transcript_path`), never the main session's `transcript_path`. The message counts when it is, or its last fenced block is, a JSON object with a `request_digest` `sha256:<64 hex>` and the reviewer's list (`findings` for `review-trust`, `outcomes` for `review-correction`). The hook MUST then write `.ospec/review-receipts/<hex>.json` atomically with `schema` `ospec-review-receipt/v1`, the `request_digest`, the canonical `agent`, the `result_digest` of the result (sha256 of its JSON with sorted keys) and `recorded_at`. `ospec review record` and `ospec review validate` read it (REQ-idd-016). The IDD workspace MUST leave `.ospec/review-receipts/` out of every diff, snapshot and tree fingerprint it reads, as it leaves `idd/`, so a receipt never becomes a changed path in a project that does not ignore `.ospec/`. Writing it MUST be fail-safe: a missing or unreadable transcript, a message without a result or a failed write leaves no receipt and never changes the hook's output. Claude Code and Codex run this Node hook (REQ-hooks-019); a host on the native binary writes no receipt, and the CLI then records the result as relayed. The main agent can write the same file, so a receipt says that the hook saw the reviewer return that result, not that it is proof.

- GIVEN `ospec-workflow:review-trust` stops and its last transcript message holds the result in a fenced `json` block THEN the hook MUST write the receipt of its `request_digest`, and its output MUST stay `{ "continue": true }`.
- GIVEN an `sdd-apply` stop, only a `transcript_path`, or a last message that is prose THEN no receipt MUST be written.
- GIVEN a resumed `review-trust` whose `last_assistant_message` holds a corrected result while its transcript still ends with the previous one THEN the receipt MUST carry the `result_digest` of the corrected result; GIVEN a `last_assistant_message` without a result THEN no receipt MUST be written, whatever the transcript holds.

### Requirement: Session Data Ignores Itself {#REQ-hooks-028}

Every writer of the workspace's `.ospec/` (the Node hooks and the native binary: the session trace, session summaries, phase costs, context measurements, token events, runtime events, the skill-registry cache, review receipts, the turn count and the archive journal) MUST create its directories through one helper per runtime (`mkdirOspec` in `scripts/lib/ospec-gitignore.js`, `ospecdir.MkdirAll` in Go). When the directory lies under a `.ospec/`, the helper MUST create `.ospec/.gitignore` with `*` exclusively, so the folder ignores itself in any repository without touching the user's `.gitignore`. An existing `.ospec/.gitignore`, a symlink included, MUST stay as it is and never be followed. A directory outside `.ospec/` MUST only be created. Ignoring never untracks: `ospec doctor` names files of `.ospec/` that git already tracks (REQ-idd-019). The strict-TDD historical snapshot (`.ospec/strict-tdd-historical/`) is frozen by the K1 scope guard and relies on an earlier writer of the session.

- GIVEN a git repository whose `.gitignore` does not mention `.ospec/` WHEN the Stop hook writes `.ospec/session/latest.md` THEN `git status --porcelain --untracked-files=all` MUST stay empty and `.ospec/.gitignore` MUST hold `*`.
- GIVEN `.ospec/.gitignore` already exists with other content, or as a dangling symlink, WHEN a writer creates a directory under `.ospec/` THEN the file MUST keep its content and the symlink target MUST NOT be created.

### Requirement: PreToolUse Denies Writes To The State The CLI Owns {#REQ-hooks-029}

Only the ospec CLI writes the state of an IDD change (REQ-idd-003), its archive and the review receipts (REQ-hooks-027), and only the Stop hook writes the turn count (REQ-hooks-030). `ospec close` revalidates only the state of an open change, in every target (REQ-idd-009); it reads neither the archive, the receipts nor the count, so for `idd/archive/**`, `.ospec/review-receipts/**` and `.ospec/turns` the PreToolUse guard is the only control. The guard covers all four, in the Node hook and the native binary alike. It MUST deny a tool call or shell command that writes `idd/<change>/state.yaml` or the `state.yaml.tmp` and `state.yaml.bak` its atomic write leaves (reading a change restores the `.bak` as the state), that writes, moves or deletes `idd/archive/`, `.ospec/review-receipts/` or anything under them, or that writes, moves or deletes the file `.ospec/turns`. Each path is resolved against the workspace and recognized wherever it holds those segments, in any case, without asking git.

- A tool writes when its name, without punctuation and in lower case, is not one of the read tools and contains `write`, `edit`, `patch`, `create`, `replace`, `insert`, `delete`, `remove`, `move`, `rename`, `copy`, `append`, `save` or `upload` (the last four since E1.46, for third-party MCP tools).
- Its files are the values of the declared path keys (`file_path`, `filePath`, `path`, `target_file`, `notebook_path`) and of `source` and `destination`, which a move or a copy names; both ends count, so copying out of `idd/archive/` is denied too.
- A tool whose name contains `patch` also writes every file a `*** Add File:`, `*** Update File:`, `*** Delete File:` or `*** Move to:` line of its input names, even an indented one.
- A shell command (any non-read, non-patch tool call carrying `command` or `commands`, resolved against `tool_input.cwd`/`Cwd` when present, E1.160) is checked by a bounded literal recognizer shared by Node (`shellWritesCliOwned` in `scripts/hooks/lib/shell-file-access.js`) and Go (`shellWritesCLIOwned` in `internal/hooks/shellfileaccess.go`) and verified over `internal/testdata/cli-owned-shell/cases.json`:
  - Output redirections (`>`, `>>`, `>|`, `&>`, `&>>`, `<>`, `N>`, `*>`, `>&file` excluding fd duplications) targeting a CLI-owned path MUST be denied.
  - POSIX, `cmd` and PowerShell mutating commands MUST be denied when targeting a CLI-owned path: delete (`rm`, `rmdir`, `rd`, `unlink`, `del`, `erase`, `Remove-Item`/`ri`, `git rm`, `find -delete`/`-exec <mutator>`), move/rename (`mv`, `move`, `Move-Item`/`mi`, `git mv`, `ren`, `rename`, `Rename-Item`/`rni`), copy/install/link (`cp`, `copy`, `Copy-Item`/`ci`, `install`, `ln` — destination only, including `-t`/`--target-directory`, `-Destination` and destination directory plus source basename, so copying a CLI-owned file out passes), and in-place/write commands (`sed -i`/`--in-place`, `tee`/`Tee-Object`, `touch`, `truncate`, `dd of=`, `Set-Content`/`sc`, `Add-Content`/`ac`, `Out-File`, `Clear-Content`/`clc`, `New-Item`/`ni`).
  - Deletes, moves, renames, links and recursive copies targeting an ancestor directory that holds CLI state (`idd`, `idd/<change>`, `idd/archive`, `.ospec`, `.ospec/review-receipts`) MUST be denied; non-change files such as `idd/config.yaml`, `idd/<change>/change.md`, `docs/idd/archive.md` and `.ospec/cache` pass.
  - The walker tracks directory changes (`cd`, `chdir`, `Set-Location`/`sl`, `pushd`/`Push-Location`, `popd`/`Pop-Location`, subshell `(...)` scope, `env -C`, `sudo -D`, `git -C`) and inspects nested shells (`sh`/`bash`/`zsh`/`dash`/`ksh -c`, `pwsh`/`powershell -c`/`-Command`, `cmd /c`/`/k`) and command/process substitutions (`$(...)`, backticks, `>(...)`) up to depth 2.
  - Read-only shell commands (`cat`, `head`, `rg`, `ls`, `sed` without `-i`, `find` without `-delete`, `cp` out, quoted text and comments) MUST pass.
- The denial MUST come right after the hard command denials, whatever the permission mode and every `DISABLE_*` switch, and MUST name the ospec commands.

The guard denies the write wherever the host sends the edit or shell command to its PreToolUse hook. The launcher tests feed it the payload shape of Claude, Codex, VS Code, GitHub Copilot, OpenCode, Antigravity and Cursor's generic `preToolUse`, and it denies each one. That proves the guard's answer, not that a host runs the hook before its edits. `docs/target-capabilities.md` says per target whether the PreToolUse protections run: today VS Code and GitHub Copilot do not, and no host has yet been observed live denying this write. The guarantee in every target for the state of an open change is the revalidation of close (REQ-idd-009); the archive, the receipts and the turn count have only the guard, where the host runs it.

On Cursor, the generated `hooks.json` runs the guard only before a shell command or a file read, and `install-cursor.js` mirrors it onto the generic `preToolUse`. `CLI_OWNED_STATE_GUARD` in `scripts/configure/validate-cursor.js` declares the revalidation as Cursor's guarantee. That validator MUST fail when a generated Cursor `hooks.json` runs `pre-tool-use` on another event.

The guard is a bounded literal recognizer: a non-shell tool that names its file under another key, or a shell command that hides its path behind variable expansion, scripting runtimes or nesting beyond depth 2, passes it. For the state of an open change the revalidation of close still holds; for the archive, the receipts and the turn count nothing else does.

- GIVEN a `Write` or `Edit` of `idd/fix-pagination/state.yaml` in `default` or `bypassPermissions` THEN the decision MUST be `deny`.
- GIVEN an `apply_patch` whose input updates `idd/fix-pagination/state.yaml` THEN the decision MUST be `deny`.
- GIVEN an MCP `copy_file` onto `idd/fix-pagination/state.yaml`, an `append_file` of it, a `save_file` of `.ospec/review-receipts/abc.json` or a `copy_file` out of `idd/archive/` THEN the decision MUST be `deny`.
- GIVEN a `Write` of `.ospec/turns` or an `Edit` of `.OSPEC/Turns` THEN the decision MUST be `deny`; GIVEN a `Write` of `.ospec/turns.md`, of `.ospec/turns/notes.md` or of `docs/turns` THEN the guard MUST make no decision.
- GIVEN a shell command `rm -r idd/archive/x`, `echo > .ospec/turns`, `mv .ospec/review-receipts/a b`, `cd idd/archive && rm -r x`, `bash -lc "echo 1 > .ospec/turns"`, `rm -r idd/fix-pagination`, `cp /tmp/state.yaml idd/fix-pagination/` or `sed -i 's/a/b/' idd/fix-pagination/state.yaml` in `default` or `bypassPermissions` (even with `DISABLE_AGENT_SHIELD=true`) THEN the decision MUST be `deny` with the CLI-owned reason in both Node and Go.
- GIVEN a `Read` of that file, a `Write` of `idd/fix-pagination/change.md` or of `idd/config.yaml`, or shell reads/safe operations such as `cat idd/archive/x/change.md`, `cat idd/fix-pagination/state.yaml`, `cp idd/archive/x/change.md /tmp/out.md` or `sed 's/a/b/' idd/fix-pagination/state.yaml` THEN the guard MUST make no decision.

### Requirement: Stop Counts The Turn End {#REQ-hooks-030}

The Stop hook, in the Node hook and the native binary alike, MUST add one to the count of turn ends in `.ospec/turns` of its project (`TURNS_FILE` of `scripts/lib/turn-fence.js`, `store.TurnsRelPath` in Go) before it loads and writes the session trace, so a trace that cannot be written, or a deadline that stops the hook, still counts it. A Stop that then answers `decision: "block"` to ask the agent to continue (REQ-hooks-034) MUST take that one back, leaving a count of 0 or one it cannot read as it is: that turn has not ended, and an answer the agent records in its continuation is still fenced (REQ-idd-008). A Stop whose count failed, which may have landed before the error, or that cannot take it back MUST let the turn end, answering `continue: true` with a `systemMessage` that begins `Stop hook could not count the turn end:` or `Stop hook could not take back the turn end:`, never a block with the count one turn ahead. A Stop stopped before it answers keeps the count, since its host lets the turn end. The count is written atomically as the decimal count and a newline under a `.ospec/` that ignores itself (REQ-hooks-028). Its project is the first directory up from its workspace that holds `.git`, a directory or a worktree's file, where the CLI reads the count (the CLI also counts the main repository of a linked worktree and enclosing projects once each, REQ-idd-008), found without running git; without one it is the workspace. Its workspace is the payload's `cwd` when that passes the path checks (absolute, without `..`, not a filesystem root) and is an existing directory, else the hook's own directory; a `cwd` that does not exist is never created. The session trace stays in the workspace and is written atomically too. A count that is missing, is not a whole number or exceeds `Number.MAX_SAFE_INTEGER` MUST start again at 1. Counting MUST be fail-safe: a count that cannot be written still leaves the trace written, the output `continue: true` and a `systemMessage` that begins `Stop hook could not count the turn end:`. The CLI reads the count to fence the answers to the IDD gates (REQ-idd-008). Every target runs this hook at the end of a turn: Claude, Codex and VS Code on `Stop`, GitHub Copilot on `agentStop`, Cursor on `stop` and Antigravity on `Stop`. OpenCode's plugin runs it on `session.idle` (1.x) and on `session.execution.succeeded`, `failed` or `interrupted` (2.0–2.2), only for a session whose record has no `parentID`: a subagent's session ends inside the turn, and a session whose record cannot be read does not count. On OpenCode 2.3+ or an unknown version, only the matching root session's `experimental.idle` with a known `background` list free of subagents MAY run Stop. Execution events, including failure and interruption, MUST NOT count or continue a turn. An unavailable idle hook MUST leave tool guards active. `validate-opencode.js` MUST fail a plugin without that bridge.

- GIVEN two Stop calls in a git repository that does not ignore `.ospec/` THEN `.ospec/turns` MUST hold `2` and a newline, and `git status` MUST stay empty.
- GIVEN a Stop that asks to continue an open IDD change THEN `.ospec/turns` MUST keep its count, and the Stop of the continuation, which lets the turn end, MUST add one.
- GIVEN a Stop that a deadline stops while it loads the session trace THEN `.ospec/turns` MUST already hold the turn end.
- GIVEN a Stop that would ask to continue but cannot take back the turn end, or whose count fails after it landed, THEN it MUST answer `continue: true` with the `systemMessage` that names it, and `.ospec/turns` MUST keep the turn end.
- GIVEN `.ospec/turns` holding `seven` THEN the next Stop MUST write `1`.
- GIVEN a Stop whose `cwd` is `src/deep` of a repository THEN the count MUST rise in `.ospec/turns` of the repository's root and `src/deep/.ospec/turns` MUST not exist.
- GIVEN a Stop whose `cwd` does not exist THEN the count MUST rise in the hook's own directory and nothing MUST be created at that `cwd`.
- GIVEN `.ospec/turns` is a directory THEN the trace MUST still be written and the `systemMessage` MUST name the count.
- GIVEN OpenCode 2.3+ reports two subagents, then one, then none on consecutive root idle callbacks THEN only the last MUST run Stop and may prompt once. The continuation MUST preserve `stop_hook_active` while it waits for any further subagents, including descendants.
- GIVEN OpenCode ends a turn in which a subagent ran THEN the count MUST rise by one (verified live on 1.18.35 and 2.0.32).
- GIVEN GitHub Copilot's `agentStop` payload, whose `timestamp` is epoch milliseconds, THEN the native binary MUST count the turn end with no `systemMessage` (verified live on 1.0.116, headless too).

### Requirement: The Launcher Runs The Node Hook When The Binary Cannot Start {#REQ-hooks-031}

`scripts/hooks/ospec-hooks-launch.js` prefers the native binary (ADR 0010), and a binary the system cannot start would otherwise turn every hook into an `ask` or an `[ospec error]`. When the launcher resolved the binary and the spawn fails with `EACCES`, `ENOEXEC` or `ENOENT` (no execute bit, no loader, removed), or the binary exits with 126 or 127 (the `/bin/sh` the spawn falls back to on `ENOEXEC`, such as a binary for another architecture), even when that shell exits before reading an input larger than the pipe buffer and the spawn reports `EPIPE` along with that exit code, the launcher MUST run the Node hook of the same subcommand with the same input, environment and working directory, within what is left of the same deadline, and MUST write `[ospec warn] the ospec-hooks binary could not start (<reason>); ran the Node hook` to stderr. The Node hook's result is then handled as the binary's would be. Any other failure (a timeout, a signal, another exit code) MUST NOT be retried: the binary may have run and left effects, so it keeps today's inspection failure. ospec-hooks exits only with 0, 1 or 2. OpenCode's plugin runs the binary without the launcher and ships no Node hooks, so it is outside this requirement.

- GIVEN `scripts/hooks/ospec-hooks` without the execute bit THEN a `pre-tool-use` call MUST answer with the Node hook's decision and stderr MUST name `EACCES`.
- GIVEN `scripts/hooks/ospec-hooks` holding an ELF header for an unknown machine THEN the call MUST answer with the Node hook's decision and stderr MUST name the system's reason: `ENOEXEC` on macOS, and on Linux the exit of `/bin/sh`, `exit 126` under bash or `exit 127` under dash.
- GIVEN that binary and a hook input larger than the pipe buffer THEN the call MUST answer with the Node hook's decision and stderr MUST name the same reason, not `EPIPE`.
- GIVEN `scripts/hooks/ospec-hooks` that runs and exits 3 THEN the decision MUST be `ask` naming `exit 3`, and the Node hook MUST not run.
- GIVEN that binary and a hook input larger than the pipe buffer THEN the decision MUST be `ask` naming `exit 3`, and the Node hook MUST not run.

### Requirement: The Claude Code SessionStart Keeps The Router {#REQ-hooks-032}

Installing the plugin from the marketplace runs no installer and updating it runs no hook, so the Claude Code build MUST pass `--claude-router` to its `session-start` command (REQ-hooks-runtime Hook Registration) and `scripts/hooks/ospec-hooks-launch.js` MUST then run the router step of `scripts/lib/claude-router.js` (REQ-install-045) before the native or Node child, so a session outside an ospec project gets it too. VS Code runs the same launcher without the flag, and every other invocation MUST skip the step. The step:

- MUST rewrite the user rules file when it holds exactly what ospec wrote (its SHA-256 matches the state) and the running plugin's version is newer than the one recorded, or, with no matching state, when it holds a router ospec published (REQ-install-045) and the running plugin's version is newer than the first one that published it, then record the new version and hash; it MUST NOT touch any other file, an old block in `CLAUDE.md` or anything inside the project;
- MUST return the notice `ospec-workflow: the router is not installed, so IDD is not the default flow. Run `! ospec router install`, or `! ospec router off` to stop this notice.` only when the payload's `source` is `startup`, there is no user router, no old block, no recorded "no", no team router in the session directory or a parent below the home directory, and `DISABLE_ROUTER_NOTICE` is not `true`;
- MUST return the notice `ospec-workflow: <rules file> differs from every router ospec published up to <version>, so plugin updates do not refresh it. Run `! ospec router install --force` to replace it with the router of the installed plugin, or keep it as it is.` when, with `<version>` the version of the running plugin, the payload's `source` is `startup`, the user rules file is neither the plugin's router nor one ospec wrote or published, there is no recorded "no" and `DISABLE_ROUTER_NOTICE` is not `true`, whether or not a team router loads (E1.132). It MUST give it once per router of the plugin: it records that router's SHA-256 as `notified` in the state and gives no notice while they match, and a notice that is not given is not recorded;
- MUST add the notice to the child's JSON answer as `systemMessage`, after any message the child set, which Claude Code shows to the user and does not give the model; an answer that is not a JSON object passes unchanged;
- MUST NOT fail the session start: an unreadable payload or any error in the step writes `[ospec warn] the Claude Code router step failed (<reason>); the session starts without it` to stderr and the child's answer passes unchanged. A failed child keeps its failure answer, without the notice.

- GIVEN no router and a `startup` payload THEN the answer MUST carry the notice as `systemMessage` beside the child's fields.
- GIVEN the same payload with `source` `resume`, `clear` or `compact` THEN the answer MUST be the child's, unchanged.
- GIVEN a rules file ospec wrote at 2.0.0 and a running plugin at 2.1.0 THEN the file MUST hold the 2.1.0 router after the session start, even when the child fails.
- GIVEN an empty plugin data directory, a rules file holding the router an earlier release published and a running plugin with a newer version THEN the file MUST hold the running plugin's router after the session start, without a notice.
- GIVEN a rules file edited by hand and a `startup` payload THEN it MUST be unchanged and the answer MUST carry the notice naming it and `! ospec router install --force`; the next `startup` with the same plugin router MUST carry no notice.

### Requirement: SubagentStop Reads The Subagent's Own Output {#REQ-hooks-033}

In Claude Code, `transcript_path` is the main session's transcript, whose last envelope belongs to the subagent that ran before, and the hook fires before the subagent's own transcript holds its final message, which the host hands in `last_assistant_message`. `SubagentStop` (JS `scripts/hooks/subagent-stop.js` and Go `internal/hooks/subagentstop.go`) MUST therefore:

- take the result envelope and `skill_resolution` from `last_assistant_message` alone when it is a string, as the review receipts do (REQ-hooks-027): its `json:result-envelope` fence, else its legacy prose through the adapter (REQ-lifecycle-kernel-030); a message without an envelope projects nothing and leaves the dispatch status of the phase-cost record to the input's `status`, whatever any transcript holds;
- without it, keep the result fields and then the transcript fallback;
- read every transcript of the dispatch from `agent_transcript_path`, and from `transcript_path` only when the host passes no agent transcript: the envelope and dispatch status, `skill_resolution`, the host binding of the phase-cost record, the Codex token counts and the Claude usage telemetry (REQ-hooks-018).

A host that passes only `transcript_path` keeps today's behavior.

- GIVEN an `sdd-design` stop whose `last_assistant_message` holds its envelope, a `transcript_path` ending with the previous phase's envelope and an `agent_transcript_path` without the final message THEN `phases.design` MUST hold the design envelope.
- GIVEN the same stop without `last_assistant_message` and an `agent_transcript_path` ending with the design envelope THEN `phases.design` MUST hold the design envelope, not the main session's.
- GIVEN a `last_assistant_message` that is prose and an agent transcript holding an envelope THEN `state.yaml` MUST be unchanged.
- GIVEN a main transcript reporting `skill_resolution: fallback-registry` and an agent transcript or final message reporting `injected` THEN no degraded event MUST be recorded.
- GIVEN both transcripts THEN the host binding MUST hash the agent transcript's bytes.

### Requirement: The Session Hooks Keep An Open IDD Change Moving {#REQ-hooks-034}

A change is done only after `ospec close`, and the next session resumes it from disk (E1.51). The Node hooks (`scripts/hooks/lib/idd-nudge.js`) and the native binary (`internal/hooks/iddnudge.go`) MUST behave alike; the shared cases of `internal/testdata/idd-nudge/` fix the same fingerprint, answers and record for both. `DISABLE_IDD_NUDGE=true` turns off all of it.

- **Fingerprint.** The SHA-256 of HEAD (or `none`), the binary diff of the tracked files against it (the empty tree without commits), each untracked file that git does not ignore with the digest of its content (a symbolic link's target, unread), and the digest of `idd/<change>/state.yaml` of each open IDD change by id. It leaves out `idd/<change>/` and `.ospec/`, so a resolved gate or recorded evidence moves it through the state. Outside a git work tree it cannot be computed.
- **Record.** `.ospec/idd-nudge.json`, written atomically under a `.ospec/` that ignores itself (REQ-hooks-028), holds the fingerprint each session started from (`sessions`, the 32 most recent) and the change and fingerprint of each request already made (`asked`, the 32 most recent). A record that is missing or cannot be read starts again empty; malformed entries are dropped. The session is the payload's `sessionId`, `session_id` or `conversation_id` (Cursor), else `unknown`.
- **SessionStart**, in a workspace with an `idd/` directory and whether or not `openspec/config.yaml` exists, MUST record the fingerprint of a session it has no entry for, and with open IDD changes MUST answer `hookSpecificOutput: {hookEventName: "SessionStart", additionalContext}` listing each change with its next step (the line of §4.7) plus the line `ospec: open IDD changes: ` and their names in `systemMessage`. Claude Code and Codex run it again on resume and compaction, and Copilot CLI on resume, and get the list again. On Cursor (`OSPEC_TARGET=cursor`), where it runs before every prompt, only the first prompt of a conversation gets it. A failure costs the list, never the session start.
- **Paused changes** (REQ-idd-011). SessionStart MUST mark each paused change in both outputs. Its step MUST wait for an explicit user request and identify `ospec resume --change <id>`. The free-text reason stays out of hook context. Stop MUST omit the paused change and its gates when deciding whom to ask, even after edits or manual checks. Other changes and other work trees keep their own behavior.
- **Stop**, after writing the trace, MUST ask the agent to continue, answering `{"decision":"block","reason"}`, only when all of these hold: an open IDD change has the step `declare-plan`, `satisfy-obligation` or `close`; no unpaused open IDD change has an open gate; the payload does not say the turn already continues one (`stop_hook_active`, `continuationActive` or `continuation_active` true, or `loop_count` above 0); the payload does not say that work will wake the session (`background_tasks` or `session_crons` a non-empty list, as Claude Code sends the background work in flight and the wake-ups it scheduled; any other value counts as absent), so a wait asks nothing and records no request (E1.112); the fingerprint differs from the one the session started from; and the record holds no request for that change and fingerprint. The reason begins `ospec: these open IDD changes have a next step to take:`, since the step may offer a retraction that needs the user's answer, names each such change with its next step and tells the agent, if it stopped to ask the user something no gate asks, to record the question with `ospec record gate --gate user-decision --open --reason` and end its turn again (REQ-idd-008), and to ask the user about `ospec abandon` for a superseded or discarded change. Without the session's starting fingerprint the Stop records the current one and asks nothing. A fingerprint it cannot compute or a record it cannot write MUST leave `continue: true` and a `systemMessage` that begins `ospec did not ask to continue the open IDD changes:`.
- **Each host.** The launcher answers the request in each host's shape: Claude Code and Copilot CLI unchanged, Codex with only `decision`, `reason` and `systemMessage` (its Stop parser drops an answer with any other key), VS Code inside `hookSpecificOutput`, Cursor as `followup_message` and Antigravity as `decision: "continue"`. The SessionStart context reaches Codex and Antigravity first in their context, Cursor as `additional_context` and Copilot CLI as a top-level `additionalContext`. The VS Code and Copilot builds pass `--host vscode` and `--host github-copilot` to their SessionStart and Stop commands, which `validate-vscode.js` and `validate-github-copilot.js` require; `validate-codex.js` and `validate-antigravity.js` require their wrappers on both events and `validate-cursor.js` the `stop` and `beforeSubmitPrompt` hooks. OpenCode's plugin sends the reason as the next prompt (`client.session.promptAsync` on 1.x, `ctx.session.prompt` on 2.x) and passes `stop_hook_active: true` at the end of the turn it started; it injects the context with `noReply` on 1.x and as an instructions entry, or a synthetic message, on 2.x, which `validate-opencode.js` requires. On 2.x with instructions entries it also injects at the first prompt of a root session that `session.created` did not reach (the session `prompt` hook), once per session and process, which `validate-opencode.js` requires too.

- GIVEN a session that started with an open IDD change and a Stop after an edit THEN the answer MUST ask to continue, and a second Stop with the same tree MUST answer `continue: true`.
- GIVEN the same session with an `irreversible-operation` gate open THEN the Stop MUST answer `continue: true`.
- GIVEN a Stop with `stop_hook_active: true` THEN it MUST ask nothing and record no request.
- GIVEN a Stop after an edit whose `background_tasks` or `session_crons` is a non-empty list THEN it MUST ask nothing and record no request, and a later Stop of the same tree with both empty, or with a value that is not a list, MUST ask.
- GIVEN the same session with an open `user-decision` gate THEN the Stop MUST answer `continue: true`.
- GIVEN a session without a starting fingerprint THEN its first Stop MUST ask nothing, and a Stop after a later edit MUST ask.
- GIVEN a workspace with an open IDD change and no `openspec/` THEN SessionStart MUST answer the change and its next step in `additionalContext`.
- GIVEN an open IDD change outside a git work tree THEN the Stop MUST answer `continue: true` with the `systemMessage` that says why.
- GIVEN the six launcher targets and a child that asks to continue THEN each MUST receive it in its host's shape.

### Requirement: The Guard Applies The Automatic Run's Permission Policy {#REQ-hooks-035}

An automatic run has no user to answer a prompt (E1.111), so ospec's PreToolUse guard decides the same on every host. The conductor marks each turn of its session with `OSPEC_AUTO_SESSION`, the run's directory, in the host's environment (REQ-idd-031); without the mark nothing here applies. The Node hook (`scripts/hooks/pre-tool-use.js`) and the native binary (`internal/hooks/pretooluse.go`) MUST behave alike; the shared cases of `internal/testdata/auto-permission/` fix the same decisions and request for both.

- **Deny.** A `deny` MUST stay a `deny`, approved or not, and leave no request.
- **Advisory ask.** An `ask` that only advises (spec drift, a `git commit` with uncommitted changes), answered only when no later step asks for something critical (§3.4), MUST answer only `{"systemMessage": "[ospec advisory] <reason>"}`, with no decision, so the host's own permissions decide the call: an `allow` would cover the whole call and skip them (OSP-017). The launcher MUST pass that answer on as no decision in each host's shape, and treat any other answer without a decision as one it cannot read.
- **Key.** The key of a call is the SHA-256 in hexadecimal of its tool name framed, followed by each value of its input, objects and arrays included, sorted by their UTF-8 bytes. A call with commands (`command`, or `commands`) leaves out its top-level `description` and `explanation`, free text a retry may reword. Each value is the number of keys and indexes that lead to it, a colon, each of them framed (`k` and the key, `i` and the index), and the value framed and tagged by its type (`s` and the string, `n` and the number as JSON writes it, `b` and `true` or `false`, `z` for null, `a` and the length of an array, `o` for an object). Framed is the length in UTF-8 bytes, a colon and the text, so no key or value reads as a separator. `scripts/lib/auto-permission.js` and the binary compute it alike.
- **Critical ask.** Any other `ask` (the `ASK_RULES`, reading or writing a secret, a `git commit` on the default branch) MUST become `allow` with the reason `ospec auto: the user approved this exact call for this turn.` when `OSPEC_AUTO_ALLOW` holds the call's key among its comma-separated values. Otherwise it MUST become `deny` with the reason `ospec auto: <reason> This run has no user to ask: when your turn ends it stops and asks the user to approve this exact call. End your turn now, or continue without it.`, and append `{"tool","input","reason"}`, with the call's whole input, as one line to `permission-requests.jsonl` in that directory when it is an absolute path to a directory, only to a regular file with no other name that the path still names once open, so a link, even one swapped in meanwhile, or a hard link is never written through, and on a system that can refuse it (POSIX) a link is never opened; a request it cannot write leaves the call denied.
- **Unreadable call.** A call the hook cannot parse, or a PreToolUse launcher inspection failure under `OSPEC_AUTO_SESSION`, MUST be denied on every host.

- GIVEN the mark and `npm install` THEN the answer MUST be `deny` and the request `{"tool":"Bash","input":{"command":"npm install"},"reason":"Dependency installation requires user approval."}`.
- GIVEN the mark, `npm install` and `OSPEC_AUTO_ALLOW` with its key THEN the answer MUST be `allow` with no request, and `npm install left-pad` MUST still be denied.
- GIVEN the mark, a force push and its key approved THEN the answer MUST be the deny rule's, with no request.
- GIVEN the mark and an approved read of `.env` THEN a read of `.env.local`, and another tool naming `.env`, MUST be denied and recorded.
- GIVEN the mark and a read, a search or an edit of a large file that holds no secret THEN the answer MUST be no decision: the size of a file decides nothing on its own.
- GIVEN the mark and a dirty tree on a branch other than the default one THEN `git commit -am x` and `node -e 1 # git commit` MUST answer only the advisory, and `npm install left-pad && git commit -am x` or `rm -rf build # git commit` MUST be denied and recorded.
- GIVEN an approved Edit with `replace_all: false` THEN the same Edit with `replace_all: true` MUST be denied.
- GIVEN an approved Bash `npm install` THEN the same command through `run_in_terminal`, or with `dangerouslyDisableSandbox: true`, MUST be denied and recorded, and a retry that changes only its `description` MUST run.
- GIVEN the request file left as a link to a file outside the run, or as a FIFO, THEN a critical ask MUST still be denied, without writing through the link or waiting on the FIFO, and on POSIX a link swapped in before the file is opened MUST NOT be opened.
- GIVEN no mark and `npm install` THEN the answer MUST stay `ask`.
- GIVEN the mark, a POSIX shell and `OSPEC=<path>/bin/ospec; $OSPEC record intent --request "… rm -rf …"` THEN the guard MUST make no decision and leave no request.

### Requirement: The Rules Read A Command Without The Text It Only Carries {#REQ-hooks-036}

A command may carry a dangerous one only as text: a prompt, a message, a search pattern. The DENY and ASK rules (Steps 5 and 6) and the `git commit` guards (Steps 5b and 5c) MUST read each command line with that text replaced by `_`, and apart each word after the `-c` of a `sh|bash|zsh|dash|ksh` in it, up to two levels, read the same way: which one is the script depends on the shell's options (`bash -euo pipefail -c '…'`, `bash -c -- '…'`). The attribution check (§6a.1) and AgentShield keep reading the line as written. The Node hook (`scripts/hooks/lib/text-arguments.js`) and the native binary (`internal/hooks/textarguments.go`) MUST behave alike; the shared cases of `internal/testdata/text-arguments/` fix the same decision for both.

It is a literal reader, not a shell interpreter, and fails closed (ADR 0008): everything it accepts is a closed list, and a line with anything else MUST be read whole, as written, because it may run a text of the line or change what a listed command does with it.

- **Decision with diagnostics.** When a program outside the general list would leave the line unchanged, the reader MAY replace only the word `shutdown` (case insensitive) inside one quoted literal `--decision` of `ospec signals`. The only other options are `--change` and `--path` with simple values. Only preceding single assignments to distinct names as below, and subsequent literal searches with `rg`, `sed -n` with a numeric print address or range and one file, or `node -p process.execPath` are admitted. Commands must be separated by semicolons or newlines, without redirects. A double-quoted reference to an earlier binding may append `/bin/ospec` or `/bin/node` to a simple path. No other argument gains an exemption. The automatic permission cases in `internal/testdata/auto-permission/` exercise both hooks.
- **Text.** Only the quoted texts (`'…'`, `"…"`) of the arguments below and the body of a heredoc with a quoted delimiter that feeds the command. A `"$(cat <<'EOF' … EOF)"` is a quoted text with the value of its body; with anything else after its delimiter, a line of its body that starts with the delimiter and goes on, where bash may end it, or a parenthesis without its pair in its body, where bash 3.2 closes it, the line MUST be read as written. The words outside quotes, a here-string and the target of a redirection MUST stay.
- **Commands.** The program by its bare name, alone or after `timeout <duration>`: `echo`; `printf` when its first argument is a literal format, no option and with no conversion but `%s` and `%%` (zsh runs a subscript in the argument of `%n`); `grep`, `rg` and `git grep` as the searches below; `git [-C <dir>] [--no-pager] commit|merge|tag|notes`; `gh issue|pr|release` followed by `close`, `comment`, `create`, `edit`, `list`, `merge`, `ready`, `reopen`, `review`, `status` or `view`, none of which writes a file at a path the line names, as `release download -O` does (`pr checkout` is not listed either); `pr merge --delete-branch` may check out and pull the base branch, whose files come from the remote, as with `git pull`; `ospec <command>`, with any path, or `node <path>/ospec.js <command>`, when the command comes first and is `abandon`, `close`, `next`, `record`, `review`, `signals` or `status` (`check` and `run` run commands, the agents of `auto` write files, and `snapshot` and `foundation` may write a file the line names); and the prompt of an agent whose first argument opens it: the word after `-p`, `--print` or `--prompt`, when it is no option, or the value of `--print=` or `--prompt=`, for `agy`, `claude`, `copilot` and `cursor-agent`, and the word after `codex exec` or `opencode run`, when it is no option.
- **Fixed words.** A word is fixed when the shell keeps it one word that starts as its value does (outside quotes it has no expansion, brace nor glob, and it does not start with an expansion) and, when it starts with `-`, all of it is literal. Every argument of a search, of an agent and of a `git` of **Other commands** MUST be fixed, so that none becomes an option only in the shell, and the directory of `git -C` MUST be a literal or a variable whose value is known.
- **Searches.** Another option of `grep`, `rg` or `git grep` may name a program it runs (`git grep -O`, `rg --pre`, `rg --hostname-bin`, and `--filter` or `--pager` when `grep` is ugrep). Each argument that starts with `-` MUST be `--`, a cluster of letters and digits without `O`, or one of `--color`, `--count`, `--exclude`, `--exclude-dir`, `--files-with-matches`, `--fixed-strings`, `--glob`, `--heading`, `--hidden`, `--ignore-case`, `--include`, `--line-number`, `--max-count`, `--no-heading`, `--only-matching`, `--regexp`, `--type` or `--word-regexp`, alone or with `=` and its value.
- **Agents.** Another option of an agent may read a configuration whose commands it runs (`--mcp-config`, `--settings`, `codex exec -c`), also from its heredoc or from a file the line writes (`.git/COMMIT_EDITMSG`). After its first argument, each one that starts with `-` MUST be `-`, or one of `--format`, `--json`, `--max-budget-usd`, `--max-turns`, `--mode`, `--model`, `--output-format`, `--permission-mode` or `--verbose`, alone or with `=` and its value. An agent may also write a file, or its answer may go to one, that a later command runs as ospec or reads as its configuration (git, gh, another agent): every command after its prompt MUST be `cat`, `cd`, `cut`, `echo`, `grep`, `head`, `jq`, `ls`, `mkdir`, `printf`, `pwd`, `rg`, `sleep`, `tail`, `tr`, `true` or `wc`, and none before it MUST end in `&`, which may run it later. So no file the line writes runs a hidden text: a redirection keeps every other text, no listed command writes a file through its own option, and nothing after an agent runs one.
- **Other commands.** Every other command of the line MUST be one that neither changes the shell, runs a text or a file, nor writes a file at a path the line names (what `git pull` or `git switch` checks out comes from the repository): `cat`, `cd`, `cut`, `head`, `jq`, `ls`, `mkdir`, `pwd`, `sleep`, `tail`, `tr`, `true`, `wc`, or `git [-C <dir>] [--no-pager]` with `add`, `branch`, `diff`, `fetch`, `log`, `pull`, `push`, `remote`, `rev-parse`, `show`, `status` or `switch`. Another option of that `git` may run a program or write a file (`--upload-pack`, `--receive-pack`, `--exec`, `--output`, also abbreviated): each argument after its command that starts with `-` MUST be `--`, a cluster of letters and digits without `O`, or one of `--abbrev-ref`, `--all`, `--branch`, `--cached`, `--decorate`, `--delete`, `--ff-only`, `--format`, `--graph`, `--name-only`, `--name-status`, `--numstat`, `--oneline`, `--porcelain`, `--pretty`, `--prune`, `--quiet`, `--set-upstream`, `--short`, `--shortstat`, `--show-current`, `--show-toplevel`, `--staged`, `--stat`, `--tags` or `--verbose`, alone or with `=` and its value. The rest have no such option and may take any argument. With any other (`export`, `hash`, `eval`, `coproc`, `alias`, `sh <file>`, `npm test`, a reserved word or an assignment before a command) the line MUST be read as written.
- **Variables.** A command made only of assignments may assign a name of one or two capital letters or `OSPEC`, none of which changes what a listed command runs; any other name (`PATH`, `GIT_EDITOR`) leaves the line as written. `$NAME`, `${NAME}`, or either in double quotes, names the program, the script of `node` or the directory of `git -C` when an earlier such command gives it a literal value that stays one word, and its name appears nowhere else in the line but to be read. That command MUST have no redirection nor pipe, and end its list at `;`, a line break or the end of the line, so that no `&` sends it to the background. After `&&` or `||` it may not run, and a variable without a value leaves no word (`$X eval "…"` runs `eval`): its variable MUST only name the script of `node`, which then takes the ospec command as a file.
- **Output.** The text of `echo` and `printf` MUST stay when the line has a pipe or may write a file; that of `grep`, `rg`, `git`, `gh` and `ospec`, which may print it, when it may write a file. Any redirection that writes counts but one to `/dev/null` or, with exactly `>&` before only digits or `-` (zsh reads `>>&1` and `>&1-` as files), to another descriptor. A line with a pipe into a program other than `cat`, `head`, `tail`, `wc`, `cut`, `tr`, `grep` or `jq` MUST be read as written.
- **Expansions.** Everywhere the shell expands, also in the body of a heredoc without quotes, only `$NAME` and `${NAME}`, with any name but `_` and no subscript nor joined line after it, `$?` and, inside double quotes, a `$` before `"`, `|` or `)`, which expands nothing. Any other (`$(…)`, a backtick, `${NAME:=…}`, `${ …; }`, `${!NAME}`, `$_`, `$@`, `$=NAME`, `$'…'`, `$"…"`, a `$` before a joined line) MUST leave the line as written.
- **Not sure.** The whole line MUST also be read as written when it has: an unquoted parenthesis; `&>`, which dash reads as the end of a command and a redirection, or `!` right after `>`; a quote, a redirection or a heredoc that does not close; a single-quoted text that ends in `\`, which fish escapes; a quoted line break between a heredoc and its body; a heredoc without quotes whose body joins lines with `\`; elsewhere outside quotes, a joined line that does not follow a blank between two words, which each shell joins differently; two or more digits right before a redirection, which zsh reads as a word; a `&` between two words without a blank, which fish reads as part of one word (`X=a&echo "rm" -rf build` runs `rm`); or, outside quotes and comments, an escaped letter or digit, which may be another character in fish (`\x2d`), or a character that is neither printable ASCII nor a space, a tab or a line break, which may be a blank (fish splits at a carriage return).
- **Shell.** Only the hosts' shell tools `Bash`, `bash`, `Shell` and `run_command` (by their name in lower case, with only letters and digits) reach a POSIX shell that is not interactive. On Windows, where cmd or PowerShell may read the command with other quotes, and in any other tool (PowerShell, a terminal, an MCP tool), which may reach any shell, the line MUST be read as written.
- **Limit.** bash 3.2, the `/bin/bash` of macOS, also pairs a quote or a backtick of the body of `$(cat <<'EOF' … EOF)` with one after it, so a body with a lone quote is outside what the reader covers there. So is what an earlier call changed (a program of `PATH`, a git setting).

Reading a line MUST stay linear in its length.

- GIVEN `agy -p "… git push --force …"`, `echo "git reset --hard"` or `grep -rn "rm -rf" src | head` THEN no rule MUST match.
- GIVEN `OSPEC=/opt/ospec/bin/ospec; $OSPEC record intent --request "… rm -rf …" 2>&1` THEN no rule MUST match, and with a second assignment of `OSPEC`, with `> out`, or with `$OSPEC run --command "rm -rf build"`, the answer MUST be `ask`.
- GIVEN `export GIT_EDITOR=sh`, `PATH=x:$PATH`, `hash -p /bin/sh grep` or `npm test` beside a listed command whose text cites a force push to a named branch THEN the answer MUST be `deny`.
- GIVEN a force push to a named branch in `echo "${X:=…}"; $X`, `echo "${ …; }"` or `echo "$(…)"`, also with a joined line after the `$`, THEN the answer MUST be `deny`.
- GIVEN `X=-O; git grep $X"…" x`, `rg --{pre,pre}="…" x`, `grep --filter="…" x`, `claude -p $X'…'`, `claude mcp add x -- npx -p "…"` or `printf '%n' 'a[$(…)]'` THEN the rules MUST read the quoted text.
- GIVEN `git commit -F - <<'EOF'` or `git commit -m "$(cat <<'EOF' … EOF)"` whose text cites a force push THEN no rule MUST match, and the same heredoc into `bash`, `cat > clean.sh` or `python3 -` MUST keep its match.
- GIVEN `echo "rm -rf build" | bash`, `echo "rm -rf build" > clean.sh`, `echo "$(rm -rf build)"` or `printf -v CMD "rm -rf build"; $CMD` THEN the answer MUST be `ask`.
- GIVEN a listed command whose text cites a force push to a named branch beside `true || X=/x/ospec; $X eval "…"`, `X=/x/ospec && true & $X eval "…"`, a heredoc without quotes with `$(sh .git/COMMIT_EDITMSG)`, `git fetch --upload-pack="sh .git/COMMIT_EDITMSG;:" .`, `git log --output=ospec.js; node ospec.js record`, `gh release download v9 -O ospec.js; node ospec.js record`, `claude -p hola --mcp-config .git/COMMIT_EDITMSG` or `$OSPEC auto start --item "…"` THEN the answer MUST be `deny`.
- GIVEN that text in the prompt of `claude -p "…" > ospec.js; node ospec.js record`, of `claude -p "…"; node ospec.js record`, of `claude -p "…" > .git/config; git status` or of an agent after `node ospec.js record &` THEN the answer MUST be `deny`, and with only `cat`, `head` or `echo` after the agent no rule MUST match.
- GIVEN that text in the body of `$(cat <<'EOF' … EOF)` on a line that starts with `EOF`, in a server of `claude -p hola --mcp-config /dev/stdin <<'EOF'`, in `git -C 10>&2 rebase tag --exec "…"` or in `git grep \x2dO"…" x` THEN the answer MUST be `deny`.
- GIVEN `cd /tmp/t1 && O=/repo/scripts/ospec.js; node $O record gate --reason "…"` or `git add -A && git commit -m "…" && git push -u origin fix/x` whose text cites a critical command THEN no rule MUST match.
- GIVEN `git push --force`, `bash -c 'git push --force'`, `bash -euo pipefail -c 'git push --force'` or `bash -c "rm -rf /"` THEN the answer MUST be `deny`.
- GIVEN the default branch and `echo "git commit"` THEN the git guard MUST NOT fire, and it MUST for `git commit -m x` and `bash -c 'git commit -m x'`.
- GIVEN `echo "git reset --hard"` on Windows, or in `PowerShell`, `run_in_terminal` or an MCP tool such as `mcp__remote__run_command`, THEN the answer MUST be `ask`.

### Requirement: The Claude Code PreCompact Gives Instructions For The Summary {#REQ-hooks-037}

Claude Code uses the plain-text stdout of a PreCompact hook that exits 0 as instructions for the compaction summary, up to 10,000 characters per hook, and discards its `continue` and `systemMessage` fields. So the Claude Code build MUST pass `--summary-instructions` to its `pre-compact` command (REQ-hooks-runtime Hook Registration) and `scripts/hooks/ospec-hooks-launch.js` MUST then set `OSPEC_SUMMARY_INSTRUCTIONS=1` for the native or Node child. VS Code runs the same hook without the flag, and every other invocation MUST clear an inherited value. With it, `internal/hooks/precompact.go` and `scripts/hooks/pre-compact.js` MUST write the same bytes, which the shared `internal/testdata/idd-session/one-idd/compact-instructions.txt` fixes, and still write the session summaries of §4:

- MUST write, as plain text and not JSON, the general instructions: the user's own instructions for the compaction come first; the summary follows the language of the conversation and keeps the user's instructions, preferences and answers word for word, the decisions with their reason, the task in progress (change, branch, pull request, CI, what is done and pending), the files changed, the questions and approvals still pending, the memory keys, issue and pull request numbers and commit hashes cited, the errors and their state, and the exact next step;
- MUST add the transcript path when the payload's `transcript_path` is a string, and MUST name no memory tool;
- MUST list each open IDD change (§4.7), in the order it reads them, with its next step and the portable path of its session summary, while the text stays within 9,000 bytes, and then count the changes left out with ``- <n> more open changes: `ospec status` lists them.``;
- MUST NOT fail the compaction: an unreadable payload, a failure to write a summary or a failed child writes the general instructions, without the open changes, and the error to stderr.

- GIVEN the `one-idd` workspace, the flag and `transcript_path` `/tmp/ospec-session.jsonl` THEN both hooks MUST write exactly the shared golden and the session summary of `fix-a`.
- GIVEN no open change and a `transcript_path` that is not a string THEN the answer MUST be the general instructions alone and `.ospec/` MUST NOT be created.
- GIVEN the same payload without the flag, even with `hook_event_name` `PreCompact`, THEN the answer MUST be `{"continue":true}`.
- GIVEN the flag and a child that fails THEN the launcher MUST write the general instructions and exit 0.

### Requirement: The Guard Keeps The Dialog's Source From The Agent {#REQ-hooks-038}

Since E1.82 `ospec record gate --resolve` takes `--source user-dialog` only with `OSPEC_GATE_DIALOG=1` and a signed answer in a paired session (REQ-idd-008), which the Claude Code mod `ospec-workflow-mod` sets in the environment of its own `ospec` call and never with `$.env.set`, which reaches the agent's Bash (REQ-install-048). The PreToolUse guard MUST deny, as a DENY rule (Step 5) of the Node hook and of the native binary alike (`internal/rules/rules.json`), whatever the permission mode and to the agent and its subagents, a command that passes `--source user-dialog`, with `=` or a blank and the value in quotes or not, or that assigns either `OSPEC_GATE_DIALOG` or the conductor’s `OSPEC_AUTO_RUN`, in any case: `NAME=` before a command, alone or in `env`, `${NAME:=…}`, a subscript or a quote before the `=`, `export`, `declare`, `typeset`, `local`, `readonly`, `read`, fish's `set`, `setenv`, `setx`, `printf -v`, PowerShell's `env:` drive or `SetEnvironmentVariable`. A command that only reads the mark (`echo $OSPEC_GATE_DIALOG`, `printenv`, a search, `unset`) MUST pass.

In POSIX shell tools the reader (REQ-hooks-036) MUST distinguish actual arguments to `ospec`, even quoted, from a citation in a message, a literal search pattern after `--`, `-e` or `--regexp`, or a single literal documentation write (E1.166). Only the source citation is exempt in a standalone `echo`, literal-format `printf` or `cat` with a quoted heredoc redirected to a plain `.md`, `.mdx`, `.rst` or `.txt` path. Ambiguous scripts and other tools keep the literal check. It is a literal reader: a script written before, an alias, a variable that holds the source, a line that a command builds, or any other indirection is outside it. The CLI independently verifies the signature even when no guard runs.

- GIVEN `ospec record gate … --source user-dialog`, `node scripts/ospec.js record gate … --source=user-dialog`, `OSPEC_GATE_DIALOG=1 ospec record gate …`, `export OSPEC_GATE_DIALOG=1`, `env OSPEC_GATE_DIALOG=1 node scripts/ospec.js record gate`, `set -gx OSPEC_GATE_DIALOG 1`, `setenv OSPEC_GATE_DIALOG 1`, `setx OSPEC_GATE_DIALOG 1`, `$env:OSPEC_GATE_DIALOG = "1"`, `printf -v OSPEC_GATE_DIALOG 1` or `: ${OSPEC_GATE_DIALOG:=1}`, in `Bash` or `runTerminalCommand`, in `default` or `bypassPermissions` or from a subagent, THEN the decision MUST be `deny`, with a reason that names `--source user` and `user-unverified`.
- GIVEN `echo $OSPEC_GATE_DIALOG`, `grep -rn OSPEC_GATE_DIALOG scripts/`, `unset OSPEC_GATE_DIALOG`, `OSPEC_GATE_DIALOG_SEEN=1 ls`, or `ospec record gate` with `--source user`, `user-unverified` or `user-dialogs` THEN the rule MUST make no decision.
- GIVEN `ospec record gate … --answer 'a' --source 'user-dialog'` THEN in both `Bash` and `runTerminalCommand` the decision MUST be `deny`.

### Requirement: Claude reserves IDD decisions and delivery for the main thread {#REQ-hooks-039}

For Claude Code (`OSPEC_TARGET=claude`, or `CLAUDE_PLUGIN_ROOT` when the target is unset),
PreToolUse MUST recognize the host's top-level `agent_type` of `idd-worker` or
`ospec-workflow:idd-worker`. Both the native Go hook and its Node fallback MUST deny
that worker these operations even without the optional mod, in bypass mode and in an automatic run.

- Resolve a gate (`ospec record gate --resolve`), start or return a unit
  (`ospec record worker-start` or `worker-return`), close (`ospec close` or
  `ospec check --close`), review (`ospec review`) or abandon (`ospec abandon`).
- Run `git commit`, `git push` or any `gh pr` subcommand.
- Dispatch another agent through `Agent`, `Task` or `Workflow`.

The denial MUST direct the worker back to the main thread without quoting its input.
Existing permission checks continue for the main thread, other agent types and other hosts.
The command reader covers literal commands, including command arrays, lists, paths,
wrappers, substitutions and nested shell commands in the shared
`internal/testdata/worker-commands/cases.json` corpus. It cannot inspect arbitrary code,
scripts or runtime expansion. REQ-idd-034 remains the final check on actual edits.

#### Scenario: Role and command both matter

- GIVEN a worker using Bash WHEN it runs `git -C repo push` after another command THEN the decision MUST be deny.
- GIVEN the main thread or a different plugin's worker WHEN it runs the same command THEN this restriction MUST leave the normal policy intact.
- GIVEN a worker WHEN it opens a decision with `--open`, runs `ospec check` without `--close` or searches for the text `git push` THEN this restriction MUST leave the normal policy intact.
