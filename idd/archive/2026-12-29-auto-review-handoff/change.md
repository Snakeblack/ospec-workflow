# auto-review-handoff

## Intent and acceptance

Devolver las revisiones de auto al hilo que recibió el consentimiento del lote

Acceptance: El hilo conductor puede encargarse de las revisiones de confianza y corrección sin reenviar la autorización como prueba. El estado pendiente detiene la sesión hija, conserva los controles y solo se reanuda tras comprobar la revisión. Mantener compatibilidad con ejecuciones existentes.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-29T05:51:46.066Z):

> «exacto, ponte con ello» respecto a investigar y corregir las peticiones repetidas de consentimiento por lote en ospec auto para revisiones independientes, sin sustituir el control del host. La elección de auto por sí sola no concede permisos.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-queue.js`, `scripts/lib/auto-queue.test.js`, `scripts/lib/auto-run.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): auto-conductor.js conserva cada petición -> idd/archive/2026-12-27-auto-delegation-consent/change.md: current. La delegación indicada por texto no acredita una autorización. Devolver las revisiones antes del primer envío al hilo que oyó al usuario. Mantener el modo directo sin conductor y las ejecuciones anteriores, sin autoaprobar gates ni guardar consentimiento en el repositorio.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-29T05:57:32.098Z)
- ev-2: check-run for checks-pass (2026-12-29T06:00:10.459Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-29T06:00:10.459Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-29T06:00:10.459Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-29T06:01:14.167Z)
- ev-6: living-doc-current for living-doc (2026-12-29T06:01:33.410Z)
<!-- ospec:evidence:end -->
