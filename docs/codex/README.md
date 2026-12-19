# Target Codex: punto de entrada para mantenimiento

Este directorio es la puerta de entrada estable para instalar, diagnosticar y
evolucionar el target Codex. `analisis-fino/roadmap-codex-target.md` conserva la
planificación y las oportunidades; aquí viven los hechos confirmados y el orden
de trabajo reproducible.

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

## Instalación y actualización

`install-codex.js` publica el payload generado a través de **canales nativos separados e idempotentes** (REQ-install-001): MCP global (`codex mcp`), agentes TOML y hooks locales en `hooks.json`. El canal MCP consulta `codex mcp list --json`, compara `command` + `args`, reutiliza identidades equivalentes aunque tengan otro nombre y no sobrescribe colisiones de nombre. La instalación por repositorio no ejecuta este canal y preserva `<repo>/.codex/config.toml` byte a byte.

### Instalación global (agentes y runtime en `~/.codex`)

```powershell
npm run build:codex        # genera dist/codex/ (payload publicado)
npm run setup:codex        # === npm run install:codex
```

`setup:codex`/`install:codex` sin argumentos:

1. Construye y valida `dist/codex/` (usa `--no-validate` para saltar la
   validación durante una iteración local).
2. Copia el runtime autocontenido a `~/.codex/ospec-workflow/` y sincroniza las skills de los agentes en `~/.agents/skills/` por contenido.
3. Fusiona los cinco eventos de OSpec en `~/.codex/hooks.json`, conservando hooks ajenos.
4. Consulta los MCP globales y registra solo Context7/MarkItDown ausentes con
   nombres compatibles (`context7`, `markitdown`).
5. Sincroniza los archivos `.codex/agents/*.toml` generados a `~/.codex/agents/` y el archivo `AGENTS.md` principal. Si `~/.codex/AGENTS.md` enlaza al archivo regular `~/.agents/AGENTS.md`, conserva el enlace y actualiza solo el bloque del router. También admite que un `CODEX_HOME` alternativo enlace a cualquiera de esos dos archivos regulares. Rechaza otros destinos.

Re-ejecutar `npm run setup:codex` en cualquier momento es seguro: todos los canales convergen al mismo estado final (mismos archivos TOML, hooks registrados y una sola instancia por identidad MCP).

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

Copia `.codex/agents/*.toml` a `<repo-destino>/.codex/agents/`, escribe el router como bloque con marcadores en `<repo-destino>/AGENTS.md` e instala la skill `sdd-orchestrator` junto a sus ficheros `_shared` en `<repo-destino>/.agents/skills/`. La skill nombra esos ficheros con rutas relativas al repositorio, así que se pueden versionar. Preserva cualquier `.codex/config.toml` existente sin modificarlo. Re-ejecutar el mismo comando es idempotente.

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
2. Volver a ejecutar `npm run setup:codex` (instalación global) o
   `npm run install:codex -- <repo-destino>` (instalación local) apuntando al
   payload anterior. Ambos canales son idempotentes: la reinstalación
   sobrescribe `~/.codex/agents/*.toml` (o `<repo-destino>/.codex/agents/`), `AGENTS.md` y el runtime, sin dejar residuos de la versión más nueva.
3. Si se desea deshacer una reparación exitosa, reemplazar
   `~/.codex/config.toml` por el backup indicado por el instalador. Las
   instalaciones locales no requieren esta acción porque nunca reparan config.
