# estabilizar-lock-windows

## Intent and acceptance

Evitar que un EPERM transitorio al inspeccionar el lock en Windows haga fallar la mutacion del estado

Acceptance: withFileLock tolera un EPERM/EACCES transitorio de fs.stat al reclamar un lock en Windows, y la prueba de los dos procesos y la bateria completa pasan sin reintentos forzados

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-23T15:39:41.454Z):

> lo que no quiero es que haga más de una sola ejecución (no de manera forzada) si no que funcione bien, sin fricciones, sin errores, como debe ser
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/lib/ospec-state.js`, `scripts/lib/ospec-state.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- reclaimStaleLock trata un EPERM/EACCES transitorio de fs.stat en Windows como contencion y deja que withFileLock reintente, sin cambiar el formato del lock
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-23T15:41:52.409Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-23T15:42:15.519Z)
- ev-3: check-run for checks-pass (2026-12-23T16:05:26.968Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-23T16:05:26.968Z)
- ev-5: living-doc-current for living-doc (2026-12-23T16:05:30.978Z)
<!-- ospec:evidence:end -->
