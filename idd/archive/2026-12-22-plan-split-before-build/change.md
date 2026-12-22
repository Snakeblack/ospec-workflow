# plan-split-before-build

## Intent and acceptance

Proponer en next una cadena de cambios antes de construir un plan que supere el presupuesto de revisión

Acceptance: En sesión interactiva, antes de editar, el plan de 20 rutas y tres unidades de E1.158 recibe en texto y JSON una propuesta de cambios ordenados con unidad y rutas. Dentro del presupuesto y en ospec auto se conserva el flujo sin propuesta.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T02:54:50.278Z):

> Implementa E1.169 plan-split-before-build con propuesta antes de construir para planes sobre presupuesto, respetando el modo automático. Sigue y actualiza docs/roadmaps/harness-evolution.md, incluye pruebas y documentación. Solo este cambio IDD. Sin publicación ni actualización del plugin, se hará al final del lote.

Answer 1 — open-facts, delegated, run auto-20261222-011533, 2026-12-22T02:55:15.349Z:

> ¿Cómo estimar las líneas antes de editar para comparar el plan con el presupuesto de revisión? → 25 líneas por ruta distinta: Es una aproximación reproducible cercana a la mediana reciente, con 400 líneas caben 16 ficheros y 20 superan el límite.
> ¿Cómo asignar cada ruta una sola vez si el plan solo indica el número de unidades? → Grupos equilibrados por rutas afines: Proponer unidades numeradas según el mayor entre las declaradas y las necesarias por presupuesto, sin grupos vacíos y para revisar sus dependencias.
> ¿Debe la propuesta detener la construcción de un plan por encima del límite en una sesión interactiva? → Aviso sin bloqueo: Presentar la propuesta antes del primer cambio o delegación sin alterar los gates ni crear cambios automáticamente, porque el tamaño es estimado.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/tdd-y-revision.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Estimar 25 líneas por ruta distinta y sugerir grupos equilibrados solo antes de construir en interactivo. El plan guarda el número de unidades, no sus dependencias. La propuesta requiere revisar la agrupación y no altera el flujo ni la cola automática.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-22T03:04:01.553Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-22T03:04:01.553Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-22T03:04:01.553Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-22T03:04:22.752Z)
- ev-5: living-doc-current for living-doc (2026-12-22T03:04:37.858Z)
<!-- ospec:evidence:end -->
