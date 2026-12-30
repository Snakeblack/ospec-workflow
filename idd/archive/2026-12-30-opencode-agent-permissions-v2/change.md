# opencode-agent-permissions-v2

## Intent and acceptance

Corregir los permisos y nombres de herramientas de los agentes de OpenCode 2

Acceptance: El trabajador puede cargar idd y leer su procedimiento instalado. Los revisores conservan solo lectura. El validador rechaza los nombres de herramientas antiguos. Las pruebas cubren rutas Windows y la documentación distingue la comprobación en vivo.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T07:49:55.530Z):

> E1.144 opencode-agent-permissions-v2 únicamente, del bloque OpenCode 2 reactivado por el usuario en docs/roadmaps/harness-evolution.md. Petición: necesito que ospec-workflow funcione correctamente en opencode 2 y en todos los entornos (pero especial atención a windows que suele dar problemas) ya hay cosas en el roadmap pero la idea es que funcione perfecto, hazlo en modo auto. Aplica el alcance de E1.144 con permisos mínimos, pruebas portables incluidas rutas Windows, validador, documentación y roadmap sin reactivar otras líneas. OpenCode instalado 2.6.4. No envíes el repo a OpenCode ni invoques inferencia externa para pruebas, la sesión conductora se encarga de la prueba viva aislada Linux.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/generator/spec.md`, `scripts/configure/__fixtures__/golden/opencode/.opencode/agents/ospec-workflow.md`, `scripts/configure/__fixtures__/golden/opencode/.opencode/agents/sdd-apply.md`, `scripts/configure/install-engine.js`, `scripts/configure/install-global-opencode.js`, `scripts/configure/opencode-discovery.test.js`, `scripts/configure/shared-dir.js`, `scripts/configure/validate-opencode.js`, `scripts/fixtures/context-baseline.json`, `scripts/lib/target-profiles/opencode.js`, `scripts/lib/target-transform.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener el mapa permission con denegación inicial. Limitar skill a los nombres requeridos y la excepción externa a directorios instalados concretos de solo lectura. Los procedimientos incrustados no necesitan habilitar la skill del rol.
- Distinguir la instalación local en .opencode/skills, que no requiere lectura externa, de la global. Proteger los destinos que contienen comodines y denegar la edición por herramienta del runtime.
- Usar la ruta física del destino para los permisos porque OpenCode coteja rutas externas canónicas. Conservar en la prosa la ruta elegida al instalar.
<!-- ospec:decisions:end -->

OpenCode 2 normaliza el mapa `permission` de 1.x. El generador conserva ese formato y usa `subagent` y `shell` en las instrucciones. El validador distingue las referencias a herramientas antiguas de las menciones a tareas y los bloques de código Bash.

El trabajador carga solo `idd`. En el descubrimiento delegado, el orquestador ejecuta `ospec foundation next` y registra las respuestas. Así Foundation puede preparar la ronda y editar el proyecto sin acceso a la consola. Los revisores y el explorador conservan únicamente `read`, `grep` y `glob`.

La matriz de capacidades en `docs/target-capabilities.md` recoge los permisos por rol y la prueba aislada en Linux con OpenCode 2.6.4. El trabajador recuperó la palabra de control de una skill ficticia global y el revisor no pudo crear el archivo. Las pruebas portables cubren unidades Windows, rutas UNC y `ospec.cmd`. La ejecución real en Windows queda sin verificar.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-30T07:56:47.337Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-30T08:01:52.162Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-30T08:03:11.833Z)
- ev-4: check-run for checks-pass (2026-12-30T08:05:26.077Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-30T08:05:26.077Z)
- ev-6: repro-run-pair for repro-test (2026-12-30T08:05:33.611Z)
- ev-7: frozen-review for trust-review (2026-12-30T08:09:50.067Z, relayed)
- ev-8: repro-run-pair for repro-test (2026-12-30T08:11:10.042Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-30T08:11:13.687Z)
- ev-10: check-run for checks-pass (2026-12-30T08:13:20.047Z)
- ev-11: adr-impact-declaration for adr-impact-declaration (2026-12-30T08:13:20.047Z)
- ev-12: repro-run-pair for repro-test (2026-12-30T08:18:03.659Z)
- ev-13: migration-test for migration-compat-and-test (2026-12-30T08:18:07.411Z)
- ev-14: check-run for checks-pass (2026-12-30T08:20:06.191Z)
- ev-15: adr-impact-declaration for adr-impact-declaration (2026-12-30T08:20:06.191Z)
- ev-16: frozen-review for trust-review (2026-12-30T08:23:53.643Z, relayed)
- ev-17: repro-run-pair for repro-test (2026-12-30T08:24:27.146Z)
- ev-18: migration-test for migration-compat-and-test (2026-12-30T08:24:30.988Z)
- ev-19: check-run for checks-pass (2026-12-30T08:26:29.807Z)
- ev-20: adr-impact-declaration for adr-impact-declaration (2026-12-30T08:26:29.807Z)
- ev-21: frozen-review for trust-review (2026-12-30T08:27:32.336Z, relayed)
- ev-22: living-doc-current for living-doc (2026-12-30T08:28:42.007Z)
<!-- ospec:evidence:end -->
