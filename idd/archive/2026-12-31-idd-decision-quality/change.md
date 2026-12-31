# idd-decision-quality

## Intent and acceptance

Exigir una comparación verificable antes de recomendar opciones técnicas en IDD

Acceptance: El CLI rechaza opciones técnicas sin comparación y evidencia en ambos gates. next y auto muestran el fundamento, con E1.152 como regresión, sin ampliar la delegación ni invalidar cambios previos.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-31T09:33:42.133Z):

> E1.213 idd-decision-quality, prioridad explícita del usuario antes de E1.153. Hacer obligatorio en el harness investigar alternativas sustancialmente distintas y justificar con claridad las recomendaciones en decisiones técnicas de IDD, también en auto. Caso de regresión E1.152: inicialmente solo se ofreció omitir confirmación o avisar al descargar, ambas ignoran la recuperación. Al pedir explicación cambió la recomendación sin datos nuevos. Se descubrió después una estrategia combinada y que job.list del cliente no se expone al plugin. Queremos prevenirlo. Comparar opciones reales con los mismos criterios vinculados al objetivo, incluir solución robusta o combinada y comprobar su viabilidad con evidencia antes de recomendar, señalar incertidumbre y costes, justificar por qué gana y qué hecho cambiaría la recomendación. Explicar en lenguaje claro cuando preguntan, sin cambiar el criterio por presión. No rellenar alternativas ficticias para decisiones genuinamente binarias. Aplicar tanto a open-facts como a user-decision, respetar decisiones de permiso y gates fijos. Exigir un control ejecutable antes de ofrecer/elegir automáticamente recomendaciones técnicas, no solo consejos en prosa. Hacer visible lo esencial en chat, next y flujo automático. Mantener compatibilidad con cambios antiguos y límites de delegación. Tests negativos y positivos, incluir el caso y actualizar contrato, instrucciones compartidas y roadmap. Minimizar el coste de decisiones simples. Evitar tocar generados a mano y debilitar tests. Diseñar implementación acotada, presupuesto 400 líneas revisables incluidas pruebas y change.md. Respetar AGENTS.md. Usar mktemp -d /tmp/codex-scratch.XXXXXXXX con limpieza EXIT al terminar con node fs.rmSync exclusivamente del directorio creado y verificar limpieza. Si la sonda de Linux da EPERM ceder el control al conductor con auto alert sin ejecutar la batería. No lanzar otro trabajador ni revisor, no cerrar ni hacer commit. El conductor gestiona las revisiones y el cierre. Autorización retransmitida no verificada: usuario autoriza Codex para idd-worker e idd-explorer si procede, solo código y contexto mínimos de esta mejora, sin secretos ni datos ajenos.

Answer 1 — open-facts, delegated, run auto-20261231-093210, 2026-12-31T09:34:00.535Z:

> ¿Cómo tratar al reanudar las opciones antiguas aún sin resolver que carecen de comparación registrada? → Conservar el historial y renovar solo las pendientes: currentOptions alimenta next y la delegación. Si faltan garantías, auto ya permite completar opciones en un turno. Cuesta repetir la propuesta, pero evita elegir a ciegas. Cambiaría si existiera evidencia previa equivalente.

Answer 2 — user-decision, user, 2026-12-31T09:50:25.822Z:

> AGENTS.md limita a dos las correcciones locales. ¿Autorizas una tercera corrección acotada para adaptar la prueba de permiso de revisión del paquete Codex al nuevo contrato de --compare y repetir las validaciones? → Autorizar la tercera corrección local: la prueba de permiso no identifica su tipo y se rechaza antes de comprobar Stop. Mantener intactas las aserciones y repetir la batería.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.config-before-write.test.js`, `scripts/ospec.js`, `scripts/ospec.lifecycle.test.js`, `scripts/ospec.output.test.js`, `scripts/ospec.test.js`, `skills/idd/SKILL.md`, `skills/idd/references/approvals.md`
<!-- ospec:plan:end -->

La integración también actualiza el recuento de pruebas de Bun, la referencia de contexto, las huellas de OpenCode y el ejemplo de consentimiento en la guía de delegación.

## Decisions

<!-- ospec:decisions:start -->
- Validar en el CLI por pregunta y reutilizar las opciones y sus motivos en chat, next y auto. La evidencia declarada no demuestra por sí sola la veracidad técnica.
<!-- ospec:decisions:end -->

Se exigen tres o cuatro enfoques técnicos, o dos si se justifica por qué no cabe otra vía. La prueba de E1.152 rechaza cambiar de recomendación sin nuevas observaciones. Se mantuvieron las aserciones del paquete de Codex al clasificar el permiso de revisión. La medición de contexto bajó 35 bytes y se regeneraron las huellas de OpenCode para las dependencias del motor IDD.

Prior decision (memory): Opción 5 para E1.152 y prioridad del harness de decisiones -> idd/archive/2026-12-31-opencode-event-parity/change.md: current

## Evidence

`run-37` pasó las 298 pruebas de compatibilidad. Los cambios antiguos conservan las respuestas y solo se renuevan las propuestas pendientes sin comparación. En `run-38`, `node scripts/check.js` registró 6023 pruebas superadas, 0 fallos y 11 omitidas. El contrato y sus pruebas quedaron vinculados a esa ejecución en `ev-6`.

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-31T09:44:41.159Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-31T09:46:15.328Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-31T09:49:31.371Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-31T09:51:15.119Z)
- ev-5: check-run for checks-pass (2026-12-31T09:53:58.150Z)
- ev-6: contract-spec-and-test for contract-spec-and-test (2026-12-31T09:53:58.150Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-31T09:53:58.150Z)
- ev-8: living-doc-current for living-doc (2026-12-31T09:55:05.849Z)
<!-- ospec:evidence:end -->
