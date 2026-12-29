# windows-review-sandbox

## Intent and acceptance

Restaurar las lecturas aisladas de los revisores y el explorador del plugin de Codex en Windows nativo

Acceptance: En win32 los roles de solo lectura especifican el aislamiento de Windows incluso con --ignore-user-config. Antes del catálogo de despacho y del modelo se verifica una lectura local sin tarea con perfil de solo lectura y política administrada. Un fallo detiene el primer lanzamiento con diagnóstico y sin evidencia. Conservar approval_policy=never, MCP vacío, sin subagentes ni cambios de configuración, sin degradar permisos, repetir revisiones ni afectar al trabajador, Linux o macOS. Cubrir ejecutable nativo y shim npm, errores y flujo correcto. Documentar el diagnóstico separado del hook Stop.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-29T12:10:29.825Z):

> ponte con la solución definitiva para Windows, manteniendo todas las restricciones de seguridad

Answer 1 — user-decision, user-unverified, 2026-12-29T12:37:35.234Z:

> ¿Cómo continuar tras los seis fallos del contador de turnos en la batería local, con un .git en la raíz temporal del host? → Revalidar con TMPDIR=/var/tmp: aislar las pruebas de la raíz Git temporal, renovar la reproducción y repetir todos los controles sin modificar el entorno global
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `docs/plugin-installation.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En Windows solo en los roles que aíslan la configuración, pasar a sandbox y exec los mismos ajustes fijos windows.sandbox="elevated" y features.prefer_mxc=true para que Codex use MXC según disponibilidad y política o el aislamiento con cuentas restringidas. Nunca solicitar unelevated, cambiar la máquina, importar el perfil personal ni eludir requisitos. Usar sandbox --include-managed-config --permission-profile :read-only con PowerShell del sistema sin perfil ni interacción y una lectura fija con salida comprobada, plazo y sin tarea. Mantener el shim npm y shell:false. Distinguir el sondeo de una garantía de ejecución o de una revisión real.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-29T12:12:38.578Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-29T12:15:04.299Z)
- ev-3: repro-run-pair for repro-test (2026-12-29T12:37:45.164Z)
- ev-4: check-run for checks-pass (2026-12-29T12:39:51.569Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-29T12:39:51.569Z)
- ev-6: frozen-review for trust-review (2026-12-29T12:42:18.422Z, relayed)
- ev-7: repro-run-pair for repro-test (2026-12-29T12:42:49.629Z)
- ev-8: check-run for checks-pass (2026-12-29T12:44:51.648Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-29T12:44:51.648Z)
- ev-10: living-doc-current for living-doc (2026-12-29T12:44:59.574Z)
<!-- ospec:evidence:end -->
