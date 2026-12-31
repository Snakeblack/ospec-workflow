# opencode-event-parity

## Intent and acceptance

Actualizar contexto y conectar compactación, fin de subagente y workspace federado en OpenCode 2

Acceptance: Al reanudar se actualiza o retira la lista. Compaction ejecuta pre-compact y solo un resultado final correlacionado llega al productor Node de recibos y CX1. La federación usa Node y se conservan guard, Stop y compatibilidad.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-31T06:51:57.828Z):

> E1.152 opencode-event-parity según docs/roadmaps/harness-evolution.md, en auto. Una entrega coherente para los eventos del plugin OpenCode 2, sin E1.153. Cubrir reanudación en el mismo proceso (incluido retirar lista obsoleta), pre-compact, fin de subagente con recibos de revisión y CX1 y workspace federado por Node, sin debilitar guard ni Stop ni compatibilidad. Datos observados en Linux por el conductor con CLI 2.5.1 aislada y respuestas ficticias: session.created data.sessionID parentID agent, session.step.started assistantMessageID agent, session.text.ended assistantMessageID ordinal text, session.execution.succeeded sessionID del hijo, luego experimental.job.updated data.info con kind subagent, status completed, sessionID padre, childSessionID y agent. No confiar en etiquetas de texto sintéticas ni mezclar hijos. @opencode/plugin 2.5.1 declara ctx.session.hook("compaction", callback). El conductor hará las verificaciones en vivo de estos cambios, no las des por realizadas. Pruebas simuladas multiplataforma, actualizar golden generado, documentación y roadmap con precisión. Registrar seguridad, presupuesto 400 líneas revisables incluidas pruebas y change.md, sin debilitar garantías.

Answer 1 — open-facts, user, 2026-12-31T08:34:13.922Z:

> ¿Qué hacer si falta la confirmación completed del trabajo tras session.execution.succeeded del hijo? → Opción 5 («si hagamos la 5 y autorizo»): combinar eventos, registro acotado de pendientes, consulta del estado real cuando exista API accesible y recuperación solo verificable, sin duplicados. Si no se confirma, dejar pendiente sin SubagentStop, diagnóstico útil y liberar recursos de forma controlada.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/hooks-runtime/spec.md`, `openspec/specs/hooks/spec.md`, `scripts/configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/opencode-config.js`, `scripts/lib/target-profiles/opencode-plugin.js`, `scripts/lib/target-profiles/opencode-plugin.test.js`, `scripts/lib/yaml-lite.js`
<!-- ospec:plan:end -->

Se amplió el hook de Node para comprobar la identidad y revisión del cambio al confirmar. El instalador de prueba prepara los seis hooks. La evaluación de resiliencia conserva la huella v1 y fija en v2 la nueva expectativa para OpenCode con hooks.

## Decisions

<!-- ospec:decisions:start -->
- Correlacionar por hijo, padre, agente y último mensaje del asistente antes de pasar el texto al hook de Node. Mantener el fin de turno independiente.
- Mantener en memoria pendientes acotados, recuperar solo con un trabajo completed inequívoco del host y diagnosticar caducidad sin exponer texto.
<!-- ospec:decisions:end -->

Cada prompt de la raíz vuelve a leer `additionalContext` (la cita de la línea 281 pasó a la 299). El plugin retira la lista vacía y conserva la anterior si falla el hook. La compactación no sustituye el resumen del host.

El recibo de revisión es independiente de CX1. La proyección exige que siga activo un único cambio local, con la misma identidad y contenido que al crear el hijo. La revisión se contrasta bajo bloqueo para que una respuesta tardía no sobrescriba un fallo posterior. Los pendientes caducan cinco minutos después del éxito del hijo. El filtro de Bloom evita repeticiones en el mismo proceso a costa de poder omitir un resultado.

## Evidence

El conductor verificó en Linux con perfiles aislados y respuestas sintéticas que OpenCode 2.5.1 y 2.7.0 incorporaron el segundo cambio al reanudar con `--session` en el mismo servicio y guardaron el recibo de revisión. En 2.5.1 comprobó los resúmenes al compactar y la ausencia de recibo al suprimir `completed`. La consulta opcional de trabajos solo estuvo disponible en simulación.

`run-43` registró 6022 pruebas pasadas, 0 fallos y 11 omitidas. La validación de la revisión sucesora confirmó la resolución de ambos hallazgos sin detectar regresiones (`ev-11`).

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-31T08:43:36.589Z)
- ev-2: check-run for checks-pass (2026-12-31T08:47:29.285Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-31T08:47:29.285Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-31T08:47:45.071Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-31T08:55:40.188Z)
- ev-6: check-run for checks-pass (2026-12-31T08:57:57.774Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-31T08:57:57.774Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-31T09:03:02.243Z)
- ev-9: check-run for checks-pass (2026-12-31T09:05:18.120Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-31T09:05:18.120Z)
- ev-11: frozen-review for trust-review (2026-12-31T09:06:54.287Z, relayed)
- ev-12: living-doc-current for living-doc (2026-12-31T09:08:23.067Z)
<!-- ospec:evidence:end -->
