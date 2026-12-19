# 0019. Perfiles de agentes guardados por usuario sobre el modo inferido por defecto

- Status: accepted
- Date: 2026-12-19
- Evidence: scripts/lib/user-profiles.js:18, scripts/lib/idd-contract.js:1100, scripts/lib/model-resolver.js:84

## Context and drivers
Enmienda el ADR 0018. Tras el ADR 0018 la sesión principal elige el modelo y el esfuerzo de cada agente dentro del tier mínimo y del tope `xhigh`, pero la persona no puede guardar combinaciones propias por rol ni alternar entre ellas desde la interfaz de instalación o la línea de órdenes. El mapa de modelos por tier (E4.12) no distingue el worker de un revisor ni guarda el esfuerzo por rol, y su lector rechaza el fichero entero ante cualquier clave desconocida. Además, varios hosts solo fijan el modelo o el esfuerzo en la definición del agente y no al lanzarlo. Drivers: `scenario:deterministic-resume`, `scenario:target-parity`, `scenario:offline-operation`.

## Options considered
1. Ampliar el fichero del mapa de tiers del usuario con los perfiles: un solo fichero, pero cualquier versión anterior del instalador descarta el mapa entero al encontrar claves nuevas.
2. Perfiles por proyecto en la configuración de IDD: cada repositorio tendría los suyos, pero habría que repetirlos y versionarlos en git.
3. Un fichero nuevo por usuario junto al mapa de tiers, con perfiles nombrados por rol como suelo, el perfil reservado `inferido` por defecto, edición en la interfaz de instalación y `--profile` en los instaladores: conserva la compatibilidad con versiones anteriores, funciona en todos los hosts y deja intacto el modo inferido.

## Decision
Los perfiles de agentes del usuario viven en un fichero propio fuera de los proyectos, junto al mapa de tiers, sin alterar este último. El perfil reservado `inferido` existe siempre, es el valor por defecto y no se puede editar ni borrar: con él, o sin fichero, rige sin cambios el ADR 0018. Cada perfil guardado lleva un nombre único en `kebab-case` en minúsculas de 1 a 32 caracteres y fija, para cada rol (`explorer`, `worker` y `reviewers`), un modelo libre de 1 a 200 caracteres y un esfuerzo de la escala neutra (`low`, `medium`, `high` o `xhigh`, nunca `max`), o los deja inferidos. Todo valor fijado por un perfil actúa como suelo: en tiempo de ejecución el CLI calcula el perfil de cada agente en cada lectura, sin guardarlo en el estado del cambio y fuera del digest de revisión, y devuelve el perfil activo junto al modelo y el suelo de esfuerzo del rol conservando el tier mínimo por riesgo y el tope `xhigh` para que la sesión escale si la tarea lo pide. Al instalar, cada instalador acepta `--profile` y el generador escribe en la definición del agente lo que el perfil fija y el host admite según su vocabulario de datos (modelo y campo nativo de esfuerzo donde exista); un modelo que el host no lista o no admite nunca bloquea y hereda el de la sesión, el diagnóstico informa del perfil activo y avisa de lo no soportado o no listado, y cambiar de perfil en hosts que no fijan parámetros al lanzar pide reinstalar.

## Consequences
Sin configurar perfiles, el comportamiento es idéntico al del ADR 0018 y una versión anterior del plugin sigue leyendo el mapa de tiers sin error. Un usuario puede guardar, activar y borrar perfiles desde la interfaz guiada o desde `--profile` y automatizarlos en CI o en ejecuciones sin interfaz. En un host sin campo de esfuerzo en la definición del agente, el suelo de esfuerzo solo se aplica si el host lo admite al lanzar y el instalador y el diagnóstico lo avisan. Cambiar de perfil activo requiere reinstalar en los hosts que solo leen la definición del agente.

## Fitness function
Los tests de perfiles fijan el formato, el nombre `kebab-case`, el rechazo de `inferido` y `max`, la compatibilidad con el mapa de tiers, la resolución por rol y el cálculo en tiempo de ejecución; los del adaptador, del instalador y del diagnóstico fijan la interfaz, `--profile` y los avisos por host.
- Check: `node --test scripts/lib/user-profiles.test.js scripts/lib/model-resolver.test.js scripts/lib/idd-contract.test.js scripts/configure/installer-adapter.test.js`

## Review trigger
Un host que pase a admitir un campo nativo de esfuerzo en la definición de sus agentes o parámetros de modelo y esfuerzo al lanzar, o la necesidad de perfiles distintos por host dentro de un mismo nombre de perfil.
