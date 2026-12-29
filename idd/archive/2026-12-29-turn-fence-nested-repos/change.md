# turn-fence-nested-repos

## Intent and acceptance

Reconocer desde un repositorio Git anidado los fines de turno que Stop cuenta en el proyecto contenedor de la sesión.

Acceptance: Con el CLI en DatosExternos y Stop en ecosistema, tanto una respuesta a un gate como record retract --answer conservan user tras un turno real en el contenedor. Sin cambio de contador siguen user-unverified. Cubrir contenedor con y sin Git, subdirectorios intermedios, contador propio y worktrees sin duplicar, sin sumar hermanos ni alterar los hooks.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-29T09:42:39.722Z):

> hay que hacer la solución definitiva
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/flujo-idd.md`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `scripts/lib/turn-fence.js`, `scripts/lib/turn-fence.test.js`, `scripts/ospec.lifecycle.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sumar en workspaceTurn los contadores de los proyectos contenedores una sola vez, junto al propio y al principal del worktree. Recorrer solo los antecesores físicos de la raíz, sin explorar hermanos ni escribir fuera del repositorio. Omitir enlaces y archivos no regulares al descubrir contadores externos y conservar el límite de entero seguro. Probar el flujo del CLI con Stop y mantener el formato de estado y el contrato de contador compartido.
- Una cuenta suelta no identifica un proyecto. Exigir Git o la traza de Stop y detenerse antes del directorio personal, el temporal y la raíz. En la reproducción, incluir el temporal y la carpeta personal añadía 284 turnos ajenos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-29T09:45:29.050Z)
- ev-2: repro-run-pair for repro-test (2026-12-29T09:46:17.156Z)
- ev-3: check-run for checks-pass (2026-12-29T09:48:30.758Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-29T09:48:30.758Z)
- ev-5: living-doc-current for living-doc (2026-12-29T09:48:49.904Z)
<!-- ospec:evidence:end -->
