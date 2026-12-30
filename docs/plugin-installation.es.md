# Instalacion del plugin de agentes de VS Code

> [🌐 English](./plugin-installation.md) · **Español**

Este repositorio se instala como un VS Code Agent Plugin. No es un flujo de extension de VS Code.

Los Agent Plugins estan en vista previa. Antes de instalar, revisa el contenido del plugin porque puede incluir hooks y servidores MCP que ejecutan codigo localmente.

## Que proporciona este plugin

El repositorio mantiene dos manifiestos sincronizados: `.plugin.json` es el manifiesto canonico para VS Code/direct-load y `.claude-plugin/plugin.json` conserva la forma esperada por la distribucion Claude generada (y es la fuente que lee el generador). Edita siempre el canonico primero; ambos deben coincidir y `scripts/manifest-sync.test.js` lo verifica en CI.

| Area | Fuente | Que proporciona |
| --- | --- | --- |
| Protocolo IDD | `skills/idd/` y `scripts/ospec.js` | El flujo por defecto: el router manda cada cambio de código a la skill `idd`, que lo lleva con el CLI `ospec` hasta que `ospec close` termina bien. |
| Agentes | `agents/` | Los revisores de solo lectura `review-*` que comparten IDD y SDD; con el paquete SDD, el orquestador y los agentes de fase `sdd-*`. |
| Archivos prompt | `commands/*.prompt.md` | Con el paquete SDD, los archivos prompt `/sdd-*`, como `/sdd-new`, `/sdd-apply` y `/sdd-verify`. |
| Skills | `skills/` | Reglas reutilizables para IDD, revisiones, commits, documentacion y flujos relacionados; con el paquete SDD, las fases SDD. |
| Instrucciones | `rules/` | Archivos de instrucciones incluidos en el plugin y generados por el flujo de creacion de plugins de VS Code. |
| Servidores MCP | `.mcp.json` | Configuracion del servidor MCP: MarkItDown (conversion de documentos). |
| Hooks | `hooks/hooks.json` y `scripts/hooks/` | Scripts locales de Node.js para persistencia de sesion, validacion de uso de herramientas y comprobaciones de artefactos OpenSpec. |

El directorio `.github/instructions/` es solo un espejo del workspace para archivos de instruccion. Las reglas incluidas en el plugin viven en `rules/`.

