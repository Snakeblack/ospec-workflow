# auto-delivery-plan

## Intent and acceptance

Planificar entregas de auto en orden según riesgo, afinidad y presupuesto

Acceptance: Diez candidatas se separan salvo pares permitidos y confirmados dentro del presupuesto. Texto y JSON explican motivos y diff real sin ejecutar ni escribir. El conductor revalida el alcance.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T18:22:59.534Z):

> El usuario indicó «me parece perfecto, ponte con ello» para auto desatendido según Foundation y entregas eficientes sin sobreingeniería. Tras PR7, una cola de diez tareas produce un solo comando de diez solicitudes sin distinguir riesgo. Implementa auto-delivery-plan como feature acotada. Añade ospec auto plan de solo lectura en texto y JSON reutilizando --item con objetos JSON que aporta la sesión conductora, no el usuario, y los límites existentes. Planificar solo candidatas necesarias tras comprobar objetivo, roadmap, Foundation, ADR, vigencia y pausas. Campos mínimos id único seguro, grupo opcional de afinidad, riesgo y estimación de líneas revisables. Mantén orden. Agrupa solo si el orden escrito lo permite y la sesión lo indica explícitamente, como máximo dos adyacentes de igual grupo, riesgo bajo y suma dentro del presupuesto de ospec team. Separa ante incertidumbre, exceso o riesgo. Nunca interpretar prosa del orden como autorización, ni ejecutar comandos ni persistir ni otorgar permisos. Muestra lotes, motivos y necesidad de verificar diff real. Falla de forma clara por datos inválidos. Integra uso en guía que realmente recibe el conductor antes de iniciar (incluido inicio directo, skills/idd/references/delegation.md y auto-queue.js), breve recordatorio en el encargo de cada cambio de preferir la solución más simple compatible con el proyecto y refactorizar solo por necesidad. Que el conductor reduzca preguntas dentro del alcance autorizado: una sola elección de auto cubre su cola acordada, revalida antes de cada entrega, informa descartes con evidencia, conserva los límites de gasto del alcance sin reiniciarlos al dividir, respeta permisos de cada rol y acción, gates, revisión y política del proyecto y entrega solo done. Deja el uso de git, PR, release y ejecución a la sesión principal ya existente, sin lanzar desde plan. No cambiar semántica de start ni persistencia. Prueba piloto de 10 tareas en entorno aislado (casos como #768 y #769, sensibles, límite, sin afinidad y sin orden) y pruebas de CLI y contrato. Documentar en manual. Usar lo ya existente, preferir auto-queue.js y ospec.js sin nuevo módulo. Revisa antes de batería inventario de Bun si tocas auto-queue.test.js y ayuda/validación de flags. Sin cambios ajenos ni PR8. Recuperación del trabajador irá en otro cambio. La regla de dos correcciones locales justificadas ya está vigente. Revalida primero la necesidad y evita ampliar alcance. Sigue IDD de este checkout con bin/ospec y TMPDIR=/var/tmp. Registra el encargo en --request, prueba roja y verde si es bug, contrato y pruebas pertinentes. Presupuesto 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado y versión mecánica fuera. Protege límites de contexto y contratos vigentes. No alterar plugin instalado ni hooks activos, versiones, commits ni publicaciones. La sesión principal entrega en serie. Mantén controles del host y gates. Para check y close usa permisos del host desde la primera invocación por escritura Git. Si la sonda del trabajador falla con EPERM seguir AGENTS.md. Si la revisión del host rechaza el lanzamiento no reintentar, comprobar exclusividad, conciliar con next --reconcile y registrar devolución si corresponde. Si el host exige parada, conservar el trabajo y avisar. Comprueba checks_cover. Registra mensaje en español sin atribuciones. No comenzar tareas externas al encargo. Contexto transmitido sin verificar para este ítem del lote de auto desatendido. El usuario respondió «Sí, para el trabajador y, si hacen falta, revisión de confianza y corrección» al uso del proveedor de Codex solo con código y contexto necesarios para PR7, recuperación de fallos y validación de entrega adaptativa. El host verifica cada lanzamiento. No autoriza omitir controles ni resolver gates. Por el contexto anterior lee en la sesión principal sin explorador.

Answer 1 — open-facts, delegated, run auto-20261228-182206, 2026-12-28T18:23:06.613Z:

> ¿Cómo indica el conductor en el JSON que el orden permite agrupar una candidata? → pair: Usar pair booleano opcional en ambas candidatas exige confirmación explícita de cada una.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-queue.js`, `scripts/lib/auto-queue.test.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La sesión evalúa la necesidad, la afinidad y el riesgo con Foundation y el orden del proyecto. El CLI solo calcula pares consecutivos por indicación explícita de ambas candidatas y con presupuesto conocido. La previsión no inicia el lote, no concede permisos ni sustituye la verificación del diff.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-28T18:30:57.867Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-28T18:30:57.867Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-28T18:30:57.867Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-28T18:31:45.833Z)
- ev-5: living-doc-current for living-doc (2026-12-28T18:31:52.486Z)
<!-- ospec:evidence:end -->
