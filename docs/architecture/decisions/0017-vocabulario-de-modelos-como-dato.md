# 0017. El vocabulario de modelos de cada host es un dato y un nombre desconocido nunca bloquea

- Status: accepted
- Date: 2026-12-17
- Evidence: scripts/lib/model-vocabulary.js:29, scripts/lib/model-resolver.js:75, scripts/lib/ospec-doctor-hosts.js:583

## Context and drivers
Amplía E4.12 (`user-model-map`), que dejó a ospec sin nombres de modelo: el usuario asigna uno a cada tier por host y un tier sin modelo usa el de la sesión. Quedaban tres huecos. Antigravity solo aceptaba cuatro alias fijados en el resolutor, en el lector del mapa del usuario y en su validador, así que un alias nuevo del host exigía cambiar código y uno desconocido invalidaba el fichero entero del usuario. Los niveles de esfuerzo de cada host vivían en el código de su conductor automático. Un modelo que el host retira seguía en el mapa sin que nada lo detectara hasta que fallaba el agente. Drivers: `constraint:host-agnostic`, `scenario:target-parity`, `scenario:offline-operation`.

## Options considered
1. Mantener una lista cerrada por host en el código, como en Antigravity: el validador rechaza todo lo que no conoce; cada nombre nuevo del host pide una versión de ospec y un nombre retirado no se detecta.
2. Elegir el modelo más alto por su número de versión o su nombre: no pide mantener listas, pero cada proveedor nombra a su manera y la elección falla en silencio.
3. Un dato por host con lo que el host acepta, leído por el generador, los validadores, el instalador, el diagnóstico y el conductor automático; un nombre que el dato no conoce se escribe si el host lo puede cargar, se omite si no, y el diagnóstico avisa con el arreglo.

## Decision
El vocabulario de modelos de cada host vive en un único módulo de datos, una entrada por host: los niveles de esfuerzo que admite su CLI, los alias que resuelve el propio host, la forma que debe tener un alias para escribirse y la orden de solo lectura que lista sus modelos, cuando la tiene. Ningún validador lleva una lista de nombres de modelo: el mapa del usuario solo exige una línea de 1 a 200 caracteres en cualquier host. Un nombre que el host no puede cargar nunca bloquea la instalación: en un host que solo carga alias, un valor sin forma de alias se omite y el agente usa el modelo de la sesión; en un host que lista sus modelos, el instalador omite el que no aparece en la lista y lo avisa, y si no puede listarlos escribe el nombre tal cual. El diagnóstico compara el mapa de cada host que tiene modelos asignados con lo que el host tiene hoy: con su lista, cuando su CLI la da, o con sus alias conocidos; avisa de cada nombre que falta con el arreglo `--model <tier>=<nuevo>` y da solo información cuando el host no puede listarlos. El módulo viaja en el runtime, sin dependencias.

## Consequences
Un alias nuevo de un host se asigna sin cambiar código, y renombrar o retirar un nivel de esfuerzo cambia una sola entrada. El diagnóstico avisa también de un alias correcto que el dato aún no conoce, hasta que se añade. Un nombre mal escrito ya no se rechaza al instalar: el agente usa el modelo de la sesión y el aviso llega con el diagnóstico o con el instalador. El diagnóstico y el instalador ejecutan la orden que lista los modelos, con un tiempo límite y sin shell; sin ella, ni el uno ni el otro fallan.

## Fitness function
Los tests del vocabulario fijan qué escribe cada host para un nombre desconocido y cómo se lista con un ejecutable falso; los del diagnóstico fijan el aviso y su arreglo; el de generación comprueba que un alias nuevo se escribe y un identificador concreto se omite.
- Check: `node --test scripts/lib/model-vocabulary.test.js scripts/lib/model-resolver.test.js scripts/lib/ospec-doctor-hosts.test.js scripts/configure/user-model-map.test.js`

## Review trigger
Un host que cargue un identificador concreto donde hoy solo carga alias, uno que empiece a listar sus modelos o a resolverlos al lanzar el agente, o un aviso del diagnóstico que no lleve a un arreglo.
