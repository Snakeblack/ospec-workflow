# repo-install-ownership

## Intent and acceptance

Proteger archivos ajenos y retirar el SDD propio en instalaciones de repositorio

Acceptance: Ambos destinos conservan colisiones y ediciones, mantienen SDD sin bandera y solo retiran archivos propios íntegros al desactivarlo, con simulación y reversión.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T16:43:59.742Z):

> Resuelve solo PR6 3/5 repo-install-ownership como bug según el reparto elegido por el usuario y el diagnóstico idd/archive/2026-12-27-installer-config-parity/change.md. Manifiestos y retirada del SDD propio en instalaciones de repositorio OpenCode y Copilot. Reproduce el ciclo con --with-sdd, sin bandera y con --no-sdd. Evita pérdidas por colisión con models.yaml y archivos del usuario, y retira solo archivos cuya propiedad e integridad se verifiquen. No confíes en rutas arbitrarias del manifiesto. Mantén fusiones de PR6 2/5, simulación y rollback. No adelantes bloqueos ni concurrencia. Si el host impide delegar el worker antes del arranque sigue el fallback local de IDD cuando esté permitido, manteniendo la revisión independiente. Usa exclusivamente destinos y hogares temporales aislados sin modificar instalaciones reales. Conserva los archivos y personalizaciones ajenos. No adelantes PR7 ni PR8. Mantén PR6 abierta en el roadmap hasta la quinta entrega. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/install-target.js`, `scripts/configure/install-target.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En una copia de HEAD en /var/tmp con hogar aislado y binario simulado, el ciclo con SDD, sin bandera y sin SDD dejó 14/14/14 agentes en OpenCode y 15/15/15 en Copilot. Ambos reemplazaron models.yaml y scripts/archive-transaction-run.js ajenos. install-target.js copia directorios completos y retira el binario por ruta. Conservar la fusión MCP y la transacción, limitar las bajas al catálogo generado y comprobar la huella registrada por destino.
- En da17588d, la diferencia del generador con y sin SDD da 55 rutas en OpenCode y 57 en Copilot. El prefijo sdd- omite foundation, handbook y el orquestador de OpenCode. Usar esa diferencia como catálogo de bajas, además del binario conocido si deja de distribuirse. Guardar la opción SDD por destino y huellas SHA-256 tras renderizar, sin adoptar archivos previos. Sin manifiesto, los agentes solo orientan la opción inicial.
- Incluir en la transacción solo los archivos gestionados y el manifiesto local a .opencode o .github. Evita restaurar directorios ajenos. Rechazar enlaces que desvíen la operación. En destinos aislados, el ciclo con SDD, sin bandera, sin SDD y sin bandera dejó 14/14/0/0 agentes sdd-* en OpenCode y 15/15/0/0 en Copilot.
- Contrastar cada huella con un registro independiente por destino y ruta real en ~/.cache/ospec-workflow. Ante pérdida de la caché conservar archivos y detenerse si se activaría un runtime sin verificar. Limitar la copia al resumen del generador y el binario que se acaba de copiar.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T16:50:08.266Z)
- ev-2: check-run for checks-pass (2026-12-27T16:54:40.417Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T16:54:40.417Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-27T16:54:55.768Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-27T17:00:31.425Z)
- ev-6: frozen-review for trust-review (2026-12-27T17:01:40.789Z, relayed)
- ev-7: check-run for checks-pass (2026-12-27T17:04:38.874Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-27T17:04:38.874Z)
- ev-9: repro-run-pair for repro-test (2026-12-27T17:04:49.111Z)
- ev-10: check-run for checks-pass (2026-12-27T17:08:00.156Z)
- ev-11: adr-impact-declaration for adr-impact-declaration (2026-12-27T17:08:00.156Z)
- ev-12: living-doc-current for living-doc (2026-12-27T17:08:00.682Z)
<!-- ospec:evidence:end -->
