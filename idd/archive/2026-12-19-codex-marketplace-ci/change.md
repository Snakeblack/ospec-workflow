# codex-marketplace-ci

## Intent and acceptance

Probar la instalación del marketplace de Codex en Linux, macOS y Windows en CI

Acceptance: Validate Harness ejecuta una vez por sistema la prueba existente con la CLI de Codex 0.179.0, perfiles temporales y sin iniciar sesión. Un fallo detiene la validación. Se mantienen los checks existentes.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T15:45:19.384Z):

> ok entonces hazlo y continuamos con lo siguiente
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/validate-harness.yml`, `docs/codex/README.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Ejecutar la prueba de aceptación ya existente una vez por sistema en Validate Harness con la CLI probada 0.179.0. No requiere login, usa un catálogo temporal y conserva el flujo de CI previo.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-19T15:49:18.311Z)
- ev-2: living-doc-current for living-doc (2026-12-19T15:49:42.593Z)
<!-- ospec:evidence:end -->
