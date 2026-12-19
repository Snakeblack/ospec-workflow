# Auditoría del harness frente a «Rethinking Claude Code best practices»

**Fecha:** 2026-12-19 · **Base:** ospec-workflow v2.218.2 (`main`, `3d9906fd`) · **Fuente:** [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices/), de Lydia Hallie, publicado el 2026-12-16.

El [análisis del 2026-12-18](2026-12-18-rethinking-claude-code-best-practices.md) contrastó la tesis del artículo con ospec a alto nivel. Esta auditoría recorre el artículo práctica por práctica y mira lo que aquel dejó sin leer: quién hace cumplir cada regla dura, qué pasa cuando un hook no corre, si el CLI funciona dentro del sandbox, la integridad de los tests, la revisión, `ospec auto` y las sesiones en la nube. Es de solo lectura y da origen al bloque F del [roadmap](../roadmaps/harness-evolution.md): E1.173 a E1.195, y las notas de E1.28, E1.52, E1.85, E1.161 a E1.164 y E4.19.

## Resumen

1. **El guard falla abierto cuando su lanzador no corre.** Los hooks se lanzan con el `node` del `PATH` y un plazo de 5 s, sin `onFailure`. Si el proceso no arranca o agota el plazo, el host deja pasar la llamada en todos los modos, también en `ospec auto`.
2. **La procedencia más fuerte de una respuesta depende de una sola regla del hook.** Sin el hook, el modelo puede registrar una respuesta como `user-dialog`, que además queda fuera de la valla de turnos.
3. **Un check sin tests cuenta como superado** fuera del runner de Node, y una suite con todos los tests omitidos también.
4. **La evidencia del par rojo-verde no se ata a sus tests.** Después del verde se puede editar el test sin que la obligación se reabra.
5. **Las órdenes irreversibles tienen poco control.** `gh pr merge`, `git restore`, `git stash drop`, `npm publish` o un `DROP` por consola no abren nada, y el gate `irreversible-operation` depende de que el agente lo declare.
6. **En la nube ospec se apaga en silencio.** El router de usuario no viaja, el plugin no llega por el repositorio y el router manda ignorarse cuando falta la skill.
7. **Las garantías que solo viven en un hook no tienen respaldo.** Sin el hook quedan sin ningún control la lectura de secretos, las órdenes denegadas, la atribución y `user-dialog`; la valla de turnos y el recibo de revisión degradan de forma visible.
8. **Las instrucciones están limpias donde importa.** IDD, los agentes `idd-*`, los hooks y el mod no llevan énfasis en mayúsculas ni palabras de effort. El énfasis que queda está en SDD, en las skills `stack-*` y en las de utilidad.

## 1. Método y límites

- El artículo se leyó entero y se redujo a 125 prácticas, que aquí se citan como P1 a P125 en el orden en que aparecen.
- Cuatro lecturas independientes del repositorio en v2.218.2, una por parte del artículo: instrucciones (P3 a P14), permisos, hooks y sandbox (P15 a P52 y P73 a P85), comprobación, revisión y CI (P65 a P111), y orquestación y nube (P52 a P64 y P112 a P124). Las citas `ruta:línea` de cada hallazgo de la sección 5 se releyeron en HEAD.
- Lo que se dice del host sale de la documentación de Claude Code, consultada el 2026-12-19, y **no se probó en vivo**: la sección 2 lo separa del resto, y E1.184 lo convierte en una sonda.
- El estado de `main`, de los entornos y de los secretos se leyó de la API de GitHub el mismo día.
- Tres defectos pequeños se probaron en local con el código de HEAD: dos pasando una llamada de ejemplo al hook de Node y uno con `ospec status` desde una subcarpeta. Están en 5.2.
- El artículo habla de Claude Code. ospec sirve a siete targets, así que cada ítem dice en qué hosts vale.
- SDD queda fuera, por el principio 7 del roadmap.

## 2. Lo que hace el host, según su documentación

