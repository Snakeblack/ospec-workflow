# gate-dialog-options

## Intent and acceptance

Las preguntas de un gate nacen con sus opciones, la recomendada y su porqué, y el diálogo del mod, el chat y ospec auto las muestran igual, en el idioma del usuario y sin la frase fija del CLI; una pregunta con opciones no se resuelve con un Yes

Acceptance: Con el mod cargado, cada pregunta de open-facts o user-decision sale en el diálogo con sus opciones, la recomendada primero y su porqué, sin preámbulo en inglés; un Yes que no es una de sus opciones no la resuelve; la skill presenta las mismas opciones en el chat en todos los hosts y ospec auto responde con la opción recomendada y su porqué

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T21:02:19.427Z):

> las preguntas antes te daban opcioned y recomendaciones incluso justificscion, con lo nuevo del mod, solo veo yes, no y pregunta en el chat, ademas siempre hay un texto en ingles al principio de la pregunta, esto es peor que antes no? luego continuamos con esto / hagamos las cosas bien desde el principio, el cambio actual lo abandonaremos y empezaremos de nuevo, con lo corregido y bien, siempre pensado para que el flujo de desarrollo o accion sea mejor, a grosso modo un harness mejor y coherente

Answer 1 — open-facts, user-dialog, 2026-12-18T21:03:52.357Z:

> ¿Cuándo da el agente las opciones? a) al abrir el gate: cada pregunta nace con sus opciones, la recomendada y su porqué, y el diálogo sale completo en esa llamada; b) en un paso aparte con record recommendation y un diálogo que espera a tenerlas todas; c) el diálogo solo en gates de aprobación y las preguntas al chat → a) Al abrir el gate: el agente conoce las opciones al escribir la pregunta, el diálogo nunca sale incompleto y el chat, el diálogo y ospec auto leen lo mismo
> ¿Cómo se presentan las opciones? a) de 2 a 4, la recomendada primero y marcada, el porqué como descripción de cada opción y sin «Answer in the chat», porque Other y cerrar el diálogo ya llevan al chat; b) igual pero con «Answer in the chat» y 3 como máximo; c) el porqué en el enunciado y opciones solo con etiqueta → a) De 2 a 4, la recomendada primero y marcada, el porqué como descripción, sin «Answer in the chat»: Other y cerrar el diálogo ya llevan al chat
> ¿Qué se guarda? a) cada pregunta guarda sus opciones y la recomendada, y la respuesta registrada es la opción elegida con su porqué o el texto libre del usuario; b) solo la etiqueta de la opción elegida → a) Opciones y recomendada por pregunta; la respuesta guarda la opción elegida con su porqué o el texto libre, para que change.md y ospec auto conserven qué se decidió y por qué
> ¿Qué texto muestra el diálogo? a) en las preguntas, solo lo que escribe el agente en el idioma del usuario con la etiqueta «ospec 2/7»; en los gates de aprobación, lo que se aprueba sin la frase en inglés y los botones en el idioma de la sesión si el mod puede leerlo; b) los textos del mod en el language de next; c) una tabla es/en → a) Solo lo que escribe el agente en tu idioma, con «ospec 2/7»; en aprobaciones, lo aprobado sin la frase en inglés y botones en el idioma de la sesión si el mod puede leerlo
> ¿Qué pasa si una pregunta llega sin opciones o la respuesta no es una opción? a) sin opciones no sale el diálogo, queda para el chat y el agente recibe un aviso para registrarlas; con opciones solo resuelve una de ellas o el texto libre del usuario, nunca un Sí o un No que no estén entre ellas; b) sin opciones sale Sí/No como hoy → a) Sin opciones, al chat con aviso al agente; con opciones, solo una de ellas o tu texto libre, nunca un Sí o un No que no estén entre ellas

Answer 2 — user-decision, user-dialog, 2026-12-18T22:03:35.789Z:

> Tres decisiones tras la revisión. (1) Diálogo de los gates de aprobación: a) la pregunta y botones que dicen lo que aprueban, en el idioma de la sesión, desde una tabla del mod (es/en, inglés por defecto); b) volver a mostrar la pregunta del CLI en inglés; c) contract-removal, base-moved, abandon y kind-change al chat y el resto con Sí/No. (2) record recommendation: a) se retira, versión minor con nota en el changelog; b) se conserva para los gates abiertos antes; c) se retira como major. (3) Entrega: a) una PR por encima del presupuesto; b) una cadena de 3 PRs. → 1a, 2a y 3a: botones que dicen lo que aprueban en tu idioma, retirada en minor con nota, y una sola PR
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/idd/flujo-idd.md`, `mods/claude/ospec-workflow-mod/.claude-plugin/plugin.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/fixtures/context-baseline.json`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.config-before-write.test.js`, `scripts/ospec.js`, `scripts/ospec.lifecycle.test.js`, `scripts/ospec.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/approvals.md`, `skills/idd/references/open-facts.md`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Las opciones nacen con la pregunta: --option <categoría o número>="<etiqueta>: <porqué>" en record intent y --option "<etiqueta>: <porqué>" en record gate --gate user-decision --open; de 2 a 4 por pregunta, una línea cada una, y la primera es la recomendada; repetir la orden con el gate abierto las sustituye
- El gate guarda options ([{question, options: [{label, why}]}]) y next las da en pending_decision.options y en lo que compara el diálogo (shown): el chat, el diálogo y ospec auto leen lo mismo
- Se quita ospec record recommendation: la respuesta delegada escribe <pregunta> → <etiqueta>: <porqué> con la primera opción de cada pregunta y guarda recommendations, que la versión anterior sigue leyendo
- Con opciones, record gate --resolve rechaza con bare-yes-no un sí, un no o un ok sueltos que no son la etiqueta de una opción; la regla vive en el CLI y el mod no la repite
- $.ui.ask solo acepta etiquetas y el motor rechaza un tool.call de AskUserQuestion, así que el mod pone el porqué como descripción de cada opción desde su hook de AskUserQuestion; la recomendada va primera, marcada (recomendada) o (Recommended) según el language de los ajustes de Claude Code
- En los gates de aprobación el diálogo muestra ospec · cambio · gate y lo que se aprueba, sin la frase fija del CLI, con Sí y No (o Yes y No); un No u otro texto no se graba y el modelo recibe la respuesta para seguir en el chat
- Una pregunta sin opciones deja el gate para el chat: record intent y record gate --open avisan al agente, next le dice cómo darlas y el mod no abre el diálogo y se lo dice al modelo
- dialogView escribe las opciones con sus claves en el orden question, options y label, why, el mismo en que el mod las arma, para que un estado editado a mano no dé gate-changed por el orden
- La skill nombra --option en la regla 2 y en user-decision sin crecer: la sección Gates junta en una frase que solo la respuesta explícita del usuario resuelve un gate; cómo preguntar con opciones lo dice el how de next
- Corrige la anterior sobre la skill: la sección Gates queda como estaba, porque el test del protocolo fija sus frases en todos los hosts. La skill nombra --option en la regla 2 y en user-decision y, para no crecer, quita «Questions, explanations and read-only work need no change and do not use it», que ya dice el router de cada host
- Los gates de aprobación muestran en el diálogo su pregunta y botones que dicen lo que aprueban, en el idioma de la sesión, desde una tabla del mod (es y en, inglés por defecto); solo el botón que aprueba resuelve el gate
- ospec record recommendation se retira en una versión minor con nota en el changelog; una ejecución automática con un gate abierto por la versión anterior se para una vez y la responde el usuario
- shown solo lleva las opciones como sexto elemento cuando el gate las tiene, para que un mod y un CLI de versiones distintas sigan de acuerdo en un gate sin opciones
- Si el CLI rechaza con bare-yes-no lo contestado en el diálogo, el mod pasa al modelo esas respuestas para que repregunte en el chat solo la que no vale
- Un bloqueo de ospec auto en una pregunta con opciones guarda sus opciones y status las muestra, para que el usuario sepa qué nombrar en resume --answer
- Se entrega en una sola PR por encima del presupuesto de revisión, por decisión del usuario: las partes dependen unas de otras y la revisión independiente la leyó entera
- La pregunta y los dos botones de cada gate de aprobación viven en una tabla del mod, en inglés y en español; un gate que la tabla no conoce, de un CLI posterior, se queda para el chat, y un test de idd-next comprueba que cada gate de aprobación del CLI está en la tabla en los dos idiomas
- El diálogo de contract-removal ya no muestra la razón que escribe el CLI, en inglés: la pregunta de la tabla y la línea quitada lo dicen; la respuesta graba la pregunta mostrada o la línea, con la etiqueta del botón que aprueba
- El rechazo bare-yes-no nombra cada pregunta respondida con un sí o un no sueltos, y el mod pasa al modelo esas palabras del CLI con las respuestas, así que la regla sigue solo en el CLI
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-18T21:44:18.736Z)
- ev-2: check-run for checks-pass (2026-12-18T21:48:54.926Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-18T21:48:54.926Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-18T21:48:54.926Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-18T21:49:05.334Z)
- ev-6: check-run for checks-pass (2026-12-18T22:19:53.598Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-18T22:19:53.598Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-18T22:19:53.598Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-18T22:20:00.454Z)
- ev-10: living-doc-current for living-doc (2026-12-18T22:21:04.499Z)
<!-- ospec:evidence:end -->
