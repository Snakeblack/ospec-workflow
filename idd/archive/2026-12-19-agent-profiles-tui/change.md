# agent-profiles-tui

## Intent and acceptance

Perfiles de configuración guardados desde la TUI con el modelo y el effort de cada agente; «inferido», la elección de la sesión de E1.170, es el valor por defecto

Acceptance: Un perfil guardado desde la TUI lanza cada agente con su modelo y su effort donde el host los fija; sin perfil, o con «inferido», la sesión elige como en E1.170, dentro del tier mínimo y del tope xhigh

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T02:03:25.618Z):

> todo lo recomendado, pero la dirección u objetivo sera tener perfiles, que pueda guardarse perfiles de configuración desde la TUI, en el que puedes elegir el modelo y effort de los agentes, y tener la opción de inferido, es decir que la opción por defecto sea la que el modelo principal eliga segun multiples factores, y que la idea en caso de que se necesite escale el effort o modelo si se requiere, probando que no haya fricciones o contraproducencias, de esta forma funcionaria bien con el default, pero tambien tengamos la opción de personalizar, esto pensando tanto en claude, antigravity, vscode, copilot, opencode, cursor...

Answer 1 — open-facts, user, 2026-12-19T02:13:36.540Z:

> ¿Qué fija un perfil para cada agente, y con qué valores? → Por rol, como suelo
> ¿Cómo se nombran los perfiles? → kebab-case acotado
> ¿Dónde se guardan los perfiles y el perfil activo? → Fichero nuevo por usuario
> ¿En qué idioma salen los textos nuevos? → Cada superficie en su idioma
> ¿Se puede elegir el perfil sin la TUI? → Sí, con --profile
> ¿Qué cumple la pantalla de perfiles de la TUI? → Lo mismo que las pantallas actuales
> ¿Qué pasa en un host que no fija modelo o effort al lanzar (OpenCode, Copilot CLI, Antigravity, Cursor) y con un modelo que el host no lista? → Escribirlo en la definición del agente
> (El usuario: «te responderé con todas las recomendadas»)

Answer 2 — adr-amend-or-contradict, user, 2026-12-19T03:16:50.259Z:

> apruebo
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `cmd/ospec-install/main.go`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0019-perfiles-de-agentes-guardados.md`, `docs/model-routing.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/agentes/modelos.md`, `internal/installer/client.go`, `internal/installer/client_test.go`, `internal/installer/model.go`, `internal/installer/model_test.go`, `internal/installer/view.go`, `internal/installer/view_test.go`, `openspec/specs/idd/spec.md`, `scripts/configure/claude-marketplace.js`, `scripts/configure/cli.js`, `scripts/configure/idd-protocol.test.js`, `scripts/configure/install-antigravity.js`, `scripts/configure/install-claude.js`, `scripts/configure/install-codex.js`, `scripts/configure/install-cursor.js`, `scripts/configure/install-global-copilot.js`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-output.js`, `scripts/configure/install-target.js`, `scripts/configure/install-vscode.js`, `scripts/configure/installer-adapter.js`, `scripts/configure/installer-adapter.test.js`, `scripts/configure/user-model-map.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/lib/model-resolver.js`, `scripts/lib/model-resolver.test.js`, `scripts/lib/model-vocabulary.js`, `scripts/lib/model-vocabulary.test.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`, `scripts/lib/test-support/ospec-cli.js`, `scripts/lib/user-models.js`, `scripts/lib/user-models.test.js`, `scripts/lib/user-profiles.js`, `scripts/lib/user-profiles.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.review.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Los perfiles guardados viven en ~/.config/ospec/profiles.yaml en un módulo propio (scripts/lib/user-profiles.js) sin tocar models.yaml; el perfil reservado «inferido» es el valor por defecto, los nombres guardados son kebab-case de 1 a 32 caracteres y cada perfil fija modelo y effort (low, medium, high o xhigh, nunca max) por rol (explorer, worker, reviewers) como suelo
- En tiempo de ejecución, executionProfile devuelve saved_profile, model y effort_floor cuando el perfil activo fija ese rol, conservando tier y effort_cap xhigh para que la sesión escale si hace falta; con «inferido» la salida de next y review no cambia
- En la instalación, el campo de effort de cada host vive como dato en model-vocabulary.js (agentEffortField: effort en Claude, model_reasoning_effort en Codex, variant en OpenCode); los demás targets omiten el effort en la definición y ospec doctor y el instalador avisan
- El adaptador de la TUI mantiene protocolo v3 con campos aditivos y suma el subcomando profile (save, activate, delete) para gestionar ~/.config/ospec/profiles.yaml desde el menú principal de la TUI y --profile <nombre> en los siete instaladores
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: migration-test for migration-compat-and-test (2026-12-19T03:31:37.221Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-19T03:32:30.029Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-19T03:33:52.836Z)
- ev-4: check-run for checks-pass (2026-12-19T03:35:57.485Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-19T03:35:57.485Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-19T03:35:57.485Z)
- ev-7: living-doc-current for living-doc (2026-12-19T03:36:50.086Z)
<!-- ospec:evidence:end -->
