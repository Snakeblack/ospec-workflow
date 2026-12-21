# delegation-recovery

## Intent and acceptance

E1.198. Reconciliar delegaciones al reanudar según rol, etapa e identidad de la petición.

Acceptance: Preservar los cambios del trabajador, distinguir la denegación previa al primer envío, registrar un resultado íntegro una sola vez y bloquear ante sesiones concurrentes o desenlace desconocido hasta reconciliar.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T18:25:50.294Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T18:28:20.577Z:

> ¿Debe IDD guardar la última etapa y causa de la delegación para reanudar en otra sesión? → Reconciliar al leer: usar el estado y la evidencia actuales junto con las observaciones disponibles del host. Si faltan datos, bloquear sin modificar el formato.

Answer 2 — user-decision, user, 2026-12-21T19:02:44.471Z:

> ¿Cómo entregar E1.198 si el cambio ya suma 412 líneas revisables antes de la publicación y el presupuesto es de 400? → Una PR con excepción de tamaño: mantener juntos el contrato, el CLI y sus pruebas, justificar el exceso y añadir la etiqueta size:exception.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/delegation-outcomes.js`, `scripts/lib/delegation-outcomes.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-review.js`, `scripts/ospec.js`, `scripts/ospec.review.test.js`, `scripts/ospec.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Calcular en ospec next --reconcile la acción permitida a partir de observaciones efímeras del host. Contrastar el árbol y probar el registro en memoria con las mismas validaciones de IDD. Solo review record o validate escriben bajo el bloqueo existente.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-21T18:41:24.748Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-21T18:41:24.748Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-21T18:41:24.748Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-21T18:42:20.341Z)
- ev-5: living-doc-current for living-doc (2026-12-21T19:02:53.203Z)
<!-- ospec:evidence:end -->
