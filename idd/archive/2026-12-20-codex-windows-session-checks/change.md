# codex-windows-session-checks

## Intent and acceptance

Estabilizar en Windows la prueba del hook Stop y la retirada del plugin del perfil temporal de Codex

Acceptance: codex-plugin-runtime.test.js corre una sola vez en serie entre cuatro tareas. En el smoke, solo en Windows ante failed to detach plugin cache entry con os error 5 y tras verificar que la misma versión sigue instalada y activa, se permite una segunda retirada. Fallar ante estado inconsistente, error persistente o distinto. Mantener comprobaciones finales de retirada y archivos del usuario.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T02:37:13.575Z):

> si
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/check.js`, `scripts/check.test.js`, `scripts/configure/codex-marketplace-smoke.js`, `scripts/configure/codex-plugin-runtime.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar E1.30 al final de SERIAL_TESTS y ampliar el caso de reparto existente. No cambiar el plazo ni reintentar el hook. En la prueba de instalación aislar la recuperación de la retirada en una función comprobable con dobles. Una sola segunda llamada a remove tras releer el inventario exacto, solo si stderr identifica el error 5 de separación de la caché en Windows. Probar también el rechazo de fallos persistentes, ajenos y estados cambiados. Conservar todas las aserciones y no cambiar el instalador real.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T02:38:59.009Z)
- ev-2: check-run for checks-pass (2026-12-20T02:42:43.246Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T02:42:43.246Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-20T02:42:56.222Z)
- ev-5: living-doc-current for living-doc (2026-12-20T02:42:56.534Z)
<!-- ospec:evidence:end -->
