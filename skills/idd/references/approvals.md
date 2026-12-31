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

With `ospec-workflow-mod` loaded in a session with a surface to ask on, the
gate `ospec next` puts first on the change one of your `ospec` calls names
with `--change` is asked in Claude Code's own dialog, before you read its
result, once while it stays open: also one open when the session started. When the user answers
it, the mod records the answer with `--source user-dialog` and the result
tells you so: the gate is resolved, the turn fence keeps the source, and
`ospec next` gives the next step. The dialog shows each question of
`open-facts` and `user-decision` with its options, and an approval with its
question, what it approves and two options that say what each means: only the
first approves it. A question without options opens no dialog, and the result
tells you to give them; once they have them, the dialog asks them. When the
gate stays open (the user closed the dialog, did not approve it, or ospec
refused the answer), end your turn with its questions as usual; when the user
did not approve it, the result gives you their answer to take up in the chat,
and when ospec refused a bare yes or no, their answers and the questions it
names: ask again only those.
The ambiguous intent and the retractions always take the user's answer in
text.

The CLI requires the mod's mark and a signed answer bound to the project,
current state, gate and displayed questions. Pairing requires an isolated
Linux host and confirmation outside the agent. Never install a key for the
user. With an older mod, no protected session key or invalid proof, leave the
gate for chat. The guard denies setting either the dialog or conductor mark.

## Options and delegated answers

For each question on either command below add `--compare '<key>=<JSON>'`
(same key as its options), or `--compare '<JSON>'` for `user-decision`.
Use the literal `preference` instead of JSON only for a simple nontechnical
preference. Use `permission` for consent on `user-decision`. Never delegate
consent. Fixed approvals take neither flag.

For technical choices, including in auto, investigate before recommending.
Write one JSON object in the user's language with these fields.

- `goal`, `criteria` (at least two distinct measures tied to that goal).
  For Spanish field headings include `"language":"es"`.
- `rows` in option order. Each has the exact `label`, distinct `method`,
  `results` (one per criterion in order), `cost`, `source` (path and line,
  versioned contract or probe), `observed` and `verified: true`. Check each
  method where it will run. Exclude infeasible proposals and explain why.
- `robust` names the resilient or combined option by label. Offer three or
  four different approaches. With only two viable choices also supply
  `binary` explaining why a third approach or combination cannot work.
- `wins` explains why the first beats the others, `uncertainty` names limits
  and `reconsider` states what finding would change the ranking. Use short
  self-contained phrases. If the winner changes, include new observations
  and a `revision` explaining the correction. A request to explain adds no
  evidence. Walk through the same trade-offs in simpler terms.

Present the recommendation and the deciding trade-off first. Compare
the alternatives in a short table in the user's language. Explain what
you checked, what remains uncertain and when you would change course.
Do not paste JSON or a list of unlabeled fields into chat.

For example, compare verified delivery and recovery. Skipping and warning
both lose late confirmations. Check whether events can be buffered and
correlated. A client's job.list alone proves nothing about plugin access.
The CLI checks structure. You must check the facts. Give the user the
essential comparison even when a native picker has limited space.

Give each question you ask its options when you ask it: 2 to 4, one line each
as `"<label>: <why>"`, the one you recommend first. An open fact takes them on
`record intent` (`--option <n>="<label>: <why>"`, or `--option
<category>=...` for a feature, indexed as `inputs.1`, `inputs.2` when the
category repeats, see `open-facts.md`), and your own question on `record gate --gate
user-decision --open --reason "<question>" --option "<label>: <why>"`. The
same command given again replaces them while the gate waits. `next` lists
them in `pending_decision.options`; ask each question with them in the user's
language, the first marked as the recommended one, each with its why, so the
chat, the dialog of the mod and an automatic run offer the same.

Record the option the user chose as `<question> → <label>: <why>`, or their
own words. A bare yes or no answers none of the options, and the CLI refuses
it with `bare-yes-no`: ask again with the options.

Inside an automatic run, after your turn ends, the conductor answers
`open-facts` with `--source delegated` and `OSPEC_AUTO_RUN=<run>`: the CLI
writes the answer from the recommended option of each question, and refuses it
with `delegation-refused` on any other gate, a retraction or the ambiguous
intent, when a question has no options, and before a turn ends. An
`open-facts` without options first gets one turn to give them, as `next`
says. `status` and `close` list each delegated answer with its run.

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

{{idd-native-answers}}
## Native gate questions

Only the interactive main thread may use the selector for `open-facts` and
`user-decision` with options. Keep approvals, all other gates and
retractions in chat. Leave automatic runs to the conductor.

1. Open the gate first. Present every question of `pending_decision` together
   with its options as `ospec next` gives them, including each reason. If
   the mode or schema cannot present them all, use chat. End your turn
   with the questions and wait. Do no work the gate decides.
2. An async call returns before the user replies. Only a later explicit
   user message submitting a choice or free text for each question counts.
   The first option counts only if explicitly submitted. Silence, timeout,
   dismissal, missing answers and defaults leave the gate open. If submission
   is uncertain, ask in chat even if the tool returned a value. Ask again
   only about the missing or unclear answers. Never resolve a partial set.
3. Before recording, rerun `ospec next --change <id> --json`. Match the same
   change, open gate, questions and ordered options including reasons.
   Discard stale replies. If anything changed, follow the current step.
4. Declare `user` only for a direct reply in this session. A relayed answer
   stays `user-unverified`. A tool result alone proves no authorship.
   Never claim `user-dialog` or `delegated`. If an answer arrives before
   the turn ends, ask for confirmation in chat at turn end. Never carry it
   over as a later reply.

{{/idd-native-answers}}
## The turn fence

The end-of-turn hook of each host counts the turns that ended in
`.ospec/turns`, and a gate keeps the count of its opening. An answer recorded
with `--source user` before another turn ended is kept as `user-unverified`,
with the source you declared and the reason, and `record gate` and `close`
warn about it; nothing blocks. So open the gate before you ask (`record
intent`, `record impact`, `record gate --open` or `ospec check` opens it), end
your turn with its questions, and record the answer in the turn that brings
it: an answer the user gave before the gate was open is recorded in the turn
that opens it, so it is kept `user-unverified`. A question tool can answer
inside the turn, and the CLI cannot tell its answer from one you wrote.
A gate opened before the first turn end of a repository counts from 0, so a
later `user` answer keeps its source. Without a count at the answer (no hook in this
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
