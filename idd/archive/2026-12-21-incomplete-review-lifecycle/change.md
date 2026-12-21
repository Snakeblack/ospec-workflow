# incomplete-review-lifecycle

## Intent and acceptance

E1.199. Conservar en IDD la revisión o validación incompleta al reanudar y definir su transición en una decisión arquitectónica.

Acceptance: Tras cambiar de sesión se distinguen petición pendiente e informe parcial con identidad, cobertura, causa, historial y presupuesto. El parcial no aprueba, reinicia, relanza, sustituye ni permite cerrar. Los resultados completos conservan su veredicto.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-21T19:26:49.406Z):

> continua

Answer 1 — open-facts, user, 2026-12-21T19:28:49.593Z:

> ¿Cómo tratar una validación parcial de la corrección, incluida la de avisos? → Conservar la validación bloqueada: mantener consumida la corrección y sus IDs sin emitir veredicto ni contabilizar otro intento.
> ¿Cómo representar una revisión parcial antes de congelar hallazgos? → Marca persistente: asociar la cobertura y la causa a la petición en IDD, bloquear su reenvío y conservar intacto el estado del reductor compartido.
> ¿Qué permite salir del bloqueo por cobertura parcial? → Recuperación o sucesor: aceptar solo el resultado íntegro recuperado de la misma ejecución si sigue abierta y coincide la identidad, o un sucesor si cambia el código revisado y queda presupuesto.

Answer 2 — user-decision, user, 2026-12-21T19:44:47.769Z:

> ¿Cómo continuar E1.199 tras el timeout de idd-worker en ejecución (10 minutos, salida 1, reconcile blocked, sin evidencia IDD) y con 524 líneas revisables frente a 400? → Relevo y PR única con excepción: conservar el trabajo y reanudar solo al confirmar fin del proceso, exclusividad, árbol y escrituras reconciliados con inspect-work. Mantener juntos contrato, implementación y pruebas con size:exception.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0021-revision-incompleta.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/delegation-outcomes.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-review.js`, `scripts/lib/idd-review.test.js`, `scripts/ospec.js`, `scripts/ospec.review.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- E1.199. Documentar antes de implementar en ADR 0021 la marca persistente por petición, la validación bloqueada con corrección consumida y la recuperación íntegra de la misma ejecución o sucesor por cambio del código con presupuesto. Mantener el reductor compartido.
- Guardar el resumen acotado y censurado con review incomplete en incomplete_reviews, fuera de la evidencia. Para recuperar, contrastar la huella del identificador de ejecución observado por el host, la petición y el árbol en la reconciliación y en la escritura. Sin identidad de ejecución comprobable, solo cabe un sucesor con cambios y presupuesto.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-21T19:53:16.043Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-21T19:53:16.043Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-21T19:53:16.043Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-21T19:53:49.305Z)
- ev-5: living-doc-current for living-doc (2026-12-21T19:54:01.545Z)
<!-- ospec:evidence:end -->
