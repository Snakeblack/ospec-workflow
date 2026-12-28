# bun-read-commands

## Intent and acceptance

Preferir Bun 1.5.0 en cuatro consultas del CLI de desarrollo en Linux x64

Acceptance: Reducir la mediana con selección incluida y salidas idénticas. Node antes de ejecutar fuera del caso compatible. Sin reintentos, configuración ajena ni instalaciones.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T01:05:23.520Z):

> Preferir Bun en el CLI de desarrollo bin/ospec para consultas compatibles medidas en Linux x64 (status, next, team y auto status). Bun 1.5.0 instalado en PATH, Node 26. Respaldo a Node ANTES de ejecutar si falta Bun, versión/plataforma no compatibles o comandos fuera de selección. Nunca reejecutar tras error, preservar argumentos, CWD, stdout, stderr y código, sin auto-instalar paquetes, ni cargar configuraciones o preloads de Bun en repo ajeno. No alterar rutas de escritura ni lanzador verificado autocontenido del plugin.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `CONTRIBUTING.md`, `bin/ospec`, `scripts/bun-read-commands.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- En 8792b941, 12 pares alternados por consulta con selector provisional de plataforma y versión dieron salidas y códigos iguales. Medianas en ms de Node a Bun para status, next, team y auto status respectivamente 60,1 a 42,0, 93,0 a 68,7, 62,3 a 43,0 y 61,9 a 42,1.
- Una unidad con prueba real y negativas con dobles, documentación y medición final de extremo a extremo con límites. Máximo 400 líneas incluidas pruebas y change.md. Usar TMPDIR=/var/tmp y bin/ospec del repo, preservar exclusiones Git globales. Pruebas aisladas, sin tocar plugin instalado, hooks activos, versiones ni publicaciones.
- Limitar la selección a prefijos literales y comprobar uname y el éxito de bun --version antes del único exec. Bun arranca en / sin configuración, entorno de proyecto, BUN_OPTIONS ni instalación automática y restaura el directorio antes de invocar main. Así se evitan también los diagnósticos de tsconfig.json o package.json ajenos.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-28T01:14:09.739Z)
- ev-2: adr-impact-declaration for adr-impact-declaration (2026-12-28T01:14:09.739Z)
- ev-3: living-doc-current for living-doc (2026-12-28T01:14:27.524Z)
<!-- ospec:evidence:end -->
