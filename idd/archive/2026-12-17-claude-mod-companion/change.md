# claude-mod-companion

## Intent and acceptance

Plugin compañero opcional ospec-workflow-mod (solo mods de Claude Code) en el marketplace ospec-tools, que avisa de que está activo con OSPEC_CLAUDE_MOD y que ospec doctor muestra; con las pruebas en vivo de la API de mods anotadas con su versión de Claude Code

Acceptance: Las pruebas en vivo de E1.80 quedan anotadas con su versión de Claude Code; con ospec-workflow-mod instalado, ospec doctor lanzado desde una sesión de Claude lo ve activo; sin él, o con --safe-mode, la salida de ospec doctor y el resto del harness no cambian

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T20:22:05.327Z):

> continua (siguiente ítem del roadmap: E1.80 claude-mod-companion de docs/roadmaps/harness-evolution.md)

Answer 1 — open-facts, user, 2026-12-17T20:29:40.068Z:

> con lo recomendado
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.gitignore`, `README.es.md`, `README.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/empezar/instalacion.md`, `mods/claude/ospec-workflow-mod/.claude-plugin/plugin.json`, `mods/claude/ospec-workflow-mod/hooks/hooks.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/claude-marketplace.js`, `scripts/configure/claude-marketplace.test.js`, `scripts/configure/e2e.test.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- hooks.json del mod es {"hooks": {}, "modules": ["./register.ts"]}: probado en vivo el 2026-12-17, con solo modules Claude 2.1.200, 2.1.215, 2.1.225 y 2.1.240 rechazan el fichero (expected record at hooks) y marcan el plugin hook-load-failed; con hooks vacío lo cargan sin error e ignoran el módulo; 2.1.286 y 2.1.346 cargan el módulo con las dos formas
- Pruebas en vivo del 2026-12-17 (Linux x64, claude -p con Haiku, --plugin-dir y CLAUDE_CONFIG_DIR aislado), para la sección Mods de Claude Code de docs/target-capabilities.md: 2.1.346 $.env.set en session.start llega a Bash (printenv lo ve) y resuelve {}; 2.1.286 lo carga y resuelve undefined; 2.1.246 a 2.1.285 leen modules pero no cargan el módulo (flag de rollout tengu_plugin_hooks_modules apagado por defecto y, desde 2.1.280, early access para plugins instalados), solo lo dice el log de depuración; 2.1.286 es la primera que lo carga por defecto; sec-default no está activo en el plan Max sin ajustes gestionados; dependencies instala la dependencia con claude plugin install (2.1.346); --safe-mode no carga los hooks de los plugins instalados; el tool.call del hilo principal trae agentId undefined. Las pruebas de answers del modelo, $.ui.ask por inactividad, agentId en segundo plano y $.process.spawn de más de 10 min las corre la sesión principal y las añade a esa sección
- ospec doctor da la comprobación claude-mod en el scope claude: ok con la versión cuando OSPEC_CLAUDE_MOD está en su entorno, info con la acción cuando ospec-workflow-mod@<marketplace> está en installed_plugins.json sin la variable (doctor fuera de una sesión de Claude, --safe-mode o Claude anterior a 2.1.286), y ninguna línea sin instalar; nunca warn ni error
- register.ts lee la versión de su propio manifiesto con $.fs.read de $.plugin.root y, si no puede, marca la sesión con unknown: la build no reescribe el módulo, solo da la versión al manifiesto publicado, que no publica tests/ ni el .claude-plugin/types/ que Claude Code escribe junto a un mod cargado de una carpeta (.gitignore lo ignora)
- Los tests del mod son de claude plugin test (mods/claude/ospec-workflow-mod/tests/register.test.ts) y el e2e de scripts/configure/e2e.test.js valida el mod publicado con claude plugin validate --strict y los corre cuando claude está en el PATH; pasan sin sesión iniciada en 2.1.337, la del CI, y en 2.1.346
- La build tampoco publica el tsconfig.json que Claude Code escribe en la raíz de un mod cargado de una carpeta (extiende .claude-plugin/types/tsconfig.json, que no se publica), y .gitignore lo ignora junto a los tipos
- Pruebas interactivas del 2026-12-17 (2.1.346, sesión conducida con tmux en bypassPermissions, con un mod que registra lo que ve): las answers que escribe el modelo en AskUserQuestion no se saltan el diálogo y el resultado trae las del usuario; $.ui.ask sigue abierto a los 11 min 40 s y Esc lo rechaza (no answer); el resultado de AskUserQuestion declara afkTimeoutMs solo al resolverse por inactividad; agentId es fiable con uno y con dos agentes en segundo plano; $.process.spawn aguanta un hijo de 660 s, sin el tope de 10 min de $.process.run. Quedan en la sección 10 de docs/target-capabilities.md y en las fichas E1.80, E1.82 y E1.85
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-17T20:43:32.405Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-17T20:44:29.483Z)
- ev-3: check-run for checks-pass (2026-12-17T20:46:27.814Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-17T20:46:27.814Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-17T20:46:33.930Z)
- ev-6: check-run for checks-pass (2026-12-17T20:50:30.118Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-17T20:50:30.118Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-17T20:50:41.473Z)
- ev-9: living-doc-current for living-doc (2026-12-17T20:51:02.814Z)
<!-- ospec:evidence:end -->
