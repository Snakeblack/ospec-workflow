# hook-event-parity

## Intent and acceptance

Corregir divergencias entre los hooks Node y Go y sus lectores de estado

Acceptance: Los cuatro eventos conservan los avisos, las fases y los resultados válidos según el host, con un único productor de recibos y lectura equivalente del corpus YAML de PR5.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T10:51:01.396Z):

> PR5 hook-event-parity, tercera de diez. Contrasta y corrige la paridad de eventos, recibos y lectura del estado entre Node y Go según la cola del roadmap y su nota sobre YAML (revision, claves, escapes y secuencias). Revalida los hallazgos de paridad PR5a de octubre (Engram #1485) con pruebas, incluida la ruta efectiva del lanzador. Comprueba SessionStart, PreCompact, PreToolUse y SubagentStop, Unicode, recepción de resultados y recibos, sin duplicar productores ni fabricar evidencia. El lanzador ya elige Node en SubagentStop para Claude y Codex. Respeta las restricciones por host. Cubre con pruebas de paridad y registra qué sigue vigente y qué quedó resuelto. Si el trabajo excede el presupuesto pide decidir el reparto antes de cerrar una ficha incompleta. No adelantes E1.52 ni tareas de rendimiento ajenas a esta ficha. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T10:58:17.614Z:

> ¿Cómo repartir PR5 sin superar 400 líneas por entrega? → Cuatro entregas: primero YAML, después SubagentStop y recibos, luego PreCompact y avisos de PreToolUse, finalmente SessionStart y deriva en commit con Git. Aísla la proyección y deja espacio para pruebas por host.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/phase-completion-reducer.go`, `internal/testdata/state-projection/cases.json`, `scripts/lib/ospec-state.js`, `scripts/lib/ospec-state.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Primera de cuatro entregas aprobadas. Solo proyección YAML. Rechazar sin escritura mapas ambiguos y revisiones que no puedan incrementarse con precisión. Interpretar escapes JSON en escalares de comillas dobles igual que Go.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T11:00:51.482Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-27T11:01:03.725Z)
- ev-3: check-run for checks-pass (2026-12-27T11:04:57.671Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-27T11:04:57.671Z)
- ev-5: living-doc-current for living-doc (2026-12-27T11:05:42.758Z)
<!-- ospec:evidence:end -->
