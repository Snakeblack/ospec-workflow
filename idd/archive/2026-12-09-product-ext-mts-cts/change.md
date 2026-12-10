# product-ext-mts-cts

## Intent and acceptance

PRODUCT_EXT, los nombres de test de JS/TS y las reglas de JS del catálogo de sinks reconocen .mts y .cts

Acceptance: classifyPath da product para src/a.mts y src/a.cts y test para src/a.test.mts; un .mts o .cts cambiado deriva las señales de producto por contenido con las reglas de JS del catálogo de sinks

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-09T22:14:00.611Z):

> continua (siguiente del roadmap: E1.103 product-ext-mts-cts «PRODUCT_EXT de idd-signals.js no reconoce .mts ni .cts»)

Answer 1 — open-facts, user, 2026-12-09T22:42:02.608Z:

> todas las recomebdadas
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `CHANGELOG.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/configure/__fixtures__/golden/claude/scripts/lib/review-dimensions.js`, `scripts/configure/__fixtures__/golden/codex/scripts/lib/review-dimensions.js`, `scripts/configure/__fixtures__/golden/cursor/scripts/lib/review-dimensions.js`, `scripts/configure/__fixtures__/golden/github-copilot/scripts/lib/review-dimensions.js`, `scripts/configure/__fixtures__/golden/opencode/scripts/lib/review-dimensions.js`, `scripts/configure/__fixtures__/source/scripts/lib/review-dimensions.js`, `scripts/lib/idd-contracts.js`, `scripts/lib/idd-contracts.test.js`, `scripts/lib/idd-signals.js`, `scripts/lib/idd-signals.test.js`, `scripts/lib/idd-sinks.js`, `scripts/lib/idd-sinks.test.js`, `scripts/lib/review-dimensions.js`, `scripts/review-dimensions.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Un .mts o .cts cuenta como producto sea cual sea su contenido, igual que .ts con MPEG-TS; no se excluye el binario
- .d.mts y .d.cts son documentos de contrato de Node como **/*.d.ts en idd-contracts.js, con su test
- review-dimensions.js reconoce .mts, .cts y .cjs en RUNTIME_EXTENSIONS, el modo javascript y el estilo slash; se regeneran las copias golden de cada host
- REQ-idd-012 nombra .mts y .cts con la marca E1.103, como E1.102, y la spec de contratos de Node incluye .d.mts y .d.cts
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-09T22:45:51.703Z)
- ev-2: check-run for checks-pass (2026-12-09T22:48:29.368Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-09T22:48:29.368Z)
- ev-4: living-doc-current for living-doc (2026-12-09T22:49:00.054Z)
<!-- ospec:evidence:end -->
