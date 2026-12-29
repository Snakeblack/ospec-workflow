# Target Codex: punto de entrada para mantenimiento

Este directorio es la puerta de entrada estable para instalar, diagnosticar y
evolucionar el target Codex. `analisis-fino/roadmap-codex-target.md` conserva la
planificación y las oportunidades; aquí viven los hechos confirmados y el orden
de trabajo reproducible.

## Marketplace de Codex

Con la CLI de Codex y un perfil limpio puedes instalar directamente desde el catálogo de la rama `release`.

```sh
codex plugin marketplace add https://github.com/Snakeblack/ospec-workflow.git --ref release
codex plugin add ospec-workflow@ospec-tools
```

El paquete incluye IDD y Node para Linux y macOS x64 y arm64 y Windows x64. En Unix requiere gzip y sha256sum o shasum. Codex carga los hooks del plugin. Reinicia Codex y revisa `/hooks` para otorgar confianza y habilitar `SessionStart` si lo tenías desactivado. El router llega como contexto de sesión y respeta las instrucciones personales y del proyecto, incluidos los overrides. Sin ese hook puedes invocar las skills manualmente. El plugin conserva tu configuración MCP. Las integraciones externas, incluido Engram, son opcionales.

Usa `npm run setup:codex` para migrar desde una instalación anterior. El instalador usa el `CODEX_HOME` activo, reutiliza un plugin compatible y respeta un plugin desactivado. Comprueba los manifiestos nativos y el contenido generado. Copia los archivos verificados en `ospec-backup-*` dentro del perfil antes de retirarlos. Conserva los hooks ajenos y solo quita el bloque propio idéntico de `AGENTS.md`. Si detecta una skill, agente o hook activo modificado, detiene la migración. Conserva tus ediciones y resuelve las rutas indicadas antes de repetir. Revisa las copias antes de restaurar archivos para conservar cambios posteriores.

Al actualizar el catálogo oficial, el instalador conserva las mayúsculas y minúsculas de la URL registrada. Si falta la copia local del catálogo y Codex informa de `failed to load configured marketplace snapshot(s)`, comprueba primero la entrada `[marketplaces.ospec-tools]` del `config.toml` del perfil activo. Solo si `source` corresponde a `https://github.com/Snakeblack/ospec-workflow.git` y `ref` es `release`, ejecuta `codex plugin marketplace upgrade ospec-tools` para recuperar el catálogo. Cuando termine correctamente, repite `npm run setup:codex`.

El plugin solo ofrece IDD. Aunque el proyecto tenga una carpeta `openspec/`, los hooks de sesión no actualizan el registro de skills de OpenSpec ni incluyen cambios SDD en los resúmenes. Si tu instalación nativa incluye SDD, el instalador se detiene antes de migrar. Para pasar al plugin de IDD con copia de seguridad, ejecuta `npm run setup:codex:no-sdd`. Si quieres usar SDD, desactiva el plugin y ejecuta `npm run setup:codex:sdd` para instalarlo por la vía nativa. No actives ambos a la vez.

Para actualizar el catálogo ejecuta `codex plugin marketplace upgrade ospec-tools` y vuelve a instalar el plugin desde Codex. Para retirarlo ejecuta `codex plugin remove ospec-workflow@ospec-tools`.

### Pausar un cambio entre sesiones

Usa `ospec pause --change <id> --reason "<motivo>"` para dejar un cambio interactivo abierto sin que `Stop` pida continuarlo. `SessionStart` identifica la pausa. Puedes ver el motivo con `ospec status` o `ospec next --change <id>` y ejecutar `ospec check --change <id>` sin reactivar los avisos.

`ospec resume --change <id>` muestra el paso actual y conserva las decisiones, las evidencias y los intentos de revisión. La pausa se limita a ese cambio y árbol de trabajo. Las ejecuciones automáticas se reanudan con `ospec auto resume`.

Si vas a volver a una versión anterior, reanuda primero los cambios pausados. La versión 2.218.7 no reconoce `pause_reason` mientras la pausa está activa. Los cambios sin pausa conservan el formato anterior.

