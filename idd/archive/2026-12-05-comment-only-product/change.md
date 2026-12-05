# comment-only-product

## Intent and acceptance

Un fichero de producto que solo cambia comentarios o líneas en blanco ya no deriva untested-product ni da kind-mismatch en un cambio docs

Acceptance: ospec check no deriva untested-product en un feature o bug ni rechaza con kind-mismatch un docs cuando cada fichero de producto del diff solo cambia comentarios o líneas en blanco; un cambio de código, de una directiva escrita como comentario o de qué líneas quedan comentadas sigue contando como producto

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-05T12:40:21.936Z):

> Informe de retama-docs-d6: un fichero de producto cuyas líneas añadidas y quitadas son todas comentarios o líneas en blanco no cuenta como cambio de producto. No debería derivar untested-product ni dar kind-mismatch con docs. Necesito que el arreglo valga al menos para feature; si además lo aceptan docs y refactor, mejor.

Answer 1 — open-facts, user, 2026-12-05T16:46:15.071Z:

> todo lo recomendado

Answer 2 — retract persistent-data, user, 2026-12-05T16:59:05.460Z:

> lo recomendado
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-signals.js`, `scripts/lib/idd-signals.test.js`, `scripts/lib/idd-sinks.js`, `scripts/lib/idd-sinks.test.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/idd-workspace.test.js`, `scripts/ospec.impact.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Un fichero de producto cambia código salvo que su código, sin líneas en blanco ni comentarios de su lenguaje, sea el mismo antes y después; la versión de la base se reconstruye desde los hunks del diff y el contenido actual, sin otra llamada a git
- Las directivas escritas como comentario cuentan como código (shebang, comentarios mágicos de Python y Ruby, directivas de Go y preámbulo de cgo, triple barra de TypeScript, pragmas de JSX, #__PURE__, comentarios mágicos de webpack, sourceMappingURL y #Requires); las de lint, tipos y cobertura son comentarios
- Las señales por ruta no cambian: un comentario en una ruta de impact sigue derivándolas
- La excepción vale para untested-product y el kind-mismatch de docs; el kind-mismatch de refactor (B9) no cambia
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-05T16:51:02.637Z)
- ev-2: check-run for checks-pass (2026-12-05T16:58:37.161Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-05T16:58:37.161Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-05T16:58:37.161Z)
- ev-5: living-doc-current for living-doc (2026-12-05T16:59:09.817Z)
<!-- ospec:evidence:end -->
