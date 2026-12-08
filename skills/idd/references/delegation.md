# Delegated Build

Read on demand from `skills/idd/SKILL.md` when `next` returns `delegation`.
The CLI decides it from `delegation` in `idd/config.yaml` and the state of
the change: never delegate without the block, and never ask the user whether
to. If you are the worker it names, build where you are and hand nothing on.

## Hand over

Launch the agent `delegation.agent` names, which the host may list with the
plugin's prefix, with the change id as the whole task: `Build the IDD change
<id>`. Add nothing the state already holds: the worker runs `ospec next` and
reads `idd/<id>/change.md`, where the request, the user's answers, the plan
and the decisions are. Give it no model unless the user asked for one: its
definition sets it, the session's by default. On a host without subagents, or
when the agent cannot be launched, build in the main session as rule 5 says.

## What stays with you

The intent and its open facts (rules 1 to 4), every gate and the user's
answers, the `trust-review` obligation, `ospec close`, the delivery and the
memory hand-off. The worker never asks the user, resolves a gate, reviews,
closes, commits or pushes. Do not edit the files of the change while it runs.

## Read the return

The worker returns `status` (`built`, `gate`, `review` or `stuck`), its last
`next_step`, the files it touched and the risks. Trust none of it as
evidence: run `ospec next --change <id>` and act on what it says. The
evidence, the pending obligations and the question of an open gate come from
the state, never from the worker's summary. Tell the user the risks it names.

- `resolve-gate`: ask the user as Gates says and resolve it.
- `trust-review`: run the review yourself, as rule 5 says.
- `close`, or `living-doc` with `ospec close` as its command: rule 8.

Hand the build back only when `next` returns `delegation` again. Resume the
same worker where the host can continue a subagent, so it keeps what it read;
elsewhere launch a new one with the change id, since the state on disk is all
it needs.

## A worker that does not finish

A return of `stuck`, or one that leaves a buildable obligation pending with
no gate open, gets one more hand-over, with the failing check and what the
worker tried, as its return names them, added to the task. If that one does
not finish either, build the rest in the main session and tell the user the
worker stopped twice and on what.
