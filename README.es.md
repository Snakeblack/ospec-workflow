# ospec-workflow

![ospec-banner.png](docs/banner-op/ospec-banner.png)

[![License: MIT + Commons Clause](https://img.shields.io/badge/License-MIT%20%2B%20Commons%20Clause-blue.svg)](LICENSE)

> [🌐 English](./README.md) · **Español**

## 📖 Leer en inglés / Read this in English

La documentación principal está en inglés. Versiones en inglés de las guías principales:

| Documento | Enlace |
| --- | --- |
| README completo | [README.md](./README.md) |
| Guía de instalación | [docs/plugin-installation.md](./docs/plugin-installation.md) |
| Metodología SDD (modo opcional) | [docs/sdd-metodologia.md](./docs/sdd-metodologia.md) |

La documentación interna de arquitectura y flujos sigue en español en [`docs/`](./docs/README.md).

---

> **Un cambio está hecho cuando la evidencia lo dice, no cuando lo dice el agente.** `ospec-workflow` es un arnés de desarrollo guiado por impacto (IDD, *impact-driven development*) para agentes de programación con IA. Cada cambio de código pasa por el CLI `ospec`: deriva las obligaciones del cambio a partir de lo que toca, registra evidencia solo de ejecuciones que observa y cierra el cambio cuando todas las obligaciones están satisfechas. El desarrollo guiado por especificación (SDD) con OpenSpec sigue disponible como modo opcional.

Nació a partir de [Gentle-ai de Gentleman Programming](https://github.com/Gentleman-Programming/gentle-ai) y desde entonces se ha reescrito: ningún fichero conserva una parte sustancial suya.

---

## IDD: obligaciones según el impacto, evidencia de ejecuciones reales

Un arreglo de una línea y una migración de esquema no necesitan la misma ceremonia. IDD no tiene fases ni documentos que escribir antes; el impacto del cambio decide qué debe:

1. **El impacto decide el trabajo**: `ospec signals` lee los ficheros que toca el cambio (y después el diff real) y activa señales; cada señal añade una obligación.
2. **Evidencia sobre opinión**: una obligación solo se satisface con evidencia que el CLI registra de una ejecución que observa (`ospec run`, `ospec check`, `ospec review`). Decir que los tests pasan no satisface nada.
3. **Preguntar antes de decidir**: el agente solo se detiene en once gates, y solo una respuesta explícita tuya resuelve uno.
4. **El repositorio es la memoria**: cada cambio vive en `idd/<cambio>/state.yaml` (lo gestiona el CLI) y se archiva en `idd/archive/` cuando `ospec close` termina bien.

| Señal | Se activa cuando | Obligación |
| --- | --- | --- |
| `always` | Todo cambio con intención resuelta | `checks-pass`: `ospec check` ejecuta los checks declarados en `idd/config.yaml` sobre el árbol actual; un `ospec run` del único check declarado cuenta como él |
| `bug-fix` | La intención es un bug | `repro-test`: el test de reproducción falla primero y después pasa |
| `strict-tdd` | `strict_tdd: true` en `idd/config.yaml`, salvo en cambios de documentación y refactors | `tdd-red-green`: un par rojo → verde por unidad |
| `untested-product` | La intención es una `feature` o un `bug`, y el diff cambia el código de un fichero de producto, no solo sus comentarios, sin ningún test | `boundary-tests`: un test que añade el diff, con un check que pasa sobre el árbol actual e informa más de cero tests (o ningún recuento); la suite que ya pasaba no es evidencia |
| `public-contract` | El cambio toca rutas de API, esquemas OpenAPI, proto o GraphQL, o lo que publica un `package.json` no privado | `contract-spec-and-test`: el documento de contrato y su test cambian en el diff |
| `persistent-data` | El cambio toca migraciones, SQL o esquemas de ORM | `migration-compat-and-test`: un test de migración con plan de compatibilidad o de vuelta atrás |
| `security-boundary` | El cambio toca autenticación, seguridad, permisos, secretos o credenciales | `trust-review`: una revisión de confianza acotada y de solo lectura |
| `multi-unit-or-decision` | Varias unidades de trabajo o una decisión de diseño registrada | `living-doc`: `idd/<cambio>/change.md` mantiene al día el plan y las decisiones; el CLI los escribe desde `--path` y `--decision "<texto>"` |
| `adr-or-quality-attribute` | `ospec signals --adr <id>` o `--quality <id>` declara los ADR o escenarios de calidad que toca el cambio | `adr-impact-declaration`: `none`, `conforms`, `amends`, `supersedes` o `contradicts` para cada uno; los tres últimos se detienen en `adr-amend-or-contradict`, y una enmienda trae un ADR nuevo que pasa el lint |

Los patrones se adaptan al stack detectado (Node, JVM, .NET, Python, Go) y se amplían en `impact:` de `idd/config.yaml`. Los once gates son `abandon` (`ospec abandon` pide abandonar un cambio sustituido, descartado o abierto por error; tu respuesta lo archiva como abandonado, sin evidencia y sin entrada en el changelog), `ambiguous-intent` (aún no se puede enunciar la aceptación), `kind-change` (un `bug` pasa a `feature`, lo que retira su test de reproducción), `open-facts` (comportamientos que ni la petición ni el código fijan, preguntados todos juntos antes de editar), `irreversible-operation`, `adr-amend-or-contradict`, `review-limit` (se agotaron las trust reviews del cambio; tu respuesta autoriza una más), `checks-changed` (los checks o los ajustes de ceremonia `strict_tdd`, `impact` y `contracts` de `idd/config.yaml` difieren de los de la base del cambio; tu respuesta los aprueba), `contract-removal` (un `refactor` borra de la documentación líneas que solo parecen un contrato, una ruta HTTP o un selector fuera de los documentos de contrato; tu respuesta mantiene el kind para esas líneas), `base-moved` (`ospec record base` pide adelantar la base del cambio a un commit posterior, para que los commits de otro cambio que entraron detrás de su apertura salgan de su diff; tu respuesta la mueve) y `user-decision` (el agente te hace una pregunta que no hace ningún otro gate, y el aviso de fin de turno espera a tu respuesta). Lo que declara el agente no puede bajar la ceremonia: `ospec check` rechaza un cambio `docs` que toca código de producto y un `refactor` que borra una línea de un contrato hasta que la intención se vuelve a registrar con un kind mayor, una cita de una feature debe fijar el comportamiento en la documentación o en un fichero en el que trabaja el cambio, y `boundary-tests` exige código que el diff añade a un test, no un comentario ni un fixture. Tampoco `idd/config.yaml` puede bajarla sin que lo veas: un cambio en sus checks o en sus ajustes de ceremonia espera tu respuesta en `checks-changed`. Cada gate abierto se pregunta antes del trabajo que decide. El agente declara quién respondió (`--source user`, o `user-unverified` si la respuesta le llegó reenviada); el CLI rechaza cualquier otro valor, pero no puede comprobar que la respuesta fuera tuya. Solo una ejecución automática que hayas autorizado puede responder ella misma los hechos abiertos, con la respuesta que el modelo recomendó para cada pregunta (`delegated`, [ADR 0013](docs/architecture/decisions/0013-respuestas-delegadas.md)): `ospec auto start --item "<petición>"...` trabaja en Claude Code, o en Cursor, OpenCode, Codex, GitHub Copilot o Antigravity con `--host`, una cola de peticiones, un cambio por petición en una sesión nueva sin interfaz, hace el commit de cada cambio cerrado y para en cualquier otro gate. Con dos o más fases pendientes en `docs/roadmap.md`, `ospec next` y `ospec close` devuelven esa cola con su orden, y el agente pregunta si se trabaja en interactivo, el modo por defecto, o en automático.

El agente construye el cambio mínimo que cumple la aceptación y elige los tests por riesgo: reglas de negocio, validación, transformaciones no triviales, algoritmos y contratos, con sus caminos de error y de borde. Los tests unitarios son deterministas y no usan red; ningún porcentaje de cobertura sustituye esa elección.

### Foundation: arquitectura antes del primer cambio

Un proyecto nuevo, o una petición para definir la arquitectura de un sistema, empieza con la skill `foundation` en cualquier modo. En IDD, mientras el proyecto no tiene código fuente ni nada bajo `docs/product/` o `docs/architecture/`, `ospec next` y `record intent` la sugieren antes de construir el primer cambio, sin bloquear. Pregunta en rondas de cuatro preguntas como máximo, cada una con una respuesta recomendada, y trabaja como un arquitecto: atributos de calidad como escenarios medibles, la estructura más simple que los cumple (servicios solo por un motivo con nombre) y decisiones aplazadas hasta su último momento responsable. Registra los documentos de producto, un ADR por decisión estructural en `docs/architecture/decisions/` y, con tu aprobación, el `idd/config.yaml` que necesita IDD (checks, Strict TDD, rutas de impacto, documentos de contrato). Un cambio posterior que se aparta de un ADR se detiene en `adr-amend-or-contradict`. Nunca escribe código de aplicación.

La documentación del repositorio sale de la skill `handbook`, también en cualquier modo. Escribe `handbook/`: una guía rápida y una carpeta por grupo de páginas, ordenadas por el manifiesto `handbook/handbook.json` (la etiqueta y el público de cada grupo). Si lo pides, construye también la web Starlight de `web-doc/` a partir de ella. La primera vez pregunta el idioma y si quieres la web; las siguientes actualizan solo las páginas cuyo código cambió.

---

## IDD frente a gentle-ai: bench

IDD se mide contra gentle-ai (su flujo ODD, instalado con Engram) en escenarios fijos con agentes reales, en Claude Code (`claude-sonnet-5-5` y `claude-haiku-5-5`) y en el Antigravity CLI (`gemini-3.8-flash-high`), con un usuario simulado y checks ocultos. En resumen:

- **Calidad: no demostrada.** La regresión empata en todos los bancos y la aceptación difiere como mucho en un check; los defectos escapados solo difieren en checks de hechos ocultos, con una a tres repeticiones y ninguna diferencia significativa (2 frente a 0 en E4.2 da p≈0,49). Los bancos anteriores a E4.6 en Claude con Haiku cargaron Engram solo en el brazo de gentle-ai. Ese, con Engram en los dos brazos, da 9 escapados frente a 3 y un mutation score del 89,6 % frente al 98,4 %, con una repetición. OSP-011 en Claude lo repite con tres repeticiones y un escenario reservado: 4,67 escapados frente a 1,67 sumando medias, no significativo por escenario (p≈0,13). #388 lo repite en agy con Gemini: 9 frente a 7, con p≈0,25, porque allí IDD casi no pregunta.
- **Tokens:** con Claude y tareas pequeñas IDD gasta 0,44 veces lo de gentle-ai con Sonnet y 2,61 veces con Haiku (2,34 veces con tres repeticiones en OSP-011); con Gemini gasta más (2,29 veces en los mismos seis escenarios y 2,63 con tres repeticiones en #388), y más aún en las apps complejas de una página, donde las ejecuciones de IDD que más gastaron dejaron menos defectos (una correlación sobre seis ejecuciones, no una prueba).
- **Matices:** de una a tres repeticiones por escenario, versiones de IDD que cambiaron entre bancos, Engram en un solo brazo antes de E4.6 en Claude, un escenario reservado escrito en la misma sesión que ajustó IDD y solo siete escenarios en los bancos de tres repeticiones. Léelos antes de citar un número.

Tablas completas, modelos, personas, quién gana y por qué: [docs/benchs/bench-idd-vs-gentle-ai.es.md](docs/benchs/bench-idd-vs-gentle-ai.es.md) ([English](docs/benchs/bench-idd-vs-gentle-ai.md)).

---

## Inicio Rápido en 3 Pasos

### 1. Nada que copiar: el instalador añade un router pequeño
Cada instalador añade un router pequeño a las instrucciones que tu host carga en cada petición ([`rules/ospec-router.instructions.md`](rules/ospec-router.instructions.md)). Manda los cambios de código a IDD por defecto, deja directas las preguntas y el trabajo de solo lectura, y entra en SDD **solo** cuando ejecutas un comando `/sdd-*` o pides trabajo guiado por especificación. Claude Code lo recibe como un fichero propio, `~/.claude/rules/ospec-workflow.md`, y Codex nativo como un bloque con marcadores en `AGENTS.md`, junto a tu propio texto; usa `--no-router` para no instalarlo o quitarlo. El marketplace de Claude Code no ejecuta ningún instalador, así que allí lo escribe `! ospec router install` ([Claude Code](#-claude-code-plugin-persistente-y-marketplace)).

### 2. Instalar el Plugin en tu Herramienta
Elige tu target y ejecuta su configurador automático:

| Entorno / Target | Comando de Instalación Rápida | ¿Qué hace? |
| :--- | :--- | :--- |
| **VS Code** | `npm run setup:vscode` | Compila a `dist/vscode` y lo añade a `chat.pluginLocations`. |
| **Claude Code** | `npm run setup:claude` | Compila, valida de forma estricta e instala como plugin persistente. |
| **Copilot CLI** | `npm run setup:copilot` | Compila e instala globalmente en tu máquina (`~/.copilot/`). |
| **opencode** | `npm run setup:opencode` | Compila e instala en la carpeta de OpenCode (`~/.config/opencode/`). |
| **Codex CLI** | `npm run setup:codex` | Instala el plugin de la rama `release` o reutiliza el que ya esté activo. |
| **Cursor** | `npm run setup:cursor` | Compila `dist/cursor`, sincroniza a `~/.cursor/`, configura MCPs y preserva hooks. |
| **Antigravity** | `npm run setup:antigravity` | Compila `dist/antigravity` e instala en `~/.gemini/config/` con manifiesto transaccional. |
| **TUI guiado** | `npm run setup:tui` | Abre el instalador guiado desde este checkout del repositorio. |

### 3. Pide un cambio
Una vez cargado el plugin en tu agente de chat, pide el cambio con tus palabras («haz que la sesión caduque tras 30 minutos de inactividad»). El router lo manda a IDD:
1. **Declara tus checks una vez**: `ospec check` ejecuta los comandos de `checks:` en `idd/config.yaml`. Créalo una vez en la raíz del proyecto:
   ```yaml
   checks:
     test: npm test
   ```
2. **Responde los hechos abiertos**: el agente registra la intención, enumera los comportamientos que la petición deja abiertos y los pregunta todos juntos antes de editar.
3. **Deja que el CLI lo cierre**: el agente sigue el siguiente paso que imprime cada orden de `ospec` (`ospec next` al reanudar) hasta que `ospec close`, o `ospec check --close` cuando el check está listo, termina bien y archiva el cambio en `idd/archive/`. `record intent` declara el plan en la misma llamada. Ramas, commits y PRs siguen siendo decisión tuya.

En Claude Code también puedes entrar en IDD de forma explícita con `/ospec-workflow:idd <petición>`. Para apagar IDD en un proyecto, declara `mode: sdd` en `idd/config.yaml`: el agente trabaja entonces directo y entra en SDD solo si se lo pides. Los cambios SDD en curso terminan en SDD.

### Instalador guiado TUI

Desde un checkout del repositorio, usa Node.js 22+ y Go 1.26+:

```powershell
npm run setup:tui
```

Elige un target, escribe el modelo de cada tier (`premium`, `default`, `cheap` y `session`, que lo normal es dejar vacío) tal como lo nombra el host, revisa el resumen y activa **Install**. Usa las flechas para moverte entre tiers, Enter para continuar, Escape para volver atrás y Ctrl-C para cancelar; en la pantalla de modelos cualquier tecla imprimible forma parte del nombre. Volver atrás conserva lo escrito; cancelar antes de Install no escribe ficheros. Install guarda los modelos en tu configuración de usuario (`~/.config/ospec/models.yaml`, o `%APPDATA%\ospec\models.yaml` en Windows), igual que el `--model <tier>=<modelo>` de un instalador; un tier vacío hereda el modelo de la sesión (Claude usa sus alias). La disponibilidad de modelos y la autenticación del host quedan fuera de este flujo, y los binarios independientes quedan fuera del MVP.

---

## Configuración Detallada por Target

### 🛠️ VS Code (Agent Plugin desde `dist/vscode`)
VS Code carga el árbol compilado, no el source: el source aún lleva marcadores que solo la build sustituye. El paquete SDD queda fuera salvo que pases `--with-sdd`.
```powershell
npm run setup:vscode
```
Compila `dist/vscode` y lo añade a `chat.pluginLocations`. Para actualizar tras un pull, ejecuta `npm run reload:vscode` y recarga VS Code. `node scripts/ospec.js doctor --target vscode` avisa de entradas duplicadas, inexistentes o que cargan el checkout fuente.

### 🤖 Claude Code (Plugin Persistente y Marketplace)
- **Para usuarios finales** (sin clonar el repositorio):
  ```powershell
  claude plugin marketplace add https://github.com/snakeblack/ospec-workflow.git#release
  claude plugin install ospec-workflow@ospec-tools
  ```
  La build del marketplace es la de por defecto: IDD sin el paquete SDD. Para SDD, instala desde un checkout con `npm run setup:claude -- --with-sdd`.
- **Mod opcional** (Claude Code 2.1.286 o posterior): `claude plugin install ospec-workflow-mod@ospec-tools` añade un mod de Claude Code que pinta sobre el prompt una banda con cada cambio IDD abierto (su nivel de riesgo, sus obligaciones pendientes, el gate abierto y los checks que fallan), avisa cuando se abre un gate o falla un check, solo en una sesión vinculada de Linux hace en el diálogo de Claude Code, tras una llamada a `ospec`, las preguntas del gate que `ospec next` pone primero en un cambio, una vez mientras sigue abierto, y registra allí tu respuesta como `user-dialog` sin terminar el turno, y marca cada sesión con `OSPEC_CLAUDE_MOD`, así que `! ospec doctor` lo ve activo. ospec funciona igual sin él, y ningún instalador lo añade; ver la [guía de instalación](docs/plugin-installation.es.md#mod-opcional-de-claude-code-ospec-workflow-mod).
- **El router** (las instrucciones *always-on* que hacen de IDD el flujo por defecto): el marketplace no ejecuta ningún instalador, así que cada arranque de sesión muestra un aviso hasta que escribes `! ospec router install` en Claude Code. Escribe `~/.claude/rules/ospec-workflow.md` (`CLAUDE_CONFIG_DIR` lo mueve), y las actualizaciones del plugin lo refrescan al arrancar la sesión, también tras reinstalar el plugin. Si lo editaste, se queda como está y el arranque te avisa una vez por versión del router, con la orden que lo reemplaza. `! ospec router off` lo quita y calla el aviso, `! ospec router remove` lo quita antes de `claude plugin uninstall` y `! ospec router status` dice cómo está. Para un equipo, `ospec router install --scope project` escribe `.claude/rules/ospec-workflow.md` y declara el marketplace y el plugin en `.claude/settings.json`: commitea ambos; cada compañero sigue instalando el plugin. `npm run setup:claude` escribe el router por sí mismo y mueve el bloque de `~/.claude/CLAUDE.md` que escribían las versiones anteriores.
- **Para desarrollo del plugin** (instalación idempotente local):
  ```powershell
  npm run setup:claude
  ```
  *(Dentro de la sesión de Claude Code, escribe `/reload-plugins` para aplicar cambios).*
- **Memoria de sesión con Engram**: se configura automáticamente si el binario `engram` está en el PATH (`--no-engram` para omitirlo); ver [Memoria de sesión con Engram](#-memoria-de-sesión-con-engram-todos-los-targets).
- **Salida de los instaladores**: cada `npm run setup:<target>` muestra las mismas fases (`✓ [n/N] fase (s)`) y un resumen final; añade `-- --verbose` para ver también la salida de los validadores, del binario de hooks y de la CLI del host.
- **Reconstrucción rápida durante el desarrollo**:
  ```powershell
  npm run reload:claude
  ```

### 💻 GitHub Copilot CLI (Carga Global)
- **Instalación Global (Recomendado)**:
  ```powershell
  npm run setup:copilot
  ```
  *(Esto copia agentes, instrucciones y comandos a `~/.copilot/` y fusiona el archivo `mcp-config.json` global).*
- **Instalación Local (Solo para un proyecto específico)**:
  ```powershell
  npm run install:copilot -- ../mi-proyecto
  ```

### 🧬 opencode
- **Instalación Global (Recomendado)**:
  ```powershell
  npm run setup:opencode
  ```
  *(El agente principal se renombra automáticamente a `ospec-workflow` para facilitar su descubrimiento por autocompletado).*
- **Instalación Local**:
  ```powershell
  npm run install:opencode -- ../mi-proyecto
  ```

### 🧠 Codex CLI
- **Instalación Global (Recomendado)**:
  ```powershell
  npm run setup:codex
  ```
  Instala `ospec-workflow@ospec-tools` desde la rama `release`. Incluye IDD y Node. Reinicia Codex y revisa `/hooks` para activar el router de `SessionStart`. Respeta tu `AGENTS.md` y los plugins desactivados. Si vienes del instalador nativo, conserva una copia antes de retirar los componentes verificados y avisa si encuentra ediciones. Consulta la [instalación directa desde el catálogo](docs/codex/README.md#marketplace-de-codex) para instalar sin npm.
- **Instalación nativa opcional**. Usa `npm run setup:codex -- --native` sin el plugin activo para instalar agentes TOML, registrar MCP y fusionar `hooks.json`.
- **Instalación Local por repositorio**:
  ```powershell
  npm run install:codex -- ../mi-proyecto
  ```
  *(Copia solo `.codex/agents/*.toml` al repo destino y no modifica `.codex/config.toml`.)*

  El instalador por repositorio no altera `.codex/config.toml`. Si Codex rechaza la clave heredada exacta `service_tier = "default"`, la reparación es un opt-in explícito:
  ```powershell
  npm run setup:codex:repair
  ```
  El script dedicado es la ruta recomendada en Windows PowerShell porque no depende del forwarding de flags de npm. Como fallback puede ejecutarse `node scripts/configure/install-codex.js --repair-config`; para previsualizar sin escribir, usa `node scripts/configure/install-codex.js --dry-run --repair-config`.

  La reparación elimina únicamente esa asignación top-level, conserva un backup único byte a byte y restaura el original si falla la escritura, el rename o la validación con Codex. Otras claves no compatibles quedan intactas y producen un diagnóstico. No toca `auth.json`, otras claves ni entradas MCP; la instalación local por repositorio nunca repara configuración global.

### 🖱️ Cursor
- **Instalación Global**:
  ```powershell
  npm run setup:cursor
  ```
  *(Compila `dist/cursor`, sincroniza a `~/.cursor/`, traduce `.mcp.json` y preserva hooks de usuario en `hooks.json`.)*

### 🌌 Antigravity IDE
- **Instalación Global**:
  ```powershell
  npm run setup:antigravity
  ```
  *(Compila `dist/antigravity` con perfiles y validación, desplegando skills, agentes y hooks adaptados en `~/.gemini/config/` con manifiesto transaccional.)*
- **Reconstrucción rápida durante el desarrollo**:
  ```powershell
  npm run reload:antigravity
  ```

Consulta la [guía de instalación](docs/plugin-installation.md) para más detalles sobre la instalación nativa global y el runtime de hooks.

### 🧭 Paquete opcional SDD (todos los targets)
El plugin de Codex solo admite IDD. Para usar SDD, desactiva el plugin y ejecuta `npm run setup:codex:sdd`. Para migrar una instalación nativa con SDD al plugin de IDD con copia de seguridad, ejecuta `npm run setup:codex:no-sdd`. En las instalaciones nativas, el modo SDD (las skills y agentes `sdd-*` con el orquestador, los comandos `/sdd-*` y las reglas `sdd-*`) no se instala por defecto. Añade `--with-sdd` a cualquier instalador para incluirlo (`npm run setup:claude -- --with-sdd`, `node scripts/configure/install-codex.js --native --with-sdd`; en PowerShell, `npm run setup:<target>:sdd` o `:no-sdd`, ver la guía de instalación); el instalador TUI lo ofrece como paquete «Modo SDD». Una reinstalación nativa sin el flag conserva SDD si la instalación anterior lo traía y lo avisa; `--no-sdd` lo quita. Los agentes `review-*`, `skills/_shared/` y el runtime se quedan en toda instalación porque IDD los usa.

### 🧩 Paquete opcional de extras (todos los targets)
`issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day` y `stack-webmcp` no se instalan por defecto. Añade `--with-extras` a cualquier instalador para incluirlas (`npm run setup:claude -- --with-extras`, `node scripts/configure/install-codex.js --native --with-extras`). Cada instalación elimina lo que la nueva build ya no trae, así que volver a ejecutar un instalador sin el flag las desinstala.

### 🧠 Memoria de sesión con Engram (todos los targets)
Cada `npm run setup:<target>` (Claude, Codex, Antigravity, opencode, Cursor, VS Code, Copilot CLI) configura [Engram](https://github.com/Gentleman-Programming/engram) automáticamente si el binario `engram` está en el PATH. Para ello ejecuta el `engram setup <agente>` oficial (`claude-code`, `codex`, `antigravity-cli`, `opencode`, `cursor`, `vscode-copilot`). Copilot CLI no tiene setup oficial, así que en su caso el instalador añade una entrada `engram mcp` a `~/.copilot/mcp-config.json`. El paso es idempotente y fail-open, y nunca cambia el código de salida de la instalación. Para omitirlo, usa `--no-engram` (`npm run setup:codex -- --no-engram`). Sin el binario, el instalador solo muestra cómo instalarlo.
- **Claude Code en modo auto**: para vincular la sesión, el hook `PreToolUse` oficial reescribe la entrada de las herramientas de escritura de Engram, y el modo auto de Claude Code puede denegar esa llamada sin veredicto ([#475](https://github.com/Snakeblack/ospec-workflow/issues/475)). En cualquier plataforma, con Engram configurado, el instalador añade reglas `permissions.allow` para `mem_save`, `mem_update`, `mem_review`, `mem_save_prompt`, `mem_pin`, `mem_unpin`, `mem_session_summary`, `mem_session_start`, `mem_session_end`, `mem_capture_passive`, `mem_judge` y `mem_compare`, con los prefijos `mcp__engram__` y `mcp__plugin_engram_engram__`, al `settings.json` de `CLAUDE_CONFIG_DIR` (por defecto `~/.claude`). `mem_delete` y `mem_merge_projects` siguen pasando por el clasificador. Una herramienta que tengas en `ask` o `deny` no recibe regla, y `--no-engram` no añade ni quita reglas. `ospec doctor` avisa si falta alguna. Sin el instalador, añade las reglas a mano, por ejemplo `"mcp__engram__mem_save"`.
- **Claude Code en Windows**: una sonda corta de fork en Git Bash decide si se puede desactivar el modo seguro del hook oficial (`ENGRAM_CLAUDE_WINDOWS_BASH_SAFE_MODE=0` en `~/.claude/settings.json`). Ese modo seguro desactiva la captura de prompts y los recordatorios de guardado. Si ya tienes un valor, nunca se sobrescribe. Los hooks oficiales necesitan bash, jq y curl. Los hooks `.sh` del plugin instalado, y los que empiezan por un `bash` o `sh` sin ruta, se lanzan en forma exec con la ruta absoluta de Git Bash (o de un `bash.exe` del `PATH` que no sea el lanzador de WSL), también si Engram ya estaba configurado, para que Windows no los abra con el programa asociado ni los ejecute en WSL. Si solo está el bash de WSL, los hooks se dejan como están y un aviso pide Git Bash.
- **Cursor**: si `~/.cursor/engram-memory-protocol.md` tiene contenido, el instalador escribe `~/.cursor/rules/engram-memory-protocol.mdc` con `alwaysApply: true` (Always Apply, global). Cursor carga esa regla.
- Todos los targets llevan el mismo addendum de memoria SDD, neutral respecto al host. Engram no es autoritativo: `idd/` y el estado de OpenSpec en disco siguen siendo la fuente de verdad.

## Qué incluye

| Ruta | Propósito |
| --- | --- |
| `rules/ospec-router.instructions.md` | El router *always-on*: IDD por defecto para cambios de código y SDD solo bajo petición, a través del orquestador del host. Los instaladores lo añaden en todos los targets. |
| `skills/idd/` | El protocolo IDD que carga el router para un cambio de código. |
| `scripts/ospec.js` | El CLI `ospec` (`status`, `next`, `record`, `signals`, `check`, `run`, `review`, `close`), que viaja con el runtime. |
| `bin/ospec`, `bin/ospec.cmd` | Los shims que ejecutan ese CLI con una sola palabra, en cualquier shell; el protocolo IDD nombra el de su plataforma. |
| `idd/` | Configuración IDD (`config.yaml`), cambios en curso y `archive/`, en cada proyecto. |
| `.plugin.json` | Manifiesto **canónico** (VS Code/direct-load). Editá este primero. |
| `.claude-plugin/plugin.json` | Copia de compatibilidad para la distribución Claude; también es la fuente que lee el generador (`scripts/configure/cli.js`). Debe reflejar el canónico — `scripts/manifest-sync.test.js` lo verifica en CI. |
| `agents/` | Los agentes de revisión de IDD (`review-*`) y, para el modo SDD opcional, el orquestador y los agentes `sdd-*` por fase. |
| `commands/` | Los comandos `/sdd-*` del modo SDD opcional y su routing hacia el orquestador. |
| `skills/` | Capacidades bajo demanda y contratos compartidos. |
| `rules/` | El router *always-on*, las reglas de Engram y de atribución, y las reglas `sdd-*` del modo SDD opcional (OpenSpec, Strict TDD). |
| `hooks/` | Declaración de eventos del ciclo de vida del plugin. |
| `scripts/hooks/` | Runtime de los hooks (Node.js) y sus tests. |
| `scripts/lib/` | Librerías compartidas: estado de IDD y de OpenSpec, artifact-store y el núcleo del generador (`frontmatter`, `model-resolver`, `target-transform`, perfiles). |
| `scripts/configure/` | CLI del generador multi-target (`cli.js`), validadores por perfil y fixtures golden. |
| `models.yaml` | Política agente→tier, alias de Claude y effort de Codex por tier; ningún otro nombre de modelo. |
| `profiles/models/` | Perfiles opcionales de routing de modelos (uso directo en VS Code). |
| `docs/` | Documentación detallada de arquitectura y uso. |
| `.mcp.json` | Fuente MCP canónica. Codex no la empaqueta: `setup:codex -- --native` traduce sus entradas al CLI nativo y evita duplicados. |
| `openspec/` | Fuente de verdad versionable de cada cambio SDD (modo SDD opcional). |

## Modo SDD opcional

SDD es un **modo opcional**. IDD es el flujo por defecto y no usa sus fases ni sus ficheros. SDD lleva un cambio por fases planificadas (propuesta, specs, diseño, tareas, apply, verify, archive) con artefactos OpenSpec, para cuando quieras el contrato escrito y aprobado antes de cualquier código. Necesita el paquete instalado (`--with-sdd`) y entra solo cuando ejecutas un comando `/sdd-*` o pides explícitamente trabajo guiado por especificación («hazme un SDD para X»). El agente nunca lo ofrece ni lo arranca por su cuenta, un cambio IDD no pasa a SDD, y un cambio SDD en curso termina en SDD. El resto de esta sección describe ese modo.

### Comandos SDD

| Comando | Uso |
| --- | --- |
| `/sdd-init` | Detecta el proyecto y prepara OpenSpec, testing y registro de skills. |
| `/sdd-baseline` | Siembra openspec/specs/ con specs base del comportamiento existente (repos brownfield, tandas reanudables). |
| `/sdd-reconcile` | Incorpora a la spec base de un dominio los cambios de código ya entregados y no documentados, como delta retroactivo. |
| `/sdd-workspace` | Gestiona la federación multi-repo: atlas (`init`), estado cross-repo (`status`), impacto por contratos (`impact`). |
| `/sdd-new` | Inicia un cambio persistido y selecciona el workflow. |
| `/sdd-lite` | Ejecuta el flujo reducido para cambios pequeños y de bajo riesgo. |
| `/sdd-ff` | Completa la planificación: propuesta, specs, diseño y tareas. |
| `/sdd-continue` | Reanuda la siguiente fase disponible desde OpenSpec. |
| `/sdd-explore` | Investiga una idea sin implementar. |
| `/sdd-clarify` | Relanza o dispara manualmente la fase clarify de un cambio existente. |
| `/sdd-propose` | Define intención, alcance, riesgos y enfoque del cambio. |
| `/sdd-spec` | Escribe requisitos y escenarios verificables. |
| `/sdd-design` | Define arquitectura, flujo de datos y estrategia de testing. |
| `/sdd-tasks` | Divide el cambio en unidades implementables y revisables. |
| `/sdd-apply` | Implementa tareas en tandas revisables. |
| `/sdd-verify` | Comprueba specs, diseño, tareas y evidencia de tests. |
| `/sdd-archive` | Consolida y archiva un cambio verificado. |
| `/sdd-onboard` | Guía un ciclo SDD real sobre el repositorio actual. |

En SDD, la ruta `foundation` delega en el agente `foundation` cuando el proyecto está vacío, y una petición de documentar el repositorio delega en el agente `handbook` (no tiene comando). Los agentes de fase no deben invocarse como un equipo descoordinado: el orquestador conserva el orden y los contratos.

### Flujos SDD

El ciclo completo estándar recorre todas las fases de planificación, implementación y cierre:

```text
propose → spec → design → tasks → apply → verify → archive
```

Pero no todo cambio necesita el ciclo entero. El orquestador evalúa la tabla de routing
(`openspec/config.yaml`) de arriba a abajo y activa la **primera ruta que coincide**.

#### Rutas canónicas

| Ruta | Clasificación | Cuándo | Fases |
| --- | --- | --- | --- |
| **foundation** | normal, high-risk | Proyecto vacío, sin stack ni arquitectura | `foundation` |
| **federated** | normal, high-risk | Workspace multi-repo (`workspace-federated`) | `sdd-workspace` → propose → spec → design → tasks → apply → verify → archive |
| **bugfix** | small, normal | El usuario indica intención explícita de bugfix | `sdd-explore` → tasks → apply → verify → archive |
| **brownfield** | normal, high-risk | Hay código pero `openspec/specs/` está vacío | `sdd-baseline` (en tandas por dominio) |
| **refactor** | small, normal | El usuario indica intención explícita de refactor | design → tasks → apply → verify → archive |
| **hotfix** | trivial, small | Parche de emergencia explícito | apply → verify → archive |
| **standard** | normal, high-risk | Proyecto activo (ruta por defecto) | propose → spec → design → tasks → apply → verify → archive |
| **lite** | trivial, small | Cambio pequeño y de bajo riesgo | propose → tasks → apply → verify → archive |

#### Atajos de entrada

| Comando | Qué hace |
| --- | --- |
| `/sdd-new` | Clasifica el cambio, selecciona la ruta y arranca la primera fase. |
| `/sdd-ff` | Fast-forward de planificación: ejecuta propose → spec → design → tasks sin implementar. |
| `/sdd-lite` | Inicia la ruta lite directamente. |
| `/sdd-continue` | Recupera estado desde `state.yaml` y reanuda la siguiente fase pendiente. |

#### Gates

Algunas rutas incluyen gates que bloquean el avance hasta que se resuelven:

- **clarify** — el orquestador detecta ambigüedad y pide aclaraciones antes de continuar.
- **quality-review-gate** — tras un `sdd-verify` exitoso, ejecuta una clasificación determinista de calidad (Trust, Runtime, Evolution, Efficiency) y un linaje de revisión acotado. El **`4r-review-gate`** heredado solo aplica a linajes `schema_version: 1` en curso.
- **impact** — en rutas federadas, evalúa impacto cross-repo antes de implementar.
- **brownfield-advisory** — informa sobre el estado de baseline antes de ejecutar.

#### Implementación por tandas

`/sdd-apply` trabaja por tandas revisables (fusiona `apply-progress.md`). Cuando el cambio supera el
presupuesto de ~400 líneas, el orquestador propone PRs encadenadas (`stacked-to-main` o
`feature-branch-chain`) o exige una `size:exception` consciente.

#### Modos de ejecución

| Modo | Comportamiento |
| --- | --- |
| **Interactive** (default) | Pausa entre fases para revisar decisiones. |
| **Automatic** | Encadena fases sin pausar, pero nunca evita los gates de riesgo, arquitectura, testing o carga de revisión. |

Detalle completo en [docs/sdd-workflows.md](docs/sdd-workflows.md).

## Runtime y continuidad

Los hooks descargan del prompt tareas repetitivas del ciclo de vida y aplican políticas de seguridad y control:

| Evento | Responsabilidad |
| --- | --- |
| `SessionStart` | Da al modelo cada cambio IDD abierto con su siguiente paso, refresca la caché compacta de skills, ejecuta escaneos de seguridad de **AgentShield** (alertas por archivos `.env` expuestos o credenciales en `.git/config`) y, si el proyecto tiene OpenSpec, avisa de deriva de specs (modo SDD). |
| `PreToolUse` | Bloquea o solicita confirmación para comandos peligrosos e implementa **AgentShield** (bloqueo de claves SSH, `.npmrc`, `.git/config`, y prompts interactivos ante secretos). |
| `PostToolUse` | Censura los secretos de la salida de las herramientas antes de que la vea el modelo. |
| `PreCompact` | Persiste un resumen recuperable antes de compactar contexto y, en Claude Code, da instrucciones al resumen de la compactación. |
| `SubagentStop` | Registra telemetría (tokens y duración) por agente y, para los agentes `sdd-*` del cambio SDD activo, persiste su resultado en su `state.yaml`. Avisa si la resolución de skills se degrada y nunca bloquea el turno. |
| `Stop` | Cuenta el fin del turno en `.ospec/turns`, que sirve de valla a las respuestas de los gates IDD (E1.49), y registra la continuidad mínima de la sesión. Si la sesión movió un cambio IDD abierto cuyo siguiente paso no necesita respuesta del usuario y no hay ningún gate abierto, pide una vez al agente que siga con él (E1.51). |

### Variables de Entorno de Bypass (Harness Gates)

Puedes omitir temporalmente las distintas comprobaciones de seguridad, presupuestos y validadores utilizando las siguientes variables de entorno:

- `DISABLE_AGENT_SHIELD=true`: Desactiva el escaneo y los bloqueos/preguntas de archivos sensibles y credenciales (AgentShield).
- `DISABLE_OSPEC_PRECOMMIT=true`: Desactiva la ejecución local de la validación del espacio de trabajo y Strict TDD en el hook pre-commit de Git.
- `DISABLE_SPEC_DRIFT_GUARD=true` (modo SDD): desactiva el aviso de deriva de specs de OpenSpec en SessionStart y PreToolUse.
- `DISABLE_IDD_NUDGE=true`: desactiva los cambios IDD abiertos que SessionStart da al modelo y la petición de seguir con uno al terminar el turno.

Los hooks ejecutan código nativo (Node.js o ejecutables Go optimizados). `.ospec/cache` y `.ospec/session` son auxiliares; **`idd/` y el estado de OpenSpec en disco siguen siendo la fuente de verdad**.

## Routing de modelos

ospec no trae nombres de modelo, salvo los alias de Claude. Cada agente pertenece a un tier, tú asignas un modelo a cada tier por host con `--model <tier>=<modelo>` o con `npm run setup:tui`, y un tier sin modelo hereda el de la sesión. Para usar el repositorio directamente en VS Code siguen los perfiles locales:

- `default`: fallback de un solo modelo;
- `cheap`: reduce coste en exploración y propuesta;
- `premium`: aumenta razonamiento en diseño y verificación.

Los tiers vienen de `models.yaml`, que asigna uno a cada agente, `review-*` incluidos (`review-change` es premium y los demás revisores default). Los perfiles de `profiles/models/` enrutan los agentes SDD (modo SDD opcional): los `sdd-*` y el agente `foundation`, que solo lista `default.yaml`. Consulta [model-routing.md](docs/model-routing.md).

## Compatibilidad multi-target

El origen canónico está en formato VS Code y se carga directamente, sin transformación.
Para otros targets, un generador puro (`scripts/configure/cli.js`) produce un árbol nativo
y validado en `dist/<target>/` sin tocar el origen:

| Target | Salida |
| --- | --- |
| `vscode` | Identidad canónica: VS Code carga el repositorio tal cual, sin generar `dist/`. |
| `claude` | Árbol `.claude-plugin`: renombra archivos, reestructura manifiesto y hooks, sustituye herramientas (context-aware), reescribe variables de comando, incorpora `rules/` y emite el orquestador como **skill**. Gate: golden fixtures en CI; `claude plugin validate --strict` en Validate Harness y localmente cuando el CLI de Claude está instalado, con el aviso sobre `bin/` como único problema aceptado (Claude Code pone `bin/` en el PATH de la sesión; claude.ai rechaza un plugin que lo tenga). |
| `github-copilot` | Layout `.github/`: agentes a `.github/agents/*.agent.md` (`target: github-copilot`, `vscode/askQuestions`→`ask_user`), comandos a `.github/prompts/*.prompt.md`, reglas a `.github/instructions/*.instructions.md` (con el `applyTo` de origen; las de `agents/**` van dentro del agente orquestador), hooks a `.github/hooks/hooks.json` (schema Copilot) y `.mcp.json` tal cual. Validado por `scripts/configure/validate-github-copilot.js` dentro del flujo de perfiles. |
| `opencode` | Layout `.opencode/` + `opencode.json`: agentes a `.opencode/agents/*.md` (`mode: primary\|subagent`, `tools:` como **mapa**, modelo `provider/model`), comandos a `.opencode/commands/*.md` (conserva `agent:`, args `$1`/`$ARGUMENTS`), reglas a `.opencode/instructions/*.md` referenciadas por `instructions` en `opencode.json`, MCP plegado dentro de `opencode.json` (`mcp` con `type: local\|remote`) y, como opencode no tiene hooks de shell, el runtime se puentea con un plugin JS en `.opencode/plugins/ospec.js`. Validado por `scripts/configure/validate-opencode.js`. |
| `codex` | Layout `.codex-plugin/` + `.codex/agents/*.toml`, sin `.mcp.json` en el bundle: el plugin y los agentes se instalan por separado; `setup:codex -- --native` registra MCPs globales faltantes con IDs válidos y deduplicación por identidad. El generador rechaza `.codex/config.toml`, `.mcp.json` y `mcpServers` dentro del payload. Validado por `scripts/configure/validate-codex.js`. |

```powershell
node scripts/configure/cli.js --target claude          --out dist/claude
node scripts/configure/cli.js --target codex           --out dist/codex
node scripts/configure/cli.js --target github-copilot  --out dist/github-copilot
node scripts/configure/cli.js --target opencode        --out dist/opencode
```

La transform es pura y testeada bajo Strict TDD; el CLI es la capa de IO con un gate de
validación por target (golden fixtures en CI, `claude plugin validate --strict` para `claude` en el job de Ubuntu de Validate Harness y localmente cuando ese CLI está instalado, y validadores Node para GitHub Copilot y opencode). La selección de
modelo se abstrae en tiers (`models.yaml`). Cada árbol generado es **autocontenido**: el generador
sigue los `require` desde los hooks e incluye su runtime (`scripts/hooks/` + sus dependencias de
`scripts/lib/`), sin tests ni el propio generador. Consulta [model-routing.md](docs/model-routing.md)
y la [guía de instalación](docs/plugin-installation.md).

## MCP

La configuración predeterminada se mantiene deliberadamente pequeña:

- Context7 para documentación actualizada de librerías;
- MarkItDown para conversión de documentos.

Los servidores adicionales deben activarse explícitamente. Consulta [mcp-policy.md](docs/mcp-policy.md).

## Garantías del workflow

- **IDD:** un cambio solo está hecho cuando `ospec close` termina bien; las obligaciones solo se satisfacen con evidencia de ejecuciones que observa el CLI.
- **SDD (opcional):** fases y aprobaciones se dan por hechas solo cuando `openspec/changes/<change>/state.yaml` lo dice.
- Strict TDD cuando el proyecto lo activa (`strict_tdd: true` en IDD, un runner compatible en SDD).
- Estado del cambio recuperable desde disco: `idd/<cambio>/` en IDD, `openspec/changes/{change-name}/` en SDD.
- Gates y aprobaciones persistidos en `state.yaml`, resueltos solo con una respuesta explícita, nunca inferidos del historial del chat.
- **SDD:** prompts dinámicos delimitados para separar intención, artefactos, estándares y contexto de aprobación en los subagentes de fase.
- **SDD:** skills resueltas como reglas compactas para controlar el presupuesto de tokens al despachar agentes de fase.
- **Ambos:** cambios organizados en unidades revisables. IDD usa las skills `work-unit-commits` y `chained-pr` cuando el diff supera el presupuesto de revisión; SDD propone PRs encadenadas por encima del presupuesto de ~400 líneas.

## Documentación

| Documento | Contenido |
| --- | --- |
| [ospec-workflow.mretamozo.com](https://ospec-workflow.mretamozo.com) | Web de documentación: portada y guía rápida. |
| [Un cambio de principio a fin](https://ospec-workflow.mretamozo.com/empezar/primer-cambio/) | Un ejemplo real de IDD: qué pides, qué te pregunta y qué ves al cerrar. |
| [Guía IDD](https://ospec-workflow.mretamozo.com/idd/flujo-idd/) | IDD, el flujo por defecto: obligaciones, evidencia, gates y cierre. |
| [Foundation](https://ospec-workflow.mretamozo.com/idd/foundation/) | La arquitectura antes del primer cambio: los ADR y cómo IDD trabaja con el impacto de cada cambio sobre ellos. |
| [Revisión en IDD](https://ospec-workflow.mretamozo.com/idd/revision/) | Qué se revisa en IDD, cuándo y qué no. |
| [Entrega](https://ospec-workflow.mretamozo.com/idd/entrega/) | CHANGELOG, versiones, ramas y snapshot de avance. |
| [Modo SDD (opcional)](https://ospec-workflow.mretamozo.com/sdd/modo-sdd/) | Qué es SDD, cuándo entra y en qué se diferencia de IDD. |
| [docs/README.md](docs/README.md) | Índice y recorrido recomendado. |
| [openspec/specs/idd/spec.md](openspec/specs/idd/spec.md) | Contrato IDD: señales, obligaciones, gates y el CLI `ospec`. |
| [docs/sdd-metodologia.md](docs/sdd-metodologia.md) | Modo SDD (opcional): principios y modelo mental. |
| [docs/sdd-fases.md](docs/sdd-fases.md) | Modo SDD (opcional): contratos de cada fase. |
| [docs/sdd-workflows.md](docs/sdd-workflows.md) | Modo SDD (opcional): líneas de trabajo: estándar, lite, fast-forward, foundation, baseline brownfield, continuación, workspace y onboarding. |
| [docs/openspec.md](docs/openspec.md) | Modo SDD (opcional): persistencia, specs delta y archivado. |
| [docs/tdd-y-revision.md](docs/tdd-y-revision.md) | Strict TDD y presupuesto de revisión. |
| [docs/harness-runtime.md](docs/harness-runtime.md) | Arquitectura del runtime de hooks. |
| [docs/model-routing.md](docs/model-routing.md) | Tiers de modelo y formato por target (`models.yaml`). |
| [docs/mcp-policy.md](docs/mcp-policy.md) | Política y configuración de servidores MCP. |
| [docs/plugin-installation.md](docs/plugin-installation.md) | Instalación, generación por target, confianza y diagnóstico. |
| [docs/benchs/bench-idd-vs-gentle-ai.es.md](docs/benchs/bench-idd-vs-gentle-ai.es.md) | Bench de IDD frente a gentle-ai (ODD): modelos, personas, resultados y quién gana. |

## Validación

Un solo comando cubre la verificación local y de CI del runtime de hooks, generador multi-target,
validadores de perfiles y artefactos esperados:

```powershell
node scripts/check.js
```

CI ejecuta el mismo gate en `.github/workflows/validate-harness.yml` con Node 22 y matriz multi-OS.

Antes de publicar cambios en el manifiesto, hooks, MCP o el generador, revisa expresamente la nueva
superficie de ejecución y confianza.

## Licencia

Este proyecto se publica bajo la licencia MIT con la restricción [Commons Clause](https://commonsclause.com/). El texto completo está en [LICENSE](LICENSE).

Uso, modificación y redistribución libres, también para empresas. No está permitido venderlo ni ofrecer servicios de pago cuyo valor proviene sustancialmente del software (alojamiento, consultoría o soporte) sin permiso ([hello@mretamozo.com](mailto:hello@mretamozo.com)). Las versiones publicadas antes de este cambio se distribuyeron bajo MIT sin Commons Clause.

Todas las skills declaran esa misma licencia. Algunas conservan texto de una obra publicada con licencia MIT (ECC): [NOTICE](NOTICE) guarda su aviso de copyright y las skills que conservan su texto, y viaja con el plugin del marketplace de Claude junto a `LICENSE`.
