# opencode-hook-fallback

## Intent and acceptance

Ejecutar los hooks locales de OpenCode sin binario propio y empaquetar Windows y Linux ARM64

Acceptance: Sin Go ni binario vigente, setup e instalación de proyecto avisan e instalan. El plugin y la sonda de auto usan el guard local y deniegan una orden crítica sin shell ni ospec-hooks de PATH. Se conservan límites, paridad y referencias generadas. Build y publicación incluyen Windows y Linux ARM64.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-30T09:42:30.149Z):

> Solo E1.146 opencode-hook-fallback según docs/roadmaps/harness-evolution.md, tras E1.145. Sin Go ni binario propio, usar scripts locales, nunca un ejecutable ospec-hooks de PATH ni un shell. Revisar también el control de arranque de auto-host-opencode y el empaquetado ARM64. Preservar límites y ADR 0008 y 0010. Declarar --security. Mantener el presupuesto de 400 líneas revisables y las referencias generadas coherentes. Para temporales usar mktemp -d /tmp/codex-scratch.XXXXXXXX con limpieza EXIT al terminar. Petición: necesito que ospec-workflow funcione correctamente en opencode 2 y en todos los entornos (pero especial atención a windows que suele dar problemas) ya hay cosas en el roadmap pero la idea es que funcione perfecto, hazlo en modo auto. Evitar depender de configuración personal, usar entornos limpios y datos ficticios. Sin inferencia externa para pruebas. Actualizar roadmap, contrato y matriz de capacidades con la evidencia real. Respetar AGENTS.md y el probe Linux, si EPERM ceder el control al conductor con auto alert. No iniciar otro trabajador ni revisor.

Answer 1 — open-facts, delegated, run auto-20261230-094059, 2026-12-30T09:42:43.844Z:

> ¿Cómo ejecutar los scripts locales al faltar el binario? → Node en un proceso hijo: mantiene los límites de tiempo y salida de E1.145 y aísla los fallos.
> ¿Qué hacer si Go está disponible pero no consigue generar un binario vigente? → Avisar y usar Node: permite instalar sin ejecutar un binario obsoleto.
> ¿Cómo debe indicar ospec doctor el respaldo de OpenCode? → Informar del respaldo local como info: sigue el criterio de Claude y reserva los errores para instalaciones incompletas.

Answer 2 — user-decision, user-unverified, 2026-12-30T11:29:07.995Z:

> Opción 1, investigar y continuar. Investiga por qué faltó el contador de turnos, aplica una corrección adicional si se confirma la causa, repite las validaciones y continúa en modo auto.

Answer 3 — review-limit, user-unverified, 2026-12-30T11:42:15.921Z:

> Autorizar una revisión adicional para E1.146

Answer 4 — base-moved, user-unverified, 2026-12-30T11:43:29.738Z:

> Confirmar la nueva base 7cc577af de la versión 2.243.13

Answer 5 — review-limit, user, 2026-12-30T12:26:12.067Z:

> Autorizo una quinta revisión de confianza para corregir el hallazgo de enlaces y continuar en modo auto.

Answer 6 — user-decision, user, 2026-12-30T13:30:44.014Z:

