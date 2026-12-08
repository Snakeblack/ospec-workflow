# worker-delegation

## Intent and acceptance

IDD delega la construcción de un cambio en un subagente worker con ventana de contexto propia; el hilo principal conserva la intención, los hechos abiertos, los gates, el review, el cierre y la entrega

Acceptance: En Claude Code, un cambio IDD construido por el worker cierra con las mismas evidencias que uno hecho en el hilo principal, y la medida con scripts/measure-session-context.js muestra menos tokens de lectura y escritura en la sesión principal; donde no hay subagentes o la delegación no aplica, el flujo no cambia

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T01:49:46.872Z):

> nada,  lo que pasa es que no es tanto reducir lo que ocupa si no el como trabaja, de momento no haremos PR para engram, lo que quiero hacer es no gastar tanto en la ventana de contexto principal, gentle-ai hace algo interesante, y es que tiene un agente worker de esta forma el trabajador gasta su propia ventan de contexto, sin gastar el principal, esto lo haremos en la siguiente sesion

Answer 1 — open-facts, user, 2026-12-08T02:04:25.115Z:

> todas las recomendadas

Answer 2 — user-decision, user, 2026-12-08T02:04:25.281Z:

> todas las recomendadas

Answer 3 — user-decision, user-unverified, 2026-12-08T02:10:54.576Z:

> Continue the task you were working on when the limit was reached
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `agents/idd-worker.agent.md`, `docs/README.md`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0014-construccion-delegada-en-un-worker.md`, `docs/model-routing.md`, `docs/roadmaps/harness-evolution.md`, `handbook/agentes/catalogo.md`, `handbook/agentes/modelos.md`, `handbook/empezar/instalacion.md`, `handbook/idd/estado.md`, `handbook/idd/flujo-idd.md`, `idd/config.yaml`, `internal/agentidentity/agentidentity.go`, `internal/modelconfig/models_test.go`, `models.yaml`, `openspec/specs/generator/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/configure/install-antigravity.test.js`, `scripts/configure/install-output.js`, `scripts/configure/installer-adapter.test.js`, `scripts/configure/installer-protocol.test.js`, `scripts/configure/user-model-map.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/hooks/subagent-stop.test.js`, `scripts/lib/agent-embed.test.js`, `scripts/lib/agent-identity.js`, `scripts/lib/idd-check.test.js`, `scripts/lib/idd-config.js`, `scripts/lib/idd-config.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-signals.js`, `scripts/lib/model-resolver.js`, `scripts/lib/model-resolver.test.js`, `scripts/lib/user-models.js`, `scripts/lib/user-models.test.js`, `scripts/model-tier-contract.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Decide el CLI y no se pregunta en cada cambio: con delegation: auto, next devuelve un bloque delegation cuando el cambio no es docs ni de suelo direct. El 2026-12-08 el usuario respondió «todas las recomendadas» a las preguntas replanteadas en esa sesión, y esto sustituye al «el usuario siempre elige» de E4.13
- El worker idd-worker es un agente más de models.yaml y hereda el modelo de la sesión; quien quiera otro lo asigna con el mapa de modelos del usuario. E4.4 deja de ser dependencia de este cambio
- La clave delegation de idd/config.yaml vale off por defecto y auto en este repositorio; el valor por defecto se cambia en otra PR, con las cifras de los tres cambios siguientes
- El encargo es el id del cambio: el worker corre ospec next y lee change.md. Sigue next, corre también ospec check y se para ante un gate, el trust-review o el close, que son del hilo principal junto con la entrega
- El retorno del worker es corto y la evidencia se lee del CLI. El hilo principal reanuda la misma instancia donde el host lo permite y lanza un worker nuevo donde no. Si el worker vuelve sin terminar y no es por un gate, se relanza una vez; después termina el hilo principal y se lo dice al usuario
- Este cambio entrega solo el worker que construye. La lectura previa de la regla 1 en un explorador va en un ítem siguiente del roadmap, y la comprobación del diff contra las rutas declaradas, la oferta de tiers y E1.85 a E1.87 siguen aparte
- idd-worker se asigna a inherit en models.yaml, sin un tier nuevo, que obligaría a cambiar el instalador y su TUI. inherit solo se admite fuera del roster SDD y de los revisores. El mapa de modelos del usuario asigna por tier y no alcanza al worker: otro modelo se le da al lanzarlo; esto matiza la decisión sobre el mapa de modelos
- La skill idd solo dice que delegation.how va primero, y el how del CLI nombra references/delegation.md: el flujo por defecto con memory-loop.md tenía 38 B bajo su presupuesto absoluto de 18.000 B, que no se sube
- El agente idd-worker no embebe una skill propia: nombra el CLI y la skill idd bajo el directorio del runtime instalado, y agent-embed.test.js fija ese caso
- No se toca la identidad de agentes: SubagentStop deja idd-worker sin resolver, no proyecta nada y no bloquea
- Corrige la decisión de asignar idd-worker a inherit: models.yaml lo asigna a un cuarto tier, session, cuyo valor base en todos los hosts es heredar (no se escribe model ni effort de Codex). El mapa de modelos del usuario lo acepta como cualquier tier (--model session=<modelo>, el fichero del usuario y el TUI, que lista los tiers del plan). Un tier session sin modelo no cuenta como sin asignar ni genera avisos. La excepción de inherit en validateSddModelPolicy desaparece. El lado Go no cambia de código: lee los tiers de models.yaml y del plan
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-08T02:29:39.540Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-08T02:30:58.149Z)
- ev-3: check-run for checks-pass (2026-12-08T02:32:58.098Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-08T02:32:58.098Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-08T02:32:58.098Z)
- ev-6: check-run for checks-pass (2026-12-08T02:35:51.720Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-08T02:35:51.720Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-08T02:35:51.720Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-08T02:35:58.967Z)
- ev-10: migration-test for migration-compat-and-test (2026-12-08T02:46:06.076Z)
- ev-11: check-run for checks-pass (2026-12-08T02:48:00.360Z)
- ev-12: contract-spec-and-test for contract-spec-and-test (2026-12-08T02:48:00.360Z)
- ev-13: adr-impact-declaration for adr-impact-declaration (2026-12-08T02:48:00.360Z)
- ev-14: living-doc-current for living-doc (2026-12-08T02:48:26.481Z)
<!-- ospec:evidence:end -->
