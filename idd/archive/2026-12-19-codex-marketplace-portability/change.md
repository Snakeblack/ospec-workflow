# codex-marketplace-portability

## Intent and acceptance

Corregir la generación del plugin IDD con finales de línea de Windows y la prueba de delegación de Linux

Acceptance: El empaquetado con LF y CRLF excluye SDD tanto del router como de la política de modelos y conserva un lanzador Unix ejecutable con LF. La CLI de prueba consume y comprueba la tarea en exec sin entregarla a sandbox. Se mantienen los errores del ejecutor real. Añadir regresiones deterministas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T21:15:40.884Z):

> antes de subir nada debe probarse la idea es que funcione todo correctamente y que funcione a cualquiera, tanto si un usuario tenga un AGENTS.md y tenga otras configuraciones ya, como un usuario que no tenga nada y acaba de descargar codex
>
> si
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/configure/codex-marketplace.js`, `scripts/configure/codex-marketplace.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Normalizar los finales de línea solo al empaquetar los recursos afectados. En Linux el doble de la CLI lee la tarea en exec y la sonda no recibe la tarea. Los errores reales de ejecución siguen bloqueando el rol.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T21:16:56.365Z)
- ev-2: check-run for checks-pass (2026-12-19T21:19:23.790Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T21:19:23.790Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-19T21:19:32.141Z)
- ev-5: living-doc-current for living-doc (2026-12-19T21:19:41.827Z)
<!-- ospec:evidence:end -->
