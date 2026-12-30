"use strict";

// E1.7 (b) ospec doctor for the hosts other than Claude Code
// (openspec/specs/idd/spec.md, REQ-idd-019): Codex, Cursor, Antigravity,
// OpenCode, GitHub Copilot CLI and VS Code. Every known installation failure is
// reported with its cause and action, and the doctor writes nothing.

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { DOCTOR_TARGETS, runDoctor } = require("./ospec-doctor.js");
const { modelsCheck } = require("./ospec-doctor-hosts.js");

const BEGIN = "<!-- ospec-workflow:router:begin -->";
const END = "<!-- ospec-workflow:router:end -->";
const ROUTER = "# ospec-workflow\n\nIDD by default.\n";
const SKILL = "---\nname: idd\n---\n\n`ospec` below means `/home/dev/.cursor/bin/ospec`.\n";

function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// A simulated POSIX PATH splits off a Windows drive letter. Keep its
// rooted paths on the temporary volume even with a different checkout drive.
test.beforeEach(t => {
  if (process.platform !== "win32") return;
  const cwd = process.cwd();
  process.chdir(os.tmpdir());
  t.after(() => process.chdir(cwd));
});

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === "string" || Buffer.isBuffer(content) ? content : `${JSON.stringify(content, null, 2)}\n`);
}

function treeDigest(dir) {
  const hash = crypto.createHash("sha256");
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      hash.update(path.relative(dir, full));
      if (entry.isDirectory()) walk(full);
      else hash.update(fs.readFileSync(full));
    }
  };
  walk(dir);
  return hash.digest("hex");
}

// A minimal ELF64 image with a program header for the injected launcher.
const elf = Buffer.alloc(128);
elf.set([127, 69, 76, 70, 2, 1, 1]);
elf.set([2, 0, 62, 0, 1], 16);
elf[32] = 64;
elf.set([64, 0, 56, 0, 1], 52);
elf.set([1, 0, 0, 0, 5], 64);

function makeSpawn({ commands = {} } = {}) {
  const calls = [];
  const spawn = (bin, args, options) => {
    if (args[1]?.startsWith("process.execve(")) [bin, ...args] = args.slice(3);
    const key = [bin, ...args].join(" ");
    calls.push(key);
    if (args[0] === "--version" && path.basename(bin).startsWith("opencode")) return { status: 0, stdout: "2.5.1" };
    if (options?.env?.OSPEC_AUTO_SESSION) return guardAnswer(options);
    if (bin === "git" && args[0] === "check-ignore") return { status: 0, stdout: "", stderr: "" };
    if (Object.hasOwn(commands, key)) return { status: 0, stdout: "", stderr: "", ...commands[key] };
    return { error: Object.assign(new Error(`spawn ${bin} ENOENT`), { code: "ENOENT" }) };
  };
  spawn.calls = calls;
  return spawn;
}

// Where each installer leaves its files (scripts/configure/install-*.js).
const LAYOUTS = {
  codex: { root: [".codex"], runtime: "ospec-workflow/scripts/ospec.js", router: "AGENTS.md", hooks: "hooks.json", sdd: "agents/sdd-explore.toml", skills: [".agents", "skills"] },
  cursor: { root: [".cursor"], runtime: "scripts/ospec.js", router: "rules/ospec-router.mdc", hooks: "hooks.json", sdd: "agents/sdd-explore.md" },
  antigravity: { root: [".gemini", "config", "plugins", "ospec-workflow"], runtime: "scripts/ospec.js", router: "rules/ospec-router.instructions.md", hooks: "hooks.json", sdd: "agents/sdd-explore.agent.md" },
  opencode: { root: [".config", "opencode"], runtime: "scripts/ospec.js", router: "AGENTS.md", hooks: "plugins/ospec.js", sdd: "agents/sdd-explore.md" },
  "github-copilot": { root: [".copilot"], runtime: "scripts/ospec.js", router: "instructions/ospec-router.instructions.md", hooks: "hooks/hooks.json", sdd: "agents/sdd-explore.agent.md" },
};
const SCRIPTS = { codex: "setup:codex", cursor: "setup:cursor", antigravity: "setup:antigravity", opencode: "setup:opencode", "github-copilot": "setup:copilot", vscode: "setup:vscode" };

// The shim beside the runtime (E1.45): bin/ospec, executable, and bin/ospec.cmd.
function writeShim(runtimeFile, { executable = true } = {}) {
  const bin = path.join(path.dirname(path.dirname(runtimeFile)), "bin");
  write(path.join(bin, "ospec"), "#!/bin/sh\n");
  fs.chmodSync(path.join(bin, "ospec"), executable ? 0o755 : 0o644);
  write(path.join(bin, "ospec.cmd"), "@echo off\r\n");
}

function install(home, target, { version = "2.0.0", runtime = true, shim = runtime, executable = true, router = ROUTER, hooks = true, sdd = false, skill = SKILL } = {}) {
  const layout = LAYOUTS[target];
  const root = path.join(home, ...layout.root);
  const skills = layout.skills ? path.join(home, ...layout.skills) : path.join(root, "skills");
  write(path.join(root, ".ospec-workflow-install.json"), { version, target, installedAt: "2026-10-08T00:00:00.000Z", files: [] });
  if (runtime) write(path.join(root, layout.runtime), "// ospec CLI\n");
  if (shim) writeShim(path.join(root, layout.runtime), { executable });
  if (router !== null) {
    write(path.join(root, layout.router), target === "codex" || target === "opencode" ? `# Mine\n\n${BEGIN}\n${router.trim()}\n${END}\n` : router);
  }
  if (target === "opencode") write(path.join(root, "opencode.json"), { $schema: "https://opencode.ai/config.json" });
  if (target === "antigravity") write(path.join(root, ".antigravity-plugin", "plugin.json"), { name: "ospec-workflow", version });
  if (hooks) write(path.join(root, layout.hooks), "{}\n");
  if (hooks && target === "opencode") {
    const file = "release/dist/ospec-hooks";
    write(path.join(root, "plugins/ospec.js"), require("./target-profiles/opencode-plugin.js").PLUGIN_SOURCE);
    write(path.join(home, "bin/opencode"), elf);
    write(path.join(root, file), elf);
    write(require("./opencode-config.js").nativeReceipt(root, fs, home), { [file]: crypto.createHash("sha256").update(elf).digest("hex") });
  }
  write(path.join(root, "agents", target === "codex" ? "review-trust.toml" : "review-trust.md"), "reviewer\n");
  if (sdd) write(path.join(root, layout.sdd), "phase\n");
  if (skill !== null) write(path.join(skills, "idd", "SKILL.md"), skill);
  return root;
}

// A VS Code plugin tree as setup:vscode leaves it (dist/vscode, rendered).
function vscodeBuild(dir, { version = "2.0.0", sdd = false, skill = SKILL } = {}) {
  write(path.join(dir, ".claude-plugin", "plugin.json"), { name: "ospec-workflow", version });
  write(path.join(dir, "scripts", "ospec.js"), "// ospec CLI\n");
  writeShim(path.join(dir, "scripts", "ospec.js"));
  write(path.join(dir, "rules", "ospec-router.instructions.md"), ROUTER);
  write(path.join(dir, "hooks", "hooks.json"), "{}\n");
  write(path.join(dir, "agents", "review-trust.md"), "reviewer\n");
  if (sdd) write(path.join(dir, "agents", "sdd-explore.md"), "phase\n");
  write(path.join(dir, "skills", "idd", "SKILL.md"), skill);
  return dir;
}

function vscodeSettings(home, settings) {
  write(path.join(home, ".config", "Code", "User", "settings.json"), typeof settings === "string" ? settings : settings);
}

function setup(t) {
  return { root: tempDir(t, "ospec-doctor-project-"), home: tempDir(t, "ospec-doctor-home-") };
}

function doctor({ root, home }, options = {}) {
  return runDoctor({ root, home, env: { PATH: path.join(home, "bin") }, platform: "linux", arch: "x64", spawn: makeSpawn(), ...options });
}

function find(result, scope, id, subject) {
  return result.checks.find((check) => check.scope === scope && check.id === id && (subject === undefined || check.subject === subject));
}

