"use strict";

// The OpenCode host of an automatic run (E1.110, REQ-idd-031).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { GUARD_MARKS, createOpencodeHost, guardsCalls, opencodeGuardRefusal, opencodeTurnArgs, ospecPluginCopies, pluginBinaries, summarizeOpencodeTurn } = require("./auto-host-opencode.js");
const { PLUGIN_SOURCE } = require("./target-profiles/opencode-plugin.js");
const { resolveCli } = require("./auto-hosts.js");

const NODE_GUARD = path.join(__dirname, "..", "hooks", "pre-tool-use.js");
const windows = process.platform === "win32";
const hooks = windows ? "ospec-hooks.exe" : "ospec-hooks";

function cleanEnv(home) {
  return {
    HOME: home, USERPROFILE: home, PATH: path.dirname(process.execPath),
    ...(windows && { SystemRoot: process.env.SystemRoot }),
    DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true",
  };
}

// Windows cannot spawn a shebang. Embed each script in the native test
// executable covered by the installation receipt. Cache identical builds.
const fixtures = new Map();
function fixture(file, body) {
  if (!windows) return fs.writeFileSync(file, `#!/usr/bin/env node\n${body}\n`, { mode: 0o755 });
  if (fixtures.has(body)) return fs.writeFileSync(file, fixtures.get(body));
  const dir = os.homedir();
  fs.writeFileSync(path.join(dir, "script.js"), body);
  fs.writeFileSync(path.join(dir, "main.go"), `package main
import ("os"; "os/exec"; _ "embed")
//go:embed script.js
var script string
func main() {
  cmd := exec.Command(${JSON.stringify(process.execPath)}, append([]string{"-e", script, "--"}, os.Args[1:]...)...)
  cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
  if cmd.Run() != nil { os.Exit(1) }
}`);
  require("node:child_process").execFileSync("go", ["build", "-o", "launcher.exe", "main.go"], {
    cwd: dir, env: { ...process.env, GOTOOLCHAIN: "local", GOPROXY: "off", GOWORK: "off" },
  });
  fixtures.set(body, fs.readFileSync(path.join(dir, "launcher.exe")));
  fs.writeFileSync(file, fixtures.get(body));
}

test.beforeEach(t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "proof-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  t.mock.method(os, "homedir", () => home);
});

function trustFixture(binary) {
  const root = path.resolve(binary, "../../..");
  const proof = require("./opencode-config.js").nativeReceipt(root, fs, os.homedir());
  fs.mkdirSync(path.dirname(proof), { recursive: true });
  const sha = require("node:crypto").createHash("sha256").update(fs.readFileSync(binary)).digest("hex");
  fs.writeFileSync(proof, JSON.stringify({ ["release/dist/" + path.basename(binary)]: sha }));
}

// An ospec copy for OpenCode: its plugin in `dir`/plugins (or `plugin`), and
// the ospec-hooks binary the plugin runs beside it, a script that runs `body`.
function ospecCopy(dir, body, { pluginDir = "plugins", binaryDir = path.join(dir, "release", "dist") } = {}) {
  fs.mkdirSync(path.join(dir, pluginDir), { recursive: true });
  const plugin = path.join(dir, pluginDir, "ospec.js");
  fs.writeFileSync(plugin, PLUGIN_SOURCE);
  fs.mkdirSync(binaryDir, { recursive: true });
  const binary = path.join(binaryDir, hooks);
  fixture(binary, body);
  if (path.basename(binaryDir) === "dist") trustFixture(binary);
  return plugin;
}

// The guard of the run's permission policy, and one older than it.
const guarding = `require("node:module").runMain(${JSON.stringify(NODE_GUARD)})`;
const answering = (decision) => `require("node:fs").readFileSync(0); console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "${decision}", permissionDecisionReason: "Recursive forced deletion requires user approval." } }))`;

const lines = (...events) => events.map((event) => JSON.stringify(event)).join("\n");
const step = (sessionID) => ({ type: "step_start", sessionID, part: { type: "step-start" } });
const text = (sessionID, value) => ({ type: "text", sessionID, part: { type: "text", text: value } });

