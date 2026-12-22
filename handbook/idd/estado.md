---
sidebar:
  order: 7
---

# El estado en disco

> **En pocas palabras:** Las ventanas de chat de los asistentes de IA son temporales y se borran. En `ospec-workflow`, **el chat nunca es la fuente de la verdad**. En el flujo por defecto, IDD, el estado de cada cambio vive en `idd/<cambio>/`: `state.yaml` lo escribe solo el CLI `ospec` y `change.md` guarda el plan y las decisiones. Al cerrar el cambio con `ospec close`, su carpeta pasa a `idd/archive/`.

---

## Dónde vive el estado de un cambio IDD

```text
idd/
├── config.yaml                 # Configuración IDD: checks, strict_tdd, delegation, team, delivery, impact, contracts, mode
├── facts.yaml                  # Índice de respuestas archivadas, cuando las hay
├── <cambio>/                   # Cambio abierto
│   ├── state.yaml              # Estado del CLI: intención, señales, obligaciones, gates y evidencia
│   └── change.md               # Plan y decisiones vivas (solo si el cambio tiene living-doc)
└── archive/
    └── AAAA-MM-DD-<cambio>/    # Cambio cerrado con `ospec close` o abandonado con `ospec abandon`, con los ficheros que tenía
```

```mermaid
flowchart LR
    A["Chat del agente
(temporal, no es fuente)"] -->|"ospec record / run / check"| B["idd/cambio/state.yaml
(solo lo escribe el CLI)"]
    B --> C["idd/cambio/change.md
(plan y decisiones)"]
    B -->|"ospec close"| D["idd/archive/AAAA-MM-DD-cambio/"]
```

---

## state.yaml: solo lo escribe el CLI

