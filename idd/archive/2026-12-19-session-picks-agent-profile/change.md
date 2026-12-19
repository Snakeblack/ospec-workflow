# session-picks-agent-profile

## Intent and acceptance

La sesión principal elige el modelo y el effort de cada agente que delega, en todos los targets, con xhigh como tope y nunca max

Acceptance: Ningún perfil de ospec da effort max; la skill y la documentación dicen que la sesión elige modelo y effort de cada agente según la tarea, dice por qué, y nunca pasa de xhigh; el corpus de execution-profile y check.js pasan

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T00:31:15.578Z):

> lo que quiero es que el modelo principal, es decir el de sesion determine que modelo y effort es adecuado, en todos los targets, no solo en claude, eso si, si algo es demasiado complejo como maximo usar xhigh, nunca max, esto debemos dejarlo como prioritario, para resolverlo en la siguiente sesion

Answer 1 — open-facts, user, 2026-12-19T00:37:08.557Z:

> todo lo recomendado, pero la dirección u objetivo sera tener perfiles, que pueda guardarse perfiles de configuración desde la TUI, en el que puedes elegir el modelo y effort de los agentes, y tener la opción de inferido, es decir que la opción por defecto sea la que el modelo principal eliga segun multiples factores, y que la idea en caso de que se necesite escale el effort o modelo si se requiere, probando que no haya fricciones o contraproducencias, de esta forma funcionaria bien con el default, pero tambien tengamos la opción de personalizar, esto pensando tanto en claude, antigravity, vscode, copilot, opencode, cursor...

Answer 2 — user-decision, user, 2026-12-19T00:46:50.379Z:

> ¿Cómo se reparte la dirección de perfiles guardados desde la TUI respecto a este cambio? → Este cambio construye «inferido» y los perfiles van detrás: los perfiles de la TUI entran al roadmap como ítem siguiente, con su propio open-facts

Answer 3 — adr-amend-or-contradict, user, 2026-12-19T00:51:16.553Z:

> lo recomendado: apruebo la enmienda del ADR 0016 con un ADR 0018 nuevo; el profile quita effort y lleva effort_cap xhigh fijo, solo high sube el tier mínimo a premium, el tamaño queda en reason
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0018-la-sesion-elige-modelo-y-esfuerzo-dentro-de-limites.md`, `docs/model-routing.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/agentes/modelos.md`, `internal/iddsession/catalog.json`, `internal/testdata/execution-profile/README.md`, `internal/testdata/execution-profile/cases.json`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/lib/idd-catalog.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.review.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El perfil del CLI solo da límites: el tier mínimo por riesgo (el del agente en models.yaml, premium con riesgo high) y el tope de effort xhigh; ya no sugiere effort y ninguna fila de execution_profile da max (high grande queda en xhigh)
- Los revisores review-trust y review-correction mantienen premium como suelo; la sesión elige su effort hasta xhigh
- La skill (delegation.md) dice que la sesión elige modelo y effort de cada agente según la tarea, nunca por debajo del tier mínimo ni por encima de xhigh, puede quedar por debajo de su propio effort, y dice al usuario en una línea modelo, effort y porqué al lanzarlo
- max se evita por regla de la skill y porque ningún perfil ni documento de ospec lo propone; ospec auto --effort sigue aceptando los niveles del host porque es elección explícita del usuario
- Los perfiles guardados desde la TUI (modelo y effort por agente, con inferido por defecto y escalado) entran al roadmap como ítem propio justo detrás de este, con su open-facts; este cambio construye el modo inferido
- Un ADR nuevo enmienda el ADR 0016 (perfil calculado por el CLI) con los límites en lugar del perfil fijo
- Hosts (docs oficiales, 2026-12-19): Claude Code fija modelo (alias) y effort al lanzar con los parámetros model y effort de Agent (code.claude.com/docs/en/sub-agents); Codex acepta modelo y effort como valor explícito del spawn, pero el model y model_reasoning_effort del TOML del agente mandan sobre él (learn.chatgpt.com/docs/agent-configuration/subagents, precedencia ambigua); VS Code Local acepta model en runSubagent por encima del del agente, sin effort (code.visualstudio.com/docs/copilot/agents/subagents); OpenCode, Copilot CLI y Antigravity solo por definición (opencode.ai/docs/agents, docs.github.com create-custom-agents-for-cli, antigravity.google/docs/subagents.md); Cursor solo admite fast al lanzar según su foro, sin doc oficial. Donde el host no lo fija al lanzar, el agente corre como está definido y docs/target-capabilities.md lo dice por target
- El profile quita effort y lleva effort_cap xhigh fijo; solo el riesgo high sube el tier mínimo a premium; el tamaño ya no cambia el perfil y queda en reason; las líneas dispatch y delegate: acaban en '; profile <tier>, effort up to xhigh'
- La escala neutra de effort del catálogo conserva max como su nivel más alto, para que el tope xhigh se lea contra ella; el catálogo suma effort_cap y la tabla levels pasa a dar solo el tier de cada nivel
- La escala neutra de effort del catálogo y de la spec queda en low, medium, high y xhigh, sin max; corrige la decisión anterior de conservar max en effort_levels
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-19T00:58:53.546Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-19T00:58:53.546Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T00:58:53.546Z)
- ev-4: check-run for checks-pass (2026-12-19T01:01:50.718Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-19T01:01:50.718Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-19T01:01:50.718Z)
- ev-7: check-run for checks-pass (2026-12-19T01:06:25.306Z)
- ev-8: contract-spec-and-test for contract-spec-and-test (2026-12-19T01:06:25.306Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-19T01:06:25.306Z)
- ev-10: living-doc-current for living-doc (2026-12-19T01:06:29.199Z)
<!-- ospec:evidence:end -->
