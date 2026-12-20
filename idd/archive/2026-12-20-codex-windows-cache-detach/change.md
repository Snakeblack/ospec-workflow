# codex-windows-cache-detach

## Intent and acceptance

Dar margen al liberar la caché del plugin temporal de Codex en Windows antes del único segundo intento de retirada.

Acceptance: En la prueba de marketplace de Windows, ante failed to detach plugin cache entry con os error 5, esperar 1000 ms, releer el inventario y repetir remove una sola vez si la misma versión sigue activa y es la única. Sin espera en éxito ni otros errores o plataformas. Conservar el fallo persistente y los controles finales del perfil. Sin cambios del instalador. Reproducir con reloj y bloqueo temporal simulados sin dormir en pruebas unitarias. Limitar a dos archivos y menos de 70 líneas de diff. Para la reproducción en entorno aislado se puede usar node --test --experimental-test-isolation=none --test-name-pattern=removal scripts/configure/codex-plugin-runtime.test.js. Si el host impide lanzar procesos o registrar comprobaciones, devolver el bloqueo y las ediciones.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T08:50:10.857Z):

> corregir
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/configure/codex-marketplace-smoke.js`, `scripts/configure/codex-plugin-runtime.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener dos intentos como máximo. Solo ante el error transitorio específico de Windows se da un segundo de margen antes de volver a comprobar la misma versión activa. Inyectar la espera en el test para simular una caché ocupada y un cambio de inventario durante la espera.
<!-- ospec:decisions:end -->

Prior decision (memory): Aplicar E1.30 al final de SERIAL_TESTS y ampliar el caso de reparto existente. -> idd/archive/2026-12-20-codex-windows-session-checks/change.md: current

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T08:51:28.865Z)
- ev-2: repro-run-pair for repro-test (2026-12-20T08:51:33.061Z)
- ev-3: repro-run-pair for repro-test (2026-12-20T08:55:36.259Z)
- ev-4: check-run for checks-pass (2026-12-20T08:57:45.835Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-20T08:57:45.835Z)
- ev-6: living-doc-current for living-doc (2026-12-20T08:58:10.094Z)
<!-- ospec:evidence:end -->
