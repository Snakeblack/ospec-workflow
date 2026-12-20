# codex-hooks-powershell

## Intent and acceptance

Corregir la invocación de los seis hooks de Codex en PowerShell (#670)

Acceptance: PowerShell acepta los seis commandWindows con y sin espacios y SessionStart devuelve contexto IDD usando el comando instalado. Unix conserva su comando.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T00:23:18.352Z):

> mi hermano se instalo el plugin para codex y le da error en los hooks ha abierto una issue, lo resolveremos en la siguiente sesion. continua
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/configure/codex-marketplace-smoke.js`, `scripts/configure/codex-marketplace.js`, `scripts/configure/codex-marketplace.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Anteponer & solo a commandWindows del marketplace, conservar las dos rutas entre comillas y probar los seis comandos con el analizador de PowerShell en Windows y SessionStart con el comando instalado y entrada JSON. Mantener el runtime y los permisos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T00:26:39.376Z)
- ev-2: check-run for checks-pass (2026-12-20T00:31:03.228Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T00:31:03.228Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-20T00:31:21.725Z)
- ev-5: living-doc-current for living-doc (2026-12-20T00:31:25.931Z)
<!-- ospec:evidence:end -->
