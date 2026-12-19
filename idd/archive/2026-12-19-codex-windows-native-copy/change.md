# codex-windows-native-copy

## Intent and acceptance

Evitar el cierre de Node al regenerar Codex sobre un destino de Windows con caracteres no ASCII

Acceptance: La segunda generación conserva archivos ajenos, publica el destino y limpia los temporales en rutas con ñ. Reproducir el fallo real en Windows con Node 22.24.0 bajo Wine y verificar con el mismo binario. Mantener el bloqueo, la publicación atómica, los errores de copia y la compatibilidad con los demás sistemas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T21:20:21.484Z):

> antes de subir nada debe probarse la idea es que funcione todo correctamente y que funcione a cualquiera, tanto si un usuario tenga un AGENTS.md y tenga otras configuraciones ya, como un usuario que no tenga nada y acaba de descargar codex
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `openspec/specs/install/spec.md`, `scripts/configure/cli.js`, `scripts/configure/cli.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener fs.cpSync recursivo con filtro que admite todos los archivos en Windows para evitar la ruta nativa defectuosa de Node 22. Reproducción mínima y binario en /var/tmp/ospec-chain.eh2EUVh9, ejecutar bash /var/tmp/ospec-chain.eh2EUVh9/wine224.sh . --test --test-name-pattern=... scripts/configure/cli.test.js en el worktree para la regresión.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T21:21:26.339Z)
- ev-2: check-run for checks-pass (2026-12-19T21:24:13.070Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-19T21:24:13.070Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-19T21:24:13.070Z)
- ev-5: living-doc-current for living-doc (2026-12-19T21:24:27.135Z)
<!-- ospec:evidence:end -->
