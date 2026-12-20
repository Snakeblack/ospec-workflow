# codex-model-catalog

## Intent and acceptance

Validar el modelo y esfuerzo de cada rol contra el catálogo actual de Codex

Acceptance: La sesión elige entre modelos visibles de codex debug models según tarea y perfil. El lanzador detecta elecciones incompatibles antes de codex exec sin cambiar otros agentes.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T12:11:42.898Z):

> no puedes elegir ese modelo esta totalmente obsoleto, busca los modelos actuales de openai. efectivamente, esto tambien hay que corregirlo, continua

Answer 1 — open-facts, user, 2026-12-20T12:20:49.914Z:

> ¿Qué hacer si Codex no devuelve un catálogo utilizable? → Bloquear el lanzamiento: explicar cómo recuperar el catálogo sin ejecutar el rol
> ¿Qué hacer si el modelo guardado ya no aparece en el catálogo? → Permitir una subida justificada: elegir un modelo superior disponible solo para esa tarea con --upgrade-from y respetar el esfuerzo mínimo, o parar si no se puede justificar
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `docs/model-routing.md`, `docs/target-capabilities.md`, `openspec/specs/idd/spec.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.js`, `scripts/configure/codex-plugin-runtime.test.js`, `scripts/lib/model-vocabulary.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Declarar la orden del catálogo de roles de Codex en el vocabulario del host. El lanzador ofrece --models para consultar solo identificadores visibles, descripciones y esfuerzos compatibles sin volcar instrucciones del catálogo. Vuelve a consultar codex debug models antes de ejecutar cada rol, sin caché propia ni sustitución automática. El instalador y doctor conservan sus reglas.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T12:27:01.198Z)
- ev-2: check-run for checks-pass (2026-12-20T12:37:38.505Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T12:37:38.505Z)
- ev-4: living-doc-current for living-doc (2026-12-20T12:37:46.270Z)
<!-- ospec:evidence:end -->
