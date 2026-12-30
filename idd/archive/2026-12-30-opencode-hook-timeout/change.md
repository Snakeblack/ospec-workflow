# opencode-hook-timeout

## Intent and acceptance

Limitar el tiempo y la salida de los hooks de OpenCode sin abrir el guard ni exponer resultados sin censura

Acceptance: Con un proceso colgado o con exceso de salida, pre-tool-use deniega con motivo, post-tool-use retiene las cadenas sin bloquear y los hooks informativos descartan respuestas incompletas. Pruebas portables sin shell y diagnóstico para Windows sin .exe.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T08:52:35.745Z):

> Solo E1.145 opencode-hook-timeout según docs/roadmaps/harness-evolution.md, tras E1.144. windowsHide ya existe. Aplica límites reales de tiempo y salida, sin shell, pruebas portables con proceso colgado en Linux y Windows. Conserva pre-tool-use cerrado ante fallo y post-tool-use sin bloquear pero reteniendo salida si no se puede censurar (ADR 0008). E1.146 separado. Usa cambios acotados. Petición: necesito que ospec-workflow funcione correctamente en opencode 2 y en todos los entornos (pero especial atención a windows que suele dar problemas) ya hay cosas en el roadmap pero la idea es que funcione perfecto, hazlo en modo auto. Evitar depender de configuración personal, usar entornos limpios y datos ficticios. Sin inferencia externa para pruebas. Actualizar roadmap, contrato y matriz de capacidades con la evidencia real.

Answer 1 — open-facts, delegated, run auto-20261230-085104, 2026-12-30T08:52:51.142Z:

> ¿Qué límites de tiempo y salida se aplican por invocación del hook en OpenCode? → 4 segundos y 1 MiB: mantiene el plazo del lanzador de Claude y el límite de salida predeterminado de Node.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/generator/spec.md`, `scripts/check.js`, `scripts/check.test.js`, `scripts/configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js`, `scripts/lib/target-profiles/opencode-plugin.js`, `scripts/lib/target-profiles/opencode-plugin.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener la búsqueda de ospec-hooks.exe sin shell en Windows e indicar cómo instalar el ejecutable si falta. No lanzar archivos .cmd.
- Incluir las pruebas con plazo real en SERIAL_TESTS para evitar la contención del arranque en Windows y comprobar que se ejecutan exactamente una vez entre las cuatro particiones.
<!-- ospec:decisions:end -->

Cada hook se ejecuta con un plazo de 4 s, `SIGKILL` y un límite de salida de 1 MiB. El plugin conserva `windowsHide` y descarta la salida si el proceso falla, incluso si ya escribió un objeto JSON completo.

Según el ADR 0008, `pre-tool-use` deniega ante un fallo o una respuesta inválida. Una ejecución correcta admite la salida vacía y, en modo automático, el aviso de REQ-hooks-035. Si falla la censura, `post-tool-use` sustituye todas las cadenas del resultado por un aviso sin reproducir el texto del hook. El inicio de sesión y el fin de turno continúan sin usar la respuesta fallida.

En Linux, las pruebas del plugin generado reprodujeron el bloqueo con un proceso que ignoraba `SIGTERM` y el exceso de salida por ambos canales. Pasaron 35 pruebas del plugin y 49 de planificación y cobertura por plataforma. La batería completa de `run-23` registró 5970 pruebas superadas y 11 omitidas. Se comprobó el reparto entre las cuatro particiones de Windows. La ejecución en Windows queda pendiente de CI.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-30T08:55:36.728Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-30T08:58:58.866Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-30T09:00:12.915Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-30T09:00:51.490Z)
- ev-5: check-run for checks-pass (2026-12-30T09:03:01.696Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-30T09:03:01.696Z)
- ev-7: repro-run-pair for repro-test (2026-12-30T09:08:01.704Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-30T09:08:12.825Z)
- ev-9: check-run for checks-pass (2026-12-30T09:10:22.677Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-30T09:10:22.677Z)
- ev-11: frozen-review for trust-review (2026-12-30T09:11:44.165Z, relayed)
- ev-12: living-doc-current for living-doc (2026-12-30T09:12:47.554Z)
<!-- ospec:evidence:end -->
