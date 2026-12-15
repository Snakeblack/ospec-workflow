# auto-effort

## Intent and acceptance

fijar el effort de cada sesión de ospec auto con --effort

Acceptance: Con un host simulado, ospec auto start --effort high lanza cada turno de Claude con --effort high, también tras ospec auto resume; un nivel no admitido o un host sin effort se rechaza al arrancar sin crear la ejecución; sin --effort, los argumentos son los de hoy.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T22:06:07.436Z):

> Haz el ítem E1.141 `auto-effort` de docs/roadmaps/harness-evolution.md (su sección «### E1.141», hallazgo H-8 de docs/analysis/2026-12-10-harness-audit.md) como un cambio IDD con id `auto-effort`, cumpliendo su Alcance y su «Hecho cuando». Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» de docs/roadmaps/harness-evolution.md en `done` con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres. Antes de `ospec close`, registra el mensaje de commit con `ospec record commit-message`: asunto Conventional Commits en español con ámbito (por ejemplo `feat(idd): …` o `fix(skills): …`) y un cuerpo que dice por qué y, en viñetas, qué cambia, citando el ítem del roadmap. Fija la línea del changelog con `ospec record changelog --change <id> --line "<frase>"`, en el estilo de las entradas de CHANGELOG.md: una frase que dice qué cambia para quien usa ospec, con el ítem del roadmap entre paréntesis. Resuelve en el mismo cambio lo que nazca de él: no dejes fuera como pendiente un caso relacionado. Haz el cambio más pequeño que cumpla el «Hecho cuando». No escribas en ningún fichero un ejemplo literal con forma de secreto. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-215542, 2026-12-15T22:06:27.964Z:

> ¿Qué niveles acepta --effort en cada host y cómo se comparan? Propuesta: la lista de la ayuda de cada CLI, comparada tal cual, sin recortar ni pasar a minúsculas: claude low|medium|high|xhigh|max, codex minimal|low|medium|high|xhigh, github-copilot none|minimal|low|medium|high|xhigh|max, antigravity none|low|medium|high|xhigh|max; --effort "" es un error de uso. → La lista que da la ayuda de cada CLI, comparada tal cual, sin recortar ni pasar a minúsculas: claude low|medium|high|xhigh|max, codex minimal|low|medium|high|xhigh (sin max, que su referencia de configuración no recoge), github-copilot none|minimal|low|medium|high|xhigh|max, antigravity none|low|medium|high|xhigh|max. Un nivel fuera de la lista se rechaza nombrando los admitidos; --effort "" es un error de uso.
> ¿Qué hace --effort en los hosts que no son Claude y con qué código se rechaza? Propuesta: traducirlo donde el host tiene opción propia (codex -c model_reasoning_effort=<nivel>, github-copilot --reasoning-effort <nivel>, antigravity --effort <nivel>), rechazarlo en cursor y opencode, que lo llevan en el nombre del modelo de --model, y rechazar con un código nuevo invalid-effort antes de crear la ejecución. → Traducirlo donde el host tiene opción propia: codex -c model_reasoning_effort=<nivel> (antes de resume), github-copilot --reasoning-effort <nivel> y antigravity --effort <nivel>. Rechazarlo en cursor y opencode, que llevan el effort en el nombre del modelo, con un arreglo que dice que lo pongan en --model. El rechazo usa un código nuevo invalid-effort, con su entrada en idd-refusals y en REQ-idd-031, y llega antes de crear la ejecución.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-host-antigravity.js`, `scripts/lib/auto-host-antigravity.test.js`, `scripts/lib/auto-host-codex.js`, `scripts/lib/auto-host-codex.test.js`, `scripts/lib/auto-host-copilot.js`, `scripts/lib/auto-host-copilot.test.js`, `scripts/lib/auto-hosts.js`, `scripts/lib/auto-hosts.test.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.auto.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Cada adaptador declara efforts, los niveles que admite su CLI; el conductor rechaza --effort con invalid-effort antes de crear la ejecución cuando el host no declara la lista o el nivel no está en ella.
- La ejecución guarda effort en run.json junto a model, y resume crea el host con el valor guardado, como hoy con --model.
- resume no vuelve a validar el effort guardado en run.json: viene de un start que ya lo validó, igual que --model.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: migration-test for migration-compat-and-test (2026-12-15T22:13:44.453Z)
- ev-2: check-run for checks-pass (2026-12-15T22:15:38.827Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-15T22:15:38.827Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-15T22:15:38.827Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-15T22:16:25.873Z)
- ev-6: check-run for checks-pass (2026-12-15T22:18:17.704Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-15T22:18:17.704Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-15T22:18:17.704Z)
- ev-9: living-doc-current for living-doc (2026-12-15T22:19:08.583Z)
<!-- ospec:evidence:end -->
