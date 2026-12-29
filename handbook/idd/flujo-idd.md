---
sidebar:
  order: 3
---

# El ciclo de un cambio

> **En pocas palabras:** cada cambio IDD recorre seis pasos: intención, hechos abiertos, señales, obligaciones, evidencia y cierre. El impacto del cambio decide qué pruebas y revisiones exige, y el CLI `ospec` solo lo da por terminado cuando ve ejecutarse esa evidencia sobre el árbol actual. No hay fases ni documentos que escribir antes. Esta página es la referencia; el ejemplo comentado está en [Un cambio de principio a fin](/handbook/empezar/primer-cambio.md).

---

## Una petición, una unidad o una cola

| Situación | Quién hace qué |
| --- | --- |
| Pides corregir un fallo | La sesión principal acuerda qué debe pasar, registra la intención y sigue el paso que devuelve `ospec next`. Puedes [pausar el cambio](/handbook/idd/estado.md#pausar-y-retomar-un-cambio) y retomarlo en otro chat. |
| Un cambio necesita varias unidades | El agente declara el reparto antes de construir. Si el CLI pide [delegar](/handbook/agentes/catalogo.md#el-worker-que-construye), cada trabajador recibe sus rutas. La sesión principal comprueba el retorno antes de pasar a la siguiente unidad. Hay un solo cierre. |
| Autorizas varias peticiones en orden | `ospec auto` abre una sesión sin interfaz por petición. Cada cambio tiene su propia evidencia, cierre y commit. |

La delegación decide **quién construye** dentro de un cambio. La cola decide **qué cambio empieza después**. Puedes usar una sin la otra.

## Los seis pasos

```mermaid
flowchart LR
    A["1. Intención\nrecord intent"] e1@--> B["2. Hechos abiertos\ngate open-facts"]
    B e2@--> C["3. Señales\nsignals"]
    C e3@--> D["4. Obligaciones\nnext"]
    D e4@--> E["5. Evidencia\nrun / check / review"]
    E e5@-.->|"mientras quede algo pendiente"| D
    E e6@--> F["6. Cierre\nclose"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
    e5@{ animation: slow }
    e6@{ animate: true }
```

Los comandos los ejecuta el agente. Todos los que actúan sobre un cambio llevan `--change <id>`, con un id en kebab-case, y aceptan `--json`. Cada uno termina diciendo el siguiente paso.

1. **Intención.** Qué se pide y cómo se comprueba que está hecho:
   `ospec record intent --change <id> --kind <bug|feature|refactor|docs> --summary "<qué>" --acceptance "<resultado observable>"`, con un `--open-fact "<pregunta>"` por cada hecho abierto, o `--no-open-facts --basis "<qué lo fija>"` si no hay ninguno. Si la petición no permite fijar una aceptación, `--ambiguous --request "<petición>"` abre el gate `ambiguous-intent`.
2. **Hechos abiertos.** Son los comportamientos que ni la petición ni el código fijan: valores por defecto, entradas inválidas, error frente a silencio, quién puede hacerlo. Se preguntan todos juntos antes de editar nada. En una `feature`, el agente debe cubrir las categorías `inputs`, `uniqueness`, `persistence`, `copy` y `errors`, cada una con una o más preguntas, una referencia `ruta:línea`, un hecho del proyecto o una cita de tu petición. Fuera de la documentación, la referencia nombra un fichero del plan o del diff: si no, `ospec record intent` la rechaza antes de que se escriba código. Además guarda una huella de su línea, y `ospec check` avisa cuando esa línea ya no dice lo mismo, con la línea donde está ahora si solo se movió. Si el cambio toca un fichero de interfaz (`.html`, `.css`, `.jsx`, `.tsx`, `.vue`, una plantilla de servidor como `.cshtml`, `.erb` o `.jinja`, y similares), o el proyecto aún no tiene más código que su interfaz, cubre también `url-state` y `accessibility`. Cuando ese fichero aparece después, en el plan o en el diff, `ospec check` y `ospec close` se niegan hasta que el agente añada las dos. Si el cambio toca un contrato público, datos persistentes o una frontera de seguridad (`public-contract`, `persistent-data` o `security-boundary`), al menos una tiene que ser una pregunta, así ves ese plan antes de que se construya. Si la señal aparece después, en el diff, `ospec close` se niega hasta que el agente te pregunte una categoría.
3. **Señales.** El agente declara los ficheros que espera tocar: `ospec signals --change <id> --path <fichero>`, un `--path` por fichero. Puede añadir `--work-units`, `--decision`, `--operation`, `--adr`, `--quality` o `--security`, que declara a mano una frontera de seguridad que ni las rutas ni el contenido delatan. Después, `ospec check` recalcula las señales desde el diff real y puede añadir obligaciones. Si el plan exageró una señal, `ospec record retract` la corrige antes de que el diff la confirme.
4. **Obligaciones.** `ospec next --change <id>` dice el siguiente paso: qué gate resolver, qué obligación trabajar o `close`. Cada señal activa su obligación (tabla siguiente).
5. **Evidencia.** Se registra solo con comandos que observan la ejecución:
   - `ospec run --obligation <repro-test|tdd-red-green|migration-compat-and-test> --command "<test>"`, para reproducciones, pares rojo-verde y migraciones;
   - `ospec check`, que ejecuta los `checks:` del proyecto y los fitness checks de los ADR; si el diff toca un ADR o un escenario de calidad sin su impacto declarado, antes de ejecutar nada pide todas las declaraciones que faltan, cada una con su orden, para que los checks corran una sola vez;
   - `ospec review start|record|correct|validate`, para la [revisión de confianza](/handbook/idd/revision.md).
6. **Cierre.** `ospec close --change <id>` funciona solo cuando no queda ninguna obligación pendiente ni ningún gate abierto. Archiva el cambio en `idd/archive/` y, si está configurado, escribe el CHANGELOG y propone la versión ([Entrega](/handbook/idd/entrega.md)).

`ospec status` lista los cambios y `ospec doctor` revisa el proyecto y la instalación sin escribir nada.

---

## Reutilizar una respuesta

Antes de abrir una `feature`, el agente consulta `ospec next --path src/gastos.js`. Puede repetir `--path`. Con el cambio abierto, `next` tiene en cuenta también el plan y el diff.

Por ejemplo, si ya explicaste cómo repartir los céntimos sobrantes, la siguiente petición sobre el mismo componente puede usar `--cite inputs=fact:<id>` en `record intent`. La respuesta debe resolver toda la categoría. Si quedan dudas, el agente pregunta. Una cita nunca responde a un gate y el riesgo alto sigue exigiendo una pregunta de categoría.

Si [retiras el hecho](/handbook/idd/estado.md) antes de cerrar, `check` y `close` devuelven `cite-unresolved`. Repite `record intent` con otra cita válida o una pregunta en lugar de la cita retirada. Conserva el resto de la cobertura y vuelve a comprobar el cambio.

## Señales y obligaciones

| Señal | Se activa cuando | Obligación | Qué la satisface |
| --- | --- | --- | --- |
| `always` | Todo cambio con intención resuelta | `checks-pass` | Una ejecución en verde de cada check del proyecto sobre el árbol actual |
| `strict-tdd` | `strict_tdd: true` (salvo cambios `docs` y `refactor`) | `tdd-red-green` | Un test que falla antes del código y pasa después, por unidad de trabajo |
| `bug-fix` | Intención `bug` | `repro-test` | Un test de reproducción que falla antes del arreglo y pasa después |
| `untested-product` | Intención `feature` o `bug`, y el diff cambia el código de un fichero de producto, no solo sus comentarios o líneas en blanco, sin añadir código a ningún test | `boundary-tests` | Un test que añade el diff y un check en verde que reporta más de cero tests |
| `multi-unit-or-decision` | Más de una unidad de trabajo o una decisión declarada | `living-doc` | `idd/<cambio>/change.md` con el plan y las decisiones, al cerrar |
| `public-contract` | El cambio toca un contrato público: rutas de API, OpenAPI, proto o GraphQL, o lo que publica un `package.json` no privado | `contract-spec-and-test` | El documento de contrato y su test, ambos tocados, con los checks en verde |
| `persistent-data` | El cambio toca datos persistentes: migraciones, SQL, esquemas, o una escritura en disco o en `localStorage` del código de producto que el diff añade, quita o alcanza | `migration-compat-and-test` | Un plan de compatibilidad o de vuelta atrás (`--plan`) y un test de migración en verde |
| `security-boundary` | El cambio toca una frontera de seguridad: autenticación, permisos, secretos o credenciales, o añade a código de producto un sink de seguridad (`eval`, SQL concatenado, un comando de shell compuesto, TLS sin verificar, deserialización insegura…) | `trust-review` | Una [revisión de confianza](/handbook/idd/revision.md) independiente, aprobada para el código actual |
| `adr-or-quality-attribute` | El cambio declara un ADR o un escenario de calidad, o toca un componente ligado a ellos | `adr-impact-declaration` | El impacto de cada uno y sus comprobaciones. Solo se admite un fallo de ADR idéntico en la base ([Foundation](/handbook/idd/foundation.md)) |

Los patrones de ruta se adaptan al stack que detecta en la raíz (Node, JVM, .NET, Python, Go) y se amplían con `impact:` en `idd/config.yaml`. La documentación (`**/*.md`, `docs/**`) no activa ninguna señal de impacto.

Los sinks de seguridad salen de un catálogo propio, ordenado por debilidad y por lenguaje (`scripts/lib/idd-sinks.js`), y solo cuentan en las líneas que el diff añade a código de producto, plantillas de servidor incluidas: un comentario, un test o la documentación no los activan. El HTML escrito sin escapar (`innerHTML`, `v-html`, `dangerouslySetInnerHTML`, `Html.Raw`, `|safe`…) no cuenta cuando la propia línea muestra que el valor es seguro: una constante, un número o un valor que pasa entero por un saneador o una función de escape. El cifrado débil (DES, 3DES, RC2, RC4, Blowfish o el modo ECB) cuenta en la llamada que elige el algoritmo. Cuando solo el contenido deriva `persistent-data`, `public-contract` o `security-boundary`, la señal se retira únicamente con tu respuesta (`ospec record retract … --answer "<tus palabras>" --source user`), atada a las líneas que viste: una línea nueva o una ruta la devuelven. `public-contract` que deriva una ruta (un patrón de `impact` o un fichero que publica el `package.json`) también se retira con tu respuesta cuando ninguna de esas rutas es un documento de contrato, atada a los cambios que viste en cada una: otro cambio en esa ruta o una ruta de contrato nueva la devuelven. Un sink que aparece después de aprobar la revisión de confianza la deja desfasada.

Por contenido, `persistent-data` sale de la escritura que el diff añade o quita, de la sentencia de nivel superior que cambia cuando escribe (una función o una clase entera), de la constante de nivel superior que cambia cuando una sentencia que escribe la nombra, y del nombre importado por ruta relativa que esa sentencia usa (lo llama o lo pasa) cuando su definición en el módulo, o lo que esta nombra del mismo módulo, escribe. Cambiar el texto de uso de un fichero que escribe en otras funciones, o un comentario de la función que escribe, no la deriva. Las sentencias se leen por sangría, sin parser, así que un template literal o un string de triple comilla sigue en su sentencia aunque sus líneas empiecen en el margen.

Un fichero de producto cuyo diff solo cambia comentarios o líneas en blanco no cuenta como código de producto, ni para `untested-product` ni para el `kind-mismatch` de un cambio `docs`: `ospec` compara el código del fichero en la base y en el árbol actual, sin sus comentarios ni sus líneas en blanco, con la sintaxis de comentarios de su lenguaje. Un JSDoc o cualquier bloque de comentario cuenta como comentario, pero un `/*` suelto que deja código comentado cambia el código. Las directivas escritas como comentario (un shebang, `//go:build`, `/// <reference>`, un pragma de JSX, `#__PURE__`, `# frozen_string_literal`…) cuentan como código, y un fichero que el diff crea, borra, renombra o cambia de modo cuenta siempre. Las señales por ruta siguen leyendo solo la ruta.

Una señal que aparece en el diff se añade en el momento, con su obligación pendiente. Una obligación solo deja de estar pendiente con evidencia, o con una retirada explícita (`ospec record withdraw`) cuando ya ninguna señal activa la deriva.

### La ceremonia, en ejemplos

| Cambio | Señales | Obligaciones |
| --- | --- | --- |
| Errata en la documentación | `always` | Solo `checks-pass` |
| Refactor interno sin contrato, datos ni seguridad | `always` | Solo `checks-pass` |
| Arreglo de un bug de validación, aunque sea de una línea | `always`, `bug-fix` | `checks-pass` y `repro-test` |
| Cambio de autenticación | `always`, `security-boundary` | `checks-pass` y `trust-review` |
| Nueva columna con su migración | `always`, `persistent-data` | `checks-pass` y `migration-compat-and-test` |

### Lo declarado no puede bajar la ceremonia

- `ospec check` y `ospec close` rechazan un cambio `docs` que cambia el código de un fichero de producto, o un `refactor` que borra una línea de un contrato (`kind-mismatch`), hasta que la intención se registra con el kind que corresponde. Si las líneas borradas solo parecen un contrato y están en la documentación, fuera de los documentos de contrato, `ospec check` abre `contract-removal` y tu respuesta decide.
- Ese rechazo solo lee el diff, así que un `refactor` cuyo plan declara un documento de contrato recibe el aviso antes de editar: `ospec record intent` y `ospec signals` lo registran igual y devuelven en `warnings` los documentos, la regla B9 y la orden que sube el kind. Subirlo entonces no cuesta nada; si no, el rechazo llega después de la revisión y los checks.
- `boundary-tests` solo cuenta código que el diff añade a un test: ni un comentario ni un fixture.
- La configuración tampoco baja la ceremonia sin que lo veas: un cambio en los checks o en `strict_tdd`, `impact` o `contracts` espera tu respuesta en el gate `checks-changed`.

---

## Los once gates

El agente se detiene en estos gates y en ningún otro sitio. Cada gate abierto se pregunta antes del trabajo que decide.

| Gate | Se abre cuando |
| --- | --- |
| `abandon` | El agente pide abandonar el cambio con `ospec abandon`, porque tú lo pediste. Con tu respuesta el cambio se archiva como abandonado, sin evidencia. Se pregunta antes que cualquier otro gate. |
| `ambiguous-intent` | La petición no permite fijar un criterio de aceptación. |
| `kind-change` | Un cambio `bug` pasa a `feature`, lo que retira `repro-test`. Si dices que no, el agente resuelve el gate con tu respuesta y vuelve a `bug`. Pasar de `feature` a `bug` no pregunta, porque añade la reproducción. |
| `open-facts` | Hay comportamientos abiertos sin respuesta. Se preguntan todos a la vez. |
| `adr-amend-or-contradict` | El cambio enmienda, sustituye o contradice un ADR. |
| `irreversible-operation` | Va a ocurrir una operación destructiva o irreversible: borrar una tabla o datos, truncar, reescribir historia publicada. La respuesta aprueba solo las operaciones por las que se preguntó. |
| `review-limit` | Se agotaron las revisiones de confianza del cambio; tu respuesta autoriza una más. |
| `checks-changed` | Los checks o los ajustes de ceremonia de `idd/config.yaml` difieren de los de la base del cambio, también la primera vez que se declaran. |
| `contract-removal` | Un `refactor` borra de la documentación líneas que parecen un contrato (una ruta HTTP o un selector) y que no están en un documento de contrato. Te enseña cada línea; si dices que no son un contrato, el cambio sigue como `refactor` para esas líneas, y si lo son, el agente sube el kind. |
| `base-moved` | El agente pide adelantar la base del cambio con `ospec record base`. Te enseña los commits y las rutas que saldrían de su diff y los cambios archivados en ese tramo; la base solo se mueve con tu respuesta. |
| `user-decision` | El agente te hace una pregunta que no hace ningún otro gate, con `ospec record gate --gate user-decision --open --reason "<pregunta>"`. Hay una abierta a la vez, y mientras espera tu respuesta el aviso de fin de turno no le pide seguir. |

### Cuando otro cambio entra detrás de la apertura

La base de un cambio es el commit en el que se abrió, y `ospec check` y `ospec close` miden su diff desde ahí. Si abres un cambio y después entran en la rama los commits de otro cambio ya cerrado, ese trabajo ajeno cuenta en el diff del tuyo: un cambio `docs` se rechaza con `kind-mismatch` por código que no es suyo.

`ospec record base --change <id> --to <rev> --reason "<motivo>"` pide adelantar la base a un commit posterior. El commit tiene que descender de la base actual y ser `HEAD` o uno de sus antecesores. El comando no mueve nada: abre el gate `base-moved`, y con tu respuesta la base pasa al commit nuevo, el movimiento queda en `base_moves` del estado con su motivo y `checks-pass` vuelve a pendiente, así que el cambio cierra tras un `ospec check` contra la base nueva. Si la respuesta es no, `ospec record base --change <id> --cancel` retira la pregunta. Una base adelantada no vuelve atrás.

### Cuando un cambio ya no se va a entregar

Un cambio sustituido por otro, descartado o abierto por error no se cierra con `ospec close`, que exige toda su evidencia, y nada de `idd/` se mueve ni se borra a mano. La salida es `ospec abandon`:

```sh
ospec abandon --change <id> --reason "<motivo>" [--superseded-by <id del cambio que lo sustituye>]
```

- El comando no archiva nada: abre el gate `abandon` con el motivo. Si la respuesta es no, `ospec abandon --change <id> --cancel` retira la pregunta.
- Con tu respuesta, el cambio pasa a `idd/archive/<fecha>-<id>/` con `status: abandoned`, el motivo y, si lo hay, el cambio que lo sustituye. Las obligaciones y los demás gates quedan como estaban.
- Abandonar no ejecuta checks ni revisiones, no escribe en el changelog y no devuelve registros para la memoria. El árbol de trabajo no cambia: lo que hubiera editado el cambio sigue ahí.
- Vale para cualquier cambio abierto, también con la intención ambigua o con otros gates abiertos. `--superseded-by` nombra un cambio que existe, abierto o archivado.
- Un cambio abandonado no se cierra ni recibe más registros. Su id se puede volver a abrir con `ospec record intent`.

El agente lo pide solo cuando tú decides abandonar el cambio, nunca para saltarse una obligación pendiente.

### Quién responde

En modo interactivo, cada gate requiere tu respuesta explícita. Si respondes en el chat, el agente registra tus palabras.

```sh
ospec record gate --change <id> --gate <gate> --resolve --answer "<tus palabras>" --source user
```

El diálogo del mod de Claude registra la elección como `user-dialog`. En el chat, `--source` vale `user`, o `user-unverified` si la respuesta le llegó reenviada. El CLI no puede comprobar quién respondió, pero pone una valla: el hook de fin de turno cuenta los turnos en `.ospec/turns`, y una respuesta registrada como `user` sin que haya terminado ningún turno desde que se abrió el gate queda como `user-unverified`, con un aviso en `record` y en `close`. El aviso no bloquea el cambio. Por eso el agente abre el gate, pregunta terminando su turno y registra la respuesta en el turno siguiente. El primer gate de un repositorio se abre antes de que exista `.ospec/turns` y cuenta desde 0: su respuesta queda `user` en cuanto ha terminado un turno. La respuesta del usuario que retira una señal (`record retract --answer`, que `next` ofrece junto a la obligación que deriva) pasa por la misma valla, contando desde el turno en que se registró la señal.

Si abres el proyecto en el editor y ejecutas el CLI en un repositorio anidado, OSpec suma los turnos del proyecto contenedor y los del repositorio. Reconoce las carpetas superiores con Git o con una traza de sesión de OSpec. Se detiene antes de la carpeta personal, el directorio temporal o la raíz del sistema. En un `git worktree` también incluye el repositorio principal una sola vez. Las sesiones del mismo proyecto comparten contador. Un turno que termina en un repositorio hermano no cuenta.

Cada pregunta que el agente te hace llega con sus opciones: de 2 a 4, la recomendada primero y cada una con su porqué. Las da al preguntar: una pregunta abierta, con `--option <n>="<etiqueta>: <porqué>"` en `ospec record intent` (o `--option <categoría>=...` en una feature), y su propia pregunta, con `--option "<etiqueta>: <porqué>"` en `ospec record gate --gate user-decision --open`. `next` las muestra en `pending_decision.options`, y el chat, el diálogo del mod y `ospec auto` leen las mismas. Tu respuesta queda como la opción que eliges, `<pregunta> → <etiqueta>: <porqué>`, o con tus palabras; un sí o un no sueltos no eligen ninguna opción y el CLI los rechaza con `bare-yes-no`, también «claro», «de acuerdo» o «sí, claro», salvo que sean la etiqueta de una de ellas. Una pregunta sin opciones no bloquea: `record` avisa y `next` da la orden que se las da; en `ospec auto`, la sesión tiene un turno para darlas antes de que la ejecución responda.

Dentro de una ejecución automática que hayas autorizado, el conductor resuelve `open-facts` con `--source delegated` cuando termina el turno: el CLI escribe la respuesta con la opción recomendada de cada pregunta y la marca con el id de la ejecución, que lee de `OSPEC_AUTO_RUN`. La rechaza con `delegation-refused` en cualquier otro gate, en la retracción de una señal, si a una pregunta le faltan opciones o antes de que termine un turno. `status` y `close` listan cada respuesta delegada ([ADR 0013](https://github.com/snakeblack/ospec-workflow/blob/main/docs/architecture/decisions/0013-respuestas-delegadas.md)).

Con el mod opcional `ospec-workflow-mod` de Claude Code, en una sesión de Linux vinculada y con interfaz, el gate que `ospec next` pone primero en el cambio que nombra una llamada a `ospec` con `--change` se pregunta en el diálogo de Claude Code, antes de que el agente lea su resultado, una vez mientras sigue abierto: también el que ya estaba abierto al empezar la sesión o el que se abrió detrás de otro. Un cambio aparcado con un gate abierto no te interrumpe mientras se trabaja en otro. Tu respuesta queda con la fuente `user-dialog` sin que termine el turno, y la valla no la rebaja. El CLI exige la firma de la sesión y una clave pública confirmada fuera del agente en un montaje protegido. Si falta la prueba, la decisión sigue abierta para el chat. El diálogo muestra cada pregunta de `open-facts` y `user-decision` tal como la escribió el agente, en tu idioma y con la etiqueta `ospec 2/7`, con sus opciones: la recomendada primero, marcada como «(recomendada)» si el `language` de los ajustes de Claude Code es español y «(Recommended)» si no, y el porqué como descripción de cada una; en «Other» puedes escribir lo que quieras. Un gate de aprobación muestra su pregunta y lo que aprueba en el idioma de la sesión, desde una tabla del mod (español o inglés), sin la frase fija en inglés del CLI, con dos botones que dicen lo que aprueba cada uno: en `contract-removal`, «No es contrato: sigue como refactor» y «Es contrato: subo el tipo». Solo el que aprueba lo resuelve; el otro o tu texto no se registran, el gate sigue abierto y el agente recibe tu respuesta. Si el CLI rechaza un sí o un no sueltos a una pregunta con opciones, el agente recibe tus respuestas y te vuelve a preguntar en el chat solo la que el CLI nombra. Si una pregunta llegó sin opciones, el diálogo no se abre y el agente recibe el aviso de darlas; cuando las tiene, el diálogo la pregunta. Si cierras el diálogo, el gate sigue en texto, como en una sesión `-p`, sin el mod o en otros hosts. La intención ambigua y las retracciones van siempre en texto.

---

## Varios cambios seguidos: `ospec auto`

`ospec auto` trabaja una cola de peticiones, una por cambio IDD, cada una en una sesión nueva del host sin interfaz: Claude Code por defecto, o Cursor, OpenCode, Codex, GitHub Copilot o Antigravity con `--host cursor`, `--host opencode`, `--host codex`, `--host github-copilot` o `--host antigravity`. Así ningún cambio empieza con el contexto lleno del anterior. Es opcional: el modo interactivo no cambia.

**Planificar varias entregas.** Al elegir el modo automático para una lista, la sesión que la dirige revisa el objetivo, el roadmap, las pausas, las decisiones de arquitectura y las pruebas. Descarta con evidencia lo ya resuelto. La sesión estima las líneas revisables y prepara la consulta, sin que tengas que escribir JSON.

```sh
ospec auto plan --item '{"id":"M1","group":"pages","risk":"low","lines":120,"pair":true}' --item '{"id":"M2","group":"pages","risk":"low","lines":80,"pair":true}'
```

El plan propone una pareja de 200 líneas si hay un orden de entrega escrito y el presupuesto del equipo lo admite. La sesión debe leer ese orden antes de indicar `pair` para cada tarea. Si faltan datos, separa las tareas. Añade `--json` para ver los grupos y motivos. La consulta no crea ramas, ejecuta tareas ni concede permisos.

La sesión inicia cada lote con las peticiones originales, comprueba el diff real y entrega solo al llegar a `done`. Antes del siguiente lote revisa lo pendiente y el gasto acumulado. Si no puede respetar el límite restante, se detiene. El comando de inicio directo sigue trabajando las peticiones que recibe en una sola ejecución.

```sh
git switch -c feat/lote
ospec auto start --host codex --item "Rechaza las páginas negativas" --item "Documenta los límites de paginación"
```

- **Antes de empezar** exige una rama que no sea la de por defecto, el árbol limpio, ningún cambio abierto y los checks de `idd/config.yaml` en verde.
- **Tras cada turno** lee el disco, no lo que dice la sesión. Responde `open-facts` con la opción recomendada de cada pregunta (fuente `delegated`) y para en cualquier otro gate. Si faltan opciones, da a la sesión un turno para completarlas. Si siguen faltando, se bloquea.
- **Cuando `ospec close` archiva el cambio**, hace el commit con tus hooks de git y pasa a la siguiente petición. No hace push, ni PR, ni release. El encargo pide a la sesión que antes registre el mensaje de commit con `ospec record commit-message`, y el commit lleva ese asunto y ese cuerpo, que el CLI valida al registrarlos ([Entrega](/handbook/idd/entrega.md)); sin mensaje registrado, el commit es `<tipo>: <resumen>`, con el tipo que da el kind del cambio y el resumen de su intent.
- **Aplica la misma política de permisos en cada host** cuyos hooks de ospec corren: lo denegado nunca corre; una orden crítica (las reglas `ask` de ospec, leer o escribir un secreto, un commit en la rama por defecto) no corre sola, y al terminar el turno la ejecución para como `blocked at permission` con cada orden y su motivo; lo que solo avisa deja su aviso, y el resto lo deciden los permisos del host. `.ospec/auto/<ejecución>/permission-block.json` guarda cada orden completa antes de aprobarla.
- **Dice a la sesión sus topes:** el encargo de cada petición termina con los turnos que le quedan, contando el que empieza, y lo que queda del tope de gasto, si pusiste uno; cada mensaje que escribe el propio conductor lo repite al final. Tras un turno cortado por un tope de tiempo o un error del host, le dice cuál de los dos fue y que ejecute `ospec next` antes de seguir.
- **Corta un turno parado:** en Claude Code, cuando su transcripción lleva 15 minutos sin crecer; en cualquier host, a los 240 minutos. Un turno cortado que avanzó el cambio o el árbol no cuenta como error del host, y la ejecución lo dice en una línea; si git no pudo leer entero el árbol, antes o después del turno, el corte cuenta como error. Si el proceso del host no termina 5 segundos después de cortarlo o pararlo, recibe SIGKILL, y 2 segundos después el turno acaba aunque algún proceso hijo siga con su salida abierta. Solo mata el proceso del host, no su grupo ni su árbol: un proceso hijo que sobreviva al corte sigue vivo, y en Windows `kill()` no llega a los hijos.
- **Le da una vía de aviso:** ante un problema de la tarea o del entorno que no puede resolver, como una credencial, una herramienta o un fichero que falta, o un check que falla por algo ajeno al cambio, la sesión ejecuta `ospec auto alert --reason "<problema>"` y termina el turno. La ejecución para en esa petición como `blocked at alert` con el motivo, antes o después de abrir el cambio. Si en el mismo turno el guard paró una orden, para en `permission` con el motivo como causa; si el turno cierra el cambio, el aviso se descarta.
- **Para** como `blocked` en un gate que solo respondes tú, `paused` si se agota la cuota del host y `failed` ante dos errores seguidos del host, un corte sin avance incluido, 30 turnos de una petición, dos turnos sin avance, un commit rechazado o el tope de gasto, si pusiste uno. Nunca salta a la petición siguiente. Tras dos turnos sin avance muestra los últimos 300 caracteres de la última respuesta del modelo en una línea `last reply:`.

**Avance en archivos nuevos.** Si editas un archivo del plan que Git aún no sigue, el conductor detecta el cambio de contenido aunque el tamaño siga igual. Solo lee archivos regulares sin enlaces que Git muestra como nuevos. Por comparación examina hasta 128 archivos de 1 MiB cada uno, con un máximo total de 8 MiB. Si la lectura queda incompleta, un turno interrumpido cuenta como error del host.

| Orden | Qué hace |
| --- | --- |
| `ospec auto status` | Muestra la última ejecución, cada petición y su bloqueo, con las opciones de cada pregunta, la recomendada primero |
| `ospec auto resume --answer "<texto>"` | Sigue en la misma sesión con tu respuesta al bloqueo; en un bloqueo de permiso, rechaza las órdenes |
| `ospec auto resume --allow` | Aprueba exactamente las órdenes de un bloqueo de permiso, solo para el turno siguiente |
| `ospec auto resume` | Sigue una ejecución parada, o después de responder en la propia sesión (por ejemplo, `claude --resume <id>`) o de resolver el problema de un aviso |
| `ospec auto stop` | Manda la parada al turno en curso en menos de un segundo; el turno acaba cuando su proceso termina o, como mucho, 7 segundos después. La ejecución se puede reanudar |
| `ospec auto alert --reason "<problema>"` | Solo dentro de una sesión de una ejecución en curso: avisa de un problema que la sesión no puede resolver, y la ejecución para en esa petición al terminar el turno |

**Durante las comprobaciones iniciales**, `ospec auto status` muestra una reserva `starting` con identificador, hora de inicio en UTC y PID. Mientras dure, no puedes iniciar ni reanudar otro lote en ningún árbol del repositorio. Para cancelar solo ese inicio, usa `ospec auto stop --run <id>`. Verás `stopping` hasta que termine la comprobación en curso. Si cancelas o falla la admisión, no se crea ningún lote.

**Si el permiso ya no hace falta**, la sesión que dirige el lote puede ejecutar `ospec auto resume` sin opciones. Antes debe comprobar que tiene acceso exclusivo, que no hay decisiones abiertas y que la evidencia vigente de otra vía cubre todas las órdenes y resuelve la causa de cualquier aviso. Por ejemplo, si una reproducción acreditada en otro entorno ya cubre la prueba y su contraprueba, puede sobrar una orden de preparación temporal. El avance por sí solo no basta. Si hay dudas, se mantiene el bloqueo. Reanudar así no autoriza ni repite las órdenes.

**Tiempos del lote.** Tras la admisión, `ospec auto status` muestra en milisegundos la comprobación inicial o consulta de evidencias, los turnos comunicados por el host y la espera en bloqueo o pausa. Con `--json` los encontrarás en `run.timings` como `initial_check_ms`, `turns_ms` y `wait_ms`. La espera crece mientras consultas el estado y se guarda una sola vez al reanudar o detener. Los totales incompletos aparecen como `unknown` (`null` en JSON). Los lotes anteriores siguen sin tiempos. Estas cifras sirven para diagnosticar demoras y no afectan a los límites ni a los permisos.

**Árboles vinculados.** Un lote bloqueado o en pausa conserva la reserva. Consulta, reanuda o detén el lote desde el árbol donde lo iniciaste. Los demás árboles pueden seguir leyendo, también en modo detached. El historial, las respuestas, los permisos y los comprobantes de cierre quedan en el árbol original. Solo se comparte una marca de coordinación en el directorio Git común (`ospec-auto`).

Antes de actualizar, termina o detén los lotes de versiones anteriores, que solo reservaban su propio árbol. Si no se puede verificar el registro de Git o el propietario, conserva la marca y vuelve al árbol y entorno originales. Un PID invisible desde otro espacio de procesos de Linux no demuestra que el conductor haya terminado.

Si el conductor murió y ves `interrupted`, repite `ospec auto start` con tus peticiones. El nuevo inicio recupera la reserva y repite las comprobaciones. Para consultar un lote anterior, indica su identificador con `--run`.

**Entre el cierre y el commit**, el conductor compara el trabajo con el árbol que guardó el cierre para esa petición del lote. Un check omitido deja el árbol sin cobertura y tendrás que ejecutar las pruebas antes del push. Repetir el cierre de un cambio archivado conserva la identidad original.

Git ejecuta los hooks de commit con `HEAD` e índice privados. Si falta la identidad, cambia el trabajo o un hook prepara otro árbol, el conductor se detiene sin sobrescribir tus archivos ni tu índice. Revisa `git status` y conserva tus cambios antes de volver al árbol del cierre y reintentar con `ospec auto resume`.

**Tras un corte al hacer el commit**, vuelve a la rama del lote y ejecuta `ospec auto resume` sin `--answer` ni `--allow`. Antes de llamar a Git para crear el commit, el conductor guarda la rama, el árbol del cierre, el padre previsto (o su ausencia en el primer commit) y la ruta del archivo de cierre.

Si el conductor murió antes de guardar el resultado, la reanudación exige un árbol limpio y ningún cambio IDD abierto. Comprueba que `HEAD` tenga el árbol y los padres previstos y que haya añadido el único archivo de estado esperado. Su contenido debe coincidir con el disco y acreditar el cierre del cambio en curso. Un cambio abandonado no cuenta como cerrado.

Si todo coincide, guarda juntos el cierre y el avance sin repetir el turno ni el commit. Ante una discrepancia se detiene sin modificar Git ni el registro y sin enviar otra petición. Si Git rechazó el commit y el conductor registró ese rechazo, corrige la causa y usa `ospec auto resume` para reintentarlo.

Si una versión anterior dejó el cursor sobre una petición ya cerrada, reanuda sin `--answer` ni `--allow`. El conductor comprueba que el anterior terminó, que el árbol está limpio y sin cambios IDD abiertos y que `HEAD` es el commit registrado que añadió ese archivo. Si lo confirma, pasa a la siguiente petición o termina sin repetir el turno ni el commit. Si no puede confirmarlo, conserva el registro. Revisa `ospec auto status`, `git status` y `git log -1`.

`--effort <nivel>` en `start` fija el effort de cada sesión de la ejecución, también al reanudar, como `--model`: `low`, `medium`, `high`, `xhigh` o `max` en Claude Code; `minimal`, `low`, `medium`, `high`, `xhigh`, `max` o `ultra` en Codex, según el modelo, que lo recibe como `-c model_reasoning_effort=<nivel>`; `none`, `minimal`, `low`, `medium`, `high`, `xhigh` o `max` en GitHub Copilot (`--reasoning-effort`), y `none`, `low`, `medium`, `high`, `xhigh` o `max` en Antigravity. El nivel se compara tal cual escribes; uno que el host no admite se rechaza con `invalid-effort` antes de crear la ejecución, igual que `--effort` en Cursor y OpenCode, que llevan el effort en el nombre del modelo: ahí se elige con `--model`. Sin `--effort`, la sesión usa el de tu configuración del host.

`--turn-idle-minutes <n>` y `--turn-max-minutes <n>` en `start` cambian los dos topes de tiempo de un turno, en minutos enteros desde 1 y con la inactividad menor que el tope duro; se conservan al reanudar, como `--effort`. `--turn-idle-minutes` activa la inactividad también en los hosts que no la tienen por defecto, cuya transcripción no muestra el trabajo de sus subagentes, y conviene subirla si el check de tu proyecto pasa más de 15 minutos sin escribir nada.

`--max-turns` cambia el tope de turnos al empezar o al reanudar. El tope de gasto es opcional y sin valor por defecto, porque lo que cuesta un turno depende del modelo, del effort y del host: `--max-cost-usd` en un host que informa del coste y `--max-tokens` en uno que no, como Cursor, Codex y Antigravity, y `--max-ai-credits` en GitHub Copilot, que da créditos de IA. En Claude Code cada turno lo aplica también por dentro con `--max-budget-usd`, así que un turno no se lo salta. La sesión corre con tu configuración y tu instalación de ospec en el host, en su modo que revisa cada acción: `auto` en Claude Code, `--auto-review` en Cursor, `--approve-for-me` en Codex y `--mode auto` en Antigravity, si tu cuenta lo tiene; si no, Antigravity sigue en su modo por defecto, que lo ejecuta todo, y la ejecución lo avisa. En Codex, `codex exec` solo ejecuta los hooks de ospec si los apruebas una vez en `/hooks`; sin eso no corren sus guards, aunque el conductor cuenta igual cada fin de turno. OpenCode no tiene ese modo: con `--auto` aprueba todo lo que su configuración no deniega, y la ejecución lo avisa al empezar. GitHub Copilot tampoco, porque su juez de `--assisted-approval` deniega toda edición sin ti, así que corre con `--allow-all-tools` y el mismo aviso, y con `--add-dir` sobre su directorio (`COPILOT_HOME` o `~/.copilot`), donde está ospec. El estado vive en `.ospec/auto/<ejecución>/run.json`, con el transcript de cada turno al lado. Cada host entra después de verificarlo en vivo; la sección 8 de [la matriz de capacidades](../../docs/target-capabilities.md) dice qué hace cada uno y por qué los demás no están.

### Consentimiento para el lote y revisión independiente

Antes de arrancar, la sesión que dirige el lote ofrece una sola consulta sobre el proveedor, las tareas, los datos necesarios y las funciones previstas. Puedes autorizar el trabajo, la revisión independiente y la validación de correcciones para todo el alcance, limitarlos o rechazarlos. Elegir el modo automático no concede ese permiso. Autorizar una revisión puntual tampoco cubre la siguiente.

Si un hilo dirige la ejecución, usa `ospec auto start --driver-review` con las peticiones del lote. Cuando IDD exige una revisión de confianza, `blocked at driver-review` devuelve el trabajo al hilo original antes del envío. El hilo comprueba si la respuesta cubre la petición real y solicita únicamente el permiso que falte. El host conserva la decisión en cada lanzamiento. Ante una denegación, se detiene la operación.

Ese hilo gestiona la revisión independiente, las correcciones y su validación. Comprueba el resultado en IDD y continúa con `ospec auto resume`. Ni `--allow` ni `--answer` sirven para resolver este estado. El indicador se elige al iniciar y no modifica las ejecuciones anteriores. En una terminal sin hilo conductor se mantiene el inicio habitual.

### Interactivo o automático

Cuando `docs/roadmap.md` tiene dos o más fases pendientes, `ospec next` sin cambio abierto y `ospec close` devuelven `execution_mode`: la cola en el orden del roadmap y la orden `ospec auto start` con un `--item` por fase, como mucho 20. El agente te pregunta una vez si la trabajas en interactivo, el modo de siempre y el de por defecto, o en automático. Una respuesta vacía o que no elige es interactivo.

- **Si eliges automático,** puedes quedarte con menos ítems o cambiar los topes. Tras un `close`, la ejecución espera a la entrega que pidas, porque exige el árbol limpio, y en la rama por defecto el agente crea antes una rama.
- **En Claude Code** la lanza en segundo plano: al terminar te resume cada cambio cerrado, y ante un bloqueo te pasa sus preguntas y lleva tu respuesta con `ospec auto resume --answer`, o con `--allow` si apruebas las órdenes de un bloqueo de permiso. En los demás hosts te da la orden para una terminal, con `--host` y el host de la sesión.
- **No aparece** con un cambio abierto, con `mode: sdd`, con menos de dos fases pendientes ni mientras haya una ejecución activa, que es el caso de las sesiones que lanza el conductor.

Cada ítem pide nombrar el cambio con la clave de su fase (`m2-<slug>` para `M2`), para que el roadmap la cuente hecha al cerrarse. La cola sale del mismo lector que `ospec snapshot`: un roadmap sin tabla de fases no da ninguna, y una fila mal formada da un aviso con su línea.

---

## La configuración: `idd/config.yaml`

El fichero es opcional, pero sin al menos un check ningún cambio puede cerrar. Sus claves son `mode`, `strict_tdd`, `delegation`, `team`, `delivery`, `checks`, `impact` y `contracts`. Una clave desconocida o repetida se rechaza con `config-invalid`.

```yaml
checks:                 # lo que ejecuta ospec check, en orden
  test: npm test
  lint: npm run lint
team:                   # decide los valores por defecto (ver abajo)
  size: small
  experience: mixed
strict_tdd: true        # gana al perfil de equipo
delivery:               # cómo llega cada cambio (ver Entrega)
  branching: serial
  changelog: CHANGELOG.md
  release: per-change
impact:                 # amplía los patrones de las señales
  public_contract:
    - src/api/**
  persistent_data:
    - db/migrations/**
  security_boundary:
    - src/auth/**
  exclude:
    - scripts/dev/**
contracts:
  documents:
    - api/openapi.yaml
```

| Clave | Qué decide |
| --- | --- |
| `checks` | Los comandos que prueban un cambio, como `nombre: comando`, o acotados a sus rutas con `run` y `paths` (ver abajo). Sin ellos no cierra ningún cambio. |
| `strict_tdd` | Si cada unidad de trabajo exige un par rojo-verde. Sin declarar, lo decide `team` y, sin perfil, vale `false`. |
| `team` | El perfil de equipo y sus valores por defecto. |
| `delivery` | Ramas, CHANGELOG y versiones. Ver [Entrega](/handbook/idd/entrega.md). |
| `impact` | Las rutas de `public_contract`, `persistent_data` y `security_boundary`, además de `stack` (sustituye a los stacks detectados), `defaults: false` (quita los patrones base), `exclude` y `build_scripts` (los scripts de herramienta del proyecto, cuyas escrituras no activan `persistent-data`; sus rutas siguen contando para las demás señales). |
| `contracts` | Dónde viven los documentos de contrato (`documents`). |
| `delegation` | Quién lee antes del cambio y quién lo construye. Con `auto`, antes de abrir el cambio, `idd-explorer` recibe la petición literal si es autónoma. Si necesita la conversación previa o el contenido de una URL, la sesión principal lee el código. Con el cambio abierto, `ospec next` puede delegar la construcción en `idd-worker`. Cada agente usa su propia ventana de contexto. La intención, los hechos abiertos, los gates, la revisión, el cierre y la entrega siguen en la sesión principal. Sin declarar vale `off` y todo se hace en la sesión principal. La construcción de un cambio `docs` no se delega. |
| `mode` | `sdd` apaga IDD en el proyecto. |

### La primera vez: los checks

Si no hay checks, `ospec next` devuelve el paso `configure-checks` con un comando candidato sacado de tu `package.json` o de tu documentación de tests. El agente lo escribe, conservando las demás claves, y lanza `ospec check`, que **no ejecuta nada todavía**: abre `checks-changed` con los checks exactos y el agente te pregunta. Con tu sí, el siguiente `ospec check` los ejecuta; con un no, el agente restaura el fichero. Ningún comando escrito en `idd/config.yaml` corre antes de tu aprobación.

### Un check lento, acotado a sus rutas

Un check que solo hace falta cuando cambian ciertas rutas, como una suite de extremo a extremo, puede declararlas:

```yaml
checks:
  test: npm test
  e2e:
    run: npm run test:e2e
    paths: ["src/**", "tests/e2e/**"]
```

`ospec check` no lo ejecuta mientras el diff del cambio contra su base no toque ninguna de esas rutas, lo registra en la evidencia de `checks-pass` con el motivo y `close` lo lista. Las rutas usan la misma sintaxis glob que `impact`. Un check que el cambio añade o cambia corre una vez aunque el diff no toque sus rutas, y cambiar las rutas abre `checks-changed`, como cambiar un comando. Al menos un check tiene que quedar sin rutas: si todos las declaran, la configuración se rechaza con `config-invalid`.

### Perfil de equipo

```yaml
team:
  size: small        # solo | small | multi-team
  experience: mixed  # junior | mixed | senior (opcional)
```

| `size` | Estrategia de entrega | Ramas | Versiones | Strict TDD | Trazabilidad |
| --- | --- | --- | --- | --- | --- |
| `solo` | `single-pr` | `serial` | `per-change` | `false` | `advisory` |
| `small` | `ask-on-risk` | `parallel` | `batched` | `true` | `advisory` |
| `multi-team` | `auto-chain` | `parallel` | `batched` | `true` | `required` |

`experience: junior` activa siempre Strict TDD. Una clave explícita, como `strict_tdd` o `delivery.branching`, gana siempre al perfil. La revisión de confianza sigue ligada a `security-boundary` con cualquier perfil. `ospec team` muestra el perfil y sus valores sin escribir nada.

---

## Proyectos nuevos: foundation

Un proyecto sin código todavía, o una petición de definir la arquitectura de un sistema, empieza con la skill `foundation`. Mientras el proyecto no tenga código ni nada bajo `docs/product/` o `docs/architecture/`, `ospec next` y `ospec record intent` la sugieren sin bloquear. Registra la documentación de producto, un ADR por decisión estructural y, con tu aprobación, la configuración de IDD.

IDD trabaja después con el impacto de cada cambio sobre esos ADR: el cambio declara los que toca, su impacto sobre cada uno (`none`, `conforms`, `amends`, `supersedes`, `contradicts`) y `ospec check` ejecuta los checks de sus fitness functions. Un cambio que se aparta de un ADR se detiene en `adr-amend-or-contradict`. Un impacto declarado de menos se puede subir antes de cerrar (de `none` a `conforms`, o de cualquiera de los dos a `amends`, `supersedes` o `contradicts`); nunca bajar. Si la subida llega cuando ya respondiste el gate, el gate se abre otra vez. Detalle: [Foundation: las decisiones que IDD hace cumplir](/handbook/idd/foundation.md).

---

## ¿Y SDD?

SDD (desarrollo guiado por especificación con OpenSpec) es un modo **opcional**. Se instala con `--with-sdd` y entra solo con un comando `/sdd-*` o una petición explícita. Sus artefactos viven en `openspec/`, separados de `idd/`. Ver [Qué es SDD y cuándo entra](/handbook/sdd/modo-sdd.md).

---

## Fuentes

- [Contrato IDD](https://github.com/Snakeblack/ospec-workflow/blob/main/openspec/specs/idd/spec.md): señales, obligaciones, gates y el CLI.
- [Skill `idd`](https://github.com/Snakeblack/ospec-workflow/blob/main/skills/idd/SKILL.md): el protocolo que sigue el agente.
- [CLI `ospec`](https://github.com/Snakeblack/ospec-workflow/blob/main/scripts/ospec.js): los comandos y sus opciones.
