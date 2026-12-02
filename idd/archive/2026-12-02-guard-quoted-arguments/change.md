# guard-quoted-arguments

## Intent and acceptance

Las reglas deny y ask del guard no casan con el texto que una orden solo lleva como argumento (E1.116, #573)

Acceptance: agy -p con un prompt que cita un push forzado, echo "git reset --hard" y OSPEC=<ruta>/bin/ospec; $OSPEC record intent --request "… rm -rf …" no casan con ninguna regla; el push forzado y bash -c con esa misma orden siguen bloqueados; el hook de Node y el de Go deciden igual con un corpus compartido

## Request and answers

<!-- ospec:log:start -->
Request (2026-11-30T21:20:07.353Z):

> continua

Answer 1 — open-facts, user, 2026-11-30T21:34:42.757Z:

> todos los recomendados

Answer 2 — retract persistent-data, user, 2026-11-30T22:38:30.757Z:

> A y si, no hay datos persistentes
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/proteccion/guardrails.md`, `internal/hooks/pretooluse.go`, `internal/hooks/textarguments.go`, `internal/hooks/textarguments_test.go`, `internal/rules/rules.go`, `internal/rules/rules.json`, `internal/testdata/auto-permission/cases.json`, `internal/testdata/text-arguments/cases.json`, `openspec/specs/git-collaboration-guard/spec.md`, `openspec/specs/hooks/spec.md`, `scripts/check.js`, `scripts/hooks/lib/text-arguments.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/text-arguments.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Solo una lista cerrada de órdenes lleva texto, y todo lo que el lector no reconoce casa como antes: si a la lista le falta una orden queda un falso positivo, nunca un hueco. Lo contrario, tapar el texto de toda orden salvo las que lo ejecutan, dejaría pasar las que faltaran en esa lista.
- El lector es nuevo (text-arguments.js y textarguments.go) y no reutiliza shellTokens, que quita las comillas sin guardar dónde estaban, sigue leyendo tras lo que no entiende y acepta el delimitador de un heredoc con un retorno de carro al final: para leer ficheros vale, para decidir qué no se mira, no.
- El texto se sustituye por un guion bajo en la línea y las reglas siguen siendo las mismas expresiones sobre esa línea, así que lo que no es texto casa exactamente igual que antes.
- La palabra de una regla deny termina en un separador, pero no en una comilla suelta ni en un acento grave, para no bloquear una cita en Markdown ni un mensaje que acaba en ella; el guion de sh -c se lee aparte, sin sus comillas.
- printf solo cuenta si su primer argumento no es una opción (-v guarda el texto en una variable) y git grep solo sin su opción de paginador, que se ejecuta.
- También es una lista cerrada lo que rodea al texto: las expansiones, los nombres de variable y las demás órdenes de la línea. Con una lista de las peligrosas (alias, trap…) siempre faltaba alguna: export, hash, eval y coproc ejecutaban un texto oculto.
- Solo se asignan variables de una o dos letras mayúsculas u OSPEC, que es como la sesión nombra a ospec; ninguna shell ni programa lee esos nombres, y PATH o GIT_EDITOR dejan la línea entera.
- Una herramienta con terminal en el nombre (VS Code) lee la línea entera: la terminal es interactiva, expande ! y puede usar cualquier shell. Ningún host de ospec auto la usa.
- grep, rg y git grep solo admiten una lista cerrada de opciones y palabras fijas, porque otra opción puede nombrar un programa que se ejecuta (git grep -O, rg --pre, y --filter cuando grep es ugrep); printf, solo un formato literal con %s y %%, porque zsh ejecuta un subíndice en el argumento de %n.
- Una variable solo da el programa o el directorio de git -C si su asignación se ejecuta seguro: acaba su lista y no va tras && ni ||. Tras ellos solo da el guion de node (cd … && O=…; node $O record …, que pedía la primera revisión), porque sin él node toma la orden de ospec como un fichero y no ejecuta el texto.
- De ospec solo cuentan abandon, auto, close, next, record, review, signals y status: check y run ejecutan comandos, y snapshot y foundation escriben en la ruta que se les indique.
- La lista cerrada de opciones y las palabras fijas se exigen a los git que acompañan, no a cd, ls, cat y los demás, que no tienen ninguna opción que ejecute un programa ni escriba un fichero. El criterio del hallazgo F-e56521d2023d5910 decía todos, pero cd $S/probe tiene que seguir sin decisión por el criterio de F-9ebe3b72f98913a9.
- Lo que cada shell lee a su manera deja la línea entera: una línea unida dentro de una palabra o de un operador, dos o más cifras antes de una redirección, una letra o cifra escapada, y fuera de comillas y comentarios un carácter que no sea ASCII imprimible. Cuesta falsos positivos, por ejemplo con una ruta con tilde sin comillas.
- Las reglas leen cada palabra tras el -c de una shell, en vez de calcular cuál es el guion: lo deciden las opciones de cada shell. shellScript no cambia, porque también lo usan las comprobaciones de secretos y de atribución.
- Solo las herramientas Bash, bash, Shell y run_command se leen sin el texto. Son las de Claude Code, OpenCode, Cursor y agy; para Codex y Copilot se espera Bash, bash o shell, sin comprobar en vivo, y con otro nombre la línea se lee entera.
- Detrás del prompt de un agente solo van órdenes que no ejecutan un fichero ni lo leen como configuración (cat, cd, echo, grep, rg…), y nada antes en segundo plano: el agente puede escribir un fichero con sus herramientas, o su respuesta ir a uno, que ospec, git, gh u otro agente ejecutarían. Así también cubre lo que escribe sin redirección.
- gh solo cuenta con close, comment, create, edit, list, merge, ready, reopen, review, status y view: release download -O puede devolver un fichero que la línea ha subido y pr checkout cambia el árbol. Sus opciones no se cierran: las de esas acciones leen ficheros (--body-file, --notes-file, --template), pero ninguna escribe uno ni ejecuta un programa que nombre la línea.
- ospec auto sale de la lista de órdenes de ospec que llevan texto, en contra de lo que decía la decisión anterior: sus agentes escriben ficheros que una orden posterior de la línea puede ejecutar.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-11-30T21:52:04.423Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-11-30T21:56:34.208Z)
- ev-3: frozen-review for trust-review (2026-12-02T08:30:06.374Z, subagent-stop)
- ev-4: check-run for checks-pass (2026-12-02T08:32:47.833Z)
- ev-5: adr-impact-declaration for adr-impact-declaration (2026-12-02T08:32:47.833Z)
- ev-6: living-doc-current for living-doc (2026-12-02T08:32:48.192Z)
<!-- ospec:evidence:end -->
