"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { assertPathSafe } = require("./install-engine.js");
const { nativePlan, migrate } = require("./codex-migration.js");

const MARKET = "ospec-tools";
const PLUGIN = "ospec-workflow";
const ID = PLUGIN + "@" + MARKET;
const GIT = "https://github.com/Snakeblack/ospec-workflow.git";

function pluginRunner(bin, root, deps, api) {
  return (argv) => {
    const { command, args: flags } = api.resolveCodexInvocation(bin, ["plugin", ...argv], deps);
    const result = (deps.spawnSync || spawnSync)(command, flags, {
      encoding: "utf8", shell: false, timeout: 120000, env: { ...process.env, ...deps.env, CODEX_HOME: root },
    });
    if (result.error || result.status !== 0) throw new Error(`codex plugin ${argv[0]}: ${result.error?.message || result.stderr || "error"}`);
    return result.stdout;
  };
}

function installed(run) {
  const list = JSON.parse(run(["list", "--marketplace", MARKET, "--json"]));
  if (!Array.isArray(list.installed)) throw new Error("Unexpected Codex plugin inventory");
  return list.installed.find(entry => entry.pluginId === ID);
}

function compareVersions(left, right) {
  const valid = version => /^\d+\.\d+\.\d+$/.test(version);
  if (!valid(left) || !valid(right)) throw new Error("Versión de plugin no válida");
  const [a, b, c] = left.split(".").map(Number);
  const [x, y, z] = right.split(".").map(Number);
  return a - x || b - y || c - z;
}

function compatible(dir, version) {
  const archive = "bin/node-" + process.platform + "-" + process.arch + ".gz";
  const win = process.platform === "win32";
  const commands = win ? ["bin/node.exe", "bin/ospec.cmd", "bin/ospec-agent.cmd"] : ["bin/node", "bin/ospec", "bin/ospec-agent"];
  const files = ["codex-plugin-runtime.js", "codex-plugin-agent.js", "roles.json", "skills/idd/SKILL.md",
    "hooks/hooks.json", "scripts/ospec.js", ...commands];
  if (!win) files.push(archive, archive + ".sha256");
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, ".codex-plugin/plugin.json"), "utf8"));
    if (manifest.name !== PLUGIN || manifest.version !== version || manifest.hooks !== "./hooks/hooks.json") return false;
    // A previous combined bundle can share the same plugin id and version.
    if (fs.existsSync(path.join(dir, "phase-guides")) ||
      fs.readdirSync(path.join(dir, "skills")).some(name => name === "commands" || name.startsWith("sdd-"))) return false;
    const roles = JSON.parse(fs.readFileSync(path.join(dir, "roles.json"), "utf8"));
    if (Object.keys(roles).some(name => name.startsWith("sdd-"))) return false;
    return files.every(file => {
      const absolute = path.join(dir, file);
      fs.accessSync(absolute, fs.constants.R_OK | (!win && commands.includes(file) ? fs.constants.X_OK : 0));
      return fs.lstatSync(absolute).isFile();
    });
  } catch {
    return false;
  }
}

