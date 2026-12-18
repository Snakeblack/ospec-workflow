# auto-turn-cut-escalation

## Intent and acceptance

Tras cortar un turno o atender ospec auto stop, runProcess escala a SIGKILL y se resuelve aunque el hijo no cierre; y una huella de avance que git no puede leer entera no prueba avance

Acceptance: Con el proceso y el reloj simulados: un hijo que ignora el primer kill recibe SIGKILL tras la primera gracia y el turno sale timed_out; uno que no emite close ni tras SIGKILL deja que runProcess se resuelva tras la segunda gracia; lo mismo con el abort de ospec auto stop, que deja el turno parado; uno que sale con el primer SIGTERM no recibe SIGKILL; y un git status o git diff de la huella que falla o desborda hace que un corte cuente como error del host, mientras la parada por falta de avance sigue como hoy

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T14:45:36.944Z):

> Haz como un cambio IDD con id `auto-turn-cut-escalation` (kind bug) el seguimiento del cambio cerrado `auto-turn-idle-cap` (E1.157, idd/archive/2026-12-18-auto-turn-idle-cap/) que encontró una revisión independiente, y regístralo como su seguimiento con `ospec record completes --of auto-turn-idle-cap`, porque E1.157 sigue bajo [Unreleased] y van en la misma PR.
>
> Defecto 1 (WARNING confirmado): en scripts/lib/headless-session.js, `runProcess` corta un turno (tope duro o inactividad, `cutAfter`, hacia las líneas 126-131) y atiende `ospec auto stop` (`abort`, hacia 142-145) con un único `child.kill()` (SIGTERM), sin escalar, y su promesa solo se resuelve con los eventos `error` o `close` del hijo. Si el CLI del host atiende SIGTERM sin terminar, o termina pero un descendiente conserva abierto su stdout o stderr (en Windows `kill()` no mata a los descendientes), `close` no llega nunca: el turno no acaba, la ejecución queda `running` sin `timed_out` ni `host-error`, y un `start` nuevo se rechaza hasta matar los procesos a mano. Es anterior a E1.157, pero desde E1.157 es lo único que aplica los dos topes. El arreglo que eligió el usuario: tras el corte o el abort, si `close` no llega en un plazo de gracia corto (unos segundos, para un CLI que guarda su sesión al recibir SIGTERM), se manda SIGKILL; y si después de otro plazo corto sigue sin llegar `close` (un descendiente retiene los pipes), `runProcess` se resuelve igualmente con `timedOut` o `aborted` como corresponda, soltando sus streams, para que el turno salga como `timed_out` (o parado) y el conductor siga. Los plazos van con los `timers` inyectables que ya usa, nunca con esperas reales en los tests. Fuera de este seguimiento: matar el grupo de procesos o el árbol (spawn `detached` o `taskkill /T`), porque cambia cómo llega Ctrl-C al hijo; anótalo como límite donde la documentación de `ospec auto` explica los topes.
>
> Defecto 2 (código anterior, comprobado en Node): la huella de avance de scripts/lib/auto-conductor.js (`fingerprint` con `defaultGit`, hacia las líneas 111 y 214) lee `git diff --no-ext-diff HEAD` con `spawnSync` sin `maxBuffer`, cuyo valor por defecto es 1 MiB: con más diff sin confirmar la salida se trunca (ENOBUFS) y, si el corte no cae siempre en el mismo sitio, un corte sin avance parece avance y deja de contar como error. Arreglo: un `maxBuffer` holgado para las lecturas de la huella, y si git falla o desborda, la huella no prueba avance: el corte cuenta como error del host, como antes de E1.157; la parada por falta de avance se comporta como hoy.
>
> Hecho cuando, con el proceso simulado de scripts/lib/auto-hosts.test.js (o el de headless-session): un hijo que ignora el primer kill recibe SIGKILL pasado el plazo y el turno sale como `timed_out`; un hijo que no emite `close` ni tras SIGKILL deja que `runProcess` se resuelva tras el segundo plazo; lo mismo para el abort de `ospec auto stop`; un hijo que sale con el primer SIGTERM se comporta como hoy, sin SIGKILL; y un `git diff` que falla o desborda hace que un corte cuente como error. Actualiza REQ-idd-031 si su texto del turno cortado lo necesita. Para las pruebas usa cada vez una carpeta nueva de mktemp -d y no borres carpetas de forma recursiva, que el guard lo para.

