# ocultar-ventana-hooks-opencode

## Intent and acceptance

Evitar que los hooks del plugin de OpenCode abran una ventana de consola en Windows

Acceptance: El plugin generado para OpenCode ejecuta ospec-hooks con windowsHide: true y un test cubre esa opción

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-23T09:18:16.802Z):

> cuando opencode esta funcionando aparece una ventana de cmd o terminal que parpadea; haz ambos recomendados (windowsHide en el generador y plugin instalado)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js`, `scripts/lib/target-profiles/opencode-plugin.js`, `scripts/lib/target-profiles/opencode-plugin.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Añadir windowsHide: true a las opciones de spawnSync en runHook del plugin generado de OpenCode.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-23T09:20:35.686Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-23T09:32:08.980Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-23T09:52:32.728Z)
- ev-4: check-run for checks-pass (2026-12-23T10:10:42.761Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-23T10:10:42.761Z)
- ev-6: living-doc-current for living-doc (2026-12-23T10:11:05.492Z)
<!-- ospec:evidence:end -->
