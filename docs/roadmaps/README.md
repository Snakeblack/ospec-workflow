# Roadmaps de ospec-workflow

Desde el 2026-10-03 hay **un solo roadmap**: [`harness-evolution.md`](harness-evolution.md). Fija la dirección, la prioridad, el estado y los criterios de cierre. Su origen y su evidencia están en la [auditoría del 2026-10-03](../analysis/2026-10-03-auditoria-harness-y-gentle-ai.md).

## Autoridad

| Archivo | Papel |
| --- | --- |
| [Estado y orden](harness-evolution.md#estado-y-orden) | Cola vigente, prioridad, etiquetas y enlace a los criterios de cierre |
| [`../architecture/`](../architecture/README.md) | Arquitectura vigente de ospec desde E2.6 |
| [`../analysis/`](../analysis/) | Evidencia fechada |
| [`targets/`](targets/) | Notas por host para la matriz de capacidades de E5.1 |
| [`archive/`](archive/) | Roadmap K1–K12 (hasta v2.81.0) y su [arquitectura objetivo](archive/2026-10-03-arquitectura/README.md). Historia, nunca estado vigente; algunos documentos son insumo de un ítem concreto |

## Precedencia

1. OpenSpec baseline y código probado.
2. Roadmap único.
3. Documentos de arquitectura.
4. Notas por target.
5. Documentos archivados.

Si dos documentos discrepan, se verifica el código y se corrige primero el de mayor precedencia.

## Mantenimiento

- Cada pendiente ocupa una fila en su bloque, con prioridad, etiquetas de área y tema y trabajo restante. La entrega individual o en lote sigue [AGENTS.md](../../AGENTS.md).
- Al cerrarlo, moverlo a entregas y revisar qué queda desbloqueado. Actualizar la versión de referencia solo cuando se publique una versión.
- Al cerrar una etapa se registra el checkpoint `continue | revise` con las métricas de la tabla de objetivos.
- Un hallazgo resuelto no se mantiene como pendiente tachado: se mueve al historial.
