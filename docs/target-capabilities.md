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
| Preguntas estructuradas | `AskUserQuestion` | `vscode/askQuestions` | `ask_user` | `question` | chat gate (degrade) | chat gate (degrade) | `ask_question` |
| Sub-agentes delegados | ✅ (`Task`/agents) | ✅ (`agent`) | parcial (sesión única) | ✅ (`task`) | ✅ (spawn) | ✅ (`Task`) | ✅ (`invoke_subagent`) |
| Sub-agentes en paralelo | ✅ | ❌ (secuencial) | ❌ | ❌ | ❌ | parcial (Task async) | ✅ (`invoke_subagent` / `run_workflow`) |
| Background tasks | ✅ (`run_in_background`) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (`invoke_subagent` / `run_command`) |
| Lifecycle hooks del plugin | ✅ (los 6) | parcial (todos menos `PostToolUse`) | parcial (`sessionStart`, `preToolUse`, `subagentStop`, `agentStop`) | parcial (`SessionStart`, `PreToolUse`, fin de turno; `PostToolUse` en 2.x) | ✅ (bridge; global y de repo) | parcial (camelCase map; sin `SubagentStop`) | parcial (`SessionStart`, `PreToolUse`, `PostToolUse` sin `toolOutput`, `Stop`) |
| Modelo por tier ([E4.12](model-routing.md)) | alias de `models.yaml` o el del usuario | el del usuario; sin él, hereda | el del usuario; sin él, hereda | el del usuario; sin él, hereda | el del usuario con el effort del tier; sin él, hereda | el del usuario; sin él, hereda (`inherit`) | un alias de tier de `models.yaml` o del usuario, también uno nuevo; un ID concreto omite `model` y hereda |

Regla de generación: los prompts de un target NO deben instruir tools o
capacidades que su host no tiene — instruir una tool inexistente hace que el
agente alucine o se trabe. Ante la duda, el prompt generado usa el mínimo común
(pregunta de chat numerada con opciones cerradas como fallback de gate).

## 2. Degradación definida

- **Gates sin question-tool**: pregunta de chat estructurada — numerada, con
  opciones cerradas y una recomendada — y espera de respuesta antes de continuar.
- **4R / quality review sin paralelismo**: los reviewers del gate activo corren secuenciales (ver
  `skills/_shared/gate-4r-review.md`, Dispatch). Live v2 usa `review-trust`, `review-runtime`,
  `review-evolution`, `review-efficiency`; legacy v1 conserva los cuatro 4R. Con paralelismo
  (Claude Code), los cuatro se despachan a la vez — es el gate más caro del flujo y la latencia
  baja ~4x.
- **Sin background tasks**: los batches largos de apply se trocean en dispatches
  síncronos; el orquestador no debe prometer seguimiento en segundo plano.

## 3. Paridad de hooks / protecciones por target (D2)

