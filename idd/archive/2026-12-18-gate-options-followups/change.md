# gate-options-followups

## Intent and acceptance

Cierra los cuatro hallazgos menores de la revisión de gate-dialog-options: más respuestas sueltas que rechaza bare-yes-no, un how literal para dar opciones a preguntas abiertas sin ellas, la prueba en vivo del diálogo del mod y ospec auto ante un gate open-facts sin opciones

Acceptance: record gate --resolve rechaza también las respuestas sueltas acordadas; next da una orden literal y ejecutable para dar opciones a las preguntas abiertas sin ellas; ospec auto ya no se para ante un gate open-facts abierto con v2.214.0 sin opciones; docs/target-capabilities.md recoge lo que mostró la prueba en vivo del diálogo

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T23:02:20.168Z):

> Las 4 correcciones menores que dejó la revisión independiente de gate-dialog-options: a) huecos léxicos del rechazo bare-yes-no («claro», «dale»…; BARE_ANSWERS en scripts/lib/idd-record.js); b) el how literal para añadir opciones a una pregunta de un feature ya abierto (MINOR 7); c) probar en vivo en el diálogo del mod que el porqué sale como descripción, la marca «(recomendada)» y etiquetas largas (MINOR 8; depende del motor de AskUserQuestion); d) un gate open-facts abierto con v2.214.0 (recomendaciones, sin opciones) para una vez una ejecución de ospec auto (MINOR 4: se aceptó en la opción 2a, pero el usuario quiere corregirlo).

Answer 1 — open-facts, user, 2026-12-18T23:09:52.149Z:

> «las recomendadas»:
> ¿Qué respuestas cuenta bare-yes-no como un sí o un no sueltos, además de yes, y, no, n, si, ok, okay y vale? → Palabras y frases hechas solo de ellas: añade claro, dale, venga, adelante, perfecto, correcto, okey, sure, yep, yeah y nope, y rechaza también «de acuerdo», «sí, claro» o «vale, adelante» tras quitar la puntuación; «Sí, como recomiendas.» sigue valiendo porque señala la recomendada
> ¿Qué orden literal da next para dar opciones a las preguntas de un gate open-facts que se abrió sin ellas? → Para todo tipo de cambio: un feature repite record intent con sus categorías tal como se registraron y un --option por pregunta; un bug, refactor o docs repite kind, summary y acceptance con sus --option. Un gate sin opciones puede ser de cualquier tipo
> ¿Qué hace ospec auto ante un gate open-facts abierto con v2.214.0, con recomendaciones y sin opciones, que hoy lo para? → Un turno para dar opciones: el conductor da a la sesión un turno con el how de next para añadirlas y luego responde delegada con la primera; solo se para si siguen sin opciones. Sirve para cualquier gate sin opciones y reutiliza lo que ya hay

Answer 2 — user-decision, user, 2026-12-18T23:09:55.931Z:

> «las recomendadas»:
> El diálogo del mod solo pregunta por un gate que una orden de ospec abre en la sesión; uno abierto ya al arrancar, como el open-facts de este cambio, se queda para el chat. ¿Qué hacemos con ese hueco? → Punto e) de este cambio: el mod pregunta también, una vez por sesión, por un gate abierto al arrancar la primera vez que ospec next lo nombra; es la misma zona que el punto c) y va en la misma PR, que crece hacia el presupuesto de 400 líneas (con la regla que cubre también el gate abierto detrás de otro: el mod pregunta una vez por sesión por el gate que next pone primero si aún no lo ha preguntado)

Answer 3 — user-decision, user-dialog, 2026-12-18T23:30:36.555Z:

> ¿Por qué gates pregunta el diálogo del mod tras una orden de ospec: por los del cambio que nombra la orden o por los de todos los cambios abiertos? → Solo el cambio que nombra la orden: el diálogo pregunta por el primer gate del cambio que la orden nombra con --change; una orden que no nombra ninguno pregunta solo por los gates que acaba de abrir, como hasta ahora. Un cambio aparcado no te interrumpe mientras trabajas en otro; cuesta unas 15 líneas y un test

Answer 4 — user-decision, user-dialog, 2026-12-18T23:30:59.944Z:

> La PR de este cambio sale con unas 455 líneas añadidas (439 ahora, más el arreglo del cambio nombrado), por encima del presupuesto de revisión de 400. ¿La entregamos en una sola PR o la partimos en una cadena? → Una sola PR por encima del presupuesto: los cinco puntos comparten el diálogo de gates y sus tests, y casi la mitad del diff son tests y spec; una cadena duplica revisión y CI para un exceso del 14 %. Es lo que elegiste en gate-dialog-options

Answer 5 — user-decision, user-dialog, 2026-12-18T23:35:36.419Z:

> Prueba en vivo del punto c): en los dos diálogos que acabas de responder, ¿cómo se vieron las opciones? Si se juntan varias cosas, escríbelas en Other → Todo se vio bien: cada opción llevaba su porqué debajo como descripción, la primera llevaba «(recomendada)» y las etiquetas largas se leían enteras
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/empezar/instalacion.md`, `handbook/idd/flujo-idd.md`, `mods/claude/ospec-workflow-mod/.claude-plugin/plugin.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/ospec.test.js`, `skills/idd/references/approvals.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Punto e): el mod pregunta en el diálogo, una vez por sesión, por el gate que pending_decision de ospec next pone primero si aún no lo ha preguntado en esa sesión, tras una llamada Bash que ejecuta ospec; cubre el gate abierto ya al arrancar la sesión y el que se abre detrás de otro gate pendiente
- bare-yes-no compara la respuesta sin mayúsculas, tildes ni puntuación (la de dentro también, que pasa a espacio) y la rechaza cuando solo la forman respuestas sueltas: yes, y, no, n, si, ok, okay, vale, claro, dale, venga, adelante, perfecto, correcto, okey, sure, yep, yeah, nope y la frase de acuerdo; nombra una opción cuando queda igual que su etiqueta normalizada del mismo modo
- El how de next para dar opciones a un open-facts sin ellas es la orden literal: en una feature, el record intent de recordedFeatureCommand con cada categoría como se registró (--open-fact, --cite o --quote) y --option <categoría>="<label>: <why>"... por pregunta sin opciones; en bug, refactor o docs, record intent con kind, summary y acceptance y --option <n>="<label>: <why>"...; un helper de idd-facts.js escribe la cobertura registrada y lo usa también ask-open-facts
- El turno para dar opciones de ospec auto vale solo para open-facts, el único gate que responde la ejecución (ADR 0013): user-decision sigue parando para el usuario. Se da una vez por conjunto de preguntas en cada tramo de la ejecución, con el how de next, y si tras él falta alguna la ejecución se para con la causa a question has no options
- El mod recuerda cada gate que ha tomado por cambio y por lo que muestra (shown): un gate que recibe sus opciones después, o una operación más en irreversible-operation, muestra otra cosa y se pregunta de nuevo; uno que el usuario cerró o dejó para el chat no se vuelve a preguntar en la sesión
- El diálogo del mod pregunta por el primer gate de next solo en el cambio que la orden de ospec nombra con --change; una orden que no nombra ninguno pregunta solo por los gates que acaba de abrir, como en v2.215.0. Un cambio aparcado con un gate abierto no abre su diálogo mientras se trabaja en otro
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-18T23:26:46.976Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-18T23:26:46.976Z)
- ev-3: check-run for checks-pass (2026-12-18T23:37:56.117Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-18T23:37:56.117Z)
- ev-5: living-doc-current for living-doc (2026-12-18T23:38:20.278Z)
<!-- ospec:evidence:end -->
