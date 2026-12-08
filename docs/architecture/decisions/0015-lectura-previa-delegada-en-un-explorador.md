# 0015. La lectura previa de un cambio se delega en un explorador de solo lectura

- Status: accepted
- Date: 2026-12-08
- Evidence: scripts/lib/idd-next.js:324, agents/idd-explorer.agent.md:4

## Context and drivers
Enmienda el ADR 0014. El ADR 0014 delega la construcción de un cambio en un worker y deja en el hilo principal la lectura que pide la regla 1 antes de `ospec record intent`. En el recuento sobre las transcripciones de ocho sesiones, la ventana principal crece entre 60k y 125k tokens antes de abrir el cambio, casi todo en lecturas y búsquedas de las que después solo hacen falta las rutas, las citas y los hechos abiertos. Con la construcción delegada, esa lectura es lo que más ocupa la ventana principal. Drivers: `constraint:context-budget`, `constraint:untrusted-model-output`, `scenario:deterministic-resume`.

## Options considered
1. Delegar la lectura con la misma clave `delegation` y que lo decida el CLI en el paso `open-change`: el proyecto no configura nada más y la regla tiene tests; se delega también la lectura de un cambio pequeño, porque sin leer no se sabe que lo es.
2. Una clave propia para la exploración: más control por proyecto; otra opción que configurar y que puede contradecir a `delegation`.
3. Delegar solo por encima de un umbral, como la longitud de la petición: ahorra el lanzamiento en las peticiones cortas; el umbral no predice cuánto código hay que leer.

## Decision
Con `delegation: auto`, `ospec next` sin un cambio abierto devuelve un bloque `delegation` que nombra a un explorador de solo lectura con ventana de contexto propia, sea cual sea la petición. El hilo principal le pasa solo la petición literal del usuario. El explorador lee y busca, y no edita, no ejecuta órdenes, no registra nada ni lanza otros agentes. Devuelve secciones fijas en 80 líneas como mucho: el tipo candidato, la ambigüedad, las rutas, las citas por categoría, los hechos abiertos candidatos y lo que queda fuera de alcance, sin decidir ningún hecho abierto. Su retorno no se guarda: cuenta lo que el hilo principal registra con `ospec record intent`, que comprueba cada cita. El hilo principal no relee lo citado y, si `record intent` rechaza una cita, lee solo ese rango. La intención, las preguntas al usuario y los gates siguen en el hilo principal. El explorador usa el modelo de la sesión, salvo que el usuario le asigne otro, y en un host sin subagentes o si el explorador falla, la lectura sigue en el hilo principal. Lo demás del ADR 0014 no cambia.

## Consequences
La ventana principal no carga las lecturas previas a `record intent`. Un cambio pequeño paga el lanzamiento del explorador. Una cita mal puesta la rechaza `record intent` y cuesta una lectura de un rango en el hilo principal. Un hecho abierto que el explorador no vio no aparece entre los candidatos; el hilo principal sigue respondiendo de la lista que registra. Ninguna evidencia ni gate cambia, y el estado en disco sigue siendo lo único que se reanuda.

## Fitness function
Los tests de `next` fijan que el bloque con el explorador aparece en `open-change` solo con `auto`, que el resto de la salida no cambia y que el agente pide las categorías de la plantilla de una feature con solo herramientas de lectura.
- Check: `node --test scripts/lib/idd-next.test.js`

## Review trigger
Tres cambios medidos con `delegation: auto` en los que la ventana principal no crezca menos antes de `record intent` que en la línea base de 60k a 125k tokens, o citas del explorador que `record intent` rechace a menudo.
