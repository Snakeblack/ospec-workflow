# worker-edit-surface

## Intent and acceptance

Delimitar por unidad los archivos que puede modificar el trabajador de IDD

Acceptance: En los siete hosts el CLI indica las rutas permitidas por unidad y detecta al regreso del trabajador cualquier edición fuera de ellas sin atribuirle cambios previos ni borrar trabajo.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T20:46:05.374Z):

> continua

Answer 1 — open-facts, user, 2026-12-22T20:51:24.436Z:

> ¿Cómo asignar archivos a cada unidad cuando hay varias y el plan solo indica la cantidad? → Reparto explícito: el hilo principal agrupa código y pruebas antes de delegar y el CLI valida el reparto.
> ¿Cómo conservar el punto de partida y las rutas autorizadas si se interrumpe la sesión? → Guardar por unidad: registrar la referencia inicial y los permisos para comprobarlos al reanudar.
> ¿Qué hacer si el trabajador modifica un archivo fuera de su unidad? → Bloquear: listar las rutas y exigir resolución antes de continuar sin revertir archivos.

Answer 2 — user-decision, user, 2026-12-22T21:00:49.244Z:

> Conservar el formato: colocar las instrucciones de inicio y retorno antes del tramo protegido, mantener la prueba existente y repetir la verificación.

Answer 3 — user-decision, user, 2026-12-22T21:10:25.867Z:

> Compactar el agente: conservar las reglas dentro del presupuesto, documentar los tres errores, corregir el enlace Siguiente y verificar compatibilidad y batería completa.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/idd-worker.agent.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-refusals.js`, `scripts/lib/idd-workspace.js`, `scripts/ospec.js`, `scripts/ospec.lifecycle.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Congelar en el estado del cambio las rutas de la unidad y el árbol Git inmediatamente anterior a cada encargo. Comparar ambos extremos de cada traslado y rechazar un retorno fuera del límite sin modificar los archivos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-22T21:03:35.045Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-22T21:11:59.209Z)
- ev-3: check-run for checks-pass (2026-12-22T21:15:35.829Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-22T21:15:35.829Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-22T21:15:35.829Z)
- ev-6: living-doc-current for living-doc (2026-12-22T21:15:51.577Z)
<!-- ospec:evidence:end -->
