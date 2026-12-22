# codex-smoke-windows-lock

## Intent and acceptance

Corregir la retirada temporal de Codex en la prueba de Marketplace de Windows para bloqueos que persisten tras el primer segundo. Completa auto-claude-guard-check tras la CI de la PR 713.

Acceptance: En la prueba de Codex en Windows, tolerar la denegación de acceso transitoria al separar la caché incluso si falla el primer reintento. Antes de cada repetición comprobar que sigue instalada únicamente la misma versión activa. Conservar y propagar los fallos persistentes, sin que los oculte la limpieza del temporal. Otros errores, otras plataformas y éxito inmediato sin nuevas esperas. Cubrir de forma determinista con reloj inyectado. Mantener el instalador y el resto de la prueba intactos. Limitar el diff a 65 líneas entre ambos archivos para caber en la entrega de reemplazo.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T15:03:05.256Z):

> A

Answer 1 — user-decision, user, 2026-12-22T15:09:33.573Z:

> AGENTS.md exige parar tras los seis fallos del contador de turnos. ¿Cómo seguimos con la verificación de la corrección de Windows? → A. Usar un temporal aislado en /var/tmp: allí no hay un .git padre. Comprobar los seis casos, la compatibilidad y la batería completa y continuar la entrega si pasan, sin tocar los hooks.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/configure/codex-marketplace-smoke.js`, `scripts/configure/codex-plugin-runtime.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener el filtro de error exacto y el control de inventario de codex-windows-cache-detach. Ampliar solo el margen transitorio de la prueba temporal con esperas acotadas y progresivas. No ocultar fallos de desinstalación ni de limpieza.
- Cuatro esperas de 1, 2, 4 y 8 segundos ante el error exacto de separación de caché en Windows; si fallan la prueba y la limpieza, AggregateError conserva ambos errores originales.
<!-- ospec:decisions:end -->

Prior decision (memory): Mantener dos intentos como máximo. -> scripts/configure/codex-marketplace-smoke.js: current

En la PR #713, el job 157748942394 volvió a recibir el error 5 tras la espera de un segundo. La limpieza falló después con EBUSY en bin/node.exe. El límite anterior no cubre este caso.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-22T15:05:06.919Z)
- ev-2: repro-run-pair for repro-test (2026-12-22T15:06:02.613Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-22T15:07:33.001Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-22T15:10:17.350Z)
- ev-5: check-run for checks-pass (2026-12-22T15:12:56.990Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-22T15:12:56.990Z)
- ev-7: living-doc-current for living-doc (2026-12-22T15:12:57.203Z)
<!-- ospec:evidence:end -->
