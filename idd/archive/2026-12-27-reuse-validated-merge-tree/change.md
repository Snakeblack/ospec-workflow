# reuse-validated-merge-tree

## Intent and acceptance

Evitar la matriz duplicada de Validate Harness tras integrar una PR idéntica

Acceptance: Cada PR mantiene matriz y cobertura completas. Cada push a main solo las reutiliza con prueba inequívoca del éxito para el mismo árbol y padres. Toda duda activa la batería.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T20:12:15.662Z):

> Resuelve solo la fricción de CI duplicada en Validate Harness al pasar de PR a main, cambio reuse-validated-merge-tree. El usuario pausa la cola antes de PR7, no cambies su orden. En #750 PR run 52162431213 head_sha corresponde al segundo padre del merge 08857e7c, pull_requests vacío tras merge. Push 52163493693 repite matriz. Reducir latencia en entregas seriales del propio repo. Mantener matriz completa de PR, cobertura, validación de main para cada SHA, Build ospec-hooks, espera y garantías de Marketplace. Reutiliza solo evidencia fiable inequívoca de éxito completo del mismo workflow y repo para el árbol y ambos padres exactos realmente probados, nunca solo head_sha, etiqueta o artefacto no fiable. Ante duda, permisos ausentes, cambio de controles, contexto incompatible o error ejecuta la batería normal. Pruebas positivas y negativas. Limita la solución a CI, tests y docs cuando sea viable. No toques plugin ni permisos de escritura ni lances workflows externos. No adelantes las fricciones de autorización. Conserva exclusiones Git globales. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. No uses /tmp para pruebas porque contiene .git. Usa TMPDIR=/var/tmp y CLI del repositorio para el conductor. Si falla la sonda de stdin de un worker, la sesión que lo lanzó debe ejecutar ospec check con permisos del host. Para que el último cierre pueda acreditar el árbol Git, ejecuta ospec close con permisos del host. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/reuse-validation.js`, `.github/workflows/validate-harness.yml`, `docs/roadmaps/harness-evolution.md`, `scripts/ci/reuse-validation.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En 08857e7c Git confirma árbol bd954fd0 y padres fc0da658 y af30625b. Validate Harness dispara ocho jobs y coverage en ambos eventos sin comparar evidencia. Marketplace ya espera ambos workflows por SHA y no precisa cambios.
- Vincular la ejecución PR a github.sha sintético mediante metadatos de Actions controlados por el workflow, resolver el commit en GitHub y contrastar árbol y padres en orden. Verificar controles sin cambios, identidad y éxito de todos los jobs. Evitar confiar en datos producidos por código de PR.
- En 08857e7c, 20 de 20 merges recientes por primer padre tienen el árbol de su segundo padre y 19 conservan los controles de CI. Son candidatos, no pruebas. El push 52163493693 repitió la matriz de 52162431213. La lista pull_requests de ese run quedó vacía al integrar la PR #750.
- Limitar la reutilización al push ordinario de una PR local integrada en main, con una única ejecución de PR y un solo intento. Comprobar el checkout de cada partición y de cobertura antes de ejecutar código del repositorio. Leer los pasos de Actions y el objeto Git del merge sintético. Si cambia un control, no ejecutar el comparador del nuevo árbol.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T20:23:08.784Z)
- ev-2: check-run for checks-pass (2026-12-27T20:28:26.833Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-27T20:28:41.232Z)
- ev-4: living-doc-current for living-doc (2026-12-27T20:28:50.025Z)
<!-- ospec:evidence:end -->
