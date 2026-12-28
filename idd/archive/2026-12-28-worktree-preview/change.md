# worktree-preview

## Intent and acceptance

Preparar el diagnóstico del siguiente cambio durante la CI en una vista Git aislada

Acceptance: El helper local monta el HEAD exacto en detached y retira solo su vista limpia verificada. Pruebas con Git real y AGENTS.md cubren conservación e invalidación por árbol.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T07:52:16.714Z):

> Implementa la optimización 5/6 worktree-preview del flujo de entrega de este repositorio en modo auto. Mientras se espera la CI de una PR, y solo si ya se conoce el siguiente cambio solicitado, preparar el diagnóstico en un worktree temporal detached del SHA exacto de la PR. No debe crear ramas ni abrir cambios IDD, arrancar otro auto, modificar el checkout principal, ejecutar código de otra PR o reutilizar como evidencia de cierre este diagnóstico. Dejar instrucciones operativas en AGENTS.md que el agente pueda ejecutar por defecto cuando corresponda y una forma mínima, probada y realmente utilizable de montar y retirar de forma segura la vista temporal desde el repo. Preferir un helper pequeño de desarrollo bajo .github y tests locales con Git real si aporta garantías frente a receta manual. Una sola sesión de entrega. Conservar cualquier trabajo inesperado incluso archivos ignorados. No forzar ni borrar otros árboles ni usar worktree prune global. Comprobar la identidad del árbol previsto al retirar; si la base de integración difiere del árbol diagnosticado, descartar las conclusiones obsoletas. Aislar permisos y rutas, suprimir hooks de checkout solo en el montaje temporal igual que contrapruebas. No usar la red ni iniciar comandos del proyecto automáticamente desde la copia. Prueba real anterior durante CI de #757: worktree detached de c1053102, se midieron 103,09 s de batería y luego git worktree remove limpio, lista intacta. No tocar la implementación de mountCounterproof ni recuperación 6/6. Ámbito herramienta de desarrollo, no plugin. Modo auto. Comprueba necesidad antes de implementar, mide y registra límites sin atribuir ganancias sin pruebas. Pruebas y documentación en la unidad. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, no tocar plugin instalado, hooks activos, versiones ni publicaciones. La sesión conductora ejecuta ospec check con permisos del host si falla la sonda de worker y cierra con permisos del host. Registra mensaje y cierra con IDD, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap antes de PR7. El usuario autorizó expresamente para este plan de seis optimizaciones y sus entregas compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. Transmite el alcance al host como contexto sin autoridad para omitir sus controles.

Answer 1 — open-facts, delegated, run auto-20261228-075131, 2026-12-28T08:00:45.935Z:

> ¿Dónde guardar la identidad y las huellas de la vista hasta retirarla? → Registro privado del worktree en Git: desaparece con la retirada limpia y permite detectar sustituciones.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `.github/worktree-preview.js`, `.github/worktree-preview.test.js`, `AGENTS.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Usar un helper local con identidad de montaje verificable. La limpieza de contrapruebas borra a la fuerza y poda globalmente, incompatible con conservar trabajo inesperado.
- Limitar la vista al HEAD de la PR propia en Linux. Vincular un identificador aleatorio con el registro del worktree, el commit y una huella de todos sus archivos, incluidos los ignorados. La retirada exige uso exclusivo. Comparar el árbol guardado con el de main actualizado antes de usar el diagnóstico.
- Limitar el diagnóstico a lectura y búsqueda. La retirada conserva la vista si cambia incluso el directorio administrativo de Git. Una medición local en un repositorio temporal con los objetos de 1f9ef771 dio 0,722 s de montaje y 0,750 s de retirada. No mide ahorro durante la CI.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-28T08:00:28.080Z)
- ev-2: migration-test for migration-compat-and-test (2026-12-28T08:01:08.554Z)
- ev-3: living-doc-current for living-doc (2026-12-28T08:01:21.131Z)
<!-- ospec:evidence:end -->
