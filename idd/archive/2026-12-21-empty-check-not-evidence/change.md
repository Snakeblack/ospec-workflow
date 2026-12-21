# empty-check-not-evidence

## Intent and acceptance

E1.175. Rechazar como evidencia los checks sin pruebas ejecutadas o con todas omitidas.

Acceptance: Go, Jest, Vitest, cargo, mocha y Node con ejecución vacía dejan checks-pass pendiente con motivo explícito. Una ejecución mixta con pruebas pasadas y un lint o build correcto siguen valiendo. Node y Go comparten corpus.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T07:30:52.834Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T07:32:21.102Z:

> ¿Qué hacer con un runner de pruebas cuya salida no se reconoce? → Conservar la compatibilidad: aceptar el éxito y avisar en close de que no se pudo verificar el recuento.

Answer 2 — user-decision, user, 2026-12-21T07:46:01.434Z:

> ¿Cómo aislamos la prueba de delegación antes de repetir la verificación? → Usar un check con recuento en esa prueba: conserva la aserción de cero avisos y el aviso de la opción A en producción.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/iddsession/check_counts_test.go`, `internal/testdata/check-counts.json`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-check.js`, `scripts/lib/idd-check.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-facts.test.js`, `scripts/ospec.close.test.js`, `scripts/ospec.js`, `scripts/ospec.lifecycle.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener la compatibilidad con runners sin recuento reconocible y avisar al cerrar. Los checks de lint y build siguen siendo válidos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T07:36:05.523Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-21T07:39:11.707Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-21T07:47:24.362Z)
- ev-4: check-run for checks-pass (2026-12-21T07:49:54.156Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-21T07:49:54.156Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-21T07:49:54.156Z)
- ev-7: living-doc-current for living-doc (2026-12-21T07:50:29.972Z)
<!-- ospec:evidence:end -->
