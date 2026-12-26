# fitness-baseline-failing

## Intent and acceptance

Distinguir los incumplimientos previos de un ADR de las regresiones al cerrar un cambio (#490).

Acceptance: Reproducir el bloqueo de close. Si el mismo check del ADR ya fallaba en la base y el cambio no lo empeora, check y close avisan con el ADR y permiten el cierre. Si pasaba y ahora falla, el cierre se bloquea incluso con impacto none. Foundation comprueba cada Check en proyectos existentes y ofrece un ratchet o una comprobación manual si falla. Verificar los siete destinos y actualizar E1.70 sin iniciar 4d.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T18:59:10.789Z):

> Corrige E1.70 fitness-baseline-failing (#490) como bug. Reproduce el fallo de cierre por un check de ADR ya incumplido en la base. Si el cambio no lo empeora debe cerrar con aviso que nombre al ADR, y una regresión debe seguir bloqueando. Incluye la comprobación y alternativas de foundation para proyectos existentes y los siete destinos. No adelantes 4d. Sigue docs/roadmaps/harness-evolution.md, verifica los criterios, actualiza el roadmap y cierra con IDD. Respeta el presupuesto de 400 líneas sin omitir pruebas. Usa TMPDIR=/tmp para pruebas porque el temporal del host contiene .git. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No actualices ni reinstales el plugin ni el marketplace local, tampoco modifiques la configuración de hooks local. No toques versiones ni publiques.

Answer 1 — open-facts, delegated, run auto-20261226-185617, 2026-12-26T18:59:42.588Z:

> Si el mismo check del ADR falla en ambos árboles, ¿qué evidencia permite tratarlo como fallo previo? → Mismo código y misma huella de salida: permite avisar ante el mismo fallo sin ocultar una infracción nueva que también devuelva error.
> Si falla el check actual y no se puede preparar la base o completar la comparación, ¿cómo debe actuar el cierre? → Mantener el bloqueo y explicar la causa: evita dar por previo un fallo sin evidencia comparable.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/evidencia.md`, `handbook/idd/flujo-idd.md`, `handbook/idd/foundation.md`, `openspec/specs/agents/spec.md`, `openspec/specs/idd/spec.md`, `scripts/configure/real-repo.test.js`, `scripts/foundation-federated.test.js`, `scripts/lib/idd-check.js`, `scripts/lib/idd-check.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-exec.js`, `scripts/lib/idd-exec.test.js`, `scripts/lib/idd-fitness.js`, `scripts/lib/idd-fitness.test.js`, `scripts/lib/test-support/ospec-cli.js`, `scripts/ospec.impact.test.js`, `scripts/ospec.js`, `skills/foundation/SKILL.md`, `skills/foundation/references/foundation-details.md`, `skills/idd/references/architecture.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): E3.3 toma los comandos de la base y vincula la evidencia al árbol -> idd/archive/2026-10-11-fitness-functions-in-check/change.md: current
- Prior decision (memory): La exención de fitness exige todas las entradas de adr-amend-or-contradict resueltas -> idd/archive/2026-11-12-idd-friction-fixes/change.md: current
- Prior decision (memory): deferImpacts deja los fitness checks a ospec check -> idd/archive/2026-10-27-cli-chaining/change.md: current
- Comparar cada check de ADR fallido con el mismo comando en la base aislada sin superponer el diff. Conservar la salida real y exigir código y huella equivalentes para avisar. Si la comparación queda inconclusa, explicar la causa y mantener el bloqueo. Los escenarios de calidad conservan su regla.
- Mantener detail.fitness para las ejecuciones que pasan y añadir detail.baseline_failures para las que repiten un fallo del ADR. Así los lectores anteriores conservan el significado de fitness y el cierre puede recuperar los avisos de la evidencia vigente.
- Aplicar a la huella de los diagnósticos UTF-8 la misma máscara de la raíz que en las contrapruebas. La ruta temporal de la base cambia en cada ejecución y el usuario conserva el texto original del diagnóstico.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-26T19:15:21.882Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-26T19:18:02.354Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-26T19:18:31.239Z)
- ev-4: check-run for checks-pass (2026-12-26T19:21:36.582Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-26T19:21:36.582Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-26T19:21:36.582Z)
- ev-7: living-doc-current for living-doc (2026-12-26T19:21:48.244Z)
<!-- ospec:evidence:end -->
