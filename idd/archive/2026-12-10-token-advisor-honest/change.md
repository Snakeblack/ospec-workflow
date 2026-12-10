# token-advisor-honest

## Intent and acceptance

El aviso de tokens del guard (PreToolUse, JS y Go) suma el tamaño entero de cualquier fichero nombrado en cualquier herramienta y, con un cambio SDD activo, acumula todas las sesiones del cambio y propone compactar, que no reinicia la cuenta (E1.134, hallazgo H-3 de E4.19)

Acceptance: Un Read con rango, un Grep o un Edit sobre un fichero grande no pregunta; el texto del aviso, si queda, describe lo que mide; JS y Go se comportan igual en un corpus compartido

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-10T19:38:46.492Z):

> continua

Answer 1 — open-facts, user, 2026-12-10T19:44:53.050Z:

> todas las recomendadas (1A retirar el tope de 50K; 2A retirar el tope de 150K y su registro; 3A dejar los token-events.jsonl existentes; 4A quitar DISABLE_TOKEN_ADVISOR de docs, ospec doctor y tests)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/harness-runtime.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/proteccion/guardrails.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_auto_test.go`, `internal/hooks/pretooluse_test.go`, `internal/testdata/auto-permission/cases.json`, `openspec/specs/hooks/spec.md`, `openspec/specs/token-budget-advisor/spec.md`, `scripts/hooks/pre-tool-use-auto.test.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/lib/ospec-doctor.js`, `web-doc/src/content/docs/proteccion/guardrails.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Se retira el aviso de tokens entero en JS y Go: ni el tope de 50K por llamada ni el acumulado de 150K con su registro token-events.jsonl (respuesta del usuario al gate open-facts)
- findActiveChangeNameSync (JS) y FindActiveChangeName (Go) se borran con sus tests: solo los usaba el aviso; commit-msg-hook.js conserva su propia copia
- Los casos del corpus auto-permission que usaban el aviso de tokens como ejemplo de advisory pasan a fijar que leer, buscar o editar un fichero grande no recibe decisión; el aviso del árbol sucio ya cubre que un advisory no tapa un ask crítico
- Los textos que retiran el aviso dicen que el tamaño no decide por sí solo y recuerdan que AgentShield sigue decidiendo por nombre y contenido, con el escaneo limitado a ficheros de menos de 1 MB (sugerencia de la revisión de confianza)
- El handbook dice que la denegación de escribir el marcador [REDACTED:…] sobre un fichero con secretos solo cubre ficheros de menos de 1 MB: al retirar el aviso de tokens, un fichero mayor ya no recibe ningún ask (revisión de confianza sucesora)
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-10T19:51:17.290Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-10T19:54:35.770Z)
- ev-3: check-run for checks-pass (2026-12-10T19:56:40.947Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-10T19:56:40.947Z)
- ev-5: frozen-review for trust-review (2026-12-10T20:02:29.077Z, subagent-stop)
- ev-6: check-run for checks-pass (2026-12-10T20:04:46.327Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-10T20:04:46.327Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-10T20:04:52.905Z)
- ev-9: frozen-review for trust-review (2026-12-10T20:12:41.201Z, subagent-stop)
- ev-10: frozen-review for trust-review (2026-12-10T20:32:13.645Z, subagent-stop)
- ev-11: migration-test for migration-compat-and-test (2026-12-10T20:32:20.263Z)
- ev-12: check-run for checks-pass (2026-12-10T20:34:08.876Z)
- ev-13: adr-impact-declaration for adr-impact-declaration (2026-12-10T20:34:08.876Z)
- ev-14: living-doc-current for living-doc (2026-12-10T20:34:13.076Z)
<!-- ospec:evidence:end -->
