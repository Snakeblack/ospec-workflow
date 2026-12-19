# codex-marketplace

## Intent and acceptance

Distribuir ospec-workflow para Codex en el marketplace compartido sin duplicar la instalación nativa

Acceptance: En pruebas locales de alta, actualización, migración y retirada, Codex descubre solo el paquete propio con IDD y SDD sin duplicados. Conserva AGENTS.md, overrides, enlaces y configuración ajena, respeta la confianza de los hooks y permite revisión aislada. Verificar los casos antes de subir nada.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T13:15:52.099Z):

> quiero que me evalues si existe alguna estrategia para que sea marketplace puro y que cubra todo lo que hoy no cubre, y que funcione bien. antes de subir nada debe probarse la idea es que funcione todo correctamente y que funcione a cualquiera, tanto si un usuario tenga un AGENTS.md y tenga otras configuraciones ya, como un usuario que no tenga nada y acaba de descargar codex. de acuerdo, continuemos con la resolución

Answer 1 — open-facts, user, 2026-12-19T13:18:11.814Z:

> ¿Cómo dar soporte a usuarios sin Node en PATH? → Empaquetar el runtime por plataforma: permite arrancar sin instalar Node y sin descargas al ejecutar, a costa del tamaño y mantenimiento de binarios
> ¿Qué hacer al encontrar una instalación nativa previa junto al plugin? → Migración asistida con copia: retirar solo componentes de ospec cuya propiedad e integridad estén verificadas, conservar los modificados y señalar conflictos
> ¿Cómo tratar un SessionStart que estaba desactivado antes de actualizar? → Conservar la preferencia: avisar y explicar cómo reactivarlo y revisarlo en /hooks, sin conceder confianza
> ¿Cómo ejecutar los roles especializados que Codex no reconoce desde un plugin? → Usar procesos aislados de Codex: aprovechar los roles del paquete y bloquear revisiones sin aislamiento comprobado, con coste de arranque adicional
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/publish-marketplace.yml`, `README.es.md`, `README.md`, `docs/codex/README.md`, `docs/plugin-installation.md`, `scripts/check.js`, `scripts/ci/bundle-codex-node.sh`, `scripts/configure/codex-marketplace-install.js`, `scripts/configure/codex-marketplace-smoke.js`, `scripts/configure/codex-marketplace.js`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-migration.js`, `scripts/configure/codex-node.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.js`, `scripts/configure/codex-plugin-runtime.sh`, `scripts/configure/codex-plugin-runtime.test.js`, `scripts/configure/install-codex.js`, `scripts/configure/install-codex.test.js`, `scripts/configure/installer-adapter.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Paquete de Codex en .agents/plugins/marketplace.json junto al catálogo Claude en release, sin mod. Usar generación Codex con SDD y separar guías internas de comandos. Inyectar solo el router en SessionStart respetando instrucciones personales, sin tocar AGENTS.md. Resolver rutas desde el plugin y evitar residuos al cerrar fuera de proyectos. Ensayos previos y ejemplos en /tmp/ospec-accept.565HV9CX/RESULTADOS.md y scripts de ese laboratorio.
- Runtime Node por plataforma autocontenido, empaquetado con licencia y comprobación de integridad en build, sin descargas al ejecutar ni blobs superiores al límite de GitHub. Agentes del paquete mediante codex exec con sandbox efectivo de solo lectura y sin aprobaciones en revisores, evitar recursión y no confiar hooks automáticamente.
- setup:codex global prefiere marketplace de release y no instala copias nativas si el plugin ya está activo. Mantener instalación de repositorio y opción nativa explícita compatible. Migración asistida con copia, propiedad e integridad comprobadas, sin borrar archivos ajenos ni sobreescribir configuraciones, conservar hooks desactivados y reparar mod exclusivo de Claude. Pruebas reales locales aisladas, sin publicar, sin tocar la cuenta real. El cambio completa codex-setup-warnings.
- Las distribuciones Unix se comprimen en la compilación, se comprueba su digest antes de ejecutar el intérprete local y se mantiene el binario de Windows bajo el límite de fichero. La distribución incluye la licencia de Node. En local se puede validar con --local-runtime.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: adr-impact-declaration for adr-impact-declaration (2026-12-19T14:39:51.325Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-19T14:44:05.794Z)
- ev-3: check-run for checks-pass (2026-12-19T14:44:05.794Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-19T15:08:09.177Z)
- ev-5: check-run for checks-pass (2026-12-19T15:10:28.349Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-19T15:10:28.349Z)
- ev-7: frozen-review for trust-review (2026-12-19T15:23:08.586Z, subagent-stop)
- ev-8: check-run for checks-pass (2026-12-19T15:25:26.629Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-19T15:25:26.629Z)
- ev-10: migration-test for migration-compat-and-test (2026-12-19T15:26:13.862Z)
- ev-11: living-doc-current for living-doc (2026-12-19T15:26:34.347Z)
<!-- ospec:evidence:end -->
