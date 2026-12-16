# Paridad de OpenCode 2.x con Claude

**Fecha:** 2026-12-16 · **Base:** ospec-workflow v2.207.0 · **Host probado:** OpenCode 2.5.1 en Linux · **Origen:** petición del usuario de que OpenCode 2 esté a la par de Claude, funcione en Linux y sobre todo en Windows, y tenga un instalador robusto.

Este informe recoge lo que OpenCode recibe de ospec frente a Claude, cada hallazgo con su evidencia, y los ítems del [roadmap](../roadmaps/harness-evolution.md) que salen de ellos: E1.143 a E1.153.

## Resumen

1. **Lo esencial funciona en 2.5.1.** En vivo, con un modelo gratuito y la configuración aislada:
   - el plugin carga sin errores;
   - el guard deniega `git push --force`;
   - el `ask` de `rm -rf` pasa al permiso nativo de OpenCode;
   - la salida de `read` y de `cat` llega censurada;
   - el fin de turno cuenta en `.ospec/turns`;
   - OpenCode descubre los 25 agentes, los 18 comandos y las 48 skills;
   - acepta `mcp.servers` sin avisos.
2. **Un fallo verificado en vivo:** con `opencode run --standalone` en frío, que es como lo lanza `ospec auto`, el contexto de los cambios abiertos no llega al modelo (O-1).
3. **Brechas del código frente a Claude:**
   - los agentes generados no pueden cargar skills (O-5);
   - el texto nombra herramientas que ya no existen (O-6);
   - el hook no tiene tiempo límite (O-8);
   - sin el binario de la plataforma no hay guard, porque falta el respaldo interpretado que pide ADR 0010 (O-10);
   - la escritura de la configuración no es segura (O-11);
   - `doctor` apenas comprueba OpenCode (O-13);
   - no hay `ospec router` ni desinstalación para OpenCode (O-15);
   - faltan eventos que Claude tiene (O-16).
4. **Windows es la parte más débil:**
   - `ospec auto` rechaza el `opencode.cmd` que deja npm (O-12);
   - el binario se lanza sin `windowsHide` (O-8);
   - no se compila para Windows ARM64 ni para Linux ARM64 (O-10);
   - ningún test de CI arranca la CLI real de OpenCode (O-17).
5. **OpenCode cambió desde la 2.0.32**, la última versión verificada en vivo:
   - los subagentes corren siempre en segundo plano y en paralelo desde la 2.3.0 (O-14);
   - vuelve a leer `CLAUDE.md` y las skills de `~/.claude/skills` y `~/.agents/skills` (O-4).

   La [matriz de capacidades](../target-capabilities.md) está desfasada en esos puntos.

## 1. Método y límites

- **Tres revisiones**, cada una en un agente con su propia ventana:
  - una auditoría de solo lectura del código de ospec para OpenCode y para Claude;
  - una investigación de la documentación, el changelog y los tipos de OpenCode 2.x;
  - una prueba en vivo con la instalación global en un directorio aislado, sin tocar la configuración real del usuario.
- **Contraste.** Cada cita de código de este informe se comprobó en el repositorio antes de escribirla.
- **Prueba en vivo:**
  - OpenCode 2.5.1 en Linux, con el modelo gratuito `opencode/deepseek-v4.1-flash-free`;
  - `XDG_*` y `OPENCODE_CONFIG_DIR` dentro de un directorio temporal;
  - la instalación de `HEAD` 57f77211 con `install-global-opencode.js --with-sdd --dest`.
- **Windows no se probó en vivo.** El usuario eligió verificar Windows solo en CI (`windows-latest`). Lo que pasa por el modelo en Windows queda sin verificar en vivo, y cada ítem lo dice.
- **La documentación no es una prueba.** Lo que sale de la documentación o del changelog de OpenCode, y no de la prueba en vivo, se marca como tal. El ítem que dependa de ello lo verifica antes de construir.
- **Numeración.** Los hallazgos se numeran `O-n`.

