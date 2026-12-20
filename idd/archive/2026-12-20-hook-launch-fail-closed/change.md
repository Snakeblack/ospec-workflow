# hook-launch-fail-closed

## Intent and acceptance

E1.173 Bloquear llamadas cuando no arranca el hook de protección y detectar el fallo instalado

Acceptance: En Claude Code compatible un PreToolUse colgado bloquea la llamada según el modo acordado. Sin node en PATH doctor da hook-responds error con remedio. Fallos de carga retienen la salida y el plazo de Git cabe en el del hijo en Node y Go.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T06:56:00.680Z):

> ok, continua con lo tarea pendiente sihuiente

Answer 1 — open-facts, user, 2026-12-20T06:57:55.214Z:

> ¿Cuándo debe Claude Code bloquear una llamada si el hook PreToolUse no arranca o agota su plazo? → Siempre: protege también las sesiones interactivas, aunque hay que reparar el hook para seguir.

Answer 2 — user-decision, user, 2026-12-20T07:48:23.487Z:

> E1.173 espera una revisión que no llegó a ejecutarse. ¿Cómo priorizamos la corrección del manejo de bloqueos externos en IDD? → Pausar E1.173 y autorizar una excepción puntual al orden serial: conservar intactos la rama y el candidato de E1.173 y desarrollar la corrección en un árbol de trabajo separado desde main, con una sola PR abierta y sin eximir ninguna revisión.

Answer 3 — user-decision, user, 2026-12-20T08:11:46.018Z:

> La revisión de E1.173 sigue sin iniciarse y la PR #674 falló en Windows. ¿Mantenemos E1.173 en pausa mientras corregimos la prueba de Go y preparamos la PR de sustitución? → Corregir Windows primero: mantener E1.173 en pausa y continuar la entrega en el árbol independiente, sin reintentar la CI ni reescribir la rama.

Answer 4 — user-decision, user, 2026-12-20T08:48:35.221Z:

> La PR #675 falló al retirar el plugin temporal en Windows. ¿Mantenemos E1.173 en pausa mientras investigamos y corregimos la retirada y preparamos la sustitución de la #675? → Corregir la retirada en Windows: investigar el error de acceso y preparar otra PR desde la última unidad de trabajo, sin reintentar la CI ni reescribir la rama.

Answer 5 — user-decision, user, 2026-12-20T09:27:18.557Z:

> E1.173 está bloqueada porque la revisión obligatoria de búsqueda de vulnerabilidades no puede ejecutarse en esta sesión. ¿Qué hacemos mientras sigue pendiente? → Corregir la gestión de pausas de IDD (F25): autorizar otra excepción puntual al orden serial para trabajar en un árbol independiente y comprobar que Stop respeta una pausa explícita hasta su reanudación, sin eximir la revisión de E1.173.

Answer 6 — base-moved, user, 2026-12-20T11:34:31.433Z:

> confirmo
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `hooks/hooks.json`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_test.go`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `scripts/configure/__fixtures__/golden/claude/hooks/hooks.json`, `scripts/configure/__fixtures__/golden/cursor/hooks.json`, `scripts/hooks/lib/git-state.js`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/ospec-hooks-launch.test.js`, `scripts/hooks/post-tool-use.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`, `scripts/lib/target-transform.js`, `scripts/lib/target-transform.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar la política por adaptador y limitar la sonda al comando de Node reconocido, sin intérprete de órdenes.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T07:02:09.121Z)
- ev-2: check-run for checks-pass (2026-12-20T07:08:06.548Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-20T07:08:06.548Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-20T07:08:06.548Z)
- ev-5: frozen-review for trust-review (2026-12-20T11:27:28.962Z, relayed)
- ev-6: frozen-review for trust-review (2026-12-20T11:30:56.922Z, relayed)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-20T11:31:53.906Z)
- ev-8: check-run for checks-pass (2026-12-20T11:37:05.537Z)
- ev-9: contract-spec-and-test for contract-spec-and-test (2026-12-20T11:37:05.537Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-20T11:37:05.537Z)
- ev-11: frozen-review for trust-review (2026-12-20T11:44:53.301Z, relayed)
- ev-12: living-doc-current for living-doc (2026-12-20T11:44:53.640Z)
<!-- ospec:evidence:end -->
