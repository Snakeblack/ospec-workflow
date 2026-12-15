---
sidebar:
  order: 5
---

# Revisión en IDD

> **En pocas palabras:** IDD no pasa cada cambio por un revisor. Solo hay una revisión automática, la **revisión de confianza**, y aparece únicamente cuando el cambio toca una frontera de seguridad (autenticación, permisos, secretos o credenciales). La hace un agente independiente de solo lectura, admite una corrección acotada y tiene un máximo de revisiones por cambio. El resto de la calidad la garantiza la evidencia (tests, checks, contraprueba, fitness checks de los ADR), y la revisión de tu PR sigue siendo cosa tuya o de tu equipo.

---

## Qué se revisa y qué no

| Lo que hay | Cuándo | Quién |
| --- | --- | --- |
| **Revisión de confianza** (`trust-review`) | El cambio toca una frontera de seguridad (señal `security-boundary`) | `review-trust`, un agente de solo lectura |
| **Validación de la corrección** | La revisión encontró un `BLOCKER` o un `CRITICAL` y el agente lo corrigió, o quedó aprobada con avisos y el agente los arregló después | `review-correction`, de solo lectura |
| **Evidencia** | Siempre | El CLI: tests, checks, contraprueba y fitness checks de los ADR ([Evidencia y tests](/handbook/idd/evidencia.md)) |
| **Revisión de la PR** | Cuando abres la PR | Tú o tu equipo; ospec no la sustituye |

**Lo que IDD no hace:** no revisa por defecto el rendimiento, la mantenibilidad ni la fiabilidad en tiempo de ejecución. Esa revisión de cuatro dimensiones (confianza, runtime, evolución y eficiencia, la «4R») es la puerta de calidad del [modo SDD](/handbook/sdd/ciclo-y-rutas.md). Un cambio solo de documentación cierra sin revisión.

---

## Cómo funciona la revisión de confianza

```mermaid
flowchart TD
    S["ospec review start\ncongela el candidato"] e1@--> R["review-trust\nrevisa (solo lectura)"]
    R e2@--> REC["ospec review record\nregistra los hallazgos"]
    REC e3@-->|"sin BLOCKER ni CRITICAL"| OK["Aprobada"]
    REC e4@-->|"con BLOCKER o CRITICAL"| C["El agente corrige\nospec review correct"]
    C e5@--> V["review-correction\nvalida esos hallazgos"]
    V e6@-->|"pasa"| OK
    V -->|"falla"| END["La revisión termina;\nla siguiente hereda los hallazgos"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
    e5@{ animate: true }
    e6@{ animate: true }
    classDef ok fill:#e0f5e4,stroke:#2a7,color:#143
    class OK ok
```

1. **`ospec review start`** congela el candidato: las rutas que el diff cambia frente a la base del cambio, con un resumen de su contenido. Devuelve la petición para el revisor.
2. **`review-trust`** la revisa sin poder editar nada. Su resultado tiene que citar `ruta:línea` de **cada** ruta del candidato, y cada hallazgo grave, el lugar exacto. Un resultado que no cumple el formato se rechaza sin registrar nada.
3. **`ospec review record`** registra los hallazgos y los congela. Sin `BLOCKER` ni `CRITICAL`, la revisión queda aprobada.
4. **Si hay hallazgos graves, se permite una corrección.** `ospec review correct` solo la acepta dentro de las rutas congeladas y de un presupuesto de líneas: la mitad de las líneas cambiadas, con un máximo de 200.
5. **`review-correction`** comprueba solo esos hallazgos congelados, sin buscar problemas nuevos, y `ospec review validate` aplica su veredicto. Si la validación falla, esa revisión termina.

### Arreglar los avisos de una revisión aprobada

Una revisión aprobada puede dejar avisos (`WARNING`) y sugerencias (`SUGGESTION`), que no bloquean. Si el agente los arregla después, el código revisado cambia y la aprobación deja de valer. Para eso no hace falta otra revisión entera: la revisión aprobada gasta en ellos su corrección.

