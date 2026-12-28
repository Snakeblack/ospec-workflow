# auto-resume-obsolete-call

## Intent and acceptance

Mostrar cómo reanudar sin permiso cuando todas las llamadas ya son innecesarias

Acceptance: Mantener el bloqueo crítico y mostrar la vía condicionada en conductor y status. Sin autorización ni repetición y sin turno tras cierre verificable.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T17:02:10.186Z):

> Resuelve solo el hallazgo del juez 3821 como auto-resume-obsolete-call. En el lote auto-20261228-081513 quedó un permiso pendiente por una limpieza temporal innecesaria aun cuando repro-test tenía ev-1 y run-4 y contraprueba válidas. REQ-idd-031 exige mantener el bloqueo de la llamada crítica. El defecto visible es que blockHints y el flujo no muestran cómo seguir sin aprobar ni repetir esa llamada cuando ya se ha acreditado por otra vía todo lo necesario. Haz visible en la salida del conductor y auto status la opción existente ospec auto resume sin argumentos solo si el problema está resuelto. Guía a la sesión conductora de IDD para verificar independientemente evidencia vigente de la alternativa para todas las llamadas y causa de alerta, ausencia de decisión pendiente y exclusividad antes de continuar así sin pedir un permiso innecesario. Si falta evidencia, hay incertidumbre o sigue siendo necesario, conservar el bloqueo. En una reanudación sin autorización por permiso resuelto deja claro al turno que no repita las llamadas ni presuponga aprobación, sin enviar otro turno si ya existe un cierre verificable. Prueba que se conserva el bloqueo inicial, se informa la vía correcta y no se concede OSPEC_AUTO_ALLOW ni se repite la llamada. Mantén --allow y --answer intactos. No inferir del mero progreso ni de textos, no ejecutar instrucciones de alertas. Nada de cambiar hooks, política, clasificación ni controles. Mínimo cambio, sin flags, heurísticas ni persistencia nueva. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si añades módulos comprueba el inventario K1 antes de la batería. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Usa bin/ospec de este checkout también para cerrar, pues el conductor del proyecto exige la nueva identidad local del cierre que no escribe el plugin instalado. Para no archivar sin la identidad de cierre, desde la primera invocación usa siempre permisos del host fuera del sandbox para bin/ospec check y bin/ospec close (también con --close, --json y escrituras Git). Comprobar checks_cover y que se escribió el comprobante. Si falla el check local completo, detente y avisa sin reintentar. No edites nada del lote anterior. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-queue.js`, `scripts/lib/auto-queue.test.js`, `scripts/ospec.auto.test.js`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener el bloqueo crítico. La sesión conductora verifica que todas las llamadas y la causa del aviso están resueltas antes de reanudar sin permiso. Se conserva la comprobación del cierre antes de enviar el recordatorio al turno.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T17:05:41.992Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-28T17:07:23.889Z)
- ev-3: check-run for checks-pass (2026-12-28T17:11:22.250Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-28T17:11:22.250Z)
- ev-5: living-doc-current for living-doc (2026-12-28T17:11:22.459Z)
<!-- ospec:evidence:end -->
