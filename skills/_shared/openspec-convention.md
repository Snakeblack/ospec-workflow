# OpenSpec File Convention

The layout every SDD phase reads and writes under `openspec/`.

## Directory Structure

```
openspec/
├── config.yaml          # project context, rules, routing and gates
├── specs/               # the behavior the system has today
│   └── {domain}/
│       └── spec.md
└── changes/             # one folder per change in flight
    ├── archive/         # closed changes, as YYYY-MM-DD-{change-name}/
    └── {change-name}/
        ├── state.yaml          # where the change resumes from
        ├── exploration.md      # sdd-explore, when it ran
        ├── proposal.md         # sdd-propose
        ├── proposal-lite.md    # sdd-propose on the lite route
        ├── specs/              # sdd-spec; sdd-clarify adds ## Clarifications
        │   └── {domain}/
        │       └── spec.md     # a delta for a known domain, a full spec for a new one
        ├── design.md           # sdd-design
        ├── tasks.md            # sdd-tasks; sdd-apply ticks it off
        ├── apply-progress.md   # sdd-apply
        ├── verify-report.md    # sdd-verify
        └── archive-report.md   # sdd-archive, before the folder moves
```

Foundation docs for empty projects live beside OpenSpec:

```text
docs/
├── product/
├── architecture/
├── roadmap.md
└── references/
    ├── raw/
    └── processed/
```

## Artifact File Paths

| Writer | What it does | Path |
|---|---|---|
| runtime | projects `phases.*`, `status`, `last_updated` and `blocking_questions` from each phase result | `openspec/changes/{change-name}/state.yaml` |
| orchestrator | writes `route`, `owner`, approvals, assumptions, fingerprints, gate audits and hook audits; repairs the state | `openspec/changes/{change-name}/state.yaml` |
| a phase | writes only the blocks its skill names, such as `verify_lineage` or `gates.quality-gates` | `openspec/changes/{change-name}/state.yaml` |
| sdd-init | creates the project's OpenSpec layout | `openspec/config.yaml`, `openspec/specs/`, `openspec/changes/`, `openspec/changes/archive/` |
| foundation | creates or updates the foundation docs | `docs/product/**`, `docs/architecture/**`, `docs/references/**`, `docs/roadmap.md`, `docs/roadmap-gaps.md`, `openspec/config.yaml`, `idd/config.yaml` (approved) |
| sdd-explore | writes the exploration when the change has a name | `openspec/changes/{change-name}/exploration.md` |
| sdd-propose | writes the proposal | `openspec/changes/{change-name}/proposal.md` |
| sdd-propose (lite) | writes the lite proposal | `openspec/changes/{change-name}/proposal-lite.md` |
| sdd-spec | writes one spec per domain | `openspec/changes/{change-name}/specs/{domain}/spec.md` |
| sdd-clarify | appends `## Clarifications` and edits the requirements they settle | `openspec/changes/{change-name}/specs/{domain}/spec.md` |
| sdd-design | writes the design | `openspec/changes/{change-name}/design.md` |
| sdd-tasks | writes the task list | `openspec/changes/{change-name}/tasks.md` |
| sdd-apply | marks tasks `[~]` or `[x]` | `openspec/changes/{change-name}/tasks.md` |
| sdd-apply | writes and merges its progress | `openspec/changes/{change-name}/apply-progress.md` |
| sdd-verify | writes the verification report | `openspec/changes/{change-name}/verify-report.md` |
| sdd-archive | writes the archive report | `openspec/changes/{change-name}/archive-report.md` |
| archive transaction | moves the change folder, following the plan sdd-archive emitted | `openspec/changes/{change-name}/` → `openspec/changes/archive/YYYY-MM-DD-{change-name}/` |
| archive transaction | writes the merged specs that sdd-archive prepared inside the change | `openspec/specs/{domain}/spec.md` |
| sdd-baseline | appends one line per finished batch | `openspec/specs/_baseline/manifest.md` |
| sdd-baseline | appends one line per indexed domain | `openspec/specs/_baseline/index.md` |
| sdd-baseline | writes the spec of a domain that has none, never over an existing file | `openspec/specs/{domain}/spec.md` |

