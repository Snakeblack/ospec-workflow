# execution-profile-by-risk

## Intent and acceptance

El CLI calcula por encargo el perfil de ejecución (tier y effort) de los agentes que lanza ospec a partir del nivel de riesgo de E1.79, las señales y el tamaño; models.yaml queda como suelo y el perfil solo sube

Acceptance: ospec review start, ospec review correct y el bloque delegation devuelven un perfil con tier y effort; un corpus fija el perfil de cada tipo de encargo; ningún perfil sale por debajo del suelo de models.yaml; en Claude el agente se lanza con el modelo y el effort del perfil

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T02:51:45.438Z):

> continua

Answer 1 — open-facts, user, 2026-12-17T03:24:00.945Z:

> lo recomendado (1.1 a: revisores y worker en JS con la tabla en catalog.json, fases de SDD y Go a un ítem nuevo del roadmap; 1.2 la tabla propuesta; 2 fuera de todo digest y recalculado al leer; 3 a: solo con ospec record risk; 4.1 la forma propuesta; 4.2 a: ADR 0016 nuevo que enmienda el 0014; 5.1 y 5.2 las propuestas)

Answer 2 — adr-amend-or-contradict, user-unverified, 2026-12-17T03:24:42.968Z:

> lo recomendado (4.2 a: un ADR 0016 nuevo, perfil de ejecución calculado por el CLI, que enmienda la frase del ADR 0014 sobre el modelo del worker)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0014-construccion-delegada-en-un-worker.md`, `docs/architecture/decisions/0016-perfil-de-ejecucion-calculado-por-el-cli.md`, `docs/model-routing.md`, `docs/roadmaps/harness-evolution.md`, `handbook/agentes/modelos.md`, `internal/iddsession/catalog.json`, `internal/testdata/execution-profile/README.md`, `internal/testdata/execution-profile/cases.json`, `internal/testdata/idd-session/steps/expected/session/latest.md`, `internal/testdata/idd-session/steps/expected/session/s-review/session-summary.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/lib/idd-catalog.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-review.js`, `scripts/lib/idd-review.test.js`, `scripts/lib/model-resolver.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.review.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Alcance: el perfil lo reciben los revisores (review start y review correct) y el worker (bloque delegation), calculado en JS; las fases de SDD (route-dispatch-run.js) y el cálculo en Go pasan a un ítem nuevo del roadmap, E1.154
- Tabla en internal/iddsession/catalog.json junto a risk_table; el perfil se calcula al leer el estado, como el nivel de riesgo, y no se guarda
- Tamaño grande: más de 10 ficheros (unión de las rutas del plan y del diff) o más de 400 líneas del diff; el worker se delega antes del diff, así que para él cuentan las rutas del plan
- Tier: el suelo de models.yaml; con riesgo high sube a premium (el worker pasa de session a premium); los revisores ya están en premium y solo cambia su effort
- Effort en escala neutra low<medium<high<xhigh<max: passive y standard no grande no llevan effort; standard grande lleva xhigh; high lleva xhigh, o max si además es grande
- El perfil queda fuera de request_digest y de validationDigest, como request_log, y una review reanudada devuelve el perfil recalculado
- El modelo sube el perfil solo con ospec record risk, que ya rechaza bajar el nivel con risk-lowered; sin orden ni campo nuevos en state.yaml
- Forma: objeto profile con tier, effort (ausente cuando no sube) y reason en la petición de review, la de validación y el bloque delegation; en texto, sufijo '; profile <tier>/<effort>' en las líneas dispatch y delegate
- Un host que no fija modelo ni effort al lanzar lanza el agente como está definido, sin aviso; nunca se pasa un effort más bajo que el de la sesión; ospec auto start --effort sigue siendo el effort de la sesión headless
- ADR 0016 nuevo, perfil de ejecución calculado por el CLI, que enmienda la frase del ADR 0014 sobre el modelo del worker
- El corpus del perfil vive en internal/testdata/execution-profile/cases.json para que E1.154 lo reutilice en Go
- El suelo de cada agente se lee del models.yaml que viaja junto al runtime del CLI; sin él, o con un tier que no conoce, el suelo es session: el agente no tiene tier propio
- Los tiers se ordenan session < cheap < default < premium para que el perfil nunca baje del suelo; la tabla solo nombra premium
- El tamaño del encargo se lee del diff: en next, el diff de trabajo (git diff) solo cuando aparece el bloque delegation; en review start y review correct, el árbol candidato frente a la base, el mismo numstat que ya leen
- El ADR 0014 no se reescribe: un ADR aceptado no se edita, y el 0016 nombra la frase que enmienda
- La instrucción de lanzar al revisor con su perfil va en el how de trust-review del CLI, no en SKILL.md: el protocolo está en su techo de contexto
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: migration-test for migration-compat-and-test (2026-12-17T03:43:19.979Z)
- ev-2: check-run for checks-pass (2026-12-17T03:45:16.971Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-17T03:45:16.971Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-17T03:45:16.971Z)
- ev-5: check-run for checks-pass (2026-12-17T03:48:49.298Z)
- ev-6: contract-spec-and-test for contract-spec-and-test (2026-12-17T03:48:49.298Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-17T03:48:49.298Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-17T03:49:00.797Z)
- ev-9: living-doc-current for living-doc (2026-12-17T03:49:04.954Z)
<!-- ospec:evidence:end -->
