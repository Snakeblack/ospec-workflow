# codex-role-readiness

## Intent and acceptance

Permitir lectura al explorador del plugin de Codex y detectar antes del despacho los sandboxes anidados que no funcionan

Acceptance: En el plugin, idd-explorer puede leer y citar con comandos de solo lectura, sin editar ni ejecutar el proyecto. El iniciador reconoce la imposibilidad de abrir el sandbox de Codex anidado en Linux antes de gastar una llamada de modelo, indica la ejecución autorizada desde el host y nunca rebaja permisos. Pruebas reales de lectura y escritura aislada y pruebas de regresión.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T15:50:53.493Z):

> antes de subir nada debe probarse la idea es que funcione todo correctamente y que funcione a cualquiera, tanto si un usuario tenga un AGENTS.md y tenga otras configuraciones ya, como un usuario que no tenga nada y acaba de descargar codex. ok entonces hazlo y continuamos con lo siguiente
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/codex-marketplace.js`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.js`, `scripts/configure/codex-plugin-runtime.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Limitar el ajuste del explorador al paquete Codex. Comprobar antes del lanzamiento si se puede arrancar el sandbox anidado con una operación de solo lectura sin modelo ni acceso a red. Si no se puede, pedir al host ejecución autorizada del lanzador del rol con su propio sandbox intacto. No cambiar permisos ni reintentar revisiones fallidas.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T15:54:19.060Z)
- ev-2: check-run for checks-pass (2026-12-19T15:56:55.018Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T15:56:55.018Z)
- ev-4: frozen-review for trust-review (2026-12-19T15:59:53.359Z, relayed)
- ev-5: living-doc-current for living-doc (2026-12-19T16:00:27.399Z)
<!-- ospec:evidence:end -->