## 2. Prueba en vivo en OpenCode 2.5.1

| Id | Hallazgo | Veredicto y evidencia | Destino |
|---|---|---|---|
| O-1 | El contexto de los cambios abiertos no llega con `opencode run --standalone` en frío | Confirmado. `session-start` no se llamó en ninguna ejecución en frío: OpenCode creó la sesión 2 ms y 7 ms después de cargar el plugin. El plugin se suscribe a los eventos dentro de un `void (async …)` de `setup` y solo inyecta en `session.created` (`scripts/lib/target-profiles/opencode-plugin.js:398-407`). Con un servidor ya arrancado (`opencode serve` y `run --server`) el contexto sí llegó | E1.143 |
| O-2 | `opencode plugin list` responde «No plugins found» con el plugin de ospec activo | Confirmado: solo lista plugins de paquete. La API (`plugin.list`) sí lo da como `active` | E1.149 |
| O-3 | En 2.5.1, `opencode run` se conecta por defecto al servicio de fondo | Confirmado en la ayuda y en la prueba. `ospec auto` ya pasa `--standalone`. Una variable puesta en la terminal (`OSPEC_*`, `DISABLE_*`) no llega al plugin si este corre en el servicio; sin verificar en vivo | E1.149 |
| O-4 | Con `XDG_*` aislado, OpenCode sigue leyendo `~/.claude/skills`, `~/.agents/skills` y `~/.agents/AGENTS.md` del home real | Confirmado en vivo: aparecieron 87 skills, 48 de ellas de ospec. La documentación lo explica: OpenCode lee esas carpetas por compatibilidad, y la 2.3.1 restauró el fallback a `CLAUDE.md`. El instalador de Codex deja skills de ospec en `~/.agents/skills`, así que puede haber dos versiones de la misma skill | E1.149 |

## 3. Código de ospec frente a Claude

