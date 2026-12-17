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
  // A models.yaml ospec did not install is replaced, as any file in the paths it syncs.
  fs.mkdirSync(dest);
  fs.writeFileSync(path.join(dest, "models.yaml"), "agents:\n  review-trust: cheap\ntiers:\n  cheap:\n    claude: haiku\n");
  const exitCode = runInstall(source, dest, {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: false }),
    spawnSync: () => ({ status: 0 }),
    stderr: { write() {} },
  });
  assert.equal(exitCode, 0);
  assert.equal(resolveModelTier("review-trust", dest), "premium");
  assert.equal(fs.readFileSync(path.join(dest, "models.yaml"), "utf8"), fs.readFileSync(path.join(source, "dist", "opencode", "models.yaml"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(dest, ".ospec-workflow-install.json"), "utf8"));
  assert.ok(manifest.files.includes("models.yaml"), "models.yaml is owned by the install");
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
