"use strict";

// The OpenCode host of an automatic run (E1.110, REQ-idd-031).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { GUARD_MARKS, createOpencodeHost, guardsCalls, opencodeGuardRefusal, opencodeTurnArgs, ospecPluginCopies, pluginBinaries, summarizeOpencodeTurn } = require("./auto-host-opencode.js");
const { PLUGIN_SOURCE } = require("./target-profiles/opencode-plugin.js");

const NODE_GUARD = path.join(__dirname, "..", "hooks", "pre-tool-use.js");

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
  const binary = path.join(binaryDir, "ospec-hooks");
  fs.writeFileSync(binary, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  if (path.basename(binaryDir) === "dist") trustFixture(binary);
  return plugin;
}

// The guard of the run's permission policy, and one older than it.
const guarding = `exec node "${NODE_GUARD}"`;
const answering = (decision) => `cat >/dev/null; echo '${JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision, permissionDecisionReason: "Recursive forced deletion requires user approval." } })}'`;

const lines = (...events) => events.map((event) => JSON.stringify(event)).join("\n");
const step = (sessionID) => ({ type: "step_start", sessionID, part: { type: "step-start" } });
const text = (sessionID, value) => ({ type: "text", sessionID, part: { type: "text", text: value } });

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
  assert.deepEqual([calls[0].input, calls[0].env, calls[1].args], ["Fix it.", { PATH: "/bin" }, ["session", "export", "--standalone", "ses_9"]]);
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

test("[REQ-idd-031] a run on OpenCode starts only once every ospec copy OpenCode loads stops a critical call for the user", { skip: process.platform === "win32" }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(home);
  fs.mkdirSync(root);
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };
  delete baseEnv.XDG_CONFIG_HOME;
  delete baseEnv.OPENCODE_CONFIG_DIR;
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
    ospecCopy(global, `echo '${JSON.stringify(request)}' > "$OSPEC_AUTO_SESSION/permission-requests.jsonl"\n${answering("deny")}`);
    assert.match(refusal().reason, /lets it run/);
  }
  ospecCopy(global, guarding);
  assert.equal(refusal(), null);

  // The repository's copy must stop it too, even while OpenCode applies only the global one.
  const repoPlugin = ospecCopy(path.join(root, ".opencode"), answering("ask"), { binaryDir: path.join(root, "release", "dist") });
  assert.deepEqual(ospecPluginCopies({ root, home, env: baseEnv }), [globalPlugin, repoPlugin]);
  assert.deepEqual(pluginBinaries(repoPlugin), [path.join(root, "release", "dist", "ospec-hooks")]);
  assert.match(refusal().reason, /^ospec's plugin .*repo[\\/]\.opencode[\\/]plugins[\\/]ospec\.js lets it run/);
  ospecCopy(path.join(root, ".opencode"), guarding, { binaryDir: path.join(root, "release", "dist") });
  assert.equal(refusal(), null);
  assert.deepEqual(fs.readdirSync(root).sort(), [".opencode", "release"], "the probe leaves nothing in the repository");
  const host = createOpencodeHost({ baseEnv, home, resolveExecutable: () => "/usr/bin/opencode" });
  assert.equal(host.guardRefusal(root), null);

  // OpenCode also loads OPENCODE_CONFIG_DIR, the singular plugin directory and $XDG_CONFIG_HOME/opencode.
  const custom = path.join(base, "custom");
  const customPlugin = ospecCopy(custom, answering("ask"), { pluginDir: "plugin" });
  const xdg = path.join(base, "xdg");
  const xdgPlugin = ospecCopy(path.join(xdg, "opencode"), guarding);
  const env = { ...baseEnv, OPENCODE_CONFIG_DIR: custom, XDG_CONFIG_HOME: xdg };
  assert.deepEqual(ospecPluginCopies({ root, home, env }), [xdgPlugin, customPlugin, repoPlugin]);
  assert.match(opencodeGuardRefusal({ root, home, baseEnv: env }).reason, /custom[\\/]plugin[\\/]ospec\.js lets it run/);
});

