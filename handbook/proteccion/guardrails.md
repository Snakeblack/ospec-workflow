---
sidebar:
  order: 2
---

# Guardrails: secretos y comandos

> **En pocas palabras:** antes de que el asistente use una herramienta, el hook `PreToolUse` comprueba qué va a hacer. Unas acciones se **bloquean** siempre (borrar la raíz del disco, forzar un push, escribir el estado de IDD a mano, leer una clave privada) y otras te **piden confirmación** (instalar dependencias, `git reset --hard`, leer un `.env`). Después, `PostToolUse` censura los secretos de la salida antes de que el modelo la vea.

---

## Bloqueo o confirmación

```mermaid
flowchart LR
    T["El asistente va a usar\nuna herramienta"] e1@--> P{"PreToolUse"}
    P -->|"bloqueo"| X["No se ejecuta"]
    P e2@-->|"confirmación"| Q["Te pregunta"]
    P e3@-->|"nada que objetar"| OK["Se ejecuta"]
    Q e4@-->|"apruebas"| OK
    OK e5@--> C["PostToolUse\ncensura secretos\nen la salida"]
    e1@{ animate: true }
    e2@{ animate: true }
    e3@{ animate: true }
    e4@{ animate: true }
    e5@{ animate: true }
    classDef deny fill:#fde2e2,stroke:#d33,color:#611
    class X deny
```

- **Bloqueo:** la herramienta no se ejecuta, aunque estés en modo `bypassPermissions`.
- **Confirmación:** la herramienta te pregunta y solo sigue si apruebas. Con `bypassPermissions`, las confirmaciones pasan a ser avisos y la acción continúa.

---

## Comandos

| Se bloquea siempre | Pide confirmación |
| --- | --- |
| Borrar recursivamente la raíz del sistema o de una unidad (`rm -rf /`) | Borrados recursivos (`rm -rf`, `rmdir /s`) |
| Forzar un push (`git push --force`, `-f` o `+rama`) | `git push --force-with-lease` |
| Descargar y ejecutar en la shell (`curl … \| sh`, también en PowerShell) | Descargar un fichero y después ejecutar una shell |
| Formatear un sistema de ficheros o un disco | Instalar dependencias (`npm install`, `pnpm add`, …) |
| Escribir datos en bruto en un dispositivo | `git reset --hard` y `git clean` |
| Un commit con atribución a una IA (trailer o línea «generated with») | `docker compose down` |
| | Cambios recursivos de permisos o propietario |
| | Reiniciar o apagar la máquina |

### Citar un comando no es ejecutarlo

Las reglas no miran el texto entrecomillado que un comando solo lleva como argumento, así que citar un comando peligroso no bloquea nada. Solo vale para una lista cerrada:

| Comando | Texto que no se mira |
| --- | --- |
| `echo`, `printf` | Lo que imprimen, si la línea no tiene tuberías ni escribe en un fichero. El formato de `printf` tiene que ser literal y usar solo `%s` y `%%` |
| `grep`, `rg` y `git grep` | El patrón, si la línea no escribe en un fichero. Solo con las opciones habituales, como `-rn`, `-e`, `--include` o `--glob`, porque otras ejecutan un programa (`rg --pre`, `git grep -O`), y sin variables, llaves ni comodines fuera de comillas, que podrían convertirse en una opción |
| `git commit`, `merge`, `tag` y `notes` | El mensaje, si la línea no escribe en un fichero |
| `gh issue`, `pr` y `release` con `close`, `comment`, `create`, `edit`, `list`, `merge`, `ready`, `reopen`, `review`, `status` o `view` | El título o el cuerpo, si la línea no escribe en un fichero. Ninguna de esas acciones escribe un fichero en una ruta que nombre la línea, como sí hace `release download -O` (`pr checkout` tampoco está). `pr merge --delete-branch` puede cambiar a la rama base y traerla, pero esos ficheros vienen del remoto, como con `git pull` |
| `ospec` con `abandon`, `close`, `next`, `record`, `review`, `signals` o `status` | Las respuestas, los resúmenes y las peticiones, si la línea no escribe en un fichero. `auto` no está porque sus agentes escriben ficheros |
| `agy`, `claude`, `copilot` y `cursor-agent` con `-p`, `--print` o `--prompt` como primer argumento; `codex exec` y `opencode run` | El prompt que va justo detrás, aunque la respuesta vaya a un fichero. Solo con `--format`, `--json`, `--max-budget-usd`, `--max-turns`, `--mode`, `--model`, `--output-format`, `--permission-mode` o `--verbose`, porque otras opciones pueden leer una configuración que ejecuta comandos (`--mcp-config`, `--settings`). Detrás del agente solo pueden ir `cat`, `cd`, `cut`, `echo`, `grep`, `head`, `jq`, `ls`, `mkdir`, `printf`, `pwd`, `rg`, `sleep`, `tail`, `tr`, `true` o `wc`, y nada antes en segundo plano (`&`) |