function assertActionable(check, label) {
  assert.ok(check, `${label}: check missing`);
  assert.ok(check.cause, `${label}: ${check.scope}/${check.id} needs a cause`);
  assert.ok(check.action, `${label}: ${check.scope}/${check.id} needs an action`);
}

test("the doctor covers all seven hosts", () => {
  assert.deepEqual([...DOCTOR_TARGETS].sort(), ["antigravity", "claude", "codex", "cursor", "github-copilot", "opencode", "vscode"]);
});

test("OpenCode reports a complete Node fallback and flags missing hooks", async (t) => {
  const env = setup(t);
  const root = install(env.home, "opencode");
  write(path.join(root, "plugins/ospec.js"), require("./target-profiles/opencode-plugin.js").PLUGIN_SOURCE);
  const check = async () => find(await doctor(env, { platform: "win32" }), "opencode", "opencode-fallback");
  assert.equal((await check()).status, "error");
  const restore = hook => write(path.join(root, "scripts/hooks", hook + ".js"),
    fs.readFileSync(path.join(__dirname, "../hooks", hook + ".js"), "utf8"));
  // Stage only the runtime directories. The checkout manifests below are synthetic.
  for (const dir of ["scripts/hooks", "scripts/lib", "schemas"]) {
    fs.cpSync(path.join(__dirname, "../..", dir), path.join(root, dir), { recursive: true });
  }
  for (const file of ["scripts/lib/auto-permission.js", "scripts/hooks/lib/secret-redact.js"]) {
    fs.unlinkSync(path.join(root, file));
    assert.ok((await check()).cause.includes(file));
    fs.copyFileSync(path.join(__dirname, "../..", file), path.join(root, file));
  }
  fs.copyFileSync(path.join(root, "scripts/hooks/post-tool-use.js"), path.join(root, "scripts/hooks/pre-tool-use.js"));
  assert.equal((await check()).status, "error");
  restore("pre-tool-use");
  assert.equal((await check()).status, "info");
  fs.appendFileSync(path.join(root, "scripts/hooks/post-tool-use.js"), "\n// changed\n");
  assert.equal((await check()).status, "error");
  restore("post-tool-use");
  const open = fs.openSync;
  const denied = t.mock.method(fs, "openSync", (file, ...args) => {
    if (file === path.join(root, "scripts/hooks/stop.js")) throw Object.assign(new Error("denied"), { code: "EACCES" });
    return open(file, ...args);
  });
  assert.equal((await check()).status, "error");
  denied.mock.restore();
  assert.equal((await check()).status, "info");
  write(path.join(root, "scripts/hooks/pre-tool-use.js"), "");
  assert.equal((await check()).status, "error");
  write(path.join(root, "scripts/hooks/pre-tool-use.js"), '#!/usr/bin/env node\n\n"use strict";\n');
  assert.equal((await check()).status, "error");
  restore("pre-tool-use");
  write(path.join(root, "plugins/ospec.js"), "x".repeat(1024 * 1024 + 1));
  assert.equal((await check()).status, "error");
});

test("a healthy installation of each manifest host passes every host check", async (t) => {
  for (const target of Object.keys(LAYOUTS)) {
    const env = setup(t);
    install(env.home, target, { sdd: true });
    const result = await doctor(env);
    for (const id of ["install", "runtime", "markers", "router", "budget", "hooks"]) {
      assert.equal(find(result, target, id)?.status, "ok", `${target}/${id}: ${JSON.stringify(find(result, target, id))}`);
    }
    assert.equal(find(result, target, "install").detail, "2.0.0");
    assert.equal(find(result, target, "engram").status, "info", `${target}: Engram is optional`);
    assert.equal(result.exit_code, 0, target);
  }
});

// E1.45 (B5): the protocol runs the shim, so a runtime without one, or with
// one the shell cannot execute, cannot run the ospec CLI.
test("a runtime without its shim, or with a shim that cannot run, is an error", async (t) => {
  for (const target of Object.keys(LAYOUTS)) {
    const env = setup(t);
    install(env.home, target, { shim: false });
    const result = await doctor(env);
    const runtime = find(result, target, "runtime");
    assert.equal(runtime.status, "error", `${target}/runtime`);
    assertActionable(runtime, target);
    // The cause names the path with the platform's separator.
    assert.match(runtime.cause, /bin[\\/]ospec is missing/);
    assert.match(runtime.action, new RegExp(`npm run ${SCRIPTS[target]}`));
    assert.equal(result.exit_code, 1, target);

    const windows = setup(t);
    install(windows.home, target);
    fs.rmSync(path.join(windows.home, ...LAYOUTS[target].root, path.dirname(path.dirname(LAYOUTS[target].runtime)), "bin", "ospec.cmd"));
    const cmd = find(await doctor(windows, { platform: "win32" }), target, "runtime");
    assert.equal(cmd.status, "error", `${target}/runtime on Windows`);
    assert.match(cmd.cause, /bin[\\/]ospec\.cmd is missing/);
  }
});

test("a POSIX shim without the execute bit is an error", { skip: process.platform === "win32" && "Windows has no execute bit" }, async (t) => {
  const env = setup(t);
  install(env.home, "cursor", { executable: false });
  const runtime = find(await doctor(env), "cursor", "runtime");
  assert.equal(runtime.status, "error");
  assertActionable(runtime, "cursor");
  assert.match(runtime.cause, /bin[\\/]ospec is not executable/);
});

test("a missing runtime, an unrendered marker or missing hooks is an error; a missing router is a warning", async (t) => {
  for (const target of Object.keys(LAYOUTS)) {
    const env = setup(t);
    install(env.home, target, { runtime: false, hooks: false, router: null, skill: "Run `node \"__OSPEC_RUNTIME_DIR__/scripts/ospec.js\"`.\n" });
    const result = await doctor(env);
    const runtime = find(result, target, "runtime");
    assert.equal(runtime.status, "error", `${target}/runtime`);
    assertActionable(runtime, target);
    assert.match(runtime.action, new RegExp(`npm run ${SCRIPTS[target]}`));
    const markers = find(result, target, "markers");
    assert.equal(markers.status, "error", `${target}/markers`);
    assertActionable(markers, target);
    assert.match(markers.cause, /__OSPEC_RUNTIME_DIR__/);
    assert.match(markers.cause, /idd/);
    const hooks = find(result, target, "hooks");
    assert.equal(hooks.status, "error", `${target}/hooks`);
    assertActionable(hooks, target);
    const router = find(result, target, "router");
    assert.equal(router.status, target === "opencode" ? "error" : "warn", `${target}/router`);
    assertActionable(router, target);
    assert.equal(result.exit_code, 1, target);
  }
});

test("a manifest left by a stub install (version 0.0.0) is a broken installation", async (t) => {
  const env = setup(t);
  install(env.home, "github-copilot", { version: "0.0.0", runtime: false, router: null, hooks: false, skill: null });
  const result = await doctor(env);
  const check = find(result, "github-copilot", "install");
  assert.equal(check.status, "error");
  assertActionable(check, "copilot");
  assert.match(check.cause, /0\.0\.0/);
  assert.match(check.action, /npm run setup:copilot/);
  assert.equal(find(result, "github-copilot", "runtime").status, "error");
});

test("an unreadable manifest is an error", async (t) => {
  const env = setup(t);
  const root = install(env.home, "cursor");
  write(path.join(root, ".ospec-workflow-install.json"), "{ nope");
  const check = find(await doctor(env), "cursor", "install");
  assert.equal(check.status, "error");
  assertActionable(check, "cursor");
});

test("Codex: a pre-E0.4 orchestrator copy in AGENTS.md and an oversized router are warnings", async (t) => {
  const legacy = setup(t);
  const root = install(legacy.home, "codex");
  write(path.join(root, "AGENTS.md"), "# SDD Orchestrator\n\nYou coordinate phases.\n");
  const router = find(await doctor(legacy), "codex", "router");
  assert.equal(router.status, "warn");
  assertActionable(router, "codex legacy");
  assert.match(router.cause, /orchestrator/i);

  const big = setup(t);
  install(big.home, "codex", { router: `${ROUTER}${"x".repeat(4100)}\n` });
  const budget = find(await doctor(big), "codex", "budget");
  assert.equal(budget.status, "warn");
  assertActionable(budget, "codex budget");
});

