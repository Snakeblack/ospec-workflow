# release-commit-evidence

## Intent and acceptance

El commit de release no repite la batería completa cuando desde la evidencia de ospec check solo cambió lo que escribe close y lo que escribe el propio commit de release, y las cifras de «Verificación directa» salen de una evidencia guardada

Acceptance: Una PR con commit de release no corre la batería completa en local más de una vez cuando desde la evidencia de ospec check solo cambiaron lo que escribe close y lo que escribe el commit de release; un test fija qué valida el commit de release y de dónde salen las cifras de «Verificación directa»

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T21:29:06.747Z):

> continua (siguiente del roadmap: E1.130 release-commit-evidence, issue #606: el commit de release vuelve a pedir la batería completa aunque close nombre la evidencia que cubre el árbol. Aceptar si: una PR con commit de release no corre la batería completa en local más de una vez cuando, desde la evidencia de ospec check, solo cambiaron lo que escribe close y lo que escribe el commit de release; un test fija qué valida el commit de release y de dónde salen las cifras de «Verificación directa»)

Answer 1 — open-facts, user, 2026-12-08T21:34:09.346Z:

> las tres recomendadas: (1) inputs: lista fija en este repo con las rutas que hoy toca el commit de release (package.json, openspec/config.yaml, .plugin.json, .claude-plugin/plugin.json, CHANGELOG.md y docs/roadmaps/harness-evolution.md); node scripts/check.js --release <árbol de close> compara ese árbol con HEAD^{tree} con git diff --name-only y, si solo cambiaron esas rutas, corre solo una lista fija de los tests que las leen del repositorio real (manifest-sync.test.js y los demás que lo hagan); un test falla si un *.test.js las lee sin estar en la lista. (2) persistence: check.js acaba con un resumen sumado de sus dos fases Node (tests, pass, fail, skipped); el CLI guarda en el run junto a tests los campos nuevos tests_passed y tests_skipped y checks_cover de close los devuelve; AGENTS.md pide copiarlos de ahí a «Verificación directa». (3) errors: check.js --release sale con código 1 nombrando la ruta, el árbol o el test que falla y pide la batería completa sin correrla por su cuenta; el CI de la PR sigue corriendo la batería entera.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `CHANGELOG.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/entrega.md`, `openspec/specs/idd/spec.md`, `scripts/check.js`, `scripts/check.test.js`, `scripts/lib/idd-close.js`, `scripts/lib/idd-close.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-facts.test.js`, `scripts/manifest-sync.test.js`, `scripts/ospec.close.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El commit de release se valida en este repo, no en el CLI: node scripts/check.js --release <árbol de close> compara ese árbol con HEAD^{tree} y, si solo cambiaron las seis rutas de release, corre solo los tests que las leen del repositorio real; la lista de rutas y la de tests son fijas en check.js y un test las mantiene completas
- Las cifras de «Verificación directa» salen de la evidencia: check.js acaba con un resumen sumado de sus fases Node, el CLI guarda tests_passed y tests_skipped en el run (skipped ya nombra los checks omitidos) y checks_cover de close los devuelve
- check.js --release no corre la batería completa por su cuenta: sale con código 1 nombrando la ruta, el árbol o el test y la pide; el CI de la PR sigue corriendo la batería entera
- check.js lee las cifras de cada fase Node de un segundo reporter TAP a un fichero temporal, sin dejar de mostrar la salida spec en el terminal, y nombra los ficheros de test que fallan por la location de cada not ok
- checks_cover devuelve runs solo cuando cubre el árbol: cada corrida de la evidencia con id, name, command y las cifras que guardó (tests, tests_passed, tests_skipped); sin cobertura, las cifras salen del resumen que imprime node scripts/check.js
- La lista de tests de release la mantiene completa una detección estática en check.test.js que sobreaproxima: un test que requiere una ruta de release por ruta relativa, la une a un ancla de __dirname, o liga la raíz del repositorio y nombra la ruta entera en un literal; incluir de más solo cuesta su corrida
- check.js --release falla también con cambios sin commit en ficheros seguidos, para validar lo que envía el push y no la copia de trabajo
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-08T21:53:14.889Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-08T21:53:14.889Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-08T21:53:14.889Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-08T21:53:54.163Z)
- ev-5: check-run for checks-pass (2026-12-08T21:56:03.694Z)
- ev-6: contract-spec-and-test for contract-spec-and-test (2026-12-08T21:56:03.694Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-08T21:56:03.694Z)
- ev-8: check-run for checks-pass (2026-12-08T21:59:03.266Z)
- ev-9: contract-spec-and-test for contract-spec-and-test (2026-12-08T21:59:03.266Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-08T21:59:03.266Z)
- ev-11: migration-test for migration-compat-and-test (2026-12-08T21:59:46.756Z)
- ev-12: check-run for checks-pass (2026-12-08T22:01:38.392Z)
- ev-13: contract-spec-and-test for contract-spec-and-test (2026-12-08T22:01:38.392Z)
- ev-14: adr-impact-declaration for adr-impact-declaration (2026-12-08T22:01:38.392Z)
- ev-15: living-doc-current for living-doc (2026-12-08T22:01:45.399Z)
<!-- ospec:evidence:end -->
