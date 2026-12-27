# installer-atomic-writes

## Intent and acceptance

Proteger las fusiones JSON y JSONC del instalador ante cortes y cambios concurrentes

Acceptance: Cada archivo de ajustes conserva el original o una publicación completa con sus permisos. Una edición concurrente no se pierde al publicar ni al revertir. Cubrir las rutas efectivas y cerrar PR6 si procede.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T19:31:52.549Z):

> Resuelve solo PR6 5/5 installer-atomic-writes como bug. En fc0da658 comprobé mergeJsonFile en archivo temporal con una segunda fusión B dentro del actualizador A y solo quedó A. Un corte simulado al truncar dejó cero bytes. Consulta idd/archive/2026-12-27-installer-config-parity/change.md. Protege escrituras ante cortes y actualizaciones concurrentes. Examina también JSONC y las rutas de instalación efectivas. Usa solo destinos temporales aislados sin tocar instalaciones reales, preserva personalizaciones y permisos. Cierra PR6 si procede y deja PR7 siguiente sin adelantarla. Conserva las exclusiones Git globales para que el árbol del cierre sea el del commit y no incluyas .claude/settings.local.json. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — open-facts, delegated, run auto-20261227-193106, 2026-12-27T19:32:03.125Z:

> ¿Qué debe hacer la fusión si cambia el destino tras leerlo? → Abortar con error y conservar la edición concurrente: evita repetir un actualizador con posibles efectos y permite reintentar la instalación.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/install-engine.js`, `scripts/configure/install-engine.test.js`, `scripts/configure/install-target.js`, `scripts/configure/install-vscode.js`, `scripts/configure/install-vscode.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En fc0da658, dos sondas en /var/tmp con mergeJsonFile y mergeJsoncFile dejaron solo A tras publicar B dentro de A y cero bytes al interrumpir writeFileSync tras truncar. install-engine.js:409-447 lee y escribe sin comparar.
- OpenCode global y Copilot global usan el motor. install-target.js:659 escribe JSONC directamente y su rollback elimina el destino. install-vscode.js:233 escribe ajustes preparados antes. Proteger también esas fusiones. configure ya publica el árbol por renombrado. Conservar las reglas de fusión y las exclusiones Git globales.
- En fc0da658, en /var/tmp, journal.rollback sustituyó una edición posterior y VS Code perdió una edición al validar Insiders. Comparar identidad, permisos y bytes con la lectura usada por la fusión y al revertir con la publicación propia. Revalidar en cada reintento sin repetir el actualizador.
- Preparar el archivo privado junto al destino y sincronizarlo antes de publicar. Excluir otros instaladores durante la comparación y el cambio final. El motor lo usa también al instalar mcp.json de Cursor. Conservar las reglas de comentarios de cada ruta y el preflight de ambas ediciones de VS Code.
- La prueba de compatibilidad detectó tres fallos del doble de VS Code, que solo simulaba escrituras directas. Probar las altas en directorios temporales.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T19:42:24.017Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-27T19:44:21.381Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-27T19:45:42.050Z)
- ev-4: check-run for checks-pass (2026-12-27T19:48:33.542Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-27T19:48:33.542Z)
- ev-6: repro-run-pair for repro-test (2026-12-27T19:48:43.264Z)
- ev-7: living-doc-current for living-doc (2026-12-27T19:48:53.522Z)
<!-- ospec:evidence:end -->