test("Codex honours CODEX_HOME", async (t) => {
  const env = setup(t);
  const custom = path.join(env.home, "managed");
  install(env.home, "codex");
  fs.renameSync(path.join(env.home, ".codex"), custom);
  const result = await doctor(env, { env: { CODEX_HOME: custom } });
  assert.equal(find(result, "codex", "install").status, "ok");
});

test("OpenCode with the legacy relative instructions/*.md glob reports an error", async (t) => {
  const env = setup(t);
  const root = install(env.home, "opencode", { router: null });
  write(path.join(root, "instructions", "ospec-router.instructions.md"), ROUTER);
  write(path.join(root, "opencode.json"), { instructions: ["instructions/*.md"] });
  const result = await doctor(env);
  const router = find(result, "opencode", "router");
  assert.equal(router.status, "error");
  assert.equal(result.exit_code, 1);
  assertActionable(router, "opencode");
  assert.match(router.cause, /instructions\/\*\.md/);
});

test("VS Code: a healthy dist/vscode entry passes, in array or object form", async (t) => {
  for (const shape of ["array", "object"]) {
    const env = setup(t);
    const build = vscodeBuild(path.join(env.home, "src", "ospec-workflow", "dist", "vscode"), { sdd: true });
    vscodeSettings(env.home, { "chat.pluginLocations": shape === "array" ? [build] : { [build]: true } });
    const result = await doctor(env);
    for (const id of ["plugin-locations", "runtime", "markers", "router", "budget", "hooks"]) {
      assert.equal(find(result, "vscode", id)?.status, "ok", `${shape} vscode/${id}: ${JSON.stringify(find(result, "vscode", id))}`);
    }
    assert.equal(find(result, "vscode", "plugin-locations").detail, "2.0.0");
    assert.equal(result.exit_code, 0, shape);
  }
});

test("VS Code: several ospec entries warn; the source checkout or a missing path is an error", async (t) => {
  const env = setup(t);
  const build = vscodeBuild(path.join(env.home, "a", "dist", "vscode"));
  const other = vscodeBuild(path.join(env.home, "b", "dist", "vscode"), { version: "1.0.0" });
  const checkout = path.join(env.home, "src", "ospec-workflow");
  write(path.join(checkout, "package.json"), { name: "ospec-workflow", version: "2.0.0" });
  write(path.join(checkout, ".plugin.json"), { name: "ospec-workflow", version: "2.0.0" });
  write(path.join(checkout, "scripts", "configure", "cli.js"), "// generator\n");
  const gone = path.join(env.home, "old", "ospec-workflow", "dist", "vscode");
  vscodeSettings(env.home, `{\n  // mine\n  "chat.pluginLocations": [${[build, other, checkout, gone, path.join(env.home, "unrelated")].map((p) => JSON.stringify(p)).join(", ")}],\n}\n`);
  const result = await doctor(env);
  const checks = result.checks.filter((check) => check.scope === "vscode" && check.id === "plugin-locations");
  const duplicate = checks.find((check) => check.status === "warn");
  assertActionable(duplicate, "vscode duplicate");
  assert.match(duplicate.cause, /1\.0\.0/);
  const source = checks.find((check) => check.status === "error" && check.subject === checkout);
  assertActionable(source, "vscode source");
  assert.match(source.action, /npm run setup:vscode/);
  const missing = checks.find((check) => check.status === "error" && check.subject === gone);
  assertActionable(missing, "vscode missing");
  assert.equal(checks.some((check) => check.subject === path.join(env.home, "unrelated")), false, "other plugins are not ours");
  assert.equal(result.exit_code, 1);
});

test("VS Code: chat.agentFilesLocations pointing into the ospec plugin loads its agents twice", async (t) => {
  const env = setup(t);
  const build = vscodeBuild(path.join(env.home, "dist", "vscode"));
  vscodeSettings(env.home, { "chat.pluginLocations": [build], "chat.agentFilesLocations": { [path.join(build, "agents")]: true } });
  const check = find(await doctor(env), "vscode", "agent-files");
  assert.equal(check.status, "warn");
  assertActionable(check, "vscode agent files");
});

test("--target checks one host and a missing installation is an error", async (t) => {
  for (const target of [...Object.keys(LAYOUTS), "vscode"]) {
    const env = setup(t);
    const result = await doctor(env, { target });
    const check = result.checks.find((entry) => entry.scope === target && entry.status === "error");
    assertActionable(check, target);
    assert.match(check.action, new RegExp(`npm run ${SCRIPTS[target]}`));
    assert.equal(result.exit_code, 1, target);
  }
  const env = setup(t);
  install(env.home, "cursor");
  const only = await doctor(env, { target: "codex" });
  assert.equal(only.checks.some((check) => check.scope === "cursor"), false, "--target skips the other hosts");
});

test("from the checkout, every installed host is compared with its version", async (t) => {
  const env = setup(t);
  write(path.join(env.root, "package.json"), { name: "ospec-workflow", version: "2.1.0" });
  write(path.join(env.root, "scripts", "configure", "cli.js"), "// generator\n");
  install(env.home, "cursor", { version: "2.0.0" });
  install(env.home, "opencode", { version: "2.1.0" });
  const build = vscodeBuild(path.join(env.root, "dist", "vscode"), { version: "2.0.0" });
  vscodeSettings(env.home, { "chat.pluginLocations": [build] });
  const result = await doctor(env);
  const cursor = find(result, "checkout", "install-drift", "cursor");
  assert.equal(cursor.status, "warn");
  assertActionable(cursor, "cursor drift");
  assert.match(cursor.action, /npm run setup:cursor/);
  assert.equal(find(result, "checkout", "install-drift", "opencode").status, "ok");
  const vscode = find(result, "checkout", "install-drift", "vscode");
  assert.equal(vscode.status, "warn");
  assert.match(vscode.action, /npm run setup:vscode/);
  assert.equal(result.exit_code, 0, "drift alone is a warning");
});

test("mode sdd names every installed host without the SDD package", async (t) => {
  const env = setup(t);
  write(path.join(env.root, "idd", "config.yaml"), "mode: sdd\n");
  install(env.home, "cursor", { sdd: false });
  install(env.home, "codex", { sdd: true });
  const result = await doctor(env);
  const check = find(result, "project", "sdd-package");
  assert.equal(check.status, "error");
  assert.match(check.cause, /cursor/);
  assert.doesNotMatch(check.cause, /codex/);
  assert.match(check.action, /--with-sdd/);
});

// OpenCode 2.x loads one plugin per id: with a global ospec.js, the project's
// never loads, so the global runtime is the one that runs.
test("a project OpenCode plugin shadowed by the global one is always a warning", async (t) => {
  const repo = setup(t);
  assert.equal(find(await doctor(repo), "project", "opencode-plugin"), undefined, "no project plugin, no check");

  write(path.join(repo.root, ".opencode", "plugins", "ospec.js"), "export default { id: \"ospec\" };\n");
  assert.equal(find(await doctor(repo), "project", "opencode-plugin").status, "ok");

  const globalRoot = install(repo.home, "opencode", { version: "2.130.0" });
  fs.copyFileSync(path.join(repo.root, ".opencode", "plugins", "ospec.js"), path.join(globalRoot, "plugins", "ospec.js"));
  const shadowed = find(await doctor(repo), "project", "opencode-plugin");
  assert.equal(shadowed.status, "warn", "identical files still run the global runtime");
  assert.equal(find(await doctor(repo), "project", "opencode-fallback").status, "error");
  write(path.join(globalRoot, "release/dist/ospec-hooks"), "changed");
  assert.match(find(await doctor(repo), "opencode", "opencode-fallback").cause, /Unverified native/);
  assertActionable(shadowed, "opencode plugin");
  assert.ok(shadowed.cause.includes(path.join(globalRoot, "plugins", "ospec.js")));
  assert.match(shadowed.cause, /2\.130\.0/);
  assert.match(shadowed.action, /npm run setup:opencode/);

  const elsewhere = setup(t);
  install(elsewhere.home, "opencode");
  assert.equal(find(await doctor(elsewhere), "project", "opencode-plugin"), undefined, "a global install alone is not a project concern");
});

