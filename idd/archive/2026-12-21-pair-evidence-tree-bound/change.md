# pair-evidence-tree-bound

## Intent and acceptance

E1.176 Vincular la evidencia rojo-verde a los tests y avisar de fallos de carga en la base

Acceptance: Si cambian los tests tras el verde, ospec check deja de aceptar el par anterior sin revalidación en repro-test y tdd-red-green. Al cerrar, un import fallido en la contraprueba de reproducción genera un aviso.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T13:17:29.963Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T13:19:09.555Z:

> ¿Qué hacer cuando cambia un test del par? → Reabrir el par: exigir nueva evidencia sin ejecutar comandos adicionales en check
> ¿Qué cambios invalidan la huella? → Cualquier cambio de contenido o ruta: incluye formato y borrado sin depender del lenguaje
> ¿Cuándo avisar de un error de carga al cerrar? → Diagnósticos explícitos de carga o importación: reconocer firmas inequívocas por lenguaje y mantener el aviso informativo
> ¿Cómo tratar pares de cambios abiertos antes de actualizar que carecen de huella? → Reabrirlos al comprobar: exigir evidencia verificable

Answer 2 — user-decision, user, 2026-12-21T13:59:21.029Z:

> ¿Cómo entregar el cambio una vez cerrado? → Una PR con excepción de tamaño: mantener juntas la caducidad de los pares, el aviso de carga, las pruebas, el contrato y la publicación, justificando size:exception
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/evidencia.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-check.js`, `scripts/lib/idd-check.test.js`, `scripts/lib/idd-close.js`, `scripts/lib/idd-close.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-facts.test.js`, `scripts/lib/idd-next.js`, `scripts/ospec.counterproof.test.js`, `scripts/ospec.js`, `scripts/ospec.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Guardar por unidad las huellas de ruta y contenido de los tests que aporta el diff al verde, incluso si se omite la contraprueba. Comprobar esas rutas al verificar y cerrar sin invalidar el par por otros ficheros. Reabrir también los pares sin huella.
- Detectar diagnósticos explícitos en la salida completa de la contraprueba, conservar solo un indicador y avisar al cerrar repro-test sin bloquear el cierre.
- Conservar la unidad y la orden de cada par reabierto para que next pida repetir el que caducó aunque otra unidad tenga un verde posterior.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T13:29:15.583Z)
- ev-2: repro-run-pair for repro-test (2026-12-21T13:34:24.259Z)
- ev-3: check-run for checks-pass (2026-12-21T13:36:58.643Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-21T13:36:58.643Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-21T13:36:58.643Z)
- ev-6: migration-test for migration-compat-and-test (2026-12-21T13:37:15.011Z)
- ev-7: living-doc-current for living-doc (2026-12-21T13:59:26.428Z)
<!-- ospec:evidence:end -->