| Hecho | Página |
| --- | --- |
| Un hook de `PreToolUse` que sale con 1, no arranca o agota su plazo no bloquea la llamada. Solo bloquea la salida 2, o un hook que declare `onFailure: "block"`. El plazo por defecto es de 600 s | `hooks` |
| Los hooks y los servidores MCP locales corren fuera del sandbox, con el acceso del usuario | `sandboxing` |
| Dentro del sandbox, Bash escribe en los directorios de trabajo y en `$TMPDIR`. Escribir en `.claude/settings*`, `.mcp.json`, `.git/hooks`, `.git/config` y casi todo `~/.claude` puede fallar. `sandbox.filesystem.allowWrite` añade rutas | `sandbox-reference`, `settings-reference` |
| En una sesión en la nube, un plugin llega si está activado en la cuenta de claude.ai. Los de ámbito de usuario o local no llegan, y los marketplaces que el repositorio lista en `extraKnownMarketplaces` no se añaden, porque piden el diálogo de confianza. Si corren allí los hooks de un plugin no está documentado | `plugins/install`, `plugins/loading` |
| Nada de `~/.claude/` viaja a la nube. Un script de setup puede escribir `~/.claude/CLAUDE.md`. Los hooks y las reglas `deny` y `ask` del repositorio se aplican en una sesión con un solo repositorio | `cloud-environments`, `settings` |
| En un hilo de un Project cargan `CLAUDE.md`, `.claude/rules/` y las skills, los agentes y los comandos del repositorio. No corren los hooks, no se aplican las reglas de permisos y no carga `.mcp.json` | `claude-projects` |
| `CLAUDE_CODE_REMOTE=true` y `CLAUDE_CODE_REMOTE_SESSION_ID` marcan una sesión en la nube. No hay marca documentada de un hilo de un Project | `env-vars` |
| `claude -p` en modo `auto` sigue trabajando tras los umbrales de bloqueo del clasificador. Con `permissions.denyInsteadOfPrompting` el turno termina tras 20 bloqueos seguidos | `permission-modes`, `headless` |

## 3. Dónde cumple ospec

| Práctica | En ospec |
| --- | --- |
| P4 a P6: sin tours del código, sin palabras de effort, sin énfasis en mayúsculas | La skill `idd`, los agentes `idd-*`, los textos de los hooks y el mod tienen cero ocurrencias. El effort lo fija el perfil (`skills/idd/references/delegation.md:62,76`) |
| P7: el procedimiento, bajo demanda | En Claude, `AGENTS.md` no se carga siempre: el CLI lo pide al entregar (`scripts/lib/team-profile.js:126-136`) y `CLAUDE.md:7` solo lo enlaza |
| P10 y P11: tamaño comprobado | `scripts/fixtures/context-budget.json`: lo que se carga siempre ≤ 4096 B, el flujo por defecto ≤ 16 000 B y con memoria ≤ 18 000 B; la skill `idd` ≤ 12 KiB (`scripts/configure/idd-protocol.test.js:29,85`). En Claude: 3471 B, 14 783 B y 17 731 B |
| P13: la regla dura vive en código | Sección 4: el estado, la evidencia, `checks-changed`, `user-dialog`, el force push y la publicación los hace cumplir el CLI, un hook o el CI |
| P19 y P23: sin reglas `allow` que salten el clasificador | ospec no escribe reglas `allow` de Bash ni nada en `permissions.ask`, `deny`, `autoMode` o `sandbox`. Solo las 24 reglas de MCP de Engram en los ajustes del usuario (`scripts/lib/engram-claude-allow.js:15-21`) y `extraKnownMarketplaces` y `enabledPlugins` en los del proyecto (`scripts/lib/claude-router.js:331-334`) |
| P24: modo `auto` explícito en `-p` | `scripts/lib/auto-hosts.js:119-131`, sin `--dangerously-skip-permissions` |
| P39: un mod no aprueba | El mod de Claude devuelve el veredicto que recibe y solo añade contexto (`mods/claude/ospec-workflow-mod/hooks/register.ts:573-618`) |
| P66, P67 y P69: el rojo antes que el verde, y difícil de engañar | El par exige un rojo anterior con la misma orden en otro árbol (`scripts/lib/idd-check.js:276-287`) y la contraprueba corre el verde contra la base (`scripts/ospec.js:795-857`) |
| P97, P99 y P100: revisor limpio, con rondas acotadas | Solo BLOCKER y CRITICAL bloquean, hay tres revisiones como mucho y una corrección acotada (`scripts/lib/idd-review.js:38,41,105-109`). El tope de cinco nits no hace falta: un aviso nunca encadena rondas |
| P101: el riesgo no lo elige el autor | Rutas de riesgo por defecto y de la base (`scripts/lib/idd-impact.js:17-35`); retirar una señal que el diff confirma se rechaza (`scripts/lib/idd-record.js:949-957`) |
| P88, P91 y P93: el mismo CI en cada PR | Sin `paths:` ni `if:` de job, con `contents: read` y sin secretos en los workflows de PR, y sin `pull_request_target` (`.github/workflows/validate-harness.yml:8-15`) |
| P82: la batería | `scripts/check.js` no tiene dependencias npm, sale con 1 y nombra los fallos (`:176-181`, `:401-406`); tarda entre 90 y 107 s en local |
| P112, P117 y P121: una sesión principal que no se fía de los informes | El conductor decide por el disco (`scripts/lib/auto-conductor.js:447-453`), es secuencial y comprueba el entorno y los checks antes de arrancar (`:657-668`) |
| P28: la conversación no es una frontera | PreCompact pide conservar las instrucciones, las respuestas y las preguntas pendientes (`internal/hooks/precompact.go:149-188`), y el estado vive en disco |
| P122: modelo y effort por agente | E1.170 a E1.172 |

