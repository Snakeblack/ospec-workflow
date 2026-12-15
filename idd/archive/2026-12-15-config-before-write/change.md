# config-before-write

## Intent and acceptance

Las órdenes de ospec que escriben el estado de un cambio validan idd/config.yaml antes de escribir y, si es inválido, no escriben nada

Acceptance: Con un idd/config.yaml inválido (también un delivery.order que no existe en disco), cada orden que escribe el estado de un cambio (record de cada tipo, signals, check, check --close, run, review, abandon y close) responde ok: false con config-invalid y deja state.yaml igual byte a byte; un test por orden lo comprueba

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T07:31:13.256Z):

> Haz el ítem E1.137 `config-before-write` de docs/roadmaps/harness-evolution.md (su sección «### E1.137») como un cambio IDD con id `config-before-write`, cumpliendo su Alcance y su «Hecho cuando». Escribe el resumen del intent en español: será el mensaje del commit. Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» en `done` con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/). La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-072540, 2026-12-15T07:31:57.500Z:

> Orden de las negativas: ¿config-invalid sale antes que las negativas del cambio (unknown-change, change-closed, ambiguous-intent-open) en todas las órdenes que escriben, o después, como hoy en check y run, que abren el cambio antes de leer la configuración? Los errores de uso y not-a-git-repo siguen yendo primero. → config-invalid sale antes que las negativas del cambio en todas las órdenes que escriben, justo detrás de los errores de uso y de not-a-git-repo; check y run pasan a leer la configuración antes de abrir el cambio. Un fallo del proyecto bloquea cualquier escritura, la regla es una sola y el test de ospec.close.test.js:205 sigue valiendo. Queda la excepción que ya existe: el close que se reanuda sobre un cambio ya cerrado sigue omitiendo una configuración ilegible (REQ-idd-025).
> Una repetición que no cambia nada (changed: false) con la configuración inválida: ¿se rechaza con config-invalid, porque la configuración se lee siempre antes, o responde ok porque no escribe? → Se rechaza con config-invalid: la configuración se lee siempre antes de la escritura, así ok: false significa una sola cosa y la respuesta no depende de si el registro ya existía.
> Archivar un cambio ya abandonado (abandon sin flags) mueve su directorio sin escribir state.yaml: ¿se rechaza también con config-invalid o queda como hoy? → Se rechaza también con config-invalid: mover el cambio a idd/archive también escribe, y la regla vale igual para toda orden que escribe un cambio; el cambio se queda donde estaba.
> Un idd/config.yaml que no se puede leer (EACCES, o un directorio en su lugar) hoy rompe la orden con el error del sistema en vez de config-invalid, aunque con el arreglo no llegaría a escribir: ¿se arregla en este cambio o queda fuera? → Queda fuera: con el arreglo la lectura falla antes de escribir, así que la garantía de no escribir nada se cumple; el código de error de un fichero ilegible es otro defecto, que se cuenta al cerrar.
> ¿Qué comprueba cada test además de state.yaml: también que change.md no cambia y que un record intent rechazado no crea idd/<cambio>/? → Sí: cada test compara state.yaml y change.md byte a byte antes y después, y el de record intent de un cambio nuevo comprueba que idd/<cambio>/ no llega a existir; el de abandon, que el cambio sigue fuera de idd/archive.
> Granularidad de «un test por orden»: ¿uno por orden de primer nivel (record, signals, check, check --close, run, review, abandon, close) o uno por subcomando y tipo (review start, record y validate; cada tipo de record)? ¿En ospec.test.js o en un fichero de test nuevo? → Un caso por orden y por subcomando que escribe (cada tipo de record, signals, check, check --close, run, review start, record, correct y validate, abandon y close), como una tabla en un fichero de test nuevo, scripts/ospec.config-before-write.test.js: la tabla hace barato cubrirlos todos.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/estado.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-workspace.js`, `scripts/ospec.close.test.js`, `scripts/ospec.config-before-write.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- **Una sola lectura de la configuración:** readProjectConfig (scripts/lib/idd-workspace.js) lee y valida idd/config.yaml con el fichero de delivery.order; record, abandon y close la llaman antes de leer el cambio, y check, run y review adelantan la lectura de readProjectContext, que la usa, a antes de abrir el cambio.
- **close valida antes de crear idd/archive:** la comprobación va antes del mkdir y del lock, así una negativa no deja ni el directorio; para la excepción del close que se reanuda, lee el estado sin lock y deja pasar solo un IddConfigError de un cambio cerrado o archivado.
- **abandon sin --reason sobre un cambio abierto:** ese error de uso depende del estado del cambio (sin flags es válido para terminar un archivo), así que con la configuración inválida responde antes config-invalid, como el resto de negativas del cambio.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T07:41:50.718Z)
- ev-2: check-run for checks-pass (2026-12-15T07:46:48.955Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-15T07:46:48.955Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-15T07:46:48.955Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-15T07:47:18.993Z)
- ev-6: living-doc-current for living-doc (2026-12-15T07:48:02.861Z)
<!-- ospec:evidence:end -->
