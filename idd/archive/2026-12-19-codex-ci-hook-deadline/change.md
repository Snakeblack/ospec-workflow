# codex-ci-hook-deadline

## Intent and acceptance

Ejecutar en serie la prueba de permisos automáticos del lanzador que agotó su plazo en la CI de Codex

Acceptance: El conjunto scripts/hooks/pre-tool-use-auto.test.js queda fuera de la fase paralela de scripts/check.js y se ejecuta una sola vez en serie entre todos los shards. Una prueba de regresión cubre esa selección. Conservar los tiempos de espera y las decisiones de seguridad del runtime. El fallo anterior de Windows se documenta en el job 155783136151 de #660.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T20:17:47.620Z):

> antes de subir nada debe probarse la idea es que funcione todo correctamente y que funcione a cualquiera, tanto si un usuario tenga un AGENTS.md y tenga otras configuraciones ya, como un usuario que no tenga nada y acaba de descargar codex
>
> perfecto continuq entonces
>
> continua
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/check.js`, `scripts/check.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar la política E1.30 al archivo pre-tool-use-auto.test.js sin reintentos, sin omitir casos y sin alterar el plazo ni las decisiones del lanzador. GitHub Actions en Windows agotó los cuatro segundos de la prueba con Git y árbol sucio (#660, job 155783136151). La prueba de macOS de #659 ya es serial y la causa no está confirmada.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T20:18:46.173Z)
- ev-2: check-run for checks-pass (2026-12-19T20:20:53.508Z)
- ev-3: living-doc-current for living-doc (2026-12-19T20:22:09.428Z)
<!-- ospec:evidence:end -->
