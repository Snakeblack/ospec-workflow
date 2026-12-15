# refactor-contract-warning

## Intent and acceptance

avisar al declarar un documento de contrato en un refactor

Acceptance: un refactor con un documento de contrato en el plan recibe en los warnings de record intent y signals un aviso con la ruta, la regla B9 y la orden para subir el kind, y se registra igual; con otro kind o una ruta que no es contrato no hay aviso; check y close siguen rechazando con kind-mismatch

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T10:45:40.335Z):

> Haz el ítem E1.91 `refactor-contract-warning` de docs/roadmaps/harness-evolution.md (su sección «### E1.91», issue #520) como un cambio IDD con id `refactor-contract-warning`, cumpliendo su Alcance y su «Hecho cuando». Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» de docs/roadmaps/harness-evolution.md en `done` con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. Fija la línea del changelog con `ospec record changelog --change <id> --line "<frase>"`, en el estilo de las entradas de CHANGELOG.md: una frase que dice qué cambia para quien usa ospec, con el ítem del roadmap entre paréntesis. Resuelve en el mismo cambio lo que nazca de él: no dejes fuera como pendiente un caso relacionado con el arreglo. No escribas en ningún fichero un ejemplo literal con forma de secreto: scripts/repo-secret-scan.test.js lo rechaza. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-102445, 2026-12-15T10:45:59.657Z:

> ¿Qué rutas disparan el aviso? (a) solo los --path de la misma orden; (b) todo el plan grabado tras la escritura, así que también avisa un signals posterior que no nombra la ruta y un record intent que sube de docs a refactor con el plan ya grabado; (c) además las rutas del diff de signals --diff. Recomiendo (b) sin el diff. Documento de contrato es lo que resuelve contracts.documents (base, stack e idd/config.yaml), sin distinguir mayúsculas, como en check. → (b): avisa todo el plan grabado tras la escritura de record intent o signals, también un signals posterior que no nombra la ruta y un record intent que sube de docs a refactor con el plan ya grabado; las rutas del diff no avisan, porque de ellas ya se ocupa check. Documento de contrato es lo que resuelve contracts.documents (base, stack e idd/config.yaml), sin distinguir mayúsculas.
> ¿Cuántos avisos y cuándo se repiten? Recomiendo uno solo por orden, que nombre todos los documentos de contrato del plan en orden, y que se repita en cada record intent y signals mientras el kind sea refactor y el plan los tenga, también en la repetición con changed false. Alternativas: uno por documento, o solo en la orden que añade la ruta. → Un solo aviso por orden, que nombra todos los documentos de contrato del plan en orden, y que se repite en cada record intent y signals mientras el kind sea refactor y el plan los tenga, también en la repetición con changed false.
> ¿Qué dice el aviso? Recomiendo, en inglés como el resto del CLI: kind refactor, but the plan declares a contract document: <rutas>; ospec check and ospec close refuse removing a line of it with kind-mismatch (B9); if the change may remove one, raise the kind now: <la misma orden de record intent con --kind <bug|feature> y sus open facts que da el how de kind-mismatch>. Es decir: nombrar B9 y kind-mismatch, aclarar que solo quitar una línea lo dispara y reutilizar la orden de kind-mismatch, no una forma corta. → En inglés como el resto del CLI: kind refactor, but the plan declares a contract document: <rutas>; ospec check and ospec close refuse removing a line of it with kind-mismatch (B9); if the change may remove one, raise the kind now, con la misma orden de record intent con --kind <bug|feature> y sus open facts que da el how de kind-mismatch, sacada de una sola fuente.
> Hoy record intent con plan descarta en silencio los avisos de un mapa de componentes o de conocimiento que no se lee o no valida, que signals sí devuelve con el mismo plan. Al abrir el canal warnings de record intent, ¿salen también esos avisos? Recomiendo que sí, por paridad con signals, y que la spec lo diga. El rechazo de check y close sigue siendo kind-mismatch, sin cambios. → Sí: record intent con plan devuelve también los avisos del mapa de componentes o de conocimiento que signals ya devuelve con el mismo plan, y la spec lo dice. El rechazo de check y close sigue siendo kind-mismatch.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-signals.js`, `scripts/lib/idd-signals.test.js`, `scripts/ospec.impact.test.js`, `scripts/ospec.js`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- skills/idd/SKILL.md no cambia: el aviso ya nombra la regla y la orden que sube el kind, y una línea más en la skill sube por encima de su techo los bytes de contexto que scripts/lib/context-baseline.test.js vigila (idd_protocol_bytes y los flujos de cada host)
- La cita persistence=scripts/ospec.js:2027 se grabó antes de editar: el return de record que da los warnings como salida, sin guardarlos en state.yaml, quedó en la línea 2035
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-15T10:53:46.309Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-15T10:55:11.989Z)
- ev-3: check-run for checks-pass (2026-12-15T10:57:07.284Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-15T10:57:07.284Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-15T10:57:07.284Z)
- ev-6: check-run for checks-pass (2026-12-15T11:00:55.593Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-15T11:00:55.593Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-15T11:00:55.593Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-15T11:01:31.830Z)
- ev-10: living-doc-current for living-doc (2026-12-15T11:01:36.329Z)
<!-- ospec:evidence:end -->
