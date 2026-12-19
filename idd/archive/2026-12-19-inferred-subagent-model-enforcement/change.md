# inferred-subagent-model-enforcement

## Intent and acceptance

Hacer efectivo el modo inferido de modelo y effort al lanzar subagentes en los 7 targets

Acceptance: En modo inferido, ningún campo estático del agente pisa los parámetros de modelo y effort al lanzar en los hosts que los admiten (verificado en vivo en Antigravity y según el alcance acordado en el resto), delegation.md define el criterio multifactorial alineado con el harness, docs/target-capabilities.md y los specs reflejan la matriz real de los 7 targets y node scripts/check.js pasa

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T09:20:15.287Z):

> E1.172 inferred-subagent-model-enforcement: auditar y corregir en Antigravity, Claude Code y el resto de los 7 targets la precedencia entre definición estática del agente y parámetros de lanzamiento en modo inferido, y definir los factores de selección alineados con la filosofía del harness

Answer 1 — open-facts, user, 2026-12-19T09:23:27.531Z:

> ¿Qué alcance debe tener la omisión de model: estático en Antigravity cuando el perfil activo es inferido? → Pasar tiers.premium.antigravity a inherit en models.yaml: libera todos los agentes premium (review-* y fases SDD como sdd-propose/design/verify/foundation) del alias pro que hoy degrada a Gemini Helium y pisa invoke_subagent.Model, conservando cheap=flash para tareas ligeras de SDD y respetando --model/--profile
> ¿Cómo deben convivir --model (~/.config/ospec/models.yaml) y un perfil guardado (--profile) en hosts donde el campo estático del agente pisa el lanzamiento (Antigravity y Codex)? → Mantener escritura estática con --model/--profile y avisar del límite: en inferido sin --model no se escribe nada que bloquee el lanzamiento; si el usuario fija --model o --profile se escribe en el agente como en E4.12/E1.171 y el instalador, ospec doctor y docs/target-capabilities.md avisan de que ese campo fija techo además de suelo en Antigravity y Codex
> Al auditar copilot 1.0.125 (copilot help agents) se verificó que GitHub Copilot CLI sí admite reasoning-effort en el frontmatter de agentes; ¿lo incorporamos en este cambio? → Sí, añadir reasoning-effort en este cambio: declarar agentEffortField=reasoning-effort en model-vocabulary.js, emitirlo y limpiarlo en github-copilot.js y target-transform.js, y actualizar doctor y docs/target-capabilities.md
> ¿Qué nivel de verificación en vivo quieres ejecutar en los hosts instalados (teniendo en cuenta tu cuota semanal de Claude al 84 %)? → Antigravity en vivo + sonda mínima en Claude (Haiku/Sonnet) y docs oficiales/CLI --help en el resto: verifica en transcripción de Antigravity que review-trust sin model ejecuta Neon XHigh y en Claude 2.1.346 con mínimo gasto si frontmatter model=opus pisa o no Agent(model, effort); el resto queda con evidencia de docs oficiales y CLI
> ¿Cómo debemos estructurar el criterio multifactorial de modo inferido en skills/idd/references/delegation.md? → Matriz compacta de factores dentro de los límites de ADR 0018 (suelo tier y tope xhigh): evalúa tipo de tarea, riesgo, frontera de seguridad/contrato, complejidad algorítmica, paridad multi-lenguaje y alcance; indica cuándo bajar respecto a la sesión y cuándo escalar hasta xhigh, y prohíbe inherit ciego o alias genéricos cuando el host permite modelo y effort al lanzar
> (El usuario: «todas las recomendadas»)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/model-routing.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/agentes/modelos.md`, `models.yaml`, `openspec/specs/generator/spec.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/configure/install-antigravity.test.js`, `scripts/configure/install-output.js`, `scripts/configure/install-output.test.js`, `scripts/configure/installer-protocol.test.js`, `scripts/configure/user-model-map.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/model-resolver.js`, `scripts/lib/model-resolver.test.js`, `scripts/lib/model-vocabulary.js`, `scripts/lib/model-vocabulary.test.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/target-profiles/github-copilot.js`, `scripts/lib/target-transform.js`, `scripts/lib/target-transform.test.js`, `scripts/lib/user-profiles.js`, `scripts/lib/user-profiles.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): amends ADR 0018 -> docs/architecture/decisions/0019-perfiles-de-agentes-guardados.md: current
- models.yaml pasa tiers.premium.antigravity a inherit para que los agentes premium (review-* y fases SDD) omitan model: en modo inferido y respeten invoke_subagent.Model en Antigravity, manteniendo cheap: flash y la escritura explícita con --model/--profile
- model-vocabulary.js añade agentEffortField: reasoning-effort a github-copilot (verificado en copilot help agents 1.0.125) y staticOverridesLaunch: true a antigravity y codex como dato por host (ADR 0017); github-copilot.js declara nativeModelFields: [reasoning-effort] y target-transform.js limpia también reasoning-effort
- En hosts con staticOverridesLaunch (antigravity y codex), --model y --profile siguen escribiendo en la definición del agente como en E4.12/E1.171, y reportModels (install-output.js), ospec doctor (subject: precedence) y docs/target-capabilities.md avisan de que ese campo fija techo además de suelo porque pisa los parámetros al lanzar
- Verificación en vivo de Claude Code 2.1.346 (sonda con probe-opus model=opus effort=high invocada con Agent model=haiku effort=low): Agent(model, effort) manda sobre el frontmatter y resolvió claude-haiku-5-5 con 0 llamadas a opus; Claude Code conserva model: opus como respaldo sin bloquear el modo inferido
- skills/idd/references/delegation.md añade la matriz compacta de factores del modo inferido (tipo de tarea, riesgo, fronteras de seguridad/contrato/datos, complejidad algorítmica, paridad multi-lenguaje y alcance) dentro de los límites de ADR 0018 (suelo tier y tope xhigh, nunca max), indicando cuándo bajar/subir y prohibiendo inherit ciego o alias genéricos cuando el host admite modelo y effort al lanzar
- Verificación en vivo en Antigravity agy 1.6.1: con dist/antigravity en .agents/plugins/ospec-workflow (review-trust.agent.md sin model:), invocar review-trust con Model='Gemini Neon (XHigh)' desde sesión padre gemini-helium-low ejecutó gemini-4-neon-xhigh en transcripción; idd-explorer ejecutó gemini-helium-high e idd-worker gemini-4-neon-high
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T09:30:10.412Z)
- ev-2: check-run for checks-pass (2026-12-19T09:35:12.365Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T09:35:12.365Z)
- ev-4: check-run for checks-pass (2026-12-19T09:39:18.555Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-19T09:39:18.555Z)
- ev-6: living-doc-current for living-doc (2026-12-19T09:39:32.803Z)
<!-- ospec:evidence:end -->