**Spec ownership rule**: `sdd-baseline` seeds empty domains — it writes `openspec/specs/{domain}/spec.md` only when that file does not yet exist. `sdd-archive` owns evolving specs — it merges delta specs into `openspec/specs/{domain}/spec.md` for domains that already have baseline or prior specs. `sdd-baseline` MUST NEVER write where `openspec/specs/{domain}/spec.md` already exists, regardless of whether the file was created by baseline or by archive.

## Reading Artifacts

| Artifact | Read it from |
|---|---|
| Proposal | `openspec/changes/{change-name}/proposal.md` |
| Lite proposal | `openspec/changes/{change-name}/proposal-lite.md` |
| Change specs | every domain folder under `openspec/changes/{change-name}/specs/` |
| Design | `openspec/changes/{change-name}/design.md` |
| Tasks | `openspec/changes/{change-name}/tasks.md` |
| Apply progress | `openspec/changes/{change-name}/apply-progress.md` |
| Verify report | `openspec/changes/{change-name}/verify-report.md` |
| State | `openspec/changes/{change-name}/state.yaml` |
| Project config | `openspec/config.yaml` |
| Main specs | `openspec/specs/{domain}/spec.md` |
| Foundation | `docs/product/brief.md`, `docs/architecture/technical-baseline.md`, `docs/roadmap.md` |

## Route Artifact Preconditions

`openspec/changes/{change-name}/state.yaml` `route.actual_route` is the
authoritative identity for a persisted change. Phase launch arguments may only
confirm that identity; a conflicting route blocks the transition instead of
selecting another contract.

| Persisted route contract | Phase to start | Required predecessor artifact |
|---|---|---|
| `lite` | `sdd-tasks` | `proposal-lite.md` |
| `lite` or standard route | `sdd-apply` | `tasks.md` |
| `lite` or standard route | `sdd-verify` | `apply-progress.md` |
| `lite` or standard route | `sdd-archive` | `verify-report.md` |
| Route declaring `sdd-spec` | `sdd-spec` | `proposal.md` |
| Route declaring `sdd-design` | `sdd-design` | `specs/**/spec.md` |
| Route declaring `sdd-design` | `sdd-tasks` | `design.md` |

The five-phase lite route is `sdd-propose → sdd-tasks → sdd-apply → sdd-verify → sdd-archive`.
Its legitimate absence of `proposal.md`,
change-local specs, and `design.md` is never satisfied with filler artifacts.
Routes that declare specification or design phases retain their corresponding
preconditions.

## Writing Rules

- Create the change folder before the first artifact goes into it.
- When the file is already there, read it and update it; never write over it
  unread.
- A change folder that already holds artifacts means the change continues; pick
  up from what is on disk.
- The `rules` of `openspec/config.yaml` add the project's constraints for each
  phase.
- New capabilities stay change-local in `openspec/changes/{change-name}/specs/{domain}/spec.md` until `sdd-archive` promotes them into `openspec/specs/{domain}/spec.md`
- A phase does not write `phases.*`, the top-level `status` or `last_updated`
  in `state.yaml`: the runtime projects them from the phase's
  `json:result-envelope`. A phase writes there only the blocks its skill names.
- `proposal-lite.md` is valid only for lite-mode changes. If the work escalates to standard SDD, preserve `proposal-lite.md` as audit context and create `proposal.md` for the full workflow.

## Config File Reference

