---
sidebar:
  order: 2
---

# Ruteo de modelos

> **En pocas palabras:** cada agente de ospec pertenece a un tier (`cheap`, `default` o `premium`) según cuánto razonamiento necesita, o al tier `session`, que usa el modelo de tu sesión. ospec no trae nombres de modelo, salvo los alias de Claude: en el resto de herramientas eres tú quien asigna un modelo a cada tier, y un tier sin modelo usa el de tu sesión. En IDD casi todo lo hace el asistente principal con el modelo que tú elijas; los tiers solo afectan a los revisores, al worker que construye y, en SDD, a los agentes de fase.

---

## Los tiers

```mermaid
flowchart LR
    A["Agente"] e1@--> T{"Tier en models.yaml"}
    T e2@--> C["cheap\ntrabajo acotado\no mecánico"]
    T e3@--> D["default\ntrabajo frecuente\ncon razonamiento"]
    T e4@--> P["premium\ndecisiones poco\nfrecuentes y de alto impacto"]
    T e5@--> S["session\nlo que construiría\nla sesión principal"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
    e5@{ animate: true }
```

| Tier | Agentes | Claude | Otras herramientas |
| --- | --- | --- | --- |
| `cheap` | En SDD: `sdd-init`, `sdd-explore`, `sdd-tasks`, `sdd-archive`, `sdd-onboard` y el agente `handbook` | `haiku` | El modelo que asignes, o el de la sesión |
| `default` | En SDD: el orquestador, `sdd-spec`, `sdd-clarify`, `sdd-apply`, `sdd-reconcile` y `sdd-baseline` | `sonnet` | El modelo que asignes, o el de la sesión |
| `premium` | Los seis revisores (`review-change`, `review-trust`, `review-correction`, `review-runtime`, `review-evolution` y `review-efficiency`); en SDD, `sdd-propose`, `sdd-design`, `sdd-verify`, `sdd-workspace` y el agente `foundation` | `opus` | El modelo que asignes, o el de la sesión |
| `session` | `idd-worker`, que construye un cambio de IDD, e `idd-explorer`, que lee el código antes de abrirlo | El de la sesión, o el que asignes | El de la sesión, o el que asignes |

En Codex, cada tier lleva además su esfuerzo de razonamiento (`high` en `premium` y `default`, `low` en `cheap`); `session` no lleva ninguno.

### En IDD

IDD no tiene agentes de fase. El asistente principal, con el modelo de tu sesión, lleva el cambio y también ejecuta la skill `foundation`. Solo los revisores que delega usan su tier: `review-trust` y `review-correction`, ambos `premium`, porque la review es la última barrera antes de cerrar un cambio. En Claude corren con `opus`; en las demás herramientas, con el modelo que asignes a `premium`.

Los agentes `idd-worker`, que construye el cambio cuando el proyecto declara `delegation: auto`, e `idd-explorer`, que con esa misma clave lee el código antes de abrirlo, están en el tier `session`: parten del modelo de tu sesión en todas las herramientas, asignes lo que asignes a los otros tiers, y el worker sube con el riesgo del cambio, como cuenta la sección siguiente. Si quieres que trabajen con otro modelo, asígnaselo a ese tier (`--model session=<modelo>`). Dejarlo sin modelo es lo normal, así que el instalador no te lo pide.

### El asistente elige dentro de unos límites

En IDD, cada vez que ospec entrega trabajo al worker o a un revisor, le da unos límites: el tier mínimo y el esfuerzo más alto. El tier mínimo es el de `models.yaml`, y un cambio de riesgo `high` lo sube a `premium`; el esfuerzo nunca pasa de `xhigh`, y ningún agente se lanza con `max`.

| Riesgo del cambio | Tier mínimo | Esfuerzo más alto |
| --- | --- | --- |
| `passive` o `standard` | el del agente | `xhigh` |
| `high` | `premium` | `xhigh` |

