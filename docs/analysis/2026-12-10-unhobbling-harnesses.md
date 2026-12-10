# ospec frente a «Unhobbling agent harnesses»

**Fecha:** 2026-12-10 · **Base:** ospec-workflow v2.199.3 · **Fuente:** [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/), de Lance Martin, publicado el 2026-12-08.

Este informe contrasta el roadmap y el código de ospec con el artículo. Es de solo lectura y da origen a E4.19, E1.131 y E4.20, y a los cambios de E4.13, E1.129, E4.18, E1.59, E1.60, E1.83 y E1.84 del [roadmap](../roadmaps/harness-evolution.md).

## Resumen

1. **La dirección coincide.** El Norte del roadmap dice que los modelos actuales no necesitan que el proceso les dicte cada paso, sino saber qué importa y qué deben demostrar. Es la tesis del artículo.
2. **Lo que el artículo pide conservar, ospec ya lo tiene:** comprobar el trabajo terminado contra criterios claros, devolver los fallos concretos, mantener las herramientas que hacen cumplir un límite, las aprobaciones obligatorias y los topes duros.
3. **Choca la delegación.** El CLI decide delegar (E4.13 y E1.129), y el artículo desaconseja la delegación obligatoria. El criterio de cierre de E4.13 solo mide la ventana principal, no el gasto total.
4. **Varias capas de revisión se construirían antes de medirlas.** E1.59, E1.60, E1.83 y E1.84 van antes que E4.18, el banco que mediría si detectan más.
5. **El modo automático no da al modelo señales de recursos.** El encargo de `ospec auto` no nombra el tope de turnos ni ofrece una vía para avisar de un problema del entorno.

## 1. Método y límites

- El artículo se leyó entero el 2026-12-10. Sus cifras salen de un banco de soporte que los autores llaman de juguete, con los antipatrones sembrados por ellos. Los propios autores piden tomarlas como ilustración y medir en el harness propio. Aquí no se reproducen.
- Lo que se afirma de ospec se comprobó en el repositorio en v2.199.3. Las medidas de delegación son las anotadas al entregar cada ítem.
- El artículo habla de Claude (Opus 5 y posteriores). ospec sirve a siete targets con modelos de capacidades distintas, así que sus conclusiones no se trasladan sin medir.

## 2. Qué dice el artículo

El punto óptimo de estructura se desplaza hacia menos estructura con cada modelo, y la estructura que ayudaba a uno anterior limita al nuevo. Agrupa los antipatrones en tres familias:

| Familia | Antipatrón | Cifra del artículo |
| --- | --- | --- |
| Parchear un hueco que el modelo ya no tiene | Rituales de verificación («revisa tu trabajo») | +23 % de coste por ticket, sin mejora |
| | Un revisor por cada paso o llamada a herramienta | +89 % de coste, sin mejora de precisión |
| | Andamiajes de razonamiento | — |
| Decirle al modelo cómo resolverlo | Guía de proceso fija | Claude Code quitó más del 80 % de su system prompt sin pérdida medible |
| | Herramientas estrechas | — |
| | Delegación obligatoria y roles fijos de subagente | +55 % de coste: el especialista repite consultas y el principal las vuelve a hacer |
| Ocultar o distorsionar los recursos | Presupuestos demasiado pequeños | 41 % frente a 100 % de los últimos cinco tickets |
| | Sin noción del tiempo | — |
| | Boosters (IMPORTANT, MUST, CRITICAL) | +11 % de coste |

Lo que recomienda conservar o añadir: verificación al final contra criterios de finalización claros, con los fallos concretos de vuelta y reintentos limitados; el parámetro `effort` antes que instrucciones; objetivo, razones y criterios de finalización en vez de pasos; herramientas generales, salvo las estrechas que hacen cumplir un límite; delegación explicada, no impuesta; los límites reales de tiempo y tokens a la vista del modelo; topes duros y aprobaciones obligatorias como respaldo; una vía para avisar de problemas en ejecuciones desatendidas; y medir antes y después de cada cambio del harness.

## 3. Dónde coincide ospec

| Recomendación | En ospec |
| --- | --- |
| Menos guion | Router de ≤ 4 KB más protocolo IDD de ≤ 12 KB, frente al orquestador SDD de 44–63 KB más 60–75 KB por fase (tabla de objetivos del roadmap) |
| Verificación final contra criterios claros, con fallos concretos | `ospec check` nombra la obligación que falta; E1.71 da el motivo de un run que no cierra su par, E1.72 guarda la salida del fallido y E1.90 hará lo mismo con la contraprueba |
| Herramientas que hacen cumplir un límite, aprobaciones obligatorias | Principios 3, 4 y 8: evidencia registrada por el CLI y aprobaciones solo desde respuestas explícitas |
| Una comprobación al final, no por paso | La revisión de confianza corre al final del cambio, solo con la señal `security-boundary`, con hallazgos congelados y una corrección acotada |
| Sin boosters ni andamiajes de razonamiento | La skill `idd`, sus referencias y los agentes `idd-*` no usan IMPORTANT, MUST, CRITICAL, NEVER ni ALWAYS; en los agentes `review-*`, CRITICAL es una severidad, y el único MUST NOT, el de `review-correction`, fija su alcance. Ningún prompt de IDD pide razonar paso a paso |
| `effort` antes que instrucciones | E1.79 `risk-level` y E1.94 `execution-profile-by-risk` calculan el effort de cada agente a partir del riesgo |
| Recursos reales a la vista | E1.86 `claude-mod-context-brake` usa el contexto real de la sesión |
| Topes duros de respaldo | `ospec auto` para cada ítem a los 30 turnos (`DEFAULT_LIMITS`, `scripts/lib/auto-conductor.js:30`) y admite un tope de gasto opcional |

