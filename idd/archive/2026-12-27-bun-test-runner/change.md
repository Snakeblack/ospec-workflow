# bun-test-runner

## Intent and acceptance

Acelerar las pruebas locales y de CI con Bun

Acceptance: Bun 1.5.0 ejecuta una selección medida sin perder casos, fallos ni cobertura de Node en local y CI.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-27T22:40:23.232Z):

> Implementa bun-test-runner. Usuario quiere usar Bun para todo lo posible, pruebas incluida CI, para reducir tiempos de ospec auto y fricciones. Haz efectivo el uso local y en GitHub Actions de bun test 1.5.0 con una selección amplia de archivos reales compatibles, prioriza reducción medible, no solo documentación o benchmark. La evaluación E1.205 y las sondas actuales prueban que sustituir node --test ciegamente pierde TAP y casos. Bun en /var/tmp/ospec-bun.dsqxG1/node_modules/@oven/bun-linux-x64/bin/bun, comparativa temporal en /var/tmp/ospec-bun.dsqxG1/bench por ruta runner estado segundos y reportes por archivo .xml .node .bun (rutas con barras sustituidas por guión bajo, copia y HOME aislados, no incluir temporales en git). Selección explícita ./, --isolate, --parallel y reporte JUnit disponibles. Acción oven-sh/setup-bun v2 verificada 0c5077e51419868618aeaa5fe8019c62421857d6. Mantén Node donde hay incompatibilidad o dependencia y como ruta sin Bun, preserva batería completa de cada PR y evidencia de ospec check, cobertura por sistema, selección sin omisiones ni degradación, fallos de Bun nunca ocultos. Prioriza usar Bun en bucle local de iteración y CI en paralelo sin alargar la ruta crítica. No añadas un segundo trabajo duplicado sin valor, mide antes y después y documenta límites y uso. No tocar instalación local ni plugin ni hooks activos, no adelantar PR7. No eliminar controles ni cambiar idd/config.yaml. Presupuesto 400 líneas revisables incluidas pruebas y docs. Usa TMPDIR=/var/tmp, bin/ospec del repo, conserva exclusiones Git globales. La sesión conductora ejecuta ospec check con permisos del host si falla la sonda de worker y cierra con permisos del host. Conductor hace commit, sesión principal gestiona PR y publicación. No modifiques versiones, no publiques.

Answer 1 — open-facts, delegated, run auto-20261227-223947, 2026-12-27T22:40:33.111Z:

> ¿Qué hacer con una versión local distinta de 1.5.0? → Usar Node con aviso: conserva la batería en entornos sin la versión validada

Answer 2 — open-facts, delegated, run auto-20261227-223947, 2026-12-27T22:57:31.347Z:

> ¿Qué conservar del informe de paridad de Bun al terminar la ejecución? → Solo el resultado en el log: elimina el JUnit temporal y conserva intactos los artefactos de cobertura por sistema
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/workflows/validate-harness.yml`, `CONTRIBUTING.md`, `scripts/bun-tests.js`, `scripts/bun-tests.test.js`, `scripts/check.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- La sonda de 170 archivos con Bun 1.5.0 y --isolate pasó 2587 casos en 3,39 s. --parallel se bloqueó en el aislamiento Linux. Usar grupos acotados de pruebas breves para iterar en Linux x64 y excluir las dependientes de plazos, procesos y plataforma. Mantener el control completo con Node.
- En Ubuntu, contrastar en paralelo archivos y nombres de casos de JUnit con los eventos de la fase paralela de Node en el mismo trabajo. Mantener ambos informes TAP, los totales y la cobertura por sistema. El ejecutor local solo recurre a Node antes de probar, nunca tras un fallo de Bun.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-27T22:56:45.437Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-27T22:57:50.491Z)
- ev-3: living-doc-current for living-doc (2026-12-27T22:57:57.968Z)
<!-- ospec:evidence:end -->