Dentro de esos límites, tu asistente principal elige el modelo y el esfuerzo de cada agente según los factores de la tarea (tipo de tarea, riesgo, frontera de seguridad/contrato/datos, complejidad algorítmica, paridad multi-lenguaje y alcance, en `skills/idd/references/delegation.md`), también por debajo de los suyos, sin caer en un `inherit` ciego ni en alias genéricos, y te dice en una línea cuáles y por qué: un cambio de documentación no necesita el modelo más caro, y uno sutil sí. Donde tu herramienta deja fijar el modelo y el esfuerzo al lanzar un agente, como Claude Code y Antigravity (en modo inferido, donde `premium` omite `model:`), los aplica; donde no, el agente se lanza como está definido ([qué fija cada herramienta](https://github.com/snakeblack/ospec-workflow/blob/main/docs/target-capabilities.md)).

### Perfiles guardados por rol

Si prefieres fijar un suelo propio de modelo o esfuerzo para el explorador, el worker o los revisores, puedes guardar perfiles desde `npm run setup:tui` (**Perfiles de agentes**) o elegir uno al instalar con `--profile <nombre>`. El perfil `inferido` es el valor por defecto, existe siempre y deja que la sesión elija como arriba. Los perfiles se guardan en `~/.config/ospec/profiles.yaml` (`%APPDATA%\ospec\profiles.yaml` en Windows) sin tocar `models.yaml`; cada valor fijado actúa como suelo (hasta `xhigh`, nunca `max`), el instalador escribe en la definición del agente lo que tu herramienta admite (modelo, y esfuerzo en Claude, Codex, OpenCode y GitHub Copilot CLI), y `ospec doctor` muestra el perfil activo y avisa de cualquier límite del host (incluido que en Antigravity y Codex los campos estáticos de `--model` o `--profile` fijan techo además de suelo porque pisan los parámetros de lanzamiento).

---

## Asignar modelos

En Codex, OpenCode, Cursor, VS Code y GitHub Copilot asignas el modelo de cada tier al instalar, con el nombre que use tu herramienta:

```bash
npm run setup:codex -- --model premium=<modelo> --model default=<modelo> --model cheap=<modelo>
```

O con el instalador guiado (`npm run setup:tui`), que te pide el modelo de cada tier en pantalla. La asignación se guarda en tu configuración de usuario (`~/.config/ospec/models.yaml`, o `%APPDATA%\ospec\models.yaml` en Windows) y también puede sustituir un alias de Claude. Un tier sin modelo no fija ninguno, así que el agente hereda el modelo de la sesión.

Un nombre que tu herramienta no conoce nunca bloquea la instalación: el agente usa el modelo de tu sesión. En Antigravity se escribe cualquier alias de tier, también uno que ospec aún no conoce, y un identificador concreto de modelo se omite, porque Antigravity descarta el agente que lo lleva; el instalador te avisa de los dos con el arreglo, y su resumen muestra como `heredado` el tier que no lleva modelo. En OpenCode, el instalador consulta `opencode models --standalone`, que no cambia tu configuración ni deja procesos (solo escribe los datos propios de OpenCode), y omite, con un aviso, el modelo que no aparece mientras la lista trae otros de su proveedor. La lista solo trae los proveedores que tienes configurados, así que un modelo de otro proveedor, como antes de `opencode auth login`, se escribe tal cual.

Cuando tu herramienta retira un modelo, `ospec doctor` te lo dice con el arreglo, por ejemplo `npm run setup:opencode -- --model premium=<nuevo>`. Lo comprueba en OpenCode, con la lista de `opencode models --standalone`, y en Antigravity, con sus alias conocidos; de un modelo cuyo proveedor no aparece en la lista de OpenCode solo informa, y te dice que lo configures o inicies sesión. El resto de herramientas no listan sus modelos, así que ahí solo informa.

Si usas ospec en varias herramientas con versiones distintas, una versión anterior que lee en tu mapa un valor de Antigravity fuera de `pro`, `inherit`, `flash` y `flash_lite` ignora el fichero entero y no lo escribe. Actualiza ospec en todas, o quita ese tier con `--model <tier>=`.

La disponibilidad de cada modelo y la autenticación dependen de tu herramienta, no de ospec.

---

## Fuentes

- [`models.yaml`](https://github.com/snakeblack/ospec-workflow/blob/main/models.yaml): el tier de cada agente y lo que lleva cada tier.
- [Ruteo de modelos en detalle](https://github.com/snakeblack/ospec-workflow/blob/main/docs/model-routing.md): el formato por herramienta.