test("[REQ-idd-031] E1.148 Windows resolves only the native OpenCode npm target outside the project", () => {
  const win = path.win32;
  const root = "C:\\work";
  const prefix = "C:\\npm tools";
  const modules = win.join(prefix, "node_modules");
  const exe = win.join(modules, "@opencode", "cli", "bin", "opencode.exe");
  const files = new Set([win.join(prefix, "opencode.cmd"), win.join(modules, ".bin", "opencode.cmd"),
    "opencode.exe", "C:\\WORK\\opencode.exe", "C:\\alias\\opencode.exe", "C:\\bin\\opencode.bat"]);
  const stat = file => ({ isFile: () => files.has(file), size: 1024, nlink: 1 });
  let redirect = false;
  const image = Buffer.alloc(1024);
  const opened = [];
  const fsImpl = {
    statSync: stat, lstatSync: stat, realpathSync: file =>
      redirect && file === exe ? win.join(root, "bad.exe") : file.replace("C:\\alias", root),
    openSync: file => opened.push(file), closeSync() {},
    readSync: (fd, out, start, size, pos) => image.copy(out, start, pos, pos + size),
  };
  const resolve = pathEnv => resolveCli("opencode", { platform: "win32", root, pathEnv, fsImpl });
  assert.throws(() => resolve(prefix), /opencode\.exe.*reinstall.*@opencode\/cli/i);
  files.add(exe);
  assert.throws(() => resolve(prefix), /reinstall/);
  image.write("MZ");
  image.writeUInt32LE(80, 60);
  image.write("PE", 80);
  const direct = win.dirname(exe);
  for (const dir of [prefix, direct]) assert.throws(() => resolve(dir), /reinstall/);
  image.writeUInt16LE(0x8664, 84);
  image.writeUInt16LE(1, 86);
  image.writeUInt16LE(240, 100);
  image.writeUInt16LE(2, 102);
  image.writeUInt16LE(0x20b, 104);
  image.writeUInt32LE(4096, 120);
  image.writeUInt32LE(8192, 160);
  image.writeUInt32LE(4096, 356);
  image.writeUInt32LE(512, 360);
  image.writeUInt32LE(512, 364);
  image.writeUInt32LE(0x20000000, 380);
  assert.equal(resolve(direct), exe);
  const standalone = win.join(prefix, "standalone/opencode.exe");
  files.add(standalone);
  assert.equal(resolve(win.dirname(standalone)), standalone);
  const canonical = win.join(root, "alias");
  files.add(win.join(canonical, "opencode.exe"));
  const junction = "C:\\junction";
  const linked = { ...fsImpl, realpathSync: file => file.replace(junction, root).replace(canonical, prefix) };
  assert.throws(() => resolveCli("opencode", { platform: "win32", root: junction, pathEnv: canonical, fsImpl: linked }), /outside/);
  assert.equal(resolve(".;C:\\WORK;C:\\alias;" + prefix), exe);
  assert.equal(resolve(win.join(modules, ".bin")), exe);
  assert.deepEqual(opened, [exe, exe, exe, exe, standalone, exe, exe]);
  // npm postinstall prefers a hard link to its optional platform package.
  const source = win.join(modules, "@opencode/cli-windows-x64/bin/opencode.exe");
  files.add(source);
  let same = false;
  fsImpl.lstatSync = file => file === exe || file === source
    ? { ...stat(file), nlink: 2, dev: 1n, ino: file === exe || same ? 2n : 3n } : stat(file);
  assert.throws(() => resolve(prefix), /reinstall/);
  assert.throws(() => resolve(direct), /reinstall/);
  same = true;
  assert.equal(resolve(direct), exe);
  assert.equal(resolve(prefix), exe);
  assert.throws(() => resolve("C:\\bin"), /shell shim/);
  redirect = true;
  assert.throws(() => resolve(prefix), /reinstall/);
});

