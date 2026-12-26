# sdd-lineage-guards

## Intent and acceptance

Impedir que los linajes SDD recuperen intentos, presupuesto o autoridad y proteger las escrituras de verificación.

Acceptance: En v2 el sucesor exige un candidato distinto y aprobación explícita, única y pertinente del estado del cambio. Las slices comparten las líneas y tres fallos incluso sin delta. El contrato modificado no reabre exhausted. Ambos escritores verifican el predecesor bajo bloqueo y sustituyen el estado atómicamente. Pasan regresiones, compatibilidad e IDD y se actualiza 4d dentro de 400 líneas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T19:55:03.840Z):

> Corrige el lote 4d sdd-lineage-guards de linajes SDD tras 4a–4c y 4c2. Reproduce primero los hallazgos vigentes del 29 de octubre (Engram #1480 y #1484, 9, 10 y parte de 13). En review-lineage v2 contrasta sucesor new-candidate con candidato idéntico, reutilización de aprobaciones entre generaciones, vinculación y fuente del ledger de aprobaciones desde state.yaml y límites globales de intentos y líneas entre slices según AGENTS.md. En verify-lineage comprueba que un cambio de contrato no reinicie exhausted y protege escrituras de state.yaml con bloqueo y escritura atómica. Conserva garantías de IDD y compatibilidad, cubre regresiones. No adelantes Avisos. Sigue docs/roadmaps/harness-evolution.md, verifica los criterios, actualiza el roadmap y cierra con IDD. Respeta el presupuesto de 400 líneas sin omitir pruebas. Usa TMPDIR=/tmp para pruebas porque el temporal del host contiene .git. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No actualices ni reinstales el plugin ni el marketplace local, tampoco modifiques la configuración de hooks local. No toques versiones ni publiques.

Answer 1 — open-facts, delegated, run auto-20261226-195234, 2026-12-26T19:55:26.388Z:

> ¿Cómo se acredita ante el reductor puro la aprobación de un sucesor v2? → Leer state.yaml en ospec sdd createSuccessor con changeRoot y cotejar el predecesor activo: mantiene el reductor puro y evita que los argumentos JSON suplanten el registro.
> ¿Qué decisión y alcance acreditan la operación cuando el registro contiene aprobaciones de varias fases? → Exigir decision igual a authority_kind, fuente explícita admitida y applies_to de revisión o sdd-verify: sigue el formato histórico de decisión exacta y excluye permisos ajenos.
> ¿Cómo se reanudan linajes v2 antiguos que carecen de totales globales o de la cadena completa de aprobaciones? → Reconstruir el gasto desde la migración y los historiales sin contar dos veces, conservar referencias consumidas y bloquear sucesores si falta trazabilidad: respeta el trabajo verificable sin regalar presupuesto.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/sdd-orchestrator.agent.md`, `docs/roadmaps/harness-evolution.md`, `scripts/lib/atomic-write.js`, `scripts/lib/review-lineage.js`, `scripts/lib/sdd-cli.js`, `scripts/lib/verify-lineage-recheck.test.js`, `scripts/lib/verify-lineage.js`, `scripts/lib/verify-lineage.test.js`, `scripts/review-lineage.test.js`, `skills/_shared/gate-4r-review.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): Review general PR4, hallazgos 9, 10 y parte de 13 -> scripts/lib/review-lineage.js y scripts/lib/verify-lineage.js: current. La reproducción sobre 46bd0610 aceptó el mismo candidato, una aprobación denegada sin alcance y 001 en generaciones 2 y 4. Aprobó 40 líneas con límite 20, dejó continuar tras fallos 2+1 sin delta, reinició discovery al añadir un byte a tasks.md en exhausted y ambos escritores ignoraron el bloqueo.
- Aplicar REQ-agents-016 y ADR 0007 en SDD v2. El adaptador lee el estado, el reductor resuelve el identificador exacto sin imponer un patrón y conserva la autoridad. Los límites son del linaje y la resolución sigue siendo por slice. Conservar la vía propia de IDD, la migración v1 y K7. Para las dos escrituras de verificación, usar withFileLock y writeFileAtomic y esperar su resultado.
- Mantener legibles los recibos v1 ya cerrados de O4.2 y aplicar la comprobación de gasto agregado en los gates v2. Un contador ilegible nunca permite exceder el límite. Las listas de alcance en una línea se validan por elementos para impedir que una coma dentro de una cadena conceda autorización.
- Mantener 0600 para el resultado de verificación. Con umask 0022 el reemplazo atómico sin modo explícito ampliaba el acceso a 0644. El modo opcional al crear el temporal conserva el comportamiento de los demás consumidores.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-26T20:07:48.771Z)
- ev-2: repro-run-pair for repro-test (2026-12-26T20:13:58.689Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-26T20:14:58.211Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-26T20:17:31.036Z)
- ev-5: repro-run-pair for repro-test (2026-12-26T20:17:31.891Z)
- ev-6: check-run for checks-pass (2026-12-26T20:20:08.414Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-26T20:20:08.414Z)
- ev-8: living-doc-current for living-doc (2026-12-26T20:20:26.922Z)
<!-- ospec:evidence:end -->
