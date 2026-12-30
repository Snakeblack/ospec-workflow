# opencode-auto-windows

## Intent and acceptance

Arrancar auto con OpenCode de npm en Windows y comprobar cada guard con la resolución de configuración compartida

Acceptance: El host ejecuta directamente opencode.exe global o de .bin externo al proyecto, diagnostica su ausencia y examina las copias del usuario, override y repositorio con sus enlaces en todos los sistemas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T15:12:52.834Z):

> Admitir opencode.cmd de npm en Windows resolviendo el ejecutable real de @opencode/cli (global y .bin), sin shell ni evaluar el .cmd ni confiar en rutas del proyecto. Si falta binario, fallar con diagnóstico accionable. No romper protecciones de resolución ni rutas de otros hosts. Unificar configDirs con opencodeConfigDir conservando la verificación de TODAS las copias incluidas XDG, override y repo con enlaces. Hacer que las cuatro pruebas del guard antes omitidas corran en Windows real, sin debilitar aserciones o controles, y comprobar arranque con shim simulado. Mantener huellas LF/CRLF, integridad, timeout y rechazo de binarios no verificados.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/auto-host-opencode.test.js`, `scripts/lib/auto-hosts.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Resolver solo las dos ubicaciones fijas de npm fuera del proyecto sin interpretar opencode.cmd. Comprobar la configuración de usuario también cuando hay override.
<!-- ospec:decisions:end -->

En Windows se vuelve a resolver la CLI antes de cada turno y de exportar la sesión porque una comprobación anterior pudo redirigir una ruta. Se comprueba la estructura PE y se admite el enlace duro de npm solo si comparte volumen e identificador de archivo con el binario de plataforma de esa instalación. Ante un destino inválido, `host-not-found` indica cómo reinstalar la CLI.

La sonda y el turno priorizan el mismo Node externo al proyecto y descartan `NODE_OPTIONS` y `NODE_PATH`. Con XDG relativo se conserva la copia de `~/.config/opencode`. Cada guard debe denegar la orden de prueba y registrar la petición. El formato de sesión se mantiene y se puede volver a la versión anterior con `opencode.exe` en `PATH`.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-30T15:16:11.254Z)
- ev-2: repro-run-pair for repro-test (2026-12-30T15:21:44.349Z)
- ev-3: repro-run-pair for repro-test (2026-12-30T15:23:05.131Z)
- ev-4: check-run for checks-pass (2026-12-30T15:24:58.513Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-30T15:24:58.513Z)
- ev-6: repro-run-pair for repro-test (2026-12-30T15:25:45.568Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-30T15:25:51.608Z)
- ev-8: check-run for checks-pass (2026-12-30T15:27:43.065Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-30T15:27:43.065Z)
- ev-10: repro-run-pair for repro-test (2026-12-30T15:33:48.322Z)
- ev-11: migration-test for migration-compat-and-test (2026-12-30T15:33:54.287Z)
- ev-12: check-run for checks-pass (2026-12-30T15:35:45.226Z)
- ev-13: adr-impact-declaration for adr-impact-declaration (2026-12-30T15:35:45.226Z)
- ev-14: frozen-review for trust-review (2026-12-30T15:37:27.078Z, relayed)
- ev-15: living-doc-current for living-doc (2026-12-30T15:38:45.151Z)
<!-- ospec:evidence:end -->
