# claude-bin-warning

## Intent and acceptance

El E2E de claude plugin validate acepta solo el aviso de bin/ que da Claude Code 2.1.336, y el CI fija una versión actual

Acceptance: Con Claude Code 2.1.336 y con la versión fijada en el CI, el E2E 'the real claude CLI validates the generated claude plugin tree' pasa sobre el árbol de Claude con bin/ospec y bin/ospec.cmd; cualquier otro aviso o error de validate --strict lo sigue haciendo fallar

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-05T17:21:25.860Z):

> continua (issue #590: Claude Code 2.1.336 rechaza el plugin en plugin validate --strict porque bin/ tiene ficheros; el usuario eligió mantener bin/: el E2E valida con --json y acepta solo ese aviso, y se sube la versión fijada en el CI)

Answer 1 — open-facts, user, 2026-12-05T17:22:48.825Z:

> todas las recomendadas (1: aceptar el aviso por path 'bin' sin mirar el texto; 2: subir el CI a 2.1.337 tras verificarla en local; 3: las guías pasan a 'claude plugin validate' sin --strict con una nota sobre el aviso de bin/; 4: corregir en este cambio los README y el test de docs-lint)
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/validate-harness.yml`, `README.es.md`, `README.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/install/spec.md`, `scripts/configure/e2e.test.js`, `scripts/docs-lint.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Se mantiene bin/ en el plugin de Claude: Claude Code lo mete en el PATH de la sesión y de eso depende '! ospec router install'; el directorio de claude.ai no es un canal de ospec
- El E2E lee el informe de --strict --json y acepta los avisos con path 'bin' sin mirar su texto: el mensaje puede cambiar entre versiones de Claude Code; un error, aunque sea de bin, sigue fallando
- Un test exige que Validate Harness fije Claude Code 2.1.336 o posterior, para que el CI siga cubriendo la aceptación del aviso de bin/ (respuesta del usuario: opción 1, ante el bloqueo de repro-test por la contraprueba)
- docs-lint reconoce que un workflow ejecuta la validación de Claude cuando instala el CLI antes de check.js, cuyo E2E la corre
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-05T17:23:52.665Z)
- ev-2: check-run for checks-pass (2026-12-05T17:28:19.392Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-05T17:28:19.392Z)
- ev-4: repro-run-pair for repro-test (2026-12-05T17:30:33.649Z)
- ev-5: check-run for checks-pass (2026-12-05T17:33:06.718Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-05T17:33:06.718Z)
- ev-7: living-doc-current for living-doc (2026-12-05T17:33:06.833Z)
<!-- ospec:evidence:end -->
