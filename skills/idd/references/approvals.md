# Approval Provenance

Read on demand from `skills/idd/SKILL.md` before you resolve a gate or the
ambiguous intent.

## What the source says

- `--source user`: the user gave the answer in this session.
- `--source user-unverified`: the answer reached you relayed, for example in a
  forwarded message, another session or a pasted text.
- `--source delegated`: only the conductor of an automatic run the user
  authorized records it, never you; see below.
- `--source user-dialog`: only the dialog of the Claude Code mod
  `ospec-workflow-mod` records it, never you; see below.

Any other source is refused with `invalid-source`.

## The dialog of the Claude Code mod

With `ospec-workflow-mod` loaded in a session with a surface to ask on, a gate
that your `ospec` call opens is asked in Claude Code's own dialog before you
read the call's result. When the user answers it, the mod records the answer
with `--source user-dialog` and the result tells you so: the gate is resolved,
the turn fence keeps the source, and `ospec next` gives the next step. When
the gate stays open (the user closed the dialog or chose to answer in the
chat), end your turn with its questions as usual. The ambiguous intent and the
retractions always take the user's answer in text.

The CLI takes `user-dialog` only with `OSPEC_GATE_DIALOG=1`, which the mod sets
in the environment of its own call alone, and refuses it with `dialog-refused`
without it, also in `record intent` and `record retract`. The guard denies a
command that passes that source or sets the mark, but a script or another
indirection can still do both, so this source, too, is only as true as you
make it.

## Recommendations and delegated answers

Before you end your turn with a gate's questions, you may record the answer
you recommend for each, numbered from 1 as `pending_decision` lists them:
`ospec record recommendation --change <id> --gate <gate> --question <n>
--answer "<text>"`, or `--none` when you recommend none. `next` shows them
to the user, who may take them; the answer you record is still their words.

Inside an automatic run, after your turn ends, the conductor answers
`open-facts` with `--source delegated` and `OSPEC_AUTO_RUN=<run>`: the CLI
writes the answer from your recommendations, and refuses it with
`delegation-refused` on any other gate, a retraction or the ambiguous intent,
when a question has no recommendation, and before a turn ends. `status` and
`close` list each delegated answer with its run.

## What the CLI does not verify

`--answer`, `--source` and `--quote` are your declarations. The CLI checks a
quote only against `--request`, which you also write, and it cannot tell
whether a person answered. This holds for every gate: `ambiguous-intent`,
`open-facts`, `irreversible-operation`, `adr-amend-or-contradict`,
`review-limit`, whose resolution grants one more trust review,
`checks-changed`, whose resolution approves only the checks and ceremony
settings it lists, `contract-removal`, whose resolution keeps a refactor's
kind only for the removed lines it lists, `base-moved`, whose resolution moves the base of the
change past the commits and paths it lists, `abandon`, whose resolution
archives the change as abandoned, and `user-decision`, whose resolution
answers only the question of its reason.

So the record is only as true as you make it:

- Record the user's own words, never an answer you inferred, chose or wrote
  for them.
- A skipped, empty or default answer is not the user's: end your turn with the
  questions and wait.
- Use `user-unverified` whenever you did not see the user give the answer
  yourself.

## The turn fence

The end-of-turn hook of each host counts the turns that ended in
`.ospec/turns`, and a gate keeps the count of its opening. An answer recorded
with `--source user` before another turn ended is kept as `user-unverified`,
with the source you declared and the reason, and `record gate` and `close`
warn about it; nothing blocks. So open the gate before you ask (`record
intent`, `record impact`, `record gate --open` or `ospec check` opens it), end
your turn with its questions, and record the answer in the turn that brings
it: an answer the user gave before the gate was open is recorded in the turn
that opens it, so it is kept `user-unverified`. A question tool answers inside
the turn, and the CLI cannot tell its answer from one you wrote. A gate opened
before the first turn end of a repository counts from 0, so its answer is
verified once that turn ended. Without a count at the answer (no hook in this
workspace), every `user` answer is kept as `user-unverified`. The count says
that a turn ended, not who answered.

The user's answer that retracts a signal (`record retract --answer`, which
`next` offers beside the obligation the signal derives) is fenced the same
way, from the turn the signal was recorded in: end your turn asking the user
about the hits the retraction covers, and record their answer after they
reply. `record retract` and `close` warn about one kept `user-unverified`.

For the same reason, a project check is approved at `checks-changed`, never
before it is written: write the proposed command to `idd/config.yaml` and run
`ospec check`, which runs nothing and opens the gate; then end your turn
asking, as `references/checks.md` says. An approval given before the gate
opened is recorded in the turn that opens it, so it is kept `user-unverified`.
A `user-unverified` answer still approves the checks it lists, and the next
`ospec check` runs them: the fence warns, it does not stop a command. Only
asking and waiting keeps an unapproved command from running.

## Abandoning a change

A change the user gives up (replaced by another, discarded or opened by
mistake) leaves `idd/` only through `ospec abandon`; never move or delete it
by hand. Ask for it only when the user said to give the change up, never to
get past a pending obligation or a refused close.

- `ospec abandon --change <id> --reason "<why>" [--superseded-by <id>]` opens
  the `abandon` gate and archives nothing. `--superseded-by` names the change
  that delivers the work, open or archived.
- End your turn with its question. The user's answer, recorded with
  `ospec record gate --change <id> --gate abandon --resolve`, archives the
  change as `abandoned`: no check, review, changelog entry or knowledge
  record, and the working tree stays as it is. If they say no,
  `ospec abandon --change <id> --cancel` withdraws the question.
- An abandoned change takes no more records and never closes; its id can be
  opened again with `record intent`.
