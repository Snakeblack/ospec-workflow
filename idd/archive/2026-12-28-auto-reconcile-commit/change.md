# auto-reconcile-commit

## Intent and acceptance

Recuperar el commit de auto si el conductor muere antes de guardar el cierre

Acceptance: Verificar rama, árbol, padres y archivo cerrado en Git real antes de avanzar sin repetir turno ni transferir respuestas o permisos. Rechazar discrepancias y conservar reintento tras rechazo y lotes anteriores.

## Request and answers

<!-- ospec:log:start -->
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Guardar por petición, entre git add y git commit, la rama, el árbol del índice, el padre o su ausencia comprobada y la ruta del cierre. Ante un corte exigir coincidencia con HEAD y validar el cierre antes de avanzar. Conservar el reintento tras rechazo confirmado de Git.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T09:17:53.737Z)
- ev-2: check-run for checks-pass (2026-12-28T09:20:57.172Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-28T09:20:57.172Z)
- ev-4: living-doc-current for living-doc (2026-12-28T09:21:08.204Z)
<!-- ospec:evidence:end -->
