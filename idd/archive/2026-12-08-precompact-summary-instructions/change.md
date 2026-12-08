# precompact-summary-instructions

## Intent and acceptance

El PreCompact de ospec en Claude Code da instrucciones al resumen de la compactación para no perder contexto

Acceptance: En Claude Code el hook PreCompact imprime texto plano de menos de 10.000 caracteres con instrucciones para el resumen (instrucciones y respuestas del usuario, decisiones con su porqué, cambio abierto y siguiente paso, rama, PR y CI, ficheros, preguntas pendientes, claves de memoria y ruta de la transcripción); en los hosts no elegidos la salida sigue siendo {"continue":true} y el session-summary.md en disco se escribe como hoy

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T00:41:03.074Z):

> me gustaria que en el hook precompact engram recopile lo necesario para no perder contexto; hooks personales (siempre que no se pueda hacer desde el harness de ospec-workflow) + PR a engram; Instrucciones al resumen

Answer 1 — open-facts, user, 2026-12-08T00:43:45.581Z:

> todo lo recomendado (recomendaciones aceptadas: 1. solo Claude Code, auto y /compact manual, también con instrucciones propias que mandan; Codex, Cursor y Antigravity siguen con {"continue":true}; 2. todos los cambios IDD abiertos con su siguiente paso y la ruta de su session-summary.md, en el orden de idd-session; 3. instrucciones generales siempre, también sin ospec o sin cambio abierto, y la parte de estado solo con cambios abiertos; lo escrito en disco no cambia; 4. inglés, unos 2 KB, resumen en el idioma de la conversación, sin nombrar engram, con la lista propuesta; 5. ante un fallo, instrucciones generales igual y error a stderr)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/proteccion/hooks.md`, `internal/hooks/export_test.go`, `internal/hooks/precompact.go`, `internal/hooks/precompact_test.go`, `internal/testdata/idd-session/one-idd/compact-instructions.txt`, `openspec/specs/hooks-runtime/spec.md`, `openspec/specs/hooks/spec.md`, `scripts/configure/__fixtures__/golden/claude/hooks/hooks.json`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/ospec-hooks-launch.test.js`, `scripts/hooks/pre-compact.js`, `scripts/hooks/pre-compact.test.js`, `scripts/lib/target-transform.js`, `scripts/lib/target-transform.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Las instrucciones las emite el handler (Go y su espejo JS) solo con hook_event_name PreCompact y sin OSPEC_TARGET de otro host; el lanzador ya pasa tal cual la salida que no es JSON
- Corrige la decisión anterior: el build de Claude añade --summary-instructions a su PreCompact (CLAUDE_HOOK_FLAGS, como --claude-router y --output-redaction) y el lanzador lo pasa al handler como OSPEC_SUMMARY_INSTRUCTIONS=1; VS Code también ejecuta el PreCompact sin bandera de host, así que ni hook_event_name ni OSPEC_TARGET bastan para distinguir Claude
- Go y JS comparan su salida con el mismo fichero de referencia (internal/testdata/idd-session/one-idd/compact-instructions.txt) para fijar la paridad
- Si el hijo falla, el lanzador imprime las instrucciones generales del respaldo JS con la bandera, y el error va a stderr
<!-- ospec:decisions:end -->

Notas:

- `scripts/configure/__fixtures__/golden/claude/hooks/hooks.json` no cambia: la fuente de los fixtures no tiene PreCompact. La bandera la fija un test propio en `scripts/lib/target-transform.test.js`.
- Las instrucciones se cortan a 9.000 bytes para no pasar del límite de 10.000 caracteres por hook. Contar bytes en Go y en JS da el mismo corte y nunca se queda por debajo del número de caracteres. Los cambios que no caben se cuentan en una línea que remite a `ospec status`.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-08T00:52:50.967Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-08T00:52:50.967Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-08T00:53:04.425Z)
- ev-4: frozen-review for trust-review (2026-12-08T00:54:55.562Z, subagent-stop)
- ev-5: living-doc-current for living-doc (2026-12-08T00:55:05.239Z)
<!-- ospec:evidence:end -->
