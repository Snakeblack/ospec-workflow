# explorer-full-brief

## Intent and acceptance

Distinguir las peticiones que necesitan el contenido de una URL antes de delegar la lectura

Acceptance: Con delegation auto, next indica en texto y JSON que la sesión principal lee si necesita el contenido de una URL o el contexto previo. Una URL usada solo como dato no impide delegar la petición literal. Se conserva --request y se aplica la regla de ambigüedad si falta información esencial. Pruebas independientes, contrato, documentación y roadmap actualizados.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-22T02:44:51.437Z):

> Implementa E1.168 explorer-full-brief, comprobando el caso de URL y el contexto de la conversación según ADR 0020. Sigue y actualiza docs/roadmaps/harness-evolution.md, incluye pruebas y documentación. Solo este cambio IDD. Sin publicación ni actualización del plugin, se hará al final del lote.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `handbook/agentes/catalogo.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/configure/idd-protocol.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/ospec.output.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Aplicar el criterio de autonomía del ADR 0020 en delegation.how. La sesión principal lee si necesita consultar la página o la conversación. Una URL que solo se copia como dato permite delegar. Se mantiene la petición literal sin adjuntar historial ni páginas y el CLI sigue sin acceder a la red.
<!-- ospec:decisions:end -->

Prior decision (memory): conforms ADR 0004, conforms ADR 0010, conforms ADR 0011 -> idd/archive/2026-10-11-knowledge-memory-loop/state.yaml: current

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-22T02:51:05.143Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-22T02:51:05.143Z)
- ev-3: living-doc-current for living-doc (2026-12-22T02:51:14.213Z)
<!-- ospec:evidence:end -->
