# dialog-provenance-proof

## Intent and acceptance

E1.174 Verificar la procedencia de las respuestas del diálogo y proteger OSPEC_AUTO_RUN

Acceptance: Sin hook, la marca y shown por sí solos nunca otorgan user-dialog. El diálogo acreditado conserva user-dialog. Node y Go deniegan fijar OSPEC_AUTO_RUN.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T18:46:09.345Z):

> continua

Answer 1 — open-facts, user, 2026-12-20T19:06:14.666Z:

> ¿Cómo establecer la confianza en el diálogo cuando el mod y la terminal comparten usuario? → Vincular la sesión: confirmar por un canal de confianza la clave pública efímera del mod y verificar cada respuesta firmada, sin guardar la clave privada en el proyecto
> ¿Qué hacer cuando no hay prueba, incluidos los mods anteriores? → Rechazar: dejar la decisión abierta y remitir al chat

Answer 2 — user-decision, user, 2026-12-20T19:19:05.090Z:

> ¿Qué requisito de instalación aceptamos para vincular la clave efímera? → Aislamiento del agente: confirmar la clave fuera de la sesión en un almacén local que el host protege contra escrituras del agente. Si no se puede acreditar ese aislamiento, dejar el gate para el chat

Answer 3 — user-decision, user, 2026-12-20T19:27:32.705Z:

> ¿Cómo corregimos la prueba y retomamos la validación? → Generar el valor ficticio durante la prueba: seguir la convención del repositorio, mantener el escáner intacto y repetir los controles

Answer 4 — user-decision, user, 2026-12-20T19:32:54.473Z:

> ¿Autorizas el envío del contenido necesario de los 23 archivos de E1.174 y su petición de revisión al proveedor de Codex configurado con ChatGPT para la revisión de confianza? → Autorizar esta revisión: permitir al revisor de solo lectura procesar el cambio sin publicar y reanudar la misma petición si el host lo permite

Answer 5 — user-decision, user, 2026-12-20T21:35:06.850Z:

> review-trust se ejecutó sobre los 23 archivos, pero los límites del host impidieron completar la evaluación de confianza. No hay resultado íntegro que registrar. La misma revisión no puede repetirse ni sustituirse y el cierre exige evidencia válida. ¿Qué hacemos con E1.174? → Excepción explícita — ejecutar review-trust en esta sesión de Antigravity sobre la petición abierta de generación 1: "pero tu no tienes limite de host, hazlo tu venga"
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/empezar/instalacion.md`, `handbook/idd/flujo-idd.md`, `internal/rules/rules.json`, `internal/rules/rules_test.go`, `mods/claude/ospec-workflow-mod/.claude-plugin/plugin.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/ospec.js`, `scripts/ospec.test.js`, `skills/idd/references/approvals.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El host expone la clave pública confirmada fuera de la sesión en /run/ospec-dialog/session.pub mediante un montaje de solo lectura aislado por sesión en Linux. El CLI comprueba el montaje y la firma sobre el proyecto, estado, gate, vista y respuesta. Donde falte soporte se mantiene el chat.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T19:22:09.377Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-20T19:26:50.366Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-20T19:27:50.863Z)
- ev-4: check-run for checks-pass (2026-12-20T19:30:18.274Z)
- ev-5: contract-spec-and-test for contract-spec-and-test (2026-12-20T19:30:18.274Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-20T19:30:18.274Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-20T22:05:51.962Z)
- ev-8: check-run for checks-pass (2026-12-20T22:08:17.302Z)
- ev-9: contract-spec-and-test for contract-spec-and-test (2026-12-20T22:08:17.302Z)
- ev-10: adr-impact-declaration for adr-impact-declaration (2026-12-20T22:08:17.302Z)
- ev-11: frozen-review for trust-review (2026-12-20T22:18:48.214Z, relayed)
- ev-12: living-doc-current for living-doc (2026-12-20T22:18:57.646Z)
<!-- ospec:evidence:end -->
