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
category with one of the following forms.

- `--open-fact <category>:"<question>"` asks a concrete question. Repeat it
  for each distinct question in that category. A category name alone is refused.
- `--cite <category>=fact:<id>` reuses a direct answer. Before asking, run
  `ospec next --path <file>` for the expected files (repeat `--path`). Read
  the question and answer in `project_facts`. Cite one only if it settles the
  whole category for this request. Declare the paths on `record intent`.
  The CLI checks the category, shared component and archived answer. A fact
  never grants approval. Ask if answers conflict or leave a choice open.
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

Add scope questions with `--open-fact "Include draft pages?"`. Use
`--open-fact scope:"Exports: include CSV?"` when the text contains a colon.
Scope is optional, takes questions only and never replaces a required category
or the question owed for high risk. Keep question texts distinct across the
batch. Use either questions or a single citation in each category.

Give each question 2 to 4 options on `ospec record intent`, recommended first
(`references/approvals.md`). Use `--option <category>="<label>: <why>"` for one
question. When a category repeats, number its keys from 1 in declaration
order. For example, two input questions and a scope question take
`--option inputs.1=...`, `--option inputs.2=...` and `--option scope=...`.
`ospec next` prints the keys for any missing options.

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

## Keeping answers available

For several answers record one `<exact question> → <answer>` per line.
`ospec close` indexes identifiable category answers from `user` and
`user-dialog` in `idd/facts.yaml` when a v2 component matches. Scope,
delegated and unverified answers stay in the change. Never edit the index.

Retire an obsolete answer with `ospec facts retire <id> --reason "<why>"`.
The entry and reason remain on disk. If `check` or `close` reports
`cite-unresolved`, repeat `record intent` replacing only the invalid citation
with a valid citation, quote or question. Ask any new questions through
`open-facts` and run the checks again.
