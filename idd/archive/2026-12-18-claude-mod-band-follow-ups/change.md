# claude-mod-band-follow-ups

## Intent and acceptance

Seguimientos de E1.81 en el mod ospec-workflow-mod: el cuarto aviso de una lectura sale en vez de «1 more», y el mod confirma que ospec-workflow sigue cargado antes de ejecutar su scripts/ospec.js

Acceptance: Con 4 avisos nuevos en una lectura salen los 4 y ninguna línea de cuenta; desde 5 salen 3 y «ospec: N more gates opened or checks failed» con N>=2. El mod no ejecuta node <root>/scripts/ospec.js si engine.plugins no lista ospec-workflow como cargado, probado con claude plugin test y en vivo con claude -p --plugin-dir y un mod juez que rechaza solo en la recarga sin next(e); lo que la API no deja confirmar (la raíz) queda documentado en la sección 10 de docs/target-capabilities.md y en el comentario del hook

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T00:03:33.826Z):

> Haz como un cambio IDD con id claude-mod-band-follow-ups (kind bug) los dos seguimientos que deja el cambio cerrado claude-mod-change-band (E1.81) al final de idd/archive/2026-12-17-claude-mod-change-band/change.md, y regístralo como su seguimiento con ospec record completes --of claude-mod-change-band, porque E1.81 sigue bajo [Unreleased] y van en la misma PR. (1) Con exactamente cuatro avisos nuevos en una lectura, mods/claude/ospec-workflow-mod/hooks/register.ts da tres y después ospec: 1 more gates opened or checks failed: con uno de más tiene que salir ese cuarto aviso, y la línea con la cuenta solo aparece desde dos de más. (2) Si un juez por encima del mod empieza a rechazar ospec-workflow solo en una recarga posterior y sin llamar a next(e), el hook plugin.register no ve ese registro y la raíz de la admisión anterior se queda en $.state (ospec-workflow-mod/root), así que el mod puede ejecutar el scripts/ospec.js de un plugin que la sesión ya no carga. Busca en la API de mods de Claude Code (skill plugin-authoring y sus tipos, solo como referencia; lo que uses tiene que existir en 2.1.346, la instalada, y en 2.1.337, la que fija el CI) cómo confirmar antes de ejecutarlo que ospec-workflow sigue cargado con esa raíz, y pruébalo en vivo como hizo E1.81 (sección 10 de docs/target-capabilities.md) con claude -p --plugin-dir y un mod juez. Si la API no deja confirmarlo, documenta el límite en esa sección 10 y en el comentario del hook. El código vive en mods/claude/ospec-workflow-mod/, nunca en la carpeta de mods de la sesión; sus tests van con claude plugin test. Para las pruebas usa cada vez una carpeta nueva de mktemp -d y no borres carpetas con rm -rf, que el guard lo para.

Answer 1 — open-facts, delegated, run auto-20261217-235520, 2026-12-18T00:03:55.448Z:

> La API (engine.plugins, en 2.1.337 y 2.1.346) da nombre, scope y estado de cada plugin cargado, pero no su raíz. ¿Basta con que liste ospec-workflow para ejecutar <root>/scripts/ospec.js (a), o además hay que guardar la provenance que vio plugin.register y casarla con el scope (b)? → (a) Basta con que engine.plugins liste ospec-workflow: la lista refleja el veredicto final de todos los jueces, y casar provenance con scope solo cubre una parte del caso de otra carpeta y añade estado que guardar.
> Si engine.plugins no se puede leer (undefined porque el host no lo sirve, o un mod por encima rechaza el state.get), ¿el mod no ejecuta scripts/ospec.js y la banda queda vacía cuando ospec no está en el PATH (a, falla cerrado), o lo ejecuta como hoy (b, falla abierto)? → (a) Falla cerrado: sin poder confirmar que ospec-workflow sigue cargado, el mod no ejecuta su scripts/ospec.js; el ospec del PATH sigue funcionando.
> ¿Una entrada de ospec-workflow con state 'failed' (activado pero con un error) cuenta como cargada para ejecutar su scripts/ospec.js (b), o solo 'enabled' (a)? → (a) Solo 'enabled': un plugin en 'failed' puede estar cargado a medias, y la reserva no debe ejecutar su código.
> ¿Dónde se comprueba? (a) leyendo engine.plugins justo antes de cada ejecución de reserva, sin borrar la raíz guardada; (b) un hook state.set sobre engine.plugins que borra la raíz cuando ospec-workflow desaparece; (c) los dos. → (a) Leer engine.plugins justo antes de cada ejecución de reserva, sin borrar la raíz: comprueba en el momento que importa y no añade un segundo hook.
> Queda un hueco que la API no cierra: si un juez por encima admite sin next(e) una copia de ospec-workflow de otra carpeta, la lista dice cargado y la raíz guardada es la vieja. ¿Se documenta como límite en la sección 10 y en el comentario del hook (a), o además se comprueba con $.fs que <root>/.claude-plugin/plugin.json sigue diciendo ospec-workflow (b)? → (a) Documentarlo como límite en la sección 10 y en el comentario del hook: $.fs solo confirma que la carpeta existe, no que esa copia sea la cargada.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/target-capabilities.md`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/install/spec.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Antes de ejecutar node <root>/scripts/ospec.js, el mod lee $.state.get({ plugin: 'engine', key: 'plugins' }) (EngineState, igual en 2.1.337 y 2.1.346) y solo ejecuta si hay una entrada name 'ospec-workflow' con state 'enabled'; con undefined, sin entrada, otro estado o un state.get rechazado no ejecuta (falla cerrado) y no borra la raíz guardada
- engine.plugins refleja el veredicto final de todos los jueces de plugin.register, también el de un juez por encima que rechaza sin next(e); no trae raíz, así que una copia de ospec-workflow de otra carpeta admitida por un juez por encima sin next(e) queda como límite documentado en la sección 10 de docs/target-capabilities.md y en el comentario del hook
- Avisos por lectura: con hasta 4 nuevos salen todos; desde 5 salen 3 y una línea con la cuenta del resto, que así siempre es 2 o más
- La lectura de engine.plugins cubre también al juez por encima que rechaza después de su propio next(e) (probado en vivo en 2.1.337 y 2.1.346), así que la documentación deja de pedir a una política por encima que rechace sin next(e); solo a la que admite ospec-workflow sin next(e) le pide rechazar también ospec-workflow-mod
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-18T00:07:29.087Z)
- ev-2: check-run for checks-pass (2026-12-18T00:12:37.109Z)
- ev-3: living-doc-current for living-doc (2026-12-18T00:13:18.485Z)
<!-- ospec:evidence:end -->
