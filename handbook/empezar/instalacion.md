---
sidebar:
  order: 1
---

# Instalación

> **En pocas palabras:** se instala una vez en tu herramienta (Claude Code, VS Code, Copilot, OpenCode, Codex, Cursor o Antigravity) y funciona en cualquier proyecto que sea un repositorio git. No copias nada a tu proyecto: el instalador añade el router a las instrucciones de tu herramienta, las skills, los revisores y el CLI `ospec`. La primera vez que pidas un cambio, el agente te propondrá el comando de tests del proyecto.

---

## Claude Code, sin clonar nada

Es la vía más corta. Instala la build publicada en la rama `release`:

```bash
claude plugin marketplace add https://github.com/snakeblack/ospec-workflow.git#release
claude plugin install ospec-workflow@ospec-tools
```

Esta build trae IDD sin el paquete SDD. Para SDD, instala desde una copia del repositorio (siguiente apartado) con `--with-sdd`.

El marketplace no ejecuta ningún instalador, así que falta el router: las instrucciones que hacen de IDD el flujo por defecto. Hasta que lo instales, cada sesión nueva arranca con un aviso. Escribe esto en Claude Code:

```text
! ospec router install
```

Queda en `~/.claude/rules/ospec-workflow.md` (o bajo `CLAUDE_CONFIG_DIR`, si lo usas) y se carga al arrancar la siguiente sesión o tras `/clear`. Cuando actualices el plugin, el router se refresca solo al arrancar la sesión, salvo que lo hayas editado a mano.

| Orden | Qué hace |
| --- | --- |
| `ospec router status` | Dice si hay router, de qué versión y si lo editaste. |
| `ospec router off` | Lo quita y calla el aviso. |
| `ospec router remove` | Lo quita y olvida el «no»; úsalo antes de `claude plugin uninstall`. |
| `ospec router install --scope project` | Escribe el router del equipo en `.claude/rules/ospec-workflow.md` y declara el marketplace y el plugin en `.claude/settings.json`. Commitea ambos; cada compañero sigue instalando el plugin. |

Si editaste el router, `install`, `off` y `remove` se niegan a tocarlo; `--force` lo permite.

### Mod opcional

Con Claude Code 2.1.286 o posterior puedes añadir `ospec-workflow-mod`, un plugin aparte del mismo marketplace con un mod de Claude Code. Pinta sobre el prompt una banda con cada cambio IDD abierto (su nivel de riesgo, lo pendiente, el gate abierto y los checks que fallan), avisa cuando se abre un gate o falla un check, solo en una sesión vinculada de Linux hace en el diálogo de Claude Code, tras una llamada a `ospec`, las preguntas del gate que `ospec next` pone primero en un cambio, una vez mientras sigue abierto, y registra allí tu respuesta como `user-dialog` sin terminar el turno, y marca cada sesión con `OSPEC_CLAUDE_MOD`, así que `! ospec doctor` lo muestra activo. ospec funciona igual sin él, y ningún instalador lo añade:

```bash
claude plugin install ospec-workflow-mod@ospec-tools
```

Si falta `ospec-workflow`, lo instala también. `npm run setup:claude` no lo actualiza: usa `claude plugin update ospec-workflow-mod@ospec-tools`.

---

## Cualquier herramienta, desde una copia del repositorio

Necesitas Node.js 22 o superior. Clona `ospec-workflow` y, **desde la raíz de esa copia**, ejecuta el instalador de tu herramienta:

```bash
git clone https://github.com/snakeblack/ospec-workflow.git
cd ospec-workflow
npm run setup:claude      # o el de tu herramienta, ver la tabla
```

