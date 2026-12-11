# delivery-written-order

## Intent and acceptance

Cuando el proyecto declara por escrito su orden de entrega, la skill idd lo sigue y solo pregunta lo que ese orden reserva al usuario

Acceptance: En un proyecto con orden de entrega escrito, un cambio llega de ospec close a la PR sin que el agente pregunte la estrategia de entrega ni los pasos que el orden ya decide; lo que el orden reserva al usuario se sigue preguntando

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-11T09:55:10.519Z):

> continua (E1.136 idd-delivery-written-order: cuando el proyecto fija por escrito su orden de entrega, la skill idd lo sigue y solo pregunta lo que ese orden reserva al usuario: el merge y un posible major; hecho abierto: cómo reconoce la skill un orden escrito, delivery en idd/config.yaml, un fichero de instrucciones del proyecto, o los dos; hecho cuando en un proyecto con orden de entrega escrito un cambio llega de close a la PR sin preguntar la estrategia, y sigue pidiendo el OK del merge)

Answer 1 — open-facts, user, 2026-12-11T11:22:32.942Z:

> lo recomendado (1: opción a, una clave delivery.order: <ruta> en idd/config.yaml que el CLI valida y devuelve en next y close, en lugar de proponer team.delivery_strategy y las claves *-undeclared, con el how de la release remitiendo al orden; este repositorio declara delivery.order: AGENTS.md. 2: un solo fichero; si el orden contradice a idd/config.yaml gana el config y el agente avisa de la contradicción. 3: opción a, solo se pregunta lo que el orden reserva al usuario y lo que calla se pregunta como hoy; los gates de IDD siguen parando; branch-pr, work-unit-commits y chained-pr también siguen el orden escrito, y el Hecho cuando del roadmap se corrige. 4: error de configuración, como las demás claves de delivery, si la ruta no existe, es absoluta o sale del repositorio)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/entrega.md`, `idd/config.yaml`, `openspec/specs/idd/spec.md`, `openspec/specs/skills/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/delivery-skills-contract.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-config.js`, `scripts/lib/idd-config.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`, `scripts/lib/team-profile.js`, `scripts/lib/team-profile.test.js`, `scripts/ospec.close.test.js`, `scripts/ospec.js`, `skills/branch-pr/SKILL.md`, `skills/chained-pr/SKILL.md`, `skills/idd/SKILL.md`, `skills/work-unit-commits/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- delivery.order es una ruta relativa a un fichero del proyecto, con la forma de delivery.changelog (ni absoluta, ni con .., ni con segmentos vacíos); que exista como fichero dentro del proyecto lo comprueba checkDeliveryOrder de idd-workspace.js al leer la configuración, porque idd-config.js es puro; si falta es config-invalid en las órdenes que leen el contexto, en ospec team, en close y en doctor, y next la trata como cualquier configuración ilegible
- Con delivery.order, next y close devuelven order con sus reasons y su how dentro del bloque delivery; next deja de devolver team.delivery_strategy y las sugerencias *-undeclared, y close devuelve el bloque delivery como con integration_branch
- Con delivery.order y release per-change o batched, el how de la release remite al orden y conserva las reglas de antes para lo que el orden calla; con release none no cambia, porque idd/config.yaml gana al orden
- Las skills idd, branch-pr, work-unit-commits y chained-pr siguen el orden de la línea order de ospec team o del delivery de next, y solo preguntan lo que el orden reserva al usuario o lo que calla; los gates siguen parando
- La skill idd remite a delivery.release.how en vez de repetir la pregunta del major: close solo devuelve release con per-change, cuyo how ya la hace, y el presupuesto memory_flow_bytes de vscode y github-copilot solo dejaba 23 bytes
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-11T11:38:59.398Z)
- ev-2: check-run for checks-pass (2026-12-11T11:41:26.563Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-11T11:41:26.563Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-11T11:41:26.563Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-11T11:42:00.210Z)
- ev-6: living-doc-current for living-doc (2026-12-11T11:43:32.077Z)
<!-- ospec:evidence:end -->
