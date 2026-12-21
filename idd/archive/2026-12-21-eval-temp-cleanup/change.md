# eval-temp-cleanup

## Intent and acceptance

Evitar que las pruebas del banco y de calidad acumulen directorios temporales y agoten la cuota de /tmp.

Acceptance: Cada archivo de pruebas de scripts/evals/bench y quality limpia los directorios que crea al terminar, incluso con una aserción fallida. No borra rutas previas ni ajenas. Comprobar la regresión en una raíz aislada con un testigo y verificar el conjunto de pruebas. No tocar las ejecuciones reales del banco ni limpiar históricos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T20:22:14.082Z):

> ok haz lo recomendado

Answer 1 — user-decision, user, 2026-12-21T20:35:28.373Z:

> La verificación en el host registró 39 fallos y errores de cuota en /tmp (EDQUOT). AGENTS.md requiere parar ante un check fallido. ¿Cómo seguimos? → Repetir con TMPDIR aislado en el disco de /home: evita la cuota de /tmp sin borrar históricos y permite continuar la entrega si pasa
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/evals/bench/arms.test.js`, `scripts/evals/bench/bench.test.js`, `scripts/evals/bench/browser.test.js`, `scripts/evals/bench/checkpoint.test.js`, `scripts/evals/bench/checks-greenfield.test.js`, `scripts/evals/bench/checks-knowledge.test.js`, `scripts/evals/bench/checks.test.js`, `scripts/evals/bench/driver.test.js`, `scripts/evals/bench/hosts/agy.test.js`, `scripts/evals/bench/hosts/claude.test.js`, `scripts/evals/bench/hosts/cursor-persona.test.js`, `scripts/evals/bench/hosts/engram.test.js`, `scripts/evals/bench/hosts/gentle-ai.test.js`, `scripts/evals/bench/scenarios.test.js`, `scripts/evals/quality/quality.test.js`, `scripts/evals/test-temp.js`, `scripts/evals/test-temp.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Registrar al crear cada directorio su limpieza mediante node:test en un helper de pruebas compartido. Usar solo la ruta devuelta por mkdtempSync, sin barridos ni limpieza retroactiva. Aislar el repro en un proceso hijo y respetar los temporales de otros procesos.
- Las suites de cli-local y adjuntos crean temporales propios. Pasar una raíz temporal gestionada a los procesos de comprobación de esas pruebas mediante la opción spawn de runChecks, sin cambiar el entorno global, los escenarios ni el banco real. Guardar también las transcripciones de agy en el directorio de su prueba.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T20:25:38.526Z)
- ev-2: check-run for checks-pass (2026-12-21T20:38:01.221Z)
- ev-3: living-doc-current for living-doc (2026-12-21T20:38:01.352Z)
<!-- ospec:evidence:end -->
