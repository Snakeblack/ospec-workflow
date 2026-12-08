# check-evidence-reuse

## Intent and acceptance

ospec close nombra la evidencia de checks que cubre el árbol final cuando desde ella solo cambió lo que escribe close, y la entrega la acepta en vez de repetir la batería completa

Acceptance: Tras ospec check y ospec close, el push no exige otra batería completa cuando solo cambió lo que escribe close, y queda explícito qué evidencia lo cubre; un test fija cuándo la evidencia sigue valiendo

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-08T19:41:28.908Z):

> continua (siguiente del roadmap: E1.114 check-evidence-reuse, issue #571: la entrega repite la batería completa sobre un árbol que solo cambió en lo que escribe ospec close. Aceptar si: tras ospec check y ospec close, el push no exige otra batería completa cuando solo cambió lo que escribe close, y queda explícito qué evidencia lo cubre; un test fija cuándo la evidencia sigue valiendo)

Answer 1 — open-facts, user, 2026-12-08T19:45:45.500Z:

> todas las recomendadas: (1) persistence: la cobertura vive en el resultado de close, con el árbol git de todo lo que deja (incluidos el archivo y el changelog), comparable con git rev-parse HEAD^{tree} antes del push; sin caché en scripts/check.js y sin cambiar el esquema del estado. (2) inputs: lo que escribe close es exactamente idd/archive/<fecha>-<id>/ y la línea que añade al changelog; cualquier otra edición tras el check rompe la cobertura. (3) copy: clave JSON checks_cover con evidence, tree y wrote, y la línea de texto en inglés 'checks: <ev> covers this tree; skip them before the push while git rev-parse HEAD^{tree} prints <sha>'; la regla 5 de AGENTS.md pide node scripts/check.js solo si close no nombra una evidencia que cubra o HEAD^{tree} no coincide, y la PR cita esa evidencia; la misma frase en la entrega de la skill idd y en handbook/idd/entrega.md. (4) errors: sin cobertura (un check skipped en la evidencia) la clave se devuelve como no cubierta con el motivo y la línea 'checks: run them before the push: <motivo>'; un ospec run que es el único check cuenta como cobertura. (5) el commit de release queda fuera de este cambio y va a una issue aparte.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `CHANGELOG.md`, `docs/roadmaps/harness-evolution.md`, `handbook/idd/entrega.md`, `handbook/idd/evidencia.md`, `openspec/specs/idd/spec.md`, `scripts/fixtures/context-baseline.json`, `scripts/lib/idd-check.js`, `scripts/lib/idd-close.js`, `scripts/lib/idd-close.test.js`, `scripts/lib/idd-workspace.js`, `scripts/ospec.close.test.js`, `scripts/ospec.js`, `skills/idd/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La cobertura se calcula en close y no se guarda: close ya rechaza con evidence-stale un árbol distinto del de la evidencia, así que el árbol final es el probado más lo que close escribe; el resultado lleva el árbol git completo del contenido para compararlo con HEAD^{tree} antes del push
- El commit de release queda fuera: sigue pidiendo la batería antes del push y va a una issue aparte
- El árbol de checks_cover se lee al soltar el lock del cierre: el fichero idd/archive/<id>.close.lock existe mientras close corre y no forma parte de lo que se commitea
- La entrega de la skill idd se reescribe sin crecer: el flujo con memoria de cuatro targets estaba a menos de 20 bytes de su tope fijo de 18 000, así que la regla nueva se paga compactando la sección y los techos de contexto bajan 2 bytes por target
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-08T19:54:06.486Z)
- ev-2: check-run for checks-pass (2026-12-08T19:58:51.127Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-08T19:58:51.127Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-08T19:58:51.127Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-08T19:59:16.721Z)
- ev-6: living-doc-current for living-doc (2026-12-08T20:00:44.377Z)
<!-- ospec:evidence:end -->