| Protección | Mecanismo | claude | vscode | github-copilot | opencode | codex | cursor | antigravity | Mitigación donde falta |
|---|---|---|---|---|---|---|---|---|---|
| AgentShield (secretos) | hook `PreToolUse` | ✅ | ❌ | parcial (`PreToolUse`; sin verificar en vivo) | parcial | ✅ | parcial (según evento mapeado) | ✅ (`ask`/`deny`/`force_ask`; `write_file`/`edit_file`/`read_file` verificados en `agy 1.5.15`) | regla instruccional en `rules/` del target |
| Censura de secretos en la salida (E1.27) | hook `PostToolUse` | ✅ (`updatedToolOutput`, verificado en vivo) | ❌ (no reescribe la salida) | ❌ | ✅ en 2.x (`execute.after`, verificado en vivo en 2.0.32); 1.x sin verificar | parcial (`block` sustituye el resultado; sin verificar en vivo) | ❌ (solo MCP) | ❌ (`PostToolUse` existe en 1.5+, pero no entrega `toolOutput` ni soporta `updatedToolOutput`) | `ask` de lectura en `PreToolUse` |
| Reglas `deny` y `ask` de órdenes (`DENY_RULES`, `ASK_RULES`) | hook `PreToolUse` | ✅ | sin verificar | ✅ con el nombre de Claude Code `PreToolUse`, que recibe `tool_name` y `tool_input`; sin usuario, un `ask` se deniega (verificado en vivo en 1.0.116, también sin interfaz) | `deny` ✅ en `tool.execute.before`, también sin interfaz (verificado en vivo en 2.0.32); un `ask` pasa al permiso de OpenCode (`ctx.permission.assert`), que `opencode run --auto` aprueba sin preguntar | solo con los hooks de ospec aprobados en `/hooks` | `deny` ✅ en `preToolUse`, que Cursor ejecuta antes de `beforeShellExecution` y `beforeReadFile`, también sin interfaz (verificado en vivo en 2026.11.22); fuera de `ospec auto` el lanzador convierte un `ask` en `allow` con aviso, porque `preToolUse` de Cursor no admite `ask` | `deny` ✅; en `agy -p` sin `--mode auto` un `ask` se ejecuta sin preguntar (verificado en vivo en 1.5.18) | en `ospec auto`, la política de la ejecución (§8): verificada en Claude Code, Cursor y OpenCode |
| Git collaboration guard | hook `PreToolUse` | ✅ | ❌ | parcial (`PreToolUse`; sin verificar en vivo) | parcial | ✅ | parcial (según evento mapeado) | ✅ | git hooks locales (`pre-commit`) |
| Estado del CLI (E1.43, E1.46, REQ-hooks-029) | hook `PreToolUse` + revalidación de `ospec close` (solo el estado de un cambio abierto) | ✅ (hook) | ❌ hook | parcial (`PreToolUse`; sin verificar en vivo) | parcial (`tool.execute.before`) | ✅ hook (sin verificar en vivo para `apply_patch`) | parcial (`preToolUse` copiado al instalar; sin verificar para ediciones) | ✅ (`write_file`/`edit_file`/`write_to_file` bloqueados con `deny`; sonda `ospec doctor` verificada en `agy 1.5.15`) | la revalidación de `ospec close` (CLI) vale en los 7 targets para el estado de un cambio abierto; `idd/archive/**` y `.ospec/review-receipts/**` solo tienen el hook |
| No-model-attribution | 3 capas | ✅ (hook+git+regla) | git hook + regla | git hook + regla | git hook + regla | git hook + regla | git hook + regla | git hook + regla | git hook cubre TODOS los targets al instalarse |
| Strict TDD guard | git hook + regla | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — (git hook, host-agnóstico) |
| Valla de turnos de los gates (E1.49, REQ-hooks-030) | hook de fin de turno → `.ospec/turns` | `Stop` (sin verificar en vivo) | `Stop` generado (sin verificar en vivo) | ✅ `agentStop`, que manda `timestamp` como número y corre también sin interfaz; la instalación global nombra el runtime por su ruta absoluta; verificado en vivo en 1.0.116 | ✅ `session.idle` (1.x) y `session.execution.*` (2.x), solo la sesión raíz; verificado en vivo en 1.18.35 y 2.0.32; la instalación, global o de repo, exige el binario `ospec-hooks` | `Stop` global y de repo (`<repo>/.codex/hooks.json` desde la raíz git; Codex lo carga con el proyecto de confianza y los hooks aprobados en `/hooks`; `codex exec` no ejecuta uno sin aprobar, verificado en vivo en 0.162.1, y en `ospec auto` cuenta el conductor) | `stop`, contado en la primera raíz existente de `workspace_roots` (sin verificar en vivo); `cursor-agent -p` no dispara `stop` (verificado en vivo en 2026.10.19), y en `ospec auto` cuenta el conductor | `Stop` (sin verificar en vivo) | sin cuenta, toda respuesta `user` queda `user-unverified`; no bloquea |
| Seguir un cambio IDD abierto (E1.51, REQ-hooks-034) | hook de fin de turno: una petición por huella, sin gates abiertos | ✅ bloqueo `decision: "block"`; la razón llega como «Stop hook feedback» y el turno siguiente lleva `stop_hook_active` (verificado en vivo en 2.1.325); calla mientras `background_tasks` o `session_crons` traen una lista no vacía (E1.112; campos del esquema de `Stop` en 2.1.337, sin verificar en vivo) | bloqueo dentro de `hookSpecificOutput`, con `--host vscode` (sin verificar en vivo) | bloqueo `decision: "block"` en `agentStop`, con `--host github-copilot` (sin verificar en vivo) | el plugin manda la razón como prompt (`promptAsync` en 1.x, `ctx.session.prompt` en 2.x); en 2.0.32 el Stop pide seguir en un turno real (verificado en vivo con `opencode run --standalone`, que termina tras el primer turno, así que el turno de continuación no se observó) | bloqueo solo con `decision` y `reason` (sin verificar en vivo) | `followup_message` (sin verificar en vivo) | `decision: "continue"` (omite reanudación si `fullyIdle: false` o `terminationReason != NO_TOOL_CALL`) | `DISABLE_IDD_NUDGE=true` lo apaga; sin huella, aviso y `continue`; una pregunta registrada con el gate `user-decision` lo calla en todos los hosts, y esperar una tarea en segundo plano solo en Claude Code y Antigravity (los demás no la informan y piden seguir) |
| Cambios IDD abiertos al empezar (E1.51, REQ-hooks-034) | `SessionStart` → contexto del modelo | ✅ `additionalContext` (verificado en vivo en 2.1.325); también al reanudar y compactar | `additionalContext`, solo en conversaciones nuevas (sin verificar en vivo) | `additionalContext` en el nivel superior, con `--host github-copilot` (sin verificar en vivo) | ✅ entrada de instrucciones en 2.x, en `session.created` y en el primer prompt de cada sesión raíz, también con `opencode run --standalone` en frío y al reanudar en un proceso nuevo (verificado en vivo en 2.0.32 y 2.5.1; sin verificar en vivo en Windows); `noReply` en 1.x (sin verificar en vivo) | al principio de `additionalContext` (sin verificar en vivo) | `additional_context` del primer `beforeSubmitPrompt` de la conversación (sin verificar en vivo) | `injectSteps` (contexto accionable al modelo y aviso al usuario en `metadata.user_markdown`) | la traza `.ospec/session/latest.md` sigue nombrando el cambio y su paso |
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
| `opencode` | instructional | unavailable | Plugin maps session start and pre-tool use, not SubagentStop. |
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

