# idd-flow-small-fixes

## Intent and acceptance

Corregir los defectos de flujo de E1.166 en intent, el diálogo de Claude, el guard de Bash y las opciones de user-decision

Acceptance: Cada caso de E1.166 tiene prueba. Un intent rechazado no deja carpeta vacía y desaparece la vacía de agent-standing-approval. El mod conserva la pregunta por sesión mientras siga igual y abierta sin repetir next innecesario. Bash permite citas documentales y bloquea el uso de la fuente reservada. Las etiquetas de user-decision quedan sin el índice de pregunta.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T15:56:18.191Z):

> continua

Answer 1 — open-facts, user, 2026-12-22T16:08:39.343Z:

> ¿Qué debe hacer user-decision con el prefijo 1= de las opciones? → Normalizar: quitar 1= al presentar y guardar la etiqueta, manteniendo el formato sin índice
> ¿Cómo tratar las citas de la fuente reservada en scripts de Bash? → Solo datos comprobables: permitir citas en mensajes, búsquedas y escrituras literales reconocibles, manteniendo el bloqueo si el script es ambiguo

Answer 2 — user-decision, user, 2026-12-22T18:16:04.533Z:

> Go falló en internal/hooks con .git en TMPDIR y /tmp. AGENTS.md exige parar. ¿Cómo reanudamos la verificación de E1.166? → Temporal privado: repetir la batería de Go en un directorio de /var/tmp sin .git, sin modificar pruebas ni hooks, y seguir si pasa

Answer 3 — user-decision, user, 2026-12-22T19:01:48.876Z:

> ¿Cómo cerramos el criterio local de E1.166? → Retirada manual: el mantenedor ejecuta rmdir idd/agent-standing-approval en la raíz y se verifica su ausencia antes del cierre

Answer 4 — user-decision, user, 2026-12-22T19:40:11.519Z:

> hecho
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/textarguments.go`, `internal/rules/rules.json`, `internal/testdata/text-arguments/cases.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `mods/claude/ospec-workflow-mod/types/index.d.ts`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/hooks/lib/text-arguments.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-store.js`, `scripts/ospec.js`, `scripts/ospec.test.js`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Separar CLI, mod y guard. Cubrir los cinco casos de E1.166 con regresiones, conservar las comprobaciones de procedencia y actualizar la ficha y el siguiente del roadmap.
- Dar al mod la primera decisión en status bajo la marca del diálogo y conservar next antes de firmar. Guardar solo la identidad de la pregunta en el estado de sesión. Aplicar la misma distinción entre datos y argumentos en los lectores POSIX de Node y Go.
- Reservar la pregunta solo después de comprobar el emparejamiento. Evitar etiquetas de pantalla repetidas y mantener el rechazo de argumentos reservados en órdenes compuestas en ambos motores.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-22T16:22:03.331Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-22T16:22:28.045Z)
- ev-3: check-run for checks-pass (2026-12-22T16:27:11.353Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-22T16:27:11.353Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-22T16:27:11.353Z)
- ev-6: repro-run-pair for repro-test (2026-12-22T18:16:40.999Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-22T18:16:48.473Z)
- ev-8: check-run for checks-pass (2026-12-22T18:31:10.065Z)
- ev-9: contract-spec-and-test for contract-spec-and-test (2026-12-22T18:31:10.065Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-22T18:31:10.065Z)
- ev-11: frozen-review for trust-review (2026-12-22T18:31:18.465Z, relayed)
- ev-12: repro-run-pair for repro-test (2026-12-22T18:32:11.940Z)
- ev-13: migration-test for migration-compat-and-test (2026-12-22T18:32:18.636Z)
- ev-14: check-run for checks-pass (2026-12-22T18:35:31.164Z)
- ev-15: contract-spec-and-test for contract-spec-and-test (2026-12-22T18:35:31.164Z)
- ev-16: adr-impact-declaration for adr-impact-declaration (2026-12-22T18:35:31.164Z)
- ev-17: repro-run-pair for repro-test (2026-12-22T18:36:29.322Z)
- ev-18: migration-test for migration-compat-and-test (2026-12-22T18:36:33.242Z)
- ev-19: check-run for checks-pass (2026-12-22T18:39:53.742Z)
- ev-20: contract-spec-and-test for contract-spec-and-test (2026-12-22T18:39:53.742Z)
- ev-21: adr-impact-declaration for adr-impact-declaration (2026-12-22T18:39:53.742Z)
- ev-22: frozen-review for trust-review (2026-12-22T18:40:18.734Z, relayed)
- ev-23: repro-run-pair for repro-test (2026-12-22T18:41:27.481Z)
- ev-24: migration-test for migration-compat-and-test (2026-12-22T18:41:35.247Z)
- ev-25: check-run for checks-pass (2026-12-22T18:44:50.420Z)
- ev-26: contract-spec-and-test for contract-spec-and-test (2026-12-22T18:44:50.420Z)
- ev-27: adr-impact-declaration for adr-impact-declaration (2026-12-22T18:44:50.420Z)
- ev-28: frozen-review for trust-review (2026-12-22T18:44:58.968Z, relayed)
- ev-29: living-doc-current for living-doc (2026-12-22T19:40:21.710Z)
<!-- ospec:evidence:end -->