test("[REQ-idd-031] auto starts the native OpenCode CLI and exports its session without invoking npm's shim", async t => {
  const { project } = require("./test-support/ospec-cli.js");
  const { startRun } = require("./auto-conductor.js");
  const { root, git } = project(t, { checks: null });
  git("switch", "-q", "-c", "fix/example");
  const home = os.homedir(), prefix = path.join(home, "npm tools");
  const bin = windows ? path.join(prefix, "node_modules/@opencode/cli/bin") : prefix;
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(prefix, "opencode.cmd"), "@echo invoked>shim-ran\r\nexit /b 1\r\n");
  const exe = path.join(bin, windows ? "opencode.exe" : "opencode");
  fixture(exe, `
    const args = process.argv.slice(${windows ? 1 : 2});
    if (process.platform === "win32" && process.env.PATH.split(";")[0] !==
        require("node:path").dirname(require("node:fs").realpathSync.native(process.execPath))) process.exit(2);
    const prompt = require("node:fs").readFileSync(0, "utf8");
    if (args.join(" ") === "run --standalone --format json --auto" && prompt.includes("example")) {
      console.log(JSON.stringify({type:"step_start",sessionID:"ses_example"}));
    } else if (args.join(" ") === "session export --standalone ses_example") {
      console.log(JSON.stringify({info:{cost:0.25}}));
    } else process.exit(1);`);
  ospecCopy(path.join(home, ".config/opencode"), guarding);
  const baseEnv = cleanEnv(home);
  if (windows) {
    const source = path.join(prefix, "node_modules/@opencode/cli-windows-x64/bin/opencode.exe");
    fs.mkdirSync(path.dirname(source), { recursive: true });
    fs.linkSync(exe, source);
    const local = path.join(root, ".git", "node_modules/.bin");
    const external = path.join(prefix, "node_modules/.bin");
    for (const dir of [local, external]) {
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(path.join(prefix, "opencode.cmd"), path.join(dir, "opencode.cmd"));
    }
    assert.equal(resolveCli("opencode", { root, pathEnv: external }), exe);
    const global = path.join(home, ".config/opencode");
    fs.unlinkSync(path.join(global, "release/dist", hooks));
    for (const dir of ["scripts/hooks", "scripts/lib", "schemas"]) {
      fs.cpSync(path.join(__dirname, "../..", dir), path.join(global, dir), { recursive: true });
    }
    fixture(path.join(local, "node.exe"), 'require("fs").writeFileSync("node-ran", "unexpected")');
    const alias = path.join(home, "redirected");
    fs.symlinkSync(local, alias, "junction");
    baseEnv.Path = local;
    baseEnv.PATH = [alias, local, prefix].join(path.delimiter);
  } else baseEnv.PATH = [prefix, baseEnv.PATH].join(path.delimiter);
  const host = createOpencodeHost({ baseEnv, home });
  const run = await startRun({ root, host: "opencode", items: ["example"], maxTurns: 1, deps: { host } });
  assert.equal(host.resolve(root), exe);
  assert.deepEqual([run.items[0].session_id, run.items[0].cost_usd], ["ses_example", 0.25]);
  assert.equal(fs.existsSync(path.join(root, "shim-ran")), false);
  assert.equal(fs.existsSync(path.join(root, "node-ran")), false);
});

test("[REQ-idd-031] E1.148 relative XDG keeps the home guard alongside the override and project", () => {
  const home = os.homedir(), root = path.join(home, "repo");
  const env = { XDG_CONFIG_HOME: "relative", OPENCODE_CONFIG_DIR: " custom " };
  const copies = [path.join(home, ".config/opencode"), path.join(root, "custom"), path.join(root, ".opencode")]
    .map(dir => {
      fs.mkdirSync(path.join(dir, "plugins"), { recursive: true });
      const file = path.join(dir, "plugins/ospec.js");
      fs.writeFileSync(file, PLUGIN_SOURCE);
      return file;
    });
  assert.deepEqual(ospecPluginCopies({ root, home, env }), copies);
});

test("[REQ-idd-031] an OpenCode turn runs opencode run on its own server with --auto and resumes its session", () => {
  assert.deepEqual(opencodeTurnArgs(), ["run", "--standalone", "--format", "json", "--auto"]);
  assert.deepEqual(opencodeTurnArgs({ model: "opencode/big-pickle", sessionId: "ses_1" }).slice(-4), ["--model", "opencode/big-pickle", "--session", "ses_1"]);
});

