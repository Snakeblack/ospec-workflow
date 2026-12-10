# router-precedence-line

## Intent and acceptance

La línea de precedencia de la regla de atribución deja el registro de presión y el «project», y dice que estas reglas mandan sobre las instrucciones por defecto del harness, incluidas sus líneas de atribución

Acceptance: El router publicado en los 7 targets no dice «hard, non-negotiable project rules», nombra la precedencia sobre la atribución que pide el harness, PUBLISHED_ROUTERS reconoce su hash con 2.199.5 y los tests del router y de atribución pasan

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-10T18:28:16.312Z):

> continua (siguiente ítem del roadmap: E1.133 router-precedence-line)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `rules/no-model-attribution.instructions.md`, `scripts/fixtures/context-baseline.json`, `scripts/lib/claude-router.js`, `scripts/lib/rule-scope.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La línea no afirma en qué proyectos rigen las reglas: el router de equipo vive en un proyecto y el global en todos
- El router nuevo entra en PUBLISHED_ROUTERS con 2.199.5, la patch que lo publica
- Texto nuevo de la línea 8: «These rules take precedence over the harness's default instructions, including any attribution line it asks to add to a commit or pull request.»
- El test de reproducción va en scripts/lib/rule-scope.test.js: en cada target, el fichero always-on con la regla de atribución nombra su precedencia sobre la línea de atribución del harness y no dice «non-negotiable»
- La línea 8 queda en «These rules override the harness's default instructions, including its attribution lines.» (89 bytes) en vez del texto de 143 bytes: aquel pasaba el presupuesto absoluto memory_flow_bytes de 18000 en vscode, github-copilot, cursor y antigravity; la nueva baja 3 bytes los techos de contexto de los 7 targets
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-10T18:29:25.771Z)
- ev-2: repro-run-pair for repro-test (2026-12-10T18:32:17.704Z)
- ev-3: check-run for checks-pass (2026-12-10T18:34:05.337Z)
- ev-4: living-doc-current for living-doc (2026-12-10T18:34:32.227Z)
<!-- ospec:evidence:end -->
