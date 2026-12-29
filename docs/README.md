# Documentación de ospec-workflow

El [`README.md`](../README.md) de la raíz presenta el harness y el inicio rápido. Esta carpeta explica cómo funciona por dentro: metodología, fases, runtime, targets e instalación.

## Dirección y evidencia

| Documento | Para qué sirve |
| --- | --- |
| [roadmaps/harness-evolution.md](roadmaps/harness-evolution.md) | **Roadmap único**: dirección, prioridad, estado y criterios de cierre. |
| [analysis/](analysis/) | Evidencia fechada. La auditoría vigente es la del [2026-10-03](analysis/2026-10-03-auditoria-harness-y-gentle-ai.md). |
| [product/](product/brief.md) | Brief de ospec: problema, usuarios, objetivos y contexto de equipo. |
| [architecture/](architecture/README.md) | Arquitectura vigente de ospec: technical baseline, mapas de conocimiento y componentes, y los ADR de arquitectura. |
| [adr/](adr/README.md) | Decisiones de change archivadas (no son ADR de arquitectura), con su índice. |
| [roadmaps/archive/](roadmaps/archive/) | Roadmap y arquitectura del programa K1–K12. Historia, nunca estado vigente. |

## IDD, el flujo por defecto

IDD (desarrollo guiado por impacto) es el flujo por defecto desde E1.6: el router manda cada cambio de código a la skill `idd`, que lo lleva con el CLI `ospec` (`node scripts/ospec.js`) hasta que `ospec close` lo archiva en `idd/archive/`. Las señales de impacto del cambio deciden sus obligaciones, y solo la evidencia de ejecuciones que observa el CLI las satisface.

IDD solo trabaja dentro de un proyecto: un work tree git cuyo toplevel no es `$HOME` ni `/`. Fuera de uno, un arreglo del sistema o un script suelto se hacen directos. Una petición de proyecto monta antes su repositorio (`git init -b main`, aquí o en una carpeta nueva, y un commit base aprobado si ya hay código), y `ospec record intent` y `ospec next` se detienen con `not-a-git-repo` o `git-not-found` y el siguiente paso (E4.8).

Un proyecto sin código, o una petición de definir su arquitectura, empieza con la skill `foundation` (E4.10): registra los documentos de producto, un ADR por decisión estructural en `docs/architecture/decisions/`, el mapa de conocimiento con los escenarios de calidad y, con tu aprobación, `idd/config.yaml`. IDD trabaja después con el impacto de cada cambio sobre esos ADR: la señal `adr-or-quality-attribute` exige declarar el impacto sobre cada ADR o escenario que el cambio toca (`none`, `conforms`, `amends`, `supersedes` o `contradicts`), `ospec check` ejecuta desde la base del cambio los `- Check:` de sus fitness functions, y un impacto que se aparta del ADR abre `adr-amend-or-contradict` y pide un ADR nuevo (REQ-idd-020 a REQ-idd-022). La [página de foundation](../openwiki/idd/foundation.md) lo explica paso a paso.

Sin comandos en `checks:` de `idd/config.yaml`, no se obtiene la evidencia necesaria para cerrar. `ospec next` propone el paso `configure-checks`: la skill escribe el comando candidato, o el que indiques, conservando las claves del fichero, y lanza `ospec check`. Mientras nadie lo apruebe, `ospec check` no ejecuta nada: abre el gate `checks-changed`, que registra tu aprobación, y abre una entrada nueva por cada juego de checks distinto de la base del cambio que nadie haya aprobado (E1.44, E1.49). Si no lo apruebas, la skill restaura el fichero. `ospec doctor` avisa si hay un cambio IDD abierto sin checks.

Los gates se resuelven solo con una respuesta explícita del usuario, pero su procedencia la declara el agente: `--source` vale `user` o `user-unverified` (respuesta reenviada) y el CLI rechaza otro valor, aunque no puede comprobar que el usuario respondiera. Desde E1.107, una ejecución automática que el usuario autorizó puede resolver `open-facts` con la fuente `delegated`, con la opción que el modelo recomendó para cada pregunta (desde E1.158, la primera de las que dio con `--option` al preguntarla) y solo después de que termine un turno ([ADR 0013](architecture/decisions/0013-respuestas-delegadas.md)). Desde E1.158, una pregunta con opciones no se resuelve con un sí o un no sueltos que no sean una de ellas (`bare-yes-no`). Lo mismo vale para `--answer` y `--quote`, en todos los gates, `review-limit` incluido (E1.29). Desde E1.49, el hook de fin de turno de cada host cuenta los turnos en `.ospec/turns` y una respuesta `user` registrada antes de que acabe otro turno tras abrirse el gate queda `user-unverified`, con aviso en `record` y en `close`, sin bloquear; lo mismo vale para la respuesta que retira una señal, desde el turno en que se registró. La skill lo explica en `skills/idd/references/approvals.md`.

