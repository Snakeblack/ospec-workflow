# subagent-stop-parity

## Intent and acceptance

Alinear SubagentStop en Go y Node al interpretar resultados y proyectar resúmenes Unicode

Acceptance: Casos compartidos sin pánico ni nulos literales, mismo estado ante resultados en conflicto y 160 puntos de código sin emojis rotos. Claude y Codex conservan un productor Node y un recibo por resultado sintético.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T11:35:07.732Z):

> Resuelve solo PR5 2/4 subagent-stop-parity como bug. El usuario eligió cuatro entregas. Revalida el diagnóstico PR5 de SubagentStop y recibos del roadmap sobre v2.235.2. Corrige las discrepancias vigentes de Unicode, nulos, precedencia de campos de resultado y proyección, incluida la truncación de emojis, con pruebas compartidas. Verifica el despacho efectivo de Claude y Codex y la unicidad de recibos sin duplicar productores ni fabricar evidencia. Distingue pruebas sintéticas de sesiones reales. No adelantes PR5 3/4 (PreCompact y avisos PreToolUse), PR5 4/4 (SessionStart y deriva en commit con Git) ni E1.52. Mantén abierta la ficha global hasta el cuarto tramo. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T12:02:04.684Z:

> si, autorizo la revision
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/subagentstop.go`, `internal/hooks/subagentstop_test.go`, `internal/testdata/subagent-stop/cases.json`, `scripts/hooks/subagent-stop.test.js`, `scripts/lib/lifecycle-kernel/phase-completion-reducer.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En v2.235.2 findTextResolution usa sobre el original un índice de la cadena en minúsculas (Ⱥ crece en UTF-8). Sprintf convierte nulos en <nil> en resolución, agente y fecha. Los dos bucles de adaptación heredada saltan al siguiente campo en vez de usar resolveResultPayload como Node. Los dos slice del reductor cortan pares sustitutos. Conservar mensaje final, cercas canónicas, YAML de PR5 1/4 y rutas Node de ospec-hooks-launch.js ya presentes para Claude y Codex.
- Sondas sintéticas en b7e112c5. Go salió con código 2 ante 20 letras Ⱥ, omitió el aviso con resolución nula y escribió <nil> en agente y fecha. Buscar la última asignación válida en el texto original. Con result sin sobre y output heredado, Go avanzó a success por entrada directa y JSONL. Adaptar solo el primer campo presente de cada objeto. El coste sigue la presencia del campo en Node (result nulo ocupa cuatro bytes JSON, ausente ocupa cero).
- Con una letra y 170 emojis Node proyectó 79 emojis y U+FFFD frente a 159 en Go. Limitar ambos caminos del reductor a 160 puntos de código. Ambos conservaron el estado con phases comentado y respetaron el mensaje final. Probar los lanzadores con resultados sintéticos en directorios aislados y conservar el único productor Node.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T11:47:11.330Z)
- ev-2: check-run for checks-pass (2026-12-27T11:52:25.445Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T11:52:25.445Z)
- ev-4: frozen-review for trust-review (2026-12-27T12:07:16.860Z, relayed)
- ev-5: living-doc-current for living-doc (2026-12-27T12:07:27.026Z)
<!-- ospec:evidence:end -->