```yaml
# openspec/config.yaml
schema: spec-driven

context: |
  Tech stack: {detected}
  Architecture: {detected}
  Testing: {detected}
  Style: {detected}

rules:
  foundation:
    - Ask at most four questions per round, each with a recommended answer
    - Do not generate application code before scaffold/project setup is approved
  proposal:
    - Say how to roll back a change that carries risk
  specs:
    - Write every scenario as Given, When, Then
    - Mark each obligation with an RFC 2119 keyword
  design:
    - Draw a sequence diagram for a flow across several components
    - Give the reason behind each architecture decision
  tasks:
    - Number tasks by phase (1.1, 1.2, 2.1)
    - Size each task to fit in one session
  apply:
    - Match the patterns the code already uses
    tdd: false           # true turns on red, green, refactor
    test_command: ""
  verify:
    test_command: ""
    build_command: ""
    coverage_threshold: 0
  archive:
    - Ask before merging a delta that removes requirements
```

### `capabilities:` Block

The `capabilities:` block in `config.yaml` is a block-sequence list of project technologies and tools.
- Schema:
  - `name`: string (required) - name of the capability (e.g., `angular`, `postgres`)
  - `version`: string (optional) - specific version (e.g., `"17"`)
  - `source`: string (optional) - defaults to `"declared"`
- If the block is absent or empty, it is a strict no-op.

Example:
```yaml
capabilities:
  - name: angular
    version: "17"
    source: declared
  - name: postgres
```

## Registry Cache Skill-Entry Schema

Skill entries cached in `.ospec/cache/skill-registry.cache.json` include their associated capabilities:

```json
{
  "id": "angular",
  "path": "skills/angular/SKILL.md",
  "triggers": ["angular"],
  "compact_rules": [
    "Always prefer standalone components over NgModule-based declarations."
  ],
  "capabilities": ["angular"]
}
```

## runSessionStart Result Fields

The session-start hook (`runSessionStart`) surfaces configuration parameters to the orchestrator:

| Field | Type | Description |
|---|---|---|
| `status` | string | Hook status (`"ok"`, `"error"`) |
| `ospecDetected` | boolean | `true` if OpenSpec is initialized |
| `registry` | object | Status of the skill registry cache |
| `baseline` | object | Baseline status and hint (optional) |
| `security` | object | Security warnings and alerts (optional) |
| `capabilities` | string[] | List of active capability names (omitted when empty or absent) |

## Archive Structure

An archived change lives at
`openspec/changes/archive/YYYY-MM-DD-{change-name}/`, dated with the day it
was archived in ISO format. The archive is the change's audit trail: nothing in
it is ever edited or deleted.

## Route and Gate Audit Fields in `state.yaml`

The orchestrator writes route and gate audit fields to `state.yaml` as part of the routing dispatch (see `agents/sdd-orchestrator.agent.md §Route Selection & Dispatch`).

### `route:` block

Written **before** the first phase of the selected route executes.

```yaml
route:
  intended_route: standard          # route name selected by condition evaluation
  actual_route: standard            # differs from intended only on explicit user override
  route_rationale: "classification=normal; project.status=active -> standard"
  validated: true                   # result of validateRouteTable(routes).valid
  validation_errors: []             # non-empty when validateRouteTable returned errors
```

| Field | Type | Description |
|-------|------|-------------|
| `intended_route` | string | Route name selected by top-to-bottom condition evaluation |
| `actual_route` | string | Route actually executed; differs from `intended_route` only when the user manually overrides after route selection |
| `route_rationale` | string | Non-empty prose explaining which condition matched and why |
| `validated` | boolean | `true` when `validateRouteTable` returned `valid: true` for the parsed table |
| `validation_errors` | string[] | Errors returned by `validateRouteTable`; empty array on clean table |

### `gates:` block

Written at each gate's hook point during route execution.

