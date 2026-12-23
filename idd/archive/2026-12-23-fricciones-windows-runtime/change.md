# fricciones-windows-runtime

## Intent and acceptance

Corregir fricciones restantes de Windows en la resolucion de Claude en WSL, el cierre del arbol de procesos, el manejo de CRLF, snapshotTree y la ocultacion de ventanas de procesos hijjos

Acceptance: Un test reproduce y queda en verde para: resolveClaudeBin detecta claude.exe interop de WSL y no lo usa, headless-session mata el arbol de procesos en Windows, las lineas CRLF se normalizan donde se parsean, snapshotTree no falla si un gitignore ignora idd, y los spawns de scripts y Go ocultan la ventana en Windows sin cambiar Linux/macOS

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-23T13:46:33.016Z):

> continuamos resolviendo lo que nos arrojo la auditoria
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `internal/hooks/gitstate.go`, `internal/hooks/hidewindow_other.go`, `internal/hooks/hidewindow_windows.go`, `internal/hooks/iddnudge.go`, `internal/installer/client.go`, `internal/installer/hidewindow_other.go`, `internal/installer/hidewindow_windows.go`, `scripts/check.js`, `scripts/configure/install-codex.js`, `scripts/lib/auto-conductor.js`, `scripts/lib/auto-host-antigravity.js`, `scripts/lib/auto-host-cursor.js`, `scripts/lib/auto-host-cursor.test.js`, `scripts/lib/auto-host-opencode.js`, `scripts/lib/auto-hosts.js`, `scripts/lib/auto-run.js`, `scripts/lib/claude-bin.js`, `scripts/lib/claude-bin.test.js`, `scripts/lib/engram-detect.js`, `scripts/lib/headless-session.js`, `scripts/lib/headless-session.test.js`, `scripts/lib/idd-workspace.js`, `scripts/lib/idd-workspace.test.js`, `scripts/lib/k1-scope-guard.test.js`, `scripts/lib/model-vocabulary.js`, `scripts/lib/ospec-doctor-hosts.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/verify-lineage.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En Windows se oculta toda ventana de consola en los spawns de Node (windowsHide) y de Go (HideWindow en archivos con build tag Windows); en POSIX no cambia nada
- signalProcessTree usa taskkill /T /F solo en Windows al forzar SIGKILL; en POSIX y para SIGTERM solo senala al hijo
- resolveBinFromPath prueba .exe tambien en Linux para detectar el claude.exe interop de WSL; resolveClaudeBin lo descarta y sigue buscando un binario nativo
- snapshotTree agrega todo el arbol y luego quita del indice temporal los cambios de idd/ y los recibos, sin pathspec de exclusion que falle si idd esta ignorado
- Las lineas se separan con CRLF normalizado en los parsers de auto-conductor, auto-hosts, auto-run e install-codex
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-23T13:49:46.230Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-23T14:16:05.427Z)
- ev-3: migration-test for migration-compat-and-test (2026-12-23T14:16:40.478Z)
- ev-4: frozen-review for trust-review (2026-12-23T14:26:12.792Z, relayed)
- ev-5: check-run for checks-pass (2026-12-23T14:49:21.874Z)
- ev-6: adr-impact-declaration for adr-impact-declaration (2026-12-23T14:49:21.874Z)
- ev-7: migration-test for migration-compat-and-test (2026-12-23T14:49:34.968Z)
- ev-8: repro-run-pair for repro-test (2026-12-23T14:49:36.479Z)
- ev-9: living-doc-current for living-doc (2026-12-23T14:49:57.269Z)
<!-- ospec:evidence:end -->
