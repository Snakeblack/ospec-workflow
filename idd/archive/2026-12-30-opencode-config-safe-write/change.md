# opencode-config-safe-write

## Intent and acceptance

Proteger la configuración de OpenCode al reinstalar en proyecto y global

Acceptance: Ambos instaladores conservan BOM, CRLF, comentarios y servidores ajenos, avisan en colisiones, respaldan antes del cambio, omiten escrituras idénticas y solo retiran MCP propios intactos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T14:29:35.070Z):

> Proteger opencode.json y opencode.jsonc en instalación de proyecto y global, aceptar BOM, conservar comentarios y entradas de usuario con aviso ante colisión MCP, copia fechada antes del primer cambio, no reescribir configuración idéntica, propiedad MCP en manifiesto y retirar solo los propios sin alterar servidores modificados por el usuario. Reutiliza publishSettings y mergeProjectJsonc y verifica lo ya satisfecho, no nuevas dependencias. Comprobar interrupción de escritura y CRLF. Considera que el manifiesto del proyecto puede ser ajeno, hay recibo externo. Protege copias y secretos.

Answer 1 — open-facts, delegated, run auto-20261230-142818, 2026-12-30T14:29:57.981Z:

> ¿Dónde y cuándo guardar la copia fechada de la configuración previa? → En la caché privada fuera del destino al cambiar un fichero existente: evita publicar secretos y permite recuperar cada versión.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/install/spec.md`, `scripts/configure/install-engine.test.js`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-target.js`, `scripts/configure/install-target.test.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/lib/opencode-config.js`, `tests/integration/mcp-pin-upgrade.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Ambos instaladores comparten el editor JSONC de proyecto y publishSettings, que ya comprueba cambios concurrentes y revierte con el diario. Guardar la copia fuera del destino evita versionar credenciales.
- El manifiesto guarda el fichero y huellas de servidores instalados. En proyecto cada huella requiere el recibo externo porque el repositorio puede alterar su manifiesto. Sin prueba se conserva la entrada.
<!-- ospec:decisions:end -->

La única excepción histórica es la definición global V1 de MarkItDown. Si coincide exactamente con la distribuida en `0.0.1a4` y no hay bloque `mcp.servers`, se migra a `0.0.1a7` sin adquirir su propiedad. Una personalización impide esa actualización.

Para revertir una sustitución, restaurar los bytes de la copia fechada en `~/.cache/ospec-workflow/` antes de reinstalar la versión anterior. Si la copia falla, el original queda intacto.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-30T14:35:27.907Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-30T14:38:48.303Z)
- ev-3: repro-run-pair for repro-test (2026-12-30T14:39:49.998Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-30T14:39:52.682Z)
- ev-5: check-run for checks-pass (2026-12-30T14:41:45.020Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-30T14:41:45.020Z)
- ev-7: repro-run-pair for repro-test (2026-12-30T14:42:17.847Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-30T14:42:20.333Z)
- ev-9: check-run for checks-pass (2026-12-30T14:44:12.654Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-30T14:44:12.654Z)
- ev-11: living-doc-current for living-doc (2026-12-30T14:45:30.007Z)
<!-- ospec:evidence:end -->
