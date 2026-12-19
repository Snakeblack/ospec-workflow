# Feature Open Facts

Read on demand from `skills/idd/SKILL.md` when rule 2 opens a `feature`. A
feature declares fact categories instead of a plain list of questions, so the
user sees the plan of a risky change before it is built.

## The categories

- `inputs`: inputs and limits.
- `uniqueness`: uniqueness and normalization.
- `persistence`: persistence and corrupt data.
- `copy`: visible text.
- `url-state`: state in the URL.
- `accessibility`: accessibility.
- `errors`: errors.

In a project with code, the files of the change decide: one that touches no UI
file (`.html`, `.css`, `.scss`, `.jsx`, `.tsx`, `.vue`, `.svelte`, `.astro`, a
server template such as `.cshtml`, `.erb` or `.jinja`, and the like) leaves out
`url-state` and `accessibility`. A project without code, or
with only UI files, covers all seven. Before the first `record intent`, `ospec
next` prints the template, one `--open-fact <category>:"<question>"` per
category: fill it in, and add the two it leaves out when a `--path` is a UI
file. If a UI file joins the plan or the diff later, `ospec check` and `ospec
close` refuse until you run the `record intent` of the refusal, which adds
those two and keeps the rest.

## How each one is covered

Record the intent with `--request "<the user's words>"` and cover every
category once, with one of:

- `--open-fact <category>:"<question>"`: a concrete question for the user;
  one that only names the category is refused. Give it 2 to 4 options,
  `--option <category>="<label>: <why>"` each, the one you recommend first
  (`references/approvals.md`).
- `--cite <category>=<path:line>`: a line that exists and holds a letter or a
  digit, and that settles the behavior. It never names a manifest or a
  lockfile. Outside the documentation, it names a file the plan declares
  (`--path` on the same `record intent`, or `ospec signals --path`) or the
  diff touches: `record intent` refuses it otherwise, and so does `ospec
  check`. The cite keeps a fingerprint of its line, and `ospec check` warns
  once that line no longer reads as recorded: check that the code still
  settles the category, and ask the user if it does not.
- `--quote <category>="<fragment>"`: a literal fragment of `--request`, at
  least 12 characters long.

No two categories share a cite or a quote. A refusal prints the full command:
fix what it names and record again. A quote proves only that `--request` holds
it, and you write `--request`: quote the user's words, never your own summary
(`references/approvals.md`).

With `public-contract`, `persistent-data` or `security-boundary` among the
signals, from the plan of the same `record intent` or a raised kind, at least
one category is a question, whichever it is; without them, cites and quotes
may cover every category. When one of those signals joins later (`ospec
signals`, `record signal` or the diff in `ospec check`), `next` returns
`ask-open-facts` and `ospec close` refuses with `facts-unasked`: run the
`record intent` of `next` with the cite of at least one category turned into
an `--open-fact`, keeping the other cites and the same summary, acceptance and
request. Those signals make the change's risk level `high`; for a risk no
signal shows, raise it with `ospec record risk --change <id> --level high
--reason "<why>"`, which owes the same question. The level never goes down.

The questions open the `open-facts` gate: ask all of them at once, each with
its options, before editing anything.
