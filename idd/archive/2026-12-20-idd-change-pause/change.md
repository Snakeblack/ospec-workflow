# idd-change-pause

## Intent and acceptance

F25. Pausar y reanudar explícitamente un cambio IDD entre sesiones sin perder su siguiente paso.

Acceptance: El CLI registra por cambio abierto una pausa con motivo y cómo reanudarla. Al volver a abrir la sesión, status, next y SessionStart identifican la pausa sin incitar a avanzar. Stop la respeta en Node y Go, también con varios cambios y árboles independientes. Al reanudar explícitamente siguen vigentes las decisiones, revisiones y evidencias pendientes, sin reiniciar intentos. Estados anteriores y ospec auto conservan su comportamiento.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T09:30:02.809Z):

> corregir

Answer 1 — open-facts, user, 2026-12-20T09:58:55.038Z:

> ¿Qué debe permitir IDD mientras un cambio esté en pausa? → Pausar la continuación automática: Stop deja de insistir solo en ese cambio y el CLI muestra la pausa. Puedes seguir haciendo comprobaciones manuales sin reactivar los avisos.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `docs/target-capabilities.md`, `internal/hooks/iddnudge.go`, `internal/hooks/iddnudge_test.go`, `internal/iddsession/iddsession.go`, `internal/iddsession/iddsession_test.go`, `internal/testdata/idd-nudge/case.json`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `scripts/hooks/lib/idd-nudge.js`, `scripts/hooks/lib/idd-nudge.test.js`, `scripts/hooks/lib/idd-session.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/ospec.js`, `scripts/ospec.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Pausa explícita por cambio en el estado de IDD, sin inferirla del texto libre de una respuesta. Mantener el estado abierto, los gates y el historial de revisión. Probar reanudación, compatibilidad y aislamiento entre árboles.
- ospec pause y ospec resume modifican solo pause_reason. next indica paused sin orden automática ni delegación. Los hooks muestran la forma de reanudar sin inyectar el motivo libre en el contexto. Una pausa excluye también sus gates del aviso de Stop para los demás cambios.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-20T10:11:19.263Z)
- ev-2: check-run for checks-pass (2026-12-20T10:16:21.147Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-20T10:16:21.147Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-20T10:16:21.147Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-20T10:19:30.863Z)
- ev-6: check-run for checks-pass (2026-12-20T10:22:08.274Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-20T10:22:08.274Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-20T10:22:08.274Z)
- ev-9: check-run for checks-pass (2026-12-20T10:56:14.201Z)
- ev-10: contract-spec-and-test for contract-spec-and-test (2026-12-20T10:56:14.201Z)
- ev-11: adr-impact-declaration for adr-impact-declaration (2026-12-20T10:56:14.201Z)
- ev-12: migration-test for migration-compat-and-test (2026-12-20T10:56:46.940Z)
- ev-13: check-run for checks-pass (2026-12-20T11:00:28.461Z)
- ev-14: contract-spec-and-test for contract-spec-and-test (2026-12-20T11:00:28.461Z)
- ev-15: adr-impact-declaration for adr-impact-declaration (2026-12-20T11:00:28.461Z)
- ev-16: migration-test for migration-compat-and-test (2026-12-20T11:00:51.905Z)
- ev-17: frozen-review for trust-review (2026-12-20T11:06:38.961Z, relayed)
- ev-18: living-doc-current for living-doc (2026-12-20T11:06:49.960Z)
<!-- ospec:evidence:end -->
