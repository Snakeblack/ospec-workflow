# codex-gate-answers

## Intent and acceptance

Integrar el selector nativo de Codex en las preguntas interactivas de gates IDD respetando la procedencia de la respuesta

Acceptance: En Codex nativo y Marketplace se ofrecen las preguntas con opciones de open-facts y user-decision del hilo principal cuando el modo lo permite. Solo cuenta la respuesta explícita aplicable a la pregunta vigente. La llamada asíncrona, el silencio, la omisión y el valor por defecto no resuelven nada. Se conservan las fuentes, el fin de turno, la alternativa de chat, las garantías de aprobación y auto, y los otros destinos. Pruebas y documentación de E1.209 con E1.167 siguiente.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T01:26:28.606Z):

> Implementa codex-gate-answers. Integra el selector nativo de Codex en las preguntas de gates IDD interactivos con procedencia fiel, sin degradar las garantías actuales. Distingue respuesta asíncrona explícita de selección por defecto, omisión y respuesta sin verificar. No atribuyas evidencia de autoría que el host no proporciona. Conserva el fin de turno cuando haga falta, chat como alternativa y auto intacto. Sigue y actualiza docs/roadmaps/harness-evolution.md, incluye pruebas y documentación. Solo este cambio IDD. Sin publicación ni actualización del plugin, se hará al final del lote.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/roadmaps/targets/target-codex.md`, `docs/target-capabilities.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/idd-protocol.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-record.test.js`, `scripts/lib/target-profiles/codex.js`, `scripts/lib/target-transform.js`, `skills/idd/SKILL.md`, `skills/idd/references/approvals.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Usar el selector como canal para preguntas con opciones en Codex. Conservar la declaración de fuente y la barrera de turno del CLI, sin equiparar el selector a un diálogo firmado ni dar por enviada la opción preseleccionada. Reservar para el chat las aprobaciones y las respuestas dudosas.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-22T01:36:57.259Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-22T01:36:57.259Z)
- ev-3: living-doc-current for living-doc (2026-12-22T01:37:37.915Z)
<!-- ospec:evidence:end -->
