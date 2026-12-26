# marketplace-artifact-verification

## Intent and acceptance

Verificar el mismo paquete de Marketplace en Linux, Windows y macOS antes de publicar

Acceptance: Cada sistema acredita la misma huella y commit tras instalar ambos plugins, probar CLI y hooks, actualizar desde el paquete publicado y desinstalar. La PR ensaya la paridad del árbol sin publicar. Una alteración, un informe ausente o un fallo de instalación impiden publicar. Solo publicación tiene escritura y conserva las dos comprobaciones del commit.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T09:29:37.157Z):

> E1.211 marketplace-artifact-verification. E1.210 ya entregada y validada en las PR #726 y #727. Construye una vez los catálogos y verifica el mismo artefacto con su SHA-256 y su commit en los tres sistemas antes de publicar, con permisos de escritura exclusivos de publicación y ensayos negativos sin tocar release. Usa como base de actualización el paquete previamente publicado, verifica los pasos del ciclo de instalación y la paridad de archivos y modos ejecutables. Incluye una vía de ensayo por PR sin publicación para validar el candidato antes de entregar. Implementa íntegramente esa ficha de docs/roadmaps/harness-evolution.md, incluidos pruebas y documentación. Preserva los controles existentes, evita inferencia y credenciales de proveedores en pruebas, respeta AGENTS.md. Mantén el cambio revisable, objetivo máximo 370 líneas sin generados para dejar margen a la versión. La sesión principal gestiona la PR, comprobaciones remotas y entrega. No publiques ni manipules la rama release. Actualiza el avance real de la ficha, conserva E1.85 como siguiente, sin atribuir pruebas nativas pendientes. Si la sonda de Linux falla, la sesión principal del cambio hace ospec check con permisos del host y un TMPDIR privado creado por mktemp -d en /var/tmp sin .git. Usa el CLI local bin/ospec si se renueva la caché del plugin.

Answer 1 — open-facts, delegated, run auto-20261226-092827, 2026-12-26T09:29:48.482Z:

> ¿Qué PR deben ensayar la actualización contra el paquete publicado? → Las que cambian la versión de package.json: cubren cada candidato de entrega y evitan simular una actualización en PR sin versión nueva.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/publish-marketplace.yml`, `CONTRIBUTING.md`, `docs/roadmaps/harness-evolution.md`, `scripts/ci/marketplace-artifact.js`, `scripts/ci/marketplace-artifact.test.js`, `scripts/configure/codex-marketplace-smoke.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Transportar el candidato en un tar con su SHA-256 y commit. Fijar también una copia de solo lectura del paquete publicado para que los tres sistemas partan de la misma versión. Comparar el árbol Git preparado para publicar con los archivos y modos verificados antes de habilitar la escritura.
- Separar la preparación del árbol y su envío. La PR ensaya el mismo control de informes y del árbol Git. Solo el trabajo de envío recibe escritura y usa el commit preparado, sin ejecutar el código del repositorio.
- Contrastar inventario y configuración tras desinstalar. En hogares temporales retirar únicamente las copias que Claude ya marcó como huérfanas y aislar los datos del runtime de Codex fuera de la instalación.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-26T09:45:41.152Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-26T09:45:41.152Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-26T09:46:19.258Z)
- ev-4: living-doc-current for living-doc (2026-12-26T09:46:37.802Z)
<!-- ospec:evidence:end -->
