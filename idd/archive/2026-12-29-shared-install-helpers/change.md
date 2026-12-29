# shared-install-helpers

## Intent and acceptance

Compartir lstatIfExists y filesMatch entre el motor y los instaladores de Codex y Cursor

Acceptance: Ambos instaladores usan las funciones del motor con el mismo fs y errores, conservan realpathIfExists y el roadmap mantiene PR8 pendiente.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-29T23:10:39.217Z):

> PR8 shared-install-helpers. Reutilizar lstatIfExists y filesMatch de scripts/configure/install-engine.js en install-codex.js e install-cursor.js, eliminando las dos copias idénticas de cada función. Conservar inyección de fs, manejo de errores y variantes propias de realpathIfExists. Anotar en docs/roadmaps/harness-evolution.md los avances de PR8 en instaladores (incluido unused-install-helpers) y dejar las demás partes de PR8 pendientes. Seguir AGENTS.md y la skill IDD, solo este cambio sin entrega externa. Petición de PR8 con contexto previo. Refactor sin cambio observable.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/configure/install-codex.js`, `scripts/configure/install-cursor.js`, `scripts/configure/install-engine.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Exportar las dos funciones del motor que ya importan ambos instaladores y mantener local la resolución de rutas por sus variantes.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-29T23:13:58.797Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-29T23:13:58.797Z)
- ev-3: check-run for checks-pass (2026-12-29T23:16:17.054Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-29T23:16:17.054Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-29T23:16:26.827Z)
- ev-6: living-doc-current for living-doc (2026-12-29T23:16:32.362Z)
<!-- ospec:evidence:end -->
