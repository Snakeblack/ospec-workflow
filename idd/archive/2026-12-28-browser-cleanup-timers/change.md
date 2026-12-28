# browser-cleanup-timers

## Intent and acceptance

Cancelar temporizadores pendientes al cerrar el navegador del bench

Acceptance: Cada espera libera su temporizador al resolver o rechazar y conserva los plazos, errores y perfiles por caso.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T01:33:49.689Z):

> Limpiar los temporizadores al resolver o rechazar preservando plazos efectivos, diagnósticos, perfiles y aislamiento por caso. Regresión roja y verde determinista sin dormir ni relajar límites.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/evals/bench/browser.js`, `scripts/evals/bench/browser.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Limitar la unidad a 190 líneas revisables incluido change.md. Usar TMPDIR=/var/tmp y bin/ospec del repositorio. Mantener la fase secuencial y las exclusiones Git globales. La sesión conductora mide ambas suites y cierra.
- Conservar las tres carreras de cierre y cancelar cada temporizador en finally. Probarlas con reloj manual y dobles locales, sin Chromium ni esperas reales.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T01:37:47.523Z)
- ev-2: check-run for checks-pass (2026-12-28T01:40:33.459Z)
- ev-3: living-doc-current for living-doc (2026-12-28T01:40:54.880Z)
<!-- ospec:evidence:end -->

### Medición local

Una ejecución por archivo y versión en Linux con Node 26.15.1 y Chrome, desde 27a27d2d.
Con `node --test`, checks-greenfield.test.js pasó de 54,839 a 5,236 s (5 casos)
y browser.test.js de 5,471 a 0,573 s (9 y 14 casos). Todos pasaron.
En todo-spa, tras newPage y open habían pasado 151 ms antes del cambio y 149 ms después.
Al terminar close (167 y 168 ms) quedaban dos Timeout antes y ninguno después.
beforeExit llegó a los 5155 y 168 ms. Estas muestras no estiman el ahorro en CI ni en la batería completa.
