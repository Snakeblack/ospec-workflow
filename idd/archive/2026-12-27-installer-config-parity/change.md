# installer-config-parity

## Intent and acceptance

Conservar ajustes y archivos ajenos al instalar y reinstalar, también ante escrituras concurrentes

Acceptance: VS Code respeta rutas y JSONC. OpenCode y Copilot conservan personalizaciones y retiran solo SDD propio al desactivarlo. Los bloqueos y escrituras protegen los datos ante contención e interrupciones.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T15:00:44.066Z):

> Resuelve PR6 installer-config-parity como bug, cuarto ítem de diez. Reproduce lo vigente del diagnóstico de octubre (Engram #1486) relativo a la ficha actual: rutas de VS Code y JSONC, fusión de ajustes con configuraciones existentes de OpenCode y Copilot, manifiestos y reinstalación con y sin SDD, bloqueos y escrituras concurrentes. La sesión principal reprodujo en memoria los errores de chat.pluginLocations como mapa y con claves comentadas, y vio que ya existe fusión de opencode.json. Usa únicamente hogares, repositorios y destinos de prueba temporales sin tocar instalaciones reales. Conserva los archivos y personalizaciones ajenos. No adelantes PR7 ni PR8. Si los problemas verificados superan el presupuesto de 400 líneas, documenta las reproducciones y pide decisión de reparto en un gate sin cerrar PR6 parcialmente. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T15:27:09.315Z:

> ¿Cómo repartir PR6 en entregas seriales de hasta 400 líneas con pruebas? → Cinco entregas: separar VS Code, fusiones MCP y JSONC, manifiestos y SDD, bloqueos de configure y escrituras atómicas con control de concurrencia deja margen para las regresiones.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/install-vscode.js`, `scripts/configure/install-vscode.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Diagnóstico de octubre #1486 contrastado en 97b41ab3 con git archive, HOME, XDG y destinos aislados en /var/tmp, binario de prueba sin ejecutar y validadores Node. Limitar PR6 a las pérdidas y bloqueos reproducidos.
- VS Code (scripts/configure/install-vscode.js, getSettingsPaths y updateSettingsJsoncPreservingComments). Con XDG_CONFIG_HOME absoluto elige ~/.config para ambas ediciones, a diferencia del doctor. Añadir /new al mapa con mine=false o a un objeto con la clave comentada y x=1 falla al validar JSONC. Con clave anidada falla la comprobación de ruta. Cadena y lista simples conservan mine.
- Instalación de repositorio (install-target.js y scripts/lib/opencode-config.js). Con model=mine, permission.foo=ask y servidor mine, opencode.json conserva los tres y añade instrucciones. Reutilizar la fusión. En opencode.jsonc se pierden el comentario y la URL propia de markitdown. Copilot sustituye .mcp.json y pierde mcpServers.mine. Ambos pisan models.yaml y scripts/archive-transaction-run.js homónimos.
- Sin manifiesto de repositorio, --with-sdd seguido de --no-sdd deja 14 agentes sdd-* en OpenCode y 15 en Copilot. Sin bandera anuncia que conserva SDD. En destino limpio --no-sdd deja cero en ambos. Proteger los modificados, pues pruneStaleFiles en install-engine.js solo compara rutas.
- cli.js, runConfigure de vscode con salida 79 desde prepareTree. Quedan stage y lock y el reintento falla en acquireDestinationLock igual que con PID vivo. En install-engine.js, mergeJsonFile sobre {} con una segunda fusión B dentro del actualizador A deja solo A. Simular interrupción tras truncar en writeFileSync deja cero bytes. Separar protección contra cortes y contra actualizaciones perdidas.
- Alcance aprobado 1/5. En esta primera entrega solo VS Code. Mantener PR6 abierta en el roadmap hasta la quinta entrega. De la aceptación inicial solo se aplica VS Code (rutas y JSONC, conservar personalizaciones y formatos heredados). La cola sigue con 2/5 fusiones MCP y JSONC, 3/5 manifiestos y SDD, 4/5 bloqueos de configure y 5/5 escrituras atómicas y concurrencia. Usar TMPDIR=/var/tmp y bin/ospec del repositorio.
- Como en el doctor, usar solo rutas absolutas de XDG_CONFIG_HOME y APPDATA y sus alternativas por plataforma. Editar solo la clave raíz por posición, pues también se reproduce el fallo con ] dentro de una ruta. Conservar los mapas, incluso false explícito, y la lista del contrato de instalación para altas y cadenas heredadas.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T15:32:17.319Z)
- ev-2: check-run for checks-pass (2026-12-27T15:36:32.463Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T15:36:32.463Z)
- ev-4: living-doc-current for living-doc (2026-12-27T15:36:40.432Z)
<!-- ospec:evidence:end -->