**Topes y avisos (E1.131).** El encargo de cada ítem y cada mensaje que escribe el conductor terminan con los turnos que le quedan al ítem y, con tope de gasto, lo que queda de él, igual en todos los hosts. El tope de tiempo de un turno sigue fijo en 60 minutos en todos: en los 31 turnos medidos el 2026-12-15 en Claude Code la mediana fue 6,3 minutos, el p90 16,7 y el máximo 36,1. Un turno cortado por ese tope cuenta como error del host, y el mensaje siguiente dice a la sesión si fue un corte o un error y que ejecute `ospec next`. Como cada turno lleva `OSPEC_AUTO_SESSION`, la sesión de cualquier host avisa de un problema que no puede resolver con `ospec auto alert --reason "<problema>"`, que deja `alert.json` en el directorio de la ejecución; al terminar el turno la ejecución para en ese ítem como `blocked at alert`.

**Permisos (E1.111, REQ-hooks-035).** Cada turno lleva `OSPEC_AUTO_SESSION`, el directorio de la ejecución, en el entorno del host, y con esa marca el guard de ospec decide igual en todos los hosts que ejecutan sus hooks: un `deny` nunca corre; un `ask` crítico (las `ASK_RULES`, leer o escribir un secreto, un commit en la rama por defecto) se deniega y deja la orden en `.ospec/auto/<run>/permission-requests.jsonl`, y al terminar el turno la ejecución para como `blocked at permission` con cada orden y su motivo; un `ask` que solo avisa (el presupuesto de tokens, la deriva de specs, un commit con el árbol sucio) deja solo su aviso, sin decisión, y el host decide con sus permisos, como en el resto de órdenes. Como la sesión también puede escribir ese fichero, la ejecución solo muestra una orden si el guard de ospec la sigue parando, con el motivo del guard y los caracteres de control escapados, y deja cada llamada completa en `.ospec/auto/<run>/permission-block.json`. `ospec auto resume --allow` aprueba exactamente esas llamadas solo para el turno siguiente, con la clave de cada una (su herramienta y cada valor de su entrada, salvo la descripción libre de una orden) en `OSPEC_AUTO_ALLOW`, que nunca se escribe en disco; `--answer` sin `--allow` las rechaza y lleva tu respuesta a la sesión. Un aviso nunca tapa un `ask` crítico de la misma llamada. Sin la marca, como en una sesión interactiva en el mismo repositorio, el guard no cambia.

