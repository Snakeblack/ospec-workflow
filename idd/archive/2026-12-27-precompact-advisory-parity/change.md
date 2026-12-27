# precompact-advisory-parity

## Intent and acceptance

Recuperar la fase y los bloqueos de PreCompact en Go y conservar los avisos de PreToolUse en Codex

Acceptance: Lanzador con Go y Node coincide en fase, artefacto y bloqueos lite y standard, omite command no textual sin ocultar commands y comunica el motivo de ask en Codex sin decidir permisos. PR5 sigue abierta.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T12:35:47.151Z):

> Resuelve solo PR5 3/4 precompact-advisory-parity como bug. Reproduce el diagnóstico PR5 de PreCompact y avisos PreToolUse sobre v2.235.3. Compara resolución de fase lite y standard, último artefacto y bloqueos, tratamiento de command no textual y avisos de Codex al transformarse ask sin alterar los permisos ni emitir allow inválido. Usa fixtures de comandos simulados ya disponibles, sin ejecutar acciones destructivas. Prueba los caminos reales del lanzador y documenta los límites de cada host. No adelantes PR5 4/4 (SessionStart y deriva en commit con Git) ni E1.52. Mantén abierta la ficha global hasta el cuarto tramo. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/launcher_parity_test.go`, `internal/hooks/precompact.go`, `internal/hooks/pretooluse.go`, `scripts/hooks/ospec-hooks-launch.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sondas v2.235.3 en /var/tmp con los dos procesos. Con proposal y tasks completos en lite, Node da apply y tasks.md, Go unknown y apply-progress.md. En standard con proposal y spec completos y verify declarado, Node da design y proposal.md, Go verify y apply-progress.md. Resolver antes de inferir el artefacto. Ambos conservan question sobre id, solo Go pierde el bloqueo {detail: D} sin campos conocidos.
- La fixture pre-tool-use-ask.json da ask en ambos, pero {} en el lanzador Codex con wrapper porque descarta systemMessage al recibir allow. Con command lista solo Go pide aprobación por deserialización. Ambos callan ante null. Conservar deny, silencio y el flujo de permisos del host.
- En 07d36801 una lista en command ocultó incluso un deny válido en commands en Go. Leer command solo si es texto sin cambiar el rechazo de JSON roto. En Codex, el adaptador ya conserva ask directo y deny, pero devuelve {} ante el aviso de bypass y ante un aviso sin decisión. Enviar el motivo como additionalContext solo para ask o un aviso identificado, manteniendo el silencio de allow ordinario.
- El lector de fases usa las líneas con escalares opacos de yamllite. El proyector exige campos y revisiones que el resumen no requiere. En standard con spec verificado y verify declarado se reprodujo además la pérdida en Go de mapas de bloqueo sin campo preferido. Conservar sus campos en JSON.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T12:46:01.002Z)
- ev-2: check-run for checks-pass (2026-12-27T12:52:12.257Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T12:52:12.257Z)
- ev-4: repro-run-pair for repro-test (2026-12-27T12:56:45.396Z)
- ev-5: frozen-review for trust-review (2026-12-27T12:58:11.691Z, relayed)
- ev-6: check-run for checks-pass (2026-12-27T13:02:10.846Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-27T13:02:10.846Z)
- ev-8: living-doc-current for living-doc (2026-12-27T13:02:22.296Z)
<!-- ospec:evidence:end -->
