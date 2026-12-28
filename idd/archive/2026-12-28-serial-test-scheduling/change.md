# serial-test-scheduling

## Intent and acceptance

Paralelizar pruebas seguras en Linux sin particiones

Acceptance: Cada archivo se ejecuta una vez, con las fases y particiones originales en CI y los plazos intactos

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T01:42:17.631Z):

> Revisar los 21 archivos y pasar solo los seguros a paralelo de manera conservadora y demostrable. Mantener todos los archivos y casos ejecutados exactamente una vez, las fases, las particiones en CI y su cobertura. Prueba automatizada y medición local. No relajar límites o afirmar ganancia sin medir.

Answer 1 — open-facts, delegated, run auto-20261228-013315, 2026-12-28T01:47:06.371Z:

> ¿Qué planificación debe usar Linux sin particiones al guardar el informe con --platform-report? → Conservar la planificación original: mantiene los informes comparables con CI y limita la optimización al comando sin argumentos.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `CONTRIBUTING.md`, `scripts/check.js`, `scripts/check.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Limitar el cambio al comando sin argumentos en Linux. Cuatro archivos con temporales aislados superaron 47 casos por ejecución, incluso con cuatro grupos concurrentes. El subconjunto pasó de 3,12–3,14 s a 1,64–1,69 s en dos pares locales, sin estimar la ganancia global. Conservar los otros 17 por plazos reales y todas las particiones por cobertura.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-28T01:46:36.758Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-28T01:47:35.032Z)
- ev-3: living-doc-current for living-doc (2026-12-28T01:47:50.751Z)
<!-- ospec:evidence:end -->
