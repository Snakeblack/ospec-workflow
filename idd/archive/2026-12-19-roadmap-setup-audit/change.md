# roadmap-setup-audit

## Intent and acceptance

Auditar el harness práctica por práctica frente a «Rethinking Claude Code best practices» y llevar el resultado al roadmap como bloque F, con una ficha detallada por ítem y un análisis fechado con la evidencia

Acceptance: docs/analysis/2026-12-19-auditoria-harness-setup.md recoge el veredicto y la evidencia de cada hallazgo; docs/roadmaps/harness-evolution.md tiene el bloque F con una ficha por ítem (origen, problema, garantía, alcance, targets, hechos abiertos, hecho cuando y dependencias), sus filas en la tabla de estado, su sitio en el orden y las fichas ampliadas; node scripts/check.js pasa

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T10:54:00.508Z):

> haz una auditoria del harness y actualiza el roadmap, siguiendo buenas practicas de harness https://claude.dev/blog/rethinking-claude-code-best-practices/ quiero que seas detallado en este bloque que haremos en el roadmap

Answer 1 — open-facts, user-dialog, 2026-12-19T10:58:29.929Z:

> ¿Dónde entra el bloque F en el orden ▶? → Cabeza partida: E1.173 a E1.176, lo que hoy falla abierto, van a la cabeza por delante de E1.161 y el resto detrás del bloque C; son arreglos cortos sobre garantías en las que se apoya cada cambio, y lo demás es capacidad nueva
> ¿Qué hallazgos de la auditoría entran como ítems? → Todos: 23 ítems nuevos, E1.173 a E1.195, y 8 fichas ampliadas, con los de gravedad baja al final; el roadmap es la única cola y nada queda solo en el análisis
> ¿Cómo entra la nube, es decir las sesiones en la nube y los Projects de Claude Code, donde hoy ospec se apaga en silencio? → Sonda y después producto: la sonda E1.184 entra en el orden y E1.185 detrás, con el alcance que fije la sonda; ya hubo una PR hecha desde la nube, la #385, y sin medir no se sabe qué carga allí
> ¿Cómo entran los hallazgos del propio repositorio: AGENTS.md casi todo procedimiento, el gate de Go sin evidencia, check.js que calla sin claude, sus sesiones en la nube y la publicación lanzable desde cualquier rama? → Ítem propio más E1.28: E1.195 repo-own-setup al final del bloque, y lo de GitHub (publicación, rama release y entornos) como ampliación de E1.28; separa lo que se arregla con un cambio de lo que espera a E1.30
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/analysis/2026-12-19-auditoria-harness-setup.md`, `docs/roadmaps/harness-evolution.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La evidencia va en un análisis fechado nuevo, como en los bloques anteriores; el del 2026-12-18 no se reescribe
- Numeración desde E1.173: E1.172 es el último ítem del roadmap
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-19T11:12:32.744Z)
- ev-2: living-doc-current for living-doc (2026-12-19T11:12:32.834Z)
<!-- ospec:evidence:end -->
