# auto-windows-runtime

## Intent and acceptance

Corregir la cancelación en Windows, la resolución de CLI en WSL y la conservación de paradas y transcripciones en auto

Acceptance: Al cancelar o expirar un turno Windows se alcanza a los descendientes incluso con cierre inmediato del padre. En WSL se elige el CLI nativo aunque lo preceda un .exe de Windows. Al fallar el reemplazo se conserva la parada y la transcripción previas y se comunica el error original sin leer datos antiguos o inexistentes. Mantener el rechazo de enlaces y la semántica POSIX.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T01:29:17.759Z):

> claro, haz la correccion, y en paralelo con un subagente xhigh dime la mejor estrategia para comprobar que todo funciona correctamente en linux, windows y mac
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/lib/auto-hosts.js`, `scripts/lib/auto-hosts.test.js`, `scripts/lib/auto-run.js`, `scripts/lib/auto-run.test.js`, `scripts/lib/headless-session.js`, `scripts/lib/headless-session.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Probar la cancelación desde runProcess con cierre inmediato y añadir una prueba de integración con un proceso descendiente real en Windows. Filtrar interop durante la búsqueda y reemplazar los archivos sin borrar antes el destino.
- En Windows, forzar el árbol en el primer corte, antes de señalizar al padre, y limitar la espera de sus tuberías. Mantener el plazo de SIGTERM en POSIX. Si falla la escritura o la publicación, omitir la lectura del destino y conservar el error aunque falle la limpieza.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-26T01:35:46.657Z)
- ev-2: check-run for checks-pass (2026-12-26T01:42:23.162Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-26T01:42:23.162Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-26T01:42:37.615Z)
- ev-5: living-doc-current for living-doc (2026-12-26T01:42:48.355Z)
<!-- ospec:evidence:end -->
