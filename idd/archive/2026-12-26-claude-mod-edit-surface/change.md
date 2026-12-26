# claude-mod-edit-surface

## Intent and acceptance

Limitar en Claude Code las ediciones y órdenes del worker IDD a su unidad y a su función (E1.85)

Acceptance: El mod asocia cada idd-worker a las rutas exactas de su unidad y deniega Edit y Write fuera de ellas o ante un fallo. PreToolUse de Claude en Go y Node impide al worker resolver gates, cerrar, revisar, abandonar, hacer commit, push o gh pr sin restringir al hilo principal ni a otros agentes. Sin mod y tras escrituras por Bash el CLI sigue rechazando el diff ajeno y conserva los archivos. Pruebas con TMPDIR=/tmp y roadmap actualizado.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T12:16:24.182Z):

> Implementa E1.85 claude-mod-edit-surface completo para Claude Code, incluidos los límites del worker de la auditoría y conservar la comprobación final del CLI. Usa TMPDIR=/tmp en las pruebas, el directorio temporal predeterminado contiene .git. Sigue la ficha de docs/roadmaps/harness-evolution.md, verifica los criterios, actualiza el roadmap y cierra con IDD. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No actualices ni reinstales el plugin ni el marketplace local, tampoco modifiques la configuración de hooks local. No toques versiones ni publiques.

Answer 1 — open-facts, delegated, run auto-20261226-121353, 2026-12-26T12:19:50.482Z:

> ¿Cómo debe mantener el mod la asignación del worker entre su arranque, una recarga y el fin de su unidad? → Por agentId en la sesión, revalidando la unidad activa con el CLI antes de editar: evita heredar permisos de otra unidad o de un worker que ya terminó.
> ¿Qué debe indicar una denegación del worker? → Motivo breve y siguiente paso sin copiar la orden ni el contenido: permite corregir la ruta o devolver el control al hilo principal sin revelar datos.
> Además de las siete órdenes de la ficha, ¿qué otros límites explícitos del worker debe aplicar el hook de Claude? → Cubrir también check --close, worker-start, worker-return y lanzar subagentes: impide que el worker cierre por otra vía, cambie su asignación o delegue lo que tiene prohibido.

Answer 2 — user-decision, user, 2026-12-26T13:11:44.328Z:

> autorizo
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_test.go`, `internal/testdata/worker-commands/cases.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `mods/claude/ospec-workflow-mod/types/index.d.ts`, `openspec/specs/hooks/spec.md`, `openspec/specs/install/spec.md`, `scripts/hooks/lib/shell-file-access.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/ospec.lifecycle.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): E1.80: pruebas en vivo de los mods de Claude Code (2.1.200 a 2.1.346) -> docs/target-capabilities.md: current. En 2.1.346, cada subagente en segundo plano conservó su agentId y el hilo principal carecía de él.
- Aplicar en Claude el mismo veto en PreToolUse nativo y en su respaldo Node, antes de los avisos. Reutilizar el análisis de órdenes del guard y compartir casos de prueba para distinguir órdenes de argumentos de texto.
- Mantener la identidad y el fin del turno del worker en memoria además de la asignación de sesión. Denegar mientras no se pueda confirmar el permiso, incluso si termina antes de que se guarde o falla la escritura. Al recargar, comprobar que el worker sigue activo.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-26T12:36:25.702Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-26T12:36:25.702Z)
- ev-3: frozen-review for trust-review (2026-12-26T13:25:00.127Z, relayed)
- ev-4: check-run for checks-pass (2026-12-26T13:27:34.660Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-26T13:27:34.660Z)
- ev-6: living-doc-current for living-doc (2026-12-26T13:27:45.087Z)
<!-- ospec:evidence:end -->
