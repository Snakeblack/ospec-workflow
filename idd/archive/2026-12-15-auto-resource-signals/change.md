# auto-resource-signals

## Intent and acceptance

dar a la sesión de ospec auto sus topes y una vía de aviso

Acceptance: Con un host simulado: el encargo nombra el tope de turnos del ítem y, con tope de gasto, lo que queda; un aviso de la sesión, antes o después de abrir el cambio, para la ejecución en ese ítem como blocked con su motivo, que sale en ospec auto status y en el informe final; tras un turno cortado por tiempo o un error del host el mensaje dice cuál fue y manda a ospec next; la parada por no-progress muestra la última respuesta del modelo, recortada; y una ejecución sin avisos se comporta como hoy.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T14:44:16.993Z):

> Haz el ítem E1.131 `auto-resource-signals` de docs/roadmaps/harness-evolution.md (su sección «### E1.131», con lo que se le suma «Desde E4.19» por los hallazgos H-4, H-5, H-6 y H-10 de docs/analysis/2026-12-10-harness-audit.md) como un cambio IDD con id `auto-resource-signals`, cumpliendo su Alcance y su «Hecho cuando». Datos para el hecho abierto de medir turnos y tiempo por turno, de las ejecuciones reales del 2026-12-15 en .ospec/auto/auto-20261215-*: los 15 ítems que cerraron lo hicieron en 2 turnos (uno hasta el gate open-facts y otro tras su respuesta); en 31 turnos, la mediana fue 6,3 minutos, el p90 16,7 y el máximo 36,1; ninguno se acercó al tope de 60 minutos ni al de 30 turnos; el gasto por ítem fue de 2,2 a 15,5 dólares. Un caso real para la vía de aviso: en 9 de esas 10 ejecuciones la sesión vio que los tests de hooks fallaban por heredar OSPEC_AUTO_SESSION (problema del entorno, E1.139) y no tuvo cómo avisar, así que lo esquivó con `env -u`. Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» de docs/roadmaps/harness-evolution.md en `done` con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. Fija la línea del changelog con `ospec record changelog --change auto-resource-signals --line "<frase>"`, en el estilo de las entradas de CHANGELOG.md: una frase que dice qué cambia para quien usa ospec, con el ítem del roadmap entre paréntesis. Resuelve en el mismo cambio lo que nazca de él: no dejes fuera como pendiente un caso relacionado con el arreglo. Haz el cambio más pequeño que cumpla el «Hecho cuando». No escribas en ningún fichero un ejemplo literal con forma de secreto: scripts/repo-secret-scan.test.js lo rechaza. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-143754, 2026-12-15T14:44:48.670Z:

> ¿Cómo avisa la sesión: con una orden propia, ospec auto alert --reason "<problema>", que encuentra la ejecución por OSPEC_AUTO_SESSION y vale antes y después de abrir el cambio, o reutilizando el gate user-decision, que solo existe con un cambio abierto? ¿Y el tope de tiempo de un turno, hoy fijo en 60 minutos por host, pasa a ser una opción de ospec auto? → Una orden propia, ospec auto alert --reason "<problema>": toma la carpeta de la ejecución de OSPEC_AUTO_SESSION, exige que esa ejecución conste en curso y deja el motivo en alert.json de esa carpeta, escrito de forma atómica; el conductor lo lee y lo borra al acabar el turno. Vale igual antes y después de abrir el cambio, y user-decision sigue siendo para preguntar al usuario una decisión del cambio. El tope de tiempo se queda fijo en 60 minutos: en los 31 turnos medidos el 2026-12-15 la mediana fue 6,3 minutos, el p90 16,7 y el máximo 36,1; la medida se anota en el roadmap.
> Si en un mismo turno la sesión avisa varias veces, o avisa y además el guard le paró una orden crítica, queda un gate abierto o el turno cierra el cambio, ¿qué aviso cuenta y en qué para la ejecución? → Cuenta el último aviso del turno: cada ospec auto alert reemplaza al anterior. Si el guard paró además una orden crítica, la ejecución para en permission como hoy, con el motivo del aviso como causa del bloqueo, para que --allow siga sirviendo. Si queda además un gate abierto, para en el aviso, y resume sin respuesta se sigue rechazando con still-blocked mientras el gate siga abierto. En el turno que cierra el cambio el aviso se descarta, como las órdenes paradas.
> Un aviso, ¿para la ejecución en ese ítem como blocked, como un gate y con los siguientes esperando, o salta al siguiente? ¿Cómo queda en run.json el aviso y la última respuesta de una parada por no-progress, y cómo se sigue con ospec auto resume? ¿Un tope alcanzado (turnos o gasto) para con un estado propio en vez de failed, lo que cambia REQ-idd-031? → Para la ejecución en ese ítem como blocked, igual que un gate: los siguientes esperan, porque un problema del entorno suele afectarles también y el siguiente exige el árbol limpio. En run.json, reason alert y block con gate alert, el motivo como única pregunta y la sesión; la última respuesta de una parada por no-progress va en reply, que se borra al reanudar. ospec auto resume --answer lleva la respuesta a la misma sesión, y ospec auto resume a secas sigue con el mensaje de continuar cuando el problema ya está resuelto; el bloqueo nombra las dos salidas. Un tope alcanzado sigue siendo failed, como pide REQ-idd-031: todo failed se reanuda, la parada ya imprime ospec auto resume con el tope que toca subir, y ninguna ejecución medida llegó a un tope.
> ¿Qué dice el encargo de los topes y de la vía de aviso; el conductor repite los turnos y el gasto que quedan en cada mensaje al reanudar la sesión; qué dice el mensaje tras un turno cortado por el tope de tiempo o terminado con un error del host; y a cuántos caracteres se recortan el motivo del aviso y la última respuesta tras no-progress? → El encargo añade una línea con los turnos del ítem (como mucho N, este incluido) y, si la ejecución tiene tope de gasto, lo que queda de él en dólares, tokens o créditos de IA, y otra con la vía de aviso: ante un problema de la tarea o del entorno que no puede resolver (una credencial, una herramienta o un fichero que falta, o un check que falla por algo ajeno al cambio), ospec auto alert --reason y terminar el turno. Cada mensaje que escribe el propio conductor después (seguir, open-facts delegado, tras un corte o un error, órdenes aprobadas o rechazadas) termina con los turnos y el gasto que quedan; la respuesta del usuario con --answer llega tal cual. Tras un turno cortado, el mensaje dice que se cortó al llegar al tope de tiempo de un turno; tras un error, que terminó con un error del host; en los dos casos, que lo que hacía puede haber quedado a medias y que ejecute ospec next --change <id>, u ospec next sin cambio abierto, antes de seguir, sin copiar el texto del error. El motivo del aviso y la última respuesta van en una línea, con los espacios colapsados y los caracteres de control como escapes visibles: del motivo, sus primeros 300 caracteres; de la respuesta, sus últimos 300, porque suele terminar con la pregunta o el motivo; la respuesta sale en una línea last reply: de ospec auto status y de la parada.
> ¿Qué hace ospec auto alert fuera de una sesión de una ejecución en curso, o sin motivo; y un turno cortado por tiempo sigue contando como error del host para la regla de dos errores seguidos? → ospec auto alert se rechaza sin escribir nada: sin OSPEC_AUTO_SESSION, o si no apunta a la carpeta de una ejecución en curso, con el código not-in-run y el consejo de decir el problema en la respuesta; sin --reason o con uno vacío, como error de uso. Un turno cortado por tiempo sigue contando como error del host, marcado con timed_out en el resultado del turno: dos seguidos paran con host-error, como hoy.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-hosts.js`, `scripts/lib/auto-hosts.test.js`, `scripts/lib/auto-run.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- headlessTurn, que comparten los seis hosts, marca timed_out en el resultado de un turno cortado por el tope de tiempo; el conductor elige con esa marca el mensaje de reanudación, sin leer el texto del error.
- auto-run.js escribe el aviso en alert.json de la carpeta de la ejecución con writeFileAtomic y lo lee solo si es un fichero regular, como las peticiones de permiso; el conductor lo lee y lo borra tras cada turno, y closeItem lo borra junto a esas peticiones.
- La línea de lo que queda se calcula al mandar cada mensaje: turnos = max_turns menos los turnos del ítem, y gasto = el tope menos lo gastado por la ejecución, en la unidad de spend; así refleja un resume que sube los topes.
- El código not-in-run entra en idd-refusals.js con su cómo, como los demás rechazos.
- describeAutoRun no repite alert entre paréntesis en la primera línea, como gate y permission; los consejos del bloqueo de un aviso nombran resume --answer y también ospec auto resume a secas, una vez resuelto el problema.
- Un ítem sin id de sesión, como uno que la ejecución paró en un tope o con stop antes de su primer turno, empieza por su encargo al reanudar: antes la sesión nueva recibía solo el mensaje de seguir, sin la petición ni los topes.
- Los tests del conductor quitan OSPEC_AUTO_SESSION y OSPEC_AUTO_ALLOW del entorno de la sesión simulada, de modo que ospec auto alert nunca escribe en una ejecución que corra esos tests.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: migration-test for migration-compat-and-test (2026-12-15T14:58:28.847Z)
- ev-2: check-run for checks-pass (2026-12-15T15:00:26.607Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-15T15:00:26.607Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-15T15:00:26.607Z)
- ev-5: living-doc-current for living-doc (2026-12-15T15:01:25.449Z)
<!-- ospec:evidence:end -->
