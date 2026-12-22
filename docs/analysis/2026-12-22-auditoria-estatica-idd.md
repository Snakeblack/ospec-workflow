# Auditoría estática de diez flujos de desarrollo

22 de diciembre de 2026 · ospec-workflow 2.227.0 · Solo IDD

**El primer puesto depende del método.** OpenSpec, GSD Core y ospec empatan con pesos iguales. GSD Core encabeza la primera lectura y OpenSpec la segunda. La diferencia ponderada de 0,46 puntos entre el primero y los dos siguientes es menor que la variación entre lecturas de OpenSpec y de ospec.

## Qué se comparó

Cada enlace fija el commit de la rama predeterminada que se examinó. Los proyectos cubren tareas distintas, desde mantener especificaciones hasta coordinar agentes. La muestra es intencional. No pretende representar todos los proyectos disponibles.

| Proyecto | Seguridad | Arquitectura | Criterio | Flujo | Verificación | Resiliencia | A /100 | B /100 | Ponderado | Pesos iguales |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [OpenSpec](https://github.com/Fission-AI/OpenSpec/tree/53d37f235930fafc95161f7bf1d916c8102b4155) | 3,5 | 3 | 3,5 | 3,5 | 3,5 | 4 | 78,18 | 95,45 | 86,82 | 87,50 |
| [GSD Core](https://github.com/open-gsd/gsd-core/tree/83604648bcfb09ff72c706d214ba37ced47e0df9) | 3 | 3 | 4 | 4 | 3 | 4 | 86,36 | 86,36 | 86,36 | 87,50 |
| [ospec IDD](https://github.com/Snakeblack/ospec-workflow/tree/8be23c7fb2e10cf26fbd7f9b6bce234789b9e8d6) | 3 | 3,5 | 3,5 | 3,5 | 3,5 | 4 | 78,18 | 94,55 | 86,36 | 87,50 |
| [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin/tree/624c2b9dc361fc1def4a6fbee9886f607bdf5ab1) | 3 | 3 | 3 | 3 | 3 | 4 | 78,18 | 78,18 | 78,18 | 79,17 |
| [Spec Kit](https://github.com/github/spec-kit/tree/571736d35db0f0611f2faf90bc0703f2eb632670) | 3 | 3 | 3 | 3 | 3 | 3 | 75,00 | 75,00 | 75,00 | 75,00 |
| [Superpowers](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195) | 2,5 | 3 | 3 | 3 | 3 | 3 | 69,55 | 75,00 | 72,27 | 72,92 |
| [Ruflo](https://github.com/ruvnet/ruflo/tree/497369ce8b090225285708bc6aaa2e2f89926465) | 2,5 | 3 | 3 | 3 | 2,5 | 3 | 65,91 | 75,00 | 70,45 | 70,83 |
| [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai/tree/ba2b76d8ad6a528b2c023287fbe9e798265b5d3b) | 2 | 3 | 3 | 3 | 3 | 3 | 69,55 | 69,55 | 69,55 | 70,83 |
| [Oh My OpenAgent](https://github.com/code-yeongyu/oh-my-openagent/tree/cf64782939aa38b5e9f12bb0fcfff757ae90afb4) | 2 | 3 | 3 | 3 | 2 | 3 | 65,91 | 65,91 | 65,91 | 66,67 |
| [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD/tree/466d3822ba28eeff215d08a52500b2aa4df06cf3) | 1,5 | 3 | 3 | 3 | 3 | 2,5 | 60,91 | 69,55 | 65,23 | 66,67 |

## Cómo leer las notas

- **Seguridad (12)** considera permisos, aislamiento y límites de escritura. **Arquitectura (10)** examina las responsabilidades y los contratos internos del flujo.
- **Criterio (10)** valora cómo resolver ambigüedades y cuándo detenerse. **Flujo (8)** cubre la elección de ruta, coordinación y terminación.
- **Verificación (8)** examina cómo se relacionan los requisitos, las pruebas y la entrega. **Resiliencia (7)** considera la detección de fallos y la reanudación sin perder o duplicar trabajo.

Se asignó 0 sin evidencia en el extracto, 1 por orientación genérica, 2 por un procedimiento concreto o parcial, 3 por cobertura sólida con excepciones y 4 cuando además se veía la integración y una contraprueba o comprobación independiente. El índice multiplica por 25 la media ponderada de las seis notas, con suma de pesos 55. La última columna usa la media simple.

## Diferencias que importan al trabajar

- [OpenSpec comprueba la contención de rutas](https://github.com/Fission-AI/OpenSpec/blob/53d37f235930fafc95161f7bf1d916c8102b4155/src/utils/spec-path-containment.ts#L83) al manejar enlaces. [Su archivado](https://github.com/Fission-AI/OpenSpec/blob/53d37f235930fafc95161f7bf1d916c8102b4155/src/core/archive.ts#L1630) permite continuar con tareas incompletas mediante `--yes`. La consistencia de las especificaciones por sí sola no acredita el comportamiento entregado.
- [GSD Core indica al agente](https://github.com/open-gsd/gsd-core/blob/83604648bcfb09ff72c706d214ba37ced47e0df9/gsd-core/workflows/execute-phase/steps/completion-reconciliation.md#L40) que contraste el resumen con los commits pertinentes cuando el ejecutor deja de responder. Si no puede consultar ese alcance, debe parar antes de repetir el trabajo.
- [IDD contrasta el árbol actual con la evidencia](https://github.com/Snakeblack/ospec-workflow/blob/8be23c7fb2e10cf26fbd7f9b6bce234789b9e8d6/scripts/lib/idd-close.js#L150) de las obligaciones vinculadas a ese árbol. Una prueba puede estar al día y aun así dejar casos sin cubrir.

## Método y límites

La sesión que preparó la auditoría seleccionó diez fuentes operativas y dos pruebas por proyecto conociendo su identidad. Para los archivos largos se priorizaron bloques de 22 líneas con términos de decisión, fallo y validación en cuatro zonas. Este muestreo favorece controles explícitos y textos en inglés. Puede omitir componentes relevantes, sobre todo en repositorios grandes.

Se ocultaron marcas conocidas, atribuciones y rutas de origen. GPT-6 Luna con esfuerzo medio recibió cada muestra en dos sesiones efímeras separadas, sin la conversación original. B invirtió el orden de los archivos. Ninguna sesión declaró reconocer el proyecto. El estilo puede dar pistas y ambas lecturas comparten los sesgos del modelo. Coincidieron en 47 de 60 pares de notas. En 88 de las 120 valoraciones el modelo eligió 3.

Se excluyó una prueba inicial de OpenSpec porque el cliente intentó cargar instrucciones del directorio temporal. En ospec, tras conocer una lectura, se reemplazaron `worker-workspace.js` y su prueba por `idd-workspace.js` y la suya para limitar el análisis a IDD. Se repitieron las dos lecturas. El par descartado daba **78,18** frente a **86,36** del corregido. No se puede separar el efecto de esa selección de la variabilidad del evaluador.

No se ejecutaron tareas ni las pruebas seleccionadas. Quedan sin medir los defectos, el coste, la autonomía y la seguridad real. El [bench anterior frente a gentle-ai](../benchs/bench-idd-vs-gentle-ai.es.md) usa otras versiones y otro método.
