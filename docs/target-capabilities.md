# Matriz de capacidades y paridad por target (D1/D2)

Los seis targets de la matriz histórica NO son equivalentes: cada host expone tools y
lifecycle hooks distintos. Esta matriz declara qué capacidad existe dónde, qué
degradación aplica cuando falta, y qué protecciones corren en cada target —
para que nadie asuma garantías que su host no ejecuta. La clasificación PP2/CX1
de siete perfiles aparece más abajo y tiene un alcance distinto.

Fuente de mapeo de tools: `scripts/lib/target-profiles/*.js` (`toolMap`).

## 1. Capacidades diferenciales por target

| Capacidad | claude (Claude Code) | vscode (Copilot Chat) | github-copilot (CLI) | opencode | codex | cursor | antigravity (`agy 1.5+`) |
|---|---|---|---|---|---|---|---|
| Preguntas estructuradas | `AskUserQuestion` | `vscode/askQuestions` | `ask_user` | `question` | [Selector nativo si la sesión lo permite](roadmaps/targets/target-codex.md) o chat | chat gate (degrade) | `ask_question` |
| Sub-agentes delegados | ✅ (`Task`/agents) | ✅ (`agent`) | parcial (sesión única) | ✅ (`subagent` en 2.x) | ✅ (spawn) | ✅ (`Task`) | ✅ (`invoke_subagent`) |
| Sub-agentes en paralelo | ✅ | ❌ (secuencial) | ❌ | ✅ (2.3+) | ❌ | parcial (Task async) | ✅ (`invoke_subagent` / `run_workflow`) |
| Background tasks | ✅ (`run_in_background`) | ❌ | ❌ | ✅ (`subagent` en 2.3+) | ❌ | ❌ | ✅ (`invoke_subagent` / `run_command`) |
| Lifecycle hooks del plugin | ✅ (los 6) | parcial (todos menos `PostToolUse`) | parcial (`sessionStart`, `preToolUse`, `subagentStop`, `agentStop`) | parcial (`SessionStart`, `PreToolUse`, fin de turno, `PostToolUse` y, con los eventos de 2.x, `PreCompact` y `SubagentStop`) | ✅ (bridge; global y de repo) | parcial (camelCase map; sin `SubagentStop`) | parcial (`SessionStart`, `PreToolUse`, `PostToolUse` sin `toolOutput`, `Stop`) |
| Modelo por tier ([E4.12](model-routing.md)) | alias de `models.yaml` o el del usuario | el del usuario; sin él, hereda | el del usuario; sin él, hereda | el del usuario; sin él, hereda | Marketplace IDD elige por tarea. La instalación nativa usa el del usuario con el effort del tier y, sin él, hereda (fijar `--model` fija techo además de suelo) | el del usuario; sin él, hereda (`inherit`) | alias de tier de `models.yaml` (`inherit` en `premium`/`default`, `flash` en `cheap`) o del usuario, también uno nuevo; un ID concreto omite `model` y hereda (fijar `--model` fija techo además de suelo) |
| Modelo y effort al lanzar un agente ([REQ-idd-036](model-routing.md)) | los dos: `model` y `effort` de `Agent` mandan sobre el frontmatter (verificado en vivo en 2.1.346: `probe-opus` con `model: opus`/`effort: high` invocada con `model: haiku`/`effort: low` resolvió `claude-haiku-5-5` con 0 llamadas a `opus`) | solo el modelo: `model` de `runSubagent`, por encima del del agente; sin effort (docs oficiales; sin verificar en vivo) | ninguno al lanzar; en frontmatter admite `model` y `reasoning-effort` (verificado en `copilot help agents` 1.0.125; lanzamiento sin verificar en vivo) | ninguno al lanzar; solo la definición del agente (`model` y `variant`; docs oficiales; sin verificar en vivo) | En Marketplace IDD, `ospec-agent --models` muestra las opciones visibles de `codex debug models`. Para los ocho roles, `ospec-agent ROLE --model MODEL --effort EFFORT` comprueba la pareja de nuevo antes de ejecutar. En la instalación nativa, `model` y `reasoning_effort` al lanzar, pero `model` y `model_reasoning_effort` del TOML del agente pisan el lanzamiento (fijan techo además de suelo; docs/CLI; sin verificar en vivo) | sin documentación oficial al lanzar; según su foro, solo `fast` (sin verificar en vivo) | `Model` (modelo y effort) en `invoke_subagent` cuando el agente omite `model:` (por defecto en `premium`/`default`/`session`); un `model:` estático en el frontmatter pisa `invoke_subagent.Model` (verificado en vivo en `agy 1.6.1`: `review-trust` sin `model:` ejecutó `gemini-4-neon-xhigh` desde sesión `gemini-helium-low`, `idd-explorer` ejecutó `gemini-helium-high` e `idd-worker` `gemini-4-neon-high`) |
| Perfil guardado por rol ([E1.171](model-routing.md#perfiles-guardados-por-rol-profilesyaml-e1171)) | `model` + `effort` en frontmatter y al lanzar | `model` en definición y al lanzar; sin campo de effort (avisa) | `model` + `reasoning-effort` en definición (pide reinstalar) | `model` + `variant` en definición (omite no listados con aviso; pide reinstalar) | Marketplace IDD lee los mínimos al lanzar y admite subir hasta `xhigh`. Instalación nativa con `model` + `model_reasoning_effort` en TOML (fija techo además de suelo: avisa; pide reinstalar) | `model` en definición; sin campo de effort (avisa; pide reinstalar) | alias de `model` en definición (omite IDs concretos con aviso; fija techo además de suelo: avisa); sin campo de effort (avisa; pide reinstalar) |

**Carga de OpenCode 2 (E1.153).** [OpenCode E2E](../.github/workflows/opencode-e2e.yml)
instala `@opencode/cli@2.7.0` en Ubuntu y Windows en cada PR. La
[prueba](../.github/opencode-e2e.js) ejecuta `setup:opencode --with-sdd --no-engram`
con un perfil vacío y arranca un servidor local en un proyecto con espacios.
La API debe identificar el archivo local de `ospec` como activo, listar
`idd-worker` y `sdd-new` y resolver `idd` al archivo instalado. Al reiniciar
sin el plugin, encontrar el agente ya no basta para pasar la prueba.

En Linux se comprobaron la carga y el control negativo con la CLI 2.6.4
y con 2.7.0 instalada desde npm. El resultado de Windows corresponde
a la ejecución de CI de cada PR. Esta prueba no envía prompts ni verifica
la ejecución de agentes, comandos o hooks durante una inferencia.

**Eventos de OpenCode 2 (E1.152).** En cada prompt de la raíz, el plugin
actualiza `ospec-open-changes` si la lista cambia y retira la entrada si queda
vacía. Sin entradas de instrucciones, sigue enviando el mensaje sintético solo
al crear la sesión. El callback `compaction` ejecuta `pre-compact` sin sustituir el resumen.
Con `artifact_store.backend: workspace-federated`, el inicio, la compactación
y el fin de turno usan Node. El fin de subagente siempre usa Node.

El plugin conserva hasta 32 hijos en memoria durante una hora por ejecución,
con un máximo de 256 fragmentos y 262144 unidades UTF-16 por mensaje final.
Tras el éxito del hijo espera el evento `completed` del trabajo. Al segundo
avisa por el identificador del hijo y consulta una vez `experimental.job.list`
si el host lo ofrece. El contexto de servidor de 2.5.1 no declara esa API.
Si en cinco minutos no se confirma, al descargar el plugin o al superar
los límites, descarta el pendiente sin recibo ni proyección CX1.
El resultado solo modifica el cambio SDD identificado al crear el hijo si conserva su identidad y estado al terminar, con control de revisión bajo bloqueo. Si hay varios cambios activos entre coordinador y miembros, se omite la escritura en el cambio. Un filtro de Bloom de 128 KiB evita repeticiones durante la vida del plugin. Un falso positivo puede omitir un resultado. Si la configuración supera 1 MiB, el hook de Node resuelve el backend.
En Linux con CLI 2.5.1 y 2.7.0 y respuestas locales simuladas, `--session` recibió el cambio nuevo en el mismo servicio y se creó el recibo de revisión. En 2.5.1 también se verificaron los resúmenes de compactación y, al omitir el evento final en una copia de prueba, el diagnóstico con `--print-logs` sin recibo. La consulta de trabajos solo se probó en simulación. Ninguna de las dos versiones expuso esa API al plugin.

**Revisiones en OpenCode 2.3+ (E1.150).** En SDD, el orquestador lanza juntos los especialistas
independientes que devuelve `planLineageGate` en un mismo `run-lenses` y espera todos los resultados.
El plugin indica esta capacidad en la descripción de `subagent` del orquestador según la versión
del servicio. Con una versión anterior o desconocida los lanza en serie. La corrección precede a su validación.

En 2.3+ o con versión desconocida, solo `experimental.idle` de la raíz con una lista
`background` reconocida y sin subagentes ejecuta `Stop`. Otros trabajos conocidos, como
una orden de shell, no retrasan el recuento. El fin de un hijo directo despierta al padre.
Si solo queda un nieto, la raíz puede tener que esperar a su próxima activación.
Sin esta señal, incluso tras un error o una interrupción, no se cuenta ni se pide seguir.
Las [pruebas simuladas](../scripts/lib/target-profiles/opencode-plugin.test.js) usan el contrato
de `@opencode/plugin` 2.3.0, 2.5.1 y 2.7.0.

En Linux con OpenCode 2.5.1 y 2.7.0, el orquestador instalado con `--with-sdd`
recibió la indicación de paralelismo. La CLI ejecutó `review-trust` y `review-runtime`
a la vez en un proyecto ficticio. El aviso llegó después del último resultado y
`.ospec/turns` terminó en 1. Un servidor local programó las respuestas sin
inferencia ni red externa. Así se comprobó la coordinación de las sesiones,
sin evaluar la elección de herramientas por un modelo.

**Permisos de OpenCode 2 (E1.144).** El mapa `permission` empieza por denegar todo.
Los revisores y `idd-explorer` solo reciben `read`, `grep` y `glob`. Los revisores
llevan su procedimiento incorporado. Solo tres roles necesitan cargar otra skill.

| Agente | Skill permitida | Archivos de apoyo bajo `skills/` |
| --- | --- | --- |
| `idd-worker` | `idd` | `idd/`, incluido `SKILL.md` si falla la carga |
| `foundation` | `cncf-landscape` | `foundation/assets/scenarios/` |
| `handbook` | `cognitive-doc-design` | `handbook/assets/web-doc-template/` |
| `ospec-workflow` | Ninguna | `_shared/` |

En el repositorio las skills están en `.opencode/skills/` y los agentes no reciben
acceso externo. En la instalación global, `external_directory` permite las carpetas
indicadas y `bin/` a quien ejecuta el CLI. El instalador usa rutas físicas y rechaza
destinos con `*` o `?`. La regla final de `edit` protege el runtime global.
Según los [permisos de OpenCode](https://opencode.ai/docs/permissions/),
`shell` conserva la autoridad del usuario del sistema. Los agentes de solo lectura
carecen de esta herramienta.

En el descubrimiento delegado, el orquestador ejecuta `ospec foundation next`,
entrega la ronda a Foundation y registra cada respuesta del usuario con
`ospec foundation record`. Foundation conserva el acceso de edición al proyecto
sin permiso para ejecutar órdenes.

Las pruebas portables cubren unidades Windows, rutas UNC, espacios, acentos y
`ospec.cmd`. La ejecución real en Windows queda sin verificar. En Linux con
OpenCode 2.6.4, `debug agents --standalone` reconoció los permisos instalados
con un directorio personal vacío y sin modelos configurados. En un proyecto
aislado con las cabeceras generadas y una skill ficticia global, `idd-worker`
recuperó la palabra de control y `review-trust` no pudo crear el archivo.

**Límites de los hooks de OpenCode (E1.145).** Cada ejecución tiene un plazo
de 4 s y un límite de salida de 1 MiB. Si se supera alguno, el plugin termina
el proceso y descarta su respuesta. Antes de usar la herramienta, deniega la
acción e indica el motivo. Después, sustituye las cadenas del resultado por
un aviso de retención sin bloquear la herramienta. El inicio de sesión y el
fin de turno continúan sin usar la respuesta fallida.

En Linux, las [pruebas del plugin generado](../scripts/lib/target-profiles/opencode-plugin.test.js)
ejecutaron los callbacks de OpenCode 2 con procesos de Node que ignoraban
`SIGTERM` o excedían el límite por `stdout` o `stderr`. Con Bun 1.5.0 se
comprobaron también el plazo y el exceso por `stdout`. Se usaron datos
ficticios sin inferencia. Las pruebas de Node se asignan a una de las cuatro
particiones de Windows. El diagnóstico de ausencia de `ospec-hooks.exe`
se probó con Windows simulado. Queda sin verificar en vivo en Windows.

**Respaldo de OpenCode (E1.146).** Sin binario propio en `release/dist`, el
plugin ejecuta los seis scripts de `scripts/hooks` con Node y los mismos
límites. Nunca busca `ospec-hooks` en `PATH`. Antes de ejecutar el binario,
el plugin y la sonda de auto contrastan su SHA-256 con el registro del instalador
en `~/.cache/ospec-workflow`. Si falta el registro o cambia el ejecutable,
se bloquea la llamada. Reinstala desde una fuente de confianza en ese equipo.
El doctor informa del respaldo
instalado y señala los archivos ausentes. En Linux, la [prueba de instalación](../scripts/configure/install-global-opencode.test.js)
sin binario ni compilación ejecutó el callback de OpenCode 2 y la sonda de
auto con datos ficticios. Ambos denegaron la orden y registraron la petición.
Se probó la paridad con las muestras compartidas. Las rutas de Windows se
simularon. La compilación ARM64 para Windows y Linux y su publicación quedan
pendientes de CI. No se usó inferencia.

Si la instalación global encuentra un `models.yaml` distinto que no figura en
su manifiesto, lo guarda en `models.yaml.before-ospec` antes de instalar los
niveles del paquete. Si ya hay una copia distinta, la instalación se detiene
y conserva ambos archivos. La copia permanece fuera del manifiesto.

En Codex, tanto en Marketplace como en la instalación nativa, la skill IDD
prefiere `request_user_input` o `functions.request_user_input_async` para
aclaraciones interactivas del hilo principal y para las preguntas con opciones
de `open-facts` y `user-decision`. Ofrece primero la recomendación y admite
texto libre. Si el modo o el esquema impiden preguntar, recurre al chat.
En los gates termina el turno y espera una respuesta explícita a cada
pregunta vigente. El selector no acredita autoría. La preselección y el
retorno asíncrono dejan el gate abierto. Las aprobaciones siguen en el chat
y `ospec auto` conserva su propio flujo.

En Linux, antes de lanzar `idd-worker`, el plugin de Codex comprueba en el
aislamiento del trabajador que un subproceso de Node recibe la entrada y su
fin en tres segundos. La sonda completa tiene un límite de diez segundos.
Si falla, la sesión principal asume la implementación y las comprobaciones.
La sonda local no recibe la tarea ni inicia el modelo.

Regla de generación: los prompts de un target NO deben instruir tools o
capacidades que su host no tiene — instruir una tool inexistente hace que el
agente alucine o se trabe. Ante la duda, el prompt generado usa el mínimo común
(pregunta de chat numerada con opciones cerradas como fallback de gate).

## 2. Degradación definida

- **Gates sin question-tool**: pregunta de chat estructurada — numerada, con
  opciones cerradas y una recomendada — y espera de respuesta antes de continuar.
- **4R / quality review sin paralelismo**: los reviewers del gate activo corren secuenciales (ver
  `skills/_shared/gate-4r-review.md`, Dispatch). Live v2 usa `review-trust`, `review-runtime`,
  `review-evolution`, `review-efficiency`. Con paralelismo, por ejemplo en Claude Code y
  OpenCode 2.3+, solo se despachan a la vez los especialistas independientes seleccionados.
- **Sin background tasks**: los batches largos de apply se trocean en dispatches
  síncronos; el orquestador no debe prometer seguimiento en segundo plano.

## 3. Paridad de hooks / protecciones por target (D2)

| Protección | Mecanismo | claude | vscode | github-copilot | opencode | codex | cursor | antigravity | Mitigación donde falta |
|---|---|---|---|---|---|---|---|---|---|
| Fallo de arranque o plazo agotado del guard | política del host | `onFailure: "block"` desde [2.1.295](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md#21295) | sin garantía | sin garantía | plugin JS propio, sin garantía de plazo | sin garantía | [`failClosed: true`](https://cursor.com/docs/hooks.md) | sin garantía | `ospec doctor` indica los límites. En Claude, comprobar que el PATH del cliente incluye Node y reinstalar el plugin si el guard bloquea las llamadas. |
| AgentShield (secretos) | hook `PreToolUse` | ✅ | ❌ | parcial (`PreToolUse`; sin verificar en vivo) | parcial | ✅ | parcial (según evento mapeado) | ✅ (`ask`/`deny`/`force_ask`; `write_file`/`edit_file`/`read_file` verificados en `agy 1.5.15`) | regla instruccional en `rules/` del target |
| Censura de secretos en la salida (E1.27) | hook `PostToolUse` | ✅ (`updatedToolOutput`, verificado en vivo) | ❌ (no reescribe la salida) | ❌ | ✅ en 2.x (`execute.after`, verificado en vivo en 2.0.32); 1.x sin verificar | parcial (`block` sustituye el resultado; sin verificar en vivo) | ❌ (solo MCP) | ❌ (`PostToolUse` existe en 1.5+, pero no entrega `toolOutput` ni soporta `updatedToolOutput`) | `ask` de lectura en `PreToolUse` |
| Reglas `deny` y `ask` de órdenes (`DENY_RULES`, `ASK_RULES`) | hook `PreToolUse` | ✅ | sin verificar | ✅ con el nombre de Claude Code `PreToolUse`, que recibe `tool_name` y `tool_input`; sin usuario, un `ask` se deniega (verificado en vivo en 1.0.116, también sin interfaz) | `deny` ✅ en `tool.execute.before`, también sin interfaz (verificado en vivo en 2.0.32); un `ask` pasa al permiso de OpenCode (`ctx.permission.assert`), que `opencode run --auto` aprueba sin preguntar | solo con los hooks de ospec aprobados en `/hooks` | `deny` ✅ en `preToolUse`, que Cursor ejecuta antes de `beforeShellExecution` y `beforeReadFile`, también sin interfaz (verificado en vivo en 2026.11.22); fuera de `ospec auto` el lanzador convierte un `ask` en `allow` con aviso, porque `preToolUse` de Cursor no admite `ask` | `deny` ✅; en `agy -p` sin `--mode auto` un `ask` se ejecuta sin preguntar (verificado en vivo en 1.5.18) | en `ospec auto`, la política de la ejecución (§8): verificada en Claude Code, Cursor y OpenCode |
| Git collaboration guard | hook `PreToolUse` | ✅ | ❌ | parcial (`PreToolUse`; sin verificar en vivo) | parcial | ✅ | parcial (según evento mapeado) | ✅ | git hooks locales (`pre-commit`) |
| Estado del CLI (E1.43, E1.46, E1.160, REQ-hooks-029) | hook `PreToolUse` (herramientas de escritura y órdenes de shell en Node y Go) + revalidación de `ospec close` (solo el estado de un cambio abierto) | ✅ (hook) | ❌ hook | parcial (`PreToolUse`; sin verificar en vivo) | parcial (`tool.execute.before`) | ✅ hook (sin verificar en vivo para `apply_patch`) | parcial (`beforeShellExecution` cubre órdenes de shell; `preToolUse` copiado al instalar, sin verificar para ediciones) | ✅ (`write_file`/`edit_file`/`write_to_file` bloqueados con `deny`; sonda `ospec doctor` verificada en `agy 1.5.15`) | la revalidación de `ospec close` (CLI) vale en los 7 targets para el estado de un cambio abierto; `idd/archive/**`, `.ospec/review-receipts/**` y `.ospec/turns` solo tienen el hook |
| No-model-attribution | 3 capas | ✅ (hook+git+regla) | git hook + regla | git hook + regla | git hook + regla | git hook + regla | git hook + regla | git hook + regla | git hook cubre TODOS los targets al instalarse |
| Strict TDD guard | git hook + regla | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — (git hook, host-agnóstico) |
| Valla de turnos de los gates (E1.49, REQ-hooks-030) | hook de fin de turno → `.ospec/turns` | `Stop` (sin verificar en vivo) | `Stop` generado (sin verificar en vivo) | ✅ `agentStop`, que manda `timestamp` como número y corre también sin interfaz; la instalación global nombra el runtime por su ruta absoluta; verificado en vivo en 1.0.116 | ✅ `session.idle` (1.x), `session.execution.*` (2.0–2.2) y `experimental.idle` (2.3+, E1.150), solo la sesión raíz; verificado en vivo en 1.18.35 y 2.0.32; en ambos tipos de instalación Stop usa el binario local o el respaldo Node de E1.146 (probado en Linux, sin prueba en vivo en Windows) | `Stop` global y de repo (`<repo>/.codex/hooks.json` desde la raíz git; Codex lo carga con el proyecto de confianza y los hooks aprobados en `/hooks`; `codex exec` no ejecuta uno sin aprobar, verificado en vivo en 0.162.1, y en `ospec auto` cuenta el conductor) | `stop`, contado en la primera raíz existente de `workspace_roots` (sin verificar en vivo); `cursor-agent -p` no dispara `stop` (verificado en vivo en 2026.10.19), y en `ospec auto` cuenta el conductor | `Stop` (sin verificar en vivo) | sin cuenta, toda respuesta `user` queda `user-unverified`; no bloquea |
| Seguir un cambio IDD abierto (E1.51, REQ-hooks-034) | hook de fin de turno con una petición por huella si los cambios activos no tienen gates abiertos. `ospec pause --change <id> --reason "<motivo>"` excluye ese cambio hasta `ospec resume --change <id>` | ✅ bloqueo `decision: "block"`; la razón llega como «Stop hook feedback» y el turno siguiente lleva `stop_hook_active` (verificado en vivo en 2.1.325); calla mientras `background_tasks` o `session_crons` traen una lista no vacía (E1.112; campos del esquema de `Stop` en 2.1.337, sin verificar en vivo) | bloqueo dentro de `hookSpecificOutput`, con `--host vscode` (sin verificar en vivo) | bloqueo `decision: "block"` en `agentStop`, con `--host github-copilot` (sin verificar en vivo) | el plugin manda la razón como prompt (`promptAsync` en 1.x, `ctx.session.prompt` en 2.x); en 2.0.32 el Stop pide seguir en un turno real (verificado en vivo con `opencode run --standalone`, que termina tras el primer turno, así que el turno de continuación no se observó) | bloqueo solo con `decision` y `reason` (sin verificar en vivo) | `followup_message` (sin verificar en vivo) | `decision: "continue"` (omite reanudación si `fullyIdle: false` o `terminationReason != NO_TOOL_CALL`) | `DISABLE_IDD_NUDGE=true` lo apaga; sin huella, aviso y `continue`; una pregunta registrada con el gate `user-decision` lo calla en todos los hosts, Claude Code y Antigravity esperan el trabajo en segundo plano y OpenCode 2.3+ espera a los subagentes |
| Cambios IDD abiertos al empezar (E1.51, REQ-hooks-034) | `SessionStart` → contexto del modelo | ✅ `additionalContext` (verificado en vivo en 2.1.325); también al reanudar y compactar | `additionalContext`, solo en conversaciones nuevas (sin verificar en vivo) | `additionalContext` en el nivel superior, con `--host github-copilot` (sin verificar en vivo) | ✅ entrada de instrucciones en 2.x, en `session.created` y en el primer prompt de cada sesión raíz, también con `opencode run --standalone` en frío y al reanudar en un proceso nuevo (verificado en vivo en 2.0.32 y 2.5.1; sin verificar en vivo en Windows). E1.152 actualiza la entrada en los prompts siguientes (Linux 2.5.1 y 2.7.0). `noReply` en 1.x (sin verificar en vivo) | al principio de `additionalContext` (sin verificar en vivo) | `additional_context` del primer `beforeSubmitPrompt` de la conversación (sin verificar en vivo) | `injectSteps` (contexto accionable al modelo y aviso al usuario en `metadata.user_markdown`) | la traza `.ospec/session/latest.md` sigue nombrando el cambio y su paso |
| Registry fresh / session state | `SessionStart`/`Stop` | ✅ | ❌ (registro por comando) | ❌ | ✅ (`SessionStart`; `stop` al fin de turno de la sesión raíz) | ✅ | parcial (según eventos mapeados) | ✅ (`SessionStart` con `injectSteps`, verificado en vivo; `Stop`) | `sdd-init` regenera el registry on-demand |

Lectura correcta de esta tabla: **los git hooks locales son la única capa**
compartida entre los siete targets cuando se instalan y se ejecuta la operación
Git pertinente; no son hooks de lifecycle del host ni cubren toda ejecución.
Las protecciones de lifecycle hooks dependen del evento realmente mapeado e
invocado: Cursor no mapea `SubagentStop` y Antigravity no tiene `SubagentStop`
ni `PreCompact`, por lo que no se afirma paridad total. Con `toolPermission:
always-proceed`, agy aprueba solo los `ask` de ospec, como el modo bypass de
Claude, incluido el `ask` de un hook que falla al inspeccionar; los `deny` se
siguen aplicando.
Un usuario de vscode/copilot NO debe asumir que AgentShield
corre para él — tiene la versión instruccional (defensa pasiva) generada en las
rules de su target.

## 4. Estados de capacidad K2a (retirados)

E1.5 retiró en v2.97.0 el HostAdapter de Claude, el Headless Conformance Host y
los `CapabilityProof` de K2a, que ningún target usaba en un proyecto
consumidor. El vocabulario `enforced | partial | instructional | unavailable`
sigue en los esquemas de `schemas/kernel`; si E5.1 (matriz de capacidades por
target) lo necesita, parte de ahí.

## 5. Trabajo futuro declarado

- Campo `capabilities:` en `target-profiles/*.js` para inyectar/omitir secciones
  condicionales en la transform (hoy Claude declara `hostCapabilities` para
  proof binding; degradación residual sigue en prosa compartida).
- MCP server `ospec` read-only (D3) como canal uniforme de estado para los 6
  targets y hosts futuros.

## 6. PP2/CX1 compatibility (seven generated profiles; separate scope)

The preceding D1/D2 tables preserve historical tool and protection guidance;
this section classifies only PP2 phase validation and CX1 automatic projection.
It does not upgrade historical hook mappings into verified host execution.

Seven generated profiles exist: `claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`. Generation is not evidence that a host runs a hook. Closed states: `enforced | partial | instructional | unavailable`. Here `enforced` requires observed host execution and proof, `partial` denotes a mapped but incomplete surface, `instructional` denotes guidance requiring explicit user/agent action, and `unavailable` denotes no mapped automatic path.

| Profile | PP2 phase validation | CX1 automatic envelope projection | Evidence boundary |
|---|---|---|---|
| `claude` | instructional | partial | Native SubagentStop hook and Node reducer are wired; K2a CapabilityProof covers the Claude adapter only, not universal phase validation. |
| `vscode` | instructional | unavailable | No verified SubagentStop bridge. |
| `github-copilot` | instructional | partial | Generated `subagentStop` mapping; host invocation and equivalent projection are not proven here. |
| `opencode` | instructional | partial | Verified review receipts on Linux with 2.5.1 and 2.7.0 and simulated model responses. Live projection remains unverified. |
| `codex` | instructional | partial | Generated native hooks mapping; host invocation and equivalent projection are not proven here. |
| `cursor` | instructional | unavailable | Cursor deliberately omits SubagentStop from its camelCase event map. |
| `antigravity` | instructional | unavailable | agy 1.5.15 has no SubagentStop event; ospec generates SessionStart, PreToolUse and Stop only (PostToolUse exists in 1.5+ without toolOutput). |

PP2: `scripts/validate-phase.js` is delivered with generated runtimes and can validate a phase when explicitly executed. The orchestrator command uses the plugin install root plus `--workspace`. A global install resolves the plugin/runtime root separately from the project workspace (`--workspace`, `OSPEC_PROJECT_ROOT`, or the working directory). The dispatcher and `validate-phase` share one parser: only a direct child of a column-0 `route:` counts, a nested `actual_route` does not override it, and a caller-supplied route does not fill a missing direct child. Delivered Node scripts are **not host-enforced** proof of automatic invocation. CX1: the Node and Go `SubagentStop` reducers validate envelopes and perform locked CAS/replay-safe projection when invoked. A v2.67.0–v2.67.3 noop accepts only the frozen key order, including nested `question_gate`; a status-first envelope is not a promised noop, and original JSON bytes are not preserved. Generation and mapping alone do not prove that a given host calls it. Explicit projection is instructional on every target: after each phase the orchestrator runs `scripts/phase-completion-run.js` with the phase's final message, which projects it through the same reducer (REQ-lifecycle-kernel-031); it is the only projection where CX1 is `unavailable` and a `noop-replay` where the hook already projected the same envelope. The hooks read the subagent's own output, `last_assistant_message` and then `agent_transcript_path`, never the main session's `transcript_path` when the agent's exists (REQ-hooks-033). `partial` does not mean end-to-end host enforcement. No profile is claimed to mediate all shell commands, network operations, or connectors. Git hooks, where installed, are separate from host lifecycle hooks and cannot substitute for SubagentStop.

Only the Claude Code real HostAdapter has K2a proof binding (`adapter_version`, `host_version`, fixture, `evidence_digest`); other adapters remain inactive stubs. This proof is scoped to its verified capabilities, not blanket PP2/CX1 enforcement. These classifications describe observed repository wiring, not independently verified behavior in every host version.

## 7. Coste de contexto por target (E0.0)

`node scripts/measure-context-baseline.js` genera los 7 targets en memoria con el mismo transform que `configure` y mide qué carga cada host antes de trabajar. Mide sobre la salida generada, no sobre la configuración del perfil, para que cualquier cambio del transform se vea tal cual. Los bytes se normalizan a LF, así que una copia de trabajo con CRLF mide lo mismo que CI.

- **Always-on:** instrucciones que el host inyecta en cada petición: el `AGENTS.md` raíz (en Codex y, desde E1.121, en la instalación global de OpenCode), el router de Claude (`global-instructions/CLAUDE.md`, que `setup:claude` y `ospec router install` instalan en `~/.claude/rules/ospec-workflow.md`), las reglas `.mdc` con `alwaysApply: true`, las `.instructions.md` con `applyTo: "**"` o `trigger: always_on` (Antigravity) y los globs `instructions` de `opencode.json` (en instalación de proyecto). El listado de skills va aparte.
- **Orquestador:** `sdd-orchestrator` como skill o agente, o el agente primario de OpenCode. Hasta v2.87.0, en Codex era el `AGENTS.md`.
- **Lecturas por agente:** el agente, las `SKILL.md` que nombra y los ficheros `_shared` que nombran él o esas skills. Es una aproximación determinista: cuenta todo lo nombrado aunque se lea bajo condición, y no sigue las referencias entre ficheros `_shared`. Desde E0.1 cada agente de trabajo lleva incrustado lo que lee (sección `## Embedded references`): esos bytes cuentan como bytes del agente y lo que nombran no se sigue.
- **Skills:** instaladas (sin `_shared` ni las skills de comando de Codex) y listadas al modelo (sin `disable-model-invocation: true`), con los bytes de `name` y `description` del listado.
- **Flujo por defecto (E4.3):** la skill `idd` (`idd_protocol_bytes`), *always-on* más esa skill (`default_flow_bytes`, «router más protocolo IDD») y lo mismo más `references/memory-loop.md` (`memory_flow_bytes`), que el protocolo lee tras cada `close`. Las demás referencias de la skill se leen solo en algunos cambios y no cuentan.

Línea base en v2.81.3 (KB decimales):

| Target | Always-on | Orquestador | Skills instaladas / listadas | Listado | Fases SDD | Revisores |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| claude | 0 | 62,4 | 83 / 57 | 9,8 | 32,8–73,0 | 36,8–37,1 |
| vscode | 2,4 | 43,8 | 82 / 56 | 9,5 | 33,0–73,2 | 36,8–37,2 |
| github-copilot | 22,7 | 43,6 | 82 / 56 | 9,5 | 32,8–73,0 | 36,8–37,1 |
| opencode | 22,0 | 43,1 | 82 / 56 | 9,5 | 32,9–73,1 | 36,8–37,2 |
| codex | 62,6 | 62,6 | 82 / 75 | 11,5 | 32,9–73,2 | 36,9–37,2 |
| cursor | 25,7 | 47,9 | 82 / 56 | 9,5 | 32,7–73,0 | 36,8–37,1 |
| antigravity | 22,7 | 43,7 | 82 / 56 | 9,5 | 32,9–73,1 | 36,8–37,1 |

`review-change` y `review-correction` leen unos 5 KB porque no nombran ningún fichero `_shared`. El router llegó en E0.4 (ver más abajo).

**Tras E0.1 (v2.83.0).** Los revisores no cambian y la mayoría de las fases bajan unos 0,4 KB, porque se quita el frontmatter y el aviso al orquestador de cada skill. Suben los agentes cuyos módulos condicionales antes no se encontraban en un proyecto consumidor: `sdd-apply` (73,0 → 93,3 KB, módulos de Strict y Focused TDD), `sdd-verify` (48,0 → 68,1 KB, `strict-tdd-verify` y el formato del informe), `sdd-init` (+5,3 KB), `sdd-document` (+4,5 KB) y `sdd-foundation` (+2,5 KB). Ese es el coste de que la garantía de Strict TDD funcione fuera de este repositorio. Rango de fases SDD: 32,7–93,4 KB en todos los targets.

**Tras E0.2 (v2.84.0).** Cada regla conserva el ámbito de su fuente (REQ-generator-020): la regla global de atribución sigue siendo *always-on*; las reglas de `agents/**` (protocolo SDD común y Engram) viajan dentro del orquestador, como en Claude; y las de ruta (`openspec/**` y Strict TDD) se cargan con el mecanismo nativo de cada host. OpenCode no tiene ámbito por ruta, así que la de OpenSpec pasa al orquestador y la de Strict TDD no se carga, como en Claude. Cursor deja de recibir el `AGENTS.md` de este repositorio.

| Target | Always-on | Orquestador |
| --- | ---: | ---: |
| github-copilot | 22,7 → 2,4 | 43,6 → 54,4 |
| opencode | 22,0 → 2,3 | 43,1 → 60,1 |
| cursor | 25,7 → 2,4 | 47,9 → 58,7 |
| antigravity | 22,7 → 2,4 | 43,7 → 54,6 |

Fuera de SDD, cada petición carga unos 20 KB menos. En una sesión SDD el total también baja (por ejemplo, en Copilot pasa de 66,3 a 56,8 KB), porque las reglas de ruta solo entran cuando se tocan esos ficheros. Codex no cambia: su `AGENTS.md` es el orquestador y le corresponde a E0.4.

**Tras E0.3 (v2.86.0 y v2.87.0).** El catálogo baja de 82 a 61 skills instaladas por target (de 83 a 62 en Claude) y el listado de skills de unos 9,5 KB a 4,9 KB (5,1 KB en Claude y 6,8 KB en Codex, que también lista sus skills de comando). En v2.86.0 se eliminan o fusionan skills; en v2.87.0 seis pasan al paquete opcional `--with-extras` (REQ-generator-021), que la medición no cuenta porque mide la build por defecto.

**Tras E0.4 (a), v2.88.0.** El router (`rules/ospec-router.instructions.md`, REQ-generator-022) es la única entrada *always-on* a SDD en los 7 targets: dice que SDD solo se usa con `/sdd-*` o con una petición explícita y nombra el orquestador del host. Codex deja de cargar el orquestador en cada sesión: su `AGENTS.md` lleva solo el router y la regla de atribución, como bloque con marcadores (REQ-install-033), y el orquestador pasa a la skill `sdd-orchestrator`. Claude recibe el mismo bloque en `~/.claude/CLAUDE.md`. La regla de atribución se compacta (2,4 → 1,5 KB) para que router y regla quepan en 4 KB.

| Target | Always-on | Orquestador |
| --- | ---: | ---: |
| claude | 0 → 2,7 | 62,9 → 60,6 |
| codex | 63,0 → 2,7 | 63,0 → 61,0 (skill) |
| vscode, github-copilot, cursor, antigravity | 2,4 → 3,0 | sin cambios |
| opencode | 2,3 → 2,7 | sin cambios |

**Tras E0.4 (b), v2.89.0.** El orquestador nombra sus ficheros `_shared` con la ruta de la copia instalada (REQ-generator-023 y REQ-install-034). En Claude es `${CLAUDE_SKILL_DIR}/../_shared`; en los demás targets, un marcador que el instalador sustituye. Las rutas más largas suben el orquestador entre 0,2 KB (los targets con marcador) y 0,5 KB (Claude). La medición cuenta el marcador sin sustituir, así que en una instalación global real se añaden unos cientos de bytes más, según la longitud de la ruta.

**Tras E0.3 (c), v2.90.0.** Las 24 skills de stack pasan a 13, una por tecnología (REQ-skills-021): las de testing, rendimiento, seguridad y frameworks de Go, Kotlin, Python, React y Spring Boot son ahora `references/` de su skill y se leen bajo demanda. Quedan 50 skills instaladas por target (51 en Claude) y el listado baja a 4,0 KB (4,2 KB en Claude y 6,1 KB en Codex). Un proyecto Kotlin inyectaba hasta cinco bloques de reglas de stack, que agotaban el tope de cinco; ahora inyecta uno.

**Tras E0.3 (d), v2.91.0.** Se retiran las lentes de review v1 (`review-risk`, `-reliability`, `-resilience` y `-readability`), con sus agentes y skills. Quedan 46 skills instaladas por target (47 en Claude y Codex) y cuatro agentes menos. El listado no cambia, porque esas skills no se listaban. Un linaje v1 sigue legible durante una versión menor; si aún le faltan lentes, migra a v2 o se sustituye por un sucesor v2 aprobado ([ADR-003, enmienda](adr/adr-20260903-003-dual-schema-lineage-migration.md)).

**Tras E1.6 (a), v2.108.0.** El router añade la entrada a IDD con `mode: idd` (REQ-generator-024), y *always-on* sube unos 0,3 KB: 2,9 KB en Claude (antes 2,7), 2,9 KB en Codex y OpenCode, 3,2 KB en VS Code y Copilot, y 3,3 KB en Cursor y Antigravity. Todos siguen por debajo de 4 KB. La skill `idd` (4,5 KB, bajo demanda) suma una skill instalada y listada por target, y el listado sube 0,2 KB (4,2 KB; 4,4 KB en Claude y 6,3 KB en Codex).

**Tras E1.6 (d1) y (d2), v2.112.0 y v2.113.0.** IDD pasa a ser el flujo por defecto, y el paquete SDD (skills, agentes, comandos y reglas `sdd-*`, con el orquestador) se instala solo con `--with-sdd` (REQ-generator-025). En la build por defecto, el orquestador pasa de 44–61 KB a 0, las skills instaladas de 47–48 a 31, los agentes de 22–23 a 6 (los `review-*`) y el listado de Codex de 6,4 KB a 4,2 KB. *Always-on* sube 64 B por la línea del router que pide reinstalar con `--with-sdd` si falta SDD (3,1–3,5 KB, bajo 4 KB). Con `--with-sdd`, el contexto es el de v2.111.0.

**Tras E4.8, v2.135.0.** El router define qué es un proyecto y manda el trabajo de fuera a hacerse directo, y *always-on* sube unos 340 B: 3,6 KB en Claude, Codex y OpenCode, 3,9 KB en VS Code y Copilot y 4,0 KB (3957 B) en Cursor y Antigravity, a 139 B del techo de 4096. El montaje del repositorio va en `skills/idd/references/repository.md`, que se carga bajo demanda.

**Tras E4.3.** Las secciones `Project checks` y `Several services or repositories` de la skill `idd` pasan a `references/checks.md` y `references/repository.md`, que se leen solo cuando faltan los checks del proyecto o cuando el cambio abarca varios servicios o repositorios. La skill baja de 12,0 a 10,7 KB (de 12 236 a 10 844 B en CRLF en Claude, a 1 444 B del tope de 12 KiB de `idd-protocol.test.js`). Router más protocolo IDD queda en 14,0–14,3 KB y, con `memory-loop.md`, en 16,9–17,3 KB.

**Tras claude-router.** En Claude el router deja el bloque de `~/.claude/CLAUDE.md` y pasa a `~/.claude/rules/ospec-workflow.md`, que Claude Code carga igual en cada sesión; `ospec router` lo instala desde el marketplace (REQ-install-045). El router añade una frase en todos los targets: si falta la entrada IDD, ospec-workflow se desinstaló y hay que ignorarlo, porque ese fichero sobrevive a `claude plugin uninstall`. *Always-on* sube 84–99 B: 3,5 KB en Claude (3503 B), 3,4 KB en Codex y OpenCode y 3,7–3,8 KB en VS Code, Copilot, Cursor y Antigravity (3757 B como máximo), bajo 4096.

**Tras E1.121 (`opencode-install-discovery`).** En OpenCode los agentes pasan de `tools:` + `name:` al mapa `permission:` (`"*": deny` más permisos V2 `read`/`grep`/`glob`/`edit`/`shell`/`subagent`/`question`) y las skills del árbol generado se ubican en `.opencode/skills/`. En la línea base solo cambia OpenCode: `review-trust` sube 1 B (14 517 → 14 518 B) y los otros cuatro revisores bajan 1–4 B; los otros seis targets quedan en 0 B de diferencia.

**Techos.** `scripts/fixtures/context-baseline.json` guarda cada valor como techo, y `scripts/lib/context-baseline.test.js` falla si un valor no coincide con su techo: si lo supera, si no tiene techo (un target o un agente nuevo) o si queda por debajo, porque una reducción baja el techo en el mismo cambio. `node scripts/measure-context-baseline.js` dice qué falta. `--update` reescribe los techos y los baja sin más, pero rechaza (exit 1) cualquier métrica que suba o que aparezca sin `--allow-growth <métrica> --reason "<motivo>"`. La métrica es la del techo, por ejemplo `always_on_bytes` o `agent_read_bytes.review-trust`, y el permiso vale en todos los targets donde sube. El motivo se acumula en `growth`, con la versión de `package.json` al medir y los valores de antes y de después por target. Un `--allow-growth` sin su `--reason`, repetido, sin `--update` o para una métrica que no sube es un error de uso (exit 2). `--json` saca el informe completo, con el detalle por fichero.

**Presupuesto.** `scripts/fixtures/context-budget.json` (`ospec-context-budget/v1`) fija un límite absoluto en bytes LF para cada target, que ningún permiso salta: *always-on* ≤ 4096, router más protocolo IDD ≤ 16 000, con `memory-loop.md` ≤ 18 000 y cada agente ≤ 16 000. El check lo comprueba y `--update` no escribe un techo por encima. Subirlo es editar ese fichero en el PR. La skill `idd` conserva además su tope de 12 KiB medido en CRLF en `idd-protocol.test.js`.

## 8. Ejecución automática (`ospec auto`, E1.108 y E1.110)

`ospec auto start --host <host>` lanza una sesión sin interfaz nueva por cambio y la reanuda por su id dentro del cambio (REQ-idd-031). Un host entra en la lista cuando una ejecución cierra un cambio en él en vivo; cualquier otro se rechaza con `host-unavailable` y su motivo. La sesión corre con tu configuración y tu instalación de ospec en ese host, así que ospec tiene que estar instalado en él (`npm run setup:<host>`, 2.188.0 o posterior para `ospec record recommendation`).

| Host | Estado | Orden de cada turno | Permisos | Tope de la ejecución | Fin de turno | Verificado |
|---|---|---|---|---|---|---|
| claude | ✅ | `claude -p --output-format stream-json --permission-mode auto [--effort <nivel>] [--resume <id>] [--max-budget-usd <lo que queda>]` | clasificador del modo `auto`; lo que preguntaría se deniega | `--max-cost-usd`, del coste de cada sesión hasta ese turno; cada turno lo aplica también por dentro con `--max-budget-usd` | hook `Stop` | 2.1.330 |
| cursor | ✅ | `cursor-agent -p --output-format stream-json --trust --auto-review [--resume <chat>]` | `--auto-review`: el clasificador de Cursor ejecuta lo seguro y deniega lo que preguntaría | `--max-tokens`, entre turnos: Cursor da los tokens de cada turno y ningún coste | `-p` ejecuta `beforeSubmitPrompt` pero nunca `stop`, así que el conductor cuenta el fin de turno al ver terminar el proceso | 2026.10.19 |
| opencode | ✅ | `opencode run --standalone --format json --auto [--session <id>]` | `--auto` aprueba todo lo que su configuración no deniega, sin revisar cada acción; la primera línea de la ejecución lo avisa | `--max-cost-usd`, entre turnos y del coste de la sesión que da `opencode session export`, porque los eventos no traen el coste del último paso; con modelos gratuitos o de suscripción ese coste es 0 | el plugin de ospec | 2.0.32 |
| codex | ✅ | `codex exec --json --approve-for-me [-c model_reasoning_effort=<nivel>] [resume <id>] -` | `--approve-for-me`: la revisión automática de Codex resuelve cada petición de aprobación, en el sandbox `workspace-write` | `--max-tokens`, entre turnos: Codex da los tokens de cada turno y ningún coste | `codex exec` solo ejecuta los hooks aprobados en `/hooks`, así que el conductor cuenta el fin de turno al ver terminar el proceso; aprobar una vez los de ospec hace que corran también sus guards | 0.162.1 |
| github-copilot | ✅ | `copilot --output-format json --allow-all-tools --add-dir <COPILOT_HOME> --no-ask-user [--reasoning-effort <nivel>] [--resume <id>] [--max-ai-credits <lo que queda>]`, con el prompt por stdin | `--allow-all-tools` aprueba todo lo que su configuración no deniega, sin revisar cada acción, porque el juez de `--assisted-approval` deniega toda edición sin un usuario interactivo; la primera línea de la ejecución lo avisa. `--add-dir` abre el directorio de Copilot (`COPILOT_HOME` o `~/.copilot`), donde está ospec, porque sin usuario Copilot deniega toda orden que nombre una ruta fuera del repositorio | `--max-ai-credits`, de los créditos de IA de cada sesión hasta ese turno (`totalNanoAiu`), porque Copilot no da coste y sus tokens solo vienen en el primer turno de cada sesión; desde 30 créditos, el mínimo de Copilot, cada turno lo aplica también por dentro | el conductor cuenta el fin de turno al ver terminar el proceso, así que la ejecución no depende de la versión del hook de ospec | 1.0.116 |
| antigravity | ✅ | `agy --print=<prompt> --output-format stream-json --mode auto [--effort <nivel>] [--conversation <id>]` | `--mode auto` revisa cada acción donde la cuenta lo tiene; si no, agy sigue en su modo por defecto, que sin interfaz ejecuta todo lo que su configuración no deniega, y la primera línea de la ejecución lo avisa | `--max-tokens`, entre turnos: Antigravity da los tokens de cada turno (`total_tokens`) y ningún coste | hook `Stop` | 1.5.18 |
| vscode | `unavailable` | — | — | — | — | VS Code no tiene modo sin interfaz: su agente solo corre dentro del editor |

Solo los 30 turnos por ítem son obligatorios: el tope de gasto es opcional y no tiene valor por defecto, porque lo que cuesta un turno depende del modelo, del effort y del host. `--max-cost-usd` solo vale en un host que informa de su coste, `--max-tokens` solo en uno que no y `--max-ai-credits` solo en GitHub Copilot, que informa de créditos de IA; cualquier otro se rechaza con `invalid-limit`. El conductor mira el tope entre turnos; donde el host tiene un tope propio, como `claude --max-budget-usd`, que cuenta lo que gasta cada invocación, le pasa lo que queda y el tope vale también dentro del turno; `copilot --max-ai-credits` solo lo recibe desde 30 créditos. Un host sin modo que revise cada acción aprueba todo lo que su configuración no deniega, y la primera línea de la ejecución lo avisa. `--standalone` da a OpenCode su propio servidor, así que `ospec auto stop` corta el agente al matar el proceso. Codex escribe sus registros en stderr y sus errores en los eventos, así que el motivo de una pausa lleva el mensaje del API y no esos registros.

**Effort (E1.141).** `ospec auto start --effort <nivel>` lo guarda en `run.json` junto al modelo y cada turno lo lleva, también tras `resume`, con la opción del host: los niveles son los que lista la ayuda de cada CLI, comparados tal cual (Claude Code `low`, `medium`, `high`, `xhigh` y `max`; Codex `minimal`, `low`, `medium`, `high`, `xhigh`, `max` y `ultra`, según el modelo; GitHub Copilot `none`, `minimal`, `low`, `medium`, `high`, `xhigh` y `max`; Antigravity `none`, `low`, `medium`, `high`, `xhigh` y `max`). Cursor y OpenCode llevan el effort en el nombre del modelo, así que ahí `--effort` se rechaza con `invalid-effort`, como un nivel que el host no lista, antes de crear la ejecución. Sin `--effort` la orden de cada turno no cambia y la sesión usa el effort de la configuración del host. Los niveles de cada host son un dato de su entrada en `scripts/lib/model-vocabulary.js` (sección 9).

**Topes y avisos (E1.131).** El encargo de cada ítem y cada mensaje que escribe el conductor terminan con los turnos que le quedan al ítem y, con tope de gasto, lo que queda de él, igual en todos los hosts. Tras un turno cortado por un tope de tiempo o un error del host, el mensaje siguiente dice a la sesión cuál de los dos fue y que ejecute `ospec next`. Como cada turno lleva `OSPEC_AUTO_SESSION`, la sesión de cualquier host avisa de un problema que no puede resolver con `ospec auto alert --reason "<problema>"`, que deja `alert.json` en el directorio de la ejecución; al terminar el turno la ejecución para en ese ítem como `blocked at alert`.

**Tiempo de un turno (E1.157).** Un turno se corta cuando su transcripción lleva 15 minutos sin crecer, solo en Claude Code, o a los 240 minutos en cualquier host; queda marcado como `timed_out` y su error dice qué tope fue (`no output for 15 minutes` o `past the turn's limit of 240 minutes`). La inactividad solo sirve donde la transcripción muestra el trabajo de un subagente mientras dura: el stream-json de Claude Code escribe un `tool_progress` cada 30 segundos mientras corre un `Agent` o un `Bash`, y los `task_progress` de sus subagentes. En Cursor, OpenCode, Codex, GitHub Copilot y Antigravity ni esta matriz ni sus adaptadores muestran esa actividad, y un worker puede pasar 51 minutos en un subagente, así que ahí solo corta el tope duro. Los 15 minutos son más de 8 veces lo que tardó `node scripts/check.js` entero donde se midió (107 s) y el mayor silencio de 60 transcripciones de `.ospec/auto` (116 s); los 240 superan el ítem más largo medido, E1.82, con 2 h 46 min y sus revisiones repetidas. `ospec auto start --turn-idle-minutes <n> --turn-max-minutes <n>` los cambia, en minutos enteros desde 1 y con la inactividad menor que el tope duro; `run.json` los guarda junto al effort y `resume` los conserva y no los acepta. `--turn-idle-minutes` activa la inactividad en cualquier host, y un proyecto cuyo check pasa más tiempo sin escribir nada tiene que subirla. Un turno cortado que avanzó el cambio o el árbol, porque su `state.yaml`, `git status` o `git diff HEAD` difiere de antes del turno, no cuenta como error del host: pone a 0 los errores seguidos y los turnos sin avance, y la ejecución lo dice en una línea; uno sin avance cuenta como antes, y un primer turno cortado sin sesión sigue parando la ejecución. Si `git status` o `git diff HEAD` fallan o pasan de 64 MiB, antes o después del turno, o HEAD aún no existe, el árbol no prueba avance y el corte cuenta como error del host; la parada por dos turnos sin avance sigue comparando lo que leyó. Un proceso cortado, o parado con `ospec auto stop`, que no termina 5 s después del SIGTERM recibe SIGKILL: es tiempo de sobra para un CLI que guarda su sesión al recibir SIGTERM. Si 2 s después aún no se ha cerrado, porque un descendiente retiene su stdout o su stderr, el turno acaba igual, `timed_out` o parado, y suelta esa salida. Límite: solo se mata el proceso del host, no su grupo ni su árbol (`detached` o `taskkill /T`), porque eso cambia cómo le llega Ctrl-C; un descendiente que no muera con él sigue vivo tras el turno, como en Windows, donde `kill()` no alcanza a los descendientes.

**Permisos (E1.111, REQ-hooks-035).** Cada turno lleva `OSPEC_AUTO_SESSION`, el directorio de la ejecución, en el entorno del host, y con esa marca el guard de ospec decide igual en todos los hosts que ejecutan sus hooks: un `deny` nunca corre; un `ask` crítico (las `ASK_RULES`, leer o escribir un secreto, un commit en la rama por defecto) se deniega y deja la orden en `.ospec/auto/<run>/permission-requests.jsonl`, y al terminar el turno la ejecución para como `blocked at permission` con cada orden y su motivo; un `ask` que solo avisa (el presupuesto de tokens, la deriva de specs, un commit con el árbol sucio) deja solo su aviso, sin decisión, y el host decide con sus permisos, como en el resto de órdenes. Como la sesión también puede escribir ese fichero, la ejecución solo muestra una orden si el guard de ospec la sigue parando, con el motivo del guard y los caracteres de control escapados, y deja cada llamada completa en `.ospec/auto/<run>/permission-block.json`. `ospec auto resume --allow` aprueba exactamente esas llamadas solo para el turno siguiente, con la clave de cada una (su herramienta y cada valor de su entrada, salvo la descripción libre de una orden) en `OSPEC_AUTO_ALLOW`, que nunca se escribe en disco; `--answer` sin `--allow` las rechaza y lleva tu respuesta a la sesión. Un aviso nunca tapa un `ask` crítico de la misma llamada. Sin la marca, como en una sesión interactiva en el mismo repositorio, el guard no cambia.

**Claude Code (E1.161).** Antes de arrancar y al reanudar, `ospec auto` exige que `enabledPlugins` active `ospec-workflow@ospec-tools` en los ajustes de usuario o proyecto. Revisa los `settings*.json` de `CLAUDE_CONFIG_DIR` (por defecto `~/.claude`) y de `.claude` del proyecto, incluido `settings.local.json`. Si alguno desactiva el plugin, fija `disableAllHooks` o activa `env.DISABLE_AGENT_SHIELD`, retira el ajuste indicado por `host-guard`. También lo advierten `ospec doctor --target claude` y SessionStart cuando se ejecuta. Si falta el plugin o falla la prueba, reinstala con `npm run setup:claude`. Cada copia registrada para el usuario o para este proyecto debe denegar una orden crítica simulada y registrar la petición. La prueba local de `PreToolUse` no consume inferencia ni acredita que una sesión real haya ejecutado el hook.

**Cursor.** Cursor pasa cada orden por `preToolUse` y después por `beforeShellExecution`, y cada lectura por `preToolUse` y después por `beforeReadFile`. El lanzador da a los dos hooks la misma llamada: la orden y su directorio, sin el `timeout` que elige el modelo y que `beforeShellExecution` no recibe, o la ruta leída. Así, una llamada aprobada pasa por los dos, y la misma orden en otro directorio vuelve a pararse. `cursor-agent -p --trust` ejecuta sin interfaz los hooks de `~/.cursor/hooks.json` y los de `.cursor/hooks.json` del repositorio. Antes del primer turno, y al reanudar, la ejecución prueba el hook `preToolUse` de ospec de esos ficheros con una orden crítica que nunca corre. Si ninguno la deniega dejando su petición, no arranca (`host-guard`): es lo que pasa sin ospec en Cursor o con una instalación anterior a esta política, que deja pasar la orden con un aviso. Actualízala con `npm run setup:cursor`. Si se agota el plan de Cursor, `cursor-agent` sale con 1 y lo dice solo por stderr; la ejecución para entonces como `paused`.

**OpenCode.** En Windows, `ospec auto` busca la CLI en directorios absolutos de `PATH` fuera del proyecto. Si encuentra `opencode.cmd`, arranca directamente `node_modules/@opencode/cli/bin/opencode.exe` desde la instalación global o junto a `.bin`, sin leer el shim ni usar un intérprete de comandos. Ante `host-not-found`, reinstala `@opencode/cli` con `postinstall` habilitado o añade el directorio de `opencode.exe` a `PATH`.

El plugin protege cada llamada en `tool.execute.before` con el binario local o el script de Node. La marca llega en el entorno de `opencode run`. Una orden es `shell` con `{command}`. OpenCode aplica una sola copia por `id`. Al arrancar y reanudar, auto comprueba todas las copias de `plugin/` y `plugins/`, incluidos los destinos de enlaces. Busca en `$XDG_CONFIG_HOME/opencode` si XDG es absoluto y en `~/.config/opencode` en caso contrario. También revisa `OPENCODE_CONFIG_DIR` (relativo al repositorio si procede) y `.opencode/` del repositorio. Envía al guard una orden crítica ficticia sin ejecutarla. Si falta el plugin, alguna copia carece de guard local o algún guard no deniega la orden y deja registrada la petición, auto rechaza el arranque (`host-guard`). Actualiza la instalación con `npm run setup:opencode`.

**Antigravity.** Los hooks `PreToolUse` corren `ospec-antigravity-hook.js` con la marca en el entorno de `agy --print`. Para `run_command`, el lanzador quita de `tool_input` el texto libre (`toolSummary`, `toolAction` cuando son cadena), las esperas (`WaitMsBeforeAsync`, `NotificationTimeoutSeconds` cuando son número finito) y el `CommandLine` copiado sin cambios a `command`, manteniendo atados `command`, `Cwd`, `IsDaemon` y el resto de argumentos, de modo que un reintento tras `--allow` no vuelva a bloquearse si cambia el resumen o la espera. Una aprobación explícita de `ospec auto` bajo `OSPEC_AUTO_SESSION` emite `{decision: "allow", reason}` para que también las cuentas con `--mode auto` la honren (en el resto de llamadas y sin la marca sigue escribiendo salida vacía), y cualquier fallo de inspección del lanzador bajo `OSPEC_AUTO_SESSION` responde `deny` en todos los hosts en vez de `force_ask`, que `agy --print` sin `--mode auto` ejecuta sin preguntar. Como un plugin del espacio de trabajo sustituye al global, antes del primer turno y al reanudar la ejecución descubre toda copia de ospec en `~/.gemini/config` y en `.agents`, `.agent`, `_agents` y `_agent` del repositorio (plugins y `hooks.json` sueltos, leídos solo como JSON regular de hasta 1 MiB), comprueba su manifiesto, que ni `~/.gemini/config/config.json` ni `hooks.json` lo desactiven, que cubra todas las herramientas (`*` o `""`) y que ejecute `ospec-antigravity-hook.js` sin abrir una shell, y prueba cada copia con una orden crítica que nunca corre. Si falta o cualquiera falla, no arranca (`host-guard`). Actualízala con `npm run setup:antigravity`.

| Host | Orden normal | `ask` crítico | `deny` | Verificado |
|---|---|---|---|---|
| claude | corre (clasificador del modo `auto`) | se deniega, la ejecución para y tras `--allow` corre | bloqueado | 2.1.330 |
| cursor | corre (`--auto-review`) | se deniega y deja su petición; tras `--allow` pasa por `preToolUse` y por `beforeShellExecution` o `beforeReadFile` (test de contrato con las entradas de Cursor; la ejecución completa tras `--allow`, sin verificar en vivo, porque se agotó el plan de Cursor) | bloqueado | 2026.11.22 |
| opencode | corre (`--auto`) | se deniega y deja su petición; la ejecución para y tras `--allow` corre | bloqueado | 2.0.32 |
| antigravity | corre (`--mode auto` si la cuenta lo tiene; si no, modo por defecto) | se deniega y deja su petición; la ejecución para y tras `--allow` emite `allow` y corre aunque cambien `toolSummary` o `WaitMsBeforeAsync`; un fallo de inspección deniega | bloqueado | 1.5.25 |
| codex, github-copilot | sin verificar con la marca | sin verificar con la marca | ver la fila de las reglas `deny` y `ask` de la tabla de hooks | — |

## 9. Vocabulario de modelos por target (E1.156)

ospec conoce tiers, no modelos ([ADR 0017](architecture/decisions/0017-vocabulario-de-modelos-como-dato.md), que amplía E4.12). Lo que cada host acepta además de texto libre vive en una sola entrada por host de `scripts/lib/model-vocabulary.js`: los niveles de effort de su CLI, el campo nativo de effort en definiciones de agentes (`agentEffortField`), si un campo estático del agente pisa los parámetros al lanzar (`staticOverridesLaunch`), los alias que resuelve el propio host, la forma de un alias y la orden que lista sus modelos. Ningún validador lleva una lista de nombres: el mapa del usuario (`~/.config/ospec/models.yaml`) solo exige una línea de 1 a 200 caracteres en cualquier host, y un valor que el host no carga nunca bloquea la instalación. `ospec doctor` revisa en la comprobación `models` de cada host los modelos que el mapa le asigna; sin ninguno, no la hace. Ninguna documentación de Cursor, Codex, GitHub Copilot ni OpenCode dice qué hace el host con un modelo desconocido o retirado.

| Target | Dónde vive su vocabulario | Qué comprueba `ospec doctor` | Un nombre desconocido |
|---|---|---|---|
| claude | los alias de familia en `models.yaml` (`opus`, `sonnet`, `haiku`), `agentEffortField: "effort"` y los niveles de `claude --help` en su entrada. Una familia nueva, como `fable`, se asigna con `--model premium=fable`. Verificado en vivo en 2.1.346 que `Agent(model, effort)` manda sobre el frontmatter (`model: opus` queda como respaldo sin bloquear el modo inferido) | `info`: su CLI no lista modelos | se escribe tal cual; qué hace Claude Code con él no está verificado |
| codex | El effort de cada tier en `models.yaml` (`model_reasoning_effort`, `model_verbosity`). Su entrada declara `agentEffortField: "model_reasoning_effort"`, `staticOverridesLaunch: true`, los niveles de la CLI según modelo y cliente (`minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra`) y `roleCatalogArgs` para Marketplace. Verificado en Codex CLI 0.179.0 que `codex debug models` devuelve `models[]` con `slug`, `visibility` y `supported_reasoning_levels[].effort` | `info`, más `warn` (`subject: precedence`) si `--model` o `--profile` escriben campos estáticos porque fijan techo además de suelo. Solo el lanzador de Marketplace consulta el catálogo de roles | La instalación nativa lo escribe tal cual en el TOML. Marketplace exige `visibility: list` y un esfuerzo admitido entre `low` y `xhigh`. Sin catálogo utilizable bloquea el lanzamiento |
| opencode | `provider/model` del mapa y `variant` por agente (`agentEffortField: "variant"`); la orden `opencode models --standalone` en su entrada | `opencode models --standalone`, sin shell y con 30 s: no cambia la configuración del host ni deja procesos; solo escribe los datos propios de OpenCode. Sin `--standalone`, `opencode models` arranca el servicio de OpenCode en segundo plano, que sigue vivo al terminar. Solo cuenta como modelo una línea `<proveedor>/<modelo>` sin espacios, y la lista trae solo los proveedores configurados (antes de `opencode auth login`, los gratuitos de `opencode/*`): compara exacto la parte anterior a `#`, porque la lista no trae variantes, solo cuando la lista trae otros modelos de su proveedor (la parte antes de la primera `/`). `warn` por cada modelo que falta, con `npm run setup:opencode -- --model <tier>=<nuevo>`; `info` por cada tier cuyo proveedor no aparece, con la acción de configurarlo o iniciar sesión, y cuando la CLI no está, falla, se agota, no lista ninguna línea de modelo o es un shim `.cmd` en Windows | el instalador omite el que falta de un proveedor que la lista trae y avisa con el arreglo, y el agente sin `model` hereda el de la sesión padre, como documenta su página de agentes; un modelo de un proveedor que la lista no trae, o cualquiera si no puede listar, se escribe tal cual |
| cursor | el alias del mapa del usuario | `info` | se escribe tal cual. Sus páginas de la CLI y de subagentes redirigen a otro producto, así que ni la forma de listar modelos ni el campo `model` están verificados |
| vscode | el nombre del selector de modelos del mapa (`"gpt-6 Sol (copilot)"`), por agente | `info`: no hay CLI que liste modelos | se escribe tal cual; sin verificar |
| github-copilot | el modelo del mapa, texto libre, `agentEffortField: "reasoning-effort"` (verificado en `copilot help agents` 1.0.125; el generador lo emite en frontmatter mediante `nativeModelFields: ["reasoning-effort"]`) y los niveles de `copilot --help` para `--reasoning-effort` en su entrada. No admite parámetros de modelo ni effort al lanzar un subagente, así que los agentes corren con lo escrito en `.github/agents/`; `ospec auto --effort` lo da a la sesión con `--reasoning-effort` | `info`: su documentación no trae orden para listar modelos, solo `/model` en la sesión | se escribe tal cual; un agente sin `model` usa el modelo por defecto |
| antigravity | los alias conocidos (`pro`, `inherit`, `flash`, `flash_lite`), la forma de un alias (minúsculas y `_`), `staticOverridesLaunch: true` y los niveles de `agy --help` en su entrada. En `models.yaml`, `premium`, `default` y `session` usan `inherit` (omiten `model:` en frontmatter para no pisar `invoke_subagent.Model` en modo inferido) y `cheap` conserva `flash` para tareas ligeras de SDD | compara con los alias conocidos, porque `agy models` lista solo IDs concretos y nunca los alias del frontmatter (verificado en vivo en agy 1.5.32): `warn` por cada nombre fuera de ellos, con `npm run setup:antigravity -- --model <tier>=<alias>`, más `warn` (`subject: precedence`) si `--model` o `--profile` escriben un alias estático porque fija techo además de suelo | con forma de alias se escribe, también uno nuevo, sin cambiar código; si no, como un ID concreto, que hace al cargador saltarse el agente, se omite `model` y el agente usa el de la sesión, igual que con `inherit`. El instalador avisa con el arreglo de un valor sin forma de alias, de un alias que su entrada no conoce y de la precedencia estática al usar `--model` o `--profile`, y su resumen muestra `heredado` en el tier que no escribe `model` |

La comprobación solo aparece en un host con modelos asignados en `~/.config/ospec/models.yaml`. Si ese fichero no se puede leer, `ospec doctor` da un único `warn` de `runtime` con la causa y el arreglo, y ningún agente lleva modelo del mapa.

## 10. Mods de Claude Code (E1.80)

Un mod es un módulo que un plugin declara en `modules` de su `hooks/hooks.json` y que Claude Code carga en un entorno propio, sin Node ni red, con la API `$` del motor. La API está en early access y puede cambiar entre versiones. Solo Claude Code tiene mods, y son una capa opcional: ninguna garantía de ospec depende de ellos y los demás targets no tienen equivalente. `ospec-workflow-mod`, el segundo plugin del marketplace `ospec-tools` (REQ-install-048), es el primero: al arrancar la sesión da a `OSPEC_CLAUDE_MOD` su versión para todos los procesos que la sesión lanza, y `ospec doctor` lo muestra en `claude/claude-mod` (REQ-idd-019). Desde E1.81 pinta además una banda sobre el prompt con cada cambio IDD abierto, leída de `ospec status --json`, y avisa cuando se abre un gate o empieza a fallar un check (REQ-install-048). Solo lo instala `claude plugin install ospec-workflow-mod@ospec-tools`, que trae también `ospec-workflow` por su dependencia; ningún instalador de ospec lo añade.

Pruebas en vivo del 2026-12-17 en Linux x64, con `claude -p`, Haiku, `--plugin-dir` y un `CLAUDE_CONFIG_DIR` aislado; las de carga no necesitan sesión iniciada:

| Prueba | Resultado | Claude Code |
|---|---|---|
| `hooks.json` con solo `modules` | Lo rechaza (`expected record at hooks`) y marca el plugin `hook-load-failed`; el resto del plugin carga | 2.1.200, 2.1.215, 2.1.225, 2.1.240 |
| El mismo con `"hooks": {}` al lado | Carga el plugin sin error e ignora el módulo, sin ninguna línea en el log. Por eso el mod lleva ese registro vacío | 2.1.200, 2.1.240 |
| Carga del módulo | Leen `modules` pero no cargan el módulo: el flag de rollout `tengu_plugin_hooks_modules` está apagado por defecto. Solo lo dice el log de depuración | 2.1.246, 2.1.248, 2.1.250, 2.1.265, 2.1.275 |
| Carga del módulo | Tampoco lo cargan: además del flag, los mods de los plugins instalados están en early access, y la salida lo avisa (`set CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 in its environment to load them`). Con esa variable, sin verificar | 2.1.280, 2.1.283, 2.1.285 |
| Carga del módulo | La primera que lo carga por defecto, con `"hooks": {}` y sin él | 2.1.286 |
| `$.env.set` en `session.start` | Llega a Bash: `printenv` ve el valor. Resuelve `{}` | 2.1.346 |
| `$.env.set` en `session.start` | Resuelve `undefined`; que llegue a Bash, sin verificar | 2.1.286 |
| `ospec doctor --target claude` desde Bash, con el mod que publica la build cargado | `claude/claude-mod` es `ok` con la versión del mod (2.210.0) | 2.1.346 |
| Guard `sec-default` | No está activo en el plan Max sin ajustes gestionados (`not seated: no managed settings and not a Team or Enterprise organization`) | 2.1.346 |
| `dependencies` del manifiesto | `claude plugin install <mod>@<marketplace>` instala también la dependencia del mismo marketplace, y el módulo instalado carga | 2.1.346 |
| `--safe-mode` | No carga los hooks de los plugins instalados (`Skipping plugin hooks`), así que el módulo tampoco | 2.1.346 |
| `agentId` en `tool.call` del hilo principal | `undefined` | 2.1.346 |
| `claude plugin validate --strict` del mod publicado y `claude plugin test` de su fuente | Sin avisos y con sus tests en verde, sin sesión iniciada. El e2e de `scripts/configure/e2e.test.js` los repite en el CI | 2.1.337, 2.1.346 |
| `answers` de AskUserQuestion escritas por el modelo (sesión interactiva) | No se saltan el diálogo: sale igual, y el resultado trae lo que elige el usuario, aunque el modelo hubiera escrito otra respuesta. El mod ve las dos: las del modelo en la entrada de `tool.call` y las del usuario en su resultado | 2.1.346 |
| `$.ui.ask` sin respuesta (sesión interactiva) | No se resuelve por inactividad: a los 11 min 40 s seguía abierto. Esc lo rechaza con `$.ui.ask: no answer`. El resultado de AskUserQuestion declara `afkTimeoutMs` solo cuando el diálogo se resolvió por inactividad; en una respuesta del usuario no aparece | 2.1.346 |
| `agentId` con agentes en segundo plano (sesión interactiva) | Fiable con uno y con dos a la vez: cada llamada de un subagente lleva el `agentId` que devolvió su `agent.spawn` | 2.1.346 |
| `$.process.spawn` de más de 10 minutos (sesión interactiva) | Un hijo de 660 s se lanzó en `session.start`. El bucle recibió su salida a los 660 s y terminó normal. El tope de 10 minutos es de `$.process.run` (`timeoutMs`), no de `spawn` | 2.1.346 |

Las cuatro últimas filas se probaron en una sesión interactiva conducida con tmux, en modo `bypassPermissions`, con un mod que registra lo que ve en el log de depuración. El binario de 2.1.243 no arranca en esa máquina (segfault, sin relación con los mods). Lo que sigue de estas pruebas para los ítems M del roadmap:

- E1.81 a E1.87 necesitan Claude Code 2.1.286 o posterior. Con una anterior, con `--safe-mode` o sin el mod, Claude Code funciona como sin él, y el camino del CLI y los hooks sigue siendo el único.
- `OSPEC_CLAUDE_MOD` es la señal de que el mod corre en la sesión: `ospec doctor` la lee, y una pieza de ospec que quiera saber si hay mod puede leerla igual.
- El hilo principal no trae `agentId` en `tool.call`: E1.85 solo puede asociar una superficie a los subagentes, y el hilo principal queda con la comprobación del diff.
- Desde E1.174 el diálogo requiere [vincular una sesión aislada en Linux](plugin-installation.es.md#mod-opcional-de-claude-code-ospec-workflow-mod). El CLI contrasta el identificador de montaje del descriptor con las opciones del montaje y comprueba la firma. Los demás entornos mantienen la pregunta en el chat.
- E1.82 puede dar `user-dialog` a una respuesta del diálogo. Las `answers` que escribe el modelo no se saltan el diálogo, y el resultado trae las del usuario. Un resultado con `afkTimeoutMs` no es del usuario. `$.ui.ask` no se resuelve por inactividad.
- Un proceso largo del mod (E1.86, E1.87) va con `$.process.spawn`, que no tiene el tope de 10 minutos de `$.process.run`.

**E1.85 · Permisos de edición y órdenes del worker.** El mod lee `worker.paths` de `ospec next --change <id> --json`. El encargo lleva el identificador del cambio, solo o en la forma `Build the IDD change <id>`. El mod guarda la unidad por `agentId` en la sesión. Al recibir `Edit` o `Write` comprueba el directorio, la unidad vigente y la ruta exacta, incluida la ruta real del archivo o del directorio existente más próximo si va a crearlo. Una recarga conserva la asignación y `turn.complete` la retira. Los dos hooks deniegan ante un error previo a la ejecución mediante `.catch`.

[Claude Code documenta](https://code.claude.com/docs/en/hooks#common-input-fields) los campos `agent_id` y `agent_type` de las llamadas de subagentes a `PreToolUse`. El hook del plugin principal usa el tipo exacto `idd-worker` u `ospec-workflow:idd-worker`. En Go y Node deniega resolver gates, gestionar la unidad, revisar, cerrar, abandonar, lanzar otros agentes, hacer commit, empujar y usar `gh pr`. Sin el tipo, la restricción por rol no se aplica. El análisis cubre órdenes literales y tiene los límites del [corpus de pruebas](../internal/testdata/worker-commands/cases.json). Un script o Bash puede escribir fuera de la unidad. El CLI sigue comparando el árbol real en los siete hosts.

Comprobado con el motor de pruebas de Claude Code 2.1.353 en Linux, con eventos de prueba y respuestas simuladas del CLI y del sistema de archivos. Las pruebas de Go y Node inyectan el tipo de agente. La prueba de retorno sin mod ejecuta una escritura por shell y el CLI reales. Queda sin verificar en vivo la recepción del tipo en una sesión interactiva con este worker.

**E1.87 · Contexto del encargo.** En `agent.spawn`, el mod de Claude Code conserva el encargo completo, incluidos espacios y saltos de línea. Para `idd-worker` usa la misma lectura de `ospec next` que E1.85. Para `review-trust` y `review-correction` busca en `ospec status --json` un único cambio abierto con ese rol y `request_digest` pendientes. El worker recibe las rutas de su unidad y el revisor ve el plan completo en solo lectura. El alcance de la revisión sigue en la petición original.

El añadido indica el cambio, las obligaciones pendientes y dónde leer la petición literal y las respuestas numeradas de `Request and answers` en `idd/<cambio>/change.md`. Si la petición solo figura en `state.yaml`, cita `intent.request`. Si falta el contexto opcional o la identidad es ambigua, el encargo se conserva tal cual. E1.85 sigue denegando el arranque de un worker sin unidad válida.

Comprobado con `claude plugin test` en Claude Code 2.1.353 para Linux, con eventos del motor de pruebas y respuestas simuladas del CLI. Las [pruebas del CLI](../scripts/lib/idd-next.test.js) comprueban por separado la referencia, las rutas y la identidad de la revisión.

Pruebas en vivo de E1.81, del 2026-12-17 en Linux x64, con `claude -p`, Haiku y el mod cargado con `--plugin-dir`:

| Prueba | Resultado | Claude Code |
|---|---|---|
| `$.process.run(["ospec", ...])` con ospec solo como plugin (`ospec-workflow` instalado o con `--plugin-dir`) y sin ospec en el PATH del proceso de Claude Code | No lo encuentra (`ENOENT: Executable not found in $PATH`). El PATH de `$.process.run`, y el que devuelve `$.env.get("PATH")`, es el del proceso de Claude Code, sin el `bin/` de los plugins, que solo recibe la herramienta Bash: desde ella `command -v ospec` sí lo encuentra | 2.1.346 |
| Hook `plugin.register` en el mod | Oye el registro de `ospec-workflow` con su `root` y su `bin` (`ospec`, `ospec.cmd`), instalado desde el marketplace y con `--plugin-dir`, en los dos órdenes | 2.1.337, 2.1.346 |
| El mod sin ospec en el PATH y con `ospec-workflow` instalado | `$.process.run(["ospec", ...])` falla con ENOENT y el mod lee el estado con `node <root>/scripts/ospec.js`, con el `root` que guardó en `plugin.register` antes de `session.start`, una vez admitido el plugin (unos 60 ms); el aviso del gate que abre la llamada Bash llega como `ui_toast`, también con el hook final | 2.1.337, 2.1.346 |
| La banda en una sesión `-p` | `session.start` lee `ospec status --json` sin esperarlo (el hook termina en 5 a 11 ms); una llamada Bash que ejecuta `ospec` y el fin del turno leen otra vez, unos 60 ms cada lectura; el resultado de la herramienta llega al modelo como lo dio | 2.1.337, 2.1.346 |
| Aviso de un gate que se abre y de un check que empieza a fallar, en `-p` | `$.ui.notify` responde `no-surface` y el aviso sale por `$.ui.toast`, que llega a la salida `stream-json` como `{"type":"system","subtype":"ui_toast"}`; un gate ya abierto al arrancar no avisa | 2.1.337 (gate), 2.1.346 (gate y check) |
| `claude plugin validate --strict` de un mod que escribe en `$.state` | Lo rechaza si el manifiesto no declara el estado (`ospec-workflow-mod.band is not declared`): el manifiesto nombra en `types` el contrato `types/index.d.ts`, que lo declara en `PluginState` | 2.1.337, 2.1.346 |
| `claude plugin test` de la banda | Dibuja sus filas en `terminal`, `desktop` y `vscode` (`$.ui.mount` de `AbovePrompt`, con el `wrap: "truncate-end"` de `Text`), y pasan sus avisos, sus relecturas y sus fallos | 2.1.337, 2.1.346 |
| Un `$` pasado a una función definida dentro de `register` | El módulo no carga: `$` solo se pasa a una función declarada en lo alto del fichero o importada de otro fichero del mod | 2.1.346 |
| Otro mod que en `plugin.register` rechaza `ospec-workflow`, cargado por encima y por debajo del mod, sin ospec en el PATH | El motor deja fuera `ospec-workflow` y carga el mod igual, aunque lo nombra en `dependencies`. El mod guarda la raíz solo si el `next(e)` de su hook responde `allow`, y un registro rechazado borra la que tenía, así que no ejecuta nada del plugin rechazado y la banda queda vacía. El mod de prueba rechaza sin llamar a `next(e)`; un juez por encima del mod que rechaza después de su propio `next(e)` no le llega (lo cubre la lista `engine.plugins`, en la tabla siguiente). Con un hook que la guardaba antes de `next(e)`, el mod sí ejecutaba `node <root>/scripts/ospec.js` del plugin rechazado | 2.1.346 |
| Una función que recibe `$` con el nombre de una variable asignada en otra parte del módulo (`status`) | El módulo no carga: `the function handed $ "status" is assigned to elsewhere` | 2.1.346 |
| `plugin.register` en `claude plugin test` | El motor de pruebas no lo lanza (no hay `$.plugin.register`): los tests siembran en el estado la raíz que guarda el hook, y el hook se prueba en vivo | 2.1.337, 2.1.346 |

Pruebas en vivo de los seguimientos de E1.81, del 2026-12-18 en Linux x64, con `claude -p` sin credenciales, un `CLAUDE_CONFIG_DIR` aislado, `ospec` fuera del PATH (`PATH=/usr/bin:/bin`), el mod cargado con `--plugin-dir` y un `ospec-workflow` de prueba cuyo `scripts/ospec.js` anota cada ejecución en un fichero. En `-p` solo `/reload-plugins` provoca la recarga, y un `-p "/reload-plugins"` solo no termina ningún turno; por eso la entrada va en `stream-json` con `/reload-plugins` y un segundo mensaje, que sin credenciales responde `Not logged in` y lanza `turn.complete`:

| Prueba | Resultado | Claude Code |
|---|---|---|
| `$.state.get({ plugin: "engine", key: "plugins" })` | Da `{ name, scope, state }` de cada plugin cargado, sin su raíz: `scope` `session` con `--plugin-dir`, `user` instalado desde un marketplace y `builtin` para los del motor. Un plugin que un hook `plugin.register` rechazó no aparece, y la recarga que lo rechaza escribe la lista sin él. `claude plugin validate --strict` acepta la lectura y la anota en `state reads: engine.plugins` | 2.1.337, 2.1.346 |
| `/reload-plugins` con los módulos sin cambios | El motor no vuelve a cargar el mod (`hooks modules unchanged, kept as loaded`): conserva su memoria y la raíz guardada, y no lanza otro `session.start` | 2.1.337, 2.1.346 |
| Un juez cargado por encima del mod que admite `ospec-workflow` en la carga y lo rechaza en la recarga sin llamar a `next(e)` | El hook del mod no oye el registro rechazado y la raíz se queda en el estado. `session.start` ejecuta `node <root>/scripts/ospec.js` (1 ejecución anotada). Tras la recarga, `turn.complete` prueba `ospec` (ENOENT) y no ejecuta `node`: `engine.plugins` ya no lista `ospec-workflow`. Con el hook de E1.81, sin esa lectura, tras la recarga vuelve a ejecutar `node` (2 ejecuciones) | 2.1.337, 2.1.346 |
| Un juez por encima del mod que rechaza `ospec-workflow` después de su propio `next(e)`, que responde `allow` | El mod guarda la raíz por el `allow` de debajo, pero no ejecuta `node` en ninguna lectura (0 ejecuciones). Con el hook de E1.81 lo ejecuta en `session.start` y en `turn.complete` | 2.1.337, 2.1.346 |
| `ospec-workflow` instalado desde un marketplace local, sin juez | `engine.plugins` lo lista con su nombre (`ospec-workflow`, `scope` `user`, `enabled`) y el mod ejecuta `node <root>/scripts/ospec.js` | 2.1.337, 2.1.346 |
| `claude plugin test` con `engine.plugins` sin `ospec-workflow`, con él `disabled` o `failed`, sin la lista o con la lectura rechazada | El mod no ejecuta `node <root>/scripts/ospec.js` y la banda queda vacía; cuando la lista lo vuelve a dar `enabled`, lo ejecuta con la raíz que guardaba. Los tests siembran la lista en su `state.get`, que responde según `plugin` y `key` | 2.1.337, 2.1.346 |

Lo que la API no deja confirmar: `engine.plugins` no trae la raíz de cada plugin. Si un juez por encima del mod admite sin llamar a `next(e)` una copia de `ospec-workflow` de otra carpeta, el mod no oye ese registro, la lista dice que `ospec-workflow` está cargado y la raíz guardada es la de la copia anterior, así que el mod puede ejecutar el `scripts/ospec.js` de esa carpeta. Ese caso no se probó en vivo; un juez así tiene que rechazar también `ospec-workflow-mod`. Comprobar con `$.fs` que la carpeta sigue teniendo el manifiesto de `ospec-workflow` no lo cierra: solo diría que la carpeta existe, no que esa copia sea la cargada.

Lo que solo se ve en una sesión interactiva, sin verificar en estas pruebas: la banda pintada sobre el prompt del terminal, su recorte al ancho de la banda y el `[-]` que la pliega; la notificación nativa por el canal del terminal (`preferredNotifChannel`); el toast en Desktop y VS Code, donde `notify` no se envía; y, en Windows, el `ospec` del PATH (`ospec.cmd`, ejecutado sin shell) y el respaldo con `node`.

Pruebas en vivo de E1.82, del 2026-12-18 en Linux x64, con `claude plugin test`, y con `claude -p` y el mod cargado con `--plugin-dir`: sin credenciales, con un `CLAUDE_CONFIG_DIR` aislado y un `ospec-workflow` de prueba que satisface la dependencia del mod, salvo la fila del contexto, que necesita el modelo y se probó con Haiku:

| Prueba | Resultado | Claude Code |
|---|---|---|
| `$.session.surfaces()` y `isInteractive` en `-p` | `[]` y `false` | 2.1.337, 2.1.346 |
| `$.ui.ask` en `-p` | Se rechaza: `$.tool.call: no tool named "AskUserQuestion" in this session` | 2.1.337, 2.1.346 |
| El mod en `-p`, con una llamada Bash de otro mod (`$.tool.call`) que abre `user-decision` | El mod oye la llamada, da el aviso del gate por toast, no abre el diálogo y devuelve el resultado sin `context`, unos 90 ms después; el gate sigue abierto para el texto | 2.1.337, 2.1.346 |
| El mod sin `ospec-workflow` cargado | No carga: el log de depuración lo marca `dependency-unsatisfied` | 2.1.346 |
| Un hook `tool.call` de Bash que devuelve `{ ...result, context: [...] }` | El resultado de `next(e)` trae `ref`, `result`, `text` e `isReadOnly`; con el contexto añadido, el modelo lo lee tras el resultado y la salida `stream-json` no lo muestra | 2.1.337, 2.1.346 |
| `claude plugin test` del diálogo | Con `$.ui.ask` respondido por un hook `tool.call` de AskUserQuestion: el hook del propio mod oye cada `$.ui.ask` del mod y su resultado; `$.ui.ask` resuelve con la respuesta aunque el resultado traiga `afkTimeoutMs`, y se rechaza ante un `deny` o sin respuestas; `$.process.run` recibe el `env` de la llamada en `e.init.env`; el `$` del mod tiene `$.session.surfaces()` y el del test de 2.1.337 no | 2.1.337, 2.1.346 |
| `claude plugin validate --strict` del mod publicado, con el hook de AskUserQuestion | Sin avisos | 2.1.337, 2.1.346 |

Lo que solo se ve en una sesión interactiva, sin verificar en estas pruebas: el diálogo pintado (la cabecera `ospec i/n`, la pregunta de varias líneas y una recomendación larga como etiqueta de opción); que el hook del mod oiga su propio `$.ui.ask` en una sesión real y lea ahí `afkTimeoutMs` y `followUp`, sin lo cual el mod no registra nada; Esc, el texto libre de Other y la respuesta que llega al modelo como contexto antes de que termine el turno; varios diálogos seguidos de un `open-facts` de siete preguntas; y Desktop y VS Code, cuyas superficies pueden adjuntarse después de `session.start`, cuando `isInteractive` ya dijo `false`, y donde el mod pregunta si `$.session.surfaces()` las lista.

Tras las revisiones de confianza de E1.82, el registro va con `--stdin`: la respuesta y lo que mostró el diálogo (gate, pregunta, razón, preguntas y el sustituto de un abandono) viajan como JSON por la entrada estándar y los argumentos solo llevan ids, así que ningún fichero por lotes del camino (`ospec.cmd` en Windows, un shim de `node`) vuelve a leer su texto. El CLI compara lo que mostró con el gate abierto en la misma escritura bloqueada (`gate-changed` si difiere). Probado en vivo con `claude -p --plugin-dir` y un mod de prueba en 2.1.337 y 2.1.346: `$.process.run(argv, { stdin, env })` entrega al hijo la entrada estándar tal cual, con comillas, `&`, `%` y saltos de línea, y la variable de `env`. Sin verificar: Windows, donde el camino por `ospec.cmd` ya no lleva texto libre.

La carpeta del plugin sí va en los argumentos del respaldo (`node <root>/scripts/ospec.js`), en las lecturas de la banda desde E1.81 y al grabar la respuesta del diálogo desde E1.82, y el `node` del PATH puede ser un fichero por lotes (`.cmd` o `.bat`, el shim de un gestor de versiones) cuyo `cmd.exe` vuelve a leer `%*` al reenviarlo: una carpeta con `&`, `|`, `<`, `>`, `^`, `%`, `"` o `!` rompería la llamada o ejecutaría otra orden, con `(` o `)` también cuando el shim reenvía `%*` dentro de un bloque `IF ( ... )`, y un carácter de control (`\p{Cc}`: C0, DEL y C1, también el tabulador y el salto de línea) corta su línea. Por eso el mod no usa el respaldo con una carpeta así, en ninguna plataforma, porque ya no mira cuál es: pasa lo mismo que cuando `ospec` no corre, sin banda, y el gate del diálogo queda para el chat con el aviso `left for the chat: ospec did not run`. Los espacios, las letras con tilde y la barra invertida siguen pasando, y los caracteres de formato, que `cmd.exe` no vuelve a leer, también. La raíz sigue guardada para cuando vuelve a correr el `ospec` del PATH. `claude plugin test` lo cubre en 2.1.346: con cada uno de esos caracteres en la carpeta la banda no lanza `node` y queda vacía; con `&` o `%`, una respuesta que el `ospec` del PATH no llega a grabar no se graba por `node`; y una carpeta con espacios, con letras con tilde o con barras invertidas sigue lanzando `node <root>/scripts/ospec.js` para la banda y para grabar. Sin verificar en vivo: Windows con un shim por lotes de `node`.

Pruebas de E1.158 (`gate-dialog-options`), del 2026-12-18 en Linux x64 con `claude plugin test` en 2.1.346: `$.ui.ask` solo toma opciones de texto (un objeto llega como `[object Object]` con la descripción vacía), añade `Yes` a una opción sola, pone `Yes` y `No` sin ninguna y rechaza más de 4; el mod no puede lanzar `AskUserQuestion` por `$.tool.call` (el motor responde que eso es `$.ui.ask`), pero su hook `tool.call` de AskUserQuestion sí pasa a `next(e)` las opciones con su `description`, y el motor de debajo las recibe. `$.settings.read({ key: 'language' })` da el valor de los ajustes (`"Español"`) cuando el motor los sirve, y sin ellos se rechaza con `no implementation for settings.read`, y entonces el mod pregunta en inglés. Sin verificar en una sesión interactiva: el diálogo pintado con la descripción de cada opción y la marca de la recomendada, y el valor de `language` en Desktop y VS Code.

Prueba en vivo de E1.159 (`gate-options-followups`), del 2026-12-19 en Linux x64, en una sesión interactiva de terminal de Claude Code 2.1.346 con el mod 2.215.0 y `language` en español: tres gates `user-decision` abiertos con `ospec record gate --open` y respondidos por el usuario en el diálogo. Cada opción llevó su porqué como descripción, la primera llevó «(recomendada)» y las etiquetas de hasta 38 caracteres, más la marca, se leyeron enteras; el mod registró cada respuesta con la fuente `user-dialog` y el modelo la leyó en el contexto tras el resultado de la llamada. Sin verificar: Desktop y VS Code.
