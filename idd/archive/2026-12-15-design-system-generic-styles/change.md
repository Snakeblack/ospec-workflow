# design-system-generic-styles

## Intent and acceptance

completar los estilos genéricos y arreglar ejemplos de design-system

Acceptance: Ningún ejemplo de skills/design-system/SKILL.md usa una orden o una opción que la skill no define, la lista de AI Slop Detection recoge los patrones genéricos que producen hoy los modelos y node scripts/check.js pasa

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T22:22:21.868Z):

> Haz el ítem E1.142 design-system-generic-styles de docs/roadmaps/harness-evolution.md (su sección «### E1.142», hallazgos P-14 y P-15 de docs/analysis/2026-12-10-harness-audit.md) como un cambio IDD con id design-system-generic-styles, cumpliendo su Alcance y su «Hecho cuando».
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `scripts/design-system.test.js`, `skills/design-system/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Los ejemplos pasan a peticiones en lenguaje natural que nombran el modo (Mode 1, 2 o 3): la skill no define órdenes ni opciones, y /design-system con subórdenes no existe en ningún host
- La lista de AI Slop Detection conserva sus siete entradas y suma, en el mismo estilo de una línea, los patrones genéricos de los modelos actuales (tipografía y paleta por defecto, texto con degradado, emojis como iconos, rejillas de tarjetas iguales, sombras y bordes de acento, fondos decorativos, prueba social inventada, texto de relleno)
- Un test propio, scripts/design-system.test.js, como el de cncf-landscape, comprueba que los ejemplos no usan órdenes ni opciones y que la lista nombra los patrones actuales
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T22:23:47.147Z)
- ev-2: check-run for checks-pass (2026-12-15T22:26:03.812Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T22:26:03.812Z)
- ev-4: living-doc-current for living-doc (2026-12-15T22:26:34.662Z)
<!-- ospec:evidence:end -->
