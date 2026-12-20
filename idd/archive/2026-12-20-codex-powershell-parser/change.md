# codex-powershell-parser

## Intent and acceptance

Ejecutar en serie la prueba del marketplace de Codex que inicia PowerShell con un plazo de 30 segundos

Acceptance: El archivo codex-marketplace.test.js se ejecuta una vez en la fase en serie y nunca en paralelo en el reparto de cuatro tareas de Windows. Mantener el plazo, las 12 comprobaciones y la ejecución de SessionStart.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T02:09:03.996Z):

> si claro
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/check.js`, `scripts/check.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Añadir el archivo al final de SERIAL_TESTS para conservar el reparto de los demás archivos y ampliar la prueba de reparto de pre-tool-use-auto sin cambiar los plazos ni reintentar.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T02:10:15.065Z)
- ev-2: check-run for checks-pass (2026-12-20T02:13:46.928Z)
- ev-3: living-doc-current for living-doc (2026-12-20T02:13:47.020Z)
<!-- ospec:evidence:end -->
