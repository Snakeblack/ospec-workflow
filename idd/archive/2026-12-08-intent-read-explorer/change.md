# intent-read-explorer

## Intent and acceptance

Con delegation: auto, ospec next sin cambio abierto delega la lectura previa de la regla 1 en un explorador de solo lectura con ventana propia, que devuelve las rutas, las citas ruta:línea por categoría y los hechos abiertos candidatos que pide ospec record intent

Acceptance: Con delegation: auto, ospec next en open-change devuelve un bloque que nombra al agente explorador; el agente se genera para cada host; en un cambio medido la ventana principal crece antes de record intent menos que en la línea base (60k-125k) y record intent acepta las citas del explorador sin que el hilo principal relea esos ficheros; con delegation: off la salida de next no cambia

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T03:20:14.080Z):

> continua (siguiente ítem del roadmap: E1.129 intent-read-explorer, la lectura previa de la regla 1 la hace un explorador de solo lectura con ventana propia que devuelve lo que pide ospec record intent)

Answer 1 — open-facts, user, 2026-12-08T03:20:47.246Z:

> todas las recomendadas (1 CLI en open-change con delegation: auto, petición literal; 2 siempre con auto; 3 secciones fijas, máximo 80 líneas; 4 sin persistencia; 5 sin releer citas, respaldo en el principal)

Answer 2 — user-decision, user, 2026-12-08T03:20:47.404Z:

> todas las recomendadas (6 solo read y search, tier session; 7 enmendar ADR 0014 y ampliar REQ-idd-034)

Answer 3 — adr-amend-or-contradict, user, 2026-12-08T03:33:39.366Z:

> apruebo (ADR 0015 nuevo que enmienda el 0014)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/idd-explorer.agent.md`, `agents/idd-worker.agent.md`, `docs/README.md`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0015-lectura-previa-delegada-en-un-explorador.md`, `docs/model-routing.md`, `docs/roadmaps/harness-evolution.md`, `handbook/agentes/catalogo.md`, `handbook/agentes/modelos.md`, `handbook/idd/flujo-idd.md`, `models.yaml`, `openspec/specs/generator/spec.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/agent-embed.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/model-resolver.test.js`, `scripts/lib/target-profiles/antigravity.js`, `scripts/lib/target-profiles/cursor.js`, `scripts/model-tier-contract.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El explorador no decide hechos abiertos ni registra nada: devuelve candidatos y el principal abre el cambio y pregunta
- Herramientas read y search, tier session
- Se enmienda el ADR 0014 y se amplía REQ-idd-034 al paso open-change
- El explorador no lleva el CLI ni la skill: su propio texto es todo lo que sigue, y agent-embed.test.js lo fija como autocontenido; en Cursor, Antigravity y Codex se genera de solo lectura como los revisores
- La regla 1 de la skill empieza por ospec next, para que el bloque del explorador llegue también a una petición que no es del roadmap; se compensa en la misma regla para no pasar del techo de bytes del protocolo
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-08T03:28:37.656Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-08T03:28:37.656Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-08T03:28:53.288Z)
- ev-4: check-run for checks-pass (2026-12-08T03:31:33.953Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-08T03:31:33.953Z)
- ev-6: migration-test for migration-compat-and-test (2026-12-08T03:31:39.626Z)
- ev-7: check-run for checks-pass (2026-12-08T03:36:12.405Z)
- ev-8: contract-spec-and-test for contract-spec-and-test (2026-12-08T03:36:12.405Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-08T03:36:20.653Z)
- ev-10: check-run for checks-pass (2026-12-08T03:38:14.869Z)
- ev-11: contract-spec-and-test for contract-spec-and-test (2026-12-08T03:38:14.869Z)
- ev-12: adr-impact-declaration for adr-impact-declaration (2026-12-08T03:38:14.869Z)
- ev-13: check-run for checks-pass (2026-12-08T03:41:12.571Z)
- ev-14: contract-spec-and-test for contract-spec-and-test (2026-12-08T03:41:12.571Z)
- ev-15: adr-impact-declaration for adr-impact-declaration (2026-12-08T03:41:12.571Z)
- ev-16: migration-test for migration-compat-and-test (2026-12-08T03:41:48.908Z)
- ev-17: living-doc-current for living-doc (2026-12-08T03:41:53.447Z)
<!-- ospec:evidence:end -->
