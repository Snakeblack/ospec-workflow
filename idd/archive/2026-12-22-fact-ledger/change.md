# fact-ledger

## Intent and acceptance

Reutilizar respuestas de open-facts por componente entre cambios IDD

Acceptance: El cierre guarda hechos con origen y componentes en idd/facts.yaml. next ofrece los vigentes y el segundo cambio sobre el mismo componente cierra citando --cite categoría=fact:<id> sin repetir preguntas. El retiro motivado deja de ofrecer el hecho. El escenario reparto de E4.17 mide la cita entre sesiones sin alterar el corpus congelado. Se mantienen los gates y la pregunta obligatoria de alto riesgo. Actualizar contrato, pruebas, documentación y hoja de ruta hasta E1.168 sin publicar.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T02:10:31.093Z):

> Implementa E3.7 fact-ledger adelantado por el usuario. Incluye citas, retiro y escenario de dos sesiones, sin convertir respuestas delegadas en autorizaciones del usuario. Sigue y actualiza docs/roadmaps/harness-evolution.md, incluye pruebas y documentación. Solo este cambio IDD. Sin publicación ni actualización del plugin, se hará al final del lote.

Answer 1 — open-facts, delegated, run auto-20261222-011533, 2026-12-22T02:10:48.119Z:

> ¿Qué fuentes producen hechos citables? → Solo user y user-dialog: conservan respuestas directas y excluyen las delegadas y las no verificadas.
> ¿Cómo identificar los hechos de una respuesta conjunta? → Por cambio, gate y pregunta identificable: evita duplicados y atribuciones ambiguas al reintentar el cierre.
> ¿Qué alcance tiene un hecho sin componente del mapa o de otro componente? → Exigir categoría y componente común: impide aplicar respuestas fuera de contexto y conserva el historial sin mapa en el cambio.
> ¿Qué interfaz permite retirar un hecho con motivo? → ospec facts retire <id> --reason <motivo>: identifica una operación del proyecto que conserva el historial.
> ¿Qué ocurre si se retira un hecho citado antes del cierre? → Revalidar en intent, check y close y permitir sustituir la cita: evita reutilizar una decisión retirada.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/idd-explorer.agent.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/estado.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/evals/bench/README.md`, `scripts/evals/bench/arms.js`, `scripts/evals/bench/arms.test.js`, `scripts/evals/bench/record.js`, `scripts/evals/bench/record.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-fact-ledger.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/lib/idd-refusals.test.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/ospec.facts.test.js`, `scripts/ospec.js`, `scripts/ospec.test.js`, `skills/idd/references/open-facts.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- E3.7. Una cita fact:<id> cubre una categoría del mismo componente y nunca resuelve un gate. Solo respuestas directas de user o user-dialog identificables por cambio, gate y pregunta son citables. Revalidar en intent, check y close y conservar los retiros con motivo. Las opciones de este cambio proceden del conductor.
- Guardar los componentes del cierre en la cobertura y las preguntas de cada tanda en su gate. Validar las citas contra el registro versionado y la respuesta archivada. Ofrecer next --path antes de abrir el cambio. Medir la reutilización en reparto con el archivo y el registro de la sesión anterior, sin ejecutar modelos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-22T02:36:26.773Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-22T02:38:19.555Z)
- ev-3: check-run for checks-pass (2026-12-22T02:41:32.434Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-22T02:41:32.434Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-22T02:41:32.434Z)
- ev-6: living-doc-current for living-doc (2026-12-22T02:41:42.443Z)
<!-- ospec:evidence:end -->