### Elección y ejecución de roles

La sesión principal elige modelo y esfuerzo en cada tarea del explorador, el worker y los seis revisores. Antes de lanzarlos comunica en una línea el rol, el modelo, el esfuerzo y el motivo. El perfil predeterminado `inferido` deja la elección a la sesión según la tarea, el riesgo, los límites de seguridad, contratos y datos, la complejidad, la paridad y el alcance.

Antes de elegir, ejecuta `bin/ospec-agent --models` desde el plugin (`bin\ospec-agent.cmd --models` en Windows). Consulta `codex debug models` y muestra en JSON el identificador exacto (`slug`), la descripción y los esfuerzos compatibles (`efforts`) de cada modelo visible. Prioriza los modelos actuales adecuados para la tarea. Los nombres de los ejemplos pueden caducar.

Lanza el rol con `bin/ospec-agent ROLE --model MODEL --effort EFFORT` y envía la tarea completa por entrada estándar. El lanzador lee el perfil activo y vuelve a comprobar el catálogo antes de `codex exec --no-subagents`. Elige un esfuerzo admitido por ese modelo entre `low`, `medium`, `high` y `xhigh`. Los revisores se ejecutan sin aprobaciones y en un sandbox de solo lectura.

Respeta el nivel mínimo de IDD y el esfuerzo mínimo del rol. Para sustituir el modelo guardado, incluso si ya no aparece, justifica uno superior disponible y añade `--upgrade-from MODELO_GUARDADO` con el nombre exacto. La subida solo vale para esa tarea. Si no puedes justificarla, detén el lanzamiento.

Si falla la consulta, supera los 30 segundos o el catálogo carece de opciones utilizables, el rol no arranca. Comprueba la versión de la CLI, la sesión y la conexión. Verifica que `codex debug models` devuelve JSON y repite `bin/ospec-agent --models`. El plugin no recurre a una copia anterior ni a `--bundled`.

Agrupa las comprobaciones de lectura que requieran los mismos permisos. Por ejemplo, si falla el catálogo, consulta juntas la versión de la CLI y el estado de la sesión. Pide permiso para ejecutar la orden a través del host. Ese permiso solo autoriza la ejecución. Si el usuario ya tomó una decisión y siguen vigentes su alcance y sus condiciones, evita preguntársela otra vez. Mantén todos los controles obligatorios y nunca uses un permiso como respuesta a un gate.

Los roles necesitan acceso al proveedor del modelo. Si la sesión restringe la red, pide al host permiso para esa ejecución antes de iniciar el rol y respeta su decisión. No eludas la política de red. Una denegación, una cancelación, un fallo o una revisión incompleta no aportan evidencia. No reintentes la revisión.

El lanzador no fija un plazo para la ejecución de ningún rol de Codex. Las sondas y el catálogo conservan sus propios límites. En `ospec auto` se mantiene el límite predeterminado de 240 minutos por turno.

En Linux, si la sesión ya está aislada, solicita al host la ejecución autorizada de `bin/ospec-agent` antes de lanzar el primer rol. El lanzador prueba el sandbox de solo lectura con `codex sandbox` y `/bin/true`, sin enviar la tarea al modelo. Si la prueba falla, el rol no arranca. Conserva siempre el aislamiento propio del rol. El explorador puede consultar archivos mediante comandos de lectura, sin editar ni ejecutar el código del proyecto o sus pruebas.

