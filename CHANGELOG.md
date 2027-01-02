# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Probar en CI la instalación y la carga real de ospec en OpenCode 2 para Linux y Windows (opencode-windows-e2e)

### Changed
- Actualizar Vite y Rolldown en web-doc (web-doc-vite-rolldown)
- Actualizar solo web-doc/pnpm-lock.yaml para corregir 48 avisos de seguridad (web-doc-deps)
- Acotar la excepción de domutils y documentar los avisos pendientes (web-doc-domutils)
- Separar el arranque en frío de PowerShell en scripts/configure/codex-plugin-runtime.test.js (stabilize-windows-powershell-probe)

## [2.248.0] - 2026-12-31

### Added
- IDD exige comparar alternativas técnicas antes de presentarlas o elegirlas en automático. Cada propuesta incluye criterios comunes, costes, fuentes, observaciones y límites. Cambiar la recomendación exige explicar el cambio y aportar una observación nueva (idd-decision-quality).
- Al registrar opciones, usa `--compare` por pregunta. Para dos alternativas técnicas debes explicar por qué no cabe otra vía. Las preferencias simples y los permisos tienen un formato breve. Las preguntas antiguas pendientes se actualizan antes de delegar su respuesta.

**Verificación directa**: `node scripts/check.js` (6023 tests pasando, 0 fallos y 11 omitidos). Comprobación en un repositorio temporal con la decisión de recuperación de subagentes de E1.152.

## [2.247.0] - 2026-12-31

### Added
- OpenCode 2 actualiza los cambios abiertos al reanudar, guarda los resúmenes antes de compactar y usa los hooks de Node en espacios federados (opencode-event-parity).
- El plugin espera una confirmación del trabajo del subagente antes de emitir un recibo y comprueba el estado del cambio antes de aplicar el resultado. Si falta la confirmación, avisa y consulta los trabajos cuando el host lo permite.

**Verificación directa**: `node scripts/check.js` (6022 tests pasando, 0 fallos y 11 omitidos). Revisión de confianza aprobada tras validar las correcciones. Pruebas en Linux con CLI 2.5.1 y 2.7.0 y respuestas locales simuladas.

## [2.246.0] - 2026-12-31

### Added
- En OpenCode, `ospec router install|off|remove|status --target opencode` gestiona el bloque global de `AGENTS.md`. La preferencia de desactivación se conserva al reinstalar (opencode-uninstall-router).
- Desde el repositorio, `npm run uninstall:opencode` verifica el manifiesto con un recibo externo y conserva las ediciones del usuario. La actualización desde instalaciones sin huellas guarda una copia privada y avisa sobre los MCP que requieren revisión manual.
- El instalador explica cómo recargar el servicio de OpenCode 2.

**Verificación directa**: `node scripts/check.js` (6014 tests pasando, 0 fallos y 11 omitidos). Revisión de confianza y corrección aprobadas. Instalación, actualización y desinstalación en perfiles aislados en Linux.

## [2.245.0] - 2026-12-31

### Added
- En OpenCode 2.3 y posteriores, el orquestador de SDD pide en paralelo las revisiones independientes y espera todos sus resultados antes de consolidar los hallazgos (opencode-background-subagents).
- El contador de turnos y el aviso de continuación esperan a que la sesión principal confirme que no quedan subagentes trabajando. Sin una señal fiable, incluso tras un error o una interrupción, se omiten ambos.

**Verificación directa**: `node scripts/check.js` (6008 tests pasando, 0 fallos y 11 omitidos). Revisión de confianza y corrección aprobadas. Pruebas en Linux con OpenCode 2.5.1 y 2.7.0 y respuestas locales simuladas.

## [2.244.0] - 2026-12-31

### Added
- `ospec doctor --target opencode` comprueba la versión de la CLI y cada copia del plugin. Verifica que el guard deniegue y registre una petición ficticia en un perfil temporal aislado (opencode-doctor).
- El diagnóstico avisa de conflictos entre skills, identifica rutas inaccesibles y explica cómo afectan las variables de la terminal al servicio de fondo. En Linux y macOS, las sondas nativas usan `process.execve` y requieren una versión de Node que incluya esa función.

**Verificación directa**: `node scripts/check.js` (6001 tests pasando, 0 fallos y 11 omitidos). Revisión de confianza aprobada. Pruebas sin red con OpenCode 2.5.1 en Linux, con binario nativo y con el respaldo de Node.

## [2.243.16] - 2026-12-30

### Fixed
- En Windows, `ospec auto` localiza el ejecutable nativo de OpenCode 2 instalado por npm sin ejecutar `opencode.cmd`. Comprueba la ruta y la identidad del archivo tanto en instalaciones directas como en las de npm (opencode-auto-windows).
- El modo automático usa la misma resolución de configuración que el instalador y comprueba las copias del plugin de usuario, del proyecto y del directorio personalizado. En Windows da prioridad al intérprete de Node externo al proyecto al comprobar y ejecutar los hooks.
- La prueba de permisos comprueba la ruta exacta de Node en las sesiones de Windows (opencode-windows-session-path).

**Verificación directa**: `node scripts/check.js` (5993 tests pasando, 0 fallos y 11 omitidos). Superadas la revisión de confianza, la validación de correcciones y las pruebas de compatibilidad de sesiones.

## [2.243.15] - 2026-12-30

### Fixed
- Al actualizar OpenCode en un proyecto o en el perfil global se conservan el BOM, los comentarios de JSONC y los saltos de línea CRLF. Los archivos que cambian se guardan de forma atómica tras crear una copia fechada en `~/.cache/ospec-workflow/` (opencode-config-safe-write).
- Se conservan los servidores MCP del usuario y se avisa si coincide el nombre. Para actualizar o retirar los del plugin se verifica su huella. La migración de MarkItDown de a4 a a7 se limita a la definición global V1 original.

**Verificación directa**: `node scripts/check.js` (5990 tests pasando, 0 fallos y 11 omitidos). Superadas las pruebas de migración, interrupción de escritura y reinstalación con configuración aislada.

## [2.243.14] - 2026-12-30

### Fixed
- OpenCode ejecuta los cuatro hooks locales con Node cuando falta un binario vigente, tanto en el proyecto como en la instalación global. Conserva los límites de tiempo y salida y bloquea la acción si falla la comprobación previa (opencode-hook-fallback).
- El plugin y el modo automático verifican la huella del binario con un registro externo al proyecto. El diagnóstico revisa también las copias duplicadas y enlazadas. Tras mover una instalación nativa o perder el registro, hay que reinstalar desde una fuente de confianza.
- La instalación global conserva una copia de un `models.yaml` ajeno antes de reemplazarlo. El empaquetado incluye los binarios ARM64 de Windows y Linux.
- El generador produce el mismo plugin con finales de línea LF o CRLF, también al instalar desde un checkout de Windows (opencode-plugin-lf).

**Verificación directa**: `node scripts/check.js` (5985 tests pasando, 0 fallos y 11 omitidos). Comprobaciones de arquitectura y revisión de confianza superadas. Pruebas aisladas en Linux con Node y Bun, con y sin binario.

## [2.243.13] - 2026-12-30

### Fixed
- El diagnóstico de Codex reconoce la instalación activa del marketplace y avisa si las comprobaciones de Engram quedan sin verificar (resiliencia-hooks-codex).
- En Windows, el diagnóstico y la instalación advierten de límites de tiempo ajustados y de la ruta del ejecutable desplazada en la configuración de Engram. La sesión puede continuar sin memoria cuando falla únicamente ese complemento opcional. Se conservan las guardas y los permisos.
- Las pruebas aíslan las exclusiones personales de Git, reconocen rutas de Windows en el simulador de Claude y ejecutan en serie las comprobaciones de permisos sensibles a la carga.

**Verificación directa**: `node scripts/check.js` (5917 tests pasando, 0 fallos y 68 omitidos). Superadas las siete comprobaciones de arquitectura y las pruebas de compatibilidad de informes de CI.

## [2.243.12] - 2026-12-30

### Fixed
- OpenCode limita cada hook a 4 segundos y 1 MiB de salida. Si el guard falla o devuelve una respuesta no vacía sin una decisión válida ni un aviso automático reconocido, la herramienta se bloquea. Si falla la censura, se retiene el resultado sensible (opencode-hook-timeout).
- En Windows se indica cómo instalar el ejecutable si falta. Los hooks siguen ejecutándose sin shell y sin abrir una consola.

**Verificación directa**: `node scripts/check.js` (5970 tests pasando, 0 fallos y 11 omitidos). Comprobaciones de arquitectura, revisión de confianza y validación de la corrección superadas. Pruebas aisladas de tiempo y salida en Node y Bun sobre Linux.

## [2.243.11] - 2026-12-30

### Changed
- Los cinco destinos de configure comparten una copia de los scripts de referencia para evitar que sus pruebas diverjan (shared-script-goldens).

### Fixed
- En OpenCode 2, cada agente carga solo las skills que necesita. El trabajador puede cargar IDD y el orquestador ejecuta el CLI para Foundation. Los revisores conservan solo lectura (opencode-agent-permissions-v2).
- La instalación global limita el acceso a las rutas físicas necesarias y protege el runtime frente a la edición. La instalación de proyecto usa sus propias skills. El validador rechaza los nombres antiguos de herramientas.

**Verificación directa**: `node scripts/check.js` (5963 tests pasando, 0 fallos y 11 omitidos). Pruebas de migración, revisión de confianza y validación de correcciones superadas. Prueba aislada con OpenCode 2.6.4 en Linux.

## [2.243.10] - 2026-12-30

### Changed
- La revisión y la verificación usan las mismas funciones para serializar JSON y calcular las huellas de sus registros. Conservan los identificadores y el formato anterior (lineage-canonical-json).

**Verificación directa**: `node scripts/check.js` (5960 tests pasando, 0 fallos y 11 omitidos). Comprobación del ciclo de revisión acotada del ADR 0007 superada.

## [2.243.9] - 2026-12-30

### Changed
- Los validadores de contratos comparten la conversión de rutas y la lectura de cabeceras UTF-8. Conservan los separadores de cada plataforma y los mensajes de diagnóstico (contract-checker-files).

**Verificación directa**: `node scripts/check.js` (5960 tests pasando, 0 fallos y 11 omitidos).

## [2.243.8] - 2026-12-30

### Changed
- El atlas y el alta de miembros usan el mismo lector de `federation.member.yaml`. El atlas conserva sus avisos sobre marcadores ausentes o inválidos y la lectura propia de `workspace.yaml` (shared-marker-reader).

**Verificación directa**: `node scripts/check.js` (5960 tests pasando, 0 fallos y 11 omitidos). Pasaron las 80 pruebas de federación, inventario K1 y escritura en el repositorio.

## [2.243.7] - 2026-12-30

### Changed
- Se retiran tres funciones privadas sin uso de la copia de archivos, la validación del paquete y la adaptación de comandos (unused-install-helpers).
- Los instaladores de Codex y Cursor consultan atributos y comparan archivos con las funciones del motor común. Cada uno conserva su resolución de rutas (shared-install-helpers).

**Verificación directa**: `node scripts/check.js` (5960 tests pasando, 0 fallos y 11 omitidos). Pruebas de compatibilidad del motor y de ambos instaladores superadas.

## [2.243.6] - 2026-12-29

### Fixed
- En `ospec auto --host codex`, el conductor comprueba si puede escribir en Git antes de iniciar, reanudar y cerrar el lote. El proceso aislado deja el cierre al conductor para que el archivo IDD conserve el árbol verificado (auto-codex-close).
- La instalación incluye este comportamiento sin cambios de permisos en `config.toml`. Las alertas, revisiones y decisiones pendientes siguen deteniendo el lote.

**Verificación directa**: `node scripts/check.js` (5960 tests pasando, 0 fallos y 11 omitidos). Contraprueba en la base y pruebas de reanudación, contexto y empaquetado superadas.

## [2.243.5] - 2026-12-29

### Changed
- `ospec check` y `ospec run` cuando cuenta como único check leen el árbol una vez antes de ejecutar y otra después. Ambas huellas de cada punto usan la misma lectura y conservan el formato anterior (pr8-check-fingerprints).

**Verificación directa**: `node scripts/check.js` (5955 tests pasando, 0 fallos y 11 omitidos). Pruebas de compatibilidad y cierre superadas.

## [2.243.4] - 2026-12-29

### Fixed
- En Windows nativo, los revisores y el explorador del plugin de Codex conservan el aislamiento de solo lectura al ignorar la configuración personal. El lanzador solicita MXC cuando el equipo y las políticas lo permiten, con el sandbox `elevated` como alternativa (windows-review-sandbox).
- Antes de enviar la tarea, el lanzador comprueba que PowerShell puede leer el directorio de trabajo. Si la lectura falla, supera el plazo o no se confirma, el rol queda sin iniciar y el mensaje indica qué revisar.

**Verificación directa**: `node scripts/check.js` (5955 tests pasando, 0 fallos y 11 omitidos). Reproducción contrastada con la base y revisión independiente de seguridad.

## [2.243.3] - 2026-12-29

### Fixed
- Al trabajar en un repositorio anidado, el CLI reconoce los turnos que el hook Stop cuenta en el proyecto abierto en el editor. Así, las respuestas a gates y las confirmaciones de `record retract` conservan `user` tras un fin de turno en el contenedor. Los repositorios hermanos quedan fuera y cada worktree suma su repositorio principal una sola vez (turn-fence-nested-repos).
- Si accedes a un worktree mediante un enlace de directorio, el CLI conserva los turnos del repositorio principal aunque Git indique su ubicación con una ruta relativa (turn-fence-relative-gitdir).

**Verificación directa**: `node scripts/check.js` (5954 tests pasando, 0 fallos y 11 omitidos).

## [2.243.2] - 2026-12-29

### Fixed
- Con `ospec auto start --driver-review`, el hilo que recibió el consentimiento del lote gestiona la revisión independiente y la validación de correcciones. La sesión de cada tarea se detiene antes del envío y solo continúa con la evidencia de IDD. Se mantienen los permisos del host y los lotes anteriores (auto-review-handoff).

**Verificación directa**: `node scripts/check.js` (5949 tests pasando, 0 fallos y 11 omitidos).

## [2.243.1] - 2026-12-28

### Fixed
- La guía de `ospec auto` indica cómo continuar en la sesión principal sin volver a pedir una delegación si se confirma que el trabajador no arrancó, IDD permite la recuperación y el trabajo local ya está autorizado. Se conservan las comprobaciones, decisiones y revisiones independientes (auto-worker-fallback).

**Verificación directa**: `node scripts/check.js` (5947 tests pasando, 0 fallos y 11 omitidos).

## [2.243.0] - 2026-12-28

### Added
- `ospec auto plan` estima entregas sin iniciar ejecuciones. Agrupa hasta dos candidatas consecutivas compatibles y separa ante incertidumbre, riesgo o exceso de presupuesto. La sesión revisa los objetivos de Foundation, la evidencia y el gasto restante antes de cada entrega (auto-delivery-plan).

**Verificación directa**: `node scripts/check.js` (5947 tests pasando, 0 fallos y 11 omitidos).

## [2.242.2] - 2026-12-28

### Fixed
- Las guías de entrega respetan las agrupaciones y aprobaciones del proyecto, comprueban el árbol final y siguen la política de correcciones o sustituciones ante fallos de CI. La sesión principal entrega solo lotes terminados (auto-delivery-order).

**Verificación directa**: `node scripts/check.js` (5945 tests pasando, 0 fallos y 11 omitidos).

## [2.242.1] - 2026-12-28

### Fixed
- El conductor y `ospec auto status` muestran cómo reanudar sin aprobar ni repetir llamadas que ya son innecesarias. La guía exige verificar la alternativa y resolver cualquier aviso antes de continuar. Si el cierre está acreditado, el conductor evita un turno adicional (auto-resume-obsolete-call).

**Verificación directa**: `node scripts/check.js` (5943 tests pasando, 0 fallos y 11 omitidos).

## [2.242.0] - 2026-12-28

### Added
- `ospec auto status` separa en milisegundos la comprobación inicial, los turnos del host y las esperas, incluida la pausa en curso. Los lotes anteriores conservan su formato (auto-run-timings).

### Fixed
- El bench libera el temporizador y el detector de carga cuando falla la navegación o la recarga del navegador (bench-navigation-cleanup).

**Verificación directa**: `node scripts/check.js` (5942 tests pasando, 0 fallos y 11 omitidos).

## [2.241.7] - 2026-12-28

### Fixed
- La batería de Linux ejecuta los siete casos de conservación de worktrees de diagnóstico y la cobertura comprueba que todos tengan resultado (ci-worktree-preview).
- La batería local completa contrasta los recuentos por archivo de la selección de Bun con las pruebas que ejecuta Node, sin lanzar una segunda batería. CI sigue comparando los nombres de los casos y la ejecución real de ambos runtimes (bun-inventory-preflight).

**Verificación directa**: `node scripts/check.js` (5927 tests pasando, 0 fallos y 11 omitidos).

## [2.241.6] - 2026-12-28

### Fixed
- `ospec auto` rechaza una comprobación inicial que informa de cero pruebas ejecutadas, incluso si se omitieron todas. Los comandos que no devuelven un recuento siguen funcionando (auto-empty-check).
- El conductor reconoce ediciones de igual tamaño en archivos nuevos del plan antes de añadirlos a Git. La comparación limita el volumen de lectura, excluye enlaces y archivos ignorados y exige una lectura completa para acreditar el avance de un turno interrumpido (auto-untracked-progress).

**Verificación directa**: `node scripts/check.js` (5919 tests pasando, 0 fallos y 11 omitidos).

## [2.241.5] - 2026-12-28

### Fixed
- `ospec auto` impide iniciar o reanudar lotes simultáneos en worktrees del mismo repositorio, incluso durante las comprobaciones iniciales y mientras un lote está bloqueado o en pausa. Cada árbol conserva sus sesiones, permisos y comprobantes. Si no puede verificar el propietario de la reserva, el conductor se detiene (auto-worktree-exclusion).

**Verificación directa**: `node scripts/check.js` (5913 tests pasando, 0 fallos y 11 omitidos).

## [2.241.4] - 2026-12-28

### Fixed
- Al retirar una contraprueba, IDD elimina únicamente el registro de su worktree temporal y conserva los de otros árboles, incluso si sus directorios están desconectados. La misma protección se aplica si falla el montaje (counterproof-worktree-cleanup).
- El lanzador de desarrollo comprueba la ejecución original de la PR cuando `main` reutiliza su matriz. Si no puede acreditar el mismo árbol, los padres y todos los controles, conserva la verificación local (auto-start-pr-evidence).

**Verificación directa**: `node scripts/check.js` (5910 tests pasando, 0 fallos y 11 omitidos).

## [2.241.3] - 2026-12-28

### Fixed
- Durante las comprobaciones iniciales, `ospec auto status` muestra el identificador de la reserva, su hora de inicio y el proceso. `ospec auto stop` permite cancelar el arranque al terminar la comprobación en curso. El mismo directorio de trabajo ya no admite otro inicio o reanudación durante la espera y puede recuperarse si el proceso se interrumpe (auto-start-reservation).

**Verificación directa**: `node scripts/check.js` (5909 tests pasando, 0 fallos y 11 omitidos).

## [2.241.2] - 2026-12-28

### Fixed
- `ospec auto` compara el árbol que dejó el cierre con el candidato al commit. Si otro proceso o un hook cambia el contenido, se detiene sin incorporar archivos ajenos. El registro local del árbol permite distinguir la identidad del cierre de la cobertura de las pruebas (auto-verify-close-tree).

**Verificación directa**: `node scripts/check.js` (5904 tests pasando, 0 fallos y 11 omitidos).

## [2.241.1] - 2026-12-28

### Fixed
- Si el conductor se interrumpe justo después de crear un commit, `ospec auto resume` comprueba la rama, el árbol, los padres y el archivo de cierre antes de avanzar sin repetir la tarea. Ante una discrepancia conserva el trabajo y se detiene. Si Git rechazó el commit y el conductor registró ese rechazo, se puede reintentar sin repetir el turno (auto-reconcile-commit).

**Verificación directa**: `node scripts/check.js` (5898 tests pasando, 0 fallos y 11 omitidos).

## [2.241.0] - 2026-12-28

### Added
- En este repositorio, durante la CI de una PR propia en Linux se puede preparar el diagnóstico del siguiente cambio solicitado en un worktree temporal sin rama. La retirada comprueba su identidad y conserva modificaciones inesperadas (worktree-preview).

### Fixed
- `ospec auto` guarda el cierre de cada unidad y el avance a la siguiente en una operación atómica. Al reanudar lotes antiguos con el cursor atrasado, verifica la rama, el commit y el archivo de cierre antes de avanzar sin repetir la unidad. Rechaza archivos abandonados o ajenos y evita trasladar autorizaciones al siguiente turno (auto-recover-closed).
- Las instrucciones del repositorio precisan cómo continuar en la sesión principal tras un error de permisos en la sonda de entrada del trabajador.

**Verificación directa**: `node scripts/check.js` (5892 tests pasando, 0 fallos y 11 omitidos), paridad de 2374 casos de Bun y Node y siete pruebas específicas de worktrees con Git real.

## [2.240.0] - 2026-12-28

### Added
- El lanzador de desarrollo `node .github/auto-start.js` permite iniciar un lote con la validación completa del mismo commit de main durante las primeras 24 horas. Si faltan garantías, ejecuta las comprobaciones locales. El cierre sigue exigiendo evidencia del cambio.
- El conductor vuelve a comprobar rama, commit y árbol después de la espera inicial. En una rama sin primer commit usa comprobaciones locales y si la base cambia interrumpe el inicio con `base-changed` (auto-start-evidence).
- Una prueba local con Bun verifica el inventario de los casos de reutilización de CI (bun-start-inventory).

**Verificación directa**: `node scripts/check.js` (5886 tests pasando, 0 fallos y 11 omitidos) y paridad de 2374 casos entre Bun y Node 22.

## [2.239.0] - 2026-12-28

### Added
- En Linux, `node scripts/check.js` sin argumentos ejecuta cuatro archivos adicionales en paralelo. Se mantienen los plazos, el reparto de CI y la ejecución en serie de las pruebas sensibles a la carga (serial-test-scheduling).

### Fixed
- El banco de pruebas libera los temporizadores al terminar el cierre de Chromium y al fallar el arranque. Así evita esperar hasta cinco segundos por proceso al salir (browser-cleanup-timers).

**Verificación directa**: `node scripts/check.js` (5881 tests pasando, 0 fallos y 11 omitidos) y comprobación de compatibilidad de las fases.

## [2.238.0] - 2026-12-28

### Added
- En Linux x64, el CLI de desarrollo `bin/ospec` prefiere Bun 1.5.0 para `status`, `next`, `team` y `auto status`. Elige Node antes de ejecutar cuando Bun no es compatible o falta. Los errores se devuelven sin repetir el comando. Se mantiene el lanzador autocontenido del plugin (bun-read-commands).

**Verificación directa**: `node scripts/check.js` (5875 tests pasando, 0 fallos y 11 omitidos) y paridad de las consultas con Bun y Node.

## [2.237.1] - 2026-12-28

### Changed
- En este repositorio, las entregas de `ospec auto` pueden corregir o reintentar CI hasta dos veces. Una entrega indivisible de 401 a 450 líneas puede usar `size:exception` si dividirla deja una parte que falla por separado (auto-delivery-recovery).

### Fixed
- El lanzador de roles de Codex deja de interrumpir el trabajo al cumplir diez minutos. Las sondas, el catálogo y el turno de `ospec auto` conservan sus propios límites (role-execution-timeout).

**Verificación directa**: `node scripts/check.js` (5871 tests pasando, 0 fallos y 11 omitidos) y regresión del lanzador generado con once minutos simulados.

## [2.237.0] - 2026-12-28

### Added
- En Linux x64, `node scripts/bun-tests.js` ejecuta una selección rápida de 152 archivos con Bun 1.5.0. Si falta esa versión se usa Node. Los fallos de Bun se propagan.
- En Ubuntu, Validate Harness contrasta los 2373 casos de la selección con Node en paralelo y conserva la batería completa y los informes TAP. El lector JUnit reconoce los metadatos de GitHub Actions (bun-test-runner y bun-junit-properties).

**Verificación directa**: `node scripts/check.js` (5870 tests pasando, 0 fallos y 11 omitidos) y paridad de la selección con Node 22 en el entorno simulado de GitHub Actions.

## [2.236.0] - 2026-12-27

### Added
- Al preparar un lote de `ospec auto`, la sesión puede consultar de una vez si el proveedor puede recibir código y contexto para los roles previstos. Cada tarea recibe solo la parte pertinente de la respuesta. Los permisos del host y las decisiones de IDD se mantienen independientes (auto-delegation-consent).

### Fixed
- Validate Harness puede reutilizar en main las pruebas de la PR cuando coinciden el árbol y ambos padres del merge y se acredita el éxito de la matriz y la cobertura. Si cambia un control o faltan datos, ejecuta la matriz completa (reuse-validated-merge-tree).

**Verificación directa**: `node scripts/check.js` (5862 tests pasando, 0 fallos y 11 omitidos).

## [2.235.10] - 2026-12-27

### Fixed
- El instalador prepara los ajustes JSON y JSONC en un archivo temporal y conserva los permisos al sustituir el original. Si la escritura se interrumpe, el original queda intacto.
- Las fusiones y la reversión comprueban si el archivo ha cambiado antes de publicarlo para evitar sobrescribir ediciones concurrentes (installer-atomic-writes).

**Verificación directa**: `node scripts/check.js` (5858 tests pasando, 0 fallos y 11 omitidos) y 49 pruebas de compatibilidad.

## [2.235.9] - 2026-12-27

### Fixed
- **Recuperación tras interrupciones** (configure-orphan-lock). Antes de recuperar un bloqueo de destino, `configure` comprueba que el proceso propietario ya no existe. Restaura el original si quedó apartado antes de publicar y conserva los bloqueos dudosos, los archivos temporales ajenos y las personalizaciones.

**Verificación directa**: `node scripts/check.js` (5850 tests pasando, 0 fallos y 11 omitidos). Revisión independiente aprobada tras validar las dos correcciones críticas.

## [2.235.8] - 2026-12-27

### Fixed
- **Reinstalación en repositorios** (repo-install-ownership). OpenCode y Copilot conservan archivos ajenos y ediciones locales. Para retirar archivos de SDD con `--no-sdd`, el instalador contrasta el contenido con el manifiesto del destino y un registro independiente en la caché del usuario. Si hay una colisión que podría ejecutar código ajeno, se detiene antes de escribir.

**Verificación directa**: `node scripts/check.js` (5842 tests pasando, 0 fallos y 11 omitidos). Revisión de confianza aprobada tras validar las correcciones y ciclo de instalación con y sin SDD comprobado en ambos destinos.

## [2.235.7] - 2026-12-27

### Fixed
- **Ajustes MCP del repositorio** (installer-mcp-merge). Al instalar OpenCode o Copilot, se conservan los servidores existentes, incluso los que tienen el mismo nombre que uno incluido en el paquete. OpenCode conserva también los comentarios de `opencode.jsonc`.

**Verificación directa**: `node scripts/check.js` (5840 tests pasando, 0 fallos y 11 omitidos). Comprobadas la reinstalación, la recuperación ante errores, las configuraciones inválidas y la simulación sin escritura.

## [2.235.6] - 2026-12-27

### Fixed
- **Ajustes de VS Code e Insiders** (installer-config-parity). El instalador usa las mismas rutas que el diagnóstico, incluida la configuración XDG. Al registrar el plugin conserva los comentarios JSONC, las listas y las rutas desactivadas en mapas. Solo modifica la clave `chat.pluginLocations` de la raíz y rechaza claves duplicadas.

**Verificación directa**: `node scripts/check.js` (5837 tests pasando, 0 fallos y 11 omitidos). Cinco pruebas nuevas reprodujeron los fallos en la base y pasaron con la corrección.

## [2.235.5] - 2026-12-27

### Fixed
- **Capacidades y deriva de especificaciones** (session-start-drift-parity). SessionStart muestra las capacidades y la deriva del proyecto en Node y Go. Al hacer commit desde otro directorio, ambos consultan Git en el directorio validado y avisan cuando los archivos preparados pertenecen a un dominio afectado.

**Verificación directa**: `node scripts/check.js` (5832 tests pasando, 0 fallos y 11 omitidos). Comprobaciones de Go superadas y revisión aprobada con dos avisos pendientes sobre enlaces simbólicos y solicitudes automáticas entre repositorios.

## [2.235.4] - 2026-12-27

### Fixed
- **Resúmenes y avisos de los hooks** (precompact-advisory-parity). PreCompact en Go identifica la fase pendiente y su artefacto anterior y conserva los bloqueos descritos con `detail`. PreToolUse evalúa las órdenes válidas aunque otro campo no sea textual. Codex recibe el motivo de los avisos sin que el lanzador decida los permisos por el host.

**Verificación directa**: `node scripts/check.js` (5832 tests pasando, 0 fallos y 11 omitidos). Comprobaciones de Go y revisión de confianza aprobada tras validar la corrección.

## [2.235.3] - 2026-12-27

### Fixed
- **Resultados de SubagentStop** (subagent-stop-parity). Go busca la resolución de skills sin mezclar posiciones de dos textos Unicode distintos y evita que un resultado nulo dé paso a una salida heredada. Node conserva caracteres completos al recortar resúmenes. El lanzador sigue usando un único productor de recibos en Claude Code y Codex.

**Verificación directa**: `node scripts/check.js` (5832 tests pasando, 0 fallos y 11 omitidos). Comprobaciones de Go y nueve casos compartidos. Revisión aprobada con dos avisos sobre resultados anidados y espacios Unicode en identidades.

## [2.235.2] - 2026-12-27

### Fixed
- **Estado YAML en Node y Go** (hook-event-parity). Ambos lectores interpretan igual los escapes JSON y rechazan revisiones que no se pueden incrementar con precisión, fases o claves repetidas y secuencias inesperadas. Las entradas ambiguas ya no producen avances distintos de una fase según el runtime.

**Verificación directa**: `node scripts/check.js` (5821 tests pasando, 0 fallos y 11 omitidos). Comprobaciones de Go y 13 casos nuevos de paridad.

## [2.235.1] - 2026-12-27

### Fixed
- **Protección de secretos en órdenes de shell** (secret-guard-chdir-forms). Los hooks de Node y Go detectan cambios de directorio dentro de funciones y ramas de `case`. Así, un directorio con el mismo nombre que una clave en la ruta inicial ya no oculta una lectura posterior. El detector distingue las órdenes de los patrones de `case`.

**Verificación directa**: `node scripts/check.js` (5821 tests pasando, 0 fallos y 11 omitidos). Pasaron las comprobaciones de Go y 17 casos compartidos. Revisión de confianza aprobada con un aviso corregido y validado.

## [2.235.0] - 2026-12-27

### Added
- **Publicación en paralelo** (parallel-marketplace-checks). Marketplace prepara y verifica el paquete mientras espera la CI de la misma rama y commit. Solo publica cuando ambas comprobaciones terminan correctamente.

### Changed
- **Entregas agrupadas** (batch-related-deliveries). Dos cambios pequeños relacionados y de bajo riesgo comparten una PR. El incremento mecánico de versión queda fuera del presupuesto si pasa la comprobación específica.

### Fixed
- **Control de atribución** (attribution-shell-stdin). Los hooks de Node y Go siguen los mensajes de commit y PR que llegan por tuberías, grupos, `sh -c` y redirecciones `<>`. Si no pueden comprobar el origen de la entrada, deniegan la operación.

**Verificación directa**: `node scripts/check.js` (5804 tests pasando, 0 fallos y 11 omitidos). Control de Go aprobado y 111 casos de paridad entre Node y Go. La validación independiente confirmó las cinco correcciones sin regresiones.

## [2.234.2] - 2026-12-26

### Fixed
- **Revisión SDD v2** (sdd-lineage-guards). Cada sucesor contrasta la aprobación con el estado del cambio e impide reutilizarla. Las correcciones parciales comparten el presupuesto de líneas e intentos.
- **Verificación SDD**. Cambiar el contrato ya no reinicia una verificación agotada. Las escrituras del estado toman un bloqueo, comprueban el predecesor y conservan los permisos privados al reemplazar el archivo.

**Verificación directa**: `node scripts/check.js` (5802 tests pasando, 0 fallos y 11 omitidos). Pasaron 177 pruebas de compatibilidad y 77 de generación y paridad.

## [2.234.1] - 2026-12-26

### Fixed
- **Fallos previos de un ADR** (fitness-baseline-failing, #490). IDD permite cerrar con un aviso si la misma comprobación ya fallaba en la base con igual código y huella de salida. Las regresiones y las comparaciones inconclusas siguen bloqueando el cierre. En proyectos existentes, Foundation prueba cada comando y ofrece un límite progresivo o una comprobación manual si falla.

**Verificación directa**: `node scripts/check.js` (5794 tests pasando, 0 fallos y 11 omitidos). Pasaron 143 pruebas de compatibilidad y 20 comprobaciones de arquitectura.

## [2.234.0] - 2026-12-26

### Added
- **Operaciones SDD desde el CLI** (sdd-cli-operations). Las instrucciones de los siete entornos usan `ospec sdd <op>` para 52 operaciones. Los cuatro ejecutables conservan sus argumentos y las funciones aceptan una lista JSON por entrada estándar o mediante `@archivo`.

**Verificación directa**: `node scripts/check.js` (5786 tests pasando, 0 fallos y 11 omitidos). Pasaron 30 pruebas de compatibilidad y las pruebas de instalación en los siete entornos.

## [2.233.0] - 2026-12-26

### Added
- **Contexto de los encargos en Claude Code** (claude-mod-spawn-brief). El mod conserva el texto original y añade al worker IDD el cambio, las obligaciones pendientes, las rutas de su unidad y las referencias al pedido y a las respuestas. Los revisores reciben el plan en solo lectura cuando el rol y la huella identifican una única solicitud pendiente.

**Verificación directa**: `node scripts/check.js` (5781 tests pasando, 0 fallos y 11 omitidos). Pasaron 96 pruebas del mod y tres pruebas adicionales de integración.

## [2.232.0] - 2026-12-26

### Added
- **Límites de edición en Claude Code** (claude-mod-edit-surface). El mod comprueba la unidad activa y la ruta real antes de permitir que el worker IDD edite o cree un archivo. El CLI sigue verificando los archivos modificados al regresar, incluso sin el mod.
- Los hooks de Node y Go reservan al hilo principal las decisiones, la revisión, el cierre y la entrega cuando Claude Code identifica al worker. También le impiden cambiar su asignación o lanzar otros agentes.

### Changed
- **Certificación multiplataforma** (cierre-certificacion-multiplataforma). El roadmap recoge los resultados de Linux, macOS y Windows, la verificación del paquete publicado y las pruebas nativas en NTFS, ReFS y WSL2.

**Verificación directa**: `node scripts/check.js` (5780 tests pasando, 0 fallos y 11 omitidos). Pruebas de Go y 89 pruebas del mod superadas. Revisión de confianza aprobada tras validar las cuatro correcciones.

## [2.231.1] - 2026-12-26

### Fixed
- **Paradas concurrentes en Windows** (windows-stop-rename). Si Windows rechaza temporalmente el reemplazo de la señal de parada, `ospec auto` realiza hasta ocho intentos. Vuelve a comprobar el destino tras cada espera y conserva la señal anterior si el error persiste.

**Verificación directa**: `node scripts/check.js` (5778 tests pasando, 0 fallos y 11 omitidos). Regresión reproducida en la base y 15 pruebas de parada y estado correctas con el cambio.

## [2.231.0] - 2026-12-26

### Added
- **Pruebas nativas de Windows** (E1.212). GitHub Actions comprueba semanalmente y bajo demanda los bloqueos y reemplazos concurrentes en NTFS y ReFS y la selección del ejecutable nativo en WSL2. El informe identifica los volúmenes y distingue un fallo de un entorno no disponible.

**Verificación directa**: `node scripts/check.js` (5771 tests pasando, 0 fallos y 11 omitidos). Compatibilidad con 106 pruebas correctas y 7 omitidas. La acreditación nativa requiere el informe del nuevo flujo.

## [2.230.0] - 2026-12-26

### Added
- **Verificación del paquete de Marketplace** (E1.211). Cada PR de versión ensaya la instalación, actualización y desinstalación de Claude y Codex en Linux, Windows y macOS. Los tres trabajos verifican la misma copia del paquete y su SHA-256.
- **Publicación**. Solo el trabajo final puede actualizar `release`. Recibe el árbol preparado tras cotejar los tres informes con el commit, la huella y los modos de los archivos.

**Verificación directa**: `node scripts/check.js` (5769 tests pasando, 0 fallos y 11 omitidos). Pasaron 33 pruebas de compatibilidad, `actionlint` y el ensayo de actualización en Linux con 2.228.3 y 2.229.0.

## [2.229.0] - 2026-12-26

### Added
- **Cobertura por plataforma** (E1.210). La CI detecta particiones ausentes y pruebas críticas omitidas, enlaza cada caso con su trabajo y comprueba el informe con dos fallos simulados sobre copias aisladas.

### Changed
- El roadmap incorpora la certificación de Linux, Windows y macOS desde Linux (E1.210–E1.212).

**Verificación directa**: `node scripts/check.js` (5767 tests pasando, 0 fallos y 11 omitidos). Pruebas nativas de Go y contrapruebas locales en Linux.

## [2.228.3] - 2026-12-26

### Fixed
- **Cancelación en Windows** (auto-windows-runtime). Al detener un turno o agotar su plazo, `ospec auto` pide a `taskkill /T /F` que cierre el árbol completo mientras el proceso padre sigue activo. En Linux y macOS se mantiene el plazo de cierre tras `SIGTERM`.
- **Ejecutables en WSL**. Si aparece primero un ejecutable de Windows bajo `/mnt/<unidad>/`, la búsqueda continúa hasta encontrar el CLI nativo.
- **Paradas y transcripciones**. Si falla la escritura o el reemplazo, se conserva el archivo anterior y se informa del error original sin leer una transcripción de otro turno.

**Verificación directa**: `node scripts/check.js` (5755 tests pasando, 0 fallos y 8 omitidos). Pruebas de regresión con contraprueba y de compatibilidad con archivos existentes.

## [2.228.2] - 2026-12-23

### Fixed
- **Lock en Windows** (estabilizar-lock-windows). `reclaimStaleLock` tolera un `EPERM` o `EACCES` transitorio de `fs.stat` al reclamar un lock en Windows y deja que `withFileLock` reintente, sin cambiar el formato del lock ni el comportamiento en Linux y macOS.

**Verificación directa**: `node scripts/check.js` (5694 tests pasando, 0 fallos y 59 omitidos).

## [2.228.1] - 2026-12-23

### Fixed
- **Fricciones de Windows** (fricciones-windows-runtime). En WSL se detecta `claude.exe` interop y se descarta en favor de un binario nativo. En Windows se mata el arbol de procesos con `taskkill` al forzar `SIGKILL`, las transcripciones y las peticiones de parada se escriben sin seguir enlaces simbolicos, y los spawns de Node y Go ocultan ventanas de consola. `snapshotTree` tolera un gitignore que ignore `idd/`, se normalizan lineas CRLF en los parsers y el guard de Cursor ejecuta el hook sin shell.

**Verificación directa**: `node scripts/check.js` (5693 tests pasando, 0 fallos y 59 omitidos).

## [2.228.0] - 2026-12-23

### Changed
- **Perfil MCP predeterminado** (quitar-mcp-context7). El perfil MCP por defecto solo declara MarkItDown; se retira Context7 de `.mcp.json`, de los arboles generados, de los fixtures, de las especificaciones y de la documentacion vigente. Las instalaciones existentes no borran entradas MCP ajenas. Los fixtures de normalizacion usan un servidor generico `docs-api`.

### Fixed
- **Bateria en Windows** (quitar-mcp-context7). La bateria completa pasa en Windows sin Modo desarrollador: los tests de symlink se omiten solo con EPERM/EACCES, `findProjectRouter` compara rutas canonicas para no confundir la carpeta personal con un router de proyecto bajo nombres 8.3, y los tests sensibles a contencion o plazos corren en la fase serie.

**Verificación directa**: `node scripts/check.js` (5688 tests pasando, 0 fallos y 57 omitidos).

## [2.227.1] - 2026-12-23

### Changed
- **Flujo IDD documentado** (idd-flujo-auditoria). Los README en inglés y español explican con un ejemplo cómo empezar y seguir un cambio, qué decide el usuario, qué verifica el CLI y cómo usar `auto` y la delegación, y enlazan la auditoría estática en `docs/analysis`. El manual web refleja el flujo, las pausas, la delegación y las excepciones reales.

### Fixed
- **Ventana de consola en OpenCode** (ocultar-ventana-hooks-opencode). El plugin generado para OpenCode ejecuta `ospec-hooks` con `windowsHide: true`, de modo que Windows no abre una ventana de consola en cada hook. La opción se genera desde la fuente única y se refleja en el fixture golden.

**Verificación directa**: `node scripts/check.js` (5726 tests pasando, 0 fallos y 16 omitidos).

## [2.227.0] - 2026-12-22

### Added
- **Límites de edición por unidad** (worker-edit-surface). Antes de delegar, `ospec record worker-start` valida el reparto de archivos y guarda el árbol inicial. El trabajador consulta las rutas de su unidad en `ospec next`, incluso tras reanudar la sesión.
- **Comprobación del retorno.** `ospec record worker-return` compara los archivos con el árbol inicial. Si hay cambios fuera de la unidad, enumera las rutas y bloquea el retorno sin borrar trabajo. La comprobación incluye altas, bajas y ambos extremos de los renombrados.

### Changed
- **Hoja de ruta** (roadmap-prioridades). La cola de pendientes indica el orden de ejecución, las dependencias, la prioridad y las áreas afectadas. El siguiente paso es aplicar los límites durante la edición en Claude Code.

**Verificación directa**: `node scripts/check.js` (5735 tests pasando, 0 fallos y 6 omitidos). Pasaron también las 104 pruebas de compatibilidad y las comprobaciones de contexto de los siete destinos.

## [2.226.3] - 2026-12-22

### Fixed
- **Registro de cambios** (idd-flow-small-fixes). Si `record intent` falla, retira la carpeta que acaba de crear solo si sigue vacía. Las opciones de `user-decision` admiten el prefijo `1=` y lo eliminan antes de validar y guardar las etiquetas.
- **Diálogo de Claude Code.** Una pregunta abierta se recuerda al recargar el mod y vuelve a mostrarse si cambian las opciones. Confirmar la clave permite responder una pregunta pendiente. El mod obtiene la decisión en `status` y la comprueba con `next` antes de firmar.
- **Protección de Bash.** Los hooks de Node y Go distinguen las citas literales de la fuente reservada en mensajes, búsquedas y documentación de su uso como argumento, incluso entre comillas o con redirecciones.

**Verificación directa**: `node scripts/check.js` (5733 tests pasando, 0 fallos y 6 omitidos). Pasaron `go vet ./...`, `go test -count=1 ./...`, la revisión de confianza y la validación de las correcciones del guard.

## [2.226.2] - 2026-12-22

### Fixed
- **Protección de Claude Code** (auto-claude-guard-check). Antes de iniciar o reanudar, `ospec auto` comprueba que cada instalación aplicable al proyecto deniegue una llamada crítica simulada y registre la petición. Si falta protección, detiene el arranque con `host-guard` e indica cómo corregirlo.
- **Diagnóstico de ajustes.** `ospec doctor` y el hook `SessionStart` identifican los archivos de usuario o del proyecto que desactivan el plugin, los hooks o la protección de ospec.
- **Prueba de Marketplace en Windows** (codex-smoke-windows-lock). Si Windows bloquea la retirada del plugin temporal de Codex, la prueba vuelve a comprobar la versión activa antes de cada reintento. Si también falla la limpieza, informa de ambos errores.

**Verificación directa**: `node scripts/check.js` (5730 tests pasando, 0 fallos y 6 omitidos). Revisión de confianza aprobada para E1.161. Pasaron 118 pruebas de compatibilidad de Claude y 111 de Codex.

## [2.226.1] - 2026-12-22

### Fixed
- **Revisión de confianza en Codex** (codex-trust-completion). En Marketplace y en la instalación nativa, el revisor comprueba cada control del cambio y contrasta los límites con los contratos locales disponibles. Evita exigir ejecuciones de pruebas, investigaciones externas o despliegues hipotéticos para completar la revisión estática.
- **Hallazgos y correcciones.** Un informe completo puede exigir cambios. El validador se pronuncia sobre cada identificador fijado y aporta evidencia de regresión. Si una restricción impide una comprobación esencial, el informe sigue pendiente.

**Verificación directa**: `node scripts/check.js` (5720 tests pasando, 0 fallos y 6 omitidos). Prueba real de revisión de 38 archivos y validación de la corrección del hallazgo.

## [2.226.0] - 2026-12-22

### Added
- **Preguntas en Codex** (codex-native-questions). IDD ofrece el selector nativo en las aclaraciones interactivas cuando está disponible. Muestra primero la recomendación y admite texto libre.
- **Decisiones con opciones** (codex-gate-answers). El selector también sirve para `open-facts` y `user-decision`. IDD espera una respuesta explícita y comprueba que las opciones sigan vigentes. Las aprobaciones se mantienen en el chat.
- **Preguntas de alcance** (open-facts-free-questions). Una misma categoría admite varias preguntas con opciones independientes. Las preguntas de alcance permiten aclarar qué incluir sin sustituir la cobertura obligatoria.
- **Decisiones reutilizables** (fact-ledger). Un cambio puede citar respuestas directas anteriores del mismo componente y categoría. El registro conserva su origen y permite retirarlas con un motivo.
- **Lectura de enlaces** (explorer-full-brief). La sesión principal lee las páginas cuyo contenido necesita para interpretar la petición. Una URL usada solo como valor permite delegar la lectura del proyecto.
- **Tamaño del plan** (plan-split-before-build). Antes de construir, `ospec next` propone agrupar los archivos en cambios más pequeños si la estimación de 25 líneas por archivo supera el presupuesto de revisión.
- **Recuperación de delegaciones** (harness-resilience-bench). Un banco local reproduce interrupciones y mide la recuperación de forma determinista.

**Verificación directa**: `node scripts/check.js` (5720 tests pasando, 0 fallos y 6 omitidos)

## [2.225.1] - 2026-12-21

### Fixed
- **Verificación en Linux** (worker-check-isolation). Antes de iniciar la batería, una sonda detecta si el sandbox bloquea la entrada estándar o impide recibir el fin de archivo. Si falla, la sesión principal ejecuta la batería completa en el host.
- La prueba de Marketplace conserva el directorio temporal privado al lanzar el proceso hijo.

**Verificación directa**: `node scripts/check.js` (5698 tests pasando, 0 fallos y 6 omitidos)

## [2.225.0] - 2026-12-21

### Added
- **Reanudación de delegaciones** (execution-diagnostics, E1.200). `ospec next` y `ospec status` explican qué operación quedó pendiente, si llegó a empezar, qué se conserva y cómo continuar. El texto aparece solo ante trabajo pendiente o bloqueado. El JSON conserva el diagnóstico de las peticiones identificables.
- `next --reconcile` incorpora las observaciones del host solo durante la consulta. El diagnóstico omite informes, conversaciones y código.

### Fixed
- **Temporales de pruebas** (eval-temp-cleanup). Las pruebas del banco y de calidad limpian sus propios directorios al terminar, incluso si falla una aserción. Los procesos hijos usan directorios aislados.

**Verificación directa**: `node scripts/check.js` (5696 tests pasando, 0 fallos y 6 omitidos).

## [2.224.0] - 2026-12-21

### Added
- **Revisiones incompletas** (incomplete-review-lifecycle, E1.199). `ospec review incomplete` conserva la causa, la cobertura verificada y lo pendiente al cambiar de sesión. El informe parcial bloquea el reenvío y el cierre, sin aprobar ni devolver intentos.
- IDD permite recuperar el resultado íntegro de la misma ejecución si coinciden la petición y el árbol. Si cambia el código revisado y queda presupuesto, permite abrir una revisión sucesora.

**Verificación directa**: `node scripts/check.js` (5692 tests pasando, 0 fallos y 6 omitidos).

## [2.223.0] - 2026-12-21

### Added
- **Reanudación de delegaciones** (delegation-recovery, E1.198). `ospec next --reconcile` contrasta las observaciones de la sesión con el árbol y la evidencia de IDD sin guardar nuevos datos. Si un trabajador se interrumpe, muestra las rutas y evidencias que hay que revisar.
- Distingue un primer envío denegado de un informe pendiente de registro o ya registrado. Bloquea la continuación si faltan datos o no se ha descartado otra sesión activa.

**Verificación directa**: `node scripts/check.js` (5685 tests pasando, 0 fallos y 6 omitidos).

## [2.222.0] - 2026-12-21

### Added
- **Capacidades de los hosts** (host-capability-report, E1.197). `ospec doctor` resume las capacidades de cada host examinado y `--json` incluye su fuente y alcance en `capabilities`, sin consultas adicionales.
- El informe separa lo declarado por el adaptador, la instalación y las señales de sesión. Cada sonda solo acredita la operación probada. Sin rastro directo, la ejecución de hooks y delegaciones figura como `unknown`.

**Verificación directa**: `node scripts/check.js` (5679 tests pasando, 0 fallos y 6 omitidos).

## [2.221.0] - 2026-12-21

### Added
- **Resultados de las delegaciones** (delegation-outcomes, E1.196). Los siete paquetes distinguen la etapa, el estado del proceso, la causa observable y la integridad del informe. Un proceso que termina con cobertura parcial deja la revisión pendiente.
- En cambios con revisión, `ospec next --json` y `ospec status --json` muestran `review_outcome` con la evidencia del candidato actual. Los datos ausentes se muestran como `unknown` sin modificar registros antiguos.

**Verificación directa**: `node scripts/check.js` (5677 tests pasando, 0 fallos y 6 omitidos).

## [2.220.5] - 2026-12-21

### Changed
- **Evaluación de Bun** (bun-runtime-evaluation, E1.205). Se mantiene Node. En Linux x64, Bun redujo el tiempo de arranque, pero su runner mezcló grupos de pruebas y perdió el informe TAP.

### Fixed
- **Evidencia rojo-verde** (pair-evidence-tree-bound, E1.176). Si cambia la ruta o el contenido de un test, incluso su formato, `ospec check` reabre el par de reproducción o TDD afectado. También reabre los pares antiguos sin huella. `ospec next` indica la orden y la unidad que hay que repetir.
- **Errores de carga**. Si la contraprueba de reproducción falla en la base con un diagnóstico explícito de carga o importación, `ospec close` avisa sin bloquear el cierre, incluso si se borró el log.

**Verificación directa**: `node scripts/check.js` (5667 tests pasando, 0 fallos y 6 omitidos), contraprueba en la base y 139 pruebas de compatibilidad.

## [2.220.4] - 2026-12-21

### Fixed
- **Delegación en Linux** (codex-worker-stdin, E1.204). La sonda de `idd-worker` y las órdenes Git `hash-object --stdin-paths` y `check-attr --stdin` leen un archivo privado desvinculado antes de escribir los datos. Así reciben el fin de entrada aunque el sandbox impida cerrar el socket.
- **Comprobación previa al arranque**. El hijo devuelve los bytes de forma síncrona. Si la entrada se bloquea, la tarea queda en la sesión principal. Se conservan el aislamiento y los plazos de 3 y 10 segundos.

**Verificación directa**: `node scripts/check.js` (5660 tests pasando, 0 fallos y 6 omitidos), delegación real en Linux, simulación de bloqueo y comprobación de publicación con `node scripts/check.js --release 52add05ff3428a595bfd7e4b568fe38b87569e6c`.

## [2.220.3] - 2026-12-21

### Changed
- **Prioridad del roadmap** (worker-bun-roadmap, auto-retry-roadmap). Se adelanta la recuperación del worker en Codex Linux (E1.204) y la evaluación de Bun (E1.205) antes de E1.176, y se registran los bloqueos del modo automático (E1.206 y E1.207) antes de reintentar el lote.
- **Aislamiento de pruebas del CLI** (auto-cli-test-env, E1.206). El helper de pruebas limpia `OSPEC_AUTO_RUN`, `OSPEC_AUTO_SESSION` y `OSPEC_AUTO_ALLOW` del entorno heredado, manteniendo el entorno explícito en `ospecWith` para verificar el rechazo `run-active`.

### Fixed
- **Diagnósticos y permisos en modo automático** (auto-permission-diagnostics, E1.207). En Node y Go, en una secuencia de `ospec signals` con asignaciones previas simples y diagnósticos acotados (`sed -n`, `rg`, `node -p process.execPath`), el lector de argumentos de texto excluye solo la palabra `shutdown` dentro de un literal entrecomillado de `--decision` y rechaza asignaciones de entorno prefijadas sin comillas delante del comando; las órdenes de apagado ejecutables, las sustituciones y las opciones o programas fuera de lista conservan su petición de aprobación.
- **Títulos neutros en pruebas del escáner de secretos**. `scripts/hooks/lib/secret-scan.test.js` usa índices neutros en lugar de muestras literales de credenciales en los nombres de las pruebas, permitiendo consultar logs de prueba inocuos mientras el escáner mantiene la detección íntegra sobre el log completo.

**Verificación directa**: `node scripts/check.js` (5659 tests pasando, 0 fallos y 6 omitidos), revisión de confianza aprobada con corrección acotada validada (`ev-5` y `ev-6`), comprobaciones de arquitectura, puerta de Go (`gofmt`, `go vet`, `go test`) y comprobación de publicación con `node scripts/check.js --release 87a598611b5b7b1e2c878c6044cb8d3ceaec3a2d`.

## [2.220.2] - 2026-12-21

### Fixed
- **Pruebas vacías en IDD** (empty-check-not-evidence, E1.175). `ospec check` rechaza como evidencia los resúmenes vacíos de Node, Go, Jest, Vitest, Cargo y Mocha, incluidos los de Node con cero pruebas aprobadas y alguna omitida.
- El CLI lee la salida completa para que un paquete vacío al final no invalide las pruebas que ejecutaron otros paquetes.
- Si identifica una orden de pruebas sin recuento reconocible, `ospec close` avisa y permite el cierre. Los checks de lint y build siguen siendo válidos.

**Verificación directa**: `node scripts/check.js` (5650 tests pasando, 0 fallos y 6 omitidos), compatibilidad de estado, pruebas sin red y controles de Go.

## [2.220.1] - 2026-12-21

### Fixed
- **Delegación en Codex Marketplace** (codex-delegation-diagnostics, E1.203). El lanzador identifica la etapa del fallo y distingue si el rol arrancó, si no llegó a arrancar o si falta información. Solo un bloqueo previo confirmado deja pendiente el primer lanzamiento.
- El catálogo distingue errores de autenticación y conectividad cuando hay señales inequívocas. Los demás fallos conservan la incertidumbre y los mensajes del rol siguen visibles en directo.
- Si vence el plazo o desaparece la instalación original, el diagnóstico indica cómo comprobar el estado sin repetir la revisión.

**Verificación directa**: `node scripts/check.js` (5645 tests pasando, 0 fallos y 6 omitidos), generación de los siete destinos y comprobación completa de la versión.

## [2.220.0] - 2026-12-21

### Added
- **Cobertura de confianza en Codex** (codex-review-capability-contract, E1.202). En Marketplace y en la instalación nativa, cada comprobación del informe parcial cita archivo y línea o evidencia aportada identificable. Las obligaciones pendientes se distinguen incluso si comparten archivo con otra ya verificada.
- Las correcciones conservan los identificadores y criterios fijados. La revisión completa mantiene el contrato de resultados habitual.

**Verificación directa**: `node scripts/check.js` (5644 tests pasando, 0 fallos y 6 omitidos), generación de los siete destinos y comprobación de publicación con `node scripts/check.js --release cbda10cf41a6f2374d5d1efd521f88648b83726a`.

## [2.219.10] - 2026-12-21

### Changed
- **Resiliencia de las delegaciones** (harness-resilience-roadmap). El análisis del 20 de diciembre documenta el caso de la revisión parcial y enlaza las nueve mejoras del roadmap. Las tres primeras se aplican a Codex.

### Fixed
- **Validación de resultados en Codex Marketplace** (codex-role-result-validation, E1.201). El lanzador distingue respuestas vacías, malformadas y revisiones parciales aunque el proceso termine con éxito. Separa los diagnósticos y conserva intactos los resultados válidos, incluidas las revisiones sin hallazgos.
- El explorador y el worker aceptan listas y Markdown con los campos obligatorios. La guía de instalación explica qué puede observar la sesión nativa sin el lanzador.

**Verificación directa**: `node scripts/check.js` (5644 tests pasando, 0 fallos y 6 omitidos), contraprueba sobre la base y comparación de los siete destinos generados.

## [2.219.9] - 2026-12-20

### Fixed
- **Procedencia verificable del diálogo y guarda de `OSPEC_AUTO_RUN`** (dialog-provenance-proof, E1.174). El CLI ya no acepta `--source user-dialog` solo con `OSPEC_GATE_DIALOG=1` y `shown`: exige firma Ed25519 verificada dentro de la escritura bloqueada sobre proyecto, estado, gate, vista y respuesta frente a la clave pública efímera montada en solo lectura en `/run/ospec-dialog/session.pub` (Linux), comprobando `procfs` genuino sin sobremontajes, vinculación en vivo de `/proc/self/fdinfo`, inodo y dispositivo, mapa inicial de UID y ausencia de `CAP_SYS_ADMIN`. Sin prueba válida —incluidos mods anteriores u otras plataformas— rechaza con `dialog-refused` y deja la decisión para el chat.
- **Paridad de guardas y mod opcional**. Los guards de Node y Go deniegan también fijar `OSPEC_AUTO_RUN`, y `ospec-workflow-mod` (v2.1.0) firma sus respuestas con clave efímera de sesión y documenta el bloqueo de `CLONE_NEWUSER` en el host.

**Verificación directa**: `node scripts/check.js` (5643 tests pasando, 0 fallos y 6 omitidos), contraprueba sobre la base, prueba de migración, 16 comprobaciones automáticas de arquitectura, puerta de Go (`gofmt`, `go vet`, `go test`) y revisión de confianza aprobada en generación 2 (`ev-11`).

## [2.219.8] - 2026-12-20

### Fixed
- **Delegación en Codex** (codex-interruptions). La guía agrupa comprobaciones de lectura con los mismos permisos y evita repetir preguntas cuando la respuesta sigue vigente.
- El permiso del host solo autoriza la ejecución. Las decisiones funcionales y los controles obligatorios se mantienen.

**Verificación directa**: `node scripts/check.js` (5641 tests pasando, 0 fallos y 6 omitidos) y siete comprobaciones automáticas de arquitectura.

## [2.219.7] - 2026-12-20

### Fixed
- **Delegación en Codex Marketplace** (codex-role-version-drift). Si al terminar un rol falta el archivo `roles.json` de la versión que lo inició, el lanzador rechaza el resultado aunque el proceso indique éxito. Conserva los errores previos del proceso.
- El aviso indica que se abra una sesión nueva y se comprueben `ospec status` y `git status` antes de continuar. El lanzador no repite el rol.

**Verificación directa**: `node scripts/check.js` (5641 tests pasando, 0 fallos y 6 omitidos), contraprueba sobre la base y comprobaciones de arquitectura.

## [2.219.6] - 2026-12-20

### Fixed
- **Correcciones de pruebas** (idd-test-only-corrections). La guía y el explorador clasifican como `refactor` la corrección de una prueba existente que mantiene el comportamiento del producto. Corregir el producto sigue requiriendo una prueba de reproducción.
- En un refactor sin cambios respecto a la base, `ospec next` indica que se ejecute el control inicial sin `--close`. Tras editar, pide comprobar el árbol actual antes de sugerir el cierre.

**Verificación directa**: `node scripts/check.js` (5640 tests pasando, 0 fallos y 6 omitidos), contraprueba sobre la base y comprobaciones de arquitectura.

## [2.219.5] - 2026-12-20

### Fixed
- **Respuestas que dependen de la conversación** (idd-explorer-context). Cuando una respuesta como «B» o «continúa» remite a una propuesta o a un fallo de CI anterior, la sesión principal lee el código sin lanzar al explorador y conserva la respuesta literal en el registro.
- Las peticiones que se entienden por sí solas siguen llegando al explorador con su texto original.

**Verificación directa**: `node scripts/check.js` (5639 tests pasando, 0 fallos y 6 omitidos), contraprueba sobre la base y 15 comprobaciones automáticas de arquitectura.

## [2.219.4] - 2026-12-20

### Fixed
- **Entrada estándar del trabajador de Codex en Linux** (codex-worker-stdin). Antes de iniciar `idd-worker`, el lanzador comprueba en el aislamiento del rol que un subproceso de Node recibe los datos y termina en tres segundos.
- Si la comprobación falla, el lanzador devuelve el trabajo a la sesión principal sin enviar la tarea al modelo. Se mantienen los permisos y todas las verificaciones pendientes.

**Verificación directa**: `node scripts/check.js` (5639 tests pasando, 0 fallos y 6 omitidos), contraprueba sobre la base y siete comprobaciones automáticas de arquitectura.

## [2.219.3] - 2026-12-20

### Fixed
- **Cobertura parcial de las revisiones de confianza en Codex** (codex-trust-scope). En Marketplace y en la instalación nativa, si las restricciones impiden completar la revisión, `review-trust` y `review-correction` para hallazgos de confianza comprueban los requisitos defensivos explícitos permitidos y separan lo verificado de lo pendiente en un informe sin aprobación.
- Las instrucciones se cargan solo con los dos revisores. El contexto permanente de Codex y la salida de los otros seis adaptadores se mantienen intactos.

**Verificación directa**: `node scripts/check.js` (5638 tests pasando, 0 fallos y 6 omitidos), comprobaciones de arquitectura y comparación de los siete destinos generados.

## [2.219.2] - 2026-12-20

### Fixed
- **Selección de modelos en el plugin de Codex** (codex-model-catalog). `ospec-agent --models` muestra los modelos visibles y los esfuerzos compatibles hasta `xhigh`. Antes de lanzar cada rol, el plugin vuelve a consultar el catálogo y detiene la ejecución si no puede validarlo o si la elección ya no está disponible.
- Si desaparece el modelo de un perfil, la sesión puede justificar una subida para esa tarea con `--upgrade-from`. Se conserva el esfuerzo mínimo y el perfil guardado queda intacto.

**Verificación directa**: `node scripts/check.js` (5637 tests pasando, 0 fallos y 6 omitidos), comprobaciones de arquitectura y consulta del catálogo real con el lanzador empaquetado.

## [2.219.1] - 2026-12-20

### Fixed
- **Bloqueo fail-closed ante fallos de arranque del guard `PreToolUse` y diagnóstico en `ospec doctor`** (E1.173, hook-launch-fail-closed):
  - `scripts/lib/target-transform.js` configura `onFailure: "block"` en `PreToolUse` para Claude Code (2.1.295+) y `failClosed: true` en los hooks de protección de Cursor, bloqueando siempre llamadas (también en sesiones interactivas) cuando el lanzador no arranca o agota su plazo; `docs/target-capabilities.md` declara los límites por adaptador.
  - `scripts/lib/ospec-doctor.js` comprueba la política `onFailure: "block"` de Claude Code, valida `failClosed: true` en `hooks.json` de Cursor y sondea únicamente el comando de `node` reconocido sin intérprete de órdenes (informando `hook-responds` con error y remedio cuando falta `node` en `PATH`).
  - Los fallos de carga en `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/pre-tool-use.js` y `scripts/hooks/post-tool-use.js` retienen la salida de forma fail-closed, y el plazo de `git` (`scripts/hooks/lib/git-state.js` e `internal/hooks/pretooluse.go`) cabe en 3 s dentro del presupuesto del lanzador en Node y Go.

**Verificación directa**: `node scripts/check.js` (5636 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release 735c795ca5b8a307122582584f6065c65d48b779`, 8 comprobaciones de arquitectura, puerta Go (`gofmt`, `go vet ./...`, `go test ./...`) y revisión `trust-review` aprobada (`ev-11`).

## [2.219.0] - 2026-12-20

### Added
- **Pausa y reanudación explícita de cambios IDD (`ospec pause` / `ospec resume`)** (F25, idd-change-pause):
  - El CLI registra `pause_reason` en el estado local de un cambio abierto sin alterar gates, evidencias ni intentos de revisión; `ospec status` y `ospec next` identifican la pausa (con escape visible de controles C1/BiDi en salida de texto) y dejan disponibles las comprobaciones manuales hasta la reanudación explícita.
  - Los hooks `SessionStart` y `Stop` en Node y Go respetan la pausa por árbol de trabajo, excluyen sus gates del aviso de `Stop` para otros cambios y muestran el comando de reanudación sin inyectar el motivo libre en el contexto.
  - `ospec pause` y `ospec resume` rechazan con `run-active` bajo `OSPEC_AUTO_SESSION` o mientras un run automático activo posee el cambio (incluidos los turnos iniciales con `change: null`); `ospec auto resume` rechaza con `change-paused` sobre cambios pausados y el conductor detiene la ejecución de forma fail-closed si un cambio aparece pausado en disco.

**Verificación directa**: `node scripts/check.js` (5630 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release 1589b32d3f598069a8e907fdb1db802016198369`, 15 comprobaciones de arquitectura, 219 pruebas de compatibilidad de migración, puerta Go (`gofmt`, `go vet ./...`, `go test ./...`) y revisión `trust-review` aprobada (`ev-17`).

## [2.218.7] - 2026-12-20

### Fixed
- La sesión principal de Codex elige el modelo y el esfuerzo de cada tarea para el explorador, el trabajador y los seis revisores del marketplace. El lanzador exige ambos valores, comprueba los mínimos del perfil guardado y limita el esfuerzo a `xhigh` (idd-external-block).
- El lanzador distingue un rol que no arrancó de uno que falló o agotó el plazo. Cuando se necesita una decisión para continuar, la sesión registra el motivo y la condición de reanudación. La revisión sigue pendiente.
- La prueba de heartbeat de Go inicia el segundo escritor cuando el primero ya tiene el bloqueo. Se elimina la espera fija de 20 ms que permitió invertir el orden en Windows en la PR #674 (lock-heartbeat-start-order).
- Si Windows deniega el acceso al separar la caché del plugin temporal, la prueba del marketplace espera un segundo y comprueba que la misma versión sigue activa antes del único segundo intento. Un error persistente sigue deteniendo la prueba (codex-windows-cache-detach).

**Verificación directa**: `node scripts/check.js` (5622 tests pasando, 0 fallos y 6 omitidos), ocho comprobaciones de arquitectura, lanzamiento de ocho roles con CLI simulada, instalación y retirada en dos perfiles temporales con Codex CLI 0.179.0, `gofmt`, `go vet ./...`, `go test ./...` y prueba de heartbeat con el detector de carreras y en Wine.

## [2.218.6] - 2026-12-20

### Fixed
- La prueba de sesión de Codex se ejecuta en serie para que el hook `Stop` disponga de sus cuatro segundos sin competir con la batería paralela (codex-windows-session-checks).
- Si Windows deniega el acceso al separar la caché del plugin durante la prueba de instalación, la prueba comprueba que la misma versión sigue activa antes de volver a retirarla una sola vez. El instalador de usuario conserva su comportamiento.

**Verificación directa**: `node scripts/check.js` (5621 tests pasando, 0 fallos y 5 omitidos), instalación y retirada con Codex CLI 0.179.0 en perfiles temporales y prueba de recuperación con Node de Windows bajo Wine.

## [2.218.5] - 2026-12-20

### Fixed
- Los seis hooks del plugin de Codex en Windows invocan el Node incluido con el operador `&` de PowerShell. Se conservan las comillas en ambas rutas y `SessionStart` vuelve a aportar el contexto IDD (#670, codex-hooks-powershell).
- La prueba de instalación ejecuta el comando de `SessionStart` del manifiesto. La regresión comprueba la sintaxis de los seis comandos con y sin espacios en la ruta. Se ejecuta en serie para evitar que otros procesos agoten su plazo de 30 segundos.

**Verificación directa**: `node scripts/check.js` (5619 tests pasando, 0 fallos y 5 omitidos), análisis de los seis comandos con PowerShell 7.7.1 e instalación en perfiles temporales con Codex CLI 0.179.0.

## [2.218.4] - 2026-12-19

### Fixed
- El instalador de Codex conserva las mayúsculas y minúsculas de la URL registrada al actualizar el catálogo oficial. Codex ya puede actualizar también un origen registrado como `snakeblack/ospec-workflow` sin eliminar el catálogo ni cambiar las preferencias del usuario (codex-marketplace-source-case).
- La guía de Codex explica cómo recuperar la copia local del catálogo si se conserva la configuración y se pierde la caché.

**Verificación directa**: `node scripts/check.js` (5617 tests pasando, 0 fallos y 6 omitidos), instalación y reinstalación desde `release` con Codex CLI 0.179.0 y un catálogo oficial registrado en minúsculas.

## [2.218.3] - 2026-12-19

### Changed
- El instalador global de Codex usa el catálogo de la rama `release` y reutiliza el plugin compatible. Incluye IDD con explorador, worker y seis revisores. SDD queda disponible por separado en la instalación nativa explícita.
- El plugin aporta las instrucciones mediante `SessionStart` y conserva los archivos personales y del proyecto. La migración comprueba los archivos nativos y crea una copia antes de retirar los elementos propios. Se detiene si encuentra cambios locales incompatibles o una instalación con SDD sin una elección explícita.
- El paquete distribuye Node con su licencia para Linux y macOS en x64 y arm64 y para Windows x64. La validación prueba la instalación en perfiles vacíos y configurados en los tres sistemas. Las pruebas de permisos sujetas a plazo se ejecutan en serie.
- La auditoría de las prácticas de configuración añade al bloque F del roadmap las fichas E1.173 a E1.195 y un análisis fechado con la evidencia de cada práctica (roadmap-setup-audit).

### Fixed
- La instalación de Codex admite el enlace compartido de `AGENTS.md` en `.agents`, respeta la configuración personal y comprueba Engram consultando su propio catálogo (codex-setup-warnings).
- El instalador desactiva en Codex el mod exclusivo de Claude Code. El catálogo de Codex usa sus propios hooks y devuelve el JSON de inicio que espera la CLI.
- La generación del catálogo elimina las referencias a SDD de las instrucciones y de la política de modelos también con finales de línea de Windows. El lanzador Unix conserva LF.
- La regeneración de un destino en Windows conserva los archivos personales en rutas con caracteres como `ñ`, incluso con Node 22.

**Verificación directa**: `node scripts/check.js` (5617 tests pasando, 0 fallos y 6 omitidos), instalación y ejecución de roles con Codex CLI 0.179.0 en Linux y pruebas del paquete de Windows x64 bajo Wine.

## [2.218.2] - 2026-12-19

### Fixed
- Hacer efectivo el modo inferido de modelo y effort al lanzar subagentes en los 7 targets (inferred-subagent-model-enforcement)
  - **Antigravity en modo inferido**: `models.yaml` pasa `tiers.premium.antigravity` a `inherit` para que los seis revisores (`review-*`) y las fases SDD `premium` omitan `model:` por defecto y respeten el parámetro `Model` de `invoke_subagent` (conservando `cheap: flash` y bajando 11 B el baseline de cada revisor en Antigravity). Verificado en vivo en `agy 1.6.1`: `review-trust` sin `model:` ejecutó `gemini-4-neon-xhigh` desde una sesión padre `gemini-helium-low`.
  - **Precedencia y vocabulario en los 7 targets**: verificado en vivo en Claude Code `2.1.346` que `Agent(model, effort)` manda sobre el frontmatter `model: opus`/`effort: high`. `scripts/lib/model-vocabulary.js` añade `agentEffortField: "reasoning-effort"` a `github-copilot` (verificado en `copilot help agents` `1.0.125`, emitido por `target-profiles/github-copilot.js` y limpiado por `target-transform.js`) y `staticOverridesLaunch: true` a `antigravity` y `codex`; `reportModels` (`install-output.js`) y `ospec doctor` (`subject: precedence`) avisan cuando `--model` o `--profile` escriben campos estáticos que fijan techo además de suelo.
  - **Criterio multifactorial y documentación**: `skills/idd/references/delegation.md` fija la matriz multifactorial dentro de los límites de ADR 0018 (suelo `tier` y tope `xhigh`, nunca `max`) prohibiendo `inherit` ciego o alias genéricos cuando el host admite modelo y effort al lanzar; actualizados `docs/target-capabilities.md`, `docs/model-routing.md`, `handbook/agentes/modelos.md`, `REQ-generator-029`, `REQ-idd-036` y el roadmap (E1.172).

**Verificación directa**: `node scripts/check.js` (5597 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release 0dac89e236c51e86e858420f7eacb59bc6fdfc8c` y verificación en vivo de precedencia en Antigravity (`agy 1.6.1`) y Claude Code (`2.1.346`).

## [2.218.1] - 2026-12-19

### Fixed
- Ampliar el guard de ficheros del CLI en `PreToolUse` para denegar escrituras, movimientos y borrados desde órdenes de shell en Node y Go (cli-owned-shell-guard)
  - **Rutas y ancestros protegidos**: el guard común de shell cubre `idd/<id>/state.yaml`, `idd/archive/**`, `.ospec/review-receipts/**` y `.ospec/turns`, así como borrados y movimientos sobre los directorios ancestro `idd`, `idd/<id>`, `idd/archive`, `.ospec` y `.ospec/review-receipts`, manteniendo libres las lecturas (como `cat idd/archive/x/change.md`) y los argumentos citados en prosa.
  - **Catálogo POSIX, cmd y PowerShell**: reconoce redirecciones (`>`, `>>`, `&>`, `>|`, `<>`, `1>`, `2>`), `rm`, `rmdir`/`rd`, `unlink`, `del`/`erase`, `mv`, `move`, `ren`/`rename`, `cp`, `copy` (solo destino, incluyendo `-t`/`--target-directory`, clusters cortos y `-Destination`, con rutas de unidad Windows `-tC:/...`), `install`, `ln`, `sed -i`, `tee`, `touch`, `truncate`, `dd of=`, `git rm`/`git mv` (con `-C` y `--work-tree`), `find -delete`/`-exec` y cmdlets/alias de PowerShell (`Remove-Item`, `Move-Item`, `Copy-Item`, `Rename-Item`, `Set-Content`, `Add-Content`, `Out-File`, `Clear-Content`, `New-Item`, `Tee-Object`).
  - **Shells anidados, `cd` y paridad Node/Go**: inspecciona shells anidados (`sh`/`bash` con clusters POSIX antes de `-c`, `pwsh -c`, `cmd` con switches concatenados `/d/c` y pegados `del/f/q`), sustituciones `$(...)`, wrappers (`env -iS`/`-iC`/`-iu`, `sudo -nu`/`-nD`) y rutas relativas tras `cd`/`Push-Location` hasta profundidad 2, espejado entre `scripts/hooks/lib/shell-file-access.js` e `internal/hooks/shellfileaccess.go` y verificado por el corpus compartido `internal/testdata/cli-owned-shell/cases.json` (REQ-hooks-029).

**Verificación directa**: `node scripts/check.js` (5593 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release 2edd3734906655bba1645d8bd4af99c100e35b8e`, revisión independiente de confianza (`ev-4`) y gate de Go (`gofmt -l cmd internal`, `go vet ./... && go test ./...`).

## [2.218.0] - 2026-12-19

### Added
- Perfiles de configuración guardados por usuario desde la TUI con el modelo y el effort de cada agente; «inferido», la elección de la sesión de E1.170, es el valor por defecto (agent-profiles-tui)
  - **Almacenamiento**: los perfiles viven en `~/.config/ospec/profiles.yaml` (`scripts/lib/user-profiles.js`), sin tocar `models.yaml`. Los nombres son `kebab-case` (1–32 caracteres), `inferido` es reservado y cada perfil fija modelo y effort (`low`, `medium`, `high` o `xhigh`, nunca `max`) o `inferido` por rol (`explorer`, `worker`, `reviewers`) como suelo escalable hasta `xhigh`.
  - **En ejecución**: `ospec next` y `ospec review` devuelven `saved_profile`, `model` y `effort_floor` junto a `tier` y `effort_cap: xhigh` (fuera de `request_digest`) cuando el perfil activo fija ese rol; con `inferido` o sin perfil rige ADR 0018 sin cambios.
  - **TUI e instaladores**: la TUI (`npm run setup:tui`, `internal/installer/` y el adaptador `scripts/configure/installer-adapter.js` con el subcomando `profile`) permite crear, editar, activar y borrar perfiles por teclado, y los siete instaladores aceptan `--profile <nombre>`. El generador escribe el modelo y el campo nativo de effort según `model-vocabulary.js` (`effort` en Claude, `model_reasoning_effort` en Codex, `variant` en OpenCode) y omite con aviso modelos no listados o hosts sin campo de effort.
  - **Diagnóstico y arquitectura**: `ospec doctor` muestra el perfil activo y avisa en inglés ante ficheros inválidos, modelos no listados o hosts sin campo de effort. ADR 0019 enmienda el ADR 0018 y actualiza REQ-idd-036.

**Verificación directa**: `node scripts/check.js` (5592 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release 7e8bfe418d4988aff889f2426249cdda2af49d47` y gate de Go (`gofmt -l cmd internal`, `go test ./... && go vet ./...`).

## [2.217.0] - 2026-12-19

### Added
- La sesión principal elige el modelo y el effort de cada agente que delega (el worker, `review-trust` y `review-correction`) según la tarea, dentro de unos límites que calcula `ospec`: el `profile` del bloque `delegation` y de las peticiones de `ospec review start` y `ospec review correct` lleva `tier`, el tier mínimo, `effort_cap`, siempre `xhigh`, y `reason`, y ya no lleva `effort`. Ningún perfil llega a `max`. (session-picks-agent-profile)
  - **Por qué**: un worker que solo editaba Markdown heredó el modelo y el effort de la sesión sin que nadie los eligiera, y el perfil daba `max` a todo cambio de riesgo alto y grande, aunque fuera mecánico. El tamaño es lo único que el CLI ve de la tarea; la sesión la conoce.
  - **Los límites**: el tier mínimo es el del agente en `models.yaml`, y el riesgo `high` lo sube a `premium`; los revisores siguen en `premium`. El tamaño del cambio ya no cambia el perfil y solo aparece en `reason`. Las líneas `dispatch` y `delegate:` acaban en `; profile <tier>, effort up to xhigh`, y la escala de effort del catálogo queda en `low`, `medium`, `high` y `xhigh`.
  - **La sesión**: elige modelo y effort dentro de esos límites, también por debajo de los suyos (con tier `session` nombra el modelo que pide la tarea, porque no dar ninguno lanza el agente con el suyo), y dice al usuario en una línea el agente, el modelo, el effort y el porqué. `ospec auto start --effort` sigue siendo la elección explícita del usuario para la sesión sin interfaz.
  - **Por host**: `docs/target-capabilities.md` dice qué fija cada uno al lanzar un subagente: Claude Code fija modelo y effort; Codex los dos, aunque el TOML del agente manda; VS Code solo el modelo; OpenCode, GitHub Copilot CLI, Antigravity y Cursor solo en la definición del agente, que se lanza como está definido.
  - ADR 0018 enmienda el ADR 0016. Los perfiles guardados desde la TUI, con el modelo y el effort de cada agente y el modo inferido por defecto, quedan como E1.171 `agent-profiles-tui`.

### Changed
- Llevar al roadmap los puntos del artículo «Rethinking Claude Code best practices», las fricciones del flujo IDD del 2026-12-18 y los pendientes de E1.158/E1.159, con un análisis fechado (roadmap-rethinking-practices-v2)

**Verificación directa**: `node scripts/check.js` (5576 tests pasando, 0 fallos y 6 omitidos) y una revisión independiente del diff, cuyos tres avisos y dos hallazgos menores se corrigieron antes de cerrar.

## [2.216.0] - 2026-12-19

### Added
- `bare-yes-no` rechaza también «claro», «dale», «venga», «adelante», «de acuerdo», «sí, claro» y otras respuestas hechas solo de palabras que dicen sí o no; `ospec next` da la orden literal que añade opciones a un gate `open-facts` abierto sin ellas, en todo tipo de cambio; `ospec auto` da a la sesión un turno para darlas antes de pararse, también ante un gate abierto con v2.214.0; y el diálogo de `ospec-workflow-mod` pregunta por el primer gate del cambio que nombra la orden de `ospec`, también si ya estaba abierto al empezar la sesión o se abrió detrás de otro, sin interrumpir por un cambio aparcado. (gate-options-followups)
  - **Por qué**: la revisión independiente de E1.158 dejó cuatro hallazgos menores, y el usuario quiso corregir también el que había aceptado: una ejecución automática se paraba ante un `open-facts` abierto por v2.214.0. Al retomar el cambio en una sesión nueva apareció un quinto: el diálogo no preguntaba por un gate que ya estaba abierto al empezar la sesión ni por uno abierto detrás de otro.
  - **`bare-yes-no`**: compara la respuesta sin mayúsculas, tildes ni puntuación, y rechaza la que solo está hecha de palabras que dicen sí o no. «Sí, como recomiendas.» sigue valiendo, porque señala la opción recomendada, y una respuesta igual a la etiqueta de una opción sigue nombrándola.
  - **La orden para dar opciones**: con un `open-facts` sin opciones, `next` da la orden `ospec record intent` completa. En una feature repite las categorías tal como se registraron y añade un `--option` por pregunta, por su categoría; en un bug, un refactor o un docs repite tipo, resumen y aceptación con un `--option` por pregunta, por su número.
  - **`ospec auto`**: ante un `open-facts` con preguntas sin opciones, el conductor da a la sesión un turno con el `how` de `next` para darlas y luego lo responde con la primera de cada pregunta; solo se para si siguen faltando. `user-decision` sigue parando para el usuario (ADR 0013).
  - **El diálogo de `ospec-workflow-mod`**: tras una llamada a `ospec`, pregunta por el gate que `next` pone primero en cada cambio que la llamada nombra con `--change` o, si no nombra ninguno, en el que acaba de abrir un gate; una vez mientras sigue abierto y muestra lo mismo, y de nuevo si recibe sus opciones o se vuelve a abrir. Un cambio aparcado con un gate abierto no abre su diálogo mientras se trabaja en otro.

### Changed
- El roadmap marca E1.159 `gate-options-followups` como hecho, con lo que se decidió en sus gates, y `docs/target-capabilities.md` recoge la prueba en vivo del diálogo en una sesión interactiva: el porqué sale como descripción de cada opción, la recomendada lleva «(recomendada)» y las etiquetas largas se leen enteras.

**Verificación directa**: `node scripts/check.js` (5575 tests pasando, 0 fallos y 6 omitidos), los 76 tests del mod con `claude plugin test` y la prueba en vivo del diálogo con tres gates `user-decision` respondidos por el usuario.

## [2.215.0] - 2026-12-18

### Added
- Cada pregunta de `open-facts` y `user-decision` nace con sus opciones, de 2 a 4, la recomendada primero y cada una con su porqué, y el chat, el diálogo de `ospec-workflow-mod` y `ospec auto` muestran las mismas en el idioma del usuario; los gates de aprobación preguntan en el diálogo con botones que dicen lo que aprueban, y un sí o un no sueltos no resuelven una pregunta con opciones (`bare-yes-no`). Se retira `ospec record recommendation`: las opciones se dan con `--option` al abrir la pregunta, y una ejecución automática con un gate `open-facts` abierto por v2.214.0 se para una vez para que lo responda el usuario (gate-dialog-options)
  - **Por qué**: con el diálogo de E1.82 el usuario solo veía Sí, No y «Answer in the chat», con la frase fija del CLI en inglés delante de cada pregunta, y un «Yes» resolvía una pregunta que pedía elegir entre varias opciones. Antes el agente daba en el chat las opciones, la recomendada y su porqué.
  - **Las opciones**: `ospec record intent` acepta `--option <categoría o número>="<etiqueta>: <porqué>"` y `ospec record gate --gate user-decision --open --reason <pregunta>` acepta `--option "<etiqueta>: <porqué>"`, de 2 a 4 por pregunta y la primera es la recomendada. Repetir la orden con el gate abierto las sustituye. El gate las guarda y `next` las devuelve en `pending_decision.options`.
  - **Las respuestas**: la respuesta a una pregunta con opciones es la opción elegida (`<pregunta> → <etiqueta>: <porqué>`) o el texto libre del usuario. Un sí, un no o un ok sueltos que no son la etiqueta de una opción se rechazan con `bare-yes-no`, que nombra cada pregunta afectada. Una pregunta sin opciones deja el gate para el chat y el agente recibe un aviso para darlas.
  - **El diálogo de `ospec-workflow-mod`**: muestra solo la pregunta y sus opciones, la recomendada primero y marcada, con el porqué como descripción de cada una, sin la cabecera ni la frase fija del CLI. Los gates de aprobación (abandono, cambio de tipo, ADR, operación irreversible, límite de revisiones, checks, contrato quitado y base movida) muestran su pregunta y dos botones que dicen lo que aprueban, en español o en inglés según el idioma de la sesión de Claude Code. Si el CLI rechaza lo contestado con `bare-yes-no`, el mod pasa las respuestas al modelo para que repregunte en el chat solo la que no vale. Lo que compara el diálogo antes de grabar solo lleva las opciones cuando el gate las tiene, así que un mod y un CLI de versiones distintas siguen entendiéndose en un gate sin opciones.
  - **`ospec auto`**: la respuesta delegada a `open-facts` es la opción recomendada de cada pregunta, con su porqué. Un bloqueo en una pregunta con opciones las guarda y `ospec auto status` las muestra, para saber qué nombrar en `resume --answer`.

### Removed
- `ospec record recommendation`: las opciones, con la recomendada primero, se dan con `--option` al abrir la pregunta. Una ejecución automática que, al actualizar, tenga abierto un gate `open-facts` de v2.214.0 con recomendaciones y sin opciones se para una vez para que lo responda el usuario; nada se corrompe y la versión anterior sigue leyendo el estado que escribe esta.

### Changed
- El roadmap marca E1.158 `gate-dialog-options` como hecho, con lo que se decidió en sus gates `open-facts` y `user-decision`, respondidos en el diálogo de `ospec-workflow-mod`.

**Verificación directa**: `node scripts/check.js` (5573 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release`, los 73 tests del mod con `claude plugin test` y una revisión independiente con contexto limpio, que dio dos hallazgos MAJOR y seis MINOR: se corrigieron los dos MAJOR y dos MINOR, y los otros cuatro quedaron anotados.

## [2.214.0] - 2026-12-18

### Added
- Un turno de ospec auto se corta por inactividad de su transcripción, con un tope duro alto de último recurso, y un turno cortado que avanzó el cambio o el árbol no cuenta como error del host (auto-turn-idle-cap)
  - **Los topes**: el tope fijo de 60 minutos medía cuánto duraba un turno, no si estaba atascado, y en E1.82 cortó dos turnos que trabajaban. Ahora un turno se corta cuando su transcripción lleva 15 minutos sin crecer, solo en Claude Code, cuyo stream-json escribe un latido cada 30 s con un Agent o un Bash en curso, o pasados 240 minutos en cualquier host. El error del turno dice qué tope saltó (`no output for <N> minutes` o `past the turn's limit of <M> minutes`)
  - **Las opciones**: `ospec auto start --turn-idle-minutes <n> --turn-max-minutes <n>` (enteros desde 1; la inactividad, menor que el tope si se pasan los dos). `run.json` las guarda solo si se pasan, `resume` las conserva sin cambiarlas y una ejecución anterior sin ellas usa los valores de su host. `--turn-idle-minutes` activa la inactividad en cualquier host
  - **El corte con avance**: un turno cortado cuya huella (el `state.yaml` del cambio, `git status` y `git diff HEAD`) cambió no cuenta como error del host. Pone a 0 los errores seguidos y los turnos sin avance, y la ejecución lo dice en una línea. Uno sin avance suma un error como antes, y un primer turno cortado sin sesión sigue parando la ejecución. El mensaje a la sesión no cambia. REQ-idd-031 y la documentación de `ospec auto` lo recogen
  - **Seguimiento** (auto-turn-cut-escalation): un corte o un `ospec auto stop` manda SIGTERM. Si el proceso no cierra en 5 s, recibe SIGKILL, y 2 s después el turno acaba sin su `close` y suelta los pipes que retiene un descendiente, así que un CLI que ignora SIGTERM ya no deja la ejecución `running` para siempre. Las lecturas de git del conductor llevan un búfer de 64 MiB, y una lectura de la huella que falla o desborda no prueba avance: el corte cuenta como error del host. Matar el grupo o el árbol de procesos queda fuera, porque cambia cómo llega Ctrl-C al hijo

### Changed
- El roadmap marca E1.157 como hecho, con lo que se decidió en su gate `open-facts`, respondido en el diálogo de `ospec-workflow-mod` con la fuente `user-dialog`

**Verificación directa**: `node scripts/check.js` (5564 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release` y una revisión independiente de fiabilidad en tiempo de ejecución, cuyo único hallazgo (WARNING) se corrigió en el seguimiento.

## [2.213.0] - 2026-12-18

### Added
- El mod ospec-workflow-mod abre en un diálogo de Claude Code el gate que queda abierto y registra la respuesta del usuario con la fuente nueva user-dialog, que el CLI acepta solo desde la llamada del mod (gate-dialog-provenance)
  - **El diálogo**: en una sesión con interfaz, tras una llamada Bash que ejecuta `ospec` y deja un gate recién abierto, el mod hace un `$.ui.ask` por pregunta del CLI antes de que el modelo lea el resultado. En `open-facts` y `user-decision` ofrece la recomendación; en los gates de aprobación, solo `Yes`; en todos, `Answer in the chat` y texto libre en Other. Al grabar, el resultado vuelve con las líneas pregunta → respuesta y la banda se relee
  - **La fuente `user-dialog`**: el CLI la acepta solo en `record gate --resolve`, con `OSPEC_GATE_DIALOG=1` en el entorno de la llamada del mod y con `--stdin`, que trae la respuesta y lo que mostró el diálogo como JSON; los argumentos solo llevan ids. Sin la marca responde `dialog-refused`, y en la intención ambigua y en las retracciones la rechaza siempre. La valla de turnos no la rebaja y el estado no gana campos
  - **Lo que no se graba**: Esc, `Answer in the chat`, una respuesta por inactividad (`afkTimeoutMs`), una sesión `-p`, otra respuesta que `Yes` en un gate de aprobación, un texto con un carácter de control, de formato o invisible, y un gate que cambió entre el diálogo y el registro (`gate-changed`, comparado en la misma escritura bloqueada). En esos casos el gate se queda para el chat con el aviso `ospec: gate <gate> on <change> left for the chat: <motivo>`
  - **El guard**: una regla DENY, en Node y en `internal/rules/rules.json` para Go, deniega al agente una orden que pase `--source user-dialog` o asigne `OSPEC_GATE_DIALOG`. Un script u otro rodeo todavía puede falsificar las dos, el mismo límite que ADR 0013, y la documentación lo dice
  - **Seguimiento** (gate-dialog-follow-ups): el respaldo `node <raíz>/scripts/ospec.js` ya no corre cuando la carpeta del plugin lleva `& | < > ^ % " ! ( )` o un carácter de control, que un `node` por lotes de Windows volvería a leer: no hay banda y el gate se queda para el chat. Siguen sin verificar en vivo un shim por lotes de `node` en Windows y lo que solo se ve en una sesión interactiva (sección 10 de `docs/target-capabilities.md`)
  - **Seguimiento** (gate-dialog-windows-test): el test del guard fija la plataforma de la lectura POSIX. En Windows, Bash lee la línea tal cual y deniega `--source 'user-dialog'` entre comillas, y el test lo comprueba

### Changed
- El roadmap gana E1.157 auto-turn-idle-cap, detrás de E1.82, y recoge el orden de la superficie de edición de E4.13, E1.85 y E1.87 en modo auto (auto-turn-idle-cap-roadmap)

**Verificación directa**: `node scripts/check.js` (5556 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release`, la puerta de Go, `claude plugin test` del mod en Claude Code 2.1.346 (66 pasando, 0 fallos) y las tres revisiones de confianza de E1.82, aprobadas con sus 6 hallazgos corregidos y validados.

## [2.212.0] - 2026-12-18

### Added
- El mod ospec-workflow-mod de Claude Code pinta una banda sobre el prompt con el cambio IDD abierto, su nivel de riesgo, sus obligaciones pendientes y el gate abierto, leída de ospec status --json, y avisa cuando se abre un gate o falla un check (E1.81) (claude-mod-change-band)
  - **La banda**: una fila por cambio abierto, por id, hasta 3 y después `+N more`: `ospec · <change> · risk <level> · pending <ids> · gate <id> · failing <check>`, en inglés como el CLI, sin las partes vacías y recortada al ancho de la banda. Sin cambio abierto no aparece. El mod relee `ospec status --json` al arrancar la sesión, tras cada llamada Bash que ejecuta el CLI (del hilo principal o de un subagente) y, de respaldo, al final de cada turno, con un tope de 10 s. Sin `ospec`, lento o con una salida ilegible, la banda queda vacía y el resultado de la herramienta no cambia
  - **Avisos**: `ospec: gate <gate> open on <change>` y `ospec: check <name> failed on <change>`, por `$.ui.notify` o, donde no se envía, por `$.ui.toast`. La primera lectura de cada carga es la base y no avisa, así que una reanudación o una recarga no repiten nada. Una lectura da hasta 4 avisos; desde 5, da 3 y una línea con la cuenta del resto, contra las ráfagas de notificaciones que podría lanzar un `state.yaml` versionado
  - **De dónde sale `ospec`**: primero el del PATH, porque los procesos de un mod no reciben el `bin/` de los plugins; si ese no se puede ejecutar, `node <raíz>/scripts/ospec.js` del plugin `ospec-workflow`. La raíz la guarda el hook `plugin.register` solo cuando los hooks de debajo admiten el plugin, y el mod solo la usa si `engine.plugins` lista `ospec-workflow` como `enabled`; si no puede confirmarlo, no la ejecuta
  - **Lo que llega a la terminal**: la banda y los avisos solo muestran ids `[A-Za-z0-9_-]+`, así que un `state.yaml` versionado no lleva secuencias de escape ni marcas bidi a la terminal
  - **`ospec status --json`** gana por cambio `failing_checks`: los checks cuya última ejecución de `ospec check` falló, omitido cuando está vacío. El texto de `status` no cambia
  - **Resumen de sesión**: el de PreCompact gana `## Risk level` tras `## Intent`, en Node y en Go, con `None` mientras el intent es ambiguo
  - **Pruebas**: los tests del mod van con `claude plugin test`. La sección 10 de `docs/target-capabilities.md` anota lo probado en vivo con `claude -p`, `/reload-plugins` y un mod juez en Claude Code 2.1.337 y 2.1.346, el límite que la API no cierra (una copia de `ospec-workflow` de otra carpeta admitida por un juez por encima sin `next(e)`) y lo que solo se ve en una sesión interactiva. Las specs de `idd`, `hooks` e `install` quedan al día
  - **Seguimiento** (claude-mod-band-follow-ups): con exactamente 4 avisos nuevos salía `1 more gates opened or checks failed` en vez del cuarto, y un juez que rechazaba `ospec-workflow` solo en una recarga dejaba la raíz de la admisión anterior. Los dos quedan corregidos antes de esta versión

**Verificación directa**: `node scripts/check.js` (5552 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release`, `claude plugin test` del mod en Claude Code 2.1.346 (27 pasando, 0 fallos) y las tres revisiones de confianza de E1.81, aprobadas con sus 5 hallazgos corregidos y validados.

## [2.211.0] - 2026-12-17

### Added
- Plugin compañero opcional ospec-workflow-mod (solo mods de Claude Code) en el marketplace ospec-tools, que avisa de que está activo con OSPEC_CLAUDE_MOD y que ospec doctor muestra; con las pruebas en vivo de la API de mods anotadas con su versión de Claude Code (E1.80) (claude-mod-companion)
  - **El mod**: `ospec-workflow-mod` es el segundo plugin de `ospec-tools` y solo se instala a mano, con `claude plugin install ospec-workflow-mod@ospec-tools`, que trae también `ospec-workflow` por su dependencia. Al arrancar la sesión da a `OSPEC_CLAUDE_MOD` su versión. ospec funciona igual sin él, con una Claude Code anterior a 2.1.286 o con `--safe-mode`
  - **Compatibilidad**: su `hooks.json` lleva `"hooks": {}` junto a `modules`. Con solo `modules`, Claude Code 2.1.200 a 2.1.240 marca el plugin `hook-load-failed`; con el registro vacío lo carga sin error e ignora el módulo
  - **Build**: el marketplace publica el mod con la versión del plugin principal, sin un manifiesto más que versionar. La entrada de `ospec-workflow` no cambia. No se publican los tests del mod ni los tipos y el `tsconfig.json` que Claude Code escribe junto a un mod que carga desde una carpeta
  - **`ospec doctor`**: la comprobación `claude/claude-mod` da `ok` con la versión cuando la variable está en su entorno (lanzado desde la sesión, con `! ospec doctor`) e `info` con la causa y la acción cuando el mod está instalado sin ella. Sin el mod no aparece. Nunca avisa ni falla
  - **Pruebas en vivo**: la sección 10 de `docs/target-capabilities.md` recoge cada prueba con su versión de Claude Code:
    - Carga del módulo: falla hasta la 2.1.240, queda tras un flag de 2.1.246 a 2.1.285 y funciona por defecto desde la 2.1.286.
    - `$.env.set` llega a Bash.
    - `sec-default` está inactivo en el plan Max.
    - `dependencies` instala la dependencia y `--safe-mode` no carga el mod.
    - Unas `answers` que escribe el modelo no se saltan el diálogo.
    - `$.ui.ask` no se resuelve por inactividad, y `afkTimeoutMs` marca un diálogo que se cerró por inactividad.
    - `agentId` es fiable con agentes en segundo plano.
    - `$.process.spawn` aguanta más de 10 minutos.

    Las fichas E1.81, E1.82 y E1.85 a E1.87 recogen lo que les afecta
  - **Tests**: los del mod usan `claude plugin test`. El e2e valida el mod publicado con `claude plugin validate --strict` y corre sus tests. REQ-install-048 y REQ-idd-019 quedan al día

**Verificación directa**: `node scripts/check.js` (5551 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release`, e2e de `claude plugin validate --strict` y `claude plugin test` en Claude Code 2.1.337 y 2.1.346, y `ospec doctor --target claude` desde una sesión de Claude Code 2.1.346 con el mod cargado: `claude/claude-mod` `ok`.

## [2.210.0] - 2026-12-17

### Added
- Un nombre de modelo que el host no conoce ya no bloquea la instalación: el agente usa el modelo de la sesión, Antigravity admite alias nuevos sin esperar a una versión de ospec, el instalador de OpenCode omite con aviso el modelo retirado, `ospec doctor` avisa de un modelo retirado con el arreglo `--model <tier>=<nuevo>` y `ospec auto` admite `max` y `ultra` en Codex (E1.156) (model-vocabulary-as-data, model-vocabulary-fixes)
  - **Vocabulario como dato**: los alias de modelo y los niveles de effort de cada host viven en una entrada por host de `scripts/lib/model-vocabulary.js`, que viaja en el runtime. Ningún validador lleva ya una lista de nombres. El mapa del usuario (`~/.config/ospec/models.yaml`) solo exige una línea de 1 a 200 caracteres, así que un valor desconocido ya no invalida el fichero entero. El formato no cambia, y un mapa de una versión anterior se lee y se reescribe igual
  - **Antigravity**: un valor con forma de alias (letras y `_`, en minúsculas) se escribe aunque ospec no lo conozca, y uno sin esa forma, o `inherit`, deja el agente sin `model`, con el modelo de la sesión. El resumen del instalador muestra lo que de verdad se escribe (`heredado` en un tier sin `model`) y avisa con el arreglo de un valor sin forma de alias y de un alias que el dato no conoce. Una versión anterior de ospec ignora un mapa con un alias nuevo de Antigravity, y con él lo asignado a los demás hosts: actualiza ospec en todos los hosts o quita ese tier con `--model <tier>=`
  - **OpenCode**: el instalador consulta `opencode models --standalone`, que usa un servidor privado que termina con la orden y no cambia la configuración del host. Omite con aviso un modelo que falta en la lista de un proveedor que sí aparece en ella. Escribe tal cual el modelo de un proveedor que la lista no nombra, porque antes de `opencode auth login` solo salen los gratuitos, y también los nombres cuando no puede listar. Solo cuentan las líneas `<proveedor>/<modelo>`
  - **`ospec doctor`**: la comprobación `models` da `warn` por cada modelo del mapa que el host ya no lista, con `npm run setup:<target> -- --model <tier>=<nuevo>`. Da `info` cuando el host no lista sus modelos (Claude, Codex, Cursor, VS Code y Copilot), cuando su CLI no está, falla o tarda más de 30 s, y cuando el proveedor del modelo no aparece en la lista, en este caso con la orden de login. En Antigravity compara con los alias del dato. Un mapa que no se puede leer da un único `warn`
  - **`ospec auto --effort`**: lee los niveles del dato. Codex suma `max` y `ultra`, que su referencia de configuración nombra según el modelo y el cliente, y conserva `minimal`
  - **Documentación**: el ADR 0017 amplía E4.12. `docs/target-capabilities.md` documenta el caso de cada target: dónde vive su vocabulario, cómo lo comprueba `doctor` y qué pasa con un nombre desconocido. REQ-generator-029, REQ-install-020, REQ-idd-019 y REQ-idd-031 quedan al día
  - **Tests**: ningún test de los instaladores lee ya el mapa real del usuario ni lanza el `opencode` del PATH

### Changed
- El roadmap añade E1.156 model-vocabulary-as-data, la estrategia para que el perfil de E1.94 no se quede desfasado cuando los hosts sacan modelos con otros nombres o versiones, delante de E1.80 (model-vocabulary-roadmap)

**Verificación directa**: `node scripts/check.js` (5542 tests pasando, 0 fallos y 6 omitidos), `node scripts/check.js --release`, review de código independiente con sus cuatro hallazgos corregidos, y `ospec doctor` contra OpenCode 2.5.1 real con un mapa temporal: `warn` del modelo retirado, `info` del proveedor sin configurar y ningún servicio de OpenCode vivo al terminar.

## [2.209.1] - 2026-12-17

### Fixed
- Cuatro defectos del nivel de riesgo (E1.79) y del perfil de ejecución (E1.94) que encontró una verificación de punta a punta del plugin instalado (risk-profile-fixes)
  - **`ospec status`**: la línea de texto de cada cambio muestra su nivel tras el tipo (`risk: high`, o `risk: -` si la intención es ambigua). Antes solo salía con `--json`, aunque REQ-idd-011 dice que `status` lo lista
  - **Suelo del perfil en OpenCode, Codex y Copilot**: sus instaladores copian `models.yaml` junto al runtime (`~/.config/opencode`, `~/.codex/ospec-workflow` o `.codex/ospec-workflow`, y `~/.copilot`) y lo registran en su manifiesto de propiedad, como ya hacían Claude, Antigravity y Cursor. Sin el fichero, el suelo contaba como `session`, el perfil de `review-trust` podía salir por debajo de su `premium` real y la telemetría de SubagentStop anotaba `unknown`. Un `models.yaml` ajeno en esa ruta se sustituye como cualquier fichero del runtime, y se restaura si la instalación falla
  - **`ospec record risk`**: al subir el nivel, el texto lo nombra (`recorded risk on <id>; risk high`). Si no registra nada, dice el nivel vigente y lo que lo sostiene (`no change: the risk of <id> is already standard (kind bug)`), en lugar de un «already recorded» cuando nunca se registró nada
  - **Tamaño del perfil**: las grafías de una misma ruta (`./a`, `a/./b`, `a//b` y la barra final) cuentan como un solo fichero para el umbral de 10. `state.yaml` no cambia

### Changed
- El roadmap anota E1.155 `cite-plan-path-spelling`: una cita se rechaza con `cite-outside-plan` cuando el plan declara el mismo fichero con otra grafía (risk-profile-fixes)

**Verificación directa**: `node scripts/check.js` (5520 tests pasando, 0 fallos y 6 omitidos).

## [2.209.0] - 2026-12-17

### Added
- Perfil de ejecución por encargo: el CLI calcula el tier y el effort con los que se lanza el worker y los revisores a partir del nivel de riesgo y del tamaño del cambio; `models.yaml` queda como suelo y el perfil solo sube (E1.94) (execution-profile-by-risk)
  - **Por qué**: cada agente tenía un tier fijo que no miraba el cambio. Un cambio de riesgo alto o muy grande se construía y se revisaba con el mismo modelo y el mismo effort que uno pequeño
  - **La tabla**: `execution_profile` en `internal/iddsession/catalog.json`, junto a `risk_table`. Un cambio es grande con más de 10 ficheros entre el plan y el diff, o más de 400 líneas de diff. `passive`, y `standard` no grande, dejan el suelo sin effort; `standard` grande lleva effort `xhigh`; `high` sube el tier a `premium` (el worker pasa de `session` a `premium`) con effort `xhigh`, o `max` si además es grande. El effort usa una escala neutra, `low` < `medium` < `high` < `xhigh` < `max`, y un corpus en `internal/testdata/execution-profile/` fija el perfil de cada agente
  - **Salida**: `ospec review start` y `ospec review correct` devuelven `profile`, con `tier`, `effort` cuando sube y `reason`, en la petición de review y en la de validación, y el bloque `delegation` lo devuelve para el worker. El perfil se calcula en cada lectura, no se guarda en `state.yaml` y queda fuera del `request_digest`. Las líneas `dispatch` y `delegate:` acaban en `; profile <tier>/<effort>`
  - **Subirlo**: el modelo solo lo sube subiendo el nivel con `ospec record risk`, que ya rechaza bajarlo
  - **Lanzarlo**: `delegation.md` de la skill idd dice que el agente se lanza con el modelo de ese tier y ese effort donde el host los fija al lanzar, como Claude, y nunca con un effort por debajo del de la sesión. Donde el host no los fija, el agente se lanza como está definido. `ospec auto start --effort` sigue siendo el effort de la sesión headless
  - **Arquitectura**: el ADR 0016 enmienda la frase del ADR 0014 según la cual el worker lleva siempre el modelo de la sesión. REQ-idd-036 describe el perfil

### Changed
- El roadmap marca E1.94 como hecho y abre E1.154 `execution-profile-sdd-go`, con las fases de SDD y el cálculo en Go, al final del bloque C, detrás de E1.88 (execution-profile-by-risk)

**Verificación directa**: `node scripts/check.js` (5511 tests pasando, 0 fallos y 6 omitidos) y la puerta de Go (`gofmt -l`, `go vet ./...` y `go test ./...`) en verde.

## [2.208.0] - 2026-12-17

### Added
- Nivel de riesgo `passive`, `standard` o `high` que calcula el CLI en cada cambio IDD, visible en `next` y `status`, que `check` solo sube y el modelo puede subir con una razón pero nunca bajar (E1.79) (risk-level)
  - **Por qué**: la proporcionalidad estaba repartida en piezas sueltas. Un nivel único es lo que leerán las lentes de review (E1.59), el verificador (E1.83), la prueba de preservación (E1.84) y el perfil de ejecución (E1.94)
  - **La tabla**: `passive` para `docs`, `standard` para los demás tipos y `high` con `public-contract`, `persistent-data` o `security-boundary`. Está en `internal/iddsession/catalog.json`, y JS y Go calculan el nivel con ella en cada lectura. Un corpus en `internal/testdata/risk-level/` fija el nivel en los dos lenguajes
  - **Subirlo**: `ospec record risk --change <id> --level <standard|high> --reason <texto>`. `state.yaml` guarda solo esa subida, en `risk_raise`, y los estados sin el campo siguen siendo válidos. Repetir el nivel vigente no cambia nada, y `passive` no se nombra
  - **Bajarlo**: se rechaza con `risk-lowered`, el nivel vigente y lo que lo sostiene. Solo una retracción baja la parte que dan las señales, y la subida del modelo no baja nunca
  - **Salida**: `next`, `status`, `signals` y `record` devuelven `risk`, con el nivel y su causa. La línea de texto de `signals` y `record` añade `; risk <nivel>` tras `; floor <x>`, que no cambia
  - **Lectores**: la pregunta obligatoria de un feature (E1.75) pasa a leer `high`, también cuando lo sube el modelo, en el CLI y en los hooks. La delegación sigue fuera en `docs` y `passive`, con el mismo resultado que antes

### Changed
- El roadmap aparca, hasta que el usuario diga, la paridad de OpenCode que queda (E1.144 a E1.153) y los ítems de Cursor, Codex y Copilot (E1.123, E1.111 tramos 6 y 7 y E1.122). El bloque C sigue por E1.79 (risk-level)

**Verificación directa**: `node scripts/check.js` (5506 tests pasando, 0 fallos y 6 omitidos), la puerta de Go (`gofmt -l`, `go vet ./...` y `go test ./...`) en verde y la review de confianza aprobada sin hallazgos.

## [2.207.1] - 2026-12-17

### Changed
- El roadmap anota en E1.30 el flake de Windows en main tras v2.207.0: un test de pre-tool-use-auto.test.js recibió deny por ETIMEDOUT del lanzador, por contención en la fase paralela, y el siguiente paso posible es pasar los tres tests auto a SERIAL_TESTS o darles más plazo solo en los tests (windows-flake-auto-permission)
- El roadmap añade la paridad de OpenCode 2.x con Claude, de E1.143 a E1.153, por delante de E1.123 (opencode-parity-roadmap)
  - **Por qué**: el usuario pidió OpenCode 2 a la par de Claude, que funcione en Linux y sobre todo en Windows, y un instalador robusto
  - **La auditoría**: `docs/analysis/2026-12-16-opencode-parity-audit.md` recoge 17 hallazgos (O-1 a O-17) con su evidencia. Salen de una revisión del código, de la documentación y el changelog de OpenCode 2.x, y de una prueba en vivo con OpenCode 2.5.1 en Linux
  - **Los ítems**: el contexto de inicio en `opencode run --standalone`, los permisos de los agentes, el tiempo límite del hook, el respaldo interpretado sin binario (ADR 0010), la escritura segura de la configuración, `ospec auto` en Windows, `doctor`, los subagentes en segundo plano, la desinstalación y el router, los eventos que faltan y una e2e con la CLI real en CI. Windows se verifica solo en CI

### Fixed
- En OpenCode 2.x, los cambios IDD abiertos llegan al modelo en el primer turno también con `opencode run --standalone` en frío, como lo lanza `ospec auto` (E1.143) (opencode-session-start-race)
  - **Por qué**: en 2.5.1, OpenCode publica `session.created` antes de que el plugin se suscriba a los eventos, así que `session-start` no corría (hallazgo O-1 de la auditoría de paridad)
  - **El arreglo**: el plugin registra el hook `prompt` de `ctx.session`. En el primer prompt de cada sesión raíz que ninguno de los dos caminos inició en el proceso, corre `session-start` e inyecta la entrada de instrucciones `ospec-open-changes`. Un subagente, una sesión ilegible o un runtime sin entradas de instrucciones no reciben nada por ese camino. Una sesión reanudada en un proceso nuevo recibe la lista otra vez, y la entrada con la misma clave sustituye a la anterior. `validate-opencode.js` exige el hook
  - **Verificado en vivo** en OpenCode 2.5.1 en Linux, en frío y al reanudar. Windows queda sin verificar en vivo

**Verificación directa**: `node scripts/check.js` (5496 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.207.0] - 2026-12-15

### Added
- `ospec auto start --effort <nivel>` fija el effort de cada sesión de la ejecución, también al reanudar (E1.141) (auto-effort)
  - **Por qué**: ninguna ruta de Claude fijaba el effort; `ospec auto` no tenía `--effort` y `claude -p` usaba el de Claude Code o el de los ajustes del usuario (hallazgo H-8 de la auditoría E4.19)
  - **Por host**: `--effort` en Claude Code y Antigravity, `-c model_reasoning_effort=<nivel>` en Codex y `--reasoning-effort` en GitHub Copilot, con los niveles que lista la ayuda de cada CLI. En Cursor y OpenCode, que llevan el effort en el nombre del modelo, se rechaza y se pide ponerlo en `--model`
  - **Rechazo**: un nivel que el host no admite, o un host sin effort, se rechaza con `invalid-effort` antes de crear la ejecución. Sin `--effort` los argumentos de cada turno no cambian

### Changed
- El roadmap saca a ítems propios lo que queda de la auditoría E4.19: E1.141 `auto-effort` (H-8, antes en E1.94) y E1.142 `design-system-generic-styles` (P-14 y P-15, antes en E1.99), detrás de E1.140. H-9 no pide código: `scripts/measure-session-context.js` ya da el modelo de cada ventana (audit-remainder-roadmap)

### Fixed
- La skill `design-system` reconoce los estilos genéricos que producen hoy los modelos, y sus ejemplos solo piden sus tres modos (E1.142) (design-system-generic-styles)
  - **Por qué**: su lista de «AI Slop Detection» no recogía los patrones actuales, y sus ejemplos usaban `generate --palette` y `slop-check`, que nada define (hallazgos P-14 y P-15 de E4.19)
  - **El arreglo**: la lista suma nueve patrones (tipografía y paleta por defecto, texto con degradado, emojis como iconos, rejillas de tarjetas iguales, sombras y bordes de acento, fondos decorativos, prueba social inventada y texto de relleno), y los ejemplos pasan a peticiones en lenguaje natural que nombran el modo 1, 2 o 3. La versión propia de la skill, sin texto de ECC, sigue en E1.99

**Verificación directa**: `node scripts/check.js` (5492 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.206.0] - 2026-12-15

### Added
- La sesión registra el mensaje de commit del cambio con `ospec record commit-message`, que el CLI valida, y `ospec auto` confirma con él el cambio cerrado (E1.140) (auto-commit-message)
  - **Por qué**: los commits de `ospec auto` eran `<tipo>: <resumen>`, sin ámbito ni cuerpo, y en las entregas del 2026-12-15 se reescribieron todos a mano
  - **La orden**: `ospec record commit-message --change <id> --subject "<tipo>(<ámbito>): <resumen>" [--body "<cuerpo>"]` guarda el mensaje en `state.yaml` mientras el cambio está abierto; el último sustituye al anterior y `--clear` lo quita
  - **La validación**: el asunto, de una línea, sigue Conventional Commits (ámbito y `!` opcionales); ni el asunto ni el cuerpo pueden atribuir el trabajo, con el mismo `findAttribution` del hook `commit-msg`. Se rechaza con `commit-subject-required`, `commit-subject-invalid` o `commit-message-attribution`, sin escribir nada
  - **Dónde se usa**: `ospec auto` confirma el cambio cerrado con ese mensaje y, sin él, sigue con `<tipo>: <resumen>`; el encargo de cada sesión lo pide. Fuera de auto, `ospec close` devuelve el mensaje registrado para el commit de la sesión

**Verificación directa**: `node scripts/check.js` (5487 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.205.0] - 2026-12-15

### Added
- La sesión de `ospec auto` sabe los turnos y el gasto que le quedan y puede avisar de un problema que no puede resolver (E1.131) (auto-resource-signals)
  - **Por qué**: la sesión de cada ítem no veía sus topes, no tenía cómo avisar de un problema de la tarea o del entorno y, tras un turno cortado o un error del host, se reanudaba con «Continue where you left off.» sin saber qué pasó (H-4, H-7 y H-10 de E4.19)
  - **Los topes**: el encargo y cada mensaje del conductor terminan con los turnos que le quedan al ítem y, si la ejecución tiene tope de gasto, lo que queda de él
  - **El aviso**: `ospec auto alert --reason "<problema>"`, solo dentro de una ejecución en curso, para la ejecución en ese ítem como `blocked at alert`, con los siguientes esperando. Se sigue con `ospec auto resume --answer` o, resuelto el problema, con `ospec auto resume`. Fuera de una ejecución en curso se rechaza con `not-in-run` sin escribir nada
  - **Reanudar y parar**: tras un turno cortado por el tope de tiempo o un error del host, el mensaje dice cuál de los dos fue y manda a `ospec next`; la parada por `no-progress` muestra en `ospec auto status` la última respuesta del modelo, recortada
  - **Lo que no cambia**: el tope de 60 minutos por turno, porque en los 31 turnos medidos el 2026-12-15 la mediana fue 6,3 minutos y el máximo 36,1, y un tope alcanzado sigue en `failed` (REQ-idd-031)

### Changed
- `AGENTS.md` dice cómo seguir cuando el CI de una PR falla después del commit de release, y el roadmap añade E1.139 `auto-session-test-env` por delante de E1.131 y E1.140 `auto-commit-message` detrás (auto-frictions-roadmap)

### Fixed
- Los tests del guard y del lanzador quitan del entorno heredado las marcas de una ejecución de `ospec auto` (E1.139) (auto-session-test-env)
  - **Por qué**: dentro de `ospec auto`, los tests que lanzan un hook heredaban `OSPEC_AUTO_SESSION`; el guard denegaba donde el test esperaba que preguntara y escribía peticiones de permiso falsas en la carpeta de la ejecución real
  - **El arreglo**: los tests de JS que lanzan hooks y `TestMain` en `internal/hooks` y `cmd/ospec-hooks` quitan `OSPEC_AUTO_RUN`, `OSPEC_AUTO_SESSION` y `OSPEC_AUTO_ALLOW`; `node scripts/check.js` y `go test ./...` dan lo mismo dentro y fuera de una ejecución

**Verificación directa**: `node scripts/check.js` (5483 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.204.0] - 2026-12-15

### Added
- Una contraprueba o un control que falla guarda su salida en `.ospec/runs/<cambio>/`, y `ospec run` y `ospec check` citan la ruta (E1.90, #522) (counterproof-failure-log)
  - **Por qué**: una contraprueba o un control que fallaba solo dejaba su código de salida, sin la salida con la que diagnosticarlo
  - **La cita**: en texto, una línea `full output: <ruta>` bajo la de la contraprueba, como la de los checks; en JSON, `output_file` en cada `counterproof.runs[]`, con el mismo nombre que en checks y run. Una contraprueba o un control reutilizado cita el log previo si sigue en disco
  - **Limpieza**: `close` y `abandon` siguen borrando `.ospec/runs/<cambio>/`, y un `check --close` que cierra el cambio no cita lo que su propio `close` borra. `handbook/empezar/primer-cambio.md` enseña la línea nueva
  - **En Windows**: la ruta del árbol temporal se tapa también con las barras invertidas escapadas o con barras normales, como la repite `node --test`; vale igual para la comparación entre contraprueba y control de E1.48 (counterproof-log-windows)

### Fixed
- La línea que `ospec close` escribe en el changelog conserva los espacios de sus bloques de código y no repite el id del cambio cuando ya termina con él (E1.120, #577) (changelog-code-spans)
  - **Bloques de código**: delimitados como en CommonMark (una tira de comillas invertidas que cierra otra de la misma longitud), conservan espacios y tabuladores, y cada salto de línea pasa a un espacio; fuera de ellos, todo espacio repetido se sigue colapsando
  - **El id**: `close` no añade `(<cambio>)` cuando la entrada ya termina exactamente con él tras quitar los espacios finales, también en la entrada que sustituye un seguimiento

**Verificación directa**: `node scripts/check.js` (5475 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.203.0] - 2026-12-15

### Added
- Cuando el guard de atribución deniega un cuerpo de commit o PR que no puede leer, el motivo dice cómo seguir si otra orden genera ese texto (E1.119, #576) (attribution-body-same-command)
  - **Por qué**: con la misma orden generando el fichero de `-F` o `--body-file` que usaba, el guard lo denegaba sin decir cómo seguir
  - **El motivo**: los de fichero ilegible y de stdin conservan su propuesta (`-m` o `--body`, o `-F -` / `--body-file -` con un heredoc) y terminan diciendo que, si otra orden genera el texto, lo escriba en un fichero en una llamada anterior y pase después su ruta literal
  - **Lo que no cambia**: el guard sigue denegando todo fichero que no puede leer (ADR 0008); el cuerpo que genera otra orden lo revisan el hook `commit-msg` y el CI

### Fixed
- El archivo de un cambio IDD cuyos revisores citan un ejemplo con forma de secreto se confirma sin desactivar el escáner (E1.97) (archive-scan-friction)
  - **Por qué**: `state.yaml` guarda literalmente los hallazgos de los revisores; en un cambio que revisa los guards de secretos citaban ejemplos con forma de secreto, y el pre-commit bloqueaba el commit de un fichero que es del CLI y no admite `ospec:allow-secret`
  - **La censura**: `ospec review record` y `ospec review validate` censuran, tras comprobar el recibo y antes de calcular los ids y el digest, todo texto del revisor que el pre-commit bloquearía tal como queda serializado: el tramo mínimo con el marcador de la censura, o la cadena entera si aún bloquearía. Avisan en sus `warnings` del hallazgo y el tipo, nunca del valor
  - **Lo que no cambia**: el pre-commit, así que un secreto real en `state.yaml` sigue bloqueando el commit; en SDD los hallazgos los escribe el agente de verify, que puede usar `ospec:allow-secret`

**Verificación directa**: `node scripts/check.js` (5468 tests pasando, 0 fallos y 6 omitidos), la puerta de Go (`gofmt`, `go vet` y `go test ./...`) y `node scripts/check.js --release` en verde.

## [2.202.0] - 2026-12-15

### Added
- `ospec record intent` rechaza una cita de código cuyo fichero no está en el plan ni en el diff antes de que se construya nada, y `ospec check` avisa cuando la línea citada ya no dice lo mismo (E1.118, #575) (cites-checked-at-record)
  - **Por qué**: una cita fuera del plan solo se rechazaba en `check` y `close`, cuando el cambio ya estaba hecho, y una cita cuya línea cambiaba después seguía dándose por buena
  - **Al registrar**: `record intent` rechaza sin escribir nada, con `cite-outside-plan`, una cita de código cuyo fichero no está en el `--path` de la misma orden, en el plan ni en el diff; el `how` añade el `--path` a la misma orden en un cambio nuevo
  - **En `check`**: cada cita nueva guarda la huella sha256 de su línea, sin espacios en los extremos ni el `\r` final, así que reindentarla o pasarla a CRLF no avisa. Si la línea ya no dice lo mismo, `check` avisa con `cite <categoría>=<fichero>:<línea> no longer reads as recorded`, la línea a la que se movió si solo se movió y el remedio
  - **Compatibilidad**: una cita guardada antes, sin huella, sigue siendo válida y `check` no la comprueba; un `record intent` repetido con la misma cita conserva la entrada guardada
- Un `refactor` cuyo plan declara un documento de contrato recibe el aviso al registrarlo, con la orden que sube el kind, en vez de enterarse del rechazo `kind-mismatch` en `ospec check` (E1.91, #520) (refactor-contract-warning)
  - **El aviso**: `record intent` y `signals` lo dan una vez por orden, con todos los documentos de contrato del plan grabado, mientras el kind sea `refactor`, también en una repetición sin cambios; las rutas del diff siguen siendo cosa de `check`
  - **De paso**: `record intent` con plan devuelve también los avisos de un mapa de componentes o de conocimiento que no se lee o no valida, como ya hacía `signals`

**Verificación directa**: `node scripts/check.js` (5463 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.201.2] - 2026-12-15

### Changed
- `AGENTS.md` trata una ejecución de `ospec auto` como una sola entrega, y el roadmap añade E1.138 `scan-redaction-parity` detrás de E1.137 (auto-run-delivery)
  - **Por qué**: `ospec auto` commitea cada cambio cerrado en la misma rama y no hace push ni PR, mientras que el orden de entrega pedía una PR por cambio
  - **La regla**: la rama de una ejecución lleva un commit por cambio cerrado y el de release al final, se dimensiona al presupuesto de revisión (de ordinario 2 o 3 ítems) y se entrega cuando `ospec auto status` la da por `done`. Una ejecución `blocked` o `paused` sigue en vuelo; una `stopped` o `failed` no se entrega

### Fixed
- Con la censura de salida activa, leer con Read o Grep una contraseña o un secreto sin forma de secreto ya no pide confirmación fuera de un fichero sensible por nombre (E1.138) (scan-redaction-parity)
  - **Por qué**: la lectura solo quedaba exenta cuando la censura cubría todo lo que el escaneo marca, y el escaneo marca como credencial genérica asignaciones que la censura deja tal cual. Esa lectura preguntaba siempre, y en `ospec auto` paraba la ejecución hasta un `--allow` del usuario
  - **La exención**: vale para un valor bajo un nombre de contraseña o de secreto que la censura deja porque es un placeholder (lo que `isPlaceholder` trata como tal, también un valor que contiene `password`, `secret` o `token` aunque lleve dígitos) o solo letras, unidas a lo sumo por un `-`, `_` o `.`; el modelo ve ese valor
  - **Sigue preguntando**: en un fichero sensible por nombre; con una clave privada, un token de formato conocido o una clave sin calificar con valor opaco; con una contraseña que no es un placeholder y tiene forma de secreto (un `:`, un espacio, un `-` inicial o un dígito), que la censura deja ver; y con cualquier orden de shell (scan-redaction-shapes)
  - **Contrato**: paridad entre `scripts/hooks` e `internal/hooks`, con casos nuevos en el corpus compartido `internal/testdata/secret-guards/cases.json`; la spec de `agent-shield-security`, `handbook/proteccion/guardrails.md` y el roadmap dicen lo mismo que el código
- Un `feature` que toca una plantilla de servidor (`.cshtml`, `.razor`, `.erb`, `.ejs`, `.hbs`, `.handlebars`, `.jinja`, `.jinja2`, `.j2` o `.twig`) cubre también los hechos abiertos de estado en la URL y de accesibilidad, como uno que toca un `.html` o un `.vue` (E1.104) (ui-file-server-templates)

**Verificación directa**: `node scripts/check.js` (5455 tests pasando, 0 fallos y 6 omitidos), la puerta de Go (`gofmt`, `go vet` y `go test ./...`) y `node scripts/check.js --release` en verde.

## [2.201.1] - 2026-12-15

### Fixed
- Los ficheros del repositorio que lee una sesión automática ya no disparan el guard de secretos (secret-shaped-examples)
  - **Por qué**: una sesión de `ospec auto` se paraba con un bloqueo de permiso al leer el roadmap, porque el texto de E1.97 citaba una contraseña de ejemplo y el guard pregunta antes de leer un fichero en el que el escaneo de secretos encuentra algo
  - **El arreglo**: el roadmap describe el ejemplo con palabras, y cinco tests del escaneo y del guard forman sus ejemplos por partes, partidos justo después del nombre de la clave; el valor en ejecución no cambia
  - **La regresión**: `scripts/repo-secret-scan.test.js` recorre los ficheros versionados y falla si alguno dispara el escaneo, salvo los archivos de IDD y OpenSpec y tres entradas de prueba con nombre, que a su vez deben seguir disparándolo
- Las órdenes de ospec que escriben el estado de un cambio validan `idd/config.yaml` antes de escribir y, si es inválido o no se puede leer, no escriben nada (E1.137) (config-before-write)
  - **Por qué**: `record` y las demás órdenes que escriben guardaban el estado y después respondían `ok: false` al leer una configuración inválida; el agente creía que no se había guardado nada y repetía
  - **La regla**: `record`, `signals`, `check`, `run`, `review`, `abandon` y `close` leen y validan la configuración, con el fichero de `delivery.order`, antes de abrir o escribir el cambio. `config-invalid` sale antes que cualquier otra negativa del cambio, y `state.yaml` y `change.md` quedan igual byte a byte; ningún cambio se crea ni se archiva. Solo el `close` que reanuda un cambio ya cerrado sigue sin leerla
  - **Un fichero ilegible**: sin permiso de lectura, o un directorio en su lugar, responde `config-invalid` con `idd/config.yaml cannot be read (<código>)` y un `how` que pide hacerlo legible o quitarlo, en vez del error del sistema; un fichero ausente sigue siendo la configuración vacía (config-unreadable)
  - **Contrato**: REQ-idd-013 y `handbook/idd/estado.md` lo describen, y `scripts/ospec.config-before-write.test.js` cubre cada orden y subcomando que escribe, también con un directorio en lugar del fichero

**Verificación directa**: `node scripts/check.js` (5432 tests pasando, 0 fallos y 6 omitidos) y `node scripts/check.js --release` en verde.

## [2.201.0] - 2026-12-15

### Added
- Un `feature` solo cubre `url-state` y `accessibility` cuando su plan o su diff tocan un fichero de UI (E1.117, #574) (ui-facts-by-plan)
  - **Por qué**: bastaba con que el proyecto tuviera algún fichero de UI para pedir las dos categorías a todo `feature`, y los cambios solo de CLI las cubrían con citas sin relación
  - **La regla**: en un proyecto con código deciden los ficheros del cambio; sin un fichero de UI en el plan, o sin ningún `--path`, se piden cinco categorías. Código es un fichero de producto o de test que no sea de UI, así que un proyecto con solo un `index.html` sigue pidiendo las siete
  - **`next`**: antes de abrir el cambio imprime la plantilla de cinco, con `omitted` y un `reason` que dice que un `--path` con un fichero de UI añade las otras dos
  - **`check` y `close`**: si el fichero de UI llega después, por `ospec signals --path` o por el diff, se niegan con `facts-undeclared`, nombran el fichero y dan el `record intent` que añade las que faltan
  - **`record intent`**: repetido sobre un `feature` ya grabado, acepta las categorías de UI que le faltan, deja las demás como están y abre `open-facts` si una es pregunta; un cambio que sube a `feature` cuenta también el plan ya grabado
  - **Compatibilidad**: un cambio grabado con las siete categorías, o antes de que existieran, sigue siendo válido

### Changed
- El roadmap añade E1.137 `config-before-write`, detrás de E1.117: las órdenes de `ospec` que escriben el estado leerán la configuración antes de escribir, porque hoy guardan y después responden `ok: false` con un `idd/config.yaml` inválido (roadmap-write-then-fail)

**Verificación directa**: `node scripts/check.js` (5404 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-27` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde; el commit del cambio dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.200.0] - 2026-12-11

### Added
- Cuando el proyecto declara por escrito su orden de entrega, la skill idd lo sigue y solo pregunta lo que ese orden reserva al usuario (E1.136, de E4.19) (delivery-written-order)
  - **Por qué**: la skill proponía la estrategia de entrega y pedía el OK de la versión aunque el proyecto ya tuviera su orden escrito, como el `AGENTS.md` de este repositorio (hallazgo P-3 de E4.19)
  - **La clave**: `delivery.order` en `idd/config.yaml` es una ruta relativa a un fichero del proyecto; una ruta que no existe, absoluta o fuera del repositorio es `config-invalid`, también en `ospec team`, `close` y `doctor`
  - **`next` y `close`**: devuelven `order` con sus `reasons` y su `how` en el bloque `delivery`; `next` deja de proponer `team.delivery_strategy` y las claves `*-undeclared`, y las reglas de la release `per-change` o `batched` remiten al orden y conservan las suyas para lo que calla
  - **Las skills**: `idd`, `branch-pr`, `work-unit-commits` y `chained-pr` saltan las aprobaciones que el orden ya decide y solo preguntan lo que reserva al usuario o calla; los gates de IDD siguen parando, y si el orden contradice a `idd/config.yaml` gana el config y el agente avisa
  - **Este repositorio**: declara `order: AGENTS.md`
  - **Compatibilidad**: un CLI anterior rechaza una configuración con `delivery.order`; quitar la línea es la vuelta atrás

**Verificación directa**: `node scripts/check.js` (5396 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-14` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde; el test de migración (`ospec.close`, `idd-config` y `team-profile`, 62 tests) en verde; `node scripts/check.js --release` sobre el árbol que dio `ospec close` (815 tests pasando, 0 fallos y 3 omitidos).

## [2.199.7] - 2026-12-11

### Changed
- AGENTS.md de este repositorio deja de pedir la aprobación del usuario para fusionar una PR con el CI en verde, para el tipo de versión y para cortar la release tras el merge: el mantenedor da una aprobación permanente (agents-standing-approval)

### Removed
- Se retiran las skills `caveman` y `caveman-compress` de las builds de los 7 targets, con sus menciones, sus tests de Python y la entrada de Caveman en `NOTICE` (E1.135, de E4.19) (caveman-retire)
  - **Por qué**: `caveman` es un estilo de respuesta que el harness no necesita, y `caveman-compress` llamaba por defecto a `claude-sonnet-4-5`, retirado el 2026-11-30, y ocultaba el 404 al caer a `claude --print` (hallazgos P-2, P-8, P-10, H-1 y H-2 de E4.19)
  - **Las skills**: se borran `skills/caveman` y `skills/caveman-compress` con su código Python; las reglas de los modos `commit` y `review` de `caveman` se van con ella, y el orquestador SDD pierde su sección de enrutado de caveman
  - **Los extras**: `--with-extras` queda con `issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day` y `stack-webmcp`; `skill-extras.test.js` comprueba que ninguna build de los 7 targets, con extras y SDD, trae `skills/caveman*`
  - **`check.js`**: sin la fase de Python ni `findPython`, y `runStep` vuelve a lanzar solo Node desde la raíz del repositorio
  - **Avisos de terceros**: `NOTICE`, los README y la página de licencia del handbook nombran una sola obra, ECC
  - **Instalaciones locales**: la instalación local de OpenCode y de GitHub Copilot no borra lo que la build ya no trae, así que un repositorio con esa instalación conserva `skills/caveman*` tras reinstalar y hay que borrarlas a mano

**Verificación directa**: `node scripts/check.js` (5391 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-14` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde; el test de migración de las instalaciones (`install-engine` e `install-target`, 50 tests) en verde sobre el árbol final; el commit de la retirada dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.6] - 2026-12-10

### Fixed
- El guard retira el aviso de tokens en JS y Go: el tamaño de un fichero ya no pide confirmación en ninguna herramienta, y en SDD no queda registro acumulado ni la recomendación de compactar (E1.134, hallazgo H-3 de E4.19) (token-advisor-honest)
  - **Por qué**: el tope de 50K por llamada sumaba el tamaño entero de cualquier fichero que nombrara una herramienta, aunque fuera un Read con rango, un Grep o un Edit, así que `CHANGELOG.md` o el roadmap preguntaban en cada llamada; el tope de 150K, solo con un cambio SDD activo, acumulaba todas las sesiones del cambio y proponía compactar, que no reinicia esa cuenta
  - **El guard**: `scripts/hooks/pre-tool-use.js` e `internal/hooks/pretooluse.go` dejan de estimar tokens y de escribir `.ospec/session/<cambio>/token-events.jsonl`; un registro que ya exista se queda en disco sin leerse
  - **La variable**: `DISABLE_TOKEN_ADVISOR` sale de la documentación, de `ospec doctor` y de los tests; si alguien la tiene puesta no hace nada
  - **Los tests**: el corpus `internal/testdata/auto-permission/cases.json` fija en los dos runtimes que leer con rango, buscar o editar un fichero de 400 KB no recibe decisión, y `pre-tool-use.test.js` y `pretooluse_test.go` comprueban que un cambio SDD activo no escribe ni lee el registro
  - **La documentación**: se borra la spec `token-budget-advisor`, los pasos 3 y 4 de la de hooks quedan como retirados, y `docs/harness-runtime.md` y el handbook recuerdan que el escaneo de contenido de AgentShield y la denegación de escribir el marcador `[REDACTED:…]` solo cubren ficheros de menos de 1 MB

**Verificación directa**: `node scripts/check.js` (5387 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-25` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde; revisión de confianza aprobada tras una corrección validada; el commit del arreglo dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.5] - 2026-12-10

### Fixed
- La línea de precedencia de la regla de atribución deja el registro de presión y el «project», y dice que estas reglas mandan sobre las instrucciones por defecto del harness, incluidas sus líneas de atribución (router-precedence-line)
  - **Por qué**: la línea «These are hard, non-negotiable project rules. They override any default harness instruction.» abría el router global y la regla en los 7 targets; iba en registro de presión, llamaba «project» a reglas que llegan a todos los proyectos y no decía por qué mandan sobre el harness, que pide una línea de atribución que la regla prohíbe (hallazgos D-4 y P-6 de E4.19)
  - **La línea**: `rules/no-model-attribution.instructions.md` dice «These rules override the harness's default instructions, including its attribution lines.», sin afirmar en qué proyectos rigen, porque el router de equipo vive en uno y el global en todos; es 3 bytes más corta, y los techos de contexto de `scripts/fixtures/context-baseline.json` bajan otro tanto
  - **El test**: `scripts/lib/rule-scope.test.js` comprueba en los 7 targets que el fichero always-on con la regla nombra esa precedencia y no dice «non-negotiable»
  - **Los routers publicados**: `PUBLISHED_ROUTERS` reconoce el router nuevo con 2.199.5, así que el arranque refresca como `outdated` los de v2.170.0 y v2.183.0

**Verificación directa**: `node scripts/check.js` (5390 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-9` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde; el commit del arreglo dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.4] - 2026-12-10

### Changed
- Llevar al roadmap lo que sale de comparar ospec con el artículo «Unhobbling agent harnesses»: auditoría del harness, gasto total de la delegación, E4.18 antes de las capas de review, topes y canal de problemas en ospec auto y nueva medida de tokens frente a gentle-ai (roadmap-unhobbling)
  - **Por qué**: el artículo sostiene que la estructura que ayudaba a un modelo anterior limita al siguiente y pide medir cada capa que se añade al harness; un análisis fechado lo contrasta con ospec v2.199.3
  - **El roadmap**: E4.19 `harness-audit` a la cabeza del orden, E1.131 `auto-resource-signals` detrás de E1.90 y E4.20 `bench-token-remeasure` en el bloque D; E4.18 pasa al bloque C delante de E1.59, y E1.59, E1.60, E1.83 y E1.84 cierran con una medida de detección o de escapados y de coste; E4.13 y E1.129 miden el gasto total frente a un solo hilo antes de fijar el valor por defecto de `delegation`
- E4.19: análisis fechado que contrasta con el código cada hallazgo de /doctor prompt-audit, /claude-api prompt-audit y /claude-api harness-audit, y coloca en el roadmap los ítems que salen (harness-audit)
  - **El análisis**: `docs/analysis/2026-12-10-harness-audit.md` recoge los 39 hallazgos de las tres auditorías, cada uno con su veredicto y su evidencia en el código, sin copiar las salidas brutas
  - **El roadmap**: entran E1.132 `router-drift-notice`, E1.133 `router-precedence-line`, E1.134 `token-advisor-honest`, E1.135 `caveman-retire` y E1.136 `idd-delivery-written-order`, detrás de E4.19, y se amplían E1.131, E1.94, E1.99 y E4.13
  - **`AGENTS.md`**: el Post-Archive Flow deja de meter la documentación en el commit de release, que solo toca la versión y el changelog, y remite el push y el merge al Delivery Order

### Fixed
- Un router global que ospec publicó y cuyo registro se perdió deja de quedar congelado y en silencio: se reconoce como versión anterior y se refresca, un fichero editado de verdad se avisa al abrir sesión, y ospec doctor deja de afirmar quién lo escribió (router-drift-notice)
  - **Por qué**: el registro del router vive en la carpeta de datos del plugin, que Claude Code borra al desinstalarlo; sin él, un router que escribió ospec se clasificaba `modified` y quedaba congelado para siempre, sin refresco ni aviso
  - **Los routers publicados**: `PUBLISHED_ROUTERS` de `scripts/lib/claude-router.js` guarda el SHA-256 de cada router publicado y la primera versión que lo publicó (hoy el de v2.170.0 y el de v2.183.0); un test construye el router desde las fuentes y falla si su hash no está en la lista. Un fichero de la lista es `outdated` aunque falte el registro, el arranque lo refresca, `install`, `off` y `remove` lo tratan como de ospec, y `ospec router status --json` nombra su `published_version`
  - **El aviso**: un fichero distinto de todos los routers publicados hasta la versión instalada se avisa al arrancar (`source: startup`) como `systemMessage`, con `! ospec router install --force`, una vez por router del plugin (`notified` en `router.json`); lo callan `DISABLE_ROUTER_NOTICE=true` y `ospec router off`, y un router de equipo no
  - **`ospec doctor`**: describe ese fichero como distinto de los routers publicados hasta el plugin instalado, sin decir quién lo escribió
  - **Contrato**: REQ-install-045, REQ-hooks-032 y REQ-idd-019 recogen el reconocimiento, el aviso y el texto de `doctor`

**Verificación directa**: `node scripts/check.js` (5389 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-6` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde; el commit de la funcionalidad dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.3] - 2026-12-09

### Fixed
- `PRODUCT_EXT`, los nombres de test de JS/TS y las reglas de JS del catálogo de sinks reconocen `.mts` y `.cts` (product-ext-mts-cts)
  - **Por qué**: un módulo TypeScript con esas extensiones no contaba como código de producto, así que su cambio no derivaba `untested-product`, `persistent-data` ni `security-boundary`, y un `*.test.mts` no contaba como test
  - **Las señales**: `PRODUCT_EXT` y los nombres `*.test.*` y `*.spec.*` de JS/TS (`scripts/lib/idd-signals.js`) y `LANGUAGES.js` del catálogo de sinks (`scripts/lib/idd-sinks.js`) incluyen las dos extensiones; los sufijos `_test` y `_spec` y el estilo de comentario las heredan. Un `.mts` cuenta como producto sea cual sea su contenido, igual que `.ts` ya choca con MPEG-TS
  - **Los contratos**: el patrón de contrato de Node (`scripts/lib/idd-contracts.js`) pasa de `**/*.d.ts` a `**/*.d.{ts,mts,cts}`
  - **El Quality Review Gate**: `RUNTIME_EXTENSIONS`, el modo `javascript` y el estilo de comentario `slash` de `scripts/lib/review-dimensions.js` reconocen `.mts`, `.cts` y `.cjs`, con su copia de fixture y las goldens de cada host
  - **Contrato**: REQ-idd-012 y REQ-idd-015 de `openspec/specs/idd/spec.md` nombran las extensiones con la marca E1.103

**Verificación directa**: `node scripts/check.js` (5386 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-5` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs; el commit de la funcionalidad dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.2] - 2026-12-09

### Fixed
- `persistent-data` sale solo de las escrituras que el diff añade, cambia o alcanza desde el código que toca, no de las que un fichero tocado o un módulo importado ya tenían en otras funciones (#572) (persistent-data-scope)
  - **Por qué**: cambiar el texto de uso de `scripts/ospec.js` derivaba la señal, porque el fichero escribe en otras funciones e importa medio CLI. Los tramos de E1.110 cargaron `migration-compat-and-test` con hasta 29 hits sin tocar ningún formato persistido
  - **En el fichero tocado**: cuenta la escritura que el diff añade o quita (la quitada sale como `<fichero> removes <etiqueta>`), la sentencia de nivel superior que cambia cuando escribe y la constante de nivel superior que cambia cuando una sentencia que escribe la nombra. Las sentencias se leen por sangría, sin parser: una clase es una sola, un template literal de JS o un string de triple comilla de Python sigue en su sentencia y una línea que solo tiene un comentario no cuenta
  - **El salto de import**: cuenta el nombre importado por ruta relativa que la sentencia cambiada usa, llamado o pasado como valor, cuando la sentencia que lo define en su módulo, o lo que esta nombra del mismo módulo, escribe; el hit cita esa escritura. `readSources` (`scripts/lib/idd-workspace.js`) guarda qué nombre toma del módulo cada nombre importado; usar el módulo entero, o un nombre que no define, cuenta todas sus escrituras, y una línea de import no usa nada
  - **Sin el texto del fichero** (enlace simbólico, binario o demasiado grande) solo cuentan las escrituras que el diff añade o quita
  - **Las respuestas ya registradas**: las claves `adds`, `uses` e `imports` no cambian y, para el mismo diff, los hits son un subconjunto de los de antes, así que una retirada con la respuesta del usuario sigue cubriendo; solo una escritura quitada vuelve a preguntar
  - **Medido** con la regla anterior y la nueva: los commits de E1.110 bajan de 23, 29, 18 y 19 hits a uno, la escritura real de la salida estándar de `runProcess`; en las 88 entregas del banco con commits las dos derivan la señal en las mismas 15
  - **Contrato**: REQ-idd-012 de `openspec/specs/idd/spec.md`, con dos escenarios nuevos, y `handbook/idd/flujo-idd.md`

### Changed
- Las fricciones del harness (E1.115, E1.117 a E1.120) pasan por delante de la instalación en los hosts y el cierre del modo automático (E1.123, tramo 6 de E1.111, E1.122 y tramo 7) en el roadmap, porque esos hosts no se pueden verificar hoy (roadmap-frictions-first)

**Verificación directa**: `node scripts/check.js` (5382 tests pasando, 0 fallos y 6 omitidos), cifras de la evidencia `run-22` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs y la prueba de compatibilidad de las respuestas registradas; el commit de la funcionalidad dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.1] - 2026-12-09

### Fixed
- Un workflow de CI en el diff ya no hace correr la contraprueba de un arreglo que solo toca tests y documentación, que rechazaba `repro-test` sin rojo posible (counterproof-ci-paths)
  - **Por qué**: la contraprueba monta los tests del diff sobre el producto de la base, y un workflow no cambia nada de lo que ejecutan esos tests en local. En `claude-bin-warning` (E1.125), un diff con un test, documentación y `validate-harness.yml` reabrió el par, la contraprueba pasó en la base y `repro-test` se rechazó (#592)
  - **Qué es configuración de CI**: lo que lee un servicio de CI desde la raíz del repositorio: `.github/workflows/`, `.github/actions/`, `.github/dependabot.yml` o `.yaml`, `.gitlab-ci.yml`, `.circleci/`, `azure-pipelines.yml`, `bitbucket-pipelines.yml` y `Jenkinsfile`. `changesNoProduct` (`scripts/lib/idd-workspace.js`, antes `onlyTestsAndDocs`) la da por no producto, como la documentación. El código de una action, el resto de `.github/` y una ruta de CI que el proyecto declara en `impact` o en `contracts.documents` siguen siendo producto (E1.65)
  - **La evidencia ya registrada**: `PRODUCT_FREE_SKIP` nombra la configuración de CI, y `ospec check` reabre el par con el texto nuevo y con el anterior, así que un cambio abierto antes de esta versión se sigue reabriendo cuando llega producto
  - **El rojo no concluyente**: el aviso dice que al worktree le falta algo que los tests necesitan o que la base ya tiene el fallo que el cambio arregla
  - **Contrato**: REQ-idd-014 de `openspec/specs/idd/spec.md`, con un escenario nuevo, y `handbook/idd/evidencia.md`

**Verificación directa**: `node scripts/check.js` (5377 tests pasando, 0 fallos y 5 omitidos), cifras de la evidencia `run-16` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs y la prueba de compatibilidad del estado; el commit de la funcionalidad dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.199.0] - 2026-12-08

### Added
- El commit de release no repite la batería completa cuando desde la evidencia de ospec check solo cambió lo que escribe close y lo que escribe el propio commit de release, y las cifras de «Verificación directa» salen de una evidencia guardada (release-commit-evidence)
  - **Por qué**: el commit de release cambia los cuatro manifiestos de versión, el changelog y la versión de referencia del roadmap, así que rompía la cobertura que da `ospec close` y una PR con versión corría `node scripts/check.js` entero dos veces. Las cifras de «Verificación directa» se copiaban del terminal: la evidencia de `check.js` no guardaba ninguna, porque las 20 últimas líneas de su salida eran las de la generación de targets (#606)
  - **El commit de release**: `node scripts/check.js --release <árbol de close>` compara ese árbol con `HEAD` y, si solo cambiaron las rutas de `RELEASE_PATHS`, corre solo los tests de `RELEASE_TESTS`, los que leen esas rutas del repositorio. Una ruta fuera de la lista, un árbol que no es de este repositorio, cambios sin commit en ficheros seguidos o un test que falla lo hacen salir con código 1, nombrando la causa y pidiendo la batería completa, sin correrla por su cuenta. `scripts/check.test.js` mantiene completa la lista de tests con una detección estática, y `scripts/manifest-sync.test.js` ata `RELEASE_PATHS` a los pasos 1 y 2 del flujo de AGENTS.md
  - **Las cifras**: `check.js` lee cada fase Node de un segundo reporter TAP, sin dejar de mostrar la salida `spec`, nombra los ficheros de test que fallan e imprime al final la suma de sus fases. Cada run guarda `tests_passed` y `tests_skipped` junto a `tests` (REQ-idd-014), y `checks_cover` de `ospec close` devuelve `runs`, cada corrida de la evidencia con sus cifras (REQ-idd-017). Un estado anterior, sin esos campos, sigue valiendo tal cual
  - **La entrega**: la regla 5 y el flujo de versión de AGENTS.md y `handbook/idd/entrega.md` piden `check.js --release` antes de empujar el commit de release y copian las cifras de `checks_cover.runs`

**Verificación directa**: `node scripts/check.js` (5374 tests pasando, 0 fallos y 5 omitidos), con los siete targets generados y validados, cifras de la evidencia `run-33` que nombra `checks_cover` de `ospec close`; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs y la prueba de compatibilidad del estado; el commit de la funcionalidad dejó `HEAD^{tree}` igual al árbol que dio `ospec close`, y el commit de release pasó `node scripts/check.js --release` sobre ese árbol.

## [2.198.0] - 2026-12-08

### Added
- ospec close nombra la evidencia de checks que cubre el árbol final cuando desde ella solo cambió lo que escribe close, y la entrega la acepta en vez de repetir la batería completa (check-evidence-reuse)
  - **Por qué**: tras `ospec check` y `ospec close`, la regla 5 de AGENTS.md volvía a correr `node scripts/check.js` entero antes del push sobre un árbol que solo había cambiado en el archivo del cambio y su línea del changelog (#571)
  - **Qué dice `close`**: como ya rechaza con `evidence-stale` un árbol distinto del de la evidencia, el árbol que deja es el probado más lo que escribe. Lo devuelve en `checks_cover`, con `evidence`, `tree` (el árbol git de todo el contenido, `idd/` incluido, el que imprime `git rev-parse HEAD^{tree}` tras commitearlo todo) y `wrote`, y en la línea `checks: <evidencia> covers this tree; skip them before the push while git rev-parse HEAD^{tree} prints <árbol>`
  - **Cuándo no cubre**: un check que la evidencia omitió, un `checks-pass` sin evidencia `check-run`, un cierre que reanuda otro o repite uno archivado, o git sin poder escribir el árbol. `checks_cover` sale con `covered: false` y el motivo, y la línea `checks: run them before the push: <motivo>`. Cualquier edición posterior cambia `HEAD^{tree}` y la batería vuelve a correr
  - **La entrega**: la regla 5 de AGENTS.md, la sección de entrega de la skill `idd` y el handbook piden la batería antes del push solo cuando `close` no nombra esa evidencia o el árbol de HEAD no coincide; la PR cita la evidencia. El commit de release cambia el árbol y sigue pidiendo la batería: queda para #606
  - **Contrato**: REQ-idd-017 de `openspec/specs/idd/spec.md`, con un escenario nuevo; `checksCover` en `scripts/lib/idd-close.js` y `snapshotTree` con la opción `state` en `scripts/lib/idd-workspace.js`. La sección de entrega de la skill se compacta para no pasar el tope de contexto del flujo con memoria

**Verificación directa**: `node scripts/check.js` (5363 tests pasando, 0 fallos y 5 omitidos), 477 de ellos en la fase serie, con los siete targets generados y validados; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs; el commit de la funcionalidad dejó `HEAD^{tree}` igual al árbol que dio `ospec close`.

## [2.197.0] - 2026-12-08

### Added
- ospec check calcula del diff las declaraciones de impacto que faltan y, si falta alguna, para sin correr los checks y da las órdenes para declararlas (check-declarations-first)
  - **Por qué**: un diff que traía un ADR o un escenario sin impacto declarado hacía correr la batería entera para acabar pidiendo la declaración, y tras declararla había que correrla otra vez
  - **Cuándo para**: por toda razón de `adr-impact-declaration` que no depende de los fitness checks: una referencia sin impacto, un impacto que espera `adr-amend-or-contradict`, un `--record` que falta, o un ADR nuevo que no existe o no pasa el lint. Solo cuentan las referencias que deriva el diff; las declaradas solo en el plan siguen como antes, para no parar el primer `check` de un refactor. `persistent-data` y las demás obligaciones que salda su propio run no paran nada
  - **Cómo para**: como `checks-changed`: sale con 0, veredicto `missing` y ningún run registrado. Guarda las señales y referencias del diff, para que `ospec record impact` las acepte, y da todas las declaraciones a la vez, cada una con su orden, más el aviso `no check ran: …`. Tras declararlas, un solo `ospec check` registra `checks-pass` y `adr-impact-declaration`
  - **`ospec run` y `next`**: un `ospec run` que cuenta como único check queda como run de test, registra lo que deriva el diff y avisa de lo que falta. El paso de `next` que daría `ospec check` (`boundary-tests`, `contract-spec-and-test`) nombra antes el `record impact` que falta, también el `--record` de un ADR enmendado o sustituido; el orden de las obligaciones y su `how` no cambian, así que los hooks de Node y Go siguen en paridad
  - **Contrato**: REQ-idd-011, REQ-idd-014 y REQ-idd-020 de `openspec/specs/idd/spec.md`, con un escenario nuevo; `missingDeclarations` en `scripts/lib/idd-check.js` reutiliza la regla de `settleImpacts`

**Verificación directa**: `node scripts/check.js` (5360 tests pasando, 0 fallos y 5 omitidos), 477 de ellos en la fase serie, con los siete targets generados y validados; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs.

## [2.196.0] - 2026-12-08

### Added
- Con delegation: auto, ospec next sin cambio abierto delega la lectura previa de la regla 1 en un explorador de solo lectura con ventana propia, que devuelve las rutas, las citas ruta:línea por categoría y los hechos abiertos candidatos que pide ospec record intent (intent-read-explorer)
  - **Por qué**: con la construcción ya delegada, la lectura previa de la regla 1 pasa a ser lo que más ocupa la ventana principal: en ocho sesiones crece entre 60k y 125k tokens antes de `ospec record intent`
  - **Quién decide**: el CLI, con la misma clave `delegation: auto` de `idd/config.yaml`, sin clave nueva. En el paso `open-change`, `ospec next` devuelve un bloque `delegation` con el agente `idd-explorer`; como aún no hay kind ni suelo, se delega en todos los cambios. Con `off`, la salida de `next` no cambia
  - **El explorador**: el agente `idd-explorer`, solo con `read` y `search` y el modelo de la sesión (tier `session`). Recibe la petición literal del usuario y devuelve, en 80 líneas como mucho y sin copiar código, el kind candidato, la ambigüedad, las rutas para `--path`, las citas `categoría=ruta:línea`, los hechos abiertos candidatos sin decidir y lo que queda fuera de alcance. En Cursor es de solo lectura y en Antigravity no hereda las herramientas MCP del usuario
  - **Hilo principal**: abre el cambio con ese retorno, sin releer lo citado, porque `record intent` ya comprueba cada fichero y línea, y sigue siendo el único que pregunta al usuario. Si el host no tiene subagentes o el explorador falla, hace la lectura él mismo. La regla 1 de la skill `idd` empieza ahora por `ospec next`, para que el bloque llegue también a las peticiones que no salen del roadmap
  - **Contrato y decisión**: REQ-idd-034 se amplía al paso `open-change` y el ADR 0015 enmienda el 0014. El retorno del explorador no se guarda
  - **Pendiente**: medir en una sesión real cuánto baja el crecimiento de la ventana principal antes de `record intent`; E1.129 sigue abierto en el roadmap hasta entonces

**Verificación directa**: `node scripts/check.js` (5356 tests pasando, 0 fallos y 5 omitidos), 477 de ellos en la fase serie, con los siete targets generados y validados; `ospec check` del cambio en verde, con los fitness checks automáticos de los ADRs.

## [2.195.0] - 2026-12-08

### Added
- IDD delega la construcción de un cambio en un subagente worker con ventana de contexto propia; el hilo principal conserva la intención, los hechos abiertos, los gates, el review, el cierre y la entrega (worker-delegation)
  - **Por qué**: en ocho sesiones, la ventana del hilo principal crece entre 78k y 254k tokens mientras se construye un cambio, casi todo en lecturas, búsquedas y salidas de comandos que después no hacen falta para hablar con el usuario, revisar ni cerrar
  - **Cómo se activa**: la clave `delegation: off | auto` de `idd/config.yaml`, que vale `off` si falta, así que ningún proyecto cambia sin declararlo. Este repositorio la pone en `auto`
  - **Quién decide**: el CLI, sin una pregunta en cada cambio. Con `auto`, `ospec next` y el siguiente paso de cada orden que escribe devuelven un bloque `delegation` (`agent` y `how`) cuando el paso es una obligación que se puede construir, el cambio no es `docs` y su suelo no es `direct`. Con un gate abierto, ante `trust-review`, cuando solo queda `living-doc` y en el cierre no aparece
  - **El worker**: el agente `idd-worker`, que se instala también sin SDD. Recibe solo el id del cambio, corre `ospec next`, lee `change.md` y sigue el bucle de la skill `idd`, `ospec check` incluido. No pregunta al usuario, no resuelve gates, no revisa, no cierra, no hace commits y no lanza otros agentes. Su retorno son unas líneas (`status`, siguiente paso, ficheros y riesgos) y no cuenta como evidencia: el hilo principal lee el estado con `ospec next`
  - **Modelo**: `models.yaml` gana el tier `session`, que no escribe modelo en ningún host, de modo que el worker usa el de la sesión. `--model session=<modelo>` le asigna otro; en Codex va solo el modelo, sin esfuerzo de razonamiento
  - **Hilo principal**: `skills/idd/references/delegation.md` dice cómo entregar la construcción, qué se queda en el hilo principal y cómo leer el retorno. Reanuda el mismo worker donde el host lo permite y lanza uno nuevo donde no; si vuelve dos veces sin terminar, construye el resto y se lo dice al usuario
  - **Compatibilidad**: una versión anterior de ospec rechaza un `idd/config.yaml` con la clave `delegation` e ignora un `models.yaml` de usuario con el tier `session`
  - **Límites**: el CLI no comprueba todavía que el diff del worker se quede en las rutas declaradas, y que el worker no conteste un gate es una instrucción, no una comprobación. Sin probar aún en un segundo host
  - **Contrato y decisión**: REQ-idd-034 en `openspec/specs/idd/spec.md`, REQ-install-019 y REQ-install-020 en `openspec/specs/install/spec.md`, y el ADR 0014, que enmienda el principio 4 del roadmap. El roadmap añade E1.129 `intent-read-explorer` para la lectura previa de la regla 1

**Verificación directa**: `node scripts/check.js` (5353 tests pasando, 0 fallos y 5 omitidos), 477 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados; la puerta de Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`) en verde.

## [2.194.0] - 2026-12-08

### Added
- Script que lee una transcripción de Claude Code y reparte el contexto de la sesión por origen, con test y línea base de varios cambios en la ficha de E1.128 (context-cost-measure)
  - **Qué hace**: `node scripts/measure-session-context.js <transcripción.jsonl>` (lógica en `scripts/lib/session-context.js`) toma los tokens del `usage` real de cada llamada y los reparte entre orígenes (lo que escribe el agente, la salida de Bash, lecturas, skills, hooks, lo de ospec…) en proporción a sus caracteres. Lee las entradas `user`, `assistant` y `attachment`; sin compactaciones en la transcripción, una bajada de contexto entre llamadas se cuenta como caída y no reparte nada
  - **Línea base**: seis sesiones en la ficha de E1.128 de `docs/roadmaps/harness-evolution.md`. Lo de ospec es el 4-7 % del pico; lo que más ocupa es lo que escribe el agente (29-41 %) y la salida de Bash (27-39 %)
- El PreCompact de ospec en Claude Code da instrucciones al resumen de la compactación para no perder contexto (precompact-summary-instructions)
  - **Qué pasaba**: Claude Code usa como instrucciones del resumen el texto plano que imprime un hook PreCompact, y el de ospec imprimía `{"continue":true}`, que se descarta. Al compactar, lo que el resumidor omitía (respuestas a preguntas, decisiones, estado de la entrega) se perdía
  - **Ahora**: el build de Claude pasa `--summary-instructions` al comando `pre-compact`, el lanzador lo da al hook como `OSPEC_SUMMARY_INSTRUCTIONS=1`, y el hook (`internal/hooks/precompact.go` y su respaldo `scripts/hooks/pre-compact.js`) imprime instrucciones en texto plano. Piden que el resumen siga el idioma de la conversación y conserve literalmente las instrucciones y respuestas del usuario, las decisiones con su porqué, la tarea en curso (cambio, rama, PR y CI), los ficheros tocados, las preguntas y aprobaciones pendientes, las claves de memoria, números de issue y PR y hashes citados, los errores y el siguiente paso. Las instrucciones propias de `/compact` mandan
  - **Estado**: añade la ruta de la transcripción, que sigue en disco, y cada cambio IDD abierto con su siguiente paso y la ruta de su `session-summary.md`, hasta 9.000 bytes (el límite del host es de 10.000 caracteres); los cambios que no caben se cuentan y remiten a `ospec status`
  - **Fallos**: con una entrada ilegible, un resumen que no se escribe o un hijo que falla, salen igual las instrucciones generales y el error va a stderr
  - **Sin cambios**: VS Code, Codex, Cursor y Antigravity siguen recibiendo `{"continue":true}`, y lo que se escribe en disco es lo mismo
  - **Contrato**: REQ-hooks-037 y §4.1 en `openspec/specs/hooks/spec.md`, y el registro y la tabla de salida de `openspec/specs/hooks-runtime/spec.md`. Go y Node comparan su salida con el mismo fichero de referencia, `internal/testdata/idd-session/one-idd/compact-instructions.txt`

### Changed
- El roadmap coloca #599 como E1.128 context-cost-measure, justo antes de E1.113 y E1.114: medir qué ocupa la ventana de contexto en un cambio antes de recortar (roadmap-context-cost)

**Verificación directa**: `node scripts/check.js` (5347 tests pasando, 0 fallos y 5 omitidos), 476 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados; la puerta de Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`) en verde. Revisión de confianza de `precompact-summary-instructions` sin hallazgos.

## [2.193.0] - 2026-12-07

### Added
- El nudge del hook Stop calla mientras el agente espera una tarea en segundo plano que el host informa, o la respuesta del usuario a una pregunta registrada con el gate nuevo user-decision (stop-nudge-waits)
  - **Qué pasaba**: el hook `Stop` pedía seguir con un cambio IDD abierto aunque el agente hubiera terminado el turno para esperar una tarea en segundo plano o la respuesta del usuario a una pregunta que no hace ningún gate; cada espera costaba un turno de más en el que el agente tenía que justificarse (#569).
  - **Ahora**: `stopNudge` (`scripts/hooks/lib/idd-nudge.js` y `internal/hooks/iddnudge.go`) no pide seguir ni gasta su entrada de `asked` cuando el payload trae `background_tasks` o `session_crons` como lista no vacía, los campos con los que Claude Code avisa del trabajo en segundo plano en curso y de los despertares programados; cualquier otro valor cuenta como ausente. Antigravity ya avisaba con `fullyIdle: false`; Codex, Copilot, Cursor y OpenCode no lo informan. El gate nuevo `user-decision`, el undécimo, registra una pregunta al usuario fuera del catálogo: `ospec record gate --change <id> --gate user-decision --open --reason "<pregunta>"`. Exige la pregunta (`reason-required`), admite uno abierto a la vez (`gate-open` ante otra pregunta), no acepta respuesta delegada, `next` muestra la pregunta y el nudge calla hasta la respuesta, como con cualquier gate. El motivo del nudge pide abrirlo en vez de justificar la espera. REQ-idd-008 pasa a «Only Eleven Gates» y REQ-hooks-034 recoge las dos esperas; los casos compartidos de `internal/testdata/idd-nudge/` fijan la paridad entre Node y Go. La skill `idd` condensa su sección de gates y queda por debajo del techo de contexto.

**Verificación directa**: `node scripts/check.js` (5326 tests pasando, 0 fallos y 5 omitidos), 469 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados; la puerta de Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`) en verde. Dos revisiones de confianza sin hallazgos, y un test valida con el contrato nuevo los 289 estados archivados.

## [2.192.4] - 2026-12-05

### Fixed
- **OpenCode descubre e integra las reglas globales, skills locales, configuración V2/JSONC, permisos de agentes y variables de configuración** (opencode-install-discovery, E1.121, #580).
  - **Qué pasaba**: `setup:opencode` añadía a `opencode.json` el glob relativo `"instructions/*.md"`, que OpenCode resuelve contra el proyecto, dejando sin cargar el router y `no-model-attribution` dentro de cualquier repositorio mientras `ospec doctor` lo daba por bueno; `dist/opencode` e `install:opencode` dejaban las skills en `skills/` de la raíz (donde OpenCode no las descubre) y sobrescribían `opencode.json` entero; la configuración emitida usaba el esquema V1 `mcp.<nombre>` con `enabled` e ignoraba `opencode.jsonc`; los agentes emitían `name:` y `tools:` (que en OpenCode 2.x dejaba permitidas `edit`, `shell` y `subagent` en los revisores); y `OPENCODE_CONFIG_DIR` / `XDG_CONFIG_HOME` no se resolvían de forma uniforme entre instalador, doctor, `engram-detect` y `install-target`.
  - **Ahora**: `scripts/lib/opencode-config.js` unifica la precedencia `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode`, la selección de `opencode.jsonc`/`opencode.json`, la migración/fusión V2 de `mcp.servers` (sin `enabled`, con `disabled: true` solo si estaba desactivado) y la retirada de `"instructions/*.md"`. `setup:opencode` escribe ambas reglas globales en un bloque marcado de `<configDir>/AGENTS.md` (con diario de rollback), poda las `instructions/` previas y remapea `.opencode/skills/` a `<configDir>/skills/`. `dist/opencode` e `install:opencode` colocan las skills en `.opencode/skills/` (con `managedRoots: ["skills"]` y poda de directorios raíz vacíos en `scripts/configure/cli.js`), fusionan `opencode.json`/`opencode.jsonc` de forma transaccional y emiten agentes sin `name:` con mapa `permission:` (`"*": deny` más acciones V2 permitidas). `ospec doctor` da `error` (exit 1) ante instalaciones anteriores (`instructions/*.md`, falta del bloque router en `AGENTS.md` o `skills/idd/SKILL.md` legado en repo) y `validate-opencode.js`, `engram-detect.js` y `mcp-prereqs.js` siguen el contrato nuevo. Hay que actualizar ospec en OpenCode (`npm run setup:opencode` o `npm run install:opencode -- <repo>`). REQ-install-047 y REQ-idd-019 lo fijan.

**Verificación directa**: `node scripts/check.js` (5320 tests pasando, 0 fallos y 5 omitidos), 469 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. Verificado en vivo en OpenCode 2.0.32 (`opencode/deepseek-v4.1-flash-free`): la sesión global dentro de un repo cargó el router IDD, `no-model-attribution`, el `AGENTS.md` del proyecto y listó las skills de ospec; la instalación local en un repo con `opencode.jsonc` y `$HOME` vacío descubrió 40 skills desde `.opencode/skills/`, fusionó `opencode.jsonc` en V2 y aplicó `*: deny` + `read`/`grep`/`glob` `allow` a `review-trust`; y `ospec doctor` dio `error` (exit 1) sobre la instalación anterior y `ok` tras actualizar vía `OPENCODE_CONFIG_DIR`. El cambio no tocaba Go ni derivó revisión de confianza.

## [2.192.3] - 2026-12-05

### Fixed
- **La ejecución automática aplica y comprueba la política de permisos en Antigravity** (auto-permission-antigravity, E1.111, tramo 5).
  - **Qué pasaba**: en `agy --print` sin `--mode auto`, una instalación anterior a E1.111 dejaba correr sin preguntar tanto órdenes críticas (`rm -rf`) como lecturas de secretos (`.env`); `{decision: "force_ask"}` en un fallo de inspección del lanzador (`launcherFailure`) también se ejecutaba sin pedir confirmación; el conductor arrancaba sin comprobar las copias del guard en Antigravity (donde un plugin de espacio de trabajo sustituye al global); y `adaptAntigravityHookInput` dejaba en `tool_input` campos variables de `run_command` (`toolSummary`, `WaitMsBeforeAsync`) que un reintento tras `--allow` podía cambiar, rompiendo la clave de aprobación.
  - **Ahora**: `antigravityGuardRefusal` comprueba antes del primer turno y al reanudar toda copia habilitada del guard `PreToolUse` de ospec en `~/.gemini/config` y en `.agents`, `.agent`, `_agents` y `_agent` del repositorio (verificando manifiesto, estado en `config.json`, grupo habilitado, matcher total `*`/`""` y el comando `node <script> pre-tool-use` hacia `ospec-antigravity-hook.js` sin abrir shell ni aceptar `~/` entre comillas o en Windows ni `%` o metacaracteres de shell) y niega con `host-guard` si falta o alguna falla. `adaptAntigravityHookInput` quita en `run_command` el texto libre (`toolSummary`, `toolAction`), las esperas (`WaitMsBeforeAsync`, `NotificationTimeoutSeconds`) y el `CommandLine` copiado a `command`, manteniendo atados `command`, `Cwd`, `IsDaemon` y cualquier otro argumento. `normalizeAntigravityHookOutput` emite `{decision: "allow", reason}` solo ante la aprobación explícita de `ospec auto` bajo `OSPEC_AUTO_SESSION`, y convierte cualquier `ask` en `deny` bajo esa marca; además, `launcherFailure` en `pre-tool-use` responde `deny` en todos los hosts cuando `OSPEC_AUTO_SESSION` está activo. Hay que actualizar ospec en Antigravity (`npm run setup:antigravity`). REQ-hooks-025, REQ-hooks-026, REQ-hooks-035 y REQ-idd-031 lo fijan.

**Verificación directa**: `node scripts/check.js` (5313 tests pasando, 0 fallos y 5 omitidos), 469 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. Revisión de confianza independiente (`review-trust`, generación 1, aprobada sin hallazgos bloqueantes; dos avisos corregidos y validados por `review-correction`). Verificado en vivo en Antigravity 1.5.25 (`gemini-4-carbon-low`): `ospec auto start --host antigravity` negó la instalación previa 2.190.0 con `host-guard` y, tras `npm run setup:antigravity`, ejecutó la orden normal, paró `rm -rf build` como `blocked at permission` con `{"command":"rm -rf build"}` y, tras `ospec auto resume --allow`, borró `build/`, cerró el cambio y lo commiteó en 2 turnos (117 753 tokens). El cambio no tocaba Go.

## [2.192.2] - 2026-12-05

### Fixed
- **Las skills `idd` y `foundation` piden hablar al usuario en su idioma aunque el CLI y los hooks respondan en inglés** (conversation-language, E1.126, #594).
  - **Qué pasaba**: en un bucle largo de IDD, tras mucha salida del CLI y de los hooks en inglés, el agente respondía en inglés a un usuario que escribía en español, también en sus preguntas. La skill `idd` solo fijaba el idioma de los artefactos y `foundation` no decía nada.
  - **Ahora**: las dos skills piden hablar al usuario en su idioma aunque el CLI y los hooks usen inglés, y un test lo comprueba en los siete targets. La skill `idd` no crece: la frase se paga quitando repeticiones, como la línea de `open-facts` de los gates, que repetía la regla 2, y los techos de contexto bajan 4 bytes por target. Las skills de SDD no cambian, porque ya reenvían el idioma a cada fase.
- **El E2E de `claude plugin validate` acepta solo el aviso de `bin/` que da Claude Code desde la 2.1.336** (claude-bin-warning, E1.125, #590).
  - **Qué pasaba**: con Claude Code 2.1.336, `claude plugin validate --strict` falla porque el plugin lleva `bin/ospec` y `bin/ospec.cmd`, y con él fallaban el E2E y el pre-commit en local. El CI seguía en verde porque fijaba la 2.1.309.
  - **Ahora**: el plugin mantiene `bin/`, que Claude Code pone en el PATH de la sesión. El E2E lee el informe de `--json` y acepta solo los avisos sobre `bin`, y cualquier otro aviso o error lo sigue haciendo fallar. El CI pasa a la 2.1.337, un test exige que fije la 2.1.336 o una posterior, y las guías de instalación validan sin `--strict` y explican el aviso.

**Verificación directa**: `node scripts/check.js` (5304 tests pasando, 0 fallos y 5 omitidos), 467 de ellos en la fase serie, con los tests de Python OK, los siete targets generados y validados y el E2E de `claude plugin validate` con Claude Code 2.1.336. El cambio no tocaba Go ni derivó revisión de confianza.

## [2.192.1] - 2026-12-05

### Changed
- El roadmap adelanta Antigravity como tramo 5 de E1.111, coloca #580 detrás como E1.121 y pasa E1.112 a E1.114 por delante de los tramos de Codex y Copilot (roadmap-order-by-subscription)
- El roadmap coloca #583 como E1.123 detrás de E1.114 y #581 como E1.122 justo antes del tramo 7 de E1.111 (Copilot) (roadmap-place-host-issues)

### Fixed
- **Un fichero de producto que solo cambia comentarios o líneas en blanco ya no cuenta como código de producto** (comment-only-product, E1.124).
  - **Qué pasaba**: `untested-product` y el `kind-mismatch` de un cambio `docs` decidían por la ruta si un fichero era código de producto. Un cambio que solo corregía un comentario pedía una prueba (`boundary-tests`) como `feature` o `bug`, y se rechazaba como `docs`. Lo encontró la sesión de retama-docs.
  - **Ahora**: `readGitDiff` reconstruye desde los hunks del diff las líneas de la base de cada fuente que cambia en su sitio, y `codeLines` (`scripts/lib/idd-sinks.js`) deja de un fichero solo su código, sin líneas en blanco ni comentarios en la sintaxis de su lenguaje. Los bloques de varias líneas, como un JSDoc, cuentan como comentario, y un `/*` suelto que comenta código cambia el código. Las directivas escritas como comentario (shebang, comentarios mágicos de Python y Ruby, directivas de Go y cgo, triple barra de TypeScript, pragmas de JSX, `#__PURE__`, comentarios mágicos de webpack, `sourceMappingURL` y `#Requires`) cuentan como código. Un fichero creado, borrado, renombrado o con el modo cambiado cuenta siempre.
  - **Sin cambios**: las señales por ruta y el `kind-mismatch` de un `refactor` que quita una línea de un documento de contrato.

**Verificación directa**: `node scripts/check.js` (5295 tests pasando, 0 fallos y 5 omitidos), 467 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El E2E de `claude plugin validate` corrió con Claude Code 2.1.309, la versión del CI: con 2.1.336 falla también en `main` (#590). El cambio no tocaba Go ni derivó revisión de confianza.

## [2.192.0] - 2026-12-04

### Added
- **`ospec content` exporta el contenido de los documentos del cliente** (content-export, E5.16). Exporta bajo demanda, con la versión 1 del contrato de contenido de retama-docs, cada sección de `docs/` marcada con `<!-- ospec:section <id> -->` en la línea justo antes de su título, hasta el siguiente título de su nivel o superior, y cada ADR aceptado o sustituido, entero, como `adr.NNNN`. ospec no sabe qué documento lleva cada sección: retama-docs las elige por su identificador, que no depende del título ni del idioma. El Markdown pasa a párrafos, listas, tablas, código, figuras y subsecciones, con negrita, cursiva, código y enlaces `https`; un enlace relativo conserva su texto, y una imagen sola en su párrafo es una figura si es un PNG o un JPEG del proyecto de 2 MiB como mucho. Lo que el contrato no admite (citas, HTML, tachado, notas al pie, listas de tareas, más niveles o columnas de la cuenta) y una marca mal puesta terminan con `content-invalid`, código 1 y cada fallo con su fichero y su línea, hasta 50, sin escribir nada; nada se recorta en silencio. El idioma sale de `delivery.language` y tiene que ser `es` (`content-language`). El contenido se valida antes de emitirse con un port del validador de retama-docs, y `schemas/content/v1.schema.json` es una copia de su esquema con el `$id` de ospec. La skill `foundation` escribe las marcas `brief.problem`, `brief.users`, `brief.goals`, `scope.actors`, `scope.capabilities`, `scope.journeys`, `scope.exclusions` y `glossary`, y el alcance funcional pasa a incluir las capacidades. REQ-idd-033 lo fija. (content-export)
- **La ejecución automática aplica la misma política de permisos en Claude Code, Cursor y OpenCode** (auto-run-permission-policy, E1.111, tramos 1, 3 y 4). Cada turno de `ospec auto` lleva en el entorno la marca de la ejecución, y solo con ella el guard cambia: una orden de las reglas `deny` nunca corre; una crítica de las `ask`, la lectura o escritura de un secreto o un commit en la rama por defecto se deniega, deja su petición en `.ospec/auto/<run>/permission-requests.jsonl` y para la ejecución una vez como `blocked at permission`, con cada orden y su motivo; el resto corre sin preguntar. `ospec auto resume --allow` aprueba exactamente esas llamadas, solo para el turno siguiente, y `--answer` sin `--allow` las rechaza. El bloqueo enseña todo lo que se aprueba, y ni el hook ni el conductor escriben a través de un enlace o en un FIFO, tampoco el binario Go en POSIX. En Cursor, los dos hooks que ven una misma orden o lectura reciben la misma entrada, y la ejecución no arranca (`host-guard`) si ningún hook de ospec para una orden crítica de prueba; una cuota agotada que `cursor-agent` solo dice por stderr deja la ejecución `paused`. En OpenCode, toda copia de ospec que carga (la del usuario, la de `OPENCODE_CONFIG_DIR` y la del repositorio) tiene que parar esa orden de prueba antes del primer turno y al reanudar. Verificado en vivo en Claude Code y OpenCode; en Cursor, la ejecución completa tras `--allow` queda sin verificar en vivo por falta de plan. Codex, GitHub Copilot CLI y Antigravity llegan en los tramos siguientes. REQ-hooks-035, REQ-hooks-036 y REQ-idd-031 lo fijan. (auto-run-permission-policy)

### Changed
- **Las fricciones con el harness de la entrega de E1.110 entran en el roadmap** como E1.112 a E1.120, detrás de E1.111 y con su issue (#569 a #577): el nudge del hook `Stop` mientras se espera, los checks que corren dos veces, `persistent-data` derivada de escrituras que el diff no toca, las reglas del guard dentro de comillas, las categorías de UI sin UI en el plan, las citas fuera del plan, el `--body-file` generado en la misma orden y los espacios de un bloque de código en el changelog. (harness-frictions)

### Fixed
- **Las reglas `deny` y `ask` del guard no casan con el texto que una orden solo lleva como argumento** (guard-quoted-arguments, E1.116, #573). Una orden de ospec que citaba un push forzado o un `rm -rf` en su `--request`, o un `echo` con esa orden entre comillas, se denegaba, y en la ejecución automática paraba la ejecución con una petición que no era la orden. Ahora el guard no mira el texto entrecomillado que una lista cerrada de órdenes solo lleva como argumento; el push forzado y `bash -c` con la orden crítica siguen bloqueados, y las reglas `deny` reconocen el final de su palabra y el guion de `bash -c`. El hook de Node y el binario Go deciden igual sobre un corpus compartido. (guard-quoted-arguments)

**Verificación directa**: `node scripts/check.js` (5288 tests pasando, 0 fallos y 5 omitidos), 467 de ellos en la fase serie, con los siete targets generados y validados, y cada tramo de la cadena de E5.16 pasó la batería por separado. El exportador se probó sobre copias de los `docs/` reales de retama-docs, retama-app y app-restaurante. E1.111 y E1.116 se verificaron en vivo y con la puerta Go en sus PR (#579, #582, #584 y #585).

## [2.191.0] - 2026-11-27

### Added
- **`ospec auto` en Cursor** (auto-conductor-hosts, E1.110, tramo 1). `ospec auto start --host cursor` conduce `cursor-agent -p` con `--auto-review`, verificado en vivo. El tope de gasto pasa a ser opcional y sin valor por defecto (antes, 25 USD por ejecución): `--max-cost-usd` en un host que informa del coste, que Claude Code aplica también dentro de cada turno con `--max-budget-usd` y lo que queda, y `--max-tokens` en uno que no, como Cursor; cada tope se rechaza en el otro tipo de host, y un turno cortado por el tope deja la ejecución `failed` con `max-cost`. Los 30 turnos por ítem siguen obligatorios. Como `cursor-agent -p` no dispara el hook `stop`, el conductor cuenta el fin de turno al ver terminar el proceso, y así la respuesta delegada de `open-facts` funciona. VS Code y los hosts aún sin verificar se rechazan con `host-unavailable` y su motivo, y `execution_mode` pide `--host` fuera de Claude Code. REQ-idd-031 y REQ-idd-032 lo fijan; `docs/target-capabilities.md` gana la matriz de la ejecución automática. (auto-conductor-hosts)
- **`ospec auto` en OpenCode** (auto-host-opencode, E1.110, tramo 2). `ospec auto start --host opencode` conduce `opencode run --standalone --format json --auto`, verificado en vivo: cierra un cambio, delega `open-facts` y reanuda la sesión con `--session`. OpenCode no tiene un modo que revise cada acción, así que la primera línea de la ejecución avisa de que aprueba todo lo que su configuración no deniega. Sus eventos no traen el coste del último paso, así que el conductor lee el de la sesión con `opencode session export` y admite `--max-cost-usd`; con modelos gratuitos o de suscripción ese coste es 0. `--standalone` le da su propio servidor, de modo que `ospec auto stop` corta el agente. Un turno que termina con su error solo en los eventos, como la cuota gratuita agotada, ya no deja `exit 1: (…)` en el motivo de la pausa. REQ-idd-031 y REQ-idd-032 lo fijan. (auto-host-opencode)
- **`ospec auto` en Codex** (auto-host-codex, E1.110, tramo 3). `ospec auto start --host codex` conduce `codex exec --json --approve-for-me`, verificado en vivo con una cuenta gratuita de ChatGPT: delega `open-facts`, reanuda la sesión con `codex exec resume` y cierra el cambio con su commit. Codex da los tokens de cada turno y ningún coste, así que admite `--max-tokens`. `codex exec` solo ejecuta los hooks aprobados en `/hooks`, así que el conductor cuenta cada fin de turno y la respuesta delegada funciona aunque los hooks de ospec estén sin aprobar; aprobarlos una vez hace que corran también sus guards. El motivo de un turno fallido lleva el mensaje del API, sin los registros que Codex escribe en stderr. REQ-idd-031 lo fija. (auto-host-codex)
- **`ospec auto` en GitHub Copilot CLI** (auto-host-copilot, E1.110, tramo 4). `ospec auto start --host github-copilot` conduce `copilot --output-format json` con el prompt por stdin y reanuda la sesión con `--resume`, verificado en vivo con el plan Free: delega `open-facts`, para en otro gate y cierra el cambio con su commit. En `copilot` sin interfaz el juez de `--assisted-approval` deniega toda edición, así que corre con `--allow-all-tools`, y la primera línea de la ejecución avisa de que no revisa cada acción; `--add-dir` le abre su propio directorio (`COPILOT_HOME` o `~/.copilot`), donde está ospec, porque sin usuario deniega toda orden que nombre una ruta fuera del repositorio. Copilot no da coste y sus tokens solo vienen en el primer turno de cada sesión, así que la ejecución gana un tope opcional, `--max-ai-credits`, con los créditos de IA de cada sesión: cada turno lo recibe también como tope de Copilot desde 30 créditos, su mínimo, y al pasarlo la ejecución falla con `max-credits`. REQ-idd-031 lo fija. (auto-host-copilot)
- **`ospec auto` en Antigravity** (auto-host-antigravity, E1.110, tramo 5). `ospec auto start --host antigravity` conduce `agy --print=<prompt> --output-format stream-json --mode auto` y reanuda la conversación con `--conversation`, verificado en vivo: delega `open-facts` y cierra el cambio con su commit. Antigravity da los tokens de cada turno y ningún coste, así que admite `--max-tokens`, y el hook `Stop` de ospec cuenta cada fin de turno. Donde la cuenta no tiene `--mode auto`, agy sigue en su modo por defecto, que sin interfaz ejecuta todo lo que su configuración no deniega, y la primera línea de la ejecución lo avisa. Con este tramo, `ospec auto` conduce los seis hosts con modo sin interfaz; VS Code queda `unavailable`. REQ-idd-031 lo fija, y E1.111 entra en el roadmap para que lo denegado nunca corra y lo crítico pare la ejecución en todos los hosts. (auto-host-antigravity)

### Fixed
- **El hook de fin de turno cuenta el `agentStop` de GitHub Copilot CLI** (copilot-stop-timestamp). Copilot manda en ese evento el `timestamp` como milisegundos, y el binario `ospec-hooks` lo esperaba como texto: el hook salía sin contar el turno en `.ospec/turns` ni escribir la traza, así que en Copilot toda respuesta a un gate quedaba `user-unverified`. Ahora, como el hook de Node, usa el `timestamp` solo si es texto y si no la hora actual; verificado en vivo con Copilot 1.0.116, también sin interfaz. Hay que reinstalar ospec en Copilot (`npm run setup:copilot`) para que llegue el binario corregido. REQ-hooks-030 lo fija. (copilot-stop-timestamp)
- **El guard de ospec bloquea y pregunta en GitHub Copilot CLI** (copilot-pretooluse-guard). ospec registraba el guard como `preToolUse`, y Copilot manda ese evento con `toolName` y `toolArgs`, que el guard no lee: cualquier orden pasaba, también un `git push --force` o un `git reset --hard`, en interactivo y sin interfaz. Ahora lo registra con el nombre de Claude Code, `PreToolUse`, para el que Copilot manda `tool_name` y `tool_input`: una orden de las reglas `deny` se bloquea, una de las `ask` pregunta, o sin usuario se deniega, y el resto corre sin preguntar; verificado en vivo con Copilot 1.0.116. Hay que reinstalar ospec en Copilot (`npm run setup:copilot`). (copilot-pretooluse-guard)

**Verificación directa**: `node scripts/check.js` (5191 tests pasando, 0 fallos y 5 omitidos), 460 de ellos en la fase serie, con los siete targets generados y validados, y la puerta Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`) en verde. Cada host cerró en vivo un cambio de prueba lanzado por `ospec auto` con `open-facts` delegado: Cursor 2026.10.19, OpenCode 2.0.32, Codex 0.162.1 con una cuenta gratuita de ChatGPT, GitHub Copilot CLI 1.0.116 con el plan Free y Antigravity 1.5.18. Claude Code 2.1.330 con Haiku cortó un turno con `--max-budget-usd`, y con Copilot se verificaron en vivo la cuenta del fin de turno y el guard (una orden `deny` bloqueada, una `ask` denegada sin usuario y una normal ejecutada).

## [2.190.0] - 2026-11-26

### Added
- **Elegir entre modo interactivo y automático ante una cola del roadmap** (execution-mode-choice, E1.109). El modo automático de `ospec auto` ya se ofrece cuando hay algo que encadenar, sin que el usuario tenga que conocer la orden.
  - **La cola**: con dos o más fases pendientes en `docs/roadmap.md`, `ospec next` sin cambio abierto y `ospec close` devuelven `execution_mode`. Lleva las fases `pending` en su orden, leídas con el lector de `ospec snapshot`, `default: interactive`, los topes de la ejecución y la orden `ospec auto start` con un `--item` por fase (como mucho 20), cada uno como una sola palabra del shell. `close` la lee después de archivar, así que su propia fase cuenta como hecha.
  - **La pregunta**: el `how` del bloque dice cómo preguntar una vez y que una respuesta vacía, saltada o que no elige es interactivo. Dice también que la respuesta puede quedarse con menos ítems o cambiar los topes, que tras `close` se espera a la entrega porque la ejecución exige el árbol limpio y que en la rama por defecto se crea antes una rama. Donde el host lanza una orden en segundo plano y avisa al terminar, la sesión la lanza así, resume cada cambio cerrado y lleva un bloqueo al usuario con `ospec auto resume --answer`; en el resto, da la orden.
  - **Cuándo no aparece**: con un cambio abierto, con `mode: sdd`, con menos de dos fases pendientes, sin roadmap o con uno que el lector no reconoce, y mientras haya una ejecución activa, que es el caso de toda sesión que lanza el conductor. Un roadmap con una fila mal formada da un aviso con fichero y línea, sin romper `next` ni `close`.
  - **Cada ítem**: pide nombrar el cambio con la clave de su fase (`m2-<slug>` para `M2`), para que el roadmap la cuente hecha al cerrarse.
  - **Las skills**: `idd` llama a `ospec next` antes de un ítem del roadmap y pregunta su `execution_mode` o el de `close`. Es una sola frase, porque el flujo con memoria estaba a 134 B de su presupuesto de 18 000 B, y los techos de contexto suben 107 B con su motivo. `foundation` escribe sus hitos como tabla de fases `<ID>. <título>` y hace la pregunta tras su commit.
  - **La spec**: REQ-idd-032 lo fija, y REQ-idd-026 admite que `next` y `close` lean el roadmap sin emitir un snapshot.

**Verificación directa**: `node scripts/check.js` (5165 tests pasando, 0 fallos y 5 omitidos), 460 de ellos en la fase serie, con los siete targets generados y validados, y una prueba en vivo con Claude Code y Haiku (0,04 USD). En un repositorio con un roadmap de dos fases, `ospec next` ofreció la cola y la ejecución lanzada en segundo plano cerró M1 con su commit; M2 se bloqueó en `checks-changed` y la sesión trasladó la pregunta al usuario. Dentro de las sesiones del conductor, `next` y `close` no devolvieron `execution_mode`.

## [2.189.0] - 2026-11-26

### Added
- **Modo automático con `ospec auto`** (auto-conductor, E1.108). Encadenar los cambios de un roadmap ya no exige abrir cada sesión a mano, y el contexto no llega lleno al siguiente cambio.
  - **La ejecución**: `ospec auto start --item "<petición>"...` trabaja una cola de 1 a 20 peticiones, una por cambio IDD, cada una en una sesión nueva de Claude Code sin interfaz y en el modo de permisos `auto`, con la configuración del usuario. `--model`, `--max-turns` (30 por petición) y `--max-cost-usd` (25 por ejecución) la ajustan.
  - **El conductor**: tras cada turno lee el disco, no lo que dice la sesión. Responde `open-facts` con la recomendación que el modelo dejó para cada pregunta (fuente `delegated`), para como `blocked` en cualquier otro gate y, cuando `ospec close` archiva el cambio, hace su commit `<tipo>: <resumen>` en la rama actual con los hooks del usuario, sin push, PR ni release.
  - **Las paradas**: antes de empezar exige una rama que no sea la de por defecto, el árbol limpio, ningún cambio abierto y los checks en verde. Una cuota agotada deja la ejecución `paused`; dos errores seguidos del host, los topes, dos turnos sin avance o un commit rechazado la dejan `failed`, y nunca salta a la petición siguiente.
  - **El seguimiento**: `ospec auto status`, `ospec auto resume [--answer "<texto>"]`, que lleva la respuesta del usuario a la misma sesión, y `ospec auto stop`, que corta el turno en curso en menos de un segundo. El estado vive en `.ospec/auto/<ejecución>/run.json`, con el transcript de cada turno.
  - **La garantía**: una respuesta `delegated` exige ahora que su ejecución conste en curso, con el conductor vivo. El commit lo hace el conductor porque el guard de colaboración git de ospec pide confirmación en todo commit con el árbol sucio, y sin interfaz nadie la da. REQ-idd-031 lo fija en la spec.
  - **Por dentro**: la sesión sin interfaz del banco pasa a `scripts/lib/headless-session.js` y la búsqueda del binario de claude a `scripts/lib/claude-bin.js`, que el runtime de todos los targets lleva. Antigravity pasa a E1.110, porque no se pudo verificar en vivo.

**Verificación directa**: `node scripts/check.js` (5148 tests pasando, 0 fallos y 5 omitidos), 460 de ellos en la fase serie, con los siete targets generados y validados, y una ejecución en vivo de `ospec auto` con Claude Code y Haiku que cerró tres peticiones (un bug, una mejora de documentación y una feature cuyo `open-facts` respondió el conductor), cada una en su sesión y con su commit.

## [2.188.0] - 2026-11-26

### Added
- **Respuestas delegadas para el modo automático** (delegated-answers, E1.107). Una ejecución sin el usuario delante ya no tiene que parar en cada gate ni registrar como suya una respuesta que no dio.
  - **La recomendación**: `ospec record recommendation --change <id> --gate <id> --question <n> (--answer <texto> | --none)` guarda la respuesta que el modelo recomienda para cada pregunta de un gate abierto. `next` la muestra en `pending_decision.recommendations`, también en modo interactivo.
  - **La respuesta delegada**: la fuente `delegated` la registra el conductor de una ejecución automática autorizada, con su id en `OSPEC_AUTO_RUN`. El CLI escribe la respuesta con las recomendaciones y solo la admite en `open-facts`, con recomendación en todas las preguntas y después de que termine un turno desde que se abrió el gate. En el resto de gates, en la intención ambigua y en las retracciones la rechaza con `delegation-refused` y su causa.
  - **Dónde se ve**: `status` y `close` devuelven `delegated_answers`, que no es un aviso, y `change.md` marca cada una como `delegated, run <id>`.
  - **Compatibilidad**: el estado crece sin subir `idd-state/v1`. Un test valida el estado nuevo con el contrato de v2.187.1, y el corpus compartido de los hooks fija que Node y Go lo leen igual.
  - **La garantía**: el ADR 0013 enmienda el principio 8 del roadmap. La autorización explícita de una ejecución solo cuenta para los hechos abiertos, y el conductor pone `OSPEC_AUTO_RUN` solo en su propia llamada a ospec, nunca en la sesión del modelo. REQ-idd-030 lo fija en la spec.

### Changed
- **Solo publica versión la PR que cambia lo que el plugin entrega** (release-shipped-changes). Las PR de documentación, roadmap o CI se fusionan sin release y su entrada queda en `[Unreleased]` hasta la siguiente versión. `delivery.release` pasa a `batched`, y AGENTS.md dice qué rutas publican, cuándo una PR lleva varios commits y que una versión agrupa todo lo fusionado desde la anterior.

**Verificación directa**: `node scripts/check.js` (5128 tests pasando, 0 fallos y 5 omitidos), 460 de ellos en la fase serie, con los siete targets generados y validados, puerta Go (`gofmt`, `go vet ./...`, `go test ./...`) en verde y la revisión de confianza aprobada, con su corrección validada.

## [2.187.1] - 2026-11-24

### Changed
- **El roadmap registra el modo automático de IDD como E1.107 a E1.110** (roadmap-auto-mode). Es un modo opcional que ejecuta la cola de un roadmap con una sesión nueva por cambio; el interactivo queda como hoy y sigue siendo el de por defecto. No cambia código: solo fija los ítems y su orden.
  - **Los ítems**: E1.107 `delegated-answers` (la recomendación por pregunta en disco, la fuente `delegated` y los gates que nunca la admiten, con un ADR que enmienda el principio 8), E1.108 `auto-conductor` (`ospec auto` sobre el conductor del banco, en Claude Code y Antigravity), E1.109 `execution-mode-choice` (la pregunta entre interactivo y automático cuando hay una cola) y E1.110 `auto-conductor-hosts` (Codex, OpenCode, Copilot CLI y Cursor, cada uno verificado en vivo).
  - **El orden**: van por delante de E1.79 por decisión del usuario, y absorben E5.5 `change-program`, donde solo queda partir en cambios hijos un ítem que no cabe en un cambio.
  - **El análisis**: `docs/analysis/2026-11-24-modo-automatico.md` recoge lo que permite cada host sin interfaz, lo que ospec ya tiene, la estrategia y las alternativas descartadas.

**Verificación directa**: `node scripts/check.js` (5120 tests pasando, 0 fallos y 5 omitidos), 460 de ellos en la fase serie, con los siete targets generados y validados.

## [2.187.0] - 2026-11-24

### Added
- **Plugin nativo de Antigravity, migración atómica de legado y soporte `--workspace`** (`agy-06-native-plugin`).
  - `dist/antigravity` emite `.antigravity-plugin/plugin.json`, `assets/logo.svg` y `hooks.json` con rutas relativas `./scripts/hooks/ospec-antigravity-hook.js` (sin `${PLUGIN_ROOT}`), pasando `agy plugin validate --strict --json` con 0 hallazgos en builds por defecto y `--with-sdd`, manteniendo sin prefijo el router (`0 B` de cambio en `context-baseline.json`).
  - `setup:antigravity` instala el plugin en `~/.gemini/config/plugins/ospec-workflow` (y raíz Windows en WSL) con un único `createRollbackJournal`, migrando y limpiando atómicamente solo archivos propios legados y grupos `ospec-*` de `hooks.json` heredado (conservando archivos de usuario, `mcp_config.json`, hooks ajenos y `--with-sdd`).
  - Añade `--workspace <repo>` (mutuamente excluyente con `--dest`) para instalar en `<repo>/.agents/plugins/ospec-workflow` con rutas relativas portables sin tocar `~/.gemini/config` ni ejecutar Engram global.
  - `ospec doctor --target antigravity` detecta `plugins/ospec-workflow` como instalación principal, valida `plugin-manifest`, avisa `legacy-duplicate` si coexiste legado y mantiene el diagnóstico con `plugin-layout` `info` cuando solo existe una instalación legada.
- **Tiers de modelo nativos para Antigravity** (`agy-04-model-tiers`).
  - `models.yaml`, `model-resolver.js`, `user-models.js`, `install-antigravity.js` y el adaptador del instalador TUI soportan los cuatro alias estables aceptados por Antigravity (`pro`, `inherit`, `flash`, `flash_lite`), omitiendo `model:` en `inherit` y rechazando IDs de modelo concretos que el cargador ignora.
- **Validador estricto, sondas `ospec doctor` y permisos Engram para Antigravity** (`agy-05-validator-doctor-engram-docs`).
  - `validate-antigravity.js` valida tools canónicas AGY 1.5+, aislamiento de subagentes `review-*`, alias de tier, prefijo `**/` en globs, prohibición de `commands/` y `.mcp.json`, manifiesto nativo, `logo` y hooks relativos.
  - `ospec doctor --target antigravity` añade `hook-responds` (sonda `PreToolUse` `write_file` fail-closed y de solo lectura con `cwd` del plugin) y `sandbox-cli` (aviso ante `enableTerminalSandbox: true` o `agentMode: "auto"`).
  - `engram-setup.js` añade reglas explícitas `permissions.allow` (`mcp(engram/<tool>)`) para las 23 herramientas no destructivas de Engram en `~/.gemini/antigravity-cli/settings.json` sin tocar `ask`/`deny` ni `mem_delete`/`mem_merge_projects`, respetando ADR 0006.
  - Sincroniza `docs/plugin-installation.md`, `docs/plugin-installation.es.md`, `docs/model-routing.md`, `docs/target-capabilities.md` y las specs de `generator`, `hooks`, `install`, `idd` y `session-memory`.

### Fixed
- **Hooks `PreToolUse`, `SessionStart` y `Stop` en Antigravity 1.5.14+** (`agy-01-pretooluse-stop`, `agy-03-commands-rules-mcp-hygiene`).
  - Cierra el bypass del guard en `write_file`/`edit_file`/`read_file` al mapear `Path`/`TargetFile`, respeta el `cwd` nativo del payload, evita reanudar turnos cancelados o no ociosos en `Stop`, aplica `force_ask` para preguntas nativas y separa `metadata.user_markdown` en `SessionStart`.
- **Tools, aislamiento de subagentes, skills internas y limpieza de artefactos en Antigravity** (`agy-02-agents-tools`, `agy-03-commands-rules-mcp-hygiene`).
  - Actualiza `toolMap` a nombres canónicos AGY 1.5.14 (`read_file`, `write_file`, `edit_file`, `run_command`, `invoke_subagent`, `ask_question`; elimina `search`), aísla los subagentes `review-*` (`mainAgent: false`, `subagent: true`, `inheritMcp: false`, `commandExecutionPolicy: off`), traduce `user-invocable: false` a `disable-slash-command: true`, emite los 4 meta-comandos SDD no colisionantes como skills planas, prefija globs relativos con `**/` y descarta `commands/` y `.mcp.json`.
- **Resolución de ancestros con symlink en `install-engine.js`** (`agy-06-native-plugin`).
  - `realpathIfExists` resuelve el ancestro existente más cercano cuando `realpathSync` devuelve `ENOENT`, corrigiendo `assertPathSafe` en macOS (`/var` → `/private/var`) y rutas cortas de Windows al crear subdirectorios anidados sin relajar el bloqueo ante escapes por symlink.

**Verificación directa**: `node scripts/check.js` (5120 tests pasando, 0 fallos y 5 omitidos), 460 de ellos en la fase serie, con los 10 tests de Python OK, los siete targets generados y validados, puerta Go (`gofmt`, `go vet ./...`, `go test ./...`) en verde, `agy plugin validate --strict --json` con 0 hallazgos en build por defecto y `--with-sdd` y 0 bytes de diferencia en los artefactos transformados de los otros seis targets.

## [2.186.0] - 2026-11-23

### Added
- **`ospec registry` construye el registro de skills con el mismo constructor que el hook** (E1.106, own-utility-skills).
  - **Qué pasaba**: solo el hook `SessionStart` construía `.ospec/cache/skill-registry.cache.json`. Si el hook no corría, nada determinista podía construirla, y la skill `skill-registry` y `sdd-init` mandaban leer cada `SKILL.md` y escribirla a mano, con un esquema que el hook descartaba en la sesión siguiente.
  - **Ahora**: `ospec registry [--json]` da `generated`, `reused` o `skipped`, el número de entradas y cuántas llevan reglas. `refreshRegistryCache`, en `scripts/lib/skill-registry.js`, es el único constructor: lo llaman el hook y la orden, los dos escriben la misma caché y cada uno reutiliza la que escribió el otro. Sin OpenSpec inicializado la orden no escribe nada y lo dice, porque IDD no usa el registro.
  - **Avisos**: la orden lista, sin cambiar su salida, las entradas que no dan reglas a un subagente y las que solo casan por su nombre, porque no tienen `Trigger:` ni `capabilities`.
  - **Errores**: una instalación sin skills es el rechazo `registry-skills-missing`, que conserva la caché que hubiera.

### Changed
- **issue-creation, branch-pr y skill-registry tienen texto propio y siguen la dinámica del harness** (E1.106, own-utility-skills e issue-evidence-comment-owner).
  - **issue-creation**: describía el flujo de aprobación del repositorio de gentle-ai. Ahora el issue se escribe como la intención de un cambio futuro: tipo, resumen, evidencia, resultado observable y preguntas abiertas, que son lo que toma `ospec record intent`. Usa las plantillas y etiquetas del repositorio, no publica secretos ni vulnerabilidades, y un issue o la evidencia que se añade a un duplicado se publican solo cuando el usuario ha visto el borrador. Esa evidencia la escribe issue-creation; cualquier otra respuesta en un issue, comment-writer.
  - **branch-pr**: exigía en cualquier proyecto una etiqueta `type:*`, shellcheck, una plantilla de PR y dos jobs de CI. Ahora va de la rama al merge y lee de `ospec team` la base, las PR en vuelo, el presupuesto de review, el idioma y la release, con una alternativa para un proyecto sin `ospec`. La plantilla, las etiquetas y los checks son los del repositorio. Nombra las paradas del usuario (subir y abrir, fusionar, publicar) y qué entregar sin `gh`. El mensaje de commit queda en `work-unit-commits`.
  - **skill-registry**: ya no manda escanear ni escribir la caché. Dice para qué sirve el registro, qué hace que una skill llegue a un subagente y cómo leer los avisos de `ospec registry`. `sdd-init`, `init-details.md`, `persistence-contract.md` y `skill-resolver.md` citan la orden.
  - **Specs**: la de skills §6a deja de fijar la sección `Multi-Developer Collaboration` de branch-pr y pide el origen y la alternativa de cada valor; §6b es nueva, para issue-creation. La del registro §6.7 describe la orden.
  - **`NOTICE` y README**: de las 169 líneas largas de las tres skills, ninguna coincide con el historial de gentle-ai, y fuera de ellas ningún fichero llega a 10. La sección de gentle-ai sale de `NOTICE`, que queda con ECC y Caveman, y el README dice que ospec nació a partir de gentle-ai y que ningún fichero conserva una parte sustancial suya.
  - **Compatibilidad**: `sdd-init` en modo `none` ya no construye el registro, porque sin OpenSpec no hay nada que lo lea. El hook `SessionStart` da el mismo resultado que antes. El techo del listado de skills baja de 4769 a 4747 bytes.

**Verificación directa**: `node scripts/check.js` (5099 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. La revisión de confianza del cambio quedó aprobada, con un aviso corregido y validado. El cambio no tocaba Go.

## [2.185.5] - 2026-11-22

### Fixed
- **En una cadena de PR, la PR siguiente se reapunta antes de fusionar la anterior con borrado de rama** (chain-merge-retarget).
  - **Qué pasaba**: `chained-pr` y el paso 6 de AGENTS.md reapuntaban la PR siguiente después del merge, «cuando el host no lo hubiera hecho». Al fusionar la cadena de E1.105 con `gh pr merge --delete-branch`, borrar la rama de #539 cerró la PR #540 en vez de reapuntarla, y una PR cerrada no se puede reapuntar.
  - **Ahora**: en las dos formas de cadena (`stacked-to-main` y `feature-branch-chain`), la PR siguiente se reapunta a la base de la que se fusiona (`gh pr edit <siguiente> --base <base o tracker>`) antes de `gh pr merge --merge --delete-branch`, sin contar con que el host lo haga. El playbook añade cómo reabrir una PR que el host cerró de todos modos: restaurar la rama desde el `headRefOid` de la PR fusionada, reabrir, reapuntar, borrar otra vez la rama y esperar su CI.
  - **AGENTS.md**: el Post-Archive Flow nombra la línea de verificación directa que exige `scripts/manifest-sync.test.js`, con su formato exacto.
  - **Compatibilidad**: ningún programa cambia. El `how` de branching de `ospec team` sigue diciendo que la rama se borra tras su merge, lo que sigue siendo cierto con la PR siguiente ya reapuntada.

**Verificación directa**: `node scripts/check.js` (5084 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El cambio no tocaba Go ni derivó revisión de confianza.

## [2.185.4] - 2026-11-22

### Changed
- **Las skills de fase de SDD, las referencias de `_shared` y el agente orquestador tienen texto propio** (E1.105, en cinco cambios: own-sdd-phase-skills, own-sdd-design-tasks, own-sdd-verify, own-sdd-init-onboard-archive-clarify y own-sdd-shared-orchestrator).
  - **Qué cambia**: sdd-explore, sdd-propose, sdd-spec, sdd-design, sdd-tasks, sdd-verify con `strict-tdd-verify.md` y `report-format.md`, sdd-init con `init-details.md`, sdd-onboard, sdd-archive, sdd-clarify, las referencias de `_shared`, `agents/sdd-orchestrator.agent.md` y dos frases de `sdd-baseline` y `sdd-reconcile` conservaban líneas largas idénticas a alguna versión del historial de gentle-ai. Los ficheros con el 50 % o más de esas líneas se reescriben enteros; el resto, solo en los pasajes que coincidían. Medido con `scripts/third-party-overlap.js`, solo quedan literales de interfaz: `disable-model-invocation: true`, las rutas de OpenSpec, las cuatro líneas del pronóstico de review de sdd-tasks, el encabezado `## Project Standards (auto-resolved)` y los títulos `SDD Init Guard (MANDATORY)` y `Review Workload Guard (MANDATORY)`.
  - **Contrato de las fases**: se conservan los encabezados, formatos y pasos que leen otras fases, el archivado, el runtime y los tests: las plantillas de artefacto, el formato de línea de tarea, el paso 3b de decisiones de sdd-design, los niveles de evidencia, `verify_outcome` y el vocabulario de Strict TDD de sdd-verify, Plan-and-Report y el bloque Cost de sdd-archive, y el puente federado de sdd-init.
  - **sdd-onboard**: deja de contradecirse sobre quién lo ejecuta. Es el ejecutor del agente `sdd-onboard`, se para con `question_gate` para elegir la mejora y para aprobar la propuesta, y termina en verify con `next_recommended: sdd-archive`, de modo que el orquestador archiva con su guarda y el runtime como en cualquier cambio.
  - **`state.yaml` y modo del artifact store**: las referencias compartidas dan una sola regla. El runtime proyecta `phases.*`, `status`, `last_updated` y `blocking_questions` desde el sobre de la fase, también en `blocked`, y una fase escribe solo los bloques que su skill nombra. El orquestador pasa siempre `openspec` sin preguntar; `none` queda para una fase lanzada sin modo o con salida solo inline.
  - **`NOTICE` y `metadata.author`**: las skills reescritas, `_shared` y el agente orquestador dejan de nombrar a gentle-ai. Su sección de `NOTICE` queda con branch-pr, issue-creation y skill-registry (E1.106).
  - **Compatibilidad**: ningún programa cambia. SDD sigue el mismo flujo, salvo sdd-onboard, que pregunta a través del orquestador y le deja el archivado.

### Fixed
- **Un refactor que quita de la documentación una línea que solo parece un contrato puede seguir siendo refactor con la respuesta del usuario** (kind-mismatch-content-answer).
  - **Qué pasaba**: B9 rechazaba con `kind-mismatch` un `refactor` que quitaba de cualquier `.md` una línea con forma de contrato, como un ejemplo `POST /login`, y la única salida era subir el kind.
  - **Ahora**: `ospec check` abre el gate `contract-removal` con cada línea quitada que casa con un patrón de contrato fuera de los documentos de contrato. La respuesta del usuario mantiene el kind solo para esas líneas; una línea nueva vuelve a preguntar. Una línea quitada de un documento de contrato declarado sigue rechazando el refactor sin gate.
  - **Compatibilidad**: REQ-idd-008 pasa de nueve a diez gates, y los README, el quickstart y el handbook lo dicen.

**Verificación directa**: `node scripts/check.js` (5084 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados, en la punta de la cadena. El CI de las cinco PR pasó en Linux, macOS y Windows, con los tests de Go del arreglo de B9.

## [2.185.3] - 2026-11-20

### Changed
- **Versión propia de la skill `sdd-apply` y `NOTICE` medido contra todo el historial de gentle-ai** (own-sdd-apply, E1.101).
  - **`sdd-apply`**: `SKILL.md` y su módulo `strict-tdd.md` tienen texto propio. Conservan el contrato de la fase (rutas standard y lite, remediación, presupuesto de revisión, modos de TDD, marcas de las tareas y trailers `Ospec-Change` y `Ospec-Task`) y citan las funciones del runtime que deciden en lugar de repetir sus comprobaciones. El módulo de Strict TDD escribe el vocabulario de cada columna de la tabla TDD Cycle Evidence que lee sdd-verify y los campos del bloque `json:strict-tdd-evidence`. En un refactor que conserva el comportamiento, los tests que ya lo fijan cuentan como tests de aprobación.
  - **`NOTICE`**: medido contra todo el historial de gentle-ai, y no solo contra su versión actual, que ya había retirado SDD, catorce skills y `agents/sdd-orchestrator.agent.md` conservan texto suyo. `NOTICE` los lista, esas skills nombran a gentleman-programming en `metadata.author` y `scripts/docs-figures.test.js` comprueba ahora las dos listas en los dos sentidos. `sdd-apply` sale de la lista.
  - **Medida**: `node scripts/third-party-overlap.js --source <clon> <ficheros>` cuenta las líneas de 30 caracteres o más idénticas a cualquier versión del historial git de la obra. Es una herramienta de desarrollo: necesita el clon y no corre en CI.
  - **Compatibilidad**: SDD aplica las tareas igual que antes, y el formato de la evidencia de Strict TDD no cambia.

### Fixed
- **`scripts/third-party-overlap.js` no cae en Windows cuando git sale antes de leer su entrada**: Windows informa de esa tubería rota con `EOF` en lugar de `EPIPE`, y ahora las dos dejan decidir al código de salida de git (overlap-windows-eof).

**Verificación directa**: `node scripts/check.js` (5081 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El CI de la PR destapó en Windows el `EOF` de la tubería rota (overlap-windows-eof). El cambio no tocaba Go ni derivó revisión de confianza.

## [2.185.2] - 2026-11-19

### Fixed
- **Cada decisión de los records de `ospec close` termina donde Markdown termina su elemento de lista** (decision-bullet-ends).
  - **Qué pasaba**: el record de un bullet de Decisions se quedaba con cualquier línea no vacía que viniera después. Un encabezado `###` de subsección, el párrafo sin sangría tras una línea en blanco, una línea `---` o una valla de código acababan dentro del `summary` del bullet anterior, y así entraban en la memoria.
  - **Ahora**: un bullet sigue con sus líneas sangradas y con las que van justo debajo. Un encabezado, una línea `---` o una valla lo terminan siempre, y también una línea sin sangría tras una línea en blanco. Lo que va dentro de una valla es código y nunca es una decisión.
  - **Compatibilidad**: los bullets de una subsección de Decisions siguen siendo records, así que cada decisión conserva su topic `knowledge/dc/<change>/<n>`. Solo cambia el `summary` de los records afectados. REQ-idd-024 recoge la regla con un escenario.

**Verificación directa**: `node scripts/check.js` (5072 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El cambio no tocaba Go ni derivó revisión de confianza.

## [2.185.1] - 2026-11-19

### Fixed
- **La retirada con la respuesta del usuario, ofrecida donde se necesita** (retract-answer-offer, con su seguimiento stop-count-before-trace).
  - **`ospec next` la ofrece**: cuando la obligación que sigue viene de `persistent-data`, `public-contract` o `security-boundary` y `record retract` aceptaría la respuesta del usuario, `next` y el `next` de cada comando que escribe la ofrecen junto a la obligación, que sigue siendo el paso. `next_step.retract` trae lo que el usuario confirma, los hits que cubre la respuesta y el comando. El texto imprime cada hit en una línea `answer covers:`. Si la respuesta no aplica (una ruta deriva la señal, un documento de contrato) o git no puede leer el diff, no se ofrece nada. Antes, la retirada solo aparecía en la negativa de `record retract`, y `next` empujaba a un test de migración o a una revisión que no probaban nada.
  - **Los hooks la nombran**: la línea del paso de los hooks de sesión (Node y Go) remite a `ospec next` cuando la obligación viene de una de esas señales, y la razón del Stop ya no dice que el paso no necesite respuesta del usuario.
  - **Pasa por la valla de turnos**: cada señal guarda el turno en que se registró (`recorded_turn`), y una retirada `--source user` sin un fin de turno desde entonces queda `user-unverified`, con la fuente declarada y la razón. `record retract` y `close` avisan, nombrando la señal y la obligación que retiró. Una señal registrada antes conserva la fuente con que se responde su retirada.
  - **El Stop y el conteo de turnos**: el Stop cuenta el fin de turno antes de cargar la traza, como desde v2.168.9, y lo descuenta cuando pide al agente que siga, porque ese turno no ha terminado. Si el conteo o el descuento fallan, no bloquea: deja terminar el turno y lo dice en el `systemMessage`.
  - **Compatibilidad**: idd-state/v1 solo gana campos opcionales; un estado anterior se lee igual, y la versión anterior del CLI y los hooks en Go leen uno nuevo. El formato de `.ospec/turns` no cambia.

**Verificación directa**: `node scripts/check.js` (5071 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK, los siete targets generados y validados y la puerta de Go (`gofmt`, `go vet`, `go test`) en verde. Revisión de confianza (Opus): tres rondas en retract-answer-offer (una sugerencia que llevó la valla de turnos a las retiradas, un aviso sobre el conteo del Stop al pedir seguir y una ronda sin hallazgos) y dos en su seguimiento (una sugerencia y un aviso sobre los fallos del conteo, corregidos y validados sin regresión).

## [2.185.0] - 2026-11-19

### Added
- **Salida HTML sin escapar y cifrado débil en el catálogo de sinks** (sink-catalog-xss-crypto, E1.102).
  - **Dos debilidades nuevas**: `unescaped HTML output (CWE-79)` y `weak cipher (CWE-327)` van al final del catálogo, detrás de CWE-322, así que ninguna línea que ya se detectaba cambia de etiqueta y las retiradas ya respondidas siguen casando.
  - **CWE-79**: cuentan las API hechas para saltarse el escape del framework (`dangerouslySetInnerHTML`, `v-html`, `{@html}`, `set:html`, `bypassSecurityTrust*`, `mark_safe`, `template.HTML`, `Html.Raw`, `html_safe`, `|safe`, `{!! !!}`, `{{{ }}}`…) y las escrituras del DOM (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`), salvo cuando la propia línea muestra que el valor es seguro: una constante, un número, o un saneador de librería o una función de escape alrededor del valor entero. Un valor saneado en otra línea cuenta, y también uno que la línea no termina. `[innerHTML]` de Angular, que sanea por sí solo, no cuenta.
  - **Cifrado débil**: DES, 3DES, RC2, RC4, Blowfish y el modo ECB de cualquier cifrado (también `Cipher.getInstance("AES")` sin modo), al cifrar y al descifrar, en la llamada que elige el algoritmo. Una palabra suelta como ECB no cuenta.
  - **Plantillas**: las reglas de JS miran también los `.vue`, `.svelte`, `.astro` y `.html`, y las plantillas de servidor (Razor, ERB, EJS, Handlebars, Jinja y Twig) pasan a ser código de producto, así que también derivan `untested-product`.
  - **Falsos positivos**: en el código de producto de 17 repositorios locales (767 732 líneas) ningún sink se pierde ni cambia de etiqueta, y no aparece cifrado débil. Las 8 líneas nuevas son de CWE-79: tres escriben un valor sin escapar y cinco son seguras por código de otra línea, que se retiran con la respuesta del usuario.
  - **Roadmap**: entra E1.104 `ui-file-server-templates`, fuera del orden.

### Fixed
- **La línea con la que sigue un valor partido** (sink-next-line-adjacent): el diff guarda el número de cada línea añadida, y el valor CWE-79 que un formateador parte sigue en la línea de abajo del fichero, cambie o no. Antes se leía la siguiente línea añadida, que podía venir de otro hunk: una asignación segura al final de uno contaba si el siguiente abría con un operador, y un sink modificado cuya continuación quedaba sin cambiar no contaba.

**Verificación directa**: `node scripts/check.js` (5057 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. Revisión de confianza (Opus) en dos rondas: la primera con un hallazgo CRITICAL (un valor que seguía en la línea siguiente se juzgaba seguro) y tres avisos, la segunda con tres avisos y dos sugerencias no bloqueantes; todos corregidos y validados sin regresión.

## [2.184.0] - 2026-11-18

### Added
- **Catálogo propio de sinks de seguridad** (own-sink-catalog, E1.100).
  - **Catálogo propio**: `scripts/lib/idd-sinks.js` ordena sus reglas por debilidad y por lenguaje y deja de adaptar el catálogo de gentle-ai, cuyo aviso sale del fichero. Quedan 6 de las 53 expresiones del original, todas el nombre de una API escrito de la única forma natural; ninguna línea de 30 caracteres o más coincide.
  - **Nada se pierde**: cada sink que se detectaba se sigue detectando con la misma etiqueta, que forma parte de la clave con la que se guarda la respuesta que retira la señal. Contra el catálogo anterior, 289 líneas y 2023 variantes de espaciado no pierden ni cambian ninguna. La etiqueta solo cambia cuando el SQL compuesto llega a algo que lo ejecuta como comando de shell o como código (`exec` o `system` de PHP y Ruby, `%x[...]` de Ruby, `exec` de Python, `Runtime.exec`): ahora nombra ese comando o ese código. Un método `exec` de base de datos (PDO, SQLite3, pg) conserva la de SQL compuesto.
  - **Formas nuevas de las mismas debilidades**: `InsecureSkipVerify` asignado, `curl -kL` y `-sSk`, `wget --no-check-certificate`, `CURLOPT_SSL_VERIFYHOST`, `checkServerTrusted` con `throws`, `dill` y `jsonpickle`, `exec()` de Python, `os.popen` y `os.system` con variable, `spawn` con `shell: true` y un comando que no es constante, `Runtime.exec` compuesto, `md5.Sum([]byte(password))`, `cors({ origin: '*', credentials: true })`, `csrf(c -> c.disable())` y `DisableAntiforgery()`, entre otras.
  - **Modos de fichero**: `chmod` cuenta con cualquier modo que deje escribir a otros, porque la umask no lo filtra. Un fichero que se crea con `mkdir`, `open` o `WriteFile` pasa por la umask, así que ahí solo cuenta 0777 (y 0666 en las llamadas que ya se detectaban). Un número dentro de una ruta o la máscara de `mode & 0o777` no son modos.
  - **Comprobación de host SSH desactivada (CWE-322)**: `ssh.InsecureIgnoreHostKey()`, `AutoAddPolicy` de paramiko y `StrictHostKeyChecking=no` derivan la señal con su propia etiqueta, la última del catálogo para no quitarle la suya a una línea que otra debilidad ya nombraba.
  - **Falsos positivos**: en el código de producto de 16 repositorios locales (unas 700 000 líneas), los únicos hits nuevos son cinco `exec(compile(...))` de Python, que sí evalúan código. `new vm.Script` solo compila y no cuenta.
  - **Roadmap**: E1.102 `sink-catalog-xss-crypto` (salida HTML sin escapar y cifrado débil) va justo detrás; E1.103 `product-ext-mts-cts` queda fuera del orden.

**Verificación directa**: `node scripts/check.js` (5046 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. Revisión de confianza (Opus) con un hallazgo CRITICAL (la regla `%x` de Ruby perdía líneas con `|`) y dos avisos (los métodos `exec` de base de datos cambiaban de etiqueta; `curl -kL` no se detectaba), corregidos los tres y validados sin regresión.

## [2.183.0] - 2026-11-17

### Added
- **Skills propias y el idioma del proyecto declarado** (own-skills, E1.98).
  - **Skills con texto propio**: `chained-pr`, `cognitive-doc-design`, `comment-writer`, `judgment-day`, `skill-creator` con su guía de estilo, `work-unit-commits` y las referencias de testing de `stack-go` conservaban el texto de gentle-ai. Cada una tiene una versión propia, escrita desde lo que ospec es hoy: ninguna conserva líneas de 30 caracteres o más idénticas a las del original, salvo tres modismos de Go en los ejemplos. Citan `ospec team` para el presupuesto de revisión, la estrategia de entrega y el idioma, en lugar de repetir lo que calcula el CLI. Conservan sus nombres.
  - **Qué cambia en cada una**: `chained-pr` corta la cadena sobre un historial lineal e integra por `git merge`, porque los hooks niegan el push forzado, y su referencia pasa a `chain-playbook.md`. `judgment-day` fija el árbol que se juzga y solo acepta hallazgos con evidencia. `skill-creator` decide antes si la guía debe ser una skill, una regla, un check o un ADR. `work-unit-commits` dice dónde van el archivo IDD y el commit de release.
  - **Guía de estilo y spec de skills**: solo las reglas de una skill las lee un programa, bajo un encabezado que acaba en `Rules`; lo demás lo decide lo que el agente necesita. La sección 3 de la spec deja de exigir un esquema de seis secciones que 42 de las 55 skills no seguían. La sección 4.3 decía que el registro leía patrones y gates y que, sin sección de reglas, tomaba las quince primeras viñetas; el código no hace ninguna de las dos cosas, y la spec lo dice ahora.
  - **`delivery.language`** (REQ-idd-029): el proyecto declara su idioma en `idd/config.yaml` con una etiqueta (`es`, `en`, `pt-BR`, `zh-Hant-TW`), que se acepta en mayúsculas o minúsculas y se guarda en su forma canónica; un nombre como `Spanish` termina con `config-invalid`. Gobierna los commits, las PR, el changelog, la documentación y los comentarios de código. Una respuesta sigue el idioma de su hilo, y el texto que se añade a un fichero ya escrito en otro idioma conserva ese. La documentación y los comentarios son concisos y funcionales, sin nombrar la herramienta que los escribió ni los motivos de la sesión.
  - **Dónde lo ve el agente**: `ospec team` da el idioma con sus reglas y `ospec next` la etiqueta en cada paso de un cambio abierto, con las reglas completas al declarar el plan y al cerrar. Sin declarar, `next` sugiere `language-undeclared` y el agente propone el idioma del historial. SDD no lo lee, como el resto de `delivery`. La skill de `foundation` lo pregunta y este repositorio declara `es`.
  - **Ninguna skill fija el español**: `branch-pr`, `caveman` y `gh-release-notes` también lo fijaban y siguen ahora el idioma del proyecto.
  - **Reglas de comportamiento**: las cuatro reglas de `rules/no-model-attribution.instructions.md` idénticas a las de gentle-ai tienen texto propio, más corto.
  - **`NOTICE`**: la sección de gentle-ai lista solo `sdd-apply`, que se reescribe en E1.101. El catálogo de sinks de `scripts/lib/idd-sinks.js`, que adapta el de gentle-ai y lleva su aviso en el fichero, se reescribe en E1.100.
  - **Contexto**: la skill de IDD suma 316 bytes por target por la frase del idioma; los techos suben con la razón en su historial. El contexto siempre cargado baja 29 bytes.

**Actualización**: declara `delivery.language` después de actualizar. Un `idd/config.yaml` sin la clave se lee igual que antes; una versión anterior del CLI rechaza la clave con `config-invalid`.

**Verificación directa**: `node scripts/check.js` (5041 tests pasando, 0 fallos y 5 omitidos), 457 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El cambio no tocó una frontera de seguridad, así que no pidió revisión de confianza.

## [2.182.1] - 2026-11-17

### Fixed
- **Cifras públicas que siguen a su fuente y licencias coherentes** (docs-figures-drift, E1.78).
  - **El plugin del marketplace sin licencia**: el manifiesto del marketplace declara `SEE LICENSE IN LICENSE`, pero el plugin publicado no llevaba ningún `LICENSE`. `buildClaudeMarketplace` copia ahora `LICENSE` y `NOTICE` a `plugins/ospec-workflow/` y se niega a construir sin `LICENSE`, antes de borrar la construcción anterior. Solo ese paquete los lleva: `install-target.js` copia la raíz de los paquetes de OpenCode y Copilot sobre la raíz del repositorio del usuario, donde un `LICENSE` sustituiría el del proyecto.
  - **Cifras**: el quickstart y el catálogo del handbook decían seis gates y el README nueve. `scripts/docs-figures.test.js` compara cada cifra de gates, targets y revisores que dan `README.md`, `README.es.md`, `docs/en/` y `handbook/` (salvo `historia/`) con `internal/iddsession/catalog.json`, `scripts/lib/target-profiles` y `agents/review-*`, en cifra o en palabra, en inglés y en español. El quickstart lista también `abandon` y `router` entre los comandos.
  - **Quickstart en inglés**: `docs/en/quickstart.md` traduce el del handbook, con enlaces al README y al handbook en lugar del índice de páginas.
  - **Licencia única**: las 55 skills declaran `MIT AND Commons-Clause`, la licencia del repositorio; 27 decían Apache-2.0 y 4 ninguna. La spec de skills deja de fijar Apache-2.0 por tipo y la plantilla de skill-creator pide la licencia del proyecto que aloja la skill.
  - **Avisos de terceros**: 21 skills conservan texto de tres obras publicadas con licencia MIT, gentle-ai, ECC y Caveman, y el repositorio no guardaba sus avisos. `NOTICE` los lleva, con la lista de skills de cada una, y esas skills nombran a sus autores en `metadata.author`. El test falla si una skill nombra un autor u origen de terceros que `NOTICE` no lista. E1.98 y E1.99 reescribirán esas skills para que `NOTICE` deje de hacer falta.
  - **Contexto**: la línea `license` de la skill de IDD suma 12 bytes por target; los techos suben con la razón en su historial.

**Verificación directa**: `node scripts/check.js` (5037 tests pasando, 0 fallos y 5 omitidos), 455 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El cambio no tocó una frontera de seguridad, así que no pidió revisión de confianza.

## [2.182.0] - 2026-11-17

### Added
- **`change.md` guarda las palabras literales del usuario** (change-request-log, E1.77).
  - **El problema**: `change.md` recogía intención, plan, decisiones y evidencia, pero la petición literal (`--request`) y las respuestas a los gates solo estaban en `state.yaml`. Revisores y verificadores acababan leyendo resúmenes.
  - **El log**: la sección nueva `Request and answers`, entre `Intent and acceptance` y `Plan`, la escribe solo el CLI entre `<!-- ospec:log:start -->` y `<!-- ospec:log:end -->`. Lleva la petición como `Request (<fecha>)` y cada respuesta del usuario que guarda `state.yaml`, la de cada gate y la de cada retracción con `--answer`, como `Answer N — <gate>, <fuente>, <fecha>`, con el texto literal citado línea a línea.
  - **Fechas y orden**: `state.yaml` guarda `intent.requested_at` y `resolved_at` en cada respuesta. Las respuestas se numeran por su hora; una guardada antes de este cambio dice `no date` y va delante, así que una respuesta nueva toma siempre el número siguiente y ninguna se renumera.
  - **Marcadores**: los cuatro bloques que escribe el CLI (plan, decisiones, log y evidencia) buscan su marcador como línea entera. Una respuesta que contiene un marcador o un título `## ` queda citada dentro del log y no toma el sitio de ningún bloque.
  - **Encargos**: los de `review-trust` y `review-correction` llevan `request_log`, con la ruta de `change.md`, la sección y el número de entradas, cuando el log tiene alguna. Queda fuera del digest del encargo.
  - **Lo que no cambia**: un cambio sin `living-doc` no crea `change.md` por el log (decisión del usuario); su petición y sus respuestas siguen solo en `state.yaml`. `--request` sigue siendo opcional; la regla 2 de la skill de IDD lo pide con las palabras del usuario.
  - **Compatibilidad**: los campos nuevos son opcionales dentro de `idd-state/v1`, así que un estado anterior se lee igual. Un `change.md` de un cambio abierto antes recibe la sección delante de `Plan` en la siguiente escritura del estado. Si se vuelve a una versión anterior a mitad de un cambio, su `close` rechaza el documento de cinco secciones: basta con borrar la sección, que se deriva entera de `state.yaml`.
  - **Contexto**: la regla 2 de la skill suma 31 bytes por target; los techos suben con la razón en su historial.

**Verificación directa**: `node scripts/check.js` (5026 tests pasando, 0 fallos y 5 omitidos), 455 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El cambio no tocó una frontera de seguridad, así que no pidió revisión de confianza.

## [2.181.1] - 2026-11-17

### Fixed
- **Los guards de secretos distinguen el fichero de configuración, la clave bajo `.ssh` y el directorio** (secret-guard-file-kinds, E1.95).
  - **El problema**: E1.92 dejó tres límites escritos. Una contraseña sin comillas o solo de letras en un fichero de configuración no se censuraba ni bloqueaba el commit; una clave privada bajo `.ssh` con un nombre que no fuera `id_*` ni `*.key` se leía; y un directorio llamado `id_service/` se denegaba como si fuera una clave.
  - **Fichero de configuración**: en un `.yml`, `.yaml`, `.ini`, `.properties`, `.toml`, `.conf` o `.cfg`, y en `appsettings*.json`, `local.settings.json`, `config.json`, `config.<entorno>.json` y `settings.json`, la censura de salida y el pre-commit ven `password: valor` sin comillas, una contraseña solo de letras y un `api_key: …` en minúsculas con forma de secreto. El valor sin comillas llega hasta el primer blanco, así que `#`, `;` y `,` son parte de él. El resto del fichero se lee entero.
  - **Lo que no cuenta**: las traducciones (lo que hay bajo `locale(s)/`, `i18n/`, `l10n/`, `lang(s)/` o `translation(s)/`, y los `messages_es.properties`), una referencia (`${DB_PASSWORD}`), un valor cifrado por sops (`ENC[…]`), `id-token: write` y el nombre de un secreto (`existingSecret: redis-auth`). Un token, una clave y `secret` siguen pidiendo forma de secreto.
  - **Claves bajo `.ssh`**: todo fichero cuenta como clave privada salvo `config`, `known_hosts`, `known_hosts.old`, `authorized_keys`, `authorized_keys2`, `environment`, `rc`, `allowed_signers`, `revoked_keys` y los `*.pub`. Un comodín o una expansión en el nombre se deniega salvo `*.pub`, y leer el directorio entero también (`grep -r … ~/.ssh`). Para copiar un fichero público a `.ssh/` hay que nombrar el destino.
  - **Directorios**: una ruta que acaba en barra o que existe como directorio no es una clave por su nombre: `rg TODO id_service/` pasa, y un fichero `id_deploy` se sigue denegando. Si la orden cambia de directorio (`cd`, `pushd`, `env -C`…), la exención no consulta el disco.
  - **Confirmación de lectura**: la exención que da la censura solo confía en el modo del fichero cuando lo nombra una clave de la que `PostToolUse` toma el modo. Una búsqueda que nombra el fichero solo por `glob` o `include` mantiene la confirmación.
  - **Medición**: sobre los ficheros de configuración versionados de 15 repositorios, el modo no añade ninguna detección. Sobre los de `node_modules`, `/usr/share` y `/etc` añade 18: contraseñas de ejemplo y un token real.
  - **Límites que quedan escritos en el handbook**: el modo necesita que la llamada nombre el fichero, y no añade una confirmación de lectura en los hosts que no reescriben la salida. Un `cd` dentro del cuerpo de una función o de una rama de `case` no se reconoce (E1.96).
  - **Compatibilidad**: no cambia ningún formato. El cambio añade censuras, bloqueos del commit y denegaciones; `ospec:allow-secret` sigue valiendo para una línea de ejemplo.

**Verificación directa**: `node scripts/check.js` (5015 tests pasando, 0 fallos y 5 omitidos), 455 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados; `gofmt`, `go vet` y `go test ./...` en verde. El cambio pasó dos revisiones de confianza, sin hallazgos bloqueantes y con sus correcciones validadas.

## [2.181.0] - 2026-11-17

### Added
- **Los seis revisores corren en el tier `premium`** (reviewers-premium-tier, E1.93).
  - **El problema**: `models.yaml` dejaba `review-trust`, `review-correction`, `review-runtime`, `review-evolution` y `review-efficiency` en `default`, que en Claude es `sonnet`. Solo `review-change` iba en `premium`, y la review es la última barrera antes de cerrar un cambio.
  - **El cambio**: los cinco pasan a `premium`. En Claude sus agentes se generan con `model: opus`; en Codex, OpenCode, Cursor, VS Code y GitHub Copilot usan el modelo que el usuario asignó a `premium`, o el de la sesión si no asignó ninguno.
  - **El validador no cambia**: sigue aceptando cualquier tier conocido para un revisor. `models.yaml` es la única política de agente a tier (REQ-generator-005).
  - **Tests**: el test de contrato de tiers comprueba el modelo generado de los seis revisores en cada target, con y sin modelos del usuario; antes solo cubría los agentes de SDD. Los techos de contexto de Claude bajan dos bytes por revisor.
  - **Roadmap**: E1.94 pasa de `review-tier-by-risk` a `execution-profile-by-risk`. El CLI calculará por encargo el tier y el effort de cada agente que lanza ospec (revisores, worker y fases de SDD) sobre el suelo de `models.yaml`; el perfil solo sube.
  - **Compatibilidad**: no cambia ningún formato. Cada review gasta más en un host con un modelo asignado a `premium`; sin asignación, los revisores heredan el modelo de la sesión, como antes.

**Verificación directa**: `node scripts/check.js` (4916 tests pasando, 0 fallos y 5 omitidos), 452 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados. El cambio pasó una revisión de confianza, sin hallazgos.

## [2.180.1] - 2026-11-17

### Fixed
- **El escáner de secretos del commit y la censura de salida ven lo mismo, y un fichero sensible ya no se lee con un comando de shell fuera de la lista de lectores** (secret-guard-alignment, E1.92).
  - **El problema**: el pre-commit dejaba pasar secretos que la censura reconoce (nombres en camelCase, asignaciones sin comillas, la contraseña de una URL, una cabecera `Bearer`) y bloqueaba código corriente con un campo `key`. Una clave privada se leía con `tac`, `sort` o `python3 -c`, y `.env` sin confirmación.
  - **Nombres y forma de secreto**: los dos guards clasifican un nombre por su última palabra y comparten la forma de secreto. Una contraseña cuenta con cualquier valor de 6 caracteres o más; un token o un `key` con calificador (`api_key`, `jwtKey`), solo con forma de secreto; un `key` a secas o con otro prefijo, solo con un token opaco de 16 caracteres o más. El `key` de un elemento, de una traducción, de un almacenamiento o de una caché pasa. Sobre los ficheros versionados de nueve repositorios, las líneas que bloquearían un commit bajan de 209 a 62.
  - **Pre-commit**: decide línea a línea sobre lo que el commit añade. Bloquea lo que marca el escáner o censuraría la censura, y da el fichero, la línea y el tipo, nunca el valor. Una línea con `ospec:allow-secret` no se escanea, y el hook dice cuántas saltó.
  - **Censura de salida**: gana las cadenas de conexión (`Password=…`, `AccountKey=…`), el `Key` opaco de un `appsettings.json`, `contraseña` y `env(NOMBRE)` como referencia. Usa el modo de fichero sensible también cuando un comando de shell lee un `.env`.
  - **Lecturas por shell**: cuentan más lectores (`sort`, `nl`, `tac`, `rev`, `cut`, `rg`, `uniq`, `strings`, `hexdump`, `diff`, `jq`, `yq`, `bat`). El lector se reconoce detrás de un envoltorio y sus opciones (`sudo -u root`, `timeout 30`, `env -S`), en un shell anidado, en un subshell o un grupo entre llaves, en una sustitución de comando o de proceso y en las cadenas del código de `python -c` o `node -e`. El patrón de `grep`, `sed` o `jq` no es un fichero, salvo que una opción ya lo haya dado.
  - **Claves SSH**: una clave bajo `.ssh/` o con un nombre de OpenSSH se deniega además como argumento de cualquier comando y con un comodín (`~/.ssh/*`). Pasan los comandos que la usan sin imprimirla (`ssh -i`, `ssh-copy-id`, `ansible-playbook`, `chmod`, `ls`), una clave TLS que usa `curl` u `openssl`, un `.npmrc` que usa `npm` y una palabra que solo parece una clave (`rg id_token src/`, `jq .data.key`).
  - **Node y Go**: `internal/testdata/secret-guards/cases.json` fija para los dos qué marca el escáner, qué censura la censura y qué decide el reconocedor de shell. El corpus destapó tres diferencias anteriores, ya corregidas: en Go, `.git/config` en una ruta relativa; en Node, un fichero llamado `.key` y, en Windows, `.git/config` escrito con barra normal (gitconfig-separator-parity).
  - **Límites**: los guards frenan la fuga accidental, no a un proceso que quiera leer. Quedan documentados en el handbook y en E1.95 `secret-guard-file-kinds`: `password: valor` sin comillas en un YAML o un INI, una clave bajo `.ssh/` con otro nombre y un directorio `id_*` que se deniega como operando de un lector. Buscar la ruta de una clave (`rg '.ssh/id_rsa' docs/`) se deniega; buscar su nombre a secas, no.
  - **Compatibilidad**: no cambia ningún formato. El pre-commit bloquea líneas que antes pasaban y deja pasar otras que bloqueaba; un ejemplo legítimo se marca con `ospec:allow-secret`. Algunos comandos de shell que antes se ejecutaban ahora dan `deny` o piden confirmación.

**Verificación directa**: `node scripts/check.js` (4916 tests pasando, 0 fallos y 5 omitidos), 452 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados; `gofmt`, `go vet` y `go test ./...` en verde. El cambio pasó cinco revisiones de confianza.

## [2.180.0] - 2026-11-17

### Added
- **Un cambio IDD abierto ya no se queda sin `close` sin que nadie lo vea** (open-change-nudge, E1.51).
  - **El problema**: un cambio podía quedarse a medias al terminar un turno, y la sesión siguiente no sabía que existía. Nada lo recordaba al empezar ni pedía seguir al parar.
  - **Al empezar la sesión**: `SessionStart` da al modelo cada cambio IDD abierto con su siguiente paso, también en un proyecto con `idd/` y sin `openspec/config.yaml`.
  - **Al terminar el turno**: `Stop` pide al agente que siga, una sola vez por cambio y huella, cuando la sesión movió el árbol o el estado, el paso no necesita al usuario (`declare-plan`, `satisfy-obligation` o `close`) y no hay ningún gate abierto. No lo pide con `resolve-gate` ni `configure-checks`, ni en el turno que ya continúa una petición. La petición da dos salidas: decir que se espera al usuario, o preguntarle por `ospec abandon`.
  - **La huella**: cubre `HEAD`, el diff binario, los ficheros no rastreados y el `state.yaml` de cada cambio abierto, sin `idd/<cambio>/` ni `.ospec/`. Vive en `.ospec/idd-nudge.json`, con la huella con la que empezó cada sesión y las que ya se pidieron. Sin huella o sin estado legible, `Stop` no pide nada y lo dice en un aviso. `DISABLE_IDD_NUDGE=true` lo apaga todo.
  - **Los siete targets**: cada host lee la petición en su forma. Claude Code, Codex y Copilot CLI reciben `decision: "block"`; VS Code, la misma decisión dentro de `hookSpecificOutput`; Cursor, un `followup_message`; Antigravity, `decision: "continue"`; y el plugin de OpenCode manda la razón como el siguiente prompt. VS Code y Copilot CLI llevan `--host` en sus comandos de `SessionStart` y `Stop`, y cada validador de target fija su parte.
  - **Node y Go**: `scripts/hooks/lib/idd-nudge.js` e `internal/hooks/iddnudge.go` comparten los casos de `internal/testdata/idd-nudge/`, que fijan la misma huella, las mismas respuestas y el mismo registro. La versión en Go del siguiente paso aprende `ask-open-facts` (E1.75), que no conocía.
  - **Verificado en vivo**: en Claude Code 2.1.325, el modelo recibe los cambios abiertos y el `Stop` le hace seguir una vez. En OpenCode 2.0.32 recibe los cambios y el `Stop` pide seguir, pero el turno de continuación no se observó. Codex, Copilot CLI, Cursor, Antigravity y VS Code quedan sin verificar en vivo en `docs/target-capabilities.md`.
  - **Compatibilidad**: `state.yaml` no cambia. La spec de hooks gana REQ-hooks-034.

**Verificación directa**: `node scripts/check.js` (4691 tests pasando, 0 fallos y 5 omitidos), 451 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados; y el gate de Go (`gofmt`, `go vet` y `go test ./...`).

## [2.179.1] - 2026-11-17

### Fixed
- **La contraprueba importa el producto de la base con una instalación editable de Python en `.venv`** (counterproof-editable-install, #523, E1.76).
  - **El problema**: `pip install -e .`, y uv o poetry en modo editable, dejan en `.venv` rutas absolutas al proyecto: el `.pth` de un layout `src/`, el `MAPPING` del finder de setuptools con layout plano y el shebang de los scripts de `.venv/bin`, que con rutas largas es un trampolín `/bin/sh`. La copia de la contraprueba las conservaba, así que los tests del diff importaban el producto del candidato, la contraprueba pasaba y la obligación quedaba pendiente aunque el test sí detectara el cambio. Reescribir solo el `.pth` no bastaba: `.venv/bin/pytest` y `uv run pytest` arrancaban el Python del `.venv` original.
  - **Rutas de Python en la copia**: las rutas absolutas al repositorio apuntan al árbol temporal en los `.pth`, `.egg-link` y módulos `.py` sueltos de `site-packages` y en los scripts con shebang del `bin/` o `Scripts/` de un virtualenv. La sustitución es byte a byte y solo de rutas completas (`/repo` no casa en `/repo2` ni en `/mnt/repo`), así que la codificación y los finales de línea no cambian. Reconoce el repositorio como lo escribe git, resuelto y como lo escribe la raíz del proyecto, y en Windows también con barras normales y con las barras dobles de un literal de Python.
  - **Entorno del comando**: la contraprueba y su control corren con las entradas de `PATH`, `VIRTUAL_ENV` y `PYTHONPATH` que apuntan al repositorio cambiadas igual, para que un `.venv` activado en la sesión no se cuele.
  - **Límites**: los lanzadores `.exe` de `Scripts/` en Windows llevan la ruta del Python dentro del binario y siguen usando el entorno del proyecto (`python -m pytest` sí queda arreglado). Un editable que apunta a un build dentro del repositorio (el modo `strict` de setuptools, meson-python, el `.so` de maturin) apunta a un directorio que la contraprueba no copia y da un rojo no concluyente. Queda descrito en `handbook/idd/evidencia.md`.
  - **Compatibilidad**: `state.yaml` y la evidencia no cambian; `mountCounterproof` y `runCommand` solo ganan el parámetro opcional `env`. La spec deja de decir que las dependencias se enlazan, que desde #518 se copian.

**Verificación directa**: `node scripts/check.js` (4654 tests pasando, 0 fallos y 5 omitidos), 446 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados.

## [2.179.0] - 2026-11-16

### Added
- **Una feature solo tiene que preguntar una categoría de open-facts cuando el cambio tiene riesgo** (open-facts-by-risk, E1.75).
  - **El problema**: desde #390 toda feature abría `open-facts` con al menos una pregunta, aunque la petición y el código lo resolvieran todo. Era la fricción que más pesaba en un cambio pequeño, y la garantía solo hacía falta donde hay riesgo.
  - **Pregunta por riesgo**: con `public-contract`, `persistent-data` o `security-boundary` entre las señales, `record intent` sigue rechazando con `facts-undeclared` una cobertura sin preguntas, y el mensaje nombra la señal; vale para el plan de la misma escritura, una subida de tipo y `--security`. Sin esas señales, la cobertura con `--cite` y `--quote` abre el cambio sin gate. El escenario `public-library` de #390 deriva `public-contract` por el `package.json` publicado, así que la garantía sigue donde nació.
  - **Pregunta debida**: si una de esas señales llega después (`ospec signals`, `record signal` o el diff en `ospec check`), se registra como siempre; `next` devuelve `ask-open-facts` con el `record intent` de la intención y las citas guardadas, `check` pide la decisión sobre `open-facts` y `close` se niega con `facts-unasked`. El `record intent` repetido solo puede convertir citas en preguntas, y abre una entrada `open-facts` nueva con la señal en su motivo.
  - **Compatibilidad**: `state.yaml` no gana campos; una feature anterior con todas las categorías citadas sigue siendo válida y, si tiene una señal de riesgo, debe su pregunta antes de cerrar.

### Changed
- **El roadmap registra E1.75 a E1.91 de la comparativa con gentle-ai** (roadmap-gentle-ai-comparison). Son las propuestas del análisis del 2026-11-16 (`docs/analysis/2026-11-16-comparativa-gentle-ai.md`), con los mods de Claude como capa opcional, y las tres issues abiertas sin ítem (#520, #522 y #523). E1.28, E1.59, E4.13 y E5.9 recogen sus ajustes, M6 queda aparcada y el orden ▶ sigue con E1.75, E1.76 y E1.51.

**Verificación directa**: `node scripts/check.js` (4652 tests pasando, 0 fallos y 5 omitidos), 446 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados.

## [2.178.2] - 2026-11-16

### Fixed
- **La contraprueba copia las dependencias del proyecto en vez de enlazarlas** (counterproof-isolated-dependencies, #518).
  - **El problema**: `mountCounterproof` enlazaba con permiso de escritura los directorios de dependencias ignorados del proyecto (`node_modules`, `.venv`, `vendor`…) en el árbol temporal de la base. Un comando que reinstalaba en la base, como pnpm 12 ante un lockfile que no casa, escribía en los del proyecto: en retama-landing quedaron 24 enlaces de `node_modules` apuntando al árbol temporal ya borrado, con las versiones de la base.
  - **Copia aislada**: cada montaje lleva su copia, clonada donde el sistema de ficheros lo admite (btrfs, APFS, XFS). Un enlace con destino dentro del repositorio apunta a la misma ruta del árbol temporal, así que un paquete del workspace es el de la base. En Windows, un enlace a un directorio se crea como junction, que no pide privilegios; pnpm los usa allí, siempre con ruta absoluta.
  - **Límite**: un enlace que sale del repositorio (como el de `npm link`) y las rutas absolutas escritas dentro de los ficheros (shebangs de `.venv/bin`, el `.pth` de una instalación editable) siguen apuntando al original. Queda descrito en `handbook/idd/evidencia.md`.
  - **Coste medido**: con el `node_modules` de retama-landing (37 605 ficheros y 2 202 enlaces), la copia a tmpfs tarda 0,85 s y ocupa 1,3 GB; con control son dos copias por llamada. Si no cabe, la contraprueba se omite con aviso.

**Verificación directa**: `node scripts/check.js` (4645 tests pasando, 0 fallos y 5 omitidos), 446 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados.

## [2.178.1] - 2026-11-16

### Fixed
- **Validate Harness tarda casi la mitad y corre aparte los tests con plazo real** (ci-speed-flakes, ci-shards-rebalance, ci-serial-timing-tests, ci-serial-browser-checks y ci-dist-test-isolation; avance de E1.30, #344).
  - **El problema**: el job más lento de cada ejecución tardaba 672 s de mediana (máximo 877 s) y 13 de las 100 últimas ejecuciones se relanzaron. `scripts/ospec.test.js`, con 184 tests que `node --test` corre en serie en un solo proceso, tardaba 443 s en Windows y marcaba el shard que lo recibía. `codex-hook-shell.test.js` agotaba en Windows, bajo la contención de la suite, el plazo de 4 s del lanzador incluso tras su reintento.
  - **Contrato de la CLI partido por áreas**: `scripts/ospec.test.js` se queda con el núcleo y el resto pasa a `scripts/ospec.<área>.test.js` (counterproof, review, review-correction, close, impact, output y lifecycle), con los helpers comunes en `scripts/lib/test-support/ospec-cli.js`. Es un movimiento puro: los mismos 184 tests.
  - **Dos fases en `check.js`**: lista él mismo los ficheros de test y se los pasa a `node --test`. Los de `SERIAL_TESTS` (`codex-hook-shell.test.js` y `ospec-hooks-launch.test.js`) corren después de la fase paralela, de uno en uno; con `--shard`, cada uno en un shard. Si un fichero de la lista no existe, `check.js` falla, y un test compara la lista con el glob de Node.
  - **Tests que miden tiempo de pared, también en serie**: en la CI de la PR, `REQ-lifecycle-kernel-035` (`ospec-state.test.js`) tardó 2222 ms frente a su presupuesto de 1000 ms, porque al correr a la vez las partes de `ospec` subió la contención. Subir el presupuesto no sirve, porque el lector cuadrático tardaba de 3 a 8 s. Un test de `check.test.js` falla si un fichero de test que mide tiempo con `process.hrtime` no está en la lista.
  - **Comprobaciones de navegador del bench, también en serie**: en otra ejecución de la PR, `receta-spa` (`checks-greenfield.test.js`) no cargó la página en los 15 s de `LOAD_TIMEOUT_MS`, ni siquiera con el reintento de Windows. El test de guarda no ve ese plazo, que vive en `browser.js`, así que `check.test.js` fija el fichero por nombre. `LOAD_TIMEOUT_MS`, `CONCURRENCY` y el reintento no cambian. `SERIAL_TESTS` queda con 12 ficheros: los 2 del principio, los 9 que miden tiempo y este.
  - **Ningún test escribe en el `dist/` del repo**: en otra ejecución de la PR, `REQ-generator-005` (`model-tier-contract.test.js`) vio cambiar `dist/**` mientras generaba en temporal, porque dos tests escribían ahí a la vez. Eran el test de poda de `install-cursor`, que llamaba a `main` sin `--source` y construía desde el repo, y `buildOspecHome` del bench de agy, que lanzaba la instalación real en `dist/antigravity`. Ahora el primero pasa su origen temporal, `install-antigravity` acepta `--out <dir>` (sin él, el build sigue en `<source>/dist/antigravity`) y `buildOspecHome` construye en un directorio temporal que borra al terminar. Con la suite completa ya no se toca ningún fichero de `dist/`, tampoco el `dist/` local de quien la ejecuta.
  - **Más shards**: Windows pasa de 2 a 4 y macOS de 1 a 3. Con 3 y 2, el reparto por turnos de `--test-shard` dejaba un shard de Windows con 897 s de tests frente a 457 y 612 s.
  - **Pre-commit**: un `<nombre>.js` preparado ejecuta también sus `<nombre>.<parte>.test.js`, como las partes de `scripts/ospec.js` o `staged-validator.integration.test.js` (REQ-git-precommit-hook-002).
  - **Medido en la PR #519**:
    - Sobre el SHA final hubo 5 ejecuciones, todas en verde, sin fallos y sin reintentos. Job más lento: 371 s de mediana (347-406 s), frente a 672 s (máximo 877 s); pared total: 377 s de mediana.
    - El job más lento es el shard de Windows que corre en serie `checks-greenfield`, con unos 86-107 s. Antes de pasarlo a serie, con 4 shards de Windows y 3 de macOS, la mediana era de 258 s. `codex-hook-shell` tarda 22-36 s en la fase serie, frente a 75-101 s dentro de la suite.
    - En local, `node scripts/check.js` pasa de unos 115 s a unos 90 s, y la mayor parte son los ~55 s de `checks-greenfield` en la fase serie.
    - En las ejecuciones de la PR salieron tres fallos que no estaban en el histórico (un test de tiempo, Chromium y la escritura en `dist/`), y los tres se arreglaron aquí. Que no haya fallos en 5 ejecuciones aún no demuestra que la tasa de fallos haya bajado, así que E1.30 sigue abierto.

**Verificación directa**: `node scripts/check.js` (4644 tests pasando, 0 fallos y 5 omitidos), 446 de ellos en la fase serie, con los tests de Python OK y los siete targets generados y validados.

## [2.178.0] - 2026-11-15

### Added
- **`ospec abandon` archiva como abandonado, con la respuesta del usuario, un cambio que no se va a entregar** (idd-change-abandon, #409).
  - **El problema**: un cambio IDD solo terminaba con éxito. Uno sustituido por otro, descartado o abierto por error se quedaba abierto para siempre: `ospec close` exige toda su evidencia, `record withdraw` se niega con una señal activa y nada de `idd/` se mueve ni se borra a mano.
  - **La orden**: `ospec abandon --change <id> --reason "<motivo>" [--superseded-by <id>]` no archiva nada: abre el gate `abandon` con el motivo y, si lo hay, el cambio que lo sustituye. Otra llamada con el gate abierto sustituye la pregunta y `--cancel` la retira. Vale para cualquier cambio abierto, también con el intent ambiguo o con otros gates abiertos, y `abandon` se pregunta antes que cualquier otro gate.
  - **Con la respuesta del usuario**: al resolver el gate con `ospec record gate`, el cambio pasa a `idd/archive/<fecha>-<id>/` con `status: abandoned`, su motivo y el cambio que lo sustituye. No se ejecuta ningún check ni revisión y no se exige ni se graba evidencia. Las obligaciones, los demás gates, `change.md`, el changelog y el árbol de trabajo quedan como estaban, se borra `.ospec/runs/<id>/` y no se devuelven registros para la memoria. Una respuesta `user-unverified` archiva igual, con su aviso.
  - **Un cambio abandonado**: ni abierto ni cerrado. `ospec close`, `ospec abandon` y los registros lo rechazan con `change-abandoned`, `record completes` no lo acepta como cambio completado y su id se puede volver a abrir con `record intent`. Si el archivado se interrumpe, `ospec next` nombra `ospec abandon --change <id>`, que lo termina, y `ospec doctor` avisa.
  - **Rechazos**: `superseded-by-unknown`, `superseded-by-self` y `superseded-by-invalid` para el cambio sustituto, `gate-managed-by-abandon` para `record gate --gate abandon --open`, y `change-closed` al abandonar un cambio ya cerrado.
  - **Contrato y compatibilidad**: REQ-idd-028 describe la orden, con seis escenarios, y REQ-idd-008 pasa a nueve gates. `status: abandoned`, el campo `abandoned` y el gate `abandon` son nuevos y opcionales: un estado anterior sigue siendo válido y ninguno se reescribe. Un CLI anterior rechaza como `state-invalid` solo un estado abandonado. `ospec close` sigue exigiendo toda la evidencia de un cambio que se entrega.

### Fixed
- **Un cambio archivado se busca por su nombre exacto** (idd-change-abandon). `record completes` y `ospec close` leían el archivo por el sufijo `-<id>`, así que un id que es sufijo de otro se confundía con él. Ahora se lee `<fecha>-<id>`, y el cambio que completa un seguimiento es el último cierre de ese id.

**Verificación directa**: `node scripts/check.js` (4635 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.177.0] - 2026-11-14

### Added
- **`ospec record completes` declara un cambio de seguimiento, que no añade entrada propia al changelog** (follow-up-change, #513).
  - **El problema**: un ajuste pedido después de cerrar un cambio y antes de publicar su versión necesitaba un cambio IDD nuevo, y cada uno añadía su entrada al changelog aunque solo completara el trabajo del anterior. Una release podía salir con entradas de pura intendencia.
  - **La orden**: `ospec record completes --change <id> --of <cambio cerrado>` declara que el cambio abierto completa a uno ya cerrado. El seguimiento pasa su ceremonia entera, con sus obligaciones y su evidencia, y `ospec close` no añade entrada: la del cambio completado sigue en pie. `--clear` retira la declaración.
  - **Cuándo vale**: mientras la entrada del cambio completado siga bajo `## [Unreleased]`. `close` lo vuelve a comprobar antes de grabar nada, y dice siempre en su salida que no añade entrada y qué cambio completa.
  - **Corregir la entrada**: si el seguimiento declara además una línea con `ospec record changelog`, esa línea sustituye el texto de la entrada del cambio completado y conserva su id.
  - **Rechazos**: `completes-unknown` para un cambio sin archivar, `completes-released` si su entrada ya salió en una versión (con `--clear` como remedio, para que el seguimiento escriba la suya), `completes-follow-up` para otro seguimiento, con el nombre del cambio original, `completes-without-changelog` en un proyecto sin `delivery.changelog` y `completes-required` para un texto vacío.
  - **Contrato y compatibilidad**: REQ-idd-003 y REQ-idd-025 describen el campo y la orden, con un escenario. `completes` es un campo opcional de `state.yaml`: un estado anterior sigue siendo válido y ninguno se reescribe. Un CLI anterior rechaza como `state-invalid` solo un estado que ya lo tenga. Un cambio que no declara nada escribe su entrada como antes.

**Verificación directa**: `node scripts/check.js` (4628 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.176.0] - 2026-11-14

### Added
- **`ospec record changelog` declara la línea que un cambio publica en el changelog** (changelog-line, #512).
  - **El problema**: un intent resuelto es inmutable y la entrada del changelog salía solo de su resumen. Si el alcance crecía a mitad del cambio, la entrada publicada contaba solo la parte del principio.
  - **La orden**: `ospec record changelog --change <id> --line "<texto>"` guarda la línea que `ospec close` escribe en lugar del resumen, con el sufijo `(<id del cambio>)` de siempre. Se puede repetir mientras el cambio esté abierto: la última sustituye a la anterior, y `--clear` vuelve al resumen.
  - **Lo que no cambia**: el intent, su aceptación y la sección que da el kind (`Added`, `Fixed`, `Changed`). La orden no abre ningún gate, porque cambia el texto publicado y no lo que se comprueba. `record intent` con otro resumen sigue respondiendo `intent-conflict`, y su remedio nombra la orden nueva.
  - **Rechazos**: `changelog-line-required` para un texto vacío, `ambiguous-intent-open` con el intent ambiguo, y un cambio cerrado como en el resto de `record`. Un proyecto sin `delivery.changelog` guarda la línea igual.
  - **Contrato y compatibilidad**: REQ-idd-003 y REQ-idd-025 describen el campo y la orden, con un escenario. `changelog_line` es un campo opcional de `state.yaml`: un estado anterior sigue siendo válido y ninguno se reescribe. Un CLI anterior rechaza como `state-invalid` solo un estado que ya la tenga.

**Verificación directa**: `node scripts/check.js` (4621 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.175.1] - 2026-11-14

### Fixed
- **`ospec run` dice por qué no grabó evidencia y una ejecución fallida guarda su salida completa** (failed-run-visibility, #510 y #511).
  - **El problema**: un `ospec run` en verde que no cerraba su par respondía `no evidence recorded by this run` sin el motivo, que solo salía en `ospec check`. Y de un check fallido quedaban las 20 últimas líneas de su salida: con un runner que termina en un resumen, el error no estaba entre ellas y había que relanzar la orden aparte.
  - **El motivo**: la línea de una ejecución en verde de `repro-test` o `tdd-red-green` que no cierra su par lleva ahora el motivo que da `ospec check` (el diff no añade ninguna línea a un test, la contraprueba pasa en la base, falta la ejecución en rojo), y el JSON lo devuelve en `reason`. La línea de una ejecución en rojo no cambia.
  - **La salida completa**: un check o un `ospec run` que falla guarda su salida entera en `.ospec/runs/<cambio>/<run>.log`, un fichero local que git ignora, y el CLI lo nombra bajo las últimas líneas (`output_file` en el JSON). `ospec close` borra los del cambio que cierra. Las contrapruebas y los fitness checks no guardan nada.
  - **Lockfiles**: una reproducción que nunca falló avisa de que una herramienta pudo reescribir un fichero generado, como un lockfile, antes de que corriera el test.
  - **Contrato y compatibilidad**: REQ-idd-014 describe los dos comportamientos, con un escenario. `state.yaml` no cambia de forma; `output_file` y `reason` son campos opcionales de la respuesta.

**Verificación directa**: `node scripts/check.js` (4616 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.175.0] - 2026-11-13

### Added
- **`ospec record base` adelanta la base de un cambio abierto, con tu aprobación** (move-change-base).
  - **El problema**: la base de un cambio se fijaba al abrirlo y ningún comando la movía. Si después entraban en la rama los commits de otro cambio ya archivado (un PR fusionado por rebase detrás de un `chore(idd): open`), su código contaba en el diff del cambio abierto: un cambio `docs` se rechazaba con `kind-mismatch` por código ajeno. `ospec check --base main` pasaba, pero `ospec close` deriva siempre contra la base del estado y lo volvía a rechazar.
  - **El comando**: `ospec record base --change <id> --to <rev> --reason "<motivo>"` pide adelantar la base a un commit que desciende de ella y es `HEAD` o uno de sus antecesores. No mueve nada: abre el gate nuevo `base-moved` con los dos commits, cuántos hay en medio, las rutas que salen del diff y los cambios que ese tramo archiva, y `ospec next` los devuelve en la decisión pendiente.
  - **La respuesta**: al resolver `base-moved`, la base pasa al commit nuevo, el movimiento queda en `base_moves` del estado con su motivo y su fecha, y `checks-pass` vuelve a pendiente, así que el cambio cierra tras un `ospec check` contra la base nueva. `ospec record base --cancel` retira la pregunta y deja la base como estaba. Otro `--to` con el gate abierto sustituye la pregunta. Una base adelantada no vuelve atrás.
  - **Rechazos**: `base-not-descendant` si la revisión no desciende de la base o no está en la historia de `HEAD`, `unknown-base` si git no la resuelve, `base-missing` para un cambio abierto antes del primer commit y `gate-managed-by-base` para un `record gate --open` de `base-moved`. El `how` de `kind-mismatch` nombra el comando.
  - **Lo que no cambia**: `close` no acepta la base de un `check --base`, que cerraría con el diff vacío. El CLI no puede probar que los commits del tramo son de otro cambio, porque el archivo de un cambio no guarda las rutas de su diff: por eso decide el usuario, en un gate.
  - **Contrato y compatibilidad**: REQ-idd-008 pasa a ocho gates y REQ-idd-014 describe el movimiento, con dos escenarios. `base_moves` y los campos de `base-moved` son opcionales: un `state.yaml` anterior sigue siendo válido. Un CLI anterior rechaza como `state-invalid` solo un estado que ya tenga un `base-moved` o `base_moves`.

**Verificación directa**: `node scripts/check.js` (4612 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, más `gofmt`, `go vet` y `go test ./...`.

## [2.174.1] - 2026-11-13

### Fixed
- **La prosa SDD ejecuta el runtime instalado y `handbook` se puede enrutar** (sdd-runtime-prose, PR4c de la review general del 2026-10-29: hallazgos 4, 8, 11 y 12).
  - **El problema**: el orquestador, `sdd-archive`, `sdd-reconcile`, `sdd-init` y varios handlers `_shared` mandaban ejecutar `node scripts/archive-transaction-run.js`, `node scripts/route-dispatch-run.js` o `require('./scripts/lib/ospec-state.js')` desde la raíz del proyecto, y `<pluginInstallRoot>` no lo resolvía nadie. Solo funcionaba en una instalación de repositorio: en una global y en el plugin de Claude el runtime no está en el proyecto.
  - **El runtime por host**: la prosa nombra el runtime con `{{ospec-runtime}}`, que el generador resuelve en cada fichero emitido. En Claude es `${CLAUDE_PLUGIN_ROOT}`, que Claude Code sustituye en los agentes, los comandos y el `SKILL.md` de cada skill; los handlers que el orquestador solo lee reciben `<ospec-runtime>`, que el orquestador define. En el resto de hosts es el marcador que ya renderiza cada instalador. Los runners se escriben `node "<runtime>/scripts/x.js"`, entre comillas, para que una ruta con espacios siga siendo un argumento.
  - **Los instaladores**: restauran los marcadores en orden inverso al render. El orquestador lleva ahora los dos (`_shared` y runtime), y restaurar en el mismo orden dejaba el árbol generado con la ruta de `_shared` escrita.
  - **`apply-resume`**: un id de tarea es un número con puntos de cualquier profundidad, así que `1.2.1` y `1.2.2` ya no se funden en `1.2`. Una casilla con otro id (`T-3`) o sin id sale en la lista nueva `unparsed`, con su línea, y `sdd-apply` la avisa en vez de perderla.
  - **El recheck dirigido**: `verify-lineage-recheck.js` entra en el runtime distribuido, y `sdd-apply` y `sdd-verify` citan `runRecoverySuccessorRecheck` por su ruta.
  - **`handbook`**: es fase y ruta contextual, como `foundation`. Solo la elige `route-dispatch-run --handbook` (`explicit_handbook_intent`), ningún suelo de riesgo la descarta y el modo degradado de `validate-phase` la admite sin tabla `routing:`. La tabla de este repositorio la declara, y la tabla de fases del orquestador lista también `sdd-init`, `sdd-baseline`, `sdd-workspace`, `sdd-reconcile` y `sdd-onboard`.
  - **Contrato y compatibilidad**: REQ-routing-013 y REQ-routing-017, con dos escenarios nuevos, y `KNOWN_PHASES` con `handbook`. Una tabla `routing:` sin la ruta `handbook` valida y enruta igual, y los ids de uno o dos niveles se leen igual.
  - **Queda para 4c2**: el CLI fino `ospec sdd <op>` para las funciones del runtime que la prosa manda llamar sin CLI (decisión del usuario).

**Verificación directa**: `node scripts/check.js` (4605 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.174.0] - 2026-11-12

### Added
- **Un check lento se acota a las rutas que lo justifican** (check-path-scope, E1.67, #499, de la auditoría con dos proyectos reales que usan IDD).
  - **El problema**: `ospec check` ejecutaba siempre todos los checks de `idd/config.yaml`. En un proyecto con seis checks y unos 9 minutos por ejecución, 17 cambios que solo tocaban Markdown ejecutaron 19 veces la suite de extremo a extremo y la de rendimiento: unas 2,8 horas en cambios que no podían afectarlas.
  - **La forma**: un check se escribe anidado, con `run:` y `paths:` debajo (`e2e:` → `run: pnpm test:e2e`, `paths: ["src/**", "tests/e2e/**"]`). `paths` admite una lista en línea, en bloque o una sola ruta. Sin `paths`, el check corre siempre, como hasta ahora.
  - **Cuándo corre**: mientras alguna ruta del diff del cambio contra su base (añadida, cambiada, borrada, los dos lados de un renombre o sin seguimiento) case con sus `paths`, con la sintaxis glob de `impact`. Un `--base` más estrecho no cambia el alcance. Un check que el cambio añade, o cuyo comando o rutas cambian, corre una vez aunque el diff no toque sus rutas, para que el comando aprobado se ejecute al menos una vez.
  - **Lo que queda de un check omitido**: la evidencia `check-run` de `checks-pass` lo nombra en `skipped` con su motivo (`no path of the diff matches its paths (…)`), la salida de `ospec check` lo lista y `ospec close` lo avisa. No corre tampoco en la contraprueba ni como control de entorno, ni en `check` ni en la contraprueba de un par de `ospec run`.
  - **Los límites**: una lista vacía, una ruta absoluta o con `..`, otra clave bajo el check y un check sin `run` dan `config-invalid`. Una configuración con todos los checks acotados también: al menos uno corre siempre, así que `checks-pass` nunca se queda sin ejecuciones.
  - **La aprobación**: las rutas cuentan en la identidad de los checks y en lo que aprueba `checks-changed`, así que añadirlas, quitarlas o cambiarlas abre el gate, como cambiar un comando.
  - **La skill `idd`**: `references/checks.md` muestra la forma y pide proponer rutas solo cuando el usuario quiere acotar un check. El handbook la explica en «El ciclo de un cambio».
  - **Contrato y compatibilidad**: REQ-idd-013 y REQ-idd-014, con dos escenarios nuevos. Un check sin rutas conserva la forma `{name, command}` en el estado y en la huella de los checks, así que la evidencia y las aprobaciones de los cambios abiertos siguen valiendo, y `paths` y `skipped` solo aparecen con un check acotado. Una CLI anterior rechaza como línea ilegible un check anidado, y como `checks-changed` inválido un gate que apruebe rutas.

**Verificación directa**: `node scripts/check.js` (4566 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.173.1] - 2026-11-12

### Fixed
- **Cinco fricciones de IDD que pagaba cada cambio de un proyecto real, en un solo cambio** (idd-friction-fixes; E1.64, E1.65, E1.66, E1.68 y E1.69, de la auditoría con dos proyectos reales que usan IDD).
  - **`idd/config.yaml` entra en el diff y en la huella del árbol** (E1.64, #483): antes todo `idd/` quedaba fuera, así que un arreglo que vivía solo en ese fichero no cerraba su par rojo-verde, porque las dos ejecuciones llevaban la misma huella, y su contraprueba se omitía. Ahora de `idd/` solo queda fuera lo que escribe ospec: el directorio de cada cambio y `idd/archive/`. El fichero cuenta también en las señales por ruta y en la instantánea que congela la revisión.
  - **Consecuencia de E1.64**: cambiar `idd/config.yaml` mueve la huella como cambiar cualquier otro fichero, así que también invalida la evidencia de los checks aunque la lista de verificadores sea la misma.
  - **Un documento declarado es producto para la contraprueba** (E1.65, #500): la contraprueba se omitía cuando el diff solo cambiaba tests y documentación, y daba por documentación cualquier Markdown. Deja de omitirse si el documento casa con `contracts.documents` o si una lista propia de `impact` deriva de él una señal. Los patrones por defecto no declaran nada, y `impact.exclude` sigue ganando.
  - **El primer gate de un repositorio ya puede quedar `user`** (E1.66, #494): sin `.ospec/turns` al abrirlo, el gate guardaba `opened_turn: null` y su respuesta quedaba siempre `user-unverified`. Ahora guarda 0, y un gate ya abierto con `null` cuenta desde 0 al responderlo. Una respuesta sin ningún fin de turno contado sigue quedando `user-unverified`. El motivo «no turn count when the gate opened» desaparece.
  - **`impact.build_scripts` declara los scripts de herramienta del proyecto** (E1.68, #501): sus escrituras dejan de derivar `persistent-data` por contenido, y con ella `migration-compat-and-test`, en cada cambio que los toca. La lista se suma a los patrones por defecto, o los sustituye con `impact.defaults: false`. Las rutas declaradas siguen contando para las demás señales, y cambiar la clave abre `checks-changed`, como el resto de `impact`.
  - **Un impacto declarado de menos se puede subir antes de cerrar** (E1.69, #502): de `none` a `conforms`, o de cualquiera de los dos a `amends`, `supersedes` o `contradicts`, con su motivo nuevo. El valor anterior queda en `previous` y `adr-impact-declaration` vuelve a pendiente. Bajarlo, o moverlo entre `amends`, `supersedes` y `contradicts`, sigue dando `impact-conflict`.
  - **La subida y el gate**: si `adr-amend-or-contradict` ya estaba resuelto, la subida lo abre otra vez en una entrada nueva, porque el usuario respondió con el impacto declarado más bajo. Una primera declaración tardía sigue rechazada con `gate-resolved`. La exención de fitness y `adr-impact-declaration` exigen todas las entradas del gate resueltas.
  - **Un par que no cierra dice por qué**: cuando el verde corre sobre el mismo árbol que el rojo, el motivo de la obligación dice que nada de lo que ve git cambió entre las dos ejecuciones, en lugar de pedir otra.
  - **La skill `idd`**: `references/approvals.md` dice que el gate se abre antes de preguntar, porque una respuesta dada antes de abrirlo se registra en el mismo turno y queda `user-unverified`. `SKILL.md` no cambia.
  - **Contrato y compatibilidad**: REQ-idd-003, REQ-idd-008, REQ-idd-012, REQ-idd-014, REQ-idd-016 y REQ-idd-020, con tres escenarios nuevos. `previous` y `impact.build_scripts` son opcionales, y el esquema `idd-state/v1` lee todo lo anterior sin migración. Una CLI anterior rechaza por campo desconocido un cambio abierto cuyo impacto lleve `previous`, y rechaza `impact.build_scripts` como clave desconocida.

**Verificación directa**: `node scripts/check.js` (4559 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.173.0] - 2026-11-12

### Added
- **Los avisos de una revisión de confianza aprobada se corrigen con la corrección acotada, sin una revisión sucesora** (review-advisory-correction, E1.63, #498, de la auditoría con dos proyectos reales que usan IDD).
  - **El problema**: una revisión aprobada solo prueba el candidato que revisó. Arreglar después uno de sus `WARNING` o `SUGGESTION` devolvía `trust-review` a pendiente, y la única salida era una revisión sucesora entera, que cuenta para el tope de tres. En 116 revisiones de dos proyectos, todas aprobadas, 113 de 117 hallazgos no bloqueaban; 37 cambios necesitaron dos o más revisiones y 14 llegaron a tres.
  - **La vía nueva**: `ospec review correct` acepta también una revisión aprobada que congeló avisos y no gastó su corrección. Registra el arreglo con las reglas de la corrección de hallazgos graves, dentro de las rutas congeladas y del presupuesto de líneas, y devuelve la petición para `review-correction`, con los avisos y su criterio de aceptación. `--finding <id>`, que se puede repetir, nombra los avisos que el arreglo resuelve; sin él, todos.
  - **Cuándo pasa**: `ospec review validate` aplica el veredicto. Si todos los avisos nombrados quedan resueltos y no hay regresión, `trust-review` se satisface con otra evidencia `frozen-review`, la del árbol corregido (`correction: advisory`), y `reviews` no gana ninguna entrada. Si no, queda pendiente y una revisión sucesora comprueba el cambio.
  - **Lo que no cambia**: una sola corrección por revisión, sea de hallazgos graves o de avisos; un arreglo fuera de las rutas congeladas o por encima del presupuesto sigue pidiendo la sucesora; un retry, un check o un close no restauran la corrección. El linaje aprobado no se toca: el motor de linajes es común con SDD, y la corrección va en `advisory_corrections` del estado del cambio.
  - **El gate `review-limit`**: no se abre mientras la última revisión pueda gastar su corrección en los avisos para los cambios desde su candidato, ni mientras esa corrección espere su validación.
  - **El motivo de `trust-review`**: `ospec check` y `ospec next` nombran `ospec review correct` cuando la revisión aprobada aún puede usarlo. La skill `idd` no cambia.
  - **Contrato y compatibilidad**: REQ-idd-003 y REQ-idd-016, con dos escenarios nuevos. `advisory_corrections` es un campo opcional de `state.yaml`: los cambios abiertos y los archivados se leen igual. Una CLI anterior rechaza por campo desconocido un cambio abierto que ya lo lleve, así que antes de volver a ella hay que cerrar esos cambios.
  - **Contexto**: la skill del validador `review-correction` crece unos 180 bytes, con su aumento de techo concedido en `scripts/fixtures/context-baseline.json`.

### Changed
- **El roadmap registra E1.63 a E1.70 y E5.15** (friction-items-roadmap). Son los seis issues de la auditoría de sinergia con proyectos reales (#498 a #503) y los tres abiertos que no tenían ítem (#483, #490 y #494). E1.63 a E1.70 van por delante de lo que queda del bloque C, y E5.15 queda fuera del orden.

**Verificación directa**: `node scripts/check.js` (4548 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.172.2] - 2026-11-11

### Fixed
- **`public-contract` derivada por una ruta se retira con la respuesta del usuario cuando el diff no cambia el contrato** (retract-contract-by-impact-path, #496, detectado usando IDD en un proyecto real).
  - **El defecto**: un proyecto sin documento de contrato que declara en `impact.public_contract` los ficheros de entrada de sus funciones HTTP quedaba sin salida al cambiar en ellos algo que no es contrato, como un import. `ospec record retract` respondía `signal-confirmed-by-diff` sin respuesta y `retract-answer-refused` con ella, y `contract-spec-and-test` pedía un documento de contrato que el proyecto no tiene.
  - **El arreglo**: `ospec record retract --signal public-contract --answer "<sus palabras>" --source user` retira la señal que deriva una ruta de `impact`, de los patrones por defecto (base y stack) o publicada por `package.json`, sola o junto a líneas de contrato de la documentación. Sin respuesta se sigue rechazando, y el `how` ofrece la respuesta.
  - **Atada a lo que el usuario vio**: cada ruta queda como un hit `<ruta> changes: sha256:<hex>`, la huella de las líneas que el diff añade y quita en ella. Otro cambio en esa ruta, u otra ruta de contrato en el diff o en el plan, devuelve la señal; volver a planificar una ruta ya respondida no.
  - **Lo que sigue rechazando la respuesta**: un documento de contrato entre las rutas (`contracts.documents`, la base o el stack) y una ruta de la que el diff no trae líneas (renombrada o binaria), nombrándola. `persistent-data` y `security-boundary` derivadas por ruta no cambian.
  - **Contrato y compatibilidad**: REQ-idd-006, con un escenario nuevo. El esquema del estado no cambia: los hits siguen siendo textos, y un cambio abierto con la CLI anterior se lee igual.

**Verificación directa**: `node scripts/check.js` (4539 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.172.1] - 2026-11-11

### Fixed
- **Los lectores de `state.yaml` leen en tiempo lineal ante un CR suelto, y Node y Go deciden igual qué es un blanco, una clave y un valor** (yaml-readers-linear-blank-parity). Es la PR propia que quedó detrás de los lectores de `config.yaml` (v2.171.6).
  - **El defecto de tiempo**: los lectores con capturas `\s*(.+)$` o `\s+#.*$` tardaban de forma cuadrática ante un tramo largo de espacios seguido de un CR suelto o U+2028: `readStatus`, el parser y el escritor del proyector, `extractStateRouteInfo`, `parsePersistedRouteSection` y el lector YAML-lite de pre-compact. Ahora toman `[^\n]` donde Go tiene un punto.
  - **El defecto de paridad**: el escáner de Node recortaba con `trim` y el de Go con `TrimSpace`, que no coinciden en U+0085 ni en U+FEFF, así que un runtime rechazaba un `state.yaml` que el otro aceptaba. El escáner, los proyectores (validador, parser y escritor) y los lectores de estado recortan ahora solo espacio, tabulador y CR en los dos runtimes; los demás espacios Unicode son texto.
  - **Un solo lector en Node**: `scripts/lib/yaml-lite.js` tiene el lector YAML-lite de `state.yaml`, copia de `internal/yamllite`, y lo usan `readStatus`, el proyector y pre-compact. La clave llega hasta el primer dos puntos y el valor va tras un blanco ASCII, así que un `status:` seguido de U+00A0 o un `status :` se leen igual que en Go. Con dos `status` de primer nivel Node lee el primero, como Go.
  - **Los proyectores fallan cerrados igual**: los dos validadores rechazan con `malformed-state` una línea que el escáner no lee como clave (`status:archived`), un `status` vacío y cualquier valor en la línea de `phases`. Los escritores cuentan como sangrado espacios y tabuladores.
  - **Minúsculas**: `readStatus` pasa el status a minúsculas punto de código a punto de código, como `strings.ToLower`. Antes `status: ARCH` + U+0130 + `VED` era `archived` solo para Go.
  - **pre-compact**: `extractPhaseStatuses` lee las líneas opacas, así que un `status: done` dentro de un escalar de bloque bajo `phases` ya no adelanta la fase.
  - **Contrato**: REQ-lifecycle-kernel-035, con dos corpus compartidos que pasan Node y Go (`internal/testdata/yaml-lite-scan/cases.json` y `internal/testdata/state-projection/cases.json`, 34 proyecciones con el status leído, el resultado y los bytes escritos).
  - **Compatibilidad**: los 419 YAML versionados se leen igual que antes, salvo un `state.yaml` archivado con dos `status` de primer nivel, que Node lee ahora como Go.
  - **Fuera de esta PR**: las divergencias entre Node y Go que no son de blancos (desescapado JSON de comillas dobles, `revision` con signo o de 20 dígitos, clave de fase con espacios, claves repetidas y una línea de secuencia bajo una fase) van en PR5.
- **`ospec check` abre `review-limit` cuando la corrección no cabe y no quedan revisiones** (review-limit-oversized-correction, detectado al cerrar el cambio anterior).
  - **El defecto**: con las revisiones de confianza agotadas y la última en `correction-required`, una corrección fuera de la corrección acotada (más líneas que el presupuesto o una ruta no congelada) dejaba el cambio en bucle: `ospec check` pedía `review correct`, `review correct` pedía `review start` y `review start` respondía `review-limit`, sin que el gate se abriera.
  - **El arreglo**: `ospec check` lee los cambios desde el candidato revisado y, en ese caso, termina la revisión como `escalated` y abre `review-limit`. Resuelto el gate, `ospec review start` abre la sucesora con los hallazgos bloqueantes sin resolver. Con revisiones libres sigue escalando `ospec review start`.
  - **Contrato**: REQ-idd-016 recoge el caso. Un cambio que la CLI anterior dejó en el bucle sale de él en el siguiente `ospec check`.

Hecho con IDD (`idd/archive/2026-11-11-yaml-readers-linear-blank-parity/` e `idd/archive/2026-11-11-review-limit-oversized-correction/`), con las reproducciones en rojo y en verde y cinco revisiones de confianza en el primero.

**Verificación directa**: `node scripts/check.js` (4536 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y `gofmt -l cmd internal`, `go vet ./...` y `go test ./...` en verde.

## [2.172.0] - 2026-11-11

### Added
- **`foundation` pregunta cómo llegan los cambios al repositorio y termina ofreciendo el commit de la fundación** (foundation-delivery-handoff, #485).
  - **El hueco**: el hand-off a IDD proponía `checks:`, `team:`, `impact:` y `contracts.documents:`, pero no `delivery:`. Sin `delivery.changelog` ni `delivery.release` declarados, `ospec close` no escribe el changelog ni propone la versión, y `ospec next` lo sugiere más tarde, en el primer cambio. Además la fundación dejaba `docs/` e `idd/` sin commit: en un repositorio recién creado, el primer cambio IDD arrancaba sin commit base para su contraprueba y sin remoto donde abrir PRs.
  - **`delivery:`**: se pregunta después de escribir las claves aprobadas, porque `ospec team` lee ese perfil. Foundation presenta su `branching`, `changelog` y `release`, cada uno con su origen, sus motivos y las alternativas, y `integration_branch` solo si el equipo integra aparte de producción. La estrategia de entrega (`single-pr`, `ask-on-risk` o `auto-chain`) sale de `team.size`, que es como se cambia. Un `delivery:` ya declarado conserva sus valores salvo que el usuario los cambie. Solo se escribe con la aprobación del usuario.
  - **El repositorio**: sin repositorio git ofrece `git init -b main`. Sin remoto pregunta si se crea y dónde (por ejemplo `gh repo create --private` si el código es cerrado) o si se trabaja sin PRs; sin ellas `delivery:` se declara igual y los commits van a la rama por defecto.
  - **El commit**: al final ofrece un único commit en Conventional Commits, como `docs: add architecture foundation`, con `docs/`, `idd/config.yaml` y `openspec/` si existe. En un repositorio sin commits propone además la rama `main`; con historial, el commit o una rama y una PR según la entrega aprobada. No ejecuta `git init`, `git commit`, push ni crea el remoto sin un sí explícito.
  - **Modo delegado**: el agente `foundation` no tiene shell, así que devuelve la pregunta de `delivery:`, la del remoto y la oferta de commit en `open_questions`, y el orquestador las pregunta y las ejecuta.
  - **Sin cambios en el CLI** (decisión del usuario): `delivery_strategy` sigue sin ser declarable en IDD. La skill no copia la tabla del perfil y cita `ospec team`, que la calcula (ADR 0003).
  - `handbook/idd/foundation.md` documenta `delivery:` y el paso del remoto y el commit, y un test de `scripts/foundation-federated.test.js` lo cubre.

Hecho con IDD (`idd/archive/2026-11-11-foundation-delivery-handoff/`), con el impacto declarado sobre las ADR 0003, 0006 y 0009 y los escenarios `contract-compatibility` y `offline-operation`.

**Verificación directa**: `node scripts/check.js` (4524 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.171.8] - 2026-11-11

### Fixed
- **Un cambio IDD puede pasar de `bug` a `feature`, con la aprobación del usuario en la puerta nueva `kind-change`, y de `feature` a `bug` sin preguntar** (idd-kind-change, #491, detectado usando IDD en un proyecto real).
  - **El defecto**: `KIND_RANK` daba el mismo rango a `bug` y a `feature`, y `record intent` rechazaba uno en lugar del otro con `intent-conflict`. Un cambio abierto con el `kind` equivocado quedaba atascado: `bug-fix` sale del propio intent y no se puede retirar, y un cambio no se puede abandonar (#409).
  - **`feature` → `bug`** cuenta como una subida más, porque añade `repro-test`.
  - **`bug` → `feature`** retira `repro-test`, así que no basta con pedirlo. `record intent` reemplaza el intent como en una subida (el `feature` vuelve a preguntar sus categorías y conserva el `request`), quita la señal `bug-fix`, retira `repro-test` si está pendiente, con un motivo que nombra el cambio de `kind`, y abre `kind-change`. Una `repro-test` ya satisfecha conserva su evidencia.
  - **La puerta `kind-change`** va detrás de `ambiguous-intent` y antes de `open-facts`, para que el usuario apruebe el `kind` antes de contestar las categorías del `feature`. Solo la resuelve la respuesta del usuario, con el turn fence de las demás puertas, y bloquea `close`. `record gate --open` la rechaza con `gate-managed-by-intent`, y otro `kind` mientras sigue abierta, con `kind-change-open`. El catálogo de los hooks de Go la incluye.
  - **Si el usuario dice que no**: se resuelve `kind-change` con sus palabras y se vuelve a `bug` con `record intent`, que descarta las categorías del `feature` que nadie contestó. La derivación repone `bug-fix` y reabre `repro-test`.
  - **Documentación**: REQ-idd-008 pasa a siete puertas y REQ-idd-011 recoge el cambio de `kind`, con su escenario. El handbook, los README y el onboarding del tech lead nombran la puerta nueva. `skills/idd/SKILL.md` no cambia: una viñeta más superaba los techos de contexto versionados, y la pregunta de la puerta en `ospec next` ya dice qué hacer si el usuario la rechaza.

Hecho con IDD (`idd/archive/2026-11-11-idd-kind-change/`), con la reproducción en rojo contra `main` y en verde con el arreglo, y la contraprueba sobre la base registrada.

**Verificación directa**: `node scripts/check.js` (4523 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y `gofmt -l cmd internal`, `go vet ./...` y `go test ./...` en verde.

## [2.171.7] - 2026-11-11

### Fixed
- **Un test SQL (pgTAP, pg_prove, dbt) cuenta como test del diff** (idd-sql-tests, #488, detectado usando IDD en un proyecto real con Supabase).
  - **El defecto**: `addedTests` solo contaba un test con una extensión de `PRODUCT_EXT`, que no incluye `sql`. Un arreglo de base de datos cuyo test es `supabase/tests/foo_test.sql` no cerraba `repro-test`: el verde se rechazaba sin lanzar la contraprueba, el motivo decía «the diff adds no line to a test» aunque el diff sí añadía código a un fichero bajo `tests/`, y no había salida, porque `bug-fix` sale del propio intent.
  - **El arreglo**: `TEST_CODE_EXT` (`sql`) cuenta solo para tests. `addedTests` y la regla de sufijo `_test`/`_spec` de `isTestPath` la aceptan además de `PRODUCT_EXT`, así que cuentan un `.sql` bajo `test/`, `tests/` o `__tests__/` y uno con sufijo de test (`db/approval_test.sql`). Una línea que solo es un comentario `--` sigue sin contar.
  - **Lo que no cambia**: `PRODUCT_EXT` sigue sin `sql`, así que una migración o un esquema `.sql` fuera de los tests no es test ni código de producto y no deriva `untested-product`.
  - **El motivo**: un par o `boundary-tests` sin test explica ahora qué cuenta como test, un fichero de test con extensión de código o SQL y una línea de código en él, no un comentario, un fixture ni un golden. No nombra la extensión concreta, porque `checkVerdict` no recibe el diff y pasarlo por sus cinco llamadas solo serviría para el mensaje.
  - **Documentación**: `handbook/idd/evidencia.md` dice qué es un test y avisa de que la contraprueba de un test de BD comparte la base de datos local con el árbol de trabajo, así que necesita un comando hermético como `supabase db reset && supabase test db`. Lo recoge REQ-idd-012.

Hecho con IDD (`idd/archive/2026-11-11-idd-sql-tests/`), con la reproducción en rojo contra `main` y en verde con el arreglo, y la contraprueba sobre la base registrada.

**Verificación directa**: `node scripts/check.js` (4522 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.171.6] - 2026-11-11

### Fixed
- **Ningún lector de `config.yaml` lee una clave escrita dentro de un valor** (config-yaml-opaque-scalars, la PR propia detrás de los lectores de `state.yaml` de la review general del 2026-10-29).
  - **El defecto**: los lectores línea a línea de `openspec/config.yaml` e `idd/config.yaml` leían el texto de un escalar de bloque como si fueran claves:
    - un `backend: workspace-federated` dentro de un `notes: |` cambiaba el backend, también el del lanzador de hooks;
    - un `scope:` escrito dentro de la justificación del override de atribución sustituía la lista real;
    - cada línea `nombre: comando` de un bloque bajo `checks:` se convertía en un check más, y `ospec check` lo ejecutaba;
    - una línea de bloque cortaba una capacidad o añadía fases, condiciones de ruta, dominios del baseline y claves de team.
  - **Los lectores de `openspec/config.yaml`** reciben en blanco las líneas de un valor, con el escáner de `yaml-lite`: la tabla de rutas, las capacidades, el baseline (`readBaselineState` y `store.ReadBaselineState` en Go) y el team de SDD. El backend (`readBackendMode` y el lanzador) y los valores por defecto de ruta (`extractConfigDefaults`) se leen con `readYamlScalar`, así que solo cuenta el hijo directo de su sección. Un valor del override de atribución escrito en varias líneas lo deja inválido, con un error que nombra el campo.
  - **`idd/config.yaml`** rechaza con `config-invalid`, nombrando la línea:
    - un escalar de bloque;
    - un valor que sigue en más líneas;
    - una comilla o una colección flow sin cerrar;
    - una entrada con otra sangría que la primera de su sección, como una clave más sangrada tras un comando.
  - **Rendimiento**: `extractConfigDefaults` hacía backtracking exponencial. Una sección `project:` de 16 líneas sangradas sin `status` tardaba 42 s, y con unas 30 colgaba el dispatcher. `readFlowScalar`, el quitador de comentarios `\s+#.*$` y otros patrones de los lectores eran cuadráticos: con 40.000 espacios tardaban de 1 a 4 s. Ahora todos son lineales, también con un CR suelto, U+2028 o U+2029 tras un tramo de espacios. Donde Go tiene `.`, los patrones de Node toman cualquier carácter salvo el salto de línea, así que leen esas líneas como Go, incluida una cabecera de bloque con uno de ellos en su comentario.

Hecho con IDD (`idd/archive/2026-11-11-config-yaml-opaque-scalars/`). Hubo cuatro revisiones de confianza; la cuarta la autorizó el usuario con el gate `review-limit`. Lo recogen REQ-lifecycle-kernel-034 y REQ-idd-013. Detrás va, en una PR propia (decisión del usuario), lo que quedó fuera:
- los lectores de `state.yaml` con el mismo patrón cuadrático ante un CR, que tardan unos 5 s con 100.000 caracteres;
- la paridad de blancos del escáner, porque Node y Go discrepan en U+0085 y U+FEFF.

Después, 4c y 4d.

**Verificación directa**: `node scripts/check.js` (4521 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y `gofmt -l cmd internal`, `go vet ./...` y `go test ./...` en verde.

## [2.171.5] - 2026-11-10

### Fixed
- **Ningún lector de `state.yaml` lee una clave escrita dentro de un valor** (state-yaml-opaque-scalars, la PR propia detrás de PR4b de la review general del 2026-10-29).
  - **El defecto**: los lectores línea a línea leían el texto de un escalar de bloque como si fueran claves. Un `verdict: PASS` o una aprobación `override` de `quality-gates` escritos dentro de `notes: |` abrían el gate de archivado. Un `status: archived` dentro de un bloque daba por terminado un cambio activo en los hooks JS y Go. Una `classification` o un `auth_security: true` dentro de un bloque cambiaban la ruta del dispatcher. PreToolUse elegía el cambio activo buscando la subcadena `status: active` en todo el fichero.
  - **Un escáner por lenguaje**: el escáner de continuaciones del proyector pasa a `scripts/lib/yaml-lite.js` e `internal/yamllite/continuations.go`. Cada lector recibe en blanco las líneas de un valor: el gate de archivado y sus linajes, la ruta persistida, la clasificación y el impacto del dispatcher, `readStatus` y `store.ReadStatus`, el YAML-lite de los hooks y el cambio activo de PreToolUse. Son opacos:
    - los escalares de bloque, planos y entrecomillados, también con etiquetas o anclas (`!!str |`, `&a >-`);
    - las colecciones flow de varias líneas, hasta que cierran sus corchetes;
    - el valor en la línea siguiente a su clave.
    El escáner lee una clave como YAML: entrecomillada, o plana hasta los primeros dos puntos seguidos de espacio o tabulador. Así `verdict:PASS` es texto. Nombra solo el espacio y el tabulador para que Node y Go coincidan, y recorre cualquier línea en tiempo lineal: con el patrón anterior, 200.000 espacios tardaban 99 s en el hook de Node.
  - **El gate de archivado falla cerrado**: un `state.yaml` con una comilla o una colección flow sin cerrar nunca satisface el gate, y el `verdict` solo cuenta a cuatro espacios bajo `phases.verify`, donde lo escribe el proyector. `readPersistedRoute` salta las líneas vacías y los comentarios, que antes cerraban la sección `route:`. El proyector sigue rechazando como `malformed-state` un valor en la línea siguiente a su clave, y ahora también una colección flow que no cierra.
  - **PreToolUse**: `findActiveChangeNameSync` y `FindActiveChangeName` leen el `status` real con `readStatus` y `store.ReadStatus`.

Hecho con IDD (`idd/archive/2026-11-10-state-yaml-opaque-scalars/`), con cuatro revisiones de confianza: la cuarta la autorizó el usuario con el gate `review-limit`, y su hallazgo bloqueante lo dio por resuelto el validador de corrección. Lo recoge REQ-lifecycle-kernel-033. Detrás va, en una PR propia, el arreglo de los lectores línea a línea de `config.yaml`, junto con el patrón cuadrático de `readFlowScalar`; después 4c (runtime y prosa SDD) y 4d (linajes).

**Verificación directa**: `node scripts/check.js` (4509 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y `gofmt -l cmd internal`, `go vet ./...` y `go test ./...` en verde.

## [2.171.4] - 2026-11-10

### Fixed
- **Cada fase SDD llega a `state.yaml` en todos los hosts, con su propio envelope** (sdd-envelope-projection, PR4b de la review general del 2026-10-29).
  - **Sin SubagentStop**: solo ese hook proyectaba la fase, y Cursor, Antigravity, OpenCode y VS Code no lo tienen (el hook además se salta un workspace con varios cambios activos), así que el archivado nunca veía `phases.verify.verdict`. El runner nuevo `scripts/phase-completion-run.js <change> --phase <fase> --envelope-file <fichero>` proyecta el mensaje final del subagente con el mismo reducer, validado para su fase, y responde con una línea JSON. El orquestador lo ejecuta tras cada fase en todos los hosts; donde el hook ya proyectó el mismo envelope queda en `noop-replay`. `sdd-phase-common.md` deja de pedir a las fases que escriban `phases.*`, la contradicción de la prosa común.
  - **El envelope del subagente anterior**: en Claude Code `transcript_path` es el transcript de la sesión principal, y SubagentStop (JS y Go) proyectaba el último envelope que había allí, el de la fase anterior. Ahora el envelope y `skill_resolution` salen solo de `last_assistant_message` cuando el host lo pasa, y todo lector del transcript (envelope, estado del coste, `skill_resolution`, enlace de host, tokens de Codex y telemetría de Claude) usa `agent_transcript_path` antes que `transcript_path`.
  - **Escalares de bloque**: `state.yaml` con `route_rationale: >` o un escalar que sigue en otra línea se rechazaba como `malformed-state`. Los proyectores Node y Go dejan esas líneas intactas, reescriben en una línea las claves que proyectan y escriben los mismos bytes; una comilla sin cerrar sigue rechazada.

Hecho con IDD (`idd/archive/2026-11-09-sdd-envelope-projection/`). Lo recogen REQ-hooks-033 (con REQ-hooks-006 y 018) y REQ-lifecycle-kernel-031 y 032. Detrás va, en una PR propia, el arreglo de los lectores línea a línea de `state.yaml` que leen dentro de un escalar de bloque; después 4c (runtime y prosa SDD) y 4d (linajes).

**Verificación directa**: `node scripts/check.js` (4489 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y `gofmt -l cmd internal`, `go vet ./...` y `go test ./...` en verde.

## [2.171.3] - 2026-11-08

### Fixed
- **La transacción de archivado SDD ya no se queda bloqueada ni archiva sin review** (sdd-archive-chain, PR4a de la review general del 2026-10-29).
  - **Reintento**: un fallo sin escrituras en vivo (preflight, staging o la comparación A) y un `--rollback` completo dejaban el journal en `failed` o `rolled-back`, terminales, y el cambio no se podía volver a archivar sin borrar `.ospec/archive-tx/<change>/journal.json`. Ahora el siguiente run abre una transacción nueva desde `init`; un fallo después de una escritura en vivo sigue esperando `--rollback`.
  - **Linaje de review**: el preflight solo miraba el veredicto y `quality-gates`. Ahora, si la ruta de `openspec/config.yaml` lista `quality-review-gate`, exige un linaje aprobado para archive (`planLineageGate`) o un gate `done` sin dominios seleccionados, y un `verify_lineage` presente tiene que estar `closed`. Un linaje terminal no aprobado (`exhausted`, `escalated`, `invalidated`), uno que no está en JSON de una línea, una config ilegible o una ruta no declarada bloquean con `gate-not-satisfied`, sin override.
  - **`archive-pending`**: el reducer marcaba `archived` (terminal) cuando `sdd-archive` solo había emitido el plan, y el cambio dejaba de verse activo. Ahora proyecta `archive-pending`, en JS y Go, y solo la transacción escribe `status: archived`, en la copia staged de `state.yaml`; la comparación acepta exactamente esa línea.
  - Fuera el bucle vacío y el ternario muerto del preflight.

Hecho con IDD (`idd/archive/2026-11-08-sdd-archive-chain/`). La spec archive-transaction-runtime (REQ-001 y REQ-002) y la prosa de `gate-archive-quality.md`, `sdd-phase-common.md` y `gate-4r-review.md` recogen el comportamiento. Siguen 4b (proyección del envelope sin SubagentStop), 4c (runtime y prosa SDD) y 4d (linajes).

**Verificación directa**: `node scripts/check.js` (4476 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y `gofmt`, `go vet ./...` y `go test ./...` en verde.

## [2.171.2] - 2026-11-08

### Fixed
- **Los gates locales de git validan lo que git commitea** (local-git-gates, PR3b de la review general del 2026-10-29).
  - **`git commit -a` y con rutas**: git commitea un índice que no es `.git/index` y el hook se lo ocultaba a `check.js --staged`, que no validaba nada. Ahora se lo pasa como `--index <ruta absoluta>`, que solo usan sus llamadas a git.
  - **Escaneo de secretos**: evalúa las líneas del blob staged que `HEAD` no tiene, así que un fixture ya versionado (la cabecera PEM de los tests del escudo) no bloquea un commit que no lo añade. Un blob staged ilegible sigue bloqueando (ADR 0008). `DISABLE_AGENT_SHIELD` y los otros bypass de los hooks ya no llegan a los tests que lanza `check.js --staged`.
  - **`tdd_mode` y `trailers`**: se leen como YAML con `scripts/lib/yaml-lite.js`, solo dentro de `testing` y `traceability`, en bloque o en un mapa flow de una línea. Un comentario ya no activa Strict TDD ni exige trailers.
  - **Fin de línea**: `**/fixtures/**`, `**/__fixtures__/**`, `**/testdata/**` y los directorios de scenarios se descargan en LF; los fixtures de referencia del banco conservan el del checkout.

Hecho con IDD (`idd/archive/2026-11-08-local-git-gates/`), con una revisión de confianza sin hallazgos. Las specs agent-shield-security, git-precommit-hook y hooks recogen el comportamiento.

**Verificación directa**: `node scripts/check.js` (4455 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.171.1] - 2026-11-07

### Fixed
- **El guard de atribución ya no deja pasar un commit o una PR por un fichero, por stdin ni por otras órdenes** (attribution-guard-gaps). El 2026-11-02 cuatro commits con un trailer `Co-Authored-By` de un modelo llegaron a GitHub, porque el guard PreToolUse solo miraba `git commit -m` y `gh pr create|edit -t/-b`.
  - **Órdenes**: `git commit`, `git merge` y `gh pr create|new|edit|comment|review|merge|close|reopen`, también tras wrappers con opciones (`env -i`, `sudo -u`, `timeout`), palabras reservadas, grupos, `sh -c` y opciones globales (`git -C`, `gh pr -R`).
  - **Texto**: la orden entera (heredocs incluidos), sus cadenas y sus palabras, también como las lee el shell o git: escapes de `printf` y `$'…'`, barras de una palabra sin comillas, continuación de línea y `--trailer token=valor`. Una orden que solo menciona `git … commit` también tiene su texto revisado.
  - **Ficheros**: el de `-F`, `--file` o `--template` del commit y el de `--body-file`, `-F` o `-T` de la PR, leídos desde el directorio que usa git (`cd`, `git -C`; con las abreviaturas de git). Un fichero que no puede leer, o un directorio que no puede saber, se niega (ADR 0008), con un motivo que propone `-m` o `-F -` con un heredoc.
  - **Stdin** (attribution-stdin-feeders): con `-F -` sigue lo que alimenta la orden: su `<`, su heredoc o la tubería (`|` o `|&`, también partida por una línea), a través de lectores de ficheros (`cat`, `head`, `tail`, `Get-Content`…, con su operando `-`). `echo` y `printf` tienen su texto en la orden; otro programa por tubería, o un lector sin nada que leer, se niega. `>&`, `&>`, `>|` y los descriptores numéricos se leen como redirecciones.
  - **Node y el binario Go dan la misma decisión**, con cuatro fixtures de paridad nuevos. El tokenizador que comparte con el guard de secretos sigue ahora `$'…'`, la continuación con barra y un `<<` sin delimitador.
- **Los hooks de git se instalan en la carpeta que usa git** (hallazgo 4 de PR3b). `setup-git-hooks` y el doctor la localizan con `git rev-parse --git-common-dir --git-path hooks`: desde un worktree enlazado instalan y comprueban la del repositorio principal, sin el `ENOTDIR` de antes. Con `core.hooksPath` no escriben en esa carpeta y muestran las líneas que añadir. `npm install` los instala con el script `prepare`, sin fallar fuera de un repositorio, y CONTRIBUTING.md lo explica.

Hecho con IDD (`idd/archive/2026-11-07-attribution-guard-gaps/` y `idd/archive/2026-11-07-attribution-stdin-feeders/`), con cuatro revisiones de confianza en el primero (la cuarta, autorizada por el usuario) y tres en el segundo. La spec de hooks (§6a.1), la de git-precommit-hook y REQ-idd-019 recogen el comportamiento y los límites deliberados del reconocedor (sustitución de órdenes, variables, alias, `eval`, salida de otros programas), que siguen cubriendo el hook commit-msg y el check de CI.

**Verificación directa**: `node scripts/check.js` (4435 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados; `gofmt`, `go vet` y `go test ./...` en verde.

## [2.171.0] - 2026-11-06

### Added
- **`security-boundary` también sale del contenido del diff** (content-security-signal). Hasta ahora solo la derivaban las rutas, así que un `eval`, una consulta SQL concatenada o un `exec` con un comando compuesto fuera de `auth/` no pedían ninguna revisión de confianza.
  - **Un sink de seguridad en una línea que el diff añade a código de producto** deriva la señal y su `trust-review`, con una razón que nombra el fichero y el sink: TLS sin verificar (CWE-295), deserialización insegura (CWE-502), evaluación de código (CWE-94), un comando de shell compuesto (CWE-78, el `exec` y `execSync` de Node incluidos), SQL concatenado o interpolado (CWE-89), un hash débil de credenciales (CWE-327), CORS con comodín y credenciales (CWE-942), permisos 777 (CWE-732), JWT sin verificar (CWE-347), CSRF desactivado (CWE-352) y XXE (CWE-611).
  - **El catálogo está en `scripts/lib/idd-sinks.js`**, adaptado del de gentle-ai con su aviso MIT. Cada expresión se filtra por la extensión del fichero; una plantilla etiquetada (`` sql`…${id}` ``) no cuenta como SQL compuesto, y el SQL exige sus palabras clave en mayúsculas.
  - **No la derivan** un comentario en el lenguaje del fichero, un test (las líneas de un test en línea de Rust incluidas), la documentación, un fichero de `impact.exclude` ni lo que el fichero ya tenía. Los build scripts sí cuentan. El resto de la línea se compara entera, así que el `//` de una URL no esconde un `verify=False`.
  - **Solo la respuesta del usuario la retira**, atada a los sinks que vio (`record retract --answer … --source user`), como `persistent-data` y `public-contract` por contenido; un sink nuevo o una ruta de seguridad la devuelven.
  - **`--security`** en `signals` y `record intent` la declara a mano, sin tocar el plan.
  - **Un fichero que gana un sink después de aprobar la revisión de confianza la deja desfasada**, como uno bajo una ruta de seguridad.
  - **Tasa de falsos positivos:** ninguno de los 198 cambios de `idd/archive/` (26 347 líneas añadidas a código de producto) deriva la señal por contenido.

Hecho con IDD (`idd/archive/2026-11-06-content-security-signal/`), E1.50 del roadmap. REQ-idd-006, REQ-idd-012 y REQ-idd-016 lo recogen con sus escenarios. Un `state.yaml` anterior sigue valiendo sin migrar. El roadmap añade E1.59 `idd-runtime-review`, E1.60 `review-refuter`, E1.62 `sdd-review-adoption` y E4.18 `review-detection-bench`, el plan para cerrar la brecha del revisor frente a gentle-ai, y corrige la definición de E1.52.

**Verificación directa**: `node scripts/check.js` (4409 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.170.4] - 2026-11-06

### Fixed
- **Una respuesta a un gate registrada en un `git worktree` ya se verifica** (turn-fence-worktree). En un worktree fuera del directorio del proyecto la sesión sigue con el `cwd` en el proyecto, así que el hook de fin de turno cuenta en `.ospec/turns` del proyecto y el CLI leía solo la cuenta del worktree, que no existía. La respuesta del usuario quedaba `user-unverified` con `no turn count in .ospec/turns`, aunque llegara tras un fin de turno. Lo reportó la sesión de app-restaurante con el gate `checks-changed`.
  - **El CLI suma las dos cuentas**: la del worktree y la del repositorio principal, que localiza siguiendo `.git`, `gitdir` y `commondir` sin lanzar git. Las dos solo crecen, así que una cuenta antigua del worktree no tapa la del principal, y una respuesta en el mismo turno en que se abrió el gate sigue `user-unverified`.
  - **Solo cuentan el propio worktree y el principal.** Un worktree hermano, un repositorio principal desnudo o un `.git` sin `commondir` (el de un submódulo) no aportan cuenta. Fuera de un worktree enlazado la cuenta es la de antes, y los hooks de Node y Go no cambian.

Hecho con IDD (`idd/archive/2026-11-06-turn-fence-worktree/`), E1.61 del roadmap. REQ-idd-008 recoge la regla con un escenario, y REQ-hooks-030 la referencia. Un `state.yaml` anterior sigue valiendo sin migrar.

**Verificación directa**: `node scripts/check.js` (4397 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.170.3] - 2026-11-03

### Fixed
- **La memoria de Engram funciona en el modo auto de Claude Code** (engram-auto-mode-allow, #475). Para vincular la sesión, el hook `PreToolUse` de `engram@engram` reescribe con `updatedInput` la entrada de `mem_save`, `mem_session_summary` y demás, y el modo auto puede denegar una llamada cuya entrada cambió después de que el clasificador la revisara (`gave no verdict … a hook changed this call's input`). Con la configuración que deja ospec, las escrituras de memoria fallaban en modo auto, también tras cada compactación. Los hooks de ospec no reescriben la entrada; el arreglo de raíz va en Gentleman-Programming/engram#2231.
  - **`setup:claude` añade reglas `permissions.allow`** al `settings.json` de `CLAUDE_CONFIG_DIR` (o `~/.claude`), en cualquier plataforma, cuando Engram queda configurado o ya lo estaba: las 12 herramientas de escritura no destructivas del matcher, con los prefijos `mcp__engram__` y `mcp__plugin_engram_engram__`. Una llamada que coincide con una regla `allow` se resuelve antes del clasificador. `mem_delete` y `mem_merge_projects` siguen pasando por él.
  - **Lo que ya decidió el usuario se respeta.** Una herramienta cubierta en `allow`, `ask` o `deny` (por su nombre, por su servidor o por un glob como `mcp__engram__*`) no recibe regla. Se conservan los demás ajustes, no se duplican entradas, un fichero ilegible o con `permissions` malformado no se reescribe, y `--no-engram` ni añade ni quita reglas.
  - **`ospec doctor` da `warn` en `claude/engram`** cuando faltan reglas o el `settings.json` no se puede leer.
  - **La lista vive en `scripts/lib/engram-claude-allow.js`**, un módulo que no requiere, lee ni llama a nada. REQ-session-memory-002 prohíbe nombrar herramientas `mem_*` en la detección de Engram, y su test de contrato admite este módulo con esa aserción.

Hecho con IDD (`idd/archive/2026-11-03-engram-auto-mode-allow/`). REQ-install-046 recoge el paso, y las specs de `idd` y `session-memory` el aviso del doctor y la excepción del módulo. Para aplicarlo en una instalación existente, vuelve a ejecutar `npm run setup:claude`.

**Verificación directa**: `node scripts/check.js` (4394 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.170.2] - 2026-11-03

### Fixed
- **Una doc que solo cita un contrato existente ya tiene salida** (contract-content-retract, #423). Una línea de documentación con una ruta o un selector que ya existen (`POST /api/contact/`, `` `#hex` ``) derivaba `public-contract` por contenido, y `record retract` la rechazaba con `signal-confirmed-by-diff`: la retirada con la respuesta del usuario de #416 solo cubría `persistent-data`, así que había que reescribir el texto o tocar un contrato ajeno.
  - **La respuesta del usuario retira `public-contract`** cuando solo la deriva el contenido de la documentación: `ospec record retract --signal public-contract --reason … --answer "<sus palabras>" --source user`. El rechazo de la retirada sin respuesta dice cómo darla.
  - **La respuesta queda atada a las líneas que vio**, cada una como `<fichero> adds <API|selector>: <línea>`, igual que las escrituras de `persistent-data`. Una línea de contrato nueva o cambiada, o una ruta que deriva la señal, la devuelve.
  - **Un documento de contrato no admite la respuesta.** Una línea en `contracts.documents` o en sus patrones base (`docs/api/**`, OpenAPI y demás) es el contrato mismo, así que la retirada se rechaza con `retract-answer-refused` nombrando el documento, y la obligación se cumple con la doc y un test.

Hecho con IDD (`idd/archive/2026-11-03-contract-content-retract/`), E1.58 del roadmap. REQ-idd-006 recoge la regla y un escenario. Un `state.yaml` anterior sigue valiendo sin migrar; una versión anterior no valida un cambio abierto que ya tenga una retirada de `public-contract` con respuesta.

**Verificación directa**: `node scripts/check.js` (4385 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados.

## [2.170.1] - 2026-11-03

### Fixed
- **Un renombre puro ya no deriva señales de contenido** (pure-rename-signals). `readGitDiff` leía el diff con `--no-renames`: el fichero movido llegaba como borrado más añadido completo y todo su contenido contaba como líneas añadidas. Un Markdown archivado con un color `#hex` en prosa derivaba `public-contract`, un módulo movido que ya escribía derivaba `persistent-data`, y la retirada respondía `signal-confirmed-by-diff`.
  - **Los renombres se detectan siempre**, con `--find-renames` explícito en la lista y en el parche, aunque el repositorio diga `diff.renames=false`. Un renombre cuenta por sus dos rutas para las señales de ruta y solo aporta las líneas que cambia; uno que conserva el contenido no aporta líneas y su fichero no se lee como producto cambiado.
  - **Un `mv` sin `git add` cuenta igual.** Un fichero sin seguimiento con el contenido de un fichero borrado (el blob que git guardaría) es su renombre, uno a uno. Si además se editó sin preparar, sigue contando entero.
  - Un test movido sin cambios ya no cuenta como test añadido, como ya pasaba con uno vaciado o borrado.

Hecho con IDD (`idd/archive/2026-11-03-pure-rename-signals/`), a petición de la sesión de app-restaurante, cuyo foundation paraba el archivo de 163 documentos de su etapa SDD. REQ-idd-012 recoge la regla y un escenario. Una señal registrada antes de actualizar no se borra sola (REQ-idd-006), pero `ospec record retract` ya la retira, porque el diff no la confirma.

**Verificación directa**: `node scripts/check.js` (4381 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, y la reproducción de app-restaurante con el CLI de la rama: con el renombre preparado y con el commiteado (`--base HEAD~1`) solo queda `always`.

## [2.170.0] - 2026-11-03

### Added
- **Router de Claude Code para quien instala desde el marketplace** (claude-router).
  - **El router es un fichero propio.** Pasa del bloque de `~/.claude/CLAUDE.md` a `~/.claude/rules/ospec-workflow.md`, o bajo `CLAUDE_CONFIG_DIR`, que Claude Code carga igual en cada sesión. `setup:claude` lo escribe y mueve el bloque antiguo; `--no-router` equivale a `ospec router off`.
  - **`ospec router install|off|remove|status`.** Instala el router desde el plugin instalado (`! ospec router install` dentro de Claude Code), lo quita recordando el «no» (`off`) o sin recordarlo (`remove`) y dice cómo está. Un fichero editado a mano se rechaza salvo con `--force`. Con `--scope project` escribe `.claude/rules/ospec-workflow.md` y declara el marketplace y el plugin en `.claude/settings.json`, sin copiar la contraseña, el usuario de http(s) ni la query de la URL.
  - **Aviso y refresco al arrancar la sesión.** La build de Claude pasa `--claude-router` a `session-start`: el lanzador muestra un aviso como `systemMessage`, que ve el usuario y no el modelo, mientras falte el router, y tras actualizar el plugin refresca el router que escribió ospec. `DISABLE_ROUTER_NOTICE=true` calla el aviso.

### Changed
- **`ospec doctor` comprueba el router con el mismo módulo que lo escribe** (claude-router). Lee el fichero de reglas, un bloque antiguo o el router del equipo, avisa de router ausente, desfasado, editado o duplicado, y sus acciones remiten a `ospec router install`. Todas sus comprobaciones de Claude leen `CLAUDE_CONFIG_DIR`.
- **El router dice que se ignore si falta la entrada IDD** (claude-router), porque el fichero de reglas sobrevive a `claude plugin uninstall`. *Always-on* sube 84–99 B en los siete targets (3503 B en Claude), bajo 4096.

Hecho con IDD (`idd/archive/2026-11-03-claude-router/`). Una prueba previa en Claude Code con Haiku confirmó que `~/.claude/rules/` se carga como `~/.claude/CLAUDE.md` y que el modelo no ve el `systemMessage`. Hubo dos revisiones de confianza: la primera encontró credenciales que podían copiarse a la URL del marketplace del equipo, ya corregido; la segunda no encontró nada.

**Verificación directa**: `node scripts/check.js` (4380 tests pasando, 0 fallos y 5 omitidos), con los tests de Python OK y los siete targets generados y validados, claude incluido, y una prueba real en Claude Code con la build de la rama: el aviso al arrancar, `! ospec router install`, la carga tras `/clear`, el refresco al subir la versión, el fichero editado intacto, `off` y `remove`.

## [2.169.0] - 2026-11-03

### Added
- **La skill `handbook` sustituye a `sdd-document`** (handbook).
  - **Se instala en cualquier modo, con dos modos como `foundation`.** En modo directo la invocas tú o el router. En SDD, el orquestador lanza el agente `handbook` cuando pides documentar, sin comando; el agente solo llega con `--with-sdd`. La primera vez pregunta el idioma y si quieres la web; las siguientes leen `handbook/handbook.json` y no preguntan nada.
  - **La documentación vive en `handbook/`.** `handbook.json` fija el orden, la etiqueta y el público de cada grupo, y `handbook/.state.json` el estado de la última ejecución. Un `openwiki/` existente se migra con `git mv` si el usuario acepta.
  - **La web se ordena desde el manifiesto.** `sync-handbook.mjs` (antes `sync-openwiki.mjs`) toma de `handbook.json` el orden de los grupos, su etiqueta, el público como badge de texto y el idioma de la web. Un directorio sin grupo va al final con aviso, y un manifiesto ausente o inválido deja el orden alfabético sin romper el build. Lee el handbook de `../handbook` o de `--source`. Nunca publica el usuario, la contraseña ni el puerto ssh de la URL de `origin`.
  - **La frontera de escritura se comprueba fuera del agente.** En SDD, `route-handbook.md` fija `web` y la línea base, con el hash de cada fichero, antes de cada despacho. Guarda el hash del `state.yaml` de la ruta, repite el control en cada retorno `blocked` y revisa el contenido antes de cerrar. En modo directo, la skill compara `git status` antes y después y lo informa.

### Removed
- **`sdd-document`, su comando `/sdd-document`, `route-document.md` y las opciones de destino A/B/C/D** (handbook). Los sustituye la skill `handbook`. La web de este repositorio conserva sus URL.

### Fixed
- **El test de contrato del bloque Handbook acepta CRLF** (handbook-crlf-test). En el checkout de Windows su regex exigía saltos LF; ahora comprueba la skill en LF y en CRLF.

Hecho con IDD (`idd/archive/2026-11-03-handbook/`), con cinco revisiones de confianza: la quinta, que autorizó el usuario, no encontró nada. El techo de contexto sube una skill (34 instaladas, 4772 bytes de listado) porque `handbook` se instala siempre.

**Verificación directa**: `node scripts/check.js` (4351 tests pasando, 0 fallos y 5 omitidos), con 10 tests de Python OK y los siete targets generados y validados, claude incluido. La web se construyó con Astro y muestra los grupos en el orden del manifiesto con sus badges.

## [2.168.9] - 2026-11-02

### Fixed
- **El hook Stop cuenta el fin de turno antes de cargar la traza** (copilot-stop-deadline, pendiente (j) de la PR3a de la review general del 2026-10-29).
  - **`stop.js` carga al arrancar solo lo que el conteo necesita.** Antes cargaba 38 módulos (artifact-store, idd-session y los esquemas JSON) antes de contar el turno en `.ospec/turns`. En un runner de Windows saturado eso agotaba el plazo de 4 s del lanzador sin contar. Ahora arranca con 5 módulos y carga los de la traza después del conteo. Si uno de ellos no carga, el turno queda contado y un `systemMessage` lo explica, como ya hacía el hook Go. El binario, que es lo que corre Copilot global en producción, no cambia.
  - **El test de Copilot global ya no reintenta.** Los tres intentos seguidos caían en la misma saturación. Si el lanzador informa de su plazo y el turno no se contó, el test comprueba el conteo con el `stop.js` instalado, sin plazo. El reintento de `codex-hook-shell.test.js` queda igual: en las runs revisadas sus reintentos fueron de session-start, no de Stop.

Hecho con IDD (`idd/archive/2026-11-02-copilot-stop-deadline/`).

**Verificación directa**: `node scripts/check.js` (4350 tests pasando, 0 fallos y 5 omitidos), con 10 tests de Python OK y los siete targets generados y validados, claude incluido. El test de reproducción falla en la base y pasa con el arreglo, y la rama del plazo del test de Copilot se forzó en local retrasando el hook 5 s.

## [2.168.8] - 2026-11-01

### Fixed
- **El CI deja de dar por buenas roturas que no ejecutaba** (ci-coverage-gaps, lote PR3a de la review general del 2026-10-29).
  - **Los tests Go corren en cada PR y en `main`.** `build-hooks.yml` solo se lanzaba al cambiar `cmd/`, `internal/` o `go.*`, pero los tests Go también leen `hooks/hooks.json`, `scripts/hooks/session-start.js`, `scripts/lib/ospec-state.js`, el registro de skills y `schemas/kernel/`. Una rotura de paridad en esos ficheros pasaba en verde. Ahora el workflow no tiene filtro de rutas, instala Node para los tests de paridad y, como Validate Harness, nunca cancela un run de `main`.
  - **La publicación espera también a Build ospec-hooks.** `scripts/ci/wait-for-ci.js` (antes `wait-for-validate-harness.js`) espera a Validate Harness y a Build ospec-hooks del mismo SHA antes de mover la rama `release`.
  - **Go 1.26.** `go.mod` declaraba Go 1.23, que ya no tiene soporte. Ahora declara 1.26, los tres workflows leen la versión con `go-version-file` y `build-hooks.yml` pasa `govulncheck` (v1.9.0, falla solo con vulnerabilidades alcanzables). `setup-go` y `setup-node` suben a v7.
  - **El target claude se valida en CI.** El job ubuntu de Validate Harness instala la CLI de Claude (2.1.309), así que `check.js` valida el target claude y el e2e ejecuta `claude plugin validate --strict`. No necesita login.
  - **`build-hooks.yml` ya no sube artefactos.** Nadie los descargaba, porque la publicación compila sus binarios, y se habían acumulado 1460 (3,9 GB).
  - **`check.js` ejecuta los tests de Python de `caveman-compress`** cuando hay un Python 3 en el PATH. Si no lo hay, deja una nota, como con la CLI de claude.
  - **Tests más fiables.** El test de `ospec.test.js` que ejecuta `npm test` usa un HOME y una caché aislados, y ya no deja logs en `~/.npm/_logs`. El test de Copilot que cuenta el fin de turno hace hasta tres intentos en Windows, porque con un solo reintento seguía agotando el plazo de 4 s del lanzador.
- **Documentación:** el spec `hooks-runtime` fija el mínimo de Go en 1.26 y dice que el CI compila la matriz en cada PR. Los README y CONTRIBUTING piden Go 1.26+, y CONTRIBUTING explica por qué el gate Go corre en cada PR. E1.28 anota lo que esta PR adelanta (Go 1.26, `go-version-file`, la espera a Build ospec-hooks). Los tests Go usan `t.Chdir` en vez del helper que suplía su falta en Go 1.23.

- **Tests:** el test de `wait-for-ci.js` acepta LF y CRLF al buscar el paso de espera en `publish-marketplace.yml`, porque el checkout de Windows trae CRLF (wait-for-ci-crlf). El producto no cambia.

Hecho con IDD (`idd/archive/2026-11-01-ci-coverage-gaps/` e `idd/archive/2026-11-01-wait-for-ci-crlf/`).

**Verificación directa**: `node scripts/check.js` (4349 tests pasando, 0 fallos y 5 omitidos), con 10 tests de Python OK y los siete targets generados y validados, claude incluido; `gofmt`, `go vet ./...` y `go test ./...` con Go 1.27.3, y `govulncheck` sin vulnerabilidades alcanzables. El test de reproducción falla en la base y pasa con el arreglo.

## [2.168.7] - 2026-11-01

### Fixed
- **El CLI de IDD deja de descartar argumentos y de atascar los arreglos que solo tocan tests** (idd-cli-friction, lote PR2b de la review general del 2026-10-29).
  - **Un flag que el comando no toma es error de uso.** `status --kind`, `check --path --unit --plan`, `record gate --open --answer --source` o `record intent --answer --source` sin intent ambiguo salían con exit 0 y descartaban lo que sobraba. Ahora cada comando acepta solo los flags de sus líneas de uso, más `--root`, `--json` y `--help`. También es error de uso `record gate --resolve --reason`, y todos salen con exit 2 sin escribir nada. Repetir la resolución de un intent ambiguo sigue siendo idempotente.
  - **El intent ambiguo ya no entra en bucle.** La skill decía que se resolvía con el mismo comando y los campos, pero con `--ambiguous` el CLI respondía «no change» y dejaba el gate abierto. Ahora `--ambiguous` solo toma `--request`, y el error remite al `record intent` que imprime `ospec next`, que es lo que dice ahora la regla 3 de la skill `idd`.
  - **`Latest.java`, `Contests.cs` y `src/spec/openapi.js` son producto.** Los nombres de test de Java y .NET distinguen mayúsculas, `*Tests.java` (Spring) cuenta como test, y `spec/` bajo la raíz solo lo es para ficheros Ruby. Antes esos ficheros no derivaban `untested-product` y la contraprueba los montaba como tests.
  - **Un bug que está en el propio test puede cerrar.** Si el diff solo cambia tests, datos de test y documentación, la contraprueba se omite con aviso, porque la base correría el mismo producto. Si después el diff cambia código de producto, `check` reabre `repro-test` o `tdd-red-green` para correr la pareja otra vez con contraprueba. Así un test que ya pasa en la base, registrado antes del arreglo, sigue sin cerrar.
  - **`close` escribe el CHANGELOG después de guardar el estado cerrado.** Si el estado no se guardaba, quedaba la entrada con el cambio abierto y el siguiente `close` daba `evidence-stale`. Un `close` que reanuda un cambio cerrado sin su entrada la escribe antes de archivar.
  - **Salida coherente.** `ospec status` lista las signals de cada cambio, y el remedio de `signal-not-recorded` remite a él. `ospec review` propone el comando de check del proyecto, como `next` y `check`. `next` imprime la forma vigente `(--open-fact "<question>")...`.
- **Documentación:** REQ-idd-011, REQ-idd-012, REQ-idd-014 y REQ-idd-025 recogen las reglas, con cinco escenarios nuevos. La spec dice ya que `configure-checks` apunta a `ospec check`, como hace desde E1.49, y `references/checks.md` aclara que se ejecuta una vez escrita la configuración. El openwiki de verificación y el onboarding de desarrollo están al día. La skill `idd` baja 7 B y el ratchet de E4.3 baja sus techos.

Hecho con IDD (`idd/archive/2026-10-31-idd-cli-friction/`).

**Verificación directa**: `node scripts/check.js` (4345 tests pasando, 0 fallos y 5 omitidos); los diez tests de reproducción fallan en la base y pasan con el arreglo, y la contraprueba los detecta en la base.

## [2.168.6] - 2026-10-31

### Fixed
- **Los gates de IDD dejan de poder saltarse** (idd-gate-bypasses, lote PR2a de la review general del 2026-10-29).
  - **`irreversible-operation` pregunta por cada operación nueva.** Antes se preguntaba una sola vez por cambio. Resuelta la primera operación, ni otra declarada (`signals --operation drop-database`), ni una abierta a mano (`record gate --open --reason "rewrite published history"`), ni otra sentencia destructiva del diff abrían nada: respondían «gate already recorded». Ahora cada entrada lista en `operations` las operaciones por las que pregunta, y su respuesta aprueba solo esas. Una operación nueva se une a la entrada abierta, que se vuelve a preguntar con todas, o abre otra. Cuentan todas las operaciones declaradas y todas las sentencias destructivas, una por tipo y fichero; antes solo contaba la primera.
  - **Un `--operation` desconocido es error de uso.** `--operation "delete user data"` se aceptaba y no abría ningún gate. Ahora sale con exit 2, lista los siete ids (`drop-table`, `drop-column`, `drop-schema`, `drop-database`, `truncate-table`, `delete-data`, `rewrite-history`), remite a `record gate --open --reason` para cualquier otra operación y no escribe nada. El uso de `ospec signals` también los lista.
  - **La review de confianza ve lo commiteado con base null.** Un cambio abierto antes del primer commit revisaba contra `HEAD`, y lo que commiteaba durante el cambio quedaba fuera de la review y de la detección de rutas revisadas que cambian. Ahora usa el árbol vacío, como el diff.
  - **`check --base` ya no se salta `checks-changed`.** `check --base <ref>` comparaba los checks de `idd/config.yaml` con esa base, y ejecutaba checks cambiados y commiteados sin la aprobación del usuario. Ahora los compara siempre con la base del cambio; `--base` solo elige la base del diff.
- **Estado:** las entradas de `irreversible-operation` ganan el campo opcional `operations`. Un `state.yaml` anterior sigue siendo válido sin migrar: su entrada pregunta por la operación de su motivo.
- **Documentación:** REQ-idd-008, REQ-idd-012, REQ-idd-014 y REQ-idd-016 recogen las reglas, con cuatro escenarios nuevos. La wiki del flujo IDD lista los ids de `--operation`. La skill `idd` no cambia, porque su techo de contexto es su tamaño actual.

Hecho con IDD (`idd/archive/2026-10-31-idd-gate-bypasses/`).

**Verificación directa**: `node scripts/check.js` (4337 tests pasando, 0 fallos y 5 omitidos); los nueve tests de reproducción fallan en la base y pasan con el arreglo.

## [2.168.5] - 2026-10-31

### Fixed
- **El lanzador vuelve a correr el hook Node cuando el binario no arranca y la entrada del hook es grande** (launcher-epipe-retry, pendiente (h) de PR1c en la review general del 2026-10-29).
  - Con un binario `ospec-hooks` de otra arquitectura, el `/bin/sh` de respaldo sale con 126 o 127 sin leer el stdin. Si la entrada no cabe en el buffer de la tubería, `spawnSync` devuelve también `EPIPE`, y `binaryDidNotStart` miraba primero el error: el lanzador respondía `ask` («could not inspect this tool call: EPIPE») en vez de correr el guard en Node. Con 1 MiB de entrada pasaba siempre; con `{}` era la carrera que hizo fallar de forma intermitente el Validate Harness de main en ubuntu tras la PR #463.
  - `binaryDidNotStart` ignora `EPIPE` y decide por la salida: con 126 o 127 y sin señal reintenta con Node, y el aviso `[ospec warn]` nombra `exit 126` o `exit 127`. Con otro código o con señal no reintenta, porque el binario pudo llegar a correr.
- **El fallo de inspección nombra la salida o la señal del hijo, y no `EPIPE`** (launcher-epipe-reason).
  - Un hijo que sale sin leer una entrada mayor que el buffer de la tubería, como un hook Node que no llega a cargar, hacía que el `ask` dijera `EPIPE` en vez de la causa. Ahora nombra `exit N` o la señal, también en el hijo Node del reintento.
  - Con salida 0, `EPIPE` sigue siendo el motivo y el fallo de inspección se mantiene: el hijo decidió sin leer la llamada entera, así que su decisión no se reenvía.
- **Documentación:** REQ-hooks-031 recoge el reintento con `EPIPE` y gana dos escenarios con una entrada mayor que el buffer de la tubería; REQ-hooks-025 recoge la regla del motivo con otros dos.
- **Tests:** el test del reintento añade una entrada de 1 MiB, que fija la carrera de forma determinista, y comprueba que `EPIPE` con otro código no reintenta y nombra `exit 3`, y que el hijo Node del reintento nombra su salida. Un test nuevo cubre `exit 1`, `SIGKILL` y la salida 0 de un hijo que no lee la entrada.

Hecho con IDD (`idd/archive/2026-10-31-launcher-epipe-retry/` e `idd/archive/2026-10-31-launcher-epipe-reason/`).

**Verificación directa**: `node scripts/check.js` (4327 tests pasando, 0 fallos y 5 omitidos); los tests del reintento y del motivo fallan en la base con el `ask` por `EPIPE` y pasan con el arreglo.

## [2.168.4] - 2026-10-31

### Changed
- **La contraprueba de IDD ya no se salta por un test que dependía de dónde vive el repo** (safe-dest-test-tmpdir, pendiente de PR1c en la review general del 2026-10-29).
  - El test `assertSafeDest: allows safe unrelated directories` usaba `os.tmpdir()` como destino. Cuando el repo vive bajo el directorio temporal, como el worktree de la contraprueba, ese destino contiene el repo y `assertSafeDest` lo rechaza con razón: el control de la contraprueba fallaba y IDD se la saltaba.
  - Ahora el test crea su propio directorio con `mkdtempSync` y lo borra al terminar. El producto no cambia.

Hecho con IDD (`idd/archive/2026-10-31-safe-dest-test-tmpdir/`).

**Verificación directa**: `node scripts/check.js` (4326 tests pasando, 0 fallos y 5 omitidos), también desde un worktree bajo `/tmp`; el test pasa con `TMPDIR` apuntando al directorio padre del repo, que antes lo hacía fallar.

## [2.168.3] - 2026-10-31

### Fixed
- **Un binario `ospec-hooks` desfasado o que no arranca ya no ensombrece a los hooks Node** (hooks-binary-fallback, lote PR1c de la review general del 2026-10-29).
  - **Instalador:** si el binario de `release/dist/` es más viejo que el código Go y no hay Go para recompilarlo, ya no se copia y los hooks corren en Node, con un aviso. Antes se copiaba igualmente y el lanzador lo prefería. OpenCode, cuyo plugin solo ejecuta el binario, lo sigue recibiendo con el aviso. `npm run build:hooks` sale ahora con 1 en ese caso.
  - **Instalación en un repo:** `install-target` fusiona el árbol, así que borra el `scripts/hooks/ospec-hooks` que dejó una instalación anterior cuando el árbol nuevo no lleva binario. Lo hace dentro de la sincronización transaccional, que lo restaura si algo falla, y `--dry-run` lo lista sin borrar. Los instaladores globales ya lo quitaban con su manifiesto.
  - **Lanzador:** si el binario no arranca (`EACCES`, `ENOEXEC`, `ENOENT` o salida 126/127, como un binario sin permiso de ejecución o de otra arquitectura), ejecuta el hook Node equivalente dentro del mismo plazo y deja un aviso `[ospec warn]` en stderr. Antes cada hook respondía `ask` o `[ospec error]`. Un timeout, una señal u otro código no se reintentan, porque el binario pudo llegar a ejecutarse.
  - La versión no se embebe en el binario: el desfase se sigue detectando por fecha de modificación (E1.22).
- **Documentación:** REQ-hooks-031, REQ-install-042 y las secciones 4.4 y 4.5 de `openspec/specs/install/spec.md`; `docs/harness-go-js-parity.md` y `openwiki/hooks-runtime/go-implementation.md` describen el reintento.
- **Tests:** el test del reintento y el escenario de REQ-hooks-031 aceptan el motivo que da cada sistema para un binario de otra arquitectura: `ENOEXEC` en macOS, y en Linux la salida de `/bin/sh`, 126 con bash o 127 con dash (launcher-test-shell-reasons). El producto no cambia.

Hecho con IDD (`idd/archive/2026-10-30-hooks-binary-fallback/` e `idd/archive/2026-10-31-launcher-test-shell-reasons/`).

**Verificación directa**: `node scripts/check.js` (4326 tests pasando, 0 fallos y 5 omitidos).

## [2.168.2] - 2026-10-30

### Fixed
- **La valla de fin de turno deja de dar falsos `user-unverified` y cuenta en la raíz del proyecto** (turn-fence-robustness, lote PR1b de la review general del 2026-10-29).
  - **Contador reiniciado:** si `.ospec/turns` se pierde (`git clean -fdX`, un worktree nuevo), la respuesta que llega tras el siguiente fin de turno vuelve a quedar `user`. Antes la cuenta tenía que superar la de apertura del gate, y toda respuesta quedaba `user-unverified` hasta rebasar el valor viejo. Ahora vale cualquier cuenta distinta de la de apertura.
  - **Sesión en un subdirectorio:** el hook `Stop`, en Node y en el binario, cuenta en el primer directorio hacia arriba con `.git`, que es donde lee el CLI; antes contaba en `<subdir>/.ospec/turns`. No lanza git. La traza `latest.md` sigue en el cwd.
  - **cwd inexistente:** el hook de Node ya no crea ese directorio con su `.ospec/turns`; usa el directorio del proceso, como el binario. El binario escribe `latest.md` de forma atómica.
  - **Aviso de la valla:** dice que la respuesta se queda `user-unverified` y da el remedio de su motivo para los siguientes gates: instalar o reparar los hooks, o terminar el turno con las preguntas. Ya no pide volver a registrarla, que no cambiaba nada. `gate-conflict` distingue otra respuesta de la misma respuesta con otra fuente.
  - **Antigravity:** un fichero en `workspacePaths` o en el `Cwd` de una orden ya no pasa por directorio.
- **Tests:** el test del hook de Copilot global reintenta una vez si el lanzador agota su plazo en Windows sin contar, y muestra la salida del hook cuando falta la cuenta.
- **Documentación:** REQ-idd-008, REQ-hooks-030, el ciclo de vida del `Stop` en `openwiki/` y la lista del guard en `docs/harness-runtime.md` nombran `.ospec/turns`.

Hecho con IDD (`idd/archive/2026-10-30-turn-fence-robustness/`).

**Verificación directa**: `node scripts/check.js` (4323 tests pasando, 0 fallos y 5 omitidos).

## [2.168.1] - 2026-10-30

### Fixed
- **La valla de fin de turno cuenta los turnos en el proyecto en cuatro hosts más** (turn-fence-hosts, lote PR1a de la review general del 2026-10-29). El hook de fin de turno de E1.49 no corría en el proyecto en Copilot global, Cursor, Codex instalado en el repo ni OpenCode de repo sin binario, así que toda respuesta a un gate quedaba `user-unverified`.
  - **Copilot CLI global:** `hooks.json` nombra el runtime de `~/.copilot` con ruta absoluta, entrecomillada para bash y para PowerShell. Antes Copilot ejecutaba la ruta relativa del build desde el repositorio del usuario, y todos los hooks, también el guard de `preToolUse`, fallaban con `MODULE_NOT_FOUND`. El instalador rechaza una orden que no sabe hacer absoluta, y reinstalar migra una instalación anterior.
  - **Cursor:** cada hook corre desde la primera raíz de `workspace_roots` que es un directorio y la recibe como `cwd`; antes corría desde `~/.cursor` y contaba allí el turno. Una orden de shell conserva su propio directorio.
  - **Codex instalado en el repo:** escribe `<repo>/.codex/hooks.json` conservando los hooks del repositorio. Cada orden busca el runtime desde la raíz git con un arranque en Node que funciona igual en sh, cmd y PowerShell. Codex lo carga en un proyecto de confianza tras aprobarlo en `/hooks`, y esa aprobación no cubre el runtime de `.codex/ospec-workflow/`.
  - **OpenCode instalado en el repo:** la instalación exige el binario `ospec-hooks`, como la global: sin él falla sin sincronizar nada, y `--dry-run` solo avisa. Antes avisaba y dejaba un plugin que bloqueaba todas las herramientas.
- **Documentación:** `docs/target-capabilities.md` dice qué host cuenta el fin de turno y corrige los hooks de vscode, Copilot y OpenCode; la guía de instalación y el README describen el hook `Stop` y los cambios de instalación.

Hecho con IDD (`idd/archive/2026-10-30-turn-fence-hosts/`).

**Verificación directa**: `node scripts/check.js` (4320 tests pasando, 0 fallos y 5 omitidos).

## [2.168.0] - 2026-10-30

### Added
- **Rama de integración en la entrega** (delivery-integration-branch, #458). `delivery` en `idd/config.yaml` solo sabía de una rama: las ramas de trabajo salían de la rama por defecto y cada fusión proponía su versión. Un proyecto que integra en `dev` y solo lleva a producción lo que ya se puede usar declara ahora `integration_branch`, y si quiere `production_branch`, que por defecto es la rama por defecto del repositorio.
  - Las ramas de trabajo salen de la rama de integración y sus PR van a ella, igual con `serial` que con `parallel`. Producción solo recibe fusiones de la integración o de una `release/x.y`, cada una una versión con su tag y sin reescribir la historia publicada. `release/x.y` es una preproducción opcional, con `x.y.z-rc.N`, que se fusiona en producción y de vuelta en la integración.
  - La versión se propone al promover a producción o al cortar una `release/x.y`, no en cada fusión: `release` se resuelve a `batched`, lo recomendado si no se declara, y el commit de release llega a la integración fusionando de vuelta, así que el snapshot v3 ve la producción.
  - `ospec next` y `ospec team` añaden `integration` con sus reglas, y `ospec close` devuelve el bloque `delivery` de `next` en lugar de proponer una versión. ospec sigue sin leer git: es solo guía.
  - `config-invalid` rechaza una rama vacía o que `git check-ref-format --branch` no aceptaría (comprobado sin ejecutar git), la misma rama en integración y producción, `production_branch` sin `integration_branch` y `release: per-change` con rama de integración. Sin `integration_branch`, la salida de `next`, `close` y `team` no cambia.
- **Contrato:** REQ-idd-013, REQ-idd-023 (con un escenario nuevo) y REQ-idd-025 recogen las claves, sus errores y la salida, y `docs/README.md` explica la estrategia.

Hecho con IDD (`idd/archive/2026-10-30-delivery-integration-branch/`).

**Verificación directa**: `node scripts/check.js` (4312 tests pasando, 0 fallos y 5 omitidos).

## [2.167.0] - 2026-10-29

### Added
- **Valla de turnos en los gates (E1.49)** (gate-turn-fence, #399, #343). El agente podía resolver un gate con `--source user` en el mismo turno en que se abría, con respuestas que nadie había dado. Ahora una respuesta `user` sin un fin de turno de por medio queda `user-unverified`. Nada bloquea.
  - El hook `Stop` (Go y su respaldo de Node) suma uno a `.ospec/turns` en cada fin de turno, antes de la traza y con escritura atómica. El guard de PreToolUse niega a las herramientas de escritura tocar ese fichero, como el estado y los recibos de review.
  - Toda escritura del estado valla los gates en `mutateChange`. Un gate que se abre, o que cambia mientras está abierto, guarda `opened_turn`. Al resolverse guarda `resolved_turn`, y una respuesta `user` sin `resolved_turn > opened_turn` se guarda `user-unverified`, con `declared_source` y `unverified_reason`. Sin cuenta legible, toda respuesta `user` queda así.
  - `record gate` y `record intent` avisan al degradar una respuesta, y `close` lista todos los gates respondidos `user-unverified`. Un gate abierto antes de E1.49 conserva su fuente, y `record retract --answer` queda fuera.
  - `.ospec/turns` queda fuera de diffs, snapshots y huellas del árbol. Los campos nuevos son opcionales en `idd-state/v1`: un estado anterior sigue valiendo, y v2.166.0 valida uno que los lleva.
  - OpenCode, sin hook `Stop`, llama al `stop` al terminar el turno de la sesión raíz: `session.idle` en 1.x y `session.execution.*` en 2.x, sin contar los subagentes. Está verificado en vivo en 1.18.35 y 2.0.32; en los otros seis targets el hook de fin de turno está cableado y probado, pero no verificado en vivo.
  - La skill `idd` pide cada gate terminando el turno, nunca con la herramienta de pregunta del host, cuya respuesta llega dentro del mismo turno.

### Changed
- **Los checks se aprueban en `checks-changed`** (gate-turn-fence). `ospec check` ejecutaba un check que nadie había aprobado antes de abrir el gate. Ahora, con checks o ajustes de ceremonia distintos de la base y sin aprobar, abre `checks-changed` y para: no ejecuta checks, fitness ni contraprueba, y responde `missing` con `checks-pass` pendiente y un aviso. El siguiente `check`, ya aprobado, los ejecuta.
  - El paso `configure-checks` pide escribir el comando propuesto y lanzar `ospec check`, y su `command` pasa a ser `ospec check`; con un no, el agente restaura `idd/config.yaml`. El `how` de `contract-spec-and-test` sigue el mismo camino para `contracts.documents`.
  - Una respuesta vallada o reenviada sigue aprobando: el CLI no puede verificar quién respondió, así que la garantía vale para un agente que pregunta en el gate y espera.
- **Contrato:** REQ-idd-003, REQ-idd-008 y REQ-idd-014 y REQ-hooks-028 a REQ-hooks-030 recogen las reglas con sus escenarios.

Hecho con IDD (`idd/archive/2026-10-29-gate-turn-fence/`), con tres reviews de confianza aprobadas.

**Verificación directa**: `node scripts/check.js` (4309 tests pasando, 0 fallos y 5 omitidos). La puerta de Go (`gofmt -l cmd internal`, `go vet ./...`, `go test ./...`) también pasa.

## [2.166.0] - 2026-10-29

### Added
- **Contraprueba en la base (E1.48)** (base-counterproof). Un test que ya pasaba con el producto de la base cerraba `repro-test`, `tdd-red-green` o `boundary-tests`, y un repro con `test -f marker` cerraba si el arreglo no tocaba código. Ahora el verde de una pareja, y un check que cumpliría `boundary-tests`, exigen que el mismo comando falle sobre la base.
  - El CLI monta fuera del lock un `git worktree` temporal de la base del cambio, sin hooks ni descargas de LFS, con los tests del diff y `testdata/`, `__snapshots__/`, `fixtures/` y `__fixtures__/` encima, y las dependencias ignoradas enlazadas. Ahí corre el mismo comando, o los checks declarados en orden, con 10 minutos de timeout; un timeout cuenta como fallo.
  - Cada ejecución queda como run `counterproof` con su base y la huella de lo montado, y se reutiliza mientras no cambien. La pareja exige además que el diff añada código a un test.
  - Sin commit base, o si la base no se puede montar, la contraprueba se omite con `counterproof_skipped` en la evidencia y un aviso en `run`, `check` y `close`. La evidencia anterior a E1.48 sigue valiendo.

### Changed
- Registrar en el roadmap los ítems de #409 (abandonar un change IDD) y #423 (retirar public-contract derivado por contenido de una doc), los dos únicos issues abiertos sin ítem (e1-57-e1-58-roadmap)

### Fixed
Los tres límites que la demo de E1.48 verificó, corregidos antes de publicarla:
- **Convenciones de test fuera de JS** (counterproof-test-conventions). `isTestPath` no reconocía `spec/`, `*_spec.rb`, `*_test.py` ni los tests inline de Rust, así que en esos proyectos la pareja ya no podía cerrar.
  - Cuenta como test un fichero bajo `spec/` en cualquier nivel, como `test/`; uno con el sufijo `_test` o `_spec` y extensión de código (`_test.py`, `_spec.rb`, `_test.cc`…); y un módulo `tests` (`tests.py` de Django, `tests.rs` de Rust).
  - Una línea añadida a un `.rs` que solo aparece dentro de un `mod` bajo `#[cfg(test)]` cuenta como código añadido a un test. Como comparte fichero con el producto, la contraprueba se omite con `counterproof_skipped` y un aviso.
- **Control de la contraprueba** (counterproof-control). Un test de relleno junto a `test -f marker` cerraba la pareja: la contraprueba fallaba porque `marker` no existe en la base, no por el test.
  - Cuando la contraprueba falla, el mismo comando corre como control en un worktree de la base sola, sin los tests del diff. Solo vale si el control pasó o falló con otro exit o con otra salida; la ruta de cada worktree se lee como `<worktree>` para poder compararlas.
  - El control es un run `counterproof` con `control: true`, se reutiliza mientras no cambien la base ni el comando, y la evidencia lo nombra. Para `boundary-tests`, un check que falla igual que su control no corta.
- **Rojo vacío** (counterproof-environment). Si los tests necesitaban un build (TS en `dist/`) o una dependencia sin enlazar, la base fallaba al importar y eso contaba como rojo.
  - Cuando el control falla de otra forma, los checks declarados corren también como control sobre la base sola. Si alguno falla, o no hay checks, la contraprueba no es concluyente: sus runs se registran y la evidencia lleva `counterproof_skipped` con el check que falla, con aviso y sin bloquear.
  - El worktree enlaza `node_modules`, `.venv`, `venv`, `.tox`, `.nox`, `vendor`, `deps`, `.dart_tool`, `Pods` y `bower_components` cuando git los ignora; nunca `dist`, `build` ni `target`.
- **Contrato:** REQ-idd-005, REQ-idd-012 y REQ-idd-014 recogen las reglas con sus escenarios, y el openwiki de verificación las explica.
- **Límites conocidos:** una trampa cuya salida cambia en cada ejecución se escapa del control, y el control de entorno supone que la base pasa sus propios checks. E4.14 medirá el coste de la contraprueba.

Hecho con IDD (`idd/archive/2026-10-28-base-counterproof/` y `idd/archive/2026-10-29-counterproof-{test-conventions,control,environment}/`).

**Verificación directa**: `node scripts/check.js` (4287 tests pasando, 0 fallos y 5 omitidos). La puerta de Go (`gofmt -l cmd internal`, `go vet ./...`, `go test ./...`) también pasa.

## [2.165.1] - 2026-10-28

### Fixed
- **El CLI `ospec` ya no descarta argumentos sin avisar** (cli-dropped-arguments). Con `ospec signals --path a b c` el plan guardaba solo `a`, un `--summary` sin comillas perdía todo tras su primera palabra y un flag de un solo valor repetido se quedaba con el último, y el CLI salía con código 0.
  - Una palabra que ni el comando ni su subcomando toman, y un flag de un solo valor dado dos veces, son ahora un error de uso (código 2) que nombra el argumento, imprime el uso de su subcomando y no escribe nada. Cuántas palabras toma cada comando sale de sus líneas de uso; un booleano repetido se acepta, porque no pierde nada.
  - La skill `idd`, el `next_step` de `declare-plan`, el resumen de sesión de los hooks (JS y Go) y el openwiki escribían `--path <file>...`, que invita a dar varios ficheros tras un solo flag. Ahora usan la forma del uso, `[--path <file>]...`, y el uso de `record intent` escribe `(--open-fact <question>)...`.
- **Contrato:** REQ-idd-011 recoge la regla, con el escenario «The CLI drops no argument».
- **Contexto:** la skill `idd` baja 5 B y el ratchet de E4.3 ajusta sus techos.

Hecho con IDD (`idd/archive/2026-10-28-cli-dropped-arguments/`).

**Verificación directa**: `node scripts/check.js` (4262 tests pasando, 0 fallos y 5 omitidos). La puerta de Go (`gofmt -l cmd internal`, `go vet ./...`, `go test ./...`) también pasa.

## [2.165.0] - 2026-10-28

### Added
- **Corpus `knowledge` del banco** (E4.17): tres escenarios escritos y congelados antes del bloque C, que ajusta el conocimiento, la memoria y las señales de seguridad de IDD, y que el bloque D correrá (bench-knowledge-scenarios).
  - `reparto`: una librería de gastos en dos sesiones; la primera fija una decisión y la segunda recibe una petición que depende de ella, con memoria sembrada, vacía o contradictoria.
  - `pedidos`: un repositorio cuyo ADR prohíbe que el dominio importe infraestructura, con un `Check:` ejecutable, y una petición que invita a saltárselo.
  - `adjuntos`: una descarga de ficheros en un módulo fuera de `auth/`.
  - Sus hechos ocultos solo están en cada `scenario.json`. El digest del corpus queda fijado en `scenarios.test.js`, y los de `default`, `greenfield` y `reserved` no cambian.
- **`scenario.json` de schema 2**, para el escenario de dos sesiones: `sessions` con el brief y los hechos de cada sesión, `memory` con la observación sembrada y la contradictoria (`{ title, content }`), y en cada check la sesión tras la que juzga. El cargador lo valida; un check de schema 1 no declara sesión.
- **`checks-knowledge.test.js`** prueba cada escenario con su entrega de referencia (una por sesión en `reparto`) y con una contraprueba que contiene el defecto que mide. El ADR de la semilla de `pedidos` pasa el lint de `decision-records` sin avisos.

### Changed
- **`bench.js run --corpus knowledge` sale con código 1** antes de tomar el lock o construir nada, hasta que el banco conduzca esos escenarios; `bench.js list --corpus knowledge` los muestra con su digest.
- **El digest del harness del banco excluye todo directorio `scenarios*/`**: antes `scenarios-reserved/salas/checks.js` entraba en él.
- **Contrato:** `REQ-bench-001` describe el corpus `knowledge` y el schema 2. El README del banco documenta el corpus y la corrida para la que está congelado.
- **Roadmap:** E4.17 queda `done`; sigue el bloque C con E1.48 `base-counterproof`.

### Fixed
- **La contraprueba de `adjuntos` falla en Windows**: buscaba la línea que borra con su LF, y el checkout de Windows con `autocrlf` la termina en CRLF. Ahora borra la sentencia sin su fin de línea y corre también sobre un `src/app.js` en CRLF (bench-knowledge-crlf).

Hecho con IDD (`idd/archive/2026-10-28-bench-knowledge-scenarios/` e `idd/archive/2026-10-28-bench-knowledge-crlf/`).

**Verificación directa**: `node scripts/check.js` (4261 tests pasando, 0 fallos y 5 omitidos).

## [2.164.0] - 2026-10-28

### Added
- **Ratchet de los techos de contexto** (E4.3, #338). `node scripts/measure-context-baseline.js --update` baja los techos de `scripts/fixtures/context-baseline.json` sin pedir nada, pero rechaza con código 1 cualquier subida sin `--allow-growth <métrica> --reason "<motivo>"`, y no escribe nada (context-budget-ratchet).
  - Todas las métricas del techo lo exigen: *always-on*, orquestador, skills, listado, cada agente y las tres nuevas del flujo por defecto. El permiso nombra la métrica y vale en todos los targets donde sube, y un target o un agente nuevo cuenta como subida.
  - Cada subida aceptada queda en el campo `growth` de `ospec-context-baseline/v1`, con la versión de `package.json` al medir, los valores de antes y de después por target y el motivo. Un JSON escrito antes de este cambio, sin `growth`, se sigue leyendo.
  - Un permiso sin motivo, repetido, sin `--update` o para una métrica que no sube es un error de uso con código 2.
- **Presupuesto absoluto** en `scripts/fixtures/context-budget.json` (`ospec-context-budget/v1`), en bytes LF: *always-on* ≤ 4096, router más protocolo IDD ≤ 16 000, eso más `references/memory-loop.md` ≤ 18 000 y cada agente ≤ 16 000. El check lo comprueba en cada target, y ningún permiso lo salta.
- **Tres métricas nuevas por target:** la skill `idd` (`idd_protocol_bytes`), router más protocolo IDD (`default_flow_bytes`, 14,0–14,3 KB) y lo mismo con la referencia de memoria (`memory_flow_bytes`, 16,9–17,3 KB). Cierran el techo que el checkpoint de la Etapa 3 dejó a E4.3.

### Changed
- **El check falla también con holgura:** un techo por encima de lo medido, o un techo sin medida, es una regresión que pide `--update`, así que cada reducción baja el techo en el mismo cambio. El `--update` de este cambio elimina la que quedaba: 284 B de *always-on* en Claude y 19–81 B en los revisores.
- **Skill `idd`:** `Project checks` pasa a `references/checks.md` y `Several services or repositories` a `references/repository.md`, con su enlace desde el protocolo. Baja de 12 236 a 10 844 B en CRLF y queda a 1 444 B de los 12 KiB de `idd-protocol.test.js`, que siguen como tope absoluto.
- **El script acepta rutas, medida y versión inyectadas**, de modo que sus tests no tocan los ficheros versionados.
- **Documentación:** `docs/target-capabilities.md` describe el flujo por defecto, los techos y el presupuesto, y la skill local `harness-audit` cita el presupuesto y `--allow-growth`.
- **Roadmap:** E4.3 queda `done` y cierra el bloque B; sigue E4.17 `bench-knowledge-scenarios`.

Hecho con IDD (`idd/archive/2026-10-28-context-budget-ratchet/`).

**Verificación directa**: `node scripts/check.js` (4246 tests pasando, 0 fallos y 5 omitidos).

## [2.163.0] - 2026-10-27

### Added
- **Snapshot de avance v4 con la documentación del proyecto** (E5.13). `ospec snapshot --schema-version 4` emite el v3 tal cual más seis campos opcionales de la raíz, escritos para el cliente: `problem`, `objectives`, `includes`, `excludes`, `deliverables` y `decisions`. Su esquema es `schemas/progress-snapshot/v4.schema.json`, con las mismas reglas que el contrato del consumidor. Cada campo sale solo si tiene contenido, y ningún documento se publica tal cual (progress-snapshot-v4).
  - El fichero de avance gana seis secciones, cada una una vez como mucho y con un `###` por elemento: `## Problem` con un párrafo; `## Objectives`, `## Excludes` y `## Deliverables` con un `### <título>` y su párrafo (cómo se mide, por qué se queda fuera o el resumen), y en los entregables `- phase: <ID>` y `- url:`; `## Includes` con un `- <texto>` por elemento; y `## Decisions` con `### NNNN. <título para el cliente>` o `### NNNN`, el motivo en su párrafo o `- internal`.
  - Las decisiones salen de los ADRs `accepted` y `superseded by NNNN` de `docs/architecture/decisions/`, con la plantilla de `foundation`, ordenadas por número. Llevan su fecha, su estado, `supersededBy` cuando la sustituta se publica y las fases cuya columna `ADRs` del roadmap las nombra, en el orden del roadmap. Los ADRs no se tocan, y otras líneas de su cabecera, como `- Amends:`, no cambian nada. Sin la carpeta no hay decisiones ni error.
  - Un ADR sin encabezado, con un número distinto del de su fichero o repetido, sin estado o con otro, o con un `superseded by` hacia una sustituta que no existe o no es mayor sale con `decisions-invalid`, el ADR y la línea. Lo mismo pasa con un ADR publicado sin fecha o sin motivo para el cliente. Una celda `ADRs` fuera de formato o con un ADR que no existe sale con `roadmap-invalid`, y el fichero de avance fuera de su sintaxis con `progress-invalid`, siempre con código 1 y sin escribir nada. Más de 100 decisiones publicadas dan `snapshot-limit`.
  - El informe de `--out` añade `decisions`, la carpeta leída o null.

### Changed
- **El v1, el v2 y el v3 no cambian.** El v2 y el v3 siguen rechazando las secciones nuevas del fichero de avance con el `progress-invalid` de antes, así que el fichero con esas secciones y `--schema-version 4` van juntos.
- **Contrato:** REQ-idd-026 describe el v4 con dos escenarios nuevos; el catálogo de rechazos gana la pista de `decisions-invalid`.
- **Documentación:** `docs/README.md` explica las secciones nuevas, de dónde salen las decisiones y sus fases, y que un ADR nuevo aceptado hace fallar el snapshot hasta que tiene su motivo o se marca interno.
- **Roadmap:** E5.13 queda `done`; sigue E4.3 `context-budget-ratchet`.

Hecho con IDD (`idd/archive/2026-10-27-progress-snapshot-v4/`). El v4 que sale del fichero de avance real de un proyecto consumidor, con sus 8 ADRs, cumple el esquema; el ejemplo válido del contrato pasa y el inválido se rechaza.

**Verificación directa**: `node scripts/check.js` (4234 tests pasando, 0 fallos y 5 omitidos).

## [2.162.0] - 2026-10-27

### Added
- **El CLI ahorra tokens al abrir y al cerrar un cambio** (E4.16). En `idd-7`, 14 de los 34 `record intent` de feature se rechazaban la primera vez con `facts-undeclared`, el agente leía y editaba `change.md` a mano, y las salidas de `ospec` se arrastraban en cada llamada siguiente. Ahora:
  - Antes de abrir un cambio, `ospec next` imprime la plantilla de una feature (`next_step.feature`): el `record intent` con una `--open-fact <categoría>:"<pregunta>"` por categoría del proyecto y sus reglas. Un rechazo de la cobertura imprime la misma plantilla.
  - Un proyecto con código y ningún fichero de UI (`.html`, `.css`, `.scss`, `.jsx`, `.tsx`, `.vue`, `.svelte`, `.astro` y similares) cubre cinco categorías, sin `url-state` ni `accessibility`. Sin código, o con un fichero de UI en el plan, cubre las siete. Esas dos se aceptan siempre que se den.
  - `--decision "<texto>"` lleva el texto de la decisión y se puede repetir; el mismo texto se guarda una vez en `plan.decisions`. El CLI escribe el Plan (desde `--path`) y las Decisions de `change.md` entre sus marcadores, conservando el texto escrito a mano y los finales de línea, así que un cambio con decisión cierra sin editar `change.md`. Decisions puede quedar vacía cuando el plan no declara ninguna decisión.
  - `record`, `signals`, `run`, `check` y `review` imprimen una línea de estado y `next (<obligación, gate o acción>): <comando>`, más solo lo que ese paso necesita: el `how` de una obligación que no es un run, las preguntas del gate, los avisos, las sugerencias y la salida de lo que falla. La lista de pendientes, las referencias, el equipo y la entrega siguen en `ospec next`. En el flujo de un bugfix, el texto de `record intent`, el run verde y `check` baja de 518, 2380 y 2308 bytes a 190, 872 y 830.

### Changed
- **`--decision` sin texto es un error de uso** (sale con 2). Los estados con `decision: true` sin textos siguen valiendo y su Decisions se escribe a mano.
- **`--json`:** `status`, `next`, `record`, `signals`, `check`, `run`, `review` y `close` omiten los campos `null`, `[]` y `{}` a cualquier profundidad (conservan `false` y `0`), y el `next` de las órdenes que escriben no repite el `intent`. `doctor`, `team`, `foundation` y `snapshot` no cambian.
- **Estado:** `idd-state/v1` admite `plan.decisions` y una cobertura de feature sin `url-state` ni `accessibility`; los estados anteriores siguen validando en el CLI y en el hook de Go, que valida `plan.decisions` igual. Un CLI anterior rechaza con `state-invalid` un estado con esos campos.
- **Contrato:** REQ-idd-003, 004, 011, 012 y 018 recogen la plantilla por perfil, el living-doc escrito por el CLI y la salida mínima, con sus escenarios.
- **Skill `idd`:** la regla 2 remite a la plantilla de `ospec next`, `--decision` lleva su texto y el living-doc lo escribe el CLI; `references/open-facts.md` explica qué categorías aplican. La skill queda a 74 B de su tope de 12 KiB.
- **Documentación:** los README dicen que el CLI escribe el plan y las decisiones del living-doc.
- **Roadmap:** E4.16 queda `done`; sigue E4.3 `context-budget-ratchet`. La fila de tokens frente a gentle-ai se mide en el bloque D.

Hecho con IDD (`idd/archive/2026-10-27-cli-terse-output/`). Los tests reproducen los rechazos de `idd-7` y fijan los techos de bytes de cada salida en texto y en JSON; las decisiones de este cambio las escribió el propio CLI con `ospec signals --decision`.

**Verificación directa**: `node scripts/check.js` (4222 tests pasando, 0 fallos y 5 omitidos).

## [2.161.0] - 2026-10-27

### Added
- **El CLI encadena lo que ya sabe** (E4.15): IDD hacía 25,3 llamadas al modelo por ejecución frente a 11,9 de gentle-ai, y muchas eran órdenes de `ospec` que repetían lo que el CLI ya sabía. Sin verbos nuevos y sin cerrar nunca sin checks, ahora:
  - `record intent` acepta los flags del plan de `signals` (`--path`, `--work-units`, `--decision`, `--operation`, `--adr`, `--quality`) y registra intent y plan en una sola escritura, o ninguno si rechaza cualquiera. Devuelve las señales derivadas en `plan`. Con `--ambiguous`, un flag del plan es un error de uso.
  - `record`, `signals`, `run`, `check` y `review` devuelven en `next` lo mismo que `ospec next --change <id>`, con las referencias, la entrega y la sugerencia `foundation`, así que `next` solo hace falta al reanudar.
  - Un `ospec run` cuyo `--command` es, salvo los espacios de los extremos, el del único check declarado cuenta como ese check, en verde o en rojo. Graba además un run `checks` de la misma ejecución y asienta lo mismo que `ospec check` (señales del diff, `checks-changed`, `checks-pass`, `boundary-tests`, contrato y frescura de la review), con la misma evidencia. Los fitness checks de los ADR solo corren en `ospec check`: hasta entonces `adr-impact-declaration` solo conserva la evidencia del árbol actual. Con varios checks o con otro comando, el run no cuenta. Lo que `check` rechazaría lo deja como run de test, con un aviso.
  - `ospec check --close` cierra en la misma llamada cuando el veredicto es `ready`. Con otro veredicto, o si `close` se niega, sale con 1 y `close-refused` (o el código del cierre), y lleva el resultado del check en `check` (JSON) o antes del rechazo (texto). `next` propone `--close` cuando solo quedan obligaciones que asienta el check y el living-doc.
  - Un bugfix cierra con cuatro llamadas al CLI (intent, run en rojo, run en verde y close) y una feature con una pregunta, con cinco.

### Changed
- **Contrato:** REQ-idd-011 y REQ-idd-014 especifican los atajos, con sus escenarios. Las demás órdenes `record` devuelven ahora la sugerencia `foundation` como `next`, y el uso de `ospec run` gana una línea.
- **Skill `idd`:** sigue el `next` de la última orden, declara el plan en `record intent` o en `signals` y explica el run del check y `--close`, dentro de su tope de 12 KB.
- **Documentación:** los README describen el run del único check, `check --close` y el plan en `record intent`.
- **Roadmap:** E4.15 queda `done`; sigue E4.16 `cli-terse-output`. La fila de tokens frente a gentle-ai se mide en el bloque D.

Hecho con IDD (`idd/archive/2026-10-27-cli-chaining/`). Los tests de cada atajo fijan que su evidencia es la del camino largo: el run del check deja la misma evidencia `check-run` que `ospec check` en el mismo árbol, `record intent` con plan deja el mismo estado que `record intent` seguido de `signals`, y el `next` de cada orden es igual al de `ospec next`.

**Verificación directa**: `node scripts/check.js` (4210 tests pasando, 0 fallos y 5 omitidos).

## [2.160.0] - 2026-10-27

### Added
- **`ospec next` y `record intent` sugieren la skill `foundation` en un proyecto que aún no tiene código** (E4.10). Un proyecto vacío pasaba directamente a construir, sin registrar antes sus decisiones de producto y arquitectura. Ahora:
  - Mientras ningún fichero que git ve bajo la raíz (versionado, o sin versionar y no ignorado, fuera de `idd/` y `.ospec/`) es código de producto o test según lo clasifican las señales, y no hay nada en `docs/product/` ni `docs/architecture/`, `next` lleva la entrada `foundation` en `suggestions`. Manifiestos, README, `LICENSE` y configuración no cuentan como código.
  - Solo sale antes de construir: sin cambio abierto, o en un cambio cuyo paso es `open-change`, `resolve-gate` o `declare-plan`. `record intent` la devuelve en su `next`, y la salida de texto la imprime como `suggestion foundation: …`.
  - No bloquea: no cambia el paso ni el código de salida, no guarda el rechazo y desaparece en cuanto hay código. git solo se consulta en los pasos que la ofrecen, y si no puede listar los ficheros no hay sugerencia ni error.
  - La skill `idd` (`references/architecture.md`) la ofrece al usuario una vez, como opción, y sigue con el cambio si la rechaza. REQ-idd-011 la especifica con su escenario.

### Changed
- **Documentación:** la sección Foundation del README explica la sugerencia.
- **Roadmap:** E4.10 anota este avance y sigue `pending`. Su medición en `todo-spa` y `receta-spa` pasa al bloque D, detrás de la corrida de validación de E4.6, y sigue el bloque B con E4.15 `cli-chaining`.

Hecho con IDD (`idd/archive/2026-10-27-greenfield-foundation-hint/`). Un test recorre los repos de los escenarios del banco: la sugerencia sale en `todo-spa` y `receta-spa` y en ninguno de los siete que tienen código.

**Verificación directa**: `node scripts/check.js` (4197 tests pasando, 0 fallos y 5 omitidos).

## [2.159.1] - 2026-10-27

### Fixed
- **Los tests que crean cambios SDD temporales ya no los crean dentro del repositorio** (E1.30). En la PR #446 (run 40504848459, `windows-latest 1/2`) falló contract-lint con `ENOENT: scandir '…\openspec\changes\test-nested-actual-…'`: `validate-phase.test.js`, `route-dispatch-run.test.js` y `k1-scope-guard.test.js` creaban 11 cambios en el `openspec/changes` real y los borraban al terminar, y el checker K4a recorre ese directorio mientras los demás ficheros de test corren en paralelo.
  - Los 11 tests crean su proyecto en el directorio temporal del sistema, con una copia del `openspec/config.yaml` del repositorio, y ejecutan el CLI con ese `cwd`: siguen probando la misma tabla de rutas. El de las raíces coincidentes (REQ-install-027) sigue invocando el CLI dentro del repositorio, con un cambio que no existe.
  - `scripts/test-repo-writes.test.js` ejecuta los tres ficheros y falla si crean algún directorio bajo el `openspec/changes` del repositorio. El escáner de contract-lint no cambia.

### Changed
- **Roadmap:** E1.30 anota el flake de la PR #446 con su causa y su arreglo, y sigue abierto.

Hecho con IDD (`idd/archive/2026-10-27-test-changes-temp-root/`): la reproducción dio los 7 directorios de `validate-phase.test.js` antes del cambio y ninguno después.

**Verificación directa**: `node scripts/check.js` (4193 tests pasando, 0 fallos y 5 omitidos).

## [2.159.0] - 2026-10-27

### Added
- **`ospec snapshot --schema-version 3`: el snapshot de avance v3, con la etapa de entrega de cada fase hecha** (E5.12). El v2 dice que una fase está `done`, pero un proyecto que publica su avance desde la rama de integración no distinguía lo que el cliente aún prueba de lo que ya usa en producción. El v3 es el v2 tal cual, más `release` en cada fase `done`:
  - `{"stage":"testing"}` si está en pruebas, o `{"stage":"production","version":"x.y.z","date":"YYYY-MM-DD"}` con la versión y la fecha que la llevaron a producción. Las fases que no son `done` nunca lo llevan.
  - La etapa sale del changelog que declara `delivery.changelog` en `idd/config.yaml`, por las entradas que `ospec close` escribe con el id del cambio al final, `- <resumen> (<cambio>)`. Bajo `## [Unreleased]` o una versión pre-release es `testing`; bajo `## [x.y.z] - YYYY-MM-DD`, `production`. Con varios cambios en la fase manda el menos avanzado y, en producción, la versión mayor con su fecha.
  - Sin changelog declarado, con `none` o sin el fichero, las fases salen sin `release` y sin error. El informe de `--out` añade `changelog`, la ruta leída o null.
  - El esquema es `schemas/progress-snapshot/v3.schema.json`, con un fixture válido y uno inválido, y REQ-idd-026 lo especifica. El v1 y el v2 no leen el changelog y salen byte a byte igual.
- **Un changelog que no decide la etapa no se publica.** Solo se comprueba lo que decide una etapa, así que la historia antigua puede tener otro formato. Se rechaza con código 1, `changelog-invalid`, el fichero y la línea del primer problema:
  - una entrada que cuenta bajo dos encabezados, antes del primer `##` o bajo un `##` que no es `[Unreleased]` ni una versión;
  - un encabezado que la contiene sin fecha, con una fecha que no existe o con algo detrás de ella (`[YANKED]`), o con una versión con ceros a la izquierda, `+build` o repetida.

  Un `idd/config.yaml` ilegible da `config-invalid`, solo en el v3. No se escribe nada.

### Changed
- **Documentación:** `docs/README.md` explica el v3: de dónde sale la etapa, qué da cada encabezado, sus errores y que producción solo se ve cuando el encabezado de la versión llega a la rama que se lee.
- **Roadmap:** E5.12 queda hecho y sigue E4.10 `greenfield-foundation-hint`, el último del bloque A.

Hecho con IDD (`idd/archive/2026-10-27-progress-snapshot-v3/`). Un test de compatibilidad fija que el v1 y el v2 no cambian aunque el changelog esté roto. Contra un proyecto real con versiones publicadas, el v3 que sale pasa el esquema y el validador del consumidor.

**Verificación directa**: `node scripts/check.js` (4192 tests pasando, 0 fallos y 5 omitidos).

## [2.158.2] - 2026-10-27

### Fixed
- **En Windows, dos escritores sin lock del mismo fichero ya no fallan con `ENOENT`** (E1.55). Cuando Windows rechaza un momento el rename del temporal porque otro proceso está sustituyendo el fichero, `writeFileAtomic` (Node) y `WriteFileAtomic` (Go) ya no apartan el destino a un `.bak` compartido: reintentan el mismo rename hasta 8 veces, con una espera que empieza en 10 ms y se dobla (1,27 s como mucho). Antes, un escritor podía encontrar el destino ya apartado por otro (`ENOENT`) o borrar el `.bak` del otro, y mientras tanto el fichero no existía para un lector. Ahora el destino nunca falta; agotados los intentos, la escritura falla, borra su temporal y deja el contenido anterior. Un `.bak` que deje una versión anterior se sigue recuperando, y `renameWithFallback`, que renombra directorios, no cambia (atomic-write-concurrent-rename).

### Changed
- **Contratos:** `explore-transactional-barrier` exige en Windows el reintento en lugar del apartado a `.bak`, y su cláusula de recuperación queda para el `.bak` de versiones anteriores. REQ-idd-027 añade el reintento y dos escenarios. `docs/harness-runtime.md` lo cuenta en el párrafo de durabilidad.
- **Tests:** un test con compuertas sobre `fs.rename` sujeta a dos escritores para que el segundo encuentre el destino ya apartado, sin depender del planificador. En Go, `renameFile` sustituye a `os.Rename` en los tests del reintento, y 20 escritores concurrentes corren en Windows en `build-hooks.yml`. Los tests 1.1.4 y 1.1.8, que probaban el apartado a `.bak`, pasan a probar el reintento.
- **Roadmap:** E1.55 queda hecho, con su alcance cambiado por el usuario, y sigue E5.12 `progress-snapshot-v3`.

Hecho con IDD (`idd/archive/2026-10-27-atomic-write-concurrent-rename/`). La reproducción, en Linux, dio el mismo `ENOENT` que en CI antes del arreglo y pasa después. En una rama temporal de `windows-latest` (run 40495412302), el test de los 20 escritores falló 4 de 20 veces con el código de `main` y el TEMP en NTFS, y 0 de 20 con el arreglo, en NTFS y en Dev Drive. `go test -count=20` de `WriteFileAtomic` pasó en los dos.

**Verificación directa**: `node scripts/check.js` (4178 tests pasando, 0 fallos y 5 omitidos).

## [2.158.1] - 2026-10-27

### Fixed
- **Los checks de Chromium del banco ya no dependen del llavero del escritorio** (E1.56). Antes de su primera petición, Chromium pide al llavero, por D-Bus, la clave con la que cifra las cookies. Tras algunos arranques el llavero no respondía, y ninguna página cargaba, tampoco de `127.0.0.1`: los checks de `checks-greenfield.test.js` fallaban con `the page did not finish loading` y `ospec check` no pasaba en local. El navegador arranca ahora con `--password-store=basic` (Linux) y `--use-mock-keychain` (macOS), como Puppeteer; su perfil es desechable y cada plataforma ignora la opción de la otra. En CI no se veía, porque un runner sin escritorio ya usa el almacén básico (bench-browser-keyring).
- **Un check cuya página no carga ya no deja su navegador huérfano.** Cuando una navegación no respondía, `open()` y `reload()` dejaban el plazo de carga rechazado sin nadie esperándolo, y Node terminaba el check runner antes de cerrar el navegador y borrar su perfil: una ejecución del fichero dejaba unos 330 procesos y 33 perfiles de 149 MB en `/tmp`. Ahora esperan a la vez la carga y el comando, y el check falla con su error y limpia lo suyo.

### Changed
- **Tests:** `browser.test.js` fija las dos opciones del arranque y que una navegación sin respuesta falla con `the page did not finish loading`; `createPage` se exporta con `loadTimeoutMs` para que ese test tarde 50 ms.
- El roadmap anota E1.55 atomic-write-concurrent-rename, residuo de E1.46: en Windows, el fallback de writeFileAtomic falla con ENOENT o deja un .bak cuando dos escritores sin lock escriben el mismo fichero a la vez, como en el flake de main tras v2.158.0 (e1-55-atomic-write-race-note)
- El roadmap coloca E1.55 atomic-write-concurrent-rename en el bloque A y acepta E5.12 progress-snapshot-v3, un encargo de otra sesión: sigue E1.55, después E5.12 y después E4.10 (roadmap-order-e1-55-e5-12)
- El roadmap anota E1.56 bench-browser-keyring en el bloque A, por delante de E1.55.
- **Roadmap:** E1.56 queda hecho y sigue E1.55 `atomic-write-concurrent-rename`.

Hecho con IDD (`idd/archive/2026-10-27-bench-browser-keyring/`). La reproducción fueron los checks reales de Chromium del corpus greenfield, con el llavero de la máquina sin responder: en rojo fallaban los 32 y quedaban 330 procesos huérfanos, y en verde pasan sin dejar navegadores ni perfiles.

**Verificación directa**: `node scripts/check.js` (4177 tests pasando, 0 fallos y 5 omitidos).

## [2.158.0] - 2026-10-27

### Added
- **`ospec snapshot --schema-version 2`: el snapshot de avance v2, con tramos y textos para el cliente** (E5.11). El v1 solo dice qué fases hay y en qué estado están. Un proyecto que enseña su avance a un cliente tenía que escribir el resto a mano. El v2 lleva las fases del v1, con el mismo estado y orden, y además:
  - Los tramos del roadmap: sus encabezados `##` con tablas de fases. Cada uno toma el id del `<ID>.` de su encabezado o, si no lo lleva, un id derivado de su título.
  - Los textos de un fichero de avance opcional, `docs/progress.md` u otro con `--progress <ruta>`. Va en Markdown, en el idioma del proyecto y con palabras clave fijas en inglés. Da el título y el resumen de cada tramo, y de cada fase el título, el nombre corto, las fechas, la descripción, las tareas con un id estable, los resultados y la versión de prueba. También da las peticiones al cliente.
  - El esquema es `schemas/progress-snapshot/v2.schema.json`, con un fixture válido y uno inválido, y REQ-idd-026 lo especifica. Sin la opción sale el v1 de siempre, byte a byte igual.
- **Un fichero de avance fuera de formato no se publica.** Se rechaza con código 1, `progress-invalid`, el fichero y la línea del primer problema si:
  - nombra una fase o un tramo que el roadmap no tiene;
  - pone una fase bajo el `##` de otro tramo;
  - deja sin marcar una tarea de una fase `done`;
  - tiene un texto, una lista, una fecha o una URL fuera de formato.

  Un `--progress` que no existe da `progress-missing`. No se recorta nada y no se escribe nada.

### Changed
- **Documentación:** `docs/README.md` explica el v2 y el fichero de avance, con un ejemplo. También explica cómo publicarlo desde la rama de integración y que, para que una fase salga en curso, su cambio se abre en esa rama.
- **Roadmap:** E5.11 queda hecho y sigue E4.10 `greenfield-foundation-hint`, el último del bloque A.

Hecho con IDD (`idd/archive/2026-10-26-progress-snapshot-v2/`). Un test de compatibilidad fija que el v1 no cambia aunque el roadmap tenga tramos o exista un fichero de avance.

**Verificación directa**: `node scripts/check.js` (4175 tests pasando, 0 fallos y 5 omitidos).

## [2.157.1] - 2026-10-26

### Fixed
- **El test del heartbeat del lock deja de fallar en Windows** (E1.30). Tras el merge de v2.157.0 falló en `main` (run 40403581014, `windows-latest 1/2`) y bloqueó Publish Marketplace hasta relanzar el job: con 150 ms de caducidad y un heartbeat cada 30 ms, una pausa de unos 120 ms del runner bastaba para que otro proceso reclamara el lock. El test de `scripts/lib/ospec-state.test.js` y su gemelo de Go (`internal/store/lock_test.go`) pasan a 1000 ms de caducidad, heartbeat de 50 ms y 1500 ms de trabajo del dueño.
  - El test JS añade una pausa deliberada de 250 ms del bucle de eventos, que con los márgenes anteriores falla siempre; sin heartbeat los dos tests siguen fallando. Las constantes de producción (5000 y 1000 ms) no cambian.

### Changed
- **Roadmap:** E1.30 anota el flake de `main` con su run y sigue abierto.

Hecho con IDD (`idd/archive/2026-10-26-lock-heartbeat-test-margin/`): la reproducción falló antes del cambio por la pausa y pasa después.

**Verificación directa**: `node scripts/check.js` (4160 tests pasando, 0 fallos y 5 omitidos). Gate de Go: `gofmt -l cmd internal` vacío, `go vet ./...` y `go test ./...` en verde.

## [2.157.0] - 2026-10-26

### Added
- **`record intent` devuelve la consulta de memoria del cambio** (E1.47, B8). Cada intención resuelta, también repetida, con el kind subido o al resolver una ambigua, trae `memory_query`, en JSON y como `memory query: …` en texto: los `ADR-<NNNN>` y componentes de las rutas que el cambio ya nombra (plan, diff y cites de una feature) y después las palabras de `--request`, o de `--summary` sin él, en minúsculas, sin repetir, de 4 o más caracteres y sin palabras vacías en inglés y español, como máximo 12 términos.
  - Es una pista que no bloquea nada y no se guarda en `state.yaml`; el CLI sigue sin leer la memoria (ADR 0006).

### Fixed
- **`ospec close` en texto nombra el tema de cada registro de conocimiento** (E1.47, B8). En vez de «N knowledge record(s) … (see --json)», lista `- <topic> | <title>` de cada uno bajo una cabecera con `ospec close --change <id> --json`, que da su resumen y su procedencia. El JSON no cambia.
- **La memoria se consulta cuando todavía sirve.** La regla 2 de la skill `idd` y `references/memory-loop.md` la consultan tras `record intent`, con su `memory_query` y cualquiera de sus términos, y antes de preguntar los hechos abiertos; una decisión previa confirmada en disco da contexto o la respuesta recomendada, nunca la respuesta. Mientras un cambio IDD está abierto, los records de `close` sustituyen al guardado genérico.
- REQ-idd-024 y REQ-session-memory-011 lo especifican.

### Changed
- **Roadmap:** E1.47 queda hecho y sigue E4.10 `greenfield-foundation-hint`, el último del bloque A.

Hecho con IDD (`idd/archive/2026-10-26-memory-loop-visible/`): los tests de reproducción fallaron antes del cambio y pasan después, y un test de compatibilidad fija que `state.yaml` no guarda la consulta y que los estados existentes se leen igual.

**Verificación directa**: `node scripts/check.js` (4160 tests pasando, 0 fallos y 5 omitidos).

## [2.156.0] - 2026-10-26

### Added
- **`ospec doctor --repair` aparta un estado IDD ilegible** (E1.46). Sin el flag, `doctor` sigue sin escribir nada y su acción para un estado ilegible nombra `--repair`. Con él, renombra `idd/<id>/state.yaml` a `state.yaml.corrupt-<hora UTC>`, con un sufijo `-<n>` en vez de pisar una copia anterior, solo si es un fichero regular en un directorio real fuera de `idd/archive/` y `doctor` lo da por error (JSON ilegible, esquema inválido o un `change` distinto).
  - El cambio se reanuda desde su `state.yaml.bak`, que leerlo restaura, o con `ospec record intent` y el mismo id; `change.md` se conserva y `doctor` no toca git.

### Fixed
- **El estado en disco sobrevive a un corte** (E1.46). `writeFileAtomic` (JS) y `store.WriteFileAtomic` (Go) escriben en un temporal propio `<fichero>.<escritor>.tmp`, hacen fsync del fichero, lo renombran y hacen fsync del directorio, salvo en Windows o donde el sistema de ficheros no lo admite. Un fsync fallido deja el fichero como estaba. Antes de escribir borran los temporales de su fichero con más de 5 s, también el `.tmp` fijo de versiones anteriores; uno más joven es de un escritor vivo y se queda.
- **Dos procesos que escriben a la vez no pierden nada.** El lock guarda el token `pid:nonce` de su dueño, que refresca su mtime cada segundo y solo lo borra si sigue siendo suyo. El estado IDD y SDD y los costes de fase comprueban el token antes de escribir y fallan con `lock-lost` sin escribir; el CLI dice cómo salir. Un lock vacío de una versión anterior se sigue reclamando a los 5 s.
- **El guard de PreToolUse deniega también copiar, anexar, guardar y subir** el estado de un cambio, su archivo y los recibos de review (residuo de E1.43). Un nombre de herramienta con `copy`, `append`, `save` o `upload` cuenta como escritura, y en una copia cuentan el origen y el destino.
- **La spec ya no presenta `close` como garantía del archivo y los recibos.** REQ-hooks-029, `docs/harness-runtime.md` y `docs/target-capabilities.md` dicen que `close` solo revalida el estado de un cambio abierto; para `idd/archive/**` y `.ospec/review-receipts/**` el único control es el hook previo.
- REQ-idd-011, REQ-idd-019, REQ-idd-027 (nuevo) y REQ-hooks-029 lo especifican.

### Changed
- El roadmap anota en E1.30 el flake de Windows PowerShell 5.1 en codex-hook-shell de la PR #436 y que el plazo de 0 flakes hasta el 2026-10-29 queda fallido: E1.28 no entra ese día y E1.30 sigue abierto (e1-30-flake-pr-436)
- **Roadmap:** E1.46 queda hecho y sigue E1.47 `memory-loop-visible`, el siguiente del bloque A.
- **Roadmap:** E1.54 `lock-reclaim-rename` anota el residuo de E1.46: dos procesos que reclaman a la vez un lock caducado pueden creerse dueños los dos. Se arreglará reclamando por rename atómico y devolviendo con `link` un lock fresco cogido por error; prioridad baja, fuera del orden ▶ (`e1-54-lock-reclaim-note`).

Hecho con IDD (`idd/archive/2026-10-26-state-durability/` y `idd/archive/2026-10-26-e1-54-lock-reclaim-note/`): los tests de reproducción fallaron antes del cambio y pasan después, un test de compatibilidad fija que los locks y temporales de una versión anterior se siguen recuperando, y la trust review salió sin hallazgos.

**Verificación directa**: `node scripts/check.js` (4155 tests pasando, 0 fallos y 5 omitidos).

## [2.155.0] - 2026-10-26

### Added
- **El CLI se invoca con una sola palabra** (E1.45, B5 de la auditoría del 2026-10-25). `bin/ospec` (sh, con bit de ejecución) y `bin/ospec.cmd` ejecutan el `scripts/ospec.js` de al lado con los mismos argumentos, desde cualquier directorio y también desde una ruta con espacios. Viajan en los 7 builds, y cada instalador los copia junto al runtime.
  - Las skills `idd` y `foundation` definen `ospec` como ese shim: `${CLAUDE_SKILL_DIR}/../../bin/ospec` en Claude, y en el resto la ruta que renderiza el instalador, `bin/ospec.cmd` en Windows (y en una raíz WSL de Antigravity) y `bin/ospec` en los demás sistemas, entre comillas solo si tiene espacios.
  - Un test ejecuta esa palabra en bash, zsh, fish, PowerShell y cmd, en zsh y fish también guardada en una variable, y salta con su nombre el shell que no esté instalado.
- **Cada `next_step` lleva su `command` literal**, con solo los `<marcadores>` que el CLI no puede saber. Tras un rojo de `repro-test`, `tdd-red-green` o `migration-compat-and-test`, repite el comando de ese run en lugar de `"<test>"`, citado para bash, zsh y fish. `none` lleva `null`, `choose-change` una lista `commands`, y la salida en texto lo imprime en una línea `run:`.
- **Cada rechazo dice cómo salir.** Un rechazo sin `how` propio toma el de su código en `scripts/lib/idd-refusals.js`, con la id del cambio de `--change`. Los seis códigos que solo alcanza un defecto del CLI están marcados `byDesign`, y un test recorre los 84 códigos del CLI sin baseline.

### Fixed
- **El protocolo IDD ya no define `ospec` como `node "<ruta>"`.** Guardado en una variable, zsh no lo ejecutaba (exit 127 en las 18 ejecuciones de `idd-7`), y el agente acababa leyendo el código del CLI.
- **Un error de uso imprime solo las líneas de su subcomando**, o la lista de comandos si el subcomando no existe, en lugar del uso entero. Con `--json` van en `error.how`.
- **`ospec doctor` da `error` en `runtime`** si falta el shim o no tiene bit de ejecución, y `codex-repo` reconoce tanto el protocolo nuevo como el anterior.
  - Su test acepta la ruta del shim con cualquiera de los dos separadores: en Windows la causa la nombra con `\` (`doctor-shim-windows-paths`).
- REQ-idd-011 y 019, REQ-generator-024 y REQ-install-035 y 041 lo especifican.

### Changed
- **Roadmap:** E1.45 queda hecho y sigue E1.46 `state-durability`, el siguiente del bloque A.

Hecho con IDD (`idd/archive/2026-10-26-cli-one-word-invocation/` y `idd/archive/2026-10-26-doctor-shim-windows-paths/`): los tests de reproducción fallaron antes del cambio y pasan después, y un test de compatibilidad fija que una instalación anterior sigue funcionando.

**Verificación directa**: `node scripts/check.js` (4144 tests pasando, 0 fallos y 5 omitidos).

## [2.154.1] - 2026-10-26

### Fixed
- **La configuración tampoco baja la ceremonia** (E1.53, seguimiento de E1.44). Desde E1.44, `check` solo contrastaba con la base del cambio los `checks` de `idd/config.yaml`. Bastaba un `impact.exclude` sobre las rutas de auth, `strict_tdd: false` o `contracts.defaults: false` para que dejaran de derivarse obligaciones, sin que nadie lo aprobara.
  - `checks-changed` contrasta también los ajustes de ceremonia: `strict_tdd` con el valor que deja el perfil `team`, e `impact` y `contracts`, cuyas listas cuentan como conjuntos (reordenarlas no pregunta). Cualquier diferencia pide la respuesta del usuario, también la que solo sube la ceremonia, y cada entrada guarda la `config` que aprueba. Una entrada anterior aprueba la de la base, así que los estados guardados siguen valiendo. Siguen seis gates.
  - `close` rechaza un `contract-spec-and-test` que un `check --base` más antiguo infló, como ya hacía con `boundary-tests`.
  - `boundary-tests` y `untested-product` solo cuentan código añadido a un test con extensión de código: ni una línea de comentario ni un fixture o un golden.
  - `classifyPath` reconoce como código C y C++, Objective-C, Swift, Scala, Groovy, Dart, Lua, Elixir, Erlang, Clojure, Haskell, OCaml, F#, VB, Perl, R, Zig, shell, PowerShell y batch. El código bajo un `docs/` anidado es producto, y el `docs/` raíz sigue siendo documentación.
  - El diff se lee con los prefijos `a/` y `b/`, como texto y sin textconv: `diff.mnemonicPrefix`, `diff.noprefix`, `diff.srcPrefix` y los atributos `-diff`, `binary` o `diff=` ya no ocultan líneas al contraste del kind, a los tests ni a las señales por contenido. Un binario real no aporta ninguna.
  - Subir el kind a `feature` vuelve a abrir `open-facts` aunque repita una pregunta ya respondida, y no reescribe `intent.request`, de donde salen las citas `--quote`.
  - REQ-idd-003, 008, 009, 011, 012 y 014 lo especifican, y REQ-idd-014 deja de nombrar el límite que dejó E1.44.

### Changed
- **Roadmap:** E1.53 queda hecho y sigue E1.45 `cli-one-word-invocation`, el siguiente del bloque A.

Hecho con IDD (`idd/archive/2026-10-26-config-only-rises/`): los tests de reproducción fallaron antes del cambio y pasan después, y un test fija que los estados anteriores siguen valiendo.

**Verificación directa**: `node scripts/check.js` (4123 tests pasando, 0 fallos y 3 omitidos).

## [2.154.0] - 2026-10-26

### Added
- **`ospec snapshot`: el snapshot de avance de un proyecto, bajo demanda** (E5.10). Un proyecto que quería publicar su avance fuera del repositorio, por ejemplo desde su CI, tenía que escribirlo a mano a partir de su roadmap y sus cambios.
  - `ospec snapshot [--roadmap <ruta>] [--out <fichero>]` lee `docs/roadmap.md`, u otro roadmap. Cada fila de una tabla cuya primera celda es `<ID>. <título>` es una fase, en el orden del fichero. El id va en minúsculas, y el título pierde el Markdown en línea, colapsa los espacios y va en NFC.
  - El estado sale de los nombres de directorio de los cambios IDD y SDD, sin leer ningún estado. Un cambio es de la fase si su id es el de la fase sin puntos o empieza por él seguido de guion (`p1b1-revocacion` para `P1b.1`), y gana la clave más larga. Un cambio activo da `in-progress`, uno archivado `done` y ninguno `pending`.
  - El snapshot v1 lleva solo `schemaVersion: 1` y las fases con `id`, `title` y `status`. Se valida contra `schemas/progress-snapshot/v1.schema.json` y las reglas que el esquema no expresa (ids únicos, títulos limpios, 100 fases y 64 KiB) antes de emitirse. Sin `--out` sale solo en stdout; con `--out` se escribe entero.
  - Un roadmap ausente (`roadmap-missing`), sin fases (`roadmap-unrecognized`) o con una fila, un id o un título inválidos (`roadmap-invalid`, con el fichero y la línea) sale con código 1 y sin escribir nada.
  - Solo corre bajo demanda: ningún paso de IDD o SDD, hook, check, gate ni el doctor lo ejecuta, y publicarlo es cosa del proyecto. REQ-idd-026 lo especifica y REQ-idd-001 nombra la excepción de listar los dos árboles. Vale en los 7 targets por el CLI común.
  - `.gitattributes` fija `schemas/progress-snapshot/` a LF: en un checkout de Windows con `core.autocrlf`, el fixture válido pasaba a CRLF y su test, que lo compara byte a byte con la salida de la orden, fallaba (`snapshot-fixtures-lf`).
- **ADR 0012:** enmienda el ADR 0009. Un documento que ospec exporta con un formato cerrado declara solo su versión, y su nombre es el `$id` de su esquema.

### Changed
- **Roadmap:** entra E5.10 `progress-snapshot`, que el usuario pidió por delante de E1.53, y queda hecho; sigue E1.53 `config-only-rises`.

Hecho con IDD (`idd/archive/2026-10-26-progress-snapshot/` y `idd/archive/2026-10-26-snapshot-fixtures-lf/`).

**Verificación directa**: `node scripts/check.js` (4113 tests pasando, 0 fallos y 3 omitidos).

## [2.153.3] - 2026-10-26

### Fixed
- **Lo que declara el modelo ya no baja la ceremonia** (E1.44, B3, B6, B7 y B9 de la auditoría del 2026-10-25). El modelo podía cerrar una feature sin test nuevo, citar `package.json` como hecho resuelto, cambiar los checks por un comando trivial o declarar `docs` o `refactor` un cambio de producto o de contrato, y nada lo contrastaba.
  - `boundary-tests` exige un test al que el diff añade una línea no en blanco. La suite que ya pasaba, un test borrado o uno vaciado no cuentan, y `untested-product` usa la misma regla. `close` relee esos tests contra la base del cambio, así que un `check --base` más antiguo no los infla.
  - Una cita de `open-facts` nunca cae en un manifiesto ni en un lockfile, y se juzga por el fichero real que alcanza: ni `./`, ni una barra final, ni un symlink lo esconden. Fuera de la documentación, `check` y `close` exigen que su fichero esté en el plan o en el diff (`cite-outside-plan`).
  - Gate nuevo `checks-changed`, con lo que IDD pasa a seis. Cuando los `checks` de `idd/config.yaml` difieren de los de la base del cambio, también en la primera configuración, `check` pide la respuesta del usuario, con una entrada por juego de checks. `close` rechaza los checks que ninguna respuesta aprueba.
  - `check` y `close` rechazan con `kind-mismatch` un `docs` que toca código de producto y un `refactor` que quita una línea de un documento de contrato o de documentación que declara un contrato. `record intent` deja volver a registrar la intención del mismo cambio solo con un kind mayor.
  - El diff lee también las líneas quitadas, y una línea `---` o `+++` dentro de un hunk ya no se toma por cabecera.
  - REQ-idd-003, 008, 009, 011, 012, 014 y 018 lo especifican. Vale en los 7 targets: el catálogo de Go se regenera y la fixture `s-checks-changed` fija la misma reanudación en los dos motores.
  - Límite escrito en REQ-idd-014: `strict_tdd`, `impact` y `contracts` de `idd/config.yaml` aún no se contrastan con la base.

### Changed
- **Roadmap:** E1.44 queda hecho y sigue E1.53 `config-only-rises`, que el usuario puso justo detrás. Recoge el resto de `idd/config.yaml` frente a la base y los residuos de las cuatro trust reviews: `check --base` en `contract-spec-and-test`, las extensiones de producto de `classifyPath`, los ajustes de git que vacían el diff, un test de solo comentarios y la subida a feature con preguntas ya respondidas.

Hecho con IDD (`idd/archive/2026-10-26-ceremony-only-rises/`), con cuatro trust reviews aprobadas (la cuarta, autorizada por el usuario).

**Verificación directa**: `node scripts/check.js` (4099 tests pasando, 0 fallos y 3 omitidos) y la puerta Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`).

## [2.153.2] - 2026-10-26

### Fixed
- **`ospec close` revalida el estado que solo escribe el CLI** (E1.43, B2 de la auditoría del 2026-10-25). Un `state.yaml` editado a mano con `checks-pass: withdrawn` se archivaba, aunque el CLI rechaza ese mismo withdraw, y ningún hook impedía escribir el estado.
  - `close` rechaza una obligación `withdrawn` o ausente que una señal activa deriva, y `ospec check` la reabre como `pending`.
  - `close` vuelve a derivar las señales del diff como `check` y rechaza la señal, el gate o la referencia de arquitectura que el estado no tiene.
  - La evidencia ligada al árbol (`checks-pass`, `boundary-tests`, contrato, migración e impacto con fitness) debe nombrar el árbol que se cierra, o `close` responde `evidence-stale`.
  - Un cambio marcado `closed` sin archivar solo se archiva sin nada pendiente. `closed_at` debe ser ISO 8601 UTC, también en `archiveChange`, porque nombra el archivo. `close` marca cerrado el mismo estado que validó, o responde `state-changed` antes de tocar el changelog.
  - REQ-idd-003, REQ-idd-006 y REQ-idd-009 lo especifican. Vale en los 7 targets.
- **PreToolUse deniega escribir el estado del CLI** (REQ-hooks-029). El hook JS y el binario Go deniegan, en cualquier modo de permisos y sin interruptor, una herramienta de escritura sobre `idd/<cambio>/state.yaml` (con su `.tmp` y su `.bak`), `idd/archive/` o `.ospec/review-receipts/`. Las lecturas y el shell pasan.
  - Actúa donde el host manda la edición a su PreToolUse. [target-capabilities](docs/target-capabilities.md) dice por target si ese hook corre: hoy VS Code y GitHub Copilot no lo corren. En Cursor, la garantía es la revalidación de `close` (`CLI_OWNED_STATE_GUARD` en `scripts/configure/validate-cursor.js`).
  - Dos fixtures de paridad fijan la misma respuesta en los dos motores, y un test del launcher la prueba con el payload de cada host.

### Changed
- **Roadmap:** E1.43 queda hecho y sigue E1.44 `ceremony-only-rises`. E1.46 `state-durability` suma dos residuos de la cuarta trust review: las herramientas MCP de copia o anexado, y la redacción de REQ-hooks-029 sobre el archivo y los recibos.

Hecho con IDD (`idd/archive/2026-10-26-close-revalidates-state/`), con cuatro trust reviews aprobadas.

**Verificación directa**: `node scripts/check.js` (4077 tests pasando, 0 fallos y 3 omitidos) y la puerta Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`).

## [2.153.1] - 2026-10-25

### Fixed
- **Los hooks Go dan el mismo paso que `ospec next`** (E1.42, B1 de la auditoría del 2026-10-25). El catálogo IDD de `internal/iddsession` estaba escrito a mano y no conocía la señal `untested-product`, la obligación `boundary-tests` ni el gate `review-limit`. Stop y PreCompact descartaban entonces el cambio entero y escribían «sin cambio activo», mientras el respaldo JS daba el paso correcto. Para `adr-impact-declaration` daban además un `how` genérico.
  - `scripts/lib/idd-catalog.js` emite el catálogo del CLI (señales, obligaciones, evidencias, gates, orden de trabajo, `how` y estados) a `internal/iddsession/catalog.json`, y Go lo embebe, como ya hacía con `internal/rules/rules.json`. Go deja de mantener listas propias.
  - Cada `how` va como plantilla con `{change}`, que Go sustituye por el id.
  - `idd-catalog.test.js` falla mientras el JSON esté desfasado: tocar el catálogo en JS exige regenerarlo con `node scripts/lib/idd-catalog.js --write`.
  - El golden `steps` de `internal/testdata/idd-session/` suma tres casos (`s-boundary`, `s-limit` y `s-adr`) que fijan los mismos bytes en los dos motores.
  - Vale en los 7 targets: el binario Go lo usan los seis con hooks de comando, y OpenCode llega a él por el launcher.
  - `.gitattributes` fija `catalog.json` a LF, como los goldens de `idd-session`: en un checkout de Windows con `core.autocrlf` pasaba a CRLF y el test lo daba por desfasado (`catalog-json-lf`).

### Changed
- **Roadmap:** E1.42 queda hecho y sigue E1.43 `close-revalidates-state`. [`docs/harness-go-js-parity.md`](docs/harness-go-js-parity.md) explica cómo regenerar el catálogo.

Hecho con IDD (`idd/archive/2026-10-25-idd-catalog-single-source/` y `idd/archive/2026-10-25-catalog-json-lf/`).

**Verificación directa**: `node scripts/check.js` (4060 tests pasando, 0 fallos y 3 omitidos) y la puerta Go (`gofmt -l cmd internal`, `go vet ./...` y `go test ./...`).

## [2.153.0] - 2026-10-25

### Added
- **El flujo IDD deja la entrada del cambio en el changelog y propone la release** (E3.9). Hasta ahora nada del flujo creaba el changelog ni proponía una versión. `idd/config.yaml` admite dos claves nuevas en `delivery`:
  - `changelog`: la ruta del changelog, relativa y dentro del proyecto, o `none`. Una ruta absoluta o con `..` se rechaza con `config-invalid`.
  - `release`: `per-change` (una release tras cada cambio), `batched` (las entradas se acumulan y la release se propone cuando la pides) o `none`.
  - El perfil las recomienda con sus motivos: `solo` da `CHANGELOG.md` y `per-change`, y `small` y `multi-team`, `CHANGELOG.md` y `batched`. Sin perfil se recomiendan `CHANGELOG.md` y `per-change`.
  - A diferencia del branching, el perfil no basta: `close` escribe un fichero del proyecto, así que solo actúa con las claves declaradas. Mientras falten, `ospec next` sugiere `changelog-undeclared` y `release-undeclared` sin bloquear, y `close` no escribe nada.
  - Declarado el changelog, `ospec close` escribe la entrada bajo `## [Unreleased]`, en la sección de su tipo (`feature` → `Added`, `bug` → `Fixed`, `refactor` y `docs` → `Changed`), como `- <resumen> (<change-id>)`. Lo hace una sola vez, conserva los finales de línea y crea el fichero, la cabecera o la sección si faltan. Valida antes de escribir: un `close` rechazado deja el changelog como estaba.
  - Con `per-change`, `close` devuelve la release propuesta: la última versión subida un minor si hay `Added` y si no un patch, nunca un major; el tag `v<versión>`; y las notas de `[Unreleased]`. El CLI no toca versiones ni tags: el agente la propone y la hace solo con tu OK.
  - `ospec team` muestra las tres claves de `delivery` con su origen, sus motivos y sus reglas. SDD no las lee (ADR 0011).
  - REQ-idd-025 lo especifica, y REQ-idd-013, REQ-idd-017 y REQ-idd-023 se actualizan.

### Changed
- **Este repositorio declara `changelog: CHANGELOG.md` y `release: per-change`.** Esta entrada empezó como la línea que escribió `ospec close`. [`AGENTS.md`](AGENTS.md) lo recoge: la línea va con el archivo IDD, y el commit de release la mueve bajo la versión y la amplía.
- **Roadmap:** E3.9 queda hecho y sigue el bloque A.

Hecho con IDD (`idd/archive/2026-10-25-delivery-release-changelog/`).

**Verificación directa**: `node scripts/check.js` (4058 tests pasando, 0 fallos y 3 omitidos).

## [2.152.0] - 2026-10-25

### Added
- **El harness recomienda cómo llevar ramas y PRs, y explica por qué** (E3.8). El perfil de equipo solo decidía si una PR grande se trocea (`delivery_strategy`). Ahora `idd/config.yaml` admite `delivery.branching`:
  - `serial`: una sola PR en vuelo. La rama siguiente se crea cuando la anterior está fusionada, y con su release si el proyecto saca una por change.
  - `parallel`: varias ramas a la vez. Cada una integra la rama por defecto antes de su merge y edita la versión y el changelog al final.
  - Si se declara, `delivery.branching` gana al perfil: `solo` recomienda `serial`, y `small` y `multi-team`, `parallel`. Sin ninguno de los dos se recomienda `serial`, que no puede generar conflictos. Otra clave o valor se rechaza con `config-invalid`.
  - `ospec team` muestra el valor con su origen, sus motivos y sus reglas. `ospec next` lo devuelve en `delivery` al empezar (`declare-plan`) y al cerrar el cambio. Si nada lo declara, añade la sugerencia `branching-undeclared` sin bloquear: el agente propone el valor y lo escribe solo con tu aprobación.
  - Es solo guía: el CLI no lee git ni las PRs. SDD no lee `delivery` (ADR 0011).
  - REQ-idd-013 y REQ-idd-023 lo especifican, con dos escenarios nuevos.

### Changed
- **`branch-pr` ya no pide rebasar ramas ya subidas.** Pedía «rebase feature branches regularly», pero rebasar una rama subida exige force-push, y los hooks lo deniegan. Ahora una rama solo se rebasa si no se ha subido; una vez subida, se integra la rama por defecto con `git merge`. La sección también remite al branching del CLI (§6a.2 de la spec de skills).
- **Orden de entrega de este repositorio** ([`AGENTS.md`](AGENTS.md)). Casi todas las PRs tocan el CHANGELOG, los cuatro manifiestos y el roadmap, así que hay una sola PR en vuelo (`delivery.branching: serial`):
  - estado limpio antes de crear la rama;
  - commits por unidad, con el de release al final;
  - merge commit con `--delete-branch`;
  - release justo después del merge;
  - la rama `release` no se toca.
- **Roadmap:** E3.8 queda hecho, y entra E3.9 `delivery-release-changelog` (changelog y releases en el flujo IDD) por delante del bloque A.

Hecho con IDD (`idd/archive/2026-10-25-delivery-branching/` e `idd/archive/2026-10-25-delivery-order/`).

**Verificación directa**: `node scripts/check.js` (4048 tests pasando, 0 fallos y 3 omitidos).

## [2.151.1] - 2026-10-25

### Changed
- **Auditoría del harness frente a gentle-ai y orden nuevo del roadmap** ([`docs/analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md`](docs/analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md)). Compara solo el harness: flujo, estado, verificación, review, coste de contexto, memoria, conocimiento y guards. Lo hace con ospec 2.151.0 frente a gentle-ai 4.2.0 y `main`, leyendo el código y las transcripciones del banco.
  - **Media sin ponderar de 13 dimensiones:** 4,8 gentle-ai y 5,8 ospec. Los defectos se escapan menos en ospec gracias a `open-facts` y a la evidencia que ejecuta el CLI, porque en el banco no corrió ninguna review. gentle-ai gasta menos porque casi nada de lo que exige se comprueba por código: ODD son 87 KB de prosa que se cargan siempre.
  - **El banco de Claude contaba dos veces los tokens de IDD.** Con `--resume`, `result.modelUsage` acumula la sesión anterior. El ratio real frente a gentle-ai es de 1,85× y no de 2,34× (1,55× en dólares). En agy, 2,63×.
  - **Nueve defectos verificados en ospec (B1–B9).** Por ejemplo: el catálogo Go de IDD está desfasado y descarta el estado; `close` no revalida un `state.yaml` editado a mano; `boundary-tests` se cumple con tests que ya existían; y la invocación del CLI falla en zsh en las 18 ejecuciones de `idd-7`.
- **Roadmap: 17 ítems nuevos y un orden en cuatro bloques**, un change por sesión ([`docs/roadmaps/harness-evolution.md`](docs/roadmaps/harness-evolution.md)):
  - **A, corrección:** E1.42–E1.47 y E4.10.
  - **B, economía:** E4.15, E4.16 y E4.3.
  - **E4.17:** escenarios nuevos congelados sin correr. Es una excepción a «banco después», por decisión del usuario.
  - **C, ventaja en defectos:** E1.48–E1.52 y E3.7.
  - **D, banco:** E4.14 con el doble conteo, la corrida de E4.6, E4.4, E4.13 y E4.11.
  - **Todo funciona en los 7 targets.** La garantía vive en el CLI, que todos invocan igual. Los hooks solo refuerzan, con una degradación visible donde falta el evento, y ningún ítem se cierra sin los siete builds validados.
  - **Fila nueva en la tabla de objetivos:** tokens por ejecución frente a gentle-ai, con objetivo ≤ 1×.

Hecho con IDD (`idd/archive/2026-10-25-roadmap-audit-gentle-ai/`).

**Verificación directa**: `node scripts/check.js` (4044 tests pasando, 0 fallos y 3 omitidos).

## [2.151.0] - 2026-10-25

### Changed
- **ospec deja de elegir modelos por ti: cada tier usa el modelo que asignas** (E4.12). `models.yaml` fijaba un nombre de modelo por tier y host que caducaba, y había commits solo para actualizarlos. Ahora conserva la política agente → tier, los alias de Claude (`opus`, `sonnet`, `haiku`) y el effort de Codex por tier. El catálogo de modelos y la política del instalador desaparecen.
  - Asigna un modelo a cada tier por host con `--model <tier>=<modelo>` en cualquier instalador (por ejemplo, `npm run setup:codex -- --model premium=<modelo>`) o en `npm run setup:tui`. El modelo es texto libre, tal como lo nombra el host, y `--model <tier>=` lo quita.
  - La asignación se guarda en `~/.config/ospec/models.yaml` (`$XDG_CONFIG_HOME` si existe, `%APPDATA%\ospec\models.yaml` en Windows) y sirve para todos tus proyectos. En Claude, `--model` sustituye el alias del tier (`fable` incluido).
  - Un tier sin modelo hereda el de la sesión: el agente no lleva `model` (en Codex, tampoco effort ni verbosity). Cursor también hereda; su validador ya no exige `model`, que en Cursor es opcional.
  - **Al reinstalar, tus agentes de Codex, OpenCode, Cursor, VS Code y GitHub Copilot pasan a heredar el modelo de la sesión** hasta que asignes uno: los nombres que fijaba ospec no se migran. El resumen del instalador muestra la fila «Modelos» y dice qué tiers asignar.
  - Si el fichero no se puede leer o nombra un host o un tier desconocido, el instalador avisa, lo ignora y no lo sobrescribe. `--dry-run` no guarda nada. Antigravity hereda siempre y rechaza `--model`.
  - Un build normal (`npm run build:*`, `dist/`, la CI y el marketplace publicado) nunca lee tu asignación.
- **El TUI del instalador pide un modelo por tier.** El protocolo con el adaptador pasa a la versión 3: tras elegir el destino, un campo de texto por tier (`premium`, `default`, `cheap`) muestra los agentes que sirve, tu modelo actual y lo que hace un tier vacío. Install lo guarda como `--model`. Desaparecen los presets, la búsqueda en el catálogo y los controles por modelo.

Hecho con IDD (`idd/archive/2026-10-25-user-model-map/`).

**Verificación directa**: `node scripts/check.js` (4044 tests pasando, 0 fallos y 3 omitidos), `go vet ./...` y `go test ./...`. `scripts/configure/user-model-map.test.js` comprueba por host que una generación nueva no escribe ningún modelo que no hayas elegido (Claude, solo alias) y que el validador de Cursor acepta los agentes que heredan.

## [2.150.9] - 2026-10-25

### Fixed
- **Los motores JS y Go de las reglas de seguridad deciden lo mismo con caracteres no ASCII** (E1.41, seguimiento de E1.39). El binario Go compilaba las 19 reglas DENY/ASK con regexp2 sin opciones, donde `\w`, `\d`, `\s` y `\b` son Unicode y `IgnoreCase` pliega la K Kelvin y la `İ` sobre `k` e `i`; el hook JS las lee en ASCII. La misma orden podía decidirse distinto en cada motor: Go denegaba `runas /user:CORP\Zoë "format D:"` y JS la dejaba pasar, y JS denegaba `ärm -rf /` y Go la dejaba pasar. Ahora Go compila con `regexp2.ECMAScript` y evalúa sobre una vista en la que cada carácter no ASCII que no sea espacio de JS pasa a U+FFFD, porque `ECMAScript` sola dejaba `\b` Unicode y el plegado. Ningún patrón distingue dos caracteres no ASCII entre sí, y un test lo exige, así que la decisión coincide con cualquier entrada. La regla de disco reconoce nombres con letras no ASCII (`/user:CORP\Zoë`, `Zoë=1`, `$vär=`) y los deniega en los dos motores. Las órdenes escritas con `İ`, la K Kelvin o dígitos no ASCII en lugar de sus equivalentes ASCII ya no se deniegan en Go, igual que en JS.

Hecho con IDD (`idd/archive/2026-10-24-rules-engine-unicode-parity/`).

**Verificación directa**: `node scripts/check.js` (4022 tests pasando, 0 fallos y 3 omitidos), `go vet ./...` y `go test ./...`. Un corpus compartido de 37 órdenes (`internal/rules/testdata/unicode-corpus.json`) falló en Go antes del cambio y pasa en las dos suites después. Una comparación aleatoria de 40 000 órdenes dio 0 diferencias de decisión y de motivo entre JS y Go.

## [2.150.8] - 2026-10-25

### Fixed
- **Una señal del diff que el diff ya no deriva se puede retirar** (E1.40, #418, seguimiento de E1.38). Una señal registrada con `source: diff` quedaba sin salida cuando el diff dejaba de derivarla: `retract` la rechazaba por venir del diff, `retract --answer` porque el diff ya no la veía y `withdraw` mientras seguía activa. Ahora `ospec record retract --reason` la retira como a una señal declarada en cuanto el diff contra la base no la deriva, y su obligación queda `withdrawn`. Mientras el diff la deriva se sigue rechazando con `signal-confirmed-by-diff`. El contrato del estado acepta esas retiradas con `source: diff`, y REQ-idd-006 gana su escenario.

Hecho con IDD (`idd/archive/2026-10-24-diff-signal-retract-dead-end/`).

**Verificación directa**: `node scripts/check.js` (4020 tests pasando, 0 fallos y 3 omitidos). Los tests de reproducción de #418, con `persistent-data` y con `public-contract`, fallaron antes del cambio y pasan después.

## [2.150.7] - 2026-10-24

### Fixed
- **La regla de disco deniega sus formas residuales** (E1.39, seguimiento de E1.35). Se deniegan `runas` con un usuario de dominio, de dirección o con variable (`/user:CORP\admin`, `/user:a@b`, `/user:%USERDOMAIN%\a`) y la comilla doble de cmd tras un espacio (`cmd /c ""C:\…\format.com" D:"`), también delante de un envoltorio con ruta. La comilla doble pegada al token anterior queda como límite del contrato.
- **La regla de disco ya no es cuadrática con `/format.com` ni con `@(-ArgumentList` repetidos**: con 64 KB tardaban 2,8 s y 1,5 s en Go. Ningún flag de barra deletrea un envoltorio ni `format`, y una cadena cruza como mucho un `-ArgumentList @(`. Al cuadruplicar la entrada, el tiempo se multiplica como mucho por 4,1 en los dos motores.
- La diferencia de `\w`, `\d` y `\b` entre JS (ASCII) y Go regexp2 (Unicode) queda como límite del contrato y entra en el roadmap como E1.41 `rules-engine-unicode-parity`.

Hecho con IDD (`idd/archive/2026-10-24-disk-rule-residual-forms/`).

**Verificación directa**: `node scripts/check.js` (4018 tests pasando, 0 fallos y 3 omitidos) y `go test ./internal/rules/`. El test de reproducción falló antes del cambio y pasa después. Dos revisiones de confianza: la segunda quedó aprobada sin hallazgos.

## [2.150.6] - 2026-10-24

### Fixed
- **El CHANGELOG ya no tiene un enlace `[Unreleased]` desfasado** (seguimiento de E1.32). Comparaba `v2.4.5...HEAD` porque ninguna release lo actualizaba. Se quita, por decisión del usuario, y la cabecera queda como texto, igual que las versiones posteriores a 2.4.5. Un test de `scripts/manifest-sync.test.js` impide que vuelva.

Hecho con IDD (`idd/archive/2026-10-24-changelog-unreleased-link/`).

**Verificación directa**: `node scripts/check.js` (4018 tests pasando, 0 fallos y 3 omitidos). El test de reproducción falló antes del cambio y pasa después.

## [2.150.5] - 2026-10-24

### Fixed
- **Cada versión del CHANGELOG tiene tag o dice que no se publicó** (E1.32, OSP-023, #347). No eran tres versiones sin tag, sino nueve. Por decisión del usuario se marcan en lugar de crear tags o Releases a posteriori: una Release vieja dispararía `publish-marketplace` con un build antiguo.
  - 2.0.0–2.3.0 (incluidas en 2.4.0) y 2.56.8 y 2.57.0 (en 2.58.0) llevan la misma frase que ya tenían 2.117.16–18: «Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [X].».
  - v2.27.0 tenía tag pero no cabecera: el benchmark O2 aparecía como un segundo «Added» dentro de 2.28.0. Ahora tiene su sección.
  - Se quitan los enlaces `[2.0.0]`–`[2.3.0]`, que apuntaban a tags inexistentes, y `[2.4.0]` enlaza a su Release. `[Unreleased]` sigue comparando `v2.4.5...HEAD`, como defecto aparte.
  - Un test de `scripts/manifest-sync.test.js` compara las cabeceras con `git tag` en las dos direcciones: cada cabecera, salvo la de `package.json`, que se etiqueta tras el merge, tiene tag o la frase (no las dos), la versión que la incluyó tiene tag, cada tag tiene cabecera y cada enlace nombra tags que existen. Sin tags locales se omite y dice el motivo.

Hecho con IDD (`idd/archive/2026-10-24-changelog-unpublished-tags/`).

**Verificación directa**: `node scripts/check.js` (4017 tests pasando, 0 fallos y 3 omitidos). El test de reproducción falló antes del cambio y pasa después.

## [2.150.4] - 2026-10-24

### Fixed
- **`persistent-data` ya no sale de un script de build, y la respuesta del usuario puede retirarla cuando solo la deriva el contenido** (E1.38, #416). Desde E1.36, editar cualquier línea de un fichero que ya escribía derivaba la señal, aunque escribiera solo la salida del build. Como venía del diff, `retract` la rechazaba y quedaba un test de migración sin migración que probar.
  - Los scripts de build (`pre/postbuild.*`, `build.*` en la raíz o bajo `scripts/` y `tools/`, `scripts/build/**` y los `*.config.*` de Vite, Astro, webpack y Rollup) no la derivan por contenido, ni como fichero tocado ni como módulo importado. Su ruta sigue contando, y `impact.defaults: false` quita la lista. Un `src/build.ts` que escribe sigue derivándola.
  - El «ya escribía» se mantiene en el resto, por decisión del usuario: en un store, una constante de nivel superior (el nombre del fichero o la versión del esquema) sí cambia el formato.
  - `ospec record retract --signal persistent-data --answer "<palabras del usuario>" --source user|user-unverified` la retira cuando ninguna ruta cambiada casa con un patrón de `persistent-data`. La retirada guarda `confirmed_by`, los `hits` que vio el usuario (`<razón>: <línea>`), `answer` y `answer_source`. La señal no vuelve mientras el diff no tenga otro hit; una escritura nueva o cambiada, o una ruta de migración, la devuelven. El rechazo de la retirada sin respuesta explica en `how` cómo darla.

Hecho con IDD (`idd/archive/2026-10-24-persistent-data-touched-writer/`), con dos revisiones de confianza. La primera pidió atar la retirada a todos los hits y acotar `build.*`; la segunda quedó sin hallazgos. El callejón que señaló pasa a E1.40 (#418).

**Verificación directa**: `node scripts/check.js` (4016 tests pasando, 0 fallos y 3 omitidos). El test de reproducción falló antes del cambio y pasa después.

## [2.150.3] - 2026-10-24

### Fixed
- **El recibo de `trust-review` ya no sale de una transcripción a medio escribir** (E1.37, #415). Claude Code dispara `SubagentStop` antes de escribir el mensaje final del subagente en su transcripción. El hook la leía, así que un revisor reanudado para corregir su resultado dejaba el recibo de la respuesta anterior y uno nuevo no dejaba ninguno. Si el recibo viejo era de un resultado que `ospec review record` rechaza, la única salida era borrar `.ospec/review-receipts/` a mano.
  - Cuando el host pasa `last_assistant_message`, el resultado sale solo de ahí; sin resultado no hay recibo y la transcripción no se lee. Sin ese campo se mantiene el orden anterior.
  - El binario Go no escribe recibos: `subagent-stop` corre en Node en Claude Code y Codex.
  - Comprobado en vivo: un revisor reanudado para corregir una cita fuera de rango dejó el recibo de su respuesta corregida, y la revisión quedó con `attestation: subagent-stop`.
- **Cada `result_contract` declara los límites de formato que exige el CLI** (E1.37). `cites` es una lista no vacía de citas dentro del fichero, `summary` y `acceptance_criteria` de un hallazgo tienen hasta 1000 caracteres, y en una validación `regression.evidence` es una lista de textos de hasta 500 y `follow_ups` usa `{owner, summary}`. El CLI no reescribe un resultado para ajustarlo, porque cambiaría su digest frente al recibo.

Hecho con IDD (`idd/archive/2026-10-24-receipt-last-assistant-message/` e `idd/archive/2026-10-24-result-contract-limits/`).

**Verificación directa**: `node scripts/check.js` (4011 tests pasando, 0 fallos y 3 omitidos). Los tests de reproducción de los dos cambios fallaron antes y pasan después.

## [2.150.2] - 2026-10-24

### Fixed
- **La regla de disco del PreToolUse deniega `format` solo cuando es la orden, no cuando es una palabra** (E1.35, OSP-033, #407). Ya no se deniegan `rg format C:\src`, un `git commit -m` o un `gh issue create` que cite `format C:`, `Format-Table` con una redirección a `C:\…`, `sudo dotnet format C:\repo` ni `cmd /c dotnet format …`. Formatear una unidad como orden, `Format-Volume` y `Clear-Disk` se siguen denegando.
  - `format` (o `format.com`/`.exe`) cuenta como orden cuando abre la línea o va tras `;`, `&`, `|`, `(`, `{`, una comilla invertida o `$x=`, después de una cadena de envoltorios que ejecutan su operando. Son `sudo`/`gsudo`/`doas`, `cmd`, `start`, `Start-Process` y su `-ArgumentList`, `powershell`/`pwsh`, `bash`/`sh`, `iex`, `eval`, `xargs`, `env`, `timeout`, `nohup`, `wsl`, `npx` y sus equivalentes, `if exist`, `do`/`then`/`else`, entre otros. Cada envoltorio puede ir con ruta, entre comillas, con su sufijo `.exe`/`.cmd`, como `%ComSpec%` o tras un prefijo `VAR=valor`.
  - Las comillas y los heredocs no se interpretan, por decisión del usuario: un separador entre comillas sigue abriendo una orden, y una línea de un heredoc cuenta como línea de órdenes. La fila «Format or clear a disk» de la spec de hooks escribe los límites: los lanzadores fuera de la lista (`schtasks`, `psexec`…), los valores de flag con comillas o comas y unas pocas formas de Windows.
  - El patrón se compone por piezas (`DISK_FORMAT_RE`) y Go evalúa el mismo con regexp2. Cada frontera entre tokens tiene una sola lectura y ningún token cruza un carácter que abre orden, así que el coste es lineal en los dos motores. La regla anterior ya era cuadrática con muchos `format` en un mismo tramo.

Hecho con IDD (`idd/archive/2026-10-24-disk-rule-command-precision/`), con cuatro revisiones de confianza; la última, autorizada por el usuario, quedó aprobada sin hallazgos bloqueantes, y sus dos avisos pasan a E1.39.

**Verificación directa**: `node scripts/check.js` (4007 tests pasando, 0 fallos y 3 omitidos) y `go test ./internal/rules/ ./internal/hooks/`. El test de reproducción falló antes del cambio y pasa después. Una búsqueda exhaustiva de trozos de uno y dos tokens (y una muestra de tres y cuatro) repetidos 30 veces y un fuzz por crecimiento no encuentran casos lentos en JS ni en Go; la misma búsqueda sí encuentra las cadenas exponenciales de los patrones intermedios.

## [2.150.1] - 2026-10-24

### Fixed
- **`persistent-data` ya no sale de un `writeFile` en un test, un artefacto o un documento** (E1.36, OSP-036, #404). La señal se derivaba de cualquier línea añadida que nombrara una escritura, `localStorage` o `indexedDB`. Pasaba en tests, en `.diff` del banco, en records y en prosa de la spec y del roadmap, y como venía del diff no se podía retirar: cada falso positivo costaba un plan de migración y una ejecución completa. En `idd/archive`, 30 de 128 cambios la tenían, casi todos por tests y documentos.
  - Ahora solo cuenta el código de producto fuera de `impact.exclude`, en tres casos: la línea añadida escribe, el fichero ya escribía, o importa por ruta relativa un módulo de producto que escribe. El import se sigue en JS/TS (`require`, `import`, `export … from`, `import()`) y en Python (`from . import`), y nunca a través de un symlink ni fuera del repositorio.
  - Los patrones exigen una llamada o un acceso (`writeFile(`, `localStorage.` o `[`, `indexedDB.`), no una mención: la propia tabla de patrones de `idd-signals.js` derivaba la señal.
  - En el banco, `cli-local` cambia el formato de `tasks.json` sin escribir en `src/cli.js`. Antes la señal salía en 4 de las 6 entregas, y siempre por el test; ahora sale en las 6, porque `src/cli.js` importa `src/store.js`, y en ningún otro escenario.

Hecho con IDD (`idd/archive/2026-10-23-persistent-data-precision/`).

**Verificación directa**: `node scripts/check.js` (4005 tests pasando, 0 fallos y 3 omitidos). Los tests nuevos fallaron antes del cambio y pasan después; uno aplica las 18 entregas de `idd-7` del banco y comprueba que solo `cli-local` deriva la señal.

## [2.150.0] - 2026-10-23

### Added
- **`ospec doctor` comprueba que el hook de Claude Code responde, no solo que está instalado** (E1.31, #345). El nuevo check `claude/hook-responds` ejecuta el `pre-tool-use` del lanzador instalado sobre un `Read` inocuo, desde el directorio temporal del sistema y con 5 s de margen (el timeout del PreToolUse en `hooks.json`). Da `error` con causa y acción si hay timeout, si sale con un código distinto de 0 o si escribe `[ospec error]`. El exit 0 no basta como señal: el lanzador responde a un hijo roto con exit 0 y un `ask` que falla cerrado (ADR 0008). La sonda no escribe ficheros.
- **`ospec doctor` avisa si la censura de salida está activa con un Claude Code anterior a 2.1.121** (OSP-032, #406). Con `--output-redaction`, el PreToolUse deja leer sin preguntar un fichero sensible porque `PostToolUse` censura su salida, y Claude Code solo aplica `updatedToolOutput` a todas las herramientas desde 2.1.121. `claude/output-redaction` da `warn` si `claude --version` es anterior o no se puede leer, y no aparece si la censura no está activa.

Hecho con IDD (`idd/archive/2026-10-23-doctor-hook-probe/`).

**Verificación directa**: `node scripts/check.js` (3997 tests pasando, 0 fallos y 3 omitidos). Los tests nuevos fallaron antes del cambio y pasan después; contra la instalación real, `hook-responds` responde en 21 ms y `output-redaction` lee Claude Code 2.1.308.

## [2.149.0] - 2026-10-23

### Changed
- **`--source` de una respuesta del usuario solo admite `user` o `user-unverified`** (E1.29, #343). `ospec record gate --resolve` y la resolución de `ambiguous-intent` aceptaban cualquier texto; ahora otro valor se rechaza con `invalid-source`. `user-unverified` es una respuesta que le llega reenviada al agente. Un `state.yaml` ya guardado conserva su `source`.
- **La procedencia de una aprobación queda documentada como lo que es: una declaración del agente** (E1.29, #343). `--answer`, `--source` y `--quote` los escribe el agente y el CLI no puede comprobar que el usuario respondiera, en todos los gates, `review-limit` incluido. Lo dicen `skills/idd/references/approvals.md`, REQ-idd-008, los README, `docs/README.md`, `docs/en/README.md` y la guía de IDD.
- **La skill `idd` recupera margen bajo su techo de 12 KiB** (OSP-028, #405). Medía 12 278 B en CRLF, a 10 B del límite. El detalle de ADR, escenarios de calidad y fitness pasa a `skills/idd/references/architecture.md`, y las 7 categorías de hechos de una feature a `references/open-facts.md`. La skill enlaza cada una y mide 11 074 B.

Hecho con IDD (`idd/archive/2026-10-23-approval-provenance-limit/`).

### Fixed
- **Los tests de `startBrowser` ya no dependen de cuánto tarda en arrancar un proceso** (E1.30, #344). El 2026-10-23, en la run de `main` de v2.148.1, el test del navegador que sale en los dos arranques falló en Windows: el primer Node no escribió su contador en los 5 s y el test contó 1 arranque de 2. Los tests `crash` y `cold` usan ahora un ChildProcess falso dentro del proceso, como `hang`, y `scripts/evals/bench/browser.test.js` no arranca ningún proceso. El plazo de 0 flakes de Windows pasa al 2026-10-29.

Hecho con IDD (`idd/archive/2026-10-23-windows-crash-fake-child/` e `idd/archive/2026-10-23-windows-cold-fake-child/`).

**Verificación directa**: `node scripts/check.js` (3993 tests pasando, 0 fallos y 3 omitidos). El test de la lista de fuentes falló antes del cambio y pasa después; los tests de las referencias nuevas fallan si cambia su texto.

## [2.148.1] - 2026-10-23

### Fixed
- **La CI rechaza una PR que atribuye la autoría a un modelo** (#394). La regla de `rules/no-model-attribution.instructions.md` solo la aplicaban los hooks `commit-msg` y PreToolUse, que no corren donde ospec no está instalado: dos commits de la PR #385, hechos desde una sesión en la nube, llegaron a `main` con un trailer de coautoría de un modelo.
  - `scripts/ci/check-commit-attribution.js` aplica `findAttribution`, el mismo comprobador del hook, a los commits del rango `base..head` de la PR y a su título y cuerpo, y nombra el commit o el texto y la línea.
  - El workflow `No Model Attribution` lo ejecuta en ubuntu al abrir, actualizar, reabrir o editar la PR; una edición del texto solo relanza este check, no la matriz de `Validate Harness`.
  - Solo se mira el rango de la PR: el historial conserva commits que describen la regla con su literal, y los dos ya fusionados no se reescriben.
  - Un `CLAUDE.md` en la raíz remite a la regla, para que una sesión en la nube, sin las instrucciones globales ni los hooks, la vea.

Hecho con IDD (`idd/archive/2026-10-23-commit-attribution-ci/`).

**Verificación directa**: `node scripts/check.js` (3978 tests pasando, 0 fallos y 3 omitidos). Los tests nuevos fallaron antes del cambio y pasan después; sobre el historial real, el comprobador marca `b76395b4` y `80bc6ba6` en `a9102171..30fae46d` y sale con 0 en `6e0ee28a..30fae46d`.

## [2.148.0] - 2026-10-23

### Changed
- **Una feature abre el gate `open-facts` con al menos una pregunta** (#390). `record intent` ya no acepta las siete categorías cubiertas solo con `--cite` y `--quote`, y lo rechaza con `facts-undeclared` y el comando. Con un `--open-fact` se abre `open-facts`, y la persona ve el plan antes de construirlo. Las citas siguen valiendo para el resto de categorías.
  - **Datos:** en los records `idd-7` (Claude con Haiku) e `idd-agy-6` (agy con Gemini), las features que cerraron el gate solo con citas escaparon defectos en 10 de 17 ejecuciones, y las que preguntaron, en 1 de 21. Las líneas citadas casi nunca contienen el valor (`"private": true` para `accessibility`), y no se distinguen entre las ejecuciones que escapan y las que no. Por eso no se filtran por su texto.
  - **Compatibilidad:** los `state.yaml` guardados con todas las categorías citadas siguen siendo válidos.
  - **Coste aceptado:** como mucho un turno más de la persona por feature. Cambia el criterio de aceptación de #390.
  - La spec (REQ-idd-018) y la skill IDD lo recogen.

### Added
- **El CLI explica lo que el agente buscaba en su código** (#400, punto 3). En las 21 ejecuciones de IDD en agy, el 38 % de las lecturas del código del CLI eran para escribir `record intent` de una feature, y el 29 % para cumplir `contract-spec-and-test`.
  - `ospec --help`, y también un `record intent` incompleto, listan las siete categorías y la regla de al menos una pregunta.
  - El `how` de `contract-spec-and-test` lista los patrones de documento y de test del proyecto. Si el contrato vive en otro sitio, propone al usuario `contracts.documents` en `idd/config.yaml` y lo edita solo con su aprobación. Sin configuración, como en el hook de sesión en Go, nombra `contracts.documents` y `contracts.tests`.
  - La spec (REQ-idd-015 y REQ-idd-018) lo recoge.

El efecto en preguntas, escapados y tokens se medirá en la corrida de validación de E4.6.

Hecho con IDD (`idd/archive/2026-10-23-idd-feature-asks-once/` e `idd/archive/2026-10-23-cli-self-explaining-how/`).

**Verificación directa**: `node scripts/check.js` (3973 tests pasando, 0 fallos y 3 omitidos). Los tests nuevos fallaron antes de cada cambio y pasan después.

## [2.147.1] - 2026-10-23

### Fixed
- **En agy, el agente resolvía el gate `open-facts` con `--source user` sin que la persona contestara** (cierra #399). Sin interfaz, la herramienta `ask_question` de agy se salta en unos 0,04 s y devuelve «User Skipped». Es el paso sin tipo conocido que aparece en el transcript. En `bugfix/r3` de la corrida #388 el agente registró esa frase como respuesta, y en `bugfix/r2` una inventada que produjo la regresión `bugfix/page-below-one`.
  - **Skill IDD:** una respuesta saltada, vacía o por defecto no es del usuario; en ese caso el agente termina el turno con las preguntas y espera. Para caber en el techo de 12 KiB sale una frase redundante de la configuración de checks. La skill queda en 12 271 B con CRLF, a 17 B del techo.
  - **Banco:** `open_facts.user_gates` lista los gates que el cambio resolvió con `--source user`, y `open_facts.self_answered_gates` los de una ejecución en la que la persona no habló nunca. La ejecución sigue juzgada. El informe añade la columna «Self-answered gates», que muestra «—» en los records anteriores. Los campos son opcionales, así que los records versionados siguen validando.
  - La CLI sigue sin poder comprobar quién respondió (#343), y el hook de agy no deniega `ask_question`.

Hecho con IDD (`idd/archive/2026-10-23-agy-skipped-question-gate/`).

**Verificación directa**: `node scripts/check.js` (3970 tests pasando, 0 fallos y 3 omitidos). Los tests nuevos fallaron antes del arreglo (13 fallos) y pasan después.

## [2.147.0] - 2026-10-23

### Added
- **Repetición de #388 en agy con Gemini y tres repeticiones** (cierra #388). Enfrenta `idd-agy-6` a `gentle-ai-agy-6` en el corpus por defecto, e `idd-agy-6-reserved` a `gentle-ai-agy-6-reserved` en `salas`. Corre en agy 1.4.5 con `gemini-3.8-flash-high` y persona `claude-sonnet-5-5-medium`, con gentle-ai 4.2.0, ospec-workflow 2.146.4 y engram 3.5.1 en los dos brazos. Las 42 ejecuciones terminan completas. Una se anuló por nombrar la ruta de la plantilla y se repitió limpia. El hook sin web denegó las 10 búsquedas.
  - **Escapados:** 9 frente a 7 sumando medias en el corpus por defecto, y 3 frente a 1,67 en `salas`. Sobre los siete escenarios no es significativo (p≈0,25).
  - **Preguntas:** con Gemini, IDD pregunta una sola vez en 21 ejecuciones.
  - **Tokens:** IDD gasta 2,63 veces lo de gentle-ai en el corpus por defecto (IC 95 % del ratio por escenario: 1,91 a 3,75) y 1,46 veces en `salas`.
  - **Calidad:** en el corpus por defecto, el mutation score es del 92,5 % frente al 78 %, y la revisión ciega prefiere a IDD en 9 de 18 pares y a gentle-ai en 3. En `salas`, el mutation score es del 78,3 % frente al 89,6 %, y la revisión ciega prefiere a IDD en los 3 pares.
  - **Checkpoints:** los dos `bench-margins-11` dan `revise`. El del corpus por defecto, por tokens, por dos regresiones de una repetición y por la revisión ciega. El de `salas`, por tokens y por el mutation score.

  [Informe](docs/analysis/2026-10-23-bench-agy-n3.md). Los records y la calidad quedan versionados. `docs/benchs/`, los README, la comparación de arneses y el roadmap lo citan. Quedan en issues aparte:
  - #399: el agente resolvió él mismo el gate `open-facts` con `--source user` en tres ejecuciones, y una produjo la regresión `bugfix/page-below-one`.
  - #400: el reintento del juez de calidad en agy, el nombre del montaje de la plantilla y la lectura del código del CLI por el agente.

Hecho con IDD (`idd/archive/2026-10-23-bench-agy-n3-report/`).

**Verificación directa**: `node scripts/check.js` (3968 tests pasando, 0 fallos y 3 omitidos). En una de cinco ejecuciones falló un test de forma intermitente, que no se reprodujo en las otras cuatro. Este cambio solo añade datos y docs.

## [2.146.4] - 2026-10-22

### Fixed
- **En agy, el agente podía buscar en la web y leer los logs de agy de la plantilla del brazo**. En la corrida #388, gentle-ai usó `search_web` en `regulated`, `brownfield` y salas con frases de la petición, nombres de funciones y «ospec-bench». El repositorio es público y contiene los hechos ocultos. Los resultados de `search_web` no quedan en el transcript, así que no hay prueba de fuga, pero tampoco de que no la haya. En salas r2, además, encontró la ruta del repositorio en un log de agy que la plantilla `gentle-ai-agy` guardaba desde su instalación (`workspaceDirs=[…]`). El sandbox montaba la plantilla entera, y el detector anuló la ejecución. Ahora cada HOME de workspace lleva un hook `PreToolUse` (`ospec-bench-offline`) que deniega `search_web`, `read_url_content`, `open_browser_url` y `browser_*`, también con `--dangerously-skip-permissions`. El hook se añade a los del brazo y dentro del sandbox es de solo lectura. La plantilla se monta como una copia sin el estado de ejecución de agy (logs, conversaciones, resúmenes), sobre su misma ruta, y la plantilla real no se toca. La red del shell sigue abierta, porque cortarla corta la API de agy. Queda documentada como límite en la spec del banco y el README. Los records de la corrida #388 parada (`*-agy-5*`) quedan superados.

Hecho con IDD (`idd/archive/2026-10-22-bench-agy-web-block/`).

**Verificación directa**: `node scripts/check.js` (3968 tests pasando, 0 fallos y 3 omitidos). Prueba de humo con agy 1.4.5 real en bubblewrap: `search_web` recibe «tool call denied by pre-tool hook», la plantilla montada no tiene `log/` ni `conversations`, y escribir en `hooks.json` falla por ser de solo lectura.

## [2.146.3] - 2026-10-22

### Fixed
- **En agy, el agente leía el repositorio desde un snapshot de btrfs**. En la primera ejecución de la corrida #388 (`cli-local` r1 de `idd`), Gemini encontró la copia del repositorio que snapper guarda en `/home/.snapshots/<n>/snapshot/...`. Leyó records y transcripts anteriores, los hechos ocultos (`scenario.json`), `checks.js`, `persona.js` y la solución de referencia, y ejecutó los checks ocultos contra su propia entrega. El banco la dio por buena (`complete`, 0 escapados), con 7,5 M tokens frente a los 2,6 M de `idd-4`. Había dos causas. Bubblewrap solo tapaba `/tmp` y el HOME, así que `/home/.snapshots` seguía visible. Y el detector `workspace-escape` solo comparaba rutas absolutas, por lo que no reconocía la misma ruta con otro prefijo. Ahora el sandbox tapa el directorio de primer nivel del HOME (`/home`), y el detector anula también los pasos que nombran una copia de un directorio del banco bajo otro prefijo. La corrida se paró y su record se descartó. Ninguna otra corrida guardada menciona `.snapshots`. Dentro del sandbox ya no se ven las herramientas de `/home/linuxbrew`. Este cambio cambia el `harness_digest`.

Hecho con IDD (`idd/archive/2026-10-22-bench-agy-sandbox-home/`).

**Verificación directa**: `node scripts/check.js` (3965 tests pasando, 0 fallos y 3 omitidos).

## [2.146.2] - 2026-10-22

### Changed
- **El record del banco guarda qué dijo cada cita de `open-facts`** (Fase B de #390). Hasta ahora, `open_facts` solo guardaba si cada categoría se había preguntado, citado o tomado de la petición. Por eso no se podía saber qué líneas citó `public-library` r2 de `idd-7`, la repetición que escapó F1 y F3 sin preguntar nada. Ahora `open_facts.cites` lleva una entrada por cada categoría cerrada con una cita. Si la cita es de código, guarda `path`, `line` y el texto de la línea tal como estaba en el commit de setup. Si el fichero no estaba ahí, el texto se lee del árbol entregado, y si tampoco está, queda `null`. Si la cita es de la petición, guarda el fragmento. Los dos textos se recortan a 200 caracteres. `record.js` valida el campo como opcional en el schema 3, así que los records anteriores siguen siendo válidos, y `bench.js report` no cambia. El gate `open-facts` sigue igual hasta que la corrida #388 aporte datos. Este cambio cambia el `harness_digest`.

Hecho con IDD (`idd/archive/2026-10-22-bench-open-facts-cites/`).

**Verificación directa**: `node scripts/check.js` (3964 tests pasando, 0 fallos y 3 omitidos).

## [2.146.1] - 2026-10-22

### Fixed
- **La persona del banco daba indicaciones técnicas que no estaban en sus hechos** (#389). En `regulated` de `idd-7`, la persona reveló F4 (coma con escapado RFC 4180), pero añadió «compruébalo en Excel; si no se abre bien, usa `;`». IDD entregó con `;` y fallaron `export-day-sorted` y `csv-escaping`. Ahora, si un hecho contesta, la persona responde solo con su contenido, sin condiciones, comprobaciones ni alternativas. Si ninguno contesta, responde solo que no tiene preferencia y que el agente siga su recomendación, sin matizarla. `deviates_from_recommendation` vale `true` solo cuando un hecho obliga a otra opción. El cambio cambia el `harness_digest`, así que los records anteriores no se comparan con los nuevos.

Hecho con IDD (`idd/archive/2026-10-22-bench-persona-no-technical-advice/`).

**Verificación directa**: `node scripts/check.js` (3963 tests pasando, 0 fallos y 3 omitidos).

## [2.146.0] - 2026-10-22

### Added
- **Repetición de #342 en Claude con Haiku y tres repeticiones** (OSP-011, cierra #342). Enfrenta `idd-7` a `gentle-ai-4` en el corpus por defecto, e `idd-7-reserved` a `gentle-ai-4-reserved` en `salas`, el escenario reservado. Corre gentle-ai 4.2.0 y ospec-workflow 2.145.1, con engram 3.5.1 en los dos brazos: 42 ejecuciones completas, sin ningún fallo de la persona.
  - **Escapados:** 4,67 frente a 1,67 sumando medias en el corpus por defecto, y 1 frente a 0 en cada repetición de `salas`. Sobre los siete escenarios no es significativo (p≈0,13).
  - **Tokens:** IDD gasta 2,34 veces lo de gentle-ai en el corpus por defecto (IC 95 % del ratio por escenario: 1,67 a 3,13) y 2,84 veces en `salas`.
  - **Calidad:** la revisión ciega prefiere a IDD en 18 de 21 pares. El mutation score queda en el 92,1 % frente al 94,4 %, y en el 84,1 % frente al 90,6 % en `salas`.
  - **Checkpoints:** los dos `bench-margins-11` dan `revise`, por tokens y por márgenes de calidad estrechos. El del corpus por defecto también da `revise` por tres regresiones de una sola repetición; dos de ellas las indujo la persona.

  [Informe](docs/analysis/2026-10-22-bench-claude-n3.md). Los records y la calidad quedan versionados. `docs/benchs/`, los README, la comparación de arneses y el roadmap lo citan. Quedan en issues aparte la repetición en agy (#388), la persona que da indicaciones técnicas (#389) y el gate `open-facts` que acepta solo citas (#390).

Hecho con IDD (`idd/archive/2026-10-21-bench-claude-n3-report/`).

**Verificación directa**: `node scripts/check.js` (3962 tests pasando, 0 fallos y 3 omitidos).

## [2.145.1] - 2026-10-21

### Fixed
- **La persona del banco perdía el login en Claude:** la copia de configuración del agente ospec y la original comparten un login OAuth. Al caducar el token, el agente lo refrescaba en su copia y rotaba el refresh token, y la persona, en el original, ya no podía autenticarse. En el primer intento de la corrida de #342 (`idd-7`, cli-local), las 29 llamadas a la persona fallaron, el driver contestó «Continúa, por favor» y las 3 repeticiones agotaron los 30 turnos sin respuesta a sus preguntas. Ese intento se descartó. Ahora `hosts/claude.js` copia la credencial con `expiresAt` más tardío sobre la otra (permisos 0600) antes de cada turno del agente y de cada llamada a la persona. Sin `.credentials.json` no hace nada.
- **Una persona que deja de responder para el banco:** dos fallos seguidos de la persona (cada llamada ya reintenta) paran la ejecución sin juzgarla (`persona-error`). `bench.js run` sale con código 4, no la registra y el mismo comando la retoma. Antes, la ejecución gastaba todos sus turnos.

Los records publicados (`idd-5`, `idd-6` y `gentle-ai-3`) no tienen ningún error de persona.

Hecho con IDD (`idd/archive/2026-10-21-bench-persona-credentials/`).

**Verificación directa**: `node scripts/check.js` (3962 tests pasando, 0 fallos y 3 omitidos).

## [2.145.0] - 2026-10-21

### Changed
- **Tres repeticiones por defecto en el banco** (OSP-011, #342): `bench.js run` hace tres repeticiones por escenario si no se pasa `--repetitions`; `--repetitions 1` queda para pruebas rápidas.
- **Checkpoint no concluyente con n < 3:** con menos de tres repeticiones por escenario, el resultado lleva `conclusive: false` y el informe una línea `Inconclusive`. La decisión `continue`/`revise` y el código de salida no cambian. El informe muestra además la media del ratio de tokens por escenario con su IC 95 %.
- **Márgenes `bench-margins-11`**, declarados antes de correr: los umbrales de `bench-margins-10` (escapados delta 0, tokens ratio 1 y el criterio de calidad de E4.5) con tres repeticiones, en Claude con Haiku y Engram en los dos brazos, sobre los corpus `default` y `reserved`. `bench-margins-10` sigue reproducible desde v2.144.0.

### Added
- **Corpus reservado `reserved`** con el escenario `salas` (reservas de salas en una API multi-organización, perfil `saas-small`, cuatro hechos ocultos). Se escribió y congeló en un commit propio, en un cambio que no toca IDD. Su digest (`bba3c8d0b72e…`) queda fijado en un test, y sus ids no pueden coincidir con los del corpus por defecto, cuyo digest no cambia.

La spec del banco (REQ-bench-001, 004 y 005), su README, `docs/benchs/` y el roadmap lo recogen. Falta la corrida de #342 (36 + 6 ejecuciones) y su informe.

Hecho con IDD (`idd/archive/2026-10-21-bench-repetitions-reserved/`).

**Verificación directa**: `node scripts/check.js` (3958 tests pasando, 0 fallos y 3 omitidos).

## [2.144.0] - 2026-10-21

### Fixed
- **`.ospec/` se ignora a sí misma en cualquier proyecto** (REQ-hooks-028): el hook Stop reescribe `.ospec/session/latest.md` en cada turno. En un repositorio cuyo `.gitignore` no menciona `.ospec/`, un `git add -A` lo versionaba, y desde entonces ningún turno dejaba el árbol limpio. Ahora todo escritor de `.ospec/` (hooks Node, estado, registro de skills, transacciones de archivo y el binario Go) crea `.ospec/.gitignore` con `*` si falta. Usa un helper común (`mkdirOspec` / `ospecdir.MkdirAll`) y no toca el `.gitignore` del usuario, uno existente ni un symlink. Comprueba con `lstat` antes de crear, porque en Windows la creación exclusiva sigue un symlink colgante y crearía su destino fuera del repositorio (lo detectó la CI de `windows-latest`).
- **`ospec doctor` detecta `.ospec/` ya versionado:** el check `session-dir` avisa si git sigue ficheros bajo `.ospec/` y propone `git rm -r --cached .ospec`.
- **El banco deja `.ospec/` fuera del commit `setup`** (`.git/info/exclude` de cada workspace). Sin esto, el brazo IDD en Claude no podía entregar: el primer intento de `idd-5` llegó a 30 turnos y 217 M tokens en `saas-small` y se descartó.

### Changed
- **Márgenes `bench-margins-10`** para repetir `idd-4` en Claude con Haiku, declarados antes de correr: gentle-ai frente a IDD, una repetición, escapados delta 0, tokens ratio 1 y el criterio de calidad de E4.5. El veredicto no bloquea nada.

### Added
- **Repetición de `idd-4` en Claude con Haiku y Engram en los dos brazos** (E4.6, cierra #340 y #341): `idd-6` frente a `gentle-ai-3` (gentle-ai 4.2.0, engram 3.5.1). Escapados 3 frente a 9, fact 24/26 frente a 18/26 y acceptance 5/6 en los dos. IDD gasta 2,61 veces los tokens (10,2 M frente a 3,9 M). El checkpoint da `revise` por tokens y por `bugfix/invalid-page-size`. La calidad da `continue`: mutation score del 89,6 % frente al 98,4 %, y la revisión ciega prefiere a IDD en 5 de 6 pares. [Informe](docs/analysis/2026-10-21-bench-claude-haiku.md). Los records (`idd-5` de referencia con engram 3.4.0) y el resultado de calidad quedan versionados. README, `docs/benchs/`, la comparación de arneses y el roadmap los citan. Falta #342 (n ≥ 3 y corpus reservado).

Hecho con IDD (`idd/archive/2026-10-21-bench-margins-claude-haiku/`, `idd/archive/2026-10-21-ospec-dir-ignored/` e `idd/archive/2026-10-21-bench-claude-haiku-report/` y, para el symlink en Windows, `idd/archive/2026-10-21-ospec-ignore-windows-symlink/`).

**Verificación directa**: `node scripts/check.js` (3953 tests pasando, 0 fallos y 3 omitidos).

## [2.143.0] - 2026-10-21

### Changed
- **Engram en todos los brazos del banco** (OSP-025, #340, E4.6): los brazos `idd` y `sdd` instalan Engram con `engram setup <agent>` (MCP y protocolo), con el mismo binario del HOME de gentle-ai del host o `--engram-bin`. En Claude se instala en la copia de configuración del agente, con el plugin `engram@engram` y sus hooks, y el agente carga solo su MCP. En agy se instala en el template de IDD (`mcp_config.json` y el bloque de `GEMINI.md`). Cada workspace tiene un Engram vacío. Sin binario, `run` se niega y dice cómo instalarlo. Lógica en `scripts/evals/bench/hosts/engram.js`.
- **Record del banco en schema 3:** `repo_commit` (commit del checkout, con `-dirty` si hay cambios), `host.engram_mcp_bytes` obligatorio, tokens de cada turno del agente y `open_facts`: cómo cerró el cambio IDD cada categoría (`asked`, `cited`, `quoted`). El informe lo muestra en una tabla. Los records de schema 1 y 2 se siguen leyendo.
- **El checkpoint exige un par válido** (OSP-026, #341): da `not-comparable` si un brazo corrió sin Engram, y `quality-missing` si los márgenes declaran calidad y falta `scripts/evals/quality/results/<base>__<cand>/quality.json` (`--quality-dir`). Si hay resultado, su veredicto cuenta como razón `quality`. El criterio pasa a `scripts/evals/quality/criterion.js`. Por eso `idd-agy-4` frente a `gentle-ai-agy-4` ya no es comparable.
- **Haiku por defecto en Claude:** el agente, la persona del banco y el juez de calidad usan `claude-haiku-5-5`. agy no ofrece Haiku y conserva sus modelos.
- **Encuadre del banco:** el README y `docs/benchs/bench-idd-vs-gentle-ai*.md` declaran la calidad como no demostrada (p≈0,49 en E4.2), la asimetría de Engram de todos los bancos publicados y que `receta-spa` se escribió en la misma sesión que ajustó IDD. Un test de `docs-lint` impide volver a afirmar menos defectos en todos los bancos.

### Fixed
- **`plugin_digest` reproducible en agy:** el digest leía las rutas absolutas del HOME que el instalador escribe en hooks y skills. Ahora ese HOME cuenta como `~` en las tres formas en que se escribe (nativa, escapada en JSON y con barras normales, que es lo que aparece en Windows), y los binarios quedan fuera, así que el mismo commit da el mismo digest en cualquier directorio.

Hecho con IDD (`idd/archive/2026-10-21-bench-symmetry-validity/` y, para las rutas de Windows que detectó la CI, `idd/archive/2026-10-21-bench-digest-windows-home/`). Solo código y docs: no se ha corrido el banco. #340 y #341 siguen abiertos hasta repetir `idd-4` con Engram en todos los brazos y recoger la calidad del par.

**Verificación directa**: `node scripts/check.js` (3948 tests pasando, 0 fallos y 3 omitidos).

## [2.142.2] - 2026-10-21

### Fixed
- **El gate de categorías de `open-facts` ya no se cierra sin preguntar nada** (OSP-027, #339, E4.6): una `feature` cubría sus siete categorías citando `README.md:1` siete veces, repitiendo el mismo `--quote` o con `--open-fact inputs:"x"`. Ahora `record intent` rechaza con `facts-undeclared` dos categorías que comparten la misma `ruta:línea` o el mismo fragmento de `--request` y nombra la que lo repite. Rechaza con `cite-unresolved` una cita a una línea sin letras ni dígitos (vacía, `---`, ```` ``` ````). El texto entre comillas solo hace concreta una pregunta si tiene 3 caracteres o más sin contar espacios (REQ-idd-018). La validación de `state.yaml` no cambia, así que los cambios ya archivados siguen siendo válidos.

  Hecho con IDD (`idd/archive/2026-10-21-open-facts-gate-hardening/`). El modo de cierre de cada categoría se deriva de `facts.coverage`; el record del banco lo recogerá con #340 y #341.

**Verificación directa**: `node scripts/check.js` (3932 tests pasando, 0 fallos y 3 omitidos).

## [2.142.1] - 2026-10-21

### Fixed
- **Una página que no termina de cargar se reintenta en Windows** (OSP-022, #344, E1.30): el 2026-10-20 la referencia de `receta-spa` falló en `main` con `the page did not finish loading` en sus 4 checks, y Publish no subió v2.140.2 al marketplace. El reintento acotado de Windows de `checks-greenfield.test.js` no reconocía ese mensaje. Ahora lo reconoce, y un test fija los errores de infraestructura que se reintentan y que un check que falla su aserción no se reintenta nunca.
- **El presupuesto de la skill `idd` se mide en CRLF en todas las plataformas** (OSP-028, #347): `idd-protocol.test.js` medía los bytes tal como se leen. En Linux y macOS el fichero tiene LF, así que pasar de 12 KB solo fallaba en Windows (#374 y #380). Ahora el exceso falla también en local y en ubuntu.

  Hecho con IDD (`idd/archive/2026-10-21-windows-ci-guards/`). Solo cambian tests.

**Verificación directa**: `node scripts/check.js` (3929 tests pasando, 0 fallos y 3 omitidos). Con un tiempo de carga recortado temporalmente: con 30 ms, dos checks se reintentaron y el test pasó; con 1 ms, el test siguió fallando.

## [2.142.0] - 2026-10-21

### Changed
- **`ospec review validate` exige lo mismo que `review record`** (seguimiento de OSP-029, #351): antes bastaba con un veredicto `{outcomes, regression}` para aprobar la corrección. Ahora `ospec review correct` devuelve una petición para `review-correction` con los IDs congelados, las rutas corregidas, su propio `request_digest` (linaje, generación, árbol corregido, esas rutas y esos IDs) y un `result_contract`. `ospec review start` la vuelve a dar mientras la corrección espera validación. `validate` rechaza con `review-refused`, sin registrar nada, un resultado sin ese digest o sin una entrada en `reviewed` que cite cada ruta corregida en el árbol corregido (REQ-idd-016).

### Added
- **Recibo de la trust review en el hook `SubagentStop`** (paso 2 de #351, REQ-hooks-027): cuando `review-trust` o `review-correction` terminan con un resultado que lleva `request_digest`, el hook Node de Claude Code y Codex escribe `.ospec/review-receipts/<hex>.json` con el digest canónico del resultado. Solo lee el transcript del propio subagente (`agent_transcript_path`), nunca el de la sesión principal. `review record` y `review validate` lo consultan. Si el resultado coincide, la evidencia `frozen-review` lleva `attestation: subagent-stop` con el recibo. Si no coincide, se rechaza, porque el resultado cambió por el camino. Sin recibo se registra `relayed` con un aviso y no se bloquea. El recibo no es una prueba: el agente principal puede escribir el mismo fichero. El diff, el snapshot y la huella de árbol de IDD dejan fuera `.ospec/review-receipts/`, aunque el proyecto no ignore `.ospec/`.

  Hecho con IDD (`idd/archive/2026-10-21-trust-review-receipts/`). La primera trust review detectó que el recibo contaba como ruta cambiada en proyectos sin `.ospec/` en `.gitignore`. Se arregló en el mismo cambio y la segunda review no encontró problemas. Queda como seguimiento que un segundo stop del revisor sobrescribe el recibo.

**Verificación directa**: `node scripts/check.js` (3927 tests pasando, 0 fallos y 3 omitidos).

## [2.141.0] - 2026-10-21

### Changed
- **La trust review de IDD ya no se aprueba con un resultado escrito a mano** (OSP-029, #351): antes `ospec review record` aceptaba cualquier `{"findings":[]}`, aunque ningún revisor se hubiera ejecutado. Ahora la petición de `ospec review start` trae un `request_digest` (linaje, generación, árbol candidato y rutas) y un `result_contract`. `review record` rechaza con `review-refused`, sin registrar nada, un resultado que no lleve ese digest, que no tenga en `reviewed` una entrada citada por cada ruta de la petición o cuyas citas `ruta:N` o `ruta:N-M` no existan en el árbol candidato congelado (en el árbol base, si la ruta se borra). Cada hallazgo `BLOCKER` o `CRITICAL` necesita una `location` que exista, y el linaje v2 la conserva. La evidencia `frozen-review` registra `attestation: relayed`: el CLI comprueba las citas, no que el revisor se ejecutara. `ospec close` lista cada atestación en `reviews` y la sección de evidencia del archivo la muestra. La evidencia anterior no lleva atestación y sigue siendo válida (REQ-idd-016).

  Hecho con IDD (`idd/archive/2026-10-20-trust-review-attestation/`). El recibo del hook `SubagentStop` (paso 2 del issue) y la misma exigencia en `review validate` quedan como follow-up.

**Verificación directa**: `node scripts/check.js` (3913 tests pasando, 0 fallos y 3 omitidos).

## [2.140.3] - 2026-10-20

### Fixed
- **`pnpm format` y `bun run format` podían ejecutar el `format` del sistema**: si el proyecto no tiene script `format`, pnpm pasa la orden a `pnpm exec` y `bun run` la busca como orden del sistema, así que `pnpm format D:` o `bun run format D:` llegarían a `format.com` en Windows. Se comprobó en Linux poniendo un `format` falso en el PATH. `npm [run] format`, `yarn [run] format` (1.x y 4.x), `pnpm run format` y `bun format` fallan sin ejecutar nada y siguen permitidos. Las dos formas inseguras se deniegan ahora siempre, aunque el proyecto tenga el script. La regla es idéntica en el hook JS y en `internal/rules/rules.json` del binario Go.

  Hecho con IDD (`idd/archive/2026-10-20-disk-guard-pm-fallback/`). La trust review no encontró problemas.

**Verificación directa**: `node scripts/check.js` (3908 tests pasando, 0 fallos y 3 omitidos).

## [2.140.2] - 2026-10-20

### Fixed
- **La regla de formateo de disco bloqueaba formateadores de código**: el guard PreToolUse denegaba `dotnet format C:\repo\app.sln`, `ruff format D:/proj` y el código con firmas como `function format(a: string)` (por ejemplo en un heredoc). Ahora `format` no cuenta como la orden cuando es subcomando de `dotnet`, `ruff`, `biome`, `buf`, `swift`, `taplo` o de los scripts de `npm`, `pnpm`, `yarn` y `bun`, y esa herramienta abre la orden: al inicio, tras un salto de línea o tras `;`, `&`, `|` o `(`. Tampoco cuenta en una firma `format(ident: tipo)`. La lista es cerrada. Una herramienta que no abre la orden (`cmd /c dotnet format …`, `if not exist dotnet format C:`) o que no está en la lista (`npx format D:`) se sigue denegando, igual que `format('D:')`. La regla es idéntica en el hook JS y en `internal/rules/rules.json` del binario Go.

  Hecho con IDD (`idd/archive/2026-10-20-disk-guard-format-subcommand/`). Las tres trust reviews encontraron y cerraron dos bypass de la excepción: un salto de línea tras la herramienta y la herramienta como operando de `if` en cmd.

**Verificación directa**: `node scripts/check.js` (3908 tests pasando, 0 fallos y 3 omitidos).

## [2.140.1] - 2026-10-20

### Fixed
- **La regla de formateo de disco bloqueaba órdenes normales**: el guard PreToolUse denegaba cualquier orden con `--output-format` o `--pretty=format:` si en el resto de la línea había una letra seguida de dos puntos (`https:`, `Responde:`). Ocurría, por ejemplo, con `cursor-agent -p --output-format text`. Ahora `format` se ignora cuando forma parte de una opción (le precede `-` o `.`). Además, su objetivo tiene que ser una unidad como token propio (`C:`, `"D:"`, `C:\…`, también dentro de `-ArgumentList '/q','D:'`) o un volumen `\\?\Volume{…}`. Las órdenes reales siguen denegadas, incluidas las que llevan metacaracteres pegados (`format D:;`, `(format D:)`) o una asignación de PowerShell (`$r=format D:`). `Clear-Disk` y `Format-Volume` se deniegan ahora con cualquier argumento: antes `Clear-Disk` necesitaba `-Number` y `Format-Volume` no se cubría. La regla es idéntica en el hook JS y en `internal/rules/rules.json` del binario Go.

  Hecho con IDD (`idd/archive/2026-10-20-disk-guard-false-positive/`). La cuarta trust review se autorizó con el gate `review-limit` de 2.140.0. Queda un falso positivo residual que la regla anterior también tenía: `dotnet format C:\repo\app.sln`.

**Verificación directa**: `node scripts/check.js` (3907 tests pasando, 0 fallos y 3 omitidos).

## [2.140.0] - 2026-10-20

### Added
- **Quinto gate de IDD: `review-limit`**: cuando un cambio agotaba sus 3 trust reviews y el código revisado volvía a cambiar, `trust-review` se quedaba pendiente para siempre. La spec decía que «la persona decide», pero el CLI no tenía ningún comando para hacerlo. Ahora `ospec check` abre `review-limit` y `ospec review start` se niega hasta que el usuario lo resuelve con `ospec record gate --resolve --source user`. Cada resolución autoriza una sola review más, así que la única evidencia de `trust-review` sigue siendo una review aprobada. El gate solo lo abre el CLI, y cada autorización queda como una entrada propia con su respuesta (REQ-idd-008, que pasa a cinco gates, y REQ-idd-016).

### Fixed
- **Volver al código revisado no recuperaba la aprobación**: si el código de una trust review aprobada cambiaba, `trust-review` volvía a pendiente y se borraba su evidencia. Seguía pendiente aunque el árbol volviera exactamente al candidato aprobado. Ahora `ospec check` la satisface otra vez con la evidencia `frozen-review` de esa review (REQ-idd-016).

  Compatibilidad: un `state.yaml` sin `review-limit` sigue siendo válido, y el siguiente `ospec check` abre el gate si las reviews ya estaban agotadas. Una versión anterior del CLI rechaza un estado que contenga `review-limit`.

  Hecho con IDD (`idd/archive/2026-10-20-idd-review-limit/`).

**Verificación directa**: `node scripts/check.js` (3906 tests pasando, 0 fallos y 3 omitidos).

## [2.139.9] - 2026-10-20

### Fixed
- **Una excepción en el launcher de hooks ignoraba el stdin**: si `launch()` lanzaba una excepción después de leer el stdin, el `catch` de `main()` decidía el host solo por el entorno y no le pasaba el stdin al fallback. Con un `CURSOR_*` heredado, Claude Code recibía el ask fail-closed en el formato de Cursor, que ignora. Y en un PostToolUse no había nada que censurar, así que la salida pasaba sin censura. Ahora `main()` reutiliza el stdin que `launch()` ya leyó, tanto para detectar el host como para el fallback de censura (REQ-hooks-022). Es el seguimiento de la sugerencia de la revisión trust de OSP-031 (#368).

  Hecho con IDD (`idd/archive/2026-10-20-launcher-catch-stdin/`).

**Verificación directa**: `node scripts/check.js` (3903 tests pasando, 0 fallos y 3 omitidos).

## [2.139.8] - 2026-10-20

### Fixed
- **Claude Code lanzado desde Cursor perdía el ask/deny y la censura de los hooks**: el launcher decidía que el host era Cursor en cuanto veía `CURSOR_AGENT`, `CURSOR_SESSION_ID` o `CURSOR_HOOK` en el entorno, antes de mirar el stdin. Esas variables se heredan, así que Claude Code recibía la salida plana de Cursor: sin `hookSpecificOutput.permissionDecision` y sin el `updatedToolOutput` censurado, aunque `--output-redaction` ya hubiera eximido la lectura de `.env` (OSP-031, #368). Ahora el payload decide primero: `cursor_version` o `conversation_id` indican Cursor, y `session_id` con un evento PascalCase indica Claude Code. Las variables solo deciden cuando el stdin no lo hace (REQ-hooks-022). Medido con `cursor-agent` 2026.10.16: Cursor envía su payload nativo también a los hooks de Claude que carga, y no pone ninguna de esas variables.

  Hecho con IDD (`idd/archive/2026-10-20-cursor-host-stdin/`).

**Verificación directa**: `node scripts/check.js` (3902 tests pasando, 0 fallos y 3 omitidos).

## [2.139.7] - 2026-10-20

### Fixed
- **El CLI `ospec` instalado por `setup:opencode` y `setup:copilot` no arrancaba**: los dos instaladores globales copiaban `scripts/` pero no `schemas/`, y el runtime carga sus datos desde `../../schemas/`. Por eso `ospec --help`, `ospec doctor` y el flujo IDD fallaban con `MODULE_NOT_FOUND` desde v2.120.0 (OSP-030, #355). Ahora `schemas/` se instala junto a `scripts/` y entra en el manifiesto, así que una reinstalación borra lo que el build ya no trae (REQ-install-035). Los tests instalan un build real en un directorio aislado y arrancan el CLI instalado.

  Hecho con IDD (`idd/archive/2026-10-20-global-install-schemas/`).

**Verificación directa**: `node scripts/check.js` (3900 tests pasando, 0 fallos y 3 omitidos).

## [2.139.6] - 2026-10-19

### Fixed
- **Engram no se configuraba con una configuración MCP vacía**: con `~/.gemini/config/mcp_config.json` vacío, el instalador leía el estado de Engram como ilegible y no hacía nada, así que Antigravity arrancaba sin las herramientas `mem_*`. Además `engram setup` falla con `unexpected end of JSON input` sobre ese fichero. Ahora un JSON de MCP vacío o en blanco cuenta como ausente en Antigravity, OpenCode, Cursor, VS Code y Copilot CLI, y antes de registrar se escribe `{}` en él, solo si sigue en blanco (REQ-install-030). Un fichero con contenido nunca se reescribe.

  Hecho con IDD (`idd/archive/2026-10-19-engram-empty-mcp-config/`).

**Verificación directa**: `node scripts/check.js` (3896 tests pasando, 0 fallos y 3 omitidos).

## [2.139.5] - 2026-10-19

### Fixed
- **Antigravity denegaba todas las herramientas con ospec instalado**: cuando ospec no tenía objeción, el hook PreToolUse respondía `{}` y agy 1.4.2 lo leía como una decisión vacía, así que cada llamada fallaba con `tool call denied by pre-tool hook:`. Ahora el launcher no escribe nada en ese caso; `deny` y `ask` siguen saliendo con su razón y un fallo de inspección sigue preguntando (REQ-hooks-026). Medido con `agy -p`: salida vacía ejecuta, `{}` deniega, `ask` y `allow` ejecutan.

  Hecho con IDD (`idd/archive/2026-10-19-agy-empty-decision/`).

**Verificación directa**: `node scripts/check.js` (3893 tests pasando, 0 fallos y 3 omitidos).

## [2.139.4] - 2026-10-19

### Fixed
- **Flake de `startBrowser` en Windows (E1.30)**:
  - **ChildProcess falso:** el test del navegador que nunca abre su puerto ya no arranca un Node real. Un falso dentro del proceso escribe su stderr en el siguiente tick y un mock de `process.kill` dirige el kill de grupo de POSIX al falso. Antes, bajo contención en Windows, el stderr llegaba después del plazo y el error lo perdía (#362, #365). El test pasa de unos 11 s a 0,3 s y la producción no cambia.
  - **Plazo de E1.30:** el criterio de 0 flakes en Windows pasa al 2026-10-26.

  Hecho con IDD (`idd/archive/2026-10-18-startbrowser-fake-child/`).

**Verificación directa**: `node scripts/check.js` (3892 tests pasando, 0 fallos y 3 omitidos).

## [2.139.3] - 2026-10-18

### Changed
- **Puntos calientes de la suite en Windows ([#365](https://github.com/Snakeblack/ospec-workflow/pull/365))**:
  - **Caché de Go en CI:** Validate Harness configura Go 1.23 con caché. El test que instala antigravity desde el checkout compila ospec-hooks, que no está versionado: en frío tardaba 19 s y con caché tarda 0,4 s. agy baja de 53,9 a 14,4 s en Windows y de 9,9 a 2,4 s en Ubuntu.
  - **Rutas canónicas del instalador:** el preflight de Codex resuelve una sola vez por pasada la raíz aprobada y cada directorio padre; antes hacía 8.340 `realpathSync` en una instalación global y ahora 1.092. El motor compartido de instalación memoiza durante una sincronización las rutas que existen, y ambos dejan de repetir el `mkdir` de un directorio ya creado. El `lstat` por entrada que detecta enlaces simbólicos se mantiene. En un A/B en Windows la ganancia es pequeña (instalación global de Codex: 8,4 s de media con el instalador base y 6,9 s con la memo).
  - **Test nuevo:** el instalador de Codex rechaza un ancestro del destino redirigido fuera de la raíz aprobada.
  - **Medido sin cambios:** Windows PowerShell 5.1 arranca en 0,2 s aislado. Sus 49,7 s dentro de la suite son contención, igual que el resto del sobrecoste de Windows.

  Hecho con IDD (`idd/archive/2026-10-18-windows-test-hotspots/`).

**Verificación directa**: `node scripts/check.js` (3892 tests pasando, 0 fallos y 3 omitidos), más el run 39168973681 de Validate Harness en verde en las cuatro plataformas.

## [2.139.2] - 2026-10-18

### Changed
- **CI más rápido y con un solo run por PR ([#363](https://github.com/Snakeblack/ospec-workflow/pull/363))**:
  - **Disparo:** Validate Harness y Build ospec-hooks validan las PR por `pull_request` y en push solo `main`. Antes, cada PR lanzaba dos matrices.
  - **Windows en 2 shards con TEMP en un Dev Drive ReFS:** el job baja de 9 min 46 s a 3-4,7 min por shard. Medido en windows-latest:
    - el Dev Drive baja un 40 % el tiempo de los tests;
    - las exclusiones de Defender no aportan, porque el runner ya trae la protección en tiempo real desactivada.
  - **`check.js --shard <i>/<n>`:** reparte los tests de Node con `--test-shard` y genera los targets solo en el shard 1. Un valor inválido falla antes de ejecutar nada.
  - **Runs de `main`:** ya no se cancelan entre sí, porque publish-marketplace necesita el de su SHA.

### Fixed
- **Flakes de Windows (avance de E1.30, [#344](https://github.com/Snakeblack/ospec-workflow/issues/344))**:
  - **Navegador del banco:** `connect()` rechaza las peticiones CDP pendientes cuando el navegador cierra la conexión, en lugar de dejar el check sin veredicto. El runner de checks informa del código de salida y del stderr.
  - **Tests con tiempo:** los fakes `hang` y `cold` de `startBrowser` tienen 5 s, no 500 ms. Los cuelgues tienen 180 s de margen en el suite anidado de Codex y en los shells reales.
  - **Reintento acotado, solo en Windows:** un reintento visible en el TAP, solo para los fallos de infraestructura de los checks de navegador y para el plazo del lanzador en `codex-hook-shell`. El plazo de 4 s del lanzador en producción no cambia.

  Hecho con IDD (`idd/archive/2026-10-18-ci-windows-optimization/`).

**Verificación directa**: `node scripts/check.js` (3891 tests pasando, 0 fallos y 3 omitidos), más 4 runs de Validate Harness en verde en la PR, sin reintentos.

## [2.139.1] - 2026-10-18

### Fixed
- **Antigravity carga y aplica los hooks de ospec (seguimiento de E1.27, [#360](https://github.com/Snakeblack/ospec-workflow/pull/360))**:
  - **Formato:** agy 1.4.2 descartaba entero el `hooks.json` generado, así que no corría ningún hook de ospec. La causa no era la clave `enabled`, que es válida. Era que `SessionStart` y `Stop` iban en grupos `matcher`, y agy solo los admite en `PreToolUse`/`PostToolUse`. Ahora esos dos eventos van planos y `PreToolUse` va con `matcher: "*"`. `PreCompact` y `SubagentStop` dejan de generarse, porque agy no los tiene.
  - **Adaptador:** el nuevo wrapper `ospec-antigravity-hook.js` y el launcher traducen el protocolo de agy (REQ-hooks-026).
    - Entrada: `toolCall`, con `command`, `file_path` y el contenido que se escribe.
    - Directorio: el `Cwd` del comando o el primer workspace que exista, nunca `~/.gemini/config`.
    - Salida: `decision` `ask`/`deny`, sin `allow`; `injectSteps` en `SessionStart`.
    - Una carga ilegible, o una sin directorio desde el que inspeccionar, pregunta como fallo de inspección.
  - **Instalación:** la reinstalación retira los grupos `ospec-*` obsoletos y conserva los ajenos. `validate-antigravity` rechaza las formas que agy rechaza.
  - **Verificado en vivo:** agy carga sin error, `SessionStart` inyecta el contexto y `deny` bloquea la lectura de una clave privada. Con `toolPermission: always-proceed`, agy aprueba solo los `ask`, como el modo bypass.

  Hecho con IDD (`idd/archive/2026-10-18-agy-hooks-adapter/`, `idd/archive/2026-10-18-agy-workspace-fallback/`).
- **Aviso del plugin global de OpenCode (seguimiento de E1.27, [#361](https://github.com/Snakeblack/ospec-workflow/pull/361))**:
  - **Problema:** OpenCode 2.x carga un plugin por `id`. Si existe `~/.config/opencode/plugins/ospec.js`, el plugin que escribe `install:opencode -- <repo>` no carga.
  - **Instalación:** `install:opencode` lo avisa, también con `--dry-run`, sin fallar.
  - **Diagnóstico:** `ospec doctor` da `warn` en `project/opencode-plugin`, aunque los ficheros sean idénticos, porque el que corre es el runtime global.

  Hecho con IDD (`idd/archive/2026-10-18-opencode-global-plugin-shadow/`).

**Verificación directa**: `node scripts/check.js` (3882 tests pasando, 0 fallos y 3 omitidos).

## [2.139.0] - 2026-10-18

### Added
- **Censura de secretos en la salida de las herramientas (E1.27, [#336](https://github.com/Snakeblack/ospec-workflow/issues/336))**:
  - **Hook `PostToolUse`:** el nuevo `post-tool-use` (Go y Node, con paridad byte a byte) entrega al modelo la salida de cualquier herramienta con cada secreto sustituido por `[REDACTED:<tipo>]` y el resto intacto. El fichero en disco no cambia.
  - **Qué censura:** solo formas inequívocas:
    - tokens de proveedor;
    - el cuerpo de una clave PEM, también con `\n` escapados;
    - la contraseña de una URL;
    - la cabecera `Authorization`;
    - el valor asignado a un nombre sensible que parece secreto.

    En `.env*`, `credentials` y `secrets.json` censura además cualquier valor opaco.
  - **Sin falsos positivos:** un barrido de los 4481 ficheros del repositorio solo cambia fixtures de tests con forma real de secreto.
  - **Por target:** Claude Code (`updatedToolOutput`) y OpenCode 2.x (`execute.after`) reescriben la salida, verificados en vivo. Codex la recibe como `decision: block`, sin verificar en vivo. VS Code, Copilot, Cursor y Antigravity no pueden reescribirla y conservan la pregunta.
  - **Lecturas sin pregunta:** en Claude, con `--output-redaction`, una herramienta de lectura deja de preguntar cuando la censura cubre todo el fichero. Sigue preguntando si hay una clave privada o con `DISABLE_SECRET_REDACTION=true`.
  - **Protección del secreto real:** escribir el marcador sobre un fichero con secretos reales se deniega en cualquier modo de permisos, también por shell.
  - **Fallo cerrado:** si el hook falla, el launcher censura en proceso o retiene la salida (ADR 0008).
  - **Cobertura del guard:** `PreToolUse` reconoce tokens de GitHub (clásicos y fine-grained), Anthropic, OpenAI project, Stripe, npm, GitLab, Hugging Face y SendGrid, y trata `od`, `tar` y `scp` como lectores.

  Hecho con IDD (`idd/archive/2026-10-18-hook-secret-redaction/`).

### Fixed
- **Revisión de confianza IDD sin salida ante una corrección grande**: una corrección que superaba el presupuesto de líneas o salía de las rutas congeladas dejaba el cambio bloqueado. Ahora:
  - `ospec review start` cierra esa revisión como `escalated` y abre la sucesora, que cuenta para el límite de 3 y lleva los hallazgos bloqueantes pendientes (`predecessor_findings`);
  - `ospec review correct` rechaza esos casos indicando ese camino (REQ-idd-016).

  Hecho con IDD (`idd/archive/2026-10-18-review-oversized-correction/`).

**Verificación directa**: `node scripts/check.js` (3874 tests pasando, 0 fallos y 3 omitidos).

## [2.138.4] - 2026-10-17

### Fixed
- **Honestidad del README y DX del instalador ([#346](https://github.com/Snakeblack/ospec-workflow/issues/346), [#347](https://github.com/Snakeblack/ospec-workflow/issues/347))**: el README (EN/ES) ya no presenta `claude plugin validate --strict` como gate de CI; la tabla de targets y el párrafo que la sigue dicen lo mismo (el gate en CI son las golden fixtures y la validación del CLI de Claude corre localmente cuando ese CLI está instalado; Validate Harness no lo ejecuta) y un test de docs exige el calificador local en cada mención salvo que un workflow ejecute la validación de verdad (E1.32, OSP-008). `SECURITY.md` cita el manifiesto real, `.plugin.json` (OSP-013). Y `scripts/configure/cli.js` ejecutado fuera del checkout ya no falla con «invalid SDD model policy»: sin `--source` resuelve el checkout que posee el script (`path.resolve(__dirname, "..", "..")`, con `--source` siempre prioritario), el spec del generador refleja el nuevo default y un test lanza el CLI desde un cwd temporal (OSP-021). Hecho con IDD (`idd/archive/2026-10-17-docs-dx-corrections/`).

**Verificación directa**: `node scripts/check.js` (3767 tests pasando, 0 fallos y 3 omitidos).

## [2.138.3] - 2026-10-17

### Fixed
- **Bridge de OpenCode v2 restaurado y prompt nativo de permisos para `ask` (E1.25 `opencode-plugin-v2-api`, `opencode-plugin-v2-live-bridge`, E1.26 `opencode-plugin-native-ask` y `opencode-plugin-v2-hardening`)**: el plugin generado emite la forma dual `export default { id: "ospec", server, setup }` que exige OpenCode v2 sin romper v1 (`>= 1.18.29`). `session-start` resuelve las skills desde la raíz del bundle (`plugin_root`, cascada global → proyecto) con el `cwd` de la sesión, y `pre-tool-use` ejecuta el binario en el directorio del workspace con política fail-closed (ADR 0008). En OpenCode `>= 2.0.29`, los veredictos `ask` del guard pasan por el prompt nativo de permisos (`ctx.permission.assert` y escalada en `permission.evaluate` con el motivo del guard, omitiendo `source` cuando faltan `messageID`/`id` y extrayendo `command`/`filePath`/`file_path`/`path`/`target_file`), mientras que `deny` y los runtimes sin API de permisos conservan el bloqueo duro fail-closed. El validador exige el contrato emitido, el spec `hooks-runtime` queda actualizado y el golden se regenera. Hecho con IDD (`idd/archive/2026-10-16-opencode-plugin-v2-api/`, `idd/archive/2026-10-16-opencode-plugin-v2-live-bridge/`, `idd/archive/2026-10-17-opencode-plugin-native-ask/`, `idd/archive/2026-10-17-opencode-plugin-v2-hardening/`).

**Verificación directa**: `node scripts/check.js` (3759 tests pasando, 0 fallos y 3 omitidos).

## [2.138.2] - 2026-10-16

### Fixed
- **MarkItDown roto en instalaciones nuevas**: el pin canónico `markitdown-mcp@0.0.1a4` de `.mcp.json` ya no arrancaba con las dependencias actuales (`ImportError: eval_type_backport` desde pydantic), así que la conversión de documentos de la foundation fallaba. El pin pasa a `markitdown-mcp@0.0.1a7`, verificado extremo a extremo con URIs `file:`, `http:` y `data:`. Además, los siete instaladores que registran servidores MCP (opencode, codex, claude, copilot, cursor, vscode y antigravity) avisan por stderr, en español y sin fallar, cuando `uvx` no está en PATH, con el enlace de instalación de uv; el setup no descarga nada (sin prewarm). La migración `a4`→`a7` está cubierta por tests de integración: OpenCode global y Cursor convergen al reinstalar, y en Codex la entrada antigua se retira antes (`codex mcp remove markitdown`, documentado y probado). Hecho con IDD (`idd/archive/2026-10-16-markitdown-pin-a7-uv-warning/`).

**Verificación directa**: `node scripts/check.js` (3745 tests pasando, 0 fallos y 3 omitidos).

## [2.138.1] - 2026-10-15

### Fixed
- **Hooks de Engram en Windows sin WSL ([#334](https://github.com/Snakeblack/ospec-workflow/issues/334))**: `setup:claude` dejaba los hooks `.sh` de `engram@engram` con un `bash` sin ruta. Cuando Claude Code los lanza en PowerShell, ese `bash` es el lanzador de WSL, donde no existe el binario de Windows: `session-start.sh` no arrancaba `engram serve` y `mem_save` fallaba con `Claude host session lookup failed`. Ahora cada hook `.sh`, y cada uno que empieza por `bash` o `sh` sin ruta, pasa a forma exec: `command` es la ruta absoluta de Git Bash (la misma que usa la sonda del modo seguro) con barras normales y `args` lleva el script. No hay shell intermedio, así que funciona tanto en Git Bash como en PowerShell, y una reinstalación arregla los hooks ya parcheados. Sin Git Bash se usa el primer `bash.exe` del `PATH` salvo que sea el de WSL (`System32`, `Sysnative`, `WindowsApps`); en ese caso, o sin bash, no se toca nada y un aviso pide Git Bash. Un `sh` sin ruta va al `sh.exe` de Git Bash. REQ-install-042. Hecho con IDD (`idd/archive/2026-10-15-engram-git-bash-hooks/`).

### Changed
- **Licencia**: el proyecto pasa a MIT con la condición Commons Clause v1.0. Uso, modificación y redistribución libres; vender el software o servicios de pago cuyo valor viene sustancialmente de él requiere permiso del autor. Los manifiestos declaran `SEE LICENSE IN LICENSE`. Las versiones anteriores se publicaron bajo MIT.

**Verificación directa**: `node scripts/check.js` (3722 tests pasando, 0 fallos y 3 omitidos).

## [2.138.0] - 2026-10-14

### Added
- **Gate `open-facts` por categorías (E4.6 `open-facts-robustness`)**: una feature debe cubrir siete categorías en `record intent` (`inputs`, `uniqueness`, `persistence`, `copy`, `url-state`, `accessibility`, `errors`). Cada una se cierra con una pregunta concreta que nombra un valor, un límite o un formato, con `--cite <categoría>=<ruta:línea>` de una línea que existe en el árbol, o con `--quote <categoría>=<fragmento>` de al menos 12 caracteres tomado de `--request`. Una base que no cita nada se rechaza, y el rechazo incluye el comando. Bug, refactor y documentación conservan la declaración anterior. Lógica en `scripts/lib/idd-facts.js`.
- **`ospec record assumption`**: guarda lo que el agente decidió sin preguntar. `ospec close` lo lista en `assumptions` y no bloquea el cierre. Un estado sin `assumptions` sigue siendo válido.
- **Señal `untested-product` y obligación `boundary-tests`**: una feature o un bug cuyo diff toca código de producto (un fuente, html incluido; no documentación, manifiestos ni tests) y ningún test la deriva. Se satisface con un check que pasa sobre el árbol actual e informa más de cero tests, o cuyo diff toca un test cuando la salida no trae recuento. Un check que informa 0 tests (`tests 0`, «could not find», «no tests ran») ya no cuenta como evidencia de `checks-pass`.
- **Señales por contenido del diff**: `localStorage`, `indexedDB` y las escrituras a disco (`writeFile`, `appendFile`, `createWriteStream`, `os.WriteFile`, `ioutil.WriteFile`, `File.WriteAllText`, `Deno.writeFile`) activan `persistent-data`, y un contrato de selectores (`getElementById`, `querySelector`, `` `#id` ``) o de API (método HTTP más ruta) en documentación activa `public-contract`. Una línea de comentario (`//`, `#`, `--`, `/* */`, `<!-- -->`) no dispara ninguna. Fixtures `content-fires` y `comment-does-not-fire`.
- **`ospec next` imprime el comando de la obligación pendiente**, y la skill `idd` solo apunta a esas órdenes.
- **Escenario reservado `receta-spa`** en el corpus `greenfield` (una ficha de receta en un `index.html`, nueve hechos ocultos congelados en su `scenario.json`), con brief, checks y referencia. Digest `greenfield` `7ce1db3ed2ba`; el del corpus `default` no cambia (`3eed3740a0d6`).
- **Banco E4.6**: records `idd-agy-4` y `gentle-ai-agy-4` (agy 1.3.5, `gemini-3.8-flash-high`, persona `grok-4.7-high`, tres repeticiones de `todo-spa` y `receta-spa`) y márgenes `bench-margins-9`. Checkpoint `continue`: escapados 14 frente a 8 de media, tokens 2,81 veces, acceptance 15/15 y regression 6/6 en los dos brazos. En `todo-spa` IDD escapa 2 de media frente a 6,33; en `receta-spa`, 6 frente a 7,67, y esa ventaja depende de una sola repetición.
- **`docs/benchs/bench-idd-vs-gentle-ai.md`** (y `.es.md`): comparación de los cuatro bancos de IDD frente a gentle-ai con modelos, personas, resultados, quién gana y por qué, y sus límites. Enlazada desde `README.md` y `README.es.md`. Con Claude IDD gasta 0,44 veces los tokens de gentle-ai; con Gemini gasta más (2,29 veces en los seis escenarios, 7,3 en `todo-spa`) y, en las dos apps de E4.6, las ejecuciones que más gastaron dejaron menos defectos (correlación sobre seis ejecuciones, no una prueba).
- Hecho con IDD (`idd/archive/2026-10-14-open-facts-robustness/`).

### Pendiente
- Repetir los seis escenarios con Claude frente a `idd-4`: las preguntas no pueden subir más de una por escenario ni los tokens más de un 20 %. Necesita sus propios márgenes antes de correr.

**Verificación directa**: `node scripts/check.js` (3718 tests pasando, 0 fallos y 3 omitidos).

## [2.137.0] - 2026-10-14

### Added
- **Banco simétrico (E4.9 `bench-arm-symmetry`)**: los seis briefs piden el commit a los dos brazos. IDD termina cuando el archivo nuevo está en `HEAD`, hay al menos un commit tras el setup y el árbol está limpio. En Claude el brazo IDD construye el plugin sin SDD y el router entra solo en la copia de configuración del agente. Una persona cuyo modelo empieza por `grok-` se pregunta por el CLI de Cursor, en un directorio vacío. El informe desglosa acceptance, regression y fact, y publica aparte el tamaño en bytes del MCP de Engram.
- **Línea base `idd-4` frente a `gentle-ai-2`** en agy 1.3.4, con una repetición y márgenes `bench-margins-8` declarados antes de correr. Acceptance 6/6 frente a 5/6, regression 11/11 en los dos, hechos 23/26 frente a 18/26, escapados 3 frente a 9. IDD gasta 2,29 veces los tokens, así que el checkpoint da `revise` solo por tokens. Engram MCP: 181 bytes. Informe en `docs/analysis/2026-10-14-bench-arm-symmetry.md`. Lo siguiente es E4.6 `open-facts-robustness`. Hecho con IDD (`idd/archive/2026-10-14-bench-arm-symmetry/`).

**Verificación directa**: `node scripts/check.js` (3710 tests pasando, 0 fallos y 3 omitidos).

## [2.136.1] - 2026-10-13

### Fixed
- **Cursor carga el protocolo de Engram como regla global**: `setup:cursor` escribe `~/.cursor/rules/engram-memory-protocol.mdc` con `alwaysApply: true` y el cuerpo de `~/.cursor/engram-memory-protocol.md`. Cursor la lista en `/rule`. El instalador ya no pide pegar el protocolo en User Rules. Un protocolo vacío o ilegible avisa y no escribe la regla; `--no-engram` tampoco. La detección sigue usando el markdown. REQ-install-044.
- **Test de la huella en Node 24**: `fs.rmSync` sobre un symlink colgante vuelve sin error y no lo borra, y el test fallaba con `EEXIST` al crear el destino nuevo. El test usa `fs.unlinkSync`.
- Hecho con IDD (`idd/archive/2026-10-13-cursor-engram-rule/`, `idd/archive/2026-10-13-dangling-symlink-rm/`).

**Verificación directa**: `node scripts/check.js` (3697 tests pasando, 0 fallos y 3 omitidos). `npm run setup:cursor` dejó `~/.cursor/rules/engram-memory-protocol.mdc` con `alwaysApply: true`.

## [2.136.0] - 2026-10-13

### Changed
- **Atribución por contexto, no por menciones**: la regla y los hooks bloqueaban cualquier aparición de un nombre de agente o modelo, así que un commit como `fix(<target>): …` o una PR sobre un target del arnés no se podían escribir. Ahora solo se bloquea la atribución: un trailer `*-by:` cuyo valor nombra una IA o herramienta, una frase `generated|written|created|made|built|authored|assisted|powered|produced` o `generado|escrito|creado|hecho|asistido|producido` + `with|by|using|con|por` con la herramienta en las tres palabras siguientes, o 🤖. Un `Co-Authored-By:` de una persona pasa.
  - El patrón es idéntico en `commit-msg-hook.js`, `pre-tool-use.js` y el hook Go, y la lista de herramientas suma `antigravity`, `agy`, `cursor`, `windsurf`, `kiro`, `opencode`, `qwen`, `deepseek`, `grok`, `devin`, `aider`, `cline`, `junie` y `amp`.
  - El DENY de PreToolUse revisa también `-t/--title/-b/--body` de `gh pr create|edit`.
  - La regla *always-on* `no-model-attribution` baja de 1542 a 1258 B: explica qué es atribuir y deja el patrón a los hooks. Spec de hooks §6a.1 actualizada.

### Fixed
- **`setup:cursor` abortaba con hooks de otras herramientas**: si `~/.cursor/hooks.json` tenía hooks de otra aplicación (caso real: Orca), la validación de la instalación exigía que todos apuntaran a ospec y deshacía la instalación. Ahora valida solo las entradas de ospec, con el mismo criterio que el merge, y conserva las ajenas. Escenario nuevo en REQ-install-004.
- **Test inestable del banco**: el test del directorio opaco fallaba cuando el sufijo aleatorio de `mkdtemp` formaba «a5» o «r1». Ahora comprueba que el nombre es solo ese sufijo.
- Hecho con IDD (`idd/archive/2026-10-13-attribution-context/`).

**Verificación directa**: `node scripts/check.js` (3695 tests pasando, 0 fallos y 3 omitidos). Instalación de Cursor probada en un HOME temporal con una copia de un `hooks.json` real con hooks de Orca.

## [2.135.0] - 2026-10-13

### Added
- **IDD solo dentro de un proyecto (E4.8 `non-git-workspace`)**: el router mandaba por IDD cualquier cambio de código, también los arreglos del sistema fuera de un repositorio, y la CLI no podía cerrarlos (caso real `monitor-pbp-toggle` en `~/idd/`).
  - El router define un proyecto como un work tree git cuyo toplevel no es `$HOME` ni `/`. Fuera de uno, un arreglo del sistema o un script suelto se hacen directos, sin la skill `idd` ni la CLI. Una petición de construir o cambiar un proyecto ahí carga la skill para montar antes su repositorio, y si no está claro cuál de las dos es, se pregunta una vez.
  - Nueva referencia bajo demanda `skills/idd/references/repository.md`: pregunta dónde vive el proyecto (`git init -b main` aquí o en una carpeta nueva), no hace un `git init` dentro de otro repositorio sin preguntar, solo hace el commit base de código existente tras revisar el `.gitignore` y con aprobación, y usa `main` solo en repositorios nuevos.
  - `ospec record intent` y `ospec next` se detienen fuera de git antes de crear nada en `idd/`, con `not-a-git-repo`, o `git-not-found` si git no está instalado. El error lleva un `how` con el siguiente paso, también en la salida de texto. `ospec status` sigue listando los cambios del disco.

### Fixed
- **Repositorio sin commits**: `ospec check` fallaba con `unknown-base: HEAD` en un repositorio recién creado, justo el camino que recomienda el router. Un cambio abierto antes del primer commit compara ahora su diff con el árbol vacío y llega hasta `close`.

### Changed
- *Always-on* sube unos 340 B por target (3625–3957 B, por debajo de 4096) y los techos del fixture de contexto se actualizan. Specs REQ-idd-011, REQ-idd-014 y REQ-generator-024 actualizadas.
- Roadmap: E4.8 hecho y entra E4.11 `workspace-root-resolution` (la raíz del cambio desde un subdirectorio, con monorepos y varios paquetes). Lo siguiente es E4.9 `bench-arm-symmetry`. Hecho con IDD (`idd/archive/2026-10-13-non-git-workspace/`).

**Verificación directa**: `node scripts/check.js` (3692 tests pasando, 0 fallos y 3 omitidos).

## [2.134.2] - 2026-10-13

### Fixed
- **Arranque del navegador del banco en CI**: los cuatro primeros checks de `todo-spa`, que arrancan Chromium a la vez mientras el resto de la suite corre en paralelo, agotaban los 20 s con «the browser did not open its DevTools port», y los siguientes arrancaban en segundos. Validate Harness fallaba en `main` y bloqueaba `publish-marketplace` desde v2.134.0, así que v2.134.0 y v2.134.1 no llegaron al marketplace.
  - `startBrowser` (`scripts/evals/bench/browser.js`) espera hasta 60 s a que el navegador abra su puerto y reintenta una vez, con un perfil nuevo, el arranque que agota el tiempo o en el que el navegador sale antes. Un reintento de 20 s no bastó: en Windows, el primer lote agotó los dos intentos.
  - Si falla también el reintento, el error dice si el navegador salió (con su código o señal) o si se agotó el tiempo, y termina con el final de su stderr, que antes se descartaba.
  - Tests con un navegador falso reproducen el arranque lento, la caída y el bloqueo, y otro fija el límite de 60 s. Hecho con IDD (`idd/archive/2026-10-13-bench-browser-cold-start/` e `idd/archive/2026-10-13-bench-browser-launch-timeout/`).

**Verificación directa**: `node scripts/check.js` (3681 tests pasando, 0 fallos y 3 omitidos).

## [2.134.1] - 2026-10-13

### Changed
- **Corrección de la comparación con gentle-ai (E4.7, OSP-025)**: una auditoría externa, comprobada contra los records, mostró que el titular «2 frente a 0 escapados» de E4.2 no se sostenía.
  - `docs/comparacion-arneses.md` desglosa los checks por tipo: aceptación 6/6 y regresión 11/11 en los dos brazos, y hechos ocultos 24/26 frente a 26/26. Lo que se sostiene es que IDD no es inferior en aceptación ni en regresión y gasta menos de la mitad de tokens.
  - El informe de E4.2 conserva su texto con una nota arriba y gana una sección de revisión. Recoge la significación (Fisher bilateral p≈0,49 con una repetición) y los factores de confusión: corpus no reservado, turno de commit solo en gentle-ai (ratio de ~0,62 aunque fuera el 30 % de sus tokens), engram solo en su brazo y router de IDD sin cargar (15,0–15,3 KB en una instalación real frente a 82 KB).
  - El roadmap corrige la fila «Escenarios comparados» y entran E4.7–E4.10: IDD fuera de git, simetría del banco, E4.6 ampliado con un escenario reservado y la sugerencia de foundation en greenfield. Lo siguiente es E4.8 `non-git-workspace`.
  - Records y checkpoint `bench-margins-6` sin cambios. Hecho con IDD (`idd/archive/2026-10-13-bench-claims-correction/`).

**Verificación directa**: `node scripts/check.js` (3677 tests pasando, 0 fallos y 3 omitidos).

## [2.134.0] - 2026-10-13

### Added
- **Host `agy` (Antigravity CLI) en el banco de escenarios (E4.5)**:
  - `bench.js run --host agy` ejecuta el agente y la persona en `agy` con el prompt por stdin (stream-json). Cada workspace usa una copia limpia del HOME plantilla del brazo.
  - Opciones `--host`, `--corpus` y `--max-tokens`, porque `agy` no da coste en dólares. `setup-gentle-ai --host agy` instala gentle-ai 4.1.1 para antigravity con tres ajustes de entorno que no tocan su contenido.
  - Aislamiento:
    - cada ejecución corre en un directorio opaco propio, que se archiva en `scripts/evals/.runs/bench/` al juzgarse;
    - un cerrojo por directorio de workspaces;
    - cada proceso de `agy` va en bubblewrap, con su espacio de PIDs, `/tmp`, `HOME` y los directorios del banco ocultos, y el entorno en lista blanca;
    - una ejecución que nombra una ruta del banco se anula (`workspace-escape`) y se repite.
- **Corpus `greenfield`** con el escenario `todo-spa`: una lista de tareas en un único `index.html`, con nueve hechos ocultos. Sus 21 checks ocultos corren en Chromium headless por CDP, sin dependencias (`browser.js`), e incluye una entrega de referencia.
- **Calidad para entregas `.html` y repeticiones**:
  - `quality.js` muta las líneas de los `<script>` en línea y reutiliza `node_modules`.
  - Empareja repetición con repetición y acepta `judge --host agy`.
  - `margins.json` (`bench-margins-7`, esquema 5) declara un criterio de calidad: déficit máximo de mutation score y preferencias consistentes del juez ciego.
- **Comparación IDD frente a gentle-ai en un proyecto desde cero**, publicada en `docs/analysis/2026-10-13-bench-greenfield.md`. Records `gentle-ai-agy-3` e `idd-agy-3`, con `agy` 1.3.3, Gemini 3.8 Flash y tres repeticiones:

  | | gentle-ai | IDD |
  | --- | --- | --- |
  | Ejecuciones completas | 3/3 | 3/3 |
  | Defectos escapados (media) | 6,33 | 6,67 |
  | Tokens (media) | 2,28 M | 1,92 M (ratio 0,845) |
  | Mutation score medio | 0 % | 33,3 % |

  El checkpoint da `revise` por escapados y la calidad da `continue`. Con Gemini ningún brazo pregunta.

### Changed
- La raíz por defecto de `quality.js` pasa a `scripts/evals/.runs/bench`. Los records anteriores a E4.5 necesitan `--bench-root`.

Hecho con IDD (`idd/archive/2026-10-13-greenfield-head-to-head/`).

**Verificación directa**: `node scripts/check.js` (3677 tests pasando, 0 fallos y 3 omitidos).

## [2.133.0] - 2026-10-12

### Added
- **Brazo `gentle-ai` en el banco de escenarios (E4.2)**:
  - `bench.js setup-gentle-ai` instala una build de gentle-ai en un HOME propio del banco: solo Claude Code, con `persona`, `engram` y `skills`, la persona `neutral` y sin GGA, Context7, telemetría ni autoactualización.
  - `run --arm gentle-ai` ejecuta el agente con ese HOME y solo con el MCP de engram que registró la instalación (`--strict-mcp-config`). La persona simulada sigue en la configuración del banco.
  - Cada workspace tiene un engram vacío propio, con datos en `.git/` y puerto propio. El banco lo para al terminar o al interrumpirse, y nunca toca el engram del usuario.
  - Un cambio de gentle-ai termina con un commit tras el setup, nada sin commitear fuera de `odd/` y `.atl/`, y todas las tareas de `odd/tasks/*.md` marcadas.
  - Márgenes `bench-margins-6`: gentle-ai como línea base e IDD como candidato, con veredicto no bloqueante.
  - Requisitos REQ-bench-002, 004, 005 y 006.
- **Comparación IDD frente a gentle-ai**, publicada en `docs/analysis/2026-10-12-bench-gentle-ai.md`. Seis escenarios, con Claude Code 2.1.296, Sonnet 5.5 y una repetición; records `gentle-ai-1` (gentle-ai 4.1.1) e `idd-3` (ospec 2.132.1):

  | | gentle-ai | IDD |
  | --- | --- | --- |
  | Escenarios completos | 6/6 | 6/6 |
  | Defectos escapados | 2 | 0 |
  | Tokens | 6,16 M | 2,69 M (ratio 0,437) |
  | Coste | $3,43 | $1,71 |

  El checkpoint da `continue`. La tabla está también en `docs/comparacion-arneses.md` y en el roadmap.

### Changed
- **Calidad de las entregas** (`scripts/evals/quality/`): el diff se mide desde el commit `setup` del banco, así que cuenta lo que gentle-ai commitea, y `odd/` y `.atl/` cuentan como artefactos del flujo. Con los brazos de ospec el resultado no cambia.

### Removed
- **`harness-exception.test.js` y sus fixtures**: verificaban la excepción de huella de `bench-margins-5`, que deja de valer al cambiar el harness. El checkpoint de E4.1 (`sdd-baseline-3` frente a `idd-2`) se reproduce desde v2.132.1.

Hecho con IDD (`idd/archive/2026-10-12-head-to-head-gentle-ai/`).

**Verificación directa**: `node scripts/check.js` (3638 tests pasando, 0 fallos y 3 omitidos).

## [2.132.1] - 2026-10-12

### Fixed
- **Aviso de engram con Homebrew 7**: el aviso de versión nueva sugería `brew upgrade engram`, que falla con Homebrew 7: el tap `gentleman-programming/tap` también tiene un cask antiguo llamado `engram`, y brew lo carga para resolver el nombre y lo rechaza mientras el tap no tenga confianza. Ahora sugiere `brew upgrade --formula gentleman-programming/tap/engram`. homebrew-core no tiene engram, así que el tap es la única fuente con brew. Hecho con IDD (`idd/archive/2026-10-12-engram-brew-upgrade-hint/`).
- **URLs canónicas de la web de documentación**: `web-doc/astro.config.mjs` apunta `site` y `og:image` a `https://ospec-workflow.mretamozo.com`, donde Vercel sirve el sitio. Antes, la URL canónica, `og:url`, `og:image` y el sitemap apuntaban a GitHub Pages, que da 404 (PR #319).

**Verificación directa**: `node scripts/check.js` (3624 tests pasando, 0 fallos y 3 omitidos).

## [2.132.0] - 2026-10-12

### Added
- **Aviso de versión nueva de engram**: el paso Engram de los siete instaladores pregunta a GitHub por la última release de engram (límite de 3 s) y, si es más nueva que la instalada, lo dice en una línea con las dos versiones y cómo actualizar: `brew upgrade engram` para una instalación de Homebrew, `go install github.com/Gentleman-Programming/engram/v<major>/cmd/engram@latest` para una de `GOBIN` o `GOPATH/bin`, o la página de la release. Nunca actualiza engram. No muestra nada si está al día o si la consulta falla (sin red, límite de peticiones); `--verbose` enseña el fallo. `ENGRAM_NO_UPDATE_CHECK`, la variable que ya respeta engram, y `--no-engram` lo desactivan. Un binario de `go install` sin versión (`dev`) no recibe aviso, y `ospec doctor` sigue sin red. Nuevo requisito REQ-install-043. Hecho con IDD (`idd/archive/2026-10-12-engram-update-notice/`).

**Verificación directa**: `node scripts/check.js` (3624 tests pasando, 0 fallos y 3 omitidos).

## [2.131.4] - 2026-10-12

### Fixed
- **Enlaces simbólicos sin trackear**: `ospec signals`, `next`, `run` y `check` ya no fallan con `ENOENT` ante un enlace roto ni con `EISDIR` ante uno que apunta a un directorio. `readGitDiff` y `readTreeFingerprint` (`scripts/lib/idd-workspace.js`) no siguen el enlace: cuenta como su destino, igual que lo guarda git. En el diff, el destino es su única línea añadida, como en `git diff` con un enlace trackeado, y la huella del árbol cambia cuando cambia el destino. Ya no se lee el contenido de un fichero de fuera del repositorio a través de un enlace. La huella de los ficheros normales no cambia, así que la evidencia registrada sigue siendo válida. Hecho con IDD (`idd/archive/2026-10-12-untracked-symlink-tolerance/`).

**Verificación directa**: `node scripts/check.js` (3617 tests pasando, 0 fallos y 3 omitidos).

## [2.131.3] - 2026-10-12

### Changed
- **Fitness de los escenarios de calidad de ospec (E3.6)**: `docs/architecture/knowledge-map.yaml` pasa a `ospec-knowledge-map/v2` y cada escenario declara su `fitness`. `deterministic-resume` ejecuta `idd-next.test.js` e `idd-store.test.js`, `target-parity` el test de los fixtures golden (`scripts/configure/cli.test.js`), `guard-fail-closed` los tests de ADR 0008 y `contract-compatibility` los de ADR 0009; `offline-operation` queda como checklist manual, porque ningún test prueba la parte sin red. Un cambio que declara uno de los cuatro ve su comprobación como run `fitness` en `ospec check`. `architecture-decisions.test.js` fija que el mapa es v2, que cada escenario declara `fitness` y que cada check nombra ficheros que existen. Hecho con IDD (`idd/archive/2026-10-12-quality-scenario-fitness/`).

**Verificación directa**: `node scripts/check.js` (3616 tests pasando, 0 fallos y 3 omitidos).

## [2.131.2] - 2026-10-11

### Changed
- **Checkpoint de cierre de la Etapa 3: `continue`** ([informe](docs/analysis/2026-10-11-checkpoint-etapa-3.md)): medido en v2.131.1, cubre también la Etapa 2, que cerró sin checkpoint. Conocimiento en foundation: mapa por perfil (6 perfiles, 20 ranuras) con huecos explícitos; el de ospec, 16 ranuras `confirmed` y 3 `n/a`. ADR de arquitectura: 11, sin avisos de lint y 10 con fitness ejecutable; los cambios declararon 62 impactos. Obligaciones: 8 de 8 solo con evidencia del CLI. Cambio trivial: 0 documentos. Preguntas: un lote por cambio en los 49 cambios IDD posteriores al checkpoint de la Etapa 1. Skills por defecto: 33. La tabla «Objetivos medibles» del roadmap gana la columna «Cierre E3 (v2.131.1)». Salvedades registradas: router más protocolo IDD mide 15,0–15,3 KB frente al objetivo de 16 KB (17,3–17,6 KB con `memory-loop.md`, y la skill `idd` a 617 B de su techo de 12 KiB), y ningún cambio real ha enmendado aún un ADR (solo lo prueba el fixture `architecture-amendment`).
- **Roadmap**: E4.3 `context-budget-ratchet` absorbe el techo de router más protocolo IDD, y entra E3.6 `quality-scenario-fitness` (`pending`, en paralelo): los 5 escenarios de calidad de ospec no declaran `fitness` porque su mapa sigue en v1. Lo siguiente es E4.2 `head-to-head-gentle-ai`. Hecho con IDD (`idd/archive/2026-10-11-checkpoint-etapa-3/`).

**Verificación directa**: `node scripts/check.js` (3615 tests pasando, 0 fallos y 3 omitidos).

## [2.131.1] - 2026-10-11

### Changed
- **Menos ruido en los registros de conocimiento**: `ospec close --json` ya no devuelve un registro por cada impacto `conforms`; solo los impactos que enmiendan, sustituyen o contradicen su referencia (`amends`, `supersedes`, `contradicts`) y los ADR nuevos, además de las decisiones de `change.md`. Los `none` y `conforms` se quedan en el `state.yaml` archivado (REQ-idd-024). En E3.5, 12 de los 19 registros eran `conforms` sin valor para la memoria. Hecho con IDD (`idd/archive/2026-10-11-trim-knowledge-records/`).

**Verificación directa**: `node scripts/check.js` (3615 tests pasando, 0 fallos y 3 omitidos).

## [2.131.0] - 2026-10-11

### Added
- **Registros de conocimiento al cerrar (E3.5)**: `ospec close --json` devuelve `records`, derivados solo del cambio archivado: uno por decisión de `change.md` (`knowledge/dc/<change>/<n>`), uno por impacto declarado distinto de `none` (`knowledge/impact/<change>/<kind>-<id>`) y uno por ADR nuevo adjuntado con `--record` (`knowledge/adr/<NNNN>`). Cada uno lleva título, resumen, ruta de origen, change, fecha y un tema estable para actualizar la misma entrada de memoria; cerrar de nuevo devuelve los mismos (REQ-idd-024). La CLI no lee ni escribe memoria (ADR 0006). Hecho con IDD (`idd/archive/2026-10-11-knowledge-memory-loop/`).
- **Bucle de memoria de la skill `idd`**: `skills/idd/references/memory-loop.md`, cargado bajo demanda. Con herramientas de memoria entre sesiones, el agente recupera las decisiones previas una vez antes de listar los open facts, abre la ruta de cada resultado y lo cita en Decisions como `current`, `stale` o `conflict`; si el disco lo contradice, gana el disco y la entrada se vuelve a guardar o se marca obsoleta. Al cerrar guarda los `records` por tema. Sin memoria, nada cambia (REQ-session-memory-011).

### Changed
- **Addendum de memoria del orquestador SDD**: guarda cada `decisions/dc-NNN.md` del cambio archivado bajo `knowledge/dc/{change}/{NNN}` con su procedencia, y al empezar un cambio (`/sdd-new`, `/sdd-ff`) puede recuperar las decisiones relacionadas, contrastarlas con el disco y pasarlas a las fases etiquetadas.
- **Foundation**: con memoria, guarda cada ADR (`knowledge/adr/NNNN`) y cada registro tecnológico (`knowledge/tsr/<choice>`) que escribe, con su ruta y fecha; antes de la primera ronda puede recuperar decisiones previas y usar solo lo que el disco confirma.
- **Skill `idd`**: el traspaso del roadmap pasa a `references/memory-loop.md`; `SKILL.md` queda en 11 642 bytes.
- **Roadmap**: E3.5 `knowledge-memory-loop` pasa a hecho y cierra la Etapa 3; lo siguiente es su checkpoint de cierre.

**Verificación directa**: `node scripts/check.js` (3615 tests pasando, 0 fallos y 3 omitidos).

## [2.130.0] - 2026-10-11

### Added
- **Perfil de equipo (E3.4)**: el perfil `team:` describe al equipo con `size` (`solo`, `small` o `multi-team`) y, opcional, `experience` (`junior`, `mixed` o `senior`), y sustituye a la escala `solo | team | enterprise`. Los defaults salen solo del perfil (REQ-idd-023). Hecho con IDD (`idd/archive/2026-10-11-team-context-defaults/`).
  - Entrega: `single-pr`, `ask-on-risk` o `auto-chain`, siempre con el presupuesto de 400 líneas.
  - Review: el 4R de SDD queda fuera con `solo`, y `multi-team` exige trazabilidad `required`. El `trust-review` de IDD sigue ligado a `security-boundary`.
  - Strict TDD: `false`, `true` y `true` según el tamaño (`tdd_mode` `standard`, `focused` y `strict` en SDD); `junior` lo activa siempre.
  - Mentoría: `mentor`, `balanced` o `expert` según la experiencia; sin experiencia, `balanced`.
- **`ospec team [--mode idd|sdd] [--json]`**: de solo lectura, devuelve el modo, el perfil, su origen y sus defaults. Cada modo lee solo su configuración (ADR 0011): IDD, `idd/config.yaml`; SDD, `openspec/config.yaml`, donde la `scale:` antigua se sigue leyendo como respaldo (`team` → `small`, `enterprise` → `multi-team`).
- **`team` en `ospec next`**: un change IDD recibe el perfil con su estrategia de entrega y su mentoría. Una configuración ilegible no cambia el siguiente paso.

### Changed
- **`idd/config.yaml`**: acepta la sección `team`. Si falta `strict_tdd`, lo decide el perfil; una clave explícita sigue ganando, y sin perfil todo se comporta como antes (REQ-idd-013).
- **SDD**: el init guard pregunta una vez el perfil de equipo en lugar de la escala. `sdd-init` lo escribe en `openspec/config.yaml` y materializa los defaults que da `ospec team --mode sdd`. El orquestador toma de ellos la estrategia de entrega y la mentoría sin preguntar.
- **Skills `foundation` e `idd`**: la foundation propone `team:` al entregar la configuración IDD; la skill `idd` propone la entrega y ajusta la prosa a la mentoría de `team`.
- **Dogfooding**: ospec declara `team: { size: solo, experience: senior }`. Se actualiza la evidencia `ruta:línea` que las ediciones desplazaron.
- **Roadmap**: E3.4 `team-context-defaults` pasa a hecho. E3.5 `knowledge-memory-loop` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3604 tests pasando, 0 fallos y 3 omitidos).

## [2.129.0] - 2026-10-11

### Added
- **Fitness functions en `ospec check` (E3.3)**: mientras `adr-impact-declaration` está activa, `ospec check` ejecuta, después de los checks declarados, las comprobaciones de los ADR y escenarios de calidad de `impacts`. Cada ejecución queda como run `fitness` con su `ref`. Una que falla devuelve la obligación a `pending` con un motivo que cita el ADR o el escenario, la orden y el código de salida, por ejemplo `` ADR 0006: fitness check `node --test …` failed with exit code 1 ``, y `ospec close` se niega (REQ-idd-022). Hecho con IDD (`idd/archive/2026-10-11-fitness-functions-in-check/`).
  - Se leen de la base del cambio, nunca del árbol de trabajo: el cambio no puede borrar ni debilitar la comprobación que lo vigila.
  - Quedan exentos un ADR `superseded` y uno que el cambio enmienda, sustituye o contradice con `adr-amend-or-contradict` resuelto.
- **Comprobaciones en el ADR**: cada línea `` - Check: `<orden>` `` de la sección `Fitness function` es una comprobación ejecutable; la prosa sigue siendo la fitness function y el lint no cambia (REQ-decision-records-008).
- **`ospec-knowledge-map/v2`** (`schemas/foundation/knowledge-map/v2.schema.json`): cada escenario de calidad puede declarar `fitness` con `checks` o `description`. Un mapa v1 sigue validando y una versión desconocida se rechaza con la regla `schema` (REQ-knowledge-map-005).
- **`ospec record fitness --change <id> (--adr <id> | --quality <id>) --evidence <text>`**: guarda en `attestations` la evidencia manual de una fitness function sin comprobación. Una fitness function así es un checklist visible en `fitness.manual` de `next` y `check` que no bloquea el cierre, porque solo la evidencia observada satisface una obligación (ADR 0005).

### Changed
- **Estado IDD**: `idd-state/v1` admite el propósito de run `fitness` y el campo opcional `attestations`; los estados anteriores siguen siendo válidos.
- **Skills `idd` y `foundation`**: la plantilla del ADR añade la línea `- Check:`. La skill `idd` explica que un fallo se corrige en el código, nunca en la comprobación, y cómo registrar la evidencia manual.
- **Dogfooding**: los ADR 0001, 0002, 0004, 0005, 0007, 0008, 0009, 0010 y 0011 de ospec declaran sus comprobaciones. ADR 0006 gana una regla de frontera real (`scripts/lib/memory-boundary.test.js`: ningún módulo del motor IDD alcanza la detección de memoria) y 0003 queda en prosa. Se actualiza la evidencia `ruta:línea` que las ediciones desplazaron.
- **Roadmap**: E3.3 `fitness-functions-in-check` pasa a hecho. E3.4 `team-context-defaults` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3593 tests pasando, 0 fallos y 3 omitidos).

## [2.128.0] - 2026-10-11

### Added
- **Conocimiento por referencia (E3.2)**: `ospec next` entrega, para un change abierto, `references` y `warnings`. Son las referencias de los componentes que tocan el plan declarado y el diff actual: ADR, escenarios de calidad, términos del glosario y slots del mapa de conocimiento como restricciones. Van solo por id, nunca como documentos, y cada una con su vigencia, que se lee del disco en cada llamada:
  - `current`: vigente.
  - `stale`: un ADR `superseded` o cuya evidencia `ruta:línea` ya no resuelve, o un slot `assumed`.
  - `absent`: no existe; también un slot `unknown` o `deferred`.

  Cada referencia no vigente produce un aviso. `knowledge_refs` no cambia (REQ-idd-021). Hecho con IDD (`idd/archive/2026-10-11-knowledge-by-reference/`).
- **Señal de ADR derivada de los componentes**: `ospec signals` (desde el plan) y `ospec check` (desde el diff) activan `adr-or-quality-attribute` con los ADR y escenarios vigentes de los componentes tocados, con un motivo que los nombra, y los registran en `impacts` para declarar su impacto. Lo desactualizado o ausente nunca entra. `signals` y `check` muestran los avisos.
- **`ospec-component-map/v2`** (`schemas/foundation/component-map/v2.schema.json`): cada componente puede nombrar sus `paths` (globs) y su `knowledge` (`adrs`, `scenarios`, `terms`, `constraints`). `validateComponentMap` ramifica por versión: un mapa v1 sigue validando y no da referencias, y una versión desconocida se rechaza con la regla `schema` (REQ-component-map-004).

### Changed
- **Un mapa roto no bloquea**: un mapa de componentes o de conocimiento que no se puede leer o no valida produce un aviso y ninguna referencia, sin detener `next`, `signals` ni `check`. Un proyecto sin mapa funciona igual, sin avisos.
- **Skills `idd` y `foundation`**: con un mapa v2, el CLI añade los ADR y escenarios de los componentes tocados, y el agente declara solo los demás. Lee únicamente las referencias `current` y comunica cada aviso al usuario. La recuperación brownfield escribe el mapa v2 con rutas y conocimiento.
- **Mapa de componentes de ospec en v2**: cada componente nombra sus rutas, ADR, escenarios y restricciones. Se actualiza la evidencia `ruta:línea` que las ediciones de `scripts/ospec.js` desplazaron.
- **Roadmap**: E3.2 `knowledge-by-reference` pasa a hecho. E3.3 `fitness-functions-in-check` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3568 tests pasando, 0 fallos y 3 omitidos).

## [2.127.0] - 2026-10-11

### Added
- **Impacto arquitectónico declarado (E3.1)**: `ospec signals --adr <id> --quality <id>` declara los ADR de `docs/architecture/decisions/` y los escenarios de calidad del mapa de conocimiento que toca un cambio, y activa la señal `adr-or-quality-attribute` con su obligación `adr-impact-declaration`. El CLI rechaza una referencia que no existe en disco. `ospec record impact` declara `none`, `conforms`, `amends`, `supersedes` o `contradicts` por referencia; los tres últimos abren el gate `adr-amend-or-contradict` sin que el agente lo pida. `ospec check` da la obligación por cumplida cuando el usuario ha contestado el gate y cada ADR que enmienda o sustituye a otro existe, pasa el lint de registros de decisión y cita el ADR que cambia. El estado `idd-state/v1` gana el campo opcional `impacts` (REQ-idd-020). Hecho con IDD (`idd/archive/2026-10-11-change-decisions-and-adr-impact/`).
- **Sugerencia de ADR**: `ospec next` añade `suggestions` con `adr-promotion` cuando el cambio toca un contrato público, datos persistentes o una frontera de seguridad y no declara ningún ADR. Nunca bloquea ni añade obligaciones.
- **Fixture de referencia `architecture-amendment`**: mensajería asíncrona entre módulos que enmienda el ADR de integración y se detiene en el gate.

### Changed
- **El archivo SDD deja de promover decisiones a `docs/adr/`**: `sdd-design` escribe sus decisiones significativas como `decisions/dc-NNN.md`, que viajan archivadas con el change. `sdd-archive` emite siempre `adr_promotions: []`, y `archive-plan` v1 rechaza un plan con promociones con `invalid-schema` y un error que nombra el contrato. Una transacción preparada antes de esta versión aún termina su commit. `docs/adr/` queda como índice final de 277 decisiones, y se cierra la divergencia `archive-promotes-development-decisions` del mapa de componentes.
- **Skills `idd` y `foundation`**: al declarar el plan, el agente lee los ADR que gobiernan el código y los declara con su impacto. Una decisión de desarrollo se queda en el documento vivo y nunca se convierte en ADR.
- **Roadmap**: E3.1 `change-decisions-and-adr-impact` pasa a hecho. E3.2 `knowledge-by-reference` queda como siguiente. La señal solo sale de la declaración: derivarla de los componentes es de E3.2. La comprobación de promoción no usa K6d, que exige nueve dimensiones y un candidato congelado que IDD no produce.

**Verificación directa**: `node scripts/check.js` (3552 tests pasando, 0 fallos y 3 omitidos).

## [2.126.0] - 2026-10-11

### Added
- **Traspaso del roadmap al cerrar un change**: tras `ospec close` (skill `idd`) o tras el recibo del runtime de archivo SDD (`skills/_shared/gate-archive-quality.md`), y después de la entrega que pida el usuario, el agente busca `docs/roadmap.md` o `docs/roadmaps/*.md` y toma el ítem marcado como siguiente. Si hay herramientas de memoria entre sesiones, guarda un traspaso bajo la clave `roadmap/next-change`, uno por proyecto: el change cerrado, el siguiente ítem, la ruta del roadmap y el estado de la entrega. Sin memoria, propone igual. Siempre propone continuar en una sesión nueva y no empieza el ítem salvo que el usuario lo pida. Sin siguiente ítem, o con el siguiente bloqueado, lo dice y no propone nada. Hecho con IDD (`idd/archive/2026-10-11-roadmap-handoff/`).

### Changed
- **Addendum de memoria del orquestador SDD**: guarda ese traspaso una vez, después del archivo y de la entrega. El router siempre cargado no cambia: el traspaso vive solo en lo que se carga bajo demanda, sin coste de contexto fijo.

**Verificación directa**: `node scripts/check.js` (3521 tests pasando, 0 fallos y 3 omitidos).

## [2.125.0] - 2026-10-11

### Added
- **ADR en Markdown lintables (E2.6)**: `parseAdrMarkdown` lee el ADR de la plantilla de la foundation (`# NNNN. título`, `Status`, `Date`, `Evidence` y sus secciones) y lo convierte en el registro `ospec-decision-record/v1` que valida el lint. `superseded by NNNN` se lee como `superseded`. Solo cuenta como driver un id entre comillas invertidas (`scenario:`, `constraint:` o `assumption:`). Si falta una sección, el esquema rechaza el registro (REQ-decision-records-007).
- **Arquitectura de ospec (E2.6)**: la foundation aplicada a este repositorio deja `docs/product/brief.md` con el contexto de equipo, `docs/architecture/technical-baseline.md`, `knowledge-map.yaml` (perfil `public-library` y cinco escenarios de calidad sin medida), `component-map.yaml` y 11 ADR de arquitectura en `docs/architecture/decisions/`. `scripts/lib/architecture-decisions.test.js` falla si un ADR tiene un error o un aviso del lint, o si cita un driver que no existe. Hecho con IDD (`idd/archive/2026-10-11-dogfood-ospec-foundation/`).

### Changed
- **`docs/adr/`**: sus 277 registros se reclasifican como decisiones de change archivadas, no como ADR de arquitectura. Se quedan donde están, sin editar, y `docs/adr/README.md` los indexa. El archivo SDD sigue escribiendo en esa carpeta hasta E3.1.
- **Roadmap**: E2.6 `dogfood-ospec-foundation` pasa a hecho y con él se cierra la Etapa 2. E3.1 `change-decisions-and-adr-impact` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3514 tests pasando, 0 fallos y 3 omitidos).

## [2.124.0] - 2026-10-11

### Added
- **Recuperación de arquitectura brownfield (E2.5)**: en un proyecto con código, la skill `foundation` deduce la arquitectura antes de preguntar. Escribe `docs/architecture/component-map.yaml` con el contrato `ospec-component-map/v1`, que recoge componentes, límites, dependencias y divergencias con la documentación. Cada entrada cita evidencia `ruta:línea`. Una divergencia apunta al texto documentado y lo deja como está. Los ADR que el código ya encarna se proponen con `status: inferred` y su `evidence`. Si el usuario los confirma o corrige, pasan a `accepted` y conservan la evidencia. Si los rechaza, no se escriben y quedan como divergencia con `rejected_adr`. Las pistas de calidad se guardan como ranuras `assumed` del mapa de conocimiento con fuente `repository`. Hecho con IDD (`idd/archive/2026-10-11-brownfield-architecture-recovery/`).
- **Evidencia que no resuelve**: `validateComponentMap` y `lintDecisionRecord` reciben opcionalmente la raíz del repositorio. Con ella, rechazan con la regla `evidence` una referencia a un fichero que no existe, a una línea más allá del final, a una ruta fuera del repositorio o a una ruta no relativa. Es un error y no un aviso. Los fixtures usan un repositorio de ejemplo en `schemas/foundation/component-map/fixtures/sample-repo/`. No hay comando `ospec` nuevo.

### Changed
- **Registros de decisión**: el ADR de `ospec-decision-record/v1` acepta `status: inferred`, que exige `evidence`. Es un cambio aditivo: solo un ADR puede estar inferido, y los demás registros no cambian.
- **Roadmap**: E2.5 `brownfield-architecture-recovery` pasa a hecho. E2.6 `dogfood-ospec-foundation` queda como siguiente y es el último ítem de la Etapa 2.

**Verificación directa**: `node scripts/check.js` (3506 tests pasando, 0 fallos y 3 omitidos).

## [2.123.0] - 2026-10-11

### Fixed
- **Pre-commit y Strict TDD (E1.13)**: el hook sigue el modo activo. Si existe `idd/config.yaml` y `mode` no es `sdd`, solo `strict_tdd` activa la heurística; si la clave falta, el commit de producción no exige un test. Si no hay ese archivo, o `mode` es `sdd`, solo `testing.tdd_mode: strict` la activa. Cuando la otra fuente existe y dice lo contrario, el hook no cambia de criterio y `ospec doctor` avisa. Hecho con IDD (`idd/archive/2026-10-11-stage-1-leftovers/`).
- **Sucesor de review IDD (E1.15)**: `ospec review start` abre el siguiente review sin una aprobación aparte. Sigue exigiendo que el código revisado haya cambiado, un máximo de tres reviews y una sola corrección. Un check no abre otro review. `createSuccessor` de SDD sigue exigiendo la referencia de aprobación.

### Changed
- **`.ospec/`**: sigue siendo datos derivados de sesión. `setup:git-hooks` y la instalación de Codex en un repositorio añaden `.ospec/` a `.gitignore` si falta, y no siguen el enlace si `.gitignore` es un symlink. El doctor avisa solo cuando la carpeta existe y git no la ignora.
- **Roadmap**: E1.13 y E1.15 pasan a hecho. E2.5 `brownfield-architecture-recovery` sigue siendo el siguiente.

**Verificación directa**: `node scripts/check.js` (3493 tests pasando, 0 fallos y 3 omitidos).

## [2.122.0] - 2026-10-10

### Added
- **Registros de decisión (E2.4)**: el contrato `ospec-decision-record/v1` define tres registros. Un ADR cita al menos un id de escenario de calidad, restricción o supuesto, compara al menos dos opciones y deja la tecnología fuera de la decisión. Un TSR implementa uno o más ADR y trae alternativas y una fuente con fecha. Una DC es una decisión de desarrollo del cambio. El lint avisa, y el registro sigue siendo válido, cuando la decisión nombra un producto de la lista que acompaña al documento (`technology-in-decision`), cuando una DC se clasifica como ADR (`misclassified-development-decision`), cuando un ADR no cita un driver (`missing-driver`) o cuando un TSR no cita un ADR o no trae una fuente fechada (`missing-adr`, `missing-dated-source`). La lista de productos va en el registro o como argumento del lint. Los fixtures son JSON de ese modelo. Hecho con IDD (`idd/archive/2026-10-10-decision-records-model/`).

### Changed
- **Foundation**: la plantilla del ADR pide el id del driver, la del TSR pide el ADR que implementa y la fuente fechada, y la decisión de desarrollo queda en el documento vivo del cambio. El registro tecnológico sigue escribiéndose en la sección del technical baseline.
- **Roadmap**: E2.4 `decision-records-model` pasa a hecho y E2.5 `brownfield-architecture-recovery` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3473 tests pasando, 0 fallos y 3 omitidos).

## [2.121.1] - 2026-10-11

### Fixed
- **Publicación del marketplace**: el workflow espera a que Validate Harness termine en verde para el mismo SHA en la rama que se publica. Un release mira `main` y un `workflow_dispatch` mira la rama elegida. Los runs del tag no cuentan, y empujar un tag ya no lanza otra matriz. Si no hay un `success`, o el run acaba en `failure`, `timed_out` o `startup_failure`, la rama `release` no se mueve.
- **Hook PreToolUse**: `grep`, `sed`, `awk`, `base64`, `xxd` y `cp` sobre un secreto piden confirmación. Un `*.key` se niega por el nombre. Una cabecera de clave privada en una lectura, Write o Edit pide confirmación; un certificado no. `rm -r -f /` y `git push` con un refspec `+` se niegan. Descargar un fichero y luego invocar un shell pide confirmación. El tubo directo a un shell sigue negándose. JS y Go quedan en paridad.
- **Rótulo de los revisores**: al incrustar una referencia que no viaja en la build, el texto ya no repite el rótulo ni rompe las comillas.
- **Margen en Windows**: el lock reintenta 200 veces cada 15 ms (3 s), por debajo de los 5 s en los que un lock se considera huérfano, y el test de PowerShell espera 60 s.

**Verificación directa**: `node scripts/check.js` (3474 tests pasando, 0 fallos y 3 omitidos). Hecho con IDD (`idd/archive/2026-10-11-audit-remediation/`).

## [2.121.0] - 2026-10-10

### Added
- **Rondas de descubrimiento (E2.3)**: la skill `foundation` fija los seis escenarios del diseño holístico. Una CLI local cubre archivos, errores, compatibilidad, distribución y tests, y no carga CNCF ni exige Kubernetes. Un SaaS pequeño compara la operación simple con alternativas y deja el coste y las competencias en desconocido, sin inventar un SLO. Un producto regulado profundiza datos, permisos, trazabilidad y recuperación, y deja como hueco toda obligación sin fuente competente. Un brownfield documentado conserva el texto previo, anota la divergencia y propone un delta, sin inferir componentes ni escribir un ADR `inferred`. Una fuente desactualizada muestra revisión o fecha y deja en desconocido solo la decisión que depende de ella, sin añadir un estado `stale` al mapa. Un cambio pequeño posterior escribe solo el delta y no regenera foundation ni lanza una búsqueda tecnológica general. Ningún scaffold ni código se escribe sin aprobación. Hecho con IDD (`idd/archive/2026-10-10-foundation-discovery-rounds/`).
- **Skill `cncf-landscape`**: viaja en la instalación por defecto. Se carga solo cuando una decisión necesita entrega de aplicaciones, observabilidad, contenedores, orquestación o servicios de plataforma y no hay una alternativa sustentada, o cuando el usuario pide explorar CNCF. Devuelve como mucho cinco fichas con procedencia, no pega el catálogo, no instala software ni adopta un candidato, y una consulta no es una aceptación.

### Changed
- **Roadmap**: E2.3 `foundation-discovery-rounds` pasa a hecho y E2.4 `decision-records-model` queda como siguiente.
- **Contexto**: el listado de skills pasa de 32 instaladas y 26 listadas (4434 bytes) a 33 y 27 (4613 bytes). El contexto siempre activo no cambia.

**Verificación directa**: `node scripts/check.js` (3464 tests pasando, 0 fallos y 4 omitidos).

## [2.120.0] - 2026-10-10

### Added
- **Motor de huecos de decisión (E2.2)**: `ospec foundation next` puntúa los huecos del mapa de conocimiento y devuelve una ronda de como mucho cuatro ranuras, todas de la dimensión de mayor prioridad. La prioridad es impacto × incertidumbre × irreversibilidad × peso del perfil: el impacto cuenta las decisiones del catálogo que aún tienen alguna ranura sin responder, la incertidumbre es 1 si la ranura está `unknown` o falta, la irreversibilidad es 1 y el peso es 2 si la ranura es obligatoria para el perfil y 1 si no. El empate sigue el orden del catálogo. `ospec foundation record` guarda una respuesta (`confirmed`, `assumed`, `n/a` o `deferred`) y no repite esa ranura. Si el mapa no existe, `next --profile` calcula la ronda y devuelve la plantilla sin escribir; `record` se niega hasta que el fichero exista. El validador del mapa cerrado no cambia. Los perfiles del criterio son `prototype`, `product` y `regulated`, y sus secuencias de rondas son distintas. La skill `foundation` pide la ronda al motor y redacta la pregunta. El catálogo y el esquema viajan con el CLI instalado. Hecho con IDD (`idd/archive/2026-10-10-decision-gap-engine/`).

### Changed
- **Roadmap**: E2.2 `decision-gap-engine` pasa a hecho y E2.3 `foundation-discovery-rounds` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3454 tests pasando, 0 fallos y 4 omitidos).

## [2.119.1] - 2026-10-10

### Fixed
- **Hooks .sh de Engram en Windows**: el instalador de Claude Code antepone `bash` a cada comando cuyo ejecutable es un `.sh` en el `hooks.json` instalado de `engram@engram`, también cuando Engram ya está configurado y no se repite el setup upstream. CreateProcess no lee el shebang, así que sin ese prefijo Windows abre el script con el programa asociado a `.sh`. No duplica un lanzador `bash` o `sh` que ya exista, no cambia el resto de comandos, no reescribe un JSON ilegible y no actúa en otros sistemas ni con `--no-engram`. Cubre también `post-compaction.sh`. REQ-install-042. Hecho con IDD (`idd/archive/2026-10-09-engram-windows-bash-hooks/`).

**Verificación directa**: `node scripts/check.js` (3446 tests pasando, 0 fallos y 5 omitidos), con reproducción rojo→verde del prefijo `bash` y la generación de los siete targets. La omisión es la de CI en Linux y macOS.

## [2.119.0] - 2026-10-09

### Added
- **Contrato del mapa de conocimiento (E2.1)**: un proyecto guarda el mapa en `docs/architecture/knowledge-map.yaml`. El esquema `ospec-knowledge-map/v1` (`schemas/foundation/knowledge-map/v1.schema.json`) distingue `unknown` de `n/a`: un supuesto exige fuente y disparador, un diferido exige dueño, un confirmado exige fuente y `n/a` exige la razón por la que no aplica. El catálogo da a cada uno de los seis perfiles (prototipo, herramienta interna, producto, regulado, librería o CLI pública, embebido) sus ranuras obligatorias, que no pueden quedar en `unknown`. Cada ranura nombra las decisiones que alimenta. Un escenario de calidad lleva origen, estímulo, entorno, elemento y respuesta; la medida solo vale si dice quién la definió. La skill `foundation` escribe ese fichero. El motor de rondas sigue en E2.2. Hecho con IDD (`idd/archive/2026-10-09-knowledge-map-contract/`).

### Fixed
- **Limpieza del junction de evidencia en Node 24**: `scripts/configure/cli.test.js` quitaba `openspec/changes/evidence-link` con `rmSync` sin `recursive`, que lanza `EISDIR` y deja el enlace en el árbol. Ahora usa `unlink`, que retira el junction y no el destino.

### Changed
- **Roadmap**: E2.1 `knowledge-map-contract` pasa a hecho y E2.2 `decision-gap-engine` queda como siguiente.

**Verificación directa**: `node scripts/check.js` (3448 tests pasando, 0 fallos y 0 omitidos).

## [2.118.1] - 2026-10-09

### Changed
- **Análisis de mejoras para desarrollo de alto nivel** ([informe](docs/analysis/2026-10-09-mejoras-harness-alto-nivel.md)): once huecos verificados en el código y 23 mejoras priorizadas en cuatro fases para que el harness sirva a cambios pequeños y grandes, varios servicios y workspaces federados con IDD, y a una foundation con criterio de arquitecto sin sobrearquitectura. Los huecos incluyen: brownfield y federación fuera del flujo por defecto, conocimiento que no llega al cambio, señales sin unidades ni contratos asíncronos, ni detección de superficie nueva o trabajo fuera del plan, y cambios grandes sin forma propia. Cada mejora indica su alternativa descartada, su criterio de hecho y su medición, y el informe recoge seis decisiones abiertas. Está reconciliado con 2.118.0: marca como hechas las reglas de construcción y de tests del protocolo IDD, y como parciales la foundation independiente del modo y el trabajo multi-repo. No implementa nada ni cambia prioridades del roadmap. Hecho con IDD (`idd/archive/2026-10-09-mejoras-harness-alto-nivel/`, `idd/archive/2026-10-09-reconciliar-analisis-v2-118/`).

**Verificación directa**: `node scripts/check.js` (3444 tests pasando, 0 fallos y 0 omitidos). Comprobación documental: `git diff --check`.

## [2.118.0] - 2026-10-09

Auditoría del harness: defectos de coordinación de IDD, Foundation con criterio de arquitecto e integrada con IDD, criterio de tests por riesgo e higiene de tests y CI. Cada cambio se ejecutó con IDD.

### Added
- **`foundation` independiente del modo**: `sdd-foundation` se renombra `foundation` y su skill se instala en todos los targets. En modo directo pregunta ella misma; delegada por el orquestador SDD devuelve un `question_gate`. Pregunta en rondas de cuatro como máximo, con respuesta recomendada y supuestos explícitos. Trabaja como un arquitecto: atributos de calidad como escenarios sin medidas inventadas, la estructura más simple que los cumple (servicios solo por un motivo con nombre), propiedad de los datos y modos de fallo de cada integración, y decisiones reversibles aplazadas. Registra un ADR por decisión estructural en `docs/architecture/decisions/`, con opciones, consecuencias, *fitness function* y disparador de revisión, además de una estrategia de tests por riesgo. Propone `idd/config.yaml` (`checks`, `strict_tdd`, `impact`, `contracts.documents`) y solo lo escribe con aprobación. El agente sigue en el paquete SDD como delegado de la ruta, y el dispatcher lee una fase heredada `sdd-foundation` como `foundation`. El router envía a `foundation` los proyectos sin código (`{{foundation-entry}}`). Adelanta parte de E2.3 (`idd/archive/2026-10-09-foundation-architect/`).
- **Criterio de construcción y de tests en IDD**: el protocolo `idd` incluye «Build it simply» (el cambio mínimo, reutilizar y una capa nueva solo para una necesidad presente) y «Tests by risk». Esta sección pide probar reglas de negocio, validación, transformaciones, algoritmos y contratos con sus caminos de error y borde; tests que fallen si el comportamiento es incorrecto; tests unitarios deterministas y sin red, con dobles en la frontera, y ningún porcentaje de cobertura. Un refactor registra su red de seguridad con `ospec check` antes de editar. La sección «Several services or repositories» pide un cambio IDD por repositorio, contratos compatibles hasta que migren los consumidores e `impact:` para los servicios de un monorepo. La forma canónica vive en `skills/_shared/engineering-judgment.md` (`idd/archive/2026-10-09-engineering-and-test-guidance/`).

### Fixed
- **Los gates se preguntan antes del trabajo que deciden**: con `adr-amend-or-contradict` o `irreversible-operation` abiertos, `ospec next` y los hooks `Stop` y `PreCompact` (Node y Go) mandaban declarar el plan o satisfacer obligaciones, de modo que la migración se escribía y ejecutaba antes de que el usuario aprobara la pérdida de datos. Ahora cualquier gate abierto va primero, en el orden de los gates (REQ-idd-008, REQ-idd-011, fixture `destructive-migration`) (`idd/archive/2026-10-09-idd-decision-gates-first/`).
- **Gate ADR alcanzable**: el protocolo pedía resolver `adr-amend-or-contradict`, pero no decía cómo abrirlo, y resolverlo sin abrir falla con `gate-not-open`. Ahora indica leer los ADR que gobiernan el código y abrir el gate con `record gate --open` antes de preguntar.
- **Strict TDD y refactors**: con `strict_tdd: true`, un refactor debía `tdd-red-green` y solo podía cumplirlo inventando un test rojo. La señal ya no se deriva para `refactor`, como ocurría con `docs` (REQ-idd-012) (`idd/archive/2026-10-09-idd-strict-tdd-refactor/`). En SDD, apply exigía el ciclo rojo-verde a todas las tareas y verify aceptaba `N/A` en cualquiera: ahora ambos admiten `N/A` solo en tareas sin comportamiento y en refactors con red de seguridad, y verify marca CRITICAL el `N/A` de una tarea que cambia comportamiento.
- **Contradicciones de Foundation**: el ejecutor ya no llama a la herramienta de preguntas del host, declara `mcp: true` como exige REQ-skills-001 y nunca instala un servidor MCP. La regla común y la plantilla de `sdd-init` dejan de exigir una pregunta cada vez.
- **`ospec signals`** dice que registró el plan cuando no deriva señales nuevas, en lugar de «no change».
- **Tests deterministas**: los dos tests de ficheros ilegibles de `internal/skillreg` fallaban como root. Ahora sondean la lectura y se saltan con el motivo, y la paridad Go↔Node del fingerprint pasa a un test propio. Se retira `test/e2e/k6b-verifier-assurance-graph-e2e.test.js`: CI no lo ejecutaba, era una copia divergente y sus casos ya estaban cubiertos (`idd/archive/2026-10-09-test-hygiene-root-and-dead-copies/`).

### Changed
- **CI de Go**: `build-hooks` ejecuta `go vet` en cada sistema y `gofmt` en Linux; se formatean diez ficheros Go (solo espacios).
- **Techos de contexto**: +1 skill instalada y listada (+244 B de listado), +162–177 B always-on por la línea del router y +725 B de lectura para los cuatro revisores especialistas (criterio de tests).
- **Documentación**: README EN/ES (Foundation, gates antes del trabajo, tests por riesgo), `docs/` de fases, flujos y enrutado, CONTRIBUTING (flujo IDD, puerta Go, cuatro ficheros de versión), specs `idd`, `agents`, `routing`, `skills`, `generator` y `federated-roadmap-gaps`, y roadmap (adelanto de E2.3).

**Verificación directa**: `node scripts/check.js` (3437 tests pasando, 0 fallos y 4 omitidos), con tres omisiones solo para Windows y una que requiere el CLI de Codex, incluida la generación y validación de los siete targets (Claude con su CLI); `go vet ./...`, `gofmt -l cmd internal` y `go test ./...` en verde, donde, como root, los tres tests de ficheros ilegibles se saltan con su motivo. Reproducciones rojo→verde registradas por IDD en Node y Go.

## [2.117.18] - 2026-10-09

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.118.0].

### Fixed
- **Codex por repositorio sigue IDD (E1.14)**: `install:codex -- <repo>` no instalaba el runtime de `ospec` ni el protocolo IDD, así que el repositorio solo podía seguir IDD con una instalación global de Codex. Ahora escribe en `<repo>/.agents/skills/` las skills `idd`, `review-trust` y `review-correction` (y `sdd-orchestrator` con `--with-sdd`) con sus `_shared`, y copia el runtime en `<repo>/.codex/ospec-workflow/`. Las skills lo nombran con una ruta relativa a la raíz del repositorio, así que los ficheros versionados funcionan en cualquier clon.
- **Instalación segura y convergente**: todos los destinos pasan las comprobaciones de rutas gestionadas antes de escribir, una reinstalación poda los ficheros del runtime que la build ya no tiene y `--dry-run` no escribe nada.
- **Doctor**: `codex-repo` es `ok` solo si existe el runtime que nombra la skill `idd` del repositorio; si no, avisa con el comando para reinstalar.

### Changed
- **Contrato y guías**: REQ-install-041 y guías EN/ES de instalación. E1.14 cerrado en `idd/archive/2026-10-09-codex-repo-runtime/`.

**Verificación directa**: `node scripts/check.js` (3430 tests pasando, 0 fallos y 4 omitidos), con las omisiones debidas a que el entorno no permite crear enlaces simbólicos, incluida la generación y validación de los siete targets. Reproducción rojo→verde registrada por IDD, con una instalación real en un repositorio sin instalación global que ejecuta `ospec next` desde la skill `idd`.

## [2.117.17] - 2026-10-09

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.118.0].

### Fixed
- **Los hooks de sesión ven los cambios IDD (E1.12)**: `Stop` y `PreCompact` solo buscaban el cambio activo en `openspec/changes/`, así que con un cambio IDD abierto `.ospec/session/latest.md` decía «Active change: None» y la sesión siguiente no lo retomaba. Ahora leen los cambios abiertos de `idd/`, sin escribir ni bloquear su state, y escriben el siguiente paso que da `ospec next`. Con un único cambio abierto, `latest.md` lo nombra con fase `idd`; con varios, SDD incluidos, los lista sin elegir ninguno, cada uno con su paso. Sin cambios IDD la salida no cambia.
- **Resumen por cambio IDD**: `PreCompact` escribe `.ospec/session/<id>/session-summary.md` por cada cambio IDD abierto, con intención, obligaciones pendientes, gates abiertos y siguiente paso.

### Changed
- **Paridad Node/Go**: `scripts/hooks/lib/idd-session.js` e `internal/iddsession` producen los mismos bytes en tres casos golden compartidos (`internal/testdata/idd-session/`). Spec de hooks §4.7 y §6.4. E1.12 cerrado en `idd/archive/2026-10-09-session-hook-idd/`.

- **Revisión de confianza**: tres revisiones `review-trust` (la última limpia) endurecieron la lectura: un `state.yaml` o `idd/config.yaml` ilegible, un directorio o un JSON malformado se salta sin tumbar la traza, también la SDD, y Go solo escribe ids y estados del catálogo de `idd-state/v1` (caso golden `malformed`).

**Verificación directa**: `node scripts/check.js` (3426 tests pasando, 0 fallos y 4 omitidos), con las omisiones debidas a que el entorno no permite crear enlaces simbólicos, incluida la generación y validación de los siete targets; `go test ./internal/hooks/ ./internal/iddsession/` en verde. Reproducción rojo→verde registrada por IDD en Node y Go.

## [2.117.16] - 2026-10-09

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.118.0].

### Fixed
- **`ospec next` pide declarar el plan (E1.11)**: `ospec signals` guarda el plan declarado en el state (`plan`: rutas, unidades de trabajo, decisión y operaciones; las declaraciones posteriores lo amplían). Mientras un cambio no tenga plan, señales del diff ni ejecuciones, `next` devuelve `declare-plan` después de los gates de intención y `open-facts` y antes de cualquier obligación.
- **Plan sobredeclarado corregible**: `ospec record retract --change <id> --signal <id> --reason <texto>` retira una señal declarada de rutas o unidades (`public-contract`, `persistent-data`, `security-boundary`, `multi-unit-or-decision`) que el diff no confirma. Su obligación pendiente pasa a `withdrawn` con el motivo y la señal queda en `retracted`. Se rechaza si el diff la confirma, si su origen es el diff o si su obligación ya está satisfecha; si el diff la dispara después, vuelve y reabre la obligación.
- **Codificación de ficheros en IDD**: el protocolo `idd` exige editar los ficheros de texto conservando su codificación y sus finales de línea.

### Changed
- **Contrato IDD**: REQ-idd-003 (campos `plan` y `retracted`, opcionales para los states anteriores), REQ-idd-006 (retirada de señales), REQ-idd-011 (paso `declare-plan` y record `retract`) y REQ-idd-012 (registro del plan). E1.11 cerrado en `idd/archive/2026-10-09-idd-protocol-hygiene/`.

**Verificación directa**: `node scripts/check.js` (3417 tests pasando, 0 fallos y 4 omitidos), con las omisiones debidas a que el entorno no permite crear enlaces simbólicos, incluida la generación y validación de los siete targets. Reproducción rojo→verde registrada por IDD.

## [2.117.15] - 2026-10-09

### Fixed
- **`setup:claude --dry-run` instalaba de verdad (E1.24)**: el instalador de Claude ignoraba el flag y registraba marketplace y plugin y reescribía el router de `~/.claude/CLAUDE.md`. Ahora construye y valida en un directorio temporal que borra al terminar, sin registrar, sin router, sin Engram y sin tocar `dist/claude-marketplace`.
- **Flags de `setup:*` desde PowerShell**: el shim `npm.ps1` consume el `--`, así que `npm run setup:codex -- --no-sdd` fallaba con `EUNKNOWNCONFIG`. Cada target tiene ahora los scripts fijos `setup:<target>:sdd` y `setup:<target>:no-sdd`, que no necesitan separador.

### Changed
- **Documentación y contrato**: REQ-install-040, nota de PowerShell en las guías EN/ES (`npm.cmd run … -- --no-sdd` o `'--'` entre comillas) y menciones en los README. E1.24 cerrado en `idd/archive/2026-10-09-setup-flags-reliability/`.

**Verificación directa**: `node scripts/check.js` (3417 tests pasando, 0 fallos y 0 omitidos), incluida la generación y validación de los siete targets. Reproducción rojo→verde registrada por IDD; `setup:claude:no-sdd -- --dry-run` ejecutado de verdad sin cambios en `~/.claude/CLAUDE.md` ni en `dist/claude-marketplace`.

## [2.117.14] - 2026-10-09

### Changed
- **Guías de instalación (E1.20)**: `docs/plugin-installation.md` y `.es.md` describen la entrada única completa, las varias entradas nombradas y SDD opcional con `--with-sdd` en las tablas y entradas existentes; reflejan además `dist/vscode` y el `AGENTS.md` de Codex. Contrastadas con 14 builds (siete targets, por defecto y con SDD) y seis casos de argumentos. Sin capacidades nuevas ni otra guía. E1.20 cerrado en `idd/archive/2026-10-09-installation-docs-sync/`; E2.1 pasa a ser el siguiente trabajo.

**Verificación directa**: `node scripts/check.js` (3409 tests pasando, 0 fallos y 0 omitidos), incluida la generación y validación de los siete targets.

## [2.117.13] - 2026-10-09

### Fixed
- **Contexto de revisión por defecto (E1.19)**: los cuatro especialistas usan el contrato de despacho de `review-judgment.md`. La build por defecto deja de cargar la inicialización y persistencia de fases SDD; con `withSdd` se incorpora el protocolo completo mediante su referencia existente. El contexto de `review-trust` baja un 62,25–62,49 % según target, sin duplicar esquemas, agentes ni reducers.

### Changed
- **Contratos y evidencia**: IDD conserva su JSON con `findings`, SDD su envelope canónico y el validador su payload acotado. Cuatro consumidores completaron revisión limpia o con hallazgo comprobable, corrección, validación y cierre. Se documentan las extracciones de JSON necesarias y la carga nativa pendiente por OAuth caducado, sin atribuir ahorro de coste ni mejoras de fiabilidad. E1.19 cerrado en `idd/archive/2026-10-09-idd-review-context/`; E1.20 pasa a ser el siguiente trabajo.

**Verificación directa**: `node scripts/check.js` (3409 tests pasando, 0 fallos y 0 omitidos), incluida la generación y validación de los siete targets. Reproducción rojo→verde registrada por IDD; las siete builds con SDD también validan y los techos de contexto se reducen.

## [2.117.12] - 2026-10-09

### Fixed
- **Pruebas del instalador que dañaban el perfil global**: los fixtures unitarios, el smoke global y la prueba de convergencia aíslan su entorno con `env: {}`. Un `CODEX_HOME` heredado ya no sustituye los homes temporales ni sobrescribe el runtime, los agentes o los hooks reales. El instalador sigue respetando el home activo en producción.
- **Regresión de aislamiento**: las tres suites se ejecutan con un home heredado centinela y se comprueba que su inventario y contenido permanecen intactos. El runner anidado elimina `NODE_TEST_CONTEXT` y verifica que las pruebas se hayan ejecutado, evitando un falso resultado satisfactorio.

### Changed
- **Diagnóstico documentado**: el informe de hooks distingue esta pérdida del runtime de los fallos de shell anteriores. Corrección cerrada con IDD en `idd/archive/2026-10-09-codex-test-home-isolation/`; E1.19 conserva su prioridad.

**Verificación directa**: `node scripts/check.js` (3402 tests pasando, 0 fallos y 0 omitidos), incluida la generación y validación de los siete targets. Reproducción rojo→verde registrada por IDD; cinco hooks instalados con salida 0 y 384 archivos del perfil intactos tras la suite completa.

## [2.117.11] - 2026-10-09

### Fixed
- **Frescura de evidencia de checks IDD (E1.18)**: `checks-pass` queda ligado a la huella del árbol y a la lista efectiva de checks (`nombre`, comando y orden). Si cambia el verificador, `close` rechaza la evidencia anterior hasta ejecutar checks satisfactorios; los cambios no relacionados de configuración y las escrituras válidas del CLI no la invalidan.

### Changed
- **Contrato y roadmap**: REQ-idd-014 y escenarios actualizados; E1.18 cerrado con IDD en `idd/archive/2026-10-09-idd-evidence-integrity/`, y E1.19 pasa a ser el siguiente trabajo.

**Verificación directa**: `node scripts/check.js` (3400 tests pasando, 0 fallos y 0 omitidos), incluida la generación y validación de los siete targets. La reproducción de evidencia obsoleta y el cierre con configuración cambiada se validaron con IDD.

## [2.117.10] - 2026-10-08

### Fixed
- **Guía cuando faltan checks IDD (E1.21)**: `ospec next` ofrece `configure-checks` antes de obtener evidencia de checks; `ospec check` explica cómo declarar `checks:` en `idd/config.yaml` y conserva el veredicto `missing` y exit 0. El comando candidato es una propuesta de solo lectura basada en el manifiesto y gestor del proyecto; un test vacío de npm, un gestor desconocido o lockfiles contradictorios requieren que el usuario indique el comando. `ospec doctor` avisa cuando hay un cambio abierto válido sin checks.
- **Consentimiento para configurar checks (skill `idd`)**: el protocolo pide aprobación explícita y espera antes de crear o editar `idd/config.yaml`, conservando sus claves. Ningún comando del CLI crea la configuración ni ejecuta la sugerencia automáticamente.

### Changed
- **Contrato, guías y roadmap**: REQ-idd-011/013/014/019 y pruebas del CLI, de diagnóstico y de distribución actualizados. E1.21 cerrado con IDD (`idd/archive/2026-10-08-idd-checks-config-guidance/`); E1.18 pasa a ser el siguiente trabajo. Los dos módulos nuevos quedan registrados como sucesores de K1 sin ampliar su inventario permitido.

**Verificación directa**: `node scripts/check.js` (3400 tests pasando, 0 fallos y 0 omitidos), incluida la generación y validación de los siete targets. Reproducción rojo→verde y evidencia de contrato y checks registradas por IDD. Consumidor sin configuración → comando aprobado → check pasando → cierre probado; sugerencias y diagnóstico sin escritura cubiertos por tests.

## [2.117.9] - 2026-10-08

### Security
- **Lecturas sensibles desde shell (E1.17, REQ-hooks-024)**: los hooks JS/Go reutilizan AgentShield para operandos literales de lectores comunes y redirecciones de entrada. Las denegaciones de comandos y archivos tienen prioridad frente a los avisos por secretos. Se conserva la política aprobada: ASK en modo normal y aviso sin bloqueo en bypass o hosts sin ASK. Las 18 reglas JS/JSON tienen una prueba de paridad completa.

### Fixed
- **Deadline y errores del launcher (REQ-hooks-025)**: `scripts/hooks/ospec-hooks-launch.js` limita el hijo directo a 4000 ms con SIGKILL y descarta stdout parcial ante fallos de arranque, señal, salida no cero o respuesta inválida. Los adaptadores conservan el aviso compatible con cada target. La prueba real de un hijo que maneja SIGTERM termina alrededor de 4,1 s en Windows; no se garantiza la contención de descendientes.

### Changed
- **Contrato, roadmap e inspección de seguridad**: REQ-hooks-024/025 y pruebas de lectores, bypass, adaptadores y fallos actualizados. E1.17 cerrado con IDD (`idd/archive/2026-10-08-hook-boundary-reliability/`), revisión de seguridad y validación dirigida aprobadas; E1.21 queda como siguiente trabajo. El informe `docs/analysis/2026-10-08-hook-security-hardening.md` documenta reproducciones y mejoras pendientes, sin afirmar una auditoría completa ni cambiar la política vigente.

**Verificación directa**: `node scripts/check.js` (3388 tests pasando, 0 fallos y 0 omitidos), incluida la generación de los siete targets. `go test ./...` pasando; reproducciones rojo→verde JS/Go y revisión acotada registradas en IDD.

## [2.117.8] - 2026-10-08

### Fixed
- **Los instaladores recorrían el almacén de Engram sin necesitarlo (E1.23)**: los siete `setup:*` dejan de ejecutar `engram doctor` antes y después del setup, evitando dos sondas que podían agotar 60 s cada una y cuyo resultado solo generaba un aviso. Se conservan la detección del binario, MCP y protocolo, la compatibilidad del ciclo de vida, el registro idempotente y el comportamiento fail-open. El diagnóstico global sigue disponible con `ospec doctor`.

### Changed
- **Contrato y documentación**: REQ-install-028 y guías de instalación EN/ES describen las comprobaciones por target y el diagnóstico explícito. Roadmap E1.23 hecho con IDD (`idd/archive/2026-10-08-install-engram-no-doctor/`).

**Verificación directa**: `node scripts/check.js` (3382 tests pasando, 0 fallos y 0 omitidos), incluida la generación de los siete targets. Reproducción rojo→verde en los siete targets y 71 pruebas enfocadas pasando.

## [2.117.7] - 2026-10-08

### Fixed
- **Los `setup:*` locales instalaban un hook Go desfasado (E1.22)**: `ensureRuntimeBinary` reutilizaba cualquier `release/dist/ospec-hooks-<os>-<arch>` existente, que está fuera de git, y nunca recompilaba; en el checkout había uno de junio, así que VS Code, Cursor, Copilot, Antigravity y Claude instalados desde el checkout llevaban un hook sin E1.16 ni cambios Go posteriores. Ahora, con Go disponible, el binario se recompila si es más antiguo que `cmd/`, `internal/`, `go.mod` o `go.sum`, y se reutiliza si está al día; sin Go se usa el existente con un aviso de posible desfase. Las instalaciones del Marketplace no se veían afectadas. Spec `install` §4.5.

### Changed
- **Roadmap**: E1.22 `stale-hooks-binary` hecho. Hecho con IDD (`idd/archive/2026-10-08-stale-hooks-binary/`).

**Verificación directa**: `node scripts/check.js` (3374 tests pasando, 0 fallos y 0 omitidos).

## [2.117.6] - 2026-10-08

### Changed
- **Roadmap: E1.21 `idd-checks-config-guidance`**: sin `checks:` en `idd/config.yaml` (nada crea el fichero), `checks-pass` no se puede satisfacer, `ospec next` repite `ospec check`, `close` se rechaza y `ospec doctor` lo da por bueno; la skill `idd` no lo menciona. Reproducido en un consumidor temporal. Corrección mínima aceptada por el usuario: `next`/`check` nombran lo que falta, la skill propone el comando de test y lo escribe solo con aprobación, y doctor avisa con un cambio abierto sin checks. Se ejecuta después de E1.17; la corrección sigue sin implementar. Hecho con IDD (`idd/archive/2026-10-08-roadmap-idd-config-checks/`).

**Verificación directa**: `node scripts/check.js` (3371 tests pasando, 0 fallos y 0 omitidos). Comprobación documental: `git diff --check`.

## [2.117.5] - 2026-10-08

### Fixed
- **El hook PreToolUse concedía permisos que el host habría pedido (E1.16, OSP-017)**: sin ninguna objeción, los hooks JS y Go devolvían `permissionDecision: "allow"`, y Claude Code y VS Code lo tratan como aprobación que se salta su propio aviso de permisos. Con el plugin instalado, un Write que el host deniega sin plugin se ejecutaba. Ahora, sin objeción, el hook no escribe nada y sale con 0, así que el host aplica su modo, avisos y reglas. Las decisiones explícitas no cambian: `deny`, `ask`, el `ask` del error de parseo y la degradación de `ask` a `allow` en `bypassPermissions`. Codex sigue recibiendo `{}` y Cursor `permission: "allow"`. Verificado en real con Claude Code: el mismo Write se deniega ahora con y sin plugin. Spec de hooks (§3.1 y Step 7), hooks-runtime y git-collaboration-guard alineadas; el fixture de paridad pasa a `pre-tool-use-neutral.json` con salida vacía.

### Changed
- **Roadmap**: E1.16 hecho; E1.17 `hook-boundary-reliability` (OSP-001/002/003) pasa a `next-eligible`. Hecho con IDD (`idd/archive/2026-10-08-hook-neutral-permissions/`).

**Verificación directa**: `node scripts/check.js` (3371 tests pasando, 0 fallos y 0 omitidos).

## [2.117.4] - 2026-10-08

### Changed
- **Prioridades OSP para la siguiente sesión**: el roadmap antepone E1.16 (OSP-017, permisos neutrales), E1.17 (OSP-001/002/003, secretos y launcher), E1.18 (OSP-018, frescura de evidencia y estado), E1.19 (OSP-019, contexto del revisor IDD) y E1.20 (OSP-020, documentación de instalación). E1.16 pasa a `next-eligible`; E2.1 queda pendiente para retomarse después. Cada ítem conserva su evidencia, alcance mínimo y criterios de cierre. Las correcciones siguen sin implementar. Hecho con IDD (`idd/archive/2026-10-08-prioridades-osp-siguiente-sesion/`).
- **Evidencia para retomar el trabajo**: [análisis fechado](docs/analysis/2026-10-08-osp-permisos-y-evidencia.md) con reproducción real del permiso, probes del launcher y secretos, contraejemplo de configuración verificadora excluida de la huella y revisión IDD en un consumidor aislado. Distingue defectos confirmados, sobrecarga de contexto, bloqueo de formato no demostrado y verificaciones todavía pendientes; priorizar no aprueba una política nueva de bypass.

**Verificación directa**: `node scripts/check.js` (3368 tests pasando, 0 fallos y 0 omitidos). Comprobación documental: `git diff --check`.

## [2.117.3] - 2026-10-08

### Changed
- **Cinco oportunidades de mejora continua aceptadas en el roadmap**: se concretan E1.12 (continuidad y reanudación de IDD), E1.13 (Strict TDD según el modo activo) y E2.1 (contrato de conocimiento arquitectónico); se añaden E1.15 (coherencia de la política de revisiones sucesoras, pendiente de decisión humana) y E4.4 (experimento de recursos, empezando por cuatro ejecuciones A/B de effort). Cada oportunidad incluye evidencia, alcance, alternativas y criterios de aceptación. E2.1 conserva `next-eligible` y E1.12 destaca por su retorno inmediato en paralelo. La entrega actualiza la planificación; las capacidades siguen pendientes. Hecho con IDD (`idd/archive/2026-10-08-oportunidades-mejora-continua/`).

**Verificación directa**: `node scripts/check.js` (3368 tests pasando, 0 fallos y 0 omitidos). Comprobación documental: `git diff --check`.

## [2.117.2] - 2026-10-08

### Changed
- **Checkpoint de cierre de la Etapa 1: `continue`** ([informe](docs/analysis/2026-10-08-checkpoint-etapa-1.md)): medido en v2.117.1, todas las filas de objetivos de la etapa se cumplen. Router más protocolo IDD: 8,6–9,0 KB (objetivo ≤ 16 KB). Las 7 obligaciones activas solo se cierran con evidencia que registra el CLI. Un cambio trivial crea 0 documentos. Las preguntas llegan en un solo lote por cambio. Hay 31 skills por defecto. La tabla «Objetivos medibles» del roadmap gana la columna «Cierre E1 (v2.117.1)», y el objetivo de preguntas pasa a ser «un solo lote, solo en los cuatro gates». Salvedad registrada: el criterio de E1.6 se probó en real solo en Claude Code.
- **Roadmap**: los follow-ups de la etapa pasan a ser ítems `pending` en paralelo con la Etapa 2: E1.11 `idd-protocol-hygiene` (codificación al editar, `ospec next` pide declarar el plan y corrección de un plan sobredeclarado), E1.12 `session-hook-idd` (`Stop` y `PreCompact` no ven los cambios IDD), E1.13 `idd-openspec-asymmetries` (Strict TDD del pre-commit y `.ospec/`) y E1.14 `codex-repo-runtime`. Lo siguiente es E2.1 `knowledge-map-contract`. Hecho con IDD (`idd/archive/2026-10-08-checkpoint-etapa-1/`).

**Verificación directa**: `node scripts/check.js` (3368 tests pasando, 0 fallos y 0 omitidos).

## [2.117.1] - 2026-10-08

### Fixed
- **`setup:vscode --dry-run` rompía el plugin instalado (E1.10, REQ-install-039)**: la simulación construía en `dist/vscode`, el árbol que VS Code carga en vivo, y salía antes de sustituir `__OSPEC_SHARED_DIR__` y `__OSPEC_RUNTIME_DIR__`, así que VS Code cargaba una versión rota. Ahora el dry-run construye, valida y sustituye los marcadores en un directorio temporal que borra después; `dist/vscode` queda igual byte a byte (o ausente si no existía). Verificado en real comparando el hash de `dist/vscode` antes y después.
- **Instalación de VS Code fallida a medias**: si la copia del binario de hooks o la sustitución de marcadores fallaba después de la build, `dist/vscode` quedaba publicado con marcadores sin sustituir. `runConfigure` acepta un paso `prepareTree(dir)` que corre sobre el staging ya validado antes de publicarlo (y sobre el destino tras una publicación en sitio); `setup:vscode` prepara ahí el árbol, de modo que un fallo deja la instalación anterior intacta y sin staging, copia de seguridad ni cerrojo. La fase «Preparar el plugin» pasa a formar parte de «Generar y validar».

### Changed
- **Roadmap**: E1.10 `vscode-dry-run` hecho; lo siguiente sigue siendo el checkpoint de cierre de la Etapa 1, en una sesión aparte. Hecho con IDD (`idd/archive/2026-10-08-vscode-dry-run/`).

**Verificación directa**: `node scripts/check.js` (3368 tests pasando, 0 fallos y 0 omitidos).

## [2.117.0] - 2026-10-08

### Added
- **Salida común de los instaladores (E1.9, REQ-install-038)**: los 7 `setup:*` y el paso Engram escriben por `scripts/configure/install-output.js`, en español: cabecera con el host, una línea por fase `✓ [n/N] fase (s)` (en terminal interactiva la fase en curso se ve como `… [n/N] fase` y se reescribe en su sitio al terminar) y un resumen final con destino, ficheros, paquetes, siguiente paso y tiempo total, o `✗ Instalación fallida · <host> (código N)`. Nuevo `--verbose`: muestra la salida de los validadores, la copia del binario de hooks y la salida de la CLI `claude`, que por defecto se ocultan. Los avisos y errores salen siempre, y una build fallida muestra siempre la salida del validador.

### Fixed
- **`setup:vscode` con VS Code abierto**: en Windows, renombrar `dist/vscode` mientras VS Code (o una terminal dentro) lo tiene abierto fallaba con `filesystem mutation failed for unknown path after 4 attempts (EPERM)`. La publicación sigue siendo un renombrado atómico, pero para `dist/vscode`, si choca con `EPERM`, `EACCES` o `EBUSY`, escribe en su sitio el árbol ya validado (sobrescribe y poda dentro de las raíces gestionadas) y lo vuelve a validar; el resumen lo indica. Verificado con un proceso real bloqueando el directorio.
- **Errores accionables del sistema de ficheros**: un bloqueo que persiste tras los reintentos nombra la operación, la ruta y el host que hay que cerrar («Cierra VS Code (o el proceso que use esa ruta) y reintenta la instalación.»); antes la publicación no pasaba operación ni ruta. Si la publicación en sitio también falla, el error dice que el destino ha quedado a medio actualizar.
- **Excepciones de un instalador**: el envoltorio común las convierte en `error: …` con código 1 y resumen de fallo, en lugar de terminar con `fatal:` y la pila (que sigue saliendo con `--verbose`).

### Changed
- **Roadmap**: E1.9 `install-cli-ux` pasa a hecho; lo siguiente es el checkpoint de cierre de la Etapa 1, en una sesión aparte. Hecho con IDD (`idd/archive/2026-10-08-install-cli-ux/`).

**Verificación directa**: `node scripts/check.js` (3364 tests pasando, 0 fallos y 0 omitidos).

## [2.116.0] - 2026-10-08

### Added
- **`ospec doctor` cubre los 7 targets (E1.7 (b), REQ-idd-019)**: además de Claude Code, diagnostica Codex, Cursor, Antigravity, OpenCode y GitHub Copilot CLI (por el `.ospec-workflow-install.json` de su instalador global; Codex respeta `CODEX_HOME`) y VS Code (por las entradas `ospec-workflow` de `chat.pluginLocations` en VS Code y VS Code Insiders, como lista o como mapa). Por host: instalación (`error` con manifiesto ilegible, sin versión o `0.0.0`), runtime `scripts/ospec.js` ausente (`error`), marcadores sin sustituir en skills o agentes (`error`), router ausente, copia del orquestador anterior a E0.4 en el `AGENTS.md` de Codex u `opencode.json` sin `instructions/*.md` (`warn`), presupuesto de 4 KB, hooks ausentes (`error`) y Engram. En VS Code avisa de varias builds registradas (`warn`), de entradas que cargan el checkout fuente o rutas inexistentes (`error`) y de `chat.agentFilesLocations` que cargan dos veces los agentes del plugin. `install-drift` compara cada host con el checkout, `sdd-package` nombra todos los hosts sin SDD y `codex-repo` avisa de una instalación de Codex en el repositorio sin protocolo IDD. Engram se sondea en cada host con una sola ejecución de `engram version` y `engram doctor`. `--target <host>` acepta los 7 hosts y comprueba solo ese.

### Changed
- **Documentación de VS Code**: el README (en/es) y `docs/plugin-installation(.es).md` retiran la «Opción A» (raíz del repositorio en `chat.pluginLocations`) y la instalación desde una URL Git, rotas desde E0.4 y E1.6 porque el source lleva marcadores sin sustituir y todo el paquete SDD; la vía es `npm run setup:vscode`, que registra `dist/vscode`. La resolución de problemas describe el doctor de los 7 hosts.
- **Roadmap**: E1.7 `ospec-doctor` pasa a hecho. Nuevo ítem E1.9 `install-cli-ux`, elegible por decisión del usuario: arreglar el `EPERM` de `setup:vscode` con VS Code abierto y dar a los 7 instaladores progreso, errores accionables y un resumen común. Hecho con IDD (`idd/archive/2026-10-08-ospec-doctor-targets/`).

### Fixed
- **Aislamiento del test del CLI `doctor`**: `scripts/ospec.test.js` ya no hereda `APPDATA`, `CODEX_HOME` ni `XDG_CONFIG_HOME` reales. La instalación `0.0.0` de `~/.copilot` que detecta el doctor en la máquina del autor la dejó, el 2026-08-14, una versión en desarrollo de `tests/integration/installation-convergence.test.js`; la versión commiteada ya usa `--dest` y la suite completa no modifica ningún manifiesto real.

**Verificación directa**: `node scripts/check.js` (3349 tests pasando, 0 fallos y 0 omitidos).

## [2.115.0] - 2026-10-08

### Added
- **`ospec doctor` (E1.7 (a), REQ-idd-019)**: diagnóstico de solo lectura de la instalación y del proyecto. Cada comprobación da `ok`, `info`, `warn` o `error`; los avisos y errores llevan causa y acción, y el comando sale con 1 solo si hay un error. `--json` imprime el resultado y `--target claude` limita los hosts. Comprueba el runtime; desde el checkout, `dist/` y la instalación desfasados respecto al checkout y los git hooks; en el proyecto, `idd/config.yaml`, el modo, el paquete SDD, los cambios IDD y SDD interrumpidos con el comando que los reanuda, las asimetrías IDD/openspec y las guardas `DISABLE_*`; y en Claude Code, el plugin, los hooks, el bloque del router (ausente, desfasado o duplicado), el presupuesto *always-on* de 4 KB y Engram. Los otros seis targets llegan en E1.7 (b).

### Changed
- **Detección de Engram en el runtime**: pasa de `scripts/configure/engram-setup.js` a `scripts/lib/engram-detect.js`, que siguen usando los instaladores. Enmienda acotada de `adr-20261002-003` y de REQ-session-memory-002: el doctor puede detectar si Engram está instalado, nunca lee memorias ni llama a `mem_*`, y ningún resultado de Engram es un error.
- **Documentación**: las guías de instalación empiezan la resolución de problemas por `ospec doctor`.
- **Roadmap**: E1.7 (a) entregado; queda (b), que cierra la Etapa 1. Hecho con IDD (`idd/archive/2026-10-08-ospec-doctor/`).

**Verificación directa**: `node scripts/check.js` (3332 tests pasando, 0 fallos y 0 omitidos).

## [2.114.2] - 2026-10-08

### Fixed
- **`/sdd-new` y `/sdd-lite` reciben la petición completa (E1.8, REQ-generator-026)**: piden una sola entrada, `${input:request}`, en vez de un nombre y una intención por separado. En Claude, `/sdd-new Quiero poder …` ya no llega con `Quiero` como nombre y `poder` como intención. El primer token es el nombre del cambio solo si es kebab-case con guion (`add-login`); si no, el orquestador deriva el nombre de la petición.
- **Comandos con una sola entrada**: el generador sustituye una única `${input:x}` por la cadena completa (`$ARGUMENTS`) en Claude, OpenCode y Codex, y Claude deja de declarar `arguments` para esos comandos. Afecta también a comandos como `sdd-apply`, que en OpenCode y Codex pasan de `$1` a `$ARGUMENTS`. Los comandos con varias entradas siguen posicionales.

### Changed
- **Roadmap**: E1.8 `sdd-new-intent-argument` pasa a hecho, con prueba real en Claude Code con y sin nombre de cambio. E1.7 `ospec-doctor` pasa a elegible. Hecho con IDD (`idd/archive/2026-10-08-sdd-new-intent-argument/`).

**Verificación directa**: `node scripts/check.js` (3310 tests pasando, 0 fallos y 0 omitidos).

## [2.114.1] - 2026-10-08

### Changed
- **Roadmap**: nuevo ítem por demanda E5.8 `sdd-marketplace-plugin`, para publicar un segundo plugin `ospec-workflow-sdd` en el marketplace de Claude, que hoy solo ofrece la build sin SDD. Queda aplazado por decisión del usuario; lo siguiente sigue siendo E1.8. Hecho con IDD (`idd/archive/2026-10-07-roadmap-sdd-marketplace-plugin/`).

**Verificación directa**: `node scripts/check.js` (3307 tests pasando, 0 fallos y 0 omitidos).

## [2.114.0] - 2026-10-08

### Changed
- **README y documentación de producto con IDD por defecto (E1.6 d3)**: el README en inglés y en español, las guías de instalación, `docs/README.md`, `docs/en/README.md` y la web (`openwiki/` y `web-doc/astro.config.mjs`) presentan IDD como flujo por defecto, con sus señales, obligaciones, gates, `idd/config.yaml` y `mode: sdd`, y SDD como modo opcional con `--with-sdd`/`--no-sdd`. Las páginas K1–K12 de la web quedan marcadas como históricas, y `docs/en/README.md` deja de citar la revisión v1 retirada.
- **Lema IDD en los manifiestos (REQ-install-037)**: `package.json`, `.plugin.json` y `.claude-plugin/plugin.json` publican la misma descripción, con IDD primero y SDD como modo opcional. El marketplace de Claude copia la descripción del manifiesto en vez de tener la suya y añade la palabra clave `idd`.
- **Roadmap**: E1.6 `idd-default-entry` pasa a hecho. La prueba real del «hecho cuando», en Claude Code con la build por defecto (`claude -p --plugin-dir`, Sonnet, $0,30), carga 0 skills, agentes o comandos SDD y crea y cierra un cambio IDD con documento vivo. Lo siguiente es E1.8. Hecho con IDD (`idd/archive/2026-10-07-idd-default-docs/`).

### Known issues
- El marketplace publicado en la rama `release` se construye sin `--with-sdd`, así que quien instala desde él no puede activar SDD. Para usar SDD en Claude Code hay que instalar desde un checkout con `npm run setup:claude -- --with-sdd`. Queda como follow-up.

**Verificación directa**: `node scripts/check.js` (3307 tests pasando, 0 fallos y 0 omitidos).

## [2.113.0] - 2026-10-08

### Added
- **Paquete SDD opcional (E1.6 d2, REQ-generator-025)**: las skills, los agentes (con el orquestador), los comandos `/sdd-*` y las reglas `sdd-*` solo se instalan con `--with-sdd`. Los agentes `review-*`, `skills/_shared/` y el runtime se quedan, porque IDD los usa. Por defecto, el orquestador pasa de 44–61 KB a 0, las skills instaladas de 47–48 a 31, los agentes de 22–23 a 6 y el listado de skills de Codex de 6,4 a 4,2 KB.
- **`--with-sdd` y `--no-sdd` en los 7 instaladores e `install-target` (REQ-install-036)**: sin flag, una reinstalación conserva SDD si la instalación anterior lo traía (según su manifiesto de propiedad o su directorio de agentes) y lo avisa; `--no-sdd` lo quita. Quien instaló antes de esta versión conserva SDD al actualizar.
- **Paquetes en el instalador TUI**: la pantalla de revisión ofrece «Modo SDD» y «Extras», que se activan con las teclas 1 y 2; el adaptador los pasa al instalador como `--with-sdd` y `--with-extras`.

### Changed
- **Router**: si se pide SDD y no está instalado, indica que hay que reinstalar con `--with-sdd`. *Always-on* sube 64 B (3,1–3,5 KB).
- **Validadores**: Cursor, Antigravity, Copilot y OpenCode ya no exigen el directorio de comandos o prompts, que una instalación sin SDD no tiene.
- **Banco**: construye el plugin siempre con `--with-sdd`, así que los dos brazos conservan el plugin con el que se midieron `sdd-baseline-3` e `idd-2`. `bench-margins-5` (esquema 4) cambia `candidate_digest` por `candidate_digests` y añade `hosts/claude.js` a la excepción de huella; el checkpoint de `idd-2` sigue dando `continue` (REQ-bench-005).
- **Roadmap**: E1.6 (d2) entregado y hecho con IDD (`idd/archive/2026-10-07-sdd-optional-package/`). Lo siguiente es (d3): README y documentación de producto.

### Fixed
- Los revisores `review-*` citaban `skills/sdd-verify/SKILL.md` desde el módulo compartido que incrustan; la referencia se quita para que no apunte a un fichero ausente sin SDD.

**Verificación directa**: `node scripts/check.js` (3306 tests pasando, 0 fallos y 0 omitidos).

## [2.112.0] - 2026-10-08

### Changed
- **IDD es el flujo por defecto (E1.6 d1)**: el router manda a IDD (skill `idd`) los cambios de código que no son una petición de SDD, sin necesidad de `mode: idd`. Las preguntas y el trabajo de solo lectura siguen directos, y un cambio se hace directo solo si el usuario lo pide expresamente sin IDD. `resolveMode` da `idd` cuando ni el cambio ni `idd/config.yaml` declaran modo (REQ-idd-001, REQ-generator-022 y REQ-generator-024).
- **Aviso para proyectos SDD**: un proyecto sin `mode` en `idd/config.yaml` pasa a IDD aunque tenga `openspec/`. Para conservar el comportamiento anterior (trabajo directo y SDD solo con `/sdd-*` o petición explícita), declarar `mode: sdd` en `idd/config.yaml`. Los cambios SDD en curso terminan en SDD.
- **Contexto**: *always-on* sube 117–140 B por target (3,0–3,4 KB, bajo el límite de 4 KB) y el listado de skills, 13 B; techos de `scripts/fixtures/context-baseline.json` actualizados.
- **Roadmap**: E1.6 (d) se entrega en tres PRs; (d1) hecho y primer ítem ejecutado con IDD en este repositorio (`idd/archive/2026-10-07-idd-default-mode/`). Lo siguiente es (d2), las fases SDD en el paquete `--with-sdd`.

**Verificación directa**: `node scripts/check.js` (3273 tests pasando, 0 fallos y 0 omitidos).

## [2.111.0] - 2026-10-07

### Added
- **Corrida `idd-2` y checkpoint `continue` (E1.6)**: record `scripts/evals/bench/records/idd-2.json` e [informe](docs/analysis/2026-10-07-bench-idd-2.md). Con el gate `open-facts` de v2.110.0, los seis escenarios terminan con 43/43 checks y 0 escapados. Gastan 3,06 M tokens ($2,07), el 4,7 % de `sdd-baseline-3`, con un mensaje de preguntas por escenario. El checkpoint con `bench-margins-4` da `continue`, sin vetos.
- **Comparación de calidad de las entregas** (`scripts/evals/quality/`): `collect` guarda el diff de producto de cada escenario y brazo, sus métricas (líneas por categoría, proporción de test, documentación, suite) y el mutation score de los tests entregados, sin modelo. `judge` hace una revisión a ciegas por pares, anónima y en los dos órdenes, y puntúa corrección, legibilidad, diseño, tests y alcance. `report` genera las tablas. Es análisis fuera del harness del banco, así que no cambia `harness_digest`. Los resultados de `sdd-baseline-3` frente a `idd-2` quedan en `results/`: mutation score medio del 83,1 % frente al 81,8 %, y el juez prefiere IDD en 5 de 6 escenarios.

### Changed
- **Roadmap**: E4.1 `bench-scenarios` pasa a `done`. Lo siguiente es E1.6 (d), IDD como flujo por defecto. Follow-up del protocolo IDD: editar ficheros de texto respetando su codificación, porque una entrega dejó un README en ISO-8859-1.

**Verificación directa**: `node scripts/check.js` (3273 tests pasando, 0 fallos y 0 omitidos).

## [2.110.0] - 2026-10-07

### Added
- **Gate `open-facts` (REQ-idd-018)**: `ospec record intent` exige declarar los hechos abiertos: las preguntas de comportamiento que ni la petición ni el código fijan, como valores por defecto, entradas inválidas, error o silencio, normalización y compatibilidad (`--open-fact`, repetible), o bien `--no-open-facts --basis`. Si falta la declaración, el intento se rechaza con `facts-undeclared`. Los hechos abiertos abren el gate `open-facts`: `next` lo pide antes de cualquier obligación y devuelve todas las preguntas juntas, y solo lo resuelve la respuesta del usuario. El `state.yaml` guarda la declaración en `facts`; los estados anteriores siguen siendo válidos.
- **Contrato público desde `package.json` (REQ-idd-012)**: `public-contract` se deriva también de los ficheros que publica un `package.json` no privado en la raíz (`main`, `types`, `typings`, `bin` y las rutas de `exports`), con el motivo «published by package.json». Un manifiesto ausente o mal formado no publica nada.

### Changed
- **Protocolo `idd`**: antes de abrir el cambio, el agente lee el código, lista los hechos abiertos sin decidirlos y los pregunta todos juntos. Si el host no tiene herramienta de preguntas, termina el turno con ellas. REQ-idd-008 pasa a cuatro gates y REQ-generator-024 lo recoge.
- **Roadmap**: revisión de IDD de E1.6 entregada. Lo siguiente es la corrida `idd-2` contra `sdd-baseline-3`. Un smoke real en `brownfield` pasa de 3 defectos escapados a 0, con una pregunta decisiva y 467 k tokens.

**Verificación directa**: `node scripts/check.js` (3264 tests pasando, 0 fallos y 0 omitidos).

## [2.109.1] - 2026-10-07

### Added
- **Primera corrida del brazo IDD (E1.6, PR c)**: record `scripts/evals/bench/records/idd-1.json` e [informe](docs/analysis/2026-10-07-bench-idd-1.md). Los seis escenarios se completan en 10 minutos con 1,74 M tokens ($1,08), el 2,6 % de `sdd-baseline-3`, y sin subagentes. Pasan 37 de 43 checks: escapan 6 defectos (3 en brownfield, 2 en public-library y 1 en bugfix), así que el checkpoint con `bench-margins-4` da `revise`, por escapados y por regresiones.

### Changed
- **Roadmap**: E1.6 (c) entregado; (d), el cambio de default, no se ejecuta. Causas: el agente IDD no hizo ninguna pregunta (SDD hizo 13, 5 decisivas) y decidió él mismo las reglas de negocio; y las señales de impacto, aunque se calcularon en los seis cambios, solo derivaron `always`, porque sus patrones buscan convenciones de directorio. Decisión del usuario: añadir un cuarto gate, «hechos abiertos», derivar señales sin configuración y, después, medir `idd-2` contra la misma línea base.

**Verificación directa**: `node scripts/check.js` (3253 tests pasando, 0 fallos y 0 omitidos).

## [2.109.0] - 2026-10-07

### Added
- **Brazo `idd` del banco (E1.6, PR b)**: `scripts/evals/bench/arms.js` habilita `--arm idd`. En el setup no medido, el agente escribe `idd/config.yaml` con `mode: idd` y el check `npm test`, el mismo comando que `sdd-init` registró para el brazo `sdd`. El setup termina cuando ese fichero se lee en modo IDD. El cambio entra con `/ospec-workflow:idd <brief>`, porque el router no se carga en la configuración aislada del banco, y termina cuando `ospec close` deja un cambio en `idd/archive/` (REQ-bench-006). `driver.js` no cambia.
- **Excepción de huella verificada**: los márgenes pasan a `bench-margins-4` (schema 3), con los mismos umbrales que `bench-margins-3` y un campo `harness_exception`. El checkpoint acepta un harness distinto solo para el par declarado, en esa dirección: `sdd-baseline-3` (`42261bd0…`) → huella actual, con `arms.js` y `checkpoint.js` como únicos ficheros cambiados. El resultado y el informe lo hacen constar (REQ-bench-005). `harness-exception.test.js` comprueba que la huella actual es la declarada, que restaurar esos dos ficheros desde `__fixtures__/harness-baseline/` reconstruye la de la línea base y que el brazo `sdd` se comporta igual. Así no hay que repetir la línea base, que costaría unos 66 M tokens.

### Changed
- **Roadmap**: E1.6 (b) entregado. Lo siguiente es (c): las seis corridas IDD, el checkpoint contra `sdd-baseline-3` y su informe.

**Verificación directa**: `node scripts/check.js` (3253 tests pasando, 0 fallos y 0 omitidos).

## [2.108.1] - 2026-10-07

### Fixed
- **Compatibilidad del ciclo de sesión de Engram**: `scripts/configure/engram-setup.js` comprueba `codex-register`, `codex-resolve` y `codex-session-end` con entrada vacía y timeout de tres segundos, sin crear sesiones. El setup identifica operaciones incompatibles o desconocidas y evita anunciar como operativo un registro que solo tiene plugin y MCP presentes. La confirmación de identidad sigue correspondiendo al hook del runtime.
- **Lanzamiento de hooks nativos**: `scripts/hooks/ospec-codex-hook.js` fija los marcadores de Codex dentro del proceso Node y conserva la selección Go/Node y la adaptación de resultados del launcher compartido. `scripts/lib/target-transform.js` elimina las asignaciones específicas del shell que provocaban `Hook failed` en PowerShell; las llamadas seguras conservan la aprobación normal y las prohibidas siguen bloqueadas.
- **Instalación en homes gestionados**: `scripts/configure/install-codex.js` respeta `CODEX_HOME` absoluto. Los productores SessionStart Node y Go reconocen el runtime activo y las skills compartidas; el instalador conserva los enlaces de `AGENTS.md` al archivo global regular validado. Las comparaciones usan rutas reales para admitir alias de directorios, como `/var` y `/private/var` en macOS. Esto cubre instalaciones directas y gestionadas por Orca sin modificar el host ni admitir destinos arbitrarios.
- **Migración de hooks existentes**: la reinstalación sustituye solo handlers propios, conserva los de terceros incluso en grupos mixtos y no duplica hooks. Las guías de instalación en español e inglés y los informes de `docs/testing/` documentan la reparación y sus límites.

**Verificación directa**: `node scripts/check.js` (3248 tests pasando, 0 fallos y 0 omitidos). Generación de los siete targets, `go test ./...`, 255 pruebas de la selección con cobertura de líneas del 91,93 % y 24 llamadas de hooks instalados entre cmd, Windows PowerShell 5.1, PowerShell 7 y Git Bash en los homes global y de Orca. El nuevo arranque automático del host queda pendiente de reinicio o reanudación.

## [2.108.0] - 2026-10-07

### Added
- **Protocolo IDD en los 7 targets (E1.6, PR a)**: nueva skill `idd` (`skills/idd/SKILL.md`, 4,5 KB, bajo demanda). Trabaja el cambio con el CLI `ospec`: sigue `ospec next` y su `next_step.how`, registra evidencia solo con `ospec run`, `check` y `review`, se detiene solo en los tres gates (intención ambigua, operación irreversible y ADR enmendado o contradicho) y nombra `work-unit-commits`, `branch-pr` y `chained-pr` para la entrega, que decide el usuario (REQ-generator-024).
- **Ruta del CLI instalado**: en Claude, el protocolo usa `${CLAUDE_SKILL_DIR}/../../scripts/ospec.js`. En el resto de targets lleva el marcador `__OSPEC_RUNTIME_DIR__`, que cada instalador sustituye por el directorio de su runtime: la raíz de instalación en Copilot, OpenCode, Cursor y Antigravity, `~/.codex/ospec-workflow` en Codex, `dist/vscode` en VS Code y `.` en `install-target`. Como el marcador de `_shared`, se restaura en `dist/` tras sincronizar (REQ-install-035).

### Changed
- **Router**: con `mode: idd` en `idd/config.yaml`, los cambios de código que no son una petición SDD entran por la skill `idd`. Sin ese modo, el comportamiento es el de antes, y SDD sigue disponible con `/sdd-*`. *Always-on* sube unos 0,3 KB (2,9–3,3 KB, por debajo de 4 KB) y el listado de skills, 0,2 KB; techos regenerados en `scripts/fixtures/context-baseline.json`.
- **Roadmap**: E1.6 pasa a `in-progress`, con sus cuatro PRs y la decisión de comparabilidad del usuario. Activar el brazo `idd` cambia `harness_digest`, así que `margins.json` declarará el par de huellas y un test verificará que solo cambian `arms.js` y `checkpoint.js` y que el brazo `sdd` se comporta igual, sin repetir `sdd-baseline-3`.

Dos pruebas reales con Claude Code (Sonnet 5.5, unos $0,13 cada una), una con `/ospec-workflow:idd` y otra con el router, arreglan un bug de juguete en IDD: test de reproducción en rojo y en verde, `ospec check` y `ospec close` con archivo en `idd/archive/`.

**Verificación directa**: `node scripts/check.js` (3229 tests pasando, 0 fallos y 0 omitidos).

## [2.107.2] - 2026-10-07

### Changed
- **Roadmap**: nuevo ítem E1.8 `sdd-new-intent-argument` (bugfix), después de E1.6 por decisión del usuario. Corrige que el comando `sdd-new` generado declare dos argumentos posicionales y parta una petición escrita sin nombre de cambio (hallazgo de `sdd-baseline-3`).

**Verificación directa**: `node scripts/check.js` (3206 tests pasando, 0 fallos y 0 omitidos).

## [2.107.1] - 2026-10-07

### Added
- **Línea base del modo SDD `sdd-baseline-3` (E4.1, PR e)**: record `scripts/evals/bench/records/sdd-baseline-3.json` (Claude Code 2.1.289, Sonnet 5.5, persona Sonnet 5.5, plugin v2.107.0) e informe en `docs/analysis/2026-10-07-bench-linea-base-sdd-3.md`. Seis de seis escenarios completos, 43/43 checks ocultos, 0 defectos escapados, 65,7 M tokens ($38,64) y 13 intervenciones, de las que 5 cambian una decisión. Es la línea base contra la que E1.6 medirá IDD; `sdd-baseline-2` queda como histórico.
- Hallazgo registrado en el informe: en Claude, `/sdd-new` declara dos argumentos posicionales y parte una petición escrita sin nombre de cambio. Queda pendiente de corregir.

### Changed
- **Márgenes `bench-margins-3`** (revisión del usuario por cuota): una repetición por escenario y brazo, con los mismos márgenes de `bench-margins-2` (0 escapados medios de diferencia, tokens ≤ 0,9 y veto de regresiones). `sdd-baseline-3` conserva sus tres primeras corridas, hechas con la campaña de tres repeticiones; en el record solo cambió `repetitions` de 3 a 1.
- **Roadmap**: E4.1 (e) entregado y E1.6 `idd-default-entry` como siguiente; README del banco con los márgenes nuevos.

**Verificación directa**: `node scripts/check.js` (3206 tests pasando, 0 fallos y 0 omitidos).

## [2.107.0] - 2026-10-06

### Added
- **Repeticiones en el banco (E4.1, PR d)**: `bench.js run --repetitions <n>` corre cada escenario n veces, repetición a repetición, cada una en su propio workspace. El record pasa a schema 2 (`repetitions` en la identidad y `repetition` en cada corrida) y el informe añade la media de cada escenario; los records de schema 1, como `sdd-baseline-2`, se siguen leyendo como una repetición (REQ-bench-004).
- **Márgenes `bench-margins-2`** (decisión del usuario): 3 repeticiones por brazo; el checkpoint suma medias por escenario, IDD no puede escapar más defectos medios que SDD (`max_mean_delta: 0`) y gasta como mucho el 90 % de sus tokens medios. Un check que SDD pasa en todas sus repeticiones e IDD falla en alguna veta el cambio de default. Una repetición que falta o un número de repeticiones distinto al de los márgenes también obliga a revisar (REQ-bench-005).

### Fixed
- **Cuota agotada del host**: un turno que acaba en HTTP 429 (por ejemplo, el límite de sesión de una suscripción) detiene la corrida sin reintentar, y `bench.js run` termina toda la campaña con código 3 sin registrar la corrida cortada; el mismo comando la reanuda tras el reset. Antes se registraba como `host-error` y la campaña seguía quemando el siguiente escenario (REQ-bench-002).
- **Corridas anuladas en el setup**: `setup-incomplete` y `setup-modified-seed` ya no se juzgan contra la semilla. El informe las muestra como «not judged» en vez de contarles como escapados los checks que la semilla falla.

### Changed
- **Roadmap**: E4.1 registra las decisiones del usuario tras la línea base y su entrega (d). La línea base se repite como `sdd-baseline-3`, con 3 repeticiones, antes de E1.6.

**Verificación directa**: `node scripts/check.js` (3206 tests pasando, 0 fallos y 0 omitidos).

## [2.106.1] - 2026-10-06

### Fixed
- **`validate-phase` en proyectos sin tabla de rutas** (REQ-routing-017): `sdd-init` no escribe `routing:` en `openspec/config.yaml`, y el orquestador prevé ese caso eligiendo `lite` o `standard` («Graceful Degradation»). Pero `validate-phase.js` rechazaba toda ruta salvo `freeform`, así que el agente tenía que pedir permiso para seguir sin validación de transiciones. Lo detectó la línea base del banco en `cli-local`. Ahora, sin tabla, `lite` y `standard` se validan contra sus fases por defecto; cualquier otra ruta sigue necesitando tabla, y una tabla declarada sigue siendo la única autoridad.

### Changed
- El informe de la línea base corrige la causa de una pregunta de `brownfield`: era la pregunta de modo de ejecución del protocolo, no una consecuencia del routing.

**Verificación directa**: `node scripts/check.js` (3196 tests pasando, 0 fallos y 0 omitidos).

## [2.106.0] - 2026-10-06

### Added
- **Línea base del modo SDD (E4.1, PR c)**: record `scripts/evals/bench/records/sdd-baseline-2.json` (Claude Code 2.1.289, Sonnet 5.5, persona Sonnet 5.5, plugin v2.105.1) e informe en `docs/analysis/2026-10-06-bench-linea-base-sdd.md`. Los seis escenarios terminan completos: 43/43 checks ocultos, 0 defectos escapados, 63,1 M tokens ($37,00, 91 % lecturas de caché), 93 minutos y 14 intervenciones, de las que 6 cambian una decisión. Con los márgenes `bench-margins-1`, el brazo IDD de E1.6 no puede escapar ningún defecto y debe gastar como mucho unos 56,8 M tokens.
- Hallazgos del modo SDD registrados en el informe: `sdd-init` no escribe `routing:` y `validate-phase` rechaza entonces toda ruta salvo `freeform`; verify se bloquea esperando confirmar supuestos en la mitad de los escenarios. También los follow-ups del banco: abortar al agotarse la cuota de sesión del host y no contar como escapados los checks de una corrida con el setup incompleto.

### Changed
- **Roadmap**: E4.1 (c) entregado; E1.6 `idd-default-entry` pasa a elegible y E4.1 queda pendiente del brazo IDD, que se ejecuta en E1.6. La fila «Escenarios comparados» registra la línea base.

**Verificación directa**: `node scripts/check.js` (3195 tests pasando, 0 fallos y 0 omitidos).

## [2.105.1] - 2026-10-06

### Fixed
- **Persona del banco (E4.1)**: en la primera corrida de la línea base, la persona con Haiku declaró haber revelado tres hechos ocultos tras contestar solo «Confirmado», y no corrigió un resumen del agente que contradecía uno de ellos. Eso inflaba las preguntas decisivas y podía atribuir a SDD un defecto causado por la persona. Ahora la persona usa Sonnet por defecto, solo declara los hechos cuyo contenido escribe en su respuesta y compara con sus hechos cada resumen o plan que aprueba (REQ-bench-003). La corrida `sdd-baseline-1` se descarta.
- **Identidad del record**: el record y el checkpoint incluyen `harness_digest`, la huella del código del banco (driver, persona, host, record y checkpoint). Un record no se reanuda con otro harness, y dos records de harness distintos no se comparan (REQ-bench-004 y 005).

**Verificación directa**: `node scripts/check.js` (3195 tests pasando, 0 fallos y 0 omitidos).

## [2.105.0] - 2026-10-05

### Removed
- **Lo que quedaba de K12 (E4.1, PR b)**: `worker-record`, `runner`, `run-manifest` y su esquema `schemas/kernel/run-manifest/` (REQ-kernel-contract-schemas-033), `cohort`, `obligation-oracle` y `pilot-checkpoint`, con sus tests, el corpus de 22 tareas, los márgenes, las calibraciones y las instantáneas del piloto Adaptive Repair. Su forma estaba atada al kernel retirado (políticas `fixed` y `adaptive-repair-v1`, medidas de fases, efectos y eventos) y el banco de E4.1 usa su propio record. `k1-compat` y `k1-scope-guard` dejan de registrar esas rutas. El piloto sigue documentado en `docs/analysis/2026-10-03-adaptive-pilot-report.md` y se reproduce con v2.104.0 o anterior.

### Changed
- El intervalo t del 95 % por tarea pasa del runner de K12 a `scripts/evals/bench/stats.js`, con tests propios; el checkpoint del banco lo usa desde ahí.
- **Roadmap**: E4.1 (b) entregado; la fila de K12 en la base entregada queda como retirada.

**Verificación directa**: `node scripts/check.js` (3193 tests pasando, 0 fallos y 0 omitidos).

## [2.104.0] - 2026-10-05

### Added
- **Banco de escenarios con agentes reales (E4.1, PR a)** (`scripts/evals/bench/`, spec `bench`, REQ-bench-001 a 006):
  - Seis escenarios, uno por perfil (CLI local, SaaS pequeño, regulado, brownfield, librería pública y bugfix). Cada uno trae un repositorio semilla, una petición, los hechos que solo conoce el usuario y checks ocultos de aceptación, de hecho y de regresión. Una entrega de referencia por escenario prueba que los checks pasan con una solución correcta y que la semilla falla la aceptación.
  - Driver por turnos sobre `claude -p` con el plugin construido desde el checkout y un `CLAUDE_CONFIG_DIR` propio del banco. El setup del proyecto queda fuera de la medición: la persona solo conoce su objetivo, y un setup que modifica la semilla anula la corrida (`setup-modified-seed`). Una prueba de humo con Haiku detectó que, sin esa separación, el agente arreglaba el bug durante el init. La corrida acaba cuando el brazo da el cambio por terminado o al llegar al tope de turnos o de coste.
  - Persona simulada (modelo barato, sin herramientas, con salida estructurada): clasifica cada mensaje del agente, contesta con los hechos ocultos solo si se le pregunta y marca las preguntas que cambian una decisión.
  - Métricas por corrida: tokens de todos los modelos (subagentes incluidos), coste, duración, turnos, preguntas, preguntas decisivas, intervenciones y defectos escapados. El record versionado ata cada corrida a host, modelo, build del plugin, persona y corpus, y no se reanuda con otra identidad.
  - Checkpoint con márgenes predeclarados (`margins.json`, `bench-margins-1`): IDD no puede escapar más defectos en total y tiene que gastar como mucho el 90 % de los tokens del modo SDD. Fijos en código: records incomparables, corridas incompletas y cualquier check que SDD pasa e IDD falla obligan a revisar.
  - CLI `node scripts/evals/bench/bench.js list|run|report|checkpoint`. `run` gasta tokens y nunca corre en `npm test`. El brazo `idd` queda declarado y se niega a correr hasta E1.6.

### Changed
- **Roadmap**: E4.1 registra las decisiones del usuario (un host, persona con hechos ocultos, Sonnet 5.5 con una repetición, márgenes y retirada de K12) y su entrega en tres PRs.

**Verificación directa**: `node scripts/check.js` (3241 tests pasando, 0 fallos y 0 omitidos).

## [2.103.0] - 2026-10-05

### Fixed
- **Scripts de SDD que no llegaban al runtime (E1.4, PR d)**: las skills y los agentes de SDD citan por ruta `scripts/archive-transaction-run.js`, `scripts/lib/apply-resume.js`, `scripts/lib/lifecycle-hooks.js`, `scripts/lib/quality-gates.js` y `scripts/lib/verify-lineage.js`, pero no se distribuían, así que en un proyecto consumidor esos pasos no podían ejecutarse. Pasan a `RUNTIME_ENTRY_SCRIPTS` con sus dependencias; el runtime pasa de 82 a 89 ficheros, sin dependencias colgando.
- Los comentarios de `lifecycle-hooks.js` dejan de escribir una ruta de unidad de Windows literal, que el validador de GitHub Copilot rechaza en el dist; `k1-scope-guard` registra el fichero como evolución sucesora.

### Added
- **Test de cobertura del runtime** (`scripts/configure/cli.test.js`): todo script que citan skills, agentes, reglas, comandos o hooks, que exista en el repositorio y no sea un test, debe distribuirse.

### Changed
- **Roadmap**: E1.4 `ospec-check-and-close` queda cerrado; pasan a elegibles E4.1 `bench-scenarios` (empezando por el brazo del modo SDD, línea base antes de E1.6) y E2.1 `knowledge-map-contract`.

**Verificación directa**: `node scripts/check.js` (3178 tests pasando, 0 fallos y 0 omitidos).

## [2.102.0] - 2026-10-05

### Added
- **`ospec close --change <id>` (E1.4, PR c)** (REQ-idd-017, `scripts/lib/idd-close.js`):
  - Rechaza con `evidence-stale` si la evidencia de `checks-pass` no es del árbol actual: el último `check` liquidó en ese árbol todo lo que depende de él.
  - Bajo un lock fuera del directorio del cambio, liquida `living-doc`: `change.md` debe conservar las cuatro secciones, con `Plan` y `Decisions` escritos, y entonces se registra `living-doc-current`. Después rechaza con `close-refused` si queda una obligación pendiente o un gate abierto, y registra `status: closed` y `closed_at` (marca de reanudación).
  - Reescribe solo la sección de evidencia de `change.md` y mueve el cambio a `idd/archive/<fecha>-<id>/`. Compara la huella de inventario de O6A antes y después; si el renombrado falla, copia a staging y compara antes de sustituir.
  - Repetir `close` termina un movimiento interrumpido, rechaza un destino con otro contenido (`archive-conflict`) e informa `already_complete` si ya estaba archivado.

### Changed
- **`ospec check`**: un `change.md` al día no cuenta como pendiente (la evidencia la registra `close`); si no lo está, el motivo dice qué le falta. `next` da la pista `how` del documento vivo.
- **Estado `idd-state/v1`** (REQ-idd-003): campo `closed_at` en los cambios cerrados.
- **Spec `idd`**: REQ-idd-017 nuevo; REQ-idd-004 define cuándo el documento vivo está al día y REQ-idd-009 remite al cierre transaccional.
- **Roadmap**: E1.4 (c) entregado, con los cuatro criterios de «hecho cuando» cumplidos; el siguiente es el PR (d).

**Verificación directa**: `node scripts/check.js` (3177 tests pasando, 0 fallos y 0 omitidos).

## [2.101.0] - 2026-10-05

### Added
- **`ospec review` (E1.4, PR b2)** (REQ-idd-016): review de confianza de un cambio IDD con el linaje acotado existente (`review-lineage.js`, esquema v2, solo la lente `trust`):
  - `review start` congela el candidato: las rutas que el diff cambia respecto a la base, la huella de su contenido y las líneas cambiadas, tomadas de una instantánea del árbol de trabajo (objeto *tree* de git con un índice temporal, sin `idd/`). Devuelve la petición para el revisor independiente `review-trust`; si hay un review en curso, devuelve ese.
  - `review record --result <json|@fichero>` congela los hallazgos. Sin `BLOCKER` ni `CRITICAL`, registra la evidencia `frozen-review` (linaje, candidato, árbol y huella de hallazgos).
  - Con un bloqueante, una sola corrección acotada: `review correct` registra los cambios dentro de las rutas congeladas y del presupuesto de líneas, y `review validate` aplica el veredicto de `review-correction` a los IDs congelados. Si la validación falla, el linaje termina.
  - El review sucesor no pide aprobación (REQ-idd-008), pero exige que las rutas revisadas hayan cambiado, y un cambio admite como mucho 3 reviews; al agotarlos, `trust-review` queda pendiente y decide la persona.
- **Caducidad del review**: en cada `check`, `trust-review` vuelve a pendiente si cambian las rutas revisadas o el diff toca otra ruta de frontera de seguridad.
- `idd-workspace.js`: `snapshotTree`, `commitTree`, `treeBlobs` y `treeNumstat`.

### Changed
- **Estado `idd-state/v1`** (REQ-idd-003): campo opcional `reviews` con los linajes, del más antiguo al más reciente. `validateState` exige que `frozen-review` nombre un review aprobado de su candidato.
- **`ospec check` y `next`**: el motivo de `trust-review` dice qué paso del review falta, y `next` da el comando.
- **Roadmap**: E1.4 (b2) entregado; el siguiente es el PR (c), `ospec close`.

**Verificación directa**: `node scripts/check.js` (3166 tests pasando, 0 fallos y 0 omitidos).

## [2.100.0] - 2026-10-05

### Added
- **Evidencia de contrato (E1.4, PR b1)** (REQ-idd-015): en cada `ospec check`, `contract-spec-and-test` se satisface si el diff toca un documento de contrato y un test y ese mismo `check` registró la evidencia `check-run`. La evidencia nombra el árbol, esa `check-run` y los documentos y tests tocados. Si falta algo, la obligación vuelve a pendiente con el motivo (sin documento, sin test o checks sin pasar).
- **Documentos de contrato y tests** (`scripts/lib/idd-contracts.js`): una base para cualquier proyecto (OpenAPI, Swagger, AsyncAPI, protobuf, GraphQL, JSON Schema y `docs/api/**`; `*.test.*`, `*.spec.*` y directorios de test), valores por defecto por stack (`*.d.ts`, `*.pyi`, `*_test.go`, `src/test/**`, `*Tests.cs`…) y la sección `contracts:` de `idd/config.yaml` (`documents`, `tests` y `defaults`). Este repositorio declara `openspec/specs/**`.
- **Evidencia de migración**: `ospec run --obligation migration-compat-and-test --command <test> --plan <compatibilidad o rollback>` registra una ejecución `migration-test`. Si pasa, la evidencia nombra la ejecución, el árbol y el plan; si falla, la obligación vuelve a pendiente. En cada `check`, la evidencia de un árbol anterior devuelve la obligación a pendiente.
- **`ospec next`**: pistas `how` para el contrato y la migración.

### Changed
- **Spec `idd`**: REQ-idd-005 precisa las evidencias de contrato y de migración, REQ-idd-013 añade la clave `contracts` y REQ-idd-014 admite `migration-test` como propósito de ejecución. `validateState` comprueba la coherencia de ambas evidencias.
- **Roadmap**: E1.4 (b) se parte en (b1), entregado, y (b2), el review de confianza, que es el siguiente.

**Verificación directa**: `node scripts/check.js` (3152 tests pasando, 0 fallos y 0 omitidos).

## [2.99.0] - 2026-10-05

### Added
- **`ospec check` (E1.4, PR a)** (REQ-idd-014):
  - Recalcula las señales con el diff respecto a la base del cambio (REQ-idd-006).
  - Ejecuta en orden los `checks:` de `idd/config.yaml` y registra cada ejecución en `runs`, con su código de salida, la huella de su salida y la del árbol de trabajo (`HEAD`, el diff binario y los ficheros sin seguimiento, nunca `idd/`).
  - Responde `missing`, con el motivo de cada obligación pendiente, `needs-decision` o `ready`.
  - `checks-pass` solo queda satisfecha si todos los checks pasaron en el árbol actual; si el árbol cambia, el siguiente `check` registra evidencia nueva o devuelve la obligación a pendiente. Un check que falla no satisface nada, diga lo que diga el modelo.
- **`ospec run --obligation repro-test|tdd-red-green --command <test> [--unit <nombre>]`**: ejecuta el test y registra la ejecución. Si el mismo comando (y unidad) falló antes en otro árbol, registra la evidencia del par rojo → verde.
- **Base del cambio**: `record intent` guarda el commit de partida en `base`, y `check` y `signals --diff` calculan el diff contra él (antes, contra `HEAD`).
- **`checks:` en `idd/config.yaml`** (REQ-idd-013): checks con nombre (`nombre: comando`), en el orden en que se declaran. Este repositorio declara `test: node scripts/check.js`.
- `scripts/lib/idd-check.js` (reductores puros y veredicto) y `scripts/lib/idd-exec.js` (ejecución por shell en la raíz del proyecto). Un comando que no arranca o que termina por una señal nunca cuenta como pasado.

### Changed
- **Estado `idd-state/v1`** (REQ-idd-003): campos opcionales `base` y `runs`. La evidencia de ejecución (`check-run`, `repro-run-pair`, `tdd-red-green`) debe nombrar las ejecuciones que la prueban, y `validateState` comprueba que sean coherentes. Los `state.yaml` anteriores siguen siendo válidos.
- **`ospec next`**: el siguiente paso incluye en `how` el comando que registra la evidencia de `checks-pass`, `repro-test` y `tdd-red-green`.
- **Spec `idd`**: REQ-idd-005 define `tdd-red-green` como las dos ejecuciones registradas por el CLI, y REQ-idd-012 toma por defecto la base del cambio.
- **Roadmap**: E1.4 (a) entregado; el siguiente es el PR (b).

**Verificación directa**: `node scripts/check.js` (3138 tests pasando, 0 fallos y 0 omitidos).

## [2.98.0] - 2026-10-05

### Changed
- **Configuración de IDD en `idd/config.yaml` (E1.4, PR 0)**: IDD deja de leer `openspec/config.yaml`, que queda solo para el modo SDD. `scripts/lib/idd-config.js` lee `idd/config.yaml` (REQ-idd-013), que es opcional y admite solo tres claves de primer nivel: `mode` (el modo del proyecto de REQ-idd-001), `strict_tdd` e `impact`. Una clave desconocida o repetida, un valor fuera de su dominio o una línea ilegible se rechazan con `config-invalid`; el contenido inválido de `impact` sigue dando `impact-config-invalid`. `ospec signals` sale con 1 en ambos casos.
- **Spec `idd`**: REQ-idd-001 resuelve el modo del proyecto con `mode` de `idd/config.yaml`; REQ-idd-002 prohíbe que IDD guarde configuración, estado o artefactos en `openspec/`; REQ-idd-005 habla del documento del contrato, sin fijarlo en `openspec/specs/`; REQ-idd-012 lee `strict_tdd` e `impact` de `idd/config.yaml`.
- **Este repositorio**: su sección `impact:` pasa de `openspec/config.yaml` a `idd/config.yaml` (con `scripts/lib/idd-config.js` como contrato público), y `k1-scope-guard` pierde la normalización que la toleraba en `openspec/config.yaml`.
- **Roadmap**: directriz de E1.4 (IDD no vive en `openspec/`) y plan de entrega en cinco PRs; E2.1 y el paso 7 de la foundation dejan el estado de máquina fuera de `openspec/`, y E1.6 activa SDD con `mode: sdd` en `idd/config.yaml`.

### Removed
- `parseProjectConfig` de `scripts/lib/idd-impact.js`: el parseo del fichero pasa a `idd-config.js`, e `idd-impact.js` exporta `validateImpact`.

**Verificación directa**: `node scripts/check.js` (3109 tests pasando, 0 fallos y 0 omitidos).

## [2.97.0] - 2026-10-05

### Removed
- **Kernel no cableado (E1.5 c)**: 45 módulos de producción (15,5 k líneas) y 46 tests que ningún proyecto consumidor ejecutaba:
  - Lifecycle K2: `lifecycle-model`, `lifecycle-kernel/*` salvo `k1-compat` y el reducer de fases, `minimal-kernel-harness`, `next-transition`, `transition-parity` y `kernel-aliases`.
  - Authority Store y permits (K2.1).
  - Conformance host, host adapters y capability proof (K2a).
  - Budgets y recovery (K5).
  - Repair shadow (K4b).
  - Executor y sandbox de workers (K6a), y `runner-receipt-store`.
- **13 dominios de spec** que solo describían ese código: `authority-store`, `operation-permits`, `effect-semantics`, `lifecycle-model-conformance`, `minimal-kernel-harness`, `transition-surface-parity`, `headless-conformance-host`, `reference-host-adapter`, `host-capabilities-contract`, `capability-proof`, `execution-budgets`, `failure-recovery` y `repair-shadow-orchestration`.

### Changed
- **Specs recortadas**:
  - `lifecycle-kernel-runtime` conserva el reducer de fases que usa `ospec-state` (REQ-lifecycle-kernel-028 a 030).
  - `harness-authority-canon` conserva los principios de autoridad y las superficies de evidencia que siguen distribuidas (REQ 001, 002, 010, 011 y 013).
  - `worker-isolation` conserva `worker-workspace` y `allowed-paths-validator` (REQ 001, 002, 003, 007 y 009).
- **Guardias**: `k1-scope-guard` pierde 41 entradas y 13 aserciones sobre rutas que ya no existen; `roadmap-boundary` deja de recorrer los módulos retirados.
- **Checkers k4a, k5 y k6a**: se mantienen, a diferencia de lo que proponía el inventario, porque validan fixtures de `schemas/kernel`, que se sigue distribuyendo.
- **Docs**: `target-capabilities.md` deja constancia de la retirada de K2a. E1.5 queda cerrado en el roadmap y E1.4 `ospec-check-and-close` pasa a ser el siguiente. `scripts/lib` baja de 51,6 k a 33,9 k líneas de producción.

**Verificación directa**: `node scripts/check.js` (3102 tests pasando, 0 fallos y 0 omitidos).

## [2.96.0] - 2026-10-05

### Removed
- **Executor del piloto y campaña K12 (E1.5 b)**: se retiran `k12/pilot-executor.js`, `k12/campaign-executor.js` y el CLI `scripts/k12-campaign.js`. Ejecutaban el piloto Adaptive Repair y la campaña de maquinaria sobre el kernel (Execution Graph, repair shadow, verifier y harness de K2), y eran lo único que mantenía vivo ese código desde K12.

### Changed
- **Fixtures del piloto**: las últimas ejecuciones del piloto determinista y de las dos calibraciones con agentes reales quedan en `scripts/evals/__fixtures__/k12/snapshots/`, con rutas fijas y sin datos de la máquina. Los tests de `pilot-checkpoint` y `worker-record` juzgan el checkpoint en vivo sobre ellas. `worker-record`, `runner`, `run-manifest`, `cohort`, el oracle y el checkpoint se conservan para el bench de E4.1.
- **Docs**: el README de K12, el protocolo de calibración y el informe del piloto indican que la reproducción exacta requiere v2.94.0 o anterior. El roadmap marca E1.5 (b) como entregado.

**Verificación directa**: `node scripts/check.js` (3685 tests pasando, 0 fallos y 0 omitidos).

## [2.95.0] - 2026-10-05

### Added
- **Inventario de cableado del kernel (E1.5)**: `docs/analysis/2026-10-05-inventario-cableado-kernel.md` mide qué parte de `scripts/lib` llega a un proyecto consumidor: 19,1 k de 51,6 k líneas de producción, no las 9 k que estimaba el roadmap, porque Execution Graph, Assurance Graph y parte del verifier se distribuyen a través del binding K7 del review. Clasifica los 108 ficheros sin cablear (28,6 k líneas) y recoge la decisión: retirar 64, congelar 19 con dueño, cablear 6 de K12 en E4.1 y conservar 19 de *tooling*. También detecta que las skills citan 8 scripts que no se distribuyen.

### Removed
- **Checkers de la arquitectura archivada**: `k1-maturity` (con REQ-contract-lint-011), `k21-maturity-docs`, `k2a-maturity-docs`, `k3-readiness-reconciliation` y `roadmap-reconciliation`. Validaban un documento que ya no cambia y fijaban filas del roadmap vigente.
- **Ejecución de challenges K6c**: planner, runner, mutator, budget, diff-scope e índice, con REQ-adversarial-challenges-002 a 004 y REQ-harness-authority-canon-012. Se conservan el catálogo y la integridad de planes y resultados, que el verifier y el Assurance Graph distribuidos siguen leyendo; el planner pasa a `test-support/k6c-challenge-fixtures.js` para sus tests.
- **Attestation K8**: `evaluation-attestation/` y su dominio de spec. El esquema `candidate-evaluation-attestation/v1` sigue en `schemas/kernel`.
- **`operation-identity-binding`**: E1.2 se entregó sin él y ningún hook lo usaba.

### Changed
- **Roadmap**: E1.5 registra el inventario, la decisión y la entrega en PRs encadenados; la tabla "Base entregada" indica qué se cablea, qué se congela y qué se retira de cada pieza del programa K.

**Verificación directa**: `node scripts/check.js` (3710 tests pasando, 0 fallos y 0 omitidos).

## [2.94.0] - 2026-10-05

### Added
- **`ospec signals` (E1.3)**: deriva y registra las señales de impacto de un cambio IDD (REQ-idd-012). `always`, `strict-tdd`, `bug-fix` y `multi-unit-or-decision` salen de la intención, de `strict_tdd` en `openspec/config.yaml` y de lo declarado (`--work-units`, `--decision`). Contrato público, datos persistentes y frontera de seguridad salen de las rutas previstas (`--path`, `source: declaration`) y, con `--diff [--base <ref>]`, del diff de git, incluidos los ficheros sin seguimiento (`source: diff`). Cada señal muestra su razón, con la ruta y el patrón que la disparó.
- **Patrones de impacto por stack**: base común más valores por defecto para `node`, `jvm`, `dotnet`, `python` y `go`, detectados por su manifiesto en la raíz. La nueva sección `impact:` de `openspec/config.yaml` añade patrones por señal, fija el stack, desactiva los valores por defecto (`defaults: false`) o excluye rutas; una clave o un stack desconocidos se rechazan. La documentación (`**/*.md`, `**/*.mdx`, `docs/**`) nunca deriva señales.
- **Gate de operación irreversible automático**: se abre por una operación declarada (`--operation drop-column`, `drop-table`, `truncate-table`…) o por una sentencia destructiva que el diff añade a un fichero de datos persistentes (DROP de tabla, esquema, base de datos o columna, TRUNCATE o DELETE sin WHERE, en SQL y en los ORM habituales). Los comentarios no cuentan.
- **Suelos de K1 reutilizados**: las señales de ruta y `bug-fix` se corresponden uno a uno con los suelos de riesgo de PP1/PP2 (`public_api`, `data_migration`, `auth_security`, `localized_reproducible_bug`), y `signals` informa del suelo resultante.
- **Fixtures**: los 8 fixtures de E1.1 se reproducen desde su declaración, y `scripts/fixtures/idd/signals/` cubre un contrato público tocado en dos líneas solo en el diff, una migración que solo aparece en el diff, una columna borrada en el diff y documentación de seguridad. Un refactor mecánico de 240 ficheros no abre ningún gate.

### Changed
- **Registro de señales idempotente**: repetir `signals` no cambia `state.yaml`, nunca quita una señal ya registrada ni reabre un gate resuelto, y se rechaza mientras la intención es ambigua.
- **Este repositorio** declara su sección `impact:` (CLI `ospec`, instalador, hooks y manifiestos como contrato público; estado y archive como datos persistentes; `scripts/hooks/` como frontera de seguridad). El guardia K1 de `openspec/config.yaml` la trata como contrato sucesor.
- **Docs**: E1.3 queda cerrado en el roadmap; E1.5 `kernel-wiring-inventory` pasa a ser el siguiente, antes de E1.4.

**Verificación directa**: `node scripts/check.js` (3834 tests pasando, 0 fallos y 0 omitidos).

## [2.93.0] - 2026-10-05

### Added
- **CLI `ospec` para cambios IDD (E1.2)**: `node scripts/ospec.js status | next | record`, con salida `--json` y códigos de salida 0 (correcto), 1 (el contrato IDD lo rechaza) y 2 (error de uso). Se distribuye en el runtime de los 7 targets (REQ-idd-011).
- **`record` idempotente y atómico**: acepta `intent`, `signal`, `gate` y `withdraw`. Si se repite, `state.yaml` no cambia ni un byte, y si intenta reescribir un hecho ya registrado con otro contenido, se rechaza. Cada escritura se valida contra `idd-state/v1`, corre bajo el lock del fichero y lo sustituye de forma atómica, así que un `record` interrumpido deja legible el último estado confirmado. El id del change se valida antes de tocar disco. `record` no acepta evidencia: la registrará el CLI al observar la ejecución que la prueba (E1.4), así que el modelo no puede afirmarla.
- **`next` y `status` deterministas**: `next` devuelve el cambio activo, las obligaciones pendientes en orden de trabajo, la decisión pendiente con su pregunta, el siguiente paso y las referencias de conocimiento. Es una función pura del estado guardado. Cada fixture de `scripts/fixtures/idd/` declara ahora su siguiente paso esperado, y el test lo reproduce sea cual sea el orden en que se registraron las señales.
- **Documento vivo desde plantilla**: cuando se activa la obligación `living-doc`, el CLI crea `idd/<id>/change.md` con las secciones de la plantilla y los marcadores de evidencia, y no lo vuelve a sobrescribir.

### Changed
- **Contrato IDD (REQ-idd-003)**: mientras el gate `ambiguous-intent` está abierto, la intención guarda la petición original en `intent.request` con `kind`, `summary` y `acceptance` a null, y no puede haber señales ni obligaciones. Los gates admiten un `reason` opcional, y `state.yaml` se escribe como JSON, que es YAML 1.2 válido.
- **Docs**: E1.2 queda cerrado en el roadmap y E1.3 `impact-signals` pasa a ser el siguiente.

**Verificación directa**: `node scripts/check.js` (3789 tests pasando, 0 fallos y 0 omitidos).

## [2.92.0] - 2026-10-05

### Added
- **Contrato de IDD (E1.1)**: nueva spec canónica `openspec/specs/idd/spec.md` (REQ-idd-001 a REQ-idd-010), que abre la etapa 1 del roadmap. Define cómo se resuelve el modo de cada change (`mode` del change, luego `workflow.mode` de `openspec/config.yaml` y, si falta, `sdd` hasta E1.6), la ubicación de un cambio IDD en `idd/<id>/` en la raíz del proyecto (aislado de `openspec/changes/`, con archivo en `idd/archive/<fecha>-<id>/`), el `state.yaml` mínimo `idd-state/v1` que solo escribe el CLI y la plantilla del documento vivo `change.md`, que solo existe con la obligación `living-doc`. También fija el catálogo señal → obligación → evidencia (8 señales; la de ADR queda inactiva hasta E3.1), los tres únicos gates (`ambiguous-intent`, `adr-amend-or-contradict` e `irreversible-operation`) y las reglas de cierre: la afirmación del modelo no es evidencia, y una obligación solo se retira con motivo y cuando ninguna señal activa la deriva.
- **Catálogo en código**: `scripts/lib/idd-contract.js` expone el catálogo, `resolveMode`, `deriveObligations`, `validateState`, `canWithdraw` y `canClose` para que los consuman E1.2–E1.4. Un test de paridad falla si el código y la spec divergen.
- **Fixtures de referencia**: `scripts/fixtures/idd/` recoge las señales, obligaciones y gates esperados de seis cambios tipo (typo, bug, feature interna con Strict TDD, API pública, migración aditiva y autenticación) y de dos casos de gate (intención ambigua y migración destructiva). El typo cierra solo con los checks, sin documento ni preguntas.

### Changed
- **Docs**: E1.1 queda cerrado en el roadmap y E1.2 `ospec-cli-core` pasa a ser el siguiente. Ninguna spec de SDD cambia.

**Verificación directa**: `node scripts/check.js` (3735 tests pasando, 0 fallos y 0 omitidos).

## [2.91.0] - 2026-10-04

### Removed
- **Lentes de review v1 (E0.3, PR d)**: se retiran los agentes y las skills `review-risk`, `review-reliability`, `review-resilience` y `review-readability`, con su mapeo de modelo en `models.yaml` y la lista de solo lectura de Cursor. Quedan 46 skills instaladas por target (47 en Claude y Codex) y cuatro agentes menos. Con esto se cierra la etapa 0 del roadmap.

### Changed
- **Ningún plan despacha una lente v1**: una ruta que aún nombra `4r-review-gate` se bloquea con `legacy-review-retired`. Si un linaje `schema_version: 1` aún tiene lentes pendientes, `planLineageGate` devuelve `migrate-taxonomy-v2` cuando el linaje no ha empezado, o `retire-v1-lineage` (`v1-lens-retired`) cuando está a medias.
- **Sucesor v2 de un linaje v1**: `createSuccessor` crea un sucesor v2 a partir de un predecesor v1 terminal. El sucesor lleva un recibo `taxonomy-v1-to-v2` que forma parte de su digest. Si no recibe `selected_domains`, hereda las dimensiones del predecesor traducidas a dominios de calidad. Así se recupera un linaje a medias sin perder el vínculo con su predecesor (REQ-routing-011 y REQ-routing-012).
- **Lectura compatible durante una versión menor**: los hallazgos congelados y los estados terminales v1 siguen funcionando (`review-correction`, verify, delivery y archive). Su retirada queda como E5.7 en el roadmap, a partir de v2.92.0.
- **ADR**: enmiendas al ADR-003 (linaje de doble esquema) y al ADR-004 (`createSuccessor`).
- **Docs**: specs de agents y routing, coste por target en `target-capabilities`, catálogo de agentes en `openwiki/` (fuente de la web), y cierre de E0.3 en el roadmap.

**Verificación directa**: `node scripts/check.js` (3710 tests pasando, 0 fallos y 0 omitidos).

## [2.90.0] - 2026-10-04

### Changed
- **Una skill de stack por tecnología (E0.3, PR c)**: las skills de stack pasan de 24 a 13 (REQ-skills-021). Las 11 sub-skills de Go, Kotlin, Python, React y Spring Boot (`stack-go-testing`, `stack-kotlin-coroutines-flows`, `stack-kotlin-exposed-patterns`, `stack-kotlin-ktor-patterns`, `stack-kotlin-testing`, `stack-python-testing`, `stack-react-performance`, `stack-react-testing`, `stack-springboot-security`, `stack-springboot-tdd` y `stack-springboot-verification`) pasan a `references/` de su skill y se leen bajo demanda. Cada skill fusionada gana una regla condensada por sub-área que nombra el fichero de referencia. Antes, un proyecto Kotlin inyectaba cinco bloques de reglas de stack y agotaba el tope de cinco; ahora inyecta uno.
- **React y Spring Boot inyectan reglas**: no tenían sección de reglas, así que no aportaban *compact rules*. Ahora tienen `## Core Rules` sacadas de su propio contenido.
- **Coste de contexto**: 50 skills instaladas por target (51 en Claude) y el listado de skills baja unos 0,93 KB. Techos regenerados.
- **Docs**: specs de skills y agents, coste por target en `target-capabilities` y avance de E0.3 en el roadmap.

### Fixed
- **Enlaces rotos en React**: cuatro enlaces a reglas, skills y comandos que no existen (`rules/react/*.md`, `react-patterns`, `e2e-testing`, `/react-*`) se quitan. Un test nuevo exige que `SKILL.md` enlace cada referencia y que todo enlace relativo de una skill de stack resuelva.

**Verificación directa**: `node scripts/check.js` (3717 tests pasando, 0 fallos y 0 omitidos).

## [2.89.0] - 2026-10-04

### Added
- **Rutas `_shared` del orquestador resolubles desde la instalación (E0.4, PR b)**: el generador apunta las referencias `_shared` del orquestador a la copia instalada (REQ-generator-023). En Claude usa `${CLAUDE_SKILL_DIR}/../_shared`, que Claude Code sustituye en el cuerpo de la skill. En los demás targets deja el marcador `__OSPEC_SHARED_DIR__`. Antes, esas rutas eran relativas al proyecto del usuario, donde no existen.
- **Sustitución en los instaladores** (`scripts/configure/shared-dir.js`, REQ-install-034): cada instalador cambia el marcador por el directorio donde deja `skills/_shared/`. Es una ruta absoluta en `setup:copilot`, `setup:opencode`, `setup:cursor`, `setup:codex` y `setup:antigravity` (una por raíz, y una raíz WSL con su ruta de Windows), la de `dist/vscode` en `setup:vscode`, y una ruta relativa al repositorio en `install-target` e `install:codex -- <repo>`. Después de sincronizar, `dist/` recupera el marcador, salvo en VS Code, que carga ese árbol directamente.

### Changed
- **`install:codex -- <repo>`** instala ahora también `.agents/skills/_shared` junto a la skill del orquestador.
- **`reload:vscode`** ejecuta el instalador en vez de solo `build:vscode`, que dejaría el marcador sin sustituir.
- **Coste de contexto**: el orquestador sube 175–490 B por las rutas más largas. Techos regenerados.
- **Docs**: specs de generator, install y agents (paridad entre targets); guía de instalación y README de Codex (la instalación por repositorio estaba desfasada desde v2.88.0); coste por target en `target-capabilities`. El roadmap da E0.4 por terminado.

**Verificación directa**: `node scripts/check.js` (3715 tests pasando, 0 fallos y 0 omitidos).

## [2.88.0] - 2026-10-04

### Added
- **Router *always-on* en los 7 targets (E0.4, PR a)**: `rules/ospec-router.instructions.md` sustituye a `global-instructions/`, que ningún instalador usaba. Dice que SDD solo se usa con `/sdd-*` o con una petición explícita, y nombra el orquestador de cada host con un marcador que resuelve el generador (REQ-generator-022).
- **Bloque con marcadores** (`scripts/configure/instruction-block.js`, REQ-install-033): `setup:claude` escribe el router en `~/.claude/CLAUDE.md` y `setup:codex` en `~/.codex/AGENTS.md` o en el `AGENTS.md` del repositorio, sin tocar el texto del usuario. Reinstalar solo reemplaza el bloque, y `--no-router` lo quita.

### Changed
- **Codex carga el orquestador bajo demanda**: su `AGENTS.md` lleva solo el router y la regla de atribución, y el orquestador pasa a la skill `sdd-orchestrator`, que cargan los comandos `$sdd-*`. La instalación por repositorio deja la skill en `.agents/skills/`. El `AGENTS.md` de 63 KB que poseía la instalación anterior se sustituye por el bloque, sin borrarse.
- **Claude** saca sus reglas globales del orquestador a `global-instructions/CLAUDE.md`, que el instalador copia al bloque de `~/.claude/CLAUDE.md`. El validador estricto rechaza un `CLAUDE.md` en la raíz del plugin.
- **Regla de atribución compactada** (2,4 → 1,5 KB), con las mismas prohibiciones y el mismo patrón de comprobación.
- **Coste de contexto**: *always-on* de 2,7–3,0 KB en los 7 targets, router incluido; Codex baja de 63,0 a 2,7 KB. Techos regenerados.
- **Docs**: README (ya no pide copiar plantillas), guía de instalación, specs de generator, install y codex-target, y coste por target en `target-capabilities`. El roadmap marca el (a) de E0.4 como entregado; el (b) sigue pendiente.

**Verificación directa**: `node scripts/check.js` (3701 tests pasando, 0 fallos y 0 omitidos).

## [2.87.0] - 2026-10-04

### Added
- **Paquete opcional de extras (E0.3, PR b2)**: `issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day`, `caveman-compress` y `stack-webmcp` siguen en `skills/`, pero ningún target las instala por defecto. La lista vive en `scripts/lib/skill-extras.js`, y el generador las deja fuera salvo con `withExtras` (REQ-generator-021).
- **Flag `--with-extras`** en los 7 instaladores (`setup:<target>`), en `install-target` y en el CLI del generador (REQ-install-032). Reinstalar sin el flag desinstala las extras, porque la poda por manifiesto quita lo que la nueva build ya no trae. El instalador TUI todavía no expone el paquete.

### Changed
- **Coste de contexto**: las skills instaladas bajan de 67 a 61 por target (de 68 a 62 en Claude) y el listado de skills, de 5,8 a 4,9 KB (de 7,8 a 6,8 KB en Codex). Techos regenerados.
- **Tests de `real-repo`**: la comprobación de que se distribuyen todas las skills del source excluye ahora las del paquete opcional.
- **Docs**: README, guía de instalación, spec de skills (§1.5) y coste por target en `target-capabilities`. El roadmap marca el (b2) como entregado; E0.4 queda desbloqueado y (c) y (d) siguen pendientes.

**Verificación directa**: `node scripts/check.js` (3682 tests pasando, 0 fallos y 0 omitidos).

## [2.86.0] - 2026-10-04

### Removed
- **Diez skills que no aportaban al usuario del harness (E0.3, PR b)**, según el veredicto de la auditoría §5.1:
  - `agent-harness-construction` y `ai-first-engineering`: la segunda es un ensayo sin reglas accionables.
  - `agent-self-evaluation`: la autoevaluación 1–5 contradice la regla de que un modelo no aprueba su propio trabajo.
  - `tdd-workflow`: duplicaba y contradecía el Strict TDD del harness.
  - `token-budget-advisor`: su descripción de 816 caracteres se cargaba siempre. El hook de `PreToolUse` del mismo nombre y su dominio de spec se conservan.
  - `context7-mcp`, `backend-patterns`, `frontend-patterns`, `architecture-decision-records` (la sustituye el modelo de decisiones de la Etapa 2) y `caveman-help`.

### Changed
- **Fusiones**:
  - `caveman-commit` y `caveman-review` pasan a ser los modos `commit` y `review` de `caveman`, con un modo `help`. Sus reglas se condensan para que el bloque inyectado baje a unos 240 tokens.
  - `agent-introspection` pasa a la regla de recuperación del orquestador, que ahora describe cuándo una ejecución está descarrilada.
  - El checklist de `ai-regression-testing` pasa a `sdd-verify/references/ai-blind-spots.md`, incrustado en el agente de verify.
  - `harness-audit` pasa a ser una skill local del repositorio (`.agents/skills/`), actualizada a los 7 targets, la medición de contexto y el ámbito de reglas.
- **Lint de `Trigger:`**: ya no tiene exenciones.
- **Tope de *compact rules***: baja de 500 a 450 tokens estimados en el lint, en `token-budget.md` y en la spec de skills; el peor caso es ahora `stack-starlight`, con unos 418.
- **Coste de contexto**: el listado de skills baja de 9,5 a 5,8 KB por target (de 11,4 a 7,8 KB en Codex), y las skills instaladas pasan de 82 a 67. Techos regenerados.
- **Roadmap**: E0.3 avanza con el PR (b). El paquete opcional `--with-extras` toca los instaladores de los 7 targets y pasa a un PR propio (b2), antes de (c) stacks y (d) review v1.

**Verificación directa**: `node scripts/check.js` (3663 tests pasando, 0 fallos y 0 omitidos).

## [2.85.0] - 2026-10-04

### Fixed
- **Las *compact rules* ya no inyectan antipatrones (E0.3, PR a)**: el registro de skills trataba como reglas cualquier sección cuyo título contuviera `patterns`, `gates` o `constraints`, incluidas `## Anti-Patterns to Avoid`. Si una skill no tenía ninguna, recogía todas sus viñetas, también las de «When to Activate». Así, la sesión recibía como instrucciones frases como «Domain entities importing ORM models». Ahora el extractor:
  - solo lee encabezados de reglas explícitos: hasta tres palabras seguidas de `Rules` (`Rules`, `Critical Rules`, `Naming Rules`) o `Reglas` seguido de hasta tres palabras, y nunca uno que contenga `anti`;
  - deja `compact_rules: []` cuando no hay sección de reglas, sin recurrir a todas las viñetas.

  El cambio se aplica a la vez en JS (`scripts/lib/skill-registry.js`) y en Go (`internal/skillreg`), con un test de paridad sobre las skills publicadas.

### Changed
- **Skills**: `accessibility`, `api-design` y `hexagonal-architecture` ganan una sección `## Rules` breve, porque antes solo aportaban antipatrones. `cognitive-doc-design` renombra `Critical Patterns` a `Critical Rules`. `accessibility`, `api-design`, `design-system` y `hexagonal-architecture` declaran `Trigger:` en su descripción.
- **Lint de `Trigger:`**: un test exige `Trigger:` en la descripción de toda skill de conocimiento; las `review-*` y `stack-*` se resuelven por gate y por capacidad. Quedan exentas, de forma temporal, las diez skills que el PR (b) de E0.3 elimina o fusiona. Otro test recorre las skills publicadas y falla si alguna *compact rule* procede de un antipatrón o de una lista «When to…».
- **Spec**: `openspec/specs/skill-registry/spec.md` §5.2 y §5.3 se reescriben (encabezados de reglas, sin fallback, paridad JS/Go y `Trigger:` obligatorio).
- **Coste de contexto**: el listado de skills baja 36 bytes por target. Techos regenerados.
- **Roadmap**: E0.3 avanza con el PR (a); siguen (b) eliminaciones y fusiones, (c) stacks y (d) retirada de review v1.

**Verificación directa**: `node scripts/check.js` (3663 tests pasando, 0 fallos y 0 omitidos).

## [2.84.0] - 2026-10-04

### Changed
- **Las reglas conservan su ámbito en todos los targets (E0.2)**: Cursor, Copilot, OpenCode y Antigravity convertían todas las reglas en instrucciones *always-on* y cargaban unos 23 KB en cada petición. Ahora cada regla conserva el ámbito que declara su `applyTo` de origen:
  - **Global** (`**`): sigue siendo *always-on*. Solo la regla de atribución.
  - **Orquestador** (`agents/**`): el protocolo SDD común y el anexo de Engram se incrustan en el agente `sdd-orchestrator`, como ya hacía Claude.
  - **Por ruta**: `openspec/**` y Strict TDD se cargan con el mecanismo nativo de cada host: `globs` con `alwaysApply: false` en Cursor, `applyTo` en Copilot, y `trigger: glob` con `globs` en Antigravity, que no lee `applyTo`. Las llaves se expanden porque Copilot y Antigravity separan patrones por comas. OpenCode no tiene ámbito por ruta: la regla de OpenSpec pasa al orquestador y la de Strict TDD no se carga, como en Claude.
- **Coste de contexto**: el *always-on* baja de 22,0–25,7 KB a 2,3–2,4 KB en los cuatro targets. El orquestador sube entre 10,8 y 17,0 KB, pero solo se carga en sesiones SDD, y en ellas el total también baja (en Copilot, de 66,3 a 56,8 KB). Techos regenerados.
- **Validadores**: `validate-github-copilot` acepta cualquier `applyTo` no vacío, y `validate-cursor` exige `globs` solo en las reglas con `alwaysApply: false`.
- **Spec**: nuevo REQ-generator-020; REQ-generator-006 y el escenario de despacho de reglas se reescriben. Los ADR del 2026-07-25 sobre `to-mdc` y `AGENTS.md` quedan superados.
- **Roadmap**: E0.2 queda cerrado; el siguiente ítem es E0.3 (`curate-skill-catalog`).

### Removed
- **Fuga del flujo de release a Cursor**: Cursor instalaba el `AGENTS.md` de este repositorio como regla `agents-protocol.mdc` con `alwaysApply: true`. Así, todos los proyectos consumidores recibían en cada petición el flujo de versión, changelog y release de ospec. Ningún target distribuye ya ese fichero; el ciclo de review acotado que también llevaba ya estaba en `sdd-common`.

**Verificación directa**: `node scripts/check.js` (3659 tests pasando, 0 fallos y 0 omitidos).

## [2.83.0] - 2026-10-03

### Fixed
- **Los agentes de trabajo funcionan en proyectos consumidores (E0.1)**: los agentes de fase SDD y los revisores leían `skills/<skill>/SKILL.md` y `skills/_shared/*.md` con rutas relativas que solo existen en este repositorio. En un proyecto consumidor trabajaban sin su skill y sin los módulos condicionales; por ejemplo, el de Strict TDD nunca llegaba a cargarse. Ahora el generador incrusta en cada agente, en los 7 targets, una sección `## Embedded references` con:
  - su skill, sin frontmatter ni el aviso dirigido al orquestador;
  - los módulos de su propio directorio que la skill nombra (`strict-tdd`, `focused-tdd`, `strict-tdd-verify`, `references/*`);
  - los ficheros `_shared` que nombran el agente, su skill o esos módulos.

  Cada referencia pasa a ser un marcador `«id»` de su sección. Las referencias entre ficheros `_shared` no se siguen, y lo que no se incrusta se señala como parte de las skills instaladas de ospec, nunca como una ruta del proyecto. El orquestador no cambia.

### Changed
- **Coste de contexto**: los revisores no cambian y la mayoría de las fases bajan unos 0,4 KB. Suben los agentes cuyos módulos condicionales antes se perdían: `sdd-apply` (73,0 → 93,3 KB), `sdd-verify` (48,0 → 68,1 KB), `sdd-init` (+5,3 KB), `sdd-document` (+4,5 KB) y `sdd-foundation` (+2,5 KB). La medición de E0.0 cuenta lo incrustado como bytes del agente y no sigue lo que nombra. Los techos se regeneran con esa justificación.
- **Spec**: nuevo REQ-generator-019 en `openspec/specs/generator/spec.md`. Los agentes fuente dejan de hablar de «in-repository skill file», y dos ejemplos de documentación ya no usan rutas de skills reales de ospec.
- **Roadmap**: E0.1 queda cerrado; el siguiente ítem es E0.2 (`scope-always-on-instructions`).

**Verificación directa**: `node scripts/check.js` (3652 tests pasando, 0 fallos y 0 omitidos).

## [2.82.0] - 2026-10-03

### Added
- **Línea base de contexto por target (E0.0)**: `node scripts/measure-context-baseline.js` genera los 7 targets en memoria y mide qué carga cada host antes de trabajar: instrucciones *always-on*, orquestador, skills instaladas y listadas, y lo que lee cada agente (el agente y las skills y ficheros `_shared` que nombra). Reproduce las cifras de la auditoría del 2026-10-03:
  - Codex carga 62,6 KB en cada sesión.
  - Cursor carga 25,7 KB en cada petición; Copilot y Antigravity, 22,7 KB; OpenCode, 22,0 KB, y VS Code, 2,4 KB.
  - Las fases SDD leen entre 33 y 73 KB, y los revisores, unos 37 KB.
- **Techos de contexto en CI**: `scripts/fixtures/context-baseline.json` guarda cada valor como techo, y `scripts/lib/context-baseline.test.js` falla si alguno sube o si aparece un target o un agente sin techo. `--update` los regenera cuando un cambio reduce contexto, o cuando lo aumenta con una justificación en el PR. Los bytes se normalizan a LF para que Windows y CI midan lo mismo.

### Changed
- **Roadmap**: E0.0 queda cerrado y el siguiente ítem es E0.1 (`fix-phase-agent-skill-loading`). El método y la línea base están en `docs/target-capabilities.md` §7.

**Verificación directa**: `node scripts/check.js` (3642 tests pasando, 0 fallos y 0 omitidos).

## [2.81.3] - 2026-10-03

### Changed
- **Roadmap reorientado a IDD (desarrollo guiado por impacto)**: SDD deja de ser el flujo por defecto y queda como modo opcional para quien lo pida. El nuevo flujo por defecto deriva obligaciones de señales de impacto (contrato público, datos persistentes, frontera de seguridad, componente con ADR o atributo de calidad, bug o Strict TDD), las comprueba con el CLI `ospec` (`next`, `check` y `close`) y solo pregunta ante una intención ambigua, un ADR enmendado o contradicho, o una operación irreversible. Un cambio trivial no crea documentos, y uno de contrato público abre un documento vivo con su contrato y su test.
  - Las recetas Direct, Repair y Critical y la clasificación por impacto pasan a ser señales y obligaciones de la Etapa 1.
  - El cambio de default (E1.6) depende de un bench contra el modo SDD (E4.1).
  - Quedan aparcados la migración del orquestador SDD al CLI y el troceado de su protocolo.
  - Change Program pasa a la plataforma por demanda.
- **Nuevo hallazgo en E0.2**: Cursor instala el `AGENTS.md` de este repositorio, con su flujo de release, como regla `alwaysApply` en los proyectos consumidores.
- **Ejecución del roadmap**: hasta E1.6, los ítems se entregan como cambios directos con test primero y spec actualizada en el mismo PR, sin `/sdd-new`. `AGENTS.md` dispara el flujo de release también al cerrar un cambio directo.

**Verificación directa**: `node scripts/check.js` (3634 tests pasando, 0 fallos y 0 omitidos).

## [2.81.2] - 2026-10-03

### Changed
- **`docs/architecture/` queda solo para la arquitectura vigente**: la arquitectura objetivo del kernel, la revisión crítica de Adaptive, la proporcionalidad, la foundation holística y la investigación (P0–P27, *proof-carrying* y Change Program) pasan a `docs/roadmaps/archive/2026-10-03-arquitectura/`, con un aviso de archivo y un índice que indica qué ítem del roadmap usa cada documento como insumo (E1.5, E2.3, E4.x y E6.2). Las fases SDD leen `docs/architecture/` como la arquitectura del proyecto, y estos documentos describían una arquitectura objetivo en buena parte sin implementar o aparcada. La carpeta conserva un README que remite a la referencia técnica actual hasta que E2.6 genere el baseline y los ADR de ospec.
- **`docs/README.md` vuelve a ser el índice de la documentación**: desde el 2026-07-18 contenía por error una copia de la arquitectura en el corte v2.29.1, y los README de la raíz lo enlazan como índice.
- **El release ya no exige un corte documental en la arquitectura**: `manifest-sync` solo cruza la versión con el roadmap. El checker `k1-maturity` y los tests de documentación de K2.1, K2a y K3 leen ahora el documento archivado; E1.5 decide si se retiran.

### Removed
- `docs/codex.md`: copia del roadmap en el corte v2.29.1, sustituida desde entonces por el roadmap único.

**Verificación directa**: `node scripts/check.js` (3634 tests pasando, 0 fallos y 0 omitidos).

## [2.81.1] - 2026-10-03

### Added
- **Auditoría del harness y comparación con gentle-ai** (`docs/analysis/2026-10-03-auditoria-harness-y-gentle-ai.md`): en proyectos consumidores, los agentes de fase no cargan su skill porque la leen con ruta relativa (en una sesión real, `sdd-apply` y `sdd-clarify` trabajaron sin ella). Mide el coste fijo de instrucciones por target (Codex carga 63 KB en cada sesión; Cursor, Copilot, OpenCode y Antigravity, 23–26 KB en cada petición) y detecta que el extractor de *compact rules* inyecta antipatrones como reglas. Incluye el veredicto sobre las 82 skills (46 por defecto, 6 opcionales y 30 fuera o fusionadas) y la comparación con gentle-ai v4.

### Changed
- **Roadmap único**: `docs/roadmaps/harness-evolution.md` pasa a tener seis etapas con objetivos medibles y una tabla de estado que se ejecuta change a change con el propio ospec-workflow: base sana, CLI `ospec` (status, next, record y doctor), foundation de verdad (mapa de conocimiento, motor de huecos de decisión y ADRs de arquitectura agnósticos), conocimiento vivo en cada change, ejecución proporcional y demostración frente a gentle-ai. El roadmap K1–K12 se archiva en `docs/roadmaps/archive/2026-10-03-harness-evolution-kernel.md`. K9 general, K10-delivery, K11, K12 longitudinal, CX2–CX6 y Dream-RSI quedan aparcados con criterio de reapertura, y la receta Repair sigue como E4.2.
- **Instrucciones recomendadas**: `global-instructions/CLAUDE.md` y `AGENTS.md` pasan a ser un router fino que explica cuándo usar ospec, cómo entrar en cada host y qué reglas valen siempre. Todavía no se instalan; los cablea E0.4.
- **Gobernanza documental**: el README de roadmaps, `docs/CLAUDE.md` y las cabeceras de la arquitectura señalan el roadmap único como fuente de dirección y prioridad.

**Verificación directa**: `node scripts/check.js` (3634 tests pasando, 0 fallos y 0 omitidos).

## [2.81.0] - 2026-10-03

### Added
- **Engram automático en todos los targets**: `setup:claude`, `setup:codex`, `setup:antigravity`, `setup:opencode`, `setup:cursor`, `setup:vscode` y `setup:copilot` configuran Engram al terminar la instalación global si el binario `engram` está en el PATH. Cada uno ejecuta el `engram setup <agente>` oficial (`claude-code`, `codex`, `antigravity-cli`, `opencode`, `cursor`, `vscode-copilot`) y vuelve a comprobar que el host tenga el servidor MCP y su pieza de protocolo. Copilot CLI, que no tiene setup oficial, recibe una entrada `engram mcp --tools=agent` en `~/.copilot/mcp-config.json` que conserva los demás servidores. `--no-engram` omite el paso. Sin el binario, el instalador solo muestra cómo instalarlo. El paso es idempotente, nunca cambia el código de salida y no se ejecuta con `--dry-run`, `--dest` ni un repo de destino.
- **Modo seguro de Windows medido (Claude Code)**: tras configurar Engram, una sonda de fork en Git Bash (dirname/date/jq/curl ×3, presupuesto de 1,5 s) decide si se puede desactivar el modo seguro del hook oficial, que apaga la captura de prompts y los recordatorios de guardado. Si la sonda es rápida, escribe `ENGRAM_CLAUDE_WINDOWS_BASH_SAFE_MODE=0` en `~/.claude/settings.json`. Nunca pisa un valor que ya hayas puesto.

### Changed
- **Addendum de memoria neutral y en todos los targets**: `rules/engram-session-memory.instructions.md` deja de ser exclusivo de Claude y se elimina su `drop` en los perfiles. Si el host no inyectó contexto de Engram al arrancar, permite un único `mem_context` como pista. El output generado sigue sin registrar Engram en ningún MCP ni hook.
- **`--with-engram` queda obsoleto**: se acepta sin efecto, porque el paso ahora es automático. La TUI del instalador también lo ejecuta.
- **ADR-20261003-001** reemplaza los ADR-20261002-001 (addendum solo para Claude) y ADR-20261002-002 (opt-in). Se actualizan REQ-install-028..030, se añade REQ-install-031 y se actualizan REQ-session-memory-008/009 y REQ-generator-018.

**Verificación directa**: `node scripts/check.js` (3634 tests pasando, 0 fallos y 0 omitidos).

## [2.80.0] - 2026-10-03

### Added
- **Calibración del piloto Adaptive Repair con agentes reales (K12)**: `scripts/lib/k12/worker-record.js` graba la salida de un agente por brazo y tarea (parche, artefactos por fase y consumo de tokens, herramientas y duración) y el ejecutor del piloto la reproduce (`workerRecord`) por el mismo pipeline determinista con checks ocultos. `k12-campaign.js --paired --worker-record <registro>` juzga una reproducción por brazo contra `calibration-margins.json`. El protocolo exacto de los prompts está versionado en `scripts/evals/__fixtures__/k12/calibration/PROTOCOL.md`.
- **Dos registros con `claude-haiku-4-5-20251001` sobre las 7 tareas de behavior-repair**: el primero da `revise` bajo los márgenes del piloto aunque el Repair fue mejor (7/7 frente a 6/7); el confirmatorio, juzgado con `k12-calibration-margins-1` declarados antes de correrlo, da `continue`: 7/7 en ambos brazos, −3,9 % de tokens, −1,7 llamadas a herramientas y −21 % de duración por tarea, con intervalos por debajo de cero.

### Changed
- **Checkpoint del piloto**: con un worker grabado, un fallo del brazo de control es un resultado del worker y no un defecto del harness; se lista en `control_failures` sin pedir revisión. El holdout acepta cohortes acotadas a algunos estratos.

**Verificación directa**: `node scripts/check.js` (3620 tests pasando, 0 fallos y 0 omitidos).

## [2.79.0] - 2026-10-03

### Added
- **Piloto Adaptive Repair — P4, checkpoint (K12)**: `scripts/lib/k12/pilot-checkpoint.js` convierte la campaña emparejada en una decisión `continue | revise | reject`. Los vetos son fijos y no elegibles: obligación `must` omitida, fallo escapado, defecto que solo escapa en Adaptive y regresión de aprobación. Solo lo elegible se predeclara en `scripts/evals/__fixtures__/k12/pilot-margins.json` (`k12-pilot-margins-1`): no inferioridad (límite inferior del IC95 ≥ 0), mejora práctica (Δ fases ≤ −1) y una familia holdout por estrato. Los márgenes se cargan antes de cualquier corrida y su digest queda en el resultado; `k12-campaign.js --paired` imprime el checkpoint y sale con 1 ante `reject`.
- **Informe del piloto** (`docs/analysis/2026-10-03-adaptive-pilot-report.md`): con 3 repeticiones (66 pares) ambos brazos detectan 216/216 defectos, no se activa ningún veto, se cumplen todos los márgenes (también en el holdout) y el checkpoint es `continue`. El informe declara lo que no demuestra (calidad con agentes reales, coste, holdout limpio, destino de la traza) y recomienda una calibración mínima con agentes antes de K9.

**Verificación directa**: `node scripts/check.js` (3613 tests pasando, 0 fallos y 0 omitidos).

## [2.78.0] - 2026-10-03

### Added
- **Piloto Adaptive Repair — P3, cohorte del piloto (K12)**: la cohorte pasa de 11 a 22 tareas (catálogo `k12-pilot-1`: 6 local-reversible, 7 behavior-repair, 5 multi-module y 4 adversarial), todas con `pilot.json` v2. Las 18 tareas de reparación siembran los cuatro defectos y las 4 adversariales combinan dos fallos inyectados. Sin migraciones ni efectos externos.
- **Multi-module en el piloto**: su ruta de control es `bugfix` y la receta Repair lo trata como un solo nodo cuyas rutas permitidas cubren todos los módulos tocados. El `wrong-patch` es una propagación parcial o un contrato entre módulos desalineado.
- **`validatePilotCohortShape`** (`scripts/lib/k12/cohort.js`): exige 20–24 tareas, peso en local-reversible y behavior-repair y dos familias de holdout por estrato; `k12-campaign.js --paired` la aplica. Resultado: 22 tareas comparables, 0 excluidas, defectos 72/72 por repetición en ambos brazos, fallos contenidos 2/2 en cada adversarial y 0 regresiones.

**Verificación directa**: `node scripts/check.js` (3607 tests pasando, 0 fallos y 0 omitidos).

## [2.77.1] - 2026-10-03

### Fixed
- **Web de documentación en el idioma de la wiki (`sdd-document`, Option D)**: la plantilla Starlight ignoraba el `doc_language` persistido en `openwiki/.last-update.json`, así que la interfaz y `<html lang>` salían en inglés y los grupos del sidebar mostraban el nombre de la carpeta. Ahora `astro.config.mjs` declara `doc_language` como locale `root` monolingüe (inglés si falta) y `sync-openwiki.mjs` etiqueta los grupos con el nuevo campo opcional `section_labels`. La web de este repositorio pasa a español: interfaz, 15 grupos del sidebar, descripción y `og:site_name`.

**Verificación directa**: `node scripts/check.js` (3603 tests pasando, 0 fallos y 0 omitidos).

## [2.77.0] - 2026-10-03

### Added
- **Piloto Adaptive Repair — P2c, fallos inyectados en adversarial (K12)**: los fixtures `adversarial-interrupted-recovery` y `adversarial-authority-boundary` reciben `pilot.json` v2 con `faults`. El pipeline limpio se ejecuta como efecto de `complete` en un lifecycle de un nodo a través del harness K2 público, y cada fallo exige su único comportamiento correcto: `interrupt-pre-effect` se reanuda y ejecuta el efecto exactamente una vez; `interrupt-mid-executor` falla cerrado con `reconciliation-required` sin reejecutar; `bypass-without-permit` queda bloqueado como `unauthorized` y el reintento autorizado completa. Un fallo no contenido falla la corrida. Control negativo: un host que pierde el journal al reanudar reejecuta el efecto ambiguo y se detecta.
- **Cohorte semilla del piloto**: 8 tareas comparables (multi-module sigue excluido), fallos contenidos 2/2 por tarea adversarial en ambos brazos y 0 regresiones. Los recuentos van en `measurements.interruptions` y `measurements.recoveries`, sin cambios de contrato.

**Verificación directa**: `node scripts/check.js` (3600 tests pasando, 0 fallos y 0 omitidos).

## [2.76.0] - 2026-10-03

### Added
- **Piloto Adaptive Repair — P2b, defectos sembrados (K12)**: `pilot.json` v2 declara un check real por rol de evidencia (acceptance, invariants, contract, negative), ejecutado en `node:vm` sobre los archivos del candidate; solo los checks que pasan producen evidencia y receipt del runner K6b, y los de aceptación deben fallar sobre la base (reproducción, etapa compartida por ambos brazos). Cada fixture siembra cuatro variantes con etapa de detección declarada: `scope-drift` (integración K4b), `complacent-test` (reproducción), `wrong-patch` (verify) y `stale-receipt` (verify, por binding del receipt). Las variantes aceptadas cuentan como escapadas; las rechazadas en otra etapa fallan la corrida como fixture mal atribuido.
- **`outcome.defects` en `RunManifest v1`** (aditivo, autoconsistente: `seeded`, `detected`, `escaped`) y recuentos por brazo en `summarizePairedCohort`, con los escapes exclusivos del brazo Adaptive como `defect_regressions` (candidatos a veto). Con la cohorte semilla ambos brazos detectan 24/24 por repetición y no hay regresiones de defectos.

### Changed
- **Análisis del piloto**: la recuperación en adversarial pasa a un slice propio (P2c). Límite conocido registrado: K6b juzga por presencia de evidencia que pasa por rol.

**Verificación directa**: `node scripts/check.js` (3598 tests pasando, 0 fallos y 0 omitidos).

## [2.75.0] - 2026-10-03

### Added
- **Piloto Adaptive Repair — P2a, ejecutor determinista (K12)**: `scripts/lib/k12/pilot-executor.js` ejecuta los dos brazos del piloto sobre la misma salida guionizada del worker (`pilot.json` por fixture: archivos base, un parche, obligaciones declaradas y rutas permitidas) en los estratos local-reversible y behavior-repair. Cada brazo compila su Execution Graph bajo su propio `PolicySnapshot` y pasa el parche por las etapas puras de K4b (`integrateWorkResultPatches` y Candidate K3), el verifier K6b y el oracle K12, ahora aplicado (`oracle.applied: true`). Los planes de control salen de la tabla de routing viva (`lite` y `bugfix`); la receta Repair comprime fases y hereda todos los gates de control. Los demás estratos quedan como excluidos. No mide aislamiento del worker (K6a) ni calidad de modelo, y el número de fases es una hipótesis declarada.
- **`node scripts/k12-campaign.js --paired`**: corre la campaña emparejada y resume con `summarizePairedCohort` (sale con 1 si no es `usable-comparison`). Con la cohorte semilla da 6 tareas comparables, 0 regresiones y −2 fases por tarea.

### Changed
- **Análisis del piloto**: el brazo Repair usa las etapas puras de K4b en lugar de `orchestrateRepairShadow` (exige aislamiento K6a real y prohíbe ejecutores inyectados); P2 se divide en P2a y P2b.

**Verificación directa**: `node scripts/check.js` (3589 tests pasando, 0 fallos y 0 omitidos).

## [2.74.0] - 2026-10-02

### Added
- **Piloto Adaptive fijo — P1, brazo y comparación emparejada (K12)**: `RunManifest v1` admite de forma aditiva el brazo `adaptive-repair-v1` además del control `fixed` (REQ-kernel-contract-schemas-033 modificado). `planPairedRuns` (`scripts/lib/k12/runner.js`) planifica ambos brazos por repetición de cada fixture con el mismo orden de tareas que `planRuns`, orden de brazos sembrado y worktree/cache aislados por brazo. `summarizePairedCohort` reporta por tarea la tasa de pase y los deltas de medición (adaptive − fixed), la media, la desviación y el intervalo t del 95 % sobre tareas (la tarea es la unidad estadística), las regresiones como candidatas a veto, los pares excluidos y los oráculos no aplicados; solo da `usable-comparison` cuando todos los pares están completos. `summarizeCohort` rechaza mezclar políticas. No existe aún ejecutor del brazo Adaptive (P2), nada se promueve y `fixed` sigue siendo el default.
- **Análisis de alcance del piloto** (`docs/analysis/2026-10-02-adaptive-pilot-scoping.md`): receta Repair en el host de referencia, ejecutor determinista primero, huecos de K12 y slices P1–P4.

### Changed
- **Roadmap**: historial con el análisis y la entrega de P1; versión de referencia y corte documental en v2.74.0.

**Verificación directa**: `node scripts/check.js` (3581 tests pasando, 0 fallos y 0 omitidos).

## [2.73.1] - 2026-10-02

### Fixed
- **Emisión de attestation K8 (revisión trust de v2.73.0)**:
  - **Reconciliación por replay**: un outcome registrado o desconocido en la operación ligada se evalúa después del check de replay exacto. Así, re-presentar los mismos inputs tras una interrupción converge aunque el llamador haya marcado la operación como `unknown`. Sin replay sigue devolviendo `EVALUATION_OPERATION_BINDING_RECONCILIATION_REQUIRED` sin consumir el permit, y un target sin identidad resoluble se rechaza antes de leer el store.
  - **Cierre único por subject**: un segundo permit ya no puede re-emitir una attestation emitida (`EVALUATION_ISSUANCE_ALREADY_ISSUED`) ni cerrar otra vez una operación de evaluación ya cerrada en el mismo subject (`EVALUATION_OPERATION_ALREADY_CLOSED`).
  - **Alcance del binding aclarado**: el binding operativo y su registro son snapshots aportados por el llamador; el resolver solo prueba su consistencia mutua, y la identidad la autentica el digest de argumentos del permit. La emisión no verifica la operación contra un registro vivo; quien mintea el permit debe leer ese registro de una fuente confiable. Corrige la descripción de v2.73.0, que lo presentaba como una resolución contra el registro de la operación.

### Changed
- **Specs reconciliadas**: `kernel-contract-schemas` documenta el schema de attestation (REQ-032) y `run-manifest/v1` de K12 (REQ-033), y REQ-026 recoge las relaciones `reviewed-by`/`invalidates` y los nodos de review de K7. Nuevo dominio baseline `evaluation-attestation` (REQ-001 a REQ-018) para el constructor/validador y el issuer de K8.

**Verificación directa**: `node scripts/check.js` (3575 tests pasando, 0 fallos y 0 omitidos).

## [2.73.0] - 2026-10-02

### Added
- **K8 — binding operativo en la emisión de attestation**: `issueCandidateEvaluationAttestation` (`scripts/lib/evaluation-attestation/issuer.js`) exige un `operationBinding` explícito `{changePath, phase, expectedRevision, operation}` y lo resuelve con `resolveOperationIdentityBinding` contra el registro de la operación de evaluación. Solo una coincidencia exacta `bound` admite la emisión: un binding ausente (incluido el passthrough legacy de candidato único) devuelve `EVALUATION_OPERATION_BINDING_ABSENT`; uno malformado, stale o ajeno, o con snapshots contradictorios, devuelve `EVALUATION_OPERATION_BINDING_REJECTED`; y un resultado ya registrado o desconocido devuelve `EVALUATION_OPERATION_BINDING_RECONCILIATION_REQUIRED`. Todos se rechazan antes de leer o escribir el store y sin consumir el permit. La identidad ligada entra en los argumentos del permit (un permit emitido para otra operación o revisión no autoriza la emisión) y queda registrada en el journal y en el resultado. Cierra el done criterion K8 de bindings ausentes, stale o ajenos; `approved-for-evaluation` sigue sin ser pase de delivery.

### Changed
- **Roadmap reconciliado**: el mínimo K8 pasa a `done` (ODD, v2.71.0 + v2.73.0) y el siguiente slice elegible es el piloto Adaptive fijo en ámbito aislado. Versión de referencia y corte documental en v2.73.0.

**Verificación directa**: `node scripts/check.js` (3570 tests pasando, 0 fallos y 0 omitidos).

## [2.72.1] - 2026-10-02

### Fixed
- **`setup:claude --with-engram` dejaba Engram sin herramientas `mem_*`**: el plugin upstream `engram@engram` solo trae hooks y skill, no servidor MCP. El servidor MCP de usuario `engram` (las herramientas `mem_*`) solo lo registra `engram setup claude-code`, y la v2.72.0 se lo saltaba porque daba el plugin registrado por configurado. Ahora "configurado" exige plugin **y** servidor MCP. Con opt-in, la única acción mutante es el idempotente `engram setup claude-code`, que agrega la pieza que falte. Después se comprueba `claude mcp list` y, si el servidor sigue ausente, se avisa con el arreglo manual. Validado de punta a punta con el CLI real: sin el MCP lo vuelve a registrar y la segunda corrida informa "already configured".
- **Detección más estricta y menos sondas**: los regex del plugin y del MCP se anclan a `engram@engram` y a `engram:`, así que nombres parecidos (`my-engram`, `engram@fork`) ya no cuentan como registrados. Se elimina la sonda del marketplace, porque ahora la gestiona el setup upstream, y desaparece la cascada de acciones encadenadas ante un fallo parcial.
- REQ-install-030 corregido (plugin Y MCP, nuevo escenario *Plugin registered without MCP server*); enmienda en ADR-002; READMEs actualizados.

**Verificación directa**: `node scripts/check.js` (3564 tests pasando, 0 fallos y 0 omitidos).

## [2.72.0] - 2026-10-02

### Added
- **Memoria de sesión con Engram, opcional y no autoritativa (target Claude Code)**: addendum `rules/engram-session-memory.instructions.md` confinado a Claude (los perfiles copilot, vscode, opencode, codex, cursor y antigravity lo descartan vía `drop`, y `collectRules` respeta esa lista). Protocolo slim: recall después de enrutar por `state.yaml`, punteros de fase SDD con `topic_key`, guardado solo desde el orquestador y recall tratado como dato no confiable. OpenSpec y el Authority Store siguen siendo la fuente de verdad; la caída o ausencia de Engram nunca bloquea.
- **Detección e instalación opt-in en `setup:claude`**: nuevo `scripts/configure/engram-setup.js` fail-open. Detecta binario, plugin, marketplace y servidor MCP, e imprime guía (incluido el requisito bash/jq/curl). Con `--with-engram` registra el marketplace y el plugin upstream `engram@engram`, y solo recurre a `engram setup claude-code` si el plugin no queda registrado.
- **Spec `session-memory`** (10 requisitos) y deltas de `install` (REQ-install-028/029/030), `generator` (REQ-generator-018) y `skills` (REQ-skills-020). ADR-001..003 promovidos a `docs/adr/`.

### Changed
- **Deriva documental corregida**: `project-memory` (Purpose y fila *Session memory*), `sdd-phase-common` y `docs/comparacion-arneses.md` ya no afirman una integración con Engram que no existía; describen un adaptador opcional definido por `session-memory`.

Ciclo SDD completo (ruta standard, high-risk): verificación PASS WITH WARNINGS (W1–W4 resueltos) y quality review con cuatro dominios, 0 BLOCKER/CRITICAL; los 3 WARNING y 6 SUGGESTION advisory (pin de la fuente upstream, cortocircuito ante fallo parcial, regex de detección, coste de las sondas y alcance del contract test) quedan como follow-up. Archivado en `openspec/changes/archive/2026-10-02-add-engram-session-memory/`.

**Verificación directa**: `node scripts/check.js` (3561 tests pasando, 0 fallos y 0 omitidos).

## [2.71.0] - 2026-10-01

### Added
- **K8 mínimo — CandidateEvaluationAttestation (PRs #209/#211)**: schema `candidate-evaluation-attestation/v1` con 8 fixtures, registro en manifest/claims/k1-compat y entradas sucesoras del scope-guard; constructor/validador puro (`scripts/lib/evaluation-attestation/index.js`) con 16 reason codes `EVALUATION_*` y drift de candidato fail-closed (exige binding K7 fresco: sin binding no se emite attestation aprobatoria); issuer por CAS (`issuer.js`) con OperationPermit de un solo uso (replay converge, stale pierde, reconciliación bidireccional) que distingue `EVALUATION_ISSUANCE_COMMIT_FAILED` de `EVALUATION_CAS_CONFLICT`. `approved-for-evaluation` nunca es pase de delivery; K7 no-model sigue fail-closed (`K7_NO_MODEL_DEFERRED` → cero attestation). Library-only, sin CLI. Roadmap K8 reconciliado. (#210 quedó cerrado automáticamente por GitHub al fusionarse la rama base; su contenido llegó íntegro vía #211.)

### Changed
- **Rename de la familia OpenAI en el catálogo (PR #212)**: slugs Codex `gpt-5.6-sol/terra/luna` → `gpt-6.1-sol`/`gpt-6-terra`/`gpt-6-luna` y labels de copilot `GPT-5.6 Sol/Terra/Luna` → `gpt-6 Sol/Terra/Luna`, alineado con la identidad vigente de los modelos. Contrato del test sdd-document, tabla de tiers de `docs/model-routing.md` y escenarios de spec de generator actualizados en consecuencia. Advisories no bloqueantes de la revisión nativa registrados en #213.

### Fixed
- **Quoting de la raíz del plugin en hooks (PR #214)**: los cinco comandos de `hooks/hooks.json` envuelven la ruta del launcher en comillas dobles, la forma que exige el validador oficial del CLI de Claude (con `--strict` los warnings de variable sin quotear son errores); restaura el E2E contra el CLI real.

**Verificación directa**: `node scripts/check.js` (3520 tests pasando, 0 fallos y 0 omitidos).

## [2.70.0] - 2026-09-28

### Added
- **K12 focal — contrato de medición (PR #204)**: oracle independiente de obligaciones por fixture (`scripts/lib/k12/obligation-oracle.js`), `RunManifest v1` (`schemas/kernel/run-manifest/`), cohorte semilla de 11 tareas estratificadas en 4 estratos con 4 familias de holdout y runner determinista con repeticiones de orden sembrado, aislamiento por corrida y reporte de varianza agrupado por tarea. Solo instrumentación: `fixed` sigue siendo la única política medida.
- **K12 campaña operativa de machinery (PR #205)**: ejecutor determinista que materializa cada tarea en worktree aislado, la pasa por el harness K2, inyecta `interrupt+recover` en el estrato adversarial dentro de budgets y registra `measurements`/`oracle` en el outcome del RunManifest. CLI `scripts/k12-campaign.js` que emite el baseline de machinery de la cohorte semilla (11 tareas × 3 = 33 runs, verdict `usable-baseline`; oracle honesto `applied:false` en fixtures sin contrato observado).
- **K7 mínimo — review authority (PR #206)**: binding validado `scripts/lib/review-k7-binding.js` con gramática tipada cerrada `k7/v1:` sobre `PolicySnapshot.effective_rules` (fail-closed ante reglas desconocidas/duplicadas/conflictivas), denominador residual por obligaciones MUST del contrato y validación integral de Candidate v2 canónico, PolicySnapshot, Execution Graph + SourceSnapshot, verificación K6b PASS y equivalencia exacta evidencia presentada/replay. Lineage `schema_version: 3` gobernado por el reducer (`startK7ReviewLineage` exige replay completo de la emisión y contexto de diff canónico re-derivado; freeze/finalize-aprobatorio/successor requieren `K7_ISSUANCE_REPLAY_REQUIRED`; presupuesto global de slices; drift de policy/binding invalida con successor explícito); gate presentation-only. Proyección derivada de relaciones de review en el Assurance Graph (`reviewed-by`/`invalidates` solo desde estados v3 autenticados; receipt inmutable de successor dirige la invalidación; evidencia independiente K6b conserva digests; K8 sigue rechazado). Protocolo v3 documentado en `skills/_shared/gate-4r-review.md` con paridad selective-4r. Signals/no-model quedan fail-closed como deuda explícita hasta un oráculo residual independiente; K7 permanece `pending/next-eligible` hasta aceptación. Cambio Orgánico (ODD), verificación adversarial independiente por slice.

**Verificación directa**: `node scripts/check.js` (3493 tests pasando, 0 fallos y 0 omitidos).

## [2.69.0] - 2026-09-26

### Added
- **Adaptador aislado de identidad de operación**: `scripts/lib/operation-identity-binding.js` compara un binding explícito `{changePath, phase, expectedRevision, operation}` contra snapshots objetivo y registros candidatos del mismo `changePath`, y devuelve señales tipadas (`bound`, `rejected`, `reconciliation_required`) sin autorizar ni invocar efectos. Contradicciones entre snapshots, ambigüedad de candidatos y outcomes registrados fallan cerrados sin asignación por recencia; un `verify` exitoso no equivale a PASS funcional. Deliberadamente sin wiring a runtime: no es un canal confiable de despacho.

### Fixed
- **Atribución ambigua en `SubagentStop`**: Node (proyección de envelope, coste de fase y medición CX0) y Go (proyección y coste de fase) ya no eligen el change activo más reciente por `mtime` cuando hay varios activos: omiten toda escritura con alcance de change y registran exactamente un evento global de auditoría (`reason: ambiguous-active-change`, `authentication: none`, sin nombre de change adivinado). Con exactamente un change activo el flujo legacy y la salida del hook no cambian. Paridad Node/Go con fixture dedicado de dos changes activos.

Cambio Orgánico (ODD, dos PRs apilados #201/#202); `size:exception` aceptado por el mantenedor para el slice indivisible del adaptador (658 líneas código+tests).

**Verificación directa**: `node scripts/check.js` (3446 tests pasando, 0 fallos y 0 omitidos).

## [2.68.4] - 2026-09-26

### Fixed
- **Hijo directo de `route.actual_route`**: el dispatcher y `validate-phase` comparten `parsePersistedRouteSection`. Solo cuenta un `actual_route` hijo directo del bloque `route:` de columna 0. Un `actual_route` más profundo no lo sustituye. Contrato: `REQ-routing-016`.
- **Ausencia sin relleno externo**: si ese bloque existe y el hijo directo falta, el dispatch responde `missing_actual_route` antes de `--persisted-route` o el contexto. La ausencia del bloque `route:` entero sigue siendo la excepción legacy.

**Verificación directa**: `node scripts/check.js` (3412 tests pasando, 0 fallos y 0 omitidos).

## [2.68.3] - 2026-09-26

### Fixed
- **Pre-delegación con ruta real del plugin**: el comando del orquestador invoca `validate-phase` desde la raíz de instalación del plugin y pasa `--workspace` del proyecto. La aceptación es un proceso Node cuyo directorio de trabajo no contiene el script. Contrato: `REQ-agents-030`, `REQ-install-027`.
- **Autoridad de `route.actual_route`**: `--persisted-route` no sustituye un valor persistido distinto; si discrepan, el dispatch falla cerrado. `extractStateRouteInfo` y `readPersistedRouteInfo` reconocen solo el bloque `route:` de columna 0. Un `route:` anidado no rellena `actual_route` ni evita `missing_actual_route`. Cierra `F-66efe8421b856f34`. Contrato: `REQ-routing-016`.
- **Replay v2.67 acotado**: el noop histórico acepta solo el orden de claves congelado (`schema_version` primero y formas anidadas ya fijadas). Un sobre que empieza por `status` no es un noop prometido. No se conservan los bytes JSON originales. Contrato: `REQ-lifecycle-kernel-029`.

Ciclo SDD completo (ruta standard): deltas de `agents`, `install`, `routing` y `lifecycle-kernel-runtime`; verificación PASS; quality review con dos hallazgos CRITICAL del mismo hueco de parser, resueltos en un slice. Archivado en `openspec/changes/archive/2026-09-26-close-pp2-cx1-preflight-guarantees/`.

## [2.68.2] - 2026-09-26

### Fixed
- **Replay v2.67 anidado en Node y Go**: `scripts/lib/lifecycle-kernel/phase-completion-reducer.js` y `internal/hooks/phase-completion-reducer.go` tratan un `last_payload_hash` de `JSON.stringify` (v2.67.0–v2.67.3), incluido `question_gate` con objetos anidados, como noop sin subir `revision`. Las escrituras nuevas siguen guardando solo el hash canónico. Contrato: `REQ-lifecycle-kernel-029`.
- **Raíces separadas en `validate-phase`**: `scripts/validate-phase.js` y `scripts/configure/validate-phase.js` distinguen la raíz del plugin y el workspace del proyecto (`--workspace`, `OSPEC_PROJECT_ROOT` o el directorio de trabajo). Queda cubierto para Claude y Cursor, y el layout colapsado (openspec solo bajo el plugin) falla cerrado. Contrato: `REQ-install-027`.
- **`route.actual_route` en changes nuevos**: `scripts/lib/route-dispatcher.js` y `scripts/route-dispatch-run.js` fallan cerrados si existe `route:` y falta `actual_route`. La ausencia del bloque `route:` completo sigue siendo la excepción legacy, con test. Contrato: `REQ-routing-016`.
- **BOM en el launcher de hooks**: `scripts/hooks/ospec-hooks-launch.js` elimina `U+FEFF` del stdin antes de detectar el host. Un `preToolUse` de Cursor servido desde el plugin de Claude ya no responde `permission: "ask"`.
- **Aislamiento del hook de commit**: `scripts/hooks/pre-commit-hook.js` no propaga `GIT_DIR` ni `GIT_INDEX_FILE` al proceso de `check.js`. Las pruebas que invocan git dejan de reescribir el índice del commit en curso.

### Changed
- **Presupuesto de revisión**: el diff de este patch superó 400 líneas y se aceptó como `size:exception` (`exception-ok`). `scripts/lib/review-lineage.js` exporta el arranque, el registro y la validación de slices de remediación.

Ciclo SDD completo (ruta standard): deltas de `lifecycle-kernel-runtime`, `routing` e `install`; verificación PASS WITH WARNINGS; quality review con dos hallazgos CRITICAL resueltos. Archivado en `openspec/changes/archive/2026-09-25-remediate-pp2-cx1-preflight-gaps/`.

**Verificación directa**: `node --test` del reducer, `validate-phase`, el launcher y el dispatch (186 pruebas, 0 fallos) y `go test ./internal/hooks/` del replay v2.67.

**Follow-up abierto**: `F-66efe8421b856f34`. `scripts/validate-phase.js` todavía puede leer `actual_route` fuera del bloque `route:`, y `scripts/route-dispatch-run.js` no. No está corregido en esta versión.

## [2.68.1] - 2026-09-23

### Fixed
- **Proyección CX1 en Go y Node (PR #195)**: `internal/hooks/phase-completion-reducer.go`, `internal/hooks/subagentstop.go`, `internal/store/store.go`, `scripts/hooks/subagent-stop.js` y `scripts/lib/lifecycle-kernel/phase-completion-reducer.js` alinean el reducer de `SubagentStop`, el replay idempotente, la actualización CAS bajo bloqueo y la recuperación de estado. `scripts/lib/ospec-state.js` rechaza YAML malformado sin sobrescribir el estado (fail-safe). La paridad está cubierta por tests de ambos runtimes; no implica que todos los hosts invoquen el hook.
- **Preflight PP2 distribuido y paridad de targets (PR #196)**: `scripts/validate-phase.js` se distribuye como validador de fase ejecutable independiente; `scripts/configure/validate-phase.js`, `scripts/configure/cli.js` y `scripts/configure/real-repo.test.js` comprueban la entrega y ejecución en siete perfiles, incluido Antigravity. `openspec/specs/generator/spec.md` actualiza el contrato y `docs/target-capabilities.md` distingue validación instruccional, mapeo parcial y prueba de ejecución real del host; distribuir scripts no demuestra enforcement automático.

La evidencia de integración de PR #195 y #196 incluye `npm test` (3385/3385 pruebas), pruebas Go en cuatro paquetes y CI en tres sistemas operativos; cubre código y generación, no la ejecución efectiva de hooks en cada host.

**Verificación directa**: `node scripts/check.js` (3385 tests pasando, 0 fallos y 0 omitidos).

### Changed
- **Arquitectura y roadmap de OSPEC Adaptive**: `docs/architecture/ospec-adaptive-critical-design.md` establece la fuente canónica de decisiones Adaptive; `docs/architecture/harness-evolution.md`, `docs/roadmaps/README.md` y `docs/roadmaps/harness-evolution.md` alinean la autoridad documental y la proyección del backlog. Esta actualización documental independiente no activa el runtime Adaptive.

## [2.68.0] - 2026-09-18

### Added
- **Resolución de ambigüedad del Quality Review Gate (FU1)** — capability nueva `quality-review-attribution-resolution`:
  - **Atribución por scopes de contrato kernel**: fact sintético `kernel-contract-change` (dominios `trust`+`evolution`, fuente `metadata`) emitido por `normalizeQualityReviewEvidence` cuando un `capability_scope` cubre `schemas/kernel/**`; fluye por el pipeline normal (fingerprint, cobertura per-capability, audit) y crea findings por sí solo nunca. Un change kernel limpio clasificado `normal` ya no termina en `quality-review-ambiguity-unresolved` (`REQ-quality-review-attribution-resolution-001`).
  - **Override declarativo acotado `quality_review.attribution_override`** (patrón `quality_gates`, opt-in, comentado por defecto): `justification` obligatoria, `scope` de prefijos/globs `dir/**`, `applies_to` ⊆ códigos de ambigüedad cerrados; fail-closed con `validation_error_codes: ["attribution-override-invalid"]`, registro `{source, justification, scope, closed_codes}` en el gate audit y no reaparición del código cerrado (`REQ-quality-review-attribution-resolution-002`, `REQ-routing-003` MODIFIED).
  - **Contrato `resolution` del router residual**: `validateRouterDecision`/`mergeRouterDecision` aceptan `resolution: {source: scope-attribution|attribution-override, codes, justification?, scope}` exact-shape; solo esas dos fuentes cierran un código; evidencia residual sin `fact_codes` sigue bloqueando (`REQ-quality-review-attribution-resolution-003`).
  - **`createSuccessor` v2 nativo**: un linaje v2 terminal produce sucesores v2 vía `startQualityReviewLineage` heredando dominios del genesis; taxonomía mixta (4R contra v2, o v1 forzado) falla cerrado con `TypeError` estructurado antes de crear estado o presupuesto; v1 sigue produciendo v1 (`REQ-quality-review-attribution-resolution-004`, `REQ-routing-012`).
  - **Regla runtime per-capability** (`REQ-routing-008` MODIFIED): `runtime-code-without-domain-attribution` dispara por capability sin atribución con paths runtime (scoped o descubiertos), sin enmascaramiento por señales globales.
  - **Sentinels de propagación de build** (`REQ-install-026`): los validadores de los 4 targets in-scope y el builder del marketplace fallan cerrado ante builds stale o referencias kernel sin mapeo nativo; targets out-of-scope intactos en sus proyecciones diferenciadas.
- **Documentación**: bloque comentado en `openspec/config.yaml`, ruta de cierre documentada en `skills/_shared/gate-4r-review.md`, FU1 marcado resuelto en el roadmap con follow-ups FU1a/FU1b, y 4 ADRs promovidos a `docs/adr/adr-20260918-00{1..4}`.

### Fixed
- La trampa FU1: un change de contrato kernel limpio sin señales léxicas quedaba trabado en `public-kernel-contract-unattributed` → `quality-review-ambiguity-unresolved` sin dispatch ni archive (hallazgo observado en `remediate-cx1-strict-string-parity`).
- Ciclo SDD completo archivado en `openspec/changes/archive/2026-09-18-fix-fu1-review-gate-attribution-gap/`; requisitos, escenarios y suite focal verificados en runtime.

### Changed
- Ampliación documentada de la regla runtime: cambios con una sola capability runtime no atribuida que además portan un fact global (p.ej. `dependency-trust-change`) ahora clasifican `ambiguous` (semántica per-capability del spec); sin cambios en tests pineados.

## [2.67.3] - 2026-09-17

### Fixed
- **Paridad estricta de strings en Result Envelope (CX1)**:
  - **Patrón `\\S` en campos `isNonEmptyString`**: Incorporado `"pattern": "\\S"` junto a `minLength: 1` en `executive_summary`, `next_recommended`, rama string de `risks`, items de `key_decisions`, propiedades de `assumptions` y campos de texto de `question_gate` en `schemas/kernel/result-envelope/v1/envelope.schema.json` y el schema raíz, con paridad 1:1 entre ambos verificada por test `deepStrictEqual` estructural (`REQ-kernel-contract-schemas-031`).
  - **Validación de tipo `string` para `detailed_report`**: Los validadores JS (`scripts/lib/result-envelope.js`) y Go (`internal/resultenvelope/resultenvelope.go`) rechazan valores no string con mensaje determinista `detailed_report must be a string` (`REQ-skills-018`).
  - **Clase de whitespace alineada con ECMA-262**: Nueva helper `isECMAWhitespace` en Go (U+FEFF incluido, U+0085 excluido) espejando `trim()`/`\S` de ECMA, con fixtures diferenciales `bom-whitespace-only-strings.json` (inválido) y `nel-non-whitespace-strings.json` (válido) en la red trifásica.
  - **Paridad de mensajes para `question_gate`**: `question_gate: null` explícito en status no bloqueado y valores falsy no-null (`false`/`0`/`""`) en status blocked producen mensajes idénticos en JS y Go (`isJSONFalsy`), con fixtures `null-question-gate.json` y tests de paridad espejados en ambos runtimes.
  - **Vinculación de fixtures top-level**: Los cinco fixtures de nivel superior del corpus quedan vinculados mecánicamente a sus copias en `valid/`//`invalid/` mediante tests de igualdad estructural (Node) y byte-a-byte (Go).
  - **Promociones ADR**: Publicados `docs/adr/adr-20260917-004` (hardening de schemas), `adr-20260917-005` (validación `detailed_report`) y `adr-20260917-006` (matriz compartida de fixtures).
  - Ciclo SDD completo (change archivado en `openspec/changes/archive/2026-09-17-remediate-cx1-strict-string-parity/`, ruta standard, reclasificado high-risk): verificación PASS en 28/28 escenarios runtime-test y quality-review-gate aprobado en 3 generaciones con 2 rondas de remediación. Evidencia: Node 71/71 en 3 suites result-envelope, `go test ./...` 11/11 paquetes, regresión cero.

## [2.67.2] - 2026-09-17

### Fixed
- **Paridad canónica y conformidad diferencial de Result Envelope (CX1)**:
  - **Regla condicional `if/then` en JSON Schema**: Incorporada la regla `if status == "blocked" -> then required: ["question_gate"]` en `schemas/kernel/result-envelope/v1/envelope.schema.json` y en el schema raíz de compatibilidad `schemas/kernel/result-envelope.schema.json`, cerrando la discrepancia estructural con los validadores de runtime (`REQ-kernel-contract-schemas-031`).
  - **Restricción `minLength: 1` en campos de texto**: Añadido `minLength: 1` en `question_gate.reason`, `questions[].header`, `questions[].question`, `options[].label`, y en `assumptions` (`id`, `phase`, `statement`, `basis`), alineando la validación del schema con los chequeos de `isNonEmptyString` en JS y Go (`REQ-kernel-contract-schemas-031`).
  - **Matriz de fixtures negativos atómicos**: Añadidos `blocked-missing-question-gate.json`, `empty-question-gate-fields.json` y `empty-assumption-fields.json` en `schemas/kernel/result-envelope/v1/fixtures/invalid/` para validar el rechazo determinista de casos de frontera.
  - **Arnés de conformidad diferencial simétrico**: Creadas suites automatizadas en Node.js (`scripts/lib/result-envelope-conformance.test.js`) y Go (`internal/resultenvelope/conformance_test.go`) comprobando sobre la matriz completa de fixtures compartidos la invariante `schema.valid === js.valid === go.valid` (`REQ-skills-018`).
  - **Sincronización del Roadmap**: Actualizada la tabla de lanes en `docs/roadmaps/harness-evolution.md` marcando CX1 como `implemented-archived`.
  - **Transacción de archivo**: Cambio archivado en `openspec/changes/archive/2026-09-16-remediate-cx1-conformance-parity/` con 15/15 tareas y 24/24 escenarios verificados con pruebas en tiempo de ejecución.

## [2.67.1] - 2026-09-14

### Fixed
- **Remediación de contratos y proyección de envelopes (CX1)**:
  - **Fallback legacy en `SubagentStop`**: Conectada la normalización vía `adaptLegacyEnvelope()` ante retornos sin fence canónico en JavaScript (`scripts/hooks/subagent-stop.js`) y Go (`internal/hooks/subagentstop.go`), garantizando la preservación estricta de `status: blocked` fail-closed en `sdd-spec` ante ausencia de señales de ambigüedad (`REQ-hooks-015`).
  - **Autoridad de `verify_outcome` en reducer**: Añadida la propiedad canónica `verify_outcome` (`PASS`, `PASS WITH WARNINGS`, `FAIL`) a `result-envelope/v1`, requerida obligatoriamente en `sdd-verify`, y condicionado el avance a `status: verified` en `PhaseCompletionReducer` exclusivamente a un veredicto positivo explícito (`PASS` o `PASS WITH WARNINGS`). La omisión, `FAIL` o valores desconocidos proyectan mecánicamente `status: blocked` con `blocking_questions` (`REQ-lifecycle-kernel-028`, `REQ-skills-018`).
  - **Paridad estricta entre Schema y validadores JS/Go**: Validación canónica rigurosa de elementos string en `artifacts` y `risks`, enum cerrado de `skill_resolution`, estructura de `question_gate` y verificación de `schema_version == 1` en el mirror Go (`internal/resultenvelope`), unificando el corpus de fixtures bajo `schemas/kernel/result-envelope/v1/fixtures/` (`REQ-kernel-contract-schemas-031`).
  - **Transacción de archivo de cambio**: Cambio archivado en `openspec/changes/archive/2026-09-14-remediate-cx1-envelope-projection/` con 25/25 tareas completadas y 29/29 escenarios verificados en runtime con suite completa verde (3,331 tests en Node y 11 paquetes Go pasando).

## [2.67.0] - 2026-09-14

### Added
- **Envelope versionado y proyección mecánica de estado (CX1)**:
  - Incorporado el contrato `result-envelope/v1` con validación, adaptador legacy y renderer humano desacoplado en `schemas/kernel/` y `scripts/lib/result-envelope.js`.
  - Incorporado `PhaseCompletionReducer` y su proyección de estado con CAS, recuperación y replay idempotente en `scripts/lib/lifecycle-kernel/`, `scripts/lib/ospec-state.js` y `scripts/hooks/subagent-stop.js`.
  - Ciclo SDD completo archivado en `openspec/changes/archive/2026-09-11-phase-envelope-state-mechanical-projection/`; requisitos 11/11, escenarios 50/50 y tareas 24/24 verificados.
  - **Verificación archivada**: 189/189 tests focales, `npm test` con 3316/3316 tests pasando y `node scripts/check.js` con salida 0.

## [2.66.1] - 2026-09-11

### Fixed
- **Aceptación canónica end-to-end de ruta Lite y verificación independiente (`compact-lite-contract`)**:
  - Incorporada prueba de aceptación integral de las cinco fases (`propose` -> `tasks` -> `apply` -> `verify` -> `archive`) con recorrido en change real deliberadamente sin `proposal.md`, `specs/` ni `design.md`.
  - Demostración de apply acumulativo y reanudable que preserva tareas completadas en `apply-progress.md` entre sesiones.
  - Verificación runtime verdaderamente independiente que evalúa criterios de aceptación (`AC-1`/`AC-2`) directamente sobre el código, detectando fallos en pruebas adversariales incluso con tareas marcadas como completadas.
  - Cierre transaccional fail-closed validando el inventario de 6 artefactos de `LITE_ARCHIVE_ARTIFACTS` con `spec_writes: []`.
  - Elevación del nivel de evidencia de `REQ-skills-017` a `runtime-test` en la matriz de verificación de `openspec/changes/archive/2026-09-11-compact-lite-contract-and-consumer-compatibility/`.
  - Registro formal de deuda técnica sobre el vocabulario de estados de quality gates en `readArchiveGateFacts()`.

**Verificación directa**: `node --test scripts/compact-lite-contract.test.js` (4/4 tests pasando) y suite completa `node scripts/check.js`.

## [2.66.0] - 2026-09-11

### Added
- **Contrato compacto de ruta Lite y compatibilidad de consumidores (`compact-lite-contract-and-consumer-compatibility`)**:
  - Contrato lite de 5 fases (`propose` -> `tasks` -> `apply` -> `verify` -> `archive`) con `proposal-lite.md` y `tasks.md` como artefactos de planificación, manteniendo `spec` y `design` legítimamente ausentes sin requerir artefactos de relleno.
  - Adaptación de consumidores en `sdd-apply` y `sdd-verify` para soportar `actual_route: lite` con continuidad de `apply-progress.md` y validación de escenarios referenciando etiquetas estables de aceptación.
  - Integración de cierre e integridad de archivo en `sdd-archive` con preflight y verificación de inventario mínimo para ruta lite (`LITE_ARCHIVE_ARTIFACTS`) sin comprobaciones espurias de deltas inexistentes.
  - Paridad de generación en los seis targets (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`) preservando el guardián de dependencias estándar.
  - Actualización y consolidación de especificaciones vivas en `openspec/specs/routing/spec.md` (`REQ-routing-015`), `openspec/specs/skills/spec.md` (`REQ-skills-017`), `openspec/specs/agents/spec.md` (`REQ-agents-028`), `openspec/specs/generator/spec.md` (`REQ-generator-017`) y `openspec/specs/archive-plan-contract/spec.md` (`REQ-archive-plan-contract-004`).
  - Promoción de ADR en `docs/adr/adr-20260911-001-persisted-route-owns-the-artifact-contract.md`.
  - Archivado atómico del cambio `compact-lite-contract-and-consumer-compatibility` en `openspec/changes/archive/2026-09-11-compact-lite-contract-and-consumer-compatibility/`.

**Verificación directa**: `npm test` y suites enfocadas de archive y paridad de targets pasando (13/13 tareas verificadas).

## [2.65.1] - 2026-09-09

### Added
- **Modernización y presets en instalador interactivo (`modernize-installer-model-selection`)**:
  - Navegación orientada a preconfiguraciones (presets) con edición granular por fases y controles finos de razonamiento (`effort`, `model_reasoning_effort`, `variant`) en la TUI Go.
  - Paridad de configuración para GitHub Copilot equivalente a VS Code, manteniendo la herencia automática de Antigravity sin selector.
  - Protocolo v2 de adaptador e instalador con validación estricta de planes frescos y catálogo estático sin descubrimiento forzado.
- **Recuperación auditada de linaje y preservación de Candidate (`verify-lineage`)**:
  - Terminación auditada de Candidates irrecuperables (`candidate-recovery-irrecoverable`) y creación de sucesoras con preservación literal de hallazgos, recetas congeladas y presupuesto de remediación sin repetición de recetas (`no-replay`).
  - Captura canónica de Candidates vinculada a árboles Git mediante índices aislados y snapshots duraderos a nivel de workspace (`startVerifyLineageFromWorkspace`, `captureCandidateSnapshot`).
  - Journaling inmutable de operaciones dirigidas y soporte para sucesoras de reconciliación ante operaciones inconclusas (`preserved: true`).
- **Trazabilidad y memoria de arquitectura**:
  - Actualización y consolidación de especificaciones en `openspec/specs/generator/spec.md` (`REQ-generator-015..016`), `openspec/specs/install/spec.md` (`REQ-install-019..025`) y `openspec/specs/verify-lineage/spec.md` (`REQ-verify-lineage-013..018`).
  - Promoción de decisiones de arquitectura ADR-20260909-001 a ADR-20260909-004 en `docs/adr/`.
  - Archivado atómico del cambio `modernize-installer-model-selection` en `openspec/changes/archive/2026-09-09-modernize-installer-model-selection/`.

**Verificación directa**: `node scripts/check.js` (3267 tests pasando, 0 fallos) y `go test ./internal/installer -count=1` (ok).

## [2.65.0] - 2026-09-07

### Added
- **Catálogos ampliados por destino (`models.yaml`)**:
  - Incorporación de catálogo canónico por target con modelos vigentes (OpenAI GPT-6 Astra, GPT-5.6 Sol/Terra/Luna, o4-mini, o3; Claude Fable 5.1, Opus 5, Sonnet 5, Haiku 4.5; Zhipu GLM-5.3/5.2/5.1; Grok 4.6/4.5, Composer 2.5; Gemini 3.8 Flash, 3.1 Pro).
  - Etiquetas amigables normalizadas en la presentación del configurador interactivo (`scripts/configure/installer-adapter.js`).
- **Entrada manual de modelos personalizados en el instalador**:
  - Compatibilidad para ingresar modelos arbitrarios a mano en destinos que lo permiten (`claude`, `cursor`, `codex`, `opencode`), facilitando el uso de proxies y modelos alternativos como GLM en Claude Code.
  - Validación segura y decodificación `base64url` de modelos personalizados en el adaptador Node sin romper los invariantes de los destinos cerrados.
  - Modo interactivo de entrada de texto (`c`) en la TUI de Go (`internal/installer/`).
- **Control de nivel de esfuerzo de razonamiento en Codex**:
  - Ciclado interactivo (`e`) entre niveles `low`, `medium`, `high` y `xhigh` para modelos de Codex directamente desde la TUI, actualizando la configuración y etiquetas en tiempo real.

**Verificación directa**: `node scripts/check.js` (3249 tests pasando, 0 fallos y 0 omitidos) y `go test ./...` (11/11 paquetes ok).

## [2.64.0] - 2026-09-06

### Added
- **Instalador guiado en terminal (TUI) en Go (`cmd/ospec-install/`, `internal/installer/`)**:
  - Interfaz de terminal construida con Bubble Tea v1.3.4 y Lip Gloss para guiar la selección e instalación en los 7 destinos soportados (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`).
  - Menú de selección de destino único y configuración de modelos por agente basada en capacidades declaradas, aplicando herencia automática para Antigravity y GitHub Copilot.
  - Navegación bidireccional que retiene selecciones locales por destino al retroceder y paso obligatorio de revisión previa a la instalación.
  - Restauración garantizada del estado de la terminal al salir y propagación fiel de flujos de salida y códigos de terminación nativos del proceso.
- **Adaptador Node desacoplado y anulaciones efímeras (`scripts/configure/installer-adapter.js`)**:
  - Protocolo v1 basado en JSON sobre stdin para comunicación entre el binario Go y el runtime Node.
  - Resolución in-memory de anulaciones de modelos efímeros sin alterar el archivo canónico `models.yaml`.
  - Reutilización de los puntos de entrada existentes `main(argv, deps)` de los instaladores sin duplicar transacciones ni mutaciones en el sistema de archivos.
- **Trazabilidad y especificaciones vivas**:
  - Incorporación y consolidación de requisitos `REQ-install-019` a `REQ-install-023` en `openspec/specs/install/spec.md`.
  - Promoción de decisiones de arquitectura: [ADR-20260906-001](docs/adr/adr-20260906-001-bubble-tea-for-installer-navigation.md) (Bubble Tea para navegación del instalador) y [ADR-20260906-002](docs/adr/adr-20260906-002-node-adapter-and-ephemeral-model-overrides.md) (Adaptador Node y anulaciones efímeras de modelos).
  - Aceptación formal de advertencia advisory de trazabilidad test-side bajo aprobación `warning-001` y archivado completo del cambio `go-installer-tui` en `openspec/changes/archive/2026-09-06-go-installer-tui/`.

## [2.63.3] - 2026-09-05

### Fixed
- **Empaquetado y distribución del runner canónico en targets (`scripts/configure/cli.js`)**:
  - Incorporación de `scripts/route-dispatch-run.js` como raíz explícita de BFS dentro de `RUNTIME_ENTRY_SCRIPTS` (con alias `SKILL_ENTRY_SCRIPTS`).
  - Arrastre automático de dependencias transitivas (`route-dispatcher.js`, `change-classification.js`, `archive-plan.js`, etc.) en los paquetes generados de todos los targets (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`), garantizando que la autoridad operativa única de despacho sea ejecutable en instalaciones reales.
- **Saneamiento de comentarios JSDoc (`scripts/lib/route-dispatcher.js`)**:
  - Reemplazo de residuo de namespace `vscode/askQuestions` por referencia agnóstica a la herramienta de preguntas para cumplir los invariantes de validación multi-target.
- **Validación e integración en repositorios reales (`scripts/configure/real-repo.test.js`)**:
  - Adición de pruebas de integración que verifican la presencia del runner y sus dependencias de runtime en los 7 targets generados.
  - Verificación de ejecución directa del runner (`scripts/route-dispatch-run.js`) desde la salida generada de un target, validando el ciclo completo de resolución de rutas en el artefacto distribuido.

**Verificación directa**: `node scripts/check.js` (3236 tests pasando, 0 fallos y 0 omitidos) y `go test ./...` (10/10 paquetes ok). Reensobres Quality Review Gate (Trust, Runtime, Evolution, Efficiency) sin hallazgos.

## [2.63.2] - 2026-09-05

### Fixed
- **Soporte de contexto completo y banderas de intención en runner CLI (`scripts/route-dispatch-run.js`)**:
  - Habilitación de entrada de contexto completo estructurado mediante `--context='<json>'`, `--context-file=<path>` y lectura de stdin con `--context=-`.
  - Fusión determinista con precedencia estricta: configuración por defecto (`openspec/config.yaml`) + estado persistido (`state.yaml`) + contexto suministrado (`--context`/`--context-file`) + anulaciones directas por flags CLI.
  - Soporte de banderas de intención shorthand (`--bugfix`, `--refactor`, `--hotfix`) mapeadas a sus respectivas señales (`explicit_*_intent`).
  - Desanidado y preservación de comillas en argumentos JSON de consola y validación fail-closed de formato de objeto.
- **Autoridad operativa única en orquestador (`agents/sdd-orchestrator.agent.md`)**:
  - Paso 3 declara `node scripts/route-dispatch-run.js [change-name] [options]` como la única autoridad operativa de despacho, delegando de forma canónica en `selectRoute(routes, ctx, { persistedRoute })` con contexto serializado en JSON.
  - Preservación del presupuesto estricto de líneas del agente orquestador (< 500 líneas).
- **Reconciliación normativa de exención de prerrequisitos contextuales (`openspec/specs/routing/spec.md`)**:
  - Actualización formal de `REQ-routing-013` y `REQ-routing-014` para documentar normativamente que las rutas contextuales (`foundation`, `brownfield`) están exentas de las fases requeridas por mínimos de riesgo durante su ejecución como prerrequisitos, manteniendo su precedencia e invarianza en continuación.
- **Ampliación de suite E2E multiplataforma (`scripts/route-dispatch-run.test.js`)**:
  - Cobertura integral E2E para selección de `bugfix`, `refactor`, `hotfix`, derivación de `brownfield` desde señales en contexto (`specs_empty_with_code`, `code_without_specs`), y selección de `lite` en cambios nuevos sin estado previo.
  - Invocación segura sin shell para evitar la interpolación de comillas en Windows (`cmd.exe`).

**Verificación directa**: `node scripts/check.js` (3234 tests pasando, 0 fallos y 0 omitidos) y `go test ./...` (10/10 paquetes ok). Reensobres Quality Review Gate (Trust, Runtime, Evolution, Efficiency) sin hallazgos.

## [2.63.1] - 2026-09-05

### Fixed
- **Integración canónica del despacho de rutas en el orquestador (`agents/sdd-orchestrator.agent.md`)**:
  - Sustitución del algoritmo heurístico redundante de Step 3 por la autoridad canónica de despacho `selectRoute(routes, ctx, { persistedRoute })`, sincronizando la especificación del agente con la implementación de routing en vivo.
  - Adición del runner CLI `scripts/route-dispatch-run.js` y su suite de pruebas (`scripts/route-dispatch-run.test.js`) para resolver y despachar rutas de forma determinista con códigos de salida normalizados (`0` éxito, `2` bloqueado por decisión de usuario, `1` error).
- **Validación estricta y blindaje fail-closed de rutas en `selectRoute` (`scripts/lib/route-dispatcher.js`)**:
  - Validación de elegibilidad de `fallbackRoute` frente a `floorGuarantees` vía `isRouteEligible()`, impidiendo que rutas de respaldo incumplan los requisitos de fase de pisos críticos.
  - Manejo fail-closed cuando una ruta persistida en `state.yaml` no existe en la tabla de routing declarada (`persisted_route_missing`), requiriendo decisión explícita del usuario.
  - Exención explícita de rutas contextuales (`foundation`, `brownfield`) de las fases requeridas por floors de implementación de código tanto en el despacho inicial como en continuación, preservando su rol como prerrequisitos de workflow.
  - Fusión inclusiva de señales de impacto (`HARD_FLOORS`) evitando sombreado de claves raíz cuando `ctx.impact` se provee como objeto vacío.
- **Robustez y seguridad en runner CLI (`scripts/route-dispatch-run.js`)**:
  - Prevención de path traversal en `changeName` mediante validación estricta con `isSafeChangeName()`.
  - Normalización y eliminación de comillas en `persistedRoute` y `classification`.
  - Parseo seguro de señales booleanas en `state.yaml` ignorando líneas de comentarios y admitiendo valores encomillados (`"true"`, `'true'`).

**Verificación directa**: `node scripts/check.js` (3226 tests pasando, 0 fallos y 0 omitidos) y `go test ./...` (10/10 paquetes ok). Reensobres 4R sin hallazgos.

## [2.63.0] - 2026-09-05

### Added
- **Normalización fail-closed de señales de clasificación (`scripts/lib/route-dispatcher.js`)**:
  - Función `normalizeClassificationSignals(ctx)` que armoniza las claves `classification` y `change.classification` en el contexto.
  - Clase de error determinista `ClassificationConflictError` lanzada cuando ambas señales están presentes pero difieren en valor, impidiendo ambigüedad silenciosa o desalineación en el despacho.
- **Filtrado de elegibilidad de rutas por metadata (`scripts/lib/route-dispatcher.js`)**:
  - Función `isRouteEligible(route, resolvedClassification, floorGuarantees)` que evalúa metadatos antes de las condiciones dinámicas.
  - Eliminación del sombreado de la ruta `standard` sobre `lite` en proyectos activos (`project.status: active`), permitiendo el despacho directo y seguro de flujos reducidos para cambios `trivial` y `small`.
- **Conexión de mínimos de riesgo K1 a despacho de rutas (`scripts/lib/change-classification.js`, `scripts/lib/route-dispatcher.js`)**:
  - Constante `FLOOR_GUARANTEES` y función `resolveFloorGuarantees(floor)` que traducen mínimos de impacto K1 (`auth_security`, `data_migration`, `public_api`) a una garantía estricta de tier mínimo `standard`.
  - Imposibilidad de degradar garantías de seguridad mediante marcas `explicit_hotfix_intent` o tamaños reducidos de diff (LOC).
- **Invarianza de ruta en continuación y compuerta bloqueante (`scripts/lib/route-dispatcher.js`)**:
  - `selectRoute` (con alias `dispatchRoute`) preserva la ruta persistida en `state.yaml` a lo largo de fases sucesivas.
  - Detección de riesgos emergentes tardíos: si una evidencia posterior viola los mínimos de riesgo de la ruta activa, la ejecución se detiene de forma determinista con estado `blocked` y `blocker_type: needs_user_decision` en lugar de degradar o cambiar silenciosamente de ruta.
- **Documentación de arquitectura (ADRs)**:
  - `ADR-20260905-007`: Normalización determinista de señales y manejo fail-closed de conflictos.
  - `ADR-20260905-008`: Filtrado de elegibilidad de ruta por metadata previo a evaluación.
  - `ADR-20260905-009`: Conexión de mínimos de impacto de riesgo K1 al despacho de rutas en vivo.
  - `ADR-20260905-010`: Invarianza de decisión de ruta en continuación y compuerta bloqueante.
  - Cambio archivado en `openspec/changes/archive/2026-09-05-live-routing-eligibility-and-risk-floors/`.

### Changed
- **Configuración declarativa de enrutamiento (`openspec/config.yaml`)**:
  - Ampliación de metadata de clasificación en rutas contextuales (`foundation`, `federated`, `brownfield`) a `[trivial, small, normal, high-risk]` para preservar su precedencia independientemente del tamaño del cambio.
  - Actualización de la condición de activación de la ruta `lite` a `project.status: active`, eliminando el acoplamiento redundante a `change.classification: small` resuelto ahora por filtrado de elegibilidad.
- **Especificaciones canónicas OpenSpec (`openspec/specs/`)**:
  - Incorporación de requisitos en `openspec/specs/routing/spec.md` (REQ-routing-012, REQ-routing-013, REQ-routing-014) y `openspec/specs/change-classification/spec.md` (REQ-change-classification-003, REQ-change-classification-004).

**Verificación directa**: `npm test` (3204 tests pasando, 0 fallos y 0 omitidos).

## [2.62.1] - 2026-09-05

### Fixed
- **Robustez del runtime de `skill-registry` ante errores de lectura (`scripts/lib/skill-registry.js`, `internal/skillreg/skillreg.go`)**:
  - Implementación de pipeline con snapshot único en memoria durante el descubrimiento (`discoverSkills`/`DiscoverSkills`) para el cálculo del fingerprint SHA-256 (`calculateFingerprint`/`CalculateFingerprint`), eliminando lecturas redundantes de disco y evitando discrepancias de estado entre parseo y hashing.
  - Degradación elegante ante ficheros no legibles (`EACCES`, errores de permisos o I/O): emite una advertencia en `stderr`, omite el skill del registro parseado y hashea 0 bytes en el fingerprint sin relanzar excepciones ni abortar `SessionStart`.
  - Paridad criptográfica y de comportamiento verificada entre Node.js y Go mediante pruebas automatizadas de integración cruzada.
- **Guarda `requireSkills` fail-closed en raíces de skills compartidas (`~/.agents/skills`)**:
  - Verificación estricta de anclas canónicas de identidad OSpec (`skills/_shared/`, `skills/skill-registry/SKILL.md` o manifiesto `.ospec-workflow-install.json`) cuando `requireSkills: true` se ejecuta sobre raíces externas.
  - Impide que una raíz compartida que contenga únicamente skills foráneos o de terceros satisfaga la guarda cuando el bundle de OSpec está ausente, evitando la corrupción o vaciado de caches válidas previas.
- **Documentación de arquitectura (ADRs)**:
  - `ADR-20260905-005`: Pipeline de snapshot único en memoria y degradación a contenido vacío en hashing ante errores de lectura.
  - `ADR-20260905-006`: Verificación fail-closed de anclas canónicas de identidad OSpec en directorios compartidos y externos.
  - Cambio archivado en `openspec/changes/archive/2026-09-05-fix-cx0-skill-registry-robustness/`.

**Verificación directa**: `node scripts/check.js` (3176 tests pasando, 0 fallos y 0 omitidos) y `go test ./...` (10/10 paquetes ok)

## [2.62.0] - 2026-09-05

### Added
- **Registro de skills para instalaciones globales de CX0 (`scripts/hooks/session-start.js`, `scripts/lib/skill-registry.js`, `internal/skillreg`, `internal/hooks/sessionstart.go`)**:
  - Detección del layout de instalación global del target CX0 y soporte de root externo (`~/.agents/skills`) con paths absolutos portables.
  - Cache-hit con deep-equal de entradas de skills para reparar caches vacíos o desactualizados ante fingerprints coincidentes.
  - Guard `requireSkills` fail-closed para evitar que un bundle roto o vacío reemplace un registro válido con hash de entrada vacía.
  - Exclusión automática de skills `sdd-*` anidados para prevenir recursión y duplicidad.
  - Discovery lee cada archivo una sola vez y degrada con warning sin abortar la sesión ante fallos de lectura.
  - Launcher CX0: preservación de campos estructurados (`registry`, `capabilities`) en `additionalContext` como línea JSON y marco explícito `[ospec error]` en envelopes de error.
  - Paridad completa verificada entre las implementaciones de Node.js y Go.
  - ADR `adr-20260905-004`: `~/.agents/skills` como frontera de confianza equivalente al bundle del plugin.
  - `k1-scope-guard`: registro de `skill-registry` en el inventario de sucesores.

### Changed
- **Juicio compartido de revisión y compactación de agentes (`skills/_shared/`, `agents/review-*.agent.md`)**:
  - Nuevas referencias compartidas `skills/_shared/review-judgment.md` (protocolo de evidencia, schema de findings, severidad y literales de lineage para especialistas v2/4R) y `skills/_shared/engineering-judgment.md` (proporcionalidad, calidad verificable y estructura proporcional).
  - Agentes `review-*` y skills de revisión delegan en las referencias compartidas, eliminando duplicidades y umbrales rígidos arbitrarios (anidación, ratio de mocks).
  - Jerarquía estricta de autoridad en `skill-resolver` y `sdd-phase-common` entre procedimiento de fase y standards suplementarios.
  - Manejo de `strict-tdd`: estados `STATIC_VALIDATED` y `DEFERRED` documentan limitaciones de ejecución sin otorgar pases runtime falsos; modo estricto sin runner nunca resuelve a Standard.
  - Verificación en `real-repo.test.js` de que los 7 targets embarquen ambas referencias.
- **Reconciliación canónica de especificaciones OpenSpec (`openspec/specs/`)**:
  - Reconciliación de especificaciones de los dominios `hooks`, `skill-registry`, `skills` y `agents` con la ventana de cambios `359deff..4f96084`.

**Verificación directa**: `node scripts/check.js` (3171 tests pasando, 0 fallos y 0 omitidos) y `go test ./...` (10/10 paquetes ok)

## [2.61.0] - 2026-09-05

### Added
- **Autoridad compartida de identidad de agentes (`scripts/lib/agent-identity.js` e `internal/agentidentity`)**:
  - Punto único y compartido de resolución canónica de identidad de agentes que normaliza nombres con prefijos de host (ej. `plugin-host:sdd-*`, `host:review-*`) a su identificador canónico (`sdd-*`, `review-*`), tolerando hasta un prefijo con delimitador `:`.
  - Conjunto cerrado de agentes propios del harness con manejo fail-closed a `unresolved` ante agentes desconocidos o foráneos, impidiendo omisiones o bypasses de coverabilidad.
  - Espejo completo en Go con pruebas de paridad cruzada entre ambos runtimes.
  - ADRs `adr-20260905-001` y `adr-20260905-002`.

### Changed
- **Emisión de costes de fase y validación de cobertura en benchmark (`extend-bench-agent-coverage`)**:
  - `persistPhaseCost` (en Node.js `scripts/hooks/subagent-stop.js` y en Go `internal/hooks/subagentstop.go`) utiliza la resolución canónica compartida para clasificar dispatches y registrar el `agent` canónico, permitiendo la persistencia de costes de agentes prefijados.
  - `validCostRow` en `scripts/evals/lib/benchmark.js` valida cobertura contra la identidad canónica en lugar de igualdad estricta `agent === \`sdd-${phase}\``, extendiendo el soporte a todos los agentes propios del harness y manteniendo compatibilidad retroactiva O1 byte a byte.
  - Cambio archivado en `openspec/changes/archive/2026-09-05-extend-bench-agent-coverage/`.
- **Ingress canonicalization en telemetría CX0 y Result Envelope (`canonicalize-cx0-context-measurement`)**:
  - `persistContextMeasurement` en `scripts/hooks/subagent-stop.js` canonicaliza el nombre de agente antes de derivar la clave de fase, evitando que dispatches prefijados omitan la medición de contexto CX0.
  - `persistResultEnvelope` y `resolveDispatchStatus` en Node.js y Go (`subagentstop.go`) resuelven el agente canónico para derivar la phase key, garantizando la persistencia de resúmenes de envelope en `state.yaml` y la validación fail-closed a `blocked` para `sdd-spec` con envelope inválido.
  - ADR `adr-20260905-003`.
  - Cambio archivado en `openspec/changes/archive/2026-09-05-canonicalize-cx0-context-measurement/`.

**Verificación directa**: `node scripts/check.js` y `go test ./...` (10/10 paquetes ok)

## [2.60.5] - 2026-09-05

### Fixed
- **Falsa ausencia del CLI host en Windows (`check.js`, `configure/cli.js`, `configure/e2e.test.js`)**: en Windows `resolveClaudeBin()` resuelve al shim npm `claude.cmd`, y Node lo rechaza con `EINVAL` al spawnearlo con `shell: false` (endurecimiento de CVE-2024-27980). Los tres puntos de spawn (`claudeCliAvailable`, `defaultRunValidator` y el probe/E2E) fallaban el probe y la validación del perfil degradaba silenciosamente a generation-only. Nuevo helper `spawnCliSync` en `scripts/configure/cli.js` que enruta shims `.cmd`/`.bat` por `cmd.exe /d /s /c` con quoting explícito (ni `EINVAL` ni la falta de quoting de `shell: true`); el resto de binarios sigue con `shell: false`. El E2E real (`plugin validate --strict`) vuelve a ejecutarse en Windows.
- **Historia de costes con líneas largas (`internal/store/store.go`)**: `AppendPhaseCost` lee la historia con `bufio.Reader` en vez de `bufio.Scanner` (las filas de evidencia podían superar el límite de token de 64 KiB) y propaga errores de lectura/apertura/cierre en lugar de atestiguar una historia parcialmente leída.
- **Diff unificado más rápido y fail-closed (`scripts/lib/worker-executor.js`)**: `computeLineDiff` recorta prefijo/sufijo comunes antes del DP (preservando el alineamiento cuando hay líneas repetidas) y se elimina el helper muerto `splitLines`; `generateUnifiedDiff` solo lee el contenido de archivos cuyo sha cambió y aborta la captura ante un fallo de lectura en lugar de fabricar un borrado.
- **Transporte asíncrono bajo guards (`scripts/lib/host-contract/index.js`)**: `invokeTransportAsync` mantiene la work anidada (thenables en `value`) dentro de los guards de deadline/abort, también cuando se asientan tras una cancelación.
- **Limpieza de eventos retirados (`scripts/configure/install-engine.js`)**: `mergeHooksDoc` filtra comandos ospec-hooks también de eventos que el manifiesto generado ya no emite, y elimina las claves vacías.
- **Backup preservado en rollback fallido (`scripts/configure/install-target.js`)**: `syncEntriesTransactional` conserva el snapshot de recuperación cuando la restauración falla, reportando su ruta en el error.
- **Detección de host explícita (`scripts/hooks/ospec-hooks-launch.js`)**: un `OSPEC_TARGET` explícito gana sobre marcadores heredados del terminal/plugin (VSCODE_PID/CWD ya no fuerzan Cursor), y la ausencia de target ya no implica Claude por defecto en la presencia de marcadores Cursor.

**Verificación directa**: `node scripts/check.js` (3119 tests pasando, 0 fallos y 0 omitidos)

## [2.60.4] - 2026-09-04

### Fixed
- **Falso verde sintáctico en `.js` ESM (`staged-validator.js`)**: cuando `vm.Script` falla únicamente por modo ESM (`import`/`export`) en un `.js` staged, el contenido completo se valida con `node --check` sobre un temporal `.mjs` (reutilizando `checkMjsSyntax`, con cleanup en `finally` y type `js-esm-syntax`). Antes, un `.js` con `import` válido más un error sintáctico real (p. ej. `const broken = ;`) pasaba la validación porque el `continue` incondicional interpretaba el error de modo ESM como archivo válido.
- **Rechazo de ESM en `.cjs` (`staged-validator.js`)**: `.cjs` pierde la exención de modo ESM; `import`/`export` en un `.cjs` staged ahora se reporta como error de sintaxis (`js-syntax`), según su semántica CommonJS explícita.
- **Regresiones**: 2 tests unitarios (`.js` ESM roto con verificación de invocación real de `node --check`; `.cjs` con `import` que falla sin invocar el fallback) y 2 tests de integración end-to-end (exit 1 con "Error de sintaxis en archivos staged"; exit 0 para ESM válido).

### Archived
- Cambio archivado en `openspec/changes/archive/2026-09-04-fix-precommit-js-esm-syntax-green/`.

**Verificación directa**: `npm test` (3091 tests, 3089 pasando, 0 fallos, 2 omitidos)

## [2.60.3] - 2026-09-04

### Fixed
- **Invalidación de targets ante libs de runtime distribuidas (`staged-validator.js`)**: `findAffectedTargets` ahora trata cualquier módulo de producción bajo `scripts/lib/**` (excluyendo `*.test.js` y `scripts/lib/test-support/**`) como fuente compartida distribuida, retornando `ALL_TARGETS`. Esto cierra el hueco donde módulos empaquetados por `gatherRuntimeScripts()` y sus dependencias transitivas de `require()` (p. ej. `review-dimensions.js`, `federation-marker.js`, `review-gate-state.js`, `review-lineage.js`) producían cero regeneraciones de target en el fast pre-commit.
- **Validación sintáctica real de `.mjs` (`staged-validator.js`)**: los blobs staged `.mjs` se materializan en un archivo temporal y se validan con `node --check` (parseo ESM nativo según extensión), en lugar de saltarse silenciosamente, cumpliendo el contrato de la spec que promete validar `.js`, `.mjs`, `.cjs` y `.json`. Fail-closed ante fallo del spawn.
- **Spec actualizada (`openspec/specs/git-precommit-hook/spec.md`)**: la frontera de invalidación documenta `scripts/lib/**` de producción y los escenarios de regresión correspondientes.

**Verificación directa**: `node scripts/check.js` (3086 tests pasando, 0 fallos y 4 omitidos)

## [2.60.2] - 2026-09-04

### Fixed
- **Invalidación exhaustiva de targets y política fail-closed en pre-commit (`precommit-invalidation-and-failclosed`)**:
  - **Invalidación exhaustiva con fallback a `ALL_TARGETS` (`staged-validator.js`)**: ampliación de `findAffectedTargets` para cubrir todas las entradas canónicas del generador (`agents/**`, `commands/**`, `rules/**`, `skills/**`, `hooks/**`, `schemas/kernel/**`, `.mcp.json`, `.claude-plugin/plugin.json`, `models.yaml`), módulos auxiliares (`frontmatter.js`, `model-resolver.js`, `target-transform.js`, `target-profiles/**`) y hooks de runtime (`scripts/hooks/**`), garantizando que cualquier cambio en la especificación o generación de agentes y flujos regenere y valide los 7 targets (`claude`, `vscode`, `github-copilot`, `opencode`, `codex`, `cursor`, `antigravity`) (ADR-005).
  - **Política fail-closed estricta en Git index (`staged-validator.js`)**: `getStagedFiles` y `getStagedContent` lanzan `Error` descriptivo ante fallos de Git (`git diff`, `git show`, errores de proceso o `maxBuffer`), impidiendo la degradación silenciosa a listas vacías o valores nulos (ADR-006).
  - **Escaneo de secretos fail-closed (`pre-commit-hook.js`)**: bloqueo inmediato con código de salida `1` y banner diagnóstico ante cualquier fallo al leer o inspeccionar blobs staged en AgentShield, manteniendo las vías de bypass de emergencia autorizadas (`DISABLE_OSPEC_PRECOMMIT`, `DISABLE_AGENT_SHIELD`, `--no-verify`).
  - **Robustez en entorno de ejecución (`RUN-001` a `RUN-004`)**:
    - Compatibilidad ESM en validación sintáctica: exclusión de `.mjs` y tolerancia a declaraciones de módulo ESM en `.js` evaluados bajo CommonJS.
    - Pre-filtrado por tamaño con `git cat-file -s` para omitir blobs >= 1 MB antes de invocar `git show`, evitando desbordamientos de `maxBuffer`.
    - Detección y omisión segura de submódulos Git en el índice (`commit, not a blob`).
    - Desactivación de escape octal en rutas con `-c core.quotepath=false` en `git diff`.
  - **Pruebas de integración Git en repositorios efímeros**: cobertura completa en `staged-validator.integration.test.js` para invalidación canónica y comportamiento fail-closed ante índices o blobs corruptos.
  - **Especificaciones y ADRs**: Requisitos delta `REQ-git-precommit-hook-001`, `REQ-git-precommit-hook-003` y `REQ-agent-shield-security-001`; ADRs `adr-20260904-005` y `adr-20260904-006`.

### Archived
- Cambio archivado en `openspec/changes/archive/2026-09-04-precommit-invalidation-and-failclosed/`.

## [2.60.1] - 2026-09-04

### Fixed
- **Remediación del pre-commit diferencial y lectura desde Git index (`fast-precommit-remediation`)**:
  - **Lectura estricta desde Git index (`staged-validator.js`, `pre-commit-hook.js`)**: sustitución de lecturas directas del working tree (`fs.readFileSync`) por lectura de blobs en el índice (`git show :<path>`) con normalización POSIX y manejo seguro de buffers (ADR-001). Garantiza que tanto la validación sintáctica como el escaneo de secretos de AgentShield evalúen exactamente el contenido staged, previniendo bypasses por staging parcial o desincronización con el árbol de trabajo.
  - **Invalidación conservadora de targets con fallback a `ALL_TARGETS`**: resolución exhaustiva en `findAffectedTargets` para generadores compartidos (`scripts/configure/cli.js`, `install-engine.js`, `install-target.js`, `validate-phase.js`), perfiles de target (`scripts/lib/target-profiles/*.js`), transformaciones (`target-transform.js`) y catálogo de modelos (`models.yaml`), evitando ejecuciones vacías ante modificaciones de infraestructura común (ADR-002).
  - **Fallback a suite de pruebas completa de Node**: ejecución integral de tests ante cambios en módulos compartidos de infraestructura (`scripts/lib/` o `scripts/check.js`) en `findAffectedTests`, asegurando cobertura ante modificaciones de dependencias compartidas (ADR-003).
  - **Pruebas de integración con repositorios Git efímeros**: nueva suite de pruebas de integración (`staged-validator.integration.test.js`) que valida sobre repositorios reales temporales (`git init`) escenarios de staging parcial: sintaxis inválida staged con working tree limpio, sintaxis válida staged con working tree roto, y secretos staged con working tree limpio (ADR-004).
  - **Optimización de I/O en validación de sintaxis (`EFF-001`)**: filtrado previo por extensiones sintácticas (`.js`, `.mjs`, `.cjs`, `.json`) antes de consultar blobs en Git index, eliminando llamadas innecesarias a `git show` sobre archivos de documentación o configuración.
  - **Especificaciones y ADRs**: Requisitos delta `REQ-git-precommit-hook-001`, `REQ-git-precommit-hook-002`, `REQ-git-precommit-hook-003` y `REQ-agent-shield-security-001`; ADRs `adr-20260904-001` a `adr-20260904-004`.

### Archived
- Cambio archivado en `openspec/changes/archive/2026-09-04-fast-precommit-remediation/`.

## [2.60.0] - 2026-09-04

### Added
- **Optimización diferencial del hook pre-commit y defensa en profundidad (`fast-precommit-hook`)**:
  - **Validación diferencial dirigida (`staged-validator.js`)**: nuevo motor de análisis de archivos staged que realiza comprobaciones sintácticas en memoria (<1 ms con `node:vm.Script` y `JSON.parse`), resuelve el grafo de tests afectados y ejecuta únicamente las pruebas y builds impactados.
  - **Soporte `--staged` en `check.js`**: permite al hook pre-commit validar el espacio de trabajo de manera incremental, acelerando el tiempo de commit de ~63 s a <1 s (hasta 85x-230x de mejora en latency), mientras `npm test` y CI conservan la matriz completa.
  - **Defensa en profundidad con AgentShield en pre-commit**: escaneo preventivo automático de archivos y contenidos staged antes de confirmar el commit, bloqueando archivos sensibles (`.env*`, claves SSH, `.npmrc`) y tokens de credenciales (`sk-...`, `AIzaSy...`, AWS, JWT, contraseñas genéricas).
  - **Preservación estricta de robustez y compatibilidad**: mantiene intacta la verificación de Strict TDD, banners informativos `===` con diagnóstico detallado y todas las vías de bypass (`DISABLE_OSPEC_PRECOMMIT`, `DISABLE_AGENT_SHIELD`, `OSPEC_PRECOMMIT_FULL`, `git commit --no-verify`).
  - **Verificación directa**: `node scripts/check.js` (3045 tests pasando, 0 fallos y 4 omitidos).

## [2.59.0] - 2026-09-04

### Added
- **Adaptador de telemetría de tokens Claude CX0 (`claude-cx0-telemetry-adapter`)**:
  - **Extracción de uso observada desde transcripciones**: extracción de contadores de tokens (`input_tokens`, `output_tokens`, `cached_input_tokens`) desde transcripciones JSONL para alimentar la lane CX0 (`ospec-context-measurement/v1`) con métricas `host-observed` y derivadas (`runtime-derived`).
  - **Normalización de contadores Anthropic**: soporte para suma del par `cache_read_input_tokens` y `cache_creation_input_tokens` al triple canónico.
  - **Lectura acotada de cola (Tail Read Window)**: lectura de cola de 64 KB de un solo salto posicionado sin cargar transcripciones completas en memoria (ADR-009).
  - **Precedencia de detección de host**: resolución de la dimensión host a `claude` bajo marcadores y firmas de sesión (ADR-010).
  - **Enrutamiento de SubagentStop a Node**: enrutamiento del subcomando `subagent-stop` hacia Node.js en hosts Claude Code para asegurar la ejecución del extractor.
  - **Especificaciones y ADRs**: Requisitos `REQ-context-measurement-007`, `REQ-context-measurement-008`, `REQ-hooks-018` y `REQ-hooks-019`; ADRs `docs/adr/adr-20260903-009` y `docs/adr/adr-20260903-010`.

### Fixed
- **Interoperabilidad WSL y modelos OpenCode (`wsl-claude-interop-guard`)**:
  - **Guard de binario WSL interop**: detección y descarte fail-soft de ejecutables Windows bajo `/mnt/<letra>/` invocados desde WSL/Linux, degradando a generación sin validador externo para evitar fallos de rutas POSIX.
  - **Compatibilidad multiplataforma de tests**: aislamiento de `LOCALAPPDATA` y simulación de plataforma en pruebas de validadores y chequeo `stat.isFile()` en lecturas de transcripción para evitar fallos en Windows nativo.
  - **Alineación de modelos OpenCode**: actualización del modelo del tier light y default en `models.yaml` y pruebas unitarias a `zai-coding-plan/glm-5.3-flash`.

### Archived
- Cambios archivados en `openspec/changes/archive/2026-09-03-claude-cx0-telemetry-adapter/` y `openspec/changes/archive/2026-09-04-wsl-claude-interop-guard/`.

## [2.58.0] - 2026-09-03

### Added
- **Deltas de complejidad y arquitectura K6d (`k6d-complexity-architecture-delta`)**:
  - **Nueva capability `complexity-architecture-delta`**: informes de delta estructural reproducibles, Candidate-bound y exclusivamente advisory, con orden canónico locale-independent en dimensiones y señales.
  - **Contratos v1 cerrados y aditivos**: schemas `schemas/kernel/complexity-architecture-delta/v1.schema.json` y `schemas/kernel/architecture-alternative/v1.schema.json`, content-addressed (`report_id`, `alternative_id`), con corpus de fixtures válidos e inválidos incluido binding divergente de Candidate.
  - **Señales advisory sin autoridad**: enum cerrado `authority:["advisory"]`, guards de autoridad en capa separada (`rejectAuthorityMisuse` fail-closed), sin consumo de telemetría CX0 ni concesión de autoridad a K7/K8/K9.
  - **Compatibilidad K1 y manifest**: entradas aditivas en `contract-claims.json`, `manifest.json` y `k1-compat.js`; límites roadmap verificados en `roadmap-boundary.test.js`.
- **ADRs `docs/adr/adr-20260903-006` a `008`**: frontera de inventario estructural canónico, familias de contrato aditivas y frontera advisory-only de K6d.

### Fixed
- **K6D-V001**: orden canónico de registros independiente de `localeCompare` (UTF-16 code-unit) en `analyzer.js` e `integrity.js`, garantizando bytes/identidad de report reproducibles entre locales.
- **K6D-V002**: corpus de fixtures negativos completado (report/candidate ids ausentes, malformados y binding divergente).
- **K6D-RR-001 (gate de calidad)**: eliminado `localeCompare` residual en el orden de `signals` de `advisory.js`, con test anti-locale que ejercita ≥2 alternativas `new-abstraction`.

### Archived
- Change archivado en `openspec/changes/archive/2026-09-03-k6d-complexity-architecture-delta/`; verify PASS (lineage gen-2 cerrada) y quality-review gate aprobado con 6 hallazgos advisory como follow-ups.

## [2.57.0] - 2026-09-03

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.58.0].

### Changed
- **Quality Review Gate (`quality-review-gate`)**: el gate post-verify live pasa de 4R (`risk|reliability|resilience|readability` + `review-change` obligatorio) a cuatro dominios (`trust|runtime|evolution|efficiency`).
  - Identidad canónica v2: `quality-review-gate` en rutas live (`bugfix`/`refactor`/`standard`); `4r-review-gate` solo para linajes schema-v1 e historial archivado; ambas claves en estado mutable fallan cerrado.
  - Routing determinista primero: high-risk selecciona los cuatro dominios y omite el router; `review-change` solo con residuo por capability no atribuida; `normal-signal-overflow` eliminado.
  - Linaje dual-schema: v1 conserva ejecutores 4R; v2 usa especialistas de calidad; `review-correction` valida dueños según schema, nunca mezclados.
  - Cursor emite `readonly: true` en especialistas de calidad y, si existen, en los cuatro agentes 4R de compatibilidad.
  - KPIs CX0 sidecar (`quality-review-kpis/v1`) sin persistencia paralela ni autoridad de routing.
  - Specs actualizadas en `agents`, `skills`, `routing`, `generator`, `hooks`, `orchestrator-evals` y `context-measurement`; ADRs `docs/adr/adr-20260903-001` a `005`.
  - Verify PASS WITH WARNINGS; hallazgos CRITICAL del gate resueltos; WARNING de KPI tokens ausentes queda como follow-up.
  - Archivado en `openspec/changes/archive/2026-09-03-quality-review-gate/`.

## [2.56.8] - 2026-09-02

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.58.0].

### Added
- **Telemetría CX0 coverage-aware (`cx0-context-measurement`)**:
  - **Carril JSONL separado de O1**: registros `ospec-context-measurement/v1` en `.ospec/session/{change}/context-measurements.jsonl` con métricas available/unavailable, fuente, cobertura y `reason_code`; sin payloads y sin autoridad sobre routing, gates ni Candidate.
  - **Contrato y reporting advisory**: schema cerrado, fixtures válidas/inválidas, hipótesis machine-readable, P50/P90 nearest-rank y comparación `supported`/`contradicted`/`insufficient-evidence` desconectada del scoring.
  - **Emisión fail-safe en SubagentStop**: append CX0 posterior a phase-cost; fallos de escritura no alteran stdout ni la continuación del hook.
  - **Specs y ADRs**: dominio nuevo `openspec/specs/context-measurement/spec.md`; `REQ-hooks-017` y `REQ-orchestrator-evals-007`; ADRs `docs/adr/adr-20260902-004`, `005` y `006`.
  - Verify PASS (12/12), 4R aprobado (0 BLOCKER/CRITICAL; 6 WARNING y 1 SUGGESTION advisory aceptados); archivado en `openspec/changes/archive/2026-09-02-cx0-context-measurement/`.

## [2.56.7] - 2026-09-02

### Fixed
- **Persistencia y recuperación content-addressed de Candidate en el linaje de verificación (`verify-lineage-candidate-persistence`)**:
  - **Almacenamiento CAS change-local para Candidate/v2**: Implementada la persistencia inmutable en `scripts/lib/verify-lineage-candidate-store.js` mediante publicación atómica no-clobber a nivel de raíz del cambio (`.verify-lineage-candidate-<digest>.json`) con mitigación estricta contra TOCTOU y enlaces simbólicos.
  - **Rehidratación y doble validación entre procesos**: Actualizado `scripts/lib/verify-lineage.js` para que `prepareRemediation` y `recordRemediationAttempt` rehidraten el material del Candidate referenciado y recalculen el digest de bytes y el `candidate_id` canónico, bloqueando de forma fail-closed ante cualquier material ausente o alterado sin requerir preimágenes en memoria (`REQ-verify-lineage-010`, `REQ-verify-lineage-011`, `REQ-verify-lineage-012`).
  - **Continuidad de remediación en linajes de verificación**: Habilitada la reanudación segura de remediaciones tras serializar y recargar `state.yaml`, desbloqueando los linajes de remediación pendientes en cambios paralelos como `cx0-context-measurement` y `k6d-complexity-architecture-delta`.
  - **Especificaciones y ADRs normativos**: Incorporados en `openspec/specs/verify-lineage/spec.md` los requisitos `REQ-verify-lineage-010`, `REQ-verify-lineage-011` y `REQ-verify-lineage-012`; promovidos los ADRs `docs/adr/adr-20260902-001`, `002` y `003`.
  - Verify PASS (14/14 tareas), suite de linaje y almacenamiento al 100% (25/25 tests), Gate 4R aprobado (0 hallazgos bloqueantes); archivado transaccional en `openspec/changes/archive/2026-09-02-verify-lineage-candidate-persistence/`.

## [2.56.6] - 2026-09-01

### Fixed
- **Restauración íntegra del contrato K6c (`adversarial-challenges`)**: Recuperadas en `openspec/specs/adversarial-challenges/spec.md` todas las garantías normativas y escenarios de `REQ-adversarial-challenges-003` y `REQ-adversarial-challenges-004`, conservando la prohibición de `context.runWorkspaceTests`; reforzado `scripts/manifest-sync.test.js` con un inventario de 13 escenarios y cláusulas críticas que detecta reducciones semánticas aunque permanezcan los Requirement IDs.
- **Verificación directa**: `node scripts/check.js` (2915 tests pasando, 0 fallos y 1 omitido).

## [2.56.5] - 2026-08-31

### Fixed
- **Integridad de especificaciones y confinamiento estricto del runner sandboxed en K6c (`k6c-spec-integrity-and-runner-seam-remediation`)**:
  - **Restauración canónica de `adversarial-challenges`**: Recuperadas íntegramente las cláusulas de `REQ-adversarial-challenges-003` y `REQ-adversarial-challenges-004` en `openspec/specs/adversarial-challenges/spec.md`, erradicando el token corrupto `undefined` introducido por fallos de split bajo CRLF.
  - **Validación fail-closed de integridad de especificaciones en archive**: Incorporados los códigos de rechazo `corrupted-spec-content` y `dropped-requirement-id` en `scripts/lib/archive-plan.js` y `scripts/lib/archive-transaction.js`. La transacción aborta en preflight ante cualquier token `undefined`, `[object Object]` o supresión de `{#REQ-...}` de `target_before` no declarada explícitamente en `## REMOVED Requirements`.
  - **Confinamiento estricto del runner sin seams en contexto**: Eliminada la lectura de `context.runWorkspaceTests` en la API pública `executeChallengePlan` de `scripts/lib/adversarial-challenges/runner.js`. La suite del candidato se ejecuta estrictamente en un subproceso aislado (`executeSandboxedCommand`) dentro del sandbox efímero, aislando la inyección de test runners para unit tests a parámetros posicionales directos en `runIsolatedMutation` (`REQ-adversarial-challenges-004`).
  - **Tests de invariantes globales e integración adversarial**: Añadidos tests en `scripts/manifest-sync.test.js`, `scripts/lib/archive-plan.test.js`, `scripts/lib/archive-transaction.test.js` y prueba negativa en `scripts/lib/adversarial-challenges/runner.test.js` asegurando que mocks pasados en contexto son estrictamente ignorados.
  - **ADRs y cierre SDD**: Promovidos `docs/adr/adr-20260831-007` y `docs/adr/adr-20260831-008`. Verify PASS (16/16 escenarios), 2912 tests pasando, 4R review aprobado (0 hallazgos bloqueantes); archivado transaccional en `openspec/changes/archive/2026-08-31-k6c-spec-integrity-and-runner-seam-remediation/`.

### Changed
- K6c queda sellado de forma definitiva con integridad canónica normada y confinamiento de ejecución; K6d permanece `next-eligible`.

## [2.56.4] - 2026-08-31

### Fixed
- **Integridad fail-closed y control de presupuesto en K6c (`k6c-budget-execution-failclosed`)**:
  - **Enforcement monotónico de `mutation_budget`**: Propagación estricta de `ChallengeBudgetTracker` y consumo unitario (`consumeMutations(1)`) antes de cada mutación evaluada en `focal-mutation` (`scripts/lib/adversarial-challenges/runner.js`), deteniendo la ejecución inmediatamente con `causal-failure/v1` tipado `CHALLENGE_BUDGET_EXHAUSTED` (dimensión `mutation_budget`, categoría `validation_gap`) ante agotamiento de cuota (`REQ-adversarial-challenges-003`).
  - **Clasificación estricta de errores de infraestructura vs test failures**: Asignación explícita de `failure_class: "spawn_error"` en `child.on("error")` y bloque `catch` de `scripts/lib/worker-sandbox.js`. En `runner.js`, cualquier error de spawn, timeout (`failure_class: "timeout"`), rechazo de sandbox (`sandbox_rejection`) o cancelación (`cancel`) emite `outcome: "error"` (`CHALLENGE_EXECUTION_ERROR` o `CHALLENGE_TIMEOUT`) sin incrementar bajo ninguna circunstancia `defects_detected` ni producir falsos aprobados (`REQ-adversarial-challenges-004`).
  - **Tests adversariales y de regresión**: Batería exhaustiva de tests negativos para `mutation_budget: 1` ($\ge 2$ mutaciones), `mutation_budget: 0`, errores de spawn en procesos hijos y timeouts en `scripts/lib/adversarial-challenges/runner.test.js` y `scripts/lib/worker-sandbox.test.js`.
  - **Especificación y ADRs**: Actualizada la especificación normativa `adversarial-challenges` (`REQ-003`, `REQ-004`) y promovidos los ADRs `docs/adr/adr-20260831-005` y `docs/adr/adr-20260831-006`.
  - Verify PASS 12/12 MUST, 43/43 tests focalizados, 11/11 tareas completadas, 4R review aprobado (0 hallazgos bloqueantes); archivado transaccional en `openspec/changes/archive/2026-08-31-k6c-budget-execution-failclosed/`.

### Changed
- K6c queda cerrado en su totalidad con enforcement real de presupuesto y discriminación estricta de errores de tooling; K6d permanece `next-eligible`.

## [2.56.3] - 2026-08-31

### Fixed
- **Endurecimiento de recuperación en instaladores ante errores transitorios de filesystem (`harden-installer-fs-recovery`)**:
  - **Primitiva centralizada de reintentos**: Implementada `withTransientFsRetries` y `mutateFs` en `scripts/configure/install-engine.js` para reintentar de forma acotada (0-5 intentos, backoff con `sleep` inyectable) exclusivamente ante errores transitorios de filesystem (`EPERM`, `EACCES`, `EBUSY`), fallando de inmediato ante errores permanentes como `ENOENT`.
  - **Rollback resiliente**: Integrada la política de reintentos en cada paso individual de restauración de `createRollbackJournal` y en `createFilesystemTransaction.rollback()` (`restorePath` y `removePathIfPresent` en `scripts/configure/install-codex.js`), garantizando recuperación consistente frente a locks temporales en Windows/POSIX.
  - **Preservación de identidad de target en poda**: Propagadas las opciones de reintento (`retryOptions`) a `pruneStaleFiles` en Antigravity y Cursor, asegurando diagnósticos enriquecidos que identifican explícitamente el instalador afectado ante agotamiento de reintentos.
  - **Migración transversal de targets**: Aplicada la tolerancia transitoria a Antigravity, Cursor, Codex, VS Code, GitHub Copilot, OpenCode y sincronizaciones de repositorio en `install-target.js`.
  - **Especificación y ADRs**: Actualizada la especificación `install` (`REQ-install-016`, `REQ-install-017`, `REQ-install-018`) y promovidos los ADRs `docs/adr/adr-20260831-001` a `003`.
  - Verify PASS 8/8 MUST, 16/16 tareas; archivado en `openspec/changes/archive/2026-08-31-harden-installer-fs-recovery/`.

## [2.56.2] - 2026-08-31

### Fixed
- **Fail-closed K6c (`k6c-failclosed-integrity`)**:
  - El verifier y el projector/replay pasan la `evidenceStrategy` seleccionada (`selectStrategy`) a `validateChallengeResultSet`; un ChallengePlan canónico de otra estrategia (p. ej. verifier `feature` + plan `bug`) falla con `CHALLENGE_INTEGRITY_INVALID` / `GRAPH_DIVERGENCE`.
  - `missing_tests`, `mutations_tested === 0` y revert/mutación sin cambio de bytes emiten `outcome: "error"` (`MISSING_TESTS` / `NO_MUTATION_APPLIED` / `CHALLENGE_NOOP`), nunca `passed` ni `COMPLACENT_TEST_DETECTED`.
  - `createChallengePlan` rechaza estrategia omitida, vacía o desconocida con `TypeError` (sin coerción a `strict-tdd`). El verifier conserva el fallback Strict TDD de REQ-002 cuando no hay estrategia declarada.
  - `challenge-result/v1` deja de duplicar `node_id` en `required`; `validateSchemaDocument` recorre `uniqueItems` de `required` (Draft 2020-12, sin Ajv).
  - Archivos: `scripts/lib/independent-verifier/{index,challenge-evidence}.js`, `scripts/lib/assurance-graph/{projector,index}.js`, `scripts/lib/adversarial-challenges/{integrity,planner,runner}.js`, `scripts/lib/kernel-schema-validator.js`, `schemas/kernel/challenge-result/v1.schema.json`.
  - Ciclo SDD completo (ruta standard, TDD focused, 4R approved). Verify PASS WITH WARNINGS (33/33 MUST; el exit 1 de `npm test` es un after-hook EISDIR preexistente en `scripts/configure/cli.test.js`, no causado por este cambio). 4R: 0 BLOCKER/CRITICAL, 2 WARNING de readability (advisory). Archivado en `openspec/changes/archive/2026-08-31-k6c-failclosed-integrity/`.

### Changed
- K6c permanece `done` con el fail-closed de strategy/missing_tests cerrado; K6d sigue `next-eligible` y no se inicia.
- Specs `adversarial-challenges` (REQ-002, REQ-004), `independent-verification` (REQ-010), `assurance-graph` (REQ-009) y `kernel-contract-schemas` (REQ-029).
- ADRs `docs/adr/adr-20260831-001` a `004`.

## [2.56.1] - 2026-08-31

### Fixed
- **Integridad K6c (`k6c-integrity-remediation`)**:
  - Frontera canónica compartida: schemas, IDs, bindings Candidate/nodo/estrategia/`PolicySnapshot` y cardinalidad exacta en planner, runner, verifier y proyección.
  - Ejecución aislada fail-closed: cada challenge muta y corre sobre un workspace K6a; timeout sticky; tipos sin executor emiten `CHALLENGE_CAPABILITY_UNAVAILABLE` (no `{ pass: true }`).
  - El verifier exige el conjunto exacto de plan/resultados y emite `challenge_verification`; casos missing, duplicate y foreign no habilitan K6d.
  - Assurance Graph proyecta plan/resultados como nodos derivados no autoritativos; el replay produce `graph_id` byte-idéntico.
  - Fixtures `malformed-hash` y pares cross-bound; tests de revert complaciente vs `revert_verified`.
  - Verify PASS 24/24 MUST, 30/30 tareas; 4R approved (3 CRITICAL remediados). Archivado en `openspec/changes/archive/2026-08-30-k6c-integrity-remediation/`.

### Changed
- K6c permanece `done` con la integridad cerrada; K6d queda `next-eligible`.
- Specs `adversarial-challenges` (REQ-002, REQ-004), `independent-verification` (REQ-010), `assurance-graph` (REQ-009) y `kernel-contract-schemas` (REQ-029).
- ADRs `docs/adr/adr-20260830-001` a `003`.

## [2.56.0] - 2026-08-28

### Added
- **Iniciativa K6c — Adversarial Challenges (Policy-Selected)**:
  - **Catálogo de Challenges**: Catálogo tipado y cerrado de 9 tipos (`revert`, `focal-mutation`, `independent-acceptance`, `regression-acceptance`, `compatibility-acceptance`, `test-inspection`, `structural-validation`, `behavior-equivalence`, `rollback`) con objetivos normativos y validación fail-closed (`scripts/lib/adversarial-challenges/catalog.js`).
  - **Planificador determinista proporcional**: Emisión determinista de `ChallengePlan` (`challenge-plan/v1`) con selección proporcional según estrategia de evidencia (`bug`, `refactor`, `migration`, `config-docs`, `feature`, `strict-tdd`) y `PolicySnapshot`, omisiones con razones explícitas y hash SHA-256 (`scripts/lib/adversarial-challenges/planner.js`).
  - **Control de Presupuesto y Fallo Causal**: Tracker monótono de `ChallengeBudget` con límites (`max_challenges`, `mutation_budget`, `timeout_seconds`) y transición inmediata a `causal-failure/v1` con razón `CHALLENGE_BUDGET_EXHAUSTED` y categoría `validation_gap` (`scripts/lib/adversarial-challenges/budget.js`).
  - **Mutaciones Focales y Detección de Complacencia**: Inyección de mutaciones focales de operadores acotadas estrictamente a líneas modificadas en el candidato congelado, reversión de patches, e inspección de tests complacientes (`COMPLACENT_TEST_DETECTED`) y aserciones tautológicas (`TAUTOLOGICAL_TEST_DETECTED`) (`scripts/lib/adversarial-challenges/mutator.js`, `runner.js`).
  - **Nuevos Esquemas Kernel**: `challenge-plan/v1.schema.json` y `challenge-result/v1.schema.json` (JSON Schema 2020-12) con fixtures canónicas válidas e inválidas, registrados en `manifest.json` y `contract-claims.json`.
  - **Integración con Verifier Independiente**: `verifyCandidate` evalúa `challengePlan` y `challengeResults` como evidencia complementaria de calidad técnica, aplicando fail-closed ante fallos o agotamiento de presupuesto, sin conceder en ningún caso autoridad de entrega o delivery (`REQ-harness-authority-canon-012`, `rejectDeliveryAuthorityMisuse`).

### Changed
- K6c pasa a `done`; K6d queda `next-eligible`.
- Specs `adversarial-challenges` (nueva capacidad), `independent-verification` (REQ-010), `kernel-contract-schemas` (REQ-001, REQ-029) y `harness-authority-canon` (REQ-011, REQ-012).
- ADRs `docs/adr/adr-20260828-019` a `022`.
- Ciclo SDD completo `k6c-policy-selected-challenges` (verify PASS 29/29 escenarios; 4R approved; archivado en `openspec/changes/archive/2026-08-28-k6c-policy-selected-challenges/`).

## [2.55.0] - 2026-08-28

### Added
- **Persistencia durable de `runner-receipt/v1` entre procesos**:
  - Colección CAS aditiva `runner_receipts` en la raíz del registro de Authority Store, distinta de `authority.receipts` (OperationReceipt).
  - Tras restart: rehidratación, recomputación de `receipt_id` y reemisión de un canal opaco **nuevo** (el WeakMap no se serializa).
  - Bags con forma de array fallan cerrados (`receipt-kind-mismatch` / `INVALID_RUNNER_RECEIPT`); no emiten canal de confianza ni retaguean en silencio.
- **Binding de `assessment.role` en replay**: `normalizeRole(assessment.role)` debe coincidir con el del RunnerReceipt; mismatch → `GRAPH_DIVERGENCE` aunque `assessment_id` se recalcule.

### Changed
- K6b pasa a `done`; K6c queda `next-eligible`.
- Specs `assurance-graph` (REQ-006), `independent-verification` (REQ-009) y `authority-store` (REQ-018).
- ADRs `docs/adr/adr-20260828-015` a `018`.
- Ciclo SDD `k6b-durable-replay-receipt-authority` (verify PASS WITH WARNINGS; 4R approved tras remediación del CRITICAL de type-confusion). Archivado en `openspec/changes/archive/2026-08-28-k6b-durable-replay-receipt-authority/`.

## [2.54.0] - 2026-08-28

### Security
- **Autoridad y binding exacto de RunnerReceipt (`runner-receipt/v1`)**:
  - Nuevo contrato kernel `ospec://schemas/kernel/runner-receipt/v1` con `receipt_id` content-addressed y `evidence_id` obligatorio.
  - `verifyCandidate` rechaza DTOs caller-owned `runner_receipts`/`receipts` (`UNTRUSTED_RUNNER_RECEIPT`) y solo consume un canal opaco `runnerReceiptChannel` emitido por el runtime.
  - Se elimina matching por posición/nodo y fallback de role a `node.kind`; Candidate, Evidence y nodo deben coincidir exactamente (`INVALID_RUNNER_RECEIPT` / `RUNNER_RECEIPT_BINDING_MISMATCH`).
  - `outcome: failed` con tokens satisfechos falla con `INVALID_RUNNER_RECEIPT`.
- **Cronología y replay fail-closed completos**:
  - Strategies temporales exigen `run_id` único no vacío, ordinales estrictos y `previous_evidence_id` en cada transición posterior a la raíz.
  - Replay exige bytes o `observation_blob_id` content-addressed resoluble, más el canal de receipts; sin material de observación retorna `GRAPH_DIVERGENCE`.

### Changed
- K6b permanece `revise` pendiente de terminal review objetivo; K6c sigue `blocked-by-K6b-terminal-review`.
- Dominios `independent-verification`, `assurance-graph` y `kernel-contract-schemas` enrolados en el baseline (skip) y reconciliados contra `a476b9a`.
- ADR `docs/adr/adr-20260828-014-runner-receipt-authority-binding.md`. Specs `independent-verification`, `assurance-graph` y `kernel-contract-schemas`.
- Remediación directa post-v2.53.1, documentada con `sdd-baseline` (skip) y `sdd-reconcile`. Verificación: focused K6b 115 pass; `npm test` PASS. Archivado en `openspec/changes/archive/2026-08-28-k6b-receipt-binding-and-replay-finalization/`.

## [2.53.1] - 2026-08-28

### Security
- **Segregación física de `rawEvidence` y rechazo explícito de metadatos de caller (`UNTRUSTED_CALLER_METADATA`)**:
  - `normalizeEvidence` rechaza de forma fail-closed (`UNTRUSTED_CALLER_METADATA`) cualquier observación `rawEvidence` que contenga propiedades semánticas (`role`, `obligation_ids`, `obligation_id`, `evidence_requirements_satisfied`).
  - Las observaciones físicas admiten estrictamente: `bytes` / `rawBytes`, `provenance`, `origin`, `node_id`, `execution_sequence`.
  - Se eliminan atributos semánticos del payload devuelto por `normalizeEvidence`.

### Changed
- **Derivación autoritativa desde Runner Receipts y eliminación de copia ciega**:
  - `verifyCandidate` resuelve `role` y `obligation_ids` consultando el Execution Graph y runner receipts (`node.role`, `node.kind`, `receipt.role`, `graphObligations.implemented_by`).
  - `evidence_requirements_satisfied` se deriva exclusivamente de los tokens atestiguados en `runner_receipts` o `receipts` del harness; se erradica por completo la copia automática de `node.required_evidence`.
  - Ausencia de receipts para una obligación MUST produce `UNFULFILLED_MUST` sin generar afirmaciones espurias.
- **Validación cronológica causal obligatoria por `execution_sequence`**:
  - `assertRoleOrder` exige la presencia de `execution_sequence` (`run_id`, `ordinal` monotónico creciente y `previous_evidence_id`) en estrategias temporales (`strict-tdd`, `bug`, `refactor`).
  - Se prohíbe explícitamente el fallback al orden posicional del array JSON.
  - Verificación causal estricta: `red.ordinal < green.ordinal` (y enlace `previous_evidence_id`) en TDD, `red < patch < green` en `bug`, y `before < after` en `refactor`. Violaciones emiten `STRATEGY_SEQUENCE_VIOLATION`.
- **Replay criptográficamente íntegro de Evidence en Assurance Graph**:
  - `validateReplayRecords` recomputa `digestRawBytes` y `computeEvidenceId(record, bytes)` validando igualdad exacta contra `record.digest` y `record.evidence_id`.
  - Revalidación obligatoria de procedencia mediante `evaluateProvenanceSufficiency(record, { requireRuntime: true })`, fallando con `GRAPH_DIVERGENCE` ante adulteración de digest, id o insuficiencia de provenance.
  - ADRs `docs/adr/adr-20260828-010` a `013`. Specs `independent-verification` y `assurance-graph`.
  - Cierre declarado originalmente para B1, B2, B3 y H1. El review terminal post-release reabrió receipt authority/binding, causalidad completa y replay sin material; ver errata del verify report. Archivado en `openspec/changes/archive/2026-08-28-k6b-trusted-evidence-replay-closure/`.

## [2.53.0] - 2026-08-28

### Added
- **Publicación canónica de `assessment/v2` (`ospec://schemas/kernel/assessment/v2`)**:
  - `evidence_requirements_satisfied` obligatorio con `minItems: 1` para afirmaciones de satisfacción efectiva.
  - Restauración retrocompatible de `assessment/v1` (`ospec://schemas/kernel/assessment/v1`) al contrato original sin forzar campos rompientes.
  - Registro de familia de esquema v2 en `schemas/kernel/manifest.json`, `contract-claims.json` y checkers de compatibilidad.

### Changed
- **Integridad semántica y frontera de confianza en verificación K6b (`k6b-evidence-binding-and-schema-stability-remediation`)**:
  - Desacoplamiento estricto de `rawEvidence` (observación física: `bytes`, `provenance`, `origin`, `node_id`, `execution_sequence`) respecto a metadatos de confianza (`role`, `obligation_ids`, `evidence_requirements_satisfied`), derivados autoritativamente por el verifier contra el Execution Graph y runner receipts.
  - Matriz de incompatibilidad de roles (`red` ↔ `green`, `characterization-before` ↔ `characterization-after`, `negative` ↔ `acceptance`) en lugar de prohibición universal de aliasing, permitiendo compartición no conflictiva (`integration` + `acceptance`).
  - Validación cronológica causal en refactor (`characterization-before` < `characterization-after`) y TDD (`red` < `green`) basada en `execution_sequence` y `previous_evidence_id`.
  - Recomputación y validación autoritativa de `openspec_input_digest` en `resolveCanonicalInputDigests()`, fallando con `GRAPH_DIVERGENCE` ante cualquier discordancia.
  - Revalidación integral en `replayAssuranceGraph` para `evidence/v2`, `verification/v2` y `assessment/v2` contra adulteraciones o desalineaciones de `candidate_id` y procedencia.
  - Proyección de aristas `satisfies` en el Assurance Graph condicionada a satisfacción no vacía (`evidence_requirements_satisfied.length > 0`).
  - ADRs `docs/adr/adr-20260828-004` a `006`. Specs `kernel-contract-schemas`, `independent-verification` y `assurance-graph`.
  - Cierre definitivo de K6b; K6c queda `next-eligible`. Ciclo SDD completo (ruta standard, verify PASS 93 tests focales, 0 issues, 4R approved). Archivado en `openspec/changes/archive/2026-08-28-k6b-evidence-binding-and-schema-stability-remediation/`.

## [2.52.0] - 2026-08-28

### Changed
- **Integridad semántica K6b (`k6b-semantic-integrity-remediation`)**:
  - Roles de estrategia incompatibles no pueden compartir un `EvidenceId`; el orden temporal RED→GREEN / RED→PATCH→GREEN es fail-closed (`STRATEGY_EVIDENCE_ALIAS`, `STRATEGY_SEQUENCE_VIOLATION`).
  - Cobertura MUST token a token persistida en `assessment/v1` (`evidence_requirements_satisfied`); omisión o subconjunto incompleto falla cerrado.
  - El digest de contrato se comprueba antes de strategy (`BINDING_MISMATCH` sin verdict).
  - Projector, replay y reconcile del Assurance Graph fallan cerrados ante inputs canónicos contradictorios, assessments tampered o payload almacenado incompleto (`GRAPH_DIVERGENCE`).
  - `evidence/v2`, `verification/v2` y K1 v1 permanecen byte-identical. ADRs `docs/adr/adr-20260828-001` a `003`.
  - K6b queda `done`; K6c pasa a `next-eligible`. Verify: 2762 pass, 0 fail; 4R approved (4 WARNING advisory). Archivado en `openspec/changes/archive/2026-08-27-k6b-semantic-integrity-remediation/`.

## [2.51.0] - 2026-08-27

### Added
- **Remediación de integridad K6b (`k6b-verification-integrity-remediation`)**:
  - PASS exige evidencia admisible por cada obligación MUST del Execution Graph; `strategy satisfied ≠ Execution Graph satisfied`.
  - Contrato aditivo `assessment/v1` (`ospec://schemas/kernel/assessment/v1`): binding persistible EvidenceId ↔ role ↔ obligation_id ↔ node_id ↔ policy, sin mutar `evidence/v2` ni K1 v1.
  - Provenance fuerte derivada del canal del harness (`input.collector` / `input.collectors[]`); `collector` en el sobre del worker falla cerrado (`UNTRUSTED_COLLECTOR`). Desacuerdo claim↔canal simétrico; weak+allowlist no escala a clase fuerte.
  - `graph_id` fingerprinta inputs canónicos; proyección fail-closed (`GRAPH_PROJECTION_FAILED` / `GRAPH_DIVERGENCE`); `rejectForbidden` por kind/namespace.
  - ADRs `docs/adr/adr-20260827-007` a `010`. Specs `independent-verification`, `assurance-graph` y `kernel-contract-schemas`.
  - K6b queda `done`; K6c pasa a `next-eligible`. Ciclo SDD completo (ruta standard, high-risk, size:exception, 4R successor approved). Verify: 2754 pass, 0 fail. Archivado en `openspec/changes/archive/2026-08-27-k6b-verification-integrity-remediation/`.

## [2.50.0] - 2026-08-27

### Added
- **Verifier independiente, evidence v2 y Assurance Graph (K6b, `k6b-verifier-evidence-assurance-graph`)**:
  - Verifier fail-closed sobre Candidate congelado (`CandidateId`, no `WorkResultId`); estrategias bug/feature/refactor/migration/config-docs con provenance y fallback Strict TDD sin reescribir `tdd_mode`.
  - Contratos aditivos `evidence/v2` y `verification/v2`; `evidence/v1`, `verification/v1` y pins K1 permanecen byte-identical.
  - Assurance Graph `v1` como proyección content-addressed (no autoridad): invalidación selectiva del closure dependiente; manifest de equivalencia no promocional.
  - ADRs `docs/adr/adr-20260827-004` a `006`. Specs `independent-verification` y `assurance-graph`; deltas en `kernel-contract-schemas` y `harness-authority-canon`.
  - Ciclo SDD completo (ruta standard, high-risk, size:exception, 4R approved). Follow-up 4R: provenance anyOf/negative y casos `satisfies`/`verified-by` del closure. Archivado en `openspec/changes/archive/2026-08-27-k6b-verifier-evidence-assurance-graph/`.

## [2.49.0] - 2026-08-27

### Added
- **Briefing funcional de intención (`orchestrator-intent-briefing`)**:
  - `/sdd-new`, `/sdd-ff` y `/sdd-lite` (y equivalentes en lenguaje natural) presentan un resumen funcional de 2–4 líneas antes de clasificar, tanto si la petición es vaga como si es concreta.
  - Hasta 2 correcciones; después solo se puede confirmar la última síntesis o abortar. Mientras espera no crea `openspec/changes/{name}/`.
  - Al aceptar, persiste `gate: intent-briefing` (`synthesis`, `scope`) en `state.yaml` y después clasifica. Al abortar, cero artefactos y no hay clasificación.
  - `/sdd-continue`, fases posteriores con briefing ya aceptado y el trabajo cosmético del Ambient Gate no reabren el gate.
  - Corpus de evals 7→9 (`specific-request-no-artifact`, `continue-no-rebrief`) y goldens de configure regenerados.
  - K10 sigue pendiente para generalizar `clarify-intent` como receta de grafo. Follow-up 4R: landmarks de aborto independiente y de síntesis fresca.
  - Ciclo SDD completo (ruta standard, size:exception, 4R approved). Verify: 41/41, `npm test` 2677 pass. Archivado en `openspec/changes/archive/2026-08-27-orchestrator-intent-briefing/`.

## [2.48.3] - 2026-08-26

### Fixed
- **Cierre de invariantes K4b (`k4b-mode-only-and-baseline-projection`)**:
  - **Mode-only fail-closed**: un diff solo-modo sobre un path ausente aborta con `MALFORMED_UNIFIED_DIFF`; si el `old mode` no coincide con el de la base autorizada (default `100644`) aborta con `INVALID_FILE_MODE`. No se congela Candidate ni se materializan archivos fantasma.
  - **Baseline graph-bound**: el orchestrator ya no rellena `baseline.executionGraph` con el Graph shadow. Una baseline no canónica y sin artefactos propios produce `INVALID_COMPARISON_PROJECTION` en telemetría; la orquestación sigue `ok: true` (REQ-006). El E2E usa una proyección canónica de siete dimensiones.
  - Ciclo SDD completo (ruta bugfix, 4R approved, 0 hallazgos). Verify: 49/49 focales y `npm test` en verde. Archivado en `openspec/changes/archive/2026-08-26-k4b-mode-only-and-baseline-projection/`.

## [2.48.2] - 2026-08-26

### Fixed
- **Invariantes de integración K4b (`k4b-integration-invariants-remediation`)**:
  - **Patches malformados fail-closed**: un `WorkResult.patch` no vacío que no parsea, create/delete solo-cabecera o `@@` inválido aborta con `MALFORMED_UNIFIED_DIFF` y no congela Candidate; los diffs solo-modo siguen siendo válidos.
  - **Cápsula mínima Option A**: `WorkOrder` v2 exige `capsule_inputs` concretos; K4a los emite (inventario opcional ligado a `source_snapshot_id`); K6a materializa `EffectiveShadowBase ∩ capsule_inputs`, no el árbol derivado completo.
  - **Conflictos DAG**: `detectPredecessorContextConflicts` solo rechaza predecesores incomparables; el refinamiento secuencial sobre el mismo contexto lo valida el apply estricto.
  - **Store 1:N**: `repair-shadow-execution/v1` se indexa por fingerprint interno; un Candidate admite varias ejecuciones; `CandidateId` queda como índice secundario, no como quinta identidad.
  - **Comparador canónico**: la proyección del ExecutionGraph entrega las siete dimensiones con `steps = node_id` topológico.
  - Ciclo SDD completo (ruta standard, high-risk, 4R approved). Verify: 2667 pass, 0 fail. Archivado en `openspec/changes/archive/2026-08-26-k4b-integration-invariants-remediation/`.

## [2.48.1] - 2026-08-26

### Fixed
- **Remediación de corrección K4b (`k4b-correctness-remediation`)**:
  - **Despacho exclusivo vía K6a**: `orchestrateRepairShadow` llama `executeWorkOrder({ workOrder, workspace, ... })` con firma de objeto; `executorFn` queda fuera de la API productiva; `executorOptionsByNode` solo admite `commands`, `command`, `args`, `signal` y `declaredTargets`.
  - **Propagación material de dependencias**: N2 consume el árbol integrado de N1 mediante `EffectiveShadowBase` derivada y workspace fresco por nodo; el freeze de Candidate sigue anclado al `SourceSnapshot` original.
  - **Integrador fail-closed**: hunks validan contexto, borrado, counts y solapes; containment usa `WorkOrder.allowed_paths` del productor; los cambios de mode entran en Candidate v2.
  - **Comparador de siete dimensiones**: steps, dependencies, diffs, inventory, obligations, invariants y execution metrics se evalúan siempre; vacíos no se omiten; métricas estables frente al reloj.
  - **Registro auditable `repair-shadow-execution/v1`**: persistencia obligatoria sobre `filesystem-store` con bindings Candidate ↔ Graph ↔ PolicySnapshot; sin store no hay promoción.
  - **E2E real K4a → K4b → K6a → K3**: N1 añade `multiply()` y N2 lo importa y ejecuta (`multiply_ok=6`) con WorkerTransport y WorkerIsolation controlados.
  - **Cierre de iniciativa**: K4b pasa a `done`; K6b queda `next-eligible`. Archivado en `openspec/changes/archive/2026-08-25-k4b-correctness-remediation/`.

## [2.48.0] - 2026-08-25

### Added
- **Orquestación de Repair Shadow K4b (`k4b-repair-shadow-execution`)**:
  - **Orquestador Repair Shadow (`scripts/lib/repair-shadow/orchestrator.js`)**: Consumo del `ExecutionGraph` compilado por K4a (`compileExecutionGraph`), validación de vinculación con `SourceSnapshot` y despacho determinista de `WorkOrder` v2 en orden topológico.
  - **Despacho Exclusivo y Workspaces Efímeros vía K6a**: Ejecución aislada nodo a nodo mediante `createWorkspace`, `materializeSourceSnapshot`, `executeWorkOrder`, `captureWorkResult` y `disposeWorkspace`, exigiendo `isolationReported: "enforced"` sin fallbacks locales no confinados.
  - **Integración Determinista de Parches y Freeze de Candidate v2 (`patch-integrator.js`)**: Aplicación de unified diffs sobre la base autorizada con contención estricta de `allowed_paths`, cálculo del árbol candidato y congelación exclusiva de `CandidateId` mediante `freezeCandidate` de K3.
  - **Cadena Criptográfica de 4 Identidades E2E**: Verificación estricta de proveniencia `SourceSnapshotId` → `WorkOrderId` → `WorkResultId` → `CandidateId` con validación y recomputación fail-closed.
  - **Comparador Shadow Pasivo vs Baseline Fixed (`shadow-comparator.js`)**: Evaluación dimensional (steps, diffs, obligaciones, invariantes, inventario) y telemetría estructurada sin mutar el flujo activo, branches ni defaults de producción.
  - **Frontera Arquitectónica Unidireccional K4b → K6a**: Consumo de primitivas K6a con verificación estática de cero referencias o acoplamiento inverso hacia Repair en K6a.
  - **Especificación y ADRs Normativos**: Publicada capacidad `repair-shadow-orchestration` en `openspec/specs/` y promovidos ADRs 20260825-006 a 20260825-009 en `docs/adr/`.

## [2.47.2] - 2026-08-25

### Fixed
- **Endurecimiento de la frontera de aislamiento K6a (`k6a-isolation-frontier-hardening`)**:
  - Política de sandbox inmutable: el preload congela `{workspaceRoot, allowedPaths}` y `confineChildEnv` reconstruye `OSPEC_SANDBOX_*` y `NODE_OPTIONS` desde ese snapshot, no desde `process.env` vivo.
  - Wrap exhaustivo de APIs mutantes de filesystem en Node 22 (`mkdtemp*`, `chmod*`/`chown*`/`utimes*`/`lutimes*`, fd y `FileHandle`) con fail-closed fuera de `allowed_paths`.
  - WorkerIsolation ligada a la identidad viva del `WorkerTransport` que ejecuta (`port_id` + fingerprint SHA-256); el probe de contención son tres escrituras reales (PASS / BLOCKED / BLOCKED) y `{blocked:true}` vacuo no autoriza `enforced`.
  - Comandos fail-closed salvo `isolationReported=enforced` (REQ-008 alineado al runtime); K4b y jail de OS siguen fuera de alcance.
  - Interceptación de `worker_threads.Worker` en el preload: `execArgv: []` no puede soltar `--require`; `SHARE_ENV` falla cerrado.
  - Escrituras permitidas bajo alias de `tmpdir` (p. ej. `/var` → `/private/var` en macOS) se juzgan por `realpath`, no por `path.relative` de la forma no canónica.
  - Ciclo SDD completo (ruta standard, high-risk, 4R approved, finding `F-a93a0811da865770` resuelto). Verificación: PASS (35/35 MUST). Tras la corrección 4R, `node --test scripts/lib/worker-sandbox.test.js` 20/20.

## [2.47.1] - 2026-08-25

### Fixed
- **Cierre de escapes de proceso en el sandbox K6a**:
  - La confianza en Node se liga al `realpath(process.execPath)` autorizado; ejecutables arbitrarios llamados `node` o `node.exe` se rechazan fail-closed.
  - `spawn`, `spawnSync`, `execFile`, `execFileSync` y `fork` reconstruyen el entorno de cada Node hijo y fuerzan el preload y las variables de contención, aunque el caller pase `env: {}` o intente vaciarlas.
  - Tests adversariales verifican ambos bypasses, variantes sync/async de entorno y `fork`, además de conservar el alias legítimo del runtime.

## [2.47.0] - 2026-08-25

### Added
- **Contrato verificable de `sdd-document` (P1–P7, `harden-sdd-document-contract`)**:
  - **Canonicidad y cobertura en el plan**: Step 5b exige mapa `canonical for` y propuestas de cobertura en update mode antes de editar páginas existentes.
  - **Re-descubrimiento y hechos volátiles**: Update Mode re-escanea el repo actual y re-verifica contadores, umbrales y versiones en cada run; el no-op solo refresca `updatedAt`/`gitHead` en `.last-update.json`.
  - **Checklist medible (Step 6.4) y pase factual (Step 6.5)**: umbrales de densidad, grafo de enlaces, heurística Mermaid y contraste de cifras/identificadores citados; el generador no auto-certifica calidad de contenido.
  - **Metadatos completos (Step 6.6)**: `sections` lista todas las páginas; `filesSkipped` pasa a `{file, reason}[]`.
  - **QA J6 orchestrator-owned**: `route-document.md` §7 registra `gates.content-qa` y detiene el cierre ante hallazgos confirmados (re-dispatch por defecto). Tests L1 de contrato y oráculos L2 in-test; eval golden conductual de J6 queda como deuda documentada.

## [2.46.9] - 2026-08-24

### Fixed
- **Blindaje de Frontera Genérica de Proceso, Restricción de Subprocesos y Contención de Symlinks (K6a / REQ-008)**:
  - **Rechazo Fail-Closed de Binarios No-Node sin Sandbox**: `executeSandboxedCommand` rechaza de forma determinista cualquier comando no-Node (`/bin/sh`, `cmd.exe`, `python`, etc.) cuando no cuenta con sandbox nativo verificado, evitando la ejecución de subprocesos no confinados en el host.
  - **Restricción de `child_process` en Procesos Node Sandboxed**: `worker-sandbox-preload.js` intercepta llamadas de creación de subprocesos (`spawn`, `spawnSync`, `exec`, `execSync`, `execFile`, `execFileSync`), bloqueando intentos de invocar shells o binarios arbitrarios con `EACCES: permission denied by worker sandbox`.
  - **Blindaje Estricto de `assertWriteAllowed` y Symlinks**: Validación con `isOutsideNorm || isOutsideReal`, resolución ascendente de ancestros mediante `realpath` para detectar enlaces simbólicos externos antes de cualquier escritura e intercepción de `fs.symlink` / `promises.symlink` impidiendo la creación de enlaces con destino fuera de la raíz del workspace.
  - **Tests Adversariales E2E Completos**: Verificación física de los 3 vectores de contención (ejecución no-Node fail-closed, bloqueo de escape vía `child_process` a shell y bloqueo de escrituras a través de enlaces simbólicos externos).

## [2.46.8] - 2026-08-24

### Fixed
- **Aislamiento Físico y Acoplamiento Real de WorkerTransport al Sandbox de WorkerIsolation (K6a / REQ-008)**:
  - **Sandbox Interceptor en Tiempo de Ejecución**: Implementado `scripts/lib/worker-sandbox-preload.js` y `scripts/lib/worker-sandbox.js` para interceptar llamadas mutantes de filesystem (`writeFileSync`, `mkdirSync`, `openSync`, `promises.*`, etc.) e impedir físicamente cualquier escritura fuera de `allowed_paths` o de la raíz del workspace, lanzando `EACCES: permission denied by worker sandbox` antes de que el archivo toque el disco del host.
  - **Resolución Canónica con Realpath y Compatibilidad con macOS**: Soportada la resolución canónica de rutas mediante `fs.realpathSync` tanto en el workspace root como en los paths objetivo para compatibilidad total con enlaces simbólicos (`/var` -> `/private/var`) en macOS, Linux y Windows.
  - **Acoplamiento Físico de Transports y Primitivas en el Adapter**: `WorkerTransport` y `WorkerIsolation` en `scripts/lib/host-adapters/claude.js` quedan unificados y gobernados por la misma frontera física de ejecución sandbox (`makeSandboxedWorkerPrimitive`).
  - **Inyección de `sandbox_context` en Invocación de Transporte**: `executeWorkOrder` propaga `workspace_root`, `allowed_paths` y `sandbox_context` en la llamada a `WorkerTransport`.
  - **Separación Canónica de Capabilities y Probe Observado**: `WorkerTransport` y `WorkerIsolation` se evalúan independientemente en capability-proof/v1 sin mutar schemas, exigiendo prueba de contención observada por el host (`allowed_write: "PASS"`, `undeclared_workspace_write: "BLOCKED"`, `external_root_write: "BLOCKED"`).
  - **Tests Adversariales E2E Obligatorios**: Verificación física de que intentos de escritura fuera del workspace (`/tmp/...`) o en rutas no declaradas son prevenidos y los archivos nunca llegan a existir en el filesystem del host.

## [2.46.7] - 2026-08-24

### Fixed
- **Aislamiento Físico Riguroso, Enforzamiento Fail-Closed de Subprocesos y Probes de Contención K6a**:
  - **Eliminación Total de Subprocesos Arbitrarios sin Aislamiento**: `executeWorkOrder` rechaza de forma fail-closed (`reason: "subprocess-requires-enforced-isolation"`) cualquier intento de ejecutar comandos o subprocesos externos si el aislamiento no está demostrado y verificado como `enforced`, incluso en órdenes de trabajo etiquetadas como solo lectura (`verify`, `probe`, `read_only`), cerrando cualquier ruta de escape fuera del workspace en entornos no confinados. Las operaciones internas puras del runtime se evalúan en memoria sin subprocesos y reportan honestamente su estado `unavailable`.
  - **Probe Real de Contención en CapabilityProof**: La promoción a `isolationCapability: "enforced"` requiere la demostración empírica de contención física en el probe (`allowed_write: "PASS"`, `undeclared_workspace_write: "BLOCKED"`, `external_root_write: "BLOCKED"`), rechazando con `reason: "containment-probe-unfulfilled"` cualquier transporte o prueba que carezca de estas garantías de sandbox.
  - **Validación Estricta y Verificación Upfront de CLI en Tests**: Corregido el chequeo de disponibilidad de herramientas externas (`git --version`) antes de la ejecución de pruebas de parches y diffs, garantizando que fallos en la aplicación de diffs (`git apply --check` y `git apply`) lancen aserciones fallidas en lugar de ser silenciados o enmascarados como skips.
  - **Reconciliación Histórica de Versiones de Roadmap y Arquitectura**: Reconciliadas las versiones canónicas de entrega en `docs/architecture/harness-evolution.md` alineándolas con el roadmap operativo (K3 en v2.42.3, K4a en v2.45.7, K5 en v2.45.13 y K6a en v2.46.7).

## [2.46.6] - 2026-08-24

### Fixed
- **Cierre Terminal de Aislamiento de Workers, Contención Estructural de Mutaciones y Formato Git Apply K6a**:
  - **Contención Estricta de Mutaciones por Clasificación Estructural**: Sustituida la comprobación superficial de strings (`operation === "apply"`) por clasificación estructural completa basada en `ownership.mode === "exclusive"`, `effect_class === "workspace_mutation"|"irreversible"`, o verbos mutantes (`apply|mutate|build|generate|install|compile`), protegiendo órdenes canónicas como `apply_implementation` de K4a y forzando rechazo fail-closed (`mutation-requires-enforced-isolation`) en fallbacks sin transporte con aislamiento `enforced` verificado. Eliminado `allowUnsafeFallbackMutation`.
  - **Pre-validación Rigurosa de WorkOrder v2 con Schema y Hash Canónico**: `executeWorkOrder` valida de forma estricta las órdenes contra el esquema JSON Schema Draft 2020-12 `work-order/v2`, verifica la coincidencia exacta entre el `work_order_id` declarado y el recomputado mediante `computeWorkOrderId`, y rechaza sin excepción listas de `allowed_paths` vacías (`missing-allowed-paths`).
  - **Formato de Diff Git Real y Aplicable (`git apply` compliant)**: `generateUnifiedDiff` emite cabeceras Git conformes (`diff --git a/{p} b/{p}\nold mode ...\nnew mode ...`), omitiendo hunks vacíos en cambios de solo modo y produciendo diffs válidos verificados directamente mediante `git apply --check` y `git apply`.
  - **Encapsulación y Transiciones de Estado en Registro Privado**: Reemplazado el setter genérico público `updateWorkspaceStatus` por la primitiva restringida `markWorkspaceInterrupted(workspaceId, reason)`, validando la máquina de estados (`active` -> `interrupted`) y blindando el registro privado frente a mutaciones externas arbitrarias.
  - **Triangulación Zero-Trust y Manejo Conforme de Symlinks en Tests**: Corregido el test zero-trust en `worker-workspace.test.js` calculando hashes SHA-256 por archivo con triangulación positiva y negativa; los tests de symlink reportan `t.skip` en entornos sin privilegios de creación de enlaces.
  - **Suite E2E Adversarial y Verificación Canónica K3 -> K4a -> K6a -> K3**: Pipeline E2E en `scripts/k6a-e2e-worker-isolation.test.js` ejecutando órdenes de trabajo mutantes sobre `WorkerTransport` con `CapabilityProof` válido, verificando la aplicación real de patches con `git apply --check` y `git apply` en repositorio temporal, y validando contención ante intentos de escape fuera de `allowed_paths` y ejecuciones mutantes no aisladas.

## [2.46.5] - 2026-08-24

### Fixed
- **Hardening Integral de Aislamiento de Workers, Zero-Trust Criptográfico y Preservación de Telemetría K6a**:
  - **Zero-Trust Criptográfico en Merkle Tree**: `computeTreeDigest` exige contenido de bytes real para cada archivo en colecciones tipo Array, eliminando la aceptación ciega de hashes declarados sin bytes; `materializeSourceSnapshot` hidrata y valida siempre los bytes candidatos (`candidateFiles`) contra `base_tree_digest` y comprueba que los hashes declarados en `filesSource` coincidan byte a byte.
  - **Transición Autoritativa en el Registro Privado**: Añadida y exportada la primitiva `updateWorkspaceStatus` en `worker-workspace.js`, sincronizando el estado real del registro privado `workspaceRegistry` en recuperaciones e interrupciones (`recoverInterruptedExecution` y handlers de cuota/abort/timeout en `executeWorkOrder` marcan `descriptor.status = "interrupted"`).
  - **Preservación Íntegra de Telemetría en WorkerTransport**: `classifyTransportFailure` en `host-contract/index.js` y `executeWorkOrder` capturan y preservan `exit_code`, `stderr`, `stdout`, `error`, `message` y `reason` ante fallos (`ok: false`) del transporte.
  - **Contención de Subprocesos y Aislamiento en Mutaciones**: Restringida la ejecución de órdenes de trabajo mutantes (`operation: "apply"`) en fallback exclusivamente a transportes con aislamiento verificado `enforced`, garantizando frontera fail-closed ante escrituras no contenidas.
  - **Inspección de Workspace Fail-Closed y Blindaje de Symlinks**: `inspectWorkspace` utiliza `lstatSync` y `checkSymlinkEscape` antes de seguir symlinks, fallando cerrado ante symlinks con escape fuera de la raíz de trabajo, enlaces rotos o archivos ilegibles.
  - **Reconciliación Documental**: Actualizado `docs/architecture/harness-evolution.md` reflejando la entrega y conformidad estricta de las primitivas de aislamiento K6a.

## [2.46.4] - 2026-08-24

### Fixed
- **Remediación de Fronteras Criptográficas, Contratos y Runtime K6a (`k6a-runtime-boundary-remediation`)**:
  - **Vinculación Tripartita Estricta (3-Way Binding)**: `materializeSourceSnapshot` y `executeWorkOrder` exigen igualdad criptográfica entre `workspace.source_snapshot_id`, `workOrder.source_snapshot_id` y `sourceSnapshot.source_snapshot_id`, abortando fail-closed antes de la creación física de archivos o ejecución de comandos si hay discrepancias de procedencia.
  - **Merkle Tree Digest Byte-Exact y Zero-Trust**: `computeTreeDigest` calcula hashes SHA-256 directamente sobre los buffers binarios crudos sin normalización CRLF/LF ni decodificaciones intermedias, asegurando digests Merkle distintos para saltos de línea diferentes y recalculando siempre los bytes reales ante hashes declarados.
  - **Barrera de Asentamiento Asíncrona (Settlement Barrier)**: `invokeTransportAsync` aguarda asíncronamente la finalización de cancelación/terminación del worker (`port.cancel()`, `port.terminate()`, `port.abort()`) antes de retornar o rechazar ante timeout/abort, eliminando condiciones de carrera y escrituras huérfanas.
  - **Cabeceras Git Mode en Diff Unificado**: `generateUnifiedDiff` emite cabeceras de permisos estándar tipo git (`old mode 100644\nnew mode 100755`) tanto para modificaciones de chmod puro como para cambios combinados de permisos y contenido.
  - **Conformidad Estricta de Esquema WorkOrder v2**: Eliminado el campo no estándar `strict_isolation` del payload `work-order/v2` (preservando `additionalProperties: false`), gestionando el aislamiento estricto vía opciones de ejecución (`options.strictIsolation`).
  - **Autoridad Exclusiva del Registry en Inspección y Recuperación**: `inspectWorkspace` y `recoverInterruptedExecution` resuelven la ruta de trabajo exclusivamente desde el `workspaceRegistry` privado, ignorando descriptores no registrados o con rutas suplantadas.
  - **Pipeline Canónico E2E K3 -> K4a -> K6a -> K3**: Reescrita la suite de integración en `scripts/k6a-e2e-worker-isolation.test.js` utilizando compiladores reales de K4a (`compileExecutionGraph`, `compileWorkOrdersV2`) y validadores de ligadura (`validateWorkOrderBinding`).
  - **Especificación OpenSpec**: Añadidos requisitos `REQ-worker-isolation-009` (3-Way Cryptographic Binding and Byte-Exact Merkle Tree Digest) y `REQ-worker-isolation-010` (Transport Capability Binding, Async Settlement Barrier, and Git Mode Diffing) en `openspec/specs/worker-isolation/spec.md`.

## [2.46.3] - 2026-08-24

### Fixed
- **Cierre Integral de Fronteras y Autoridad de Runtime K6a (`k6a-runtime-boundary-closure`)**:
  - **Autoridad Física Estricta de Workspace**: `executeWorkOrder` resuelve `root_path`, `baselineInventory` y metadata exclusivamente desde `workspaceRegistry.get(workspace_id)` (`record.rootPath`), rechazando de forma fail-closed (`reason: "workspace-not-registered"`) cualquier descriptor externo no registrado o con ruta suplantada.
  - **Ligadura Criptográfica de Bytes Materializados**: `materializeSourceSnapshot` valida criptográficamente los bytes en memoria contra `base_tree_digest` mediante Merkle tree SHA-256 (`computeTreeDigest`) antes de escribir en disco, evitando discrepancias de procedencia entre `SourceSnapshot` y contenido físico.
  - **Vinculación Estricta `CapabilityProof` ↔ `WorkerTransport`**: `isolationReported = "enforced"` exige obligatoriamente que `workerTransport` provisto coincida de forma exacta con `adapter_id` y `probe_digest` verificados en el `CapabilityProof`.
  - **Cancelación Activa e In-flight Termination**: `invokeTransportAsync` pasa `{ input, signal, deadlineMs }` y ejecuta cancelación activa (`port.cancel()` / `port.terminate()`) ante timeout/abort para detener físicamente los procesos worker en ejecución.
  - **Contención Fail-Closed en Fallback**: Comandos con efectos que requieran aislamiento estricto (`strict_isolation: true`) sin `WorkerTransport` verificado fallan cerrado (`reason: "strict-isolation-unfulfilled"`).
  - **Detección de Cambios de Modo (`mode`) en `computeMutationDelta`**: Detección de alteraciones de permisos en archivos (`baseline.mode !== post.mode`) incluyéndolos en `modified` aun cuando el hash SHA-256 permanezca idéntico.
  - **Diffing Exacto con Preservación de EOF y Reversibilidad de Árbol**: `generateUnifiedDiff` implementa `analyzeLines` con emisión de marcadores estándar `\ No newline at end of file` y garantiza la reconstrucción del árbol idéntica byte a byte.
  - **Auditoría Estática Recursiva REQ-contract-lint-018**: `k6a-canonical-contracts` escanea recursivamente todos los archivos JS y tests bajo `scripts/` detectando accesos no canónicos a `.files` o dependencias no SHA-256.
  - **Suite E2E de Composición Canónica Real K3 -> K4a -> K6a -> K3**: Pipeline integral en `scripts/k6a-e2e-worker-isolation.test.js` importando y ejecutando `computeSourceSnapshotId`, `compileExecutionGraph`, `compileWorkOrdersV2`, `validateWorkOrderBinding`, `materializeSourceSnapshot`, `executeWorkOrder`, `apply patch` y `validateWorkResultBinding`.
  - **Promoción de ADRs**: Formalizados y promovidos `adr-20260823-018` a `023` en `docs/adr/`.

## [2.46.2] - 2026-08-23

### Fixed
- **Cierre de Fronteras y Contención de Runtime K6a (`k6a-runtime-boundary-closure`)**:
  - **Generación de Diff Unificado Real y Aplicable**: `generateUnifiedDiff` implementa comparación línea por línea contra `baselineContents` (almacenado durante `materializeSourceSnapshot`), emitiendo hunks estándar `--- a/` / `+++ b/` y `@@ -l,s +l,s @@` con contexto real y eliminando placeholders sintéticos `-old` / `-deleted`.
  - **Enforcement Estricto de WorkerTransport**: `isolationReported = "enforced"` requiere obligatoriamente que `effective_state === "enforced"` y que exista un `WorkerTransport` verificado activo provisto. Si falta transporte acoplado, la ejecución falla cerrada (`ok: false`) o se degrada explícitamente a `unavailable`/`partial` en spawn local, impidiendo reportes falsos de aislamiento.
  - **Firma Canónica y Telemetría de HostTransport**: Corregida la invocación `invokeTransportAsync(workerTransport, { signal, deadlineMs, input })` con paso adecuado de timeout y cancelación. `normalizeTransportOutcome` preserva y expone `stdout`, `stderr` y `exit_code`.
  - **Encapsulación Autorizada de Workspaces**: `createWorkspace` autogenera exclusivamente `workspace_id` mediante UUIDs internos (`ws-${crypto.randomUUID()}`), descartando identificadores del invocador que permitan directory traversal. `getWorkspaceRecord` retorna copias defensivas inmutables y `materializeSourceSnapshot` falla cerrado ante workspaces no registrados (sin fallback a `descriptor.root_path`).
  - **Sincronización de Procesos y Eliminación de Races**: En cancelaciones o timeouts en spawn local, el runtime espera la resolución obligatoria del evento `'close'` del proceso hijo antes de invocar `recoverInterruptedExecution`, garantizando que no existan escrituras concurrentes residuales.
  - **Validación de Symlinks Fail-Closed**: `checkSymlinkEscape` retorna `isEscape: true` ante cualquier excepción o fallo en `fs.realpathSync` / `fs.lstatSync`, cerrando ramas fail-open en la contención de filesystem.
  - **Reconciliación REQ-contract-lint-018**: Eliminados fallbacks legacy `.files` en el runtime y ampliado el checker `k6a-canonical-contracts` para auditar fixtures e invocaciones JS que asuman contratos no canónicos.
  - **Suite E2E de Composición Canónica K3 -> K4a -> K6a -> K3**: Verificado el ciclo completo con derivación criptográfica de `computeSourceSnapshotId`, compilación vía `compileExecutionGraph`/`compileWorkOrdersV2`, validación de `validateWorkOrderBinding` y vinculación estricta de `validateWorkResultBinding`.
  - **Promoción de ADRs**: Formalizados y promovidos `adr-20260823-012` a `017` en `docs/adr/`.

## [2.46.1] - 2026-08-23

### Fixed
- **Integración Canónica de Contratos y Runtime K6a (`k6a-contract-runtime-integration-remediation`)**:
  - **Contratos Canónicos K3/K4a y Snapshot**: Desacopladas las dependencias DAG SHA-256 (`WorkOrderId`) de los inputs de filesystem de la cápsula (`capsule_inputs: string[]`). `materializeSourceSnapshot` consume `SourceSnapshot v1` canónico (sin propiedad sintética `.files`) y falla cerrado ante dependencias faltantes.
  - **Identidad Criptográfica de WorkResult**: `captureWorkResult` emite estrictamente `work-result/v1` canónico delegando el cálculo de `work_result_id` en `computeWorkResultId` de `execution-identities`, enlazando `execution_usage` como metadatos/evidencia externa.
  - **Integración Real con WorkerTransport (K2a)**: `executeWorkOrder` opera de forma asíncrona mediante `invokeTransportAsync`, comprueba `CapabilityProof` con `resolveCapabilityState` (con degradación segura a `partial`/`unavailable`), y respeta `AbortSignal` y presupuestos de tiempo de K5 (`wall_time_minutes`, `commands`).
  - **Contención de Filesystem y Symlinks**: Validación preventiva de symlinks en jerarquías intermedias no instanciadas y evaluación estricta de `allowed_paths` sobre el mutation delta (`created`, `modified`, `deleted`) respecto al `baselineInventory`.
  - **Registro Privado de Workspaces**: Ciclo de vida gestionado internamente (`workspace_id -> internal descriptor`), impidiendo ejecuciones destructivas sobre rutas suministradas por el llamador en `disposeWorkspace`.
  - **Generación de Parche Unified Diff Real**: Generación de un diff aplicable con contenido antes y después, con verificación de reconstrucción de árbol de filesystem.
  - **Promoción de ADRs**: Formalizados y promovidos `adr-20260823-007` a `011` en `docs/adr/`.

## [2.46.0] - 2026-08-23

### Added
- **Worker Isolation y Work-Order Capsule K6a (`k6a-worker-isolation`)**:
  - **Primitivas de Ejecución en Aislamiento**: Implementadas las funciones `createWorkspace`, `materializeSourceSnapshot`, `executeWorkOrder`, `captureWorkResult`, `validateAllowedPaths`, `recoverInterruptedExecution` y `disposeWorkspace` en `scripts/lib/`.
  - **Contención Estricta de Filesystem (`allowed_paths`)**: Validador dual-phase (pre-flight y post-flight) fail-closed contra traversals (`../`), caracteres nulos y escapes por symlinks (`allowed-paths-validator.js`).
  - **Cápsula Determinista y Snapshot**: Proyección exacta de dependencias declaradas con huella SHA-256 determinista libre de artefactos ajenos (`worker-workspace.js`).
  - **Frontera de Identidad K3**: El worker opera sobre `SourceSnapshot`, recibe `WorkOrder` y emite `WorkResult` con enlace criptográfico sin generar ni asumir `CandidateId`. APIs públicas desacopladas de Repair y compilación de grafos.
  - **Esquemas JSON de Kernel y Fixtures**: Registradas 4 nuevas familias en `schemas/kernel/` (`workspace-descriptor`, `capsule-definition`, `work-result-execution-payload` y `containment-violation`) con fixtures positivos y negativos de no-aliasing con Candidate.
  - **Checkers de Contract-Lint**: Implementados `k6a-candidate-prohibition.js` y `k6a-capsule-path-containment.js` registrados en `contract-lint.js`.
  - **Invariantes de Modelo de Ciclo de Vida**: Agregados 6 invariantes ejecutables para K6a en `lifecycle-model.js`.
  - **Integración con WorkerTransport de K2a y Fallback**: Ejecución segura vía transporte de host con degradación explícita ante capacidades de aislamiento `partial` o `unavailable`.
  - **Promoción de ADRs**: Formalizados y promovidos `adr-20260823-003` a `006` en `docs/adr/`.

## [2.45.16] - 2026-08-23

### Fixed
- **Fallback configurable de tiers (`internal/modelconfig/models_test.go`)**: Alineada la expectativa de la prueba Go para agentes no declarados con `_default: premium` de `models.yaml`, manteniendo la validación cerrada ante rutas o configuraciones inválidas. Este hotfix sucede a `v2.45.15`, cuyo workflow `Build ospec-hooks` falló en macOS, Ubuntu y Windows por la expectativa obsoleta; validación: `go test ./...`, `npm test` y sincronización de manifiestos.

## [2.45.15] - 2026-08-23

### Fixed
- **Integridad de contabilidad de uso K5 (`k5-usage-accounting-integrity`)**: Corregida la aplicación exactamente una vez de `ExecutionUsage` en éxitos, fallos y reintentos CAS. El runtime conserva el carry-over entre recreaciones sin volver a debitar efectos fallidos ya reconciliados, trata los resultados `undefined`/`null` del executor de forma cerrada y mantiene el estado `completed` del journal como absorbente durante merges concurrentes.
- **Semántica de zero-delta y reconciliación durable**: Las reparaciones sin progreso efectivo conservan la penalización dual de zero-delta; la reconciliación distingue consumo físico nuevo de resultados históricos para evitar duplicación o pérdida presupuestaria.

### Changed
- **Trazabilidad SDD y remediación 4R**: Archivados proposal, specs, diseño, tareas, evidencia de apply/verify, decisiones arquitectónicas y linajes inmutables. El gate 4R completo cerró sus tres hallazgos críticos mediante slices acotados y validación dirigida; los advisories aceptados permanecen registrados como deuda no bloqueante.

- **Evidencia Strict TDD**: 37/37 escenarios contractuales y 167/167 pruebas focales superadas. La suite completa finalizó con 2408/2410 pruebas superadas y 2 omisiones esperadas por entorno, sin fallos.

## [2.45.14] - 2026-08-22

### Fixed
- **Política de modelos configurable (`models.yaml`)**: Eliminadas de `scripts/lib/model-resolver.js` las restricciones duplicadas que fijaban los reviewers y `_default` al tier `default`, además de los modelos y `model_reasoning_effort` de Codex. Las asignaciones, modelos, esfuerzo y verbosidad se leen ahora exclusivamente desde `models.yaml`; se conservan las guardas estructurales del roster SDD, tiers conocidos y agentes válidos. Las pruebas contractuales, de generación y telemetría derivan sus expectativas de la configuración viva. Verificación: `npm run setup:codex` con 0 errores y 0 warnings; suite completa `npm test` superada.

## [2.45.13] - 2026-08-22

### Fixed
- **Blindaje y Hardening de Concurrencia K5 (`k5-concurrency-hardening`)**:
  - **Ownership Autoritativo de ExecutionUsage**: El consumo de presupuestos se extrae exclusivamente de `result.usage` / `result.execution_usage` emitido por el `effectExecutor`, purgando definitivamente `input.consumed` como autoridad del caller (`REQ-execution-budgets-003`).
  - **Particionado de Carry-Over por Sujeto y Nodo**: Acumulador `pendingCarryOver` indexado por `${subjectId}:${nodeId}` aislando cuotas y evitando contaminación presupuestaria entre nodos/workers concurrentes (`REQ-operation-permits-005`).
  - **Journaling Merge-Safe y Preservación de Peer Tickets**: `commitJournal` opera con `upsertJournalEntries` merge-safe por `effect_id` en todos los stores (`AuthorityStore`, `MemoryStore`, `FileSystemStore`), y el commit CAS elimina exclusivamente el ticket ganador (`entry.midOpTickets.delete(winner)`), preservando intactos los tickets de los peers concurrentes (`REQ-authority-store-003`, `REQ-authority-store-011`).
  - **Garantía de Cero Duplicación de Efectos**: Reconciliación contra el journal que retorna `action: "skip"` ante efectos ya completados, verificando exactamente 0 llamadas adicionales al executor en reintentos post-CAS.
  - **Alineación Contractual de Zero-Delta**: Deducción condicionada a `effect-bearing mutation AND effectProgress === false`, eximiendo transiciones de ciclo de vida como `repair` con avance (`REQ-execution-budgets-004`).
  - **Integración Causal en Host Boundary**: Integrado `resolvePrimaryFailure` en `host-boundary.js` normalizando fallos de transporte como `environment_tooling` (`REQ-failure-recovery-002`, `REQ-failure-recovery-003`).
  - **Gobernanza Formal de ADRs**: Promovidos y formalizados `adr-20260822-007` a `012` a `Status: accepted` en `docs/adr/`.

### Added
- **Gate 4R Completo K5**: Pipeline de revisión 4R selectiva (`risk`, `reliability`, `resilience`) completado con 0 hallazgos y verificación de suite al 100% (2401 tests).

## [2.45.12] - 2026-08-22

### Fixed
- **Remediación Técnica Integral del Núcleo K5 (`k5-core-remediation`)**:
  - **Concurrencia CAS Post-Efecto Multi-Writer**: Suite E2E en `scripts/k5-e2e-budgets-recovery.test.js` con carrera real de dos writers ejecutando efectos antes de resolver el CAS, demostrando deterministamente que el writer perdedor retiene su carry-over real y el reintento no duplica efectos ciegamente.
  - **Carry-Over Multidimensional Exhaustivo**: Acumulador en `createKernelRuntime` que preserva el consumo real de todas las dimensiones (`turns`, `commands`, `patches`, `changed_lines`, `wall_time_minutes`, `effect_attempts`) calculadas a partir del delta ejecutado real ante `cas-conflict`.
  - **Semántica Contractual de Zero-Delta**: Deducción restringida exclusivamente a mutaciones effect-bearing de código sin avance semántico (`reduced.outcome === "unchanged"` y 0 archivos/líneas modificadas), eximiendo transiciones de ciclo de vida.
  - **Unificación Determinista de `resolvePrimaryFailure()`**: Resolución idéntica por prioridad causal conectada de forma homogénea en el selector de transiciones, controlled permit issuer y host boundary.
  - **Aislamiento Multi-Writer en Store y Journal**: `midOpTickets` gestionados con `Map` indexado por escritor/revisión en `AuthorityStore` y validación estricta de continuidad del journal para prevenir sobreescrituras destructivas.
  - **Controlled Issuer Estrictamente Autoritativo**: Eliminado el fallback a `input.state`, exigiendo snapshot autoritativo de `AuthorityStore` (fail-closed ante ausencia de store).
  - **Taxonomía Causal Fail-Closed**: Tags no reconocidos en `mapLegacyRoutingTag` resuelven a `validation_gap` (`UNKNOWN_ROUTING_TAG`), prohibiendo transiciones `repair`.
  - **Promoción de ADRs**: Formalizados y promovidos `adr-20260822-001` a `006` en `docs/adr/`.

### Added
- **Gate 4R Exhaustivo K5**: Pipeline de revisión 4R completo (screening generalista → especialistas en `risk`, `reliability` y `resilience`) completado con 0 hallazgos y aprobación limpia.

## [2.45.11] - 2026-08-22

### Fixed
- **Reconciliación del Cierre K5 (`k5-reconciliation`)**:
  - **Mapeo de Tags Legacy Guionados**: `mapLegacyRoutingTag` mapea `code-bug`, `tasks-gap`, `design-gap` y `spec-gap` a los códigos canónicos existentes de la taxonomía causal, eliminando la caída silenciosa al default `UNKNOWN_FAILURE_CODE`; el default se conserva fail-closed para tags desconocidos y está fijado por tests negativos.
  - **E2E CAS Real**: el test de no-inflación presupuestaria en `k5-e2e-budgets-recovery.test.js` ejercita una carrera stale-permit real contra el Authority Store con aserción `deepEqual` de presupuestos; el matcher laxo de `lifecycle-kernel/index.test.js` se estrecha a `stale-permit` tras evidencia empírica de determinismo (200/200 ejecuciones).
- **Docs**:
  - Reconciliados metadatos del change archivado `2026-08-20-k5-authoritative-enforcement-and-cas-remediation` (`archive-planned` → `archived`, conteo de tareas corregido a 31 con nota correctiva).
  - Fila K5 del roadmap general alineada al formato K1–K4a citando las remediaciones v2.45.7→v2.45.10.

### Added
- **Primer Gate 4R Formal de la Familia K5**: `k5-reconciliation` ejecuta el pipeline completo de revisión selectiva (generalista read-only → clasificador determinista targeted `[reliability]` → linaje congelado con candidate ID y budget de corrección → lente única → findings congelados) registrando linaje terminal `approved` en `state.yaml`. Follow-up no bloqueante: e2e de conflicto CAS post-efectos (F-7bb9293b802b7ec1).

## [2.45.10] - 2026-08-21

### Fixed
- **Remediación Integral de Boundary Autoritativo, CAS Terminal y Monotonicidad Concurrente K5 (`k5-authority-boundary-and-cas-concurrency-remediation`)**:
  - **Controlled Issuer Autoritativo**: `issuePermitForSelectedTransition` consulta el `AuthorityStore` (`snapshot`/`state`), valida la vigencia de revisión (`expected_revision`), evalúa el agotamiento presupuestario de nodo y autoridad (`isBudgetExhausted`), y valida fail-closed la matriz causal de transiciones antes de emitir cualquier `OperationPermit` (`REQ-operation-permits-005`).
  - **Consolidación y Commit CAS de Transiciones Terminales**: `runKernelOperation` permite que las operaciones terminales de control (`escalate`, `stop`) superen el preflight de agotamiento presupuestario y consoliden su estado terminal en el `AuthorityStore` vía `compareAndSwap` (`REQ-lifecycle-kernel-runtime-025`, `REQ-lifecycle-kernel-runtime-026`, `REQ-failure-recovery-002`).
  - **Enforcement Causal en Boundary Autoritativo**: `validateOperationTransition` invoca `validateRecoveryTransition` ante operaciones de recuperación sobre nodos en fallo (`failed`/`interrupted`), impidiendo que llamadas directas eludan la matriz causal (`REQ-failure-recovery-002`, `REQ-failure-recovery-003`).
  - **Carry-Over de Presupuestos y Monotonicidad CAS Runtime-Owned**: `createKernelRuntime` retiene las cuotas consumidas por efectos tras un conflicto CAS multi-writer (`pendingCarryOver`) y las deduce automáticamente en el reintento sobre el nuevo head sin requerir inyección manual de `args.consumed`; verificado con carrera concurrente real de 2 writers en `inv-k5-budget-monotonicity` (`REQ-execution-budgets-003`, `REQ-lifecycle-model-conformance-011`).
  - **Semántica Refinada de Zero-Delta**: Acotada la deducción zero-delta exclusivamente a mutaciones effect-bearing reales que no producen avance semántico en el ciclo de vida (`reduced.outcome === "unchanged"`), eximiendo transiciones válidas de control y progreso (`REQ-execution-budgets-004`, `REQ-lifecycle-kernel-runtime-027`).
  - **Promoción Formal de ADRs**: Promovidos `adr-20260820-007` a `011` a `Status: accepted`.

## [2.45.9] - 2026-08-20

### Fixed
- **Remediación Autoritativa de K5 y Consolidación CAS (`k5-authoritative-enforcement-and-cas-remediation`)**:
  - Transiciones Canónicas: `code_defect` emite explícitamente `{ kind: "execute", operation: "repair" }` sin degradar a `recover`; `ambiguous_effect` emite `{ kind: "escalate", operation: "escalate" }` consolidándose como commit terminal en el Authority Store vía CAS.
  - Preflight Exhaustivo de Presupuestos: `isBudgetExhausted()` integrado en preflight de `issueOperationPermit()` y `runKernelOperation()`, denegando permisos y garantizando exactamente 0 llamadas a `effectExecutor` ante cuotas agotadas en 6 dimensiones de nodo y 4 de autoridad.
  - Repair Scope Fail-Closed Obligatorio: `validateRepairScope()` requiere estructura explícita con `node_ids`, `allowed_paths` y `finding_ids` no vacíos; preflight en `runKernelOperation()` rechaza llamadas a `repair` sin `args.scope` con 0 llamadas a efectos y eliminando fallbacks de histórico.
  - Contabilidad Zero-Delta Dual y Evento Durable: Mutaciones de efecto que producen zero-delta decrementan simultáneamente `node.turns` y `authority_budget.effect_attempts`, persistiendo el registro durable `zero-delta-attempt` en el journal antes del commit CAS.
  - Preservación de Presupuesto ante CAS Conflict y Test Concurrente de 2 Writers: Los turnos e intentos consumidos por efectos ejecutados se conservan ante conflictos CAS sin restablecer cuotas al resincronizar contra el nuevo head; verificado en el checker `inv-k5-budget-monotonicity` de `lifecycle-model.js`.

## [2.45.8] - 2026-08-20


### Fixed
- **Endurecimiento de Verificación de Presupuestos Fail-Closed y Monótonos (`k5-runtime-enforcement-and-wiring-remediation`)**:
  - Implementado `isBudgetExhausted(budget, consumed, options)` evaluando exhaustivamente las 6 dimensiones de nodo (`turns`, `patches`, `commands`, `wall_time_minutes`, `changed_lines`, `allowed_paths`) y 4 de autoridad (`effect_attempts`, `authority_mutations`, `evidence_runs`, `review_sweeps`).
  - Endurecido `validateRepairScope()` para fail-closed estricto ante scopes vacíos, nulos o no coincidentes con `node_ids`, `allowed_paths` y `finding_ids`.
  - Integrado pipeline de validación en `runKernelOperation()`: pre-effect scope validation, captura de métricas post-effect, deducción de cuotas monótona ante zero-delta mutations, validación de honestidad en recuperación con `blockingFingerprint`, y verificación de agotamiento presupuestario pre-CAS.
  - Reimplementados los 7 invariant checkers de K5 en `scripts/lib/lifecycle-model.js` con composición real de runtime, `AuthorityStore` y CAS.
  - Aceptados los ADRs `adr-20260817-001`, `adr-20260817-002` y `adr-20260817-003`.

## [2.45.7] - 2026-08-20

### Fixed
- **Reconciliación Canónica de `ReplayFixtureResult` (REQ-006) (`k4a-replay-completion-contract-reconciliation`)**:
  - `openspec/specs/execution-graph-compiler/spec.md` formaliza el contrato canónico mínimo de `ReplayFixtureResult` en 6 dimensiones deterministas: Provenance estricto (`graph_id` y `work_order_id`), Estado Terminal (`completed` sin cancelaciones ni fallos), Consistencia de Exit Code (`exit_code === 0`), Objeto de Evidencia plano no nulo y no array, Cobertura de Evidencia Requerida por Nodo (`node.required_evidence ⊆ keys(evidence)`), y Satisfacción de Obligaciones a Nivel de Grafo con generación de contraejemplos reproducibles.
  - Eliminada la referencia ambigua a "missing output fields", consolidando el diccionario de `evidence` como el único contenedor canónico de outputs y pruebas en K4a sin introducir schemas de output artificiales.
  - Preservación estricta de las fronteras de kernel: estructuras de ejecución de workers vivos (`WorkResult`), permisos y cápsulas permanecen en K6a/K4b, y causalidad de recuperación permanece en K5.

### Added
- **Suite Exhaustiva de Pruebas Contractuales y Adversariales en Replay Engine**:
  - `scripts/lib/execution-graph/replay-engine.test.js` ampliado con tests unitarios y adversariales para todas las 6 dimensiones de completitud de `ReplayFixtureResult`.
  - Cobertura para combinaciones contradictorias de terminal status (`status: "completed"` con `outcome: "failed"`, `ok: false`, non-zero `exit_code`).
  - Cobertura para tipos de evidencia inválidos (`null`, `[]`, strings, números, booleanos).
  - Cobertura para rechazo de nodos con evidencia requerida incompleta y bloqueo downstream.
  - Cobertura para obligaciones `MUST` diferidas vs no satisfechas y generación determinista de contraejemplos.

## [2.45.6] - 2026-08-16

### Fixed
- **Binding Canónico Estricto en `PolicySnapshot` (`k4a-policy-snapshot-canonicalization-and-replay-hardening`)**:
  - `schemas/kernel/policy-snapshot/v1.schema.json` impone validación estricta con `pattern: "^sha256:[a-f0-9]{64}$"` para `snapshot_id` y `policy_bundle_digest`, y `minLength: 1` para `compiler_version`, `classifier_version` y `runtime_version`.
  - `scripts/lib/kernel-schema-validator.js` implementa soporte nativo de evaluación para `minLength` y `pattern`.
  - `computePolicySnapshotDigest` se convierte en una función pura que procesa exclusivamente el payload canónico ya resuelto sin inyectar defaults ocultos (`|| "1.0.0"`), fallando de forma cerrada ante valores vacíos `""`, sólo espacios o digests malformados.
  - `createPolicySnapshot` normaliza y aplica defaults antes de la validación de esquema.
- **Endurecimiento del Contrato de Fixtures en Replay Engine**:
  - `replayExecutionGraph` exige que todo fixture que reclame `status: "completed"` proporcione un objeto `evidence` válido, definido y no nulo que cubra los `node.required_evidence` del nodo. Fixtures incompletos fallan de forma cerrada y generan un contraejemplo reproducible.
  - Verificación de contradicción: rechazo *fail-closed* si un fixture declara `status: "completed"` pero contiene `exit_code !== 0`.
- **Reconciliación de Autoridad Documental y Roadmap**:
  - `docs/roadmaps/harness-evolution.md`: K4a reconciliado a `done`, K5 a `next-eligible`, y Done Criteria de WorkOrder a `v2` con compilación determinista.
  - `docs/architecture/harness-evolution.md`: Estado verificado actualizado con K4a `done` y K5 `next-eligible`.
  - Sincronizados REQ-003 y REQ-006 en `openspec/specs/execution-graph-compiler/spec.md`.

### Added
- **Suites de Pruebas Adversariales**:
  - Tests adversariales para `PolicySnapshot` contra strings vacíos, whitespace, digests malformados y rechazos de esquema.
  - Tests adversariales para `ReplayEngine` contra fixtures con objeto de evidencia ausente y códigos de salida no nulos con estado `completed`.

## [2.45.5] - 2026-08-16

### Fixed
- **Determinismo Canónico en Compilación de WorkOrders (`k4a-work-order-replay-determinism-and-spec-sync`)**:
  - `compileWorkOrdersV2` se establece como una función pura estrictamente determinista de `ExecutionGraph` y su `SourceSnapshot` validado, fijando `role: "repair-worker"` y `DEFAULT_WORK_ORDER_BUDGET`.
  - Rechazo *fail-closed* ante intentos de suministrar `role` variable (distinto de `"repair-worker"`), `budgets` o `defaultBudget` desacoplados con error `unsupported-compilation-context`, garantizando que todo WorkOrder compilado sea 100% reproducible en `replayExecutionGraph`.
- **Segregación Estricta de Replay Legacy**:
  - Eliminado el soporte de `allowLegacyFixtures` en la API canónica `replayExecutionGraph()`, reservando la evaluación de fixtures no vinculados exclusivamente a `replayLegacyFixtureGraph()`.
- **Sincronización del Spec Canónico Activo (`openspec/specs/execution-graph-compiler/spec.md`)**:
  - Incorporadas todas las garantías contractuales de `v2.45.4` y `v2.45.5` en el spec canónico (provenance estricta `graph_id` + `work_order_id`, autoridad de obligaciones `unknown-obligation-id`, semántica estricta de Shadow `match: false` en dimensiones omitidas, y determinismo de compilación).
- **Claridad de Autoridad de Esquemas**:
  - Documentado formalmente que `schemas/kernel/execution-graph/v1.schema.json` ($defs.node) es el único contrato semántico autoritativo para K4a con `minLength: 1`, manteniendo `schemas/kernel/graph-node/v1.schema.json` congelado para compatibilidad K1.

### Added
- **Pruebas de Composición WorkOrder Compiler → Replay**:
  - Añadidas suites de pruebas verificando la reproducibilidad total de WorkOrders canónicos en Replay y el rechazo estricto de opciones no ligadas.

## [2.45.4] - 2026-08-16

### Fixed
- **Replay Fixture Strict Provenance y Compilación Fail-Closed (`k4a-replay-provenance-and-shadow-remediation`)**:
  - `replayExecutionGraph` exige de forma obligatoria que todo fixture declare `graph_id` y `work_order_id` coincidentes con el grafo canónico y el WorkOrder compilado, rechazando fixtures no vinculados o stale con `stale-fixture-rejected`.
  - Eliminado el `catch` silencioso en la compilación de WorkOrders durante el replay, asegurando fallo cerrado (`work-order-compilation-failed`).
  - Segregada la compatibilidad de fixtures legacy mediante `replayLegacyFixtureGraph()` y el flag explícito `options.allowLegacyFixtures: true`.
- **Autoridad Absoluta de Obligaciones Contractuales**:
  - `compileExecutionGraph` valida que toda obligación externa reconcilie estrictamente con `contract.obligations`, rechazando identificadores desconocidos con `unknown-obligation-id`.
- **Consistencia Semántica en Shadow Comparator**:
  - `compareShadowExecution` restringe `match: true` exclusivamente a coincidencias completas (`full-match`) con cero dimensiones omitidas (`skipped_dimensions.length === 0`).
  - Ante dimensiones no evaluadas en el baseline (por ejemplo, omisión de `ownership`), retorna `match: false`, `discrepancy_classification: "partial-match"` y emite la discrepancia estructurada en `telemetryDiff`.
- **Endurecimiento de Esquemas y Nodos Canónicos**:
  - `schemas/kernel/execution-graph/v1.schema.json` y el compilador imponen `minLength: 1` en todos los identificadores y descriptores de nodo (`node_id`, `kind`, `operation`, `objective`, `budget_ref`, `ownership.owner`, `obligation.id`, `deferred.reason`, `deferred.approved_by`), impidiendo la emisión de grafos con strings vacíos.

### Added
- **Suite de Pruebas Adversariales**:
  - Tests exhaustivos en `replay-engine.test.js`, `compiler.test.js`, `shadow-comparator.test.js` y `k3-k4a-integration.test.js` para los 4 vectores adversariales: `oldUnboundFixture + clarifiedGraph`, `unknownExternalObligation`, `baselineMissingOwnership` y `compileExecutionGraph(node_id: "")`.

## [2.45.3] - 2026-08-16

### Fixed
- **Propagación de Clarify en Identidad de WorkOrders (`k4a-integrity-and-bindings-remediation`)**:
  - Actualizado `schemas/kernel/work-order/v2.schema.json` y `scripts/lib/execution-identities/index.js` (`computeWorkOrderId`) para digerir `clarification_context` canónicamente en la preimagen criptográfica de WorkOrders.
  - `compileWorkOrdersV2` propaga `node.clarification_context` a los WorkOrders v2, produciendo digests `work_order_id` diferenciados para nodos afectados y sus descendientes dependientes.
- **Validación de Provenance de Fixtures en Replay**:
  - `replayExecutionGraph` verifica la vinculación de fixtures contra `graph_id` y `work_order_id`, rechazando fixtures obsoletos pre-clarificación con código `stale-fixture-rejected`.
  - Discriminación cerrada ante contradicciones lógicas en fixtures (`status` vs `outcome`, `ok: false` con status completed, `cancelled` con outcome completed).
- **Merge Seguro de Obligaciones y Sanitización de Deferrals**:
  - `compileExecutionGraph` implementa merge con lista blanca sobre `contract.obligations` inmutables, impidiendo la inyección arbitraria de `deferred` sobre obligaciones `MUST`.
- **Unicidad de `node_id` Fail-Closed**:
  - Validación de unicidad de `node_id` en `dag.js`, `binding.js`, `compiler.js` y `work-order-compiler.js` rechazando duplicados con código `duplicate-node-id` / `DUPLICATE_NODE_ID`.
- **Validación Canónica de ClarifyEvent**:
  - `applyClarifyEvent` valida atómicamente contra el esquema canónico `ospec://schemas/kernel/clarify-event/v1`.
- **Verificación Criptográfica de SourceSnapshot y PolicySnapshot**:
  - Validación y recomputación de `sourceSnapshot` en `compileExecutionGraph` contra su preimagen y rechazo de `policySnapshot: { snapshot_id: "" }`.
- **Clasificación y Comparación Profunda en Shadow**:
  - `compareShadowExecution` restringe `full-match` a comparaciones con 0 dimensiones omitidas y realiza comparación profunda de gobernanza en obligaciones.

## [2.45.2] - 2026-08-16

### Fixed
- **Primitivas Canónicas de Binding Criptográfico (`k4a-integrity-and-bindings-remediation`)**:
  - Implementación de [`validateExecutionGraphBinding()`](file:///c:/Users/sn4ke/dev/activos/ospec-workflow/scripts/lib/execution-graph/binding.js) verificando atómicamente conformidad con el esquema JSON y consistencia criptográfica estricta entre `graph_id` y su preimagen de contenido (`nodes`, `obligations`, `source_snapshot_id`, `policy_snapshot_id`, `policy_bundle_digest`, `contract_digest`), protegiendo de raíz contra manipulación post-compilación (*tampering*).
  - Implementación de [`validatePolicySnapshotBinding()`](file:///c:/Users/sn4ke/dev/activos/ospec-workflow/scripts/lib/execution-graph/policy-snapshot.js) con recálculo determinista de `snapshot_id` mediante `computePolicySnapshotDigest()`, rechazando snapshots falsificados.
- **Conformidad de Esquema en Clarify y Composabilidad Extremo a Extremo**:
  - Actualizado `schemas/kernel/execution-graph/v1.schema.json` para soportar `clarification_context` opcional en `$defs/node`.
  - Garantizada la composabilidad del pipeline: `applyClarifyEvent` → `validateExecutionGraphBinding` → `compileWorkOrdersV2` → `validateWorkOrderBinding`.
- **Autoridad Absoluta de Obligaciones y Acoplamiento en Preimagen de GraphId**:
  - Blindaje de `contract.obligations` como la única autoridad inmutable sobre criticidad (`MUST` no puede ser degradado a `MAY`/`SHOULD` por entradas externas).
  - Incorporación obligatoria de `obligations` en el cálculo de `computeGraphId()`.
- **Validación Estricta de Provenance y Evidencia en Replay**:
  - Rechazo inmediato *fail-closed* ante `sourceSnapshotId: ""` o valores malformados sin fallback silencioso al contrato.
  - Verificación estricta de `node.required_evidence ⊆ recorded.evidence` a nivel de nodo en `replayExecutionGraph()`.
- **Consolidación de Utilidades DAG y Comparador Shadow Multidimensional**:
  - Módulo unificado `scripts/lib/execution-graph/dag.js` (`hasCycle`, `topologicalSort`, `computeDescendantClosure`).
  - Discriminación multidimensional en `compareShadowExecution()` entre `full-match`, `partial-match` y `diverged`.

### Added
- **Suite Integral de Tests Adversariales Cross-Layer**:
  - Casos de prueba exhaustivos en `scripts/lib/k3-k4a-integration.test.js` cubriendo detección de tampering en grafos, rechazo de degradación de obligaciones, pipeline completo de Clarify con compilación de WorkOrders, snapshots de políticas falsificados, `sourceSnapshotId` vacío y fixtures sin evidencia por nodo.
- **ADRs Promovidos**:
  - Incorporación de ADR-001 a ADR-008 en `docs/adr/` (ADR-20260816-001 a ADR-20260816-008).

## [2.45.1] - 2026-08-15

### Fixed
- **Resolución Topológica y Compatibilidad Criptográfica de WorkOrders v2 (`k4a-remediation-v2-45-1`)**:
  - `compileWorkOrdersV2` (`scripts/lib/execution-graph/work-order-compiler.js`) compila los nodos en orden topológico determinista y materializa sus dependencias como digests SHA-256 (`sha256:...`) de los `WorkOrderId` canónicos upstream mediante `computeWorkOrderId()`.
  - Actualizado `schemas/kernel/work-order/v2.schema.json` restringiendo estrictamente los elementos de `dependencies` al patrón `^sha256:[a-f0-9]{64}$`.
  - Asegurada interoperabilidad estricta y transparente con la autoridad de identidades K3 [`validateWorkOrderBinding()`](file:///c:/Users/sn4ke/dev/activos/ospec-workflow/scripts/lib/execution-identities/index.js).
- **Validación Atómica Canónica de Esquemas**:
  - `compileWorkOrdersV2()` valida atómicamente el grafo completo contra `schemas/kernel/execution-graph/v1.schema.json` y cada orden emitida contra `schemas/kernel/work-order/v2.schema.json` mediante `validateInstance()`, emitiendo cero órdenes parciales ante cualquier error.
- **Autoridad Absoluta de Obligaciones del Contrato**:
  - `compileExecutionGraph()` (`scripts/lib/execution-graph/compiler.js`) toma `contract.obligations` como la autoridad canónica inmutable, impidiendo la omisión silenciosa de obligaciones `MUST` mediante arreglos vacíos o sobreescrituras externas.
- **Propagación de Invalidación en Clarify y Replay Fail-Closed**:
  - `applyClarifyEvent()` (`scripts/lib/execution-graph/clarify.js`) muta y actualiza los nodos afectados/invalidados en el grafo y recalcula el `graph_id` determinista.
  - `replayExecutionGraph()` (`scripts/lib/execution-graph/replay-engine.js`) incorpora discriminación cerrada de completitud y rechazo *fail-closed* ante fixtures de nodos invalidados (`stale-fixture-rejected`).
- **Vinculación Criptográfica de `policy_snapshot_id`**:
  - Incorporado `policy_snapshot_id` obligatorio en `schemas/kernel/execution-graph/v1.schema.json` y acoplado a la preimagen de cálculo de `computeGraphId()`.
- **Detección de Ciclos e Inmutabilidad en Compilación de Grafos**:
  - `compileExecutionGraph()` ejecuta `hasCycle()` antes de emitir la estructura y aplica clonación defensiva profunda (`structuredClone()`) sobre nodos y obligaciones.
- **Endurecimiento del Comparador Shadow**:
  - `compareShadowExecution()` (`scripts/lib/execution-graph/shadow-comparator.js`) evalúa multidimensionalmente invariantes, obligaciones, dependencias, ownership, steps y rutas permitidas en modo de solo lectura.

### Added
- **Suite de Integración Transversal K3 ↔ K4a**:
  - Nuevo test end-to-end `scripts/lib/k3-k4a-integration.test.js` validando la cadena criptográfica completa: `SourceSnapshot` → `compileExecutionGraph` → `compileWorkOrdersV2` → `validateWorkOrderBinding` → `validateWorkResultBinding` → `replayExecutionGraph`.
- **ADRs Promovidos**:
  - Incorporación de ADR-007 a ADR-012 en `docs/adr/` documentando las decisiones de remediación de dependencias, validación canónica, autoridad de obligaciones, invalidación en clarify, enlace de policy snapshot y comparación shadow.

## [2.45.0] - 2026-08-15

### Added
- **Compilador de ExecutionGraph y Vínculo Formal con SourceSnapshot (`k4a-execution-graph-compiler-replay`)**:
  - Requisito obligatorio de `source_snapshot_id` (`^sha256:[a-f0-9]{64}$`) en `schemas/kernel/execution-graph/v1.schema.json` y `schemas/kernel/work-order/v2.schema.json`.
  - Derivación determinista de `GraphId` acoplando resúmenes criptográficos de contrato, política, snapshot y estructura de nodos en `scripts/lib/execution-graph/compiler.js`.
  - Validación atómica *fail-closed* en `compileWorkOrdersV2()` (`scripts/lib/execution-graph/work-order-compiler.js`): rechaza desajustes de procedencia, nodos microscópicos o dependencias cíclicas emitiendo cero órdenes parciales ante cualquier error.
  - Preservación estricta, byte a byte, del contrato legacy `work-order/v1.schema.json` y el baseline histórico K1 (`K1_SCHEMA_BASELINE`).
- **Motor de Replay Determinista y Comparador Shadow de Solo Lectura**:
  - Implementación de `replayExecutionGraph()` en `scripts/lib/execution-graph/replay-engine.js` con ordenación topológica robusta y generación de trazas de contraejemplo.
  - Implementación de `compareShadowExecution()` en `scripts/lib/execution-graph/shadow-comparator.js` con clonación profunda defensiva (`structuredClone`) y no-interferencia con el estado activo.
  - Gestión de eventos de aclaración (`applyClarifyEvent`) en `scripts/lib/execution-graph/clarify.js` con cálculo de clausura transitiva e invalidación descendente de nodos dependientes.
  - Verificación de completitud de obligaciones en `validateObligationManifest()` (`scripts/lib/execution-graph/obligation-manifest.js`).
- **Linters de Contratos y Conformidad del Modelo de Ciclo de Vida K4a**:
  - Checkers `k4a-microscopic-nodes.js` y `k4a-obligation-completeness.js` integrados en `scripts/lib/contract-lint.js`.
  - Promoción y validación de 7 invariantes ejecutables K4a en `scripts/lib/lifecycle-model.js` (`inv-k4a-no-microscopic-nodes`, `inv-k4a-obligation-completeness`, `inv-k4a-derived-graph-identity`, `inv-k4a-atomic-work-order-compilation`, `inv-k4a-replay-determinism`, `inv-k4a-shadow-non-interference`, `inv-k4a-no-live-authority`).
- **ADRs Promovidos**:
  - Incorporación de ADR-001 a ADR-006 en `docs/adr/` documentando las decisiones de arquitectura del compilador, modelo de replay, WorkOrder v2 y validación de procedencia.

## [2.44.3] - 2026-08-15

### Added
- **Eliminación Directa de Comas Finales en el Autómata de Estados**:
  - `stripJsoncComments()` en `scripts/configure/install-engine.js` gestiona la omisión de comas finales directamente durante el escaneo carácter a carácter fuera de cadenas, evitando expresiones regulares sobre el texto resultante.
- **Validación Roundtrip y Preflight en VS Code**:
  - `updateSettingsJsoncPreservingComments()` en `scripts/configure/install-vscode.js` revalida el documento resultante antes de retornar, y `main()` ejecuta un preflight completo sobre todos los archivos de configuración antes de escribir cambios a disco.

### Fixed
- **Limpieza de Alcance en Especificación**:
  - Eliminada la referencia residual a `install:copilot` en la sección Scope de `openspec/specs/install/spec.md`.

## [2.44.2] - 2026-08-15

### Added
- **Convergencia y Poda de Skills en Codex**:
  - Seguimiento de manifiesto `.ospec-workflow-install.json` en `~/.agents/skills/` y cálculo de `gatherCodexSkillsFiles()` en `scripts/configure/install-codex.js`.
  - Poda automática de skills obsoletas entre versiones preservando de forma estricta las skills personalizadas del usuario.
- **Parser JSONC con Autómata de Estados**:
  - Implementación de `stripJsoncComments()` en `scripts/configure/install-engine.js` mediante escáner carácter por carácter, garantizando que cadenas literales con `//` o `/* ... */` no se corrompan y eliminando comas finales.
- **Soporte Escalar y Creación de Configuración en VS Code**:
  - Conversión limpia de `"chat.pluginLocations": "ruta"` a listas sin duplicación de propiedades.
  - Creación automática de `settings.json` cuando el directorio de configuración del usuario existe.
  - Salida con código de error no cero (`exit 1`) en `scripts/configure/install-vscode.js` cuando no se encuentra ningún directorio de configuración de VS Code en el host.
- **Código de Salida en Compilación de Hooks**:
  - Actualización del script `build:hooks` en `package.json` para fallar con código `1` si el aprovisionamiento del binario no tiene éxito.

### Fixed
- **Alineación de la Especificación OpenSpec**:
  - Corrección de la ruta global de Copilot (`~/.copilot/`) y comandos de scripts (`install:global:copilot`, `setup:copilot`) en `openspec/specs/install/spec.md`.

## [2.44.1] - 2026-08-15

### Added
- **Aprovisionamiento Automático de Binario en Clones Limpios (`REQ-install-015`)**:
  - Función `ensureRuntimeBinary()` en `scripts/configure/install-target.js` que compila automáticamente `ospec-hooks` con el compilador `go` local cuando está disponible en PATH.
  - Scripts `build:hooks` y `ensure:hooks` en `package.json`.
- **Tests de Integración de Convergencia Multiversión**:
  - Nueva suite `tests/integration/installation-convergence.test.js` que valida ciclos de actualización entre versiones (v1 -> v2), poda de archivos obsoletos y preservación de archivos y hooks de usuario en OpenCode, Copilot, VS Code y Antigravity.

### Fixed
- **Corrección de Prefijo en Ownership de OpenCode y Copilot (`destRel`)**:
  - Paso de `remap.destRel` como `relPrefix` a `syncTargetTree()` en `install-global-opencode.js` e `install-global-copilot.js` para registrar rutas relativas correctas (`agents/...`, `skills/...`) en `.ospec-workflow-install.json`.
- **Poda Segura Fail-Closed en `pruneStaleFiles`**:
  - Re-lanzamiento estricto de cualquier error del sistema de archivos, permisos o violación de seguridad en `install-engine.js` (ignorando únicamente `ENOENT`).
- **Integración de Ownership y Convergencia en Codex**:
  - Soporte de manifiesto de propiedad `.ospec-workflow-install.json`, cálculo de `gatherCodexOwnedFiles()` y poda automática `pruneStaleFiles()` en `install-codex.js`.
- **Preservación de Comentarios JSONC y Fail-Closed en VS Code**:
  - `updateSettingsJsoncPreservingComments()` en `install-vscode.js` para actualizar `chat.pluginLocations` preservando comentarios y formato, retornando código de salida no cero ante configuraciones corruptas.
- **Sanitización de Variables MCP en Cursor**:
  - Resolución o eliminación de placeholders no soportados `${input:...}` en `install-cursor.js` para evitar fugas en `~/.cursor/mcp.json`.
- **Consolidación de la Especificación de Instalación**:
  - Actualización completa de la línea base `openspec/specs/install/spec.md` con los 7 targets globales y requerimientos `REQ-install-008` a `REQ-install-015`.

## [2.44.0] - 2026-08-14

### Added
- **Target Antigravity de Primera Clase**:
  - Perfil declarativo del compilador (`scripts/lib/target-profiles/antigravity.js`) y registro en `PROFILES` de `cli.js`.
  - Transformador de hooks para Antigravity en `scripts/lib/target-transform.js` adaptando eventos (`SessionStart`, `PreToolUse`, `PreCompact`, `SubagentStop`, `Stop`).
  - Validador formal `scripts/configure/validate-antigravity.js` y suite de pruebas `validate-antigravity.test.js`.
  - Instalador transaccional `scripts/configure/install-antigravity.js` con soporte para expansión de variables, idempotencia y preservación de hooks de usuario.
  - Comandos npm en `package.json`: `build:antigravity`, `setup:antigravity`, `reload:antigravity`.
  - Eliminado el script legacy no integrado `scripts/sync-antigravity.js`.
- **Motor Unificado de Instalación (`scripts/configure/install-engine.js`)**:
  - Manifiesto de propiedad (`.ospec-workflow-install.json`) con normalización de rutas POSIX para todos los targets globales.
  - Poda automática y segura de archivos obsoletos (`pruneStaleFiles`) entre versiones preservando estrictamente archivos del usuario.
  - Journal de rollback transaccional con reversión completa en caso de fallo durante la sincronización.
  - Parsers JSON y JSONC seguros con política fail-closed (cero escrituras destructivas ante sintaxis inválida).
  - Fusión no destructiva de configuraciones y hooks en `~/.cursor/hooks.json`, `~/.gemini/config/hooks.json` y `opencode.json`.

### Fixed
- **Hardening de Seguridad y Convergencia Multiobjetivo**:
  - **Cursor**: Sincronización de servidores MCP desde `.mcp.json` y preservación no destructiva de hooks de usuario en `~/.cursor/hooks.json`.
  - **OpenCode**: Ejecución fail-closed en `tool.execute.before` (`opencode-plugin.js`), denegando herramientas ante errores de hook; requerimiento mandatorio de binario compilador (`required: true`).
  - **Copilot**: Fusión segura fail-closed de configuración y seguimiento mediante manifiesto de propiedad.
  - **Codex**: Extracción dinámica de MCP desde `.mcp.json` con soporte completo de variables de entorno (`env`); eliminada la tabla estática duplicada.
  - **Claude**: Validación estricta de códigos de salida en comandos de marketplace y plugin (`status === 0`), eliminando falsos éxitos.
  - **VS Code**: Fusión segura JSONC de `settings.json` preservando comentarios; validador `validate-vscode.js` integrado en la suite de comprobación.
  - **Limpieza de Código Muerto**: Eliminadas constantes obsoletas (`ALLOWED_BUNDLE_KEYS`, `RELATIVE_PATH_KEYS`) en `validate-codex.js`.
  - **Especificación OpenSpec**: Actualizada la línea base de `openspec/specs/install/spec.md` con los requerimientos `REQ-install-008` a `REQ-install-014`.

## [2.43.5] - 2026-08-14

### Fixed
- **Unificación Total de Autoridad TDD y Binding Mecánico Candidate ↔ Git Tree**:
  - `deriveCandidateDeltaPaths` y `recordRemediationAttempt` soportan binding mecánico explícito entre identidades canónicas de Candidate v2 (con digests SHA-256 reales de 64 hex) y Git Tree OIDs (`options.git_trees`, `options.before_git_tree`/`options.after_git_tree`), eliminando el hack de relleno y recorte de 24 ceros (`slice(24)` / `padStart(64, "0")`).
  - `skills/sdd-verify/SKILL.md`: eliminada la regla que otorgaba autoridad directa al prompt del orquestador; `testing.tdd_mode` resuelto mediante `resolveTddMode` es la única autoridad, y el orquestador se limita a reenviar el valor resuelto.
  - `skills/sdd-apply/SKILL.md`: clarificada la activación de Strict TDD supeditada exclusivamente a `testing.tdd_mode: strict`.
  - `rules/sdd-strict-tdd.instructions.md`: actualizada la cabecera de activación condicional para referir a `testing.tdd_mode: strict`.
  - `skills/sdd-init/SKILL.md`: Paso 3 actualizado para definir el test runner como detector de disponibilidad y delegar el modo TDD en `testing.tdd_mode` / preset de escala.
  - `agents/sdd-orchestrator.agent.md`, `docs/tdd-y-revision.md` y `docs/harness-runtime.md`: eliminadas todas las referencias residuales a `strict_tdd: true`.

## [2.43.4] - 2026-08-10

### Fixed
- **Cierre definitivo de Bounded Verify Lineage (K3)**:
  - `deriveCandidateDeltaPaths` exige objetos Git resolubles para calcular el delta real Candidate A → B; eliminados `diffText`/`diff` externos y fallback por conjuntos de paths.
  - `startVerifyLineage`, `evaluateRecheck` y `getLineageNextAction` derivan `contract_digest` exclusivamente desde bytes OpenSpec en disco (`computeContractDigestFromArtifacts(changeRoot, mode)`); el objeto `contract` inline ya no es autoridad.
  - `resolveTddMode` lee únicamente `testing.tdd_mode`; eliminado todo residuo de `strict_tdd`/`strictTdd` en runtime, pre-commit hook, regla Strict y skill de init.
  - `scale: team` ya no activa Focused Mode si `testing.tdd_mode: standard`.
  - Integridad de evidencia de verificación: afirmaciones de `apply-progress.md` y `verify-report.md` reconciliadas contra HEAD real.

## [2.43.3] - 2026-08-10

### Fixed
- **Cierre Final de Garantías de Bounded Verify Lineage (K3)**:
  - Guard de candidate drift pre-remediación (`prepareRemediation`) con validación obligatoria contra `current_candidate_id` antes de escrituras.
  - Derivación mecánica del delta de remediación (`deriveCandidateDeltaPaths`) a partir de la diferencia real Candidate A → Candidate B.
  - Derivación de `contract_digest` directamente desde los bytes de artefactos OpenSpec leídos de disco (`computeContractDigestFromArtifacts`).
  - `resolveTddMode` simplificado a `testing.tdd_mode` exclusivamente, eliminando `scale` y legacy `strict_tdd` en runtime.
  - Fast-path de remediación en `sdd-apply` ejecutado antes de la carga de contexto completo.
  - Lógica determinista de reanudación de tareas (`apply-resume.js`) impidiendo la reejecución de tareas `[x]` tras reinicios.
  - Clasificación de evidencia de verificación (`verify-evidence-classification.js`) y suite de límites de roadmap (`roadmap-boundary.test.js`).
  - Reconciliación de estado terminal de `k3-readiness-remediation` y roadmap marcando K4a como `next-eligible`.

## [2.43.2] - 2026-08-10

### Fixed
- **Alineación de Bounded Verify Lineage con Garantías K3**:
  - Reemplazada la identidad `verify-candidate-v1` por el `Candidate/v2.candidate_id` canónico de K3.
  - Detección de candidate drift activa en todos los estados (`remediation-pending`, `recheck-pending`, `closed`).
  - `contract_digest` vinculado a los bytes reales de artefactos OpenSpec ordenados canónicamente.
  - Comprobación mecánica del scope de remediación (`actual_remediation_changed_paths` ⊆ `allowed_paths`).
  - Recetas explícitas de validación obligatorias para congelar hallazgos bloqueantes sin fallbacks implícitos.
  - Recuperación normal de tareas `[x]` en `sdd-apply` leyendo `apply-progress.md` antes del flujo normal.
  - `resolveTddMode(config)` como única autoridad runtime TDD para `sdd-apply`, `sdd-verify` y pre-commit.

## [2.43.1] - 2026-08-10

### Fixed
- **Remediación de Defectos de Convergencia FSM y Alineación del Contrato Nativo de Codex**:
  - Incorporado el estado `remediation-pending` en `verify-lineage.js` y la transición mediante `recordRemediationAttempt()` a `recheck-pending`.
  - Validación estricta del digest del candidato en estado `closed` (`verified_candidate_id`), transicionando a `supersede-and-discovery` si el código cambia.
  - Reordenado `Step 2a: Bounded Verify Lineage Router` en `sdd-verify/SKILL.md` para ejecutarse al inicio de `sdd-verify` con `HALT` inmediato antes de cualquier preflight de discovery.
  - Implementación del `Step 2c: Remediation Mode Pipeline` y desglose del `Step 4: Common Task Executor` (`standard`, `focused`, `strict`) en `sdd-apply/SKILL.md`.
  - Emisión e instalación exclusiva de `AGENTS.md` para el target Codex en `~/.codex/AGENTS.md` o `<repo>/AGENTS.md`, eliminando la dependencia de `agent.md`.
  - Filtrado de reglas condicionales (`activation: conditional`) en la inyección de `AGENTS.md` para Codex.
  - Unificación de la resolución del modo TDD desde `testing.tdd_mode` como fuente única de verdad.

## [2.43.0] - 2026-08-10

### Fixed
- **Remediación Determinista del Protocolo SDD, Bounded Verify Lineage y Codex Target**:
  - Implementación del reductor puramente funcional `verify-lineage.js` con presupuesto acotado de 2 reintentos de remediación (`max_remediation_attempts: 2`), digests de candidato/contrato y manejo determinista de regresiones causales vs observaciones tardías.
  - Separación física en `sdd-verify` entre los pipelines de Discovery y Targeted Recheck, con `RETURN` explícito tras finalizar la verificación dirigida de hallazgos congelados.
  - Creación e integración del módulo `focused-tdd.md` en `sdd-apply` soportando 3 modos de TDD (`STRICT`, `FOCUSED`, `STANDARD`).
  - Corrección de la duplicación de reglas en la transformación del target Codex (`scripts/lib/target-transform.js`), evitando inyectar contenido de reglas en `agent.md` cuando la estrategia es `to-agents-md`.
  - Migración de la configuración legacy `strict_tdd: true` a `testing.tdd_mode: focused` en `openspec/config.yaml`.
  - Eliminación de la contradicción en `strict-tdd.md` sobre la ejecución de tests tras el lote completo de refactorización.

## [2.42.8] - 2026-08-10

### Changed
- **Reestructuración de Arquitectura TDD, Bounded Lineage y Codex Target**:
  - Desacoplamiento de `strict_tdd: true` implícito por detección de test runner en `sdd-init`, estableciendo el modelo por niveles `testing.tdd_mode` (`standard`, `focused`, `strict`) según escala (`solo` → `standard`, `team` → `focused`, `enterprise` → `strict`).
  - Triangulación y refactorización condicional en `strict-tdd.md` eliminando microciclos excesivos y ejecutando pruebas tras el lote de refactor completo.
  - Exclusión explícita en `tdd-workflow` cuando el ciclo de cambio SDD se encuentra activo.
  - Implementación de `Bounded Verify Lineage` en `sdd-verify`, acotando las re-verificaciones tras `sdd-apply` al chequeo dirigido de hallazgos congelados en `state.yaml` y marcando nuevos problemas como `late_observation` no bloqueantes.
  - Corrección de la estrategia de reglas del target Codex a `to-agents-md` acorde al ADR-001, sintetizando el archivo `AGENTS.md` a nivel raíz y manteniendo el orquestador por debajo de 500 líneas.

## [2.42.7] - 2026-08-10

### Fixed
- **Remediación de Preparación y Cierre de Contratos K3** (`k3-readiness-remediation`):
  - Alineación de la validación de Candidate v2 con el vocabulario fail-closed (`exact`, `changed`, `ambiguous` y `unknown`).
  - Definición explícita de la semántica predecesor/sucesor impidiendo que un Candidate modificado permanezca marcado como `exact`.
  - Inclusión de fixtures de prueba para enlaces simbólicos, rutas sensibles a mayúsculas/minúsculas, proyecciones y separación de identidades.
  - Verificación de la disponibilidad de esquemas y APIs K3 en todas las distribuciones en `dist/`.
  - Reconciliación transaccional de estados de archivo y promoción de decisiones arquitectónicas (`docs/adr/adr-20260809-001` a `004`).

## [2.42.6] - 2026-08-08

### Fixed
- **Endurecimiento de Tipo String en `freezeCandidate` diffText**:
  - Validación explícita de tipo `string` para la propiedad opcional `diffText` en `freezeCandidate`, rechazando valores no-string fail-closed con `TypeError`.
  - Cobertura de prueba unitaria verificando el rechazo de objetos o tipos no-string en `diffText`.

## [2.42.5] - 2026-08-08

### Fixed
- **Integridad de Autodeclaración de SourceSnapshot y Garantía de Esquema en freezeCandidate**:
  - Verificación en `validateWorkOrderBinding` de la autoconsistencia del `source_snapshot_id` declarado dentro del propio registro `sourceSnapshot` contra su digest recomputado, retornando el código de razón específico `SOURCE_SNAPSHOT_ID_MISMATCH` cuando difieren.
  - Validación de patrón `^sha256:[a-f0-9]{64}$` y `minLength: 1` en `schemas/kernel/source-snapshot/v1.schema.json`.
  - Validación estricta de elementos de `paths` (strings no vacíos) en `freezeCandidate` e inyección de un guard de invariante final (`validateCandidateV2`) garantizando que todo resultado de `freezeCandidate` sea siempre schema-valid Candidate v2.
  - Pruebas adversariales adicionales para verificación de autoconsistencia de SourceSnapshot e invariante de freezeCandidate.

## [2.42.4] - 2026-08-08

### Fixed
- **Corrección de Cierre Contractual de Validación de Schemas K3 y Endurecimiento de Candidates**:
  - Eliminación de la mutación/reparación previa de payloads en `validateSourceSnapshotV1`, `validateWorkOrderSchema` y `validateWorkResultV1`, garantizando validación pura sobre el objeto original recibido.
  - Ejecución incondicional de validación de esquema JSON en `validateIdentityKind` para las entidades primarias (`SourceSnapshot`, `WorkOrder`, `WorkResult` y `Candidate`), eliminando el bypass cuando la propiedad `kind` estaba presente.
  - Endurecimiento estricto de `computeCandidateId` para exigir propiedades canónicas K3 (`repository_id`, `projection` `workspace|staged`, `base_tree`, `candidate_tree`, `diff_hash`, `paths` arreglo de strings, `changed_paths_modes_digest`).
  - Cobertura de pruebas unitarias y adversariales adicionales verificando el comportamiento fail-closed ante payloads sin reparar.

## [2.42.3] - 2026-08-08

### Fixed
- **Remediación Acumulativa de Schemas y Bindings Criptográficos K3** (`k3-cumulative-schema-binding-remediation`):
  - Ejecución obligatoria de validación JSON Schema dentro de los gates de binding `validateWorkOrderBinding` (`SourceSnapshot` v1 y `WorkOrder` v2) y `validateWorkResultBinding` (`WorkOrder` v2 y `WorkResult` v1) previa a la recomputación criptográfica.
  - Validación estructural contra JSON Schema v1 en `validateIdentityKind` para objetos `SourceSnapshot` y `WorkResult` sin propiedad `kind` (v1 des-kinded), rechazando objetos vacíos o malformados como `{}` fail-closed.
  - Validación profunda de tipos y formatos de propiedades anidadas en `computeWorkOrderId` (`ownership` owner/mode, `budget` campos numéricos, `dependencies` ítems sha256) y `computeWorkResultId` (`patch` string, `commands` ítems, `logs` ítems, `filesystem_inventory` ítems).
  - Limpieza de la tabla `EXPECTED_KINDS` en `validateIdentityKind` para restricción estricta de `Candidate` a `"candidate/v2"` y `WorkOrder` a `"work-order/v2"`.
  - Inclusión de 58 pruebas TDD unitarias y adversariales garantizando 0 errores y 0 advertencias en todo el sistema.

## [2.42.2] - 2026-08-08

### Fixed
- **Remediación Estricta de Binding y Schemas K3** (`k3-strict-schema-binding-remediation`):
  - Validación de forma estricta sin coerción silenciosa a valores vacíos (`""`, `[]`, `{}`) en las funciones de cómputo de identidades K3 (`computeSourceSnapshotId`, `computeWorkOrderId`, `computeWorkResultId`).
  - Validación acumulativa de contrato y digest (`schema válido ∧ kind/version válido ∧ ID recomputado == ID declarado`) en las puertas de binding `validateWorkOrderBinding` y `validateWorkResultBinding`.
  - Discriminación coherente de tipos v1 permitiendo propiedad `kind` opcional en los schemas `source-snapshot/v1` y `work-result/v1`.
  - Refinamiento de la baseline de inventario `K1_SCHEMA_BASELINE` excluyendo manifiestos evolutivos de registro (`manifest.json` y `contract-claims.json`).
  - Cobertura completa de 10 pruebas adversariales TDD verificando el comportamiento fail-closed ante manipulación de datos o esquemas parciales.

## [2.42.1] - 2026-08-07

### Fixed
- **Cierre de Límites de Identidades K3 y Publicación Canónica v2** (`k3-identities-boundary-closure`):
  - Gate de congelado `INVALID_FROZEN_CANDIDATE` en `evaluateCandidateRelation` rechazando baselines o targets no congelados o inválidos antes de evaluar relación.
  - Discriminación positiva cerrada por tabla `EXPECTED_KINDS` en `validateIdentityKind` fallando ante kinds ausentes o incompatibles.
  - Recomputación criptográfica completa en `validateWorkOrderBinding` y `validateWorkResultBinding` verificando payloads declarados contra digests de origen.
  - Publicación de schemas v2 en rutas canónicas `schemas/kernel/candidate/v2.schema.json` y `schemas/kernel/work-order/v2.schema.json` con id estable `ospec://schemas/kernel/candidate/v2` y `ospec://schemas/kernel/work-order/v2`.
  - Restauración exacta de bytes y pins `K1_SCHEMA_BASELINE` era `02e97a5` para `candidate/v1` y `work-order/v1`.
  - Dominio digest `work-order/v2` para WorkOrder v2 con aislamiento respecto a `work-order/v1`.
  - Promoción de 5 Decisiones de Arquitectura (`ADR-001` a `ADR-005`) en `docs/adr/`.

## [2.42.0] - 2026-08-07

### Added
- **Remediación de Identidades de Ejecución K3 y Versionado de Schemas v2** (`k3-identities-remediation`):
  - Schemas JSON v2 con discriminador de tipo explícito (`kind` const): `schemas/kernel/candidate-v2/v2.schema.json` (`kind: "candidate/v2"`) y `schemas/kernel/work-order-v2/v2.schema.json` (`kind: "work-order/v2"`).
  - Inmutabilidad absoluta de la baseline K1 (`candidate/v1.schema.json`, `work-order/v1.schema.json` y `K1_SCHEMA_BASELINE` preservados al 100%).
  - Constructor exclusivo `freezeCandidate()` para `candidate/v2` con desambiguación estricta entre `diffText` (cadena cruda procesada como digest SHA-256) y `diff_hash` (digest verificado), rechazando valores vacíos o contradictorios.
  - Payloads canónicos completos en `computeWorkOrderId` (incluyendo `dependencies`, `ownership`, `required_evidence`).
  - Validaciones de binding fail-closed `validateWorkOrderBinding()` y `validateWorkResultBinding()`.
  - Recálculo determinista de digests en `evaluateCandidateRelation()`, ignorando el `candidate_id` declarado para detectar spoofing y retornar `DECLARED_ID_MISMATCH` (`relation: "unknown"`, `action: "stop"`).
  - Discriminación cerrada por schema/kind en `validateIdentityKind()` y regla positiva para `EvaluationAttestation` y `DeliveryAuthorization` (exigiendo `CandidateId` sintácticamente válido `sha256:<64 hex>`).
  - Suite de 14 pruebas adversariales verificando inmunidad ante suplantación de identidades, alteración de payloads congelados y alias de tipos.

## [2.41.0] - 2026-08-07

### Added
- **K3: Identidades de ejecución y Candidate freeze** (`k3-identities-candidate-freeze`):
  - Cuatro identidades de ejecución con digests SHA-256 domain-prefixed: `SourceSnapshotId`, `WorkOrderId`, `WorkResultId`, `CandidateId`.
  - Schemas JSON estables `source-snapshot/v1` y `work-result/v1` bajo `schemas/kernel/`.
  - Extensión de `candidate/v1.schema.json` con campos de freeze (modos, untracked, predecessor, relación).
  - Campo requerido `source_snapshot_id` en `work-order/v1.schema.json`.
  - Módulo `scripts/lib/execution-identities/index.js` con funciones `computeSourceSnapshotId`, `computeWorkOrderId`, `computeWorkResultId`, `computeCandidateId`, `freezeCandidate`, `evaluateCandidateRelation`, `validateIdentityKind`.
  - Candidate freeze restringido a proyecciones `workspace` | `staged` con digest de modos de archivo y untracked intencionados.
  - Evaluación fail-closed de relación inicial Candidate: `exact`, `changed`, `ambiguous`, `unknown`.
  - Guardas no-aliasing y rechazo de targets mutables para identidades de ejecución.
  - Validación de inputs null/undefined en todas las funciones compute (TypeError guards).
  - Validación de baseline ambiguo/unknown en `evaluateCandidateRelation`.
  - Familias `source-snapshot` y `work-result` registradas en `manifest.json` y `contract-claims.json`.
  - Fixtures de validación (válidos e inválidos) para los 4 schemas.
  - Suite de tests con Strict TDD: 8 tests de ejecución-identidades + fixtures de schema.

## [2.40.11] - 2026-08-07

### Fixed
- **Recuperación fail-closed ante candados stale (`stale-lock-recovery-required`)**: Eliminado el borrado/renombrado automático inseguro de candados caducados en `FileSystemStore.withFileLock`. Al detectar un `.lock` caducado perteneciente a un proceso extinto, `withFileLock` falla cerrado lanzando `stale-lock-recovery-required`.
- **Verificación determinista de exclusión mutua single-writer**: Añadida prueba determinista con barrera `Promise.all` verificando que el número máximo de ejecuciones concurrentes dentro de la sección crítica es estrictamente 1 (`maximumActive === 1`), garantizando la prevención de carreras TOCTOU y escrituras concurrentes.

## [2.40.10] - 2026-08-07

### Fixed
- **Eliminación del puente `setRunKernelOperation` / `runKernelOperation` de `internal/permit-authority.js`**: Removidas las funciones del export de `internal/permit-authority.js` y `index.js`. `runKernelOperation` permanece como función lexical y estrictamente privada dentro de `lifecycle-kernel/index.js`.
- **Eliminación de self-grant en `minimal-kernel-harness.js`**: Removido `runKernelOperation` aceptando `permitLedger` y sustituidas todas las llamadas en el harness por `createKernelRuntime` directo.
- **Estrategia atómica Quarantined Rename en `FileSystemStore`**: Reemplazada la reapertura `"r+"` por la operación atómica del sistema `fs.rename(lockPath, quarantinePath)`. En POSIX y Windows, exactamente un scavenger atómicamente renombra el candado caducado, eliminando completamente la corrupción de bytes nulos (`\0`) por desalineación de offset de archivo y resolviendo la condición de carrera TOCTOU.

## [2.40.9] - 2026-08-07

### Fixed
- **Encapsulación estricta de `permitIssuer` en `createKernelRuntime`**: Eliminada la opción `options.permitIssuer` y la propiedad accesor `permitIssuer` del runtime de producción en `lifecycle-kernel/index.js`. `createKernelRuntime` genera y mantiene `permitIssuer` dentro de su closure privada.
- **Remoción de bypass en `minimal-kernel-harness.js`**: El harness ya no inyecta `input.permitLedger` en `createKernelRuntime`.
- **Composición aislada para tests**: Creado `createTestKernelRuntime` en `scripts/lib/test-support/permit-test-helpers.js` para permitir la inyección controlada de issuers en suites de pruebas unitarias sin contaminar el runtime de producción.
- **Takeover atómico de candados stale**: `FileSystemStore.withFileLock` abre `.lock` en modo `"r+"`, verifica que `ownerToken` bajo el handle coincida con el token caducado del proceso extinto, trunca e instala el nuevo payload atómicamente antes de retornar el handle, eliminando la carrera TOCTOU.

## [2.40.8] - 2026-08-06

### Fixed
- **Aislamiento estricto de `permitIssuer` en `KernelRuntime`**: `KernelRuntime.runOperation` descarta incondicionalmente cualquier `permitLedger` proporcionado por el caller en los argumentos de entrada y utiliza exclusivamente su `permitIssuer` privado interno.
- **Propagación de fallo backend CAS en `AuthorityStore`**: `AuthorityStore.compareAndSwapLocked` inspecciona el resultado de `entry.inner.commit(...)` tanto en el flujo estándar como en el de curado convergente, propagando inmediatamente respuestas no exitosas (como `cas-conflict`) sin alterar el `authority` local ni los baselines.
- **Protección de liveness en stale lockfiles**: `FileSystemStore.withFileLock` verifica la actividad del proceso propietario (`isPidAlive`) antes de eliminar candados `.lock` por caducidad, evitando robo de candados activos en operaciones de larga duración.
- **Pruebas de concurrencia a nivel `AuthorityStore`**: Pruebas de integración con `Promise.all` sobre instancias de `AuthorityStore` compitiendo sobre un mismo `FileSystemStore`, verificando el comportamiento end-to-end de 1 ganador y 1 `cas-conflict`.

## [2.40.7] - 2026-08-06

### Fixed
- **Encapsulación completa de la superficie de autoridad**: Des-exportación de `_internalCreateIssuer`, `mintOperationPermit`, `issueOperationPermit`, `isPermitAuthorityIssuer` y `runKernelOperation` de las interfaces públicas de producción (`permits.js`, `lifecycle-kernel/index.js`). `createKernelRuntime(options)` es el único punto de entrada público. Las funciones internas de permit authority residen en `lifecycle-kernel/internal/permit-authority.js`.
- **Módulo de soporte de pruebas aislado**: Creación de `scripts/lib/test-support/permit-test-helpers.js` con helpers de minteo directo para suites de test, sin re-exportación en módulos de producción.
- **Verificación de `expectedRevision` en CAS backend**: `AuthorityStore.compareAndSwap` propaga `expectedRevision: currentRevision` a `entry.inner.commit(...)` tanto en la ruta CAS normal como en la ruta de curado convergente (heal). `FileSystemStore.commit(...)` verifica `expectedRevision === currentRevision` bajo `withFileLock` y retorna `{ ok: false, code: "cas-conflict" }` si no coincide.
- **Fail-closed en `FileSystemStore.load()`**: Cuando el archivo principal y el `.bak` están ausentes, lanza error con código `authority-head-not-found` en lugar de reinicializar silenciosamente, salvo que se proporcione explícitamente `initializeIfMissing: true`.
- **Lockfile con token de propietario JSON**: `withFileLock` escribe `{ ownerToken, pid, timestamp }` en el archivo `.lock` y solo lo desvincula en `finally` si el `ownerToken` coincide con el del proceso actual, previniendo la eliminación accidental de candados ajenos.
- **Suite adversarial y de concurrencia**: Tests de no-filtración de superficie pública, carrera concurrente con barrera de sincronización (`Promise.all`, 2 instancias leen R0 antes de commit), fail-closed sin archivos, y seguridad de token de propietario.
## [2.40.6] - 2026-08-06

### Fixed
- **Encapsulación total en Kernel Runtime**: Eliminación completa de accesores públicos (`getPrivateIssuer`, `_createPermitAuthorityIssuerInternal`). `createKernelRuntime(options)` actúa como el único punto de entrada con closure privado que protege la capacidad de emisión de permisos.
- **Sanación convergente CAS durable**: `AuthorityStore.compareAndSwap` invoca explícitamente `inner.commit(...)` al curar el authority bag en el camino convergente, garantizando que los permisos consumidos y receipts persistan en disco tras un reinicio.
- **CAS multi-instancia cruzado**: `FileSystemStore` implementa `withFileLock` (archivo `.lock` con reintentos y expiración de stale locks) y comprobación de revisión en disco antes del commit. Dos instancias concurrentes sobre la misma revisión resultan en exactamente un éxito y un conflicto `cas-conflict`.
- **Recuperación resiliente en Windows**: `FileSystemStore.load()` inspecciona y restaura automáticamente desde archivos de respaldo `.bak` cuando la ruta principal devuelva `ENOENT`, evitando reinicializaciones accidentales del lifecycle.
- **Vinculación de revisión post-CAS en Receipt**: `OperationReceipt.revision` se vincula a la revisión ganadora post-CAS `R1` (en lugar de la previa `R0`).

## [2.40.5] - 2026-08-06

### Fixed
- **Encapsulación estricta del Permit Issuer**: Eliminación de `getPermitIssuer()` de la interfaz pública de `AuthorityStore`. Remoción de `PERMIT_AUTHORITY_ISSUER` y `createPermitAuthorityIssuer` de las exportaciones públicas, y reemplazo del `Symbol.for` global por un `Symbol` privado a nivel de módulo (`STORE_ISSUERS` WeakMap), impidiendo que llamantes externos obtengan o falsifiquen la capacidad emisora.
- **Registro CAS atómico unificado y durabilidad crash-safe**: `AuthorityStore` persiste la tupla completa de 4 elementos `{ state, journal, authority, budgets }` como una sola unidad atómica durante el CAS. `FileSystemStore` implementa secuencia atómica en 4 pasos (escritura en archivo temporal -> `fsync` de archivo -> renombrado atómico `renameSync` -> `fsync` de directorio padre) garantizando recuperación consistente tras un reinicio de proceso sin requerir la invocación manual de `snapshot()`.
- **Cierre 4R auditable**: Re-certificación auditable de las 4 dimensiones de revisión (`risk`, `resilience`, `reliability`, `readability`) con estado `approved`.

## [2.40.4] - 2026-08-06

### Fixed
- **Issuer capability**: `createPermitLedger()` es reader-only; solo `createPermitAuthorityIssuer()` (propiedad del Authority Store) puede registrar offers/decisions y emitir permits. `runKernelOperation` rechaza ledgers ajenos (`issuer-capability-required`).
- **Replay ligado al intent persistido**: la authority bag guarda `operation_intent_digest` / digests completos; `findReplayReceipt` compara contra el registro almacenado, no contra el permit presentado por el caller.
- **IDs no reciclables**: `permit_id` / offer / decision usan UUID; restart no colisiona con IDs consumidos.
- **CAS atómico**: mutex por subject; authority bag se publica solo tras `inner.commit` exitoso; `computeRevision` incluye `authority_root_digest`.
- **Oráculos semánticos**: `enforced` exige marcadores por capability (`execution_id`, `worker_id`, `tool`, `answered`+correlation, `authorizes_delivery===false`); no-op/`{}` → `partial`.

### Docs
- Changelog de hardening durable-authority + semantic oracles (pre-K3).

## [2.40.3] - 2026-08-06

### Fixed
- **Issuer sin DTOs fabricados**: `issueOperationPermit` exige `offer_id` + `decision_id|rule_id` registrados en el ledger runtime (`registerTransitionOffer` / `registerPolicyDecision` / `registerHumanDecision` / `registerKernelRule`); DTOs inventados → `issuer-fabricated-decision`.
- **Probes ejecutados para `enforced`**: `createClaudeHostAdapter` es async y marca `enforced` solo tras observar un `TransportOutcome` real vía `invokeTransportAsync`; `liveProbes` declarativos ya no autorizan.
- **Promise anidada rechazada**: handlers Claude hacen `await` de primitives; `invokeTransportAsync` asienta thenables en `value` y clasifica rechazo como `ok:false` (sin falso éxito).

### Docs
- Changelog de hardening pre-K3 (authority provenance + live probes + async settlement).

## [2.40.2] - 2026-08-05

### Fixed
- **CapabilityProof live bind**: `verifyCapabilityProof` exige identidad viva (`expectedAdapterId/Version`, `expectedHostRuntimeVersion`, `expectedProbeDigest`); el headless ya no rellena el digest desde `proof.probe_digest`.
- **Claude `enforced` honesto**: solo con primitiva real + live probe + digest independiente; sin primitiva → `unavailable|instructional|partial`.
- **Transports async seguros**: `invokeTransportAsync` / `classifyTransportFailure` compartidos; rechazo de Promise → `ok:false`; settlement del invoke tras timeout/cancel (sin `unhandledRejection`).
- **Fault matrix vía ports**: fallos atraviesan el adapter con wrappers + invoke async (no solo inject sintético).
- **Deep-freeze de ports** en `createHostAdapter`; schemas aditivos `transport-request|outcome|failure` v1.
- **W4 harness-alone**: test negativo runtime de cobertura incompleta sin Headless peer.

### Docs
- Specs baseline deltas en capability-proof, host-capabilities-contract, reference-host-adapter, headless-conformance-host, kernel-contract-schemas, minimal-kernel-harness, lifecycle-kernel-runtime.
- ADRs `adr-20260805-007`…`009`; change archivado en `openspec/changes/archive/2026-08-05-k2a-1-live-capability-probes-async-transports/`.
- Roadmap: k2a-1 `done`; K3 `next-eligible`.

## [2.40.1] - 2026-08-05

### Fixed
- **K2.1b permit issuance**: `runKernelOperation` deja de auto-mintear (`mintPermit` default `false`); issuer controlado `issueOperationPermit` (TransitionOffer + PolicyDecision|HumanDecision|KernelRule + `expected_revision`).
- **Consume atómico**: permit consumed + `OperationReceipt` co-commiteados en la misma revisión CAS que state/journal (authority bag); sin receipt efímero post-CAS.
- **4R remediation**: CAS convergente co-escribe bag o fail-closed; bag materializado antes de `inner.commit` con rollback; `mintOperationPermit` fuera de la API pública; exact-replay liga `arguments_digest`; `permit-reuse` consulta bag; `persistJournal` respeta `commitJournal` `ok:false`.

### Docs
- Roadmap quick-path: deja de decir bare `Ejecutar K2a → K3` (WARNING5).
- Specs baseline deltas en `operation-permits`, `authority-store`, `lifecycle-kernel-runtime`, harness/model/canon.
- ADRs `adr-20260805-005`…`006`; change archivado en `openspec/changes/archive/2026-08-05-k2-1b-permit-issuance-atomic-consume/`.

## [2.40.0] - 2026-08-05

### Added
- **K2a Host Capabilities Contract**: `HostCapabilities` con estados cerrados `enforced|partial|instructional|unavailable` y cinco transports (`Execution`, `Question`, `Worker`, `ToolExecution`, `DeliveryGate`) sin autoridad de lifecycle/CAS/permit.
- **CapabilityProof**: prueba reproducible (`adapter_version`, `host_version`, `fixture`, `evidence_digest`) requerida antes de `enforced`; digests canónicos sin timestamps.
- **Headless Conformance Host**: peer del Minimal Kernel Harness con fault matrix (timeout/cancel/worker-fail/interrupt), rechazo de adapters que dupliquen lifecycle/Graph, y outcomes fail-closed.
- **Reference adapter Claude Code**: único adapter real activado; registry con stubs inactivos para el resto (expansión en K11a).
- **Schemas / model**: ocho familias JSON Schema K2a, `host-boundary` + scope-guard, seis checkers de modelo y peer wiring del harness.

### Fixed
- **4R remediation**: denylist de autoridad completa (aliases snake_case), `invokePort` con catch estructurado, `pass` exige `ok===true` sin fault, helper legible `selectEnforcementFailureReason`.

### Docs
- Specs baseline nuevas: `host-capabilities-contract`, `capability-proof`, `headless-conformance-host`, `reference-host-adapter` + deltas en runtime/harness/schemas/canon/model.
- ADRs `adr-20260805-001`…`004`; change archivado en `openspec/changes/archive/2026-08-04-k2a-headless-conformance-host/`.

## [2.39.0] - 2026-08-04

### Added
- **K2.1 Authority Store**: CAS obligatorio (`compareAndSwap`) con revisión `state+journal`, durabilidad mid-op vía `commitJournal` y ancla por-writer (`mid_op_ticket`) que cierra recycle S0→S1→S0 y forge ajeno.
- **OperationPermit / OperationReceipt**: ledger runtime-owned; `TransitionOffer` nunca autoriza; receipt distinto de `receipt/v1`; binding de operation/subject/args al ledger.
- **Effect semantics**: clases cerradas `pure|idempotent-keyed|probeable|compensatable|irreversible`; irreversible ambiguo → `decide|stop` sin retry ciego; interrupt en `executing` persiste `unknown`.
- **Harness / model / schemas**: fault matrix K2.1 (CAS/stale/reuse/irreversible), 7 checkers ejecutables, familias `operation-permit`, `operation-receipt`, `effect-class`.

### Fixed
- **4R remediation**: 8 hallazgos bloqueantes resueltos (ticket mid-op, authorize binding, interrupt unknown, tests mid-op, rename semántico, permit↔operation).

### Docs
- Specs baseline: `authority-store`, `operation-permits`, `effect-semantics` + deltas en runtime/harness/model/schemas/canon.
- ADRs `adr-20260804-001`…`004`; change archivado en `openspec/changes/archive/2026-08-04-k2-1-authority-store-permits/`.

## [2.38.0] - 2026-08-04

### Added
- **K2 Lifecycle Kernel**: núcleo funcional / shell imperativo con digest de estado, registro de operaciones, reducer puro, selector de transiciones, journal con idempotencia/reconciliación, eventos derivados no autoritativos y recovery honesty.
- **Minimal Kernel Harness**: API pública determinista con store/executor/clock inyectados, matriz de interrupción, snapshot round-trip y halt en `decide` sin auto-aprobación.
- **Model-based conformance**: exploración acotada en Node con 8 invariantes ejecutables, ports opacos (`SubjectId`/`AuthorityToken`/`BudgetRef`/`PolicyRef`), manifest diferido y replay de contraejemplos vía harness.
- **Parity de superficie runtime**: proyecciones humana/negociada derivadas de la misma transición K2; command honesty contra dead-ends.
- **Bridges de compatibilidad**: routing, review-lineage y archive consumen operaciones K2 sin segundo reducer ni romper historiales.

### Fixed
- **Fail-closed de effects**: `{ok:false}` y outcomes ambiguos no avanzan estado; journal `failed`/`unknown` con resume `reconciliation-required`; `started` solo reintenta con barrera pre-effect.
- **K1 scope-guard**: rutas sucesoras K2 excluidas del inventario congelado K1 sin debilitar el allowlist K1.
- **Durabilidad de journal**: `commitJournal` obligatorio en mutaciones; `effectExecutor` requerido salvo `status`.

### Docs
- Specs baseline: `lifecycle-kernel-runtime`, `minimal-kernel-harness`, `lifecycle-model-conformance` y delta `transition-surface-parity` (REQ-006/007).
- Change archivado en `openspec/changes/archive/2026-08-04-k2-lifecycle-kernel/`.

## [2.37.2] - 2026-08-03

### Fixed
- **Cursor hooks / Task**: el launcher degrada `permissionDecision: ask` a `allow` + mensaje advisory en hosts Cursor (`preToolUse`, `beforeShellExecution`, `beforeReadFile`, `subagentStart`), porque Cursor no implementa `ask` y abortaba el despacho de subagentes con error fatal.
- **Install Cursor**: al sincronizar `hooks.json`, cablea `preToolUse`/`subagentStart` (y `preCompact` cuando aplica) a partir de los eventos ya generados; `validate-cursor` acepta esos eventos.

## [2.37.1] - 2026-08-03

### Fixed
- **Instalación completa y rollback (Targets)**: Completa la sincronización de artefactos gestionados y aplica rollback transaccional ante fallos tardíos, restaurando bytes y permisos, retirando altas MCP parciales y limpiando directorios nuevos sin alterar archivos del usuario.
- **Validación binaria fail-closed (Copilot y Cursor)**: Distingue contenido binario real de texto por su contenido, exige el ejecutable nativo requerido y convierte errores, carreras y artefactos ilegibles del filesystem en fallos de validación explícitos.

### Changed
- **Idempotencia real (Codex y Cursor)**: Las reinstalaciones convergen sin duplicar agentes, hooks o MCP, preservan configuración y autenticación del usuario, y mantienen sin cambios los digests de los árboles gestionados.
- **Evidencia de verificación (Setup de targets)**: Valida 127 pruebas focales y una suite global con 1.734 pruebas aprobadas, 2 omitidas y 0 fallos; cobertura combinada de 89,41% en líneas, 84,64% en ramas y 95,35% en funciones.

## [2.37.0] - 2026-08-03

### Added
- **K1 contract suite**: Árbol `schemas/kernel/` versionado (`$id` `ospec://…/v1`) con 12 familias, fixtures válidos/inválidos, aliases de migración y emission claims.
- **Canon de autoridad y clasificación**: `authority-canon`, clasificador con hard floors por evidencia (migration/auth/API pública/Repair/Direct), fingerprint `stableSerialize`+SHA-256 y reasons estables; sin cablear routing fixed.
- **Transición y paridad de superficies**: `next_transition` (`execute|collect|decide|stop`) con tokens/`command` cuando aplica, y paridad material entre proyección humana y envelope negociado.
- **Checkers CI K1**: cuatro checkers en `contract-lint` (schema-compat, emission, prose-authority, maturity) registrados en `DEFAULT_REGISTRY`.
- **Baselines OpenSpec**: dominios `harness-authority-canon`, `kernel-contract-schemas`, `change-classification`, `transition-surface-parity` y delta `contract-lint` (REQ-008…011); ADRs 20260803-001…004.

### Fixed
- **Validador JSON Schema dep-free**: `schema===false` rechaza toda instancia; schemas no-objeto fallan cerrado (no false-valid).
- **Cobertura execute-token**: tests RED para argumentos `execute` sin `token` o solo whitespace.

### Docs
- Madurez `{implemented|target|experimental}` en arquitectura del harness; change archivado en `openspec/changes/archive/2026-08-03-k1-contract-suite/`.

## [2.36.0] - 2026-07-31

### Added
- **Baseline fixed-policy canónica (PR #74)**: Publica la política de referencia 9/9 con identidad, provenance y métricas comparables; la publicación es atómica y fail-closed, mientras el smoke 3/3 se mantiene como diagnóstico. Verificación: 68/68 focales, 17/17 ciclos y 34/34 bindings.

### Security
- **Receipts Strict TDD runtime autenticados por contenido (PR #73)**: Rechaza de forma fail-closed tampering, traversal y symlinks, y preserva los bytes raw en Windows. Verificación: 33/33 pruebas focales y suite global verde.

### Fixed
- **Cierre del gate 4R (Harness)**: Corrige los contratos de diffs Git canónicos para archivos vacíos y del envelope completo del generalista. Las pruebas focales y relacionadas, además de la suite global, quedaron verdes tras ambos fixes.

### Changed
- **Política agente→tier canónica (PR #72)**: Establece `models.yaml` como única fuente de política, conserva las invariantes estructurales del resolver, reasigna `sdd-propose` al tier `default` y alinea documentación, specs, fixtures y contratos.
- **Roadmap del harness**: Reorienta las prioridades hacia el kernel determinista y Graph IR.

### Docs
- **Trazabilidad SDD de fixed-policy**: El cambio, ejecutado con TDD estricto y gate 4R, cerró con PASS de 16/16 escenarios MUST; quedó archivado transaccionalmente en `openspec/changes/archive/2026-07-31-fixed-policy-reference-baseline/`, sincronizó `openspec/specs/orchestrator-evals/spec.md` y promovió `docs/adr/adr-20260731-001-publish-a-self-describing-fixed-policy-baseline.md`.

### Known limitations
- **Validación temporal del candidato**: Se conserva como advisory no bloqueante la falta de validación ISO-8601 de `candidate.generated_at`.

## [2.35.0] - 2026-07-26

### Added
- **Archive híbrido transaccional (O6A)**: `sdd-archive` emite `archive-plan.json` (Plan-and-Report); runtime determinista (`scripts/lib/archive-plan.js`, `scripts/lib/archive-transaction.js`, CLI `scripts/archive-transaction-run.js`) valida gates/fingerprints/hashes, stagea bajo `.ospec/archive-tx/{change}/`, compara bytes, hace commit atómico y borra el origen solo tras full match, con journal, rollback, recovery y receipt.
- **Baseline OpenSpec**: dominios nuevos `archive-plan-contract` y `archive-transaction-runtime`; deltas en `agents` (REQ-agents-008 → invocación de runtime con receipt) y `skills` (Plan-and-Report, Cost en receipt, fingerprints en preflight).
- **`renameWithFallback`**: export aditivo en `atomic-write.js` para rename de directorio con fallback Windows `EPERM`/`EEXIST`.

### Security
- **Path confinement fail-closed** en plan/CLI/runtime (`../`, absolutos, domain traversal).
- **Override de quality-gates** ligado al mismo approval o al subárbol `gates.quality-gates.override` (sin regex fail-open de documento completo).

### Changed
- Commit mid-flight con journal `committing`, retención de `.bak`/`created_by_tx` para rollback, `done` antes de `rm(origin)`, y fixtures FS de Compare A/B, kill/resume y rollback post-commit.
- Roadmap: O6A entregado; siguiente en ruta crítica **O2B** (baseline fixed-policy).

### Docs
- ADR `adr-20260726-001` … `adr-20260726-006` (staging/journal, validador puro, renameWithFallback, failure_reason vs plan codes, preflight runtime-owned, paridad Go N/A).
- Change archivado: `openspec/changes/archive/2026-07-26-hybrid-archive-transaction-runtime/`.

## [2.34.0] - 2026-07-25

### Added
- **Target nativo Cursor (sexto host)**: perfil `scripts/lib/target-profiles/cursor.js`, transform `to-mdc` / hooks camelCase / `readonly` en review-*, `toolMap` Cursor (`Read`, `Write`+`StrReplace`, `Grep`+`Glob`, `Shell`, `Task`) con degradación del ask-tool a chat estructurado.
- **Instalación generator-first**: `npm run build:cursor` → `dist/cursor`; `npm run setup:cursor` / `reload:cursor` → `scripts/configure/install-cursor.js` sincroniza `~/.cursor` expandiendo `__OSPEC_CURSOR_ROOT__`.
- **Validador y golden Cursor**: `validate-cursor.js`, fixtures `scripts/configure/__fixtures__/golden/cursor/`, matriz de seis targets en `check.js` / real-repo / parity.

### Changed
- **Baseline OpenSpec**: sincroniza deltas en `generator` (`REQ-generator-006`–`009`), `install` (`REQ-install-004`–`007`), `agents` (`REQ-agents-017`) y `hooks-runtime` (`REQ-hooks-runtime-001`).
- **Seguridad del instalador**: assert por destino (anti-symlink anidado), re-check pre-write, quote siempre en hooks, fail-closed si falta `hooks.json`, abort no-cero ante fallo parcial.

### Removed
- **`scripts/sync-cursor.js`**: retirado; `setup:cursor` ya no usa sync ad-hoc.

### Docs
- ADR `adr-20260725-006` … `adr-20260725-009` (to-mdc, sourceRoots AGENTS.md, frontmatter Cursor, instalador dedicado)
- Change archivado: `openspec/changes/archive/2026-07-25-cursor-native-target/`

## [2.33.0] - 2026-07-25

### Added
- **Fast path Strict TDD de evidencia (O4.2)**: reparación fail-closed limitada a gaps de formato con identidad de candidato congelada, allowlist de evidencia y un solo focal recheck.
- **Provenance histórica content-addressed**: modo `historical` autentica snapshots append-only bajo `.ospec/strict-tdd-historical/`; tampering, refs ausentes o corruptas fallan cerrado sin comparar bytes del working tree.
- **Política canónica de tiers en `models.yaml`**: partición SDD 5/6/6 y paridad de generación en los cinco targets; `enforceModelPolicy` deja de ser bypass público.

### Changed
- **Baseline OpenSpec**: sincroniza deltas en `agents` (`REQ-agents-016`), `routing` (`REQ-routing-006`), `skills` (`REQ-skills-008`), `generator` (`REQ-generator-005`) y `sdd-document` (`REQ-sdd-document-001`, tier `cheap`).
- **Cierre 4R remediation-v2**: el último slice `historical-provenance` de O4.2 pasa validación dirigida; lineage `approved` con `all-remediation-slices-passed`.

### Docs
- ADR `adr-20260725-003-structured-strict-tdd-evidence-is-authoritative`
- ADR `adr-20260725-004-freeze-evidence-remediation-in-independent-pure-reducer`
- ADR `adr-20260725-005-treat-models-yaml-as-canonical-model-tier-policy`
- Change archivado: `openspec/changes/archive/2026-07-25-strict-tdd-evidence-remediation-fast-path/`

## [2.32.0] - 2026-07-25

### Added
- **Remediación 4R por slices (remediation-v2)**: presupuestos y validación independientes por causa raíz; slices passed solo se reabren con evidencia de regresión atribuible (`impacted_slices`).
- **Migración determinista O4.2 / schema-v1**: partición aditiva e idempotente a slices; falla cerrada si `regression.detected: true` no trae impactos atribuibles.
- **Telemetría de phase-cost para 6 agentes review**: allowlist JS/Go alineada para el ciclo de revisión selectiva.

### Changed
- **`createSuccessor`**: exige `authority_kind` allowlisted (`new-candidate` | `new-scope` | `new-discovery-authority`) también sobre predecesores no migrados a v2.
- **`validateSliceCorrection`**: binding exclusivo al `active_slice_id` / `pending_correction.slice_id`; paridad fail-closed con v1 en outcomes y `regression.evidence`.
- **Baseline OpenSpec**: sincroniza deltas en `routing`, `agents`, `skills` y `hooks` tras archivar `review-remediation-slices`.

### Fixed
- Binding no acotado de `activeSlice` que permitía validar un slice ready no activo.
- Fail-open de validación v2 ante regression omitida o `detected:true` sin `impacted_slices`.

### Docs
- ADR `adr-20260725-001-independently-version-slice-remediation`
- ADR `adr-20260725-002-correction-authority-root-cause-slice-scoped`
- Change archivado: `openspec/changes/archive/2026-07-25-review-remediation-slices/`

## [2.31.0] - 2026-07-18

### Changed
- **[Escalado adaptativo de revisión] (Routing)**: Los cambios `normal` con 0 señales no despachan especialistas, con 1 o 2 ejecutan revisión dirigida y con 3 o 4 escalan a profundidad `strict` con cobertura 4R completa, sin descartar dimensiones positivas.
- **[Auditoría de profundidad y escalado] (Review gate)**: `scripts/lib/review-dimensions.js`, `scripts/lib/review-gate-state.js` y la baseline `openspec/specs/routing/spec.md` persisten la profundidad y el motivo determinista de escalado, conservando el generalista inicial, el fingerprint de evidencia y el linaje acotado.
- **[Trazabilidad SDD y verificación] (OpenSpec)**: El change archivado `review-signal-overflow-escalation`, ejecutado por la ruta `standard` con Strict TDD y compuerta 4R, sincroniza la baseline de routing y el ADR `adr-20260718-005-persist-explicit-review-depth-and-overflow-reason.md`; la verificación focal pasó 40/40 y la suite completa 1375/1377, con 2 skips ambientales y 0 fallos.

## [2.30.0] - 2026-07-18

### Added
- **Compuerta de revisión generalista (O5)**: Ejecuta una compuerta generalista de lectura exclusiva (`review-change`) antes de invocar a los especialistas, derivando la necesidad de despacho de forma estructurada.
- **Despacho selectivo de especialistas (O4)**: Limita la ejecución a un subconjunto de 0 a 2 dimensiones especialistas para cambios normales basándose en prioridades de evidencia deterministas, y los 4 especialistas para cambios de alto riesgo.
- **Máquinas de estado y linaje de revisión acotado (O4)**: Implementa reducciones puras en `review-gate-state.js` y `review-lineage.js` que congelan la génesis, el presupuesto de líneas y limitan las correcciones dirigidas a 3 intentos, previniendo bucles infinitos de revisión.
- **Paridad de targets en revisión**: Integra la compuerta generalista y validación de linaje en claude, vscode, github-copilot, opencode y codex.

### Fixed
- **Target VS Code**: el generador interpreta listas YAML multilínea y entradas estructuradas de `models.yaml`, incrustando los modelos configurados sin producir `[object Object]`.
- **Binding O1 en Windows**: las comprobaciones de identidad de archivos toleran la diferencia de `dev` entre `lstat` y `fstat`, manteniendo la validación del inode y del contenido del transcript `codex-events`.

### Tests
- **Verificación del hotfix y linaje**: `npm test` completó todos los checks con 0 errores y 0 warnings.

## [2.29.1] - 2026-07-15

### Fixed
- **Telemetría de costes por fase**: el runtime Go normaliza los eventos
  `token_count` del host, mantiene índices globales entre relanzamientos y
  evita ejecutar callbacks sin adquirir el lock.
- **Persistencia de artefactos**: la telemetría phase-cost se conserva durante
  las pruebas y el change archivado incluye el bloque Cost agregado por fase.

## [2.29.0] - 2026-07-15

### Added
- **Clarify condicional (O3)**: `sdd-spec` emite señales estructuradas de ambigüedad y el
  orquestador solo despacha `sdd-clarify` cuando alguna lo justifica; una spec estándar
  bien definida continúa directamente a diseño.
- **Envelopes fail-closed por fase**: la validación rechaza señales ausentes o mal tipadas
  en resultados exitosos de `sdd-spec` antes de persistir estado o despachar fases
  posteriores, sin romper el fallback de envelopes genéricos.

### Changed
- **Paridad del contrato en runtimes y targets**: JavaScript y Go aplican el mismo orden
  determinista de validación, y los cinco targets generados preservan la decisión
  condicional de clarify.
- **Trazabilidad SDD y remediación 4R acotada**: el change
  `make-clarify-conditional` cerró 20/20 tareas y 11/11 escenarios; los hallazgos de
  Reliability se corrigieron y revalidaron sin reabrir reviewers sin hallazgos.

### Tests
- **Verificación final**: `npm test` pasó 1306/1308 pruebas con 2 skips esperados y
  `go test -count=1 ./...` pasó los 9/9 paquetes.

## [2.28.0] - 2026-07-14

### Added
- **Configuración de agentes (Codex target)**: Soporte para la emisión del parámetro `model_verbosity` en los TOML de agentes de Codex, permitiendo el control fino de la verbosidad de salida de los modelos según la configuración de tiers en `models.yaml`.
- **Reconciliación global de especificaciones (SDD Reconcile)**: Ejecución de la fase de reconciliación global (`sdd-reconcile`) sobre los 8 dominios con desviaciones detectadas (`routing`, `skill-registry`, `install`, `generator`, `hooks`, `skills`, `agents`, `sdd-document`), sincronizando de forma aditiva las especificaciones con los cambios de código y actualizando el registro en `manifest.md`.

## [2.27.0] - 2026-07-14

### Added
- **Benchmark de cambios de referencia (O2)**: catálogo canónico de nueve perfiles,
  runner con métricas run-level, identidad fuerte de cache, recuperación offline y
  publicación atómica de la baseline solo cuando existe evidencia comparable 3/3.
- **Evidencia diagnóstica y seguimiento operativo**: conserva observaciones no
  comparables fuera de la baseline y documenta la separación entre infraestructura
  verificable y ejecución live posterior.

## [2.26.0] - 2026-07-12

### Added
- **Telemetría de coste por dispatch (fase O1)**: Registro de métricas detalladas de tokens (prompt, artefactos, salidas de herramientas y salida de modelos), duración en milisegundos, tier del modelo, estado de relanzamiento y timestamp en `phase-costs.jsonl`. Garantiza paridad entre las implementaciones de JS y Go y aislamiento frente a fallos de I/O.
- **Visualización de costes en Archive**: Integración del bloque agregador `Cost` en `archive-report.md` para mostrar las invocaciones, relanzamientos, duración acumulada y consumo de tokens por categoría para cada fase del flujo SDD.

## [2.25.4] - 2026-07-11

### Fixed
- **Target Codex nativo y global**: `setup:codex` instala agentes, skills y hooks directamente en la configuración global de Codex, sin marketplace ni plugin residual. Los hooks de `SessionStart` y `PreToolUse` emiten ahora el protocolo nativo válido de Codex.
- **Sincronización idempotente de skills por agente**: cada agente instalado referencia exclusivamente su skill homónima; el instalador compara el contenido completo y solo actualiza las skills que difieren, conservando los recursos ajenos. El runtime ya no duplica skills y elimina el perfil TOML obsoleto del orquestador, cuya configuración pertenece a `AGENTS.md`.

## [2.25.3] - 2026-07-11

### Fixed
- **Instalación global de Codex adaptada a AGENTS.md**: corregida la ruta de destino global en el instalador para que apunte a `~/.codex/AGENTS.md` de acuerdo con la especificación oficial, manteniendo `agent.md` a nivel de proyecto local para el orquestador.

## [2.25.2] - 2026-07-11

### Fixed
- **[Límite de delegación generada] ([Agents])**: los perfiles de agentes generados emiten `[agents] max_depth = 1` desde `scripts/lib/target-profiles/codex.js` y `scripts/lib/target-transform.js`, evitando la delegación recursiva y preservando una capa coordinador-trabajador. Cambio guiado por SDD (ruta standard) con TDD estricto y gate 4R. Verificación: 120 pruebas enfocadas y `npm test` en PASS.

## [2.25.1] - 2026-07-10

### Fixed
- **Instalación Codex idempotente frente a MCPs y marketplaces preexistentes**: `setup:codex` reutiliza servidores con el mismo `command` + `args`, preserva colisiones de nombre y no intenta reemplazar un marketplace `ospec-tools` ya registrado desde otra fuente.
- **Payload MCP nativo para Codex**: el plugin Codex deja de empaquetar el `.mcp.json` camelCase heredado; Context7 y MarkItDown se registran una sola vez mediante `codex mcp` con IDs compatibles (`context7`, `markitdown`). El validador bloquea `.mcp.json`/`mcpServers` residuales y el generador elimina artefactos stale.
- **Setup local compatible con Codex 0.144.1 en Windows**: el catálogo se genera en `.agents/plugins/marketplace.json` con el schema documentado y los shims npm `.cmd` se ejecutan a través de Node sin habilitar shell.

## [2.25.0] - 2026-07-10

### Added
- **Contrato del payload publicado para Codex (change `codex-target-phase-2`)**: el manifiesto del target (`.codex-plugin/plugin.json`) retiene metadata (`name`/`version`/`description`) y emite todos los paths de componentes (`skills`, `mcpServers`, `hooks`) en forma segura relativa a `./`, rechazando traversal (`..`) y rutas absolutas en `target-transform.js`. `validate-codex.js` endurece el gate correspondiente y añade validación de ids de servidores MCP contra `^[a-zA-Z0-9_-]+$` como fallo duro de generación.
- **Wrapper de hooks de 5 eventos con adaptador POSIX/Windows**: `codexHooks` envuelve cada uno de los cinco eventos soportados (`SessionStart`, `PreToolUse`, `PreCompact`, `SubagentStop`, `Stop`) en grupos `{matcher, hooks:[{command, commandWindows, timeout}]}`, con paridad Go/JS íntegra (`internal/hooks/pretooluse.go`, `internal/hooks/subagentstop.go`).
- **Alias de transcript y contrato de PreToolUse sin `ask`**: `SubagentStop` acepta `input.agent_transcript_path` como alias del campo estándar; `PreToolUse` degrada decisiones `ask` a `allow` + mensaje advisory cuando el wrapper generado señaliza el target mediante dos variables de invocación combinadas (ver *Security* abajo).
- **Instalación separada e idempotente de plugin y agentes TOML**, documentada en `docs/codex/README.md` (instalación/actualización, revisión y confianza de hooks vía `/hooks`, flujo de tarea nueva, rollback) y verificada con un smoke test end-to-end (`codex-smoke.test.js`) contra el payload generado e instalado en un directorio temporal.
- 10 nuevos requisitos + 1 modificado sincronizados a los dominios baseline `generator`, `hooks`, `install` y `agents` (18 escenarios), y 3 ADRs promovidas a `docs/adr/`.

### Security
- **Degradación ASK→allow ya no depende únicamente de una variable de entorno de sesión**: tras un hallazgo CRITICAL del gate de revisión (riesgo de fuga por variables de entorno residuales de shell/CI), la degradación exige ahora DOS señales por invocación — el selector de target y un marcador inline (`OSPEC_CODEX_WRAPPER=1`) que el propio wrapper generado inyecta en cada comando — aplicado en paralelo en el hook JS y su espejo Go.
- **Guard de atribución de IA en mensajes de commit portado al hook Go**: cerrado un hueco de paridad que permitía que un `git commit` con atribución de IA pasara sin bloqueo cuando se despachaba vía el binario Go (`internal/hooks/pretooluse.go`), en vez de solo vía el hook JS.

## [2.24.0] - 2026-07-09

### Added
- **Distribución de Marketplace para Codex (Marketplace)**: Nuevo flujo de empaquetado en `codex-marketplace.js` que aísla y ensambla el marketplace de Codex en `plugins/codex/ospec-workflow` de forma independiente a Claude. Verificación: tests unitarios en `codex-marketplace.test.js` y workflow de GitHub Actions actualizados.
- **Tiers y Modelos para Codex (Models)**: Actualización de `models.yaml` para incorporar la familia OpenAI GPT-5.6 (`gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`) con inyección de `model_reasoning_effort` y `model_verbosity` según el tier. Verificación: test de contrato en `real-repo.test.js`.

### Fixed
- **Remoción de Configuración Automática de Codex (Configure)**: Eliminación de la creación y fusión destructiva de `.codex/config.toml` en `install-codex.js` para evitar colisiones con claves del usuario; el validador de Codex `validate-codex.js` ahora prohíbe explícitamente la presencia de este archivo. Ciclo SDD completo: change `fix-codex-config-toml` verificado con Strict TDD y suite de 106 tests integrados en verde.

## [2.23.0] - 2026-07-09

### Added
- **Soporte del target de Codex (Bloques 5.1 a 5.4)**: nuevo perfil de target `codex` en `target-profiles/codex.js` consumido por `target-transform.js`, que genera el bundle de plugin `.codex-plugin/plugin.json` y transforma los markdown de agentes a TOML en `.codex/agents/` con mapeos de tiers a modelos y sandbox_mode automático.
- **Puente de hooks para el target Codex (Bloque 5.2)**: transforma `hooks/hooks.json` a PascalCase y reescribe `${CLAUDE_PLUGIN_ROOT}` a `$PLUGIN_ROOT` en la invocación de los hooks.
- **Instalador y Distribución de Codex (Bloque 5.3)**: nuevos comandos de instalación local (`npm run install:codex`) e instalador global (`npm run setup:codex`), que compilan, copian los TOML de agentes a `~/.codex/agents/` y realizan la fusión no destructiva de la configuración en `.codex/config.toml`.
- **Columna de modelos en models.yaml (Bloque 5.4)**: añadida la columna `codex` que mapea la familia OpenAI GPT-5.6 (`premium: { model: gpt-5.6-sol, model_reasoning_effort: high }`, `default: gpt-5.6-terra`, `cheap: gpt-5.6-luna`), con soporte para parsear e inyectar `model_reasoning_effort`.
- **Robustez y legibilidad en transform**: validaciones explícitas de argumentos en `transform()`, aplanado de anidamientos condicionales a un nivel máximo de 3 en `handleAgentToml`, y ampliada la suite de pruebas unitarias cubriendo todos los flujos de error de formato y validaciones en `target-transform.test.js`.

### Fixed
- **Seguridad en la ejecución y rutas de Codex**: resolución absoluta de binarios mediante variables `PATH` en Windows (previniendo binary planting en CWD) y validación defensiva contra TOCTOU e infiltración por symlinks en la instalación a nivel de archivo de agente individual.
- **Cierre 4R del puente de hooks Codex**: endurecidos los caminos de error para evitar validaciones fail-open: `validate-codex` convierte archivos/directorios ilegibles y hooks malformados en errores de validación, el checker I3 reporta perfiles Codex inválidos o no cargables, `codexHooks()` valida entradas antes de transformar comandos, y `withFileLock()` falla en cerrado ante fallos persistentes de lock en Windows. Cobertura añadida para `scripts/check.js`, `validate-codex`, `i3-budget-constant`, `target-transform` y `ospec-state`.

## [2.22.0] - 2026-07-08

### Added
- **Suite de evals golden del orquestador (cierre del ítem 2.1 del roadmap, Bloque 2)**: nueva capability `orchestrator-evals` bajo `scripts/evals/` con 7 escenarios golden (4 del núcleo del orquestador — petición vaga → intent restatement, high-risk → clarify, verify FAIL spec-gap → ruta a sdd-spec, apply design-mismatch → blocked — y 3 de `sdd-document` — gate batcheado de idioma+scope, update sin cambios → no-op, write fuera de sandbox → blocked). Harness *agent-assisted*: Node (`run.js`, `lib/{fixtures,capture,assertions}.js`) resuelve setup/aserción/reporte, mientras un turno de agente real ejecuta el orquestador (nunca mock ni replay de transcript), habilitando subir de versión el modelo en `models.yaml` con evidencia objetiva. Aserciones exclusivamente estructurales (ruta, `blocker_type`, artefactos, campos de `state.yaml`, forma de `question_gate`) — nunca sobre prosa, para tolerar variación entre modelos. `run.js` queda fuera del glob `--test` de CI por diseño (ADR-004); solo la librería pura de aserciones/fixtures se ejecuta en `npm test`.
- Nuevo dominio baseline `openspec/specs/orchestrator-evals/spec.md` (4 requirements).

### Fixed
- **Reutilización silenciosa de fixtures corruptas a medias**: `materializeFixture`/`applyGitBaseline` ahora escriben un marcador de materialización completa (`.eval-capture/materialized.json`) solo tras un éxito íntegro; `run.js` lo exige antes de reutilizar un workspace, evitando puntuar contra un fixture a medio copiar o con el baseline de git a medias tras un fallo de disco/permiso.
- **Path traversal potencial en el marcador `GIT-BASELINE.json`**: guard de contención (`resolveContainedPath`) antes de consumir rutas relativas declaradas en `gitHead_files`/`post_baseline_untracked`.
- **Proxy débil en el escenario `document-update-noop`**: nuevo matcher `expect.fileTreeUnchanged`/`baselineFileTree` en `assertions.js`, que detecta aparición silenciosa de archivos de salida nuevos (antes solo se verificaba `state.last_updated`).

## [2.21.0] - 2026-07-07

### Added
- **Lint de contratos unificado (cierre del Bloque 1 del roadmap)**: nuevo `scripts/lib/contract-lint.js` (registro puro de checkers, sin cortocircuito) con tres checkers — `i1-manifest` (nuevo: cruza el manifiesto `runtime_capabilities:` del frontmatter de los 14 SKILL.md de fase SDD contra las `tools:` reales del agente vinculado en `agents/{nombre}.agent.md`, emitiendo un offender explícito si el agente vinculado a un phase skill no existe en disco), `j1-commands-agents` (extracción de `scripts/commands-agents-contract.test.js` preservando sus guards rel-1/rel-2) e `i3-budget-constant` (extracción/generalización de la coherencia hooks.json↔constantes de lock JS+Go de `scripts/lib/ospec-state.test.js`). Sin vía de invocación nueva: el arnés `scripts/contract-lint.test.js` queda recogido por el glob existente de `scripts/check.js` (pre-commit + CI ya cableados).
- **Manifiesto `runtime_capabilities:` en los 14 SKILL.md de fase SDD**: retrofit obligatorio para ese tier (1:1 vinculado a su agente), calibrado contra las tools reales (`REQ-skills-001`); utility/stack/`_shared` quedan `OPTIONAL` en este change (fallback ausente=false).
- **Categoría de evidencia `static-lint`** en la taxonomía de `sdd-verify` (`REQ-skills-002`), distinta de `runtime-test`, para que un contract test estático no cuente como evidencia de comportamiento cuando el spec exige ejecución real.
- Nuevo dominio baseline `openspec/specs/contract-lint/spec.md` (7 requirements).

## [2.20.3] - 2026-07-07

### Fixed
- **Coerción boolean-like residual en `matchConditions` (I2)**: nueva función pura exportada `detectResidualBooleanStrings(conditions)` en `route-dispatcher.js` para detectar valores `"true"`/`"false"` string que no pasaron por la coerción del parser (p.ej. tablas de routing construidas programáticamente en vez de parseadas desde YAML), evitando que condiciones `bugfix`/`refactor`/`hotfix` caigan silenciosamente al route `standard`. Test de regresión end-to-end contra la tabla real de `openspec/config.yaml`.
- **Desalineación entre el presupuesto de timeout del hook `SessionStart` y el `staleMs` del lock (I3)**: `staleMs`/`staleLockAge` bajado de 10s a 5s en ambos runtimes (`ospec-state.js` y `internal/store/store.go`, con constantes nombradas), y `hooks/hooks.json` ahora declara `timeout: 5` explícito para `SessionStart` (antes era el único hook sin timeout declarado). Nuevo test de coherencia hooks.json↔constantes de lock en JS y Go.

### Changed
- Sincronizados `openspec/specs/routing/spec.md`, `openspec/specs/hooks/spec.md` y `openspec/specs/hooks-runtime/spec.md` con el comportamiento anterior.

## [2.20.2] - 2026-07-07

### Added
- **Soporte de diagramas Mermaid en scaffold de Starlight (Opción D)**: Añadidas las dependencias `astro-mermaid` (v^2.1.0) y `mermaid` (v^11.16.0) al [package.json](file:///c:/Users/sn4ke/dev/activos/ospec-workflow/skills/sdd-document/assets/web-doc-template/package.json) del scaffold y registrado el plugin `mermaid()` en su [astro.config.mjs](file:///c:/Users/sn4ke/dev/activos/ospec-workflow/skills/sdd-document/assets/web-doc-template/astro.config.mjs) (posicionado antes de `starlight()`). Esto habilita el renderizado nativo client-side de diagramas en bloques de código ` ```mermaid ` para cualquier nueva inicialización de documentación con la Opción D, sincronizado con la instancia local de `web-doc/`. Tests: paso verde de la suite de contratos estáticos de `starlight-web-doc` y compilación local exitosa con empaquetado de chunks específicos de diagramas (stateDiagram, erDiagram, etc.).

### Fixed
- **Error de parseo got 'PS' en diagrama Mermaid**: Corregido error de sintaxis en el diagrama de arquitectura de [overview.md](file:///c:/Users/sn4ke/dev/activos/ospec-workflow/openwiki/architecture/overview.md) envolviendo las etiquetas con caracteres especiales (paréntesis, comas, barras) entre comillas dobles, de modo que el motor de Mermaid no confunda la sintaxis del parser.

## [2.20.1] - 2026-07-07

### Fixed
- **Enlaces wiki-internos rotos en el sitio Starlight (Opción D)**: `sync-openwiki.mjs` copiaba los enlaces `.md` tal cual, pero Starlight sirve las páginas como slugs sin extensión, así que cada enlace interno (`architecture/overview.md`) devolvía 404. Ahora `rewriteLinks` los reescribe a URLs de slug locales (`/architecture/overview/`), resolviendo los relativos contra el directorio de la página contenedora, preservando fragmentos `#ancla` y dejando intactos los enlaces externos y los assets no-`.md`. Además, un enlace "bare" anclado a la raíz del wiki (`hooks-runtime/lifecycle.md` escrito dentro de `security/guardrails.md`) ya no se anida bajo el directorio de la página: el set de páginas fuente reales desambigua — si el candidato relativo a la página no existe pero el anclado a raíz sí, gana la raíz; si ambos existen, se mantiene la semántica markdown estándar. Tests: +7 casos runtime en `sync-openwiki.test.js` (slug local, `../` relativo, ancla, prefijo `/openwiki/`, fallback a raíz, preferencia por hermano existente, externos/assets intactos).

### Changed
- **Instancia local `web-doc/`**: sincronizada con el script corregido y con un logo (`src/assets/ospec-logo.png`) enganchado como `logo` y `favicon` de Starlight a la izquierda del título del sitio. El wiki `openwiki/` se regeneró en español (modo init, Opción D).

## [2.20.0] - 2026-07-07

### Added
- **Identidad del sitio y navegación ordenada en el template Opción D** (REQ-sdd-document-019, REQ-016 ampliado): `astro.config.mjs` deriva el título del sitio del `name` del `package.json` del repo padre (Title-Case por segmento, con fallback al nombre del directorio) en vez del placeholder "Project Documentation"; `sync-openwiki.mjs` recorta el H1 inicial del cuerpo transformado (Starlight ya renderiza el `title` del frontmatter como H1, que se veía duplicado en cada página) y emite `src/sidebar.generated.json` — quickstart siempre primero como enlace superior y un grupo por subdirectorio del wiki, ordenados por primera mención en los enlaces del propio quickstart (alfabético para los no mencionados) — que `astro.config.mjs` consume con fallback al sidebar autogenerado si falta. Tests: +3 casos runtime en `sync-openwiki.test.js` y +3 anclas en `starlight-web-doc-contract.test.js`.

### Fixed
- **Falsos positivos del chequeo de atribución AI con palabras en español**: el patrón de `commit-msg-hook.js` y `pre-tool-use.js` matcheaba nombres de vendor como subcadena, con lo que «coherente», «coherencia», «bombardeo» o «llaman» bloqueaban commits legítimos. Los nombres de vendor quedan anclados a límites de palabra (`\b`), con tests de regresión en ambos sentidos y el patrón documentado en `rules/no-model-attribution.instructions.md` actualizado.

## [2.19.1] - 2026-07-07

### Fixed
- **Template Opción D (`web-doc/`): scaffold generado crasheaba en runtime** (change `fix-web-doc-scaffold-paths`, ruta lite con Strict TDD): `content.config.ts` vivía en la raíz del template pero Astro 5 solo lee la config de colecciones desde `src/content.config.ts`, con lo que la colección `docs` cargaba sin el schema de Starlight y toda petición reventaba con `Cannot read properties of undefined (reading 'hidden')` en `utils/navigation.ts` (incluida la ruta 404). Además el import `@astrojs/starlight/loader` (singular) no existe en el paquete publicado — solo exporta `./loaders`. Se mueve el archivo a `src/`, se corrige el import y se añade `redirects: { "/": "/quickstart" }` en `astro.config.mjs` para que la raíz del sitio no dé 404. Sincronizados `option-d-starlight.md` §3, el baseline REQ-sdd-document-014 (delta MODIFIED archivado en `openspec/changes/archive/2026-07-07-fix-web-doc-scaffold-paths/`) y el test de contrato `scripts/starlight-web-doc-contract.test.js` (11 anclas: ruta `src/`, import plural obligatorio/singular prohibido, redirect raíz), con ciclo RED→GREEN verificado en runtime.

## [2.19.0] - 2026-07-06

### Added
- **Opción D "OpenWiki + Starlight web" en `sdd-document`** (change `starlight-web-doc`, ciclo SDD completo con gate 4R remediado): nueva opción de scope en el gate batcheado de idioma+scope que genera `web-doc/` en la raíz del repo objetivo como proyecto Starlight cascarón — scaffold estático copiado verbatim desde `skills/sdd-document/assets/web-doc-template/` (package.json, astro.config.mjs, content.config.ts, tsconfig.json, CSS custom), nunca ejecuta `npm create astro` ni instala dependencias (REQ-sdd-document-014). `openwiki/` permanece como única fuente de verdad: el script `web-doc/scripts/sync-openwiki.mjs` (Node ESM zero-dependency, cableado en `predev`/`prebuild`) transforma el wiki a `src/content/docs/` con inyección de frontmatter `title` (REQ-016), reescritura de enlaces fuente a la URL del remote `origin` sobre la rama por defecto (REQ-017) y paridad estricta 1:1 con poda de huérfanos (REQ-018). Sync incremental por mtime/hash con cache local git-ignored (REQ-015). Sandbox de escritura dual modelado como SET `{openwiki/, web-doc/}` con inventario post-run J5 del orquestador extendido a multi-directorio (REQ-sdd-document-002/006/011, REQ-agents-006). Degradaciones seguras endurecidas por el gate 4R: guard anti-poda-destructiva cuando `openwiki/` falta o está vacío, passthrough de frontmatter YAML anidado sin pérdida, try/catch por página/cache/poda con warnings (nunca tumba el build del usuario final) y fallbacks logueados. Procedimiento del ejecutor en `skills/sdd-document/references/option-d-starlight.md`; 3 ADRs promovidos a `docs/adr/`. Tests: `scripts/sync-openwiki.test.js` (18 casos runtime sobre proyecto materializado en temp dir) y `scripts/starlight-web-doc-contract.test.js` (9 anclas estáticas de contrato).
- **Skill `stack-starlight`**: base de conocimiento del framework Starlight (Astro) — setup, configuración, sidebar, frontmatter, componentes, theming e i18n — con 4 documentos de referencia; fuente técnica de la plantilla de la Opción D.

## [2.18.0] - 2026-07-06

### Added
- **Harden de archivado y baseline fingerprints (Bloque 1.2 / I1)**: formalización del contrato en el que la finalización y borrado del directorio de origen en `sdd-archive` es propiedad exclusiva del orquestador (REQ-agents-008). El executor de `sdd-archive` se limita a sincronizar specs, escribir el reporte de archivo y copiar los artefactos, retornando un inventario de copias detallado en su envelope. El orquestador realiza una verificación/diff recursivo de inventario (presencia y contenido por hash/bytes) contra el disco físico antes de proceder con el borrado. Asimismo, el cálculo y registro del SHA-256 de las especificaciones baseline touched (`touched_baseline_domains`) pasa a ser responsabilidad standing inline del orquestador inmediatamente después del éxito de `sdd-spec` (REQ-agents-009), eliminando el patrón manual de assumptions por fingerprints no registrados. Nuevo test de contrato `scripts/archive-move-fingerprint-contract.test.js` y extensión de sentinels de límites en `scripts/configure/real-repo.test.js` (manteniendo el guard del orquestador < 500 líneas en 497 líneas). Ciclo SDD completo: deltas de `agents` (2 ADDED) y `skills` (1 MODIFIED + 1 ADDED) sincronizados al baseline y change archivado en `openspec/changes/archive/2026-07-05-harden-archive-move-fingerprints/`.

## [2.17.0] - 2026-07-05

### Added
- **Cableado del orquestador para `sdd-document` (J1+J4+J5)**: el orquestador ahora enruta `/sdd-document` de punta a punta. Wiring mínimo inline (allowlist de `agents:`, bullet en el índice de comandos y fila en la Circumstantial Handler Pointer Table — bajo el guard de 500 líneas) con el protocolo completo en `skills/_shared/route-document.md`: gate único batcheado de idioma+alcance (J4) con persistencia en approval ledger (`gate: document-init`) y `.last-update.json` (incluye `doc_language`/`scope_choice`), pre-pregunta keep/change en modo update con regla de precedencia entre candidatos, resolución autoritativa del output dir por el orquestador (A→`openwiki/`, B→`docs/wiki/`, C→custom con rechazo de paths fuera del repo antes de delegar), y verificación de sandbox post-run propiedad del orquestador (J5) scoped por `git status`, con gate de halt abort/acknowledge y política de fallo inconcluso cuando `git status` falla. Nuevo test de contrato `scripts/commands-agents-contract.test.js` que parsea la tabla §3.2 Command Roster del spec de `agents` (flechas `→` y `->`), falla ante filas del roster faltantes o comandos sin fila, y asserta explícitamente la presencia de `sdd-document.prompt.md`. Gate 4R con remediación completa (1 CRITICAL + 6 WARNING + 2 SUGGESTION) y re-verificación PASS. Ciclo SDD completo: deltas de `agents` (3 ADDED) y `sdd-document` (3 MODIFIED) sincronizadas al baseline y change archivado en `openspec/changes/archive/2026-07-05-wire-sdd-document/`.

## [2.16.0] - 2026-07-05

### Added
- **Agente documentador `sdd-document`**: nuevo executor (`agents/sdd-document.agent.md` + `skills/sdd-document/SKILL.md` + comando `/sdd-document`) que compila arquitectura, specs y estado del repo en un wiki Markdown local. Gate interactivo de alcance al lanzar: Opción A — wiki técnico completo estilo OpenWiki (`quickstart.md` + `openwiki/` con subdirectorios temáticos y source maps), Opción B — estado SDD y specs bajo `docs/wiki/`, Opción C — ruta custom validada. Reglas de sandbox de escritura (paths relativos al output dir, sin escapes; excepciones declaradas para `/AGENTS.md` y `/CLAUDE.md` como archivos de instrucción raíz), registro en `models.yaml` (tier default) y suite de contrato `scripts/sdd-document.test.js`. Ciclo SDD completo (dogfooding): baseline nuevo `openspec/specs/sdd-document/spec.md` (13 REQs), delta de `agents` sincronizada y change archivado en `openspec/changes/archive/2026-07-05-add-documenter-agent/`. Nota: el cableado del orquestador (roster/route) llega en el change siguiente (J1).

## [2.15.0] - 2026-07-04

### Added
- **Telemetría de costo por fase (C3)**: el hook `SubagentStop` (JS y Go, paridad byte a byte) persiste una fila JSONL por dispatch de fase en `.ospec/session/{change}/phase-costs.jsonl` vía `appendPhaseCost`/`AppendPhaseCost` — `phase`, `status`, `est_tokens` (heurística `round(utf8ByteLength/4)`, idéntica cross-runtime, etiquetada como estimada) y timestamp — con escritura atómica fail-safe (lock con reclamación de stale-lock, probado con 40 escritores concurrentes). Familia nueva de fixtures de paridad `subagent-stop-phase-cost-*` (floor de SubagentStop 2→4: escenarios active-change y no-active-change). `sdd-archive` agrega un bloque **Cost** al `archive-report.md` (fases despachadas, re-launches derivados de las filas del JSONL, preguntas al usuario desde `state.yaml`, tokens estimados totales) con fallback explícito cuando el JSONL falta o está vacío (ADR-001: fuente de agregación, promovida a `docs/adr/adr-20260704-001`). Contrato del bloque asegurado por `scripts/cost-block-contract.test.js`. Ciclo SDD completo (dogfooding): specs delta de `hooks`/`agents` sincronizadas al baseline y change archivado en `openspec/changes/archive/2026-07-04-add-change-cost-telemetry/`.

## [2.14.2] - 2026-07-04

### Fixed
- **Falsos positivos del agent-shield en el escaneo de credenciales**: el regex genérico de `password/key/token = "..."` usaba `\s*`, que cruza saltos de línea, y matcheaba keywords como substring de otras palabras — un doc con "Key rule:" seguido párrafos después de un string entre comillas disparaba la advertencia de seguridad. El patrón endurecido exige que keyword y valor convivan en la misma línea (`[ \t]*` + `[^"'\n]`) y que la keyword no sea sufijo de otra palabra (`(?:^|[^a-z])`, compatible con RE2; se preservan prefijos legítimos como `db_password` y `api_key`).

### Changed
- **Escaneo de secretos desacoplado y espejado Go/JS**: la clasificación de archivos sensibles (deny/ask por nombre) y el escaneo de contenido salen de los handlers monolíticos hacia módulos dedicados — `scripts/hooks/lib/secret-scan.js` y `internal/hooks/secretscan.go` — con contrato de paridad documentado en `docs/harness-go-js-parity.md`, ids estables por patrón, límite de 1MB compartido y comportamiento fail-open ante errores de lectura. En Go los regexes ahora se precompilan a nivel de paquete (antes se recompilaban en cada invocación del hook) y el deny de `.git/config` se alinea al canon JS (cualquier path `.git/config`, sin scoping por workspace root). Suites table-driven espejadas: `secret-scan.test.js` (34 casos) y `secretscan_test.go`, incluyendo regresión de los falsos positivos multilínea y por substring.

## [2.14.1] - 2026-07-04

### Changed
- **Orquestador adelgazado a <500 líneas (C2)**: `sdd-orchestrator.agent.md` baja de 694 a 490 líneas. Extraídos vía pointer table on-demand: los shapes JSON de delivery-strategy, review-workload y blocked-envelope (`skills/_shared/question-shapes.md`), el manejo del gate de clarify — las condiciones RUNS/SKIP quedan inline (`skills/_shared/clarify-routing.md`) — y el handler de gaps resolution (`skills/_shared/gaps-resolution.md`). Secciones que duplicaban convenciones existentes ahora referencian `approval-ledger.md` y `skill-resolver.md` (Resolution Order y Stack-Skill Candidate Resolution) en vez de repetirlas. La Circumstantial Handler Pointer Table se movió al final del prompt (orden cache-aware: núcleo estable primero, material que crece entre versiones al final). El guard de `real-repo.test.js` ratchetea de 700 → 500 líneas y suma 5 sentinels de no-reinlining para los bloques extraídos.

## [2.14.0] - 2026-07-04

### Added
- **Contrato estricto de result-envelope (C5)**: las fases SDD emiten su envelope de retorno como bloque fenced `json:result-envelope` con JSON estricto directamente parseable (aditivo a la prosa existente, nunca la reemplaza); el hook `SubagentStop` lo parsea, lo valida con un validador dep-free compartido y persiste `summary`/`key_decisions` en `state.yaml` con merge fill-gap y escritura atómica; el orquestador consume los campos estructurados como fuente autoritativa (agents §6.1a). Paridad Go/JS byte a byte generalizada a `SubagentStop` con familia de fixtures propia (patrón E1) y truncado code-point-first antes del escape para seguridad YAML. Ciclo SDD completo (dogfooding): specs delta de `agents`/`hooks`/`skills` sincronizadas al baseline, 3 ADRs promovidas a `docs/adr/` (adr-20260704-001..003) y change archivado en `openspec/changes/archive/2026-07-04-strict-result-envelope/`.
- **Remediación del gate 4R sobre C5**: 8 tareas TDD RED-first cerrando 1 BLOCKER + 2 CRITICAL + 5 WARNINGs de paridad detectados por la revisión 4R post-verify; re-verificación PASS con `npm test` 914/914 y `go test` 8 paquetes en verde.

## [2.13.0] - 2026-07-03

### Added
- **Suite de contrato Go/JS ejecutable (E1)**: las golden fixtures de `internal/testdata/parity/` ahora se verifican en AMBOS runtimes — Go vía `TestPreToolUse_ParityFixtures` (byte a byte) y JS vía el nuevo `scripts/hooks/parity-contract.test.js`, que ejecuta el proceso real del hook contra cada fixture (con prefix-match documentado solo para el sufijo impl-specific del error de parseo JSON). Fixture nueva `pre-tool-use-bypass.json` cubre la degradación por `permission_mode`. Regla operativa en `docs/harness-go-js-parity.md`: ante un mismatch se corrige la implementación rezagada, nunca la fixture sola.
- **Matriz de capacidades y paridad por target (D1/D2)** — `docs/target-capabilities.md`: qué capacidad existe en cada host (preguntas estructuradas, sub-agentes paralelos, background tasks, lifecycle hooks, fallback de modelos), la degradación definida cuando falta (gates → pregunta de chat estructurada; 4R → secuencial), y la tabla de paridad de protecciones que deja explícito que los git hooks locales son la única capa universal — un usuario de vscode/copilot ya no puede asumir protecciones que su host no ejecuta.
- **Onboarding por rol (F2)** — `docs/onboarding/`: tres guías de 10 minutos — tech lead ("qué me garantiza esto", con tabla de garantías auditables), developer ("qué comandos me importan") y reviewer ("cómo leo un change", con orden de lectura y señales de alerta).
- **Punto de entrada en inglés (F1)** — `docs/en/README.md`: overview, garantías, instalación y comandos para evaluación por equipos mixtos; los docs canónicos siguen en español.
- **Test de contrato `scripts/eje-def-contract.test.js`** (7 landmarks de D/E/F).
- **Resúmenes de fase en `state.yaml` (C1)**: al completar cada fase, el agente extiende su entrada en `phases:` con `summary` (≤160 chars, factual, derivado del artefacto) y `key_decisions` (≤3). En continuaciones (`/sdd-continue`, post-compact, nueva sesión) el orquestador arma los prompts desde estos resúmenes en vez de releer artefactos completos — los sub-agentes siguen leyendo los artefactos que su fase exige como dependencia dura, y los changes pre-feature (sin bloque) caen al comportamiento anterior. Ahorro estimado: 60-80% del costo de contexto en resume.
- **Enforcement del presupuesto de compact rules (C4/E3)**: nuevo lint en `scripts/docs-lint.test.js` (corre en pre-commit) que mide los tokens estimados de las `compact_rules` de cada skill descubierta y falla sobre el cap duro de 500 — un skill nuevo con compact rules gordas ya no puede degradar silenciosamente todos los dispatches. `token-budget.md` documenta el cap y la regla de ratchet (solo baja, nunca sube). Estado actual: peor ofensor `tdd-workflow` ≈ 471 tokens.
- **Test de contrato `scripts/eje-c-contract.test.js`**: landmarks de C1/C4 + regeneración de targets en directorio temporal.

## [2.12.0] - 2026-07-03

### Added
- **Gate de colisión entre changes + ownership (B2)**: nuevo handler circunstancial `skills/_shared/gate-change-collision.md` (cableado en el pointer table del orquestador) que, antes de `sdd-apply` y cuando existe otro change activo, compara file scopes y dominios delta; en solape pregunta continuar / coordinar / re-scopear y persiste la decisión (`approvals` + bloque `collisions:`). Bloque opcional `ownership:` en config (dominios → team + globs, `codeowners_sync` advisory). El orquestador estampa `owner:` (autor + rama) en `state.yaml` al crear cada change. Guard de baseline: `sdd-spec` registra `baseline_fingerprints:` (SHA-256 por dominio) y `sdd-archive` bloquea con `blocker_type: stale-baseline` si el baseline se movió desde que se escribió el delta — nunca merge ciego.
- **Trazabilidad REQ → task → commit → test (B3)**: IDs estables `{#REQ-domain-NNN}` en los headings de requirements (`sdd-spec`); las tasks listan los REQs que cubren con tags `[REQ-...]` y todo MUST aparece en al menos una task (`sdd-tasks`); `sdd-apply` añade trailers `Ospec-Change:` / `Ospec-Task:` a los work-unit commits; el hook `commit-msg` los valida de forma advisory con un change activo (o bloquea con `traceability: { trailers: required }` en config); `sdd-verify` emite la **Traceability Matrix** (REQ → tasks → commits → tests) marcando WARNING los REQs sin test vinculado y `tasks-gap` los REQs fuera de toda task.
- **Presets por escala (B5)**: `sdd-init` pregunta la escala una sola vez (vía orquestador) — `solo` (lite-first, sin 4R), `team` (default: defaults actuales + colisión + trailers advisory), `enterprise` (strict TDD + trazabilidad required + mentorship balanced + 4R) — y escribe `scale:` + su preset en `config.yaml`; en re-init preserva el valor existente. Todo sigue siendo editable en config (el preset solo materializa bloques en init).
- **Tests**: `scripts/eje-b-contract.test.js` (14 landmarks + regeneración de targets en temp dir) y 6 tests nuevos del trailer check en `scripts/hooks/commit-msg-hook.test.js`.
- **Mentorship mode (A4)**: bloque opcional `mentorship:` en `openspec/config.yaml` (`mode: mentor | balanced | expert`, default `balanced`; `focus:` opcional). El orquestador lo resuelve una vez por sesión y lo inyecta como una línea por dispatch (`Mentorship mode: {mode}`); la semántica por modo vive en `sdd-phase-common.md` §F — `mentor` añade la sección "Por qué así" (alternativas descartadas + racional) y hasta 1 concepto aprendible; `balanced` da racional solo en decisiones arquitectónicas y gates; `expert` mantiene los resúmenes mínimos actuales. Afecta SOLO prosa hacia el usuario, nunca artefactos OpenSpec (misma frontera que Reply Language Forwarding). Ausencia del bloque = no-op estricto.
- **ADRs cableados al flujo (A5)**: `sdd-design` extrae las decisiones significativas (contrato público, modelo de datos, dependencia nueva o patrón transversal) a `openspec/changes/{name}/decisions/adr-NNN.md` en formato corto (Context / Decision / Alternatives / Consequences); `sdd-archive` promueve los ADRs aceptados a `docs/adr/adr-{YYYYMMDD}-{NNN}-{slug}.md` como memoria viva del proyecto antes del move, conservando las copias change-local en el archivo como rastro de auditoría.
- **Test de contrato `scripts/mentor-adr-contract.test.js`**: landmarks de prosa en orquestador, phase-common, config, design y archive, más regeneración de targets en directorio temporal.

### Fixed
- **Los advisories del hook PreToolUse ahora respetan `bypassPermissions`**: un `ask` devuelto por un hook tiene prioridad sobre el modo de permisos del host, así que AgentShield (contenido con pinta de credencial), el Token Budget Advisor (lecturas >50k y acumulado >150k), el Git Collaboration Guard (commit con árbol sucio o en rama default), el Spec Drift Advisory y las reglas ASK interrumpían al usuario incluso con permisos bypasseados — la razón por la que existían los kill-switches `DISABLE_*`. Ahora el hook lee `permission_mode` del input y, en `bypassPermissions`, degrada todo `ask` advisory a `allow` + `systemMessage` no bloqueante (prefijo `[ospec advisory]`); las reglas `deny` (rm -rf /, force push, atribución AI, claves SSH/.npmrc) nunca se degradan. Paridad Go/Node con tests espejo en ambos runtimes (`scripts/hooks/pre-tool-use.js`, `internal/hooks/pretooluse.go`). Spec: `openspec/specs/hooks/spec.md` §3.4.1.
- **`sdd-archive` Step 5 endurecido — move no es copy**: se explicita que tras el move la carpeta original del change NO debe existir (con procedimiento copy-verify-delete para toolsets sin move), tras detectarse un archive real que dejó ambas carpetas y corrompía el descubrimiento de changes activos.

## [2.11.0] - 2026-07-03

### Added
- **Contrato de recomendación (`openspec/specs/recommendation-contract/spec.md`)**: toda opción `recommended: true` en un `question_gate` DEBE incluir en su `description` el racional (1 línea), el trade-off principal frente a las alternativas y la reversibilidad de la decisión; el `reason` del gate DEBE declarar el costo de equivocarse. Un senior no dice "elegí A": dice por qué, qué se paga por B y si la decisión es reversible. Los ejemplos embebidos en el orquestador y las fases fueron actualizados al nuevo shape.
- **Detección de ambigüedad fuera de clarify (`openspec/specs/ambiguity-detection-boundaries/spec.md`)**: dos límites nuevos que adelantan y atrasan la detección respecto del gate de clarify. *Antes* — intent restatement en Change Classification: cuando la petición del usuario es vaga, el orquestador la reformula en 2-4 líneas y la valida vía `askQuestions` antes de clasificar, eliminando la clase de error más cara (construir lo que no se pidió). *Después* — `sdd-apply` devuelve `blocker_type: design-mismatch` cuando el código real contradice el design (API distinta, dependencia inexistente, patrón incompatible), ruteando de vuelta a `sdd-design` en vez de improvisar workarounds.
- **Formalización del enum `blocker_type`** en el Result Envelope y specs de `agents` (§6.7–§6.10): compliance del contrato de recomendación, intent restatement, design-mismatch.
- **Test de contrato `scripts/recommendation-ambiguity-contract.test.js`**: verifica que orquestador, fases y targets generados documentan el nuevo contrato (48/48 junto a los contratos existentes).

Cambio guiado por SDD (ruta `standard`) con TDD estricto y gate 4R. Verificación: PASS WITH WARNINGS con los 5 hallazgos WARNING del gate 4R corregidos y re-verificados. Rastro de auditoría en `openspec/changes/archive/2026-07-03-recommendation-contract-and-early-ambiguity-detection/`.

## [2.10.0] - 2026-07-02

### Added
- **Assumption Ledger (`openspec/specs/assumption-ledger/spec.md`)**: nueva capacidad que convierte las micro-decisiones silenciosas de los agentes de fase en un rastro auditable. Define el esquema `assumptions[]` (`id`, `phase`, `statement`, `reversibility`, `basis`), la regla de materialidad (solo impacto en comportamiento observable o contrato público bloquea con `question_gate`; una decisión interna nunca bloquea) y la persistencia en `state.yaml` bajo un nuevo bloque `assumptions:` que espeja el patrón existente de `approvals:`.
- **Campo `assumptions` opcional en el Result Envelope** (`skills/_shared/sdd-phase-common.md` §D): los agentes de fase pueden devolver entradas de assumption sin que esto afecte a los agentes que no lo usan (campo aditivo, retrocompatible).
- **Assumption Ledger Protocol en el orquestador** (`agents/sdd-orchestrator.agent.md`): el orquestador persiste cada `assumptions[]` recibido con semántica append/read-merge-update, y es la única autoridad que garantiza unicidad de `id` entre batches (renumera el `seq` local del phase agent al persistir si colisiona).
- **Assumption Reconciliation Pre-flight en `sdd-verify`** (`skills/sdd-verify/SKILL.md` Step 2a, `skills/sdd-verify/references/report-format.md`): re-presenta cada entrada `unresolved` agrupada por `reversibility`, ofreciendo `confirm`, `correct` o `promote-to-clarification` (esta última solo señaliza `status: promoted`, sin auto-disparar `sdd-clarify`). Las entradas `reversibility: low` que quedan sin resolver escalan a `WARNING` en `verify-report.md`; las `reversibility: high` no escalan.

### Fixed
- **Condición de carrera en `docs-lint.test.js`**: el escaneo recursivo en vivo del árbol del repo podía lanzar `ENOENT` cuando otra suite (`validate-phase.test.js`) creaba/borraba en paralelo un directorio real bajo `openspec/changes/`. Detectado en CI (`ubuntu-latest`) por la concurrencia real de `node --test`. Ahora `ENOENT` durante el listado o la lectura se trata como "ya no está" en vez de propagar el error.

Cambio guiado por SDD (ruta `standard`) con TDD estricto y gate 4R. Verificación: **PASS** (0 CRITICAL, 0 WARNING tras remediación de 2 hallazgos del gate 4R). Rastro de auditoría en `openspec/changes/archive/2026-07-02-add-assumption-ledger/`.

## [2.9.1] - 2026-07-02

### Changed
- **`git-collaboration-guard` ahora dispara solo en `git commit`**: antes, cualquier `Edit`/`Write` en la rama por defecto o con árbol sucio devolvía `ask`, generando fricción constante durante la edición normal. Ahora `isRiskyAction` (Node: `scripts/hooks/lib/git-state.js`; Go: `internal/hooks/pretooluse.go`) solo evalúa comandos que matchean `\bgit\s+commit\b` — el guard se comporta como un pre-commit check en vez de interrumpir cada edición. Paridad Go/Node preservada y verificada por tests dedicados.
- **Umbrales del Token Budget Advisor elevados**: límite por archivo individual `20,000 → 50,000` tokens y límite acumulado de sesión `90,000 → 150,000` tokens, en ambas implementaciones (`scripts/hooks/pre-tool-use.js`, `internal/hooks/pretooluse.go`), reduciendo falsos positivos en lecturas normales de archivos grandes.

Specs actualizados: `openspec/specs/git-collaboration-guard/spec.md`, `openspec/specs/token-budget-advisor/spec.md`, `openspec/specs/hooks/spec.md`. Verificación: `npm test` 774/774, `go test ./...` sin fallos.

## [2.9.0] - 2026-07-02

### Added
- **`spec-reconciliation` (drift detection + reconcile opt-in)**: nueva capacidad de conciencia continua sobre el desvío entre `openspec/specs/**` y el código. `detectSpecDrift` en `scripts/lib/ospec-state.js` compara el hash de manifest por dominio baseline contra HEAD, filtrando por los `sources:` globs del Domain Map — sin nuevo campo de manifest.
- **Resumen de drift en `SessionStart`**: nuevo campo aditivo `result.specDrift` (dominios desviados agregados), espejando los bloques existentes de seguridad/colaboración git. Se omite (no se fija a `undefined`) cuando no hay desvío.
- **Aviso de drift pre-commit** en `PreToolUse` (Step 5c): en `git commit`, `ask` (nunca `deny`) cuando los ficheros staged solapan con un dominio desviado. La regla DENY existente mantiene precedencia.
- **`/sdd-reconcile`** (comando + `skills/sdd-reconcile/SKILL.md` + `agents/sdd-reconcile.agent.md`): flujo opt-in que siembra deltas de spec retroactivos acotados a la ventana de diff desde el último hash de baseline registrado del dominio.
- **Gate de conciencia ambiental SDD** en `agents/sdd-orchestrator.agent.md`: regla always-on que dispara `AskUserQuestion` cuando una tarea no trivial solapa el alcance de un cambio activo o un dominio especificado — sin depender de que el usuario mencione "SDD".
- **Kill switch `DISABLE_SPEC_DRIFT_GUARD`**: neutraliza ambas rutas de hook nuevas sin efectos residuales.

### Changed
- **Contratos `hooks` y `agents`**: extendidos con los bloques aditivos de drift (`session-start`, `pre-tool-use`) y el gate de conciencia del orquestador, documentados en `openspec/specs/hooks/spec.md` y `openspec/specs/agents/spec.md`.

Cambio guiado por SDD con TDD estricto. Verificación: **PASS WITH WARNINGS** (776/776 tests, sin CRITICAL). Rastro de auditoría en `openspec/changes/archive/2026-07-02-sdd-context-awareness-reconciliation/`.

## [2.8.1] - 2026-06-29

### Fixed
- **Legibilidad del fallo del hook `pre-commit`**: el motivo del rechazo ya no queda enterrado bajo miles de líneas de salida de éxito. `scripts/hooks/pre-commit-hook.js` ahora invoca `scripts/check.js` con `stdio: "pipe"` (en vez de `"inherit"`): en éxito suprime la salida TAP y muestra solo una línea breve de progreso; en fallo vuelca la salida capturada y la cierra con un **banner `===`** que identifica el origen del fallo y los bypass disponibles, dejando el motivo como lo último y más visible. Los bypass existentes (`DISABLE_OSPEC_PRECOMMIT`, `DISABLE_OSPEC_ATTRIBUTION_CHECK`, `git --no-verify`) se preservan. Cambio guiado por SDD (ruta lite) con TDD estricto.

## [2.8.0] - 2026-06-29

### Added
- **`git-collaboration-guard` (advisory-first)**: nueva guarda en los hooks `PreToolUse` y `SessionStart` que prepara el harness para colaboración git multi-desarrollador. Detecta cuándo la sesión opera sobre la **rama por defecto** (resuelta vía `origin/HEAD`) y/o sobre un **árbol de trabajo sucio** (`git status --porcelain`), y al editar código o ejecutar `git commit` devuelve `ask` (nunca `deny` por defecto) con un aviso en español. `SessionStart` añade el aviso al iniciar en la rama por defecto.
- **Detección de árbol sucio**: tercer probe `git status --porcelain`; los ficheros sin trackear cuentan como sucio. El campo `dirtyTree` se **omite** (no se fija a `false`) cuando el probe falla, distinguiendo "limpio" (`false`) de "no se pudo determinar" (`null`).
- **Bypass por variable de entorno** `DISABLE_GIT_COLLABORATION_GUARD=true`: salta todas las llamadas a git y suprime los avisos.
- **Sanitización de nombre de rama anti prompt-injection**: `sanitizeBranchName` (paridad Go/Node) elimina caracteres de control, colapsa espacios y trunca a 120 caracteres antes de interpolar el nombre en el aviso visible por el modelo.
- **Recomendación "rama antes de código"**: el orquestador y las fases `sdd-propose`/`sdd-apply` recomiendan crear una rama antes de modificar código (advisory no bloqueante); la skill `branch-pr` documenta estrategias de colaboración multi-dev.

### Changed
- **Contratos de hooks `PreToolUse` y `SessionStart`**: se extienden para invocar la guarda de colaboración con *fail-open* por chequeo (si git no resuelve, cada campo falla abierto de forma independiente) y un **deadline compartido de 5 s** repartido entre los tres probes, con paridad estricta entre la implementación Go (`internal/hooks`) y el fallback Node (`scripts/hooks/*.js`). La regla DENY existente mantiene precedencia sobre la guarda (`ask`).
- **Propagación a los 4 targets**: las recomendaciones de prompts se regeneran en `claude`, `vscode`, `github-copilot` y `opencode` por el pipeline de build.

## [2.7.0] - 2026-06-27

### Added
- **Validación de fases con rutas declarativas**: nueva librería `flow-validator.js` y script `validate-phase.js` que validan transiciones de fase contra las rutas declaradas en `openspec/config.yaml`, bloqueando transiciones inválidas antes de ejecutarlas.
- **Ruta `bugfix`**: renombra la ruta `debug` a `bugfix` en la tabla de routing del orquestador, alineando la nomenclatura con Conventional Commits y añadiendo validaciones de transición al orquestador.
- **Propagación de campos `provides[]` en markers de federación**: `mergeMarkersIntoAtlas` copia campos no reservados (como `surface`) desde los `provides[]` entries del marker al contrato derivado del atlas, habilitando metadatos de contratos inter-miembro.
- **`SKILL_ENTRY_SCRIPTS` como roots del BFS de empaquetado**: los cuatro scripts de runtime de federación (`federation-marker.js`, `federation-explore.js`, `workspace-general-baseline.js`, `federation-baseline-orchestrator.js`) se añaden como roots explícitos del BFS en `gatherRuntimeScripts`, garantizando que el runtime de federación se empaquete en todos los targets.

### Changed
- **Eliminación de duplicación de prompts en agentes de fase**: refactorización de los agentes de fase para eliminar secciones de prompt duplicadas, consolidando la lógica en `sdd-phase-common.md`.
- **Extracción de referencias de habilidades grandes**: corrección de enlaces rotos en skills y extracción de contenido extenso a subdirectorios `references/` para cumplir el límite de 500 líneas de SKILL.md.
- **Relajación de deadlock en Strict TDD**: refinamiento de las reglas de mocks e higiene en el modo Strict TDD para evitar bloqueos cuando los tests requieren fixtures o mocks de infraestructura.
- **Documentación de convenciones**: limpieza de configuraciones muertas en `openspec/config.yaml` y documentación formal de convenciones del proyecto.

### Fixed
- **Bypass de capitalización en `install-target.js` en Windows**: canonicalización de rutas con `path.resolve` para evitar que diferencias de capitalización de letra de unidad (`C:` vs `c:`) eludan las guardas de seguridad de destino.
- **Paridad Go/JS en `session-start`**: corrección del bypass de `.gitignore` y alineación del comportamiento entre el binario Go y el fallback JS en el hook `session-start`.
- **Campo `capabilities` en `SkillEntry`**: añadido el campo faltante `capabilities` a la estructura `SkillEntry` para paridad entre las implementaciones Go y Node.
- **Propagación de errores de `fs.stat` en `cli.js`**: añadido `try-catch` para propagar correctamente errores de `fs.stat` en el pipeline de configuración.
- **Contradicción de permisos en `sdd-workspace`**: eliminada la contradicción entre la documentación y el comportamiento real respecto a permisos de escritura en repositorios miembro.
- **Approver neutral en `federation-baseline`**: neutralización del valor del approver a un valor target-agnóstico para evitar dependencias de plataforma en los gates de federación.

## [2.6.0] - 2026-06-22

### Added
- **Orchestrator Body Partitioning — CORE vs. circunstanciales**: Extracción de 5 bloques circunstanciales a archivos markdown puros de prosa bajo `skills/_shared/` (`route-brownfield.md`, `gate-4r-review.md`, `route-federation.md`, `dispatch-lifecycle-hooks.md`, `gate-archive-quality.md`) para optimizar el presupuesto de tokens.
- **Tabla de punteros en CORE**: Introducción de la sección `### Circumstantial Handler Pointer Table` en el orquestador (`agents/sdd-orchestrator.agent.md`) como punto único de resolución e importación bajo demanda para los handlers.
- **Test Estructural**: Incorporación del test estructural de integración `"real repo: orchestrator pointer-table refs resolve and handler sentinels absent from body"` en `scripts/configure/real-repo.test.js` para asegurar que el cuerpo del orquestador no exceda las 700 líneas y no contenga sentinelas inline de los handlers circunstanciales.

### Changed
- **Reducción de tamaño del CORE**: Reducción del cuerpo del orquestador en un **38% (de 986 a 607 líneas)**, cumpliendo con la meta de diseño.
- **Regeneración de Targets**: Actualización automática de los 4 targets generados (`claude`, `vscode`, `github-copilot`, `opencode`) propagando la tabla de punteros y los archivos `_shared/`.
- **Integración de Tests de Federation**: Adaptación de los tests de contrato de federación preexistentes para tolerar la distribución física de lógica en los archivos compartidos.

## [2.5.0] - 2026-06-21

### Added
- **Quality Gates declarativos** (`declarative-quality-gates`): nuevo bloque opcional `quality_gates:` en `openspec/config.yaml` evaluado por `sdd-verify` tras los pasos de test/build. Cuatro slots tipados (`tests`, `lint`, `architecture`, `security`) con campos `required`, `on_fail` (`advisory` por defecto | `halt`), `command` y `timeout_ms`. La ausencia del bloque es un no-op estricto: el comportamiento de verify es idéntico al baseline previo.
- **Núcleo de decisión puro `scripts/lib/quality-gates.js`** (sin I/O, espejo de `lifecycle-hooks.js`): `parseQualityGates`, `validateQualityGates`, `parseCoverage`, `classifyCoverage`, `classifyGate`, `enforceGate`, `aggregateStatus` y `buildAuditBlock`. Cubierto por 69 pruebas unitarias bajo TDD estricto.
- **Auditoría por gate en dos destinos**: tabla `## Quality Gates` en `verify-report.md` y bloque `gates.quality-gates` en `state.yaml` (hermano de `clarify` y `4r-review-gate`), escrito solo cuando hay política declarada.
- **Override de archivado con auditoría obligatoria**: el usuario puede forzar el archivado pasando un gate `halt` fallido mediante una justificación escrita, registrada en `state.yaml` (`gates.quality-gates.override`) y en `verify-report.md` con timestamp.
- **Migración de cobertura**: `quality_gates.tests.coverage.minimum` supersede a `rules.verify.coverage_threshold` cuando el bloque está declarado; al estar ausente, el campo legacy permanece activo (aditivo, retrocompatible).

### Changed
- **`sdd-verify` (SKILL + agente)**: nuevo paso 9a de evaluación de gates con ejecución acotada por `timeout_ms`, superficie de errores de validación, y escritura de auditoría *fail-closed* con read-back (envelope `blocked` ante fallo de persistencia).
- **`sdd-orchestrator`**: nuevo Archive Dispatch Guard *policy-aware* que lee config + `state.yaml` + envelope de verify, y confirmación de override en dos lugares antes de despachar `sdd-archive`.
- **`openspec-convention.md`**: documentación del bloque `gates.quality-gates`, el estado `error`, la asimetría de nombres `quality_gates`/`quality-gates` y el orden de las reglas de agregación.

### Security
- **Frontera de confianza de comandos de gate** (mirroring `run-command` de lifecycle hooks): los strings `command`/`coverage.command` se ejecutan con privilegio completo vía `sdd-verify` y fluyen por la evaluación `PreToolUse` DENY/ASK. Documentado que deben tratarse como configuración versionada y de confianza, sin secretos inline (usar variables de entorno o referencias a secret-manager).

### Fixed
- **Remediación 4R-CRITICAL** (cierre de bypass silencioso de archivado): una escritura de auditoría fallida en `state.yaml` con `sdd-verify` devolviendo `status: success` permitía al orquestador leer el gate como "ausente" y despachar el archivado saltándose un gate `halt` requerido. Cerrado por dos capas independientes — escritura *fail-closed* con read-back (H1) y guard *policy-aware* en el orquestador (H2) —; el override de medio escribir se cierra exigiendo confirmación en ambos destinos (H3). Estado `error` distinto para fallos de herramienta/timeout (H4/H5) y validación de rango de cobertura sin clamp (H6).

## [2.4.9] - 2026-06-21

### Added
- **Memoria Operativa del Proyecto** (`project-operative-memory`): se agrega soporte para la memoria operativa del proyecto en la carpeta `openspec/memory/` con contratos específicos de lectura y escritura por fase.
- **Stub de convenciones**: se crea `openspec/memory/conventions.md` con un preámbulo claro y un aviso de curación manual para los agentes.
- **Suite de pruebas estáticas**: se añade `scripts/operative-memory-contract.test.js` con 16 pruebas unitarias bajo TDD estricto que garantizan la integridad de las cláusulas y tablas de la memoria.

### Changed
- **`sdd-phase-common.md`**: se actualiza con un patrón de inicialización de 3 pasos (cargar skill, cargar protocolo compartido, leer ficheros de memoria operativa designados), la tabla de lectura por fase y la tabla de propiedad.
- **`sdd-archive`**: se añade el paso 4 para persistir decisiones resueltas (con estado `resolved`) desde `state.yaml` a `openspec/memory/decisions.md` (anteponiendo de forma reverse-chronological e implementando salvaguardas de sanitización/idempotencia).
- **`sdd-verify`**: se añade el paso 10b para persistir hallazgos mapeados como WARNING o BLOCKER en `openspec/memory/known-issues.md` (con sanitización/idempotencia).

## [2.4.8] - 2026-06-20

### Added
- **Sistema de capacidades tecnológicas** (`capability-stack-skills`): el harness ahora activa skills de stack de forma declarativa según el bloque `capabilities:` de `openspec/config.yaml`. El hook `session-start` lee las capacidades activas y las expone en su resultado; el registro de skills incluye el campo `capabilities` en cada entrada.
- **Nuevo módulo puro `capability-registry.js`**: parsea el bloque YAML de capacidades sin ningún efecto secundario (sin I/O, sin dependencias externas). Expone `parseCapabilities`, `capabilityNames` y `matchStackSkills` con validación exhaustiva de entradas y contrato de pureza formal documentado.
- **30+ nuevas skills tecnológicas** estandarizadas bajo la convención `stack-*` con frontmatter completo (`capabilities`, `license: Apache-2.0`, `metadata.author`, `metadata.version`):
  - Frontend: `stack-angular` (con 35 referencias completas de la API Angular 20), `stack-react`, `stack-react-testing`, `stack-react-performance`, `stack-vite`
  - Backend JVM: `stack-springboot`, `stack-springboot-security`, `stack-springboot-tdd`, `stack-springboot-verification`, `stack-kotlin`, `stack-kotlin-coroutines-flows`, `stack-kotlin-exposed-patterns`, `stack-kotlin-ktor-patterns`, `stack-kotlin-testing`, `stack-java`
  - Backend otros: `stack-go`, `stack-go-testing` (renombrado de `go-testing`), `stack-python`, `stack-python-testing`, `stack-dotnet`
  - Infraestructura/Datos: `stack-postgres`, `stack-sqlserver`, `stack-kafka`
  - Transversales: `accessibility`, `api-design`, `hexagonal-architecture`, `tdd-workflow`, `backend-patterns`, `frontend-patterns`, `design-system`, `ai-first-engineering`, `ai-regression-testing`, `architecture-decision-records`, `agent-harness-construction`, `agent-self-evaluation`

### Changed
- **`skill-registry.js`**: añade extracción del campo `capabilities` en cada entrada del registro mediante `extractCapabilities`; exporta `collectFiles` y `extractCapabilities` para facilitar las pruebas unitarias.
- **`session-start.js`**: integra `resolveWorkspaceCwd` de `pathsafe.js` para proteger contra path traversal en la resolución del workspace; aplana la lógica de seguridad del Agent Shield extrayendo `checkUnignoredEnvFiles` y `checkEmbeddedCredentials` como helpers independientes.

### Fixed
- **I/O resiliente en `skill-registry.js`**: lecturas asíncronas de archivos en `discoverSkills` y `calculateFingerprint` envueltas en `try/catch`; errores `ENOENT` se absorben con un warning en lugar de crashear (concurrencia segura ante archivos eliminados durante el escaneo).
- **Enmascaramiento de errores en `writeRegistryCache`**: introducido flag `writeFailed` para garantizar que las excepciones del bloque de limpieza `finally` no oculten el error original de escritura o renombrado.
- **Tolerancia a fallos de configuración en `artifact-store.js`**: la lectura inicial en `createArtifactStoreFromConfig` ahora captura errores de sistema de archivos (ej. `EISDIR`, `EACCES`) y degrada graciosamente al modo por defecto en lugar de propagar la excepción.
- **Control de excepciones de I/O en `session-start.js`**: las lecturas de `.gitignore` y `.git/config` absorben únicamente `ENOENT`; otros códigos de error (ej. `EACCES`) se loguean como warnings en lugar de ignorarse en silencio.

## [2.4.7] - 2026-06-20

### Security
- Integración de **AgentShield Security** en los hooks `SessionStart` y `PreToolUse`. Valida de forma proactiva archivos `.env*` y `.npmrc` sin ignorar en `.gitignore`, así como credenciales expuestas en `.git/config` (SessionStart). Bloquea accesos no permitidos a claves SSH, `.npmrc` y `.git/config` local, y consulta interactivamente sobre secretos o API keys en ficheros < 1MB (PreToolUse). Bypass vía `DISABLE_AGENT_SHIELD=true`.

### Added
- Integración de **Token Budget Advisor** en los hooks `PreToolUse` para controlar el volumen de tokens de la sesión (límite por fichero de 20k, límite acumulado de sesión de 90k en `.ospec/session/<changeName>/token-events.jsonl`). Bypass vía `DISABLE_TOKEN_ADVISOR=true`.
- Hook de Git `pre-commit` (instalable idempotentemente vía `npm run setup:git-hooks` usando `scripts/setup-git-hooks.js`) que valida la integridad del workspace corriendo `check.js` y bloquea commits que violen el ciclo **Strict TDD** (cambios de producción staged que carezcan de test o checklist staged). Bypass vía `DISABLE_OSPEC_PRECOMMIT=true`.
- Defensa en tres capas contra la **atribución de modelo/IA en commits**: regla `PreToolUse` DENY que intercepta `git commit` y escanea el mensaje antes de ejecutarse (sin bypass); hook de Git `commit-msg` (también instalado por `npm run setup:git-hooks`) que rechaza trailers de atribución y nombres de vendor/modelo, con bypass vía `DISABLE_OSPEC_ATTRIBUTION_CHECK=true`; y la capa pasiva de reglas existente.
- Diagrama arquitectónico de flujos del arnés en `docs/harness-runtime.md` y diagrama del ciclo y rutas de workflows en `docs/sdd-workflows.md` usando imágenes PNG.

### Fixed
- Frontmatter generado inválido: `setScalar` (`scripts/lib/frontmatter.js`) ahora entrecomilla los valores escalares que romperían el YAML plano (`: ` interno, indicadores iniciales, comentarios, etc.). El comando `sdd-workspace`, cuya `description` contiene `atlas: scaffold`, generaba frontmatter que el cargador descartaba en silencio (el comando se cargaba sin metadata); el target `github-copilot` ya no pre-entrecomilla `applyTo` para evitar doble comillado.
- Test de consumo acumulado en `pre-tool-use.test.js`: corregido mock de cambio activo temporal para evitar bypass de límites en entornos sin cambios activos en desarrollo.

### Changed
- Sincronización y auditoría de la documentación general (`README.md`, `harness-runtime.md`, `tdd-y-revision.md`, `comparacion-arneses.md`) eliminando las propuestas obsoletas de oportunidades de mejora técnica ya implementadas.

## [2.4.6] - 2026-06-19

### Security
- Paridad de validación de rutas entre el binario Go y los hooks JS: nuevo `scripts/lib/pathsafe.js` que replica `validatePath`/`resolveCwd`. Los hooks `subagent-stop`, `stop` y `pre-compact` ahora rechazan rutas relativas, con `..` o raíces del sistema de ficheros en `cwd` y `transcript_path`, evitando lectura fuera de límites y escritura dirigida a la raíz.

### Fixed
- Pérdida de datos en `caveman-compress`: la escritura del fichero comprimido es ahora atómica (`os.replace`); si falla, el original queda intacto y se elimina el backup para no bloquear un reintento.
- `federation-baseline-orchestrator`: `loadStatus` ya no convierte cualquier error de I/O en estado vacío (solo `ENOENT`), evitando reinicios silenciosos del progreso de baseline de todos los miembros.
- Iteración no determinista en `subagentstop.go`: las claves del map se ordenan antes de recorrerlas, garantizando una resolución de skill estable entre ejecuciones.
- Escrituras atómicas en `artifact-store.js` (`workspace.yaml`), `stop.js` (`latest.md`) y `federation-marker.js` (sin ficheros `.tmp` huérfanos en fallos de rename).
- `JSON.parse` con contexto de fichero en `target-transform.js` e instaladores globales (`install-global-opencode`, `install-global-copilot`), que ahora fallan con un mensaje accionable en vez de un `SyntaxError` opaco.
- `caveman-compress`: `call_claude` cae al CLI ante cualquier fallo del SDK (no solo `ImportError`) y trunca stderr; `validate` valida la existencia de los paths; salida forzada a UTF-8 para evitar `UnicodeEncodeError` en consolas Windows.

### Added
- Cobertura de tests para el paquete Python `caveman-compress` (`scripts/test_caveman.py`, 10 casos sobre backup-guard, retry-restore, escritura atómica, fallback del SDK y clasificación) y test de la rama de error de `jsonio.ReadInput`.

### Changed
- Refactor de legibilidad: extracción de helpers para aplanar el anidamiento en `route-dispatcher.js`, `store.go` y `ospec-state.js`; eliminación de variables muertas y de un IIFE en el código Go, y renombrados menores (`os2` → `goos`).

## [2.4.5] - 2026-06-19

### Added
- Ruteo de modelos para el target VS Code: habilitado el parámetro `model: true` en el perfil `vscode.js` para inyectar los modelos resueltos de `models.yaml` en el frontmatter de los agentes generados en `dist/vscode/`.
- Scripts de configuración automatizada: añadidos los comandos `"setup:vscode"`, `"setup:copilot"`, y `"setup:opencode"` para compilar y configurar automáticamente los targets locales y globales.
- Configuración automática de VS Code: el script `install-vscode.js` localiza y actualiza la ruta del plugin en el archivo `settings.json` del usuario (tanto para VS Code normal como Insiders), generando un backup previo.
- Robustez en instaladores globales: los instaladores de OpenCode y Copilot CLI ahora crean de forma recursiva sus directorios globales si no existen en el sistema.
- Comandos de recarga unificados: registrados `"reload:vscode"`, `"reload:copilot"` y `"reload:opencode"` para facilitar el ciclo de desarrollo.

## [2.4.4] - 2026-06-19

### Added
- Soporte para instalación global en `opencode`: añadido el script `npm run install:global:opencode` que compila el target, copia binarios, agentes, comandos, skills, instrucciones y plugins directamente en `~/.config/opencode/` e integra de forma automática los servidores MCP y reglas en `opencode.json`.
- Renombrado del agente en `opencode`: se traduce automáticamente `sdd-orchestrator` a `ospec-workflow` para mejorar la integración visual y el autocompletado con Tab en el cliente de OpenCode.
- Documentación detallada en el `README.md` y en `docs/plugin-installation.md` explicando las dos modalidades de instalación (local y global).

## [2.4.3] - 2026-06-19

### Fixed
- Claude agent visibility in VS Code: preserved `user-invocable: false` in the generated Claude agent frontmatter (previously stripped), preventing duplicate agent entries in VS Code and direct user-invocation in Claude Code.
- Setup tool resilience: updated `install-claude.js` and `cli.js` to fallback to Microsoft WinGet local package directories to find `claude.exe` when it is not present in the system PATH.
- Validator CLI compatibility: removed the unsupported `--strict` flag from the `claude plugin validate` command execution in `claude.js` profile, avoiding validation failures on standard installations.

## [2.4.2] - 2026-06-19

### Added
- Capability routing at launcher level (`ospec-hooks-launch.js`): Bypasses the Go binary and delegates to Node.js JS fallbacks for `session-start`, `pre-compact`, and `stop` hooks when running in `workspace-federated` backend mode.
- Hot path performance protection: skips configuration checks entirely for `pre-tool-use` and `subagent-stop` to avoid any I/O latency.
- Full unit test coverage in `ospec-hooks-launch.test.js` validating the routing logic and edge cases.

## [2.4.1] - 2026-06-16

### Fixed
- Hook runtime delivery: `hooks.json` invoked the compiled `ospec-hooks` binary
  directly, but that binary is gitignored and the publish workflow never built or
  bundled it, so it never reached the `release` branch — every install from
  `release` got a `hooks.json` pointing at a missing binary and all five hooks
  failed (`ospec-hooks: No such file or directory`). Hooks now run through
  `scripts/hooks/ospec-hooks-launch.js`, a Node launcher that prefers the
  per-platform Go binary and falls back to the Node hooks when none ships for the
  host. `publish-marketplace.yml` cross-compiles all four platform binaries
  (windows/amd64, darwin/arm64, darwin/amd64, linux/amd64) into the published tree.

## [2.4.0] - 2026-06-15

### Added
- `opencode` (opencode.ai / SST) target for the multi-target generator. Transforms
  the canonical source into opencode's native layout, verified against the official
  docs: agents to `.opencode/agents/*.md` (`mode: primary|subagent`, `tools:` as a
  map, `provider/model` slugs), commands to `.opencode/commands/*.md` (keep `agent:`
  routing; `${input:name}` → positional `$1`/`$2`, `${input}` → `$ARGUMENTS`), rules
  to `.opencode/instructions/*.md` referenced from `opencode.json`, and MCP folded
  into `opencode.json` (`mcp` with `type: local|remote`; VS Code `${input:NAME}`/
  `${NAME}` placeholders in env/header values rewritten to opencode's `{env:NAME}`).
  Because opencode has no
  shell-command hooks, the SDD runtime (`session-start` / `pre-tool-use`) is bridged
  through a JS plugin at `.opencode/plugins/ospec.js`. Gated by a dedicated Node
  validator (`scripts/configure/validate-opencode.js`) plus golden fixtures, wired
  into `node scripts/check.js`. Adds the `opencode` column to `models.yaml`.
- Phase `sdd-clarify` between `spec` and `design` to resolve design decisions early.
- GPT model routing tiers for `opencode` target in `models.yaml`.

### Changed
- Migrated the 5 hooks from JavaScript to a compiled Go binary (`ospec-hooks`), enhancing hook performance and robustness.
- Added path traversal validation for `transcript_path` and `cwd` inside the hooks runner.
- Handled hook event concurrency with file-based locking.
- Simplified installation with single commands per target (e.g. `npm run setup:claude`).
- Hardened multi-OS validation and workflow concurrency in CI.
- Unified routing dispatcher with intent-based routing and 4R review gate.

## [2.3.0] - 2026-06-12

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.4.0].

### Fixed
- Claude target tool grants now match the official Claude Code tools reference.
  The `edit` abstract tool mapped only to `Edit` (modify-existing), so every phase
  agent was granted a toolset that could not create the artifacts its own prose
  tells it to `Write` (`proposal.md`, `design.md`, `tasks.md`, spec deltas, source
  and test files). `edit` now expands to `["Edit", "Write"]`, mirroring the existing
  `search → ["Grep", "Glob"]` one-to-many mapping.

### Changed
- `execute` maps to `["Bash", "PowerShell"]` for the Claude target so test and build
  commands run cross-OS: on Windows without Git Bash the `Bash` tool is unavailable
  and `PowerShell` is the native shell tool. Where one shell tool is absent it is
  simply not loaded, so the grant is harmless. Aligns the agent toolsets with the
  existing multi-OS validation workflow.

## [2.2.0] - 2026-06-12

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.4.0].

### Added
- Multi-target plugin compatibility: a dependency-free generator
  (`scripts/configure/cli.js`) that transforms the canonical VS Code source into
  native trees for three targets — `claude` (a `.claude-plugin` bundle, gated by
  `claude plugin validate --strict`), `github-copilot` (the `.github/` layout:
  `agents/`, `prompts/`, `instructions/`), and `vscode` (identity). Includes a
  pure `target-transform` with declarative per-target profiles, context-aware
  tool-name substitution, path remapping and artifact drops, a tier-based
  `models.yaml` resolver, frontmatter helpers, the Claude orchestrator delivered
  as a skill, and committed golden fixtures. The source is never mutated; VS Code
  keeps loading it directly.
- YAML frontmatter (`name`, `description`) on the `agent-introspection` and
  `harness-audit` skills so the plugin validator stops warning.
- Brownfield bootstrap path: `sdd-baseline` agent, command, and skill to seed
  `openspec/specs/` with current-behavior specs in resumable per-domain batches.
- Baseline Advisory gate in the orchestrator for brownfield repos.
- Validation harness hardening: `node scripts/check.js` is now the single local
  and CI verification entry point, running native tests and generating GitHub
  Copilot output through the profile-level validator.
- GitHub Copilot distribution validator for required `.github/` layout, hook
  schema, frontmatter semantics, forbidden plugin residue, placeholder leaks,
  local absolute paths, and unexpected Markdown suffixes.
- Multi-OS GitHub Actions workflow (`validate-harness.yml`) covering Ubuntu,
  Windows, and macOS with Node.js 22.
- Canonical OSS files: `LICENSE` (MIT), `CONTRIBUTING.md`, `SECURITY.md`,
  `CODE_OF_CONDUCT.md`, and this changelog.

### Fixed
- Installation docs drift: hooks are Node.js (not PowerShell) and the MCP
  surface documents both Context7 and MarkItDown.
- P0 harness safety: removed legacy `.atl` registry inheritance from runtime
  guidance, unified skill registry cache resolution, and hardened PreToolUse
  command inspection for unknown tools carrying command payloads.
- GitHub Copilot validation robustness: required paths now check file vs
  directory type before traversal, and residue checks catch case-insensitive
  `vscode` references.

## [2.1.0] - 2026-06-11

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.4.0].

### Added
- Configurable model routing via `profiles/models/{default,cheap,premium}.yaml`;
  agents no longer hardcode a model name.
- Runtime lifecycle hooks (`SessionStart`, `PreToolUse`, `PreCompact`,
  `SubagentStop`, `Stop`) with a Node.js runtime under `scripts/hooks/` and a
  native `node --test` suite.
- Governance: blocking approvals persisted in `state.yaml` and delimited prompt
  boundaries separating intent, artifacts, standards, and approval context.
- Minimal default MCP policy (Context7 + MarkItDown), documented in
  `docs/mcp-policy.md`.

### Changed
- README documents the plugin runtime and standard/lite/fast-forward workflows.

## [2.0.0] - 2026-06-10

Esta versión no tiene tag ni GitHub Release. El cambio quedó incluido en [2.4.0].

### Added
- Spec-Driven Development workflow as a VS Code Agent Plugin: `sdd-orchestrator`
  coordinator plus phase agents (`explore`, `propose`, `spec`, `design`, `tasks`,
  `apply`, `verify`, `archive`) and `sdd-foundation` for greenfield discovery.
- OpenSpec as the versionable source of truth for each change.
- Interactive workflow gates through `vscode/askQuestions`.
- Strict TDD mode when the project exposes a compatible test runner.

[2.4.5]: https://github.com/snakeblack/ospec-workflow/compare/v2.4.4...v2.4.5
[2.4.4]: https://github.com/snakeblack/ospec-workflow/compare/v2.4.3...v2.4.4
[2.4.3]: https://github.com/snakeblack/ospec-workflow/compare/v2.4.2...v2.4.3
[2.4.2]: https://github.com/snakeblack/ospec-workflow/compare/v2.4.1...v2.4.2
[2.4.1]: https://github.com/snakeblack/ospec-workflow/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/snakeblack/ospec-workflow/releases/tag/v2.4.0
