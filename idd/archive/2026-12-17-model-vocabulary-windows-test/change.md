# model-vocabulary-windows-test

## Intent and acceptance

corregir el test de la lista de modelos que falla en windows

Acceptance: el test «the list command runs the binary found on the PATH, within its time limit» pasa en Linux y en Windows (ruta temporal con letra de unidad), sin cambiar el producto

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T15:59:52.165Z):

> Haz un cambio IDD de tipo bug con id model-vocabulary-windows-test que corrige un test de E1.156 que falla en Windows. El test «the list command runs the binary found on the PATH, within its time limit» (scripts/lib/model-vocabulary.test.js:111) pasa platform: linux con una ruta temporal real; en Windows la letra de unidad rompe la ruta. Corrige el test para que valga en todas las plataformas, sin cambiar el producto salvo defecto real; revisa el mismo patrón en los tests de d2a91d0 y 2f9233f.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/lib/model-vocabulary.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El test pasa process.platform en vez de "linux" en sus dos llamadas; findExecutable no cambia (en win32 ya separa por ';' y prueba el nombre sin extensión). Los demás tests de d2a91d0 y 2f9233f con plataforma fija son solo POSIX, usan win32 (la ruta de /tmp no lleva ';') o no pasan PATH.
- La reproducción en Linux simula Windows: TEMP=/tmp/ospec-drive:tmp node --require /tmp/ospec-win-sim/win32.js --test-name-pattern "within its time limit" scripts/lib/model-vocabulary.test.js (el preload, fuera del repo, fija process.platform a win32; el ':' de TEMP hace de letra de unidad). Falla hoy con el mismo error del CI.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-17T16:01:02.632Z)
- ev-2: check-run for checks-pass (2026-12-17T16:03:09.580Z)
- ev-3: living-doc-current for living-doc (2026-12-17T16:03:30.820Z)
<!-- ospec:evidence:end -->
