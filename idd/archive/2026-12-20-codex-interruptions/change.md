# codex-interruptions

## Intent and acceptance

Reducir interrupciones redundantes en Codex (F14)

Acceptance: La guía agrupa diagnósticos afines, distingue autorización técnica de decisión funcional y evita volver a preguntar lo ya resuelto. Conserva los permisos y las decisiones obligatorias ante bloqueos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T18:05:16.601Z):

> continua

Answer 1 — open-facts, user, 2026-12-20T18:05:53.881Z:

> ¿Dónde aplicar la pauta de F14? → En la guía de delegación y documentación de Codex: se consulta al delegar sin ampliar el contexto permanente.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/idd-protocol.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar la pauta al delegar en Codex, sin ampliar el contexto de arranque. Agrupar diagnósticos afines, reutilizar respuestas vigentes y separar permisos del host de decisiones funcionales y bloqueos obligatorios.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T18:07:14.990Z)
- ev-2: check-run for checks-pass (2026-12-20T18:09:47.185Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T18:09:47.185Z)
- ev-4: living-doc-current for living-doc (2026-12-20T18:09:54.617Z)
<!-- ospec:evidence:end -->