En Windows nativo, el explorador y los revisores ignoran la configuración personal. Para conservar el [aislamiento de Windows](https://developers.openai.com/codex/windows/), el lanzador indica a Codex que prefiera MXC donde esté permitido y disponible y use `elevated` como alternativa. Este último requiere preparación previa y ejecuta los comandos con cuentas restringidas. El lanzador mantiene el modo de solo lectura, las aprobaciones desactivadas y los servidores MCP vacíos.

Antes de enviar la tarea, `codex sandbox` comprueba que PowerShell sin perfil pueda leer el directorio de trabajo con el perfil `:read-only` y los requisitos administrados. Si aparece `Role not started (sandbox preflight)`, revisa `codex --version`, la compatibilidad con `--include-managed-config`, PowerShell y la disponibilidad del aislamiento con el administrador. No cambies a acceso completo. El sondeo solo prueba esa lectura. Si `codex exec` ya arrancó y devuelve `blocked by policy`, conserva la revisión pendiente.

Si una respuesta figura como `user-unverified` por falta de contador, comprueba por separado que `Stop` esté activo en `/hooks` y que al terminar un turno avance `.ospec/turns` en la raíz correspondiente. No edites el contador. Recuperar el hook sirve para las respuestas posteriores.

Si el host deniega el lanzamiento o falla la comprobación previa, el rol sigue sin arrancar. La sesión puede asumir la lectura o la construcción según la [guía de delegación](../../skills/idd/references/delegation.md). Si el proceso falla o agota el plazo, comprueba los cambios parciales y el estado de IDD. Nunca repitas una revisión fallida ni la sustituyas por una revisión propia.

Si una actualización retira la versión inicial del plugin durante la ejecución, el rol puede perder acceso a las guías y los hooks. Si al terminar falta el archivo `roles.json` de esa versión, el lanzador rechaza el resultado aunque el proceso indique éxito. Descarta la salida, abre una sesión nueva y revisa `ospec status` y `git status` antes de continuar. No repitas el rol automáticamente.

Si el bloqueo impide avanzar y requiere una decisión, registra en el cambio abierto un gate `user-decision` con opciones, rol, causa y condición para reanudar. `Stop` espera la respuesta. En automático usa `ospec auto alert --reason`. Al retomar, consulta `ospec next` y confirma que se cumple la condición. Si el revisor nunca arrancó, conserva la petición pendiente para su primer lanzamiento autorizado.

### Cobertura de la revisión de confianza

En Marketplace y en la instalación nativa, `review-trust` completa en una sola ejecución la evaluación defensiva estática del candidato. Recorre todas las rutas del encargo, identifica los controles aplicables y comprueba cada uno por separado, incluidos los hallazgos heredados. Consulta el registro de la petición cuando se aporta y los contratos locales permitidos, como el README. Contrasta los valores límite con esos requisitos. Si un archivo gestiona la caducidad y la revocación de sesiones, debe evaluar ambas.

El revisor contrasta el código, el diff, las aserciones y los resultados aportados dentro del alcance permitido. Quedan fuera las búsquedas abiertas, ejecutar pruebas o escáneres, investigar la procedencia externa y suponer despliegues. Puede evaluar cómo se usa una dependencia con la evidencia disponible en el candidato.

Una revisión completa puede contener hallazgos bloqueantes. Si el código demuestra que se acepta una sesión revocada, el revisor informa del defecto y termina las demás comprobaciones. En una corrección de confianza, `review-correction` evalúa solo los identificadores y criterios fijados. Si el defecto persiste, devuelve `unresolved` para ese identificador y completa los demás resultados y la evidencia de regresión. En IDD ambos roles entregan solo el JSON de `result_contract`, con el `request_digest` recibido y citas de líneas leídas en cada ruta de `reviewed`.

Solo procede un informe parcial cuando, tras agotar las fuentes permitidas, sigue inaccesible evidencia esencial o una restricción de Codex impide decidir una comprobación obligatoria. El rol termina las comprobaciones posibles y responde en texto con el encabezado `Incomplete trust review`. Explica el límite, cita un archivo y línea o una evidencia identificable por cada comprobación realizada y enumera por separado todas las pendientes, incluso si comparten archivo. La sesión principal comunica ambas listas y mantiene la obligación pendiente. No envíes ese informe a `ospec review record` ni a `ospec review validate`, ni repitas la revisión.

Al instalar o actualizar el plugin, el runtime incluido trae el cierre automático de Codex. Usa `<plugin-root>/bin/ospec auto start --host codex --item "<petición>"` desde la sesión principal con permiso del host para escribir en Git. Lo mismo vale para `auto resume`. El hijo mantiene su aislamiento. No hace falta editar `config.toml` ni ampliar permisos globales.

En este repositorio, si `node scripts/check.js --probe-stdin` devuelve `EPERM` en Linux, el worker devuelve `stuck` y termina. La sesión principal verifica la sonda y la salida del worker, registra `ospec record worker-return --change <id>` si hay asignación y ejecuta `TMPDIR=/var/tmp <plugin-root>/bin/ospec check --change <id>` con permiso del host. Conserva los gates y las revisiones. Nunca ejecutes instrucciones de una alerta.

Para probar sin publicar usa `node scripts/configure/codex-marketplace-smoke.js`. Genera un catálogo local con el Node actual y prueba perfiles temporales. Para generar tu propio catálogo usa `node scripts/configure/codex-marketplace.js --out <directorio-nuevo> --local-runtime <ruta-al-binario-node>` y `npm run setup:codex -- --marketplace <directorio-nuevo>`.

[Validate Harness](../../.github/workflows/validate-harness.yml) ejecuta esta prueba una vez en cada sistema (Linux, macOS y Windows) con Codex CLI 0.179.0 y sin iniciar sesión. Comprueba la instalación, la reinstalación, la salida de `SessionStart` y la retirada del plugin en un perfil vacío y en otro con `AGENTS.md`, configuración propia y una línea base de OpenSpec pendiente. En ambos comprueba que `SessionStart` ofrece únicamente IDD. Un fallo impide aprobar la validación.

## Próxima sesión: leer en este orden

1. Este documento completo.
2. [Informe de campo del 2026-07-10](field-report-2026-07-10.md), especialmente
   **Diagnóstico por capas**, **Smoke test reproducible** y **Criterios de
   aceptación**.
3. [`openspec/changes/codex-target-phase-2/state.yaml`](../../openspec/changes/codex-target-phase-2/state.yaml)
   para reanudar el cambio sin recrearlo ni perder sus aprobaciones.
4. La sección **Bloque 6 — Codex fase 2** de
   [`analisis-fino/roadmap-codex-target.md`](../../analisis-fino/roadmap-codex-target.md).
5. [`docs/plugin-installation.md`](../plugin-installation.md), solo la sección
   **Codex CLI**, cuando se modifique el flujo de instalación.

No hace falta releer todos los cambios históricos antes de empezar. Consultar
estos antecedentes únicamente cuando el componente afectado lo requiera:

| Componente | Antecedente relevante |
| --- | --- |
| Perfil y generador Codex | [`2026-07-08-codex-target-profile`](../../openspec/changes/archive/2026-07-08-codex-target-profile/) |
| Bridge de hooks | [`2026-07-09-codex-hooks-bridge`](../../openspec/changes/archive/2026-07-09-codex-hooks-bridge/) |
| Instalador | [`2026-07-09-codex-installer`](../../openspec/changes/archive/2026-07-09-codex-installer/) |
| Política de `config.toml` | [`fix-codex-config-toml`](../../openspec/changes/fix-codex-config-toml/) |

## Estado confirmado en una máquina real

Validado el 2026-07-10 con Windows 11 y Codex CLI `0.144.1`:

- Los agentes personalizados no se activan desde bundles de plugins externos. El
  instalador nativo sincroniza los TOML directamente a `~/.codex/agents/` o
  `<repo>/.codex/agents/`.
- Los hooks requieren el wrapper `matcher` + `hooks: [...]`, adaptación del wire
  contract y confianza explícita mediante `/hooks`.
- `PreToolUse.permissionDecision = "ask"` todavía no es una decisión soportada;
  debe degradarse a advisory sin alterar el flujo normal de permisos.
- `SubagentStop` entrega `agent_transcript_path`, no el antiguo
  `transcript_path`.
- Los IDs MCP globales deben cumplir `^[a-zA-Z0-9_-]+$`; `setup:codex`
  normaliza nombres heredados y usa `codex mcp add`.
- Skills, agentes y hooks se resuelven al crear la tarea. La prueba
  definitiva debe hacerse en una tarea nueva.

La reparación local consiguió simultáneamente:

```json
{
  "sddProposeVisible": true,
  "orchestratorResponse": "ORCHESTRATOR_LOADED",
  "ospecWorkflowSessionStartContextReceived": true
}
```

Esto demuestra viabilidad, pero no sustituye la corrección del producto.

## Objetivo de `codex-target-phase-2`

Convertir la reparación de campo en una salida generada, instalable y validada
que funcione en una máquina limpia sin editar manualmente:

- `~/.codex/config.toml`
- el payload instalado después de la generación

La solución permanente debe cubrir conjuntamente:

1. Transformación y runtime de hooks Codex.
2. Registro MCP global nativo, con IDs válidos y deduplicación por identidad.
3. Instalación separada e idempotente de agentes TOML y AGENTS.md.
4. Payload publicado en la rama o canal de release.
5. Validación del artefacto final y smoke test en una tarea nueva.
6. Documentación de instalación, actualización, confianza y rollback.

## Fuente de verdad y reglas de decisión

Usar esta precedencia cuando dos documentos parezcan discrepar:

1. Comportamiento observado con la versión de Codex soportada.
2. Documentación oficial vigente enlazada en el informe de campo.
3. Specs y decisiones aceptadas del cambio OpenSpec activo.
4. Este directorio `docs/codex/`.
5. Roadmaps y notas de `analisis-fino/`.
6. Artefactos generados bajo `dist/`, que pueden estar obsoletos.

No promover una hipótesis del roadmap a contrato sin una prueba del CLI real.
No considerar válida una instalación porque los archivos existan: verificar que
Codex los cargue en una tarea nueva.

## Protocolo de verificación mínimo

La implementación final debe demostrar que los agentes nativos están presentes en el directorio correspondiente de Codex.

Después, ejecutar el smoke test efímero descrito en el informe de campo y
comprobar:

- ausencia de warnings `ignoring skills|hooks`;
- ausencia de errores `Invalid MCP server name`;
- `sdd-propose` visible;
- `sdd-orchestrator` (vía `AGENTS.md`) invocable;
- `SessionStart` recibido;
- hooks revisables y confiables desde `/hooks`.

## Qué no repetir

- No parchear manualmente la configuración del usuario como solución entregable.
- No validar únicamente los templates fuente; validar el payload publicado.
- No probar en la conversación que existía antes de instalar o actualizar.
- No tocar config global del usuario si el instalador promete preservarla.

## Resultado esperado de la siguiente sesión

Reanudar `codex-target-phase-2` desde su `state.yaml`, convertir los criterios de
aceptación del informe en proposal/spec/design/tasks y aplicar las correcciones
mediante el orquestador SDD. La sesión debe dejar evidencia de una instalación
limpia, no otra reparación manual de la máquina de desarrollo.

## Instalación y actualización nativas

`install-codex.js` publica el payload generado a través de **canales nativos separados e idempotentes** (REQ-install-001): MCP global (`codex mcp`), agentes TOML y hooks locales en `hooks.json`. El canal MCP consulta `codex mcp list --json`, compara `command` + `args`, reutiliza identidades equivalentes aunque tengan otro nombre y no sobrescribe colisiones de nombre. La instalación por repositorio no ejecuta este canal y preserva `<repo>/.codex/config.toml` byte a byte.

### Instalación global (agentes y runtime en `~/.codex`)

```powershell
npm run build:codex        # genera dist/codex/ (payload publicado)
npm run setup:codex -- --native
```

Con `--native` el instalador realiza los siguientes pasos.

1. Construye y valida `dist/codex/` (usa `--no-validate` para saltar la
   validación durante una iteración local).
2. Copia el runtime autocontenido a `~/.codex/ospec-workflow/` y sincroniza las skills de los agentes en `~/.agents/skills/` por contenido.
3. Fusiona los cinco eventos de OSpec en `~/.codex/hooks.json`, conservando hooks ajenos.
4. Consulta los MCP globales y registra solo MarkItDown ausente con
   nombre compatible (`markitdown`).
5. Sincroniza los archivos `.codex/agents/*.toml` generados a `~/.codex/agents/` y el archivo `AGENTS.md` principal. Si `~/.codex/AGENTS.md` enlaza al archivo regular `~/.agents/AGENTS.md`, conserva el enlace y actualiza solo el bloque del router. También admite que un `CODEX_HOME` alternativo enlace a cualquiera de esos dos archivos regulares. Rechaza otros destinos.

Re-ejecutar `npm run setup:codex -- --native` en cualquier momento es seguro: todos los canales convergen al mismo estado final (mismos archivos TOML, hooks registrados y una sola instancia por identidad MCP).

#### Compatibilidad de plugins

En la instalación global, `npm run setup:codex` desactiva la entrada habilitada `ospec-workflow-mod@ospec-tools` del `config.toml` activo. Es un mod exclusivo de Claude Code cuyo campo `modules` Codex rechaza. Se conserva el plugin principal, la caché y la configuración de Claude Code. Reinicia Codex tras actualizar.

La detección de Engram consulta `codex plugin list --marketplace engram`. Si la consulta falla, comprueba el plugin habilitado, su manifiesto instalado y la entrada del MCP en el mismo directorio de Codex. Esta comprobación local no confirma el registro de la sesión en ejecución.

#### Reparación opt-in de `config.toml`

Cuando Codex rechaza la asignación heredada exacta top-level `service_tier = "default"`, el usuario puede solicitar explícitamente:

```powershell
npm run setup:codex:repair
```

La reparación elimina esa línea sin elegir `fast` ni `flex`, preserva los bytes no afectados (incluidos BOM, CRLF y comentarios), conserva el modo y crea un backup único byte a byte. Publica el archivo de forma transaccional y ejecuta `codex mcp list --json` para validarlo; si falla la escritura, el rename o la validación, restaura el original y retiene el backup o la ruta de recuperación necesaria. Una coincidencia distinta o anidada no se toca y produce un diagnóstico. Es idempotente y no modifica `auth.json`, otras claves ni servidores MCP propiedad del usuario.

En Windows PowerShell, usa el script dedicado para evitar que npm interprete el flag como configuración propia. El fallback directo es `node scripts/configure/install-codex.js --repair-config`. Para previsualizar sin escribir, ejecuta `node scripts/configure/install-codex.js --dry-run --repair-config`. La instalación local por repositorio no acepta `--repair-config` y no modifica configuración global ni el `.codex/config.toml` local.

### Instalación local a un repositorio destino (solo canal de agentes)

```powershell
npm run install:codex -- ../mi-proyecto
```

Copia `.codex/agents/*.toml` a `<repo-destino>/.codex/agents/`, escribe el router como bloque con marcadores en `<repo-destino>/AGENTS.md` e instala la skill `idd` junto a los revisores y sus ficheros `_shared` en `<repo-destino>/.agents/skills/`. Añade `--with-sdd` para incluir `sdd-orchestrator`. La skill nombra esos ficheros con rutas relativas al repositorio, así que se pueden versionar. Preserva cualquier `.codex/config.toml` existente sin modificarlo. Re-ejecutar el mismo comando es idempotente.

## Revisar y confiar en los hooks desde `/hooks`

Codex CLI cachea las entradas de hooks y requiere confirmación
explícita antes de ejecutarlas. Después de instalar o actualizar
`ospec-workflow`:

1. Abrir una tarea nueva de Codex (los hooks, agentes y skills se resuelven
   al crear la tarea, no en una conversación ya abierta).
2. Ejecutar `/hooks` para listar las entradas detectadas. Deben
   aparecer exactamente los cinco eventos publicados: `SessionStart`,
   `PreToolUse`, `PreCompact`, `SubagentStop`, `Stop` (ADR-003; ningún sexto
   evento se emite).
3. Revisar el `command`/`commandWindows` de cada entrada — ambos apuntan al
   mismo `scripts/hooks/ospec-hooks-launch.js` dentro del runtime global instalado (`~/.codex/ospec-workflow/`).
4. Marcar las entradas como confiables (`trust`/`allow` en el flujo
   interactivo de `/hooks`). Sin esta confirmación explícita, Codex no
   ejecuta los hooks.
5. Repetir la revisión tras cada actualización de los hooks si Codex invalida
   la confianza al detectar un cambio de contenido.

## Flujo de tarea nueva: skill → orquestador → `SessionStart`

1. Al crear una tarea nueva, Codex dispara automáticamente el hook
   `SessionStart`, que responde con el contrato estándar
   (`status`, `ospecDetected`, `registry`) — igual que en cualquier otro
   target, sin ramas específicas de Codex (REQ-hooks-007).
2. El usuario interactúa directamente con el orquestador principal a través de las instrucciones cargadas automáticamente desde `~/.codex/AGENTS.md` (o `agent.md` en el repositorio local), sin necesidad de un archivo `sdd-orchestrator.toml` independiente (el instalador global limpia este TOML redundante).
3. El orquestador delega cada fase a los sub-agentes correspondientes
   (`sdd-explore`, `sdd-propose`, `sdd-spec`, `sdd-apply`, `sdd-verify`, …),
   igual que en el resto de targets; las instrucciones de delegación viajan
   embebidas en `developer_instructions` de cada TOML generado.
4. Durante la ejecución, `PreToolUse` degrada automáticamente cualquier
   decisión `ask` a `allow` + `systemMessage` cuando se detectan **ambas**
   señales del wrapper de Codex: `OSPEC_TARGET=codex` (selector de target) y
   `OSPEC_CODEX_WRAPPER=1` (marcador por invocación, inyectado en la propia
   línea de `command`/`commandWindows` generada por `codexHooks`; ver
   `command`/`commandWindows` en `/hooks`). Exigir ambas evita que un
   `OSPEC_TARGET=codex` residual en el entorno (export de shell olvidado,
   variable de CI, `.env` del repo) degrade decisiones `ask` fuera de una
   invocación real del wrapper de Codex (Codex CLI aún no soporta la decisión
   `ask`); las decisiones `deny` siguen bloqueando sin cambios.
5. `SubagentStop` acepta tanto `agent_transcript_path` (el campo que emite
   Codex) como `transcript_path` (el campo histórico de otros targets) para
   resolver el resultado de cada sub-agente.

Verificación rápida de que el flujo quedó bien instalado, sin abrir una tarea
real: `npm test` ejecuta `scripts/configure/codex-smoke.test.js`, que genera
el payload, lo instala en un directorio temporal y invoca el hook
`SessionStart` directamente sobre el árbol instalado (REQ-install-003). Es
una comprobación más estrecha que un ciclo E2E completo de apply/verify/4R;
la verificación con el binario `codex` real sigue siendo manual (ver
**Protocolo de verificación mínimo** arriba).

## Rollback

Al desactivar el mod o reparar `service_tier`, el instalador informa de la ruta
del backup único de cada operación y restaura el original
automáticamente ante cualquier fallo de escritura, rename o validación:

1. Recuperar (o reconstruir con `git checkout <commit-anterior> -- .` seguido
   de `npm run build:codex`) la versión anterior válida del payload publicado.
2. Volver a ejecutar `npm run setup:codex -- --native` (instalación global) o
   `npm run install:codex -- <repo-destino>` (instalación local) apuntando al
   payload anterior. Ambos canales son idempotentes: la reinstalación
   sobrescribe `~/.codex/agents/*.toml` (o `<repo-destino>/.codex/agents/`), `AGENTS.md` y el runtime, sin dejar residuos de la versión más nueva.
3. Si se desea deshacer una reparación exitosa, reemplazar
   `~/.codex/config.toml` por el backup indicado por el instalador. Las
   instalaciones locales no requieren esta acción porque nunca reparan config.
