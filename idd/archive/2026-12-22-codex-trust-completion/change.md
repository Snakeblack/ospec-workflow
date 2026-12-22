# codex-trust-completion

## Intent and acceptance

Evitar que el revisor de confianza de Codex deje una revisión completa como parcial al añadir obligaciones ajenas al candidato.

Acceptance: En Marketplace y nativo, review-trust completa en una sola ejecución la evaluación defensiva estática de todas las rutas y obligaciones del candidato, también con hallazgos, sin ampliar el encargo a búsquedas abiertas, pruebas ejecutadas por el revisor, procedencia externa o despliegues hipotéticos. review-correction completa los IDs congelados. Probar casos límite de cobertura y evidencia realmente inaccesible sin admitir parciales como completos ni afectar a otros roles o destinos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T08:38:17.198Z):

> en el proyecto family-fighter me ha vuelto a pasar que por culpa del reviewer se queda parcialmente hecho, porfavor necesito que el reviewer este preparado para completarse, prueba casos limite, pero debe acabar completado, no me vale parcialmente completado (esto para codex, ya que los demas si lo hacen)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/target-profiles/codex.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Distinguir desde el inicio los controles verificables del candidato y las tareas ajenas al encargo. Agotar en el mismo turno las evidencias permitidas, cubrir cada obligación aplicable y respetar el contrato incluso si hay defectos o IDs sin resolver. Mantener el bloqueo ante lagunas esenciales reales.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-22T08:41:19.636Z)
- ev-2: repro-run-pair for repro-test (2026-12-22T08:43:11.985Z)
- ev-3: check-run for checks-pass (2026-12-22T08:45:53.924Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-22T08:45:53.924Z)
- ev-5: living-doc-current for living-doc (2026-12-22T08:46:04.394Z)
<!-- ospec:evidence:end -->
