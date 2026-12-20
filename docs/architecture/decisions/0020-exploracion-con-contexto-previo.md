# 0020. La sesión principal lee las peticiones que dependen del contexto previo

- Status: accepted
- Date: 2026-12-20
- Evidence: scripts/lib/idd-next.js:405, skills/idd/references/delegation.md:12

## Context and drivers
Enmienda el ADR 0015. Una respuesta como «B» solo identifica la propuesta elegida dentro de la conversación. El explorador recibe esa letra sin el antecedente y puede volver a preguntar por una decisión ya tomada. Drivers: `constraint:context-budget`, `scenario:deterministic-resume`.

## Options considered
1. Adjuntar la propuesta o el fallo a la petición literal. Esto amplía la información compartida con el explorador y exige seleccionar el fragmento correcto.
2. Hacer la lectura en la sesión que ya conoce el antecedente. El coste de leer el código recae en esa sesión.

## Decision
Con delegación automática, `ospec next` conserva el bloque de exploración y explica la excepción en `how`. Antes de lanzar al explorador, la sesión principal comprueba si la petición se entiende por sí sola. Si depende de la conversación anterior, la sesión principal realiza la lectura y conserva la petición literal en `--request`. En los demás casos sigue vigente el ADR 0015.

## Consequences
La sesión principal puede usar una propuesta aceptada o el fallo de CI al que alude la respuesta sin reenviar la conversación. El CLI no necesita acceder al historial. Se mantienen los criterios de delegación de la construcción y la revisión.

## Fitness function
Las pruebas comprueban que la salida de `next` indica cuándo omitir el explorador y conserva el encargo literal para las peticiones autónomas.
- Check: `node --test scripts/lib/idd-next.test.js`

## Review trigger
Revisar si el explorador llega a disponer del contexto previo o si las sesiones omiten la exploración en peticiones autónomas por ser breves.
