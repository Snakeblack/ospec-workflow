# codex-native-questions

## Intent and acceptance

Priorizar el selector nativo de Codex en las aclaraciones interactivas permitidas de IDD

Acceptance: La skill IDD que recibe Codex, incluido Marketplace, elige la herramienta expuesta y permitida con su esquema real, permite texto libre, recomienda primero y espera respuesta explícita o pregunta por chat. Las pruebas conservan gates, fin de turno, auto y los demás destinos. Documentar E1.208 y dejar E1.209 codex-gate-answers siguiente.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T01:16:47.273Z):

> Implementa codex-native-questions como primer cambio. El usuario quiere el selector nativo de Codex en IDD. Prioriza para aclaraciones interactivas permitidas la herramienta disponible request_user_input o functions.request_user_input_async según esquema real, opciones recomendadas primero y texto libre, esperando respuesta explícita, con alternativa por chat. Preserva garantías y reserva para el siguiente cambio la procedencia de respuestas en gates. Corrige docs/roadmaps/targets/target-codex.md. Añade este punto y codex-gate-answers al roadmap. Sigue y actualiza docs/roadmaps/harness-evolution.md, incluye pruebas y documentación. Solo este cambio IDD. Sin publicación ni actualización del plugin, se hará al final del lote.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/roadmaps/targets/target-codex.md`, `docs/target-capabilities.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/idd-protocol.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/target-profiles/codex.js`, `scripts/lib/target-transform.js`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar la preferencia en la skill IDD emitida para Codex en el hilo principal, solo fuera de gates, aprobaciones y ejecución automática. Mantener el chat y esperar el mensaje del usuario incluso cuando la llamada asíncrona ya haya vuelto.
<!-- ospec:decisions:end -->

Prior decision (memory): conforms ADR 0001, 0010, 0006 -> idd/archive/2026-10-11-knowledge-memory-loop/state.yaml: current

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-22T01:23:51.077Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-22T01:23:51.077Z)
- ev-3: living-doc-current for living-doc (2026-12-22T01:24:02.660Z)
<!-- ospec:evidence:end -->
