# ospec frente a «Rethinking Claude Code best practices»

**Fecha:** 2026-12-18 · **Base:** ospec-workflow v2.214.0, con las citas de código revisadas en v2.216.0 · **Fuente:** [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices/), de Lydia Hallie, publicado el 2026-12-16.

Este informe contrasta el código y el roadmap de ospec con el artículo, y recoge las fricciones del flujo de cambios del 2026-12-18. Es de solo lectura y da origen a E1.160 a E1.169, E3.10 y E5.17, y a las notas de E1.28, E1.30, E4.18 y E4.19 del [roadmap](../roadmaps/harness-evolution.md).

## Resumen

1. **La tesis coincide con el Norte.** Las buenas prácticas pasan del prompt al entorno: lo que antes se pedía al modelo ahora lo garantiza el setup. ospec ya pone sus garantías en el CLI y en los hooks, no en el texto.
2. **El guard de ficheros del CLI no mira Bash.** El estado, el archivo, los recibos y la cuenta de turnos solo se protegen de las herramientas de escritura, y para tres de ellos ese guard es el único control.
3. **`ospec auto` con Claude corre sin red de seguridad propia.** Usa el modo `auto` del host, sin sandbox y sin comprobar antes que el guard de ospec está cargado, cosa que sí hace con Cursor, OpenCode y Antigravity.
4. **Nada protege la superficie que comprueba.** Un cambio puede tocar los hooks, los ajustes del host, `scripts/check.js`, los workflows o los tests sin que nada lo señale, salvo los `checks:` de `idd/config.yaml`.
5. **La revisión limpia es la excepción.** Solo `security-boundary` la exige, y un cambio `standard` sin señales cierra sin revisor.
6. **Faltan dos bucles:** aprender de lo archivado y arrancar la aplicación antes de cerrar.

## 1. Método y límites

- La tesis del artículo se resume de la lectura del 2026-12-18. No trae cifras que reproducir.
- Lo que se afirma de ospec se comprobó en el repositorio en v2.214.0, y las rutas y líneas se revisaron otra vez en v2.216.0. El estado de `main` se leyó de la API de GitHub el mismo día.
- El artículo habla de Claude Code. ospec sirve a siete targets, así que cada propuesta dice en qué hosts vale.

## 2. Qué dice el artículo

Con los modelos actuales, cada práctica pasa del prompt a una pieza del setup:

| Antes, en el prompt | Ahora, en el setup |
| --- | --- |
| Guiar al modelo paso a paso | El modelo, con el objetivo y los criterios de fin |
| Aprobar cada acción | El modo `auto` del host |
| Decirle qué no hacer | Reglas `deny` en los ajustes, el entorno y el sandbox |
| Pedirle que compruebe su trabajo | Tests, hooks, CI y un revisor con contexto limpio |
| Orquestar a mano | Una sesión principal que reparte hilos |

## 3. Dónde coincide ospec

| Práctica | En ospec |
| --- | --- |
| Menos guía en el prompt | Auditado en E4.19 ([análisis](2026-12-10-harness-audit.md)). Quedan tres boosters: dos **MUST** en `AGENTS.md` (líneas 3 y 30) y un MUST NOT en `rules/engram-session-memory.instructions.md:21` |
| Aprobar con el modo del host | `ospec auto` lanza Claude con `--permission-mode auto` (`scripts/lib/auto-hosts.js:121-132`) |
| Comprobar con tests y CI | `ospec check` corre los `checks:` del proyecto y `ospec close` revalida el estado; cambiar `checks:` abre `checks-changed` (`scripts/lib/idd-checks-config.js`) |
| Revisor limpio | `trust-review` corre en un agente aparte con hallazgos congelados, hasta `MAX_REVIEWS = 3` y solo con BLOCKER o CRITICAL como bloqueo (`scripts/lib/idd-review.js:38-41`) |
| Sesión principal con hilos | `idd-explorer` e `idd-worker` con `delegation: auto` (E1.129 y E4.13) |
| El hook de Stop no corre checks | Por diseño: solo recuerda el siguiente paso, una vez por huella del árbol (`scripts/hooks/lib/idd-nudge.js:9-14`), y el gate es `ospec close` |

## 4. Dónde choca

### 4.1 El guard de ficheros del CLI no cubre Bash

`writesCliOwnedFile` (`scripts/hooks/pre-tool-use.js:274-317`, aplicado en la línea 621) solo mira las herramientas cuyo nombre dice que escriben, y su comentario deja «Shell commands» a la revalidación de `ospec close`. Pero la spec de hooks admite que `close` solo revalida el estado de un cambio abierto: para `idd/archive/**`, `.ospec/review-receipts/**` y `.ospec/turns` ese guard es el único control (`openspec/specs/hooks/spec.md:1929`). Un `rm`, un `mv` o una redirección en Bash los cambian sin que nadie lo vea.

