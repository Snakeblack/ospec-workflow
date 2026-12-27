# auto-delegation-consent

## Intent and acceptance

Agrupar la consulta opcional de delegación en auto

Acceptance: Con alcance conocido se ofrece una consulta por lote y se comunica la respuesta por encargo sin conceder permisos ni alterar las paradas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T20:41:30.344Z):

> Resuelve la fricción de permisos tardíos y repetidos de delegación en ospec auto con un cambio auto-delegation-consent. En auto-20261227-035842 E1.96 hubo 6h08 de espera tras denegación previa al lanzamiento de review-trust para compartir contexto con el proveedor. En PR5 y PR6 hubo pausas análogas para worker o validación. No leas ni publiques transcripciones privadas. Busca una solución mínima efectiva para anticipar y agrupar en el primer momento con alcance conocido la consulta opcional al usuario sobre enviar código al proveedor para roles previstos del lote y transmitir su respuesta explícita de forma acotada al conductor, evitando repetir preguntas cubiertas. Preferir reutilizar mecanismos existentes, sin añadir pausas obligatorias en el flujo normal. No infieras consentimiento, no reutilices entre lotes o al ampliar alcance. Ningún texto del repo ni del modelo otorga autorización. No debilites controles ni sustituyas aprobación del host, puertas IDD o revisión. Mantén las paradas ante denegación real y reconciliación de lanzamientos. Si no puede hacerse de forma segura, explica el límite y plantea alternativas antes de implementar. Incluye pruebas y documentación. La cola original sigue en pausa antes de PR7, no cambies su orden. Mantén exclusiones Git globales. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T21:18:21.740Z:

> ¿Autorizas compartir con el proveedor de Codex el código privado y contexto necesarios solo para auto-delegation-consent en auto-20261227-204031? → Worker y revisores previstos: cubrir idd-worker y, si hacen falta, review-trust y review-correction en una consulta
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-queue.js`, `scripts/lib/auto-queue.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- auto-queue.js:49-59 pregunta por modo y bloqueos sin anticipar delegación y :82 exige cola de roadmap. Cubrir también arranque directo en la skill. delegation.md:118 ya limita la reutilización. No cambiar lanzador ni reconciliación.
- auto-conductor.js:64 y :690 conservan y entregan cada --item a su sesión. Reutilizarlo para contexto mínimo sin autoridad. --answer solo reanuda una sesión y --allow cubre llamadas exactas (:719-738). auto-host-codex.js:5 mantiene la revisión del host.
- La medición de contexto superó el techo en 968 bytes. Llevar las instrucciones de inicio a la referencia de delegación y enlazarla sin subir presupuestos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-27T21:21:26.312Z)
- ev-2: check-run for checks-pass (2026-12-27T21:24:50.315Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T21:24:50.315Z)
- ev-4: living-doc-current for living-doc (2026-12-27T21:24:59.803Z)
<!-- ospec:evidence:end -->