El perfil de equipo (`team:` con `size` y `experience`) decide la estrategia de entrega, el umbral de review, Strict TDD y la mentoría sin volver a preguntar. Cada modo lo declara en su configuración: `idd/config.yaml` u `openspec/config.yaml`. `ospec team` muestra el perfil y sus defaults (REQ-idd-023).

La entrega (`delivery` en `idd/config.yaml`) dice cómo llega cada cambio: `branching` (`serial` o `parallel`), `changelog` y `release` (`per-change`, `batched` o `none`). `ospec next` y `ospec close` devuelven sus razones y sus reglas, que son solo guía: ospec no lee git (REQ-idd-023, REQ-idd-025). `language` declara el idioma del proyecto con una etiqueta (`es`, `en`, `pt-BR`): en él se escriben los commits, las PR, el changelog, la documentación y los comentarios de código, y `ospec next` lo devuelve en cada paso (REQ-idd-029). Un proyecto que integra en una rama de desarrollo y solo lleva a producción lo que ya se puede usar declara su rama de integración, y si quiere, la de producción, que por defecto es la rama por defecto del repositorio:

```yaml
delivery:
  branching: serial
  integration_branch: dev
  production_branch: main
  changelog: CHANGELOG.md
  release: batched
```

- **Ramas de trabajo.** Salen de `dev` al día y sus PR van a `dev`. `ospec close` se ejecuta en la rama de trabajo, como siempre, y su entrada llega a `[Unreleased]` de `dev` con la fusión. El commit que abre un cambio para que su fase salga en curso también va a `dev`.
- **Producción.** `main` solo recibe fusiones de `dev` o de una `release/x.y`, y cada una es una versión con su tag, aunque queden fases pendientes. Se fusiona sin reescribir la historia publicada.
- **`release/x.y`.** Es opcional y sirve de preproducción: sale de `dev`, solo recibe arreglos, puede llevar versiones `x.y.z-rc.N`, se fusiona en `main` con su tag y de vuelta en `dev`, y después se borra.
- **La versión.** Se propone al pasar a producción o al cortar una `release/x.y`, no en cada fusión en `dev`. `release` vale `batched`, lo recomendado si no se declara, o `none`; `per-change` se rechaza. El commit de release llega a `dev` fusionando de vuelta `main` o la `release/x.y`, y así el snapshot v3 ve la producción.
- **Qué devuelve ospec.** `ospec next` y `ospec team` añaden `integration` con sus reglas, y `ospec close` devuelve el bloque `delivery` en lugar de proponer una versión.
- **Errores.** Una rama vacía, que git no aceptaría (`git check-ref-format --branch`) o igual a la de producción termina con `config-invalid`, igual que `production_branch` sin `integration_branch`. Sin `integration_branch`, nada cambia.

Un proyecto que ya tiene escrito su orden de entrega, de la rama al merge y a la versión, lo nombra con `delivery.order` (por ejemplo `AGENTS.md`), y el agente lo sigue en lugar de preguntar cada paso (REQ-idd-023):

- **Qué devuelve ospec.** `ospec next` lo devuelve en `delivery.order`, con sus razones y sus reglas, al declarar el plan y al cerrar; `ospec close`, en el bloque `delivery`, y `ospec team`, en la línea `order`. ospec no lee el contenido del fichero.
- **Qué cambia.** `ospec next` deja de devolver `team.delivery_strategy` y las sugerencias `*-undeclared`. Las reglas de la versión `per-change` o `batched` remiten al orden y conservan las suyas para lo que el orden calla; `none` no cambia. El agente solo pregunta lo que el orden reserva al usuario o lo que calla, y los gates siguen parando. Si el orden contradice a `idd/config.yaml`, gana el config y el agente avisa.
- **Errores.** Es un solo fichero con una ruta relativa dentro del proyecto. Una ruta absoluta o con `..`, una lista, un fichero que no existe, un directorio o un enlace que sale del proyecto terminan con `config-invalid` en las órdenes que leen la configuración, `ospec doctor` incluido.

