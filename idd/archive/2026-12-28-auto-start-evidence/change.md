# auto-start-evidence

## Intent and acceptance

Reutilizar la matriz oficial verde de HEAD al iniciar un lote de desarrollo

Acceptance: Solo el lanzador explícito acepta la matriz completa reciente del push oficial de main para el único check exacto. Ante dudas corre local y ante cambios de base o suciedad rechaza el inicio.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T02:15:33.529Z):

> Implementa la optimización 4/6 auto-start-evidence. Evitar la repetición de la batería inicial de ospec auto start cuando ya existe evidencia verde fiable exactamente aplicable a HEAD. En este repositorio el caso de uso es crear una rama desde main tras entrega y CI verde, con test: node scripts/check.js como único check. Scripts/lib/auto-conductor.js defaultChecks hoy repite ~103 s antes de cada lote. El usuario quiere rigor y poco código. Busca una vía mínima y explícita de reutilización en el repo de desarrollo para la admisión inicial, sin acoplar herramientas genéricas a este repo. Por ejemplo contrastar con gh la validación oficial Validate Harness verde de push a main para el SHA exacto y el repositorio correcto, aprovechando los controles existentes, únicamente con habilitación explícita y sin enviar datos de terceros. Como alternativa si más robusta, usar evidencia local reciente para HEAD exacto, comandos y entorno coincidentes con invalidación fiable. No confiar en etiquetas, texto, ficheros de proyecto o marcas de entorno como prueba, ni usar checks vacíos, caducados, incompletos, todos omitidos o de otra base. En duda o ausencia usar comprobación local normal. No debilitar las garantías de REQ-idd-031. No omitir controles de permisos, host, rama o trabajo limpio. Revalidar rama, árbol y limpieza tras la espera inicial. Sin cambiar idd/config.yaml ni la evidencia de ospec check o close. Pruebas adversas sin red y medición verificable. Incluye procedimiento concreto para aprovecharlo en el siguiente lote. Si falta soporte para una vía segura busca la mínima alternativa sin añadir permisos globales. Sin adelantar worktrees o recuperación. Modo auto. Comprueba necesidad antes de implementar, mide y registra límites sin atribuir ganancias sin pruebas. Pruebas y documentación en la unidad. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva exclusiones Git globales. Pruebas aisladas, no tocar plugin instalado, hooks activos, versiones ni publicaciones. La sesión conductora ejecuta ospec check con permisos del host si falla la sonda de worker y cierra con permisos del host. Registra mensaje y cierra con IDD, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap antes de PR7.

Answer 1 — open-facts, delegated, run auto-20261228-021413, 2026-12-28T02:15:44.453Z:

> ¿Qué antigüedad máxima admitir para la matriz completa del push de main en el lanzador explícito? → 24 horas: admite el siguiente lote al día siguiente y limita la vigencia

Answer 2 — user-decision, user, 2026-12-28T07:07:19.686Z:

> Tras el fallo local de idd-refusals.test.js, ¿cómo continuar con el rechazo de cambios de base durante la admisión? → Registrar base-changed y repetir la verificación: conserva el diagnóstico específico, permite completar la evidencia de compatibilidad y cerrar si todo pasa
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/auto-start.js`, `.github/reuse-validation.js`, `CONTRIBUTING.md`, `openspec/specs/idd/spec.md`, `scripts/ci/reuse-validation.test.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Lanzador de desarrollo con proveedor inyectado en memoria. Consultar solo endpoints fijos de github.com para Snakeblack/ospec-workflow (1249002903), workflow 294649841, sin enviar SHA local. Exigir matriz directa y pasos completos, sin reutilización indirecta de PR. En eefd1172 la consulta de último push tardó 0,453 s y la ejecución 52206318854 tenía las ocho particiones y cobertura verdes. No mide el ahorro total.
- Limitar la consulta al checkout de desarrollo con origin oficial y HEAD en origin/main. Solo se acepta el primer intento del último push, creado en las últimas 24 horas. Repetir los controles de admisión tras la espera local o remota y rechazar un cambio de rama, commit o árbol antes de crear el lote.
- Medición aislada del proveedor final startEvidence para eefd1172, con Git real y gh api para último push y jobs de 52206318854. Una llamada aceptada en 1,207 s, sin iniciar lote. No incluye las guardas ni demuestra ahorro de extremo a extremo.
- Mantener la prueba del proveedor con las de CI que ya requieren .github. El conductor y sus pruebas admiten copias sin ese directorio.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-28T02:28:17.907Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-28T07:08:52.570Z)
- ev-3: check-run for checks-pass (2026-12-28T07:11:54.209Z)
- ev-4: contract-spec-and-test for contract-spec-and-test (2026-12-28T07:11:54.209Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-28T07:11:54.209Z)
- ev-6: migration-test for migration-compat-and-test (2026-12-28T07:12:23.331Z)
- ev-7: living-doc-current for living-doc (2026-12-28T07:12:32.776Z)
<!-- ospec:evidence:end -->
