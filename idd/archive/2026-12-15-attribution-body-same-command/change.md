# attribution-body-same-command

## Intent and acceptance

explicar en el guard cómo pasar un cuerpo que genera otra orden

Acceptance: el motivo con que el guard de atribución deniega un cuerpo que no puede leer dice cómo seguir cuando otra orden lo genera, igual en el hook JS y en el Go, con tests y la fixture de paridad

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T11:55:32.768Z):

> Haz el ítem E1.119 `attribution-body-same-command` de docs/roadmaps/harness-evolution.md (su sección «### E1.119», issue #576) como un cambio IDD con id `attribution-body-same-command`, cumpliendo su Alcance y su «Hecho cuando». Dentro del cambio, antes del último `ospec check`: pon su fila de la tabla «Estado y orden» de docs/roadmaps/harness-evolution.md en `done` con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. Fija la línea del changelog con `ospec record changelog --change <id> --line "<frase>"`, en el estilo de las entradas de CHANGELOG.md: una frase que dice qué cambia para quien usa ospec, con el ítem del roadmap entre paréntesis. Resuelve en el mismo cambio lo que nazca de él: no dejes fuera como pendiente un caso relacionado con el arreglo. Haz el cambio más pequeño que cumpla el «Hecho cuando». No escribas en ningún fichero un ejemplo literal con forma de secreto: scripts/repo-secret-scan.test.js lo rechaza; forma esos ejemplos por partes en ejecución. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-112213, 2026-12-15T11:56:07.632Z:

> ¿El guard acepta además un fichero de -F/--body-file que un segmento anterior de la misma línea escribe con `>` desde echo, printf o un heredoc, cuyo texto ya comprueba, o solo cambia el motivo y todo fichero ilegible se sigue denegando? → No: solo cambia el motivo, y todo fichero de -F/--body-file que el guard no puede leer se sigue denegando (ADR 0008). Reconocer escritores con `>` obligaría a seguir redirecciones en JS y en Go sin dar nada que -F - o --body-file - con un heredoc no den ya; el «Hecho cuando» deja la comprobación como opcional.
> Si el fichero ya existe de una ejecución anterior y otra orden de la misma línea lo reescribe (`gen > pr.md && gh pr create --body-file pr.md`), ¿se mantiene que el guard lea el contenido previo, con el hook commit-msg y el CI de respaldo, o pasa a denegarse? → Se mantiene: el guard lee el fichero tal como está antes de ejecutar la orden, y el cuerpo que otra orden de la misma línea genera lo revisan el hook commit-msg y el CI (que mira commits, título y cuerpo de la PR), como ya dice la spec de hooks; la spec lo nombra de forma explícita. Denegarlo bloquearía órdenes que hoy pasan.
> ¿Qué frase añade el motivo (p. ej. «si otra orden genera el cuerpo, ejecútala antes en su propia llamada y pasa después el fichero por su ruta literal») y va solo en el de fichero ilegible o también en el de stdin (`gen | gh pr create --body-file -`)? → Los dos motivos, el de fichero ilegible y el de stdin, conservan la propuesta actual (-m o --body, o -F - / --body-file - con un heredoc) y terminan con la misma frase: «Si otra orden genera el texto, haz que lo escriba en un fichero en una llamada anterior y pasa después ese fichero por su ruta literal (-F <fichero> o --body-file <fichero>).» Igual en el hook JS, en el Go y en la fixture de paridad.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `internal/hooks/attribution_test.go`, `internal/hooks/pretooluse.go`, `internal/testdata/parity/pre-tool-use-attribution-unreadable-deny.json`, `openspec/specs/hooks/spec.md`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`, `skills/branch-pr/SKILL.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El hook Go escribe la decisión de PreToolUse con SetEscapeHTML(false), como ya hace PostToolUse, porque el motivo nuevo lleva <fichero> y json.Marshal lo escaparía a \u003c, rompiendo la paridad byte a byte con JSON.stringify del hook JS
- La frase de cómo seguir es una constante compartida por los dos motivos (fichero ilegible y stdin de otro programa) en cada hook, en vez de repetirla
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-15T12:04:39.193Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-15T12:04:39.193Z)
- ev-3: frozen-review for trust-review (2026-12-15T12:06:45.826Z, relayed)
- ev-4: living-doc-current for living-doc (2026-12-15T12:06:55.663Z)
<!-- ospec:evidence:end -->
