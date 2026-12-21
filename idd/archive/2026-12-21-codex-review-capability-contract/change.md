# codex-review-capability-contract

## Intent and acceptance

Vincular las comprobaciones de confianza de Codex con sus referencias y obligaciones pendientes

Acceptance: En ambas instalaciones de Codex los dos revisores distinguen lectura de rutas y cobertura efectiva. Una revisión parcial indica el límite, lo comprobado con referencias y lo pendiente sin aprobar. La completa conserva el contrato. Se mantienen el alcance, los criterios e identificadores congelados y los demás destinos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T05:56:09.517Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T06:06:13.771Z:

> ¿Qué referencia debe acompañar a cada comprobación verificada en el informe parcial de Codex? → Archivo y línea o evidencia aportada identificable: permite citar también una aserción o un resultado concreto recibido por el revisor
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `docs/roadmaps/harness-evolution.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/target-profiles/codex.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Cada comprobación verificada en un informe parcial cita archivo y línea o evidencia aportada identificable, como una aserción o un resultado concreto. La lectura de rutas y la lista de requisitos no sustituyen el juicio independiente sobre todas las obligaciones.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-21T06:10:04.415Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-21T06:10:04.415Z)
- ev-3: living-doc-current for living-doc (2026-12-21T06:10:04.567Z)
<!-- ospec:evidence:end -->
