# auto-turn-idle-cap

## Intent and acceptance

Un turno de ospec auto se corta por inactividad de su transcripción, con un tope duro alto de último recurso, y un turno cortado que avanzó el cambio o el árbol no cuenta como error del host

Acceptance: Con un host simulado y relojes inyectables: un turno que sigue escribiendo pasa de 60 minutos sin cortarse; uno que deja de escribir N minutos se corta como timed_out; un turno cortado que avanzó el cambio o el árbol no cuenta para los dos errores seguidos y uno sin avance sí; una ejecución sin cortes se comporta como hoy. REQ-idd-031, su escenario del turno cortado y la documentación de ospec auto ya no nombran el tope fijo de 60 minutos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T12:32:59.567Z):

> Haz el ítem E1.157 auto-turn-idle-cap de docs/roadmaps/harness-evolution.md (su sección «### E1.157») como un cambio IDD con id auto-turn-idle-cap (kind feature). Hoy un turno de ospec auto se corta a los 60 minutos fijos (TURN_TIMEOUT_MS en scripts/lib/auto-hosts.js y el timeoutMs de headlessTurn en cada scripts/lib/auto-host-*.js), y un turno cortado cuenta como error del host: dos seguidos paran la ejecución en failed con host-error (scripts/lib/auto-conductor.js, hacia la línea 432, REQ-idd-031). El usuario eligió la estrategia recomendada, que la sección recoge: (1) el turno se corta por inactividad, cuando su transcripción lleva N minutos sin crecer; (2) queda un tope duro alto de último recurso para un turno que escribe sin parar; (3) un turno cortado que cambió el estado del cambio (state.yaml) o el árbol de trabajo no cuenta como error del host, así que dos cortes con avance no paran la ejecución; uno sin avance sigue contando. El mensaje al reanudar sigue diciendo que el turno se cortó, y una ejecución sin cortes se comporta como hoy. Los hechos abiertos de la sección los decide el cambio con evidencia, no de memoria: (a) N tiene que superar la orden más larga que no escribe nada en la transcripción, así que mide en esta máquina cuánto tarda node scripts/check.js entero y deja margen; el tope duro tiene que superar un turno largo con el worker y las revisiones. (b) En qué hosts llega a la transcripción la actividad de los subagentes mientras trabajan: en Claude sí; para los demás contrasta con lo que ya documenta docs/target-capabilities.md y con sus adaptadores, sin lanzar sus CLI, y un host del que no se sabe conserva un tope que no corte un turno largo. (c) Si N y el tope duro se pueden cambiar en ospec auto start (y se conservan al reanudar, como --effort). Hecho cuando, con un host simulado en los tests: un turno que sigue escribiendo pasa de 60 minutos sin cortarse (usa relojes y plazos inyectables, nunca esperas reales); uno que deja de escribir N minutos se corta como timed_out; un turno cortado que avanzó el cambio o el árbol no cuenta para los dos errores seguidos, y uno sin avance sí; una ejecución sin cortes se comporta como hoy. Actualiza REQ-idd-031 y su escenario del turno cortado, y la documentación de ospec auto que nombre el tope de 60 minutos.

Answer 1 — open-facts, user-dialog, 2026-12-18T13:34:52.072Z:

> ¿N = 15 minutos sin que la transcripción crezca y tope duro = 240 minutos? Evidencia: node scripts/check.js entero tarda 107 s en esta máquina (dos medidas, 107 y 107,3 s); el mayor silencio en las 60 transcripciones de .ospec/auto es de 116 s; el worker de E1.82 trabajó 51 min seguidos en un subagente y el ítem E1.82 entero, con sus revisiones repetidas, duró 2 h 46 min. → Sí: N = 15 minutos y tope duro = 240 minutos. 15 minutos es más de 8 veces lo que tarda check.js entero aquí (107 s) y el mayor silencio visto (116 s), con margen para una máquina más lenta; un turno colgado solo pierde esos 15 minutos sin gastar. 240 minutos supera el ítem E1.82 entero (2 h 46 min, con sus revisiones repetidas).
> ¿Avance de un turno cortado = la huella que ya usa la parada por falta de avance (state.yaml del cambio, git status --porcelain --untracked-files=all y git diff HEAD) distinta de la de antes del turno? ¿Un corte con avance reinicia a 0 los errores seguidos y los turnos sin avance, como un turno sin error, mientras que uno sin avance suma un error como hoy, y un primer turno sin sesión cortado sigue parando la ejecución? → Sí: la misma huella de la parada por falta de avance, comparada con la de antes del turno. Un corte con avance reinicia a 0 los errores seguidos y los turnos sin avance, como un turno sin error; uno sin avance suma un error como hoy; un primer turno cortado sin sesión sigue parando la ejecución, porque no hay sesión que reanudar.
> ¿N y el tope duro se cambian en ospec auto start con --turn-idle-minutes <n> y --turn-max-minutes <n> (minutos enteros desde 1, la inactividad menor que el tope duro; si no, error de uso), se guardan en run.json junto a effort y se conservan al reanudar sin cambiarse en resume? Una ejecución anterior sin esos campos usa los valores por defecto de su host. → Sí: --turn-idle-minutes y --turn-max-minutes en start, enteros desde 1, guardados en run.json junto a effort y conservados al reanudar; resume no los cambia. Se rechaza con error de uso cuando se pasan los dos y la inactividad no es menor que el tope duro. Una ejecución sin esos campos usa los valores por defecto de su host. Los valores medidos aquí no valen para un proyecto cuyo check sin salida dure más.
> ¿El mensaje a la sesión tras un corte sigue igual (was cut off at the time limit of a turn), el error del turno dice qué tope fue (no output for 15 minutes o past the turn's limit of 240 minutes) y la salida de la ejecución añade una línea cuando un corte con avance no cuenta como error del host? → Sí: el mensaje a la sesión no cambia; el error del turno dice qué tope fue (no output for <N> minutes o past the turn's limit of <M> minutes), y la salida de la ejecución añade una línea cuando un corte con avance no cuenta como error del host.
> ¿Solo Claude Code corta por inactividad por defecto? Su stream-json escribe un latido tool_progress cada 30 s mientras corre un Agent o un Bash, y los task_progress de sus subagentes. En Cursor, OpenCode, Codex, GitHub Copilot y Antigravity ni docs/target-capabilities.md ni sus adaptadores muestran actividad de subagentes en la transcripción, así que ahí queda solo el tope duro de 240 minutos, salvo que la ejecución pida la inactividad. → Sí: solo Claude Code corta por inactividad por defecto; Cursor, OpenCode, Codex, GitHub Copilot y Antigravity quedan solo con el tope duro de 240 minutos, porque nada documenta que la actividad de sus subagentes llegue a la transcripción y un worker puede pasar 51 minutos en uno; --turn-idle-minutes activa la inactividad en cualquier host.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/target-capabilities.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-host-antigravity.js`, `scripts/lib/auto-host-codex.js`, `scripts/lib/auto-host-copilot.js`, `scripts/lib/auto-host-cursor.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/auto-hosts.js`, `scripts/lib/auto-hosts.test.js`, `scripts/lib/auto-run.js`, `scripts/lib/headless-session.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- runProcess corta el proceso por inactividad cuando su stdout (la transcripción) lleva idleMs sin crecer, además del tope duro timeoutMs; los dos marcan timedOut y el resultado dice cuál fue. Los temporizadores se inyectan, para probarlo sin esperas reales.
- Valores por defecto: inactividad 15 minutos y tope duro 240 minutos. Solo Claude Code corta por inactividad por defecto, porque su stream-json escribe un latido cada 30 s con un Agent o un Bash en curso; Cursor, OpenCode, Codex, GitHub Copilot y Antigravity quedan con el tope duro de 240 minutos.
- ospec auto start acepta --turn-idle-minutes y --turn-max-minutes (enteros desde 1; error de uso si se pasan los dos y la inactividad no es menor), que run.json guarda junto a effort y resume conserva sin cambiarlos; una ejecución sin esos campos usa los valores de su host, y --turn-idle-minutes activa la inactividad en cualquier host.
- Un turno cortado cuya huella (state.yaml del cambio, git status y git diff HEAD) cambió respecto a la de antes del turno no cuenta como error del host: pone a 0 los errores seguidos y los turnos sin avance, y la ejecución lo dice en una línea; uno sin avance suma un error como hoy, y un primer turno cortado sin sesión sigue parando la ejecución. El mensaje a la sesión no cambia.
- run.json guarda turn_idle_minutes y turn_max_minutes solo cuando start los recibe, y al leerse rechaza con run-invalid uno que no sea un entero desde 1, como ya hace con spend; createHost los pasa a milisegundos para el adaptador.
- Un corte con avance no lee los gates en ese turno: sigue con el mensaje de corte, que manda a la sesión a ejecutar ospec next, y el turno siguiente trata los gates como siempre.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-18T13:54:07.280Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-18T13:54:07.280Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-18T13:54:07.280Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-18T13:54:55.775Z)
- ev-5: living-doc-current for living-doc (2026-12-18T13:56:43.876Z)
<!-- ospec:evidence:end -->
