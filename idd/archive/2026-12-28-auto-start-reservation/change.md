# auto-start-reservation

## Intent and acceptance

Reservar en exclusiva el inicio de auto durante las comprobaciones

Acceptance: Inicio visible y cancelable, recuperable tras interrupción, sin admisión en fallo ni cambio de base o limpieza.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T10:26:27.684Z):

> Resuelve el hallazgo del juez #3792 como bug auto-start-reservation. Mientras startRun ejecuta sus verificaciones largas aún no se ve el lote en status y dos inicios pueden competir. Reserva de manera exclusiva antes de la espera, permite ver el inicio y pedir stop de forma segura, revalida rama, base y limpieza al terminar. Libera sin dañar otro arranque ante fallos. Aísla las pruebas de carrera y cancelación, incluye recuperación tras interrupción y respeta los contratos de auto. Evita mezclar la sincronización entre worktrees y la medición de todas las fases, que son unidades distintas. Existe el contrato de no crear un lote si falla la comprobación inicial. Distingue la reserva temporal de un lote ya admitido y preserva el rechazo sin lote fantasma. Usa siempre bin/ospec de este checkout para el ciclo completo, especialmente el cierre: el plugin local 2.241.0 aún no escribe la identidad de cierre requerida por el conductor nuevo. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Usa bin/ospec de este checkout también para cerrar, pues el conductor del proyecto exige la nueva identidad local del cierre que no escribe el plugin instalado. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-start.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Reservar el inicio en .ospec con un identificador aleatorio y el PID antes de la espera. La parada y la admisión compiten por renombrar la misma entrada. Solo el ganador puede publicar el lote o cancelar ese inicio.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T10:36:33.329Z)
- ev-2: repro-run-pair for repro-test (2026-12-28T10:40:34.315Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-28T10:42:33.485Z)
- ev-4: check-run for checks-pass (2026-12-28T11:07:59.843Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-28T11:07:59.843Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-28T11:07:59.843Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-28T11:08:42.781Z)
- ev-8: living-doc-current for living-doc (2026-12-28T11:08:53.815Z)
<!-- ospec:evidence:end -->
