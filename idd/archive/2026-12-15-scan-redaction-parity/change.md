# scan-redaction-parity

## Intent and acceptance

dejar de preguntar al leer con Read o Grep una credencial genérica

Acceptance: Con la censura de salida activa, leer con Read o Grep un fichero cuyo único hallazgo es una credencial genérica no pregunta, y uno con una clave de formato conocido (clave privada, token que la censura no tapa) sigue preguntando donde hoy lo hace, con tests en JS y Go

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T08:46:16.774Z):

> Haz el ítem E1.138 scan-redaction-parity de docs/roadmaps/harness-evolution.md (su sección «### E1.138») como un cambio IDD con id scan-redaction-parity, cumpliendo su Alcance y su «Hecho cuando», con paridad entre scripts/hooks (JS) e internal/hooks (Go). Dentro del cambio, antes del último ospec check: pon su fila de la tabla «Estado y orden» en done con lo que hizo y actualiza la documentación que afecte (handbook/, openspec/specs/, skills/).

Answer 1 — open-facts, delegated, run auto-20261215-084032, 2026-12-15T08:46:38.565Z:

> Mecanismo: ¿(a) la censura tapa toda credencial genérica que marca el escaneo, también placeholders como changeme y contraseñas solo de letras, o (b) la exención de lectura deja de contar las credenciales genéricas que la censura deja sin tapar y solo mira la clave privada y los tokens de formato conocido? → (b): la exención deja de contar las credenciales genéricas que la censura deja sin tapar y sigue negándose con una clave privada o un token de formato conocido que quede tras censurar. La censura sigue siendo quien decide qué ve el modelo (los placeholders siguen sin censurarse, como pide la spec), la salida no cambia en ningún host y el escáner del pre-commit queda igual. Coste: el modelo lee sin pregunta lo que la censura ya consideraba no secreto, como una contraseña corta o solo de letras en código.
> Shell: ¿una orden de shell de solo lectura recibe la misma exención, o sigue preguntando como hoy porque su salida puede salir de la máquina? → El shell sigue fuera de la exención y pregunta como hoy: su salida puede salir de la máquina en vez de llegar al modelo, y el «Hecho cuando» no lo pide.
> Fichero sensible por nombre (.env*, credentials, secrets.json): si le queda una credencial genérica sin tapar, ¿sigue preguntando como hoy, o se exime también? → Sigue preguntando como hoy: en un fichero sensible por nombre, una credencial genérica que la censura deja sin tapar cuenta contra la exención, porque ahí el valor es más probable que sea real. La regla nueva solo exime los ficheros que no son sensibles por nombre (código, documentación).
> Herramientas: ¿la regla nueva vale para todas las herramientas de lectura que hoy tienen la exención (read, grep, glob, ls, list, viewfile, notebookread) o solo para Read y Grep? → Vale para todas las herramientas de lectura que hoy tienen la exención: la regla vive en una sola función, y otros hosts llaman a su Read viewfile o notebookread; limitarla a Read y Grep añadiría una rama y quitaría la exención a esos hosts.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/proteccion/guardrails.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_test.go`, `internal/hooks/secretguards_corpus_test.go`, `internal/hooks/secretredact.go`, `internal/hooks/secretscan.go`, `internal/testdata/secret-guards/cases.json`, `openspec/specs/agent-shield-security/spec.md`, `scripts/hooks/lib/secret-guards.corpus.test.js`, `scripts/hooks/lib/secret-redact.js`, `scripts/hooks/lib/secret-scan.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Los fixtures con forma de secreto de los tests se arman por partes en ejecución, como pre-tool-use.test.js:976-979 y pretooluse_test.go:1258-1261: scripts/repo-secret-scan.test.js rechaza un literal en cualquier fichero del repositorio.
- isCoveredByRedaction recibe aparte si el fichero es sensible por nombre, sacado de su ruta aunque la censura vaya en modo normal (un fichero que no nombra una clave de ruta, como el glob de Grep): solo entonces cuenta una credencial genérica sin tapar; las opciones de censura siguen siendo las que usará PostToolUse.
- El corpus compartido de los guards (internal/testdata/secret-guards/cases.json) gana una sección read con la exención de lectura de cada caso, que comprueban igual JS y Go.
- Fuera de un fichero sensible por nombre, la exención solo deja de contar una credencial genérica sin tapar cuando su nombre es de contraseña o de secreto (clase human de keyWordClass, vía credentialClass en secret-scan.js y secretscan.go): la censura la dejó por no tener forma de secreto. Un key con prefijo desconocido y valor opaco (azure_openai_key) sigue contando, porque la censura lo deja para no ocultar identificadores (hallazgo CRITICAL F-7d4fda0e83ef5ee3 de la review de confianza).
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T08:53:21.590Z)
- ev-2: check-run for checks-pass (2026-12-15T09:00:02.044Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T09:00:02.044Z)
- ev-4: frozen-review for trust-review (2026-12-15T09:15:58.922Z, relayed)
- ev-5: frozen-review for trust-review (2026-12-15T09:19:37.544Z, subagent-stop)
- ev-6: check-run for checks-pass (2026-12-15T09:21:57.393Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-15T09:21:57.393Z)
- ev-8: living-doc-current for living-doc (2026-12-15T09:22:02.286Z)
<!-- ospec:evidence:end -->
