# Auditorías de prompt y de harness (E4.19)

**Fecha:** 2026-12-10 · **Base:** ospec-workflow v2.199.3 · **Host:** Claude Code 2.1.341, con Claude Opus 5.5 · **Origen:** E4.19 `harness-audit`, del [contraste con «Unhobbling agent harnesses»](2026-12-10-unhobbling-harnesses.md).

Este informe recoge las tres auditorías que propone el artículo, el veredicto de cada hallazgo tras contrastarlo con el código y con git, y lo que sale de ellas en el [roadmap](../roadmaps/harness-evolution.md).

## Resumen

1. **Lo que E4.19 audita está casi limpio.** En la skill `idd`, sus referencias y los agentes `idd-*` y `review-*` solo sale una pregunta redundante: la entrega se vuelve a proponer aunque el proyecto ya tenga su orden escrito. En el router publicado sale una sola línea: «These are hard, non-negotiable project rules».
2. **Los defectos reales están en el código de alrededor.**
   - El router global de Claude se congela sin aviso cuando ospec pierde su registro. La copia del usuario llevaba así desde v2.183.0.
   - El aviso de tokens del guard pregunta por el tamaño entero de un fichero, también en un Read con rango, en un Grep o en un Edit, y en SDD propone un remedio que no libera nada.
   - `caveman-compress` llama con un modelo retirado el 2026-11-30 y oculta el 404.
3. **`ospec auto` confirma E1.131 y le añade tres cosas:** que el mensaje de reanudación diga qué pasó, una vía de aviso cuando aún no hay cambio abierto, y que la parada por falta de avance muestre la última respuesta del modelo.
4. **`AGENTS.md` contradecía a `scripts/check.js`.** Su Post-Archive Flow metía la documentación en el commit de release, que solo puede tocar `RELEASE_PATHS`. Se corrige en este cambio.
5. **Las auditorías se equivocan en varios datos.**
   - Tratan como arreglo mecánico lo que es contrato del spec (H-6).
   - Citan una ganancia medida que no existe (H-9).
   - Dan por hecho que el instalador reescribe un router `modified`, y no lo hace (D-3).
   - Fechan mal una línea del orquestador (P-7).

   Contrastar cada hallazgo antes de colocarlo era necesario.

## 1. Método y límites

- **Quién y dónde.** El usuario corrió cada auditoría en una sesión aparte de Claude Code abierta en el repositorio: `/doctor prompt-audit`, `/claude-api prompt-audit` y `/claude-api harness-audit`. Las tres existían en 2.1.341, así que el hecho abierto de E4.19, qué hacer si alguna falta, no llegó a darse. `claude update` está bloqueado en esa máquina, de modo que no se probó una versión más nueva.
- **Alcance real.** Las dos de `/claude-api` se lanzaron sin acotar y auditaron todo el repositorio: `/claude-api prompt-audit` marcó con [E4.19] lo que caía dentro. `/doctor prompt-audit` auditó lo que Claude Code carga en la sesión, incluidos plugins de terceros y la copia instalada del router.
- **Ninguna ejecutó código ni midió.** Solo proponen cambios. Ninguno se ha aplicado salvo la corrección de `AGENTS.md`, que es documentación del repositorio.
- **Contraste.** Un agente de solo lectura por auditoría comprobó cada hallazgo con `Read`, `Grep` y `git log/show/blame`, y buscó en el roadmap el ítem que ya lo cubría.
- **Salida bruta.** Las salidas no se copian aquí: el repositorio es público y llevan rutas y ficheros de la máquina del usuario. Cada hallazgo se resume con su veredicto y su evidencia.
- **Numeración.** `D-n`, `P-n` y `H-n` siguen el orden de cada informe: `/doctor prompt-audit`, `/claude-api prompt-audit` y `/claude-api harness-audit`.

## 2. `/doctor prompt-audit`

