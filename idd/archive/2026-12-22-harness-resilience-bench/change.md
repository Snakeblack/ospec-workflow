# harness-resilience-bench

## Intent and acceptance

E4.21. Medir con un banco local y determinista cómo se recuperan las delegaciones interrumpidas.

Acceptance: Publicar entradas y resultados esperados antes de medir, cifras reproducibles del 100 % del corpus de arranque, terminación, continuidad y compatibilidad y los seis contadores de regresión a cero. Separar causas desconocidas, simulaciones, observaciones en vivo y pendientes por host, versión e instalación, con limitaciones de los siete destinos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T00:16:15.070Z):

> continua

Answer 1 — open-facts, user, 2026-12-22T00:17:36.616Z:

> ¿Cuándo debe bloquear una regresión del corpus simulado de E4.21? → En cada comprobación completa: ejecutar el corpus local en la batería habitual y fallar si falta un caso, cambia un resultado esperado o alguno de los seis contadores supera cero.

Answer 2 — user-decision, user, 2026-12-22T00:30:34.791Z:

> ¿Cómo retomar el árbol conservado tras confirmar de nuevo su identidad y exclusividad y cómo entregar las más de 400 líneas de E4.21? → Continuar en la sesión principal con una PR y size:exception: conservar juntos corpus, medidor, pruebas e informe, completar las obligaciones y ejecutar la batería completa en el host sin repetir el trabajador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/analysis/2026-12-22-harness-resilience-bench.md`, `docs/roadmaps/harness-evolution.md`, `scripts/evals/resilience/corpus.js`, `scripts/evals/resilience/resilience.js`, `scripts/evals/resilience/resilience.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Fijar la huella de las entradas y expectativas antes de medir. Ejecutar el mismo corpus en la orden local y la batería completa. Generar los paquetes en un directorio temporal, sustituir el proveedor y el proceso, y contrastar la reconciliación con el estado IDD releído. Contar aparte la incertidumbre de los bloqueos y la ausencia de causa en resultados válidos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-22T00:34:25.324Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-22T00:34:25.324Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-22T00:34:55.495Z)
- ev-4: frozen-review for trust-review (2026-12-22T00:37:12.795Z, relayed)
- ev-5: living-doc-current for living-doc (2026-12-22T00:37:22.435Z)
<!-- ospec:evidence:end -->