Answer 1 — open-facts, delegated, run auto-20261218-144032, 2026-12-18T14:46:01.919Z:

> ¿Cuánto espera runProcess, tras el SIGTERM de un corte o de ospec auto stop, a que llegue close antes de mandar SIGKILL? (3 s, 5 s o 10 s) → 5 s: deja a un CLI que guarda su sesión al recibir SIGTERM tiempo de sobra, y un turno colgado acaba en segundos
> ¿Cuánto espera runProcess tras el SIGKILL a que llegue close antes de resolverse sin él? (1 s, 2 s o 5 s) → 2 s: tras SIGKILL el propio hijo muere en el acto; lo que siga sin cerrar es un descendiente que retiene los pipes, y esperar más no lo arregla
> ¿El abort de ospec auto stop usa los mismos plazos que el corte? REQ-idd-031 y handbook/idd/flujo-idd.md prometen hoy que stop acaba el turno en menos de un segundo, cosa que un hijo que ignora SIGTERM ya no cumple → Sí, los mismos plazos. REQ-idd-031 y flujo-idd.md pasan a decir que stop manda la señal al turno en menos de un segundo y que el turno acaba cuando el proceso cierra o, como mucho, tras las dos gracias (7 s)
> ¿Se distingue, en el resultado de runProcess o en el error del turno, que runProcess se resolvió sin close, o el turno sale igual que un corte o un stop normales? → Igual que un corte o un stop normales: timed_out con su error de siempre, o parado; sin campo ni sufijo nuevo
> ¿Qué maxBuffer llevan las lecturas de git de la huella, y va solo en esas dos lecturas o en defaultGit, para todas las llamadas de git del conductor? → 64 MiB, el GIT_MAX_BUFFER de scripts/lib/idd-workspace.js, puesto en defaultGit: un solo sitio, y ninguna llamada de git del conductor se trunca a 1 MiB
> ¿Qué cuenta como fallo de la huella: solo un error de spawnSync (ENOBUFS incluido) o también una señal o un código distinto de 0; en git diff solo o también en git status; y antes del turno, después o en cualquiera de los dos? Con HEAD sin nacer, git diff HEAD sale con código distinto de 0 → Cualquiera: un error de spawnSync (ENOBUFS incluido), una señal o un código distinto de 0, en git status o en git diff, antes o después del turno; la huella no prueba avance y el corte cuenta como error del host, como antes de E1.157, también con HEAD sin nacer
> ¿Avisa la ejecución con una línea cuando la huella no se pudo leer, o el corte cuenta como error del host en silencio, con su texto de siempre, como antes de E1.157? → En silencio: el corte cuenta como error del host con su texto de siempre, como antes de E1.157
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/target-capabilities.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-hosts.test.js`, `scripts/lib/headless-session.js`, `scripts/lib/headless-session.test.js`, `scripts/lib/idd-workspace.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La escalada vive en runProcess, que comparten todos los adaptadores de ospec auto y el bench de Claude: ningún adaptador cambia
- Al resolverse sin close, runProcess quita sus listeners de data, destruye stdout y stderr del hijo y solo termina una vez, para que la salida tardía de un descendiente no se escriba tras el end de la transcripción ni llegue un segundo resultado
- La huella devuelve, junto al hash de hoy, si alguna lectura de git falló; solo el corte mira ese fallo, y la parada por falta de avance compara los hashes como hoy
- Matar el grupo o el árbol de procesos (spawn detached, taskkill /T) queda fuera porque cambia cómo llega Ctrl-C al hijo; se anota como límite en handbook/idd/flujo-idd.md y docs/target-capabilities.md, donde se explican los topes
- defaultGit da status null cuando spawnSync devuelve un error, ENOBUFS incluido, porque una salida truncada no tiene un código fiable; lo ven todas las llamadas de git del conductor
- GIT_MAX_BUFFER se exporta de idd-workspace.js y el conductor lo importa, para no repetir el valor de 64 MiB
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-18T14:56:23.593Z)
- ev-2: check-run for checks-pass (2026-12-18T15:00:30.684Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-18T15:00:30.684Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-18T15:01:05.411Z)
- ev-5: living-doc-current for living-doc (2026-12-18T15:02:05.012Z)
<!-- ospec:evidence:end -->