test("doctor checks the runtime behind a linked OpenCode plugin", async t => {
  const env = setup(t), root = install(env.home, "opencode");
  const link = path.join(root, "plugins"), target = path.join(env.root, "plugins");
  fs.renameSync(link, target);
  fs.symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
  write(path.join(env.root, "release/dist/ospec-hooks"), "untrusted");
  const check = find(await doctor(env), "opencode", "opencode-fallback");
  assert.equal(check.status, "error");
  assert.ok(check.cause.includes(fs.realpathSync(env.root)));
});

test("a repository Codex install without the IDD protocol is a warning, unless the global install provides it", async (t) => {
  const repo = setup(t);
  write(path.join(repo.root, "AGENTS.md"), `${BEGIN}\n${ROUTER}${END}\n`);
  write(path.join(repo.root, ".codex", "agents", "review-trust.toml"), "reviewer\n");
  const bare = find(await doctor(repo), "project", "codex-repo");
  assert.equal(bare.status, "warn");
  assertActionable(bare, "codex repo");
  assert.match(bare.action, /npm run setup:codex/);

  install(repo.home, "codex");
  const covered = find(await doctor(repo), "project", "codex-repo");
  assert.equal(covered.status, "info");

  const none = setup(t);
  assert.equal(find(await doctor(none), "project", "codex-repo"), undefined);
});

test("Engram is probed for each host with one shared probe of the binary", async (t) => {
  const env = setup(t);
  install(env.home, "cursor");
  install(env.home, "antigravity");
  write(path.join(env.home, ".cursor", "engram-memory-protocol.md"), "protocol\n");
  write(path.join(env.home, ".cursor", "mcp.json"), { mcpServers: { engram: {} } });
  const spawn = makeSpawn({
    commands: {
      "engram version": { stdout: "engram 1.2.3\n" },
      "engram doctor --json": { stdout: '{"status":"ok"}' },
    },
  });
  const result = await doctor(env, { spawn });
  assert.equal(find(result, "cursor", "engram").status, "ok");
  const antigravity = find(result, "antigravity", "engram");
  assert.equal(antigravity.status, "warn");
  assertActionable(antigravity, "antigravity engram");
  assert.match(antigravity.action, /engram setup antigravity-cli/);
  assert.equal(spawn.calls.filter((call) => call === "engram version").length, 1);
  assert.equal(spawn.calls.filter((call) => call === "engram doctor --json").length, 1);
  assert.equal(spawn.calls.some((call) => / setup /.test(` ${call} `)), false, "no mutating command");
});

test("the doctor writes nothing under the home directory", async (t) => {
  const env = setup(t);
  for (const target of Object.keys(LAYOUTS)) install(env.home, target, { runtime: false });
  vscodeSettings(env.home, { "chat.pluginLocations": [vscodeBuild(path.join(env.home, "dist", "vscode"))] });
  const before = treeDigest(env.home);
  await doctor(env);
  assert.equal(treeDigest(env.home), before);
});

// E1.14: the repository install carries the IDD protocol and its runtime; the
// check is ok only when the runtime the protocol names exists.
test("a repository Codex install is ok when its IDD protocol names a runtime that exists", async (t) => {
  const repo = setup(t);
  write(path.join(repo.root, "AGENTS.md"), `${BEGIN}\n${ROUTER}${END}\n`);
  write(path.join(repo.root, ".agents", "skills", "idd", "SKILL.md"), "---\nname: idd\n---\n\n`ospec` below means `.codex/ospec-workflow/bin/ospec`, run from the project root.\n");
  const missing = find(await doctor(repo), "project", "codex-repo");
  assert.equal(missing.status, "warn");
  assertActionable(missing, "codex repo runtime");
  assert.match(missing.cause, /\.codex\/ospec-workflow\/bin\/ospec/);
  assert.match(missing.action, /install:codex -- <repo>/);

  write(path.join(repo.root, ".codex", "ospec-workflow", "scripts", "ospec.js"), "// ospec CLI\n");
  writeShim(path.join(repo.root, ".codex", "ospec-workflow", "scripts", "ospec.js"));
  assert.equal(find(await doctor(repo), "project", "codex-repo").status, "ok");
});

// An install from before E1.45 names node and the script; it still runs.
test("a repository Codex install from before the shim is still recognized", async (t) => {
  const repo = setup(t);
  write(path.join(repo.root, "AGENTS.md"), `${BEGIN}\n${ROUTER}${END}\n`);
  write(path.join(repo.root, ".agents", "skills", "idd", "SKILL.md"), "---\nname: idd\n---\n\n`ospec` below means `node \".codex/ospec-workflow/scripts/ospec.js\"`, run from the project root.\n");
  write(path.join(repo.root, ".codex", "ospec-workflow", "scripts", "ospec.js"), "// ospec CLI\n");
  assert.equal(find(await doctor(repo), "project", "codex-repo").status, "ok");
});

test("Antigravity: hook-responds probes write_file guard and fails closed on missing wrapper or bad response", async (t) => {
  const env = setup(t);
  const root = install(env.home, "antigravity");
  const wrapper = path.join(root, "scripts", "hooks", "ospec-antigravity-hook.js");
  write(path.join(root, "hooks.json"), '{"ospec-pre-tool-use":{"PreToolUse":[{"matcher":"*","hooks":[{"type":"command","command":"node ospec-antigravity-hook.js pre-tool-use"}]}]}}\n');
  assert.equal(find(await doctor(env), "antigravity", "hook-responds").status, "error", "missing wrapper named by hooks.json");

  write(wrapper, "// wrapper\n");
  const okSpawn = (bin, args, opts) => {
    if (bin === "/node" && args[0] === wrapper) {
      const payload = JSON.parse(opts.input);
      assert.equal(payload.toolCall.name, "write_file");
      assert.match(payload.toolCall.args.Path, /idd[\\/]ospec-doctor-probe[\\/]state\.yaml$/);
      return { status: 0, stdout: '{"decision":"deny","reason":"blocked"}\n', stderr: "" };
    }
    return makeSpawn()(bin, args, opts);
  };
  assert.equal(find(await doctor(env, { spawn: okSpawn, execPath: "/node" }), "antigravity", "hook-responds").status, "ok");
  const badSpawn = (bin, args, opts) => (bin === "/node" && args[0] === wrapper ? { status: 0, stdout: "{}\n", stderr: "" } : makeSpawn()(bin, args, opts));
  const failed = find(await doctor(env, { spawn: badSpawn, execPath: "/node" }), "antigravity", "hook-responds");
  assert.equal(failed.status, "error");
  assertActionable(failed, "antigravity hook-responds");
});

test("Antigravity: sandbox-cli warns on enableTerminalSandbox, agentMode auto, or unreadable JSON", async (t) => {
  const env = setup(t);
  install(env.home, "antigravity");
  const settingsFile = path.join(env.home, ".gemini", "antigravity-cli", "settings.json");
  assert.equal(find(await doctor(env), "antigravity", "sandbox-cli").status, "ok");
  write(settingsFile, { agentMode: "accept-edits" });
  assert.equal(find(await doctor(env), "antigravity", "sandbox-cli").status, "ok");
  for (const raw of ['{"enableTerminalSandbox":true}', '{"agentMode":"auto"}', "{oops"]) {
    write(settingsFile, raw);
    const check = find(await doctor(env), "antigravity", "sandbox-cli");
    assert.equal(check.status, "warn", raw);
    assertActionable(check, raw);
  }
  write(path.join(env.home, ".gemini", "GEMINI.md"), "<!-- BEGIN ENGRAM MEMORY PROTOCOL -->\n");
  write(path.join(env.home, ".gemini", "config", "mcp_config.json"), { mcpServers: { engram: {} } });
  write(settingsFile, { agentMode: "accept-edits" });
  const engramSpawn = makeSpawn({ commands: { "engram version": { stdout: "engram 1.2.3\n" }, "engram doctor --json": { stdout: '{"status":"ok"}' } } });
  const warnEngram = find(await doctor(env, { spawn: engramSpawn }), "antigravity", "engram");
  assert.equal(warnEngram.status, "warn");
  assert.match(warnEngram.cause, /allow rule/);
  write(settingsFile, { agentMode: "accept-edits", permissions: { allow: ["mcp(engram/*)"] } });
  assert.equal(find(await doctor(env, { spawn: engramSpawn }), "antigravity", "engram").status, "ok");
});

