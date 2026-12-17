# model-vocabulary-fixes

## Intent and acceptance

corregir lo que halló la revisión del vocabulario de modelos

Acceptance: opencode se lista con `opencode models --standalone` y los cuatro textos lo describen como orden que no cambia la configuración del host ni deja procesos y solo escribe los datos propios de OpenCode; un modelo de un proveedor sin ningún modelo en la lista se escribe tal cual y doctor da info con la acción de configurarlo o iniciar sesión, y solo uno de un proveedor listado que falta se omite con aviso y da warn; solo una línea <proveedor>/<modelo> sin espacios cuenta como modelo y sin ninguna la lista no está disponible; con un opencode falso primero en el PATH y un mapa con opencode.premium en un XDG_CONFIG_HOME temporal, los siete ficheros de tests de instaladores dan 0 llamadas; el resumen de Antigravity muestra lo que se escribe y avisa con el arreglo de un valor sin forma de alias y de un alias desconocido; el ADR 0017 y docs/model-routing.md explican el desfase con versiones anteriores y su arreglo; docs/target-capabilities.md atribuye codex debug models a codex-rs/cli/src/main.rs; cada arreglo tiene su test con ejecutables falsos

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T13:48:52.257Z):

> Haz un cambio IDD de tipo bug con id `model-vocabulary-fixes` que corrige lo que encontró la revisión de E1.156 `model-vocabulary-as-data` (commit d2a91d0 de esta rama; su registro está en idd/archive/2026-12-17-model-vocabulary-as-data/). Regístralo como seguimiento con `ospec record completes --change model-vocabulary-fixes --of model-vocabulary-as-data`, así que no lleva línea de changelog propia. Lo que hay que corregir, ya comprobado en esta máquina con OpenCode 2.5.1:
>
> 1. `opencode models` no es de solo lectura tal como se lanza: se conecta al servicio de OpenCode en segundo plano y, si no hay uno, lo arranca, y `opencode serve --service` sigue vivo al terminar. Con otra configuración y el servicio del usuario ya en marcha se queda 20 s bloqueado y sale con 1. Con `opencode models --standalone` usa un servidor privado que termina con la orden: sale con 0 en menos de 2 s y no deja procesos, aunque escribe su base de datos y su log en el directorio de datos de OpenCode, como cualquier orden suya. La orden de listar de su entrada en scripts/lib/model-vocabulary.js pasa a `opencode models --standalone`. REQ-idd-019, docs/target-capabilities.md, docs/model-routing.md y el ADR 0017 dicen exactamente eso: no cambia la configuración del host ni deja procesos; solo escribe los datos propios de OpenCode.
> 2. La lista depende de los proveedores que el usuario tiene configurados: antes de `opencode auth login` solo salen los modelos gratuitos de `opencode/*`. Así, el instalador omite todos los tiers asignados y, tras el login, doctor dice que todo está bien mientras los agentes instalados siguen sin modelo. Arreglo: un modelo cuyo proveedor (la parte antes de la primera `/`) no tiene ningún modelo en la lista no se juzga: el instalador lo escribe tal cual y doctor da `info` diciendo que ese proveedor no aparece en la lista (con la acción de configurarlo o iniciar sesión). Solo un modelo cuyo proveedor sí aparece pero él no lo hace se omite en el instalador y da `warn` en doctor, con el arreglo `--model <tier>=<nuevo>`.
> 3. Solo cuenta como modelo una línea con la forma `<proveedor>/<modelo>`, sin espacios. Si no hay ninguna, la lista no está disponible: `info` en doctor y nombres tal cual en el instalador.
> 4. Los tests existentes de los instaladores lanzan el `opencode` real del PATH cuando el `models.yaml` real del usuario asigna modelos a OpenCode, porque leen ese mapa: `install-target.js:370` (`deps.userModelsOptions || {}`) y `engram-setup.js:691` sin `homedir`. La revisión lo midió con un `opencode` falso que registraba cada llamada y un mapa con `opencode.premium`: hubo llamadas en with-sdd.test.js, with-extras.test.js, opencode-discovery.test.js, shared-dir.test.js, install-target.test.js, install-global-opencode.test.js y tests/integration/installation-convergence.test.js. Ningún test debe leer el mapa real del usuario ni lanzar el `opencode` real. Tú decides cómo, contrastándolo con cómo aíslan HOME y XDG los tests de doctor, que ya dan 0 llamadas. Compruébalo con la misma medida: un `opencode` falso primero en el PATH, que registre cada llamada, y un mapa con `opencode.premium` en un XDG_CONFIG_HOME temporal; tras pasar esos ficheros debe haber 0 llamadas.
> 5. El instalador de Antigravity anuncia en su resumen modelos que no escribe. Con `--model premium=Gemini-4-Neon-High --model cheap=flash-lite` muestra los dos, pero el generador omite `model` en ambos y no avisa (un `flash-lite` por `flash_lite` pasa en silencio). El resumen debe mostrar lo que de verdad se escribe: un tier omitido sale como modelo de la sesión. El instalador avisa con el arreglo, como ya hace en OpenCode, de un valor sin forma de alias, que omite, y de un alias que el dato no conoce, que sí escribe.
> 6. Una versión anterior de ospec que lee un mapa con un valor de Antigravity fuera de `pro`, `inherit`, `flash` y `flash_lite` ignora el fichero entero, también lo asignado a los demás hosts, y se niega a escribirlo. Pasa cuando conviven instalaciones de versiones distintas en varios hosts. Dilo en las consecuencias del ADR 0017 y en docs/model-routing.md, con el arreglo: actualizar ospec en todos los hosts o quitar ese tier con `--model <tier>=`.
> 7. docs/target-capabilities.md atribuye `codex debug models` a la referencia de órdenes de Codex, que no la nombra. La orden está en su código fuente: `codex-rs/cli/src/main.rs`, subcomando `debug`, variante `Models` («Render the raw model catalog as JSON»), y `--bundled` («Skip refresh and dump only the bundled catalog shipped with this binary»), en la rama main. Corrige la atribución.
>
> Cada arreglo lleva su test. Lo de ospec doctor y del instalador se prueba con un ejecutable falso, nunca con el `opencode` real. Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres. Antes de `ospec close`, registra el mensaje de commit con `ospec record commit-message`: asunto `fix(models): …` en español y un cuerpo que dice por qué y, en viñetas, qué cambia, citando E1.156. Haz el cambio más pequeño que corrija los siete puntos y resuelve en él lo que nazca de ellos. No toques los ítems aparcados del roadmap. No escribas en ningún fichero un ejemplo literal con forma de secreto. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261217-134407, 2026-12-17T13:49:16.639Z:

