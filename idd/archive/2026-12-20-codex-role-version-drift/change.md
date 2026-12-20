# codex-role-version-drift

## Intent and acceptance

Detectar la pérdida de la versión de Marketplace durante una delegación de Codex (F33)

Acceptance: Si desaparece la instalación inicial mientras el rol se ejecuta y el proceso devuelve éxito, el lanzador identifica la pérdida y explica cómo retomar el trabajo. Una instalación estable conserva el resultado normal.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T17:36:59.435Z):

> continua

Answer 1 — open-facts, user, 2026-12-20T17:38:57.391Z:

> ¿Cómo debe tratar el lanzador un resultado exitoso si al terminar ya no existe la versión inicial del plugin? → Bloquear el resultado: devolver error, indicar que se abra una sesión nueva y se compruebe el estado antes de continuar, sin repetir automáticamente el rol.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Comprobar al terminar si sigue disponible la instalación inicial. Conservar los errores del proceso y rechazar un éxito si se perdió esa versión, sin relanzar el rol.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T17:40:12.366Z)
- ev-2: check-run for checks-pass (2026-12-20T17:42:51.055Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T17:42:51.055Z)
- ev-4: living-doc-current for living-doc (2026-12-20T17:42:51.196Z)
<!-- ospec:evidence:end -->
