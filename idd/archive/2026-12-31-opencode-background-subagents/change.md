# opencode-background-subagents

## Intent and acceptance

Coordinar revisiones en paralelo y fin de turno en OpenCode 2.3+

Acceptance: El orquestador lanza juntos los especialistas independientes y espera sus resultados. Solo la raíz sin subagentes pendientes ejecuta Stop una vez, con compatibilidad previa y huella exacta del plugin.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T23:26:18.126Z):

> En OpenCode 2.3+ lanzar revisiones independientes en paralelo cuando corresponda, manteniendo el orden de las dependientes, coordinar el aviso de seguir y el contador .ospec/turns para no contar ni continuar mientras trabajen los subagentes. Confirmado en tipos oficiales @opencode/plugin 2.3.0, 2.5.1 y 2.7.0: ctx.session.hook("experimental.idle",...) con background de {kind:"subagent",sessionID,childSessionID,agent,description}. Cuando termina un hijo directo se despierta su padre y recibe otro idle, pero no se garantiza con nietos. No hay idle en interrupción o error. Mantener compatibilidad con versiones previas, root-only y los límites y protecciones de E1.146/E1.148, huella exacta de auto-host-opencode y golden.

Answer 1 — open-facts, user, 2026-12-31T00:11:19.535Z:

> ¿Cómo tratar en OpenCode 2.3+ un fin de ejecución sin idle fiable, incluida una interrupción o un error? → Opción 1. Omitir Stop hasta un idle fiable sin subagentes para evitar avisos y recuentos prematuros.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/proteccion/hooks.md`, `openspec/specs/generator/spec.md`, `openspec/specs/hooks/spec.md`, `scripts/configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/configure/validate-opencode.js`, `scripts/configure/validate-opencode.test.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/target-profiles/opencode-plugin.js`, `scripts/lib/target-profiles/opencode-plugin.test.js`, `scripts/lib/target-profiles/opencode.js`
<!-- ospec:plan:end -->

El orquestador espera todos los resultados antes de fijar los hallazgos. El puente anuncia el paralelismo en la descripción de la herramienta `subagent` que ya tiene el orquestador, sin ampliar permisos ni cambiar el contexto de los revisores.

## Decisions

<!-- ospec:decisions:start -->
- En 2.3+ solo experimental.idle sin subagentes ejecuta Stop. Los nietos también lo aplazan hasta otra activación de la raíz, aunque su fin solo despierte al padre.
- Solo se solapan especialistas de un mismo despacho run-lenses de planLineageGate, sin adelantar la corrección.
<!-- ospec:decisions:end -->

La versión del servicio determina la señal de fin de turno. OpenCode 1.x conserva `session.idle` y 2.0–2.2 conservan los eventos de ejecución. Con versión desconocida las revisiones van en serie y el puente de 2.x exige un `experimental.idle` fiable. Mientras espera, conserva `stop_hook_active` para evitar que una continuación vuelva a pedir seguir.

El validador compara el puente completo con la fuente generada tras normalizar CRLF. Así detecta si el callback omite la comprobación de subagentes aunque la función siga presente. El conductor de `auto` comprueba la huella exacta sin ejecutar el archivo inspeccionado.

## Evidence

Las pruebas simulan dos revisores, su finalización en distinto orden y turnos posteriores. Comprueban el contador en disco, el aviso de seguir y la denegación de herramientas si falla el registro de `experimental.idle`.

La ejecución `run-14` registró 6008 pruebas pasadas, 0 fallos y 11 omitidas. La validación de la corrección `F-ba606eac54bef72e` quedó registrada sin regresiones en `ev-6`.

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-31T00:22:31.228Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-31T00:22:31.228Z)
- ev-3: frozen-review for trust-review (2026-12-31T00:25:00.982Z, relayed)
- ev-4: check-run for checks-pass (2026-12-31T00:27:49.658Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-31T00:27:49.658Z)
- ev-6: frozen-review for trust-review (2026-12-31T00:28:38.112Z, relayed)
- ev-7: living-doc-current for living-doc (2026-12-31T00:29:54.390Z)
<!-- ospec:evidence:end -->
