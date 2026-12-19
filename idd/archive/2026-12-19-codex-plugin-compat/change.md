# codex-plugin-compat

## Intent and acceptance

Evitar que Codex cargue el mod de Claude y consultar Engram en su marketplace

Acceptance: El instalador de Codex detecta Engram sin consultar todos los marketplaces y evita el aviso por modules sin alterar Claude Code.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T12:21:00.169Z):

> lo que quiero es que si otra persona tuviese el mismo problema que yo, ya este resuelto al instalar codex, soluciona lo de engram, al cerrar codex y volver abrir salta un warning que pone esto: failed to parse plugin hooks config /home/sn4ke/.codex/plugins/cache/ospec-tools/ospec-workflow-mod/2.218.2/hooks/hooks.json: unknown field `modules`, expected `description` or `hooks` at line 3 column 11

Answer 1 — open-facts, user, 2026-12-19T12:22:46.562Z:

> ¿Cómo tratar el mod exclusivo de Claude ya habilitado en Codex? → Desactivarlo automáticamente solo en Codex: el mod solo debe funcionar en Claude Code.
> Si la consulta específica de Engram no responde, ¿qué debe comunicar el instalador? → Verificar localmente la configuración, el plugin y el MCP: distingue presencia estática de funcionamiento en vivo.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/engram-setup.test.js`, `scripts/configure/install-codex.js`, `scripts/configure/install-codex.test.js`, `scripts/lib/codex-config.js`, `scripts/lib/engram-detect.js`, `scripts/lib/k1-scope-guard.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Limitar la consulta de plugins de Codex al marketplace engram (en vivo responde en 34 ms) y ante fallo verificar localmente plugin habilitado, instalación y MCP en el home activo sin afirmar actividad en vivo. Desactivar automáticamente solo ospec-workflow-mod@ospec-tools en la configuración global de Codex al instalar, conservando el resto, sin editar caché ni Claude Code. Probar actualización e idempotencia.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T12:25:24.742Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-19T12:26:27.441Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-19T12:26:44.551Z)
- ev-4: check-run for checks-pass (2026-12-19T12:28:49.879Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-19T12:28:49.879Z)
- ev-6: living-doc-current for living-doc (2026-12-19T12:29:10.828Z)
<!-- ospec:evidence:end -->
