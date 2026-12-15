# auto-frictions-roadmap

## Intent and acceptance

añadir E1.139, E1.140 y la regla del CI que falla tras el release

Acceptance: docs/roadmaps/harness-evolution.md tiene las filas pending de E1.139 y E1.140 detrás de E1.138, el párrafo del 2026-12-15, las secciones «### E1.139» y «### E1.140» detrás de la de E1.138 y el bloque C con «─ E1.90 ─ E1.139 ─ E1.131 ─ E1.140 ─»; AGENTS.md añade al final del paso 6 la regla del CI que falla tras el commit de release sin cambiar ningún encabezado; node scripts/check.js pasa

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T14:01:42.097Z):

> Haz un cambio IDD de tipo docs con id `auto-frictions-roadmap` que añade dos ítems a docs/roadmaps/harness-evolution.md y una regla a AGENTS.md, por decisión del usuario del 2026-12-15 tras recopilar las fricciones de las tandas de `ospec auto` que cerraron el grupo «Fricciones y defectos del harness» (PR #626 a #630). Sigue el formato de E1.138 en cada sitio: una fila `pending` en la tabla «Estado y orden» detrás de la de E1.138, un párrafo «… entraron el 2026-12-15 …» detrás del de E1.138, una sección «### E1.139» y otra «### E1.140» detrás de la de E1.138, y el orden del bloque C, que pasa de «─ E1.90 ─ E1.131 ─» a «─ E1.90 ─ E1.139 ─ E1.131 ─ E1.140 ─». E1.139 `auto-session-test-env` (bugfix): los tests que lanzan un hook o el lanzador quitan del entorno heredado `OSPEC_AUTO_SESSION` y las demás marcas de una sesión automática, salvo los que las fijan a propósito; hecho cuando `OSPEC_AUTO_SESSION=<directorio vacío> node scripts/check.js` y `go test ./...` dan el mismo resultado que sin la marca y no escriben nada en ese directorio. E1.140 `auto-commit-message` (feature): una orden del CLI con la que la sesión registra el mensaje de commit del cambio, que el CLI valida (Conventional Commits y sin atribución, con `findAttribution`) y `ospec auto` usa al confirmar el cambio cerrado; depende de E1.131. El párrafo dice que el usuario colocó E1.139 por delante de E1.131 porque lo paga cada ejecución automática, y E1.140 detrás de E1.131. En AGENTS.md, al final del paso 6 (Merge) del Delivery Order, añade en inglés y en el estilo del fichero la regla para cuando el CI de la PR falla después del commit de release: la rama no se reescribe; se cierra la PR sin fusionar, con un comentario que nombra la que la sustituye, y se abre otra rama desde los commits de los cambios, sin el de release, con el arreglo como seguimiento (`ospec record completes`) y el commit de release rehecho encima. No cambies ningún encabezado de AGENTS.md: scripts/manifest-sync.test.js los lee. Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres. Fija la línea del changelog con `ospec record changelog`. No escribas en ningún fichero un ejemplo literal con forma de secreto. La entrega la hace la sesión principal.

Answer 1 — open-facts, delegated, run auto-20261215-134948, 2026-12-15T14:02:09.899Z:

> ¿La regla nueva de AGENTS.md deja que el fallo del CI tras el commit de release siga parando para el usuario, como dice la aprobación permanente de AGENTS.md, y solo describe cómo se entrega el arreglo que pida, o deja aplicarla sin preguntar? → Sigue parando: el fallo del CI es un check que falla y para para el usuario, como dice la aprobación permanente; la regla solo dice cómo se entrega el arreglo que el usuario pida y lo recuerda en una cláusula.
> ¿La rama que sustituye a la PR cerrada se llama <type>/<change-id> con el id del cambio de arreglo, como dice el paso 2, o con el nombre de la rama original más un sufijo? → Con el id del cambio de arreglo, <type>/<change-id> como dice el paso 2; así se hizo con fix/counterproof-log-windows en la PR #630.
> ¿El commit de release rehecho conserva la versión X.Y.Z de la PR cerrada, o la vuelve a elegir como dice What Publishes a Version sobre todo lo que lleva la rama nueva, arreglo incluido? → La vuelve a elegir como dice What Publishes a Version, sobre todo lo que lleva la rama nueva con el arreglo incluido; no se fija la versión de la PR cerrada.
> Además del bloque C, ¿se actualizan las otras dos líneas del roadmap que enumeran el mismo orden (el esquema «Modo automático» y «Tramos que faltan» de E1.111), dejando como están la fila y el «Depende de» de E1.131 y de E1.123? → Sí: se actualizan también el esquema «Modo automático» y «Tramos que faltan» de E1.111, que enumeran el mismo orden, y la fila y el «Depende de» de E1.131 y de E1.123 quedan como están, porque registran la orden de su fecha y siguen siendo ciertos.
> ¿El Alcance de E1.139 cubre también los tests que llaman al guard en proceso (pre-tool-use.test.js, text-arguments.test.js e internal/hooks/pretooluse_test.go, que fallan igual con la marca) o solo los que lanzan un hook o el lanzador, como dice el encargo? → Sí, cubre también las llamadas en proceso: sin ellas el «Hecho cuando» no se cumple, porque pre-tool-use.test.js (30 fallos), text-arguments.test.js (3) y pretooluse_test.go (22) fallan con la marca sin lanzar nada.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `docs/roadmaps/harness-evolution.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El Problema de E1.139 sigue al código y no al encargo: parity-contract.test.js lanza pre-tool-use.js, post-tool-use.js y subagent-stop.js directamente, no el lanzador; el deny sale de applyAutoRun de pre-tool-use.js, que también escribe la petición con recordAutoRequest; launcherFailure del lanzador hace lo mismo con la marca y lo prueba ospec-hooks-launch.test.js.
- Las cifras de E1.139 se midieron en este cambio el 2026-12-15 con OSPEC_AUTO_SESSION apuntando a un directorio vacío: en JS fallan 3 tests de parity-contract.test.js, 30 de pre-tool-use.test.js, 11 de ospec-hooks-launch.test.js y 3 de text-arguments.test.js, y en Go 22 de internal/hooks/pretooluse_test.go; sin la marca, 0. Todos escriben permission-requests.jsonl en ese directorio. post-tool-use, stop, idd-nudge.parity, staged-validator.integration, ospec-doctor, codex-hook-shell y cmd/ospec-hooks/integration_test.go heredan la marca sin efecto.
- E1.139 nombra las tres marcas de SESSION_MARKERS (scripts/lib/auto-hosts.js): OSPEC_AUTO_RUN, OSPEC_AUTO_SESSION y OSPEC_AUTO_ALLOW, y su excepción incluye el test de ospec-hooks-launch.test.js que fija la marca a propósito para probar launcherFailure.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-15T14:05:27.862Z)
- ev-2: living-doc-current for living-doc (2026-12-15T14:05:27.953Z)
<!-- ospec:evidence:end -->
