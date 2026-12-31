# IDD Specification

## Purpose

IDD (impact-driven development) is the change workflow in which the impact of a
change on what the project knows decides how much ceremony it gets, and recorded
evidence decides when it is done. The `ospec` CLI derives signals, obligations
and transitions; the model decides content. SDD remains an optional mode that
shares the repository with IDD. The machine-readable catalog lives in
`scripts/lib/idd-contract.js` and MUST stay in parity with this spec.

## Requirements

### Requirement: Workflow Mode Resolution And Coexistence {#REQ-idd-001}

Each change MUST run in exactly one mode, `idd` or `sdd`. The mode MUST resolve
from the change's own `mode`, else from `mode` in `idd/config.yaml`
(REQ-idd-013), else from the default, which is `idd` since E1.6 made IDD the
default entry. A change MUST keep the mode it started with until it is
closed or archived. IDD tooling MUST NOT read or write `openspec/changes/`,
except `ospec snapshot`, which lists only the directory names of both trees
(REQ-idd-026), and SDD tooling MUST NOT treat `idd/` as holding SDD changes. No SDD requirement
changes because IDD exists.

#### Scenario: Change mode wins over project mode

- GIVEN `mode: sdd` in `idd/config.yaml`
- AND a change whose state declares `mode: idd`
- WHEN the mode of that change is resolved
- THEN it MUST resolve to `idd`

#### Scenario: Absent configuration resolves to IDD

- GIVEN a project without `mode` in `idd/config.yaml` and a new change without
  `mode`, even when the project has an `openspec/` directory
- WHEN its mode is resolved
- THEN it MUST resolve to `idd`

#### Scenario: SDD changes in flight are untouched

- GIVEN an active SDD change under `openspec/changes/`
- WHEN the project sets `mode: idd` in `idd/config.yaml`
- THEN that change MUST finish in SDD with its current state and artifacts

### Requirement: IDD Change Layout {#REQ-idd-002}

An IDD change MUST live in `idd/<change-id>/` at the project root, where
`<change-id>` is kebab-case. The directory MUST hold `state.yaml` and, only when
the `living-doc` obligation is active, `change.md`. Closing a change MUST move it
to `idd/archive/<YYYY-MM-DD>-<change-id>/`. `idd/` holds the IDD configuration
and change state, including the index of archived answers in `idd/facts.yaml`
(REQ-idd-018). Canonical specs and architecture documents stay outside it. `openspec/`
belongs to the SDD mode: IDD MUST NOT keep its configuration, state or
artifacts there.

#### Scenario: IDD writes nothing under openspec

- GIVEN a project with an `openspec/` directory
- WHEN an IDD change is opened, recorded and closed
- THEN every file IDD writes MUST be under `idd/`

#### Scenario: Trivial change creates no document

- GIVEN a change whose only obligation is `checks-pass`
- WHEN it is opened and closed
- THEN `idd/<change-id>/` MUST NOT contain `change.md` at any point

#### Scenario: Closed change is archived by date

- GIVEN a change `fix-login-timeout` closed on 2026-10-05
- WHEN the close completes
- THEN its directory MUST be `idd/archive/2026-10-05-fix-login-timeout/`

### Requirement: CLI-Owned Minimal State {#REQ-idd-003}

`state.yaml` MUST declare `schema` as `idd-state/v1` and hold only `change`, `mode`,
`status` (`open`, `closed` or `abandoned`, REQ-idd-028), optional `worker` (the active unit, path groups and initial Git tree, REQ-idd-034), optional `pause_reason` (nonblank text, REQ-idd-011), `intent` (`kind` in `bug`, `feature`,
`refactor`, `docs`, plus `summary` and `acceptance`, and optionally the original
`request` with `requested_at`, the time it was first recorded, E1.77), `facts` (the open-facts declaration of REQ-idd-018: either `open`,
the list of open questions, `basis`, why none is open, or `coverage` for a
feature), `assumptions` (text recorded with `ospec record assumption`), optionally `changelog_line` (the one line of text `ospec record changelog` declares, REQ-idd-025), `commit_message` (the `subject` and optional `body` `ospec record commit-message` declares, REQ-idd-025), `completes` (the id of the closed change a follow-up completes, never its own, REQ-idd-025) and `risk_raise` (the `level` the model raised the change to with `ospec record risk`, `standard` or `high`, and its `reason`, REQ-idd-035), `signals` (each with `id`, `reason` and `source`, `declaration` or
`diff`, and the turn count of its record, `recorded_turn`, which a signal
recorded before the turn fence covered retractions lacks, REQ-idd-008), `obligations` (each with `id`, `signal`, `status` in `pending`,
`satisfied`, `withdrawn`, the `evidence` ids that satisfy it and, when
withdrawn, `withdrawn_reason`), `gates` (each with `id`, `status` `open` or
`resolved`, an optional `reason`, when resolved, `answer`, `source` and, since
E1.77, `resolved_at`, the time of the answer, and, for
`checks-changed`, the `checks` it approves, each with its `name` and `command`
and, for a check scoped to paths (REQ-idd-014), its `paths`,
and the `config` it approves, its `strict_tdd`, `impact` and `contracts`, which
an entry recorded before E1.53 lacks, for `base-moved`, the move it asks
about (REQ-idd-014): `from`, `to`, `commits`, `paths` and `archived`, for `abandon`, the `reason` and optionally
`superseded_by`, the id of the change that replaces this one (REQ-idd-028), and, since E1.49, the turn counts of its
opening and answer, `opened_turn` and `resolved_turn`, and for an answer the
turn fence kept as `user-unverified` the `declared_source` `user` and the
`unverified_reason` (REQ-idd-008), and, since E1.107, the `recommendations`
of its questions and, for a `delegated` answer, the `run` (REQ-idd-030)) and
`evidence` (each with `id`, `kind`, `obligation` and `recorded_at`, plus the
`detail` that names the runs behind run evidence), and optionally `base` (the
commit the change started from, or null outside git), `base_moves` (each move
of the base the user approved, REQ-idd-014, oldest first, with its `from`,
`to`, `reason` and `moved_at`; `base` MUST be the `to` of the last one), `plan` (the plan
`ospec signals` was declared, REQ-idd-012: `paths`, `work_units`, `decision`
and `operations`, plus `decisions`, the texts of `--decision`, once there is
one), `retracted` (each declared signal retracted under
REQ-idd-006, with its `id`, `reason`, `source` and `retract_reason`, plus
`confirmed_by`, `hits`, `answer`, `answer_source` and, since E1.77,
`resolved_at` when the user's answer retracted it, and the turn fence of that
answer, REQ-idd-008: `recorded_turn` and `resolved_turn` and, for an answer
kept `user-unverified`, `declared_source` `user` and `unverified_reason`), `impacts`
(each declared architecture reference of REQ-idd-020, with its `kind`, `adr` or
`scenario`, its `id`, its `impact`, null until declared, the `reason` once
declared, the `previous` impacts it was raised from, oldest first, each with
its `impact` and `reason` (REQ-idd-020), and, for an ADR amended or
superseded, the `record` that does it),
`attestations` (the manual evidence of a fitness function no command checks,
REQ-idd-022: one per declared reference, with its `kind`, `id`, `evidence` and
`recorded_at`), `runs` (each
CLI-observed execution of REQ-idd-014), `reviews` (the trust review
lineages of REQ-idd-016, oldest first), `incomplete_reviews` (the optional
history of partial coverage by request, REQ-idd-016) and `advisory_corrections` (the
advisory correction of an approved review, REQ-idd-016: at most one per
lineage, with its `lineage_id`, `status`, `finding_ids`, `paths`,
`changed_lines`, `candidate_tree`, `diff_hash`, `recorded_at` and, once
decided, the `validation` it got), plus `closed_at` once the change is
closed (REQ-idd-017), an ISO 8601 UTC timestamp, since it names the archive. A state without `base`, `base_moves`, `plan`, `retracted`, `impacts`,
`attestations`, `runs`, `reviews`, `advisory_corrections`, `facts`, `assumptions`, `changelog_line`, `commit_message`, `completes`, `pause_reason` or `risk_raise`, and a request or an answer without its time, MUST stay valid, as the states written before they existed. `requested_at` and `resolved_at` MUST be ISO 8601 UTC timestamps, and only of a request or of a resolved answer. While the
`ambiguous-intent` gate is open, `intent.kind`, `intent.summary` and
`intent.acceptance` MUST be null, `intent.request` MUST hold the original
request, and `signals` and `obligations` MUST be empty. `state.yaml` MUST be
written as JSON, which is valid YAML 1.2. Only the `ospec` CLI MAY write
`state.yaml`, and every write MUST be atomic. The model MUST NOT edit it.

#### Scenario: Satisfied obligation names its evidence

- GIVEN a state whose obligation `repro-test` has status `satisfied`
- WHEN the state is validated
- THEN the obligation MUST list at least one evidence id
- AND each listed id MUST name an `evidence` entry of kind `repro-run-pair`
  recorded for `repro-test`

#### Scenario: Unknown field is rejected

- GIVEN a `state.yaml` with a top-level field outside the schema
- WHEN the state is validated
- THEN validation MUST fail naming that field

#### Scenario: Ambiguous intent keeps only the request

- GIVEN a change opened from the request "improve the login" with
  `ambiguous-intent` open
- WHEN the state is validated
- THEN `intent.request` MUST hold that request and `intent.kind` MUST be null
- AND once the gate is resolved, a null `intent.kind` MUST fail validation

### Requirement: Living Document Template {#REQ-idd-004}

When the `living-doc` obligation is active, `change.md` MUST carry the sections
`Intent and acceptance`, `Request and answers`, `Plan`, `Decisions` and
`Evidence`, in that order. The model writes `Intent and acceptance`, `Plan`
and `Decisions`. After every write of the state, the CLI MUST
write the declared plan (its files, its work units above one and its
operations) between `<!-- ospec:plan:start -->` and `<!-- ospec:plan:end -->`
in `Plan`, and the texts of `--decision` between
`<!-- ospec:decisions:start -->` and `<!-- ospec:decisions:end -->` in
`Decisions`, keeping the line endings of the file and the text outside the
markers (E4.16). A document without those markers, as changes opened before
them have, MUST keep its text. The `Request and answers` section MUST be
written only by the CLI, between `<!-- ospec:log:start -->` and
`<!-- ospec:log:end -->` (E1.77): the `request` of the intent as
`Request (<requested_at>):` and every answer of the user that the state keeps,
to a gate or to a retraction (REQ-idd-006), as
`Answer <n> — <gate id, or retract <signal>>, <source>, <resolved_at>:`, each
followed by its text, literal, with every line quoted (`> `). Answers are
numbered from 1 in the order of their `resolved_at`; one without its time, recorded
before it existed, reads `no date` and comes first, so a new answer always
takes the next number and none is renumbered. A document without the section,
from a change opened before it, MUST get it before its `Plan` on the next write
of the state; one that keeps the heading without its markers MUST keep its
text. The `Evidence` section MUST be written only by the
CLI, between `<!-- ospec:evidence:start -->` and `<!-- ospec:evidence:end -->`.
The CLI MUST take a marker only as a whole line, so a marker quoted inside the
user's words never replaces one of its own.
The `living-doc` obligation MUST be satisfied only by a `living-doc-current`
evidence entry recorded at close, and only when `change.md`, as the CLI writes
it, keeps the five sections in order, its `Plan` is not empty, its `Decisions`
is not empty unless the declared plan holds no decision, and the evidence and
log markers are in place. A
marker line alone MUST NOT count as content, and it MUST end the decision
before it for the knowledge records of REQ-idd-024. While it is current,
`ospec check` MUST NOT report it as missing. A change without `living-doc`
writes no log: its request and answers stay in `state.yaml` (REQ-idd-002).

#### Scenario: Evidence section is CLI-owned

- GIVEN a `change.md` whose model-written sections changed
- WHEN the CLI records evidence
- THEN it MUST rewrite only the text between the evidence markers

#### Scenario: A decision closes without a hand edit

- GIVEN a bug fix recorded with `--path src/pages.js --path test/pages.test.js`
  and `--decision "A partial page counts as a page."`
- WHEN its red and green runs pass and it closes, with `change.md` untouched
- THEN `close` MUST succeed and return that decision as a knowledge record
- AND a change of two work units without a decision MUST close with an empty
  `Decisions`, and `--decision` without its text MUST be a usage error

#### Scenario: The log keeps the user's words

- GIVEN a change with `living-doc` recorded with `--request "page the list"`
  whose `open-facts` gate the user answered "round up"
- WHEN it closes
- THEN the archived `change.md` MUST hold, between the log markers,
  `Request (<requested_at>):` with `> page the list` and
  `Answer 1 — open-facts, user, <resolved_at>:` with `> round up`, the times
  being those of `state.yaml`
- AND an answer whose text holds a log marker or a `## ` line MUST stay inside
  the log, quoted

#### Scenario: A document opened before the log gets it

- GIVEN a `change.md` with the four sections it had before E1.77 and a state
  whose answers have no `resolved_at`
- WHEN the CLI writes the state
- THEN `Request and answers` MUST appear before `Plan`, each answer reading
  `no date`, and the rest of the text MUST stay as it was

### Requirement: Signal Obligation Evidence Catalog {#REQ-idd-005}

Obligations MUST come only from this catalog. Each active signal adds its
obligations, and each obligation is closed only by evidence of its kind. Every
signal MUST carry a human-readable reason. `always` MUST be active for every
change with a resolved intent. `adr-or-quality-attribute` MUST be active only
when the change declares the ADRs or quality scenarios it touches
(REQ-idd-020).

| Signal | Obligation | Evidence |
| --- | --- | --- |
| `always` | `checks-pass` | `check-run` |
| `strict-tdd` | `tdd-red-green` | `tdd-red-green` |
| `bug-fix` | `repro-test` | `repro-run-pair` |
| `untested-product` | `boundary-tests` | `tested-check` |
| `multi-unit-or-decision` | `living-doc` | `living-doc-current` |
| `public-contract` | `contract-spec-and-test` | `contract-spec-and-test` |
| `persistent-data` | `migration-compat-and-test` | `migration-test` |
| `security-boundary` | `trust-review` | `frozen-review` |
| `adr-or-quality-attribute` | `adr-impact-declaration` | `adr-impact-declaration` |

- `check-run`: an execution of each check the project declares, run by the CLI,
  with exit code and output digest.
- `tdd-red-green`: a test failing before the code and passing after it, per
  unit of work, both runs recorded by the CLI, and failing again on the
  change's base (its counterproof, REQ-idd-014).
- `repro-run-pair`: the reproduction test failing before the fix and passing
  after it, both runs recorded by the CLI, and failing again on the change's
  base.
- `tested-check`: a passing check run on the current tree that reports more
  than zero tests, or whose diff touches a test when the output has no count,
  and whose counterproof fails on the change's base.
- `living-doc-current`: `change.md` holds the template sections and is current
  at close.
- `contract-spec-and-test`: a contract document and a test, both touched by
  the change, with every check passing on the same tree (REQ-idd-015).
- `migration-test`: the declared compatibility or rollback plan plus a passing
  migration test run on the current tree (REQ-idd-015).
- `frozen-review`: an independent trust review with frozen findings and at most
  one bounded correction, approved for the current candidate (REQ-idd-016).
- `adr-impact-declaration`: `none`, `conforms`, `amends`, `supersedes` or
  `contradicts` per declared ADR or quality scenario, with the user's answer
  to `adr-amend-or-contradict` for the last three and, for an ADR amended or
  superseded, a new ADR that passes the decision-record lint (REQ-idd-020),
  plus the fitness runs on the current tree with no blocking failure
  (REQ-idd-022).

#### Scenario: Obligations follow active signals only

- GIVEN active signals `always` and `bug-fix`
- WHEN obligations are derived
- THEN they MUST be exactly `checks-pass` and `repro-test`

#### Scenario: Only a declaration activates the ADR signal

- GIVEN a change that touches a component an ADR governs and declares no ADR
- WHEN its signals are derived from its paths and its diff
- THEN `adr-or-quality-attribute` MUST NOT be active

### Requirement: Recomputed Signals Never Drop Obligations Silently {#REQ-idd-006}

Signals MUST be derived first from the declared intent and planned paths, then
recomputed from the real diff on every check. A signal the diff triggers MUST add
its obligations immediately with `source: diff`. An obligation MUST leave
`pending` only by being satisfied or by an explicit recorded withdrawal with a
reason, and a withdrawal MUST be refused while any active signal still derives
that obligation. `ospec check` MUST also reopen as `pending` every obligation an
active signal derives that the state holds `withdrawn` or lacks, which only a
hand edit leaves (REQ-idd-009).

A declared signal the plan overstated MUST be correctable before the diff
confirms it: `ospec record retract --signal <id> --reason <text>` MUST remove a
`multi-unit-or-decision`, `public-contract`, `persistent-data` or
`security-boundary` signal recorded with `source: declaration`, withdraw its
pending obligation with that reason and append the signal to `retracted`. A
signal of those four recorded with `source: diff` MUST be retractable the same
way once the diff against the change's base no longer derives it, so a
reverted change leaves no pending obligation without a way out. It
MUST be refused for any other signal, while
the diff against the change's base derives the signal (naming why), and when
its obligation is already satisfied. Repeating it MUST be a no-op. A signal the
diff or a declaration derives again after its retraction MUST return and
reopen its obligation.

`persistent-data`, `public-contract` and `security-boundary` that only the
content of the diff derives (REQ-idd-012: no changed path matches a pattern of
that signal) MUST also be retractable, whatever their source, with the user's
answer, never with a reason alone: `--answer
<text> --source user|user-unverified`, as a gate is resolved. The retraction
MUST record `confirmed_by` (the reason the diff derives it), `hits` (every
content hit of the diff for that signal at that moment, each as `<reason>:
<line>`), `answer` and `answer_source`, and the derivation MUST leave the
signal out while every content hit of the diff is one of those `hits`; a new
or changed write, contract line or security sink, or a path, MUST bring it
back.

`public-contract` that a changed path derives (an impact pattern of the
project, the base or the stack, or a published path, REQ-idd-012) MUST be
retractable the same way, alone or along with contract lines, with each such
path as a hit, `<path> changes: sha256:<hex>`, the SHA-256 of the lines the
diff adds to and removes from that path. The derivation MUST leave the signal
out while every such path of the diff is one of those `hits`, and while every
planned path that matches is a path of those `hits`: another change to an
answered path, or a contract path the answer did not cover, in the diff or in
the plan, MUST bring it back.

A contract line in a contract document (REQ-idd-015), or a changed path that
is a contract document, states the contract itself. The answer MUST be refused
(`retract-answer-refused`) for any other signal, when a path derives
`persistent-data` or `security-boundary`, when nothing derives the signal,
when a contract line lies in a contract document or a path that derives the
signal is one, naming that document, and when the diff holds no line of a path
that derives `public-contract` (a renamed or binary file), naming that path;
the refusal of a plain retraction of a signal the answer may retract MUST say
how to give the answer, and `next` MUST offer it beside the obligation that
signal derives (REQ-idd-011).

#### Scenario: Overstated plan is corrected before the diff confirms it

- GIVEN a change whose plan declared `src/api/search.js`, so `public-contract`
  is active with `source: declaration`, and a diff that does not touch it
- WHEN `record retract --signal public-contract --reason "no API change"` runs
- THEN `public-contract` MUST leave `signals` and be listed in `retracted`
- AND `contract-spec-and-test` MUST be `withdrawn` with that reason

#### Scenario: A signal the diff confirms cannot be retracted

- GIVEN a declared `persistent-data` signal and a diff that adds a migration
- WHEN its retraction is requested
- THEN it MUST be refused with `signal-confirmed-by-diff`
- AND `migration-compat-and-test` MUST stay `pending`

#### Scenario: A diff signal the diff no longer derives is retracted

- GIVEN `public-contract` with `source: diff` because the diff touched
  `src/api/search.js`, and a diff that no longer touches it
- WHEN `record retract --signal public-contract --reason "the API change was
  undone"` runs
- THEN `public-contract` MUST leave `signals` and be listed in `retracted` with
  `source: diff`
- AND `contract-spec-and-test` MUST be `withdrawn` with that reason

#### Scenario: The user's answer retracts persistent data the content alone derives

- GIVEN `persistent-data` with `source: diff` because `src/report.js` already
  calls `fs.writeFileSync` and the diff changes the constant that write names
- WHEN `record retract --signal persistent-data --reason <text> --answer
  "No stored data." --source user` runs
- THEN `migration-compat-and-test` MUST be `withdrawn`, the retraction MUST
  record the answer, and a later `ospec check` MUST NOT bring the signal back
- AND a second write added to `src/report.js` or to another product file MUST
  bring it back
- AND once the diff also touches `db/migrations/001_report.sql`, the signal
  MUST return and the answer MUST be refused with `retract-answer-refused`

#### Scenario: The user's answer retracts a public contract a doc only cites

- GIVEN `public-contract` with `source: diff` because the diff adds to
  `SECURITY.md` a line that cites the existing `POST /api/contact/`
- WHEN `record retract --signal public-contract --reason <text>` runs without
  an answer
- THEN it MUST be refused with `signal-confirmed-by-diff`, saying how to give
  the answer
- WHEN it runs with `--answer "It is the existing form." --source user`
- THEN `contract-spec-and-test` MUST be `withdrawn`, the retraction MUST record
  the line as a hit, and a later `ospec check` MUST NOT bring the signal back
- AND a line added later that cites `GET /api/reports` MUST bring it back
- AND the same line added to `docs/api/contact.md`, a contract document, MUST
  refuse the answer with `retract-answer-refused`, naming that document

#### Scenario: The user's answer retracts a public contract a path derives

- GIVEN `impact.public_contract` with `functions/*/index.ts`, no contract
  document in the project, and `public-contract` active because the diff
  changes only the import line of `functions/a/index.ts`
- WHEN `record retract --signal public-contract --reason <text>` runs without
  an answer
- THEN it MUST be refused with `signal-confirmed-by-diff`, saying how to give
  the answer
- WHEN it runs with `--answer "No route, request or response changes."
  --source user`
- THEN `contract-spec-and-test` MUST be `withdrawn`, the retraction MUST record
  the path with the fingerprint of its changes as a hit, and neither a later
  `ospec check` nor planning `functions/a/index.ts` again MUST bring the signal
  back
- AND another change to `functions/a/index.ts`, a change to
  `functions/b/index.ts` or planning `functions/c/index.ts` MUST bring it back
- AND when the diff also changes `openapi.yaml`, a contract document, or only
  renames `functions/b/index.ts`, the answer MUST be refused with
  `retract-answer-refused`, naming that path

#### Scenario: The user's answer retracts a security sink the content alone derives

- GIVEN `security-boundary` with `source: diff` because the diff adds
  `eval(FORMULA)` to `src/report.js`, outside every security path
- WHEN `record retract --signal security-boundary --reason <text>` runs without
  an answer
- THEN it MUST be refused with `signal-confirmed-by-diff`, saying how to give
  the answer
- WHEN it runs with `--answer "FORMULA is a constant." --source user`
- THEN `trust-review` MUST be `withdrawn`, the retraction MUST record the line
  as a hit, and a later `ospec check` MUST NOT bring the signal back
- AND a second sink added to `src/report.js` MUST bring it back
- AND once the diff also touches `src/auth/session.js`, the signal MUST return
  and the answer MUST be refused with `retract-answer-refused`

#### Scenario: Diff adds a migration obligation

- GIVEN an open change without `persistent-data`
- WHEN the diff starts touching a migration
- THEN `persistent-data` MUST become active with `source: diff`
- AND `migration-compat-and-test` MUST be added as `pending`

#### Scenario: Withdrawal refused while the signal holds

- GIVEN a pending `trust-review` whose `security-boundary` signal is active
- WHEN a withdrawal of `trust-review` is requested
- THEN it MUST be refused and the obligation MUST stay `pending`

### Requirement: Evidence Is Recorded Never Asserted {#REQ-idd-007}

An obligation MUST be satisfied only by an evidence entry the CLI records, of the
kind the catalog names for it. A statement by the model, such as "the tests
pass", without a recorded execution MUST NOT satisfy any obligation.

#### Scenario: Claimed test run does not close checks

- GIVEN a pending `checks-pass` and no recorded `check-run`
- WHEN the model reports that the tests pass
- THEN `checks-pass` MUST stay `pending`

### Requirement: Only Eleven Gates {#REQ-idd-008}

IDD MUST stop for the user only at eleven gates: `abandon` before a change is
archived as abandoned (REQ-idd-028), `ambiguous-intent` when the
intent is materially ambiguous, `kind-change` when a `bug` becomes a `feature`
and so withdraws `repro-test` (REQ-idd-011), `open-facts` when behavior questions that
neither the request nor the code settles are open (REQ-idd-018),
`adr-amend-or-contradict` when the change amends
or contradicts an ADR, `irreversible-operation` before a destructive or
irreversible operation, `review-limit` when the trust reviews of the
change are used up (REQ-idd-016), `checks-changed` when the checks or the
ceremony settings (`strict_tdd`, `impact`, `contracts`) of `idd/config.yaml`
differ from the ones of the change's base (REQ-idd-014), `contract-removal`
when a `refactor` removes documentation lines that read like a contract
(REQ-idd-014), `base-moved` before the base of the change moves to a
later commit (REQ-idd-014), and `user-decision` when the agent asks the user
a question no other gate asks (E1.112). No
other question MAY block progress. A gate MUST be
resolved only by an explicit user answer, recorded with its source: `user`,
`user-unverified` for an answer relayed rather than given in the session, or
`user-dialog` for the answer the user gave in the dialog of the Claude Code mod
`ospec-workflow-mod` (E1.82), or, for `open-facts` alone, by the `delegated`
answer of an automatic run the user authorized (REQ-idd-030). Any other source MUST be refused with
`invalid-source`, both in `record gate` and when `record intent` resolves
`ambiguous-intent`; a stored state MUST keep the source it already has. The source, the answer and a `--quote` of `--request`
are declared by the agent: the CLI MUST NOT claim to verify that the user gave
them, so a gate the agent resolves itself, `review-limit` included, still
records as resolved. While
`ambiguous-intent` is open, no signal MUST be derived. A declared impact
`amends`, `supersedes` or `contradicts` MUST open `adr-amend-or-contradict`
with a reason naming the ADR or scenario (REQ-idd-020); the agent MAY also
open it with `record gate --open` and a reason naming the ADR before it asks.
Only `ospec check` MAY open `checks-changed` and `contract-removal`, and
`record gate --open` MUST be refused with `gate-managed-by-check`. Only `ospec record base` MAY open
`base-moved`, and `record gate --open` MUST be refused with
`gate-managed-by-base`. Only `ospec abandon` MAY open `abandon`, and
`record gate --open` MUST be refused with `gate-managed-by-abandon`. The agent
opens `user-decision` with `record gate --open` and the question as its
reason: without one, or with a blank one, it MUST be refused with
`reason-required`. One entry MUST be open at a time: the same question again
changes nothing, another question while one is open MUST be refused with
`gate-open`, and once answered the next question opens a new entry. `next`
MUST show its question as the only one of `pending_decision.questions`, and
`validateState` MUST refuse an entry without a reason. Since E1.158 the agent
MAY give that question its options with `--option "<label>: <why>"`,
repeatable, as an open fact takes them (REQ-idd-018): 2 to 4, the recommended
one first, kept on the entry as `options`. An optional leading `1=` MUST be stripped
before checking, storing or showing a label (E1.166). Other equals signs remain.
The same question with other
options MUST replace them while it is open, and without `--option` change
nothing. `--option` on the open of any other gate, or with `--resolve`, MUST
be refused with `options-invalid`, and `record gate --open` MUST warn of the
question while it has no options. A question with options takes one of them or
the user's own words: `record gate --resolve` with any user source MUST refuse
with `bare-yes-no`, writing nothing, an answer of `open-facts` or
`user-decision` that only says yes or no, made only of `yes`, `y`, `no`, `n`,
`si`, `ok`, `okay`, `okey`, `vale`, `claro`, `dale`, `venga`, `adelante`,
`perfecto`, `correcto`, `sure`, `yep`, `yeah`, `nope` and `de acuerdo` once
case, accents and punctuation are gone (`Sí, claro.` or `vale, adelante`,
not `Sí, como recomiendas.`, E1.159), as a whole or as the answer of a
`<question> → <answer>` line of a question with options, unless an option of
that question has it, compared the same way, as its label;
on such lines its message MUST name each question so answered, and no other,
so the agent asks again only those. Each set of checks and settings MUST get
its own entry, holding the `checks` and the `config` it approves, so an answer
approves only what it was asked about. `irreversible-operation` MUST ask about
each operation once: its entry MUST list in `operations` the operations it
asks about, and its answer approves only those. An operation no entry lists,
declared, found in the diff or named by the reason of `record gate --open`
(without the `irreversible operation: ` prefix the derivation gives it), MUST
join the open entry, whose reason then names all of them and which is asked
again, or else open a new entry. An entry recorded without `operations` asks
about the operation of its reason, and one without a reason about an unnamed
operation, which an open entry already asks. `validateState` MUST refuse
`operations` that is not a non-empty list of text, or on another gate.

Since E1.49 every write of the state MUST fence the gates with the count of
turn ends the end-of-turn hook keeps in `.ospec/turns` (REQ-hooks-030), read
as a whole number or else as no count. Since E1.61, in a linked worktree the
count is its own plus the one of its main repository, found by following its
`.git` file to `commondir` without running git, since a session whose `cwd`
stays in the project counts its turn ends there; with only one of them it is
that one. A sibling worktree adds nothing, and neither does a bare main
repository nor a `.git` file without `commondir`.

For a nested repository the CLI MUST also add each enclosing project's
count once, even when the main repository is an ancestor. Walk physical
parents up to but excluding the home, temporary and filesystem roots.
A parent qualifies with a Git marker or, outside Git, the Stop session
trace. Ignore loose counters, symlinks for the enclosing `.ospec` or
`turns`, non-regular files and counters larger than 64 bytes. No readable
count or a sum above the safe integer range means no count.

A gate the write opens, or changes while
open (a `checks-changed` asked again about other checks, an
`irreversible-operation` that takes in another operation), MUST keep the count
as `opened_turn`, 0 without one, since `.ospec/turns` appears with the first
turn end; an open gate the write leaves as it was keeps its own. A gate the
write resolves MUST keep the count as `resolved_turn` when it has an
`opened_turn`, counting from 0 one that an earlier CLI opened as null, and an
answer declared `user` MUST be recorded `user-unverified`, with
`declared_source` `user` and an `unverified_reason`, unless the answer has a
count and it differs from `opened_turn`. A count lower than
`opened_turn` started again after `.ospec/turns` was lost, and a Stop has
counted since, so it is a turn end too. A gate opened before E1.49 has no
`opened_turn` and keeps the source it is answered with. The user's answer
that retracts a signal (REQ-idd-006), which `next` offers beside its
obligation (REQ-idd-011), MUST be fenced the same way: a signal the write
records MUST keep the count as `recorded_turn`, 0 without one, and one it
leaves as it was keeps its own; a retraction the write records with an answer
MUST keep the signal's `recorded_turn` and the count as `resolved_turn`, and an
answer declared `user` MUST be recorded `user-unverified`, with
`declared_source` `user` and an `unverified_reason`, unless the answer has a
count and it differs from `recorded_turn`. A signal recorded before that has
no `recorded_turn`, and its retraction keeps the source it is answered with.
`record retract` opens no gate. Retracting again with the same reason, answer
and declared source MUST change nothing. Resolving again with the same answer and declared
source MUST change nothing; with another answer, or the same answer and another
source, it MUST be refused with `gate-conflict`, whose message says which of
the two differs. `record gate` and `record intent` MUST warn about each answer
they recorded so, naming the gate, the reason, that the answer stays
`user-unverified`, and the remedy for the next answers: without a count,
installing or repairing the host's hooks; without a turn end in between,
ending the turn with the next gate's questions. `record retract` MUST warn the
same way, naming the signal, with the remedy of asking the user about the hits
the retraction covers by ending the turn. `close` MUST warn about every gate
answered `user-unverified`, with the reason of a fenced one, and about every
retraction answered `user-unverified`, naming the signal and the obligation it
withdrew. Nothing of this
blocks. `validateState` MUST refuse a turn that is not a whole number or null,
a `resolved_turn` without an `opened_turn` or on an open gate, a
`declared_source` or `unverified_reason` that is not `user` on a
`user-unverified` answer with its reason, and a `user` answer without both
counts or whose `resolved_turn` equals its `opened_turn`, and the same of a
retraction with `recorded_turn` in the place of `opened_turn`, besides a
`recorded_turn` that is not a whole number and a turn on a retraction made
without the user's answer. The count is shared by
the sessions of the workspace and the agent can write the same file: it says
that a turn ended, not who answered. The IDD workspace MUST leave
`.ospec/turns` out of every diff, snapshot and tree fingerprint it reads, as it
leaves the review receipts.

Since E1.82 `record gate --resolve` MUST take `--source user-dialog` only
with `OSPEC_GATE_DIALOG=1` in its environment, which the mod sets in the
environment of its own `ospec` call and never in the session's, and without it
MUST refuse it with `dialog-refused`, whose message says that only the mod's
dialog records that source and whose remedy is to end the turn with the
gate's questions and record the answer with `--source user`, or
`user-unverified` when it reached the agent relayed. `record intent`, when it
resolves `ambiguous-intent`, and `record retract` MUST refuse that source with
`dialog-refused` too, with the mark or without it: the ambiguous intent and
the retractions take the user's answer in text. A `user-dialog` answer MUST
come with `--stdin` in place of `--answer`: `record gate` reads
`{"answer": <text>, "shown": <text>, "signature": <base64>}` as JSON from standard input, so the
free text never goes through the arguments, which a batch file on the way
(`ospec.cmd`, a shim of `node`) would read again. `shown` names what the dialog
showed: the JSON array of the gate's id, question, reason (or null), questions
(or an empty list) and the change that replaces an abandoned one (or null)
and, since E1.158 and only on a gate that has them, the options of its
questions as `next` gives them, so a gate without options shows the five
elements of v2.214.0 and a mod and a CLI of either version agree on it.
`record gate` MUST take `--stdin` only with that source and
without `--answer`. In the same locked write that records the answer, the CLI
MUST compare `shown` with what `next` shows of the open gate then, and refuse
with `gate-changed`, writing nothing, when it is missing or differs: a
question, reason, questions, options or replacement changed after the dialog
asked widen nothing the user's answer approves. The turn fence MUST leave a
`user-dialog` answer as it is, with the counts it keeps for any answer, since
the dialog waits for the user inside the turn: it counts as the user's answer
wherever `user` does, and it adds no field to the gate. Since E1.174 the mark alone MUST NOT authorize a record.
For a marked call with a pending decision, `next` returns `dialog.binding`
(SHA-256 of the UTF-8 JSON pair of canonical project path and current state,
in lowercase hex) and `dialog.key` (the confirmed key or null).
Since E1.166 marked `status --json` MUST include that same `pending_decision`
and `dialog` on each open, unpaused change with a pending decision. Unmarked
status MUST omit both. Neither read authorizes a record.
The CLI MUST verify an Ed25519 signature over the UTF-8 JSON array
`["ospec-dialog-v1", binding, change, gate, shown, answer]` within the locked
write against the current state and the host key. Missing or invalid proof,
including from an older mod, MUST yield `dialog-refused` without resolving
the gate. The host MUST isolate the signing process and expose the externally
confirmed SPKI key in base64 as a session-specific read-only file mount at
`/run/ospec-dialog/session.pub` on Linux. Require the initial UID mapping and no effective or permitted CAP_SYS_ADMIN. Without this support use the chat.

#### Scenario: Only the paired dialog records user-dialog, and the fence keeps it

- GIVEN `.ospec/turns` holds 3 when `irreversible-operation` opens
- WHEN it is resolved with `--source user-dialog` without
  `OSPEC_GATE_DIALOG`, with a value other than `1`, or without a verified signature
- THEN it MUST be refused with `dialog-refused` and the gate MUST stay open
- AND with `OSPEC_GATE_DIALOG=1` and valid proof while the count is still 3, the gate MUST
  hold `source` `user-dialog`, `opened_turn` 3 and `resolved_turn` 3, with no
  `declared_source` and no warning, and `close` MUST NOT warn about it
- AND `record intent` resolving `ambiguous-intent` and `record retract` with
  `--source user-dialog` MUST be refused with `dialog-refused` under the mark

#### Scenario: A dialog answer approves only what the dialog showed

- GIVEN `irreversible-operation` open with one operation, and what the dialog
  showed of it taken from `next`
- WHEN another operation joins the open gate before the dialog's record
- THEN the record under `OSPEC_GATE_DIALOG=1` with `--stdin` and a valid signature over a stale view MUST be refused
  with `gate-changed` and the gate MUST stay open, as it MUST for an answer
  given with `--answer`, which names nothing it showed
- AND `--stdin` with any source other than `user-dialog`, or with `--answer`,
  MUST be a usage error

#### Scenario: A gate answered before a turn ends is user-unverified

- GIVEN `.ospec/turns` holds 3 when `irreversible-operation` opens
- WHEN it is resolved with `--source user` while the count is still 3
- THEN the gate MUST hold `source` `user-unverified`, `declared_source` `user`,
  `opened_turn` 3, `resolved_turn` 3 and its reason, and `record gate` MUST
  warn about it
- AND resolving it again with the same answer and `--source user` MUST change
  nothing, and `close` MUST warn that it was answered `user-unverified`
- AND had the count been 4 at the answer, the gate MUST keep `source` `user`
  with `resolved_turn` 4 and no warning, and so had `.ospec/turns` been lost
  and counted again to 1

#### Scenario: An answer that retracts a signal before a turn ends is user-unverified

- GIVEN `.ospec/turns` holds 3 when `check` records `security-boundary` from
  a sink of the diff
- WHEN `record retract --signal security-boundary` takes the user's answer
  with `--source user` while the count is still 3
- THEN the retraction MUST hold `answer_source` `user-unverified`,
  `declared_source` `user`, `recorded_turn` 3, `resolved_turn` 3 and its
  reason, `trust-review` MUST still be withdrawn, and `record retract` MUST
  warn about it
- AND `close` MUST warn that the retraction of `security-boundary` withdrew
  `trust-review` on an answer `user-unverified`
- AND had the count been 4 at the answer, the retraction MUST keep
  `answer_source` `user` with `resolved_turn` 4 and no warning

#### Scenario: The first gate of a repository keeps user once a turn ended

- GIVEN a repository without `.ospec/turns` when `irreversible-operation` opens
- WHEN the turn ends, so `.ospec/turns` holds 1, and the gate is resolved with
  `--source user`
- THEN the gate MUST hold `source` `user`, `opened_turn` 0 and `resolved_turn`
  1, and neither `record gate` nor `close` MUST warn about it
- AND had no turn end been counted at the answer, the gate MUST hold `source`
  `user-unverified` with the reason that no end-of-turn hook ran

#### Scenario: A worktree outside the project reads the main repository's count

- GIVEN a linked worktree outside the project whose `.ospec/turns` holds 7 and
  the project's holds 3 when `irreversible-operation` opens in the worktree
- WHEN it is resolved with `--source user` while both counts are unchanged
- THEN the gate MUST hold `opened_turn` 10, `resolved_turn` 10 and `source`
  `user-unverified`
- AND a gate opened next and resolved with `--source user` after the project's
  count rose to 4 MUST keep `source` `user` with `resolved_turn` 11

#### Scenario: Stop runs in the project enclosing an independent repository

- GIVEN a gate and a signal recorded inside a nested repository with no
  local count while the enclosing project has counted 454 turns
- WHEN the parent counts one more turn and the CLI records both answers
  in the nested repository with `--source user`
- THEN the gate and the retraction MUST keep `user` and record 454 and 455
- AND a turn in a sibling alone MUST leave both answers `user-unverified`

#### Scenario: A gate answer names a known source

- GIVEN an open `irreversible-operation` gate
- WHEN it is resolved with `--source banana`
- THEN it MUST be refused with `invalid-source`
- AND `--source user` or `--source user-unverified` MUST resolve it, and
  `--source user-dialog` only under the dialog's mark

#### Scenario: An approved irreversible operation does not approve the next one

- GIVEN a change opened with `--operation drop-column --operation
  rewrite-history`, whose single `irreversible-operation` entry names both and
  is resolved
- WHEN `signals --operation drop-database` runs, `record gate --open --reason
  "rewrite published history"` runs, or the diff adds a `DROP COLUMN` to a
  migration and `signals --diff` runs, each after the previous entry is resolved
- THEN each MUST open a new `irreversible-operation` entry whose reason names
  only its new operation
- AND declaring `drop-column` again, or deriving the same `DROP COLUMN` in the
  same file, MUST change nothing

#### Scenario: The agent asks one question of its own at a time

- GIVEN an open change and `record gate --gate user-decision --open --reason
  "Widen Copilot's permissions with --add-dir?"`
- WHEN the same command runs again, and then with the reason "Split E1.111 per
  host?"
- THEN the first MUST change nothing and the second MUST be refused with
  `gate-open`
- AND once the first is resolved with the user's answer, the second MUST open
  a new `user-decision` entry

#### Scenario: Ambiguous intent stops before signals

- GIVEN the request "improve the login"
- WHEN the change is opened
- THEN `ambiguous-intent` MUST be open
- AND the change MUST have no active signal or obligation until it is resolved

#### Scenario: Destructive migration opens the irreversible gate

- GIVEN a change whose migration drops a column holding data
- WHEN signals are derived
- THEN `irreversible-operation` MUST be open alongside the
  `migration-compat-and-test` obligation

#### Scenario: Open facts stop before anything is built

- GIVEN a change opened with two open facts
- WHEN `next` runs
- THEN the next step MUST be `resolve-gate` for `open-facts`
- AND the pending decision MUST list both questions

### Requirement: Close Requires Settled Obligations {#REQ-idd-009}

`ospec close` MUST succeed only when no obligation is `pending` and no gate is
`open`. Close MUST also revalidate the state with the rules the commands keep,
since a hand edit can break them (REQ-idd-003):

- while an active signal derives an obligation that is `withdrawn` or missing,
  close MUST be refused naming the obligation and the signal;
- close MUST derive the signals again from the diff as `ospec check` does, and be
  refused naming each signal, gate or architecture reference that derivation
  adds and the state lacks, `checks-changed` included while no resolved entry
  approves the current checks and settings;
- close MUST refuse what `ospec check` refuses before it runs anything
  (REQ-idd-014): a kind the diff contradicts (`kind-mismatch`), a cite
  outside the plan and the diff (`cite-outside-plan`) and a feature that
  touches a UI file without its UI categories (`facts-undeclared`), each with
  the command that raises the ceremony as its way out;
- while `boundary-tests` is satisfied and the diff against the change's base
  adds no code to a test (REQ-idd-012), close MUST be refused naming
  `boundary-tests`, since a check against another `--base` may have counted
  older tests as added;
- while `contract-spec-and-test` is satisfied and the diff against the change's
  base touches no contract document or no test of the contract (REQ-idd-015),
  close MUST be refused naming `contract-spec-and-test`, for the same reason
  (E1.53);
- while a satisfied `checks-pass`, `boundary-tests`, `contract-spec-and-test`,
  `migration-compat-and-test`, or `adr-impact-declaration` with fitness runs,
  holds its last evidence on another tree than the one being closed, close MUST
  be refused with `evidence-stale`;
- a change already marked `closed` but still under `idd/<id>/` MUST resume its
  archive only while no obligation is `pending`, no gate is `open` and no
  obligation an active signal derives is `withdrawn` or missing; otherwise close
  MUST be refused naming them and move nothing. Resuming MUST NOT check tree
  freshness or the derivation again, since the close it resumes may have
  written the changelog, so a hand edit to `closed` escapes those two checks;
- close MUST mark closed the same state it validated, and be refused with
  `state-changed`, before the changelog is written, when `state.yaml` changed
  meanwhile.

Each refusal MUST leave the state and the changelog as they were and name
`ospec check` as the way out, unless it names its own command. Closing MUST set `status: closed` and archive the change transactionally
(REQ-idd-017). The result MUST include `assumptions`, the text recorded with
`ospec record assumption`, or an empty list when none was recorded. Assumptions
MUST NOT block close.
Delivery (branch, PR and merge) MUST stay outside close and is the person's
decision.

#### Scenario: Close refused with a pending obligation

- GIVEN an open change with `repro-test` pending
- WHEN close is requested
- THEN it MUST be refused naming `repro-test`

#### Scenario: Close refuses a state edited by hand

- GIVEN an open change whose `state.yaml` was edited by hand to mark
  `checks-pass` `withdrawn` while the signal `always` is active
- WHEN close is requested
- THEN it MUST be refused naming `checks-pass` and `always`, with `ospec check`
  as the way out
- AND `ospec check` MUST reopen `checks-pass` as `pending`

#### Scenario: Close refuses a signal removed by hand

- GIVEN an open change whose `state.yaml` lost the signal `always` together with
  `checks-pass`
- WHEN close is requested
- THEN it MUST be refused naming the signal `always`, which the diff derives

#### Scenario: Close refuses a kind lowered by hand

- GIVEN a refactor whose diff changes product code, ready to close, whose
  `state.yaml` was edited by hand to kind `docs`
- WHEN close is requested
- THEN it MUST be refused with `kind-mismatch`, naming the product file

### Requirement: Reference Change Fixtures {#REQ-idd-010}

`scripts/fixtures/idd/` MUST hold one fixture per reference change type
(`typo`, `bug`, `internal-feature`, `public-api`, `migration`, `auth`) plus the
gate cases `ambiguous-intent`, `destructive-migration` and
`architecture-amendment`. Each fixture MUST
declare its inputs and its expected signals, obligations, gates, whether a
living document exists and its expected `next` step, and its expected
obligations MUST equal the catalog derivation of its expected signals. The CLI items that follow (E1.2–E1.4) MUST
reproduce these expectations.

#### Scenario: Typo closes with checks only

- GIVEN the `typo` fixture
- WHEN its expectations are read
- THEN its only obligation MUST be `checks-pass`, with no gate and no living
  document

### Requirement: CLI Core Status Next And Record {#REQ-idd-011}

The `ospec` CLI MUST expose `status`, `next` and `record`, each with a `--json`
output. `status` MUST list each change with its kind, its risk level (REQ-idd-035), its open gates, its
obligations by status, the ids of its recorded signals, the answers an automatic run recorded (`delegated_answers`, REQ-idd-030) and the names of the checks whose last run failed (`failing_checks`, read from the runs of purpose `checks` that `ospec check` records, or an `ospec run` that counts as the only check, only names made of ASCII letters, digits, `_` and `-` as the keys of the checks are, sorted and left out of the JSON when none), read-only. `record` MUST accept the types `intent`, `signal`, `gate`, `recommendation` (REQ-idd-030), `withdraw`,
`retract` (REQ-idd-006), `risk` (REQ-idd-035) and `impact` (REQ-idd-020), and MUST NOT accept evidence: evidence is recorded only by the CLI
commands that observe the execution it proves (REQ-idd-007). Every `record`
MUST be idempotent: repeating it MUST leave `state.yaml` byte-identical, and
rewriting a recorded fact with different content MUST be refused. The one
exception is a raised kind (E1.44): `record intent` on an open change with a
resolved intent MAY record a new kind, summary, acceptance and open facts when
the kind raises the ceremony, from `docs` to `refactor`, `bug` or `feature`, or
from `refactor` to `bug` or `feature`, and from `feature` to `bug`, which adds
`repro-test`. A lower kind MUST still be refused with `intent-conflict`, and
while `open-facts` is open the raise MUST be refused with `open-facts-open`. A
`bug` MAY become a `feature` (#491), but since that withdraws `repro-test` the
record MUST drop the `bug-fix` signal, withdraw a pending `repro-test` (a
satisfied one keeps its evidence) and open `kind-change`, which only the
user's answer resolves and which `record gate --open` MUST refuse with
`gate-managed-by-intent`. While `kind-change` is open, another kind MUST be
refused with `kind-change-open`. Once it is answered, the intent MAY go back to
`bug`, which drops the `open-facts` entry the feature opened and nobody
answered; the derivation then records `bug-fix` again and reopens
`repro-test`. The
raised intent MUST replace `intent` and `facts`, keep the answered gate
entries, and open a new `open-facts` entry for a question not asked before, and
always for a `feature`, which asks its categories as a feature recorded from
scratch does, even a question answered for the lower kind (E1.53). A raise MUST
keep the recorded `request`, the user's words its quotes come from: another
`--request` MUST be refused with `intent-conflict`, and only an intent without
one MAY record it. The intent of a recorded `feature` MAY also take the UI
categories it lacks, or the question it owes (REQ-idd-018). Every write
MUST run under the state file's lock and replace the file atomically and
durably (REQ-idd-027), so an interrupted `record` leaves the last committed
state readable. A write whose lock another process took over MUST be refused
with `lock-lost` and write nothing. `record intent` MAY take the plan flags of
`ospec signals` (`--path`, `--work-units`, `--decision <text>`, `--operation`, `--adr`,
`--quality` and `--security`, REQ-idd-012) and MUST then declare the plan and record the
signals it derives in the same write, returning them in `plan` as `signals`
reports them (E4.15), and the `warnings` `signals` would return (E1.91): a
refused intent or plan MUST write neither, and with `--ambiguous` a plan flag
MUST be a usage error. A change id
MUST be kebab-case before it reaches the filesystem. `next` MUST be a read-only
function of the stored state and, when check evidence is next, the project's
check configuration and command suggestion, before anything is built, the
project's files, and when the next obligation is one a signal the user's
answer may retract derives, the diff against the change's base. It MUST return the change, its pending
obligations in work order, the pending decision, the next step and the
knowledge references. A pause takes precedence over the following steps.
Otherwise the next step MUST be `resolve-gate` for the first open
gate in the order `abandon`, `ambiguous-intent`, `kind-change`, `open-facts`, `adr-amend-or-contradict`,
`irreversible-operation`, `review-limit`, `checks-changed`, `base-moved`, because every gate is a decision the user takes
before the work it decides (REQ-idd-008), with `ask-open-facts` in the place
of `open-facts` while a feature owes its question (REQ-idd-018); else `declare-plan` (with `how`
naming `ospec signals`) while the change has no recorded `plan`, no signal
from the diff and no run; else the first pending obligation in the order
`repro-test`, `tdd-red-green`, `boundary-tests`, `contract-spec-and-test`,
`migration-compat-and-test`, `adr-impact-declaration`, `trust-review`,
`checks-pass`, `living-doc`; else `close`. The CLI MUST exit with 0 on
success, 1 when the IDD contract refuses the request and 2 on a usage error.
`next` MAY add `suggestions` that never block, such as the ADR promotion of
REQ-idd-020. For an open change, `next` MUST also return the `references` and
`warnings` of REQ-idd-021 and the `fitness` of REQ-idd-022; `knowledge_refs`
keeps naming the living document. Every command that writes a change
(`record`, `signals`, `pause`, `resume`, `check`, `run` and `review`) MUST return in `next` what
`next --change <id>` returns for the state it wrote (E4.15), without the
`intent` it has just recorded or already holds (E4.16), so `next` is needed
only to resume.

For an active worker, `next` MUST return `spawn_context` beside `worker`
(E1.87). For a pending trust review or correction on an open change with
no pause, open gate or incomplete report, `status` and `next` MUST return
`spawn_context` beside the request's `execution_diagnostic`. It MUST include
`has_request` and the `request_log` reference of REQ-idd-016 when the log
has entries. Only the review context MUST include the normalized, distinct
`paths` of the full plan (omitted when empty in compact JSON). This context
MUST contain no request or answer text and MUST leave the review digest,
frozen paths and active worker assignment unchanged.

Before an interactive build, `next` MUST suggest `plan-split` when the
declared plan exceeds the review budget (REQ-idd-023). Estimate 25 changed
lines per distinct path using the same spelling rules as the worker profile.
The suggestion MUST report `estimated_lines`, `budget_lines` and an ordered
array of `changes`, each with a one-based `unit` and its `paths`. Divide sorted
paths evenly, giving the first units any remainder. Use the larger of the
declared unit count and the number of changes needed to fit the budget,
capped at the number of paths. These are proposed units, subject to checking
dependencies. The CLI MUST NOT create changes, open a gate or change the
next obligation. Present the suggestion before handing the build to a worker.

Offer it at check configuration or a build obligation, only with a known
empty diff against the change base, no signals from the diff and no runs.
Omit it during pauses, gates, review and close, inside an automatic session
or its conductor, and for a change owned by an active automatic run.
`delegation: auto` alone MUST NOT suppress the suggestion.

#### Scenario: An interactive plan exceeds the budget before the first edit

- GIVEN a 400-line budget and three work units
- WHEN the plan declares 20 distinct files
- THEN the write and `next` MUST suggest 7, 7 and 6 files in order, in text
  and JSON, with a total estimate of 500 lines
- AND a plan of 16 files or the same 20 files in `ospec auto` MUST receive
  no such suggestion.

For an open interactive change, `ospec pause --change <id> --reason "<why>"`
MUST set only `pause_reason` to the trimmed nonblank reason in that work tree.
`ospec resume --change <id>` MUST remove only that field. Both commands use
the same lock and atomic write as `record`, reject unknown or terminal changes,
return `changed` and `next`, and leave a repeated request unchanged.
A pause MUST leave manual checks available. It MUST NOT answer a gate,
alter review attempts, satisfy an obligation or affect `ospec auto` runs.
Both interactive commands MUST refuse with `run-active` without modifying
the change when `OSPEC_AUTO_SESSION` is set or when an active automatic run
owns the change (including a `running` run whose current item has not yet
recorded its `change` id). `ospec auto resume` MUST refuse with
`change-paused` when the run's current change is paused.

While paused, `status` MUST show the open change with `pause` containing
`reason` and `resume` (the explicit resume command). Its `next_step` MUST
have action `paused` with those two fields, no runnable command, no
`pending_decision` and no delegation. When several changes are open,
project `next` MUST list paused changes separately in `paused` with their
reason and resume command. Only active changes enter `choose-change`.
If all are paused the action MUST be `paused`.

Every actionable next step MUST carry `command`, the literal `ospec` command that does it
(E1.45), so the protocol can be followed without reading the CLI: the agent
runs it as written and fills in only the `<placeholders>` the CLI cannot know,
such as the user's answer or the files of the plan. After a failing run of
`repro-test`, `tdd-red-green` or `migration-compat-and-test`, the command of
that run MUST replace `"<test>"`, with its `--unit`, quoted as one word for
bash, zsh and fish: in double quotes, or in single quotes when it holds a
quote, `$`, a backtick or a backslash. `resolve-gate` names the `record gate`
that resolves it with the user's answer (`record intent` for
`ambiguous-intent`), `declare-plan` names `ospec signals`, an obligation whose
evidence comes from the checks names `ospec check`, with `--close` while every
pending obligation is one `check` settles (`boundary-tests`,
`contract-spec-and-test`, `adr-impact-declaration` with every declared impact
recorded, and `checks-pass`) or `living-doc` (E4.15), `trust-review` names
`ospec review start` (on an existing pending request, `next --reconcile`
before dispatch, and for frozen blockers, `review correct` after the fix),
`adr-impact-declaration` names `record impact` for the
first declared reference without its impact, then `record impact --record`
for the first ADR amended or superseded without its new ADR, and `living-doc`
and `close` name `ospec close`. For a `refactor` with no diff against its base,
the check command MUST omit `--close`. Once the baseline passes, in place
of a closing step, `next` MUST instruct the agent to edit and run `ospec check`
again. After editing, stale check evidence MUST prompt the same check before
suggesting closure. This guidance leaves the verdict, recorded obligations
and explicit close unchanged. It applies also to correcting an existing test
alone while preserving product behavior. A product fix still requires a
`bug` reproduction.

While `adr-impact-declaration` is pending with
such a declaration left, a step that would name `ospec check` MUST name that
`record impact` instead, keeping its obligation and `how`, since `check` asks
for it before it runs anything (REQ-idd-020, E1.113). `configure-checks` names `ospec check --change <id>`, to
run once the proposed checks are written, when it opens `checks-changed` for
their approval (E1.49); `ask-open-facts` names the `record intent` of the
change's summary, acceptance, request and cites, with `signal` and a `how`
that turns at least one cite into an `--open-fact` (REQ-idd-018); `open-change` names the
`record intent` template and carries `feature`, the `record intent` of a
feature with one `--open-fact <category>:"<question>"` per category its
project covers before there is a plan (REQ-idd-018), the rules of the
categories and, when `url-state` and `accessibility` are left out, `omitted`
with the `reason`, which says that a `--path` with a UI file adds them
(E4.16, E1.117); `choose-change` carries `commands`, one `ospec next` per active change;
and `none` and `paused` carry a null `command`. The text output of `next` MUST print
each one on a `run:` line.

When the next obligation is the one an active `persistent-data`
(`migration-compat-and-test`), `public-contract` (`contract-spec-and-test`) or
`security-boundary` (`trust-review`) derives, and `record retract` would take
the user's answer for that signal on the current diff (REQ-idd-006), the step
MUST keep the obligation's `command` and carry `retract`: `signal`,
`confirms` (what the user confirms: `there is no persistent data`, `the diff
changes no contract: no route, request, response or published API` or `no
added sink takes untrusted input`), `hits` (every hit the answer covers, as
`record retract` would record them) and `command`, the `record retract` of
that signal with `--reason "<why>"` and the user's answer. Its `how` MUST end
with `; or, if the user confirms <confirms>, retract <signal> with their
words: <command>`. When the answer would be refused, or git cannot read the
diff, `retract` MUST be left out without failing `next`. The text output of
`next` MUST print each hit on an `answer covers: <hit>` line, and a command
that writes MUST print, under its `next (...)` line, the offer of an
obligation that is a run (`or, if the user confirms ...`) and each hit as
`answer covers: <hit>`.

#### Scenario: An explicit resume after a manual check

- GIVEN a paused change with a pending gate
- WHEN a check records evidence and another session reads the change
- THEN the change MUST still be paused
- AND explicit resume MUST return the current gate and retain the evidence

#### Scenario: Next offers the user's answer only where record retract takes it

- GIVEN a change whose diff renames a constant in a product file and in the
  write that names it, so `persistent-data` is active from the content alone
- WHEN `next` runs, and `check` returns its `next`
- THEN the step MUST be `migration-compat-and-test` with the run as `command`
- AND `retract` MUST carry `persistent-data`, `there is no persistent data`,
  the hits `record retract` would record and its command with the user's
  answer, which `how` and the text output repeat
- AND once a migration path derives the signal too, or git cannot read the
  change's base, `next` MUST carry no `retract`

A command that writes a change MUST print in text a status line and then its
next step on one line, `next (<obligation, gate or action>): <command>`,
followed only by what that step needs: the `how` of an obligation that is not
a run, the gate's questions, the warnings and the suggestions; besides, the
output of a failing run, check or fitness check, the dispatch of a review and,
at close, its records, changelog and release. The pending list, the
references, the fitness functions, the team and the delivery stay in `next`
(E4.16). The `--json` output of `status`, `next`, `record`, `signals`, `check`,
`run`, `review` and `close` MUST leave out every field whose value is null, an
empty list or an empty object, at any depth, while `false` and `0` stay.

#### Scenario: A command that writes prints its status and next step

- GIVEN a bug fix of the pages project with its plan
- WHEN `record intent`, `signals`, `record assumption`, the green run and
  `check` print in text and in `--json`
- THEN each text MUST start with a status line and hold its `next (...)` line,
  without the pending list, the references, the team or the delivery, within
  a ceiling of bytes a test fixes
- AND no `--json` output MUST hold a null, an empty list or an empty object,
  nor an `intent` in its `next`

A refusal MUST say how to get past it (E1.45): with `--json` in `error.how`,
and in text on the line after the error. A refusal whose site names no `how`
takes the one its code has in `scripts/lib/idd-refusals.js`, with `<id>`
filled in from `--change`. A code that no agent input reaches is marked
`byDesign` there instead, with why, and a test MUST find every code the CLI
throws in that table, with no baseline. A usage error MUST print only the
usage lines of its subcommand, with their continuation lines, or the list of
commands for an unknown one, and `--json` MUST carry the same lines in
`error.how`; `--help` still prints the whole usage. The CLI MUST NOT drop an
argument: a word beyond the command and its subcommand (`--path a b`, an
unquoted `--summary`) and a single-value option given twice MUST be a usage
error that names it and writes nothing. A repeated boolean drops nothing. So
MUST be a flag that no usage line of the command and its subcommand names,
apart from `--root`, `--json` and `--help` (`status --kind`, `check --path`),
`record gate --open` with `--answer` or `--source`, `record gate --resolve`
with `--reason`, and `record intent` with `--answer` or `--source` on a change
without `ambiguous-intent`, since nothing would take the answer; a replay of
the resolution stays idempotent. `--ambiguous` takes only `--request`: with
`--kind`, `--summary`, `--acceptance`, `--answer`, `--source` or the open facts
it MUST be a usage error whose `how` names the `record intent` that `next`
prints, which resolves the gate.

Before the pending `checks-pass` or `contract-spec-and-test` step, if no checks
are declared, `next` MUST instead return `next_step.action: configure-checks`,
`obligation: checks-pass`, `file: idd/config.yaml`, `requires_approval: true`,
`candidate_command` (a suggestion or null) and `how` naming the `checks:` edit
and the user's explicit approval at `checks-changed`. This prerequisite MUST NOT override an open gate,
earlier obligations, change selection or a closed change.
It MUST NOT write configuration, execute a candidate or satisfy evidence.

A refused `record intent` MUST leave no new empty change directory after
releasing its lock and MUST preserve existing files and state (E1.166).
A change opens only inside a project, a git work tree (E4.8). Outside one,
`record intent` and `next` MUST be refused with `not-a-git-repo`, or with
`git-not-found` when git is not installed, before writing anything under
`idd/`, and the error MUST carry a `how` that names direct work for a system
fix and `git init -b main` for a project; the text output MUST print it. The
other `record` types act on an existing change and `status` MUST keep listing
the changes on disk. A change opened before the first commit records a null
`base`, and its diff MUST be taken against the empty tree.

A project with no code yet starts with foundation (E4.10). `next` MUST add the
non-blocking suggestion `foundation` while none of the project's files is
product code or a test, as REQ-idd-012 defines them, and none is under
`docs/product/` or `docs/architecture/`. The project's files are those git
sees under the root, tracked or untracked and not ignored, outside `idd/` and
`.ospec/`: a manifest, a lockfile, documentation or any other file does not
end the suggestion. It MUST be offered only before anything is built: with no
open change (`open-change`) and for a change whose next step is `resolve-gate`
or `declare-plan`, and `record intent` and the other commands that write the
change MUST return it in their `next` as `next` does; `status` never does. Its `how` offers the user the
`foundation` skill as an option. It MUST NOT change the next step or the exit
code, open a gate, add an obligation or write a file, and no refusal of it is
recorded: it ends once the project has code. When git cannot list the files,
there MUST be no suggestion and no error.

#### Scenario: Outside a git work tree no change opens

- GIVEN a directory outside any git work tree
- WHEN `record intent` or `next` runs
- THEN it MUST exit with 1 and the code `not-a-git-repo`, with a `how` naming
  direct work and `git init -b main`
- AND nothing MUST be created under `idd/`
- AND without git on `PATH` the code MUST be `git-not-found`

#### Scenario: A repository without commits takes a change to close

- GIVEN a repository just created with `git init -b main` and a declared check
- WHEN a change is opened, checked and closed before any commit
- THEN its `base` MUST be null and `check` MUST open `checks-changed`, since
  the empty base declares no checks
- AND once the user approves them, `check` MUST answer `ready` and `close`
  MUST succeed

#### Scenario: Record intent declares the plan in the same write

- GIVEN a project with no open change
- WHEN `record intent` opens a bug with `--path src/pages.js --work-units 2`
- THEN the state MUST hold the plan, signals, gates and obligations that
  `record intent` followed by `signals` with the same flags records, and its
  `next` MUST be the first pending obligation
- AND a refused intent, an unknown `--adr` or an invalid `--work-units` MUST
  write no state, and `--ambiguous` with `--path` MUST exit with 2

#### Scenario: Every write returns the next of ospec next

- GIVEN an open change
- WHEN `record`, `signals`, `run` or `check` writes it
- THEN its `next` MUST equal what `next --change <id>` returns right after it,
  with the delivery of the `declare-plan` step included

#### Scenario: Next asks for the plan before any obligation

- GIVEN an open change with a resolved intent and no open facts
- WHEN `next` runs before `ospec signals` declares any path
- THEN the next step MUST be `declare-plan`
- AND once `signals --path src/lib/paginate.js` runs, it MUST be the first
  pending obligation

#### Scenario: A project with no code yet is offered foundation

- GIVEN a git work tree holding only `README.md`, `package.json` and an
  ignored `vendor/lib.js`
- WHEN `next` runs with no change, and `record intent` opens a change
- THEN both MUST carry the suggestion `foundation`, in JSON and on a
  `suggestion foundation:` line in text, with the same next step and exit code
  as without it
- AND a file under `docs/product/`, a source file such as `index.html`, or a
  declared plan MUST leave it out
- AND over the bench scenario repositories it MUST appear for `todo-spa` and
  `receta-spa` and for none of the seven with code

#### Scenario: A decision gate comes before the work it decides

- GIVEN an open change with a declared plan, a pending
  `migration-compat-and-test` and an open `irreversible-operation` gate
- WHEN `next` runs
- THEN the next step MUST be `resolve-gate` for `irreversible-operation`
- AND the pending obligations MUST still list `migration-compat-and-test`

#### Scenario: Repeated record is a no-op

- GIVEN a change with the `bug-fix` signal recorded
- WHEN the same `record signal` runs again
- THEN it MUST report `changed: false`
- AND `state.yaml` MUST be byte-identical and hold one `bug-fix` signal

#### Scenario: A raised kind replaces the intent

- GIVEN an open change of kind `docs` whose diff changes `src/paginate.js`
- WHEN `record intent` runs again with kind `refactor`, a new summary and its
  open facts
- THEN the intent MUST hold kind `refactor` and `check` MUST run
- AND recording kind `docs` again, or a `refactor` with another summary, MUST be
  refused with `intent-conflict`
- AND raising the `refactor` to a `feature` MUST open `open-facts` even when its
  question was answered before, and another `--request` MUST be refused with
  `intent-conflict`

#### Scenario: A bug becomes a feature only with the user's answer

- GIVEN an open `bug` change with `bug-fix` and a pending `repro-test`
- WHEN `record intent` runs again with kind `feature` and its categories
- THEN the intent MUST hold kind `feature`, `bug-fix` MUST be gone, `repro-test`
  MUST be `withdrawn` naming `kind-change`, and `kind-change` MUST be open
  before `open-facts`
- AND `close` MUST be refused while `kind-change` is open
- AND after the user refuses at `kind-change`, recording kind `bug` again MUST
  drop the unanswered `open-facts` entry, and the next derivation MUST reopen
  `repro-test`

#### Scenario: Interrupted record keeps the committed state

- GIVEN a committed `state.yaml`
- WHEN a `record` fails after writing its temporary file and before replacing
  the state
- THEN reading the change MUST return the committed state
- AND the next `record` MUST succeed

#### Scenario: Every next step names its literal command

- GIVEN an open change whose `repro-test` run failed with
  `node --test test/page.test.js`
- WHEN `next` runs
- THEN `next_step.command` MUST be
  `ospec run --change <id> --obligation repro-test --command "node --test test/page.test.js"`
- AND every other action MUST carry its `command`, `choose-change` its
  `commands` and `none`, `paused` or a blocked or inspection-only
  `reconcile-delegation` a null `command`

#### Scenario: A usage error names only its subcommand

- GIVEN any project
- WHEN `ospec run --change fix-pagination --obligation repro-test` runs without
  `--command`
- THEN it MUST exit with 2 and print the usage lines of `ospec run`, not the
  whole usage
- AND `ospec frobnicate` MUST print the list of commands

#### Scenario: The CLI drops no argument

- GIVEN an open change
- WHEN `ospec signals --change <id> --path src/a.js src/b.js` runs, or one
  with `--work-units` twice
- THEN it MUST exit with 2, name `src/b.js` or `--work-units` and write nothing
- AND `--path src/a.js --path src/b.js` MUST declare both files

#### Scenario: The CLI drops no flag

- GIVEN an open change without `ambiguous-intent`
- WHEN `status --kind feature`, `check --change <id> --path zzz`,
  `record gate --open --answer yes --source user` or `record intent` with
  `--answer` and `--source` runs
- THEN it MUST exit with 2, name what it does not take and write nothing
- AND `--json` and `--root` MUST still go with any command

#### Scenario: An ambiguous intent resolves with the command next prints

- GIVEN a change opened with `--ambiguous`
- WHEN `record intent --ambiguous` runs again with `--kind`, `--summary`,
  `--acceptance`, `--answer` and `--source`
- THEN it MUST exit with 2 and write nothing, with a `how` that names the
  `record intent` that `ospec next --change <id>` prints
- AND that command, without `--ambiguous`, MUST resolve `ambiguous-intent`

#### Scenario: A refusal says how to get past it

- GIVEN an open change
- WHEN `record gate --gate bogus --open --json` runs
- THEN it MUST exit with 1 and the code `unknown-gate`, with a `how` that
  lists the eleven gates

#### Scenario: Next is deterministic for the reference fixtures

- GIVEN the state each fixture of REQ-idd-010 reaches through `record`
- WHEN `next` runs, whatever order its signals were recorded in
- THEN it MUST return the fixture's expected next step and pending decision

#### Scenario: Evidence cannot be recorded by hand

- GIVEN an open change with `checks-pass` pending
- WHEN `ospec record evidence` is requested
- THEN the CLI MUST exit with 2 and `checks-pass` MUST stay `pending`

### Requirement: Impact Signal Derivation {#REQ-idd-012}

`ospec signals` MUST derive the signals of an open change with a resolved
intent and record the ones not yet recorded. `always` MUST derive from the
resolved intent; `strict-tdd` from `strict_tdd: true` in `idd/config.yaml`
unless the intent kind is `docs` or `refactor` (a red test describes new
behavior, and a refactor keeps behavior under the tests that already pass);
`bug-fix` from the intent kind `bug`; and
`multi-unit-or-decision` from more than one declared work unit or a declared
non-obvious decision. A call that names paths, work units, a decision or an
operation MUST record them as the change's `plan`, widening any plan already
recorded (paths and operations accumulate, the largest work-unit count and a
declared decision stay); a call that only reads the diff declares no plan.
Each `--decision` MUST carry the text of the decision, and without it, or with
a blank one, the call MUST be a usage error; the texts accumulate in the
order declared, each once, compared without the spaces at their ends (E4.16). `public-contract`, `persistent-data` and
`security-boundary` MUST derive from paths matching their impact patterns: the
planned paths give `source: declaration` and, with `--diff`, the paths of the
git diff against a base commit (default: the change's recorded `base`, else
`HEAD`), staged, unstaged and untracked,
give `source: diff`. The diff MUST be read with fixed `a/` and `b/` prefixes,
as text and without textconv, whatever the repository's diff settings
(`diff.mnemonicPrefix`, `diff.noprefix`, `diff.srcPrefix`, or `-diff`, `binary`
and `diff=` attributes), and a binary file by its content (a NUL byte in its
first 8000 bytes) MUST bring no lines (E1.53). Renames MUST be detected whatever
`diff.renames` says: a renamed file counts by both its paths for every
path-driven signal and brings only the lines it changes, and one that keeps its
content, staged, committed or moved without `git add` (an untracked file with
the content of a file the diff deletes, one untracked file for each deleted
one), MUST bring no lines and MUST NOT count as a changed product file. A signal both planned and in the
diff MUST keep `source: declaration`. Paths under a directory of `idd/` (a change or the archive, which ospec writes) MUST NOT count; a file directly under `idd/`, as `idd/config.yaml`, is a path of the project like any other. Every signal MUST
carry a reason naming why it fired, and a path-driven reason MUST name a
matching path and the pattern it matched. The impact patterns MUST be base
patterns for any project plus defaults for each stack detected from its
manifest at the project root (`node`, `jvm`, `dotnet`, `python`, `go`), plus the
lists of the `impact:` section of `idd/config.yaml` (`public_contract`,
`persistent_data`, `security_boundary`) and, for the build scripts, of its
`build_scripts` list. The `public-contract` defaults MUST
also hold, by exact path, the files a `package.json` at the project root
publishes unless it is `private` (`main`, `types`, `typings`, `bin` and every
path of `exports`), and their reason MUST say "published by package.json"
instead of a pattern; a missing or malformed manifest publishes nothing.
`impact.stack` MUST replace the
detected stacks, `impact.defaults: false` MUST drop the base and stack patterns,
and paths matching `impact.exclude` or the default exclusions
(documentation: `**/*.md`, `**/*.mdx`, `docs/**`) MUST NOT derive any signal.
An unknown `impact:` key or stack MUST be refused. Matching MUST ignore case.
The `irreversible-operation` gate MUST open for each declared irreversible
operation (`drop-table`, `drop-column`, `drop-schema`, `drop-database`,
`truncate-table`, `delete-data`, `rewrite-history`) and for each destructive
statement (drop of a table, schema, database or column, truncate, or a complete
`DELETE` without `WHERE`) in a line the diff adds to a `persistent-data` file,
once per kind of statement and file, recorded as REQ-idd-008 says; comment
lines MUST NOT count. Any other `--operation` MUST be a usage error that lists
the irreversible operations and writes nothing, with a `how` naming `record
gate --open --reason` for any other destructive or irreversible step, and the
usage MUST list them too. A changed product file outside `impact.exclude`
MUST also derive `persistent-data` when it uses `localStorage`, `indexedDB` or a
disk write (`writeFile`, `appendFile`, `createWriteStream`, `os.WriteFile`,
`ioutil.WriteFile`, `File.WriteAllText`, `Deno.writeFile`) in a line the diff
adds or removes, in the top-level statement of a line the diff changes, or in
a top-level statement that names a top-level constant the diff changes; or
when the code of a statement the diff changes, now or at the base, uses (calls
or passes on) a name it imports by relative path (JS/TS `require`, `import`,
`export ... from` and `import()`, Python relative `from ... import`) from a
product module outside `impact.exclude`, and the top-level statement of that
module that defines the name, or one that statement names, in turn, uses one
(#572). A name the module exports under another (`module.exports = { name:
local }`, `export { local as name }`) is defined where `local` is; a member
`ns.name` of a binding of the whole module is the name `name`; the whole
module counts when the module itself is used or a name has no statement that
defines it, and an import line uses nothing. A statement is found by indentation, without a parser: a line at
the left margin starts one unless it holds only a comment, closes or goes on
with the one above (a bracket on its own line, a closing tag, `end`, `else`,
`except`...) or sits inside a JS template literal or a Python triple-quoted
string, so a class is one statement. A line that only holds a comment or
blank space changes nothing. An import whose names cannot be read (used where
it is imported, `import *`) counts with any changed code line of the file,
and one that is a statement of its own binds none. Without the file's text
(too large, or deleted) only the writes the diff adds or removes count. A
write the diff removes is recorded as `<file> removes <label>: <line>`. A
test, documentation, a manifest or any other file MUST NOT derive it by
content, and the import is never followed through a symlink or out of the
repository. Build scripts write the build output, not persistent data: unless
`impact.defaults` is `false`, a file matching `**/{prebuild,postbuild}.*`,
`build.*` at the root, `**/{scripts,tools}/**/build.*`, `**/scripts/build/**`
or `**/{vite,astro,webpack,rollup}.config.*`, and in any case a file matching
a pattern of `impact.build_scripts`, the project's own tool scripts, MUST NOT
derive `persistent-data` by content, as the touched file or as the imported
module, while its path still counts for every path-driven signal. Added lines MUST derive `public-contract` when documentation
states a selector contract (`getElementById`, `querySelector`, `` `#id` ``) or
an HTTP method plus a path. A comment line, including `//`, `#`, `--`, `/* */`
and `<!-- -->`, MUST NOT count. A line the diff adds to product code outside
`impact.exclude`, build scripts included, MUST also derive `security-boundary`
when it holds a security sink for the language of its file
(`scripts/lib/idd-sinks.js`, rules by weakness and language): disabled TLS
verification (CWE-295), unsafe deserialization (CWE-502), runtime evaluation
of code (CWE-94), a shell command composed from pieces (CWE-78, Node's `exec`
and `execSync` included), SQL built by concatenation or interpolation instead
of bound parameters (CWE-89), a weak hash of a credential (CWE-327), a wildcard
CORS origin with credentials (CWE-942), a world-writable mode (CWE-732, any
mode others may write for `chmod`, which the umask does not filter), an
unverified JWT (CWE-347), a disabled CSRF protection (CWE-352), XML external
entities (CWE-611), a disabled SSH host key check (CWE-322), HTML written
without escaping (CWE-79) or a weak cipher (CWE-327). A line with
sinks of several weaknesses reports the first in that order. HTML written
without escaping is an API made to skip the escape of its framework or
template (`dangerouslySetInnerHTML`, `v-html`, `{@html}`, `set:html`,
`bypassSecurityTrust*`, `mark_safe`, `template.HTML`, `Html.Raw`,
`html_safe`, `|safe`, `{!! !!}`, `<%==`, `<%-`, `{{{ }}}`, among others) or a
DOM write (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`),
and it MUST NOT count when the line shows its value safe: a constant, a number,
a library sanitizer or an escape function around the whole value, a value
whose every `<` is replaced, or one built only from those, a list mapped and
joined included. A value made safe on another line counts, and so does one the
line does not finish (a bracket, a quote or a template tag left open, an
operator at its end, or the line below it in the file, changed or not, that
opens with one; an added line of another hunk never goes on with it). Angular's `[innerHTML]`,
which sanitizes by itself, MUST NOT count. A weak cipher is DES, 3DES, RC2,
RC4, Blowfish or the ECB mode of any cipher, picked by the call that chooses
the algorithm, to encrypt or to decrypt; a word that only names one MUST NOT
count. The rules of JS apply to every module of JS and TS, `.mts` and `.cts`
included (E1.103), and to the scripts of Vue, Svelte, Astro and HTML files.
Its reason MUST name the file and the sink, and a planned
or matching path or `--security` MUST name the signal before a sink does. A
line that is only a comment in the language of its file, a test (the lines of
a Rust inline test included), documentation, a manifest and what the file
already held MUST NOT derive it; a comment marker counts only in the languages
that use it, and the rest of a line is matched whole, so `//` inside a URL
cuts nothing. A server template renders what its HTML comments hold, so no
line of an HTML file, which may be one, is skipped as a comment. `--security` on `signals` or `record intent` MUST record
`security-boundary` with `source: declaration` and the reason "declared a
security boundary", without widening the plan. For an intent of kind `feature` or `bug`, a
diff that changes product code and adds no code to a test MUST derive
`untested-product`. Code is a line that is neither blank nor only a comment, in
a test with a source-file extension or a SQL one (pgTAP, pg_prove, dbt; #488):
a deleted or emptied test, a comment and a fixture or golden file are not one
(E1.44, E1.53), and a SQL file outside a test, such as a migration, is neither
a test nor product code. A test is a file under a
`test`, `tests` or `__tests__` directory, under the root's `spec` directory,
or a Ruby file under a `spec` directory at any depth (`src/spec/openapi.js` is
product), or one named as a test: `*.test.*` and `*.spec.*` in JS and TS, a
source or SQL file with the `_test` or `_spec` suffix or named `tests` (Django's
`tests.py`, Rust's `tests.rs`), `test_*.py`, `*Test.java`, `*Tests.java` and
`*Tests.cs`, these three in their case (`Latest.java` and `Contests.cs` are
product). A line added to a Rust file that
appears only inside a module under `#[cfg(test)]`, up to the brace that closes
it at its indentation, is code added to a test as well (E1.48). The CLI cannot judge what a
test asserts, so a trivial test is the trust review's to find. Product code is
a source file by its extension, scripts included: besides JS/TS (`.mts` and
`.cts` included, E1.103), Python, Go,
JVM, .NET, Ruby, PHP, Rust and web files, C and C++, Objective-C, Swift, Scala,
Groovy, Dart, Lua, Elixir, Erlang, Clojure, Haskell, OCaml, F#, Visual Basic,
Perl, R, Zig, shell, PowerShell and batch files (E1.53), and the server
templates of Razor, ERB, EJS, Handlebars, Jinja and Twig (E1.102). Documentation, manifests
and tests are not. Documentation is Markdown, MDX, reStructuredText and
AsciiDoc anywhere and everything under the top-level `docs/`; under a nested
`docs/`, a source file is product code (E1.53). A diff changes product code
when it changes the code of a product file: what is left of the file, at the
base and in the working tree, without its blank lines and its comments in the
syntax of its language. A comment is a line comment that fills the line (`#`,
`--` or `//`, each only in the languages that use it; `#!` and PowerShell's
`#>` are none, and a `//` comment that ends in `\` joins the next line in C)
or a block comment that opens a line, up to the line that closes it with
nothing after. A directive written as a comment is code: a shebang, the magic
comments of Python and Ruby, PowerShell's `#Requires`, Go directives,
TypeScript's triple-slash directives, JSX pragmas, `#__PURE__` and
`@__NO_SIDE_EFFECTS__`, webpack's magic comments and a source map URL; lint,
type and coverage pragmas are comments. A file of a language without a comment
syntax there, an HTML file and a cgo file keep every line, and a product file
the diff creates, deletes, renames or changes the mode of, or one that cannot
be read, changes product code. The path-driven signals read the path alone.
No other derivation MAY open a gate. `--adr`
and `--quality` declare the architecture references of REQ-idd-020. The
path-driven signals and `bug-fix` MUST map one to one onto the K1 hard floors
(`public_api`, `data_migration`, `auth_security`,
`localized_reproducible_bug`), and the result MUST report the K1 floor they
yield. Recording MUST be idempotent and MUST NOT drop a recorded signal the new
derivation misses, nor reopen a resolved gate entry (REQ-idd-006); an
irreversible operation no entry lists opens its own (REQ-idd-008). While
`ambiguous-intent` is open, `signals` MUST be refused.

#### Scenario: Two changed lines in a public contract add its obligation

- GIVEN an open change whose planned paths touch no impact pattern
- WHEN the diff changes two lines of `src/api/orders.js` and `signals --diff`
  runs
- THEN `public-contract` MUST be recorded with `source: diff` and the reason
  "public contract: touches src/api/orders.js (matches **/api/**)"
- AND `contract-spec-and-test` MUST be `pending`

#### Scenario: A pure rename derives nothing by content

- GIVEN a diff that only renames `old/a.md`, which states "No inline `#hex`
  color literals", and `src/store.js`, which calls `localStorage.setItem`,
  staged, committed or moved without `git add`
- WHEN its signals are derived
- THEN neither `public-contract` nor `persistent-data` MUST be active
- AND both paths of each file MUST be in the diff, and a rename that also
  changes a line MUST bring only that line

#### Scenario: Large mechanical refactor opens no gate

- GIVEN a refactor touching 240 files outside every impact pattern
- WHEN its signals are derived from the declaration and the diff
- THEN the only signal MUST be `always` and no gate MUST open

#### Scenario: Destructive statement in the diff opens the gate

- GIVEN a diff that adds `ALTER TABLE customers DROP COLUMN fax_number;` to a
  file under `db/migrations/`
- WHEN `signals --diff` runs
- THEN `persistent-data` MUST be recorded with `source: diff`
- AND `irreversible-operation` MUST be open with a reason naming `DROP COLUMN`
  and the file

#### Scenario: An operation the CLI does not know is refused

- GIVEN a project
- WHEN `record intent` opens a change, or `signals` declares on an open one,
  with `--operation "delete user data"`
- THEN it MUST exit with 2, naming the seven irreversible operations, and its
  `how` MUST name `record gate --open --reason`
- AND no change MUST open, and the open one MUST keep its state

#### Scenario: A disk write outside product code derives nothing

- GIVEN a diff that adds `fs.writeFileSync` only to `test/cli.js`, a `.diff`
  artifact and a JSON record, and `localStorage` only to `spec.md`
- WHEN its signals are derived
- THEN `persistent-data` MUST NOT be active

#### Scenario: A product file that imports a module that writes derives persistent data

- GIVEN a diff that adds a field to a function of `src/cli.js` that calls the
  `save` it requires from `./store.js`, and `src/store.js` calls
  `fs.writeFileSync`
- WHEN `ospec check` runs, although the diff adds no write
- THEN `persistent-data` MUST be recorded with `source: diff` and the reason
  "persistent data: src/cli.js imports src/store.js, which uses writeFile"
- AND with `src/store.js` in `impact.exclude` it MUST NOT be derived
- AND a change to a function of `src/cli.js` that calls nothing it imports
  from `./store.js` MUST NOT derive it

#### Scenario: The import hop reaches only what the changed code uses

- GIVEN `src/store.js` with a `load` that only reads, a `save` that calls a
  helper of the same module that calls `fs.writeFileSync`, and a `log` that
  calls `fs.appendFileSync`
- WHEN the diff changes a function of `src/cli.js` that uses only `load`
- THEN `persistent-data` MUST NOT be derived
- AND a change to a function that uses `save`, or passes it on, MUST derive
  it with the hit of the helper's write and not the one of `log`
- AND a change to a function that calls the module itself MUST derive it
  with every write of the module

#### Scenario: Text in a file that writes elsewhere derives no persistent data

- GIVEN a product file that writes to disk in one function and holds a usage
  text in a top-level constant that no statement that writes names
- WHEN the diff changes a line of that text, or only a comment of the
  function that writes
- THEN `persistent-data` MUST NOT be derived
- AND a change to a line of the function that writes, to a constant it names
  or to its write, added or removed, MUST derive it

#### Scenario: A build script that already writes derives no persistent data

- GIVEN a diff that changes a constant of `scripts/postbuild.mjs`, which calls
  `writeFile` on the build output
- WHEN its signals are derived
- THEN `persistent-data` MUST NOT be active
- AND with `impact.defaults: false` it MUST be recorded with the reason
  "persistent data: scripts/postbuild.mjs uses writeFile"

#### Scenario: A tool script the project declares derives no persistent data

- GIVEN `impact.build_scripts: ["scripts/**"]` and
  `impact.security_boundary: ["scripts/**"]` in `idd/config.yaml`, and a diff
  that adds a `writeFile` call to `scripts/scan.mjs`
- WHEN its signals are derived
- THEN `persistent-data` MUST NOT be active and `security-boundary` MUST be
- AND without `impact.build_scripts` it MUST be recorded with the reason
  "persistent data: scripts/scan.mjs adds writeFile"

#### Scenario: Documentation about a boundary derives nothing

- GIVEN a `docs` change that only touches `docs/security/token-rotation.md` in a
  project with `strict_tdd: true`
- WHEN its signals are derived
- THEN the only signal MUST be `always`

#### Scenario: A refactor under strict TDD owes no red test

- GIVEN a `refactor` change in a project with `strict_tdd: true`
- WHEN its signals are derived
- THEN `strict-tdd` MUST NOT be active and `tdd-red-green` MUST NOT be owed
- AND `checks-pass` MUST still require every check to pass on the final tree

#### Scenario: A published file is a public contract

- GIVEN a public `package.json` with `"types": "index.d.ts"`
- WHEN a change plans to touch `index.d.ts` and its signals are derived
- THEN `public-contract` MUST be recorded with the reason
  "public contract: touches index.d.ts (published by package.json)"

#### Scenario: A product file whose name only resembles a test stays product

- GIVEN a bug change whose diff changes `src/Latest.java`, `src/Contests.cs`
  or `src/spec/openapi.js` and adds no code to a test
- WHEN signals are derived
- THEN each file MUST count as product code and `untested-product` MUST derive
- AND `src/PageTests.java`, `spec/support/helpers.js` and
  `engines/billing/spec/support/factories.rb` MUST count as tests

#### Scenario: A product file whose diff changes only its comments is no product code

- GIVEN a docs change and a feature whose diffs change only the comments, a
  JSDoc block among them, and the blank lines of `src/compose/documents.ts`
- WHEN `check` runs
- THEN the docs change MUST keep its kind and the feature MUST NOT derive
  `untested-product`
- AND a changed line of code, a block comment left open over the code or a
  changed directive such as `/** @jsx h */` MUST count as product code

#### Scenario: HTML written without escaping counts unless the line shows it safe

- GIVEN a feature change whose diff adds
  ``row.innerHTML = `<td>${user.name}</td>`;`` to `src/table.js`
- WHEN its signals are derived
- THEN `security-boundary` MUST be recorded with the reason
  "security boundary: src/table.js adds unescaped HTML output (CWE-79)"
- AND the same line with `${esc(user.name)}`, or `list.innerHTML = '';`, MUST
  NOT derive it
- AND `<div>@Html.Raw(Model.Body)</div>` added to `Views/Post/Show.cshtml`
  MUST derive it, the template counting as product code

#### Scenario: Reference fixtures derive from their declaration

- GIVEN each fixture of REQ-idd-010
- WHEN its signals are derived from its intent, planned paths, work units,
  decision and operations
- THEN they MUST equal its expected signals and gates

### Requirement: IDD Project Configuration {#REQ-idd-013}

The IDD configuration of a project MUST live in `idd/config.yaml`, next to its
changes, and IDD MUST NOT read its configuration from `openspec/`, whose
`config.yaml` configures only the SDD mode. The file is optional; when it is
absent every key takes its default. A file that exists and cannot be read
(without read permission, or a directory in its place) MUST be refused with
`config-invalid` and the message `idd/config.yaml cannot be read (<code>)`,
the system's error code without a path, whose `how` asks to make it a readable
file or remove it. Its top-level keys MUST be only `mode`
(`idd` or `sdd`, the project mode of REQ-idd-001; absent means none),
`strict_tdd` (`true` or `false`; absent, the team profile decides it and,
without a profile, `false`), `delegation` (`off` or `auto`, who reads before a
change and who builds it, REQ-idd-034; absent means `off`), `team` (the team profile of
REQ-idd-023),
`delivery` (the `branching`, `integration_branch`, `production_branch` and
`order` of REQ-idd-023, the `changelog` and `release` of REQ-idd-025 and the
`language` of REQ-idd-029; absent, the profile decides or recommends them,
except the language and the order, which only the project declares), `checks` (the checks
`ospec check` runs in declared order, REQ-idd-014, each as `name: command` or,
scoped to the paths that justify it, as `name:` with `run: <command>` and
`paths` below it; absent means none), `impact` (the impact section of REQ-idd-012) and `contracts`
(where contract documents and their tests live, REQ-idd-015). An unknown or repeated key, a value outside its
domain or an unreadable line MUST be refused with the code `config-invalid`;
invalid contents of `impact` keep the code `impact-config-invalid`. Every value
is written on its key's line: a block scalar (`|`, `>-`), a value that
continues on more lines (a multi-line quoted or flow scalar, a value on the
line after its key) and a quoted scalar or flow collection that never closes
MUST be refused with `config-invalid`, naming the line when it has one, and
the lines of such a value MUST NOT be read as keys or checks. Every entry of a
section sits at the indentation of its first entry; an entry indented
otherwise, as a key under a plain scalar, is an unreadable line, while the
`- item` lines of a list may sit at any indentation.

Every command that writes a change (`record` of every type, `signals`,
`check`, `check --close`, `run`, `review start`, `record`, `correct` and
`validate`, `abandon` and `close`) MUST read and validate this file, the file
`delivery.order` names included, before it writes anything (E1.137). An
invalid configuration, a file that cannot be read included, MUST refuse the
command with its code and leave
`state.yaml` and `change.md` byte for byte as they were, create no
`idd/<change>/` and move nothing to `idd/archive/`, so `ok: false` always
means the state did not change. The refusal MUST come after the usage errors
and `not-a-git-repo`, and before every refusal of the change
(`unknown-change`, `change-closed`, `ambiguous-intent-open` and the like); a
replay that would change nothing MUST be refused the same way. Only the close
that resumes a closed change skips an invalid configuration, as its changelog
entry does (REQ-idd-025).

The `paths` of a scoped check (E1.67) are an inline list, a block list or a
single path, each relative to the project and inside it. An empty list, an
absolute path, a path with `..`, a key other than `run` and `paths` under the
check and a check without `run` MUST be refused with `config-invalid`. At least
one check runs on every change: a configuration whose every check declares
`paths` MUST be refused with `config-invalid`, since a change that touches none
of them could never close.

Optional configuration does not mean optional check evidence: without at
least one declared check no IDD change can close. The IDD skill MUST ask the
user to approve the proposed command, or provide one when no candidate is
known, and wait before creating or updating `checks:`. An approved edit MUST
preserve the existing configuration. Neither `record intent`, `next`,
`check` nor `doctor` MUST create this file automatically.

A command suggestion MUST be read-only and never constitute approval. For a
root `package.json` with a non-empty string `scripts.test` other than npm's
"no test specified" placeholder, the CLI MAY propose the corresponding
test command. It MUST honor a recognized explicit `packageManager`
(`npm`, `pnpm`, `yarn`, `bun`), otherwise use an unambiguous root lockfile or
`npm test` when no lockfile exists. An invalid or unsupported manager,
conflicting lockfiles, missing or malformed manifest, missing test script or
placeholder MUST produce no candidate; the guidance MUST ask for a command.

#### Scenario: SDD configuration does not configure IDD

- GIVEN `strict_tdd: true` and an `impact:` section in `openspec/config.yaml`
- AND no `idd/config.yaml`
- WHEN the IDD project context is read
- THEN `strict_tdd` MUST be `false` and only the default impact patterns MUST
  apply

#### Scenario: Unknown configuration key is refused

- GIVEN an `idd/config.yaml` with the top-level key `workflow`
- WHEN `ospec signals` reads the project context
- THEN it MUST exit with 1 and the error code `config-invalid`

#### Scenario: An invalid configuration refuses a write with nothing written

- GIVEN an open change and an `idd/config.yaml` whose `delivery.order` names a
  file the project does not have
- WHEN `ospec record assumption`, `ospec abandon --reason` or any other
  command that writes the change runs
- THEN it MUST exit with 1 and the error code `config-invalid`
- AND the change's `state.yaml` and `change.md` MUST stay byte for byte as
  they were
- AND for a change that does not exist the code MUST still be
  `config-invalid`, and no `idd/<change>/` MUST be created

#### Scenario: A configuration that cannot be read refuses a write with nothing written

- GIVEN an open change and a directory in place of `idd/config.yaml`, or a
  file without read permission
- WHEN `ospec record assumption` or any other command that writes the change
  runs
- THEN it MUST exit with 1 and the error code `config-invalid`, with the
  message `idd/config.yaml cannot be read (<code>)` (`EACCES` for the file
  without read permission)
- AND the change's `state.yaml` and `change.md` MUST stay byte for byte as
  they were
- AND the close that resumes a closed change MUST skip it, as it skips any
  invalid configuration

#### Scenario: A value on more lines is refused

- GIVEN an `idd/config.yaml` whose check `test: |` holds `lint: rm -rf build`
  on the next line
- WHEN the configuration is read
- THEN it MUST be refused with `config-invalid` naming line 3, and no check
  `lint` MUST run

#### Scenario: Every check scoped is refused

- GIVEN an `idd/config.yaml` whose only check `e2e` holds `run: pnpm test:e2e`
  and `paths: ["src/**"]`
- WHEN the configuration is read
- THEN it MUST be refused with `config-invalid`, asking for at least one check
  without paths
- AND with a check `lint: pnpm lint` beside it, it MUST read both, `e2e` with
  its paths

### Requirement: Check And Run Record Observed Executions {#REQ-idd-014}

Opening a change MUST record as `base` the commit `HEAD` names, or null
outside git or before the first commit; the base moves afterwards only
through `ospec record base` and the user's answer to `base-moved`.
`ospec record base --change <id> --to <rev> --reason <text>` asks to move the
base to the commit `<rev>` names, so the commits another change landed behind
the opening of this one leave its diff. `<rev>` MUST name a commit that
descends from the base and is `HEAD` or one of its ancestors, else the command
MUST be refused with `base-not-descendant`; a revision git cannot resolve MUST
be refused with `unknown-base`, a change without a base commit with
`base-missing`, and the commit the base already names changes nothing. The
command MUST NOT move the base: it MUST open `base-moved` with the reason and
the move read from git, `from` (the base), `to` (the full commit id),
`commits` (how many lie in between), `paths` (the paths those commits change,
without what ospec writes under `idd/`) and `archived` (the archives under
`idd/archive/` they add), and `ospec next` MUST return them in the pending
decision. Another `--to` while the gate is open MUST replace the move it asks
about, and `ospec record base --change <id> --cancel` MUST remove the open
gate and leave the base as it was, or be refused with `gate-not-open` without
one. Resolving `base-moved` MUST set `base` to `to`, append the move to
`base_moves` with its `moved_at`, and return a satisfied `checks-pass` to
`pending` without evidence, so the change closes only after a check that
reads the diff against the new base. A base that moved does not move back.
`ospec check` MUST recompute the signals from the diff against the change's
base and record what that adds (REQ-idd-006), then run every check of
`idd/config.yaml` in declared order through the shell in the project root, but
a scoped check the diff leaves out, and record each execution as a run. `ospec run` MUST run one test command for
`repro-test` or `tdd-red-green`, with an optional `--unit`, or for
`migration-compat-and-test` (REQ-idd-015), and record it as a run; it MUST
refuse any other obligation, an obligation the change does not have and an
ambiguous intent. A run MUST hold `id`, `purpose` (`checks`, `repro-test`,
`tdd-red-green`, `migration-test`, `fitness` or `counterproof`), `command`, `exit_code`,
`output_sha256`, `tree`, `recorded_at` and, for a check, its `name`, and for a
fitness check of REQ-idd-022, the `ref` (`adr:<id>` or `scenario:<id>`) it
checks. When the last lines of its output hold a test summary, a run MUST also
hold the counts it reads: `tests` (the last `tests <n>` line), `tests_passed`
(the last `pass <n>`) and `tests_skipped` (the last `skipped <n>`), each line
bare or after `ℹ` or `#` as the Node test runner and TAP print them; a count
the output does not hold is left out (#606). `tree` MUST digest the
working tree the run executed on: `HEAD`, the binary diff of tracked files
against it and the content of untracked files, never what ospec writes under
`idd/`: the directory of each change and the archive. `idd/config.yaml`, as
any file directly under `idd/`, is a file of the project: it MUST count in the
tree, in the diff of the change and in the snapshot a review freezes, so a
fix that lives only in it moves the tree of its reproduction pair and is
product for its counterproof. A check run MUST also bind the effective
verifier list from `idd/config.yaml`: each check's name, command, paths when
it is scoped, and declared order. Missing configuration is an empty list. The state of a change MUST NOT
change this check identity. The source-tree identity used to settle
migration-test evidence MUST remain independent of the verifier list. A command that
cannot start or ends by a signal MUST NOT count as passing.

`check-run` evidence MUST name its tree and the runs of one `check` in which
every declared check that ran passed on that tree, the tree current when the
checks finished, or the run that counts as the only check (E4.15).

Both commands take a fresh source-tree fingerprint before and after execution.
At each point the check identity uses that same fingerprint and the effective
verifier list at that point, including any configuration changes after the run.
The stored `sha256:` digest covers `check-tree`, the source-tree fingerprint
and the JSON serialization of the list, separated by NUL bytes.

A scoped check (E1.67) MUST run only when a path of the change's diff against
its base, whatever `--base` the diff takes, matches one of its `paths`: an
added, modified or deleted path, either side of a rename or an untracked file,
matched with the glob syntax of `impact` (REQ-idd-012). A scoped check the
change adds, or whose command or paths differ from the base, MUST run whatever
its paths, so an approved command runs at least once. A check the diff leaves
out MUST NOT run anywhere in that `check`, its counterproof and the controls of
the counterproof included. The `check-run` evidence MUST name each one in
`skipped`, with its `name` and its `reason` (`no path of the diff matches its
paths (<paths>)`), the result of `check` MUST list them in `skipped`, and
`close` MUST warn about each check the current `check-run` evidence skipped.
The paths are part of the verifier list: adding, removing or changing them
opens `checks-changed`. A check without paths keeps the identity it had, so
evidence recorded before E1.67 stays valid. After each `check`, `checks-pass` MUST be satisfied exactly when that
check recorded such evidence; otherwise it MUST return to `pending`, because
older evidence proved an older tree. A run whose output reports zero tests
MUST NOT count as passing or satisfy `boundary-tests`. This includes Node
summaries with zero passes and at least one skip, missing test files, "no tests ran",
Go packages without test files, Jest or Vitest finding no tests, empty
cargo targets and mocha reporting zero passes. An empty package or target
MUST NOT erase a successful one from the same check. A successful command
without a recognized count remains valid. When a check name or command
identifies a test runner but its count cannot be verified, `close` MUST
warn without blocking. Lint and build checks need no count. `boundary-tests` MUST
be satisfied only while the diff adds code to a test (REQ-idd-012), by a passing
check on the current tree that reports more than zero tests or no test count;
the suite that passed before the change, a deleted test, an emptied test, a
comment and a fixture MUST NOT satisfy it (E1.44, E1.53). Its `tested-check` evidence MUST name in `tests`
the test paths of the diff, and a state recorded before them MUST stay valid
with `has_test`. `repro-run-pair` and `tdd-red-green`
evidence MUST name a failing run and a later passing run of the same purpose,
command and unit on a different tree, and `ospec run` MUST record it when such
a passing run is recorded while the diff adds code to a test, as
`boundary-tests` reads it, and the counterproof of the passing run fails.

The counterproof (E1.48) MUST show that the test detects the change. When a
passing run would record a pair, and when a check would satisfy
`boundary-tests`, the CLI MUST mount outside the state lock a temporary
`git worktree` of the change's base, without running hooks or downloading LFS
objects, that holds the test paths of the diff and the files under
`testdata/`, `__snapshots__/`, `fixtures/` or `__fixtures__/` as the working
tree holds them, absent where the diff deletes them, with the ignored
`node_modules`, `.venv`, `venv`, `.tox`, `.nox`, `vendor`, `deps`,
`.dart_tool`, `Pods` and `bower_components` of the project and of the
repository root copied in (#518); every other path stays as the base holds it.
In that copy, each absolute path into the repository MUST point to the same
path in the worktree: the target of a link, and inside a file the paths
Python reads (#523), those of the `.pth`, `.egg-link` and `.py` files at the
top of a `site-packages` and those of the scripts that start with `#!` in the
`bin/` or `Scripts/` of a virtualenv, matched only as whole paths and keeping
the other bytes. The entries of `PATH`, `VIRTUAL_ENV` and `PYTHONPATH` that
point into the repository MUST point the same way in the environment of every
command the counterproof runs, its controls included.
There it MUST run the same command, or for `boundary-tests` each check the
`check` runs, in order, until one fails and detects the change, in the project root
with a timeout of 10 minutes, and remove the worktree. Cleanup, including
after a failed mount, MUST target only the temporary worktree and its Git
registration. It MUST preserve unrelated registrations even when their
directories are unavailable and Git lists them as prunable. A failing command MUST
then run as its control on a worktree of the base alone, without the tests of
the diff, with the same timeout; in the output of both, the path of the
worktree reads as `<worktree>`. The counterproof detects the change only when
its control passed, or failed with another exit code or another output, so a
command that fails on the base for a reason the tests of the diff do not
touch, such as `test -f marker` beside a filler test, proves nothing. When the
control failed another way, each declared check MUST run as a control as well,
but a scoped one the change's diff leaves out (E1.67),
a check being its own control: the counterproof detects the change only while
they all pass. When one fails, or no check is declared, the worktree cannot be
shown to run the tests, for lack of a build or a dependency it does not link,
or because the base already has the failure the change fixes, and the
counterproof is inconclusive: its runs are recorded and the evidence records
the reason in `counterproof_skipped`, naming the check that fails and both
causes (E1.127). Each
execution MUST be recorded as a `counterproof` run that also holds the
`obligation`, the `base`, the `mount` (the digest of what it put on the base,
nothing for a control), `control: true` for a control and `timed_out` when the
timeout killed it; a timeout counts as failing. A counterproof already
recorded on the same base and mount for the same command, and a control
already recorded on the same base for the same command, MUST be reused
instead of run again. The evidence MUST name its runs in `counterproof`: one
that failed and detects the change, and its control, with the controls of the
checks when that control failed. While none does the
obligation MUST stay `pending` with a reason saying that the test passes
against the base product too or, when it failed the same way as its control,
that the red does not come from the tests of the diff; the passing run of a
pair names its counterproof runs. Without a base commit, when the diff adds
code to a Rust inline test, which shares its file with the product, when the
diff changes only tests, test data, documentation and CI configuration, so the
base runs the candidate's own product, or when the base cannot be mounted, the
counterproof MUST be skipped. CI configuration is what a CI service reads from
the repository root: `.github/workflows/**`, `.github/actions/**`,
`.github/dependabot.yml` or `.yaml`, `.gitlab-ci.yml`, `.circleci/**`,
`azure-pipelines.yml`, `bitbucket-pipelines.yml` and `Jenkinsfile`, but not the
product code under them, such as the script of an action, nor the rest of
`.github/` (E1.127). A document or a CI path the project declares is its
product: one matching `contracts.documents` of `idd/config.yaml`, or one a
pattern of its own `impact:` lists derives a signal from (never a default
pattern, and never a path `impact.exclude` or the default exclusions remove).
When skipped, the evidence records the reason in `counterproof_skipped`,
and `run`, `check` and `close` MUST warn about it, as `close` warns about a
counterproof that timed out. A pair skipped for a diff without product code
says nothing of product code the diff changes later: once it does, `check`
MUST reopen the obligation, with a reason that asks to run the same command
again, so a test the base already passes, recorded before the fix, does not
close the pair; a pair whose reason predates CI configuration reopens the
same way. Each unit counts by its latest pair.

Each pair MUST store in `detail.test_hashes` the SHA-256 mount digest of
each test file to which the diff adds code at the start of the green run,
keyed by path, even when the counterproof is skipped (E1.176). If any of
those files changes bytes or path, disappears or ceases to qualify, `check`
MUST reopen the obligation without rerunning the pair or its counterproof.
Older pairs without fingerprints MUST remain readable and reopen on check.
Adding another test file MUST NOT invalidate an earlier pair. The obligation
MUST stay pending until every stale unit has fresh evidence. For each such
unit, `stale_pairs` names its green run and the reason (`tests` or `product`).
`next` MUST offer the command and unit of the first pair to renew. `close`
MUST reject stale or unbound pairs with `evidence-stale`.

A failing counterproof run whose full output contains a recognized explicit
load or import diagnostic MUST record `load_error: true`. Controls MUST NOT
carry that flag. For a current `repro-test` pair, `close` MUST warn about
such a run by id, even on reuse. This warning alone MUST NOT block closure.

The state of a change keeps of a run only what the list above names. A check
of `ospec check` or a run of `ospec run` that exits non-zero MUST also write
its whole output, as the digest `output_sha256` reads it, to
`.ospec/runs/<change>/<run id>.log`, a local file git ignores, and return that
path from the project root as `output_file` on the run it reports, never in
`state.yaml`; the text output MUST name it under the last lines of the
output. So MUST a counterproof or a control that exits non-zero, with the
worktree masked as its digest reads it: `run` and `check` return the path as
`output_file` on its entry of `counterproof.runs` and the text output names it
in a line `  full output: <path>` under the line of that run (E1.90). A reused
counterproof or control cites the file its run left while it is on disk, and
nothing once it is gone. A passing run and a fitness check write none, and
`ospec close` MUST remove the files of the change it closes (#511), so a
`check --close` that closes the change cites none of them. A passing
`ospec run` of `repro-test` or `tdd-red-green` that records no evidence MUST
return as `reason` why the pair stays pending, the reason `ospec check` gives
for that obligation, and the text output MUST print it on the line of the run
(#510).

When the project declares exactly one check and the `--command` of `ospec run`
equals its command, apart from leading and trailing spaces, the run MUST also
count as that check (E4.15): besides its own run it MUST record a `checks` run
of the same execution, with the check's name and command and the check tree,
and settle from it what `check` settles, passing or failing: the signals of
the diff, `checks-changed`, `checks-pass`, `boundary-tests`,
`contract-spec-and-test` and the trust review's freshness, with the same
evidence a `check` on that tree records. The fitness checks of REQ-idd-022 run
only in `check`: with some to run, `adr-impact-declaration` MUST keep only
evidence of the current check tree and otherwise return to `pending`, with a
reason naming `ospec check`. With several declared checks, or another command,
the run counts as no check. What `check` refuses before it runs anything MUST
leave the run a test run, recorded as before, with a warning that names the
refusal; so MUST the declarations `check` asks for first (REQ-idd-020), and
the run then records what the diff derives as that `check` does. The result MUST name the check it counted as, its run and evidence.

`ospec check --close` MUST close the change in the same call when the check
answers `ready`, returning the check's result with the `close` of
REQ-idd-009 in place of `next`. Any other answer, or a close that refuses,
MUST be refused as `close` refuses, with exit 1 and `close-refused` or the
code of the close: the check's runs and evidence stay recorded, `--json`
carries the check's result in `check` next to `error`, and the text output
prints it before the refusal.

#### Scenario: A bugfix closes with four calls

- GIVEN a project whose only check is `node --test`
- WHEN a bug opens with `record intent` and its plan, `ospec run --obligation
  repro-test --command "node --test"` fails, the fix is applied and the same
  run passes
- THEN the passing run MUST count as the check, the answer MUST be `ready` and
  the next step `close`
- AND `close` MUST succeed: four calls to the CLI
- AND a feature with one question MUST close with five: `record intent`, the
  `record gate` of the answer, the red and green runs and `close`

#### Scenario: A failing run keeps its whole output and a refused pair says why

- GIVEN an open bug change and a test command that prints its error, then
  thirty more lines, and exits 1
- WHEN `ospec run --obligation repro-test` runs it
- THEN the run MUST report `output_file` `.ospec/runs/<change>/run-1.log`,
  whose content digests to the `output_sha256` of `run-1`, and `state.yaml`
  MUST NOT hold that path
- AND a later passing run of a command that runs no test of the diff MUST
  print `no evidence recorded by this run: the diff adds no line to a test`
  and the rest of that reason
- AND `ospec close` MUST remove `.ospec/runs/<change>/`

#### Scenario: A failing counterproof keeps its output while the change is open

- GIVEN an open bug change whose reproduction prints the directory it runs in
  and fails on the base, and whose control fails another way
- WHEN its green `ospec run` runs the counterproof
- THEN the counterproof and the control MUST each report `output_file`
  `.ospec/runs/<change>/<run id>.log`, whose content digests to the
  `output_sha256` of its run and reads the worktree as `<worktree>`, and the
  text output MUST print `  full output: <path>` under each of their lines
- AND a passing control MUST write no file, and `state.yaml` MUST NOT hold the
  path
- AND a later run that reuses them MUST cite the same files, and none whose
  file is gone
- AND a `check --close` that closes the change MUST cite none of the files its
  close removes

#### Scenario: A run of the only check leaves the evidence of check

- GIVEN a passing run that counted as the only check
- WHEN `ospec check` runs on the same tree
- THEN its `check-run` evidence MUST name the same tree and a run with the same
  purpose, name, command, exit code and test count, and it MUST add no signal
- AND a failing run of the check on a tree where `checks-pass` was satisfied
  MUST return it to `pending`
- AND with fitness checks to run, the run MUST run none of them

#### Scenario: Check --close closes only a ready change

- GIVEN an open change whose check fails
- WHEN `ospec check --close` runs
- THEN it MUST exit with 1 and `close-refused`, keep the failing run and carry
  the check's result
- AND once the check passes and `checks-changed` is answered, it MUST close and
  archive the change in the same call

#### Scenario: A scoped check runs only while the diff touches its paths

- GIVEN the checks `test: node -e 0` and `e2e`, scoped to `src/**`, at the
  change's base
- WHEN a change that touches only `docs/guide.md` runs `ospec check`
- THEN only `test` MUST run, and the `check-run` evidence and the result MUST
  name `e2e` in `skipped` with the reason `no path of the diff matches its
  paths (src/**)`
- AND `close` MUST warn `check e2e did not run: no path of the diff matches
  its paths (src/**)`
- AND once the same change touches `src/notes.md`, the next `check` MUST run
  `e2e`, also with `--base HEAD` after that file is committed
- AND changing the paths of `e2e` MUST open `checks-changed`, and once it is
  answered `e2e` MUST run although the diff touches none of them

#### Scenario: Changed verifier invalidates old check evidence

- GIVEN every declared check passed and `checks-pass` is satisfied
- WHEN a check's name, command or declared order changes in `idd/config.yaml`
- THEN `ospec close` MUST refuse with `evidence-stale`
- AND a new passing `ospec check` MUST allow close
- BUT changing only other IDD configuration or the CLI's change state MUST NOT
  change check identity
- AND changing the verifier MUST NOT count as a different tree for `ospec run`

`ospec check` MUST answer `missing` while an obligation is pending, naming
each with the reason it is not met, else `needs-decision` while a gate is open
or a feature owes its question (REQ-idd-018), else `ready`. While the intent is ambiguous it MUST answer `needs-decision`
without running anything. A completed check MUST exit with 0 whatever its
answer; outside a git work tree it MUST be refused with `not-a-git-repo`
(`git-not-found` without git).

What the model declares MUST NOT lower the ceremony (E1.44). Before it runs
anything, `check` MUST contrast the declaration with the diff and refuse:

- with `kind-mismatch` a `docs` change whose diff changes product code
  (REQ-idd-012), and a
  `refactor` whose diff removes a non-blank line of a contract document
  (`contracts.documents`, REQ-idd-015), unless the same text comes back in a
  contract document or in documentation; its `how` MUST name the
  `record intent` that raises the kind (REQ-idd-011);
- with `cite-outside-plan` a feature cite outside the documentation whose file
  is neither in the plan nor in the diff (REQ-idd-018); its `how` MUST name the
  `ospec signals --path` that declares it;
- with `facts-undeclared` a feature whose coverage lacks `url-state` or
  `accessibility` while a file of its plan or its diff is a UI file
  (REQ-idd-018, E1.117); the message MUST name that file and the categories,
  and its `how` MUST hold the `record intent` that adds them. A feature
  recorded before the coverage existed owes none.

That refusal reads only the diff, so a `refactor` is warned of it before
anything is built (E1.91). While the kind is `refactor` and the recorded plan
holds a contract document (`contracts.documents`, REQ-idd-015, matched without
case), `record intent` and `signals` MUST record as they would without it and
return one entry in `warnings` naming every such document of the plan, sorted,
the rule B9 and `kind-mismatch`, and the `record intent` that raises the kind,
the same command as the `how` of that refusal. Every write MUST warn again, a
replay included, also a `signals` that names none of those paths and a
`record intent` that raises a `docs` change whose plan already holds one.
Another kind, a plan without a contract document and the paths of the diff
MUST NOT warn: `check` reads the diff.

A `refactor` whose diff removes documentation lines outside the contract
documents that state a contract as `public-contract` reads it
(REQ-idd-012), unless the same text comes back in a contract document or in
documentation, MUST NOT run anything either: `check` MUST open
`contract-removal` (REQ-idd-008) with a reason naming the first such line,
and the entry MUST list in `hits` every such line as
`<file> removes <label>: <line>`, which `next` asks about one by one. A
resolved entry keeps the kind for the lines it lists: `check` MUST run once
every such line is a hit of one resolved entry, and a line no resolved entry
lists MUST open a new entry. An open entry nobody answered MUST follow the
current lines and MUST be dropped when none is left to ask about. `close`
MUST refuse such a line no resolved entry lists with `kind-mismatch`, whose
`how` names the `ospec check` that opens `contract-removal`.

When `idd/config.yaml` differs from the one at the change's base, whatever
`--base` the check takes for its diff (the empty configuration at a null base,
without the file or when it cannot be parsed) in its checks (name, command, paths or order) or in its ceremony settings, `check`
MUST open `checks-changed` with a reason naming what differs on each side,
unless a resolved entry already approves the current checks and settings
(E1.44, E1.53). The ceremony settings are `strict_tdd` as the team profile
leaves it (REQ-idd-023), and the `impact` (REQ-idd-012) and `contracts`
(REQ-idd-015) sections, whose lists count as sets. Any difference asks, also
one that only raises the ceremony: whether an `impact` change raises or lowers
it is not decidable, and a setting this diff does not feel would otherwise
reach the next change's base unapproved. An entry recorded before E1.53
approves the base settings. An open entry nobody answered MUST follow the
current checks and settings, and MUST be dropped when they return to the base
or to an approved set. What the configuration declares therefore cannot lower
the derived obligations without the user's answer. While no resolved entry
approves the current checks and settings, `check` MUST run nothing, no check,
fitness check or counterproof, and record no run: it opens or updates the entry
and stops, with `checks-pass` pending, a reason and a warning saying that no
check ran (E1.49). A command written to `idd/config.yaml` therefore runs only
after an answer resolves the entry, and the next `check` runs it. An answer
the turn fence keeps `user-unverified` (REQ-idd-008), or a relayed one, still
approves, with the fence's warning: the CLI cannot verify who answered, so the
guarantee holds for an agent that asks at the gate and waits, not against one
that answers for the user.

With no declared checks, `check` MUST keep `checks-pass` pending, answer
`missing` with a reason naming `checks:` in `idd/config.yaml` and explicit
approval, include a command suggestion when known, and return the same
configuration prerequisite as `next` when check evidence is the next step.
It MUST still exit with 0, record no check runs and never write configuration.
Every verdict MUST give that reason with the same suggestion, including the
one `ospec review` returns.

#### Scenario: Missing checks become an approved configuration step

- GIVEN an open documentation change without `idd/config.yaml` and a manifest
  declaring a real test script
- WHEN `next` and `check` run
- THEN the next step MUST be `configure-checks` with a command suggestion,
  explicit approval and the configuration path, without creating that file
- AND `check` MUST answer `missing`, exit with 0 and record no check run
- AND `close` MUST refuse while the evidence is missing
- WHEN the proposed check command is written and `check` runs
- THEN `checks-changed` MUST open, since the base declares no checks, and the
  command MUST NOT run
- AND once the user's approval resolves it, the next `check` MUST run it and
  satisfy `checks-pass`, and `close` MUST succeed

#### Scenario: A feature without a new test leaves boundary-tests pending

- GIVEN a feature whose diff adds product code and no test, and a check that
  reports `tests 3` from the suite of the base
- WHEN `ospec check` runs
- THEN `boundary-tests` MUST stay `pending` with a reason saying the diff adds
  no line to a test
- AND deleting a test MUST NOT satisfy it, and adding one MUST

#### Scenario: Checks changed to a trivial command need the user's answer

- GIVEN a change whose base declares `test: node verify.js`
- WHEN `idd/config.yaml` changes it to `test: node -e 0` and `ospec check` runs
- THEN `checks-changed` MUST open naming both commands, `node -e 0` MUST NOT
  run and `checks-pass` MUST stay pending
- AND once the user resolves it, the next `check` MUST run `node -e 0`, and
  another change of the checks MUST open a new entry

#### Scenario: A check command the user declines never runs

- GIVEN a change whose base declares `test: node verify.js`, and
  `idd/config.yaml` changed to a command that writes a marker outside the
  project
- WHEN `check` runs
- THEN the marker MUST NOT exist, no run MUST be recorded and the output MUST
  warn that no check ran
- AND once `idd/config.yaml` is restored, the next `check` MUST drop the
  unanswered entry and run `node verify.js`

#### Scenario: A check with another base still asks for new checks

- GIVEN a change whose base declares `test: node verify.js`, and a commit made
  after it that changes the checks of `idd/config.yaml`
- WHEN `check --base HEAD` runs
- THEN `checks-changed` MUST open and the new command MUST NOT run

#### Scenario: A checks-changed answer the turn fence keeps still approves

- GIVEN `checks-changed` opened by `check` while `.ospec/turns` holds 3
- WHEN it is resolved with `--source user` while the count is still 3
- THEN the entry MUST be recorded `user-unverified` and `record gate` MUST
  warn about it
- AND the next `check` MUST run the checks it lists, and `close` MUST warn
  that the gate was answered `user-unverified`

#### Scenario: Ceremony settings changed against the base need the user's answer

- GIVEN a change whose base declares `strict_tdd: true`, or no `impact.exclude`
- WHEN `idd/config.yaml` sets `strict_tdd: false`, or excludes `src/auth/**`,
  and `ospec check` runs
- THEN `checks-changed` MUST open naming the setting on both sides, and `close`
  MUST be refused until the user resolves it
- AND reordering a list of `impact` or `contracts` MUST open nothing

#### Scenario: The base moves past another change's commits

- GIVEN a `docs` change opened on `main`, and behind its opening the commits
  of another change that add `src/paginate.js` and its archive under
  `idd/archive/`
- WHEN `check` runs, and then `check --base HEAD` and `close`
- THEN `check` and `close` MUST be refused with `kind-mismatch`, with a `how`
  that also names `ospec record base`, while `check --base HEAD` is ready
- AND `record base --to HEAD --reason <text>` MUST open `base-moved` naming
  both commits, 2 commits, `src/paginate.js` and the archive, with the base
  as it was
- AND once the user answers it, `base` MUST be that commit, `base_moves` MUST
  hold the move, `checks-pass` MUST be `pending`, and after a passing `check`
  the change MUST close

#### Scenario: A base outside the branch is refused

- GIVEN an open change and a commit that descends from its base on a branch
  `HEAD` does not hold
- WHEN `record base --to <that commit> --reason <text>` runs
- THEN it MUST be refused with `base-not-descendant` and open no gate
- AND `record gate --gate base-moved --open` MUST be refused with
  `gate-managed-by-base`
- AND `record base --cancel` after a `record base --to HEAD` MUST remove the
  gate and leave `base` as it was

#### Scenario: A kind the diff contradicts is refused

- GIVEN a `docs` change whose diff adds `src/paginate.js`, or a `refactor`
  whose diff removes the path `/pages` from `api/openapi.yaml`
- WHEN `ospec check` runs
- THEN it MUST be refused with `kind-mismatch`, naming the file, and run nothing
- AND after `record intent` raises the kind, `check` MUST run
- AND for the `openapi.yaml` line, a contract document, `check` MUST NOT open
  `contract-removal`

#### Scenario: A refactor that plans a contract document is warned when it is recorded

- GIVEN a `docs` change whose plan declares `api/openapi.yaml`, with no warning
- WHEN `record intent` raises it to `refactor`, runs again, and
  `signals --path src/pages.txt` runs
- THEN each MUST record and return one warning naming `api/openapi.yaml`, B9
  and `kind-mismatch`, whose command is the `record intent` of the `how` of
  `kind-mismatch`
- AND once the diff removes `/pages` from it, `check` and `close` MUST still be
  refused with `kind-mismatch`
- AND the change raised to `bug`, and a `refactor` whose plan holds no contract
  document while its diff touches `api/openapi.yaml`, MUST get no such warning

#### Scenario: A refactor that removes an example asks the user

- GIVEN a `refactor` whose diff removes from `docs/guide.md` the example line
  "Test: POST /login returns 401"
- WHEN `ospec check` runs
- THEN it MUST open `contract-removal` with that line as its only hit and run
  nothing, and `record gate --open` for it MUST be refused with
  `gate-managed-by-check`
- AND once the user's answer resolves it, `check` MUST run with the kind still
  `refactor`
- AND removing the line "Read GET /orders first" as well MUST open a new
  entry naming it, which `close` waits for

#### Scenario: A claimed passing run closes nothing

- GIVEN an open change whose declared check fails
- WHEN the model reports that the tests pass and `ospec check` runs
- THEN the run MUST be recorded with its non-zero exit code
- AND `checks-pass` MUST stay `pending` with the reason naming the failed check

#### Scenario: A later edit needs a new passing check

- GIVEN `checks-pass` satisfied by a check on one tree
- WHEN a file changes and `ospec check` runs again with the checks passing
- THEN the new evidence MUST name the new tree and `checks-pass` MUST list
  only it

#### Scenario: The diff starts touching a migration

- GIVEN an open feature change without `persistent-data`
- WHEN the working tree adds `db/migrations/004_add_index.sql` and
  `ospec check` runs
- THEN `persistent-data` MUST be recorded with `source: diff`
- AND the answer MUST be `missing` naming `migration-compat-and-test`

#### Scenario: Reproduction pair

- GIVEN a bug change with `repro-test` pending and a reproduction test the
  diff adds
- WHEN `ospec run --obligation repro-test --command "node --test"` fails,
  the fix is applied and the same command passes
- THEN a `counterproof` run of the same command MUST fail on the change's base
- AND its control, without the reproduction test, MUST pass or fail another way
- AND `repro-run-pair` evidence MUST name both runs, that counterproof and its
  control, and `repro-test` MUST be `satisfied`
- AND a passing run on the same tree as the failing one MUST NOT record it,
  and the reason of the pending obligation MUST say that nothing git sees
  changed between the two runs
- AND a check on the same base and tests MUST reuse the counterproof without
  running it again

#### Scenario: A test changes after green

- GIVEN a test that proved both `repro-test` and `tdd-red-green`
- WHEN only its formatting changes and the configured checks still pass
- THEN `check` MUST reopen both obligations
- AND renewing one MUST leave the other pending

#### Scenario: A missing import on the base

- GIVEN a reproduction whose counterproof reports `Cannot find module '../src/round'`
- WHEN the counterproof is reused and its local log is gone
- THEN `close` MUST still warn about the import failure and allow an otherwise valid change

#### Scenario: A reproduction that runs no test of the diff does not close

- GIVEN a bug change whose failing run is `test -f marker`
- WHEN the fix is `touch marker` and the same command passes
- THEN no pair MUST be recorded and `repro-test` MUST stay `pending` with a
  reason saying that the diff adds no line to a test

#### Scenario: A filler test beside a reproduction that runs no test does not close

- GIVEN a bug change whose failing run is `test -f marker` and whose diff adds
  a test that asserts nothing about the product
- WHEN the fix is `touch marker` and the same command passes
- THEN a `counterproof` run and its control MUST be recorded, both failing the
  same way on the base
- AND no pair MUST be recorded, and `repro-test` MUST stay `pending` with a
  reason naming both runs and saying that the red does not come from the tests
  of the diff

#### Scenario: A base that cannot run its own checks leaves the counterproof inconclusive

- GIVEN a bug change whose tests import a build in an ignored `dist/` that the
  worktree does not link
- WHEN the reproduction test fails, the fix is applied and it passes, while
  its control and the declared check fail on the base alone
- THEN the counterproof runs and the controls MUST be recorded
- AND the pair MUST be recorded with `counterproof_skipped` naming the check
  that fails on the base, and `run` MUST warn about it

#### Scenario: A test that passes against the base product does not close

- GIVEN a feature whose diff adds a test that already passes with the product
  of the base
- WHEN `ospec check` runs and its checks pass
- THEN a `counterproof` run MUST be recorded and `boundary-tests` MUST stay
  `pending` with a reason naming it
- AND a reproduction test that passes on the base MUST leave `repro-test`
  `pending` the same way

#### Scenario: A change without a base commit skips the counterproof

- GIVEN a change opened before the first commit of its repository
- WHEN its reproduction test fails, the fix is applied and it passes
- THEN the pair MUST be recorded with `counterproof_skipped` and its reason
- AND `run` and `close` MUST warn that the counterproof was skipped

#### Scenario: Test conventions beyond JS close a pair

- GIVEN a bug change whose reproduction test the diff adds under `spec/`, as
  rspec lays it out, or as `app/pages_test.py`
- WHEN the test fails, the fix is applied and it passes
- THEN its counterproof MUST run and the pair MUST be recorded once it fails

#### Scenario: A Rust inline test skips the counterproof

- GIVEN a bug change whose reproduction test the diff adds inside the
  `#[cfg(test)]` module of `src/lib.rs`
- WHEN the test fails, the fix is applied and it passes
- THEN the pair MUST be recorded with `counterproof_skipped` naming
  `src/lib.rs`, and `run` MUST warn about it

#### Scenario: A bug fixed in its test alone skips the counterproof

- GIVEN a bug change whose defect is in a test, so its diff changes only that
  test and documentation
- WHEN the test fails, it is fixed and it passes
- THEN the pair MUST be recorded with `counterproof_skipped`, and `run` MUST
  warn about it
- AND once the diff changes product code, `check` MUST reopen `repro-test`
  with a reason naming that pair

#### Scenario: A bug fixed in its test beside a CI workflow skips the counterproof

- GIVEN a bug change whose defect is in a test, and whose diff also changes
  documentation and `.github/workflows/ci.yml`
- WHEN the test fails, it is fixed and it passes
- THEN the pair MUST be recorded with `counterproof_skipped` naming CI
  configuration, and no counterproof MUST run
- AND once the diff changes the code of an action, such as
  `.github/actions/setup/index.js`, `check` MUST reopen `repro-test`
- AND a CI path the project declares in `impact:` or `contracts.documents`
  MUST count as product, so its counterproof runs

### Requirement: Contract And Migration Evidence {#REQ-idd-015}

Contract documents and their tests MUST be recognized by path patterns: base
patterns for any project (OpenAPI, Swagger, AsyncAPI, protobuf, GraphQL, JSON
Schema and `docs/api/**` for documents; `*.test.*`, `*.spec.*` and test
directories for tests), defaults for each detected stack (for Node, the
declaration files `*.d.ts`, `*.d.mts` and `*.d.cts`; E1.103), and the
`documents` and `tests` lists of the `contracts` section of `idd/config.yaml`,
whose only other key is `defaults`;
`contracts.defaults: false` MUST drop the base and stack patterns, and an
unknown key MUST be refused with `config-invalid`. Matching MUST ignore case.
On every `ospec check`, `contract-spec-and-test` MUST be satisfied exactly when
the diff against the change's base touches at least one contract document and
one test and that check recorded `check-run` evidence; the evidence MUST name
the tree, that `check-run` evidence and the matching `documents` and `tests`.
Otherwise it MUST return to `pending` with a reason naming what is missing.
When `next` has the project's configuration, the `how` of a pending
`contract-spec-and-test` MUST list the resolved document and test patterns and
say that a contract kept elsewhere is a `contracts.documents` entry the user
approves before `idd/config.yaml` is edited.

`ospec run --obligation migration-compat-and-test` MUST require `--plan`, the
declared compatibility or rollback plan, and record a run with purpose
`migration-test`. A passing run MUST record `migration-test` evidence naming the
run, its tree and the plan; a failing run MUST return the obligation to
`pending`. On every `ospec check`, migration evidence whose tree is not the
current tree MUST return the obligation to `pending`.

#### Scenario: Contract code without its document stays pending

- GIVEN a change whose diff touches `src/api/orders.js` and every check passes
- WHEN `ospec check` runs
- THEN `contract-spec-and-test` MUST stay `pending` with a reason naming the
  missing contract document
- AND once the diff also touches `api/openapi.yaml` and
  `src/api/orders.test.js`, the next check MUST satisfy it

#### Scenario: Migration evidence follows the tree

- GIVEN `migration-compat-and-test` satisfied by a passing migration test run
- WHEN the migration file changes and `ospec check` runs
- THEN the obligation MUST return to `pending` until the migration test passes
  again on the new tree

### Requirement: Bounded Trust Review {#REQ-idd-016}

`trust-review` MUST be satisfied only through the bounded review lineage
(schema v2) with exactly the `trust` lens: the selective gate gives a change
one lens per obligation that asks for a review, and none when no obligation
does. `ospec review start` MUST freeze the candidate (the paths the diff
changes against the change's base, the empty tree at a null base so that what
the change commits stays in it, a digest of their content on both sides and
the changed line counts, from a snapshot of the working tree that excludes
the changes and the archive under `idd/`) and return the request for the independent `review-trust` reviewer;
while a review is in progress it MUST return that review instead, except
when partial coverage blocks the request as specified below.
The request MUST carry a `request_digest` of its lineage, generation,
candidate tree and paths, and the `result_contract` the result follows. While
`change.md` exists and its log holds an entry (REQ-idd-004), this request and
both validation requests below MUST also carry `request_log`, with the `path`
of `change.md`, its `section` and its number of `entries`, outside every
digest (E1.77): the reader cites the user's words by reference
(`change.md, answer 2`), never by a summary. Each
`result_contract`, this one and the validation one below, MUST name the format
limits the CLI enforces: `cites` a non-empty list of cites inside the file,
finding `summary` and `acceptance_criteria` of at most 1000 characters, and for
a validation `regression.evidence` a non-empty list of strings of at most 500
characters and `follow_ups` as `{owner, summary}` with a summary of at most 500
characters. The CLI MUST NOT rewrite a result to fit them, since the result
digest must match its receipt.
`ospec review record` MUST refuse with `review-refused`, recording nothing, a
result without that `request_digest`, or without a `reviewed` array that
holds, for every path of the request and no other, at least one cite
`<path>:<line>` or `<path>:<start>-<end>` of lines of that path in the frozen
candidate tree (in its base tree for a path the candidate deletes); each
`BLOCKER` or `CRITICAL` finding MUST carry a `location` cited the same way,
and any finding `location` MUST resolve. It MUST then record the reviewer's
findings once, keeping each `location`, and freeze them. With
no `BLOCKER` or `CRITICAL` finding the review is approved and `frozen-review`
evidence MUST be recorded, naming the lineage, the candidate, its tree and the
findings digest, with `attestation: relayed`: the CLI checks what the result
cites, not that the reviewer ran. When `.ospec/review-receipts/` holds the
`SubagentStop` receipt of that `request_digest` from `review-trust`
(REQ-hooks-027), a result whose content digest differs MUST be refused with
`review-refused`, recording nothing, and the evidence MUST hold
`attestation: subagent-stop` with the receipt's agent, `recorded_at` and
`result_digest`; without one the CLI MUST warn that the result is relayed and
never block. The receipt is kept, and it is not proof: the main agent can
write the same file. `ospec close` MUST list each `frozen-review`
evidence with its attestation (null for evidence recorded before it existed),
and the archived evidence section MUST show it. Otherwise one bounded correction is allowed:
`ospec review correct` MUST record the changes since the reviewed candidate, refused outside
the frozen paths or over the line budget, and return the validation request
for the read-only `review-correction` validator: the frozen IDs, the corrected
paths, a `request_digest` of the lineage, generation, corrected tree, those
paths and IDs, and its `result_contract`. `ospec review start` MUST return that
request again while the correction waits for validation without a partial
report. `ospec review validate`
MUST refuse with `review-refused` a result without that `request_digest` or
without a `reviewed` entry that cites each corrected path, and no other, in the
corrected tree (in the reviewed one for a path the correction deletes); it MUST
attest the result as `ospec review record` does, with a receipt from
`review-correction`, and apply its verdict to exactly those IDs. A passing
validation approves the review, and its evidence takes the attestation of the
validation result; a failing one MUST end the lineage, because IDD allows one
correction per review. Results are passed as JSON with `--result`.

Once a result is attested, and before its findings are normalized, given IDs
and digested, `ospec review record` MUST censor the `summary` and
`acceptance_criteria` of each finding, and `ospec review validate` each
`regression.evidence` entry and follow-up `summary` it keeps, when the
pre-commit would block the line that holds the text in `state.yaml`: a JSON
string with its quotes escaped, in a configuration file
(REQ-agent-shield-security-001). The smallest span MUST become
`[REDACTED:<kind>]`: a token, a URL password or an assigned value alone, and a
credential assignment with its name and value, since a password name blocks
with any value. When the line would still block, or the censored text no
longer fits its limit, the whole text MUST become the marker of the kind
detected; a text already over its limit MUST stay as it is, for the format
check to refuse. A result MUST NOT be refused for this, and each censored text
MUST add a warning that names the finding ID or the position and the kinds,
never the value. A blocking validation MUST keep `regression` as
`{detected, evidence}`, as an advisory one does. The CLI MUST NOT censor any
other text: the pre-commit still blocks what reaches `state.yaml` another way.

A fix that does not fit one bounded correction (more changed lines since the
reviewed candidate than the budget left, or a path outside the frozen ones)
MUST NOT leave the change without a way on: `ospec review correct` MUST refuse
it naming `ospec review start`, and `ospec review start` on a review waiting
for its correction MUST end it as `escalated` with that reason and open the
successor, which counts toward the 3 reviews of the change. When the changes
fit, `ospec review start` MUST keep returning the review in progress. When no
review is left for that successor, `ospec review start` MUST refuse with
`review-limit` and `ospec check` MUST end the review as `escalated` and open
the `review-limit` gate, so the person's answer authorizes the successor. The
request of a successor whose predecessor ended with unresolved `BLOCKER` or
`CRITICAL` findings MUST carry them as `predecessor_findings` (id, severity,
summary, acceptance criteria) so the reviewer checks them on top of the full
review.

Approved evidence proves only its candidate: on every `ospec check`, if the
reviewed paths, any security-boundary path the diff now touches or any file
whose added lines hold a security sink (REQ-idd-012) differ from the reviewed
candidate, `trust-review` MUST return to `pending`. A
successor review MUST need no approval (REQ-idd-008) but MUST be refused while
the reviewed paths are unchanged since the last review, and a change MUST run
at most 3 reviews plus one for each resolved `review-limit` gate. Once they are
used up while `trust-review` is pending after a terminal review, `ospec check`
MUST open `review-limit`, one entry per authorization that only the CLI opens,
and `ospec review start` MUST refuse with `review-limit` until the person
resolves it. When the reviewed paths come back to the tree the approval of the
current review covers, `ospec check` MUST satisfy `trust-review` again with
the evidence of that tree. All lineages stay in `reviews`, each successor
naming its predecessor.

An approved review that froze `WARNING` or `SUGGESTION` findings and used no
correction MAY spend its one bounded correction on them, so that fixing an
advisory finding does not cost a whole successor review. On such a review
`ospec review correct` MUST record the changes since the reviewed candidate in
`advisory_corrections` of the state and return the validation request for
`review-correction`; `--finding <id>`, which MAY be repeated, names the
advisory findings the change fixes, and without it the correction names all of
them. It MUST refuse with `review-refused`, recording nothing: changes outside
the frozen paths or over the line budget, naming `ospec review start`, as for a
blocking correction; a review that froze no advisory finding; a review that
already used its correction, blocking or advisory; and a `--finding` that is
not an advisory finding of that review, or any `--finding` on a review that
waits for its blocking correction. The lineage MUST stay `approved` and
unchanged, and `trust-review` MUST be `pending` until the validation passes.
The request MUST carry those IDs, their severity, summary and acceptance
criteria as `findings`, the corrected paths, the same `result_contract` and a
`request_digest` of the lineage, generation, corrected tree, paths and IDs that
differs from the digest of a blocking validation; `ospec review start` MUST
return it again while the correction waits without a partial report, opening no successor.
`ospec review validate` MUST check the result as for a blocking correction: its
`request_digest`, a `reviewed` entry that cites each corrected path and no
other, one outcome for each named ID and no other, the regression evidence and
the follow-ups, attested with a receipt from `review-correction`. When every
named finding is `resolved` and no regression is detected the correction
passes: `frozen-review` evidence MUST be recorded for the corrected tree, with
`correction: advisory`, `trust-review` MUST be satisfied without a new entry in
`reviews`, and from then on the approval covers the corrected tree. Otherwise
the correction fails and `trust-review` MUST stay `pending`, so a successor
review checks the change. Neither outcome counts toward the 3 reviews, and a
retry, a check or a close MUST NOT restore the correction. While the current
review can take its advisory correction for the changes since its candidate,
or that correction waits for its validation, `ospec check` MUST NOT open
`review-limit` unless partial coverage blocks validation and the reviewed code changes.

On a partial report the main session MUST use `ospec review incomplete`
with `--change <id> --result <json>|@<file>` and the observed
`--execution-id <id>` when available. The summary MUST name the pending
`role` and `request_digest`, the `cause`, a `verified` list of checks with
their references (possibly empty) and a nonempty `pending` list. Each
coverage entry and the cause MUST be a nonblank single line of at most 500
characters. IDD MUST censor secrets and store one entry per request in
`incomplete_reviews` with its lineage, generation, candidate tree, time and
only the digest of the execution identifier when supplied. A partial report
MUST NOT freeze findings, produce a verdict or evidence, change the lineage,
restore a correction, consume another attempt or allow closure.

While the marked request is pending, `review_outcome` MUST expose
`result: incomplete`, `cause: partial-coverage` and the recorded details
in `incomplete`. Neither `start` nor reconciliation MAY return that request
for dispatch or substitution. Only a complete reply recovered from the
original execution MAY answer it. Reconciliation with `execution_id` and
the locked `record` or `validate` with `--execution-id <id>` MUST both
match the recorded execution digest and current tree in addition to the
normal request, coverage and receipt checks. A receipt alone MUST NOT
establish completeness. Without a known execution identity recovery is blocked.

Only when the reviewed code differs from the marked request's tree and
the usual limit allows it MAY `start` open a linked successor. It MUST
invalidate the open predecessor atomically or preserve the already approved
lineage of an advisory correction. The marker stays in history after recovery
or succession. With changed code and no reviews left, `check` MUST open
`review-limit` without restoring any budget.

For a change with a review, `ospec next` and the change in `ospec status`
MUST expose the same read-only `review_outcome` in JSON. The shared delegation
contract separates the observed `stage`, `process` (not-started, denied,
running, completed, failed or timed-out), `cause` code and `result` (complete,
incomplete, absent or invalid) from IDD `evidence`. Each unobserved field MUST
be `unknown`, including on older records. The projection MUST NOT rewrite
state, alter requests, authorize a retry or grant approval.

Only the current obligation's frozen evidence for the current lineage and
candidate can yield `recorded`. A failed correction validation yields
`rejected` while the obligation remains pending. Other pending reviews yield
`pending`. Host output MUST NOT supply evidence or persist through this view.

On resumption, `ospec next [--change <id>] --reconcile <json>` MUST derive
`recovery` from transient host observations and the current IDD state.
The host supplies `role`, `change` for an open change, `stage`, `process`,
any observed `cause` and `exclusive: true` only after ruling out competing
sessions and outstanding writes. Reviewers also require the original
`request_digest`. Missing identity, uncertainty, timeout, conflicting facts
or concurrent sessions MUST block further action. Pauses and gates retain
priority. No observation changes the state, profile, answers or review budget.
While recovery requires action or inspection, `reconcile-delegation` MUST
replace the ordinary step without handing work to another agent. The
ordinary step resumes after registration or for a main-session fallback.

For the same saved review or validation, `next` and the change in `status`
MUST return identical `execution_diagnostic` objects across sessions. Include
the operation, request digest, candidate tree, stage, whether execution
started (`yes`, `no` or `unknown`), cause, preserved work, pending flag and
resume condition. A request, receipt or review record alone MUST NOT imply
an observed process start. Text MUST show this diagnostic only for pending
or blocked work. The diagnostic MUST use fixed messages, codes, digests and
counts, never free-form reports, credentials, conversation or source text.
A review summary without enough data to reconstruct the request MUST keep
`review_outcome` without an `execution_diagnostic` or permission to dispatch.

On `next --reconcile` the diagnostic describes the observed operation for
that read only, including workers and explorers. Only `recovery.action` can
permit action. Pauses and existing gates take priority. Reuse applicable
answers. An external obstacle requiring a new decision uses `user-decision`
on an interactive change or `ospec auto alert` in an automatic run.

#### Scenario: Another session resumes an incomplete validation

- GIVEN a correction with partial coverage and a recorded user decision
- WHEN independent processes read the change with `next` and `status`
- THEN both MUST identify the consumed correction and coverage counts
- AND require the original execution for recovery or changed reviewed code
  and remaining budget for a successor, without repeating the question or dispatch

#### Scenario: A worker was interrupted with local edits

- GIVEN a stopped worker that may have written files
- WHEN the main session reconciles the interruption
- THEN it MUST preserve the tree and inspect changed paths, outstanding
  obligations and IDD evidence before continuing
- AND a confirmed failure to start an explorer or worker instead allows
  the existing main-session fallback

#### Scenario: An automatic run recovers a worker that never started

- GIVEN no concurrent session or pending write and a confirmed non-launch
- WHEN the current reconciliation returns `fallback` for `idd-worker`
- THEN the main session MUST first return any active assignment with
  `worker-return`, verify success and reconcile again
- AND while that fallback applies it MUST continue locally within existing
  project and host permissions without requesting another delegation or
  retrying the launch
- AND denials, stops, gates, checks and independent reviews still apply

#### Scenario: The first reviewer dispatch was denied

- GIVEN a pending review or correction with a confirmed pre-launch denial
- WHEN the host confirms `first_dispatch: true` and `authorized: true`
- THEN only the first dispatch of that same request on the same tree is
  allowed, and a receipt or evidence of execution MUST prevent it

#### Scenario: Registration was interrupted

- GIVEN a completed review or validation and its unchanged `--result`
- WHEN the request, role, candidate tree, coverage and applicable receipt match
- THEN recovery MAY direct one normal `review record` or `review validate`
- AND after registration it MUST direct no further submission, even when
  findings require correction or validation failed
- AND partial, invalid or failed responses MUST NOT authorize a retry,
  replacement, approval or reset

#### Scenario: The host reports partial coverage

- GIVEN a pending review whose process exits with code zero and a partial report
- WHEN the host classifies that response
- THEN the process is `completed`, the result `incomplete` and the evidence `pending`
- AND on reading the unchanged state, IDD MUST keep unobserved host fields
  `unknown` even with a running lens or a receipt

#### Scenario: Another session resumes a recorded partial review

- GIVEN a marked request with some checks still pending
- WHEN a new session reports a first dispatch or tries to reuse the request
- THEN the CLI MUST block it and keep the coverage and candidate
- AND a recovered complete answer matching the original execution MUST
  receive the usual verdict exactly once

#### Scenario: A correction has only partial coverage

- GIVEN a blocking or advisory correction with a partial validation
- WHEN the change is checked again
- THEN the IDs, consumed correction, attempts and prior evidence MUST remain intact
- AND `trust-review` MUST stay pending even if the earlier approved tree returns

#### Scenario: A hand-written empty result is refused

- GIVEN a trust review in progress of `src/auth/policy.js`
- WHEN `ospec review record` gets `{"findings":[]}`, a `reviewed` entry that
  cites `src/auth/policy.js:999` past its last line, or the `request_digest`
  of another generation
- THEN it MUST refuse with `review-refused` and `next` MUST NOT be `close`
- AND a result with the digest and a real cite of `src/auth/policy.js` MUST
  approve it, its `frozen-review` evidence holding `attestation: relayed`

#### Scenario: A SubagentStop receipt attests the reviewer's result

- GIVEN a trust review in progress and the receipt `review-trust` left for its
  `request_digest`
- WHEN `ospec review record` gets that result with other findings
- THEN it MUST refuse with `review-refused`
- AND the same result, in any key order, MUST approve the review with
  `attestation: subagent-stop`, while without a receipt it is `relayed` with a
  warning

#### Scenario: A reviewer's secret-shaped example is recorded censored

- GIVEN a trust review in progress whose result, attested by its receipt,
  has a finding that quotes a single-quoted password and a vendor token
- WHEN `ospec review record` records it
- THEN the frozen finding MUST hold `[REDACTED:generic-credential]` and
  `[REDACTED:github-token]` in their place, with `attestation: subagent-stop`,
  and a warning per censored text MUST name the finding and the kind
- AND the archived `state.yaml` MUST pass the pre-commit, while a line with a
  real secret added to it MUST block the commit

#### Scenario: Approved review goes stale with the reviewed code

- GIVEN an approved trust review of `src/auth/tokens.js`
- WHEN only `notes.md` changes and `ospec check` runs
- THEN `trust-review` MUST stay `satisfied`
- AND when `src/auth/tokens.js` changes, the next check MUST return it to
  `pending` and `ospec review start` MUST open review 2

#### Scenario: A sink added after the approval leaves the review stale

- GIVEN an approved trust review of `src/auth/tokens.js`
- WHEN the diff adds `src/report.js` without a sink and `ospec check` runs
- THEN `trust-review` MUST stay `satisfied`
- AND when `src/report.js` gains a query built with `${id}`, the next check
  MUST return it to `pending`

#### Scenario: A change without a base commit reviews what it commits

- GIVEN a change opened before the first commit, which commits
  `src/auth/login.js` and leaves `src/other.js` uncommitted
- WHEN `ospec review start` runs
- THEN the candidate MUST hold both paths
- AND once approved, a security-boundary file committed afterwards MUST return
  `trust-review` to `pending` on the next check

#### Scenario: One bounded correction

- GIVEN a trust review whose frozen findings hold one `BLOCKER`
- WHEN the code is corrected inside the frozen paths and `ospec review correct`
  runs
- THEN it MUST return that finding's ID for `review-correction` with the
  validation `request_digest`
- AND a validation without that digest or a real cite of the corrected path
  MUST be refused
- AND a validation that resolves it MUST approve the review, while one that
  does not MUST end the lineage

#### Scenario: Advisory findings are corrected without a successor

- GIVEN an approved trust review of `src/auth/tokens.js` that froze one
  `WARNING`, whose file is then fixed inside the line budget
- WHEN `ospec review correct` runs and `review-correction` resolves that
  finding without a regression
- THEN `trust-review` MUST be satisfied by `frozen-review` evidence of the
  corrected tree, with `correction: advisory`
- AND `reviews` MUST still hold one review, and a second
  `ospec review correct` MUST be refused naming `ospec review start`

#### Scenario: A failed or oversized advisory correction needs a successor

- GIVEN an approved trust review that froze one `SUGGESTION`
- WHEN the fix also changes a file the review never froze
- THEN `ospec review correct` MUST refuse naming `ospec review start`
- AND a correction whose validation detects a regression MUST leave
  `trust-review` `pending`, and `ospec review start` MUST open review 2

#### Scenario: Oversized correction escalates to a successor

- GIVEN a trust review whose frozen findings hold one `BLOCKER`
- WHEN the fix also needs a file the review never froze
- THEN `ospec review correct` MUST refuse naming `ospec review start`
- AND `ospec review start` MUST end the review as `escalated` and open review 2,
  whose request carries the `BLOCKER` as `predecessor_findings`

#### Scenario: The person authorizes one more review

- GIVEN a change whose 3 trust reviews are used and whose reviewed code
  changed after the last one
- WHEN `ospec check` runs
- THEN `review-limit` MUST be open and `ospec review start` MUST refuse with
  `review-limit`
- AND once the user resolves it, `ospec review start` MUST open review 4

#### Scenario: Back on the approved candidate

- GIVEN an approved trust review whose reviewed file changed, so that
  `trust-review` returned to `pending`
- WHEN the file holds the reviewed content again and `ospec check` runs
- THEN `trust-review` MUST be satisfied by that review's evidence without
  another review

#### Scenario: Documentation-only change closes without review

- GIVEN a `docs` change that only touches `docs/security/token-rotation.md`
- WHEN `ospec check` runs with the checks passing
- THEN the answer MUST be `ready` with no `trust-review` obligation

### Requirement: Transactional Close {#REQ-idd-017}

`ospec close` MUST refuse with `evidence-stale` when the `check-run` evidence
that satisfies `checks-pass` was not recorded on the current tree, because the
last `ospec check` settled every tree-bound obligation on that tree. It MUST
then, under a lock held outside the change directory, settle `living-doc`
(REQ-idd-004), refuse with `facts-unasked` a feature that owes its question
(REQ-idd-018), refuse with `close-refused` naming every pending obligation and
open gate, write the changelog entry of REQ-idd-025 and record
`status: closed` with `closed_at` atomically; that state is the resume marker. It MUST then rewrite the evidence section of `change.md`,
when it exists, and move `idd/<change-id>/` to
`idd/archive/<YYYY-MM-DD>-<change-id>/`, dated by `closed_at`. The move MUST
keep the inventory digest of the archive transaction (O6A) equal on both
sides; when a rename fails it MUST copy to a staging directory, compare the
inventories and only then replace the destination and remove the origin. Run
again after an interruption, close MUST finish the move: a destination with the
origin's inventory removes the origin, a destination with other content MUST
be refused with `archive-conflict`, and an already archived change MUST report
`already_complete`. A refused close MUST leave the change open where it was and the changelog
untouched.
The result MUST name the destination, its file count and its inventory digest.
`openspec/` is never touched (REQ-idd-002).

The result MUST also return `checks_cover`, whether the `check-run` evidence
that satisfies `checks-pass` covers the tree the close leaves, so the checks
need not run again before the push (#571). Since close refuses any other
tree, the tree it leaves is the one the evidence proved plus what it wrote:
`idd/archive/<YYYY-MM-DD>-<change-id>/` and, when written, `idd/facts.yaml`
and the changelog of REQ-idd-025. When the evidence covers it, `checks_cover` MUST
hold `covered: true`, the `evidence` id, `tree`, the git tree of the whole
working tree once archived (tracked and untracked files, never ignored ones,
`idd/` included, and the review receipts and the turn count as `HEAD` has
them), which `git rev-parse HEAD^{tree}` prints after committing all of it,
`wrote`, the paths close wrote, and `runs`, each run of that evidence with
its `id`, `name`, `command` and the `tests`, `tests_passed` and
`tests_skipped` it recorded, so a pull request can quote what passed without
running the checks again (#606); the text output MUST print
`checks: <evidence> covers this tree; skip them before the push while git rev-parse HEAD^{tree} prints <tree>`.
Any other edit makes `HEAD^{tree}` differ, and the checks run again. The
evidence MUST NOT cover the tree when it names a check it skipped (E1.67),
when no `check-run` evidence satisfies `checks-pass`, when the close finishes
an earlier one or reports an archived change, since that close compared no
tree with the evidence, or when git cannot write the tree: `checks_cover`
then holds `covered: false`, the `evidence` id when there is one, `wrote`
and the `reason`, without `tree`, and the text output MUST print
`checks: run them before the push: <reason>`. An `ospec run` that counts as
the only check records `check-run` evidence and covers the tree as a check
does.

#### Scenario: The check evidence covers what close wrote

- GIVEN a change whose checks passed on one tree, with a declared changelog
- WHEN `ospec close` archives it and writes its changelog line
- THEN `checks_cover` MUST name that evidence, the archive and the changelog,
  and a tree equal to `git rev-parse HEAD^{tree}` once everything is committed
- AND its `runs` MUST give the tests, passes and skips each check run recorded
- AND after any other edit is committed, `HEAD^{tree}` MUST differ from it
- AND when that evidence skipped a check, `checks_cover` MUST NOT cover the
  tree and MUST name the check that did not run

#### Scenario: Edit after the last check

- GIVEN a change whose checks passed on one tree
- WHEN a file changes and `ospec close` runs
- THEN it MUST be refused with `evidence-stale` and the change MUST stay open
  in `idd/<change-id>/`

#### Scenario: Close finishes an interrupted move

- GIVEN a closed change whose copy reached `idd/archive/` before its origin was
  removed
- WHEN `ospec close` runs again
- THEN the origin MUST be removed and the result MUST name the archive

### Requirement: Open Facts Declaration {#REQ-idd-018}

Recording a resolved intent, including the resolution of `ambiguous-intent`,
MUST declare its open facts: the behavior questions that neither the request
nor the code settles, such as defaults, invalid or edge input, error versus
silent handling, normalization and compatibility with existing behavior. The
declaration MUST be either at least one question (`--open-fact`, repeatable)
or `--no-open-facts` with the `--basis` that settles every behavior, never both
and never neither; otherwise `record intent` MUST be refused with
`facts-undeclared`. A `feature` MUST instead cover every category its project
covers (E4.16): `inputs`, `uniqueness`, `persistence`, `copy` and `errors`
always, and `url-state` and `accessibility` when the plan has a UI file
(`.html`, `.htm`, `.css`, `.scss`, `.sass`, `.less`, `.jsx`, `.tsx`, `.vue`,
`.svelte`, `.astro`, and the server templates `.cshtml`, `.razor`, `.erb`,
`.ejs`, `.hbs`, `.handlebars`, `.jinja`, `.jinja2`, `.j2` and `.twig` by their
last extension, E1.104), whatever UI the project has (E1.117), or when the
project has no code, a product or test file that is not a UI file. The plan is
the `--path` of the same write and, for a change that becomes a `feature`, the
paths it had already declared. Those two MUST be accepted when given, and a
stored state MAY leave them out. Each category is covered
with one or more concrete `--open-fact` questions naming a value, limit or format, a single `--cite`
of `path:line` that exists in the tree or `fact:<id>` from the project ledger,
or a `--quote` of at least 12 characters
taken from `--request`.

Since E3.7, `close` MUST preserve identifiable answers to feature categories
in `idd/facts.yaml` (JSON, schema `idd-facts/v1`, array `facts`). Only a
resolved `open-facts` gate with final source `user` or `user-dialog` qualifies.
The gate keeps its questions. A single question takes its answer verbatim or
the answer after its exact `question → ` prefix. A batch needs a distinct
named line per question. Scope, unassigned answers, unverified and delegated
answers remain in the change. With no matching v2 component there is no entry.
The closed state's `facts.components` freezes the component ids matched by
plan and diff. Each fact keeps these ids, change, closing time, gate position
(from 1), source, category, question and answer. Its id is a deterministic
lowercase SHA-256 hex digest of those fields. Writes MUST validate the ledger,
serialize under a project lock and replace it atomically. Resuming a close
MUST neither duplicate facts nor reactivate retired ones.

`next --path <file>` (repeatable) before opening, and `next` on an open
change with its plan and diff, MUST offer only active `project_facts` with
a common component and a matching archived answer. A feature MAY cover
the same category with `--cite <category>=fact:<id>` (stored as
`{kind: "fact", id}`). A fact never answers a gate or counts as the question
owed for high risk. The ledger cannot be cited by line. `ospec facts retire
<id> --reason <text>` MUST preserve the entry with its retirement time and
nonblank reason. Repeating the same retirement changes nothing.

`record intent`, `check` and `close` MUST refuse a missing, retired,
unsubstantiated or mismatched fact with `cite-unresolved`. An unreadable or
invalid ledger MUST NOT be overwritten. A repeated intent MAY replace only
such invalid fact citations with valid coverage, including a new question.
A new batch asks only the added questions. Prior answers stay in their gates.

Since E1.167 a feature MAY also ask scope questions without a prefix or
with `scope:` (use the prefix when the question contains a colon). Scope
MUST accept questions only and MUST NOT satisfy a required category or the
high-risk question. Unknown prefixes, mixed questions and citations in one
category, multiple citations for one category and repeated question text
after trimming across a new feature declaration MUST fail with
`facts-undeclared`. Coverage MUST keep one entry per question in category
order, scope last, preserving declaration order within each category. A
repeated intent MUST preserve each recorded group in full and in order,
subject to the fact replacements above and UI and risk extensions below.
Older states remain readable.

Since E1.75, at least one category MUST be a question
only when the risk level of the change is `high` (REQ-idd-035): when
`public-contract`, `persistent-data` or `security-boundary` is among the
change's signals or, since E1.79, when the model raised it to `high`,
whichever category it is: `record intent` MUST refuse
with `facts-undeclared` coverage made only of cites and quotes when the plan of
the same write, the signals already recorded under a raised kind (REQ-idd-011)
or `--security` derive one of them, naming the signal's reason, and without
them such coverage MUST open the change with no `open-facts` gate. A state
recorded before this rule, with every category cited, MUST stay valid. When
one of those signals joins later a feature whose coverage asks nothing
(`ospec signals`, `record signal` or the diff in `ospec check`), or `record
risk` raises it to `high`, the question is owed: the signal MUST be recorded
and its obligation derived as always,
`next` MUST return `ask-open-facts` where `open-facts` sits in the gate order,
`check` MUST answer `needs-decision` on `open-facts` with that reason when no
obligation is pending, and `close` MUST refuse with `facts-unasked`. The
`record intent` that pays it MUST repeat the intent and turn the cites or quotes of
one or more categories into `--open-fact` questions, keeping every other
category with its cite; it MUST then replace the facts and open a new
`open-facts` entry whose reason names the signal, or the raise and its reason,
and any other change of the
coverage MUST be refused with `intent-conflict`, as a repeated intent with
other facts is once a category asks. When the plan or the diff of a feature
recorded without `url-state` or `accessibility` touches a UI file later,
`check` and `close` MUST refuse until it covers them (REQ-idd-014). The
`record intent` that repeats its intent MUST take the ones it lacks and keep
every other category as recorded (E1.117): given alone, the recorded cites are
not read again, since the diff may have moved their lines. One added as an `--open-fact` MUST open a
new `open-facts` entry whose reason names it, and MUST be refused with
`open-facts-open` while the questions already asked have no answer. A question is concrete when it holds a digit, a quoted
value of at least 3 characters besides spaces, or a word beyond the category's
own name. A cited line MUST hold a letter or a digit, and no two categories MAY
share the same `path:line`, fact id or fragment. A cite of a manifest or a
lockfile MUST be refused with `cite-unresolved`, since it settles no behavior.
The rules MUST judge the file the cite reaches inside the project, with its
spelling normalized (`./a`, `a/./b`, a trailing slash) and symlinks resolved,
and the coverage MUST store that file. A path cite outside the documentation MUST name a file of the plan or the diff,
which `record intent` verifies once the plan of its own write is declared,
refusing with `cite-outside-plan` and writing nothing, and `check` and `close`
verify again (REQ-idd-014). The `how` of that refusal in `record intent` MUST
be the `ospec signals --path` of `check` on a change that exists, and the
`--path` of the same write on the write that opens the change (E1.118). A path
cite MUST store, as `sha256`, the sha256 in hex of its line without the spaces
at either end, and a repeated intent MUST keep the cite already recorded, with
its fingerprint or without one. `check` MUST warn, without refusing, of each
cite whose line in the working tree no longer has that fingerprint: the warning
names the nearest line that has it, the earlier on a tie, or else that the file
is gone, is not text, has no such line or holds other text there, and asks to
check that the code still settles the category or to ask it with the
`user-decision` gate. A state recorded before these rules MUST stay valid, and
a cite without a fingerprint is not compared. An intent raised to another kind (REQ-idd-011) keeps the
answered `open-facts` entries of the facts it replaced, so only an open entry
MUST have open questions. A basis that cites nothing MUST
be refused, and the refusal MUST include the command. A refused feature
coverage MUST print the template of the categories it has to cover: without a
UI file in the plan, the one `next` gives before the change opens. The CLI usage MUST list
the seven categories and the rule that at least one is a question with those
signals. The declaration MUST be stored in `facts`, with repeated
questions recorded once for non-feature kinds. Open facts MUST open the `open-facts` gate, which only
`record intent` opens, and which MUST be resolved only by the user's answer
with its source. While it is open, `next` MUST return the questions as one
batch, so they are asked together before the change is built.

Since E1.158 each open fact MAY carry its options, the answers the agent
offers: `record intent` MUST take `--option <key>="<label>: <why>"`,
repeatable, whose key is the number of an open fact from 1, in the order
given, or the category of a feature's single question (including `scope`).
For multiple questions in a category the key MUST be `<category>.<n>`,
numbered from 1 within that category. A bare repeated category, an unknown
index or a number alone on a feature MUST fail with `options-invalid`.
The command for missing options MUST use those same keys.
An option splits at the first
colon a space follows into a label and its why, neither of them blank nor on
more than one line. A question with options MUST have 2 to 4, no two labels
alike but for case, in the order given: the first is the recommended one.
Otherwise, or with a key that names no question, `record intent` MUST be
refused with `options-invalid`, writing nothing. The options MUST go on the
`open-facts` entry the same write opens, as `options`: one entry per question
with options, `{question, options: [{label, why}]}`, in the order of the
questions. Options on a write that opens no `open-facts` entry MUST be refused
with `gate-not-open`, but the same intent given again while `open-facts` is
open MUST give the questions it names the options it gives, keeping those of
the others, and a replay of the options already recorded MUST change nothing,
also once the gate is answered. Options given or replaced count as a change of
the gate for the turn fence (REQ-idd-008). `next` MUST show the options of the
questions the gate asks in `pending_decision.options`, leaving out those of a
question it no longer asks, and the `how` of its `resolve-gate` step MUST say
to end the turn with each question and its options, in the user's language,
the recommended one first and each with its why, and to record the option the
user chose as `<question> → <label>: <why>`, or their own words, never a bare
yes or no; while a question has no options, the `how` MUST first give the
command that gives them (E1.159): on a feature, `record intent` with its
kind, summary, acceptance and request and each category as recorded
(`--open-fact`, `--cite` or `--quote`), and on any other kind `record intent`
with its kind, summary and acceptance, each followed by `--option
<key>="<label>: <why>"...` for each question without options, by its category
or its number. `record intent` MUST warn of each question of the open entry
without options, since the dialog of `ospec-workflow-mod` leaves it to the chat
(REQ-install-048) and an automatic run gives its session one turn to give them
(REQ-idd-031).
`validateState` MUST refuse `options` on a gate other than `open-facts` and
`user-decision`, and options that name a question twice, hold fewer than 2 or
more than 4 options, two labels alike but for case, a blank label or why, one
on more than one line, or any other key.

E1.213 applies to both this command and `user-decision` (REQ-idd-008).
Each new set of options MUST include one `--compare <key>=<JSON>` (omit
the key and equals on `user-decision`). Only nontechnical preferences use
`preference` instead of JSON and only `user-decision` accepts `permission`.
Other gates take neither flag. Store `comparisons` alongside gate options,
in question order. An absent array or null slot preserves older history.
Pending slots without comparisons count as missing options for display
and delegation, including the usual one turn to supply them in auto.

The CLI MUST reject incomplete comparisons with `options-invalid` before
writing, validate them on read and include their substance in the option
reasons for chat, dialog, next and auto (including delegated output).
Require goal, distinct criteria, ordered rows matching labels with distinct
methods, results for every criterion, costs, verified sources and observations,
a robust option, three or four approaches (two only with a binary justification),
rationale, uncertainty and reversal
condition as in the IDD approvals reference. The agent checks feasibility.
A changed technical winner requires a revision and a new observation.

#### Scenario: Recovery after missing confirmation (E1.152)

- GIVEN a client has job.list but the plugin lacks it
- WHEN the proposal only offers skipping or warning without comparison
- THEN neither gate may offer it or auto select it
- AND a verified event buffer compared against skipping may be recommended.

#### Scenario: Each open fact carries its options, the recommended one first

- GIVEN a bug recorded with the open facts "Is the threshold checked after the
  discount?" and "Is an unknown code an error?", and `--option 1="After the
  discount: the threshold reads what the customer pays"` and `--option
  1="Before the discount: the threshold reads the list price"`
- WHEN `next` runs
- THEN `pending_decision.options` MUST hold those two options for the first
  question, and its step MUST give the command that gives the second its
  options, `ospec record intent --change <id> --kind bug --summary "<summary>"
  --acceptance "<acceptance>" --option 2="<label>: <why>"...`
- AND the same intent with two `--option 2=...` MUST keep the options of the
  first question and give the second its own
- AND on a feature that command MUST declare each category as recorded and
  name the question by its category, and with its placeholders filled in it
  MUST run as printed
- AND one option for a question, five, two labels alike or an option without
  its why MUST be refused with `options-invalid`

#### Scenario: A second session cites an archived answer (E3.7)

- GIVEN a feature closed with a direct answer about rounding in `inputs`
- WHEN a second feature on the same component cites that fact for `inputs`
- THEN it can close without asking about rounding again
- AND if the fact is retired before that close, `next` MUST omit the fact
  and `close` MUST require replacement coverage
- AND a delegated answer to the same question MUST NOT produce a fact

#### Scenario: Multiple questions per category and optional scope (E1.167)

- GIVEN a feature with a living document, two input questions, an unprefixed
  scope question and citations for the remaining categories
- WHEN the questions take options under `inputs.1`, `inputs.2` and `scope`
- THEN `next` MUST show all three questions with their own options in one batch
- AND a delegated resolution MUST keep all three question and answer pairs in
  the gate and in the request log of `change.md` (REQ-idd-004)

#### Scenario: An intent without the declaration is refused

- GIVEN a new change with kind, summary and acceptance
- WHEN `record intent` runs without `--open-fact` or `--no-open-facts`
- THEN it MUST be refused with `facts-undeclared` and no change MUST be opened

#### Scenario: One cite cannot cover every category

- GIVEN a feature whose seven categories cite `README.md:1`, or repeat one
  fragment of `--request`
- WHEN `record intent` runs
- THEN it MUST be refused with `facts-undeclared`, naming the category that
  reuses the cite
- AND a cite of a blank line or of a line such as `---` MUST be refused with
  `cite-unresolved`

#### Scenario: A cite lands where the behavior is settled

- GIVEN a feature that cites `package.json:2` for one category
- WHEN `record intent` runs
- THEN it MUST be refused with `cite-unresolved`, naming the manifest
- AND a cite of `src/store.js:1` MUST be refused with `cite-outside-plan`,
  writing nothing, with `add --path src/store.js to this record intent` as its
  `how` (E1.118)
- AND while the diff touches `src/store.js` the same cite MUST open the
  change, and once the diff leaves it `check` MUST refuse it with
  `cite-outside-plan` until `ospec signals --path src/store.js` declares the
  file

#### Scenario: A cited line that changed warns in check

- GIVEN a feature that cites `src/store.js:1`, a file of its plan
- WHEN a line is inserted above it, and `check` runs
- THEN `check` MUST warn `cite persistence=src/store.js:1 no longer reads as
  recorded: it is now at line 2`, with the way to ask the category, and refuse
  nothing
- AND the same line indented or ending in CRLF MUST NOT warn
- AND a repeated `record intent` MUST keep the recorded fingerprint, so the
  warning stays until the line reads as recorded again

#### Scenario: A feature asks at least one category when it has a risk signal

- GIVEN a feature whose categories each cite a distinct existing line or
  fragment of `--request`
- WHEN `record intent` runs with `--path src/api/totals.js` or `--security`
- THEN it MUST be refused with `facts-undeclared`, the signal's reason and the
  command
- AND without them the same coverage MUST open the change with no gate, and the
  change MUST close without asking
- AND the same coverage with one category as a concrete `--open-fact` MUST open
  the change with `open-facts` open

#### Scenario: A risk signal from the diff asks a cited feature

- GIVEN a feature opened with every category cited and no risk signal
- WHEN its diff adds `db/migrations/001.sql` and `ospec check` runs
- THEN `persistent-data` MUST be recorded, `check` MUST name the decision on
  `open-facts`, `next` MUST return `ask-open-facts` with the `record intent` of
  its intent and cites, and `close` MUST refuse with `facts-unasked`
- AND that `record intent` with the cite of `persistence` turned into an
  `--open-fact` MUST open `open-facts` with that question and a reason naming
  `persistent data`
- AND a cite changed or a category dropped at the same time MUST be refused
  with `intent-conflict`

#### Scenario: A feature the model raises to high asks a category

- GIVEN a feature opened with every category cited and no risk signal
- WHEN `ospec record risk --level high --reason "<why>"` runs
- THEN `next` MUST return `ask-open-facts` with a reason naming the raise and
  its reason, and `close` MUST refuse with `facts-unasked`
- AND a raise to `standard` MUST owe no question

#### Scenario: A feature that touches no UI file covers five categories

- GIVEN a project with `src/tasks.js`, with or without `web/index.html`
- WHEN `next` runs before any change
- THEN its `feature` template MUST ask `inputs`, `uniqueness`, `persistence`,
  `copy` and `errors`, and name `url-state` and `accessibility` as left out
- AND a `record intent` refused for a question without its category MUST
  print that template, the five categories asked MUST open the change with
  `--path src/tasks.js` or without a `--path`, and `--path web/index.html`
  MUST ask all seven
- AND a project whose only code is `index.html`, or without code, MUST get
  the template of the seven and refuse the five

#### Scenario: A UI file that comes later asks its categories

- GIVEN a feature recorded with five categories and its questions answered
- WHEN its diff changes `web/index.html`, or `ospec signals --path
  web/index.html` adds it to the plan
- THEN `check` and `close` MUST refuse with `facts-undeclared`, naming that
  file, `url-state` and `accessibility`, and the `record intent` that adds them
- AND that `record intent` with a cite for `url-state` and an `--open-fact` for
  `accessibility` MUST keep the five as recorded and open `open-facts`
- AND a recorded category changed at the same time MUST be refused with
  `intent-conflict`

#### Scenario: A server template is a UI file

- GIVEN a project with `src/app.py`
- WHEN the plan or the diff of a feature has `Views/Home/Index.cshtml`,
  `app/views/posts/show.html.erb`, `templates/page.jinja` or
  `roles/web/templates/nginx.conf.j2`
- THEN the feature MUST cover all seven categories
- AND a project whose only code is server templates MUST cover all seven, as
  one whose only code is `index.html`

#### Scenario: No open facts records its basis

- GIVEN a typo fix whose request settles every behavior
- WHEN it is recorded with `--no-open-facts --basis "only the spelling changes"`
- THEN `facts.basis` MUST hold that basis and no gate MUST be open

#### Scenario: Open facts are answered by the user

- GIVEN a change opened with the open facts "Is an unknown code an error?" and
  "Does case matter?"
- WHEN the user answers both
- THEN `record gate --gate open-facts --resolve --answer <their words> --source user`
  MUST resolve the gate
- AND an attempt to open `open-facts` through `record gate` MUST be refused

### Requirement: Read-Only Doctor {#REQ-idd-019}

`ospec doctor` MUST diagnose the installed hosts and the project without
writing anything: no file, no lock, no state recovery and no host command that
changes the host's configuration (`models` runs one that writes only the
host's own data, as it says). The one exception is `--repair` (E1.46), which MUST only move an
unreadable IDD state aside, as the `idd-change` check says. It MUST report every check it runs with a `status` of `ok`, `info`,
`warn` or `error`, its `scope` (`runtime`, `checkout`, `project` or a host
target) and, for `warn` and `error`, the `cause` and the `action` that fixes it.
It MUST exit with 1 when any check is `error` and with 0 otherwise; warnings
never change the exit code. `--json` MUST print the result. Without
`--target`, a host with no installation detected MUST be skipped; with
`--target <host>`, only that host is checked and a missing installation MUST be
an `error`. The hosts are the seven targets: `claude`, `codex`, `cursor`,
`antigravity`, `opencode`, `github-copilot` and `vscode`.

The JSON `capabilities` object MUST map exactly the examined targets to rows
with `name`, `value`, `source` and `scope`. Text MUST summarize them per target.
The adapter's declared effort field and the installation's hooks check MUST
remain separate from session observations and operation probes. The Claude
mod marker only identifies a process signal. Session hook execution and
delegation without a trace MUST remain `unknown` (source `none`). Only a
successful `hook-responds` check verifies its synthetic PreToolUse operation
(Claude Read, Antigravity write_file or OpenCode shell denial). A failed check reports
`failed`, an absent probe `unknown`. The report MUST add no queries or
change check counts or exit status.

The checks MUST cover at least:

- `runtime`: where the running CLI lives and its version.
- `checkout`, only when the project is the ospec-workflow source: `dist-drift`
  when the built plugin's version differs from `package.json`, `install-drift`
  when an installed host's version differs, and `git-hooks` when the
  repository's pre-commit or commit-msg hook is missing from the folder git
  runs them from (`git rev-parse --git-path hooks`: in a linked worktree the
  main repository's; with `core.hooksPath` that folder, and the action names
  the lines to add there, since `setup:git-hooks` never writes it).
- `project`: `idd-config` (`error` when `idd/config.yaml` is invalid), `mode`,
  `idd-checks` (`warn` when configuration is valid or absent and at least one
  valid open IDD change has no declared checks; action MUST name `checks:` in
  `idd/config.yaml`, require explicit approval and include a candidate when
  known; no warning for only archived or closed changes),
  `sdd-package` (`error` when `mode: sdd` and an installed host lacks the SDD
  package, `warn` when `openspec/changes/` holds a change it cannot continue),
  `idd-change` for every change under `idd/` (`warn` with
  `ospec close --change <id>` for a closed change still outside the archive,
  `warn` with `ospec status` for an interrupted write that left only
  `state.yaml.bak`, `error` for an unreadable state, with
  `ospec doctor --repair` and the version-control restore as the action,
  `info` with `ospec next --change <id>` for an open change), `sdd-change` for every change
  in `openspec/changes/` (`info` with `/sdd-continue <name>`),
  `strict-tdd-hook` (`warn` when the installed pre-commit hook's active mode,
  read from that same folder,
  and the other Strict TDD source disagree: IDD follows `strict_tdd`, and
  `mode: sdd` or a missing `idd/config.yaml` follows `testing.tdd_mode`),
  `session-dir` (`warn` when `.ospec/` exists and git tracks files under it,
  with `git rm -r --cached .ospec`, or does not ignore `.ospec/session/latest.md`;
  the hooks make the folder ignore itself, REQ-hooks-028) and
  `hook-guards` (`warn` naming every `DISABLE_*` guard set to `true`).
- `claude`, read from the Claude Code configuration directory
  (`CLAUDE_CONFIG_DIR` when set, else `~/.claude`, as Claude Code and the
  router of REQ-install-045 resolve it): `plugin` (`error` when an
  installation's directory or manifest is missing, `warn` when several
  installations exist), `guard-settings` (warn with the file and remedy for
  each disabling or unreadable settings file of REQ-idd-031, including local
  overrides, without printing environment values), `hooks` (`error` when
  `hooks/hooks.json` or its launcher is missing, `info` when no native binary
  ships for the platform), `hook-responds` (only when `hooks` found the
  launcher: it runs the installed launcher's `pre-tool-use` on a harmless
  `Read` from the system temporary directory, with a 5 s timeout, and is
  `error` when it times out, exits non-zero or reports `[ospec error]`, since
  a failed child still exits 0 with a fail-closed `ask`. After the absolute
  Node probe succeeds, it MUST also probe the installed command with
  `node` from PATH, preserving `--output-redaction` when present. An
  unrecognized command MUST fail without shell evaluation. Missing Node
  MUST report how to repair PATH), `hook-failure` (warn when Claude Code
  support for `onFailure: "block"` is unknown, older than 2.1.295 or the
  setting is missing, inform on adapters without launch protection),
  `output-redaction`
  (only when the `PreToolUse` command passes `--output-redaction`: `warn` when
  `claude --version` is older than 2.1.121, the first version that applies
  `updatedToolOutput` to every tool, or cannot be read), `router` (`ok` for
  the installed router in `rules/ospec-workflow.md`, for an old block in
  `CLAUDE.md` equal to it or for the project's team router; `warn` naming
  `ospec router install` when none is there, when the old block differs or
  has no end marker, or when the team router differs; `warn` when the rules
  file ospec wrote or published comes from another version, since a new
  session refreshes it, and when the file differs from every router ospec
  wrote or published up to the installed plugin, naming `ospec router
  install --force` without saying who wrote it; `info` after `ospec router
  off`),
  `router-duplicate` (`warn` when text outside the block loads ospec skills,
  when the rules file and an old block both hold the router, or when the
  rules file and the team router both load),
  `budget` (`warn` when the router exceeds the 4 KB always-on budget of
  E0.4) and `engram` (read-only Engram detection; `info` when the binary is
  absent, because Engram is optional; with Engram configured, `warn` when
  `<config>/settings.json` cannot be read or lacks an allow rule of
  REQ-install-046 for a tool the user does not list under `ask` or `deny`,
  since auto mode can deny those memory writes) and `claude-mod` (E1.80,
  REQ-install-048: `ok` with the value of `OSPEC_CLAUDE_MOD` when the
  doctor's environment has it, as every process of a Claude Code session
  that loads `ospec-workflow-mod` does; `info`, with the cause and the action,
  when `installed_plugins.json` lists `ospec-workflow-mod@<marketplace>` and
  the variable is absent, as outside a session, with `--safe-mode` or before
  Claude Code 2.1.286; no line with neither; never `warn` or `error`, and no
  other check changes with the mod). Writing the router is
  `ospec router`'s job (REQ-install-045), never the doctor's.
- `codex`, `cursor`, `antigravity`, `opencode` and `github-copilot`, each found
  by the `.ospec-workflow-install.json` its global installer writes (Codex
  under `CODEX_HOME` when set; OpenCode under `OPENCODE_CONFIG_DIR` >
  `$XDG_CONFIG_HOME/opencode` when absolute > `~/.config/opencode`): `install`
  (`error` when the manifest is not readable or records no version or `0.0.0`,
  which only a stub install writes), `runtime` (`error` when the installed
  `scripts/ospec.js` is missing, or the shim beside it that the protocol runs,
  `bin/ospec.cmd` on Windows and elsewhere `bin/ospec`, which is also `error`
  without its execute bit, E1.45), `markers` (`error` naming the file when an
  installed skill or agent still carries `__OSPEC_RUNTIME_DIR__`,
  `__OSPEC_SHARED_DIR__` or `{{ospec-cli}}`), `router` (`warn` when the router
  file or the Codex `AGENTS.md` block is missing, or when that `AGENTS.md` still
  holds the pre-E0.4 orchestrator; for `opencode`, `error` when
  `<configDir>/AGENTS.md` lacks the marked router block or when `opencode.json`
  or `opencode.jsonc` still lists the broken relative glob `instructions/*.md`,
  so previous broken installs fail the doctor check), `budget` (as for
  `claude`), `hooks` (`error` when the host's hook file is missing) and
  `engram` (as for `claude`, with that host's `engram setup` action; for
  `antigravity`, also `warn` when `~/.gemini/antigravity-cli/settings.json`
  cannot be read or lacks non-destructive `mcp(engram/<tool>)` allow rules not
  listed under `ask`/`deny`). For
  `antigravity`, `ospec doctor` MUST detect `~/.gemini/config/plugins/ospec-workflow`
  as primary (falling back to legacy `~/.gemini/config` with `plugin-layout` `info`
  recommending `npm run setup:antigravity`), check `.antigravity-plugin/plugin.json`
  (`plugin-manifest`, `error` if missing), warn `legacy-duplicate` when both plugin
  and legacy `~/.gemini/config/.ospec-workflow-install.json` coexist, and run
  `hook-responds` (when `scripts/hooks/ospec-antigravity-hook.js` is present or
  referenced by `hooks.json`: executes it with `cwd` set to the installed root and an
  AGY `write_file` `Path` probe targeting `idd/ospec-doctor-probe/state.yaml` in
  `os.tmpdir()` with 5 s timeout, writing nothing, and reports `error` unless exit 0
  with `decision: "deny"` and no `[ospec error]`) and `sandbox-cli` (`warn` when
  `~/.gemini/antigravity-cli/settings.json` sets `enableTerminalSandbox: true`,
  `agentMode: "auto"`, or is unreadable JSON; `ok` otherwise).
- `vscode`, found by the `ospec-workflow` plugins named in
  `chat.pluginLocations` of the user settings of VS Code and VS Code Insiders,
  read as an array or as a `{ path: enabled }` map: `plugin-locations`
  (`error` for an entry that loads the ospec-workflow source checkout or names
  a missing path, `warn` when several ospec-workflow builds are registered),
  `agent-files` (`warn` when `chat.agentFilesLocations` names a directory inside
  the plugin) and, for the first registered build, `runtime`, `markers`,
  `router`, `budget`, `hooks` and `engram` as above.
- For `opencode`, check the external native CLI for a stable version of at
  least 2.0.32. Check every ospec copy under `plugins/` and `plugin/` in
  the user, additional configuration and project directories. Never import
  the plugin. Each verified guard must deny and record a synthetic shell
  request in isolation before reporting `hook-responds` as verified.
  Warn on multiple copies and duplicate ospec skills in compatibility
  directories. Explain that an existing background service does not inherit
  terminal variables. Report a corrective action for each failure.
- `models`, for every checked host, `claude` included, whose models the user's
  map (REQ-install-020) assigns, and for no other (E1.156): the host's entry in
  `scripts/lib/model-vocabulary.js` decides how. A host whose CLI lists its
  models runs that command without a shell and within 30 s (`opencode models
  --standalone` for `opencode`, which changes no host configuration and leaves
  no process behind; it only writes OpenCode's own data). Only a
  `<provider>/<model>` line without spaces counts as a model, and the list
  holds only the providers the user has configured, so it compares the name
  before any `#` variant exactly, and only when the list holds a model of its
  provider (the part before its first `/`, or the whole name without one); a
  host with known aliases (`antigravity`, whose `agy models` lists concrete
  IDs and not its aliases) compares the lowercase name with them. Each
  assigned model the host lacks is a `warn` with the tier as `subject`, a
  cause naming the host, the tier and the model, and
  `npm run setup:<target> -- --model <tier>=<new>` as the action. Each
  assigned model whose provider the list does not hold is an `info` with the
  tier as `subject`, naming the provider, and the action of configuring it or
  logging in to it (`opencode auth login`). The check is `ok` only when every
  assigned model was compared and none is missing. A host that cannot list
  its models (`claude`, `codex`, `cursor`, `vscode`, `github-copilot`), or
  whose command is missing, fails, times out, prints no model line or is a
  Windows `.cmd` shim, is `info` and never `warn` or `error`. A map that cannot be read is one `runtime` `models`
  `warn`, with the reason and the fix, and assigns no model to check.
- With the checkout, `install-drift` covers every installed host, and the
  VS Code build's version counts as its installation.
- `project` also reports `codex-repo` when the project has a repository Codex
  install (`install:codex -- <repo>`): `warn` when neither the repository nor a
  global Codex install provides the IDD protocol, `info` when the global one
  does. It reports `opencode-plugin` when the project has
  `.opencode/plugins/ospec.js`: `warn` when a global
  `<opencodeConfigDir>/plugins/ospec.js` shadows it (OpenCode loads one plugin
  per id), even when the files are identical, and `ok` otherwise. It also
  reports `opencode-skills` (`error`) when the project has an OpenCode repo
  install whose `idd` skill still lives in root `skills/idd/SKILL.md` without
  `.opencode/skills/idd/SKILL.md` or configured `skills` in `opencode.json(c)`.
  `sdd-package` names every installed host without the SDD package.

#### Scenario: Doctor writes nothing

- GIVEN a project with an interrupted `record` that left only `state.yaml.bak`
- WHEN `ospec doctor` runs
- THEN it MUST report `idd-change` as `warn` with `ospec status` as the action
- AND the project tree MUST be byte-identical afterwards

#### Scenario: Repair moves an unreadable state aside

- GIVEN `idd/broken/state.yaml` that is not JSON, beside its `change.md`
- WHEN `ospec doctor` runs
- THEN `idd-change` MUST be `error` with `ospec doctor --repair` in its action,
  and the file MUST stay where it is
- WHEN `ospec doctor --repair` runs
- THEN the file MUST become `idd/broken/state.yaml.corrupt-<UTC time>`, with a
  `-<n>` suffix rather than over an earlier copy, `change.md` MUST stay, and
  `idd-change` MUST be `warn` naming the copy, with `ospec status` as the
  action when `state.yaml.bak` exists (reading the change restores it) and
  otherwise `ospec record intent --change broken` or
  `git checkout -- idd/broken/state.yaml`
- AND the exit code MUST be 0
- AND only `idd/<id>/state.yaml` of a change outside `idd/archive/`, a regular
  file in a real directory, that `idd-change` reports as `error` (not JSON,
  invalid against the schema, or declaring another change) MUST move: a
  symlink stays `error`, and nothing else in the project changes

#### Scenario: A model the host no longer lists is a warning with the fix

- GIVEN the user's map assigns `zai/glm-4` to the `cheap` tier of OpenCode and
  `opencode models --standalone` lists `zai/glm-5` but not `zai/glm-4`
- WHEN `ospec doctor` runs
- THEN `models` for `opencode`, subject `cheap`, MUST be `warn` with
  `npm run setup:opencode -- --model cheap=<new>` as the action
- AND the exit code MUST be 0
- AND without `opencode` on the PATH the same check MUST be `info`

#### Scenario: A model of a provider the list does not hold is not judged

- GIVEN the user's map assigns `anthropic/claude-x` to the `premium` tier of
  OpenCode and `opencode models --standalone` lists only `opencode/*` models
- WHEN `ospec doctor` runs
- THEN `models` for `opencode`, subject `premium`, MUST be `info`, naming
  `anthropic` and the action of configuring it or logging in to it
- AND no `models` check for `opencode` MUST be `ok`

#### Scenario: An outdated installation is a warning

- GIVEN the ospec-workflow checkout at one version and a Claude installation at
  an older one
- WHEN `ospec doctor` runs from the checkout
- THEN `install-drift` MUST be `warn` with `npm run setup:claude` as the action
- AND the exit code MUST be 0

#### Scenario: A host installed before the IDD runtime fails

- GIVEN a Cursor installation whose manifest exists but has no `scripts/ospec.js`
- WHEN `ospec doctor` runs
- THEN `cursor/runtime` MUST be `error` with `npm run setup:cursor` as the action
- AND the exit code MUST be 1

#### Scenario: VS Code loads the source checkout

- GIVEN `chat.pluginLocations` naming the ospec-workflow source checkout and its
  `dist/vscode` build
- WHEN `ospec doctor` runs
- THEN `vscode/plugin-locations` MUST be `error` for the checkout, with
  `npm run setup:vscode` in the action
- AND the build MUST still be checked

#### Scenario: SDD mode without the SDD package fails

- GIVEN `mode: sdd` in `idd/config.yaml` and a Claude installation without the
  SDD package
- WHEN `ospec doctor` runs
- THEN `sdd-package` MUST be `error` naming `--with-sdd`
- AND the exit code MUST be 1

#### Scenario: A broken Claude hook fails even though it exits 0

- GIVEN a Claude installation whose `pre-tool-use` child exits with code 3
- WHEN `ospec doctor` runs
- THEN `claude/hook-responds` MUST be `error` naming `exit 3`, with a cause and
  an action
- AND the project and home trees MUST be byte-identical afterwards

#### Scenario: Output redaction on an old Claude Code is a warning

- GIVEN a Claude installation whose `PreToolUse` passes `--output-redaction`
  and `claude --version` reporting 2.1.13
- WHEN `ospec doctor` runs
- THEN `claude/output-redaction` MUST be `warn` naming 2.1.121
- AND without `--output-redaction` the check MUST NOT be reported

#### Scenario: The Claude Code mod is seen active only from its session

- GIVEN a Claude installation with `ospec-workflow-mod@ospec-tools` 2.0.0
  beside `ospec-workflow`
- WHEN `ospec doctor` runs with `OSPEC_CLAUDE_MOD=2.0.0` in its environment
- THEN `claude/claude-mod` MUST be `ok` with `2.0.0` as its detail
- AND without the variable it MUST be `info` naming `OSPEC_CLAUDE_MOD` and
  `--safe-mode` in its cause, with `ospec doctor` in its action
- AND every other check, the summary and the exit code MUST be those of the
  same installation without the mod
- AND without the mod and without the variable no `claude-mod` check MUST be
  reported

### Requirement: Architecture Impact Declaration {#REQ-idd-020}

A change MUST declare the architecture it touches: `ospec signals --adr <id>`
names an ADR under `docs/architecture/decisions/` by its four-digit id, and
`--quality <id>` a quality scenario of `docs/architecture/knowledge-map.yaml`.
Either MUST activate `adr-or-quality-attribute` with a reason naming them and
record each reference in `impacts` without an impact; a reference that does
not exist on disk MUST be refused, and a new reference MUST reopen a satisfied
`adr-impact-declaration`. The components a change touches also activate the
signal (REQ-idd-021).

`ospec record impact --adr <id>|--quality <id> --impact <value> --reason <text>`
MUST declare the impact on one declared reference: `none`, `conforms`,
`amends`, `supersedes` or `contradicts`. An impact MUST be declared once;
afterwards it MAY only be raised, with its new reason: from `none` to
`conforms`, and from either to `amends`, `supersedes` or `contradicts`. The
impact it replaces MUST be kept, with its reason, in `previous`, and a
satisfied `adr-impact-declaration` MUST return to `pending`. A lower value, a
move among `amends`, `supersedes` and `contradicts`, or another reason for the
same value MUST be refused with `impact-conflict`. `amends`, `supersedes` and
`contradicts` MUST open `adr-amend-or-contradict`, or add their reason to it
while it is open; once the gate is resolved, a first declaration of one MUST
be refused, and an impact raised to one MUST open the gate again in a new
entry, since the user answered while it was declared lower. The declaration
and the fitness exemption of REQ-idd-022 hold only while every entry of the
gate is resolved. An ADR
amended or superseded MUST name, with `--record <path>`, the new ADR under
`docs/architecture/decisions/` that does it, in the same call or a later one;
an accepted ADR is never rewritten.

`ospec check` MUST satisfy `adr-impact-declaration` when every declared
reference has its impact, the user answered `adr-amend-or-contradict` for
every gated impact, and each new ADR exists, passes the decision-record lint
with its evidence resolved in the project, is not the ADR it changes and cites
that ADR's id. Otherwise the obligation MUST return to `pending` with the
reason. A development decision MUST stay in the change's living document and
MUST NOT become an ADR.

`ospec check` MUST ask for these declarations before it runs anything
(E1.113): for each reference its diff derives through the touched components
(REQ-idd-021), every reason above that no fitness check decides, that is a
reference without its impact, a gated impact the user has not answered, an
ADR amended or superseded without its new ADR, and a new ADR that does not
exist, fails the lint, is the ADR it changes or does not cite it. While one is
left, `check` MUST run nothing, no check, fitness check or counterproof, and
record no run, so the checks run once the declarations are complete. It MUST
record the signals, gates and references its diff derives, so `record impact`
takes them, and answer `missing` with exit 0: the reason of
`adr-impact-declaration` lists every such declaration, each with the command
that records it, a pending `checks-pass` says that no check ran, and a warning
says why. A reference only the plan declares MUST NOT stop it, so the first
check of a refactor runs before its first edit; the check settles it after
running, as before.

`next` MUST add the non-blocking suggestion `adr-promotion` while the change has
`public-contract`, `persistent-data` or `security-boundary` active and declares
no ADR or quality scenario. It MUST NOT open a gate, add an obligation or
write a file.

#### Scenario: An internal library change proposes no ADR

- GIVEN the `internal-feature` fixture, which touches no boundary and declares
  no ADR
- WHEN its signals are derived and `next` runs
- THEN `adr-or-quality-attribute` MUST NOT be active and `next` MUST carry no
  suggestion

#### Scenario: Asynchronous messaging between modules amends the integration ADR

- GIVEN a change that introduces asynchronous messaging between two modules
  and declares `--adr 0002`, the ADR that fixes their synchronous integration
- WHEN it records `--impact amends` with its reason
- THEN `adr-amend-or-contradict` MUST be open with a reason naming ADR 0002
- AND `adr-impact-declaration` MUST stay `pending` until the user answers and
  a new ADR citing 0002 passes the lint

#### Scenario: A reference the diff derives is declared before the checks run

- GIVEN a change whose diff touches a component that names ADR 0003, with no
  impact declared on it
- WHEN `ospec check` runs
- THEN it MUST run no check and record no run, answer `missing` with the
  `record impact` of ADR 0003 and warn that no check ran
- AND `impacts` MUST hold ADR 0003, and the next step MUST name that
  `record impact`
- AND once the impact is declared, one `ospec check` MUST run the checks and
  satisfy `checks-pass` and `adr-impact-declaration`

#### Scenario: A conforming change settles at check

- GIVEN a change that declares `--adr 0004` and records `--impact conforms`
- WHEN `ospec check` runs
- THEN `adr-impact-declaration` MUST be satisfied with no gate opened

#### Scenario: An impact declared too low is raised before close

- GIVEN a change that declared `conforms` on ADR 0002
- WHEN `ospec record impact --adr 0002 --impact amends --reason "<why>"` runs
- THEN the impact MUST be `amends` with the new reason, `previous` MUST hold
  `conforms` with its reason, and `adr-amend-or-contradict` MUST open
- AND declaring `conforms` again MUST be refused with `impact-conflict`
- AND had the user already answered the gate for another reference, the raise
  MUST open it again in a new entry

#### Scenario: A boundary without a declared ADR suggests one

- GIVEN a change whose planned paths touch a public contract and that declares
  no ADR
- WHEN `next` runs
- THEN it MUST carry the suggestion `adr-promotion` naming the contract
- AND the next step MUST be the same as without the suggestion

### Requirement: Knowledge By Reference {#REQ-idd-021}

A component of `ospec-component-map/v2` (REQ-component-map-004) MAY name the
paths it owns as globs and the ids of its knowledge: ADRs, quality scenarios,
glossary terms and knowledge-map slots as constraints. A change touches a
component when a path of its declared plan or of its diff matches one of the
component's globs. A change MUST receive only the references of the components
it touches, by id and never as document content, each with its components and
its currency:

| Kind | `current` | `stale` | `absent` |
| --- | --- | --- | --- |
| ADR | under `docs/architecture/decisions/` | `superseded`, or an `Evidence` reference that no longer resolves | no ADR with that id |
| Quality scenario | in the knowledge map | — | not in the knowledge map |
| Term | a heading or the first cell of a table row in `docs/product/glossary.md` | — | not there, or no glossary |
| Constraint | slot `confirmed` or `n/a` | slot `assumed` | slot `unknown`, `deferred` or missing |

`next` MUST resolve the references of an open change from disk each time it
runs, from its declared plan and its current diff, and return them as
`references` (`kind`, `id`, `status`, `components`, and `path` and `reason`
when known) with one entry in `warnings` for each stale or absent one. A diff
that cannot be read MUST narrow the paths to the plan with a warning.

`ospec signals` (from the plan) and `ospec check` (from the diff) MUST activate
`adr-or-quality-attribute` from the current ADRs and quality scenarios of the
touched components, with a reason naming the components, and record them in
`impacts` as declared references of REQ-idd-020. A stale or absent reference
MUST NOT activate the signal or enter `impacts`: it is a warning, never the
truth the change is held to.

A project without a component map, or with a v1 map, MUST get no references
and no warnings. A component map or knowledge map that does not parse or does
not validate MUST be a warning in `next`, `signals`, `check` and a
`record intent` that declares a plan (E1.91), and give no references; it MUST
NOT stop them.

#### Scenario: A change receives only the references of the component it touches

- GIVEN a v2 map whose `orders` component owns `src/orders/**` and names ADR
  0002, ADR 0004 (superseded), a quality scenario and a term with no glossary
- WHEN a change declares `src/orders/place.js` and `next` runs
- THEN `references` MUST list ADR 0002 and the scenario as `current`, ADR 0004
  as `stale` and the term as `absent`, all from `orders`
- AND `warnings` MUST name ADR 0004 and the term
- AND `impacts` MUST hold ADR 0002 and the scenario only

#### Scenario: The diff adds the references of another component

- GIVEN that change, with a new file under the `billing` component
- WHEN `ospec check` runs
- THEN `impacts` MUST add billing's current ADR
- AND an untouched component MUST give no reference

#### Scenario: A broken map warns without blocking

- GIVEN a component map that is not JSON text
- WHEN `signals`, `check`, `next` and a `record intent` with `--path` run
- THEN each MUST succeed with a warning naming the map and no references

### Requirement: Fitness Functions In Check {#REQ-idd-022}

The fitness function of an ADR or a quality scenario MAY declare executable
checks: each `` - Check: `<command>` `` line of an ADR's `Fitness function`
section (REQ-decision-records-008) and each entry of `fitness.checks` of a
quality scenario in `ospec-knowledge-map/v2` (REQ-knowledge-map-005). A
fitness function without one is a manual item: the ADR's `Fitness function`
prose or the scenario's `fitness.description`.

A change MUST hold only the fitness functions of the references in its
`impacts` (REQ-idd-020, REQ-idd-021), read from the change's base commit and
never from the working tree, so the change cannot weaken or remove the check
that guards it. A reference the base does not hold, a superseded ADR, a
scenario without `fitness`, and a reference the change `amends`, `supersedes`
or `contradicts` once the user resolved `adr-amend-or-contradict` MUST bring
none.

While `adr-impact-declaration` is active, `ospec check` MUST run every
executable check after the declared checks, in `impacts` order, through the
shell in the project root, and record each as a run with purpose `fitness` and
the `ref` it checks. `adr-impact-declaration` MUST then be satisfied only when,
besides REQ-idd-020, every fitness run on the current tree passed or reproduced
an existing ADR failure as defined below. Its evidence MUST name those runs
and the tree. Any other failure MUST
return it to `pending` with a reason that names the ADR or scenario, the
command and the exit code, so `ospec close` is refused with it. A base that
cannot be read MUST be a warning and run no fitness check.

For a failed ADR check, including impact `none`, `check` MUST compare the
same command on an isolated checkout of the change's base without the diff.
The fitness run keeps its actual result. Its `baseline` records the base
commit, reference, command, exit code and full output digest, or an error
explaining why comparison was impossible. Only identical nonzero exit codes
and output digests from completed runs qualify. In UTF-8 output, mask the
project root in each digest and keep the original diagnostic for display.
Impact evidence lists
passing run ids in `detail.fitness` and matching failures in
`detail.baseline_failures`, omitting empty lists. Both `check` and `close` MUST
warn with the ADR and command for each such failure in their current runs.
An inconclusive comparison MUST explain the cause and block closure.
Quality scenarios and project checks MUST still pass.

A manual item MUST NOT block the close (ADR-0005: only observed evidence
satisfies an obligation). `next` and `check` MUST list it in `fitness.manual`
with its reference, its text and its recorded evidence, if any, and list the
executable checks in `fitness.checks`. `ospec record fitness --change <id>
--adr <id>|--quality <id> --evidence <text>` MUST record the manual evidence
of a manual item of the change in `attestations`, once; a different evidence
for it, or a reference that is not a manual item of the change, MUST be
refused.

#### Scenario: A boundary violation declared in an ADR blocks the close

- GIVEN ADR 0006 whose `Fitness function` declares
  `` - Check: `node --test boundary.test.js` `` at the change's base
- AND a change that touches its component and records `--impact conforms`
- WHEN the change imports across that boundary and `ospec check` runs
- THEN the fitness run MUST fail and `adr-impact-declaration` MUST stay
  `pending` with a reason naming ADR 0006
- AND `ospec close` MUST be refused naming that obligation

#### Scenario: An existing violation survives an unrelated edit

- GIVEN a failing ADR check on the base and an impact of `none`
- WHEN the same failure persists with identical output
- THEN `check` and `close` MUST warn and permit closure with all other obligations settled
- BUT a passing base, a different failure or an unavailable comparison MUST block it

#### Scenario: The change cannot weaken its own check

- GIVEN that ADR at the base
- WHEN the change deletes the `Check:` line in its working tree
- THEN `ospec check` MUST still run the check of the base

#### Scenario: A prose fitness function is a checklist item

- GIVEN an ADR whose `Fitness function` has no `Check:` line
- WHEN `ospec check` runs
- THEN `fitness.manual` MUST list it and `adr-impact-declaration` MUST NOT wait
  for it
- AND `ospec record fitness` MUST keep its evidence in `attestations`

### Requirement: Team Profile Defaults {#REQ-idd-023}

A project MAY declare its team profile, which replaces the SDD scale preset
(`solo | team | enterprise`). Each mode keeps it in its own configuration
(ADR 0011): IDD in the `team` section of `idd/config.yaml`, SDD in the
top-level `team:` of `openspec/config.yaml`. The profile MUST hold `size`
(`solo`, `small` or `multi-team`) and MAY hold `experience` (`junior`,
`mixed` or `senior`); another key or value MUST be refused, with
`config-invalid` in `idd/config.yaml` and `team-invalid` in
`openspec/config.yaml`. The defaults MUST follow from the profile alone:

| `size` | Delivery strategy | Branching | Changelog | Release | Quality review (SDD 4R) | Traceability | Strict TDD | SDD `tdd_mode` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `solo` | `single-pr` | `serial` | `CHANGELOG.md` | `per-change` | off | `advisory` | `false` | `standard` |
| `small` | `ask-on-risk` | `parallel` | `CHANGELOG.md` | `batched` | on | `advisory` | `true` | `focused` |
| `multi-team` | `auto-chain` | `parallel` | `CHANGELOG.md` | `batched` | on | `required` | `true` | `strict` |

Every delivery strategy keeps the 400-line review budget. `experience`
decides mentorship (`junior` → `mentor`, `mixed` → `balanced`, `senior` →
`expert`; absent → `balanced`), and `junior` MUST turn Strict TDD on
(`tdd_mode: strict`) whatever the size. The IDD trust review MUST stay bound
to `security-boundary` (REQ-idd-016) for every profile. An explicit key MUST
win over the profile: `strict_tdd` in `idd/config.yaml`, and in SDD the blocks
`sdd-init` materialized and the user later edited. Without a profile every
default MUST stay as it was before this requirement.

The branching says how a change reaches the default branch: `serial` keeps one
pull request in flight, and `parallel` lets several branches integrate the
default branch before each merge. `delivery.branching` in `idd/config.yaml`
(`serial` or `parallel`; another key under `delivery` or another value MUST be
refused with `config-invalid`) MUST win over the profile, and without either
the branching MUST be `serial` with source `recommended`. SDD MUST NOT read
`delivery`.

A project that integrates apart from production MAY declare
`delivery.integration_branch` (for example `dev`), with either branching, and
`delivery.production_branch` (absent, production is the repository's default
branch, which the rules do not name). Each MUST be a branch name git accepts
(`git check-ref-format --branch`), checked without running git: not empty,
without spaces, control characters, `..`, `~`, `^`, `:`, `?`, `*`, `[`, `\`
or `@{`, not `@`, not starting with `-`, not ending with `.`, and with no
empty component, component starting with `.` or component ending with
`.lock`. An integration branch equal to the production branch, compared
exactly, a `production_branch` without `integration_branch` and `release:
per-change` with `integration_branch` MUST be refused with `config-invalid`.
With an integration branch, the branching rules MUST name it where they named
the default branch, the release MUST resolve to `batched` when
`delivery.release` is not declared, with source `recommended`, and `batched`
MUST propose the version when the integration branch is promoted to
production or a `release/x.y` is cut from it. The resolved delivery MUST then
add `integration`: its `value`, its `production` (null when not declared),
its `source` (`idd/config.yaml`), its `reasons` and its `how`: work branches
start from the integration branch and their pull requests target it; `ospec
close` runs on the work branch; the commit that opens a change so its phase
shows in progress goes to the integration branch; production receives merges
only from the integration branch or a `release/x.y`, each one a version with
its tag, without rewriting published history; a `release/x.y` is optional
pre-production that starts from the integration branch, takes only fixes,
may carry `x.y.z-rc.N` versions, merges into production with its tag and back
into the integration branch, and is then deleted; and the release commit
reaches the integration branch by merging production or the `release/x.y`
back. Without `delivery.integration_branch` nothing here applies, and `ospec
next`, `ospec close` and `ospec team` MUST return what they returned before. The resolved branching MUST carry its `source` (`idd/config.yaml`,
`team profile` or `recommended`), its `reasons` (why it fits, the source first)
and `how` (the rules the agent follows: none rewrites pushed history, and
every value deletes the branch after its merge). It MUST be guidance only: no
git or pull request state is read. The `changelog` and `release` of
REQ-idd-025 resolve the same way, with the same `source`, `reasons` and `how`:
`delivery.changelog` and `delivery.release` win over the profile, and without
either `CHANGELOG.md` and `per-change` are recommended. Only a declared value
makes `ospec close` act; the profile and the recommendation only advise.

`ospec team [--mode <idd|sdd>] [--json]` MUST be read-only and MUST return
the mode, the profile, its `source`, its `defaults`, the `branching`, the
`changelog`, the `release` and, when declared, the `integration` and the
`language` (REQ-idd-029). Without `--mode` the
mode is the active one: IDD when `idd/config.yaml` exists and its `mode` is
not `sdd`, else SDD; `--mode` reads that mode's declaration whatever mode is
active, and another value is a usage error. IDD MUST read only
`idd/config.yaml`. SDD MUST read only `openspec/config.yaml`: its `team:`
first, else a legacy `scale:` (`solo` → `solo`, `team` → `small`,
`enterprise` → `multi-team`, with no experience), else no profile. `ospec
next` MUST return `team` (the profile, its source, the delivery strategy,
except with `delivery.order` declared, and the mentorship) for an IDD change
when `idd/config.yaml` declares a profile,
and MUST NOT let an unreadable configuration change its next step. For an IDD
change whose next step is `declare-plan` or `close`, where the branching
decides something, `ospec next` MUST return `delivery` (the `branching`, its
`source`, `reasons` and `how`, plus the resolved `changelog` and `release`,
and the `integration`, the `language` and the `order` when declared),
and with source `recommended` also the suggestion `branching-undeclared`, which
is never a step: the agent proposes the value to the user and writes
`delivery.branching` only after approval. While `delivery.changelog` or
`delivery.release` is not declared, with a profile or without one, it MUST add
the suggestion `changelog-undeclared` or `release-undeclared` in the same way.

A project that wrote down how a change goes from its branch to the merge and
the release MAY name that file as `delivery.order` in `idd/config.yaml` (for
example `AGENTS.md`): one relative path with `/` separators and no empty, `.`
or `..` segment, to a regular file inside the project, a symbolic link
included only when it resolves inside it. Another value, a list, a missing
file, a directory or a link that leaves the project MUST be refused with
`config-invalid` by every command that reads the configuration with the
project, `ospec doctor` included; `ospec next` treats it as any unreadable
configuration. The CLI MUST NOT read the file's contents. A declared order
MUST resolve to `order`: its `value`, its `source` (`idd/config.yaml`), its
`reasons` and its `how`: read the file before the branch and again after
`ospec close` and follow its steps from the branch to the release without
asking what it already decides; ask the user only what it reserves to them,
and what it leaves unsaid as the other delivery rules say; the gates of a
change still stop for the user; and where it contradicts `idd/config.yaml`,
follow `idd/config.yaml` and tell the user about the contradiction. With
`per-change` or `batched`, the `how` of the release MUST then defer to the
file and keep its own rules for what the file leaves unsaid, and a `reason`
naming the file MUST close its `reasons`; `none` MUST stay as it is. `ospec
team` MUST return `order`, and `ospec next`, wherever it returns `delivery`,
MUST hold it in `delivery.order` and add none of the `*-undeclared`
suggestions, since the order replaces the questions they raise. Without
`delivery.order` nothing here applies.

#### Scenario: The branching is suggested, never imposed

- GIVEN an `idd/config.yaml` with checks and without `team` or `delivery`
- WHEN `ospec next` reaches `declare-plan` for a change
- THEN `delivery` MUST be `serial` with source `recommended`, its reasons and
  its rules
- AND the suggestion `branching-undeclared` MUST be present while the next
  step stays `declare-plan`
- AND while the change is built `ospec next` MUST NOT return `delivery`

#### Scenario: An explicit branching wins over the profile

- GIVEN `team: { size: solo }` and `delivery: { branching: parallel }`
- WHEN `ospec team` runs
- THEN the branching MUST be `parallel` with source `idd/config.yaml`
- AND `delivery: { branching: rebase }` MUST be refused with `config-invalid`

#### Scenario: An integration branch sits apart from production

- GIVEN `team: { size: solo }` and `delivery: { integration_branch: dev,
  production_branch: main, changelog: CHANGELOG.md }`
- WHEN `ospec team` and `ospec next` run, and a change closes
- THEN the branching rules MUST branch from the integration branch `dev`, the
  release MUST be `batched` with source `recommended`, proposed when `dev` is
  promoted to `main`, and `integration` MUST give its rules
- AND close MUST write the changelog entry, propose no release and return
  that `delivery`
- AND `integration_branch: main` with `production_branch: main`, an empty
  `integration_branch` and `release: per-change` with it MUST be refused with
  `config-invalid`

#### Scenario: A written delivery order replaces the strategy and the questions it settles

- GIVEN `team: { size: solo }`, `delivery: { changelog: CHANGELOG.md, release:
  per-change, order: AGENTS.md }` and an `AGENTS.md` at the project root
- WHEN `ospec next` reaches `declare-plan` and `close`, the change closes and
  `ospec team` runs
- THEN `delivery.order` MUST be `AGENTS.md` with its rules, `team` MUST hold
  no delivery strategy and no `*-undeclared` suggestion MUST be present
- AND close MUST return that `delivery`, and the release rules MUST cut the
  version as `AGENTS.md` says, asking the user only what it reserves to them
- AND once `AGENTS.md` is removed, replaced by a directory or by a link to a
  file outside the project, `ospec team`, `ospec check` and `ospec doctor`
  MUST report `config-invalid`, and `order: ../AGENTS.md` MUST be refused
  likewise

#### Scenario: Two teams get different defaults without a question

- GIVEN one project whose `idd/config.yaml` declares `team: { size: solo,
  experience: senior }` and another with `team: { size: multi-team,
  experience: junior }`
- WHEN `ospec team` and `ospec next` run in each
- THEN the first MUST get `single-pr`, no Strict TDD and `expert`, and the
  second `auto-chain`, `tdd-red-green` for a feature and `mentor`
- AND neither MUST open a gate or ask for the scale

#### Scenario: Each mode reads only its own profile

- GIVEN `openspec/config.yaml` with `team: { size: small }` and an
  `idd/config.yaml` without `team` and without `mode: sdd`
- WHEN `ospec team` runs
- THEN the profile MUST be absent and the defaults MUST be unchanged

#### Scenario: A legacy scale still decides the SDD defaults

- GIVEN `mode: sdd` and `openspec/config.yaml` with `scale: enterprise`
- WHEN `ospec team` runs
- THEN the profile MUST be `size: multi-team` with source
  `openspec/config.yaml scale`

### Requirement: Declared Project Language {#REQ-idd-029}

A project MAY declare the language it is written in as `delivery.language` in
`idd/config.yaml`: a language tag made of a language of two or three letters,
an optional script of four letters and an optional region of two letters or
three digits, joined by hyphens (`es`, `en`, `fr`, `pt-BR`, `zh-Hant-TW`). The
tag MUST be read in any case and kept in its canonical one (language in lower
case, script capitalized, region in upper case). Any other value, a language
name such as `Spanish` included, MUST be refused with `config-invalid`. No
profile and no default decides a language, and SDD MUST NOT read it.

A declared language MUST resolve to `language`: its `value`, its `source`
(`idd/config.yaml`), its `reasons` and its `how`, the rules the agent
follows:

- commit messages, pull request titles and bodies, changelog entries,
  documentation and code comments are written in that language;
- a reply in a thread uses the language of the thread, and text added to a
  file or a documentation tree already written in another language keeps that
  one;
- documentation and code comments are concise and functional: they say what a
  reader needs to use or change the code, and never name the tooling that
  wrote them or the reasons given in the session.

It MUST be guidance only: no text is read or checked. `ospec team` MUST return
`language` when it is declared and, as text, MUST say that it is not declared
in an IDD project that lacks it. `ospec next` MUST return the tag as
`language` on every step of a change that is neither closed nor abandoned, and
the step a writing command prints MUST carry it, because documentation and
comments are written before the delivery steps; where it returns `delivery`
(REQ-idd-023), `delivery.language` MUST hold the resolved language with its
rules. While `delivery.language` is not declared, `ospec next` MUST add the
suggestion `language-undeclared` wherever it returns `delivery`, which is
never a step: the agent proposes the language of the recent commit subjects,
or the user's when the project has no history, writes it only after approval,
and until then writes in that language. A configuration that does not parse
MUST leave both out and MUST NOT change the next step.

#### Scenario: The declared language reaches every step

- GIVEN `delivery: { language: PT-br }` and an open change
- WHEN `ospec team` and `ospec next` run, at `declare-plan`, while the change
  is built and at `close`
- THEN `ospec team` MUST return `pt-BR` with source `idd/config.yaml` and its
  rules
- AND every `ospec next` MUST return `language: pt-BR`, with the rules in
  `delivery.language` at `declare-plan` and `close` only
- AND no `language-undeclared` suggestion MUST be present

#### Scenario: An undeclared language is suggested, never guessed

- GIVEN an `idd/config.yaml` without `delivery.language`
- WHEN `ospec next` reaches `declare-plan` or `close`
- THEN it MUST return no `language` and the suggestion `language-undeclared`,
  which tells the agent to propose the language of the commit history, or the
  user's, as a tag
- AND while the change is built it MUST return neither

#### Scenario: A language name is not a tag

- GIVEN `delivery: { language: Spanish }`, `es_ES` or an empty value
- WHEN any command reads the configuration
- THEN it MUST be refused with `config-invalid`, naming `delivery.language`

### Requirement: Knowledge Records At Close {#REQ-idd-024}

`ospec close` MUST return `records`: the knowledge of the closed change that
an agent MAY keep in a cross-session memory, derived from the archive alone.
There MUST be one record per top-level bullet of the `Decisions` section of
`change.md` (`kind: dc`, topic `knowledge/dc/<change>/<n>` numbered from 1),
one per declared impact that departs from its reference, `amends`,
`supersedes` or `contradicts` (`kind: impact`, topic
`knowledge/impact/<change>/<kind>-<id>`) and one per new ADR an impact attaches
with `--record` (`kind: adr`, topic `knowledge/adr/<NNNN>`). A bullet MUST
end where Markdown ends a list item: its indented lines and the non-blank
lines right below it go on with it, while a heading, a thematic break or a
code fence end it, and so does a line without indentation after a blank line.
The lines of a fenced code block MUST NOT be a record nor part of one, and the
bullets under a subheading of `Decisions` MUST count as its own. An impact
`none` or `conforms` MUST NOT be a record: the archived `state.yaml` keeps it.
Each record MUST
carry its `title` (the bold label of the bullet, else its first sentence, at
most 80 characters), its `summary`, its provenance (`source`, the repository
path it comes from, `change` and the close `date`) and its stable `topic`, so
saving it again updates the same memory entry. Closing an archived change
again MUST return the same records. The text output of `close` MUST list each
record as `- <topic> | <title>` under a line that gives their number and the
literal `ospec close --change <id> --json` that returns their summary and
provenance.

Recording a resolved intent, including a repeated one, a raised kind and the
resolution of `ambiguous-intent`, MUST also return `memory_query`, a hint for
the agent's memory recall that MUST NOT be stored and MUST NOT block anything:
the ids of the ADRs (`ADR-<NNNN>`) and components that the paths the change
already names touch (its plan, its diff and the path cites of a feature), then
the distinct words of `--request`, or of `--summary` without one, lower-cased,
of four or more characters and without English or Spanish function words, at
most 12 terms. The text output MUST show it as `memory query: <terms>`. An
ambiguous intent, and a query without terms, MUST NOT return it. The CLI MUST
NOT read, write or require a memory, and a change MUST close the same whether
or not an agent keeps its records (ADR 0006).

#### Scenario: A decision of the change becomes a record

- GIVEN a change whose `change.md` decides `- **Hourly rotation:** tokens
  rotate every hour.`
- WHEN `ospec close --json` archives it
- THEN `records` MUST hold one `dc` record with the topic
  `knowledge/dc/<change>/1`, the title `Hourly rotation` and the source
  `idd/archive/<YYYY-MM-DD>-<change>/change.md`
- AND `ospec close` without `--json` MUST print
  `- knowledge/dc/<change>/1 | Hourly rotation` and
  `ospec close --change <change> --json`

#### Scenario: A decision ends where its list item ends

- GIVEN a `Decisions` section whose bullet `- Pages round up.` is followed by
  `### Follow-ups`, the line `Measure the last page.` and the bullet
  `- Empty lists have zero pages.`
- WHEN the change closes
- THEN `records` MUST hold two `dc` records whose summaries are
  `Pages round up.` and `Empty lists have zero pages.`
- AND a paragraph without indentation after a blank line, a thematic break or
  a code fence MUST NOT join the bullet above it, and a bullet inside a code
  fence MUST NOT be a record

#### Scenario: Only impacts that say something are records

- GIVEN a change that declares `none` on one ADR, `conforms` on a quality
  scenario and `amends` on another ADR with a new ADR attached
- WHEN it closes
- THEN `records` MUST hold the `amends` impact and the new ADR, and nothing
  for the `none` or `conforms` impacts

#### Scenario: Recording an intent returns the memory query

- GIVEN a component map that gives the component `orders` the paths
  `src/orders/**` and the ADR `0002`, and a feature whose cite names
  `src/orders/place.js:1`
- WHEN `record intent` opens it with the request `The request fixes every
  behavior.`
- THEN `memory_query` MUST be `ADR-0002 orders request fixes behavior`, the
  text output MUST print it as `memory query: ADR-0002 orders request fixes
  behavior`, and `state.yaml` MUST NOT hold it
- AND an ambiguous intent MUST NOT return it

### Requirement: Changelog Entry And Release At Close {#REQ-idd-025}

`delivery.changelog` in `idd/config.yaml` MUST be `none` or a relative path
with `/` separators and no empty, `.` or `..` segment, and `delivery.release`
MUST be `per-change`, `batched` or `none`; another value MUST be refused with
`config-invalid`. When `delivery.changelog` declares a path, `ospec close`
MUST, after every refusal of REQ-idd-017 and once it has recorded
`status: closed`, add the change's entry to that file in the Keep a Changelog
format, so a closed state that fails to be written leaves the file as it was
and the change's evidence fresh; a close that resumes a change recorded
closed without its entry MUST add it before archiving:
under `## [Unreleased]`, in the section its kind gives (`feature` → `Added`,
`bug` → `Fixed`, `refactor` and `docs` → `Changed`), as the line `- <summary>
(<change-id>)` with the summary on one line, or with the line the change
declared in its place. That text MUST be folded to one line: outside a code
span every run of whitespace becomes one space, and inside one only a line
break becomes a space, so its spaces and tabs stay as written (#577). As in
CommonMark, a run of backticks opens a code span that the next run of the same
length closes, and a run without one is text. The id MUST NOT be added when
the folded line already ends with ` (<change-id>)`, the suffix that finds the
entry under `## [Unreleased]`. A missing section MUST be added
in the order `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`,
`Security`; a missing `## [Unreleased]` MUST go before the latest version, and
a missing file MUST be created with the Keep a Changelog header. The file's
line endings MUST be kept, and a line the file already holds MUST NOT be added
again. An unreadable `idd/config.yaml` MUST refuse that close before anything
is written. The result MUST return `changelog`: its `path`, `section`,
`entry` and whether this close `written` it; closing an archived change again
MUST return it with `written: false` and write nothing.

`ospec record changelog --change <id> --line <text>` MUST record in
`changelog_line` the line an open change publishes in place of the summary of
its intent, folded to one line as the entry is, so a change whose
scope grew says so in the changelog (#512). The intent, its acceptance and the
section its kind gives MUST stay as recorded, and the command opens no gate:
it changes the text the change publishes, never what is checked. The last line
MUST replace the one before, the same line MUST change nothing, and `--clear`
MUST remove it, so the entry is the summary again. Text that is empty or only
spaces MUST be refused with `changelog-line-required`, an ambiguous intent
with `ambiguous-intent-open` and a closed change as every `record` refuses it;
`--line` together with `--clear`, or neither, is a usage error. A project
without `delivery.changelog` MUST keep the line all the same, since close
writes no entry there. `record intent` with another summary MUST still be
refused with `intent-conflict`, and its remedy MUST name this command.

`ospec record commit-message --change <id> --subject <text> [--body <text>]`
MUST record in `commit_message` the message the change is committed with
(E1.140): `ospec auto` commits the closed change with it (REQ-idd-031), and
`ospec close` MUST return it as `commit_message` and print its subject in a
`commit:` line. The subject, trimmed, MUST be one line of the form
`<type>(<scope>)!: <summary>`, whose type is one of `build`, `chore`, `ci`,
`docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` or `test` and need
not match the kind of the change, whose scope, without spaces, and `!` are
optional, and whose summary follows one space; it has no length limit. The
body is optional: its line breaks MUST become LF and its blank lines at either
end MUST be dropped, and a body of spaces only counts as none. A subject
that is empty or only spaces MUST be refused with `commit-subject-required`,
one that breaks this form with `commit-subject-invalid`, and a message whose
subject or body credits an AI model or tool, by the `findAttribution` of the
commit-msg hook (rules/no-model-attribution.instructions.md), with
`commit-message-attribution` and the line it found; a refusal writes nothing.
As with `record changelog`, the command opens no gate, the last message MUST
replace the one before, the same one MUST change nothing, `--clear` MUST
remove it, an ambiguous intent MUST be refused with `ambiguous-intent-open`
and a closed change as every `record` refuses it; `--subject` together with
`--clear`, or neither, or `--body` with `--clear` is a usage error.

`ospec record completes --change <id> --of <closed change>` MUST record in
`completes` the closed change an open one follows up, so an adjustment asked
after a close and before its release adds no entry of its own (#513). The
follow-up MUST pass its whole ceremony as any change, and the command opens no
gate. `<closed change>` MUST name a change archived under `idd/archive/` whose
entry, the line that ends with ` (<its id>)`, is still under `## [Unreleased]`
of the declared changelog: a change that is not archived MUST be refused with
`completes-unknown`, one whose entry a version holds or that has none with
`completes-released`, one that is itself a follow-up with
`completes-follow-up` and a message that names the change it completes, a
project without `delivery.changelog` with `completes-without-changelog`, and
empty text with `completes-required`. A follow-up completes one change: the
last declaration MUST replace the one before, `--clear` MUST remove it, and
`--of` together with `--clear`, or neither, is a usage error. `ospec close`
MUST check the declaration again before it records anything and refuse with
`completes-released`, with the `--clear` that makes the change write its own
entry as remedy, when the entry was published in between. Closing a follow-up
MUST NOT add an entry: the one of the change it completes stands, and when
the follow-up declared a `changelog_line` close MUST replace the text of that
entry with it, keeping the id of the completed change, which MUST NOT be
added again when the line already ends with it. The result MUST return
`changelog` with `completes`, the `section` and `entry` that stand and whether
this close `written` them, and the text output MUST say that the changelog
gets no entry and which change the follow-up completes.

When `delivery.release` declares `per-change`, the result MUST also return
`release`, the proposal the changelog gives: `version`, the latest version
under `## [Unreleased]` raised by a minor when `[Unreleased]` holds an `Added`
section and by a patch otherwise; `bump`; `tag` (`v<version>`); and `notes`,
the contents of `[Unreleased]`. A major MUST never be proposed, and without a
plain `MAJOR.MINOR.PATCH` previous version, `version` and `tag` MUST be null.
Without a declared changelog every field MUST be null, and with an empty
`[Unreleased]` there is no `release`. With `batched` or `none`, close MUST NOT
propose one. With `delivery.integration_branch` declared (REQ-idd-023), close
MUST NOT read git either: its result MUST add `delivery`, the block `ospec
next` returns with its `integration`, so the agent knows that the merge goes
to the integration branch and that the version is proposed on the promotion
to production. With `delivery.order` declared (REQ-idd-023), close MUST add
the same `delivery`, with its `order`, and the text output MUST say that the
release is cut as that file says, asking the user only what it reserves to
them and otherwise for the OK. The CLI MUST NOT change versions, tags or
releases: the agent proposes the release to the user and cuts it only with
an explicit OK, or as the written order decides. Without
`delivery.changelog` or `delivery.release` declared, close MUST behave as
before this requirement. SDD MUST NOT read them (ADR 0011).

#### Scenario: A declared line replaces the summary in the entry

- GIVEN `delivery: { changelog: CHANGELOG.md }` and an open `docs` change
  `fix-readme` with the summary `Fix a typo.`
- WHEN `ospec record changelog --change fix-readme --line "Fix two typos."`
  runs and the change closes
- THEN the entry MUST be `- Fix two typos. (fix-readme)` under `### Changed`,
  and `intent.summary` MUST still be `Fix a typo.`
- AND `record intent` with the summary `Fix two typos.` MUST be refused with
  `intent-conflict`, whose remedy names `ospec record changelog`

#### Scenario: A code span keeps its spaces and the id is not repeated

- GIVEN `delivery: { changelog: CHANGELOG.md }` and an open `docs` change
  `fix-readme`
- WHEN ``ospec record changelog --change fix-readme --line "Report the reason
  `exit 1:  (none)` as it came. (fix-readme)"`` runs and the change closes
- THEN the entry MUST be ``- Report the reason `exit 1:  (none)` as it came.
  (fix-readme)``, with both spaces inside the code span and the id once
- AND a line ending with `(fix-readme).` or `.(fix-readme)` MUST still get
  ` (fix-readme)` added

#### Scenario: A follow-up adds no entry and may rewrite the one it completes

- GIVEN `delivery: { changelog: CHANGELOG.md }`, a closed change `fix-readme`
  whose entry `- Fix a typo. (fix-readme)` is under `## [Unreleased]`, and an
  open change `fix-dates`
- WHEN `ospec record completes --change fix-dates --of fix-readme` runs and
  `fix-dates` closes
- THEN `CHANGELOG.md` MUST stay as it was, the archived state of `fix-dates`
  MUST hold `completes: fix-readme`, and close MUST print that the changelog
  gets no entry
- AND had `fix-dates` declared the line `Fix a typo and the dates.`, the entry
  MUST read `- Fix a typo and the dates. (fix-readme)`
- AND with that entry under `## [1.4.3]` instead, close MUST be refused with
  `completes-released`, and a follow-up of `fix-dates` with
  `completes-follow-up`

#### Scenario: A closed change leaves its entry and proposes the release

- GIVEN `delivery: { changelog: CHANGELOG.md, release: per-change }` and a
  `CHANGELOG.md` whose latest version is `1.4.2` under an empty
  `## [Unreleased]`
- WHEN a `docs` change with the summary `Fix a typo.` closes
- THEN `CHANGELOG.md` MUST hold `- Fix a typo. (<change-id>)` under
  `## [Unreleased]` and `### Changed`
- AND `release` MUST propose `1.4.3`, the tag `v1.4.3` and that section as
  notes
- AND closing again MUST NOT add the line twice

#### Scenario: The entry follows the closed state

- GIVEN a ready change with a declared changelog
- WHEN its close fails to write `state.yaml`
- THEN the change MUST stay open and the changelog as it was, and the next
  close MUST close it and add the entry
- AND when a close records `status: closed` but fails to write the entry, the
  close that resumes it MUST add the entry before archiving

#### Scenario: Nothing is written until the changelog is declared

- GIVEN an `idd/config.yaml` with a team profile and no `delivery.changelog`
- WHEN a change closes
- THEN no changelog MUST be written and the result MUST hold neither
  `changelog` nor `release`
- AND `ospec next` MUST have suggested `changelog-undeclared` at
  `declare-plan` and at `close`

### Requirement: On-Demand Progress Snapshot {#REQ-idd-026}

`ospec snapshot` MUST export the progress of the project as a progress
snapshot v1, `{ "schemaVersion": 1, "phases": [...] }`, each phase holding
only `id`, `title` and `status` (`pending`, `in-progress` or `done`), with
`schemas/progress-snapshot/v1.schema.json` as its schema, unless
`--schema-version 2`, `3` or `4` asks for the v2, the v3 or the v4 below;
`--schema-version` takes `1`, the default, `2`, `3` or `4`. It MUST run only
when invoked: no IDD or SDD step, hook, check, gate or doctor check runs it,
and it writes nothing but the snapshot. It needs no git work tree. `ospec
next` and `ospec close` read the same roadmap with the same rules for the
queue of REQ-idd-032, and emit no snapshot.

The phases MUST come from the roadmap, `docs/roadmap.md` unless
`--roadmap <path>` names another, in the order the file lists them. Each body
row of a Markdown table outside code fences whose first cell, once clean,
reads `<ID>. <title>` is a phase: its id is `<ID>` in lower case and its title
the rest of the cell. A clean cell loses its inline Markdown (emphasis,
strikethrough and code spans keep their content, links and images their text,
backslash escapes their character), collapses its whitespace, is trimmed and
is NFC. A table without such a row is not a phase table. A phase table row
that does not read so, a phase id over 64 characters, a title over 200
characters or with a control character, and two phases with the same link
key MUST be refused with `roadmap-invalid`, naming the file and the line. A
roadmap without phases MUST be refused with `roadmap-unrecognized`, and a
missing one with `roadmap-missing`. A title is never cut.

A phase's link key is its id without dots. A change belongs to the phase
whose link key equals the change id or prefixes it followed by `-`; when
several do, the longest key wins. Changes MUST be read by directory name
only, never by their state: active ones under `idd/` and `openspec/changes/`,
archived ones named `<YYYY-MM-DD>-<id>` under `idd/archive/` and
`openspec/changes/archive/`. A phase with an active change is `in-progress`,
else one with an archived change is `done`, else it is `pending`.

The snapshot MUST meet its schema and the rules the schema does not express:
phase ids are unique, and titles are trimmed, NFC and free of control
characters (`snapshot-invalid`); it holds at most 100 phases and 64 KiB of
UTF-8 (`snapshot-limit`). Without `--out`, stdout MUST hold the snapshot
alone, with `--json` too. With `--out <file>` the snapshot MUST be written
whole to that file, and stdout reports the roadmap, the phases and the bytes
written, as JSON with `--json`. A refusal MUST exit 1 and write nothing;
`--json` only changes how it is reported. A change that a valid snapshot of
today would not meet is a new `schemaVersion`. The snapshot declares only its
version: its format is closed and its name is the `$id` of its schema
(ADR 0009). Publishing it is up to the project.

The progress snapshot v2 (E5.11), with
`schemas/progress-snapshot/v2.schema.json` as its schema, MUST hold every
phase of the v1, with the same `id`, `status` and order, plus the groups of
the roadmap and the client texts of a progress file. A group is a `##`
heading of the roadmap with a phase table below it, before the next `#` or
`##` heading, in reading order, and each of its phases names it in `group`. A
group heading that reads `<ID>. <title>` once clean gives the id `<ID>` in
lower case and that title; any other gives its clean text as the title and
an id derived from it: in lower case, without diacritics, each run of
characters outside `a-z` and `0-9` replaced by `-`, and without a leading or
trailing `-`. A roadmap without groups gives a v2 without `groups`. Phases
both inside and outside groups, a derived id that is empty or over 64
characters, a group title over 200 characters or with a control character,
and two groups with the same id MUST be refused with `roadmap-invalid`,
naming the file and the line. The v1 ignores the headings.

The progress file is `docs/progress.md` unless `--progress <path>` names
another, and `--progress` without `--schema-version 2`, `3` or `4` is a usage
error.
Without the file the v2 holds only groups and phases; a `--progress` path
that does not exist MUST be refused with `progress-missing`. The file is
Markdown written for the client in the language of the project, with fixed
English keywords. What comes before its first `##` or `###` heading is free
and ignored. After it:

- `## <ID>. <title>` names a group of the roadmap: its title, when given,
  replaces the roadmap's, and its paragraph is the group's `summary`.
- `### <ID>. <title>`, under the `##` of its group or, in a roadmap without
  groups, under none, names a phase of the roadmap. Its title, when given,
  replaces the roadmap's; the items `- short: <text>`, `- start: <date>`,
  `- end: <date>` and `- preview: <url>` give its `shortTitle`, `start`, `end`
  and `previewUrl`; its paragraph is its `summary`; `#### Tasks` holds its
  `tasks`, one `- [ ] <id>: <title>` or `- [x] <id>: <title>` item each; and
  `#### Outcomes` holds its `outcomes`, one `- <text>` item each.
- `## Requests` holds the `requests`, one `### <id>. <title>` each, with the
  items `- phase: <phase id>` and `- due: <date>` and a paragraph for its
  `body`.

Ids name the roadmap's exactly and compare in lower case; a task or request
id is written by hand and taken in lower case. A text is cleaned as a phase
title is, and the lines of a paragraph join into one. A date is `YYYY-MM-DD`
and exists in the calendar, and `start` is not after `end`. A preview is a
bare `https://` URL with a host and no user or password, without whitespace
or control characters, at most 2048 characters, emitted as written. A group
or phase the roadmap lacks, a phase under the heading of another group, a
request whose phase the roadmap lacks, a done phase with a task left
unchecked, an id, text, list, date or URL out of its format, an unknown or
repeated key, section or id, a second paragraph and any other line out of
this syntax MUST be refused with `progress-invalid`, naming the file and the
line of the first one. Nothing is ever cut.

The v2 MUST meet its schema and the rules the schema does not express: ids
are unique among the groups, the phases, the requests and the tasks of a
phase; every phase names a group when there are groups, the phases of a
group are consecutive and no group is empty; the phase of a request exists;
a done phase has every task done; dates exist and `start` is not after
`end`; texts are trimmed, NFC and free of control characters; and
`previewUrl` holds no user or password (`snapshot-invalid`). It holds at most
20 groups, 100 phases and 64 KiB of UTF-8 (`snapshot-limit`). Output,
`--out` and refusals work as for the v1; the `--out` report of a v2 also
names its schema version and the progress file it read, if any.

The progress snapshot v3 (E5.12), with
`schemas/progress-snapshot/v3.schema.json` as its schema, MUST hold the v2 of
the same project, with the same groups, phases, texts and requests, plus the
delivery stage of each `done` phase that has one, `release`:
`{ "stage": "testing" }`, or
`{ "stage": "production", "version": "<x.y.z>", "date": "<YYYY-MM-DD>" }`. A
phase that is not `done` never holds it. The stage comes from the changelog
that `delivery.changelog` declares in `idd/config.yaml` (REQ-idd-023): without
that declaration, with `none` or without the file, no phase holds a
`release` and nothing is refused. A configuration that does not parse MUST be
refused with `config-invalid`. The v1 and the v2 read neither file.

An entry of the changelog is a `-`, `*` or `+` list item at the first column,
outside code fences, with the indented lines that follow it joined, whose
text ends in `(<change-id>)` followed only by spaces, as `ospec close` writes
it (REQ-idd-025). Only the entries of the archived changes of `done` phases
count, each under the `##` heading above it. `## [Unreleased]`, in any case,
and a version with a pre-release suffix give `testing`; a version `x.y.z`
gives `production` with that version and the date of its heading. A version
heading reads as the release proposal of `ospec close` reads it, with the
brackets and a leading `v` optional, followed by nothing or by
` - YYYY-MM-DD`. The same entry repeated under one heading counts once. A
change without an entry does not count, and a `done` phase whose changes have
none holds no `release`. With several, the least advanced decides: one in
`testing` gives `testing`; else the phase is in `production` with the highest
version, by Semantic Versioning precedence, and its date.

Only what decides a stage is checked, so the rest of the changelog may
follow any format. An entry that counts under two headings, before the first
`##` heading or after a `#` one, or under a `##` heading that is neither
`[Unreleased]` nor a version, and a heading holding one whose version has a
leading zero, build metadata, more than 64 characters or the version of
another such heading, whose plain version has no date, whose date does not
exist in the calendar or that holds anything after its date, MUST be refused
with `changelog-invalid`, naming the file and the line of the first one.

The v3 MUST meet its schema and the rules of the v2, plus a `release` only
in a `done` phase, `testing` alone or `production` with a version `x.y.z`
without leading zeros, pre-release or build, of at most 64 characters, and a
date that exists (`snapshot-invalid`). Output, `--out` and refusals work as
for the v2; the `--out` report of a v3 also names the changelog it read, or
null. The snapshot sees a version only once its heading is in the files it
reads: the commit that moves the entries under the version must reach the
branch the snapshot is exported from.

The progress snapshot v4 (E5.13), with
`schemas/progress-snapshot/v4.schema.json` as its schema, MUST hold the v3 of
the same project, with the same groups, phases, texts, requests and
releases, plus the documentation of the project written for the client, each
field only when it has content: `problem`, `objectives` (`title` and
`measure`), `includes`, `excludes` (`title` and `reason`), `deliverables`
(`title` and `phase`, with an optional `summary` and `url`) and `decisions`.
No document is published as it is: every client text comes from the progress
file. The v1, the v2 and the v3 read neither the ADRs nor the `ADRs` column
of the roadmap, and they refuse the new sections of the progress file as
before.

The progress file of the v4 adds these sections, each at most once and in
any order:

- `## Problem` holds one paragraph, the `problem`.
- `## Objectives` and `## Excludes` hold one `### <title>` per objective or
  exclusion, with one paragraph: its `measure` or its `reason`.
- `## Includes` holds one `- <text>` item per include.
- `## Deliverables` holds one `### <title>` per deliverable, with the item
  `- phase: <phase id>`, an optional item `- url: <url>` and an optional
  paragraph, its `summary`.
- `## Decisions` holds one `### NNNN. <title>` or `### NNNN` per ADR, by the
  four digits of its number, with a paragraph, its `reason` for the client,
  or the item `- internal`, which keeps the ADR out of the snapshot.

Texts are cleaned as in the v2, a `url` follows the rules of a preview, and
the lists keep the order of the file. An empty section, a second paragraph,
an element without its measure, reason or phase, a deliverable whose phase
the roadmap lacks, more than 10 objectives, 30 includes, 30 exclusions or 50
deliverables, a text out of its limit, a repeated section, key or decision,
an internal decision with a title or a reason, a decision that names no ADR
or an ADR that is not published, a decision with neither a reason nor
`- internal`, and any other line out of this syntax MUST be refused with
`progress-invalid`, naming the file and the line of the first one.

The decisions come from `docs/architecture/decisions/`. Each
`NNNN-<title>.md` file there is an ADR, whose heading `# NNNN. <title>`
carries the number of its file name, and whose header, before the next
heading, holds `- Status:` and `- Date:`. The status, in any case, is
`inferred`, `proposed`, `accepted`, `superseded by NNNN`, `rejected` or
`deprecated`. Other files are not read, other header lines such as
`- Amends:` change nothing, and without the directory there are no decisions
and nothing is refused. Every `accepted` or `superseded by` ADR that the
progress file does not mark internal is published, in number order, with its
`number`, the client `title` of the progress file or else its own clean
title, its `date`, its `status` (`accepted`, or `superseded`), `supersededBy`
when its substitute is published, its `reason`, and its `phases`: those whose
`ADRs` column names it, in roadmap order and without repeats. The `ADRs`
column is the one of a phase table whose header, once clean, reads `ADRs` in
any case; its cell holds `—`, `-` or nothing, or ADR numbers separated by
commas.

An ADR without its heading, whose heading number differs from its file name
or repeats another's, without a status or with another one, with a repeated
`Status` or `Date`, or whose `superseded by` names no ADR or one whose number
is not greater, and a published ADR without a date, with a date that does
not exist, numbered `0000`, without a decision in the progress file, or
whose own title, without a client title, is out of the limit of a title MUST
be refused with `decisions-invalid`, naming the ADR and the line. An `ADRs`
cell out of its format or naming an ADR that does not exist MUST be refused
with `roadmap-invalid`, naming the line of its row.

The v4 MUST meet its schema and the rules of the v3, plus: the phase of a
deliverable and the phases of a decision exist, the phases of a decision do
not repeat, decision numbers go from 1 to 9999 without repeats, and
`supersededBy` goes only in a superseded decision and names a decision of the
snapshot with a greater number (`snapshot-invalid`). It holds at most 100
decisions (`snapshot-limit`). Output, `--out` and refusals work as for the
v3; the `--out` report of a v4 also names the ADR directory it read, or null.

#### Scenario: Phases take their status from the changes on disk

- GIVEN a `docs/roadmap.md` table whose rows read `P1a. Platform`,
  `P1b. Operator` and `P1b.1. Access revocation`, and another table whose
  row reads `M1. Docs`
- AND the archived changes `idd/archive/2026-01-02-p1a-platform/` and
  `idd/archive/2026-01-03-p1b-operator/`, and the active change
  `idd/p1b1-revocation/`
- WHEN `ospec snapshot` runs
- THEN stdout MUST hold only the snapshot, with `p1a` and `p1b` `done`,
  `p1b.1` `in-progress` and `m1` `pending`, in that order

#### Scenario: An unusable roadmap writes nothing

- GIVEN a roadmap whose phase table repeats the id `A1`
- WHEN `ospec snapshot --out snapshot.json` runs
- THEN it MUST exit 1 with `roadmap-invalid` naming the line of the repeated
  row
- AND `snapshot.json` MUST NOT exist

#### Scenario: The v2 adds groups and client texts

- GIVEN a `docs/roadmap.md` whose `## S1. Base` heading holds a table with
  the rows `S1a. Platform` and `S1b. Access`, and whose `## Milestones`
  heading holds a table with the row `M1. Docs`
- AND the archived change `idd/archive/2026-01-02-s1a-platform/`
- AND a `docs/progress.md` whose `## S1. The base` holds a paragraph, and
  whose `### S1a. The platform` below it holds `- short: Platform` and a
  `#### Tasks` with `- [x] domain: Own domain`
- WHEN `ospec snapshot --schema-version 2` runs
- THEN stdout MUST hold only a v2 whose groups are `s1`, titled `The base`
  with that paragraph as its summary, and `milestones`, titled `Milestones`
- AND whose phases are `s1a` `done` in `s1`, titled `The platform`, with its
  short title and its done task, `s1b` `pending` in `s1` and `m1` `pending`
  in `milestones`, in that order

#### Scenario: A done phase with an unchecked task writes nothing

- GIVEN the roadmap and the archived change of the scenario above
- AND a `docs/progress.md` whose `### S1a. The platform` lists
  `- [ ] domain: Own domain` under `#### Tasks`
- WHEN `ospec snapshot --schema-version 2 --out snapshot.json` runs
- THEN it MUST exit 1 with `progress-invalid` naming the line of that task
- AND `snapshot.json` MUST NOT exist

#### Scenario: The v3 adds the delivery stage of each done phase

- GIVEN the roadmap of the v2 scenario above, with the archived changes
  `idd/archive/2026-01-02-s1a-platform/` and `idd/archive/2026-01-09-s1b-access/`
- AND an `idd/config.yaml` that declares `delivery.changelog: CHANGELOG.md`
- AND a `CHANGELOG.md` whose `## [1.0.0] - 2026-01-05` holds
  `- The platform (s1a-platform)` and whose `## [Unreleased]` holds
  `- Sign-in (s1b-access)`
- WHEN `ospec snapshot --schema-version 3` runs
- THEN stdout MUST hold only a v3 in which `s1a` holds the release
  `{ "stage": "production", "version": "1.0.0", "date": "2026-01-05" }`,
  `s1b` holds `{ "stage": "testing" }` and `m1` holds none

#### Scenario: A version heading without its date writes nothing

- GIVEN the project of the scenario above, with `## [1.0.0]` as the heading
  of the entry of `s1a-platform`
- WHEN `ospec snapshot --schema-version 3 --out snapshot.json` runs
- THEN it MUST exit 1 with `changelog-invalid` naming the line of that
  heading
- AND `snapshot.json` MUST NOT exist

#### Scenario: Without a changelog no phase holds a stage

- GIVEN the project of the first v3 scenario without `CHANGELOG.md`
- WHEN `ospec snapshot --schema-version 3` runs
- THEN it MUST exit 0 with a v3 in which no phase holds a `release`

#### Scenario: The v4 adds the documentation and the decisions

- GIVEN the roadmap of the v2 scenario above, whose `## S1. Base` table has
  an `ADRs` column holding `0001` in the row of `S1a. Platform`
- AND a `docs/architecture/decisions/0001-web-app.md` with
  `# 0001. Web application`, `- Status: accepted` and `- Date: 2026-01-02`,
  and a `0002-native-app.md` with `- Status: rejected`
- AND a `docs/progress.md` whose `## Problem` holds a paragraph and whose
  `## Decisions` holds `### 0001. A web app` with the paragraph
  `Nothing to install.`
- WHEN `ospec snapshot --schema-version 4` runs
- THEN stdout MUST hold only a v4 with that paragraph as its `problem` and
  one decision, `{ "number": 1, "title": "A web app", "date": "2026-01-02",
  "status": "accepted", "reason": "Nothing to install.", "phases": ["s1a"] }`

#### Scenario: A published ADR without a reason writes nothing

- GIVEN the project of the scenario above without its `## Decisions` section
- WHEN `ospec snapshot --schema-version 4 --out snapshot.json` runs
- THEN it MUST exit 1 with `decisions-invalid` naming the `Status` line of
  `0001-web-app.md`
- AND `snapshot.json` MUST NOT exist

#### Scenario: Without the option the v1 is unchanged

- GIVEN a roadmap with groups and a `docs/progress.md`
- WHEN `ospec snapshot` runs
- THEN stdout MUST hold the same v1 as without either of them

#### Scenario: Nothing else runs it

- GIVEN a project with IDD or SDD changes
- WHEN a change is opened, checked or closed
- THEN no snapshot MUST be built or written

### Requirement: Durable State On Disk {#REQ-idd-027}

A change's state MUST survive a power cut and two processes writing it at
once (E1.46, ADR 0002). Every atomic write, in the CLI and the hooks, Node
(`writeFileAtomic`, `scripts/lib/atomic-write.js`) and the native binary
(`store.WriteFileAtomic`) alike, MUST write the whole content to a temporary
file of its own, `<target>.<writer>.tmp`, sync it to disk, rename it over the
target and then sync the directory. A failed sync of the file MUST fail the
write and leave the target as it was. When Windows refuses the rename for a
moment because another process is replacing the target or holds it open
(`EPERM` or `EEXIST`; `os.ErrPermission` or `os.ErrExist` in Go), the writer
MUST retry the same rename, up to 8 attempts with a wait that starts at 10 ms
and doubles, and MUST NOT move the target aside, so the target is never absent
(E1.55). When the attempts run out, the write MUST fail, remove its temporary
file and leave the target as it was. The directory sync MUST be skipped on
Windows, which cannot open a directory, and where the filesystem does not
support it. Before writing, a writer MUST remove the temporary files of its
target, `<target>.<writer>.tmp` and the `<target>.tmp` of earlier versions,
that are older than 5 s, the lock's stale window; a younger one belongs to a
live writer and stays. Removing them is best effort and never fails the write.

The lock is the file `<target>.lock`, created exclusively. Its owner MUST write
its token, its pid and a random nonce, into it, MUST refresh its mtime every
second while it holds it (`LOCK_HEARTBEAT_MS` and `lockHeartbeat`, equal in
both runtimes), and MUST remove it only while it still holds its token. A
waiter MAY reclaim a lock older than 5 s, which only a dead or stalled owner
leaves. A writer that does work between taking the lock and writing (the IDD
and SDD state, the phase costs) MUST check its token right before the write
and, when another process holds the lock, write nothing and fail with
`lock-lost` (`ErrLockLost` in Go).

#### Scenario: Two processes lose no write

- GIVEN two processes that each record 15 assumptions on one change at once
- WHEN both finish
- THEN the state MUST hold all 30

#### Scenario: A former owner leaves the new owner's lock

- GIVEN a writer whose lock another process took over while it ran
- WHEN it is about to write and when it finishes
- THEN it MUST fail with `lock-lost` without writing
- AND the new owner's lock MUST stay

#### Scenario: A live owner's lock never goes stale

- GIVEN an owner that holds the lock longer than the stale window
- WHEN another writer waits for it
- THEN the waiter MUST run only after the owner finishes

#### Scenario: A dead writer's temporary file goes away

- GIVEN `state.yaml.tmp` and `state.yaml.999-dead.tmp` older than 5 s, a
  younger `state.yaml.1000-live.tmp` and another file's old temporary file
- WHEN `state.yaml` is written
- THEN the two old temporary files of `state.yaml` MUST be gone and the other
  two MUST stay

#### Scenario: Two writers refused while the other replaces the target

- GIVEN two writers of `state.yaml` without a lock, whose first rename the OS
  refuses while the other replaces the target
- WHEN both retry
- THEN both writes MUST finish, `state.yaml` MUST hold one of them whole and no
  temporary file or `.bak` MUST be left
- AND `state.yaml` MUST never be moved aside

#### Scenario: A rename refused every time keeps the target

- GIVEN a rename of the temporary file over `state.yaml` that the OS refuses on
  every attempt
- WHEN the 8 attempts run out
- THEN the write MUST fail with the refusal, `state.yaml` MUST keep its content
  and the temporary file MUST be gone

### Requirement: Abandon A Change {#REQ-idd-028}

A change that was replaced by another, discarded or opened by mistake MUST end
through `ospec abandon`, never by moving or deleting anything under `idd/` by
hand, and only with the user's answer.
`ospec abandon --change <id> --reason <text> [--superseded-by <id>]` MUST NOT
archive anything: it MUST open the `abandon` gate with the reason and, when
given, the change that replaces this one, for any open change, also one with
an ambiguous intent, with other gates open or without a base. `--superseded-by`
MUST name one kebab-case id (`superseded-by-invalid`) of another change
(`superseded-by-self`) that is open or archived (`superseded-by-unknown`).
Another `ospec abandon` while the gate is open MUST replace the question, which
is then asked again from that turn, the same one MUST change nothing, and
`ospec abandon --cancel` MUST withdraw it (`gate-not-open` without one).
`abandon` is the first gate in the order of REQ-idd-011, so `next` asks it
before any other.

Resolving `abandon` with `record gate`, as any gate (REQ-idd-008), MUST record
`status: abandoned` and `abandoned`, holding `at` (the time of the answer),
`reason` and, when one was named, `superseded_by`, and MUST then move
`idd/<change-id>/` to `idd/archive/<YYYY-MM-DD>-<change-id>/`, dated by
`abandoned.at`, with the transaction of REQ-idd-017. The answer and its source
stay in the resolved gate; an answer kept `user-unverified` MUST archive the
change all the same and be warned about. Abandoning MUST NOT run a check, a
review or any command of the project, MUST NOT require or record evidence, and
MUST leave the obligations, the other gates, `change.md`, the changelog and the
working tree as they are; it MUST remove the outputs kept for the change under
`.ospec/runs/` (REQ-idd-014) and MUST NOT return knowledge records
(REQ-idd-024). The result MUST name the destination, the reason, the answer
with its source and the obligations left pending.

An abandoned change is neither open nor closed: `status` and `next` MUST NOT
list an archived one, every command that writes a change and `ospec close`
MUST refuse it with `change-abandoned`, `ospec abandon` with `--reason` or
`--cancel` MUST refuse an abandoned change with `change-abandoned` and a
closed one with `change-closed`, and `record completes` MUST NOT take it as
the change a follow-up completes (REQ-idd-025). Its id MAY be opened again
with `record intent`, as the id of a closed change. An abandoned change still
under `idd/` is one whose move was interrupted: `next` MUST name
`ospec abandon --change <id>` as its step, `ospec doctor` MUST warn about it,
and `ospec abandon --change <id>` without `--reason` or `--cancel` MUST finish
the move, reporting `already_complete` once it is archived. `ospec close` MUST
keep requiring every obligation of a change that is delivered (REQ-idd-009).

#### Scenario: The user's answer abandons a change with pending obligations

- GIVEN an open change with active signals, `repro-test` pending and a diff
  in the working tree
- WHEN `ospec abandon --change <id> --reason <text>` runs
- THEN the change MUST stay open in `idd/<id>/` with the `abandon` gate open
- AND WHEN the gate is resolved with the user's answer
- THEN `idd/archive/<date>-<id>/state.yaml` MUST hold `status: abandoned`,
  `abandoned` with the reason and the obligations as they were
- AND no command of the project MUST have run, the changelog and the working
  tree MUST be unchanged and the result MUST hold no knowledge record

#### Scenario: Nothing is archived without the answer

- GIVEN an open change
- WHEN `ospec abandon --change <id>` runs without `--reason` or `--cancel`
- THEN it MUST be a usage error
- AND `record gate --gate abandon --open` MUST be refused with
  `gate-managed-by-abandon`
- AND `record gate --gate abandon --resolve` without an answer MUST be refused
  with `gate-answer-required`
- AND `ospec abandon --cancel` on the open gate MUST leave the change open
  without it

#### Scenario: Abandon is asked before any other gate

- GIVEN a change with an ambiguous intent, or with `irreversible-operation`
  open
- WHEN `ospec abandon --change <id> --reason <text>` runs
- THEN the next step MUST be `resolve-gate` for `abandon`
- AND resolving it MUST archive the change with its other gate still open

#### Scenario: The change that replaces it must exist

- GIVEN an open change, another open change and an archived one
- WHEN `--superseded-by` names an unknown id, the change itself or a text that
  is no id
- THEN it MUST be refused with `superseded-by-unknown`, `superseded-by-self`
  or `superseded-by-invalid`
- AND naming the open or the archived change MUST be accepted and kept in
  `abandoned.superseded_by`

#### Scenario: An abandoned change is neither open nor closed

- GIVEN an archived abandoned change
- WHEN `ospec close`, `ospec abandon --reason` or `record completes --of` name
  it
- THEN they MUST be refused with `change-abandoned`, `change-abandoned` and
  `completes-unknown`
- AND `record intent` with its id MUST open a new change

#### Scenario: Abandon finishes an interrupted move

- GIVEN a change with `status: abandoned` still under `idd/<id>/`
- WHEN `ospec next --change <id>` runs
- THEN its step MUST be `abandon` with `ospec abandon --change <id>`
- AND that command MUST move it to the archive, and `ospec close` and
  `ospec check` MUST be refused with `change-abandoned`

### Requirement: Delegated Answers In An Automatic Run {#REQ-idd-030}

The answer the model recommends for each question of `open-facts` is the
first of the options it gave the question when it asked it (REQ-idd-018,
E1.158), with its why. Since E1.158 the CLI has no `record recommendation`:
the options come with the question, so the chat, the dialog of
`ospec-workflow-mod` and an automatic run read the same ones.

The source `delegated` is the answer of an automatic run the user authorized.
`record gate --resolve --source delegated` MUST take no `--answer` and MUST
read the run from the environment variable `OSPEC_AUTO_RUN`, a kebab-case id of
at most 64 characters. The conductor of the run MUST set it only in the
environment of its own `ospec` call that records the answer, never in that of
the host session where the model works, so the model never holds it. It MUST resolve the gate only when the gate is
`open-facts`, the run is registered as running with a live conductor
(REQ-idd-031), every question of the gate has its options, and a turn
ended since the gate opened: the count of REQ-idd-008 at the answer exists and
differs from `opened_turn`. Then the gate MUST hold `source` `delegated`, the
`run`, as `answer` one line per question, `<question> → <label>: <why>` of its
recommended option, written by the CLI, and as `recommendations` the
`{question, answer}` of each line, which the CLI of an earlier version reads
too. Otherwise it MUST be
refused with `delegation-refused`, whose message names the cause: an
`--answer`, a gate that takes only the user's answer, `OSPEC_AUTO_RUN` unset or
not an id, a run not registered as running, the questions without options, or no turn count or no turn
end since the gate opened. `record intent` resolving `ambiguous-intent` and
`record retract` with the user's answer (REQ-idd-006) MUST refuse `delegated`
with `delegation-refused` too. Resolving again from the same run MUST change
nothing; any other answer to a resolved gate MUST be refused with
`gate-conflict`. `validateState` MUST refuse `recommendations` that name a
question twice or hold anything but a question with an answer or `none: true`,
a `run` outside a `delegated` answer, and a `delegated` answer on another gate,
without its `run`, without its recommendations or with a `none` among them, or
without both turns and a turn end between them; a retraction MUST NOT hold
`delegated`. `status` (REQ-idd-011) and `close` (REQ-idd-017) MUST return each
gate a delegated answer resolved in `delegated_answers`, with its `gate`, `run`,
`at` and `answer`, which is no warning, and the log of `change.md` (REQ-idd-004)
MUST name its source `delegated, run <run>`. The CLI cannot verify who sets
`OSPEC_AUTO_RUN`, as it cannot verify a `user` answer.

#### Scenario: An automatic run answers open facts after the turn ends

- GIVEN `.ospec/turns` holds 3 when a change opens with two open facts, each
  with its options, and the run `run-1` is registered as running
- WHEN `record gate --gate open-facts --resolve --source delegated` runs with
  `OSPEC_AUTO_RUN=run-1` while the count is still 3
- THEN it MUST be refused with `delegation-refused`, naming that no turn ended
- AND once the count is 4 the same command MUST resolve the gate with `source`
  `delegated`, `run` `run-1`, `resolved_turn` 4 and one line per question,
  `<question> → <label>: <why>` of its first option
- AND `status` and `close` MUST list it in `delegated_answers`, and `close`
  MUST NOT warn about it

#### Scenario: A delegated answer outside its limits is refused with its cause

- GIVEN an open `open-facts` whose second question has no options
- WHEN it is resolved with `--source delegated` after a turn end
- THEN it MUST be refused with `delegation-refused`, naming question 2
- AND without `OSPEC_AUTO_RUN`, with a run that is not registered as running,
  with `--answer`, on any other gate, on
  `ambiguous-intent` through `record intent` or on a retraction, it MUST be
  refused with `delegation-refused` and its cause

#### Scenario: Options given later open the gate again for the turn fence

- GIVEN an `open-facts` gate opened at turn 3 without options
- WHEN the same intent gives each question its options at turn 6
- THEN the gate MUST hold `opened_turn` 6, so a delegated answer waits for a
  turn end after the options
- AND `next` MUST show them in `pending_decision.options`

#### Scenario: A bare yes answers no question with options

- GIVEN an open `user-decision` whose question has the options `Sí, solo el
  repositorio` and `No`
- WHEN it is resolved with the answer `sí`, `Yes.`, `Sí, claro.`, `De
  acuerdo` or `<question> → vale`
- THEN it MUST be refused with `bare-yes-no`, writing nothing, and the
  refusal of `<question> → vale` MUST name that question
- AND the answer `no`, the label of an option, or `<question> → No: <why>`
  MUST resolve it

### Requirement: Automatic Run Conductor {#REQ-idd-031}

`ospec auto start --item <request>...` MUST work each request, from 1 to 20 in
the given order, as one IDD change in a new headless session of the host.

For Codex the installed conductor MUST probe Git write access before
starting or resuming work and again before closing. A Codex item marked
by `OSPEC_AUTO_SESSION` MUST refuse both `close` and `check --close`
before mutation even when it cannot see the conductor PID. It MUST record
the commit message and end its turn when ready. Only after a successful
turn without a stop, permission block or alert, when `next` reports
`close` (including the close command for `living-doc`), the conductor MUST
run the normal CLI close, observe the archive
and apply the existing verified tree and hook checks. An alert grants
no authority. Other hosts retain session closure.

When a conversation drives the run, it SHOULD offer one scoped provider
question before the first delivery, including expected workers, independent
trust reviews and correction validation. Only the original conversation
MAY reuse the user's explicit answer within the same items, roles, data and
provider. The mode, a flag or relayed text MUST NOT grant permission.

With `auto start --driver-review`, the run MUST save `driver_review: true`
without a consent record. Its item session MUST yield before starting or
dispatching an independent review. The CLI MUST refuse review commands
from the marked child. When the observed next step is to satisfy
`trust-review`, the conductor MUST block at `driver-review` and direct
the original conversation to check the scope, permissions and current
request. Gates, permission blocks, alerts and pauses retain precedence.
The driver MUST respect host denials, reconcile existing requests and
preserve the independent review and correction budgets. At this handoff
neither `--answer` nor `--allow` is valid. Plain resume MUST refuse pending
review and validation without spending a turn, then continue after IDD
satisfaction or follow the verified archive path for a closed item.
The switch is start-only. Runs without it keep their previous behavior.

`--host` MUST take `claude`, the default, `cursor`, `opencode`, `codex`,
`github-copilot` or `antigravity`, the hosts on which a run closed a change live; `vscode`, which has no headless mode, and any other
host MUST be refused with `host-unavailable` and the reason. The session MUST
run with the user's own configuration and ospec install, in the host's mode
that reviews each action where it has one (`--permission-mode auto` in Claude
Code, `--auto-review` in Cursor, `--approve-for-me` in Codex, `--mode auto` in
Antigravity where its account has it) or else approving whatever its configuration
does not deny (`--auto` in OpenCode, `--allow-all-tools` in GitHub Copilot, whose
assisted-approval judge denies every edit headless, with `--add-dir` on
Copilot's own home, where its ospec install lives; Antigravity's default mode
where its account lacks `--mode auto`), which the run's first line MUST say.
`--effort <level>` MUST be a level its host lists, compared as given, and
every turn of the run, after `resume` too, MUST carry it as the host takes it:
`low`, `medium`, `high`, `xhigh` or `max` as `--effort` in Claude Code;
`minimal`, `low`, `medium`, `high`, `xhigh`, `max` or `ultra` as
`-c model_reasoning_effort=<level>`, before `resume`, in Codex; `none`,
`minimal`, `low`, `medium`, `high`, `xhigh` or `max` as `--reasoning-effort`
in GitHub Copilot; and `none`, `low`, `medium`, `high`, `xhigh` or `max` as
`--effort` in Antigravity. Cursor and OpenCode, whose model names carry the
effort, take none. Each host's levels are data in its entry of
`scripts/lib/model-vocabulary.js` (E1.156). Without `--effort` no turn MUST carry one, and an empty
`--effort` MUST be a usage error. `--turn-idle-minutes <n>` and
`--turn-max-minutes <n>` MUST replace the idle and the hard time limit of every
turn of the run, after `resume` too, which does not take them; each MUST be a
whole number of minutes from 1, and the idle one less than the hard one when
both are given, or a usage error; a run without them MUST take its host's. Its environment MUST NOT hold `OSPEC_AUTO_RUN` nor the markers
of a Claude Code session that launched the conductor; each turn's MUST hold
`OSPEC_AUTO_SESSION` with the absolute path of the run's directory, for ospec's
guard (REQ-hooks-035), and `OSPEC_AUTO_ALLOW` only in the turn after an
approval. Each item MUST start with its request followed by a brief that asks
for one IDD change until `ospec close`, the options of each question it asks
when it asks it, the recommended one first (REQ-idd-030), and no commit, push, pull
request or release, that names `ospec auto alert` for a problem of the task or
the environment the session cannot solve, and that ends with the turns left to
the item, that turn included, and, when the run has a spending cap, what is
left of it in dollars, tokens or AI credits. Every later message the conductor
writes itself (to continue, after a delegated answer, after a host error, with
approved or declined calls) MUST end with the same line, computed when it is
sent, so a `resume` that raises a cap shows it; the text of `--answer` MUST
reach the session as it is. An item whose session has no id yet, as one the
run stopped before its first turn, MUST start from the brief when the run
resumes. Before the first item `start` MUST be refused with its
code and how to get past it: `invalid-items`, `invalid-limit`,
`invalid-effort` for a level the host does not list or a host that takes no
effort, `run-active`
while another run is running with a live conductor, blocked or paused,
`open-change`, `detached-head`, `default-branch` on the branch of
`origin/HEAD` or, without it, on `init.defaultBranch`, `main` or `master`,
`dirty-tree`, `host-not-found`, `host-guard` when ospec's guard in the host
may not stop a critical call for the user, and `checks-failing` when a check of
`idd/config.yaml` fails on `HEAD`. A local start check MUST also fail if IDD reads zero
tests from its full output, including a suite with only skipped tests.
A successful command without a count MAY pass. Start checks MUST NOT
replace the checks for closing a change. On Claude Code, `host-guard` MUST refuse `start` and `resume`
unless user or project `settings.json` or project `settings.local.json` enables
`ospec-workflow@ospec-tools`. Any unreadable `settings*.json`, explicit plugin disablement,
`disableAllHooks: true` or `env.DISABLE_AGENT_SHIELD=true` in the user configuration directory
or project `.claude` MUST block the run and trigger a warning when SessionStart runs.
An inherited `DISABLE_AGENT_SHIELD=true` MUST also block the run. The user's
`plugins/installed_plugins.json` MUST list at least one applicable installation.
Each user or matching project or local copy MUST have a manifest and an unconditional
all-tool PreToolUse launcher that, run directly with Node, denies a synthetic critical
Bash call and records it in a temporary marked session (REQ-hooks-035).
On Cursor, `host-guard` MUST refuse `start`
and `resume` when no hook file of the user (`~/.cursor/hooks.json`) or of the
repository (`.cursor/hooks.json`), read only as a regular file, runs ospec's
`preToolUse` hook, or when none of those hooks, run as Cursor runs a hook with
a critical command of a marked turn in a temporary directory, denies it and
leaves its request (REQ-hooks-035), as one older than the permission policy
does. On Windows, OpenCode MUST resolve from absolute PATH entries outside
the project, checking both lexical and real paths. For npm's `opencode.cmd`
it MUST launch `@opencode/cli/bin/opencode.exe` directly under the prefix's
`node_modules` or the parent of `node_modules/.bin`. It MUST NOT read or
execute the shim or use a shell. A missing, redirected or non-native target
MUST fail with `host-not-found` and instructions to reinstall the CLI.
The installed executable may be a copy or a hard link to its matching
Windows platform binary in the same npm installation.
On OpenCode, `host-guard` MUST refuse `start` and `resume` when no
directory OpenCode loads plugins from (the user's `opencode` directory under
`$XDG_CONFIG_HOME` if absolute or `~/.config` otherwise, additionally
`OPENCODE_CONFIG_DIR` when set, resolved from the repository root, and the
repository's `.opencode`) holds ospec's plugin, `ospec.js` in `plugin/` or
`plugins/` read only as a regular file, when one of those copies is not the
plugin ospec generates for OpenCode 2.x (its `setup` entry point and its
`execute.before` hook and local resolver), when a copy lacks its own guard
(binary or local Node script) from its path or its real path, or
when one of those guards, run as the plugin runs it with a critical command
of a marked turn in a temporary directory, does not deny it and leave its
request: OpenCode 2.0.32 applies a single copy, the user's when there is one,
so every copy must stop it. On Antigravity, `host-guard` MUST refuse `start`
and `resume` when no enabled ospec `PreToolUse` hook is discovered across the
user's global configuration (`~/.gemini/config`, both its native plugins under
`plugins/` and loose `hooks.json`) and the repository's customization roots
(`.agents`, `.agent`, `_agents`, `_agent`, both `plugins/` and loose
`hooks.json`), read only as regular JSON files up to 1 MiB, when
`~/.gemini/config/config.json` is unreadable or disables an ospec plugin, when
an ospec plugin lacks a manifest (`plugin.json`, `.antigravity-plugin/plugin.json`
or `.gemini-plugin/plugin.json`) or declares `disabled: true` without being
enabled in `config.json`, when an ospec `PreToolUse` hook group is disabled,
does not match all tools (`*` or `""`) or does not run an existing
`ospec-antigravity-hook.js` with `node <script> pre-tool-use` (parsed without
a shell and rejecting shell metacharacters), or when any discovered copy, run
directly with Node from its `hooks.json` directory on a critical `run_command`
of a marked turn in a temporary directory, does not emit `decision: "deny"` and
leave its request: a workspace `ospec-workflow` plugin overrides the global one
and `agy --print` without `--mode auto` runs `ask` and `force_ask` without
prompting, so every discovered copy must stop it. Before each later item the tree MUST be
clean and no change open, or the run MUST fail on that item.

On a host whose end-of-turn hook does not run headless (Cursor), runs there
only once the user approved it (Codex) or counted no turn end before this
version (GitHub Copilot), the conductor MUST add each turn end to the count of REQ-idd-008 once the session's process
ends, unless the turn was stopped. After each turn the conductor MUST read the
disk, not the session's words:
the item's change is the only change its session opened, and a session that
opened two MUST fail the run with `several-changes`. A change archived by
`ospec close` MUST be committed by the conductor on the current branch with
the `commit_message` its session recorded (REQ-idd-025), its subject and its
body as separate paragraphs, or without one with the subject
`<type>: <summary>`, from the kind (`fix`, `feat`, `refactor`, `docs`) and the
summary of its intent, through the user's git hooks; the brief of each item
MUST ask the session to record that message before `ospec close`; a
refused commit MUST fail the run with `commit-failed`, and nothing MUST be
pushed. An open `open-facts` whose every question has its options MUST be
answered with the source `delegated` and the run's id in the environment of
the conductor's own `ospec` call, and the session resumed. An `open-facts`
with a question without options, such as one v2.214.0 opened, MUST first give
the session one turn, with the `how` of `next`, to give them, and be answered
so once they all have them (E1.159). Any other gate, an `open-facts` still
with a question without options after that turn, or one whose delegated
answer is refused, MUST stop the run as `blocked` with the gate, its
questions, the options of those that have them (E1.158), the cause and the
session. A call ospec's guard stopped for the
user in the turn (`permission-requests.jsonl`), unless that turn closed the
change, MUST stop the run as `blocked` at `permission`, once, with each call
by its tool, its commands and every other value its key binds, those of each
entry of `commands` and an empty object or list included, or else each value
of its input, its reason and
its key (REQ-hooks-035), without repeats, and the session; the guard's file
MUST then be cleared. Since the session can write that file too, a line MUST
count only when ospec's guard still answers its call with a critical ask, and
with the guard's own reason; control and bidirectional characters of a call or
reason MUST be shown as visible escapes, and the block MUST name
`permission-block.json` in the run's directory, which holds each call in full
and is replaced, never written through a link.
The request file, or a file a request names, that is not a regular file MUST
NOT be read.
`ospec auto alert --reason <problem>` MUST record the session's reason in
`alert.json` of the run's directory that `OSPEC_AUTO_SESSION` names, written
atomically, each alert replacing the one before, before or after the session
opened its change; without that variable, or when it names no run that is
running with a live conductor, it MUST be refused with `not-in-run`, and
without a reason or with an empty one as a usage error, writing nothing. After
each turn the conductor MUST read that file, only when it is a regular file,
and clear it. In the turn that closes the change the alert MUST be dropped;
with a call ospec's guard stopped, the `permission` block MUST carry the
alert's reason as its cause; otherwise the alert MUST stop the run as
`blocked` on its item, with the reason `alert` and a block at the gate `alert`
whose only question is the reason, and the session, ahead of an open gate, a
host error, a spent quota or a turn the host's cost cap ended, and the block
MUST name `resume --answer` and
`resume` once the problem is solved. A spent usage quota MUST stop it as
`paused`, also when the host reports it only as a failed process (Cursor exits
1 with it on stderr and no event); two host errors in a row, `--max-turns` turns of the item (default
30) and two turns in a row that change neither the change's state nor the
tree MUST stop it as `failed` on the item, with no later item started. The
host adapter MUST cut a turn, marked `timed_out`, once its transcript has not
grown for the idle limit or past the hard limit, and the turn's error MUST name
which (`no output for <n> minutes`, `past the turn's limit of <n> minutes`). By
default the idle limit MUST be 15 minutes on Claude Code, whose stream-json
shows the work of a running agent or command as it goes, and none on the other
hosts, where nothing shows that work reaching the transcript; the hard limit
MUST be 240 minutes on every host. A process cut at a limit, or stopped, that
has not closed 5 seconds after SIGTERM MUST get SIGKILL, and one that has not
closed 2 seconds after that, as when a descendant keeps its output open, MUST
end its turn without waiting any longer, its output released, as `timed_out`
or stopped as it was.
A cut turn counts as a host error, unless the item has a session
and the change's state or the tree differs from before the turn: then it MUST
count as a turn without error, which resets the host errors and the turns
without progress in a row, and the run MUST print a line saying it is not
counted as a host error. A `git status` or `git diff HEAD` of the tree that
fails or overflows, before or after the turn, MUST show no progress, so the cut
counts as a host error; the stop for no progress MUST still compare what git
read. After a host error or a cut the session MUST be told
whether its turn was cut at the time limit or ended with an error of the host,
without the error's text, that what it was doing may be half done, and to run
`ospec next --change <id>`, or `ospec next` with no change open, before it goes
on.
The stop for no progress MUST keep the model's last reply of the turn, when
there is one, as `reply` of the run, which `resume` drops, and print it as
`last reply:` in the stop and in `status`. The reason of an alert and that
reply MUST be shown on one line, their spaces collapsed and their control and
bidirectional characters as visible escapes: the reason's first 300
characters, and the reply's last 300. A
spending cap MUST NOT have a default: only when given, `--max-cost-usd` of the
run on a host that reports its cost (Claude Code, OpenCode), from the cost
each session reports so far and never the sum of its turns, and `--max-tokens` of the run on
one that reports none (Cursor, Codex, Antigravity), from the tokens of each turn or of the session
so far, and `--max-ai-credits` of the run on GitHub Copilot, from the AI credits
each session reports so far, MUST stop it the same way, as `max-cost`,
`max-tokens` or `max-credits`; each cap on another kind of host MUST be refused
with `invalid-limit`, and the run's
first line MUST name its cap or say it has none. In Claude Code each turn MUST
carry `--max-budget-usd` with what is left of the cost cap, which Claude Code
counts per invocation, and a turn it ends (`error_max_budget_usd`) MUST stop
the run as `max-cost`. In GitHub Copilot each turn MUST carry `--max-ai-credits`
with what is left of the credit cap, rounded down, while at least 30 credits,
the least Copilot takes, are left. The run is `done` when every item is closed.

The run MUST be recorded in `.ospec/auto/<run>/run.json`, written atomically
after every step, with its id `auto-<YYYYMMDD>-<HHMMSS>` in UTC, schema
`ospec-auto-run/v1`, host, model, effort, the time limits of a turn `start` was
given (`turn_idle_minutes`, `turn_max_minutes`, each a whole number of minutes
from 1), branch, limits, what it counts as spent (`spend`:
`cost`, or `tokens` on a host without cost), status (`running`, `blocked`,
`paused`, `stopped`, `failed` or `done`), reason, the last reply of a stop for
no progress, conductor pid, current item
and, per item, its request, status (`pending`, `running` or `closed`), change,
session, turns, cost, tokens on a host without cost, delegated answers and
commit; each turn's transcript
MUST sit beside it. A record that cannot be read MUST be refused with
`run-invalid` and left untouched. `ospec auto status [--run <id>]` MUST report
the latest run, or the one named, read-only, with the questions of a block
and, under each, the options it was asked with, the recommended one first, so
the user knows what to name in `resume --answer` (E1.158).

For newly admitted runs, status MUST report milliseconds in text and JSON
(`run.timings`). `initial_check_ms` measures the initial check or evidence
lookup, `turns_ms` sums reported host turn durations across items and
`wait_ms` sums time blocked or paused, including the current wait at read
time. Only a successful resume or stop settles the open wait, once. Missing
or invalid durations MUST make the affected total unknown (`null` in JSON).
These values MUST NOT affect controls or evidence. Older runs without
timings MUST remain readable and resumable without inferred durations.

`ospec auto stop` MUST make a
running conductor stop its turn in progress within a second, the turn ending
when its process closes or at the latest after both graces of a cut (7
seconds), and stop the run as `stopped`, and MUST stop at once a run that is blocked, paused or whose
conductor is gone; any other run MUST be refused with `run-not-active`.
`ospec auto resume [--run <id>] [--allow] [--answer <text>]` MUST continue a run that is
not `done` and not running with a live conductor, in the item's session: with
`--answer`, the text MUST reach the session as the user's reply; without it, a
blocked run whose gate is still open MUST be refused with `still-blocked`. At
a `permission` block, `--allow` MUST approve exactly the calls it lists, for
the next turn alone, through the key of each in `OSPEC_AUTO_ALLOW`, and tell
the session to run them again as written and that no gate is answered, adding
the text of `--answer` when given; `--answer` without `--allow` MUST tell the
session the calls were not approved, with the text; without either, the run
MUST continue as settled in the session. The block and status MUST also
show plain `ospec auto resume` when explaining how to proceed once all calls
are unnecessary and any alert is resolved. This path MUST check for a closed
item before sending a turn. If a turn is needed, it MUST receive no approval
and an instruction against retrying the calls, without quoting the calls
or alert. `--allow` anywhere else MUST be
refused with `invalid-allow`.
`--max-turns`, `--max-cost-usd` and `--max-tokens` on `resume` MUST raise the
run's limits.
`start` and `resume` MUST print one line per step, unless `--json`, and MUST
exit 0 only when the run is `done`.

#### Scenario: Admission checks still cover the starting tree

- GIVEN a clean branch with no open change or active run
- WHEN `start` checks the configured commands before creating the run
- THEN the CLI MUST run them locally by default. Only an explicit development
  launcher MAY supply verified, recent success for all configured checks on
  this exact commit and tree. Missing or uncertain proof MUST fall back to
  local checks. This proof MUST NOT satisfy a change obligation.
- AND the repository launcher MUST require the latest official `main` push
  for HEAD. If its `reuse` job passed and the matrix and coverage were skipped,
  the launcher MUST independently verify the unique merged PR and its original
  run. Both runs MUST be successful first attempts created within the last
  24 hours. All eight shards and coverage MUST have passed on the push or on
  one verified PR merge with the same tree and ordered parents, the same tree
  as the PR head and unchanged validation controls. The launcher MUST NOT
  send a checkout identifier before confirming it against official data.
- AND after either wait, before saving a run or sending a turn, the conductor
  MUST repeat the admission guards and refuse a different branch, commit or
  tree (`base-changed`) or uncommitted paths (`dirty-tree`).

#### Scenario: Exclusive reservation during admission

- BEFORE waiting for local checks or development evidence, `start` MUST
  reserve the repository exclusively against another start or resumption
  (`run-active`). The reservation MUST NOT authorize delegation or a turn.
- DURING the wait, `status` and `stop` by default or by reservation ID MUST
  report `reservation` with its unique `id`, UTC `created_at`, `pid` and `status` (`starting`,
  `stopping` or `interrupted`) in place of `run`. Named runs remain addressable.
- WHEN `stop` wins before publication, it MUST prevent admission (`no-run`)
  even if the current check finishes successfully. A stop after publication
  MUST survive the handoff to the first turn.
- ON failure or cancellation, only that reservation MUST be released, with
  no new run. After conductor death, `stop` MAY clear it as `stopped` and
  a fresh `start` MUST be able to reclaim it and repeat admission.

#### Scenario: Linked Git worktrees

- FROM admission or resume through execution, including a blocked or paused
  run, other worktrees MUST refuse competing starts and resumptions
  (`run-active`). Only the owner may recover or release the reservation.
- ONLY coordination metadata may enter the verified common Git directory.
  History, prompts, answers, approvals and close identities MUST stay local.
  Read-only detached views MUST remain usable without registering a run.
- IF ownership or the Git layout cannot be verified, admission MUST fail
  closed. A PID invisible across Linux namespaces cannot establish death.
  Recovery MUST NOT search other checkouts or execute their code.

#### Scenario: Commit only the tree left by a verified close

- WHEN a close compares the evidence for the current automatic item, it MUST
  bind the resulting Git tree to the run, item, archive path and parent in
  the local run directory. Its tree MUST match REQ-idd-017, excluding local
  receipts and turn counts. A skipped check permits this identity but MUST
  NOT confer coverage. Reporting an archive again MUST NOT renew the binding.
- BEFORE staging, the conductor MUST compare the whole candidate with that
  tree. A missing or mismatched identity MUST fail with `commit-failed`.
- THEN Git MUST run the user's commit hooks on a private HEAD and index.
  Only the exact tree, parent list and archive MAY reach the recorded branch,
  conditional on its previous tip. A discrepancy or rejection MUST preserve
  the real index and working files, including concurrent edits.

#### Scenario: Resume after an interruption at item close

- GIVEN a run on its recorded non-default branch
- WHEN the conductor commits an item, it MUST accept only a single new
  archive whose path, change id and valid closed state agree with the item.
  An abandoned or unrelated change MUST NOT count as closed.
- BEFORE calling `git commit` it MUST persist the run branch, staged tree,
  archive path and expected parent (or verified absence of a first commit)
  on the running item. A confirmed rejection with unchanged HEAD MUST leave
  the verified tree available for retry without staging over the user's index.
- THEN it MUST save the commit, `closed` status and advanced `current` in
  one atomic write that clears the intent. Every resume MUST check the
  recorded branch.
- AND if only the intent survived, resume MUST require a dead conductor,
  a consistent running queue without a block, a clean tree and no open
  changes. HEAD MUST have exactly that tree and parent list and introduce
  that single valid closed state, matching the file on disk. Resume MUST
  refuse `--answer` and `--allow` and advance once without another turn or
  commit for the item. On uncertainty it MUST leave Git and the record
  untouched and send no turn.
- AND if an older `running` record still points at a closed item, resume
  MUST require a dead conductor, a consistent queue without a block, a
  clean tree without open changes and the recorded commit at `HEAD` adding
  that same closed state. It MUST advance once without another commit or
  turn for that item. It MUST refuse `--answer` and `--allow` for it.
- AND if those checks fail, resume MUST leave the record untouched and
  send no turn. The next item retains its own session and permission checks.

#### Scenario: A run closes two items and answers open facts

- GIVEN a clean branch that is not the default one and a queue of two requests
- WHEN the first session opens a change with two recommended open facts and,
  once they are answered, closes it, and the second opens and closes its
  change in one turn
- THEN the conductor MUST answer `open-facts` with `delegated` and the run's
  id, and commit each closed change with its own subject
- AND the second item MUST start in a new session, and the run MUST end
  `done`

#### Scenario: A gate only the user answers blocks the run

- GIVEN a session that opens `irreversible-operation`
- WHEN its turn ends
- THEN the run MUST be `blocked` with that gate, its question and the session
- AND a `user-decision` asked with options MUST keep them on the block, and
  `status` MUST show them under its question, the recommended one first

#### Scenario: Open facts without options get one turn to take them

- GIVEN a session whose `open-facts` has no options, as v2.214.0 left it with
  its recommendations
- WHEN its turn ends
- THEN the conductor MUST resume the session once with the `how` of `next`,
  which gives the command that gives each question its options
- AND once each has them it MUST answer `open-facts` with `delegated` and the
  first option of each; if one still has none after that turn, the run MUST
  be `blocked` with the cause `a question has no options`
- AND `resume` without `--answer` MUST be refused with `still-blocked`, and
  `resume --answer <text>` MUST send that text to the same session

#### Scenario: A call ospec's guard stops blocks the run until the user decides

- GIVEN a session whose turn runs `npm install` twice, denied by ospec's guard
- WHEN its turn ends without closing the change
- THEN the run MUST be `blocked` at `permission` with that one call and its
  reason, and print `approve with: ospec auto resume --allow`
- AND `resume --allow` MUST send the session a turn where that exact call is
  approved, and only that turn

#### Scenario: A session's alert blocks the run on its item

- GIVEN a session whose turn runs `ospec auto alert --reason <problem>`
  before it opens a change
- WHEN its turn ends
- THEN the run MUST be `blocked` at `alert` with that reason as its only
  question and the session, in `status` and in the run's output
- AND `resume` MUST continue the same session with the message to continue,
  and `resume --answer <text>` MUST send it that text

#### Scenario: A turn cut at a time limit is named to the session

- GIVEN a session whose change is open and whose turn the host cuts at a time
  limit
- WHEN the conductor resumes it
- THEN the message MUST say the turn was cut at the time limit of a turn and
  tell it to run `ospec next --change <id>` before it goes on, ending with the
  turns left to the item
- AND a cut that changed neither the change's state nor the tree MUST count as
  a host error, so a second host error in a row MUST fail the run with
  `host-error`

#### Scenario: Cut turns that move the change on do not stop the run

- GIVEN a session whose first turn opens its change and is cut, and whose
  second turn edits the tree and is cut
- WHEN the conductor reads each turn
- THEN neither MUST count as a host error, the run MUST print a line for each,
  and the session MUST be told each time that its turn was cut
- AND a first turn cut without a session MUST still fail the run with
  `host-error`

#### Scenario: A tree git cannot read whole proves no progress

- GIVEN a session whose turns move its change on and are cut, and a `git
  status` or `git diff HEAD` of the tree that fails after the first turn and
  before the second
- WHEN the conductor reads each turn
- THEN both MUST count as host errors and the run MUST fail with `host-error`
- AND a cut turn that leaves 2 MiB of diff MUST still count its progress, and
  two turns that change nothing MUST still stop the run for no progress while
  `git diff HEAD` fails

#### Scenario: Edits to planned untracked files count as progress

- GIVEN a regular untracked file in the open change's plan
- WHEN its content changes between observations, even at the same size
- THEN ordinary and interrupted turns MUST count the edit as progress.
  Rewriting identical bytes MUST NOT reset the no-progress counter.
- The conductor MUST NOT follow links or read the contents of ignored or
  unplanned new files. It MUST limit each observation to 128 planned new
  files, 1 MiB per file and 8 MiB in total, without persisting the content.
  An incomplete observation MUST NOT prove progress for a cut turn.

#### Scenario: A process that does not close is killed and its turn ends

- GIVEN a turn cut at a time limit, or stopped, whose process ignores SIGTERM
- WHEN 5 seconds pass without its close
- THEN it MUST get SIGKILL, and the turn MUST end as `timed_out`, or stopped
- AND a process that does not close even then MUST end its turn 2 seconds
  later, without what it writes afterwards in the transcript, while one that
  closes on SIGTERM MUST get no SIGKILL

#### Scenario: A turn is cut when its transcript stops growing

- GIVEN a Claude Code turn whose transcript grows every 10 minutes for 90
  minutes, and another whose transcript stops growing
- WHEN 15 minutes pass without output
- THEN the first MUST go on past 60 minutes, and the second MUST be cut as
  `timed_out` with the error `no output for 15 minutes`
- AND on the other hosts only the hard limit of 240 minutes MUST cut a turn,
  unless the run was started with `--turn-idle-minutes`

#### Scenario: The time limits of a turn are the run's

- GIVEN `ospec auto start --turn-idle-minutes 20 --turn-max-minutes 300`
- WHEN the run stops at a gate and resumes
- THEN every turn, the resumed ones too, MUST be cut after 20 minutes without
  output or past 300 minutes
- AND `--turn-idle-minutes 30 --turn-max-minutes 30`, or `0` minutes, MUST be
  a usage error, and `resume` MUST NOT take either flag

#### Scenario: Stop ends the turn in progress

- GIVEN a run whose session is in a turn
- WHEN `ospec auto stop` runs
- THEN the conductor MUST stop the turn within a second and the run MUST be
  `stopped` once its process closes, or 7 seconds later at the latest
- AND `resume` MUST continue the same session

#### Scenario: A host without cost is capped by tokens

- GIVEN `ospec auto start --host cursor --max-tokens 5000`
- WHEN the item's session has used 9000 tokens so far
- THEN the run MUST fail on the item with `max-tokens`
- AND `--max-cost-usd` on that run MUST be refused with `invalid-limit`

#### Scenario: GitHub Copilot is capped by AI credits

- GIVEN `ospec auto start --host github-copilot --max-ai-credits 40`
- WHEN the item's session reports 12 AI credits after its first turn
- THEN its second turn MUST carry no `--max-ai-credits`, since 28 credits are left
- AND when the session reports 41.5 credits, the run MUST fail with `max-credits`
- AND `--max-tokens` or `--max-cost-usd` on that run MUST be refused with
  `invalid-limit`

#### Scenario: Claude Code applies the cost cap inside the turn

- GIVEN `ospec auto start --max-cost-usd 2` on Claude Code, whose item has
  cost 0.75 so far
- WHEN its next turn starts
- THEN the turn MUST carry `--max-budget-usd 1.2500`
- AND when that cap ends the turn, the run MUST fail with `max-cost`

#### Scenario: Every turn of Claude Code carries the run's effort

- GIVEN `ospec auto start --effort high` on Claude Code, whose session stops
  at a gate only the user answers
- WHEN the run resumes with `ospec auto resume --answer "<answer>"`
- THEN its first turn and the resumed one MUST carry `--effort high`
- AND `--effort turbo`, or `--effort high` with `--host cursor`, MUST be
  refused with `invalid-effort` before the run exists
- AND without `--effort` no turn MUST carry one

#### Scenario: Claude rechecks local overrides before resuming

- GIVEN a paused run with ospec enabled for the user
- WHEN `.claude/settings.local.json` disables the plugin
- THEN `resume` MUST report `host-guard`, the file and remedy without sending a turn or changing the saved run

#### Scenario: Cursor runs only with ospec's guard stopping critical calls

- GIVEN `~/.cursor/hooks.json` whose ospec `preToolUse` hook answers a
  critical call with an `allow` and an advisory, and no `.cursor/hooks.json`
  in the repository
- WHEN `ospec auto start --host cursor` runs
- THEN it MUST be refused with `host-guard` and how to update ospec in Cursor,
  with no run written
- AND once a hook file runs an ospec hook that denies that call and leaves its
  request, the run MUST start

#### Scenario: OpenCode runs only with every ospec copy stopping critical calls

- GIVEN `~/.config/opencode/plugins/ospec.js` whose `ospec-hooks` binary
  answers a critical call with an `ask`, as one older than the permission
  policy does
- WHEN `ospec auto start --host opencode` runs
- THEN it MUST be refused with `host-guard` and how to update ospec in
  OpenCode, with no run written
- AND once that copy denies the call and leaves its request, a copy in the
  repository's `.opencode/plugins/` that answers it with an `ask`, that has
  no local guard while a binary that denies is on the `PATH`, or whose
  `ospec.js` lacks OpenCode 2.x's `setup` entry point, MUST still refuse the
  run

#### Scenario: A spent Cursor plan pauses the run

- GIVEN a Cursor turn whose process exits 1 with `You've hit your usage limit`
  on stderr and no event
- WHEN the conductor reads the turn
- THEN the run MUST stop as `paused` with `host-quota`

### Requirement: Execution Mode Choice {#REQ-idd-032}

`ospec next` without an open change and `ospec close` MUST return, as
`execution_mode`, the queue of the project roadmap and the two ways to work
it: interactively, the default and the flow of every other requirement, or in
an automatic run (REQ-idd-031). The queue MUST be the `pending` phases of
`docs/roadmap.md`, in its order, with the phases and statuses REQ-idd-026
reads; `ospec close` MUST read them once its change is archived, so its own
phase counts as done. The block MUST be returned only with at least two
pending phases, and MUST NOT be returned with an open change, with `mode: sdd`
or a configuration that does not parse, nor while an automatic run is running
with a live conductor, blocked or paused, which covers every session its
conductor launched. A missing roadmap or one without phases MUST return
nothing; one refused with `roadmap-invalid`, or one that cannot be read, MUST
add a warning naming it, with the line when there is one, and neither command
MUST fail because of it. Nothing MUST be written, and the choice is not
remembered.

The block MUST hold the roadmap, the number of pending phases, the first 20
as the queue, each with its id as the roadmap writes it, its title and the
request of its item, `default: interactive`, the limits of a run, the command
`ospec auto start` with one `--item` per queued phase, each one shell word,
and `how`. The `how` MUST say to ask the user once; that an empty, skipped or
undecided answer is interactive and starts nothing; that the answer may keep
fewer items or change the limits; that the run needs a clean tree, so after
`close` the question waits for the delivery the user asks for, and that on the
default branch a branch is created first; that where the host runs a command
in the background and reports its end, the run starts so, its end is reported
per closed change and unresolved blocks go to the user, whose answer
`ospec auto resume --answer` carries. At a permission block, the driver
MUST independently verify exclusive access, no pending decision and current
evidence that an alternative covers every call and resolves any alert before
using plain resume. Progress or alert text alone MUST NOT suffice.
The instructions MUST say that elsewhere the user gets the command with
`--host` and the session's host among those REQ-idd-031 drives; and that the
run has no spending cap unless the user sets one. The
request of an item MUST name the phase, the roadmap and the change id prefix,
the phase's link key, that makes REQ-idd-026 count the phase done. The text
output MUST print the `queue:`, `mode:` and `automatic:` lines and the `how`.

`ospec auto plan --item <json>...` MUST estimate deliveries without starting
a run, writing files or granting approval. It takes 1 to 20 objects. Each
requires a unique `id`. Optional fields are `group`, `lines` (positive safe
integer), `risk` (low, standard or high) and `pair` (boolean). IDs and groups
are 1 to 64 ASCII letters, digits, dots, underscores or hyphens starting with
a letter or digit. Invalid input or unknown fields MUST fail with `usage`.

The driver checks Foundation, evidence, dependencies and pauses before
planning. It sets `pair` only when the written order permits grouping.
The CLI checks for the declared order without interpreting its prose.
In order, it MUST pair the next two candidates only with that order, both
explicitly marked `pair: true`, the same group, both low risk and a combined
estimate within the known team review budget. Otherwise it takes the first
alone. Text and JSON MUST show the budget, batches, IDs, estimates, reasons
and a reminder to check the actual diff. The driver MUST preserve the
remaining shared spending cap and revalidate the remaining agreed scope
between deliveries. Direct `start` continues to run the supplied items.

#### Scenario: Next offers the queue

- GIVEN `docs/roadmap.md` with three pending phases and no open change
- WHEN `ospec next` runs
- THEN it MUST return `execution_mode` with the three phases in order and the
  command that starts a run with one item each
- AND with a change open it MUST NOT return it

#### Scenario: Close offers what is left

- GIVEN the change of the first of three pending phases
- WHEN `ospec close` archives it
- THEN its `execution_mode` MUST queue the other two

#### Scenario: No choice inside a run

- GIVEN an automatic run that is blocked
- WHEN `ospec next` runs without an open change
- THEN it MUST NOT return `execution_mode`

#### Scenario: A roadmap that does not read

- GIVEN a phase table with a row that does not read `<ID>. <title>`
- WHEN `ospec next` runs without an open change
- THEN it MUST succeed with a warning naming the file and the line and no
  `execution_mode`

### Requirement: On-Demand Content Export {#REQ-idd-033}

`ospec content` MUST export the content of the project in version 1 of the
content contract, `{ "contract": 1, "language": "es", "sections": {...} }`,
with `schemas/content/v1.schema.json` as its schema: a copy of the contract
that its consumer, retama-docs, publishes, with the `$id` of ospec.
`--schema-version` takes only `1`, the default. It MUST run only when invoked,
like `ospec snapshot` (REQ-idd-026), write nothing but the content and need no
git work tree. ospec MUST NOT know which document takes which section: the
consumer chooses them by id.

The sections MUST come from the Markdown files of `docs/`, read recursively
in path order without following a symbolic link. A section is marked with
`<!-- ospec:section <id> -->` alone on the line right before an ATX heading,
outside code fences; it holds the lines after that heading up to the next
heading of its level or above, less the mark of the section that follows, or
the end of the file, and its title is the heading without its inline
Markdown. The id has 1 to 100 characters, a letter first, then lowercase
letters without accents and digits, in groups joined by a dot or a hyphen.
Each accepted or superseded ADR of `docs/architecture/decisions/` MUST also
be a section, whole, with the id `adr.NNNN` and its `#` heading as title; a
proposed, inferred, rejected or deprecated one is not. A malformed mark, a
mark that is not right before a heading, one inside another marked section,
one inside an ADR, an id `adr`, `adr.*` or `adr-*`, an id marked twice and an
export without any section MUST be refused with `content-invalid`, naming the
file and the line, and the second position of a repeated id or a nesting
section.

The Markdown of a section MUST become these blocks: a paragraph, a list with
its nested lists, a GFM table with the header and the body rows (a short row
gets empty cells, the cells beyond the header are left out, as GFM shows
them), code from a fence or an indentation, whose language is the first word
of the info string in lower case when it meets the contract and is otherwise
left out, a figure, and each inner heading as a subsection nested by its
order under the headings above it. Its inline Markdown MUST become text runs
with the marks `strong`, `emphasis` and `code`, by the delimiter rules of
CommonMark, and links only to `https://`; a link to anything else keeps its
text without the link. A line break and a tab in a text become a space, and
the text is otherwise as written. A thematic break and an HTML comment are
left out. An image alone in its paragraph MUST be a figure when its path,
relative to its file or to the project root with a leading `/`, stays inside
the project without a symbolic link and holds a PNG or a JPEG by its
signature of at most 2 MiB: its alt text is the alt of the figure and its
title the caption. A blockquote, HTML that is not a comment, a setext
heading, a footnote, a reference definition, strikethrough, a task list, a
list item with more than one paragraph or with code, an image inside a text,
a remote image and an image that does not meet those rules MUST be refused
with `content-invalid` at their line; nothing is cut or dropped in silence.

The content MUST meet its contract before it is emitted, and each value the
contract refuses (a title, caption, alt text or link over its length, more
than 3 levels of subsections or lists, more than 8 columns, a section or a
subsection without blocks, a control character) MUST be refused with
`content-invalid`, naming the file and the line of its source and the JSON
Pointer of the value. A refusal MUST list every problem found, up to 50, and
then how many more there are. The language MUST come from `delivery.language`
of `idd/config.yaml`, and one whose primary subtag is not `es`, or none, MUST
be refused with `content-language`. The output follows REQ-idd-026: stdout
holds the content alone, with `--json` too; with `--out <file>` it is written
whole and stdout reports the sections and the bytes; a refusal exits 1 and
writes nothing. The content declares only its version (ADR 0012).

#### Scenario: Marked sections and ADRs are exported

- GIVEN `docs/product/brief.md` with `<!-- ospec:section brief.problem -->`
  right before `## Problema`, and an accepted and a proposed ADR
- WHEN `ospec content` runs
- THEN stdout MUST hold the content with `brief.problem`, titled `Problema`,
  with its blocks up to the next `##`, and the accepted ADR as `adr.NNNN`
- AND the proposed ADR and the unmarked text MUST NOT be in it

#### Scenario: What the contract cannot hold is refused at its line

- GIVEN a marked section that holds a blockquote, or a table of 9 columns
- WHEN `ospec content --out content.json` runs
- THEN it MUST exit 1 with `content-invalid`, naming the file and the line
- AND it MUST NOT write `content.json`

#### Scenario: An image outside the project is refused

- GIVEN a marked section with an image whose path leaves the project or goes
  through a symbolic link
- WHEN `ospec content` runs
- THEN it MUST exit 1 with `content-invalid` at the line of the image

### Requirement: Delegated Build {#REQ-idd-034}

`ospec next` and the next step every command that writes a change returns
MUST decide whether the build of that change is handed to a worker agent with
its own context window, from the `delegation` of `idd/config.yaml`
(REQ-idd-013) and the state alone; the agent MUST NOT be asked to judge it and
the user MUST NOT be asked on each change. With `delegation: auto` the result
MUST carry a `delegation` block when the next step is `satisfy-obligation`
for an obligation other than `trust-review` and `living-doc`, which `close`
confirms, the kind of the change is not `docs` and its risk level is not
`passive` (REQ-idd-035). The block MUST hold `agent`,
`idd-worker`, `how`, which MUST say that the main session, where the host
has subagents, reads `references/delegation.md` of the `idd` skill and hands
the build to that agent with only the change id, and that a session that
already is that worker builds where it is, and `profile`, the execution
profile the worker is launched within (REQ-idd-036). The text output MUST print
it as a `delegate:` line that ends with that profile.

The worker delegation MUST expose normalized `paths` and `work_units`.
Before launch the main session MUST run `ospec record worker-start --change <id>`.
For multiple units it MUST pass `--groups` (a JSON array of nonempty arrays
partitioning the plan exactly once by canonical relative path) and `--unit`
(one-based). One unit defaults to all planned files. The CLI MUST persist
the groups, unit and initial working tree and expose the selected `worker.paths`
on subsequent reads. A second start, review or close MUST fail while active.
After each dispatch `ospec record worker-return --change <id>` MUST compare
the actual project tree with the initial tree, including new files, deletions
and both ends of moves, excluding the usual IDD bookkeeping. Outside changes
MUST block checks and return, listing paths and retaining files and assignment.
Only a successful return clears the assignment. No report supplies evidence.

The reading of the code before a change opens (rule 1 of the protocol) is
handed over under the same key. With `delegation: auto`, `ospec next` without
an open change, whose step is `open-change`, MUST carry a `delegation` block
whatever the request, since no kind or risk level exists yet. The block MUST hold
`agent`, `idd-explorer`, and `how`, which MUST say that the main session,
where the host has subagents, reads `references/delegation.md` of the `idd`
skill and skips the explorer to do the reading itself if the request depends
on prior context or needs the content of a URL. In both cases the main
session MUST preserve the literal request in `--request`. Otherwise, even
when the request includes a URL as a value, it hands that reading to the
agent with only the user's request word for word, and opens the change
from its return without rereading what it cites.
The explorer MUST be read-only: it reads and searches, and records, runs and
edits nothing. It MUST return fixed sections in at most 80 lines (the
candidate kind, the ambiguity, the paths, the cites per category, the
candidate open facts and what stays out of scope) and MUST decide no open
fact. Its return MUST NOT be persisted: only what the main session records
with `record intent` counts, and the main session MUST read only the range
of a cite `record intent` refuses. Where the host has no subagents or the
explorer fails, the main session MUST do the reading itself.

With `delegation: off` or absent, with a configuration that does not parse,
for a `docs` change or one of risk `passive`, and on every other step
(`ask-open-facts`, `resolve-gate`, `declare-plan`, `configure-checks`, the
`trust-review` and `living-doc` obligations, `close`, `abandon`, `none`,
`choose-change`), the result MUST NOT
carry the block and MUST be the one it would be without this requirement.
The block changes no obligation, gate or evidence: `delegation` MUST NOT be
among the settings `checks-changed` compares (REQ-idd-014), and a change MUST
close with the same evidence whoever built it.

#### Scenario: Next hands the build to the worker

- GIVEN `delegation: auto` and a bug whose plan is declared
- WHEN `ospec next` runs
- THEN it MUST return `delegation` with the agent `idd-worker`, its `how` and
  its `profile`
- AND the rest of the result MUST be the one `delegation: off` gives

#### Scenario: Next hands the reading before a change to the explorer

- GIVEN `delegation: auto` and no open change
- WHEN `ospec next` runs
- THEN it MUST return `delegation` with the agent `idd-explorer` and its `how`
- AND the text output MUST print it as a `delegate:` line
- AND the rest of the result MUST be the one `delegation: off` gives

#### Scenario: A reply depends on earlier context

- GIVEN `delegation: auto` and a reply selecting a previously proposed fix for a CI failure
- WHEN the main session follows the instructions in `delegation.how`
- THEN it MUST read the code itself without launching the explorer
- AND it MUST preserve the literal reply in `--request`

#### Scenario: A request depends on a linked page

- GIVEN `delegation: auto` and a request to implement the rules on a linked page
- WHEN the main session follows `delegation.how`
- THEN it MUST read the code itself without forwarding the page to the explorer
- AND if the page is unavailable and acceptance cannot be stated, it MUST follow the ambiguous intent rule

#### Scenario: A URL is a literal value

- GIVEN `delegation: auto`, an available explorer and a self-contained request to add a specific URL to the footer
- WHEN the main session follows `delegation.how`
- THEN it MUST send only the literal request to the explorer

#### Scenario: What the main session keeps

- GIVEN `delegation: auto` and a change with an open gate, or whose next
  obligation is `trust-review` or `living-doc`, or with nothing pending
- WHEN `ospec next` runs
- THEN it MUST NOT return `delegation`

#### Scenario: A docs change is built where it is

- GIVEN `delegation: auto` and a change of kind `docs`
- WHEN `ospec next` runs
- THEN it MUST NOT return `delegation`

#### Scenario: Off by default

- GIVEN an `idd/config.yaml` without `delegation`
- WHEN `ospec next` runs on a change with a pending obligation, or without an
  open change
- THEN its result and its text output MUST be the ones of the previous version

### Requirement: Risk Level {#REQ-idd-035}

Every change with a resolved intent MUST have a risk level, `passive`,
`standard` or `high` from the lowest, which the CLI computes on every read
and the agent MUST NOT be asked to judge. The level MUST be the highest of
the level of its kind, `passive` for `docs` and `standard` for `refactor`,
`bug` and `feature`; `high` for each of `public-contract`, `persistent-data`
and `security-boundary` among its signals, the `planned` and `critical` floors
of K1 (REQ-idd-012); and the level the model raised it to. No other signal,
and not the size of the diff, MUST count. The table MUST be the one of the
catalog in `internal/iddsession/catalog.json` (`risk_levels` and
`risk_table`), so the Go session hooks compute the same level, and a corpus
both implementations read MUST fix the level of each kind of change. A change
whose intent is ambiguous has no level.

`ospec record risk --change <id> --level <standard|high> --reason <text>`
MUST raise the level, storing only the raise, as `risk_raise` with its
`level` and `reason` (REQ-idd-003): the level stays computed. Without a
reason it MUST be refused with `reason-required`, and `passive`, the lowest,
or an unknown level with `invalid-risk-level`. A level below the current one
MUST be refused with `risk-lowered`, naming the current level and what
sustains it, the signal and its reason or the model's raise, with a `how`; the
current level MUST record nothing and return `changed: false`. A raise MUST
never go down: a later one is above it, and no command removes it. The part
the signals give MUST go down only when `ospec record retract` retracts the
signal (REQ-idd-006). `ospec check` and `ospec signals` only add signals, so
the level MUST never go down between two `check` runs, and `check` MUST NOT
warn about it.

`ospec next` MUST return `risk` with the `level` and what sustains it:
`source` `kind`, `signal`, with the `signal` id, or `model`, and its
`reason`; on a tie the kind or the signal wins over the raise. `ospec status`
MUST return it for each change, and `ospec signals` and every `ospec record`
on a change with a resolved intent MUST return it beside their `next`, which
then leaves it out. The text output of `signals`, and of a `record intent`
that declares a plan, MUST print `; risk <level>` after the `; floor <floor>`
it prints, which MUST NOT change. The detailed session summary PreCompact
writes for each open change (`openspec/specs/hooks/spec.md` §4.7) MUST show
the level alone under `## Risk level`, and `None` for a change whose intent
is ambiguous; the latest-session file of Stop MUST NOT show it. The text output of `status` MUST print
`risk: <level>` after the kind of each change, without what sustains it, and
`risk: -` for a change whose intent is ambiguous. The text output of `record
risk` MUST print `recorded risk on <id>; risk <level>` when it raises the
level, and `no change: the risk of <id> is already <level> (<cause>)` whenever
it records nothing, with the cause `risk-lowered` names: the kind, the signal
and its reason, or the model's raise and its reason; every other `record`
that records nothing keeps `no change: <type> already recorded on <id>`.

The pieces that read proportionality MUST read the level and give the result
they gave before it existed: a feature owes its question (REQ-idd-018) at
`high`, which a raise of the model also reaches, and the build is delegated
(REQ-idd-034) neither for `docs` nor for `passive`. The kinds that owe no red
test under `strict_tdd` (`docs` and `refactor`) and the counterproof skipped
on a diff without product (REQ-idd-014) MUST keep reading the kind and the
diff.

#### Scenario: The corpus fixes the level of each kind of change

- GIVEN the cases of `internal/testdata/risk-level/cases.json`
- WHEN the CLI and the Go session hooks compute the level of each one
- THEN both MUST give its level: `passive` for `docs` without those signals,
  `standard` for a `refactor`, a `bug` or a `feature` without them, and
  `high` with any of them, whatever the kind
- AND a raise MUST give its level only when it is above the table's

#### Scenario: The model raises the level

- GIVEN a `docs` change of level `passive`
- WHEN `ospec record risk --level standard --reason "<why>"` runs
- THEN `risk_raise` MUST hold that level and reason, and `next` MUST return
  `risk` with level `standard` and source `model`
- AND the same command again MUST record nothing and return `changed: false`

#### Scenario: The text output names the level

- GIVEN a `bug` raised to `high` with `ospec record risk`, a `docs` change and
  a change whose intent is ambiguous
- WHEN `ospec status` runs without `--json`
- THEN their lines MUST hold `risk: high`, `risk: passive` and `risk: -` after
  the kind
- AND the same `ospec record risk` again MUST print `no change: the risk of
  <id> is already high (the model's raise)`, and on a `bug` without
  a raise `--level standard` MUST print `no change: the risk of <id> is already
  standard (kind bug)`

#### Scenario: Lowering the level is refused

- GIVEN a change whose signals hold `public-contract`
- WHEN `ospec record risk --level standard --reason "<why>"` runs
- THEN it MUST be refused with `risk-lowered`, naming level `high`, the
  signal and its reason, and a `how` that names `ospec record retract`
- AND `--level passive` MUST be refused with `invalid-risk-level`

#### Scenario: The level never goes down between two checks

- GIVEN a change whose diff added a contract path, so `ospec check` recorded
  `public-contract` and the level is `high`
- WHEN the diff drops that path and `ospec check` runs again
- THEN the level MUST still be `high`

### Requirement: Execution Profile {#REQ-idd-036}

Every agent ospec hands work to on a change, the trust reviewer and the
correction validator of REQ-idd-016 and the worker of REQ-idd-034, MUST
receive an execution profile, which the CLI computes on every read from the
state and the diff and the agent MUST NOT be asked to judge. The profile
gives the bounds the main session picks the agent's model and effort within.
It MUST hold `tier`, the lowest tier the agent is launched with,
`effort_cap`, the highest effort, and `reason`, which names the risk level,
the size and the floor; it MUST NOT hold an effort to launch with. Its `tier`
MUST be the agent's tier in the `models.yaml` beside the CLI, its floor,
unless the table raises it above: tiers rank `session`, `cheap`, `default`
and `premium` from the lowest, and a floor `models.yaml` does not give counts
as `session`. No profile MUST be below its floor. The effort uses the neutral
scale `low`, `medium`, `high` and `xhigh`, without `max`, and `effort_cap`
MUST be `xhigh` for every agent, level and size.

A change is large with more than 10 files, the union of the paths of its plan
and of its diff, or more than 400 lines its diff adds and deletes. A file MUST
count once in the spellings a cite reads as one file (REQ-idd-018): `./a`,
`a/./b`, `a//b` and a trailing slash; a path with `..` or an absolute one counts
as written, the case MUST NOT be folded, and the plan in the state keeps its
paths as recorded. The size MUST only show in the `reason`, as `, large`
after it when the change is large: it MUST NOT change the tier or the cap.
For risk `passive` (REQ-idd-035) and `standard` the tier MUST be the floor;
for `high`, `premium`. The table MUST be the one of the catalog in
`internal/iddsession/catalog.json` (`execution_profile`), and a corpus in
`internal/testdata/execution-profile/` MUST fix the profile of each agent at
each level and size. The model raises a profile only through the risk level,
with `ospec record risk`, which never lowers it; the profile MUST NOT be
stored in the state.

`ospec review start` and `ospec review correct` MUST return the profile of
their agent as `profile` of the review request and of the validation request,
computed from the candidate tree's diff against the base. It MUST stay outside
`request_digest`, so a review start that resumes a review in progress returns
the profile of the current state with the same digest. The text output MUST
end each `dispatch` line with `; profile <tier>, effort up to <effort_cap>`,
and the `how` of `trust-review` MUST say to
dispatch the reviewer with the returned profile as `references/delegation.md`
of the `idd` skill says. The worker's profile counts the working diff,
read only when the `delegation` block is returned, and the paths of the plan,
since the build is handed over before the diff exists.

The main session MUST pick the model and the effort of each agent from the
multifactor criteria in `skills/idd/references/delegation.md` (task kind, risk,
security/contract/data boundary, algorithmic complexity, multi-language parity
and scope), never a tier below the profile's `tier` nor an effort above its
`effort_cap`, and MAY pick an effort below its own; whenever the host accepts
model and effort at launch, it MUST pass them explicitly (never blind `inherit`
or a generic static alias) and MUST tell the user, in one line as it launches
the agent, the model, the effort and why. It MUST launch the agent with them
where the host sets them at launch; a host that sets neither launches the agent
as defined, with no warning, and `docs/target-capabilities.md` MUST say for
each target which one it sets. The `--effort` of `ospec auto start` stays the
effort of the headless session, the user's explicit choice, which the cap does
not bound.

#### Scenario: The corpus fixes the profile of each agent

- GIVEN the cases of `internal/testdata/execution-profile/cases.json`
- WHEN the CLI computes the profile of each one
- THEN it MUST give its tier and the effort cap `xhigh`
- AND the floor of each case that names an agent MUST be that agent's tier in
  `models.yaml`, and no tier MUST rank below it

#### Scenario: A change of risk high raises the worker

- GIVEN `delegation: auto` and a bug of risk `high` whose diff is not large
- WHEN `ospec next` runs
- THEN `delegation.profile` MUST hold tier `premium` above the floor
  `session` and `effort_cap` `xhigh`
- AND the `delegate:` line MUST end with `; profile premium, effort up to xhigh`

#### Scenario: A large change keeps the cap

- GIVEN `delegation: auto` and a bug of risk `high` whose diff adds 900 lines
- WHEN `ospec next` runs
- THEN `delegation.profile` MUST hold tier `premium` and `effort_cap` `xhigh`,
  and no effort
- AND its `reason` MUST name the change as large

#### Scenario: A file counts once in any spelling

- GIVEN a plan that declares `src//util.js` and a diff that changes
  `src/util.js`
- WHEN the size of the change is computed
- THEN it MUST count one file
- AND the plan in the state MUST still hold `src//util.js`

#### Scenario: A resumed review returns the current profile

- GIVEN a trust review in progress on a change of risk `high`
- WHEN the diff grows past 400 lines and `ospec review start` runs again
- THEN the request MUST carry the same `request_digest`
- AND its profile MUST hold tier `premium` and effort cap `xhigh`

#### Scenario: Explicit role selection in the Codex marketplace plugin

- GIVEN the explorer, worker or any reviewer, including correction
- WHEN the main session chooses for a task
- THEN it MUST consult `bin/ospec-agent --models` for current choices from
  `codex debug models` and announce its choice and rationale within the profile
- AND the list MUST contain only visible models (`visibility: list`) with a
  concrete `slug` and at least one neutral effort in `supported_reasoning_levels`
- AND each entry MUST expose only the slug, description and compatible efforts
- WHEN the session dispatches the role
- THEN `bin/ospec-agent ROLE --model MODEL --effort EFFORT` MUST pass both
  choices to `codex exec` and keep the full task on stdin
- AND before starting it MUST reject missing choices, tier aliases, effort
  outside the neutral scale or below the active saved role floor, and any
  pair absent from a fresh catalog lookup using the exact slug
- AND only a stronger model chosen and justified by the session MAY replace
  a saved role model for this task, with `--upgrade-from` matching the saved
  name even if it is no longer listed, leaving the profile unchanged

#### Scenario: Codex cannot supply a usable role catalog

- GIVEN a failed or timed out lookup, malformed JSON or no eligible models
- WHEN the launcher checks the catalog
- THEN it MUST report how to restore the catalog and MUST NOT start the role,
  use a fallback list, forward the task to the lookup or produce review evidence

#### Scenario: An external obstacle prevents a mandatory review

- GIVEN a pre-launch denial, execution error or timeout, distinguished by stage
- WHEN the session needs the user's decision to continue an interactive change
- THEN it MUST open `user-decision` with options, role, cause and resume condition
- AND Stop MUST wait while the gate is open
- AND automatic runs MUST use `ospec auto alert` for the obstacle
- AND neither path supplies review evidence, resets limits or permits an inline
  replacement or a retry after failure. Only a confirmed pre-launch block
  leaves the first dispatch pending

#### Saved User Profiles (E1.171, ADR 0019)

Saved user agent profiles MUST live in a dedicated user file beside
`models.yaml` (`$XDG_CONFIG_HOME/ospec/profiles.yaml` or
`~/.config/ospec/profiles.yaml`, and `%APPDATA%\ospec\profiles.yaml` on
Windows), leaving `models.yaml` untouched so older versions keep reading it.
The reserved profile `inferido` MUST always exist, MUST be the default when no
file exists or no profile is active, and MUST NOT be edited or deleted. Every
other profile name MUST be lowercase `kebab-case` of 1 to 32 characters
(`[a-z0-9]+(?:-[a-z0-9]+)*`) and unique. Each saved profile configures per-role
floors (`explorer`, `worker` and `reviewers`) for `model` (1 to 200 characters,
no closed list) and `effort` (`low`, `medium`, `high` or `xhigh`, never `max`),
or leaves either field inferred (`inferido` / omitted).

When a saved profile is active and sets `model` or `effort` for an agent's role,
`executionProfile` (and the explorer's `delegation.profile` before a change
opens) MUST include `saved_profile`, `model` when set, and `effort_floor` when
set, while keeping `tier` (raised to `premium` on risk `high`) and `effort_cap`
`xhigh` so the main session launches with at least those floors and scales up
when the task requires it. With `inferido`, or when the role has neither floor
set, `delegation` and review requests MUST stay unchanged.

Every installer MUST accept `--profile <name>` (switching the active profile, or
applying it to the current run only under `--dry-run`) and the guided TUI MUST
create, edit, activate and delete profiles keyboard-only with text indicators
(`inferido`, `[activo]`). During installation, the generator MUST write what the
active profile fixes and the host supports according to `model-vocabulary.js`
(`model`, plus the host's `agentEffortField`: `effort` on Claude,
`model_reasoning_effort` on Codex, `variant` on OpenCode, `reasoning-effort` on
GitHub Copilot CLI); unlisted or non-alias models MUST never block installation
and inherit the session model with a warning. On hosts with
`staticOverridesLaunch: true` (`antigravity` and `codex`), the installer
(`reportModels`) and `ospec doctor` (`subject: "precedence"`) MUST warn when
`--model` or `--profile` writes static agent fields, because those fields
override launch parameters and fix a ceiling as well as a floor. `ospec doctor`
MUST report the active profile in English and warn on corrupt `profiles.yaml`,
unlisted/non-alias profile models, hosts without an agent effort field, and
static launch-precedence overrides.

#### Scenario: An active saved profile adds role floors without changing review digest

- GIVEN an active profile `profundo` in `~/.config/ospec/profiles.yaml` with
  `worker: { model: sonnet, effort: medium }` and
  `reviewers: { model: opus, effort: high }`
- WHEN `ospec next` and `ospec review start` run
- THEN `delegation.profile` and `review.request.profile` MUST carry
  `saved_profile: "profundo"`, their role's `model` and `effort_floor`, and
  `effort_cap: "xhigh"`
- AND `review.request.request_digest` MUST equal the digest under `inferido`

#### Scenario: Saved profile rejects max and reserved inferido

- GIVEN a user attempting to save a profile named `inferido` or with `effort: max`
- WHEN the profile store or TUI adapter validates the request
- THEN it MUST reject the request without modifying `profiles.yaml` or `models.yaml`
