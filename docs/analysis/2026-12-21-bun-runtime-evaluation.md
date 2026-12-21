# E1.205 · ¿Compensa cambiar a Bun?

**Recomendación del 21 de diciembre de 2026 · Mantener Node.** En Linux x64 Bun ahorra 14,3 ms por consulta directa y 4,2 ms en el hook de lectura. El mayor ahorro de la muestra se da en las pruebas, pero el runner alternativo ejecuta archivos de otro grupo y pierde el informe que acredita los recuentos. Una ejecución rápida sin esa evidencia no sirve para cerrar cambios.

| Mediana de pared, ms | Node 22.24.0 | Bun 1.5.0 |
|---|---:|---:|
| Arranque con `-e 'void 0'` | 13,8 | 8,8 |
| Arranque y un hijo `git rev-parse HEAD` | 18,0 | 15,8 |
| CLI directo, `next` | 78,8 | 64,5 |
| PreToolUse interpretado, lectura de README.md | 28,2 | 24,0 |
| 63 pruebas de hechos y comprobaciones | 104,7 | 50,2 |

El hijo añade aproximadamente 4,2 y 7,0 ms respectivamente, incluida la carga de su módulo. En un segundo par, Node directo tardó 78,9 ms y el mismo Node a través de `bin/node` del plugin, 147,4 ms. Los 68,5 ms de diferencia incluyen el shell y la comprobación de integridad con caché caliente. No se midió un lanzador verificado de Bun. Cambiar de intérprete por sí solo no elimina ese coste.

## Repetir la muestra

Usar una copia limpia de `a184e6ac` sin cambios IDD abiertos. Equipo de referencia Linux 7.3.6 x86_64, Ryzen 7 7800X3D. Exportar `P` con la raíz del plugin 2.220.4 ya instalado, `N=$("$P/bin/node" -p process.execPath)` y `B` con la ruta absoluta del Bun local. Ejecutar con Python 3 desde la raíz, fuera del aislamiento que puede agrupar los resultados por fichero. Un calentamiento y diez pares en orden fijo, procesos nuevos, sin extrapolar a otras máquinas. La comparación de CLI y hook incluye ambos flujos de salida y exige éxito.

```python
import os, subprocess as sp, statistics, time
N,B,P = map(os.environ.get, ('N','B','P'))
files = ['./scripts/lib/idd-'+x+'.test.js' for x in ('facts','check')]
cli = ['scripts/ospec.js','next']
hook = ['scripts/hooks/pre-tool-use.js']
data = b'{"tool_name":"Read","tool_input":{"file_path":"README.md"}}\n'
for name,args in [('startup',['-e','void 0']),('git',['-e',
    'process.exit(require("child_process").spawnSync("git",["rev-parse","HEAD"]).status)']),
    ('cli',cli),('hook',hook),('tests',files),('launcher',cli)]:
    times = {}
    for i in range(11):
        for r in ([N,P+'/bin/node'] if name=='launcher' else [N,B]):
            cmd = [r]+(['test' if r==B else '--test'] if name=='tests' else [])+args
            start = time.perf_counter()
            p = sp.run(cmd,input=data if name=='hook' else b'',capture_output=True,check=True)
            ms = (time.perf_counter()-start)*1000
            if name=='tests':
                assert (b'63 pass' if r==B else b'# pass 63') in p.stdout+p.stderr
            elif r==N: ref = (p.stdout,p.stderr)
            else: assert ref==(p.stdout,p.stderr)
            if i: times.setdefault(r,[]).append(ms)
    print(name,*[round(statistics.median(v),1) for v in times.values()])
```

## Qué se puede verificar

