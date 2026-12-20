# codex-trust-scope

## Intent and acceptance

Distinguir en Codex la comprobación defensiva parcial de una revisión de confianza completa

Acceptance: Codex comunica la cobertura pendiente sin registrar una revisión parcial como completa. El contrato común, los demás agentes y los límites de revisión se conservan.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T12:59:06.790Z):

> ok, pero si otros agentes como claude, antigravity y mas si pueden, entonces ese pequeño cambio solo debe afectar a codex

Answer 1 — open-facts, user, 2026-12-20T13:25:24.362Z:

> ¿Qué instalaciones de Codex deben aplicar el ajuste? → Marketplace y nativa: mantener el mismo comportamiento en las dos vías de instalación de Codex
> ¿En qué roles se aplica el límite de cobertura? → review-trust y su corrección: aplicar el mismo criterio al validar hallazgos de confianza sin afectar a otras correcciones
> ¿Qué debe hacer Codex si el alcance solicitado supera lo que puede revisar? → Comprobar requisitos defensivos explícitos: informar por separado de lo verificado y lo pendiente sin presentar evidencia parcial como aprobación

Answer 2 — user-decision, user, 2026-12-20T13:34:01.030Z:

> El control de contexto falla por 330 bytes permanentes y 394 y 509 bytes en los roles de Codex. ¿Cómo ajustamos el contexto antes de repetir la verificación? → Limitar el aumento a los roles: trasladar la indicación permanente al informe parcial y justificar solo el crecimiento imprescindible de los dos revisores
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `scripts/configure/codex-marketplace.js`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.test.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/target-profiles/codex.js`, `scripts/lib/target-transform.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar el límite de cobertura en la generación de Codex. Marketplace empaqueta los mismos roles generados para la instalación nativa. Una comprobación parcial se comunica en texto fuera del contrato de resultados y deja pendiente la revisión o su validación.
- Incluir en el informe parcial las indicaciones para la sesión principal. Mantener intacto AGENTS.md generado y registrar el aumento medido solo en review-trust y review-correction de Codex.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T13:28:36.186Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-20T13:32:06.824Z)
- ev-3: check-run for checks-pass (2026-12-20T13:39:48.063Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-20T13:39:48.063Z)
- ev-5: living-doc-current for living-doc (2026-12-20T13:39:56.168Z)
<!-- ospec:evidence:end -->

La inspección inicial del router corresponde al candidato anterior a la decisión sobre el contexto. Al comparar la generación final de los siete destinos con `ee662fb2`, solo cambian los TOML de `review-trust` (+408 bytes) y `review-correction` (+498 bytes) de Codex. El contexto permanente conserva sus 3396 bytes.