test("[REQ-idd-031] OpenCode events give the session, the text of the last step and an error event as the turn's error", () => {
  const ok = summarizeOpencodeTurn(lines(step("ses_1"), text("ses_1", "Working."), { type: "step_finish", sessionID: "ses_1", part: { cost: 0.01 } }, step("ses_1"), text("ses_1", "Done.")));
  assert.deepEqual(ok, { session_id: "ses_1", final_text: "Done.", cost_usd: 0, is_error: false, quota_exhausted: false });
  const failed = summarizeOpencodeTurn(lines({ type: "error", sessionID: "ses_2", error: { type: "provider.rate-limit", message: "Rate limit exceeded" } }));
  assert.deepEqual([failed.session_id, failed.is_error, failed.error, failed.quota_exhausted], ["ses_2", true, "Rate limit exceeded", true]);
  assert.deepEqual(summarizeOpencodeTurn("").error, "no event in the transcript");
});

test("[REQ-idd-031] an OpenCode turn reads the session's cost so far from its export, and a failed export is the turn's error", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  let exportCode = 0;
  const run = async (options) => {
    calls.push(options);
    if (options.args[0] === "session") {
      return { code: exportCode, error: null, timedOut: false, aborted: false, stderr: exportCode ? "no session\n" : "", stdout: JSON.stringify({ info: { cost: 0.42 } }), wall_ms: 1 };
    }
    fs.writeFileSync(options.stdoutPath, lines(step("ses_9"), text("ses_9", "ok")));
    return { code: 0, error: null, timedOut: false, aborted: false, stderr: "", wall_ms: 3 };
  };
  const host = createOpencodeHost({ baseEnv: { PATH: "/bin", OSPEC_AUTO_RUN: "auto-1" }, resolveExecutable: () => "/usr/bin/opencode", run });
  const turn = await host.turn({ cwd: dir, prompt: "Fix it.", sessionId: "ses_9", transcriptPath: path.join(dir, "t", "1.jsonl") });
  assert.deepEqual([turn.session_id, turn.cost_usd, turn.is_error], ["ses_9", 0.42, false]);
  assert.deepEqual([calls[0].input, calls[0].env, calls[1].args], ["Fix it.", { PATH: windows ? path.dirname(fs.realpathSync.native(process.execPath)) + ";/bin" : "/bin" }, ["session", "export", "--standalone", "ses_9"]]);
  assert.deepEqual([host.name, host.reportsCost, host.reviewsActions, host.resumeCommand("ses_9")], ["opencode", true, false, "opencode --session ses_9"]);
  exportCode = 1;
  const failed = await host.turn({ cwd: dir, prompt: "x", sessionId: "ses_9", transcriptPath: path.join(dir, "2.jsonl") });
  assert.deepEqual([failed.is_error, failed.error], [true, "opencode session export failed: no session"]);
});

test("[REQ-idd-031] an OpenCode turn that exits with its error only in the events reports the exit code and that error", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = async (options) => {
    if (options.args[0] === "session") return { code: 0, error: null, timedOut: false, aborted: false, stderr: "", stdout: JSON.stringify({ info: { cost: 0 } }), wall_ms: 1 };
    fs.writeFileSync(options.stdoutPath, lines(step("ses_3"), { type: "error", sessionID: "ses_3", error: { message: "Free usage limit reached." } }));
    return { code: 1, error: null, timedOut: false, aborted: false, stderr: "", wall_ms: 2 };
  };
  const turn = await createOpencodeHost({ baseEnv: {}, resolveExecutable: () => "opencode", run }).turn({ cwd: dir, prompt: "x", sessionId: "ses_3", transcriptPath: path.join(dir, "1.jsonl") });
  assert.deepEqual([turn.is_error, turn.error, turn.quota_exhausted], [true, "exit 1 (Free usage limit reached.)", true]);
});