- **Git e hijo del worker.** Repetir con cada intérprete el cuerpo de la [sonda Linux](../../scripts/configure/codex-plugin-agent.js#L238-L245), pasando la ruta absoluta de [git-stdin.js](../../scripts/lib/git-stdin.js) como primer argumento después de `-e` y el programa. Probar también el hijo `git hash-object --stdin` con la misma entrada sin salto de línea. Ambos devolvieron `probe` y el mismo objeto Git, con estado 0. La sonda local también pasó dentro de esta sesión restringida. El fallo previo de escritura no se reprodujo aquí. Falta validar una delegación completa con Bun y el aislamiento del rol.
- **Pruebas.** En los dos archivos de la muestra ambos runners nativos aprobaron las 63. Con `"$B" scripts/check.js`, el hijo invocado con `--test` terminó con 1 al registrar la primera prueba fuera del runner. No hubo TAP válido ni fase serial o generación. Queda descartada una comparación de duración de la batería completa con Bun en esta versión.
- **Control de selección.** En un directorio temporal crear los siguientes archivos y ejecutar las tres variantes con informes distintos. El fallo es deliberado.

```bash
echo 'const test=require("node:test");test("pass",()=>{});test.skip("skip",()=>{});test("fail",()=>{throw Error("fail")})' >a.test.js
echo 'require("node:test")("extra",()=>{})' >b.test.js
probar() {
  local informe=$1
  shift
  "$@" --test-shard=1/2 --test-reporter=spec --test-reporter-destination=stdout \
    --test-reporter=tap --test-reporter-destination="$informe" ./a.test.js ./b.test.js
}
probar node.tap "$N" --test
probar bun.tap "$B" test
probar compat.tap "$B" --test
```

| Orden | Aprobadas / omitidas / fallidas | Selección | TAP | Código |
|---|---|---|---|---:|
| Node --test | 1 / 1 / 1 | a | sí | 1 |
| Bun test | 2 / 1 / 1 | a y b | ausente | 1 |
| Bun --test | sin recuento | error de carga en a | ausente | 1 |

## Batería completa

Una pasada en la copia limpia con temporales en un volumen con espacio (`TMPDIR=/var/tmp` en Linux). Se descartó el primer intento por errores de cuota al escribir en `/tmp`. Para cronometrar cada fase sin cambiar el runner, ejecutar con `"$N" -e` este programa desde la raíz.

```js
const c=require("./scripts/check.js")
for(const k of ["runStep","generateTarget"]){
  const f=c[k]
  c[k]=(...a)=>{const t=Date.now();try{return f(...a)}finally{console.error(a[0],Date.now()-t)}}
}
c.main({runStep:c.runStep,generateTarget:c.generateTarget})
```

Node 22.24.0 completó la batería en 139,026 s de pared, con 5 660 aprobadas, 6 omitidas y 0 fallidas. La fase paralela duró 52,086 s y la serial 85,534 s. La generación, con la validación que aplica `check.js`, tardó 556 ms en Claude, 119 en VS Code, 153 en GitHub Copilot, 139 en OpenCode, 139 en Codex, 129 en Cursor y 128 en Antigravity.

## Si falta Bun

Solo para esta evaluación, con `command -v bun` sin resultado y `export npm_config_offline=true`, usar esta función de Bash. La última orden conserva el estado del proceso. No se instala nada.

```bash
evaluar() {
  if ! command -v bun >/dev/null 2>&1; then
    echo 'Bun es opcional. Puedes instalarlo para comparar. Se continúa con Node y npm.' >&2
  fi
  "$@"
}
evaluar node scripts/ospec.js next
evaluar npm pkg get version
```

Con Node 26.15.1 y npm 11.21.3 del sistema, comparar cada orden directa y con `evaluar` redirigiendo stdout a dos archivos, guardando `$?` tras cada llamada y usando `cmp`. Ambas órdenes dieron 0. Los controles `node scripts/ospec.js desconocido` y `npm run inexistente` dieron 2 y 1 respectivamente. Las cuatro salidas estándar coincidieron byte por byte y el aviso apareció en stderr. El CLI y los instaladores del producto siguen intactos.

## Distribución y reversión

[ADR 0010](../architecture/decisions/0010-runtime-autocontenido.md) exige instalación sin descargar dependencias. En Linux x64, `wc -c` dio 124 721 368 bytes para Node y 159 201 928 para Bun. Con `gzip -1c` fueron 49 285 309 y 85 169 679 bytes. El gzip real de Node en el plugin ocupa 45 182 839 bytes. Enviar ambos añadiría unos 85 MB solo en esta plataforma con la compresión ensayada.

| Destino | Qué conservar y cómo volver atrás ante un ensayo futuro |
|---|---|
| Claude Code | Conservar el CLI de Node y los hooks de respaldo. Restaurar el paquete anterior y validar con Claude CLI. |
| VS Code | Mantener el árbol local con Node y volver a registrar la versión previa en el editor. |
| GitHub Copilot CLI | Regenerar el paquete previo con Node y comprobar los hooks de sesión y herramientas. |
| OpenCode | Restaurar el adaptador y el CLI juntos. Verificar el puente de eventos aunque el host disponga de Bun. |
| Codex | Mantener los binarios por arquitectura, la verificación SHA-256 y el lanzador de Marketplace. Restaurar el paquete anterior completo y repetir la sonda del worker. |
| Cursor | Volver al árbol generado anterior y verificar el mapa de eventos del host. |
| Antigravity | Restaurar el runtime y el puente anteriores y comprobar el fin de turno. |

En las instalaciones que invocan Node local, dejar Bun fuera del paquete añade cero bytes y conserva el requisito actual de Node. Un futuro binario incluido exigiría fijar versión, licencia y digest por sistema y arquitectura, comprobarlo antes de ejecutar y ensayar la reversión sin red. La tabla es un plan de comprobación, no una prueba en los siete hosts.

**Pendiente por plataforma.** Linux x64 tiene las mediciones anteriores. En Linux arm64, macOS arm64/x64 y Windows x64 faltan tiempos, tamaños, sonda donde aplique y paridad de selección, errores, omisiones y TAP. Repetir el control con los grupos de [CI](../../.github/workflows/validate-harness.yml) de macOS (3) y Windows (4), adaptando las rutas y el lanzador a cada sistema. No extrapolar el resultado de Linux.

Mantener Node deja el coste de arranque medido. Limitar Bun a consultas locales permitiría experimentar con el ahorro sin usarlo para aportar evidencia, pero duplicaría las rutas a mantener. Reconsiderar una migración solo tras igualar informes y selección, medir la batería completa y validar distribución y reversión. Una adopción requiere una decisión aparte.
