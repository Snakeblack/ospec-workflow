"use strict";

// Publish a second catalog beside Claude's. Both clients use the same plugin
// id; the Claude-only mod and Claude hook protocol stay out of this catalog.
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { parseModels, runConfigure } = require("./cli.js");
const { renderSharedDir, renderRuntimeDir } = require("./shared-dir.js");
const { packNode } = require("./codex-node.js");

const NAME = "ospec-workflow";
const SUBDIR = "plugins/ospec-workflow-codex";

// Git may check out CRLF even for the launcher that Unix runs directly.
function readLF(file) {
  return fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
}

function json(root, file, value) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), JSON.stringify(value, null, 2) + "\n");
}

function packageRoles(root) {
  const agents = path.join(root, ".codex", "agents");
  const roles = {};
  for (const file of fs.readdirSync(agents)) {
    const name = path.basename(file, ".toml");
    const content = fs.readFileSync(path.join(agents, file), "utf8");
    // Parse only the closed format written by serializeAgentToml.
    const sandbox = /^sandbox_mode = "(read-only|workspace-write)"$/m.exec(content)?.[1];
    let instructions = /^developer_instructions = """\n([\s\S]*?)"""$/m.exec(content)?.[1];
    if (!sandbox || !instructions || !/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid generated role: ${file}`);
    if (name === "idd-explorer") {
      // Codex exposes file reads through its shell in a read-only sandbox.
      instructions = instructions.replace(
        "Read only: never edit a file, run a command, record anything or launch another agent.",
        "Use read-only commands such as rg, grep, cat or head to search and read files. " +
        "Never edit files, run project code or tests, record anything or launch another agent.",
      );
    }
    roles[name] = { sandbox, instructions: instructions.replace(/\\(["\\])/g, "$1") };
  }
  json(root, "roles.json", roles);
  fs.rmSync(path.join(root, ".codex"), { recursive: true });
}

// The native target keeps the combined router so that it can offer the
// optional package. The standalone marketplace always routes to IDD.
function packageIdd(root) {
  const agentFile = path.join(root, "AGENTS.md");
  const router = readLF(agentFile)
    .replace(/ Its SDD mode .*? runs only on request\./, "")
    .replace("Code changes that are not SDD requests", "Code changes")
    .replace(/ With `mode: sdd` .*? only on request\./, " Respect projects that disable IDD.")
    .replace(/## When to enter SDD[\s\S]*?## Always true/, "## Always true")
    .replace(/^- SDD state lives .*\n/m, "");
  if (/\bsdd\b/i.test(router) || !router.includes("## IDD by default")) throw new Error("Unexpected Codex IDD router");
  fs.writeFileSync(agentFile, router);
  const idd = path.join(root, "skills/idd/SKILL.md");
  fs.writeFileSync(idd, fs.readFileSync(idd, "utf8").replace(", unless SDD is requested or mode: sdd", ""));
  // Keep the shared review references, CLI and hooks. Only the phase
  // launchers and the SDD-specific skill registry are unused by IDD.
  for (const file of ["skills/skill-registry", "skills/_shared/SKILL.md", "skills/_shared/sdd-phase-common.md",
    "scripts/archive-transaction-run.js", "scripts/phase-completion-run.js", "scripts/route-dispatch-run.js",
    "scripts/validate-phase.js"]) {
    fs.rmSync(path.join(root, file), { recursive: true, force: true });
  }
  const policyFile = path.join(root, "models.yaml");
  const policy = readLF(policyFile).replace(/^  sdd-.*\n/gm, "");
  fs.writeFileSync(policyFile, policy);
  json(root, "model-policy.json", parseModels(policy));
}

function packageEntryPoints(root) {
  const hooks = JSON.parse(fs.readFileSync(path.join(root, "hooks.json"), "utf8"));
  for (const [name, groups] of Object.entries(hooks.hooks)) {
    for (const group of groups) for (const hook of group.hooks) {
      const event = hook.command.split(" ").at(-1);
      if (!/^[a-z-]+$/.test(event)) throw new Error("Invalid Codex hook");
      hook.command = '"${PLUGIN_ROOT}/bin/node" "${PLUGIN_ROOT}/codex-plugin-runtime.js" ' + event;
      hook.commandWindows = '& "${PLUGIN_ROOT}\\bin\\node.exe" "${PLUGIN_ROOT}\\codex-plugin-runtime.js" ' + event;
      if (name === "SessionStart") hook.additionalContextLimit = 16000;
    }
  }
  json(root, "hooks/hooks.json", hooks);
  fs.unlinkSync(path.join(root, "hooks.json"));
  for (const file of ["codex-plugin-runtime.js", "codex-plugin-agent.js"]) {
    fs.copyFileSync(path.join(__dirname, file), path.join(root, file));
  }
  const bin = path.join(root, "bin");
  fs.writeFileSync(path.join(bin, "node"), readLF(path.join(__dirname, "codex-plugin-runtime.sh")));
  fs.chmodSync(path.join(bin, "node"), 0o755);
  for (const [shim, script] of [["ospec", "scripts/ospec.js"], ["ospec-agent", "codex-plugin-agent.js"]]) {
    const file = path.join(bin, shim);
    fs.writeFileSync(file, '#!/bin/sh\nset -eu\ndir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)\nexec "$dir/node" "$dir/../' + script + '" "$@"\n');
    fs.chmodSync(file, 0o755);
    fs.writeFileSync(file + ".cmd", '@echo off\r\nsetlocal\r\nset "PATH=%~dp0;%PATH%"\r\n"%~dp0node.exe" "%~dp0..\\' + script.replaceAll("/", "\\") + '" %*\r\n');
  }
}

function buildCodexMarketplace({ out, source = path.resolve(__dirname, "../.."), localRuntime, validate = true }) {
  // Always build under a fresh directory. Never prune the marketplace output.
  const destination = path.resolve(out);
  fs.mkdirSync(destination, { recursive: true });
  for (const dir of ["plugins", ".agents", ".agents/plugins"]) {
    const entry = path.join(destination, dir);
    fs.mkdirSync(entry, { recursive: true });
    if (fs.lstatSync(entry).isSymbolicLink()) throw new Error("Refusing linked catalog path");
  }
  const root = path.join(destination, SUBDIR);
  const catalog = path.join(destination, ".agents/plugins/marketplace.json");
  if (fs.existsSync(root) || fs.existsSync(catalog)) throw new Error("Build into a fresh Codex marketplace destination");
  const tmp = fs.mkdtempSync(path.join(destination, ".build-codex-"));
  const stage = path.join(tmp, "plugin");
  try {
    const result = runConfigure({ sourceDir: source, target: "codex", outDir: stage, validate, withSdd: false });
    if (result.exitCode) throw new Error(result.validation?.stderr || "Codex generation failed");
    for (const name of ["LICENSE", "NOTICE"]) fs.copyFileSync(path.join(source, name), path.join(stage, name));
    renderSharedDir(stage, "<plugin-root>/skills/_shared");
    renderRuntimeDir(stage, "<plugin-root>");
    for (const file of fs.readdirSync(stage, { recursive: true })) {
      if (!/\.(?:toml|md)$/.test(file)) continue;
      const target = path.join(stage, file);
      const content = fs.readFileSync(target, "utf8");
      const rendered = content.replaceAll('node "<plugin-root>/scripts/ospec.js"', '"<plugin-root>/bin/ospec"')
        .replaceAll('node "<plugin-root>/', '"<plugin-root>/bin/node" "<plugin-root>/');
      if (content !== rendered) fs.writeFileSync(target, rendered);
    }
    packageRoles(stage);
    packageIdd(stage);
    fs.copyFileSync(path.join(source, "scripts/lib/model-resolver.js"), path.join(stage, "scripts/lib/model-resolver.js"));
    packageEntryPoints(stage);
    if (localRuntime) {
      const binary = fs.realpathSync(localRuntime);
      const license = [path.resolve(path.dirname(binary), "../LICENSE"), path.join(path.dirname(binary), "LICENSE"),
        "/usr/share/licenses/nodejs/LICENSE"].find(file => fs.existsSync(file));
      if (!license) throw new Error("Missing Node LICENSE");
      packNode(path.join(stage, "bin"), process.platform + "-" + process.arch, binary, license);
    }
    const { version } = JSON.parse(fs.readFileSync(path.join(source, ".claude-plugin/plugin.json"), "utf8"));
    const description = "Impact-driven development (IDD) for Codex with the ospec CLI, skills, hooks and isolated review roles.";
    json(stage, ".codex-plugin/plugin.json", { name: NAME, version, description, skills: "./skills/", hooks: "./hooks/hooks.json" });
    fs.renameSync(stage, root);
    const manifest = { name: "ospec-tools", plugins: [{ name: NAME, category: "Productivity",
      source: { source: "local", path: "./" + SUBDIR }, policy: { installation: "AVAILABLE" } }] };
    fs.writeFileSync(catalog, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
    return root;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const { values } = parseArgs({ options: { out: { type: "string" }, "local-runtime": { type: "string" } } });
  console.log(buildCodexMarketplace({ out: values.out, localRuntime: values["local-runtime"] }));
}
module.exports = { buildCodexMarketplace };
