# 0016. El perfil de ejecución de cada agente lo calcula el CLI y solo sube

- Status: accepted
- Date: 2026-12-17
- Evidence: scripts/lib/idd-contract.js:159, scripts/lib/idd-next.js:318, scripts/ospec.js:1741

## Context and drivers
Enmienda el ADR 0014. La política de modelos da a cada agente un tier fijo que no mira el cambio: el worker lleva siempre el modelo de la sesión y los revisores, desde E1.93, siempre `premium`, con el esfuerzo por defecto del host. Un cambio de riesgo alto o muy grande se construye y se revisa con el mismo modelo y el mismo esfuerzo que uno pequeño, y su disparador de revisión era justo que el modelo del worker dependiera del cambio. E1.79 da a cada cambio un nivel de riesgo que calcula el CLI. Drivers: `constraint:untrusted-model-output`, `scenario:deterministic-resume`.

## Options considered
1. Que el modelo elija el tier y el esfuerzo de cada agente según lo que vea: no pide tabla; la misma entrada da perfiles distintos según la sesión, la elección no tiene test y puede bajar por debajo del tier del agente.
2. Una tabla fija por agente, como hasta ahora, con más tiers: determinista y sin código nuevo; no mira ni el riesgo ni el tamaño del cambio.
3. Que el CLI calcule el perfil por encargo con una tabla de nivel de riesgo y tamaño, con el tier del agente como suelo: la misma entrada da el mismo perfil y la tabla tiene un corpus; el perfil solo sube, así que ninguna garantía cambia por un ahorro.

## Decision
El CLI calcula en cada lectura, por encargo, el perfil de ejecución del worker y de los revisores: un tier y un esfuerzo a partir del nivel de riesgo del cambio y de su tamaño, los ficheros del plan y del diff y las líneas del diff. El tier del agente en la política de modelos es el suelo y el perfil solo lo sube: con riesgo alto el tier pasa al más alto, y el esfuerzo sube con el riesgo alto o con un cambio grande. La tabla vive en el catálogo del CLI, un corpus fija el perfil de cada agente y el perfil no se guarda en el estado. El modelo solo sube un perfil subiendo el nivel de riesgo, que nunca baja. El bloque `delegation` y las peticiones de revisión devuelven el perfil fuera del digest de la petición, y la sesión principal lanza el agente con el modelo de ese tier y ese esfuerzo donde el host los fija al lanzar, nunca con un esfuerzo por debajo del de la sesión; donde no los fija, el agente se lanza como está definido. Sustituye la frase del ADR 0014 según la cual el worker usa siempre el modelo de la sesión. Lo demás del ADR 0014 no cambia.

## Consequences
Un cambio de riesgo alto se construye con el tier más alto y se revisa con más esfuerzo, y cuesta más; uno pequeño y de riesgo bajo no cambia. Bajar de tier para ahorrar queda fuera hasta que un experimento lo mida. En un host que no fija el modelo ni el esfuerzo al lanzar, el perfil no cambia nada. Las fases de SDD y el cálculo para las sesiones de los hooks quedan para otro cambio, que reutiliza la tabla y el corpus.

## Fitness function
El corpus de perfiles fija el tier y el esfuerzo de cada agente en cada nivel y tamaño, y comprueba que ninguno queda por debajo de su tier en la política de modelos; los tests de `next` fijan el perfil del bloque `delegation`.
- Check: `node --test scripts/lib/idd-contract.test.js scripts/lib/idd-next.test.js`

## Review trigger
Un experimento que muestre que bajar de tier no pierde defectos, un host que no admita el esfuerzo de la tabla, o perfiles que suban el gasto sin que la revisión encuentre más.
