# ui-facts-by-plan

## Intent and acceptance

Pedir url-state y accessibility a un feature solo cuando su plan o su diff tocan un fichero de UI

Acceptance: En un repositorio con UI y código, un feature cuyo plan solo toca la CLI pide cinco categorías y uno que toca un fichero de UI pide las siete; un proyecto sin código y con UI sigue pidiendo las siete; hay tests que lo fijan

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-14T23:06:27.365Z):

> continua (siguiente ítem del roadmap, E1.117 ui-facts-by-plan, #574: pedir url-state y accessibility cuando el plan o el diff tocan un fichero de UI; un proyecto sin código y con UI sigue pidiendo las siete. Hecho cuando: un feature que solo toca CLI en un repositorio con UI pide cinco categorías, y uno que toca UI pide siete, con tests)

Answer 1 — open-facts, user, 2026-12-14T23:10:03.370Z:

> lo recomendado
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/idd-explorer.agent.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-facts.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/lib/idd-signals.js`, `scripts/lib/idd-signals.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `skills/idd/references/open-facts.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Respuesta 1a del usuario: con código y UI en el proyecto, deciden los ficheros que toca el cambio y no los del proyecto; un feature cuyo plan no nombra un fichero de UI pide cinco categorías, también cuando no declara ningún --path
- Respuesta 2a: código es un fichero product o test de classifyPath que no sea de UI (UI_FILE); un proyecto cuyo único código es de UI, como un index.html, sigue pidiendo las siete
- Respuesta 3a: ospec next imprime la plantilla de cinco categorías con omitted y un reason que sirva también al proyecto con UI y diga que un --path con un fichero de UI añade url-state y accessibility
- Respuesta 4a: ospec check y ospec close rechazan, junto a cite-outside-plan en requireDeclaredCeremony, un feature grabado sin url-state o accessibility cuyo plan o diff toca un fichero de UI, y su how da el record intent que añade las que faltan
- record intent acepta añadir a un intent de feature ya grabado solo las categorías de UI que le faltan, sin tocar las demás; una añadida como --open-fact abre el gate open-facts
- Al subir un cambio a feature, record intent mira también los ficheros del plan ya grabado, no solo los --path de esa orden
- La negativa de check y close reutiliza el código facts-undeclared, el mismo de record intent cuando falta una categoría, con su propio how
- Repetir el intent de un feature ya grabado sigue sin cambiar nada: no mira el plan grabado, así que de un --path de UI posterior avisan check y close
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-14T23:20:07.372Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-14T23:20:07.372Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-14T23:20:07.372Z)
- ev-4: check-run for checks-pass (2026-12-14T23:22:33.138Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-14T23:22:33.138Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-14T23:22:33.138Z)
- ev-7: check-run for checks-pass (2026-12-14T23:25:07.085Z)
- ev-8: contract-spec-and-test for contract-spec-and-test (2026-12-14T23:25:07.085Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-14T23:25:07.085Z)
- ev-10: living-doc-current for living-doc (2026-12-14T23:25:07.286Z)
<!-- ospec:evidence:end -->
