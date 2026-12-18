# gate-dialog-follow-ups

## Intent and acceptance

El mod ospec-workflow-mod no usa el respaldo node <root>/scripts/ospec.js cuando la carpeta del plugin lleva un carácter que cmd.exe vuelve a leer al reenviar %* o un carácter de control

Acceptance: Con claude plugin test: una raíz con & o % no lanza node ni en la lectura de la banda (sin banda) ni al grabar la respuesta del diálogo (aviso left for the chat: ospec did not run); una raíz normal, con espacios o letras con tilde, sigue lanzando node <root>/scripts/ospec.js; la sección 10 de docs/target-capabilities.md y el comentario de runOspec lo anotan

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T07:49:25.145Z):

> Haz como un cambio IDD con id `gate-dialog-follow-ups` (kind bug) el seguimiento que deja el cambio cerrado `gate-dialog-provenance` (E1.82) en idd/archive/2026-12-18-gate-dialog-provenance/change.md sobre la carpeta del plugin en los argumentos del respaldo por node, y regístralo como su seguimiento con `ospec record completes --of gate-dialog-provenance`, porque E1.82 sigue bajo [Unreleased] y van en la misma PR. El defecto: cuando el ospec del PATH no se puede ejecutar, runOspec de mods/claude/ospec-workflow-mod/hooks/register.ts lanza `node <root>/scripts/ospec.js` con la carpeta del plugin como argumento; si el node del PATH es un fichero por lotes (.cmd o .bat, un shim de un gestor de versiones), cmd.exe vuelve a leer %* y una carpeta con & | < > ^ % " o ! rompe la llamada o ejecuta otra orden. Pasa en las lecturas de la banda desde E1.81 y, desde E1.82, al grabar la respuesta del diálogo. El arreglo que eligió el usuario: el mod no usa ese respaldo cuando la carpeta lleva un carácter que cmd.exe vuelve a leer al reenviar %* (o un carácter de control), en todas las plataformas porque el mod ya no mira la plataforma; sin respaldo pasa lo mismo que cuando ospec no corre: sin banda, y el gate queda para el chat con su aviso. Cúbrelo con claude plugin test (una carpeta con & o % no lanza node, ni para la banda ni para grabar; una normal, también con espacios o letras con tilde, sigue lanzándolo) y anótalo en la sección 10 de docs/target-capabilities.md y en el comentario de runOspec. El otro seguimiento, verificar en vivo en Windows que el stdin de $.process.run llega a node por ospec.cmd, no se puede probar aquí: déjalo anotado como sin verificar, como ya está, sin construir nada. El código vive en mods/claude/ospec-workflow-mod/, nunca en la carpeta de mods de la sesión. Para las pruebas usa cada vez una carpeta nueva de mktemp -d y no borres carpetas con rm -rf, que el guard lo para.

Answer 1 — open-facts, delegated, run auto-20261218-074512, 2026-12-18T07:50:51.580Z:

> Además de & | < > ^ % " y !, ¿cierran el respaldo los paréntesis ( y ), que cmd.exe vuelve a leer cuando un shim reenvía %* dentro de un bloque IF ( ... )? Con ellos, una raíz como C:\Users\Ana (Trabajo)\... se queda sin banda; sin ellos, un shim con bloque puede romper la llamada. → Sí: los paréntesis ( y ) también cierran el respaldo. Un shim que reenvía %* dentro de un bloque IF ( ... ) los vuelve a leer, y una llamada rota o desviada cuesta más que quedarse sin banda en una raíz con paréntesis, que es rara (la caché de plugins cuelga de la carpeta del usuario); espacios y tildes siguen pasando.
> ¿Qué cuenta como carácter de control que cierra el respaldo: (a) todo \p{Cc} (C0, DEL y C1, también el tab y el salto de línea, que ninguna ruta necesita y que cortan la línea de cmd.exe), (b) la clase UNSHOWN de register.ts, que exime el tab y el salto de línea y añade los de formato, o (c) solo C0 y DEL? → (a) Todo \p{Cc}: C0, DEL y C1, también el tab y el salto de línea. Ninguna ruta los necesita y un salto de línea corta la línea que lee cmd.exe; los de formato no los vuelve a leer cmd.exe, así que no cierran el respaldo.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/target-capabilities.md`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `openspec/specs/install/spec.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El filtro va en runOspec, en cada ejecución del respaldo, y no en plugin.register: claude plugin test no lanza plugin.register y la raíz sigue guardada para un ospec del PATH que vuelva a correr
- Una raíz rechazada relanza el error del ospec del PATH, el mismo camino que sin raíz: sin banda y, al grabar, el aviso left for the chat: ospec did not run, sin motivo nuevo
- El párrafo Band de REQ-install-048 en openspec/specs/install/spec.md gana la excepción, como el seguimiento de E1.81 dejó la spec al día
- Los tests de grabar dejan que el ospec del PATH lea y agote el tope solo en record (campo slowOnPath del mundo de prueba), para que la grabación caiga en el respaldo; con las lecturas también caídas el diálogo nunca se abre y no probaría nada de la grabación
- Sigue sin verificar en vivo, sin construir nada: que el stdin de $.process.run llegue a node por ospec.cmd en Windows y el respaldo con un shim por lotes de node
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-18T07:54:00.334Z)
- ev-2: check-run for checks-pass (2026-12-18T07:56:15.401Z)
- ev-3: living-doc-current for living-doc (2026-12-18T07:57:15.152Z)
<!-- ospec:evidence:end -->
