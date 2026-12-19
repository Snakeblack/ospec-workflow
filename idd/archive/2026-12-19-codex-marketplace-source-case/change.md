# codex-marketplace-source-case

## Intent and acceptance

Actualizar el marketplace de Codex conservando la grafía del origen oficial registrado

Acceptance: Con el origen oficial previamente configurado como https://github.com/snakeblack/ospec-workflow.git y la referencia omitida por el inventario de Codex, el instalador reutiliza la URL exacta al solicitar release y refresca el catálogo. Conserva el rechazo de orígenes ajenos, versiones anteriores y la configuración del usuario.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T22:01:05.795Z):

> quiero que hagas npm run setup:codex para actualizar ospec-workflow en codex, y reparar los warnings que me ha dado al entrar en codex, solucionado de raiz directamente en el instalador de ospec-workflow para codex
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/codex-marketplace-install.js`, `scripts/configure/codex-marketplace.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Para actualizar un catálogo Git ya validado como oficial, reutilizar la URL registrada conservando su grafía. Las instalaciones nuevas siguen usando la URL oficial predeterminada.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T22:01:53.993Z)
- ev-2: check-run for checks-pass (2026-12-19T22:04:25.624Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T22:04:25.624Z)
- ev-4: living-doc-current for living-doc (2026-12-19T22:04:37.941Z)
<!-- ospec:evidence:end -->
