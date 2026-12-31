"use strict";

const assert = require("node:assert/strict");
const { spawn, execFile } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const execute = require("node:util").promisify(execFile);

const windows = process.platform === "win32";
const nodeDir = path.dirname(process.execPath);
const npm = path.resolve(nodeDir, windows ? "." : "../lib", "node_modules/npm/bin/npm-cli.js");
const repo = path.resolve(__dirname, "..");
const version = "2.7.0";

function isolated(root) {
  const home = path.join(root, "test home");
  const tmp = path.join(root, "tmp");
  const cwd = path.join(root, "empty project");
  for (const dir of [home, tmp, cwd]) fs.mkdirSync(dir);
  const env = {
    HOME: home, USERPROFILE: home, TEMP: tmp, TMP: tmp, TMPDIR: tmp,
    APPDATA: path.join(home, "roaming"), LOCALAPPDATA: path.join(home, "local"),
    XDG_CONFIG_HOME: path.join(home, ".config"), XDG_CACHE_HOME: path.join(home, "cache"),
    XDG_DATA_HOME: path.join(home, "data"), XDG_STATE_HOME: path.join(home, "state"),
    OPENCODE_DISABLE_AUTOUPDATE: "1", OPENCODE_DISABLE_MODELS_FETCH: "1",
    PATH: nodeDir, npm_config_cache: path.join(home, "npm-cache"),
  };
  if (windows) {
    for (const key of ["SystemRoot", "ComSpec", "PATHEXT"]) env[key] = process.env[key];
    env.PATH += path.delimiter + path.join(env.SystemRoot, "System32");
  } else {
    env.npm_config_script_shell = "/bin/sh";
  }
  return { cwd, env, windowsHide: true, timeout: 15000, killSignal: "SIGKILL", maxBuffer: 16 << 20 };
}

async function runNpm(options, ...args) {
  await execute(process.execPath, [npm, ...args], { ...options, timeout: 120000 });
}

function listening(server, closed) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("OpenCode no anunció el puerto")), 30000);
    closed.then(() => {
      clearTimeout(timer);
      reject(Error("OpenCode terminó durante el arranque"));
    });
    for (const stream of [server.stdout, server.stderr]) {
      let output = "";
      stream.on("data", chunk => {
        output = (output + chunk).slice(-4096);
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+(?=\D)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[0]);
        }
      });
    }
  });
}

async function withServer(cli, options, check) {
  const env = { ...options.env, OPENCODE_SERVER_PASSWORD: randomBytes(32).toString("hex") };
  const server = spawn(cli, ["serve", "--hostname", "127.0.0.1", "--port", "0"], {
    cwd: options.cwd, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  });
  const closed = new Promise(resolve => server.once("close", resolve));
  const stop = () => {
    if (server.exitCode === null && server.signalCode === null) server.kill("SIGKILL");
  };
  // A spawn failure also emits close. Keep the error out of the logs.
  server.once("error", () => {});
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const url = await listening(server, closed);
    await check(async name => {
      // Never forward server output, CLI diagnostics or environment to CI.
      try {
        const { stdout } = await execute(cli, ["api", name, "--server", url], { ...options, env });
        const { data } = JSON.parse(stdout);
        if (Array.isArray(data)) return data;
      } catch {
        throw Error("Falló la consulta de " + name);
      }
      throw Error("Respuesta sin lista en " + name);
    });
  } finally {
    stop();
    await closed;
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
  }
}

async function discover(list, name, matches) {
  // Cold servers can return a valid list before discovery has finished.
  for (let attempt = 0; attempt < 10; attempt++) {
    const found = (await list(name)).find(matches);
    if (found) return found;
    if (attempt < 9) await delay(500);
  }
  throw Error("No se descubrió la entrada de ospec en " + name);
}

function activePlugin(p, pluginPath) {
  return p?.id === "ospec" && p.source?.type === "local" &&
    typeof p.source.path === "string" && path.isAbsolute(p.source.path) &&
    path.relative(pluginPath, p.source.path) === "" && p.state?.status === "active";
}

function verifyPlugin(list, pluginPath) {
  return discover(list, "plugin.list", p => activePlugin(p, pluginPath));
}

async function smoke(cli, options) {
  const config = path.join(options.env.XDG_CONFIG_HOME, "opencode");
  const plugin = path.join(config, "plugins", "ospec.js");
  const skill = path.join(config, "skills", "idd", "SKILL.md");
  await runNpm({ ...options, cwd: repo }, "run", "setup:opencode", "--", "--with-sdd", "--no-engram");
  await withServer(cli, options, async list => {
    await verifyPlugin(list, plugin);
    await discover(list, "agent.list", a => a.name === "idd-worker");
    await discover(list, "command.list", c => c.name === "sdd-new");
    const idd = await discover(list, "skill.list", s => s.name === "idd");
    assert.ok(path.isAbsolute(idd.path) && fs.realpathSync.native(idd.path) === fs.realpathSync.native(skill),
      "La skill idd no procede de la instalación temporal");
  });
  console.log("Carga confirmada de ospec, idd-worker, sdd-new e idd");

  // Control: keep the other installed resources and restart without the plugin.
  fs.renameSync(plugin, path.join(options.cwd, "..", "excluded.js"));
  await withServer(cli, options, async list => {
    await discover(list, "agent.list", a => a.name === "idd-worker");
    await assert.rejects(verifyPlugin(list, plugin), {
      message: "No se descubrió la entrada de ospec en plugin.list",
    });
  });
  console.log("Control sin plugin confirmado");
}

async function main(root) {
  const options = isolated(root);
  const env = { ...options.env };
  if (!windows) env.PATH += ":/usr/bin";
  await runNpm({ ...options, env, cwd: root }, "install", "--prefix", root, "--no-save", "--no-package-lock",
    "--no-fund", "--no-audit", "@opencode/cli@" + version);
  // npm installs a native executable at this path on both platforms.
  const cli = path.join(root, "node_modules", "@opencode", "cli", "bin", "opencode.exe");
  const { stdout } = await execute(cli, ["--version"], options);
  assert.equal(stdout.trim(), "opencode v" + version);
  console.log("OpenCode", version, process.platform, process.arch);
  await smoke(cli, options);
}

if (require.main === module) {
  main(fs.realpathSync(process.argv[2])).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { isolated, smoke, activePlugin };