test("[REQ-idd-031] a run on OpenCode starts only once every ospec copy OpenCode loads stops a critical call for the user", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(home);
  fs.mkdirSync(root);
  const baseEnv = cleanEnv(home);
  const refusal = () => opencodeGuardRefusal({ root, home, baseEnv });

  const none = refusal();
  assert.match(none.reason, /^no ospec plugin of OpenCode in .*home[\\/]\.config[\\/]opencode, .*repo[\\/]\.opencode$/);
  assert.equal(none.fix, "install or update ospec in OpenCode (npm run setup:opencode), then run again");

  // An install older than the policy asks, which --auto approves.
  const global = path.join(home, ".config", "opencode");
  const globalPlugin = ospecCopy(global, answering("ask"));
  assert.match(refusal().reason, /^ospec's plugin .*home[\\/]\.config[\\/]opencode[\\/]plugins[\\/]ospec\.js lets it run, as one older than the run's permission policy does$/);
  // A denial counts only with the request the run stops for.
  ospecCopy(global, answering("deny"));
  assert.match(refusal().reason, /lets it run/);
  const command = require("./auto-hosts.js").PROBE_COMMAND;
  for (const request of [{ input: { command } }, { tool: "read", input: { command } }, { tool: "shell", input: { command, extra: true } }]) {
    ospecCopy(global, `require("node:fs").writeFileSync(process.env.OSPEC_AUTO_SESSION + "/permission-requests.jsonl", JSON.stringify(${JSON.stringify(request)}));\n${answering("deny")}`);
    assert.match(refusal().reason, /lets it run/);
  }
  ospecCopy(global, guarding);
  assert.equal(refusal(), null);

  // The repository's copy must stop it too, even while OpenCode applies only the global one.
  const repoPlugin = ospecCopy(path.join(root, ".opencode"), answering("ask"), { binaryDir: path.join(root, "release", "dist") });
  assert.deepEqual(ospecPluginCopies({ root, home, env: baseEnv }), [globalPlugin, repoPlugin]);
  assert.deepEqual(pluginBinaries(repoPlugin), [path.join(root, "release", "dist", hooks)]);
  assert.match(refusal().reason, /^ospec's plugin .*repo[\\/]\.opencode[\\/]plugins[\\/]ospec\.js lets it run/);
  ospecCopy(path.join(root, ".opencode"), guarding, { binaryDir: path.join(root, "release", "dist") });
  assert.equal(refusal(), null);
  assert.deepEqual(fs.readdirSync(root).sort(), [".opencode", "release"], "the probe leaves nothing in the repository");
  const host = createOpencodeHost({ baseEnv, home, resolveExecutable: () => "/usr/bin/opencode" });
  assert.equal(host.guardRefusal(root), null);
  fs.appendFileSync(path.join(root, "release/dist", hooks), "changed");
  assert.match(refusal().reason, /no local guard/);
  ospecCopy(path.join(root, ".opencode"), guarding, { binaryDir: path.join(root, "release", "dist") });

  // OpenCode also loads OPENCODE_CONFIG_DIR, the singular plugin directory and $XDG_CONFIG_HOME/opencode.
  const custom = path.join(base, "custom");
  const customPlugin = ospecCopy(custom, answering("ask"), { pluginDir: "plugin" });
  const xdg = path.join(base, "xdg");
  const xdgPlugin = ospecCopy(path.join(xdg, "opencode"), guarding);
  const env = { ...baseEnv, OPENCODE_CONFIG_DIR: custom, XDG_CONFIG_HOME: xdg };
  assert.deepEqual(ospecPluginCopies({ root, home, env }), [xdgPlugin, customPlugin, repoPlugin]);
  assert.match(opencodeGuardRefusal({ root, home, baseEnv: env }).reason, /custom[\\/]plugin[\\/]ospec\.js lets it run/);
});

