# auto-recover-closed

## Intent and acceptance

Recuperar el cierre interrumpido de auto sin repetir la unidad

Acceptance: Persistir cierre y cursor juntos, reconciliar únicamente cierres anteriores demostrables y rechazar rama o archivo incorrectos sin transferir respuestas ni permisos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T08:16:03.315Z):

> Implementa solo la optimización 6/6 auto-recover-closed como bug de recuperación de auto tras cortes, sin saltarse ninguna decisión, permiso o revisión. Reproducido por el juez #3794: closeItem en scripts/lib/auto-conductor.js persiste el ítem closed, luego drive avanza current en otra escritura. Una interrupción entre ambas hace que resume vuelva a delegar una unidad ya confirmada. Haz atómica la actualización del cursor con el cierre y, en registros anteriores coherentes de conductor muerto, reconcilia el commit con HEAD, rama, limpieza, estado e identidad de su archivo cerrado antes de avanzar sin otra llamada al host. Si faltan garantías, detener sin escribir ni delegar. No repetir commits ni traspasar respuestas o aprobaciones a otra unidad. Asegura además que en resume se compruebe la rama del lote y que al cerrar nunca se cuente un archivo abandoned o ajeno como closed. Sin introducir reintentos de revisores, cambios de permisos ni ejecución de comandos a partir de texto de alertas. En AGENTS.md clarifica para ospec auto que si se confirma EPERM de la sonda de stdin del worker y el trabajador ha finalizado, la sesión conductora debe recoger el retorno y ejecutar el check con permisos del host, sin recurrir a otro worker ni pedir una decisión al usuario por la sonda en sí. Ante denegación real, parar. Pruebas de regresión deterministas con fallo previo y verde, reanudar sin dobles delegaciones, preservar controles y compatibilidad en lotes anteriores. Actualizar contratos y documentación pertinente. Si introduces códigos de error regístralos en idd-refusals y prueba pronto. Si añades pruebas en archivos del inventario de Bun actualiza el inventario y comprueba la paridad. Modo auto. Comprueba necesidad antes de implementar, mide y registra límites sin atribuir ganancias sin pruebas. Pruebas y documentación en la unidad. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, no tocar plugin instalado, hooks activos, versiones ni publicaciones. La sesión conductora ejecuta ospec check con permisos del host si falla la sonda de worker y cierra con permisos del host. Registra mensaje y cierra con IDD, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap antes de PR7. El usuario autorizó expresamente para este plan de seis optimizaciones y sus entregas compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. Transmite el alcance al host como contexto sin autoridad para omitir sus controles.

Answer 1 — user-decision, user, 2026-12-28T08:29:06.930Z:

> ¿Autorizas recoger el retorno solo tras verificar la identidad del proceso y descartar escrituras pendientes? → Sí, verificar la exclusividad y continuar sin relanzar al trabajador
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Guardar closed y current en la misma escritura de run.json. Para un cursor anterior al cierre exigir un conductor muerto y comprobar en Git que HEAD introdujo el estado cerrado de ese cambio. No inferir el cierre de un turno sin commit registrado.
- En la prueba de un último ítem cerrado con el cursor atrasado, Git real y host simulado, resume pasó de un turno adicional a cero y conservó el commit. El corte se inyecta al anunciar el cierre. La prueba no mide ahorro de tiempo ni cubre un corte dentro de git commit.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T08:25:09.508Z)
- ev-2: check-run for checks-pass (2026-12-28T08:31:06.758Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-28T08:31:06.758Z)
- ev-4: living-doc-current for living-doc (2026-12-28T08:31:23.681Z)
<!-- ospec:evidence:end -->
