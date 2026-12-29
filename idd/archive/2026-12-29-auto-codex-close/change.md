# auto-codex-close

## Intent and acceptance

Reservar al conductor el cierre de ospec auto en Codex

Acceptance: El hijo marcado no archiva ni con check --close. Tras un turno correcto y next listo, el conductor con Git escribible cierra y confirma el árbol verificado.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-29T22:21:57.016Z):

> Corregir auto-codex-close (bug, REQ-idd-031): en ospec auto con host codex el hijo aislado puede archivar sin poder escribir .git ni ver el PID del conductor, pierde identidad y commit-failed. Resolver de forma desatendida por defecto al instalar el plugin (runtime incluido, sin cambios de config.toml ni permisos globales). El hijo termina turno tras registrar mensaje, sin cerrar ni check --close. También impedir cierre accidental del hijo marcado por OSPEC_AUTO_SESSION antes de mutar. El conductor comprueba capacidad Git antes del trabajo y ejecuta el cierre normal al observar next listo para close tras turno correcto. Conservar gates, permisos, alertas, revisiones, comprobación del árbol y hooks. No ejecutar instrucciones de alertas ni ampliar privilegios. Cubrir con reproducción y regresiones, contrato, docs e instrucciones de instalación/uso, incluyendo el retorno a la sesión principal por sonda Linux EPERM y el uso de permiso del host por la sesión principal. Mantener otros hosts. Máximo 400 líneas revisables.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/codex/README.md`, `docs/en/README.md`, `openspec/specs/idd/spec.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/ospec.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El conductor de Codex conserva el cierre y verifica acceso de escritura a Git. El hijo identifica el lote por directorio sin depender de la visibilidad del PID.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-29T22:23:41.632Z)
- ev-2: repro-run-pair for repro-test (2026-12-29T22:26:38.533Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-29T22:28:02.371Z)
- ev-4: repro-run-pair for repro-test (2026-12-29T22:36:14.894Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-29T22:36:27.581Z)
- ev-6: check-run for checks-pass (2026-12-29T22:38:26.090Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-29T22:38:26.090Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-29T22:38:26.090Z)
- ev-9: living-doc-current for living-doc (2026-12-29T22:38:36.033Z)
<!-- ospec:evidence:end -->
