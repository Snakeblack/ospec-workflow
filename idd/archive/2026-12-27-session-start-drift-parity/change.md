# session-start-drift-parity

## Intent and acceptance

Alinear capacidades y deriva en SessionStart y avisos de commit en el directorio Git validado

Acceptance: Ambos caminos del lanzador muestran angular y deriva del proyecto válido, avisan solo con solapamiento preparado, respetan desactivación, prioridad y formato del host y descartan cwd inválido.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T13:29:58.750Z):

> Resuelve solo PR5 4/4 session-start-drift-parity como bug. Reproduce el último tramo de PR5 en v2.235.4: capacidades y deriva en SessionStart, directorio validado de Git y aviso de deriva al hacer commit. Corrige las diferencias vigentes entre Go y Node, preferiblemente reutiliza el detector existente sin duplicar lógica, mantén seguridad, rendimiento, independencia de cwd y contratos por host. Verifica los caminos efectivos del lanzador con ambos runtimes y casos negativos. Documenta el alcance real y solo tras completar los cuatro tramos pasa PR5 a entregas, dejando PR6 siguiente. No adelantes PR6 ni E1.52. Mantén visibles los avisos no bloqueantes de PR5 2/4 y 3/4 como seguimiento separado. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T13:37:47.195Z:

> autorizo

Answer 2 — user-decision, user, 2026-12-27T14:05:57.779Z:

> Autorizo enviar al proveedor de Codex mediante ospec-agent los ocho archivos de PR5 4/4 en solo lectura para review-trust y, si hay correcciones, review-correction sobre los hallazgos registrados.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/gitstate.go`, `internal/hooks/launcher_parity_test.go`, `internal/hooks/pretooluse.go`, `internal/hooks/sessionstart.go`, `scripts/hooks/lib/spec-advisory.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/session-start.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sondas v2.235.4 en /var/tmp con angular y Git simulado que devuelve scripts/hooks/x.js para 59fbfe8..HEAD y el índice. Solo Node devuelve capabilities y specDrift y avisa en commit. Con cwd válido distinto del proceso, solo SessionStart de Node sondea el proyecto. Ambos PreToolUse miran el otro directorio y pierden el aviso. Go limpia sin validar en SessionStart. Reutilizar resolveCwd y el detector Node sin cambiar los controles de seguridad ni los adaptadores.
- En 39c50a4c el lanzador fija OSPEC_PLUGIN_ROOT y corta el proceso a los 4 s. Compartir los lectores de Node en un módulo del paquete, nunca cargar código de plugin_root de stdin. Acotar las consultas de Git y el auxiliar al presupuesto de la llamada, fuera de las herramientas ordinarias. El plugin exclusivo de IDD ya omite SDD y los adaptadores ya conservan el formato del host.
- Limitar el cwd del evento a las sondas de Git y al contexto de sesión. Conservar el directorio de las comprobaciones de ficheros y atribución. El índice ilegible equivale a falta de solapamiento para el aviso. La validación de seguridad sigue independiente.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T13:53:01.183Z)
- ev-2: check-run for checks-pass (2026-12-27T13:56:35.795Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T13:56:35.795Z)
- ev-4: frozen-review for trust-review (2026-12-27T14:11:43.687Z, relayed)
- ev-5: living-doc-current for living-doc (2026-12-27T14:12:21.506Z)
<!-- ospec:evidence:end -->

- F-e233b516c0c9a415. Comprobar la raíz física al resolver enlaces simbólicos en ambos eventos. La validación actual solo rechaza la raíz léxica.
- F-41caaca5d4261a47. Conservar y verificar el proyecto de la solicitud automática. Si el conductor evalúa en otro repositorio, la denegación se mantiene pero la solicitud puede perderse.
