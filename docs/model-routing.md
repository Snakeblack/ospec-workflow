# Model Routing

ospec no elige modelos por ti. Cada agente pertenece a un **tier** (`premium`,
`default`, `cheap` o `session`). Tú decides qué modelo usa cada tier en cada
host. En las definiciones nativas, un tier sin modelo hereda el de la sesión.
El [plugin de Codex](codex/README.md#elección-y-ejecución-de-roles) elige por tarea.

## Qué viene con ospec (`models.yaml`)

`models.yaml` contiene solo lo que no caduca:

1. `agents`: a qué tier pertenece cada agente. Es la única decisión por agente, y
   un agente sin entrada cae en el tier de `_default`.
2. `tiers`: por tier, los alias estables que resuelve cada host —Claude
   (`opus`, `sonnet`, `haiku`) y Antigravity (`inherit` en `premium` y
   `default` para no pisar `invoke_subagent.Model` en modo inferido, y `flash`
   en `cheap`)— junto al `model_reasoning_effort` y el `model_verbosity` de
   Codex.

El tier `session` es para el trabajo que la sesión principal entrega a un agente
(hoy, `idd-worker`, que construye un cambio de IDD, e `idd-explorer`, que lee
el código antes de abrirlo). No trae alias en ningún
host ni effort de Codex. Permite que la sesión elija el modelo al lanzar
el agente cuando el host lo admite.

No trae nombres de modelo de Codex, OpenCode, Cursor, VS Code ni GitHub Copilot,
porque caducan y dependen de los proveedores de cada usuario. El validador solo
exige el roster SDD completo, tiers conocidos y ausencia de agentes `sdd-*`
inesperados.

## Tus modelos por tier

Asigna un modelo a cada tier al instalar:

```bash
npm run setup:codex -- --native --model premium=gpt-6.1-sol --model cheap=gpt-6-luna
npm run setup:opencode -- --model default=zai-coding-plan/glm-5.3
npm run setup:tui    # un campo por tier en el instalador guiado
```

- El modelo se escribe tal como lo nombra el host: texto libre de una línea, de
  hasta 200 caracteres. ospec no lo compara con ningún catálogo propio, y un
  nombre que el host no conoce nunca bloquea la instalación.
- `--model <tier>=` (vacío) quita el modelo de ese tier.
- `--model session=<modelo>` da un modelo propio al tier `session`. Sin él
  hereda, que es su estado normal: el instalador no lo cuenta entre los tiers
  por asignar.
- Con `--dry-run`, los flags valen solo para esa ejecución y no se guardan.
- En Claude, `--model` sustituye el alias del tier (por ejemplo,
  `--model premium=fable`). Sin asignación, Claude usa los alias de `models.yaml`.
- En OpenCode, el instalador consulta `opencode models --standalone`, que no
  cambia la configuración del host ni deja procesos; solo escribe los datos
  propios de OpenCode. La lista solo trae los proveedores que tienes
  configurados (antes de `opencode auth login`, solo los modelos gratuitos de
  `opencode/*`), así que juzga un modelo solo cuando la lista trae otros de su
  proveedor, la parte antes de la primera `/`: si no aparece, no se escribe,
  sus agentes usan el modelo de la sesión y el instalador lo avisa con el
  arreglo. Un modelo de un proveedor que la lista no trae se escribe tal cual.
  La variante tras `#` no cuenta, porque la lista no la trae. Solo cuenta como
  modelo una línea `<proveedor>/<modelo>` sin espacios; si no puede
  consultarla o no sale ninguna, escribe cada nombre tal cual.
- En Antigravity, `--model` guarda el alias en minúsculas. Se escribe si tiene
  forma de alias (letras y `_`), también uno que ospec aún no conoce, así que un
  tier nuevo del host se asigna sin esperar a una versión de ospec; el
  instalador avisa de que Antigravity puede no resolverlo. Un ID concreto, como
  `gemini-4-neon-high`, o un valor sin forma de alias, como `flash-lite`, no se
  escribe, porque el cargador de Antigravity descarta el agente que lo lleva:
  el agente usa el modelo de la sesión, el resumen muestra ese tier como
  `heredado` y el instalador lo avisa con el arreglo. Sin asignación, usa los
  alias de `models.yaml` (`inherit` en `premium`/`default` y `flash` en
  `cheap`), y `inherit` omite `model:` en el frontmatter para que la sesión
  pueda fijar `Model` al lanzar. En Antigravity y Codex nativo (`staticOverridesLaunch`),
  fijar `--model` o `--profile` escribe campos estáticos que pisan los
  parámetros de lanzamiento y fijan techo además de suelo; el instalador y
  `ospec doctor` (`subject: precedence`) avisan de ello.

La asignación se guarda fuera de cualquier proyecto, porque los agentes se
instalan por usuario:

| Sistema | Fichero |
| --- | --- |
| Linux y macOS | `$XDG_CONFIG_HOME/ospec/models.yaml`, o `~/.config/ospec/models.yaml` |
| Windows | `%APPDATA%\ospec\models.yaml` |

```yaml
codex:
  premium: "gpt-6.1-sol"
  cheap: "gpt-6-luna"
opencode:
  default: "zai-coding-plan/glm-5.3"
```

Al terminar, el resumen del instalador muestra el modelo que escribe en cada
tier y cómo asignar los que heredan. Si el fichero no se puede leer o nombra un host o un tier
desconocido, el instalador avisa, lo ignora (los agentes heredan) y no lo
sobrescribe: corrígelo o bórralo antes de volver a usar `--model`.

Una versión anterior de ospec solo admite `pro`, `inherit`, `flash` y
`flash_lite` en Antigravity: si lee otro valor de Antigravity, ignora el fichero
entero, también lo asignado a los demás hosts, y se niega a escribirlo. Pasa
cuando conviven instalaciones de versiones distintas en varios hosts. Actualiza
ospec en todos los hosts, o quita ese tier con `--model <tier>=`.

## Modelos que el host ya no tiene

`ospec doctor` revisa, en la comprobación `models` de cada host, los modelos
que le asignaste. En OpenCode ejecuta `opencode models --standalone` y avisa de
cada modelo que ya no aparece mientras la lista trae otros de su proveedor; de
un modelo cuyo proveedor no aparece da solo información, con la acción de
configurarlo o iniciar sesión (`opencode auth login`). En Antigravity avisa de
cada nombre fuera de sus alias conocidos. El aviso trae el arreglo, por ejemplo
`npm run setup:opencode -- --model premium=<nuevo>`. Los demás hosts no listan
sus modelos desde su CLI, así que ahí el resultado es solo informativo. Lo que
acepta cada host, alias, niveles de effort y la orden que lista sus modelos,
vive en `scripts/lib/model-vocabulary.js`, una entrada por host; la
[matriz de capacidades](target-capabilities.md#9-vocabulario-de-modelos-por-target-e1156)
da el caso de cada uno.

## Cómo se resuelve el modelo de un agente

`scripts/lib/model-resolver.js` busca el tier del agente y aplica, por orden:

1. el modelo que asignaste a ese tier en ese host, con el effort del tier en
   Codex si el tier lo trae; en Antigravity, `inherit` o un valor sin forma de
   alias omiten `model`;
2. el alias del tier en Claude o Antigravity (salvo `inherit`, que omite `model`);
3. nada: el generador no escribe `model` y el agente hereda el modelo de la sesión.

Un build normal (`npm run build:*`, `dist/`, la CI o el marketplace publicado)
nunca lee tu asignación, así que solo lleva los alias estables de Claude y
Antigravity. Solo los instaladores la pasan al generador.

## Formato por host

- **`claude`**: el alias como escalar en el frontmatter (`model: opus`).
- **`codex` nativo**: `model`, `model_reasoning_effort` y `model_verbosity` en el TOML del
  agente. Sin modelo asignado no se escribe ninguno de los tres, y el tier
  `session` escribe solo `model`.
- **`opencode`**: el slug `provider/model` que escribiste, como escalar.
- **`cursor`**: el modelo como escalar. Sin él, Cursor aplica su `inherit` por
  defecto.
- **`vscode`** y **`github-copilot`**: el nombre tal como lo muestra el selector de
  modelos (`"gpt-6 Sol (copilot)"`); en `github-copilot`, los perfiles con
  effort escriben además `reasoning-effort` en el frontmatter del agente.
- **`antigravity`**: alias de tier como escalar (`pro`, `flash`, `flash_lite` u
  otro con forma de alias); por defecto `premium` y `default` son `inherit`
  (omiten `model:` para respetar `invoke_subagent.Model`) y `cheap` es `flash`.
  Un ID concreto también omite `model` para heredar el de la sesión.

## Perfil de ejecución en IDD

En IDD, `models.yaml` es el suelo: el CLI calcula en cada encargo los límites
con los que se lanza el agente, y la sesión principal elige dentro de ellos el
modelo y el effort según la tarea (REQ-idd-036,
[ADR 0018](architecture/decisions/0018-la-sesion-elige-modelo-y-esfuerzo-dentro-de-limites.md),
que enmienda el
[ADR 0016](architecture/decisions/0016-perfil-de-ejecucion-calculado-por-el-cli.md)).
Lo reciben el worker, en el bloque `delegation` de `ospec next`, y
`review-trust` y `review-correction`, en la petición de `ospec review start` y
`ospec review correct`. La tabla vive en `internal/iddsession/catalog.json`
(`execution_profile`):

| Riesgo | Tier mínimo (`tier`) | Effort máximo (`effort_cap`) |
| --- | --- | --- |
| `passive` | el suelo | `xhigh` |
| `standard` | el suelo | `xhigh` |
| `high` | `premium` | `xhigh` |

- Los tiers se ordenan `session`, `cheap`, `default` y `premium`, de menor a
  mayor, y el perfil nunca queda por debajo del suelo: el worker (`session`)
  pasa a `premium` con riesgo `high`, y los revisores ya están en `premium`.
- El effort usa la escala neutra `low`, `medium`, `high` y `xhigh`, que es
  también el tope de todo perfil: ningún perfil llega a `max`, el nivel más
  caro y lento de cada host.
- El tamaño del cambio no cambia los límites: un cambio grande, con más de 10
  ficheros entre los del plan y los del diff o más de 400 líneas añadidas y
  borradas en el diff, solo lo dice en `reason`. La sesión conoce la tarea y
  el CLI solo su tamaño, y un cambio grande y mecánico pide menos que uno
  pequeño y sutil.
- La sesión elige el modelo del tier mínimo o uno mayor, y el effort que pide
  la tarea hasta `xhigh`, también por debajo del suyo. Al lanzar el agente
  dice al usuario en una línea el modelo, el effort y por qué.
- Donde el host fija el modelo y el effort al lanzar un agente, la sesión los
  pasa; donde no, el agente se lanza como está definido. La
  [matriz de capacidades](target-capabilities.md) dice qué fija cada target.
- `ospec auto start --effort` es la elección del usuario para la sesión
  headless y el tope no la limita.
- Las fases de SDD siguen con su tier de `models.yaml`.

En el **Marketplace de Codex**, la sesión consulta `bin/ospec-agent --models`
antes de elegir para cada rol. La lista procede de `codex debug models` y
ofrece solo modelos visibles con sus esfuerzos compatibles. El lanzador
vuelve a consultar la lista y bloquea la ejecución si falla la consulta o
la pareja elegida ya no figura en ella. Si el modelo guardado desapareció,
la sesión puede justificar una subida para la tarea con `--upgrade-from`
y el nombre guardado, respetando los mínimos y sin editar el perfil.
Si no puede justificarla, debe detener el lanzamiento.

## Perfiles guardados por rol (`profiles.yaml`, E1.171)

Además del mapa de tiers (`models.yaml`), puedes guardar perfiles propios por
rol desde la TUI (`npm run setup:tui` → **Perfiles de agentes**) o activarlos al
instalar con `--profile <nombre>` ([ADR 0019](architecture/decisions/0019-perfiles-de-agentes-guardados.md),
que enmienda el
[ADR 0018](architecture/decisions/0018-la-sesion-elige-modelo-y-esfuerzo-dentro-de-limites.md)):

```bash
npm run setup:claude -- --profile rapido
npm run setup:codex -- --profile inferido
```

- **Fichero:** `$XDG_CONFIG_HOME/ospec/profiles.yaml` o
  `~/.config/ospec/profiles.yaml` en Linux/macOS y
  `%APPDATA%\ospec\profiles.yaml` en Windows. No toca `models.yaml`, así que una
  versión anterior de ospec sigue leyendo el mapa de tiers sin error.
- **Perfil reservado `inferido`:** existe siempre, es el valor por defecto y no
  se edita ni se borra. Con él, o sin fichero, rige el modo inferido de E1.170.
- **Nombres:** `kebab-case` en minúsculas de 1 a 32 caracteres (`a-z`, `0-9`,
  `-`), únicos.
- **Roles y suelos:** cada perfil configura `explorer` (`idd-explorer`),
  `worker` (`idd-worker`) y `reviewers` (los seis revisores), cada uno con
  `model` (texto libre de 1 a 200 caracteres, sin lista cerrada) y `effort`
  (`low`, `medium`, `high` o `xhigh`, nunca `max`), o los deja inferidos. Todo
  valor fijado actúa como **suelo**: en tiempo de ejecución `ospec next` y
  `ospec review` devuelven `saved_profile`, `model` y `effort_floor` junto al
  `tier` mínimo por riesgo y al tope `effort_cap: xhigh`, para que la sesión
  escale si la tarea lo pide.
- **Definición del agente por host:** al instalar, el generador escribe el
  modelo del perfil (salvo un modelo no listado en OpenCode o sin forma de alias
  en Antigravity, que se omite con aviso y hereda) y el campo nativo de effort
  que declara `scripts/lib/model-vocabulary.js` (`effort` en Claude,
  `model_reasoning_effort` en Codex, `variant` en OpenCode, `reasoning-effort`
  en GitHub Copilot CLI). En VS Code, Cursor y Antigravity no hay campo de
  effort en la definición del agente: el effort hereda el del host y tanto el
  instalador como `ospec doctor` lo avisan. En Antigravity y Codex nativo
  (`staticOverridesLaunch`), los campos estáticos escritos por `--model` o
  `--profile` pisan los parámetros de lanzamiento y fijan techo además de
  suelo; el instalador y `ospec doctor` (`subject: precedence`) avisan de ese
  límite. Cambiar de perfil en hosts que no fijan parámetros al lanzar pide
  reinstalar.
- **Diagnóstico:** `ospec doctor` muestra el perfil activo en `runtime/profile`
  y revisa sus modelos y soporte de effort por host.

## Perfiles locales heredados

Para usar el repositorio directamente en VS Code, sin generar, siguen disponibles
los perfiles opcionales de `profiles/models/` (`default`, `cheap` y `premium`).
El generador no los lee.
