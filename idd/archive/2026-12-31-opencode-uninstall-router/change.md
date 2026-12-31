# opencode-uninstall-router

## Intent and acceptance

Gestionar el router global de OpenCode y desinstalar desde fuentes por manifiesto

Acceptance: Los cuatro subcomandos de router con --target opencode gestionan el bloque global. Instalar y desinstalar conserva la configuración y el texto ajenos. El instalador y la guía explican la recarga en 2.x.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-31T00:54:10.984Z):

> E1.151 opencode-uninstall-router, únicamente el alcance de docs/roadmaps/harness-evolution.md, en auto. Preferir npm run uninstall:opencode desde fuentes si simplifica el alcance, respetar gates. Sesión principal ya verificó en vivo en Linux aislado OpenCode 2.5.1 y 2.7.0: opencode reload recarga el plugin en servicio, opencode service restart también, por marcador de versión. Router --target opencode global y desinstalación conservadora por manifiesto con pruebas sintéticas de ida y vuelta incluso Windows, CRLF, MCP y texto ajenos, rutas no seguras, archivos modificados, compatibilidad de instalaciones anteriores. Nunca tocar instalación real del usuario. Registrar riesgo security y migración cuando corresponda, actualizar guía y roadmap, intentar 400 líneas revisables incluidas pruebas y change.md sin debilitar garantías. Usar un perfil limpio sin depender de configuración personal.

Answer 1 — open-facts, delegated, run auto-20261231-005312, 2026-12-31T00:54:26.019Z:

> ¿Qué hacer si AGENTS.md contiene dos bloques de router o marcadores incompletos? → Rechazar la escritura: evita elegir un bloque y perder texto ajeno.
> ¿Debe router off seguir desactivado tras repetir setup:opencode? → Sí, hasta router install o remove: conserva la preferencia y distingue off de remove.
> ¿Cómo tratar un manifiesto anterior sin huellas de los archivos al desinstalar? → Detener la baja sin escribir y avisar: preserva los archivos que pudieron modificarse y permite actualizar primero.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/install/spec.md`, `package.json`, `scripts/configure/install-global-opencode.js`, `scripts/configure/install-global-opencode.test.js`, `scripts/configure/install-target.js`, `scripts/configure/shared-dir.test.js`, `scripts/configure/uninstall-global-opencode.js`, `scripts/lib/opencode-router.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

La prueba de directorios compartidos aísla el perfil de OpenCode y el inventario de K1 registra el nuevo módulo del router como posterior a K1.

## Decisions

<!-- ospec:decisions:start -->
- Ofrecer npm run uninstall:opencode desde fuentes para no borrar el propio ejecutable en uso en Windows.
- Vincular las huellas del manifiesto al recibo local de OpenCode fuera del destino. Conservar la copia original para restaurar ajustes intactos.
<!-- ospec:decisions:end -->

Sin huellas previas, guardar los archivos antiguos en un directorio de recuperación privado y avisar sobre los MCP que no se pueden atribuir al instalador. Al migrar desde 2.245.0 se conserva la configuración presente justo antes de actualizar. No se puede reconstruir el espaciado que la versión anterior ya quitó de AGENTS.md.

La baja valida las rutas y guarda una copia de los ajustes afectados antes de retirar archivos. Si se editaron los ajustes después de instalar, solo quita los servidores MCP cuya definición aún coincide con la registrada. Conserva el manifiesto hasta terminar con los archivos para poder reintentar una baja interrumpida.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: migration-test for migration-compat-and-test (2026-12-31T01:00:20.815Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-31T01:02:07.604Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-31T01:04:09.329Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-31T01:04:38.504Z)
- ev-5: check-run for checks-pass (2026-12-31T01:06:34.017Z)
- ev-6: contract-spec-and-test for contract-spec-and-test (2026-12-31T01:06:34.017Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-31T01:06:34.017Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-31T01:12:52.370Z)
- ev-9: check-run for checks-pass (2026-12-31T01:14:45.620Z)
- ev-10: contract-spec-and-test for contract-spec-and-test (2026-12-31T01:14:45.620Z)
- ev-11: adr-impact-declaration for adr-impact-declaration (2026-12-31T01:14:45.620Z)
- ev-12: migration-test for migration-compat-and-test (2026-12-31T01:17:24.767Z)
- ev-13: check-run for checks-pass (2026-12-31T01:19:17.381Z)
- ev-14: contract-spec-and-test for contract-spec-and-test (2026-12-31T01:19:17.381Z)
- ev-15: adr-impact-declaration for adr-impact-declaration (2026-12-31T01:19:17.381Z)
- ev-16: migration-test for migration-compat-and-test (2026-12-31T01:24:52.210Z)
- ev-17: check-run for checks-pass (2026-12-31T01:26:44.948Z)
- ev-18: contract-spec-and-test for contract-spec-and-test (2026-12-31T01:26:44.948Z)
- ev-19: adr-impact-declaration for adr-impact-declaration (2026-12-31T01:26:44.948Z)
- ev-20: frozen-review for trust-review (2026-12-31T01:27:56.882Z, relayed)
- ev-21: living-doc-current for living-doc (2026-12-31T01:29:06.824Z)
<!-- ospec:evidence:end -->