## 4. Reglas duras y quién las hace cumplir

P13 y P14 piden clasificar cada «nunca» y «siempre» del texto: una regla que no puede romperse necesita un hook, una regla `deny` o un check de CI. Se recorrieron el router, las reglas, `AGENTS.md`, la skill `idd` con sus referencias y los agentes `idd-*` y `review-*`.

| Regla | Quién la hace cumplir | Veredicto |
| --- | --- | --- |
| No escribir `state.yaml` ni mover o borrar bajo `idd/` a mano | Hook (`scripts/hooks/pre-tool-use.js:629`, `scripts/hooks/lib/shell-file-access.js:796-818`) | Garantizada donde hay `PreToolUse` |
| Evidencia solo de ejecuciones observadas; hecho solo con `close` | CLI (`scripts/lib/idd-close.js:110-128`) | Garantizada |
| Cambiar los checks pide aprobación | CLI (`scripts/lib/idd-checks-config.js:30-42`) | Garantizada |
| Un «sí» pelado no responde un gate | CLI (`scripts/lib/idd-record.js:836-846`) | Garantizada |
| `git push --force` | Hook, `deny` (`scripts/hooks/pre-tool-use.js:161-164`) | Garantizada |
| El explorador y los revisores no escriben | La lista `tools:` de cada agente | Garantizada |
| Publicar solo con el CI en verde | `.github/workflows/publish-marketplace.yml:44-49` | Garantizada |
| `user-dialog` solo lo registra el mod | Hook (`scripts/hooks/pre-tool-use.js:199-203`) | Parcial: sin el hook no hay control (5.1) |
| `delegated` solo lo registra el conductor | CLI (`scripts/lib/idd-record.js:636-640`) | Parcial: `OSPEC_AUTO_RUN` no está en la regla del hook (5.1) |
| Sin atribución en commits ni PR | Hook, `commit-msg` y CI (`.github/workflows/no-model-attribution.yml:38-45`) | Parcial: con `main` sin ruleset, el check en rojo no impide el merge (E1.28) |
| Nunca commitear en `main` | Hook, `ask` (`scripts/hooks/pre-tool-use.js:699-716`) | Parcial: no cubre `git push origin main`, y en `bypassPermissions` el `ask` pasa a `allow` |
| Abrir `irreversible-operation` antes de un paso destructivo | CLI, solo desde el diff o `--operation` (`scripts/lib/idd-signals.js:802-816`) | Parcial, y debería garantizarse (5.2) |
| Nunca debilitar un check o un test | `checks-changed`, solo para `checks:` | Parcial: E1.162 |
| El worker no resuelve gates, no cierra, no commitea ni empuja | Nadie (`agents/idd-worker.agent.md:27-29`) | Solo texto, y debería garantizarse: E1.85 |
| Nunca borrar ni empujar a `release`; fusionar solo con el CI en verde | Nadie | Solo texto, en este repositorio: E1.28 |
| Trabajar sin IDD solo si se pide; SDD solo bajo petición; no nombrar el protocolo en la documentación | Nadie | Solo texto, y está bien: es juicio |

