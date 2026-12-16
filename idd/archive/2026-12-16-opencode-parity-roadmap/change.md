# opencode-parity-roadmap

## Intent and acceptance

Añadir al roadmap los 11 ítems de paridad de OpenCode 2.x con Claude (E1.143 a E1.153), con el informe de la auditoría que los justifica

Acceptance: docs/analysis/2026-12-16-opencode-parity-audit.md recoge cada hallazgo con su evidencia y su ítem; docs/roadmaps/harness-evolution.md tiene E1.143 a E1.153 como pending en la tabla, con su sección (origen, alcance, hechos abiertos, hecho cuando, depende de), y el bloque C los pone en orden por delante de E1.123

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-16T12:13:28.535Z):

> quiero que opencode este a la par en funcionalidades que claude, teniendo en cuenta que es opencode 2, la nueva version, para que funcione correctamente tanto en linux, como en windows, sobretodo, y que su instalador sea robusto. Respuestas: Roadmap y luego ítems (Recommended); Solo CI (windows-latest)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/analysis/2026-12-16-opencode-parity-audit.md`, `docs/roadmaps/harness-evolution.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El informe de la auditoría va en docs/analysis con hallazgos numerados O-n, como el de E4.19, sin rutas de la máquina del usuario
- La matriz docs/target-capabilities.md no cambia aquí: cada ítem la corrige cuando verifica su parte
- E1.146 es el respaldo con el hook interpretado y no descargar el binario: ADR 0010 prohíbe descargar al instalar y pide que, sin binario, corra el hook interpretado
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-16T12:19:33.918Z)
- ev-2: living-doc-current for living-doc (2026-12-16T12:19:41.865Z)
<!-- ospec:evidence:end -->