test("Antigravity: doctor checks native plugin manifest, warns on legacy duplicate, and reports legacy-only layout as info", async (t) => {
  const env = setup(t);
  const pluginRoot = install(env.home, "antigravity");
  assert.equal(find(await doctor(env), "antigravity", "plugin-manifest").status, "ok");
  assert.equal(find(await doctor(env), "antigravity", "legacy-duplicate"), undefined);

  // Coexisting legacy manifest warns about duplicate load.
  write(path.join(env.home, ".gemini", "config", ".ospec-workflow-install.json"), { version: "2.0.0", target: "antigravity", files: [] });
  const dup = find(await doctor(env), "antigravity", "legacy-duplicate");
  assert.equal(dup.status, "warn");
  assertActionable(dup, "antigravity legacy-duplicate");

  // Missing .antigravity-plugin/plugin.json is an error.
  fs.rmSync(path.join(pluginRoot, ".antigravity-plugin", "plugin.json"));
  const missingManifest = find(await doctor(env), "antigravity", "plugin-manifest");
  assert.equal(missingManifest.status, "error");
  assertActionable(missingManifest, "antigravity plugin-manifest");

  // Legacy-only install keeps checks working and emits plugin-layout info.
  const legacyEnv = setup(t);
  const legacyRoot = path.join(legacyEnv.home, ".gemini", "config");
  write(path.join(legacyRoot, ".ospec-workflow-install.json"), { version: "2.0.0", target: "antigravity", files: [] });
  write(path.join(legacyRoot, "scripts", "ospec.js"), "// cli\n");
  writeShim(path.join(legacyRoot, "scripts", "ospec.js"));
  write(path.join(legacyRoot, "rules", "ospec-router.instructions.md"), ROUTER);
  write(path.join(legacyRoot, "hooks.json"), "{}\n");
  write(path.join(legacyRoot, "skills", "idd", "SKILL.md"), SKILL);
  const legacyRes = await doctor(legacyEnv);
  assert.equal(find(legacyRes, "antigravity", "install").status, "ok");
  assert.equal(find(legacyRes, "antigravity", "plugin-layout").status, "info");
  assert.match(find(legacyRes, "antigravity", "plugin-layout").detail, /setup:antigravity/);
});

// E1.156: the models of the user's map against what each host has today.
function userModels(home, text) {
  write(path.join(home, ".config", "ospec", "models.yaml"), text);
}

// Simulate the native CLI and guard at the process boundary on every OS.
function guardAnswer({ env, input }, decision = "deny", record = true) {
  const { tool_name: tool, tool_input } = JSON.parse(input);
  if (record) write(path.join(env.OSPEC_AUTO_SESSION, "permission-requests.jsonl"), JSON.stringify({ tool, input: tool_input }));
  return { status: 0, stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision } }) };
}

function fakeOpencode(t, lines = ["anthropic/claude-x", "zai/glm-5"]) {
  const dir = tempDir(t, "ospec-doctor-fake-opencode-");
  write(path.join(dir, "opencode"), elf);
  return { env: { PATH: dir }, spawn: makeSpawn({ commands: {
    [path.join(fs.realpathSync(dir), "opencode") + " models --standalone"]: { stdout: lines.join("\n") },
  } }) };
}

test("OpenCode checks the stable CLI, isolates probes and rejects shims or project executables", async t => {
  const box = setup(t), config = install(box.home, "opencode");
  const bin = path.join(box.home, "bin"), dirs = [], other = makeSpawn();
  let version = "2.0.32", decision = "deny", record = true, calls = 0;
  const listings = [];
  const spawn = (file, args, opts) => {
    if (args[1]?.startsWith("process.execve(")) [file, ...args] = args.slice(3);
    if (args[0] === "models") {
      listings.push({ file, opts });
      return { status: 0, stdout: "zai/test\n" };
    }
    if (!opts?.env?.OSPEC_AUTO_SESSION && args[0] !== "--version") return other(file, args, opts);
    dirs.push(opts.cwd);
    assert.equal(opts.shell, false);
    assert.equal(opts.env.NODE_OPTIONS, undefined);
    assert.equal(opts.env.SECRET, undefined);
    assert.notEqual(opts.cwd, box.root);
    if (args[0] === "--version") { calls++; return { status: 0, stdout: version }; }
    return guardAnswer(opts, decision, record);
  };
  const check = (PATH = bin) => doctor(box, { target: "opencode", spawn, env: { PATH, NODE_OPTIONS: "-r bad", SECRET: ["pri", "vate"].join("") } });
  const healthy = await check();
  assert.equal(healthy.exit_code, 0);
  assert.equal(find(healthy, "opencode", "opencode-version").status, "ok");
  assert.match(find(healthy, "opencode", "opencode-service").action, /--standalone/);
  assert.equal(healthy.capabilities.opencode.find(r => r.scope === "operation").value, "verified");
  version = "opencode v2.5.1\r\n";
  assert.equal(find(await check(), "opencode", "opencode-version").status, "ok");
  for (version of ["2.0.31", "1.99.0", "2.0.32-beta", "garbage"]) {
    const error = find(await check(), "opencode", "opencode-version");
    assert.equal(error.status, "error");
    assert.match(error.action, /2\.0\.32/);
  }
  version = "2.5.1";
  decision = "allow";
  assert.equal(find(await check(), "opencode", "hook-responds").status, "error");
  decision = "deny"; record = false;
  assert.equal(find(await check(), "opencode", "hook-responds").status, "error");
  assert.ok(dirs.every(dir => !fs.existsSync(dir)));
  userModels(box.home, "opencode:\n  cheap: zai/test\n");
  write(path.join(box.home, ".config/ospec/profiles.yaml"), "active: local\nprofiles:\n  local:\n    worker:\n      model: zai/test\n");
  const configured = await check();
  assert.equal(find(configured, "opencode", "models").status, "ok");
  assert.ok(find(configured, "opencode", "profile"));
  assert.equal(listings.length, 1);
  assert.equal(listings[0].file, fs.realpathSync(path.join(bin, "opencode")));
  assert.equal(listings[0].opts.env.SECRET, undefined);
  assert.equal(listings[0].opts.shell, false);
  assert.equal(listings[0].opts.cwd, listings[0].opts.env.HOME);
  write(path.join(box.root, "opencode"), elf);
  write(path.join(bin, "opencode"), "#!/bin/sh");
  calls = 0;
  for (const dir of [box.root, bin]) assert.equal(find(await check(dir), "opencode", "opencode-version").status, "error");
  write(path.join(bin, "opencode"), "\x7fELF" + "echo shim\n".repeat(12));
  assert.equal(find(await check(), "opencode", "opencode-version").status, "error");
  assert.equal(calls, 0);
  assert.equal(listings.length, 1, "a rejected CLI cannot be launched by a saved profile");
  assert.ok(fs.existsSync(path.join(config, "plugins/ospec.js")));
});

