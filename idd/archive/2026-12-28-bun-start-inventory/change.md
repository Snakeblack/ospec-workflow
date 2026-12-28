# bun-start-inventory

## Intent and acceptance

Corregir el recuento de ci/reuse-validation en la guardia de Bun

Acceptance: La selección completa coincide en Node 22 y Bun 1.5.0 con las variables de GitHub Actions simuladas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T07:23:06.206Z):

> Solo bun-start-inventory, corregir inventario de pruebas del cambio previo, vincula obligatoriamente con bin/ospec record completes --change bun-start-inventory --of auto-start-evidence antes de cerrar. La PR #758 falló exclusivamente por recuento 4 en scripts/bun-tests.js para ci/reuse-validation. La prueba nueva de auto-start-evidence hace 5.

Answer 1 — user-decision, user, 2026-12-28T07:27:44.208Z:

> ¿Cómo resolver la clasificación bug que exige una prueba en el diff cuando solo se autorizó el inventario? → Ampliar el alcance con una prueba de regresión local que detecte el desfase antes de la CI y mantener el cambio actual (recomendado)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/bun-tests.js`, `scripts/bun-tests.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Actualizar solo ci/reuse-validation de 4 a 5. Reproducir antes y después con el reporter scripts/bun-tests.js sobre select([]), Node 22 de mise, Bun 1.5.0, TMPDIR=/var/tmp y GITHUB_ACTIONS=true CI=true GITHUB_SERVER_URL=https://github.com GITHUB_REPOSITORY=sample/project GITHUB_RUN_ID=123 GITHUB_SHA=abc. Conservar controles y exclusiones Git sin añadir pruebas. Registrar casos y archivos sin inferir rendimiento. Quedan 42 líneas incluido change.md.
- La ampliación aprobada incorpora una regresión local con Bun disponible, sin duplicar la cifra. La entrega indivisible admite hasta 450 líneas con size:exception.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T07:28:15.825Z)
- ev-2: check-run for checks-pass (2026-12-28T07:30:08.742Z)
- ev-3: living-doc-current for living-doc (2026-12-28T07:30:14.469Z)
<!-- ospec:evidence:end -->

La guardia reprodujo 5 frente a 4. Tras actualizar el inventario coincidieron 2374 casos de 152 archivos en Node 22.23.4 y Bun 1.5.0 con CI simulada. Esta comparación solo mide paridad.
