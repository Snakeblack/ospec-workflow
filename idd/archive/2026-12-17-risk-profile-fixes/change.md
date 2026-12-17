# risk-profile-fixes

## Intent and acceptance

Cuatro defectos de E1.79 y E1.94: ospec status en texto no muestra el nivel de riesgo; los instaladores de OpenCode, Codex y Copilot no copian models.yaml, así que el suelo del perfil sale session; el texto de ospec record risk no dice el nivel y dice already recorded cuando no se registró nada; una ruta del plan sin normalizar cuenta dos veces en el tamaño del perfil

Acceptance: ospec status en texto muestra el nivel de cada cambio; tras instalar en OpenCode, Codex y Copilot el perfil de review-trust sale con su suelo premium; ospec record risk en texto nombra el nivel resultante y no dice already recorded si no se registró nada; src//util.js y src/util.js cuentan como un solo fichero en el tamaño del perfil

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T10:52:49.607Z):

> si (a la propuesta (a): un solo cambio IDD de tipo bug con los arreglos 1 a 4 y sus tests de reproducción, entregado como v2.209.1)

Answer 1 — open-facts, user, 2026-12-17T11:03:35.444Z:

> lo recomendado (1: risk: <level> justo después del kind, sin la causa, y risk: - en un cambio ambiguo; 2: recorded risk on <id>; risk <level> al subir, y no change: the risk of <id> is already <level> (<causa>) en todos los casos sin cambio; 3: el precedente de Cursor, models.yaml en la raíz del host tratado como hoy cada instalador trata un fichero ajeno en sus rutas, y en su manifiesto de propiedad; 4: las grafías de citePath, solo al contar en changeSize, y el defecto vecino de citesOutsidePlan al roadmap)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/install-codex.js`, `scripts/configure/install-codex.test.js`, `scripts/configure/install-engine.js`, `scripts/configure/install-global-copilot.js`, `scripts/configure/install-global-copilot.test.js`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-global-opencode.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-record.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- status en texto: risk: <level> justo después del kind, sin la causa; risk: - en un cambio ambiguo sin nivel
- record risk en texto: recorded risk on <id>; risk <level> al subir; sin cambio, en todos los casos, no change: the risk of <id> is already <level> (<causa>), con la causa del tipo, la señal o la subida del modelo; el resto de tipos de record conserva already recorded
- OpenCode, Codex y Copilot instalan models.yaml en la raíz del runtime, junto a scripts/, como Cursor; un fichero ajeno se trata como cada instalador trata hoy un fichero ajeno en sus rutas, y models.yaml entra en su manifiesto de propiedad
- changeSize normaliza las grafías que acepta citePath (./a, a/./b, a//b y la barra final) solo al contar; no toca .., rutas absolutas ni mayúsculas, y state.yaml no cambia
- El defecto vecino de citesOutsidePlan, que compara las rutas del plan tal como se guardaron, queda anotado en el roadmap
- La causa del texto sin cambio de record risk es la que ya nombra risk-lowered: kind <tipo>, signal <id> (<motivo>) o the model's raise (<motivo>), escrita en un solo sitio
- OpenCode y Copilot copian models.yaml con la rama de fichero de syncTargetTree, extraída en install-engine.js como syncTargetFile, y Codex con la de su syncTreeByContent; las tres comprueban el destino antes de escribir, como el resto de su runtime
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-17T11:15:43.494Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-17T11:22:42.312Z)
- ev-3: check-run for checks-pass (2026-12-17T11:24:39.643Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-17T11:24:39.643Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-17T11:24:39.643Z)
- ev-6: migration-test for migration-compat-and-test (2026-12-17T11:26:14.151Z)
- ev-7: check-run for checks-pass (2026-12-17T11:28:08.465Z)
- ev-8: contract-spec-and-test for contract-spec-and-test (2026-12-17T11:28:08.465Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-17T11:28:08.465Z)
- ev-10: living-doc-current for living-doc (2026-12-17T11:28:15.112Z)
<!-- ospec:evidence:end -->