Cada cambio con la intención resuelta tiene un nivel de riesgo, `passive`, `standard` o `high`, que el CLI calcula en cada lectura (REQ-idd-035): `passive` para `docs`, `standard` para los demás tipos y `high` con `public-contract`, `persistent-data` o `security-boundary` entre sus señales. `ospec next`, `ospec status`, `ospec signals` y `ospec record` lo devuelven en `risk`, con lo que lo sostiene; en texto, la línea de `signals` lo añade tras el suelo (`; floor bounded; risk high`), la de cada cambio en `status`, tras el tipo (`risk: high`, o `risk: -` si la intención es ambigua), y `record risk` nombra el nivel que deja y, si no registra nada, lo que lo sostiene. El agente puede subirlo con `ospec record risk --level <standard|high> --reason "<por qué>"`, nunca bajarlo: un nivel más bajo termina con `risk-lowered`, y solo retirar la señal que lo sostiene baja la parte que dan las señales. Una feature de nivel `high` pregunta al menos una categoría de `open-facts`, también cuando lo subió el agente.

La construcción de un cambio puede salir de la sesión principal (`delegation` en `idd/config.yaml`, REQ-idd-034, [ADR 0014](architecture/decisions/0014-construccion-delegada-en-un-worker.md)). Con `delegation: auto`, `ospec next` y el siguiente paso de cada orden que escribe devuelven un bloque `delegation` con el agente `idd-worker` y su `how` cuando el paso es una obligación que se puede construir, el cambio no es `docs` y su nivel de riesgo no es `passive`. La sesión principal le entrega solo el id del cambio y conserva la intención, los hechos abiertos, los gates, el `trust-review`, el cierre y la entrega; con un gate abierto, ante `trust-review`, cuando solo queda `living-doc` y en `close` el bloque no aparece. El bloque lleva también el `profile` con el que se lanza el worker, y su retorno no es evidencia: la registra el CLI. Sin la clave, que vale `off`, la salida no cambia.

Con la misma clave ([ADR 0015](architecture/decisions/0015-lectura-previa-delegada-en-un-explorador.md)), `ospec next` sin cambio abierto devuelve un bloque `delegation` con el agente de solo lectura `idd-explorer`. Según el [ADR 0020](architecture/decisions/0020-exploracion-con-contexto-previo.md), la sesión principal comprueba si la petición se entiende por sí sola. Cuando necesita la conversación anterior o el contenido de una página, hace la lectura y conserva la petición literal en `--request`. El CLI no descarga la página. Si la petición se entiende por sí sola, el explorador recibe solo la petición literal y devuelve, en 80 líneas como mucho, las rutas, las citas `categoría=ruta:línea` y los hechos abiertos candidatos con los que la sesión principal abre el cambio sin releer lo citado. El detalle para el agente está en `skills/idd/references/delegation.md`.

Cada agente al que ospec entrega trabajo en un cambio, el worker, `review-trust` y `review-correction`, recibe un perfil de ejecución que el CLI calcula en cada lectura (REQ-idd-036, [ADR 0016](architecture/decisions/0016-perfil-de-ejecucion-calculado-por-el-cli.md), enmendado por el [ADR 0018](architecture/decisions/0018-la-sesion-elige-modelo-y-esfuerzo-dentro-de-limites.md)): `profile`, con los límites dentro de los que se lanza. `tier` es el tier mínimo, el del agente en `models.yaml` ([model-routing.md](model-routing.md)), que solo el riesgo `high` sube a `premium`; `effort_cap` es el effort más alto, siempre `xhigh`, y `reason` nombra el riesgo y el tamaño del cambio, que no cambia los límites. `ospec review start` y `ospec review correct` lo devuelven en su petición, fuera del `request_digest`, y el bloque `delegation`, para el worker; en texto, las líneas `dispatch` y `delegate:` acaban en `; profile <tier>, effort up to xhigh`. Dentro de esos límites, la sesión principal elige el modelo y el effort de cada agente según la tarea, también por debajo de los suyos, y dice al usuario en una línea cuáles y por qué; donde el host no los fija al lanzar, el agente corre como está definido. Ningún perfil propone `max`, y `ospec auto start --effort` sigue siendo el effort de la sesión sin interfaz.