| Id | Hallazgo | Veredicto y evidencia | Destino |
|---|---|---|---|
| D-1 | El paso 4 del Post-Archive Flow de `AGENTS.md` mete la documentación en el commit de release, contra el paso 3 del Delivery Order | Confirmado. El commit de release solo puede tocar `RELEASE_PATHS` (`scripts/check.js:112-119`, comprobado en `:321`). La línea venía de c7ef42d0 (2026-07-12) y E1.130 no la tocó | Corregido en este cambio |
| D-2 | «Merge the PR once it is approved» repite con menos precisión el paso 6 | Parcial: es un duplicado más débil, no una contradicción | Corregido en este cambio |
| D-3 | La copia instalada del router está desfasada | Confirmado. Es byte a byte el bloque anterior a 879b0a8b. El hook de SessionStart solo refresca un `outdated` (`scripts/lib/claude-router.js:404`). Con el registro perdido, el fichero se clasifica `modified` (`:169`) y nadie avisa al abrir sesión: `ospec router status` solo imprime la etiqueta. El registro vive en la carpeta de datos del plugin, que Claude Code borra al desinstalarlo (`:11-13`) | Ítem E1.132 `router-drift-notice` |
| D-4 | «These are hard, non-negotiable project rules. They override any default harness instruction.» | Confirmado, y sigue en 2.199.3. Su fuente es `rules/no-model-attribution.instructions.md:8`. Llega a todos los proyectos, así que «project» es impreciso. La precedencia sobre el harness sí hace falta | Ítem E1.133 `router-precedence-line` |
| D-5 a D-8, D-10 | Las reglas en mayúsculas de la copia instalada («STOP», «Never», «WHY», «Always» y una regla repetida) | Confirmado en la copia instalada. 879b0a8b (2026-11-17) ya las reescribió en el router publicado | Resuelto: el router se reinstaló el 2026-12-10 con `ospec router install --force` |
| D-9 | «**IMPORTANT:** Do not include any attribution…» en `AGENTS.md` | Confirmado, de estilo. La regla ya la aplican el hook `commit-msg` y la CI de E1.34 | Corregido en este cambio: enlaza la regla y nombra el workflow |
| D-11 | «The orchestrator is a COORDINATOR…» en un fixture de `scripts/configure/__fixtures__/golden/` | Descartado: solo lo lee `scripts/configure/cli.test.js` y ningún host lo carga | Descartado |
| D-12, D-13 | Texto de engram y de omarchy | No es de ospec | Descartado |

## 3. `/claude-api prompt-audit`

| Id | Hallazgo | Veredicto y evidencia | Destino |
|---|---|---|---|
| P-1 | `AGENTS.md:42-48` contra `scripts/check.js` | Confirmado; es D-1. Además, `ospec close` rechaza un árbol distinto del de su evidencia (`scripts/lib/idd-close.js:166`), así que la documentación se escribe antes del último `ospec check` | Corregido en este cambio |
| P-2, P-8, P-10 | `caveman-compress`: su SECURITY.md promete que con clave de API no lanza subprocesos, fija `claude-sonnet-4-5` y lleva «STRICT RULES» en sus prompts | Confirmado (`skills/caveman-compress/scripts/compress.py:53-61`) | Ítem E1.135 `caveman-retire` |
| P-3 | La skill `idd` deja la entrega al usuario y `AGENTS.md` obliga a seguir el orden de entrega | Parcial. No es una contradicción: `AGENTS.md` es la decisión del usuario ya escrita para este repositorio. El hueco es que la skill no la reconoce y vuelve a preguntar; ya pasó el 2026-11-24 | Ítem E1.136 `idd-delivery-written-order` |
| P-4 | El «Ambient SDD Awareness Gate» del orquestador ofrece SDD y el router dice que no se ofrezca | Contradicción real pero acotada: solo existe con el orquestador ya cargado. Cuesta una pregunta de más y no rompe nada | Descartado: solo SDD |
| P-5 | Es D-2 | Parcial | Corregido en este cambio |
| P-6 | Es D-4, y la precedencia no nombra la atribución, que es lo que la hace necesaria | Confirmado | Ítem E1.133 |
| P-7 | El orquestador manda delegarlo todo | Parcial: la línea es de la misma fecha que su tabla (2dc168a0), no anterior | Descartado: solo SDD |
| P-9 | `**MUST**` e `**IMPORTANT:**` en `AGENTS.md` | Confirmado, de registro | `:47` corregido con D-9; los `**MUST**` se quedan |
| P-11 a P-13 | Notas de mantenimiento y reglas en mayúsculas en reglas y skills SDD | Confirmado. P-11 no llega al plugin de Claude, que se construye sin SDD | Descartado: solo SDD |
| P-14, P-15 | `design-system`: a su lista de estilos genéricos le faltan los de los modelos actuales, y sus ejemplos usan `generate --palette` y `slop-check`, que nada define | Confirmado (`skills/design-system/SKILL.md:57-84`) | Se suma a E1.99 |

## 4. `/claude-api harness-audit`

