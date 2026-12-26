---
name: idd
description: "Impact-driven development protocol: run a code change through the ospec CLI, which derives its obligations and decides when it is done. Trigger: a code change."
license: MIT AND Commons-Clause
metadata:
  author: manuel-retamozo-garcia
  version: "1.0"
---

## When to Use

Load this skill once, when the router sends a code change here (IDD is the
default). It is the whole protocol — no phases, proposal or specs first.

Outside a git work tree `ospec` opens no change (`not-a-git-repo`,
`git-not-found`): set up the repository first, as `references/repository.md`
says. It also covers a change across several services or repositories.

## The CLI decides

`ospec` below means `<plugin-root>/bin/ospec`, run from the project root. Use
`--json` for JSON and `--change <id>` for a change. Only the CLI writes
`idd/<change>/state.yaml`. Never move or delete files under `idd/` by hand.

- Writes show the next step. Use `ospec next --change <id>`.
  Read `next_step.how`.
  For example, for `configure-checks`, propose a check command as `references/checks.md`
  says; without one no IDD change can close. Follow it; `delegation.how` comes first.
- Only evidence recorded by `ospec run`, `ospec check` or `ospec review`
  satisfies obligations. Never report completion, verification or archive
  before `ospec close` succeeds.
- Only on explicit user request, pause with
  `ospec pause --change <id> --reason "<why>"` or resume with
  `ospec resume --change <id>`. When `paused`, wait across sessions.
  Manual checks preserve the pause. Follow `next` on resume.
  Automatic runs use `ospec auto resume`.

## Rules

1. Run `ospec next`, then read the code the request touches and list its open
   facts: behaviors neither the request nor the code settles that a careful
   engineer would ask about. Look for defaults, invalid or edge input, error
   versus silent handling, normalization (case, rounding, order), who may do
   it and whether existing behavior, output or a published API may change.
   Decide none yourself.
2. Open the change: pick a short kebab-case id from the request and record
   the intent with `ospec record intent --change <id> --kind <bug|feature|refactor|docs> --summary "<what>" --acceptance "<observable result>" --request "<the user's words>"`
   plus the open facts, one `--open-fact "<question>"` each with 2 to 4
   `--option <n>="<label>: <why>"`, recommended first, or
   `--no-open-facts --basis "<what settles every behavior>"` when there are
   none. A `feature` covers the categories of the template `ospec next`
   prints, as `references/open-facts.md` says. Assumptions: `ospec record assumption --text`
   (close lists them). With cross-session memory tools, recall prior
   decisions with the `memory_query` it returns, as
   `references/memory-loop.md` says. Open `open-facts`: then ask all at once
   before editing.
3. If the request is materially ambiguous (no acceptance can be stated), record
   `ospec record intent --change <id> --ambiguous --request "<request>"`, ask
   the user the question `next` returns, and resolve it with the `record
   intent` that `next` prints, without `--ambiguous`, filling in their words
   and the open-facts declaration of rule 2.
4. Declare the plan before editing, on `record intent` or later with
   `ospec signals --change <id>`: `--path <file>` once per file you
   expect to touch; add `--work-units <n>` for work in several units,
   `--decision "<text>"` per design decision,
   and `--operation <op>` for a destructive or irreversible operation. With
   `docs/architecture/`, declare the ADRs and quality scenarios the change
   bears on (`--adr <id>`, `--quality <id>`) as `references/architecture.md`
   says. If the plan overstated a signal, retract
   it with `ospec record retract --change <id> --signal <id> --reason "<why>"`;
   the CLI refuses while the diff confirms it. When its `how` offers the
   user's answer, ask the user; never answer for them.
5. Loop: do what the `next_step` of the last command says, repeat.
   `resolve-gate` comes first while any gate is open: ask its
   `pending_decision` (see Gates) and build nothing it decides until the user
   answers. Work the obligations in the order `next` gives them:
   - `repro-test`: write the reproduction test first and run it with
     `ospec run --obligation repro-test --command "<test>"` while it fails;
     fix the code; run the same command again so it passes.
   - `tdd-red-green`: the same red-then-green pair, per unit (`--unit <name>`).
   - `contract-spec-and-test`: update the contract document and its test.
   - `migration-compat-and-test`: run the migration test with
     `--plan "<compatibility or rollback plan>"`.
   - `adr-impact-declaration`: `ospec record impact` for each declared ADR or
     scenario, and their fitness checks, as `references/architecture.md` says.
   - `trust-review`: `ospec review start`, hand the whole returned request to
     the read-only `review-trust` reviewer, and pass its JSON unchanged to
     `ospec review record --result @<file>`. Fix what it blocks on, run
     `ospec review correct`, hand its request to the read-only
     `review-correction` validator and pass its result to
     `ospec review validate --result @<file>`.
   - `checks-pass`: `ospec check` on the current tree, or a run whose command
     is the only check; a `tests 0` summary is not evidence. `--close`, when
     its command has it, closes the change once ready.
   - `living-doc`: the CLI writes the Plan and Decisions of `change.md` from
     `--path` and `--decision`; add only what they miss. A development
     decision stays there; it is never an ADR.

   For the `suggestions`, `references` and `warnings` of `next`, read
   `references/architecture.md`; tell the user each warning.
