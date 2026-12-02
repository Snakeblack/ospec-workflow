# auto-permission-follow-ups

## Intent and acceptance

Cierra los seguimientos del tramo 1 de E1.111 y de E1.116: el bloqueo de permiso enseña todo lo que se aprueba, el binario Go no abre la petición a través de un enlace y la redacción de gh en REQ-hooks-036 y guardrails.md es exacta

Acceptance: describeCall muestra los campos de cada entrada de commands y cualquier command o commands que no sea una orden, y una orden con solo description sale sin corchetes; en POSIX el binario Go abre permission-requests.jsonl con O_NOFOLLOW, así que un enlace a un FIFO puesto entre la comprobación y la apertura no se abre; REQ-hooks-036 y guardrails.md dicen que ninguna acción de gh listada escribe un fichero que nombre la línea y que merge --delete-branch puede cambiar a la rama base con ficheros del remoto

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-02T20:28:00.118Z):

> continua

Answer 1 — base-moved, user, 2026-12-02T20:48:11.329Z:

> si
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/proteccion/guardrails.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_auto_linux_test.go`, `internal/hooks/pretooluse_auto_test.go`, `internal/hooks/pretooluse_nofollow_other.go`, `internal/hooks/pretooluse_nofollow_unix.go`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `scripts/lib/auto-permission.js`, `scripts/lib/auto-permission.test.js`, `scripts/lib/k1-scope-guard.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- O_NOFOLLOW en Go solo donde el sistema lo define (etiqueta de compilación unix); en Windows no cambia nada, porque el fichero ya se comprueba tras abrirlo (el mismo fichero y un solo nombre).
- describeCall enseña todo lo que la clave liga salvo las órdenes que ya lista: los campos de cada entrada de commands (commands[0].cwd), una entrada que no es una orden y un command o commands que no lo son. Solo oculta description y explanation de primer nivel, que la clave deja fuera; dentro de una entrada de commands la clave los liga y se enseñan.
- La decisión 11 del cambio archivado guard-quoted-arguments, que aún nombra auto, no se reescribe: el CLI no escribe en un cambio archivado, su state.yaml no se toca a mano y la decisión 18 ya la corrige.
<!-- ospec:decisions:end -->

- La prueba de Go (`pretooluse_auto_linux_test.go`, solo Linux) pone un enlace entre la comprobación y la apertura y mira con inotify que el destino no se abre; vale para un FIFO o para cualquier otro fichero. `pretooluse_auto_test.go` no cambia.
- La misma imprecisión que el aviso señalaba en gh estaba en la lista de otras órdenes de REQ-hooks-036: `git pull` y `git switch` también escriben ficheros, aunque no en una ruta que nombre la línea. Las dos frases dicen ahora «en una ruta que nombre la línea».
- REQ-hooks-035 dice que en POSIX la petición nunca se abre a través de un enlace, con su escenario, y REQ-idd-031 dice que el bloqueo enseña todo lo que liga la clave.
- `scripts/lib/auto-permission.test.js` entra en la lista K2 de `k1-scope-guard.test.js`, junto a `auto-permission.js`.
- El cambio se abrió con guard-quoted-arguments aún sin commitear. Con la base movida a su commit (6550ab8c), se retiraron `persistent-data` y `security-boundary`, que se habían derivado de sus ficheros.

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-02T20:30:26.776Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-02T20:34:26.648Z)
- ev-3: check-run for checks-pass (2026-12-02T20:49:57.153Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-02T20:49:57.153Z)
- ev-5: check-run for checks-pass (2026-12-02T20:52:09.646Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-02T20:52:09.646Z)
- ev-7: check-run for checks-pass (2026-12-02T20:54:02.813Z)
- ev-8: adr-impact-declaration for adr-impact-declaration (2026-12-02T20:54:02.813Z)
- ev-9: living-doc-current for living-doc (2026-12-02T20:54:02.913Z)
<!-- ospec:evidence:end -->