Las builds generadas y los instaladores dejan fuera el paquete SDD (skills, agentes, comandos y reglas `sdd-*`) salvo que pases `--with-sdd`; ver [Paquete opcional SDD](#paquete-opcional-sdd-todos-los-targets).

## Como instalar en VS Code

VS Code carga el árbol compilado `dist/vscode` desde `chat.pluginLocations`. No puede cargar el source de este repositorio, ni desde disco ni desde la URL de un repositorio Git: el source aún lleva el marcador `{{ospec-cli}}`, que solo sustituye la build, así que el protocolo IDD no puede ejecutar el CLI `ospec`, y lleva todo el paquete SDD.

1. Abre una versión de VS Code que soporte Agent Plugins.
2. Clona el repositorio en local.
3. Ejecuta el script de configuración:
   ```powershell
   npm run setup:vscode
   ```
   Compila el target VS Code en `dist/vscode`, sustituye los directorios del runtime y de `_shared`, y añade esa ruta a `chat.pluginLocations` en la configuración de usuario de VS Code y VS Code Insiders. Añade `--with-sdd` para el paquete SDD.
4. Recarga VS Code, abre la vista de Agent Plugins y confirma que `ospec-workflow` está habilitado.
5. Tras hacer pull, ejecuta `npm run reload:vscode` y recarga VS Code.

Entrada resultante en `settings.json`:

```json
{
  "chat.pluginLocations": [
    "C:\\dev\\ospec-workflow\\dist\\vscode"
  ]
}
```

Deja una sola entrada de `ospec-workflow`. `node scripts/ospec.js doctor --target vscode` avisa de varias builds registradas, de una entrada que carga el checkout fuente, de una entrada cuya ruta ya no existe y de entradas de `chat.agentFilesLocations` que cargan dos veces los agentes del plugin.

Lista de comprobación de confianza antes de habilitarlo:

- Confirma que `dist/vscode/.claude-plugin/plugin.json` apunta solo a los activos esperados del plugin.
- Revisa `dist/vscode/hooks/hooks.json` porque inicia scripts locales de Node.js.
- Revisa `dist/vscode/scripts/hooks/` porque esos scripts se ejecutan en eventos de hook.
- Revisa `.mcp.json` porque puede iniciar procesos locales para servidores MCP.

El soporte de plugins puede estar deshabilitado por la política de la organización. Si la UI de Agent Plugins o los ajustes no aparecen, revisa tu versión de VS Code y la configuración administrada por tu organización.

## Generar para otros targets con configure

El repositorio usa VS Code Agent Plugin como formato canonico. Cada target, `vscode` incluido, se genera en su propio árbol bajo `dist/` sin modificar el origen.

```powershell
# Claude Code: carga temporal de una sesion
node scripts/configure/cli.js --target claude --out dist/claude

# Claude Code: instalacion persistente con marketplace local
node scripts/configure/claude-marketplace.js

# Codex CLI (construcción local)
node scripts/configure/cli.js --target codex --out dist/codex

# Codex CLI (instalación global)
npm run setup:codex

# GitHub Copilot CLI (construcción local)
node scripts/configure/cli.js --target github-copilot --out dist/github-copilot

# GitHub Copilot CLI (instalación global)
npm run setup:copilot

# opencode (construcción local)
node scripts/configure/cli.js --target opencode --out dist/opencode

# opencode (instalación global)
npm run setup:opencode

# Cursor IDE (construcción local)
npm run build:cursor
# equivalente: node scripts/configure/cli.js --target cursor --out dist/cursor

# Cursor IDE (instalación global en ~/.cursor)
npm run setup:cursor

# Omitir validacion para inspeccion rapida
node scripts/configure/cli.js --target claude --out dist/claude --no-validate
```

| Target | Salida | Validacion |
| --- | --- | --- |
| `vscode` | Genera `dist/vscode/` con los formatos fuente de agentes/comandos, modelos resueltos y runtime. `setup:vscode` registra ese árbol generado en `chat.pluginLocations`. | `scripts/configure/validate-vscode.js`, ejecutado por la validación de perfiles y por `node scripts/check.js`. |
| `claude` | Renombra `*.agent.md`/`*.prompt.md` a `*.md`, reestructura el manifiesto y los hooks, sustituye nombres de herramientas e incorpora `rules/`. `${input}` y una única entrada distinta `${input:name}` reciben la cadena completa `$ARGUMENTS`; varias entradas nombradas usan `$name` con `arguments:`. Con `--with-sdd`, emite el orquestador como **skill** (`skills/sdd-orchestrator/SKILL.md`). Genera `dist/claude/`, pensado para carga temporal con `claude --plugin-dir`. | `claude plugin validate dist/claude` |
| `claude-marketplace` | Envuelve el arbol Claude en un marketplace local instalable. Genera `dist/claude-marketplace/.claude-plugin/marketplace.json` y coloca el plugin en `dist/claude-marketplace/plugins/ospec-workflow/`. | `claude plugin validate dist/claude-marketplace` y `claude plugin validate dist/claude-marketplace/plugins/ospec-workflow` |
| `codex` | Genera `AGENTS.md`, `.codex/agents/*.toml`, `skills/`, runtime `scripts/` y `hooks.json` nativo. La build por defecto incluye los revisores y la skill IDD; con `--with-sdd`, añade agentes de fase, skills de comandos y la skill `sdd-orchestrator`. `setup:codex` los instala globalmente sin usar plugins ni marketplace. | `scripts/configure/validate-codex.js`, ejecutado por la validacion de perfiles y por `node scripts/check.js`. |
| `github-copilot` | Genera layout `.github/` con agentes, instrucciones, MCP y runtime de hooks para GitHub Copilot CLI / coding agent; con `--with-sdd`, también emite los prompts SDD. | `scripts/configure/validate-github-copilot.js`, ejecutado por la validacion de perfiles y por `node scripts/check.js`. |
| `opencode` | Genera layout `.opencode/` (`agents/`, `instructions/`, `plugins/ospec.js`) mas `opencode.json` (schema + `mcp` + `instructions`) para opencode. Con `--with-sdd`, añade `commands/` y renombra el agente principal `sdd-orchestrator` a `ospec-workflow` para su visualización nativa. Sin hooks de shell: el runtime se puentea con un plugin JS. | `scripts/configure/validate-opencode.js`, ejecutado por la validacion de perfiles y por `node scripts/check.js`. |
| `cursor` | Genera `agents/*.md`, `rules/*.mdc` (las globales con `alwaysApply`, las de ruta con `globs`), `hooks.json` camelCase y runtime. Con `--with-sdd`, también emite `commands/*.md` e incrusta las reglas de `agents/**` en el orquestador. `build:cursor` / `setup:cursor` son el flujo soportado: genera `dist/cursor/` y lo sincroniza en `~/.cursor` expandiendo `__OSPEC_CURSOR_ROOT__`. | `scripts/configure/validate-cursor.js`, ejecutado por la validacion de perfiles y por `node scripts/check.js`. |

Cada arbol generado es **autocontenido**: el generador sigue los `require` desde los hooks e incluye su runtime (`scripts/hooks/` + sus dependencias de `scripts/lib/`), sin tests ni el propio generador.

Validacion local recomendada antes de publicar cambios:

```powershell
node scripts/check.js
```

En Claude Code hay dos salidas distintas:

- `dist/claude`: sirve para carga temporal con `--plugin-dir`.
- `dist/claude-marketplace`: envuelve el plugin Claude en un marketplace local para instalacion persistente entre sesiones.

## Instalar el arbol generado por herramienta

- **VS Code**: `npm run setup:vscode` compila `dist/vscode` y lo registra en `chat.pluginLocations`; ver [Como instalar en VS Code](#como-instalar-en-vs-code).
- **Claude Code temporal**: genera `dist/claude/` y cárgalo con `claude --plugin-dir dist/claude`. Esta vía solo aplica a la sesión actual.
- **Claude Code persistente**: genera `dist/claude-marketplace/`, registra ese marketplace local y despues instala `ospec-workflow@ospec-tools`.
- **GitHub Copilot CLI (Local/Proyecto)**: genera `dist/github-copilot/` y copia su contenido (`.github/`, `.mcp.json` y `scripts/`) en la raiz del repo destino.
- **GitHub Copilot CLI (Global)**: compila, copia y registra todos los agentes, prompts, instrucciones, hooks y skills en el directorio global del usuario (`~/.copilot/`), fusionando la configuración de MCP en `mcp-config.json` de manera automática y permanente para cualquier proyecto. Copilot CLI ejecuta estos hooks personales desde el repositorio en el que trabajas, así que el `hooks/hooks.json` instalado nombra el runtime por su ruta absoluta.
- **Codex CLI (Global)**: compila `dist/codex/`, escribe el router como bloque con marcadores en `~/.codex/AGENTS.md`, instala revisores, la skill IDD y runtime en `~/.codex/` y `~/.agents/skills/`, fusiona sus hooks nativos en `~/.codex/hooks.json` y reutiliza MCPs equivalentes o añade únicamente los ausentes mediante `codex mcp`. Con `--with-sdd`, también instala agentes de fase y skills SDD, incluida `sdd-orchestrator`.
- **Codex CLI (Local/Proyecto)**: `npm run install:codex -- ../mi-proyecto` copia los agentes TOML generados a `<repo>/.codex/agents/` y escribe el router como bloque con marcadores en `<repo>/AGENTS.md`. También instala el protocolo IDD (`idd`) y los revisores a los que despacha (`review-trust`, `review-correction`) con sus ficheros `_shared` en `<repo>/.agents/skills/`, la skill del orquestador con `--with-sdd`, y su propio runtime de `ospec` en `<repo>/.codex/ospec-workflow/`, así que el repositorio sigue IDD sin instalación global. Además añade los hooks de ospec a `<repo>/.codex/hooks.json`, conservando los del repositorio: cada orden busca el runtime desde la raíz git, así que el fin de turno se cuenta en el repositorio. Codex solo los carga cuando el proyecto es de confianza y los apruebas en `/hooks`; si además tienes la instalación global, corren los dos juegos. Esa aprobación cubre la orden, no el runtime de `<repo>/.codex/ospec-workflow/` que ejecuta: revisa los cambios de ese directorio al traer commits de un repositorio que no controlas. Preserva cualquier `config.toml` existente y no copia `.codex-plugin/plugin.json` dentro del repo destino.
- **opencode (Local/Proyecto)**: genera `dist/opencode/` y copia su contenido (`.opencode/`, `opencode.json`, `skills/` y `scripts/`) en la raiz del repo destino. opencode descubre agentes/comandos/instrucciones bajo `.opencode/` y lee `opencode.json` (MCP + instructions); el plugin `.opencode/plugins/ospec.js` puentea el runtime de hooks.
- **opencode (Global)**: compila, copia y registra los agentes, instrucciones y plugins generados en el directorio global del usuario (`~/.config/opencode/`), fusionando la configuración de MCP en `opencode.json` de manera automática y permanente para cualquier proyecto. Con `--with-sdd`, ambos modos de instalación también incluyen comandos y el agente principal renombrado a `ospec-workflow`.
- **Cursor IDE (Global)**: `npm run build:cursor` genera `dist/cursor/`; `npm run setup:cursor` valida y sincroniza ese árbol en `~/.cursor`, expandiendo `__OSPEC_CURSOR_ROOT__` en `hooks.json` a la ruta absoluta (con comillas solo si el `$HOME` tiene espacios) y copiando el binario `ospec-hooks` al runtime gestionado.

### Codex CLI

> **Evidencia de instalación real:** consulta
> [Target Codex: punto de entrada para mantenimiento](codex/README.md) y su
> [informe de campo](codex/field-report-2026-07-10.md)
> para los fallos observados con Codex CLI 0.144.1, el contrato vigente de
> manifiesto/hooks/MCP, la instalación separada de agentes y el smoke test que
> debe superar `codex-target-phase-2`.

#### Instalación global nativa

```powershell
npm run setup:codex
```

Este instalador:
1. Compila y valida `dist/codex/`.
2. Copia el runtime autocontenido a `~/.codex/ospec-workflow/` y sincroniza las skills de los agentes en `~/.agents/skills/` por contenido.
3. Fusiona los cinco eventos de OSpec en `~/.codex/hooks.json`, conservando hooks ajenos.
4. Ejecuta `codex mcp list --json`; deduplica por `command` + `args`, conserva colisiones de nombre y añade solo los servidores ausentes con IDs válidos.
5. No instala ni registra un plugin o marketplace de Codex.

#### Instalación local por repositorio

```powershell
npm run install:codex -- ../mi-proyecto
```

Esta variante escribe el router y los agentes generados:

```text
<repo>/AGENTS.md
<repo>/.codex/agents/*.toml
```

Con `--with-sdd`, también escribe la skill del orquestador y los ficheros `_shared` en `<repo>/.agents/skills/`. Sin flags adicionales, el instalador no crea ni modifica `.codex/config.toml`. Si Codex rechaza la clave heredada exacta `service_tier = "default"`, la instalación global ofrece una reparación explícita:

```powershell
npm run setup:codex:repair
```

En Windows PowerShell, este script dedicado evita depender del forwarding de flags de npm. Si necesitas invocar el instalador directamente, usa `node scripts/configure/install-codex.js --repair-config`; para previsualizar sin escribir, usa `node scripts/configure/install-codex.js --dry-run --repair-config`.

La reparación elimina solo esa asignación top-level, preserva BOM, saltos de línea, comentarios y el modo del resto del archivo, y crea un backup único byte a byte. La escritura se publica de forma transaccional y se valida con el CLI de Codex; ante un fallo de escritura, rename o validación se ejecuta rollback al original y se conserva evidencia recuperable. Otras claves no compatibles quedan intactas y producen un diagnóstico. `auth.json`, otras claves y los MCP propiedad del usuario quedan fuera de alcance. La variante local con `<repo>` rechaza el flag y nunca muta configuración global.

### Claude Code: prueba temporal de una sesion

Usa esta via para validar el plugin generado sin tocar la configuracion global de Claude Code:

```powershell
node scripts/configure/cli.js --target claude --out dist/claude
claude plugin validate dist/claude
claude --plugin-dir dist/claude
```

Desde Claude Code 2.1.336 la validación da un aviso: claude.ai rechaza un plugin con ficheros en `bin/`. Es el esperado, y `--strict` lo convierte en fallo: Claude Code carga el plugin y pone su `bin/` en el PATH de la sesión, que es lo que permite ejecutar allí `ospec` como una sola palabra. Cualquier otro aviso o error es un defecto del árbol generado.

Verificacion dentro de Claude Code:

```text
/plugin
/ospec-workflow:idd <petición>
```

Resultado esperado:

- `ospec-workflow` aparece habilitado durante esa sesion.
- La skill `idd` aparece como skill namespaced del plugin. `--plugin-dir` no instala el bloque del router, así que se entra en IDD con `/ospec-workflow:idd`.
- Con `--with-sdd` en la build, los comandos `/sdd-new`, `/sdd-lite`, `/sdd-continue`, `/sdd-apply`, `/sdd-verify` y `/sdd-archive` estan disponibles y el orquestador aparece como skill namespaced.

### Claude Code: instalacion persistente con marketplace local

Usa esta via cuando quieras que Claude Code recuerde el plugin entre sesiones.

Primero genera el marketplace local:

```powershell
node scripts/configure/claude-marketplace.js
```

Valida el marketplace y el plugin incluido:

```powershell
claude plugin validate dist/claude-marketplace
claude plugin validate dist/claude-marketplace/plugins/ospec-workflow
```

El plugin da el mismo aviso esperado sobre `bin/`.

Añade el marketplace con una ruta local explicita:

```powershell
$marketplace = (Resolve-Path ".\dist\claude-marketplace").ProviderPath
claude plugin marketplace add "$marketplace" --scope user
```

Instala el plugin desde ese marketplace:

```powershell
claude plugin install ospec-workflow@ospec-tools
```

Abre Claude Code normalmente:

```powershell
claude
```

Verifica dentro de la sesion:

```text
/plugin
/reload-plugins
```

Resultado esperado:

- El marketplace `ospec-tools` aparece registrado.
- El plugin `ospec-workflow@ospec-tools` aparece instalado y habilitado.
- La skill `idd` esta disponible sin usar `--plugin-dir`; con `node scripts/configure/claude-marketplace.js --with-sdd`, tambien los comandos SDD y el skill del orquestador.

#### Nota para PowerShell

No uses esta forma:

```powershell
claude plugin marketplace add dist/claude-marketplace --scope user
```

En Windows/PowerShell puede interpretarse como un origen Git/GitHub en lugar de como una ruta local, provocando errores de clonacion SSH como:

```text
Failed to clone marketplace repository
SSH host key is not in your known_hosts file
```

Usa una ruta local explicita:

```powershell
claude plugin marketplace add .\dist\claude-marketplace --scope user
```

O, preferiblemente:

```powershell
$marketplace = (Resolve-Path ".\dist\claude-marketplace").ProviderPath
claude plugin marketplace add "$marketplace" --scope user
```

La estructura esperada del marketplace generado es:

```text
dist/claude-marketplace/
  .claude-plugin/
    marketplace.json
  plugins/
    ospec-workflow/
      .claude-plugin/
        plugin.json
      agents/
      commands/
      skills/
      hooks/
      scripts/
      .mcp.json
    ospec-workflow-mod/
      .claude-plugin/
        plugin.json
      hooks/
        hooks.json
        register.ts
```

#### Mod opcional de Claude Code (`ospec-workflow-mod`)

El marketplace lista también `ospec-workflow-mod`, un plugin opcional con un mod de Claude Code: un módulo que su `hooks/hooks.json` declara en `modules` y que cargan Claude Code 2.1.286 y posteriores. Sobre el prompt pinta una banda con una fila por cambio IDD abierto, leída de `ospec status --json` (el `ospec` del PATH con el que arrancó Claude Code o, si ese no se puede ejecutar, el del plugin `ospec-workflow` que admitieron los hooks de debajo del mod, mientras Claude Code lo liste como cargado y activo: una política por encima del mod que admita `ospec-workflow` sin llamar a `next(e)` tiene que rechazar también `ospec-workflow-mod`, porque el mod no vería una copia de otra carpeta) al arrancar la sesión, tras cada llamada Bash que ejecuta `ospec` y al final de cada turno: `ospec · <cambio> · risk <nivel> · pending <obligaciones> · gate <gate> · failing <check>`, hasta tres filas y después `+N more`, y nada cuando no hay cambio abierto o `ospec` no se puede leer en 10 segundos. Un gate que se abre o un check que pasa a fallar dan un aviso, hasta cuatro por lectura y, desde cinco, tres y uno con la cuenta del resto, por el canal de notificaciones del terminal o, donde no se envía (Desktop, VS Code), con un toast; lo que ya estaba abierto al arrancar la sesión no avisa. En una sesión vinculada con interfaz donde preguntar (no en una ejecución `-p`), tras una llamada Bash que ejecuta `ospec`, hace las preguntas del gate que `ospec next` pone primero en cada cambio abierto en el diálogo propio de Claude Code antes de que el resultado de la llamada llegue al modelo, una vez mientras el gate sigue abierto, también el que ya estaba abierto al arrancar la sesión o detrás de otro gate, un diálogo por pregunta: en `open-facts` y `user-decision` muestra la pregunta tal como la escribió el agente, con sus opciones, la recomendada primero y cada una con su porqué, y acepta texto libre en Other, y una pregunta sin opciones queda para el chat hasta que el agente las da; en cualquier otro gate, cuya respuesta aprueba lo que pregunta, muestra `ospec · <cambio> · <gate>`, la pregunta del gate en el idioma de la sesión y dos opciones que dicen lo que significa cada una, y solo la primera lo resuelve. Registra las respuestas con `ospec record gate --resolve --source user-dialog`, una línea `pregunta → respuesta` por pregunta, con `OSPEC_GATE_DIALOG=1` en el entorno de las lecturas y del registro del mod y, por su entrada estándar (`--stdin`), las respuestas con lo que mostró el diálogo, así que `ospec` las rechaza si el gate cambió entretanto y ningún fichero por lotes del camino (`ospec.cmd` en Windows) vuelve a leer su texto, y el modelo las lee tras el resultado de la llamada: el gate queda resuelto sin terminar el turno, y la valla de turnos conserva la fuente. Si cierras el diálogo, no das una aprobación, el diálogo se resolvió mientras no estabas, el gate cambió entretanto u `ospec` rechaza el registro, el gate queda para el chat, con un aviso; la intención ambigua sigue en texto.

**Encargos de IDD.** El mod añade al final del encargo el cambio, las obligaciones pendientes y una referencia a la petición literal. El worker recibe las rutas de su unidad. Si el rol y la huella identifican una única revisión pendiente, `review-trust` y `review-correction` reciben las rutas del plan en solo lectura. Las rutas que deben revisar siguen siendo las del encargo original. Los demás agentes conservan su encargo.

**Ediciones del worker IDD.** El mod consulta `ospec next` cuando arranca el worker y antes de cada `Edit` o `Write`. Solo permite los archivos exactos de su unidad. Si la ruta queda fuera o no se puede comprobar, el worker debe devolver el control al hilo principal para revisar `worker.paths`.

El hook `PreToolUse` del plugin principal reserva al hilo principal la gestión de la unidad, las respuestas a gates, la revisión, el cierre, el abandono, el lanzamiento de otros agentes y las operaciones de entrega. Una escritura por Bash puede escapar al control de edición. Con o sin mod, `ospec record worker-return` comprueba el diff real y conserva los archivos si encuentra rutas ajenas.

**Vincular el diálogo en Linux.** El primer aviso muestra la clave pública Ed25519 del mod. Confírmala fuera de la sesión por un canal de confianza. El host debe montar un archivo con esa clave (SPKI en base64, una línea) en `/run/ospec-dialog/session.pub`, solo para esta sesión y en modo de solo lectura. Vuelve a ejecutar `ospec next --change <id>`. Renueva el montaje al recargar el mod y retíralo al salir.

El CLI requiere un `procfs` genuino sin sobremontajes en `/proc`, el mapa inicial de identificadores de usuario de Linux y que el proceso carezca de `CAP_SYS_ADMIN` tanto efectiva como permitida. El host debe bloquear los namespaces de usuario sin privilegios (`CLONE_NEWUSER`, mediante seccomp, AppArmor o sysctl) e impedir al agente modificar el origen del montaje, sustituir montajes o procesos de confianza y acceder a la memoria o las comunicaciones privadas del mod. Usa solo mods de confianza. El auxiliar necesita `/usr/bin/env` y `/usr/bin/node`. El CLI comprueba el montaje, dispositivo e inodo del archivo abierto y la firma de la respuesta, no la configuración completa del host. Sin estas garantías, con versiones anteriores o en otras plataformas, deja la decisión para el chat.

Y al arrancar cada sesión da a `OSPEC_CLAUDE_MOD` su versión para todos los procesos que la sesión lanza, así que `ospec doctor` lanzado desde la sesión (`! ospec doctor`) muestra `claude/claude-mod` como `ok`. ospec funciona igual sin él: ninguna garantía depende de él y ningún instalador lo instala.

```powershell
claude plugin install ospec-workflow-mod@ospec-tools
```

Depende de `ospec-workflow`, que la misma orden instala si falta. Actualízalo con `claude plugin update ospec-workflow-mod@ospec-tools`, porque `npm run setup:claude` solo actualiza `ospec-workflow`. Fuera de una sesión de Claude Code, con `claude --safe-mode` o con una Claude Code anterior a 2.1.286, `ospec doctor` lo da como `info`, instalado pero no activo. Las versiones probadas de 2.1.200 a 2.1.285 cargan el plugin sin error e ignoran su módulo. Lo que hace cada versión con los mods, probado en vivo, está en [la matriz de capacidades](target-capabilities.md#10-mods-de-claude-code-e180).

### GitHub Copilot CLI / coding agent

El target `github-copilot` admite dos modalidades de instalación: local (por proyecto) y global (para toda la máquina del usuario).

#### Instalación local (por proyecto)

Genera el árbol nativo:

```powershell
node scripts/configure/cli.js --target github-copilot --out dist/github-copilot
```

Copia el contenido generado en la raíz del repositorio destino:

```text
dist/github-copilot/
  .github/
  .mcp.json
  scripts/
```

O usa el instalador directo de targets:

```powershell
npm run install:copilot -- ../mi-proyecto
```

Verifica que los archivos `.github/` generados quedan en la raíz del repo destino y que los scripts de hooks viajan junto al runtime necesario.

#### Instalación global (para cualquier proyecto)

Instala el plugin de forma permanente a nivel de usuario:

```powershell
npm run setup:copilot
```

*(Si realizas modificaciones y necesitas actualizar la instalación global, puedes re-ejecutar `npm run reload:copilot` o `npm run setup:copilot` indistintamente).*

Este instalador idempotente realiza los siguientes pasos:
1. Compila el target `github-copilot` en `dist/github-copilot/`.
2. Copia el binario compiler hook `ospec-hooks` apropiado para la arquitectura en `scripts/hooks/` (si existe).
3. Copia todas las carpetas generadas (`agents/`, `prompts/`, `instructions/`, `hooks/`, `skills/`, y `scripts/`) al directorio global de configuración de Copilot CLI:
   - **Windows**: `C:\Users\<Usuario>\.copilot\`
   - **Linux/macOS**: `~/.copilot/`
4. Fusiona dinámicamente las configuraciones de servidores MCP de `.mcp.json` con el archivo `mcp-config.json` global de Copilot.

### Codex CLI

El target `codex` permite dos modalidades de instalación: local (por proyecto) y global (para toda la máquina del usuario).

#### Instalación local (por proyecto)

Construye y sincroniza los agentes TOML directamente en la raíz de tu proyecto de destino:

```powershell
npm run install:codex -- ../mi-proyecto
```

Esto copiará los agentes TOML en `.codex/agents/` y no modifica `.codex/config.toml` del proyecto.

#### Instalación global (para cualquier proyecto)

Instala la configuración nativa de Codex de forma permanente a nivel de usuario:

```powershell
npm run setup:codex
```

*(Para actualizarla, vuelve a ejecutar `npm run setup:codex`.)*

Este instalador idempotente realiza los siguientes pasos:
1. Compila el target `codex` en `dist/codex/`.
2. Escribe el router en `~/.codex/AGENTS.md` entre los marcadores `ospec-workflow:router`, conservando tu propio texto (una copia del orquestador anterior a E0.4 se sustituye), y copia todos los agentes TOML, las skills y el runtime de hooks al directorio global de Codex:
   - **Windows**: `C:\Users\<Usuario>\.codex\agents\`
   - **Linux/macOS**: `~/.codex/agents/`
3. Fusiona los hooks nativos de OSpec en `~/.codex/hooks.json` sin sobrescribir hooks ajenos.
4. Registra MarkItDown una sola vez mediante el CLI nativo de Codex, sin sobrescribir entradas preexistentes.
5. No instala ni registra plugins o marketplaces de Codex.

Si el host define `CODEX_HOME`, `setup:codex` instala los agentes, el router y los hooks en ese directorio absoluto; las skills globales siguen en `~/.agents/skills/`. Esto permite usar homes gestionados, como los de Orca, sin modificar Orca. Ejecuta el setup con el mismo `CODEX_HOME` que usa la sesión.

Un home gestionado puede enlazar `AGENTS.md` al archivo regular `~/.codex/AGENTS.md`. El setup conserva ese enlace y actualiza el router en el destino global validado. Los enlaces a otros destinos siguen rechazados.

Los hooks invocan un lanzador Node que fija sus marcadores de Codex dentro del proceso, sin asignaciones específicas de `cmd.exe`, PowerShell o Bash. Reejecutar el setup migra los comandos anteriores, conserva los hooks de terceros y no duplica los de OSpec. Reinicia o reanuda Codex para cargar las nuevas definiciones. Consulta la [evidencia de compatibilidad de shells](testing/codex-hook-shell.tdd.md).

### opencode

El target `opencode` permite dos modalidades de instalación: local (por proyecto) y global (para toda la máquina del usuario). Con `--with-sdd`, ambas modalidades incluyen el agente principal `sdd-orchestrator`, renombrado automáticamente a `ospec-workflow` para integrarse con la interfaz de OpenCode y permitir el autocompletado con la tecla Tab.

#### Instalación local (por proyecto)

Construye y sincroniza la carpeta del plugin directamente en la raíz de tu proyecto de destino:

```powershell
npm run install:opencode -- ../mi-proyecto
```

Esto copiará el árbol `.opencode/`, `opencode.json`, `skills/` y `scripts/` (incluyendo los scripts de los hooks y el binario compiler hook `ospec-hooks.exe` o `ospec-hooks` de `release/dist/`). El plugin solo ejecuta ese binario, así que sin él la instalación falla: ejecuta antes `npm run build:hooks`. Un `--dry-run` solo avisa.

#### Instalación global (para cualquier proyecto)

Instala el plugin de forma permanente a nivel de usuario:

```powershell
npm run setup:opencode
```

*(Si realizas modificaciones y necesitas actualizar la instalación global, puedes re-ejecutar `npm run reload:opencode` o `npm run setup:opencode` indistintamente).*

Este instalador idempotente realiza los siguientes pasos:
1. Compila el target `opencode` en `dist/opencode/`.
2. Copia el binario compiler hook `ospec-hooks` apropiado para la arquitectura en `release/dist/`; sin él la instalación falla.
3. Copia todas las carpetas generadas (`agents/`, `commands/`, `instructions/`, `plugins/`, `skills/`, `scripts/`, y `release/`) al directorio global de configuración de OpenCode:
   - **Windows**: `C:\Users\<Usuario>\.config\opencode\`
   - **Linux/macOS**: `~/.config/opencode/`
4. Registra las reglas globales en un bloque de `AGENTS.md` y retira el patrón antiguo `instructions/*.md`.

En proyecto y en global, el instalador edita `opencode.jsonc` si existe o `opencode.json` en su defecto. Conserva los comentarios, el BOM y CRLF. Si ya hay un servidor MCP con el mismo nombre, conserva el tuyo y avisa. Solo actualiza o retira servidores propios sin modificar. La definición global V1 de MarkItDown migra de a4 a a7 solo si coincide exactamente con la original distribuida.

Antes de reemplazar un archivo guarda una copia fechada `*.bak` en `~/.cache/ospec-workflow/` (`%USERPROFILE%\.cache\ospec-workflow` en Windows). Puede contener credenciales. Para restaurarla, copia su contenido al archivo original. Si la configuración no cambia, tampoco se genera una copia.

El plugin resuelve `ospec-hooks` primero desde `release/dist/` junto a la instalación global, después desde el layout local del proyecto y solo como último recurso desde `PATH`. No hace falta añadir el directorio del binario a `PATH` para una instalación gestionada.

Esto permite que `ospec-workflow` y todos sus comandos/skills estén disponibles al presionar **Tab** en cualquier repositorio abierto en OpenCode.

### Cursor IDE

El target `cursor` instala de forma nativa en el home global de Cursor (`~/.cursor`). No hay instalación repo-local `.cursor/` en este cambio.

```powershell
npm run build:cursor
npm run setup:cursor
```

*(Para actualizar, vuelve a ejecutar `npm run setup:cursor` o `npm run reload:cursor`.)*

Este instalador idempotente:
1. Compila y valida `dist/cursor/` con `runConfigure({ target: "cursor", validate: true })`.
2. Aplica `assertCursorPathSafe` sobre `~/.cursor` (permite `$HOME/.cursor`; rechaza raíz del FS, symlinks y escapes canónicos).
3. Sincroniza el árbol generado por comparación de contenido (preserva archivos de usuario ajenos).
4. Escribe `hooks.json` con `__OSPEC_CURSOR_ROOT__` ya expandido a la ruta absoluta en slashes POSIX (comillas solo si el path tiene espacios).
5. Copia el binario `ospec-hooks` a `~/.cursor/scripts/hooks/` cuando existe en `release/dist/`.
6. `--dry-run` valida y no escribe nada bajo `~/.cursor`.

### Antigravity (`agy` CLI / App)

El target `antigravity` se instala como plugin nativo de Antigravity en `~/.gemini/config/plugins/ospec-workflow` (y también en la raíz Windows detectada bajo WSL), o en un repositorio con `--workspace <repo>` (`<repo>/.agents/plugins/ospec-workflow`).

```bash
npm run build:antigravity
npm run setup:antigravity
# O plugin por workspace (rutas de runtime relativas y portables, sin cambios globales):
node scripts/configure/install-antigravity.js --workspace /ruta/al/repo
```

Este instalador idempotente compila y valida `dist/antigravity/` (`.antigravity-plugin/plugin.json`, `assets/logo.svg`, hooks relativos `./scripts/hooks/ospec-antigravity-hook.js`, nombres de tools AGY 1.5+, aislamiento de subagentes `review-*`, globs `**/` en reglas, skills planas de meta-comandos SDD con `--with-sdd` y alias de tier nativos `pro`/`inherit`/`flash`/`flash_lite`), sincroniza el plugin con journal de rollback y renderiza las rutas de runtime/shared. Al actualizar desde una instalación heredada suelta en `~/.gemini/config`, el setup global migra y limpia atómicamente solo los archivos propios heredados y los grupos `ospec-*` de `hooks.json` (preservando archivos de usuario, `mcp_config.json`, hooks ajenos y `--with-sdd`). Usa `--model <tier>=<alias>` para sobrescribir un tier con un alias de tier (`pro`, `inherit`, `flash`, `flash_lite` u otro más nuevo), o `--dry-run` para validar sin escribir.

## Paquete opcional SDD (todos los targets)
El modo SDD (las skills y agentes `sdd-*` con el orquestador, los comandos `/sdd-*` y las reglas `sdd-*`) no se instala por defecto. Añade `--with-sdd` a cualquier instalador o build para incluirlo (`npm run setup:claude -- --with-sdd`, `node scripts/configure/install-codex.js --with-sdd`, `node scripts/configure/cli.js --target claude --with-sdd`) o usa los scripts fijos `npm run setup:<target>:sdd` / `npm run setup:<target>:no-sdd`; el instalador TUI lo ofrece como paquete «Modo SDD». Una reinstalación sin el flag conserva SDD si la instalación anterior lo traía (según su manifiesto de propiedad o su directorio de agentes) y lo avisa; `--no-sdd` lo quita, y los dos flags juntos son un error de uso. Los agentes `review-*`, `skills/_shared/` y el runtime se quedan en toda instalación porque IDD los usa. Si pides SDD sin el paquete, el router te pide reinstalar con `--with-sdd`.

El marketplace de Claude publicado en la rama `release` es la build por defecto, sin SDD. Para usar SDD en Claude Code, instala desde un checkout con `npm run setup:claude -- --with-sdd`.

> **PowerShell:** el shim `npm.ps1` se traga el separador `--`, así que `npm run setup:codex -- --no-sdd` falla ahí con `EUNKNOWNCONFIG`. Usa los scripts fijos (`npm run setup:codex:no-sdd`, `npm run setup:codex:sdd`), `npm.cmd run setup:codex -- --no-sdd` o entrecomilla el separador (`npm run setup:codex '--' --no-sdd`). Sin ningún separador npm toma el flag como suyo y lo rechaza. `setup:claude --dry-run` construye y valida en un directorio temporal y no instala nada.

## Paquete opcional de extras (todos los targets)
`issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day` y `stack-webmcp` no se instalan por defecto. Añade `--with-extras` a cualquier instalador para incluirlas (`npm run setup:claude -- --with-extras`, `node scripts/configure/install-codex.js --with-extras`). Cada instalación elimina lo que la nueva build ya no trae, así que volver a ejecutar un instalador sin el flag las desinstala.

## Memoria de sesión con Engram (todos los targets)
Los instaladores comprueban el binario de Engram, el MCP y el protocolo de memoria del target antes y después del setup. No ejecutan `engram doctor` ni recorren el almacén de memoria. Para pedir ese diagnóstico, ejecuta `node scripts/ospec.js doctor` desde este checkout, o `node <runtime>/scripts/ospec.js doctor` desde un proyecto consumidor.

Cada `npm run setup:<target>` (Claude, Codex, Antigravity, opencode, Cursor, VS Code, Copilot CLI) configura [Engram](https://github.com/Gentleman-Programming/engram) automáticamente si el binario `engram` está en el PATH. Para ello ejecuta el `engram setup <agente>` oficial (`claude-code`, `codex`, `antigravity-cli`, `opencode`, `cursor`, `vscode-copilot`). Copilot CLI no tiene setup oficial, así que en su caso el instalador añade una entrada `engram mcp` a `~/.copilot/mcp-config.json`. El paso es idempotente y fail-open, y nunca cambia el código de salida de la instalación. Para omitirlo, usa `--no-engram` (`npm run setup:codex -- --no-engram`). Sin el binario, el instalador solo muestra cómo instalarlo.

Si el binario informa de una versión publicada, el paso también pregunta a GitHub por la última release de Engram (límite de tres segundos). Si hay una más nueva, muestra las dos versiones y cómo actualizar: `brew upgrade --formula gentleman-programming/tap/engram` si se instaló con Homebrew (el nombre completo evita que Homebrew 7 cargue el cask antiguo `engram` del tap), `go install …/cmd/engram@latest` si está en `GOBIN` o `GOPATH/bin`, o la página de la release. Nunca actualiza Engram por su cuenta. No muestra nada si Engram está al día o la comprobación falla (sin red, límite de peticiones); `--verbose` muestra el fallo. Para omitir la comprobación, define `ENGRAM_NO_UPDATE_CHECK=1`, la variable que ya respeta Engram, o usa `--no-engram`.
- **Claude Code en modo auto**: para vincular la sesión, el hook `PreToolUse` oficial reescribe la entrada de las herramientas de escritura de Engram, y el modo auto de Claude Code puede denegar esa llamada sin veredicto ([#475](https://github.com/Snakeblack/ospec-workflow/issues/475)). En cualquier plataforma, con Engram configurado, el instalador añade reglas `permissions.allow` para `mem_save`, `mem_update`, `mem_review`, `mem_save_prompt`, `mem_pin`, `mem_unpin`, `mem_session_summary`, `mem_session_start`, `mem_session_end`, `mem_capture_passive`, `mem_judge` y `mem_compare`, con los prefijos `mcp__engram__` y `mcp__plugin_engram_engram__`, al `settings.json` de `CLAUDE_CONFIG_DIR` (por defecto `~/.claude`). `mem_delete` y `mem_merge_projects` siguen pasando por el clasificador. Una herramienta que tengas en `ask` o `deny` no recibe regla, y `--no-engram` no añade ni quita reglas. `ospec doctor` avisa si falta alguna. Sin el instalador, añade las reglas a mano, por ejemplo `"mcp__engram__mem_save"`.
- **Claude Code en Windows**: una sonda corta de fork en Git Bash decide si se puede desactivar el modo seguro del hook oficial (`ENGRAM_CLAUDE_WINDOWS_BASH_SAFE_MODE=0` en `~/.claude/settings.json`). Ese modo seguro desactiva la captura de prompts y los recordatorios de guardado. Si ya tienes un valor, nunca se sobrescribe. Los hooks oficiales necesitan bash, jq y curl. Los hooks `.sh` del plugin instalado, y los que empiezan por un `bash` o `sh` sin ruta, se lanzan en forma exec con la ruta absoluta de Git Bash (o de un `bash.exe` del `PATH` que no sea el lanzador de WSL), también si Engram ya estaba configurado, para que Windows no los abra con el programa asociado ni los ejecute en WSL. Si solo está el bash de WSL, los hooks se dejan como están y un aviso pide Git Bash.
- **Codex**: el instalador comprueba además `codex-register`, `codex-resolve` y `codex-session-end` con entrada vacía y un timeout de tres segundos por comando. Comprueba compatibilidad del binario sin crear sesiones. La presencia de plugin/MCP y el soporte de esos comandos no confirman el registro de la sesión real. Si un comando no está soportado o no se puede comprobar, se omite el setup y el diagnóstico identifica el comando y su código de salida o error de ejecución. Usa un binario upstream compatible, ejecuta `engram setup codex` en el `CODEX_HOME` activo (incluido el runtime home gestionado por el host) y reinicia o reanuda Codex. Comprueba que `SessionStart` entrega una identidad registrada antes de guardar memoria atribuida al agente; nunca sustituyas el ID de sesión. Engram 3.0.0 con plugin 0.1.5 fallaba esta comprobación en Windows; actualizar el binario y el servidor a [3.2.1](https://github.com/Gentleman-Programming/engram/releases/tag/v3.2.1) restauró la confirmación del hook en la instalación probada. Los límites de verificación están en la [evidencia de la issue #264](testing/engram-codex-runtime.tdd.md).
- **Cursor**: si `~/.cursor/engram-memory-protocol.md` tiene contenido, el instalador escribe `~/.cursor/rules/engram-memory-protocol.mdc` con `alwaysApply: true` (Always Apply, global). Cursor carga esa regla. Un protocolo vacío o ilegible no escribe la regla y avisa, sin fallar la instalación. `--no-engram` no la escribe.
- **Antigravity**: con Engram configurado, `setup:antigravity` añade reglas explícitas `permissions.allow` (`mcp(engram/<tool>)`) para las 23 herramientas no destructivas de lectura y escritura de Engram en `~/.gemini/antigravity-cli/settings.json` (`mem_delete` y `mem_merge_projects` siguen pidiendo confirmación). Se respetan reglas existentes, `mcp(engram/*)` y cualquier herramienta en `ask` o `deny`; `--no-engram` no toca `settings.json`; `ospec doctor --target antigravity` avisa si falta alguna.
- Todos los targets llevan el mismo addendum de memoria SDD, neutral respecto al host. Engram no es autoritativo: `idd/` y el estado de OpenSpec en disco siguen siendo la fuente de verdad.

Si aparece `Hook failed` de forma recurrente, captura desde el host el evento, comando, código de salida y stderr del hook. Un aviso global de `engram doctor --json` no identifica el hook fallido ni confirma el registro de la sesión actual.

## Como verificar que cargaron los agentes y los skills

Empieza por los puntos de entrada visibles y luego inspecciona mas detalle solo si falta algo.

| Entorno | Comprobacion |
| --- | --- |
| VS Code | El plugin aparece en la vista de Agent Plugins y expone los revisores; con el paquete SDD, también los agentes de fase y comandos. |
| Claude Code temporal | Al lanzar con `claude --plugin-dir dist/claude`, `ospec-workflow` aparece en `/plugin` durante esa sesion. |
| Claude Code persistente | Al instalar desde `ospec-workflow@ospec-tools`, el plugin aparece en `/plugin` sin usar `--plugin-dir`. |
| GitHub Copilot CLI (Local) | El repo destino contiene `.github/`, `.mcp.json` y `scripts/` generados. |
| GitHub Copilot CLI (Global) | La carpeta global (`~/.copilot/`) contiene `agents/`, `prompts/`, `instructions/`, `hooks/`, `skills/` y `scripts/` copiados, y `mcp-config.json` tiene la configuración fusionada. |
| opencode (Local) | El repo destino contiene `.opencode/`, `opencode.json`, `skills/` y `scripts/`. Al presionar Tab o escribir su nombre, el agente `ospec-workflow` aparece en la interfaz. |
| opencode (Global) | La carpeta global (`~/.config/opencode/`) contiene `agents/`, `commands/`, `instructions/`, `plugins/`, `skills/` y `scripts/`, y `opencode.json` tiene la configuración fusionada. En cualquier repo, al presionar Tab, el agente `ospec-workflow` aparece en la interfaz. |
| Cursor IDE (Global) | `~/.cursor/` contiene `agents/`, `commands/`, `rules/*.mdc`, `hooks.json` (sin `__OSPEC_CURSOR_ROOT__` sin expandir), `skills/` y `scripts/`. Con Engram configurado, `rules/engram-memory-protocol.mdc` tiene `alwaysApply: true`. |
| Antigravity (Global / Workspace) | `~/.gemini/config/plugins/ospec-workflow/` (o `<repo>/.agents/plugins/ospec-workflow/`) contiene `.antigravity-plugin/plugin.json`, `assets/logo.svg`, `agents/`, `rules/*.instructions.md`, `hooks.json` (rutas relativas `./scripts/hooks/...`), `skills/` y `scripts/`. Comprueba con `agy plugin list`, `agy agents` (solo `sdd-orchestrator` si `--with-sdd`) y `ospec doctor --target antigravity`. |

En Claude Code, si algo no aparece despues de instalar el plugin persistente, ejecuta:

```text
/reload-plugins
```

Y vuelve a revisar:

```text
/plugin
```

## Solucion de problemas

Empieza por `ospec doctor` desde la raíz del proyecto (`<runtime>/bin/ospec doctor`, o
`<runtime>/bin/ospec.cmd doctor` en Windows, y `bin/ospec doctor` en el checkout de
ospec-workflow). Sin `--repair` no escribe nada, e
informa de cada problema con su causa y la acción que lo arregla: una instalación
desfasada o duplicada, hooks que faltan, un bloque del router ausente o desfasado,
`mode: sdd` sin el paquete SDD, un cambio IDD o SDD interrumpido y el comando que lo
reanuda, guardas de hooks desactivadas y Engram. Sale con 1 solo si encuentra un error;
`--json` imprime el resultado y `--target <host>` comprueba solo ese host. `--repair` es el único
modo que escribe: aparta un estado IDD ilegible como `state.yaml.corrupt-<hora>`, y el cambio
se reanuda desde su `.bak` o con `ospec record intent` y el mismo id. Comprueba los
siete hosts: Claude Code, Codex, Cursor, Antigravity, OpenCode, GitHub Copilot CLI y
VS Code, incluidas las instalaciones anteriores al runtime de IDD, los marcadores que un
instalador dejó sin sustituir y las entradas de VS Code que cargan el checkout fuente o
una build desfasada.

## Selección de modelos del instalador

El instalador guiado comienza seleccionando un destino y el preset
**Recomendado**. Elige **Personalizar por fase** para editar una fase cada vez:
la lista admite búsqueda sin distinguir mayúsculas y muestra únicamente los
controles compatibles con el destino y modelo elegidos. GitHub Copilot usa el
mismo catálogo curado que VS Code.

Antigravity admite sus alias de tier resueltos por el host (`pro`, `inherit`, `flash`,
`flash_lite`; defaults `pro`/`inherit`/`flash`) mediante `--model` y la TUI, y cualquier
valor más nuevo con forma de alias. Un ID concreto de modelo nunca se rechaza: como su
cargador descarta el agente que lo lleva, el agente queda sin `model` y usa el modelo de
la sesión; el instalador lo avisa con el arreglo y su resumen muestra ese tier como
`heredado`, y `ospec doctor` también lo avisa. El instalador de OpenCode ejecuta
`opencode models --standalone`, que no cambia la configuración del host ni deja procesos
(solo escribe los datos propios de OpenCode), y omite, con un aviso, el modelo que no
lista mientras lista otros de su proveedor; un modelo de un proveedor que la lista no
trae, como antes de `opencode auth login`, se escribe tal cual. Ningún otro instalador
consulta modelos.

| Sintoma | Causa probable | Que revisar |
| --- | --- | --- |
| Faltan la UI de Agent Plugins | La vista previa de Agent Plugins no esta disponible o la politica la deshabilita. | Confirma que tu version de VS Code soporta Agent Plugins y revisa la politica de tu organizacion. |
| El plugin no aparece desde `chat.pluginLocations` | La ruta apunta a la carpeta equivocada o VS Code no se ha recargado. | Ejecuta `npm run setup:vscode`, que registra `dist/vscode`, y recarga VS Code; `node scripts/ospec.js doctor --target vscode` señala la entrada equivocada. |
| Faltan los archivos prompt | El plugin esta deshabilitado o no se cargaron los activos prompt. | Confirma que `.plugin.json` referencia `commands/` y que el plugin esta habilitado. |
| Falta `sdd-orchestrator` o `/sdd-*` | La instalación se construyó sin el paquete SDD, o no se cargaron los activos de agentes. | Reinstala con `--with-sdd`; si no, confirma que `.plugin.json` referencia `agents/` y que la vista de Agent Plugins no muestra errores. |
| Los skills parecen no estar disponibles | No se cargaron los activos de skills o la peticion no activo un skill. | Confirma que `.plugin.json` referencia `skills/` y vuelve a probar con una peticion de cambio de código (IDD) o una peticion SDD. |
| `ospec check` dice que no hay checks declarados | `idd/config.yaml` no tiene comandos de check. | Sigue el paso `configure-checks` de `ospec next`: aprueba el comando propuesto o indica uno antes de que la skill cree o actualice `checks:`. Conserva la configuración existente; después ejecuta los checks declarados. `ospec doctor` avisa mientras haya un cambio IDD abierto sin ellos. |
| Falta el servidor MCP | MCP esta deshabilitado, bloqueado por la politica o no esta disponible en la version actual. | Revisa los ajustes de MCP/herramientas, la politica de la organizacion y `uv`/`uvx` (MarkItDown). |
| Falla la ejecucion del hook | Problema con Node.js, resolucion de rutas o politica de scripts. | Confirma que Node.js esta en `PATH`, revisa `hooks/hooks.json`, la resolucion de `${PLUGIN_ROOT}` y los scripts de `scripts/hooks/`. |
| No deben ejecutarse hooks | No se permite ejecucion local de codigo en este entorno. | Desactiva el plugin o usa una copia local sin hooks. |

## Politica de versionado

Trata la version del manifiesto del plugin como la version del paquete instalado.

| Tipo de cambio | Guia de version | Ejemplos |
| --- | --- | --- |
| Patch | Correcciones o docs que no cambian el comportamiento del plugin. | Aclarar la instalacion, corregir erratas, mejorar la solucion de problemas. |
| Minor | Cambios de capacidad del plugin compatibles hacia atras. | Agregar un comando, agregar un skill, agregar un hook nuevo con valores seguros por defecto, actualizar la configuracion MCP sin romper el uso existente. |
| Major | Cambios que rompen el comportamiento o la superficie de confianza. | Renombrar comandos, eliminar agentes, cambiar entradas MCP requeridas, sustituir el comportamiento de hooks o cambiar contratos de fases SDD de forma incompatible. |

Flujo de actualizacion para usuarios ya instalados:

1. Revisa el changelog o el diff antes de actualizar, especialmente si cambian `.plugin.json`, `.claude-plugin/plugin.json`, `.mcp.json`, `hooks/hooks.json` o `scripts/hooks/`.
2. Haz pull del repositorio y vuelve a ejecutar el script de configuración de cada target instalado (`npm run reload:vscode` para VS Code).
3. Recarga VS Code.
4. Vuelve a ejecutar las comprobaciones de agente, comandos, MCP y hooks de este documento.

Cuando una version cambie hooks o servidores MCP, indicalo de forma explicita porque cambia la superficie local de ejecucion y confianza.
