# codex-role-result-validation

## Intent and acceptance

E1.201 · Validar los resultados de los roles de Codex antes de ofrecerlos como evidencia

Acceptance: En Marketplace distinguir salida vacía, malformada y revisión parcial incluso con código 0, separando diagnósticos y entregando intacta una revisión completa sin hallazgos. Distinguir fallos previos y posteriores al lanzamiento, sin repetir roles. Documentar los límites nativos y verificar los siete destinos sin ampliar el contexto permanente.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T05:12:05.692Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T05:12:46.785Z:

> ¿Qué formato debe aceptar el lanzador para los informes de texto de idd-explorer e idd-worker? → Campos obligatorios con formato flexible: aceptar listas, Markdown y espaciado variable si se reconocen los campos y el kind o status permitido.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/analysis/2026-12-20-resiliencia-del-harness.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Retener stdout hasta comprobar la terminación, la instalación y la forma de la respuesta. Conservar los bytes válidos y reservar a IDD la identidad, cobertura y aprobación. Aceptar Markdown en los campos obligatorios del explorador y el worker.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T05:14:54.100Z)
- ev-2: check-run for checks-pass (2026-12-21T05:18:55.116Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-21T05:18:55.116Z)
- ev-4: living-doc-current for living-doc (2026-12-21T05:18:55.268Z)
<!-- ospec:evidence:end -->
