# execution-diagnostics

## Intent and acceptance

E1.200. Explicar la reanudación de delegaciones en ospec next y ospec status.

Acceptance: Ambas órdenes coinciden al cambiar de sesión sobre operación, inicio, causa, trabajo conservado y condición para continuar. Respetan decisiones y despachos consumidos, user-decision y auto alert, sin revelar credenciales, conversaciones ni código.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T20:50:07.033Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T20:53:18.151Z:

> ¿Cuándo mostrar el diagnóstico en la salida de texto de next y status si también está disponible en JSON? → Solo al retomar una operación pendiente o bloqueada: evita repetir información en el flujo normal.

Answer 2 — user-decision, user, 2026-12-21T21:03:33.854Z:

> ¿Cómo continuar E1.200 tras interrumpir ospec check con siete archivos fallidos y bloqueos de Git y stdin en el sandbox de idd-worker? → Repetir en el host con TMPDIR privado en /home: permite comprobar el árbol actual sin las restricciones detectadas ni borrar históricos.

Answer 3 — user-decision, user, 2026-12-21T21:06:25.523Z:

> ¿Cómo seguir tras los dos fallos de E1.200 en el host, en el hook de sesión y el escaneo de secretos? → Corregir ambos y repetir en el host: admitir revisiones resumidas y cambiar el ejemplo sintético sin relajar controles. Tratar después el sandbox en un cambio separado.

Answer 4 — user-decision, user, 2026-12-21T21:14:29.082Z:

> ¿Cómo continuar tras el fallo de la sonda de Marketplace que pierde TMPDIR con la cuota de /tmp agotada? → Trasladar a /home hasta 256 MiB de temporales propios de bench-agy de más de 24 horas: verificar antes su origen, inactividad e integridad, conservar la copia privada y repetir la batería sin modificar E1.200. Aislar la sonda en el cambio siguiente.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/delegation-outcomes.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-review.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Derivar un diagnóstico común de solo lectura para next y status a partir de la petición vigente. En next --reconcile añadir solo para esa lectura los hechos observados por el host y la acción que ya permite la reconciliación. Usar códigos cerrados, huellas y recuentos sin copiar texto libre. Mostrar en texto solo lo pendiente o bloqueado.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-21T21:05:14.470Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-21T21:11:57.082Z)
- ev-3: check-run for checks-pass (2026-12-21T21:18:28.009Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-21T21:18:28.009Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-21T21:18:28.009Z)
- ev-6: living-doc-current for living-doc (2026-12-21T21:18:41.142Z)
<!-- ospec:evidence:end -->
