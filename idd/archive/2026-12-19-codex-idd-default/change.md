# codex-idd-default

## Intent and acceptance

Distribuir únicamente IDD de forma predeterminada en el marketplace de Codex

Acceptance: El paquete base y setup:codex predeterminado o con --no-sdd instalan únicamente el flujo IDD. Sin skills, comandos, agentes, guías, enrutamiento ni anuncio SDD. Repetir y actualizar no añade SDD ni duplica IDD. La opción nativa explícita de SDD sigue disponible. Ninguna selección explícita previa se pierde en silencio. Configuraciones y archivos del usuario se preservan.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T16:01:35.352Z):

> pero yo no queria que tenga sdd, seria un plugin aparte o algo asi, o como un extra, pero no quiero sdd por defecto, unicamente idd
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/codex/README.md`, `docs/plugin-installation.md`, `scripts/configure/codex-marketplace-install.js`, `scripts/configure/codex-marketplace-smoke.js`, `scripts/configure/codex-marketplace.js`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-migration.js`, `scripts/configure/codex-plugin-runtime.js`, `scripts/configure/codex-plugin-runtime.test.js`, `scripts/configure/install-codex.js`, `scripts/configure/install-codex.test.js`, `scripts/configure/installer-adapter.js`, `scripts/hooks/lib/idd-session.js`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/pre-compact.js`, `scripts/hooks/session-start.js`, `scripts/hooks/stop.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Generar con withSdd false y entregar un router y metadatos de Codex solo IDD. No registrar comandos, fases, guías, agentes ni orquestador SDD. Evitar cargar lanzadores específicos SDD innecesarios, conservar las librerías comunes que necesitan IDD y los hooks. Mantener el extra existente solo por petición expresa en instalación nativa, sin mezclarlo ni copiarlo con el plugin activo. No tocar Claude ni otros targets.
- Corregir también la detección de paquetes antiguos mixtos y la ruta --no-sdd. No retirar automáticamente una instalación nativa que eligió SDD sin indicar antes la alternativa explícita de migración a IDD con --no-sdd. Respaldar y retirar solo componentes verificados, sin cambiar el contenido personal. Probar perfiles limpios y configurados, reinstalación, actualización y ausencia de SDD en SessionStart y skills.
- Limitar en origen los hooks de sesión del marketplace IDD mediante una marca interna de su proceso. Usar el runtime Node del paquete para los tres eventos, conservar avisos de seguridad, Git e IDD y omitir registro, configuración, fases y resúmenes de OpenSpec. Mantener intactos los demás canales.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T16:07:30.238Z)
- ev-2: check-run for checks-pass (2026-12-19T16:48:32.198Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T16:48:32.198Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-19T16:52:00.903Z)
- ev-5: check-run for checks-pass (2026-12-19T19:37:13.373Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-19T19:37:13.373Z)
- ev-7: frozen-review for trust-review (2026-12-19T19:52:49.412Z, relayed)
- ev-8: frozen-review for trust-review (2026-12-19T19:54:33.821Z, relayed)
- ev-9: migration-test for migration-compat-and-test (2026-12-19T19:55:49.524Z)
- ev-10: check-run for checks-pass (2026-12-19T19:57:58.248Z)
- ev-11: adr-impact-declaration for adr-impact-declaration (2026-12-19T19:57:58.248Z)
- ev-12: living-doc-current for living-doc (2026-12-19T19:58:07.662Z)
<!-- ospec:evidence:end -->
