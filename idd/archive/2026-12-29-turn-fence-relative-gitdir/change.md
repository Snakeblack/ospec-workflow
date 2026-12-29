# turn-fence-relative-gitdir

## Intent and acceptance

Conservar los turnos del repositorio principal cuando el worktree usa un gitdir relativo y su ruta pasa por un enlace.

Acceptance: Con 7 turnos en el worktree y 3 en el principal, workspaceTurn devuelve 10 al acceder por un alias de directorio tanto si gitdir se expresa respecto al alias como si parte de la ruta física. Mantener el recuento único de cada contenedor.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-29T11:44:29.919Z):

> autorizo
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/lib/turn-fence.js`, `scripts/lib/turn-fence.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Resolver el enlace de Git con la ruta del worktree antes de normalizar las raíces para evitar duplicados. Conservar también la resolución física cuando el gitdir relativo se calculó desde ella.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-29T11:45:04.136Z)
- ev-2: check-run for checks-pass (2026-12-29T11:47:10.282Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-29T11:47:10.282Z)
- ev-4: living-doc-current for living-doc (2026-12-29T11:47:10.467Z)
<!-- ospec:evidence:end -->
