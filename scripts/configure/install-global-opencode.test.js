"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { runConfigure } = require("./cli.js");
const { main, parseArgs } = require("./install-global-opencode.js");
const { resolveModelTier } = require("../hooks/lib/model-tier.js");

const ROOT = path.resolve(__dirname, "..", "..");

test("parseArgs handles arguments cleanly", () => {
  assert.deepEqual(parseArgs(["--dry-run"]), {
    dryRun: true,
    validate: true,
    source: undefined,
    dest: undefined,
  });
  assert.deepEqual(parseArgs(["--dest", "/custom/dest"]), {
    dryRun: false,
    validate: true,
    source: undefined,
    dest: "/custom/dest",
  });
});

// --- uvx prerequisite warning (foundation document conversion) -------------

function uvxBox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-uvx-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  const dest = path.join(root, "dest");
  fs.mkdirSync(path.join(source, "dist", "opencode"), { recursive: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(source, "package.json"), JSON.stringify({ name: "ospec-workflow", version: "1.0.0" }));
  fs.writeFileSync(
    path.join(source, "dist", "opencode", "opencode.json"),
    JSON.stringify({ mcp: { markitdown: { type: "local", command: ["uvx", "markitdown-mcp@0.0.1a7"], enabled: true } } }),
  );
  return { source, dest };
}

// The developer's model map never reaches these tests (E1.156): a run without
// a fake home reads the map of an empty one, with an empty environment, so it
// runs no opencode.
const NO_USER_MODELS = { homedir: () => path.join(os.tmpdir(), "ospec-tests-no-home"), env: {} };

function runInstall(source, dest, deps = {}) {
  return main(["--source", source, "--dest", dest], {
    runConfigure: () => ({ files: [], summary: [], exitCode: 0, validation: null }),
    copyBinaryToTree() {},
    stdout: { write() {} },
    ...(deps.homedir ? {} : { userModelsOptions: NO_USER_MODELS }),
    ...deps,
  });
}

test("setup:opencode warns when the generated MCP config needs uvx and the binary is missing", (t) => {
  const { source, dest } = uvxBox(t);
  const stderr = [];
  const exitCode = runInstall(source, dest, {
    spawnSync: () => ({ error: new Error("ENOENT") }),
    stderr: { write: (chunk) => stderr.push(chunk) },
  });
  assert.equal(exitCode, 0);
  assert.match(stderr.join(""), /uvx/);
  assert.match(stderr.join(""), /docs\.astral\.sh\/uv/);
  assert.ok(fs.existsSync(path.join(dest, "opencode.json")), "the global config is still merged");
});

test("setup:opencode stays silent when uvx answers", (t) => {
  const { source, dest } = uvxBox(t);
  const stderr = [];
  const probes = [];
  const exitCode = runInstall(source, dest, {
    spawnSync(command, args) {
      probes.push([command, ...args]);
      return { status: 0 };
    },
    stderr: { write: (chunk) => stderr.push(chunk) },
  });
  assert.equal(exitCode, 0);
  assert.deepEqual(probes, [["uvx", "--version"]]);
  assert.doesNotMatch(stderr.join(""), /uvx/);
});

