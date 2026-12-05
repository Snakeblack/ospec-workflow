# opencode-install-discovery

## Intent and acceptance

Corregir el descubrimiento de instrucciones globales, skills locales, configuración V2/JSONC, frontmatter de agentes y variables de configuración de OpenCode (E1.121, #580)

Acceptance: En OpenCode 2.x, dentro de un proyecto, una instalación global carga el router y la regla de atribución y lista las skills de ospec (verificado en vivo con un modelo gratuito); la instalación local deja skills descubribles y fusiona opencode.json/opencode.jsonc sin sobrescribirlo; la configuración emitida y los agentes son compatibles con V2; se respetan OPENCODE_CONFIG_DIR y XDG_CONFIG_HOME; y ospec doctor da error con la instalación anterior, con tests de cada defecto.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-05T19:36:18.732Z):

> continua (E1.121 opencode-install-discovery, #580)

Answer 1 — open-facts, user, 2026-12-05T19:37:40.803Z:

> todas las recomendadas
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/generator/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-global-opencode.test.js`, `scripts/configure/install-target.js`, `scripts/configure/install-target.test.js`, `scripts/configure/mcp-prereqs.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/configure/validate-opencode.js`, `scripts/configure/validate-opencode.test.js`, `scripts/lib/context-baseline.js`, `scripts/lib/engram-detect.js`, `scripts/lib/opencode-config.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/target-profiles/opencode.js`, `scripts/lib/target-transform.js`, `scripts/lib/target-transform.test.js`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Instrucciones globales de OpenCode: setup:opencode escribe ospec-router y no-model-attribution en un bloque marcado de <configDir>/AGENTS.md (reutilizando instruction-block.js), retira el glob roto instructions/*.md de opencode.json(c) preservando entradas del usuario, deja de copiar instructions/ en global (podándolos vía manifiesto) y ospec doctor reporta error ante una instalación anterior sin bloque o con instructions/*.md.
- Skills locales en proyecto: dist/opencode emite las skills bajo .opencode/skills/ para descubrimiento nativo en OpenCode 1.x y 2.x; setup:opencode las remapea a <configDir>/skills/ y install-target.js actualiza sharedDirValue a .opencode/skills y fusiona opencode.json(c) en lugar de sobrescribirlo.
- Esquema V2 y JSONC: target-transform emite mcp.servers.<nombre> (sin enabled, con disabled solo si estaba desactivado) y conserva $schema; al fusionar se migran entradas V1 de mcp a mcp.servers, se edita opencode.jsonc con mergeJsoncFile si existe (sin preservar comentarios, ADR 0010), y engram-detect.js y mcp-prereqs.js aceptan V1 y V2.
- Frontmatter de agentes OpenCode: se elimina name: (el fichero fija id y name) y se sustituye tools: por el mapa permission: ("*": deny más herramientas permitidas en allow, con shell/subagent) para hacer efectiva la restricción de solo lectura en OpenCode 2.x sin salir de los techos de context-baseline.json.
- Resolución de directorio global OpenCode: precedencia unificada --dest > OPENCODE_CONFIG_DIR > $XDG_CONFIG_HOME/opencode > ~/.config/opencode en install-global-opencode.js, ospec-doctor-hosts.js, engram-detect.js e install-target.js (warnGlobalPluginShadow).
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-05T19:49:20.365Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-05T20:00:53.041Z)
- ev-3: check-run for checks-pass (2026-12-05T20:02:41.597Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-05T20:02:41.597Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-05T20:02:41.597Z)
- ev-6: living-doc-current for living-doc (2026-12-05T20:02:48.637Z)
<!-- ospec:evidence:end -->
