# worker-check-isolation

## Intent and acceptance

Evitar que las verificaciones del trabajador se bloqueen por la entrada estándar del sandbox de Linux y que la prueba de Marketplace pierda el directorio temporal aislado.

Acceptance: La prueba de Marketplace usa su directorio temporal privado también en el proceso hijo. Ante EPERM o falta de EOF reproducibles, la batería no se atasca ni se vuelve a delegar en el mismo entorno incompatible. La verificación completa sigue siendo obligatoria, con permisos del host, sin rebajar el aislamiento ni producir evidencia con una sonda. Mantener el comportamiento en entornos compatibles.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T21:41:43.067Z):

> A, pero deberiamos de ver y solucionar de raiz

Answer 1 — open-facts, user, 2026-12-21T21:55:51.058Z:

> ¿Dónde gestionar la incompatibilidad confirmada de la entrada estándar del sandbox con las pruebas de este repositorio? → En este repositorio: detectar el bloqueo antes de la batería y pasar la verificación a la sesión principal sin cambiar la delegación de otros proyectos.

Answer 2 — user-decision, user-unverified, 2026-12-21T22:10:19.818Z:

> continúa con worker-check-isolation

Answer 3 — user-decision, user, 2026-12-21T22:21:42.495Z:

> ¿Cómo continuar tras los ocho fallos del check del host, con errores de cuota en /tmp, y la señal persistent-data por el temporal staged-check.mjs? → Confirmar que staged-check.mjs es temporal y repetir en el host con TMPDIR privado en disco: retirar la señal de persistencia y comprobar la batería completa fuera de la cuota de /tmp sin borrar datos.

Answer 4 — retract persistent-data, user, 2026-12-21T22:21:42.848Z:

> A
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `agents/idd-worker.agent.md`, `docs/roadmaps/harness-evolution.md`, `scripts/check.js`, `scripts/check.test.js`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/idd-protocol.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Opción A. Limitar el cambio al repositorio. La pauta local de AGENTS.md y una sonda acotada del proyecto deben permitir detectar la incompatibilidad antes de ospec check y devolver la verificación completa a la sesión principal sin reintentar en ese sandbox. No modificar los agentes ni las skills distribuidos. En Linux se observó spawnSync con stdin por defecto y error EPERM aun con status 0, e input sin EOF con ETIMEDOUT. En el test de Marketplace el hijo reconstruye env y pierde TMPDIR. Las pruebas del trabajador deben ser específicas y compatibles con su entorno. Solo la sesión principal puede completar la verificación en el host ante esa limitación.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-21T21:58:48.746Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-21T22:11:36.667Z)
- ev-3: check-run for checks-pass (2026-12-21T22:24:19.588Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-21T22:24:19.588Z)
- ev-5: living-doc-current for living-doc (2026-12-21T22:24:19.790Z)
<!-- ospec:evidence:end -->
