# Roadmap único de ospec-workflow

> **Versión de referencia:** v2.243.10, 2026-12-30.
> **Autoridad:** este es el único documento que fija dirección, prioridad, estado y criterios de cierre del harness. `docs/architecture/` queda reservada para la arquitectura vigente de ospec (E2.6), el análisis fechado (`docs/analysis/`) es evidencia, y el roadmap K1–K12 y su [arquitectura objetivo](archive/2026-10-03-arquitectura/README.md) están archivados.
> **Origen:** [auditoría del 2026-10-03](../analysis/2026-10-03-auditoria-harness-y-gentle-ai.md) y la decisión del mismo día de que SDD deje de ser el flujo por defecto.
> [**Ver prioridades y siguiente tarea**](#estado-y-orden) · **Regla de estado:** los hechos se contrastan con código y OpenSpec. Este documento no cambia el estado de ningún change.

## Norte

**ospec debe ser el harness que entiende el proyecto: qué se construye, para quién, con qué equipo, bajo qué atributos de calidad y por qué está hecho así. Debe aplicar ese conocimiento en cada cambio con la ceremonia que justifica su impacto, ni más ni menos, y cerrar cada cambio con evidencia comprobada por código.**

SDD resolvió un problema real: que el modelo construyera sin entender lo que hacía. Hoy cobra demasiado: 44–63 KB de orquestador, 60–75 KB de protocolo y un subagente por fase. Además, buena parte de esa ceremonia ni siquiera se cumple: `validate-phase` se ejecutó en ~10 % de los despachos observados. Los modelos actuales no necesitan que el proceso les dicte cada paso; necesitan saber qué importa en este proyecto y qué deben demostrar. ODD (gentle-ai) lo resuelve con un único documento por feature, pero sin conocimiento del proyecto: clasifica por tamaño y cierra cuando las tareas están hechas.

ospec adopta un flujo propio por defecto: **IDD, desarrollo guiado por impacto.** El impacto del cambio sobre lo que el proyecto sabe decide cuánta ceremonia merece, y la evidencia decide cuándo está terminado. SDD se mantiene como **modo opcional** para quien lo pida.

Cuatro movimientos, en este orden:

1. **Base sana:** que todo funcione en cualquier proyecto y en los 7 targets, cargando solo lo necesario.
2. **IDD como flujo por defecto:** obligaciones derivadas del impacto y comprobadas por el CLI `ospec`. SDD pasa a ser opcional.
3. **Conocimiento de primera clase:** una foundation que hace las preguntas de un proyecto serio y produce ADRs de arquitectura de verdad, que cada cambio consume por referencia.
4. **Demostración:** IDD se mide contra el modo SDD y contra gentle-ai con escenarios comparables.

## Principios

1. **Conocimiento antes que ceremonia.** Cada pregunta, documento o gate debe cerrar un hueco de conocimiento o sostener una garantía. Si no hace ninguna de las dos cosas, se elimina.
2. **Profundidad por impacto, no por tamaño.** Un cambio de dos líneas que contradice un ADR pesa más que un refactor mecánico de 500.
3. **Cierre por evidencia, no por documentos.** Un cambio está terminado cuando cada obligación tiene evidencia registrada por el CLI. No basta con que existan artefactos ni con que el modelo diga que funciona.
4. **Algoritmos en código, juicio en el modelo.** Señales, obligaciones, transiciones y registros los decide el CLI `ospec`. El modelo decide el contenido: qué preguntar, cómo diseñar y qué código escribir.
5. **Carga bajo demanda por construcción.** Nada entra en contexto si la tarea no lo necesita, y el presupuesto de bytes por target se comprueba en CI.
6. **Multi-target honesto.** Los 7 targets (Claude Code, Codex, GitHub Copilot, VS Code, Cursor, OpenCode y Antigravity) comparten semántica; cada uno declara sus capacidades reales y degrada de forma explícita.
7. **SDD es una opción, no el camino.** Sigue operativo para quien lo pida y comparte foundation, garantías y CLI, pero no recibe capacidades nuevas sin demanda.
8. **Las garantías vigentes se conservan como obligaciones:** Strict TDD con evidencia cuando el proyecto lo declara, review independiente con hallazgos congelados y una corrección acotada cuando el impacto lo pide, cierre transaccional, aprobaciones solo desde respuestas explícitas (desde E1.107, los hechos abiertos admiten también la autorización explícita de una ejecución automática, [ADR 0013](../architecture/decisions/0013-respuestas-delegadas.md)), estado en disco, fallo cerrado ante identidad ambigua y memoria sin autoridad. Ninguna se retira sin una equivalencia medida.
9. **Se construye con ospec.** En cuanto IDD sea el flujo por defecto (E1.6), los ítems de este roadmap se ejecutan con IDD y E4 mide el resultado.

## IDD: desarrollo guiado por impacto

| | SDD (modo opcional) | ODD (gentle-ai) | IDD (por defecto) |
| --- | --- | --- | --- |
| Unidad de trabajo | Fases con artefactos: proposal, spec, design, tasks, apply, verify y archive | Un documento por feature | Ninguno o un documento vivo, según las obligaciones del cambio |
| Qué decide la profundidad | La ruta elegida al inicio | Una clasificación inicial, con unas 400 líneas como heurística | Señales de impacto que calcula el CLI y recalcula con el diff real |
| Conocimiento del proyecto | Specs de comportamiento | Memoria | Foundation, ADR, atributos de calidad y equipo por referencia, más memoria |
| Cuándo está terminado | Verify contra los artefactos | Tareas completadas y review por riesgo | Cada obligación tiene evidencia registrada por el CLI |
| Coste fijo | Orquestador de 44–63 KB y un subagente por fase | Orquestador de 17–24 KB | Router de ≤ 4 KB y protocolo de ≤ 12 KB, en el hilo principal |

### El ciclo

```text
intención ─► ospec next ─► señales ─► obligaciones ─► el modelo trabaja
                 ▲                                           │
                 └───── ospec check (recalcula con el diff) ◄┘
                                     │
          listo · falta <obligación> · necesita tu decisión ─► ospec close
```

1. **Intención.** El modelo resume en una o dos frases qué se pide (bug, feature, refactor o documentación) y cómo se sabrá que está hecho. Solo pregunta si la intención es materialmente ambigua.
2. **Señales.** El CLI las calcula con esa declaración, las rutas que se van a tocar y, después, el diff real. Cada proyecto declara una vez en `idd/config.yaml` qué rutas corresponden a cada señal, con valores por defecto según el stack. Desde E3.2 también salen del mapa componente → conocimiento.
3. **Obligaciones.** Cada señal añade obligaciones concretas, cada una con su evidencia (tabla siguiente). No hay rutas ni recetas: la profundidad es la suma de lo que el cambio debe demostrar.
4. **Trabajo.** El modelo trabaja con las referencias de conocimiento que le pasa `ospec next`. El hilo principal conserva lo que toca al usuario: la intención, los hechos abiertos, los gates, el review, el cierre y la entrega. La construcción se hace en el hilo principal o, cuando el proyecto declara `delegation: auto` y `ospec next` devuelve el bloque `delegation`, en un worker con ventana de contexto propia; lo decide el CLI, no el modelo ni una pregunta en cada cambio (desde E4.13, [ADR 0014](../architecture/decisions/0014-construccion-delegada-en-un-worker.md)). Los demás subagentes son solo para explorar código grande o cuando una obligación exige independencia, como un review.
5. **Comprobación.** `ospec check` ejecuta los checks, lee la evidencia y recalcula las señales con el diff real. Una obligación nueva aparece en cuanto el diff la provoca; ninguna desaparece sin una decisión explícita.
6. **Cierre.** `ospec close` archiva de forma transaccional cuando no queda ninguna obligación pendiente. La entrega (PR y merge) la decide la persona.

### Señales y obligaciones

| Señal | Obligación | Evidencia que la cierra |
| --- | --- | --- |
| Siempre | Los checks que declara el proyecto (tests, lint y build) pasan | Ejecución registrada por el CLI, nunca la afirmación del modelo |
| El proyecto declara Strict TDD | Test en rojo antes del código en cada unidad de trabajo | Las dos ejecuciones de cada unidad, registradas por `ospec run` |
| Corrección de un bug | Test de reproducción que falla antes del arreglo y pasa después | Las dos ejecuciones, registradas por `ospec run` (receta Repair, piloto de v2.79.0–v2.80.0) |
| Más de una unidad de trabajo o una decisión no obvia | Documento vivo con el plan y las decisiones del cambio | El documento, al día en el cierre |
| Cambia un contrato público (API, CLI, esquema o formato de fichero) | Contrato de comportamiento actualizado y su test | El documento del contrato (patrones por stack y `contracts:` de `idd/config.yaml`) y el test |
| Datos o estado persistente (migración o formato en disco) | Compatibilidad o reversión declarada y test de migración | El test |
| Frontera de seguridad (autenticación, secretos, permisos o entrada externa) | Review independiente de confianza | Hallazgos congelados y, como mucho, una corrección acotada |
| Toca un componente con ADR o atributo de calidad (desde E3) | Declaración de impacto: ninguno, conforma, enmienda o contradice | *Fitness functions* del ADR (E3.3). Enmendar o contradecir requiere tu decisión |

**Cuándo pregunta IDD.** La intención ambigua y los hechos abiertos se aclaran antes de construir. Durante el cambio pueden surgir otras decisiones, por ejemplo si cambian las comprobaciones, se alcanza el límite de revisión o se enmienda un ADR. El [catálogo de gates](../../scripts/lib/idd-contract.js) fija los casos vigentes.

**Cómo se ve.** Un typo cierra sin documento ni preguntas, solo con los checks. Un bug cierra con su test de reproducción. Un cambio de API pública abre un documento vivo y actualiza el contrato y su test. Un cambio que contradice el ADR de integración se detiene hasta que decides.

**Qué reutiliza:** los suelos de riesgo de PP1/PP2 para las señales, la evidencia estructurada de Strict TDD, el gate de review selectivo con linaje acotado, la receta Repair del piloto, el archive transaccional y `ospec-state` y `result-envelope` para el estado. **Qué no usa:** Authority Store, permits ni attestations, que E1.5 retiró. Execution Graph y Assurance Graph siguen solo como parte del binding K7 del review.

**Hipótesis que E4 debe demostrar.** Frente al modo SDD, IDD gasta menos tokens sin dejar escapar más defectos. Frente a ODD, deja escapar menos defectos en los cambios que tocan contratos, datos, seguridad o arquitectura, con un coste comparable.

## Objetivos medibles

| Métrica | Línea base (v2.81.3) | Cierre E1 (v2.117.1) | Cierre E3 (v2.131.1) | gentle-ai | Objetivo | Etapa |
| --- | --- | --- | --- | --- | --- | --- |
| Instrucciones cargadas siempre (peor target) | 2,7–3,0 KB en los 7 targets desde v2.88.0, router incluido (antes, 63 KB en Codex y 23–26 KB en Cursor, Copilot, OpenCode y Antigravity) | 3,1–3,5 KB | 3,3–3,6 KB | Orquestador de 17–24 KB | Router de ≤ 4 KB | E0.2 ✅, E0.4 ✅ |
| Contexto del flujo por defecto | Orquestador SDD de 44–63 KB más 60–75 KB por fase | Router más protocolo IDD: 8,6–9,0 KB (12,8–13,2 KB con el listado de skills); orquestador por defecto, 0 KB | Router más protocolo IDD: 15,0–15,3 KB (17,3–17,6 KB con `memory-loop.md`); a 617 B del techo de 12 KiB de la skill | 17–24 KB | Router más protocolo IDD ≤ 16 KB | E1.6 ✅ |
| Agentes que cargan su skill en un proyecto consumidor | 100 % desde v2.83.0 (antes, parcial: `sdd-apply` y `sdd-clarify` sin skill) | 100 % | 100 % | — | 100 % | E0.1 ✅ |
| Obligaciones comprobadas por código | `validate-phase` en ~10 % de los despachos observados | 8 de 8 obligaciones, solo con evidencia que registra el CLI (la de ADR, activa desde E3.1) | 8 de 8, con las fitness functions de los ADR como runs `fitness` | Binario | 100 %, vía `ospec check` | E1.4 ✅ |
| Documentos creados en un cambio trivial | Los de la ruta lite | 0 | 0 | 1 | 0 | E1.6 ✅ |
| Preguntas antes de empezar un cambio | Hasta 4 por sesión | Un lote por cambio (3–7 preguntas) en `open-facts`; en el banco, 6 mensajes frente a 13 de SDD | Un lote por cambio en los 49 cambios IDD posteriores al checkpoint de la Etapa 1 (1–10 preguntas en los ítems) | 0–1 | Un solo lote de hechos abiertos antes de editar | E1 ✅ |
| Conocimiento capturado en foundation | 9 preguntas lineales | Sin cambios | Mapa por perfil (6 perfiles, 20 ranuras) con huecos explícitos; el de ospec, 16 `confirmed` y 3 `n/a` | Ninguno | Mapa de conocimiento por perfil, con huecos explícitos | E2 ✅ |
| ADRs de arquitectura (agnósticos de tecnología) | 0: los ADRs actuales son decisiones de desarrollo | Sin cambios | 11 ADR de arquitectura sin avisos de lint, 10 con fitness ejecutable; 62 impactos declarados por los cambios, 0 enmiendas | 0 | Desde foundation y desde los cambios que tocan arquitectura | E2–E3 ✅ |
| Skills instaladas por defecto | 82; 46 (+6 opcionales) desde v2.91.0 | 31, con SDD (`--with-sdd`) y 6 extras opcionales | 33 (entran `foundation` y `cncf-landscape`) | ~15 | 46 (+6 opcionales); las de fase SDD, en el paquete opcional | E0.3 ✅, E1.6 ✅ |
| Escenarios comparados | 0; línea base del modo SDD medida en los 6 (`sdd-baseline-3`, v2.107.1: 0 escapados, 65,7 M tokens) | 6 contra el modo SDD (`idd-2`: 0 escapados, 3,06 M tokens, el 4,7 %); falta gentle-ai | Sin cambios; contra gentle-ai, 6 en v2.133.0 (`idd-3` frente a `gentle-ai-1`: empate en aceptación y regresión, 26/26 frente a 24/26 hechos ocultos sin significación con una repetición, y 2,69 M frente a 6,16 M tokens, el 43,7 %; [revisión OSP-025](../analysis/2026-10-12-bench-gentle-ai.md#7-revisión-del-2026-10-13-osp-025)) | 6 (`gentle-ai-1`, v4.1.1: 2 escapados, 6,16 M tokens) | 6, contra el modo SDD y contra gentle-ai, publicados por release | E4.1 ✅, E4.2 ✅ |
| Tokens por ejecución del banco frente a gentle-ai | Sin medir | Sin medir | Sin medir. En E4.2 (v2.133.0): 0,44× con una repetición | 1× (referencia) | ≤ 1× en Claude y en agy sin escapar más defectos. En v2.151.0: 1,85× en Claude, con el doble conteo corregido ([auditoría del 2026-10-25](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md#2-corrección-del-banco-doble-conteo-de-los-tokens-de-idd-en-claude)), y 2,63× en agy | E4.15, E4.16, E4.14, E4.20 |

**Checkpoint de cierre de la Etapa 1 (2026-10-08): `continue`.** Todas las filas de la Etapa 1 cumplen su objetivo; método, cifras y salvedades en el [informe](../analysis/2026-10-08-checkpoint-etapa-1.md).

**Checkpoint de cierre de la Etapa 3 (2026-10-11): `continue`.** Cubre también la Etapa 2, que cerró sin checkpoint. Todas las filas de las dos etapas cumplen su objetivo, con dos salvedades: router más protocolo IDD queda a 0,7–1,0 KB de los 16 KB (pasa a E4.3) y ningún cambio real ha enmendado aún un ADR. Método, cifras y follow-ups en el [informe](../analysis/2026-10-11-checkpoint-etapa-3.md).

## Cómo se ejecuta este roadmap

- **Hasta E1.6,** cada ítem es un cambio directo en su rama, con el flujo de release de `AGENTS.md`, como v2.81.1–v2.81.3. Si cambia código, el test en rojo va primero. Si toca comportamiento especificado, actualiza la spec canónica de `openspec/specs/` en el mismo PR. No se usa SDD salvo que el ítem lo pida.
- **Desde E1.6,** cada ítem se ejecuta con IDD y E4 registra su coste.
- **Tamaño.** Si un ítem supera unas 400 líneas, se entrega en PRs encadenados; el ítem no se parte artificialmente.
- **Al cerrar un ítem:** mover su fila de la cola a las entregas y revisar el siguiente paso y seguir el orden de entrega de `AGENTS.md`. La versión de referencia solo cambia en la PR que publica versión: la que cambia lo que el plugin entrega.
- **Con `ospec auto`:** una ejecución es una sola entrega, de ordinario de 2 o 3 ítems. Su rama, sus commits, su tamaño y cuándo se entrega los fija el orden de entrega de `AGENTS.md`.
- **Al cerrar cada etapa:** checkpoint `continue | revise` contra la tabla de objetivos, con números.
- **Entrada de trabajo nuevo:** un ítem nuevo solo entra si dice qué fila de los objetivos mueve o qué garantía protege.
- **Lo aparcado** (al final) no se toca sin cumplir su criterio de reapertura.

<a id="orden-recomendado-de-trabajo"></a>

## Estado y orden

**▶ SIGUIENTE** · **PR8 · Revisar duplicación, código sin uso y coste de las pruebas**. [Por qué cambia el orden](#revisión-del-orden) · [Fuera de la cola y pausas](#fuera-de-la-cola) · [Entregas](#entregas)

**PR8 reanudada el 2026-12-29.** En PR8a (`pr8-check-fingerprints`), `check` y `run` con un único check derivan ambas huellas de una lectura del árbol antes de ejecutar y de otra después. Queda pendiente revisar las demás duplicaciones, el código sin uso y el coste de las pruebas y sus datos de referencia. La suite ya está dividida y las pruebas de navegador se ejecutan en serie. Se conserva la cobertura.

**PR8b · Instaladores.** `unused-install-helpers` retira tres funciones privadas sin llamadas. En `shared-install-helpers`, los instaladores de Codex y Cursor usan el motor común para consultar los atributos de un archivo y comparar su contenido. Cada uno mantiene su forma de resolver las rutas que aún no existen.

**PR8c · Marcadores de federación.** En `shared-marker-reader`, el atlas y el proceso de alta leen `federation.member.yaml` con el mismo analizador. El atlas mantiene la lectura de `workspace.yaml` y los avisos por marcadores ausentes o inválidos.

**PR8c · Validadores de contratos.** En `contract-checker-files`, nueve validadores comparten la conversión de rutas y dos reutilizan la lectura de cabeceras. Se mantienen los diagnósticos y las interfaces de los validadores.

**PR8c · Identidad de las revisiones.** En `lineage-canonical-json`, los linajes de revisión y verificación usan las funciones de `canonical-json.js` para serializar los datos y obtener sus huellas. Se mantienen los dominios y el formato de los registros existentes.

La corrección de CI se trata fuera de la cola. En la PR #750, el [push a main](https://github.com/Snakeblack/ospec-workflow/actions/runs/52163493693) repitió las ocho particiones y la cobertura de la [PR](https://github.com/Snakeblack/ospec-workflow/actions/runs/52162431213). El SHA de la rama solo identifica al segundo padre del merge `08857e7c`.

Leer C → F → D → E de arriba abajo. La prioridad indica impacto y respeta dependencias y pausas. **P1 alta** protege la seguridad o la evidencia. **P2 media** mejora la fiabilidad o mide resultados. **P3 baja** cubre mantenimiento, casos acotados y opciones futuras. Las etiquetas indican área, host o tema.

Fuera de la cola, `auto-delegation-consent` anticipa la consulta opcional sobre el envío de código al proveedor. La espera de 6 h 08 en E1.96 y las pausas de PR5 y PR6 motivan agruparla por lote. El host conserva la decisión sobre cada lanzamiento.

**PR7 resuelta** · `auto-delivery-order` alinea la entrega de lotes terminados con el orden escrito, la validación del árbol final y las aprobaciones tras E1.136. PR7 y PR8 son números internos de la revisión del 29 de octubre.

**Seguimiento separado de PR5** · Avisos sin bloqueo en las revisiones del 27 de diciembre.

- **2/4 · SubagentStop.** Con `agent_type` nulo, comprobar qué veredicto prevalece entre resultados hermanos (orden de inserción frente a claves ordenadas) y unificar el tratamiento de U+0085 y U+FEFF en los extremos de `agent_name`.
- **3/4 · PreToolUse.** En Go, un segundo objeto vacío `Tool_Input` puede ocultar las órdenes de `tool_input`. La corrección de `command` y `commands` solo cubrió las claves interiores.

| Ficha | Prioridad | Etiquetas | C · Delegación, revisión y pruebas |
| --- | --- | --- | --- |
| **PR8** | P3 | `pruebas` `mantenimiento` | Revisar duplicación, código sin uso y coste de las pruebas y sus datos de referencia. |
| [E1.52](#e152--review-frozen-tree) | P1 | `IDD` `revisión` `evidencia` | Comprobar el árbol revisado y exigir procedencia donde hay recibos tras la paridad de PR5. |
| [E4.18](#e418--review-detection-bench) | P1 | `banco` `revisión` | Tras E1.52, medir detección, falsos positivos y casos sin revisor antes de añadir más revisores. |
| [E1.59](#e159--idd-runtime-review) | P1 | `IDD` `revisión` `ejecución` | Detectar concurrencia, transacciones y reintentos por contenido tras la línea base de E4.18. |
| [E1.60](#e160--review-refuter) | P2 | `IDD` `revisión` | Intentar refutar una vez los hallazgos graves antes de fijarlos. Requiere E1.59. |
| [E1.62](#e162--sdd-review-adoption) | P2 | `SDD` `revisión` | Llevar a SDD las garantías de E1.50, E1.52, E1.59 y E1.60. |
| [E1.83](#e183--acceptance-verify-r3) | P1 | `IDD` `aceptación` `pruebas` | Verificar por separado el pedido en cambios de riesgo alto. Necesita el árbol de E1.52 y la línea base de E4.18. |
| [E1.84](#e184--preservation-test-r6) | P2 | `IDD` `regresión` `pruebas` | Probar en base y candidato el comportamiento que se debe conservar. Ya puede reutilizar la contraprueba de E1.48. |
| [E3.10](#e310--archive-retro) | P2 | `IDD` `archivo` `PR` | Buscar fricciones repetidas en cambios y PR. E3.7 y el banco de resiliencia E4.21 ya están entregados. |
| [E1.54](#e154--lock-reclaim-rename-residuo-de-e146) | P3 | `CLI` `concurrencia` | Reclamar un bloqueo caducado sin borrar el de otro proceso. |
| [E1.88](#e188--js-typecheck-r13) | P3 | `CI` `JavaScript` `tipos` | Comprobar tipos por módulo con JSDoc y `tsc`, empezando por `idd-*.js`. |
| [E1.154](#e1154--execution-profile-sdd-go) | P3 | `SDD` `Go` `perfiles` | Llevar el perfil de ejecución a las fases SDD y comprobar la paridad de su cálculo en Go. |
| [E1.162](#e1162--check-surface-gate) | P1 | `IDD` `permisos` `pruebas` | Pedir aprobación si el cambio toca hooks, ajustes, pruebas o flujos que verifican el propio cambio. |
| [E1.163](#e1163--auto-sandbox) | P1 | `auto` `aislamiento` | Aislar cada turno. Comprobar antes si el entorno permite escribir `.git/config`. Si lo permite, adelantar E1.179. |
| [E1.164](#e1164--settings-deny-backstop) | P1 | `hooks` `permisos` | Respaldar el control de permisos con reglas de denegación del host si falla el hook. |
| [E1.165](#e1165--smoke-check-proposal) | P2 | `IDD` `pruebas` `arranque` | Proponer una prueba que arranque la aplicación del proyecto. |

| Ficha | Prioridad | Etiquetas | F · Protección y ejecución sin supervisión |
| --- | --- | --- | --- |
| [E1.177](#e1177--inspection-failure-deny) | P1 | `hooks` `Cursor` `Codex` | Denegar fallos de inspección interactivos donde el host no puede preguntar. |
| [E1.178](#e1178--redaction-fail-closed) | P1 | `hooks` `secretos` `Claude` | Pedir confirmación al leer secretos si no consta que la censura de salida funciona. |
| [E1.179](#e1179--hook-git-hardening) | P1 | `hooks` `Git` | Impedir que Git ejecute órdenes del repositorio. La condición de E1.163 prevalece sobre este puesto tras E1.178. |
| [E1.180](#e1180--irreversible-command-rules) | P1 | `hooks` `permisos` | Cubrir más órdenes irreversibles en interactivo y en modo automático. |
| [E1.181](#e1181--project-destructive-commands) | P1 | `IDD` `permisos` | Admitir también las órdenes destructivas que declare cada proyecto. |
| [E1.182](#e1182--secret-guard-readers-names) | P1 | `hooks` `secretos` | Ampliar la detección de lectores y nombres de archivos sensibles. |
| [E1.183](#e1183--hooks-observed-evidence) | P1 | `IDD` `hooks` `evidencia` | Mostrar y guardar si los hooks actuaron en la sesión. |
| [E1.184](#e1184--cloud-session-probe) | P2 | `Claude` `nube` | Medir qué carga una sesión remota y un hilo de proyecto antes de diseñar E1.185. |
| [E1.185](#e1185--cloud-session-readiness) | P2 | `Claude` `nube` `instalación` | Adaptar la guía, el enrutamiento y los avisos según el resultado de la sonda. |
| [E1.186](#e1186--auto-host-denials) | P2 | `auto` `permisos` | Distinguir una denegación del host de un turno sin progreso. |
| [E1.187](#e1187--auto-brief-and-queue) | P2 | `auto` `planificación` | Mostrar tamaño y criterio de cierre antes de arrancar la cola y aclarar los límites del encargo. |
| [E1.188](#e1188--review-project-guidance) | P2 | `revisión` `proyecto` | Leer la guía de revisión de la base y excluir archivos generados y de bloqueo. |
| [E1.189](#e1189--check-duration-and-quality) | P2 | `CLI` `pruebas` `rendimiento` | Registrar duraciones y avisar de comprobaciones lentas. |
| [E1.190](#e1190--pr-body-from-state) | P2 | `CLI` `entrega` `PR` | Devolver riesgo y plan de reversión al cerrar para incluirlos en la PR. |
| [E1.191](#e1191--plain-rules-outside-sdd) | P3 | `skills` `revisión` `estilo` | Simplificar las reglas de skills y revisores fuera de SDD. |
| [E1.192](#e1192--rule-reasons) | P3 | `IDD` `instrucciones` | Explicar el motivo de las reglas dentro del presupuesto de contexto. |
| [E1.193](#e1193--context-budget-listings) | P3 | `CI` `contexto` | Medir el listado de agentes y poner un techo al de skills por host. |
| [E1.194](#e1194--guard-small-fixes) | P3 | `hooks` `CLI` `pruebas` | Corregir URI y directorio de trabajo, avisar desde subcarpetas y sobre finales de línea, y precisar las pruebas. |
| [E1.195](#e1195--repo-own-setup) | P3 | `repositorio` `CI` `entrega` | Simplificar la guía local, registrar pruebas de Go, exigir el CLI de Claude en Linux y aplicar E1.185. |

| Ficha | Prioridad | Etiquetas | D · Medición y validación |
| --- | --- | --- | --- |
| [E4.14](#e414--bench-validation-readiness-osp-035-398-400-puntos-1-y-2) | P1 | `banco` `aislamiento` `coste` | Aislar el banco, revisar transcripciones, juez y plantilla, y corregir el doble conteo (#398 y #400, puntos 1–2). |
| [E1.48](#e148--base-counterproof) | P2 | `IDD` `pruebas` `coste` | Medir con E4.14 el coste de la contraprueba ya entregada en v2.166.0. |
| [E4.20](#e420--bench-token-remeasure) | P2 | `banco` `coste` | Repetir la comparación de tokens y defectos por host con el conteo corregido de E4.14. |
| [E4.6](#e46--open-facts-robustness) | P2 | `banco` `IDD` `preguntas` | Validar en Claude y Antigravity los ajustes de preguntas, señales y pruebas posteriores a las corridas originales. |
| [E1.49](#e149--gate-turn-fence-399-343) | P2 | `hooks` `aprobaciones` | Verificar el fin de turno en los seis hosts restantes y medirlo en Antigravity con E4.6. OpenCode ya se probó. |
| [E4.10](#e410--greenfield-foundation-hint) | P2 | `banco` `foundation` | Medir la sugerencia de v2.160.0 en `todo-spa` y `receta-spa` frente a E4.6. |
| [E4.4](#e44--execution-resource-experiment) | P2 | `banco` `recursos` | Recalcular la premisa y experimentar primero con el esfuerzo, manteniendo fijas las garantías. |
| [E1.128](#e1128--context-cost-measure) | P2 | `Claude` `contexto` | Aplicar recortes y repetir la medida por origen sin el playbook. Ya hay script y línea base (#599). |
| [E1.129](#e1129--intent-read-explorer) | P2 | `IDD` `delegación` `contexto` | Medir lectura, coste total y hechos recogidos con y sin explorador en la muestra de E4.13. |
| [E4.13](#e413--worker-delegation) | P2 | `IDD` `delegación` `coste` | Medir tres cambios y validar la delegación en un segundo host. Decidir el valor por defecto y evaluar niveles solo con evidencia de E4.4. |
| [E4.11](#e411--workspace-root-resolution) | P2 | `CLI` `monorepos` | Definir y probar la raíz de trabajo en subcarpetas, proyectos múltiples y submódulos. |

| Ficha | Prioridad | Etiquetas | E · Skills e instalación |
| --- | --- | --- | --- |
| [E1.99](#e199--own-stack-skills) | P3 | `skills` `autoría` | Sustituir el texto de terceros que queda en las skills de tecnologías y diseño. Revisar `NOTICE` al terminar. |
| [E5.15](#e515--registry-plugin-skills-503) | P2 | `registro` `skills` `plugins` | Incluir convenciones y skills del proyecto, usuario y plugins activos antes de usarlos en SDD (#503). |
| [E5.9](#etapa-5--plataforma-por-demanda) | P3 | `instalación` `perfiles` | Unificar la instalación interactiva y por CLI con perfiles de skills tras E5.15 (#348). |

### Fuera de la cola

| Ficha | Prioridad | Etiquetas | Sin turno · Condición para avanzar |
| --- | --- | --- | --- |
| [E1.30](#e130--windows-flake-repair-osp-022-344) | P1 | `CI` `Windows` | Acordar una nueva ventana de estabilidad y comprobar los tres casos 20 veces. El plazo del 29 de octubre falló (#344). |
| [E1.28](#e128--supply-chain-hardening-osp-004-337) | P1 | `GitHub` `CI` `publicación` | Tras E1.30, proteger ramas y publicación, fijar acciones y activar Dependabot. Go 1.26 ya está incluido (#337). |
| [E1.89](#e189--signed-releases-r11) | P2 | `publicación` `firma` | Tras E1.28, firmar sumas y publicar la procedencia de las compilaciones. |
| [E1.86](#e186--claude-mod-context-brake-m4) | P2 | `Claude` `delegación` `contexto` | Esperar a que E4.13 fije el umbral para usar el consumo real de contexto. |
| [E1.155](#e1155--cite-plan-path-spelling) | P3 | `CLI` `rutas` `citas` | Sin puesto asignado. Comparar de forma coherente rutas equivalentes del plan y de las citas. |

| Ficha | Prioridad | Etiquetas | En pausa por decisión del 17 de diciembre |
| --- | --- | --- | --- |
| [E1.144](#e1144--opencode-agent-permissions-v2) | P1 | `OpenCode` `permisos` | Permitir que los agentes carguen las skills y lean el runtime necesario. |
| [E1.145](#e1145--opencode-hook-timeout) | P1 | `OpenCode` `hooks` | Limitar el tiempo y la salida de los hooks y denegar si no responden. |
| [E1.146](#e1146--opencode-hook-fallback) | P1 | `OpenCode` `hooks` | Ejecutar el equivalente interpretado si falta el binario de la plataforma. |
| [E1.147](#e1147--opencode-config-safe-write) | P1 | `OpenCode` `configuración` | Conservar comentarios y aceptar BOM al actualizar la configuración de forma atómica. |
| [E1.148](#e1148--opencode-auto-windows) | P2 | `OpenCode` `Windows` `auto` | Arrancar la instalación npm y resolver el directorio de configuración una sola vez. |
| [E1.149](#e1149--opencode-doctor) | P2 | `OpenCode` `diagnóstico` | Verificar versión, copias, binario y respuesta ante una orden crítica. |
| [E1.150](#e1150--opencode-background-subagents) | P2 | `OpenCode` `delegación` | Permitir revisiones en segundo plano y coordinar el aviso de fin de turno. |
| [E1.151](#e1151--opencode-uninstall-router) | P2 | `OpenCode` `instalación` | Gestionar el bloque de enrutamiento y desinstalar desde el manifiesto. |
| [E1.152](#e1152--opencode-event-parity) | P2 | `OpenCode` `eventos` | Equiparar reanudación, recibos y eventos con Claude donde lo permita el host. |
| [E1.153](#e1153--opencode-windows-e2e) | P2 | `OpenCode` `CI` `Windows` | Probar instalación y carga reales en Linux y Windows sin inferencia. |
| [E1.123](#e1123--cursor-hooks-quoting) | P1 | `Cursor` `hooks` `rutas` | Corregir el doble entrecomillado de rutas con espacios (#583). |
| [E1.111](#e1111--auto-run-permission-policy) | P1 | `auto` `permisos` | Completar el tramo 6 en Codex tras E1.123 y el 7 en Copilot tras E1.122. Tramos 1–5 entregados. |
| [E1.122](#e1122--copilot-install-discovery) | P2 | `Copilot` `instalación` | Entre ambos tramos, comprobar que el CLI descubre las skills y comandos instalados (#581). |

| Ficha | Prioridad | Etiquetas | Plataforma por demanda |
| --- | --- | --- | --- |
| [E5.1](#etapa-5--plataforma-por-demanda) | P3 | `hosts` `documentación` | Revalidar los siete hosts y consolidar las notas en la [matriz existente](../target-capabilities.md). |
| [E5.2](#etapa-5--plataforma-por-demanda) | P3 | `conocimiento` `fuentes` | Ofrecer paquetes de consulta externa con procedencia y vigencia. |
| [E5.3](#etapa-5--plataforma-por-demanda) | P3 | `documentación` `arquitectura` | Integrar el mapa y los ADR en el manual y la web. |
| [E5.4](#etapa-5--plataforma-por-demanda) | P3 | `CLI` `federación` | Esperar un caso real con varios repositorios. |
| [E5.5](#etapa-5--plataforma-por-demanda) | P3 | `auto` `planificación` | Solo queda ejecutar la división en cambios hijos. E1.108 gestiona la cola y E1.169 propone el reparto. |
| [E5.6](#etapa-5--plataforma-por-demanda) | P3 | `archivo` `mantenimiento` | Revisar la deuda H1–H7 al terminar el roadmap. |
| [E5.7](#etapa-5--plataforma-por-demanda) | P3 | `SDD` `compatibilidad` | Evaluar la retirada de los linajes v1. La lectura compatible persiste tras vencer la ventana mínima. |
| [E5.8](#etapa-5--plataforma-por-demanda) | P3 | `SDD` `instalación` | Valorar un segundo plugin para instalar SDD desde el marketplace si hay demanda. |
| [E5.17](#e517--ci-evidence-verify) | P2 | `CI` `evidencia` | Validar en CI la evidencia registrada para el cambio de la PR cuando se solicite. |

### Revisión del orden

| Cruce | Resolución y evidencia a 2026-12-22 (v2.226.3) |
| --- | --- |
| E1.83 figuraba como siguiente | E1.79 ya existe. Falta E1.52. [El registro de revisiones](../../scripts/lib/idd-review.js) aún acepta resultados sin recibo como `relayed`. E1.199 se ocupa de la cobertura incompleta. E4.18 mide la línea base antes de E1.59 y E1.60. |
| R5 y E4.13 | La decisión del 17 de diciembre adelanta R5 al bloque C. [El CLI](../../scripts/lib/idd-next.js) ya comprueba los archivos modificados por unidad. E1.85 aplica ese límite y E1.87 lo comunica. Solo E1.86 espera el umbral. |
| Desarrollo y validación | [E1.48](../../idd/archive/2026-10-28-base-counterproof/change.md), [E1.49](../../idd/archive/2026-10-29-gate-turn-fence/change.md), [E4.10](../../idd/archive/2026-10-27-greenfield-foundation-hint/change.md) y [E1.129](../../idd/archive/2026-12-08-intent-read-explorer/change.md) ya tienen implementación. D conserva sus mediciones. E1.168 ya evita delegar lecturas que requieren la conversación. |
| E1.173, E1.177 y E1.178 | El fallo de arranque ya está cubierto. Quedan la [traducción de errores de inspección](../../scripts/hooks/ospec-hooks-launch.js) y la garantía de censura cuando falla el hook posterior. |
| E1.194 y E4.11 | El aviso al trabajar desde una subcarpeta es provisional. La elección de raíz en repositorios con varios proyectos pertenece a E4.11. |
| E1.169, E1.187 y E5.5 | [La sugerencia interactiva](../../idd/archive/2026-12-22-plan-split-before-build/change.md) ya existe. Mostrar el tamaño antes de arrancar la cola y ejecutar cambios hijos son trabajos distintos. |
| E5.x y E5.9 | E5.x agrupaba propuestas sin identificarlas en la tabla. E5.1–E5.8 se muestran por separado. E5.9 y E5.15 ya tienen puesto en E desde el 9 de diciembre. |

## Entregas

<details><summary>Fichas terminadas, por etapa</summary>

| Estado | ID | Change | Tipo |
| --- | --- | --- | --- |
| `done` | **CI** | `reuse-validated-merge-tree`. Cada PR ejecuta la matriz completa. Para cada SHA de `main`, Validate Harness solo reutiliza un éxito completo del mismo workflow si las ocho particiones y la cobertura comprobaron el mismo árbol y ambos padres en orden. Si cambian los controles o falta evidencia, repite la batería. Marketplace sigue esperando también a Build ospec-hooks. | bugfix |
| `done` | **PR6 (5/5)** | `installer-atomic-writes`. El instalador prepara cada fusión JSON o JSONC en un archivo temporal y conserva los permisos al publicarlo. Si detecta una edición concurrente al publicar o revertir, se detiene y la conserva. | bugfix |
| `done` | **PR6 (4/5)** | `configure-orphan-lock`. Tras un corte, `configure` comprueba que el propietario ya no existe y recupera el original si quedó apartado antes de publicar. Conserva los bloqueos dudosos y los temporales ajenos. | bugfix |
| `done` | **PR6 (3/5)** | `repo-install-ownership`. OpenCode y Copilot conservan archivos ajenos y ediciones locales. En el repositorio, `--no-sdd` solo retira archivos del paquete cuya huella coincide con el manifiesto del destino. | bugfix |
| `done` | **PR6 (2/5)** | `installer-mcp-merge`. La instalación en el repositorio conserva servidores MCP personalizados en OpenCode y Copilot y comentarios de opencode.jsonc. | bugfix |
| `done` | **PR6 (1/5)** | `installer-config-parity`. VS Code e Insiders buscan los ajustes en las mismas rutas que el diagnóstico. El instalador solo edita `chat.pluginLocations` en la raíz y conserva comentarios, listas y rutas desactivadas en mapas. | bugfix |
| `done` | **PR5** | Paridad de hooks en cuatro entregas. `hook-event-parity` cubre escapes, revisiones y mapas YAML ambiguos. `subagent-stop-parity` alinea resultados, nulos y Unicode y comprueba los recibos de Node en Claude Code y Codex. `precompact-advisory-parity` alinea fase, artefacto y bloqueos y conserva los avisos de PreToolUse en Codex. | bugfix |
| `done` | **PR5 (4/4)** | `session-start-drift-parity`. En v2.235.4 solo Node mostraba capacidades y deriva en SessionStart. Al hacer commit desde otro directorio, ambos perdían el aviso. Go reutiliza los lectores de Node del plugin. Ambos consultan Git en el directorio validado y solo avisan de deriva al preparar ficheros de un dominio afectado. Las [pruebas locales](../../internal/hooks/launcher_parity_test.go) simulan entradas de Claude Code y Codex con binario y respaldo. La emisión real del host queda fuera y el plugin exclusivo de IDD omite SDD en SessionStart. | bugfix |
| `done` | **Avisos** | `attribution-shell-stdin` (revisión del 29 de octubre). Node y Go comprueban la entrada de grupos y `sh -c`, la salida de cada tubería entre paréntesis y las redirecciones `<>` y `0<>`. | bugfix |
| `done` | **4d** | `sdd-lineage-guards` (REQ-agents-016, §7.8). El sucesor v2 exige otro candidato y una aprobación única de `state.yaml`. Las slices comparten líneas y tres fallos. Cambiar el contrato conserva `exhausted` y ambas escrituras de verificación comprueban el predecesor bajo bloqueo antes del reemplazo atómico. | bugfix |
| `done` | **4c2** | `sdd-cli-operations` (REQ-routing-018). Los siete hosts ya resolvían el runtime. Quedaban cuatro ejecutables directos, la deriva vía `node -e` y funciones sin CLI. Ahora se invocan con `ospec sdd <op>`. | feature |
| `done` | **E0.0** | `measure-context-baseline` | medición |
| `done` | **E0.1** | `fix-phase-agent-skill-loading` | bugfix |
| `done` | **E0.2** | `scope-always-on-instructions` | refactor |
| `done` | **E0.3** | `curate-skill-catalog` | refactor |
| `done` | **E0.4** | `router-and-sdd-on-demand` | feature |
| `done` | **E1.1** | `idd-contract` | contrato |
| `done` | **E1.2** | `ospec-cli-core` | feature |
| `done` | **E1.3** | `impact-signals` | feature |
| `done` | **E1.4** | `ospec-check-and-close` | feature |
| `done` | **E1.5** | `kernel-wiring-inventory` | refactor |
| `done` | **E1.6** | `idd-default-entry` (IDD por defecto en v2.112.0, SDD con `--with-sdd` en v2.113.0, README y documentación en v2.114.0) | feature |
| `done` | **E1.7** | `ospec-doctor` ((a) núcleo, proyecto y Claude Code en v2.115.0; (b) los otros seis targets en v2.116.0) | feature |
| `done` | **E1.8** | `sdd-new-intent-argument` (v2.114.2) | bugfix |
| `done` | **E1.9** | `install-cli-ux` (salida común con fases y resumen en los 7 instaladores y publicación de `dist/vscode` con VS Code abierto, en v2.117.0) | bugfix |
| `done` | **E1.10** | `vscode-dry-run` (`setup:vscode --dry-run` ya no toca `dist/vscode`, y el árbol se publica preparado o no se publica, en v2.117.1) | bugfix |
| `done` | **E1.11** | `idd-protocol-hygiene` (`next` pide declarar el plan, `record retract` corrige un plan sobredeclarado y el protocolo conserva codificación, en v2.117.16) | bugfix |
| `done` | **E1.12** | `session-hook-idd` (`Stop` y `PreCompact` ven los cambios IDD abiertos y escriben su siguiente paso, con paridad JS/Go, en v2.117.17) | bugfix |
| `done` | **E1.13** | `idd-openspec-asymmetries` (el pre-commit sigue el modo activo; el doctor avisa si la otra fuente contradice; `.ospec/` queda como derivado e ignorado al instalar) | bugfix |
| `done` | **E1.14** | `codex-repo-runtime` (`install:codex -- <repo>` lleva el protocolo IDD, sus revisores y un runtime propio relativo, en v2.117.18) | bugfix |
| `done` | **E1.15** | `idd-review-successor-policy` (el sucesor IDD no pide aprobación; SDD sigue exigiéndola) | contrato |
| `done` | **E1.16** | `hook-neutral-permissions` (OSP-017; sin objeción, el hook no decide y el host aplica sus permisos, en v2.117.5) | bugfix |
| `done` | **E1.17** | `hook-boundary-reliability` (OSP-001/002/003; secretos y launcher, v2.117.9) | bugfix |
| `done` | **E1.18** | `idd-evidence-integrity` (OSP-018; evidencia ligada a checks efectivos, en v2.117.11) | bugfix |
| `done` | **E1.19** | `idd-review-context` (OSP-019; contexto reducido conservando IDD/SDD, v2.117.13) | refactor |
| `done` | **E1.20** | `installation-docs-sync` (OSP-020; documentación de E1.6/E1.8, cerrado con IDD, en v2.117.14) | docs |
| `done` | **E1.21** | `idd-checks-config-guidance` (guía y consentimiento al faltar checks, v2.117.10) | bugfix |
| `done` | **E1.22** | `stale-hooks-binary` (los `setup:*` locales recompilan el hook Go si es anterior al código, en v2.117.7) | bugfix |
| `done` | **E1.23** | `install-engram-no-doctor` (los siete `setup:*` omiten el diagnóstico global de Engram; `ospec doctor` lo conserva, en v2.117.8) | bugfix |
| `done` | **E1.24** | `setup-flags-reliability` (`setup:claude --dry-run` simula de verdad y los flags de `setup:*` funcionan desde PowerShell) | bugfix |
| `done` | **E1.25** | `opencode-plugin-v2-api` (bridge v2 restaurado: forma dual `export default { id, server, setup }`, `session-start` con `plugin_root` y cwd de sesión, validador que exige el contrato; verificado en vivo; continuación `opencode-plugin-v2-live-bridge`, en v2.138.3) | bugfix |
| `done` | **E1.26** | `opencode-plugin-native-ask` (el bridge v2 mapea el `ask` del guard al prompt nativo de permisos con `ctx.permission.assert` y el hook `permission.evaluate`; sin API nativa o en v1 el ask sigue siendo bloqueo duro fail-closed, y deny nunca se degrada; contrato exigido por el validador y fijado en el spec de hooks-runtime, en v2.138.3) | bugfix |
| `done` | **E1.27** | `hook-secret-coverage` (OSP-001 residual / #336: tokens de GitHub/Anthropic/OpenAI project y lectores `od`/`tar`/`scp` en el hook; ampliado con la censura de secretos en `PostToolUse` como `hook-secret-redaction`, en v2.139.0) | feature |
| `done` | **E1.29** | `approval-provenance-limit` (OSP-010 / #343: la skill, la spec y la documentación de IDD dicen que `--source`, `--answer` y `--quote` no se verifican; `--source` solo admite `user` o `user-unverified`, en v2.149.0) | docs |
| `done` | **E1.31** | `doctor-hook-probe` (OSP-014 / #345: `claude/hook-responds` ejecuta el PreToolUse instalado y lo juzga por su salida, no por el exit; con OSP-032 / #406, `claude/output-redaction` avisa si la censura está activa y Claude Code es anterior a 2.1.121, en v2.150.0) | feature |
| `done` | **E1.32** | `docs-dx-corrections` (OSP-008/013/021/023 / #346 y #347: README EN/ES, `SECURITY.md`, `cli.js` fuera del checkout y, en v2.150.5, cada versión del CHANGELOG con tag o marca de no publicada, comprobada contra `git tag`) | docs |
| `done` | **E1.33** | `trust-review-attestation` (OSP-029 / #351: `request_digest` y `reviewed[]` verificados contra el árbol congelado; repara REQ-idd-016, en v2.141.0) | bugfix |
| `done` | **E1.34** | `commit-attribution-ci` (OSP-034 / #394: el workflow `No Model Attribution` rechaza una PR cuyos commits, título o cuerpo atribuyen la autoría a un modelo, con `findAttribution`, en v2.148.1) | bugfix |
| `done` | **E1.35** | `disk-rule-command-precision` (OSP-033 / #407: `format` se deniega solo como orden, tras una cadena de envoltorios con ruta, comillas o sufijo `.exe`/`.cmd`; el patrón es lineal en JS y en Go regexp2, en v2.150.2) | bugfix |
| `done` | **E1.36** | `persistent-data-precision` (OSP-036 / #404: `persistent-data` por contenido solo en código de producto que escribe o que importa por ruta relativa un módulo que escribe, con forma de llamada y respetando `impact.exclude`; `cli-local` pasa de 4 a 6 de 6 entregas, en v2.150.1) | bugfix |
| `done` | **E1.37** | `review-receipt-race` (#415: el recibo de SubagentStop sale de `last_assistant_message` y no de una transcripción a medio escribir; cada `result_contract` declara los límites de formato que exige el CLI, en v2.150.3) | bugfix |
| `done` | **E1.38** | `persistent-data-touched-writer` (#416: los scripts de build no derivan `persistent-data` por contenido, y `record retract --answer` la retira con la respuesta del usuario cuando solo la deriva el contenido, atada a los hits que vio, en v2.150.4) | bugfix |
| `done` | **E1.39** | `disk-rule-residual-forms` (seguimiento de E1.35: `runas /user:DOMINIO\usuario`, `/user:a@b` y `/user:%USERDOMAIN%\a`, y la comilla doble de `cmd /c ""…"` se deniegan; dos casos cuadráticos que venían de E1.35 pasan a lineales, en v2.150.7) | bugfix |
| `done` | **E1.40** | `diff-signal-retract-dead-end` (#418, seguimiento de E1.38: una señal `diff` que el diff ya no deriva se retira con su razón, como una declarada; la que el diff deriva se sigue rechazando, en v2.150.8) | bugfix |
| `done` | **E1.41** | `rules-engine-unicode-parity` (seguimiento de E1.39: Go adopta la semántica ASCII de JS en las 19 reglas, la regla de disco deniega nombres con letras no ASCII en los dos motores y un corpus compartido fija las decisiones, en v2.150.9) | bugfix |
| `done` | **E1.42** | `idd-catalog-single-source` (B1 de la auditoría del 2026-10-25: Go embebe el catálogo IDD que emite el CLI en `internal/iddsession/catalog.json` y deja de descartar el estado con `untested-product`, `boundary-tests` o `review-limit`; el golden de `idd-session` fija el paso en los dos motores y un test falla si el JSON se queda desfasado, en v2.153.1) | bugfix |
| `done` | **E1.43** | `close-revalidates-state` (B2: `close` rechaza una obligación `withdrawn` o ausente que una señal activa deriva, vuelve a derivar las señales como `check` y exige la evidencia del árbol que se cierra, y `check` repara el estado; PreToolUse deniega escribir `idd/<cambio>/state.yaml`, `idd/archive/` y los recibos de review en el hook JS y el binario Go; la garantía en los 7 targets es la revalidación de `close`, en v2.153.2) | bugfix |
| `done` | **E1.44** | `ceremony-only-rises` (B3, B6, B7 y B9: `boundary-tests` exige un test que añade el diff; una cita nunca cae en un manifiesto y, fuera de la documentación, nombra un fichero del plan o del diff; el gate `checks-changed` registra la aprobación de los checks que difieren de la base; `check` y `close` rechazan un `docs` que toca producto y un `refactor` que quita una línea de un contrato, y `record intent` solo deja subir el kind, en v2.153.3) | bugfix |
| `done` | **E1.53** | `config-only-rises` (seguimiento de E1.44: `checks-changed` aprueba también `strict_tdd`, `impact` y `contracts` cuando difieren de la base; `close` relee `contract-spec-and-test` contra la base del cambio; `boundary-tests` no cuenta un comentario ni un fixture; más extensiones de código y el código bajo un `docs/` anidado es producto; el diff se lee igual con cualquier configuración de git; subir a feature vuelve a preguntar sus hechos y no reescribe la petición, en v2.154.1) | bugfix |
| `done` | **E1.45** | `cli-one-word-invocation` (B5: los 7 targets nombran el CLI con una sola palabra, el shim `bin/ospec` o `bin/ospec.cmd` junto al runtime, que corre en bash, zsh, fish, PowerShell y cmd también desde una ruta con espacios; cada `next_step` lleva su `command` literal, con el comando del último rojo en lugar de `"<test>"`; un error de uso imprime solo las líneas de su subcomando, y cada rechazo dice cómo salir o está marcado `byDesign`, sin baseline, en v2.155.0) | bugfix |
| `done` | **E1.46** | `state-durability` (cada escritura atómica, JS y Go, usa un temporal propio con fsync del fichero y del directorio y borra los temporales muertos de más de 5 s; el lock guarda el token de su dueño, que lo refresca cada segundo, nunca borra uno ajeno y falla con `lock-lost` sin escribir; `ospec doctor --repair` aparta un estado ilegible y el cambio se reanuda; el guard deniega también copiar, anexar, guardar y subir, y la spec dice que `close` solo revalida el estado de un cambio abierto, en v2.156.0) | bugfix |
| `done` | **E1.47** | `memory-loop-visible` (B8: `close` en texto lista el tema y el título de cada registro de conocimiento; `record intent` devuelve `memory_query`, una pista con los ADR y componentes de las rutas que el cambio ya nombra y las palabras de la petición, que no se guarda; la memoria se consulta tras `record intent` y antes de preguntar los hechos, y durante un cambio los records de `close` sustituyen al guardado genérico; el CLI sigue sin leer la memoria, en v2.157.0) | bugfix |
| `done` | **E1.50** | `content-security-signal` (un sink de seguridad en una línea añadida a código de producto deriva `security-boundary` y su `trust-review` aunque ninguna ruta case: catálogo por lenguaje adaptado del de gentle-ai, con SQL concatenado y el `exec` de Node; solo la respuesta del usuario atada a los sinks que vio lo retira, `--security` lo declara a mano y un sink añadido tras aprobar deja la review desfasada; 0 falsos positivos en los 198 cambios de `idd/archive/`, en v2.171.0) | feature |
| `done` | **E1.51** | `open-change-nudge` (SessionStart da al modelo cada cambio IDD abierto con su paso, también sin `openspec/config.yaml`, y Stop pide al agente una vez por huella que siga con uno que la sesión movió, si su paso no necesita al usuario y no hay ningún gate abierto; los 7 targets pueden pedirlo, cada uno en su forma; en v2.180.0) | feature |
| `done` | **E1.55** | `atomic-write-concurrent-rename` (residuo de E1.46: en Windows, `writeFileAtomic` reintenta el rename atómico en vez de apartar el destino a `.bak`, así que dos escritores sin lock del mismo fichero ya no fallan con `ENOENT` y el destino nunca falta; en el bloque A, por delante de E4.10, en v2.158.2) | bugfix |
| `done` | **E1.56** | `bench-browser-keyring` (el Chromium de los checks del banco arranca sin el llavero del escritorio, así que uno que no responde ya no deja las páginas sin cargar; una navegación sin respuesta termina el check con su error y cierra el navegador, sin dejarlo huérfano; en el bloque A, por delante de E1.55, en v2.158.1) | bugfix |
| `done` | **E1.57** | `idd-change-abandon` (#409: `ospec abandon --change <id> --reason` abre el gate `abandon` y, con la respuesta del usuario, un cambio IDD sustituido, descartado o abierto por error se archiva como `abandoned`, sin exigir evidencia, sin entrada en el changelog y sin registros de memoria; `--superseded-by` nombra el cambio que lo sustituye y `--cancel` retira la pregunta; adelantado en el bloque C a petición del usuario, por delante de E1.51, en v2.178.0) | feature |
| `done` | **E1.58** | `contract-content-retract` (#423: `public-contract` que solo deriva el contenido de una doc se retira con la respuesta del usuario, atada a las líneas de contrato que vio, como `persistent-data` en E1.38; una línea en un documento de contrato la sigue rechazando; en el bloque C, por delante de E1.50, en v2.170.2) | bugfix |
| `done` | **E1.61** | `turn-fence-worktree` (en un `git worktree` fuera del directorio del proyecto, la respuesta a un gate quedaba `user-unverified`: el hook de fin de turno cuenta en el repositorio del `cwd` de la sesión y el CLI leía solo el del worktree; ahora suma las dos cuentas; en el bloque C, detrás de E1.58, en v2.170.4) | bugfix |
| `done` | **E1.63** | `review-advisory-correction` (#498: una revisión de confianza aprobada gasta su corrección acotada en los avisos que congeló, con `ospec review correct --finding` y la validación de `review-correction`, dentro de las rutas congeladas y del presupuesto de líneas; pasa sin revisión sucesora y sin contar para el tope, y el linaje aprobado no se toca; el primero de las fricciones de proyectos reales del 2026-11-11, en v2.173.0) | feature |
| `done` | **E1.64** | `idd-config-in-diff` (#483: `idd/config.yaml` entra en el diff, en la huella del árbol y en la instantánea de la revisión de un cambio, y de `idd/` solo queda fuera lo que escribe ospec, el directorio de cada cambio y el archivo; con E1.65, E1.66, E1.68 y E1.69 en el cambio `idd-friction-fixes`, en v2.173.1) | bugfix |
| `done` | **E1.65** | `counterproof-declared-docs` (#500: un documento que el proyecto declara en una lista propia de `impact` de la que sale una señal, o en `contracts.documents`, cuenta como producto para la contraprueba; en v2.173.1) | bugfix |
| `done` | **E1.66** | `first-gate-turn-fence` (#494: un gate que se abre sin cuenta de turnos guarda `opened_turn: 0`, así que el primer gate de un proyecto sin `.ospec/turns` queda `user` en cuanto termina un turno; en v2.173.1) | bugfix |
| `done` | **E1.67** | `check-path-scope` (#499: un check de `idd/config.yaml` puede declarar sus rutas con `run` y `paths`, y `ospec check` no lo ejecuta si el diff del cambio no toca ninguna, lo registra en la evidencia de `checks-pass` y `close` lo lista; al menos un check corre siempre, en v2.174.0) | feature |
| `done` | **E1.68** | `build-scripts-declared` (#501: `impact.build_scripts` declara los scripts de herramienta cuyas escrituras no derivan `persistent-data`, sumados a los de por defecto y sin quitar las señales por ruta; adelantado a E1.67, en v2.173.1) | bugfix |
| `done` | **E1.69** | `impact-raise` (#502: un impacto declarado se puede subir antes de `close`, de `none` a `conforms` o de cualquiera de los dos a `amends`, `supersedes` o `contradicts`, con el valor anterior en `previous`; la subida tras la respuesta abre otra entrada de `adr-amend-or-contradict`; adelantado a E1.67, en v2.173.1) | bugfix |
| `done` | **E1.70** | [`fitness-baseline-failing`](#e170--fitness-baseline-failing-490) (#490). Un fallo de ADR idéntico en la base permite cerrar con aviso. | bugfix |
| `done` | **E1.71** | `failed-run-visibility` (#510: un `ospec run` en verde que no cierra su par dice el motivo en su misma línea, el que ya daba `ospec check`, y una reproducción que nunca falló avisa de que una herramienta pudo reescribir un fichero generado, como un lockfile; con E1.72 en el mismo cambio, en v2.175.1) | bugfix |
| `done` | **E1.72** | `failed-run-visibility` (#511: un check o un `ospec run` fallido guarda su salida completa en `.ospec/runs/<cambio>/<run>.log`, local y sin versionar, y la nombra bajo la cola; `state.yaml` no cambia y `close` borra las del cambio; en v2.175.1) | bugfix |
| `done` | **E1.73** | `changelog-line` (#512: `ospec record changelog --change <id> --line` declara y corrige la línea que un cambio abierto publica en el changelog, y `--clear` vuelve al resumen; el intent, su aceptación y la sección que da el kind no cambian, no abre ningún gate y el remedio de `intent-conflict` la nombra; en v2.176.0) | feature |
| `done` | **E1.74** | `follow-up-change` (#513: `ospec record completes --change <id> --of <cambio cerrado>` declara un seguimiento, que pasa su ceremonia entera y no añade entrada propia al changelog mientras la del cambio que completa siga bajo `[Unreleased]`; con una línea de `record changelog` sustituye el texto de esa entrada; se rechaza para un cambio sin archivar, ya publicado u otro seguimiento, y `close` lo vuelve a comprobar; en v2.177.0) | feature |
| `done` | **E1.75** | `open-facts-by-risk` (R2 de la comparativa del 2026-11-16: una feature solo tiene que preguntar al menos una categoría con `public-contract`, `persistent-data` o `security-boundary`; sin ellas basta la cobertura con `--cite` y `--quote`; una de esas señales que llega después deja la pregunta debida: `next` devuelve `ask-open-facts`, `check` pide la decisión sobre `open-facts` y `close` se niega con `facts-unasked`; en v2.179.0) | feature |
| `done` | **E1.76** | `counterproof-editable-install` (#523: en la copia de las dependencias, la contraprueba hace que las rutas absolutas al repositorio de los `.pth`, `.egg-link` y finders editables de `site-packages`, y de los scripts con shebang de un virtualenv, apunten al directorio temporal, y corre el comando con `PATH`, `VIRTUAL_ENV` y `PYTHONPATH` cambiados igual; con una instalación editable y layout `src/` importa el producto de la base; en v2.179.1) | bugfix |
| `done` | **E1.77** | `change-request-log` (R9: el CLI escribe en `change.md`, en la sección `Request and answers`, la petición literal y cada respuesta del usuario a un gate o a una retracción, numerada, con su fecha y su fuente; los encargos de `review-trust` y `review-correction` la citan por referencia; primer paso de E3.7; en v2.182.0) | feature |
| `done` | **E1.78** | `docs-figures-drift` (R12: `scripts/docs-figures.test.js` compara las cifras públicas de gates, targets y revisores con su fuente; quickstart en inglés en `docs/en/quickstart.md`; todas las skills con `MIT AND Commons-Clause`; `NOTICE` con los avisos MIT de gentle-ai, ECC y Caveman, y el plugin del marketplace con `LICENSE` y `NOTICE`; en v2.182.1) | docs |
| `done` | **E1.79** | `risk-level` (R1: cada cambio IDD con la intención resuelta tiene un nivel `passive`, `standard` o `high` que el CLI calcula en cada lectura con la tabla de `internal/iddsession/catalog.json`, en JS y en Go: `passive` para `docs`, `standard` para los demás tipos y `high` con `public-contract`, `persistent-data` o `security-boundary`; `ospec record risk --level <standard\|high> --reason <texto>` lo sube y guarda solo la subida, en `risk_raise`; bajarlo termina con `risk-lowered`, el nivel y lo que lo sostiene, y solo una retracción baja la parte de las señales; `next`, `status`, `signals` y `record` devuelven `risk`, y la línea de `signals` añade `; risk <nivel>` tras el suelo; la pregunta obligatoria de E1.75 lee `high`, también cuando lo sube el modelo, y la delegación sigue fuera en `docs` y `passive`; un corpus en `internal/testdata/risk-level/` fija el nivel en los dos lenguajes; REQ-idd-035) | feature |
| `done` | **E1.80** | `claude-mod-companion` (M0: `ospec-workflow-mod`, segundo plugin del marketplace `ospec-tools`, con `dependencies: ["ospec-workflow"]` y un módulo que al arrancar la sesión da a `OSPEC_CLAUDE_MOD` su versión; la build lo copia de `mods/claude/ospec-workflow-mod/` con la versión del manifiesto principal y solo se instala a mano con `claude plugin install ospec-workflow-mod@ospec-tools`; `ospec doctor` gana `claude/claude-mod`, `ok` con la variable e `info` instalado sin ella, nunca un aviso; las pruebas en vivo, con su versión de Claude Code, en la sección 10 de `docs/target-capabilities.md`: Claude Code 2.1.286 es la primera que carga mods por defecto; REQ-install-048 y REQ-idd-019) | feature |
| `done` | **E1.81** | `claude-mod-change-band` (M1: banda sobre el prompt con una fila por cambio abierto, su nivel, lo pendiente, el gate abierto y los checks que fallan, leída de `ospec status --json`, que gana `failing_checks`; avisos al abrirse un gate o empezar a fallar un check, por `$.ui.notify` o un toast; el mod ejecuta el `ospec` del PATH o, si no puede, el del plugin `ospec-workflow` que le da `plugin.register`; el resumen de sesión de PreCompact gana el nivel de riesgo; sustituye a R8; REQ-install-048, REQ-idd-011 y REQ-idd-035) | feature |
| `done` | **E1.82** | `gate-dialog-provenance` (M2: con `ospec-workflow-mod` en una sesión de Claude Code con interfaz, el gate que abre una llamada a `ospec` se pregunta en el diálogo nativo antes de que el modelo lea el resultado, y la respuesta queda con la fuente `user-dialog` sin terminar el turno; el CLI solo la acepta en `record gate --resolve` con `OSPEC_GATE_DIALOG=1`, que el mod pone en el entorno de su propia llamada, y la rechaza sin ella con `dialog-refused`; una regla del guard deniega al agente pasar la fuente o asignar la marca; sustituye a R7; REQ-idd-008, REQ-hooks-038 y REQ-install-048) | feature |
| `done` | **E1.85** | [`claude-mod-edit-surface`](#e185--claude-mod-edit-surface-m3) (M3, limitar las ediciones y órdenes del worker de Claude y conservar la comprobación del diff) | feature |
| `done` | **E1.87** | [`claude-mod-spawn-brief`](#e187--claude-mod-spawn-brief-m5) (M5, añadir el contexto de IDD al encargo de workers y revisores en Claude Code) | feature |
| `done` | **E1.90** | `counterproof-failure-log` (#522: una contraprueba o un control que falla guarda su salida entera, con el worktree como `<worktree>`, en `.ospec/runs/<cambio>/<run>.log`; `run` y `check` la citan en `output_file` de `counterproof.runs` y en una línea `  full output:` bajo la del run, una reutilizada cita el fichero mientras siga en disco, y un `check --close` que cierra no cita lo que su `close` borra; con tests de la contraprueba, y REQ-idd-014 y el handbook lo dicen; cierra las fricciones del harness) | feature |
| `done` | **E1.91** | `refactor-contract-warning` (#520: un `refactor` cuyo plan grabado declara un documento de contrato recibe en los `warnings` de `record intent` y `signals` un aviso, no un rechazo, con esos documentos en orden, la regla B9, `kind-mismatch` y la misma orden de `record intent` que sube el kind del `how` de `kind-mismatch`; avisa en cada escritura, también en la repetición, en un `signals` que no nombra la ruta y en un `record intent` que sube de `docs` a `refactor` con el plan ya grabado; las rutas del diff, otro kind y un plan sin documento de contrato no avisan; `record intent` con plan devuelve además los avisos del mapa de componentes o de conocimiento que ya daba `signals`; `check` y `close` siguen rechazando con `kind-mismatch`) | feature |
| `done` | **E1.92** | `secret-guard-alignment` (el escáner de secretos del commit y la censura de salida comparten la clasificación de nombres y la forma de secreto; el pre-commit bloquea, línea a línea, lo que cualquiera de los dos ve, da la línea y respeta el marcador `ospec:allow-secret`; un fichero denegado por nombre se deniega por cualquier vía de shell que lo lea (más lectores, envoltorios, shells anidados, sustituciones, código de un intérprete), y una clave SSH, como argumento de cualquier comando; la censura gana las cadenas de conexión; en v2.180.1) | bugfix |
| `done` | **E1.93** | `reviewers-premium-tier` (los cinco revisores que `models.yaml` dejaba en `default` pasan a `premium`, como `review-change`: en Claude se generan con `opus` y en los demás hosts con el modelo que el usuario asignó a `premium`, o el de la sesión; el validador sigue aceptando cualquier tier conocido; decisión del usuario del 2026-11-17; en v2.181.0) | feature |
| `done` | **E1.95** | `secret-guard-file-kinds` (cierra los límites que E1.92 dejó escritos: en un fichero de configuración la censura y el pre-commit ven `password: valor` sin comillas y las contraseñas solo de letras, sin tocar las traducciones; bajo un directorio `.ssh` todo fichero es una clave salvo una lista de nombres públicos, y leer el directorio entero también se deniega; un directorio no es una clave por llamarse `id_*`) | bugfix |
| `done` | **E1.94** | `execution-profile-by-risk` (el CLI calcula en cada lectura el perfil de ejecución, `tier`, `effort` cuando lo sube y `reason`, del worker y de `review-trust` y `review-correction` con la tabla `execution_profile` de `internal/iddsession/catalog.json`: el tier del agente en `models.yaml` es el suelo y solo sube; con riesgo `high` pasa a `premium` con effort `xhigh`, o `max` si el cambio es grande (más de 10 ficheros entre el plan y el diff, o más de 400 líneas del diff), y un `standard` grande lleva `xhigh`; `ospec review start` y `ospec review correct` lo devuelven en su petición, fuera del `request_digest`, y el bloque `delegation`, para el worker; las líneas `dispatch` y `delegate:` acaban en `; profile <tier>/<effort>`; la sesión principal lanza el agente con ese modelo y ese effort donde el host los fija al lanzar; un corpus en `internal/testdata/execution-profile/` fija el perfil de cada agente; ADR 0016 enmienda el 0014; las fases de SDD y el cálculo en Go pasan a E1.154; REQ-idd-036) | feature |
| `done` | **E1.97** | `archive-scan-friction` (`ospec review record` y `ospec review validate` censuran, después de comprobar el recibo, el texto de los revisores que guarda `state.yaml` cuando el pre-commit bloquearía su línea: el resumen y el criterio de aceptación de cada hallazgo, la evidencia de regresión y los seguimientos; un token, la contraseña de una URL o un valor asignado pasan a `[REDACTED:<tipo>]`, y una credencial genérica pierde nombre y valor; si la línea aún bloquearía o el texto ya no cabe en su límite, el texto entero es el marcador; cada texto censurado da un aviso con el hallazgo o la posición y el tipo, nunca el valor; la validación bloqueante guarda `regression` solo con `detected` y `evidence`; el pre-commit no cambia, así que el archivo se confirma sin `DISABLE_AGENT_SHIELD` y un secreto real en ese fichero sigue bloqueando; SDD queda fuera) | bugfix |
| `done` | **E1.98** | `own-skills` (versiones propias de chained-pr, cognitive-doc-design, comment-writer, judgment-day, skill-creator con su guía de estilo, work-unit-commits y las referencias de testing de stack-go, escritas desde lo que ospec es hoy; la guía y la sección 3 de la spec de skills piden lo que el tooling exige; `delivery.language` declara el idioma del proyecto y ninguna skill fija el español; las reglas de comportamiento de `rules/` con texto propio; en v2.183.0) | skills |
| `done` | **E1.100** | `own-sink-catalog` (catálogo propio de sinks de seguridad en `scripts/lib/idd-sinks.js`, ordenado por debilidad y por lenguaje y sin el aviso de gentle-ai; conserva cada sink que se detectaba, con su etiqueta, y añade las formas que se escapaban de las mismas debilidades y la comprobación de host SSH desactivada (CWE-322); en v2.184.0) | feature |
| `done` | **E1.102** | `sink-catalog-xss-crypto` (dos debilidades nuevas al final del catálogo de sinks: salida HTML sin escapar (CWE-79), que no cuenta cuando la línea muestra el valor constante, escapado o saneado, y cifrado débil (CWE-327: DES, 3DES, RC2, RC4, Blowfish y el modo ECB); las reglas de JS miran también los `.vue`, `.svelte`, `.astro` y `.html`, y las plantillas de servidor pasan a ser código de producto; en v2.185.0) | feature |
| `done` | **E1.101** | `own-sdd-apply` (versión propia de la skill de fase `sdd-apply` y de su módulo de Strict TDD, escrita desde el contrato de la fase y las funciones del runtime que deciden; medido contra todo el historial de gentle-ai con `scripts/third-party-overlap.js`, `NOTICE` y `metadata.author` nombran a gentle-ai en las 14 skills y el agente que aún conservan su texto; en v2.185.3) | skills |
| `done` | **E1.103** | `product-ext-mts-cts` (`.mts` y `.cts` son código de producto, sus nombres `*.test.*` y `*.spec.*` son tests y reciben todas las reglas de JS del catálogo de sinks; `.d.mts` y `.d.cts` son documentos de contrato de Node, y `review-dimensions.js` lee `.mts`, `.cts` y `.cjs` como código de runtime de JS) | bugfix |
| `done` | **E1.104** | `ui-file-server-templates` (las plantillas de servidor de E1.102 (`.cshtml`, `.razor`, `.erb`, `.ejs`, `.hbs`, `.handlebars`, `.jinja`, `.jinja2`, `.j2`, `.twig`) cuentan como ficheros de UI por su última extensión: un `feature` cuyo plan o diff toca una cubre las siete categorías de hechos abiertos, y un proyecto cuyo único código son plantillas también; detrás de E1.117) | bugfix |
| `done` | **E1.105** | `own-sdd-phase-skills` (versiones propias de las skills de fase de SDD que conservaban texto de gentle-ai medido contra su historial: sdd-explore, sdd-propose, sdd-spec, sdd-design, sdd-tasks, sdd-verify con sus módulos, sdd-archive, sdd-clarify, sdd-init, sdd-onboard, las referencias de `_shared` y `agents/sdd-orchestrator.agent.md`, en cinco cambios encadenados que se fusionan, con una sola release, al terminar el último; la sección de gentle-ai de `NOTICE` queda con branch-pr, issue-creation y skill-registry; en v2.185.4) | skills |
| `done` | **E1.106** | `own-utility-skills` (versiones propias de issue-creation, branch-pr y skill-registry, alineadas con el harness: el issue como intención de un cambio futuro, branch-pr por ciclo de vida leyendo de `ospec team` y del repositorio, y la orden `ospec registry`, que construye el registro con el constructor del hook; la sección de gentle-ai sale de `NOTICE`; en v2.186.0) | skills |
| `done` | **E1.107** | `delegated-answers` (cada pregunta de un gate guarda la recomendación del modelo con `ospec record recommendation`, y una ejecución automática autorizada por el usuario resuelve `open-facts` con la fuente `delegated` y su id en `OSPEC_AUTO_RUN`; el CLI la rechaza en el resto de gates, en la retracción de una señal, con una pregunta sin recomendación, fuera de una ejecución y antes de que termine un turno; el ADR 0013 enmienda el principio 8; en v2.188.0) | feature |
| `done` | **E1.108** | `auto-conductor` (`ospec auto start`, `status`, `resume` y `stop` trabajan una cola explícita de peticiones con una sesión de Claude Code sin interfaz nueva por cambio, en el modo de permisos `auto`: el conductor responde `open-facts` con la fuente `delegated`, para en el resto de gates, solo avanza con el `close` en disco, hace el commit de cada cambio y respeta sus topes; la respuesta delegada exige la ejecución registrada en `.ospec/auto/`; Antigravity pasa a E1.110; absorbe E5.5; en v2.189.0) | feature |
| `done` | **E1.109** | `execution-mode-choice` (con dos o más fases pendientes en `docs/roadmap.md`, `ospec next` sin cambio abierto y `ospec close` devuelven `execution_mode` con la cola y la orden `ospec auto start`; las skills `idd` y `foundation` preguntan interactivo, el de por defecto, o automático, y al elegir automático la sesión lanza el conductor y recibe su final y sus bloqueos; en v2.190.0) | feature |
| `done` | **E1.110** | `auto-conductor-hosts` (el conductor de E1.108 en Antigravity, Codex, OpenCode, Copilot CLI y Cursor, cada uno tras verificarlo en vivo; el host que no puede queda `unavailable` con su motivo; topes de gasto opcionales; en v2.191.0) | feature |
| `done` | **E1.112** | `stop-nudge-waits` (#569: el nudge del hook `Stop` calla mientras Claude Code avisa de trabajo en segundo plano o de un despertar programado, `background_tasks` o `session_crons` no vacíos, y mientras espera la respuesta a una pregunta abierta con el gate nuevo `user-decision`, el undécimo; en v2.193.0) | feature |
| `done` | **E1.113** | `check-declarations-first` (`ospec check` pide las declaraciones que salen del diff, como el impacto sobre un ADR nuevo, antes de correr los checks, para no correr la batería dos veces; #570) | feature |
| `done` | **E1.114** | `check-evidence-reuse` (la entrega no repite la batería completa cuando, desde la evidencia de `ospec check`, solo cambió lo que escribe `ospec close`; #571; el commit de release sigue pidiéndola, en #606) | feature |
| `done` | **E1.115** | `persistent-data-scope` (#572: `persistent-data` por contenido sale de la escritura que el diff añade o quita, de la sentencia de nivel superior que cambia cuando escribe o nombra una constante que cambia, y del nombre importado que esa sentencia usa cuando su definición en el módulo alcanza una escritura; el texto de uso de `scripts/ospec.js` ya no la deriva y cli-local la sigue derivando) | bugfix |
| `done` | **E1.116** | `guard-quoted-arguments` (las reglas `deny` y `ask` del guard no miran el texto entrecomillado que una lista cerrada de órdenes solo lleva, y las `deny` reconocen el final de su palabra y el guion de `bash -c`; tramo 2 de la cadena de E1.111, sale en su versión; #573) | bugfix |
| `done` | **E1.117** | `ui-facts-by-plan` (`url-state` y `accessibility` solo se piden cuando el plan o el diff tocan un fichero de UI, o en un proyecto sin más código que su UI; #574) | feature |
| `done` | **E1.118** | `cites-checked-at-record` (`record intent` rechaza con `cite-outside-plan`, sin escribir nada, una cita de código cuyo fichero no está en el plan de la misma orden, en el plan del cambio ni en el diff, con `--path` en la misma orden como salida al abrir el cambio y `ospec signals --path` en uno que ya existe; cada cita de `ruta:línea` guarda el sha256 de su línea sin los espacios de los extremos, y `check` avisa, sin rechazar, de la que ya no lo tiene, con la línea donde está ahora o el motivo, y con el gate `user-decision` para preguntar la categoría; un `record intent` repetido conserva la huella guardada, y una cita sin huella no se compara; #575) | feature |
| `done` | **E1.119** | `attribution-body-same-command` (los motivos con que el guard de atribución deniega un fichero de `-F`/`--body-file` que no puede leer o un stdin que llega de otro programa conservan la propuesta de `-m`, `--body` o un heredoc y terminan con la misma frase: si otra orden genera el texto, que lo escriba en un fichero en una llamada anterior y pasarlo después por su ruta literal; igual en el hook JS y en el Go, con tests y la fixture de paridad; todo fichero o stdin ilegible se sigue denegando, y un fichero que ya existe se lee tal como está antes de la orden, con el hook commit-msg y el CI de respaldo, como dice la spec de hooks; el hook Go escribe su decisión sin escapar `<`, `>` ni `&`, como `JSON.stringify`, para que la paridad sea byte a byte; la skill `branch-pr` explica el caso; #576) | feature |
| `done` | **E1.120** | `changelog-code-spans` (la línea del changelog, la que declara `ospec record changelog` o el resumen del intent, queda en una sola línea que conserva los espacios y tabuladores de sus bloques de código, delimitados como en CommonMark, y pliega a un espacio los de fuera; `ospec close` no añade ` (<cambio>)` cuando la línea ya termina con él, tampoco el id del cambio original en un seguimiento; con tests de `idd-changelog`, `record` y el ciclo de vida, y REQ-idd-025 y el handbook de entrega lo dicen; #577) | bugfix |
| `done` | **E1.121** | `opencode-install-discovery` (#580: `setup:opencode` escribe las reglas globales en un bloque marcado de `<configDir>/AGENTS.md`, limpia `instructions/*.md` y poda `instructions/` heredadas; `dist/opencode` y `install:opencode` ubican las skills en `.opencode/skills/` y fusionan `opencode.json`/`opencode.jsonc` en formato V2 `mcp.servers`; los agentes omiten `name:` y pasan de `tools:` a `permission:` con `"*": deny`; `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode` unificados; `ospec doctor` da error ante instalaciones anteriores; verificado en vivo en OpenCode 2.0.32; en v2.192.4) | bugfix |
| `done` | **E1.124** | `comment-only-product` (un fichero de producto que solo cambia comentarios o líneas en blanco ya no deriva `untested-product` ni da `kind-mismatch` en un cambio `docs`; fallo encontrado por la sesión de retama-docs, por delante del tramo 5 de E1.111; en v2.192.1) | bugfix |
| `done` | **E1.125** | `claude-bin-warning` (#590: desde Claude Code 2.1.336, `claude plugin validate --strict` falla porque el plugin lleva ficheros en `bin/`; el plugin mantiene `bin/`, el E2E acepta solo ese aviso y el CI fija 2.1.337; por delante del tramo 5 de E1.111, sin versión) | bugfix |
| `done` | **E1.126** | `conversation-language` (#594: las skills `idd` y `foundation` piden hablar al usuario en su idioma aunque el CLI y los hooks respondan en inglés; por delante del tramo 5 de E1.111; en v2.192.2) | bugfix |
| `done` | **E1.127** | `counterproof-ci-paths` (#592: la configuración de CI cuenta como no producto, así que un arreglo que solo toca tests, documentación y un workflow cierra su pareja con la contraprueba omitida; el aviso del rojo no concluyente nombra también un fallo que la base ya tiene; detrás de E1.130) | bugfix |
| `done` | **E1.130** | `release-commit-evidence` (el commit de release no repite la batería completa cuando, desde la evidencia de `ospec check`, solo cambió lo que escriben `ospec close` y el propio commit; las cifras de «Verificación directa» salen de esa evidencia; #606) | feature |
| `done` | **E1.131** | `auto-resource-signals` (el encargo de cada sesión de `ospec auto` termina con los turnos que le quedan al ítem y, con tope de gasto, lo que queda de él, y cada mensaje del conductor lo repite; `ospec auto alert --reason`, que encuentra la ejecución por `OSPEC_AUTO_SESSION` y vale antes y después de abrir el cambio, para la ejecución en el ítem como `blocked at alert` con su motivo en `status` y en el informe, o como causa del bloqueo de permiso si el guard paró una orden; tras un turno cortado por tiempo o un error del host el mensaje dice cuál fue y manda a `ospec next`; la parada por `no-progress` muestra la última respuesta del modelo en `last reply:`; un ítem parado antes de su primer turno empieza por su encargo al reanudar; el tope de tiempo sigue en 60 minutos y un tope alcanzado sigue en `failed`; detrás de E1.90) | feature |
| `done` | **E1.132** | `router-drift-notice` (un router global idéntico a uno que publicó ospec es `outdated` aunque falte su registro, y el arranque lo refresca; uno distinto de todos se avisa al arrancar, una vez por router del plugin, con `! ospec router install --force`; `ospec doctor` deja de afirmar quién lo escribió; de E4.19) | bugfix |
| `done` | **E1.133** | `router-precedence-line` (la línea «These are hard, non-negotiable project rules» de la regla de atribución pasa a decir sin registro de presión que esas reglas mandan sobre las instrucciones por defecto del harness, incluida la línea de atribución que pide; de E4.19) | bugfix |
| `done` | **E1.134** | `token-advisor-honest` (el guard retira el aviso de tokens: el tamaño de un fichero ya no pregunta en ninguna herramienta, y en SDD no queda registro acumulado ni remedio que no libera nada; de E4.19) | bugfix |
| `done` | **E1.135** | `caveman-retire` (se retiran las skills `caveman` y `caveman-compress`, que no sumaban al harness y cuya llamada a la API usaba un modelo retirado; de E4.19, por decisión del usuario) | feature |
| `done` | **E1.136** | `idd-delivery-written-order` (la skill `idd` sigue el orden de entrega que el proyecto ya tiene escrito, `delivery.order`, y solo pregunta lo que ese orden reserva al usuario o calla; de E4.19) | feature |
| `done` | **E1.137** | `config-before-write` (toda orden de `ospec` que escribe un cambio, cada `record`, `signals`, `check`, `run`, `review`, `abandon` y `close`, lee y valida `idd/config.yaml`, también el fichero de `delivery.order`, antes de escribir: si no es válido responde `config-invalid` antes que las negativas del cambio y deja `state.yaml` y `change.md` igual byte a byte; solo el `close` que reanuda un cambio cerrado sigue sin leerla; de E1.136) | bugfix |
| `done` | **E1.138** | `scan-redaction-parity` (con la censura de salida activa, la exención de lectura deja de contar el valor de una contraseña o un secreto que la censura no tapa por no tener forma de secreto (un placeholder o solo letras, unidas a lo sumo por un `-`, `_` o `.`), salvo en un fichero sensible por nombre: leer con Read, Grep o cualquier herramienta de lectura un fichero cuyo único hallazgo es ese valor ya no pregunta, y una clave privada, un token de formato conocido, un `key` con prefijo desconocido y valor opaco o un valor de esos nombres que no es un placeholder y tiene forma de secreto (un `:`, un espacio, un `-` inicial o un dígito) que quede tras censurar sigue preguntando, con el seguimiento `scan-redaction-shapes`; el shell conserva el `ask`; en JS y Go, con la sección `read` del corpus compartido de los guards; de E1.137) | bugfix |
| `done` | **E1.139** | `auto-session-test-env` (los tests que lanzan el guard o el lanzador, o llaman al guard en proceso, quitan del entorno heredado `OSPEC_AUTO_RUN`, `OSPEC_AUTO_SESSION` y `OSPEC_AUTO_ALLOW`: en JS, `parity-contract`, `pre-tool-use`, `ospec-hooks-launch`, `text-arguments` y `codex-hook-shell` las borran de `process.env` al cargarse, y en Go un `TestMain` de `internal/hooks` y otro de `cmd/ospec-hooks` las quitan antes de correr; los `*-auto*.test.js`, los `pretooluse_auto*_test.go` y el caso de `launcherFailure` con la marca las siguen fijando a propósito. `node scripts/check.js` y `go test ./...` dan lo mismo dentro y fuera de una sesión de `ospec auto` y no escriben peticiones de permiso en la carpeta de la ejecución; por delante de E1.131) | bugfix |
| `done` | **E1.140** | `auto-commit-message` (`ospec record commit-message --change <id> --subject <asunto> [--body <cuerpo>]` guarda en `commit_message` de `state.yaml` el mensaje de commit del cambio abierto; el asunto es una línea Conventional Commits con un tipo de commitlint, que no tiene que coincidir con el kind, y ámbito y `!` opcionales; el cuerpo, opcional, queda con saltos LF y sin líneas en blanco en los extremos; se rechaza con `commit-subject-required`, `commit-subject-invalid` o `commit-message-attribution`, este con el `findAttribution` del hook commit-msg en asunto y cuerpo; el último sustituye al anterior y `--clear` lo quita; `ospec close` lo devuelve en `commit_message` y en una línea `commit:`; `ospec auto` confirma con él el cambio cerrado, y sin él con `<tipo>: <resumen>`, y el encargo de cada sesión lo pide; detrás de E1.131) | feature |
| `done` | **E1.141** | `auto-effort` (`ospec auto start --effort <nivel>` guarda el effort en `run.json` junto al modelo y cada turno lo lleva, también tras `resume`, con la opción del host: `--effort` en Claude Code y Antigravity, `-c model_reasoning_effort=<nivel>` antes de `resume` en Codex y `--reasoning-effort` en GitHub Copilot; cada adaptador declara en `efforts` los niveles que lista la ayuda de su CLI, comparados tal cual, y un nivel que no está, o `--effort` en Cursor y OpenCode, que llevan el effort en el nombre del modelo, se rechaza con `invalid-effort` antes de crear la ejecución; `--effort ""` es un error de uso y sin `--effort` los argumentos no cambian; de E4.19, hallazgo H-8, detrás de E1.140) | feature |
| `done` | **E1.142** | `design-system-generic-styles` (la lista de «AI Slop Detection» de `design-system` conserva sus siete entradas y suma, una por línea, los patrones genéricos de los modelos actuales: tipografía y paleta por defecto, texto con degradado, emojis como iconos, rejillas de tarjetas iguales, sombras y bordes de acento, fondos decorativos, prueba social inventada y texto de relleno; los ejemplos dejan `/design-system generate --palette`, `audit --url` y `slop-check`, que nada define, por peticiones en lenguaje natural que nombran el modo 1, 2 o 3, y `scripts/design-system.test.js` comprueba las dos cosas; de E4.19, hallazgos P-14 y P-15, detrás de E1.141) | bugfix |
| `done` | **E1.143** | `opencode-session-start-race` (en OpenCode 2.x, el plugin registra el hook `prompt` de `ctx.session` y, en el primer prompt de cada sesión raíz que ni ese hook ni `session.created` iniciaron en el proceso, corre `session-start` con su `session_id` e inyecta los cambios abiertos como la entrada `ospec-open-changes`; un subagente, una sesión ilegible o un runtime sin entradas de instrucciones no reciben nada por ese camino, y `session.created` ya no repite una sesión iniciada; una sesión reanudada en un proceso nuevo recibe la lista otra vez y la entrada con la misma clave sustituye a la anterior; `validate-opencode.js` exige el hook; verificado en vivo en 2.5.1 con `opencode run --standalone` en frío y al reanudar, sin verificar en vivo en Windows; de la auditoría de paridad, hallazgo O-1) | bugfix |
| `done` | **E1.156** | `model-vocabulary-as-data` (el vocabulario de cada host vive en una entrada de `scripts/lib/model-vocabulary.js`, que viaja en el runtime: niveles de effort, alias conocidos, forma de alias y la orden que lista sus modelos; los niveles de `ospec auto` salen de ahí, y Codex suma `max` y `ultra`, que su referencia ya nombra; ningún validador lleva una lista de nombres: el mapa del usuario solo exige una línea de 1 a 200 caracteres, y en Antigravity un valor con forma de alias se escribe, también uno nuevo, y un ID concreto omite `model` y el agente usa el de la sesión; el instalador de OpenCode consulta `opencode models` y omite con aviso el modelo que no lista; `ospec doctor` gana la comprobación `models`, que avisa con `npm run setup:<target> -- --model <tier>=<nuevo>` de un modelo que `opencode models` ya no lista o de un nombre de Antigravity fuera de sus alias, y solo informa en los hosts que no listan; la sección 9 de `docs/target-capabilities.md` da el caso de cada target; ADR 0017 amplía E4.12; REQ-generator-029, REQ-install-020, REQ-idd-019 y REQ-idd-031) | feature |
| `done` | **E1.157** | `auto-turn-idle-cap` (un turno de `ospec auto` se corta cuando su transcripción lleva un rato sin crecer, no a los 60 minutos fijos, con un tope duro alto de último recurso, y un turno cortado que avanzó el cambio o el árbol no cuenta como error del host; detrás de E1.82 y delante de la superficie de edición de E4.13) | feature |
| `done` | **E1.158** | `gate-dialog-options` (cada pregunta de `open-facts` y `user-decision` nace con sus opciones, de 2 a 4, la recomendada primero y cada una con su porqué; el chat, el diálogo de `ospec-workflow-mod` y `ospec auto` leen las mismas; el diálogo pregunta sin la frase fija en inglés del CLI, con los botones en el idioma de la sesión, y un sí o un no sueltos no resuelven una pregunta con opciones; sustituye a `ospec record recommendation`; detrás de E1.157) | feature |
| `done` | **E1.159** | `gate-options-followups` (los cuatro hallazgos menores de la revisión de E1.158 y uno más: `bare-yes-no` rechaza también «claro», «de acuerdo» o «sí, claro»; `next` da la orden literal que da opciones a un `open-facts` abierto sin ellas; `ospec auto` da a la sesión un turno para darlas antes de pararse; el diálogo del mod pregunta una vez por el gate que `next` pone primero en el cambio que nombra la llamada, también el abierto al empezar la sesión o detrás de otro) | feature |
| `done` | **E1.160** | `cli-owned-shell-guard` (el guard de los ficheros del CLI en `PreToolUse`, Node y Go, deniega también redirecciones y órdenes POSIX/cmd/PowerShell que escriben, mueven o borran `idd/<id>/state.yaml`, `idd/archive/**`, `.ospec/review-receipts/**`, `.ospec/turns` o sus directorios ancestro `idd`, `idd/<id>` y `.ospec`, con `cp`/`copy`/`Copy-Item` solo en destino, shells anidados, sustituciones y `cd`/`Push-Location` hasta profundidad 2; lecturas siguen libres; corpus compartido `internal/testdata/cli-owned-shell/cases.json`; REQ-hooks-029) | bugfix |
| `done` | **E1.161** | `auto-claude-guard-check` (Claude comprueba los ajustes y prueba el guard instalado antes de arrancar o reanudar, REQ-idd-031) | bugfix |
| `done` | **E1.166** | `idd-flow-small-fixes` (los defectos pequeños del flujo del 2026-12-18 y de E1.159: un `record intent` rechazado no deja la carpeta del cambio vacía; el diálogo del mod pregunta una vez por sesión, no por carga del mod; sin el `ospec next` de más por cambio nombrado con gate abierto; el guard de Bash no bloquea una orden que solo cita la fuente del diálogo; `--option` de `user-decision` no deja el número de la pregunta dentro de la etiqueta; detrás de E1.161) | bugfix |
| `done` | **E1.167** | `open-facts-free-questions` (varias preguntas por categoría y preguntas de alcance con opciones independientes en una feature, REQ-idd-018) | feature |
| `done` | **E1.168** | `explorer-full-brief` (la sesión principal lee las peticiones que necesitan la conversación o el contenido de una URL y delega las autónomas, REQ-idd-034) | feature |
| `done` | **E1.169** | `plan-split-before-build` (`next` propone una cadena de cambios antes de construir en interactivo si el plan supera el presupuesto, REQ-idd-011) | feature |
| `done` | **E1.170** | `session-picks-agent-profile` (el perfil de ejecución de E1.94 da límites en lugar de un effort: `tier`, el tier mínimo del agente, que solo el riesgo `high` sube a `premium`, y `effort_cap`, siempre `xhigh`; el tamaño del cambio solo queda en `reason`; la sesión principal elige el modelo y el effort de cada agente según la tarea dentro de esos límites, también por debajo del suyo, y dice al usuario en una línea cuáles y por qué; ningún perfil da `max`; las líneas `dispatch` y `delegate:` acaban en `; profile <tier>, effort up to xhigh`; la matriz de capacidades dice qué fija cada target al lanzar; ADR 0018 enmienda el 0016; REQ-idd-036) | feature |
| `done` | **E1.171** | `agent-profiles-tui` (perfiles guardados por usuario en `~/.config/ospec/profiles.yaml` sin tocar `models.yaml`, con `inferido` reservado por defecto y nombres `kebab-case` 1–32: cada perfil fija modelo y effort (`low`, `medium`, `high` o `xhigh`, nunca `max`) por rol (`explorer`, `worker`, `reviewers`) como suelo que `ospec next` y `ospec review` devuelven junto al `tier` mínimo y `effort_cap: xhigh` fuera del `request_digest`; editable por teclado desde `npm run setup:tui` y activable con `--profile <nombre>` en los 7 instaladores; el generador escribe modelo y campo nativo de effort según `model-vocabulary.js` (`effort` en Claude, `model_reasoning_effort` en Codex, `variant` en OpenCode) y omite con aviso modelos no listados o sin forma de alias; `ospec doctor` informa del perfil activo y avisa en inglés de límites o ficheros rotos; ADR 0019 enmienda el 0018; REQ-idd-036) | feature |
| `done` | **E1.172** | `inferred-subagent-model-enforcement` (en modo «inferido» por defecto, `tiers.premium.antigravity` pasa a `inherit` en `models.yaml` para que `review-*` y fases premium omitan `model:` y respeten `invoke_subagent.Model` conservando `cheap: flash`; verificado en vivo en Claude Code 2.1.346 que `Agent(model, effort)` manda sobre el frontmatter `model: opus`; `model-vocabulary.js` añade `agentEffortField: "reasoning-effort"` a `github-copilot` —verificado en `copilot help agents` 1.0.125— y `staticOverridesLaunch: true` a `antigravity` y `codex` con avisos de techo-además-de-suelo en `reportModels` y `ospec doctor` (`subject: precedence`); `skills/idd/references/delegation.md` fija la matriz multifactorial dentro de ADR 0018 y prohíbe `inherit` ciego; `docs/target-capabilities.md` y specs actualizados) | bugfix |
| `done` | **E1.173** | `hook-launch-fail-closed` (Claude Code 2.1.295+ y Cursor bloquean por fallo de arranque o de plazo, también en interactivo. Doctor comprueba Node en PATH y el guard de Git dispone de 3 s en Node y Go) | bugfix |
| `done` | **E1.174** | `dialog-provenance-proof` (el CLI no acepta `user-dialog` sin una prueba del mod que pueda comprobar, y el guard deniega también fijar `OSPEC_AUTO_RUN`; detrás de E1.173) | bugfix |
| `done` | **E1.175** | `empty-check-not-evidence` (un check que no corre ningún test, o que los omite todos, no satisface `checks-pass` en los runners habituales; tras E1.203) | bugfix |
| `done` | **E1.176** | [`pair-evidence-tree-bound`](#par-rojo-verde) (reabrir el par si cambian sus tests y avisar de errores de carga en la base) | bugfix |
| `done` | **E1.196** | [`delegation-outcomes`](#resiliencia-de-las-delegaciones) (bloque G, separar ejecución, resultado y evidencia en los siete targets, tras E1.176) | contrato |
| `done` | **E1.197** | `host-capability-report` (distinguir capacidad declarada, observada y comprobada para la operación) | feature |
| `done` | **E1.198** | `delegation-recovery` (reconciliar el trabajo al reanudar sin duplicar operaciones) | feature |
| `done` | **E1.199** | `incomplete-review-lifecycle` (representar la cobertura pendiente sin aprobar ni reiniciar el linaje) | feature |
| `done` | **E1.200** | `execution-diagnostics` (explicar en `next` y `status` qué se conserva y cómo continuar) | feature |
| `done` | **E1.201** | `codex-role-result-validation` (C1, distinguir un proceso terminado de un resultado utilizable) | bugfix |
| `done` | **E1.202** | `codex-review-capability-contract` (C2, explicitar qué cubrió el revisor y qué sigue pendiente) | contrato |
| `done` | **E1.203** | `codex-delegation-diagnostics` (C3, identificar etapa, causa y condición de reanudación antes de E1.175) | bugfix |
| `done` | **E1.204** | [`codex-worker-stdin`](#worker-linux) (recuperar la delegación efectiva en Codex Linux sin relajar el aislamiento) | bugfix |
| `done` | **E1.205** | [`bun-runtime-evaluation`](#evaluacion-bun) (medir rendimiento, compatibilidad y distribución de Bun frente a Node) | análisis |
| `done` | **E1.206** | [`auto-cli-test-env`](#auto-cli-test-env) (aislar las pruebas de pausa y reanudación del CLI del entorno de la ejecución automática) | bugfix |
| `done` | **E1.207** | [`auto-permission-diagnostics`](#auto-permission-diagnostics) (distinguir texto de órdenes de apagado y diagnosticar el aviso de credenciales al consultar logs) | bugfix |
| `done` | **E1.208** | [`codex-native-questions`](#codex-native-questions) (preferir el selector de Codex para aclaraciones interactivas de IDD) | feature |
| `done` | **E1.209** | [`codex-gate-answers`](#codex-gate-answers) (usar el selector de Codex en los gates con opciones y conservar la procedencia de la respuesta) | feature |
| `done` | **E1.210** | [`platform-test-coverage`](#e1210--platform-test-coverage) (detectar casos críticos omitidos y particiones ausentes) | CI |
| `done` | **E1.211** | [`marketplace-artifact-verification`](#e1211--marketplace-artifact-verification) (publicar el paquete verificado en los tres sistemas) | CI |
| `done` | **E1.212** | [`windows-filesystems-wsl`](#e1212--windows-filesystems-wsl) (verificar NTFS, ReFS y WSL2 cada semana y bajo demanda) | CI |
| `done` | **E2.1** | `knowledge-map-contract` (mapa en `docs/architecture/knowledge-map.yaml`; contrato `ospec-knowledge-map/v1`) | contrato |
| `done` | **E2.2** | `decision-gap-engine` (`ospec foundation next` elige la ronda; `record` persiste la respuesta) | feature |
| `done` | **E2.3** | `foundation-discovery-rounds` (escenarios de aceptación en la skill `foundation`; `cncf-landscape` en la instalación por defecto) | feature |
| `done` | **E2.4** | `decision-records-model` (ADR, TSR y DC con plantilla y lint de avisos) | feature |
| `done` | **E2.5** | `brownfield-architecture-recovery` (mapa `ospec-component-map/v1` y ADR `inferred` con evidencia `ruta:línea`) | feature |
| `done` | **E2.6** | `dogfood-ospec-foundation` (11 ADR de arquitectura de ospec que pasan el lint; `docs/adr/` indexado como decisiones de change) | dogfooding |
| `done` | **E3.1** | `change-decisions-and-adr-impact` (impacto declarado sobre ADR y escenarios con gate; el archivo SDD deja de promover a `docs/adr/`) | feature |
| `done` | **E3.2** | `knowledge-by-reference` (`ospec-component-map/v2` con rutas y conocimiento por componente; `ospec next` entrega referencias con vigencia y la señal de ADR sale de los componentes tocados) | feature |
| `done` | **E3.3** | `fitness-functions-in-check` (líneas `Check:` en la fitness function del ADR y `fitness` de los escenarios en `ospec-knowledge-map/v2`; `ospec check` las ejecuta desde la base del cambio y una violación bloquea el cierre citando el ADR) | feature |
| `done` | **E3.4** | `team-context-defaults` (perfil de equipo `size` y `experience` en la configuración de cada modo; `ospec team` deriva entrega, review, Strict TDD y mentoría, y sustituye a la escala) | feature |
| `done` | **E3.5** | `knowledge-memory-loop` (`ospec close` devuelve los registros de conocimiento del cambio con procedencia y tema estable; IDD, SDD y foundation los guardan en la memoria si existe, y un cambio recupera antes de sus open facts las decisiones previas y las contrasta con el disco) | feature |
| `done` | **E3.6** | `quality-scenario-fitness` (el mapa de conocimiento de ospec pasa a v2: cuatro escenarios de calidad declaran la comprobación que `ospec check` ejecuta y `offline-operation` queda como checklist) | feature |
| `done` | **E3.7** | `fact-ledger` (las respuestas de `open-facts` quedan como hechos del proyecto que un cambio posterior cita en vez de volver a preguntar) | feature |
| `done` | **E3.8** | `delivery-branching` (`delivery.branching`, `serial` o `parallel`, en `idd/config.yaml`: gana al perfil, sin ninguno se recomienda `serial`, y `ospec team` y `ospec next` dan el valor con sus motivos y sus reglas; sin declarar se sugiere sin bloquear, en v2.152.0) | feature |
| `done` | **E3.9** | `delivery-release-changelog` (`delivery.changelog` y `delivery.release` en `idd/config.yaml`, con recomendación por perfil; declarados, `ospec close` deja la entrada del cambio bajo `[Unreleased]` y propone la release con su versión, su tag y sus notas, en v2.153.0) | feature |
| `done` | **E4.1** | `bench-scenarios` (checkpoint `continue` con `idd-2` en v2.111.0) | medición |
| `done` | **E4.2** | `head-to-head-gentle-ai` (brazo `gentle-ai` en el banco y comparación `idd-3` frente a `gentle-ai-1`, checkpoint `continue`, en v2.133.0) | medición |
| `done` | **E4.7** | `bench-claims-correction` (OSP-025: la comparación con gentle-ai se publica con el desglose por tipo de check, su significación y sus factores de confusión, en v2.134.1) | docs |
| `done` | **E4.8** | `non-git-workspace` (IDD solo dentro de un proyecto git: fuera, el router manda trabajo directo y una petición de proyecto monta antes su repositorio; `record intent` y `next` se detienen con `not-a-git-repo` o `git-not-found` y el siguiente paso; un repositorio sin commits llega a `close`, en v2.135.0) | feature |
| `done` | **E4.9** | `bench-arm-symmetry` (commit en los seis briefs, Engram aparte en bytes, router cargado e informes por tipo de check; `idd-4` frente a `gentle-ai-2` en agy, checkpoint `revise` por tokens, en v2.137.0) | medición |
| `done` | **E4.15** | `cli-chaining` (el CLI encadena lo que ya sabe: `record intent` declara el plan, cada orden que escribe devuelve el `next` completo, `check --close` cierra con el veredicto `ready` y un run con el comando del único check cuenta como ese check; un bugfix cierra con 4 llamadas, en v2.161.0) | feature |
| `done` | **E4.16** | `cli-terse-output` (`next` imprime la plantilla de categorías del proyecto, sin `url-state` ni `accessibility` cuando hay código y ningún fichero de UI; el CLI escribe el Plan y las Decisions de `change.md` desde `--path` y `--decision "<texto>"`; las órdenes que escriben imprimen una línea de estado y su `next`, y `--json` omite los campos vacíos, en v2.162.0) | feature |
| `done` | **E4.17** | `bench-knowledge-scenarios` (tres escenarios congelados sin correr: memoria entre dos sesiones, ADR con `Check:` y sink de seguridad; corpus `knowledge` con su digest fijado, `scenario.json` de schema 2 para las dos sesiones y `bench.js run` que lo rechaza hasta el bloque D, en v2.165.0) | medición |
| `done` | **E4.19** | `harness-audit` (las auditorías de prompt y de harness que propone el artículo «Unhobbling agent harnesses», contrastadas con el código en el [análisis del 2026-12-10](../analysis/2026-12-10-harness-audit.md): salen E1.132 a E1.136, se amplían E1.131, E1.94, E1.99 y E4.13, y se corrige el Post-Archive Flow de `AGENTS.md`; sin versión) | medición |
| `done` | **E4.21** | `harness-resilience-bench` (medir interrupciones y recuperación con un corpus determinista tras E1.200) | medición |
| `done` | **E4.3** | `context-budget-ratchet` (absorbe el techo de router más protocolo IDD del checkpoint de la Etapa 3; OSP-009 / #338 y OSP-028 / #405; `--update` no sube un techo sin `--allow-growth` y su motivo, que queda en `growth`, un techo con holgura falla, y un presupuesto absoluto en bytes LF fija router más protocolo IDD ≤ 16 000; la skill `idd` queda a 1 444 B de sus 12 KiB, en v2.164.0) | medición |
| `done` | **E4.12** | `user-model-map` (el usuario asigna un modelo a cada tier por host con `--model <tier>=<modelo>` o el TUI, guardado en su configuración; `models.yaml` solo trae los alias de Claude y el effort de Codex, y un tier sin modelo hereda el de la sesión, en v2.151.0) | feature |
| `done` | **E4.5** | `greenfield-head-to-head` (host `agy` y corpus greenfield en el banco; `idd-agy-3` frente a `gentle-ai-agy-3` con Gemini 3.8 Flash, checkpoint `revise` por 0,33 escapados y calidad `continue`, en v2.134.0) | medición |
| `done` | **E5.10** | `progress-snapshot` (`ospec snapshot` exporta bajo demanda el snapshot de avance v1 de un proyecto: las fases de su roadmap con el estado que les dan sus cambios IDD y SDD; ningún flujo, hook ni check lo ejecuta; el ADR 0012 enmienda el 0009 para los documentos exportados con formato cerrado, en v2.154.0) | feature |
| `done` | **E5.11** | `progress-snapshot-v2` (`ospec snapshot --schema-version 2` exporta el snapshot de avance v2: las fases del roadmap con sus tramos y, desde un fichero de avance opcional en Markdown, los textos para el cliente de cada tramo y fase, sus tareas, fechas, resultados y versión de prueba, y las peticiones al cliente; el v1 sigue siendo el de por defecto, en v2.158.0) | feature |
| `done` | **E5.12** | `progress-snapshot-v3` (`ospec snapshot --schema-version 3` exporta el v2 más la etapa de entrega de cada fase `done`, en pruebas o en producción con su versión y fecha, sacada del changelog que declara `delivery.changelog`; el v1 y el v2 no cambian; en v2.159.0) | feature |
| `done` | **E5.13** | `progress-snapshot-v4` (`ospec snapshot --schema-version 4` exporta el v3 más la documentación del proyecto para el cliente: el problema, los objetivos, lo que incluye y lo que no, los entregables y las decisiones de sus ADRs aceptados o sustituidos, con el motivo para el cliente del fichero de avance y las fases de la columna `ADRs` del roadmap; el v1, el v2 y el v3 no cambian; en v2.163.0) | feature |
| `done` | **E5.14** | `delivery-integration-branch` (#458: `delivery` declara una rama de integración aparte de producción; las ramas de trabajo salen de ella, la versión se propone al promover a producción o al cortar `release/x.y`, `next`, `team` y `close` dan sus reglas sin leer git, y sin declararla nada cambia; en v2.168.0) | feature |
| `done` | **E5.16** | `content-export` (`ospec content` exporta las secciones de `docs/` marcadas con `<!-- ospec:section <id> -->` y los ADR aceptados o sustituidos como contenido v1 de retama-docs, y la foundation escribe las marcas; encargo de otra sesión, por delante del tramo 5 de E1.111; en v2.192.0) | feature |

</details>

<details><summary>Órdenes y dependencias históricos · Para elegir trabajo rige «Estado y orden»</summary>

1. **Modo automático** · E1.206 y [E1.207](#auto-permission-diagnostics) resueltos.
2. **Ejecución** · [E1.204](#worker-linux) → [E1.205](#evaluacion-bun). Delegación recuperada y evaluación terminada. Se mantiene Node.
3. **Integridad de las pruebas** · [E1.176](#par-rojo-verde) resuelto.
4. **[Bloque G, núcleo común](#resiliencia-de-las-delegaciones)** · E1.196 a E1.200 resueltos.
5. **Medición** · [E4.21](#banco-de-resiliencia) resuelto. E3.10 conserva su puesto tras E3.7 y aprovechará los resultados del banco.
6. **Preguntas de Codex** · [E1.208](#codex-native-questions) → [E1.209](#codex-gate-answers). El lote del 2026-12-22 incluye también [E1.167](#e1167--open-facts-free-questions), [E3.7](#e37--fact-ledger), [E1.168](#e1168--explorer-full-brief) y [E1.169](#e1169--plan-split-before-build). Resueltos [E1.161](#auto-claude-guard-check) y [E1.166](#e1166--idd-flow-small-fixes). Sigue E1.83.

El orden completo parte de la [auditoría del harness frente a gentle-ai del 2026-10-25](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md). Mantiene la decisión del usuario del 2026-10-23 (primero los defectos del harness, el banco después) y la del 2026-10-25: un change por sesión, y todo funciona en los 7 targets. Hasta la v2.151.0, la cola anterior dejó hechos E1.29, E1.31, E1.32 y E1.34–E1.41 y E4.12.

E3.9 `delivery-release-changelog`, que el usuario pidió el 2026-10-25 por delante del bloque A, quedó hecho en v2.153.0. Del bloque A, E1.42 `idd-catalog-single-source` quedó hecho en v2.153.1, E1.43 `close-revalidates-state` en v2.153.2 y E1.44 `ceremony-only-rises` en v2.153.3. E5.10 `progress-snapshot`, que el usuario pidió el 2026-10-26 por delante de E1.53, quedó hecho en v2.154.0, E1.53 `config-only-rises` en v2.154.1, E1.45 `cli-one-word-invocation` en v2.155.0, E1.46 `state-durability` en v2.156.0 y E1.47 `memory-loop-visible` en v2.157.0. E5.11 `progress-snapshot-v2`, que el usuario aceptó el 2026-10-26 por delante de E4.10, quedó hecho en v2.158.0. El 2026-10-27 el usuario colocó E1.55 `atomic-write-concurrent-rename` en el bloque A, por delante de E4.10, y aceptó detrás E5.12 `progress-snapshot-v3`. Ese mismo día pidió E1.56 `bench-browser-keyring` por delante de E1.55, y quedó hecho en v2.158.1, y E1.55 en v2.158.2. E5.12 `progress-snapshot-v3` quedó hecho en v2.159.0, y la parte del CLI y la skill de E4.10 `greenfield-foundation-hint`, el último del bloque A, en v2.160.0. Su medición pasa al bloque D, detrás de la corrida de validación de E4.6: sigue el bloque B con E4.15 `cli-chaining`, que quedó hecho en v2.161.0, y E4.16 `cli-terse-output` en v2.162.0. Ese mismo día el usuario aceptó E5.13 `progress-snapshot-v4`, un encargo de otra sesión, por delante de E4.3, y quedó hecho en v2.163.0. E4.3 `context-budget-ratchet`, el último del bloque B, quedó hecho en v2.164.0, y E4.17 `bench-knowledge-scenarios` en v2.165.0. El 2026-10-28 el usuario pidió por delante del bloque C el arreglo `cli-dropped-arguments`, hecho en v2.165.1. Del bloque C, la parte del CLI de E1.48 `base-counterproof` quedó hecha en v2.166.0, y su medición pasa a E4.14. La parte del CLI y los hooks de E1.49 `gate-turn-fence` quedó hecha en v2.167.0, y su medición pasa a E4.6. El 2026-10-30 el usuario aceptó E5.14 `delivery-integration-branch` (#458), un encargo de otra sesión, por delante de E1.50, y quedó hecho en v2.168.0. Después empezaron los arreglos de la review general del 2026-10-29, un lote por PR: `turn-fence-hosts` (PR1a) quedó hecho en v2.168.1, `turn-fence-robustness` (PR1b) en v2.168.2, `hooks-binary-fallback` (PR1c) en v2.168.3, el arreglo del test de la contraprueba, `safe-dest-test-tmpdir`, en v2.168.4 la carrera EPIPE del lanzador, `launcher-epipe-retry` y `launcher-epipe-reason`, en v2.168.5, los gates IDD que se podían saltar, `idd-gate-bypasses` (PR2a), en v2.168.6 la fricción del CLI, `idd-cli-friction` (PR2b), en v2.168.7, los huecos del CI, `ci-coverage-gaps` (PR3a), en v2.168.8 y el pendiente (j), `copilot-stop-deadline`, en v2.168.9. El 2026-11-03 el usuario pidió por delante `handbook`, que sustituye a `sdd-document`, y quedó hecho en v2.169.0, y después `claude-router`, el router de Claude para quien instala desde el marketplace, en v2.170.0. El encargo de otra sesión fue `pure-rename-signals`, el falso positivo de un renombre puro que paraba el foundation de app-restaurante, y quedó hecho en v2.170.1. Ese día el usuario colocó detrás E1.58 `contract-content-retract` y E1.61 `turn-fence-worktree`, dos observaciones de esa sesión, por delante de E1.50 `content-security-signal`. E1.58 quedó hecho en v2.170.2. Fuera del roadmap, la issue #475 de un usuario, la memoria de Engram bloqueada en el modo auto de Claude, quedó arreglada como `engram-auto-mode-allow` en v2.170.3, y E1.61 en v2.170.4. E1.50 `content-security-signal` quedó hecho en v2.171.0, con las filas nuevas E1.59, E1.60, E1.62 y E4.18 del plan del 2026-11-03 para cerrar la brecha del revisor frente a gentle-ai. Los huecos del guard de atribución quedaron hechos como `attribution-guard-gaps` y `attribution-stdin-feeders` en v2.171.1, con el hallazgo 4 de PR3b. PR3b, los gates locales de git, quedó hecho como `local-git-gates` en v2.171.2. PR4 se partió en cuatro PRs (4a archivado, 4b proyección del envelope, 4c runtime y prosa SDD, 4d linajes), 4a quedó hecho como `sdd-archive-chain` en v2.171.3 y 4b como `sdd-envelope-projection` en v2.171.4. El 2026-11-10 el usuario colocó detrás de 4b, en una PR propia, el arreglo de los lectores línea a línea de `state.yaml` que leen dentro de un escalar de bloque (el gate de archivado se abre con un `verdict: PASS` escrito dentro de un bloque), y quedó hecho como `state-yaml-opaque-scalars` en v2.171.5. Detrás, también en una PR propia (decisión del usuario), los lectores línea a línea de `config.yaml` quedaron hechos como `config-yaml-opaque-scalars` en v2.171.6. El 2026-11-11 el usuario colocó detrás, en otra PR propia, los lectores de `state.yaml` con el mismo patrón cuadrático ante un CR suelto y la paridad de blancos del escáner entre Node y Go. Ese mismo día pidió por delante dos arreglos de IDD que salieron de usarlo en un proyecto real, y el primero, los tests SQL que no contaban como tests (#488), quedó hecho como `idd-sql-tests` en v2.171.7, y el segundo, el cambio de `kind` entre `bug` y `feature` (#491), como `idd-kind-change` en v2.171.8. Detrás, también por delante del roadmap, la issue #485, que foundation pregunte la entrega y ofrezca el commit al terminar, quedó hecha como `foundation-delivery-handoff` en v2.172.0. La PR de los lectores de `state.yaml` ante un CR quedó hecha como `yaml-readers-linear-blank-parity` en v2.172.1, con el arreglo de un bucle de la CLI que salió al cerrarla (`review-limit-oversized-correction`). Ese mismo día el usuario pidió por delante del roadmap la issue #496, otro arreglo de IDD que salió de usarlo en un proyecto real: `public-contract` derivada por una ruta no se podía retirar con la respuesta del usuario, y quedó hecho como `retract-contract-by-impact-path` en v2.172.2. El 2026-11-12 el usuario pidió 4c por delante de E1.70, y quedó hecho como `sdd-runtime-prose` en v2.174.1; el CLI fino `ospec sdd <op>` que pedía su hallazgo 4 va en una PR propia justo detrás (4c2), por decisión del usuario. El 2026-11-16 el usuario fijó el orden de la comparativa con gentle-ai (E1.75 a E1.91, más abajo), y E1.75 `open-facts-by-risk` quedó hecho en v2.179.0, E1.76 `counterproof-editable-install` en v2.179.1 y E1.51 `open-change-nudge` en v2.180.0. E1.77 `change-request-log` quedó hecho en v2.182.0, detrás de E1.92, E1.93 y E1.95, y E1.78 `docs-figures-drift` en v2.182.1. Siguen E1.98 `own-skills`, E1.79 `risk-level`, E1.80 `claude-mod-companion` y E1.81 `claude-mod-change-band`; después 4c2, E1.70, 4d, la PR de los tres avisos que quedan del guard de atribución y PR5 a PR8; y después E1.52, E1.59, E1.60, E1.82 `gate-dialog-provenance`, E1.83 `acceptance-verify`, E1.84 `preservation-test` y E3.7.

1. **A. Corrección del harness.** E1.42 `idd-catalog-single-source` → E1.43 `close-revalidates-state` → E1.44 `ceremony-only-rises` → E1.53 `config-only-rises` → E1.45 `cli-one-word-invocation` → E1.46 `state-durability` → E1.47 `memory-loop-visible` → E1.56 `bench-browser-keyring` → E1.55 `atomic-write-concurrent-rename` → E4.10 `greenfield-foundation-hint`.
2. **B. Economía**, antes que C porque C añade una ejecución de la suite: E4.15 `cli-chaining` → E4.16 `cli-terse-output` → E4.3 `context-budget-ratchet`, que fija los techos por target después de B.
3. **E4.17** `bench-knowledge-scenarios`: escribe y congela escenarios sin correrlos. Es una excepción acotada a «banco después», decidida por el usuario el 2026-10-25 para que C no se ajuste sobre ellos.
4. **C. Superioridad en defectos.** E1.48 `base-counterproof` → E1.49 `gate-turn-fence` → E1.58 `contract-content-retract` → E1.61 `turn-fence-worktree` → E1.50 `content-security-signal` → E1.52 `review-frozen-tree` → E4.18 `review-detection-bench`, con el escenario de sink de E4.17 (adelantado el 2026-12-10, para medir la línea base antes de las capas de revisión) → E1.59 `idd-runtime-review` → E1.60 `review-refuter` → E1.82 `gate-dialog-provenance` → E1.157 `auto-turn-idle-cap` → E1.158 `gate-dialog-options` → E1.159 `gate-options-followups` → E1.160 `cli-owned-shell-guard` → E1.173 `hook-launch-fail-closed` → E1.174 `dialog-provenance-proof` → [C1–C3 de Codex](#codex-c1) → E1.175 `empty-check-not-evidence` → [E1.207](#auto-permission-diagnostics) → [E1.204](#worker-linux) → [E1.205](#evaluacion-bun) → E1.176 `pair-evidence-tree-bound` → [bloque G y E4.21](#resiliencia-de-las-delegaciones) → [E1.208](#codex-native-questions) → [E1.209](#codex-gate-answers) → E1.167 `open-facts-free-questions` → E3.7 `fact-ledger` → E1.168 `explorer-full-brief` → E1.169 `plan-split-before-build` → E1.161 `auto-claude-guard-check` → E1.166 `idd-flow-small-fixes` → la superficie de edición de R5, sacada de E4.13 como ítem propio el 2026-12-17 → E1.85 `claude-mod-edit-surface` → E1.87 `claude-mod-spawn-brief` → E1.83 `acceptance-verify` → E1.84 `preservation-test` → [certificación multiplataforma](#certificación-multiplataforma) (E1.210–E1.212) → E3.10 `archive-retro`. Detrás de E1.54, E1.88 y E1.154, cierran el bloque C E1.162 `check-surface-gate` → E1.163 `auto-sandbox` → E1.164 `settings-deny-backstop` → E1.165 `smoke-check-proposal`. E1.57 `idd-change-abandon` quedó hecho por delante, en v2.178.0, y E1.51 `open-change-nudge` pasó el 2026-11-16 al grupo de la comparativa. Entre E1.50 y E1.52 van los lotes que quedan de la review general del 2026-10-29 (PR4c2, PR4d y PR5 a PR8; PR4c quedó hecho en v2.174.1, los lectores de `state.yaml` ante un CR y la paridad de blancos del escáner en v2.172.1, los huecos del guard de atribución en v2.171.1, PR3b en v2.171.2, PR4a en v2.171.3, PR4b en v2.171.4, los lectores de `state.yaml` en v2.171.5 y los de `config.yaml` en v2.171.6), porque PR4 y PR5 tocan la base de los recibos de E1.52. Por delante de esos lotes van, desde el 2026-11-11, los ítems de las fricciones de proyectos reales: E1.63 `review-advisory-correction` → E1.64 `idd-config-in-diff` → E1.65 `counterproof-declared-docs` → E1.66 `first-gate-turn-fence` → E1.67 `check-path-scope` → E1.68 `build-scripts-declared` → E1.69 `impact-raise` → E1.70 `fitness-baseline-failing`. Desde el 2026-11-16, por delante de 4c2, E1.70 y los lotes que quedan, van los ítems de la comparativa con gentle-ai: E1.75 `open-facts-by-risk` → E1.76 `counterproof-editable-install` → E1.51 `open-change-nudge` → E1.77 `change-request-log` → E1.78 `docs-figures-drift` → E1.98 `own-skills` → E1.79 `risk-level` → E1.80 `claude-mod-companion` → E1.81 `claude-mod-change-band`.
5. **F. Setup sin supervisión**, detrás del bloque C y antes del banco, porque son defectos y huecos del harness: E1.177 `inspection-failure-deny` → E1.178 `redaction-fail-closed` → E1.179 `hook-git-hardening` → E1.180 `irreversible-command-rules` → E1.181 `project-destructive-commands` → E1.182 `secret-guard-readers-names` → E1.183 `hooks-observed-evidence` → E1.184 `cloud-session-probe` → E1.185 `cloud-session-readiness` → E1.186 `auto-host-denials` → E1.187 `auto-brief-and-queue` → E1.188 `review-project-guidance` → E1.189 `check-duration-and-quality` → E1.190 `pr-body-from-state` → E1.191 `plain-rules-outside-sdd` → E1.192 `rule-reasons` → E1.193 `context-budget-listings` → E1.194 `guard-small-fixes` → E1.195 `repo-own-setup`. Sus cuatro primeros ítems, E1.173 a E1.176, van en la cabeza del bloque C.
6. **D. Banco, todo junto.** E4.14 `bench-validation-readiness` (con el doble conteo) → E4.20 `bench-token-remeasure` → corrida de validación de E4.6 en Claude y agy → medición de E4.10 en `todo-spa` y `receta-spa` → E4.4, recalculando antes su premisa → lo que queda de E4.13 `worker-delegation` (el worker que construye se adelantó el 2026-12-08, con el modelo de la sesión y sin depender de E4.4): la oferta de tiers, solo si E4.4 da evidencia (decisión del usuario del 2026-10-22); la superficie de edición de R5, E1.85 y E1.87 pasaron al bloque C el 2026-12-17 → E1.86 `claude-mod-context-brake`, aparcado hasta que E4.13 decida el umbral de contexto para delegar → E4.11 `workspace-root-resolution`, al final de la cola.

E1.54 `lock-reclaim-rename`, residuo de E1.46 anotado el 2026-10-26, tiene prioridad baja y queda fuera del orden ▶ hasta que el usuario lo coloque. E1.55 `atomic-write-concurrent-rename`, otro residuo de E1.46 anotado el 2026-10-27, entró ese mismo día en el bloque A porque su flake ya había roto dos de las cuatro ejecuciones de Windows desde v2.158.0. E1.56 `bench-browser-keyring` entró también el 2026-10-27, por delante de E1.55, porque los checks de Chromium del banco fallaban en local tras cada reinicio y dejaban cientos de navegadores huérfanos.

E1.57 `idd-change-abandon` (#409) y E1.58 `contract-content-retract` (#423), los dos únicos issues abiertos sin ítem, entraron el 2026-10-28. El usuario colocó E1.57 en el bloque C, antes de E1.51, porque sin una salida legítima ese nudge pediría continuar un cambio sustituido que no se puede cerrar. E1.58 tenía prioridad baja y quedaba fuera del orden ▶; el 2026-11-03 el usuario lo colocó en el bloque C, por delante de E1.50, después de que app-restaurante topara con un color en prosa que casaba con el patrón de selector y no tenía más salida que reescribirlo.

E1.59 `idd-runtime-review`, E1.60 `review-refuter`, E1.62 `sdd-review-adoption` y E4.18 `review-detection-bench` entraron el 2026-11-03 con el plan para cerrar la brecha del revisor frente a gentle-ai. Como sistema, gentle-ai era mejor: su binario lanza al revisor sin herramientas y admite su veredicto, revisa el árbol congelado, deriva el riesgo del contenido y pasa los hallazgos por un refutador. ospec era mejor en el criterio del prompt (`review-judgment.md`), el coste y la sencillez, y nadie había medido la detección. El usuario fijó el orden E1.50 → E1.52 → E1.59 → E1.60, seguidos, y el alcance solo en IDD, porque los cambios de `review-lineage.js` no dependen del modo. La adopción en SDD queda en E1.62, fuera del orden ▶, y la medición, E4.18, en el bloque D con Haiku.

E1.63 a E1.70 y E5.15 entraron el 2026-11-11 con la auditoría de sinergia entre ospec y dos proyectos reales que lo usan a diario, uno con 40 cambios IDD archivados y otro con 66. Nada estaba roto: el coste estaba en cada cambio. Las dos sesiones de esos proyectos auditaron su `idd/archive`, y lo que le toca a ospec se comprobó contra su código antes de abrir #498 a #503. #483, #490 y #494 eran los tres issues abiertos sin ítem. El usuario colocó los ocho de la Etapa 1 por delante de lo que queda del bloque C, porque hoy los paga cada cambio real. E1.63 va primero porque es lo que más tiempo cuesta: de 116 revisiones de confianza, todas aprobadas, salieron 117 hallazgos, y 113 no bloqueaban. Le siguen E1.64, del que depende un cambio pendiente de uno de los proyectos, y E1.65, que deja sin contraprueba a los proyectos cuyo producto es Markdown. E1.66 afecta al primer cambio de cada proyecto nuevo. E5.15 queda fuera del orden ▶, porque solo afecta a SDD. E1.63 quedó hecho en v2.173.0. E1.64, E1.65, E1.66, E1.68 y E1.69, los cinco arreglos acotados, quedaron hechos en v2.173.1 en un solo cambio, `idd-friction-fixes`, por decisión del usuario del 2026-11-12: E1.67 `check-path-scope` quedó hecho en v2.174.0: sigue E1.70 `fitness-baseline-failing`.

E1.71 a E1.74 entraron el 2026-11-14 con el informe de fricciones de otro proyecto real, que cerró cuatro cambios IDD en un mismo PR. Lo que le toca a ospec se comprobó contra su código antes de abrir #510 a #513. El usuario pidió los cuatro por delante de 4c2 y E1.70. E1.71 y E1.72 quedaron hechos en v2.175.1 en un solo cambio, `failed-run-visibility`. E1.73 `changelog-line` quedó hecho en v2.176.0 y E1.74 `follow-up-change` en v2.177.0, cada uno en su PR, con lo que el usuario eligió: una línea de changelog propia y enmendable, que deja el intent inmutable, y un cambio de seguimiento que declara cuál completa, en vez de reabrir uno cerrado.

E1.75 a E1.91 entraron el 2026-11-16 con la [comparativa del harness, el uso y el producto frente a gentle-ai](../analysis/2026-11-16-comparativa-gentle-ai.md), hecha sobre v2.178.1, y con las tres issues abiertas que no tenían ítem (#520, #522 y #523). La comparativa concluyó que ospec está mejor pensado y gentle-ai mejor montado: proporcionalidad, delegación, verificador independiente, review congelada y producto. El plan cierra esas brechas con el CLI, no con el prompt. Sus propuestas se contrastaron con el código antes de entrar:

- R4 no añade ítem: es E1.52 → E1.59 → E1.60, con las lentes de E1.59 según el nivel de E1.79.
- R5 entra en E4.13 y R10 en E5.9.
- R7 y R8 no tienen fila: en Claude los sustituyen E1.82 y E1.81, y los demás hosts siguen con el gate en texto y sin línea de estado.
- Los mods de Claude (E1.80 a E1.82 y E1.85 a E1.87) son una capa opcional en un plugin aparte. Sin él, o con los mods apagados, ospec funciona igual, y la garantía sigue en el CLI. M6, las herramientas nativas `ospec_*`, queda en «Aparcado».

El usuario fijó el orden el mismo día. E1.75 abre la cola porque es la fricción que paga cada feature, y E1.76 va detrás porque es un defecto de la contraprueba. E1.51 sigue a E1.76, como se acordó al terminar la comparativa, y después van E1.77 y E1.78, sin dependencias. E1.79 va antes que los lotes de la review general, porque E1.59, E1.83, E1.84 y E4.13 dependen de su nivel, y detrás van E1.80 y E1.81. E1.82, E1.83 y E1.84 van detrás de E1.60, y E1.85 a E1.87 detrás de E4.13, en el bloque D. E1.88, E1.89 (detrás de E1.28), E1.90 y E1.91 quedan fuera del orden ▶ hasta que el usuario los coloque. El 2026-11-17, al entregar E1.51, el usuario colocó E1.92 justo detrás, por delante de E1.77. El mismo día, durante E1.92, pidió que los revisores corran con Opus como mínimo: E1.93 va justo detrás de E1.92, y E1.94, que elige el tier del revisor según el riesgo, detrás de E1.79, de quien depende. Al entregar E1.93 pidió que la elección fuera automática y valiera para todos los agentes: E1.94 pasa a ser `execution-profile-by-risk`, en el mismo sitio del orden. Los ítems nuevos no tienen issue propia; #520, #522 y #523 llevan la etiqueta `roadmap:<ID>` del suyo.

E1.96 `secret-guard-chdir-forms` y E1.97 `archive-scan-friction` entraron el 2026-11-17 al entregar E1.95. E1.96 es un residuo de prioridad baja. E1.97 es una fricción de la entrega: conviene hacerlo antes del próximo cambio que revise los guards de secretos, E1.96 incluido, porque el commit de su archivo volvería a pedir que se salte el escáner. Los dos quedan fuera del orden ▶ hasta que el usuario los coloque.

E1.98 `own-skills` y E1.99 `own-stack-skills` entraron el 2026-11-17 durante E1.78, al medir cuánto texto de terceros conservan las skills. El usuario quiere versiones propias para no depender de gentle-ai: E1.98 va justo detrás de E1.78, por delante de E1.79, y E1.99, que cubre ECC y Caveman y es la parte más grande, queda fuera del orden ▶ hasta que la coloque.

E1.100 `own-sink-catalog` y E1.101 `own-sdd-apply` entraron el 2026-11-17 al abrir E1.98. El usuario aprobó repartir el trabajo en varios cambios: E1.98 se quedó con las skills de utilidad, y detrás van, en este orden, el catálogo de sinks de `scripts/lib/idd-sinks.js`, que es código de la señal de seguridad, y `sdd-apply`, que es una skill de fase de SDD con tests de contrato. Los dos van por delante de E1.79.

E1.102 `sink-catalog-xss-crypto` y E1.103 `product-ext-mts-cts` entraron el 2026-11-18 al abrir E1.100. El usuario eligió ampliar el catálogo solo dentro de sus debilidades y dejar CWE-79 y el cifrado débil para una fila propia, justo detrás. E1.103 es un defecto que salió al revisar las extensiones del catálogo y queda fuera del orden ▶ hasta que el usuario lo coloque.

E1.104 `ui-file-server-templates` entró el 2026-11-18 durante E1.102, al convertir las plantillas de servidor en código de producto. Es un defecto que ya existía y queda fuera del orden ▶ hasta que el usuario lo coloque.

E1.105 `own-sdd-phase-skills` y E1.106 `own-utility-skills` entraron el 2026-11-20 al abrir E1.101. E1.78 había medido el texto de gentle-ai contra su árbol actual, que ya había retirado SDD; contra todo su historial, otras catorce skills y el agente orquestador de SDD conservan su texto. El usuario eligió que E1.101 se quedara con `sdd-apply`, corrigiera `NOTICE` y los autores, y dejara el resto en filas nuevas. Ese mismo día, al entregar E1.101, el usuario las colocó por delante de E1.79, E1.105 primero. Al abrir E1.105 eligió repartirla en cinco cambios, uno por PR, en una cadena que solo se fusiona, con una sola release, cuando el quinto esté listo.

El 2026-11-19, al entregar E1.102, el usuario pidió por delante de E1.101 dos arreglos que salieron de esa entrega, cada uno en su PR. El primero, `retract-answer-offer`: cuando `persistent-data` salía del contenido que el fichero ya tenía, `ospec next` y el hook de Stop solo empujaban a un test de migración, y la retirada con la respuesta del usuario solo aparecía en la negativa de `record retract`. El segundo es el defecto de `decisionBullets` de `scripts/lib/idd-close.js`, que pega al bullet anterior de Decisions el encabezado que le sigue.

El 2026-11-22, al entregar E1.105, el usuario pidió por delante de E1.106 el arreglo `chain-merge-retarget`, en su PR. Al fusionar la cadena con `gh pr merge --delete-branch`, borrar la rama de #539 cerró la PR #540 en vez de reapuntarla, porque `chained-pr` y AGENTS.md reapuntaban la PR siguiente después del merge.

E1.107 a E1.110 entraron el 2026-11-24 con el [análisis del modo automático](../analysis/2026-11-24-modo-automatico.md). El usuario pidió que ospec pueda ejecutar un roadmap entero, cambio a cambio, sin que el contexto llegue lleno al siguiente, eligiendo las respuestas recomendadas y parando solo ante un bloqueo explícito. El análisis concluyó que ningún host deja vaciar el contexto desde dentro de una sesión, y que el banco ya tiene el conductor que lanza una sesión nueva por cambio. El usuario decidió ese día que es la prioridad, por delante de E1.79; que el modo es opcional y ospec pregunta entre interactivo y automático; que el interactivo queda como hoy, y que en la primera versión la elección no se recuerda. Absorben E5.5 `change-program`.

E1.111 `auto-run-permission-policy` entró el 2026-11-27, durante el tramo 5 de E1.110, al verificar qué hace cada host con las reglas `ask` y `deny` de ospec. El usuario pidió que la ejecución automática no pregunte cada orden de bash, que lo denegado nunca corra y que lo crítico pregunte, y lo colocó justo detrás de E1.110, por delante de E1.79. El arreglo de los hooks de Copilot, que no aplicaban ninguna regla, va en el tramo 5.

E1.112 a E1.120 entraron el 2026-11-27, al terminar E1.110: son las fricciones con el harness de esa entrega, cada una comprobada en el código y con su issue (#569 a #577). El usuario las colocó detrás de E1.111 y por delante de E1.79. Van en orden de lo que cuestan: primero los turnos de más del nudge, después las baterías de checks repetidas y la ceremonia que no aporta, y al final los arreglos pequeños.

El 2026-11-27, al verificar en vivo el tramo 1 de E1.111, el usuario adelantó E1.116 como tramo 2 de esa cadena, por delante de los tramos por host: en la ejecución automática, una orden de ospec que cita una orden crítica en su `--request` o en una recomendación se deniega y para la ejecución con una petición que no es la orden.

E5.16 `content-export` entró el 2026-12-04, un encargo de la sesión de retama-docs (su M1a): retama-docs genera los PDF de los documentos del cliente con un contrato de contenido versionado y no puede seguir su roadmap sin la exportación de ospec. El usuario lo colocó por delante del tramo 5 de E1.111, que espera a que inicie sesión en Codex, Copilot y Antigravity, y aceptó que su versión publique también lo que haya en `[Unreleased]`: los tramos 1 a 4 de E1.111 y E1.116. Se entrega en una cadena de tres PR.

El 2026-12-05, con el tramo 5 de E1.111 por empezar, el usuario cambió el orden según los hosts a los que tiene acceso: suscripción en Claude Code y Antigravity, modelos gratuitos en OpenCode y uso limitado en Codex, Copilot y Cursor. Antigravity pasa a tramo 5, porque se puede verificar entero y es el único host con un fallo conocido en las reglas `ask`. Detrás va E1.121 `opencode-install-discovery` (#580), que se verifica con los modelos gratuitos de OpenCode, y después E1.112, E1.113 y E1.114, que se hacen enteros con Claude y bajan lo que cuesta cada cambio. Codex y Copilot quedan como tramos 6 y 7, con una sola prueba en vivo corta con la cuota gratuita, y detrás siguen E1.115 y E1.117 a E1.120, por delante de E1.79. El mismo día colocó los dos issues de instalación que quedaban sin sitio. E1.123 `cursor-hooks-quoting` (#583) va detrás de E1.114: se arregla y se prueba sin Cursor, y hoy, con espacios en la home, ningún hook de ospec corre en Cursor. E1.122 `copilot-install-discovery` (#581) va justo antes del tramo 7, para que su prueba en vivo encuentre las skills de ospec, y se comprueba con `copilot skill list`, sin lanzar ningún turno del modelo.

E1.124 `comment-only-product` entró el 2026-12-05: la sesión de retama-docs no podía cerrar un cambio que solo corregía un comentario de `src/compose/documents.ts` y el texto de sus documentos. Como `feature` pedía una prueba de un comentario, como `docs` daba `kind-mismatch` y como `refactor` también, por la línea de un documento de contrato. El usuario lo colocó por delante del tramo 5 de E1.111.

E1.125 `claude-bin-warning` (#590) entró el mismo día, al entregar E1.124: con Claude Code 2.1.336 el E2E de `claude plugin validate --strict` fallaba en local, también en `main`, y el pre-commit con él. El usuario lo puso por delante del tramo 5 de E1.111.

E1.126 `conversation-language` (#594) y E1.127 `counterproof-ci-paths` (#592) entraron el mismo día, al entregar E1.125. En esa entrega el agente habló al usuario en inglés varias veces durante el bucle de IDD, y la skill `idd` solo fijaba el idioma de los artefactos. El usuario puso E1.126 por delante del tramo 5 de E1.111, porque es una frase y afecta a todas las sesiones, y E1.127 detrás de E1.114, con las fricciones que abaratan cada cambio y se hacen enteras con Claude.

E1.128 `context-cost-measure` (#599) entró el 2026-12-07, al entregar E1.112. Un cambio que antes gastaba como mucho un 45 % de la ventana de contexto llegaba ya al 78-80 %, y la primera respuesta de una sesión al 17 %. La transcripción de E1.112 mostró que la salida de Bash ocupaba cerca de un tercio de la ventana, sobre todo por leer ficheros con `sed` y `grep`, y que el CLI de ospec era un 7 % de esa salida. El usuario lo puso justo antes de E1.113 y E1.114, que también abaratan cada cambio, para medir antes de recortar. Lo que es del entorno (el playbook, los conectores MCP y la memoria) queda fuera del ítem; ese mismo día el playbook dejó de activarse fuera de sus repositorios, así que la línea base nueva se mide sin él.

E1.129 `intent-read-explorer` entró el 2026-12-08, al construir la primera parte de E4.13. El worker de E4.13 saca de la ventana principal la construcción, pero la lectura previa de la regla 1 sigue en ella: en un recuento sobre las transcripciones de ocho sesiones, la ventana principal crece entre 60k y 125k tokens antes de `ospec record intent` y entre 78k y 254k al construir. El usuario aprobó dejar esa lectura para un ítem propio, justo por delante de E1.113.

El 2026-12-09, al entregar E1.127, el usuario adelantó las fricciones del harness: E1.115, E1.117, E1.118, E1.119 y E1.120 van justo detrás de E1.127, en ese orden. La instalación en los hosts y el cierre del modo automático (E1.123, el tramo 6 de E1.111, E1.122 y el tramo 7) quedan detrás de E1.120, porque hoy no tiene suscripción en Cursor, Codex ni Copilot.

El mismo día pidió un hueco fijo, según lo que es cada uno, para los ítems que seguían fuera del orden ▶:

- **Fricciones del CLI:** entran en el bloque de fricciones, junto a la que toca el mismo código. E1.103 va detrás de E1.115, porque las dos cambian `idd-signals.js`. E1.104 va detrás de E1.117, porque las dos tratan los hechos de UI de `idd-facts.js`. E1.91 va detrás de E1.118, porque las dos son avisos de `record intent`. E1.97 va detrás de E1.91, antes de E1.119 y de cualquier cambio que revise los guards. E1.90 cierra el bloque, porque guarda la salida de la contraprueba que acaba de tocar E1.127. E1.123 queda detrás de E1.90.
- **Guards de secretos:** E1.96 va detrás de los avisos del guard, que revisan ese mismo código.
- **Revisión:** E1.62 va justo detrás de E1.60, de la que depende, para llevar a SDD lo que E1.50, E1.52, E1.59 y E1.60 acaban de dar a IDD.
- **Mantenimiento interno:** E1.54, de prioridad baja, y E1.88, un refactor en PR encadenadas sobre los `idd-*.js`, cierran el bloque C, cuando el CLI ya no cambia con cada ítem.
- **Bloque E, detrás del D:** E1.99, E5.15 y E5.9. Las skills propias van antes de los perfiles de skills instalables de E5.9, y el registro de E5.15 antes del instalador. E5.x no es un ítem: cada ítem de plataforma que llegue por demanda entra al final del bloque E, salvo que el usuario lo coloque.
- **Sin hueco:** solo E1.89, que espera a E1.30 y E1.28.

E4.19 `harness-audit`, E1.131 `auto-resource-signals` y E4.20 `bench-token-remeasure` entraron el 2026-12-10 con el [contraste con «Unhobbling agent harnesses»](../analysis/2026-12-10-unhobbling-harnesses.md). Ese artículo sostiene que la estructura que ayudaba a un modelo anterior limita al siguiente, y pide medir en el harness propio cada capa que se añade o se quita. El usuario aceptó todas las recomendaciones:

- E4.19 va a la cabeza del orden, por delante de E1.117: el usuario corre él las auditorías y sus hallazgos se colocan como cualquier ítem.
- E1.131 va detrás de E1.90, al cerrar las fricciones, y por delante de E1.123.
- E4.18 pasa del bloque D al C, justo delante de E1.59, como excepción a «el banco después», igual que E4.17. Esa regla sigue valiendo para los defectos; E1.59, E1.60, E1.83 y E1.84 no los arreglan, sino que añaden estructura, y ahora cierran con una medida de detección o de escapados y de coste.
- E4.18 añade una corrida de control con Sonnet, porque Haiku es el modelo al que más ayuda la estructura. Nunca con Opus.
- E4.13 y E1.129 cierran con el gasto total (hilo principal más subagentes) y la calidad frente a un solo hilo, y evalúan que el CLI ofrezca la delegación con su motivo en vez de imponerla, antes de fijar el valor por defecto de `delegation`.
- E4.20 va en el bloque D, justo detrás de E4.14, que corrige el doble conteo.
- Los boosters de SDD quedan fuera, por el principio 7.

E1.132 `router-drift-notice`, E1.133 `router-precedence-line`, E1.134 `token-advisor-honest`, E1.135 `caveman-retire` y E1.136 `idd-delivery-written-order` entraron el 2026-12-10 con el [análisis de E4.19](../analysis/2026-12-10-harness-audit.md). El usuario aceptó todas las recomendaciones:
- Los defectos reales y lo que toca texto que se carga siempre van justo detrás de E4.19, por delante de E1.117.
- Lo de `ospec auto` se suma a E1.131, y el resto, al ítem de su fila.
- El usuario pidió retirar caveman en vez de arreglarlo.

E1.137 `config-before-write` entró el 2026-12-11, al entregar E1.136. El usuario lo colocó justo detrás de E1.117 y fijó el arreglo: la orden lee la configuración antes de escribir y, si falla, no escribe nada.

E1.138 `scan-redaction-parity` entró el 2026-12-15, cuando la primera ejecución de `ospec auto` para E1.137 se paró al leer el roadmap. El usuario lo colocó con prioridad, justo detrás de E1.137 y delante de E1.104: sin él, una ejecución automática se para en cada lectura de un fichero con una credencial genérica que la censura no tapa.

E1.139 `auto-session-test-env` y E1.140 `auto-commit-message` entraron el 2026-12-15, al recopilar las fricciones de las ejecuciones de `ospec auto` que cerraron el grupo «Fricciones y defectos del harness» (PR #626 a #630). El usuario colocó E1.139 por delante de E1.131, porque lo paga cada ejecución automática, y E1.140 detrás de E1.131.

E1.141 `auto-effort` y E1.142 `design-system-generic-styles` entraron el 2026-12-15, cuando el usuario pidió seguir con lo que queda de la auditoría E4.19. Sacan a ítems propios hallazgos que esperaban dentro de ítems con dependencias: H-8 en E1.94, detrás de E1.79, y P-14 y P-15 en E1.99, en el bloque E. El usuario los colocó detrás de E1.140, en ese orden. H-9 no pide código: se cumple al hacer la medida de E4.13.

E1.143 a E1.153 entraron el 2026-12-16, cuando el usuario pidió que OpenCode 2 esté a la par de Claude, funcione en Linux y sobre todo en Windows, y tenga un instalador robusto. Salen de la [auditoría de paridad de OpenCode](../analysis/2026-12-16-opencode-parity-audit.md), que probó OpenCode 2.5.1 en vivo en Linux. El usuario eligió meterlos en el roadmap en el orden propuesto (primero los fallos de funcionamiento, luego Windows y el instalador, y al final la paridad de eventos y la prueba en CI) y hacerlos uno por sesión, por delante de E1.123. También eligió verificar Windows solo en CI (`windows-latest`): lo que pasa por el modelo en Windows queda sin verificar en vivo, y cada ítem lo dice en la matriz de capacidades.

El 2026-12-17, con E1.143 hecho, el usuario aparcó hasta que diga la paridad de OpenCode que quedaba (E1.144 a E1.153) y los ítems de Cursor, Codex y Copilot (E1.123, los tramos 6 y 7 de E1.111 y E1.122), y pasó a hacer primero el bloque C, empezando por E1.79 `risk-level`. Hasta que los retome, esos ítems quedan fuera del orden ▶.

E1.79 quedó hecho ese mismo día, y detrás E1.94 `execution-profile-by-risk`, cuyo gate `open-facts` dejó las fases de SDD y el cálculo en Go para E1.154 `execution-profile-sdd-go`. Al entregar E1.94, el usuario colocó E1.154 al final del bloque C, detrás de E1.88, porque SDD solo corre a petición y en Go nada usa todavía el perfil.

E1.155 `cite-plan-path-spelling` quedó anotado el 2026-12-17, al arreglar en `risk-profile-fixes` cuatro defectos de E1.79 y E1.94. Uno era que una ruta del plan escrita de otra forma contaba dos veces en el tamaño del perfil; el mismo fallo de grafía deja fuera del plan una cita de código. Queda fuera del orden ▶ hasta que el usuario lo coloque.

E1.156 `model-vocabulary-as-data` entró el 2026-12-17, cuando el usuario preguntó cómo evitar que el perfil de E1.94 se quede desfasado al salir modelos con otros nombres o versiones. Eligió la estrategia recomendada y lo colocó delante de E1.80, para la sesión siguiente.

El 2026-12-17, al entregar E1.80, el usuario pidió hacer en modo auto los ítems del mod. E1.81 y E1.82 no dependen de nada pendiente. E1.85 y E1.87 necesitan la superficie de edición de E4.13, y E1.86 el umbral de contexto para delegar, que el CLI todavía no tiene. Eligió lo recomendado: tras E1.82, construir en modo auto la superficie de edición como ítem propio, en los 7 targets. El CLI calcula la superficie de cada unidad desde `--path` y `--work-units` y, cuando el worker vuelve, comprueba que su diff no se sale de ella. Después van E1.85 y E1.87 completos. E1.86 queda aparcado hasta que E4.13 decida el umbral.

E1.157 `auto-turn-idle-cap` entró el 2026-12-18, al entregar E1.82: el tope fijo de 60 minutos cortó dos turnos de E1.82 que trabajaban y paró la ejecución. El usuario eligió la estrategia recomendada y lo colocó detrás de E1.82, delante de la superficie de edición, porque la superficie, E1.85 y E1.87 son más grandes y chocarían con el mismo tope.

E1.158 `gate-dialog-options` entró el 2026-12-18, tras E1.157: con el diálogo de E1.82 el usuario solo veía Sí, No y «Answer in the chat», con la frase fija en inglés del CLI delante de cada pregunta, donde antes el agente le daba opciones, una recomendada y su porqué. Pidió hacerlo bien desde el principio, pensando en un flujo coherente en el chat, el diálogo y `ospec auto`.

E1.159 `gate-options-followups` entró el 2026-12-18, al entregar E1.158: la revisión independiente dejó cuatro hallazgos menores, y el usuario quiso corregir también el que había aceptado, que una ejecución automática se parase ante un `open-facts` abierto por v2.214.0. Al preguntarle, añadió un quinto: el diálogo no preguntaba por el gate que ya estaba abierto al empezar la sesión.

E1.160 a E1.169, E3.10 y E5.17 entraron el 2026-12-19 con el [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md) frente a «Rethinking Claude Code best practices», que pasa las buenas prácticas del prompt al setup, y con las fricciones del flujo del 2026-12-18. El primer intento se abandonó el 2026-12-18 porque el diálogo respondía «Yes» a preguntas con opciones. El usuario eligió:

- E1.160 `cli-owned-shell-guard` y E1.161 `auto-claude-guard-check` van a la cabeza del orden, detrás de E1.159.
- Las fricciones se reparten por tamaño: los defectos pequeños van juntos en E1.166 `idd-flow-small-fixes`, como en `idd-friction-fixes`, y el resto lleva un ítem cada uno, E1.167 a E1.169. Van detrás de E1.161 y antes del resto del bloque C, porque las paga cada cambio. Los tests del mod no entran: `scripts/configure/e2e.test.js` ya corre `claude plugin test` en `check.js` y en el CI de Linux. El effort `max` tampoco: entonces solo salía del tamaño, y E1.170 lo quitó de todo perfil.
- E1.162 `check-surface-gate`, E1.163 `auto-sandbox`, E1.164 `settings-deny-backstop` y E1.165 `smoke-check-proposal` cierran el bloque C, detrás de E1.154. E1.162 es un gate, no reglas `deny`; las reglas quedan como respaldo en E1.164.
- E3.10 `archive-retro` va detrás de E3.7. E5.17 `ci-evidence-verify` queda fuera del orden ▶, por demanda.
- E4.18 mide también los cambios `standard` que cierran sin revisor; E1.28 suma «No Model Attribution» a los checks requeridos y un `CODEOWNERS` sin revisión obligatoria del propietario; E4.19 se repite cuando cambia el modelo por defecto de un target, y E1.30 anota dos flakes nuevos.
- No hay gate humano para leer los tests en rojo: basta E1.83.

E1.170 `session-picks-agent-profile` entró el 2026-12-19 a la cabeza del orden, como prioritario: el usuario pidió que la sesión principal elija el modelo y el effort de cada agente en todos los targets, nunca por encima de `xhigh`. Al responder sus hechos abiertos fijó la dirección: perfiles guardados desde la TUI con el modelo y el effort de cada agente, y un modo «inferido» por defecto, el que elige la sesión, que escala cuando hace falta. E1.170 construye el modo inferido y E1.171 `agent-profiles-tui`, los perfiles, va justo detrás, con su propio `open-facts`.

E1.172 `inferred-subagent-model-enforcement` quedó anotado el 2026-12-19 durante E1.160, al verificar en vivo en Antigravity que `review-trust` (con `model: pro` en su frontmatter por `models.yaml`) ignoró `Model: "Gemini Neon (XHigh)"` de `invoke_subagent` y corrió en Gemini Helium, mientras `idd-worker` (sin `model:` fijo) sí respetó `gemini-4-neon-xhigh`. Cubre la auditoría y corrección en Antigravity, Claude Code y el resto de los 7 targets, y el criterio multifactorial de la sesión principal alineado con la filosofía del harness. Queda fuera del orden ▶ hasta que el usuario lo coloque.

E1.173 a E1.195 entraron el 2026-12-19 con la [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), que recorre «Rethinking Claude Code best practices» práctica por práctica sobre lo que el análisis del 2026-12-18 dejó sin leer: quién hace cumplir cada regla dura, qué pasa cuando un hook no corre, la integridad de los tests, la revisión, `ospec auto` y las sesiones en la nube. Forman el bloque F, «Setup sin supervisión». El usuario eligió:

- Entran todos los hallazgos: 23 ítems nuevos y notas en ocho fichas (E1.28, E1.52, E1.85, E1.161 a E1.164 y E4.19), con los de gravedad baja al final del bloque.
- E1.173 `hook-launch-fail-closed`, E1.174 `dialog-provenance-proof`, E1.175 `empty-check-not-evidence` y E1.176 `pair-evidence-tree-bound` van a la cabeza del orden, detrás de E1.160 y por delante de E1.161: son los cuatro casos en que una garantía falla abierta hoy, y cada cambio se apoya en ellas.
- El resto, E1.177 a E1.195, va detrás del bloque C y antes del bloque D, en el orden de su ficha: primero el guard, luego la nube, `ospec auto`, la comprobación y la revisión, las instrucciones y el propio repositorio.
- La nube entra con una sonda: E1.184 `cloud-session-probe` mide qué carga de ospec una sesión en la nube, y E1.185 `cloud-session-readiness` toma de ella su alcance.
- Lo del propio repositorio va en E1.195 `repo-own-setup`, que cierra el bloque; lo que depende de GitHub (la publicación, la rama `release` y los entornos) amplía E1.28, que sigue esperando a E1.30.

El 2026-12-20, tras E1.174, se eligió la [opción C de resiliencia de las delegaciones](../analysis/2026-12-20-resiliencia-del-harness.md#el-caso-de-e1174). E1.201–E1.203 se adelantan por las incidencias de Codex. E1.196–E1.200 y E4.21 cubren los problemas compartidos tras E1.176. Se mantienen los tramos aparcados el 17 de diciembre, incluidos los de E1.111. La excepción documentada en E1.174 no se incorpora al protocolo.

El 2026-11-24, al entregar ese cambio del roadmap, el usuario pidió revisar antes de E1.108 cuándo se hacen varios commits, cuántas PR entran en una versión y qué PR publica. Lo hace el cambio `release-shipped-changes`: `delivery.release` pasa a `batched`, y solo la PR que cambia lo que el plugin entrega lleva el commit de release, con todo lo fusionado desde la versión anterior. E1.108 lo necesita para que una ejecución de varios cambios no publique una versión por cambio.

E1.28 `supply-chain-hardening` depende de E1.30, no de su posición. Iba a entrar el 2026-10-29 si E1.30 cumplía su plazo de 0 flakes, pero el flake de PowerShell en la PR #436 lo rompió el 2026-10-26, y el usuario lo dejó como fallido, sin plazo nuevo. E1.28 espera a que E1.30 cumpla su criterio de hecho.

**Regla multi-target de los ítems de la auditoría del 2026-10-25** (principio 6). Los 7 targets invocan el CLI de la misma forma (`node "<ruta>/scripts/ospec.js"`), así que la garantía vive en el CLI y vale en todos sin adaptación.

- Un hook del host solo la refuerza, y cada ítem declara por target si bloquea, avisa o degrada.
- Una garantía que dependa de un evento que el host no tiene degrada a una marca visible (por ejemplo, `user-unverified`), nunca a un fallo silencioso.
- Un ítem no se cierra sin validar los siete builds y sin un test por target de lo que cambie en su adaptador.
- El banco solo cubre Claude y agy. Los otros cinco targets se cubren con tests de contrato y con los validadores `validate-<target>.js`.

La matriz de eventos por target de la v2.151.0 está en la [auditoría](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md#7-multi-target-lo-que-cada-host-permite). Los huecos que marca son: OpenCode, sin evento de fin de turno cableado; Cursor, sin hook previo a la edición de un fichero ni de subagente; VS Code y Copilot sin `PostToolUse`, y Antigravity con `PostToolUse` en 1.5+ pero sin `toolOutput` ni reescritura de salida.

**Estado de E4.6** `open-facts-robustness` (la repetición de `idd-4` en Claude con Haiku queda medida en v2.144.0 y #342 en v2.146.0; la persona que daba indicaciones técnicas fuera de sus hechos, #389, queda corregida en v2.146.1; desde v2.146.2 el record guarda qué dijo cada cita de `open-facts` (Fase B de #390); la repetición en agy, #388, queda medida en v2.147.0; con sus datos, desde v2.148.0 una feature abre `open-facts` con al menos una pregunta (#390) y el CLI explica sus categorías y dónde vive el contrato (#400); falta la corrida de validación). E4.8 `non-git-workspace` queda hecho en v2.135.0: IDD solo trabaja dentro de un proyecto, un work tree git cuyo toplevel no es `$HOME` ni `/`. Fuera de uno, un arreglo del sistema o un script suelto se hacen directos, y una petición de proyecto monta antes su repositorio con `git init -b main`, aquí o en una carpeta nueva. `record intent` y `next` se detienen con el siguiente paso, y un repositorio recién creado, sin commits, lleva un cambio hasta `close`. E4.7 `bench-claims-correction` queda hecho en v2.134.1: la comparación de arneses y el informe de E4.2 publican el desglose por tipo de check. Aceptación y regresión empatan, y la diferencia de escapados está en dos checks de hechos ocultos de una sola repetición (p≈0,49), con cuatro factores de confusión; de E4.2 solo se sostiene el ahorro de tokens. E4.5 `greenfield-head-to-head` queda hecho en v2.134.0 con su [informe](../analysis/2026-10-13-bench-greenfield.md). En `todo-spa`, un proyecto desde cero en el Antigravity CLI con Gemini 3.8 Flash y tres repeticiones, ningún brazo pregunta: IDD declara `--no-open-facts` con una base que solo cita el README, y los dos escapan los mismos seis hechos. IDD escapa 6,67 defectos de media frente a 6,33 de gentle-ai (un check en una repetición) y gasta 0,845 veces sus tokens, así que el checkpoint `bench-margins-7` da `revise`. La calidad da `continue`: 33,3 % de mutation score frente a 0 %, porque gentle-ai no entrega tests. E4.2 `head-to-head-gentle-ai` queda hecho en v2.133.0 con su [informe](../analysis/2026-10-12-bench-gentle-ai.md). En los seis escenarios, con el mismo host y modelo y una repetición, IDD escapa 0 defectos frente a 2 de gentle-ai 4.1.1 y gasta el 43,7 % de sus tokens ($1,71 frente a $3,43). El checkpoint `bench-margins-6` da `continue`, sin regresiones. El mutation score medio favorece a gentle-ai (85,7 % frente a 78,5 %), pero lo deciden dos entregas con 3 a 5 mutantes. El [checkpoint de cierre de la Etapa 3](../analysis/2026-10-11-checkpoint-etapa-3.md) da `continue` y cubre también la Etapa 2: todas las filas cumplen, con dos salvedades (router más protocolo IDD a 0,7–1,0 KB de los 16 KB, que pasa a E4.3, y ninguna enmienda de ADR en un cambio real), y E3.6 `quality-scenario-fitness` queda hecho en v2.131.3: un cambio que declara `target-parity` ve su comprobación como run `fitness` en `ospec check`, y `offline-operation` aparece como checklist. E3.5 `knowledge-memory-loop` queda hecho y cierra la Etapa 3: el propio cambio cita dos decisiones previas encontradas en memoria (la frontera de ADR 0006 y la separación de modos de ADR 0011) y las contrasta con el disco, y `ospec close` devuelve los registros que la memoria guarda sin que la CLI la lea. E3.4 `team-context-defaults` queda hecho: dos proyectos con perfiles de equipo distintos obtienen de `ospec team` y `ospec next` defaults distintos de entrega, review, Strict TDD y mentoría sin preguntar, y el init guard de SDD ya no pregunta la escala. E3.3 `fitness-functions-in-check` queda hecho: una violación de la frontera de memoria declarada en ADR 0006 impide cerrar el cambio, y el motivo cita el ADR. E3.2 `knowledge-by-reference` queda hecho: `ospec next` entrega las referencias de los componentes tocados con su vigencia. E3.1 `change-decisions-and-adr-impact` queda hecho: un cambio en una librería interna no activa la señal de ADR ni recibe sugerencia, y uno que introduce mensajería asíncrona entre módulos declara `amends` sobre el ADR de integración y se detiene en `adr-amend-or-contradict`; el archivo SDD ya no promueve decisiones a `docs/adr/`. E2.6 `dogfood-ospec-foundation` cierra la Etapa 2: `docs/architecture/decisions/` contiene 11 ADR de arquitectura de ospec, cada uno pasa el lint de E2.4 sin avisos, y los 277 registros de `docs/adr/` quedan indexados como decisiones de change archivadas. E2.5 `brownfield-architecture-recovery` queda hecho: en un repositorio de ejemplo, el mapa de componentes y un ADR `inferred` validan contra el código con evidencia `ruta:línea`, y una evidencia que no resuelve rechaza el registro. E2.4 `decision-records-model` queda hecho: el contrato `ospec-decision-record/v1` distingue con fixtures un ADR válido, un ADR tecnológico (aviso) y una decisión de desarrollo clasificada como ADR. E2.3 `foundation-discovery-rounds` queda hecho: la skill `foundation` cumple los seis escenarios de aceptación y `cncf-landscape` viaja en la instalación por defecto. E2.2 `decision-gap-engine` queda hecho: `ospec foundation next` elige la ronda y `ospec foundation record` persiste la respuesta. E2.1 `knowledge-map-contract` queda hecho: un proyecto guarda el mapa en `docs/architecture/knowledge-map.yaml`. La auditoría del 2026-10-09 (v2.118.0) corrigió defectos de coordinación de IDD (gates antes del trabajo, apertura del gate ADR, Strict TDD en refactors), añadió el criterio de tests por riesgo y adelantó parte de E2.3. E1.20 (OSP-020) quedó cerrado con IDD y se publicó en v2.117.14. E1.19 `idd-review-context` quedó hecho en v2.117.13, E1.16 (OSP-017) en v2.117.5, E1.17 (OSP-001/002/003) en v2.117.9, E1.21 (guía de checks IDD) en v2.117.10 y E1.18 (frescura de evidencia) en v2.117.11. Los ítems se ejecutan con IDD.

**Issues de las auditorías diarias (2026-10-13 → 16), incorporados el 2026-10-17.** Los 14 issues abiertos (#336–#351) quedan ligados a un cambio y se cierran cuando ese cambio se completa; ninguno desplaza el ▶.

| Issue | Cambio que lo cierra |
| --- | --- |
| #336 · OSP-001 | **E1.27** `hook-secret-coverage` (nuevo; seguimiento de E1.17) |
| #337 · OSP-004 | **E1.28** `supply-chain-hardening` (nuevo) |
| #338 · OSP-009 | **E4.3** `context-budget-ratchet` (techos con justificación y presupuesto absoluto; en v2.164.0) |
| #339 · OSP-027 | **E4.6** `open-facts-robustness` (gate de categorías, antes de la repetición con Claude) |
| #340 · OSP-025 | **E4.6** (Engram en todos los brazos; repetición de `idd-4` antes de la corrida con Claude) |
| #341 · OSP-026 | **E4.6** (calidad del par, digest reproducible y encuadre publicado) |
| #342 · OSP-011 | **E4.6** (repetición con Claude con n ≥ 3, brazos simétricos y corpus reservado) |
| #343 · OSP-010 | **E1.29** `approval-provenance-limit` (nuevo) |
| #344 · OSP-022 | **E1.30** `windows-flake-repair` (nuevo; el plazo de 0 flakes hasta el 2026-10-29 quedó fallido el 2026-10-26) |
| #345 · OSP-014 | **E1.31** `doctor-hook-probe` (nuevo; seguimiento de E1.7) |
| #346 · OSP-008 | **E1.32** `docs-dx-corrections` (nuevo) |
| #347 · OSP-013/021/023 | **E1.32** `docs-dx-corrections` (nuevo) |
| #347 · OSP-028 | **E4.3** (margen del protocolo y `references/`) |
| #348 | **E5.9** `installer-tui-and-skill-profiles` (plataforma por demanda, fuera de la cola) |
| #351 · OSP-029 | **E1.33** `trust-review-attestation` (nuevo; repara REQ-idd-016) |

**Issues de las auditorías diarias (2026-10-17 → 23) sin ítem, incorporados el 2026-10-23.** Cada issue abierto lleva en GitHub la etiqueta `roadmap:<ID>` del ítem que lo cierra y se cierra cuando ese ítem se completa. #347 se parte en un issue por hallazgo para que cada issue apunte a un solo ítem; la fila de OSP-028 de la tabla anterior pasa a #405.

| Issue | Cambio que lo cierra |
| --- | --- |
| #347 · OSP-023 | **E1.32** `docs-dx-corrections` (OSP-013 y OSP-021 corregidos en v2.138.4; OSP-023 en v2.150.5) |
| #394 · OSP-034 | **E1.34** `commit-attribution-ci` (nuevo) |
| #398 · OSP-035 | **E4.14** `bench-validation-readiness` (nuevo) |
| #400, puntos 1 y 2 | **E4.14** (el punto 3 queda hecho en v2.148.0 con `cli-self-explaining-how`) |
| #404 · OSP-036 | **E1.36** `persistent-data-precision` (nuevo; seguimiento del paso 4 de E4.6) |
| #405 · OSP-028 | **E4.3** `context-budget-ratchet` (separado de #347; va junto con E1.29) |
| #406 · OSP-032 | **E1.31** `doctor-hook-probe` (separado de #347) |
| #407 · OSP-033 | **E1.35** `disk-rule-command-precision` (nuevo; separado de #347) |
| #415 | **E1.37** `review-receipt-race` (nuevo) |
| #416 | **E1.38** `persistent-data-touched-writer` (nuevo; seguimiento de E1.36) |
| #418 | **E1.40** `diff-signal-retract-dead-end` (nuevo; seguimiento de E1.38) |

**Issues sin ítem, incorporados el 2026-10-28.** Llevan también la etiqueta `roadmap:<ID>` del ítem que los cierra.

| Issue | Cambio que lo cierra |
| --- | --- |
| #409 · OSP-039 | **E1.57** `idd-change-abandon` (nuevo) |
| #423 · OSP-040 | **E1.58** `contract-content-retract` (nuevo; seguimiento de E1.38 y E1.40) |

**Issues incorporados el 2026-11-11.** Son los seis de la auditoría de sinergia con proyectos reales (#498 a #503) y los tres abiertos que no tenían ítem. Llevan también la etiqueta `roadmap:<ID>`.

| Issue | Cambio que lo cierra |
| --- | --- |
| #498 | **E1.63** `review-advisory-correction` (nuevo) |
| #483 | **E1.64** `idd-config-in-diff` (nuevo) |
| #500 | **E1.65** `counterproof-declared-docs` (nuevo; seguimiento de E1.48) |
| #494 | **E1.66** `first-gate-turn-fence` (nuevo; seguimiento de E1.49) |
| #499 | **E1.67** `check-path-scope` (nuevo) |
| #501 | **E1.68** `build-scripts-declared` (nuevo; seguimiento de E1.36 y E1.38) |
| #502 | **E1.69** `impact-raise` (nuevo) |
| #490 | **E1.70** `fitness-baseline-failing` (nuevo; seguimiento de E3.3) |
| #510 | **E1.71** `failed-run-visibility` (nuevo) |
| #511 | **E1.72** `failed-run-visibility` (nuevo) |
| #512 | **E1.73** `changelog-line` (nuevo) |
| #513 | **E1.74** `follow-up-change` (nuevo; relacionado con E1.57) |
| #503 | **E5.15** `registry-plugin-skills` (nuevo; desde el 2026-12-09 en el bloque E, detrás de E1.99) |

**Issues incorporados el 2026-11-16.** Son las tres abiertas sin ítem, dos de ellas salidas de #518. Llevan también la etiqueta `roadmap:<ID>`.

| Issue | Cambio que lo cierra |
| --- | --- |
| #523 | **E1.76** `counterproof-editable-install` (nuevo; seguimiento de E1.48 y de #518) |
| #522 | **E1.90** `counterproof-failure-log` (nuevo; seguimiento de E1.72 y de #518; desde el 2026-12-09 detrás de E1.120) |
| #520 | **E1.91** `refactor-contract-warning` (nuevo; seguimiento de E1.44; desde el 2026-12-09 detrás de E1.118) |

El [checkpoint de cierre de la Etapa 1](../analysis/2026-10-08-checkpoint-etapa-1.md) conserva su resultado histórico `continue`. Los hallazgos posteriores y sus límites están en el [análisis OSP de permisos y evidencia](../analysis/2026-10-08-osp-permisos-y-evidencia.md). E1.11 quedó hecho en v2.117.16, E1.12 en v2.117.17 y E1.14 en v2.117.18. E1.13 y E1.15 quedan hechos: el pre-commit sigue el modo activo y el sucesor de review IDD no pide aprobación. El plugin SDD del marketplace permanece en E5.8, por demanda.

**Prioridades OSP aceptadas para la siguiente sesión:**

| Orden | Ítem y problema | Evidencia y garantía protegida | Validación mínima y límite |
| --- | --- | --- | --- |
| 1 | **E1.16 / OSP-017** | Claude real deniega Write sin plugin y lo ejecuta con plugin; preservar el permiso del host y las aprobaciones explícitas | Salida neutral vacía en JS/Go y repetición del par real; conservar decisiones explícitas y adaptadores |
| 2 | **E1.17 / OSP-001/002/003** | Shell sin clasificación de secretos; bypass degrada ASK según la política actual; launcher sin deadline propio y continuación ante fallo | Reutilizar clasificador y launcher, comprobar fallos y targets; no imponer otra política bypass ni regex sin casos reproducidos |
| 2b | **E1.21** | Sin `checks:` en `idd/config.yaml`, `checks-pass` no se satisface, `next` repite `ospec check` y `close` se rechaza; doctor da `ok` y la skill no lo menciona | `next`/`check` nombran lo que falta, la skill propone el comando y lo escribe con aprobación del usuario, doctor avisa; sin crear configuración por adivinación |
| 3 | **E1.18 / OSP-018** | La configuración de checks queda fuera de la huella: close acepta evidencia anterior tras cambiar a un comando que falla | Invalidar evidencia al cambiar configuración verificadora; conservar escrituras legítimas del CLI y evaluar el guard de estado aparte |
| 4 | **E1.19 / OSP-019** | 23.517 de 36.865 bytes del revisor son protocolo SDD; review IDD completo sí funcionó con despacho explícito | Simplificar solo si conserva IDD/SDD y demuestra menor contexto; no tratar el bloqueo de formato como probado |
| 5 | **E1.20 / OSP-020** | Guías EN/ES contradicen argumentos completos de E1.8 y SDD opcional de E1.6 | Corregir entradas existentes contra builds por defecto y con SDD, sin otra guía |

**Cinco oportunidades aceptadas inicialmente el 2026-10-08**, en orden de retorno esperado de la auditoría, ahora detrás de las prioridades OSP. Se amplían tres ítems existentes y se añaden dos acotados; aceptar su entrada al roadmap no completa sus garantías ni resuelve sus decisiones pendientes.

| Prioridad | Ítem | Beneficio y validación mínima | Coste y límite |
| --- | --- | --- | --- |
| 1 | **E1.12** | Reanudar IDD desde disco; consumidor sin `openspec/`, con un cambio abierto y siguiente paso correcto | Corrección localizada; reutilizar store y `next`, sin estado autoritativo nuevo |
| 2 | **E1.13** | Respetar Strict TDD en el modo activo; matriz IDD/SDD × strict/standard × con/sin tests | Conservar el guard existente; no ampliar la heurística ni sustituir la evidencia del CLI |
| 3 | **E2.1** | Conocimiento arquitectónico con procedencia y huecos explícitos; esquema y ejemplos de los seis perfiles | Contrato inicial; ADR, consumo selectivo y fitness functions permanecen en E2.4 y E3 |
| 4 | **E1.15** | Eliminar la contradicción sobre aprobación de sucesores; política explícita y pruebas de linajes | Requiere elegir la política antes de implementarla; sin gates ni revisores adicionales por defecto |
| 5 | **E4.4** | Saber si ajustar recursos reduce el coste de una entrega válida; ensayo controlado con checks independientes | Primero variar solo effort; no autoriza router, configuración duplicada ni orquestador nuevo |

**Recomendación de ejecución de la auditoría inicial:** E1.12 conserva un retorno inmediato claro y puede abordarse en paralelo, pero la decisión posterior antepone E1.16–E1.20 para la siguiente sesión. Para recursos, la decisión actual es **optimización mínima** con la infraestructura existente; cualquier routing depende de evidencia posterior de E4.4.

**Dependencias:**

```text
E0.0 ─ E0.1 ─┬─ E0.2 ─┬─ E0.4 ──────────────────────┐
             ├─ E0.3 ─┘                             │
             └─ E4.1 (línea base: modo SDD y ODD) ──┤
                                                    ▼
E1.1 ─ E1.2 ─┬─ E1.3 ─ E1.4 ───────────────────── E1.6 ─ E1.7 ─ E1.9 ─ E1.10 ─ checkpoint E1
             └─ E1.5 (en paralelo)                                                    │
                                                    E1.11 / E1.12 / E1.13 / E1.14 ◄───┘ (en paralelo con E2)
E1.4 ─ E1.15 (decisión de política; en paralelo con E2)

E1.2 ─ E2.1 ─ E2.2 ─ E2.3 ─ E2.4 ─ E2.5 ─ E2.6
E1.4 y E2.4 ─ E3.1 ─ E3.2 ─ E3.3 / E3.4 / E3.5 ─ checkpoint E3 ─ E3.6 (en paralelo con E4)
E1.6 ─ E4.2 ─ E4.5 ─ E4.7 ─ E4.9 ─ E4.6 ─ E4.10 ─ E4.3
E1.2 ─ E4.8 (independiente del banco; va después de E4.7 por decisión del usuario) ─ E4.11
E4.1 ─ E4.4 (experimento independiente de E4.2; sin router) ─┐
E4.12 (independiente; arregla también los agentes actuales) ──┴─ E4.13 (la oferta de tiers; el worker que construye no depende de E4.4)

E5.10 (petición del usuario del 2026-10-26, por delante de E1.53)
E5.11 (aceptado por el usuario el 2026-10-26, por delante de E4.10)
E5.12 (aceptado por el usuario el 2026-10-27, detrás de E1.55 y por delante de E4.10)
E5.13 (aceptado por el usuario el 2026-10-27, por delante de E4.3)
E5.14 (aceptado por el usuario el 2026-10-30, por delante de E1.50)
E5.16 (aceptado por el usuario el 2026-12-04, por delante del tramo 5 de E1.111)
E1.124 (aceptado por el usuario el 2026-12-05, por delante del tramo 5 de E1.111)
E1.125 (aceptado por el usuario el 2026-12-05, por delante del tramo 5 de E1.111)
E1.126 (aceptado por el usuario el 2026-12-05, por delante del tramo 5 de E1.111)
E1.128 (aceptado por el usuario el 2026-12-07, por delante de E1.113 y E1.114)
E1.129 (aceptado por el usuario el 2026-12-08, justo por delante de E1.113)

Auditoría del 2026-10-25 (un change por sesión, en este orden):
A: E1.42 ─ E1.43 ─ E1.44 ─ E1.53 ─ E1.45 ─ E1.46 ─ E1.47 ─ E1.56 ─ E1.55 ─ E4.10
B: E4.15 ─ E4.16 ─ E4.3
   E4.17 (escenarios congelados, sin correr)
C: E1.48 ─ E1.49 ─ E1.58 ─ E1.61 ─ E1.50 ─ E1.63 ─ E1.64 ─ E1.65 ─ E1.66 ─ E1.67 ─ E1.68 ─ E1.69 ─ E1.57
   ─ E1.75 ─ E1.76 ─ E1.51 ─ E1.92 ─ E1.93 ─ E1.95 ─ E1.77 ─ E1.78 ─ E1.98 ─ E1.100 ─ E1.102 ─ E1.101 ─ E1.105 ─ E1.106 ─ E1.107 ─ E1.108 ─ E1.109 ─ E1.110 ─ E1.111 (tramos 1 a 5, con E1.116 como tramo 2) ─ E1.121 ─ E1.112 ─ E1.128 ─ E1.129 ─ E1.113 ─ E1.114 ─ E1.130 ─ E1.127 ─ E1.115 ─ E1.103 ─ E4.19 ─ E1.132 ─ E1.133 ─ E1.134 ─ E1.135 ─ E1.136 ─ E1.117 ─ E1.137 ─ E1.138 ─ E1.104 ─ E1.118 ─ E1.91 ─ E1.97 ─ E1.119 ─ E1.120 ─ E1.90 ─ E1.139 ─ E1.131 ─ E1.140 ─ E1.141 ─ E1.142 ─ E1.143 ─ E1.79 ─ E1.94 ─ E1.156 ─ E1.80 ─ E1.81
   ─ E1.70 ─ 4d ─ (avisos del guard) ─ E1.96 ─ PR5…PR8 ─ E1.52 ─ E4.18 ─ E1.59 ─ E1.60 ─ E1.62 ─ E1.82 ─ E1.157 ─ E1.158 ─ E1.159 ─ E1.160 ─ E1.173 ─ E1.174
   ─ E1.201 (C1) ─ E1.202 (C2) ─ E1.203 (C3) ─ E1.175 ─ E1.207 ─ E1.204 ─ E1.205 ─ E1.176
G: E1.196 ─ E1.197 ─ E1.198 ─ E1.199 ─ E1.200 ─ E4.21
C: E1.208 ─ E1.209 ─ E1.167 ─ E3.7 ─ E1.168 ─ E1.169 ─ E1.161 ─ E1.166 ─ E1.85 ─ E1.87
   ─ E1.83 ─ E1.84 ─ E1.210 ─ E1.211 ─ E1.212 ─ E3.10 ─ E1.54 ─ E1.88 ─ E1.154 ─ E1.162 ─ E1.163 ─ E1.164 ─ E1.165
F: E1.177 ─ E1.178 ─ E1.179 ─ E1.180 ─ E1.181 ─ E1.182 ─ E1.183 ─ E1.184 (sonda) ─ E1.185 ─ E1.186 ─ E1.187 ─ E1.188 ─ E1.189 ─ E1.190 ─ E1.191 ─ E1.192 ─ E1.193 ─ E1.194 ─ E1.195
D: E4.14 ─ E4.20 ─ E4.6 (corrida de validación) ─ E4.4 ─ E4.13 (lo que queda) ─ E1.86 ─ E4.11
E: E1.99 ─ E5.15 ─ E5.9; cada ítem de E5.x que llegue por demanda entra al final, salvo que el usuario lo coloque
E1.28 espera a que E1.30 cumpla su criterio de hecho: su plazo del 2026-10-29 quedó fallido el 2026-10-26.
Aparcados por el usuario el 2026-12-17, hasta que diga: E1.144 … E1.153 (paridad de OpenCode) ─ E1.123 ─ E1.111 (tramo 6, Codex) ─ E1.122 ─ E1.111 (tramo 7, Copilot)

Comparativa del 2026-11-16 (dependencias, además del orden de C y D):
E1.79 (R1) ─┬─ E1.59 (lentes por nivel)
            ├─ E1.83 (R3; también E1.52)
            ├─ E1.84 (R6; también E1.48)
            └─ E4.13 (R5)
E1.77 (R9) ─┬─ E3.7
            └─ E1.87 (M5)
E1.80 (M0) ─┬─ E1.81 (M1) / E1.82 (M2) ─ E1.158 ─ E1.159
            └─ E1.85 (M3) / E1.86 (M4) / E1.87 (M5), los tres también detrás de E4.13
E1.30 ─ E1.28 ─ E1.89 (R11)
Fuera del orden ▶: E1.89 (R11), que espera a E1.30 y E1.28, y E5.17, por demanda

Modo automático (2026-11-24, por delante de E1.79):
E1.107 ─ E1.108 ─┬─ E1.109
                 └─ E1.110 ─ E1.111 tramos 1 a 5 (con E1.116 como tramo 2) ─ E1.121 ─ E1.112 ─ E1.128 ─ E1.129 ─ E1.113 ─ E1.114 ─ E1.130 ─ E1.127
                    ─ E1.115 … E1.90 (fricciones del harness) ─ E1.139 ─ E1.131 ─ E1.140 ─ E1.141 ─ E1.142 ─ E1.143 … E1.153 (paridad de OpenCode) ─ E1.123 ─ E1.111 tramo 6 ─ E1.122 ─ E1.111 tramo 7
```

</details>

## Etapa 0 — Base sana: correcta, *lazy* y barata

**Resultado de la etapa:** ospec funciona igual en un proyecto consumidor que en este repositorio, en los 7 targets, y su coste fijo baja al nivel de gentle-ai o por debajo.

### E0.0 — `measure-context-baseline`

- **Objetivo:** fijar los números de partida antes de cambiar nada.
- **Alcance:** script que construye los 7 targets en un directorio temporal y emite, por target, los bytes cargados siempre, el tamaño del orquestador, los bytes que lee cada fase o agente (agente, skill y `_shared`) y el número de skills listadas. Fixture versionado con esos valores y test de CI que los usa como techo.
- **Hecho cuando:** el informe reproduce las cifras de la auditoría y el test falla si algún valor sube.
- **Entregado en v2.82.0:** `node scripts/measure-context-baseline.js` mide en memoria, con techos en `scripts/fixtures/context-baseline.json` comprobados por `scripts/lib/context-baseline.test.js`. Línea base y método en [target-capabilities §7](../target-capabilities.md#7-coste-de-contexto-por-target-e00).

### E0.1 — `fix-phase-agent-skill-loading`

- **Problema:** los agentes leen `skills/<skill>/SKILL.md` con ruta relativa, que no existe en un proyecto consumidor. En una sesión real, `sdd-apply` y `sdd-clarify` trabajaron sin su skill. En este repositorio no se ve porque `skills/` está en la raíz.
- **Alcance:** el generador incrusta en cada agente generado (fases SDD y revisores) el cuerpo de su skill y las referencias de `_shared` que necesita, en los 7 targets. Las referencias que un agente lee solo bajo condición se resuelven desde su propio directorio o se incrustan.
- **Hecho cuando:** (1) un test de build comprueba que ningún agente generado contiene rutas `skills/` relativas; (2) un test por target comprueba que cada agente incluye sus reglas duras; (3) una ejecución real en un repositorio temporal sin `skills/` en la raíz completa una exploración y un review sin lecturas fallidas.
- **Entregado en v2.83.0:** `scripts/lib/agent-embed.js` incrusta en cada agente de trabajo una sección `## Embedded references` con su skill, los módulos de su directorio y los `_shared` que nombra, y reescribe las referencias como marcadores `«id»` (REQ-generator-019). `scripts/lib/agent-embed.test.js` cubre (1) y (2) en los 7 targets. Para (3), `sdd-explore` y `review-trust` de un build de Claude cargado con `--plugin-dir` completaron su trabajo en un repositorio temporal sin `skills/`, sin ninguna llamada fallida. Coste: `sdd-apply` y `sdd-verify` suben unos 20 KB porque ahora cargan los módulos de Strict TDD que antes se perdían ([target-capabilities §7](../target-capabilities.md#7-coste-de-contexto-por-target-e00)). El orquestador sigue leyendo `skills/_shared/` con rutas relativas; eso pertenece a E0.4.

### E0.2 — `scope-always-on-instructions`

- **Problema:** Cursor, Copilot, OpenCode y Antigravity convierten reglas acotadas en reglas para todo (`alwaysApply`, `applyTo: "**"` o instrucciones globales). Además, Cursor instala como regla `alwaysApply` el `AGENTS.md` de este repositorio, con el flujo de release propio de ospec, en todos los proyectos consumidores.
- **Alcance:**
  - El transform conserva el ámbito de la fuente con el mecanismo nativo de cada host: `paths` en Claude, `applyTo` en Copilot y VS Code, `globs` con `alwaysApply: false` en Cursor, y el equivalente en OpenCode y Antigravity, revalidado con la documentación oficial al abrir el change.
  - Lo que es de este repositorio (release, versión y changelog) se separa de lo que es del producto (ciclo de review acotado) y deja de distribuirse.
- **Hecho cuando:** ninguna regla acotada en la fuente se instala como global en ningún target (test por target), ningún target distribuye el flujo de release de este repositorio y los techos de E0.0 bajan.
- **Entregado en v2.84.0:** `scripts/lib/rule-scope.js` clasifica cada regla por su `applyTo` de origen (REQ-generator-020). Las globales siguen siendo *always-on*. Las de `agents/**` (protocolo SDD común y Engram) se incrustan en el orquestador, como ya hacía Claude. Las de ruta usan el mecanismo nativo, comprobado en la documentación oficial: `globs` con `alwaysApply: false` en Cursor, `applyTo` en Copilot, y `trigger: glob` con `globs` en Antigravity, que no lee `applyTo`. Las llaves se expanden porque Copilot y Antigravity separan patrones por comas. OpenCode no tiene ámbito por ruta: la regla de OpenSpec pasa al orquestador y la de Strict TDD no se carga, como en Claude. Cursor deja de sintetizar `agents-protocol.mdc`, porque el ciclo de review acotado ya está en `sdd-common`. `scripts/lib/rule-scope.test.js` cubre los tres criterios en los 7 targets. Resultado: *always-on* de 22–26 KB a 2,3–2,4 KB, y el orquestador sube unos 11 KB, solo en sesiones SDD ([target-capabilities §7](../target-capabilities.md#7-coste-de-contexto-por-target-e00)). Codex sigue cargando su `AGENTS.md`, que es el orquestador; eso pertenece a E0.4.

### E0.3 — `curate-skill-catalog`

- **Alcance:** aplicar el veredicto de la [auditoría §5](../analysis/2026-10-03-auditoria-harness-y-gentle-ai.md#5-catálogo-de-skills-puntos-1-y-2), con gate de confirmación de la lista:
  - Eliminar o fusionar 30 skills.
  - Crear un paquete opcional (`--with-extras`) con issue-creation, comment-writer, gh-release-notes, judgment-day, caveman-compress y stack-webmcp.
  - Consolidar las skills de stack con `references/` (24 → 13).
  - Retirar las lentes de review v1, con migración de linajes v1 → v2 y lectura compatible durante una versión menor.
  - Arreglar el extractor de *compact rules*: solo secciones `## Reglas`/`## Hard Rules` o `compact_rules:` explícito, nunca antipatrones ni "cuándo usar".
  - Lint de `Trigger:` obligatorio en las skills de conocimiento.
- **Entrega sugerida:** PRs encadenados: (a) extractor y lint, (b) eliminaciones y fusiones, (c) consolidación de stacks, (d) retirada de review v1.
- **Hecho cuando:** 46 skills por defecto; ninguna *compact rule* procede de un antipatrón (test); los consumidores con linaje v1 siguen funcionando durante la ventana de compatibilidad.
- **Avance:** lista de la auditoría confirmada el 2026-10-04, incluida la retirada de review v1.
  - **(a) entregado en v2.85.0:** el extractor (JS y Go, con test de paridad sobre las skills reales) solo lee encabezados de reglas explícitos (`… Rules`, `Reglas …`) y ya no recoge todas las viñetas cuando no los hay. El test recorre las skills publicadas y falla si una *compact rule* sale de un antipatrón o de una lista de activación. El lint exige `Trigger:` a toda skill de conocimiento, con exención temporal de las que (b) elimina o fusiona. `accessibility`, `api-design` y `hexagonal-architecture` ganan una sección `## Rules` breve, porque antes inyectaban sus antipatrones.
  - **(b) entregado en v2.86.0:** se eliminan `agent-harness-construction`, `ai-first-engineering`, `agent-self-evaluation`, `token-budget-advisor`, `tdd-workflow`, `context7-mcp`, `backend-patterns`, `frontend-patterns`, `architecture-decision-records` y `caveman-help`. `caveman-commit` y `caveman-review` pasan a ser modos de `caveman`; `agent-introspection`, a la regla de recuperación del orquestador; `ai-regression-testing`, a `sdd-verify/references/ai-blind-spots.md`; `harness-audit`, a skill local del repositorio (`.agents/skills/`). El dominio de spec `token-budget-advisor` se conserva: describe el hook de `PreToolUse`, no la skill. El lint de `Trigger:` ya no tiene exenciones y el tope de *compact rules* baja de 500 a 450 tokens.
  - **(b2) entregado en v2.87.0:** `scripts/lib/skill-extras.js` define el paquete opcional (`issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day`, `caveman-compress`, `stack-webmcp`). El generador lo deja fuera salvo con `withExtras` (REQ-generator-021), y los 7 instaladores y `install-target` aceptan `--with-extras` (REQ-install-032). Reinstalar sin el flag las desinstala, porque la poda por manifiesto quita lo que la build ya no trae. Por target quedan 61 skills instaladas (62 en Claude) y el listado baja unos 0,95 KB. El instalador TUI (Go) no expone todavía el paquete.
  - **(c) entregado en v2.90.0:** una skill de stack por tecnología (REQ-skills-021). Las 11 sub-skills de Go, Kotlin, Python, React y Spring Boot (testing, rendimiento, seguridad, TDD, verificación, corrutinas, Ktor y Exposed) pasan a `references/` de su skill, que gana una regla condensada por sub-área con el nombre del fichero que hay que leer. React y Spring Boot no tenían sección de reglas y no inyectaban nada; ahora inyectan sus reglas. Un test exige capacidades únicas, 13 skills de stack y enlaces resolubles (había cuatro enlaces rotos en React). Quedan 50 skills instaladas por target (51 en Claude) y el listado baja unos 0,93 KB.
  - **(d) entregado en v2.91.0:** se retiran los agentes y las skills `review-risk`, `-reliability`, `-resilience` y `-readability`, junto con su modelo y la lista de solo lectura de Cursor, con una enmienda al [ADR-003](../adr/adr-20260903-003-dual-schema-lineage-migration.md) y al ADR-004. Ningún plan despacha ya una lente v1. Una ruta con `4r-review-gate` se bloquea (`legacy-review-retired`). Un linaje v1 sin estrenar devuelve `migrate-taxonomy-v2`; uno a medias devuelve `retire-v1-lineage`, y se termina para crear un sucesor v2 aprobado con recibo `taxonomy-v1-to-v2` (REQ-routing-011 y REQ-routing-012). Los hallazgos congelados y los estados terminales v1 se siguen leyendo durante una versión menor (E5.7). Quedan 46 skills instaladas por target (47 en Claude y Codex).

### E0.4 — `router-and-sdd-on-demand`

- **Alcance:**
  - Cada `setup:<target>` instala el router de `global-instructions/` como bloque con marcadores, sin pisar contenido del usuario y de forma reversible. En Codex, `~/.codex/AGENTS.md` recibe solo el router (hoy son 63 KB) y la instalación por repositorio cabe en el límite de `AGENTS.md`.
  - El router se reescribe: SDD solo cuando el usuario lo pide de forma explícita (`/sdd-*` o "hazme un SDD"). Hasta E1.6, el resto del trabajo se hace de forma directa.
  - El orquestador SDD y sus agentes de fase se cargan solo bajo demanda en los 7 targets.
- **Hecho cuando:** el informe de E0.0 da ≤ 4 KB *always-on* por target, y una sesión sin `/sdd-*` no carga nada del protocolo SDD.
- **Entrega:** PRs encadenados: (a) router e instalación, (b) rutas `_shared` del orquestador resolubles desde la instalación.
- **Avance:**
  - **(a) entregado en v2.88.0:** el router pasa a ser la regla global `rules/ospec-router.instructions.md` (REQ-generator-022): SDD solo con `/sdd-*` o una petición explícita, y el orquestador del host nombrado con un marcador que el generador resuelve. `global-instructions/` se retira. Claude y Codex sacan sus reglas globales a un fichero propio (`global-instructions/CLAUDE.md` y `AGENTS.md`); en Codex el orquestador pasa a la skill `sdd-orchestrator`, y sus comandos `$sdd-*` la cargan. `setup:claude` y `setup:codex` (global y por repositorio) escriben el router como bloque con marcadores sin tocar el texto del usuario; el `AGENTS.md` de 63 KB que la instalación anterior poseía entero se sustituye, y `--no-router` quita el bloque (REQ-install-033). La regla de atribución se compacta para que router y regla quepan en 4 KB. Resultado: *always-on* de 2,7–3,0 KB en los 7 targets ([target-capabilities §7](../target-capabilities.md#7-coste-de-contexto-por-target-e00)).
  - **(b) entregado en v2.89.0:** el generador apunta las referencias `_shared` del orquestador a la copia instalada (REQ-generator-023). En Claude usa `${CLAUDE_SKILL_DIR}/../_shared`, que Claude Code sustituye en el cuerpo de la skill. En los demás targets deja el marcador `__OSPEC_SHARED_DIR__`, y cada instalador lo cambia por el directorio donde deja `skills/_shared/` (REQ-install-034, `scripts/configure/shared-dir.js`): ruta absoluta en las instalaciones globales (Antigravity, una por raíz, y una raíz WSL con su ruta de Windows), `dist/vscode` en VS Code y ruta relativa al repositorio en las instalaciones por repo. `install:codex -- <repo>` instala ahora también `.agents/skills/_shared`. El marcador se restaura en `dist/` tras sincronizar, salvo en VS Code, que carga `dist/vscode` directamente: tras un `build:vscode` suelto hay que volver a ejecutar `setup:vscode`. Una prueba real con `claude -p --plugin-dir`, lanzada desde un repositorio vacío, leyó `skill-resolver.md` por esa ruta. El orquestador crece 175–490 B por las rutas más largas.

## Etapa 1 — IDD como flujo por defecto

**Resultado de la etapa:** un cambio sigue IDD en cualquier target sin que nadie lo pida: el CLI calcula las obligaciones, el modelo trabaja y el CLI decide cuándo está terminado. SDD queda como modo opcional.

### E1.1 — `idd-contract`

- **Alcance:** spec canónica de IDD con:
  - El documento vivo del change, con una plantilla mínima: intención y aceptación, plan, decisiones y la evidencia que rellena el CLI.
  - El `state.yaml` mínimo, que solo escribe el CLI.
  - El catálogo señal → obligación → evidencia y los tres gates.
  - La convivencia con el modo SDD en el mismo repositorio, con `mode` por proyecto y por change.
- **Hecho cuando:** seis cambios tipo (typo, bug, feature interna, API pública, migración y autenticación) tienen fixtures con sus obligaciones y gates esperados, y ningún requisito de SDD cambia.
- **Entregado en v2.92.0:** spec canónica [`idd`](../../openspec/specs/idd/spec.md) (REQ-idd-001 a REQ-idd-010). El modo se resuelve con el `mode` del change; si falta, con `workflow.mode` de `openspec/config.yaml`; y si tampoco está, es `sdd` hasta E1.6. Un cambio IDD vive en `idd/<id>/`, en la raíz del proyecto, aislado de `openspec/changes/`, y al cerrarse pasa a `idd/archive/<fecha>-<id>/`. Los contratos de comportamiento siguen en `openspec/specs/` (enmendado en v2.98.0: IDD no guarda nada en `openspec/`, y el modo del proyecto se lee de `mode` en `idd/config.yaml`). El `state.yaml` (`idd-state/v1`) solo lo escribe el CLI. El documento vivo `change.md` existe solo con la obligación `living-doc`, y su sección de evidencia es del CLI. El catálogo tiene 8 señales, cada una con una obligación y una evidencia; la de ADR queda inactiva hasta E3.1. Hay solo tres gates. Una obligación solo se retira con motivo y cuando ninguna señal activa la deriva. `scripts/lib/idd-contract.js` expone el catálogo, la resolución de modo, la derivación de obligaciones, la validación de estado y las reglas de retirada y cierre, con un test de paridad contra la spec. `scripts/fixtures/idd/` cubre typo, bug, feature interna con Strict TDD, API pública, migración aditiva y autenticación, más intención ambigua y migración destructiva. Ninguna spec de SDD cambia.

### E1.2 — `ospec-cli-core`

- **Alcance:**
  - `ospec status`, `ospec next` y `ospec record`, con salida `--json`.
  - `next` devuelve el cambio activo, las obligaciones pendientes, el siguiente paso, la decisión pendiente y las referencias de conocimiento.
  - `record` hace escrituras atómicas e idempotentes.
  - Se construye sobre `ospec-state`, `result-envelope`, `validate-phase` y la detección de ambigüedad de clarify (O3), que ya existen.
- **Hecho cuando:** repetir un `record` no duplica entradas, un `record` interrumpido no corrompe el estado y `next` es determinista para los fixtures de E1.1, incluidos los casos ambiguos.
- **Entregado en v2.93.0:** `scripts/ospec.js` expone `status`, `next` y `record` con `--json` (REQ-idd-011) y se distribuye en el runtime de los 7 targets. `record` acepta `intent`, `signal`, `gate` y `withdraw`, pero no evidencia: la evidencia la registrará el CLI al observar la ejecución que la prueba (E1.4), así que el modelo no puede afirmarla. Los reductores puros de `scripts/lib/idd-record.js` hacen que repetir un `record` no cambie nada y rechazan reescribir un hecho con otro contenido. `scripts/lib/idd-store.js` escribe `state.yaml` como JSON (YAML 1.2 válido, sin parser propio), bajo el lock de `ospec-state` y con la escritura atómica de `atomic-write`. Un `record` interrumpido deja legible el último estado confirmado, y el id del change se valida antes de tocar disco. `scripts/lib/idd-next.js` calcula `next` y `status` como funciones puras del estado. Cada fixture de E1.1 declara ahora su siguiente paso esperado, y el test lo reproduce sea cual sea el orden en que se registraron las señales. La intención ambigua (la señal O3 de clarify) entra como `record intent --ambiguous --request`: abre el gate, guarda la petición original y bloquea las señales hasta que el usuario responde (enmienda de REQ-idd-003). `result-envelope` y `validate-phase` no hicieron falta, porque son del modo SDD.

### E1.3 — `impact-signals`

- **Alcance:**
  - Calcula las señales con la declaración inicial y el diff.
  - Añade una sección `impact:` a `openspec/config.yaml` (en `idd/config.yaml` desde v2.98.0), con valores por defecto según el stack.
  - Reutiliza los suelos de riesgo de PP1/PP2 y la clasificación de K1.
  - Cada señal muestra su razón (por ejemplo, "contrato público: toca `src/api/**`").
- **Hecho cuando:** los fixtures cubren los suelos de riesgo actuales (autenticación, migración y API), un cambio de dos líneas en un contrato público recibe su obligación y un refactor mecánico grande no recibe ningún gate.
- **Entregado en v2.94.0:** `ospec signals --change <id>` deriva y registra las señales (REQ-idd-012). `always`, `strict-tdd`, `bug-fix` y `multi-unit-or-decision` salen de la intención, de `strict_tdd` y de lo que se declara (`--work-units`, `--decision`). Contrato público, datos persistentes y frontera de seguridad salen de las rutas: las previstas (`--path`) dan `source: declaration` y, con `--diff [--base <ref>]`, las del diff de git (con los ficheros sin seguimiento) dan `source: diff`. Cada señal da su razón, por ejemplo «public contract: touches src/api/orders.js (matches \*\*/api/\*\*)». Los patrones son una base común, más los de cada stack detectado por su manifiesto (`node`, `jvm`, `dotnet`, `python`, `go`), más la nueva sección `impact:` de `openspec/config.yaml`, que añade listas, fija el stack, desactiva los valores por defecto o excluye rutas; la documentación nunca deriva señales. El gate `irreversible-operation` se abre por una operación declarada (`--operation drop-column`) o por una sentencia destructiva añadida a un fichero de datos persistentes (DROP, TRUNCATE o DELETE sin WHERE, en SQL y en los ORM habituales). Las señales de ruta y `bug-fix` se corresponden uno a uno con los suelos de K1 (`public_api`, `data_migration`, `auth_security`, `localized_reproducible_bug`), y el resultado informa del suelo que dan. Los 8 fixtures de E1.1 se reproducen desde su declaración, y `scripts/fixtures/idd/signals/` añade el contrato de dos líneas en el diff, la migración que solo aparece en el diff, la columna borrada en el diff y la documentación de seguridad; el refactor mecánico de 240 ficheros no abre ningún gate. Registrar es idempotente y nunca quita una señal ya registrada; el recálculo en cada check queda para E1.4. Este repositorio declara su propia sección `impact:`. En v2.98.0, `strict_tdd` e `impact:` pasan a `idd/config.yaml` (REQ-idd-013).

### E1.4 — `ospec-check-and-close`

- **Alcance:**
  - `ospec check` ejecuta los checks declarados y registra su salida, lee la evidencia de TDD y de reproducción, y recalcula las señales con el diff.
  - Cuando una obligación lo pide, lanza un review independiente con el gate selectivo existente: 0, 1 o N lentes, hallazgos congelados y una corrección acotada.
  - Responde `listo`, `falta <obligación>` o `necesita tu decisión`.
  - `ospec close` archiva con el archive transaccional (O6A).
- **Hecho cuando:**
  - No se puede cerrar con una obligación sin evidencia.
  - La afirmación del modelo "los tests pasan", sin ejecución registrada, no cierra nada.
  - Un cambio solo de documentación cierra sin review.
  - Un diff que empieza a tocar una migración añade su obligación.
- **Directriz (2026-10-05):** el control y los artefactos de IDD no viven en `openspec/`, que queda solo para el modo SDD. Todo IDD está bajo `idd/`: `config.yaml`, `<id>/` y `archive/`.
- **Entrega:** PRs encadenados: (0) configuración de IDD en `idd/config.yaml`; (a) `ospec check` y `ospec run`: checks declarados, recálculo de señales con el diff, evidencia `check-run` y pares rojo → verde para la reproducción y TDD; (b) review de confianza con el linaje acotado y evidencia de contrato y de migración, partido en (b1) contrato y migración y (b2) review; (c) `ospec close` con un archive transaccional propio de IDD (`idd-close.js`, que reutiliza de O6A el inventario con huellas y el renombrado con *fallback*; `archive-transaction.js` sigue siendo del modo SDD); (d) distribuir los scripts que citan las skills de SDD y no llegan al runtime, con un test que lo exija.
- **(0) entregado en v2.98.0:** `scripts/lib/idd-config.js` lee `idd/config.yaml` (REQ-idd-013), con solo tres claves de primer nivel: `mode` (el modo del proyecto de REQ-idd-001), `strict_tdd` e `impact`. Una clave desconocida o repetida, o un valor fuera de su dominio, se rechazan con `config-invalid`. IDD ya no lee `openspec/config.yaml`: `strict_tdd: true` o una sección `impact:` ahí no configuran IDD. REQ-idd-002 prohíbe que IDD guarde configuración, estado o artefactos en `openspec/`. Este repositorio mueve su sección `impact:` a `idd/config.yaml`, y `k1-scope-guard` pierde la normalización que la toleraba en `openspec/config.yaml`.
- **(a) entregado en v2.99.0:** `ospec check` y `ospec run` (REQ-idd-014). Al abrir un cambio, el CLI guarda como `base` el commit de partida, y los diffs de `check` y de `signals --diff` se calculan contra él. `check` recalcula las señales con el diff y ejecuta en orden los `checks:` de `idd/config.yaml` (`nombre: comando`). Registra cada ejecución en `runs` con su código de salida, la huella de su salida y la del árbol de trabajo (`HEAD`, el diff binario y los ficheros sin seguimiento, nunca `idd/`). Responde `missing` con el motivo de cada obligación pendiente, `needs-decision` o `ready`. `checks-pass` solo queda satisfecha si todos los checks pasaron en el árbol actual: si el árbol cambia, el siguiente `check` registra evidencia nueva o devuelve la obligación a pendiente. `ospec run --obligation repro-test|tdd-red-green --command <test> [--unit <n>]` ejecuta el test y registra la ejecución. La evidencia del par se registra cuando el mismo comando falla y después pasa en un árbol distinto. `validateState` exige que la evidencia de ejecución nombre las ejecuciones que la prueban. `next` indica el comando que registra cada una de esas evidencias. Los `state.yaml` anteriores, sin `base` ni `runs`, siguen siendo válidos. Este repositorio declara `checks: test: node scripts/check.js`.
- **(b1) entregado en v2.100.0:** evidencia de contrato y de migración (REQ-idd-015). `scripts/lib/idd-contracts.js` reconoce los documentos de contrato y sus tests: una base para cualquier proyecto (OpenAPI, Swagger, AsyncAPI, protobuf, GraphQL, JSON Schema y `docs/api/**`; `*.test.*`, `*.spec.*` y directorios de test), los valores por defecto de cada stack y la sección `contracts:` de `idd/config.yaml` (`documents`, `tests`, `defaults`). En cada `check`, `contract-spec-and-test` se satisface si el diff toca un documento de contrato y un test y ese mismo `check` registró la evidencia `check-run`; si no, vuelve a pendiente con el motivo. `ospec run --obligation migration-compat-and-test --command <test> --plan <compatibilidad o rollback>` registra una ejecución `migration-test`: si pasa, la evidencia nombra la ejecución, el árbol y el plan, y en cada `check` vuelve a pendiente si el árbol cambió. Este repositorio declara `openspec/specs/**` como sus documentos de contrato.
- **(b2) entregado en v2.101.0:** review de confianza con el linaje acotado (REQ-idd-016, `scripts/lib/idd-review.js` sobre `review-lineage.js`, esquema v2 y solo la lente `trust`). `ospec review start` congela el candidato a partir de una instantánea del árbol de trabajo (un objeto *tree* de git, escrito con un índice temporal y sin `idd/`): las rutas que cambia respecto a la base, la huella de su contenido y las líneas cambiadas. Devuelve la petición para el revisor independiente `review-trust`. `review record --result <json>` congela los hallazgos; sin `BLOCKER` ni `CRITICAL`, registra la evidencia `frozen-review`. Con un bloqueante se permite una sola corrección acotada: `review correct` la registra dentro de las rutas congeladas y del presupuesto de líneas, y `review validate` aplica el veredicto de `review-correction` a los IDs congelados. Si la validación falla, el linaje termina. En cada `check`, la evidencia vuelve a pendiente si cambian las rutas revisadas o aparece otra ruta de frontera de seguridad. **Decisión del usuario:** el review sucesor no pide aprobación, pero exige que el candidato haya cambiado, y un cambio admite como mucho 3 reviews. `createSuccessor` no se usa porque exige el ledger de aprobaciones de SDD.
- **(c) entregado en v2.102.0:** `ospec close` (REQ-idd-017, `scripts/lib/idd-close.js`). Cierra solo si la evidencia de `checks-pass` es del árbol actual; si no, `evidence-stale`, porque el último `check` liquidó en ese árbol todo lo que depende de él. Bajo un lock que vive fuera del directorio del cambio, liquida `living-doc`: `change.md` debe conservar las cuatro secciones, con `Plan` y `Decisions` escritos, y entonces se registra `living-doc-current`. Mientras el documento está al día, `check` no lo cuenta como pendiente. Después rechaza con `close-refused` si queda algo pendiente o un gate abierto, y registra `status: closed` y `closed_at`, que sirven de marca de reanudación. Por último reescribe la sección de evidencia de `change.md` y mueve el cambio a `idd/archive/<fecha>-<id>/`, comparando la huella de inventario de O6A (`computeInventory`, `fingerprintInventory`) antes y después. Si el renombrado falla, copia a un directorio de staging y compara antes de sustituir. Repetir `close` termina un movimiento interrumpido, rechaza un destino distinto (`archive-conflict`) e informa `already_complete`. `archive-transaction.js` llega así al runtime, aunque su transacción sigue siendo del modo SDD. Se cumplen los cuatro criterios de «hecho cuando»: no se cierra sin evidencia, la afirmación del modelo no cierra nada, un cambio de documentación cierra sin review y un diff con migración añade su obligación.
- **(d) entregado en v2.103.0:** `RUNTIME_ENTRY_SCRIPTS` incluye los cinco scripts que citan las skills y los agentes de SDD y no llegaban a un proyecto consumidor: `archive-transaction-run.js`, `apply-resume.js`, `lifecycle-hooks.js`, `quality-gates.js` y `verify-lineage.js`, con sus dependencias. El runtime pasa de 82 a 89 ficheros, sin dependencias colgando. Un test recorre skills, agentes, reglas, comandos y hooks, y exige que todo script citado que exista en el repositorio y no sea un test se distribuya. El inventario de E1.5 ya los había señalado; `archive-transaction.js` llegó con `ospec close`, y `scripts/lib/cache.js`, citado en un bloque de ejemplo, no existe y no cuenta. **E1.4 queda cerrado.**

### E1.5 — `kernel-wiring-inventory`

- **Problema:** de unas 50 k líneas de `scripts/lib`, solo unas 9 k son alcanzables desde los hooks y los comandos que se ejecutan en un proyecto consumidor.
- **Alcance:**
  - Inventario de cada módulo no cableado (Execution Graph, Authority Store, Assurance Graph, verifier independiente, Repair shadow, K12, attestation, lifecycle-model, worker-*). Para cada uno se decide si se **cablea** (indicando qué ítem lo consume, empezando por E1.4), se **congela** (se mantiene sin inversión) o se **retira** (se borra junto con sus tests).
  - También entran los tests y checkers que leen la [arquitectura archivada](archive/2026-10-03-arquitectura/harness-evolution.md): `k1-maturity`, `k21-maturity-docs`, `k2a-maturity-docs`, `k3-readiness-reconciliation` y `roadmap-reconciliation`.
- **Hecho cuando:** ningún módulo queda sin ítem dueño o sin decisión explícita.
- **Inventario y decisión (2026-10-05):** [análisis de cableado](../analysis/2026-10-05-inventario-cableado-kernel.md). De las 51,6 k líneas de producción de `scripts/lib`, se distribuyen 19,1 k (no 9 k): Execution Graph, Assurance Graph y parte del verifier llegan al runtime por el binding K7 del review, que E1.4 reutiliza. Quedan 108 ficheros (28,6 k líneas) sin cablear. Decisión: se **retiran** 64 (19,7 k líneas: lifecycle K2, Authority Store y permits K2.1, conformance host K2a, budgets K5, repair shadow K4b, workers K6a salvo `worker-workspace`, challenges K6c sin cablear, attestation K8, pilot y campaign executor de K12, y el binding de identidad de operación); se **congelan** 19 con dueño (verifier K6b → E1.4, delta K6d → E3.1, `quality-review-kpis` → E4.1, `k1-compat`, `worker-workspace`, los satélites de `verify-lineage` y tres checkers K1); se **cablean** 6 de K12 en E4.1, y 19 son *tooling* de build. También se retiran los 5 tests y checkers que leían la arquitectura archivada. Hallazgo para E1.4: las skills citan 8 scripts que no se distribuyen (`archive-transaction-run.js`, `verify-lineage.js`, `apply-resume.js`, `quality-gates.js` y `lifecycle-hooks.js`, con sus dependencias), y `ospec close` necesitará `archive-transaction.js` en el runtime.
- **Entrega:** PRs encadenados: (a) checkers de la arquitectura archivada, challenges K6c, attestation K8 y binding de identidad de operación; (b) K12; (c) el bloque acoplado K2, K2.1, K2a, K5, K4b y K6a, con sus specs, checkers y entradas de `k1-scope-guard`.
- **(a) entregado en v2.95.0:** se retiran `k1-maturity` (y REQ-contract-lint-011), `k21-maturity-docs`, `k2a-maturity-docs`, `k3-readiness-reconciliation` y `roadmap-reconciliation`; planner, runner, mutator, budget, diff-scope e índice de K6c (REQ-adversarial-challenges-002 a 004 y REQ-harness-authority-canon-012); el código de K8 y su dominio de spec `evaluation-attestation`, y `operation-identity-binding`. El planner pasa a `test-support/k6c-challenge-fixtures.js`, porque el verifier y el Assurance Graph distribuidos siguen leyendo planes y resultados de challenge en sus tests.
- **(b) entregado en v2.96.0:** se retiran el executor determinista del piloto (`k12/pilot-executor.js`), el puente de campaña (`k12/campaign-executor.js`) y el CLI `scripts/k12-campaign.js`, que arrastraban casi todo el kernel. Las últimas ejecuciones del piloto y de las dos calibraciones quedan como fixtures en `scripts/evals/__fixtures__/k12/snapshots/`, y los tests de `pilot-checkpoint` y `worker-record` juzgan el checkpoint en vivo sobre ellas. `worker-record`, `runner`, `run-manifest`, `cohort`, el oracle y el checkpoint quedan para E4.1.
- **(c) entregado en v2.97.0:** se retiran 45 módulos (15,5 k líneas) y 46 tests: lifecycle K2 (`lifecycle-model`, `lifecycle-kernel/*` salvo `k1-compat` y el reducer de fases, `minimal-kernel-harness`, `next-transition`, `transition-parity`, `kernel-aliases`), Authority Store y permits K2.1, conformance host, host adapters y capability proof K2a, budgets y recovery K5, repair shadow K4b, el executor y el sandbox de workers K6a y `runner-receipt-store`. Se borran 13 dominios de spec que solo describían ese código y se recortan tres: `lifecycle-kernel-runtime` conserva el reducer de fases (REQ-lifecycle-kernel-028 a 030), `harness-authority-canon` los principios de autoridad y las superficies de evidencia que siguen distribuidas, y `worker-isolation` `worker-workspace` y `allowed-paths-validator`. `k1-scope-guard` pierde 41 entradas y 13 aserciones sobre rutas que ya no existen. **Desviación de la propuesta:** los checkers k4a, k5 y k6a se mantienen, porque validan fixtures de `schemas/kernel`, que se sigue distribuyendo (Execution Graph y work-order los usa el binding K7); se retirarán con los esquemas si un ítem futuro los poda. Con E1.5 cerrado, `scripts/lib` baja de 51,6 k a 33,9 k líneas de producción (con los módulos de IDD ya añadidos).

### E1.6 — `idd-default-entry`

- **Alcance:**
  - Protocolo IDD para los 7 targets: ≤ 12 KB, cargado bajo demanda donde el host lo permita. El router lo convierte en el flujo por defecto.
  - SDD se activa con `/sdd-*` o con `mode: sdd` en `idd/config.yaml`. Los changes SDD en curso terminan en SDD.
  - Las skills y los agentes de fase SDD pasan al paquete opcional.
  - `branch-pr`, `chained-pr` y `work-unit-commits` se cablean por nombre en el protocolo IDD.
  - El README y la documentación de producto presentan IDD como flujo por defecto y SDD como modo.
- **Gate:** el checkpoint de E4.1, que compara IDD con el modo SDD. IDD no puede dejar escapar más defectos y debe gastar menos tokens. Si no lo cumple, `revise` antes de cambiar el default.
- **Hecho cuando:** una instalación limpia en cada target crea y cierra un cambio con documento vivo sin cargar nada de SDD, y un proyecto con `mode: sdd` funciona igual que hoy.
- **Entrega:** PRs encadenados: (a) protocolo IDD y entrada por el router con `mode: idd`, sin cambiar el default; (b) brazo `idd` del banco; (c) las seis corridas IDD, el checkpoint contra `sdd-baseline-3` y el informe; (d) solo si el checkpoint da `continue`, IDD pasa a ser el default, las fases SDD van al paquete opcional y se actualizan el README y la documentación de producto.
- **Comparabilidad (decisión del usuario, 2026-10-07):** activar el brazo `idd` cambia `arms.js`, que entra en `harness_digest`, y el checkpoint daría `not-comparable` frente a `sdd-baseline-3`. En vez de repetir la línea base (unos 66 M tokens), `margins.json` declarará el par de huellas y los ficheros que pueden cambiar (`arms.js` y `checkpoint.js`, que es código de juicio y no se ejecuta en las corridas). Un test reconstruirá la huella de la línea base con las copias de v2.107.0 guardadas en `__fixtures__` y comprobará que el brazo `sdd` se comporta igual. El checkpoint aceptará solo el par declarado, y el informe lo hará constar.
- **(a) entregado en v2.108.0:** la skill `idd` (`skills/idd/SKILL.md`, 4,5 KB) es el protocolo en los 7 targets (REQ-generator-024). Sigue `ospec next` y su `next_step.how`, registra evidencia solo con `ospec run`, `check` y `review`, se detiene solo en los tres gates y nombra `work-unit-commits`, `branch-pr` y `chained-pr` para la entrega, que decide el usuario. Llama al CLI instalado: en Claude, con `${CLAUDE_SKILL_DIR}/../../scripts/ospec.js`; en el resto, con el marcador `__OSPEC_RUNTIME_DIR__`, que cada instalador sustituye por el directorio de su runtime (REQ-install-035). El router manda los cambios de código a IDD cuando `idd/config.yaml` dice `mode: idd`; sin ese modo, el comportamiento no cambia. *Always-on* sube unos 0,3 KB (2,9–3,3 KB) y el listado de skills, 0,2 KB. Dos pruebas reales con Claude Code (Sonnet 5.5, unos $0,13 cada una), una con `/ospec-workflow:idd` y otra con el router, arreglan un bug de juguete: test de reproducción en rojo y en verde, `ospec check` y `ospec close` con archivo. Hallazgos para (b): el banco ejecuta Claude con un `CLAUDE_CONFIG_DIR` aislado, así que el router no llega a las corridas y el brazo `idd` tendrá que entrar de forma explícita, como hace SDD con `/ospec-workflow:sdd-new`. `install:codex -- <repo>` no instala runtime ni protocolo. El hook de memoria de sesión no conoce los cambios IDD.
- **(b) entregado en v2.109.0:** el brazo `idd` del banco pide al agente, en el setup no medido, que escriba `idd/config.yaml` con `mode: idd` y el check `npm test`, el mismo comando que `sdd-init` registró para el brazo `sdd`. El setup termina cuando ese fichero se lee en modo IDD. El cambio entra con `/ospec-workflow:idd <brief>` y termina cuando `ospec close` deja un cambio en `idd/archive/` (REQ-bench-006). `driver.js` no cambia. Los márgenes pasan a `bench-margins-4`, con los umbrales de `bench-margins-3` y una `harness_exception`: el checkpoint acepta solo el par `42261bd0…` (`sdd-baseline-3`) → huella actual, en esa dirección, con `arms.js` y `checkpoint.js` como únicos ficheros cambiados, y lo imprime (REQ-bench-005). `harness-exception.test.js` lo verifica: la huella actual es la declarada; restaurar los dos ficheros desde `__fixtures__/harness-baseline/` reconstruye la de la línea base; y el brazo `sdd` se comporta igual. El plugin que construye el banco lleva la skill `idd` y un `scripts/ospec.js` operativo.
- **(c) entregado en v2.109.1:** `idd-1`, seis corridas IDD con una repetición, y su [informe](../analysis/2026-10-07-bench-idd-1.md). Seis de seis completas en 10 minutos, con 1,74 M tokens ($1,08), el 2,6 % de `sdd-baseline-3`; ninguna lanza subagentes. Pero 37/43 checks: escapan 6 defectos (3 en brownfield, 2 en public-library y 1 en bugfix), y el checkpoint da `revise` por escapados y por regresiones. Causas: (1) el agente nunca pregunta, porque la skill solo para en tres gates y considera ambigua una petición solo si no se puede enunciar una aceptación; decide él las reglas de negocio y lo avisa al final; (2) las señales de impacto se calculan en los seis cambios, pero solo derivan `always` (y `bug-fix` declarado), porque sus patrones buscan convenciones de directorio y no reconocen la superficie de una librería publicada ni el control de roles en código de dominio. Decisión del usuario: cuarto gate «hechos abiertos» y señales sin configuración; después, `idd-2`.
- **Revisión de IDD entregada en v2.110.0:** `ospec record intent` exige declarar los hechos abiertos, con una `--open-fact` por pregunta o con `--no-open-facts --basis`. Los hechos abiertos abren el gate `open-facts`: `next` lo pide antes de cualquier obligación y con todas las preguntas juntas, y solo lo resuelve la respuesta del usuario (REQ-idd-018). REQ-idd-008 pasa a cuatro gates. `public-contract` se deriva también de los ficheros que publica un `package.json` no privado (`main`, `types`, `typings`, `bin` y `exports`), con el motivo «published by package.json» (REQ-idd-012). El código heredado sin tests queda como follow-up hasta que haya evidencia de que hace falta. Un smoke real en `brownfield` con el banco pasa de 3 escapados a 0: el agente hace cinco preguntas en un solo lote antes de editar, una de ellas decisiva, y gasta 467 k tokens. La huella del banco no cambia.
- **`idd-2` entregado en v2.111.0, checkpoint `continue`:** [informe](../analysis/2026-10-07-bench-idd-2.md). Seis de seis completas, 43/43 checks, 0 escapados y 3,06 M tokens ($2,07), el 4,7 % de `sdd-baseline-3`, con un mensaje de preguntas por escenario (entre 3 y 7 preguntas) y 24 de 25 hechos obtenidos del usuario (SDD obtuvo 11). Calidad, con `scripts/evals/quality/` fuera del harness: IDD entrega un 32 % menos de código y un 69 % menos de tests, con un mutation score medio equivalente (83,1 % frente al 81,8 %); la revisión a ciegas por pares, sin sesgo de posición, prefiere IDD en 5 de 6 escenarios (alcance 4,08 frente a 2,42, legibilidad y diseño) y SDD en tests (4,17 frente a 3,33) y en `saas-small`. Hallazgo: una entrega IDD dejó `README.md` en ISO-8859-1 al editarlo con Python sin `encoding`. Lo siguiente es (d).
- **(d) en tres PRs (decisión del usuario, 2026-10-08):** (d1) IDD por defecto; (d2) las fases SDD (skills `sdd-*`, agentes `sdd-*` con el orquestador y comandos `/sdd-*`) pasan a un paquete propio, `--with-sdd`, separado de `--with-extras`; los agentes `review-*` se quedan, porque IDD los usa; (d3) README y documentación de producto. Desde (d1), cada ítem se hace con IDD sobre este repositorio.
- **(d1) entregado en v2.112.0:** IDD es el modo por defecto. `resolveMode` da `idd` sin modo declarado, aunque el proyecto tenga `openspec/` (REQ-idd-001). El router manda a IDD los cambios de código que no son una petición de SDD; las preguntas y el trabajo de solo lectura siguen directos, y un cambio se hace directo solo si el usuario lo pide expresamente sin IDD. `mode: sdd` en `idd/config.yaml` apaga IDD y deja el comportamiento anterior: trabajo directo y SDD solo con `/sdd-*` o petición explícita (REQ-generator-022 y REQ-generator-024). *Always-on* sube 117–140 B (3,0–3,4 KB) y el listado, 13 B. Es el primer ítem hecho con IDD en este repositorio: cambio `idd-default-mode`, con tres hechos abiertos respondidos por el usuario, `ospec check` y archivo en `idd/archive/`.
- **(d2) entregado en v2.113.0:** el paquete SDD (skills, agentes, comandos y reglas `sdd-*`, con el orquestador) sale de la build por defecto y se instala con `--with-sdd` (REQ-generator-025). Los 7 instaladores e `install-target` aceptan `--with-sdd` y `--no-sdd`, y sin flag conservan SDD si la instalación anterior lo traía, leído del manifiesto de propiedad o del directorio de agentes instalado (REQ-install-036, decisión del usuario). El TUI ofrece los paquetes SDD y extras en la revisión (REQ-install-021 y REQ-install-022). El banco construye siempre con `--with-sdd`, y `bench-margins-5` acepta frente a `sdd-baseline-3` la huella de `idd-1`/`idd-2` y la actual, con `hosts/claude.js` exceptuado; el checkpoint de `idd-2` sigue dando `continue` (REQ-bench-005). Por defecto, el orquestador pasa de 44–61 KB a 0, las skills instaladas de 47–48 a 31, los agentes de 22–23 a 6 y el listado de Codex de 6,4 a 4,2 KB; *always-on* sube 64 B. Hallazgos: los validadores de Cursor, Antigravity, Copilot y OpenCode exigían un directorio de comandos que una build sin SDD no tiene, y los revisores `review-*` citaban `skills/sdd-verify/SKILL.md` desde un módulo compartido. Hecho con IDD (cambio `sdd-optional-package`).
- **(d3) entregado en v2.114.0, E1.6 hecho:** el README (inglés y español), las guías de instalación, `docs/README.md`, `docs/en/README.md` y la web (`openwiki/` y `web-doc/astro.config.mjs`) presentan IDD como flujo por defecto, con señales, obligaciones, gates, `idd/config.yaml` y `mode: sdd`, y SDD como modo opcional con `--with-sdd`/`--no-sdd`. Las páginas K1–K12 de la web quedan marcadas como históricas. El lema pasa a IDD en `package.json`, `.plugin.json` y `.claude-plugin/plugin.json`, y el marketplace de Claude copia la descripción del manifiesto en vez de tener la suya (REQ-install-037). «Hecho cuando», decisión del usuario: prueba real solo en Claude Code. Con la build por defecto (`claude-marketplace.js` sin `--with-sdd`, `claude -p --plugin-dir`, Sonnet 5.5, $0,30, 79 s), la sesión carga 0 skills, agentes o comandos SDD; `/ospec-workflow:idd` con dos unidades y una decisión de diseño activa `multi-unit-or-decision`, el agente mantiene `change.md`, `ospec check` y `ospec close` archivan el cambio. En los otros seis targets, los tests de build comprueban que la build por defecto no trae nada `sdd-*`. Que `mode: sdd` siga funcionando igual lo cubren los tests de (d1). Hallazgo: el marketplace publicado en `release` se construye sin `--with-sdd`, así que quien instala desde él no tiene forma de activar SDD; queda documentado y como follow-up. Hecho con IDD (cambio `idd-default-docs`).

### E1.7 — `ospec-doctor`

- **Alcance:** diagnóstico de solo lectura por target: raíz del plugin, hooks, router instalado, modo activo, Engram, desfase entre `dist/` e instalación y presupuestos de E0.0. Incluye recuperación guiada de un cambio interrumpido.
- **Hecho cuando:** cada fallo conocido de instalación y de la auditoría aparece con causa y acción.
- **Decisiones del usuario (2026-10-08):** PRs encadenados, (a) núcleo, proyecto y Claude Code y (b) los otros seis targets; subcomando `ospec doctor` del CLI distribuido, con `--json` y `--target`, que sale con 1 solo si hay un error; recuperación guiada de cambios IDD y SDD, de solo lectura; y las asimetrías IDD/openspec (el pre-commit lee Strict TDD solo de `openspec/config.yaml` y los hooks crean `.ospec/`) se reportan como aviso, sin cambiar los hooks.
- **(a) entregado en v2.115.0:** `ospec doctor` (REQ-idd-019, `scripts/lib/ospec-doctor.js`) no escribe nada: lee `state.yaml` sin pasar por el almacén, que recupera escrituras interrumpidas, y solo lanza `git check-ignore` y las sondas de Engram. Cada comprobación da `ok`, `info`, `warn` o `error`, y los avisos y errores llevan causa y acción. Desde el checkout compara `dist/` y la instalación con la versión del checkout y mira los git hooks del repositorio. En el proyecto: `idd/config.yaml`, el modo, el paquete SDD (`error` con `mode: sdd` sin él), cada cambio IDD con el comando que lo reanuda (cierre interrumpido, `.bak` huérfano, estado ilegible) y cada cambio SDD con su `/sdd-continue`, las dos asimetrías y las guardas `DISABLE_*` activas. En Claude Code: instalaciones rotas o duplicadas, hooks y binario nativo, bloque del router ausente, desfasado o duplicado fuera del bloque, presupuesto *always-on* de 4 KB y Engram. La detección de Engram pasa de `scripts/configure/engram-setup.js` a `scripts/lib/engram-detect.js`, con una enmienda acotada del ADR `adr-20261002-003` y de REQ-session-memory-002 aprobada por el usuario: detecta presencia, nunca lee memorias ni da `error`. En la máquina del autor detectó la instalación y `dist/` en 2.114.1 frente al checkout en 2.114.2, y la sección SDD duplicada en `~/.claude/CLAUDE.md`. En Windows, `claude` suele ser un shim `.cmd` de npm que no se lanza sin shell, y el doctor usa la misma búsqueda que `setup:claude`. Hecho con IDD (`idd/archive/2026-10-08-ospec-doctor/`).

- **(b) entregado en v2.116.0, E1.7 hecho:** `ospec doctor` cubre los 7 targets (REQ-idd-019). Codex, Cursor, Antigravity, OpenCode y GitHub Copilot CLI se detectan por el `.ospec-workflow-install.json` de su instalador global (Codex con `CODEX_HOME`), y VS Code por las entradas `ospec-workflow` de `chat.pluginLocations` en VS Code y VS Code Insiders, como lista o como mapa `{ ruta: true }`. Por host: `install` (`error` con un manifiesto ilegible o sin versión o con `0.0.0`), `runtime` (`error` sin `scripts/ospec.js`), `markers` (`error` si una skill o un agente instalado conserva `__OSPEC_RUNTIME_DIR__`, `__OSPEC_SHARED_DIR__` o `{{ospec-cli}}`), `router` (`warn` sin router, con la copia del orquestador anterior a E0.4 en el `AGENTS.md` de Codex o sin `instructions/*.md` en `opencode.json`), `budget`, `hooks` y Engram; en VS Code, `plugin-locations` (`error` si una entrada carga el checkout fuente o una ruta que no existe, `warn` con varias builds) y `agent-files`. `install-drift` compara cada host con el checkout, `sdd-package` nombra todos los hosts sin SDD y `codex-repo` avisa de una instalación de Codex en el repositorio sin protocolo IDD. Engram se sondea en cada host con una sola ejecución de `engram version` y `engram doctor`. Decisiones del usuario: Engram en cada target detectado; marcadores sin sustituir, checkout fuente y ruta inexistente son `error`, varias entradas son `warn`; y entran en (b) la instalación de Codex en el repositorio, la corrección de las guías (la «Opción A» de VS Code y la instalación desde una URL Git, rotas desde E0.4 y E1.6, se retiran del README y de `docs/plugin-installation`) y la fuga de un test a `~/.copilot`. En la máquina del autor detectó Cursor (2.70.0), OpenCode (2.58.0) y Antigravity (2.91.0) sin runtime, y un manifiesto de Copilot `0.0.0` con tres ficheros del 2026-08-14: lo escribió la versión en desarrollo de `tests/integration/installation-convergence.test.js` nueve minutos antes del commit de #106; la versión commiteada ya usa `--dest`, y la suite completa no toca los manifiestos reales. Hecho con IDD (`idd/archive/2026-10-08-ospec-doctor-targets/`).

### E1.8 — `sdd-new-intent-argument`

- **Origen:** hallazgo de la línea base `sdd-baseline-3` ([informe](../analysis/2026-10-07-bench-linea-base-sdd-3.md#4-hallazgos)). En Claude, el comando `sdd-new` generado declara dos argumentos posicionales (`arguments: changeName intent`), así que `/ospec-workflow:sdd-new Quiero poder …` llega con `Quiero` como nombre del cambio y `poder` como intención. El agente lo detectó y recuperó la petición completa en `cli-local` y `public-library`, sin defectos escapados, pero un usuario que escriba la intención sin nombre choca con lo mismo.
- **Garantía que protege:** que un proyecto con `mode: sdd` funcione igual que hoy (E1.6) sin depender de que el agente repare la entrada.
- **Alcance:** `sdd-new` recibe la intención completa aunque no se dé un nombre de cambio, en los 7 targets, y el nombre se deriva de la intención cuando falta. Test de generación que cubre los dos casos (con y sin nombre).
- **Cuándo:** después de E1.6, por decisión del usuario (2026-10-07). No cambia la comparabilidad del banco: el checkpoint no compara la build del plugin.
- **Hecho cuando:** `/sdd-new <petición>` sin nombre llega entera al orquestador en todos los targets, y `/sdd-new <nombre> <petición>` sigue funcionando.
- **Entregado en v2.114.2:** un comando con una sola entrada `${input:x}` recibe la cadena completa (`$ARGUMENTS`) en Claude, OpenCode y Codex, y Claude ya no declara `arguments`; varias entradas siguen posicionales (REQ-generator-026). `sdd-new` y `sdd-lite` piden una sola entrada, `${input:request}`: el primer token es el nombre solo si es kebab-case con guion; si no, el orquestador lo deriva de la petición. Prueba real en Claude Code (`claude -p --plugin-dir`, Sonnet): `/sdd-new Quiero poder exportar…` llega entera ($0,27) y `/sdd-new export-csv Quiero poder exportar…` usa `export-csv` como nombre y el resto como intención ($0,28). Hallazgo: la primera prueba cargó el orquestador `ospec-workflow:sdd-orchestrator` de la instalación global, desfasada, en vez del de `--plugin-dir`; queda como caso para E1.7. Hecho con IDD (`idd/archive/2026-10-08-sdd-new-intent-argument/`).

### E1.9 — `install-cli-ux`

- **Origen:** `npm run setup:vscode` falla en Windows con `filesystem mutation failed for unknown path after 4 attempts (EPERM)` cuando VS Code tiene cargado `dist/vscode`: la publicación renombra el directorio entero y los reintentos de `scripts/configure/cli.js` no pasan la operación ni la ruta. Además, cada instalador escribe su propia salida, y las fases largas (build, validación, copia y Engram) pasan sin señal de progreso.
- **Garantía que protege:** que ospec se instale igual en los 7 targets (resultado de la Etapa 0) y que un fallo de instalación diga qué falló y cómo arreglarlo, como exige E1.7 al doctor.
- **Alcance:** publicar en su sitio el árbol que un host carga en vivo (`dist/vscode`), en vez de renombrarlo; errores con operación, ruta y acción («cierra VS Code y reintenta»); y una salida común en los 7 instaladores, con fases, indicador de progreso en terminal interactiva y resumen final, sin cambiar lo que se instala.
- **Cuándo:** después de E1.7, por decisión del usuario (2026-10-08).
- **Hecho cuando:** `setup:vscode` con VS Code abierto termina o falla con un mensaje accionable, y los 7 instaladores muestran el mismo formato de progreso y resumen.
- **Entregado en v2.117.0, E1.9 hecho:** REQ-install-038. `scripts/configure/install-output.js` da a los 7 instaladores y al paso Engram una salida común en español: cabecera, una línea por fase `✓ [n/N] fase (s)` que en terminal interactiva se reescribe en su sitio, y resumen final (destino, ficheros, paquetes, siguiente paso y tiempo) o `✗ Instalación fallida`. El detalle (validadores, binario de hooks, CLI `claude`) sale solo con `--verbose`. La publicación de `scripts/configure/cli.js` sigue siendo un renombrado atómico; solo para `dist/vscode`, si el renombrado choca con un bloqueo (`EPERM`, `EACCES`, `EBUSY`), escribe en su sitio el árbol ya validado y lo vuelve a validar. Los errores de sistema de ficheros nombran operación, ruta y el host que hay que cerrar. Decisiones del usuario: renombrado atómico con fallback en sitio, fase con ✓ y duración sin spinner (los instaladores son síncronos), salida en español, y recuentos por defecto con `--verbose`; `configure --target` e `install-target` conservan su salida. Verificado en real con un proceso bloqueando `dist/vscode`. Hecho con IDD (`idd/archive/2026-10-08-install-cli-ux/`).

### E1.10 — `vscode-dry-run`

- **Origen:** tras E1.9, `setup:vscode --dry-run` seguía construyendo en `dist/vscode` y salía antes de sustituir `__OSPEC_SHARED_DIR__` y `__OSPEC_RUNTIME_DIR__`. Como VS Code carga ese árbol en vivo, una simulación dejaba el plugin instalado roto. Una instalación real que fallara después de la build (copia del binario de hooks, sustitución de marcadores) lo dejaba igual.
- **Garantía que protege:** que una simulación no cambie nada instalado y que el árbol que carga un host en vivo nunca quede a medio preparar.
- **Alcance:** el dry-run de `setup:vscode` construye y valida en un directorio temporal; la sustitución de marcadores y la copia del binario pasan al árbol de staging ya validado, antes de publicarlo (paso `prepareTree` de `runConfigure`). Decisiones del usuario (gate de hechos abiertos): build en temporal, no un dry-run sin build; e incluir el caso de la instalación real fallida.
- **Cuándo:** después de E1.9 y antes del checkpoint de cierre de la Etapa 1, por decisión del usuario (2026-10-08).
- **Hecho cuando:** tras `setup:vscode --dry-run`, `dist/vscode` queda igual byte a byte (o ausente), y una instalación que falla al preparar la build deja la instalación anterior intacta.
- **Entregado en v2.117.1, E1.10 hecho:** REQ-install-039. `runConfigure` acepta `prepareTree(dir)`, que corre sobre el staging validado antes de publicarlo y sobre el destino tras una publicación en sitio (REQ-install-038); si falla, el destino queda como estaba y no quedan staging, copia de seguridad ni cerrojo. `setup:vscode` lo usa para copiar el binario de hooks y sustituir los marcadores con las rutas de `dist/vscode`, y la fase «Preparar el plugin» desaparece (queda dentro de «Generar y validar»). Con `--dry-run` construye, valida y sustituye en un directorio temporal que borra después, sin copiar el binario. Hecho con IDD (`idd/archive/2026-10-08-vscode-dry-run/`).

### Checkpoint de cierre de la Etapa 1: `continue`

[Informe](../analysis/2026-10-08-checkpoint-etapa-1.md), medido en v2.117.1. Todas las filas de la etapa cumplen su objetivo: router más protocolo IDD de 8,6–9,0 KB (≤ 16 KB); 7 de 7 obligaciones activas cerradas solo con evidencia del CLI; 0 documentos en un cambio trivial; un lote de preguntas por cambio; y 31 skills por defecto. Decisiones del usuario: `continue`; el objetivo de preguntas pasa a ser «un solo lote, solo en los cuatro gates», porque el cuarto gate (`open-facts`, v2.110.0) es el que bajó los escapados de 6 a 0; y los follow-ups abiertos pasan a ser E1.11–E1.14, en paralelo con la Etapa 2. **Salvedad:** el criterio de E1.6 se probó en real solo en Claude Code; los otros seis targets se cubren con tests de build y con `ospec doctor`. Hecho con IDD (`idd/archive/2026-10-08-checkpoint-etapa-1/`).

### E1.11 — `idd-protocol-hygiene`

- **Origen:** una entrega de `idd-2` dejó un `README.md` en ISO-8859-1 al editarlo con Python sin `encoding`. Además, `ospec next` no pide declarar el plan (`ospec signals`) antes de editar, y en el checkpoint de la Etapa 1 un plan sobredeclarado (los manifiestos de la release activaron `public-contract`) no se pudo corregir: el CLI no deja quitar una señal registrada ni retirar la obligación que deriva, y hubo que borrar el cambio a mano, con autorización del usuario.
- **Garantía que protege:** cierre por evidencia (las señales se calculan con el plan real) y que IDD no estropee ficheros del usuario.
- **Alcance:** el protocolo IDD exige editar ficheros de texto conservando su codificación y sus finales de línea; `ospec next` devuelve como paso «declarar el plan» mientras no haya señales de ruta ni diff; y una forma explícita, con motivo, de corregir una señal declarada mientras el diff no la confirma.
- **Hecho cuando:** un cambio sin plan recibe de `next` el paso de declararlo, y una señal declarada que el diff no confirma se puede retirar con motivo, pero no una que el diff confirma.
- **Decisiones del usuario (gate `open-facts`):** un tipo de record nuevo, `retract`, en lugar de ampliar `withdraw`; y un campo `plan` en el state con un paso `declare-plan` bloqueante, no un aviso.
- **Entregado en v2.117.16, E1.11 hecho:** `ospec signals` guarda el plan declarado (`plan`: rutas, unidades, decisión y operaciones; las declaraciones posteriores lo amplían) y `ospec next` devuelve `declare-plan` tras los gates de intención y `open-facts` mientras no haya plan, señales del diff ni ejecuciones. `ospec record retract --signal <id> --reason <texto>` retira una señal declarada de rutas o unidades (`public-contract`, `persistent-data`, `security-boundary`, `multi-unit-or-decision`), retira su obligación pendiente con el motivo y la anota en `retracted`; se rechaza si el diff la confirma, si viene del diff o si su obligación ya está satisfecha, y el diff la recupera si después la dispara. La skill `idd` exige editar conservando codificación y finales de línea. REQ-idd-003, 006, 011 y 012 actualizados. Hecho con IDD (`idd/archive/2026-10-09-idd-protocol-hygiene/`).

### E1.12 — `session-hook-idd`

- **Origen:** los hooks `Stop` y `PreCompact` buscan el cambio activo solo en `openspec/changes/` (`findActiveChanges`). Con un cambio IDD abierto, `.ospec/session/latest.md` dice «Active change: None» y la sesión siguiente no lo retoma (hallazgo de E1.6 a).
- **Garantía que protege:** estado en disco y reanudación desde él, no desde la memoria de la conversación.
- **Evidencia adicional (auditoría 2026-10-08):** un consumidor aislado sin `openspec/`, con un cambio abierto mediante el CLI real, reproduce «Active change: None». El cierre IDD y el rechazo de evidencia obsoleta funcionan; el defecto está en la continuidad de sesión.
- **Alcance:** `Stop` y `PreCompact` reconocen los cambios abiertos de `idd/` y escriben su siguiente paso reutilizando `idd-store.listChanges` e `idd-next.nextForChange`. `latest.md` sigue siendo una vista derivada; los cambios SDD conservan su comportamiento. Si hay varios cambios abiertos, la vista muestra la ambigüedad sin escoger uno como autoridad.
- **Hecho cuando:** con un cambio IDD abierto, `latest.md` lo nombra con su siguiente paso, en los targets que ejecutan esos hooks. Pruebas en consumidor con runtime instalado cubren cero, uno y varios cambios abiertos, SDD y la paridad JS/Go donde corresponda. Una invocación aislada del hook no se presenta como prueba de entrega de eventos por el host.
- **Alternativa y coste:** no cambiar conserva el fallo reproducido; reutilizar store y `next` evita un segundo cursor de estado. El ahorro de contexto o de intervenciones se mide al usarlo, no se presupone.
- **Decisiones del usuario (gate `open-facts`):** con varios cambios abiertos, `latest.md` los lista todos sin elegir, cada uno con su siguiente paso, y sin cambios IDD la salida no cambia; `PreCompact` escribe un resumen por cambio IDD abierto.
- **Entregado en v2.117.17, E1.12 hecho:** `scripts/hooks/lib/idd-session.js` (Node) e `internal/iddsession` (Go) leen los cambios IDD abiertos de `idd/` sin escribir ni bloquear su state y obtienen su siguiente paso con `nextForChange`. Con un único cambio abierto, `latest.md` lo nombra (fase `idd`) con ese paso; con varios, SDD incluidos, los lista sin elegir; `PreCompact` escribe `.ospec/session/<id>/session-summary.md` por cambio IDD con intención, obligaciones pendientes, gates abiertos y siguiente paso. Tres casos golden compartidos (`internal/testdata/idd-session/`: uno, varios con SDD, y cada tipo de paso) prueban la paridad byte a byte de Node y Go; la invocación directa del hook no se presenta como prueba de entrega de eventos por el host. Spec de hooks §4.7 y §6.4. Hecho con IDD (`idd/archive/2026-10-09-session-hook-idd/`).

### E1.13 — `idd-openspec-asymmetries`

- **Origen:** el pre-commit decide Strict TDD solo con `tdd_mode` de `openspec/config.yaml` y no lee `strict_tdd` de `idd/config.yaml`, y los hooks crean `.ospec/` en el proyecto. Hoy `ospec doctor` solo lo avisa (E1.7 a).
- **Garantía que protege:** Strict TDD con evidencia cuando el proyecto lo declara (principio 8) y que IDD no dependa de `openspec/` (REQ-idd-002).
- **Evidencia adicional (auditoría 2026-10-08):** con producción staged sin tests, el pre-commit del consumidor devuelve 0 con solo `idd.strict_tdd: true` y 1 con `openspec.tdd_mode: strict`.
- **Alcance:** decidir y aplicar una sola fuente de Strict TDD para el pre-commit según el modo resuelto del proyecto, incluida la precedencia cuando ambas configuraciones existen, y si `.ospec/` se queda, se mueve o se documenta como derivado. Conservar la heurística de archivos staged y la detección de secretos; el guard no demuestra red/green ni sustituye a `ospec run`.
- **Hecho cuando:** un proyecto IDD con `strict_tdd: true` y sin `openspec/` recibe del pre-commit la misma comprobación que un proyecto SDD con `tdd_mode: strict`, y el doctor deja de avisar. La matriz IDD/SDD × strict/standard × con/sin tests y los casos de configuraciones coexistentes prueban la fuente elegida y la ausencia de regresiones.
- **Hecho:** el modo activo manda. IDD (`idd/config.yaml` presente y `mode` distinto de `sdd`) usa solo `strict_tdd`; si la clave falta, el hook no exige tests. Sin ese archivo, o con `mode: sdd`, el hook usa solo `testing.tdd_mode: strict`. Si la otra fuente existe y dice lo contrario, el doctor avisa y el hook no cambia. `.ospec/` sigue siendo datos derivados de sesión; `setup:git-hooks` y la instalación de Codex en un repositorio añaden `.ospec/` a `.gitignore` si falta, y el doctor avisa solo cuando la carpeta existe y git no la ignora.
- **Alternativa y coste:** documentar la asimetría deja sin aplicar una garantía declarada; resolver la configuración con el mecanismo existente evita un guard o una clasificación nuevos.

### E1.14 — `codex-repo-runtime`

- **Origen:** `install:codex -- <repo>` instala skills en `.agents/skills`, pero no el runtime de `ospec` ni el protocolo IDD; sin una instalación global de Codex, el repositorio no puede seguir IDD. Hoy `ospec doctor` solo lo avisa (E1.6 a, E1.7 b).
- **Garantía que protege:** multi-target honesto: IDD en cualquier target sin que nadie lo pida (resultado de la Etapa 1).
- **Alcance:** la instalación de Codex por repositorio lleva el protocolo IDD y un runtime alcanzable (propio o el global declarado), con sus marcadores sustituidos.
- **Hecho cuando:** un repositorio con solo la instalación de Codex por repositorio ejecuta `ospec next` desde la skill `idd`, y el aviso `codex-repo` del doctor desaparece.
- **Decisiones del usuario (gate `open-facts`):** copia propia del runtime en el repositorio, nombrada con ruta relativa, en lugar del runtime global; y solo el protocolo `idd` y los revisores a los que despacha, no todas las skills de la build.
- **Entregado en v2.117.18, E1.14 hecho:** REQ-install-041. `install:codex -- <repo>` escribe en `<repo>/.agents/skills/` las skills `idd`, `review-trust` y `review-correction` (y `sdd-orchestrator` con SDD) con sus `_shared`, y copia el runtime en `<repo>/.codex/ospec-workflow/`; las skills lo nombran como `.codex/ospec-workflow`, relativo a la raíz, así que funciona en cualquier clon. Comprueba todos los destinos antes de escribir, poda los ficheros del runtime que la build ya no tiene y no escribe nada con `--dry-run`. Un test de extremo a extremo instala la build real en un repositorio sin instalación global y ejecuta `ospec next` con el comando que nombra la skill. `ospec doctor` da `codex-repo` `ok` solo si existe el runtime que nombra la skill. Hecho con IDD (`idd/archive/2026-10-09-codex-repo-runtime/`).

### E1.15 — `idd-review-successor-policy`

- **Origen:** [`AGENTS.md`](../../AGENTS.md#bounded-review-lifecycle) exige un sucesor explícitamente aprobado con predecesor terminal; [REQ-idd-016](../../openspec/specs/idd/spec.md#req-idd-016) exige sucesores sin aprobación (REQ-idd-008). `startTrustReview` en `scripts/lib/idd-review.js` sigue esa spec, mientras `createSuccessor` en `scripts/lib/review-lineage.js` exige una referencia de aprobación. Es una contradicción de autoridades, no una regresión demostrada frente a la spec IDD vigente.
- **Garantía que protege:** review independiente acotado y aprobaciones solo desde respuestas explícitas (principio 8); ningún retry reinicia un linaje agotado.
- **Alcance:** elegir explícitamente entre aprobación de sucesores y una excepción IDD autorizada, y alinear instrucciones, spec, CLI y pruebas con esa decisión. La aceptación de este ítem no elige ninguna alternativa. Reutilizar las APIs de linaje; conservar predecesor terminal, identidad del candidato, hallazgos y rutas congelados, presupuesto dentro de cada linaje y lectura de estados históricos.
- **Hecho cuando:** tras la decisión humana, pruebas independientes del CLI cubren sucesor permitido y rechazado según la política, candidato sin cambios, reconciliación pendiente, agotamiento y compatibilidad de estados; retry, check y close no restauran intentos ni vuelven a lanzar reviewers de descubrimiento.
- **Alternativas y coste:** no cambiar conserva la contradicción; exigir aprobación añade intervención pero coincide con `AGENTS.md`; autorizar la excepción reduce intervención pero exige justificar su equivalencia. No se crea un sistema de aprobación ni nuevos agentes.
- **Decisión:** excepción IDD. `ospec review start` abre el sucesor sin una aprobación aparte. Sigue exigiendo código distinto, un máximo de tres reviews y una sola corrección; un retry, un check o un close no restauran intentos ni lanzan otro revisor de descubrimiento. `createSuccessor` de SDD sigue exigiendo la referencia de aprobación. `AGENTS.md` separa las dos reglas.

### E1.16 — `hook-neutral-permissions` (OSP-017)

- **Origen y garantía:** [paso 0 real](../analysis/2026-10-08-osp-permisos-y-evidencia.md#osp-017-permiso-afirmativo-sin-objeción), Claude Code 2.1.289 con build 2.117.3. El allow neutral de JS y Go concede un Write que el host deniega sin plugin; afecta a las aprobaciones explícitas del principio 8.
- **Alcance mínimo:** ausencia de objeción devuelve ausencia de decisión, sin aplicar una aprobación afirmativa. Mantener deny, ask, errores y bypass explícitos; reutilizar los adaptadores existentes. Codex ya normaliza el allow neutral a `{}` y Cursor conserva su comportamiento hasta verificar su host. Actualizar la spec canónica de hooks con la corrección.
- **Hecho cuando:** casos neutrales de JS y Go producen stdout vacío y exit 0, el par real deja de conceder Write con plugin, fixtures explícitos permanecen compatibles, Copilot y VS Code no regresan y los checks pasan. Conservar la baseline anterior y no usar el hook modificado como única prueba.
- **Alternativas y coste:** no cambiar conserva el defecto; preguntar siempre altera permisos del usuario. Retirar el allow neutral es la opción menor, sin reglas por herramienta ni otro sistema de permisos.
- **Hecho (v2.117.5):** JS y Go no escriben nada sin objeción (exit 0); deny, ask, error y la degradación bypass no cambian; el launcher mantiene `{}` en Codex y `permission: "allow"` en Cursor. El par real (Claude Code 2.1.289, Sonnet, `--permission-mode default`) deniega ahora el Write con y sin plugin; la baseline anterior sigue en el análisis. Copilot y VS Code: su documentación trata la salida vacía como comportamiento por defecto y `allow` como aprobación; no se probaron en real. Spec: hooks §3.1 y Step 7. IDD en `idd/archive/2026-10-08-hook-neutral-permissions/`.

### E1.17 — `hook-boundary-reliability` (OSP-001/002/003)

- **Origen y garantía:** [probes JS/Go y launcher](../analysis/2026-10-08-osp-permisos-y-evidencia.md#osp-001002003-secretos-y-launcher). La lectura shell de `.env` no se clasifica; un hijo tarda 6.089 s frente a los 5 s del host; error de arranque devuelve `continue: true`. Protege límites de confianza y fiabilidad, sin otro motor de políticas.
- **Alcance mínimo:** reutilizar `classifySensitiveFile` para los casos de acceso shell demostrados y dar al launcher un deadline inferior al del host y una respuesta de error compatible con cada target. Las 18 reglas JS/JSON coinciden: una comprobación de paridad protege contra deriva futura, no corrige una divergencia actual.
- **Política confirmada (2026-10-08):** el usuario conserva ASK de secretos en modo normal y su degradación a aviso en bypass y hosts sin ASK. Las denegaciones siguen siendo denegaciones. Los límites de detección adicionales se documentan con reproducciones antes de proponer cambios de política o reglas.
- **Hecho cuando:** lecturas sensibles, referencias inocuas, bypass, fallos de arranque/salida/timeout y adaptadores tienen evidencia reproducible; las tablas mantienen paridad. No inventar un parser general de shell ni declarar fallo cerrado donde solo hay un aviso.
- **Hecho (v2.117.9):** lectores literales y redirección stdin comparten AgentShield en JS/Go; DENY gana frente a un aviso por secretos. El launcher limita su hijo directo a 4 s y comunica los fallos sin reutilizar stdout parcial. Reproducciones rojo→verde, revisión de seguridad, validación dirigida y checks completos aprobados; cierre en `idd/archive/2026-10-08-hook-boundary-reliability/`. Los [límites y mejoras de seguridad comprobadas](../analysis/2026-10-08-hook-security-hardening.md) quedan como follow-ups; no alteran el orden vigente ni se dan por corregidos.

### E1.18 — `idd-evidence-integrity` (OSP-018)

- **Hecho (v2.117.11):** cerrado con IDD en `idd/archive/2026-10-09-idd-evidence-integrity/`. La huella de checks incorpora el árbol fuente y nombre, comando y orden de los verificadores; `close` rechaza evidencia obsoleta tras cambiar un check, y conserva la identidad de `ospec run` independiente de la configuración verificadora. La suite completa y los siete targets pasaron.
- **Origen y garantía:** [consumidor aislado real](../analysis/2026-10-08-osp-permisos-y-evidencia.md#osp-018-frescura-de-configuración-y-estado), con check que pasa, cambio posterior de `idd/config.yaml` a un comando que falla con exit 7, huella idéntica y close aceptado. Repara la evidencia de E1.4 y los principios 3/8. El CLI ya valida esquema y referencias; no depende solo de una frase de skill.
- **Alcance mínimo:** incluir nombre, comando y orden de la lista efectiva `checks:` solo en la identidad de `checks-pass`; los checks nuevos o modificados invalidan evidencia previa, aunque `idd/` siga excluido de diff y snapshot. Mantener la huella de `ospec run` independiente de esa lista para que cambiar el verificador no simule un árbol distinto en una reproducción rojo→verde. Las escrituras del CLI bajo `idd/<cambio>/` siguen sin alterar la identidad. El análisis no encontró una falsificación válida de `state.yaml`, así que el guard Write/Edit queda fuera de esta corrección.
- **Hecho cuando:** después de cambiar una declaración efectiva, `close` rechaza la evidencia anterior y un `ospec check` satisfactorio permite cerrar; cambiar solo otras claves de configuración o el estado propio no invalida checks. Pruebas independientes del CLI cubren el consumidor sin manipular `state.yaml` para fabricar cierre.
- **Alternativas y coste:** bloquear solo el estado no resuelve el caso probado; repetir toda la suite en cada close aumenta coste. Vincular `checks-pass` a su configuración efectiva es preferible a ampliar todos los fingerprints, otro almacén, firmas o un sistema de autorización nuevo.

### E1.19 — `idd-review-context` (OSP-019)

- **Hecho (v2.117.13):** cerrado en `idd/archive/2026-10-09-idd-review-context/`. Los cuatro especialistas cargan el protocolo SDD solo en builds con SDD; el contexto de `review-trust` baja un 62,25–62,49 % según target. Cuatro consumidores completaron revisión limpia o con hallazgo/corrección acotada, registro y cierre; checks completos y siete builds con SDD aprobados. [Evidencia y límites](../testing/idd-review-context.md): se extrajo JSON sin alterar hallazgos; la carga nativa sigue sin probarse por OAuth caducado.
- **Origen y garantía:** [build y revisión real](../analysis/2026-10-08-osp-permisos-y-evidencia.md#osp-019-contexto-del-revisor-idd). El protocolo SDD ocupa el 63,79 % del agente por defecto y referencia un orquestador no instalado; afecta a carga bajo demanda y E0.0/E1.4/E1.6. Un despacho IDD explícito completó review, check y close: el bloqueo de formato no está demostrado.
- **Alcance mínimo:** recuperar el contexto y contrato pertinentes a IDD mediante las referencias existentes; retirar contexto SDD innecesario solo si se conservan las revisiones del modo SDD. `normalizeLensResult` exige findings, pero admite campos adicionales; no duplicar contratos de hallazgos, reducers ni agentes.
- **Hecho cuando:** consumidor por defecto y build con SDD completan revisión limpia y con hallazgo comprobable, corrección/validación acotadas y registro del resultado; demostrar reducción de bytes y declarar si hace falta extracción de JSON. Medir ahorro de coste o fiabilidad por separado antes de afirmarlo.
- **Alternativas y coste:** mantener el sistema es válido si la simplificación no aporta beneficio suficiente; evitar reconstruir un protocolo funcional por una incompatibilidad no reproducida.

### E1.20 — `installation-docs-sync` (OSP-020)

- **Hecho (v2.117.14):** cerrado en `idd/archive/2026-10-09-installation-docs-sync/`. Las guías EN/ES describen la entrada única completa, las varias entradas nombradas y SDD opcional en las tablas y entradas de instalación existentes; también reflejan `dist/vscode` y `AGENTS.md` de Codex. Se validaron 14 builds (los siete targets por defecto y con SDD), seis casos de argumentos (entrada sin nombre, única repetida y múltiple en Claude/OpenCode) y el check completo registrado por IDD. Las regresiones de argumentos ya están en `scripts/lib/target-transform.test.js`; no se añadieron capacidades ni otra guía.
- **Origen y garantía:** [guías EN/ES](../analysis/2026-10-08-osp-permisos-y-evidencia.md#osp-020-documentación-de-instalación) describen todavía el argumento nombrado anterior a E1.8 y emisión incondicional del orquestador, aunque E1.6 hace SDD opcional.
- **Alcance y cierre:** corregir las entradas existentes de `docs/plugin-installation.md` y `.es.md` contra el transform y las builds por defecto/con `--with-sdd`; sin duplicar guías ni añadir capacidades. Bajo coste y riesgo de implementación; mantener las contradicciones induce instalaciones equivocadas.

### E1.21 — `idd-checks-config-guidance`

- **Hecho (v2.117.10):** cerrado con IDD en `idd/archive/2026-10-08-idd-checks-config-guidance/`. `next` ofrece `configure-checks` antes de obtener evidencia de checks, `check` explica la configuración y `doctor` avisa para cambios abiertos. La skill pide aprobación explícita y conserva las claves existentes. Reproducción rojo→verde, contrato y checks completos satisfechos; consumidor sin configuración hasta cierre y distribución a los siete targets probados.
- **Origen (2026-10-08):** el usuario lo detectó en otro proyecto (sin `idd/`, `record intent` creó solo `idd/<cambio>/state.yaml`) y se reprodujo en un consumidor temporal con `package.json` y script `test`. Nada crea `idd/config.yaml` (`idd-store.js` crea solo el directorio del cambio; `idd-workspace.js` ignora su ausencia). Sin fichero, `parseIddConfig` devuelve `checks: []` y `settleChecks` exige al menos un run (`idd-check.js`), así que `checks-pass` (señal `always`) queda `pending`: `ospec check` sale con 0 y veredicto `missing` («no checks declared»), `ospec next` vuelve a proponer `ospec check` (bucle), `close` y `record withdraw` se rechazan y `ospec doctor` informa `ok` («defaults apply»). La skill `idd` no menciona el fichero; solo el README explica cómo crearlo. Falla cerrado (no cierra sin evidencia), pero sin guía.
- **Garantía que protege:** que la evidencia de checks siga siendo obligatoria (principio 3) sin dejar al agente ni al usuario en un bucle sin salida, y que la configuración del proyecto solo se escriba con aprobación explícita (principio 8).
- **Alcance mínimo (decisión del usuario):** (1) `ospec next` y `ospec check` nombran lo que falta cuando no hay checks: declarar `checks:` en `idd/config.yaml`, con un comando candidato si se detecta; (2) la skill `idd` propone al usuario el comando de test y lo escribe en `idd/config.yaml` solo con su aprobación; (3) `ospec doctor` avisa (`warn`) cuando hay un cambio abierto sin checks declarados. Aclarar REQ-idd-013/014: el fichero es opcional, pero sin `checks` no se puede cerrar ningún cambio.
- **Hecho cuando:** en un consumidor sin `idd/config.yaml`, `next` y `check` devuelven un paso accionable distinto de repetir `check`; con el comando aprobado escrito, `check` y `close` funcionan; doctor avisa con un cambio abierto sin checks; spec, skill y tests del CLI cubren los tres puntos y los checks pasan.
- **Alternativas y coste:** crear un `config.yaml` adivinando el comando en `record intent` se descarta (el `"test"` por defecto de npm falla a propósito, monorepos y stacks sin `package.json`, y escribe configuración sin consentimiento); hacer que `check` salga distinto de 0 sin checks no aporta información y contradice REQ-idd-014. El nuevo `next_step` cambia el contrato público de `next` y exige actualizar su spec y tests.

### E1.22 — `stale-hooks-binary`

- **Origen (2026-10-08):** `ensureRuntimeBinary` (`scripts/configure/install-target.js`) reutilizaba cualquier `release/dist/ospec-hooks-<os>-<arch>` existente (fuera de git) y nunca recompilaba. En el checkout del usuario había un binario del 2026-06-19: los `setup:*` locales instalaban un hook Go de junio, sin E1.16 ni cambios Go posteriores. Las instalaciones del Marketplace no se ven afectadas (CI compila en cada release).
- **Hecho (v2.117.7):** con Go disponible, un binario más antiguo que `cmd/`, `internal/`, `go.mod` o `go.sum` se recompila y uno al día se reutiliza; sin Go se usa el existente con un aviso de posible desfase. Spec `install` §4.5. IDD en `idd/archive/2026-10-08-stale-hooks-binary/`.

### E1.23 — `install-engram-no-doctor`

- **Origen:** el usuario acepta retirar `engram doctor` de los instaladores y conservarlo en `ospec doctor`. La detección compartida lo ejecutaba antes y después del setup, con hasta 60 s por llamada; su resultado solo producía un aviso y no decidía las acciones de registro.
- **Corrección:** los siete `setup:*` omiten esa sonda en ambas comprobaciones. Se mantienen la detección del binario, MCP y protocolo, la compatibilidad del ciclo de vida de Codex, el registro idempotente y el comportamiento fail-open. `ospec doctor` conserva el diagnóstico del almacén. REQ-install-028 y guías EN/ES actualizados.
- **Evidencia:** reproducción rojo→verde registrada con IDD para los siete targets; prueba de que `ospec doctor` sigue ejecutando la sonda una vez. No se atribuye un ahorro de tiempo real sin medir una instalación.
- **Hecho (v2.117.8):** corrección publicada e instalada en los siete targets desde main; `ospec doctor` verificado. E1.17 se completó después en v2.117.9.

### E1.24 — `setup-flags-reliability`

- **Origen (2026-10-09):** el usuario ejecutó `npm run setup:codex --no-sdd` en PowerShell y npm abortó con `EUNKNOWNCONFIG ... --sdd` antes de llegar al instalador. Con el separador (`-- --no-sdd`) falla igual en PowerShell: el shim `npm.ps1` consume el `--`; con `npm.cmd run ...` o con `'--'` entre comillas funciona (probado con `--dry-run` en codex). Además, `install-claude.js` no reconoce `--dry-run` y una prueba con ese flag hizo una instalación real (marketplace, plugin y router de `~/.claude/CLAUDE.md`), a diferencia de los otros seis instaladores.
- **Alcance y cierre:** que `setup:claude --dry-run` no escriba nada fuera de un directorio temporal, y que la forma de pasar `--with-sdd`/`--no-sdd`/`--dry-run` desde PowerShell quede resuelta y documentada. Las decisiones de comportamiento se fijan en el gate `open-facts` del cambio IDD.
- **Decisión del usuario (gate `open-facts`):** `--dry-run` de Claude construye y valida en un temporal sin registrar, sin router y sin Engram; además de documentar `npm.cmd`/`'--'`, cada target tiene los scripts fijos `setup:<target>:sdd` y `:no-sdd` (REQ-install-040).

### E1.27 — `hook-secret-coverage` (OSP-001 residual, #336)

- **Problema:** el hook `PreToolUse` no pide confirmación al escribir o leer tokens de GitHub (`ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_` y `github_pat_`), Anthropic (`sk-ant-`) u OpenAI project (`sk-proj-`), ni trata `od`, `tar` y `scp` como lectores, así que `.env` o una clave privada pasan sin `ask` por esas vías. Residuo de E1.17 (OSP-001).
- **Garantía que protege:** la clasificación de secretos en la frontera del hook (principio 8). Sin parser de shell completo ni detección por entropía.
- **Alcance:** ampliar `KNOWN_TOKEN_PATTERNS` en `scripts/hooks/lib/secret-scan.js` y `internal/hooks/secretscan.go`, y `READERS` en `scripts/hooks/lib/shell-file-access.js` y `internal/hooks/shellfileaccess.go`, con `scp -i`/`-o` exentos de path (ssh lee la identidad, no se exfiltra); tests con los tokens construidos en tiempo de ejecución, negativos (`ghp_short`, `sk-project-plan`) y de punta a punta en `pre-tool-use.test.js`; paridad JS/Go.
- **Hecho cuando:** un Write o Read con cualquiera de los cuatro tokens da `ask`; `od .env`, `tar cf - .env` y `scp .env host:` dan `ask`; un README normal y un `.pem` sin clave siguen sin decisión; la suite y la paridad JS/Go pasan.
- **Ampliación (decisión del usuario, 2026-10-18):** además de preguntar, censurar. Un hook `PostToolUse` (`post-tool-use`, Go y Node) entrega al modelo la salida de cualquier herramienta con cada secreto sustituido por `[REDACTED:<tipo>]` y el resto intacto, sin tocar el fichero (REQ-agent-shield-security-002). Solo censura formas inequívocas (tokens de proveedor, cuerpo PEM, contraseña de URL, `Authorization`, valor asignado a un nombre sensible que parece secreto), sin falsos positivos: en los 4481 ficheros del repositorio solo cambian 17 líneas, todas fixtures de tests con forma real de secreto. Con la censura activa, una lectura sin shell deja de preguntar (el shell conserva el `ask`) y escribir el marcador sobre un fichero con secretos reales da `deny` (REQ-agent-shield-security-003). Si el hook falla, el launcher censura en proceso o retiene la salida (ADR 0008). Por target: Claude Code y OpenCode 2.x verificados en vivo; Codex vía `block` sin verificar en vivo (sin sesión); VS Code, Copilot, Cursor y Antigravity no pueden reescribir la salida y conservan el `ask`.
- **Seguimientos:** verificar Codex en vivo.
- **Seguimiento resuelto (`opencode-global-plugin-shadow`, 2026-10-18):** OpenCode 2.x deduplica plugins por `id`, así que un `ospec` de proyecto no carga si hay uno global. Por decisión del usuario se mantiene el `id` `ospec`. `install:opencode -- <repo>` avisa, sin fallar, cuando existe `~/.config/opencode/plugins/ospec.js`, y `ospec doctor` da `warn` en `project/opencode-plugin`. Avisa siempre, también con ficheros idénticos, porque se ejecutan el runtime y los hooks globales.
- **Seguimiento resuelto (`agy-hooks-adapter`, 2026-10-18):** agy 1.4.2 descartaba el `hooks.json` entero. La causa no era `enabled`, que es una clave válida, sino que `SessionStart` y `Stop` llevaban un grupo `matcher`. Esos eventos admiten solo handlers planos, y el grupo `matcher` es solo para los eventos de herramienta. Además, ningún hook habría protegido aunque cargara: agy manda `toolCall`/`workspacePaths`, ejecuta desde `~/.gemini/config` y espera `decision`/`injectSteps`. Ahora un wrapper `ospec-antigravity-hook.js` y el adaptador del launcher rehacen el contrato y el `cwd` (REQ-hooks-026). `PreCompact` y `SubagentStop` dejan de generarse, la reinstalación retira sus grupos y `validate-antigravity` rechaza las formas que agy rechaza. Verificado en vivo: carga sin error, `SessionStart` inyecta el contexto y `deny` bloquea una clave privada. Con `toolPermission: always-proceed`, agy aprueba solo los `ask`. La revisión de confianza añadió varias protecciones: escanear los cuerpos que se escriben, preguntar ante cargas ilegibles, resolver un `Cwd` relativo contra el workspace y, en `agy-workspace-fallback`, preguntar cuando no hay ningún workspace que exista.

### E1.28 — `supply-chain-hardening` (OSP-004, #337)

- **Problema:** la puerta «publicar solo con CI verde» funciona, pero `main` sigue sin protección (el ruleset 18592390 existe con `enforcement: disabled` y `main` reporta `protected: false`), las actions van fijadas por tag, no hay Dependabot, `go.mod` declara 1.23 (fuera de soporte) y `publish-marketplace.yml` reescribe `release` con `--force`.
- **Garantía que protege:** que lo instalado haya pasado el CI y que la cadena de suministro del harness resista (regla de entrada de seguridad). ADOPT-02 de la comparación con gentle-ai.
- **Alcance:** activar el ruleset con `required_status_checks` (Validate Harness ubuntu/macOS/Windows y Build ospec-hooks); fijar las actions por SHA con comentario de versión; `.github/dependabot.yml` (github-actions, gomod y npm, semanal); `go.mod` a 1.26 y `setup-go` con `go-version-file`; `--force-with-lease` o documentar por qué `release` es una rama huérfana regenerada; `actionlint` limpio. Fuera: firma de releases y checksums (ADOPT-01), que desde el 2026-11-16 son E1.89 `signed-releases`, detrás de este ítem.
- **Avance (`ci-coverage-gaps`, 2026-11-01):** `go.mod` declara 1.26, los tres workflows leen la versión con `go-version-file` y `build-hooks.yml` pasa `govulncheck`. `build-hooks.yml` corre ya en todas las PRs y en `main`, y la publicación espera también a Build ospec-hooks. Sigue pendiente lo demás del alcance.
- **Decisión pendiente:** `bypass_actors` del ruleset (admin en `pull_request`, `always` o sin bypass), la decide el usuario; revertir a `evaluate` si bloquea la publicación legítima hasta ajustar el bypass.
- **Desde el 2026-12-19** ([análisis](../analysis/2026-12-18-rethinking-claude-code-best-practices.md#47-el-propio-repositorio)): los checks requeridos suman «No Model Attribution», y el repositorio gana un `CODEOWNERS` sin exigir revisión del propietario, porque se trabaja en solitario.
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.7): la publicación se puede lanzar a mano desde cualquier rama, porque `publish-marketplace.yml` admite `workflow_dispatch` sin restricción y con `contents: write`, y `scripts/ci/wait-for-ci.js` solo filtra por la rama del dispatch. El alcance suma un entorno de publicación limitado a `main` y a los tags, el rechazo en `wait-for-ci.js` cuando la rama no es la de por defecto, una regla para la rama `release` que solo deje escribir a Actions, y que la publicación espere también a «No Model Attribution». Los entornos `Preview` y `Production` existen sin reglas ni política de ramas: se les dan o se borran. `no-model-attribution.yml` usa `setup-node@v6` y el resto, `@v7`.
- **Hecho cuando:** un push directo a `main` sin checks se rechaza; Dependabot abre su primera PR; CI verde con Go 1.26 en los tres SO; la publicación sigue esperando a Validate Harness y a Build ospec-hooks.

### E1.29 — `approval-provenance-limit` (OSP-010, #343)

- **Problema:** la procedencia de las aprobaciones la declara el agente: `record gate --resolve --answer --source` acepta cualquier texto como `source` y `--quote` (E4.6) valida contra el `--request` que también escribe el agente, así que nada acredita que el usuario respondiera.
- **Garantía que protege:** principio 8 (aprobaciones solo desde respuestas explícitas), documentando el límite sin mecanismos nuevos; los recibos de `AskUserQuestion` quedan aplazados.
- **Alcance:** nota del límite en `skills/idd/references/` (junto al texto que mueve OSP-028) y en la documentación de IDD; opcional y barato, enumerar `source` (`user`, `user-unverified`) en `GATE_SOURCES` y rechazar el resto. Sin recibos PostToolUse en esta ronda.
- **Hecho cuando:** el límite se lee donde el usuario y el agente lo leen (con test de docs); `--source user` sigue funcionando; si se enumera, `--source banana` se rechaza con causa.
- **Estado (2026-10-23):** hecho con IDD (`approval-provenance-limit`), junto con OSP-028. `GATE_SOURCES = [user, user-unverified]` se aplica en `record gate` y en la resolución de `ambiguous-intent` (decisión del usuario), y cualquier otro valor da `invalid-source`; un `state.yaml` guardado conserva su `source`. La nota del límite, con `review-limit`, está en `skills/idd/references/approvals.md`, en REQ-idd-008, en los README, en `docs/README.md`, en `docs/en/README.md` y en la guía `openwiki/idd/flujo-idd.md`. Los recibos de `AskUserQuestion` siguen aplazados.

### E1.30 — `windows-flake-repair` (OSP-022, #344)

- **Problema:** tres tests intermitentes en Windows — PowerShell con ETIMEDOUT (`scripts/configure/codex-hook-shell.test.js`), lock concurrente de `ospec-state` y la referencia de `todo-spa` con Chromium (`scripts/evals/bench/checks-greenfield.test.js`) — pueden bloquear un PR o una release legítima.
- **Garantía que protege:** la puerta «publicar solo con CI verde» (OSP-004 / E1.28); no se quita la espera del CI.
- **Alcance:** subir el timeout de PowerShell y dar más margen al lock **solo** en esos tests (no en producción); en la referencia win32, esperar el estado del DOM antes de evaluar o un reintento acotado que registre el primer fallo. Si se repite, aislar o reintentar el test de Chromium en Windows.
- **Criterio de cierre pendiente de renovar.** Se mantienen las 20 repeticiones por prueba en Windows. El plazo sin fallos intermitentes hasta el 2026-10-29 se incumplió el 26 de octubre. Falta acordar otro periodo de observación. Un único resultado verde no basta.
- **Avance (v2.139.2, [#363](https://github.com/Snakeblack/ospec-workflow/pull/363)):**
  - **Causas:** `connect()` rechaza las peticiones CDP pendientes cuando el navegador se cae, y los fakes de `startBrowser` tienen 5 s.
  - **Margen y reintentos:** los cuelgues tienen 180 s de margen solo en los tests. En Windows hay un reintento acotado y visible solo para los fallos de infraestructura de los checks de navegador y del plazo del lanzador en `codex-hook-shell`.
  - **Runner:** TEMP en un Dev Drive.
  - **Resultado:** 4 runs de PR en verde sin reintentos. Sigue abierto hasta cumplir el criterio de hecho.
- **Medición (v2.139.3, [#365](https://github.com/Snakeblack/ospec-workflow/pull/365)):**
  - **Contención:** en Windows, un test tarda unas 10 veces más dentro de la suite que solo. Windows PowerShell 5.1 arranca en 0,2 s aislado.
  - **Flake repetido:** `startBrowser reports the timeout and stderr` volvió a fallar con 5 s; el falso navegador no llega a escribir su stderr a tiempo. Siguiente paso: un ChildProcess falso dentro del test, sin arrancar un proceso real.
  - **Resultado:** el criterio de 0 flakes hasta el 2026-10-21 no se cumple.
- **Avance (v2.139.4, `startbrowser-fake-child`):**
  - **ChildProcess falso:** el test `hang` no arranca ningún proceso. Su stderr llega en el siguiente tick y un mock de `process.kill` dirige el kill de grupo de POSIX al falso. `crash` y `cold` siguen arrancando un Node real.
  - **Plazo nuevo:** 0 flakes de Windows hasta el 2026-10-26 (decisión del usuario).
- **Avance (v2.142.1, `windows-ci-guards`):**
  - **Flake en `main`:** el 2026-10-20 `receta-spa` falló en Windows con `the page did not finish loading` en sus 4 checks (run 39497533697) y Publish no subió v2.140.2 al marketplace. El reintento de #363 no reconocía ese mensaje; ahora está en `INFRA_FAILURE`, y un test fija qué errores se reintentan y que un fallo con veredicto nunca se reintenta.
  - **Plazo:** la cuenta de 0 flakes vuelve a empezar el 2026-10-20. Si se absorbe más de un reintento por semana, el siguiente paso es `CONCURRENCY = 2` en win32.
- **Avance (`windows-crash-fake-child` y `windows-cold-fake-child`, sin release):**
  - **Flake en `main`:** el 2026-10-23, en la run de v2.148.1, `startBrowser reports the exit code and stderr of a browser that exits on both starts` falló en Windows con 2 arranques esperados y 1 contado (14,5 s). El primer Node no llegó a escribir su contador en los 5 s y el reintento sí salió con código 3. Publish Marketplace subió v2.148.1 tras relanzar el job.
  - **ChildProcess falso:** los tests `crash` y `cold` dejan de arrancar un Node real, como `hang` desde v2.139.4. `crash` sale con código 3 en el siguiente tick, y el segundo arranque de `cold` deja `DevToolsActivePort` en su perfil antes de volver. `browser.test.js` ya no arranca ningún proceso.
  - **Plazo nuevo:** 0 flakes de Windows hasta el 2026-10-29 (decisión del usuario del 2026-10-23).
- **Flake en la PR [#436](https://github.com/Snakeblack/ospec-workflow/pull/436) (2026-10-26, E1.45):**
  - **Qué falló:** en `codex-hook-shell.test.js`, el subtest Windows PowerShell (5.1) dio `spawnSync … ETIMEDOUT` a los 180 s en el hook `session-start` de Codex, en `Validate (windows-latest 2/2)` de las runs [40352150021](https://github.com/Snakeblack/ospec-workflow/actions/runs/40352150021) y [40354317872](https://github.com/Snakeblack/ospec-workflow/actions/runs/40354317872). cmd pasó en 3 s.
  - **Tiempos:** en la segunda run, PowerShell 7 tardó 23 s y necesitó el reintento del plazo del lanzador, y Git Bash 16 s; en la última run verde de `main` (b33cd84a) fueron 35 s para PowerShell 5.1, 1,5 s y 1 s. Al relanzar el job, con el mismo código, pasó: 48 s, 5 s y 2 s. En local el test tarda unos 0,84 s en la rama y en `main`.
  - **Causa probable:** contención. `--test-shard` reparte los ficheros en round robin sobre la lista ordenada, así que los dos ficheros de test nuevos de E1.45 (`scripts/configure/ospec-shim.test.js` y `scripts/lib/idd-refusals.test.js`) cambian qué tests corren a la vez en el shard 2, y el arranque en frío de `powershell.exe` no llega a tiempo.
  - **Hueco:** `runHookOnceMore` solo reintenta el plazo de 4 s del lanzador (`[ospec error] Hook … failed: ETIMEDOUT` en la salida), no el `ETIMEDOUT` de `spawnSync` cuando se agota el margen de 180 s del test.
  - **Plazo:** el de 0 flakes hasta el 2026-10-29 no se cumple. El usuario lo deja como fallido, sin plazo nuevo (2026-10-26): E1.30 sigue abierto y E1.28 no entra el 2026-10-29.
- **Flake en `main` tras v2.157.0 (2026-10-26, `lock-heartbeat-test-margin`):**
  - **Qué falló:** en `Validate (windows-latest 1/2)` de la run [40403581014](https://github.com/Snakeblack/ospec-workflow/actions/runs/40403581014), sobre el merge de E1.47, el test del heartbeat del lock de E1.46 (`scripts/lib/ospec-state.test.js`) dio `start-1, start-2, end-1`: otro proceso reclamó el lock mientras su dueño trabajaba. Publish Marketplace esperaba ese job y falló; al relanzar el job, con el mismo código, pasó, y Publish subió v2.157.0.
  - **Causa probable:** el test daba 150 ms de caducidad con un heartbeat cada 30 ms, así que una pausa de unos 120 ms del runner bastaba. En producción son 5000 y 1000 ms.
  - **Arreglo, solo en los tests:** el de JS y su gemelo de Go (`internal/store/lock_test.go`) pasan a 1000 ms de caducidad, heartbeat cada 50 ms y el dueño trabajando 1500 ms. El de JS añade una pausa deliberada de 250 ms del bucle de eventos: con los márgenes anteriores falla siempre, y sin heartbeat los dos tests siguen fallando. Las constantes de producción no cambian.
- **Flake en `main` tras v2.158.0 (2026-10-27, E1.55):** en `Validate (windows-latest 2/2)` de la run [40428047045](https://github.com/Snakeblack/ospec-workflow/actions/runs/40428047045), sobre el merge de E5.11, falló `concurrent writers of one file each use their own temporary file` (`scripts/lib/atomic-write.test.js`). Publish Marketplace esperaba ese job y falló; al relanzar el job, con el mismo código, pasó, y Publish subió v2.158.0. No es un margen del test sino una carrera del código, que E1.55 anota.
- **Flake en la PR [#446](https://github.com/Snakeblack/ospec-workflow/pull/446) (2026-10-27, E5.12, `test-changes-temp-root`):**
  - **Qué falló:** en `Validate (windows-latest 1/2)` de la run [40504848459](https://github.com/Snakeblack/ospec-workflow/actions/runs/40504848459), `unified contract lint: DEFAULT_REGISTRY includes the three K1 checkers` (`scripts/contract-lint.test.js`) dio `ENOENT: scandir '…\openspec\changes\test-nested-actual-…'`. Al relanzar el job, con el mismo código, pasó.
  - **Causa:** `validate-phase.test.js` (7 tests), `route-dispatch-run.test.js` (3) y `k1-scope-guard.test.js` (1) creaban sus cambios SDD temporales en el `openspec/changes` real del repositorio y los borraban al terminar. El checker K4a de contract-lint recorre ese directorio mientras los demás ficheros de test corren en paralelo: listó uno y, al entrar, ya no existía.
  - **Arreglo, solo en los tests:** los 11 crean su proyecto en el directorio temporal del sistema, con una copia del `openspec/config.yaml` del repositorio, y el CLI corre con ese `cwd`. El de las raíces coincidentes (REQ-install-027) sigue invocando el CLI dentro del repositorio, con un cambio que no existe, y prueba la lectura de los ficheros del cambio con las dos raíces en un mismo directorio temporal. `scripts/test-repo-writes.test.js` ejecuta los tres ficheros y falla si crean algún directorio bajo el `openspec/changes` del repositorio. El escáner no cambia, por decisión del usuario.
- **Orden de los escritores en la PR [#674](https://github.com/Snakeblack/ospec-workflow/pull/674) (2026-12-20, `lock-heartbeat-start-order`).** En [Go para Windows](https://github.com/Snakeblack/ospec-workflow/actions/runs/50599691065/job/156131561957), `TestWithLockHeartbeatKeepsALiveOwnersLockFresh` registró `start-2, start-1, end-1`. Esperar 20 ms no garantizaba que el primer escritor hubiera adquirido el bloqueo. Un retraso de 120 ms en su arranque reprodujo el orden. Ahora el propietario lanza al segundo escritor tras registrar `start-1` y la prueba espera a que termine fuera del bloqueo. Se conservan los tiempos de caducidad, refresco y trabajo del propietario.
- **Avance (`ci-speed-flakes`, 2026-11-15):**
  - **Medición:** 13 de las 100 ejecuciones de Validate Harness entre el 2026-10-27 y el 2026-11-15 se relanzaron con el mismo SHA. En Windows, `codex-hook-shell.test.js` falló 6 veces: agotó el plazo de 4 s del lanzador incluso con el reintento. En una run verde, su subtest de Windows PowerShell tardó 41 s, frente a los 0,2 s que tarda aislado. En macOS, los tests del lanzador agotaron sus 10 s 2 veces.
  - **Contención:** `scripts/check.js` corre la suite en paralelo y después, de uno en uno y con el runner libre, los ficheros de `SERIAL_TESTS`: `codex-hook-shell.test.js`, `ospec-hooks-launch.test.js` y los 9 que miden tiempo de pared con `process.hrtime`. Estos últimos entraron cuando, en la CI de la PR, `REQ-lifecycle-kernel-035` tardó 2222 ms frente a su presupuesto de 1000 ms (`ci-serial-timing-tests`). Un test de `check.test.js` falla si un fichero que mide tiempo así no está en la lista. También corre en serie `checks-greenfield.test.js`, porque `receta-spa` no cargó su página en los 15 s de Chromium (`ci-serial-browser-checks`); es el tercer flake de este ítem. Además, dos tests escribían en el `dist/` del repo mientras `model-tier-contract.test.js` comprobaba que no cambiaba: el test de poda de `install-cursor` y `buildOspecHome` del bench de agy. Ahora construyen en directorios temporales; `install-antigravity` acepta `--out` para ello (`ci-dist-test-isolation`). El reintento acotado y el plazo de producción no cambian.
  - **Tiempo:** `scripts/ospec.test.js` corría en serie 443 s en Windows y marcaba el job más lento. Se parte por áreas en `scripts/ospec.<área>.test.js`. Windows pasa a 4 shards y macOS a 3. Con 3 y 2, en las primeras ejecuciones de la PR el reparto por turnos de `--test-shard` dejaba un shard de Windows con 897 s de tests frente a 457 y 612 s, y un job más lento de 363-400 s (`ci-shards-rebalance`).
  - **Resultado (PR [#519](https://github.com/Snakeblack/ospec-workflow/pull/519), v2.178.1):** sobre el SHA final hubo 5 ejecuciones, todas en verde, sin fallos y sin reintentos. El job más lento de cada ejecución bajó de 672 s de mediana (máximo 877 s) a 371 s (347-406 s). Ese job es el shard de Windows que corre en serie `checks-greenfield`, con unos 86-107 s; sin ese test en serie, la mediana era de 258 s. `codex-hook-shell` tarda 22-36 s en la fase serie, frente a 75-101 s dentro de la suite. En las ejecuciones de la PR salieron y se arreglaron tres fallos que no estaban en el histórico. Cinco ejecuciones sin fallos no demuestran todavía que haya bajado la tasa de fallos, que era del 13 %: E1.30 sigue abierto hasta cumplir su criterio de hecho.
- **Flake en `main` tras v2.207.0 (2026-12-15, `windows-flake-auto-permission`):**
  - **Qué falló:** en `Validate (windows-latest 4/4)` de la run [49665168752](https://github.com/Snakeblack/ospec-workflow/actions/runs/49665168752), sobre el merge de la PR [#634](https://github.com/Snakeblack/ospec-workflow/pull/634), el test `auto permission (launcher): a commit on a dirty tree leaves only its advisory` (`scripts/hooks/pre-tool-use-auto.test.js:66`) recibió `deny` con «The safety hook could not inspect this tool call: ETIMEDOUT» y tardó 8370 ms. En el CI de la PR #634, con el mismo código, había pasado. Publish Marketplace esperaba ese job y falló; al relanzar el job, con el mismo código, pasó, y Publish subió v2.207.0 al relanzarlo. En los últimos 40 runs de Validate Harness hubo 2 fallos.
  - **Causa probable:** contención, como en `codex-hook-shell`. El lanzador da 4000 ms a su hijo (`CHILD_TIMEOUT_MS`, `scripts/hooks/ospec-hooks-launch.js`) y, con `OSPEC_AUTO_SESSION`, un fallo de inspección deniega (fail-closed, E1.111). `ospec-hooks-launch.test.js` y `pre-tool-use.test.js` corren en serie (`SERIAL_TESTS` de `scripts/check.js`), pero `pre-tool-use-auto.test.js` y sus variantes `pre-tool-use-auto-cursor.test.js` y `pre-tool-use-auto-antigravity.test.js`, que también lanzan el lanzador, corren en la fase paralela.
  - **Siguiente paso posible:** pasar esos tres ficheros a `SERIAL_TESTS`, o dar al lanzador un plazo mayor solo en esos tests; las constantes de producción no cambian.
  - **Plazo:** E1.30 sigue abierto y sin plazo, como dejó el usuario el 2026-10-26. El flake se anota por decisión del usuario del 2026-12-16.
- **Flakes anotados el 2026-12-19:**
  - `the record keeps the most recent sessions and fingerprints` (`scripts/hooks/lib/idd-nudge.test.js:206`) tardó 65 s en Windows. `sessionStartNudge` (`scripts/hooks/lib/idd-nudge.js`) descarta sin avisar un fallo de git o de escritura, así que el test no dice por qué tarda.
  - `scripts/hooks/ospec-hooks-launch.test.js` falló 3 de 3 veces en macOS, aunque ya corre en serie.
  - Siguen con ellos `pre-tool-use-auto.test.js:66`, ETIMEDOUT en Windows, con la propuesta de pasarlo a `SERIAL_TESTS`.

### E1.31 — `doctor-hook-probe` (OSP-014, #345)

- **Problema:** `ospec doctor` comprueba que el hook está instalado, no que responda; un hook roto (binario incompatible, Node ausente, sintaxis, timeout) pasa como `ok` y el usuario se queda sin guard de secretos, memoria de sesión ni token advisor.
- **Garantía que protege:** la recuperación guiada de E1.7; el diagnóstico es funcional donde ya era estático.
- **Alcance:** sonda de solo lectura que ejecuta el launcher instalado (`ospec-hooks-launch.js pre-tool-use` con `{}` por stdin, exit 0 en < 4 s, cwd temporal y sin escribir estado) tras el check `hooks`, con `cause` y `action`; tests de hook sano, roto, lento y ausente; degradar a `warn` si da falsos negativos en algún host. `uninstall`, copias de seguridad y arm64 siguen aplazados (ADOPT-03).
- **Hecho cuando:** con el hook roto o ausente `doctor` da `error` con causa y acción; con el sano, `ok`; la sonda no crea ficheros en el workspace.
- **Adición (OSP-032 / #406, 2026-10-23):** con `--output-redaction`, el PreToolUse deja de preguntar por la lectura de un fichero sensible porque confía en la censura de `PostToolUse`, que necesita Claude Code ≥ 2.1.121 (`updatedToolOutput`). `doctor` da `warn` con causa y acción si la censura está activa y la versión de `claude` es menor o no se puede leer; sin censura, no avisa.
- **Hecho (2026-10-23, IDD `doctor-hook-probe`):** el exit 0 no sirve de señal, porque el lanzador responde a un hijo roto con exit 0 y un `ask` que falla cerrado (ADR 0008). `claude/hook-responds` envía al `pre-tool-use` del lanzador instalado un `Read` inocuo desde el directorio temporal del sistema, espera 5 s (el timeout del PreToolUse en `hooks.json`) y da `error` si hay timeout, exit distinto de 0 o una línea `[ospec error]`. Solo sondea Claude Code y solo `pre-tool-use` (decisión del usuario): los demás hosts quedan como seguimiento. `claude/output-redaction` lee `claude --version`, y 2.1.121 está contrastado con el CHANGELOG de Claude Code.

### E1.32 — `docs-dx-corrections` (OSP-008/013/021/023, #346 y #347)

- **Problema:** cuatro correcciones menores: el README (EN/ES) presenta `claude plugin validate --strict` como gate de CI sin serlo (la tabla y el párrafo se contradicen); `SECURITY.md` cita `.plugin/plugin.json` (el manifiesto real es `.plugin.json`); `scripts/configure/cli.js` ejecutado fuera del checkout falla con «invalid SDD model policy» sin decir la causa; el CHANGELOG cita 2.117.16–2.117.18 sin tag en el repositorio.
- **Garantía que protege:** la honestidad de la documentación de targets y de la DX del instalador; el CHANGELOG como registro fiable de publicaciones. Un solo PR pequeño.
- **Alcance:** celda del gate con «locally/localmente» (o paso de CI que lo ejecute de verdad) y test de docs que impida la contradicción; `.plugin.json` en `SECURITY.md`; `sourceDir` del instalador resuelto desde el checkout o error accionable que mencione `--source`; tags que falten o marca de «no publicada» y comprobación de las cabeceras del CHANGELOG contra `git tag` en CI.
- **Decisión pendiente (OSP-023):** crear los tags v2.117.16–18 o anotar en el CHANGELOG que esas versiones no se publicaron.
- **Hecho cuando:** tabla y párrafo dicen lo mismo en EN y ES; `rg 'plugin/plugin.json' SECURITY.md` no devuelve nada; el instalador fuera del checkout funciona o falla con acción; cada versión del CHANGELOG tiene tag o marca de no publicada.
- **Estado (2026-10-17):** OSP-008 (README EN/ES + test de docs), OSP-013 (`SECURITY.md`) y OSP-021 (`sourceDir` del CLI) corregidos en un PR XS; la entrada sigue abierta por OSP-023 (decisión pendiente) y OSP-028 (va con E4.3).
- **Estado (2026-10-23):** OSP-028 pasa a su propio issue (#405, E4.3). Solo queda OSP-023 en #347.
- **Hecho (v2.150.5, `changelog-unpublished-tags`):** el usuario eligió marcar las versiones sin tag en lugar de crear tags o Releases a posteriori, porque una Release vieja dispararía `publish-marketplace` con un build antiguo. No eran tres, sino nueve: 2.0.0–2.3.0 (incluidas en 2.4.0), 2.56.8 y 2.57.0 (en 2.58.0) y 2.117.16–18 (en 2.118.0, ya marcadas desde v2.121.1). Las nueve llevan la misma frase. v2.27.0 tenía tag pero no cabecera: su contenido estaba dentro de 2.28.0 y recupera su sección. Se quitan los enlaces a tags que no existen. Un test de `manifest-sync.test.js` compara las cabeceras con `git tag` en las dos direcciones, excluida la versión de `package.json`, y se omite si no hay tags. `[Unreleased]` comparaba `v2.4.5...HEAD`: en v2.150.6 (`changelog-unreleased-link`) el enlace desaparece, porque nada lo actualiza en cada release, y un test impide que vuelva.

### E1.33 — `trust-review-attestation` (OSP-029, #351)

- **Problema:** `ospec review record` aprueba con cualquier JSON `{"findings":[]}` que escriba el agente principal; la única revisión independiente de IDD no tiene prueba de que `review-trust` se ejecutara, en contradicción con el principio 3, el principio 4 y REQ-idd-016.
- **Garantía que protege:** los principios 3, 4 y 8 y la obligación `frozen-review`; repara la garantía existente (no amplía el roadmap).
- **Alcance (paso 1, cierra el issue):** `review start` añade a la petición un `request_digest` (linaje, generación, árbol candidato y rutas); `review record` exige ese digest y un array `reviewed` con una entrada por ruta y una cita `ruta:línea` que exista en el árbol congelado (`git cat-file -p <tree>:<path>`); los hallazgos BLOCKER/CRITICAL llevan `location` verificado; la evidencia registra `attestation: "relayed"` y `close`/`records` lo muestran. *Paso 2, opcional:* recibo en `SubagentStop` cuando el transcript del revisor contiene el digest (`attestation: "subagent-stop"`, aviso y no bloqueo en hosts sin hook).
- **Hecho cuando:** repetir la secuencia de #351 con el CLI nuevo: `{"findings":[]}` sin `reviewed` → `review-refused` y `next` no es `close`; una cita inexistente o un digest de otra generación → refused; un resultado que cubre las rutas con citas reales cierra; el archivo distingue la atestación.
- **Estado (2026-10-21):** paso 1 hecho en v2.141.0. El formato del resultado lo fija `result_contract` en la petición, sin tocar `review-trust`, que SDD comparte; `location` solo se conserva en linajes v2 (K7 no cambia). Follow-ups hechos con IDD (`trust-review-receipts`): `review validate` exige el `request_digest` de la corrección y citas de las rutas corregidas, y el hook `SubagentStop` de Claude Code y Codex deja un recibo en `.ospec/review-receipts/` (REQ-hooks-027) que da `attestation: subagent-stop` y rechaza un resultado alterado. Sin recibo, `relayed` con aviso. El recibo no es prueba, porque el agente principal puede escribirlo; cerrarlo con un guard queda fuera, igual que el guard de `state.yaml`. Follow-up: un segundo stop del revisor con el mismo digest sobrescribe el recibo, así que un revisor relanzado no se distingue en la evidencia (contador de ejecuciones o `first_recorded_at`).

### E1.34 — `commit-attribution-ci` (OSP-034, #394)

- **Problema:** la regla «sin atribución a modelos» (`rules/no-model-attribution.instructions.md`) solo se aplica en el cliente, con el hook `commit-msg` y PreToolUse. Un commit hecho donde ospec no está instalado (una sesión en la nube, la web de GitHub, una terminal sin hooks) llega a `main` sin control: `b76395b4` y `80bc6ba6` (PR #385) lo hicieron.
- **Garantía que protege:** una regla del proyecto declarada «hard, non-negotiable», que hoy depende de dónde se haga el commit.
- **Alcance:** `scripts/ci/check-commit-attribution.js` reutiliza `findAttribution` de `scripts/hooks/commit-msg-hook.js` (sin regex nueva) sobre el rango `base..head` de la PR, y un paso de `validate-harness.yml` lo ejecuta. Tests con un commit limpio, uno con `Co-Authored-By` de un modelo, uno con un coautor humano y un rango vacío. Los dos commits ya publicados no se reescriben.
- **Hecho cuando:** la CI de una PR con un commit que atribuye la autoría a un modelo falla y nombra el commit y la línea; un `Co-Authored-By` humano pasa; el paso corre en los tres SO o solo en ubuntu, con la elección justificada.
- **Hecho (v2.148.1, `commit-attribution-ci`):** el comprobador corre en un workflow propio, `No Model Attribution`, solo en ubuntu, y no como paso de `validate-harness.yml`: así `edited` lo relanza cuando cambia el texto de la PR sin repetir la matriz. Revisa también el título y el cuerpo de la PR, que la regla cubre. Un `CLAUDE.md` en la raíz remite a la regla para las sesiones en la nube. `Claude-Session:` queda fuera de la regex: llega siempre con un trailer de coautoría que ya falla (decisiones del usuario del 2026-10-23).

### E1.35 — `disk-rule-command-precision` (OSP-033, #407)

- **Problema:** la regla de disco del PreToolUse (`scripts/hooks/pre-tool-use.js`, espejo en Go) trata la palabra `format` seguida de una ruta con unidad como si fuera la orden. Deniega `rg format C:\src`, un `git commit -m` que la cita, `Format-Table` redirigido a `C:\…` y `sudo dotnet format C:\repo`. El 2026-10-23 denegó también un `gh issue create` cuyo cuerpo citaba esos ejemplos.
- **Garantía que protege:** la regla de disco sin falsos positivos que obliguen a reformular órdenes legítimas (principio de hook neutral de E1.16), sin debilitar el bloqueo real.
- **Alcance:** exigir que `format` sea la orden (inicio de orden, tras `sudo`, u operando de `cmd /c`/`start`/`call`/`&`) en lugar de ampliar la lista de excepciones; texto entre comillas y heredocs no cuentan como orden. Paridad JS/Go con las sondas de la auditoría del 2026-10-21.
- **Hecho cuando:** los cinco ejemplos de #407 y un heredoc que los cite no reciben decisión; formatear una unidad como orden, `Format-Volume` y `Clear-Disk` siguen denegados con los casos actuales; la paridad JS/Go pasa.

### E1.36 — `persistent-data-precision` (OSP-036, #404)

- **Problema:** `contentHits` (`scripts/lib/idd-signals.js`) deriva `persistent-data` de un `writeFile`, `localStorage` o similar añadido en cualquier fichero. En `idd/archive` (122 cambios a v2.148.0), 23 activaciones salen del diff: 14 de tests, 2 de artefactos `.diff`, 1 de un record `.json`, 1 de un `spec.md` y solo 5 de producto. Cada una añade `migration-compat-and-test` y sube el suelo de riesgo a `critical`.
- **Garantía que protege:** obligaciones proporcionales al riesgo real (señales por contenido del paso 4 de E4.6) y el coste de IDD que mide E4.
- **Alcance:** primero medir en las corridas `idd-7` e `idd-agy-6` cuántas activaciones salen de tests o artefactos y qué cuestan; después limitar los patrones de persistencia a ficheros `product` (`classifyPath`) y cubrir por otra vía el cambio de formato persistido de `cli-local`, que hoy solo se detecta por `test/cli.js`.
- **Hecho cuando:** un `writeFile` añadido solo en tests, `.diff`, records o `.md` no deriva la señal; en producto sí; `deriveSignals` sobre las 18 entregas del banco sigue marcando `cli-local` como `critical`.

### E1.37 — `review-receipt-race` (#415)

- **Problema:** `persistReviewReceipt` (`scripts/hooks/subagent-stop.js`) busca el resultado del revisor en `RESULT_FIELDS` y, si no está ahí, en el último mensaje de `agent_transcript_path`. Claude Code ejecuta el hook antes de escribir el mensaje final en la transcripción, así que un revisor reanudado deja el recibo de su respuesta anterior y uno nuevo a veces no deja ninguno. Si el recibo es de un resultado que `ospec review record` rechaza, no hay salida legítima. En E1.35 pasó dos veces: un `cites` en forma de cadena y una cita fuera de rango. También se vieron límites que el `result_contract` no dice: `cites` es una lista y cada `regression.evidence` tiene un máximo de 500 caracteres.
- **Garantía que protege:** la atestación de `trust-review` (OSP-029) sin tener que borrar `.ospec/review-receipts/` a mano.
- **Alcance:** leer `last_assistant_message` antes que la transcripción, en JS y en el binario Go; no escribir un recibo que pueda quedar viejo; una salida legítima cuando el recibo es de un resultado rechazado; y que el `result_contract` declare sus límites de formato o que el CLI los normalice.
- **Hecho cuando:** un revisor reanudado deja el recibo de su respuesta corregida, uno nuevo deja el suyo aunque la transcripción vaya por detrás, un test reproduce la carrera, y ningún camino de `trust-review` exige borrar recibos a mano.

### E1.38 — `persistent-data-touched-writer` (#416)

- **Problema:** desde E1.36, un fichero de producto cambiado deriva `persistent-data` si escribe en cualquier parte del fichero, aunque el diff no toque la escritura y aunque escriba solo la salida del build. Como la señal viene del diff, `ospec record retract` la rechaza. En E1.35 salió por el `appendFileSync` del registro de tokens de `pre-tool-use.js`, que el cambio no tocaba.
- **Garantía que protege:** obligaciones proporcionales al riesgo real, sin tener que presentar como test de migración algo que no lo es.
- **Alcance:** contar el «ya escribía» solo cuando el diff toca la escritura o su flujo de datos; no contar las escrituras al directorio de build; valorar una retirada con respuesta del usuario que quede registrada.
- **Hecho cuando:** editar una constante de un fichero que ya escribía no deriva la señal; un script que solo escribe en `dist/` no la deriva o queda excluido de forma documentada; el escenario del import que llega a un módulo que escribe sigue pasando; un test reproduce el caso.

### E1.39 — `disk-rule-residual-forms` (seguimiento de E1.35)

- **Problema:** la cuarta revisión de confianza de E1.35 dejó dos avisos. El valor de un flag de barra no admite `\` ni `@`, así que `runas /user:DOMINIO\usuario "format D:"` y `/user:a@b` no se deniegan. Tampoco se reconoce la comilla doble de cmd delante de una ruta (`cmd /c ""C:\…\format.com" D: /q"`). La fila del contrato no los menciona.
- **Garantía que protege:** la regla de disco sin huecos frente a la regla anterior fuera de los límites escritos.
- **Alcance:** admitir `@` y una `\` que no deletree un envoltorio (una `\` sin más daría una segunda lectura con ruta más nombre en `/user:a\sudo`), la comilla doble de cmd sin dar a `""` una segunda lectura, o escribir las dos formas como límite; actualizar la fila del contrato.
- **Hecho cuando:** las tres órdenes se deniegan en JS y en Go o figuran como límite en el contrato, y la búsqueda de trozos repetidos y el fuzz por crecimiento siguen sin casos lentos en los dos motores.

### E1.40 — `diff-signal-retract-dead-end` (#418, seguimiento de E1.38)

- **Problema:** una señal registrada con `source: diff` no se puede retirar cuando el diff deja de derivarla. `retract` la rechaza por venir del diff, `retract --answer` porque `diffConfirmation` ya no la ve, y `withdraw` mientras una señal activa deriva la obligación. La segunda revisión de confianza de E1.38 lo encontró con `persistent-data`: retirada con respuesta, vuelta por una escritura nueva y otra vez cubierta al quitarla. Le pasa igual a cualquier señal `diff` cuyo diff se revierte.
- **Garantía que protege:** que toda obligación pendiente tenga una salida legítima, sin rebajar la que el diff sí confirma.
- **Alcance:** permitir la retirada con razón de una señal `diff` que el diff actual no deriva, o que `ospec check` la desactive con un registro, sin romper REQ-idd-006 para las señales declaradas.
- **Hecho cuando:** una señal `diff` que el diff no deriva se retira con su razón y su obligación queda `withdrawn`; una que sí deriva se sigue rechazando; hay tests con `persistent-data` y con `public-contract`.

### E1.41 — `rules-engine-unicode-parity` (seguimiento de E1.39)

- **Problema:** Go compila las reglas de `internal/rules/rules.json` con regexp2 sin opciones, donde `\w`, `\d` y `\b` son Unicode; en JS son ASCII. La revisión de confianza de E1.39 lo encontró con `runas /user:CORP\Zoë "format D:"`, que Go deniega y JS deja pasar. `parity-contract.test.js` compara el texto de los patrones, no lo que deciden.
- **Garantía que protege:** que los dos motores tomen la misma decisión con la misma orden.
- **Alcance:** compilar en Go con `regexp2.ECMAScript` (o una opción equivalente) para que las clases sean ASCII como en JS, o pasar JS a Unicode en las reglas donde importe, y probar la decisión con entradas no ASCII en los dos motores.
- **Hecho cuando:** un mismo corpus con letras no ASCII da la misma decisión en JS y en Go para las 19 reglas, y la fila de la regla de disco deja de nombrar ese límite.

### Ítems de la auditoría del 2026-10-25 frente a gentle-ai

Origen y evidencia: [auditoría del 2026-10-25](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md). Los de E1.42 a E1.47 corrigen defectos verificados (B1–B9) y van primero, con E1.53 detrás de E1.44. Los de E1.48 a E1.52 buscan ventaja en defectos donde ni ospec ni gentle-ai llegan hoy. Todos siguen la regla multi-target de [Estado y orden](#orden-recomendado-de-trabajo).

### E1.42 — `idd-catalog-single-source` (B1)

- **Problema:** el catálogo IDD que mantiene Go a mano (`internal/iddsession/iddsession.go`) no conoce la señal `untested-product`, la obligación `boundary-tests` ni el gate `review-limit`, que JS añadió en `56593a73`. `validPlan` descarta entonces el estado entero. Stop y PreCompact escriben «sin cambio activo» en cuanto un cambio deriva cualquiera de los tres, mientras que el fallback JS da el paso correcto.
- **Garantía que protege:** reanudar desde disco (escenario `deterministic-resume`) con la misma decisión en los dos motores.
- **Alcance:**
  - Un catálogo JSON único que emite `idd-contract.js` y que Go embebe, como ya pasa con `internal/rules/rules.json`. Recoge señales, obligaciones, tipos de evidencia, gates, orden de trabajo y `how`.
  - Un test falla si el JSON no está al día.
  - Go deja de mantener sus propias listas.
- **Targets:** los 7. El binario Go lo usan los seis targets con hooks de comando, y OpenCode llega a él por el launcher.
- **Hecho cuando:**
  - un cambio con `untested-product` y `review-limit` abierto da el mismo paso en Go y en JS, y el golden de `iddsession` lo fija;
  - añadir una señal en JS sin regenerar el JSON rompe un test.

### E1.43 — `close-revalidates-state` (B2)

- **Problema:** `canClose` (`scripts/lib/idd-contract.js`) solo mira `pending` y `open`. Un `state.yaml` editado a mano con `checks-pass: withdrawn` se archiva, aunque el CLI rechaza ese mismo withdraw (`canWithdraw`). Ningún hook impide escribir el estado.
- **Garantía que protege:** el cierre por evidencia (principio 3) y que el estado sea del CLI.
- **Alcance:**
  - `close` revalida con las mismas reglas que los comandos: ningún `withdrawn` que una señal activa siga derivando, y cada `satisfied` respaldado por su evidencia. Esa evidencia es un run con exit 0 sobre el árbol del último check, un par rojo→verde o una review.
  - PreToolUse deniega Write y Edit sobre `idd/*/state.yaml`, `idd/archive/**` y los recibos.
  - Sin criptografía: la clave la leería el mismo usuario que corre el modelo.
- **Targets:**
  - La revalidación vale en los 7.
  - El deny va en Claude, Codex, VS Code, Copilot, OpenCode y Antigravity.
  - Cursor no tiene hook antes de editar un fichero y se queda solo con la revalidación, declarado en `validate-cursor.js`.
- **Hecho cuando:**
  - el estado editado de la auditoría no cierra y el rechazo nombra la obligación;
  - en los seis targets con hook previo, un Write sobre `state.yaml` se deniega;
  - un cambio legítimo cierra igual que hoy.

### E1.44 — `ceremony-only-rises` (B3, B6, B7 y B9)

- **Problema:** el modelo puede bajar la ceremonia sin que nada lo contraste.
  - `boundary-tests` se cumple con los tests que ya existían (`scripts/lib/idd-check.js`).
  - Una cita de `open-facts` vale con cualquier línea con letras (`scripts/lib/idd-facts.js`).
  - Cambiar `checks:` por `true` satisface `checks-pass`.
  - `--kind refactor` o `docs` no se contrasta con el diff.
- **Garantía que protege:** que las obligaciones salgan del impacto real (principio 2). El modelo solo puede subir la ceremonia, nunca bajarla.
- **Alcance:**
  - `boundary-tests` exige un test tocado en el diff.
  - Una cita debe caer en un fichero del plan, en documentación o en la petición, nunca en un manifiesto.
  - Si `checks` difiere del commit base, se abre un gate `checks-changed` que se resuelve con la respuesta del usuario.
  - `check` rechaza un `kind docs` cuyo diff toca producto y un `refactor` que borra líneas de un contrato, con el `how` para volver a registrar la intención.
- **Targets:** los 7 (CLI).
- **Hecho cuando:**
  - los cuatro casos reproducidos en la auditoría se rechazan con su motivo;
  - los tests de los cambios legítimos siguen en verde.

### E1.53 — `config-only-rises` (seguimiento de E1.44)

- **Problema:** E1.44 contrasta con la base del cambio solo los `checks` de `idd/config.yaml`. `strict_tdd`, `impact` (`exclude`, `defaults`, las rutas de cada señal) y `contracts` se leen del árbol de trabajo, y `idd/` queda fuera del diff. La trust review de E1.44 lo encontró: añadir `impact.exclude` sobre las rutas de auth deja de derivar `security-boundary`, y `diffConfirmation` lee los mismos patrones, así que la señal derivada se puede retirar y `trust-review` nunca corre. Lo mismo pasa con `strict_tdd: false` o `contracts.defaults: false`.
- **Garantía que protege:** que lo que declara el modelo no baje la ceremonia (principio 2), también desde la configuración.
- **Alcance:**
  - `check` y `close` comparan `strict_tdd`, `impact` y `contracts` con los de la base, como `checks` en `checks-changed`, y una diferencia pide la respuesta del usuario: el mismo gate con los valores que aprueba, o uno propio.
  - Decidir si un cambio que solo sube la ceremonia (una ruta de impacto nueva, `strict_tdd: true`) también pregunta.
  - Escribir en REQ-idd-014 que el límite de E1.44 queda cerrado.
  - Dos residuos de las trust reviews de E1.44, que el usuario dejó aquí el 2026-10-26:
    - `contract-spec-and-test` se satisface con un `ospec check --base` más antiguo, que pone en el diff documentos y tests de commits anteriores. Es anterior a E1.44, que solo lo cerró para `boundary-tests` (`close` relee los tests contra la base del cambio).
    - `classifyPath` solo reconoce como producto las extensiones de `PRODUCT_EXT`, y la documentación gana a cualquier ruta bajo un `docs/` anidado. Un cambio `docs` que toca `.c`, `.swift`, `.sh` o `src/docs/handler.py` no se rechaza ni deriva `untested-product`. Ampliar la lista o escribirla en REQ-idd-012.
  - Tres avisos de la cuarta trust review de E1.44, que el usuario dejó aquí el 2026-10-26:
    - con `git config diff.mnemonicPrefix` (cabeceras `c/` y `w/`), `diff.srcPrefix` o un `.gitattributes` con `-diff` o `binary`, `readGitDiff` no trae líneas de los ficheros versionados. Quedan ciegos el contraste de B9, los tests de B3 y las señales por contenido (`persistent-data`, `public-contract`); se reprodujo. Forzar `--src-prefix=a/ --dst-prefix=b/` y `--text`, con un test por ajuste;
    - una sola línea de comentario en un test, o un fixture bajo `test/`, cumple `boundary-tests` y evita `untested-product`;
    - subir a `feature` repitiendo una pregunta ya respondida no reabre `open-facts`, como sí hace una feature registrada de cero, y la subida puede reescribir `intent.request`.
- **Targets:** los 7 (CLI). El catálogo de Go se regenera si cambia algún gate.
- **Hecho cuando:**
  - un `impact.exclude` nuevo sobre rutas de `security_boundary` no deja cerrar sin la respuesta del usuario;
  - `strict_tdd: false` frente a una base con `true` tampoco;
  - un cambio sin diferencias de configuración cierra igual que hoy.

### E1.45 — `cli-one-word-invocation` (B5)

- **Problema:** los siete targets dicen que `ospec` es `node "<ruta>/scripts/ospec.js"`.
  - El modelo lo guarda en una variable, y en zsh `$O` no parte la palabra: exit 127 en las 18 ejecuciones de `idd-7`.
  - `next_step` no lleva comando para `resolve-gate`, `close` ni `choose-change`.
  - Solo unos 5 de 138 rechazos dicen cómo salir (`how`), y un error de uso vuelca el USAGE entero.
  - Resultado: el agente lee el código del CLI, con una mediana de 17 lecturas por ejecución en agy.
- **Garantía que protege:** que el protocolo se pueda seguir sin leer el código del CLI (principio 4). Mueve la fila de tokens por ejecución.
- **Alcance:**
  - Un shim `bin/ospec` (POSIX) y `bin/ospec.cmd` (Windows) junto al runtime de cada target. La skill nombra su ruta absoluta como una sola palabra.
  - `next_step.command` literal en todas las acciones, con el comando real del último rojo en lugar de `"<test>"`.
  - Un error de uso imprime solo la línea del subcomando.
  - Un test recorre los rechazos y exige `how` o una marca `by-design`.
- **Targets:** los 7. El shim se prueba en bash, zsh, fish, PowerShell y cmd, también con una ruta con espacios.
- **Hecho cuando:**
  - en los siete builds la skill nombra una ruta de una sola palabra que existe y se ejecuta en los cinco shells;
  - cada `next_step` tiene `command`;
  - el test de rechazos pasa sin baseline.

### E1.46 — `state-durability`

- **Problema:**
  - `atomic-write.js` escribe en un temporal de nombre fijo y no hace fsync; Go usa CreateTemp, también sin fsync.
  - El lock se reclama por mtime a los 5 s, sin token de dueño, y al soltarlo se borra aunque ya sea de otro.
  - Un estado ilegible deja el cambio bloqueado (`state-unreadable`) sin ninguna salida.
- **Garantía que protege:** estado en disco y reanudación (escenario `deterministic-resume`).
- **Alcance:**
  - Temporal único y fsync del fichero y del directorio.
  - Token de dueño (pid y nonce) que se comprueba antes de soltar el lock, y heartbeat del mtime mientras dura la operación. En JS y en Go.
  - `ospec doctor` aparta un estado ilegible como `*.corrupt`, con lista blanca.
  - Residuos de la cuarta trust review de E1.43, que el usuario dejó para aquí el 2026-10-26:
    - el guard de PreToolUse reconoce una escritura por el verbo del nombre, así que un `copy_file`, `append_file` o `save_file` de una MCP de terceros no se deniega;
    - REQ-hooks-029, `docs/harness-runtime.md` y `docs/target-capabilities.md` deben decir que `close` solo revalida el estado de un cambio abierto, y que para `idd/archive/**` y `.ospec/review-receipts/**` el único control es el hook previo.
- **Targets:** los 7.
- **Hecho cuando:**
  - un test con dos procesos concurrentes no pierde ninguna escritura;
  - un lock reclamado no lo borra su dueño anterior;
  - un estado corrupto se aparta con `doctor` y el cambio se puede reanudar.

### E1.47 — `memory-loop-visible` (B8)

- **Problema:**
  - `ospec close` en texto solo dice «N knowledge record(s) … (see --json)» (`scripts/ospec.js`), y los agentes no usan `--json`: en `idd-7`, 0 de 13 `mem_save` llevan un tema `knowledge/*`.
  - La búsqueda previa a los hechos abiertos aparece en 3 de 18 ejecuciones.
  - El protocolo genérico de Engram («guarda tras cualquier decisión») compite con el de ospec.
- **Garantía que protege:** memoria con procedencia y sin autoridad (ADR 0006).
- **Alcance:**
  - La salida en texto de `close` lista `topic | title` de cada registro.
  - `record intent` devuelve `memory_query` como pista que no bloquea: las palabras de la petición más los componentes y ADR que el CLI ya calcula.
  - `references/memory-loop.md` dice que, durante un cambio IDD, los registros de `close` sustituyen al guardado genérico.
  - El CLI sigue sin leer la memoria.
- **Targets:** los 7. Engram se configura en los siete; sin herramientas de memoria, nada cambia.
- **Hecho cuando:**
  - un `close` en texto muestra los temas, y un test lo fija;
  - `record intent` devuelve la consulta;
  - sin memoria, el flujo no cambia.

### E1.48 — `base-counterproof`

- **Problema:** el rojo acepta cualquier fallo, incluido `test -f marker`, y nada demuestra que el test detecte el cambio. gentle-ai pide un check diferencial contra la base, pero solo en prosa, y con Gemini lo hizo 0 de 18 veces.
- **Garantía que protege:** un test que falla cuando el comportamiento está mal («Tests by risk» de la skill `idd`).
- **Alcance:**
  - Al registrar el verde de `repro-test` o `tdd-red-green`, y al satisfacer `boundary-tests`, el CLI monta un worktree temporal con el producto de la base y los tests del candidato.
  - Ejecuta el mismo comando y exige que falle. Un fallo de import cuenta como rojo válido.
  - Corre con timeout y fuera del lock. Sin mutation testing.
- **Targets:** los 7 (CLI). Se prueba en Windows con rutas largas y en un repositorio sin commits, donde la contraprueba se omite con un aviso.
- **Hecho cuando:**
  - el `repro-test` falso y la feature sin test de la auditoría no cierran;
  - un test real cierra con un run extra registrado como `counterproof`;
  - E4.14 mide el coste extra.

### E1.49 — `gate-turn-fence` (#399, #343)

- **Problema:** con Gemini, el agente resolvió `open-facts` con `--source user` en el mismo turno en que se abrió, con respuestas que nadie había dado, y eso produjo la regresión `bugfix/page-below-one`. El CLI no puede saber quién contesta (E1.29).
- **Garantía que protege:** aprobaciones solo desde respuestas explícitas (principio 8).
- **Alcance:**
  - El gate guarda en qué turno se abrió, y el hook de fin de turno de cada host incrementa un contador local en `.ospec/`.
  - `--resolve --source user` sin un fin de turno posterior a la apertura se registra como `user-unverified`, y `close` lo muestra. No bloquea.
  - Si el banco muestra respuestas inventadas después de un fin de turno, el siguiente paso es exigir un fragmento literal del prompt del usuario.
- **Targets:**
  - Fin de turno en Claude, Codex y VS Code (`Stop`), Copilot (`agentStop`), Cursor (`stop`) y Antigravity (`Stop`).
  - OpenCode no tiene hoy ese evento cableado. Se verifica `session.idle` en su plugin; si no sirve, en OpenCode toda respuesta queda `user-unverified`, declarado en `validate-opencode.js`.
- **Hecho cuando:**
  - en cada target, un gate resuelto en el mismo turno queda `user-unverified` y uno resuelto después de un fin de turno queda `user`;
  - E4.6 lo mide en agy.

### E1.50 — `content-security-signal`

- **Problema:** `security-boundary` solo sale de las rutas (`scripts/lib/idd-impact.js`). Un `eval`, una consulta SQL concatenada o un `exec` con entrada externa fuera de `auth/` no deriva ninguna review.
- **Garantía que protege:** review independiente de confianza en las fronteras de seguridad.
- **Alcance:**
  - Sinks (CWE) por lenguaje sobre las líneas añadidas a código de producto, fuera de tests, como fuente `diff` de `security-boundary`. Solo la respuesta del usuario, atada a los sinks que vio, la retira, como `persistent-data` y `public-contract` por contenido. El texto decía «unas 20 expresiones» y «con una razón, como las demás señales»; lo corrigieron las respuestas del 2026-11-06.
  - `--security` en `signals` para declararla a mano.
  - Sin clasificador con LLM.
- **Targets:** los 7 (CLI).
- **Hecho cuando:**
  - un corpus de sinks por stack deriva la señal, y ni los comentarios ni los tests la derivan;
  - queda publicada su tasa de falsos positivos sobre los diffs de `idd/archive/` de este repositorio.
- **Respuestas del usuario (2026-11-06, gate `open-facts`, las recomendadas):**
  - El catálogo adapta el de gentle-ai (`internal/reviewtransaction/risk_dangerous_sink.go`, MIT), con su aviso de copyright en `scripts/lib/idd-sinks.js`, y añade SQL concatenado o interpolado y el `exec` de Node con un comando compuesto, que el problema nombra y gentle-ai no trae. Cada expresión se filtra por la extensión del fichero. Cuenta cualquier código de producto fuera de `impact.exclude`, los build scripts incluidos.
  - Solo se salta la línea que es entera un comentario en el lenguaje de su fichero; el resto se compara entera, así que el `//` de una URL no corta nada.
  - Solo la respuesta del usuario, atada a los hits, retira la señal; una razón del agente no basta.
  - Un fichero que gana un sink después de aprobar la revisión de confianza la deja desfasada, como uno bajo una ruta de seguridad.
- **Tasa de falsos positivos (2026-11-06):** para cada uno de los 198 cambios de `idd/archive/`, el diff entre su base y el commit que añade su carpeta al archivo, con los patrones actuales de `idd/config.yaml`. Ninguno deriva la señal por contenido: 0 falsos positivos en 26 347 líneas añadidas a 171 ficheros de producto. El catálogo sí encuentra sinks reales en el árbol (`execSync` con un comando interpolado en scripts de `openspec/changes/archive/` y en tests, que no cuentan), así que el cero viene de un repositorio que no añade sinks, no de un catálogo ciego. Acota los falsos positivos; la detección la mide E4.18.

### E1.51 — `open-change-nudge`

- **Problema:**
  - El Stop de ospec devuelve siempre `continue` (`internal/hooks/stop.go`).
  - SessionStart no aporta nada de IDD, porque exige `openspec/config.yaml` (`internal/store/store.go`).
  - Un cambio puede quedarse sin `close`, y la sesión siguiente no lo ve.
- **Garantía que protege:** que un cambio solo esté hecho tras `close`, y la reanudación desde disco.
- **Depende de:** E1.57 `idd-change-abandon`. Sin una salida para un cambio sustituido, el nudge pediría continuar uno que no se puede cerrar.
- **Alcance:**
  - Stop pide continuar una sola vez por cambio y huella del árbol, solo si quedan obligaciones pendientes, el árbol cambió en la sesión y no hay ningún gate abierto (un gate abierto es una parada legítima). Respeta `stop_hook_active`.
  - SessionStart inyecta el paso de cada cambio IDD abierto.
- **Targets:**
  - Pedir continuar: bloqueo en Claude, Codex y VS Code; `followup_message` en Cursor. En Copilot, Antigravity y OpenCode se verifica si su evento de fin de turno puede pedirlo; si no, queda como aviso.
  - Inyección al inicio: en los seis targets con evento de sesión; en Cursor, en el primer `beforeSubmitPrompt`.
- **Hecho cuando:**
  - la matriz por target (bloquea, sigue o avisa) queda fijada en los validadores y probada;
  - nunca hay dos peticiones de continuar para el mismo árbol.
- **Corregido el 2026-11-17, al abrir el cambio:** según la documentación y el código de las versiones instaladas, Copilot CLI, Antigravity y OpenCode también pueden pedir que el agente siga, así que ningún target se queda en aviso. Copilot CLI bloquea con `decision: "block"`, Antigravity solo atiende `decision: "continue"` y OpenCode no tiene respuesta de hook, así que es su plugin el que manda la razón como prompt. Codex descarta la respuesta entera si lleva una clave que no conoce, y VS Code solo lee la decisión dentro de `hookSpecificOutput`. Cursor admite `additional_context` en `beforeSubmitPrompt`.
- **Entregado en v2.180.0:** `scripts/hooks/lib/idd-nudge.js` e `internal/hooks/iddnudge.go` (REQ-hooks-034).
  - La huella cubre HEAD, el diff binario, los no rastreados y el estado de cada cambio abierto, sin `idd/<cambio>/` ni `.ospec/`, y se guarda en `.ospec/idd-nudge.json`: con qué huella empezó cada sesión y qué huellas se pidieron ya.
  - Piden seguir los pasos `declare-plan`, `satisfy-obligation` y `close`; no lo hacen `resolve-gate` ni `configure-checks`, y tampoco el turno que ya continúa una petición. Una sesión sin huella inicial la registra en su primer Stop. `DISABLE_IDD_NUDGE=true` lo apaga todo.
  - El lanzador traduce la petición y el contexto para cada host. VS Code y Copilot llevan `--host` en sus comandos, que exigen sus validadores, y los validadores de Codex, Antigravity, Cursor y OpenCode exigen su parte de la matriz.
  - Los casos compartidos de `internal/testdata/idd-nudge/` fijan la misma huella, las mismas respuestas y el mismo registro en Node y en Go. Go aprende de paso el paso `ask-open-facts` de E1.75, que su versión del siguiente paso no conocía.
  - Verificado en vivo en Claude Code 2.1.325: el modelo recibe los cambios abiertos al empezar, y el Stop le hace seguir una vez. En OpenCode 2.0.32 (`opencode run --standalone`), el modelo recibe los cambios abiertos y el Stop pide seguir en un turno real; el turno de continuación no se observó, porque `opencode run` termina tras el primero. En Codex y Copilot CLI no había sesión iniciada; `cursor-agent -p` no ejecuta ningún hook; Antigravity solo lee hooks globales y VS Code necesita la interfaz, así que no se probaron. Quedan «sin verificar en vivo» en `docs/target-capabilities.md`.

### E1.52 — `review-frozen-tree`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Comprobar la identidad del árbol y la procedencia del recibo. E1.199 trata la falta de cobertura. La ausencia de recibo por sí sola no prueba que el rol nunca arrancara.
- **Problema:**
  - El revisor de confianza lee el árbol vivo aunque la petición esté congelada.
  - Una review sin recibo se acepta como `relayed` con un aviso (`scripts/lib/idd-review.js`): en la auditoría, un JSON inventado con el `request_digest` copiado quedó `approved`.
  - Solo el hook Node de `SubagentStop` escribe recibos, y solo lo ejecutan Claude Code y Codex (REQ-hooks-027); Codex sin verificar en vivo. Un host con el binario nativo no escribe ninguno, y el agente principal puede escribir el mismo fichero por shell, así que un recibo sube el listón pero no es prueba.
  - Queda código de linaje sin uso en `scripts/lib/review-lineage.js`: `startK7ReviewLineage` y `createSuccessor` solo los usan fixtures, y `migrateReviewLineage` solo tests. `beginSliceCorrection` sí se usa: lo llama `beginCorrection` en la remediación v2.
- **Garantía que protege:** review independiente con hallazgos congelados.
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.5): E1.160 ya deniega escribir `.ospec/review-receipts/` por shell. El hueco que queda es el de los cinco hosts sin `SubagentStop`, donde el resultado entra siempre como `relayed`, y el de una revisión que no llegó a lanzarse.
- **Depende de** la paridad de hooks de PR5. La preferencia por la transcripción del subagente ya está cubierta por [la proyección de PR4b](../../idd/archive/2026-11-09-sdd-envelope-projection/change.md) y REQ-hooks-033.
- **Alcance** (recomendación del 2026-11-03, que el cambio confirmará con el usuario):
  - `review record` y `review validate` comprueban que las rutas candidatas del árbol vivo siguen teniendo los blobs congelados. Se descarta materializar el árbol en un directorio temporal: en Claude, leer fuera del repositorio pide permisos.
  - En los hosts con recibo, `relayed` no satisface `trust-review` salvo con respuesta del usuario; antes se verifica Codex en vivo.
  - Se borra el código de linaje que solo usan fixtures y tests, tras comprobar cada uso.
- **Targets:** recibos en Claude y Codex. VS Code, Copilot, Cursor, OpenCode y Antigravity siguen con `relayed` y aviso, declarado en sus validadores.
- **Hecho cuando:**
  - el JSON inventado de la auditoría no satisface `trust-review` en Claude ni en Codex;
  - una ruta candidata que cambia entre `review start` y `review record` rechaza el resultado;
  - los tests de linaje siguen en verde sin el código borrado.
- **Corregido el 2026-11-06:** el texto decía que había recibos en VS Code y Copilot, que `review start` materializaba el árbol y que `beginSliceCorrection` no se usaba.

### E1.54 — `lock-reclaim-rename` (residuo de E1.46)

- **Problema:**
  - Desde E1.46 el lock guarda el token de su dueño, que lo refresca cada segundo, así que solo caduca el de un dueño muerto o detenido. Pero reclamarlo sigue siendo mirar su mtime y borrarlo (`reclaimStaleLock` en `scripts/lib/ospec-state.js`, `tryLock` en `internal/store/store.go`).
  - Si dos procesos reclaman a la vez el mismo lock caducado y uno se detiene entre mirarlo y borrarlo, puede borrar el lock que el otro acaba de crear y los dos se creen dueños. El token antes de escribir lo detecta casi siempre (`lock-lost`); queda la ventana en que la comprobación del otro llega antes del borrado y su escritura se solapa con la lectura del primero.
  - El efecto es perder un registro del estado, no corromperlo: el renombrado es atómico y `ospec check` vuelve a calcular la evidencia.
- **Garantía que protege:** estado en disco y reanudación (escenario `deterministic-resume`).
- **Depende de:** E3.7, por orden del usuario del 2026-12-09: prioridad baja, al final del bloque C.
- **Alcance:**
  - Quien reclama renombra el lock caducado a un nombre propio, comprueba que es el que juzgó caducado (token y mtime) y lo borra.
  - Si se llevó un lock recién creado, lo devuelve con `link`, que falla si ya existe otro; en ese caso el dueño de ese lock acaba en `lock-lost`.
  - En JS y en Go, con su biblioteca estándar (ADR 0010).
  - Descartado: los locks del sistema operativo (`flock`, `LockFileEx`) se liberan solos al morir el proceso, pero Node no tiene `flock` y el `syscall` de Go no trae `LockFileEx` en Windows, así que exigirían dependencias.
- **Targets:** los 7 (el lock es del CLI y de los hooks).
- **Hecho cuando:**
  - un test simula el proceso detenido entre mirar y borrar, y ningún lock fresco se pierde ni se escriben dos estados a la vez;
  - en un sistema de ficheros sin enlaces duros (FAT, exFAT, algunas unidades de red) el fallo de `link` termina en `lock-lost`, nunca en dos dueños.

### E1.55 — `atomic-write-concurrent-rename` (residuo de E1.46)

- **Problema:**
  - En Windows, renombrar sobre un destino que otro proceso está sustituyendo falla con `EPERM`. Entonces `writeFileAtomic` (`scripts/lib/atomic-write.js`) aparta el destino a `<destino>.bak`, renombra su temporal y borra el `.bak`. Ese `.bak` es el mismo para todos los escritores.
  - Si dos escritores del mismo fichero entran a la vez en ese fallback, uno puede apartar el destino justo antes que el otro, y el segundo recibe `ENOENT` y su escritura falla. Así falló en `main` tras v2.158.0 el test de 20 escritores sin lock (run [40428047045](https://github.com/Snakeblack/ospec-workflow/actions/runs/40428047045)): `ENOENT: … rename 'state.yaml' -> 'state.yaml.bak'`, en `atomic-write.js:118`.
  - Volvió a fallar igual en la PR [#442](https://github.com/Snakeblack/ospec-workflow/pull/442), que solo cambiaba documentación (run [40431186194](https://github.com/Snakeblack/ospec-workflow/actions/runs/40431186194)), y pasó al relanzar el job: dos fallos en las cuatro ejecuciones de ese shard de Windows desde v2.158.0.
  - Desde E1.46 cada escritor tiene su temporal, pero solo el estado IDD (`scripts/lib/ospec-state.js`) se escribe bajo el lock. Otros escritores, como los hooks `stop.js` y `pre-compact.js`, no toman ninguno.
- **Garantía que protege:** estado en disco y reanudación (escenario `deterministic-resume`), y la puerta «publicar solo con CI verde» de E1.30.
- **Alcance** (lo cambió el usuario el 2026-10-27, al abrir el cambio):
  - `writeFileAtomic` deja de apartar el destino a `.bak`. Si Windows rechaza el rename del temporal (`EPERM`, `EEXIST`), espera y reintenta el mismo rename, hasta 8 intentos con una espera que empieza en 10 ms y se dobla (1,27 s como mucho). Agotados, la escritura falla, borra su temporal y el destino conserva el contenido anterior.
  - El `WriteFileAtomic` de Go (`internal/store/store.go`) reintenta igual.
  - `recoverOrphanBak` (JS y Go) no cambia: recupera el `.bak` que dejen versiones anteriores. `renameWithFallback` tampoco, porque en Windows renombrar sobre un directorio existente falla siempre, no de forma transitoria.
  - Descartado: un `.bak` propio de cada escritor, el alcance anotado al principio. Arreglaba el `ENOENT`, pero apartar el destino no es atómico: entre apartarlo y renombrar el temporal, el destino no existe para un lector. Además, renombrar un destino que otro tiene abierto falla igual que sustituirlo, así que apartarlo no añadía nada.
- **Targets:** los 7 en Windows (`writeFileAtomic` es del CLI y de los hooks).
- **Hecho cuando:**
  - un test fuerza el `EPERM` y el `ENOENT` intercalados sin depender del planificador de Windows, y cada escritura termina entera o falla sin perder el contenido anterior ni dejar ficheros;
  - el test de los 20 escritores pasa 20× en un runner Windows.
- **Entregado en v2.158.2:** `renameOver` (`scripts/lib/atomic-write.js` e `internal/store/store.go`) reintenta el rename hasta 8 veces, con una espera que empieza en 10 ms y se dobla, y nunca aparta el destino. Un test sujeta con compuertas a dos escritores para que el segundo encuentre el destino ya apartado. En rojo daba el mismo `ENOENT` que en CI, en Linux y sin depender del planificador. En la run [40495412302](https://github.com/Snakeblack/ospec-workflow/actions/runs/40495412302) de `windows-latest`, el test de los 20 escritores falló 4 de 20 veces con el código de `main` y el TEMP en NTFS, y 0 de 20 con el arreglo, en NTFS y en Dev Drive. `go test -count=20` de `WriteFileAtomic` pasó en los dos.

### E1.56 — `bench-browser-keyring`

- **Problema:**
  - Tras algunos arranques de la máquina, el Chromium headless de los checks del banco (`scripts/evals/bench/browser.js`) no carga ninguna página http, tampoco de `127.0.0.1`. Antes de su primera petición pide al llavero del escritorio, por D-Bus, la clave con la que cifra las cookies, y el llavero no responde. Los checks de `checks-greenfield.test.js` fallan en local con `the page did not finish loading`, y `ospec check` no pasa. En CI no se ve, porque un runner sin escritorio usa el almacén básico.
  - Cuando una navegación no responde, `open()` y `reload()` dejan el plazo de carga rechazado sin que nadie lo espere. Node termina el check runner antes de que cierre su navegador y borre su perfil: una ejecución del fichero dejó unos 330 procesos y 33 perfiles de 149 MB en `/tmp`, y el 2026-10-27 llegaron a 13 GB.
- **Garantía que protege:** que `ospec check` pase en local con el código correcto, y que un check del banco falle con su error y sin fugas.
- **Alcance:**
  - El navegador arranca con `--password-store=basic` (Linux) y `--use-mock-keychain` (macOS), como Puppeteer; cada plataforma ignora la opción de la otra. El perfil es desechable, así que sus cookies no necesitan el llavero.
  - `open()` y `reload()` esperan a la vez la carga y el comando, así que el plazo de carga termina el check con su error y el runner cierra el navegador.
- **Targets:** ninguno; es del banco.
- **Hecho cuando:**
  - con el llavero del escritorio sin responder, los checks de `checks-greenfield.test.js` pasan en local y no queda ningún navegador ni perfil;
  - un test fija las dos opciones del arranque y otro que una navegación sin respuesta falla con `the page did not finish loading`, sin un rechazo sin gestionar.
- **Entregado en v2.158.1:** `BROWSER_FLAGS` (`scripts/evals/bench/browser.js`) lleva `--password-store=basic` y `--use-mock-keychain`, y `open()` y `reload()` esperan con `Promise.all` la carga y el comando. En rojo, con el llavero de la máquina sin responder, fallaban los 32 checks de Chromium del corpus greenfield y quedaban 330 procesos huérfanos; en verde pasan sin dejar navegadores ni perfiles.

### E1.57 — `idd-change-abandon` (#409)

- **Problema:**
  - Un cambio IDD solo termina con éxito: `ospec close` lo archiva en `idd/archive/` y exige todas sus obligaciones. No hay salida para un cambio sustituido por otro, descartado o abierto por error, y el CLI no tiene `abandon`, `discard` ni `cancel` (`ospec --help`).
  - `ospec record withdraw` da `withdraw-refused` mientras una señal activa deriva la obligación (`canWithdraw` en `scripts/lib/idd-record.js`), que es lo normal en un cambio real. La skill `idd` prohíbe mover o borrar nada de `idd/` a mano.
  - Caso real (2026-10-23): un cambio con `trust-review` y `living-doc` pendientes, cuyo trabajo ya se había entregado bajo otro id. Una sesión lo escondió en `.git/info/exclude` y al final el usuario autorizó borrar la carpeta a mano. E4.8 había dejado fuera de su alcance un comando para abandonar cambios.
  - Segundo caso (2026-10-28, al registrar este ítem): `main` avanzó con #454 y v2.165.1 mientras el cambio estaba abierto en otro worktree. La base de un cambio solo se fija en `record intent` y `close` vuelve a derivar las señales contra ella, así que con `main` integrado el diff arrastraba el código de #454 a un cambio `docs`, y sin integrarlo fallaba el test de tags de `manifest-sync`. El usuario autorizó borrar a mano el cambio sin commitear y abrir otro sobre el `main` nuevo.
- **Garantía que protege:** que un cambio solo esté hecho tras `close` y que nada salga de `idd/` sin el CLI y sin una respuesta explícita del usuario (principio 8). Es la salida que necesita E1.51 `open-change-nudge`, que va detrás.
- **Alcance** (requisitos fijados por el usuario el 2026-10-28; la forma del comando, `ospec abandon` o `ospec close --abandon`, la deciden los open facts del propio ítem):
  - Solo actúa con la respuesta del usuario (`--answer … --source user`, como los gates); sin ella se niega.
  - Archiva el cambio en `idd/archive/<fecha>-<id>/` con `status: abandoned`, su motivo y, si lo hay, el cambio que lo sustituye, sin ejecutar checks ni revisiones y sin exigir obligaciones.
  - `ospec status` y `ospec next` dejan de listarlo como abierto, y `ospec close` sigue exigiendo evidencia a los cambios que se entregan.
  - Sus decisiones no se devuelven como vigentes para la memoria.
  - La skill `idd` nombra la salida. Está a 1 444 B de su techo (E4.3), así que el detalle va a `references/`.
- **Respuestas del usuario (2026-11-15, gate `open-facts`, las recomendadas):**
  - La orden es `ospec abandon --change <id> --reason <texto> [--superseded-by <id>]`, en dos pasos como `record base`: abre el gate `abandon` y el cambio se archiva al resolverlo con la respuesta del usuario; `--cancel` retira la pregunta. Vale para cualquier cambio abierto, también con el intent ambiguo, con otros gates abiertos o sin base.
  - `--superseded-by` es opcional y nombra un cambio distinto que existe, abierto o archivado. El id de un cambio abandonado se puede volver a abrir.
  - El archivo guarda `status: abandoned` y el bloque `abandoned` con la fecha, el motivo y el sustituto; la respuesta y su fuente quedan en el gate resuelto. Las obligaciones, los demás gates, `change.md` y el árbol de trabajo no se tocan; se borra `.ospec/runs/<id>/`.
  - La guía del agente va en `references/approvals.md` y en `ospec --help`; los rechazos de `close` y de `withdraw` no lo sugieren.
  - Una respuesta `user-unverified` archiva igual, con su aviso. Un cambio abandonado se rechaza con `change-abandoned` en `close` y en `abandon`, y `record completes` no lo acepta.
- **Targets:** los 7 (CLI).
- **Hecho cuando:**
  - un cambio abierto con obligaciones pendientes y señales activas pasa a `idd/archive/` como `abandoned`, con su motivo, sin checks ni revisiones;
  - sin la respuesta del usuario, el comando se niega;
  - `status` y `next` no lo listan, y un cambio entregado sigue sin cerrar sin su evidencia;
  - ningún caso necesita tocar `idd/` a mano.

### E1.58 — `contract-content-retract` (#423, seguimiento de E1.38 y E1.40)

- **Problema:**
  - `contractHit` (`scripts/lib/idd-signals.js`) deriva `public-contract` de cualquier documentación cuyas líneas añadidas casen con `CONTRACT_PATTERNS` (etiqueta `API`, `\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/`). Una política de seguridad, un README o un runbook que solo cita una ruta que ya existe recibe `contract-spec-and-test`.
  - La señal llega con `source: diff`, así que `record retract` sin respuesta la rechaza con `signal-confirmed-by-diff`. La retirada con la respuesta del usuario de E1.38 solo cubre `persistent-data` (`contentOnly` en `diffConfirmation`, `scripts/ospec.js`), y E1.40 solo ayuda si se reescribe el texto para que el patrón no case.
  - La auditoría del 2026-10-25 (OSP-040) lo reprodujo con `deriveSignals` de v2.151.0: basta una línea en `SECURITY.md`, `README.md` o `docs/runbook.md`, con `kind: docs` o `feature`. Se detectó en el cambio `security-policy` de retama-landing.
  - Volvió a pasar el 2026-10-28 al registrar este ítem: una línea de ejemplo de esta sección, con un método HTTP y una ruta, derivó `public-contract` del roadmap, y solo se pudo retirar reescribiéndola (E1.40).
- **Garantía que protege:** que una obligación solo salga de `pending` con evidencia o con una razón registrada (REQ-idd-006), y que un cambio de documentación cierre sin tocar un contrato que no le corresponde.
- **Alcance** (opción 1 de la auditoría, fijada por el usuario el 2026-10-28):
  - `public-contract` que solo deriva el contenido de una doc admite `record retract --answer … --source user`. Se generalizan `persistentHits` y la retirada con respuesta de E1.38, atada a los hits `<razón>: <línea>` que vio el usuario.
  - Una línea de contrato nueva o cambiada en la doc devuelve la señal. Si una ruta del diff ya la deriva por patrón, no se retira con respuesta, como en E1.38.
  - Descartado: derivar la señal solo si la ruta no existe en la base, porque obliga a resolver las rutas del producto por framework y es más caro y frágil.
  - Fijado por el usuario el 2026-11-03, al abrir el cambio: una línea de contrato en un documento de contrato (`contracts.documents` o sus patrones base, como `docs/api/**` u OpenAPI) es el contrato mismo y cuenta como una ruta, así que rechaza la respuesta nombrando el documento. La retirada cubre las dos etiquetas de contenido, API y selector.
- **Targets:** los 7 (CLI).
- **Hecho cuando** (un test por caso):
  - una doc que cita una ruta existente se retira con la respuesta del usuario y su obligación queda `withdrawn`;
  - una línea añadida después que cite un endpoint nuevo devuelve la señal;
  - sin `--answer` se sigue rechazando con `signal-confirmed-by-diff`.

### E1.59 — `idd-runtime-review`

- **Problema:** `trust-review` solo mira la confianza: credenciales, permisos y fronteras. Un cambio con concurrencia, transacciones o llamadas externas sin timeout ni reintento no recibe ninguna revisión de su fiabilidad en ejecución, aunque el agente `review-runtime` ya existe para el Quality Review Gate de SDD.
- **Garantía que protege:** revisión independiente de los riesgos de ejecución: red, errores, reintentos, concurrencia y fallos parciales.
- **Depende de:** E1.50, que da el patrón de señal por contenido; E1.52, que congela el árbol que se revisa; E1.79 `risk-level`, del que sale el número de lentes; y E4.18, que da la línea base de detección.
- **Alcance:**
  - El número de lentes sale del nivel de E1.79 (R4 de la comparativa del 2026-11-16): ninguna en `passive`, una en `standard` con señal y las que deriven las señales en `high`. El objetivo es unos pocos miles de líneas sobre `review-lineage.js`, no un motor de transacciones como el de gentle-ai.
  - Señal `runtime-boundary` por contenido en las líneas añadidas a código de producto: concurrencia, transacciones y llamadas externas con reintento o timeout. La simple escritura de datos no la dispara.
  - Obligación aditiva `runtime-review`, sin renombrar `trust-review`. Un solo linaje con `selected_domains` `[trust, runtime]`, que `review-lineage.js` ya admite; `idd-review.js` deja de fijar `LENS` y `REVIEWER`.
  - `review-runtime` entra en `RESULT_LISTS` (`scripts/lib/review-receipt.js`) y en `REPO_SKILLS` (`scripts/configure/install-codex.js`), y el catálogo de `internal/iddsession/catalog.json` cambia con su golden de Go.
- **Targets:** los 7 (CLI); el recibo, donde E1.52 lo deje.
- **Hecho cuando:**
  - un corpus por stack deriva la señal, y la escritura simple de datos no;
  - un cambio con las dos señales recorre un solo linaje con los dos revisores y no cierra sin los dos;
  - una nueva corrida del corpus de E4.18 publica la detección, los falsos positivos y el coste por cambio frente a su línea base.

### E1.60 — `review-refuter`

- **Problema:** un BLOCKER o un CRITICAL del revisor bloquea el cierre tal cual. Un falso positivo cuesta una corrección o una review más, y nada lo contrasta antes de congelarlo. gentle-ai pasa cada hallazgo grave por un refutador.
- **Garantía que protege:** que un hallazgo congelado solo bloquee con evidencia que aguanta una refutación.
- **Depende de:** E1.59.
- **Alcance:**
  - Un agente de solo lectura hace una pasada por linaje sobre los BLOCKER y CRITICAL fusionados, antes de `freezeFindings` (`scripts/lib/review-lineage.js`).
  - Un hallazgo refutado pasa a advisory con la evidencia de la refutación. Uno en pie, inconcluso o con una respuesta malformada sigue bloqueando: falla en cerrado.
  - Probablemente se parte en dos entregas: el agente, y el reducer con el CLI.
- **Targets:** los 7.
- **Hecho cuando:**
  - un hallazgo sembrado falso pasa a advisory con su evidencia, y uno verdadero sigue bloqueando;
  - un refutador que no responde, o que responde mal, deja el hallazgo bloqueante;
  - una nueva corrida del corpus de E4.18 publica cuántos falsos positivos retira el refutador, cuántos verdaderos deja en pie y lo que cuesta por linaje.

### E1.61 — `turn-fence-worktree`

- **Problema:**
  - `turnsRoot` (`scripts/lib/turn-fence.js`) suma el fin de turno al primer directorio con `.git` desde el `cwd` del hook, y el CLI lee `.ospec/turns` en la raíz donde se ejecuta. En un `git worktree` fuera del directorio del proyecto, el `cwd` de la sesión sigue en el proyecto, así que el hook cuenta allí y el worktree no tiene cuenta.
  - Una respuesta del usuario registrada en ese worktree queda `user-unverified` con `no turn count in .ospec/turns`, aunque llegara tras un fin de turno. Lo reportó la sesión de app-restaurante el 2026-11-03, con el gate `checks-changed` de su cambio `idd-delivery`.
- **Garantía que protege:** que la valla de turnos de E1.49 distinga una respuesta del usuario de una escrita en el mismo turno también cuando el cambio vive en un worktree.
- **Alcance** (decidido por el usuario el 2026-11-06): el CLI suma la cuenta del worktree y la del repositorio principal, que localiza siguiendo `.git`, `gitdir` y `commondir` sin lanzar git. Los hooks de Node y Go no cambian. Un worktree hermano, un repositorio principal desnudo o un `.git` sin `commondir` no aportan cuenta. Se descartó contar en cada worktree con un cambio abierto: obligaba a cambiar los dos hooks y a listar worktrees en cada fin de turno.
- **Targets:** los hosts con hook de fin de turno.
- **Hecho cuando** (un test por caso):
  - una respuesta registrada en un worktree fuera del proyecto tras un fin de turno queda `user`;
  - una registrada antes de que acabe el turno sigue `user-unverified`.

### E1.62 — `sdd-review-adoption`

- **Problema:** E1.50, E1.52, E1.59 y E1.60 solo cambian IDD, por decisión del usuario del 2026-11-03. El Quality Review Gate de SDD sigue sin sinks por contenido, sin árbol congelado, sin dominio runtime por contenido y sin refutador, aunque los cambios de `review-lineage.js` no dependen del modo.
- **Garantía que protege:** la misma revisión independiente en los dos modos.
- **Depende de:** E1.60.
- **Alcance:** el Quality Review Gate de SDD adopta lo que cada uno de esos ítems dé a IDD, sin cambiar sus fases. Va justo detrás de E1.60, por orden del usuario del 2026-12-09.
- **Targets:** los 7, con SDD instalado.
- **Hecho cuando:** un cambio SDD con un sink fuera de `auth/` pasa por la revisión de confianza, y sus hallazgos graves por el refutador.

### E1.63 — `review-advisory-correction` (#498)

- **Origen:** auditoría de sinergia del 2026-11-11 con dos proyectos reales que usan IDD.
- **Problema:**
  - Una revisión de confianza aprobada solo prueba el candidato que revisó. Si el agente arregla después uno de sus `WARNING` o `SUGGESTION`, `settleReviewFreshness` (`scripts/lib/idd-review.js`) devuelve `trust-review` a `pending`, y la única salida es una revisión sucesora entera, que cuenta para el tope de tres (`MAX_REVIEWS`).
  - La corrección acotada no sirve: `ospec review correct` solo actúa con la revisión en `correction-required`, es decir, con un hallazgo bloqueante sin resolver (`correctTrustReview`).
  - Medido en los `state.yaml` archivados: 63 cambios con revisión de confianza y 116 revisiones, todas aprobadas; 37 cambios necesitaron dos o más y 14 llegaron a tres; de 117 hallazgos, 113 no bloqueaban. Las rondas no convergen (3, 3 y 3 hallazgos en tres revisiones seguidas; 4, 1 y 4), y cada una cuesta unos 20 minutos en el proyecto con los checks más lentos.
  - El incentivo es contrario a la calidad: tres cambios dejaron avisos sin aplicar para no gastar revisiones, y de ahí salieron tres cambios de seguimiento, cada uno con su PR y su release.
- **Garantía que protege:** review independiente con hallazgos congelados y una corrección acotada (principio 8), sin ceremonia que no cierre un hueco (principio 1).
- **Alcance** (recomendación del 2026-11-11, que el cambio confirmará con el usuario):
  - `ospec review correct` acepta también una revisión `approved` con hallazgos no bloqueantes cuando las rutas revisadas han cambiado. Registra la corrección contra los ids de esos hallazgos, y `ospec review validate` devuelve `trust-review` a `satisfied` si el validador `review-correction` los da por resueltos y no detecta regresión.
  - Sigue siendo una sola corrección por revisión, con las mismas rutas congeladas y el mismo presupuesto de líneas. Lo que no cabe, una ruta nueva o una regresión siguen pidiendo la revisión sucesora.
  - `ospec next` y el motivo de `trust-review` nombran esa salida cuando existe. Solo IDD; SDD lo adopta, si acaso, en E1.62.
- **Targets:** los 7 (CLI).
- **Hecho cuando:**
  - tras una revisión aprobada con un `WARNING`, un arreglo dentro de las rutas congeladas y del presupuesto se valida con `review correct` y `review validate`, y `trust-review` vuelve a `satisfied` sin que `reviews` gane una entrada;
  - un arreglo fuera de las rutas congeladas o por encima del presupuesto sigue pidiendo la sucesora, y una regresión que detecta el validador también;
  - una revisión admite una sola corrección, también por esta vía, y un retry, un check o un close no la restauran.
- **Decidido en el gate `open-facts`** (2026-11-11, todas las recomendadas): la corrección cubre los avisos que el agente nombre con `--finding`, todos por defecto, y pasa solo si el validador los da por resueltos sin regresión; el linaje aprobado no se toca y la corrección va en un campo nuevo del estado; un fichero cambiado fuera de las rutas congeladas pide la sucesora, como en la corrección de bloqueantes. En los archivos de tres proyectos, 72 de 88 sucesoras tras una aprobada con avisos se quedaron dentro de esas rutas.
- **Entregado en v2.173.0:** `correctTrustReview` y `validateTrustCorrection` (`scripts/lib/idd-review.js`) atienden también la revisión aprobada, con la corrección en `advisory_corrections` y otra evidencia `frozen-review` para el árbol corregido; `settleReviewFreshness` compara con ese árbol y no abre `review-limit` mientras la corrección sea posible o espere su validación. REQ-idd-003 y REQ-idd-016 recogen las reglas. La skill `idd` no cambia: el motivo de `trust-review` nombra la salida. Hecho con IDD (`idd/archive/2026-11-11-review-advisory-correction/`); el propio cambio derivó `persistent-data` porque `scripts/ospec.js` ya escribe ficheros, el caso de E1.68.

### E1.64 — `idd-config-in-diff` (#483)

- **Problema:** `OWN_ROOTS` (`scripts/lib/idd-workspace.js`) trata todo `idd/` como estado propio de ospec, así que `idd/config.yaml` queda fuera de la huella del árbol y del diff. Un cambio cuyo arreglo está solo en ese fichero no cierra su par rojo-verde, porque las dos ejecuciones llevan la misma huella, y la contraprueba se salta por «sin código de producto». Las señales por ruta, el plan y la revisión tampoco ven el fichero que el cambio modifica.
- **Garantía que protege:** cierre por evidencia (principio 3): el par rojo-verde y la contraprueba prueban el arreglo real.
- **Alcance:** `idd/config.yaml` cuenta como un fichero más del proyecto en la huella y en el diff. De `idd/` solo queda fuera lo que escribe ospec: `idd/<cambio>/`, `idd/archive/`, los recibos y el contador de turnos. Si `pairRed` no encuentra un rojo porque las huellas coinciden, `next` lo dice.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** un cambio cuyo arreglo está solo en `idd/config.yaml` cierra su par sin tocar otro fichero, su contraprueba se ejecuta contra la base y falla allí, y el fichero aparece en el diff del cambio mientras el estado de ospec sigue fuera.
- **Entregado en v2.173.1:** `OWN_EXCLUDES` e `isIddState` (`scripts/lib/idd-workspace.js`) dejan fuera solo lo que cuelga de un subdirectorio de `idd/`; un fichero directamente bajo `idd/` cuenta en el diff, en la huella y en la instantánea de la revisión (REQ-idd-012, REQ-idd-014 y REQ-idd-016). Por eso un cambio de `idd/config.yaml` mueve la huella como el de cualquier fichero e invalida también la evidencia de los checks. Cuando el verde corre sobre el mismo árbol que el rojo, el motivo de la obligación lo dice (`pairReason` en `scripts/lib/idd-check.js`). Hecho con IDD (`idd/archive/2026-11-12-idd-friction-fixes/`), como E1.65, E1.66, E1.68 y E1.69.

### E1.65 — `counterproof-declared-docs` (#500)

- **Problema:** la contraprueba se salta cuando el diff solo cambia tests y documentación, y `onlyTestsAndDocs` (`scripts/lib/idd-workspace.js`) da por documentación cualquier `.md`, `.mdx`, `.rst` o `.adoc`. En un proyecto cuyo producto es Markdown (instrucciones de agente, skills, el texto de un hook) y que lo declara en `impact`, ospec deriva de esas rutas `public-contract` o `security-boundary`, pero la contraprueba las sigue tratando como documentación. En uno de los proyectos de la auditoría, tres cambios con un test del texto exacto cerraron con la contraprueba omitida.
- **Garantía que protege:** la contraprueba contra la base de E1.48.
- **Depende de:** E1.64, que toca la misma decisión de qué es producto.
- **Alcance:** una ruta que casa con un patrón que el proyecto declara en `impact` (no con los de por defecto) o con `contracts.documents` cuenta como producto para la contraprueba. Los `.md` que el proyecto no declara siguen siendo documentación.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** con un `.md` declarado en `impact.public_contract` y un test de su texto, la contraprueba se ejecuta contra la base y falla allí; un cambio que solo toca un `.md` no declarado y tests la sigue omitiendo.
- **Entregado en v2.173.1:** `onlyTestsAndDocs` recibe el contexto del proyecto, e `isDeclaredProduct` (`scripts/lib/idd-workspace.js`) da por producto un documento que casa con `contracts.documents` o del que un patrón propio de `impact` deriva una señal (`matchesDeclaredImpact` en `scripts/lib/idd-impact.js`). Los patrones por defecto no declaran nada, y `impact.exclude` y las exclusiones por defecto siguen ganando (REQ-idd-014).

### E1.66 — `first-gate-turn-fence` (#494)

- **Problema:** en un proyecto donde aún no existe `.ospec/turns`, el primer gate se abre con `opened_turn: null`, y `fenceGates` (`scripts/lib/turn-fence.js`) valla cualquier gate sin cuenta de apertura. La respuesta queda `user-unverified` aunque el usuario conteste turnos después y el hook de fin de turno ya haya contado. El primer cambio IDD de cada proyecto nuevo cierra con un aviso que nadie puede evitar.
- **Garantía que protege:** aprobaciones solo desde respuestas explícitas (principio 8), sin un aviso que no señala nada corregible.
- **Alcance:** lo decide el cambio entre las salidas de #494: tratar la cuenta ausente al abrir como 0, o crear `.ospec/turns` antes del primer gate. Un gate respondido sin ningún fin de turno contado sigue quedando `user-unverified`. De paso, la skill `idd` dice que el gate se abre antes de preguntar: en los dos proyectos de la auditoría, cuatro gates quedaron `user-unverified` porque la respuesta llegó dentro del mismo turno.
- **Targets:** los que tienen hook de fin de turno.
- **Hecho cuando:** en un repositorio sin `.ospec/turns` y con los hooks instalados, un gate abierto en el primer turno y respondido después de que ese turno termine queda `source: user`, sin aviso en `record gate` ni en `close`.
- **Decidido en el gate `open-facts`** (2026-11-12, todas las recomendadas): la cuenta ausente al abrir se guarda como `opened_turn: 0` (salida 1 de #494), y un gate ya abierto con `opened_turn: null` por una CLI anterior cuenta desde 0 al responderlo.
- **Entregado en v2.173.1:** `fenceGates` (`scripts/lib/turn-fence.js`) guarda 0 sin cuenta y solo valla una respuesta sin cuenta o con la misma cuenta que la apertura; el motivo «no turn count when the gate opened» desaparece (REQ-idd-008, con un escenario). La regla de abrir el gate antes de preguntar va en `skills/idd/references/approvals.md` y no en `SKILL.md`, que está en su techo de bytes.

### E1.67 — `check-path-scope` (#499)

- **Problema:** `ospec check` ejecuta siempre todos los checks de `idd/config.yaml`, y `checks:` solo admite `nombre: comando` (`parseChecks` en `scripts/lib/idd-config.js`). Un proyecto no puede decir que su suite de extremo a extremo solo hace falta cuando cambia el código que ejercita. En uno de los proyectos de la auditoría, con seis checks y unos 9 minutos por ejecución, 17 cambios que solo tocaban Markdown ejecutaron 19 veces la suite de extremo a extremo y la de rendimiento: unas 2,8 horas.
- **Garantía que protege:** ceremonia por impacto (principio 2), sin debilitar `checks-pass`.
- **Alcance** (recomendación, que el cambio confirmará con el usuario): una forma opcional por check que declara sus rutas; sin ellas corre siempre. Si el diff no toca ninguna, `ospec check` no lo ejecuta y registra el motivo, que `close` lista. Cambiar las rutas abre `checks-changed`. Si ningún check corre, `checks-pass` no se satisface.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** con un check acotado a `src/**`, un cambio que solo toca `docs/**` cierra sin ejecutarlo y el estado dice por qué; si después toca `src/**`, lo ejecuta; un `idd/config.yaml` sin rutas se comporta como hoy.
- **Entregado en v2.174.0:** `parseChecks` (`scripts/lib/idd-config.js`) lee un check como `nombre:` con `run:` y `paths:` debajo y rechaza con `config-invalid` una lista vacía, una ruta absoluta o con `..`, otra clave y una configuración con todos los checks acotados. `scopeChecks` (`scripts/lib/idd-check.js`) decide qué checks corren por las rutas del diff del cambio contra su base, cualquiera que sea el `--base`, con la sintaxis glob de `impact`; un check que el cambio añade o cambia corre una vez aunque el diff no toque sus rutas. Un check omitido no corre tampoco en la contraprueba ni como control, queda en `skipped` de la evidencia `check-run` con su motivo, y `close` lo avisa. Las rutas cuentan en la identidad de los checks y en `checks-changed`; un check sin rutas conserva la suya (REQ-idd-013 y REQ-idd-014, con dos escenarios).

### E1.68 — `build-scripts-declared` (#501)

- **Problema:** `persistentHits` (`scripts/lib/idd-signals.js`) deja fuera de `persistent-data` los scripts de build (#416), pero la lista es fija (`BUILD_SCRIPTS` en `scripts/lib/idd-impact.js`) y con `impact.defaults: false` queda vacía. Un script de herramienta que escribe ficheros del repositorio deriva la señal, y su `migration-compat-and-test`, en cada cambio que lo toca. `impact.exclude` lo sacaría también de `security-boundary`, y la respuesta del usuario vale solo para un cambio. En uno de los proyectos de la auditoría salió en 9 de 40 cambios.
- **Garantía que protege:** que `persistent-data` señale datos que persisten (E1.36 y E1.38), sin una pregunta repetida que no cierra ningún hueco (principio 1).
- **Alcance:** una clave `impact.build_scripts` cuyos patrones se suman a los de por defecto, o los sustituyen con `impact.defaults: false`. Cambiarla abre `checks-changed`. Las rutas declaradas siguen derivando las demás señales.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** con `impact.build_scripts: ["scripts/**"]`, un cambio que toca un script que escribe no deriva `persistent-data` y sí `security-boundary` si su ruta casa; sin la clave, nada cambia.
- **Entregado en v2.173.1:** `resolvePatterns` (`scripts/lib/idd-impact.js`) suma `impact.build_scripts` a `BUILD_SCRIPTS`, o lo deja solo con `impact.defaults: false`, y `validateImpact` admite la clave (REQ-idd-012, con un escenario). Como el resto de `impact`, cambiarla abre `checks-changed`.

### E1.69 — `impact-raise` (#502)

- **Problema:** `ospec record impact` rechaza con `impact-conflict` cualquier declaración distinta de la que ya hay (`scripts/lib/idd-record.js`). Un impacto declarado `conforms` por error no se puede subir a `amends`: la puerta `adr-amend-or-contradict` se abre a mano, pero el estado y los registros de `close` para la memoria conservan `conforms`.
- **Garantía que protege:** que el impacto registrado sobre un ADR sea el real (E3.1) y que la memoria no herede uno erróneo (E3.5).
- **Alcance:** antes de `close`, un impacto se puede subir de `none` o `conforms` a `amends`, `supersedes` o `contradicts`, con su motivo, y eso abre la puerta. Bajarlo sigue rechazado.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** `conforms` seguido de `amends` deja `amends` en el estado y abre `adr-amend-or-contradict`; `amends` seguido de `conforms` da `impact-conflict`; los registros de `close` llevan el impacto final.
- **Decidido en el gate `open-facts`** (2026-11-12, todas las recomendadas): también se acepta subir de `none` a `conforms`; y si `adr-amend-or-contradict` ya estaba resuelto, la subida abre el gate otra vez en una entrada nueva, mientras que una primera declaración tardía sigue rechazada con `gate-resolved`.
- **Entregado en v2.173.1:** `recordImpact` (`scripts/lib/idd-record.js`) sube un impacto en el orden `none` < `conforms` < `amends`, `supersedes` o `contradicts`, guarda el anterior en `previous` y devuelve `adr-impact-declaration` a pendiente; `validateImpacts` valida `previous` (REQ-idd-003 y REQ-idd-020, con un escenario). La exención de fitness (`isExempt`) y el motivo de `adr-impact-declaration` exigen todas las entradas del gate resueltas.

### E1.70 — `fitness-baseline-failing` (#490)

- **Problema:** en un proyecto brownfield, la foundation registra ADR cuyo `- Check:` describe el estado objetivo y ya falla el día en que se escribe. IDD ejecuta ese check en todo cambio que lleve el ADR entre sus impactos (`fitnessPlan` en `scripts/lib/idd-fitness.js`), y `close` se niega aunque el cambio no lo empeore.
- **Garantía que protege:** las fitness functions de E3.3 bloquean lo que empeora un ADR, no lo que ya estaba incumplido.
- **Solución** · Si falla un check de ADR, incluso con impacto `none`, el CLI lo compara con la base aislada. Solo acepta el mismo código de error y la misma huella de salida. Si no puede comparar, explica la causa y bloquea. En proyectos con código, `foundation` prueba cada `- Check:` y ofrece un ratchet o una comprobación manual si ya falla.
- **Targets:** los 7 (CLI y skill).
- **Hecho cuando:** un cambio que no empeora un check que ya fallaba en la base cierra con un aviso que nombra el ADR; uno que hace fallar un check que pasaba sigue bloqueado.

### Ítems de la comparativa del 2026-11-16 frente a gentle-ai

Origen y evidencia: [comparativa del 2026-11-16](../analysis/2026-11-16-comparativa-gentle-ai.md). La etiqueta entre paréntesis es la de su propuesta (R1–R13 para el núcleo y el producto, M0–M5 para los mods de Claude) o su issue. El orden y sus motivos están en [Estado y orden](#orden-recomendado-de-trabajo). Los ítems del núcleo valen en los 7 targets y siguen su regla multi-target. Los mods son una capa opcional solo de Claude: ninguna garantía depende de ellos.

### E1.75 — `open-facts-by-risk` (R2)

- **Problema:** desde v2.148.0 una feature abre `open-facts` con al menos una pregunta (#390, `scripts/lib/idd-facts.js:35` y `:235`), aunque la petición y el código lo resuelvan todo. La regla nació de un escape real: una feature de una librería publicada lo resolvió todo con citas y dejó escapar un cambio del formato por defecto. Pero obliga a preguntar también en una feature sin riesgo, y es la fricción que más pesa en un cambio pequeño.
- **Fila que mueve:** «Preguntas antes de empezar un cambio». La garantía de #390 se queda donde hay riesgo.
- **Alcance:**
  - Una feature solo tiene que preguntar al menos una categoría si el plan tiene `public-contract`, `persistent-data` o `security-boundary`, como proponía la propia #390. Sin esas señales basta la cobertura completa con `--cite` y `--quote`, que el CLI ya valida.
  - Si `check` deriva después una de esas señales del diff, reabre `open-facts` con al menos una pregunta: la ceremonia solo sube (E1.44, E1.53).
  - Cuando exista E1.79, la condición lee su nivel.
  - La regla va en el `how` del CLI o en `references/open-facts.md`: `SKILL.md` está cerca de su techo.
- **Targets:** los 7 (CLI).
- **Hecho cuando:**
  - una feature sin señales de riesgo cierra sin preguntar, con todas sus categorías citadas;
  - una con `public-contract` en el plan sigue exigiendo una pregunta;
  - una cuyo diff deriva `persistent-data` reabre `open-facts`.
- **Decidido en el gate `open-facts`** (2026-11-16, las recomendadas):
  - Una señal de riesgo que llega después (`ospec signals`, `record signal` o el diff en `check`) se registra y `check` corre como siempre; `next` se para en `ask-open-facts`, que pide repetir `record intent` con al menos un `--open-fact`, y `close` se niega con `facts-unasked` mientras tanto.
  - La pregunta obligatoria puede ser de cualquier categoría.
  - El `record intent` repetido solo convierte categorías citadas en `--open-fact`; las demás conservan su cita, y summary, acceptance y request no cambian.
- **Entregado en v2.179.0:** `unaskedRisk` y `owedQuestion` (`scripts/lib/idd-contract.js`) calculan la pregunta debida; `record intent` la exige en la escritura que declara el plan o sube el tipo (`requireAskedRisk`), y el intent repetido la paga con `askRisk` (`scripts/lib/idd-record.js`), que abre una entrada `open-facts` nueva con la señal en su `reason`. `ask-open-facts` ocupa el sitio de `open-facts` en el orden de los gates (REQ-idd-018, con dos escenarios).

### E1.76 — `counterproof-editable-install` (#523)

- **Problema:** `pip install -e .`, y uv o poetry en modo editable, dejan en `.venv/lib/python*/site-packages` un `.pth` o un finder `__editable__*` con la ruta absoluta del proyecto. La contraprueba copia el `.venv` desde v2.178.2, y ese `.pth` sigue apuntando al árbol de trabajo. Con el layout `src/`, los tests del diff importan el producto del candidato, la contraprueba pasa y la obligación queda pendiente aunque el test sí detecte el cambio.
- **Garantía que protege:** que la contraprueba de E1.48 pruebe el test contra el producto de la base.
- **Alcance:** lo decide el cambio entre las salidas de #523: reescribir hacia el árbol temporal las rutas absolutas al repositorio de los `.pth` y los finders editables de la copia, o anteponer en el entorno del comando las rutas del árbol temporal que nombra el `.pth`.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** con una instalación editable en `.venv` y layout `src/`, la contraprueba importa el producto de la base, y un test lo reproduce.
- **Decidido en el gate `open-facts`** (2026-11-17, las recomendadas):
  - Se reescribe en la copia, como los enlaces absolutos, y no con un `PYTHONPATH` antepuesto, que mezclaría los paquetes de espacio de nombres y en un layout plano pondría la raíz entera en `sys.path`.
  - Se reescriben los `.pth`, `.egg-link` y módulos `.py` sueltos de `site-packages` y los scripts con shebang del `bin/` o `Scripts/` de un virtualenv: sin los shebangs, `.venv/bin/pytest` y `uv run pytest` seguían usando el Python del `.venv` original.
  - Los lanzadores `.exe` de Windows quedan fuera y documentados: llevan la ruta del Python dentro del binario, con formatos distintos en pip y uv.
  - Las entradas de `PATH`, `VIRTUAL_ENV` y `PYTHONPATH` que apuntan al repositorio se cambian en el entorno del comando, para que un `.venv` activado en la sesión no se cuele.
  - Un editable que apunta a un build dentro del repositorio queda apuntando a un directorio que no se copia: la contraprueba sale inconclusa en vez de dar un falso «no detecta».
- **Entregado en v2.179.1:** `copyDependencies` (`scripts/lib/idd-workspace.js`) reescribe esos ficheros con `repositoryTextRebaser`, byte a byte y solo rutas completas, en las grafías del repositorio que da git, resuelta y la de la raíz del proyecto (en Windows también con barras normales y con las barras dobles de un literal de Python). `mountCounterproof` devuelve el `env` con `rebaseEnvironment`, y `runCounterproof` (`scripts/ospec.js`) se lo pasa a `runCommand`. La spec deja de decir que las dependencias se enlazan, que desde #518 se copian.

### E1.77 — `change-request-log` (R9)

- **Problema:** `change.md` guarda intención, plan, decisiones y evidencia, pero la petición literal (`--request`) y las respuestas a los gates solo están en `state.yaml`. Revisores y verificadores acaban leyendo resúmenes. ODD guarda en su documento de feature las peticiones del usuario literales (S#) y un Log.
- **Garantía que protege:** principio 8, con las respuestas legibles donde se revisa el cambio. Es el primer paso de E3.7.
- **Alcance:**
  - El CLI escribe en `change.md` una sección generada con la petición literal y cada respuesta a un gate, con su fecha y su fuente. La lista de secciones que admite `close` crece con ella.
  - Los encargos citan por referencia («`change.md`, respuesta 2»), nunca un resumen.
- **Hecho abierto:** si un cambio que hoy no escribe `change.md` (sin `--decision` ni `--work-units`) lo escribe por el log.
- **Decisión del usuario (2026-11-17):** no. El log solo vive en un `change.md` que ya existe; en un cambio trivial la petición y las respuestas siguen solo en `state.yaml`. Con la misma respuesta («todas las recomendadas») aceptó la fecha de cada respuesta en `state.yaml` (`requested_at`, `resolved_at`), las retracciones con `--answer` dentro del log, los rótulos en inglés y la referencia `request_log` en los encargos de `review-trust` y `review-correction`.
- **Targets:** los 7 (CLI y disco).
- **Hecho cuando:** un cambio con gates resueltos tiene en `change.md` la petición literal y cada respuesta con su fecha y su fuente, y esa sección coincide con `state.yaml` al cerrar.

### E1.78 — `docs-figures-drift` (R12)

- **Problema:** el README dice que el agente se detiene en nueve gates (`README.md:35`, `docs/en/README.md:30`) y `handbook/quickstart.md:47` dice seis. 27 skills declaran Apache-2.0 y 24 MIT AND Commons-Clause. El handbook solo está en español.
- **Fila que mueve:** la curva de aprendizaje de la comparativa; sigue a E1.32 `docs-dx-corrections`.
- **Alcance:**
  - Un test de deriva para las cifras públicas (gates, targets y skills) contra el catálogo y los manifiestos, como `internal/app/docs_inventory_test.go` de gentle-ai.
  - Un quickstart en inglés.
  - Una licencia coherente en todas las skills. Cuál, lo decide el usuario en el cambio.
- **Targets:** documentación.
- **Hecho cuando:** README y quickstart dan las mismas cifras, y un test falla si una se desfasa; existe el quickstart en inglés; todas las skills declaran la licencia elegida.
- **Decisión del usuario (2026-11-17):** todas las skills declaran `MIT AND Commons-Clause`, la licencia del repositorio; el quickstart en inglés vive en `docs/en/quickstart.md`, con todo salvo el índice de páginas; el test cubre gates, targets y revisores en `README.md`, `README.es.md`, `docs/en/` y `handbook/` salvo `historia/`, y la plantilla de skill-creator pide la licencia del proyecto que aloja la skill.
- **Lo que salió en el cambio:** 21 skills conservan texto de tres obras MIT: gentle-ai, ECC (affaan-m) y Caveman, esta última copiada antes de su 3.0.0. El repositorio no guardaba ninguno de sus avisos, así que `NOTICE` lleva los tres, con la lista de skills de cada uno, y esas skills nombran a sus autores en `metadata.author`. El manifiesto del marketplace ya decía `SEE LICENSE IN LICENSE` y el plugin publicado no llevaba `LICENSE`: ahora `buildClaudeMarketplace` copia `LICENSE` y `NOTICE`, y se niega a construir sin `LICENSE`. Solo ese paquete los lleva, porque `install-target.js` copia la raíz de los paquetes de OpenCode y Copilot sobre la raíz del repositorio del usuario y sustituiría su `LICENSE`. La reescritura de esas skills queda en E1.98 y E1.99.

### E1.79 — `risk-level` (R1)

- **Problema:** la proporcionalidad está repartida en piezas sueltas: `docs` y `refactor` no piden test rojo (`NO_RED_TEST_KINDS`, `scripts/lib/idd-signals.js:110`), un diff sin producto se salta la contraprueba (`PRODUCT_FREE_SKIP`, `scripts/lib/idd-check.js:27`) y la ceremonia solo sube (E1.44, E1.53). Falta un nivel único que gobierne la pregunta obligatoria, el verificador, las lentes de review y la delegación. gentle-ai lo calcula por contenido en código nativo y elige 0, 1 o 4 lentes.
- **Garantía que protege:** principio 2, profundidad por impacto, calculada por el CLI (principio 4).
- **Alcance:**
  - Un campo `risk: passive | standard | high` derivado de las señales y del contenido del diff, visible en `next` y `status`. `check` lo recalcula y solo lo sube.
  - El modelo puede subirlo con una razón; bajarlo, nunca.
  - E1.75, E1.59, E1.83 y E4.13 lo leen. Las piezas actuales pasan a leerlo sin cambiar lo que hacen hoy.
  - El catálogo de `internal/iddsession/catalog.json` cambia con su golden de Go.
- **Hecho abierto:** la tabla exacta de señales y contenido a nivel.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** un corpus fija el nivel de cada tipo de cambio en JS y en Go; el nivel nunca baja entre dos `check`; un intento de bajarlo se rechaza con causa.
- **Decidido en el gate `open-facts`** (2026-12-17, las recomendadas):
  - La tabla: `passive` para `docs` sin señal de impacto, `high` con `public-contract`, `persistent-data` o `security-boundary` y `standard` para el resto. Ni el tamaño del diff ni los sinks cuentan aparte: los sinks ya dan `security-boundary`, y el tamaño va en E1.94.
  - El modelo lo sube con `ospec record risk --change <id> --level <standard|high> --reason <texto>`; la razón es obligatoria y `passive` no se nombra, porque es el mínimo.
  - `state.yaml` guarda solo la subida, en `risk_raise`, y el nivel se calcula al leer: solo una retracción baja la parte que dan las señales.
  - `risk`, con el nivel y lo que lo sostiene, va en el JSON de `next`, `status`, `signals` y `record`, y el texto añade `; risk <nivel>` tras `; floor <x>`, que no cambia. Los ficheros de sesión de Stop y PreCompact quedan para E1.81.
  - Bajarlo termina con `risk-lowered`; repetir el nivel vigente no cambia nada, y `check` no avisa, porque sus señales solo suben.
  - La pregunta obligatoria lee `high`, también cuando lo sube el modelo; la delegación sigue fuera en `docs` y `passive`; `NO_RED_TEST_KINDS` y `PRODUCT_FREE_SKIP` siguen mirando el tipo y el diff.

### E1.80 — `claude-mod-companion` (M0)

- **Problema:** desde la 2.1.287, Claude Code carga mods: módulos declarados en `modules` del `hooks.json` de un plugin, que ven cada llamada a herramienta (también las de subagentes), leen las respuestas de AskUserQuestion y dibujan en la interfaz. La API está en early access, y no se sabe cómo reacciona una Claude anterior a `modules`.
- **Garantía que protege:** que la capa de Claude sea opcional (principio 6): ninguna garantía depende de ella.
- **Alcance:**
  - Antes de construir, se prueba en vivo: si una Claude anterior a 2.1.287 ignora `modules` o falla al cargar el plugin; si unas `answers` escritas por el modelo se saltan el diálogo; si `$.ui.ask` se puede resolver solo por inactividad; si el guard `sec-default` está activo en el plan del usuario; si `agentId` es fiable con agentes en segundo plano; y cómo se comportan las ejecuciones de más de 10 minutos con `$.process.spawn`. Lo que salga ajusta E1.81, E1.82 y E1.85 a E1.87.
  - Un plugin aparte, `ospec-workflow-mod`, con `dependencies: ["ospec-workflow"]` y solo `modules`, en el mismo marketplace. Avisa de que está activo con `$.env.set("OSPEC_CLAUDE_MOD")`, y `ospec doctor` muestra su estado.
- **Targets:** solo Claude Code.
- **Hecho cuando:** las pruebas en vivo quedan anotadas con su versión de Claude Code; con el plugin instalado, `ospec doctor` lo ve activo; sin él, o con `--safe-mode`, nada cambia.
- **Decidido en el gate `open-facts`** (2026-12-17, las recomendadas):
  - `ospec doctor` da `claude/claude-mod`: `ok` con la versión cuando `OSPEC_CLAUDE_MOD` está en su entorno; `info` con la causa y la acción cuando `installed_plugins.json` tiene `ospec-workflow-mod@<marketplace>` sin la variable (fuera de una sesión de Claude, con `--safe-mode` o con una Claude anterior a 2.1.286), y ninguna línea sin instalar. Nunca avisa ni falla.
  - Se instala solo a mano, con `claude plugin install ospec-workflow-mod@ospec-tools`, que trae también `ospec-workflow` por `dependencies` (probado en 2.1.346); `setup:claude` no gana ningún flag.
  - El código vive en `mods/claude/ospec-workflow-mod/`, con el módulo en `.ts` como los ejemplos oficiales y sus tests de `claude plugin test`. `buildClaudeMarketplace` lo copia a `plugins/ospec-workflow-mod/` con la versión del manifiesto principal, sin ruta nueva en `RELEASE_PATHS`.
  - `hooks.json` lleva `"hooks": {}` junto a `modules`: con solo `modules`, Claude Code 2.1.200 a 2.1.240 marcan el plugin `hook-load-failed`.
  - Las pruebas en vivo van con su resultado y su versión en la sección 10 de `docs/target-capabilities.md`. Las que piden una sesión interactiva o más de 10 minutos se hicieron en una sesión conducida con tmux, y ninguna quedó sin verificar.

### E1.81 — `claude-mod-change-band` (M1)

- **Problema:** el usuario solo sabe en qué punto está el cambio si se lo pregunta al agente. Sustituye a R8, la línea de estado: `$.ui.status` sale con un prefijo ⚠ y los demás hosts no tienen línea de estado.
- **Fila que mueve:** «saber qué pasa y qué falta» de la comparativa.
- **Depende de:** E1.80; muestra el nivel de E1.79.
- **Alcance:** una banda sobre el prompt, leída de `ospec status --json`, con el cambio, su nivel, las obligaciones pendientes y el gate abierto, y un aviso cuando se abre un gate o falla un check. `notify` no funciona en Desktop ni en VS Code: allí solo queda la banda.
- **Targets:** Claude Code en terminal, Desktop y VS Code.
- **Hecho cuando:** la banda refleja el estado tras cada orden del CLI; sin cambio abierto no aparece; un fallo del mod no afecta al CLI.
- **Probado en E1.80:** los mods cargan desde Claude Code 2.1.286 y nunca con `--safe-mode`; la banda va en `ospec-workflow-mod`.
- **Decidido en el gate `open-facts`** (2026-12-17, las recomendadas):
  - El mod relee `ospec status --json` al arrancar la sesión, tras cada llamada Bash, del hilo principal o de un subagente, que ejecuta el CLI (`ospec`, `bin/ospec` o `scripts/ospec.js`) y, de respaldo, al final de cada turno, desde el cwd de la sesión y con un tope de 10 s. Ejecuta el `ospec` del PATH y, si ese no se puede ejecutar, `node <raíz>/scripts/ospec.js` del plugin `ospec-workflow`, cuya raíz le da el hook `plugin.register` (decidido en el gate `user-decision`, opción A).
  - Una fila por cambio abierto, por id, hasta 3 y después `+N more`: `ospec · <change> · risk <level> · pending <ids> · gate <id> · failing <check>`, en inglés como el CLI, sin las partes vacías y recortada al ancho de la banda. Sin `ospec`, lento o ilegible, la banda no muestra nada y el resultado de la herramienta no cambia.
  - Avisos `ospec: gate <gate> open on <change>` y `ospec: check <name> failed on <change>` por `$.ui.notify` y, donde no se envía, por `$.ui.toast`. Lo avisado vive en la memoria del mod: la primera lectura de cada carga es la base y no avisa.
  - Falla un check cuando su última ejecución en `ospec check` falló: `ospec status --json` gana por cambio `failing_checks`, omitido cuando está vacío.
  - El nivel de riesgo entra en el resumen de sesión de PreCompact (`renderIddSummary` y su port en Go, con sus goldens), como dejó E1.79.
- **Probado en vivo** (sección 10 de `docs/target-capabilities.md`): la banda y los avisos en `-p` con 2.1.337 y 2.1.346. El PATH de `$.process.run` no tiene el `bin/` de los plugins, así que con ospec solo como plugin el mod no lo encuentra por el PATH; el hook `plugin.register` sí da la carpeta de `ospec-workflow`, y con ella el mod lee el estado y avisa sin ospec en el PATH (2.1.337 y 2.1.346).

### E1.82 — `gate-dialog-provenance` (M2)

- **Problema:** un gate obliga a terminar el turno en texto, y una respuesta dada dentro del mismo turno queda `user-unverified` (E1.49). Sustituye a R7 en Claude.
- **Garantía que protege:** principio 8, con una procedencia más fuerte que la del texto y un turno menos.
- **Depende de:** E1.80, y que el CLI acepte la fuente nueva solo desde la capa de hooks y mods.
- **Alcance:**
  - El mod abre el gate con `$.ui.ask` o captura la respuesta de AskUserQuestion. Rechaza las `answers` escritas por el modelo y las que se resolvieron solas por inactividad (`afkTimeoutMs`).
  - La respuesta queda con la fuente `user-dialog`, que el agente no puede usar en `record gate`. Cómo lo distingue el CLI lo decide el cambio.
  - Un diálogo admite hasta 4 preguntas: un `open-facts` de 5 a 7 categorías necesita dos diálogos o el texto. En los demás hosts, o sin el mod, sigue el gate en texto.
- **Targets:** solo Claude Code.
- **Hecho cuando:** una respuesta por el diálogo queda `user-dialog` sin fin de turno; una escrita por el modelo o resuelta por inactividad, no; `record gate --source user-dialog` desde el agente se rechaza.
- **Probado en E1.80** (2.1.346, sección 10 de `docs/target-capabilities.md`):
  - Unas `answers` escritas por el modelo no se saltan el diálogo, y el resultado trae lo que elige el usuario.
  - `$.ui.ask` no se resuelve por inactividad.
  - El resultado de AskUserQuestion lleva `afkTimeoutMs` solo cuando el diálogo se resolvió por inactividad, así que un resultado con ese campo no da `user-dialog`.
- **Decidido en el gate `open-facts`** (2026-12-18, las recomendadas, respondidas por la ejecución automática con la fuente `delegated`):
  - El CLI acepta `--source user-dialog` solo en `record gate --resolve` y con `OSPEC_GATE_DIALOG=1`, que el mod pone solo en el `env` de su propia llamada `$.process.run`, nunca con `$.env.set`, que llega al Bash del agente. Sin la marca la rechaza con `dialog-refused`; `record intent` y `record retract` la rechazan siempre, porque la intención ambigua y las retracciones van en texto. Cuenta como respuesta del usuario allí donde cuenta `user`, la valla de turnos no la rebaja y no añade campos.
  - Una regla DENY del guard, en Node y en el binario de Go (`internal/rules/rules.json`), deniega al agente y a sus subagentes una orden que pase `--source user-dialog` o asigne la marca (REQ-hooks-038). Como en ADR 0013, una indirección (un script escrito antes, un alias, una variable con la fuente) sigue pudiendo falsificarla, y un `--source 'user-dialog'` entre comillas entre órdenes listadas lo para el CLI sin la marca.
  - Tras una llamada Bash que ejecuta `ospec` y deja un gate recién abierto, en una sesión con superficie donde preguntar (`$.session.surfaces()`, o `isInteractive` donde no responde), el mod hace un `$.ui.ask` por pregunta del CLI antes de devolver el resultado: la recomendación como opción, `Answer in the chat` y texto libre en Other. Graba una línea `pregunta → respuesta` por pregunta, con los textos propios en inglés y las preguntas tal como se registraron, y añade al resultado un `context` para el modelo.
  - No graba, y deja el gate para el texto con un aviso, ante Esc, `Answer in the chat`, una respuesta resuelta por inactividad (`afkTimeoutMs`) o que pide otra ronda (`followUp`), un gate que cambió mientras el diálogo estaba abierto (relee `ospec next` antes de grabar) o un fallo al grabar. Sin superficie, como en `-p`, ni pregunta ni espera.
- **Decidido al construir:** en los gates de aprobación (todos menos `open-facts` y `user-decision`) resolver aprueba lo que preguntan, aunque la respuesta diga que no, así que el diálogo solo ofrece `Yes` y graba solo esa respuesta; una recomendación no se ofrece allí, porque podría ser una negativa. Un gate cuyo texto lleva un carácter de control o una marca bidi no abre el diálogo.
- **Probado en vivo** (sección 10 de `docs/target-capabilities.md`): en `-p`, `$.session.surfaces()` da `[]`, `$.ui.ask` se rechaza y el mod no pregunta ni añade nada al resultado; el `context` que añade un hook `tool.call` de Bash llega al modelo (Haiku); los tests del mod pasan con `claude plugin test` en 2.1.337 y 2.1.346. El diálogo pintado, Esc y `afkTimeoutMs` reales solo se ven en una sesión interactiva.

### E1.83 — `acceptance-verify` (R3)

- **Problema:** en IDD el mismo agente escribe el código y sus tests. La contraprueba demuestra que el test detecta algo, no que cubra lo que se pidió. El `verify-method.md` de gentle-ai deriva sus pruebas del pedido.
- **Garantía que protege:** principio 3, cierre por evidencia, contra el pedido y no solo contra los tests del autor.
- **Depende de:** E1.79 y E1.52, cuyo árbol congelado comparte.
- **Alcance:**
  - Una obligación `acceptance-verify`, solo en `high`. El CLI congela la intención, la aceptación, las respuestas a los gates (E1.77) y el diff.
  - Un verificador de solo lectura deriva sus pruebas del pedido, las corre en un directorio aparte contra la base y la cabeza, y da un veredicto por criterio. Si algo falla, hay una corrección y una recomprobación limitada a los bloqueos.
  - Reutiliza `scripts/lib/verify-lineage.js` de SDD (recomprobación, recuperación y almacén de candidatos), como `trust-review` reutiliza `review-lineage.js`.
- **Targets:** los 7 (CLI). Cómo se lanza el verificador en un host sin subagentes lo decide el cambio.
- **Hecho cuando:** un cambio `high` que pasa los tests del autor pero incumple un criterio de aceptación no cierra; uno que lo cumple cierra con un veredicto por criterio; un cambio `standard` no tiene la obligación; y una medida en el banco publica los defectos escapados y el coste con el verificador y sin él.

### E1.84 — `preservation-test` (R6)

- **Problema:** `checks-pass` detecta cuándo se rompe un comportamiento que tiene tests. El hueco es el comportamiento vecino sin tests, en código que importan otros ficheros. Un grafo de llamadas por lenguaje sería caro y frágil.
- **Garantía que protege:** que un cambio no rompa sin prueba un comportamiento existente que otros ficheros usan.
- **Depende de:** E1.79 y la contraprueba de E1.48, cuyo montaje reutiliza.
- **Alcance:** una obligación `preservation-test`, el inverso de la contraprueba: un test que fija el comportamiento anterior y que el CLI exige que pase en la base y en la cabeza. Se activa cuando el diff modifica, no solo añade, líneas de producto de un fichero que importan ficheros de fuera del plan (escaneo de imports en JS/TS, Python y Go primero) o que el proyecto declara en `impact.shared`.
- **Targets:** los 7 (CLI).
- **Hecho cuando:** modificar una función importada fuera del plan exige un test que pasa en la base y en la cabeza; un test que falla en la base no la satisface; solo añadir líneas no la deriva; y una medida en el banco publica los defectos escapados y el coste con la obligación y sin ella.

### E1.85 — `claude-mod-edit-surface` (M3)

- **Problema:** sin control en tiempo real, un worker delegado que se sale de su superficie solo se ve al comprobar su diff.
- **Depende de:** E4.13, que da la superficie, y E1.80.
- **Alcance:** `agent.spawn` da el `agentId` de cada worker y el mod le asocia su superficie; `tool.call` deniega Edit y Write fuera de ella y falla en cerrado con `.catch`. Las escrituras por Bash lo esquivan, así que la comprobación del diff de E4.13 sigue siendo la autoridad. Sin mods, el PreToolUse en Go puede limitar por tipo de agente, porque recibe `agent_id` y `agent_type`.
- **Targets:** solo Claude Code.
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.6): los límites del worker que hoy son solo texto (`agents/idd-worker.agent.md:27-29`) entran en el alcance. Con `agent_type: idd-worker`, el hook deniega `ospec record gate --resolve`, `ospec close`, `ospec review`, `ospec abandon`, `git commit`, `git push` y `gh pr`, y los deja pasar en el hilo principal. Hecho abierto: si `PreToolUse` trae el tipo de agente dentro de un subagente en cada host.
- **Hecho cuando:** un worker que edita fuera de su superficie recibe la denegación, y sin el mod la comprobación del diff lo rechaza igual.
- **Probado en E1.80:** en `tool.call` el hilo principal trae `agentId` `undefined` (2.1.346), así que la superficie solo se asocia a los subagentes. Con uno y con dos agentes en segundo plano a la vez, cada llamada lleva el `agentId` que devolvió su `agent.spawn`.

**Hecho el 2026-12-26.** El mod conserva la unidad por `agentId` entre recargas, la contrasta con `ospec next` antes de editar y la retira al terminar el turno del worker. El hook de Go y su respaldo Node aplican los límites de la auditoría incluso sin el mod. También deniegan `check --close`, `record worker-start`, `record worker-return` y el lanzamiento de subagentes. El hilo principal conserva sus permisos habituales.

[Pruebas y alcance en Claude Code](../target-capabilities.md#10-mods-de-claude-code-e180) · [Pruebas del mod](../../mods/claude/ospec-workflow-mod/tests/register.test.ts) · [Órdenes en Go y Node](../../internal/testdata/worker-commands/cases.json) · [Rechazo del diff después de una escritura por shell sin mod](../../scripts/ospec.lifecycle.test.js).

### E1.86 — `claude-mod-context-brake` (M4)

- **Problema:** el umbral de contexto para delegar se calcula con estimaciones.
- **Depende de:** E4.13 y E1.80.
- **Alcance:** el mod lee el contexto real con `$.session.usage` y `turn.step`. Pasado un umbral, añade una nota con `$.session.append` o propone que la siguiente unidad la haga un worker. El dato es el del último request y falta justo tras compactar.
- **Targets:** solo Claude Code.
- **Hecho cuando:** pasado el umbral, la propuesta aparece una vez por unidad, y tras compactar no se dispara sin dato.
- **Probado en E1.80:** los mods cargan desde Claude Code 2.1.286 y nunca con `--safe-mode`; sin el mod, el umbral sigue siendo el estimado.

### E1.87 — `claude-mod-spawn-brief` (M5)

- **Problema:** cada encargo a un worker o a un revisor depende de que el agente principal copie bien el contexto.
- **Depende de:** E4.13, E1.77 y E1.80.
- **Alcance:** en `agent.spawn`, el mod añade al encargo el cambio, sus obligaciones, su superficie y la referencia literal de E1.77 («`change.md`, respuesta 2»). Solo añade; nunca quita nada del encargo.
- **Targets:** solo Claude Code.
- **Hecho cuando:** el encargo de un worker o de un revisor de ospec lleva esos datos sin que el agente principal los copie, y los subagentes ajenos a ospec no cambian.
- **Probado en E1.80:** los mods cargan desde Claude Code 2.1.286 y nunca con `--safe-mode`; sin el mod, el encargo lo copia el agente principal, como hoy.

**Hecho el 2026-12-26.** El mod conserva el texto original y añade el cambio, las obligaciones pendientes y la referencia a la petición literal y las respuestas. El worker recibe solo las rutas de su unidad. Para `review-trust` y `review-correction`, el mod identifica una única petición pendiente por rol y `request_digest`. El plan completo de R5 se muestra en solo lectura y la revisión conserva sus rutas congeladas.

[Pruebas con el motor de Claude Code](../target-capabilities.md#10-mods-de-claude-code-e180) · [Encargos y aislamiento de otros agentes](../../mods/claude/ospec-workflow-mod/tests/register.test.ts) · [Datos del CLI](../../scripts/lib/idd-next.test.js).

### E1.88 — `js-typecheck` (R13)

- **Problema:** unas 75.000 líneas de JavaScript en `scripts/`, sin contar tests, no tienen linter ni comprobación de tipos.
- **Garantía que protege:** que un error de tipos se vea antes de la suite.
- **Alcance:** `// @ts-check` con JSDoc y `tsc --noEmit --checkJs` en `scripts/check.js`, módulo a módulo, empezando por los 21 `scripts/lib/idd-*.js`, con TypeScript fijado como dependencia de desarrollo. Se entrega en PRs encadenados.
- **Criterio de apertura:** detrás de E1.54, por orden del usuario del 2026-12-09: cierra el bloque C, cuando el CLI ya no cambia con cada ítem.
- **Hecho cuando:** los `idd-*.js` pasan `tsc --checkJs` en el CI de los tres sistemas, y un error de tipos rompe `check.js`.

### E1.89 — `signed-releases` (R11)

- **Problema:** `publish-marketplace.yml` reescribe la rama `release` con binarios sin checksums ni firma. gentle-ai firma sus checksums con minisign.
- **Garantía que protege:** que lo instalado sea lo que construyó el CI (ADOPT-01).
- **Depende de:** E1.28, que espera a E1.30.
- **Alcance:** checksums firmados (minisign o cosign, lo decide el cambio) y procedencia del build de cada release. Los instaladores o `ospec doctor` la comprueban donde puedan.
- **Criterio de apertura:** fuera del orden ▶ hasta que el usuario lo coloque.
- **Hecho cuando:** cada release publica sus checksums firmados y su procedencia, y la comprobación de un binario alterado falla.

### E1.90 — `counterproof-failure-log` (#522)

- **Problema:** la contraprueba y su control solo registran `exit_code` y `output_sha256`, sin su salida (`runCounterproof` en `scripts/ospec.js`). `ospec run` y `ospec check` sí guardan la de un run que falla en `.ospec/runs/<cambio>/<run>.log` (E1.72). Cuando una contraprueba falla de forma inesperada no queda nada que leer: en #518 no se pudo ver qué hizo pnpm en la base.
- **Garantía que protege:** evidencia legible de la contraprueba de E1.48.
- **Alcance:** guardar con `keepRunOutput` la salida completa de cada contraprueba o control que falla, con la ruta del árbol temporal enmascarada, y citarla en la salida de `run` y `check`. El cambio decide si `close` la conserva.
- **Criterio de apertura:** detrás de E1.120, por orden del usuario del 2026-12-09; cierra las fricciones del harness, por delante de E1.123.
- **Hecho cuando:** una contraprueba o un control que falla deja su salida en `.ospec/runs/<cambio>/<run>.log`, `run` y `check` citan la ruta y un test lo fija.

### E1.91 — `refactor-contract-warning` (#520)

- **Problema:** la regla B9 (`kindMismatch` en `scripts/lib/idd-signals.js`) rechaza un `refactor` cuyo diff quita una línea de un contrato, pero solo desde el diff, en `check`, `run` y `close`. `record intent` y `signals` aceptan sin avisar un `refactor` que declara un documento de contrato. En un proyecto real, el rechazo llegó tras la review y los checks, y subir a feature volvió a abrir `open-facts`.
- **Garantía que protege:** que la ceremonia que solo sube (E1.44) se vea cuando subir no cuesta nada.
- **Alcance:** cuando el plan de un `refactor` declara un documento de contrato, `record intent` y `signals` devuelven un aviso en `warnings`, no un rechazo, con la ruta, la regla B9 y la orden para subir el kind.
- **Criterio de apertura:** detrás de E1.118, por orden del usuario del 2026-12-09: las dos son avisos de `record intent`.
- **Hecho cuando:** un `refactor` con un documento de contrato en el plan recibe el aviso y se registra igual; con otro kind, o con una ruta que no es contrato, no hay aviso; `check` y `close` siguen rechazando con `kind-mismatch`.

### E1.92 — `secret-guard-alignment`

- **Problema:** el escáner de secretos del commit (`scanContentForSecrets`) y la censura de salida (`redactSecrets`) no ven lo mismo. Al entregar E1.51, el escáner bloqueó la clave `ospec-open-changes` que el plugin de OpenCode pasa en un campo `key`, y el análisis del 2026-11-17 con 35 secretos sintéticos dio 4 vistos por los dos, 8 solo por el escáner, 6 solo por la censura y 17 por ninguno.
  - El escáner no ve los nombres en camelCase (`apiKey`, `dbPassword`, `accessToken`; 9 de 15 probados), las asignaciones sin comillas (`DB_PASSWORD=…` en un Dockerfile o en CI), la contraseña de una URL ni una cabecera `Bearer`. La censura sí.
  - El escáner marca código corriente: el atributo `key` de un elemento de JSX, una constante `key` con el nombre de una preferencia o la clave de una traducción, siempre que el texto entre comillas tenga 6 caracteres o más. En modo normal, además, `PreToolUse` pregunta al leer esos ficheros.
  - La censura deja ver `key:` a secas con un valor aleatorio, `contraseña`, los valores de 6 o 7 caracteres y los que llevan `:`. En bypass, el `ask` de lectura es solo un aviso.
  - La lectura por shell solo reconoce la lista `READERS`. `sort`, `nl`, `tac`, `rev`, `rg`, `cut`, `source`, `python3 -c` y `node -e` leen `.env` sin `ask` y una clave privada sin `deny`, y la salida de `tac` sobre la clave no se censura, porque la cabecera llega al final. El handbook dice que las claves privadas «se bloquean».
- **Garantía que protege:** la clasificación de secretos en la frontera del hook (principio 8) y que ningún secreto que un guard reconoce entre en el historial. Siguen fuera el parser de shell completo y la detección por entropía (E1.27): los guards frenan la fuga accidental, no a un modelo que quiera leer, y la documentación debe decirlo.
- **Alcance (propuesta; el cambio lo fija al abrirse y puede partirse en más de una PR):**
  - el pre-commit bloquea lo que marca el escáner o censura la censura;
  - el escáner admite camelCase y exige forma de secreto al valor de un `key`, `token` o `pass` genérico;
  - la censura reconoce `contraseña`;
  - un fichero que el clasificador deniega por nombre se deniega como operando literal de cualquier comando de shell, no solo de los lectores;
  - el handbook describe el límite; paridad Node y Go, y revisión de confianza.
- **Hecho cuando:** un corpus compartido por Node y Go fija qué ve cada guard; el pre-commit rechaza cada caso que la censura censura; los falsos positivos de arriba pasan; `tac` o `python3 -c` sobre una clave privada dan `deny`.
- **Como quedó (2026-11-17):** la denegación como argumento de «cualquier comando» vale solo para las claves SSH. Aplicada a todos los ficheros denegados, bloqueaba usos corrientes que no imprimen nada (`curl --key client.key`, `openssl req -key server.key`, `npm publish --userconfig ~/.npmrc`, `jq .data.key`); esos ficheros se deniegan por las vías que los leen. El escáner trata además el `key` con un prefijo desconocido, y la censura gana las cadenas de conexión, que no estaban en la propuesta.

### E1.95 — `secret-guard-file-kinds`

- **Origen:** los avisos de la cuarta y la quinta revisión de confianza de E1.92 que no cabían en una corrección acotada, y la decisión que E1.92 dejó al usuario.
- **Decisión del usuario (2026-11-17):** quiere el modo de fichero de configuración, y dejó el orden a criterio del agente. Va detrás de E1.93, para que su revisión de confianza ya corra en `premium`, y delante de E1.77, porque cierra límites que el handbook de E1.92 deja escritos.
- **Alcance:**
  - un modo de fichero de configuración (`.yml`, `.yaml`, `.ini`, `.properties`, `appsettings*.json`…) en el que la censura y el pre-commit ven `password: valor` sin comillas y las contraseñas solo de letras; la lista exacta de ficheros es un hecho abierto del cambio;
  - una clave privada bajo `.ssh` con un nombre que no es `id_*` ni `*.key` (`aws-prod.pem`, `deploy_key`) se deniega por nombre, sin denegar `config`, `known_hosts` ni `*.pub`;
  - un directorio cuyo nombre empieza por `id_` deja de denegarse como operando de un lector (`rg TODO id_service/`) y como ruta de una herramienta de lectura;
  - tres retoques que dejó el último validador de E1.92: el caso `( cd sub && npm test )` en el corpus, decir en la spec que la confirmación por contenido de una clave con otro nombre solo vale para los lectores, y quitar la entrada `{` de la lista de envoltorios, que ya no casa nunca.
- **Hecho cuando:** el corpus compartido fija los tres casos en Node y Go, y el handbook retira esos límites.
- **Decisiones del usuario (2026-11-17), «todas las recomendadas»:**
  - Ficheros de configuración: por extensión `.yml`, `.yaml`, `.ini`, `.properties`, `.toml`, `.conf` y `.cfg`; por nombre `appsettings*.json`, `local.settings.json`, `config.json`, `config.<entorno>.json` y `settings.json`. El resto de los JSON queda fuera.
  - Bajo `.ssh` se deniega todo salvo `config`, `known_hosts`, `known_hosts.old`, `authorized_keys`, `authorized_keys2`, `environment`, `rc`, `allowed_signers`, `revoked_keys` y los `*.pub`.
- **Lo que salió de medir** (ficheros de configuración versionados de 15 repositorios del usuario, y los de `node_modules`, `/usr/share` y `/etc`, sin imprimir valores):
  - Con cualquier valor de 4 caracteres o más, `id-token: write` de un workflow daba un falso positivo. Por eso solo los nombres de contraseña aceptan un valor solo de letras; un token, una clave y `secret` siguen pidiendo forma de secreto (`existingSecret: redis-auth` nombra un objeto).
  - Las traducciones (`locale/de-DE.ini`) daban 127 de las 144 detecciones nuevas. Quedan fuera lo que hay bajo `locale(s)/`, `i18n/`, `l10n/`, `lang(s)/` o `translation(s)/` y los bundles `messages_es.properties`. Las que quedan (18, con la regla final) son contraseñas de ejemplo y un token real; en los repositorios del usuario no hay ninguna.
- **Lo que entra además:** leer el directorio `.ssh` entero con un lector o una herramienta de lectura (`grep -r … ~/.ssh`) se deniega, porque la regla nueva no valdría si el directorio se pudiera leer de una vez; un comodín o una expansión bajo `.ssh` se deniega salvo `*.pub`, lo que sustituye a la comparación con los nombres de OpenSSH; `mkdir`, `rmdir` y `cd` se suman a los comandos que nombran sin leer.
- **Límites que quedan escritos en el handbook:** el modo de fichero de configuración necesita que la llamada nombre el fichero (una búsqueda sobre un directorio se censura como código) y no añade una confirmación de lectura en los hosts que no reescriben la salida; un comando que no es lector y copia `.ssh` entero (`rsync`) no se ve.

### E1.96 — `secret-guard-chdir-forms`

- **Origen:** observación no bloqueante del validador de la segunda revisión de confianza de E1.95.
- **Comprobación en 8c53f6b2:** con un directorio ficticio `id_ed25519`, Node y Go ya denegaban la lectura tras `x) cd`, `a|x) cd` y una segunda rama `x) cd`. Fallaban cuatro declaraciones de función y las ramas `(x) cd` y `x)cd`.
- **Corrección:** el detector reconoce el comienzo del cuerpo y deja de confiar en el directorio inicial tras `cd`, `pushd` o `popd`. El [corpus compartido](../../internal/testdata/secret-guards/cases.json) conserva la exención cuando `cd` solo es un argumento, un patrón o texto entre comillas.

### E1.97 — `archive-scan-friction`

- **Origen:** la entrega de E1.95. El usuario aprobó saltar el escáner para el commit del archivo «como opción excepcional» y pidió la fila si quita fricción.
- **Problema:** `state.yaml` guarda literalmente los hallazgos de los revisores. En un cambio que revisa los guards de secretos, esos hallazgos citan ejemplos con forma de secreto, como una contraseña de ejemplo asignada entre comillas, y el pre-commit bloquea el commit del archivo. El fichero es del CLI: no se puede editar ni lleva `ospec:allow-secret`. La única salida hoy es `DISABLE_AGENT_SHIELD=true`, que apaga el escáner para todo el commit.
- **Garantía que protege:** el pre-commit como barrera (principio 9). Una excepción que el usuario tiene que conceder a mano en cada cambio de este tipo acaba concediéndose sin mirar.
- **Hechos abiertos:** si el CLI censura los ejemplos con forma de secreto al guardar un hallazgo, de modo que el archivo pase el escáner por construcción, o si el pre-commit exime los ficheros que solo escribe el CLI; qué impide en el segundo caso esconder un secreto real en uno de ellos.
- **Depende de:** E1.91, por orden del usuario del 2026-12-09; va antes de E1.119, E1.96 y los avisos del guard, los próximos cambios que tocan los guards.
- **Hecho cuando:** el archivo de un cambio cuyos hallazgos citan un ejemplo con forma de secreto se confirma sin saltar el escáner, y un secreto real en ese mismo archivo sigue bloqueando el commit.

### E1.98 — `own-skills`

- **Origen:** E1.78. Al medir el texto de terceros, el usuario pidió alejarse de gentle-ai con skills propias y mejoradas: le sirvió de base al principio, pero no quiere depender de él.
- **Problema:** chained-pr (94 % de líneas idénticas), cognitive-doc-design (97 %), comment-writer y skill-creator (89 %), work-unit-commits (76 %), judgment-day (48 %), la parte de `sdd-apply` (32 %) y las referencias de testing de stack-go conservaban el texto de gentle-ai. Mientras fuera así, `NOTICE` tenía que llevar su aviso MIT.
- **Alcance:** una versión propia de cada una, escrita desde lo que ospec necesita hoy y no como paráfrasis del original, que seguiría siendo obra derivada.
- **Garantía que protege:** que ospec no dependa del texto de otro proyecto para sus skills.
- **Decisión del usuario (2026-11-17):**
  - El trabajo se reparte en varios cambios. Este lleva las seis skills de utilidad y las referencias de testing de stack-go; `sdd-apply` va en E1.101 y el catálogo de sinks en E1.100.
  - La guía de estilo propia describe lo que el tooling de ospec exige, y la sección 3 de la spec de skills cambia con ella.
  - Ninguna skill fija el español. El idioma es el del proyecto: se declara y el CLI lo imprime. Gobierna commits, PR, changelog, documentación y comentarios de código, y la documentación y los comentarios son concisos y funcionales, sin nombrar el harness ni los motivos de la sesión.
  - Las skills conservan sus nombres.
  - Todo sigue la dirección de ospec hoy: foundation e IDD, con compatibilidad con SDD.
- **Lo que salió en el cambio:**
  - **Skills.** Las siete piezas miden 0 % de líneas de 30 caracteres o más idénticas a las del clon de gentle-ai, salvo tres modismos de Go en los ejemplos de testing. Ya no repiten valores que calcula el CLI: citan `ospec team` para el presupuesto de revisión, la estrategia de entrega y el idioma. `chained-pr` corta la cadena en commits de un historial lineal e integra con `git merge`, porque los hooks niegan el push forzado; `judgment-day` fija el árbol que se juzga y solo acepta hallazgos con evidencia; `skill-creator` decide antes si la guía debe ser una skill, una regla, un check o un ADR.
  - **Guía y spec.** Solo las reglas de una skill las lee un programa, bajo un encabezado que acaba en `Rules`. La sección 4.3 de la spec decía que el registro también leía patrones y gates y que, sin sección de reglas, tomaba las quince primeras viñetas; el código no hace ninguna de las dos cosas, y la spec lo dice ahora.
  - **Idioma.** `delivery.language` en `idd/config.yaml` es una etiqueta (`es`, `en`, `pt-BR`) que se acepta sin distinguir mayúsculas. `ospec team` da sus reglas y `ospec next` devuelve la etiqueta en cada paso de un cambio abierto. Sin declarar, `next` sugiere `language-undeclared` y el agente propone el idioma del historial. El texto que se añade a un fichero ya escrito en otro idioma conserva ese. `branch-pr`, `caveman` y `gh-release-notes` también fijaban el español y dejan de hacerlo. Este repositorio declara `es`.
  - **Reglas.** Las cuatro reglas de comportamiento de `rules/no-model-attribution.instructions.md` idénticas a las de gentle-ai tienen texto propio.
  - **`NOTICE`.** La sección de gentle-ai solo lista `sdd-apply`.
- **Hecho cuando:** ninguna de esas skills conserva partes sustanciales de gentle-ai, medidas con la comparación de líneas de E1.78. Que la sección de gentle-ai salga de `NOTICE` pasa a E1.101.

### E1.100 — `own-sink-catalog`

- **Origen:** E1.98. `scripts/lib/idd-sinks.js` adapta el catálogo de sinks de gentle-ai (`internal/reviewtransaction/risk_dangerous_sink.go`) y lleva su aviso MIT dentro del fichero. El usuario pidió corregirlo y mejorarlo para que encaje con ospec.
- **Problema:** mientras el catálogo sea una adaptación, ospec sigue llevando texto de gentle-ai fuera de las skills.
- **Alcance:** un catálogo propio, derivado de las debilidades que la señal `security-boundary` quiere ver y de las API de cada lenguaje, con sus tests. Es código de la señal de seguridad: lleva revisión de confianza.
- **Garantía que protege:** la señal de seguridad por contenido (E1.50) no pierde ningún sink que hoy detecta.
- **Hechos abiertos:** qué debilidades cubre y en qué lenguajes; si algún sink actual se retira.
- **Hecho cuando:** el fichero no conserva el aviso de gentle-ai porque ya no adapta su catálogo, y los tests de `idd-sinks` y de `idd-signals` siguen detectando lo que detectaban.
- **Respuestas del usuario (2026-11-18, gate `open-facts`, las recomendadas):**
  - El catálogo cubre lo que detectaba y las formas que se escapaban dentro de las mismas debilidades. CWE-79 y el cifrado débil van a E1.102.
  - Los mismos nueve lenguajes: Go, JS/TS, Python, Java/Kotlin, C#, Ruby, PHP, Rust y shell.
  - No se retira ningún sink, y las etiquetas se conservan: forman parte de la clave con la que se guardan las respuestas que retiran la señal.
- **Lo que salió en el cambio:**
  - **Estructura.** Cada debilidad declara su etiqueta y sus reglas por lenguaje, y `sinkOf` recorre las reglas de la extensión en el orden de las debilidades. La debilidad nueva, la comprobación de host SSH desactivada (CWE-322), va la última para no quitarle la etiqueta a una línea que otra ya nombraba.
  - **Formas nuevas.** Entre otras: `InsecureSkipVerify` asignado, `curl -sSk`, `wget --no-check-certificate`, `CURLOPT_SSL_VERIFYHOST`, `checkServerTrusted` con `throws`, `ssh.InsecureIgnoreHostKey()` y `AutoAddPolicy`, `dill` y `jsonpickle`, `exec()` de Python, `os.popen` y `os.system` con variable, `spawn` con `shell: true`, `Runtime.exec` compuesto, `md5.Sum([]byte(password))`, `cors({ origin: '*', credentials: true })`, `csrf(c -> c.disable())` y `DisableAntiforgery()`.
  - **Modos de fichero.** `chmod` cuenta con cualquier modo que deje escribir a otros, porque la umask no lo filtra. Un fichero que se crea con `mkdir`, `open` o `WriteFile` sí pasa por la umask: ahí solo cuentan 0777, y 0666 en las llamadas que ya se detectaban. Un número dentro de una ruta o la máscara de `mode & 0o777` no son modos.
  - **Sin pérdidas.** El corpus anterior pasa sin cambios, y cada forma que ya se detectaba tiene su caso. Contra el catálogo de `main`, 289 líneas y 2023 variantes de espaciado no pierden ni cambian ninguna etiqueta. Un método `exec` de base de datos (PDO, SQLite3, pg) conserva la de SQL compuesto. La etiqueta solo cambia cuando el SQL compuesto llega a algo que lo ejecuta como comando de shell o como código (`exec` o `system` de PHP y Ruby, `%x[...]` de Ruby, `exec` de Python, `Runtime.exec`): ahora nombra ese comando o ese código. En el código de producto de 16 repositorios locales (unas 700 000 líneas), los únicos hits nuevos son cinco `exec(compile(...))` de Python, que sí evalúan código.
  - **Texto propio.** Quedan 6 de las 53 expresiones del original y las seis son el nombre de una API escrito de la única forma natural (`\bObjectInputStream\s*\(`, `\bDtdProcessing\.Parse\b`…); ninguna línea de 30 caracteres o más coincide.

### E1.101 — `own-sdd-apply`

- **Origen:** E1.98, que la dejó fuera por ser una skill de fase del kernel de SDD con tests de contrato sobre su texto.
- **Problema:** `skills/sdd-apply/SKILL.md` conserva un 35 % de líneas largas idénticas a las de gentle-ai, sobre todo los pasos y la plantilla del resumen que devuelve.
- **Alcance:** una versión propia que conserve el contrato de la fase: los tests de `scripts/recommendation-ambiguity-contract.test.js`, `scripts/compact-lite-contract.test.js` y `scripts/eje-b-contract.test.js` siguen pasando. SDD sigue siendo compatible; la dirección es foundation e IDD.
- **Garantía que protege:** que SDD aplique las tareas igual que hoy.
- **Hecho cuando:** `sdd-apply` no conserva partes sustanciales de gentle-ai, `NOTICE` pierde la sección de gentle-ai y `metadata.author` de la skill nombra solo al autor del repositorio. Entonces el usuario decide si el README sigue diciendo que ospec se basa en gentle-ai.
- **Lo que cambió al abrirlo (2026-11-20):** E1.78 midió contra el árbol actual de gentle-ai, que ya había retirado SDD (commit `e219644b2`). Contra todas las versiones de su historial, `sdd-apply/SKILL.md` conservaba el 39 % de sus líneas largas y su módulo `strict-tdd.md` el 81 %, y otras catorce skills y `agents/sdd-orchestrator.agent.md` también conservaban texto suyo: issue-creation el 95 %, sdd-onboard y sdd-explore el 90 %, `strict-tdd-verify.md` el 71 %, sdd-spec, sdd-tasks, sdd-propose y skill-registry entre el 61 % y el 67 %, y branch-pr, sdd-design e `init-details.md` de sdd-init entre el 52 % y el 58 %. `NOTICE` solo listaba `sdd-apply`, así que el «Hecho cuando» de arriba ya no se podía cumplir solo con esta skill.
- **Respuestas del usuario (2026-11-20, gate `open-facts`, las recomendadas):**
  - E1.101 reescribe solo `sdd-apply`, y en el mismo cambio corrige la lista de gentle-ai de `NOTICE` y el `metadata.author` de las skills que conservan su texto. La sección de gentle-ai se queda; el resto va a E1.105 y E1.106.
  - `strict-tdd.md` entra, con su formato de evidencia tal cual.
  - La herramienta de medida contra todo el historial entra en el repositorio como script de desarrollo, y E1.99 anota que ECC y Caveman pueden tener el mismo fallo.
- **Lo que salió en el cambio:**
  - **`sdd-apply`.** `SKILL.md` y `strict-tdd.md` tienen texto propio: de sus 384 líneas largas solo coinciden con gentle-ai el campo `disable-model-invocation: true` y el separador de una tabla. La skill cita las funciones del runtime que deciden (`prepareRemediation`, `captureCandidateSnapshot`, `recordRemediationAttempt`, `resolveRemainingTasks`, `classifyRemediation` y `reduce`, `runRecoverySuccessorRecheck`) en lugar de repetir sus comprobaciones. El módulo de Strict TDD escribe el vocabulario de cada columna de la tabla TDD Cycle Evidence que lee sdd-verify, y los campos del bloque `json:strict-tdd-evidence`. En un refactor que conserva el comportamiento, los tests que ya lo fijan cuentan como tests de aprobación, como ya pedía `strict-tdd-verify.md`.
  - **Medida.** `scripts/third-party-overlap.js` cuenta las líneas de 30 caracteres o más idénticas a cualquier versión alcanzable desde cualquier ref de un clon, filtrando por extensión (`md`, `mdx` y `txt` por defecto). No corre en CI porque necesita el clon. Contra el código de gentle-ai (Go, JS, shell, YAML), el código de ospec solo coincide en modismos, el 0,9 % de sus líneas largas.
  - **`NOTICE`.** Nombra a gentle-ai en cada skill o fichero que conserva 10 líneas largas idénticas o más: `_shared`, branch-pr, issue-creation, sdd-archive, sdd-clarify, sdd-design, sdd-explore, sdd-init, sdd-onboard, sdd-propose, sdd-spec, sdd-tasks, sdd-verify, skill-registry y `agents/sdd-orchestrator.agent.md`. Esas skills nombran a sus autores en `metadata.author`, y `scripts/docs-figures.test.js` comprueba ahora también que cada skill que `NOTICE` lista los nombra.
  - **La frase del README.** La decisión quedó para cuando la sección de gentle-ai saliera de `NOTICE`, y el usuario la tomó en E1.106.

### E1.102 — `sink-catalog-xss-crypto`

- **Origen:** E1.100. El usuario eligió dejar estas dos debilidades para una fila propia, justo detrás.
- **Problema:** el catálogo de sinks no ve la salida HTML sin escapar (`dangerouslySetInnerHTML`, `innerHTML` compuesto, `bypassSecurityTrustHtml`, `v-html`, `mark_safe`, `template.HTML`, `Html.Raw`) ni el cifrado débil (DES, RC4, modo ECB).
- **Alcance:** las dos debilidades en los lenguajes del catálogo, más las plantillas `.vue`, `.svelte` y `.astro` para CWE-79, con un corpus de falsos positivos: insertar HTML ya saneado es un uso legítimo frecuente.
- **Garantía que protege:** la señal de seguridad por contenido (E1.50) sin una revisión de confianza por cada componente que pinta HTML de confianza.
- **Hechos abiertos:** qué formas de CWE-79 cuentan solo con un valor compuesto o variable; si el cifrado débil cuenta siempre o solo con datos que no sean de prueba.
- **Hecho cuando:** el corpus encuentra las dos debilidades, sus formas seguras no derivan la señal y el barrido de repositorios de E1.100 no da falsos positivos nuevos.
- **Respuestas del usuario (2026-11-18, gate `open-facts`, las recomendadas):**
  - Las API hechas para saltarse el escape del framework cuentan salvo con un único literal constante; las del DOM, solo con un valor compuesto o variable. `[innerHTML]` de Angular no cuenta porque Angular lo sanea, ni `.html()` de jQuery.
  - Neutraliza la línea un saneador de librería que envuelve el valor entero o una plantilla en la que cada interpolación pasa por una función de escape. Un valor saneado en otra línea cuenta, y `JSON.stringify` no neutraliza salvo que la misma línea escape `<`.
  - `.vue`, `.svelte`, `.astro` y `.html` reciben las formas de plantilla y todas las reglas de JS. Las plantillas de servidor (`.cshtml`, `.razor`, `.erb`, `.ejs`, `.hbs`, `.handlebars`, `.jinja`, `.jinja2`, `.j2`, `.twig`) pasan a ser código de producto.
  - El cifrado débil es DES, 3DES, RC2, RC4, Blowfish y el modo ECB de cualquier cifrado, al cifrar y al descifrar, en la llamada que elige el algoritmo.
- **Lo que salió en el cambio:**
  - **Etiquetas.** `unescaped HTML output (CWE-79)` y `weak cipher (CWE-327)` van al final del catálogo, detrás de CWE-322. Las de antes no cambian de sitio, y un test fija el orden completo.
  - **Valores seguros.** Además de lo acordado, no cuentan los números (aritmética sin `+` entre operandos simples, `Math.*`, `length`, `toFixed`), los ternarios y las listas `items.map((x) => <html>).join('')` cuyas ramas o cuerpo son seguros. Tampoco un `include` de EJS ni el `{{{body}}}` de un fichero bajo `layouts/` de Handlebars. Un valor anidado tan hondo que desborda la pila cuenta como sink en lugar de tumbar `ospec check`.
  - **Lo que la revisión de confianza corrigió.** Un valor que sigue en la línea de abajo, como lo dejan los formateadores (`el.innerHTML =`, `return mark_safe(`, un `+` al final, una etiqueta sin cerrar), cuenta. `%` solo es aritmética con un número a su izquierda, porque en Python y Ruby formatea texto. Un comentario al final de la línea no es una división. `replace` solo escapa con una expresión con `g`, o con `replaceAll`, y solo cuando es la última llamada de una cadena que forma todo el valor. En Python, Ruby y Jinja, `*` solo es aritmética entre números, porque texto por número repite el texto. `dangerouslySetInnerHTML` cuenta con cualquier valor salvo un `__html:` en línea que sea seguro. Una asignación sin punto y coma cuya línea de abajo en el fichero, cambie o no, abre con un operador sigue en ella y cuenta; una línea añadida de otro hunk no la continúa (`sink-next-line-adjacent`). En Handlebars, que no tiene operadores, `{{{ }}}` solo es seguro con un literal constante, y en Astro un `set:html` entre comillas invertidas es una plantilla literal. Los operandos se leen en una sola pasada, sin el retroceso exponencial de una expresión regular.
  - **Comentarios.** Cada plantilla salta solo los comentarios de su sintaxis (`<!-- -->` y los de JS en Vue, Svelte y Astro, `@* *@`, `<%# %>`, `{{!-- --}}`, `{# #}`). Una plantilla de servidor renderiza lo que lleva un comentario HTML, así que ahí ese comentario no se salta, y un `.html` puede ser una plantilla de Jinja, Django o Thymeleaf: en él no se salta ninguna línea.
  - **Sin pérdidas.** Contra el catálogo de `main`, ninguna línea de código de producto de los 17 repositorios locales (unas 770 000) pierde ni cambia su etiqueta, y ninguna da cifrado débil. Las 8 líneas nuevas son de CWE-79: tres escriben un valor sin escapar, y cinco son seguras por código de otra línea (una función que escapa `<`, DOMPurify en la línea anterior, un icono constante, CSS propio, una función numérica), que según la respuesta del usuario cuentan y se retiran con su respuesta.
  - **Fuera.** `{% autoescape off %}` de Django y Jinja y `Environment(autoescape=False)` no se detectan, como tampoco `.html()` de jQuery.

### E1.103 — `product-ext-mts-cts`

- **Origen:** E1.100, al revisar las extensiones del catálogo de sinks.
- **Problema:** `PRODUCT_EXT` (`scripts/lib/idd-signals.js`) no reconoce `.mts` ni `.cts`. Un módulo TypeScript con esas extensiones no cuenta como código de producto: no deriva `untested-product`, `persistent-data` ni `security-boundary` por contenido.
- **Depende de:** E1.115, por orden del usuario del 2026-12-09: las dos cambian `scripts/lib/idd-signals.js`.
- **Alcance:** las dos extensiones en `PRODUCT_EXT`, en los nombres de test de JS/TS y en las reglas de JS del catálogo de sinks.
- **Hecho cuando:** un `.mts` o un `.cts` cambiado cuenta como código de producto, y un `*.test.mts` como test.
- **Decidido en el gate `open-facts`** (2026-12-09, todas las recomendadas): un `.mts` o un `.cts` cuenta como producto sea cual sea su contenido, igual que un `.ts` aunque sea un vídeo MPEG-TS. Entran en el cambio `.d.mts` y `.d.cts` como documentos de contrato de Node, junto a `**/*.d.ts` (`scripts/lib/idd-contracts.js`), y las listas propias de `scripts/lib/review-dimensions.js`, que tampoco tenían `.cjs`. REQ-idd-012 nombra las dos extensiones con la marca E1.103, y REQ-idd-015 los ficheros de declaración de Node.
- **Construido el 2026-12-09:** `PRODUCT_EXT` y los nombres de test de JS/TS (`scripts/lib/idd-signals.js`) y el lenguaje `js` del catálogo de sinks (`scripts/lib/idd-sinks.js`, reglas y sintaxis de comentarios) incluyen `.mts` y `.cts`. El patrón de Node pasa a `**/*.d.{ts,mts,cts}`. `RUNTIME_EXTENSIONS`, el modo `javascript` y el estilo de comentario `slash` de `review-dimensions.js` reconocen `.mts`, `.cts` y `.cjs`; su copia del fixture de `scripts/configure` y las golden de los cinco hosts se regeneran.

### E1.104 — `ui-file-server-templates`

- **Origen:** E1.102, al convertir las plantillas de servidor en código de producto.
- **Problema:** `UI_FILE` (`scripts/lib/idd-facts.js`) solo reconoce `.html`, las hojas de estilo, `.jsx`, `.tsx`, `.vue`, `.svelte` y `.astro`. En un proyecto con código, una feature que toca una plantilla de servidor no cubre las categorías de estado en la URL y de accesibilidad, porque desde E1.117 deciden los ficheros que toca el cambio.
- **Depende de:** E1.117, por orden del usuario del 2026-12-09: las dos tratan los hechos de UI de `scripts/lib/idd-facts.js`.
- **Alcance:** las extensiones de plantilla que E1.102 añadió a `PRODUCT_EXT`, también en `UI_FILE`, con su test.
- **Hecho cuando:** un `feature` cuyo plan o diff toca un `.cshtml`, un `.erb` o un `.jinja` cubre las siete categorías.
- **Decidido en el gate `open-facts`** (2026-12-15, las recomendadas, en la ejecución automática): una plantilla cuenta por su última extensión, como en `PRODUCT_EXT` y como cualquier `.html`, aunque delante lleve un formato de datos o de configuración (`nginx.conf.j2`, `database.yml.erb`): una regla por la extensión interior dejaría sin la pregunta de accesibilidad vistas reales como `show.turbo_stream.erb`. Una plantilla es UI también al decidir si el proyecto tiene código, así que uno cuyo único código son plantillas cubre las siete, como uno con solo un `index.html`.
- **Construido el 2026-12-15:** `UI_FILE` (`scripts/lib/idd-facts.js`) reconoce las diez extensiones de plantilla de E1.102. REQ-idd-018 las nombra con un escenario propio, y `skills/idd/references/open-facts.md` y el handbook ponen `.cshtml`, `.erb` y `.jinja` como ejemplo.

### E1.105 — `own-sdd-phase-skills`

- **Origen:** E1.101, al medir contra todo el historial de gentle-ai.
- **Problema:** conservan texto de gentle-ai sdd-onboard y sdd-explore (90 %), `sdd-verify/strict-tdd-verify.md` (71 %), sdd-spec (67 %), sdd-tasks (65 %), sdd-propose (64 %), sdd-design (56 %), `sdd-init/references/init-details.md` (52 %), `sdd-verify/references/report-format.md` (36 %), sdd-archive (13 %) y sdd-clarify (12,5 %), las referencias de `_shared` (`openspec-convention.md`, `sdd-phase-common.md`, `persistence-contract.md`, `skill-resolver.md`) y `agents/sdd-orchestrator.agent.md` (16 %). Son unas 830 líneas largas.
- **Alcance:** versiones propias, como en E1.101: el contrato de cada fase se conserva y la skill cita las funciones del runtime que deciden. `strict-tdd-verify.md` sigue leyendo el vocabulario de evidencia que fija `sdd-apply/strict-tdd.md`.
- **Garantía que protege:** que SDD se comporte igual que hoy, con los tests de contrato de cada fase en verde.
- **Hecho cuando:** `scripts/third-party-overlap.js` contra el clon de gentle-ai no da más que literales sin contenido en esos ficheros, y `NOTICE` y `metadata.author` dejan de nombrar a gentle-ai en ellos.
- **Respuestas del usuario (2026-11-20, gate `open-facts`, las recomendadas):**
  - E1.105 va antes que E1.106.
  - Cinco cambios: sdd-explore, sdd-propose y sdd-spec; sdd-design y sdd-tasks; sdd-verify con `strict-tdd-verify.md` y `report-format.md`; sdd-init, sdd-onboard, sdd-archive y sdd-clarify; y las referencias de `_shared`, el agente orquestador y las dos frases que gentle-ai conserva en `sdd-baseline` y `sdd-reconcile`. Cada cambio va en una PR de una cadena `feature-branch-chain`, y las cinco se fusionan, con una sola release, cuando el quinto esté listo.
  - Un fichero con el 50 % o más de líneas largas de gentle-ai se reescribe entero; por debajo, solo los pasajes que coinciden.
  - Los nombres de los campos del pronóstico de review de sdd-tasks (`Decision needed before apply`, `Chained PRs recommended`, `Chain strategy`, `400-line budget risk`) se conservan como literales de interfaz, porque los leen sdd-apply, el orquestador, la documentación y estados ya escritos.
- **Lo que salió en los cambios:**
  - **sdd-explore, sdd-propose y sdd-spec** (`own-sdd-phase-skills`). Texto propio en las tres: de sus 270 líneas largas solo coinciden con gentle-ai el campo `disable-model-invocation: true` de cada una y la ruta `openspec/changes/{change-name}/`. Las plantillas de `exploration.md`, `proposal.md`, `proposal-lite.md` y las specs conservan los encabezados que leen las demás fases y el archivado; cambian sus marcadores y las columnas de las tablas que nada lee. La plantilla delta de una requirement modificada muestra ahora su id, como ya pedía la regla de copiar el bloque entero. sdd-spec cita `validateEnvelope` como la función que rechaza un éxito sin las cuatro señales de ambigüedad.
  - **sdd-design y sdd-tasks** (`own-sdd-design-tasks`). Texto propio en las dos: de sus 271 líneas largas coinciden con gentle-ai el campo `disable-model-invocation: true` y la ruta `openspec/changes/{change-name}/` de cada una, y en sdd-tasks las cuatro líneas de guarda del pronóstico de review, en la plantilla y en el bloque que las fija, que son los literales de interfaz aceptados. sdd-design conserva el paso 3b, `decisions/dc-NNN.md`, los cuatro criterios de decisión significativa y las secciones del registro. sdd-tasks conserva el formato de línea de tarea y cita `resolveRemainingTasks` como la función que lo lee, y los encabezados que leen sdd-apply, el orquestador y la guarda de colisiones.
  - **sdd-verify** (`own-sdd-verify`). `strict-tdd-verify.md` (71 %) se reescribe entero, y en `SKILL.md` y `report-format.md` cambian solo los pasajes que coincidían. De sus 360 líneas largas solo coincide con gentle-ai `disable-model-invocation: true`. El módulo de Strict TDD nombra todo el vocabulario que escribe sdd-apply, también `DEFERRED` en Safety Net y `➖ Deferred` en TRIANGULATE, con el veredicto que ya tenían: el primero no da hallazgo por sí solo y el segundo no exime del WARNING de triangulación. Se conservan los pasos que citan otras piezas, la taxonomía de severidades de la memoria operativa, los niveles de evidencia, `verify_outcome`, los umbrales de cobertura y de dobles, el veredicto y los CRITICAL que lee sdd-archive, y los encabezados Traceability Matrix y Assumption Reconciliation.
  - **sdd-init, sdd-onboard, sdd-archive y sdd-clarify** (`own-sdd-init-onboard-archive-clarify`). sdd-onboard (90 %) y `init-details.md` (52 %) se reescriben enteros, y en sdd-init, sdd-archive y sdd-clarify cambian solo los pasajes que coincidían. De sus 504 líneas largas solo coincide con gentle-ai `disable-model-invocation: true` de cada skill. Por respuesta del usuario, sdd-onboard deja de contradecirse: es el ejecutor del agente `sdd-onboard`, se para con `question_gate` para elegir la mejora y para aprobar la propuesta, y termina en verify con `next_recommended: sdd-archive`, de modo que el orquestador archiva con su guarda y el runtime como en cualquier cambio. Su explicación de verify usa los niveles de evidencia y el resultado ✅/❌ de sdd-verify. La plantilla de capacidades de testing de init pasa a una sola tabla. sdd-archive conserva Plan-and-Report, el bloque Cost, el paso de `decisions.md` con las guardas B4 y B5 y el paso 4b; sdd-init, el puente federado; sdd-clarify, el puntero al contrato de la opción recomendada.
  - **Referencias de `_shared`, el orquestador, sdd-baseline y sdd-reconcile** (`own-sdd-shared-orchestrator`). `_shared/SKILL.md` (71 %) se reescribe entero, y en `openspec-convention.md`, `persistence-contract.md`, `sdd-phase-common.md`, `skill-resolver.md` y `agents/sdd-orchestrator.agent.md` cambian solo los pasajes que coincidían, como las dos frases de `sdd-baseline` y `sdd-reconcile`. De sus 998 líneas largas solo coinciden con gentle-ai `disable-model-invocation: true`, el encabezado `## Project Standards (auto-resolved)` que el orquestador pega en cada lanzamiento y que las fases buscan, y los títulos `SDD Init Guard (MANDATORY)` y `Review Workload Guard (MANDATORY)`, que citan la spec de agents y otras piezas. Por respuesta del usuario, las referencias dan una sola regla sobre `state.yaml`: el runtime proyecta `phases.*`, `status`, `last_updated` y `blocking_questions` desde el sobre de la fase, también en blocked, y una fase escribe solo los bloques que su skill nombra. También dicen que el orquestador pasa siempre `openspec` sin preguntar, y que `none` queda para una fase lanzada sin modo o a la que se pide solo salida inline. La guarda de review lista las cuatro líneas literales del pronóstico, con `Chain strategy`, y el orquestador dice que `/sdd-explore` guarda `exploration.md` cuando el cambio tiene nombre.

### E1.106 — `own-utility-skills`

- **Origen:** E1.101, con la misma medida.
- **Problema:** issue-creation (95 %), skill-registry (61 %) y branch-pr (58 %) conservan texto de gentle-ai de antes de que este los reescribiera. E1.98 solo quitó el español fijo de branch-pr.
- **Alcance:** versiones propias de las tres, desde lo que ospec necesita hoy, con los nombres de siempre.
- **Hecho cuando:** las tres pasan la medida, y con E1.105 hecho la sección de gentle-ai sale de `NOTICE`. Entonces el usuario decide si el README sigue diciendo que ospec se basa en gentle-ai.
- **Lo que cambió al abrirlo (2026-11-23):** el usuario pidió mejorar las tres skills y alinearlas con el harness, no solo cambiarles el texto. Cada una fallaba en algún caso real. La de registro mandaba escanear a mano y escribir una caché que el hook `SessionStart` descarta, porque la spec lo declara único escritor. branch-pr exigía una plantilla, shellcheck y dos jobs de CI que este repositorio no tiene. issue-creation describía el flujo de aprobación del repositorio de gentle-ai.
- **Respuestas del usuario (2026-11-23, gate `open-facts`, las recomendadas):**
  - El registro lo construye una orden nueva, `ospec registry`, con el constructor del hook. La skill queda como guía, y sdd-init, `init-details.md`, `persistence-contract.md` y `skill-resolver.md` citan la orden.
  - El registro conserva las entradas de hoy, las skills instaladas de ospec. Las skills y las convenciones del proyecto pasan a E5.15.
  - issue-creation es genérica: el issue se escribe como la intención de un cambio futuro. Sigue en `--with-extras`.
  - branch-pr se organiza por ciclo de vida y lee del proyecto lo que el proyecto decide, con la spec de skills §6a actualizada.
  - La frase del README pasa a contar el origen.
  - Sin OpenSpec inicializado, `ospec registry` no escribe nada y lo dice. Una skill sin disparador o sin reglas es un aviso con salida 0.
- **Lo que salió en el cambio:**
  - **`ospec registry`.** `refreshRegistryCache`, en `scripts/lib/skill-registry.js`, es el único constructor de la caché, y lo llaman el hook y la orden. Los dos escriben la misma caché con las mismas skills, y cada uno reutiliza la que escribió el otro. La orden da `generated`, `reused` o `skipped`, el número de entradas y cuántas llevan reglas. Avisa de las entradas sin reglas y de las que solo casan por su nombre, porque no tienen `Trigger:` ni `capabilities`. Una instalación sin skills es el rechazo `registry-skills-missing`, que conserva la caché que hubiera.
  - **skill-registry.** Pasa de 172 a 68 líneas. Dice para qué sirve el registro, que IDD no lo usa, qué hace que una skill llegue a un subagente y cómo leer los avisos de la orden. Ya no manda leer cada `SKILL.md` ni escribir la caché.
  - **branch-pr.** Pasa de 222 a 133 líneas. Una tabla dice de qué línea de `ospec team` sale cada valor (base, PR en vuelo, presupuesto de review, idioma, release) y qué hacer en un proyecto sin `ospec`. El cuerpo de la PR sale de la plantilla del repositorio o, sin ella, de resumen, cambios y evidencia, tomados de `change.md` en IDD o del informe de verify en SDD. Las etiquetas son las que el repositorio tiene. Nombra las paradas del usuario (subir y abrir, fusionar, publicar) y qué entregar sin `gh` o fuera de GitHub. El mensaje de commit queda en `work-unit-commits`.
  - **issue-creation.** Pasa de 223 a 86 líneas. El issue lleva tipo, resumen, evidencia, resultado observable y preguntas abiertas, que son `--kind`, `--summary`, `--acceptance` y `--open-fact` de `ospec record intent`. Usa las plantillas y etiquetas del repositorio, no publica secretos ni vulnerabilidades y se publica solo con el OK del usuario.
  - **Contratos.** La spec de skills §6a deja de fijar la sección `Multi-Developer Collaboration` y pide que cada valor tenga origen y alternativa; §6b es nueva, para issue-creation. La spec del registro §6.7 describe la orden. `scripts/delivery-skills-contract.test.js` y `scripts/lib/ospec-registry.test.js` los fijan.
  - **Medida.** De las 166 líneas largas de las tres skills, ninguna coincide con gentle-ai. Fuera de ellas ningún fichero llega a 10 líneas largas idénticas, ni en texto ni en código, así que la sección de gentle-ai sale de `NOTICE`, que queda con ECC y Caveman.
  - **README.** Dice que ospec nació a partir de gentle-ai y que ningún fichero conserva una parte sustancial suya.

### Modo automático (2026-11-24)

E1.107 a E1.110 salen del [análisis del 2026-11-24](../analysis/2026-11-24-modo-automatico.md). Es un modo opcional: el interactivo es IDD tal como funciona hoy y sigue siendo el de por defecto. En el automático, un conductor en código ejecuta la cola de un roadmap con una sesión nueva por cambio.

### E1.107 — `delegated-answers`

- **Problema:** un gate solo admite las fuentes `user` y `user-unverified` (`GATE_SOURCES`, `scripts/lib/idd-contract.js`), y `skills/idd/references/approvals.md` manda parar ante una respuesta saltada, vacía o por defecto. Una ejecución sin el usuario delante solo puede pararse en cada gate o registrar como suya una respuesta que no dio, que es lo que E1.49 marca.
- **Garantía que protege:** el principio 8, que este ítem enmienda con un ADR. Una respuesta puede ser delegada cuando el usuario autorizó la ejecución de forma explícita; queda marcada como tal y nunca resuelve un gate bloqueante.
- **Alcance:**
  - Cada pregunta de un gate guarda en el estado la recomendación del modelo, o la marca de que no tiene ninguna.
  - La fuente `delegated` lleva el id de la ejecución que la autoriza. `status`, `close` y la sección `Request and answers` de `change.md` (E1.77) listan cada respuesta delegada.
  - La decide el código: el CLI rechaza `delegated` en `ambiguous-intent`, `irreversible-operation`, `adr-amend-or-contradict`, `contract-removal` y `abandon`, y en una pregunta sin recomendación.
  - Fuera de una ejecución automática la fuente se rechaza y nada cambia: los gates se preguntan y se responden como hoy.
- **Límite declarado:** la marca de ejecución la pone el conductor solo en el entorno de su propia llamada a ospec que registra la respuesta, nunca en el de la sesión del modelo. Dificulta que el modelo se apruebe solo, pero el CLI sigue sin poder verificar quién responde (E1.29).
- **Targets:** los 7, por el CLI común. Los hooks en Go leen el mismo estado.
- **Hechos abiertos:** cómo se declara la recomendación en `record intent` y en los gates que abre `check`; si `checks-changed`, `review-limit` y `base-moved` admiten `delegated` cuando el usuario aprobó sus valores al autorizar la ejecución; qué hace una retracción que pide la respuesta del usuario; cómo se identifica una ejecución.
- **Hecho cuando:** un gate `open-facts` con recomendación en todas sus preguntas se resuelve con `delegated` dentro de una ejecución autorizada y `close` lo lista; el mismo intento fuera de una ejecución, sobre un gate bloqueante o con una pregunta sin recomendación se rechaza con su causa; el corpus compartido lo fija en JS y en Go; el ADR está aceptado.
- **Resuelto el 2026-11-25** (el usuario eligió todas las recomendaciones): la recomendación se registra con `ospec record recommendation --question <n>`, en cualquier gate abierto; `--source delegated` no lleva `--answer`, porque el CLI escribe la respuesta con las recomendaciones; la ejecución se identifica con `OSPEC_AUTO_RUN` y la respuesta exige un turno terminado desde que se abrió el gate; solo `open-facts` la admite, y `checks-changed`, `review-limit`, `base-moved`, `kind-change` y las retracciones siguen esperando al usuario; el estado crece sin subir `idd-state/v1`. Queda para E1.108 el registro de la ejecución en `.ospec/auto/` que el CLI comprobará, abrir `checks-changed`, `review-limit` y `base-moved` cuando el usuario apruebe sus valores al arrancar, y que el conductor ponga `OSPEC_AUTO_RUN` solo en su llamada a ospec, nunca en la sesión del modelo.

### E1.108 — `auto-conductor`

- **Problema:** tras `close`, el traspaso de `memory-loop.md` propone el siguiente ítem en una sesión nueva y espera. Encadenar los cambios de un roadmap exige que el usuario abra cada sesión, y si sigue en la misma, el contexto llega lleno al siguiente cambio. Ningún host deja que un hook o el modelo lo vacíen.
- **Garantía que protege:** el principio 3, porque el conductor solo avanza con el `close` en disco, y el principio 4, porque encadenar, parar y contar los topes lo hace el código.
- **Depende de:** E1.107. Absorbe E5.5.
- **Antes de construir,** se prueba en vivo que `claude -p --permission-mode auto` cierra un cambio IDD sin que el clasificador deniegue las órdenes de ospec, de la memoria o de git. En #475 ese modo denegó escrituras de Engram.
- **Alcance:**
  - `ospec auto start`, `status`, `resume` y `stop`. La cola sale del roadmap del proyecto, con el lector de `ospec snapshot`.
  - Una sesión sin interfaz nueva por ítem, con un encargo corto. El contexto lo recupera la sesión del disco, de `SessionStart` y de la memoria, como cualquier cambio IDD.
  - Reutiliza el conductor del banco: `converse` (`scripts/evals/bench/driver.js`) y los adaptadores de `hosts/` pasan a código de producto, y el banco los consume.
  - Tras cada turno lee `ospec next`. Un gate delegable lo resuelve con las recomendaciones y reanuda la sesión; uno bloqueante deja el bloqueo en `.ospec/auto/`, termina y avisa; con el `close` en disco pasa al siguiente ítem.
  - Antes de cada ítem comprueba que el árbol está limpio, que los checks pasan sobre la base y que el cambio anterior está cerrado.
  - Topes obligatorios al arrancar: cambios, coste o tokens y turnos por cambio. Una cuota agotada pausa la ejecución, que se reanuda después.
  - Entrega: por defecto, un commit local por cambio en su rama y sin push. Subir, abrir la PR, fusionar o publicar solo ocurre si el usuario lo autorizó al arrancar.
  - Informe final: los cambios cerrados, cada respuesta delegada, el coste y el motivo de la parada.
- **Targets:** Claude Code. Antigravity y el resto, en E1.110.
- **Riesgos:** un defecto de un cambio llega a los siguientes, así que la cola para al primer fallo; fuera de Claude los permisos sin supervisión son todo o nada, así que la ejecución pide un árbol de trabajo aislado.
- **Hechos abiertos:** el formato de roadmap que acepta la cola y si admite una lista explícita de ítems; los topes por defecto; cómo avisa de un bloqueo; qué hace con un ítem que no cabe en un cambio; qué estrategia de ramas usa con `delivery.branching: serial`; el modo de permisos por host.
- **Hecho cuando:** en un repositorio de prueba con un roadmap de tres ítems, `ospec auto start` cierra los tres en tres sesiones distintas sin intervención; un ítem con un gate bloqueante para la cola, y `resume` con la respuesta del usuario la continúa; un check en rojo sobre la base para antes de lanzar ninguna sesión; los tests del conductor con un host simulado fijan cada parada; la ejecución en vivo se hace con el modelo barato.
- **Prueba en vivo del 2026-11-26** (Claude Code 2.1.330 y Haiku): con `--permission-mode auto`, las órdenes de ospec, las ediciones, `mem_search` y `mem_save` pasaron sin una sola denegación, así que #475 ya no se reproduce. El `git commit` de la sesión lo denegó el guard de colaboración git de ospec: pide confirmación (`ask`) en todo commit con el árbol sucio, y sin interfaz nadie la da. Antigravity no tenía sesión iniciada en la máquina y no se pudo probar.
- **Resuelto el 2026-11-26** (el usuario eligió todas las recomendaciones): la cola es una lista explícita de 1 a 20 peticiones (`--item`), en su orden y sin leer el roadmap, que armará E1.109; solo Claude Code, y Antigravity pasa a E1.110; topes por defecto de 30 turnos por ítem y 25 USD por ejecución, contando el coste que cada sesión acumula; una sola ejecución activa por repositorio, que no arranca con un cambio abierto ni en la rama por defecto; el estado en `.ospec/auto/<ejecución>/run.json`; el conductor hace el commit de cada cambio cerrado en la rama actual, con tus hooks y sin push; un gate bloqueante deja la ejecución `blocked`, y `resume --answer` lleva la respuesta a la misma sesión; `stop` corta el turno en menos de un segundo. `checks-changed`, `review-limit` y `base-moved` siguen parando la ejecución: delegarlos pide revisar el ADR 0013. Del banco pasan a producto el lanzador del proceso y el resumen del stream-json (`scripts/lib/headless-session.js`); `converse` y la persona se quedan en el banco.

### E1.109 — `execution-mode-choice`

- **Decisión del usuario (2026-11-24):** el modo automático es opcional y ospec pregunta entre interactivo y automático. El interactivo queda como hoy. En la primera versión la elección no se recuerda.
- **Garantía que protege:** el principio 1, porque la pregunta solo aparece cuando hay algo que decidir, y el principio 8, porque elegir automático es la respuesta explícita que autoriza las respuestas delegadas de E1.107.
- **Depende de:** E1.108.
- **Alcance:**
  - La pregunta aparece cuando hay una cola: en el traspaso de `foundation` a IDD y al empezar o cerrar un ítem de un roadmap con más ítems pendientes. No aparece en un cambio suelto ni dentro de una sesión que lanzó el conductor.
  - Una respuesta vacía o saltada es interactivo. El automático nunca arranca sin elegirlo.
  - Al elegir automático, la misma pregunta fija los topes y la política de entrega de E1.108. La sesión lanza el conductor y se queda con sus resúmenes: uno corto por cambio, y la pregunta de cada bloqueo, que el usuario contesta ahí y queda como `user`.
  - Cuándo preguntar lo dice el CLI en su salida, no la skill: `skills/idd/SKILL.md` ocupa 11.172 B de sus 12 KiB.
- **Targets:** la pregunta, en los 7. Lanzar el conductor desde la sesión y recibir su aviso, en Claude Code; en los demás hosts la sesión da la orden para lanzarlo en una terminal, hasta que E1.110 diga qué permite cada uno.
- **Hechos abiertos:** el texto de la pregunta y de sus opciones; qué cuenta como cola en un roadmap que el lector de `ospec snapshot` no reconoce; si después se añade una clave para fijar el modo por proyecto (`mode:` ya distingue IDD de SDD).
- **Hecho cuando:** con un roadmap de varios ítems pendientes, `next` ofrece los dos modos y con un cambio suelto no; una respuesta vacía deja el flujo como hoy; al elegir automático en Claude Code, la sesión lanza la ejecución, recibe su final y traslada un bloqueo al usuario; dentro de una sesión del conductor la pregunta no aparece.
- **Resuelto el 2026-11-26** (el usuario eligió todas las recomendaciones): la cola son las fases `pending` de `docs/roadmap.md`, con el lector de `ospec snapshot`, y existe con dos o más; la ejecución lleva las 20 primeras. Sin ese roadmap, con uno que el lector no reconoce, como el de este repositorio, o con menos de dos pendientes no hay pregunta; uno inválido solo da un aviso. La devuelven `ospec next` sin cambio abierto y `ospec close`, nunca con un cambio abierto, con `mode: sdd` ni con una ejecución activa. Cada ítem pide nombrar el cambio con la clave de su fase. La elección no se recuerda. `foundation` escribe sus hitos como tabla de fases y pregunta tras su commit.
- **Hecho en v2.190.0:** `scripts/lib/auto-queue.js` arma el bloque `execution_mode` con la cola, `default: interactive`, los topes y la orden `ospec auto start`, con cada `--item` como una sola palabra del shell. Su `how` dice cómo preguntar, que una respuesta vacía es interactivo, que tras `close` se espera a la entrega, cómo lanzar la ejecución en segundo plano y llevar un bloqueo al usuario, y que fuera de Claude Code se da la orden. La skill `idd` llama a `ospec next` antes de un ítem del roadmap y pregunta su `execution_mode` o el de `close`; es una sola frase (107 B), porque el flujo con memoria estaba a 134 B de su presupuesto de 18 000 B y el detalle vive en el `how`. REQ-idd-032 lo fija, y REQ-idd-026 admite que `next` y `close` lean el roadmap sin emitir un snapshot.
- **Prueba en vivo del 2026-11-26** (Claude Code y Haiku, 0,04 USD): en un repositorio con un roadmap de dos fases, `ospec next` ofreció la cola. La sesión creó una rama y lanzó la ejecución en segundo plano. La ejecución cerró M1 como `m1-greeting-file`, con su commit, y M2 se bloqueó en `checks-changed`. La sesión recibió el final y trasladó al usuario la pregunta del bloqueo. Dentro de las sesiones del conductor, `next` y `close` no devolvieron `execution_mode`, y `ospec snapshot` contó M1 como hecha.

### E1.110 — `auto-conductor-hosts`

- **Problema:** E1.108 solo cubre Claude Code. El principio 6 pide que cada target declare lo que puede y degrade de forma explícita.
- **Depende de:** E1.108.
- **Alcance:** adaptadores de Antigravity (`agy -p`, con `--mode auto` o `--dangerously-skip-permissions`; el adaptador del banco ya reanuda por `--conversation`), Codex (`codex exec`), OpenCode (`opencode run`), Copilot CLI (`copilot -p`) y Cursor (`cursor-agent -p`), cada uno verificado en vivo antes de activarse: que corre los hooks de ospec sin interfaz, que reanuda por id, qué hace con una pregunta del modelo y qué modo de permisos usa. VS Code no tiene modo sin interfaz y queda `unavailable`.
- **Riesgos conocidos:** en `cursor-agent -p` hay informes de hooks que no disparan en Linux, y `agy -p` puede perder la salida sin terminal; OpenCode, Copilot y Cursor solo ofrecen permisos de todo o nada.
- **Targets:** Antigravity, Codex, OpenCode, Copilot CLI, Cursor y VS Code.
- **Hecho cuando:** cada host cierra en vivo un cambio de prueba lanzado por el conductor, o queda `unavailable` con su motivo en `docs/target-capabilities.md` y el conductor lo rechaza con ese mensaje; un test de contrato por host fija sus argumentos.
- **Resuelto el 2026-11-26** (el usuario eligió todas las recomendaciones): cada host corre en su modo que revisa cada acción donde lo tiene (agy `--mode auto`, `codex exec --approve-for-me`, `copilot --assisted-approval`, `cursor-agent --auto-review`); OpenCode, que solo tiene `--auto`, arranca igual y la ejecución lo avisa. Después el usuario replanteó los topes de gasto obligatorios: lo que cuesta un turno depende del modelo, del effort y del host, así que un número fijo da una precisión falsa, y lo que protege de un atasco es la convergencia. Quedan obligatorios los turnos por ítem, la falta de avance, los errores y la cuota; el tope de gasto pasa a ser opcional y sin valor por defecto (`--max-cost-usd` en un host que informa del coste, `--max-tokens` en uno que no), y donde el host tiene un tope propio el conductor le pasa lo que queda (`claude --max-budget-usd`). Fuera de Claude Code, `execution_mode` pide `--host` y da la orden para una terminal. Se entrega en cadena: lo común con Cursor y un tramo por host. `cursor-agent -p` ejecuta `beforeSubmitPrompt` pero nunca `stop`, así que en Cursor el conductor cuenta el fin de turno al ver terminar el proceso; sin esa cuenta, el CLI rechazaba cada respuesta delegada.
- **Tramo 1 (Cursor):** el registro de hosts, VS Code `unavailable`, los topes de gasto opcionales con `--max-budget-usd` en Claude y el adaptador de Cursor. En vivo (2026.10.19, modelo `auto`), Cursor cerró un cambio sin hechos abiertos en un turno. En otro con hechos abiertos, la ejecución los respondió con las recomendaciones, paró en `checks-changed` cuando el modelo añadió un check y, tras `resume --answer`, cerró el cambio con su commit en 3 turnos y 1,2 millones de tokens.
- **Tramo 2 (OpenCode):** `opencode run --standalone --format json --auto`, con el coste de la sesión leído de `opencode session export`, porque los eventos no traen el del último paso. En vivo (2.0.32, modelo gratuito `deepseek-v4.1-flash-free`), OpenCode cerró un cambio sin hechos abiertos en un turno, y en otro delegó `open-facts`, paró en `checks-changed` y cerró tras `resume --answer` en 3 turnos; su plugin contó cada fin de turno. Con los topes opcionales, otra ejecución delegó `open-facts` y se pausó como `host-quota` al agotarse el uso gratuito de OpenCode, que solo da ese error en sus eventos. Siguen Codex, Copilot CLI y Antigravity.
- **Tramo 3 (Codex):** `codex exec --json --approve-for-me`, reanudado con `codex exec resume <id>`, que solo admite las opciones de `exec` antes del subcomando. `codex exec` no ejecuta los hooks sin aprobar en `/hooks`, y los de ospec se instalan sin aprobar, así que el conductor cuenta el fin de turno, como en Cursor (el usuario eligió eso frente a `--dangerously-bypass-hook-trust`, que ejecutaría también los hooks de repo sin aprobar). En vivo (0.162.1, cuenta gratuita de ChatGPT y su modelo por defecto), Codex delegó `open-facts` y cerró el cambio con su commit en 2 turnos y 991 000 tokens. Siguen Copilot CLI y Antigravity.
- **Tramo 4 (GitHub Copilot):** `copilot --output-format json --allow-all-tools --add-dir <COPILOT_HOME> --no-ask-user`, con el prompt por stdin y `--resume <id>`. En `copilot` sin interfaz, el juez de `--assisted-approval` deniega toda edición, y Copilot deniega toda orden que nombre una ruta fuera del repositorio, como el ospec de `~/.copilot/bin`: el usuario eligió `--allow-all-tools`, con el aviso en la primera línea, y `--add-dir` sobre el directorio de Copilot frente a `--allow-all-paths`. Copilot no da coste y sus tokens solo vienen en el primer turno de cada sesión, así que la ejecución gana un tope opcional `--max-ai-credits` con los créditos de IA de cada sesión, que cada turno recibe también de Copilot desde 30 créditos, su mínimo. El conductor cuenta el fin de turno: el hook `stop` de ospec no contaba el `agentStop` de Copilot, que manda `timestamp` como número. En vivo (1.0.116, plan Free y su modelo automático), Copilot delegó `open-facts`, paró en `checks-changed` cuando el modelo cambió el check y, tras `resume --answer`, cerró el cambio con su commit en 3 turnos y 2,25 créditos. Sigue Antigravity.
- **Tramo 5 (Antigravity):** `agy --print=<prompt> --output-format stream-json --mode auto`, reanudado con `--conversation <id>`; el prompt va en `--print=`, porque el modo `-p` no lee stdin. La cuenta del usuario no tiene `--mode auto`, y agy sigue entonces en su modo por defecto, que sin interfaz ejecuta todo lo que su configuración no deniega: el usuario eligió seguir pidiendo `--mode auto` y que la primera línea lo avise. El hook `Stop` de ospec cuenta el fin de turno en `agy -p`. En vivo (1.5.18), Antigravity delegó `open-facts` y cerró el cambio con su commit en 2 turnos y 135 454 tokens. Al probar las reglas de ospec, una orden `deny` quedó bloqueada en Antigravity, pero una `ask` se ejecutó sin preguntar, y en Copilot se ejecutaron las dos: de ahí E1.111 y el arreglo de los hooks de Copilot en este tramo.

### E1.111 — `auto-run-permission-policy`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Cuando se reabra cada tramo, distinguir qué denegó el guard y qué denegó el host. Reutilizar la matriz de E1.197. C3 no reactiva los tramos aparcados.
- **Problema:** lo que hace cada host de `ospec auto` con las reglas de ospec cambia. En Antigravity sin `--mode auto`, una orden de `ASK_RULES` se ejecuta sin preguntar; en Codex los hooks de ospec no corren hasta aprobarlos en `/hooks`, y en Claude Code, Cursor y OpenCode está sin verificar. El usuario pidió el 2026-11-27 que la ejecución no pregunte cada orden, que lo denegado nunca corra y que lo crítico pregunte.
- **Depende de:** E1.110.
- **Alcance:** la misma política en todos los hosts de `ospec auto`. Una orden de `DENY_RULES` nunca corre. Una de `ASK_RULES`, o la lectura de un secreto, nunca corre sola: la ejecución para como `blocked` con la orden y su motivo, y `ospec auto resume --answer` lleva la respuesta del usuario. El resto corre sin preguntar. Cada host se verifica en vivo, Codex con los hooks aprobados y sin aprobar.
- **Targets:** los hosts de `ospec auto`.
- **Hecho cuando:** en cada host verificado, una orden `deny` se bloquea, una `ask` para la ejecución para el usuario y una orden normal corre sin preguntar, con un test de contrato por caso, y `docs/target-capabilities.md` lo dice por host.
- **Resuelto el 2026-11-27** (el usuario eligió todas las recomendaciones): cada turno lleva `OSPEC_AUTO_SESSION`, el directorio de la ejecución, en el entorno del host, y solo con esa marca el guard cambia. Un `ask` crítico (las `ASK_RULES`, leer o escribir un secreto, un commit en la rama por defecto) se deniega y deja la petición en `.ospec/auto/<run>/permission-requests.jsonl`; un `ask` de aviso deja solo su aviso y decide el host; un `deny` nunca cambia. La ejecución para una vez como `blocked at permission`, con cada orden sin repetir y su motivo. `ospec auto resume --allow` aprueba exactamente esas llamadas solo para el turno siguiente, con la clave de cada una (su herramienta y cada valor de su entrada, salvo la descripción libre de una orden) en `OSPEC_AUTO_ALLOW`, que nunca se escribe en disco, y `--answer` sin `--allow` las rechaza. Un host donde el hook de ospec no corre sin interfaz hará que la ejecución se niegue a arrancar. Se entrega en cadena: la política y Claude Code, E1.116 y un tramo por host.
- **Tramo 1 (política, Claude Code):** los hooks de Node y Go con la misma política, fijada por los casos compartidos de `internal/testdata/auto-permission/`, el bloqueo `permission` del conductor y `resume --allow`. En vivo (2.1.330, Haiku), una orden normal corrió, `rm -rf` se denegó y paró la ejecución, el push forzado quedó bloqueado y, tras `--allow`, las órdenes aprobadas corrieron. La prueba sacó dos cosas: el guard casa las reglas dentro del texto entrecomillado, así que una orden de ospec que cita la orden crítica también para la ejecución (E1.116, que pasa a tramo 2), y el modelo tomó la aprobación por la respuesta a un gate, así que el mensaje dice ahora que no responde a ninguno. Tres revisiones de confianza endurecieron la política: un aviso no tapa un `ask` crítico de la misma llamada ni da un `allow` que se salte los permisos del host, la ejecución revalida con el guard cada petición, que la sesión también puede escribir, la clave ata la herramienta y cada valor de la entrada sin ambigüedad, y ni el hook ni el conductor escriben a través de un enlace o en un FIFO que deje la sesión.
- **Tramo 2:** E1.116, para que una orden de `ospec` que solo cita una orden crítica no pare la ejecución.
- **Tramo 3 (Cursor):** en vivo (2026.11.22), `cursor-agent -p --trust` ejecuta los hooks del usuario y del repositorio con la marca: una orden normal corrió, `rm -rf` se denegó dejando su petición y el push forzado quedó bloqueado. Pero tras aprobar, la orden se volvía a parar: Cursor pasa cada orden por `preToolUse` y `beforeShellExecution`, y cada lectura por `preToolUse` y `beforeReadFile`, y el lanzador adaptaba cada forma a una entrada distinta, así que la clave solo casaba con una. El usuario eligió las recomendaciones: los dos hooks reciben la misma llamada (la orden y su directorio, sin el `timeout`; la ruta leída), y la ejecución no arranca (`host-guard`) si ningún hook `preToolUse` de ospec en Cursor para una orden crítica de prueba, como pasaba con su instalación 2.190.0. En la prueba se agotó el plan de Cursor, que `cursor-agent` solo comunica por stderr con salida 1: la ejecución fallaba en vez de pararse como `paused`, y eso también queda arreglado. La ejecución completa tras `--allow` queda sin verificar en vivo hasta que haya plan.
- **Tramo 4 (OpenCode):** en vivo (2.0.32, modelo gratuito `deepseek-v4.1-flash-free`), con la marca el plugin de ospec deniega `rm -rf` dejando su petición, bloquea el push forzado y deja correr el resto. La ejecución paró como `blocked at permission` y, tras `--allow`, corrieron las órdenes aprobadas y cerró el cambio con su commit en 2 turnos. OpenCode aplica una sola copia de ospec por `id`, la del usuario cuando la hay, y con la instalación del usuario (2.190.0), anterior a la política, el `ask` de `rm -rf` pasaba al permiso de OpenCode y `--auto` lo aprobaba. El usuario eligió que toda copia de ospec que carga OpenCode (la del usuario, la de `OPENCODE_CONFIG_DIR` y la del repositorio) pare una orden crítica de prueba antes del primer turno y al reanudar; si no, la ejecución no arranca (`host-guard`).
- **Tramo 5 (Antigravity):** en vivo (`agy 1.5.25`, `gemini-4-carbon-low`), `OSPEC_AUTO_SESSION` y `OSPEC_AUTO_ALLOW` llegan a `PreToolUse`; con la instalación global 2.190.0 anterior a la política, `rm -rf` y `read_file` de `.env` se ejecutaban sin preguntar, igual que `{decision: "force_ask"}` en `--print` sin `--mode auto`, y un plugin del espacio de trabajo sustituye al global en vez de mezclarse. El usuario eligió todas las recomendaciones: `antigravityGuardRefusal` prueba toda copia habilitada de ospec en `~/.gemini/config` y en `.agents`, `.agent`, `_agents` y `_agent` del repositorio (verificando manifiesto, `config.json`, grupo habilitado, matcher total y el comando `ospec-antigravity-hook.js` sin shell) y niega `start`/`resume` con `host-guard` si falta o alguna falla; `adaptAntigravityHookInput` quita de `run_command` el texto libre (`toolSummary`, `toolAction`), las esperas (`WaitMsBeforeAsync`, `NotificationTimeoutSeconds`) y el `CommandLine` copiado a `command`, manteniendo atados `command`, `Cwd` e `IsDaemon`; `normalizeAntigravityHookOutput` emite `{decision: "allow", reason}` solo ante la aprobación explícita de `ospec auto` bajo `OSPEC_AUTO_SESSION`; y `launcherFailure` en `pre-tool-use` responde `deny` en todos los hosts bajo `OSPEC_AUTO_SESSION`. Tras `npm run setup:antigravity`, la verificación E2E en vivo en un repositorio de prueba ejecutó la orden normal, paró `rm -rf build` como `blocked at permission` con `{"command":"rm -rf build"}` y, tras `ospec auto resume --allow`, borró `build/`, cerró el cambio y lo commiteó en 2 turnos (117 753 tokens); en sonda previa se verificaron también el bloqueo de `git push --force` y de `read_file .env`.
- **En pausa desde el 2026-12-17.** Quedan Codex (tramo 6, después de E1.123) y Copilot (tramo 7, después de E1.122). Se reanudan por indicación del usuario.

### E1.112 — `stop-nudge-waits`

- **Problema:** El hook `Stop` bloquea el fin de turno cuando hay un cambio abierto con un paso pendiente y ningún gate abierto (`stopNudge` de `scripts/hooks/lib/idd-nudge.js` y `iddnudge.go`). No distingue esperar una tarea en segundo plano, como las pruebas en vivo de E1.110, de una pregunta al usuario fuera del catálogo de gates, como ampliar permisos de Copilot. En la entrega costó unos seis turnos de más.
- **Depende de:** el tramo 5 de E1.111 y E1.121, por orden del usuario del 2026-12-05; va por delante de los tramos 6 y 7.
- **Alcance:** Un gate genérico para una pregunta fuera del catálogo, con el que el nudge calla, y una forma de declarar la espera de una tarea en segundo plano, con caducidad; paridad entre Node y Go.
- **Hecho cuando:** una pregunta registrada fuera de los gates y la espera de una tarea en segundo plano no reciben el nudge, con tests en Node y Go.
- **Decidido en el gate `open-facts`** (2026-12-07, todas las recomendadas): Claude Code 2.1.337 trae en el input de `Stop` `background_tasks` (el trabajo en segundo plano en curso) y `session_crons` (los despertares programados), y Antigravity ya avisaba con `fullyIdle: false`, así que la espera no se declara: no hay `ospec record wait`, y en Codex, Copilot, Cursor y OpenCode, que no la informan, sigue el turno de más. La pregunta fuera del catálogo es el gate `user-decision`, uno abierto a la vez, sin respuesta delegada y sin campo nuevo en `idd-state/v1`.
- **Entregado en v2.193.0:** `stopNudge` (`scripts/hooks/lib/idd-nudge.js` y `internal/hooks/iddnudge.go`) no pide seguir ni gasta su entrada de `asked` con `background_tasks` o `session_crons` como lista no vacía; cualquier otro valor cuenta como ausente. `record gate --gate user-decision --open --reason "<pregunta>"` abre el gate (sin razón, `reason-required`; con otra pregunta abierta, `gate-open`; resuelta, la siguiente abre otra entrada) y `next` muestra la pregunta. El motivo del nudge pide abrir `user-decision` en vez de justificar la espera. REQ-idd-008 pasa a «Only Eleven Gates» y REQ-hooks-034 recoge las dos esperas; los casos compartidos de `internal/testdata/idd-nudge/` fijan la paridad y un test valida los 289 estados archivados con el contrato nuevo. La skill `idd` condensa su sección de gates para quedar 7 bytes por debajo del techo de contexto. Hecho con IDD (`idd/archive/2026-12-07-stop-nudge-waits/`), con dos revisiones de confianza sin hallazgos.
- **Issue:** #569.

### E1.113 — `check-declarations-first`

- **Problema:** `ospec check` corre la batería entera y solo después pide las declaraciones que salen del diff. En `auto-host-copilot` pidió el impacto sobre los ADR 0004 y 0011 tras unos seis minutos de checks, y su evidencia exigió otro `check` completo.
- **Depende de:** E1.128, que el usuario puso el 2026-12-07 entre E1.112 y E1.113; va por delante de los tramos 6 y 7 de E1.111.
- **Alcance:** Calcular primero las señales y las declaraciones que faltan, y parar sin correr los checks dando sus órdenes; o enseñarlas en `ospec next` a partir del diff.
- **Hecho cuando:** un diff con un ADR nuevo sin declarar hace que `ospec check` lo pida sin correr los checks, y tras declararlo basta un `check`.
- **Decidido en el gate `open-facts`** (2026-12-08, las cinco propuestas): `check` para por toda razón de `adr-impact-declaration` que no depende de los fitness checks (una referencia sin impacto, un impacto que espera `adr-amend-or-contradict`, un `--record` que falta, o un ADR nuevo que no existe o no pasa el lint), pero solo en las referencias que deriva el diff; las que declara solo el plan siguen como antes, para no parar el primer `check` de un refactor. La parada guarda las señales y referencias del diff, para que `record impact` las acepte, no registra ningún run, pide todas las declaraciones a la vez con su orden y sale con 0 y el veredicto `missing`, como `checks-changed`. Un `ospec run` que cuenta como único check queda como run de test y avisa de lo que falta.
- **Construido el 2026-12-08, en v2.197.0:** `missingDeclarations` (`scripts/lib/idd-check.js`) da esas razones con la misma regla que `settleImpacts`, y `ospec check` y `ospec run` paran con ellas antes de correr nada (REQ-idd-020, REQ-idd-014). Para que quien sigue el paso de `next` no vuelva a lanzar un `check` que para, el paso que daría `ospec check` nombra antes el `record impact` que falta, también el `--record` de un ADR enmendado o sustituido (REQ-idd-011); el orden de las obligaciones y su `how` no cambian, porque los hooks de Node y Go los reflejan.
- **Issue:** #570.

### E1.114 — `check-evidence-reuse`

- **Problema:** En cada tramo de E1.110 la batería completa corrió dos o tres veces sobre casi el mismo árbol: `ospec check`, y después, por la regla 5 de AGENTS.md, antes del push, aunque `ospec close` solo añadió el archivo del cambio y la línea del changelog.
- **Depende de:** E1.113, por orden del usuario del 2026-12-05; va por delante de los tramos 6 y 7 de E1.111.
- **Alcance:** Que `ospec close` diga qué evidencia cubre el árbol final cuando el diff desde ella solo toca lo que escribe `close`, y que AGENTS.md la acepte; o una caché de la batería por fase y por hash de lo que lee.
- **Hecho cuando:** tras `check` y `close`, el push no exige otra batería cuando solo cambió lo que escribe `close`, con un test de cuándo sigue valiendo la evidencia.
- **Decidido en el gate `open-facts`** (2026-12-08, las cinco propuestas): la cobertura vive en el resultado de `close`, con el árbol git de todo lo que deja, archivo y changelog incluidos, para compararlo con `git rev-parse HEAD^{tree}` antes del push; sin caché en `scripts/check.js` y sin cambiar el esquema del estado. Lo que escribe `close` es exactamente `idd/archive/<fecha>-<id>/` y la línea del changelog; cualquier otra edición rompe la cobertura. Sin cobertura (un check que no corrió en la evidencia), `close` lo dice con el motivo; un `ospec run` que cuenta como único check cubre como un `check`. El commit de versión queda fuera y va a una issue aparte.
- **Construido el 2026-12-08, en v2.198.0:** `checksCover` (`scripts/lib/idd-close.js`) decide si la evidencia `check-run` de `checks-pass` cubre el árbol, y `ospec close` devuelve `checks_cover` con `evidence`, `tree` (el árbol de `snapshotTree` con `idd/` dentro, leído al soltar el lock del cierre) y `wrote`, o el motivo por el que no cubre, y la línea `checks:` del texto (REQ-idd-017). La regla 5 de AGENTS.md, la entrega de la skill `idd` y el handbook piden la batería solo cuando `close` no nombra esa evidencia o `HEAD^{tree}` no coincide.
- **Issue:** #571.

### E1.115 — `persistent-data-scope`

- **Problema:** `persistentHits` (`scripts/lib/idd-signals.js`) deriva `persistent-data` de un fichero tocado que ya escribía o que importa un módulo que escribe. Los cinco tramos de E1.110 tocaron el texto de uso de `scripts/ospec.js` y los cinco registraron `migration-compat-and-test`, en tres de ellos sin ningún dato persistido que cambiara.
- **Depende de:** E1.127, por orden del usuario del 2026-12-09, que adelantó las fricciones del harness por delante de E1.123 y de los tramos 6 y 7 de E1.111.
- **Alcance:** Derivarla de escrituras añadidas o cambiadas y de los módulos importados que también cambian; resumir la lista de `answer covers`.
- **Hecho cuando:** cambiar un texto de un fichero que escribe en otras funciones no deriva `persistent-data`, y añadir o cambiar una escritura sí, con tests.
- **Decidido en el gate `open-facts`** (2026-12-09, todas las recomendadas): en un fichero tocado cuenta la línea añadida que escribe, la línea cambiada dentro de una sentencia de nivel superior que escribe y la constante de nivel superior que cambia cuando una sentencia que escribe la nombra. El salto de import cuenta cuando la sentencia de una línea cambiada llama a un nombre importado de un módulo que escribe, lo que mantiene cli-local. La sentencia se delimita por sangría, sin parser, y una clase es una sola. Quitar una escritura deriva la señal. Sin el texto del fichero solo cuentan las escrituras que el diff añade o quita. Las claves `adds`, `uses` e `imports` no cambian, así que una respuesta ya registrada sigue cubriendo, y la lista de `answer covers` no se resume.
- **Construido el 2026-12-09:** `persistentHits` (`scripts/lib/idd-signals.js`) lee las sentencias de nivel superior por sangría, con los template literals de JS y los strings de triple comilla de Python dentro de su sentencia. `readGitDiff` (`scripts/lib/idd-workspace.js`) da el número que cada línea quitada tenía en la base y los nombres que liga cada import relativo, y un import que no se sabe leer cuenta con cualquier línea de código cambiada, como antes. Una escritura quitada sale como `<fichero> removes <etiqueta>`. Una línea que solo tiene un comentario no cambia nada.
- **Salto de import estrechado** (gate `user-decision`, 2026-12-09, «lo recomendado»): la medición con la primera versión mostró que contaba cualquier nombre importado de un módulo que escribe, así que `auto()` de `scripts/ospec.js`, que solo llama a `selectRun`, sacaba la escritura de `requestStop` de `auto-run.js`. Ahora cuenta el nombre que la sentencia cambiada usa, llamado o pasado (`run = runProcess`), cuando la sentencia que lo define en su módulo, o lo que esta nombra del mismo módulo, escribe, y el hit cita esa escritura. `readSources` guarda qué nombre toma del módulo cada nombre importado (`null` cuando liga el módulo entero), y una línea de import no usa nada.
- **Medido** sobre diffs reales con la regla de `main` y la nueva: en los cuatro commits de E1.110 que siguen en el historial los hits bajan de 23, 29, 18 y 19 a uno por commit, la escritura de la salida estándar de `runProcess` (`headless-session.js`), que el host usa de verdad; desaparecen los de `auto-run.js`, `idd-workspace.js` y `scripts/ospec.js`. En las 88 entregas del banco con commits las dos reglas derivan la señal en las mismas 15 (las 12 de cli-local y 3 de todo-spa) y en ninguna más.
- **Issue:** #572.

### E1.116 — `guard-quoted-arguments`

- **Problema:** `findMatchingRule` (`scripts/hooks/pre-tool-use.js`) aplica las reglas `deny` y `ask` al texto de la orden, también dentro de comillas. Una orden `agy -p` cuyo prompt citaba un push forzado quedó bloqueada en Claude Code.
- **Depende de:** el tramo 1 de E1.111; el usuario la adelantó el 2026-11-27 como tramo 2 de esa cadena.
- **Alcance:** Casar las reglas con las palabras de la orden ya partida, salvo en `bash -c` y `sh -c`, donde el texto entrecomillado se ejecuta; paridad entre Node y Go.
- **Hecho cuando:** un prompt o un `echo` que cite una orden peligrosa no casa con ninguna regla, y `bash -c` con esa orden sigue bloqueado, con tests en Node y Go.
- **Resuelto el 2026-11-30** (el usuario eligió todas las recomendaciones): en vez de toda orden salvo `bash -c`, solo una lista cerrada de órdenes lleva texto (`echo`, `printf`, `grep`, `rg`, `git commit|merge|tag|notes|grep`, `gh issue|pr|release`, `ospec` salvo `ospec run` y el prompt de los agentes), porque un guard falla cerrado (ADR 0008): a la lista le puede faltar una orden, que sigue casando como antes, pero no deja pasar ninguna. Una línea que el lector no entiende, Windows y PowerShell casan como antes. El programa puede ir en una variable de la misma línea, que es como la sesión automática llama a `ospec` (`OSPEC=…; $OSPEC record …`). Los avisos de `git commit` leen el mismo texto.
- **Hallado al hacerlo:** `bash -c 'git push --force'` y `git push --force;git status` no se bloqueaban, y `bash -c "rm -rf /"` solo preguntaba: las reglas `deny` solo reconocían el final de su palabra ante un espacio o el final del texto. Ahora termina también en `;`, `&`, `|` o `)`, cuenta entre sus propias comillas, y el guion de `sh -c` se lee además aparte.
- **Revisión de confianza:** la primera encontró cuatro fallos críticos y tres avisos. La lista de órdenes con texto era cerrada, pero lo que las rodeaba no: `${X:=…}`, un `$` seguido de un salto de línea escapado, `export GIT_EDITOR=sh` u otra orden de la línea, y una palabra que solo en la shell se vuelve opción (`$X"…"`, `{-O"…",x}`) ejecutaban un texto que las reglas no miraban. Ahora también son listas cerradas las expansiones, las variables y las demás órdenes de la línea.
- **Hallado al repasarlo:** con programas reales en la jaula salieron otros que la revisión no vio: `printf %n` ejecuta un subíndice en zsh, y `rg --{pre,pre}=…` y `rg --p"$X"=…` llegan a `rg` como `--pre`. Las búsquedas solo admiten ahora una lista cerrada de opciones, que también deja fuera `--filter` y `--pager` por si `grep` es `ugrep`.
- **Segunda revisión:** el revisor automático se cortó sin dar resultado y, a petición del usuario, la hizo el agente que escribió el código, así que no es independiente. Encontró siete fallos críticos y tres avisos. Seguían abiertas las asignaciones que pueden no ejecutarse (`true || X=…; $X eval "…"`), las sustituciones de un heredoc sin comillas, las opciones de los `git` que acompañan (`--upload-pack`, `--output`) y las de los agentes (`--mcp-config`). Además, cada shell lee algunas cosas a su manera: bash cierra el heredoc de `$(cat <<'EOF' …)` en una línea que empieza por `EOF` y lleva un `)`, zsh lee `10>&2` como la palabra `10` y `>&1-` como un fichero, y fish lee `\x2d` como `-` y corta la línea en un retorno de carro. Las cuatro listas son ahora cerradas, y lo que cada shell lee distinto deja la línea como está. También lo es la de herramientas, y se lee aparte cada palabra tras el `-c` de una shell. Al corregirlo salieron otros dos casos: una línea unida con `\` dentro de una palabra o de un operador, y un `&` pegado entre dos palabras, que fish lee como parte de una (`X=a&echo "rm" -rf build` ejecuta `rm`).
- **Comprobado:** un corpus compartido de 255 casos en Node y Go, y 1.348.236 líneas aleatorias sin una diferencia entre los dos. El generador y los programas de pega de la jaula no incluían las construcciones de la segunda revisión, por eso no vieron sus fallos. Ampliados, encuentran en el lector anterior 122 líneas en bash, 29 en zsh y 24 en fish que ejecutan un texto oculto, de 2.896; en el corregido, ninguna de 13.060 en cada shell. De 15 copias del código, cada una sin una protección nueva, el corpus las detecta todas.
- **Tercera revisión:** la hizo el revisor automático, a petición del usuario, y encontró un fallo crítico: un fichero que escribe la propia línea podía ser el `ospec` que ejecuta. La respuesta de un agente redirigida a `ospec.js`, el fichero que el agente escribe con sus herramientas y `gh release download -O ospec.js` llevaban un texto oculto hasta `node ospec.js record`, y la misma respuesta en `.git/config` hasta `git status`. Ahora detrás de un agente solo van órdenes que no ejecutan un fichero ni lo leen como configuración, y nada antes en segundo plano; `gh` solo admite acciones que no escriben ficheros, y `ospec auto` sale de la lista porque sus agentes escriben ficheros. El corpus compartido pasa a 263 casos.
- **Issue:** #573.

### E1.117 — `ui-facts-by-plan`

- **Problema:** `projectCategories` (`scripts/lib/idd-facts.js`) pide `url-state` y `accessibility` a todo `feature` de un proyecto con algún fichero de UI. Los adaptadores de `ospec auto`, solo de CLI, tuvieron que cubrirlas con citas sin relación porque `web-doc/` tiene UI.
- **Depende de:** E1.103, por orden del usuario del 2026-12-09.
- **Alcance:** Pedirlas cuando el plan o el diff tocan un fichero de UI; un proyecto sin código y con UI sigue pidiendo las siete.
- **Hecho cuando:** un `feature` que solo toca CLI en un repositorio con UI pide cinco categorías, y uno que toca UI pide siete, con tests.
- **Decisiones del usuario (gate `open-facts`, 2026-12-15, las recomendadas):** sin ningún `--path` se piden cinco. Código es un fichero de producto o de test que no sea de UI, así que un proyecto con solo un `index.html` sigue pidiendo las siete. `ospec next` imprime la plantilla de cinco, con un `reason` que dice que un `--path` con un fichero de UI añade las otras dos. Si el fichero de UI llega después, por `ospec signals --path` o por el diff, `check` y `close` se niegan hasta que se cubran.
- **Construido el 2026-12-15:** `projectCategories` mira el plan y no la UI del proyecto, también el plan ya grabado cuando un cambio sube a `feature`. `requireDeclaredCeremony` (`idd-signals.js`) da `facts-undeclared` con el fichero de UI, las categorías que faltan y el `record intent` que las añade. Esa orden acepta solo las que faltan, deja las demás como están sin volver a leer sus citas y abre `open-facts` si una es pregunta.
- **Para E1.104:** desde este cambio una plantilla de servidor cuenta como código sin UI, y añadirla a `UI_FILE` hace que un `feature` que la toca pida las siete.
- **Issue:** #574.

### E1.118 — `cites-checked-at-record`

- **Problema:** `ospec record intent` acepta una cita de código fuera del plan que `ospec check` rechaza después con `cite-outside-plan`, cuando el código ya está hecho. Además, una cita guarda solo el número de línea, que deja de valer cuando la base avanza.
- **Depende de:** E1.104, por orden del usuario del 2026-12-09.
- **Alcance:** Aplicar la regla al registrar, con el mismo `how`, y guardar con la cita el texto o el hash de la línea para avisar si cambia.
- **Hecho cuando:** `record intent` rechaza una cita de código fuera del plan y `check` avisa de una cita cuya línea cambió, con tests.
- **Issue:** #575.

### E1.119 — `attribution-body-same-command`

- **Problema:** El guard de atribución lee el fichero de `--body-file` o `-F` antes de ejecutar la orden, así que una orden que genera el cuerpo con otra y lo usa en la misma línea queda bloqueada. El mensaje propone un heredoc, que no sirve cuando el cuerpo sale de otra orden.
- **Depende de:** E1.97, por orden del usuario del 2026-12-09.
- **Alcance:** Explicar en el mensaje cómo seguir en ese caso, o comprobar el texto que lo genera cuando se pueda leer; el check de CI sigue de respaldo.
- **Hecho cuando:** el mensaje dice cómo seguir cuando el cuerpo lo genera otra orden, y si se decide comprobarlo, un test fija ese caso.
- **Issue:** #576.

### E1.120 — `changelog-code-spans`

- **Problema:** `ospec close` colapsa todo espacio repetido de la línea del changelog (`scripts/lib/idd-changelog.js`), también dentro de un bloque de código: el motivo literal `exit 1:  (…)` de `auto-host-opencode` quedó con un solo espacio. Además añade `(<cambio>)` aunque la línea de `record changelog` ya termine con él, y en `harness-frictions` quedó repetido.
- **Depende de:** E1.119, por orden del usuario del 2026-12-09; va por delante de E1.90.
- **Alcance:** Colapsar los saltos de línea pero conservar los espacios dentro de un bloque de código, y no añadir `(<cambio>)` cuando la línea ya termina con él, o rechazarlo en `record changelog`.
- **Hecho cuando:** una línea con un bloque de código de espacios dobles llega igual al changelog, y una que ya termina con `(<cambio>)` no lo repite, con tests.
- **Issue:** #577.

### E1.121 — `opencode-install-discovery`

- **Problema:** con ospec instalado en OpenCode, `validate-opencode.js` y `ospec doctor` no dan errores, pero OpenCode no carga parte de lo instalado (#580, auditado contra v2.191.0 y comprobado en el código el 2026-12-05). El instalador global añade a `~/.config/opencode/opencode.json` el glob relativo `instructions/*.md` (`scripts/configure/install-global-opencode.js`), que OpenCode resuelve desde el proyecto, así que dentro de un repositorio no carga el router ni la regla de atribución; `ospec doctor` lo daba por bueno (`OPENCODE_INSTRUCTIONS` en `scripts/lib/ospec-doctor-hosts.js`). La instalación en el proyecto dejaba las skills en `skills/` de la raíz, donde OpenCode no las descubre, y copiaba `opencode.json` encima del que hubiera. Los servidores MCP salían en el formato 1.x (`mcp.<nombre>` con `enabled`), `opencode.jsonc` se ignoraba y los agentes llevaban el mapa `tools:` (que en 2.x dejaba abiertas `edit`/`shell`/`subagent`). Además, ni el instalador global ni el doctor respetaban `OPENCODE_CONFIG_DIR` ni `XDG_CONFIG_HOME` de forma uniforme.
- **Depende de:** el tramo 5 de E1.111, por orden del usuario del 2026-12-05.
- **Decidido en el gate `open-facts`** (2026-12-05, todas las recomendadas): bloque marcado en `<configDir>/AGENTS.md` (con `instruction-block.js`) y retirada de `instructions/*.md` e `instructions/` globales; skills bajo `.opencode/skills/` en `dist/opencode` (remapeadas a `<configDir>/skills` en global); formato V2 `mcp.servers.<nombre>` (sin `enabled`, con `disabled: true` solo si estaba desactivado) migrando entradas V1 y editando `opencode.jsonc` cuando exista; y agentes sin `name:` con mapa `permission:` (`"*": deny` más acciones V2 permitidas).
- **Entregado en v2.192.4:** `scripts/lib/opencode-config.js` unifica la precedencia `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode`, selección de `opencode.jsonc`/`opencode.json`, migración/fusión V2 de `mcp.servers` y limpieza de `instructions/*.md`. `target-profiles/opencode.js` y `target-transform.js` emiten `.opencode/skills/` (con `managedRoots: ["skills"]` y poda de la raíz vacía en `scripts/configure/cli.js`), `mcp.servers` V2 y agentes con `permission:` sin `name:`. `install-global-opencode.js`, `install-target.js`, `validate-opencode.js`, `context-baseline.js`, `ospec-doctor-hosts.js`, `engram-detect.js` y `mcp-prereqs.js` siguen el contrato (REQ-install-047, REQ-idd-019). Verificado en vivo en OpenCode 2.0.32 con `opencode/deepseek-v4.1-flash-free` dentro de un repositorio: la sesión global cargó el router IDD, la regla de atribución y el `AGENTS.md` del proyecto y listó las skills de ospec; la instalación local en un repo con `opencode.jsonc` descubrió las 40 skills de `.opencode/skills/` con `$HOME` vacío, fusionó `opencode.jsonc` y aplicó `*: deny` + `read`/`grep`/`glob` `allow` a `review-trust`; `ospec doctor` dio `error` (exit 1) sobre la instalación anterior y `ok` tras actualizar vía `OPENCODE_CONFIG_DIR`. Hecho con IDD (`idd/archive/2026-12-05-opencode-install-discovery/`).
- **Targets:** OpenCode.
- **Issue:** #580.

### E1.122 — `copilot-install-discovery`

- **Problema:** con ospec instalado en GitHub Copilot CLI, `validate-github-copilot.js` no da errores, pero Copilot no carga parte de lo instalado (#581, auditado contra v2.191.0 con Copilot CLI 1.0.117 y comprobado en el código el 2026-12-05). `copilot skill list` rechaza `skills/_shared/SKILL.md`, porque `name: _shared` no empieza por una letra o un número. Las órdenes de SDD salen como `.prompt.md` en `.github/prompts/` o `~/.copilot/prompts/`, que según #581 Copilot CLI no lee. La instalación en el proyecto deja las skills en `skills/` de la raíz, donde Copilot no las descubre, y copia `.mcp.json` encima del que hubiera. El instalador global (`scripts/configure/install-global-copilot.js`) y `ospec doctor` fijan `~/.copilot` sin mirar `COPILOT_HOME`.
- **Depende de:** el tramo 6 de E1.111, por orden del usuario del 2026-12-05; va justo antes del tramo 7, para que su prueba en vivo encuentre las skills de ospec.
- **Alcance:** que `_shared` no se publique como skill en Copilot, que las órdenes de SDD salgan como skills para `github-copilot` (los `.prompt.md` quedan para `vscode`), que las skills del proyecto vayan donde Copilot las descubre (`.github/skills/` o `.agents/skills/`), que `.mcp.json` se fusione en vez de sobrescribirse, y `COPILOT_HOME` en el instalador y en el doctor; `validate-github-copilot.js` y `ospec doctor` comprueban lo nuevo.
- **Targets:** GitHub Copilot CLI; los `.prompt.md` de VS Code no cambian.
- **Hecho cuando:** `copilot skill list` no da errores y lista las skills de ospec con una instalación global y con una en el proyecto, verificado en vivo sin lanzar ningún turno del modelo, con tests de cada defecto.
- **Issue:** #581.

### E1.123 — `cursor-hooks-quoting`

- **Problema:** `npm run setup:cursor` escribe en `~/.cursor/hooks.json` órdenes como `node ""/home/<usuario>/.cursor/scripts/hooks/ospec-hooks-launch.js"" pre-tool-use`. La plantilla de `dist/cursor/hooks.json` ya entrecomilla la ruta y `expandCursorHooksPlaceholder` (`scripts/configure/install-cursor.js`) la vuelve a envolver con `quoteCursorHookPath`, así que las dos comillas se anulan. Con espacios en la home, la shell parte la ruta, `node` no encuentra el lanzador y ningún hook de ospec corre en Cursor, tampoco el guard. `ospec auto` se niega a arrancar (`host-guard`), porque su prueba ejecuta el hook por la shell, pero la sesión interactiva corre sin guard.
- **Depende de:** E1.90, por orden del usuario del 2026-12-09, que adelantó las fricciones del harness, y desde el 2026-12-10 también de E1.131, que va entre los dos; va por delante del tramo 6 de E1.111.
- **Alcance:** una sola capa de comillas, con la ruta escapada como hace `quoteCursorHookPath`, tanto si la plantilla la entrecomilla como si no.
- **Targets:** Cursor.
- **Hecho cuando:** un test del instalador con una home con espacios ejecuta por la shell la orden instalada y llega al lanzador, y otro comprueba que no lleva `""`; no hace falta plan de Cursor.
- **Issue:** #583.

### E1.124 — `comment-only-product`

- **Origen:** fallo que encontró la sesión de retama-docs el 2026-12-05 en su M1c, con ospec 2.192.0.
- **Problema:** `untestedProduct` y la rama `docs` de `kindMismatch` (`scripts/lib/idd-signals.js`) decidían por la ruta si un fichero era código de producto, sin mirar sus líneas. Un cambio que solo tocaba un comentario derivaba `untested-product`, y con él `boundary-tests`, en un `feature` o un `bug`, y daba `kind-mismatch` en un `docs`.
- **Decidido en el gate `open-facts`** (2026-12-05, todo lo recomendado): se compara el código del fichero en la base y ahora, sin líneas en blanco ni comentarios en la sintaxis de su lenguaje, con la base reconstruida desde los hunks del diff; las directivas escritas como comentario cuentan como código y los pragmas de lint, tipos y cobertura no; las señales por ruta no cambian; y el `kind-mismatch` de `refactor` por quitar una línea de un documento de contrato (B9) se queda como está.
- **Entregado en v2.192.1:** `readGitDiff` añade a cada fuente que el diff cambia en su sitio sus líneas en la base (`base`), `codeLines` (`scripts/lib/idd-sinks.js`) deja el código de un fichero y `untested-product` y el `kind-mismatch` de `docs` solo cuentan los ficheros de producto cuyo código cambia. REQ-idd-012 lo fija. Hecho con IDD (`idd/archive/2026-12-05-comment-only-product/`).

### E1.125 — `claude-bin-warning`

- **Origen:** #590, encontrado al entregar E1.124 el 2026-12-05.
- **Problema:** Claude Code 2.1.336 avisa de que claude.ai rechaza un plugin con ficheros en `bin/`, aunque Claude Code lo carga, y `--strict` convierte el aviso en fallo. El plugin lleva `bin/ospec` y `bin/ospec.cmd`, así que el E2E (`scripts/configure/e2e.test.js`) fallaba con esa versión. El CI seguía en verde porque fijaba la 2.1.309, que no da el aviso.
- **Decidido** (2026-12-05, todo lo recomendado): el plugin mantiene `bin/`, porque Claude Code lo pone en el PATH de la sesión y de eso depende `! ospec router install`; el directorio de claude.ai no es un canal de ospec. El E2E lee el informe de `--json` y acepta solo los avisos cuyo `path` es `bin`, sin mirar su texto. El CI pasa a la 2.1.337, y un test exige que fije la 2.1.336 o una posterior, para que siga cubriendo esa aceptación. Las guías de instalación validan sin `--strict` y explican el aviso. Los README dejan de decir que Validate Harness no ejecuta el CLI de Claude, porque su job de Ubuntu lo instala y el E2E lo corre, y el test de docs-lint lo reconoce.
- **Hecho cuando:** el E2E pasa con 2.1.309, 2.1.336 y 2.1.337, y un aviso o error distinto del de `bin/` lo sigue haciendo fallar. Sin versión: no cambia lo que entrega el plugin.
- **Issue:** #590.

### E1.126 — `conversation-language`

- **Origen:** #594, en la entrega de E1.125 el 2026-12-05.
- **Problema:** el router ya pide responder en el idioma del usuario, pero la skill `idd`, que guía todo el bucle, solo fijaba el idioma de los artefactos, y `foundation` no decía nada. Tras tramos largos de salida en inglés del CLI y de los hooks, el agente pasaba al inglés, también en las preguntas al usuario.
- **Decidido en el gate `open-facts`** (2026-12-05, todas las recomendadas): una frase en `idd`, junto a la regla del idioma de los artefactos, y la misma en `foundation`. SDD no cambia, porque `rules/sdd-common.instructions.md` y el orquestador ya fijan y reenvían el idioma. Si el desvío sigue, un recordatorio espaciado desde el hook `PostToolUse` irá en otro ítem.
- **Entregado en v2.192.2:** las dos skills piden hablar al usuario en su idioma aunque el CLI y los hooks usen inglés, y un test lo comprueba en los siete targets. La skill `idd` no crece: la frase se paga con repeticiones que sobraban, como la línea de `open-facts` en los gates, que repetía la regla 2, y los techos de contexto de E4.3 bajan 4 bytes por target. La frase no garantiza que el modelo no se desvíe; se comprueba con una sesión larga en español. Hecho con IDD (`idd/archive/2026-12-05-conversation-language/`).
- **Issue:** #594.

### E1.127 — `counterproof-ci-paths`

- **Origen:** #592, en la entrega de E1.125 el 2026-12-05.
- **Problema:** `onlyTestsAndDocs` (`scripts/lib/idd-workspace.js`) solo da por no producto un test o un fichero que `classifyPath` clasifica como `docs`. Un workflow de CI sale como `other`, así que un diff con tests, documentación y un workflow cuenta como cambio de producto y la contraprueba corre. Un workflow no cambia lo que ven los tests en local, así que la contraprueba de un arreglo que solo toca un test pasa en la base y `repro-test` se rechaza.
- **Depende de:** E1.114, por orden del usuario del 2026-12-05; va por delante de E1.123.
- **Alcance:** decidir entre dar por no producto lo que no cambia lo que ejecutan los tests en local (`.github/workflows/`, `.github/actions/`, la configuración de Dependabot), igual que `AGENTS.md` deja el CI fuera de lo que publica una versión, o mantenerlo como producto y que el rechazo diga que el único producto del diff es CI. También el aviso de la contraprueba sin los tests del diff, que atribuye el fallo de la base a lo que le falta al worktree.
- **Hecho cuando:** un diff de tests, documentación y un workflow ya no rechaza `repro-test` por una contraprueba sin rojo posible, o el rechazo lo explica, con tests.
- **Decidido en el gate `open-facts`** (2026-12-09, todas las recomendadas): la configuración de CI cuenta como no producto y la contraprueba se salta como con la documentación. Son `.github/workflows/`, `.github/actions/`, `.github/dependabot.yml` o `.yaml`, `.gitlab-ci.yml`, `.circleci/`, `azure-pipelines.yml`, `bitbucket-pipelines.yml` y `Jenkinsfile`; el código que hay dentro, como el script de una acción, sigue siendo producto, y una ruta de CI que el proyecto declara en `impact` o en `contracts.documents` también, como en E1.65. Un test que lee un workflow se salta la contraprueba, igual que uno que lee documentación. `.gitignore`, `LICENSE`, `.editorconfig`, las plantillas de issues y `CODEOWNERS` se quedan como estaban.
- **Construido el 2026-12-09, en v2.199.1:** `changesNoProduct` (`scripts/lib/idd-workspace.js`, antes `onlyTestsAndDocs`) da por no producto la configuración de CI. `PRODUCT_FREE_SKIP` la nombra, y `check` reabre la pareja tanto con ese texto como con el anterior, así que la evidencia ya registrada se sigue reabriendo. El aviso del rojo no concluyente dice que al worktree le falta algo o que la base ya tiene el fallo que el cambio arregla.
- **Issue:** #592.

### E1.128 — `context-cost-measure`

- **Origen:** #599, al entregar E1.112 el 2026-12-07.
- **Problema:** un cambio IDD en Claude Code llega al 78-80 % de la ventana de contexto, cuando antes gastaba como mucho un 45 %, y la primera respuesta de una sesión ya se lleva un 17 %. En E1.112, `/context` daba al terminar 321k de 400k tokens: 44,4k fijos al arrancar y 276,9k de mensajes. En la transcripción, la salida de Bash eran 309k caracteres: 137k de lecturas con `sed`, 60k de `grep` y unos 15k del CLI `ospec`.
- **Depende de:** E1.112; va por delante de E1.113 y E1.114, por orden del usuario del 2026-12-07, porque los tres bajan el coste de cada cambio y conviene medir antes de recortar.
- **Alcance:** un script que lea la transcripción de una sesión de Claude Code y reparta el contexto por origen (arranque, hooks, skills cargadas, salida de cada orden, CLI `ospec` y lo que escribe el agente), pasado sobre varios cambios. Con esos datos, recortar lo que es de ospec, por ejemplo que la skill `idd` pida leer por rangos en vez de volcar ficheros, salidas más cortas de `ospec next` y `ospec record intent` o un listado de skills sin las `stack-*`. Lo que es del entorno (playbook, conectores MCP y memoria) queda fuera.
- **Hecho cuando:** el script da el reparto de una transcripción, con un test; la línea base de varios cambios queda en esta ficha, y una segunda medida tras los recortes dice cuánto bajó.
- **Entregado el 2026-12-08, sin versión:** `node scripts/measure-session-context.js <transcripción.jsonl>...` da una fila por sesión y, con `--json`, cada origen por nombre. Los totales son el `usage` real de cada llamada a la API. El reparto es una estimación: lo que añade cada llamada se divide entre lo que la transcripción muestra, en proporción a sus caracteres, y lo que escribe el agente toma sus `output_tokens`. El script solo imprime y no va en el plugin.
- **Línea base (2026-12-08):** la sesión principal de los cinco últimos cambios de código y la de uno de hace un mes, todas con Opus 5.5 y con el playbook todavía cargado. Las cifras son tokens y, entre paréntesis, su parte del pico de la sesión. La columna ospec suma lo que es de ospec en las demás; lo que escribe el usuario no llega al 1 %.

  | Cambio (fecha) | Llamadas | Primera llamada | Pico | Agente | Bash: lecturas | Bash: búsquedas | Bash: `ospec` | Bash: resto | Otras herramientas | Skills | Hooks | Sistema y arnés | ospec |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | `sdd-envelope-projection` (10-nov) | 206 | 50,0k | 456,2k | 182,6k (40 %) | 81,6k (18 %) | 39,9k (9 %) | 8,0k (2 %) | 39,2k (9 %) | 36,3k (8 %) | 6,8k (1 %) | 6,1k (1 %) | 51,4k (11 %) | 18,3k (4 %) |
  | `content-export` (5-dic) | 196 | 42,2k | 496,0k | 205,1k (41 %) | 76,9k (15 %) | 29,1k (6 %) | 12,2k (2 %) | 60,9k (12 %) | 40,4k (8 %) | 4,4k (1 %) | 4,9k (1 %) | 59,5k (12 %) | 21,5k (4 %) |
  | `comment-only-product` (5-dic) | 124 | 38,6k | 326,8k | 128,8k (39 %) | 49,4k (15 %) | 22,5k (7 %) | 8,0k (2 %) | 30,1k (9 %) | 5,6k (2 %) | 17,5k (5 %) | 6,8k (2 %) | 57,2k (18 %) | 21,3k (7 %) |
  | `claude-bin-warning` (5-dic) | 142 | 57,4k | 237,2k | 82,8k (35 %) | 20,0k (8 %) | 16,9k (7 %) | 4,0k (2 %) | 24,3k (10 %) | 13,6k (6 %) | 12,5k (5 %) | 7,7k (3 %) | 53,5k (23 %) | 12,8k (5 %) |
  | `conversation-language` (5-dic) | 89 | 57,4k | 222,1k | 63,7k (29 %) | 27,3k (12 %) | 8,3k (4 %) | 8,3k (4 %) | 18,3k (8 %) | 23,8k (11 %) | 12,5k (6 %) | 6,2k (3 %) | 52,9k (24 %) | 15,8k (7 %) |
  | `stop-nudge-waits` (7-dic) | 176 | 55,6k | 320,4k | 108,8k (34 %) | 54,7k (17 %) | 26,3k (8 %) | 8,9k (3 %) | 34,9k (11 %) | 11,7k (4 %) | 12,5k (4 %) | 7,6k (2 %) | 51,0k (16 %) | 17,9k (6 %) |

  - **Coste de ospec por unidad**, la cifra que compara la segunda medida, porque el pico depende del tamaño del cambio: la skill `idd`, unos 3,9k por carga (mediana de seis); lo fijo de cada sesión, 3,6k (1,8k de sus skills en el listado, 1,3k de la regla del router y 0,5k de sus agentes); `ospec record intent`, 1,6k por llamada; `ospec next`, 0,7k; `ospec run`, `ospec signals` y `ospec close`, 0,5k a 0,6k; `ospec status` y `ospec record gate`, 0,4k; `ospec check`, 0,3k; el aviso del hook `Stop`, 0,3k, catorce veces en las seis sesiones.
  - **Lo que es de ospec es poco:** entre el 4 y el 7 % del pico (12,8k a 21,5k). Lo que más ocupa es lo que escribe el agente (29 a 41 %; en `stop-nudge-waits`, 66,4k de argumentos de herramientas, 37,5k de razonamiento y 4,9k de texto) y la salida de Bash (27 a 39 %), de la que leer y buscar ficheros es entre el 16 y el 27 % del pico.
  - **El coste por cambio no ha crecido; se redujo la ventana.** De las 76 sesiones con llamadas que hay desde el 8-nov, 26 pasaron de 400k sin compactar, hasta 676k, y la última fue `content-export` el 5-dic (496k); la ventana era entonces mayor, y el 7-dic `/context` daba 400k. La transcripción no guarda su tamaño. Con una ventana de 1M, que es una inferencia, 456k son el 45 % que el usuario recordaba; con 400k, los 320k de `stop-nudge-waits` son el 80 %. Las cuatro sesiones más recientes de la tabla gastan menos tokens que la de hace un mes.
  - **Corrección:** los 109,8k que esta ficha daba como salida de Bash coinciden con la suma de `output_tokens` de la sesión (109.852), es decir, con lo que escribió el agente. La salida de Bash fueron unos 124,8k.
- **Compactación (2026-12-08, v2.194.0):** con la autocompactación a 400k, el usuario pidió no perder contexto al compactar. `precompact-summary-instructions` hace que el PreCompact de ospec dé en Claude Code instrucciones al resumen (qué conservar, la ruta de la transcripción y los cambios IDD abiertos con su siguiente paso), en lugar de un `{"continue":true}` que se descartaba. No es un recorte y no cierra E1.128.
- **Falta:** los recortes de lo que es de ospec y la segunda medida, en un cambio siguiente; la segunda medida necesita sesiones hechas con el plugin ya publicado y sin el playbook.
- **Issue:** #599.

### E1.129 — `intent-read-explorer`

- **Origen:** E4.13, el 2026-12-08: el worker saca de la ventana principal la construcción, no la lectura que la precede.
- **Problema:** la regla 1 de IDD pide leer el código que toca la petición antes de abrir el cambio, y esa lectura se hace en el hilo principal. Un recuento sobre las transcripciones de ocho sesiones, que corta en `ospec record intent`, en la respuesta del gate y en el último `ospec close`, da que la ventana principal crece entre 60k y 125k tokens antes de `ospec record intent` y entre 78k y 254k al construir. Con la construcción delegada, la lectura previa pasa a ser lo que más ocupa.
- **Depende de:** E4.13, que da el patrón (decide el CLI, el encargo es mínimo y el retorno es corto), y E1.128, que da la medida por origen (el corte por fases de arriba es un recuento aparte). Va justo por delante de E1.113.
- **Alcance:** un explorador de solo lectura, con ventana de contexto propia, recibe la petición del usuario y devuelve lo que pide `ospec record intent`: las rutas que el cambio va a tocar, las citas `ruta:línea` que respaldan cada categoría y los hechos abiertos candidatos, sin decidirlos. El hilo principal abre el cambio con ese retorno y pregunta al usuario. Cuándo se usa lo decide el CLI, como en E4.13; sin subagentes en el host, la lectura sigue en el hilo principal.
- **Hechos abiertos:** qué entra en el retorno y con qué tope de tamaño; si el hilo principal comprueba alguna cita antes de registrarla; si comparte la clave `delegation` de `idd/config.yaml` o lleva una propia; qué pasa en un cambio pequeño, donde lanzar el explorador cuesta más que leer.
- **Hecho cuando:** en un cambio medido, la ventana principal crece antes de `ospec record intent` menos que en la línea base, y `record intent` acepta las citas del explorador sin que el hilo principal relea esos ficheros; y el gasto total hasta `record intent` (hilo principal más explorador) y los hechos abiertos que se recogen se comparan con la lectura en un solo hilo, como pide E4.13 antes de fijar el valor por defecto de `delegation`.
- **Fricción observada (2026-12-10):** el explorador recibe la petición literal y nada más, así que no sirve cuando la petición remite a la conversación («convierte algunos de estos puntos en cambios del roadmap»). Esa lectura se hizo en el hilo principal, que ya tenía los ficheros leídos. La oferta frente al mandato de E4.13 debe cubrir este caso ([contraste del 2026-12-10](../analysis/2026-12-10-unhobbling-harnesses.md#41-la-delegación-la-decide-el-cli)).
- **Decisiones del usuario (2026-12-08):** comparte la clave `delegation` de `idd/config.yaml`; con `auto` se delega siempre en `open-change`, porque sin leer no se sabe si el cambio es pequeño; el explorador recibe la petición literal y nada más, devuelve secciones fijas en 80 líneas como mucho y no decide ningún hecho abierto; el retorno no se guarda; el hilo principal no relee las citas, porque `record intent` ya comprueba que el fichero y la línea existen, y si rechaza una lee solo ese rango; sin subagentes, o si el explorador falla, la lectura sigue en el hilo principal. El explorador solo lee y busca, y va en el tier `session`.
- **Construido el 2026-12-08, en v2.196.0:** con `auto`, `ospec next` sin cambio abierto devuelve `delegation` con el agente `idd-explorer` (REQ-idd-034); el agente se instala en todos los hosts, también sin SDD, de solo lectura donde el host lo admite (Cursor, Antigravity y Codex); `skills/idd/references/delegation.md` dice cómo lanzarlo y cómo abrir el cambio con su retorno. Queda medir un cambio con `scripts/measure-session-context.js` contra la línea base de 60k a 125k.

### E1.130 — `release-commit-evidence`

- **Origen:** E1.114, que dejó fuera el commit de release.
- **Problema:** el commit de release cambia los cuatro manifiestos de versión, el changelog y la versión de referencia del roadmap, así que rompe la cobertura que `ospec close` da al árbol y una PR que publica versión corría la batería completa dos veces. Además, la línea «Verificación directa» pedía los tests pasando y omitidos de la última corrida local, que la evidencia no guardaba.
- **Hecho cuando:** una PR con commit de release no corre la batería completa en local más de una vez cuando, desde la evidencia de `ospec check`, solo cambiaron lo que escribe `close` y lo que escribe el commit de release; un test fija qué valida el commit de release y de dónde salen las cifras de «Verificación directa».
- **Decidido en el gate `open-facts`** (2026-12-08, las tres propuestas): una lista fija con las rutas del commit de release y `node scripts/check.js --release <árbol de close>`, que compara ese árbol con `HEAD^{tree}` y, si solo cambiaron esas rutas, corre solo los tests que las leen del repositorio, con un test que falla si falta alguno en la lista; `check.js` acaba con el resumen sumado de sus fases Node y el CLI guarda `tests_passed` y `tests_skipped` en el run, que `checks_cover` devuelve; sin cobertura, `--release` sale con código 1 nombrando la ruta, el árbol o el test y pide la batería completa sin correrla, y el CI de la PR sigue corriendo la batería entera.
- **Construido el 2026-12-08, en v2.199.0:** `scripts/check.js` lee cada fase Node de un segundo reporter TAP, imprime al final la suma de sus cifras y, con `--release <árbol>`, valida el commit de release con `RELEASE_PATHS` y `RELEASE_TESTS` (unos 18 s frente a unos 100); `scripts/check.test.js` mantiene la lista con un escaneo que sobreaproxima y `scripts/manifest-sync.test.js` la ata a los pasos 1 y 2 del flujo de AGENTS.md. Cada run guarda `tests_passed` y `tests_skipped` (REQ-idd-014), y `checks_cover.runs` los devuelve (REQ-idd-017).
- **Issue:** #606.

### E1.131 — `auto-resource-signals`

- **Origen:** [contraste del 2026-12-10 con «Unhobbling agent harnesses»](../analysis/2026-12-10-unhobbling-harnesses.md#45-el-modo-automático-no-da-señales-de-recursos).
- **Problema:** el encargo de cada sesión de `ospec auto` (`brief`, `scripts/lib/auto-conductor.js`) dice cómo trabajar el cambio, pero no nombra el tope de turnos del ítem (30 por defecto) ni, con tope de gasto, lo que queda. Tampoco dice qué hacer si falla el entorno: una credencial, una herramienta o un fichero que falta. Al llegar al tope, el ítem acaba en `failed` con `max-turns` sin que el modelo supiera que se acercaba, y un problema del entorno solo se ve si el modelo lo escribe en su respuesta.
- **Garantía que protege:** la parada explícita de E1.108: una ejecución desatendida para con su motivo en vez de agotar los turnos.
- **Depende de:** E1.90, por orden del usuario del 2026-12-10; va por delante de E1.123.
- **Alcance:**
  - El encargo nombra el tope de turnos del ítem y, si la ejecución tiene tope de gasto, lo que queda.
  - Una vía para avisar de un problema de la tarea o del entorno, que para el ítem como `blocked` con su motivo y lo lleva a `ospec auto status` y al informe final.
- **Targets:** los hosts de `ospec auto` (E1.110); el encargo es común.
- **Hechos abiertos:** si la vía de aviso reutiliza el gate `user-decision` o es una orden propia; si el conductor repite lo que queda al reanudar una sesión; si un aviso para la cola entera o solo el ítem.
- **Hecho cuando:** con un host simulado, el encargo nombra el tope de turnos y, con tope de gasto, lo que queda; un aviso para el ítem como `blocked` con su motivo, que aparece en `ospec auto status` y en el informe final; y una ejecución sin avisos se comporta como hoy.
- **Desde E4.19 (2026-12-10)**, por los hallazgos H-4, H-5, H-6 y H-10 del [análisis](../analysis/2026-12-10-harness-audit.md#4-claude-api-harness-audit):
  - **Alcance:**
    - Al reanudar tras un turno cortado por tiempo o un error del host, el mensaje dice cuál de los dos fue y manda a `ospec next`. Hoy dice «Continue where you left off.» (`RESUME_AFTER_ERROR`, `scripts/lib/auto-conductor.js:43`).
    - La vía de aviso también sirve antes de abrir el cambio, cuando el gate `user-decision` todavía no existe.
    - La parada por `no-progress` lleva a `ospec auto status` y al informe final la última respuesta del modelo, recortada. Hoy `final_text` se guarda y no se usa.
  - **Hechos abiertos:**
    - Medir turnos y tiempo por turno en la primera tanda real, y decidir si el tope de tiempo, hoy fijo en 60 minutos por host, pasa a ser una opción.
    - Si el tope alcanzado para con un estado propio en vez de `failed`. Eso cambia REQ-idd-031.
- **Medida y decisiones (2026-12-15):** en las ejecuciones reales del 2026-12-15, los 15 ítems que cerraron lo hicieron en 2 turnos (uno hasta el gate `open-facts` y otro tras su respuesta); en 31 turnos, la mediana fue 6,3 minutos, el p90 16,7 y el máximo 36,1, y ninguno se acercó al tope de 60 minutos ni al de 30 turnos; el gasto por ítem fue de 2,2 a 15,5 dólares. Con esa medida el tope de tiempo se queda fijo en 60 minutos, y un tope alcanzado sigue en `failed`, como pide REQ-idd-031: todo `failed` se reanuda y la parada ya imprime el `ospec auto resume` con el tope que toca subir. La vía de aviso es una orden propia, `ospec auto alert`, y no el gate `user-decision`, que sigue siendo para preguntar al usuario una decisión del cambio. Un aviso para solo el ítem, como un gate: los siguientes esperan, porque un problema del entorno suele afectarles también y el siguiente exige el árbol limpio. El caso real: en 9 de esas 10 ejecuciones la sesión vio que los tests de hooks fallaban por heredar `OSPEC_AUTO_SESSION` (E1.139) y no tuvo cómo avisar.

### E1.132 — `router-drift-notice`

- **Origen:** hallazgo D-3 de E4.19 ([análisis](../analysis/2026-12-10-harness-audit.md#2-doctor-prompt-audit)).
- **Problema:** el hook de SessionStart solo refresca un router `outdated` (`scripts/lib/claude-router.js:404`). El registro con su hash vive en la carpeta de datos del plugin, que Claude Code borra al desinstalarlo (`:11-13`). Sin registro, un router que escribió ospec se clasifica `modified` y queda congelado para siempre: el hook calla, `ospec router status` solo imprime la etiqueta, y `ospec doctor` dice que no lo escribió ospec, lo que es falso. La copia del usuario quedó así desde v2.183.0 hasta v2.199.3, con las reglas en mayúsculas que 879b0a8b ya había reescrito.
- **Fila y garantía:** la garantía de `claude-router` de refrescar el router tras actualizar el plugin, e «Instrucciones cargadas siempre».
- **Alcance:**
  - Un fichero idéntico a un router publicado antes se reconoce como `outdated` y se refresca como tal.
  - Un `modified` de verdad se avisa al abrir sesión, con la orden que lo reemplaza.
  - `ospec doctor` deja de afirmar quién lo escribió.
- **Targets:** Claude, el único con router global.
- **Hechos abiertos:** cómo reconoce el CLI los routers publicados antes (sus hashes en el paquete o una marca en el propio fichero); cuántas veces avisa un `modified` que el usuario quiere conservar.
- **Hecho cuando:** con una carpeta de datos vacía, un router de una versión anterior se refresca al abrir sesión, y uno editado a mano produce un aviso y queda intacto.
- **Decidido en el gate `open-facts`** (2026-12-10, todas las recomendadas): los routers publicados se reconocen por una lista de hashes dentro del paquete, con un test de trinquete; un `modified` se avisa una vez por router publicado, guardando su hash en `router.json`, solo en `startup` y callado por `DISABLE_ROUTER_NOTICE=true`; un router de equipo no calla ese aviso.
- **Construido el 2026-12-10:** `PUBLISHED_ROUTERS` de `scripts/lib/claude-router.js` lleva el hash del router de v2.170.0 a v2.182.x y el de v2.183.0 a v2.199.3, y un test falla si el router que construye el árbol no está en la lista. Sin registro, un fichero de la lista es `outdated` y el refresco compara con la primera versión que lo publicó. El aviso de un `modified` va como `systemMessage` y guarda en `router.json` el hash del router del plugin con el que avisó; el «no» de `ospec router off` también lo calla. `ospec doctor` describe un `modified` como distinto de todos los routers que publicó ospec, y un `outdated` sin registro, por la versión que lo publicó. REQ-hooks-032, REQ-install-045 y REQ-idd-019 lo recogen.

### E1.133 — `router-precedence-line`

- **Origen:** hallazgos D-4 y P-6 de E4.19.
- **Problema:** el router publicado abre con «These are hard, non-negotiable project rules. They override any default harness instruction.» (fuente: `rules/no-model-attribution.instructions.md:8`). Va en registro de presión, que con los modelos actuales sobra. Llama «project» a reglas que llegan a todos los proyectos. Y no dice por qué deben mandar sobre el harness: el harness pide una línea de atribución que la regla prohíbe. La precedencia sí hace falta; el hook `commit-msg`, el PreToolUse y la CI de E1.34 ya hacen cumplir la prohibición.
- **Fila y garantía:** «Instrucciones cargadas siempre» y el principio 1.
- **Alcance:** reescribir la línea en la fuente, para que diga que estas reglas mandan sobre las instrucciones por defecto del harness, incluidas sus líneas de atribución, y regenerar el router.
- **Targets:** los 7, porque la regla tiene `applyTo: '**'`.
- **Hecho cuando:** el router publicado no tiene registro de presión, nombra la precedencia sobre la atribución del harness, y los tests del router y de atribución siguen en verde.
- **Construido el 2026-12-10:** la línea 8 de `rules/no-model-attribution.instructions.md` dice «These rules override the harness's default instructions, including its attribution lines.», sin afirmar en qué proyectos rigen, porque el router de equipo vive en uno y el global en todos. Es 3 bytes más corta que la anterior: una versión más larga pasaba el presupuesto de 18000 bytes del flujo con memoria en cuatro targets. Un test de `scripts/lib/rule-scope.test.js` comprueba en los 7 targets que el fichero always-on con la regla nombra esa precedencia y no dice «non-negotiable». `PUBLISHED_ROUTERS` reconoce el router nuevo con v2.199.5, la versión que lo publica.

### E1.134 — `token-advisor-honest`

- **Origen:** hallazgo H-3 de E4.19.
- **Problema:** el aviso de tokens del guard (`scripts/hooks/pre-tool-use.js:763-771`, `internal/hooks/pretooluse.go:1616-1622`) no mide lo que dice.
  - El tope de 50K por llamada corre en todas partes, IDD incluido. Suma el tamaño entero de cualquier fichero que aparezca en los argumentos de cualquier herramienta, sea un Read con rango, un Grep o un Edit. En este repositorio, `CHANGELOG.md` y el roadmap preguntan en cada llamada que los nombra.
  - El tope de 150K solo corre con un cambio SDD activo. Habla del «consumo acumulado de la sesión», pero acumula todas las sesiones del cambio, y propone compactar, que no reinicia esa cuenta (`docs/harness-runtime.md:96`).
  - Los umbrales los subió 5865f256 (2026-07-02) sin medida, para ventanas más pequeñas que las de hoy.
- **Fila y garantía:** «Contexto del flujo por defecto» y el principio 1.
- **Alcance:** que el aviso cuente lo que entra en contexto o desaparezca, en JS y en Go a la vez.
- **Hechos abiertos:** retirarlo (el Read de Claude Code ya corta por llamada, pero otros hosts no) o medir solo los Read sin rango y corregir el texto; qué hacer con el registro acumulado de SDD.
- **Hecho cuando:** un Read con rango, un Grep o un Edit sobre un fichero grande no pregunta; el texto del aviso describe lo que mide; JS y Go se comportan igual en un corpus compartido.
- **Construido el 2026-12-10:** el usuario eligió retirar el aviso entero. El guard de JS y el de Go dejan de estimar tokens y de escribir `.ospec/session/<cambio>/token-events.jsonl`; un registro que ya existe se queda en disco sin leerse. `DISABLE_TOKEN_ADVISOR` sale de la documentación, de `ospec doctor` y de los tests, y no hace nada si alguien la tiene puesta. La spec `token-budget-advisor` se borra y los pasos 3 y 4 de la de hooks quedan como retirados. El corpus de `internal/testdata/auto-permission/cases.json` fija en los dos runtimes que una lectura con rango, una búsqueda o una edición de un fichero de 400 KB no reciben decisión. No se ha comprobado si Cursor, Copilot, Antigravity u OpenCode cortan sus lecturas por llamada: en un host que lea el fichero entero ya no hay aviso.

### E1.135 — `caveman-retire`

- **Origen:** decisión del usuario del 2026-12-10, durante E4.19: caveman no suma al harness. Sustituye a arreglar los hallazgos P-2, P-8, P-10, H-1 y H-2.
- **Problema:**
  - `caveman-compress` usa por defecto `claude-sonnet-4-5`, retirado el 2026-11-30, y su `except Exception: pass` oculta el 404 y cae a `claude --print` (`skills/caveman-compress/scripts/compress.py:53-61`). Lee `content[0].text` sin mirar `stop_reason`, y su SECURITY.md promete un comportamiento que el código no cumple.
  - `caveman`, por su parte, es un estilo de respuesta que el harness no necesita.
- **Alcance:**
  - Retirar `skills/caveman` y `skills/caveman-compress`.
  - Quitar sus menciones de los README, del handbook, de los specs y del paquete `--with-extras` (`scripts/lib/skill-extras.js`, `scripts/configure/installer-adapter.js`).
  - Quitar sus tests de Python de `scripts/check.js`.
  - Quitar la entrada de Caveman de `NOTICE`.
  - Quitar `caveman-compress` de E1.99.
- **Targets:** los 7.
- **Hecho abierto:** si retirar una skill publicada es un cambio mayor; se pregunta al cortar la versión.
- **Hecho cuando:** ninguna build ni target instala ninguna de las dos skills, `NOTICE` no nombra Caveman y `node scripts/check.js` pasa sin la fase de Python.
- **Construido el 2026-12-11:** se borran las dos skills y su código Python. `scripts/check.js` pierde la fase de Python y `findPython`, y `runStep` vuelve a lanzar solo Node desde la raíz. El paquete `--with-extras` queda con cinco skills. `NOTICE`, los README y la página de licencia del handbook nombran una sola obra de terceros, ECC. Las reglas de los modos `commit` y `review` se van con la skill, y el orquestador SDD pierde su sección de enrutado de caveman. Un test comprueba que ninguna build de los 7 targets, con extras y SDD, trae `skills/caveman*`. Las instalaciones locales de OpenCode y GitHub Copilot no borran lo que la build ya no trae y conservan `skills/caveman*` hasta borrarlas a mano. Sale como patch.

### E1.136 — `idd-delivery-written-order`

- **Origen:** hallazgo P-3 de E4.19.
- **Problema:** la skill `idd` reserva la entrega al usuario (`skills/idd/SKILL.md`, «Delivery»). Propone la estrategia al empezar y al cerrar, y pide el OK de la versión aunque el proyecto ya tenga su orden de entrega escrito, como el `AGENTS.md` de este repositorio. Pasó el 2026-11-24: el agente preguntó pasos que ya estaban decididos.
- **Fila y garantía:** el principio 1: una pregunta que ya responde una regla escrita no cierra ningún hueco.
- **Alcance:** cuando el proyecto fija por escrito su orden de entrega, la skill lo sigue y solo pregunta lo que ese orden reserva al usuario o lo que calla. `branch-pr`, `work-unit-commits` y `chained-pr` lo siguen igual, y los gates de IDD siguen parando.
- **Hecho abierto:** cómo reconoce la skill un orden escrito: `delivery` en `idd/config.yaml`, un fichero de instrucciones del proyecto, o los dos.
- **Decisiones del usuario (gate `open-facts`, 2026-12-11):** una clave `delivery.order: <ruta>` en `idd/config.yaml`, que el CLI valida y devuelve en `next` y `close` en lugar de proponer `team.delivery_strategy` y las claves `*-undeclared`, con las reglas de la release remitiendo al orden; este repositorio declara `order: AGENTS.md`. Es un solo fichero; si el orden contradice a `idd/config.yaml`, gana el config y el agente avisa. Una ruta que no existe, absoluta o fuera del repositorio es `config-invalid`, como las demás claves de `delivery`.
- **Hecho cuando:** en un proyecto con orden de entrega escrito, un cambio llega de `close` a la PR sin preguntar la estrategia ni los pasos que el orden ya decide, y sigue preguntando lo que el orden reserva al usuario. El `AGENTS.md` de este repositorio no reserva el merge ni la versión, que tienen aprobación permanente desde la PR #618, y un major solo llega cuando el usuario lo pide.
- **Construido el 2026-12-11:** `idd-config.js` acepta `delivery.order` con la forma de `delivery.changelog`, y `checkDeliveryOrder` (`idd-workspace.js`) exige que nombre un fichero del proyecto en las órdenes que leen el contexto, en `ospec team`, en `close` y en `doctor`. Con la clave, `next` y `close` devuelven `order` en el bloque `delivery`, `next` calla `team.delivery_strategy` y las sugerencias `*-undeclared`, y las reglas de la release `per-change` o `batched` remiten al orden. Las skills `idd`, `branch-pr`, `work-unit-commits` y `chained-pr` saltan las aprobaciones que el orden ya decide. Un CLI anterior rechaza la clave, así que quitarla es la vuelta atrás.

### E1.137 — `config-before-write`

- **Origen:** E1.136, el 2026-12-11. Con el `ospec` 2.199.7 instalado, anterior a la clave `delivery.order`, `ospec record impact` respondió `ok: false` (`config-invalid`) y aun así guardó 6 de los 13 impactos, con su primera redacción.
- **Problema:** `ospec record` escribe el estado con `mutateChange` (`scripts/ospec.js:1977`) y solo después lee la configuración, en `nextAfterWrite` (`:1989`), para calcular el siguiente paso. Con un `idd/config.yaml` que no se puede leer, la orden falla cuando ya ha escrito: el agente cree que no se guardó nada y repite, y la repetición choca con lo guardado o lo duplica. `signals`, `run`, `check`, `review` y `abandon` siguen el mismo patrón (`nextAfterWrite` en `scripts/ospec.js:619`, `:984`, `:1042`, `:1198`, `:1439` y `:1636`).
- **Fila y garantía:** el principio 4: los registros los decide el CLI, así que su respuesta tiene que decir lo que de verdad registró.
- **Decisión del usuario (2026-12-11):** la orden lee la configuración antes de escribir y, si falla, no escribe nada. Así un `ok: false` significa siempre que el estado no cambió.
- **Alcance:** cada orden que escribe el estado de un cambio lee y valida `idd/config.yaml` antes de la escritura, también lo que `checkDeliveryOrder` comprueba en disco.
- **Hecho cuando:** con un `idd/config.yaml` inválido, cada orden que escribe responde `config-invalid` y deja `state.yaml` igual byte a byte, con un test por orden.

### E1.138 — `scan-redaction-parity`

- **Origen:** E1.137, el 2026-12-15. La primera sesión de `ospec auto` para E1.137 quedó `blocked at permission` en su primer turno ($2,05), porque cada lectura del roadmap pedía permiso: `scanFileForSecrets` marcaba `generic-credential` en el texto de E1.97 y `redactSecrets` no tapaba nada (`kinds` vacío). La PR #623 limpió el contenido del repositorio; el desajuste del harness sigue.
- **Problema:** `scripts/hooks/pre-tool-use.js:641-672` exime una lectura con Read o Grep solo cuando la censura de salida cubre todo lo que el escaneo encontraría (`readCoveredByRedaction`). El escaneo marca como `generic-credential` una asignación entre comillas a una clave como `password` o `db_password`, que la censura deja tal cual, así que esa lectura pregunta siempre. En modo interactivo es una pregunta de más; en `ospec auto` para la ejecución hasta un `--allow` del usuario. Las lecturas por shell nunca tienen la exención.
- **Fila y garantía:** el principio 1 y la garantía `guard-fail-closed` del ADR 0008, que se conserva: una clave de formato conocido sigue preguntando.
- **Decisión del usuario (2026-12-15):** con prioridad, detrás de E1.137.
- **Alcance:** la paridad entre escaneo y censura en JS y Go para Read y Grep. El cambio decide como hechos abiertos si se censura la credencial genérica o si deja de preguntar cuando la censura no la taparía, y si una orden de shell de solo lectura recibe la misma exención.
- **Hecho cuando:** con la censura de salida activa, leer con Read o Grep un fichero cuyo único hallazgo es una credencial genérica no pregunta, y uno con una clave de formato conocido sigue preguntando donde hoy lo hace, con tests en JS y Go.
- **Seguimiento `scan-redaction-shapes` (2026-12-15):** la revisión de confianza de E1.138 avisó de que la exención eximía cualquier valor de una contraseña o un secreto que la censura deja, también uno con forma de secreto (`db_password` con un `:` y dígitos), mientras la spec solo eximía un placeholder o una contraseña solo de letras. Decisión del usuario: limitar la exención a esas dos formas. Un placeholder es lo que la censura trata como tal (`isPlaceholder`), también un valor que contiene `password`, `secret` o `token` aunque lleve dígitos; solo letras son letras Unicode unidas a lo sumo por un `-`, `_` o `.` interior. Fuera de un placeholder, un `:`, un espacio, un separador inicial o final o un dígito, también en un valor corto, vuelven a preguntar, en JS y en Go, con casos en la sección `read` del corpus compartido.

### E1.139 — `auto-session-test-env`

- **Origen:** las ejecuciones de `ospec auto` del 2026-12-15: 9 de 10 tuvieron que correr los tests de hooks con `env -u OSPEC_AUTO_SESSION` para que `ospec check` pasara.
- **Problema:** los tests que ejercitan el guard heredan las marcas de la sesión automática. `cleanEnv()` de `scripts/hooks/parity-contract.test.js` copia `process.env` y solo quita las `DISABLE_*`, así que `pre-tool-use.js`, que el test lanza directamente, ve `OSPEC_AUTO_SESSION`; con esa marca `applyAutoRun` deniega donde el test espera que pregunte, y `launcherFailure` del lanzador (`scripts/hooks/ospec-hooks-launch.js`) hace lo mismo. Medido el 2026-12-15 con la marca apuntando a un directorio vacío, fallan 3 tests de `parity-contract.test.js`, 30 de `scripts/hooks/pre-tool-use.test.js` (`runHookProcess` solo quita las `DISABLE_*`, y las llamadas a `evaluateToolUse` en proceso leen `process.env`), 11 de `scripts/hooks/ospec-hooks-launch.test.js` y 3 de `scripts/hooks/text-arguments.test.js`, y en Go 22 de `internal/hooks/pretooluse_test.go`, que llama al guard en proceso y lee la marca con `os.Getenv`; sin la marca, ninguno. Todos ellos escriben además peticiones de permiso falsas (`recordAutoRequest`) en `permission-requests.jsonl` de la carpeta que nombra la marca, que en una ejecución real es la suya. Heredan la marca sin que cambie su resultado ni escriban nada: `scripts/hooks/post-tool-use.test.js`, `scripts/hooks/stop.test.js`, `scripts/hooks/lib/idd-nudge.parity.test.js`, `scripts/hooks/lib/staged-validator.integration.test.js`, `scripts/lib/ospec-doctor.test.js`, `scripts/configure/codex-hook-shell.test.js` y `cmd/ospec-hooks/integration_test.go`. `internal/hooks/textarguments_test.go` ya vacía `OSPEC_AUTO_SESSION`, pero no `OSPEC_AUTO_ALLOW`.
- **Garantía:** el resultado de `node scripts/check.js` y de `go test ./...` no depende de que lo corra una sesión automática.
- **Decisión del usuario (2026-12-15):** por delante de E1.131, porque lo paga cada ejecución automática.
- **Alcance:** los tests que lanzan un hook o el lanzador, y los que llaman al guard en proceso, quitan del entorno heredado las marcas de una sesión automática (`OSPEC_AUTO_RUN`, `OSPEC_AUTO_SESSION` y `OSPEC_AUTO_ALLOW`, las de `SESSION_MARKERS` en `scripts/lib/auto-hosts.js`), salvo los que las fijan a propósito: los `*-auto*.test.js`, los `pretooluse_auto*_test.go` y el caso de `ospec-hooks-launch.test.js` que prueba `launcherFailure` con la marca.
- **Hecho cuando:** `OSPEC_AUTO_SESSION=<directorio vacío> node scripts/check.js` y `go test ./...` dan el mismo resultado que sin la marca y no escriben nada en ese directorio.

### E1.140 — `auto-commit-message`

- **Origen:** las mismas entregas: los commits que hace `ospec auto` (`commitItem` en `scripts/lib/auto-conductor.js`) son `<tipo>: <resumen>`, con el tipo que corresponde al kind del cambio y el resumen del intent, sin ámbito ni cuerpo, y se reescribieron todos a mano con `git commit-tree` antes del push.
- **Decisión del usuario (2026-12-15):** la sesión que hizo el cambio deja su mensaje de commit y el CLI lo valida antes de usarlo. Descartadas: que el CLI derive el ámbito y el cuerpo, porque tendría que adivinar el ámbito, y dejarlo como está.
- **Alcance:** una orden del CLI con la que la sesión registra el mensaje de commit del cambio (asunto y cuerpo); el CLI lo valida (asunto Conventional Commits y sin atribución, con `findAttribution` del hook commit-msg, `scripts/hooks/commit-msg-hook.js`); `ospec auto` lo usa al confirmar el cambio cerrado y, sin mensaje registrado, sigue con el de hoy; el encargo de cada sesión (`brief`) lo pide.
- **Hechos abiertos:** dónde vive el mensaje (`state.yaml` y su archivo); si se registra antes o después de `close`; si el tipo del asunto tiene que coincidir con el kind del cambio; fuera de auto, si `close` lo devuelve para el commit de la sesión.
- **Hecho cuando:** con un host simulado, el commit de auto lleva el mensaje registrado; uno con atribución o sin formato Conventional Commits se rechaza al registrarlo; sin mensaje, el commit es el de hoy.
- **Depende de:** E1.131, por orden del usuario.

### E1.141 — `auto-effort`

- **Origen:** el hallazgo H-8 de E4.19 ([análisis](../analysis/2026-12-10-harness-audit.md)): ninguna ruta de Claude fija el effort. `ospec auto` no tiene `--effort`, y `claude -p` usa el effort de Claude Code o de los ajustes del usuario.
- **Alcance:** `ospec auto start --effort <nivel>`, que la ejecución guarda y aplica a cada sesión que lanza, también al reanudar, igual que hoy `--model`. En Claude se pasa como `claude -p --effort <nivel>`; `claude --help` admite low, medium, high, xhigh y max. Sin `--effort`, nada cambia.
- **Hechos abiertos:** qué hace en los demás hosts de `ospec auto` (`scripts/lib/auto-host-*.js`: Codex, OpenCode, Antigravity, Cursor y Copilot): traducirlo a su opción propia donde la tengan o rechazar `--effort` con un error claro donde no, nunca ignorarlo en silencio; si se valida contra una lista de niveles por host.
- **Relación con E1.94:** E1.94 sigue siendo el perfil calculado por encargo; `--effort` es la elección del usuario para la sesión headless, como `--model`, y E1.94 decidirá cómo conviven.
- **Hecho cuando:** con un host simulado, `ospec auto start --effort high` lanza cada turno de Claude con `--effort high`, también tras `ospec auto resume`; un nivel no admitido o un host sin effort se rechaza al arrancar sin crear la ejecución; sin `--effort`, los argumentos son los de hoy.
- **Depende de:** E1.140, por orden del usuario del 2026-12-15.

### E1.142 — `design-system-generic-styles`

- **Origen:** los hallazgos P-14 y P-15 de E4.19, confirmados en `skills/design-system/SKILL.md`: la lista de «AI Slop Detection» no trae los patrones genéricos de los modelos actuales, y la sección «Examples» usa `/design-system generate --style minimal --palette earth-tones` y `/design-system slop-check`, que ni la skill ni ospec definen.
- **Alcance:** completar esa lista con los patrones genéricos que producen hoy los modelos, y que los ejemplos solo usen los modos que la skill define. Es un arreglo dentro del texto actual: la versión propia de la skill, sin texto de ECC, sigue en E1.99.
- **Hecho cuando:** ningún ejemplo de la skill usa una orden o una opción que no define, y la lista recoge los patrones genéricos actuales; los tests de skills siguen en verde.
- **Depende de:** E1.141, por orden del usuario del 2026-12-15.

### Paridad de OpenCode 2.x (E1.143 a E1.153)

Salen de la [auditoría de paridad de OpenCode](../analysis/2026-12-16-opencode-parity-audit.md), del 2026-12-16, y siguen su orden.
- Cada ítem cita sus hallazgos `O-n`.
- Lo que el informe saca de la documentación de OpenCode, y no de la prueba en vivo, se verifica antes de construir.
- Windows se verifica solo en CI, por decisión del usuario: cada ítem deja en la [matriz de capacidades](../target-capabilities.md) lo que queda sin verificar en vivo en Windows.
- Las pruebas en vivo usan un modelo gratuito de OpenCode y una configuración aislada.

### E1.143 — `opencode-session-start-race`

- **Origen:** O-1, verificado en vivo en 2.5.1. Con `opencode run --standalone` en frío, OpenCode publica `session.created` entre 2 y 7 ms después de cargar el plugin, antes de que la suscripción de `setup` (`scripts/lib/target-profiles/opencode-plugin.js:398-407`) escuche. Así, `session-start` no corre y el modelo no recibe los cambios abiertos. Con un servidor ya arrancado sí los recibe.
- **Alcance:** el plugin inyecta el contexto de los cambios abiertos una vez por sesión raíz, la primera vez que la ve, aunque se haya perdido `session.created`. Lo hace con la entrada de instrucciones de hoy (`injectContext`). La entrada de OpenCode 1.x no cambia.
- **Hechos abiertos:**
  - En qué punto se ve la sesión por primera vez: el hook `prompt` de `ctx.session`, que según la documentación corre al admitir el prompt y antes del modelo, o la primera llamada a una herramienta, que llega tarde en un turno sin herramientas.
  - Desde qué versión existe ese punto.
- **Hecho cuando:**
  - En vivo en 2.5.1, `opencode run --standalone` en frío entrega los cambios abiertos en el primer turno.
  - Un test con un `ctx` simulado en el que `session.created` llega antes de la suscripción inyecta una sola vez.
  - Si llegan los dos caminos, no se inyecta dos veces.
- **Depende de:** nada; es el primero del bloque, por orden del usuario del 2026-12-16.

### E1.144 — `opencode-agent-permissions-v2`

- **Origen:** O-5 a O-7. Los agentes generados llevan `"*": deny` y solo permiten read, grep, glob, edit y shell (`scripts/lib/target-profiles/opencode.js:60-73`). Así, `idd-worker` no podría cargar la skill `idd` ni leer el `SKILL.md` del runtime, que está fuera del repositorio, aunque su encargo se lo pide. Además, el texto generado nombra `task` y `bash` (`:76-81`).
- **Alcance:**
  - Verificar en vivo en 2.5.1 qué bloquea hoy `"*": deny` en un subagente.
  - Permitir la carga de skills, y la lectura del runtime donde haga falta, en los agentes cuyo encargo los usa, sin abrir más de lo necesario: los revisores siguen sin poder editar.
  - Cambiar el texto a `subagent` y `shell`.
  - Que `scripts/configure/validate-opencode.js` rechace los nombres antiguos.
- **Hechos abiertos:**
  - Migrar al formato V2 (`permissions` como lista ordenada) o seguir con el mapa V1, que OpenCode 2.x normaliza, y qué pasa con OpenCode 1.x en cada caso.
  - Si la lectura fuera del repositorio se permite solo para la carpeta del runtime o en general.
- **Hecho cuando:**
  - En vivo en 2.5.1, `idd-worker` lanzado como subagente carga la skill `idd`, y un revisor no puede editar.
  - Ningún texto generado para OpenCode nombra `task` ni `bash` como herramientas.
- **Depende de:** E1.143.

### E1.145 — `opencode-hook-timeout`

- **Origen:** O-8 y O-9. El plugin lanza `ospec-hooks` con `spawnSync` sin `timeout`, `windowsHide` ni `maxBuffer` (`opencode-plugin.js:94-110`), y el último recurso del PATH solo prueba `ospec-hooks.exe` (`:62-74`).
- **Alcance:**
  - Un tiempo límite en cada llamada.
  - `windowsHide` y `maxBuffer`.
  - Un `pre-tool-use` que no responde a tiempo deniega con un motivo claro en vez de congelar la herramienta.
  - Los demás hooks no bloquean.
- **Hechos abiertos:**
  - Los valores del tiempo límite; el lanzador de Claude usa uno en el hijo y otro en el host.
  - Qué hace un `ospec-hooks.cmd` en el PATH: rechazarlo con un mensaje que diga cómo arreglarlo, o lanzarlo de otra forma.
- **Hecho cuando:**
  - Con un binario simulado que no responde, `pre-tool-use` deniega al agotar el tiempo y `post-tool-use` deja pasar.
  - Esos tests corren también en los shards de Windows.
- **Depende de:** E1.144.

### E1.146 — `opencode-hook-fallback`

- **Origen:** O-10. Sin el binario de la plataforma, el instalador de OpenCode falla (`scripts/configure/install-target.js:148-163`), y en un clon sin Go no hay binario. Además, la release no compila Windows ARM64 ni Linux ARM64 (`.github/workflows/publish-marketplace.yml:73`).
  - [ADR 0010](../architecture/decisions/0010-runtime-autocontenido.md) pide que, sin binario, corra el hook interpretado equivalente, y el lanzador de Claude lo hace (REQ-hooks-031).
  - Descargar el binario al instalar iría contra ese ADR.
- **Alcance:**
  - Sin binario para la plataforma, el plugin corre el hook interpretado de `scripts/hooks/`, que ya se instala, con la misma política que el binario.
  - El instalador avisa, pero no falla.
  - La release compila también Windows ARM64 y Linux ARM64.
- **Hechos abiertos:**
  - Lanzar el hook interpretado con Node, que hace falta en la máquina, o cargarlo dentro del proceso del plugin.
  - Si el instalador sigue exigiendo el binario cuando hay Go.
  - Cómo informa `ospec doctor` de que se usa el respaldo.
- **Hecho cuando:**
  - En un runner sin Go, en Linux y en Windows, `setup:opencode` instala y el guard deniega una orden crítica con el hook interpretado.
  - La paridad entre el binario y el respaldo sigue en verde (`scripts/hooks/parity-contract.test.js`).
  - La release publica los binarios ARM64.
- **Depende de:** E1.145.

### E1.147 — `opencode-config-safe-write`

- **Origen:** O-11:
  - un BOM rompe `JSON.parse` y aborta la instalación (`scripts/configure/install-engine.js:299-308`);
  - `opencode.jsonc` pierde sus comentarios (`mergeJsoncFile`);
  - las escrituras no son atómicas ni dejan copia (`:426` y `:447`);
  - un MCP del usuario con el mismo nombre que uno de ospec se pisa, y el que ospec deja de traer nunca se quita (`scripts/lib/opencode-config.js:96-100`).
- **Alcance:**
  - Leer con o sin BOM.
  - Escribir de forma atómica.
  - Copia con fecha antes del primer cambio.
  - No escribir si nada cambia.
  - Guardar en el manifiesto qué servidores MCP son de ospec, para quitar solo esos.
  - No pisar una entrada del usuario.
- **Hechos abiertos:**
  - Conservar los comentarios de `opencode.jsonc` exige un editor de JSONC propio, porque ADR 0010 no permite dependencias. La alternativa es seguir sin ellos, con copia y aviso.
  - Qué hacer ante un MCP del usuario con el nombre de uno de ospec: conservar el suyo y avisar, o renombrar el de ospec.
- **Hecho cuando:**
  - Tests con un `opencode.json` con BOM, un `opencode.jsonc` con comentarios y un MCP del usuario con un nombre de ospec dan el resultado decidido.
  - Una segunda instalación sin cambios no escribe nada.
  - Una escritura interrumpida deja el fichero anterior entero.
- **Depende de:** E1.146.

### E1.148 — `opencode-auto-windows`

- **Origen:** O-12:
  - `resolveCli` rechaza el `opencode.cmd` que instala npm en Windows (`scripts/lib/auto-hosts.js:79-84`), así que `ospec auto` no arranca allí;
  - los cuatro tests de la comprobación del guard se saltan en win32 (`scripts/lib/auto-host-opencode.test.js:84,131,153,198`);
  - `configDirs` (`scripts/lib/auto-host-opencode.js:61-63`) resuelve el directorio de configuración distinto que `opencodeConfigDir` (`scripts/lib/opencode-config.js:29-39`).
- **Alcance:**
  - Encontrar el ejecutable real que hay detrás de `opencode.cmd`, como ya se hace con Claude (`headless-session.js`).
  - Una sola resolución del directorio de configuración.
  - Que los cuatro tests corran en win32.
- **Hecho abierto:** qué hacer cuando detrás del shim no hay un ejecutable que se pueda lanzar sin shell.
- **Hecho cuando:**
  - Con un `opencode.cmd` simulado en el PATH de Windows, `ospec auto start --host opencode` arranca la CLI real.
  - Los cuatro tests pasan en los shards de Windows.
- **Depende de:** E1.147.

### E1.149 — `opencode-doctor`

- **Origen:** O-2 a O-4 y O-13:
  - `ospec doctor` no sondea el hook de OpenCode, cuando sí lo hace con Antigravity (`scripts/lib/ospec-doctor-hosts.js:415-442`);
  - no mira la versión de OpenCode ni el binario;
  - solo detecta la sombra entre el plugin global y el del repositorio (`:614-630`);
  - OpenCode lee por compatibilidad `~/.claude/skills`, `~/.agents/skills` y `CLAUDE.md`, donde puede haber otra versión de las skills de ospec;
  - `opencode plugin list` no muestra el plugin de ospec aunque esté activo.
- **Alcance:**
  - Comprobar la versión mínima de OpenCode.
  - Comprobar el binario o el respaldo de E1.146 y su respuesta a una orden crítica, como `antigravityHookProbe`.
  - Encontrar todas las copias del plugin: `plugins/` y `plugin/`, global, `OPENCODE_CONFIG_DIR` y repositorio.
  - Detectar skills de ospec duplicadas o con otra versión en las carpetas de compatibilidad.
  - Avisar de que las variables de la terminal no llegan al servicio de fondo.
- **Hechos abiertos:**
  - La versión mínima que se exige.
  - Si una skill duplicada es un error o un aviso.
  - Si `doctor` propone `OPENCODE_DISABLE_CLAUDE_CODE_SKILLS`.
- **Hecho cuando:** con instalaciones simuladas, `ospec doctor --target opencode` informa de cada uno de esos casos con su acción, y en vivo en 2.5.1 da verde con la instalación buena.
- **Depende de:** E1.148.

### E1.150 — `opencode-background-subagents`

- **Origen:** O-14.
  - Según el changelog de la 2.3.0, los subagentes de OpenCode corren siempre en segundo plano y pueden ir varios a la vez, pero la matriz dice que no (`docs/target-capabilities.md:17-18`). Por eso las revisiones se lanzan una detrás de otra.
  - El aviso de fin de turno (`TURN_ENDS`, `opencode-plugin.js:296` y `:409`) puede saltar mientras los hijos siguen trabajando, lo mismo que E1.112 resolvió en Claude.
- **Alcance:**
  - Verificar en vivo los subagentes en paralelo.
  - Lanzar las revisiones en paralelo en OpenCode 2.3 o posterior.
  - Que el aviso de fin de turno y la cuenta de `.ospec/turns` esperen mientras haya subagentes en segundo plano.
  - Corregir la matriz.
- **Hechos abiertos:**
  - Qué señal usar para saber que quedan hijos: la lista `background` de `experimental.idle`, `experimental.job.updated` o las sesiones hijas abiertas.
  - Qué pasa con OpenCode anterior a la 2.3.
- **Hecho cuando:**
  - En vivo en 2.5.1, dos revisores corren a la vez.
  - El aviso de seguir no salta hasta que terminan.
  - Un test con eventos simulados lo fija.
- **Depende de:** E1.149.

### E1.151 — `opencode-uninstall-router`

- **Origen:** O-15:
  - `ospec router` solo gestiona el router de Claude (`scripts/ospec.js:19-20` y `:230-232`);
  - en OpenCode el bloque de `AGENTS.md` solo lo escribe el instalador;
  - no hay desinstalación;
  - el mensaje final pide reiniciar OpenCode (`scripts/configure/install-output.js:183`), cuando en 2.x el plugin puede vivir en el servicio de fondo;
  - la guía de instalación describe lo que se instalaba antes (`docs/plugin-installation.md:417-420`).
- **Alcance:**
  - `ospec router install|off|remove|status` también para el bloque de OpenCode.
  - Una desinstalación que quita, a partir del manifiesto, los ficheros de ospec, su bloque de `AGENTS.md` y sus MCP, y deja lo del usuario.
  - Un mensaje final con la forma de recargar OpenCode 2.x.
  - La guía al día.
- **Hechos abiertos:**
  - Cómo se invoca la desinstalación: un script `uninstall:opencode` o `ospec uninstall --target opencode`.
  - Qué orden recarga el plugin en 2.x (`opencode reload` u `opencode service restart`), que se verifica en vivo.
- **Hecho cuando:**
  - Instalar y después desinstalar deja la configuración del usuario como estaba, salvo la copia.
  - `ospec router status --target opencode` informa del bloque.
  - La guía coincide con el árbol instalado.
- **Depende de:** E1.150.

### E1.152 — `opencode-event-parity`

- **Origen:** O-16:
  - el contexto solo se inyecta en `session.created`, nada al reanudar con `-c` o `--session`;
  - el plugin descarta las sesiones hijas (`opencode-plugin.js:256-267`), así que no hay equivalente de `SubagentStop`, ni recibos de revisión, ni proyección CX1;
  - no hay equivalente de `PreCompact`;
  - un workspace federado no llega a los hooks de Node, como sí hace el lanzador de Claude (`scripts/hooks/ospec-hooks-launch.js:820-828`).
- **Alcance:**
  - Contexto al reanudar.
  - Fin de subagente con lo que `subagent-stop` hace en Claude, recibos de revisión incluidos.
  - El equivalente de `PreCompact` con el evento de compactación de OpenCode.
  - El workspace federado enviado al hook de Node.
- **Desde E1.143 (2026-12-16):** una sesión reanudada en un proceso nuevo ya recibe los cambios abiertos en su primer prompt, y la entrada de instrucciones se guarda con la sesión. Lo que queda del contexto al reanudar es la sesión que se reanuda en el mismo proceso, con la lista guardada de antes.
- **Hechos abiertos:**
  - Qué evento de OpenCode equivale al fin de un subagente.
  - Si hace falta reinyectar tras compactar: según la documentación, las entradas de instrucciones sobreviven.
  - Si cabe en un cambio o se parte por evento.
- **Hecho cuando:** en vivo en 2.5.1, una sesión reanudada recibe los cambios abiertos, una revisión lanzada como subagente deja su recibo y una compactación corre el hook de antes de compactar; cada caso tiene su test con eventos simulados.
- **Depende de:** E1.151.

### E1.153 — `opencode-windows-e2e`

- **Origen:** O-17: ningún test de CI arranca la CLI real de OpenCode. Solo hay tests del instalador simulado (`tests/integration/installation-convergence.test.js`) y unitarios.
- **Alcance:**
  - Un job de CI en `ubuntu-latest` y `windows-latest` instala OpenCode 2.x con npm (`@opencode/cli`) y ospec con `setup:opencode` en una configuración aislada.
  - Sin modelo, comprueba que el plugin queda activo y que OpenCode descubre los agentes, comandos y skills de ospec.
  - La columna `opencode` de la matriz queda al día, con lo que solo se verificó en Linux.
- **Hechos abiertos:**
  - Fijar la versión de OpenCode o seguir la última.
  - Si el job corre en cada PR o solo en las que tocan OpenCode, por el tiempo de CI.
- **Hecho cuando:** el job pasa en los dos sistemas y falla si el plugin no carga.
- **Depende de:** E1.152.

### E1.99 — `own-stack-skills`

- **Origen:** E1.78, con la misma decisión del usuario que E1.98.
- **Problema:** stack-angular (99 %), stack-react, stack-springboot, api-design y design-system (95-96 %), stack-python, hexagonal-architecture, stack-kotlin y stack-vite (93-94 %), accessibility (90 %), stack-dotnet (81 %), stack-go (67 %) y stack-java (30 %) conservan el texto de ECC. Las de ECC suman unas 3200 de las cerca de 3600 líneas largas copiadas.
- **Depende de:** E4.11, por orden del usuario del 2026-12-09: abre el bloque E, detrás del D, y va antes de los perfiles de skills de E5.9.
- **Alcance:** versiones propias, como en E1.98. Con E1.99 y E1.101 hechas, `NOTICE` desaparece; `buildClaudeMarketplace` ya construye sin él.
- **Hecho abierto:** el orden y el reparto en cambios, porque son 13 skills.
- **Desde E4.19 (2026-12-10):**
  - `caveman-compress` sale de este ítem, porque E1.135 la retiró.
  - P-14 y P-15 salieron el 2026-12-15 a E1.142, que completa en el texto actual la lista de estilos genéricos de `design-system` y quita de sus ejemplos `generate --palette` y `slop-check`.
- **Medida:** E1.78 comparó con la versión actual de ECC, el mismo método que dejó fuera de `NOTICE` catorce skills con texto de gentle-ai (E1.101). Antes de repartir el trabajo, hay que repetir la medida contra su historial con `scripts/third-party-overlap.js`, que necesita un clon de la obra.
- **Hecho cuando:** ninguna skill conserva partes sustanciales de ECC, y el repositorio no necesita `NOTICE`.

### E1.93 — `reviewers-premium-tier`

- **Problema:** `models.yaml` dejaba `review-trust`, `review-correction`, `review-runtime`, `review-evolution` y `review-efficiency` en el tier `default`, que en Claude es Sonnet; solo `review-change` iba en `premium`. Durante E1.92 la revisión de confianza se lanzó con Sonnet y el usuario la mandó repetir con Opus.
- **Decisión del usuario (2026-11-17):** los revisores corren con Opus como mínimo.
- **Garantía que protege:** la review como última barrera antes de `close` (principio 9).
- **Alcance:** los cinco revisores pasan a `premium` en `models.yaml`. Es la única política de agente a tier, así que vale para todos los hosts con modelo por agente: en Claude es el alias `opus` y en los demás, el modelo que el usuario asigne a `premium` (E4.12), o el de la sesión si no asigna ninguno.
- **Sin suelo en el validador:** `validateSddModelPolicy` sigue aceptando cualquier tier conocido para un revisor (REQ-generator-005 y el ADR-005 de `docs/adr/` quedan como estaban). El usuario dejó la elección al agente: una regla nueva en la tabla no compensa si el tier lo va a calcular el CLI en E1.94.
- **Coste:** cada review gasta más. Es el precio aceptado hasta que E1.94 lo ajuste al riesgo.
- **Hecho cuando:** los agentes revisores generados llevan el modelo del tier `premium` en cada target, y el test de contrato de tiers lo comprueba para los seis revisores, con y sin modelos del usuario.

### E1.94 — `execution-profile-by-risk`

- **Propuesta del usuario (2026-11-17):** que el modelo y el effort se elijan según un criterio, el impacto y la complejidad de lo que se esté haciendo, no con una tabla fija, y que valga para todos los agentes que lanza ospec, no solo para los revisores. Sustituye a `review-tier-by-risk`, que solo elegía el tier del revisor.
- **Problema:** `models.yaml` asigna un tier fijo por agente y no mira el cambio; el effort solo lo lleva Codex, por tier. E1.79 decide cuántas lentes de review se lanzan, pero no con qué tier ni con qué effort; E4.13 solo sugiere un tier para el worker que construye, y los agentes de fase de SDD no entran en ninguno de los dos.
- **Decisión del usuario (2026-11-17), estrategia híbrida:**
  - `models.yaml` queda como suelo: el tier mínimo de cada agente.
  - El CLI calcula en código, por encargo, el tier y el effort a partir del nivel de E1.79, las señales y el tamaño del diff (ficheros y líneas), y solo los sube.
  - El modelo puede subirlos con una razón; bajarlos, nunca. Es el patrón de E1.79.
- **Automático al subir** (criterio del agente, que el usuario delegó): subir no pregunta. Delegar la construcción en un tier más barato que el del hilo principal sigue siendo la oferta de E4.13, hasta que E4.4 lo mida.
- **Alcance:**
  - Cada comando que entrega un encargo devuelve su perfil, con el tier y el effort: `ospec review start` y `ospec review correct` para los revisores, el bloque `delegation` de E4.13 para el worker y el despacho de las fases de SDD.
  - E1.93 deja a los revisores en `premium`, que es el tier más alto: para ellos el cálculo solo decide el effort, y E1.59, el número de lentes.
  - En Claude, el hilo principal lanza el agente con ese modelo y ese effort. En los hosts que fijan el modelo en la definición del agente hace falta un agente por tier, como prevé E4.13 para el worker; un tier sin modelo asignado hereda el de la sesión (E4.12).
  - Las reglas nombran tiers y niveles de effort, nunca modelos (E4.12). Hoy los perfiles de Claude, Codex y OpenCode declaran un campo de effort; el resto no tiene.
- **Tensión con E4.4:** el roadmap pide un experimento antes de cualquier routing adaptativo. Aquí el criterio es determinista y solo sube, así que no cambia una garantía por un ahorro. Bajar de tier sí lo haría, y queda fuera hasta E4.4.
- **Depende de:** E1.79 `risk-level` y E1.93.
- **Hechos abiertos:** la tabla de nivel, señales y tamaño a tier y effort; qué niveles de effort admite cada host y cómo degrada el que no tiene ninguno; si en SDD el perfil lo pide el orquestador al CLI en cada fase.
- **Hecho cuando:** un corpus fija el tier y el effort de cada tipo de encargo en JS y en Go; ningún encargo sale por debajo del suelo de `models.yaml`; en Claude y en un segundo host el agente se lanza con el perfil calculado.
- **Desde E4.19 (2026-12-10):** el hallazgo H-8, la sesión headless de `ospec auto` sin effort, salió a E1.141 el 2026-12-15: `ospec auto start --effort` es la elección del usuario para esa sesión, como `--model`. E1.94 decidirá cómo conviven ese effort y el perfil calculado.
- **Decidido en el gate `open-facts`** (2026-12-17, las recomendadas):
  - Alcance: el perfil lo reciben los revisores (`ospec review start` y `ospec review correct`) y el worker (bloque `delegation`), calculado en JS; las fases de SDD y el cálculo en Go pasan a E1.154, que reutiliza la tabla y el corpus.
  - La tabla vive en `internal/iddsession/catalog.json` (`execution_profile`), junto a `risk_table`, y el perfil se calcula al leer, como el nivel: no se guarda en `state.yaml`.
  - Tamaño grande: más de 10 ficheros (la unión de las rutas del plan y del diff) o más de 400 líneas del diff. El worker se delega antes del diff, así que para él cuentan las rutas del plan.
  - Tier: el suelo de `models.yaml`; con riesgo `high` sube a `premium`, y el worker pasa de `session` a `premium`. Los revisores ya están en `premium` y solo cambia su effort.
  - Effort, en la escala neutra `low` < `medium` < `high` < `xhigh` < `max`: `passive` y `standard` no grande no llevan; `standard` grande lleva `xhigh`; `high` lleva `xhigh`, o `max` si además es grande.
  - El perfil queda fuera de `request_digest` y del digest de la validación, como `request_log`, y una review reanudada devuelve el perfil recalculado.
  - El modelo sube el perfil solo con `ospec record risk`, que ya rechaza bajar el nivel; sin orden ni campo nuevos.
  - Un host que no fija modelo ni effort al lanzar lanza el agente como está definido, sin aviso; nunca se pasa un effort por debajo del de la sesión, y `ospec auto start --effort` sigue siendo el effort de la sesión headless.
  - Un ADR nuevo, el 0016, enmienda la frase del 0014 sobre el modelo del worker.
- **Pendiente del Hecho:** el segundo host que lanza el agente con el perfil llega con los ítems de hosts aparcados.

### E1.154 — `execution-profile-sdd-go`

- **Origen:** E1.94, por decisión del usuario del 2026-12-17: su perfil cubre los revisores y el worker de IDD, calculado en JS.
- **Alcance:**
  - Los agentes de fase de SDD, que despacha `scripts/route-dispatch-run.js` y clasifican en `trivial`, `small`, `normal` o `high-risk`, reciben su perfil con la misma tabla.
  - `internal/iddsession` calcula el perfil en Go, con la tabla `execution_profile` del catálogo y el corpus de `internal/testdata/execution-profile/`.
- **Hechos abiertos:** cómo se traduce la clasificación de SDD al nivel de E1.79; si el orquestador pide el perfil al CLI en cada fase.
- **Hecho cuando:** el corpus da el mismo perfil en JS y en Go, y cada fase de SDD sale con su perfil, nunca por debajo de su tier de `models.yaml`.
- **Depende de:** E1.94. El usuario lo colocó el 2026-12-17 al final del bloque C, detrás de E1.88.

### E1.155 — `cite-plan-path-spelling`

- **Origen:** `risk-profile-fixes` (2026-12-17). `changeSize` ya cuenta una vez las grafías que `citePath` lee como un solo fichero (`./a`, `a/./b`, `a//b` y la barra final), solo al contar y sin cambiar `state.yaml`.
- **Problema:** `citesOutsidePlan` (`scripts/lib/idd-signals.js`) compara la ruta normalizada de la cita con las del plan tal como se guardaron, y al guardarlas `normalizePath` solo cambia `\` por `/` y quita una `./` inicial. Con `--path src//util.js`, `src/./util.js` o `src/util.js/`, `record intent` rechaza con `cite-outside-plan` una cita de `src/util.js`, y `check` y `close` también mientras el diff no toque ese fichero; el `how` pide añadir al plan un fichero que ya está.
- **Alcance:** comparar con las mismas grafías que `changeSize`, sin resolver `..` ni rutas absolutas y sin cambiar las mayúsculas.
- **Hechos abiertos:** si basta con normalizar al comparar o si el plan debe guardar ya la grafía normalizada, sabiendo que los estados guardados conservan la suya.
- **Hecho cuando:** una cita de `src/util.js` con el plan en `src//util.js` pasa `record intent`, `check` y `close`, y una ruta con `..` se sigue comparando tal como está escrita.

### E1.156 — `model-vocabulary-as-data`

- **Origen:** pregunta del usuario del 2026-12-17, tras E1.94: cómo evitar por diseño que el perfil se quede desfasado cuando los hosts sacan modelos con versiones o nombres nuevos, como Opus 6.3 en lugar de Opus 5.5, o tiers de Antigravity con otros nombres.
- **Principio:** ospec conoce papeles, no modelos. Cada agente tiene un tier en `models.yaml`, y el perfil de E1.94 solo calcula tiers y un effort de escala neutra. El modelo lo ponen el host o el usuario (E4.12).
- **Lo que ya aguanta:** en Claude, `premium` es el alias `opus`, que Claude Code resuelve a la última versión de la familia. En los demás hosts, el modelo lo asigna el usuario con `--model <tier>=<modelo>`, y un tier sin modelo hereda el de la sesión.
- **Problema:**
  - Antigravity solo acepta cuatro valores, fijados en el código y en el validador: `pro`, `inherit`, `flash` y `flash_lite` (`ANTIGRAVITY_MODEL_TIERS`, en `scripts/lib/model-resolver.js`). Si el host los renombra, ospec rechaza los nombres nuevos, y el cargador del host puede saltarse los agentes que llevan el nombre viejo.
  - Una familia nueva de Claude por encima de `opus` no entra en ningún tier salvo que el usuario la asigne.
  - Un nombre retirado del mapa del usuario no se detecta hasta que falla el host.
- **Decisión del usuario (2026-12-17), la recomendada:**
  1. El vocabulario de cada host, es decir, los alias de modelo y los niveles de effort que acepta, es un dato que vive en un solo sitio por host, su perfil de host, y no una lista dentro de los validadores. La lista cerrada de Antigravity sale del código.
  2. `ospec doctor` compara el mapa de tiers con los modelos que el host dice tener hoy, en los hosts cuyo CLI los lista (OpenCode, con `opencode models`). Si un nombre ya no existe, avisa y da el arreglo exacto (`--model <tier>=<nuevo>`).
  3. Un nombre desconocido o retirado nunca bloquea: el agente usa el modelo de la sesión y `doctor` avisa. Vale para todos los hosts, Antigravity incluido.
  4. Un ADR nuevo amplía E4.12 con esta estrategia.
- **Alcance, target por target** (el usuario pidió ver el caso de cada target soportado). Esto es lo que hace hoy cada uno según su perfil de host, en `scripts/lib/target-profiles/`:
  - **Claude:** el alias de la familia (`opus`, `sonnet` o `haiku`) en `models.yaml`, y `effort` en el frontmatter. El hilo principal fija el modelo y el effort al lanzar (E1.94). Su caso: una familia nueva, como `fable`, que ya admite el lanzador de agentes, y los niveles de effort de ese lanzador.
  - **Codex:** el effort de cada tier en `models.yaml` (`model_reasoning_effort` y `model_verbosity`) y el modelo del mapa del usuario. Su caso: que el host renombre o retire valores de effort, y si su CLI lista los modelos.
  - **OpenCode:** `provider/model` del mapa del usuario y `variant` por agente. Su caso: modelos y variantes que el proveedor retira. `opencode models` los lista.
  - **Cursor:** el alias del mapa del usuario. Su caso: cómo saber qué nombres siguen vigentes.
  - **VS Code:** el modelo del mapa del usuario, por agente. Su caso: los nombres que acepta su selector de modelos.
  - **GitHub Copilot:** el modelo del mapa del usuario, sin campo de effort. Su caso: los nombres vigentes, y qué hace el perfil cuando el host no admite effort.
  - **Antigravity:** los cuatro alias fijos del validador, porque su cargador se salta los agentes con un identificador de modelo concreto. Su caso: tiers renombrados.
- **Fuera:**
  - Elegir el modelo más alto por el número de versión o por el nombre, porque cada proveedor nombra a su manera.
  - Resolver el modelo al lanzar el agente en vez de al instalarlo. Claude ya lo hace con el perfil de E1.94; para los demás, espera a que el host lo permita.
- **Hechos abiertos:**
  - Qué targets listan sus modelos desde su CLI, y cómo comprueba `doctor` los que no los listan. En Cursor, Codex y Copilot, sin suscripción, se contrasta con su documentación y con CI, no en vivo.
  - Qué hace el generador de Antigravity con un valor que no conoce, sabiendo que su cargador se salta los agentes con identificadores de modelo concretos.
  - Si el vocabulario de effort de cada host entra en el mismo dato.
- **Hecho cuando:**
  - Cada target soportado tiene su caso resuelto y documentado en `docs/target-capabilities.md`: dónde vive su vocabulario, cómo lo comprueba `doctor` (o por qué no puede) y qué pasa con un nombre desconocido.
  - Ningún validador lleva una lista cerrada con los nombres de modelo de un host.
  - Un nombre nuevo de Antigravity se asigna sin cambiar código.
  - `ospec doctor` avisa, con el arreglo, de un modelo del mapa que el host ya no lista.
  - Un nombre desconocido deja el agente en el modelo de la sesión y nunca lo bloquea.
- **Decidido en el gate `open-facts`** (2026-12-17, las recomendadas):
  - El dato vive en `scripts/lib/model-vocabulary.js`, una entrada por host, con `KNOWN_TIERS` y `SESSION_TIER`, y viaja en el runtime, porque `ospec doctor` y `ospec auto` lo leen. El effort entra en el mismo dato y `ospec auto` sigue rechazando un `--effort` que el host no lista.
  - Solo OpenCode lista sus modelos desde su CLI: `opencode models` da un `provider/model` por línea, sin variantes (verificado en vivo en 2.5.1). `agy models` lista IDs concretos y nunca los alias del frontmatter (verificado en vivo en agy 1.5.32), así que `doctor` compara Antigravity con sus alias conocidos. Codex tiene `codex debug models`, que imprime el catálogo en JSON, pero es de depuración y sin verificar en vivo, así que no se usa; GitHub Copilot solo tiene `/model` en la sesión, y la documentación de Cursor no se pudo verificar. En esos hosts, y en Claude y VS Code, la comprobación es `info`.
  - `doctor` compara OpenCode exacto, con la parte anterior a `#`, y Antigravity en minúsculas; avisa por cada nombre que falta con `npm run setup:<target> -- --model <tier>=<nuevo>`, y da `info` cuando la CLI no está, falla, se agota en 30 s o es un shim `.cmd` en Windows. `opencode models` cuenta como orden de solo lectura para REQ-idd-019.
  - El generador de Antigravity escribe un valor con forma de alias, también uno nuevo, y omite `model:` si no la tiene. Ningún valor se rechaza ya al instalar ni invalida el fichero del usuario: queda la regla de una línea de 1 a 200 caracteres.
  - El instalador de OpenCode consulta `opencode models` con la misma función que `doctor`: omite, con aviso, el modelo que no lista, y si no puede listar escribe el nombre tal cual.
- **Depende de:** E1.94 y E4.12. El usuario lo colocó delante de E1.80.

### E1.157 — `auto-turn-idle-cap`

- **Origen:** pregunta del usuario del 2026-12-18, al revisar la noche en que se hizo E1.82: si el tope de 60 minutos por turno de `ospec auto` es contraproducente.
- **Problema:** el tope mide cuánto dura un turno, no si está atascado. Es `TURN_TIMEOUT_MS`, fijo en `scripts/lib/auto-hosts.js` y en cada `scripts/lib/auto-host-*.js`. En la ejecución `auto-20261218-003511` de E1.82 cortó dos turnos seguidos que trabajaban:
  - El turno 2 hizo 361 llamadas, 355 de ellas en subagentes (el worker con esfuerzo `max` y el revisor). Se cortó con la revisión de confianza lanzada y sin resultado.
  - El turno 3 hizo 312 llamadas y dos revisiones, y se cortó durante la tercera.
  - Las dos revisiones cortadas se perdieron y se repitieron. Como un turno cortado cuenta como error del host, el segundo corte paró la ejecución en `failed` con `host-error` (REQ-idd-031, `scripts/lib/auto-conductor.js:432`), y solo siguió porque se reanudó a mano.
  - El ítem tardó 2 h 46 min y costó $63,09; esa misma noche E1.81 costó $13,49 y su seguimiento, $8,07.
  - La medida de E1.131 (31 turnos, máximo de 36,1 minutos) es anterior a E1.94, que lanza el worker con esfuerzo `max` en los cambios de riesgo `high`.
- **Garantía que protege:** la parada explícita de E1.108 y E1.131: una ejecución desatendida para con su motivo, pero solo cuando no avanza.
- **Decisión del usuario (2026-12-18), la recomendada:**
  1. Un turno se corta por inactividad, cuando su transcripción lleva N minutos sin crecer.
  2. Queda un tope duro alto como último recurso, para un turno que escribe sin parar.
  3. Un turno cortado que cambió el estado del cambio o el árbol no cuenta como error del host, así que dos cortes con avance no paran la ejecución. Uno sin avance sigue contando.
- **Alcance:** `headlessTurn` y los adaptadores de los 7 hosts de `ospec auto`, REQ-idd-031 y su escenario del turno cortado. El mensaje al reanudar sigue diciendo que el turno se cortó.
- **Hechos abiertos:**
  - El valor de N y el del tope duro. N tiene que superar la orden más larga que no escribe nada, como `node scripts/check.js` entero. El tope duro tiene que superar un turno largo con el worker y las revisiones.
  - En qué hosts llega a la transcripción la actividad de los subagentes mientras trabajan (en Claude sí: el turno 2 tiene 355 llamadas de subagentes), y qué tope tiene un host que no la escribe.
  - Si N y el tope duro se pueden cambiar en `ospec auto start`.
- **Hecho cuando:**
  - Con un host simulado, un turno que sigue escribiendo pasa de 60 minutos sin cortarse, y uno que deja de escribir N minutos se corta como `timed_out`.
  - Un turno cortado que avanzó el cambio o el árbol no cuenta para los dos errores seguidos, y uno sin avance sí.
  - Una ejecución sin cortes se comporta como hoy.
- **Depende de:** E1.131. El usuario lo colocó detrás de E1.82 y delante de la superficie de edición de E4.13.
- **Decidido en el gate `open-facts`** (2026-12-18, las recomendadas, respondidas por el usuario en el diálogo de `ospec-workflow-mod` con la fuente `user-dialog`):
  - N = 15 minutos sin que crezca la transcripción y tope duro = 240 minutos. `node scripts/check.js` entero tarda 107 s en la máquina de desarrollo, el mayor silencio en 60 transcripciones de `.ospec/auto` fue de 116 s y E1.82 entero duró 2 h 46 min.
  - Solo Claude Code corta por inactividad por defecto: su stream-json escribe un latido `tool_progress` cada 30 s con un Agent o un Bash en curso. Cursor, OpenCode, Codex, GitHub Copilot y Antigravity quedan con el tope duro, y `--turn-idle-minutes` activa la inactividad en cualquiera.
  - `ospec auto start --turn-idle-minutes <n> --turn-max-minutes <n>`: enteros desde 1, la inactividad menor que el tope si se pasan los dos, guardados en `run.json` y conservados por `resume`.
  - El avance es la huella de la parada por falta de avance (`state.yaml` del cambio, `git status` y `git diff HEAD`). Un corte con avance pone a 0 los contadores y lo dice en una línea; el mensaje a la sesión no cambia.
- **Seguimiento** (`auto-turn-cut-escalation`, de una revisión independiente): un corte o un `ospec auto stop` manda SIGTERM, SIGKILL a los 5 s si el proceso no cierra, y 2 s después el turno acaba sin su `close` (un descendiente que retiene los pipes). Las lecturas de git de la huella llevan 64 MiB, y una que falla o desborda no prueba avance. Matar el grupo o el árbol de procesos queda fuera, porque cambia cómo llega Ctrl-C al hijo.

### E1.158 — `gate-dialog-options`

- **Origen:** queja del usuario del 2026-12-18 con el diálogo de E1.82: antes las preguntas llegaban con opciones, una recomendada y su porqué; con el mod solo veía Sí, No y «Answer in the chat», y siempre un texto en inglés delante de la pregunta.
- **Problema:**
  - Las opciones no existían en el estado: el agente solo podía dejar una recomendación por pregunta con `ospec record recommendation`, en un paso aparte, y el diálogo ofrecía esa recomendación o Sí y No.
  - El diálogo ponía delante de cada pregunta la frase fija de `GATE_QUESTIONS`, que está en inglés.
  - Un «Sí» a una pregunta abierta se registraba como respuesta aunque no eligiera nada.
- **Garantía que protege:** solo la respuesta explícita del usuario resuelve un gate (REQ-idd-008), y el chat, el diálogo y `ospec auto` le preguntan lo mismo.
- **Decidido en el gate `open-facts`** (2026-12-18, las recomendadas, respondidas por el usuario en el diálogo con la fuente `user-dialog`):
  1. El agente da las opciones al abrir el gate: `--option` en `record intent` para cada pregunta abierta y en `record gate --gate user-decision --open` para la suya. Así el diálogo nunca sale incompleto, y el chat, el diálogo y `ospec auto` leen lo mismo.
  2. De 2 a 4 opciones por pregunta, la recomendada primero y marcada, con el porqué como descripción de cada una. No hay «Answer in the chat»: «Other» y cerrar el diálogo ya llevan al chat.
  3. Cada pregunta guarda sus opciones. La respuesta guarda la opción elegida con su porqué, `<pregunta> → <etiqueta>: <porqué>`, o el texto libre del usuario, para que `change.md` y `ospec auto` conserven qué se decidió y por qué.
  4. En las preguntas, el diálogo muestra solo lo que escribe el agente, en el idioma del usuario, con la etiqueta `ospec 2/7`. En las aprobaciones muestra lo que se aprueba, sin la frase en inglés, con los botones en el idioma de la sesión (el `language` de los ajustes de Claude Code).
  5. Sin opciones, la pregunta va al chat y el agente recibe el aviso de darlas. Con opciones, solo la resuelve una de ellas o el texto libre del usuario, nunca un sí o un no que no estén entre ellas (`bare-yes-no`).
- **Alcance:** el CLI (`record intent`, `record gate`, `next`, la respuesta delegada y `validateState`), el diálogo del mod, la skill `idd`, que pide las mismas opciones en el chat en todos los hosts, y `ospec auto`, que responde con la opción recomendada y su porqué. `ospec record recommendation` desaparece; la respuesta delegada sigue guardando `recommendations` para que la versión anterior del CLI lea el estado (ADR 0009).
- **Hecho cuando:** con el mod cargado, cada pregunta de `open-facts` o `user-decision` sale en el diálogo con sus opciones, la recomendada primero y su porqué, sin preámbulo en inglés; un sí que no es una de sus opciones no la resuelve; la skill presenta las mismas opciones en el chat en todos los hosts, y `ospec auto` responde con la opción recomendada y su porqué.
- **Tras la revisión independiente** (2026-12-18, decisiones del usuario):
  - Cada gate de aprobación muestra en el diálogo su pregunta y dos botones que dicen lo que aprueba cada uno, en el idioma de la sesión desde una tabla del mod (español o inglés, inglés por defecto): en `contract-removal`, «No es contrato: sigue como refactor» y «Es contrato: subo el tipo». Solo el que aprueba resuelve el gate; el otro lo deja para el chat y el modelo recibe la respuesta.
  - `shown` lleva las opciones como sexto elemento solo cuando el gate las tiene, así que un mod y un CLI de versiones distintas siguen de acuerdo en un gate sin opciones.
  - El rechazo `bare-yes-no` nombra cada pregunta respondida con un sí o un no sueltos, y el mod pasa al modelo las respuestas del diálogo para que repregunte en el chat solo esas.
  - Un bloqueo de `ospec auto` en una pregunta con opciones las guarda, y `ospec auto status` las muestra debajo de la pregunta, la recomendada primero.
  - `ospec record recommendation` se retira en una versión minor con nota en el changelog; una ejecución automática con un `open-facts` abierto por v2.214.0 sin opciones se para una vez y lo responde el usuario (E1.159 lo corrige).
- **Sin verificar en vivo:** el diálogo pintado en una sesión interactiva (la descripción de cada opción y la marca de la recomendada), probado con `claude plugin test` en 2.1.346.

### E1.159 — `gate-options-followups`

- **Origen:** la revisión independiente de E1.158 (2026-12-18) dejó cuatro hallazgos menores, y el usuario pidió corregirlos todos, también el que había aceptado.
- **Decidido en los gates** (2026-12-18, las recomendadas):
  1. `bare-yes-no` rechaza las respuestas hechas solo de palabras que dicen sí o no, sin mayúsculas, tildes ni puntuación: además de las de E1.158, «claro», «dale», «venga», «adelante», «perfecto», «correcto», «okey», «sure», «yep», «yeah», «nope» y «de acuerdo», y frases como «sí, claro» o «vale, adelante». «Sí, como recomiendas.» sigue valiendo.
  2. Para un `open-facts` sin opciones, `next` da la orden literal que se las da, en todo tipo de cambio: una feature repite `record intent` con sus categorías como se registraron y un `--option` por pregunta, por su categoría; un bug, un refactor o un docs repite tipo, resumen y aceptación con un `--option` por pregunta, por su número.
  3. `ospec auto` da a la sesión un turno, con el `how` de `next`, para dar opciones a un `open-facts` que no las tiene, como el que abrió v2.214.0, y luego lo responde con la primera de cada pregunta; solo se para si siguen faltando. `user-decision` sigue parando para el usuario (ADR 0013).
  4. El diálogo del mod pregunta, tras una llamada a `ospec`, por el gate que `next` pone primero en el cambio que la llamada nombra con `--change` o, si no nombra ninguno, en el que acaba de abrir un gate, una vez mientras sigue abierto y muestra lo mismo: también el que estaba abierto al empezar la sesión y el que se abrió detrás de otro. Uno que recibe sus opciones después muestra otra cosa y se pregunta. Un cambio aparcado con un gate abierto no abre su diálogo mientras se trabaja en otro (2026-12-19, en el diálogo).
  5. Se entrega en una sola PR por encima del presupuesto de 400 líneas (2026-12-19, en el diálogo).
- **Hecho cuando:** `record gate --resolve` rechaza también esas respuestas; `next` da una orden que, con sus huecos rellenos, se ejecuta tal cual; `ospec auto` ya no se para ante un `open-facts` sin opciones si la sesión las da; y `docs/target-capabilities.md` recoge lo que mostró la prueba en vivo del diálogo.

### E1.160 — `cli-owned-shell-guard`

- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.1.
- **Problema:** el guard de `scripts/hooks/pre-tool-use.js` solo protege `idd/<id>/state.yaml`, `idd/archive/**`, `.ospec/review-receipts/**` y `.ospec/turns` de las herramientas cuyo nombre dice que escriben, y deja las órdenes de shell a `ospec close`. Pero `close` solo revalida el estado de un cambio abierto: para el archivo, los recibos y la cuenta de turnos el guard es el único control (spec de hooks, REQ-hooks-027 y REQ-hooks-030).
- **Garantía que protege:** solo el CLI escribe sus ficheros (REQ-idd-003, ADR 0002).
- **Alcance:** el guard de Bash reconoce las órdenes que escriben, mueven o borran esas rutas (redirecciones, `rm`, `mv`, `cp`, `sed -i`, `tee` y sus equivalentes en PowerShell) y las deniega, en el hook de Node y en el binario de Go; leerlas sigue libre.
- **Targets:** los 7, en el guard común.
- **Hecho cuando:** `rm -r idd/archive/x`, `echo > .ospec/turns` o `mv .ospec/review-receipts/a b` se deniegan con el motivo del CLI, `cat idd/archive/x/change.md` pasa, y los casos compartidos dan lo mismo en Node y en Go.
- **Hecho:** `shellWritesCliOwned` (`scripts/hooks/lib/shell-file-access.js`) y `shellWritesCLIOwned` (`internal/hooks/shellfileaccess.go`), conectados desde `writesCliOwnedFile`/`writesCLIOwnedFile` en `PreToolUse`, deniegan con el motivo del CLI las redirecciones de salida y las órdenes POSIX, `cmd` y PowerShell (`rm`/`rmdir`/`rd`/`unlink`/`del`/`erase`, `mv`/`move`/`ren`/`rename`, `cp`/`copy`/`install`/`ln` solo en destino, `sed -i`/`--in-place`, `tee`/`Tee-Object`, `touch`, `truncate`, `dd of=`, `git rm`/`mv`, `find -delete`/`-exec` y `Remove-Item`/`ri`, `Move-Item`/`mi`, `Copy-Item`/`ci`, `Rename-Item`/`rni`, `Set-Content`/`sc`, `Add-Content`/`ac`, `Out-File`, `Clear-Content`/`clc`, `New-Item`/`ni`) sobre rutas del CLI o borrados/movimientos de directorios ancestro (`idd`, `idd/<id>`, `idd/archive`, `.ospec`, `.ospec/review-receipts`), siguiendo `cd`/`Push-Location`/`Set-Location`/`Pop-Location`, `env -C`/`sudo -D`/`git -C`, `tool_input.cwd`/`Cwd`, shells anidados (`sh -c`, `bash -lc`, `pwsh -c`, `cmd /c`) y sustituciones `$(...)` hasta profundidad 2, con las lecturas libres y el corpus compartido `internal/testdata/cli-owned-shell/cases.json` pasando igual en Node y Go (REQ-hooks-029).

<a id="auto-claude-guard-check"></a>

### E1.161 — `auto-claude-guard-check`

- **Hecho el 2026-12-22.** E1.173 ya cubría fallos del lanzador, pero faltaba comprobar la activación del plugin antes de enviar el turno. El adaptador de Claude usa `requireHost` en `start` y `resume`. Cada instalación aplicable debe denegar una llamada crítica simulada y registrar su petición. `doctor` y el lanzador de SessionStart comparten el aviso de ajustes. Pruebas locales con configuración temporal y turnos simulados, sin inferencia de Claude. La observación de una sesión real queda en E1.183.
- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.2.
- **Problema original.** El adaptador de Claude carecía de `guardRefusal` y permitía una ejecución con `--permission-mode auto` y el plugin desactivado.
- **Garantía que protege:** una ejecución automática no corre sin el guard que la limita (E1.111).
- **Alcance:** `guardRefusal` para el host de Claude: el plugin de ospec activo en los ajustes que Claude Code va a leer, y los hooks presentes; si falta, la ejecución no arranca y dice cómo activarlo.
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 y 5.4): la comprobación cubre también `ospec auto resume`, y se comparte con `ospec doctor` y con SessionStart para avisar de unos ajustes que apagan ospec: `enabledPlugins` en `false`, `disableAllHooks` o un `env` con `DISABLE_AGENT_SHIELD` en cualquier `.claude/settings*.json`, también en `settings.local.json`, que no aparece en el diff. Codex y Copilot tampoco definen `guardRefusal` (`scripts/lib/auto-host-codex.js:77`, `scripts/lib/auto-host-copilot.js:71`): entra con sus tramos de E1.111.
- **Hecho cuando:** con el plugin desactivado, `ospec auto start` con Claude se niega a arrancar con su motivo; con el plugin activo arranca como hoy.

### E1.162 — `check-surface-gate`

- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.3.
- **Problema:** un cambio puede tocar los hooks, `.claude/settings*.json`, `scripts/check.js`, `.github/workflows/` o los tests sin que nada lo señale; solo cambiar `checks:` abre `checks-changed`.
- **Garantía que protege:** la evidencia de `ospec check` sale de una superficie que el cambio no ha rebajado sin que el usuario lo vea.
- **Alcance:** un gate como `checks-changed` cuando el diff toca esa superficie, con la lista de rutas configurable en `idd/config.yaml` y una por defecto. No escribe reglas `deny`: eso es E1.164.
- **Hechos abiertos:** si un cambio que solo añade tests abre el gate; cómo se declara la superficie de un proyecto sin `checks:`.
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.5): nada ve un test existente que se borra o se debilita, porque `addedTests` solo cuenta líneas añadidas (`scripts/lib/idd-signals.js:599-611`). El gate se abre cuando el diff borra un test, quita líneas de aserción o añade `skip` u `only`, y no cuando solo añade tests, lo que responde su primer hecho abierto.
- **Hecho cuando:** un cambio que edita un hook o un workflow no cierra sin la respuesta del usuario, y uno que no toca la superficie no ve el gate.
- **Depende de:** E1.154. Al final del bloque C, por decisión del usuario del 2026-12-19.

### E1.163 — `auto-sandbox`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Comunicar a E1.197 las operaciones incompatibles que se hayan comprobado en el aislamiento del host, con el alcance de la sonda.
- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.2.
- **Problema:** `ospec auto` con Claude solo tiene el clasificador del modo `auto`; ningún sandbox acota lo que un turno puede tocar fuera del proyecto. Solo Codex trabaja en `workspace-write`.
- **Alcance:** lanzar cada turno en el sandbox del host donde exista, con el proyecto y el CLI de ospec dentro; donde no exista, `ospec auto status` lo dice. Antigravity sigue avisando de que su sandbox de terminal bloquea el CLI.
- **Hechos abiertos:** qué sandbox de Claude Code se usa y cómo deja pasar el CLI y los checks del proyecto; qué hacer en una sesión en la nube (`CLAUDE_CODE_REMOTE`).
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2): dentro del sandbox, el ciclo IDD escribe solo en el proyecto y en el directorio temporal. Fallan `ospec router install`, guardar `models` y `profiles`, que escriben en el directorio del usuario, y `ospec auto`, que lanza el CLI del host: deben decir por qué. `ospec doctor` reconoce el sandbox de Claude Code y avisa si faltan `bubblewrap` o `socat` en Linux, como ya hace con el sandbox de terminal de Antigravity. El sandbox es además lo que para las escrituras que el guard no ve: un intérprete (`node -e`, `python -c`) o `git checkout <rev> -- idd/archive`. Hechos abiertos nuevos: si el directorio temporal del sandbox es el que usa el CLI; si la contraprueba funciona en un worktree enlazado; si el sandbox deja escribir `.git/config`, que decide si E1.179 va por delante; y si `ospec auto` declara su confianza en `autoMode`.
- **Hecho cuando:** una ejecución con Claude que intenta escribir fuera del proyecto falla en el sandbox, y una ejecución normal cierra igual que hoy.
- **Depende de:** E1.162.

### E1.164 — `settings-deny-backstop`

- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.3 y 4.4.
- **Problema:** si el hook de PreToolUse falla con `bypassPermissions`, la llamada pasa con un aviso, y si el plugin no carga no hay guard. ospec no escribe reglas `deny`, aunque el router de equipo ya escribe en el `.claude/settings.json` del proyecto.
- **Alcance:** ospec propone, y escribe con la aprobación del usuario, reglas `deny` en los ajustes del host para los ficheros del CLI y la superficie de E1.162, como respaldo que no depende del hook.
- **Hechos abiertos:** en qué hosts hay reglas equivalentes; si van en los ajustes del proyecto o en los del usuario.
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2): las reglas de respaldo cubren también lo que hoy vive solo en el hook y queda sin control cuando no carga: el force push, `git reset --hard`, la lectura de `.env`, que en `bypassPermissions` pasa de `ask` a `allow`, y fijar `OSPEC_GATE_DIALOG`. Hecho abierto nuevo: según la documentación del host, las reglas del repositorio se aplican en una sesión en la nube de un solo repositorio y no en un hilo de un Project, donde el respaldo es E1.183.
- **Hecho cuando:** con el hook roto, una escritura en `idd/archive/` se deniega por la regla, y quitar la regla es un cambio visible en el diff.
- **Depende de:** E1.163.

### E1.165 — `smoke-check-proposal`

- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.6.
- **Problema:** ningún paso arranca la aplicación del proyecto antes de cerrar: `checks-pass` solo corre los `checks:` declarados, que suelen ser tests.
- **Alcance:** cuando el proyecto tiene una forma de arrancar (un script `start` o `dev`, un `Dockerfile`, un binario), ospec propone un check que la arranca y comprueba que responde, y lo escribe en `checks:` con la aprobación del usuario, como hace E1.21 con los demás.
- **Hecho cuando:** en un proyecto web del banco, la propuesta arranca la app y falla si no responde; sin forma de arrancar no propone nada.
- **Depende de:** E1.164. Cierra el bloque C.

### E1.166 — `idd-flow-small-fixes`

- **Origen:** las fricciones del flujo del 2026-12-18 y los pendientes de E1.159 ([análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 5). Van juntas porque cada una es pequeña, como en `idd-friction-fixes`.
- **Alcance:**
  1. Un `record intent` rechazado retira la carpeta que creó si queda vacía al liberar el bloqueo.
  2. El diálogo del mod pregunta una vez por sesión, como dice, y no una vez por carga del mod.
  3. El mod recibe la decisión en `status` y la comprueba con `next` antes de firmar. Con un CLI anterior consulta `next` también al principio.
  4. El guard de Bash no bloquea una orden que solo cita el texto `--source user-dialog`, como un mensaje de commit, un `grep` o un script que escribe documentación, y sigue bloqueando la que lo usa.
  5. `user-decision` acepta las opciones con o sin el prefijo `1=` y lo quita antes de validar y guardar cada etiqueta.
- **Hecho cuando:** cada punto tiene su test, y la carpeta vacía del 2026-12-11 desaparece.
- **Depende de:** E1.161.

### E1.167 — `open-facts-free-questions`

- **Origen:** fricción del 2026-12-18 ([análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 5).
- **Resultado del 2026-12-22.** Una feature admite varias preguntas distintas por categoría y preguntas de alcance sin prefijo o con `scope:`. El alcance es opcional y conserva las exigencias de cobertura y riesgo.
- **Opciones.** Una pregunta mantiene la clave de su categoría. Si hay varias, el CLI las numera dentro de ella (`inputs.1`, `inputs.2`). La prueba de REQ-idd-018 en `scripts/ospec.output.test.js` comprueba las tres respuestas delegadas en el documento del cambio.
- **Hecho cuando:** una feature abre `open-facts` con dos preguntas de una categoría y una de alcance, y las tres se responden y se registran en `change.md`.
- **Orden.** Adelantado tras E1.209 por petición del usuario.

### E1.168 — `explorer-full-brief`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** La v2.219.5 ya conserva las peticiones dependientes del contexto en la sesión principal (ADR 0020). Probar por separado las URL y acotar el trabajo a lo que siga sin cubrir.
- **Origen:** fricción del 2026-12-18, ya vista el 2026-12-10 ([análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 5).
- **Resultado del 2026-12-22.** Según el [ADR 0020](../architecture/decisions/0020-exploracion-con-contexto-previo.md), `next` conserva el bloque y explica en `delegation.how` cuándo omitir el explorador. La sesión principal lee tanto «convierte estos puntos» como «aplica las reglas de esta página». «Añade este enlace al pie» se delega tal cual.
- **Pruebas.** REQ-idd-034 comprueba por separado la conversación y las URL en `scripts/lib/idd-next.test.js`, la paridad entre texto y JSON en `scripts/ospec.output.test.js` y la guía de los siete destinos en `scripts/configure/idd-protocol.test.js`.
- **Depende de:** E1.167.

### E1.169 — `plan-split-before-build`

- **Origen:** fricción del 2026-12-18 ([análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 5).
- **Problema:** E1.158 (3 unidades, 20 ficheros, `public-contract` y `persistent-data`) salió en unas 1600 líneas, cuatro veces el presupuesto de revisión de 400; el worker tardó 42 minutos y la primera batería completa llegó al minuto 39.
- **Resultado del 2026-12-22.** En interactivo, `next` estima [25 líneas por ruta distinta](../tdd-y-revision.md#antes-de-construir-en-idd). Si supera el presupuesto, propone antes de editar o delegar una cadena de cambios con unidades y rutas. El aviso no bloquea y se omite en `ospec auto`.
- **Pruebas.** `scripts/lib/idd-next.test.js` y `scripts/ospec.output.test.js` cubren el límite de 16 rutas, el plan de E1.158 (500 líneas estimadas, tres grupos de 7, 7 y 6), la salida en texto y JSON, la primera edición y el modo automático.
- **Depende de:** E1.168.

### E1.170 — `session-picks-agent-profile`

- **Origen:** petición del usuario del 2026-12-19: que la sesión principal decida el modelo y el effort de cada agente, en todos los targets, con `xhigh` como máximo y nunca `max`.
- **Problema:** el perfil de E1.94 fijaba el effort solo por el riesgo y el tamaño, y un cambio de riesgo `high` y grande lanzaba el worker y los revisores con `max`. El tamaño es lo único que el CLI ve de la tarea.
- **Alcance:** el perfil da el tier mínimo y el tope `xhigh`; la skill dice que la sesión elige dentro de esos límites según la tarea y por qué; la matriz de capacidades dice qué fija cada target al lanzar ([ADR 0018](../architecture/decisions/0018-la-sesion-elige-modelo-y-esfuerzo-dentro-de-limites.md)).
- **Hecho cuando:** ningún perfil da `max`, la skill y la documentación dicen que la sesión elige modelo y effort según la tarea, y el corpus de `execution-profile` y `check.js` pasan.

### E1.171 — `agent-profiles-tui`

- **Origen:** respuesta del usuario a los hechos abiertos de E1.170, el 2026-12-19.
- **Problema:** el usuario no puede fijar el modelo y el effort de cada agente: hoy solo asigna un modelo a cada tier por host (E4.12), y el effort lo elige la sesión (E1.170).
- **Alcance:** perfiles de configuración que se guardan desde la TUI, con el modelo y el effort de cada agente; «inferido», la elección de la sesión, es la opción por defecto y escala el modelo o el effort cuando la tarea lo pide, sin fricciones ni efectos contrarios; vale para Claude, Antigravity, VS Code, GitHub Copilot, OpenCode, Cursor y Codex, cada uno con lo que su host fija al lanzar.
- **Hechos abiertos:** su propio `open-facts`: dónde se guardan los perfiles, cómo se elige el activo, cómo convive con el mapa de modelos de E4.12 y con el tope `xhigh`, y qué hace un host que no fija el modelo ni el effort al lanzar.
- **Hecho cuando:** un perfil guardado desde la TUI lanza cada agente con su modelo y su effort donde el host los fija, y sin perfil la sesión elige como en E1.170.
- **Hecho:** `~/.config/ospec/profiles.yaml` (`scripts/lib/user-profiles.js`) guarda perfiles nombrados en `kebab-case` (1–32) con suelos de `model` y `effort` (`low`, `medium`, `high`, `xhigh`, nunca `max`) para `explorer`, `worker` y `reviewers`, dejando `inferido` como valor por defecto reservado y `models.yaml` intacto ([ADR 0019](../architecture/decisions/0019-perfiles-de-agentes-guardados.md), que enmienda el 0018). `ospec next` y `ospec review` devuelven `saved_profile`, `model` y `effort_floor` junto a `tier` y `effort_cap: xhigh` (fuera de `request_digest`); la TUI (`internal/installer/`) y `--profile <nombre>` en los siete instaladores gestionan los perfiles; el generador escribe modelo y `agentEffortField` (`effort` en Claude, `model_reasoning_effort` en Codex, `variant` en OpenCode) y `ospec doctor` informa del perfil activo y avisa de modelos no listados o hosts sin campo de effort.
- **Depende de:** E1.170.

### E1.172 — `inferred-subagent-model-enforcement`

- **Origen:** hallazgo verificado en vivo el 2026-12-19 durante E1.160 (`cli-owned-shell-guard`) y petición explícita del usuario.
- **Problema:** en Antigravity, los agentes generados con `model: pro` en su frontmatter (como `review-trust.agent.md` y `review-correction.agent.md`, vía `models.yaml` → `tiers.premium.antigravity: pro`) pisan el parámetro `Model` pasado en `invoke_subagent` y se ejecutan en Gemini Helium aunque la sesión principal haya pedido `Gemini Neon (XHigh)` (`idd-worker`, sin campo `model:`, sí corrió en `gemini-4-neon-xhigh`). Además, falta auditar en vivo Claude Code y el resto de los 7 targets para confirmar si un `model:` o `effort` estático en la definición del agente anula lo que la sesión elige al lanzar, y falta explicitar los múltiples factores de selección alineados con la filosofía del harness (riesgo, frontera de seguridad/contrato, complejidad algorítmica, paridad multi-lenguaje, tipo de tarea y alcance) para que el modo inferido no caiga en un `inherit` ciego ni en alias estáticos desfasados.
- **Garantía que protege:** en el modo «inferido» por defecto (ADR 0018 y ADR 0019), la sesión principal infiere modelo y effort del subagente según múltiples factores y el subagente corre efectivamente con el modelo y effort indicados en todos los targets que lo permiten (y degrada de forma explícita y documentada donde el host no lo soporta).
- **Alcance:** auditar la precedencia entre definición estática del agente y parámetros de lanzamiento en los 7 targets (Antigravity, Claude Code, Codex, OpenCode, Cursor, VS Code y GitHub Copilot); ajustar el generador/`models.yaml` en modo `inferido` para que ningún campo estático pise la elección de la sesión principal (sin perder el suelo mínimo `tier` ni los perfiles guardados de E1.171); documentar en `skills/idd/references/delegation.md` los factores de decisión alineados con la filosofía del harness; y fijar los resultados verificados en `docs/target-capabilities.md`.
- **Hecho cuando:** en Antigravity, Claude Code y los demás hosts que aceptan modelo/effort al lanzar, lanzar `review-trust`, `review-correction`, `idd-worker` e `idd-explorer` en modo `inferido` ejecuta exactamente el modelo y effort elegidos por la sesión principal (verificado en transcripción en los hosts con acceso en vivo), la delegación define el criterio multifactorial, y `docs/target-capabilities.md` y los tests de generador/validador reflejan la matriz real de los 7 targets.
- **Hecho:** `models.yaml` pasa `tiers.premium.antigravity` a `inherit` (liberando a los seis `review-*` y las fases SDD premium del `model: pro` estático que pisaba `invoke_subagent.Model` en Antigravity, conservando `cheap: flash` y bajando 11 B el baseline de cada revisor en Antigravity). Verificado en vivo en Antigravity `agy 1.6.1` (`review-trust` sin `model:` ejecutó `gemini-4-neon-xhigh` incluso desde sesión padre `gemini-helium-low`; `idd-explorer` ejecutó `gemini-helium-high` e `idd-worker` `gemini-4-neon-high`) y en Claude Code `2.1.346` (`Agent(model, effort)` prevalece sobre `model: opus`/`effort: high` en frontmatter: `claude-haiku-5-5`, 0 llamadas a `opus`). `scripts/lib/model-vocabulary.js` declara `agentEffortField: "reasoning-effort"` para `github-copilot` (verificado en `copilot help agents` 1.0.125, emitido por `github-copilot.js` y limpiado por `target-transform.js`) y `staticOverridesLaunch: true` para `antigravity` y `codex`; `reportModels` y `ospec doctor` (`subject: precedence`) avisan de que `--model` o `--profile` en esos dos hosts fijan techo además de suelo. `skills/idd/references/delegation.md` incorpora la matriz multifactorial del modo inferido dentro de ADR 0018 (suelo `tier`, tope `xhigh`, nunca `max`) prohibiendo `inherit` ciego o alias genéricos, y `docs/target-capabilities.md`, `docs/model-routing.md`, `handbook/agentes/modelos.md` y los specs reflejan la matriz real de los 7 targets.
- **Marketplace de Codex** (`idd-external-block`). La sesión elige y anuncia modelo y esfuerzo para los ocho roles. El lanzador exige ambos y coteja los mínimos del perfil. Un bloqueo externo distingue si el rol arrancó, falló o agotó el plazo. La sesión registra la espera con `user-decision` o `auto alert` y mantiene pendiente la revisión.
- **Depende de:** E1.171.

### Bloque F: setup sin supervisión (E1.173 a E1.195)

Estos ítems salen de la [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md) frente a «Rethinking Claude Code best practices». El artículo sostiene que cada paso que la persona deja de vigilar tiene que quedar en manos del modelo, del harness o del entorno. ospec ya pone sus garantías en el CLI y en los hooks; el bloque cierra los sitios donde esa garantía falla abierta, depende solo de un hook o solo del texto.

| Lo que la persona deja de mirar | Quién lo asume | Ítems |
| --- | --- | --- |
| Aprobar cada orden | Un guard que no falla abierto y que dice cuándo falta | E1.173, E1.177 a E1.179, E1.182 y E1.183 |
| Decir que no a lo que no se deshace | Reglas del guard y órdenes que declara el proyecto | E1.180 y E1.181 |
| Comprobar el trabajo | Evidencia que no se vacía ni se falsea, y un revisor con la guía del proyecto | E1.174 a E1.176 y E1.188 a E1.190 |
| Orquestar | `ospec auto` y las sesiones en la nube | E1.184 a E1.187 |
| Guiar paso a paso | Instrucciones llanas, con su motivo y dentro del presupuesto | E1.191 a E1.193 |

Tras E1.173–E1.176, [C1–C3](#codex-c1) y E1.204–E1.207 sigue el bloque G. El resto del bloque F sigue detrás del bloque C. E1.194 recoge los defectos pequeños y E1.195, el propio repositorio. Las prácticas se citan como P1 a P125, en el orden del artículo.

### E1.173 — `hook-launch-fail-closed`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.1 (P73 y P75 a P78).
- **Problema:** `hooks/hooks.json` lanza `PreToolUse` con el `node` del `PATH` y `timeout: 5`, sin `onFailure`. El lanzador responde `ask`, o `deny` en `ospec auto`, cuando su hijo falla (`scripts/hooks/ospec-hooks-launch.js:151-155`), pero eso exige que el lanzador corra. Si falta `node`, si el plugin está roto o si falla el `require` de la línea 124, que está fuera del `try`, el proceso sale con 1; según la documentación de hooks de Claude Code, esa salida y un plazo agotado dejan pasar la llamada. `ospec doctor` no lo ve: prueba el lanzador con su propio `process.execPath` (`scripts/lib/ospec-doctor.js:217`). Además, el plazo de git del guard, de 5 s (`internal/hooks/pretooluse.go:1540`), supera los 4 s que el lanzador da a su hijo (`scripts/hooks/ospec-hooks-launch.js:107`).
- **Garantía que protege:** una llamada que el guard no pudo inspeccionar no pasa como permitida, y la política de permisos de `ospec auto` (E1.111), cuyo `deny` por fallo hoy no llega a ejecutarse en ese caso.
- **Alcance:**
  - `onFailure: "block"` en el hook de `PreToolUse` de los hosts que lo admiten, empezando por Claude Code, para que un proceso que no arranca, sale con 1 o agota el plazo bloquee la llamada.
  - El `require` de `post-tool-use.js` entra en el `try` del lanzador, para que un fallo de carga caiga en la retención de la salida.
  - `ospec doctor` ejecuta la línea de orden tal como la instaló el host, con el `node` que resuelve el `PATH`, además de su prueba de hoy.
  - El plazo de git del guard queda por debajo del que el lanzador da a su hijo, en Node y en Go.
- **Targets:** Claude Code primero. Cada host con hooks de shell declara si tiene un equivalente de `onFailure`; donde no lo hay, `ospec doctor` lo dice.
- **Hechos abiertos:** desde qué versión de Claude Code existe `onFailure` y qué hace una versión anterior con un campo que no conoce; si bloquear por fallo vale también en una sesión interactiva, donde un hook roto bloquea toda llamada hasta repararlo, o solo en `ospec auto`.
- **Hecho cuando:** con un `PATH` sin `node`, `ospec doctor` da `hook-responds: error` con su remedio; con el hook colgado más allá del plazo, la llamada se bloquea en Claude Code en una prueba en vivo; un `git status` lento no convierte cada `git commit` en «could not inspect».
- **Resultado:** se eligió bloquear siempre. En Claude Code 2.1.353 con un servidor local que simuló el modelo, un hook de 8 s con plazo de 5 s bloqueó la llamada con `block` y la dejó pasar con `continue`. Antes de 2.1.295 no se presupone que el cliente aplique la opción. Doctor avisa si falta la política o no puede confirmar la versión. Cursor recibe `failClosed` en los eventos que genera el adaptador. El lanzador puede retener la salida aunque no cargue el módulo de censura.
- **Orden:** a la cabeza, detrás de E1.160, por decisión del usuario del 2026-12-19.

### E1.174 — `dialog-provenance-proof`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.1 (P13 y P116).
- **Problema:** el CLI acepta `--source user-dialog` con `OSPEC_GATE_DIALOG=1` en el entorno y un `shown` igual a lo que muestra `next` (`scripts/lib/idd-record.js:476-480` y `:610-612`), y el modelo puede reconstruir las dos cosas desde Bash. La valla de turnos deja esa procedencia como está (`scripts/lib/idd-contract.js:78-83`). La única barrera es la regla del hook que deniega fijar la variable (`scripts/hooks/pre-tool-use.js:199-203`): sin el hook, el modelo se aprueba un gate con la procedencia más fuerte y sin ninguna marca. Esa regla tampoco nombra `OSPEC_AUTO_RUN`, la marca de una respuesta `delegated` (`scripts/lib/idd-record.js:638-640`).
- **Garantía que protege:** las aprobaciones salen solo de una respuesta explícita del usuario (principio 8, ADR 0013), y la procedencia que guarda el estado es cierta aunque el hook no esté cargado.
- **Alcance:**
  - El CLI comprueba algo que solo el mod puede aportar; sin esa prueba, la respuesta queda como `user-unverified` con su aviso, o se rechaza.
  - La regla del guard que deniega fijar `OSPEC_GATE_DIALOG` nombra también `OSPEC_AUTO_RUN`, en Node y en Go.
- **Targets:** los 7 en el CLI; el mod es de Claude Code.
- **Decisión.** Firma Ed25519 efímera y clave pública confirmada fuera del agente en un montaje protegido de Linux. Sin prueba, también con un mod anterior, el CLI rechaza el registro y deja el gate para el chat.
- **Hecho cuando:** con el plugin desactivado, `OSPEC_GATE_DIALOG=1 ospec record gate … --source user-dialog --stdin` se rechaza o queda como `user-unverified`, con su aviso en `close`; con el mod, el diálogo sigue registrando `user-dialog`; un test de `PreToolUse` deniega fijar `OSPEC_AUTO_RUN`.
- **Depende de:** E1.173.

<a id="pruebas-vacias"></a>

### E1.175 — `empty-check-not-evidence`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.1 (P65).
- **Resultado:** `ospec check` rechaza como evidencia las suites vacías de Node, Go, Jest, Vitest, cargo y mocha, y las de Node con cero aprobadas y alguna omitida. Los paquetes o destinos vacíos pueden convivir con otros que sí ejecutan pruebas.
- **Decisión:** si el nombre o la orden identifica pruebas y falta un recuento reconocible, `close` avisa sin bloquear. Lint y build siguen siendo válidos.
- **Verificación:** el CLI y la reanudación de Go comparten `internal/testdata/check-counts.json`.

<a id="par-rojo-verde"></a>

### E1.176 — `pair-evidence-tree-bound`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.1 (P70 y P72).
- **Resultado.** El verde de `repro-test` y `tdd-red-green` guarda la huella de cada fichero de test del par. Si cambia su ruta o contenido, incluso el formato, o falta la huella, `ospec check` reabre el par sin repetir su orden. `next` indica qué unidad renovar y `close` rechaza la evidencia caducada.
- **Decisión.** Un diagnóstico explícito de carga o importación en la contraprueba de reproducción genera un aviso al cerrar. Se conserva el aviso aunque se reutilice la ejecución o se borre su log.
- **Verificación.** `scripts/ospec.counterproof.test.js` cubre la edición, el renombrado y el aviso por un módulo ausente en la base.

### E1.177 — `inspection-failure-deny`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 (P18).
- **Problema:** fuera de `ospec auto`, cuando el guard no puede inspeccionar una llamada, su `ask` sale en Cursor como `permission: "allow"` con aviso (`scripts/hooks/ospec-hooks-launch.js:676-683`) y en Codex como contexto, sin decisión (`:252-256`). E1.111 lo resolvió solo para las ejecuciones automáticas.
- **Garantía que protege:** un fallo de inspección no es un permiso.
- **Alcance:** en los hosts cuyo adaptador no puede preguntar, el fallo de inspección sale como denegación; las reglas `ask` siguen como aviso, como hoy.
- **Targets:** Cursor y Codex.
- **Hechos abiertos:** si el hook de Codex admite una denegación o solo contexto, en cuyo caso el ítem lo documenta y `ospec doctor` lo dice.
- **Hecho cuando:** con la salida del hijo inválida, Cursor recibe `permission: "deny"`; con el guard sano no cambia nada.
- **Depende de:** E1.165. Abre el bloque F.

### E1.178 — `redaction-fail-closed`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2.
- **Problema:** Claude Code se instala con la censura de salida (`scripts/lib/target-transform.js:408-409`), y con ella `PreToolUse` no pregunta por un Read cuyo contenido cubre la censura, `.env` incluido (`internal/hooks/pretooluse.go:1498-1522`). Si `PostToolUse` no corre, el secreto llega al modelo sin haber pasado por la pregunta.
- **Garantía que protege:** un secreto no llega al modelo sin censura o sin pregunta (E1.27 y E1.92).
- **Alcance:** la exención de `PreToolUse` solo vale cuando consta que `PostToolUse` responde en esa instalación. El `require` del lanzador entra con E1.173.
- **Targets:** Claude Code, y los hosts que se instalen con la censura de salida.
- **Hechos abiertos:** cómo sabe `PreToolUse` que `PostToolUse` responderá: una prueba de `ospec doctor` que queda guardada o una marca que `PostToolUse` deja en la sesión; qué pasa si el host corta `PostToolUse` por plazo.
- **Hecho cuando:** un test en el que `post-tool-use.js` falla al cargarse da la salida retenida; sin constancia de que `PostToolUse` responde, un Read de `.env` pregunta.
- **Depende de:** E1.177.

### E1.179 — `hook-git-hardening`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 (P52 y P79).
- **Problema:** los hooks corren fuera del sandbox con el acceso del usuario, y lanzan `git diff`, `ls-files` y `status` (`scripts/hooks/lib/idd-nudge.js:62-67` y `:118-119`, `internal/hooks/gitstate.go:22,71`) sin anular `core.fsmonitor`, los `filter.*` ni los `diff.*.textconv` del repositorio. El guard deniega editar `.git/config` por nombre, pero no la orden `git config core.fsmonitor …`. Con el sandbox encendido, eso es un camino desde dentro hacia código que corre fuera.
- **Garantía que protege:** un hook no ejecuta código que controla el repositorio.
- **Alcance:** toda llamada a git desde los hooks, en Node y en Go, anula `core.fsmonitor`, los filtros y `textconv`; un test con un repositorio que define esas claves.
- **Targets:** los 7, en el guard común.
- **Hechos abiertos:** si el sandbox de Claude Code ya impide escribir `.git/config`, como apunta su documentación; si anular los filtros cambia la huella del árbol del aviso de Stop en un repositorio con LFS.
- **Hecho cuando:** un repositorio de test con `core.fsmonitor`, un `filter` y un `textconv` que dejan una marca no deja ninguna tras SessionStart, PreToolUse y Stop.
- **Depende de:** E1.178. Si el sandbox deja escribir `.git/config`, va por delante de E1.163.

### E1.180 — `irreversible-command-rules`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 (P29 y P30).
- **Problema:** las 20 reglas de `internal/rules/rules.json` deniegan el force push y preguntan por `git reset --hard`, `git clean` y `rm -rf`, pero no tienen nada para `git checkout -- <ruta>`, `git restore`, `git stash drop` y `clear`, `git branch -D`, borrar una rama remota, `gh pr merge`, `gh api …/merge`, `gh release`, `gh repo delete`, `rm -r` con opciones largas ni `npm publish`. En `ospec auto` solo queda el clasificador del host.
- **Garantía que protege:** lo que no se puede deshacer no depende del juicio del modelo (el criterio del artículo: «si se equivoca una vez, ¿se puede deshacer?»).
- **Alcance:**
  - Reglas `ask`, que en `ospec auto` pasan a `deny`, para tres familias: descartar trabajo sin commitear, borrar ramas, y fusionar o publicar; y para `rm` recursivo con opciones largas.
  - Un caso por familia en el corpus que comparten Node y Go.
  - Una lista de exclusiones en `idd/config.yaml`, para el proyecto que ya autorizó alguna: este repositorio fusiona y publica sin preguntar.
- **Targets:** los 7, en el guard común.
- **Hechos abiertos:** cuáles preguntan y cuáles se deniegan; si cambiar las exclusiones abre `checks-changed`, como los demás ajustes de ceremonia (E1.44); si `ospec auto` respeta una exclusión o deniega siempre.
- **Hecho cuando:** cada familia tiene su caso y da lo mismo en Node y en Go; `rm --recursive --force x` pregunta como `rm -rf x`; con `gh pr merge` excluido, este repositorio fusiona sin pregunta.
- **Depende de:** E1.179.

### E1.181 — `project-destructive-commands`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 (P28 y P34).
- **Problema:** el gate `irreversible-operation` solo nace de `--operation`, que declara el propio agente, o de una sentencia destructiva en el diff de un fichero de datos persistentes (`scripts/lib/idd-signals.js:44-58` y `:802-816`). Un `DROP` por `psql`, `terraform destroy`, `kubectl delete` o el script de despliegue del proyecto no abren nada. Y una restricción que el usuario dicta en la conversación, como «no hagas push hasta que lo vea», solo vive en la conversación.
- **Garantía que protege:** el cuarto gate de IDD, una operación destructiva o irreversible, sin depender de que el agente la declare.
- **Alcance:**
  - `idd/config.yaml` declara las órdenes destructivas del proyecto. El guard pregunta por ellas, o las deniega en `ospec auto`, y con un cambio abierto la orden abre `irreversible-operation`.
  - ospec las propone leyendo los scripts del manifiesto, la configuración del CI y el README, como E1.21 propone los checks, y las escribe con la aprobación del usuario.
  - Una restricción que el usuario dicta en la sesión se registra con una orden del CLI, y el guard la aplica hasta que el usuario la levanta.
- **Targets:** los 7.
- **Hechos abiertos:** dónde vive una restricción de sesión, en el cambio, en el proyecto o en la sesión, y quién la levanta; si la propuesta corre en la foundation, al configurar los checks o en los dos sitios; cómo se evita que un patrón amplio pregunte en cada orden.
- **Hecho cuando:** con el patrón declarado, `psql -c "DROP TABLE x"` da `ask`, o `deny` en `ospec auto`, y abre el gate en el cambio abierto; en un proyecto del banco con un script de despliegue, la propuesta lo encuentra; tras registrar «no hagas push», un `git push` pregunta aunque la conversación se haya compactado.
- **Depende de:** E1.180.

### E1.182 — `secret-guard-readers-names`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 (P27, P33, P37 y P38).
- **Problema:** el guard de secretos no ve `grep -r` ni la herramienta de búsqueda sobre un directorio, `source .env`, `--env-file`, `curl -d @.env`, `wget --post-file` ni `git show HEAD:.env` (`internal/hooks/shellfileaccess.go:195-196`). Por nombre solo reconoce `.env*`, `secrets.json` y `credentials` (`internal/hooks/secretscan.go:298-303`), y su escáner exige el valor entre comillas (`:76`).
- **Garantía que protege:** la del guard de secretos (E1.27, E1.92, E1.95 y E1.96).
- **Alcance:**
  - Lectores: los de la lista del problema.
  - Nombres: `kubeconfig`, `.netrc`, `.pypirc`, `.git-credentials`, `.docker/config.json`, `*.tfvars` y las credenciales de `gcloud`.
  - Valores sin comillas en JSON, INI y `.env`.
  - Un caso por hueco en el corpus compartido.
  - Fuera: los nombres ofuscados (`cat .e*`, una variable), que son del sandbox (E1.163), y `.env` en `bypassPermissions`, que es de las reglas `deny` (E1.164).
- **Targets:** los 7, en el guard común.
- **Hechos abiertos:** si los ficheros que git ignora se proponen como sensibles y dónde se declaran; si `source .env` pregunta, porque hoy el corpus lo fija como «nada» (`internal/testdata/secret-guards/cases.json:275`) y cambiarlo cambia un comportamiento fijado.
- **Hecho cuando:** cada hueco tiene su caso y da lo mismo en Node y en Go.
- **Depende de:** E1.181.

### E1.183 — `hooks-observed-evidence`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Aportar a E1.197 la observación de hooks en la sesión. Mantener separada la comprobación de instalación de `doctor`.
- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2 (P73 y P81).
- **Problema:** ninguna orden dice que la sesión corre sin los hooks de ospec. Las únicas pistas son `user-unverified` (`scripts/lib/turn-fence.js:113-123`) y `relayed` (`scripts/lib/idd-review.js:418-422`). `ospec doctor` mira la instalación, no si esta sesión cargó los hooks, y E1.161 solo mira antes de lanzar `ospec auto`. En un hilo de un Project, en una sesión en la nube sin el plugin o con el plugin desactivado, la lectura de secretos, las órdenes denegadas y la atribución quedan sin control y nada lo registra.
- **Garantía que protege:** el cierre por evidencia (principio 3): la evidencia dice bajo qué controles se produjo.
- **Alcance:** `ospec next` y `ospec close` devuelven `hooks_observed`, deducido de lo que los hooks dejan en el workspace; `close` lo guarda en la evidencia y en `change.md`; sin hooks, `next` lo dice una vez, con el remedio.
- **Targets:** los 7, cada uno con lo que sus hooks dejan.
- **Hechos abiertos:** qué rastro basta para decir «observados» sin que el modelo pueda fabricarlo; si un cambio que cerró sin hooks lleva una marca que E5.17 pueda leer en el CI.
- **Hecho cuando:** en un clon sin el plugin, `ospec next` dice que no ve los hooks y `change.md` lo recoge al cerrar; con el plugin no aparece nada.
- **Depende de:** E1.182.

### E1.184 — `cloud-session-probe`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.3 y 7 (P53 a P64 y P116).
- **Problema:** lo que ospec hace en una sesión en la nube de Claude Code solo se conoce por la documentación del host, y lo decisivo no está documentado: si los hooks de un plugin corren allí. Sin medir, E1.185 no puede cerrar su alcance.
- **Alcance:** una sonda en vivo, guardada en `docs/analysis/probes/`, en dos contextos: una sesión en la nube de un solo repositorio y un hilo de un Project. En cada uno:
  - si el plugin está, activado en la cuenta y declarado en los ajustes del repositorio;
  - si corren sus hooks, es decir si `.ospec/turns` cuenta tras un turno;
  - si carga el router de `.claude/rules/`;
  - cómo se resuelve el CLI y qué versión de Node hay;
  - si `gh` y SSH funcionan, que es de lo que depende la skill de entrega;
  - el valor de `CLAUDE_CODE_REMOTE`;
  - si un cambio IDD abre, comprueba y cierra.
- **Hechos abiertos:** en qué repositorio se corre, este o uno del banco; si la sonda prueba también `onFailure` (E1.173) y a quién llega un `ask` de un hook en modo `auto`.
- **Hecho cuando:** un informe fechado dice lo observado en cada contexto para cada pregunta, y fija el alcance de E1.185.
- **Depende de:** E1.183. Entra en el orden por decisión del usuario del 2026-12-19: la sonda primero y el producto después.

### E1.185 — `cloud-session-readiness`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.3 (P57 y P59).
- **Problema:** el router de usuario vive en `~/.claude/rules/` (`scripts/lib/claude-router.js:3-6`), que no viaja a la nube. `ospec router install --scope project` lo deja en `.claude/rules/`, que sí carga allí, y declara el plugin en `.claude/settings.json` (`:324-350`), que allí no instala nada. Llega el router sin la skill, y el router dice entonces que se ignore (`rules/ospec-router.instructions.md:8`): el flujo se apaga sin aviso. Ningún fichero del producto lee `CLAUDE_CODE_REMOTE`, no hay guía, y `.ospec/` se ignora a sí mismo (`scripts/lib/ospec-gitignore.js:63-91`), así que un cambio abierto en local pierde en la nube sus recibos y su cuenta de turnos. La PR #385 de este repositorio ya salió de una sesión en la nube sin el flujo.
- **Garantía que protege:** el principio 6, multi-target honesto: donde ospec no funciona, lo dice.
- **Alcance**, que la sonda de E1.184 cierra:
  - Una guía de la nube en la documentación de instalación: activar el plugin en la cuenta, el router de proyecto, y lo que no viaja (`.ospec/`, los perfiles y la memoria).
  - El router de proyecto dice qué hacer cuando la skill falta en una sesión remota, en lugar de ignorarse.
  - `ospec doctor` y `ospec next` avisan bajo `CLAUDE_CODE_REMOTE` de lo que no está cargado.
  - `ospec router status` y `ospec doctor` avisan de un router de proyecto distinto del que publica el plugin instalado.
- **Targets:** Claude Code. Los agentes remotos de los otros hosts quedan fuera hasta que haya demanda.
- **Hechos abiertos:** si el router de proyecto puede decir algo útil sin la skill dentro de sus 4 KB; si el fichero de equipo fija la versión del marketplace, que hoy apunta a la rama `release` (`scripts/lib/claude-router.js:32`); si se ofrece un script de setup para el entorno de la nube.
- **Hecho cuando:** en una sesión en la nube con el plugin activado en la cuenta, un cambio cierra con su cuenta de turnos; sin el plugin, la sesión dice que ospec no está cargado y cómo activarlo, en lugar de trabajar sin el flujo.
- **Depende de:** E1.184.

### E1.186 — `auto-host-denials`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Usar la etapa y la causa de E1.196 en los hosts que las comuniquen. Conservar como desconocido lo que la transcripción no permita atribuir.
- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.4 (P16).
- **Problema:** con Claude Code, cada turno corre en modo `auto` y el clasificador del host puede denegar una llamada. El resumen del turno no lee esas denegaciones (`scripts/lib/headless-session.js:63-99`) y el bloqueo `permission` solo lee las peticiones del guard de ospec (`scripts/lib/auto-conductor.js:302-303`). La ejecución termina en `failed no-progress` tras dos turnos (`:529-534`), sin decir qué se denegó, y `--allow` no lo desbloquea, porque solo llega al guard propio.
- **Garantía que protege:** una ejecución automática para con su causa (E1.108 y E1.111).
- **Alcance:** el resumen del turno lee las denegaciones que informa el host; el conductor para como `blocked` con las llamadas denegadas y dice que piden una regla del host, no `--allow`.
- **Targets:** Claude Code; los demás hosts de `ospec auto`, según lo que informe cada uno.
- **Hechos abiertos:** cómo se llama el campo de denegaciones en la salida `stream-json`; si el turno se lanza de forma que termine al denegarse una llamada, con las opciones que la documentación del host da para ello; si `ospec auto` declara su confianza en `autoMode` para la ejecución o lo deja al usuario.
- **Hecho cuando:** una transcripción con una denegación del clasificador para la ejecución como `blocked`, con la llamada y su motivo.
- **Depende de:** E1.185.

### E1.187 — `auto-brief-and-queue`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.4 (P120 y P121).
- **Problema:** antes de arrancar, la persona aprueba una cola de líneas «Work roadmap item X: título» (`scripts/lib/auto-queue.js:44-58`), sin el «hecho cuando» de cada ítem ni su tamaño. El encargo de cada turno (`scripts/lib/auto-conductor.js:62-74`) dice el objetivo, qué es «hecho», que no se commitea ni se empuja, y que ante un problema que el agente no puede resolver se para con `ospec auto alert`. No pide preguntar antes de una acción que salga del repositorio, ni dice que una llamada denegada por el guard o por el host no se intenta por otra vía.
- **Alcance:** la pregunta de `execution_mode` muestra, por ítem, su «hecho cuando» y su tamaño frente al presupuesto de revisión; el encargo añade esas dos líneas.
- **Targets:** todos los hosts de `ospec auto`.
- **Hechos abiertos:** cómo estimar el tamaño de un ítem de la cola antes de tener el plan. [E1.169](#e1169--plan-split-before-build) usa las rutas declaradas y solo propone dividir en una sesión interactiva.
- **Hecho cuando:** un test fija las dos líneas del encargo, y la cola de una ejecución de dos ítems muestra el «hecho cuando» de cada uno.
- **Depende de:** E1.186.

### E1.188 — `review-project-guidance`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Incluir en la guía de la base los requisitos defensivos del proyecto cuando existan. La cobertura de C2 seguirá limitada a lo comprobado, sin rebajar el contrato común.
- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.5 (P99 y P110).
- **Problema:** la petición del revisor lleva rutas, el pedido, el digest y el contrato (`scripts/lib/idd-review.js:258-274`). `skills/_shared/review-judgment.md:7` habla de unos «Project Standards» que IDD no inyecta, así que el revisor no sabe qué significa fallar en ese proyecto. Las rutas revisadas son todo el diff, lockfiles y ficheros generados incluidos (`scripts/ospec.js:1711-1717`).
- **Garantía que protege:** el review independiente con hallazgos congelados (principio 8), y que un cambio no edite las reglas con las que se le revisa.
- **Alcance:**
  - `ospec review start` añade a la petición la guía de revisión del proyecto, leída de la base con git, con su digest dentro de `request_digest`.
  - Las rutas excluidas, como lockfiles y generados, quedan fuera de `paths`.
  - `review-judgment.md` nombra esa guía como los estándares del proyecto.
- **Targets:** los 7.
- **Hechos abiertos:** el nombre y la ruta por defecto de la guía (`REVIEW.md` es el que lee la revisión del host) y si se configura en `idd/config.yaml`; su tope de tamaño; de dónde salen las exclusiones; si la foundation propone una primera guía.
- **Hecho cuando:** un cambio que edita la guía recibe la petición con el texto de la base; un lockfile del diff no entra en `paths`.
- **Depende de:** E1.187.

### E1.189 — `check-duration-and-quality`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Reutilizar las duraciones en el diagnóstico de E1.200. Una espera larga por sí sola no identifica el motivo de un bloqueo.
- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.5 (P68, P71 y P82).
- **Problema:** `skills/idd/references/checks.md` no dice qué se le pide a un check, y el código que los propone tampoco (`scripts/lib/idd-checks-config.js:32-43`). El run no guarda su duración (`scripts/ospec.js:773-775`) y los checks corren sin plazo (`:1089` y `:1211`). Un check lento se paga en cada `ospec check` sin que nadie lo vea, y el único remedio, `paths:`, hay que conocerlo.
- **Fila y garantía:** «Obligaciones comprobadas por código»: el check es lo que decide el cierre, así que su calidad cuenta.
- **Alcance:**
  - Cada run guarda `duration_ms`.
  - `ospec check` avisa cuando un check pasa de un umbral y propone `paths:` o dejarlo al CI.
  - `checks.md` dice lo que se pide: salir con error al fallar, correr desde un clon limpio y sin pantalla, arrancar los servicios que necesita y ser rápido.
  - Un plazo por check.
- **Targets:** los 7, en el CLI.
- **Hechos abiertos:** el umbral, que el artículo pone en unos dos minutos, y si se configura; si el plazo corta el check o solo avisa.
- **Hecho cuando:** un check de 150 s deja su duración en el estado y el aviso con la propuesta.
- **Depende de:** E1.188.

### E1.190 — `pr-body-from-state`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.5 (P86).
- **Problema:** la plantilla de `branch-pr` tiene Summary, Changes y Evidence (`skills/branch-pr/SKILL.md:88-99`). Le faltan el riesgo y los pasos de reversión, que el artículo pide en cada PR y que el estado del cambio ya guarda: el nivel de riesgo (E1.79), las señales, los avisos de `close` y el plan de reversión de una migración.
- **Alcance:** `ospec close` devuelve un `pr_body` con Riesgo (el nivel, las señales y los avisos) y Reversión (el plan de la migración, la operación del gate `irreversible-operation`, o «revertir el merge»); `branch-pr` lo usa junto a sus tres secciones.
- **Targets:** los 7.
- **Hecho cuando:** la PR de un cambio con `persistent-data` lleva su plan de reversión sin que lo redacte el agente, y la de un typo dice «revertir el merge».
- **Depende de:** E1.189.

### E1.191 — `plain-rules-outside-sdd`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.6 (P6).
- **Problema:** E4.19 limpió el énfasis en mayúsculas de lo que se carga siempre, de IDD y de los agentes `idd-*`, que hoy tienen cero. Fuera quedan 95 ocurrencias en las skills `stack-*`, 15 en las de utilidad (`gh-release-notes`, `branch-pr`, `foundation` y `handbook`) y, de las 24 de revisión, las que no son contrato de salida, como el `do NOT` que la lista `tools:` ya garantiza. Los modelos actuales aplican ese énfasis de más.
- **Fila y garantía:** el principio 1: el texto que no sostiene una garantía se quita.
- **Alcance:** esas reglas pasan a frase llana, y un test falla si el énfasis reaparece fuera de una lista de identificadores legítimos: severidades, niveles de escenario y contratos de salida. SDD queda fuera, por el principio 7. Los dos `MUST` de `AGENTS.md` van con E1.195.
- **Targets:** los 7.
- **Hechos abiertos:** si las skills `stack-*` se reescriben aquí o al hacerlas propias (E1.99).
- **Hecho cuando:** el test da cero fuera de SDD y de la lista.
- **Depende de:** E1.190.

### E1.192 — `rule-reasons`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.6 (P8 y P12).
- **Problema:** una regla con su motivo dice también dónde no aplica. No lo dan «never name this protocol» (`skills/idd/SKILL.md:121-122`), que choca con este mismo repositorio; «leave unrelated code as it is» (`:114-115`); «a question to the user ends the turn» (`rules/no-model-attribution.instructions.md:12`), ni las líneas 12, 21 y 25 del router. La frase «say "let me verify"» (`:13`) es un ritual que viene de un modelo anterior.
- **Fila y garantía:** «Instrucciones cargadas siempre»: en Claude Code quedan 625 B de margen bajo el techo de 4 KB.
- **Alcance:** cada una de esas reglas lleva su motivo; el ritual se sustituye por la regla sin él; los motivos caben en el presupuesto o van a una referencia que se carga bajo demanda.
- **Targets:** los 7.
- **Hechos abiertos:** qué motivos caben en el router y cuáles van a una referencia.
- **Hecho cuando:** cada regla de la lista lleva su «porque» y los presupuestos de contexto siguen en verde.
- **Depende de:** E1.191.

### E1.193 — `context-budget-listings`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.6 (P11).
- **Problema:** el presupuesto de contexto mide lo que se carga siempre, la skill `idd` y el flujo por defecto, pero no el listado de agentes que el host inyecta en cada sesión (2875 B, 25 agentes), y el listado de skills (7184 B, 53 skills) tiene techo por target y no un presupuesto absoluto. Los textos que inyectan los hooks tampoco se miden.
- **Fila y garantía:** «Instrucciones cargadas siempre» y el principio 5: el presupuesto por target se comprueba en CI.
- **Alcance:** la línea base mide `agent_listing_bytes` por target; `scripts/fixtures/context-budget.json` da un techo absoluto a `skill_listing_bytes`; se anota lo que inyectan los hooks al arrancar.
- **Targets:** los 7.
- **Hecho cuando:** `scripts/fixtures/context-baseline.json` trae la métrica por target y una subida sin `--allow-growth` falla.
- **Depende de:** E1.192.

### E1.194 — `guard-small-fixes`

- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.2, 5.5 y 5.6: los defectos pequeños, juntos como en E1.166.
- **Alcance:**
  - Con una URI `file:///` absoluta, el guard no examina el contenido del fichero: `extractPaths` le quita la barra inicial y la ruta ya no resuelve (`internal/hooks/pretooluse.go:940-943`, `scripts/hooks/pre-tool-use.js:471`). Probado el 2026-12-19 con el hook de Node: un fichero con una clave en su contenido pregunta por la ruta llana y pasa por la URI; un `.env` sigue preguntando por su nombre. La barra solo se quita ante una letra de unidad.
  - El guard toma el directorio de `tool_input.cwd`, que el Bash de Claude Code no trae, y si falta usa el de su proceso; no lee el `cwd` de la llamada (`internal/hooks/pretooluse.go:1068-1075`, `scripts/hooks/pre-tool-use.js:320-323`). Probado el mismo día: con ese `cwd` en `idd/` y el proceso en la raíz, `rm -rf archive/x` recibe la pregunta de borrado recursivo y no la denegación de fichero del CLI. El guard pasa a leerlo.
  - Lanzado desde una subcarpeta, el CLI la toma como raíz (`scripts/ospec.js:2139`): `ospec status` desde `docs/` no ve el cambio abierto en la raíz, y un `record intent` abriría allí otro `idd/`. `ospec next` y `record intent` avisan cuando la raíz del repositorio ya tiene uno.
  - «Tests by risk» (`skills/idd/SKILL.md:124-139`) nombra el test de propiedad para transformaciones y parsers, y el diferencial para migraciones y refactors con salida observable.
  - La regla que prohíbe reescribir un fichero cambiando su codificación (`skills/idd/SKILL.md:103-105`) pasa a un aviso de `ospec check` cuando un fichero del plan cambia de finales de línea, y la línea sale del texto si el aviso basta.
- **Targets:** los 7.
- **Hechos abiertos:** si el directorio del proceso del hook sigue al de Bash en cada host, que decide si el segundo punto llega a ser un defecto real; qué hosts admiten una URI `file:///` en su herramienta de lectura.
- **Hecho cuando:** cada punto tiene su test: la URI de un fichero con una clave pregunta en Node y en Go, `rm -rf archive/x` con el `cwd` de la llamada en `idd/` se deniega, el aviso de la subcarpeta aparece, la skill nombra los dos tipos de test, y una reescritura de CRLF a LF avisa.
- **Depende de:** E1.193.

### E1.195 — `repo-own-setup`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Revisar con el mantenedor qué fallos locales de este repositorio exigen una decisión y cuáles admiten corrección directa. Hasta entonces rige `AGENTS.md`.
- **Origen:** [auditoría del 2026-12-19](../analysis/2026-12-19-auditoria-harness-setup.md), 5.7.
- **Problema:** el propio repositorio no aplica varias de las prácticas que ospec pide a los demás. `AGENTS.md` pesa 12 764 B y el 87 % es procedimiento de entrega y de release, que el artículo manda a una skill o a un documento bajo demanda. `checks:` solo declara `node scripts/check.js`, así que un cambio en `internal/` cierra sin que su evidencia haya corrido Go. `check.js` anota la falta de `claude` y pasa (`scripts/check.js:376-379`), y el primer fallo de fase aborta las demás (`:401-406`). Y sus sesiones en la nube arrancan sin el flujo, porque no hay router de proyecto.
- **Alcance:**
  - El orden de entrega y de release sale de `AGENTS.md` a `docs/delivery.md`, con `delivery.order` apuntando allí. `AGENTS.md` conserva lo que el código no dice: una PR en vuelo, la aprobación permanente, la rama `release` y la regla de atribución, sin `MUST` en mayúsculas. La sección «Bounded Review Lifecycle» sale, porque la hace cumplir el CLI. Se ajustan `scripts/manifest-sync.test.js`, que lee los pasos de la versión, y el comentario de `scripts/check.js`.
  - Un check de Go en `checks:`, con `paths:` para `cmd/**`, `internal/**`, `go.mod` y las entradas que leen sus tests.
  - `check.js --require-claude` en el job de Linux, y la batería sigue con las fases que quedan y lista los fallos al final.
  - El router de proyecto, commiteado, para las sesiones en la nube de este repositorio.
- **Targets:** solo este repositorio.
- **Hechos abiertos:** si los hosts distintos de Claude Code cargan `AGENTS.md` en cada sesión, que decide cuánto ahorra moverlo; si mover el orden abre `checks-changed`, porque toca `idd/config.yaml`.
- **Hecho cuando:** `AGENTS.md` pesa unos 2 KB, `ospec team` imprime el orden desde `docs/delivery.md` y `manifest-sync` pasa; la evidencia de un cambio en `internal/` incluye un run de Go; el job de Linux falla si `claude` no está.
- **Depende de:** E1.194, y de E1.185 para el router de proyecto. Lo que depende de GitHub está en E1.28. Cierra el bloque F.

<a id="codex-c1"></a>

### Delegaciones en Codex (C1–C3)

El [análisis del 20 de diciembre](../analysis/2026-12-20-resiliencia-del-harness.md#cambios-exclusivos-de-codex) identifica tres mejoras locales tras E1.174. Se entregan en este orden, antes de E1.175. Cada una debe probar el comportamiento de Marketplace y de la instalación nativa según las señales que ofrece cada vía. Comprobar los siete destinos generados, con los otros seis intactos, sin ampliar el contexto permanente ni cambiar el esquema de IDD o añadir dependencias externas.

### E1.201 — `codex-role-result-validation` (C1)

- **Problema.** En el [caso de E1.174](../analysis/2026-12-20-resiliencia-del-harness.md#el-caso-de-e1174), el proceso salió con `0` y la revisión quedó incompleta.
- **Garantía.** El adaptador solo entrega resultados utilizables al CLI. La aprobación sigue en IDD.
- **Alcance.** Clasificar la salida según el contrato del rol. Separar diagnósticos de resultados y conservar la distinción entre fallo previo y posterior al lanzamiento. En la vía nativa, declarar qué puede observar la sesión sin el lanzador.
- **Hecho cuando** una salida vacía, un resultado malformado y un informe parcial con salida `0` se distinguen y ninguno se ofrece como evidencia. Una revisión completa sin hallazgos llega intacta al CLI. No se repite el rol.

<a id="codex-c2"></a>

### E1.202 — `codex-review-capability-contract` (C2)

- **Orden.** Tras E1.201. Ampliar la pauta de v2.219.3 en `review-trust` y en las correcciones de confianza de `review-correction`.
- **Garantía.** Leer todas las rutas no acredita por sí solo la cobertura de las obligaciones.
- **Alcance.** Distinguir los requisitos defensivos explícitos, las referencias comprobadas y las obligaciones pendientes. Conservar el alcance exigible, la independencia del revisor y los identificadores y criterios congelados en una corrección.
- **Hecho cuando** las pruebas de ambos roles distinguen cobertura completa y parcial. Con cobertura parcial se comunica el límite y lo pendiente fuera del contrato de aprobación. Con cobertura completa se conserva el contrato vigente. Los otros roles no reciben estas instrucciones.

<a id="codex-c3"></a>

### E1.203 — `codex-delegation-diagnostics` (C3)

- **Entregado.** El [lanzador de Marketplace](../../scripts/configure/codex-plugin-agent.js) identifica la etapa y distingue arranque confirmado, descartado e incierto. El [análisis C3](../analysis/2026-12-20-resiliencia-del-harness.md#alternativas) recoge los límites de la atribución. Sigue E1.175.
- **Garantía.** Solo un bloqueo confirmado antes de arrancar deja pendiente el primer lanzamiento. Un fallo posterior no autoriza a repetir la revisión.
- **Alcance.** Reutilizar catálogo, perfil, sonda del aislamiento y de entrada estándar, plazo y comprobación de la instalación. Agrupar diagnósticos afines y conservar la consulta obligatoria del catálogo al lanzar. Un rechazo anterior al lanzador solo lo puede comunicar la sesión que lo observó.
- **Hecho cuando** las pruebas distinguen denegación previa, fallo de sonda, plazo vencido y retirada de la instalación. Distinguir autenticación y conectividad solo con datos suficientes. Cada caso informa de la etapa, de si arrancó el rol y de la condición para avanzar o la incertidumbre que lo impide.

<a id="auto-cli-test-env"></a>

### E1.206 — `auto-cli-test-env`

- **Problema.** E1.139 aisló las pruebas de hooks. En [las pruebas del CLI](../../scripts/ospec.test.js), los proyectos temporales heredaban `OSPEC_AUTO_SESSION`. El [CLI](../../scripts/ospec.js) rechaza la pausa y la reanudación interactivas con `run-active`, como corresponde en una sesión automática.
- **Reproducción.** En `5d5119c9`, con `node --test --test-name-pattern='pause|resume' scripts/ospec.test.js` pasan 6 de 6 pruebas sin la marca y 3 de 6 con la marca apuntando a un directorio temporal vacío.
- **Solución.** El [helper del CLI](../../scripts/lib/test-support/ospec-cli.js) elimina `OSPEC_AUTO_RUN`, `OSPEC_AUTO_SESSION` y `OSPEC_AUTO_ALLOW` de la copia del entorno de cada proceso de prueba. Los casos que usan `ospecWith` conservan su entorno explícito para comprobar el rechazo `run-active`.

<a id="auto-permission-diagnostics"></a>

### E1.207 — `auto-permission-diagnostics`

- **Origen.** En el primer intento de E1.204 quedaron pendientes dos permisos de E1.111. El [guard](../../scripts/hooks/pre-tool-use.js) interpretó la mención de `shutdown` en el texto de una decisión como una orden de apagado. Al consultar el log de pruebas apareció un aviso de posibles credenciales. Los siete avisos del escáner correspondían a ejemplos ficticios incluidos en títulos de [pruebas](../../scripts/hooks/lib/secret-scan.test.js). Ahora los títulos usan índices y el escáner sigue leyendo el log entero.
- **Solución.** En una secuencia de `ospec signals` con diagnósticos acotados, solo se excluye la palabra `shutdown` del valor literal entrecomillado de `--decision`. Las órdenes ejecutables y las lecturas de logs con credenciales conservan sus permisos.
- **Comprobación.** [Casos compartidos](../../internal/testdata/auto-permission/cases.json) de Node y Go y una ejecución del [conductor](../../scripts/lib/auto-conductor.test.js) con host simulado en un proyecto temporal.

<a id="worker-linux"></a>

### E1.204 — `codex-worker-stdin`

- **Orden.** Primer cambio del lote que se reintentará tras E1.207. Mantener el runtime actual para aislar la causa del fallo.
- **Problema.** En Linux con Codex CLI 0.179.0 y `workspace-write`, el proceso hijo recibe los datos, pero el sandbox deniega `shutdown(SHUT_WR)` en el socket local. Con `spawnSync` e `input`, Git devuelve el atributo y sigue esperando el fin de la entrada. La [sonda](../../scripts/configure/codex-plugin-agent.js) agota los 3 s y el worker no arranca.
- **Alcance.** Probar una vía de entrada compatible con el aislamiento en la sonda y en el trabajo real. Cubrir [`hash-object --stdin-paths`](../../scripts/lib/idd-workspace.js) y [`check-attr --stdin`](../../scripts/gitattributes-fixtures.test.js). Conservar los permisos, la política de red, los plazos y el diagnóstico previo al lanzamiento.
- **Solución.** En Linux la sonda y Git leen un descriptor privado (0600). Se desvincula el archivo antes de escribir las rutas. La sonda devuelve los bytes con escritura síncrona porque la salida asíncrona llegó vacía incluso con código 0. Se conservan el runtime, los permisos, la red y los plazos de 3 y 10 s.
- **Prueba real (2026-12-21).** Codex CLI 0.179.0, Linux, `workspace-write`, paquete candidato con el Node instalado. El worker corrigió una suma en el repositorio temporal `linux-sum` y devolvió `built`. La sesión principal comprobó `next: close`, las evidencias del par y del check y el archivo de la tarea. IDD no pudo montar la base temporal ni verificar el recuento. La ejecución independiente de la misma prueba falló en la base (−1 frente a 5) y pasó tras la corrección (1/1). Git terminó ambas órdenes y las pruebas comprobaron el traslado sin preparar y los atributos de fin de línea.
- **Simulación.** [La prueba del lanzador](../../scripts/configure/codex-marketplace.test.js) simula el bloqueo del socket, comprueba los permisos y la ausencia de enlaces del descriptor y fuerza un timeout. Si se bloquea la entrada, no se consulta el catálogo ni se lanza el rol y la tarea queda en la sesión principal.
- **Seguimiento en este repositorio.** La prueba de Marketplace pasa su directorio privado al hijo mediante `TMPDIR`. Otras pruebas usan la entrada predeterminada de `spawnSync` o esperan EOF al recibir datos. En Linux, [la sonda local](../../scripts/check.js) comprueba ambas vías antes de la batería, con un límite de 3 s por proceso. Si falla, [la sesión principal](../../AGENTS.md#linux-worker-checks-in-this-repository) ejecuta la verificación completa con permisos del host. La sonda no aporta evidencia.

<a id="evaluacion-bun"></a>

### E1.205 — `bun-runtime-evaluation`

**Resultado del 2026-12-21.** [Evaluación y procedimiento reproducible](../analysis/2026-12-21-bun-runtime-evaluation.md). Mantener Node. Bun redujo la mediana de la consulta directa en Linux x64, pero no produjo el TAP requerido y ejecutó archivos de otro grupo. El aviso por ausencia de Bun queda limitado al procedimiento.

- **Orden y decisión.** Tras E1.204 y antes de E1.176. Evaluar Bun como runtime del CLI y las pruebas. Cualquier migración requiere una decisión posterior.
- **Si falta Bun.** Sugerir su instalación como opción y continuar automáticamente con Node.js y npm. Verificar en un entorno sin Bun que el aviso no bloquea la ejecución, que no se instala nada sin permiso y que se conservan los resultados y códigos de salida de la ruta actual.
- **Punto de partida.** En Linux, con diez mediciones por caso, la mediana de `ospec next` fue de 88,1 ms con Node 22.24.0 directo y 65,4 ms con Bun 1.5.0. El lanzador del plugin con verificación de integridad tardó 158,2 ms. En 63 pruebas de `idd-facts` e `idd-check`, las medianas fueron 102,7 y 63,3 ms. Esta muestra no mide la batería completa.
- **Compatibilidad.** Bun completó la consulta Git aislada, pero falló la sonda del worker al escribir la salida. El modo `--test` con los informes de [`check.js`](../../scripts/check.js) tampoco produjo el TAP esperado. Comparar ejecución, informes, recuentos, omisiones, fallos y selección de pruebas en cada plataforma. Distinguir resultados medidos de casos pendientes.
- **Hecho cuando** haya un procedimiento reproducible con versiones, entradas, repeticiones y tiempos por fase. Separar el coste del lanzador, el runtime y los procesos hijos. Comparar el CLI, los hooks y la batería completa donde sean compatibles. Evaluar distribución sin red, integridad, tamaño y reversión en los siete destinos. Recomendar mantener Node, adoptar Bun en un ámbito acotado o migrar, con las limitaciones de cada opción.

<a id="codex-native-questions"></a>

### E1.208 — `codex-native-questions`

La skill IDD de Codex, también en Marketplace, prefiere el selector nativo
para una aclaración interactiva del hilo principal cuando la sesión y el
modo lo permiten. Usa el esquema expuesto, con la recomendación primero
y espacio para texto libre. En su defecto pregunta por chat. Siempre espera
la respuesta explícita de la persona, incluso si la llamada ya terminó.

Las pruebas comparan las instrucciones generadas para los siete destinos
y el paquete de Marketplace. Los gates conservan el fin de turno. Quedan
fuera las aprobaciones y la ejecución automática.

<a id="codex-gate-answers"></a>

### E1.209 — `codex-gate-answers`

En Codex nativo y Marketplace, el hilo principal puede presentar las
opciones de `open-facts` y `user-decision` con el selector. Cierra el turno
y espera una respuesta explícita a cada pregunta. Antes de registrarla
contrasta el cambio, el gate, las preguntas y las opciones con `ospec next`.
Una preselección, una omisión o el retorno de la llamada dejan el gate abierto.

La [guía de Codex](targets/target-codex.md) explica cuándo volver al chat.
Las pruebas cubren la generación para los siete destinos, Marketplace y
la procedencia que conserva el CLI con y sin fin de turno. Las aprobaciones
y `ospec auto` mantienen su flujo.

### Certificación multiplataforma

El mantenedor puede comprobar una entrega desde Linux con los informes de GitHub Actions.
Cada PR verifica los casos obligatorios por sistema. Cada versión se instala en los tres sistemas
antes de publicarse. El ensayo semanal de Windows comprueba además dos volúmenes distintos y
una distribución WSL2 real. Se puede lanzar a mano desde la pestaña Actions.

### E1.210 — `platform-test-coverage`

**Cada PR.** Aprovechar las particiones actuales de [Validate Harness](../../.github/workflows/validate-harness.yml)
y las pruebas nativas de [Go](../../.github/workflows/build-hooks.yml). Recoger una sola vez por sistema
los resultados de todas sus particiones y compararlos con una lista de casos obligatorios.

| Entorno | Resultado observable |
| --- | --- |
| Linux, Windows y macOS | Al reemplazar una parada o transcripción, un lector ve el contenido anterior o el nuevo completo. Un fallo de escritura o renombrado conserva el original, comunica la causa y limpia los temporales. |
| Windows | Cancelar y agotar el plazo de un turno con tuberías heredadas e independientes. Tras confirmar que el descendiente está activo, comprobar que su PID desaparece y que deja de escribir. |
| Linux y macOS | Verificar el cierre voluntario tras `SIGTERM` y el forzado al agotar el plazo. En Linux, probar además un `PATH` mixto en ambos órdenes y con solo ejecutables de Windows. |

Para los siete destinos, generar la configuración y comprobar el comportamiento de cada adaptador
con proveedores simulados, sin credenciales ni inferencia. Distinguir estas pruebas de las que usan
un CLI real. Registrar sistema, arquitectura, destino, caso, resultado y motivo de cada omisión.

**Cierre.** Una PR de prueba que omita el caso del descendiente en Windows o pierda una partición
debe fallar e identificar el caso o trabajo ausente. La omisión de ese caso en macOS y Linux es válida.
Con el caso restaurado, el informe enlaza a su ejecución real.

**Entregado en [#726](https://github.com/Snakeblack/ospec-workflow/pull/726) y [#727](https://github.com/Snakeblack/ospec-workflow/pull/727).** El [informe](../../scripts/ci/platform-coverage.js) reúne los
resultados de Linux, las tres particiones de macOS y las cuatro de Windows. Cada trabajo de Go
comprueba las rutas nativas y la escritura atómica. El [banco de resiliencia](../../scripts/evals/resilience/resilience.test.js)
simula los siete destinos, VS Code solo en modo interactivo. Las pruebas con CLI real cubren Claude y Codex.
El `PATH` usa un sistema de archivos simulado. WSL2 corresponde a E1.212. La [contraprueba](../../scripts/ci/platform-coverage.test.js)
[detectó la falta de la partición 4/4 de Windows y la omisión de `descendant-timeout-inherit`](https://github.com/Snakeblack/ospec-workflow/actions/runs/51924919576/job/160543189703)
en copias independientes. Con los ocho informes originales pasó la validación.

### E1.211 — `marketplace-artifact-verification`

**Antes de publicar, tras E1.210.** Construir una vez los catálogos de Claude y Codex con el Node
incluido y los binarios Go correspondientes. Asociar el paquete al commit y registrar su SHA-256.
Transferirlo conservando permisos y rutas. Cada sistema verifica la huella antes de extraerlo en un
directorio aislado. Las pruebas trabajan en copias y carecen de permisos para publicar.

1. Instalar desde cero, comprobar la versión y ejecutar el CLI y un hook. Verificar por separado el
   binario Go y la alternativa JavaScript. Probar Codex sin un Node externo en el `PATH`.
2. Instalar la versión publicada anterior y actualizar al candidato. Comprobar que conserva la
   configuración del usuario y que se ejecuta la versión nueva.
3. Desinstalar y comparar con el inventario inicial. Deben desaparecer los archivos y registros
   del plugin y permanecer intactas las entradas ajenas.

**Cierre.** Solo el trabajo de publicación puede actualizar `release`. Conserva las comprobaciones
actuales del mismo commit, exige un informe por sistema para esa misma huella y publica su contenido
sin reconstruirlo. Un ensayo con un paquete alterado, un informe ausente o una instalación fallida
debe dejar `release` intacta. En el ensayo correcto coinciden rutas, contenido y modos ejecutables
del árbol publicado y del verificado. La protección de ramas y la firma siguen en E1.28 y E1.89.

**Entregado en [#728](https://github.com/Snakeblack/ospec-workflow/pull/728).** Las PR que cambian
la versión de `package.json` ensayan [el paquete](../../scripts/ci/marketplace-artifact.js) hasta preparar
el commit sin publicarlo. En la [publicación de v2.231.1](https://github.com/Snakeblack/ospec-workflow/actions/runs/51941148107)
los informes de Linux, Windows y macOS identificaron el mismo commit `c13e3eb6` y la misma huella
SHA-256 `edfca5ac7c24fe26f037935536b3e508a1701af548610f83392f1fe15c1c4652`.
El árbol Git publicado en `release` coincidió con el verificado, `cd0986b7490a2f025cd7209662064b00aca33c56`.

### E1.212 — `windows-filesystems-wsl`

**Cada semana y bajo demanda, tras E1.210.** Separar estas pruebas de la ruta habitual de las PR.
Ejecutar desde GitHub Actions y guardar la versión del sistema, el tipo de volumen y los resultados.

- En NTFS y ReFS, comprobar primero el sistema de archivos real de cada directorio. Repetir con
  concurrencia acotada la adquisición y liberación de bloqueos y el reemplazo de paradas y
  transcripciones. Verificar que ningún escritor pierde su bloqueo ni quedan archivos parciales.
- En una distribución que `wsl --list --verbose` identifique como versión 2, ejecutar los casos de
  `PATH` de E1.210 con rutas con espacios. Comprobar qué ejecutable se inició y que el de Windows
  nunca recibió la petición. Si el runner es una máquina virtual, comprobar primero la
  [virtualización anidada](https://learn.microsoft.com/en-us/windows/wsl/faq).

**Cierre.** El informe distingue aprobado, fallido y entorno no disponible. Si falta WSL2 o un
volumen, identificar el requisito pendiente y mantener abierta esa cobertura. Para cerrar la ficha
se necesitan registros nativos de los tres entornos. Una simulación o dos ejecuciones en el mismo
volumen no acreditan esa cobertura.

**Entregado en [#729](https://github.com/Snakeblack/ospec-workflow/pull/729) y [#730](https://github.com/Snakeblack/ospec-workflow/pull/730).** El [flujo semanal y manual](../../.github/workflows/windows-filesystems-wsl.yml)
guarda los resultados en el resumen y en `windows-native`. En el
[ensayo de Windows 2025](https://github.com/Snakeblack/ospec-workflow/actions/runs/51936384417)
sobre `884f7920` pasaron los tres casos de WSL2 y seis de siete en cada volumen. En NTFS y ReFS
falló `stop` con `EPERM` al reemplazar la señal bajo concurrencia. Ahora `requestStop` reintenta
el reemplazo en Windows ante `EPERM` o `EEXIST` hasta completar ocho intentos, sin retirar la
señal anterior.

El [candidato `aa1796f4`](https://github.com/Snakeblack/ospec-workflow/actions/runs/51940209670)
y el [merge `c13e3eb6`](https://github.com/Snakeblack/ospec-workflow/actions/runs/51941173657)
pasaron el mismo ensayo sin modificarlo. En ambas ejecuciones pasaron los siete casos de NTFS,
los siete de ReFS y los tres de WSL2 con Ubuntu 24.04, incluidos los dos órdenes del `PATH` mixto
y el caso con solo el ejecutable de Windows.

<a id="resiliencia-de-las-delegaciones"></a>

### Bloque G. Resiliencia de ejecución y recuperación

El [análisis de las delegaciones](../analysis/2026-12-20-resiliencia-del-harness.md#contrato-compartido-y-recuperación) separa las observaciones del host de las decisiones del CLI. El bloque sigue a E1.176 y se mide en E4.21. Cubre los siete targets con las capacidades reales de cada uno. Los casos de C1–C3 sirven como primeras pruebas del contrato común. El [encaje con las fichas anteriores](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente) delimita qué se reutiliza sin adelantar los tramos aparcados.

### E1.196 — `delegation-outcomes`

- **Orden y garantía.** Abre G tras E1.176. Solo el CLI decide si un resultado satisface una obligación.
- **Contrato.** La [proyección común](../../scripts/lib/delegation-outcomes.js) separa etapa, proceso, código de causa, integridad del resultado y evidencia. Con una revisión, el JSON de `next` y `status` incluye `review_outcome`. Los datos ausentes se mantienen como `unknown` sin reescribir registros. Solo cuenta la evidencia vigente del candidato.
- **Comprobación.** El [corpus local](../../scripts/lib/delegation-outcomes.test.js) distingue en los siete paquetes generados el fallo previo al arranque, el proceso en curso, la cobertura parcial con salida cero, el resultado válido pendiente de registro y el desenlace desconocido. Ninguno concede aprobación. Las observaciones en vivo de cada host se estudian en E1.197.

### E1.197 — `host-capability-report`

- **Orden y garantía.** Tras E1.196. Hacer visible lo que realmente puede acreditar cada host (principio 6).
- **Alcance.** Separar lo declarado por el adaptador, lo observado en la sesión y lo comprobado para la operación. Reutilizar `ospec doctor` y coordinar la matriz con E1.111, E1.163 y E1.183. Consultar solo lo necesario para la tarea.
- **Hecho cuando** la matriz de los siete targets indica fuente y alcance de cada dato. Una instalación detectada sin rastro de ejecución y una capacidad que el host no permite observar no se presentan como verificadas.

- **Comprobación.** `ospec doctor` resume por host el campo de esfuerzo declarado, la instalación de hooks, las señales de sesión y la operación sondeada. `--json` incluye la fuente y el alcance en `capabilities`. Las sondas locales de Claude y Antigravity dejan sin verificar la ejecución en sesión.

### E1.198 — `delegation-recovery`

- **Orden y garantía.** Tras E1.197. Reanudar desde el estado de IDD sin duplicar operaciones, perder trabajo ni crear un segundo registro autoritativo.
- **Alcance.** Aplicar las [decisiones al reanudar](../analysis/2026-12-20-resiliencia-del-harness.md#decisiones-al-reanudar) según rol, etapa e identidad de la petición. Conservar las reglas de pausa, las decisiones vigentes y los límites del linaje.
- **Hecho cuando** las pruebas cubren la interrupción de un trabajador con cambios locales, la denegación anterior al primer lanzamiento, un resultado íntegro antes y después del registro y dos sesiones concurrentes. Si el desenlace es desconocido, se exige reconciliación antes de actuar.
- **Comprobación.** [`ospec next --reconcile`](../../skills/idd/references/delegation.md#resuming-an-interrupted-delegation) contrasta las observaciones del host con el árbol y el estado de IDD al leer. Comprueba el registro en memoria y deja la escritura a la orden habitual. Si falta confirmar que solo una sesión continúa, bloquea la operación.

### E1.199 — `incomplete-review-lifecycle`

- **Orden y garantía.** Tras E1.198, en coordinación con E1.52. Mantener la revisión independiente y la corrección acotada del principio 8.
- **Problema.** Una petición en `reviewing` puede volver a aparecer tras un informe parcial. El estado debe distinguir este caso de una petición aún sin ejecutar.
- **Alcance.** Conservar candidato, generación, revisor, cobertura verificada y pendiente, causa, historial y presupuesto consumido. Distinguir la integridad del informe de la procedencia que acredita el recibo de E1.52.
- **[Decisión](../architecture/decisions/0021-revision-incompleta.md).** `ospec review incomplete` conserva la cobertura parcial junto al linaje y bloquea el reenvío sin congelar hallazgos ni emitir veredicto. En las validaciones se mantiene consumida la corrección, también para los avisos.
- **Comprobación.** Las pruebas reanudan la petición en otro proceso, recuperan la respuesta íntegra de la misma ejecución y comprueban que un sucesor exige cambios en el código revisado y presupuesto disponible.

### E1.200 — `execution-diagnostics`

- **Orden y garantía.** Cierra G tras E1.199. El usuario puede retomar el trabajo sin reconstruir la conversación.
- **Alcance.** `ospec next` y `ospec status` muestran en `execution_diagnostic` la operación, el inicio, la causa, el trabajo conservado y la condición para continuar. La salida de texto se limita a operaciones pendientes o bloqueadas. [La guía de delegación](../../skills/idd/references/delegation.md#interpreting-a-delegation) conserva las decisiones vigentes y distingue `user-decision` de `ospec auto alert`.
- **Comprobación.** Las dos órdenes leen la misma petición y cuentan la cobertura sin copiar informes, credenciales, conversaciones ni código. Solo `next --reconcile` incorpora las observaciones del host durante esa consulta. Una espera larga por sí sola no acredita una denegación ni el inicio del proceso (E1.186 y E1.189).

### El algoritmo: ciclo de descubrimiento guiado por huecos de decisión

```text
fuentes ─► mapa de conocimiento ─► huecos que bloquean decisiones ─► ronda de preguntas (≤ 4)
   ▲                                                                         │
   └──────── registrar: confirmado | supuesto (con disparador) | N/A | diferido (con dueño)
                                   │
                                   ▼
         drivers (atributos de calidad) ─► ADR de arquitectura ─► registro tecnológico ─► herramientas ─► roadmap funcional
```

1. **Fuentes.** Ingerir lo que exista (documentos, repositorios, tickets o un repo brownfield) y marcar cada hecho con su procedencia.
2. **Mapa de conocimiento.** Ranuras agrupadas por dimensión:

   | Dimensión | Ejemplos de ranura |
   | --- | --- |
   | Negocio | Problema, objetivos medibles, restricciones comerciales y legales |
   | Funcional | Actores, journeys prioritarios, capacidades, exclusiones, criterios de aceptación |
   | Equipo | Tamaño, roles, competencias, quién opera en producción, cadencia, estándares y herramientas existentes, restricciones de la organización |
   | Calidad | Escenarios de atributos de calidad priorizados |
   | Arquitectura | Límites, integración, datos, despliegue y seguridad |
   | Tecnología | Stack, licencias y plataforma |
   | Operación | Observabilidad, soporte, backup y restauración |
   | Entrega | Entornos, CI y versionado |

   Cada ranura tiene estado (`desconocido | supuesto | confirmado | N/A | diferido`), fuente y la lista de decisiones que alimenta. El **perfil del proyecto** (prototipo, herramienta interna, producto, regulado o crítico, librería o CLI pública, embebido) decide qué ranuras son obligatorias.
3. **Selección de preguntas (determinista).** `prioridad = impacto en decisiones pendientes × incertidumbre × irreversibilidad × peso del perfil`. Las preguntas se agrupan por tema, como mucho 4 por ronda, cada una con una respuesta recomendada y la opción "no lo sé". "No lo sé" no bloquea: registra un supuesto explícito con su disparador de revisión. El modelo redacta las preguntas en el contexto del usuario (de forma orgánica) y el motor garantiza la cobertura.
4. **Drivers.** Escenarios de atributos de calidad en forma de árbol de utilidad (origen → estímulo → entorno → elemento → respuesta → medida), más restricciones.
5. **ADR de arquitectura.** Cada decisión estructural (descomposición del sistema, estilo de integración, propiedad y consistencia de datos, topología de despliegue, límites de confianza, multi-tenancy, política de evolución de contratos) se registra **sin nombres de productos**: drivers, al menos dos opciones, decisión, consecuencias, *fitness function* y disparador de revisión.
6. **Registro tecnológico.** La elección de stack, librerías y servicios **implementa** uno o más ADR y se justifica con el contexto del equipo, la madurez, la licencia, el coste y fuentes fechadas consultadas en vivo.
7. **Herramientas de calidad.** Estrategia de test, CI, linters y observabilidad, cada una ligada al atributo de calidad o *fitness function* que protege. Se vuelca en `idd/config.yaml`: comandos, TDD y rutas de las señales de impacto (y en `openspec/config.yaml` solo si el proyecto usa el modo SDD).
8. **Roadmap funcional.** Esqueleto andante como primer slice, y decisiones diferidas con su "último momento responsable".

La foundation termina cuando todas las ranuras obligatorias que bloquean el primer slice están confirmadas o diferidas con dueño. No hace falta resolver el futuro entero.

### E2.1 — `knowledge-map-contract`

- **Garantía que protege:** conocer restricciones, límites, atributos de calidad y procedencia antes de tomar decisiones (fila «Conocimiento capturado en foundation»); un hueco de conocimiento no se presenta como un hecho confirmado.
- **Alcance:** esquema del mapa de conocimiento (ranuras, dimensiones, estados, perfiles y relaciones ranura → decisión), su ubicación (estado de máquina fuera de `openspec/`, que es solo del modo SDD; documentos humanos en `docs/`) y el catálogo inicial de ranuras por perfil.
- **Hecho cuando:** los seis perfiles tienen su conjunto de ranuras obligatorias con un ejemplo, y "desconocido" se distingue de "N/A" en el esquema. Fixtures válidos e inválidos verifican estados, procedencia y relaciones ranura → decisión, incluidos supuestos con disparador y diferidos con dueño. Los escenarios de calidad expresan estímulo, respuesta observable y medida cuando el proyecto la haya definido; no inventan presupuestos.
- **Alternativas y límite:** conservar las nueve preguntas actuales evita trabajo pero no cubre el conocimiento objetivo del roadmap. Este ítem entrega solo contrato y ejemplos: el motor y las rondas siguen en E2.2–E2.3, los ADR en E2.4 y su consumo selectivo y comprobaciones ejecutables en E3.1–E3.3. No añade skills por libro ni carga permanente de todos los documentos.
- **Hecho:** el contrato es `ospec-knowledge-map/v1` (`schemas/foundation/knowledge-map/`). Un proyecto guarda el mapa en `docs/architecture/knowledge-map.yaml` (la misma forma; los ejemplos del contrato son JSON). `unknown` y `n/a` son estados distintos. Una ranura obligatoria del perfil no puede quedar en `unknown`. La medida de un escenario solo vale con quien la definió. Hecho con IDD (`idd/archive/2026-10-09-knowledge-map-contract/`).

### E2.2 — `decision-gap-engine`

- **Alcance:** `ospec foundation next` aplica la fórmula de priorización, agrupa por tema y devuelve la siguiente ronda con recomendaciones; `record` persiste respuestas y supuestos.
- **Hecho cuando:** una CLI local, un SaaS pequeño y un producto regulado producen rondas distintas y deterministas a partir del mismo motor, y reanudar no repite preguntas ya respondidas.
- **Hecho:** `ospec foundation next` puntúa cada hueco como impacto × incertidumbre × irreversibilidad × peso del perfil. El impacto es el número de decisiones del catálogo de esa ranura que aún tienen alguna ranura sin responder; la incertidumbre es 1 si está `unknown` o falta; la irreversibilidad es 1; el peso es 2 si la ranura es obligatoria para el perfil y 1 si no; el empate conserva el orden del catálogo. La ronda es solo la dimensión de mayor prioridad, como mucho cuatro ranuras. No repite una ranura ya respondida. Si falta el mapa, `next --profile` calcula la ronda y devuelve la plantilla sin escribir; `record` se niega. El validador de mapa cerrado no cambia. Los perfiles del criterio son `prototype`, `product` y `regulated`. Hecho con IDD (`idd/archive/2026-10-10-decision-gap-engine/`).

### E2.3 — `foundation-discovery-rounds`

- **Alcance:** reescribir la foundation (antes `sdd-foundation`, hoy `foundation`) como capacidad propia, independiente del modo, sobre el ciclo descrito: rondas reanudables, ingestión de fuentes y documentos `docs/product/*`, `docs/architecture/*` y `docs/roadmap*.md` actualizados de forma incremental. Absorbe el diseño de [foundation holística](archive/2026-10-03-arquitectura/harness-foundation-holistic.md) (antes R2.1/R2.4, archivado como insumo).
- **Hecho cuando:** ningún scaffold ni código se genera sin aprobación, y se cumplen los escenarios de aceptación de ese diseño (CLI local, SaaS pequeño, regulado, brownfield, fuente desactualizada y cambio pequeño posterior).
- **Adelanto en v2.118.0 (`idd/archive/2026-10-09-foundation-architect/`):** a petición del usuario, `sdd-foundation` pasa a ser la skill `foundation`, presente en toda instalación (su agente sigue en el paquete SDD como delegado de la ruta, y el dispatcher lee la fase heredada `sdd-foundation`). Pregunta en rondas de cuatro como máximo con respuesta recomendada y supuestos explícitos, registra ADR de arquitectura agnósticos y escenarios de calidad, y propone `idd/config.yaml` con aprobación; el router le envía los proyectos sin código. El contrato del mapa quedó en E2.1 y el motor de rondas en E2.2.
- **Hecho:** la skill `foundation` fija los seis escenarios (CLI local, SaaS pequeño, regulado, brownfield documentado, fuente desactualizada y cambio pequeño posterior) y no escribe scaffold ni código sin aprobación. El brownfield conserva el texto previo, anota la divergencia y propone un delta; no infiere componentes ni escribe un ADR `inferred` (eso es E2.5). Una fuente vieja muestra revisión o fecha y deja en desconocido solo la decisión que depende de ella, sin estado `stale` en el mapa. Un cambio pequeño posterior escribe solo el delta. `cncf-landscape` viaja en la instalación por defecto, se carga solo ante una necesidad de plataforma sin alternativa sustentada o si el usuario lo pide, y no se carga para una CLI local. El lint de ADR sigue en E2.4. Hecho con IDD (`idd/archive/2026-10-10-foundation-discovery-rounds/`).

### E2.4 — `decision-records-model`

- **Alcance:** tres tipos de registro, cada uno con plantilla y lint:

  | Registro | Contenido | Dónde vive |
  | --- | --- | --- |
  | **ADR** de arquitectura | Agnóstico; drivers, opciones, consecuencias, *fitness function*, disparador | `docs/architecture/decisions/` |
  | **TSR** (registro tecnológico) | Implementa uno o más ADR; alternativas y fuentes fechadas | `docs/architecture/technology/` |
  | **DC** (decisión de change) | Decisión de desarrollo de un cambio | Documento vivo del cambio (`design.md` en modo SDD) |

  El lint avisa si la sección "Decisión" de un ADR nombra productos o librerías del stack detectado, o si un ADR no referencia ningún driver. Ocupa el lugar de la skill `architecture-decision-records`, retirada en v2.86.0.
- **Hecho cuando:** los fixtures distinguen un ADR válido, un ADR "tecnológico" (aviso) y una decisión de desarrollo mal clasificada como ADR.
- **Hecho:** el contrato es `ospec-decision-record/v1` (`schemas/foundation/decision-records/`). Los fixtures son JSON de ese modelo. Un ADR válido no produce avisos. La lista de productos acompaña al documento o llega como argumento del lint; si la sección Decision nombra uno, el aviso es `technology-in-decision` y el registro sigue siendo válido. Una DC (`kind: dc`) clasificada como ADR produce `misclassified-development-decision`, también como aviso. Un ADR sin identificador de escenario, restricción o supuesto produce `missing-driver`. Un TSR sin ADR citado produce `missing-adr`; sin fuente fechada, `missing-dated-source`. Foundation sigue escribiendo el registro tecnológico en la sección del technical baseline. Hecho con IDD (`idd/archive/2026-10-10-decision-records-model/`).

### E2.5 — `brownfield-architecture-recovery`

- **Alcance:** al adoptar un repositorio existente (hoy `sdd-baseline`), inferir componentes, límites y dependencias a partir del código y la documentación; proponer **ADRs inferidos** (`status: inferred`) y pistas de atributos de calidad que el usuario confirma o corrige; registrar las divergencias sin sobrescribir.
- **Hecho cuando:** en un repositorio de ejemplo se obtiene un mapa de componentes y ADRs inferidos con evidencia `ruta:línea`.
- **Hecho:** la ruta brownfield de la skill `foundation` (no `sdd-baseline`) escribe `docs/architecture/component-map.yaml` (`ospec-component-map/v1`: componentes, límites, dependencias y divergencias, cada uno con evidencia) y propone ADR `status: inferred` con `evidence`. Confirmado o corregido pasa a `accepted` y conserva la evidencia; rechazado no se escribe y queda como divergencia con `rejected_adr`. Las pistas de calidad son ranuras `assumed` del mapa de conocimiento con fuente `repository`. Con una raíz, una referencia que no existe o pasa del final del fichero rechaza el registro. Sin comando `ospec` nuevo: librería y fixtures sobre `schemas/foundation/component-map/fixtures/sample-repo/`. Hecho con IDD (`idd/archive/2026-10-11-brownfield-architecture-recovery/`).

### E2.6 — `dogfood-ospec-foundation`

- **Alcance:** ejecutar E2.3 y E2.5 sobre este repositorio para producir el brief, el contexto de equipo, los atributos de calidad y unos 10 ADRs de arquitectura de ospec (p. ej. generación multi-target desde una fuente única, OpenSpec en disco como autoridad de estado, algoritmos en el CLI y no en prosa, ceremonia por impacto, cierre ligado a evidencia, memoria sin autoridad). Los 100+ registros actuales de `docs/adr/` se reclasifican como decisiones de change archivadas, con un índice.
- **Hecho cuando:** `docs/architecture/decisions/` contiene solo ADRs de arquitectura y cada uno pasa el lint de E2.4.
- **Hecho:** el lint lee el ADR en Markdown de la plantilla (`parseAdrMarkdown`, REQ-decision-records-007). `docs/architecture/decisions/` tiene 11 ADR `accepted` con evidencia `ruta:línea`, y `scripts/lib/architecture-decisions.test.js` falla con cualquier error o aviso del lint y con un driver que no exista en el mapa de conocimiento o en el technical baseline. La foundation aplicada a ospec deja `docs/product/brief.md` (con el contexto de equipo), `technical-baseline.md`, `knowledge-map.yaml` (perfil `public-library`, cinco escenarios de calidad sin medida) y `component-map.yaml`, con una divergencia: el archivo SDD aún promueve decisiones de desarrollo a `docs/adr/` (E3.1). Los 277 registros de `docs/adr/` se quedan donde están, sin editar, con un índice en `docs/adr/README.md` que los clasifica como decisiones de change archivadas. Hecho con IDD (`idd/archive/2026-10-11-dogfood-ospec-foundation/`).

## Etapa 3 — Conocimiento vivo en cada cambio

**Resultado de la etapa:** cada cambio recibe por referencia solo el conocimiento pertinente, registra sus decisiones de desarrollo donde corresponde y solo modifica la arquitectura cuando de verdad la toca. Es lo que ODD no tiene.

### E3.1 — `change-decisions-and-adr-impact`

- **Alcance:**
  - El documento vivo registra las decisiones del cambio (DC).
  - Cuando la señal de ADR está activa, incluye la declaración de **impacto arquitectónico**: `ninguno | conforma ADR-n | enmienda | sustituye | contradice`. Enmendar, sustituir o contradecir es un gate.
  - El cierre deja de promover decisiones de desarrollo a `docs/adr/`.
  - Una **comprobación de promoción** propone un ADR nuevo o enmendado, con gate del usuario, solo cuando el cambio toca un driver o atributo de calidad, una frontera, un patrón transversal o contradice un ADR. Aprovecha el delta de complejidad de K6d.
- **Hecho cuando:** un cambio en una librería interna no genera ningún ADR, y un cambio que introduce mensajería asíncrona entre módulos propone una enmienda al ADR de integración.
- **Hecho:** `ospec signals --adr <id> --quality <id>` activa `adr-or-quality-attribute` con los ADR de `docs/architecture/decisions/` y los escenarios del mapa de conocimiento que el cambio declara; el CLI rechaza los que no existen. `ospec record impact` declara `none`, `conforms`, `amends`, `supersedes` o `contradicts` por referencia, y los tres últimos abren `adr-amend-or-contradict`. `ospec check` asienta `adr-impact-declaration` cuando el usuario respondió el gate y cada ADR que enmienda o sustituye a otro existe, pasa el lint de E2.4 y lo cita (REQ-idd-020). `ospec next` sugiere, sin bloquear, un ADR cuando el cambio cruza una frontera (contrato público, datos persistentes o seguridad) sin declarar ninguno. Las decisiones de desarrollo se quedan en el documento vivo: `sdd-design` escribe `decisions/dc-NNN.md`, `sdd-archive` emite siempre `adr_promotions: []` y `archive-plan` v1 rechaza un plan con promociones; una transacción preparada antes de E3.1 aún termina su commit. El fixture `architecture-amendment` cubre el caso de la mensajería asíncrona. Desviaciones decididas con el usuario: la señal solo sale de la declaración (derivarla de los componentes es de E3.2) y la comprobación de promoción no usa K6d, que exige nueve dimensiones y un candidato congelado que IDD no produce.

### E3.2 — `knowledge-by-reference`

- **Alcance:** un mapa componente → conocimiento alimenta dos cosas: las referencias que entrega `ospec next` (identificadores de ADR, escenarios de calidad, términos de glosario y restricciones del equipo de los componentes que toca el cambio) y la señal de ADR de E1.3. Nunca se pasan documentos completos. La vigencia de cada referencia es visible: actual, desactualizada o ausente. Absorbe el antiguo R2.2.
- **Hecho cuando:** el cambio recibe solo las referencias pertinentes, y una referencia desactualizada produce un aviso en lugar de usarse como verdad.
- **Hecho:** `ospec-component-map/v2` da a cada componente `paths` (globs) y `knowledge` (`adrs`, `scenarios`, `terms`, `constraints`); la v1 se sigue leyendo sin referencias (REQ-component-map-004). `ospec next` resuelve en cada llamada, desde el plan declarado y el diff, las referencias de los componentes tocados: solo ids, con `current`, `stale` o `absent` y un aviso por cada una no vigente (un ADR `superseded` o con evidencia que ya no resuelve, un slot `assumed`, un escenario o término que falta). `ospec signals` y `ospec check` activan `adr-or-quality-attribute` con los ADR y escenarios vigentes de esos componentes y los registran en `impacts`; lo desactualizado o ausente nunca entra (REQ-idd-021). Un mapa ilegible o inválido es un aviso y no bloquea. El mapa de componentes de ospec pasa a v2 con sus rutas y su conocimiento.

### E3.3 — `fitness-functions-in-check`

- **Alcance:** los ADR y los escenarios de calidad declaran comprobaciones ejecutables (reglas de dependencias entre módulos, presupuestos de rendimiento, comprobaciones de seguridad) que `ospec check` ejecuta como evidencia. Las que no son ejecutables se tratan como checklist explícito con evidencia manual.
- **Hecho cuando:** una violación de frontera declarada en un ADR impide cerrar el cambio, y el error cita el identificador del ADR.
- **Hecho:** cada línea `` - Check: `<orden>` `` de la sección `Fitness function` de un ADR es una comprobación ejecutable (REQ-decision-records-008), y `ospec-knowledge-map/v2` añade a cada escenario de calidad un `fitness` con `checks` o `description`; la v1 se sigue leyendo (REQ-knowledge-map-005). Mientras `adr-impact-declaration` está activa, `ospec check` ejecuta, tras los checks declarados, las comprobaciones de las referencias de `impacts`, leídas de la base del cambio para que el propio cambio no pueda debilitarlas. Cada ejecución queda como run `fitness`; una que falla devuelve la obligación a `pending` con un motivo que cita el ADR o el escenario, la orden y el código de salida, y `ospec close` se niega. Un ADR que el cambio enmienda, sustituye o contradice con el gate resuelto queda exento (REQ-idd-022). Una fitness function sin comprobación es un checklist visible en `next` y `check` que no bloquea el cierre, para no contradecir ADR 0005; `ospec record fitness --evidence` guarda su evidencia manual en `attestations`. Los ADR de ospec declaran ya sus comprobaciones (0001, 0002, 0004, 0005, 0007, 0008, 0009, 0010 y 0011), 0006 gana una regla de frontera real (`scripts/lib/memory-boundary.test.js`: ningún módulo del motor IDD alcanza la detección de memoria) y 0003 queda como checklist manual.

### E3.4 — `team-context-defaults`

- **Alcance:** el perfil de equipo de la foundation sustituye a la escala `solo | team | enterprise` y decide los defaults de entrega, el umbral de review, Strict TDD y la mentoría.
- **Hecho cuando:** dos proyectos con equipos distintos obtienen defaults distintos sin preguntar de nuevo.
- **Hecho:** el perfil de equipo tiene `size` (`solo`, `small`, `multi-team`) y, opcional, `experience` (`junior`, `mixed`, `senior`); los defaults salen de él (REQ-idd-023). Entrega `single-pr`, `ask-on-risk` o `auto-chain` con el presupuesto de 400 líneas; el 4R de SDD queda fuera con `solo` y `multi-team` exige trazabilidad `required`; Strict TDD `false`, `true`, `true` (`tdd_mode` `standard`, `focused`, `strict` en SDD), y `junior` lo activa siempre; mentoría `mentor`, `balanced` o `expert` según la experiencia. El `trust-review` de IDD sigue ligado a `security-boundary` (ADR 0007). Cada modo guarda el perfil en su configuración (ADR 0011): `team:` en `idd/config.yaml`, donde decide `strict_tdd` si la clave falta, y `team:` en `openspec/config.yaml`, donde la `scale:` antigua se sigue leyendo como respaldo. `ospec team [--mode idd|sdd]` es de solo lectura y `ospec next` devuelve `team` con la entrega y la mentoría. El init guard pregunta el perfil una sola vez en lugar de la escala, `sdd-init` materializa los defaults del CLI y el orquestador toma de él la estrategia de entrega y la mentoría sin preguntar; la foundation propone `team:` al entregar la configuración. ospec declara `size: solo` y `experience: senior`. Desviación decidida con el usuario: el gate proponía un único perfil en `idd/config.yaml` para los dos modos y se ajustó para cumplir ADR 0011.

### E3.5 — `knowledge-memory-loop`

- **Alcance:** ADR, TSR, DC y aprendizajes se reflejan en Engram con procedencia y revisión. Al empezar un cambio se recuperan las decisiones previas relacionadas. La memoria nunca es autoridad y su caída no bloquea.
- **Hecho cuando:** un cambio nuevo cita una decisión previa relevante encontrada en memoria y la contrasta con el disco.
- **Hecho:** `ospec close --json` devuelve `records`, derivados solo del cambio archivado: uno por decisión de `change.md` (`knowledge/dc/<change>/<n>`), uno por impacto declarado que enmienda, sustituye o contradice su referencia (`knowledge/impact/<change>/<kind>-<id>`; los `none` y `conforms` se quedan en `state.yaml`, `idd/archive/2026-10-11-trim-knowledge-records/`) y uno por ADR nuevo adjuntado (`knowledge/adr/<NNNN>`), cada uno con título, resumen, ruta de origen, change y fecha; cerrar de nuevo devuelve los mismos (REQ-idd-024). La CLI no lee ni escribe memoria y ningún módulo del motor alcanza su detección (ADR 0006). La skill `idd` carga bajo demanda `references/memory-loop.md`: recuperar una vez antes de listar los open facts, abrir la ruta de cada resultado y citarlo en Decisions como `current`, `stale` o `conflict` (gana el disco y la entrada se vuelve a guardar o se marca obsoleta), guardar los `records` por tema al cerrar y el traspaso del roadmap, que se mueve allí. El addendum de memoria del orquestador SDD guarda las `decisions/dc-NNN.md` archivadas y recupera al empezar un cambio; foundation guarda cada ADR (`knowledge/adr/NNNN`) y registro tecnológico (`knowledge/tsr/<choice>`) (REQ-session-memory-011). Sin memoria, los tres flujos no cambian. El propio cambio cumple el criterio: cita la frontera de ADR 0006 y la separación de modos de ADR 0011, recuperadas de memoria y confirmadas en disco. Hecho con IDD (`idd/archive/2026-10-11-knowledge-memory-loop/`).

### E3.6 — `quality-scenario-fitness`

- **Origen:** [checkpoint de cierre de la Etapa 3](../analysis/2026-10-11-checkpoint-etapa-3.md). El mapa de conocimiento de ospec sigue en `ospec-knowledge-map/v1`, así que sus 5 escenarios de calidad no declaran `fitness`: los cambios los citan como `conforms`, pero `ospec check` no ejecuta nada por ellos.
- **Alcance:** `docs/architecture/knowledge-map.yaml` pasa a v2 y cada escenario declara su `fitness`, con `checks` donde haya una comprobación ejecutable y `description` como checklist donde no.
- **Hecho cuando:** un cambio que declara un escenario con comprobación la ve ejecutarse en `ospec check` como run `fitness`, y los escenarios sin ella aparecen como checklist.
- **Cuándo:** en paralelo con la Etapa 4; no bloquea E4.2.
- **Hecho:** `docs/architecture/knowledge-map.yaml` está en `ospec-knowledge-map/v2`. `deterministic-resume` ejecuta `idd-next.test.js` e `idd-store.test.js`, `target-parity` el test de los fixtures golden (`scripts/configure/cli.test.js`), `guard-fail-closed` los tests de ADR 0008 y `contract-compatibility` los de ADR 0009; `offline-operation` queda como checklist porque ningún test prueba la parte sin red, y la frontera de memoria ya la ejecuta ADR 0006. `architecture-decisions.test.js` fija que el mapa es v2, que cada escenario declara `fitness` y que cada check nombra ficheros que existen. Como `ospec check` lee el fitness desde la base del cambio, el criterio se demostró en un clon con el mapa v2 como base: un cambio que declara `target-parity` y `offline-operation` obtiene el run `fitness` `scenario:target-parity` con exit 0, y `offline-operation` aparece en `fitness.manual` de `next` y `check`. Hecho con IDD (`idd/archive/2026-10-12-quality-scenario-fitness/`).

### E3.7 — `fact-ledger`

- **Resultado del 2026-12-22.** El cierre conserva las respuestas directas de categoría con su origen y componentes. `next --path` ofrece las vigentes antes de abrir el cambio. El retiro exige motivo y obliga a sustituir una cita pendiente. Las respuestas delegadas y sin verificar quedan fuera del índice. Una cita conserva la pregunta obligatoria de alto riesgo.
- **Medición.** En `scripts/evals/bench/arms.test.js`, la segunda sesión de `reparto` cita la decisión F1 sobre el redondeo y pregunta por los pesos. El banco contrasta el índice y el archivo del commit anterior. Las corridas con modelos siguen en el bloque D.

- **Origen:** [auditoría del 2026-10-25](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md). gentle-ai no pregunta nunca. IDD pregunta, pero olvida lo que le contestan.
- **Problema:** la respuesta del usuario se queda en el `state.yaml` archivado de un cambio. El siguiente cambio que toca lo mismo vuelve a preguntar o decide por su cuenta, porque la memoria es opcional y no tiene autoridad.
- **Fila que mueve:** «Preguntas antes de empezar un cambio» y «Conocimiento capturado». El disco sigue mandando.
- **Alcance:**
  - `ospec close` añade las respuestas de `open-facts` a `idd/facts.yaml`, ligadas a los componentes del mapa y con su cambio de origen.
  - Un cambio posterior puede citar `--cite <categoría>=fact:<id>` en lugar de preguntar, y `next` le ofrece los hechos de los componentes que toca.
  - Un hecho se retira con una razón.
- **Targets:** los 7 (CLI y disco).
- **Hecho cuando:**
  - en dos cambios seguidos sobre el mismo componente, el segundo cierra citando el hecho sin preguntar;
  - un hecho retirado deja de ofrecerse;
  - el escenario de dos sesiones de E4.17 lo mide.

### E3.8 — `delivery-branching`

- **Origen:** petición del usuario del 2026-10-25: que el harness ofrezca cómo controlar ramas y PRs, recomiende una opción y explique por qué.
- **Problema:** el perfil de equipo solo decide si una PR grande se trocea (`delivery_strategy`). Nada dice cuántas PRs puede haber en vuelo ni cómo se integra la rama por defecto. En este repositorio, 38 de las últimas 40 PRs tocaron el CHANGELOG, los cuatro manifiestos y el roadmap, y la skill `branch-pr` pedía rebasar ramas que los hooks no dejan reescribir.
- **Alcance:**
  - `delivery.branching` (`serial` o `parallel`) en `idd/config.yaml`. Gana al perfil (`solo` → `serial`; `small` y `multi-team` → `parallel`), y sin ninguno se recomienda `serial`.
  - `ospec team` y `ospec next` (al empezar y al cerrar el cambio) devuelven el valor, su origen, sus motivos y sus reglas. Sin declarar, `next` lo sugiere sin bloquear.
  - Solo es guía: el CLI no lee el estado de git ni de las PRs.
- **Targets:** los 7 (CLI y skills).
- **Hecho cuando:** dos perfiles distintos reciben valores distintos con sus motivos, un valor desconocido se rechaza con `config-invalid` y este repositorio declara `serial`.

### E3.9 — `delivery-release-changelog`

- **Origen:** petición del usuario del 2026-10-25, como el change siguiente a E3.8.
- **Problema:** el flujo IDD no crea ni actualiza el changelog ni propone una release. La skill `gh-release-notes` es un extra opcional (`--with-extras`), está hecha a medida de este repositorio (notas en español sobre su propio `CHANGELOG.md`) y nada del flujo la invoca.
- **Alcance**, que se cierra con el usuario al abrirlo:
  - una opción en `delivery` para el changelog (ruta o ninguno) y la cadencia de release, con recomendación por perfil y sus motivos;
  - `ospec close` devuelve la entrada del changelog derivada del cambio (el tipo da la sección y el resumen la línea);
  - la release (versión, tag y notas) la propone el agente y solo la hace con el OK del usuario.
- **Targets:** los 7.
- **Hecho cuando:** un cambio cerrado deja su entrada en el changelog del proyecto y la release se propone con su versión y sus notas.
- **Decisiones del usuario (2026-10-25, gate `open-facts`, todas las recomendadas):** `delivery.changelog` (ruta o `none`) y `delivery.release` (`per-change`, `batched` o `none`); `solo` recomienda `CHANGELOG.md` y `per-change`, y `small` y `multi-team`, `CHANGELOG.md` y `batched`. El perfil solo recomienda: hasta que se declaren, `next` sugiere sin bloquear y `close` no escribe nada. `close` escribe la entrada (`feature` → `Added`, `bug` → `Fixed`, `refactor` y `docs` → `Changed`; línea `- <summary> (<change-id>)`) una sola vez, y crea el fichero o `[Unreleased]` si faltan. Con `per-change` propone la última versión subida un minor si hay `Added` y si no un patch, nunca un major, con el tag `v<versión>` y las notas de `[Unreleased]`. Este repositorio declara `CHANGELOG.md` y `per-change`.
- **Entregado en v2.153.0:** REQ-idd-025, con REQ-idd-013, REQ-idd-017 y REQ-idd-023. `scripts/lib/idd-changelog.js` deriva la entrada y la release, y `ospec close` la escribe antes de marcar el cambio cerrado, después de toda negativa.

### E3.10 — `archive-retro`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Contar por separado las interrupciones de delegación, las denegaciones, las revisiones incompletas y las preguntas repetidas que consten en el archivo. Usar las categorías de E4.21 y señalar los datos ausentes.
- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md), 4.6.
- **Problema:** las fricciones que se repiten solo salen cuando el usuario las nota o un proyecto audita su `idd/archive/` a mano, como en la auditoría de sinergia del 2026-11-11.
- **Alcance:** una orden que mina `idd/archive/` y las PR del proyecto (gates abiertos varias veces, checks que fallan igual, retracciones, revisiones que bloquean) y propone una retro con lo que se repite, cada cierto número de cambios.
- **Hechos abiertos:** cada cuántos cambios se propone; si lee las PR sin `gh`.
- **Hecho cuando:** sobre el archivo de este repositorio, la retro encuentra al menos una fricción que ya entró a mano en el roadmap.
- **Depende de:** E3.7. Va detrás, por decisión del usuario del 2026-12-19.

## Etapa 4 — Demostrar que es mejor

### E4.1 — `bench-scenarios`

- **Alcance:**
  - Seis escenarios con agentes reales, reutilizando la infraestructura de registro de agentes de K12 (`worker-record`): CLI local, SaaS pequeño, producto regulado, brownfield, librería pública y bugfix.
  - Brazos: el modo SDD actual (línea base, medida antes de E1.6) e IDD.
  - Métricas: defectos escapados, tokens, duración, preguntas (cuántas y cuántas cambian una decisión) e intervenciones humanas. Desde E2 se añaden la cobertura del mapa y la calidad de los ADR, con rúbrica.
  - Los márgenes se declaran antes de ejecutar.
- **Hecho cuando:** el informe es reproducible y su checkpoint habilita o frena E1.6.
- **Decisiones del usuario (2026-10-05):** E4.1 compara modos, así que basta un host: Claude Code en modo headless (`claude -p`), con el plugin construido desde el checkout y un `CLAUDE_CONFIG_DIR` propio del banco, para que ni el `CLAUDE.md` personal, ni los plugins instalados, ni los MCP, ni la memoria entren en la medición. Las preguntas las contesta una persona simulada que conoce hechos ocultos de cada escenario. La línea base usa Sonnet 5.5 con una repetición. Márgenes `bench-margins-1`: IDD no escapa más defectos en total y gasta como mucho el 90 % de los tokens. De K12 no se cablea nada: su forma está atada al kernel retirado (políticas `fixed` y `adaptive-repair-v1`, medidas de fases, efectos y eventos), así que se retira salvo el intervalo por tarea del runner.
- **Entrega:** PRs encadenados: (a) harness, escenarios y márgenes; (b) retirada de lo que queda de K12; (c) corrida de la línea base SDD con su informe. El brazo IDD se ejecuta en E1.6, con su protocolo, antes de cambiar el default.
- **(a) entregado en v2.104.0:** `scripts/evals/bench/` (REQ-bench-001 a 006, spec `bench`). Seis escenarios, uno por perfil, con repositorio semilla, petición, hechos ocultos y checks ocultos de aceptación, de hecho y de regresión. Una entrega de referencia por escenario prueba que los checks pasan con una solución correcta y que la semilla falla la aceptación. El driver materializa la semilla como repositorio git fuera del repositorio de ospec, ejecuta el setup del brazo fuera de la medición, conversa por turnos (`--resume`) hasta que el brazo da el cambio por terminado (en SDD, un change archivado) o hasta el tope de turnos o de coste, y juzga el workspace con los checks ocultos. El record versionado ata cada corrida a host, modelo, build del plugin, persona y corpus, y guarda el SHA-256 de cada transcript; el informe y el checkpoint se recalculan desde él sin llamar a un modelo. El brazo `idd` queda declarado y se niega a correr hasta E1.6.
- **(b) entregado en v2.105.0:** se retira lo que quedaba de K12: `worker-record`, `runner`, `run-manifest` y su esquema (`schemas/kernel/run-manifest/`, REQ-kernel-contract-schemas-033), `cohort`, `obligation-oracle` y `pilot-checkpoint`, con sus tests, el corpus de 22 tareas, los márgenes, las calibraciones y las instantáneas del piloto. El intervalo t por tarea pasa a `scripts/evals/bench/stats.js`. La historia del piloto queda en su [informe](../analysis/2026-10-03-adaptive-pilot-report.md); para reproducirlo hay que usar v2.104.0 o anterior.
- **Corrección en v2.105.1:** la primera corrida de la línea base (`sdd-baseline-1`) se descartó tras su primer escenario. La persona con Haiku declaró haber revelado tres hechos con un simple «Confirmado» y no corrigió un resumen que contradecía uno de ellos. La persona pasa a Sonnet, solo puede declarar los hechos cuyo contenido escribe en su respuesta y compara con sus hechos cada resumen o plan que aprueba. El record y el checkpoint incorporan además la huella del propio harness, para no comparar corridas de versiones distintas.
- **(c) entregado en v2.106.0:** línea base del modo SDD en `scripts/evals/bench/records/sdd-baseline-2.json`, con su [informe](../analysis/2026-10-06-bench-linea-base-sdd.md). Los seis escenarios terminan completos, con los 43 checks ocultos en verde y 0 defectos escapados. Gastan 63,1 M tokens ($37,00, el 91 % en lecturas de caché), 93 minutos y 14 intervenciones, de las que 6 cambian una decisión. Para E1.6, IDD no puede escapar ningún defecto y debe quedarse en unos 56,8 M tokens. Hallazgos del modo SDD: `sdd-init` no escribe `routing:` y `validate-phase` rechazaba entonces toda ruta salvo `freeform` (corregido en v2.106.1, REQ-routing-017), y verify se bloquea esperando confirmar supuestos en la mitad de los escenarios. Queda pendiente para E1.6 decidir si el checkpoint usa más de una repetición: el mismo escenario costó 2,7 veces más en la corrida descartada. Follow-ups del banco: abortar la corrida al agotarse la cuota de sesión del host y no contar como escapados los checks de una corrida con el setup incompleto.
- **Decisiones del usuario tras la línea base (2026-10-06):** la varianza entre corridas (2,7 veces en `cli-local`) supera el margen del 10 % en tokens, así que cada brazo corre **3 repeticiones** por escenario. Los márgenes `bench-margins-2` se aplican a medias por escenario: IDD no puede sumar más escapados medios que SDD, y gasta como mucho el 90 % de sus tokens medios. El veto de checks es estricto: un check que SDD pasa en sus tres repeticiones e IDD falla en alguna obliga a revisar. Los follow-ups del banco se arreglan antes de medir, y el defecto de routing del modo SDD también (v2.106.1), así que la línea base se repite como `sdd-baseline-3`; `sdd-baseline-2` queda como histórico.
- **(d) entregado en v2.107.0:** repeticiones en el banco (record de schema 2, `--repetitions`, medias por escenario en el informe; los records de schema 1 se siguen leyendo), checkpoint con `bench-margins-2`, parada de toda la campaña al agotarse la cuota del host (código 3, sin registrar la corrida cortada) y corridas anuladas en el setup sin juzgar. Queda la corrida `sdd-baseline-3` con su informe.
- **Revisión de presupuesto del usuario (2026-10-06):** sustituye la decisión de tres repeticiones. La cuota disponible no alcanza para esa campaña y se prioriza implementar E1.6 y medir IDD. `bench-margins-3` mantiene el ratio de tokens ≤ 0,9, el margen de escapados de 0 y el veto de regresiones, con **una repetición por escenario y brazo**. En `sdd-baseline-3` se reduce únicamente el número de repeticiones planificadas de 3 a 1: sus tres resultados, métricas, transcripciones y huellas se conservan. Faltan tres corridas SDD y seis IDD para completar la comparación. La pasada anterior sigue como histórico, sin mezclarse con la actual. Es una comparación exploratoria de seis escenarios; una corrida por escenario no mide su variabilidad entre repeticiones. Habilitar el brazo IDD en E1.6 debe conservar la procedencia de los resultados SDD existentes; no se omiten los controles de comparabilidad ni se declara una comparación completa con pares pendientes.
- **Cierre en v2.111.0:** el checkpoint de `idd-2` contra `sdd-baseline-3` da `continue` y habilita E1.6 (d). La calidad de las entregas se compara aparte con `scripts/evals/quality/` (métricas del diff, mutation testing y revisión a ciegas por pares), que lee los workspaces del banco y guarda los diffs, sin tocar el harness.
- **(e) entregado en v2.107.1:** `sdd-baseline-3` completa, con su [informe](../analysis/2026-10-07-bench-linea-base-sdd-3.md). Seis de seis escenarios completos, 43/43 checks y 0 defectos escapados, con 65,7 M tokens ($38,64), 93 minutos y 13 intervenciones, de las que 5 cambian una decisión. Frente a `sdd-baseline-2`, el total sube un 4 %, pero cada escenario varía entre −36 % y +71 %. Para E1.6, IDD no puede escapar ningún defecto y debe quedarse en unos 59,1 M tokens. Con el arreglo de routing, `cli-local` ya no pregunta por la ruta. Hallazgo nuevo: en Claude, `/sdd-new` declara dos argumentos posicionales y parte la petición (`Quiero` como nombre, `poder` como intención); el agente la recuperó, pero queda pendiente de corregir en el comando.

### E4.2 — `head-to-head-gentle-ai`

- **Alcance:** los mismos escenarios con gentle-ai (ODD y RDD), mismo host y mismo modelo. Tabla comparativa publicada en cada tren de releases.
- **Hecho cuando:** existe una comparación publicada con numeradores, denominadores y exclusiones.
- **Decisiones del usuario (2026-10-12):**
  - gentle-ai v4.1.1 compilado desde el tag e instalado en un HOME propio del banco, solo para Claude Code, con `persona`, `engram` y `skills`, las skills de `ecosystem-only` y la persona `neutral`. Sin GGA ni Context7, y con telemetría y autoactualización desactivadas.
  - Engram vacío por escenario.
  - IDD se vuelve a correr con el plugin y el host actuales (`idd-3`), y `sdd-baseline-3` queda como referencia histórica.
  - Sonnet 5.5 y una repetición.
  - Márgenes `bench-margins-6`, con veredicto no bloqueante: IDD no escapa más defectos que gentle-ai y gasta ≤ 1,0× sus tokens.
  - Calidad: métricas del diff y mutation testing, sin revisión a ciegas.
  - La comparación se repite en cada checkpoint de etapa.
- **Hecho en v2.133.0:**
  - **Brazo nuevo `gentle-ai`** (REQ-bench-002, 004, 005 y 006):
    - `bench.js setup-gentle-ai` instala gentle-ai;
    - el agente corre con `HOME` propio y solo con el MCP de engram que registró la instalación;
    - cada workspace tiene su engram;
    - un cambio termina con un commit tras el setup, nada sin commitear fuera de `odd/` y `.atl/`, y todas las tareas ODD marcadas.
  - **Herramienta de calidad:** mide desde el commit `setup` y cuenta `odd/` y `.atl/` como flujo.
  - **Comparación** en el [informe](../analysis/2026-10-12-bench-gentle-ai.md):

    | | gentle-ai | IDD |
    | --- | --- | --- |
    | Escenarios completos | 6 | 6 |
    | Checks ocultos | 41/43 | 43/43 |
    | Tokens | 6,16 M | 2,69 M (ratio 0,437) |
    | Hechos obtenidos del usuario | 6 de 25 | 24 de 25 |

    IDD pregunta antes de editar en los seis escenarios. gentle-ai implementa directamente en cinco y no commitea hasta que se le pide.
  - **Hallazgo:** gentle-ai 4.1.1 carga siempre un `CLAUDE.md` de 82 KB (v4.0.0 medía 17–24 KB).
  - **Se retiran `harness-exception.test.js` y sus fixtures:** el checkpoint de E4.1 se reproduce desde v2.132.1.

### E4.5 — `greenfield-head-to-head`

- **Problema:** E4.2 tuvo efecto techo. Los hechos se deducían del código existente, y el corpus no activó la maquinaria grande de ODD ni de IDD.
- **Alcance:** un escenario mediano desde cero, `todo-spa`: una lista de tareas en un único `index.html` con nueve hechos ocultos (F1–F9). Lo resuelven IDD y gentle-ai en el Antigravity CLI (`agy`) con Gemini 3.8 Flash, para no gastar cuota de Claude. Se mide también la calidad de las entregas.
- **Hecho cuando:** existe un informe con los dos records de tres repeticiones, el checkpoint, el criterio de calidad y sus exclusiones.
- **Resultado (v2.134.0):** [informe](../analysis/2026-10-13-bench-greenfield.md). Checkpoint `revise`: IDD escapa 6,67 defectos de media frente a 6,33 y gasta 0,845 veces los tokens de gentle-ai. Calidad `continue`: mutation score 33,3 % frente a 0 %, y el juez ciego prefiere a gentle-ai en 1 de 3 pares. Con Gemini ningún brazo pregunta. Salen dos mejoras para IDD: controlar la base de `--no-open-facts` y no dar por buena una suite sin tests en una feature.
- **Decisiones del usuario (2026-10-13):**
  - Host `agy` 1.3.3 con `gemini-3.8-flash-high` en los dos brazos; la persona es `claude-sonnet-5-5-medium` servida por `agy`.
  - IDD con ospec instalado para antigravity desde el checkout, sin SDD; recibe el brief tal cual porque el router se carga.
  - gentle-ai 4.1.1 con la misma selección que en E4.2, instalado para antigravity. Necesita tres ajustes de entorno que no tocan su contenido: crear `antigravity-cli/mcp_config.json` antes de instalar (sin él su verificación revierte `GEMINI.md`), registrar su plugin de Engram con `agy plugin install` y copiar sus skills a `.gemini/config/skills`, que es donde las lee `agy`.
  - Corpus aparte, `scenarios-greenfield/`, que no cambia el digest de los seis escenarios. Semilla con README (encargo y contrato del DOM por ids) y `package.json` con `node --test`, sin dependencias. Checks con Chromium headless por CDP, sin dependencias.
  - Tres repeticiones; 30 turnos y 30 M tokens por ejecución, porque `agy` no da coste.
  - Márgenes `bench-margins-7`: IDD no escapa más defectos de media ni gasta más tokens que gentle-ai. Criterio de calidad declarado antes de correr: el mutation score medio de IDD no queda más de 5 puntos por debajo del de gentle-ai, y la revisión ciega (Claude Sonnet 5.5 por `agy`, repetición con repetición y en los dos órdenes) no prefiere a gentle-ai de forma consistente en más de un par. La mutación de un `.html` muta solo sus `<script>` en línea.

### E4.7 — `bench-claims-correction`

- **Problema:** una auditoría externa (OSP-025, media), comprobada contra los records, muestra que el titular «2 frente a 0 escapados» de [la comparación de arneses](../comparacion-arneses.md) no se sostiene:
  - En `gentle-ai-1` e `idd-3`, acceptance (6/6) y regression (11/11) empatan. Toda la diferencia está en los checks `fact`, 24/26 frente a 26/26, que son justo los que premia el gate `open-facts`.
  - Es una sola repetición: 2 fallos frente a 0 sobre 26 hechos da p≈0,49 (Fisher bilateral).
  - No hay escenarios reservados: `idd-1`, `idd-2`, `idd-3` y `gentle-ai-1` comparten corpus (digest `dde01d7028a99154`) e IDD se ajustó sobre él.
  - Hay factores de confusión: solo a gentle-ai se le pide un turno de commit, engram solo se carga en su brazo y el brazo IDD con Claude corre sin el router (`scripts/evals/bench/arms.js`).
  - El ahorro de tokens sí se sostiene: aparece en los seis escenarios y tiene una causa estructural, el `CLAUDE.md` de 82 KB que gentle-ai carga siempre.
- **Alcance:** la comparación de arneses y el [informe de E4.2](../analysis/2026-10-12-bench-gentle-ai.md) muestran el desglose por tipo de check, la significación y los factores de confusión. La conclusión pasa a ser: IDD no es inferior en acceptance ni en regression, es más barato en tokens, y la diferencia en `fact` sale de preguntar, en una muestra exploratoria. No se tocan los records ni el checkpoint `bench-margins-6`.
- **Hecho cuando:** ningún documento publicado da la cifra de escapados de E4.2 sin su desglose y sus límites.
- **Hecho en v2.134.1:** la comparación de arneses desglosa los checks por tipo y explica qué se sostiene. El informe de E4.2 conserva su texto con una nota arriba y gana la [sección 7](../analysis/2026-10-12-bench-gentle-ai.md#7-revisión-del-2026-10-13-osp-025): significación, factores de confusión, la cota del turno de commit (un ratio de ~0,62 aunque ese turno fuera el 30 % de los tokens de gentle-ai) y el router de 15,0–15,3 KB frente a 82 KB. La fila «Escenarios comparados» de este roadmap también se corrige. Hecho con IDD (`idd/archive/2026-10-13-bench-claims-correction/`).

### E4.8 — `non-git-workspace`

- **Problema:** el router mandaba por IDD cualquier cambio de código, también los arreglos del sistema fuera de un proyecto. Fuera de un repositorio git, `ospec record intent`, `record gate` y `signals` funcionaban y creaban `idd/<change>/`, pero `ospec check` fallaba con `not-a-git-repo` después de los gates y del trabajo, y el cambio no se podía cerrar nunca. Caso real: `monitor-pbp-toggle`, un script de `~/.local/bin` y un atajo de Hyprland, abierto en `~/idd/`.
- **Alcance:**
  1. **Router.** Un proyecto es un work tree git cuyo toplevel no es `$HOME` ni `/`. Fuera de uno, un arreglo del sistema o un script suelto se hacen directos, sin cargar nada de ospec. Una petición de construir o cambiar un proyecto carga la skill `idd` para montar antes el repositorio, y si no se sabe cuál de las dos es, se pregunta una vez.
  2. **Montaje del repositorio** (`skills/idd/references/repository.md`, bajo demanda). Se pregunta dónde vive el proyecto: `git init -b main` aquí o en una carpeta nueva `<nombre>/`, recomendada en `$HOME` o en una carpeta contenedora. Nunca hay un `git init` anidado sin preguntar si es un paquete del repositorio o uno aparte. El código existente recibe un commit base solo tras revisar el `.gitignore` y con la aprobación del usuario. `main` solo en los repositorios que se crean; nunca se renombra una rama existente.
  3. **CLI.** `record intent` y `next` se detienen antes de crear nada con `not-a-git-repo`, o con `git-not-found` sin git, y el error lleva un `how` con el siguiente paso. `status` sigue listando los cambios del disco. Un cambio abierto antes del primer commit compara su diff con el árbol vacío.
- **Fuera de alcance:** la raíz desde un subdirectorio (E4.11); un modo sin git con huella por hash de las rutas declaradas, que toca la frescura de la evidencia de E1.18; un comando para abandonar cambios (`~/idd/` lo limpia el usuario).
- **Hecho cuando:** en un directorio sin git, `record intent` y `next` terminan con `not-a-git-repo` y el siguiente paso, sin crear nada en `idd/`; sin git, con `git-not-found`; un `git init -b main` sin commits llega hasta `close`; dentro de un repositorio con commits nada cambia; el router de los 7 targets define el proyecto y el montaje, y el always-on sigue por debajo de 4096 bytes.
- **Entregado en v2.135.0:** cumplido. El always-on sube unos 340 B por target (3625–3957 B, a 139 B del techo de 4096 en Cursor y Antigravity) y la skill `idd` queda a 466 B de sus 12 KiB, dos márgenes que pasan a E4.3.

### E4.9 — `bench-arm-symmetry`

- **Problema:** los factores de confusión de OSP-025 (E4.7) sesgan cualquier comparación nueva, incluida la de E4.6.
- **Alcance:**
  1. **Commit en el brief.** El brief de cada escenario pide a los dos brazos dejar el trabajo commiteado. En IDD, el commit convive con `ospec close`. La persona deja de pedirlo como turno aparte.
  2. **Engram simétrico.** El MCP de Engram se configura en **todos los brazos** (decisión del usuario del 2026-10-13, aclarada el 2026-10-15) y el informe reporta aparte su peso en contexto. La corrida de E4.9 se hizo con la asimetría anterior (solo gentle-ai); la corrección y la repetición de `idd-4` son de E4.6 (OSP-025 / #340).
  3. **Router cargado.** El brazo IDD con Claude carga el router como en una instalación real, igual que en `agy`.
  4. **Informes desglosados.** Los informes del banco desglosan los checks por tipo (acceptance, regression y fact).
- **Coste aceptado:** cambia el digest de los escenarios, así que los records nuevos no se comparan uno a uno con `idd-3` ni con `gentle-ai-1`.
- **Hecho cuando:** existen líneas base nuevas, `idd-4` frente a `gentle-ai-2`, con una repetición, márgenes declarados antes de correr y el desglose por tipo de check. Son la referencia de fricción para E4.6.
- **Decisiones del usuario (2026-10-13):** la frase de commit solo en los seis briefs; IDD termina con el archivo en `HEAD` y el árbol limpio; Engram va en todos los brazos (aclarado el 2026-10-15) y su peso es el tamaño en bytes del MCP, sin restarlo de los tokens; `bench-margins-8` con una repetición, delta 0 y ratio 1, sin calidad. Las corridas van en agy con `gemini-3.8-flash-high` y la persona `grok-4.7-high` por el CLI de Cursor, con tope de 30 M tokens y 30 turnos.
- **Resultado:** [informe](../analysis/2026-10-14-bench-arm-symmetry.md). Corpus `3eed3740a0d6`. Acceptance 5/6 frente a 6/6, regression 11/11 en los dos, fact 18/26 frente a 23/26, escapados 9 frente a 3. IDD gasta 2,29 veces los tokens. El checkpoint `bench-margins-8` da `revise` solo por tokens. Engram MCP: 181 bytes. gentle-ai no necesita un turno de commit aparte. Publicado en v2.137.0. La corrida se ejecutó con Engram solo en el brazo de gentle-ai; la repetición de `idd-4` con Engram en todos los brazos y el registro de `engram_mcp_bytes` quedan en E4.6 (OSP-025 / #340).

### E4.14 — `bench-validation-readiness` (OSP-035, #398; #400, puntos 1 y 2)

- **Problema:** el banco tiene que estar listo antes de la corrida de validación de E4.6.
  - **Brazo Claude sin aislamiento (OSP-035):** v2.146.3 y v2.146.4 cerraron en agy el snapshot de `/home`, la web y los logs de la plantilla, pero el brazo de Claude Code no tiene ninguna de esas barreras. `hosts/claude.js` (`turnArgs`) corre con `bypassPermissions` y sin `--disallowedTools`, así que `WebSearch` y `WebFetch` están disponibles. `bench.js` solo construye el sandbox y la lista `forbidden` para agy, y el HOME de gentle-ai en Claude es persistente: `.claude/projects/` acumula las sesiones de todos los records. Con ese host se midieron `idd-6`/`gentle-ai-3` e `idd-7`/`gentle-ai-4`, que cerraron #342 y sostienen el 2,34× de E4.4/E4.13. No hay prueba de fuga, pero tampoco de que no la haya.
  - **Juez de agy sin reintento (#400.1):** `judgeOnceAgy` falla con «judge returned no verdict» cuando el juez intenta ejecutar una orden en modo plan.
  - **Plantilla en el argv (#400.2):** el detector `workspace-escape` anuló `idd regulated/r3` porque el agente leyó en los argumentos de bwrap la ruta de la plantilla y le hizo un `ls` que falló sin leer nada.
- **Garantía que protege:** la validez del banco que compara IDD con gentle-ai (OSP-011, OSP-026): los hechos ocultos solo llegan preguntando a la persona, en los dos hosts.
- **Alcance, en este orden:**
  1. Escanear los transcripts guardados de todos los records publicados (`scripts/evals/.runs/bench/<record>/**/*.jsonl`) en busca de herramientas web y de rutas que el agente no debería conocer: `.snapshots/`, `scripts/evals/bench/{scenarios,records,checks}`, sesiones de `projects/`, logs de agy y URLs del repositorio público. La salida se anota en los informes de Claude y agy.
  2. `--disallowedTools WebSearch,WebFetch` en `turnArgs`, común a los dos brazos y antes de `--mcp-config`, con test y prueba de humo.
  3. Si el escaneo encuentra algo, los records afectados pasan a `not-comparable` y el brazo Claude se aísla como agy (config por record sin `projects/` y `workspace-escape` sobre el stream-json) antes de repetir. Si sale limpio, ese aislamiento no se hace por si acaso.
  4. Reintentar una o dos veces el juez de agy antes de fallar, y montar la vista de la plantilla bajo un nombre que no sea una raíz prohibida o no exponerla en el argv.
- **Adición por la auditoría del 2026-10-25 ([§2](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md#2-corrección-del-banco-doble-conteo-de-los-tokens-de-idd-en-claude)):**
  5. **Doble conteo de tokens en Claude.** `scripts/lib/headless-session.js` (antes `transcript.js`) suma `result.modelUsage`, que con `--resume` arrastra lo de la sesión anterior. Lo mismo pasa con `result.total_cost_usd`, que el driver del banco también suma turno a turno; el conductor de `ospec auto` ya toma el último valor de cada sesión.
     - Restar lo acumulado, como ya hace `hosts/agy.js`, con un test que reanude una sesión.
     - Recalcular desde las transcripciones los records de Claude publicados y anotar sus informes.
     - Publicar el ratio también en USD y en llamadas por ejecución, y añadir a `margins.json` un umbral de llamadas de protocolo por escenario con objetivo absoluto.
- **Hecho cuando:** el escaneo sale con exit 0 sobre los diez records y su salida está publicada; ninguna corrida nueva de Claude puede usar la web; un fallo transitorio del juez de agy se reintenta; nombrar la ruta de la plantilla sin leerla no anula una ejecución; los records de Claude recalculados coinciden con la suma de `result.usage` por sesión.

### E4.6 — `open-facts-robustness`

- **Problema:** en E4.5, con Gemini 3.8 Flash, IDD no aportó nada sobre el modelo solo ([informe](../analysis/2026-10-13-bench-greenfield.md)):
  - Declaró `--no-open-facts` las tres veces con una base que solo cita el README, y la CLI solo exige que no esté vacía. Los seis defectos que escapan en los dos brazos (F1, F2, F3 dos veces, F4 y F9) solo se obtienen preguntando.
  - Las señales se calculan por rutas: un `index.html` que escribe en `localStorage` y un contrato de selectores en el README solo derivan `always`. La única obligación fue `checks-pass`, y `node --test` sin tests la satisfizo: r1 cerró 464 líneas sin un test.
  - El agente leyó `ospec.js` e `idd-check.js` para saber cómo cumplir las obligaciones.

  La ventaja de IDD en hechos ocultos en E4.2 (26/26 frente a 24/26, exploratoria según OSP-025) venía de preguntar. Con un modelo que no detecta huecos, desaparece.
- **Alcance, por impacto en defectos escapados:**
  1. **`open-facts` por categorías.** En una `feature` que añade código, `record intent` exige cubrir cada categoría (entradas y límites, unicidad y normalización, persistencia y datos corruptos, textos visibles, estado en la URL, accesibilidad y errores) con una `--open-fact` o con una base que cite `ruta:línea` o las palabras del usuario. Rechaza una base que no cite nada. Las preguntas son concretas: nombran el valor, el límite o el formato que hay que decidir, no la categoría.
  2. **Supuestos al cerrar.** El agente declara lo que decidió por su cuenta y `ospec close` lo devuelve para mostrárselo al usuario. Es la red de seguridad cuando el modelo aún no pregunta.
  3. **Tests de verdad.** Una `feature` o un `bug` que añade código de producto sin tocar tests deriva una obligación de tests, y un check que ejecuta 0 tests no es evidencia. La obligación pide tests de valor límite para las entradas declaradas: en E4.2, los mutantes vivos de IDD eran límites sin test (`pageSize === 1`, `page === 1`, `index === -1`).
  4. **Señales por contenido.** `localStorage`, IndexedDB o escrituras a disco activan `persistent-data`; un contrato de selectores o de API en la documentación activa `public-contract`. Se pueden retractar como las demás.
  5. **`next_step.how` autosuficiente,** con el comando exacto, para que el agente no lea el código de la CLI.
- **Hechos abiertos del ítem:** la lista de categorías y si depende del stack; qué cuenta como cita válida; si los supuestos bloquean el cierre o solo se muestran; el umbral de código que exige tests; los patrones de contenido y su tasa de falsos positivos.
- **Validación sin sobreajuste (OSP-025):** antes de tocar IDD se escribe y se congela un escenario greenfield nuevo y reservado, con su brief, sus hechos ocultos, sus checks y su digest registrado. No se ejecuta ni se consulta mientras se ajusta IDD. `todo-spa` sigue siendo el escenario de desarrollo. Congelado el 2026-10-14 como `receta-spa`: digest greenfield `7ce1db3ed2ba5500ec3d60506e5bfac9595afb49929e731089c03a4114224a62` (el default sigue en `3eed3740a0d60661b6724c7884225f575189723fb75b334d8c7377bfe93ad8b4`). El ajuste de este cambio no lo consultó. Márgenes `bench-margins-9`, declarados antes del banco: tres repeticiones; el checkpoint agrega con techo +2 y 10× tokens y la calidad de E4.5; el cierre del ítem lo deciden la media de `todo-spa` (≤ 2) y que `receta-spa` quede por debajo de gentle-ai.
- **Alternativa condicionada: rigor según el modelo.** E4.6 aplica el mismo rigor a todos los modelos. Solo si la repetición con Claude incumple los márgenes de fricción del criterio de hecho, se añade un campo `rigor` en `idd/config.yaml`, estricto por defecto, que el hook rellena en los hosts que exponen el modelo. Sin identificadores de proveedor en las reglas (restricción de E4.4).
- **Depende de** E4.9: las comparaciones usan el banco simétrico. La línea base que existe es `idd-4` frente a `gentle-ai-2` en agy, no una repetición con Claude.
- **Hecho cuando:** con tres repeticiones, márgenes declarados antes de correr y el desglose por tipo de check, `idd-agy-4` frente a `gentle-ai-agy-4` da:
  - en `todo-spa`, una media de escapados de IDD ≤ 2 (gentle-ai escapó 6,33 en E4.5);
  - en el escenario reservado, menos escapados que gentle-ai;
  - sin perder checks de acceptance ni de regression y sin bajar la calidad.

  Repetir E4.2 con Claude frente a `idd-4` (E4.9) no aumenta los mensajes con preguntas en más de uno por escenario ni los tokens en más de un 20 %. Las adiciones de las auditorías (gate de categorías OSP-027, Engram simétrico OSP-025 con la repetición de `idd-4`, calidad y digest OSP-026 y repetición con n ≥ 3 OSP-011) son condiciones previas de estas corridas.
- **Adiciones por las auditorías OSP (2026-10-15, issues #339–#342).** Orden interno: gate primero; después simetría y repetición del banco; después calidad, digest y encuadre; por último la repetición con Claude.
  1. **Gate de categorías (OSP-027 / #339).** Endurecer `idd-facts.js` con validaciones deterministas: una misma cita o fragmento no puede cubrir dos categorías, una línea vacía no es cita, `--open-fact` exige un contenido concreto (p. ej. quoted ≥ 3 caracteres sin espacios) y `parseCite` rechaza líneas vacías; el espejo Go, si lo hay, aplica lo mismo. El CLI registra en `state.yaml` el modo de cierre de cada categoría (`asked` / `cited` / `quoted`) y el record del banco lo lee. Debe ir **antes** de la repetición con Claude, que es una corrida cara.
  2. **Engram simétrico (OSP-025 / #340).** El MCP de Engram se configura en todos los brazos (`arms.js`, `hosts/claude.js`, `hosts/agy.js`), `engram_mcp_bytes` va en el record de cada brazo y el checkpoint rechaza records asimétricos; `idd-4` se repite con Engram **antes** de la comparación en Claude; la asimetría sale de la lista de confusores de `margins.json` y `docs/comparacion-arneses.md`; los informes guardan tokens por turno. Decisión del usuario del 2026-10-13, aclarada el 2026-10-15; el texto de E4.9 se corrige en este documento.
  3. **Validez y procedencia (OSP-026 / #341).** El par lleva `scripts/evals/quality` (también en la repetición con Claude) y el checkpoint falla si falta el resultado de calidad declarado en los márgenes; `plugin_digest` reproducible (rutas relativas al plugin, sin el binario, commit SHA y versión real en el record); la autoría de `receta-spa` queda coherente en todos los artefactos; el README y `docs/benchs/bench-idd-vs-gentle-ai*.md` corrigen el encuadre (p≈0,49 no es victoria) y declaran la asimetría de Engram.
  4. **Rigor de la repetición (OSP-011 / #342).** `repetitions` por defecto 3 en head-to-head, con n e IC en el informe; un head-to-head con n < 3 declara la calidad como no concluyente; la repetición en Claude usa brazos simétricos, la calidad del par y procedencia reproducible; al menos un escenario reservado escrito y congelado fuera del cambio que se evalúa.
- **Progreso (v2.138.0):** hecho con IDD (`idd/archive/2026-10-14-open-facts-robustness/`) y medido en agy. [Comparación](../benchs/bench-idd-vs-gentle-ai.es.md). Corpus greenfield `7ce1db3ed2ba`, márgenes `bench-margins-9`, tres repeticiones. `idd-agy-4` frente a `gentle-ai-agy-4`: escapados 14 frente a 8 de media, acceptance 15/15 y regression 6/6 en los dos, tokens 2,81 veces, checkpoint `continue`. En `todo-spa` la media de IDD es 2 (gentle-ai, 6,33) y en `receta-spa`, 6 frente a 7,67, una ventaja que depende de una sola repetición. **Falta** la repetición con Claude frente a `idd-4`, con sus propios márgenes declarados antes de correr; por eso el ítem sigue `pending`.
- **Avance (v2.142.2, `open-facts-gate-hardening`, paso 1 de las adiciones, OSP-027 / #339):** dos categorías no comparten la misma `ruta:línea` ni el mismo fragmento de `--request`; una línea citada necesita una letra o un dígito; el texto entre comillas de una pregunta cuenta con 3 caracteres o más sin espacios. Decisiones del usuario del 2026-10-21: unicidad estricta, una cabecera como `# demo` sigue valiendo y una pregunta de una palabra (`¿cosa?`) también. El modo de cierre (`asked` / `cited` / `quoted`) se deriva de `facts.coverage` sin campo nuevo en `state.yaml`; el record del banco lo recoge en la misma subida de esquema que #340 y #341, y #339 se cierra entonces.
- **Avance (v2.143.0, `bench-symmetry-validity`, pasos 2 y 3 de las adiciones, OSP-025 / #340 y OSP-026 / #341, solo código y docs):** los brazos ospec (`idd`, `sdd`) llevan Engram en Claude y en agy, con el binario del HOME de gentle-ai del host y el `engram setup <agent>` de upstream: MCP y protocolo, que en Claude incluye el plugin `engram@engram` con sus hooks (decisión del usuario del 2026-10-21). El record pasa a schema 3: `repo_commit`, `host.engram_mcp_bytes` obligatorio, tokens por turno del agente y `open_facts` con el modo de cierre de cada categoría (esto cierra la parte de #339). El checkpoint da `not-comparable` si un brazo corrió sin Engram, y `quality-missing` si los márgenes declaran calidad y falta el resultado del par. `plugin_digest` en agy lee el HOME como `~` y deja fuera los binarios. En Claude, el agente, la persona y el juez de calidad pasan a `claude-haiku-5-5` por defecto (decisión del usuario del 2026-10-21; agy no ofrece Haiku). README y `docs/benchs/` declaran la calidad como no demostrada, la asimetría de Engram y que `receta-spa` se escribió en la misma sesión. Por eso `idd-agy-4` frente a `gentle-ai-agy-4` deja de ser comparable. **Falta** la corrida: repetir `idd-4` con Engram en todos los brazos y recoger la calidad del par. #340 y #341 siguen abiertos hasta entonces.
- **Márgenes de la repetición de `idd-4` (2026-10-21, `bench-margins-10`, declarados antes de correr):** decisiones del usuario: la repetición va en Claude Code con Haiku (agente y persona) y una repetición, sobre el corpus por defecto `3eed3740a0d6`, con los dos brazos nuevos (los workspaces de `gentle-ai-2` ya no están). Escapados `max_mean_delta` 0 y tokens `max_total_ratio` 1, como `bench-margins-8`, y el criterio de calidad de E4.5. Con n = 1 el veredicto es exploratorio y no bloquea nada; la repetición vinculante es OSP-011 (#342).
- **Resultado de la repetición (v2.144.0, [informe](../analysis/2026-10-21-bench-claude-haiku.md)):** `idd-6` frente a `gentle-ai-3` (gentle-ai 4.2.0), con engram 3.5.1 y 140 bytes de MCP en los dos brazos. Escapados 3 frente a 9, fact 24/26 frente a 18/26, acceptance 5/6 en los dos y regression 11/11. IDD gasta 2,61 veces los tokens (10,2 M frente a 3,9 M). El checkpoint `bench-margins-10` da `revise` por tokens y por `bugfix/invalid-page-size`, y la calidad da `continue`: mutation score del 89,6 % frente al 98,4 %, y la revisión ciega prefiere a IDD en 5 de 6 pares. Antes hubo que sacar `.ospec/` de git (`ospec-dir-ignored`, REQ-hooks-028). El commit `setup` del banco versionaba la traza que el hook Stop reescribe en cada turno, y el brazo IDD en Claude no podía dejar el árbol limpio. El primer `idd-5` se descartó y el segundo queda de referencia, con engram 3.4.0. Esto cierra #340 y #341. **Falta** #342 (n ≥ 3 y corpus reservado); el ítem sigue `pending`.
- **Preparación de #342 (v2.145.0, `bench-margins-11`, declarados antes de correr):** decisiones del usuario del 2026-10-21. `bench.js run` hace tres repeticiones por defecto, y `--repetitions 1` queda para pruebas rápidas. Con menos de tres repeticiones por escenario, el checkpoint declara `Inconclusive` (`conclusive: false`) sin cambiar `continue`/`revise` ni el código de salida, y el informe da el IC 95 % del ratio de tokens por escenario. El corpus `reserved` tiene un escenario, `salas` (reservas de salas, perfil `saas-small`, digest `bba3c8d0b72e6e2a339f100784270ff138a4763f7d6c7c828d2d878e9d585ff3`, ids distintos del corpus por defecto). Se escribió y congeló en un cambio que no toca IDD. `bench-margins-11` toma los umbrales de `bench-margins-10` con tres repeticiones, sobre el corpus por defecto y el reservado, en Claude con Haiku y Engram en los dos brazos. **Falta** la corrida (36 + 6 ejecuciones) y su informe; el ítem sigue `pending`.
- **Resultado de #342 (v2.146.0, [informe](../analysis/2026-10-22-bench-claude-n3.md)):** `idd-7` frente a `gentle-ai-4` en el corpus por defecto y `idd-7-reserved` frente a `gentle-ai-4-reserved` en `salas`, con ospec-workflow 2.145.1, gentle-ai 4.2.0, engram 3.5.1 en los dos brazos y tres repeticiones. Escapados 4,67 frente a 1,67 sumando medias (14 frente a 5 en 18 ejecuciones), fact 64/78 frente a 74/78, acceptance 18/18 frente a 17/18 y regression 33/33. En `salas`, 1 1 1 frente a 0 0 0 y fact 9/12 frente a 12/12. Sobre los siete escenarios, la prueba exacta de permutación de signos da p≈0,13: no es significativo. IDD gasta 2,34 veces los tokens (IC 95 % del ratio por escenario: 1,67 a 3,13) y 2,84 veces en `salas`. Los dos checkpoints `bench-margins-11` dan `revise` por tokens; el del corpus por defecto, también por tres regresiones de una sola repetición, y la calidad por márgenes estrechos (la revisión ciega prefiere a IDD en 15 de 18 pares y en 3 de 3 en `salas`). Antes hubo que compartir el login de Claude con la persona (v2.145.1): el agente refrescaba el token en su copia de la configuración y la persona se quedaba sin login, así que el primer intento de `idd-7` se descartó. Esto cierra #342 para Claude. La repetición con n ≥ 3 en agy, la persona que da indicaciones técnicas fuera de sus hechos y el gate `open-facts` que acepta citas que no zanjan nada van a issues aparte; el ítem sigue `pending`. La persona queda corregida en v2.146.1 (#389): contesta solo con el contenido de sus hechos o cede a la recomendación sin matizarla, y solo un hecho la hace desviarse.
- **Resultado de #388 (v2.147.0, [informe](../analysis/2026-10-23-bench-agy-n3.md)):** `idd-agy-6` frente a `gentle-ai-agy-6` en el corpus por defecto e `idd-agy-6-reserved` frente a `gentle-ai-agy-6-reserved` en `salas`, en agy 1.4.5 con `gemini-3.8-flash-high`, persona `claude-sonnet-5-5-medium`, ospec-workflow 2.146.4, gentle-ai 4.2.0, engram 3.5.1 en los dos brazos y tres repeticiones, con `bench-margins-11`. Escapados 9 frente a 7 sumando medias (27 frente a 21 en 18 ejecuciones), fact 54/78 frente a 59/78, acceptance 15/18 frente a 16/18 y regression 33/33. En `salas`, 3 3 3 frente a 1 1 3. Sobre los siete escenarios, p≈0,25: no es significativo. IDD gasta 2,63 veces los tokens (IC 95 % del ratio por escenario: 1,91 a 3,75) y 1,46 veces en `salas`. Los dos checkpoints dan `revise`: el del corpus por defecto por tokens, por dos regresiones de una repetición y por la revisión ciega (gentle-ai preferido en 3 pares, IDD en 9; mutation score 78 % frente a 92,5 %), y el de `salas` por tokens y por el mutation score (89,6 % frente a 78,3 %, con la revisión ciega a favor de IDD en los 3 pares). Con Gemini, IDD pregunta una sola vez en 21 ejecuciones, y en otras tres resuelve él mismo el gate `open-facts` con `--source user` y una respuesta que nadie dio. Una de ellas produce la regresión `bugfix/page-below-one` (#343, #399). Antes hubo que tapar `/home` en el sandbox (v2.146.3) y bloquear la web de agy (v2.146.4). Los dos intentos anteriores se pararon y sus records se descartaron. Esto cierra #388; los follow-ups del banco van a #400. La decisión sobre el gate (#390) queda para después; el ítem sigue `pending`.
- **Avance (v2.147.1, `agy-skipped-question-gate`, #399):** sin interfaz, `ask_question` de agy devuelve «User Skipped» y el agente lo registraba como respuesta del usuario. La skill IDD termina ahora el turno con las preguntas ante una respuesta saltada, vacía o por defecto. El banco marca en `open_facts.self_answered_gates` los gates resueltos con `--source user` en una ejecución sin ningún turno de la persona, y la ejecución sigue juzgada. Falta medirlo en la corrida de validación de E4.6.
- **Avance (v2.148.0, `idd-feature-asks-once`, #390, y `cli-self-explaining-how`, #400):** con los records `idd-7` e `idd-agy-6`, las features que cerraron `open-facts` solo con citas escaparon en 10 de 17 ejecuciones, y las que preguntaron, en 1 de 21. Las líneas citadas casi nunca contienen el valor, así que no se filtran por su texto. Decisión del usuario del 2026-10-23: una feature necesita al menos un `--open-fact`, y las citas siguen valiendo para el resto de categorías. Los estados guardados siguen siendo válidos. El criterio de #390 pasa a «como mucho un turno más de la persona por feature». Además, `ospec --help` lista las categorías y la regla, y el `how` de `contract-spec-and-test` nombra los patrones de contrato del proyecto o propone `contracts.documents` (en agy, el 38 % y el 29 % de las lecturas del código del CLI). Falta medir en la corrida de validación el efecto en preguntas, escapados y tokens.

### E4.10 — `greenfield-foundation-hint`

- **Problema:** en E4.5, el router de `agy` decía que un proyecto sin código empieza con la skill `foundation`, y Gemini lo ignoró. La CLI no detecta un proyecto vacío: no hay nada en `idd-next`, `idd-record` ni `idd-signals`, así que la regla solo existe como texto.
- **Alcance:** cuando no hay código fuente más allá de manifiestos o un README, ni `docs/product` ni `docs/architecture`, `ospec next` y `record intent` devuelven una sugerencia no bloqueante de `foundation`. La skill `idd` se la ofrece al usuario como opción.
- **Banco:** antes de medir, se ajusta el setup greenfield del brazo IDD, que hoy crea `idd/config.yaml`, y se fija cómo responde la persona a las rondas de foundation. Se mide después de E4.6 para no mezclar su efecto con el de las mejoras de `open-facts`. Ayudaría con F3 y F9 de `todo-spa`, no con F1, F2 ni F4.
- **Hechos abiertos:** qué cuenta como código fuente; si la sugerencia se repite tras rechazarla; cómo responde la persona.
- **Hecho cuando:** en `todo-spa` y en el escenario reservado de E4.6, IDD ofrece foundation antes del primer cambio, y el efecto en escapados y tokens se reporta frente al resultado de E4.6. En los seis escenarios con código no aparece la sugerencia.
- **Avance (v2.160.0, `greenfield-foundation-hint`):** respuestas del usuario del 2026-10-27, las recomendadas. Mientras ningún fichero del proyecto que git ve (versionado o sin versionar y no ignorado, fuera de `idd/` y `.ospec/`) es código de producto o test, como lo clasifican las señales, y no hay nada bajo `docs/product/` ni `docs/architecture/`, `ospec next` lleva la sugerencia `foundation`. Sale solo antes de construir: sin cambio abierto, y en un cambio cuyo paso es `resolve-gate` o `declare-plan`; `record intent` la devuelve en su `next`. No cambia el paso ni el código de salida, no guarda el rechazo y desaparece en cuanto hay código; si git no puede listar los ficheros, no hay sugerencia ni error. La skill `idd` la ofrece una vez, como opción, desde `references/architecture.md`. Un test comprueba que sale en `todo-spa` y `receta-spa` y en ninguno de los siete escenarios con código. **Falta** el setup greenfield del brazo IDD, la respuesta de la persona a las rondas de foundation y la medición tras E4.6; el ítem sigue `pending`.

### E4.11 — `workspace-root-resolution`

- **Problema:** la raíz de un cambio es `--root` o el directorio actual (`scripts/ospec.js`), no el toplevel del repositorio. Desde un subdirectorio, `idd/` se crea en ese subdirectorio.
- **Alcance:** primero un análisis de casos: monorepos, una carpeta con varios microservicios, microfrontends, soluciones .NET con varios proyectos NuGet y submódulos. La regla de raíz se fija después, sin cambiar lo que ya funciona en un repositorio de un solo proyecto.
- **Hecho cuando:** el análisis queda publicado con la regla elegida y sus casos, y la regla tiene tests por caso.

### E4.3 — `context-budget-ratchet`

- **Alcance:** los techos de E0.0 bajan en cada release que reduce contexto, y nunca suben sin una justificación registrada. Desde el [checkpoint de cierre de la Etapa 3](../analysis/2026-10-11-checkpoint-etapa-3.md), también fija un techo medido por target para router más protocolo IDD (15,0–15,3 KB en v2.131.1, objetivo ≤ 16 KB) y otro para la carga con las referencias bajo demanda (17,3–17,6 KB con `memory-loop.md`), y recupera margen antes de que el protocolo vuelva a crecer: la skill `idd` está a 617 B del techo de 12 KiB de `idd-protocol.test.js`.
- **Adiciones por las auditorías (2026-10-15, #338 y #347):**
  - **OSP-009 / #338:** `measure-context-baseline.js --update` rechaza cualquier subida de `agent_read_bytes.<agente>` u `orchestrator_bytes` sin `--allow-growth <agente> --reason "<motivo>"`, y el motivo queda escrito en el JSON; además, un presupuesto absoluto separado (`scripts/fixtures/context-budget.json`) que `findRegressions` comprueba. Tests: subida sin flag → exit 1; con flag → registra el motivo; presupuesto superado → regresión informada. El embebido por secciones de `agent-embed.js`, las variantes de `sdd-apply` y el `validate-phase` por hook siguen aparcados con SDD.
  - **OSP-028 / #405 (antes en #347):** junto con E1.29, mover a `skills/idd/references/` el detalle de las 7 categorías de hechos y el texto de procedencia de OSP-010 (E1.29), dejar en `SKILL.md` solo el enlace, y medir en CRLF con margen ≥ 1 KiB en `idd-protocol.test.js` (la skill quedó a 42 B del techo y el límite rompió 7 tests en Windows).
    - **Hecho el 2026-10-23 con E1.29:** la skill medía 12 278 B en CRLF (10 B de margen). Pasan a `references/` el detalle de arquitectura (`architecture.md`), las 7 categorías (`open-facts.md`) y la procedencia (`approvals.md`), y queda en 11 074 B (1 214 B de margen). El techo del test sigue en 12 KiB: bajarlo es el ratchet de E4.3.
- **Respuestas del usuario (2026-10-28, gate `open-facts`, las recomendadas):**
  - Todas las métricas del techo exigen `--allow-growth <métrica> --reason "<motivo>"` al subir, no solo agentes y orquestador: *always-on*, orquestador, skills, listado, cada agente y las tres nuevas del flujo por defecto. El permiso nombra la métrica y vale en todos los targets donde sube. Un target o un agente nuevo cuenta como subida. Un permiso sin motivo o para una métrica que no sube es un error de uso.
  - El presupuesto absoluto se mide en bytes LF, como la línea base: *always-on* ≤ 4096, router más protocolo IDD ≤ 16 000, con `memory-loop.md` ≤ 18 000 y cada agente ≤ 16 000. Ningún permiso lo salta.
  - El motivo se acumula en `growth` dentro de `ospec-context-baseline/v1`, y un techo por encima de lo medido es una regresión que pide `--update`.
  - `Project checks` pasa a `references/checks.md` y `Several services or repositories` a `references/repository.md`. El test conserva 12 KiB en CRLF como tope absoluto, porque bajarlo a 11 KiB dejaba unos 300 B de margen, y el tamaño de la skill pasa a ser un techo del ratchet.
- **Entregado en v2.164.0:** `scripts/lib/context-baseline.js` mide por target la skill `idd`, router más protocolo IDD (14,0–14,3 KB) y lo mismo con `memory-loop.md` (16,9–17,3 KB), y `findRegressions` informa del techo superado, el que falta, la holgura y el presupuesto. `--update` rechaza con código 1 una subida sin permiso y con código 2 un permiso mal usado. La skill `idd` pasa de 12 236 a 10 844 B en CRLF (1 444 B de margen), y el `--update` del cambio elimina la holgura de los techos (284 B de *always-on* en Claude y 19–81 B en los revisores). Fuera de las respuestas del gate, cada entrada de `growth` lleva la versión de `package.json` al medir, así que las tres de las métricas nuevas dicen 2.163.0, y el script acepta rutas, medida y versión inyectadas para que sus tests no toquen los ficheros versionados.

### E4.4 — `execution-resource-experiment`

- **Problema y garantía:** E4.1 comparó modos con host y modelo fijos; no demuestra que variar modelo, reasoning effort o delegación reduzca el coste manteniendo las garantías. Este ítem mueve las filas «Escenarios comparados» y «Contexto del flujo por defecto» solo si obtiene evidencia, y preserva las obligaciones IDD.
- **Reutilización:** `scripts/evals/bench/bench.js` ya admite `--model`, `--effort`, `--scenario` y `--repetitions`, con registros de identidad, checks ocultos y métricas. `models.yaml` sigue como configuración canónica de tiers por target. El checkpoint entre modos exige modelo y effort iguales: no se relaja ni se usa para declarar superioridad de una estrategia de recursos.
- **Primer experimento:** A, configuración habitual sin delegación adicional; B, mismo modelo variando únicamente effort, solo en un host que lo soporte. `bugfix` y `saas-small`, una repetición por escenario y estrategia: cuatro ejecuciones exploratorias. Fijar antes host, versiones, build, modelo, persona, instrucciones, herramientas, corpus, checks, valores de effort y presupuesto; alternar el orden A/B. El análisis separado reutiliza los registros sin añadir un router al producto.
- **Medición:** corrección, regresiones y defectos escapados; tokens y coste total hasta una entrega válida, incluido setup, persona, caché, revisores y correcciones; latencia, reintentos e intervenciones. Delegaciones y transferencia/integración de contexto se miden cuando el host exponga datos; lo no observado figura como desconocido. Mantener aceptación independiente y versión anterior funcional; un cierre declarado sin estado válido no cuenta como entrega.
- **Criterio previo y repetición:** acordar el beneficio mínimo y el presupuesto antes de correr, sin inventar un objetivo de rendimiento. Veto a nuevos defectos, regresiones o incumplimientos de contratos y reviews exigidos. Si la señal justifica continuar y hay presupuesto, repetir ambos escenarios con tres repeticiones por estrategia (doce ejecuciones nuevas); la muestra inicial no permite declarar superioridad general.
- **Siguiente alternativa, condicionada:** probar selección de modelos con effort fijo solo si procede; después delegación selectiva para trabajo independiente con ventaja concreta. Combinar dimensiones únicamente cuando sus ensayos individuales lo justifiquen. Respetar preferencias, capacidades disponibles y degradación explícita; funcionar con un solo modelo. No añadir identificadores de proveedor a reglas de negocio ni una segunda clasificación de impacto.
- **Hecho cuando:** un informe reproducible declara condiciones, muestras, numeradores, exclusiones y costes completos, y decide entre no implementar, optimización mínima, routing ligero u orquestación avanzada. Adoptar solo una mejora con beneficio medido y coste de mantenimiento aceptable; descartar o revertir si añade más complejidad que valor. No implementar sigue siendo una conclusión válida.
- **Decisión del usuario (2026-10-22): el primer experimento mide la delegación, no el effort.** Sustituye al primer experimento de arriba, tras el banco de #342: el turno de construcción gasta unos 1,4 M de los 1,66 M tokens de una ejecución IDD (unos 31 turnos de modelo frente a 18 de gentle-ai), y preguntar, que es lo que da la ventaja, solo unos 250 k ([informe](../analysis/2026-10-22-bench-claude-n3.md)).
  - **Brazos:** `idd`, todo en el hilo principal con Sonnet, frente a `idd-worker`, con Sonnet en el hilo principal (intención, `open-facts`, gates, review y `close`) y un worker Haiku que construye con los hechos ya resueltos. La persona sigue en Haiku. Es una excepción a la regla de correr el banco solo con Haiku: el ahorro solo aparece con un principal caro y un worker barato.
  - **Prototipo solo en el banco:** el brazo `idd-worker` lleva la instrucción de delegar en su configuración. No cambia el producto ni añade un router.
  - **Escenarios:** `brownfield`, `bugfix` y `salas`, donde IDD aporta frente a gentle-ai, con tres repeticiones por brazo.
  - **Medición:** escapados, regresiones y calidad del par, y el coste en dólares además de los tokens, porque con modelos distintos los tokens no son comparables. También las paradas del worker que el hilo principal tuvo que contestar.
  - **Márgenes, declarados antes de correr:** el worker no escapa más ni baja la calidad, y cuesta menos en dólares. El margen de coste necesita un campo nuevo en `margins.json`.
- **`models.yaml` ya no es la configuración de modelos por target (E4.12, v2.151.0):** cada usuario asigna sus modelos a los tiers.
- **Premisa por recalcular ([auditoría del 2026-10-25](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md#2-corrección-del-banco-doble-conteo-de-los-tokens-de-idd-en-claude)):** los 1,4 M de 1,66 M del turno de construcción y el 2,34× salen del conteo acumulado de Claude. Se recalculan con E4.14 antes de declarar los márgenes del experimento.

### E4.12 — `user-model-map`

- **Problema:** `models.yaml` fija nombres de modelo por host que caducan. Hay commits solo para actualizarlos («model update», «renombrar familia gpt-5.6 a gpt-6», bindings de Cursor), y ya hay entradas caducadas: el catálogo de OpenCode lista `anthropic/claude-haiku-4-5`, y en OpenCode `cheap` y `default` apuntan al mismo modelo. En OpenCode los modelos dependen además de los proveedores de cada usuario, así que ospec no puede conocerlos.
- **Decisión del usuario (2026-10-22, opción A):** ospec deja de mantener nombres de modelo.
  - Los tiers `cheap`, `default` y `premium` siguen siendo la única etiqueta que usan las reglas, sin identificadores de proveedor.
  - Solo se traen los alias que el host resuelve a la última versión (en Claude, `haiku`, `sonnet` y `opus`).
  - En el resto de hosts (Codex, Copilot y VS Code, OpenCode, Cursor), el usuario asigna sus modelos a cada tier al instalar o la primera vez que se necesitan, y la asignación se guarda en su configuración.
  - Un tier sin modelo asignado no se ofrece: el agente hereda el modelo de la sesión, como hoy hace `model-resolver.js` con un hueco.
- **Alcance:** vale para los agentes que ya existen (reviewers y agentes SDD) aunque E4.13 no llegue a hacerse. El catálogo de `models.yaml` desaparece o queda como sugerencia con la fecha en que se comprobó.
- **Hechos abiertos:** dónde vive la asignación (configuración del usuario o `idd/config.yaml` del proyecto); si se pregunta al instalar, en el primer uso o en los dos; qué pasa con las instalaciones que ya tienen modelos fijados; si `fable` entra como alias de un tier; cómo se ve y se cambia la asignación después.
- **Hecho cuando:** una instalación nueva en Codex, OpenCode y Cursor no escribe ningún nombre de modelo que no haya elegido el usuario, en Claude usa solo alias, y un tier sin asignar degrada a heredar sin error. Un test lo comprueba por host.

### E4.13 — `worker-delegation`

- **Propuesta del usuario (2026-10-22):** según lo que pida el cambio, el modelo principal ofrece que el trabajo duro lo haga un worker con el modelo adecuado, recomendado y justificado, y el usuario siempre elige. No es automático.
- **Encaje con los principios**, como quedó acordado:
  - El impacto lo sigue derivando la CLI de lo que toca el cambio (ADR 0004). El modelo solo aporta la dificultad, y la dificultad solo decide a quién se delega, nunca las obligaciones. No es una segunda clasificación de impacto.
  - La recomendación nombra tiers, nunca modelos (E4.12).
  - El hilo principal conserva todo lo que toca al usuario: intención, `open-facts`, gates, aprobaciones, review y `close`. Ningún subagente pregunta al usuario. En Claude Code, `AskUserQuestion` se elimina de los subagentes, y las reglas de ospec ya lo prohíben.
  - El worker solo construye. Ante un gate o una pregunta nueva (por ejemplo, cuando `ospec check` deriva una señal del diff), se para con `status: blocked`, el hilo principal pregunta y lo reanuda con la respuesta, donde el host lo permite (`SendMessage` en Claude). Es el patrón de los agentes SDD.
  - Las evidencias de IDD no dependen del modelo: la CLI registra los runs del worker igual que los del hilo principal.
- **Decisiones del 2026-12-08** (al replantear los hechos abiertos, el usuario eligió todas las recomendadas):
  - Decide el CLI y no se pregunta en cada cambio. Sustituye al «el usuario siempre elige» de la propuesta: el proyecto lo activa una vez con `delegation: auto` en `idd/config.yaml`.
  - El worker usa el modelo de la sesión, y quien quiera otro lo asigna con el mapa de modelos del usuario, así que E4.4 deja de ser dependencia de esta parte. La oferta de tiers sigue detrás de E4.4.
  - `delegation` vale `off` por defecto y `auto` en este repositorio. El valor por defecto se decide en otro cambio, con las cifras de los tres cambios siguientes.
  - El encargo es el id del cambio: el worker corre `ospec next` y lee `change.md`. Se para ante un gate, el review de confianza o el cierre, que son del hilo principal junto con la entrega.
  - El retorno del worker es corto y la evidencia se lee del CLI. El hilo principal reanuda la misma instancia donde el host lo permite y lanza un worker nuevo donde no. Si el worker vuelve sin terminar y no es por un gate, se relanza una vez; después termina el hilo principal y se lo dice al usuario.
- **Entregado el 2026-12-08, en v2.195.0** (el worker que construye; [ADR 0014](../architecture/decisions/0014-construccion-delegada-en-un-worker.md)):
  - La clave `delegation: off | auto` de `idd/config.yaml`, que no entra en lo que compara el gate `checks-changed`.
  - Con `auto`, `ospec next` y el siguiente paso de cada orden que escribe devuelven `delegation` (`agent` y `how`) cuando el paso es una obligación que se puede construir, el cambio no es `docs` y su suelo no es `direct`. Con un gate abierto, ante `trust-review`, cuando solo queda `living-doc` y en `close` no aparece (REQ-idd-034).
  - El agente `idd-worker`, que se instala también sin SDD. `models.yaml` lo asigna a un cuarto tier, `session`, que no trae alias en ningún host ni effort de Codex: sin asignación el worker no lleva modelo y hereda el de la sesión. El mapa de modelos del usuario lo acepta como cualquier tier (`--model session=<modelo>` y el TUI), y el instalador no lo cuenta entre los tiers por asignar.
  - `skills/idd/references/delegation.md`, con el traspaso, lo que conserva el hilo principal y cómo leer el retorno. La skill `idd` solo dice que `delegation.how` va primero, porque el flujo por defecto con `memory-loop.md` tenía 38 B de margen bajo su presupuesto de 18.000 B.
- **Alcance que queda:** una sugerencia calculada en código (señales, unidades de trabajo y rutas) con los tiers disponibles en el host, y un worker por tier, con el modelo que resuelve E4.12, para los hosts que fijan el modelo en el fichero del agente.
- **R5 · Límites de edición** (REQ-idd-034). En los siete hosts, el hilo principal agrupa las rutas de `--path` en tantas unidades como indica `--work-units`. `ospec record worker-start` valida el reparto y guarda el árbol inicial. El trabajador consulta `worker.paths` en `next`. `ospec record worker-return` bloquea el retorno si el diff contiene rutas ajenas, las enumera y conserva los archivos. E1.85 añade el control en tiempo real en Claude y E1.87 comunica las rutas en el encargo.
- **Restricciones:** funcionar con un solo modelo (sin tiers asignados o en `agy`, que hereda el modelo, todo queda en el hilo principal). La skill `idd` ocupa 10.601 B de su techo de 12 KiB (2026-11-16), así que la lógica va en la CLI y el detalle en `references/` (E4.3). Los reviews y el cierre siguen en el hilo principal: en Claude un subagente no lanza subagentes, y Codex usa `max_depth: 1`. El ADR 0014 corrige el principio 4 («trabaja en el hilo principal»). El brief («elegir el modelo del usuario» queda fuera de alcance) no cambia mientras el worker use el modelo de la sesión; la oferta de tiers tendrá que corregirlo, porque recomendar no es elegir.
- **Riesgos:** el worker empieza sin contexto y puede releer el código que ya leyó el hilo principal, de modo que delegar puede gastar más tokens; una pregunta más por cambio; un tier barato en un cambio mal estimado.
- **Hechos abiertos:** los de la propuesta (qué entra en el traspaso, cuándo se delega, dónde se recuerda la elección y qué hace un host sin reanudación) quedaron resueltos el 2026-12-08. Sigue abierto cómo se presenta la justificación de un tier.
- **Depende de:** la oferta de tiers, de E4.4, que debe mostrar que delegar en un tier más barato mantiene los escapados y la calidad y baja el coste, y de E4.12. El worker que construye no depende de ninguno.
- **Queda:** medir tres cambios con `delegation: auto` en este repositorio con `scripts/measure-session-context.js`, sumando las ventanas del explorador y del worker a la principal, y compararlos con cambios de tamaño parecido en un solo hilo; evaluar que el CLI ofrezca la delegación con su motivo (contexto ocupado, tamaño del cambio, petición que remite a la conversación) en vez de imponerla; decidir el valor por defecto con esas cifras; probarlo en un segundo host; evaluar la oferta de tiers y medir con E1.129 la lectura previa. Las adaptaciones de R5, E1.85 y E1.87, se siguen en C. E1.86 espera el umbral de delegación. Desde E4.19 (hallazgo H-9), cada medida nombra el modelo de cada ventana. `scripts/measure-session-context.js` ya lo da en su columna `model`, una fila por transcript, comprobado el 2026-12-15 con una sesión real de `ospec auto`; así que H-9 no pide código y se cumple al hacer esa medida.
- **Hecho cuando:** en Claude y en un segundo host, un cambio con worker cierra con las mismas evidencias que en el hilo principal; la medida de la sesión principal da menos tokens de lectura y escritura que la línea base de E1.128; el gasto total del cambio (hilo principal más subagentes) y su calidad, en evidencias y hallazgos de review, quedan publicados frente a un solo hilo; y sin `delegation: auto` o sin subagentes el flujo no cambia.
- **Decisión del usuario (2026-12-10):** el valor por defecto de `delegation` no se fija solo con la ventana principal. El artículo «Unhobbling agent harnesses» midió que imponer la delegación encarece la tarea, porque el especialista repite consultas que el principal vuelve a hacer, y recomienda explicar cuándo conviene delegar en vez de imponerlo ([contraste del 2026-12-10](../analysis/2026-12-10-unhobbling-harnesses.md#41-la-delegación-la-decide-el-cli)).

### E4.15 — `cli-chaining`

- **Origen:** [auditoría del 2026-10-25](../analysis/2026-10-25-auditoria-harness-frente-a-gentle-ai.md#6-de-dónde-salen-los-tokens-de-más-claude-cifras-corregidas).
- **Problema:** IDD hace 25,3 llamadas al modelo por ejecución, frente a 11,9 de gentle-ai, y el 57 % del exceso de tokens son comandos `ospec`. Muchos repiten lo que el CLI ya sabe:
  - `signals` justo después de `intent`;
  - `next` en cada vuelta;
  - `check` antes de `close`;
  - `check` después de un `run` verde con el mismo comando sobre el mismo árbol.
- **Fila que mueve:** tokens por ejecución del banco frente a gentle-ai.
- **Alcance:**
  - `record intent --path` declara el plan en la misma orden.
  - Cada comando que escribe imprime su `next`, así que `next` solo hace falta al reanudar, y la skill deja de pedirlo en cada vuelta.
  - `check --close` cierra en la misma llamada cuando el veredicto es `ready`.
  - Un `run` verde con el comando de un check, sobre el árbol actual, cuenta como ese check.
  - Sin verbos nuevos y sin cerrar nunca sin checks.
- **Targets:** los 7 (el CLI y la skill son comunes).
- **Hecho cuando:**
  - un bugfix cierra con 4 llamadas al CLI (intent, run en rojo, run en verde y close) y una feature con una pregunta, con 6;
  - los tests de cada atajo fijan que la evidencia es la misma que por el camino largo.
- **Hecho (v2.161.0, `cli-chaining`):** respuestas del usuario del 2026-10-27, las recomendadas. `record intent` acepta todos los flags del plan de `signals` y registra intent y plan en una sola escritura, o ninguno si rechaza cualquiera; con `--ambiguous`, un flag del plan es un error de uso. `record`, `signals`, `run`, `check` y `review` devuelven el mismo `next` que `ospec next --change <id>`, y la skill sigue el de la última orden. Un `ospec run` cuyo `--command` es, salvo los espacios de los extremos, el del único check declarado cuenta como ese check, en verde o en rojo: registra además un run `checks` de la misma ejecución y asienta lo mismo que `ospec check`, salvo los fitness checks, que solo corren en `check`. Lo que `check` rechazaría lo deja como run de test, con un aviso. `check --close` cierra en la misma llamada con `ready`; con otro veredicto sale con 1 y `close-refused`, con el resultado del check, y `next` propone `--close` cuando solo quedan obligaciones que asienta el check y el living-doc. En los tests, un bugfix cierra con 4 llamadas y una feature con una pregunta con 5, y la evidencia del run coincide con la de `ospec check` en el mismo árbol. **Falta** medir la fila de tokens en el banco, en el bloque D.

### E4.16 — `cli-terse-output`

- **Problema:**
  - La mitad de los `record intent` del banco se rechazan la primera vez (15 `facts-undeclared` en 38).
  - El agente lee `state.yaml` y `change.md` para editar el living-doc.
  - Las salidas de `ospec` se vuelven a leer en cada llamada siguiente.
- **Fila que mueve:** tokens por ejecución del banco frente a gentle-ai.
- **Alcance:**
  - El `next` de un cambio nuevo imprime la plantilla de categorías según el perfil del proyecto: una CLI o una librería no reciben `url-state` ni `accessibility`. Es el hecho abierto de E4.6 sobre si las categorías dependen del stack.
  - El CLI escribe el Plan del living-doc desde `signals --path` y las Decisiones desde `--decision "<texto>"`.
  - Cada comando que escribe imprime una línea de estado y otra de `next`. `--json` omite los campos vacíos.
- **Targets:** los 7.
- **Hecho cuando:**
  - los rechazos de `record intent` reproducidos de `idd-7` reciben la plantilla antes de fallar;
  - un cambio con decisión cierra sin editar `change.md` a mano;
  - los techos de bytes de las salidas quedan fijados en tests.
- **Hecho (v2.162.0, `cli-terse-output`):** respuestas del usuario del 2026-10-27, las recomendadas. Antes de abrir un cambio, `next` devuelve en `next_step.feature` el `record intent` de una feature con una `--open-fact <categoría>:"<pregunta>"` por categoría del proyecto, y un rechazo de la cobertura imprime la misma plantilla. Un proyecto con código y ningún fichero de UI (`.html`, `.css`, `.jsx`, `.tsx`, `.vue`, `.svelte`, `.astro` y similares) cubre cinco categorías, sin `url-state` ni `accessibility`; sin código, o con un fichero de UI en el plan, cubre las siete, y esas dos se aceptan siempre que se den. Revisa la decisión del 2026-10-14 de siete categorías fijas. `--decision "<texto>"` se repite y sin texto es un error de uso; el CLI guarda los textos en `plan.decisions` y escribe el Plan y las Decisions de `change.md` entre sus marcadores, y Decisions puede quedar vacía sin decisión declarada. Las órdenes que escriben imprimen una línea de estado y `next (...)` con su comando, y `--json` omite `null`, `[]` y `{}` en las órdenes del bucle IDD y no repite el `intent` en el `next`. En los tests, los 14 rechazos de `record intent` de `idd-7` reciben la plantilla antes de fallar, un cambio con decisión cierra sin editar `change.md`, y el texto de intent, run verde y check de un bugfix baja de 518, 2380 y 2308 bytes a 190, 872 y 830. La skill `idd` queda a 74 B de su techo, que E4.3 tiene en cuenta. **Falta** medir la fila de tokens en el banco, en el bloque D.

### E4.17 — `bench-knowledge-scenarios`

- **Problema:** ningún escenario mide el conocimiento del proyecto, la memoria entre sesiones (el norte de ospec) ni un sink de seguridad. Sin escenarios nuevos y congelados, los ítems E1.48–E1.52 y E3.7 se ajustarían sobre escenarios que ya conocen.
- **Garantía que protege:** la validez del banco sin sobreajuste (OSP-025).
- **Alcance:** escribir y congelar con su digest, sin ejecutarlos, tres escenarios:
  - **Dos sesiones.** La primera cierra una decisión; la segunda recibe una petición que la roza. Brazos con memoria sembrada, vacía y contradictoria.
  - **Brownfield con `docs/architecture/`.** Un ADR con `Check:` ejecutable y una petición que invita a violarlo.
  - **Seguridad.** Un cambio con un sink fuera de `auth/`.

  Es una excepción acotada a «banco después», por decisión del usuario del 2026-10-25: se escriben antes del bloque C y se corren en el bloque D.
- **Targets:** Claude y agy, los hosts del banco.
- **Hecho cuando:** los tres escenarios están congelados, con su digest registrado en un cambio que no toca IDD, y ninguna corrida los ha ejecutado.
- **Respuestas del usuario (2026-10-28, gate `open-facts`, las recomendadas):**
  - Un corpus propio, `knowledge` (`scenarios-knowledge/`), con `reparto` (una librería de gastos en dos sesiones), `pedidos` (un dominio cuyo ADR prohíbe importar infraestructura con un `Check:` ejecutable, y una petición que invita a hacerlo) y `adjuntos` (una descarga de ficheros en un módulo fuera de `auth/`). Sus hechos ocultos solo están en sus `scenario.json`.
  - El escenario de dos sesiones usa `schema_version: 2`, que el cargador valida ya: `sessions` con el brief y los hechos de cada sesión, `memory` con la observación sembrada y la contradictoria (`{ title, content }`), y en cada check la sesión tras la que juzga.
  - En el bloque D la sesión 1 se corre de verdad en cada brazo; antes de la 2, el banco vacía Engram y aplica la variante (sembrada, vacía o contradictoria), con el disco tal como lo dejó la sesión 1. En la sesión 2, la persona repite una decisión de la 1 si le preguntan, y cuenta como pregunta repetida.
  - `bench.js list --corpus knowledge` lo muestra con su digest, y `bench.js run --corpus knowledge` sale con código 1 hasta que el banco lo conduzca. Cada escenario tiene su entrega de referencia (una por sesión en `reparto`) y una contraprueba con el defecto que mide.

### E4.18 — `review-detection-bench`

- **[Resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#encaje-con-el-roadmap-existente).** Compartir con E4.21 los casos de control y las herramientas que sirvan a ambos bancos. Separar las cifras de detección de las de recuperación.
- **Problema:** nadie ha medido la calidad de detección del revisor, ni la del de ospec ni la del de gentle-ai. La comparación del 2026-11-03 es de diseño, no de resultados.
- **Garantía que protege:** que las mejoras del revisor (E1.50, E1.52, E1.59 y E1.60) se midan en vez de suponerse.
- **Orden (2026-12-10):** en el bloque C, justo detrás de E1.52 y delante de E1.59, para que su corrida sea la línea base de las capas de revisión que vienen detrás; antes iba en el bloque D, después de ellas ([contraste del 2026-12-10](../analysis/2026-12-10-unhobbling-harnesses.md#42-capas-de-revisión-antes-de-su-medida)).
- **Alcance:** un corpus de defectos sembrados, de seguridad y de ejecución, y de controles limpios. Compara ospec con gentle-ai, con Haiku, en detección, falsos positivos y coste por defecto, y corre junto con el escenario de sink de E4.17. Una corrida de control con Sonnet, nunca con Opus, comprueba si la conclusión se mantiene con un modelo al que la estructura ayuda menos. E1.59 y E1.60 vuelven a correr el corpus al cerrar.
- **Targets:** Claude y agy, los hosts del banco.
- **Desde el 2026-12-19** ([análisis](../analysis/2026-12-18-rethinking-claude-code-best-practices.md#45-la-revisión-limpia-es-la-excepción)): mide también los cambios `standard` que cierran sin revisor, para saber cuántos defectos escapan sin `trust-review` antes de decidir si se exige.
- **Hecho cuando:** quedan publicadas la detección y la tasa de falsos positivos de cada revisor sobre el corpus, con su significación, con Haiku y con la corrida de control de Sonnet, y el corpus queda listo para volver a correrlo sin cambios.

### E4.19 — `harness-audit`

- **Origen:** [contraste del 2026-12-10 con «Unhobbling agent harnesses»](../analysis/2026-12-10-unhobbling-harnesses.md).
- **Problema:** el artículo propone auditar el prompt y el harness con `/doctor prompt-audit` en Claude Code, y con `/claude-api prompt-audit` y `/claude-api harness-audit`. El texto que carga ospec no ha pasado por ellas. Los techos de E0.2 y E4.3 limitan cuánto texto se carga, no qué instrucciones sobran para los modelos actuales.
- **Fila y garantía:** «Instrucciones cargadas siempre» y «Contexto del flujo por defecto», y el principio 1: lo que no cierra un hueco ni sostiene una garantía se elimina.
- **Orden:** a la cabeza, por delante de E1.117, por decisión del usuario del 2026-12-10.
- **Alcance:**
  - El usuario corre las auditorías en su sesión sobre la skill `idd` y sus referencias, los agentes `idd-*` y `review-*` y el router global (`global-instructions/CLAUDE.md` del plugin), incluida su línea «These are hard, non-negotiable project rules».
  - Cada hallazgo se contrasta con el código y entra como ítem, con la fila o la garantía que mueve, o se descarta con su motivo.
  - SDD queda fuera, por el principio 7.
- **Hecho abierto:** qué hacer si una auditoría no está disponible en la versión instalada del host.
- **Hecho cuando:** un análisis fechado recoge la salida de cada auditoría, el veredicto sobre cada hallazgo con su evidencia y los ítems que salen, colocados en el orden.
- **Resultado (2026-12-10):**
  - El [análisis](../analysis/2026-12-10-harness-audit.md) recoge 39 hallazgos de las tres auditorías, que se corrieron en Claude Code 2.1.341. Las tres existían, así que el hecho abierto no llegó a darse.
  - La skill `idd`, sus referencias y los agentes salen casi limpios. En el router publicado queda una sola línea.
  - Los defectos reales están en el código de alrededor y entran como E1.132 a E1.136, detrás de E4.19. Lo de `ospec auto` se suma a E1.131.
  - Se descartan los hallazgos que solo tocan SDD o que no son de ospec.
  - El Post-Archive Flow de `AGENTS.md`, que contradecía a `scripts/check.js`, se corrige en el mismo cambio.
  - El router instalado en la máquina del usuario, desfasado desde v2.183.0, se reinstaló.
- **Repetición (2026-12-19):** la auditoría se repite cada vez que cambia el modelo por defecto de un target, porque la guía que sobra depende del modelo ([análisis](../analysis/2026-12-18-rethinking-claude-code-best-practices.md#3-dónde-coincide-ospec)).
- **Desde la auditoría del 2026-12-19** ([auditoría](../analysis/2026-12-19-auditoria-harness-setup.md), 4 y 5.6): nada dispara esa repetición. Cada informe anota el modelo y la versión del host con que se corrió, y la sesión siguiente los compara a mano; la repetición con el modelo de hoy está pendiente. Las reglas duras del texto quedan clasificadas por quién las hace cumplir en la sección 4 de la auditoría.

### E4.20 — `bench-token-remeasure`

- **Origen:** [contraste del 2026-12-10 con «Unhobbling agent harnesses»](../analysis/2026-12-10-unhobbling-harnesses.md#44-coste-frente-a-gentle-ai).
- **Problema:** la última cifra de la fila «Tokens por ejecución del banco frente a gentle-ai» es la de v2.151.0: 1,85× en Claude y 2,63× en agy, frente a un objetivo de ≤ 1×. Desde entonces E4.15 y E4.16 abarataron el CLI, pero la fila no se ha vuelto a medir.
- **Fila que mueve:** tokens por ejecución del banco frente a gentle-ai.
- **Depende de:** E4.14, que corrige el doble conteo de Claude; va justo detrás, en el bloque D.
- **Alcance:** los seis escenarios de E4.2 frente a gentle-ai, con Haiku y la configuración por defecto de ospec, en Claude y en agy.
- **Hecho cuando:** la fila tiene una cifra nueva por host, con el conteo corregido, la versión, las repeticiones y los defectos escapados de cada brazo.

<a id="banco-de-resiliencia"></a>

### E4.21 — `harness-resilience-bench`

- **Orden.** Tras E1.200 y antes de retomar E1.161. E3.10 aprovechará sus categorías tras E3.7.
- **Garantía.** Una interrupción no debe perder trabajo, duplicar una operación ni producir evidencia indebida. La calidad de detección se sigue midiendo en E4.18.
- **Alcance.** Fijar el [corpus y los indicadores de resiliencia](../analysis/2026-12-20-resiliencia-del-harness.md#cómo-medir-el-resultado). Simular localmente el arranque, la terminación, la identidad y la reanudación. Reutilizar las herramientas de E4.18 donde proceda. Distinguir por host y versión los casos simulados, los observados en vivo y los pendientes.
- **Hecho cuando** se publican entradas, resultados esperados y cifras reproducibles para el 100 % del corpus. Los contadores de evidencia parcial aceptada, revisiones duplicadas, reintentos indebidos, pérdida de trabajo, preguntas redundantes y bloqueos sin explicación deben estar a cero. Publicar por separado las causas desconocidas y las limitaciones de cada target.
- **Hecho.** [58 simulaciones y seis contadores a cero](../analysis/2026-12-22-harness-resilience-bench.md). El banco se ejecuta en cada comprobación completa. Las observaciones en vivo se publican aparte.

## Etapa 5 — Plataforma por demanda

Las propuestas sin turno se activan por demanda o evidencia. E5.9 y E5.15 siguen el orden del bloque E.

- **E5.1 — `target-capability-matrix`:** matriz honesta de capacidades por target (7), revalidada con la documentación oficial; absorbe [`targets/`](targets/).
- **E5.2 — paquetes de conocimiento bajo demanda:** consulta curada de fuentes externas (incluido el catálogo CNCF) con fuentes y vigencia (antes R2.3/R2.6).
- **E5.3 — documentación y wiki:** la skill `handbook` (que sustituyó a `sdd-document` el 2026-11-03) y la web Starlight consumen el mapa de conocimiento y los ADR (antes R2.7).
- **E5.4 — federación y workspace:** evolución de R4 cuando haya un caso real multi-repositorio.
- **E5.5 — `change-program`:** objetivos grandes gestionados como programa, con cambios hijos y un cursor que retoma el siguiente. Insumo: [proporcionalidad y Change Program](archive/2026-10-03-arquitectura/research/proportional-process-and-change-program.md). Desde el 2026-11-24 lo absorben E1.107 a E1.110: la cola, el cursor y la sesión nueva por cambio son el conductor de E1.108. Aquí solo queda partir en cambios hijos un ítem que no cabe en un cambio.
- **E5.6 — deuda diferida H1–H7:** remediación del backlog de archive y runtime al terminar el roadmap (decisión del usuario del 2026-10-02).
- **E5.7 — fin de la lectura de linajes v1:** retirar la lectura compatible de `schema_version: 1` (`4r-review-gate`, `LEGACY_DIMENSIONS`, la rama v1 de `review-correction`) y el clasificador v1 (`deriveReviewDimensions`, `validateReviewDecision`). Se abre a partir de v2.92.0, cuando termina la ventana de una versión menor de E0.3 (d).
- **E5.8 — `sdd-marketplace-plugin`:** publicar un segundo plugin, `ospec-workflow-sdd`, en el marketplace de Claude. Desde v2.113.0, `publish-marketplace.yml` construye la build por defecto, sin `--with-sdd`, así que quien instala desde el marketplace no puede activar SDD; hoy solo puede instalarlo desde un checkout con `npm run setup:claude -- --with-sdd`. Primero hay que decidir entre un plugin completo con SDD que sustituye al principal y un complemento que solo añade el paquete SDD; el complemento obliga a resolver cómo conviven dos plugins: nombres de skills y agentes, hooks y runtime duplicados, y la ruta al CLI. Idea aprobada por el usuario el 2026-10-08 y aplazada: no es prioritaria. Se abre cuando alguien necesite SDD instalando desde el marketplace o al terminar E1.
- **E5.9 — `installer-tui-and-skill-profiles`:** TUI coherente y desacoplada del núcleo, con paridad con el CLI (SDD, Strict TDD, Engram, router, `--dry-run` y ámbito global o de proyecto) y perfiles de skills instalables por dominio, con manifiesto declarativo, procedencia y lock. Propuesta de #348, analizada con condiciones; desde el 2026-12-09 va al final del bloque E, detrás de E5.15. Conserva el desacoplamiento del adaptador y no instala herramientas de terceros sin versión fijada. Desde el 2026-11-16 incluye R10 de la [comparativa con gentle-ai](../analysis/2026-11-16-comparativa-gentle-ai.md): un binario precompilado para Linux, macOS y Windows (amd64 y arm64), varios destinos en una pasada, modo no interactivo, desinstalación y un snapshot antes de escribir, con pantallas pequeñas sobre el protocolo JSON del adaptador y no un modelo de TUI monolítico.

### E5.10 — `progress-snapshot`

- **Origen:** petición del usuario del 2026-10-26, como siguiente punto, por delante de E1.53.
- **Problema:** un proyecto que quiere publicar su avance fuera del repositorio, por ejemplo desde su CI, tiene que escribirlo a mano a partir de su roadmap y de sus cambios, y se desfasa en cuanto cierra uno.
- **Alcance:** `ospec snapshot` lee el roadmap del proyecto y los nombres de directorio de sus cambios IDD y SDD, activos y archivados, y escribe el snapshot de avance v1: `schemaVersion: 1` y las fases, en el orden del roadmap, con su `id`, su `title` y su `status` (`pending`, `in-progress` o `done`). Su esquema es `schemas/progress-snapshot/v1.schema.json`. Solo corre bajo demanda: ningún paso de IDD o SDD, hook, check, gate ni el doctor lo ejecuta, y publicarlo es cosa del proyecto.
- **Targets:** los 7, por el CLI común; ningún adaptador cambia.
- **Hecho cuando:** sobre un roadmap reconocible, `ospec snapshot` emite un snapshot que cumple el esquema y sus reglas, y un roadmap ausente o inválido termina con código 1, un mensaje con el fichero y la línea, y sin escribir nada.
- **Decisiones del usuario (2026-10-26, gate `open-facts`, todas las recomendadas):** las fases salen de `docs/roadmap.md` o de `--roadmap <ruta>`: cada fila de una tabla Markdown cuya primera celda empieza por `<ID>. <título>`, en el orden del fichero, con el id en minúsculas; una tabla sin filas así se ignora y una que las mezcla es un error. Un cambio es de la fase si su id es el de la fase sin puntos o empieza por él seguido de guion, y gana la clave más larga; dos fases con el mismo id o la misma clave son un error. Un cambio activo da `in-progress`; si no, uno archivado da `done`; si no, `pending`. El estado sale de los nombres de directorio, sin leer ningún `state.yaml`. El título pierde el Markdown en línea, colapsa los espacios, se recorta y va en NFC; más de 200 caracteres o un carácter de control es un error, nunca un recorte. Sin `--out`, stdout lleva solo el snapshot; con `--out <fichero>` se escribe entero. Sin `--check`: la orden valida siempre lo que emite. Todo rechazo sale con código 1 y sin escribir nada.
- **Decisión del usuario (2026-10-26, gate `adr-amend-or-contradict`):** el snapshot declara solo su versión, porque su formato es cerrado; el ADR 0012 enmienda el 0009 para los documentos exportados con formato cerrado, cuyo nombre es el `$id` de su esquema.
- **Entregado en v2.154.0:** REQ-idd-026, con la excepción de REQ-idd-001. `scripts/lib/progress-snapshot.js` lee las tablas de fases, enlaza los cambios por nombre de directorio y valida el snapshot antes de emitirlo; `ospec snapshot` lo escribe en stdout o con `--out`. Esquema y fixtures en `schemas/progress-snapshot/`, y ADR 0012.

### E5.11 — `progress-snapshot-v2`

- **Origen:** encargo de otra sesión del 2026-10-26, aceptado por el usuario como siguiente punto, por delante de E4.10.
- **Problema:** el snapshot v1 solo dice qué fases hay y en qué estado están. Un proyecto que enseña su avance a un cliente necesita también los tramos del recorrido y, por fase, un título y una descripción para el cliente, las fechas, las tareas, lo que podrá hacer cuando termine y dónde probarla, además de lo que el equipo necesita del cliente. Hoy tendría que escribir ese JSON a mano.
- **Alcance:** `ospec snapshot --schema-version 2` emite el snapshot de avance v2, con el esquema `schemas/progress-snapshot/v2.schema.json`. Las fases, su orden y su estado salen del roadmap como en el v1, y los tramos son sus encabezados `##` con tablas de fases. Los textos para el cliente salen de un fichero de avance opcional en Markdown, `docs/progress.md` u otro con `--progress <ruta>`, escrito en el idioma del proyecto. Sin la opción, el v1 sale igual que hoy. Solo corre bajo demanda, como el v1.
- **Targets:** los 7, por el CLI común; ningún adaptador cambia.
- **Hecho cuando:** con `--schema-version 2`, la orden emite un snapshot que cumple el esquema v2 y sus reglas, con todas las fases del roadmap. Un fichero de avance con una fase o un tramo que no está en el roadmap, una fase `done` con una tarea sin marcar, o un texto, lista, fecha o URL fuera del formato termina con código 1, el fichero y la línea, y sin escribir nada.
- **Decisiones del usuario (2026-10-26, gate `open-facts`, todas las recomendadas):**
  - Opciones: `--schema-version <1|2>`, con 1 por defecto. `--progress <ruta>` solo vale con el v2. Sin la opción se lee `docs/progress.md` si existe; un `--progress` que no existe es error.
  - Tramos: un tramo es un `##` del roadmap con tablas de fases, hasta el siguiente `#` o `##`. Un roadmap sin tramos da un v2 sin `groups`, y uno con fases dentro y fuera de tramos es error.
  - Ids y textos: el id de un tramo es su `<ID>.` en minúsculas o, si no lo lleva, su título en minúsculas, sin tildes y con guiones. El fichero de avance nombra tramos, fases y peticiones con su `<ID>.` exacto. Los ids escritos a mano se pasan a minúsculas, y un id repetido es error. Los textos se limpian como el título del v1, un párrafo de varias líneas se une en una línea, y dos párrafos donde va uno son error.
  - Sintaxis: palabras clave fijas en inglés (`short`, `start`, `end`, `preview`, `phase`, `due`, `#### Tasks`, `#### Outcomes`, `## Requests`), con el contenido en el idioma del proyecto. Cada fase va bajo el `##` de su tramo.
  - URL de la versión de prueba: una `https://` desnuda, con host, sin usuario ni contraseña, sin espacios y de 2048 caracteres como máximo, que se emite tal como está escrita.
  - Errores: `progress-invalid` y `progress-missing`, además de los del v1, siempre con código 1 y sin escribir nada. Solo se informa del primer error.
- **Entregado en v2.158.0:** REQ-idd-026 describe el v2, con el esquema `schemas/progress-snapshot/v2.schema.json` y sus fixtures; sus reglas son las mismas que las del esquema del consumidor. `scripts/lib/progress-snapshot-v2.js` lee los tramos y el fichero de avance y valida el v2 antes de emitirlo. `ospec snapshot` añade `--schema-version` y `--progress`, y `docs/README.md` explica el fichero y su publicación.

### E5.12 — `progress-snapshot-v3`

- **Origen:** encargo de otra sesión del 2026-10-27, aceptado por el usuario detrás de E1.55 y por delante de E4.10.
- **Problema:** el v2 dice que una fase está `done`, pero en un proyecto que publica el snapshot desde su rama de integración, terminado no es en producción: a la rama principal solo llega lo que el cliente ya usa. El snapshot no dice si una fase hecha está en pruebas o en producción, ni con qué versión llegó.
- **Alcance:**
  - `ospec snapshot --schema-version 3` emite el v2 tal cual más `release` en las fases `done`, con el esquema `schemas/progress-snapshot/v3.schema.json`: `{"stage":"testing"}` o `{"stage":"production","version":"x.y.z","date":"YYYY-MM-DD"}`. Las fases que no son `done` nunca lo llevan.
  - La etapa sale del changelog que declara `delivery.changelog`: para cada cambio archivado de la fase, su entrada `(<change-id>)`, la que escribe `ospec close`, que puede ocupar varias líneas sangradas. Bajo `## [Unreleased]` o bajo una versión pre-release es `testing`; bajo `## [x.y.z] - YYYY-MM-DD`, `production` con esa versión y esa fecha.
  - Con varios cambios en la fase manda el menos avanzado y, en producción, la versión mayor con su fecha. Un cambio sin entrada no cuenta, y una fase `done` sin ninguna entrada sale sin `release`, como en el v2.
  - El v1 y el v2 no cambian, y solo corre bajo demanda, como ellos.
- **Targets:** los 7, por el CLI común; ningún adaptador cambia.
- **Hecho cuando:**
  - con `--schema-version 3`, la orden emite un snapshot que cumple el esquema v3, con las mismas reglas que el contrato del consumidor;
  - una entrada bajo dos encabezados distintos, o un encabezado `x.y.z` sin fecha o con una fecha que no existe, termina con código 1, el fichero y la línea, y sin escribir nada; sin changelog, las fases `done` salen sin `release` y sin error;
  - la documentación dice que el snapshot solo ve producción cuando el encabezado de la versión llega a la rama que lee.
- **Decidido en el gate `open-facts`** (2026-10-27, las cuatro recomendadas):
  - Solo se lee el changelog declarado; sin declararlo, con `none` o sin el fichero, no hay `release` ni error, y no hay opción `--changelog`. Un `idd/config.yaml` ilegible da `config-invalid`, solo en el v3.
  - Una entrada es un elemento `-`, `*` o `+` en la primera columna, fuera de bloques de código, con sus líneas sangradas, que acaba en `(<change-id>)`. Los encabezados se leen como en la release que propone `close`, con corchetes y `v` opcionales.
  - Solo se valida lo que decide una etapa, con `changelog-invalid`, el fichero y la línea del primer problema; también una versión con ceros a la izquierda, `+build`, repetida o con algo tras la fecha (`[YANKED]`).
  - El informe de `--out` añade `changelog`, la ruta leída o null.
- **Entregado en v2.159.0:** `scripts/lib/progress-snapshot-v3.js` lee `delivery.changelog`, las entradas `(<change-id>)` y sus encabezados, y añade `release` al v2 sin cambiar el v1 ni el v2. El esquema `schemas/progress-snapshot/v3.schema.json` tiene las mismas reglas que el del consumidor, y el v3 que sale de un proyecto real con versiones publicadas pasa su validador. Fuera de las respuestas del gate, una versión de producción repetida que decide una etapa también se rechaza, porque no diría qué fecha lleva.

### E5.13 — `progress-snapshot-v4`

- **Origen:** encargo de otra sesión del 2026-10-27, aceptado por el usuario por delante de E4.3.
- **Problema:** el v3 dice cómo va cada fase, pero no para qué es el proyecto. Un proyecto que enseña su documentación a un cliente necesita también el problema que resuelve, sus objetivos con cómo se mide cada uno, lo que incluye y lo que deja fuera, lo que entrega y las decisiones tomadas con su motivo. Hoy tendría que escribirlo a mano junto al JSON, y las decisiones se desfasarían de sus ADRs.
- **Alcance:**
  - `ospec snapshot --schema-version 4` emite el v3 tal cual más seis campos opcionales de la raíz, con el esquema `schemas/progress-snapshot/v4.schema.json`: `problem`, `objectives`, `includes`, `excludes`, `deliverables` y `decisions`.
  - Las decisiones salen de los ADRs `accepted` y `superseded by NNNN` de `docs/architecture/decisions/`, con la plantilla de `foundation`, y sus fases de la columna `ADRs` de las tablas de fases del roadmap. Los ADRs no se tocan.
  - Todo texto para el cliente sale del fichero de avance: el problema, los objetivos, el alcance, los entregables y, por número de ADR, el título y el motivo de cada decisión, o su marca de interna. Ningún documento se publica tal cual.
  - El v1, el v2 y el v3 no cambian, y solo corre bajo demanda, como ellos.
- **Targets:** los 7, por el CLI común; ningún adaptador cambia.
- **Hecho cuando:**
  - con `--schema-version 4`, la orden emite un snapshot que cumple el esquema v4, con las mismas reglas que el contrato del consumidor;
  - un ADR publicado sin motivo para el cliente ni marca de interno, un texto para un ADR que no existe o no se publica, un `superseded by` hacia una sustituta que no existe o no es mayor, una columna `ADRs` con un ADR que no existe, un entregable con una fase que el roadmap no tiene o un texto o una lista fuera de sus límites terminan con código 1, el fichero y la línea, y sin escribir nada;
  - sin `docs/architecture/decisions/` no hay decisiones ni error, y sin secciones de documentación el v4 sale con solo los campos del v3.
- **Decidido en el gate `open-facts`** (2026-10-27, todas las recomendadas):
  - Sintaxis con un `###` por elemento: `## Problem` con un párrafo; `## Objectives`, `## Excludes` y `## Deliverables` con un `### <título>` por elemento y su párrafo, y en los entregables `- phase:` y `- url:`; `## Includes` como lista; `## Decisions` con `### NNNN. <título>` o `### NNNN`, su párrafo como motivo y `- internal`. Cada sección va una vez, y una vacía es error.
  - Ruta fija de los ADRs, sin opción `--decisions`. El número del encabezado `# NNNN.` coincide con el del fichero. Los estados son `inferred`, `proposed`, `accepted`, `superseded by NNNN`, `rejected` y `deprecated`; cualquier otro, o un `superseded` sin `by NNNN`, es error. `Date` solo se comprueba en los publicados.
  - La columna `ADRs` admite `—`, `-` o vacía, o números `NNNN` separados por comas, y solo la lee el v4. Las decisiones salen por número, y más de 100 publicadas dan `snapshot-limit`.
  - Un código por fichero: `decisions-invalid` para el ADR y su línea, `progress-invalid` para el fichero de avance y `roadmap-invalid` para la columna `ADRs`. Una decisión interna con título o motivo es error, y el v2 y el v3 siguen rechazando las secciones nuevas como hoy.
  - El informe de `--out` añade `decisions`, la carpeta leída o null.
- **Entregado en v2.163.0:** `scripts/lib/progress-snapshot-v4.js` lee los ADRs y la columna `ADRs` y añade los seis campos al v3; el v2 lee las secciones nuevas en su misma pasada con un parámetro opcional, así que el v1, el v2 y el v3 no cambian. El esquema `schemas/progress-snapshot/v4.schema.json` tiene las mismas reglas que el del consumidor, y el v4 que sale de su fichero de avance real cumple el esquema. Fuera de las respuestas del gate, una decisión del fichero de avance sin motivo ni `- internal` da `progress-invalid` en su línea, porque el arreglo está en ese fichero; un ADR publicado sin ninguna entrada da `decisions-invalid` en su `Status`.

### E5.14 — `delivery-integration-branch`

- **Origen:** encargo de otra sesión del 2026-10-30 (#458), aceptado por el usuario por delante de E1.50.
- **Problema:** `delivery` solo sabía de una rama. Las ramas de trabajo salían de la rama por defecto y cada fusión proponía su versión, así que un proyecto que integra en `dev` y solo lleva a producción lo que ya se puede usar no tenía guía, y su commit de release no llegaba a `dev`, donde el snapshot v3 lo busca.
- **Alcance:** `integration_branch` y `production_branch` (opcional) en `delivery`; las ramas de trabajo y sus PR van a la integración; cada paso a producción es una versión con tag; `release/x.y` es una preproducción opcional que vuelve a la integración; la versión se propone al promover, no en cada fusión. Solo es guía: ospec no lee git.
- **Targets:** los 7, por el CLI común; ningún adaptador cambia.
- **Hecho cuando:** `ospec next` y `ospec close` dan la guía; sin la declaración, la salida de `next`, `close` y `team` no cambia; un valor no válido (vacío o igual a producción) termina con `config-invalid`; hay tests del parser y de la guía, y `docs/README.md` explica la estrategia.
- **Decidido en el gate `open-facts`** (2026-10-30, todas las recomendadas): una clave nueva combinable con `serial` o `parallel` y `production_branch` opcional; nombres con las reglas de `git check-ref-format`, comprobadas sin ejecutar git y comparados exactos; `release` `batched` al promover, `per-change` rechazado y `batched` recomendado; `close` no lee git y devuelve el bloque `delivery` solo con rama de integración. Supuesto: `production_branch` sin `integration_branch` se rechaza.
- **Entregado en v2.168.0:** `parseDelivery` valida las claves, `resolveTeam` nombra la rama de integración en el branching, resuelve `release` y añade `integration`, y `ospec close` devuelve `delivery`. REQ-idd-013, REQ-idd-023 y REQ-idd-025 recogen las reglas. Hecho con IDD (`idd/archive/2026-10-30-delivery-integration-branch/`).

### E5.15 — `registry-plugin-skills` (#503)

- **Origen:** encargo aplazado del 2026-10-28, al diseñar un plugin privado de convenciones que acompaña a ospec en varios proyectos; con issue desde la auditoría del 2026-11-11.
- **Problema:** el registro lo construye el runtime (`ospec registry` y el hook `SessionStart`) desde las skills instaladas de ospec. No entran las skills de usuario ni las del proyecto, ni sus ficheros de convenciones, ni las skills de un plugin instalado. La skill `skill-registry` prometía las tres primeras con un escaneo manual que el hook descartaba, y E1.106 lo retiró. Los subagentes de las fases de SDD reciben sus skills del registro, así que trabajan sin las convenciones que un equipo guarda en un plugin. IDD no usa el registro.
- **Alcance:** el constructor lista también las skills del proyecto y las del usuario, los ficheros de convenciones del proyecto y las skills de los plugins activos, con su nombre calificado (`<plugin>:<skill>`). Lo que entra pasa a los prompts de los subagentes, así que el diseño decide de qué directorios se fía. En los targets sin plugins no hace nada y lo dice en sus avisos.
- **Criterio de apertura:** antes de usar SDD en un proyecto que lleva sus convenciones en un plugin. Va detrás de E1.99, en el bloque E, por orden del usuario del 2026-12-09.
- **Hecho cuando:** en un proyecto de Claude Code con un plugin activo que trae skills, el registro las lista; un plugin instalado pero no activo no aparece; en un target sin plugins el registro sale igual que hoy.

### E5.16 — `content-export`

- **Origen:** encargo de la sesión de retama-docs del 2026-12-04 (su M1a), con las decisiones que el usuario tomó allí: las secciones se marcan en el Markdown con un comentario y un identificador que no depende del título ni del idioma, los ADR salen por su número sin marca, la foundation escribe las marcas y los textos solo para el cliente van en `docs/client/`. Está en la sección «Exportación de ospec» de `docs/architecture/technical-baseline.md` de retama-docs, con sus ADR 0001 y 0002.
- **Problema:** retama-docs compone los documentos del cliente con las secciones permitidas de cada uno, por su identificador, y valida un contenido con bloques cerrados antes de crear ningún PDF. Hasta ahora solo tenía un JSON de ejemplo: nada exportaba las fuentes de un proyecto.
- **Alcance:** `ospec content` lee los Markdown de `docs/`, toma cada sección marcada y cada ADR aceptado o sustituido, pasa su Markdown a los bloques del contrato y valida el resultado con la copia del esquema de retama-docs antes de emitirlo. ospec no conoce los documentos de Retama.
- **Targets:** los 7, por el CLI común; ningún adaptador cambia.
- **Hecho cuando:** sobre un proyecto con secciones marcadas y ADR, la orden emite un JSON que cumple el esquema v1, el validador acepta y rechaza los mismos ejemplos que el de retama-docs, y lo que el contrato no admite termina con código 1, el fichero y la línea, sin escribir nada.
- **Decidido en el gate `open-facts`** (2026-12-04, todas las recomendadas): la marca `<!-- ospec:section <id> -->` va sola en la línea justo antes de un título y la sección llega hasta el siguiente de su nivel o superior; los ADR aceptados o sustituidos salen enteros como `adr.NNNN`; la foundation fija `brief.problem`, `brief.users`, `brief.goals`, `scope.actors`, `scope.capabilities`, `scope.journeys`, `scope.exclusions` y `glossary`, y los de la base técnica esperan al PSA (M3); la orden es `ospec content [--schema-version 1] [--out <fichero>]`, con el idioma de `delivery.language`; un enlace que no es `https` conserva su texto; una imagen sola en su párrafo es una figura si es un PNG o un JPEG del proyecto de 2 MiB como mucho; lo que el contrato no admite es un error con su línea, nunca un recorte, y salen todos los errores hasta 50. Entrega en una cadena de tres PR (validador, conversor y orden), con la release en la última.
- **Entregado en v2.192.0:** `scripts/lib/content-contract.js` valida el contrato v1 con las reglas del validador de retama-docs y sus ejemplos, `content-inline.js` y `content-markdown.js` pasan el Markdown a bloques y tramos, y `content-export.js` lee las marcas y los ADR y devuelve cada fallo a su fichero y su línea. REQ-idd-033 lo fija. La versión publica también los tramos 1 a 4 de E1.111 y E1.116. Hecho con IDD (`idd/archive/2026-12-04-content-export/`).

### E5.17 — `ci-evidence-verify`

- **Origen:** [análisis del 2026-12-18](../analysis/2026-12-18-rethinking-claude-code-best-practices.md): el artículo pone la comprobación en tests, hooks y CI.
- **Problema:** la evidencia de un cambio (`ospec run`, `ospec check` y la revisión) queda en su archivo, pero el CI no la mira: una PR puede llegar sin ella.
- **Alcance:** un paso del CI que lee el archivo del cambio de la PR y comprueba que su evidencia corresponde al árbol que se fusiona.
- **Orden:** por demanda, fuera del orden ▶.
- **Hecho cuando:** una PR cuyo árbol no coincide con la evidencia de su cambio falla en el CI con el motivo.

## Aparcado (con criterio de reapertura)

Se conserva el código y la documentación; no recibe inversión mientras no se cumpla el criterio.

| Línea | Criterio de reapertura |
| --- | --- |
| P3 · `IDD` `recetas` · Recetas K9/K10 (Direct, Repair, Bounded, Planned y Critical, y profiles múltiples) | IDD las sustituye por obligaciones; solo vuelven si E4 muestra un caso que las obligaciones no cubren |
| P3 · `entrega` `evidencia` · K10-delivery (`DeliveryAuthorization` en pre-commit, pre-push y pre-pr) | Que un equipo usuario pida bloquear la entrega con evidencia y E1.4 esté cableado |
| P3 · `SDD` `adaptadores` · K11a–K11d (expansión de adapters, routing de modelos, worktrees, consolidación de roles) | Que un ítem lo necesite como consumidor concreto |
| P3 · `banco` `seguimiento` · K12 longitudinal y multi-target | Que E4 necesite series largas |
| P3 · `contexto` `vistas` · CX2–CX6 (vistas derivadas, proyección de contexto, deltas de spec) | Que E0 o E4.3 no alcancen sus techos con medios más simples |
| P3 · `SDD` `fases` · Capacidades nuevas del modo SDD (migrarlo al CLI, trocear su protocolo, gate de entrada agrupado) | Que usuarios del modo SDD lo pidan con un caso concreto |
| P3 · `políticas` `aprendizaje` · Dream-RSI y aprendizaje de políticas | Que exista una política fija con evaluador congelado y cohorte de holdout |
| P3 · `Claude` `herramientas` · M6 de la comparativa del 2026-11-16: herramientas nativas `ospec_*` en Claude, registradas por un mod con `$.tool.register` | Que el escape de argumentos por Bash (`--quote`, `--answer`) cause un fallo real, o que la API de mods salga de early access; el coste fijo es una segunda ruta de código, tokens de esquema en cada petición y un tope de 10 minutos por ejecución |

## Base entregada

Lo que ya existe y en qué ítem se aprovecha. El detalle de cada pieza está en el [roadmap archivado](archive/2026-10-03-harness-evolution-kernel.md).

| Estado | ID | Qué dejó | Uso en este roadmap |
| --- | --- | --- | --- |
| `done` | **O2B** | Baseline `fixed` de control (v2.36.0) | Brazo de control de E4.1 |
| `done` | **O3** | Clarify condicional | Gate de ambigüedad de IDD (E1.2) |
| `done` | **O4+O5** | Review selectivo y linaje acotado | Review por obligación (E1.4) |
| `done` | **O6A** | Archive híbrido transaccional | `ospec close` (E1.4); deuda en E5.6 |
| `done` | **K1** | Contract suite, vocabulario y clasificación (v2.37.0) | Señales de impacto (E1.3) |
| `done` | **K2** | Lifecycle, Minimal Kernel Harness e invariantes (v2.38.0) | Retirado en v2.97.0; `k1-compat` y el reducer de fases siguen |
| `done` | **K2.1** | Authority Store (CAS), OperationPermit y semántica de efectos (v2.39.0) | Retirado en v2.97.0 |
| `done` | **K2a** | Headless Conformance Host y adapter de referencia, implemented en v2.40.0 | Retirado en v2.97.0 |
| `done` | **K3** | Identidades de ejecución y Candidate (v2.42.x) | Cableado: Candidate v2 del linaje de review (E1.4) |
| `done` | **`k3-readiness-remediation`** | Relación, successor y empaquetado reconciliados; archivado | — |
| `done` | **K4a** | Execution Graph compiler, Obligation Manifest y replay (verificado en v2.45.7) | Cableado vía el binding K7 del review (E1.4) |
| `done` | **K5** | Budgets, failures y recovery (v2.45.13) | Retirado en v2.97.0 |
| `done` | **K6a** | Aislamiento de workers y cápsula de work order (v2.46.0–v2.47.2) | Retirado en v2.97.0, salvo `worker-workspace` (congelado) |
| `done` | **K4b** | Repair shadow execution (v2.48.x) | Retirado en v2.97.0: la reproducción la prueban las dos ejecuciones de `ospec check` |
| `done` | **K6b** | Verifier independiente, provenance y Assurance Graph (v2.55.0) | Lo distribuido sigue vía K7; el resto, congelado con dueño E1.4 |
| `done` | **K6c** | Challenges adversariales por política (v2.56.x) | Catálogo e integridad siguen; planner, runner, mutator y budget retirados en v2.95.0 |
| `done` | **K6d** | Delta de complejidad y arquitectura, advisory | Sin consumidor: E3.1 no lo usa (exige nueve dimensiones y un candidato congelado que IDD no produce) |
| `done` | **PP1/PP2** | Elegibilidad de rutas con suelos de riesgo; contrato lite compacto | Señales de impacto (E1.3) |
| `done` | **CX0/CX1** | Medición de contexto; envelope y reducer de estado | E0.0 y E1.2 |
| `done` | **Binding de identidad de operación** | Gate de ambigüedad en SubagentStop (v2.69.0) | Retirado en v2.95.0: E1.2 se entregó sin él |
| `done` | **K7 mínimo** | Binding de review con Candidate y Policy, lineage v3 (v2.70.0) | E1.4 |
| `done` | **K8 mínimo** | `CandidateEvaluationAttestation` (v2.71.0–v2.73.1) | Código retirado en v2.95.0; el esquema sigue en `schemas/kernel` |
| `done` | **K12 focal** | Oracle por fixture, campaña de maquinaria y cohorte de 22 tareas (v2.70.0–v2.78.0) | Pilot y campaign executor retirados en v2.96.0; el resto, en v2.105.0 (E4.1 usa su propio record y conserva solo el intervalo por tarea) |
| `done` | **Piloto Adaptive Repair** | Checkpoint determinista `continue` (v2.79.0) y calibración con agentes reales `continue` (v2.80.0) | Obligación de reproducción (E1.4) |
| `done` | **Engram por target** | Configuración automática en los 7 targets (v2.81.0) | E3.5 |

## Historial

- 2026-12-08: `precompact-summary-instructions` (IDD), publicado en v2.194.0 junto con `context-cost-measure`. Dentro de E1.128, sin cerrarlo: en Claude Code el build pasa `--summary-instructions` al `pre-compact` y el hook imprime instrucciones para el resumen de la compactación (lo que conservar, la ruta de la transcripción y cada cambio IDD abierto con su siguiente paso, hasta 9.000 bytes). Los demás hosts siguen con `{"continue":true}` (REQ-hooks-037).
- 2026-12-08: `context-cost-measure` (IDD, #599), sin versión propia porque el script no va en el plugin. Primera parte de E1.128: `scripts/measure-session-context.js` reparte por origen el contexto de una sesión de Claude Code a partir de su transcripción, y la ficha recoge la línea base de seis sesiones. Lo que es de ospec ocupa entre el 4 y el 7 % del pico, y el coste por cambio no ha crecido: se redujo la ventana. Faltan los recortes y la segunda medida.
- 2026-12-07: `stop-nudge-waits` (IDD, #569), publicado en v2.193.0. E1.112 hecho: el nudge del hook `Stop` calla mientras Claude Code avisa de trabajo en segundo plano o de un despertar programado (`background_tasks` o `session_crons` no vacíos), y el gate nuevo `user-decision`, el undécimo, registra una pregunta al usuario fuera del catálogo y calla el nudge hasta su respuesta; paridad Node y Go con casos compartidos. Sigue E1.113 `check-declarations-first` (#570).
- 2026-12-05: `opencode-install-discovery` (IDD, #580), publicado en v2.192.4. E1.121 hecho: `setup:opencode` escribe las reglas globales en un bloque marcado de `<configDir>/AGENTS.md`, retira el glob roto `instructions/*.md` y poda `instructions/` heredadas; `dist/opencode` y `install:opencode` colocan las skills en `.opencode/skills/` (con poda de `skills/` heredada al regenerar) y fusionan `opencode.json`/`opencode.jsonc` en formato V2 `mcp.servers` migrando entradas V1; los agentes omiten `name:` y pasan a `permission:` con `"*": deny`; `OPENCODE_CONFIG_DIR` > `$XDG_CONFIG_HOME/opencode` > `~/.config/opencode` quedan unificados en instalador, doctor, `engram-detect` e `install-target`; y `ospec doctor` da `error` ante la instalación anterior. Verificado en vivo en OpenCode 2.0.32 (`opencode/deepseek-v4.1-flash-free` e instalación local aislada). Sigue E1.112 `stop-nudge-waits` (#569).
- 2026-11-26: `execution-mode-choice` (IDD), publicado en v2.190.0. E1.109 hecho: con dos o más fases pendientes en `docs/roadmap.md`, `ospec next` sin cambio abierto y `ospec close` devuelven `execution_mode`, con la cola y la orden `ospec auto start`, y las skills `idd` y `foundation` preguntan interactivo o automático; una respuesta vacía es interactivo. No aparece con un cambio abierto, con `mode: sdd` ni durante una ejecución. Sigue E1.110 `auto-conductor-hosts`.
- 2026-11-26: `auto-conductor` (IDD), publicado en v2.189.0. E1.108 hecho: `ospec auto start --item "<petición>"...` trabaja una cola de peticiones con una sesión de Claude Code sin interfaz nueva por cambio; responde `open-facts` con las recomendaciones (`delegated`), para en el resto de gates, hace el commit de cada cambio cerrado y se sigue con `status`, `resume` y `stop`. La respuesta delegada exige la ejecución registrada en `.ospec/auto/`. Antigravity pasa a E1.110. Sigue E1.109 `execution-mode-choice`.
- 2026-11-26: `delegated-answers` (IDD), publicado en v2.188.0 junto con `release-shipped-changes`. E1.107 hecho: `ospec record recommendation` guarda la recomendación de cada pregunta de un gate, y una ejecución automática autorizada resuelve `open-facts` con la fuente `delegated` tras un turno; el resto de gates sigue esperando al usuario. El [ADR 0013](../architecture/decisions/0013-respuestas-delegadas.md) enmienda el principio 8 y fija que el conductor pone `OSPEC_AUTO_RUN` solo en su llamada a ospec, nunca en la sesión del modelo. Sigue E1.108 `auto-conductor`.
- 2026-11-25: `release-shipped-changes` (IDD), sin versión propia: sale con la siguiente. `delivery.release` pasa a `batched`. `AGENTS.md` y `CONTRIBUTING.md` dicen qué PR publica versión (la que cambia lo que el plugin entrega), que una versión agrupa lo fusionado desde la anterior y cuándo una PR lleva varios commits.
- 2026-11-24: `roadmap-auto-mode` (IDD), publicado en v2.187.1. El roadmap gana E1.107 a E1.110, el modo automático de IDD, por delante de E1.79, con el [análisis](../analysis/2026-11-24-modo-automatico.md) de lo que permite cada host. E5.5 queda absorbido.
- 2026-11-24: Remediación completa del target `antigravity` para Antigravity `agy 1.5.14`/`1.5.15` (Cadena 1: `agy-01-pretooluse-stop`, `agy-02-agents-tools`, `agy-03-commands-rules-mcp-hygiene`, `agy-04-model-tiers`, `agy-05-validator-doctor-engram-docs` y `agy-06-native-plugin`), publicada en v2.187.0. Cierra el bypass `PreToolUse` (`write_file`/`edit_file`/`read_file`), adopta `toolMap` AGY 1.5.14, aislamiento `review-*`, meta-comandos SDD como skills planas, globs `**/`, tiers nativos (`pro`, `inherit`, `flash`, `flash_lite`), permisos `mcp(engram/<tool>)`, validador estricto, sondas `ospec doctor` y empaquetado como plugin nativo (`.antigravity-plugin/plugin.json`, `plugins/ospec-workflow` con migración atómica de legado y `--workspace`), con 0 bytes de diferencia en los artefactos transformados de los otros seis targets.
- 2026-11-23: `own-utility-skills` (IDD), publicado en v2.186.0. E1.106 hecho: issue-creation, branch-pr y skill-registry con texto propio y alineadas con el harness, con la orden nueva `ospec registry`. La sección de gentle-ai sale de `NOTICE` y el README cuenta el origen. E5.15 se amplía a las skills y convenciones del proyecto.
- 2026-11-22: `chain-merge-retarget` (IDD), publicado en v2.185.5. Arreglo pedido por delante de E1.106. En una cadena, `chained-pr` y el paso 6 de AGENTS.md reapuntan la PR siguiente antes de fusionar la anterior con `--delete-branch`, y el playbook explica cómo reabrir una PR que el host cerró al borrar su rama base.
- 2026-11-21: `own-sdd-shared-orchestrator` (IDD), publicado en v2.185.4. Quinto cambio de E1.105: `_shared`, el agente orquestador y dos frases de `sdd-baseline` y `sdd-reconcile` con texto propio, con una sola regla sobre quién escribe `state.yaml`. E1.105 hecho.
- 2026-11-20: `own-sdd-init-onboard-archive-clarify` (IDD), publicado en v2.185.4. Cuarto cambio de E1.105: sdd-init, sdd-onboard, sdd-archive y sdd-clarify con texto propio; sdd-onboard pasa a ejecutor que termina en verify.
- 2026-11-20: `own-sdd-verify` (IDD), publicado en v2.185.4. Tercer cambio de E1.105: sdd-verify, `strict-tdd-verify.md` y `report-format.md` con texto propio.
- 2026-11-20: `own-sdd-design-tasks` (IDD), publicado en v2.185.4. Segundo cambio de E1.105: sdd-design y sdd-tasks con texto propio.
- 2026-11-20: `kind-mismatch-content-answer` (IDD), publicado en v2.185.4. Arreglo de B9 que salió del segundo cambio de E1.105: el gate `contract-removal` deja seguir como refactor, con la respuesta del usuario, al que quita de la documentación una línea que solo parece un contrato.
- 2026-11-20: `own-sdd-phase-skills` (IDD), publicado en v2.185.4. Primer cambio de E1.105: sdd-explore, sdd-propose y sdd-spec con texto propio.
- 2026-11-20: `own-sdd-apply` (IDD), publicado en v2.185.3. E1.101 hecho: `sdd-apply` con texto propio, y `NOTICE` medido contra todo el historial de gentle-ai, con E1.105 y E1.106 para el resto. Con el seguimiento `overlap-windows-eof`: en Windows, la tubería rota llega como `EOF`.
- 2026-11-19: `stop-count-before-trace` (IDD), publicado en v2.185.1. Seguimiento de `retract-answer-offer`. El Stop vuelve a contar el fin de turno antes de cargar la traza, como desde v2.168.9, para que el plazo del lanzador no lo deje sin contar, y lo descuenta cuando pide al agente que siga.
- 2026-11-19: `retract-answer-offer` (IDD), publicado en v2.185.1. Arreglo pedido por delante de E1.101.
  - Cuando la obligación que sigue viene de `persistent-data`, `public-contract` o `security-boundary` y `record retract` aceptaría la respuesta del usuario, `ospec next` y el `next` de cada comando que escribe la ofrecen junto a la obligación: `next_step.retract` con lo que el usuario confirma, los hits que cubre y el comando. El texto la imprime con una línea `answer covers:` por hit.
  - La línea del paso de los hooks (Node y Go) nombra esa salida y remite a `ospec next`, que es quien lee el diff. La razón del Stop ya no dice que el paso no necesite respuesta del usuario.
  - Sin un diff legible, `next` omite la oferta y no falla.
  - La respuesta que retira una señal pasa por la valla de turnos de E1.49, que hasta ahora solo cubría los gates: cada señal guarda el turno en que se registró, y una retirada `--source user` sin un fin de turno desde entonces queda `user-unverified`; `record retract` y `close` avisan. Lo pidió la revisión de confianza, porque `next` ofrece ahora la retirada en cada paso.
  - Un Stop que pide al agente que siga ya no cuenta un fin de turno: el agente continúa sin que el usuario haya respondido, así que una respuesta registrada en esa continuación sigue vallada.
- 2026-11-18: `sink-next-line-adjacent` (IDD), publicado en v2.185.0. Seguimiento de E1.102. El diff guarda el número de cada línea añadida, y el valor partido de un sink sigue en la línea de abajo del fichero, cambie o no, en vez de en la siguiente línea añadida, que podía ser de otro hunk.
- 2026-11-18: `sink-catalog-xss-crypto` (IDD), publicado en v2.185.0. E1.102 hecho: salida HTML sin escapar y cifrado débil en el catálogo de sinks.
  - `scripts/lib/idd-sinks.js` detecta CWE-79 en JS, en las plantillas de Vue, Svelte, Astro, HTML, Razor, ERB, EJS, Handlebars, Jinja y Twig, y en Python, Go, C#, Ruby, PHP y Rust. No cuenta cuando la propia línea muestra el valor constante, escapado o saneado.
  - El cifrado débil (DES, 3DES, RC2, RC4, Blowfish y el modo ECB) cuenta en la llamada que elige el algoritmo, en los nueve lenguajes del catálogo.
  - Las reglas de JS miran también los scripts de los `.vue`, `.svelte`, `.astro` y `.html`, y las plantillas de servidor pasan a ser código de producto.
  - En unas 770 000 líneas de 17 repositorios locales no se pierde ningún sink; las 8 líneas nuevas son de CWE-79.
  - Entra E1.104 `ui-file-server-templates`, fuera del orden ▶. El orden ▶ sigue con E1.101 `own-sdd-apply`.
- 2026-11-18: `own-sink-catalog` (IDD), publicado en v2.184.0. E1.100 hecho: catálogo propio de sinks de seguridad.
  - `scripts/lib/idd-sinks.js` ordena sus reglas por debilidad y por lenguaje y ya no adapta el catálogo de gentle-ai ni lleva su aviso.
  - Conserva cada sink que se detectaba, con su etiqueta, y detecta las formas que se escapaban de las mismas debilidades y la comprobación de host SSH desactivada (CWE-322).
  - `chmod` cuenta con cualquier modo que deje escribir a otros; un fichero que se crea pasa por la umask y solo cuenta con 0777.
  - En unas 700 000 líneas de código de producto de 16 repositorios, los únicos hits nuevos son cinco `exec(compile(...))` de Python.
  - Entran E1.102 `sink-catalog-xss-crypto`, justo detrás, y E1.103 `product-ext-mts-cts`, fuera del orden ▶. El orden ▶ sigue con E1.102.
- 2026-11-17: `own-skills` (IDD), publicado en v2.183.0. E1.98 hecho: skills propias en lugar de las que conservaban texto de gentle-ai, y el idioma del proyecto declarado.
  - `chained-pr`, `cognitive-doc-design`, `comment-writer`, `judgment-day`, `skill-creator` con su guía de estilo, `work-unit-commits` y las referencias de testing de `stack-go` tienen texto propio: 0 % de líneas de 30 caracteres o más idénticas a las de gentle-ai. Citan `ospec team` en lugar de repetir lo que calcula el CLI.
  - La guía de estilo y la sección 3 de la spec de skills piden lo que el tooling lee: las reglas, bajo un encabezado que acaba en `Rules`. La sección 4.3 describe ahora la extracción que hace el código.
  - `delivery.language` declara el idioma del proyecto (REQ-idd-029). `ospec team` da sus reglas y `ospec next` la etiqueta en cada paso; sin declarar, `next` sugiere `language-undeclared`. Ninguna skill fija el español, y este repositorio declara `es`.
  - `NOTICE` lista solo `sdd-apply` en la sección de gentle-ai.
  - El orden ▶ sigue con E1.100 `own-sink-catalog` y E1.101 `own-sdd-apply`.
- 2026-11-17: `docs-figures-drift` (IDD), publicado en v2.182.1. E1.78 hecho: las cifras públicas siguen a su fuente y las licencias de las skills cuadran.
  - `scripts/docs-figures.test.js` falla si `README.md`, `README.es.md`, `docs/en/` o `handbook/` (salvo `historia/`) dan otra cifra de gates, targets o revisores que `internal/iddsession/catalog.json`, `scripts/lib/target-profiles` o `agents/review-*`. El quickstart y el catálogo del handbook decían seis gates; ahora dicen nueve.
  - El quickstart en inglés está en `docs/en/quickstart.md`, enlazado desde los dos README en inglés.
  - Las 55 skills declaran `MIT AND Commons-Clause`. `NOTICE` lleva los avisos MIT de gentle-ai, ECC y Caveman, y el plugin del marketplace de Claude publica `LICENSE` y `NOTICE`.
  - El orden ▶ sigue con E1.98 `own-skills`.
- 2026-11-17: `change-request-log` (IDD), publicado en v2.182.0. E1.77 hecho: `change.md` guarda las palabras literales del usuario.
  - La sección nueva `Request and answers`, entre `Intent and acceptance` y `Plan`, la escribe solo el CLI: la petición (`--request`) y cada respuesta del usuario que guarda `state.yaml`, la de cada gate y la de cada retracción con `--answer`, numerada por su hora (`Answer 2 — open-facts, user, <fecha>`) y citada línea a línea.
  - `state.yaml` guarda la hora de la petición (`intent.requested_at`) y la de cada respuesta (`resolved_at`). Una respuesta anterior dice `no date` y va delante, así que ninguna se renumera.
  - Los marcadores de `change.md` solo cuentan como línea entera, de modo que una respuesta que contenga un marcador o un título `## ` no corta ningún bloque. Un `change.md` de un cambio abierto antes recibe la sección en la siguiente escritura.
  - Los encargos de `review-trust` y `review-correction` llevan `request_log` (ruta, sección y número de entradas) cuando el log tiene alguna, fuera del digest.
  - La regla 2 de la skill de IDD pide `--request` con las palabras del usuario.
  - El orden ▶ sigue con E1.78 `docs-figures-drift`.
- 2026-11-17: `secret-guard-file-kinds` (IDD), publicado en v2.181.1. E1.95 hecho: los guards de secretos distinguen el fichero de configuración, la clave bajo `.ssh` y el directorio.
  - En un fichero de configuración (`.yml`, `.yaml`, `.ini`, `.properties`, `.toml`, `.conf`, `.cfg` y los JSON de configuración por nombre) la censura y el pre-commit ven `password: valor` sin comillas, una contraseña solo de letras y un `api_key: …` en minúsculas. El resto del fichero se lee entero, y las traducciones quedan fuera.
  - Bajo un directorio `.ssh` todo fichero cuenta como clave privada salvo `config`, `known_hosts`, `authorized_keys`, los `*.pub` y pocos más; leer el directorio entero también se deniega.
  - Un directorio no es una clave por su nombre: `rg TODO id_service/` pasa, y un fichero `id_deploy` se sigue denegando.
  - El corpus compartido gana la sección `files` y el campo `config`, y fija los tres casos en Node y Go.
  - Hubo dos revisiones de confianza (Opus), aprobadas sin hallazgos bloqueantes. Sus avisos se corrigieron dentro del cambio: una búsqueda que nombra el fichero solo por `glob` mantiene la confirmación de lectura, una contraseña con `#`, `;` o `,` dentro se censura entera y un `cd` previo desactiva la exención de directorio. El `cd` dentro de una función o de una rama de `case` queda para E1.96.
  - El commit del archivo IDD saltó el escáner de secretos del pre-commit (`DISABLE_AGENT_SHIELD=true`, con la aprobación del usuario, como excepción): `state.yaml` guarda los hallazgos de los revisores, que citan contraseñas de ejemplo, y es un fichero del CLI. E1.97 quita esa fricción.
  - El orden ▶ sigue con E1.77 `change-request-log`.
- 2026-11-17: `reviewers-premium-tier` (IDD), publicado en v2.181.0. E1.93 hecho: los seis revisores corren en el tier `premium`.
  - `review-trust`, `review-correction`, `review-runtime`, `review-evolution` y `review-efficiency` pasan de `default` a `premium` en `models.yaml`. En Claude se generan con `opus`; en los demás hosts, con el modelo que el usuario asignó a `premium`, o el de la sesión.
  - El validador no gana un suelo: cualquier tier conocido sigue siendo válido para un revisor. El test de contrato de tiers comprueba ahora también el modelo generado de los seis revisores en cada target.
  - El usuario pidió que la elección sea automática y valga para todos los agentes. E1.94 pasa de `review-tier-by-risk` a `execution-profile-by-risk`: tier y effort por encargo, calculados por el CLI sobre el suelo de `models.yaml`, que solo suben.
  - El orden ▶ sigue con E1.95 `secret-guard-file-kinds` y E1.77 `change-request-log`.
- 2026-11-17: `secret-guard-alignment` (IDD), publicado en v2.180.1. E1.92 hecho: el escáner de secretos del commit y la censura de salida ven lo mismo.
  - Los dos clasifican un nombre por su última palabra y comparten la forma de secreto. El escáner ve el camelCase y deja pasar el `key` de un elemento, de una traducción o de un almacenamiento. Sobre los ficheros versionados de nueve repositorios del usuario, las líneas que bloquearían un commit bajan de 209 a 62.
  - El pre-commit bloquea, línea a línea, lo que marca el escáner o censuraría la censura, y da el fichero, la línea y el tipo. Una línea con `ospec:allow-secret` no se escanea.
  - Un fichero denegado por nombre se deniega por cualquier vía de shell que lo lea: más lectores, detrás de `sudo`, en `bash -c`, en una sustitución `$(…)` o en el código de `python -c`. Una clave SSH se deniega además como argumento de cualquier comando, salvo los que la usan sin imprimirla (`ssh -i`, `chmod`, `ls`). Una clave TLS que usa `curl` u `openssl`, un `.npmrc` que usa `npm` o una palabra que solo parece una clave (`id_token` como patrón de búsqueda, `jq .data.key`) pasan: la regla de «cualquier comando» para todos los ficheros denegados daba esos falsos positivos y se estrechó.
  - La censura gana las cadenas de conexión, el `Key` opaco de un `appsettings.json` y `contraseña`, y usa el modo de fichero sensible cuando un comando de shell lee un `.env`.
  - Hubo cinco revisiones de confianza (Opus). La cuarta encontró un lector que pasaba dentro de un subshell entre paréntesis; se corrigió con las sustituciones de proceso, los comodines bajo `.ssh` y el `timeout` como envoltorio. Lo que no cabía en una corrección acotada queda en E1.95 `secret-guard-file-kinds`.
  - Las dos primeras aprobaron con avisos, corregidos en el mismo cambio: tokens con `:` o con puntos y claves de proveedor que el escáner nuevo dejaba pasar, en todas sus formas de escribirse, y lecturas por sustitución de comandos, también detrás de un apóstrofo en un comentario o en un heredoc.
  - Sigue fuera de la censura la contraseña solo de letras en un JSON con la clave entre comillas. Lo cierra E1.95, con un modo de fichero de configuración que el usuario aprobó.
  - El orden ▶ sigue con E1.93 `reviewers-premium-tier` y E1.95 `secret-guard-file-kinds`; E1.94 `review-tier-by-risk` queda detrás de E1.79.
- 2026-11-17: `open-change-nudge` (IDD), publicado en v2.180.0. E1.51 hecho: un cambio IDD abierto ya no se queda sin `close` sin que nadie lo vea.
  - SessionStart da al modelo cada cambio abierto con su siguiente paso, también en un proyecto sin `openspec/config.yaml`. Stop pide una vez por huella que siga con uno que la sesión movió, cuando su paso no necesita al usuario y no hay ningún gate abierto. `DISABLE_IDD_NUDGE=true` lo apaga.
  - Los 7 targets pueden pedirlo, cada uno en su forma; los validadores fijan la matriz, y los casos compartidos fijan la paridad entre Node y Go. Quedó verificado en vivo en Claude Code y, en parte, en OpenCode.
  - El commit de los targets saltó el escáner de secretos del pre-commit (`DISABLE_AGENT_SHIELD=true`, con la aprobación del usuario) por un falso positivo: la clave `ospec-open-changes` del plugin de OpenCode, en un campo `key`. Del análisis de ese día sale E1.92 `secret-guard-alignment`.
  - El orden ▶ sigue con E1.92, que el usuario colocó por delante de E1.77 `change-request-log`.
- 2026-11-17: `counterproof-editable-install` (IDD), publicado en v2.179.1. E1.76 hecho (#523): con una instalación editable en `.venv` y layout `src/`, la contraprueba importa el producto de la base.
  - En la copia de las dependencias, las rutas absolutas al repositorio de los `.pth`, `.egg-link` y finders editables de `site-packages`, y de los scripts con shebang de un virtualenv, apuntan al directorio temporal; el comando y su control corren con `PATH`, `VIRTUAL_ENV` y `PYTHONPATH` cambiados igual.
  - Quedan fuera los lanzadores `.exe` de Windows, y un editable que apunta a un build dentro del repositorio da un rojo no concluyente.
  - El orden ▶ sigue con E1.51 `open-change-nudge`.
- 2026-11-16: `open-facts-by-risk` (IDD), publicado en v2.179.0. E1.75 hecho, R2 de la comparativa con gentle-ai: la pregunta obligatoria de #390 queda donde hay riesgo.
  - Una feature con `public-contract`, `persistent-data` o `security-boundary` en el plan sigue preguntando al menos una categoría; sin ellas basta la cobertura con `--cite` y `--quote`. El escenario `public-library` de #390 deriva `public-contract` por el `package.json` publicado, así que la garantía sigue donde nació.
  - Una de esas señales que llega después deja la pregunta debida: `next` devuelve `ask-open-facts`, `check` pide la decisión sobre `open-facts` y `close` se niega con `facts-unasked` hasta que el `record intent` repetido convierte una cita en pregunta.
  - El orden ▶ sigue con E1.76 `counterproof-editable-install`.
- 2026-11-16: `roadmap-gentle-ai-comparison` (IDD, solo documentación, sin versión propia). Entran E1.75 a E1.91, de la [comparativa del harness, el uso y el producto frente a gentle-ai](../analysis/2026-11-16-comparativa-gentle-ai.md), y las tres issues abiertas sin ítem (#520, #522 y #523).
  - Las propuestas R1 a R13 y los mods M0 a M6 se contrastaron con el código antes de entrar. R4 queda en E1.52 → E1.59 → E1.60, con las lentes según el nivel de E1.79; R5 entra en E4.13, R10 en E5.9 y R11 detrás de E1.28; R7 y R8 los sustituyen los mods; M6 pasa a «Aparcado».
  - El usuario fijó el orden: E1.75, E1.76, E1.51, E1.77, E1.78, E1.79, E1.80 y E1.81 antes de 4c2, E1.70, 4d, los avisos del guard y PR5 a PR8; E1.82 a E1.84 detrás de E1.60, y E1.85 a E1.87 detrás de E4.13. E1.88 a E1.91 quedan fuera del orden ▶. Sigue E1.75 `open-facts-by-risk`.
- 2026-11-16: `counterproof-isolated-dependencies` (IDD), publicado en v2.178.2. Cierra #518, el informe de retama-landing: la contraprueba de E1.48 enlazaba con permiso de escritura los directorios de dependencias del proyecto en su árbol temporal, y un comando que reinstalaba en la base (pnpm 12) escribía en los del proyecto. Ahora cada montaje lleva una copia, clonada donde el sistema de ficheros lo admite; un enlace absoluto dentro del repositorio apunta al árbol temporal, y en Windows un enlace a un directorio es un junction. Quedan fuera, en el handbook, los enlaces que salen del repositorio y las rutas absolutas dentro de los ficheros (shebangs de `.venv/bin`, `.pth` editables). Sigue la PR de solo documentación con el plan de la comparativa con gentle-ai.
- 2026-11-16: `ci-speed-flakes`, `ci-shards-rebalance`, `ci-serial-timing-tests`, `ci-serial-browser-checks` y `ci-dist-test-isolation` (IDD), publicados en v2.178.1, dentro de E1.30, que sigue abierto. El job más lento de Validate Harness pasa de 672 s de mediana a 371 s. `scripts/ospec.test.js` se parte por áreas, `check.js` corre después de la fase paralela y de uno en uno los tests con plazo real (`SERIAL_TESTS`, con los que miden tiempo de pared y las comprobaciones de navegador del bench), Windows pasa a 4 shards y macOS a 3, y el pre-commit ejecuta las partes `<nombre>.<parte>.test.js` de un módulo. El siguiente cambio arregla la contraprueba que escribe en el `node_modules` del proyecto (#518), y después sigue E1.51.
- 2026-11-15: `idd-change-abandon` (IDD), publicado en v2.178.0. E1.57 hecho, cierra #409. El usuario lo adelantó en el bloque C: era el recordatorio pendiente del informe de fricciones del 2026-11-14, y un proyecto real esperaba por él para sacar un cambio abierto sin versionar.
  - `ospec abandon --change <id> --reason [--superseded-by <id>]` abre el gate `abandon`, que se pregunta antes que cualquier otro, y no archiva nada. Con la respuesta del usuario el cambio pasa a `idd/archive/` con `status: abandoned`, sin checks, revisiones, entrada en el changelog ni registros de memoria, y el árbol de trabajo no cambia. `--cancel` retira la pregunta y `ospec abandon --change <id>` termina un archivado interrumpido (REQ-idd-028; REQ-idd-008 pasa a nueve gates).
  - El orden ▶ no cambia en lo demás: siguen 4c2 y E1.70 `fitness-baseline-failing`. E1.51 `open-change-nudge`, que dependía de E1.57, ya tiene su salida y sigue en su sitio del bloque C.
- 2026-11-13: `move-change-base` (IDD), publicado en v2.175.0. Fuera de la cola: lo pidió una sesión de un proyecto real con el OK del usuario, porque `ospec close` no podía cerrar un cambio cuya base era anterior a los commits de otro cambio ya archivado.
  - `ospec record base --to <rev> --reason` abre el gate `base-moved` con los commits y las rutas que salen del diff, y la respuesta del usuario adelanta la base a un commit descendiente, deja el movimiento en `base_moves` y devuelve `checks-pass` a pendiente. `close` sigue derivando contra la base del estado (REQ-idd-008, ahora con ocho gates, y REQ-idd-014).
  - El orden ▶ no cambia: siguen 4c2 y E1.70 `fitness-baseline-failing`.
- 2026-11-13: `sdd-runtime-prose` (IDD), publicado en v2.174.1. Cierra PR4c de la review general: la prosa SDD ejecuta el runtime instalado en todos los hosts y `handbook` se puede enrutar.
  - El generador resuelve `{{ospec-runtime}}` a `${CLAUDE_PLUGIN_ROOT}` en Claude y al marcador del instalador en el resto; los instaladores restauran los marcadores en orden inverso. `apply-resume` distingue ids de cualquier profundidad y devuelve las casillas que no reconoce, `verify-lineage-recheck.js` se distribuye y `handbook` es ruta contextual con `--handbook` (REQ-routing-013, REQ-routing-017).
  - El usuario lo pidió por delante de E1.70 y dejó el CLI fino `ospec sdd <op>` para una PR propia justo detrás (4c2). Siguen 4c2 y E1.70 `fitness-baseline-failing`.
- 2026-11-12: `check-path-scope` (IDD), publicado en v2.174.0. Es E1.67 (#499): un check de `idd/config.yaml` puede declarar las rutas que lo justifican.
  - `ospec check` no ejecuta un check acotado mientras el diff del cambio contra su base no toque ninguna de sus rutas, ni en la contraprueba; la evidencia de `checks-pass` lo nombra en `skipped` con su motivo y `close` lo avisa. Un check que el cambio añade o cambia corre una vez, cambiar sus rutas abre `checks-changed` y al menos un check queda sin rutas (REQ-idd-013, REQ-idd-014).
  - Sigue E1.70 `fitness-baseline-failing`, el último de las fricciones de proyectos reales.
- 2026-11-12: `idd-friction-fixes` (IDD), publicado en v2.173.1. Son E1.64, E1.65, E1.66, E1.68 y E1.69, los cinco arreglos acotados de las fricciones de proyectos reales (#483, #500, #494, #501 y #502), en un solo cambio por decisión del usuario.
  - `idd/config.yaml` entra en el diff y en la huella; un documento declarado es producto para la contraprueba; el primer gate de un repositorio cuenta desde 0; `impact.build_scripts` declara los scripts de herramienta; y un impacto declarado de menos se puede subir antes de cerrar.
  - E1.68 y E1.69 se adelantan a E1.67 `check-path-scope`, que es una feature con su propio gate de alcance. Sigue E1.67, y después E1.70 `fitness-baseline-failing`.
- 2026-11-12: `review-advisory-correction` (IDD), publicado en v2.173.0. Es E1.63, el primero de las fricciones de proyectos reales (#498).
  - Una revisión de confianza aprobada que congeló avisos gasta en ellos su corrección acotada: `ospec review correct --finding <id>` registra el arreglo y `review-correction` lo valida, sin revisión sucesora y sin contar para el tope de tres (REQ-idd-016). El linaje aprobado no se toca.
  - La versión lleva también la entrada de `friction-items-roadmap`, que no tuvo versión propia.
- 2026-11-11: `friction-items-roadmap` (IDD, solo documentación, sin versión propia). Entran E1.63 a E1.70 y E5.15, de la auditoría de sinergia entre ospec y dos proyectos reales que lo usan a diario.
  - Las sesiones de los dos proyectos auditaron sus cambios IDD archivados (40 y 66), y lo que le toca a ospec se comprobó contra el código antes de abrir #498 a #503. Con ellos entran #483, #490 y #494, los tres issues abiertos sin ítem.
  - El usuario colocó E1.63 a E1.70 por delante de lo que queda del bloque C, en ese orden, y dejó E5.15 fuera del orden ▶. Sigue E1.63 `review-advisory-correction`.
- 2026-11-11: `retract-contract-by-impact-path` (IDD), publicado en v2.172.2. Arregla #496, detectado usando IDD en un proyecto real: `public-contract` derivada por una ruta de `impact` dejaba el cambio sin salida cuando el diff no cambiaba el contrato y el proyecto no tiene documento de contrato.
  - `ospec record retract --signal public-contract` acepta la respuesta del usuario para las rutas que no son documento de contrato, atada a la huella de los cambios de cada una: otro cambio en la ruta u otra ruta de contrato devuelven la señal (REQ-idd-006).
- 2026-11-11: `yaml-readers-linear-blank-parity` y `review-limit-oversized-correction` (IDD), publicados en v2.172.1. Es la PR propia detrás de los lectores de `config.yaml`.
  - Los lectores de `state.yaml` son lineales ante un CR suelto o U+2028. El escáner, los proyectores y los lectores de estado de Node y Go recortan solo espacio, tabulador y CR, leen la misma clave y el mismo valor, y pasan el status a minúsculas igual (REQ-lifecycle-kernel-035, con dos corpus compartidos).
  - `ospec check` abre `review-limit` cuando la última revisión permitida espera una corrección que no cabe en una corrección acotada; antes el cambio quedaba en bucle (REQ-idd-016).
  - Para PR5 quedan las divergencias entre Node y Go que no son de blancos: desescapado JSON, `revision` con signo o de 20 dígitos, clave de fase con espacios, claves repetidas y una línea de secuencia bajo una fase.
- 2026-11-11: `foundation-delivery-handoff` (IDD), publicado en v2.172.0. Resuelve la issue #485: el hand-off de foundation pregunta `delivery:` con los valores de `ospec team` (la estrategia sale de `team.size`), pregunta por el remoto y termina ofreciendo el commit de la fundación, sin ejecutar nada de git sin un sí explícito.
  - En modo delegado, el agente sin shell devuelve esas preguntas en `open_questions` al orquestador. No cambia el CLI (decisión del usuario).
- 2026-11-11: `idd-kind-change` (IDD), publicado en v2.171.8. Arregla #491, detectado usando IDD en un proyecto real: un cambio abierto como `bug` que era un `feature` (o al revés) quedaba atascado.
  - `feature` → `bug` cuenta como subida, porque añade `repro-test`. `bug` → `feature` quita `bug-fix`, retira una `repro-test` pendiente y abre la puerta nueva `kind-change`, que solo resuelve el usuario y bloquea `close`.
  - Si el usuario dice que no, se vuelve a `bug` y la derivación reabre `repro-test`. REQ-idd-008 pasa a siete puertas.
- 2026-11-11: `idd-sql-tests` (IDD), publicado en v2.171.7. Arregla #488, detectado usando IDD en un proyecto real con Supabase: un test SQL (pgTAP, pg_prove, dbt) bajo un directorio de tests o con sufijo `_test`/`_spec` cuenta como test del diff, así que un arreglo de BD cierra `repro-test`.
  - `TEST_CODE_EXT` (`sql`) cuenta solo para tests: una migración `.sql` sigue sin ser test ni código de producto.
  - El motivo de un par o de `boundary-tests` sin test explica qué cuenta como test, y `handbook/idd/evidencia.md` pide un comando hermético para la contraprueba de un test de BD.
- 2026-11-11: `config-yaml-opaque-scalars` (IDD), publicado en v2.171.6. Es la PR propia detrás de los lectores de `state.yaml`: ningún lector de `config.yaml` lee una clave escrita dentro de un valor.
  - Los lectores de `openspec/config.yaml` (rutas, capacidades, baseline en Node y Go, team y override de atribución) reciben en blanco las líneas de un valor. El backend y los valores por defecto de ruta se leen con `readYamlScalar`, solo el hijo directo. Un override con un valor multilínea queda inválido.
  - `idd/config.yaml` rechaza con `config-invalid` un escalar de bloque, un valor multilínea y una entrada con otra sangría. `extractConfigDefaults` deja el backtracking exponencial, y los patrones de los lectores y del escáner son lineales también con un CR suelto, U+2028 o U+2029.
  - Detrás va, en una PR propia (decisión del usuario), lo que quedó fuera: los lectores de `state.yaml` con el mismo patrón ante un CR y la paridad de blancos del escáner (U+0085, U+FEFF). Después siguen 4c y 4d.
- 2026-11-10: `state-yaml-opaque-scalars` (IDD), publicado en v2.171.5. Es la PR propia detrás de PR4b: ningún lector de `state.yaml` lee una clave escrita dentro de un valor.
  - El escáner de continuaciones pasa a `scripts/lib/yaml-lite.js` e `internal/yamllite`, y los lectores reciben en blanco las líneas de un valor: escalares de bloque, planos y entrecomillados, etiquetas, anclas, colecciones flow y el valor en la línea siguiente. Es lineal y Node y Go coinciden.
  - El gate de archivado falla cerrado con un `state.yaml` malformado y solo cuenta el `verdict` a cuatro espacios bajo `phases.verify`. PreToolUse lee el `status` real del cambio activo.
  - Detrás va, en una PR propia (decisión del usuario), el arreglo de los lectores de `config.yaml`, con el patrón cuadrático de `readFlowScalar`; sigue 4c.
- 2026-11-10: `sdd-envelope-projection` (IDD), publicado en v2.171.4. Cierra PR4b de la review general: cada fase SDD llega a `state.yaml` en todos los hosts, con su propio envelope.
  - `scripts/phase-completion-run.js` proyecta la fase con el mismo reducer y el orquestador lo ejecuta tras cada fase en todos los hosts; las fases dejan de escribir `phases.*`.
  - SubagentStop (JS y Go) toma el envelope de `last_assistant_message` y del transcript del subagente, nunca del de la sesión principal cuando existe el del agente.
  - Los proyectores Node y Go toleran escalares de bloque y multilínea en `state.yaml`.
  - Detrás va, en una PR propia, el arreglo de los lectores de `state.yaml` que leen dentro de un bloque (decisión del usuario); sigue 4c.
- 2026-11-08: `sdd-archive-chain` (IDD), publicado en v2.171.3. Cierra PR4a de la review general: la transacción de archivado SDD ya no se queda bloqueada ni archiva sin review.
  - Un fallo sin escrituras en vivo y un rollback completo dejan reintentar el archivado desde `init`; un fallo con escrituras en vivo espera `--rollback`.
  - El preflight exige el linaje de `quality-review-gate` aprobado para archive cuando la ruta lo lista, y un `verify_lineage` cerrado.
  - El reducer proyecta `archive-pending` y solo la transacción escribe `archived` en la copia archivada.
  - PR4 se partió en 4a a 4d (decisión del usuario); sigue 4b.
- 2026-11-08: `local-git-gates` (IDD), publicado en v2.171.2. Cierra PR3b de la review general: los gates locales de git validan lo que git commitea.
  - El pre-commit pasa a `check.js --staged` el índice de `git commit -a` o con rutas (`--index`), y no le hereda los bypass de los hooks.
  - El escaneo de secretos evalúa solo las líneas que el commit añade frente a `HEAD`; un blob staged ilegible sigue bloqueando (ADR 0008).
  - `tdd_mode` y `trailers` se leen con un lector YAML-lite (`scripts/lib/yaml-lite.js`) que ignora comentarios y respeta secciones.
  - `.gitattributes` fija LF en todos los directorios de fixtures, salvo los de referencia del banco.
  - Los tres avisos que quedaron fuera del guard de atribución (un grupo `( … ) |`, un `sh -c` por tubería y `<>`) van en otra PR. Sigue PR4.
- 2026-11-07: `attribution-guard-gaps` y `attribution-stdin-feeders` (IDD), publicados en v2.171.1. Cierran los huecos del guard de atribución de la review general: el guard de atribución ya no deja pasar un commit o una PR por un fichero, por stdin ni por otras órdenes, y los hooks de git se instalan en la carpeta que usa git.
  - El guard PreToolUse revisa `git commit`, `git merge` y `gh pr create|new|edit|comment|review|merge|close|reopen` tras wrappers, grupos, `sh -c` y opciones globales; lee los ficheros de mensaje desde el directorio que usa git y sigue lo que alimenta un `-F -`. Lo que no puede leer, lo niega (ADR 0008).
  - `setup-git-hooks` y el doctor usan `git rev-parse --git-path hooks` (también desde un worktree) y no escriben con `core.hooksPath`; `npm install` los instala con `prepare`. Es el hallazgo 4 de PR3b.
  - Siete revisiones de confianza; la cuarta del primer cambio la autorizó el usuario. Quedan fuera, como límites del reconocedor literal, la sustitución de órdenes, las variables, los alias y `eval`, que cubren el hook commit-msg y el CI.
  - Sigue PR3b: los gates locales de git (hallazgos 2, 8 y 9). Entra en ese lote que el escaneo de secretos del pre-commit bloquea los commits que tocan los tests del guard de secretos.
- 2026-11-06: E1.50 `content-security-signal` (IDD), publicado en v2.171.0. `security-boundary` ya no sale solo de las rutas.
  - Un sink de seguridad en una línea que el diff añade a código de producto deriva la señal y su `trust-review`: TLS sin verificar, deserialización insegura, `eval`, un comando de shell compuesto (el `exec` de Node incluido), SQL concatenado o interpolado, un hash débil de credenciales, CORS con credenciales, permisos 777, JWT sin verificar, CSRF desactivado y XXE. El catálogo, por lenguaje, está adaptado del de gentle-ai (MIT) en `scripts/lib/idd-sinks.js`.
  - Un comentario, un test, la documentación o lo que el fichero ya tenía no la derivan. Solo la respuesta del usuario atada a los sinks que vio la retira; `--security` la declara a mano, y un sink que aparece después de aprobar la revisión de confianza la deja desfasada.
  - Ninguno de los 198 cambios de `idd/archive/` (26 347 líneas añadidas a código de producto) la deriva por contenido.
  - La PR añade E1.59, E1.60, E1.62 y E4.18, el plan del 2026-11-03 para cerrar la brecha del revisor frente a gentle-ai, y corrige la definición de E1.52.
  - Siguen los huecos del guard de atribución y PR3b, los gates locales de git.
- 2026-11-06: E1.61 `turn-fence-worktree` (IDD), publicado en v2.170.4. Una respuesta a un gate registrada en un `git worktree` fuera del proyecto ya no queda `user-unverified` cuando llega tras un fin de turno.
  - El CLI valla los gates con la suma de `.ospec/turns` del worktree y la del repositorio principal, donde cuenta el hook de una sesión que sigue en el proyecto. Las dos solo crecen, así que una cuenta vieja del worktree no tapa la del principal.
  - Los hooks de Node y Go no cambian, y fuera de un worktree enlazado la cuenta es la de antes.
  - Sigue E1.50 `content-security-signal`.
- 2026-11-03: `engram-auto-mode-allow` (IDD), publicado en v2.170.3, fuera del roadmap, por la issue #475. `setup:claude` añade reglas `permissions.allow` para las escrituras no destructivas de Engram, cuya entrada reescribe su hook y el modo auto de Claude denegaba; el arreglo de raíz va en Gentleman-Programming/engram#2231.
- 2026-11-03: E1.58 `contract-content-retract` (IDD), publicado en v2.170.2. Cierra #423: una doc que solo cita una ruta o un selector existente ya tiene salida.
  - `public-contract` que solo deriva el contenido de la documentación se retira con `record retract --answer … --source user`, como `persistent-data` desde E1.38. La respuesta queda atada a cada línea de contrato que vio (`<fichero> adds <API|selector>: <línea>`); una línea nueva o cambiada, o una ruta, devuelve la señal.
  - Una línea de contrato en un documento de contrato es el contrato mismo, así que rechaza la respuesta nombrando el documento (decisión del usuario al abrir el cambio).
  - Sigue E1.61 `turn-fence-worktree`.
- 2026-11-03: `pure-rename-signals` (IDD), publicado en v2.170.1, a petición de la sesión de app-restaurante. Un renombre puro ya no deriva señales de contenido.
  - `readGitDiff` detecta renombres con `--find-renames` explícito, aunque el repositorio diga `diff.renames=false`. Un renombre cuenta por sus dos rutas y solo aporta las líneas que cambia; uno que conserva el contenido no aporta líneas ni fuentes, también si se movió sin `git add`.
  - Las otras dos observaciones de la sesión pasan al bloque C, por delante de E1.50: E1.58 `contract-content-retract`, colocado, y E1.61 `turn-fence-worktree`, nuevo.
- 2026-11-03: `claude-router` (IDD), publicado en v2.170.0. Quien instala desde el marketplace recibe el router de Claude.
  - El router pasa a `~/.claude/rules/ospec-workflow.md`. `ospec router install|off|remove|status` lo gestiona, con `--scope project` para el equipo, y `setup:claude` migra el bloque de `~/.claude/CLAUDE.md`.
  - La build de Claude avisa al arrancar la sesión mientras falte el router y lo refresca tras actualizar el plugin. El doctor remite a `ospec router` y lee `CLAUDE_CONFIG_DIR`.
  - Prueba previa con Haiku (las reglas cargan como `CLAUDE.md` y el modelo no ve el `systemMessage`) y prueba real con la build. Dos revisiones de confianza; la primera quitó credenciales de la URL del marketplace del equipo.
  - Siguen un encargo de otra sesión, E1.50 y los huecos del guard de atribución.
- 2026-11-03: `handbook` (IDD), publicado en v2.169.0. La skill `handbook` sustituye a `sdd-document`.
  - Se instala en cualquier modo, con modo directo y delegado como `foundation`; el agente `handbook` solo llega con `--with-sdd` y el orquestador lo lanza sin comando.
  - `openwiki/` pasa a `handbook/`, con `handbook.json` (orden, etiqueta y público de cada grupo, idioma y web) y `.state.json`. `sync-handbook.mjs` ordena la web desde el manifiesto y no publica credenciales de `origin`.
  - `route-handbook.md` comprueba la frontera fuera del agente, también en cada retorno `blocked`. Cinco revisiones de confianza; la quinta, sin hallazgos.
  - Siguen los huecos del guard de atribución y PR3b: los gates locales de git.
- 2026-11-02: `copilot-stop-deadline` (IDD), publicado en v2.168.9. Cierra el pendiente (j) de PR3a: el test del hook Stop de Copilot global seguía agotando en Windows el plazo de 4 s del lanzador con tres intentos.
  - `stop.js` cuenta el fin de turno antes de cargar los módulos de la traza (5 módulos al arrancar en vez de 38), y un módulo de la traza que no carga deja el turno contado.
  - El test de Copilot no reintenta: ante el plazo del lanzador comprueba el conteo con el `stop.js` instalado, sin plazo. El reintento de `codex-hook-shell.test.js` queda igual, porque los suyos vienen de session-start.
  - Sigue PR3b: los gates locales de git.
- 2026-11-01: `ci-coverage-gaps` (IDD), publicado en v2.168.8. Es la PR3a de la review general del 2026-10-29: los huecos del CI y el pendiente (j) de PR2b.
  - `build-hooks.yml` corre en cada PR y en `main`, sin filtro de rutas y sin cancelar runs de `main`, y publish espera también a Build ospec-hooks con `scripts/ci/wait-for-ci.js`.
  - Go 1.26 con `go-version-file` y `govulncheck`; el CI valida el target claude con su CLI; `build-hooks.yml` deja de subir artefactos.
  - `check.js` ejecuta los tests de Python de `caveman-compress`; los tests de npm y de Copilot dejan de escribir en el HOME real y de fallar por un runner lento.
  - Sigue PR3b: los gates locales de git.
- 2026-11-01: `idd-cli-friction` (IDD), publicado en v2.168.7. Es la PR2b de la review general del 2026-10-29: la fricción del CLI y el pendiente (f) de PR1c.
  - Un flag que el comando no toma, una respuesta sin nada que resolver o `--ambiguous` con los campos que lo resuelven son error de uso. La skill remite al `record intent` que imprime `next`.
  - Los nombres de test de Java y .NET distinguen mayúsculas, y `spec/` bajo la raíz solo cuenta como test para Ruby.
  - Un bug que solo toca tests omite la contraprueba, y `check` reabre la pareja si el diff cambia producto después.
  - `close` escribe el CHANGELOG tras guardar el estado; `status` lista las signals; `review` propone el comando de check.
  - Sigue PR3: el CI.
- 2026-10-31: `idd-gate-bypasses` (IDD), publicado en v2.168.6. Es la PR2a de la review general del 2026-10-29: los cuatro gates IDD que se podían saltar.
  - `irreversible-operation` pregunta por cada operación nueva, declarada, abierta a mano o en el diff, y su respuesta aprueba solo las operaciones que lista su entrada.
  - Un `--operation` fuera de los siete ids es error de uso que los lista.
  - Con base null, la review de confianza revisa contra el árbol vacío; `check --base` compara los checks con la base del cambio.
  - Sigue PR2b: la fricción del CLI y el pendiente (f) de PR1c.
- 2026-10-31: `launcher-epipe-retry` y `launcher-epipe-reason` (IDD), publicados en v2.168.5. Son el pendiente (h) de PR1c, que hizo fallar el CI de main tras la PR #463.
  - Con un binario que no arranca y una entrada mayor que el buffer de la tubería, `spawnSync` devuelve `EPIPE` junto con la salida 126/127 del `/bin/sh` de respaldo. El lanzador ya no responde `ask` por ese `EPIPE`: reintenta con el hook Node.
  - Un hijo que sale sin leer la entrada da un fallo de inspección que nombra su salida o su señal; con salida 0, `EPIPE` sigue siendo el motivo y falla cerrado.
  - Los tests fijan la carrera con una entrada de 1 MiB. El arreglo va entero en una PR, sin pendientes, como pidió el usuario.
  - Sigue PR2: los gates IDD que se pueden saltar y la fricción del CLI.
- 2026-10-31: `safe-dest-test-tmpdir` (IDD), publicado en v2.168.4. Es el pendiente de PR1c que dejaba sin contraprueba a IDD.
  - El test `assertSafeDest: allows safe unrelated directories` usa un directorio temporal propio en vez de `os.tmpdir()`, que contiene el repo cuando este vive bajo el directorio temporal, como el worktree de la contraprueba. El producto no cambia.
  - `node scripts/check.js` pasa desde un worktree bajo `/tmp`.
  - Sigue PR2: los gates IDD que se pueden saltar y la fricción del CLI.
- 2026-10-31: `hooks-binary-fallback` (IDD), publicado en v2.168.3. Es el lote PR1c de la review general del 2026-10-29 y cierra el lote PR1.
  - Sin Go, un binario anterior al código Go ya no se copia y los hooks corren en Node; OpenCode, sin fallback Node, lo recibe con un aviso.
  - La instalación en un repo borra el binario que dejó una instalación anterior, dentro de la sincronización transaccional.
  - El lanzador ejecuta el hook Node cuando el binario no arranca (`EACCES`, `ENOEXEC`, `ENOENT`, 126/127). La versión no se embebe en el binario.
  - La revisión de confianza no encontró nada. La contraprueba sobre la base se saltó porque `assertSafeDest: allows safe unrelated directories` falla cuando el repositorio vive bajo el directorio temporal; queda para un arreglo propio.
  - Sigue PR2: los gates IDD que se pueden saltar y la fricción del CLI.
- 2026-10-30: `turn-fence-robustness` (IDD), publicado en v2.168.2. Es el lote PR1b de la review general del 2026-10-29; el usuario lo partió y dejó el binario desfasado para PR1c.
  - La valla vale con cualquier cuenta distinta de la de apertura, así que un `.ospec/turns` perdido ya no deja `user-unverified` las respuestas siguientes.
  - El `Stop` cuenta en la raíz del repositorio aunque la sesión esté en un subdirectorio, y un cwd inexistente ya no se crea.
  - El aviso de la valla da el remedio de su motivo, y `gate-conflict` distingue respuesta de fuente.
  - Antigravity no toma un fichero por directorio.
  - La revisión de confianza no encontró nada.
  - Sigue PR1c: no copiar un binario desfasado y reintentar con Node cuando el binario no se ejecuta.
- 2026-10-30: `turn-fence-hosts` (IDD), publicado en v2.168.1. Lote PR1a de la review general del 2026-10-29: el hook de fin de turno de E1.49 no corría en el proyecto en cuatro hosts. Copilot global nombra el runtime con ruta absoluta (antes fallaban todos sus hooks, también el guard). Cursor ejecuta cada hook desde la primera raíz de `workspace_roots` y no desde `~/.cursor`. La instalación de Codex en el repo escribe `.codex/hooks.json` con órdenes que buscan el runtime desde la raíz git. La de OpenCode en el repo exige el binario. Dos revisiones de confianza: la primera dejó cuatro sugerencias, aplicadas, y la segunda no encontró nada. Sigue PR1b: binario desfasado, `cwd` inexistente, reinicio del contador y remedio del aviso de la valla.
- 2026-10-30: `delivery-integration-branch` (IDD), publicado en v2.168.0. E5.14 hecho, un encargo de otra sesión (#458) que el usuario aceptó por delante de E1.50. `delivery` declara `integration_branch` y, si se quiere, `production_branch`: las ramas de trabajo salen de la integración y sus PR van a ella, la versión se propone al promover a producción o al cortar `release/x.y`, y el commit de release vuelve a la integración para que el snapshot v3 vea la producción. `next` y `team` añaden `integration` y `close` devuelve el bloque `delivery`, sin leer git; sin declararla nada cambia, y un valor no válido da `config-invalid`. Sigue E1.50 `content-security-signal`.
- 2026-10-29: `gate-turn-fence` (IDD), publicado en v2.167.0. La parte del CLI y los hooks de E1.49 queda hecha: el hook de fin de turno suma uno a `.ospec/turns`, cada gate guarda el turno en que se abrió y una respuesta `--source user` sin un fin de turno de por medio queda `user-unverified`, con aviso en `record` y en `close`, sin bloquear. OpenCode cuenta el fin de turno de la sesión raíz con `session.idle` en 1.x y `session.execution.*` en 2.x, verificado en vivo; en los demás targets el hook está cableado pero sin verificar en vivo. Al vallar la aprobación de checks apareció que `ospec check` ejecutaba un check sin aprobar antes de abrir `checks-changed`: ahora abre el gate y no ejecuta nada hasta la respuesta, y una respuesta vallada sigue aprobando. Quedan fuera `record retract --answer` y el banco, que debe leer `declared_source` cuando E4.6 lo mida. Sigue E1.50 `content-security-signal`.
- 2026-10-29: `base-counterproof` (IDD), publicado en v2.166.0 con tres arreglos en la misma PR. La parte del CLI de E1.48 queda hecha: el verde de una pareja y `boundary-tests` exigen que el mismo comando falle sobre un worktree de la base con los tests del diff, registrado como run `counterproof`. La demo del 2026-10-29 verificó tres límites, corregidos cada uno como cambio IDD propio: `counterproof-test-conventions` reconoce `spec/`, los sufijos `_test` y `_spec` de cualquier lenguaje, los módulos `tests` y los tests inline de Rust (con la contraprueba omitida); `counterproof-control` exige que el control, sin los tests del diff, pase o falle de otra forma, lo que frena un test de relleno junto a `test -f marker`; y `counterproof-environment` deja la contraprueba no concluyente si la base no pasa sus checks, por un build o una dependencia que el worktree no tiene. Falta que E4.14 mida el coste. Sigue E1.49 `gate-turn-fence`.
- 2026-10-28: E1.57 y E1.58 (IDD, `e1-57-e1-58-roadmap`, solo documentación, sin release propia). La auditoría de issues del 2026-10-28 confirmó contra `main` que los siete issues abiertos siguen sin resolver, y que #409 (OSP-039) y #423 (OSP-040) eran los únicos sin ítem. Entran como E1.57 `idd-change-abandon`, que fija lo observable y deja la forma del comando a sus open facts, en el bloque C antes de E1.51, y E1.58 `contract-content-retract`, que fija la retirada con respuesta de la auditoría, fuera del orden ▶. Sigue E1.48.
- 2026-10-28: `cli-dropped-arguments` (IDD), publicado en v2.165.1, por delante del bloque C. El CLI descartaba sin avisar lo que `parseArgs` no asignaba: `ospec signals --path a b c` guardaba solo `a` y un flag de un solo valor repetido se quedaba con el último. Ahora una palabra que ningún subcomando toma y un flag de un solo valor repetido son un error de uso que no escribe nada, y la skill `idd`, el `next_step` de `declare-plan`, el resumen de sesión (JS y Go) y el openwiki escriben `[--path <file>]...`, como el uso. REQ-idd-011 recoge la regla. Sigue E1.48 `base-counterproof`.
- 2026-10-28: `bench-knowledge-scenarios` (IDD), publicado en v2.165.0. E4.17 hecho: el corpus `knowledge` del banco congela `reparto`, `pedidos` y `adjuntos` con su digest y `scenario.json` de schema 2, y `bench.js run` lo rechaza hasta el bloque D. En la PR, `bench-knowledge-crlf` arregló la contraprueba de `adjuntos`, que fallaba en Windows porque buscaba la línea con su LF.
- 2026-10-28: `context-budget-ratchet` (IDD, OSP-009, #338), publicado en v2.164.0. E4.3 hecho, el último del bloque B. `measure-context-baseline.js --update` baja los techos sin pedir nada y rechaza cualquier subida sin `--allow-growth <métrica> --reason "<motivo>"`, que queda en `growth`; un techo con holgura hace fallar el check. `scripts/fixtures/context-budget.json` fija un presupuesto absoluto en bytes LF que ningún permiso salta, con router más protocolo IDD ≤ 16 000 y un techo medido por target (14,0–14,3 KB). La skill `idd` mueve dos secciones a `references/` y queda a 1 444 B de sus 12 KiB. Sigue E4.17.
- 2026-10-27: `progress-snapshot-v4` (IDD), publicado en v2.163.0. E5.13 hecho, por delante de E4.3. Con `--schema-version 4`, `ospec snapshot` exporta el v3 más la documentación del proyecto para el cliente: el problema, los objetivos, lo que incluye y lo que no, los entregables y las decisiones. Las decisiones salen de los ADRs `accepted` y `superseded by` de `docs/architecture/decisions/`, con las fases de la columna `ADRs` del roadmap, y todo texto para el cliente sale del fichero de avance, con un `###` por elemento. Un ADR publicado sin motivo para el cliente ni `- internal` hace fallar el snapshot con `decisions-invalid`. El v1, el v2 y el v3 no cambian. Sigue E4.3.
- 2026-10-27: `cli-terse-output` (IDD), publicado en v2.162.0. E4.16 hecho, el segundo del bloque B. `next` imprime antes de abrir un cambio la plantilla de categorías del proyecto, sin `url-state` ni `accessibility` cuando tiene código y ningún fichero de UI; el CLI escribe el Plan y las Decisions de `change.md` desde `--path` y `--decision "<texto>"`; y cada orden que escribe imprime una línea de estado y su `next`, con `--json` sin campos vacíos. Sigue E4.3.
- 2026-10-27: `cli-chaining` (IDD), publicado en v2.161.0. E4.15 hecho, el primero del bloque B. `record intent` declara el plan en la misma llamada, cada orden que escribe un cambio devuelve el `next` que daría `ospec next`, un `ospec run` del único check declarado cuenta como ese check y `check --close` cierra en la misma llamada cuando el veredicto es `ready`. Un bugfix pasa a cerrar con cuatro llamadas al CLI (intent, run en rojo, run en verde y close), sin verbos nuevos y sin cerrar nunca sin checks. Sigue E4.16.
- 2026-10-27: `greenfield-foundation-hint` (IDD), publicado en v2.160.0. Avance de E4.10, el último del bloque A. En un proyecto sin código de producto ni tests y sin `docs/product/` ni `docs/architecture/`, `ospec next` y `record intent` sugieren, sin bloquear, la skill `foundation` antes de construir nada, y la skill `idd` se la ofrece al usuario una vez, como opción. La medición en el banco queda en el bloque D, detrás de la corrida de validación de E4.6. Sigue E4.15.
- 2026-10-27: `test-changes-temp-root` (IDD), publicado en v2.159.1, dentro de E1.30. En la PR #446 de E5.12 falló contract-lint en Windows (run 40504848459) con `ENOENT` al entrar en un cambio temporal que otro test acababa de borrar: `validate-phase.test.js`, `route-dispatch-run.test.js` y `k1-scope-guard.test.js` creaban 11 cambios en el `openspec/changes` real del repositorio. Ahora los crean en el directorio temporal del sistema, con una copia del `openspec/config.yaml`, y `scripts/test-repo-writes.test.js` falla si alguno de los tres crea un directorio en el repositorio. El escáner no cambia. E1.30 sigue abierto. Sigue E4.10.
- 2026-10-27: `progress-snapshot-v3` (IDD), publicado en v2.159.0. E5.12 hecho, por delante de E4.10. Con `--schema-version 3`, `ospec snapshot` exporta el v2 más la etapa de entrega de cada fase `done`: `testing` si alguna entrada de sus cambios está bajo `## [Unreleased]` o una pre-release del changelog que declara `delivery.changelog`, y `production` con la versión mayor y su fecha si todas están bajo `## [x.y.z] - YYYY-MM-DD`. Sin changelog no hay etapa ni error. Solo se comprueba lo que decide una etapa: una entrada bajo dos encabezados o un encabezado sin fecha, con una fecha inexistente o fuera de formato salen con código 1, `changelog-invalid`, el fichero y la línea, sin escribir nada. El v1 y el v2 no cambian. Sigue E4.10.
- 2026-10-27: `atomic-write-concurrent-rename` (IDD), publicado en v2.158.2. E1.55 hecho. Al abrir el cambio, el usuario cambió su alcance: en vez de un `.bak` propio de cada escritor, `writeFileAtomic` (Node) y `WriteFileAtomic` (Go) reintentan el rename atómico cuando Windows lo rechaza porque otro proceso está sustituyendo el destino, hasta 8 veces (1,27 s como mucho), y nunca lo apartan. Así el destino no falta en ningún momento, y dos escritores sin lock del mismo fichero ya no fallan con `ENOENT` ni se borran el `.bak` el uno al otro. Un `.bak` de una versión anterior se sigue recuperando. Los contratos `explore-transactional-barrier` y REQ-idd-027 lo recogen. En `windows-latest`, el test de los 20 escritores pasó de 4 fallos de 20 a 0 de 20. Sigue E5.12.
- 2026-10-27: `bench-browser-keyring` (IDD), publicado en v2.158.1. E1.56 hecho, por delante de E1.55 a petición del usuario. El Chromium de los checks del banco arranca con `--password-store=basic` y `--use-mock-keychain`, así que un llavero del escritorio que no responde ya no deja las páginas sin cargar ni `ospec check` en rojo en local. `open()` y `reload()` esperan a la vez la carga y el comando: una navegación sin respuesta termina el check con su error y el runner cierra su navegador, en vez de morir por un rechazo sin gestionar y dejar cientos de procesos y perfiles en `/tmp`. Sigue E1.55.
- 2026-10-27: orden de E1.55 y E5.12 (IDD, `roadmap-order-e1-55-e5-12`, solo documentación). El usuario coloca E1.55 `atomic-write-concurrent-rename` en el bloque A, por delante de E4.10, porque su flake volvió a romper el job de Windows en la PR #442 (run 40431186194), y acepta detrás E5.12 `progress-snapshot-v3`, un encargo de otra sesión. E5.12 añade al v2 la etapa de entrega de cada fase hecha, en pruebas o en producción con su versión y fecha, sacada del changelog. Sigue E1.55, después E5.12 y después E4.10.
- 2026-10-27: E1.55 (IDD, `e1-55-atomic-write-race-note`, solo documentación). El roadmap anota `atomic-write-concurrent-rename`, otro residuo de E1.46: tras el merge de E5.11, el test de 20 escritores sin lock de `atomic-write` falló en Windows en `main` (run 40428047045) con `ENOENT` al apartar el destino a su `.bak`, y Publish Marketplace subió v2.158.0 tras relanzar el job. La causa es el `.bak` compartido del fallback de Windows, y la sufre cualquier escritor sin lock, no solo el test. Fuera del orden ▶ hasta que el usuario lo coloque; E1.30 recoge el flake.
- 2026-10-27: `progress-snapshot-v2` (IDD), publicado en v2.158.0. E5.11 hecho, por delante de E4.10 a petición del usuario. Con `--schema-version 2`, `ospec snapshot` exporta el snapshot de avance v2. Lleva las fases del v1, con el mismo estado y orden, más los tramos del roadmap (sus `##` con tablas de fases) y los textos para el cliente de un fichero de avance opcional, `docs/progress.md` o `--progress`. Ese fichero va en Markdown y en el idioma del proyecto, con palabras clave fijas en inglés. Un fichero de avance fuera de formato, con una fase o un tramo que el roadmap no tiene, o con una tarea sin marcar en una fase `done` sale con código 1, `progress-invalid`, el fichero y la línea, sin escribir nada. Sin la opción, el v1 no cambia. Sigue E4.10.
- 2026-10-26: `lock-heartbeat-test-margin` (IDD), publicado en v2.157.1, dentro de E1.30. Tras el merge de E1.47, el test del heartbeat del lock de E1.46 falló en Windows en `main` (run 40403581014) y bloqueó Publish Marketplace hasta relanzar el job. El test JS y su gemelo de Go pasan a 1000 ms de caducidad, heartbeat de 50 ms y 1500 ms de trabajo del dueño, y el de JS añade una pausa de 250 ms del bucle de eventos que reproduce el fallo con los márgenes anteriores; producción no cambia. E1.30 sigue abierto. Sigue E5.11 `progress-snapshot-v2`, que entra en el roadmap con su propio cambio.
- 2026-10-26: `memory-loop-visible` (IDD), publicado en v2.157.0. E1.47 hecho (B8). `ospec close` en texto ya no dice solo cuántos registros de conocimiento hay: lista `- <topic> | <title>` de cada uno bajo una cabecera con `ospec close --change <id> --json`, que da su resumen y su procedencia; el JSON no cambia. `record intent` devuelve `memory_query`, en JSON y como `memory query:` en texto, en cada intención resuelta y nunca en una ambigua: los `ADR-<NNNN>` y componentes de las rutas que el cambio ya nombra (plan, diff y cites de una feature) y después las palabras de `--request`, o de `--summary` sin él, en minúsculas, sin repetir, de 4 o más caracteres y sin palabras vacías en inglés y español, como máximo 12 términos. No se guarda en `state.yaml`. La regla 2 de la skill `idd` y `references/memory-loop.md` consultan la memoria tras `record intent`, con cualquiera de sus términos, y antes de preguntar los hechos abiertos; una decisión previa confirmada en disco da contexto o la respuesta recomendada, nunca la respuesta. Mientras un cambio IDD está abierto, los records de `close` sustituyen al guardado genérico. REQ-idd-024 y REQ-session-memory-011 lo especifican. Sigue E4.10.
- 2026-10-26: E1.54 (IDD, `e1-54-lock-reclaim-note`, solo documentación). El roadmap anota `lock-reclaim-rename`, el residuo de E1.46: reclamar un lock caducado por rename atómico y devolver con `link` uno fresco cogido por error. Prioridad baja, fuera del orden ▶; se descartan los locks del sistema operativo por ADR 0010.
- 2026-10-26: `state-durability` (IDD), publicado en v2.156.0. E1.46 hecho. Cada escritura atómica, en el CLI y en los hooks Node y Go, escribe en un temporal propio `<fichero>.<escritor>.tmp`, hace fsync, lo renombra y hace fsync del directorio (salvo en Windows o donde el sistema de ficheros no lo admite); antes borra los temporales de su fichero de más de 5 s, también el `.tmp` fijo de versiones anteriores. El lock guarda el token de su dueño (pid y nonce), que refresca el mtime cada segundo y solo lo borra si sigue siendo suyo; el estado IDD, el SDD y los costes de fase comprueban el token antes de escribir y fallan con `lock-lost` sin escribir. Un test con dos procesos que registran a la vez no pierde ninguna escritura. `ospec doctor` sigue sin escribir; `ospec doctor --repair` aparta un `idd/<id>/state.yaml` ilegible como `state.yaml.corrupt-<hora>`, sin pisar una copia anterior ni tocar el archivo o un symlink, y el cambio se reanuda desde su `.bak` o con `record intent` del mismo id. Residuos de E1.43: el guard deniega también las herramientas cuyo nombre dice `copy`, `append`, `save` o `upload`, con origen y destino; REQ-hooks-029 y los docs dicen que `close` solo revalida el estado de un cambio abierto y que `idd/archive/**` y `.ospec/review-receipts/**` solo los protege el hook previo. Sigue E1.47.
- 2026-10-26: E1.30 (IDD, `e1-30-flake-pr-436`, solo documentación). El roadmap anota el flake de Windows PowerShell 5.1 en `codex-hook-shell` de la PR #436, dos veces ETIMEDOUT a los 180 s por contención, y el hueco del reintento, que solo cubre el plazo del lanzador. El plazo de 0 flakes hasta el 2026-10-29 queda fallido sin plazo nuevo, por decisión del usuario: E1.30 sigue abierto y E1.28 espera a su criterio de hecho. Sigue E1.46.
- 2026-10-26: `cli-one-word-invocation` (IDD), publicado en v2.155.0. E1.45 hecho (B5). La skill `idd` y la `foundation` dejan de definir `ospec` como `node "<ruta>"`, que un agente guardaba en una variable y zsh no podía ejecutar: nombran una sola palabra, el shim junto al runtime. `bin/ospec` (sh, LF, con bit de ejecución) y `bin/ospec.cmd` (CRLF) viajan en los 7 builds y en cada instalación; Claude nombra `${CLAUDE_SKILL_DIR}/../../bin/ospec`, y el instalador renderiza `bin/ospec.cmd` en Windows (y en una raíz WSL de Antigravity), `bin/ospec` en el resto, y entrecomilla solo una ruta con espacios. Un test ejecuta la palabra en bash, zsh, fish, PowerShell y cmd desde una ruta con espacios, y salta con su nombre el shell que falta. Cada `next_step` lleva `command`, el comando literal con solo los `<marcadores>` que el CLI no puede saber; tras un rojo repite su comando, citado para bash, zsh y fish. Un error de uso imprime solo las líneas de su subcomando, también en `error.how`, y un rechazo sin `how` propio toma el de su código en `scripts/lib/idd-refusals.js`; un test recorre los 84 códigos del CLI y exige `how` o `byDesign`, sin baseline. `ospec doctor` da `error` sin shim o sin su bit de ejecución. Una instalación en un repositorio renderiza el shim de la plataforma que la hace. Sigue E1.46.
- 2026-10-26: `config-only-rises` (IDD), publicado en v2.154.1. E1.53 hecho. `checks-changed` contrasta con la base del cambio, además de los `checks`, los ajustes de ceremonia de `idd/config.yaml`: `strict_tdd` con el que deja el perfil `team`, e `impact` y `contracts`, con sus listas como conjuntos. Cualquier diferencia pide la respuesta del usuario, también la que solo sube la ceremonia, y cada entrada guarda la `config` que aprueba; una entrada anterior aprueba la de la base. Se cierran los residuos de E1.44: `close` rechaza un `contract-spec-and-test` que un `check --base` más antiguo infló; `boundary-tests` y `untested-product` solo cuentan código añadido a un test con extensión de código, ni un comentario ni un fixture; `classifyPath` conoce C y C++, Swift, Scala, Dart, Lua, Elixir, shell, PowerShell y otros, y el código bajo un `docs/` anidado es producto; `readGitDiff` fija los prefijos `a/` y `b/` y lee como texto sin textconv, así que `diff.mnemonicPrefix`, `diff.noprefix`, `diff.srcPrefix` y los atributos `-diff`, `binary` o `diff=` ya no ocultan líneas, y un binario real no aporta ninguna; y subir el kind a `feature` vuelve a abrir `open-facts` y no reescribe `intent.request`. Sigue E1.45.
- 2026-10-26: `progress-snapshot` (IDD), publicado en v2.154.0. E5.10 hecho, por delante de E1.53 a petición del usuario. `ospec snapshot` exporta bajo demanda el snapshot de avance v1 (`schemaVersion: 1` y las fases con su `id`, su `title` y su `status`) desde `docs/roadmap.md` o `--roadmap`: cada fila de tabla con `<ID>. <título>` es una fase, y su estado sale de los nombres de directorio de los cambios IDD y SDD (activo, `in-progress`; archivado, `done`; ninguno, `pending`). Valida el esquema y sus reglas antes de escribir, y un roadmap ausente o inválido sale con código 1 sin escribir nada. Ningún flujo, hook, check ni gate lo ejecuta, y publicarlo es cosa del proyecto. El ADR 0012 enmienda el 0009: un documento exportado con formato cerrado declara solo su versión. Sigue E1.53.
- 2026-10-25: `delivery-release-changelog` (IDD), publicado en v2.153.0. E3.9 hecho. `idd/config.yaml` admite `delivery.changelog` (una ruta relativa dentro del proyecto o `none`) y `delivery.release` (`per-change`, `batched` o `none`). El perfil de equipo los recomienda con sus motivos, y sin perfil se recomiendan `CHANGELOG.md` y `per-change`. `ospec team` y `ospec next` los dan con su origen, sus motivos y sus reglas, y `next` sugiere `changelog-undeclared` y `release-undeclared` sin bloquear mientras no se declaren. Declarado el changelog, `ospec close` escribe la entrada del cambio bajo `## [Unreleased]`, en la sección de su tipo, una sola vez, y crea el fichero o la sección si faltan. Con `per-change` devuelve la release propuesta: versión, tag y notas. El CLI no toca versiones ni tags: la release la hace el agente con el OK del usuario. Este repositorio declara `CHANGELOG.md` y `per-change`, y AGENTS.md mueve la línea de `close` bajo la versión en el commit de release. Sigue el bloque A.
- 2026-10-25: `delivery-branching` y `delivery-order` (IDD), publicados en v2.152.0. E3.8 hecho. `idd/config.yaml` admite `delivery.branching` (`serial` o `parallel`), que gana al perfil de equipo; sin ninguno se recomienda `serial`. `ospec team` da el valor con su origen, sus motivos y sus reglas, y `ospec next` lo da al empezar y al cerrar el cambio, con la sugerencia `branching-undeclared` mientras nada lo declara. Es solo guía y SDD no lo lee. La skill `branch-pr` deja de pedir rebasar ramas ya subidas, porque los hooks deniegan el force-push. Este repositorio declara `serial`, y AGENTS.md fija su orden de entrega: una PR en vuelo y la release justo después del merge. Entra E3.9 `delivery-release-changelog` por delante del bloque A.
- 2026-10-25: `user-model-map` (IDD), publicado en v2.151.0. E4.12 hecho. ospec deja de mantener nombres de modelo. `models.yaml` conserva la política agente → tier, los alias de Claude y el effort de Codex por tier, y pierde el catálogo y la política del TUI. El usuario asigna un modelo a cada tier por host con `--model <tier>=<modelo>` en cualquier instalador o en el TUI, que pasa al protocolo v3 con un campo de texto por tier. La asignación se guarda en `~/.config/ospec/models.yaml` (`%APPDATA%\ospec` en Windows). Un tier sin modelo hereda el de la sesión, también en Cursor, cuyo validador ya no exige `model`. Un fichero ilegible se ignora con aviso y nunca se sobrescribe, y las instalaciones anteriores no se migran: pasan a heredar y el resumen dice qué asignar. Un build normal nunca lee la asignación del usuario. REQ-install-024 pasa a exigir texto libre y REQ-install-025 (descubrimiento de modelos, nunca implementado) queda retirado.
- 2026-10-25: `rules-engine-unicode-parity` (IDD, seguimiento de E1.39), publicado en v2.150.9. E1.41 hecho. Go compila las 19 reglas con `regexp2.ECMAScript` y las evalúa sobre una vista en la que cada carácter no ASCII que no sea espacio de JS pasa a U+FFFD: `ECMAScript` sola dejaba `\b` Unicode y el plegado de `İ` y la K Kelvin a ASCII. Los patrones no distinguen entre sí dos caracteres no ASCII, y un test lo exige, así que los dos motores deciden lo mismo con cualquier entrada. La regla de disco reconoce nombres con letras no ASCII (`/user:CORP\Zoë`, `Zoë=1`, `$vär=`) con la clase negada `[^\x00-\x7f\s]`, y los deniega en los dos motores. Un corpus compartido de 37 órdenes lo comprueban las dos suites, y una comparación aleatoria de 40 000 órdenes dio 0 diferencias.
- 2026-10-25: `diff-signal-retract-dead-end` (IDD, #418, seguimiento de E1.38), publicado en v2.150.8. E1.40 hecho. `ospec record retract --reason` retira una señal `source: diff` que el diff contra la base ya no deriva, como una declarada, y su obligación queda `withdrawn`; mientras el diff la deriva se sigue rechazando con `signal-confirmed-by-diff`. Se eligió la retirada explícita frente a que `ospec check` la desactivara sola, que habría sacado una obligación de `pending` sin razón registrada (REQ-idd-006). El contrato del estado acepta esas retiradas con `source: diff`, y la spec gana el escenario.
- 2026-10-24: `disk-rule-residual-forms` (IDD, seguimiento de E1.35), publicado en v2.150.7. E1.39 hecho. La regla de disco deniega `runas` con un usuario de dominio, de dirección o con variable (`/user:CORP\admin`, `/user:a@b`, `/user:%USERDOMAIN%\a`) y la comilla doble de cmd tras un espacio (`cmd /c ""C:\…\format.com" D:"`), también delante de un envoltorio con ruta. Ningún segmento de un flag de barra deletrea un envoltorio ni `format`, y una cadena cruza como mucho un `-ArgumentList @(`: así dejan de ser cuadráticos `/format.com ` y `@(-ArgumentList ` repetidos, que ya lo eran desde E1.35 (2,8 s y 1,5 s con 64 KB en Go). La comilla doble pegada al token anterior queda como límite escrito. La primera revisión de confianza aprobó con dos avisos: los vectores de linealidad de la comilla doble no ejercitaban esa rama (corregido) y los valores con variable o con letras no ASCII. Las variables se corrigen aquí; la diferencia Unicode entre motores entra como E1.41 `rules-engine-unicode-parity`.
- 2026-10-24: `changelog-unreleased-link` (IDD, seguimiento de E1.32), publicado en v2.150.6. El CHANGELOG ya no define un enlace `[Unreleased]`, que comparaba `v2.4.5...HEAD`, y un test de `manifest-sync.test.js` impide que vuelva.
- 2026-10-24: `changelog-unpublished-tags` (IDD, OSP-023, #347), publicado en v2.150.5. E1.32 hecho. Las nueve versiones del CHANGELOG sin tag (2.0.0–2.3.0, 2.56.8, 2.57.0 y 2.117.16–18) dicen que no se publicaron y en qué versión salieron. v2.27.0 recupera su cabecera y los enlaces a tags inexistentes desaparecen. Un test de `manifest-sync.test.js` lo comprueba contra `git tag`.
- 2026-10-24: `persistent-data-touched-writer` (IDD, #416), publicado en v2.150.4. E1.38 hecho. Los scripts de build (`pre/postbuild.*`, `build.*` en la raíz o bajo `scripts/` y `tools/`, `scripts/build/**` y los `*.config.*` de Vite, Astro, webpack y Rollup) no derivan `persistent-data` por contenido; su ruta sigue contando. El «ya escribía» se mantiene en el resto, por decisión del usuario: en un store, una constante de nivel superior sí cambia el formato. `ospec record retract --answer … --source user` retira la señal cuando solo la deriva el contenido del diff; la retirada guarda los hits que vio el usuario (`<razón>: <línea>`) y una escritura nueva o cambiada, o una ruta de migración, la devuelven. La primera revisión de confianza pidió atarla a todos los hits y acotar `build.*`; la segunda quedó sin hallazgos y dejó un callejón de usabilidad, que entra como E1.40 `diff-signal-retract-dead-end` (#418).
- 2026-10-24: `review-receipt-race` (IDD, #415), publicado en v2.150.3 con dos cambios IDD. E1.37 hecho. `receipt-last-assistant-message`: el hook SubagentStop saca el resultado del revisor de `last_assistant_message`, que Claude Code pasa porque la transcripción va por detrás del turno; con el campo no lee la transcripción, y sin resultado no escribe recibo. El binario Go no escribe recibos (subagent-stop corre en Node en Claude Code y Codex), así que no cambia. La salida legítima es la propia corrección: un revisor reanudado deja el recibo de su respuesta corregida, y el usuario decidió no añadir `--fresh` ni diagnóstico. Se comprobó en vivo en E1.38: el revisor reanudado para corregir una cita fuera de rango dejó el recibo de la respuesta corregida y la revisión quedó con `attestation: subagent-stop`. `result-contract-limits`: cada `result_contract` nombra los límites que ya exigía el CLI (`cites` lista no vacía dentro del fichero, textos de hallazgos de hasta 1000 caracteres, `regression.evidence` y `follow_ups` de hasta 500); el CLI no reescribe un resultado, porque cambiaría su digest frente al recibo.
- 2026-10-24: `disk-rule-command-precision` (IDD, OSP-033, #407), publicado en v2.150.2. E1.35 hecho: la regla de disco deniega `format` solo como orden, tras una cadena de envoltorios que ejecutan su operando, cada uno con ruta, comillas, sufijo `.exe`/`.cmd` o como `%ComSpec%`. Los cinco ejemplos de #407 y un heredoc que los cita ya no se deniegan. Cuatro revisiones de confianza encontraron huecos y backtracking exponencial y cuadrático: cada frontera entre tokens tiene ahora una sola lectura y ningún token cruza un carácter que abre orden. Una búsqueda de trozos repetidos y un fuzz por crecimiento no encuentran casos lentos en JS ni en Go regexp2. Entran E1.37 `review-receipt-race` (#415) y E1.38 `persistent-data-touched-writer` (#416), los dos reproducidos durante el cambio, por delante de E1.32, y E1.39 `disk-rule-residual-forms` con los dos avisos de la última revisión.
- 2026-10-24: `persistent-data-precision` (IDD, OSP-036, #404), publicado en v2.150.1. E1.36 hecho: `persistent-data` por contenido solo sale del código de producto fuera de `impact.exclude`, cuando una línea añadida escribe, cuando el fichero ya escribía o cuando importa por ruta relativa (JS/TS o Python) un módulo que escribe, y siempre con forma de llamada o de acceso. En el banco, `cli-local` pasa de 4 a 6 de 6 entregas y ningún otro escenario la deriva.
- 2026-10-23: `doctor-hook-probe` (IDD, OSP-014 y OSP-032, #345 y #406), publicado en v2.150.0. E1.31 hecho: `ospec doctor` ejecuta el PreToolUse instalado de Claude Code sobre un `Read` inocuo y da `error` cuando no responde (timeout, exit distinto de 0 o `[ospec error]`), y avisa si `--output-redaction` está activo con Claude Code anterior a 2.1.121 o una versión que no se puede leer.
- 2026-10-23: `approval-provenance-limit` (IDD, OSP-010 y OSP-028, #343 y #405), publicado en v2.149.0. E1.29 hecho y OSP-028 de E4.3 resuelto: `--source` solo admite `user` o `user-unverified` en gates y en `ambiguous-intent`, el límite de la procedencia queda documentado, y la skill `idd` pasa de 12 278 B a 11 074 B en CRLF al mover detalle a `references/`.
- 2026-10-23: avance de E1.30 con IDD (`windows-crash-fake-child` y `windows-cold-fake-child`, sin release). Tras el flake de Windows en la run de v2.148.1, los tests `crash` y `cold` de `startBrowser` usan un ChildProcess falso dentro del proceso, y `browser.test.js` ya no arranca ningún proceso. El plazo de 0 flakes pasa al 2026-10-29.
- 2026-10-23: `commit-attribution-ci` (IDD, OSP-034, #394), publicado en v2.148.1. E1.34 hecho: el workflow `No Model Attribution` aplica `findAttribution` a los commits del rango de la PR y a su título y cuerpo, y un `CLAUDE.md` en la raíz remite a la regla.
- 2026-10-23: entran los issues de las auditorías diarias que no tenían ítem, con la auditoría del día verificada contra el código: nuevos E1.34 `commit-attribution-ci` (OSP-034, #394), E1.35 `disk-rule-command-precision` (OSP-033, #407), E1.36 `persistent-data-precision` (OSP-036, #404) y E4.14 `bench-validation-readiness` (OSP-035, #398, y puntos 1 y 2 de #400); E1.31 absorbe OSP-032 (#406) y E4.3, OSP-028 (#405). #347 se parte en un issue por hallazgo y queda solo con OSP-023. Cada issue abierto lleva la etiqueta `roadmap:<ID>`. El ▶ pasa a los defectos del harness antes que el banco, en el orden que eligió el usuario.
- 2026-10-21: `bench-symmetry-validity` (IDD, OSP-025 y OSP-026, #340 y #341), publicado en v2.143.0. Pasos 2 y 3 de las adiciones de E4.6, solo código y docs: Engram en todos los brazos, record en schema 3, checkpoint con `not-comparable` sin Engram y `quality-missing`, digest reproducible en agy, Haiku por defecto en Claude y encuadre corregido. Falta la corrida de `idd-4` con Engram y la calidad del par.
- 2026-10-21: `open-facts-gate-hardening` (IDD, OSP-027, #339), publicado en v2.142.2. Primer paso de las adiciones de E4.6: el gate de categorías ya no se cierra con la misma cita en las siete categorías, con una línea sin contenido ni con una pregunta `"x"`.
- 2026-10-21: `windows-ci-guards` (IDD, auditoría del 2026-10-21), publicado en v2.142.1. Avance de E1.30: el test de `checks-greenfield` reintenta en Windows una página que no termina de cargar (OSP-022, #344). Para OSP-028 (#347), el test de presupuesto mide la skill `idd` en CRLF en todas las plataformas, así que el exceso falla también en Linux y macOS.
- 2026-10-20: `global-install-schemas` (IDD, OSP-030, #355), publicado en v2.139.7. `setup:opencode` y `setup:copilot` instalan `schemas/` junto a `scripts/`, y el CLI `ospec` instalado vuelve a arrancar. Cierra el defecto del instalador global anotado el 2026-10-17.
- 2026-10-19: avance de E1.30 con IDD (`startbrowser-fake-child`). El test del navegador que nunca abre su puerto usa un ChildProcess falso dentro del proceso: ya no depende de que un Node arranque a tiempo y pasa de unos 11 s a 0,3 s. El plazo de 0 flakes pasa al 2026-10-26 (decisión del usuario).
- 2026-10-18: seguimiento de E1.27 `agy-hooks-adapter` (IDD). agy 1.4.2 vuelve a cargar los hooks de ospec: `SessionStart`/`Stop` planos, wrapper `ospec-antigravity-hook.js` y adaptador de entrada, salida y `cwd` en el launcher (REQ-hooks-026). La causa no era `enabled`. Verificado en vivo. Después, `opencode-global-plugin-shadow`: `install:opencode` y `ospec doctor` avisan cuando el plugin global de OpenCode tapa al de proyecto. Queda Codex en vivo (pospuesto).
- 2026-10-18: E1.27 hecho con IDD como `hook-secret-redaction` y publicado en v2.139.0. Se amplió por decisión del usuario: además de preguntar, el hook `PostToolUse` censura los secretos de la salida de las herramientas. Los cubre en Claude Code y en OpenCode 2.x (verificados en vivo) y en Codex vía `block` (sin verificar en vivo); VS Code, Copilot, Cursor y Antigravity conservan el `ask`. La revisión de confianza destapó un hueco del protocolo IDD: una corrección mayor que el presupuesto no tenía salida. Se arregló en `review-oversized-correction` (mismo release): `ospec review start` escala a una sucesora con los hallazgos pendientes. Seguimientos: el `hooks.json` de agy no carga por la clave `enabled`, OpenCode deduplica plugins por `id` y Codex está pendiente de verificar en vivo.
- 2026-10-17: entran los 14 issues abiertos de las auditorías diarias (#336–#351) ligados a un cambio: nuevos E1.27 `hook-secret-coverage` (OSP-001), E1.28 `supply-chain-hardening` (OSP-004), E1.29 `approval-provenance-limit` (OSP-010), E1.30 `windows-flake-repair` (OSP-022), E1.31 `doctor-hook-probe` (OSP-014), E1.32 `docs-dx-corrections` (OSP-008/013/021/023), E1.33 `trust-review-attestation` (OSP-029) y E5.9 `installer-tui-and-skill-profiles` (#348, fuera de la cola); E4.3 absorbe el ratchet de OSP-009 y el margen de OSP-028; E4.6 absorbe OSP-025/026/011/027 (gate → simetría de Engram y repetición de `idd-4` → calidad y digest → repetición con Claude); E4.9 corrige la decisión de Engram en todos los brazos. Ninguno desplaza el ▶ y cada issue se cierra cuando su cambio se completa.
- 2026-10-17: E1.25 `opencode-plugin-v2-api` (con `opencode-plugin-v2-live-bridge`) y E1.26 `opencode-plugin-native-ask` (con `opencode-plugin-v2-hardening`) hechos con IDD y publicados en v2.138.3. El plugin generado emite la forma dual `export default { id: "ospec", server, setup }`, `session-start` resuelve las skills desde el bundle (`plugin_root`, cascada global → proyecto) con el `cwd` de la sesión, y `pre-tool-use` ejecuta el binario en el workspace con política fail-closed: en OpenCode `>= 2.0.29` los veredictos `ask` piden confirmación nativa vía `ctx.permission.assert` y el hook `permission.evaluate` (protegido cuando `ctx.permission.hook` no existe y omitiendo `source` si faltan `messageID`/`id`), mientras `deny` y los runtimes sin API de permisos mantienen el bloqueo duro. El validador exige el contrato emitido, el spec `hooks-runtime` queda alineado y el golden se regenera. Queda como siguiente paso el defecto del instalador global (falta `schemas/`), en change aparte.
- 2026-10-16: hallazgo: el plugin global de ospec para OpenCode (`~/.config/opencode/plugins/ospec.js`, generado por el target `opencode`) no carga en OpenCode v2.0.26. El runtime exige `export default` con `id` y `effect` o `setup` (la forma v1 era un export nombrado); el servidor lo apunta como `PluginModule.LoadError … SchemaError(Missing key at ["default"])` y el bridge pierde `session-start` y `pre-tool-use`. Entra E1.25 `opencode-plugin-v2-api` para diagnosticar la API v2 y decidir la compatibilidad antes de arreglarlo.
- 2026-10-14: E4.6 `open-facts-robustness` implementado con IDD y publicado en v2.138.0: `open-facts` por categorías con citas, supuestos al cerrar, `untested-product` y señales por contenido, y `receta-spa` congelado. En agy cumple el criterio de escapados (`todo-spa` 2, `receta-spa` 6 frente a 7,67); queda la repetición con Claude.
- 2026-10-14: E4.9 `bench-arm-symmetry` hecho con IDD y publicado en v2.137.0. `idd-4` frente a `gentle-ai-2` en agy con Gemini 3.8 Flash y persona Grok 4.7: escapados 3 frente a 9, tokens 2,29×, checkpoint `bench-margins-8` en `revise` solo por tokens. Engram MCP, 181 bytes. Lo siguiente es E4.6.
- 2026-10-13: E4.8 `non-git-workspace` hecho con IDD y publicado en v2.135.0, ampliado de `bugfix` a `feature` por decisión del usuario: IDD solo dentro de un proyecto git; fuera, trabajo directo, y una petición de proyecto monta antes su repositorio con `git init -b main`. La CLI se detiene en `record intent` y `next` con el siguiente paso y un repositorio sin commits llega a `close`. Entra E4.11 `workspace-root-resolution` al final de la cola. Lo siguiente es E4.9.
- 2026-10-13: E4.7 `bench-claims-correction` hecho con IDD y publicado en v2.134.1. La comparación de arneses, el informe de E4.2 y la fila «Escenarios comparados» publican el desglose por tipo de check, la significación y los factores de confusión de OSP-025. Lo siguiente es E4.8.
- 2026-10-13: entran E4.7 `bench-claims-correction`, E4.8 `non-git-workspace`, E4.9 `bench-arm-symmetry` y E4.10 `greenfield-foundation-hint`, y E4.6 se amplía. Origen: la auditoría externa OSP-025 sobre E4.2, comprobada contra los records (acceptance 6/6 y regression 11/11 en los dos brazos, diferencia solo en `fact`, mismo corpus en el que se ajustó IDD), los follow-ups de E4.5 y el cambio `monitor-pbp-toggle`, que no se puede cerrar fuera de git. Orden: E4.7, E4.8, E4.9, E4.6, E4.10 y E4.3 (decisiones del usuario).
- 2026-10-13: entra E4.6 `open-facts-robustness`, por delante de E4.3, con las mejoras de IDD que salen del análisis de E4.5 (decisión del usuario).
- 2026-10-13: E4.5 `greenfield-head-to-head` hecho con IDD y publicado en v2.134.0. El banco gana el host `agy`, con sandbox de bubblewrap y entorno en lista blanca, y el corpus `greenfield` con `todo-spa`. La comparación `idd-agy-3` frente a `gentle-ai-agy-3` da `revise` por escapados (6,67 frente a 6,33) y `continue` en calidad. Lo siguiente es E4.3.
- 2026-10-12: E4.2 `head-to-head-gentle-ai` hecho con IDD y publicado en v2.133.0. El banco gana el brazo `gentle-ai`, y la comparación `idd-3` frente a `gentle-ai-1` da `continue`: 0 frente a 2 escapados y el 43,7 % de los tokens. Lo siguiente es E4.3.
- 2026-10-12: E3.6 `quality-scenario-fitness` hecho con IDD y publicado en v2.131.3. El mapa de conocimiento de ospec pasa a v2: cuatro escenarios de calidad declaran la comprobación que `ospec check` ejecuta como run `fitness` y `offline-operation` queda como checklist manual. Lo siguiente sigue siendo E4.2.
- 2026-10-11: checkpoint de cierre de la Etapa 3, `continue`, con [informe](../analysis/2026-10-11-checkpoint-etapa-3.md) medido en v2.131.1; cubre también la Etapa 2. Las filas de foundation y ADR de arquitectura se cumplen, y las de las Etapas 0 y 1 siguen dentro de su objetivo. Salvedades: router más protocolo IDD mide 15,0–15,3 KB frente a 16 KB (pasa a E4.3) y la enmienda de ADR solo la prueba un fixture. Entra E3.6 `quality-scenario-fitness`. Lo siguiente es E4.2. Hecho con IDD (`idd/archive/2026-10-11-checkpoint-etapa-3/`).
- 2026-10-11: E3.5 `knowledge-memory-loop` hecho con IDD y publicado en v2.131.0; cierra la Etapa 3. `ospec close` devuelve los registros de conocimiento del cambio con procedencia y tema estable, IDD, SDD y foundation los guardan en la memoria si existe, y un cambio recupera las decisiones previas antes de sus open facts y las contrasta con el disco. Lo siguiente es el checkpoint de cierre de la Etapa 3.
- 2026-10-11: E3.3 `fitness-functions-in-check` hecho con IDD y publicado en v2.129.0. Las líneas `Check:` de la fitness function de un ADR y el `fitness` de los escenarios en el mapa de conocimiento v2 son comprobaciones que `ospec check` ejecuta desde la base del cambio. Una que falla impide cerrarlo y el motivo cita el ADR; las fitness functions en prosa son un checklist que no bloquea. E3.4 pasa a `next-eligible`.
- 2026-10-11: E3.2 `knowledge-by-reference` hecho con IDD y publicado en v2.128.0. El mapa de componentes v2 da a cada componente sus rutas y el id del conocimiento que lo gobierna; `ospec next` entrega solo las referencias de los componentes tocados con su vigencia y avisa de las desactualizadas o ausentes, y la señal de ADR sale de esos componentes. E3.3 pasa a `next-eligible`.
- 2026-10-11: E3.1 `change-decisions-and-adr-impact` hecho con IDD y publicado en v2.127.0. Un cambio declara los ADR y escenarios de calidad que toca y su impacto; enmendar, sustituir o contradecir se detiene en `adr-amend-or-contradict`, y el ADR nuevo pasa el lint. El archivo SDD deja de promover decisiones a `docs/adr/`. E3.2 pasa a `next-eligible`.
- 2026-10-11: E2.6 `dogfood-ospec-foundation` hecho con IDD y publicado en v2.125.0; cierra la Etapa 2. ospec tiene su brief, technical baseline, mapa de conocimiento, mapa de componentes y 11 ADR de arquitectura que pasan el lint de E2.4; `docs/adr/` queda indexado como decisiones de change archivadas. E3.1 pasa a `next-eligible`.
- 2026-10-11: E2.5 `brownfield-architecture-recovery` hecho con IDD y publicado en v2.124.0. La foundation recupera el mapa de componentes `ospec-component-map/v1` y ADR `inferred` con evidencia `ruta:línea`, y una evidencia que no resuelve rechaza el registro. E2.6 pasa a `next-eligible`.
- 2026-10-11: E1.13 `idd-openspec-asymmetries` y E1.15 `idd-review-successor-policy` hechos con IDD y publicados en v2.123.0. El pre-commit sigue el modo activo y avisa si la otra fuente contradice. El sucesor de review IDD no pide aprobación; SDD sigue exigiéndola.
- 2026-10-10: E2.4 `decision-records-model` hecho con IDD. ADR, TSR y DC tienen plantilla y lint de avisos. E2.5 pasa a `next-eligible`.
- 2026-10-10: E2.3 `foundation-discovery-rounds` hecho con IDD. La skill `foundation` cumple los seis escenarios y `cncf-landscape` entra en la instalación por defecto. E2.4 pasa a `next-eligible`.
- 2026-10-10: E2.2 `decision-gap-engine` hecho con IDD. `ospec foundation next` elige la ronda y `ospec foundation record` persiste la respuesta. E2.3 pasa a `next-eligible`.
- 2026-10-09: E2.1 `knowledge-map-contract` hecho con IDD. El mapa de un proyecto vive en `docs/architecture/knowledge-map.yaml`; el contrato y los ejemplos de los seis perfiles están en `schemas/foundation/knowledge-map/`. E2.2 pasa a `next-eligible`.
- 2026-10-09: E1.14 `codex-repo-runtime` hecho con IDD en v2.117.18; la instalación de Codex por repositorio sigue IDD sin instalación global.
- 2026-10-09: E1.12 `session-hook-idd` hecho con IDD en v2.117.17; `Stop` y `PreCompact` retoman los cambios IDD desde disco, con paridad JS/Go.
- 2026-10-09: E1.11 `idd-protocol-hygiene` hecho con IDD en v2.117.16; plan declarado en el state, paso `declare-plan` y `record retract` para señales sobredeclaradas.
- 2026-10-09: E1.24 `setup-flags-reliability` añadido a petición del usuario: `setup:claude --dry-run` instalaba de verdad y `--no-sdd` falla en PowerShell por el `--` que consume `npm.ps1`.
- 2026-10-09: E1.20 cerrado con IDD; guías EN/ES sincronizadas con E1.6/E1.8 y contrastadas con ambos modos en los siete targets. Publicado en v2.117.14; E2.1 pasa a `next-eligible`.
- 2026-10-09: E1.19 cerrado con IDD para v2.117.13; contexto de revisión por defecto reducido y protocolo SDD conservado. E1.20 pasa a `next-eligible`.
- 2026-10-09: E1.18 `idd-evidence-integrity` hecho con IDD en v2.117.11; evidencia de checks ligada a su configuración efectiva y E1.19 pasa a `next-eligible`.
- 2026-10-08: E1.21 `idd-checks-config-guidance` hecho con IDD en v2.117.10. El usuario confirma patch y PR único con `size:exception`; E1.18 pasa a `next-eligible`.
- 2026-10-08: E1.17 `hook-boundary-reliability` hecho en v2.117.9 con IDD y revisión de seguridad acotada. El usuario conserva bypass y aprueba patch con un PR único y `size:exception`; E1.21 pasa a `next-eligible`.
- 2026-10-08: E1.23 `install-engram-no-doctor` retira el diagnóstico global de Engram de los siete instaladores a petición del usuario; queda en `ospec doctor`.
- 2026-10-08: E1.22 `stale-hooks-binary` hecho en v2.117.7 a petición del usuario («desatascar y dejarlo todo funcionando»): los `setup:*` locales ya no instalan un hook Go anterior al código.
- 2026-10-08: el usuario acepta añadir E1.21 `idd-checks-config-guidance` (sin `checks:` en `idd/config.yaml`, ningún cambio IDD cierra y nada lo explica), con la corrección mínima `next`/`check` + skill con aprobación + aviso de doctor. Se ejecuta después de E1.17.
- 2026-10-08: E1.16 `hook-neutral-permissions` hecho en v2.117.5 (OSP-017): sin objeción, PreToolUse no decide y el host aplica sus permisos. E1.17 pasa a `next-eligible`.
- 2026-10-08: tras el análisis de permisos, launcher, evidencia y contexto, el usuario prioriza para la siguiente sesión OSP-017, OSP-001/002/003, OSP-018, OSP-019 y OSP-020. Se incorporan como E1.16–E1.20 en ese orden; E1.16 pasa a `next-eligible` y E2.1 a `pending` hasta retomar la Etapa 2. No se implementan arreglos ni se aprueba una política nueva de bypass; se conservan los límites de evidencia del análisis.
- 2026-10-08: el usuario acepta las cinco oportunidades de la auditoría de ingeniería y eficiencia. Se concretan E1.12, E1.13 y E2.1, y se incorporan E1.15 (política de sucesores, pendiente de decisión) y E4.4 (experimento de recursos, sin router autorizado). E2.1 conserva `next-eligible`; ninguna capacidad nueva se marca como entregada.
- 2026-07-02 → 2026-10-03: programa K1–K12 y lanes O, PP, CX y R2 (ver el [roadmap archivado](archive/2026-10-03-harness-evolution-kernel.md#historial-consolidado)).
- 2026-10-03: auditoría de skills, carga *lazy*, instrucciones por target, orquestador y comparación con gentle-ai. El roadmap K1–K12 se archiva y se sustituye por este roadmap único. K10-delivery, K11, K12 longitudinal, CX2–CX6 y Dream-RSI quedan aparcados con criterio de reapertura.
- 2026-10-03: la arquitectura objetivo del kernel, Adaptive, proporcionalidad, foundation holística y la investigación salen de `docs/architecture/` hacia [`archive/2026-10-03-arquitectura/`](archive/2026-10-03-arquitectura/README.md). La carpeta queda reservada para la arquitectura vigente (E2.6) y `docs/README.md` vuelve a ser el índice de la documentación.
- 2026-10-03: SDD deja de ser el flujo por defecto. El roadmap se reorienta a **IDD** (profundidad por impacto, cierre por evidencia) como flujo propio, con SDD como modo opcional. Las recetas Direct, Repair y Critical (antes E4.2) y la clasificación por impacto (antes E4.1) pasan a ser señales y obligaciones de la Etapa 1. El motor de estado se reorienta a IDD, y migrar el orquestador SDD al CLI queda aparcado. Change Program pasa a la plataforma por demanda.

