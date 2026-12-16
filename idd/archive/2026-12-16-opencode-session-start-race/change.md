# opencode-session-start-race

## Intent and acceptance

En OpenCode 2.x el plugin inyecta los cambios abiertos la primera vez que ve cada sesión raíz, también cuando OpenCode publica session.created antes de que el plugin se suscriba (opencode run --standalone en frío)

Acceptance: En vivo en OpenCode 2.5.1, opencode run --standalone en frío entrega los cambios abiertos en el primer turno; un test con un ctx simulado en el que session.created no llega a la suscripción inyecta una sola vez por el nuevo camino; si llegan los dos caminos no se inyecta dos veces; la entrada de 1.x no cambia

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-16T22:28:02.136Z):

> Haz el ítem E1.143 opencode-session-start-race como cambio IDD

Answer 1 — open-facts, user, 2026-12-16T23:08:33.106Z:

> lo recomendado: 1) hook prompt de ctx.session y session.created como camino temprano, sin inyectar dos veces; 2) sin ctx.session.hook, solo session.created como hoy; 3) en memoria por proceso del plugin, un turno reanudado en un proceso nuevo refresca la entrada (se sustituye por clave), y sin entradas de instrucciones el camino nuevo no inyecta para no duplicar el mensaje sintético; 4) ctx.session.get como isRootSession, y si la lectura falla no se inyecta; 5) session-start y la inyección, una vez por sesión y proceso; 6) validate-opencode.js exige el hook prompt; 7) matriz «verificado en vivo en 2.5.1, también con run --standalone en frío; sin verificar en vivo en Windows», specs hooks-runtime y hooks con el camino del primer prompt, y E1.152 anota que el contexto al reanudar en un proceso nuevo queda cubierto
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/hooks-runtime/spec.md`, `openspec/specs/hooks/spec.md`, `scripts/configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js`, `scripts/configure/validate-opencode.js`, `scripts/lib/target-profiles/opencode-plugin.js`, `scripts/lib/target-profiles/opencode-plugin.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El camino nuevo es el hook prompt de ctx.session, que corre al admitir el prompt y antes del modelo; session.created sigue como camino temprano y un conjunto started por proceso evita inyectar dos veces
- El una vez vive en memoria por proceso: un turno reanudado en un proceso nuevo vuelve a inyectar y la entrada ospec-open-changes se sustituye por clave (verificado en vivo en 2.5.1)
- Sin entradas de instrucciones el hook prompt no hace nada: el mensaje sintético se duplicaría al reanudar, así que solo session.created lo manda
- La sesión raíz se distingue con ctx.session.get (isRootSession); una sesión ilegible no recibe nada y no se vuelve a consultar en el proceso
<!-- ospec:decisions:end -->

### Verificación en vivo

Hecha en OpenCode 2.5.1 en Linux, con `XDG_*` y `OPENCODE_CONFIG_DIR` aislados, el modelo gratuito `opencode/deepseek-v4.1-flash-free` y un repositorio de prueba con el cambio abierto `probe-readme`.

- **Sin el arreglo:** `opencode run --standalone` en frío respondía `NONE` y `session-start` no corría.
- **Con el plugin generado:** el modelo responde `probe-readme` en el primer turno, y `session-start` corre una vez con el `session_id`.
- **Al reanudar con `--session` en un proceso nuevo:** la sesión vuelve a recibir la lista. `instructions.entry.list` da una sola entrada `ospec-open-changes` antes y después del `put`.
- **Windows:** sin verificar en vivo.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-16T23:10:21.470Z)
- ev-2: check-run for checks-pass (2026-12-16T23:13:24.015Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-16T23:13:24.015Z)
- ev-4: living-doc-current for living-doc (2026-12-16T23:13:53.856Z)
<!-- ospec:evidence:end -->