**Cursor.** Cursor pasa cada orden por `preToolUse` y después por `beforeShellExecution`, y cada lectura por `preToolUse` y después por `beforeReadFile`. El lanzador da a los dos hooks la misma llamada: la orden y su directorio, sin el `timeout` que elige el modelo y que `beforeShellExecution` no recibe, o la ruta leída. Así, una llamada aprobada pasa por los dos, y la misma orden en otro directorio vuelve a pararse. `cursor-agent -p --trust` ejecuta sin interfaz los hooks de `~/.cursor/hooks.json` y los de `.cursor/hooks.json` del repositorio. Antes del primer turno, y al reanudar, la ejecución prueba el hook `preToolUse` de ospec de esos ficheros con una orden crítica que nunca corre. Si ninguno la deniega dejando su petición, no arranca (`host-guard`): es lo que pasa sin ospec en Cursor o con una instalación anterior a esta política, que deja pasar la orden con un aviso. Actualízala con `npm run setup:cursor`. Si se agota el plan de Cursor, `cursor-agent` sale con 1 y lo dice solo por stderr; la ejecución para entonces como `paused`.

**OpenCode.** El plugin de ospec guarda cada llamada en `tool.execute.before` con el binario `ospec-hooks`, y la marca le llega en el entorno de `opencode run`. Una orden es `shell` con `{command}`. OpenCode carga los plugins de `plugin/` y `plugins/` de su directorio del usuario (`$XDG_CONFIG_HOME/opencode` o `~/.config/opencode`), de `OPENCODE_CONFIG_DIR` y de `.opencode/` del repositorio, pero aplica una sola copia por `id`: con la del usuario y la del repositorio, solo la del usuario. Antes del primer turno, y al reanudar, la ejecución prueba con una orden crítica que nunca corre el binario de cada copia de ospec, encontrado como lo encuentra el plugin desde la ruta de la copia y desde su ruta real, si llega por un enlace. Si no hay ninguna copia, si una no es el plugin que ospec genera para OpenCode 2.x (con su `setup` y su hook `execute.before`), si no lleva su propio binario (el plugin usaría entonces el `ospec-hooks` del `PATH`) o si uno de esos binarios no deniega la orden dejando su petición, no arranca (`host-guard`). Es lo que pasa con una instalación anterior a esta política: responde `ask`, que el plugin convierte en el permiso de OpenCode, y `--auto` lo aprueba. Actualízala con `npm run setup:opencode`.

**Antigravity.** Los hooks `PreToolUse` corren `ospec-antigravity-hook.js` con la marca en el entorno de `agy --print`. Para `run_command`, el lanzador quita de `tool_input` el texto libre (`toolSummary`, `toolAction` cuando son cadena), las esperas (`WaitMsBeforeAsync`, `NotificationTimeoutSeconds` cuando son número finito) y el `CommandLine` copiado sin cambios a `command`, manteniendo atados `command`, `Cwd`, `IsDaemon` y el resto de argumentos, de modo que un reintento tras `--allow` no vuelva a bloquearse si cambia el resumen o la espera. Una aprobación explícita de `ospec auto` bajo `OSPEC_AUTO_SESSION` emite `{decision: "allow", reason}` para que también las cuentas con `--mode auto` la honren (en el resto de llamadas y sin la marca sigue escribiendo salida vacía), y cualquier fallo de inspección del lanzador bajo `OSPEC_AUTO_SESSION` responde `deny` en todos los hosts en vez de `force_ask`, que `agy --print` sin `--mode auto` ejecuta sin preguntar. Como un plugin del espacio de trabajo sustituye al global, antes del primer turno y al reanudar la ejecución descubre toda copia de ospec en `~/.gemini/config` y en `.agents`, `.agent`, `_agents` y `_agent` del repositorio (plugins y `hooks.json` sueltos, leídos solo como JSON regular de hasta 1 MiB), comprueba su manifiesto, que ni `~/.gemini/config/config.json` ni `hooks.json` lo desactiven, que cubra todas las herramientas (`*` o `""`) y que ejecute `ospec-antigravity-hook.js` sin abrir una shell, y prueba cada copia con una orden crítica que nunca corre. Si falta o cualquiera falla, no arranca (`host-guard`). Actualízala con `npm run setup:antigravity`.