test("OpenCode accepts the npm platform link but rejects an unrelated hard link", async t => {
  const box = setup(t);
  install(box.home, "opencode");
  const modules = path.join(box.home, "node_modules/@opencode");
  const bin = path.join(modules, "cli/bin"), file = path.join(bin, "opencode");
  const exe = path.join(bin, "opencode.exe"), peer = path.join(modules, "cli-linux-" + process.arch, "bin/opencode");
  write(peer, elf);
  fs.mkdirSync(bin, { recursive: true });
  fs.linkSync(peer, exe);
  const check = async () => find(await doctor(box, { env: { PATH: bin } }), "opencode", "opencode-version");
  fs.linkSync(peer, file);
  assert.equal((await check()).status, "error");
  fs.unlinkSync(file);
  if (process.platform === "win32") {
    const cli = path.join(box.home, "node_modules/@opencode/cli-windows-x64/bin/opencode.exe");
    fs.mkdirSync(path.dirname(cli), { recursive: true });
    fs.copyFileSync(process.execPath, cli);
    fs.unlinkSync(exe);
    fs.linkSync(cli, exe);
    write(path.join(box.home, "opencode.cmd"), "@exit /b 1");
    const guard = "release/dist/ospec-hooks.exe";
    const config = path.join(box.home, ".config/opencode");
    const small = path.join(process.env.SystemRoot, "System32/where.exe");
    fs.copyFileSync(small, path.join(config, guard));
    const hash = crypto.createHash("sha256").update(fs.readFileSync(small)).digest("hex");
    write(require("./opencode-config.js").nativeReceipt(config, fs, box.home), { [guard]: hash });
    const checkWin = async PATH => {
      const spy = makeSpawn();
      const spawn = (cmd, args, options) => {
        if (cmd === exe || options?.env?.OSPEC_AUTO_SESSION) {
          assert.equal(options.shell, false);
          assert.notEqual(options.cwd, box.root);
        }
        return spy(cmd, args, options);
      };
      const result = await doctor(box, { target: "opencode", platform: "win32", env: { PATH }, spawn });
      assert.ok(!spy.calls.some(line => line.includes(".cmd")));
      assert.equal(find(result, "opencode", "hook-responds").status, "ok");
      return find(result, "opencode", "opencode-version").status;
    };
    for (const dir of [bin, box.home]) assert.equal(await checkWin(dir), "ok");
    fs.renameSync(cli, path.join(box.root, "other"));
    assert.equal(await checkWin(box.home), "error");
    fs.renameSync(bin, path.join(box.root, "moved"));
    fs.symlinkSync(path.join(box.root, "moved"), bin, "junction");
    assert.equal(await checkWin(box.home), "error");
  } else {
    fs.symlinkSync(exe, file);
    assert.equal((await check()).status, "ok");
    fs.renameSync(peer, path.join(box.root, "other"));
    assert.equal((await check()).status, "error");
  }
});

test("OpenCode probes the same absolute guard for relative roots", t => {
  const { pluginBinaries } = require("./auto-host-opencode.js");
  const box = setup(t), dir = install(box.home, "opencode");
  const plugin = path.relative(process.cwd(), path.join(dir, "plugins/ospec.js"));
  const options = { extension: "", home: box.home };
  assert.deepEqual(pluginBinaries(plugin, options), [path.join(dir, "release/dist/ospec-hooks")]);
  fs.unlinkSync(path.join(dir, "release/dist/ospec-hooks"));
  for (const part of ["scripts/hooks", "scripts/lib", "schemas"]) {
    fs.cpSync(path.join(__dirname, "../..", part), path.join(dir, part), { recursive: true });
  }
  assert.deepEqual(pluginBinaries(plugin, options), [path.join(dir, "scripts/hooks/pre-tool-use.js")]);
});

test("OpenCode pins the external interpreter instead of a sibling node shim", async t => {
  const box = setup(t), dir = install(box.home, "opencode");
  fs.unlinkSync(path.join(dir, "release/dist/ospec-hooks"));
  for (const part of ["scripts/hooks", "scripts/lib", "schemas"]) {
    fs.cpSync(path.join(__dirname, "../..", part), path.join(dir, part), { recursive: true });
  }
  const original = process.execPath;
  const interpreter = process.platform === "win32" ? original : path.join(box.home, "bin/node22");
  if (interpreter !== original) {
    write(interpreter, elf);
    write(path.join(box.home, "bin/node"), "#!/bin/sh\nexit 1");
  }
  const other = makeSpawn(), calls = [];
  const spawn = (cmd, args, opts) => {
    if (opts?.env?.OSPEC_AUTO_SESSION) calls.push([cmd, args[0], opts.cwd, opts.env.OSPEC_AUTO_SESSION]);
    return other(cmd, args, opts);
  };
  try {
    process.execPath = interpreter;
    assert.equal(find(await doctor(box, { spawn }), "opencode", "hook-responds").status, "ok");
  } finally { process.execPath = original; }
  assert.equal(calls.length, 1);
  const [[cmd, script, cwd, session]] = calls;
  assert.equal(cmd, interpreter);
  assert.equal(script, path.join(dir, "scripts/hooks/pre-tool-use.js"));
  assert.ok([cwd, session].every(f => path.isAbsolute(f) && !fs.existsSync(f)));
});

test("OpenCode rejects a relative profile before probing", async t => {
  const box = setup(t), spawn = makeSpawn();
  install(box.home, "opencode");
  const mock = t.mock.method(os, "tmpdir", () => "../relative");
  const check = find(await doctor(box, { spawn }), "opencode", "hook-responds");
  mock.mock.restore();
  assert.equal(check.status, "error");
  assert.match(check.cause, /absolute temporary directory/);
  assert.ok(!spawn.calls.some(cmd => /pre-tool-use|opencode --version/.test(cmd)));
});

test("OpenCode reports both sides of a plugin link and refuses an unresolved target", async t => {
  const box = setup(t), dir = install(box.home, "opencode");
  const targetHome = path.join(box.home, process.platform === "win32" ? "other" : "other\n\x1b");
  const dest = install(targetHome, "opencode");
  const proof = require("./opencode-config.js").nativeReceipt;
  fs.copyFileSync(proof(dest, fs, targetHome), proof(dest, fs, box.home));
  const plugins = path.join(dir, "plugins");
  fs.renameSync(plugins, plugins + "-saved");
  fs.symlinkSync(path.join(dest, "plugins"), plugins, process.platform === "win32" ? "junction" : "dir");
  const spawn = makeSpawn(), healthy = await doctor(box, { spawn });
  const result = find(healthy, "opencode", "opencode-copy");
  assert.equal(result.status, "ok");
  assert.doesNotMatch(result.detail, /[\x1b\n]/);
  assert.equal(spawn.calls.filter(s => s.endsWith(" pre-tool-use")).length, 2);
  const real = fs.realpathSync;
  for (const code of ["EACCES", "EIO"]) {
    const mock = t.mock.method(fs, "realpathSync", (file, ...rest) => {
      if (file === path.join(plugins, "ospec.js")) throw Object.assign(new Error(code), { code });
      return real(file, ...rest);
    });
    const report = await doctor(box);
    mock.mock.restore();
    assert.equal(find(report, "opencode", "opencode-copy").status, "error");
    assert.equal(find(report, "opencode", "hook-responds").status, "error");
  }
});

test("OpenCode refuses inaccessible copies and diagnoses compatibility-only conflicts", async t => {
  const box = setup(t);
  install(box.home, "opencode");
  const unavailable = path.join(box.root, ".opencode/plugin/ospec.js"), stat = fs.statSync;
  for (const code of ["EACCES", "EIO"]) {
    const mock = t.mock.method(fs, "statSync", (file, ...rest) => {
      if (file === unavailable) throw Object.assign(new Error(code), { code });
      return stat(file, ...rest);
    });
    const row = find(await doctor(box), "opencode", "hook-responds");
    mock.mock.restore();
    assert.equal(row.status, "error");
    assert.ok(row.cause.includes(unavailable));
  }
  const name = process.platform === "win32" ? "ospec-demo" : "ospec\n\x1btest";
  write(path.join(box.home, ".claude/skills", name, "SKILL.md"), "ospec");
  assert.equal(find(await doctor(box), "opencode", "opencode-compat"), undefined);
  write(path.join(box.root, ".agents/skills", name, "SKILL.md"), "ospec changed");
  const row = find(await doctor(box), "opencode", "opencode-compat");
  assert.match(row.cause, /different content/);
  assert.doesNotMatch(row.subject + row.cause, /[\n\x1b]/);
});

