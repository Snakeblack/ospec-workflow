# 0021. Conservar la cobertura parcial de cada petición de revisión de IDD

- Status: accepted
- Date: 2026-12-21
- Evidence: scripts/lib/idd-review.js:3, scripts/lib/delegation-outcomes.js:124, docs/analysis/2026-12-20-resiliencia-del-harness.md:5

## Context and drivers
Al reanudar, una petición pendiente y otra que ya recibió un informe parcial pueden tener el mismo estado en el linaje. Leer todas las rutas o recibir un recibo del host deja abierta la cuestión de qué obligaciones se verificaron. Drivers: `scenario:deterministic-resume`, `constraint:untrusted-model-output`.

## Options considered
1. Añadir un estado al reductor compartido. Obligaría a cambiar también las transiciones y la lectura de linajes de SDD.
2. Conservar la cobertura junto al linaje en el estado de IDD. El CLI puede bloquear el reenvío en todas las sesiones sin alterar los hallazgos ni el presupuesto.

## Decision
El CLI registra una marca por petición en `incomplete_reviews`. La vincula al rol, al linaje, a la generación y al árbol mediante la identidad de la petición. Conserva la causa, las referencias verificadas y el trabajo pendiente. Antes de congelar hallazgos mantiene `reviewing`. Durante la validación de una corrección, incluso de avisos, conserva `validating`, sus identificadores y la corrección consumida. El parcial no emite veredicto ni consume otro intento.

La marca bloquea el despacho, la sustitución del revisor, la aprobación y el cierre. Mientras siga pendiente esa misma petición, el CLI admite el resultado íntegro recuperado de la ejecución original. Contrasta la huella del identificador que observó el host, el rol, la petición, el árbol y el contrato habitual del resultado, incluido el recibo cuando existe. El recibo solo acredita procedencia. Sin identidad de ejecución comprobable no hay recuperación.

Si cambia el código revisado respecto del árbol de la petición y queda presupuesto, el CLI puede abrir un sucesor ligado al predecesor. Invalida el linaje abierto en esa misma escritura. En una corrección de avisos conserva el linaje ya aprobado. Mantiene el historial en ambos casos.

## Consequences
Un cambio sin marca conserva su comportamiento. Una ejecución irrecuperable puede dejar el cambio bloqueado. Ninguna sesión necesita el informe original para saber qué falta. La identificación de la ejecución depende de lo que el host pueda observar.

## Fitness function
Las pruebas distinguen la petición pendiente del parcial tras releer el estado y comprueban la recuperación, el sucesor y los límites para revisión y validaciones.
- Check: `node --test scripts/lib/idd-review.test.js scripts/lib/idd-next.test.js scripts/ospec.review.test.js`

## Review trigger
Revisar si los hosts ofrecen una prueba común de identidad de ejecución o si el reductor incorpora la cobertura incompleta.