- También cuenta como texto un heredoc con el delimitador entre comillas que recibe uno de esos comandos (`git commit -F - <<'EOF'`, `git commit -m "$(cat <<'EOF' … EOF)"`).
- `ospec` se reconoce además en una variable asignada en la misma línea: `OSPEC=/ruta/bin/ospec; $OSPEC record …`. La asignación tiene que acabar en `;` o en un salto de línea, y no ir detrás de `&&` ni de `||`, porque podría no ejecutarse. Solo con `node` puede ir detrás: `cd /ruta && O=scripts/ospec.js; node $O record …`.
- **El resto de la línea también cuenta.** Basta una de estas cosas para que el guard la mire entera:
  - Otro comando que no sea `cat`, `cd`, `cut`, `head`, `jq`, `ls`, `mkdir`, `pwd`, `sleep`, `tail`, `tr`, `true`, `wc` o un `git` de consulta o de rutina (`add`, `status`, `diff`, `log`, `push`…). Así, `export GIT_EDITOR=sh`, `eval`, `npm test` o `sh fichero` no pueden ejecutar un texto que el guard no haya mirado.
  - En ese `git`, una variable, llaves o comodines fuera de comillas, o una opción larga poco habitual. Valen, por ejemplo, `--oneline`, `--stat`, `--cached`, `--short` o `--format`, pero no las que ejecutan un programa o escriben un fichero (`--upload-pack`, `--receive-pack`, `--exec`, `--output`).
  - Una variable asignada que no se llame `OSPEC` ni tenga una o dos letras mayúsculas (`PATH=…`).
  - Cualquier expansión que no sea `$NOMBRE`, `${NOMBRE}` o `$?`: por ejemplo, `$(…)`, acentos graves, `${X:=…}`, `$_` o `$'…'`. También cuentan las del cuerpo de un heredoc sin comillas.
  - Un paréntesis sin comillas, `&>`, o una tubería hacia algo que no sea `cat`, `head`, `tail`, `wc`, `cut`, `tr`, `grep` o `jq`.
  - Algo que cada shell lee a su manera. Fuera de comillas: una letra o un número con `\` delante, dos o más cifras pegadas a una redirección (`10>&2`), un `&` pegado entre dos palabras (`a&b`), una línea unida con `\` sin un espacio antes o un carácter que no sea ASCII (salvo en un comentario). Y en un `$(cat <<'EOF' … EOF)`, una línea del cuerpo que empiece por el delimitador.
- **Un fichero que escribe la línea nunca ejecuta un texto oculto.** Con una redirección solo se oculta el prompt de un agente, ningún comando de la lista escribe un fichero con una opción suya, y detrás de un agente no va nada que ejecute un fichero: ni `node ospec.js`, que podría ser su respuesta, ni `git`, que podría leer una configuración que el agente ha escrito.
- Lo que ejecuta `bash -c '…'` se comprueba como un comando más: `bash -c 'git push --force'` se bloquea. Se comprueba así cada palabra que va detrás del `-c`, porque las opciones de la shell deciden cuál es el guion.
- Esto solo vale en las herramientas de shell `Bash`, `bash`, `Shell` y `run_command`, y fuera de Windows. En Windows y en cualquier otra herramienta (PowerShell, la terminal de VS Code o una de MCP) se mira siempre la línea entera: las comillas se pueden leer de otra forma y la shell puede ser cualquiera.
- **Límite:** el `/bin/bash` de macOS (3.2) empareja una comilla suelta del cuerpo de `$(cat <<'EOF' … EOF)` con otra de después, y ese caso no se cubre. Tampoco lo que cambió una llamada anterior, como un programa del `PATH` o la configuración de git.
- Los avisos de `git commit` siguen el mismo criterio: nombrarlo en un texto no los dispara.

## Ficheros del CLI

El estado de IDD lo escribe **solo** el CLI `ospec`. El hook bloquea que el asistente edite con sus herramientas de escritura `idd/<cambio>/state.yaml`, el archivo de un cambio cerrado, los recibos de revisión y la cuenta de turnos de `.ospec/turns`. La única forma de avanzar un cambio es con los comandos de `ospec`.

---

## AgentShield: secretos

Revisa los ficheros que el asistente lee o escribe, el texto que escribe y los ficheros que nombra un comando de shell.

- **Por nombre de fichero:** las claves privadas SSH, los `*.key`, `.npmrc` y el `.git/config` del repositorio **se bloquean**; `.env*`, `secrets.json` y `credentials` **piden confirmación**.
  - Bajo un directorio `.ssh` todo fichero cuenta como clave, se llame como se llame (`aws-prod.pem`, `deploy_key`, `github`). Solo pasan `config`, `known_hosts`, `known_hosts.old`, `authorized_keys`, `authorized_keys2`, `environment`, `rc`, `allowed_signers`, `revoked_keys` y los `*.pub`.
  - Un directorio no es una clave por su nombre: `rg TODO id_service/` o una búsqueda sobre `id_service` pasan. Un fichero `id_deploy` se sigue bloqueando.
- **En un comando de shell:**
  - Un fichero bloqueado por nombre se bloquea por cualquier vía que lo lea: `cat`, `tac`, `sort`, `python3 -c`, `node -pe`, `bash -c`, `sudo cat`, `sudo -u root cat`, `timeout 30 cat`, `env -S 'cat …'`, `echo $(cat …)`, `(cd ~ && cat …)`, `{ cat …; }`, `diff <(cat …)`, `< fichero`, con `$HOME` en la ruta o con un comodín (`id_*`, `~/.ssh/*`, `~/.ssh/*.pem`). También con el patrón de `grep` o `sed` en una opción o vacío (`grep -e. .npmrc`, `sed '' fichero`) y con la ruta en un literal de plantilla de `node -e`.
  - Una clave SSH (bajo `.ssh/`, o con un nombre de OpenSSH como `id_rsa` o `id_ed25519`) se bloquea además como argumento de cualquier otro comando: `openssl rsa -in ~/.ssh/id_ed25519`, `dd if=…`, `curl -F file=@…`. Buscar su ruta también se bloquea (`rg '.ssh/id_rsa' docs/`); busca el nombre a secas (`rg id_rsa docs/`). Pasan los que la usan sin imprimirla: `ssh -i`, `ssh-add`, `ssh-keygen`, `ssh-copy-id`, `ansible-playbook --private-key`, `scp -i`, `chmod`, `chown`, `ls`, `stat`, `test`, `rm`, `touch`, `echo`, `printf`, `find`, `mkdir`, `rmdir` y `cd`.
  - Leer el directorio `.ssh` entero también se bloquea: `grep -r … ~/.ssh`, `tar czf … ~/.ssh`. Listarlo o cambiar sus permisos (`ls ~/.ssh`, `chmod 700 ~/.ssh`), no. Para copiar un fichero público a `.ssh/`, nombra el destino: `cp deploy.pub ~/.ssh/deploy.pub`.
  - Una clave TLS o un `.npmrc` pasan como argumento de un comando que no los imprime: `curl --key client.key`, `openssl req -key server.key`, `kubectl create secret tls --key=tls.key`, `npm publish --userconfig ~/.npmrc`.
  - Una palabra que solo parece una clave no cuenta: `rg id_token src/`, `git checkout feature/id_check`, `jq .data.key` o `d['id_token']` en un `python -c` pasan. Fuera de `cat` y los demás lectores, un nombre que empieza por `id_` es una clave si es un nombre de OpenSSH con su directorio o existe como fichero; un directorio `id_service/` no cuenta.
  - Un fichero que pide confirmación la pide con los comandos que imprimen su contenido: `cat`, `head`, `tail`, `grep`, `sed`, `awk`, `sort`, `nl`, `tac`, `rev`, `cut`, `rg`, `jq`, `cp` y otros, también dentro de `bash -c`, detrás de `sudo`, en una sustitución `$(…)` o en el código de `python -c`, `node -e` y similares.
- **Por contenido**, en ficheros de menos de 1 MB y en el texto escrito: tokens conocidos (GitHub, AWS, OpenAI, Anthropic, Google, Slack, Stripe, npm, GitLab, Hugging Face, SendGrid), cabeceras de clave privada, JWT y asignaciones entre comillas a un nombre sensible (`password`, `dbPassword`, `api_key`, `accessToken`). Piden confirmación.
  - El nombre decide: una contraseña cuenta con cualquier valor de 6 caracteres o más; un token o una clave con calificador (`api_key`, `jwtKey`), solo si el valor tiene forma de secreto; un `key` a secas o con otro prefijo (`azure_openai_key`), solo con un token opaco de 16 caracteres o más. El `key` de un elemento de JSX, una clave de traducción, un `storage_key` con un identificador o un `cache_key` con un hash no cuentan.
  - En la salida, un `key` con un prefijo que no califica no se censura: suele guardar un hash o un identificador. El commit sí lo bloquea si el valor es opaco, se escriba como se escriba: `azure_openai_key = "…"`, `"azure_openai_key": "…"` en un JSON, `AZURE_OPENAI_KEY=…` o `AZURE_OPENAI_KEY: …`.
- **Marcadores de censura:** escribir un `[REDACTED:…]` sobre un fichero de menos de 1 MB que todavía guarda el secreto real se bloquea, para no destruirlo por error. En un fichero mayor no se comprueba.
- **En la salida** (`PostToolUse`): los secretos se censuran antes de que el modelo vea la respuesta, venga de una herramienta de lectura o de un comando de shell.
  - Un fichero de configuración se lee entero y solo se censuran sus secretos. En un `appsettings.json`, el nivel de log y el servidor de la base de datos se ven; la contraseña de la cadena de conexión (`Password=…`, `AccountKey=…`), un `ApiKey` y un `Key` aleatorio, no.
  - En un fichero de configuración se censura además lo que en código sería una expresión: `password: valor` o `db_pass = valor` sin comillas, una contraseña solo de letras (`"Password": "valor"`) y un `api_key: …` en minúsculas con forma de secreto. Una referencia (`${DB_PASSWORD}`), un placeholder (`changeme`), `id-token: write` o el nombre de un secreto (`existingSecret: redis-auth`) se ven.
    - Son de configuración los `.yml`, `.yaml`, `.ini`, `.properties`, `.toml`, `.conf` y `.cfg`, y los JSON `appsettings*.json`, `local.settings.json`, `config.json`, `config.<entorno>.json` y `settings.json`.
    - Las traducciones quedan fuera, porque guardan etiquetas: lo que hay bajo `locale(s)/`, `i18n/`, `l10n/`, `lang(s)/` o `translation(s)/`, y los `messages_es.properties`.
  - Al leer un fichero sensible por nombre (`.env*`, `credentials`, `secrets.json`), también con `cat` o `sort`, la censura es más estricta: cualquier valor opaco, sea cual sea su clave.
  - En Claude Code, una herramienta de lectura (`Read`, `Grep`) no pide confirmación si lo que queda tras censurar no tiene un token conocido, una cabecera de clave privada ni una asignación que el escaneo marque. La excepción es un valor bajo un nombre de contraseña o de secreto (`password`, `jwt_secret`) que la censura deja tal cual porque no tiene forma de secreto: solo la pide en un fichero sensible por nombre, y fuera de él el modelo ve el valor. Son dos formas: un placeholder, que es lo que la censura trata como tal (`changeme`, `${DB_PASSWORD}`, una ruta, un número o un valor que contiene `password`, `secret` o `token`, aunque lleve dígitos), o solo letras, unidas a lo sumo por un `-`, `_` o `.`. Si el valor que la salida deja ver no es ninguna de ellas y tiene forma de secreto (un `:`, un espacio, un `-` inicial o un dígito), la pide en cualquier fichero, igual que un `key` con un prefijo que no califica y un valor opaco (`azure_openai_key`). Un comando de shell la pide como antes.

### Qué bloquea el commit

El hook `pre-commit` revisa las líneas que el commit añade y lo cancela si una tiene algo que el escáner marca o que la censura censuraría; en un fichero de configuración, también `password: valor` sin comillas. El mensaje da el fichero, la línea y el tipo, nunca el valor.

Si la línea es un ejemplo y no un secreto (un fixture, la URL de una base de datos local), añádele `ospec:allow-secret` en un comentario. El commit pasa, el hook dice cuántas líneas saltó y la excepción queda a la vista en el diff.

El `state.yaml` de un cambio IDD no admite ese marcador, porque lo escribe el CLI. Cuando un revisor cita un ejemplo con forma de secreto, `ospec review record` y `ospec review validate` lo guardan censurado y avisan (ver [Revisión](/handbook/idd/revision.md)), así que el archivo del cambio se confirma sin desactivar el escáner. Un secreto que llegue a ese fichero por otra vía sigue bloqueando el commit.

### Qué no cubren

Los guards frenan la fuga accidental. No paran a un proceso que quiera leer:

- No interpretan el shell: `source .env`, un script que abre el fichero, `xargs`, `find -exec`, una variable que guarda la ruta, un `eval`, un `cd` previo (`cd ~/.ssh && cat work`) o el cuerpo de un heredoc no se ven. Tampoco un comando que no es lector e imprime una clave que no es SSH, como `openssl rsa -in server.key -text`, ni uno que copia el directorio `.ssh` entero, como `rsync -a ~/.ssh/ backup/`.
- Una contraseña solo de letras en código o en un JSON que no es de configuración queda sin censurar en la salida, para no censurar etiquetas como `"password": "Contraseña"`. El commit sí la bloquea cuando el nombre va sin comillas.
- Fuera de `.ssh/`, solo cuentan como clave privada los nombres `id_*` y `*.key`. Una clave con otro nombre (`certs/deploy.pem`) no se bloquea por nombre: su lectura pide confirmación si el contenido lleva una cabecera de clave privada, y solo con un comando que la lee.
- El modo de fichero de configuración necesita que la llamada nombre el fichero: una búsqueda sobre un directorio (`grep -rn password config/`) o con un glob se censura como código; con `Grep`, su contraseña solo de letras llega sin confirmación. Y solo censura la salida y bloquea el commit: en los hosts que no reescriben la salida, leer ese fichero no pide confirmación por una contraseña sin comillas.
- Un nombre en minúsculas con un valor sin comillas en un fichero que no es de configuración ni sensible por nombre (un `.md`, un script) no se censura: ahí esa forma es una expresión o un tipo.
- Un secreto sin palabra clave ni formato conocido (una cadena aleatoria suelta, un valor en base64) no se reconoce. Tampoco una clave de proveedor corta o solo de letras bajo un nombre sin calificador (`vendor_key`), ni un valor bajo un `cache_key`, `sort_key` o `public_key`. Una clave de proveedor bajo un nombre sin calificador se bloquea en el commit si su valor es opaco, pero se ve en la salida.
- VS Code, GitHub Copilot, Cursor y Antigravity no pueden reescribir la salida: ahí solo queda la confirmación de lectura.

Se desactiva con `DISABLE_AGENT_SHIELD=true`. Los bloqueos de comandos y de ficheros del CLI no dependen de esa variable.

---

## Git Collaboration Guard: commits

Antes de un `git commit`, pide confirmación si estás en la rama principal o si hay cambios sin confirmar. Solo actúa sobre `git commit`; el push forzado lo bloquea la tabla de comandos. Se desactiva con `DISABLE_GIT_COLLABORATION_GUARD=true`.
