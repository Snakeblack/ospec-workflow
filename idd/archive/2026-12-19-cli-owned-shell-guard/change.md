# cli-owned-shell-guard

## Intent and acceptance

Ampliar el guard de ficheros del CLI en PreToolUse para denegar escrituras, movimientos y borrados desde órdenes de shell en Node y Go

Acceptance: rm -r idd/archive/x, echo > .ospec/turns y mv .ospec/review-receipts/a b se deniegan con el motivo del CLI; cat idd/archive/x/change.md pasa; y el corpus compartido da las mismas decisiones en Node y en Go

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-19T07:32:23.093Z):

> continua (E1.160 cli-owned-shell-guard: el guard de Bash reconoce las órdenes que escriben, mueven o borran idd/<id>/state.yaml, idd/archive/**, .ospec/review-receipts/** y .ospec/turns — redirecciones, rm, mv, cp, sed -i, tee y sus equivalentes en PowerShell — y las deniega en Node y en Go; leerlas sigue libre)

Answer 1 — open-facts, user, 2026-12-19T07:37:33.660Z:

> En cp, copy y Copy-Item, ¿debe contar solo el destino como escritura (permitiendo copiar un fichero del CLI hacia fuera) o bloquear tanto origen como destino? → Solo destino: copiar desde una ruta del CLI hacia fuera es una lectura y no modifica estado; copiar hacia una ruta del CLI sí se deniega (incluyendo -t/--target-directory y -Destination)
> ¿Qué conjunto de órdenes de mutación debe cubrir el guard además de redirecciones, rm, mv, cp, sed -i y tee? → Conjunto estándar POSIX + cmd + PowerShell: añade rmdir/rd, unlink, del/erase, ren/rename, move, copy, touch, truncate, ln, dd of=, install, git rm/mv, find -delete y los cmdlets/alias de PowerShell (Remove-Item/ri, Move-Item/mi, Copy-Item/ci, Rename-Item/rni, Set-Content/sc, Add-Content/ac, Out-File, Clear-Content/clc, New-Item/ni, Tee-Object)
> ¿Debe denegarse también borrar o mover un directorio ancestro que contiene rutas del CLI (como rm -r idd, rm -r .ospec, mv idd/archive o mv idd/<cambio>)? → Denegar borrados y movimientos de directorios ancestro: rm/rmdir/mv/Remove-Item/Move-Item/Rename-Item sobre idd, idd/<cambio>, idd/archive, .ospec o .ospec/review-receipts destruye o desplaza state.yaml, el archivo o los recibos
> ¿Debe inspeccionar también shells anidados (sh -c, bash -lc, pwsh -c, cmd /c), sustituciones $(...) y rutas relativas tras cd/Push-Location reutilizando el walker de shell-file-access (profundidad 2)? → Sí, reutilizar el walker con cd y profundidad 2: cierra evasiones triviales como bash -c o cd idd/archive && rm -r x y mantiene paridad con el escáner de secretos

Answer 2 — user-decision, user, 2026-12-19T08:19:08.018Z:

> ¿Qué hallazgos de trust-review quieres corregir ahora en cli-owned-shell-guard y si anotamos el seguimiento de model: pro en Antigravity? → Corregir los 8 hallazgos (4 CRITICAL + 4 WARNING) y anotar seguimiento: cierra todos los bypasses encontrados en el mismo pase acotado con idd-worker (Gemini Neon XHigh) y deja anotado quitar model: pro de los revisores en Antigravity; el usuario añade que en modo inferido por defecto el modelo principal decide modelo y effort según múltiples factores alineados con la filosofía del harness y el subagente debe ejecutar exactamente lo indicado en Antigravity, Claude y el resto de targets
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `docs/target-capabilities.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_test.go`, `internal/hooks/shellfileaccess.go`, `internal/testdata/cli-owned-shell/cases.json`, `openspec/specs/hooks/spec.md`, `scripts/hooks/lib/shell-file-access.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Prior decision (memory): attribution-guard-gaps: shellTokens compartido por los guards de secretos y atribución -> idd/archive/2026-11-07-attribution-guard-gaps/change.md: current
- Prior decision (memory): attribution-guard-gaps: el guard es un reconocedor literal acotado -> idd/archive/2026-11-07-attribution-guard-gaps/change.md: current
- Normalización léxica de rutas con barra / independiente de plataforma en resolveShellPath para que rutas Windows y .. tras cd/Push-Location den la misma decisión en Linux y Windows, en Node y Go
- Exclusión de herramientas patch del reconocedor de shell en writesCliOwnedFile para evitar falsos positivos sobre diffs de documentación que citan redirecciones, ya cubiertas por cabeceras de parche
- Parser de opciones compartido (parseCommandArgs) y glob lineal por segmento sin backtracking (globMatchesSegment) espejados entre shell-file-access.js y shellfileaccess.go
- Tras dos generaciones de trust-review y corrección acotada: escáner compartido de clusters cortos en wrappers (env -iS/-iC/-iu, sudo -nu/-nD) y destinos -t con exención de letra de unidad Windows (-tC:/...), flags combinados/mayúsculas POSIX antes de -c (-euo, -O, -oc), switches concatenados y pegados de cmd.exe (cmd /d/c, del/f/q), git --work-tree, install -Z de coreutils 8.22+ y token.end/unquoted parens para subshells tras cd
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-19T07:59:56.287Z)
- ev-2: check-run for checks-pass (2026-12-19T08:05:10.996Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-19T08:05:10.996Z)
- ev-4: frozen-review for trust-review (2026-12-19T08:49:26.706Z, relayed)
- ev-5: check-run for checks-pass (2026-12-19T08:51:57.173Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-19T08:51:57.173Z)
- ev-7: living-doc-current for living-doc (2026-12-19T08:52:06.509Z)
<!-- ospec:evidence:end -->
