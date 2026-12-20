# codex-worker-stdin

## Intent and acceptance

Evitar que idd-worker de Codex quede bloqueado cuando un subproceso no recibe el fin de entrada en Linux (F19, F21, F32)

Acceptance: Con una entrada que no se cierra, detectar el bloqueo en tiempo acotado y devolver el trabajo pendiente a la sesión principal sin registrar éxito ni relajar el aislamiento. Con entrada funcional, conservar la ejecución normal.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T14:37:18.888Z):

> retomamos para resolver fricciones de codex

Answer 1 — open-facts, user, 2026-12-20T14:38:17.445Z:

> ¿Cuándo detectar que el entorno del trabajador de Codex no cierra la entrada de los subprocesos? → Antes de lanzar idd-worker en Linux: Una sonda acotada en su modo de aislamiento permite pasar el trabajo a la sesión principal sin gastar un turno del trabajador, incluso si alguna tarea podría ejecutarse.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/target-capabilities.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Sondear solo idd-worker en Linux con el modo del rol y el Node del plugin. Limitar a 3 s la lectura hasta EOF dentro de los 10 s de la sonda. Si falla, conservar las obligaciones en la sesión principal.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T14:39:20.345Z)
- ev-2: check-run for checks-pass (2026-12-20T14:41:56.089Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T14:41:56.089Z)
- ev-4: living-doc-current for living-doc (2026-12-20T14:42:04.298Z)
<!-- ospec:evidence:end -->
