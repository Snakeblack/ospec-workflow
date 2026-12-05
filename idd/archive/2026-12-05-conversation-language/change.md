# conversation-language

## Intent and acceptance

La skill idd pide hablar al usuario en su idioma, aunque la salida del CLI y de los hooks sea en inglés

Acceptance: skills/idd/SKILL.md, en cada target generado y dentro de su presupuesto de 12 KB, dice que los mensajes, las preguntas y los resúmenes al usuario van en su idioma aunque el CLI y los hooks hablen en inglés, y que los artefactos siguen el language de next; un test del protocolo lo comprueba

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-05T17:56:32.794Z):

> #594: la skill idd no dice en qué idioma se habla al usuario, y el agente se pasa al inglés en el bucle. El usuario la colocó como E1.126 por delante del tramo 5 de E1.111 y #592 como E1.127 detrás de E1.114

Answer 1 — open-facts, user, 2026-12-05T17:57:22.354Z:

> todas las recomendadas
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/idd-protocol.test.js`, `scripts/fixtures/context-baseline.json`, `skills/foundation/SKILL.md`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Una sola frase junto a la regla del idioma de los artefactos, para no pasar del presupuesto de 12 KB
- SDD no cambia: rules/sdd-common.instructions.md y el orquestador ya fijan y reenvían el idioma de la conversación
- El roadmap coloca #594 como E1.126 por delante del tramo 5 de E1.111 y #592 como E1.127 detrás de E1.114, decisión del usuario del 2026-12-05
- La frase va en idd y en foundation (respuesta del usuario a la pregunta 1: la recomendada, A)
- E1.126 lleva solo las frases y su test; si el desvío sigue, el recordatorio espaciado del hook PostToolUse entra en el roadmap como otro ítem (respuesta del usuario a la pregunta 2: la recomendada, A)
- La frase es corta y la skill idd no crece: se quitan la línea de open-facts de los gates (repetía la regla 2), el "<text>" de --decision que la regla 4 ya da y una perífrasis de --work-units, porque el flujo con memoria de cuatro targets pasaba del tope fijo de 18 000 bytes; los techos de contexto bajan 4 bytes por target
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-05T17:57:52.008Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-05T17:59:42.131Z)
- ev-3: repro-run-pair for repro-test (2026-12-05T18:02:41.170Z)
- ev-4: check-run for checks-pass (2026-12-05T18:04:26.641Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-05T18:04:26.641Z)
- ev-6: living-doc-current for living-doc (2026-12-05T18:04:26.752Z)
<!-- ospec:evidence:end -->