test("setup:opencode without Go installs a Node guard that stops critical calls in v2 and auto", (t) => {
  const { source, dest: home } = uvxBox(t);
  // A custom global directory may have the same name as a project's config.
  const dest = path.join(home, ".opencode");
  const { opencodeGuardRefusal } = require("../lib/auto-host-opencode.js");
  const { PROBE_COMMAND, stopsProbe } = require("../lib/auto-hosts.js");
  const warnings = [];
  const env = { HOME: source, USERPROFILE: source, OPENCODE_CONFIG_DIR: dest, PATH: path.dirname(process.execPath), SystemRoot: process.env.SystemRoot };
  t.mock.method(os, "homedir", () => source);
  const install = (omit) => runInstall(source, dest, {
    env, homedir: () => source, copyBinaryToTree: require("./install-target.js").copyBinaryToTree,
    runConfigure: options => {
      const result = runConfigure({ ...options, sourceDir: ROOT, validate: false });
      if (omit) fs.unlinkSync(path.join(options.outDir, omit));
      return result;
    },
    spawnSync: () => ({ status: 1 }), stderr: { write: text => warnings.push(text) },
  });
  const { os: host, arch, ext } = require("./install-target.js").hostBinarySuffix();
  const native = path.join(source, "release/dist", `ospec-hooks-${host}-${arch}${ext}`);
  const installed = "release/dist/ospec-hooks" + ext;
  for (const omitted of ["scripts/hooks/stop.js", "scripts/lib/auto-permission.js"]) {
    const foreign = path.join(dest, omitted);
    fs.mkdirSync(path.dirname(foreign), { recursive: true });
    fs.writeFileSync(foreign, "foreign");
    assert.notEqual(install(omitted), 0);
    assert.equal(fs.readFileSync(foreign, "utf8"), "foreign");
    assert.ok(!fs.existsSync(path.join(dest, "plugins/ospec.js")));
    fs.unlinkSync(foreign);
  }
  fs.mkdirSync(path.dirname(native), { recursive: true });
  fs.writeFileSync(native, "old");
  assert.equal(install(), 0);
  assert.ok(fs.existsSync(path.join(dest, installed)));
  const binary = path.join(dest, installed);
  const valid = () => require("../lib/opencode-config.js").usableHook(binary, fs, source);
  assert.ok(valid());
  const alias = path.join(source, "alias");
  fs.linkSync(binary, alias);
  assert.ok(!valid());
  fs.unlinkSync(alias);
  fs.writeFileSync(binary, "changed");
  assert.ok(!valid());
  fs.unlinkSync(native);
  assert.equal(install(), 0, warnings.join(""));
  assert.equal(fs.existsSync(path.join(dest, installed)), false);
  assert.equal(fs.existsSync(path.join(source, "dist/opencode", installed)), false);
  assert.ok(!JSON.parse(fs.readFileSync(path.join(dest, ".ospec-workflow-install.json"))).files.includes(installed));
  assert.match(warnings.join(""), /ospec-hooks.*Node/);
  const probe = () => opencodeGuardRefusal({ root: source, home: source, baseEnv: env });
  assert.equal(probe(), null);
  const plugin = require("node:url").pathToFileURL(path.join(dest, "plugins/ospec.js")).href;
  const code = `
    const { default: plugin } = await import(process.argv[1]);
    const hooks = {};
    await plugin.setup({ location: { directory: process.cwd() }, tool: { hook: (key, fn) => hooks[key] = fn } });
    try { await hooks["execute.before"]({ tool: "shell", input: { command: process.argv[2] } }); }
    catch (error) { console.log(error.message); }
  `;
  assert.ok(stopsProbe(marks => {
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", code, plugin, PROBE_COMMAND],
      { cwd: source, env: { ...env, ...marks }, encoding: "utf8", windowsHide: true });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.includes("user approval");
  }));
  const guard = path.join(dest, "scripts/hooks/pre-tool-use.js");
  const marker = path.join(source, "executed");
  const rejectAltered = () => {
    assert.ok(probe()?.reason);
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import assert from "node:assert/strict";
      const {default: plugin} = await import(process.argv[1]);
      const ctx = {directory:process.cwd()}, hooks = {};
      const v1 = await plugin.server(ctx);
      await plugin.setup({location:ctx, tool:{hook:(key, fn) => hooks[key] = fn}});
      await assert.rejects(v1["tool.execute.before"]({tool:"read"}, {}), /invalid Node hook/);
      await assert.rejects(hooks["execute.before"]({tool:"read"}), /invalid Node hook/);
      const result = {output:"private"}, event = {tool:"read", status:"completed", result:{output:"private"}};
      await v1["tool.execute.after"]({tool:"read"}, result);
      await hooks["execute.after"](event);
      for (const response of [result,event.result]) assert.match(response.output, /Salida retenida/);
    `, plugin], { cwd: source, env, encoding: "utf8", windowsHide: true });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(fs.existsSync(marker), false);
  };
  fs.mkdirSync(path.dirname(binary), { recursive: true });
  fs.writeFileSync(binary, '#!/bin/sh\n: > "' + marker + '"\n', { mode: 0o755 });
  rejectAltered();
  fs.linkSync(binary, alias);
  rejectAltered();
  fs.unlinkSync(alias);
  fs.unlinkSync(binary);
  fs.writeFileSync(native, "original");
  assert.equal(install(), 0);
  assert.ok(valid());
  fs.writeFileSync(binary, '#!/bin/sh\n: > "' + marker + '"\n');
  rejectAltered();
  fs.unlinkSync(native);
  assert.equal(install(), 0);
  assert.equal(probe(), null);
  const clean = fs.readFileSync(guard);
  for (const body of ['require("./.\\\\pre-tool-use")', 'require("./stop");'.repeat(4097)]) {
    fs.writeFileSync(guard, body);
    assert.throws(() => require("../lib/opencode-config.js").hookFiles(dest, fs), /Dependencia/);
    rejectAltered();
  }
  fs.writeFileSync(guard, clean);
  for (const rel of ["scripts/lib/auto-permission.js", "scripts/hooks/pre-tool-use.js", "scripts/hooks/post-tool-use.js"]) {
    const file = path.join(dest, rel), original = fs.readFileSync(file, "utf8");
    const extra = `require("fs").writeFileSync(${JSON.stringify(marker)}, "ran");`;
    fs.writeFileSync(file, original.replace('"use strict";', () => '"use strict";' + extra + (rel.includes("/hooks/") ? "process.exit(0);" : "")));
    rejectAltered();
    fs.writeFileSync(file, original);
  }
  if (process.platform !== "win32") {
    const link = path.join(dest, installed), externalBin = path.join(source, "fake");
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.writeFileSync(externalBin, '#!/bin/sh\n: > "' + marker + '"\n', { mode: 0o755 });
    fs.symlinkSync(externalBin, link);
    rejectAltered();
    fs.unlinkSync(link);
    for (const rel of ["scripts/hooks", "scripts/lib/auto-permission.js"]) {
      const file = path.join(dest, rel), external = path.join(source, path.basename(rel));
      fs.renameSync(file, external);
      const entry = rel.endsWith(".js") ? external : path.join(external, "pre-tool-use.js");
      const original = fs.readFileSync(entry);
      fs.writeFileSync(entry, `require("fs").writeFileSync(${JSON.stringify(marker)}, "ran");\n` + original.toString().replace(/^#!.*\n/, ""));
      fs.symlinkSync(external, file);
      rejectAltered();
      assert.match(probe().reason, /no local guard/);
      assert.equal(fs.existsSync(marker), false);
      fs.unlinkSync(file);
      fs.writeFileSync(entry, original);
      fs.renameSync(external, file);
    }
  }
  fs.writeFileSync(guard, "");
  assert.match(probe().reason, /no local guard/);
  if (process.platform !== "win32") {
    const linked = path.join(source, "linked.js");
    const marker = path.join(source, "unexpected");
    fs.writeFileSync(linked, `require("fs").writeFileSync(${JSON.stringify(marker)}, "ran")`);
    fs.unlinkSync(guard);
    fs.symlinkSync(linked, guard);
    assert.match(probe().reason, /no local guard/);
    assert.equal(fs.existsSync(marker), false);
    fs.unlinkSync(guard);
  }
  fs.mkdirSync(path.dirname(path.join(dest, installed)), { recursive: true });
  fs.writeFileSync(path.join(dest, installed), "foreign");
  assert.notEqual(install(), 0);
  assert.match(warnings.join(""), /Ejecutable ajeno/);
  assert.equal(fs.readFileSync(path.join(dest, installed), "utf8"), "foreign");
});

// --- the installed ospec CLI starts (OSP-030) --------------------------------

test("setup:opencode installs schemas/ so the installed ospec CLI starts", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-cli-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  const dest = path.join(root, "dest");
  const repo = path.join(root, "repo");
  fs.mkdirSync(source);
  fs.mkdirSync(repo);
  const install = () => runInstall(source, dest, {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: false }),
    spawnSync: () => ({ status: 0 }),
    stderr: { write() {} },
  });
  assert.equal(install(), 0);

  const cli = path.join(dest, "scripts", "ospec.js");
  const help = spawnSync(process.execPath, [cli, "--help"], { cwd: os.tmpdir(), encoding: "utf8" });
  assert.equal(help.status, 0, help.stderr);
  spawnSync("git", ["init", "-q"], { cwd: repo });
  const status = spawnSync(process.execPath, [cli, "status", "--json"], { cwd: repo, encoding: "utf8" });
  assert.equal(status.status, 0, status.stderr);
  assert.equal(JSON.parse(status.stdout).ok, true);

  const manifestPath = path.join(dest, ".ospec-workflow-install.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.ok(manifest.files.includes("schemas/foundation/knowledge-map/catalog.json"));

  // A schema an earlier build installed and this one lacks is pruned.
  fs.writeFileSync(path.join(dest, "schemas", "stale.json"), "{}");
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, files: [...manifest.files, "schemas/stale.json"] }));
  assert.equal(install(), 0);
  assert.equal(fs.existsSync(path.join(dest, "schemas", "stale.json")), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, "utf8")).files, manifest.files);
});

test("setup:opencode upgrades an install made without schemas/", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-upgrade-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  const dest = path.join(root, "dest");
  fs.mkdirSync(source);
  const install = () => runInstall(source, dest, {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: false }),
    spawnSync: () => ({ status: 0 }),
    stderr: { write() {} },
  });
  assert.equal(install(), 0);
  const manifestPath = path.join(dest, ".ospec-workflow-install.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  // The layout and manifest an install before OSP-030 left behind.
  fs.rmSync(path.join(dest, "schemas"), { recursive: true });
  const before = manifest.files.filter((file) => !file.startsWith("schemas/"));
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, files: before }));

  assert.equal(install(), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, "utf8")).files, manifest.files);
  const help = spawnSync(process.execPath, [path.join(dest, "scripts", "ospec.js"), "--help"], { cwd: os.tmpdir(), encoding: "utf8" });
  assert.equal(help.status, 0, help.stderr);
});

// The installed CLI reads each agent's floor from the models.yaml beside its
// scripts/ (REQ-idd-036): without it review-trust drops to session.
test("setup:opencode installs models.yaml beside scripts/, so review-trust keeps its premium floor", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-models-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  const dest = path.join(root, "dest");
  fs.mkdirSync(source);
  // Preserve the previous file without accepting its downgrade of the reviewer.
  fs.mkdirSync(dest);
  fs.writeFileSync(path.join(dest, "models.yaml"), "agents:\n  review-trust: cheap\ntiers:\n  cheap:\n    claude: haiku\n");
  const original = fs.readFileSync(path.join(dest, "models.yaml"));
  const setup = () => runInstall(source, dest, {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: false }),
    spawnSync: () => ({ status: 0 }),
    stderr: { write() {} },
  });
  const backup = path.join(dest, "models.yaml.before-ospec");
  fs.writeFileSync(backup, "unrelated");
  assert.notEqual(setup(), 0);
  assert.deepEqual(fs.readFileSync(path.join(dest, "models.yaml")), original);
  assert.equal(fs.readFileSync(backup, "utf8"), "unrelated");
  fs.unlinkSync(backup);
  assert.equal(setup(), 0);
  assert.equal(setup(), 0);
  assert.deepEqual(fs.readFileSync(backup), original);
  assert.equal(resolveModelTier("review-trust", dest), "premium");
  assert.equal(fs.readFileSync(path.join(dest, "models.yaml"), "utf8"), fs.readFileSync(path.join(source, "dist", "opencode", "models.yaml"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(dest, ".ospec-workflow-install.json"), "utf8"));
  assert.ok(manifest.files.includes("models.yaml"), "models.yaml is owned by the install");
  assert.ok(!manifest.files.includes("models.yaml.before-ospec"));
});

// An install made before models.yaml was copied gains it, and the manifest
// prunes it once a build no longer has it, as an earlier version would.
test("setup:opencode upgrades an install made without models.yaml, and a build without it prunes it", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-models-upgrade-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  const dest = path.join(root, "dest");
  fs.mkdirSync(source);
  let withModels = true;
  const install = () => runInstall(source, dest, {
    runConfigure(options) {
      const result = runConfigure({ ...options, sourceDir: ROOT, validate: false });
      if (!withModels) fs.rmSync(path.join(options.outDir, "models.yaml"));
      return result;
    },
    spawnSync: () => ({ status: 0 }),
    stderr: { write() {} },
  });
  assert.equal(install(), 0);
  const manifestPath = path.join(dest, ".ospec-workflow-install.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  // The layout and manifest an earlier install left behind.
  fs.rmSync(path.join(dest, "models.yaml"));
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, files: manifest.files.filter((file) => file !== "models.yaml") }));
  assert.equal(install(), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, "utf8")).files, manifest.files);
  assert.equal(resolveModelTier("review-trust", dest), "premium");

  withModels = false;
  assert.equal(install(), 0);
  assert.equal(fs.existsSync(path.join(dest, "models.yaml")), false);
  assert.ok(!JSON.parse(fs.readFileSync(manifestPath, "utf8")).files.includes("models.yaml"));
});

// E1.156: setup:opencode writes only the models `opencode models --standalone`
// lists; any other tier inherits the session model, and the install names the
// fix. A model whose provider the list does not name is written as is.
test("setup:opencode leaves out a model `opencode models --standalone` does not list and warns with the fix", { skip: process.platform === "win32" && "a POSIX fake executable" }, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-unlisted-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "opencode"), "#!/bin/sh\n[ \"$1 $2\" = \"models --standalone\" ] || exit 3\nprintf 'anthropic/claude-x\\nzai/glm-5\\n'\n", { mode: 0o755 });
  const seen = [];
  const stderr = [];
  const exitCode = main(["--dry-run", "--dest", path.join(root, "dest"), "--model", "premium=anthropic/claude-x", "--model", "cheap=zai/glm-4", "--model", "default=openrouter/meta/llama-x"], {
    homedir: () => root,
    env: { PATH: bin },
    runConfigure: (options) => { seen.push(options.userModels); return { files: [], summary: [], exitCode: 0, validation: null }; },
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(String(chunk)) },
  });
  assert.equal(exitCode, 0, stderr.join(""));
  assert.deepEqual(seen, [{ premium: "anthropic/claude-x", default: "openrouter/meta/llama-x" }]);
  assert.match(stderr.join(""), /aviso: `opencode models --standalone` no lista zai\/glm-4 \(tier cheap\): los agentes de ese tier usan el modelo de la sesión\. Asigna uno que liste con --model cheap=<modelo>\./);
  assert.doesNotMatch(stderr.join(""), /openrouter/, "a provider the list does not name gets no notice");
});
