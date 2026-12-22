---
sidebar:
  order: 1
---

# Catálogo de agentes y skills

> **En pocas palabras:** Un **agente** es un rol con herramientas y responsabilidad acotadas: en IDD el asistente principal cambia el código, y los revisores `review-*` solo leen y aportan evidencia. Una **skill** es el manual paso a paso que le indica cómo hacer una tarea concreta. El flujo por defecto es IDD; los agentes de fase de SDD son un paquete opcional.

---

## Agente y skill: qué es cada cosa

| Pieza | Dónde vive | Qué define |
|---|---|---|
| **Agente** | `agents/<nombre>.agent.md` | Su rol, las herramientas que puede usar (`read`, `search`, `edit`, `execute`) y si el usuario lo invoca directamente (`user-invocable`). |
| **Skill** | `skills/<nombre>/SKILL.md` | El procedimiento: qué hacer, en qué orden y con qué criterios. Su `description` incluye los disparadores que la activan. |

Un agente sin `edit` no puede tocar ficheros. Los revisores `review-*` tienen solo `read` y `search`, así que su trabajo termina en un informe.

---

## Flujo por defecto: IDD

En IDD no hay agentes de fase. El instalador añade un router a las instrucciones del asistente: cada cambio de código entra en la skill `idd`, y las preguntas o el trabajo de solo lectura van directos. La skill `idd` y el CLI `ospec` deciden qué obligaciones faltan y cuándo el cambio está hecho. Los revisores aportan evidencia; no deciden el cierre.

```mermaid
flowchart TD
    Router["Router del instalador"] e1@-->|"cambio de código"| IDD["Skill idd + CLI ospec"]
    Router -->|"proyecto nuevo"| F["Skill foundation"]
    F -.->|"ADR y configuración"| IDD
    Router -->|"pregunta o solo lectura"| Directo["Respuesta directa"]
    IDD e2@-->|"obligación trust-review"| RT["review-trust (solo lectura)"]
    RT e3@-->|"hallazgos"| IDD
    IDD e4@-->|"una corrección acotada"| RC["review-correction (solo lectura)"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
```

La revisión de confianza solo aparece cuando el cambio cruza una frontera de seguridad, según sus señales ([Revisión en IDD](/handbook/idd/revision.md)). El ciclo es:

1. `ospec review start` abre la revisión y devuelve la petición.
2. `review-trust` devuelve sus hallazgos, que el asistente pasa sin modificar a `ospec review record` y después corrige lo bloqueante.
3. `ospec review correct` pide la validación: `review-correction` comprueba la corrección contra los hallazgos congelados, sin buscar problemas nuevos. Vale para los hallazgos graves de una revisión y para los avisos de una ya aprobada.
4. `ospec review validate` registra el resultado.

Un cambio admite como máximo 3 revisiones de confianza. Cuando se agotan, `ospec check` abre el gate `review-limit` (uno de los once gates de IDD): solo la respuesta explícita de la persona autoriza una revisión más. Una nueva revisión exige código cambiado.

### El explorador que lee antes del cambio

Con `delegation: auto`, `ospec next` sin un cambio abierto también devuelve un bloque `delegation`, con el agente `idd-explorer`. Si pides «convierte estos puntos en tareas» o «aplica las reglas de esta página», la sesión principal lee el código sin reenviar la conversación ni la página. Si falta información para definir el resultado, te pide una aclaración.

Si tu petición se entiende por sí sola, como «añade este enlace al pie», la sesión principal se la pasa al explorador tal cual. El explorador lee el código que toca con su propia ventana de contexto. Es de solo lectura: no edita, no ejecuta órdenes ni registra nada. Devuelve como mucho 80 líneas en secciones fijas: el tipo de cambio probable, la ambigüedad si la hay, los ficheros que tocará, las citas `categoría=ruta:línea` y los hechos abiertos candidatos, sin decidir ninguno.

Con eso la sesión principal abre el cambio con `ospec record intent` y te pregunta los hechos abiertos, sin releer lo que el explorador cita: `record intent` ya comprueba que cada fichero y línea existen, y que una cita de código nombra un fichero del plan o del diff. El retorno no se guarda en ningún sitio. En una herramienta sin subagentes, o si el explorador falla, la sesión principal lee el código ella misma.

### El worker que construye

Con `delegation: auto` en `idd/config.yaml`, `ospec next` devuelve un bloque `delegation` y la sesión principal entrega la construcción al agente `idd-worker`. El worker recibe solo el id del cambio, sigue la misma skill `idd` y registra la evidencia con `ospec run` y `ospec check`, pero gasta su propia ventana de contexto. Lo decide el CLI: no hay pregunta en cada cambio, y los cambios `docs` se construyen en la sesión principal.

Antes de delegar, la sesión principal registra `ospec record worker-start --change <id>`. Si hay varias unidades, reparte los archivos con `--groups` y elige una con `--unit`, empezando en 1. Cada ruta pertenece a una sola unidad. El código y sus pruebas van juntos. El CLI guarda el árbol inicial y las rutas permitidas para que el trabajador pueda consultarlas con `ospec next` incluso si cambia de sesión.

Al recibir el trabajo, la sesión principal ejecuta `ospec record worker-return --change <id>`. El CLI compara el árbol con la instantánea inicial, incluyendo los dos extremos de un renombrado. Por ejemplo, si el trabajador de paginación también modifica el instalador, el retorno se bloquea y muestra esa ruta. Las ediciones se conservan para que puedas decidir cómo proceder. Este control detecta el desvío al volver, después de la escritura.