6. `ospec check` recomputes the signals from the real diff. New obligations can
   appear: work them like the rest. One leaves `pending` only through evidence,
   or through `ospec record withdraw --reason` when no active signal derives it.
7. Edit text files keeping their encoding and line endings: never rewrite a
   file through a tool or script that changes them (for example Python
   `open()` without `encoding=` and `newline=`).
8. When `next_step.action` is `close`, run `ospec close --change <id>`. A
   refusal names what is still pending: settle it and close again.

## Build it simply

Make the smallest change that meets the acceptance. Reuse existing code
and conventions. Add layers, abstractions, dependencies or switches only
as needed now. Record nonobvious choices with `--decision`. Report unrelated
defects without editing that code.

Write commits, pull requests, the changelog, documentation and code comments
in the `language` `next` prints, or without one in that of the project's
history; a reply follows its thread and an edit its file. Talk to the user in
their language, even when the CLI and hooks use English. Keep documentation
and comments concise and functional: never name this protocol or the
session's reasons.

## Tests by risk

Test business rules, validation, non-trivial transformations and mappers,
algorithms, contracts and their error, edge and regression paths. Plain
accessors, wiring without logic and declarations need no separate test.
Choose by risk, regardless of coverage.

- A test must fail when the behavior is wrong: assert observable results, not
  the calls the code makes, and check that the red run fails for the reason
  you expect.
- Unit tests are deterministic and offline: replace databases, external APIs
  and infrastructure with test doubles at the boundary, and inject time and
  randomness. An integration test, kept apart, proves the wiring.
- Correcting an existing test alone is a `refactor` when product behavior
  stays the same. A product fix is a `bug` and needs a reproduction.
- A refactor adds no test. Run `ospec check` without `--close` before editing.
  Even `ready` is only a baseline. Make the edit and check again before closing.

## Gates

Main thread only, outside approvals and `ospec auto`: for interactive
clarifications and `open-facts` or `user-decision` with options, prefer
`request_user_input` or `functions.request_user_input_async` if exposed
and allowed in this mode. Follow its schema, recommendation first, allow
free text. Else ask in chat. Wait for an explicit user reply. Neither
preselection nor async return counts. For gates read
`references/approvals.md` first and end your turn. A `user` answer given before a turn ends is kept
`user-unverified`.
A skipped, empty or default answer is not the user's: end your turn with the
questions and wait. Open a gate yourself with
`ospec record gate --change <id> --gate <gate> --open --reason "<why>"`.

- `ambiguous-intent`: rule 3.
- `open-facts`: rule 2.
- `irreversible-operation`: `--operation` in rule 4 or a destructive
  statement in the diff opens it. Open it yourself, naming the operation,
  before any other destructive step (deleting data, rewriting published
  history).
- `adr-amend-or-contradict`: an impact `amends`, `supersedes` or
  `contradicts` opens it. Declare every one before asking, since the gate is
  answered once. For a departure no declared reference covers, open it
  yourself: `<ADR>: <how the change departs from it>`.
- `review-limit`: `ospec check` opens it when the trust reviews run out.
- `checks-changed`: `ospec check` opens it, running nothing, when the checks
  or the ceremony settings (`strict_tdd`, `impact`, `contracts`) differ from
  the change's base. The user's approval of exactly those values answers it.
- `contract-removal`: `ospec check` opens it, running nothing, when a
  refactor removes documentation lines that only read like a contract. The
  answer keeps the kind for those lines; otherwise raise the kind.
- `user-decision`: open it with any other question for the user and its
  `--option`s before you end a turn.

Resolve each one with `ospec record gate --change <id> --gate <id> --resolve --answer "<their words>" --source user`,
or `user-unverified` for a relayed answer. The CLI cannot verify who answered:
read `references/approvals.md` first. Only an explicit answer from the user
resolves a gate. Outside these gates, follow the code and the evidence
without asking.

## Delivery

`ospec close` archives the change and writes its changelog entry. Branches,
commits, pull requests and releases are the user's decision: propose the
`team.delivery_strategy` of `next` and the `delivery` it returns at the start
and at close, with each option's `reasons` and `how`, and a `*-undeclared`
value and its reasons once, written under `delivery` in `idd/config.yaml`
only after approval, keeping the rest. With a `delivery.order`, follow its
`how` instead. Before the push, run the checks only when the `checks_cover`
of `close` names no evidence or `git rev-parse HEAD^{tree}` differs from its
`tree`; else the PR cites that evidence. After the merge, follow
`delivery.release.how` for the `release` of `close`. When they ask, split
commits with `work-unit-commits`, open the PR with `branch-pr` and chain PRs
with `chained-pr` past the review budget. Pitch replies at `team.mentorship`:
`mentor` explains why, `expert` stays terse.

## Memory and roadmap hand-off

After `ospec close`, and after the delivery the user asks for, follow
`references/memory-loop.md`: save the `records` of `close` when memory tools
exist, and propose the next roadmap item in any case. Before a roadmap item,
run `ospec next`; ask the `execution_mode` it or `close` returns as its `how`
says.