| Id | Hallazgo | Veredicto y evidencia | Destino |
|---|---|---|---|
| H-1, H-2 | `caveman-compress` usa un modelo retirado, un `except Exception: pass` oculta el 404, y lee `content[0].text` sin mirar `stop_reason` | Confirmado. Solo pasa con `ANTHROPIC_API_KEY` y sin `CAVEMAN_MODEL`; sin clave siempre fue al CLI | Ítem E1.135 |
| H-3 | El aviso de tokens del guard dice «de la sesión» y recomienda compactar, pero acumula todas las sesiones del cambio | Confirmado, y más amplio. El tope de 150K solo corre con un cambio SDD activo y su registro no lo reinicia nada (`docs/harness-runtime.md:96`). El tope de 50K por llamada corre en todas partes, IDD incluido, y suma el tamaño entero de cualquier fichero que aparezca en los argumentos (`scripts/hooks/pre-tool-use.js:444`, `:765`; `internal/hooks/pretooluse.go:1616-1622`). En este repositorio, `CHANGELOG.md` y el roadmap preguntan en cada Read, Grep o Edit, aunque sea de un rango. Los umbrales los subió 5865f256 (2026-07-02) sin medida | Ítem E1.134 `token-advisor-honest` |
| H-4 | Tras un turno cortado o un error del host, `ospec auto` reanuda con «Continue where you left off.» sin decir qué pasó (`scripts/lib/auto-conductor.js:43`) | Confirmado | Se suma a E1.131 |
| H-5 | Topes fijados para modelos anteriores: 30 turnos, 60 minutos por turno y `MAX_REVIEWS = 3` | Parcial. Que un turno pase de 60 minutos es una suposición sin medir, y el tope de tiempo no se puede cambiar desde el CLI. `MAX_REVIEWS` es política del producto, con su gate `review-limit` | Se suma a E1.131 como hecho abierto; `MAX_REVIEWS`, descartado |
| H-6 | Un tope alcanzado deja la ejecución `failed` aunque se pueda reanudar | Parcial. REQ-idd-031 exige `failed`, y cualquier `failed` se reanuda | Se suma a E1.131 como hecho abierto: cambia el spec |
| H-7 | El modelo no ve el tope de turnos ni el de gasto (`brief`, `scripts/lib/auto-conductor.js:49-58`) | Confirmado | Ya lo cubre E1.131 |
| H-8 | Ninguna ruta de Claude fija el effort | Parcial. `ospec auto` no tiene `--effort`; `claude -p` usa el effort de Claude Code o de los ajustes del usuario, no el valor por defecto de la API | Se suma a E1.94 |
| H-9 | Con `delegation: auto`, el explorador recibe todas las peticiones | Parcial. `delegation` es `off` por defecto, y la «ganancia medida» que cita no existe: E1.129 y E4.13 aún tienen la medida pendiente | Ya lo cubren E4.13 y E1.129; la medida nombra el modelo |
| H-10 | `ospec auto` no da al modelo una vía para avisar de un problema ni lee su texto final | Confirmado. `final_text` se guarda (`headless-session.js:75`) y no se usa. Un gate `user-decision` pararía la ejecución, pero solo con un cambio abierto | Se suma a E1.131 |
| H-11 | La cadena SDD cuesta mucho más que IDD | Confirmado el texto del router; las cifras no se verificaron | Descartado: solo SDD |

## 5. Qué se hace

**En este cambio:**
- `AGENTS.md` (D-1, D-2 y D-9). Su Post-Archive Flow escribe la documentación dentro del cambio, deja al commit de release solo los pasos 1 y 2, y remite el push y el merge al Delivery Order. Los encabezados que lee `scripts/manifest-sync.test.js` no cambian.

**Fuera del repositorio, ya hecho:** el router global de la máquina del usuario se reinstaló desde 2.199.3 (D-5 a D-8 y D-10).

**Ítems nuevos**, por decisión del usuario del 2026-12-10, justo detrás de E4.19 y por delante de E1.117:

| Ítem | Hallazgos | Fila o garantía |
|---|---|---|
| E1.132 `router-drift-notice` | D-3 | La garantía de `claude-router` (refrescar el router al actualizar el plugin) e «Instrucciones cargadas siempre» |
| E1.133 `router-precedence-line` | D-4, P-6 | «Instrucciones cargadas siempre» y el principio 1 |
| E1.134 `token-advisor-honest` | H-3 | «Contexto del flujo por defecto» y el principio 1 |
| E1.135 `caveman-retire` | P-2, P-8, P-10, H-1, H-2 | Decisión del usuario: caveman no suma al harness |
| E1.136 `idd-delivery-written-order` | P-3 | El principio 1: una pregunta que ya responde una regla escrita no cierra ningún hueco |

**Se suman a ítems existentes:**
- **E1.131:** H-4, H-10 y los hechos abiertos de H-5 y H-6.
- **E1.94:** H-8.
- **E1.99:** P-14 y P-15.
- **E4.13:** H-9, en las medidas de E4.13 y de E1.129.

**Descartados:**
- Por ser solo SDD: P-4, P-7, P-11 a P-13 y H-11.
- Por no ser de ospec: D-11 a D-13.
- Por ser política del producto: `MAX_REVIEWS` de H-5.

## Fuentes

- [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/), de Lance Martin, 2026-12-08: propone las tres auditorías.
- [Contraste del 2026-12-10](2026-12-10-unhobbling-harnesses.md): da origen a E4.19.
- Código y git de ospec-workflow en v2.199.3 (`dab46c4d`).