## 5. Hallazgos

Gravedad: **alta** cuando una garantía falla abierta en el uso normal o algo irreversible queda sin control; **media** cuando hace falta un camino poco frecuente; **baja** cuando solo cuesta contexto o claridad.

### 5.1 Lo que hoy falla abierto

**El lanzador del hook (P73, P75 a P78; alta).** `hooks/hooks.json:10-16` lanza `PreToolUse` con el `node` del `PATH` y `timeout: 5`, sin `onFailure`. El lanzador responde `ask`, o `deny` en `ospec auto`, cuando su hijo falla (`scripts/hooks/ospec-hooks-launch.js:151-155`), pero eso exige que el lanzador corra. Si falta `node`, si el plugin está roto o si falla el `require` de `:124`, que está fuera del `try`, el proceso sale con 1 y, según la documentación del host, la llamada sigue. Lo mismo pasa si el host corta el hook a los 5 s. `ospec doctor` no lo ve, porque prueba el lanzador con su propio `process.execPath` (`scripts/lib/ospec-doctor.js:217`). Además, el plazo de git del guard, de 5 s (`internal/hooks/pretooluse.go:1540`), supera los 4 s que el lanzador da a su hijo (`scripts/hooks/ospec-hooks-launch.js:107`): en un repositorio grande, cada `git commit` acaba en «could not inspect». → E1.173.

**La procedencia `user-dialog` (P13, P116; alta).** El CLI acepta `--source user-dialog` con `OSPEC_GATE_DIALOG=1` en el entorno y un `shown` igual a lo que muestra `next` (`scripts/lib/idd-record.js:476-480`, `:610-612`), y el modelo puede reconstruir las dos cosas. La valla de turnos deja esa procedencia como está, «since the dialog waits for the user» (`scripts/lib/idd-contract.js:78-83`). La única barrera es la regla del hook que deniega fijar la variable (`scripts/hooks/pre-tool-use.js:199-203`), y esa regla no nombra `OSPEC_AUTO_RUN`, la marca de una respuesta `delegated` (`scripts/lib/idd-record.js:638-640`). → E1.174.

**Un check vacío (P65; media).** `countTests` reconoce `tests N`, «could not find … test» y «no tests ran» (`scripts/lib/idd-facts.js:391-401`). Con cualquier otro runner devuelve `null`, y `checks-pass` solo rechaza `run.tests === 0` (`scripts/lib/idd-check.js:113`). Pasan `go test` con `[no test files]`, Jest y Vitest con «No tests found», `cargo` con `running 0 tests`, mocha con `0 passing` y una suite de Node con todo omitido: `tests_passed` se guarda y no decide nada (`scripts/lib/idd-facts.js:409-418`). → E1.175.

**El par rojo-verde (P70, P72; media).** La evidencia de `repro-test` y `tdd-red-green` guarda los ids del rojo, el verde y la contraprueba, no el hash de los tests (`scripts/lib/idd-check.js:338-355`). Solo la evidencia de migración caduca con un árbol nuevo (`:410-419`). Después del verde se puede aflojar el test, o deshacer el arreglo y aflojar el test, y la obligación sigue satisfecha mientras los checks pasen. Cuando la contraprueba se salta, el par cierra igual (`:297-299`) y `close` solo avisa. Un rojo que es un error de carga cuenta como rojo, por decisión de E1.48, aunque no reproduzca el defecto. → E1.176.

### 5.2 El guard

