# archive-scan-friction

## Intent and acceptance

censurar las formas de secreto de los hallazgos al registrarlos

Acceptance: El state.yaml archivado de un cambio cuyos hallazgos de review citan un ejemplo con forma de secreto pasa el pre-commit sin DISABLE_AGENT_SHIELD, y una línea con un secreto real añadida a ese mismo state.yaml sigue bloqueando el commit.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T11:29:50.341Z):

> Haz el ítem E1.97 `archive-scan-friction` de docs/roadmaps/harness-evolution.md (su sección «### E1.97») como un cambio IDD con id `archive-scan-friction`, cumpliendo su Alcance y su «Hecho cuando». Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» de docs/roadmaps/harness-evolution.md en `done` con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. Fija la línea del changelog con `ospec record changelog --change <id> --line "<frase>"`, en el estilo de las entradas de CHANGELOG.md: una frase que dice qué cambia para quien usa ospec, con el ítem del roadmap entre paréntesis. Resuelve en el mismo cambio lo que nazca de él: no dejes fuera como pendiente un caso relacionado con el arreglo. Haz el cambio más pequeño que cumpla el «Hecho cuando». No escribas en ningún fichero un ejemplo literal con forma de secreto: scripts/repo-secret-scan.test.js lo rechaza; forma esos ejemplos por partes en ejecución. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-112213, 2026-12-15T11:30:17.228Z:

> Mecanismo: ¿el archivo pasa el escáner porque el CLI censura el texto de los revisores al registrarlo (el pre-commit no cambia), o porque el pre-commit exime los state.yaml que escribe el CLI (y entonces qué impide esconder ahí un secreto real)? → El CLI censura el texto de los revisores al registrarlo, después de comprobar el recibo de SubagentStop y antes de normalizar, calcular los ids y el digest; el pre-commit no cambia. Así el archivo pasa el escáner por construcción, una línea con forma de secreto que llega a state.yaml por otra vía (a mano, otro campo) sigue bloqueando, y un secreto real que cite un revisor nunca llega al repositorio. Eximir los ficheros del CLI abriría un hueco que nada cierra.
> Alcance del texto censurado: ¿solo summary y acceptance_criteria de los hallazgos de review record; además regression.evidence y follow_ups de review validate; o además todo texto que el CLI guarda (petición, intent, decisiones, supuestos, respuestas, línea del changelog)? → Todo texto que viene del resultado de un revisor y el CLI guarda: los hallazgos de review record (summary, acceptance_criteria y cualquier otro texto libre del hallazgo) y lo que review validate copia (regression.evidence, follow_ups). Es el texto que el agente no puede reformular. La petición, el intent, las decisiones, los supuestos y la línea del changelog quedan fuera: los escribe el agente o el usuario, que pueden evitar la forma, y el pre-commit los sigue frenando como hoy.
> Qué cuenta como forma de secreto: ¿lo que el pre-commit bloquearía en la línea tal como queda en state.yaml (detectSecret en modo de configuración sobre el JSON serializado), o solo lo que tapa la censura de salida (redactSecrets), que deja sin tapar una credencial genérica bajo un nombre de contraseña? → Lo que el pre-commit bloquearía en la línea tal como queda en state.yaml: detectSecret en modo de configuración sobre el valor serializado en JSON (con las comillas escapadas), porque es lo que ve el commit; redactSecrets solo no basta.
> Forma del reemplazo: ¿se tapa el tramo mínimo con el marcador de la censura sin comillas (un token con su tipo, una credencial genérica con nombre y valor), solo el valor (que vuelve a bloquear bajo un nombre de contraseña) o la cadena entera; y si tras tapar la línea aún bloquearía, se rechaza el resultado, se tapa la cadena entera o se registra con aviso? → El tramo mínimo, con el marcador de la censura sin comillas: un token con su tipo, una credencial genérica con nombre y valor. Si tras eso la línea aún bloquearía, la cadena entera pasa a ser el marcador del tipo detectado. Nunca se rechaza el resultado por esto: se perdería la review.
> Aviso: ¿la censura es silenciosa, o review record y review validate avisan en sus warnings nombrando el hallazgo y el tipo censurado, nunca el valor? → Avisar: review record y review validate añaden a sus warnings un aviso por texto censurado que nombra el hallazgo (su id o su posición) y el tipo, nunca el valor.
> Duplicados: dos hallazgos que solo difieren en el valor censurado quedan iguales y freezeFindings los rechaza como duplicados; ¿se deja ese rechazo, se rechaza antes con un mensaje propio o se desambiguan? → Dejar el rechazo de duplicados que ya existe: es un caso raro y el revisor puede reformular; no añade código.
> SDD: sus hallazgos los escribe el agente de verify en state.yaml y verify-report.md, no el CLI; ¿entran en este cambio o quedan fuera? → Fuera: en SDD el CLI no escribe los hallazgos, los escribe el agente de verify, que puede reformularlos o usar el marcador ospec:allow-secret en sus ficheros.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/revision.md`, `handbook/proteccion/guardrails.md`, `openspec/specs/idd/spec.md`, `scripts/hooks/pre-commit-hook.test.js`, `scripts/lib/idd-review.js`, `scripts/lib/idd-review.test.js`, `scripts/repo-secret-scan.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El CLI censura el texto de los revisores después de comprobar el recibo y antes de normalizar: summary y acceptance_criteria de cada hallazgo, regression.evidence y follow_ups; solo cuando el pre-commit bloquearía su línea de state.yaml (detectSecret en modo de configuración sobre el JSON).
- Tramo mínimo: una credencial genérica pierde nombre y valor, y después pasan la censura de salida en modo de configuración y los tokens del escáner; si la línea aún bloquea o el texto ya no cabe en su límite, el texto entero es el marcador; un texto fuera de límite queda tal cual para que lo rechace el formato.
- La validación bloqueante guarda regression solo con detected y evidence, como la advisory, para que ningún texto del validador quede guardado sin censurar.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T11:39:19.885Z)
- ev-2: check-run for checks-pass (2026-12-15T11:45:16.059Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T11:45:16.059Z)
- ev-4: frozen-review for trust-review (2026-12-15T11:49:00.489Z, relayed)
- ev-5: living-doc-current for living-doc (2026-12-15T11:49:12.384Z)
<!-- ospec:evidence:end -->
