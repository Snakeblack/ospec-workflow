# roadmap-rethinking-practices-v2

## Intent and acceptance

Llevar al roadmap los puntos del artículo «Rethinking Claude Code best practices», las fricciones del flujo IDD del 2026-12-18 y los pendientes de E1.158/E1.159, con un análisis fechado

Acceptance: docs/roadmaps/harness-evolution.md tiene E1.160 a E1.165 y E3.10 con su sitio en el orden ▶, las notas en E4.18, E1.28, E4.19, E5.17 y E1.30, y las fricciones colocadas; docs/analysis/2026-12-18-rethinking-claude-code-best-practices.md recoge el contraste con su evidencia

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T23:58:40.904Z):

> https://claude.dev/blog/rethinking-claude-code-best-practices/ debemos aprender de esto y aplicarlo al harness (rehecho tras abandonar roadmap-rethinking-practices; continua)

Answer 1 — open-facts, user-dialog, 2026-12-19T00:00:14.129Z:

> ¿Cómo entran al roadmap las fricciones del flujo IDD del 2026-12-18 (una pregunta por categoría, carpeta vacía tras un record intent rechazado, idd-explorer con una URL, partir planes grandes antes de construir, effort max solo por tamaño, tests del mod fuera de check.js) y los pendientes de E1.159 (una vez por carga del mod, ospec next extra, el guard bloquea el texto --source user-dialog)? → Por tamaño: los defectos pequeños en un ítem agrupado y el resto un ítem cada uno: como idd-friction-fixes, cada sesión queda acotada y lo grande no se mezcla
> ¿Dónde van esas fricciones en el orden ▶? → Detrás de a y b (cli-owned-shell-guard y auto-claude-guard-check), antes del resto del bloque C: las paga cada cambio

Answer 2 — user-decision, user-dialog, 2026-12-19T00:10:10.468Z:

> ¿Qué hacemos con E1.170, la fricción «effort max solo por tamaño»? El código ya da max solo a un cambio high y large (idd-contract.js:174); el worker la escribió al revés, como effort-max-by-risk → 1=Quitar E1.170: el código ya hace max solo por tamaño y E1.169 parte los planes grandes antes de construir, así que un cambio partido no llega a max
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/analysis/2026-12-18-rethinking-claude-code-best-practices.md`, `docs/roadmaps/harness-evolution.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Numeración desde E1.160: E1.158 y E1.159 ya son gate-dialog-options y gate-options-followups
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-19T00:08:04.050Z)
- ev-2: check-run for checks-pass (2026-12-19T00:12:28.090Z)
- ev-3: living-doc-current for living-doc (2026-12-19T00:12:28.183Z)
<!-- ospec:evidence:end -->
