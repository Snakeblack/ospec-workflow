# caveman-retire

## Intent and acceptance

Retirar las skills caveman y caveman-compress de todas las builds y targets, con sus menciones, sus tests de Python y su entrada en NOTICE

Acceptance: Ninguna build ni target instala caveman ni caveman-compress, NOTICE no nombra Caveman y node scripts/check.js pasa sin la fase de Python

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-11T07:50:17.071Z):

> continua (E1.135 caveman-retire: retirar skills/caveman y skills/caveman-compress; quitar sus menciones de los README, del handbook, de los specs y del paquete --with-extras; quitar sus tests de Python de scripts/check.js; quitar la entrada de Caveman de NOTICE; quitar caveman-compress de E1.99; targets: los 7; hecho cuando ninguna build ni target instala ninguna de las dos skills, NOTICE no nombra Caveman y node scripts/check.js pasa sin la fase de Python)

Answer 1 — open-facts, user, 2026-12-11T07:54:35.576Z:

> vamos con las recomendadas: 1) las reglas de los modos commit y review se van con la skill; 2a) una línea en el CHANGELOG avisa de que las instalaciones locales de opencode y github-copilot conservan skills/caveman* y hay que borrarlas a mano; 2b) sin major, patch según AGENTS.md; 3) NOTICE, README, README.es y handbook/legal/license.md en singular, branch-pr sustituye a caveman en los escenarios 7.1 y 7.2, installer-adapter.js usa issue-creation, judgment-day, stack-webmcp… como ejemplo, y en E1.99 se quita Caveman también de la Medida y del Hecho cuando
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `CHANGELOG.md`, `NOTICE`, `README.es.md`, `README.md`, `agents/sdd-orchestrator.agent.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `handbook/agentes/catalogo.md`, `handbook/empezar/instalacion.md`, `handbook/legal/license.md`, `openspec/specs/generator/spec.md`, `openspec/specs/skills/spec.md`, `scripts/check.js`, `scripts/check.test.js`, `scripts/configure/installer-adapter.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/skill-extras.js`, `scripts/lib/skill-extras.test.js`, `skills/caveman-compress/README.md`, `skills/caveman-compress/SECURITY.md`, `skills/caveman-compress/SKILL.md`, `skills/caveman-compress/scripts/__init__.py`, `skills/caveman-compress/scripts/__main__.py`, `skills/caveman-compress/scripts/benchmark.py`, `skills/caveman-compress/scripts/cli.py`, `skills/caveman-compress/scripts/compress.py`, `skills/caveman-compress/scripts/detect.py`, `skills/caveman-compress/scripts/test_caveman.py`, `skills/caveman-compress/scripts/validate.py`, `skills/caveman/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- findPython sale de scripts/check.js con la fase de Python, porque solo la servía
- runStep de scripts/check.js pierde las opciones command y cwd, que solo servían a la fase de Python, y vuelve a lanzar Node desde la raíz
- La entrada del CHANGELOG va en ### Removed con la línea de ospec record changelog, para que ospec close no la repita en ### Added y la versión salga como patch
- skill-extras.test.js comprueba en los 7 targets, con extras y SDD, que ninguna build trae skills/caveman ni skills/caveman-compress
- El orquestador SDD pierde entera la sección Communication Skill Routing, que solo enrutaba caveman
- Los techos de contexto de scripts/fixtures/context-baseline.json bajan con --update a 33 skills instaladas, 27 listadas y 4478 B de listado en los 7 targets
- El escenario 7.2 de la spec de skills usa una descripción al estilo de branch-pr sin punto final, porque extractTriggers conserva el punto del último trigger; el escenario anterior prometía cortar en el punto y el código no lo hace
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-11T08:03:28.728Z)
- ev-2: check-run for checks-pass (2026-12-11T08:05:42.544Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-11T08:05:42.544Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-11T08:06:28.676Z)
- ev-5: check-run for checks-pass (2026-12-11T08:09:43.132Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-11T08:09:43.132Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-11T08:10:03.798Z)
- ev-8: living-doc-current for living-doc (2026-12-11T08:10:09.463Z)
<!-- ospec:evidence:end -->