| Host | Orden normal | `ask` crítico | `deny` | Verificado |
|---|---|---|---|---|
| claude | corre (clasificador del modo `auto`) | se deniega, la ejecución para y tras `--allow` corre | bloqueado | 2.1.330 |
| cursor | corre (`--auto-review`) | se deniega y deja su petición; tras `--allow` pasa por `preToolUse` y por `beforeShellExecution` o `beforeReadFile` (test de contrato con las entradas de Cursor; la ejecución completa tras `--allow`, sin verificar en vivo, porque se agotó el plan de Cursor) | bloqueado | 2026.11.22 |
| opencode | corre (`--auto`) | se deniega y deja su petición; la ejecución para y tras `--allow` corre | bloqueado | 2.0.32 |
| antigravity | corre (`--mode auto` si la cuenta lo tiene; si no, modo por defecto) | se deniega y deja su petición; la ejecución para y tras `--allow` emite `allow` y corre aunque cambien `toolSummary` o `WaitMsBeforeAsync`; un fallo de inspección deniega | bloqueado | 1.5.25 |
| codex, github-copilot | sin verificar con la marca | sin verificar con la marca | ver la fila de las reglas `deny` y `ask` de la tabla de hooks | — |

## 9. Vocabulario de modelos por target (E1.156)

ospec conoce tiers, no modelos ([ADR 0017](architecture/decisions/0017-vocabulario-de-modelos-como-dato.md), que amplía E4.12). Lo que cada host acepta además de texto libre vive en una sola entrada por host de `scripts/lib/model-vocabulary.js`: los niveles de effort de su CLI, los alias que resuelve el propio host, la forma de un alias y la orden que lista sus modelos. Ningún validador lleva una lista de nombres: el mapa del usuario (`~/.config/ospec/models.yaml`) solo exige una línea de 1 a 200 caracteres en cualquier host, y un valor que el host no carga nunca bloquea la instalación. `ospec doctor` revisa en la comprobación `models` de cada host los modelos que el mapa le asigna; sin ninguno, no la hace. Ninguna documentación de Cursor, Codex, GitHub Copilot ni OpenCode dice qué hace el host con un modelo desconocido o retirado.

