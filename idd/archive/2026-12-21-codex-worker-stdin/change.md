# codex-worker-stdin

## Intent and acceptance

E1.204. Recuperar la delegación de idd-worker en Codex Linux cuando la entrada por socket no entrega EOF.

Acceptance: Con el runtime, permisos, red y plazos actuales, hash-object --stdin-paths y check-attr --stdin terminan con el resultado esperado. La sonda bloqueada impide lanzar y deja la tarea en la sesión principal. Contrastar una delegación real con IDD y documentarla aparte de las simulaciones.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T11:30:45.173Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T11:37:55.559Z:

> ¿Qué vía de entrada debe usar Git en Linux y cómo actuar si no está disponible? → A. Descriptor de archivo temporal privado y desvinculado antes de ejecutar Git: garantiza EOF y evita dejar rutas accesibles durante la ejecución. Si falla la preparación, detener la sonda o devolver el error de Git sin reintentar por socket.

Answer 2 — user-decision, user, 2026-12-21T11:45:48.418Z:

> La batería falló porque K1 no reconoce el nuevo módulo scripts/lib/git-stdin.js. ¿Cómo integramos la función y repetimos la verificación? → A. Registrar únicamente scripts/lib/git-stdin.js en SUCCESSOR_K2_EXACT: sigue el precedente de idd-workspace.js y conserva el inventario congelado de K1.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/gitattributes-fixtures.test.js`, `scripts/lib/git-stdin.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/idd-workspace.test.js`, `scripts/lib/k1-scope-guard.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Registrar solo scripts/lib/git-stdin.js como sucesor K2 junto a idd-workspace.js, sin ampliar prefijos ni modificar el inventario congelado de K1.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T11:40:59.419Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-21T11:44:43.045Z)
- ev-3: check-run for checks-pass (2026-12-21T11:48:29.687Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-21T11:48:29.687Z)
- ev-5: living-doc-current for living-doc (2026-12-21T11:48:49.720Z)
<!-- ospec:evidence:end -->

**Comprobación en Linux**

El descriptor privado se desvincula antes de escribir las rutas. La sonda usa escritura síncrona porque la salida asíncrona llegó vacía con código 0. Conserva los plazos de 3 y 10 segundos.

En el repositorio temporal linux-sum el worker devolvió built e IDD indicó close con dos evidencias. La sesión principal comprobó por separado la base y el resultado (−1 frente a 5 y después 1/1) porque IDD no pudo montar la base ni contar las pruebas de ese ejemplo. La prueba simulada cubre el bloqueo previo al arranque. La contraprueba de E1.204 se ejecutó en la base fa27cd24.
