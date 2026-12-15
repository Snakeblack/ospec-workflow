# scan-redaction-shapes

## Intent and acceptance

limitar la exención de lectura a placeholders y valores de letras

Acceptance: Con la censura de salida activa y fuera de un fichero sensible por nombre, Read o Grep de un valor sin tapar bajo un nombre de contraseña o de secreto no pregunta solo si es un placeholder o solo de letras; con ':' y dígitos, un '-' inicial, espacios o letras con separadores y dígitos vuelve a preguntar, igual en JS y en Go, con casos en el corpus compartido; spec, handbook, changelog y roadmap dicen lo mismo

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T09:39:59.411Z):

> Haz un seguimiento del cambio cerrado scan-redaction-parity (E1.138) como un cambio IDD de tipo bug con id scan-redaction-shapes, y márcalo como tal con ospec record completes --change scan-redaction-shapes --of scan-redaction-parity. Resuelve el hallazgo WARNING que dejó su revisión de confianza aprobada (léelo en idd/archive/2026-12-15-scan-redaction-parity/state.yaml): la exención de lectura de E1.138 exime cualquier valor bajo un nombre de contraseña o de secreto que la censura deja sin tapar, pero openspec/specs/agent-shield-security/spec.md:40 solo exime las formas documentadas (un placeholder o una contraseña solo de letras) y dice que cualquier otra credencial genérica sin tapar debe preguntar. Decisión del usuario (2026-12-15, «lo recomendado»): limitar la exención a esas formas documentadas, de modo que un valor con forma de secreto que la censura deja sin tapar (con ':' y dígitos, con un '-' inicial, con espacios, o letras con separadores y dígitos) vuelva a preguntar como antes de E1.138. Paridad entre JS (scripts/hooks) y Go (internal/hooks); casos en el corpus compartido internal/testdata/secret-guards/cases.json para un valor con nombre de contraseña con ':' y dígitos en un fichero de código y para uno con nombre de secreto; los casos existentes y las aserciones de E1.138 conservan su resultado. Ajusta la spec, handbook/proteccion/guardrails.md, la línea del changelog de scan-redaction-parity (con ospec record changelog si hace falta) y la fila y la sección de E1.138 del roadmap para que digan lo mismo que el código. No escribas en ningún fichero un ejemplo literal con forma de secreto: scripts/repo-secret-scan.test.js lo rechaza; forma esos ejemplos por partes en ejecución (en cases.json, que no lo admite, elige valores que no disparen el escaneo o comprueba que el test lo permite). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. La entrega la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-093421, 2026-12-15T09:40:17.545Z:

> ¿Qué cuenta como «solo de letras»: letras (Unicode, como la ñ) unidas por un '-', '_' o '.' interior y sin dígitos, de modo que el caso de cases.json 'secret name with letters and dashes in code' (jwt_secret con letras y guiones) siga sin preguntar, mientras que un ':' entre letras, un espacio, un separador inicial o final o cualquier dígito pregunten; o solo [A-Za-z] sin separadores, con lo que ese caso pasaría a preguntar? → Letras Unicode (\p{L}, como la ñ) unidas por un '-', '_' o '.' interior, sin dígitos: el caso jwt_secret con letras y guiones sigue sin preguntar; un ':', un espacio, un separador inicial o final o cualquier dígito preguntan, en JS y en Go.
> ¿«Placeholder» es todo lo que la censura trata como placeholder descriptivo (isPlaceholder(value, true): referencias, plantillas, rutas, números, CONSTANTES, valores que contienen password/secret/token, como la aserción superSecretAdmin123 de E1.138), o solo las palabras de placeholder (changeme, example...), con lo que esa aserción de E1.138 pasaría a preguntar? → Todo lo que la censura trata como placeholder descriptivo (isPlaceholder(value, true)), que es lo que la censura usa y lo que la spec lista; la aserción superSecretAdmin123 de E1.138 conserva su resultado.
> Un valor corto (6 o 7 caracteres) con letras y dígitos y sin separadores, que la censura deja por corto, ¿vuelve a preguntar (no es una forma documentada) o sigue eximido? → Vuelve a preguntar: un valor corto con dígitos no es una forma documentada, y antes de E1.138 preguntaba.
> El caso existente de cases.json 'password with a colon and no opaque run in code' (db_password con letras, ':' y un tramo con dígitos en src/db.py, covered:true) es justo la forma que la decisión manda preguntar: ¿pasa a covered:false y cuenta como el caso pedido de contraseña con ':' y dígitos (excepción a «los casos existentes conservan su resultado»), añadiendo además un caso nuevo de nombre de secreto con ':' y dígitos y covered:false? → Sí: ese caso pasa a covered:false y es el caso pedido de contraseña con ':' y dígitos; se añade un caso nuevo con nombre de secreto, ':' y dígitos en un fichero de código y covered:false; el resto de casos y las aserciones de E1.138 conservan su resultado.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`, `handbook/proteccion/guardrails.md`, `internal/hooks/pretooluse.go`, `internal/hooks/pretooluse_test.go`, `internal/hooks/secretguards_corpus_test.go`, `internal/hooks/secretredact.go`, `internal/hooks/secretscan.go`, `internal/testdata/secret-guards/cases.json`, `openspec/specs/agent-shield-security/spec.md`, `scripts/hooks/lib/secret-guards.corpus.test.js`, `scripts/hooks/lib/secret-redact.js`, `scripts/hooks/lib/secret-scan.js`, `scripts/hooks/pre-tool-use.js`, `scripts/hooks/pre-tool-use.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La exención de lectura solo da por cubierto el valor sin tapar de un nombre de contraseña o de secreto cuando la censura lo trata como placeholder descriptivo (isPlaceholder con descriptive) o son letras Unicode unidas por un '-', '_' o '.' interior; credentialValue, junto a credentialClass, saca el valor de la asignación en JS y en Go
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T09:46:09.297Z)
- ev-2: check-run for checks-pass (2026-12-15T09:51:38.086Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-15T09:51:38.086Z)
- ev-4: frozen-review for trust-review (2026-12-15T09:57:13.813Z, relayed)
- ev-5: frozen-review for trust-review (2026-12-15T09:59:15.964Z, relayed)
- ev-6: check-run for checks-pass (2026-12-15T10:01:11.213Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-15T10:01:11.213Z)
- ev-8: living-doc-current for living-doc (2026-12-15T10:01:33.949Z)
<!-- ospec:evidence:end -->
