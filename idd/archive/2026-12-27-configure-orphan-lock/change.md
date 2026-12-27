# configure-orphan-lock

## Intent and acceptance

Recuperar bloqueos huérfanos de configure sin perder personalizaciones

Acceptance: Tras un corte se puede reintentar con propietario muerto confirmado y destino coincidente. Se respetan bloqueos vivos o inciertos, temporales ajenos y copias de seguridad.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T17:40:26.815Z):

> Resuelve solo PR6 4/5 configure-orphan-lock como bug según el reparto elegido por el usuario y el diagnóstico idd/archive/2026-12-27-installer-config-parity/change.md. Recupera bloqueos huérfanos del destino de configure tras interrupciones. Contrasta propietario, destino y vigencia sin eliminar bloqueos vivos o de procedencia incierta. Cubre pruebas con competidores, fallos y reanudación, protege temporales ajenos y evita confundir la copia de seguridad con basura. No adelantes PR6 5/5. Mantén las exclusiones Git del conductor al verificar y cerrar. Si el host impide delegar el worker antes del arranque sigue el fallback local de IDD cuando esté permitido, manteniendo la revisión independiente. Usa exclusivamente destinos y hogares temporales aislados sin modificar instalaciones reales. Conserva los archivos y personalizaciones ajenos. No adelantes PR7 ni PR8. Mantén PR6 abierta en el roadmap hasta la quinta entrega. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/install/spec.md`, `scripts/configure/cli.js`, `scripts/configure/cli.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sonda en /var/tmp con hogar y fixture aislados. Salir con 79 en prepareTree de vscode dejó stage y lock con PID muerto. El reintento salió con 1 en cli.js:509. wx ya excluye competidores y el finally ordinario limpia sus propias rutas. Entre backup y publish el original puede ser la única copia. No barrer por prefijo ni tocar las fusiones de 5/5.
- Engram #1486 pide limpiar stages. Solo retirar el stage identificado por la ejecución y su directorio en disco. Si falta el destino, restaurar antes de reintentar la copia identificada del original. Con el formato anterior conservar temporales y parar si una copia pudiera ser el único original.
- Solo ESRCH confirma muerte con PID positivo, destino exacto y fecha ISO no futura. Serializar recuperadores mediante creación exclusiva y revalidar el fichero y su contenido antes de retirarlo, también al liberar.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T17:46:34.080Z)
- ev-2: repro-run-pair for repro-test (2026-12-27T17:48:56.361Z)
- ev-3: check-run for checks-pass (2026-12-27T17:53:01.022Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-27T17:53:01.022Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-27T17:53:01.022Z)
- ev-6: migration-test for migration-compat-and-test (2026-12-27T17:53:10.274Z)
- ev-7: repro-run-pair for repro-test (2026-12-27T17:58:06.316Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-27T17:58:08.231Z)
- ev-9: frozen-review for trust-review (2026-12-27T17:58:55.762Z, relayed)
- ev-10: check-run for checks-pass (2026-12-27T18:02:00.624Z)
- ev-11: contract-spec-and-test for contract-spec-and-test (2026-12-27T18:02:00.624Z)
- ev-12: adr-impact-declaration for adr-impact-declaration (2026-12-27T18:02:00.624Z)
- ev-13: living-doc-current for living-doc (2026-12-27T18:02:09.825Z)
<!-- ospec:evidence:end -->
