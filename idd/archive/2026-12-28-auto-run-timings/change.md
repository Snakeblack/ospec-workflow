# auto-run-timings

## Intent and acceptance

Distinguir comprobación inicial, turnos y espera en auto status

Acceptance: Mostrar en texto y JSON milisegundos de comprobación, turnos comunicados y espera sin duplicarla al reanudar, preservando registros anteriores y controles.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T16:34:45.489Z):

> Resuelve solo el hallazgo del juez #3800 como auto-run-timings. El conductor pierde wall_ms del host y el tiempo de admisión, y no separa la espera al pausar o bloquearse. Por ello un lote con horas esperando autorización parece haber estado ejecutando turnos todo ese tiempo. Comprueba su vigencia. Mide de forma sencilla y verificable la duración de la comprobación inicial, el total de turnos comunicados por el host y la espera bloqueada o en pausa, sin contarla dos veces al reanudar. Permite distinguir estos datos en bin/ospec auto status y JSON. Las métricas son informativas y no sustituyen evidencias ni alteran límites, decisiones, permisos, tokens, costes, tiempos de corte ni la semántica de la cola. Mantén compatibilidad de lectura y reanudación de registros anteriores, no inventes tiempos para datos desconocidos. No guardes más transcripciones. Pruebas deterministas con relojes controlados, cortes, pausa, bloqueo y reanudación. Evita rediseñar el protocolo. Contrato REQ-idd-031 y manual en la misma unidad. Aplica la clasificación IDD que corresponda a la extensión de las métricas. Si es feature, emplea TDD con evidencia roja y verde según IDD. Incluye la comprobación de compatibilidad si se deriva. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si añades módulos comprueba el inventario K1 antes de la batería. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Usa bin/ospec de este checkout también para cerrar, pues el conductor del proyecto exige la nueva identidad local del cierre que no escribe el plugin instalado. Para no archivar sin la identidad de cierre, desde la primera invocación usa siempre permisos del host fuera del sandbox para bin/ospec check y bin/ospec close (también con --close, --json y escrituras Git). Comprobar checks_cover y que se escribió el comprobante. Si falla el check local completo, detente y avisa sin reintentar. No edites nada del lote anterior. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.

Answer 1 — open-facts, delegated, run auto-20261228-163354, 2026-12-28T16:34:54.783Z:

> ¿Qué valor en milisegundos muestra auto status durante una espera abierta? → Incluir la espera en curso al consultar: permite ver la demora sin escribir el registro
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Guardar tiempos opcionales por lote y calcular la espera abierta al consultar el estado. Consolidar el intervalo al reanudar o detener sin modificar los registros antiguos ni decidir con estas métricas.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-28T16:43:28.056Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-28T16:43:28.056Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-28T16:43:28.056Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-28T16:44:25.036Z)
- ev-5: living-doc-current for living-doc (2026-12-28T16:44:31.843Z)
<!-- ospec:evidence:end -->