| Hallazgo | Evidencia | Gravedad | Ítem |
| --- | --- | --- | --- |
| En Cursor y Codex, fuera de `ospec auto`, un fallo de inspección deja pasar la llamada: `allow` con aviso en Cursor y solo contexto en Codex (P18) | `scripts/hooks/ospec-hooks-launch.js:676-683`, `:252-256` | media | E1.177 |
| Con la censura de salida activa, `PreToolUse` no pregunta por un Read que la censura cubre. Si `PostToolUse` no corre, el secreto llega sin pregunta | `scripts/lib/target-transform.js:408-409`, `internal/hooks/pretooluse.go:1498-1522` | media | E1.178 |
| Los hooks corren `git diff`, `ls-files` y `status` fuera del sandbox sin anular `core.fsmonitor`, los `filter.*` ni los `diff.*.textconv` del repositorio. Con el sandbox encendido es un camino desde dentro hacia fuera (P52, P79) | `scripts/hooks/lib/idd-nudge.js:62-67,118-119`, `internal/hooks/gitstate.go:22,71` | media | E1.179 |
| Familias irreversibles sin ninguna regla: `git checkout -- <ruta>`, `git restore`, `git stash drop` y `clear`, `git branch -D`, borrar una rama remota, `gh pr merge`, `gh api …/merge`, `gh release`, `gh repo delete`, `rm -r` con opciones largas y `npm publish` (P29, P30) | `internal/rules/rules.json`, 20 reglas | media | E1.180 |
| Un `DROP` por `psql`, `terraform destroy` o `kubectl delete` no abre nada: el gate solo nace de `--operation` o de una sentencia en el diff. Una restricción dicha en la conversación («no hagas push hasta que lo vea») tampoco queda en ningún sitio que se haga cumplir (P28, P34) | `scripts/lib/idd-signals.js:44-58,802-816` | alta | E1.181 |
| El guard de secretos no ve `grep -r` sobre un directorio, `source .env`, `--env-file`, `curl -d @.env` ni `git show HEAD:.env`; por nombre solo reconoce `.env*`, `secrets.json` y `credentials`; exige el valor entre comillas, y no usa `.gitignore` (P27, P33, P37, P38) | `internal/hooks/shellfileaccess.go:195-196`, `internal/hooks/secretscan.go:76,298-303`, `internal/testdata/secret-guards/cases.json:275` | media | E1.182 |
| Ninguna orden dice que la sesión corre sin hooks. Las únicas pistas son `user-unverified` y `relayed` (P73, P81) | `scripts/lib/turn-fence.js:113-123`, `scripts/lib/idd-review.js:418-422` | media | E1.183 |

Tres defectos pequeños, de gravedad baja, probados en local el 2026-12-19. → E1.194.

- **Una URI `file:///` absoluta se queda sin el examen de contenido.** `extractPaths` le quita `file://` y después la barra inicial (`internal/hooks/pretooluse.go:940-943`, `scripts/hooks/pre-tool-use.js:471`), así que la ruta queda relativa y no resuelve a ningún fichero. Con un fichero cuyo contenido tiene una clave, la ruta llana da `ask` y la URI pasa sin respuesta. Un `.env` sigue preguntando por su nombre.
- **El guard no lee el `cwd` de la llamada.** Toma el directorio de `tool_input.cwd`, que el Bash de Claude Code no trae, y si falta usa el de su proceso (`internal/hooks/pretooluse.go:1068-1075`, `scripts/hooks/pre-tool-use.js:320-323`). Con el `cwd` de la llamada en `idd/` y el proceso en la raíz, `rm -rf archive/x` recibe la pregunta de borrado recursivo y no la denegación de fichero del CLI que recibe `rm -rf idd/archive/x`.
- **Desde una subcarpeta, el CLI toma esa carpeta como raíz** (`scripts/ospec.js:2139`). `ospec status` lanzado desde `docs/` dice que no hay cambios con uno abierto en la raíz; un `record intent` abriría allí otro `idd/`.

Lo que pasa con cada garantía cuando el hook no está cargado:

| Garantía | Sin el hook |
| --- | --- |
| Ficheros del CLI | Control parcial: `close` revalida el estado, pero no el archivo, los recibos ni `.ospec/turns` |
| Lectura de secretos y claves privadas | Sin control |
| `git push --force`, `rm -rf /`, `curl \| sh` | Sin control; en `ospec auto` con Claude queda el clasificador del host |
| Preguntas ante `reset --hard`, `clean` o `rm -rf` | Sin control |
| Atribución en commits y PR | Sin control en un proyecto de usuario |
| `user-dialog` solo desde el mod | Sin control y sin rastro (5.1) |
| Valla de turnos | Degrada de forma visible: `user-unverified` con aviso |
| Recibo de la revisión | Degrada de forma visible: `relayed` con aviso |
| Política de permisos de `ospec auto` | Sin control con Claude, Codex y Copilot, que no definen `guardRefusal` |
| Aviso de Stop, lista de SessionStart y resumen de PreCompact | No se inyectan; el estado sigue en disco |

### 5.3 La nube

- **El router no viaja o llega solo.** El de usuario vive en `~/.claude/rules/` (`scripts/lib/claude-router.js:3-6`). `ospec router install --scope project` lo deja en `.claude/rules/`, que sí carga en la nube, y declara el plugin en `.claude/settings.json` (`:324-350`), que allí no instala nada. Llega el router sin la skill, y el router dice entonces que se ignore (`rules/ospec-router.instructions.md:8`): el flujo se apaga sin aviso (P57, P59).
- **Nada detecta la nube.** Ningún fichero del producto lee `CLAUDE_CODE_REMOTE`. No hay guía ni instalación desatendida.
- **El estado local no acompaña.** `.ospec/` se ignora a sí mismo (`scripts/lib/ospec-gitignore.js:63-91`): un cambio abierto en local y seguido en la nube pierde los recibos y la cuenta de turnos, y una ejecución automática no se reanuda. Todo degrada de forma visible.
- **El router de equipo no fija versión.** Apunta a la rama `release` (`scripts/lib/claude-router.js:32`), y el arranque nunca lo refresca en el proyecto (`:422`).
- **Ya ocurrió.** La PR #385 de este repositorio salió de una sesión en la nube sin el flujo.

Gravedad media. → E1.184, la sonda, y E1.185.

### 5.4 `ospec auto`

- **Las denegaciones del host no se ven (P16; media).** El resumen del turno no lee lo que denegó el clasificador (`scripts/lib/headless-session.js:63-99`) y el bloqueo `permission` solo lee las peticiones de ospec (`scripts/lib/auto-conductor.js:302-303`). Una llamada denegada termina en `failed no-progress` tras dos turnos (`:529-534`), y `--allow` no la desbloquea. → E1.186.
- **La cola y el encargo (P120, P121; baja).** La persona aprueba «Work roadmap item X: título» (`scripts/lib/auto-queue.js:44-58`), sin el «hecho» de cada ítem ni su tamaño. El encargo (`scripts/lib/auto-conductor.js:62-74`) ya manda parar con `ospec auto alert` ante un problema que el agente no puede resolver. No pide preguntar antes de una acción que salga del repositorio, ni dice que una llamada denegada por el guard o por el host no se intenta por otra vía. → E1.187.
- **Copilot y Codex sin `guardRefusal`** (`scripts/lib/auto-host-copilot.js:71`, `scripts/lib/auto-host-codex.js:77`). → nota en E1.161.

### 5.5 Comprobación y revisión

| Hallazgo | Evidencia | Gravedad | Ítem |
| --- | --- | --- | --- |
| El revisor no recibe guía del proyecto. Su petición lleva rutas, pedido, digest y contrato, y revisa también lockfiles y ficheros generados (P99, P110) | `scripts/lib/idd-review.js:258-274`, `skills/_shared/review-judgment.md:7`, `scripts/ospec.js:1711-1717` | media | E1.188 |
| Nada se pide de la calidad de los checks ni se mide: `checks.md` no habla de salir con error, de un clon limpio, de servicios ni de rapidez, y el run no guarda su duración ni tiene plazo (P68, P71, P82) | `skills/idd/references/checks.md:1-50`, `scripts/ospec.js:773-775,1089,1211` | media | E1.189 |
| La PR no lleva riesgo ni reversión, que el estado del cambio ya guarda (P86) | `skills/branch-pr/SKILL.md:88-99` | baja | E1.190 |
| Nada ve un test existente que se borra o se debilita: `addedTests` solo cuenta líneas añadidas (P70) | `scripts/lib/idd-signals.js:599-611` | media | nota en E1.162 |
| El resultado del revisor entra como `relayed` sin recibo, siempre en los cinco hosts sin `SubagentStop` (P103) | `scripts/lib/idd-review.js:418-421` | alta | nota en E1.52 |
| La guía no nombra los tests de propiedad ni los diferenciales (P67) | `skills/idd/SKILL.md:124-139` | baja | E1.194 |