function ensurePlugin({ run, root, local, preflight, installerVersion = require("../../package.json").version }) {
  const existing = installed(run);
  if (existing?.enabled === false) return "disabled";
  preflight?.();
  const current = existing && compareVersions(existing.version, installerVersion);
  const cache = version => path.join(root, "plugins/cache", MARKET, PLUGIN, version);
  const usable = existing?.enabled && compatible(cache(existing.version), existing.version);
  if (!local && usable && current >= 0) return "active";

  const marketplace = () => JSON.parse(run(["marketplace", "list", "--json"])).marketplaces.find(item => item.name === MARKET);
  const prior = marketplace();
  const releaseArgs = source => ["marketplace", "add", source, "--ref", "release"];
  if (!prior) {
    run(local ? ["marketplace", "add", local] : releaseArgs(GIT));
  } else if (local && path.resolve(prior.root) !== local) {
    throw new Error("El catálogo ospec-tools existente apunta a otro origen");
  } else if (!local && prior.marketplaceSource?.sourceType === "git") {
    if (prior.marketplaceSource.source.toLowerCase() !== GIT.toLowerCase()) {
      throw new Error("El origen configurado de ospec-tools no es el repositorio oficial");
    }
    // CLI 0.179 omits ref in JSON and re-adding a source leaves its snapshot stale.
    // Codex compares the registered URL case-sensitively, even for GitHub.
    if (prior.marketplaceSource.ref !== "release") run(releaseArgs(prior.marketplaceSource.source));
    run(["marketplace", "upgrade", MARKET]);
  } else if (!local) {
    throw new Error(`El catálogo ospec-tools de ${prior.root} no es la release oficial. Para elegirlo explícitamente usa --marketplace <directorio>.`);
  }
  const source = marketplace();
  if (!source?.root) throw new Error("No se encontró el catálogo ospec-tools");
  const catalog = path.join(source.root, ".agents/plugins/marketplace.json");
  const descriptor = fs.existsSync(catalog) && JSON.parse(fs.readFileSync(catalog, "utf8")).plugins.find(p => p.name === PLUGIN);
  if (descriptor?.source?.source !== "local" || descriptor.source.path !== "./plugins/ospec-workflow-codex") {
    throw new Error("El catálogo aún no ofrece el plugin de Codex. Se conserva la instalación anterior.");
  }
  const dir = path.join(source.root, descriptor.source.path);
  const { version } = JSON.parse(fs.readFileSync(path.join(dir, ".codex-plugin/plugin.json"), "utf8"));
  const behind = compareVersions(version, installerVersion) < 0;
  if (!local && source.marketplaceSource?.sourceType === "git" && behind) {
    throw new Error("La versión del catálogo de Codex es anterior al instalador. Se conserva la instalación anterior.");
  }
  if (existing && compareVersions(version, existing.version) <= 0) {
    if (usable) return "active";
    if (version !== existing.version) throw new Error("No se puede degradar el plugin instalado.");
  }
  if (!compatible(dir, version)) {
    throw new Error("El catálogo no ofrece la versión o el runtime de Codex necesarios. Se conserva la instalación anterior.");
  }
  run(["add", ID]);
  const active = installed(run);
  if (!active?.enabled || active.version !== version || !compatible(cache(version), version)) {
    throw new Error("Codex no confirmó la instalación del paquete compatible");
  }
  return "installed";
}

function installMarketplace({ args, deps, api, root, home, source, reporter, repairMod }) {
  if (args.noRouter || args.withSdd || args.withExtras) {
    throw new Error("El plugin incluye el router y el flujo IDD. Para elegir paquetes individuales usa --native.");
  }
  const config = path.join(root, "config.toml");
  assertPathSafe(root, config);
  reporter.plan(["Comprobar catálogo", "Instalar plugin"]);
  reporter.begin("Comprobar catálogo");
  reporter.set("Destino", root);
  if (args.dryRun) {
    reporter.set("Modo", "simulación, sin cambios");
    reporter.set("Marketplace", args.marketplace || GIT + " (release)");
    return 0;
  }
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const bin = (deps.findCodexBin || api.findCodexBin)();
  if (!bin) throw new Error("Instala la CLI de Codex antes de instalar el plugin.");
  const run = pluginRunner(bin, root, deps, api);
  if (args.repairConfig) api.repairCodexConfig(config, bin, deps);
  const mod = api.repairCodexConfig(config, bin, deps, repairMod);
  if (mod.status === "repaired") reporter.set("ospec-workflow-mod", `desactivado en Codex, copia en ${mod.backupPath}`);
  let plan;
  function preflight() {
    plan = nativePlan({ root, home, source, models: deps.models, api });
    if (plan.hasSdd && !args.noSdd) {
      throw new Error("La instalación nativa contiene SDD. Usa --native para conservarlo o --no-sdd para migrar al plugin de IDD con copia de seguridad.");
    }
    if (plan.blocking.length) {
      throw new Error("Conflicto con componentes nativos activos. Conserva tus cambios y resuelve estos archivos antes de migrar:\n" +
        plan.blocking.join("\n"));
    }
  }
  reporter.begin("Instalar plugin");
  const status = ensurePlugin({ run, root, preflight, local: args.marketplace && path.resolve(args.marketplace) });
  if (status === "disabled") {
    reporter.set("Plugin", "desactivado por el usuario, se conserva su elección");
    return 0;
  }
  const backup = migrate(root, plan, api);
  if (backup) reporter.set("Copia nativa", backup);
  if (plan.conflicts.length) reporter.err.write(`Se conservan los archivos modificados o no verificables. Revisa posibles duplicados:\n${plan.conflicts.join("\n")}\n`);
  reporter.set("Plugin", status === "active" ? "ya activo" : ID);
  reporter.set("Siguiente", "Reinicia Codex y revisa /hooks. Se conservan los hooks desactivados, incluido SessionStart. Solo tú puedes reactivarlos y otorgar confianza.");
  return 0;
}
module.exports = { ensurePlugin, installMarketplace, installed, pluginRunner };
