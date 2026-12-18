# gate-dialog-provenance

## Intent and acceptance

El mod ospec-workflow-mod abre en un diálogo de Claude Code el gate que queda abierto y registra la respuesta del usuario con la fuente nueva user-dialog, que el CLI acepta solo desde la llamada del mod

Acceptance: Con el mod cargado en una sesión interactiva, la respuesta del usuario en el diálogo resuelve el gate con la fuente user-dialog sin terminar el turno y la valla de turnos no la rebaja; una respuesta escrita por el modelo, una resuelta por inactividad (afkTimeoutMs) o un diálogo cancelado no la dan; ospec record gate --source user-dialog lanzado por el agente se rechaza; sin el mod, en una sesión -p o en otros hosts el gate sigue en texto

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-18T00:46:23.614Z):

> Haz el ítem E1.82 `gate-dialog-provenance` de docs/roadmaps/harness-evolution.md (su sección «### E1.82») como un cambio IDD con id `gate-dialog-provenance`. El diálogo va en el mod `ospec-workflow-mod` (mods/claude/ospec-workflow-mod/, donde hooks/register.ts ya pinta la banda de E1.81), y el CLI acepta la fuente nueva `user-dialog` solo desde la capa de hooks y mods, nunca desde un `ospec record gate` que lanza el agente: cómo lo distingue lo decide el cambio, contrastado con lo que el agente puede falsificar en Claude Code (variables de entorno y argumentos de Bash, ficheros del repositorio, el $.state del mod). Lo que E1.80 y E1.81 probaron en vivo de la API de mods está en la sección 10 de docs/target-capabilities.md y en sus fichas. El código del mod vive en ese directorio del repositorio, nunca en la carpeta de mods de la sesión: usa la skill plugin-authoring y sus tipos solo como referencia de la API (Claude Code 2.1.346 instalado; el CI fija 2.1.337, así que lo que uses tiene que existir en las dos). Sus tests van con `claude plugin test` y el e2e de scripts/configure/e2e.test.js. Comprueba en vivo lo que se pueda sin interfaz (claude plugin test, claude -p --plugin-dir) y deja anotado en la sección 10 lo que solo se ve en una sesión interactiva. Para las pruebas usa cada vez una carpeta nueva de mktemp -d y no borres carpetas con rm -rf, que el guard lo para.

Answer 1 — open-facts, delegated, run auto-20261218-003511, 2026-12-18T00:46:49.834Z:

> ¿Cómo distingue el CLI una respuesta user-dialog del mod de una que lanza el agente? Desde Bash el agente falsifica variables de entorno, argumentos y ficheros del repositorio, y el $.state del mod lo lee cualquier plugin, así que ninguna opción es infalsificable. (a) Una marca OSPEC_GATE_DIALOG que el mod pone solo en el env de su propio $.process.run (nunca con $.env.set, que llega a Bash), como OSPEC_AUTO_RUN: mínima, pero el agente puede anteponerla a su orden. (b) La marca de (a) más una regla del guard PreToolUse que deniega al agente y a sus subagentes una orden que pase --source user-dialog o asigne la marca: frena el uso directo y el accidental también sin el mod, no una indirección (un script escrito antes, base64). (c) La marca de (a) más esa misma denegación en el tool.call del mod: solo protege con el mod cargado. (d) Un recibo de un solo uso en .ospec/: el agente lo escribe igual desde Bash. En todas, la spec y approvals.md dicen el límite, como ADR 0013. → (b): la marca OSPEC_GATE_DIALOG solo en el env de la propia llamada $.process.run del mod, nunca con $.env.set, más una regla del guard PreToolUse que deniega al agente y a sus subagentes una orden que pase --source user-dialog o asigne la marca; la spec y approvals.md dicen que una indirección sigue pudiendo falsificarla, como en ADR 0013
> ¿Qué registra user-dialog y cómo cuenta? (a) Solo record gate --resolve, en cualquier gate, como respuesta del usuario allí donde hoy cuenta user, sin que la valla de turnos la rebaje y sin campos nuevos: un CLI anterior lee el estado, porque un gate resuelto solo pide respuesta y fuente; la intención ambigua y las retracciones siguen en texto. (b) También la intención ambigua y las retracciones: un CLI anterior rechazaría una retracción con esa fuente (idd-contract.js:438). (c) Lo de (a) más un campo con la sesión de Claude o el diálogo usado: más rastro y otro campo que validar. → (a): solo record gate --resolve, en cualquier gate, contando como respuesta del usuario donde cuenta user, sin que la valla de turnos la rebaje y sin campos nuevos; la intención ambigua y las retracciones siguen en texto
> ¿Qué diálogo abre el mod y qué queda escrito? (a) Tras la llamada Bash que deja un gate abierto, y antes de devolver su resultado al modelo, un $.ui.ask por cada pregunta del CLI (pending_decision.questions, o su question y su reason), con la recomendación registrada como opción, otra para contestar en el chat y texto libre en Other; queda una línea «pregunta → respuesta» por pregunta, como la delegada; los textos propios del diálogo en inglés como la banda y las preguntas tal como se registraron. (b) Capturar el resultado de AskUserQuestion: sus preguntas las redacta el modelo, el mod no puede casarlas con las del gate con certeza y admite 4 como mucho. (c) Las dos. → (a): un $.ui.ask por pregunta del CLI tras la llamada Bash que deja el gate abierto y antes de devolver su resultado, con la recomendación como opción, otra para contestar en el chat y texto libre en Other; una línea «pregunta → respuesta» por pregunta; textos propios en inglés y preguntas tal como se registraron
> ¿Qué pasa cuando algo falla? (a) --source user-dialog sin la marca se rechaza con un código nuevo dialog-refused que dice que solo el diálogo del mod la registra y remite a user o user-unverified. (b) Esc en cualquier pregunta, la opción de contestar en el chat, una sesión sin interfaz (-p, donde $.ui.ask se rechaza) o un fallo al grabar (gate-conflict, ospec que no corre, tope de tiempo): no se graba nada, el gate sigue para el texto y, salvo en -p, un aviso dice por qué. (c) Si el gate cambió o se resolvió mientras el diálogo estaba abierto, solo se graba si sigue abierto con las mismas preguntas. → (a), (b) y (c) juntas: dialog-refused para la fuente sin la marca; sin grabar nada y con el gate para el texto (y un aviso salvo en -p) ante Esc, la opción de contestar en el chat, -p o un fallo al grabar; y grabar solo si el gate sigue abierto con las mismas preguntas
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/plugin-installation.es.md`, `docs/plugin-installation.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `handbook/empezar/instalacion.md`, `handbook/idd/flujo-idd.md`, `internal/rules/rules.json`, `internal/rules/rules_test.go`, `mods/claude/ospec-workflow-mod/.claude-plugin/plugin.json`, `mods/claude/ospec-workflow-mod/hooks/register.ts`, `mods/claude/ospec-workflow-mod/tests/register.test.ts`, `mods/claude/ospec-workflow-mod/types/index.d.ts`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/hooks/parity-contract.test.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.js`, `scripts/ospec.test.js`, `skills/idd/references/approvals.md`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El CLI acepta --source user-dialog solo en record gate --resolve y con OSPEC_GATE_DIALOG=1 en el entorno de la llamada; sin la marca la rechaza con dialog-refused, cuyo remedio es terminar el turno y registrar con --source user o user-unverified. record intent y record retract la rechazan con dialog-refused aunque esté la marca. La valla de turnos solo rebaja source user, así que deja user-dialog tal cual, y no hay campos nuevos.
- Una regla DENY del guard al final de DENY_RULES, en scripts/hooks/pre-tool-use.js y en internal/rules/rules.json para el binario de Go (20 reglas), deniega pasar --source user-dialog (con = o espacio, con o sin comillas) y asignar OSPEC_GATE_DIALOG (NAME=, export, declare, typeset, local, readonly, read, set de fish, setenv, setx, printf -v, ${NAME:=}, la unidad env: de PowerShell y SetEnvironmentVariable), sin distinguir mayúsculas; leer la marca pasa. Lee la línea como REQ-hooks-036: un --source 'user-dialog' entre comillas entre órdenes listadas no lo lee y lo para el CLI sin la marca; las indirecciones quedan fuera, como dice ADR 0013 (REQ-hooks-038).
- El mod pregunta tras una llamada Bash que ejecuta ospec, no fue denegada y deja un gate recién abierto (el mismo diff de lecturas que da los avisos, sin la base), solo si la sesión tiene superficie: $.session.surfaces() no vacío o, si no responde, isInteractive de session.start. Con superficie el hook espera la lectura; sin ella no pregunta ni espera. Cada gate se toma una vez (taken) aunque dos llamadas compartan la lectura, y solo se pregunta el gate que da pending_decision de ospec next y nunca ambiguous-intent.
- Un $.ui.ask por pregunta: open-facts, user-decision y contract-removal una por ítem de questions; los demás gates una, con su reason y, en base-moved, las líneas del movimiento bajo la pregunta. Texto: 'ospec · <cambio> · <gate>', la pregunta del gate y el ítem; cabecera 'ospec i/n' o 'ospec'. Opciones: en open-facts y user-decision la recomendación o Yes y No sin ella; en los gates de aprobación solo Yes, porque resolverlos aprueba aunque la respuesta diga que no y una recomendación podría ser una negativa; en todos 'Answer in the chat', y texto libre en Other.
- El hook tool.call de AskUserQuestion del propio mod anota si el resultado del $.ui.ask del mod trae afkTimeoutMs o followUp true; sin oír la llamada no se graba (falla cerrado). Antes de grabar se relee ospec next y se exige el mismo gate, pregunta, reason y questions. Se graba con --source user-dialog y OSPEC_GATE_DIALOG=1 solo en el env de esa llamada $.process.run, con el ospec del PATH o node <raíz>/scripts/ospec.js como la banda.
- Al grabar, el resultado vuelve como { ...result, context } con las líneas pregunta → respuesta y que ospec next da el siguiente paso (probado en vivo con Haiku que el modelo lo lee) y la banda se relee. Si no se graba (Esc, Answer in the chat, respuesta vacía o no del usuario, otra que Yes en un gate de aprobación, gate cambiado, registro rechazado o fallido) el resultado vuelve como lo dio la herramienta y hay un aviso 'ospec: gate <gate> on <change> left for the chat: <por qué>'. Un gate con un carácter de control (salvo tabulador y salto de línea) o una marca bidi o de anchura cero en sus textos no abre el diálogo.
- La respuesta del diálogo nombra con --shown lo que mostró (gate, pregunta, razón y preguntas como las da next) y el CLI la compara con el gate abierto dentro de la misma escritura bloqueada: si difiere o falta, gate-changed y no graba; así un cambio entre la última lectura del mod y el registro no amplía lo que aprueba un Yes
- En Windows, o cuando $.session.info() no dice la plataforma, el mod graba por node con scripts/ospec.js del plugin cargado y nunca por el ospec.cmd del PATH, porque cmd.exe volvería a leer las comillas, & y % del texto libre; sin el plugin el gate queda para el chat
- El diálogo no se abre si un texto lleva un carácter de control (salvo tab y salto de línea), de formato, un surrogate suelto, un separador de línea o párrafo o un code point ignorable por defecto, por clases Unicode y no por una lista a mano
- La documentación dice que user-dialog es una declaración: el CLI la rechaza sin la marca y el guard deniega las formas directas, pero un script u otro rodeo puede falsificar ambas, el mismo límite que ADR 0013
- En el gate abandon, el diálogo muestra el cambio sustituto (superseded by <id>) y --shown lo incluye, así que un ospec abandon que cambia o quita el sustituto entre el diálogo y el registro se rechaza con gate-changed
- El diálogo graba con record gate --stdin: la respuesta y lo que mostró van como JSON {answer, shown} por la entrada estándar y los argumentos solo llevan ids, así que ningún fichero por lotes del camino (ospec.cmd en Windows, un shim de node) relee su texto; sustituye a --shown y a grabar por node en Windows, y el mod ya no mira la plataforma
<!-- ospec:decisions:end -->

- Tras tres revisiones de confianza: la grabación final va con `record gate --stdin`, que sustituye a `--shown` y a grabar por node solo en Windows (las decisiones de arriba lo cuentan en orden). La tercera revisión se cerró con una corrección validada sin regresión.
- Seguimientos que deja: Windows sin verificar en vivo (que el stdin de `$.process.run` llegue a node a través de `ospec.cmd` o de un shim por lotes de node; si falla, el gate queda para el chat) y la carpeta del plugin en los argumentos del respaldo por node (`node <root>/scripts/ospec.js`), que un shim por lotes de node releería si la ruta lleva `&` o `%`, también en las lecturas de la banda desde E1.81.
- Sin verificar porque solo se ve en una sesión interactiva (sección 10 de `docs/target-capabilities.md`): el diálogo pintado, que el hook del mod oiga su propio `$.ui.ask`, Esc y `afkTimeoutMs` reales, y Desktop y VS Code.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-18T01:34:41.796Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-18T01:34:41.796Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-18T01:34:41.796Z)
- ev-4: frozen-review for trust-review (2026-12-18T02:13:53.960Z, relayed)
- ev-5: check-run for checks-pass (2026-12-18T02:21:51.788Z)
- ev-6: contract-spec-and-test for contract-spec-and-test (2026-12-18T02:21:51.788Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-18T02:21:51.788Z)
- ev-8: frozen-review for trust-review (2026-12-18T02:39:57.253Z, relayed)
- ev-9: check-run for checks-pass (2026-12-18T02:43:12.689Z)
- ev-10: contract-spec-and-test for contract-spec-and-test (2026-12-18T02:43:12.689Z)
- ev-11: adr-impact-declaration for adr-impact-declaration (2026-12-18T02:43:12.689Z)
- ev-12: frozen-review for trust-review (2026-12-18T03:06:50.841Z, relayed)
- ev-13: check-run for checks-pass (2026-12-18T03:11:48.642Z)
- ev-14: contract-spec-and-test for contract-spec-and-test (2026-12-18T03:11:48.642Z)
- ev-15: adr-impact-declaration for adr-impact-declaration (2026-12-18T03:11:48.642Z)
- ev-16: check-run for checks-pass (2026-12-18T03:13:57.287Z)
- ev-17: contract-spec-and-test for contract-spec-and-test (2026-12-18T03:13:57.287Z)
- ev-18: adr-impact-declaration for adr-impact-declaration (2026-12-18T03:13:57.287Z)
- ev-19: frozen-review for trust-review (2026-12-18T03:20:16.077Z, relayed)
- ev-20: living-doc-current for living-doc (2026-12-18T03:20:48.008Z)
<!-- ospec:evidence:end -->
