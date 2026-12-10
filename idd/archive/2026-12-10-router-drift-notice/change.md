# router-drift-notice

## Intent and acceptance

Un router global que ospec publicó y cuyo registro se perdió deja de quedar congelado y en silencio: se reconoce como versión anterior y se refresca, un fichero editado de verdad se avisa al abrir sesión, y ospec doctor deja de afirmar quién lo escribió

Acceptance: Con la carpeta de datos del plugin vacía, un router publicado por una versión anterior se refresca al abrir sesión; uno editado a mano queda intacto y la sesión muestra un aviso con la orden que lo reemplaza; ospec doctor no afirma quién escribió el fichero

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-10T17:45:41.809Z):

> continua (siguiente ítem del roadmap: E1.132 router-drift-notice)

Answer 1 — open-facts, user, 2026-12-10T17:51:05.931Z:

> todas las recomendadas: 1A lista de hashes de los routers publicados en el paquete con test de trinquete; 2A un aviso por router publicado (hash guardado en router.json), solo en startup y callado por DISABLE_ROUTER_NOTICE=true; 3A el router de equipo no calla el aviso de un router de usuario modified
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `README.es.md`, `README.md`, `docs/roadmaps/harness-evolution.md`, `openspec/specs/hooks/spec.md`, `openspec/specs/idd/spec.md`, `openspec/specs/install/spec.md`, `scripts/lib/claude-router.js`, `scripts/lib/claude-router.test.js`, `scripts/lib/ospec-doctor.js`, `scripts/lib/ospec-doctor.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Los routers publicados se reconocen por un mapa sha256 -> primera versión que lo publicó, dentro de scripts/lib/claude-router.js. Hoy lleva dos, calculados construyendo el router de cada tag con buildTargetFiles de scripts/lib/context-baseline.js (texto normalizado a LF, trim y salto final, como readSource): 3b4aec4c8644f576a5b736427e2dd9212e19aa7ae3be50e715a8a05e974fb7e4 de v2.170.0 a v2.182.x y 5387f9a2c0380b1689d008045411f00eeb5eda9c91eed0746422cef18ff67a60 de v2.183.0 a v2.199.3
- Un test de trinquete construye el router de Claude desde las fuentes con buildTargetFiles y falla si su hash no está en el mapa, así cada cambio del router añade su hash en la misma PR
- Un fichero cuyo hash está en el mapa se clasifica outdated aunque no haya registro en router.json, y el arranque lo refresca; install, off y remove lo tratan como lo que escribió ospec
- Un modified de verdad produce al arrancar (source startup) un aviso como systemMessage con la orden ospec router install --force; se avisa una vez por router publicado guardando en router.json el hash del router de la fuente con el que avisó; DISABLE_ROUTER_NOTICE=true lo calla y un router de equipo no
- ospec doctor describe un modified sin afirmar quién lo escribió: difiere del router instalado y de todos los que publicó ospec, por eso no se refresca
- Un router de usuario modified no avisa con el no de ospec router off registrado: off promete sin router y sin aviso hasta ospec router install
- ospec router status y doctor distinguen el origen del outdated: written_version es lo que registra router.json y published_version, la primera versión que publicó el texto, solo cuando el fichero se reconoce por el mapa y no por el registro; el refresco compara con published_version cuando existe
- El aviso de arranque y ospec doctor dicen que el fichero difiere de todos los routers publicados hasta la versión del plugin instalado: un plugin más antiguo no conoce los routers posteriores, así que no afirma nada falso tras un downgrade
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-10T17:55:25.451Z)
- ev-2: check-run for checks-pass (2026-12-10T17:58:13.367Z)
- ev-3: check-run for checks-pass (2026-12-10T18:01:22.477Z)
- ev-4: living-doc-current for living-doc (2026-12-10T18:01:26.345Z)
<!-- ospec:evidence:end -->