### 4.2 `ospec auto` con Claude, sin sandbox ni comprobación del guard

- El turno de Claude usa `--permission-mode auto` (`scripts/lib/auto-hosts.js:126`), que revisa cada acción con el clasificador del host, sin sandbox.
- Antes de lanzar, el conductor pregunta al host si el guard de ospec está cargado (`scripts/lib/auto-conductor.js:591`). Cursor, OpenCode y Antigravity lo responden (`auto-host-cursor.js:120`, `auto-host-opencode.js:183`, `auto-host-antigravity.js:340`); el host de Claude no define `guardRefusal`, así que una ejecución sin el plugin activo corre sin el guard.
- Solo Codex trabaja en un sandbox (`workspace-write`, `scripts/lib/auto-host-codex.js:6`), y `ospec doctor` avisa del sandbox de terminal de Antigravity porque bloquea el CLI (`scripts/lib/ospec-doctor-hosts.js:447-460`). Nada en ospec menciona el sandbox de Claude Code ni las sesiones en la nube (`CLAUDE_CODE_REMOTE`).

### 4.3 Nada protege la superficie de comprobación

ospec no escribe reglas `deny`. Un cambio puede editar `scripts/hooks/`, `.claude/settings*.json`, `scripts/check.js`, `.github/workflows/` o los tests, y el único cambio que abre un gate es el de `checks:` (`checks-changed`). El router de equipo ya escribe `enabledPlugins` y `extraKnownMarketplaces` en el `.claude/settings.json` del proyecto (`scripts/lib/claude-router.js:214-215`), así que ospec tiene dónde dejar un respaldo.

### 4.4 Un hook que falla, en `bypassPermissions`

Si el hook de PreToolUse no puede inspeccionar una llamada, el lanzador pide `ask`, o `deny` en una sesión automática; pero con `bypassPermissions` la deja pasar con un aviso (`scripts/hooks/ospec-hooks-launch.js:153-161`). En ese modo, el `ask` del guard de secretos también pasa a `allow` con aviso (`applyPermissionMode`, `scripts/hooks/pre-tool-use.js:495` y siguientes). Es la decisión de quien elige ese modo; un `deny` nunca se rebaja. Con reglas `deny` en los ajustes (4.3), el respaldo no dependería del hook.

### 4.5 La revisión limpia es la excepción

La única revisión obligatoria es `trust-review`, con la señal `security-boundary` (`internal/iddsession/catalog.json:32-34`). Un cambio `standard` sin señales cierra sin revisor. El artículo pide un revisor de contexto limpio como práctica general; si hace falta, E4.18 debe medirlo antes de imponerlo.

### 4.6 Faltan dos bucles

- **Retros.** Nada mina `idd/archive/` ni las PR para sacar las fricciones que se repiten; hoy salen cuando el usuario las nota.
- **Arrancar la app.** Ningún paso arranca la aplicación del proyecto antes de cerrar; solo corren los `checks:` que declara.
- **Sin gate para leer tests en rojo.** No se propone: E1.83 `acceptance-verify` ya deriva pruebas tras construir y las corre en la base y en la cabeza en riesgo `high`, y añadir un gate humano sobre cada test en rojo sería volver a aprobar a mano.

### 4.7 El propio repositorio

- No hay `.claude/settings.json` con reglas del proyecto (solo `settings.local.json`) ni `CODEOWNERS`.
- `main` sigue sin protección: el ruleset 18592390, «Main protect», tiene `enforcement: disabled` (E1.28, que espera a E1.30).
- El CI no tiene `if:` de job ni filtros `paths:`: los `if:` de `validate-harness.yml` y `build-hooks.yml` son de paso, por sistema operativo.

## 5. Fricciones del flujo del 2026-12-18

El primer intento de este cambio se abandonó el 2026-12-18 (`idd/archive/2026-12-18-roadmap-rethinking-practices/`): el diálogo respondía «Yes» a preguntas con opciones. De ese día salen estas fricciones, contrastadas con el código:

| Fricción | Evidencia | Tamaño |
| --- | --- | --- |
| En una feature, cada categoría de `open-facts` admite una sola pregunta y toda pregunta necesita categoría; una pregunta de alcance no cabe | `facts-undeclared` en `scripts/lib/idd-facts.js:181-190` | ítem propio |
| Un `record intent` rechazado deja la carpeta del cambio vacía | `idd/agent-standing-approval/`, vacía desde el 2026-12-11 | pequeña |
| `idd-explorer` solo recibe la petición literal y herramientas de lectura: no sirve con una URL ni con una petición que remite a la conversación | `agents/idd-explorer.agent.md:4`; ya observado el 2026-12-10 ([análisis](2026-12-10-unhobbling-harnesses.md#41-la-delegación-la-decide-el-cli)) | ítem propio |
| Un plan grande se construye de una pieza | `gate-dialog-options`: 3 unidades, 20 ficheros, `public-contract` y `persistent-data`, unas 1600 líneas frente al presupuesto de revisión de 400; el worker tardó 42 minutos y la primera batería completa llegó al minuto 39 | ítem propio |
| El effort `max` solo sale por tamaño | `scripts/lib/idd-contract.js:174`: dentro de `high`, solo el tamaño `large` da `max` | se descarta: es lo que se busca, y E1.169 evita que un plan partido llegue a `max` |
| Los tests del mod, fuera de `check.js` y del CI | No se confirma: `scripts/configure/e2e.test.js:123-143` corre `claude plugin test` sobre la fuente del mod, `check.js` lo descubre como cualquier `*.test.js` y el CI instala Claude Code en Linux (`.github/workflows/validate-harness.yml:78-80`); sin `claude` se salta | se descarta |
| El diálogo pregunta «una vez por sesión», pero es una vez por carga del mod | E1.159 | pequeña |
| El mod lanza un `ospec next` de más por cada cambio nombrado con un gate abierto | E1.159 | pequeña |
| El guard de Bash bloquea cualquier orden que contenga el texto `--source user-dialog`, aunque sea documentación | `scripts/hooks/pre-tool-use.js:202` | pequeña |
| En `user-decision`, `--option 1=` deja el `1=` dentro de la etiqueta de la opción | Visto el 2026-12-19 al abrir un gate `user-decision` para este análisis | pequeña |

Flakes del mismo periodo, para E1.30: `scripts/hooks/lib/idd-nudge.test.js:206` («the record keeps the most recent sessions and fingerprints», 65 s en Windows), cuyo `sessionStartNudge` descarta sin avisar un fallo de git o de escritura (`scripts/hooks/lib/idd-nudge.js:213-218`), y `scripts/hooks/ospec-hooks-launch.test.js`, que falló 3 de 3 veces en macOS, junto al ya anotado `scripts/hooks/pre-tool-use-auto.test.js:66`.

## 6. Qué se hace

| Hallazgo | Ítem |
| --- | --- |
| 4.1 | E1.160 `cli-owned-shell-guard`, a la cabeza del orden |
| 4.2, el guard | E1.161 `auto-claude-guard-check`, detrás de E1.160 |
| 4.3 | E1.162 `check-surface-gate`: un gate como `checks-changed`, no reglas `deny` |
| 4.2, el sandbox | E1.163 `auto-sandbox` |
| 4.3 y 4.4, el respaldo | E1.164 `settings-deny-backstop` |
| 4.6, arrancar la app | E1.165 `smoke-check-proposal` |
| 4.6, retros | E3.10 `archive-retro`, detrás de E3.7 |
| 4.5 | E4.18 mide también los cambios `standard` que cierran sin revisor |
| 4.7 | E1.28 añade «No Model Attribution» a los checks requeridos y un `CODEOWNERS` sin exigir revisión del propietario |
| Guía en el prompt | E4.19 se repite cuando cambia el modelo por defecto de un target |
| Comprobar la evidencia de ospec en el CI | E5.17 `ci-evidence-verify`, por demanda |
| 5, las pequeñas | E1.166 `idd-flow-small-fixes` |
| 5, una pregunta por categoría | E1.167 `open-facts-free-questions` |
| 5, el explorador | E1.168 `explorer-full-brief` |
| 5, los planes grandes | E1.169 `plan-split-before-build` |
| 5, los flakes | Notas en E1.30 |

E1.160 y E1.161 van a la cabeza; detrás, E1.166 a E1.169, y luego el resto del bloque C. E1.162 a E1.165 cierran el bloque C, detrás de E1.154.

## Fuentes

- [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices/), 2026-12-16.
- `scripts/hooks/pre-tool-use.js`, `scripts/hooks/ospec-hooks-launch.js`, `scripts/hooks/lib/idd-nudge.js`, `scripts/lib/auto-hosts.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-host-*.js`, `scripts/lib/idd-review.js`, `scripts/lib/idd-facts.js`, `scripts/lib/idd-contract.js`, `internal/iddsession/catalog.json` y `openspec/specs/hooks/spec.md` en v2.216.0.
- `docs/roadmaps/harness-evolution.md`: orden ▶ y fichas de E1.28, E1.30, E1.83, E4.18 y E4.19.
- API de GitHub, `repos/Snakeblack/ospec-workflow/rulesets`, 2026-12-18.
