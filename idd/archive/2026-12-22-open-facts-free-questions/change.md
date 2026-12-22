# open-facts-free-questions

## Intent and acceptance

Admitir varias preguntas por categoría y preguntas de alcance en open-facts de una feature

Acceptance: Con dos preguntas de inputs y una de alcance, next ofrece las tres con opciones independientes y change.md conserva las tres respuestas. Se mantiene la cobertura obligatoria, la validación de citas, el riesgo y la compatibilidad con intenciones y estados anteriores. Actualizar pruebas, contrato, guía y hoja de ruta hasta E3.7 sin iniciar otro cambio.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T01:42:34.675Z):

> Implementa E1.167 open-facts-free-questions, adelantado por el usuario para admitir varias preguntas por categoría y preguntas de alcance, manteniendo cobertura, opciones y compatibilidad. Sigue y actualiza docs/roadmaps/harness-evolution.md, incluye pruebas y documentación. Solo este cambio IDD. Sin publicación ni actualización del plugin, se hará al final del lote.

Answer 1 — open-facts, delegated, run auto-20261222-011533, 2026-12-22T01:43:00.287Z:

> ¿Cómo se declara una pregunta de alcance sin categoría obligatoria? → Texto libre o scope explícito: aceptar preguntas sin prefijo y scope:, reservando los prefijos desconocidos como errores y sin sustituir cobertura obligatoria
> ¿Cómo identifica --option cada pregunta cuando una categoría se repite? → Índice local desde 1: usar inputs.1 e inputs.2 en orden y conservar la categoría simple para una pregunta única, evitando claves ambiguas
> ¿Qué hacer si dos preguntas tienen texto idéntico o una categoría mezcla preguntas y citas? → Rechazar ambigüedades en nuevas declaraciones: protege la asociación por texto de opciones y respuestas y conserva una sola forma de cobertura por categoría, sin invalidar estados antiguos
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/idd-explorer.agent.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-facts.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.test.js`, `skills/idd/references/approvals.md`, `skills/idd/references/open-facts.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Conservar una entrada de coverage por pregunta, en orden de categoría y de declaración dentro de ella. Usar scope al final y derivar las claves locales de --option sin persistir índices ni cambiar el formato de las respuestas.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-22T01:54:45.011Z)
- ev-2: check-run for checks-pass (2026-12-22T01:59:30.174Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-22T01:59:30.174Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-22T01:59:30.174Z)
- ev-5: living-doc-current for living-doc (2026-12-22T01:59:30.424Z)
<!-- ospec:evidence:end -->