```yaml
gates:
  clarify:
    status: done           # pending | blocked | done | skipped
    questions_asked: 2
  4r-review-gate:
    status: done
    on_blocker: advisory   # advisory (default) | halt
    findings_summary: "0 BLOCKER, 1 WARNING"
    surfaced_to_user: true
    schema_version: 1      # optional; absent on legacy/pre-change state
    classification: normal # normal | high-risk
    evidence:
      schema_version: 1
      fingerprint: "sha256:..."
      sources: {}          # normalized facts/references; never raw diff
    generalist:
      status: clear
      specialists: []
      reason: "No specialist signal."
    dimensions:            # exactly risk, reliability, resilience, readability
      risk: { selected: false, reasons: [{ code: no-risk-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
      reliability: { selected: false, reasons: [{ code: no-reliability-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
      resilience: { selected: false, reasons: [{ code: no-resilience-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
      readability: { selected: false, reasons: [{ code: no-readability-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
  quality-review-gate:     # live v2; do not write alongside 4r-review-gate on same change
    status: done
    schema_version: 2
    classification: normal
    selected_domains:
      trust: { selected: false, reasons: [{ code: no-trust-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
      runtime: { selected: false, reasons: [{ code: no-runtime-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
      evolution: { selected: false, reasons: [{ code: no-evolution-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
      efficiency: { selected: false, reasons: [{ code: no-efficiency-signal, source: classifier, detail: "No positive signal", precedence: 5 }] }
    router:
      classification_status: sufficient
      added_domains: []
      reason: "No specialist signal."
```

Gate `status` values:

| Value | Meaning |
|-------|---------|
| `pending` | Gate has not yet run for this change |
| `blocked` | Gate returned `status: blocked`; waiting for user input |
| `done` | Gate completed successfully |
| `skipped` | Gate was explicitly skipped (e.g. clarify skipped for lite+trivial) |

Gate-specific fields (optional, vary by gate):

| Gate | Field | Description |
|------|-------|-------------|
| `clarify` | `questions_asked` | Number of clarification questions answered |
| `4r-review-gate` | `on_blocker` | Policy applied to BLOCKER findings (`advisory` default) |
| `4r-review-gate` | `findings_summary` | Human-readable count of findings by severity |
| `4r-review-gate` | `surfaced_to_user` | `true` when BLOCKER/CRITICAL findings were shown via the active host question protocol |
| `4r-review-gate` | `schema_version`, `classification`, `evidence`, `generalist`, `dimensions` | Optional schema-v1 selective-review audit; absence is valid legacy state |
| `quality-review-gate` | `schema_version`, `classification`, `selected_domains`, `router`, `lineage` | Live v2 quality gate; mixed gate keys fail closed; `quality-review-ambiguity-unresolved` is not an SDD phase blocker type |

New gate runs read-merge-write these optional audit fields and preserve unrelated historical fields. Contract-invalid input records `status: blocked`, `blocker_reason: contract-remediation`, and allowlisted `validation_error_codes`, then dispatches neither specialists nor archive. Readers MUST accept legacy gate objects without audit fields and MUST NOT invent reasons or rewrite archived state.

An active bounded review MAY add `lineage` beneath the gate. The pure reducer owns immutable genesis and IDs, one-shot lens records, frozen findings, fixed line/attempt budget, pending operation, correction/validation history, non-blocking follow-ups, and terminal reason. Adapters MUST persist a pending mutation before dispatch and MUST NOT reconstruct or reset reducer-owned fields. `unknown` moves the lineage to `reconciliation-required`, where only exact status reconciliation is legal. Verify, delivery, and archive are read-only identity checks. A new review requires a distinct successor lineage with terminal predecessor link and approval reference; a legacy gate cannot gain bounded authority retroactively.

### `gates.quality-gates:` block

Written by `sdd-verify` (Step 9a) **only when `quality_gates:` is declared** in
`openspec/config.yaml`. This block is a sibling of `gates.clarify` and
`gates.4r-review-gate` (legacy v1) or `gates.quality-review-gate` (live v2) at the same YAML indentation level. Mutable state with both review gate keys fails closed.

When `quality_gates:` is absent, this block MUST NOT be written to `state.yaml`.

