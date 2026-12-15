# config-unreadable

## Intent and acceptance

responder config-invalid cuando idd/config.yaml no se puede leer

Acceptance: con idd/config.yaml ilegible (un directorio en su lugar, o sin permiso de lectura) cada orden que escribe el estado de un cambio responde ok:false con config-invalid y salida 1, sin escribir nada, como con un fichero inválido; los casos están junto a los de scripts/ospec.config-before-write.test.js y pasan también en Windows

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-15T07:55:50.767Z):

> Haz un seguimiento del cambio cerrado `config-before-write` (E1.137) como un cambio IDD de tipo bug con id `config-unreadable`, y márcalo como tal con `ospec record completes --change config-unreadable --of config-before-write`. Hoy un idd/config.yaml que no se puede leer (sin permiso de lectura, o un directorio en su lugar) hace que las órdenes que escriben rompan con el error del sistema; deben responder config-invalid como con un fichero inválido, sin escribir nada, con sus casos junto a los de scripts/ospec.config-before-write.test.js y que pasen también en Windows (el directorio en lugar del fichero sirve en todos los sistemas). Escribe el resumen del intent en español, en minúscula, en infinitivo y en menos de 70 caracteres: será el asunto del commit. La entrega (push, PR, versión y release) la hace la sesión principal: no la hagas.

Answer 1 — open-facts, delegated, run auto-20261215-075205, 2026-12-15T07:56:38.812Z:

> ¿Qué errores de lectura de idd/config.yaml pasan a config-invalid: todos menos ENOENT (EACCES, EPERM, EISDIR, ENOTDIR, ELOOP y también transitorios como EMFILE), o solo una lista con nombre (EACCES, EPERM, EISDIR, ENOTDIR)? → Todos los errores de lectura menos ENOENT pasan a config-invalid: así no hace falta una lista por sistema (un directorio da EISDIR en Linux y puede dar EPERM en Windows), y el código del sistema va en el mensaje, así un caso raro como EMFILE sigue siendo diagnosticable; un fichero ausente sigue siendo la configuración vacía.
> ¿Qué mensaje y qué how lleva ese config-invalid: un texto estable con el código, como 'idd/config.yaml cannot be read (EISDIR)' y un how propio que pida hacerlo legible, el texto del sistema (cambia por plataforma y lleva la ruta absoluta), o el how actual de config-invalid que pide corregir claves? → Un mensaje estable con el código y sin ruta absoluta, 'idd/config.yaml cannot be read (<código>)', con un how propio: 'make idd/config.yaml a readable file, or remove it for the empty configuration, then run the command again'; el how de config-invalid que pide corregir claves no aplica aquí.
> ¿Qué hace el close que reanuda un cambio ya cerrado con idd/config.yaml ilegible: se salta la configuración como con un fichero inválido (REQ-idd-025; readText/readTeam también convierten el error), responde config-invalid, o sigue rompiendo como hoy? → Se lo salta como con un fichero inválido, como ya promete REQ-idd-025 ('an unreadable configuration refuses the first close and is skipped after it'): la lectura de idd/config.yaml en readTeam convierte el error en el mismo config-invalid. Efecto colateral aceptado: ospec next y ospec team, que ya se saltan o responden un config-invalid, dejan de romper con un fichero ilegible.
> ¿Cómo se prueban: el directorio como tercera forma de invalidConfigs, ejecutada por los 23 casos existentes (unas 23 ejecuciones más del CLI, también en Windows), o una tabla aparte con algunas órdenes representativas? ¿Y la prueba del orden de las negativas y la excepción del close reanudado ganan también la forma directorio? → El directorio como tercera forma de invalidConfigs, así cada uno de los 23 casos lo prueba en todas las órdenes que escriben, también en Windows; la prueba del orden de las negativas y la del close reanudado ganan también la forma directorio. El coste de unas 23 ejecuciones más del CLI es aceptable por cubrir cada orden.
> ¿Se añade además un caso sin permiso de lectura (chmod 000), saltado en win32 y cuando se ejecuta como root, o se prueba solo el directorio en lugar del fichero? → Sí, un único caso sin permiso de lectura (chmod 000) sobre una orden, record intent, que compruebe config-invalid con EACCES y que no se escribe nada, saltado en win32 y cuando se ejecuta como root; el directorio cubre ya todas las órdenes en todos los sistemas.
> ¿Se nombra 'un fichero que no se puede leer' en REQ-idd-013 de openspec/specs/idd/spec.md y en handbook/idd/estado.md, o la documentación queda como está? → Sí: nombrar 'un fichero que no se puede leer' entre lo que da config-invalid en REQ-idd-013 de openspec/specs/idd/spec.md, con su escenario, y en handbook/idd/estado.md; el contrato público lo exige y la obligación contract-spec-and-test lo pide.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `handbook/idd/estado.md`, `openspec/specs/idd/spec.md`, `scripts/lib/idd-config.js`, `scripts/lib/idd-workspace.js`, `scripts/ospec.config-before-write.test.js`, `scripts/ospec.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Un idd/config.yaml que existe y no se puede leer (cualquier error menos ENOENT) es un IddConfigError con el mensaje 'idd/config.yaml cannot be read (<código>)' y un how propio; IddConfigError gana un how opcional, y una sola función de idd-workspace.js lee el fichero para readProjectConfig, readTeam y la delegación de next
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-15T07:59:52.676Z)
- ev-2: check-run for checks-pass (2026-12-15T08:04:09.425Z)
- ev-3: contract-spec-and-test for contract-spec-and-test (2026-12-15T08:04:09.425Z)
- ev-4: adr-impact-declaration for adr-impact-declaration (2026-12-15T08:04:09.425Z)
- ev-5: migration-test for migration-compat-and-test (2026-12-15T08:04:34.008Z)
- ev-6: living-doc-current for living-doc (2026-12-15T08:05:02.804Z)
<!-- ospec:evidence:end -->
