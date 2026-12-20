# idd-external-block

## Intent and acceptance

Corregir la selección y el bloqueo de roles del plugin IDD de Codex

Acceptance: En el marketplace de Codex, la sesión principal decide y comunica modelo y esfuerzo por tarea para el explorador, el worker y todos los revisores. El lanzador recibe ambos valores explícitos, respeta perfiles guardados como suelo y el tope xhigh, y evita arrancar sin elección. Distingue impedimento previo, error y plazo de ejecución. Si un rol bloqueado impide continuar, la sesión deja constancia explícita en IDD con motivo y condición de reanudación, Stop no urge mientras espera y se conservan evidencias, límites y revisión obligatoria.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-20T07:51:21.640Z):

> no entiendo, tu entiendes como funciona ospec-workflow? por que no te comportas como lo hacia claude? debemos resolver esas fricciones para que funciones bien
> correcto, ponte con ello
> primer fallo, el perfil por defecto y si no fijase debe ser inferido por el modelo principal, por defecto el modelo principal, por multiples factorea decide el modelo y el effort del subagente, tanto workers como reviewers
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/codex/README.md`, `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `openspec/specs/idd/spec.md`, `scripts/configure/codex-marketplace.test.js`, `scripts/configure/codex-plugin-agent.js`, `scripts/configure/codex-plugin-runtime.js`, `scripts/configure/codex-plugin-runtime.test.js`, `skills/idd/references/delegation.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El lanzador transmite la elección explícita por argumentos y conserva la tarea íntegra por stdin. Los bloqueos externos se comunican mediante el protocolo IDD existente sin inventar evidencia ni crear un segundo estado de revisión.
- Como los nombres de modelo son libres y no hay un catálogo ordenado, la sesión justifica una subida de modelo e indica --upgrade-from con el suelo activo si elige otro. El lanzador coteja ese suelo y valida la escala de esfuerzo en cada invocación.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-20T07:56:30.028Z)
- ev-2: check-run for checks-pass (2026-12-20T08:02:12.804Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-20T08:02:12.804Z)
- ev-4: living-doc-current for living-doc (2026-12-20T08:02:26.166Z)
<!-- ospec:evidence:end -->