**Naming asymmetry (intentional)**: the **config** key is snake_case
`quality_gates:` (YAML config convention, alongside `rules:`, `hooks:`), while
the **state** gate name is kebab-case `gates.quality-gates` (matches the sibling
state gate names `clarify`, `4r-review-gate` (legacy), `quality-review-gate` (live)). This is deliberate, not a typo.

```yaml
gates:
  quality-gates:
    status: pass | fail | skipped         # 'fail' also covers a required-halt 'error'
    evaluated_at: <ISO 8601 UTC timestamp>
    override:                              # present ONLY when user forced archive with justification
      timestamp: <ISO 8601 UTC timestamp>
      justification: "<verbatim user text>"
    gates:
      tests:
        status: pass | fail | skipped | error
        required: true
        on_fail: halt
        detail: "coverage 72% < minimum 80%"   # present only when informative
      lint:
        status: error                          # command could not run / timed out
        required: true
        on_fail: halt
        detail: "command timed out after 120000ms"
      architecture:
        status: skipped
        required: false
        on_fail: advisory
        detail: "command not configured"
      security:
        status: pass
        required: false
        on_fail: advisory
```

`gates.quality-gates` field reference:

| Field | Level | Type | Description |
|-------|-------|------|-------------|
| `status` | top-level | `pass \| fail \| skipped` | Aggregate status: `fail` if any halt-required gate `fail`/`error`; `skipped` if all gates skipped; `pass` otherwise |
| `evaluated_at` | top-level | string | ISO 8601 UTC timestamp when evaluation completed |
| `override` | top-level (optional) | object | Present only when the user forced archive past a failed halt gate |
| `override.timestamp` | override | string | ISO 8601 UTC timestamp of the override decision |
| `override.justification` | override | string | Verbatim user-provided justification text |
| `gates.{name}.status` | per-gate | `pass \| fail \| skipped \| error` | Gate-level evaluation result. `error` = command could not run / timed out / non-numeric exit code — distinct from a quality `fail` |
| `gates.{name}.required` | per-gate | boolean | Value from parsed policy |
| `gates.{name}.on_fail` | per-gate | `advisory \| halt` | Value from parsed policy |
| `gates.{name}.detail` | per-gate (optional) | string | Present only when informative (e.g., coverage below threshold, command not configured, command timed out) |

Top-level `status` aggregation rules (checked in order):

| Condition | Top-level status |
|-----------|-----------------|
| Any gate with `required: true, on_fail: halt` has status `fail` OR `error` | `fail` |
| All gates skipped (no commands configured) | `skipped` |
| Otherwise (at least one `pass`; or a mix of `pass`/`skipped` with no halt fail/error) | `pass` |

The `override` sub-block is added by the **orchestrator** (never by `sdd-verify`)
when the user forces archive dispatch past a failed halt gate. The orchestrator
MUST also append an `## Override` section to `verify-report.md` with the same
timestamp and justification before dispatching `sdd-archive`.

### `lifecycle_hooks:` block

Written **incrementally** by the orchestrator into `state.yaml` immediately after each lifecycle event's actions complete (see `agents/sdd-orchestrator.agent.md §Lifecycle Hook Dispatch`).  This block is a sibling of `gates:` at the same YAML indentation level.

```yaml
lifecycle_hooks:
  before-change:
    status: done               # done | failed | skipped
    actions:
      - type: load-skill
        skill: skills/sec/SKILL.md
        outcome: success       # success | failed | skipped
        policy: advisory       # advisory | halt  (mapped from on_failure)
  before-task:                 # repeated event → indexed occurrences[]
    status: done               # worst status across all occurrences
    occurrences:
      - index: 0               # 0-based invocation index
        batch: 1               # sdd-apply batch number
        status: done
        actions:
          - type: run-command
            command: npm run lint
            outcome: success
            policy: advisory
  before-verify:
    status: failed
    actions:
      - type: run-command
        command: npm run preflight
        outcome: failed
        policy: halt
        message: "exit code 1" # present only on failed actions
```

