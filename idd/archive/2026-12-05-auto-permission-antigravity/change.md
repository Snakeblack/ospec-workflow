# auto-permission-antigravity

## Intent and acceptance

En la ejecución automática sobre Antigravity una orden crítica o una lectura de secreto corre sin parar la ejecución: sin --mode auto, agy ejecuta tanto ask como force_ask, el conductor arranca sin comprobar que el guard de ospec en Antigravity pare una orden crítica, y el lanzador deja campos variables de run_command en la clave de aprobación

Acceptance: Con agy --print y la marca de la ejecución, una orden normal corre, un ask crítico (orden o lectura de secreto) deja su petición y para la ejecución como blocked at permission, un deny y un fallo de inspección se bloquean y, tras ospec auto resume --allow, la llamada aprobada corre aunque cambie el resumen o la espera; la ejecución no arranca (host-guard) cuando el guard de ospec en Antigravity falta, está desactivado o no para una orden crítica de prueba; tests de contrato con las entradas reales de agy 1.5.25 y docs/target-capabilities.md actualizado con la versión verificada

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-05T18:34:56.013Z):

> continua

Answer 1 — open-facts, user, 2026-12-05T18:37:26.713Z:

> todas las recomendadas

Answer 2 — retract persistent-data, user, 2026-12-05T19:04:28.340Z:

> opcion A
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/ospec-hooks-launch.test.js`, `scripts/hooks/pre-tool-use-auto-antigravity.test.js`, `scripts/lib/auto-host-antigravity.js`, `scripts/lib/auto-host-antigravity.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Antes del primer turno en Antigravity, y al reanudar, el conductor prueba toda copia habilitada del guard PreToolUse de ospec que Antigravity descubre (plugin global ~/.gemini/config/plugins/ospec-workflow/hooks.json si no está desactivado en ~/.gemini/config/config.json ni en su manifiesto, hooks.json global legado y copias del repositorio en .agents, .agent, _agents y _agent, tanto plugins/ospec-workflow/hooks.json como hooks.json, leídos solo como ficheros regulares). Cada copia habilitada debe denegar la orden crítica de prueba dejando su petición; si no hay ninguna o alguna falla, la ejecución se niega con host-guard.
- En adaptAntigravityHookInput, para run_command se quitan de tool_input el texto libre (toolSummary, toolAction si son cadena), las esperas (WaitMsBeforeAsync, NotificationTimeoutSeconds si son número finito) y el CommandLine ya copiado sin cambios a command, manteniendo atados command, Cwd, IsDaemon y el resto de argumentos; así una llamada aprobada con --allow no se rebloquea si el modelo cambia el resumen o la espera al reintentar.
- En normalizeAntigravityHookOutput, cuando OSPEC_AUTO_SESSION está definido y el guard responde permissionDecision allow con la razón de aprobación automática (AUTO_APPROVED_REASON), el lanzador emite {decision: "allow", reason} para que también las cuentas con --mode auto honren la aprobación del usuario; en el resto de llamadas y sin la marca sigue escribiendo salida vacía.
- En launcherFailure, cuando OSPEC_AUTO_SESSION está definido y falla la inspección de pre-tool-use, el lanzador responde deny en todos los hosts en vez de ask/force_ask (que en agy --print sin --mode auto ejecuta la orden sin preguntar); sin la marca conserva ask/force_ask.
- Tras la revisión de confianza (F-898ff47b8bb73dae y F-f0d9a2bbb2c91e3a, validada por review-correction): parseAntigravityHookScript solo expande ~/ cuando no lleva comillas en POSIX y rechaza %, ~ en Windows o entre comillas y metacaracteres sin comillas; normalizeAntigravityHookOutput falla cerrado a deny ante cualquier permissionDecision ask mientras OSPEC_AUTO_SESSION esté activo.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-05T18:43:37.835Z)
- ev-2: check-run for checks-pass (2026-12-05T18:49:02.375Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-05T18:49:02.375Z)
- ev-4: frozen-review for trust-review (2026-12-05T18:57:27.041Z, relayed)
- ev-5: frozen-review for trust-review (2026-12-05T19:01:40.337Z, relayed)
- ev-6: check-run for checks-pass (2026-12-05T19:03:24.483Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-05T19:03:24.483Z)
- ev-8: living-doc-current for living-doc (2026-12-05T19:04:28.563Z)
<!-- ospec:evidence:end -->