test("OpenCode lists all six copies and flags conflicting compatibility skills without changing them", async t => {
  const box = setup(t), custom = install(box.home, "opencode");
  const xdg = path.join(box.home, "xdg"), repo = path.join(box.root, ".opencode");
  const paths = [custom, path.join(xdg, "opencode"), repo].flatMap(dir => ["plugin", "plugins"].map(d => path.join(dir, d, "ospec.js")));
  for (const file of paths) write(file, require("./target-profiles/opencode-plugin.js").PLUGIN_SOURCE);
  write(paths[0], "throw Error('foreign')");
  write(path.join(box.home, ".claude/skills/idd/SKILL.md"), SKILL);
  write(path.join(box.root, ".agents/skills/idd/SKILL.md"), SKILL + "old");
  const before = [box.home, box.root].map(treeDigest);
  const spawn = makeSpawn();
  const result = await doctor(box, { target: "opencode", spawn, env: { XDG_CONFIG_HOME: xdg, OPENCODE_CONFIG_DIR: custom } });
  const copies = result.checks.filter(row => row.id === "opencode-copy");
  assert.deepEqual(copies.map(c => c.subject).sort(), paths.sort());
  assert.equal(copies.filter(c => c.status === "error").length, 5);
  assert.equal(spawn.calls.filter(call => call.endsWith(" pre-tool-use")).length, 1);
  assert.equal(find(result, "opencode", "hook-responds").status, "error");
  const skills = result.checks.filter(row => row.id === "opencode-compat");
  assert.deepEqual(skills.map(c => c.status), ["warn", "warn"]);
  assert.ok(skills.some(c => c.action.includes("OPENCODE_DISABLE_CLAUDE_CODE_SKILLS")));
  assert.ok(skills.some(c => c.cause.includes("different")));
  assert.deepEqual([box.home, box.root].map(treeDigest), before);
});

test("OpenCode: a model of the map that `opencode models` no longer lists is a warning with the fix", async (t) => {
  const env = setup(t);
  install(env.home, "opencode");
  userModels(env.home, "opencode:\n  premium: \"anthropic/claude-x#high\"\n  cheap: \"zai/glm-4\"\n");
  const bin = fakeOpencode(t);
  const result = await doctor(env, bin);
  const warn = find(result, "opencode", "models", "cheap");
  assertActionable(warn, "opencode models");
  assert.equal(warn.status, "warn");
  assert.match(warn.cause, /`opencode models --standalone` no longer lists zai\/glm-4, the OpenCode model of tier cheap/);
  assert.match(warn.action, /npm run setup:opencode -- --model cheap=<new>/);
  assert.equal(find(result, "opencode", "models", "premium"), undefined, "a listed model with a variant passes");
  assert.equal(result.exit_code, 0, "a warning never fails the doctor");

  userModels(env.home, "opencode:\n  premium: \"zai/glm-5\"\n");
  const healthy = await doctor(env, bin);
  assert.equal(find(healthy, "opencode", "models").status, "ok");
});

