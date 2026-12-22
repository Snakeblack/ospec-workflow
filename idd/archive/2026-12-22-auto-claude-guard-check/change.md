# auto-claude-guard-check

## Intent and acceptance

E1.161 del roadmap docs/roadmaps/harness-evolution.md, auto-claude-guard-check. Impedir que ospec auto con Claude arranque o se reanude sin el guard de ospec. Actualizar la ficha, el estado y el siguiente E1.166.

Acceptance: Con el plugin desactivado, ausente, sin PreToolUse operativo o con los ajustes de desactivación de E1.161, start y resume rechazan antes del turno con host-guard, motivo y remedio. Con ospec habilitado y funcional continúan. Doctor y SessionStart cuando se ejecuta avisan de los ajustes que lo apagan, incluidos los locales. Pruebas aisladas sin inferencia de Claude ni cambios en ajustes reales.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T13:54:37.629Z):

> continua, cada change debe revisarse primero si hace falta o ya no, porque es posible que ya exista una solucion mekor que se haya hecho antes o ya no haga falta, tambien si es posible probarlo, por ejemplo actualmente solo tengo suscripcion de codex y antigravity, y uso grstuito en opencode y el limite gratuito en cursor

Answer 1 — user-decision, user, 2026-12-22T14:17:58.725Z:

> AGENTS.md exige parar tras el fallo del check. ¿Cómo corregimos los 10 fallos de E1.161 y repetimos la verificación? → A. Conservar el módulo compartido: Registrar solo sus dos rutas como posteriores a K1 y recuperar el patrón de validación que ya usaba doctor, sin modificar los validadores de OpenCode y Copilot.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/idd/spec.md`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/ospec-hooks-launch.test.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/auto-hosts.js`, `scripts/lib/claude-guard.js`, `scripts/lib/claude-guard.test.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/lib/ospec-doctor.js`
- Work units: 2
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Reutilizar requireHost y el diagnóstico compartido de los ajustes de Claude. Verificar de forma local la instalación aplicable al proyecto y su guard sin ejecutar texto de los ajustes ni enviar mensajes a proveedores. Mantener el aviso propio de Claude en la ruta común a Go y Node de SessionStart.
- En start y resume, rechazar cualquier desactivación explícita de los ajustes de usuario o proyecto, aunque otra capa habilite el plugin. Exigir activación en settings.json o en el settings.local.json del proyecto y probar cada instalación aplicable con la orden crítica de E1.111. El diagnóstico no prueba que una sesión despache el hook.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-22T14:01:47.371Z)
- ev-2: repro-run-pair for repro-test (2026-12-22T14:03:05.217Z)
- ev-3: repro-run-pair for repro-test (2026-12-22T14:04:47.887Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-22T14:08:10.515Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-22T14:18:42.673Z)
- ev-6: repro-run-pair for repro-test (2026-12-22T14:26:08.200Z)
- ev-7: frozen-review for trust-review (2026-12-22T14:27:33.521Z, relayed)
- ev-8: check-run for checks-pass (2026-12-22T14:30:54.030Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-22T14:30:54.030Z)
- ev-10: migration-test for migration-compat-and-test (2026-12-22T14:32:29.373Z)
- ev-11: living-doc-current for living-doc (2026-12-22T14:33:02.093Z)
<!-- ospec:evidence:end -->
