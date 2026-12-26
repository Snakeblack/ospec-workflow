# parallel-marketplace-checks

## Intent and acceptance

Preparar y verificar el paquete de Marketplace en paralelo con la espera de CI.

Acceptance: El filtro de versión de PR sigue antes de build, verify y stage. La espera independiente ejecuta wait-for-ci.js con el mismo SHA y la rama actual (main en releases, la seleccionada en despacho manual). Solo publish puede escribir y exige ambos caminos en verde. Conservar la identidad y las validaciones. Probar el grafo sin publicar y actualizar CONTRIBUTING.md.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T21:23:04.139Z):

> Implementa parallel-marketplace-checks como mejora CI. En .github/workflows/publish-marketplace.yml preparar, verificar y dejar listo el paquete en paralelo con la espera de Validate Harness y Build ospec-hooks de main para el mismo SHA y rama. Solo publicar cuando ambos caminos hayan terminado en verde, sin saltarse la espera en despacho manual, errores ni cancelaciones. Conservar ensayos de PR, filtro de versión, permisos mínimos, identidad y validaciones actuales. Añadir pruebas de regresión del grafo y documentación pertinente. Limita la implementación a CI, pruebas y documentación. Usa IDD y TMPDIR=/tmp. El conductor hace el commit. La sesión principal gestiona PR y entrega. No actualices ni reinstales el plugin ni el marketplace local, no modifiques configuración local, versiones ni publiques. Es una entrega agrupada de dos cambios en 400 líneas, mantén tu parte concisa. No cambies el orden del roadmap.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/publish-marketplace.yml`, `CONTRIBUTING.md`, `scripts/ci/wait-for-ci.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): publish espera a Validate Harness y a Build ospec-hooks con wait-for-ci.js -> idd/archive/2026-11-01-ci-coverage-gaps/change.md: current. La espera conserva su plazo y sus filtros en un trabajo de lectura independiente. Solo publish reúne la espera y stage, con éxito obligatorio de ambos incluso en despacho manual.
- Mantener preflight como filtro de versión y ejecutar wait en paralelo desde el inicio, con actions: read solo en wait. Exigir success() de las dos dependencias de publish y excluir las PR de wait y publish.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-26T21:28:05.895Z)
- ev-2: living-doc-current for living-doc (2026-12-26T21:28:19.575Z)
<!-- ospec:evidence:end -->