| Herramienta | Comando | Dónde instala |
| --- | --- | --- |
| Claude Code | `npm run setup:claude` | Plugin persistente, registrado con el CLI `claude`. |
| VS Code | `npm run setup:vscode` | Compila `dist/vscode` y lo añade a `chat.pluginLocations`. |
| GitHub Copilot CLI | `npm run setup:copilot` | Global, en `~/.copilot/`. Para un solo proyecto: `npm run install:copilot -- ../mi-proyecto`. |
| OpenCode | `npm run setup:opencode` | Global, en `~/.config/opencode/`. Para un solo proyecto: `npm run install:opencode -- ../mi-proyecto`. |
| Codex CLI | `npm run setup:codex` | Global, en `~/.codex/`, sin tocar las claves de tu `config.toml`. |
| Cursor | `npm run setup:cursor` | Global, en `~/.cursor/`, respetando tu `hooks.json`. |
| Antigravity | `npm run setup:antigravity` | Global, en `~/.gemini/config/`, con un manifiesto transaccional. |
| Instalador guiado | `npm run setup:tui` | Elige la herramienta y el modelo de cada tier en pantalla. Necesita también Go 1.26 o superior. |

Volver a ejecutar un instalador es seguro: deja el mismo resultado y quita lo que la nueva build ya no trae.

### Opciones de cualquier instalador

| Opción | Qué hace |
| --- | --- |
| `--with-sdd` | Añade el modo SDD: el orquestador, los agentes `sdd-*` y los comandos `/sdd-*`. Una reinstalación sin la opción lo conserva y lo avisa; `--no-sdd` lo quita. |
| `--with-extras` | Añade skills de nicho (`issue-creation`, `comment-writer`, `gh-release-notes`, `judgment-day`, `stack-webmcp`). |
| `--no-router` | No instala el router, o lo quita. Sin router, IDD solo entra si lo invocas. En Claude Code equivale a `ospec router off`. |
| `--no-engram` | No configura la memoria entre sesiones de [Engram](https://github.com/Gentleman-Programming/engram), que se configura sola si el binario `engram` está en el `PATH`. |

Con npm, las opciones van detrás de `--`: `npm run setup:claude -- --with-sdd`.

---

## Qué se instala

```mermaid
flowchart LR
    I["Instalador"] e1@--> R["Router\nen las instrucciones\nde tu herramienta"]
    I e2@--> S["Skills\nidd, foundation\ny el resto"]
    I e3@--> V["Agentes\nrevisores e\nidd-worker"]
    I e4@--> C["CLI ospec\ny su runtime"]
    I e5@--> H["Hooks\nsecretos, comandos,\nturnos"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
    e5@{ animate: true }
```

- **El router.** Unas instrucciones cortas que tu herramienta carga en cada petición. En Claude Code es el fichero `~/.claude/rules/ospec-workflow.md`; en Codex, un bloque con marcadores dentro de `AGENTS.md`, junto a tu propio texto.
- **Las skills.** `idd` lleva cada cambio; `foundation` fija la arquitectura de un proyecto nuevo. Además hay skills de diseño, de entrega y de stacks.
- **Los agentes.** Los revisores, de solo lectura, aportan evidencia, como la revisión de seguridad. `idd-worker` construye un cambio en su propia ventana de contexto cuando el proyecto declara `delegation: auto`.
- **El CLI `ospec`.** Viaja con la instalación y el agente lo ejecuta por su ruta instalada. No tienes que añadirlo a tu proyecto ni ejecutarlo tú.
- **Los hooks.** Bloquean secretos y comandos destructivos, cuentan los turnos y dejan la traza de la sesión. Ver [Hooks del ciclo de vida](/handbook/proteccion/hooks.md).

---

## Qué necesita tu proyecto

1. **Ser un repositorio git** cuya raíz no sea tu `$HOME` ni `/`. Fuera de un repositorio, el agente trabaja directo, sin IDD. Para un proyecto nuevo basta con `git init -b main`.
2. **Un comando de tests** en `idd/config.yaml`. No hace falta prepararlo: en el primer cambio, el agente te propone uno (lo saca de tu `package.json` o de tu documentación de tests) y no se ejecuta hasta que lo apruebas.

```yaml
checks:
  test: npm test
```

3. **Si el proyecto es nuevo**, el agente te ofrecerá antes [foundation](/handbook/idd/foundation.md) para fijar la arquitectura. Puedes rechazarlo.

`ospec doctor` revisa la instalación y el proyecto sin escribir nada: avisa, entre otras cosas, de un cambio abierto sin checks, de un modelo asignado que tu herramienta ya no tiene o de entradas duplicadas en VS Code (`ospec doctor --target vscode`).

Siguiente paso: [Un cambio de principio a fin](/handbook/empezar/primer-cambio.md).
