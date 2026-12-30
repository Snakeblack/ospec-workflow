# opencode-doctor

## Intent and acceptance

Diagnosticar la instalación y la denegación del guard de OpenCode 2 en doctor

Acceptance: Con perfiles simulados, doctor --target opencode identifica la versión, cada copia y conflictos de skills, explica el entorno del servicio y solo acredita guardias verificados que deniegan y registran la petición en aislamiento.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T16:43:15.080Z):

> Solo E1.149 opencode-doctor según docs/roadmaps/harness-evolution.md, tras E1.148 publicada. Objetivo del usuario: ospec-workflow en OpenCode 2 en todos los entornos, especial atención Windows. Diagnosticar versión mínima CLI, todas las copias plugin y plugins en configuración y repositorio, skills ospec duplicadas en rutas de compatibilidad, variables de terminal vs servicio de fondo, y comprobar que el guard verificado deniega una petición sintética crítica. Reutiliza resolución y verificación de E1.146/E1.148, sin ejecutar plugins, shims ni código de proyecto no autenticado, sin shell, sin enviar datos, sin efectos en el repo. Mantener doctor de solo lectura y comprobaciones de otros targets intactas. Pruebas simuladas multiplataforma aisladas de config personal y sin omitir en Windows. El conductor se ocupa de la prueba viva Linux 2.5.1, no afirmarla realizada. Actualizar contratos y roadmap.

Answer 1 — open-facts, delegated, run auto-20261230-164216, 2026-12-30T16:43:32.550Z:

> ¿Qué versión mínima estable de la CLI exige doctor? → 2.0.32: primera referencia 2.x probada del guard en REQ-idd-031
> ¿Debe sugerir OPENCODE_DISABLE_CLAUDE_CODE_SKILLS al encontrar duplicados de Claude? → Sí, como alternativa opcional: evita borrar skills compartidas y explica el alcance
> ¿Qué gravedad tiene una skill ospec duplicada en una ruta de compatibilidad? → Aviso: varias instalaciones pueden coexistir y conviene identificar las rutas

Answer 2 — user-decision, user, 2026-12-30T16:58:59.518Z:

> Opción 1. Autorizar la corrección puntual para conservar el control y la prueba de aislamiento, repetir la batería y continuar en auto.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/ospec-doctor.js`
<!-- ospec:plan:end -->

El diagnóstico se integra en `ospec-doctor-hosts.js`. El informe de capacidades de `ospec-doctor.js` ya distingue la operación de prueba de la sesión a través de `hook-responds`, por lo que ese archivo quedó sin cambios.

## Decisions

<!-- ospec:decisions:start -->
- Sondear la CLI nativa externa y los guards verificados en un perfil temporal limpio. Exigir tanto la denegación como la petición de la sesión sintética y mantener desconocida la ejecución real del host.
<!-- ospec:decisions:end -->

Se comprueban las rutas `plugin/` y `plugins/` del usuario, de `OPENCODE_CONFIG_DIR` y del repositorio. Cuando el plugin es un enlace, se verifican los guards de ambas rutas antes de descartar duplicados. Una copia inaccesible impide acreditar la denegación del conjunto.

En Windows, la ruta de npm permite localizar el ejecutable nativo sin interpretar el `.cmd`. En POSIX, `execve` evita que un formato inválido termine en una shell. Las consultas de modelos y perfiles comparten el resultado obtenido en el entorno aislado, que puede omitir proveedores configurados solo en el perfil personal.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-30T17:01:14.912Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-30T17:01:14.912Z)
- ev-3: check-run for checks-pass (2026-12-30T17:11:45.305Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-30T17:11:45.305Z)
- ev-5: check-run for checks-pass (2026-12-30T17:16:02.895Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-30T17:16:02.895Z)
- ev-7: check-run for checks-pass (2026-12-30T17:25:51.023Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-30T17:25:51.023Z)
- ev-9: frozen-review for trust-review (2026-12-30T17:27:08.715Z, relayed)
- ev-10: living-doc-current for living-doc (2026-12-30T17:28:19.516Z)
<!-- ospec:evidence:end -->
