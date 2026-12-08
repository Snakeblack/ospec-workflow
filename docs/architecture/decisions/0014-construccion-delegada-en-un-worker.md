# 0014. La construcción de un cambio se delega en un worker por decisión del CLI

- Status: accepted
- Date: 2026-12-08
- Evidence: scripts/lib/idd-next.js:308, scripts/lib/idd-config.js:18

## Context and drivers
El principio 4 del roadmap dice que el modelo trabaja en el hilo principal y que los subagentes son solo para explorar código grande o para una obligación que exige independencia. En un recuento sobre las transcripciones de ocho sesiones, la ventana del hilo principal crece entre 78k y 254k tokens mientras se construye, casi todo en lecturas, búsquedas y salidas de comandos que no hacen falta después para hablar con el usuario, revisar ni cerrar. Un worker con ventana propia gasta ese contexto fuera del hilo principal. Drivers: `constraint:context-budget`, `constraint:untrusted-model-output`, `scenario:deterministic-resume`.

## Options considered
1. Delegar por juicio del modelo, con umbrales escritos en la prosa (número de ficheros o de líneas), como hace gentle-ai: no pide configuración; el mismo cambio se delega o no según el modelo y la sesión, y la regla no tiene test.
2. Ofrecerlo al usuario en cada cambio con una recomendación, que era la propuesta original de E4.13: el usuario elige siempre; añade una pregunta a cada cambio, y la respuesta rara vez cambia dentro de un proyecto.
3. Que lo decida el CLI con la configuración del proyecto y el estado del cambio: la misma entrada da la misma decisión y la regla tiene tests; el proyecto lo activa una sola vez; no mira la dificultad del cambio.

## Decision
Enmienda el principio 4 del roadmap. La construcción de un cambio puede hacerse en un worker con ventana de contexto propia, y lo decide el CLI, nunca el modelo ni una pregunta en cada cambio. El proyecto lo declara con `delegation` en su configuración de IDD, que vale `off` si falta. Con `auto`, `ospec next` devuelve un bloque `delegation` que nombra al agente cuando el siguiente paso es una obligación que se puede construir, el cambio no es de documentación y su suelo no es `direct`. El hilo principal conserva la intención, los hechos abiertos, los gates, el review de confianza, el cierre y la entrega, y es el único que habla con el usuario. El worker recibe solo el id del cambio y trabaja desde el estado en disco; no resuelve gates, no revisa, no cierra y no lanza otros agentes. Su retorno no es evidencia: la evidencia es la que registra el CLI, y de él lee el hilo principal el siguiente paso. El worker usa el modelo de la sesión, salvo que el usuario le asigne otro en su mapa de modelos. En un host sin subagentes la construcción sigue en el hilo principal.

## Consequences
Un cambio delegado cierra con las mismas evidencias que uno hecho en el hilo principal, y la ventana principal no carga las lecturas de la construcción. El worker empieza sin lo que el hilo principal ya leyó y puede releerlo, así que el gasto total de tokens puede subir aunque baje el de la ventana principal. La delegación no mira la dificultad del cambio ni elige modelo: el worker lleva el de la sesión, o el que el usuario le asigne, en todos los cambios. Ofrecer uno más barato según el cambio pide otra decisión. Donde el host no reanuda un subagente, tras cada gate se lanza un worker nuevo, y el estado en disco basta para continuar. El CLI no comprueba todavía que el diff del worker se quede en las rutas declaradas.

## Fitness function
Los tests de `next` fijan cuándo aparece el bloque `delegation` y que la salida no cambia sin `auto`, en un cambio de documentación, con un gate abierto, ante el review de confianza y en el cierre.
- Check: `node --test scripts/lib/idd-next.test.js`

## Review trigger
Tres cambios medidos con `delegation: auto` que no bajen el contexto del hilo principal, o la necesidad de delegar según la dificultad del cambio o de que el modelo del worker dependa del cambio.