| Id | Hallazgo | Veredicto y evidencia | Destino |
|---|---|---|---|
| O-5 | Los agentes generados deniegan todo salvo read, grep, glob, edit y shell | Confirmado en el código y sin verificar en vivo. El mapa `"*": deny` (`scripts/lib/target-profiles/opencode.js:60-73`) no permite `skill` ni `external_directory`. Así, `idd-worker` no podría cargar la skill `idd` ni leer el `SKILL.md` del runtime, que está fuera del repositorio, aunque su encargo lo pide (`agents/idd-worker.agent.md`, paso 2 de «Start») | E1.144 |
| O-6 | El texto generado nombra `task` y `bash` | Confirmado (`scripts/lib/target-profiles/opencode.js:76-81`). En 2.x las herramientas son `subagent` y `shell`. Según el changelog, `bash` se ejecuta como `shell` desde la 2.2.5; `task` no tiene alias | E1.144 |
| O-7 | Los agentes usan el mapa `permission:` de V1 | Confirmado. OpenCode 2.x lo normaliza; el formato V2 es la lista `permissions` (documentación de agentes). Migrar o no es un hecho abierto de E1.144 | E1.144 |
| O-8 | El plugin lanza `ospec-hooks` sin `timeout`, `windowsHide` ni `maxBuffer` | Confirmado (`opencode-plugin.js:94-110`). Un binario colgado, por ejemplo mientras Defender analiza un `.exe` recién copiado, congela la herramienta sin límite. El lanzador de Claude tiene un tiempo límite en el hijo y otro en el host | E1.145 |
| O-9 | El último recurso del PATH solo prueba `ospec-hooks.exe` | Confirmado (`opencode-plugin.js:62-74`): un `ospec-hooks.cmd` en el PATH no se puede lanzar sin shell, y entonces el guard bloquea cada herramienta | E1.145 |
| O-10 | Sin el binario de la plataforma, OpenCode se queda sin guard | Confirmado. El instalador falla de forma cerrada si no encuentra el binario, y en un clon sin Go no lo hay (`scripts/configure/install-target.js:148-163`). La release solo compila windows/amd64, darwin/arm64, darwin/amd64 y linux/amd64 (`.github/workflows/publish-marketplace.yml:73`), así que faltan Windows ARM64 y Linux ARM64. El plugin no tiene el respaldo interpretado que pide [ADR 0010](../architecture/decisions/0010-runtime-autocontenido.md) («si no hay binario para la plataforma, corre el hook interpretado equivalente») y que el lanzador de Claude sí tiene (REQ-hooks-031). Descargar el binario al instalar iría contra ese ADR, que prohíbe descargar nada | E1.146 |
| O-11 | La escritura de `opencode.json(c)` no es segura | Confirmado:<br>- un BOM rompe `JSON.parse` y aborta (`scripts/configure/install-engine.js:299-308`);<br>- `opencode.jsonc` pierde sus comentarios al escribirse con `JSON.stringify` (`mergeJsoncFile`);<br>- la escritura no es atómica y no deja copia (`writeFileSync`, `:426` y `:447`);<br>- un MCP del usuario con el mismo nombre que uno de ospec se pisa, y un servidor que ospec deja de traer nunca se quita (`scripts/lib/opencode-config.js:96-100`) | E1.147 |
| O-12 | `ospec auto` no arranca con OpenCode instalado por npm en Windows | Confirmado. `resolveCli` rechaza un `.cmd` o `.bat` (`scripts/lib/auto-hosts.js:79-84`), y npm instala `opencode.cmd`. Los cuatro tests de la comprobación del guard se saltan en win32 (`scripts/lib/auto-host-opencode.test.js:84,131,153,198`). Hay además dos resoluciones del directorio de configuración: `configDirs` (`auto-host-opencode.js:61-63`) no exige que `XDG_CONFIG_HOME` sea absoluta y `opencodeConfigDir` (`opencode-config.js:29-39`) sí | E1.148 |
| O-13 | `ospec doctor` apenas comprueba OpenCode | Confirmado. Antigravity tiene una sonda del hook instalado (`scripts/lib/ospec-doctor-hosts.js:415-442`); OpenCode no. Tampoco se comprueban la versión de OpenCode, el binario ni las copias de `plugin/` o `OPENCODE_CONFIG_DIR`: solo la sombra entre el plugin global y el del repositorio (`:614-630`) | E1.149 |
| O-14 | La matriz da a OpenCode sin subagentes en paralelo ni en segundo plano | Desfasado según el changelog de la 2.3.0: los subagentes corren siempre en segundo plano y pueden correr varios a la vez. Así, las revisiones de ospec se lanzan una detrás de otra cuando podrían ir en paralelo (`docs/target-capabilities.md:17-18`). Y el aviso de fin de turno (`TURN_ENDS`, `opencode-plugin.js:296` y `:409`) puede saltar mientras los hijos siguen trabajando. Sin verificar en vivo | E1.150 |
| O-15 | Ni `ospec router` ni desinstalación para OpenCode | Confirmado. `ospec router` solo gestiona el router de Claude (`scripts/ospec.js:19-20` y `:230-232`); en OpenCode el bloque de `AGENTS.md` solo lo escribe el instalador. El manifiesto `.ospec-workflow-install.json` sirve para podar, no para desinstalar. El mensaje final dice «Reinicia OpenCode» (`scripts/configure/install-output.js:183`), pero en 2.x el plugin puede vivir en el servicio de fondo. La guía de instalación aún describe `instructions/` y el glob `instructions/*.md` (`docs/plugin-installation.md:417-420`) | E1.151 |
| O-16 | Faltan eventos que Claude tiene | Confirmado:<br>- el contexto solo se inyecta en `session.created`, nada al reanudar (`-c`, `--session`);<br>- el plugin descarta las sesiones hijas (`opencode-plugin.js:256-267`), así que no hay equivalente de `SubagentStop`, ni recibos de revisión, ni proyección CX1;<br>- no hay equivalente de `PreCompact`;<br>- el workspace federado no llega a Node.<br>Según la documentación, las entradas de instrucciones sobreviven a la compactación | E1.152 |
| O-17 | Ningún test de CI arranca la CLI real de OpenCode | Confirmado. Solo hay tests del instalador simulado (`tests/integration/installation-convergence.test.js`) y unitarios. Esos sí corren en los shards de Windows | E1.153 |