test("[REQ-idd-031] OpenCode's guard check runs the binaries a copy's plugin may run, never one on the PATH", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const plugin = path.join(base, "config", "plugins", "ospec.js");
  const beside = path.join(base, "config", "release", "dist", hooks);
  fs.mkdirSync(path.dirname(beside), { recursive: true });
  fs.writeFileSync(beside, "fixture");
  trustFixture(beside);
  const above = path.join(base, "release", "dist", hooks);
  const present = (...files) => (file) => files.includes(file);
  const same = (file) => file;
  assert.deepEqual(pluginBinaries(plugin, { exists: present(beside, above), realpath: same }), [beside]);
  assert.deepEqual(pluginBinaries(plugin, { exists: present(above), realpath: same }), []);
  assert.deepEqual(pluginBinaries(plugin, { exists: present(), realpath: same }), []);
  // Through a link, the plugin may resolve its binary from the link or from its target.
  const target = path.join(base, "other", "plugins", "ospec.js");
  const behind = path.join(base, "other", "release", "dist", hooks);
  fs.mkdirSync(path.dirname(behind), { recursive: true });
  fs.writeFileSync(behind, "fixture");
  trustFixture(behind);
  assert.deepEqual(pluginBinaries(plugin, { exists: present(beside, behind), realpath: (file) => (file === plugin ? target : file) }), [beside, behind]);
  // One binary reached by both paths, as under a linked temporary directory, runs once.
  assert.deepEqual(pluginBinaries(plugin, { exists: present(beside, behind), realpath: (file) => (file === plugin ? target : file === beside ? behind : file) }), [beside]);
  // A directory, FIFO or unparsable answer is no plugin or no denial.
  fs.mkdirSync(path.join(base, "repo", ".opencode", "plugins", "ospec.js"), { recursive: true });
  assert.deepEqual(ospecPluginCopies({ root: path.join(base, "repo"), home: path.join(base, "home"), env: {} }), []);
});

test("[REQ-idd-031] auto rejects a redirected release directory even when both plugin paths share the binary", t => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "opencode-junction-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const folder = path.join(base, "copy"), target = path.join(base, "target");
  fs.mkdirSync(path.join(target, "plugins"), { recursive: true });
  fs.writeFileSync(path.join(target, "plugins/ospec.js"), PLUGIN_SOURCE);
  fs.mkdirSync(path.join(folder, "release/dist"), { recursive: true });
  const executable = hooks;
  fs.writeFileSync(path.join(folder, "release/dist", executable), "fixture");
  trustFixture(path.join(folder, "release/dist", executable));
  const link = (from, to) => fs.symlinkSync(from, to, process.platform === "win32" ? "junction" : "dir");
  link(path.join(target, "plugins"), path.join(folder, "plugins"));
  link(path.join(folder, "release"), path.join(target, "release"));
  assert.deepEqual(pluginBinaries(path.join(folder, "plugins/ospec.js")), []);
});