La sesión principal conserva la intención, los hechos abiertos, los gates, la revisión de confianza, el cierre y la entrega. El worker no pregunta al usuario, no resuelve gates, no revisa, no cierra y no hace commits; se para ante cualquiera de esos pasos y devuelve unas líneas con su estado. Lo que cuenta es lo que dice después `ospec next`, no ese resumen. Sin `delegation`, o en una herramienta sin subagentes, todo se construye en la sesión principal.

---

## Catálogo de revisores (solo lectura)

| Agente | Lo usa | Qué revisa |
|---|---|---|
| `review-trust` | IDD (obligación `trust-review`) y la puerta de calidad de SDD | Fronteras de autenticación, credenciales, secretos y riesgos de permisos. |
| `review-correction` | IDD y la puerta de calidad de SDD | Comprueba que una corrección resuelve los hallazgos congelados de una revisión, sin buscar otros. |
| `review-runtime` | La puerta de calidad de SDD | Riesgos de red, errores, reintentos, concurrencia y fallos parciales. |
| `review-evolution` | La puerta de calidad de SDD | Complejidad estructural, mantenibilidad y deriva de contratos. |
| `review-efficiency` | La puerta de calidad de SDD | Rutas sensibles al rendimiento, siempre con evidencia. |
| `review-change` | La puerta de calidad de SDD | Clasificación residual cuando la puerta no puede asignar el cambio a un dominio. |

Los revisores no se invocan directamente (`user-invocable: false`): los lanza el flujo cuando una obligación o la puerta de calidad lo pide.

---

## Las habilidades (*skills*)

Cada grupo indica en qué instalaciones aparece.

### Instaladas en cualquier modo

| Grupo | Skills | Para qué |
|---|---|---|
| Flujo IDD | `idd` | Lleva cada cambio de código a través del CLI `ospec`. |
| Arquitectura | `foundation` | Fija la arquitectura de un proyecto nuevo antes del primer cambio y registra cada decisión estructural como un ADR; IDD hace cumplir esos ADR en cada cambio ([detalle](/handbook/idd/foundation.md)). |
| Documentación | `handbook` | Escribe y mantiene la documentación del repositorio en `handbook/`, con el manifiesto `handbook.json` que fija el orden de los grupos, y, si se pide, la web Starlight de `web-doc/`. En SDD la usa el agente `handbook` cuando pides documentar. |
| Ramas y entrega | `branch-pr`, `chained-pr`, `work-unit-commits` | Procedimientos para PR, PR encadenados y commits por unidad de revisión. Las ramas, commits y PR siguen siendo decisión del usuario. |
| Diseño y calidad | `api-design`, `accessibility`, `design-system`, `hexagonal-architecture`, `cognitive-doc-design`, `cncf-landscape` | Guías de diseño y revisión de dominio. |
| Revisión | `review-trust`, `review-correction`, `review-change`, `review-runtime`, `review-evolution`, `review-efficiency` | Las skills de los revisores de la tabla anterior. |
| Herramientas | `skill-creator`, `skill-registry` | Creación de skills y el registro de skills. |
| Stacks | `stack-angular`, `stack-dotnet`, `stack-go`, `stack-java`, `stack-kafka`, `stack-kotlin`, `stack-postgres`, `stack-python`, `stack-react`, `stack-springboot`, `stack-sqlserver`, `stack-starlight`, `stack-vite` | Buenas prácticas por tecnología. |
| Soporte | `skills/_shared/` | Ficheros compartidos de resolución de skills, presupuesto de tokens y protocolos de fase. Se instalan siempre porque IDD los usa, aunque la mayoría describen protocolos de SDD. |

### Solo con `--with-sdd`

Las skills `skills/sdd-*` (procedimiento de cada fase SDD) y los comandos `/sdd-*`. Se explican en [Agentes de fase SDD](/handbook/sdd/agentes-de-fase.md).

### Solo con `--with-extras`

`issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day` y `stack-webmcp`. Son de colaboración y nicho; ninguna instalación por defecto las incluye.

---

## Registro de skills en caché

Para no releer cada `SKILL.md` en cada sesión, el hook `SessionStart`, en un proyecto con OpenSpec inicializado, calcula una huella de las skills y reutiliza o regenera `.ospec/cache/skill-registry.cache.json`; informa de si la caché se `reused` o `generated`. El registro indexa las skills de `skills/` salvo `sdd-*`, `_shared` y `skill-registry`, y extrae de cada una hasta 15 reglas compactas de sus secciones de reglas. `ospec registry` construye la misma caché bajo demanda, por ejemplo si el hook no corrió o una skill cambió a mitad de sesión, y avisa de las skills que no aportan reglas o que solo casan por su nombre. Nadie escribe la caché a mano. La skill `skill-registry` guía ese paso; IDD no usa el registro.

---

## Modo SDD (opcional)

El orquestador `sdd-orchestrator` y los agentes de fase `sdd-*` solo existen en el modo SDD. Se instalan con `--with-sdd` y se activan con un comando `/sdd-*` o una petición explícita. Se documentan en [Agentes de fase SDD](/handbook/sdd/agentes-de-fase.md).
