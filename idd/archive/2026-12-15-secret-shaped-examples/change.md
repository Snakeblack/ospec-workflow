# secret-shaped-examples

## Intent and acceptance

Los ficheros del repositorio que lee una sesión automática ya no disparan el guard de secretos

Acceptance: node --test scripts/repo-secret-scan.test.js pasa: ningún fichero versionado hace que scanFileForSecrets encuentre algo, salvo los archivos de IDD y OpenSpec y tres entradas de prueba con nombre; los tests del escaneo y del guard siguen probando los mismos valores

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T07:05:35.471Z):

> resuelve fricciones y defectos del harness en modo auto
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/pretooluse_test.go`, `internal/hooks/secretscan_test.go`, `scripts/evals/safe-export.test.js`, `scripts/hooks/lib/secret-scan.test.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/repo-secret-scan.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Los tests forman sus ejemplos con forma de secreto a partir de trozos: el fichero en disco no dispara el escaneo y el valor en ejecución no cambia.
- El test de regresión recorre git ls-files con scanFileForSecrets; excluye por prefijo idd/archive/ y openspec/changes/archive/, y por nombre exacto tres entradas de prueba, para que cualquier fichero nuevo con un ejemplo así falle.
- Cada ejemplo se parte justo después del nombre de la clave, no tras la comilla, porque en un literal entre comillas invertidas el escaneo sigue leyendo el valor; un token de Slack se parte antes de su guion, un JWT antes de su primer punto y una cabecera de clave privada tras «-----BEGIN ».
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T07:11:00.535Z)
- ev-2: check-run for checks-pass (2026-12-15T07:13:37.173Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T07:13:37.173Z)
- ev-4: frozen-review for trust-review (2026-12-15T07:16:30.077Z, subagent-stop)
- ev-5: living-doc-current for living-doc (2026-12-15T07:16:36.722Z)
<!-- ospec:evidence:end -->
