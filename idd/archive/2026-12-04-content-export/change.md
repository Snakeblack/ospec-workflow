# content-export

## Intent and acceptance

Nueva orden de ospec que exporta las secciones marcadas de docs/ y los ADR de un proyecto como contenido JSON del contrato de contenido v1 de retama-docs, y la foundation escribe las marcas al crear el brief, el alcance y el glosario

Acceptance: Sobre un proyecto con secciones marcadas y ADR, la orden emite un JSON que cumple el esquema v1 y admite y rechaza los mismos ejemplos que retama-docs; lo que el contrato no admite termina con código 1, fichero:línea y nada escrito

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-04T12:33:41.577Z):

> Encargo de retama-docs (M1a): un comando de ospec que exporte el contenido de un proyecto con el contrato de contenido v1 de retama-docs. ospec exporta las fuentes del proyecto sin conocer los documentos de Retama, y retama-docs elige las secciones permitidas de cada documento por su identificador. Identificadores: una marca en el Markdown, un comentario HTML junto al título de la sección con su identificador, por ejemplo <!-- ospec:section brief.problem --> antes de ## Problema. ospec solo exporta las secciones marcadas de docs/. Los ADR no llevan marca: su identificador sale del número, adr.0002. La foundation escribe las marcas al crear el brief, el alcance y el glosario. Los textos escritos solo para los documentos del cliente van en docs/client/ del proyecto, con las mismas marcas.

Answer 1 — open-facts, user, 2026-12-04T12:37:44.385Z:

> todas las recomendadas

Answer 2 — retract persistent-data, user, 2026-12-04T13:12:38.602Z:

> A
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/entrega.md`, `openspec/specs/idd/spec.md`, `schemas/content/v1.schema.json`, `scripts/lib/content-contract.js`, `scripts/lib/content-contract.test.js`, `scripts/lib/content-export.js`, `scripts/lib/content-export.test.js`, `scripts/lib/content-inline.js`, `scripts/lib/content-markdown.js`, `scripts/lib/content-markdown.test.js`, `scripts/lib/idd-refusals.js`, `scripts/lib/idd-refusals.test.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.test.js`, `skills/foundation/SKILL.md`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El validador del contrato v1 es un port a JS del validador propio de retama-docs (src/contract/v1.ts), sin dependencias (ADR 0010); el esquema se copia en schemas/content/v1.schema.json con el $id ospec://schemas/content/v1 y los ejemplos de retama-docs en schemas/content/fixtures/v1/, y la prueba exige el mismo fallo único por ejemplo que exige retama-docs
- El validador es la última guarda: los límites del contrato (longitudes, niveles, columnas, bloques vacíos) solo los comprueba él, y cada problema se devuelve a su fichero:línea siguiendo el JSON Pointer hasta el valor más profundo con línea en un WeakMap que rellena el conversor
- El conversor se parte en content-inline.js (tramos, con el algoritmo de delimitadores de CommonMark) y content-markdown.js (bloques); content-export.js lee docs/, las marcas y los ADR, y reutiliza readAdrs del snapshot v4 para el estado de cada ADR
- Los rechazos usan SnapshotError con los códigos content-invalid y content-language en la tabla de idd-refusals, como los del snapshot
- Los ids adr, adr.* y adr-* quedan reservados a los ADR, y una marca dentro de un fichero ADR es un error
- delivery.language vale si su subetiqueta principal es es (es, es-ES); el JSON sale con dos espacios de sangría y salto final, como el snapshot
<!-- ospec:decisions:end -->

Además del plan:

- `schemas/content/fixtures/v1/` copia los ejemplos válidos y no válidos de `contracts/content/v1/examples/` de retama-docs v0.4.1 (b792701), y `schemas/content/v1.schema.json` su `schema.json` con el `$id` de ospec como única línea nueva. Una versión nueva del contrato en retama-docs se copia igual.
- Comprobado sobre copias de los `docs/` reales: los de retama-app, con las 7 marcas de la foundation, exportan sus secciones y sus ADR sin errores, una vez que su `idd/config.yaml` declara `delivery.language: es`; el glosario de app-restaurante se rechaza por la cita bajo su título.
- Entrega en una cadena de tres PR hacia `main`, por unidades de trabajo: el validador con el esquema y los ejemplos, el conversor de Markdown, y la orden con la foundation, la documentación y la release.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-04T12:56:04.574Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-04T12:56:04.574Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-04T12:56:04.574Z)
- ev-4: living-doc-current for living-doc (2026-12-04T13:12:53.939Z)
<!-- ospec:evidence:end -->