> En OpenCode, un modelo del mapa sin `/` (sin parte de proveedor): ¿se toma el valor entero como proveedor, que no aparece en la lista, y por tanto no se juzga (se escribe tal cual e info en doctor), o se avisa como modelo sin la forma <proveedor>/<modelo>? → Se toma el valor entero como proveedor: no aparece en la lista, así que no se juzga; el instalador lo escribe tal cual y doctor da info. Sigue la regla de la parte antes de la primera / sin otra rama y nunca bloquea.
> En ospec doctor, ¿un info por cada tier cuyo proveedor no aparece en la lista (con el tier como sujeto, como los warn), o uno solo por proveedor? → Un info por tier, con el tier como sujeto y nombrando el proveedor, como los warn de la misma comprobación.
> En ospec doctor, cuando unos tiers de OpenCode no se juzgan porque su proveedor no aparece, ¿sale el ok de models para los que sí se juzgaron y están en la lista, o solo cuando todos se juzgaron y están? → El ok solo cuando todos los tiers asignados se juzgaron y están en la lista; si alguno no se juzgó, hablan sus info y los warn, sin un ok que haga creer que todo se comprobó.
> Cuando el instalador de OpenCode escribe tal cual un modelo cuyo proveedor no aparece en la lista, ¿dice algo (un aviso o una nota) o calla como cuando no puede listar? → Calla, como cuando no puede listar: lo escribe y el resumen lo muestra; el info de doctor nombra el proveedor y el arreglo.
> En el resumen del instalador de Antigravity, ¿con qué palabra sale un tier que no escribe model (un valor sin forma de alias, o inherit): heredado, como el tier session y el modelo que OpenCode no lista, o modelo de la sesión? → heredado, la palabra que el resumen ya usa para un tier cuyos agentes usan el modelo de la sesión; inherit sale igual, porque tampoco escribe model.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/architecture/decisions/0017-vocabulario-de-modelos-como-dato.md`, `docs/model-routing.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/target-capabilities.md`, `handbook/agentes/modelos.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/codex-hook-shell.test.js`, `scripts/configure/codex-smoke.test.js`, `scripts/configure/engram-setup.test.js`, `scripts/configure/install-antigravity.test.js`, `scripts/configure/install-claude.test.js`, `scripts/configure/install-codex.test.js`, `scripts/configure/install-global-copilot.test.js`, `scripts/configure/install-global-opencode.test.js`, `scripts/configure/install-output.js`, `scripts/configure/install-output.test.js`, `scripts/configure/install-target.js`, `scripts/configure/install-target.test.js`, `scripts/configure/installer-adapter.test.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/configure/shared-dir.test.js`, `scripts/configure/with-extras.test.js`, `scripts/configure/with-sdd.test.js`, `scripts/evals/bench/hosts/agy.test.js`, `scripts/lib/model-vocabulary.js`, `scripts/lib/model-vocabulary.test.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`, `scripts/lib/target-profiles/opencode.js`, `scripts/lib/user-models.js`, `scripts/lib/user-models.test.js`, `tests/integration/installation-convergence.test.js`, `tests/integration/mcp-pin-upgrade.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La orden de listar de OpenCode pasa a opencode models --standalone y conserva el plazo de 30 s
- Una línea cuenta como modelo solo con la forma ^[^/\s]+/\S+$: el modelo puede llevar más / (los de openrouter), el proveedor no
- install-target.js lee el mapa del hogar y el entorno inyectados (deps.homedir, deps.env), como withEngramStep e install-claude; los tests que lanzan un instalador sin hogar falso pasan uno temporal y un entorno vacío, como los de doctor
- El resumen de Antigravity muestra writableModel de cada tier; los avisos de alias se escriben con la misma vía que los de OpenCode
- Una salida sin ninguna línea <proveedor>/<modelo> cuenta como no poder listar: info en doctor y nombres tal cual en el instalador
- La orden que añade un proveedor a la lista de OpenCode (opencode auth login) vive en su entrada del vocabulario, y la acción del info de doctor la nombra
- Los tests sin hogar falso pasan userModelsOptions con un hogar vacío y un entorno vacío (o solo cuando no fingen el hogar), porque homedir y env cambian también el destino y otras rutas del instalador; los que heredan el entorno del desarrollador fijan XDG_CONFIG_HOME en su hogar falso
<!-- ospec:decisions:end -->

Notas:

- Los envoltorios de los tests añaden `userModelsOptions` solo cuando el test no finge el hogar; con `homedir` el instalador ya lee el mapa de ese hogar con `env` o un entorno vacío.
- Medida del punto 4: con un `opencode` falso primero en el PATH que registra cada llamada y un mapa con `opencode.premium` en un `XDG_CONFIG_HOME` temporal, los siete ficheros dan 0 llamadas; con la misma medida, todos los tests de `scripts/` y `tests/` dan 0 llamadas y 0 lecturas de ese mapa.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-17T13:58:42.355Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-17T14:08:07.902Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-17T14:08:38.462Z)
- ev-4: check-run for checks-pass (2026-12-17T14:10:34.611Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-17T14:10:34.611Z)
- ev-6: living-doc-current for living-doc (2026-12-17T14:13:05.203Z)
<!-- ospec:evidence:end -->
