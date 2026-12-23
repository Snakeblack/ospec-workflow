# quitar-mcp-context7

## Intent and acceptance

Quitar el servidor MCP Context7 de la configuracion por defecto y de la documentacion de ospec-workflow

Acceptance: El .mcp.json fuente, las salidas generadas, los fixtures, las especificaciones y la documentacion vigente solo declaran MarkItDown; no queda ninguna referencia a Context7 en el comportamiento ni en los contratos, y las instalaciones existentes no borran entradas MCP ajenas

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-23T11:25:14.945Z):

> quiero quitar el mcp context7 de ospec-workflow
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.mcp.json`, `README.es.md`, `README.md`, `SECURITY.md`, `docs/codex/README.md`, `docs/mcp-policy.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `internal/testdata/secret-redaction/cases.json`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/generator/spec.md`, `openspec/specs/install/spec.md`, `scripts/check.js`, `scripts/configure/__fixtures__/golden/claude/.mcp.json`, `scripts/configure/__fixtures__/golden/github-copilot/.mcp.json`, `scripts/configure/__fixtures__/golden/opencode/opencode.json`, `scripts/configure/__fixtures__/source/.mcp.json`, `scripts/configure/engram-setup.test.js`, `scripts/configure/install-codex.test.js`, `scripts/configure/install-cursor.test.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/configure/validate-codex.test.js`, `scripts/evals/bench/hosts/gentle-ai.js`, `scripts/evals/bench/hosts/gentle-ai.test.js`, `scripts/hooks/lib/idd-nudge.test.js`, `scripts/lib/auto-host-antigravity.test.js`, `scripts/lib/claude-router.js`, `scripts/lib/claude-router.test.js`, `scripts/lib/content-export.test.js`, `scripts/lib/ospec-gitignore.test.js`, `scripts/lib/target-transform.test.js`, `scripts/lib/verify-lineage-candidate-store.test.js`, `scripts/setup-git-hooks.test.js`, `tests/integration/installation-convergence.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Se elimina la entrada context7 de .mcp.json y se conserva MarkItDown como unico servidor MCP por defecto; los instaladores no borran entradas MCP preexistentes del usuario y solo dejan de declarar Context7
- Fixtures, pruebas de normalizacion de placeholders, especificaciones y documentacion vigente pasan a un servidor generico docs-api con DOCS_API_KEY o a MarkItDown, sin tocar registros historicos
- Los tests de symlink se omiten solo en Windows sin privilegios (EPERM/EACCES) y el test del mod normaliza separadores; asi la bateria completa pasa en Windows sin cambiar el comportamiento en Linux/macOS
- El test de retencion de idd-nudge usa un fingerprint determinista y auto-host-antigravity corre en la fase serie; elimina los dos fallos por contencion de la bateria completa en Windows sin cambiar el comportamiento en Linux/macOS
- Correccion: el test de idd-nudge no se modifica; idd-nudge y auto-host-antigravity se ejecutan en la fase serie desde scripts/check.js para evitar fallos por contencion en Windows
- Tambien se ejecuta en la fase serie scripts/configure/install-codex-env-isolation.test.js, cuya suite anidada supera su plazo bajo la contencion de la fase paralela
- Se ejecuta en la fase serie scripts/lib/idd-store.test.js para evitar la contencion entre sus dos procesos escritores y la bateria paralela en Windows
- findProjectRouter compara rutas canonicas (realpath nativo y minusculas en Windows) para no confundir la carpeta personal con un router de proyecto cuando TEMP usa nombre corto 8.3
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-23T11:44:24.890Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-23T11:58:23.590Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-23T12:13:13.993Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-23T12:25:48.221Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-23T12:42:10.681Z)
- ev-6: check-run for checks-pass (2026-12-23T13:00:25.769Z)
- ev-7: check-run for checks-pass (2026-12-23T13:17:02.487Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-23T13:17:02.487Z)
- ev-9: living-doc-current for living-doc (2026-12-23T13:17:04.767Z)
<!-- ospec:evidence:end -->