> Autorizo corregir esos dos encabezados, conservar todo su contenido y reanudar el modo auto.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/build-hooks.yml`, `.github/workflows/publish-marketplace.yml`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/generator/spec.md`, `openspec/specs/hooks-runtime/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-global-opencode.test.js`, `scripts/configure/install-target.js`, `scripts/configure/install-target.test.js`, `scripts/configure/shared-dir.test.js`, `scripts/hooks/session-start.js`, `scripts/hooks/session-start.test.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/auto-host-opencode.test.js`, `scripts/lib/opencode-config.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor-hosts.test.js`, `scripts/lib/target-profiles/opencode-plugin.js`, `scripts/lib/target-profiles/opencode-plugin.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Compartir la resolución local del hook entre el plugin generado y la sonda de auto para que comprueben el mismo guard. Separar la raíz de scripts de la de skills en instalaciones de proyecto.
<!-- ospec:decisions:end -->

**Funcionamiento y mantenimiento**

Si falta el binario vigente, la instalación avisa y conserva los cuatro hooks locales de Node. El plugin usa un proceso hijo sin shell, con `windowsHide`, 4 s y 1 MiB de salida. Si encuentra un binario sin acreditar o el hook falla, no prueba otra implementación. El guard previo bloquea la acción y la censura retiene el texto ante fallos. El inicio de sesión y el fin de turno descartan respuestas fallidas.

El instalador registra la huella del binario fuera del proyecto. El plugin verifica los scripts y sus dependencias mediante un recorrido acotado y una huella de la versión. Al modificar esos archivos hay que actualizar la huella en `opencode-config.js`, regenerar el plugin y actualizar su huella en `auto-host-opencode.js`. Auto comprueba las rutas declaradas y reales antes de aceptar cada copia. La sonda exige que el guard deniegue la orden ficticia y registre la petición.

Para actualizar una instalación sin registro nativo, reinstalar desde una fuente de confianza. La instalación global conserva un `models.yaml` ajeno y distinto en `models.yaml.before-ospec`. Si esa copia ya contiene otros datos, se detiene sin sobrescribirlos.

**Alcance de la verificación**

En Linux, la instalación sin Go ni binario, el callback de OpenCode 2 y la sonda se probaron con datos ficticios y sin inferencia. La batería completa de `run-209` registró 5984 pruebas superadas, 0 fallos y 11 omitidas. La validación de la corrección pasó y la revisión de confianza quedó aprobada. Se simularon rutas de Windows. La ejecución nativa en Windows y la compilación y publicación de los artefactos ARM64 de Windows y Linux quedan pendientes de CI.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-30T09:47:10.420Z)
- ev-2: check-run for checks-pass (2026-12-30T09:53:57.783Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-30T09:53:57.783Z)
- ev-4: repro-run-pair for repro-test (2026-12-30T09:54:09.070Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-30T09:54:11.282Z)
- ev-6: repro-run-pair for repro-test (2026-12-30T10:02:10.554Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-30T10:02:12.754Z)
- ev-8: check-run for checks-pass (2026-12-30T10:04:06.949Z)
- ev-9: adr-impact-declaration for adr-impact-declaration (2026-12-30T10:04:06.949Z)
- ev-10: repro-run-pair for repro-test (2026-12-30T10:07:26.621Z)
- ev-11: migration-test for migration-compat-and-test (2026-12-30T10:07:28.827Z)
- ev-12: check-run for checks-pass (2026-12-30T10:09:24.316Z)
- ev-13: adr-impact-declaration for adr-impact-declaration (2026-12-30T10:09:24.316Z)
- ev-14: repro-run-pair for repro-test (2026-12-30T10:16:41.356Z)
- ev-15: migration-test for migration-compat-and-test (2026-12-30T10:16:43.607Z)
- ev-16: adr-impact-declaration for adr-impact-declaration (2026-12-30T10:17:48.722Z)
- ev-17: repro-run-pair for repro-test (2026-12-30T10:18:25.745Z)
- ev-18: migration-test for migration-compat-and-test (2026-12-30T10:18:28.005Z)
- ev-19: check-run for checks-pass (2026-12-30T10:20:23.530Z)
- ev-20: adr-impact-declaration for adr-impact-declaration (2026-12-30T10:20:23.530Z)
- ev-21: repro-run-pair for repro-test (2026-12-30T10:29:37.445Z)
- ev-22: migration-test for migration-compat-and-test (2026-12-30T10:29:39.795Z)
- ev-23: adr-impact-declaration for adr-impact-declaration (2026-12-30T10:30:44.181Z)
- ev-24: repro-run-pair for repro-test (2026-12-30T11:25:41.323Z)
- ev-25: migration-test for migration-compat-and-test (2026-12-30T11:25:43.774Z)
- ev-26: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:26:52.657Z)
- ev-27: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:30:44.225Z)
- ev-28: check-run for checks-pass (2026-12-30T11:33:54.338Z)
- ev-29: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:33:54.338Z)
- ev-30: check-run for checks-pass (2026-12-30T11:39:39.678Z)
- ev-31: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:39:39.678Z)
- ev-32: repro-run-pair for repro-test (2026-12-30T11:44:17.191Z)
- ev-33: migration-test for migration-compat-and-test (2026-12-30T11:44:20.074Z)
- ev-34: check-run for checks-pass (2026-12-30T11:46:16.521Z)
- ev-35: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:46:16.521Z)
- ev-36: repro-run-pair for repro-test (2026-12-30T11:53:56.775Z)
- ev-37: migration-test for migration-compat-and-test (2026-12-30T11:53:59.684Z)
- ev-38: check-run for checks-pass (2026-12-30T11:56:02.929Z)
- ev-39: adr-impact-declaration for adr-impact-declaration (2026-12-30T11:56:02.929Z)
- ev-40: check-run for checks-pass (2026-12-30T12:00:40.013Z)
- ev-41: adr-impact-declaration for adr-impact-declaration (2026-12-30T12:00:40.013Z)
- ev-42: repro-run-pair for repro-test (2026-12-30T12:27:02.939Z)
- ev-43: migration-test for migration-compat-and-test (2026-12-30T12:27:05.783Z)
- ev-44: check-run for checks-pass (2026-12-30T12:29:05.929Z)
- ev-45: adr-impact-declaration for adr-impact-declaration (2026-12-30T12:29:05.929Z)
- ev-46: repro-run-pair for repro-test (2026-12-30T12:38:21.148Z)
- ev-47: migration-test for migration-compat-and-test (2026-12-30T12:38:24.416Z)
- ev-48: check-run for checks-pass (2026-12-30T12:40:21.033Z)
- ev-49: adr-impact-declaration for adr-impact-declaration (2026-12-30T12:40:21.033Z)
- ev-50: frozen-review for trust-review (2026-12-30T12:42:47.401Z, relayed)
- ev-51: living-doc-current for living-doc (2026-12-30T13:31:58.246Z)
<!-- ospec:evidence:end -->
