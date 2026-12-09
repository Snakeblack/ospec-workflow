# counterproof-ci-paths

## Intent and acceptance

Un workflow de CI en el diff hace correr la contraprueba de un arreglo que solo toca tests y documentación, y repro-test se rechaza sin rojo posible

Acceptance: Un diff de tests, documentación y un workflow de CI ya no rechaza repro-test por una contraprueba que no puede dar rojo, o el rechazo explica que el único producto del diff es CI; el aviso del rojo no concluyente no atribuye el fallo de la base solo a lo que le falta al worktree; con tests

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-09T00:42:04.452Z):

> continua (siguiente ítem del roadmap: E1.127 counterproof-ci-paths, issue #592)

Answer 1 — open-facts, user, 2026-12-09T00:43:27.742Z:

> las recomendadas: 1) (a) CI cuenta como no producto y la contraprueba se salta como con la documentación; 2) .github/workflows/**, .github/actions/**, .github/dependabot.yml|yaml, .gitlab-ci.yml, .circleci/**, azure-pipelines.yml, bitbucket-pipelines.yml y Jenkinsfile; 3) el código dentro de .github/actions/<x>/ que classifyPath da como product sigue siendo producto, solo YAML y configuración cuentan como CI; 4) una ruta de CI declarada en impact o contracts.documents es producto, como E1.65; 5) se acepta que un test que lee un workflow se salte la contraprueba; 6) .gitignore, LICENSE, .editorconfig, ISSUE_TEMPLATE y CODEOWNERS se quedan como están; 7) PRODUCT_FREE_SKIP pasa a nombrar CI y la reapertura reconoce el texto viejo y el nuevo; 8) el aviso del rojo no concluyente añade que la base puede tener ya el fallo que el cambio arregla
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/evidencia.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-check.js`, `scripts/lib/idd-check.test.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/idd-workspace.test.js`, `scripts/ospec.counterproof.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La configuración de CI son .github/workflows/**, .github/actions/**, .github/dependabot.yml|yaml, .gitlab-ci.yml, .circleci/**, azure-pipelines.yml, bitbucket-pipelines.yml y Jenkinsfile, desde la raíz del repositorio; dentro de ellas cuenta como CI todo lo que classifyPath no da como código de producto (YAML, manifiestos, Dockerfile), y una ruta de CI que el proyecto declara en impact o en contracts.documents sigue siendo producto
- onlyTestsAndDocs pasa a llamarse changesNoProduct, porque también da por no producto la configuración de CI
- PRODUCT_FREE_SKIP nombra la configuración de CI y PRODUCT_FREE_SKIPS guarda también el texto anterior, para que la evidencia registrada con él se siga reabriendo
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-09T00:47:58.576Z)
- ev-2: check-run for checks-pass (2026-12-09T00:51:11.321Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-09T00:51:11.321Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-09T00:51:11.321Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-09T00:51:31.076Z)
- ev-6: check-run for checks-pass (2026-12-09T00:53:56.868Z)
- ev-7: contract-spec-and-test for contract-spec-and-test (2026-12-09T00:53:56.868Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-09T00:53:56.868Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-09T00:54:13.975Z)
- ev-10: living-doc-current for living-doc (2026-12-09T00:54:20.341Z)
<!-- ospec:evidence:end -->
