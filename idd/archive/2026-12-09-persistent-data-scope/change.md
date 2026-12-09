# persistent-data-scope

## Intent and acceptance

persistent-data sale solo de escrituras que el diff añade, cambia o alcanza desde el código que toca, no de las que un fichero tocado o un módulo importado ya tenían en otras funciones (#572)

Acceptance: Cambiar una cadena de texto de un fichero de producto que escribe en otras funciones (como el texto de uso de scripts/ospec.js) no deriva persistent-data; añadir o cambiar una escritura, o un campo de un formato persistido, sí la deriva, y el caso cli-local (un campo nuevo en una función que llama al save importado) la sigue derivando; tests lo fijan

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-09T20:51:45.548Z):

> continua (siguiente del roadmap: E1.115 persistent-data-scope, issue #572 «persistent-data se deriva de escrituras que el diff no toca»)

Answer 1 — open-facts, user, 2026-12-09T21:04:13.512Z:

> todas las recomendadas, probando que son las mejores opciones para que el harness vaya mejor para que de buenos resultados

Answer 2 — user-decision, user, 2026-12-09T21:39:32.920Z:

> lo recomendado
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/fixtures/idd/signals/import-reaches-writer.json`, `scripts/fixtures/idd/signals/touched-writer.json`, `scripts/lib/idd-signals.js`, `scripts/lib/idd-signals.test.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/idd-workspace.test.js`, `scripts/ospec.close.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Fichero tocado que ya escribe: deriva una línea añadida que escribe, una línea cambiada dentro de una unidad que escribe, o el cambio de una constante de nivel superior cuyo nombre aparece en una unidad que escribe directamente (respuestas 1b+1c)
- Salto de import: cuenta solo cuando una línea cambiada está en una unidad que llama a un nombre importado del módulo que escribe; mantiene el caso cli-local (respuesta 2a)
- La unidad es la sentencia de nivel superior que contiene la línea, delimitada por sangría y sin parser; en clases la unidad es la clase entera (respuesta 3)
- Quitar una línea que escribe deriva la señal (respuesta 4)
- Sin el texto del fichero en sources solo cuentan las líneas añadidas que escriben (respuesta 5)
- Las claves de los hits mantienen el formato <fichero> adds|uses|imports … para que las respuestas registradas sigan cubriendo (respuesta 6)
- La lista de answer covers no se resume: una línea por hit, como pide la spec (respuesta 7)
- Se prueba que las opciones son mejores midiendo la regla vieja y la nueva sobre diffs reales: los tramos de E1.110 que tocaban el texto de uso de scripts/ospec.js y las entregas del bench cli-local
- Una línea quitada que escribe cuenta siempre, también sin el texto del fichero (un fichero borrado), como la añadida: la respuesta 5 solo excluye derivar por si acaso, y la 4 pide que quitar una escritura derive
- La escritura quitada se registra como <fichero> removes <etiqueta>: <línea>, el formato que ya usan las líneas de contrato quitadas; las claves adds, uses e imports no cambian
- Un import cuyo binding no se sabe leer (import() o require usados en el sitio, from .m import * o un import entre paréntesis de varias líneas) cuenta con cualquier línea de código cambiada en el fichero, como antes; uno que es una sentencia suelta no liga nombres y no cuenta
- Una línea que solo tiene un comentario o está en blanco no cambia nada; dentro de un template literal de JS o de un string de triple comilla de Python sí, y esas líneas siguen en su sentencia aunque empiecen en el margen, igual que una llave sola en su línea
- Llamar es nombre( , nombre.miembro( o nombre?.( ; pasar el nombre como valor no cuenta, como dice la respuesta 2a
- Salto de import estrechado (gate user-decision, «lo recomendado», opción A): cuenta solo un nombre importado cuya definición alcanza una escritura dentro de su módulo, también a través de lo que esa definición llama en el mismo módulo; el hit cita la escritura alcanzada. Medido sobre los commits de E1.110: auto() de scripts/ospec.js llama a selectRun, que solo lee, y no debe derivar
- Usar un nombre importado es llamarlo o pasarlo como valor (run = runProcess en auto-host-codex.js, que después llama a run): sustituye a la decisión de contar solo las llamadas, que perdía esa escritura real; una línea de import no usa nada
- Cada nombre importado guarda el nombre que toma del módulo, o null cuando liga el módulo entero (const store = require, import * as ns, import por defecto, ...rest); ns.nombre cuenta como nombre, y usar el módulo entero o un nombre que el módulo no define cuenta todas sus escrituras
- Medido con la regla de main y la final: los cuatro commits de E1.110 del historial bajan de 23, 29, 18 y 19 hits a uno, la escritura de la salida estándar de runProcess; en las 88 entregas del banco con commits las dos derivan en las mismas 15 (12 de cli-local y 3 de todo-spa)
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-09T21:23:26.543Z)
- ev-2: check-run for checks-pass (2026-12-09T21:25:39.030Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-09T21:25:39.030Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-09T21:27:16.756Z)
- ev-5: check-run for checks-pass (2026-12-09T21:29:14.013Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-09T21:29:14.013Z)
- ev-7: check-run for checks-pass (2026-12-09T21:47:13.057Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-09T21:47:13.057Z)
- ev-9: migration-test for migration-compat-and-test (2026-12-09T21:47:31.369Z)
- ev-10: living-doc-current for living-doc (2026-12-09T21:47:40.971Z)
<!-- ospec:evidence:end -->
