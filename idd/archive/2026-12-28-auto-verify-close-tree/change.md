# auto-verify-close-tree

## Intent and acceptance

Confirmar en auto solo el árbol que dejó el cierre IDD

Acceptance: El conductor rechaza cambios posteriores sin perder índice ni trabajo y confirma solo el árbol de cierre con hooks y recuperación intactos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T09:42:45.620Z):

> Resuelve el hallazgo del juez #3791 como bug auto-verify-close-tree. El cambio anterior protege el commit durante interrupciones. Sigue pendiente impedir que el conductor incluya archivos alterados o nuevos entre el cierre IDD y el commit. Reproducido con Git real: tras obtener checks_cover.tree de ospec close una sesión añade later.txt, el conductor hace git add -A y confirma un árbol distinto. Vincula el árbol verificado de cierre al lote y al archivo mediante un mecanismo mínimo de identidad, valida el candidato antes de tocar el índice real (reutiliza snapshotTree si procede) y evita confirmar un árbol distinto incluso si el contenido cambia entre pasos. Conserva el índice real y el trabajo ante discrepancias, no pierdas ediciones concurrentes, mantén los hooks de Git, y falla de forma segura si no hay certeza. Cubre regresión aislada con Git real y casos de compatibilidad. Actualiza el contrato pertinente y no debilites los controles de recuperación. Evalúa el impacto real antes de editar. El árbol devuelto por checks_cover no persiste hoy en state.yaml. Respeta las exclusiones de recibos locales y el caso de cierre sin cobertura, sin confundir identidad con evidencia de pruebas. Si hubiera un cambio en el contrato de CLI que requiera revisión, respeta IDD. Deja visible en la salida de cierre el árbol acreditado y recuentos para la entrega. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-run.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Guardar localmente por lote y posición la identidad del archivo y árbol del cierre verificado, independiente de la cobertura. Usar un índice privado y conservar el trabajo concurrente.
- Git crea el commit con HEAD privado. Tras validar el objeto y el índice bajo bloqueo, update-ref exige el padre registrado. Un corte entre la referencia y el índice conserva la intención para comprobar el resultado.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T09:48:31.947Z)
- ev-2: repro-run-pair for repro-test (2026-12-28T09:51:38.041Z)
- ev-3: check-run for checks-pass (2026-12-28T09:54:06.557Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-28T09:54:06.557Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-28T09:54:06.557Z)
- ev-6: migration-test for migration-compat-and-test (2026-12-28T09:54:21.188Z)
- ev-7: living-doc-current for living-doc (2026-12-28T09:54:34.828Z)
<!-- ospec:evidence:end -->