### 5.6 Instrucciones

- **Énfasis en mayúsculas (P6; baja).** Fuera de bloques de código, sin contar severidades ni niveles de escenario: 2 en lo que se carga siempre, 0 en IDD, 0 en hooks y mod, 24 en revisión, 15 en las skills de utilidad, 95 en `stack-*` y 384 en SDD. Corrige al análisis del 2026-12-18: el `MUST NOT` de `rules/engram-session-memory.instructions.md:21` no se carga siempre, solo con SDD (`scripts/configure/engram-scope.test.js:21-30`). → E1.191.
- **Reglas sin motivo (P12; baja).** `skills/idd/SKILL.md:114-115` y `:121-122`, `rules/no-model-attribution.instructions.md:12-13` y las líneas 12, 21 y 25 del router. La frase «say "let me verify"» es un arreglo de un modelo anterior (P8). En Claude quedan 625 B de margen en lo que se carga siempre. → E1.192.
- **Lo que el presupuesto no mide (P11; baja).** El listado de agentes (2875 B, 25 agentes), un techo absoluto para el de skills (7184 B, 53 skills) y los textos que inyectan los hooks. → E1.193.
- **Los límites del worker son solo texto (P13; media).** `idd-worker` tiene `execute` (`agents/idd-worker.agent.md:4`) y nada deniega que resuelva un gate, cierre o empuje (`:27-29`). → nota en E1.85.
- **Una regla de texto que puede pasar al código (P13; baja).** La regla 7 de la skill `idd` prohíbe reescribir un fichero cambiando su codificación o sus finales de línea (`skills/idd/SKILL.md:103-105`), y nada lo comprueba. `ospec check` puede avisar cuando un fichero del plan cambia de finales de línea. → E1.194.
- **Repetir la auditoría de prompt (P3).** Nada la dispara al cambiar el modelo por defecto. → nota en E4.19.

### 5.7 El propio repositorio

- **`main` sigue sin protección.** El ruleset 18592390 tiene `enforcement: disabled` y solo `deletion` y `non_fast_forward`. Los entornos `Preview` y `Production` existen sin reglas ni política de ramas. No hay `CODEOWNERS`.
- **La publicación se puede lanzar desde cualquier rama.** `publish-marketplace.yml` admite `workflow_dispatch` sin restricción, con `contents: write` (`:16-24`), toma la rama del dispatch (`:48`) y hace `push --force` a `release` (`:91`). → nota en E1.28, con la regla para `release` y «No Model Attribution» antes de publicar.
- **`AGENTS.md` es procedimiento.** Pesa 12 764 B y el 87 % es orden de entrega y release. En Claude no se carga siempre; en los demás hosts sí.
- **El gate de Go no deja evidencia.** `checks:` solo declara `node scripts/check.js`, y un cambio en `internal/` cierra sin que su evidencia haya corrido Go.
- **`check.js` calla y para pronto.** Sin `claude` lo anota y pasa (`scripts/check.js:376-379`), y el primer fallo de fase aborta las demás (`:401-406`).
- **Sus sesiones en la nube arrancan sin el flujo:** no hay router de proyecto.

→ E1.195 y nota en E1.28.

## 6. Descartado

