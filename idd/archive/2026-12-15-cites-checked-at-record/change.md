# cites-checked-at-record

## Intent and acceptance

rechazar al registrar la cita fuera del plan y avisar si su línea cambia

Acceptance: ospec record intent rechaza con cite-outside-plan una cita de código cuyo fichero no está en el plan ni en el diff, y ospec check avisa de una cita cuya línea ya no es la que se registró; los tests lo fijan

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T10:29:14.061Z):

> Haz el ítem E1.118 cites-checked-at-record de docs/roadmaps/harness-evolution.md (su sección «### E1.118», issue #575) como un cambio IDD con id cites-checked-at-record, cumpliendo su Alcance y su «Hecho cuando». Alcance: Aplicar la regla al registrar, con el mismo how, y guardar con la cita el texto o el hash de la línea para avisar si cambia. Hecho cuando: record intent rechaza una cita de código fuera del plan y check avisa de una cita cuya línea cambió, con tests.

Answer 1 — open-facts, delegated, run auto-20261215-102445, 2026-12-15T10:29:41.678Z:

> ¿`ospec check` compara la línea citada con el fichero del árbol de trabajo, como la leyó `record intent` (avisa también cuando el propio cambio mueve o edita esa línea), o con el fichero en la base del cambio (solo avisa tras `record base --to` o si la cita leyó una línea sin confirmar)? → Con el árbol de trabajo, como la leyó record intent: las citas que se registran con el cambio ya empezado (categorías de UI que se suman, un kind que sube) leen líneas ya editadas, y compararlas con la base avisaría en falso en cada check. Que el propio cambio mueva la línea también deja el número desfasado, y el aviso dice dónde está ahora.
> ¿La huella guardada es el sha256 en hex (64 caracteres) de la línea sin los espacios de los extremos ni el `\r` final, de modo que reindentarla no avisa, y cuando esa línea está en otra posición del fichero el aviso nombra la más cercana a la citada? → Sí: sha256 en hex de la línea sin espacios en los extremos ni el \r final (reindentar o pasar a CRLF no cambia lo que resuelve), y si la misma huella está en otras líneas, el aviso nombra la más cercana a la citada (con empate, la anterior).
> ¿Una cita guardada antes de este cambio, sin huella, sigue siendo válida y `check` no la comprueba, y un `record intent` repetido con la misma `categoría=fichero:línea` conserva la huella guardada en vez de calcular la de ahora? → Sí: la huella es opcional en el estado; una cita sin ella sigue válida y check no la comprueba, y un record intent repetido con la misma categoría=fichero:línea conserva la entrada guardada, con su huella o sin ella, para no bendecir una línea que quizá ya cambió.
> ¿El aviso de `check`, en inglés como los demás, dice `cite <categoría>=<fichero>:<línea> no longer reads as recorded`, añade `it is now at line <n>` cuando la línea solo se movió, y termina con qué hacer: comprobar que el código aún resuelve la categoría y, si no, preguntarla abriendo el gate `user-decision`? → Sí, en inglés: cite <categoría>=<fichero>:<línea> no longer reads as recorded, con it is now at line <n> cuando solo se movió (o el motivo cuando el fichero o la línea ya no existen), y el remedio: comprobar que el código aún resuelve la categoría y, si no, preguntarla con ospec record gate --gate user-decision --open.
> ¿`record intent` rechaza sin escribir nada, con `cite-outside-plan`, una cita de código cuyo fichero no está en el `--path` de la misma orden, ni en el plan ni en el diff, con el `how` de `check` (`ospec signals --change <id> --path <fichero>`) si el cambio ya existe y `add --path <fichero> to this record intent` si es nuevo; y `check` solo avisa, sin rechazar, cuando el fichero citado ya no existe o tiene menos líneas que la citada? → Sí a las dos: record intent rechaza sin escribir nada con cite-outside-plan, contando el --path de la misma orden, el plan y el diff como check; el how es el de check en un cambio que ya existe y añadir --path <fichero> a la misma orden en uno nuevo, porque ospec signals no abre cambios. check solo avisa cuando el fichero ya no existe o es más corto.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/agentes/catalogo.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-facts.test.js`, `scripts/lib/idd-refusals.js`, `scripts/lib/idd-signals.js`, `scripts/ospec.impact.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `skills/idd/references/open-facts.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La huella se calcula en parseCite, que ya lee la línea, y se guarda como cite.sha256
- record intent reutiliza citesOutsidePlan de idd-signals.js sobre el estado ya con su plan, y lee el diff solo si alguna cita queda fuera del plan
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-15T10:38:29.479Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-15T10:38:29.479Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T10:38:29.479Z)
- ev-4: living-doc-current for living-doc (2026-12-15T10:38:49.759Z)
<!-- ospec:evidence:end -->
