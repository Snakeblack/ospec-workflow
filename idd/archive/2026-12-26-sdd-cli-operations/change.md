# sdd-cli-operations

## Intent and acceptance

Exponer con ospec sdd las operaciones del runtime que usan las instrucciones SDD y migrar las invocaciones en los siete hosts

Acceptance: Los cuatro ejecutables conservan argumentos, salida y código. Los agentes, skills y handlers acceden desde el proyecto al CLI instalado, incluida la detección de deriva y las funciones sin CLI. Solo se admiten operaciones enumeradas. Las pruebas verifican compatibilidad, errores y distribución. Se actualiza el roadmap sin cambiar las reglas de los linajes.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T15:04:03.366Z):

> Implementa el lote 4c2 sdd-cli-operations. Antes de programar reproduce qué sigue vigente de la revisión del 29 de octubre. Expón mediante ospec sdd <op> las operaciones que las instrucciones SDD aún invocan por script y migra sus invocaciones, conservando compatibilidad y las garantías actuales. No adelantes 4d. Procura mantener la entrega dentro del presupuesto de 400 líneas sin omitir pruebas. Sigue docs/roadmaps/harness-evolution.md, verifica los criterios, actualiza el roadmap y cierra con IDD. Usa TMPDIR=/tmp para pruebas porque el temporal del host contiene .git. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No actualices ni reinstales el plugin ni el marketplace local, tampoco modifiques la configuración de hooks local. No toques versiones ni publiques.

Answer 1 — open-facts, user, 2026-12-26T15:14:06.082Z:

> ¿Cómo pasar los argumentos estructurados de las funciones sin CLI, incluidos textos multilínea y evidencias grandes? → Array JSON por stdin o @archivo: conserva el orden de los argumentos, evita límites y comillas del shell y deja intactas las opciones de los cuatro ejecutables.
> ¿Qué nombres acepta ospec sdd para distinguir operaciones sin duplicar la API? → Nombres exactos: mantener el nombre de cada función y el de cada ejecutable sin .js ni el sufijo -run, con una lista cerrada y sin alias.

Answer 2 — user-decision, user, 2026-12-26T18:10:25.698Z:

> ¿Cómo integramos el módulo y repetimos la verificación? → Registrar solo scripts/lib/sdd-cli.js en SUCCESSOR_K2_EXACT: sigue el precedente de scripts/ospec.js, conserva el inventario congelado de K1 y mantiene aislado el código SDD.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `agents/sdd-archive.agent.md`, `agents/sdd-orchestrator.agent.md`, `agents/sdd-reconcile.agent.md`, `agents/sdd-workspace.agent.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/routing/spec.md`, `rules/sdd-common.instructions.md`, `scripts/archive-move-fingerprint-contract.test.js`, `scripts/clarify-signal-contract.test.js`, `scripts/configure/real-repo.test.js`, `scripts/configure/sdd-runtime-prose.test.js`, `scripts/eje-b-contract.test.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/lib/sdd-cli.js`, `scripts/lib/verify-lineage-recheck.js`, `scripts/lib/verify-lineage-recheck.test.js`, `scripts/ospec.js`, `scripts/ospec.test.js`, `scripts/sdd-cli.test.js`, `skills/_shared/clarify-routing.md`, `skills/_shared/dispatch-lifecycle-hooks.md`, `skills/_shared/gate-4r-review.md`, `skills/_shared/gate-archive-quality.md`, `skills/_shared/gate-change-collision.md`, `skills/_shared/openspec-convention.md`, `skills/_shared/persistence-contract.md`, `skills/_shared/route-federation.md`, `skills/_shared/sdd-phase-common.md`, `skills/sdd-apply/SKILL.md`, `skills/sdd-apply/strict-tdd.md`, `skills/sdd-archive/SKILL.md`, `skills/sdd-init/SKILL.md`, `skills/sdd-reconcile/SKILL.md`, `skills/sdd-spec/SKILL.md`, `skills/sdd-tasks/SKILL.md`, `skills/sdd-verify/SKILL.md`, `skills/sdd-verify/strict-tdd-verify.md`, `skills/sdd-workspace/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): PR4c sdd-runtime-prose -> idd/archive/2026-11-12-sdd-runtime-prose/state.yaml: current. La generación con SDD en los siete hosts ya resuelve el runtime. Siguen cuatro ejecutables directos, node -e para la deriva y referencias a 17 módulos sin CLI. team y registry ya son órdenes de ospec.
- Delegar los cuatro ejecutables en sus main antes de interpretar las opciones de IDD. Para las funciones, admitir solo nombres enumerados, leer el array JSON y esperar el resultado. Conservar el acceso al almacén configurado y las sondas de disco para federación.
- Al exponer persistRecheckResultState, contrastar el resultado dirigido con el diario en solo lectura antes de persistirlo. Así un argumento JSON no sustituye la ejecución de las recetas. Se reutilizan las reglas vigentes de verificación sin cambiar intentos ni sucesores.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-26T18:03:19.603Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-26T18:11:11.885Z)
- ev-3: check-run for checks-pass (2026-12-26T18:13:46.293Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-26T18:13:46.293Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-26T18:13:46.293Z)
- ev-6: living-doc-current for living-doc (2026-12-26T18:14:05.864Z)
<!-- ospec:evidence:end -->