- Es JSON válido (YAML 1.2) con `schema: idd-state/v1`. El modelo no lo edita nunca.
- Guarda `change`, `mode`, `status` (`open`, `closed` o `abandoned`), `intent` (tipo, resumen y criterio de aceptación), `facts` (preguntas abiertas), `assumptions`, `signals`, `obligations`, `gates`, `evidence` y, cuando aplica, `base`, `plan`, `runs`, `reviews`, `advisory_corrections` (la corrección de avisos de una revisión aprobada), `impacts` y `closed_at`.
- `base` es el commit `HEAD` en el momento de abrir el cambio. Si se integró otro cambio después de abrirlo, [mover la base](/handbook/idd/flujo-idd.md#cuando-otro-cambio-entra-detrás-de-la-apertura) con `ospec record base` requiere tu respuesta al gate `base-moved`.
- Cada escritura va bajo un lock y reemplaza el fichero de forma atómica. Un `record` repetido que no cambia nada deja el fichero byte a byte igual.
- Si una escritura se interrumpe, el último estado válido sigue legible. Si solo queda `state.yaml.bak`, `ospec doctor` lo señala y recomienda `ospec status`.
- La evidencia no se escribe a mano: `ospec record` no acepta evidencia, y solo los comandos que observan una ejecución (`ospec run`, `ospec check`, `ospec review`) la registran.

## Pausar y retomar un cambio

Para dejar un cambio interactivo a la espera, pide al agente que lo pause. Puedes consultar el motivo en otra sesión y seguir cuando tengas la respuesta.

```sh
ospec pause --change precio-negativo --reason "Esperando la regla de redondeo"
ospec status
ospec next --change precio-negativo
```

El cambio sigue abierto con `pause_reason`. Puedes ejecutar comprobaciones manuales sin levantar la pausa. Cuando quieras continuar, usa `ospec resume --change precio-negativo` y consulta de nuevo `ospec next --change precio-negativo`. Reanudar conserva las obligaciones y las decisiones pendientes.

Si lo que se interrumpió fue una cola, consulta `ospec auto status` y sigue las indicaciones de [ejecución automática](/handbook/idd/flujo-idd.md#varios-cambios-seguidos-ospec-auto). El comando para continuar la cola es `ospec auto resume`.

## change.md: plan, decisiones y palabras del usuario

- Tiene cinco secciones en orden: `Intent and acceptance`, `Request and answers`, `Plan`, `Decisions` y `Evidence`.
- El modelo escribe `Intent and acceptance`, `Plan` y `Decisions`. El CLI escribe el plan y las decisiones declarados entre sus marcadores, y reescribe él solo `Request and answers` y `Evidence`, cada una entre sus marcadores (`<!-- ospec:log:start -->` y `<!-- ospec:evidence:start -->`, con su `end`).
- `Request and answers` guarda tus palabras literales: la petición (`--request`) y cada respuesta tuya que guarda `state.yaml`, la de cada gate y la de cada retracción con `--answer`. Cada respuesta va numerada, con el gate, la fuente y la fecha (`Answer 2 — open-facts, user, 2026-11-17T…`), y su texto va citado línea a línea con `> `. El número sigue el orden de las respuestas y nunca cambia, así que un encargo puede citar «`change.md`, answer 2» en vez de resumirla. Una respuesta guardada antes de que el CLI registrara la fecha dice `no date`.
- Un `change.md` de un cambio abierto antes de esa sección la recibe delante de `Plan` en la siguiente escritura del estado.
- Solo existe cuando la obligación `living-doc` está activa. Un cambio trivial, cuya única obligación es `checks-pass`, no tiene `change.md`.
- La obligación `living-doc` se satisface al cerrar, y solo si `Plan` y `Decisions` no están vacíos.
- Una decisión de desarrollo se queda en `change.md`. Nunca se convierte en ADR.

## idd/config.yaml: configuración, no estado

- Claves permitidas: `mode`, `strict_tdd`, `delegation`, `team`, `delivery`, `checks`, `impact` y `contracts`. Cualquier otra clave se rechaza con `config-invalid`. Qué decide cada una: [El ciclo de un cambio](/handbook/idd/flujo-idd.md#la-configuración-iddconfigyaml).
- Toda orden que escribe un cambio (`record`, `signals`, `check`, `run`, `review`, `abandon` y `close`) lee y valida este fichero antes de escribir, también el fichero que nombra `delivery.order`. Si no es válido, o es un fichero que no se puede leer (sin permiso de lectura, o un directorio en su lugar, con el mensaje `idd/config.yaml cannot be read (<código>)`), responde `config-invalid` antes que cualquier otra negativa del cambio y no escribe nada: `state.yaml` y `change.md` quedan igual byte a byte, y ningún cambio se crea ni se archiva. Así, `ok: false` siempre significa que el estado no cambió. Solo el `close` que reanuda un cambio ya cerrado sigue adelante sin leerlo.
- Es un fichero más del proyecto: entra en el diff del cambio, en la huella del árbol de cada ejecución y en lo que congela la revisión. De `idd/` solo queda fuera lo que escribe ospec, que son el directorio de cada cambio y `idd/archive/`.
- Es opcional, pero sin al menos un `checks:` ningún cambio IDD puede cerrarse. `ospec next` propone el paso `configure-checks` y el agente pide aprobación antes de escribir el comando. Ni `record`, `next`, `check` ni `doctor` crean este fichero.
- El mínimo para que un cambio pueda cerrar:

```yaml
checks:
  test: npm test
```

## Respuestas reutilizables en idd/facts.yaml

Al cerrar una `feature`, el CLI guarda las respuestas identificables de `open-facts` con fuente `user` o `user-dialog`. Para varias preguntas, cada línea debe decir `pregunta exacta → respuesta`. Las respuestas de alcance, delegadas, sin verificar o sin componente asociado quedan en el cambio.

El índice `idd-facts/v1` conserva la categoría, la pregunta, la respuesta, la fuente, el cambio, la fecha de cierre, la posición del gate y los componentes que el mapa v2 asigna al plan y al diff. Versiona el fichero junto al archivo del cambio. El CLI comprueba el origen en el estado archivado antes de ofrecer una cita. Si el índice está dañado, recupéralo de Git.

Para retirar un hecho, usa `ospec facts retire <id> --reason "<motivo>"` con el identificador sin el prefijo `fact:`. El índice conserva la entrada, la fecha y el motivo. El retiro deja intacto el cambio original.

## Conocimiento del proyecto fuera de idd/

- `idd/` guarda la configuración, el estado de los cambios y el índice de sus respuestas. Las especificaciones canónicas y los documentos de arquitectura viven fuera.
- Las decisiones de arquitectura viven como ADR en `docs/architecture/decisions/`. Si un cambio enmienda o sustituye uno, se escribe un ADR nuevo con la plantilla de la skill `foundation`; un ADR aceptado no se reescribe. Cómo los usa IDD: [Foundation](/handbook/idd/foundation.md).
- Los documentos de contrato se declaran en `contracts:` de `idd/config.yaml`.
- Al cerrar, `ospec close` devuelve `records` con el conocimiento del cambio para una memoria entre sesiones, si el agente tiene una. El CLI no lee ni escribe esa memoria.

## Recuperación y cierre

- Si se pierde el chat, no se pierde el estado. En una sesión nueva, `ospec next --change <id>` lee el disco y devuelve el siguiente paso. Es de solo lectura.
- `ospec close` es transaccional. Si falta evidencia, rechaza el cierre y deja el cambio abierto donde estaba. Si el movimiento a `idd/archive/` se interrumpe, volver a ejecutarlo lo termina.
- Un cambio que no se va a entregar se archiva con `ospec abandon` y tu respuesta, como `abandoned` y sin evidencia ([Cuando un cambio ya no se va a entregar](/handbook/idd/flujo-idd.md#cuando-un-cambio-ya-no-se-va-a-entregar)). Si ese movimiento se interrumpe, `ospec abandon --change <id>` lo termina.
- `idd/` se versiona con el resto del repositorio. La confirmación y los commits los decide el usuario.

## Por qué el estado vive en disco

- **Resistente a cierres:** un editor cerrado, una batería agotada o un cambio de equipo no borran el estado de un cambio.
- **Historial de Git:** el plan, las decisiones y el archivo quedan en el historial del repositorio cuando el usuario confirma los commits.
- **Auditoría:** un cambio cerrado queda en `idd/archive/` para consulta futura.

---

## Modo SDD (opcional)

El modo SDD guarda sus cambios, specs y configuración en `openspec/`, con otra estructura y otro ciclo de fases. Esa estructura es exclusiva del modo SDD, que solo entra con un comando `/sdd-*` o una petición explícita. Se describe en [Persistencia en modo SDD (openspec)](/handbook/sdd/persistencia-openspec.md). IDD no lee ni escribe nada bajo `openspec/`.
