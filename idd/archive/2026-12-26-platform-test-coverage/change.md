# platform-test-coverage

## Intent and acceptance

Detectar en CI particiones perdidas y pruebas críticas omitidas por plataforma (E1.210)

Acceptance: Las ocho particiones actuales informan por sistema, arquitectura, destino, caso, resultado, motivo y enlace al trabajo. Se exigen las pruebas de parada y transcripción, las cuatro combinaciones de descendientes en Windows, ambos cierres POSIX, PATH en Linux y los siete destinos generados con proveedores simulados, distinguiendo CLI real. Go conserva sus pruebas nativas. Una ejecución aislada falla con diagnóstico al retirar una partición o saltar el descendiente en Windows, acepta la omisión fuera de Windows y pasa restaurada. La ficha deja pendiente la CI nativa y mantiene E1.85.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T08:29:24.089Z):

> Implementa E1.210 platform-test-coverage de la certificación multiplataforma. Reutiliza la matriz de Validate Harness para recoger resultados por partición, detectar casos críticos omitidos y producir informes enlazados. Incluye la contraprueba de partición perdida y de omisión del descendiente en una ejecución de prueba aislada sin hacer fallar la CI de entrega. Trabaja solo esta ficha de docs/roadmaps/harness-evolution.md, con sus criterios verificables, pruebas de regresión y documentación. Preserva los checks existentes y E1.85 como siguiente. Actualiza la ficha con el alcance real y deja explícita la comprobación nativa pendiente de CI. Mantén el cambio revisable (presupuesto 400 líneas sin generados), sin sacrificar cobertura. La sesión principal gestiona PR, pruebas remotas y entrega. Usa un TMPDIR privado creado por mktemp -d en /var/tmp sin .git para las comprobaciones con permisos del host si falla la sonda de Linux según AGENTS.md. No publiques ni manipules release ni uses credenciales de inferencia en los tests.

Answer 1 — open-facts, user, 2026-12-26T08:53:21.028Z:

> ¿Qué datos se conservan para reunir los resultados de cada partición? → Un platform.json por trabajo en los artefactos de la ejecución: permite reunir casos, motivos, recuentos y enlaces sin guardar la salida completa ni escribir en el proyecto
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/build-hooks.yml`, `.github/workflows/validate-harness.yml`, `CONTRIBUTING.md`, `docs/roadmaps/harness-evolution.md`, `scripts/check.js`, `scripts/ci/platform-coverage.js`, `scripts/ci/platform-coverage.test.js`, `scripts/evals/resilience/resilience.test.js`, `scripts/lib/auto-hosts.test.js`, `scripts/lib/auto-run.test.js`, `scripts/lib/headless-session.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Recoger los resultados de las pruebas existentes sin repetirlas. Unir las particiones en Validate Harness, verificar en su propio trabajo los casos nativos de Go y enlazar los trabajos que los ejecutaron. Reutilizar el banco de resiliencia para los siete destinos. Comprobar ambos fallos sobre copias aisladas y conservar los controles actuales de entrega.
- Identificar cada caso crítico en el TAP que ya genera check.js y exigirlo una vez por sistema en una lista independiente de la matriz. Enlazar cada partición por el identificador de su trabajo. En Go leer los eventos JSON de la misma batería nativa.
- Disparar el temporizador del turno tras observar actividad real del proceso. Comprobar la terminación nativa y la escritura del descendiente con ficheros temporales, sin depender de cuánto tarde en arrancar el runner.
<!-- ospec:decisions:end -->

Prior decision (memory): auto-conductor, lanzador compartido -> scripts/lib/headless-session.js: current
Prior decision (memory): certificación planificada en #725, sigue E1.85 -> docs/roadmaps/harness-evolution.md: current
Prior decision (memory): conforms ADR 0010, conforms ADR 0005 -> idd/archive/2026-10-11-knowledge-memory-loop/state.yaml: current

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-26T08:47:22.768Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-26T08:47:22.768Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-26T08:53:40.819Z)
- ev-4: living-doc-current for living-doc (2026-12-26T08:53:56.573Z)
<!-- ospec:evidence:end -->