1. **`ospec review correct`** registra el arreglo con las mismas reglas que la corrección de un hallazgo grave: dentro de las rutas congeladas y del presupuesto de líneas. Por defecto nombra todos los avisos; `--finding <id>`, que se puede repetir, nombra solo los que el arreglo resuelve.
2. **`review-correction`** recibe esos avisos con su criterio de aceptación y comprueba cada uno, y que el arreglo no rompe nada.
3. **`ospec review validate`** aplica el veredicto. Si todos los avisos nombrados quedan resueltos y no hay regresión, `trust-review` vuelve a estar satisfecha, ahora para el árbol corregido, y no cuenta como revisión. Si no, queda pendiente y hace falta una revisión sucesora.

Esta vía no existe si la revisión no dejó avisos o si ya gastó su corrección en un hallazgo grave.

---

## Límites

- **Una corrección por revisión**, sea de hallazgos graves o de avisos. Una corrección de hallazgos graves que no cabe (demasiadas líneas o rutas fuera del candidato) cierra la revisión y abre la siguiente, que hereda los hallazgos bloqueantes. Un arreglo de avisos que no cabe pide también la revisión siguiente.
- **Tres revisiones por cambio como máximo.** Cuando se agotan, `ospec check` abre el gate `review-limit`, y solo tu respuesta autoriza una más. Una revisión nueva exige que el código revisado haya cambiado. La corrección de avisos no gasta ninguna, y mientras la última revisión pueda usarla el gate no se abre.
- **Una aprobación vale para su candidato**, o para el árbol corregido si la corrección de avisos pasó. Si las rutas revisadas cambian después, `trust-review` vuelve a pendiente. Si vuelven al contenido aprobado, se satisface otra vez sin revisar de nuevo.

---

## ¿Cómo se sabe que revisó un agente independiente?

El agente principal pasa al CLI el resultado del revisor. El CLI comprueba lo que el resultado cita, pero no puede ver quién lo escribió, y lo registra como `attestation: relayed`. Cuando el hook `SubagentStop` de la herramienta deja un recibo del subagente `review-trust` en `.ospec/review-receipts/`, el CLI compara el resultado con ese recibo: si no coincide, lo rechaza; si coincide, lo registra como `attestation: subagent-stop`. `ospec close` muestra la atestación de cada revisión. El recibo es un indicio, no una prueba: el hook impide editarlo con las herramientas de escritura, pero un comando de shell todavía podría escribirlo.

---

## Ejemplos con forma de secreto

`state.yaml` guarda lo que escriben los revisores, y el pre-commit bloquea una línea con forma de secreto. Por eso, después de comprobar el recibo, el CLI censura el texto que guarda: el resumen y el criterio de aceptación de cada hallazgo, y la evidencia de regresión y los seguimientos de una validación. Solo toca un texto cuya línea bloquearía el pre-commit, y lo hace en el tramo mínimo: un token, la contraseña de una URL o un valor asignado pasan a ser `[REDACTED:<tipo>]`, y una asignación a un nombre de credencial pierde también el nombre, porque bajo un nombre de contraseña cualquier valor bloquea. Si la línea aún bloquearía, o el texto ya no cabe en su límite, el texto entero pasa a ser el marcador. La revisión nunca se rechaza por esto: `ospec review record` y `ospec review validate` avisan de cada texto censurado con el hallazgo o la posición y el tipo, nunca el valor. Dos hallazgos que solo se distinguían por el valor censurado quedan iguales y se rechazan como duplicados: el revisor tiene que reformularlos.

---

## El tamaño del cambio

Un diff enorme no se puede revisar bien. El presupuesto de revisión es de **400 líneas cambiadas** (añadidas más borradas) con cualquier estrategia de entrega. El perfil de equipo decide qué hacer si se supera: `solo` usa `single-pr`, `small` pregunta según el riesgo (`ask-on-risk`) y `multi-team` encadena PRs (`auto-chain`). La skill `chained-pr` divide un cambio grande en PRs encadenadas. Ver [Entrega](/handbook/idd/entrega.md).
