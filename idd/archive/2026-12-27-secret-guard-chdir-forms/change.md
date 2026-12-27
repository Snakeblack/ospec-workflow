# secret-guard-chdir-forms

## Intent and acceptance

Invalidar la exención de directorio tras cambios en funciones y ramas de case en Node y Go

Acceptance: Ambos guards deniegan la lectura tras cd, pushd o popd en las formas reproducidas y conservan la exención sin cambio.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T03:59:51.938Z):

> E1.96 secret-guard-chdir-forms, segunda tarea de diez. Reproduce el bug de exención de directorio del guard de secretos en funciones y ramas case en Node y Go. En main tras Avisos, el sondeo Node con un directorio ficticio id_ed25519 detectó el fallo en función pero ya deniega tres formas case. Confirma los resultados en ambos runtimes y corrige solo las lagunas reales. Añade cobertura de paridad con pruebas sintéticas sin leer secretos reales ni ejecutar los comandos del corpus. No adelantes PR5. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD.

Answer 1 — user-decision, user, 2026-12-27T10:14:26.008Z:

> Autorizo compartir con OpenAI mediante Codex el código y los datos necesarios solo para la revisión independiente de solo lectura de E1.96 y, si procede, la validación de sus correcciones.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/secretguards_corpus_test.go`, `internal/hooks/shellfileaccess.go`, `internal/testdata/secret-guards/cases.json`, `scripts/hooks/lib/secret-guards.corpus.test.js`, `scripts/hooks/lib/shell-file-access.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sondeo previo en 8c53f6b2 con namesDeniedFile, directorio simulado id_service y rg TODO como dato. Node y Go permiten el control y fallan con f(), f (), function f y function f() porque el recorrido consume el primer comando como argumento. También permiten (x) cd y x)cd porque no ven un cierre suelto al final de palabra. Ya deniegan x) cd, a|x) cd y una segunda rama x) cd. Fijar estas tres en el corpus sin cambiar su tratamiento. Limitar la corrección a la detección de cambio de directorio. Usar TMPDIR=/var/tmp siempre, corpus sintético compartido con directorio ficticio id_ed25519, sin ejecutar sus órdenes ni leer secretos. Retirar E1.96 de la cola sin iniciar PR5. Máximo 400 líneas de revisión.
- Prior decision (memory): Avisos de atribución cerrado. Sigue E1.96 secret-guard-chdir-forms -> docs/roadmaps/harness-evolution.md: current. La cola de main confirma el orden.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T04:02:20.803Z)
- ev-2: check-run for checks-pass (2026-12-27T04:05:21.809Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-27T04:05:21.809Z)
- ev-4: frozen-review for trust-review (2026-12-27T10:16:33.663Z, relayed)
- ev-5: frozen-review for trust-review (2026-12-27T10:18:44.108Z, relayed)
- ev-6: check-run for checks-pass (2026-12-27T10:21:27.263Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-27T10:21:27.263Z)
- ev-8: living-doc-current for living-doc (2026-12-27T10:21:35.771Z)
<!-- ospec:evidence:end -->
