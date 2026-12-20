# lock-heartbeat-start-order

## Intent and acceptance

Sincronizar el arranque de los escritores en la prueba de heartbeat de Go en Windows.

Acceptance: En TestWithLockHeartbeatKeepsALiveOwnersLockFresh el segundo escritor solo arranca cuando el primero registra start-1 dentro del lock, sin depender de dormir 20 ms y sin quedar bloqueado si el primero falla. Conservar 1000/50/1500 ms, exclusión, errores y limpieza. En E1.30 documentar el orden invertido de la PR #674, run 50599691065, job 156131561957, y su solución. Sin cambios de producción ni pruebas nuevas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T08:15:26.898Z):

> Corregir Windows primero
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/store/lock_test.go`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Lanzar al segundo escritor desde el callback del propietario tras registrar start-1 y esperar a que termine fuera del bloqueo. Mantener la concurrencia durante los 1500 ms.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-20T08:17:33.756Z)
- ev-2: check-run for checks-pass (2026-12-20T08:20:33.097Z)
- ev-3: living-doc-current for living-doc (2026-12-20T08:20:41.119Z)
<!-- ospec:evidence:end -->
