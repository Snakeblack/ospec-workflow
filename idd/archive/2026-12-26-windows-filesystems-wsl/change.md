# windows-filesystems-wsl

## Intent and acceptance

Verificar NTFS, ReFS y WSL2 en GitHub Actions cada semana y bajo demanda

Acceptance: Fuera de las PR, un workflow de solo lectura guarda por entorno la versión, volumen y resultados. Comprueba directorios y volúmenes distintos, propiedad y liberación bajo contención y lectores de paradas y transcripciones completas. Verifica virtualización anidada, distribución v2 y ejecución con PATH mixto en ambos órdenes y solo Windows, rutas con espacios y testigos sin proveedores. Falla si hay omisiones, duplicados, fallos o falta de entorno, distinguiendo cada motivo. Las pruebas locales no acreditan cobertura nativa. E1.212 sigue abierta y E1.85 es la siguiente.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-26T10:17:46.321Z):

> E1.212 windows-filesystems-wsl. E1.210 y E1.211 entregadas. Implementa el workflow semanal y bajo demanda en GitHub Actions con informes y pruebas para los tres entornos nativos. Evita permisos de escritura, mantén los controles ante omisiones, no ocultes falta de entorno y diferencia WSL2 real de la simulación. Reutiliza y comprueba la capacidad de runners alojados disponibles sin aprovisionar servicios externos ni tocar máquinas del usuario. Mantén la ficha abierta hasta contar con registros nativos. No actualices el plugin local ni su marketplace. La sesión principal disparará workflow_dispatch tras el merge. Implementa íntegramente esa ficha de docs/roadmaps/harness-evolution.md, incluidos pruebas y documentación. Preserva los controles existentes, evita inferencia y credenciales de proveedores en pruebas, respeta AGENTS.md. Mantén el cambio revisable, objetivo máximo 370 líneas sin generados para dejar margen a la versión. La sesión principal gestiona la PR, comprobaciones remotas y entrega. No publiques ni manipules la rama release. Actualiza el avance real de la ficha, conserva E1.85 como siguiente, sin atribuir pruebas nativas pendientes. Si la sonda de Linux falla, la sesión principal del cambio hace ospec check con permisos del host y un TMPDIR privado creado por mktemp -d en /var/tmp sin .git. Usa el CLI local bin/ospec si se renueva la caché del plugin.

Answer 1 — open-facts, delegated, run auto-20261226-101609, 2026-12-26T10:17:59.121Z:

> ¿Qué distribución usar si el runner aloja WSL2 sin una distribución Linux registrada? → Preparar Ubuntu 24.04 en la VM efímera con wsl --install: permite ensayar en la imagen alojada sin servicios adicionales y comprobar la versión antes de las pruebas.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/windows-filesystems-wsl.yml`, `CONTRIBUTING.md`, `docs/roadmaps/harness-evolution.md`, `scripts/ci/windows-filesystems-wsl.js`, `scripts/ci/windows-filesystems-wsl.test.js`, `scripts/ci/windows-native.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener un inventario obligatorio de entornos y casos independiente de los resultados. Publicar resumen y artefacto con los diagnósticos aun si falta un requisito, sin acreditar un entorno por simulación o por sustitución de volumen.
- Usar solo la VM hospedada windows-2025. Buscar primero volúmenes existentes y comprobar con Get-Volume la ruta y el identificador real. Acreditar la virtualización anidada con un arranque del kernel WSL2 antes de los casos, además de wsl --list --verbose. Usar ejecutables testigo locales sin invocar proveedores.
- Ejecutar los tres entornos en una sola VM para comparar identificadores de volumen. Si falta ReFS, crear y formatear únicamente una partición nueva en un VHDX temporal de esa VM. Comprobar la interop de WSL con un control positivo del testigo Windows antes de medir las peticiones.
- Ejecutar en cada volumen las cuatro pruebas de escritura y renombrado de E1.210 con temporales en el directorio comprobado. Añadir lectores y escritores en competencia. Comparar el ejecutable observado en WSL con la ruta nativa y comprobar el testigo de interop antes y después de cada petición.
<!-- ospec:decisions:end -->

Prior decision (memory): E1.210 conserva platform.json por trabajo -> .github/workflows/validate-harness.yml: current
Prior decision (memory): sigue E1.85 -> docs/roadmaps/harness-evolution.md: current

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-26T10:31:28.852Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-26T10:32:01.063Z)
- ev-3: living-doc-current for living-doc (2026-12-26T10:32:34.138Z)
<!-- ospec:evidence:end -->
