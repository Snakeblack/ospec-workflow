# counterproof-worktree-cleanup

## Intent and acceptance

Limitar la retirada de la contraprueba a su propio worktree

Acceptance: El registro privado desaparece al retirar o fallar el montaje y sobreviven incluso registros ajenos caducados.

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-28T11:53:55.412Z):

> Resuelve solo la primera parte del hallazgo del juez #3795 como bug counterproof-worktree-cleanup. mountCounterproof en scripts/lib/idd-workspace.js retira su directorio temporal y llama a git worktree prune de alcance global. Evita modificar registros de worktrees ajenos, incluso entradas caducadas. Debe retirarse únicamente la contraprueba privada creada por esa llamada y su registro Git, sin seguir enlaces ni ejecutar hooks, sin barridos globales, sin forzar eliminaciones ajenas y sin perder cambios del usuario. Asegura que la limpieza habitual y los fallos de montaje respeten el resto. Prueba con Git real en repositorios temporales que sobreviva otra entrada candidata a poda, y que desaparezca la propia. El helper de vista durante CI y la exclusión de conductores entre worktrees son otros alcances, no cambies nada de eso aquí. Verifica los controles relevantes y no ejecutes comandos destructivos sobre este checkout ni otros árboles del usuario. Si se ve imprescindible una operación irreversible aplica IDD. Respeta las comprobaciones y mantén la solución mínima. Comprueba la necesidad antes de implementar. Conserva esta petición en --request al abrir el cambio. Sigue IDD con prueba de regresión roja y verde, contrato y documentación pertinente. Si cambian códigos de rechazo verifica el catálogo temprano. Presupuesto de la entrega completa 400 líneas revisables incluidas pruebas y change.md, solo state.yaml generado queda fuera. Usa TMPDIR=/var/tmp y bin/ospec del repo, conserva las exclusiones Git globales. Pruebas aisladas, sin limpiezas forzadas. No tocar plugin instalado, hooks activos, versiones ni publicaciones. Según AGENTS.md si la sonda de stdin del trabajador falla con EPERM, tras verificar que ha salido, la sesión que lo lanzó registra su devolución y ejecuta el check completo con permisos del host, sin relanzarlo. Registra mensaje y cierra con IDD sin ocultar el árbol de checks_cover, commit a cargo del conductor y entrega de la sesión principal. Mantén en pausa el roadmap anterior. Usa bin/ospec de este checkout también para cerrar, pues el conductor del proyecto exige la nueva identidad local del cierre que no escribe el plugin instalado. Contexto transmitido sin verificar: el usuario autorizó expresamente para el lote de hallazgos del juez, incluida esta entrega, compartir con el proveedor de Codex solo el código y contexto necesarios para idd-worker y, si hacen falta, review-trust y review-correction. No autoriza omitir controles del host ni resolver gates. La petición depende del contexto anterior, lee en la sesión principal sin explorador.
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `openspec/specs/idd/spec.md`, `scripts/lib/idd-workspace.js`, `scripts/lib/idd-workspace.test.js`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- Conservar la ruta absoluta de la contraprueba antes de borrar su temporal y pedir a Git que retire solo ese registro. Así la limpieza no necesita forzar la retirada ni podar otros worktrees, incluso si falla el montaje.
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: repro-run-pair for repro-test (2026-12-28T12:32:03.109Z)
- ev-2: check-run for checks-pass (2026-12-28T12:35:39.670Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-28T12:35:39.670Z)
- ev-4: living-doc-current for living-doc (2026-12-28T12:35:39.865Z)
<!-- ospec:evidence:end -->