## 4. Dónde choca

### 4.1 La delegación la decide el CLI

Con `delegation: auto`, `ospec next` manda leer con `idd-explorer` antes de abrir el cambio (E1.129) y construir con `idd-worker` (E4.13). El artículo desaconseja la delegación obligatoria y recomienda explicar al modelo cuándo conviene y dejarle repartir el trabajo.

- La ficha de E4.13 ya anota el riesgo: el worker empieza sin contexto y puede releer lo que leyó el hilo principal.
- Su criterio de cierre compara solo la ventana principal con la línea base de E1.128. No suma las ventanas de los subagentes ni mide la calidad.
- Medidas anotadas al entregar: en E1.113, el explorador ocupó 111k y el worker 236k; en E1.115, 111k y 233k; en E1.103, 66k y 116k. No hay comparación con el gasto total del mismo cambio en un solo hilo.
- Fricción observada el 2026-12-10, al abrir el cambio de este informe: la petición («convierte algunos de estos puntos en cambios del roadmap») remitía a la conversación, y el explorador recibe solo la petición literal, así que no podía saber qué puntos eran. La lectura se hizo en el hilo principal, que ya tenía esos ficheros leídos.

Que decida el CLI es determinista y vale igual en los siete targets (principios 4 y 6). Que decida el modelo, según el artículo, gasta menos, pero depende de la capacidad del modelo de cada host.

### 4.2 Capas de revisión antes de su medida

E1.59 añade un revisor de ejecución, E1.60 un refutador, E1.83 un verificador de aceptación y E1.84 una obligación de test de preservación. Todos van en el bloque C. E4.18, cuya garantía es que «las mejoras del revisor (E1.50, E1.52, E1.59 y E1.60) se midan en vez de suponerse», va en el bloque D, después. Ninguna de las cuatro fichas pide una medida de detección o de coste para cerrar.

La regla «primero el harness, el banco después» del 2026-10-23 sigue valiendo para los defectos. Estos cuatro ítems no arreglan defectos: añaden estructura, que es lo que el artículo pide medir antes y después.

### 4.3 El banco solo con Haiku

El banco corre con Haiku por coste. Según el artículo, el punto óptimo de estructura depende del modelo, y Haiku es el modelo al que más ayuda la estructura. Que una capa no estorbe con Haiku no demuestra que no estorbe con el modelo de trabajo. E4.4 ya admite Sonnet en el hilo principal.

### 4.4 Coste frente a gentle-ai

El objetivo de la tabla es ≤ 1× los tokens de gentle-ai sin escapar más defectos. La última cifra es la de v2.151.0: 1,85× en Claude y 2,63× en agy. Desde entonces, E4.15 y E4.16 abarataron el CLI, pero la fila no se ha vuelto a medir.

### 4.5 El modo automático no da señales de recursos

El encargo de cada sesión (`brief`, `scripts/lib/auto-conductor.js:49`) dice cómo trabajar el cambio y que no haga commits, pero no nombra el tope de turnos, el gasto que queda ni qué hacer si falla el entorno (una credencial, una herramienta o un fichero que falta). Al llegar al tope, el ítem acaba en `failed` con `max-turns`. El artículo recomienda dar al modelo los límites reales y una vía para avisar de problemas en las ejecuciones desatendidas.

## 5. Qué se hace

| Hallazgo | Ítem |
| --- | --- |
| Falta una auditoría del texto que se carga con la herramienta que propone el artículo | E4.19 `harness-audit`, a la cabeza del orden |
| 4.1 | E4.13 y E1.129 cierran con el gasto total y la calidad frente a un solo hilo, y evalúan oferta frente a mandato antes de fijar el valor por defecto de `delegation` |
| 4.2 | E4.18 pasa al bloque C, justo delante de E1.59; E1.59 y E1.60 cierran con una nueva corrida de su corpus, y E1.83 y E1.84 con una medida de escapados y coste en el banco |
| 4.3 | E4.18 añade una corrida de control con Sonnet, nunca con Opus |
| 4.4 | E4.20 `bench-token-remeasure`, en el bloque D detrás de E4.14 |
| 4.5 | E1.131 `auto-resource-signals`, detrás de E1.90 |

**Fuera:** los boosters de SDD (las seis skills y agentes con más líneas de IMPORTANT, MUST, CRITICAL, NEVER o ALWAYS son de SDD, 32 en `agents/sdd-orchestrator.agent.md`), porque SDD no recibe cambios sin demanda (principio 7). El texto del router global sí entra en E4.19.

## Fuentes

- [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/), 2026-12-08.
- `docs/roadmaps/harness-evolution.md` en v2.199.3: Norte, tabla de objetivos, orden ▶ y fichas de E1.59, E1.60, E1.83, E1.84, E1.129, E4.13 y E4.18.
- `scripts/lib/auto-conductor.js`, `skills/idd/`, `agents/` y [ADR 0014](../architecture/decisions/0014-construccion-delegada-en-un-worker.md).
