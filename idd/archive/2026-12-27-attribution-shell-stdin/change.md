# attribution-shell-stdin

## Intent and acceptance

comprobar la atribución por stdin en grupos, sh -c y <>

Acceptance: En ambos PreToolUse se deniega el mensaje prohibido del grupo (cat msg.txt; echo) por tubería, de grupos receptores, de sh -c con tubería o < y de <> y 0<> directos o por cat. Casos compartidos con mensajes limpios, prohibidos e ilegibles, sin lanzar las órdenes. Conservar la precedencia de entradas propias, los otros descriptores y las órdenes ajenas. Actualizar §6a.1 y la cola.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T02:58:42.492Z):

> Resuelve Avisos del roadmap como bug attribution-shell-stdin, primera tarea de diez. Reproduce los casos de grupos alimentados por tubería, sh -c alimentado por tubería y redirección <> de la revisión del 29 de octubre en el control de atribución de Node y Go. El sondeo sintético de la sesión principal confirmó en Node que sh -c y <> dejan pasar un mensaje prohibido. Verifica los grupos antes de cambiar nada y cubre positivas y negativas con mensajes de prueba y paridad, sin ejecutar commits reales. No adelantes E1.96. Si la sonda de stdin del worker falla, la sesión principal de este run ejecuta ospec check en el host según AGENTS.md. Antes de programar comprueba en el código actual la necesidad, vigencia y valor de cada parte y documenta la evidencia. No implementes lo que ya está resuelto o carezca de justificación. Actualiza la cola de docs/roadmaps/harness-evolution.md y cierra con IDD. Respeta las 400 líneas de revisión sin omitir pruebas. Usa TMPDIR=/tmp y CLI del repositorio para el conductor. El conductor hace el commit, la sesión principal gestiona entrega, PR y release. No modifiques versiones, plugin instalado, marketplace ni configuración local. No publiques.

Answer 1 — user-decision, user, 2026-12-27T03:27:47.788Z:

> Autorizo solo esta validación de solo lectura de attribution-shell-stdin mediante Codex con OpenAI, incluidos la solicitud pendiente, los cinco hallazgos congelados y su contexto de código y pruebas.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/harness-runtime.md`, `docs/roadmaps/harness-evolution.md`, `internal/hooks/attribution_test.go`, `internal/hooks/pretooluse.go`, `internal/hooks/shellfileaccess.go`, `internal/testdata/attribution-stdin/cases.json`, `openspec/specs/hooks/spec.md`, `scripts/hooks/lib/shell-file-access.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En c038427d, con JSON sintético a ambos PreToolUse y dos ficheros temporales, (cat f; echo) | git commit -F - dejó pasar ambos mensajes porque solo se mira echo. También se perdió la tubería en cat f | { true; git commit -F -; }. Con una sola orden en llaves ya se distingue el mensaje prohibido. Con (cat f) o (git commit -F -) se deniegan incluso los limpios por tratar el cierre como parte de una palabra no literal. El grupo emisor en llaves ya se deniega como ilegible.
- Misma sonda en ambos puertos: cat f | sh -c y sh -c con < f pierden la entrada al analizar el guion. Con -F - y <> o 0<> se pierde el fichero al sustituir < por >. cat <> f deniega incluso el limpio por falta de entrada. El control cat f | git commit -F - ya distingue ambos ficheros y 3<> no alimenta stdin. Seguir las fuentes literales en el directorio de origen y conservar las denegaciones ante fuentes desconocidas.
- Prior decision (memory): attribution-stdin-feeders: la fuente de un stdin se resuelve en cadena -> idd/archive/2026-11-07-attribution-stdin-feeders/change.md: current
- Separar los paréntesis sin comillas solo al tokenizar para atribución. Así se conserva la literalidad de los operandos sin reinterpretar expansiones ni cambiar los demás lectores. Un grupo emisor entre paréntesis reúne las salidas de sus órdenes. El grupo emisor en llaves conserva su denegación anterior.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-27T03:05:12.969Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-27T03:07:53.743Z)
- ev-3: check-run for checks-pass (2026-12-27T03:10:35.980Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-27T03:10:35.980Z)
- ev-5: check-run for checks-pass (2026-12-27T03:24:24.746Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-27T03:24:24.746Z)
- ev-7: frozen-review for trust-review (2026-12-27T03:30:27.136Z, relayed)
- ev-8: living-doc-current for living-doc (2026-12-27T03:30:37.928Z)
<!-- ospec:evidence:end -->