## 4. OpenCode 2.x según su documentación

Estos datos salen de la documentación, el changelog y los tipos publicados, no de la prueba en vivo. El ítem que dependa de ellos los verifica antes de construir.

- **Dónde está.** El repositorio está en github.com/anomalyco/opencode, y la línea 2.x se publica en npm como `@opencode/cli` y `@opencode/plugin`. Los paquetes `opencode-ai` y `@opencode-ai/plugin` son de la 1.x.
- **API de plugins:**
  - Tiene la forma `{ id, setup }` y añade `server()` para la 1.x.
  - Bloquear: lanzar un error en `execute.before`.
  - Reescribir la salida: `execute.after`.
  - Pedir permiso: `ctx.permission.assert`.
  - Inyectar contexto: `ctx.session.instructions.entry` (2.2.0), que no abre turno y sobrevive a la compactación.
  - No hay un hook de fin de subagente. Sirven `session.created` con `parentID`, `experimental.job.updated` o la lista `background` de `experimental.idle` (2.2.1).
- **Agentes:**
  - El formato V2 usa la lista `permissions`.
  - La herramienta `subagent` sustituye a `task`.
  - `external_directory` está permitido por defecto en V2.
  - El modelo admite una variante con `provider/model#variant`.
- **Windows:**
  - La configuración está en `%USERPROFILE%\.config\opencode`, no en `%APPDATA%`.
  - El shell por defecto es PowerShell.
  - La documentación dice que no admite gestores de paquetes de Windows (scoop, choco, winget). Se instala con npm, con el script de `curl` desde Git Bash o desde un zip.
- **`opencode run`:**
  - `--auto` aprueba los permisos que piden confirmación; sin él, se rechazan solos.
  - Desde la 2.2.6 espera a los trabajos en segundo plano que lanzó su prompt.
  - Sale con 1 ante un error final.

## 5. Qué se hace

Cada hallazgo tiene su ítem en el roadmap, uno por cambio, en este orden: primero los fallos de funcionamiento, luego Windows y el instalador, y al final la paridad de eventos y la prueba en CI.

| Ítem | Hallazgos |
|---|---|
| E1.143 `opencode-session-start-race` | O-1 |
| E1.144 `opencode-agent-permissions-v2` | O-5, O-6, O-7 |
| E1.145 `opencode-hook-timeout` | O-8, O-9 |
| E1.146 `opencode-hook-fallback` | O-10 |
| E1.147 `opencode-config-safe-write` | O-11 |
| E1.148 `opencode-auto-windows` | O-12 |
| E1.149 `opencode-doctor` | O-2, O-3, O-4, O-13 |
| E1.150 `opencode-background-subagents` | O-14 |
| E1.151 `opencode-uninstall-router` | O-15 |
| E1.152 `opencode-event-parity` | O-16 |
| E1.153 `opencode-windows-e2e` | O-17 |

Cada ítem corrige en la [matriz de capacidades](../target-capabilities.md) la parte que verifica, y dice qué queda sin verificar en vivo en Windows.

## Fuentes

- Documentación de OpenCode: https://opencode.ai/docs (plugins, agents, skills, commands, config, permissions, cli).
- Changelog de OpenCode 2.5.1: https://github.com/anomalyco/opencode/blob/v2.5.1/CHANGELOG.md
- Tipos del paquete de plugins: https://unpkg.com/@opencode/plugin@2.5.1/
