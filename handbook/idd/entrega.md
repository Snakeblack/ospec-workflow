---
sidebar:
  order: 6
---

# Entrega: ramas, changelog y versiones

> **En pocas palabras:** ospec no hace commits, no crea ramas y no publica versiones: eso sigue siendo decisión tuya, o del orden de entrega que tengas escrito. Lo que sí hace, si lo declaras en `delivery:` de `idd/config.yaml`, es escribir al cerrar la línea del cambio en tu CHANGELOG, proponerte la versión siguiente y recordar al agente cómo integra tu proyecto (una PR cada vez o varias en paralelo, rama de desarrollo o no). Además puede exportar el avance del proyecto como un snapshot para un panel o un cliente.

---

## Qué pasa al cerrar

```mermaid
flowchart LR
    C["ospec close"] e1@--> A["Archiva el cambio\nidd/archive/AAAA-MM-DD-cambio/"]
    C e2@--> L["Escribe su línea\nen el CHANGELOG"]
    C e3@--> V["Propone la versión\nsin crearla"]
    V e4@--> T["Tú decides:\ncommit, PR, merge, tag"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
```

Con esta configuración:

```yaml
delivery:
  changelog: CHANGELOG.md
  release: per-change
```

`ospec close`, después de archivar el cambio:

1. **Añade su línea al CHANGELOG** en formato [Keep a Changelog], bajo `## [Unreleased]`, en la sección que le toca por su tipo: `feature` → `Added`, `bug` → `Fixed`, `refactor` y `docs` → `Changed`. La línea es `- <resumen> (<id-del-cambio>)`, en una sola línea: los espacios y saltos de línea seguidos quedan en un espacio, salvo dentro de un bloque de código entre comillas invertidas, donde solo los saltos de línea pasan a espacio y los demás espacios se conservan. Si el texto ya termina con ` (<id-del-cambio>)`, no se repite. Si el alcance creció a mitad del cambio y el resumen se quedó corto, `ospec record changelog --change <id> --line "<texto>"` declara la línea que se publica en su lugar, tantas veces como haga falta mientras el cambio esté abierto, y `--clear` vuelve al resumen. El intent y su aceptación no cambian.

   **Un ajuste después de cerrar.** Si pides un retoque de un cambio ya cerrado antes de publicar su versión, el retoque es un cambio nuevo, con su ceremonia entera, pero no tiene por qué ocupar una línea en el CHANGELOG: `ospec record completes --change <id> --of <id del cambio cerrado>` lo declara como seguimiento, y al cerrar no añade entrada. Vale mientras la entrada del cambio original siga bajo `## [Unreleased]`; si ya salió en una versión, el CLI lo rechaza y `--clear` hace que el seguimiento escriba la suya. Si el seguimiento declara además una línea con `ospec record changelog`, esa línea sustituye el texto de la entrada original, con el id del cambio original al final, que no se repite si la línea ya termina con él. Un seguimiento completa un solo cambio, y no se encadenan: el seguimiento de un seguimiento nombra al cambio original. Si falta la sección o el fichero, los crea. Cerrar otra vez no duplica la línea.
2. **Propone la versión** (`release: per-change`): un minor si `[Unreleased]` tiene `Added` y un patch si no, con su tag y las notas de `[Unreleased]`. Nunca propone un major: el agente te pregunta si el cambio rompe la compatibilidad. **El CLI no toca versiones, tags ni releases**: el agente solo las crea con tu OK.
3. **Dice si los checks tienen que correr otra vez antes del push.** `ospec close` rechaza un árbol distinto del de la evidencia del último `ospec check`, así que el árbol que deja es ese más lo que escribe: el archivo del cambio y su línea del CHANGELOG. Lo dice en la clave `checks_cover` y con la línea `checks: <evidencia> covers this tree; skip them before the push while git rev-parse HEAD^{tree} prints <árbol>`. Antes del push, los checks corren otra vez solo si `close` no nombra una evidencia que cubra el árbol o si `git rev-parse HEAD^{tree}` no imprime ese árbol; si no, la PR cita esa evidencia. Cuando la cubre, `checks_cover.runs` da cada corrida de esa evidencia con los tests que contó, los que pasaron y los omitidos (`tests`, `tests_passed` y `tests_skipped`), las cifras que la PR o la sección de versión del changelog citan. Cualquier otra edición, también un commit de versión, cambia el árbol. Si un check no corrió en esa evidencia porque el diff no tocaba sus rutas, o si `close` termina un cierre anterior, imprime `checks: run them before the push: <motivo>`.
4. **Devuelve el mensaje de commit** que el cambio registró con `ospec record commit-message --change <id> --subject "<tipo>(<ámbito>): <resumen>" --body "<por qué y qué cambia>"`, en `commit_message` y en una línea `commit:`. El asunto es una sola línea Conventional Commits con un tipo entre `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` y `test`, que no tiene por qué coincidir con el kind del cambio; el ámbito y el `!` son opcionales, y el cuerpo también. El CLI rechaza un asunto sin esa forma y un mensaje que atribuya el trabajo a un modelo o una herramienta de IA, con la misma regla que el hook `commit-msg` ([Reglas](/handbook/proteccion/reglas.md)). Se registra con el cambio abierto: el último sustituye al anterior y `--clear` lo quita. `ospec auto` confirma el cambio con él.

