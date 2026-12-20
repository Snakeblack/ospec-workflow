# idd-explorer-context

## Intent and acceptance

Evitar que el explorador pierda la propuesta elegida o el fallo de CI al recibir una respuesta breve (F16 y F30)

Acceptance: Una confirmación vinculada a una propuesta o a un fallo identificable conserva su referente sin volver a plantear decisiones resueltas. Las peticiones autónomas siguen llegando literales y el registro conserva las palabras del usuario.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T15:06:51.644Z):

> continua

Answer 1 — open-facts, user, 2026-12-20T15:37:05.922Z:

> ¿Cómo tratar una respuesta que depende de una propuesta o un fallo anterior? → Leer en la sesión principal: Omitir el explorador en esos casos y mantener el contexto dentro de la sesión.

Answer 2 — adr-amend-or-contradict, user, 2026-12-20T15:38:30.505Z:

> si
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/architecture/README.md`, `docs/architecture/component-map.yaml`, `docs/architecture/decisions/0020-exploracion-con-contexto-previo.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/ospec.output.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La sesión principal comprueba antes del lanzamiento si la petición depende del contexto anterior y, en tal caso, hace la lectura sin delegar. Se conserva la petición literal.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T15:39:39.057Z)
- ev-2: check-run for checks-pass (2026-12-20T15:42:40.192Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T15:42:40.192Z)
- ev-4: living-doc-current for living-doc (2026-12-20T15:42:40.347Z)
<!-- ospec:evidence:end -->
