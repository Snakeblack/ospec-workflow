# check-declarations-first

## Intent and acceptance

ospec check calcula del diff las declaraciones de impacto que faltan y, si falta alguna, para sin correr los checks y da las órdenes para declararlas

Acceptance: Un diff que trae un ADR o escenario sin impacto declarado hace que ospec check lo pida sin correr ningún check ni registrar un run; tras declararlo con ospec record impact, un solo ospec check registra la evidencia de checks-pass y de adr-impact-declaration; un test lo fija

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T14:12:41.850Z):

> continua (siguiente ítem del roadmap: E1.113 check-declarations-first, #570: ospec check pide las declaraciones que salen del diff, como el impacto sobre un ADR nuevo, antes de correr los checks, para no correr la batería dos veces)

Answer 1 — open-facts, user, 2026-12-08T14:21:18.093Z:

> con las cinco propuestas, pero continuaremos en una nueva sesion
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/flujo-idd.md`, `handbook/idd/foundation.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-check.js`, `scripts/lib/idd-check.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/ospec.impact.test.js`, `scripts/ospec.js`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- ospec check para antes de correr nada solo por las referencias que deriva el diff; las razones salen de la misma regla que settleImpacts (impactReasons), filtrada a esas referencias y sin los fitness checks
- Mientras falta una declaración (un impacto sin valor o un ADR enmendado o sustituido sin --record), el paso de next de una obligación que salda check (boundary-tests, contract-spec-and-test) lleva como command el record impact que falta; el orden y el how no cambian, porque los hooks de Node y Go los reflejan
- Un ospec run que cuenta como único check y encuentra declaraciones que faltan registra las señales y referencias del diff, como la parada de check, para que record impact las acepte
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-08T14:39:14.222Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-08T14:39:14.222Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-08T14:39:14.222Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-08T14:41:26.685Z)
- ev-5: living-doc-current for living-doc (2026-12-08T14:42:35.913Z)
<!-- ospec:evidence:end -->