Si falta cobertura en una revisión de confianza o en la validación de una corrección, la sesión principal registra la causa y las comprobaciones verificadas y pendientes con [`ospec review incomplete`](../skills/idd/references/delegation.md#partial-review-or-validation). Al reanudar, `ospec next --json` y `ospec status --json` muestran `review_outcome.incomplete`. La petición sigue bloqueada. El [ADR 0021](architecture/decisions/0021-revision-incompleta.md) define cuándo puede recuperarse el resultado íntegro de esa misma ejecución y cuándo cabe una revisión sucesora.

`ospec snapshot` exporta bajo demanda el avance del proyecto como snapshot de avance v1, con el esquema [`schemas/progress-snapshot/v1.schema.json`](../schemas/progress-snapshot/v1.schema.json): las fases de `docs/roadmap.md` (u otro fichero con `--roadmap <ruta>`), en orden, cada una con su estado. Una fase es cada fila de una tabla cuya primera celda empieza por `<ID>. <título>`, como `P1b.1. Revocación de acceso`. Un cambio IDD o SDD pertenece a la fase si su id es el de la fase sin puntos o empieza por él seguido de guion (`p1b1-revocacion`). La fase está `in-progress` si tiene un cambio activo, `done` si solo tiene archivados y `pending` si no tiene ninguno. El snapshot sale por stdout o se escribe con `--out <fichero>`. Un roadmap ausente o inválido sale con código 1, un mensaje con el fichero y la línea, y sin escribir nada. Ningún paso de IDD ni de SDD, ningún hook y ningún check lo ejecutan: publicarlo, por ejemplo desde el CI del proyecto, es cosa de cada proyecto (REQ-idd-026).

Al preparar un lote, la sesión que lo inicia puede consultar de una vez si el usuario acepta enviar código y contexto al proveedor para los roles previstos. Elegir el modo automático o no responder deja esa cuestión abierta. Si hay respuesta explícita, se comunica solo la parte pertinente en cada `--item`. Por ejemplo, «Respuesta transmitida sin verificar para este encargo. Codex, solo el worker, código del instalador, sí. Revisión externa, no». El encargo queda en el registro local y puede aparecer en la salida. Omite conversaciones y secretos.

La sesión que recibió la respuesta evita repetir la consulta cubierta. Otro lote o una ampliación de alcance requiere una decisión propia. La sesión sin interfaz comunica el alcance al host como contexto sin autoridad. Ante una denegación se detiene y reconcilia el lanzamiento antes de continuar. Ni `--allow` ni las puertas de IDD se resuelven con ese texto.

Con `--host codex`, inicia y reanuda el lote desde la sesión principal con permiso del host para escribir en Git. El conductor comprueba ese acceso antes del trabajo y del cierre. El hijo usa `check` sin `--close`, registra el mensaje y termina el turno. Si el turno acaba bien y `next` indica `close`, el conductor cierra y confirma el árbol verificado. Una alerta detiene el lote y su texto nunca autoriza acciones.

`ospec auto start --item "<petición>"...` trabaja una cola de peticiones, una por cambio IDD, cada una en una sesión nueva sin interfaz de Claude Code (modo de permisos `auto`), de Cursor (`--host cursor`, con `--auto-review`) de OpenCode (`--host opencode`, con `--auto`, que no revisa cada acción) de Codex (`--host codex`, con `--approve-for-me`) de GitHub Copilot (`--host github-copilot`, con `--allow-all-tools`, que no revisa cada acción) o de Antigravity (`--host antigravity`, con `--mode auto` donde la cuenta lo tiene), para que ningún cambio empiece con el contexto del anterior. Tras cada turno lee el disco: responde `open-facts` con las recomendaciones del agente (`delegated`), para con `blocked` en cualquier otro gate y, cuando `ospec close` archiva el cambio, hace su commit en la rama actual sin push. El encargo y cada mensaje del conductor dicen a la sesión los turnos y el gasto que le quedan, y la sesión avisa de un problema que no puede resolver con `ospec auto alert --reason "<problema>"`, que para la ejecución en esa petición como `blocked at alert`. Un turno se corta tras 15 minutos sin que crezca su transcripción en Claude Code, o a los 240 en cualquier host (`--turn-idle-minutes` y `--turn-max-minutes` los cambian), y un corte que avanzó el cambio o el árbol no cuenta como error del host. Para también por la cuota, los errores del host, el tope de turnos, la falta de avance, que muestra la última respuesta del modelo, o el tope de gasto si se pone uno (`--max-cost-usd`, que Claude Code aplica también dentro del turno, `--max-tokens` en Cursor, Codex y Antigravity, que no informan del coste, o `--max-ai-credits` en GitHub Copilot), y nunca salta de petición. `status`, `resume [--answer]` y `stop` leen y siguen el estado de `.ospec/auto/<ejecución>/run.json`, y una respuesta `delegated` exige que su ejecución conste ahí en curso (REQ-idd-031). Con dos o más fases pendientes en `docs/roadmap.md`, `ospec next` sin cambio abierto y `ospec close` devuelven esa cola con su orden `ospec auto start`, y el agente pregunta si se trabaja en interactivo, el modo por defecto, o en automático; no la devuelven con un cambio abierto, con `mode: sdd` ni durante una ejecución (REQ-idd-032).

Con `--schema-version 2` sale el snapshot de avance v2, con el esquema [`schemas/progress-snapshot/v2.schema.json`](../schemas/progress-snapshot/v2.schema.json). Lleva las mismas fases, estados y orden que el v1, más los tramos del roadmap y los textos para el cliente de un fichero de avance. Sin la opción sale el v1, igual que antes.

- **Tramos.** Un tramo es un encabezado `##` del roadmap con tablas de fases debajo, hasta el siguiente `#` o `##`. Su id es el `<ID>` de `## S1. Walking skeleton`, en minúsculas. Si el encabezado no lleva `<ID>.`, el id sale del título, en minúsculas, sin tildes y con guiones: `## Hitos` da `hitos`. Un roadmap sin tramos da un v2 sin `groups`, y uno con fases dentro y fuera de tramos se rechaza.
- **Fichero de avance.** Es `docs/progress.md`, u otro con `--progress <ruta>`. Es opcional: sin él, el v2 lleva solo tramos y fases. Se escribe en Markdown, en el idioma del proyecto y con palabras clave fijas en inglés. Lo que va antes del primer `##` o `###` es libre y se ignora.

```markdown
## S1. La base

Lo imprescindible para empezar.

### S1a. La plataforma

- short: Plataforma
- start: 2026-01-05
- end: 2026-01-16
- preview: https://pruebas.example.com/

El proyecto ya está en internet, con una versión de prueba de cada cambio.

#### Tasks

- [x] dominio: Dominio propio
- [x] pruebas: Una versión de prueba de cada cambio

#### Outcomes

- Abrir la versión de prueba desde cualquier navegador

## Requests

### logo. Envíanos el logo

- phase: s1a
- due: 2026-01-30

Mejor en SVG.
```

- **Qué da cada parte.** `## <ID>. <título>` da el título y el resumen de un tramo del roadmap: su párrafo es el resumen. `### <ID>. <título>` va bajo el `##` de su tramo y da los textos de una fase del roadmap. `short`, `start`, `end` y `preview` dan su nombre corto, sus fechas y su versión de prueba, y su párrafo es la descripción. `#### Tasks` y `#### Outcomes` dan sus tareas y lo que el cliente podrá hacer cuando termine. `## Requests` lleva lo que el equipo necesita del cliente, con una fase y una fecha límite opcionales y un párrafo de detalle. Un título tras `<ID>.` sustituye al del roadmap, y `### S1b.` sin título conserva el suyo. Lo que no se escribe no sale.
- **Reglas.** Los ids se comparan en minúsculas y son exactos: `S1c.1`, no `S1c1`. Los de tareas y peticiones se escriben a mano y siguen el patrón `^[a-z0-9.-]{1,64}$`, para seguir una tarea de un snapshot al siguiente aunque cambie su título. Cada texto pierde el Markdown en línea y las líneas de un párrafo se unen; cada elemento admite un solo párrafo. Las fechas son `YYYY-MM-DD` reales y `start` no va después de `end`: en una fase `done` son las reales, en una `in-progress` el inicio real y el fin previsto, y en una `pending` las previstas. `preview` es una URL `https://` sin usuario ni contraseña, y se emite tal cual. Los límites son 20 tramos, 100 fases, 50 tareas por fase, 10 resultados, 10 peticiones, 40 caracteres el nombre corto, 200 los títulos, 1000 los párrafos y 64 KiB el snapshot.
- **Errores.** Un fichero de avance que nombra una fase o un tramo que el roadmap no tiene, que pone una fase bajo otro tramo, que deja sin marcar una tarea de una fase `done` o que se sale del formato termina con código 1 y `progress-invalid`, con el fichero y la línea del primer problema. Un `--progress` que no existe da `progress-missing`. Nunca se recorta ni se escribe nada.
- **Publicarlo.** Publicarlo sigue siendo cosa del proyecto, y conviene hacerlo desde la rama de integración, la que reúne el trabajo ya fusionado: la que declara `delivery.integration_branch`, `dev` si existe y si no `main`. ospec lee lo que hay en disco y no sabe de ramas. Un cambio llega a esa rama ya archivado dentro de su PR, así que su fase pasaría de `pending` a `done` sin salir nunca en curso. Para que salga `in-progress`, el cambio se abre en la rama de integración, con un commit que solo lleva `idd/<cambio>/`, antes de crear la rama de trabajo.

Con `--schema-version 3` sale el snapshot de avance v3, con el esquema [`schemas/progress-snapshot/v3.schema.json`](../schemas/progress-snapshot/v3.schema.json). Es el v2, con los mismos tramos, fases, textos y peticiones, más la etapa de entrega de cada fase `done` en `release`: `{"stage":"testing"}` si aún está en pruebas, o `{"stage":"production","version":"1.4.0","date":"2026-02-10"}` si ya está en producción, con la versión y la fecha que la llevaron. El v1 y el v2 no cambian.

- **De dónde sale.** Del changelog que declara `delivery.changelog` en `idd/config.yaml`, por las entradas que `ospec close` escribe con el id del cambio entre paréntesis al final: `- <resumen> (<cambio>)`. Una entrada es un elemento `-`, `*` o `+` en la primera columna, fuera de bloques de código, y puede seguir en líneas sangradas. Las entradas anteriores a `ospec close` se pueden etiquetar a mano con el id del cambio al final. Sin changelog declarado, con `none` o sin el fichero, las fases `done` salen sin `release`, como en el v2. Un `idd/config.yaml` ilegible termina con código 1 y `config-invalid`.
- **Qué etapa da cada encabezado.** Una entrada bajo `## [Unreleased]` o bajo una versión con sufijo de pre-release (`## [1.4.0-rc.1] - 2026-02-03`) deja la fase en pruebas, y una bajo `## [1.4.0] - 2026-02-10`, en producción con esa versión y esa fecha. Los corchetes y una `v` delante son opcionales, como en la release que propone `ospec close`. Con varios cambios en la fase manda el menos avanzado: uno en pruebas la deja en pruebas, y en producción lleva la versión mayor con su fecha. Un cambio sin entrada no cuenta, y una fase `done` sin ninguna sale sin `release`.
- **Errores.** Solo se comprueba lo que decide una etapa, así que la historia antigua del changelog puede tener otro formato. Una entrada que cuenta bajo dos encabezados, antes del primer `##` o bajo un `##` que no es `[Unreleased]` ni una versión termina con código 1 y `changelog-invalid`, con el fichero y la línea, sin escribir nada. Lo mismo pasa con el encabezado que la contiene si su versión lleva ceros a la izquierda o `+build`, repite la de otro encabezado o no tiene fecha, si la fecha no existe o si lleva algo detrás de ella, como `[YANKED]`.
- **Producción, en la rama que lee.** ospec lee el changelog de la rama descargada, así que una fase solo sale en producción cuando el encabezado de su versión llega a esa rama: el commit de release que pasa `[Unreleased]` a la versión tiene que llegar a la rama de integración, fusionándolo de vuelta si la release se corta en otra rama. Entre la fusión de un cambio y su release, su fase sale en pruebas.

Con `--schema-version 4` sale el snapshot de avance v4, con el esquema [`schemas/progress-snapshot/v4.schema.json`](../schemas/progress-snapshot/v4.schema.json). Es el v3, con los mismos tramos, fases, textos, peticiones y etapas, más la documentación del proyecto escrita para el cliente: el problema que resuelve, sus objetivos, lo que incluye y lo que deja fuera, sus entregables y sus decisiones. Cada campo sale solo si tiene contenido, y ningún documento se publica tal cual: todos los textos salen del fichero de avance. El v1, el v2 y el v3 no cambian, y siguen rechazando las secciones nuevas con `progress-invalid`; por eso el fichero de avance con estas secciones y `--schema-version 4` van juntos.

```markdown
## Problem

Los clientes siguen sus proyectos por correos sueltos y tienen que preguntar cómo van.

## Objectives

### Que los clientes vean cómo va su proyecto sin preguntar

Lo medimos con los correos que preguntan por el estado de un proyecto, cada mes.

## Includes

- El avance de cada proyecto por fases
- Las facturas de cada cliente, con su estado

## Excludes

### Pagar online

Los pagos siguen por los medios de siempre.

## Deliverables

### El área de clientes

- phase: S1a
- url: https://clientes.example.com/

En el dominio propio, con los datos en la región elegida.

## Decisions

### 0003. Cada proyecto envía su avance

La aplicación nunca lee el código de los proyectos.

### 0005

Nadie teclea un pedido dos veces.

### 0008

- internal
```

- **Qué da cada sección.** Cada sección va una vez como mucho, en cualquier orden y fuera de los tramos. `## Problem` lleva un párrafo, el problema. `## Objectives` y `## Excludes` llevan un `### <título>` por objetivo o por exclusión, con un párrafo: cómo se mide, o por qué aún no hay cifra, y por qué se queda fuera. `## Includes` lleva un elemento `- <texto>` por cada cosa que incluye. `## Deliverables` lleva un `### <título>` por entregable, con `- phase: <ID>` (la fase del roadmap que lo trae, obligatoria), `- url:` opcional y un párrafo opcional de resumen. Los textos se limpian como en el v2, la URL sigue las reglas de `preview` y las listas guardan el orden del fichero. Los límites son 10 objetivos, 30 inclusiones, 30 exclusiones, 50 entregables, 200 caracteres los títulos y 1000 los párrafos.
- **Las decisiones.** Salen de los ADRs de `docs/architecture/decisions/`, con la plantilla de la skill `foundation`: cada fichero `NNNN-<título>.md` es un ADR, con su encabezado `# NNNN. <título>` y, en la cabecera, `- Status:` y `- Date:`. Los estados son `inferred`, `proposed`, `accepted`, `superseded by NNNN`, `rejected` y `deprecated`. Solo se publican los `accepted` y los `superseded by`, por orden de número, con su número, su fecha y su estado. `## Decisions` les da, con `### NNNN` y las cuatro cifras del ADR, un título para el cliente, que sustituye al del ADR, y un párrafo con el motivo para el cliente. `- internal` deja el ADR fuera del snapshot. Una decisión sustituida lleva `supersededBy` cuando su sustituta se publica. Otras líneas de la cabecera, como `- Amends:`, no cambian nada: un ADR que modifica otro sin sustituirlo sale como otra decisión vigente. Sin la carpeta no hay decisiones ni error.
- **Las fases de cada decisión.** Salen de la columna `ADRs` de las tablas de fases del roadmap: una celda con `—`, `-` o vacía no nombra ninguno, y si no lleva números `NNNN` separados por comas. Una decisión lleva las fases que la nombran, en el orden del roadmap y sin repetirse. Solo el v4 lee esa columna.
- **Errores.** Un fichero de avance fuera de esta sintaxis termina con `progress-invalid`, con el fichero y la línea. Pasa lo mismo con una sección vacía, un objetivo sin su medida, una exclusión sin su motivo o un entregable sin su fase o con una fase que el roadmap no tiene. También con una decisión que no nombra un ADR, que nombra uno que no se publica, que no lleva motivo ni `- internal`, o que es interna y lleva título o motivo. Un ADR fuera de su formato termina con `decisions-invalid`, con el ADR y la línea: sin encabezado, con un número distinto del de su fichero o repetido, sin estado o con otro, o con un `superseded by` que nombra un ADR que no existe o que no tiene un número mayor. Lo mismo pasa con un ADR publicado sin fecha, con una fecha que no existe o sin su decisión en el fichero de avance. Una celda `ADRs` fuera de su formato, o que nombra un ADR que no existe, termina con `roadmap-invalid`. Nunca se recorta ni se escribe nada.
- **Al añadir un ADR.** Un ADR nuevo aceptado hace fallar el snapshot hasta que el fichero de avance le da un motivo para el cliente o lo marca `- internal`, así que el cambio que lo añade escribe una de las dos cosas.

`ospec content` exporta bajo demanda el contenido del proyecto con la versión 1 del contrato de contenido de retama-docs, con el esquema [`schemas/content/v1.schema.json`](../schemas/content/v1.schema.json), una copia del de retama-docs con el `$id` de ospec. ospec no sabe qué documento lleva cada sección: retama-docs las elige por su identificador. Las secciones son las de los Markdown de `docs/` marcadas con `<!-- ospec:section <id> -->` en la línea justo antes de su título, hasta el siguiente título de su nivel o superior, y los ADR aceptados o sustituidos, enteros, como `adr.NNNN`. Una marca mal escrita, suelta, dentro de otra sección o de un ADR, un id repetido o del grupo `adr`, lo que el contrato no admite y un valor fuera de sus límites terminan con `content-invalid`, código 1 y cada fallo con su fichero y su línea, hasta 50, sin escribir nada. El idioma sale de `delivery.language` y tiene que ser `es` (`content-language`). La salida es como la del snapshot: stdout o `--out <fichero>` (REQ-idd-033).

| Documento | Para qué sirve |
| --- | --- |
| [README.es.md](../README.es.md#idd-obligaciones-según-el-impacto-evidencia-de-ejecuciones-reales) | Señales, obligaciones, gates e inicio rápido. |
| [openspec/specs/idd/spec.md](../openspec/specs/idd/spec.md) | Contrato IDD: modos, señales, obligaciones, gates y el CLI `ospec`. |
| [skills/idd/SKILL.md](../skills/idd/SKILL.md) | El protocolo que sigue el agente. |

## Modo SDD opcional: metodología y ciclo

SDD se instala con `--with-sdd` y entra solo con un comando `/sdd-*` o una petición explícita.

| Documento | Para qué sirve |
| --- | --- |
| [sdd-metodologia.es.md](sdd-metodologia.es.md) ([English](sdd-metodologia.md)) | Modelo mental: principios, roles y por qué el contrato va antes que el código. |
| [sdd-fases.md](sdd-fases.md) | Contrato de cada fase: entradas, salidas y reglas. |
| [sdd-workflows.md](sdd-workflows.md) | Líneas de trabajo: estándar, lite, fast-forward, foundation, baseline brownfield, workspace y onboarding. |
| [sdd-routing.md](sdd-routing.md) | Rutas declaradas en `openspec/config.yaml` y gate de review de calidad. |
| [sdd-lifecycle-hooks.md](sdd-lifecycle-hooks.md) | Hooks declarativos en los límites de cada fase. |
| [openspec.md](openspec.md) | Persistencia de artefactos, specs delta, `state.yaml` y registro de supuestos. |
| [tdd-y-revision.md](tdd-y-revision.md) | Strict TDD, presupuesto de revisión y niveles de evidencia. |

## Runtime, targets e instalación

| Documento | Para qué sirve |
| --- | --- |
| [harness-runtime.md](harness-runtime.md) | Hooks del ciclo de vida, guards de seguridad y límites. |
| [harness-go-js-parity.md](harness-go-js-parity.md) | Qué está en Go, qué en JS y el contrato de paridad entre ambos. |
| [target-capabilities.md](target-capabilities.md) | Capacidades y degradación declarada por target. |
| [plugin-installation.es.md](plugin-installation.es.md) ([English](plugin-installation.md)) | Instalación y generación por target. |
| [codex/README.md](codex/README.md) | Punto de entrada para mantener el target Codex. |
| [model-routing.md](model-routing.md) | Tiers de modelo por fase (`models.yaml`). |
| [mcp-policy.md](mcp-policy.md) | Política y configuración de servidores MCP. |

## Onboarding

- [onboarding/developer.md](onboarding/developer.md), [onboarding/reviewer.md](onboarding/reviewer.md) y [onboarding/tech-lead.md](onboarding/tech-lead.md): ospec en 10 minutos según el rol.
- [en/README.md](en/README.md): resumen en inglés.

## Histórico

- [comparacion-arneses.md](comparacion-arneses.md): comparación de la v2.14.2, desactualizada. La vigente frente a gentle-ai está en la auditoría del 2026-10-03 y, medida con agentes reales, en [bench-idd-vs-gentle-ai.es.md](benchs/bench-idd-vs-gentle-ai.es.md) ([English](benchs/bench-idd-vs-gentle-ai.md)).
- [testing/](testing/): evidencia TDD de changes concretos.
