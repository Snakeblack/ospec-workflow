# auto-permission-cursor

## Intent and acceptance

En la ejecución automática sobre Cursor, una llamada aprobada con ospec auto resume --allow vuelve a denegarse: Cursor pasa cada orden por preToolUse y por beforeShellExecution (y cada lectura por preToolUse y beforeReadFile), y el lanzador adapta cada forma a una entrada distinta, así que la clave aprobada solo casa con una y la ejecución para en bucle

Acceptance: Con cursor-agent -p y la marca de la ejecución, una orden normal corre, un ask crítico para la ejecución con su petición, un deny se bloquea y, tras --allow, la orden o la lectura aprobada corre pasando por los dos hooks; un test de contrato por caso con las entradas reales de Cursor, y docs/target-capabilities.md lo dice para Cursor con la versión verificada

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-02T21:31:15.163Z):

> continua

Answer 1 — open-facts, user, 2026-12-02T21:40:10.592Z:

> toda las recomendadas

Answer 2 — retract persistent-data, user, 2026-12-03T22:41:26.122Z:

> todas las recomendados, pero continuamls en otra sesion
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/ospec-hooks-launch.test.js`, `scripts/hooks/pre-tool-use-auto-cursor.test.js`, `scripts/hooks/pre-tool-use-auto.test.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-host-cursor.js`, `scripts/lib/auto-host-cursor.test.js`, `scripts/lib/idd-refusals.js`
<!-- ospec:plan:end -->

Los tests de contrato con las entradas reales de Cursor quedaron en su propio fichero, `scripts/hooks/pre-tool-use-auto-cursor.test.js`; `scripts/hooks/pre-tool-use-auto.test.js`, previsto al principio, no cambia.

## Decisions

<!-- ospec:decisions:start -->
- El lanzador da a los dos hooks de Cursor que ven una misma llamada la misma entrada: una orden es {command, cwd} (preToolUse pierde el timeout, que beforeShellExecution no recibe) y una lectura es {file_path}; así la clave aprobada casa con ambos y sigue atando qué corre y dónde. Si Cursor añade otro campo, las claves dejan de casar y la llamada se bloquea.
- Antes del primer turno en Cursor, y al reanudar, el conductor ejecuta cada hook preToolUse de ospec configurado (~/.cursor/hooks.json y .cursor/hooks.json del repositorio) con una llamada crítica sintética y la marca de un directorio temporal; si ninguno la deniega dejando su petición, la ejecución se niega con host-guard y dice cómo actualizar ospec en Cursor.
- Un turno de Cursor cuyo proceso falla con un error de cuota en stderr (cursor-agent 2026.11.22 sale con 1 y sin eventos: «You've hit your usage limit») cuenta como cuota agotada, así que la ejecución para como paused (REQ-idd-031) en vez de fallar como host-error.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-02T21:43:50.717Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-02T21:52:22.649Z)
- ev-3: check-run for checks-pass (2026-12-02T21:54:31.076Z)
- ev-4: check-run for checks-pass (2026-12-03T22:45:20.900Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-03T22:45:20.900Z)
- ev-6: frozen-review for trust-review (2026-12-03T22:51:03.478Z, subagent-stop)
- ev-7: living-doc-current for living-doc (2026-12-03T22:51:38.850Z)
<!-- ospec:evidence:end -->
