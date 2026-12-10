# harness-audit

## Intent and acceptance

E4.19: análisis fechado que contrasta con el código cada hallazgo de /doctor prompt-audit, /claude-api prompt-audit y /claude-api harness-audit, y coloca en el roadmap los ítems que salen

Acceptance: docs/analysis/2026-12-10-harness-audit.md recoge cada auditoría (versión del host, alcance real), el veredicto de cada hallazgo con su evidencia fichero:línea, y los ítems nuevos; harness-evolution.md marca E4.19 hecho y coloca esos ítems en el orden

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-10T17:20:36.776Z):

> continua / Lo puedo hacer todo yo, pero dejame una guia y para que sirve / hecho, puedes ver las sesiones que estan abiertas de las que he hecho, o los documentos que hayan hecho

Answer 1 — open-facts, user, 2026-12-10T17:22:30.831Z:

> todas las recomendadas, ademas caveman lo quitaria, creo que no suma al harness
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `docs/analysis/2026-12-10-harness-audit.md`, `docs/roadmaps/harness-evolution.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Las salidas de las tres auditorías se extrajeron de sus sesiones a ~/ospec-audits/ (doctor-prompt.md, claude-api-prompt.md, claude-api-harness.md y harness-audit-2026-12-10.patch); corrieron en Claude Code 2.1.341 porque claude update está bloqueado en esta máquina
- Respuestas: el análisis resume cada hallazgo con veredicto y evidencia, sin copiar las salidas brutas (quedan en ~/ospec-audits); se contrastan todos los hallazgos, un defecto real entra como ítem aunque caiga fuera del alcance y el texto solo de SDD se descarta; este cambio solo corrige AGENTS.md si el contraste lo confirma, el resto va como ítem; se reinstala ~/.claude/rules/ospec-workflow.md desde el router y la falta de aviso del desfase cuenta como defecto; los defectos reales y el texto cargado siempre van detrás de E4.19 y delante de E1.117, lo de ospec auto dentro de E1.131 y el resto en su bloque por fila
- El usuario quitaría caveman (no suma al harness): el ítem de caveman-compress pasa a ser retirar las skills caveman y caveman-compress, colocado detrás de E4.19; no se retira en este cambio
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-10T17:33:02.225Z)
- ev-2: living-doc-current for living-doc (2026-12-10T17:33:02.310Z)
<!-- ospec:evidence:end -->