`lifecycle_hooks:` field reference:

| Field | Location | Type | Values / Description |
|-------|----------|------|----------------------|
| `status` | event or occurrence level | string | `done` — all actions succeeded (advisory failures OK); `failed` — a `halt` action failed; `skipped` — event does not apply to this route, or all actions were skipped |
| `actions[].type` | action | string | `load-skill` \| `load-rules` \| `run-command` |
| `actions[].outcome` | action | string | `success` \| `failed` \| `skipped` |
| `actions[].policy` | action | string | `advisory` \| `halt` (maps from `on_failure`; default `advisory`) |
| `actions[].message` | action (optional) | string | Present only on failed actions; contains error detail |
| `actions[].skill` | `load-skill` | string | Path to the skill file (relative to repo root) |
| `actions[].rules` | `load-rules` | string | Verbatim rules text |
| `actions[].command` | `run-command` | string | Command string that was issued |
| `occurrences[].index` | `before-task` | number | 0-based firing index across all apply batches |
| `occurrences[].batch` | `before-task` | number | `sdd-apply` invocation batch number |

**Write rules**:
- Write immediately after each event completes (do NOT defer to route end).
- For `before-task`, read the existing entry from `state.yaml` and pass it as `opts.existing` to `buildAuditEntry` to append; never overwrite prior occurrences.
- When `eventAppliesToRoute(event, routePhases)` returns `false`, write `{status: skipped, actions: []}` at route start.
- Use field names exactly as shown; do NOT include `on_failure` in the audit shape (`on_failure` is a config-only field; the audit uses `policy`).

## `hooks:` Block in `openspec/config.yaml`

The optional `hooks:` key in `openspec/config.yaml` declares lifecycle actions that the orchestrator fires at SDD phase boundaries.  Absence of this key is a no-op; route execution is identical to the pre-hooks baseline.

```yaml
hooks:                              # OPTIONAL top-level map; absent = no-op
  before-change:                    # event key ∈ taxonomy; unknown keys are silently ignored
    - type: load-skill              # load-skill | load-rules | run-command
      skill: skills/sec/SKILL.md    # REQUIRED for load-skill (path from repo root)
      on_failure: advisory          # advisory (default) | halt
  before-implementation:
    - type: run-command
      command: npm run preflight    # REQUIRED for run-command
      on_failure: halt
  before-verify:
    - type: load-rules
      rules: "Coverage must be >= 80% before sign-off."  # REQUIRED for load-rules
      on_failure: advisory
```

`hooks:` schema reference:

| Key | Level | Type | Required | Description |
|-----|-------|------|----------|-------------|
| `hooks` | top-level | object | No | Map of event keys → action arrays. Absent = no-op. |
| `hooks.{event}` | event | array | No | List of actions to fire at this boundary. Unknown event keys are silently ignored. |
| `hooks.{event}[].type` | action | string | Yes | `load-skill` \| `load-rules` \| `run-command` |
| `hooks.{event}[].skill` | action | string | For `load-skill` | Path to a skill file, relative to repo root. |
| `hooks.{event}[].rules` | action | string | For `load-rules` | Verbatim rules text injected into the sub-agent prompt. |
| `hooks.{event}[].command` | action | string | For `run-command` | Shell command string issued via the orchestrator's execute tool. |
| `hooks.{event}[].on_failure` | action | string | No | `advisory` (default) or `halt`. `advisory` — log and continue; `halt` — surface a Retry/Override/Abort gate before crossing the boundary. |

**Valid event keys** (7 total): `before-change`, `before-implementation`, `before-task`, `before-commit`, `before-verify`, `after-verify`, `after-archive`.

Pass the result of `{{ospec-runtime}}/bin/ospec sdd parseHooksBlock` to `{{ospec-runtime}}/bin/ospec sdd validateHooksBlock` for advisory validation.