| Target | Dónde vive su vocabulario | Qué comprueba `ospec doctor` | Un nombre desconocido |
|---|---|---|---|
| claude | los alias de familia en `models.yaml` (`opus`, `sonnet`, `haiku`) y los niveles de `claude --help` en su entrada. Una familia nueva, como `fable`, se asigna con `--model premium=fable` | `info`: su CLI no lista modelos | se escribe tal cual; qué hace Claude Code con él no está verificado |
| codex | el effort de cada tier en `models.yaml` (`model_reasoning_effort`, `model_verbosity`) y los niveles de `model_reasoning_effort` en su entrada: su referencia de configuración nombra `low`, `medium`, `high`, `xhigh`, `max` y `ultra` según el modelo y el cliente, y se conserva `minimal`, de E1.141. Un nivel renombrado o retirado se cambia en esa entrada | `info`. `codex debug models` imprime el catálogo de modelos en JSON y, con `--bundled`, solo el que trae el binario, sin refrescarlo. Su referencia de órdenes no la nombra: está en su código fuente, en `codex-rs/cli/src/main.rs` de la rama main (subcomando `debug`, variante `Models`, «Render the raw model catalog as JSON»; `--bundled`, «Skip refresh and dump only the bundled catalog shipped with this binary»). Es una orden de depuración, no dice si pide sesión iniciada y no se ha verificado en vivo | se escribe tal cual en el TOML del agente |
| opencode | `provider/model` del mapa y `variant` por agente; la orden `opencode models --standalone` en su entrada | `opencode models --standalone`, sin shell y con 30 s: no cambia la configuración del host ni deja procesos; solo escribe los datos propios de OpenCode. Sin `--standalone`, `opencode models` arranca el servicio de OpenCode en segundo plano, que sigue vivo al terminar. Solo cuenta como modelo una línea `<proveedor>/<modelo>` sin espacios, y la lista trae solo los proveedores configurados (antes de `opencode auth login`, los gratuitos de `opencode/*`): compara exacto la parte anterior a `#`, porque la lista no trae variantes, solo cuando la lista trae otros modelos de su proveedor (la parte antes de la primera `/`). `warn` por cada modelo que falta, con `npm run setup:opencode -- --model <tier>=<nuevo>`; `info` por cada tier cuyo proveedor no aparece, con la acción de configurarlo o iniciar sesión, y cuando la CLI no está, falla, se agota, no lista ninguna línea de modelo o es un shim `.cmd` en Windows | el instalador omite el que falta de un proveedor que la lista trae y avisa con el arreglo, y el agente sin `model` hereda el de la sesión padre, como documenta su página de agentes; un modelo de un proveedor que la lista no trae, o cualquiera si no puede listar, se escribe tal cual |
| cursor | el alias del mapa del usuario | `info` | se escribe tal cual. Sus páginas de la CLI y de subagentes redirigen a otro producto, así que ni la forma de listar modelos ni el campo `model` están verificados |
| vscode | el nombre del selector de modelos del mapa (`"gpt-6 Sol (copilot)"`), por agente | `info`: no hay CLI que liste modelos | se escribe tal cual; sin verificar |
| github-copilot | el modelo del mapa, texto libre, y los niveles de `copilot --help` para `--reasoning-effort` en su entrada. Un agente propio no tiene propiedad de effort, así que el effort del perfil no llega a sus agentes, que se lanzan como están definidos; `ospec auto --effort` lo da a la sesión con `--reasoning-effort` | `info`: su documentación no trae orden para listar modelos, solo `/model` en la sesión | se escribe tal cual; un agente sin `model` usa el modelo por defecto |
| antigravity | los alias conocidos (`pro`, `inherit`, `flash`, `flash_lite`), la forma de un alias (minúsculas y `_`) y los niveles de `agy --help` en su entrada | compara con los alias conocidos, porque `agy models` lista solo IDs concretos y nunca los alias del frontmatter (verificado en vivo en agy 1.5.32): `warn` por cada nombre fuera de ellos, con `npm run setup:antigravity -- --model <tier>=<alias>` | con forma de alias se escribe, también uno nuevo, sin cambiar código; si no, como un ID concreto, que hace al cargador saltarse el agente, se omite `model` y el agente usa el de la sesión, igual que con `inherit`. El instalador avisa con el arreglo de un valor sin forma de alias y de un alias que su entrada no conoce, y su resumen muestra `heredado` en el tier que no escribe `model` |

La comprobación solo aparece en un host con modelos asignados en `~/.config/ospec/models.yaml`. Si ese fichero no se puede leer, `ospec doctor` da un único `warn` de `runtime` con la causa y el arreglo, y ningún agente lleva modelo del mapa.

## 10. Mods de Claude Code (E1.80)

Un mod es un módulo que un plugin declara en `modules` de su `hooks/hooks.json` y que Claude Code carga en un entorno propio, sin Node ni red, con la API `$` del motor. La API está en early access y puede cambiar entre versiones. Solo Claude Code tiene mods, y son una capa opcional: ninguna garantía de ospec depende de ellos y los demás targets no tienen equivalente. `ospec-workflow-mod`, el segundo plugin del marketplace `ospec-tools` (REQ-install-048), es el primero: al arrancar la sesión da a `OSPEC_CLAUDE_MOD` su versión para todos los procesos que la sesión lanza, y `ospec doctor` lo muestra en `claude/claude-mod` (REQ-idd-019). Solo lo instala `claude plugin install ospec-workflow-mod@ospec-tools`, que trae también `ospec-workflow` por su dependencia; ningún instalador de ospec lo añade.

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
- E1.82 puede dar `user-dialog` a una respuesta del diálogo. Las `answers` que escribe el modelo no se saltan el diálogo, y el resultado trae las del usuario. Un resultado con `afkTimeoutMs` no es del usuario. `$.ui.ask` no se resuelve por inactividad.
- E1.85 puede asociar la superficie de cada subagente, también en segundo plano, por el `agentId` de su `agent.spawn`.
- Un proceso largo del mod (E1.86, E1.87) va con `$.process.spawn`, que no tiene el tope de 10 minutos de `$.process.run`.
