# context-cost-measure

## Intent and acceptance

Script que lee una transcripción de Claude Code y reparte el contexto de la sesión por origen, con test y línea base de varios cambios en la ficha de E1.128

Acceptance: node scripts/measure-session-context.js <transcripción.jsonl> imprime, por sesión, el pico de contexto y su reparto en tokens por origen (arranque, hooks, inyecciones del arnés, skills cargadas, salida de Bash por tipo con el CLI ospec aparte, otras herramientas, texto del usuario y lo que escribe el agente); un test lo comprueba sobre una transcripción sintética, y la ficha de E1.128 recoge la línea base de varios cambios

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T00:00:49.318Z):

> compacta MEMORY.md y luego sigue con E1.128

Answer 1 — open-facts, user, 2026-12-08T00:07:26.774Z:

> todo lo recomendado
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/fixtures/session-context/session.jsonl`, `scripts/lib/session-context.js`, `scripts/measure-session-context.js`, `scripts/measure-session-context.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Los tokens salen del usage real de cada llamada; el reparto entre orígenes es proporcional a los caracteres que la transcripción muestra, porque no guarda los tokens de cada mensaje
- Se leen las entradas user, assistant y attachment de la transcripción y solo el tamaño del prompt de sistema y de las herramientas de api-request-shape; las entradas api-request y sus blobs no se reconstruyen porque son un formato interno más inestable
- La transcripción de los tests se construye en el propio test, con longitudes que dan cifras exactas, en vez de un fichero fijo en scripts/fixtures
- Sin compactaciones reales en las 88 transcripciones, una bajada de contexto entre llamadas se cuenta como caída y no reparte nada
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-08T00:20:41.004Z)
- ev-2: living-doc-current for living-doc (2026-12-08T00:20:47.174Z)
<!-- ospec:evidence:end -->
