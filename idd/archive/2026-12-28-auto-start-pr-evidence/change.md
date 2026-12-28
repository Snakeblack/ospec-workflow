# auto-start-pr-evidence

## Intent and acceptance

Reconocer en el arranque local la validación completa de PR reutilizada por main

Acceptance: Omitir solo el check inicial si el push directo o la PR original acreditan toda la validación reciente del árbol. Conservar el check ante dudas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T11:30:50.973Z):

> Resuelve solo el hallazgo del juez #3804 como optimización del arranque local de desarrollo auto-start-pr-evidence. Actualmente .github/auto-start.js vuelve a ejecutar la batería local cuando el último push oficial y reciente de main reutilizó la validación completa del mismo árbol de una PR (ejemplo #762). Evita repetirla solo si se verifica la ejecución original completa. Reutiliza validatedRun y las comprobaciones existentes, sin aceptar por sí misma una matriz omitida. Conserva la ruta directa, las restricciones de origen, vigencia de 24 horas, SHA, árbol, padres exactos, controles, intentos, jobs y cobertura. Nunca envíes identificadores del checkout no contrastados a la red. Hazlo de manera acotada con datos oficiales y endpoints fijos, sin cambiar el workflow ni el plugin distribuido. Ante cualquier duda conserva comprobaciones locales. No cambies la evidencia de cierre. Cubre rutas positivas y negativas con pruebas locales deterministas y documenta el criterio, actualiza el inventario de Bun si corresponde y verifica la paridad. Si la evidencia disponible no es fiable para omitir el check no debilites las garantías. Ya se midieron dos esperas locales de ~104 s en #762 y #763 al no reconocerse la matriz de PR. Comprueba ruta y límites sin atribuir ganancias sin prueba. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Usa bin/ospec de este checkout también para cerrar, pues el conductor del proyecto exige la nueva identidad local del cierre que no escribe el plugin instalado. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/auto-start.js`, `CONTRIBUTING.md`, `openspec/specs/idd/spec.md`, `scripts/ci/reuse-validation.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Ampliar la prueba REQ-idd-031 sin cambiar el número de casos de Bun. Verificar los dos intentos iniciales dentro de 24 h. Usar exclusivamente datos ya contrastados con GitHub y Git sin reemplazos.
- Limitar la ruta de PR a los tres trabajos observados en el push de #762. Reutilizar su respuesta oficial en validatedRun y enlazar la ejecución que pasó la matriz. Si falta una prueba se ejecuta el check local.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T11:35:13.236Z)
- ev-2: repro-run-pair for repro-test (2026-12-28T11:36:36.848Z)
- ev-3: check-run for checks-pass (2026-12-28T11:39:05.426Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-28T11:39:54.203Z)
- ev-5: living-doc-current for living-doc (2026-12-28T11:40:01.894Z)
<!-- ospec:evidence:end -->
