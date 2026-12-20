# idd-test-only-corrections

## Intent and acceptance

Aclarar la clasificación de correcciones exclusivas de pruebas y evitar que el control inicial del refactor invite al cierre (F27 y F28)

Acceptance: Al corregir una prueba existente sin cambiar el producto, la guía identifica el tipo de cambio y distingue el control previo de la verificación del árbol editado. Una corrección del producto sigue exigiendo reproducción.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T16:08:49.381Z):

> continua

Answer 1 — open-facts, user, 2026-12-20T16:50:12.581Z:

> ¿Qué debe hacer IDD cuando solo se corrige una prueba existente y el producto conserva su comportamiento? → Refactor con guía y CLI: indicar refactor y hacer que next distinga la referencia inicial sin sugerir cierre antes de editar. Mantener las reglas de evidencia y cierre.

Answer 2 — user-decision, user, 2026-12-20T17:04:48.256Z:

> ¿Cómo seguimos con F27 y F28? → Corregir e investigar: compactar la guía sin subir límites, aislar los dos fallos de Stop frente a main y repetir los controles tras resolver la causa.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/idd-explorer.agent.md`, `openspec/specs/idd/spec.md`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-next.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Clasificar como refactor la corrección de una prueba existente sin cambio de producto. Distinguir en next la referencia previa de la comprobación tras editar, sin alterar los requisitos de cierre.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T16:52:53.367Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-20T16:54:18.009Z)
- ev-3: check-run for checks-pass (2026-12-20T17:08:07.629Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-20T17:08:07.629Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-20T17:08:07.629Z)
- ev-6: living-doc-current for living-doc (2026-12-20T17:08:20.907Z)
<!-- ospec:evidence:end -->
