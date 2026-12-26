# windows-stop-rename

## Intent and acceptance

Reintentar el reemplazo atómico de la señal de parada ante contención en Windows

Acceptance: En Windows requestStop reintenta solo el rename de su temporal ante EPERM o EEXIST con el límite de renameOver. Mantiene visible el destino anterior, rechaza enlaces y propaga el error final tras intentar limpiar el temporal. En POSIX y ante otros errores falla de inmediato. Pruebas sin espera real y E1.212 abierta hasta CI verde.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T11:02:40.343Z):

> Corrige como bug windows-stop-rename el EPERM de requestStop observado en Windows 2025, ejecución 51936384417 del ensayo E1.212 en main 884f7920. Ambos volúmenes NTFS y ReFS fallaron solo en stop por fs.renameSync(temp,target) en scripts/lib/auto-run.js:192, con escritores y lector concurrentes. Los otros seis casos por volumen y WSL2 3/3 pasaron. Usa como referencia el reintento acotado de renameOver en scripts/lib/atomic-write.js, mantén la API síncrona y el reemplazo atómico sin borrar el destino, el rechazo a enlaces, la limpieza del temporal, los errores definitivos y el comportamiento POSIX. Probar rojo y verde la contención transitoria, agotamiento y errores no reintentables sin esperas reales en las pruebas unitarias. No rebajar ni modificar el ensayo nativo ni los workflows. No actualizar plugin, caché ni marketplace local. No cerrar la ficha E1.212 del roadmap sin registros de CI verdes. El usuario indicó continuar tras la parada por el fallo. Implementa únicamente la corrección de esta regresión con pruebas y documentación. Preserva los controles existentes, evita inferencia y credenciales de proveedores en pruebas, respeta AGENTS.md. Mantén el cambio revisable, objetivo máximo 370 líneas sin generados para dejar margen a la versión. La sesión principal gestiona la PR, comprobaciones remotas y entrega. No publiques ni manipules la rama release. Actualiza el avance real de la ficha, conserva E1.85 como siguiente, sin atribuir pruebas nativas pendientes. Si la sonda de Linux falla, la sesión principal del cambio hace ospec check con permisos del host y un TMPDIR privado creado por mktemp -d en /var/tmp sin .git. Usa el CLI local bin/ospec si se renueva la caché del plugin.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/lib/atomic-write.js`, `scripts/lib/auto-run.js`, `scripts/lib/auto-run.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Compartir con renameOver el cálculo de las pausas y su límite sin cambiar el camino asíncrono. Solo en Windows, reintentar el mismo rename síncrono de stop y volver a comprobar el destino tras cada pausa.
<!-- ospec:decisions:end -->

- Prior decision (memory): Usar solo la VM hospedada windows-2025. -> idd/archive/2026-12-26-windows-filesystems-wsl/change.md: current
- Prior decision (memory): EPERM de requestStop en NTFS y ReFS en el ensayo nativo de E1.212 -> scripts/ci/windows-native.js: current

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-26T11:05:49.469Z)
- ev-2: check-run for checks-pass (2026-12-26T11:09:30.128Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-26T11:09:30.128Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-26T11:10:14.253Z)
- ev-5: living-doc-current for living-doc (2026-12-26T11:10:28.603Z)
<!-- ospec:evidence:end -->
