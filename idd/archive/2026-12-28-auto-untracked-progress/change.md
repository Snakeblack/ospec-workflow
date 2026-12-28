# auto-untracked-progress

## Intent and acceptance

Detectar avances en archivos nuevos del plan durante auto

Acceptance: Una edición de igual tamaño cuenta en turnos normales y cortados. Sin cambios sigue el freno y una lectura incompleta no acredita el corte. Solo se leen archivos regulares pequeños del plan sin seguimiento dentro del árbol y sin enlaces.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T15:12:49.837Z):

> Resuelve solo el hallazgo del juez #3803 como bug auto-untracked-progress. En el conductor, git diff HEAD y git status no detectan una modificación del contenido de un archivo sin seguimiento cuya ruta no cambia. Esto puede declarar no-progress o error de host ante trabajo real. Contrasta el contenido pertinente de archivos nuevos del plan, de modo acotado y sin seguir enlaces, sin exponer texto, evitando coste en archivos grandes, directorios, rutas ignoradas y fuera del árbol. Conserva la regla de fallo ante lecturas incompletas y el freno cuando el contenido no cambia. Comprueba con pruebas deterministas las modificaciones de igual tamaño, los turnos sin cambios, errores y límites pertinentes. Segunda unidad de la entrega del conductor, objetivo hasta 240 líneas revisables incluidas pruebas y change.md. El límite de 400 es para las dos unidades juntas. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si añades módulos comprueba el inventario K1 antes de la batería. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Usa bin/ospec de este checkout también para cerrar, pues el conductor del proyecto exige la nueva identidad local del cierre que no escribe el plugin instalado. Para no archivar sin la identidad de cierre, desde la primera invocación usa siempre permisos del host fuera del sandbox para bin/ospec check y bin/ospec close (también con --close, --json y escrituras Git). Comprobar checks_cover y que se escribió el comprobante. Si falla el check local completo, detente y avisa sin reintentar. No edites nada del lote anterior. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Comparar en memoria los bytes de archivos regulares nuevos que coinciden con el plan y con la salida delimitada por NUL de git status. Para acotar el coste por lectura, limitar a 128 archivos, 1 MiB por archivo y 8 MiB en total. Ante una lectura incompleta no acreditar avance de un corte.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T15:16:09.012Z)
- ev-2: repro-run-pair for repro-test (2026-12-28T15:16:52.965Z)
- ev-3: repro-run-pair for repro-test (2026-12-28T15:17:49.977Z)
- ev-4: check-run for checks-pass (2026-12-28T15:20:07.827Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-28T15:20:07.827Z)
- ev-6: living-doc-current for living-doc (2026-12-28T15:20:08.035Z)
<!-- ospec:evidence:end -->