Un ejemplo real está en [Un cambio de principio a fin](/handbook/empezar/primer-cambio.md#5-los-checks-y-el-cierre).

[Keep a Changelog]: https://keepachangelog.com/es-ES/1.1.0/

---

## Las claves de `delivery`

| Clave | Valores | Qué decide |
| --- | --- | --- |
| `branching` | `serial`, `parallel` | `serial`: una sola PR en curso cada vez. `parallel`: varias ramas a la vez, integrando la rama principal antes de cada merge. Sin declarar, lo decide el perfil de equipo; sin perfil, se recomienda `serial`. |
| `changelog` | Una ruta relativa, o `none` | Dónde escribe `ospec close` la línea de cada cambio. Sin declarar, no escribe nada y `ospec next` lo sugiere (`changelog-undeclared`). |
| `release` | `per-change`, `batched`, `none` | `per-change`: propone una versión por cambio. `batched`: las versiones se cortan cuando tú decides, agrupando cambios. `none`: sin versiones. |
| `integration_branch` | Un nombre de rama | La rama de desarrollo donde se integra cada cambio, si no es la principal (por ejemplo `dev`). |
| `production_branch` | Un nombre de rama | La rama de producción, si no es la rama por defecto del repositorio. Necesita `integration_branch`. |
| `language` | Una etiqueta de idioma: `es`, `en`, `fr`, `pt-BR` | El idioma en que se escribe el proyecto. Sin declarar, `ospec next` lo sugiere (`language-undeclared`). Ver [El idioma del proyecto](#el-idioma-del-proyecto). |
| `order` | Una ruta relativa a un fichero del proyecto | El fichero donde el proyecto escribió su orden de entrega, como `AGENTS.md`. Ver [Un orden de entrega escrito](#un-orden-de-entrega-escrito). |

Mientras falte una clave importante, `ospec next` lo sugiere sin bloquear (por ejemplo, `branching-undeclared` con la razón para usar `serial`), salvo que declares `order`. El agente te propone el valor y solo lo escribe con tu aprobación. `ospec team` muestra los valores efectivos y de dónde salen.

**ospec no lee git.** Las reglas de ramas que devuelven `ospec next` y `ospec close` son una guía para el agente, no una comprobación.

### Con una rama de desarrollo

```yaml
delivery:
  branching: serial
  integration_branch: dev
  production_branch: main
  changelog: CHANGELOG.md
  release: batched
```

```mermaid
flowchart LR
    W["Rama de trabajo"] e1@-->|"PR"| D["dev\n(integración)"]
    D e2@-->|"versión con tag"| M["main\n(producción)"]
    D -.->|"opcional"| R["release/x.y\n(preproducción)"]
    R -.-> M
    e1@{ animate: true }
    e2@{ animate: true }
```

- Las ramas de trabajo salen de `dev` y sus PR van a `dev`. La línea del CHANGELOG llega a `[Unreleased]` de `dev` con el merge.
- `main` solo recibe merges de `dev` o de una `release/x.y`, y cada uno es una versión con su tag.
- `release/x.y` es opcional: sale de `dev`, solo recibe arreglos, puede llevar versiones `x.y.z-rc.N`, se fusiona en `main` y de vuelta en `dev`, y después se borra.
- La versión se propone al pasar a producción, no en cada merge a `dev`. Por eso `release: per-change` se rechaza con una rama de integración.

### El idioma del proyecto

```yaml
delivery:
  language: es
```

Con `language` declarado, el agente escribe en ese idioma los mensajes de commit, los títulos y cuerpos de las PR, las entradas del CHANGELOG, la documentación y los comentarios de código. Da igual en qué idioma le hables: un equipo francés declara `fr` y un proyecto abierto en inglés declara `en`.

- **Qué conserva su idioma.** Una respuesta en un hilo usa el idioma del hilo. El texto que se añade a un fichero o a un árbol de documentación ya escrito en otro idioma sigue en ese: un fichero nunca mezcla dos.
- **Cómo se escriben la documentación y los comentarios.** Concisos y funcionales: lo que hace falta para usar o cambiar el código. No nombran la herramienta que los escribió ni los motivos que se dieron en la conversación.
- **El valor.** Una etiqueta de idioma, con escritura y región opcionales (`zh-Hant-TW`, `es-419`). Se acepta en mayúsculas o minúsculas y se guarda en su forma canónica. Un nombre como `Spanish` termina con `config-invalid`.
- **Dónde lo ve el agente.** `ospec next` devuelve la etiqueta en cada paso de un cambio abierto, y las reglas completas al declarar el plan y al cerrar. `ospec team` las muestra siempre.
- **Sin declarar.** Nada lo decide por ti. El agente te propone el idioma de los asuntos de los últimos commits, o el tuyo si el proyecto no tiene historial, y lo escribe solo con tu aprobación. Mientras tanto escribe en ese idioma.

Es una guía para el agente, no una comprobación: ospec no lee el texto que se escribe.

### Un orden de entrega escrito

```yaml
delivery:
  order: AGENTS.md
```

Si tu proyecto ya tiene escrito cómo llega un cambio de su rama al merge y a la versión, en `AGENTS.md`, `CONTRIBUTING.md` o donde sea, `order` le dice al agente dónde está. El agente lo sigue en lugar de preguntarte cada paso.

- **Qué te sigue preguntando.** Lo que el orden te reserva, y lo que no dice, como si no hubiera orden. Si tu orden dice que el agente fusiona con el CI en verde sin preguntar, no pregunta; si dice que el merge es tuyo, te lo pide. Los gates de IDD siguen parando igual.
- **Qué deja de proponer.** `ospec next` ya no devuelve la estrategia de entrega del perfil (`team.delivery_strategy`) ni sugiere las claves sin declarar (`branching-undeclared`, `changelog-undeclared`, `release-undeclared` y `language-undeclared`). Las reglas de la versión remiten al orden y conservan las de siempre para lo que el orden calla.
- **Si el orden contradice a `delivery`.** Gana `idd/config.yaml`: el agente lo sigue y te avisa de la contradicción. Con `release: none` no hay versión, diga lo que diga el orden.
- **Dónde lo ve el agente.** `ospec next` lo devuelve en `delivery.order` al declarar el plan y al cerrar, `ospec close` en su bloque `delivery` y `ospec team` en la línea `order`. Las skills `branch-pr`, `work-unit-commits` y `chained-pr` lo leen de `ospec team`.
- **Errores.** Es un solo fichero, con una ruta relativa dentro del proyecto. Una ruta absoluta o con `..`, un fichero que no existe, un directorio o un enlace que sale del proyecto terminan con `config-invalid`, como cualquier otra clave de `delivery`, y `ospec doctor` lo señala.

ospec no lee el contenido del fichero: lo lee el agente.

---

## Cambios en varios repositorios

`ospec` trabaja sobre un único repositorio. Un cambio que atraviesa varios es **un cambio IDD por repositorio**, cada uno cerrado con su propia evidencia.

- Mantén compatible un contrato compartido hasta que todos sus consumidores migren: primero amplía el proveedor, después migra los consumidores y elimina la forma antigua al final.
- En un monorepo cuyos servicios tienen sus manifiestos por debajo de la raíz, declara en `impact:` el `stack` y las rutas de contrato, datos y seguridad de cada servicio.

El modo SDD tiene además un atlas que coordina cambios entre repositorios: [Federación multi-repositorio](/handbook/sdd/federacion.md).

---

## El snapshot de avance

`ospec snapshot` exporta bajo demanda el avance del proyecto como JSON, para publicarlo en un panel o enseñárselo a un cliente. Ningún paso de IDD, ningún hook y ningún check lo ejecutan: publicarlo, por ejemplo desde tu CI, es cosa tuya.

```bash
ospec snapshot --out avance.json                       # v1: fases y estado
ospec snapshot --schema-version 4 --out avance.json    # v4: todo lo anterior y la documentación para el cliente
```

- **Las fases** salen de `docs/roadmap.md` (u otro fichero con `--roadmap`): cada fila de tabla cuya primera celda empieza por `<ID>. <título>`, como `P1b.1. Revocación de acceso`. Un cambio IDD o SDD pertenece a la fase si su id empieza por el de la fase sin puntos (`p1b1-revocacion`). La fase está `in-progress` con un cambio abierto, `done` si solo tiene cambios archivados y `pending` si no tiene ninguno.
- **v2** añade los tramos del roadmap (encabezados `##`) y los textos para el cliente de `docs/progress.md` (u otro fichero con `--progress`).
- **v3** añade la etapa de entrega de cada fase terminada: en pruebas, o en producción con su versión y su fecha, leídas del CHANGELOG.
- **v4** añade la documentación para el cliente (problema, objetivos, alcance, entregables) y las decisiones de los ADR aceptados o sustituidos.

Un roadmap ausente o inválido termina con código 1 y un mensaje con el fichero y la línea, sin escribir nada. Los esquemas están en [`schemas/progress-snapshot/`](https://github.com/snakeblack/ospec-workflow/tree/main/schemas/progress-snapshot).

---

## El contenido para los documentos del cliente

`ospec content` exporta bajo demanda las secciones de `docs/` que marques, y los ADR, como el JSON del contrato de contenido v1 que lee retama-docs para generar los PDF del cliente. Igual que el snapshot, ningún paso de IDD, ningún hook y ningún check la ejecutan.

```bash
ospec content --out contenido.json
```

- **Las secciones**: marca cada una con un comentario en la línea justo antes de su título. GitHub no lo muestra, y el identificador no depende del título ni del idioma:

  ```markdown
  <!-- ospec:section brief.problem -->
  ## Problema
  ```

  La sección llega hasta el siguiente título de su nivel o superior. Los textos escritos solo para el cliente van en `docs/client/`, con las mismas marcas. La foundation marca `brief.problem`, `brief.users`, `brief.goals`, `scope.actors`, `scope.capabilities`, `scope.journeys`, `scope.exclusions` y `glossary`.
- **Los ADR** aceptados o sustituidos salen enteros, sin marca, como `adr.0002`. Los propuestos, inferidos, rechazados u obsoletos no salen.
- **El Markdown** pasa a párrafos, listas de hasta 3 niveles, tablas de hasta 8 columnas, código, figuras y subsecciones, con negrita, cursiva, código y enlaces `https`. Un enlace relativo conserva su texto, sin el enlace. Una imagen sola en su párrafo es una figura si es un PNG o un JPEG del proyecto de 2 MiB como mucho y tiene texto alternativo.
- **Lo que el contrato no admite** (citas, HTML, tachado, notas al pie, listas de tareas, un elemento de lista con dos párrafos, más niveles o columnas de la cuenta) termina con código 1 y todos los fallos, hasta 50, con su fichero y su línea, sin escribir nada. Nada se recorta en silencio.
- **El idioma** sale de `delivery.language` en `idd/config.yaml`, que tiene que ser `es`.

El esquema está en [`schemas/content/v1.schema.json`](https://github.com/snakeblack/ospec-workflow/blob/main/schemas/content/v1.schema.json), copiado del de retama-docs.

---

## Fuentes

- [Contrato IDD](https://github.com/snakeblack/ospec-workflow/blob/main/openspec/specs/idd/spec.md): REQ-idd-023 (perfil de equipo, ramas y orden de entrega), REQ-idd-025 (CHANGELOG y versión al cerrar), REQ-idd-026 (snapshot) y REQ-idd-033 (contenido).
- [Documentación técnica](https://github.com/snakeblack/ospec-workflow/blob/main/docs/README.md): el formato completo del fichero de avance.
