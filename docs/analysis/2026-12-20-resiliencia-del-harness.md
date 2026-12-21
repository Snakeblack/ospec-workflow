# Resiliencia de las delegaciones en ospec

20 de diciembre de 2026 · Base de análisis [v2.219.9](https://github.com/Snakeblack/ospec-workflow/tree/v2.219.9) · [Orden y criterios de entrega](../roadmaps/harness-evolution.md#resiliencia-de-las-delegaciones)

En E1.174 un revisor leyó los 23 archivos asignados, devolvió un informe parcial y terminó con código de salida `0`. La revisión seguía pendiente. El proceso había terminado, pero faltaba parte del trabajo que justificaba la aprobación. Una sesión que retomara el cambio necesitaba saberlo antes de interpretar el siguiente paso de IDD.

**Decisión del 20 de diciembre.** Se adopta la opción C. Primero se corrige lo que solo Codex puede observar o comunicar. Después de E1.175 y E1.176, el bloque G reúne las decisiones comunes sobre ejecución, evidencia y recuperación. El [roadmap único](../roadmaps/README.md) fija la prioridad y el estado. Las propuestas de este informe describen trabajo futuro.

## El caso de E1.174

El cambio [`dialog-provenance-proof`](../../idd/archive/2026-12-20-dialog-provenance-proof/change.md) permite distinguir tres incidentes que, vistos desde el hilo principal, parecían el mismo bloqueo.

| Momento | Qué se observó en Codex | Consecuencia |
| --- | --- | --- |
| Antes de construir | La sonda de entrada estándar del trabajador falló en el aislamiento de Linux. | El trabajador no arrancó. La sesión principal conservó la construcción y sus pruebas. |
| Antes de revisar | El host denegó el lanzamiento por la posible transferencia de cambios aún sin publicar. | La autorización explícita permitió el primer lanzamiento. La petición conservó su identidad. |
| Después de revisar | El revisor informó de cobertura defensiva parcial. Había leído los 23 archivos, pero quedaban comprobaciones pendientes. | La sesión conservó el informe fuera del contrato de resultados. La salida del proceso y el número de rutas leídas eran insuficientes para aprobar. |

El [registro del cambio](../../idd/archive/2026-12-20-dialog-provenance-proof/change.md#request-and-answers) documenta una intervención excepcional posterior en Antigravity. El [estado archivado](../../idd/archive/2026-12-20-dialog-provenance-proof/state.yaml) distingue la primera generación, que terminó en `escalated` tras una corrección, de la segunda, aprobada con `ev-11`. La [PR 686](https://github.com/Snakeblack/ospec-workflow/pull/686) se fusionó. El informe parcial de Codex no fue la evidencia de cierre. La excepción de esa sesión no establece una política de repetición o sustitución del revisor.

Hay dos límites en esta evidencia. El relato de la sesión aporta la salida del proceso y la cobertura declarada. El archivo de IDD acredita las decisiones y el desenlace del cambio. Un caso no permite estimar la frecuencia del problema por modelo, proveedor o versión, ni atribuirlo a todos los usos de GPT.

## Punto de partida

El [historial de entregas](../../CHANGELOG.md) y el código de la versión de referencia permiten descontar el trabajo ya hecho.

| Entrega | Garantía disponible | Límite que queda |
| --- | --- | --- |
| 2.218.7 · [bloqueo externo](../../idd/archive/2026-12-20-idd-external-block/change.md) | Elección explícita de modelo y esfuerzo. La sesión distingue fallos de arranque, ejecución y plazo. | El lanzador solo observa las llamadas que llegan a ejecutarlo. |
| 2.219.0–1 · pausa y arranque de hooks | Una pausa explícita conserva el cambio. Los adaptadores afectados tratan un fallo de arranque del guard según sus capacidades. | Pausar conserva el estado. Hace falta determinar qué ocurrió con una ejecución en curso. |
| 2.219.2 · catálogo | El lanzador comprueba modelo, esfuerzo y perfil antes del encargo. | La disponibilidad de un modelo no garantiza que complete una tarea concreta. |
| 2.219.3 · [cobertura parcial](../../idd/archive/2026-12-20-codex-trust-scope/change.md) | Los dos revisores afectados separan lo verificado de lo pendiente en texto. | El lanzador puede devolver éxito de proceso ante ese texto. |
| 2.219.4 · entrada estándar | La sonda del trabajador detecta la espera de fin de entrada en Linux antes de enviar la tarea. | Una sonda de proceso no prueba que el proyecto entero se pueda comprobar. |
| 2.219.5–6 · contexto y pruebas | La sesión conserva los antecedentes de una petición dependiente. Las correcciones de pruebas sin cambios de producto siguen el flujo de refactor. | Quedan por contrastar las URL de E1.168 y las evidencias de E1.175 y E1.176. |
| 2.219.7–8 · versión e interrupciones | Se descarta el resultado si desaparece la instalación inicial. La guía separa permisos técnicos de decisiones del usuario. | Falta una explicación uniforme al retomar una operación que no produjo un resultado admisible. |
| 2.219.9 · procedencia del diálogo | IDD verifica la procedencia de la respuesta del mod y los dos guards protegen la marca del conductor. | Autorizar la ejecución de un rol no responde a una decisión sobre el producto ni acredita su revisión. |

## Alternativas

| Opción | Beneficio | Coste |
| --- | --- | --- |
| A. Limitar todo a Codex | Corrige antes las fricciones observadas y aísla los cambios del adaptador. | Cada host tendría que resolver por su cuenta qué hacer con una revisión interrumpida. |
| B. Empezar por el núcleo | Unifica el tratamiento desde la primera entrega. | Retrasa las correcciones locales y exige definir capacidades de otros hosts sin haberlas medido. |
| C. Codex primero y garantías compartidas después | Permite probar los fallos observados con casos reproducibles y llevar al núcleo solo las decisiones comunes. | Hay que conservar los contratos actuales durante la transición y probar la compatibilidad de las dos etapas. |

El criterio de reparto es quién puede responder a cada pregunta. El adaptador sabe qué pidió al host y qué respuesta recibió. El CLI conoce la obligación, el candidato, el historial y la evidencia que acepta. El proyecto decide su política de entrega.

## Cambios exclusivos de Codex

**C1 · E1.201. Validación de resultados.** El [lanzador de Marketplace](../../scripts/configure/codex-plugin-agent.js) retiene la respuesta hasta comprobar la terminación, la instalación y el formato del rol. Distingue una salida vacía, un resultado malformado y el informe `Incomplete trust review` aunque el proceso termine con éxito. Los diagnósticos y el informe parcial se envían por la salida de error. Una revisión completa sin hallazgos llega intacta a IDD, que comprueba la identidad y la cobertura. El explorador y el worker admiten Markdown y listas con sus campos obligatorios. En la [instalación nativa](../plugin-installation.md#codex-marketplace) la sesión solo observa el mensaje y el estado que expone el host.

**C2 · E1.202. Cobertura de los revisores.** El [perfil de Codex](../../scripts/lib/target-profiles/codex.js) ya contempla una respuesta parcial en `review-trust` y en la parte de confianza de `review-correction`. El encargo debe identificar los requisitos defensivos explícitos y distinguir qué se verificó, con qué referencia y qué quedó pendiente. En una corrección se conservan los identificadores y criterios congelados. Enumerar requisitos no reduce el alcance exigible. Ninguna sonda predice la decisión futura del proveedor.

**C3 · E1.203. Diagnóstico de la delegación.** Reutilizar las comprobaciones del catálogo, el perfil, el aislamiento, la entrada estándar y la instalación. Distinguir, cuando conste, una denegación del host, un fallo de autenticación, falta de conectividad y vencimiento del plazo. Si el host impide iniciar el lanzador, solo la sesión que recibió la denegación puede informar de ella. Si se desconoce la causa, conservar esa incertidumbre. Agrupar consultas repetidas sin omitir la comprobación obligatoria del catálogo al lanzar.

**Límite de esta fase.** Marketplace controla su proceso hijo. La instalación nativa recibe los roles generados y puede tener menos señales. Probar ambos recorridos por separado, con las [pruebas del adaptador](../../scripts/configure/codex-marketplace.test.js) y la [guía de operación](../codex/README.md#cobertura-de-la-revisión-de-confianza). Conservar el esquema de IDD, los límites del perfil, la independencia de la revisión y el contexto de arranque. Comparar los seis destinos restantes con la base. No incorporar dependencias externas.

## Contrato compartido y recuperación

En [`startTrustReview`](../../scripts/lib/idd-review.js) una revisión no terminal devuelve la petición existente. [El linaje](../../scripts/lib/review-lineage.js) restringe la terminación antes de congelar los hallazgos. Por eso recibir de nuevo una petición no demuestra que el rol siga sin arrancar. La [regla de bloqueo externo](../../openspec/specs/idd/spec.md#scenario-an-external-obstacle-prevents-a-mandatory-review) reserva el primer lanzamiento a los bloqueos previos confirmados.

El bloque G debe distinguir tres dimensiones. Los nombres siguientes ilustran el contrato por discutir en E1.196.

| Dimensión | Pregunta | Ejemplos |
| --- | --- | --- |
| Ejecución | ¿Qué puede afirmar el host sobre el proceso? | `not-started`, `running`, `completed`, `failed`, `timed-out`, `denied`, `unknown`, con la etapa y la causa observadas |
| Resultado | ¿Qué entregó el rol? | Completo, incompleto (`incomplete`), ausente, inválido o desconocido |
| Evidencia | ¿Qué aceptó IDD para este candidato? | Pendiente, rechazada o registrada por el CLI |

Para E1.174 la combinación era **proceso terminado, resultado incompleto, revisión pendiente**. Un recibo de ejecución no basta para decidir sobre la cobertura. La falta de recibo tampoco demuestra que el agente nunca arrancó.

### Decisiones al reanudar

| Situación comprobada | Siguiente paso permitido |
| --- | --- |
| El explorador o el trabajador no arrancó | Aplicar la [delegación vigente](../../skills/idd/references/delegation.md) y conservar todas las obligaciones en la sesión principal cuando corresponda. |
| El trabajador pudo escribir antes de interrumpirse | Contrastar árbol, estado y evidencia antes de continuar la construcción. |
| Se denegó el primer lanzamiento del revisor | Conservar la petición. Comprobar la autorización y la identidad antes del primer envío. |
| Hay un resultado íntegro pendiente de registro | Reconciliar petición, candidato, recibo cuando corresponda y estado actual. Registrar una sola vez si el contrato lo admite. |
| El rol terminó con cobertura parcial, fallo o salida inválida | Conservar la causa y lo pendiente. Sin aprobación, sustitución, repetición automática ni restitución del presupuesto. |
| Hay un plazo vencido, dos sesiones o incertidumbre sobre una escritura | Comprobar qué ocurrió antes de otra acción. Si faltan datos, informar de lo desconocido y mantener el bloqueo. |

La información mínima para retomar el trabajo incluye cambio, rol, etapa, identidad de la petición y del candidato cuando existan, causa observable, trabajo conservado y condición para continuar. IDD conserva la autoridad. Evitar otro diario de revisión por host y la persistencia de credenciales, claves, conversaciones o copias del código. El formato, la compatibilidad con estados antiguos y las transiciones de una revisión incompleta quedan por decidir en el bloque G.

## Encaje con el roadmap existente

| Ítems | Reutilización y límite |
| --- | --- |
| E1.52, E1.59 y E1.60 | E1.52 comprueba árbol y recibos. E1.59 añade el dominio de ejecución y E1.60 contrasta hallazgos. E1.199 se ocupa del caso sin resultado íntegro. |
| E1.111, E1.163 y E1.177 | Mantener la política de permisos, el aislamiento de `auto` y la denegación cuando falla la inspección. C3 explica el fallo observado. Los tramos aparcados conservan su condición de reapertura. |
| E1.168 y E1.169 | Respetar el [ADR 0020](../architecture/decisions/0020-exploracion-con-contexto-previo.md) y comprobar el caso de las URL. La división de planes por presupuesto sigue en E1.169. |
| E1.175 y E1.176 | Protegen el valor de los tests y la vigencia del par rojo-verde. Un informe de revisión se valida según su propio contrato. |
| E1.183 y E1.186 | El primero aporta rastros de hooks y el segundo denegaciones en `auto`. E1.197 distingue capacidad declarada, observada en esa sesión y comprobada para la operación. |
| E1.188 y E1.189 | La guía del proyecto procede de la base. La duración de los checks ayuda a explicar esperas, pero no identifica por sí sola el fallo de un rol. |
| E1.191–193 y E1.195 | Mantener el presupuesto de contexto. La parada ante un check fallido de este repositorio se rige por [AGENTS.md](../../AGENTS.md) y se estudia en E1.195. |
| E3.10, E4.13 y E4.18 | Reutilizar la retro para fricciones repetidas, la delegación del trabajador y las herramientas del banco. Medir por separado la calidad de detección y la recuperación operativa. |

## Cómo medir el resultado

E4.21 debe fijar entradas y resultados esperados antes de medir. Usar dobles locales del proveedor y del proceso para reproducir los fallos. Separar los resultados simulados de las comprobaciones en vivo, identificando versión, host y modo de instalación. Para Claude Code, Codex, Antigravity, OpenCode, Cursor, Copilot y VS Code, indicar las señales ausentes o sin verificar. Una celda sin datos no cuenta como éxito.

| Familia de casos | Qué se comprueba |
| --- | --- |
| Arranque | Catálogo no disponible, modelo retirado, permisos denegados, aislamiento incompatible y entrada sin fin. Se identifica si el rol arrancó. |
| Terminación | Plazo agotado, instalación retirada, salida vacía, JSON inválido, cobertura parcial con salida `0` y resultado válido sin hallazgos. Se conserva la diferencia entre terminación y evidencia. |
| Identidad y continuidad | Candidato distinto, recibo ausente, resultado duplicado, interrupción antes o después del registro, sesiones concurrentes y reanudación. Se conserva el historial sin duplicar operaciones. |
| Compatibilidad | Instalaciones nativa y Marketplace de Codex, seis destinos restantes, sesiones con y sin hooks y ejecución interactiva y automática donde exista. Se declara toda limitación observable. |

**Objetivos del corpus, aún sin medir.** Cubrir el 100 % de los casos definidos con pruebas deterministas. Contar por separado las evidencias parciales aceptadas, revisiones duplicadas, reintentos indebidos, pérdidas de trabajo, preguntas repetidas con respuesta vigente y bloqueos sin causa ni indicación de incertidumbre. El objetivo es cero en cada contador. Publicar también cuántas causas quedaron desconocidas. Para C1–C3, exigir cero regresiones en los otros seis destinos y cero bytes adicionales de contexto permanente.
