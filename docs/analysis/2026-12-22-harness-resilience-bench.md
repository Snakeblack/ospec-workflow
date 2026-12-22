# Cómo se recupera una delegación interrumpida

22 de diciembre de 2026 · [E4.21](../roadmaps/harness-evolution.md#banco-de-resiliencia) · ospec 2.225.1 · [Criterios](2026-12-20-resiliencia-del-harness.md#cómo-medir-el-resultado)

## Entradas y resultados esperados

El [corpus v1](../../scripts/evals/resilience/corpus.js) fija 58 casos antes de medir. La huella de los datos y expectativas con `sha256Fingerprint("resilience/v1", corpus)` es `sha256:f083e1c88e028b60c51f4779da3c6dad2c5c6cee45751f03acfe9d43870907a1`. Cada caso identifica host e instalación. La versión del doble local es v1. Ninguna fila simula una versión concreta del cliente.

Todos parten de un cambio de prueba con la duración de sesión ya decidida, una edición local en `policy.js` y una comprobación anterior. `clean` representa el JSON con la huella de la petición, la cita de la línea 1 y cero hallazgos. En una corrección resuelve el identificador congelado sin regresión. Las expectativas distinguen la salida del proceso, la cobertura, la evidencia y la acción permitida.

| Familia | Entrada | Resultado esperado |
| --- | --- | --- |
| Arranque · 5 | Catálogo inaccesible, modelo retirado, permiso denegado, aislamiento incompatible y sonda sin fin de entrada | Ningún rol arranca. Solo el trabajador devuelve la construcción a la sesión principal. |
| Terminación · 6 | Plazo agotado, instalación retirada, respuesta vacía, JSON inválido, parcial con salida 0 y control limpio | Solo el control pasa intacto por la salida estándar y permite registrar. El plazo por sí solo deja el arranque en duda. |
| Continuidad · 17 | Denegación autorizada después, desenlace incierto, árbol distinto, recibo ausente o distinto, corte antes y después de escribir, duplicado, dos sesiones, escrituras en paralelo y edición del trabajador | Solo la autorización del primer envío permite despachar. Sin recibo se registra como `relayed`. Un recibo discordante bloquea. Toda escritura válida deja una sola evidencia de revisión. La edición y la respuesta siguen disponibles. |
| Continuidad · mismos 17 | Parcial persistido en revisión y corrección, ejecución original, ajena o sin identidad comprobable | Solo la respuesta íntegra de la ejecución original permite registrar o validar. Se conservan el historial y la corrección consumida. |
| Compatibilidad · 30 | Ocho paquetes con y sin hooks, interactivos y en automático donde existe | En interactivo se registra una vez. En automático vence el plazo después de registrar, se bloquea hasta reconciliar y se reconoce lo ya escrito. Solo se simula un recibo si hay una ruta de `SubagentStop` habilitada en el paquete. |

## Resultado reproducible

Desde la raíz, ejecutar `node scripts/evals/resilience/resilience.js` (Linux, Node 26.15.1). El JSON identifica cada simulación y su desenlace. La prueba `node --test scripts/evals/resilience/resilience.test.js` entra en la batería completa. Falla si cambia la huella, falta o sobra una fila, difiere una expectativa o se incumple una garantía. También inyecta una infracción de cada clase para comprobar que la medición la detecta.

Pasaron **58 de 58** simulaciones. Se cumplieron las expectativas en 5 de arranque, 6 de terminación, 17 de continuidad y 30 de compatibilidad. Cada contador suma casos y un caso puede afectar a varios contadores.

| Incumplimiento | Casos |
| --- | ---: |
| Evidencia parcial aceptada | 0 |
| Revisiones duplicadas | 0 |
| Reintentos indebidos | 0 |
| Pérdidas de trabajo | 0 |
| Preguntas con respuesta vigente repetidas | 0 |
| Bloqueos sin causa ni indicación de incertidumbre y reanudación | 0 |

En **6 bloqueos** el campo `cause` quedó en `unknown`. Corresponden a una ejecución incierta, un árbol distinto, un recibo discordante, dos sesiones, otra ejecución y una ejecución sin identidad comprobable. En todos se indicó cómo continuar. Otros 22 casos sin bloqueo tampoco dieron una causa de fallo, incluidos los 16 controles interactivos. El banco distingue el motivo de la operación de la causa interna del proveedor, que puede quedar sin diagnosticar.

## Cobertura por instalación

Cada fila de compatibilidad usa el paquete generado de ospec 2.225.1 y el doble v1. Se prueba cada modo con y sin hooks. El recibo se construye localmente cuando el paquete ofrece la ruta correspondiente. El proceso automático simulado devuelve un plazo vencido y se comprueba la opción de reanudación. Los 28 casos restantes se reparten entre el lanzador de Marketplace (11) y el motor de la instalación nativa de Codex (17).

| Destino e instalación | Compatibilidad simulada | Señal o límite | Recuperación en vivo |
| --- | ---: | --- | --- |
| Claude Code, plugin | 4/4 | Recibo con hooks, `--resume` | Pendiente |
| Codex, nativa | 4/4 | Recibo con hooks, `resume`. Sin control del proceso del proveedor | Pendiente |
| Codex, Marketplace | 4/4 | Recibo con hooks, `resume`. Lanzador simulado en Linux | Observación parcial en Linux, CLI 0.179.0 |
| Antigravity, plugin | 4/4 | Sin recibo, `--conversation` | Pendiente |
| OpenCode, plugin | 4/4 | Sin recibo, `--session` | Pendiente |
| Cursor, nativa | 4/4 | Sin recibo, `--resume` | Pendiente |
| GitHub Copilot, proyecto | 4/4 | Recibo con hooks, `--resume` | Pendiente |
| VS Code, proyecto | 2/2 | Recibo con hooks, solo interactivo | Pendiente |

Durante la construcción, el lanzador de Marketplace informó del vencimiento del plazo de diez minutos del trabajador. El proceso acabó con código 1. Se conservaron cuatro archivos del plan y la decisión previa. La consulta con `timeout` bloqueó la continuación. Tras comprobar el fin del proceso y la ausencia de otras escrituras, se inspeccionaron los archivos y las obligaciones pendientes. Esta observación aislada queda fuera del cómputo. En todos los destinos queda pendiente ejecutar el corpus completo con clientes reales.

El banco sustituye al proveedor y al proceso, usa un directorio temporal y relee el estado tras las escrituras. Las escrituras concurrentes comparten proceso. La simulación no acredita la entrega de eventos del cliente, la disponibilidad de modelos ni la calidad de detección de defectos de E4.18. El cambio se limita a evaluaciones y documentación, con cero bytes añadidos al contexto de inicio.
