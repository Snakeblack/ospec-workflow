# installer-mcp-merge

## Intent and acceptance

Conservar ajustes y servidores MCP al instalar OpenCode y Copilot desde el repositorio

Acceptance: La reinstalación conserva homónimos, ajustes y comentarios JSONC y añade los ausentes. Los ajustes inválidos y fallos no dejan daños y dry-run no modifica el destino.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T16:00:14.368Z):

> Resuelve solo PR6 2/5 installer-mcp-merge como bug según el reparto elegido por el usuario y el diagnóstico idd/archive/2026-12-27-installer-config-parity/change.md. Conserva servidores y ajustes MCP existentes al instalar desde el repositorio en OpenCode y Copilot, incluidos homónimos personalizados, y preserva los comentarios JSONC. Comprueba idempotencia, ajustes inválidos, rollback y ausencia de efectos con dry-run. No adelantes manifiestos y SDD, bloqueos de configure ni escrituras concurrentes. Usa exclusivamente destinos y hogares temporales aislados sin modificar instalaciones reales. Conserva los archivos y personalizaciones ajenos. No adelantes PR7 ni PR8. Mantén PR6 abierta en el roadmap hasta la quinta entrega. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T16:02:58.134Z:

> ¿Cómo continuar la implementación? → Sesión principal: mantener el código local sin lanzar el worker externo
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/install-target.js`, `scripts/configure/install-target.test.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/lib/opencode-config.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sondas en /var/tmp con install-target y hogares aislados. OpenCode conserva model=mine pero sustituye la URL propia de markitdown por uvx y pierde // keep al serializar. Copilot copia .mcp.json y elimina mine. Reutilizar la transacción y la fusión de instrucciones existentes. Probar sin tocar la instalación global ni hacer commit.
- install-target.js:216-249 ya incluye las fusiones en el rollback y omite la sincronización en dry-run. Verificar ambos sin reemplazarlos. opencode-discovery.test.js:207 presupone que se borran los comentarios. Leer JSONC y exigir que sobrevivan.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T16:05:39.274Z)
- ev-2: check-run for checks-pass (2026-12-27T16:08:51.671Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T16:08:51.671Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-27T16:09:01.031Z)
- ev-5: check-run for checks-pass (2026-12-27T16:12:17.837Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-27T16:12:17.837Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-27T16:12:28.491Z)
- ev-8: living-doc-current for living-doc (2026-12-27T16:12:28.788Z)
<!-- ospec:evidence:end -->
