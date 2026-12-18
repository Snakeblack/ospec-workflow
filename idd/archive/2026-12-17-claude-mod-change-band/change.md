# claude-mod-change-band

## Intent and acceptance

El mod ospec-workflow-mod de Claude Code pinta una banda sobre el prompt con el cambio IDD abierto, su nivel de riesgo, sus obligaciones pendientes y el gate abierto, leída de ospec status --json, y avisa cuando se abre un gate o falla un check (E1.81)

Acceptance: Con un cambio abierto, la banda refleja su estado tras cada orden del CLI; sin cambio abierto no aparece; un gate nuevo o un check fallido dan un aviso; un fallo del mod (ospec ausente, lento o con salida ilegible) no cambia el resultado de ninguna orden ni de ninguna herramienta; claude plugin test lo prueba con 2.1.346 y 2.1.337, y la sección 10 de docs/target-capabilities.md anota lo que solo se ve en una sesión interactiva

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T21:49:31.769Z):

> Haz el ítem E1.81 claude-mod-change-band de docs/roadmaps/harness-evolution.md (su sección «### E1.81») como un cambio IDD con id claude-mod-change-band. La banda va en el mod ospec-workflow-mod que entregó E1.80 (mods/claude/ospec-workflow-mod/, publicado por scripts/configure/claude-marketplace.js); lo que E1.80 probó en vivo de la API de mods está en la sección 10 de docs/target-capabilities.md y en su ficha. El código del mod vive en ese directorio del repositorio, nunca en la carpeta de mods de la sesión: usa la skill plugin-authoring y sus tipos solo como referencia de la API (Claude Code 2.1.346 instalado; el CI fija 2.1.337, así que lo que uses tiene que existir en las dos). Sus tests van con claude plugin test y el e2e de scripts/configure/e2e.test.js. Comprueba en vivo lo que se pueda sin interfaz (por ejemplo, con claude plugin test sobre el render de la banda y con claude -p --plugin-dir) y deja anotado en la sección 10 lo que solo se ve en una sesión interactiva.

Answer 1 — open-facts, delegated, run auto-20261217-214207, 2026-12-17T21:50:54.089Z:

> ¿Cuándo vuelve a leer el mod ospec status --json y desde qué directorio: solo en session.start y tras cada llamada Bash (del hilo principal o de un subagente) cuyo comando ejecuta el CLI, o también al final de cada turno; con el cwd de la sesión o con el toplevel de git? → En session.start, tras cada llamada Bash (del hilo principal o de un subagente) cuyo comando ejecuta el CLI (ospec, bin/ospec o scripts/ospec.js) y, como respaldo para las órdenes que el mod no ve, al final de cada turno; siempre desde el cwd de la sesión, con el ospec que encuentra en el PATH.
> Con varios cambios abiertos a la vez, ¿la banda muestra una línea por cambio, solo el primero por id con «+N», o solo «N cambios abiertos»? ¿El aviso sale una vez por par (cambio, gate) y por cada check fallido, y avisa de un gate que ya estaba abierto al empezar o reanudar la sesión? → Una línea por cambio abierto, ordenados por id, hasta 3 y después «+N more». El aviso sale una vez por par (cambio, gate) cuando el gate aparece abierto en una lectura posterior a la primera de la sesión, y una vez por cada check que pasa a fallar; lo que ya estaba abierto o fallando al empezar o reanudar la sesión no avisa, porque la banda ya lo muestra.
> ¿Lo ya avisado se guarda solo en memoria del mod (una reanudación toma como base lo abierto al arrancar) o en $.state con lasts: transcript? ¿Y entra aquí el nivel de riesgo en los ficheros de sesión de Stop y PreCompact (renderIddSummary y su port en Go, con sus goldens), que E1.79 dejó para E1.81, o pasa a otro ítem? → Solo en memoria del mod: la primera lectura de cada carga es la base y no avisa, así que una reanudación o una recarga nunca repite un aviso de algo que la banda ya muestra. Y sí entra aquí el nivel de riesgo en los ficheros de sesión de Stop y PreCompact, como decidió E1.79: en renderIddSummary y en su port en Go, con sus goldens.
> ¿Qué formato e idioma tienen la fila de la banda (p. ej. «ospec · <cambio> · risk <nivel> · pending <ids> · gate <id>», en inglés como el CLI) y los avisos, y se muestran todas las obligaciones pendientes o la primera con «+N»? → En inglés, como el CLI: «ospec · <change> · risk <level> · pending <ids> · gate <id>», sin pending ni gate cuando no hay y con «· failing <check>» cuando un check falla; todas las obligaciones pendientes, con la línea truncada al ancho de la banda. Avisos: «ospec: gate <gate> open on <change>» y «ospec: check <name> failed on <change>», por $.ui.notify y, cuando no se envía (Desktop, VS Code), por $.ui.toast.
> ¿Qué cuenta como «falla un check» para el aviso: solo un ospec check cuyo check configurado falla, eso más un ospec run de una obligación que falla, o cualquier orden ospec que sale con código distinto de 0? ¿Y qué muestra la banda si ospec no está en el PATH, tarda más del tope o devuelve algo ilegible: nada, o una línea tenue con la causa? → Solo un check configurado que falla en ospec check (un ospec run en rojo suele ser el rojo esperado de un test): ospec status --json gana por cambio un campo failing_checks con los checks cuya última ejecución falló, omitido cuando está vacío, y el mod avisa cuando aparece uno. Si ospec no está, tarda más de 10 s o devuelve algo ilegible, la banda no muestra nada y el resultado de la herramienta no cambia.

Answer 2 — user-decision, user, 2026-12-17T22:14:51.238Z:

> lo recomendado (A)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/empezar/instalacion.md`, `internal/iddsession/iddsession.go`, `internal/testdata/idd-session/one-idd/expected/session/fix-a/session-summary.md`, `mods/claude/ospec-workflow-mod/.claude-plugin/plugin.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `mods/claude/ospec-workflow-mod/types/index.d.ts`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/claude-marketplace.test.js`, `scripts/configure/e2e.test.js`, `scripts/hooks/lib/idd-session.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/ospec.lifecycle.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- ospec status --json gana por cambio failing_checks: los nombres, por orden alfabético, de los checks cuya última ejecución con propósito checks (la de ospec check, o la de un ospec run cuyo comando es el único check, que cuenta como ese check desde E4.15) salió con código distinto de 0; se omite cuando está vacío y el texto de status no cambia
- El resumen de sesión de PreCompact (renderIddSummary y RenderSummary en Go) gana la sección ## Risk level tras ## Intent, con el nivel solo, como el texto de status, y None mientras el intent es ambiguo; latest.md de Stop no cambia, porque no lo escribe renderIddSummary
- El mod relee ospec status --json en session.start, tras cada Bash cuyo comando ejecuta ospec, bin/ospec, ospec.cmd o scripts/ospec.js, y en turn.complete, sin esperar: el resultado de la herramienta vuelve tal cual y las lecturas se encadenan una tras otra, con una más si se pidió durante la anterior; tope de 10 s; un fallo, una salida ilegible o ok distinto de true vacían la banda
- La banda vive en $.state del mod (ospec-workflow-mod/band, sin lasts) como las líneas ya formadas; lo avisado vive en memoria del módulo: la primera lectura legible de cada carga es la base, y un gate o un check avisan al pasar de no abierto o no fallando a abierto o fallando entre dos lecturas legibles
- El mod declara su estado en el contrato types/index.d.ts que nombra el manifiesto (types): claude plugin validate 2.1.337 y 2.1.346 rechazan un $.state.set de un estado que no declara, y la build lo publica con el módulo
- En el mod, $ solo se pasa a funciones declaradas en lo alto de register.ts (read, refresh, notify), con el estado de la carga en un objeto del módulo que register reinicia: el motor no carga un módulo que pasa $ a una función definida dentro de register
- El mod ejecuta primero el ospec del PATH y, si ese no se puede ejecutar, node <root>/scripts/ospec.js del plugin ospec-workflow, con el root que su hook plugin.register (que solo observa y deja cargar todo plugin) guarda en $.state (ospec-workflow-mod/root): los procesos de un mod no reciben el bin/ de los plugins, que solo tiene la herramienta Bash (gate user-decision, opción A; probado en vivo en 2.1.337 y 2.1.346)
- La banda y los avisos solo muestran ids hechos de letras ASCII, dígitos, _ y -, y ospec status solo da en failing_checks nombres de esa gramática, la de las claves de los checks: un state.yaml versionado no puede llevar a la terminal secuencias de escape ni marcas bidi (hallazgo F-008dc1a9084461c0 de la revisión de seguridad y sus seguimientos)
- El hook plugin.register del mod deja decidir antes a los hooks de debajo (await next(e)) y guarda la raíz de ospec-workflow solo si el veredicto es allow, y devuelve ese veredicto: un plugin rechazado no arranca nada propio, así que el mod no ejecuta su scripts/ospec.js (hallazgo F-b35391652a827321; probado en vivo en 2.1.346 con un mod que lo rechaza por encima y por debajo, y con la contraprueba del hook anterior)
- Un registro de ospec-workflow que los hooks de debajo rechazan, en una carga o en una recarga, borra la raíz guardada (la deja vacía), así que el mod deja de ejecutar el scripts/ospec.js de un plugin que la sesión ya no carga (seguimiento de la validación de F-b35391652a827321, revisión 3 de 3)
- Una lectura da como mucho tres avisos y, si hay más gates abiertos o checks fallando nuevos, uno más con la cuenta: un state.yaml versionado no puede lanzar una ráfaga de notificaciones ni de hooks Notification; la banda y ospec status muestran el resto (F-7454df83640e2d0e)
- El hook plugin.register solo ve el veredicto de los hooks de debajo; un juez por encima del mod que rechaza ospec-workflow después de su propio next(e) no le llega, y la documentación dice que ese juez tiene que rechazar sin llamar a next(e) o rechazar también ospec-workflow-mod (F-edfdb6b462a011d1)
<!-- ospec:decisions:end -->

Seguimientos que la última validación deja fuera, sin bloquear:

- Si un juez por encima del mod empieza a rechazar `ospec-workflow` solo en una recarga posterior y sin llamar a `next(e)`, el hook no ve ese registro y la raíz de la admisión anterior se queda en el estado de la sesión.
- Con exactamente cuatro avisos nuevos, la lectura da tres y después `ospec: 1 more gates opened or checks failed`, en plural, en vez del cuarto aviso.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-17T22:10:27.297Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-17T22:10:27.297Z)
- ev-3: check-run for checks-pass (2026-12-17T22:21:07.744Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-17T22:21:07.744Z)
- ev-5: frozen-review for trust-review (2026-12-17T22:33:07.808Z, relayed)
- ev-6: check-run for checks-pass (2026-12-17T22:35:33.639Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-17T22:35:33.639Z)
- ev-8: frozen-review for trust-review (2026-12-17T22:39:31.661Z, relayed)
- ev-9: check-run for checks-pass (2026-12-17T22:42:40.281Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-17T22:42:40.281Z)
- ev-11: frozen-review for trust-review (2026-12-17T23:02:30.413Z, subagent-stop)
- ev-12: frozen-review for trust-review (2026-12-17T23:11:04.474Z, subagent-stop)
- ev-13: check-run for checks-pass (2026-12-17T23:14:17.891Z)
- ev-14: adr-impact-declaration for adr-impact-declaration (2026-12-17T23:14:17.891Z)
- ev-15: frozen-review for trust-review (2026-12-17T23:32:21.770Z, subagent-stop)
- ev-16: frozen-review for trust-review (2026-12-17T23:38:56.661Z, subagent-stop)
- ev-17: check-run for checks-pass (2026-12-17T23:41:05.979Z)
- ev-18: adr-impact-declaration for adr-impact-declaration (2026-12-17T23:41:05.979Z)
- ev-19: living-doc-current for living-doc (2026-12-17T23:41:18.757Z)
<!-- ospec:evidence:end -->
