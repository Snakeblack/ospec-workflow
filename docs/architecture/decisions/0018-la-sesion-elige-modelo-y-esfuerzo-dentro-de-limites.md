# 0018. La sesión elige el modelo y el esfuerzo de cada agente dentro de los límites que da el CLI

- Status: accepted
- Date: 2026-12-19
- Evidence: scripts/lib/idd-contract.js:167, scripts/lib/idd-contract.js:1101, skills/idd/references/delegation.md:36

## Context and drivers
Enmienda el ADR 0016. El perfil que calcula el CLI fija el esfuerzo de cada agente con una tabla de riesgo y tamaño, y un cambio de riesgo alto y grande lanza el worker y los revisores con esfuerzo `max`. El tamaño es lo único que el CLI ve de la tarea: un cambio grande y mecánico pide más esfuerzo que uno pequeño y sutil. `max` es además el nivel más caro y lento de cada host, y el usuario no quiere que ningún agente lo use. La sesión principal sí conoce la tarea que entrega. Pocos hosts fijan el modelo o el esfuerzo al lanzar un agente: Claude Code fija los dos, VS Code solo el modelo, Codex los dos pero el TOML del agente manda, y OpenCode, GitHub Copilot CLI, Antigravity y Cursor solo los fijan en la definición del agente. Drivers: `scenario:deterministic-resume`, `scenario:target-parity`.

## Options considered
1. Mantener la tabla del ADR 0016 y cambiar `max` por `xhigh`: determinista; sigue fijando el esfuerzo solo por el tamaño y sube un cambio grande y sencillo.
2. Que la sesión elija modelo y esfuerzo sin límites: aprovecha lo que sabe de la tarea; puede bajar un revisor por debajo de su tier y usar `max`.
3. Que el CLI dé límites y la sesión elija dentro: el tier mínimo por agente y riesgo, que el corpus fija, y un tope de esfuerzo fijo; la sesión elige según la tarea y dice qué eligió y por qué.

## Decision
El perfil de ejecución deja de fijar el esfuerzo y pasa a dar límites: `tier`, el tier mínimo del agente, que es su tier en la política de modelos y que solo el riesgo alto sube a `premium`, y `effort_cap`, el esfuerzo más alto, `xhigh` para todo agente, nivel y tamaño. El tamaño del cambio ya no cambia el perfil y solo aparece en `reason`. Dentro de esos límites, la sesión principal elige el modelo y el esfuerzo de cada agente según la tarea que le entrega, puede quedar por debajo de su propio esfuerzo y dice al usuario en una línea, al lanzarlo, el modelo, el esfuerzo y el porqué. Ningún perfil ni documento de ospec propone `max`. El `--effort` de `ospec auto start` sigue siendo la elección explícita del usuario para la sesión headless y el tope no lo limita. Lo demás del ADR 0016 no cambia: el CLI calcula el perfil en cada lectura, no lo guarda y lo devuelve fuera del digest de la petición.

## Consequences
Un cambio grande y sencillo ya no lanza agentes con el esfuerzo más alto, y ninguno corre con `max`. La elección del esfuerzo deja de ser determinista y de tener test: el corpus solo fija los límites, y la línea que la sesión da al usuario la hace visible. En un host que no fija el modelo ni el esfuerzo al lanzar, el agente corre como está definido y los límites no cambian nada; `docs/target-capabilities.md` dice qué fija cada target. Los perfiles guardados por el usuario, con el modelo y el esfuerzo de cada agente y el modo inferido por defecto, quedan para otro cambio.

## Fitness function
El corpus de perfiles fija el tier mínimo y el tope de cada agente en cada nivel y tamaño, comprueba que ninguno queda por debajo de su tier en la política de modelos y que ninguno llega a `max`; los tests de `next` y de la revisión fijan el perfil del bloque `delegation` y de las peticiones de revisión.
- Check: `node --test scripts/lib/idd-contract.test.js scripts/lib/idd-next.test.js scripts/ospec.review.test.js`

## Review trigger
Un experimento que muestre que la elección de la sesión pierde defectos frente a la tabla fija, un host que no admita `xhigh`, o los perfiles guardados por el usuario.
