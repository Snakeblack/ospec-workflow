# resiliencia-hooks-codex

## Intent and acceptance

Corregir la detección de Codex marketplace y aislar los fallos de los hooks opcionales de Engram en Windows

Acceptance: doctor --target codex y la autodetección reconocen el plugin de ospec habilitado e instalado por marketplace sin manifiesto nativo. El diagnóstico y setup:codex advierten sin bloquear de los riesgos observados de Engram en Windows, con pasos de recuperación concretos. Los fallos confirmados de memoria opcional no fuerzan el bucle de reinicios ni eluden guardas. Sin escrituras en Engram, cambios de confianza o dependencias nuevas.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T08:24:22.470Z):

> quiero saber exactamente por que ha pasado estos fallos, y por que ospec-workflow no esta preparado para esto, debe ser más resiliente, a ver si lo podemos resolver de raiz, engram no es mio no puedo hacer nada ademas no se si tengo la ultima version instalada pero bueno, la cuestion es no depender de eso si no que ospec-wokflow te asegure o minimice estos errores, cuando lo tengas todo solo haz la PR no hagas merge

Answer 1 — user-decision, user, 2026-12-30T09:40:36.187Z:

> ¿Autorizas investigar el bloqueo y repetir la validación para abrir solo la PR sin merge? → Investigar y continuar: comprobar el origen de los bloqueos, corregir la causa si está dentro del alcance y repetir la validación sin relajar controles. Abrir la PR solo si pasa, sin merge.

Answer 2 — user-decision, user, 2026-12-30T10:11:31.800Z:

> ¿Autorizas aislar la configuración de Git solo en las pruebas, diagnosticar los fallos restantes y repetir la validación completa sin cambiar controles ni componentes ajenos? → Aislar y validar: usar un entorno de pruebas limpio sin modificar la configuración global, contrastar los fallos con la base y abrir solo la PR si pasa todo. Parar si hace falta corregir otro componente.

Answer 3 — base-moved, user, 2026-12-30T10:47:28.654Z:

> Opción 1. Aprobar la nueva base de main. Los seis commits de las PR 787 y 788 pertenecen a otras entregas.

Answer 4 — user-decision, user, 2026-12-30T10:47:30.861Z:

> ¿Autorizas adaptar únicamente la simulación de rutas de las pruebas de Claude para Windows, volver a validar y abrir solo la PR si pasa todo? → Adaptar la prueba: reconocer la ruta de Windows en el sistema de archivos simulado sin tocar el módulo publicado ni relajar sus controles. Repetir la validación y abrir la PR sin merge si pasa todo.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `AGENTS.md`, `docs/plugin-installation.md`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `scripts/check.js`, `scripts/check.test.js`, `scripts/configure/codex-plugin-runtime.js`, `scripts/configure/codex-plugin-runtime.test.js`, `scripts/configure/engram-setup.js`, `scripts/configure/engram-setup.test.js`, `scripts/lib/codex-config.js`, `scripts/lib/engram-detect.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/ospec-doctor.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Mantener las comprobaciones de Engram de solo lectura y no fatales. Usar el CODEX_HOME activo. Advertir sobre el lanzador de Windows con límite de 2 s, el comentario de ruta desplazado que impide invocar el binario, el coste del cierre con doble PowerShell y la revisión en /hooks. No ejecutar hooks con datos de sesión, confiar automáticamente, parchear cachés ni mostrar datos sensibles.
- Reconocer el marketplace habilitado con evidencia de instalación, sin confundir cachés desactivadas con instalaciones ni romper el flujo nativo. En doctor, no informar ok si la sonda de ciclo de vida devuelve unknown.
- Proponer en AGENTS.md que solo el fallo inequívoco de memoria opcional degrade la memoria sin detener la entrega. Conservar la parada para cualquier guarda o fallo no identificado y omitir escrituras sin identidad confirmada. Mantener el cambio pequeño para una sola PR de hasta 400 líneas revisables.
- El plugin de Codex entrega la pauta de recuperación en SessionStart a los proyectos consumidores sin editar sus instrucciones y sin procesos adicionales por mensaje.
- Mantener las exclusiones personales de idd/ y openspec/ en el repositorio y en ospec. Aislar el fichero global de exclusiones únicamente en los procesos de la batería que crean repositorios de prueba. Verificar que se siguen aplicando sus reglas propias y que el entorno del usuario no cambia.
- Limitar la adaptación de Claude al mapa de rutas simuladas de fs.stat en las pruebas de Windows. Mantener intactas las comprobaciones de permisos y el módulo publicado.
- Aislar en la fase en serie del ejecutor las dos pruebas de permisos con plazo real de 4 s que fallaron por ETIMEDOUT en paralelo y pasaron por separado. Ejecutar cada archivo una sola vez, sin cambiar los límites ni los adaptadores.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-30T08:30:49.490Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-30T09:50:13.876Z)
- ev-3: repro-run-pair for repro-test (2026-12-30T10:11:53.688Z)
- ev-4: repro-run-pair for repro-test (2026-12-30T10:15:09.173Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-30T10:23:27.596Z)
- ev-6: repro-run-pair for repro-test (2026-12-30T10:24:24.895Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-30T10:24:59.687Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:03:51.212Z)
- ev-9: repro-run-pair for repro-test (2026-12-30T11:05:04.845Z)
- ev-10: migration-test for migration-compat-and-test (2026-12-30T11:05:52.174Z)
- ev-11: check-run for checks-pass (2026-12-30T11:26:30.158Z)
- ev-12: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:26:30.158Z)
- ev-13: living-doc-current for living-doc (2026-12-30T11:26:44.432Z)
<!-- ospec:evidence:end -->
