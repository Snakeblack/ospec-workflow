# auto-permission-diagnostics

## Intent and acceptance

E1.207. Evitar permisos por menciones de apagado y por ejemplos de credenciales en nombres de pruebas.

Acceptance: En Node y Go, citar shutdown en una decisión y consultar un log de pruebas inocuo pasan, ejecutar el apagado y leer credenciales siguen pidiendo aprobación. Comprobar el flujo automático con ejemplos sintéticos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T10:19:03.880Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T10:22:37.582Z:

> ¿Qué argumentos de texto debe reconocer la regla de apagado? → A. Limitar la excepción a texto literal de --decision en ospec: cubre el incidente y conserva la protección ante intérpretes y órdenes ambiguas.

Answer 2 — user-decision, user, 2026-12-21T10:32:01.121Z:

> ¿Cómo corregimos la prueba antes de repetir los checks y pasar a revisión? → A. Usar una entrada explícita de npm install en esa prueba: verifica el permiso sin depender del orden del corpus.

Answer 3 — user-decision, user, 2026-12-21T10:38:06.239Z:

> ¿Cómo quieres proceder? → A. Conservar la petición para continuar en otro entorno compatible: mantiene el árbol, los límites y la revisión pendiente hasta disponer de cobertura válida.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_auto_test.go`, `internal/hooks/pretooluse_test.go`, `internal/hooks/textarguments.go`, `internal/rules/rules.go`, `internal/testdata/auto-permission-diagnostics.json`, `internal/testdata/auto-permission/cases.json`, `internal/testdata/text-arguments/cases.json`, `openspec/specs/hooks/spec.md`, `scripts/hooks/lib/secret-scan.test.js`, `scripts/hooks/lib/text-arguments.js`, `scripts/hooks/pre-tool-use-auto.test.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/lib/auto-conductor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sustituir las muestras en los títulos de pruebas por identificadores neutros. Conservar el escaneo íntegro de los logs.
- Reproducir la orden compuesta de E1.207 con datos sintéticos. Asigna P a una ruta literal, O="$P/bin/ospec", C al cambio, ejecuta "$O" signals --change "$C" con --decision literal y después sed, rg y "$P/bin/node" -p process.execPath. El log produjo siete coincidencias en los títulos de secret-scan.test.js:179.
- Mantener la lista general de órdenes sin cambios. Solo para la secuencia de signals seguida de diagnósticos acotados, quitar la palabra de apagado de la decisión literal. Verificar el conductor real con host simulado.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T10:26:08.533Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-21T10:30:00.086Z)
- ev-3: check-run for checks-pass (2026-12-21T10:34:19.652Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-21T10:34:19.652Z)
- ev-5: frozen-review for trust-review (2026-12-21T10:50:24.355Z, relayed)
- ev-6: frozen-review for trust-review (2026-12-21T10:58:32.355Z, relayed)
- ev-7: check-run for checks-pass (2026-12-21T11:00:42.567Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-21T11:00:42.567Z)
- ev-9: living-doc-current for living-doc (2026-12-21T11:01:16.409Z)
<!-- ospec:evidence:end -->