test("[REQ-idd-031] a run on OpenCode refuses a copy linked to a binary that lets the call run, or one without its own binary", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(root, { recursive: true });
  const baseEnv = cleanEnv(home);
  const global = path.join(home, ".config", "opencode");

  // plugins/ links to a stale install, while the binary beside the link denies.
  ospecCopy(global, guarding);
  const stale = path.join(base, "stale");
  ospecCopy(stale, answering("ask"));
  fs.rmSync(path.join(global, "plugins"), { recursive: true });
  fs.symlinkSync(path.join(stale, "plugins"), path.join(global, "plugins"), windows ? "junction" : "dir");
  assert.match(opencodeGuardRefusal({ root, home, baseEnv }).reason, /^ospec's plugin .*home[\\/]\.config[\\/]opencode[\\/]plugins[\\/]ospec\.js lets it run/);
  // And the other way round: the target's binary denies, the link's asks.
  ospecCopy(stale, guarding);
  ospecCopy(global, answering("ask"), { pluginDir: "unused" });
  assert.match(opencodeGuardRefusal({ root, home, baseEnv }).reason, /lets it run/);
  ospecCopy(global, guarding, { pluginDir: "unused" });
  assert.equal(opencodeGuardRefusal({ root, home, baseEnv }), null);

  // A copy without a local guard cannot rely on PATH.
  const bin = path.join(base, "bin");
  ospecCopy(path.join(base, "path-install"), guarding, { binaryDir: bin });
  fs.mkdirSync(path.join(root, ".opencode", "plugins"), { recursive: true });
  fs.writeFileSync(path.join(root, ".opencode", "plugins", "ospec.js"), PLUGIN_SOURCE);
  const onPath = { ...baseEnv, PATH: `${bin}${path.delimiter}${baseEnv.PATH}` };
  assert.match(opencodeGuardRefusal({ root, home, baseEnv: onPath }).reason, /^ospec's plugin .*repo[\\/]\.opencode[\\/]plugins[\\/]ospec\.js has no local guard$/);
  fs.rmSync(path.join(root, ".opencode"), { recursive: true });

  // A linked ospec.js counts the binary beside its target too.
  const linked = path.join(base, "linked");
  ospecCopy(linked, answering("ask"));
  fs.unlinkSync(path.join(global, "plugins"));
  fs.mkdirSync(path.join(global, "plugins"));
  try {
    fs.symlinkSync(path.join(linked, "plugins", "ospec.js"), path.join(global, "plugins", "ospec.js"));
  } catch (error) {
    if (!windows || error.code !== "EPERM") throw error;
    fs.rmdirSync(path.join(global, "plugins"));
    fs.symlinkSync(path.join(linked, "plugins"), path.join(global, "plugins"), "junction");
  }
  assert.match(opencodeGuardRefusal({ root, home, baseEnv }).reason, /^ospec's plugin .*opencode[\\/]plugins[\\/]ospec\.js lets it run/);
  ospecCopy(linked, guarding);
  assert.equal(opencodeGuardRefusal({ root, home, baseEnv }), null);

  // Both names resolve to one file. Reject the unsafe name before running either.
  const marker = path.join(base, "executed");
  ospecCopy(global, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "");\n${guarding}`, { pluginDir: "unused" });
  const alias = path.join(linked, "release/dist", hooks);
  fs.unlinkSync(alias);
  try {
    fs.symlinkSync(path.join(global, "release/dist", hooks), alias);
  } catch (error) {
    if (!windows || error.code !== "EPERM") throw error;
    fs.rmdirSync(path.dirname(alias));
    fs.symlinkSync(path.join(global, "release/dist"), path.dirname(alias), "junction");
  }
  const refusal = opencodeGuardRefusal({ root, home, baseEnv });
  assert.equal(fs.existsSync(marker), false);
  assert.match(refusal.reason, /no local guard/);
});

test("[REQ-idd-031] a run on OpenCode refuses an ospec.js that OpenCode 2.x does not run as ospec's guard, whatever its binary answers", (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(root, { recursive: true });
  const baseEnv = cleanEnv(home);
  assert.ok(GUARD_MARKS.every((mark) => PLUGIN_SOURCE.includes(mark)), "the generated plugin holds every mark the check reads");
  const plugin = ospecCopy(path.join(home, ".config", "opencode"), guarding);
  assert.equal(guardsCalls(plugin), true);
  fs.writeFileSync(plugin, PLUGIN_SOURCE.replace(/\r?\n/g, "\r\n"));
  assert.equal(guardsCalls(plugin), true);
  fs.writeFileSync(plugin, PLUGIN_SOURCE.replace('ctx.tool.hook("execute.before", async (event) => {', '$& return;'));
  assert.equal(guardsCalls(plugin), false);
  // An older plugin without OpenCode 2.x's entry point, or a stub.
  fs.writeFileSync(plugin, PLUGIN_SOURCE.replace("setup: setupOspecWorkflow", ""));
  assert.match(opencodeGuardRefusal({ root, home, baseEnv }).reason, /^ospec's plugin .*ospec\.js is not one OpenCode 2\.x runs as a guard$/);
  fs.writeFileSync(plugin, "export default { id: \"ospec\" };\n");
  assert.match(opencodeGuardRefusal({ root, home, baseEnv }).reason, /is not one OpenCode 2\.x runs as a guard$/);
  fs.writeFileSync(plugin, PLUGIN_SOURCE);
  assert.equal(opencodeGuardRefusal({ root, home, baseEnv }), null);
});
