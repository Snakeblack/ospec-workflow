# counterproof-log-windows

## Intent and acceptance

tapar la ruta de la contraprueba también escapada en windows

Acceptance: masked() tapa cada ruta de mask tal cual, con barras normales y con cada barra invertida escapada una o dos veces; un test de masked() en Linux con una ruta de Windows en todas esas formas lo prueba, y el test de E1.90 de scripts/ospec.counterproof.test.js sigue pasando

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T13:17:20.593Z):

> Haz un seguimiento del cambio cerrado counterproof-failure-log (E1.90) como un cambio IDD de tipo bug con id counterproof-log-windows. El CI de Windows falla en scripts/ospec.counterproof.test.js:206: el log guardado en .ospec/runs/<cambio>/<run>.log contiene la ruta temporal del árbol de la contraprueba, porque masked() en scripts/lib/idd-exec.js:34 solo sustituye cada ruta tal cual, y en Windows la salida de node --test la repite también con las barras invertidas escapadas, una o dos veces. Arréglalo para que cada ruta de mask se tape también en sus formas escapadas (y con barras normales si Node la imprime así), lo que vale igual para la comparación entre contraprueba y control de E1.48; pruébalo en Linux con un test de masked() que use una ruta de Windows en todas esas formas, y comprueba que el test de E1.90 sigue pasando.

Answer 1 — open-facts, delegated, run auto-20261215-131426, 2026-12-15T13:18:01.645Z:

> ¿Qué formas tapa masked() por cada entrada de mask: (a) un conjunto fijo (tal cual, con /, con cada \ doblado y con cada \ cuadruplicado) o (b) cualquier nivel de escape, con una expresión regular cuyo separador sea una o más \ o una /, que cubre también separadores mezclados? → (b) cualquier nivel de escape: una expresión regular por entrada, con sus segmentos escapados y unidos por una o más \ o una /; cubre una, dos o más barras escapadas y los separadores mezclados sin enumerar formas, y una entrada POSIX sin \ sigue tapando lo mismo que hoy
> ¿Dónde se derivan las formas con /: (a) en masked(), dejando la mask de scripts/lib/idd-workspace.js:1158 en [tree, realTree] y corrigiendo su comentario, o (b) masked() deriva solo las escapadas y idd-workspace.js sigue como está? → (a) en masked(): la mask de scripts/lib/idd-workspace.js queda en las rutas [tree, realTree] y su comentario dice que masked() tapa sus formas; así las grafías se derivan en un solo sitio
> ¿Cómo se prueba en Linux: (a) exportando masked() de idd-exec.js y probándola directamente con R:\tmp\ospec-counterproof-XXXX\tree en todas sus formas, o (b) a través de runCommand con un comando que imprima esas formas? → (a) exportar masked() de idd-exec.js y probarla directamente con R:\tmp\ospec-counterproof-XXXX\tree tal cual, con /, con \ doblada y cuadruplicada, sin depender del entrecomillado del shell
> ¿Se tapa la ruta también con otra letra de unidad en minúscula o mayúscula (r:\tmp cuando mask dice R:\tmp), o la comparación sigue distinguiendo mayúsculas como hoy? → No: la comparación sigue distinguiendo mayúsculas como hoy; el fallo del CI no lo pide y tree y realTree ya están en mask tal como los da el sistema
> ¿Se precisa en openspec/specs/idd/spec.md (líneas 1721-1722) que la ruta del worktree se tapa también escapada y con /, o se deja como está porque «the path of the worktree reads as <worktree>» ya lo cubre? → Dejar openspec/specs/idd/spec.md como está: «the path of the worktree reads as <worktree>» ya cubre la ruta escrita escapada o con /, y el arreglo hace que el código lo cumpla
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `scripts/lib/idd-exec.js`, `scripts/lib/idd-exec.test.js`, `scripts/lib/idd-workspace.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- masked() deriva las grafías de cada ruta de mask: una expresión regular por entrada, con sus segmentos escapados y unidos por una o más barras invertidas o una barra normal; la mask de idd-workspace.js queda en [tree, realTree]
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T13:19:44.636Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-15T13:21:16.212Z)
- ev-3: check-run for checks-pass (2026-12-15T13:23:37.705Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-15T13:23:37.705Z)
- ev-5: living-doc-current for living-doc (2026-12-15T13:24:36.470Z)
<!-- ospec:evidence:end -->
