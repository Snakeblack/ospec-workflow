# auto-session-test-env

## Intent and acceptance

aislar los tests del guard de las marcas de ospec auto

Acceptance: Con OSPEC_AUTO_SESSION apuntando a un directorio vacío, node scripts/check.js y go test ./... dan el mismo resultado que sin la marca y el directorio sigue vacío; gofmt -l cmd internal no imprime nada y go vet ./... pasa

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T14:12:11.036Z):

> Haz el ítem E1.139 `auto-session-test-env` de docs/roadmaps/harness-evolution.md (su sección «### E1.139») como un cambio IDD con id `auto-session-test-env`, cumpliendo su Alcance y su «Hecho cuando». Comprueba el «Hecho cuando» con la marca puesta, sin `env -u`: `OSPEC_AUTO_SESSION=<directorio vacío creado con mktemp -d>` delante de `node scripts/check.js` y de `go test ./...`, y que ese directorio sigue vacío; también `gofmt -l cmd internal` sin salida y `go vet ./...`. Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» en `done` con lo que hizo y actualiza la documentación que afecte. Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. Fija la línea del changelog con `ospec record changelog --change auto-session-test-env --line "<frase>"`, en el estilo de las entradas de CHANGELOG.md, con el ítem del roadmap entre paréntesis. Resuelve en el mismo cambio lo que nazca de él: no dejes fuera como pendiente un caso relacionado. Haz el cambio más pequeño que cumpla el «Hecho cuando». No escribas en ningún fichero un ejemplo literal con forma de secreto. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-134948, 2026-12-15T14:12:35.144Z:

> ¿Qué tests quitan las marcas OSPEC_AUTO_RUN, OSPEC_AUTO_SESSION y OSPEC_AUTO_ALLOW: (a) solo los que hoy fallan o escriben con ellas (parity-contract, pre-tool-use, ospec-hooks-launch y text-arguments en JS, y el paquete internal/hooks en Go); (b) esos y además los que lanzan el guard o el lanzador sin que hoy cambie su resultado (scripts/configure/codex-hook-shell.test.js y cmd/ospec-hooks/integration_test.go); o (c) todos los que lanzan cualquier hook, también post-tool-use, stop, idd-nudge.parity y staged-validator.integration, cuyos hooks no leen las marcas? → (b): quitan las tres marcas los tests que hoy fallan o escriben con ellas y además los que lanzan el guard o el lanzador sin que hoy cambie su resultado (scripts/configure/codex-hook-shell.test.js y cmd/ospec-hooks/integration_test.go). Solo el guard (pre-tool-use.js y pretooluse.go) y el lanzador (ospec-hooks-launch.js) leen las marcas, así que con (b) ningún test que ejecute ese código las hereda, como dice el Alcance; (c) tocaría ficheros cuyos hooks no las leen sin cambiar nada.
> ¿Se añade un test permanente que corra la suite con OSPEC_AUTO_SESSION puesta y compruebe que su directorio sigue vacío, o la reproducción y la contraprueba son la ejecución del «Hecho cuando» con la marca, sin test nuevo? → Sin test permanente nuevo: la reproducción son los tests que hoy fallan corridos con OSPEC_AUTO_SESSION apuntando a un directorio vacío de mktemp -d (rojo antes, verde después) y la contraprueba es la ejecución del «Hecho cuando» con la marca, que además comprueba que el directorio sigue vacío. Un test permanente tendría que correr la suite otra vez con la marca, lo que duplica el tiempo de check.js y va más allá del cambio más pequeño.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `cmd/ospec-hooks/integration_test.go`, `docs/roadmaps/harness-evolution.md`, `internal/hooks/pretooluse_test.go`, `scripts/configure/codex-hook-shell.test.js`, `scripts/hooks/ospec-hooks-launch.test.js`, `scripts/hooks/parity-contract.test.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/hooks/text-arguments.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En JS, cada fichero de test afectado borra las tres marcas de process.env al cargarse: cubre los hijos que lanza con process.env, las llamadas al guard en proceso y el entorno por defecto del lanzador, y el caso que prueba launcherFailure con la marca la guarda y la restaura como hasta ahora
- En Go, un TestMain del binario de test de internal/hooks quita las tres marcas antes de m.Run; los pretooluse_auto*_test.go las vuelven a fijar con t.Setenv, que al terminar las deja sin fijar
- Los tres nombres se escriben literales en los tests: Go no puede leer la lista de JS, y SESSION_MARKERS de auto-hosts.js incluye marcas de Claude que algún test fija a propósito
- cmd/ospec-hooks tiene su propio TestMain que quita las tres marcas, porque el binario que lanza hereda el entorno del test
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T14:16:29.625Z)
- ev-2: check-run for checks-pass (2026-12-15T14:21:54.142Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T14:21:54.142Z)
- ev-4: frozen-review for trust-review (2026-12-15T14:24:54.646Z, relayed)
- ev-5: living-doc-current for living-doc (2026-12-15T14:25:01.815Z)
<!-- ospec:evidence:end -->