test("[REQ-idd-031] OpenCode's guard check runs the binaries a copy's plugin may run, never one on the PATH", { skip: process.platform === "win32" }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const plugin = path.join(base, "config", "plugins", "ospec.js");
  const beside = path.join(base, "config", "release", "dist", "ospec-hooks");
  fs.mkdirSync(path.dirname(beside), { recursive: true });
  fs.writeFileSync(beside, "fixture");
  trustFixture(beside);
  const above = path.join(base, "release", "dist", "ospec-hooks");
  const present = (...files) => (file) => files.includes(file);
  const same = (file) => file;
  assert.deepEqual(pluginBinaries(plugin, { exists: present(beside, above), realpath: same }), [beside]);
  assert.deepEqual(pluginBinaries(plugin, { exists: present(above), realpath: same }), []);
  assert.deepEqual(pluginBinaries(plugin, { exists: present(), realpath: same }), []);
  // Through a link, the plugin may resolve its binary from the link or from its target.
  const target = path.join(base, "other", "plugins", "ospec.js");
  const behind = path.join(base, "other", "release", "dist", "ospec-hooks");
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
  const executable = process.platform === "win32" ? "ospec-hooks.exe" : "ospec-hooks";
  fs.writeFileSync(path.join(folder, "release/dist", executable), "fixture");
  trustFixture(path.join(folder, "release/dist", executable));
  const link = (from, to) => fs.symlinkSync(from, to, process.platform === "win32" ? "junction" : "dir");
  link(path.join(target, "plugins"), path.join(folder, "plugins"));
  link(path.join(folder, "release"), path.join(target, "release"));
  assert.deepEqual(pluginBinaries(path.join(folder, "plugins/ospec.js")), []);
});

test("[REQ-idd-031] a run on OpenCode refuses a copy linked to a binary that lets the call run, or one without its own binary", { skip: process.platform === "win32" }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(root, { recursive: true });
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };
  delete baseEnv.XDG_CONFIG_HOME;
  delete baseEnv.OPENCODE_CONFIG_DIR;
  const global = path.join(home, ".config", "opencode");

  // plugins/ links to a stale install, while the binary beside the link denies.
  ospecCopy(global, guarding);
  const stale = path.join(base, "stale");
  ospecCopy(stale, answering("ask"));
  fs.rmSync(path.join(global, "plugins"), { recursive: true });
  fs.symlinkSync(path.join(stale, "plugins"), path.join(global, "plugins"));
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
  fs.rmSync(path.join(global, "plugins"));
  fs.mkdirSync(path.join(global, "plugins"));
  fs.symlinkSync(path.join(linked, "plugins", "ospec.js"), path.join(global, "plugins", "ospec.js"));
  assert.match(opencodeGuardRefusal({ root, home, baseEnv }).reason, /^ospec's plugin .*opencode[\\/]plugins[\\/]ospec\.js lets it run/);
  ospecCopy(linked, guarding);
  assert.equal(opencodeGuardRefusal({ root, home, baseEnv }), null);

  // Both names resolve to one file. Reject the unsafe name before running either.
  const marker = path.join(base, "executed");
  ospecCopy(global, ': > "' + marker + '"\n' + guarding, { pluginDir: "unused" });
  const alias = path.join(linked, "release/dist/ospec-hooks");
  fs.unlinkSync(alias);
  fs.symlinkSync(path.join(global, "release/dist/ospec-hooks"), alias);
  const refusal = opencodeGuardRefusal({ root, home, baseEnv });
  assert.equal(fs.existsSync(marker), false);
  assert.match(refusal.reason, /no local guard/);
});

test("[REQ-idd-031] a run on OpenCode refuses an ospec.js that OpenCode 2.x does not run as ospec's guard, whatever its binary answers", { skip: process.platform === "win32" }, (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-opencode-guard-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(root, { recursive: true });
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };
  delete baseEnv.XDG_CONFIG_HOME;
  delete baseEnv.OPENCODE_CONFIG_DIR;
  assert.ok(GUARD_MARKS.every((mark) => PLUGIN_SOURCE.includes(mark)), "the generated plugin holds every mark the check reads");
  const plugin = ospecCopy(path.join(home, ".config", "opencode"), guarding);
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