// Before `opencode auth login` the list holds only the free opencode/* models,
// so it says nothing of the providers the user has not configured yet.
test("OpenCode: a model whose provider the list does not name is an info per tier with the fix, and no ok", async (t) => {
  const env = setup(t);
  install(env.home, "opencode");
  userModels(env.home, "opencode:\n  premium: \"anthropic/claude-x#high\"\n  default: \"opencode/free-a\"\n  cheap: \"opencode/gone\"\n  session: glm-local\n");
  const bin = fakeOpencode(t, ["opencode/free-a", "opencode/free-b"]);
  const result = await doctor(env, bin);
  const models = result.checks.filter((check) => check.scope === "opencode" && check.id === "models");
  assert.deepEqual(Object.fromEntries(models.map((check) => [check.subject, check.status])), { premium: "info", cheap: "warn", session: "info" });
  assert.equal(models.length, 3, "the default tier is listed, and no ok");
  const premium = find(result, "opencode", "models", "premium");
  assert.match(premium.detail, /`opencode models --standalone` lists no model of anthropic, the provider of anthropic\/claude-x#high, the OpenCode model of tier premium, so it is not checked/);
  assert.match(premium.action, /anthropic/);
  assert.match(premium.action, /opencode auth login/);
  assert.match(find(result, "opencode", "models", "session").detail, /lists no model of glm-local, the provider of glm-local/);
  assert.match(find(result, "opencode", "models", "cheap").action, /--model cheap=<new>/);
  assert.equal(result.exit_code, 0);

  // The ok means every assigned model was checked and listed.
  userModels(env.home, "opencode:\n  premium: \"anthropic/claude-x\"\n  default: \"opencode/free-a\"\n");
  const partial = await doctor(env, bin);
  assert.deepEqual(partial.checks.filter((check) => check.scope === "opencode" && check.id === "models").map((check) => check.status), ["info"]);
});

test("OpenCode: output without a <provider>/<model> line is no list, so the map is not checked", async (t) => {
  const env = setup(t);
  install(env.home, "opencode");
  userModels(env.home, "opencode:\n  cheap: \"zai/glm-4\"\n");
  const bin = fakeOpencode(t, ["Database migration complete.", "no-provider", "/no-provider"]);
  const result = await doctor(env, bin);
  const models = result.checks.filter((check) => check.scope === "opencode" && check.id === "models");
  assert.deepEqual(models.map((check) => check.status), ["info"]);
  assert.match(models[0].detail, /`opencode models --standalone` listed no models; the models of the map are not checked/);
});

test("a host that cannot list its models is an info, and a host with no model in the map is not checked", async (t) => {
  const env = setup(t);
  for (const target of ["opencode", "codex", "cursor", "github-copilot"]) install(env.home, target);
  userModels(env.home, "opencode:\n  cheap: \"zai/glm-4\"\ncodex:\n  premium: \"gpt-sol\"\ncursor:\n  cheap: composer\n");
  const result = await doctor(env, { env: {} });
  assert.equal(find(result, "opencode", "models").status, "info");
  assert.match(find(result, "opencode", "models").detail, /`opencode models --standalone` cannot run: opencode is not on the PATH/);
  for (const target of ["codex", "cursor"]) {
    assert.equal(find(result, target, "models").status, "info", target);
    assert.match(find(result, target, "models").detail, /does not list its models from its CLI/);
  }
  assert.equal(find(result, "github-copilot", "models"), undefined);

  // On Windows, an npm shim is never started without a shell.
  const shim = tempDir(t, "ospec-doctor-shim-");
  write(path.join(shim, "opencode.cmd"), "@echo off\r\n");
  const checks = [];
  const spawn = () => assert.fail("a shim must not run");
  modelsCheck("opencode", { userModels: { opencode: { cheap: "zai/glm-4" } }, env: { Path: shim }, platform: "win32", spawn }, (check) => checks.push(check));
  assert.deepEqual(checks.map((check) => check.status), ["info"]);
  assert.match(checks[0].detail, /shell shim/);
});

test("Antigravity: a model outside the aliases ospec knows is a warning with the fix", async (t) => {
  const env = setup(t);
  install(env.home, "antigravity");
  userModels(env.home, "antigravity:\n  premium: Gemini-4-Neon-High\n  default: flash_ultra\n  cheap: flash_lite\n");
  const result = await doctor(env);
  const concrete = find(result, "antigravity", "models", "premium");
  assertActionable(concrete, "antigravity concrete model");
  assert.equal(concrete.status, "warn");
  assert.match(concrete.cause, /gemini-4-neon-high, the Antigravity model of tier premium, is not one of the aliases ospec knows \(pro, inherit, flash, flash_lite\); it is not an alias either, so the agents of that tier carry no model and use the session model/);
  assert.match(concrete.action, /npm run setup:antigravity -- --model premium=<new>/);
  assert.match(find(result, "antigravity", "models", "default").cause, /flash_ultra.*Antigravity may not resolve it/);
  assert.equal(find(result, "antigravity", "models", "cheap"), undefined);
  assert.equal(result.exit_code, 0);
});

test("active profile warns on hosts without an effort field and on unlisted or non-alias models (E1.171)", async (t) => {
  const env = setup(t);
  for (const target of ["antigravity", "cursor", "codex"]) install(env.home, target);
  write(
    path.join(env.home, ".config", "ospec", "profiles.yaml"),
    "active: custom\nprofiles:\n  custom:\n    worker:\n      model: gemini-4-neon\n      effort: high\n",
  );
  const result = await doctor(env);
  assert.equal(find(result, "runtime", "profile").detail, "active: custom");

  const agyRole = find(result, "antigravity", "profile", "worker");
  assert.equal(agyRole.status, "warn");
  assertActionable(agyRole, "antigravity profile model");
  assert.match(agyRole.cause, /not an alias either/);

  for (const target of ["antigravity", "cursor"]) {
    const effortWarn = find(result, target, "profile", "effort");
    assert.equal(effortWarn.status, "warn", target);
    assertActionable(effortWarn, `${target} profile effort`);
    assert.match(effortWarn.cause, /does not support an effort field/);
  }
  assert.equal(find(result, "codex", "profile", "effort"), undefined, "Codex supports model_reasoning_effort");
  assert.equal(find(result, "codex", "profile").status, "info");
});

test("E1.172: doctor warns with subject precedence on staticOverridesLaunch hosts and recognizes GitHub Copilot reasoning-effort", async (t) => {
  const env = setup(t);
  for (const target of ["antigravity", "codex", "github-copilot", "cursor"]) install(env.home, target);

  // Inferred mode with no userModels produces no precedence warning.
  const clean = await doctor(env);
  for (const target of ["antigravity", "codex", "github-copilot", "cursor"]) {
    assert.equal(find(clean, target, "models", "precedence"), undefined, `${target} clean models`);
    assert.equal(find(clean, target, "profile", "precedence"), undefined, `${target} clean profile`);
  }

  // Static --model assignments warn on Antigravity (writable alias) and Codex, not on Cursor.
  userModels(env.home, "antigravity:\n  premium: pro\ncodex:\n  premium: gpt-sol\ncursor:\n  premium: composer\n");
  // Saved profile with model + effort warns precedence on Antigravity (writable alias) and Codex,
  // and GitHub Copilot emits no unsupported-effort warning because it supports reasoning-effort.
  write(
    path.join(env.home, ".config", "ospec", "profiles.yaml"),
    "active: custom\nprofiles:\n  custom:\n    worker:\n      effort: high\n    reviewers:\n      model: pro\n      effort: xhigh\n",
  );
  const result = await doctor(env);

  for (const target of ["antigravity", "codex"]) {
    const mPrec = find(result, target, "models", "precedence");
    assert.equal(mPrec?.status, "warn", `${target} models precedence`);
    assertActionable(mPrec, `${target} models precedence`);
    assert.match(mPrec.cause, /ceiling as well as a floor/);

    const pPrec = find(result, target, "profile", "precedence");
    assert.equal(pPrec?.status, "warn", `${target} profile precedence`);
    assertActionable(pPrec, `${target} profile precedence`);
    assert.match(pPrec.cause, /ceiling as well as a floor/);
  }

  assert.equal(find(result, "cursor", "models", "precedence"), undefined);
  assert.equal(find(result, "cursor", "profile", "precedence"), undefined);
  assert.equal(find(result, "github-copilot", "profile", "precedence"), undefined);
  assert.equal(find(result, "github-copilot", "profile", "effort"), undefined, "Copilot CLI supports reasoning-effort");
  const cursorEffort = find(result, "cursor", "profile", "effort");
  assert.equal(cursorEffort?.status, "warn");
  assert.match(cursorEffort.action, /Copilot CLI/);
});

test("Codex marketplace uses the enabled bundle in CODEX_HOME without a native manifest", async (t) => {
  const env = setup(t);
  const home = path.join(env.home, "profile");
  const opts = { env: { CODEX_HOME: home }, platform: "win32" };
  const config = path.join(home, "config.toml");
  const plugin = path.join(home, "plugins/cache/ospec-tools/ospec-workflow/2.1.0");
  const manifest = path.join(plugin, ".codex-plugin/plugin.json");
  const enabled = '[plugins."ospec-workflow@ospec-tools"]\nenabled = true\n';
  write(manifest, { name: "ospec-workflow", version: "2.1.0", hooks: "./hooks/hooks.json" });
  write(path.join(plugin, "scripts/ospec.js"), "runtime");
  writeShim(path.join(plugin, "scripts/ospec.js"));
  write(path.join(plugin, "AGENTS.md"), ROUTER);
  write(path.join(plugin, "hooks/hooks.json"), {});
  write(config, enabled.replace("true", "false"));
  assert.equal(find(await doctor(env, opts), "codex", "install"), undefined);
  write(config, enabled);
  const before = treeDigest(home);
  for (const target of [undefined, "codex"]) {
    const result = await doctor(env, { ...opts, target });
    for (const id of ["install", "runtime", "router", "hooks"]) assert.equal(find(result, "codex", id)?.status, "ok", id);
    assert.equal(find(result, "codex", "engram").status, "info");
    assert.equal(result.exit_code, 0);
  }
  assert.equal(treeDigest(home), before);
  fs.unlinkSync(path.join(plugin, "hooks/hooks.json"));
  assert.equal(find(await doctor(env, opts), "codex", "hooks").status, "error");
  write(path.join(plugin, "../2.0.0/.codex-plugin/plugin.json"), { name: "ospec-workflow", version: "2.0.0", hooks: "./hooks/hooks.json" });
  assert.equal(find(await doctor(env, opts), "codex", "install"), undefined, "ambiguous cache");
  write(path.join(plugin, "../2.0.0/.codex-plugin/plugin.json"), "{");
  write(manifest, { name: "other", version: "2.1.0" });
  assert.equal(find(await doctor(env, opts), "codex", "install"), undefined);
});

test("Codex: an inconclusive Engram hook probe is actionable and never blocks ospec", async (t) => {
  const env = setup(t);
  const root = install(env.home, "codex");
  write(path.join(root, "config.toml"), "[mcp_servers.engram]\n");
  const spawn = makeSpawn({ commands: {
    "codex --version": {}, "codex plugin list --marketplace engram": { stdout: "engram@engram\n" },
    "engram version": { stdout: "engram 3.6.1" }, "engram doctor --json": { stdout: "{}" },
    "engram hook codex-register": {}, "engram hook codex-session-end": {},
    "engram hook codex-resolve": { error: { code: "ETIMEDOUT" }, stderr: "private" },
  } });
  const result = await doctor(env, { spawn, target: "codex" });
  const check = find(result, "codex", "engram");
  assert.equal(check.status, "warn");
  assert.match(check.cause, /codex-resolve.*ETIMEDOUT/);
  assert.doesNotMatch(JSON.stringify(check), /private/);
  assert.match(check.action, /\/hooks/);
  assert.equal(result.exit_code, 0);
});

test("Windows Codex reports the Engram launcher risk separately from the store", async (t) => {
  const env = setup(t);
  const root = install(env.home, "codex");
  const plugin = path.join(root, "plugins/cache/engram/engram/0.1.5");
  write(path.join(root, "config.toml"), '[plugins."engram@engram"]\nenabled = true\n[mcp_servers.engram]\n');
  write(path.join(plugin, ".codex-plugin/plugin.json"), { name: "engram", version: "0.1.5" });
  write(path.join(plugin, "hooks/hooks.json"), { hooks: {
    UserPromptSubmit: [{ hooks: [{ commandWindows: "powershell.exe -EncodedCommand private", timeout: 2 }] }],
  } });
  const spawn = makeSpawn({ commands: {
    "codex --version": {}, "codex plugin list --marketplace engram": { error: { code: "ETIMEDOUT" } },
    "engram version": { stdout: "engram 3.6.1" }, "engram doctor --json": { error: { code: "ETIMEDOUT" } },
    "engram hook codex-register": {}, "engram hook codex-session-end": {}, "engram hook codex-resolve": {},
  } });
  const result = await doctor(env, { spawn, target: "codex", platform: "win32" });
  const check = find(result, "codex", "engram");
  assert.equal(check.status, "warn");
  assert.match(check.cause, /store diagnostic timed out/);
  assert.match(check.cause, /UserPromptSubmit.*2 s/);
  assert.doesNotMatch(JSON.stringify(check), /private/);
  assert.match(check.action, /\/hooks/);
  assert.equal(result.exit_code, 0);
});
