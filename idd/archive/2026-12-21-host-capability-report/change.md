# host-capability-report

## Intent and acceptance

E1.197. Mostrar en ospec doctor las capacidades de los siete hosts con su fuente y alcance.

Acceptance: Distinguir declaración del adaptador, observación en la sesión y prueba de una operación. Ni la instalación ni la falta de visibilidad acreditan ejecución.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T16:12:21.925Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T16:12:55.569Z:

> ¿Cómo consultar la matriz de capacidades de los siete hosts en doctor? → Integrada en doctor: añadir capabilities al JSON y un resumen en texto para los hosts que ya examina, reutilizando solo sus señales y sondas actuales, sin consultas adicionales.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Derivar capabilities de los checks del host y del vocabulario de agentes. Limitar la marca del mod al proceso y las sondas de hooks a su entrada sintética. Dejar desconocida la ejecución de hooks y delegaciones en sesión sin rastro directo.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-21T16:22:01.672Z)
- ev-2: living-doc-current for living-doc (2026-12-21T16:22:09.063Z)
<!-- ospec:evidence:end -->
