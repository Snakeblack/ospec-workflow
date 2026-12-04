# auto-permission-opencode

## Intent and acceptance

En la ejecución automática sobre OpenCode una orden crítica corre sin parar la ejecución: OpenCode 2.0.32 aplica una sola copia del plugin de ospec por id (la global si existe), y una instalación anterior a la política responde ask, que --auto aprueba; la ejecución arranca sin comprobar que la copia aplicada pare una orden crítica

Acceptance: Con opencode run --auto y la marca de la ejecución, una orden normal corre, un ask crítico deja su petición y para la ejecución como blocked at permission, un deny se bloquea y, tras ospec auto resume --allow, la orden aprobada corre; la ejecución no arranca (host-guard) cuando la copia de ospec en OpenCode no para una orden crítica de prueba; un test por caso, y docs/target-capabilities.md lo dice para OpenCode con la versión verificada

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-03T23:38:36.058Z):

> continua

Answer 1 — open-facts, user, 2026-12-03T23:43:01.888Z:

> a

Answer 2 — retract persistent-data, user, 2026-12-04T00:02:26.307Z:

> 1.A
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-host-cursor.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/auto-host-opencode.test.js`, `scripts/lib/auto-hosts.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Antes del primer turno en OpenCode, y al reanudar, el conductor prueba cada copia de ospec que OpenCode carga: ospec.js en plugin/ y plugins/ del directorio del usuario ($XDG_CONFIG_HOME/opencode o ~/.config/opencode), de OPENCODE_CONFIG_DIR y de .opencode/ del repositorio, leído solo como fichero regular. Toda copia debe denegar la orden crítica de prueba dejando su petición (respuesta del usuario: a), aunque OpenCode 2.0.32 aplique solo la del usuario; si no hay copia o alguna no la para, la ejecución se niega con host-guard.
- La prueba ejecuta el binario ospec-hooks de cada copia, encontrado como lo encuentra resolveBinary del plugin (plugins/../release/dist, plugins/../../release/dist, PATH), con la entrada que el plugin le da a una orden de OpenCode (shell con {command}) y OSPEC_OUTPUT_REDACTION=1; no carga el módulo del plugin. Una instalación que lleva el binario con la política lleva también un plugin para OpenCode 2.x.
- La prueba común (PROBE_COMMAND y stopsProbe: directorio temporal con la marca, denegación y petición registrada) pasa a scripts/lib/auto-hosts.js, y Cursor y OpenCode la comparten; cada host solo aporta cómo ejecuta su guard.
- Tras la revisión de confianza (F-bb40dca0aadde095): la prueba ejecuta los binarios ospec-hooks propios de cada copia, buscados desde la ruta del plugin y desde su ruta real (el plugin resuelve su directorio desde import.meta.url, que puede seguir un enlace), y todos deben denegar; una copia sin binario propio no cuenta y la ejecución se niega, porque el plugin usaría el ospec-hooks del PATH, que no viaja con esa copia.
- Tras la validación de la corrección: un mismo binario alcanzado por la ruta del plugin y por su ruta real (como bajo un directorio temporal enlazado, /var → /private/var en macOS) se prueba una vez, deduplicado por su ruta real; y cada ospec.js debe ser el plugin que ospec genera para OpenCode 2.x (contiene setup: setupOspecWorkflow y ctx.tool.hook("execute.before", leído hasta 1 MiB), porque OpenCode 2.x no aplica uno sin ese punto de entrada y su binario no guardaría nada. Un test comprueba que PLUGIN_SOURCE lleva esas marcas.
<!-- ospec:decisions:end -->

La cuarta decisión sustituye en la segunda la búsqueda del binario en el `PATH`: una copia sin binario propio no cuenta.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-03T23:45:46.684Z)
- ev-2: check-run for checks-pass (2026-12-03T23:52:04.012Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-03T23:52:04.012Z)
- ev-4: frozen-review for trust-review (2026-12-04T00:11:18.166Z, subagent-stop)
- ev-5: check-run for checks-pass (2026-12-04T00:14:38.335Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-04T00:14:38.335Z)
- ev-7: frozen-review for trust-review (2026-12-04T00:26:27.267Z, subagent-stop)
- ev-8: check-run for checks-pass (2026-12-04T00:28:08.022Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-04T00:28:08.022Z)
- ev-10: living-doc-current for living-doc (2026-12-04T00:28:08.367Z)
<!-- ospec:evidence:end -->
