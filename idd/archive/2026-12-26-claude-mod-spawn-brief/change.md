# claude-mod-spawn-brief

## Intent and acceptance

Añadir al encargo de workers y revisores IDD en Claude Code las obligaciones, las rutas R5 y la referencia al pedido (E1.87)

Acceptance: El mod conserva íntegro el encargo de agent.spawn y añade el cambio correcto, obligaciones pendientes, rutas R5 y referencia a la petición literal y las respuestas de E1.77 sin que las copie el hilo principal. La revisión sigue siendo de solo lectura y los demás agentes y permisos de E1.85 se conservan. Pruebas con TMPDIR=/tmp y roadmap al día.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T14:20:42.617Z):

> Implementa E1.87 claude-mod-spawn-brief (M5) en Claude Code. En agent.spawn añade al encargo de workers y revisores de ospec el cambio, obligaciones, rutas R5 y referencia literal al pedido, conservando el texto original y sin afectar a otros agentes. Sigue docs/roadmaps/harness-evolution.md, verifica los criterios, actualiza el roadmap y cierra con IDD. Usa TMPDIR=/tmp para pruebas porque el temporal del host contiene .git. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No actualices ni reinstales el plugin ni el marketplace local, tampoco modifiques la configuración de hooks local. No toques versiones ni publiques.

Answer 1 — open-facts, delegated, run auto-20261226-141811, 2026-12-26T14:21:07.441Z:

> ¿Qué rutas R5 recibe el revisor cuando ya se ha retirado la unidad del worker? → Plan completo en solo lectura: muestra la superficie R5 de todas las unidades sin ampliar las rutas congeladas de revisión.
> ¿Cómo asociar un encargo de revisión a un único cambio IDD? → Coincidencia exacta de rol y request_digest pendiente: distingue review-trust y review-correction incluso con varios cambios abiertos y evita mezclar encargos SDD.
> ¿Qué hacer si no se puede comprobar el contexto al lanzar un agente? → Conservar el encargo original si falta contexto opcional: evita inventar datos y mantiene el veto de E1.85 si falta la unidad válida del worker.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-review.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): R5 exige reparto explícito, persistencia y bloqueo -> idd/archive/2026-12-22-worker-edit-surface/change.md: current. El mod toma las rutas de la unidad activa de worker.paths.
- Prior decision (memory): Mantener los identificadores y las pausas -> idd/archive/2026-12-22-roadmap-prioridades/change.md: current. Tras E1.87 se sigue la cola vigente de Estado y orden.
- El CLI proyecta la referencia de E1.77 y, para la revisión pendiente, las rutas normalizadas del plan. El mod contrasta rol y huella con el cambio abierto antes de añadir contexto de solo lectura al encargo original.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-26T14:31:23.540Z)
- ev-2: check-run for checks-pass (2026-12-26T14:34:52.088Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-26T14:34:52.088Z)
- ev-4: living-doc-current for living-doc (2026-12-26T14:35:07.234Z)
<!-- ospec:evidence:end -->
