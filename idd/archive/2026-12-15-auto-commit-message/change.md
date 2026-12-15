# auto-commit-message

## Intent and acceptance

registrar el mensaje de commit que usa ospec auto al confirmar

Acceptance: Con un host simulado, el commit de ospec auto lleva el mensaje registrado con ospec record commit-message; uno con atribución o sin formato Conventional Commits se rechaza al registrarlo; sin mensaje registrado, el commit sigue siendo <tipo>: <resumen>.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T15:24:11.998Z):

> Haz el ítem E1.140 auto-commit-message de docs/roadmaps/harness-evolution.md (su sección «### E1.140») como un cambio IDD con id auto-commit-message, cumpliendo su Alcance y su «Hecho cuando». Un mensaje con asunto <tipo>(<ámbito>): <resumen> y un cuerpo en español que dice el porqué y, en viñetas, qué cambia, citando el ítem del roadmap, debe pasar la validación. Las reglas de atribución son las de rules/no-model-attribution.instructions.md, con el mismo findAttribution que usa el hook commit-msg, sin reglas nuevas.

Answer 1 — open-facts, delegated, run auto-20261215-152226, 2026-12-15T15:24:32.078Z:

> ¿Qué formato exige la orden al asunto (qué tipos admite, si el ámbito y el ! son opcionales, si tiene longitud máxima, una sola línea) y al cuerpo (obligatorio u opcional, de varias líneas, cómo se normaliza)? → Asunto de una sola línea con la forma <tipo>(<ámbito>)!: <resumen>: el tipo, uno de build, chore, ci, docs, feat, fix, perf, refactor, revert, style o test (los de la convención de Conventional Commits que usa commitlint); el ámbito entre paréntesis y el ! opcionales; un espacio tras los dos puntos y un resumen no vacío; sin longitud máxima. Se recortan sus espacios de los extremos. El cuerpo es opcional y de varias líneas: sus saltos CRLF pasan a LF, se quitan las líneas en blanco del principio y del final, y un cuerpo solo de espacios cuenta como ausente.
> ¿El tipo del asunto tiene que coincidir con el kind del cambio (bug→fix, feature→feat, refactor→refactor, docs→docs) o vale cualquier tipo admitido, como test(hooks) en un bug? → No tiene que coincidir: vale cualquier tipo admitido. El kind decide la sección del changelog y el tipo dice qué es el commit; en las entregas del 2026-12-15 un bug se confirmó como test(hooks).
> ¿Dónde vive el mensaje (un campo opcional de state.yaml que pasa al archivo con close) y cuándo se registra: solo con el cambio abierto, antes de close, sustituyendo el último al anterior, con --clear para quitarlo? → Un campo opcional commit_message de state.yaml, con subject y, si lo hay, body, que pasa al archivo con close como el resto del estado. Se registra con ospec record commit-message --change <id> --subject <asunto> [--body <cuerpo>] mientras el cambio está abierto, antes de close, como record changelog: el último sustituye al anterior, el mismo no cambia nada, --clear lo quita, y un cambio cerrado o con el intent ambiguo se rechaza como en todo record. No abre ningún gate.
> Fuera de ospec auto, ¿devuelve close el mensaje registrado (un campo commit_message en el resultado JSON y una línea en el texto) para el commit que hace la sesión? → Sí: cuando hay mensaje registrado, close devuelve commit_message (subject y body) en el resultado y el texto lo muestra en una línea commit: <asunto>; sin mensaje, close no devuelve nada nuevo.
> ¿Con qué códigos se rechaza un mensaje inválido (asunto vacío, de varias líneas o sin formato Conventional Commits; atribución en asunto o cuerpo, con la línea encontrada) y qué hace el conductor si el mensaje del estado archivado falla? → commit-subject-required para un asunto vacío o solo de espacios; commit-subject-invalid para uno de varias líneas o sin la forma Conventional Commits, con la forma esperada en el remedio; commit-message-attribution cuando findAttribution encuentra una línea en el asunto o en el cuerpo, citándola. Nada se escribe al rechazar. El contrato del estado solo comprueba la forma del campo (asunto de una línea, cuerpo de texto); el conductor usa el mensaje tal como quedó registrado, y los hooks de git del usuario siguen siendo la última barrera: un commit rechazado falla como commit-failed, como hoy.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/idd/entrega.md`, `handbook/idd/flujo-idd.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-conductor.test.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/ospec.close.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La validación del asunto y de la atribución vive en recordCommitMessage de idd-record.js, que importa findAttribution de scripts/hooks/commit-msg-hook.js; el contrato del estado solo comprueba la forma del campo, para no atar validateState al hook.
- El conductor pasa asunto y cuerpo a git commit como dos -m, así que git los separa con una línea en blanco y los hooks del usuario siguen siendo la última barrera.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-15T15:30:32.787Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-15T15:30:32.787Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T15:30:32.787Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-15T15:30:41.125Z)
- ev-5: living-doc-current for living-doc (2026-12-15T15:30:49.137Z)
<!-- ospec:evidence:end -->
