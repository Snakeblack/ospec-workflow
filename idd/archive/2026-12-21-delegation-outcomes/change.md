# delegation-outcomes

## Intent and acceptance

E1.196 · Separar ejecución, integridad del resultado y evidencia de las delegaciones en los siete targets

Acceptance: Un corpus común distingue rol sin arrancar, proceso activo, cobertura parcial al terminar, resultado válido pendiente de registro y desenlace desconocido sin conceder aprobación.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T14:25:51.484Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T14:31:07.602Z:

> ¿Cómo representar la causa y los datos ausentes de los registros anteriores en el contrato de E1.196? → Proyección al leer: conservar el formato actual, usar códigos de causa y marcar como desconocido lo que no conste, sin reescribir registros.

Answer 2 — user-decision, user, 2026-12-21T14:47:28.208Z:

> ¿Cómo continuar con E1.196? → Registrar las dos rutas y repetir la batería: mantener separado el módulo y declarar solo esos dos archivos como posteriores a K1 sin relajar el control.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/configure/codex-plugin-agent.js`, `scripts/lib/delegation-outcomes.js`, `scripts/lib/delegation-outcomes.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/k1-scope-guard.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Proyectar al leer sin migrar. La ejecución, la integridad del resultado y la causa observable usan códigos cerrados y conservan unknown cuando faltan datos. Solo IDD acredita evidencia del candidato.
- Compartir el clasificador de resultados del lanzador y la vista de la revisión actual en el JSON de next y status. Conservar los pasos, digests y límites del linaje. El diagnóstico de recuperación queda para E1.200.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-21T14:42:20.283Z)
- ev-2: check-run for checks-pass (2026-12-21T14:51:15.771Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-21T14:51:15.771Z)
- ev-4: living-doc-current for living-doc (2026-12-21T14:51:20.937Z)
<!-- ospec:evidence:end -->