| Lo que parecía un hueco | Por qué no lo es |
| --- | --- |
| El tope de cinco nits (P99) | Los avisos nunca bloquean y solo tienen una corrección |
| Que el autor se baje el nivel de riesgo (P101) | La retirada se rechaza cuando el diff confirma la señal |
| Concurrencia y solapes de ficheros en `ospec auto` (P121) | Una ejecución es secuencial |
| Disparadores por programación o por evento (P118) | Sin demanda mientras `ospec auto` corra en local |
| `ospec auto` no empuja ni abre la PR (P86) | Decisión de E1.108: la entrega es de la persona |
| Las reglas `allow` de Engram (P19) | Solo herramientas no destructivas, en los ajustes del usuario (#475) |
| `npm install` pregunta, en contra de P16 | Decisión del usuario del 2026-11-27 |
| El hook de Stop no corre checks y no hay gate humano sobre los tests en rojo | Decididos el 2026-12-18 |

## 7. Sin verificar

Lo recoge la sonda de E1.184 o el ítem que lo nombra:

- Si los hooks de un plugin corren en una sesión en la nube, y si el entorno trae Node 22 o superior.
- Si `gh` y SSH funcionan allí, que es de lo que depende la skill de entrega.
- Si la versión instalada de Claude Code admite `onFailure: "block"` (E1.173).
- Si un `ask` de un hook en modo `auto` llega a la persona o al clasificador.
- Si el directorio de trabajo del proceso del hook sigue al de Bash en cada host, que decide si el `cwd` que el guard no lee llega a ser un defecto real (E1.194).
- Qué hosts admiten una URI `file:///` en su herramienta de lectura (E1.194).
- Si el `env` de `.claude/settings*.json` llega a los hooks (E1.161).
- Si los hosts distintos de Claude cargan `AGENTS.md` en cada sesión (E1.195).

## 8. Qué se hace

El usuario eligió el 2026-12-19: todos los hallazgos entran, los cuatro que fallan abiertos van a la cabeza del orden y el resto forma el bloque F, detrás del bloque C; la nube entra con una sonda primero, y lo del repositorio va en un ítem propio y en E1.28.

| Hallazgo | Ítem |
| --- | --- |
| 5.1, el lanzador | E1.173 `hook-launch-fail-closed` |
| 5.1, `user-dialog` | E1.174 `dialog-provenance-proof` |
| 5.1, el check vacío | E1.175 `empty-check-not-evidence` |
| 5.1, el par | E1.176 `pair-evidence-tree-bound` |
| 5.2 | E1.177 `inspection-failure-deny`, E1.178 `redaction-fail-closed`, E1.179 `hook-git-hardening`, E1.180 `irreversible-command-rules`, E1.181 `project-destructive-commands`, E1.182 `secret-guard-readers-names` y E1.183 `hooks-observed-evidence` |
| 5.3 | E1.184 `cloud-session-probe` y E1.185 `cloud-session-readiness` |
| 5.4 | E1.186 `auto-host-denials` y E1.187 `auto-brief-and-queue` |
| 5.5 | E1.188 `review-project-guidance`, E1.189 `check-duration-and-quality` y E1.190 `pr-body-from-state` |
| 5.6 | E1.191 `plain-rules-outside-sdd`, E1.192 `rule-reasons` y E1.193 `context-budget-listings` |
| Los pequeños de 5.2, 5.5 y 5.6 | E1.194 `guard-small-fixes` |
| 5.7 | E1.195 `repo-own-setup` |
| Notas | E1.28, E1.52, E1.85, E1.161, E1.162, E1.163, E1.164 y E4.19 |

## Fuentes

- [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices/), 2026-12-16.
- Documentación de Claude Code, `code.claude.com/docs/en`, consultada el 2026-12-19: `hooks`, `sandboxing`, `sandbox-reference`, `settings`, `settings-reference`, `plugins/install`, `plugins/loading`, `cloud-environments`, `claude-projects`, `env-vars`, `permission-modes` y `headless`.
- `hooks/hooks.json`, `scripts/hooks/**`, `internal/hooks/**`, `internal/rules/rules.json`, `scripts/lib/idd-*.js`, `scripts/lib/auto-*.js`, `scripts/lib/claude-router.js`, `scripts/lib/ospec-doctor*.js`, `scripts/ospec.js`, `skills/idd/**`, `skills/branch-pr/SKILL.md`, `agents/idd-worker.agent.md`, `mods/claude/**`, `.github/workflows/**` y `scripts/check.js` en v2.218.2.
- `docs/roadmaps/harness-evolution.md`: fichas de E1.28, E1.48, E1.52, E1.83 a E1.85 y E1.160 a E1.165.
- API de GitHub, `repos/Snakeblack/ospec-workflow/rulesets` y `/environments`, 2026-12-19.
