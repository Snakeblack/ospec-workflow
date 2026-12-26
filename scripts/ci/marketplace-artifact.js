"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { join } = require("node:path");
const { execFileSync } = require("node:child_process");
const { spawnCliSync, resolveBinFromPath } = require("../configure/cli.js");
const { removeInstalled, withCleanup } = require("../configure/codex-marketplace-smoke.js");
const { binaryCandidates } = require("../hooks/ospec-hooks-launch.js");
const { version } = require("../../package.json");
const id = "ospec-workflow@ospec-tools";
const win = process.platform === "win32";
const json = file => JSON.parse(fs.readFileSync(file, "utf8"));
const sha256 = file => require("node:crypto").createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function tree(root) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  git("init", "-q");
  git("add", "-f", "-A");
  return git("write-tree");
}

function pack(root, commit) {
  execFileSync("tar", ["-cf", "candidate.tar", "-C", root, "."], { stdio: "inherit" });
  return { commit, version, tree: tree(root), sha256: sha256("candidate.tar"), previous: sha256("previous.tar") };
}

function extract(file, root) {
  fs.mkdirSync(root);
  execFileSync("tar", ["-xf", file, "-C", root], { stdio: "inherit" });
}

function run(bin, args, cwd, env, input) {
  const result = spawnCliSync(bin, args, { cwd, env, input, encoding: "utf8", timeout: 60000,
    stdio: [input ? "pipe" : "ignore", "pipe", "pipe"] });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Object.assign(new Error(`${bin} ${args}: ${result.stderr}`), { stderr: result.stderr });
  return result.stdout;
}

function exercise(dir, home, env, codex) {
  const runtime = { ...env, PLUGIN_DATA: join(home, "../runtime"), [codex ? "PLUGIN_ROOT" : "CLAUDE_PLUGIN_ROOT"]: dir };
  if (codex) {
    runtime.PATH = win ? join(env.SystemRoot, "System32") : join(home, "tools");
    if (!win) {
      fs.mkdirSync(runtime.PATH, { recursive: true });
      fs.symlinkSync("/usr/bin/dirname", join(runtime.PATH, "dirname"));
    }
  }
  assert.match(run(join(dir, win ? "bin/ospec.cmd" : "bin/ospec"), ["--help"], home, runtime), /ospec status/);
  const input = JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push --force origin main" } });
  const denied = (bin, ...args) => {
    const { hookSpecificOutput } = JSON.parse(run(bin, args, home, runtime, input));
    assert.equal(hookSpecificOutput.permissionDecision, "deny");
    assert.match(hookSpecificOutput.permissionDecisionReason, /force-pushing/i);
  };
  const hook = json(join(dir, "hooks/hooks.json")).hooks.PreToolUse[0].hooks[0];
  if (codex && win) denied(resolveBinFromPath("powershell.exe"), "-NoProfile", "-NonInteractive", "-Command",
    hook.commandWindows.replaceAll("${PLUGIN_ROOT}", "${env:PLUGIN_ROOT}"));
  else denied(win ? "bash" : "/bin/sh", "-c", hook.command);
  if (!codex) {
    const hooks = join(dir, "scripts/hooks");
    denied(binaryCandidates(hooks)[0], "pre-tool-use");
    denied(process.execPath, join(hooks, "pre-tool-use.js"));
  }
}

function lifecycle(temp, host, upgrade) {
  const codex = host === "codex";
  const home = join(temp, "home"), root = join(home, "." + host), market = join(temp, "catalog");
  const { PATH, SystemRoot, ComSpec, PATHEXT, TEMP, TMP } = process.env;
  const env = { PATH, SystemRoot, ComSpec, PATHEXT, TEMP, TMP, HOME: home, USERPROFILE: home,
    CODEX_HOME: root, CLAUDE_CONFIG_DIR: root, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  fs.mkdirSync(root, { recursive: true });
  const config = join(root, codex ? "config.toml" : "settings.json");
  const other = codex ? '[plugins."other@other"]\nenabled=false' : { "other@other": false };
  fs.writeFileSync(config, codex ? other + "\n" : JSON.stringify({ enabledPlugins: other }));
  const plugin = (...args) => run(resolveBinFromPath(host), ["plugin", ...args], home, env);
  const inventory = () => codex ? JSON.parse(plugin("list", "--marketplace", "ospec-tools", "--json")).installed
    : JSON.parse(plugin("list", "--json"));
  const installed = () => inventory().filter(p => (p.pluginId || p.id) === id);
  const before = inventory();
  const cache = join(root, "plugins/cache/ospec-tools/ospec-workflow");
  const manifest = codex ? ".codex-plugin/plugin.json" : ".claude-plugin/plugin.json";
  for (const previous of upgrade ? [true, false] : [false]) {
    const updating = upgrade && !previous;
    if (updating) fs.renameSync(market, join(temp, "old"));
    extract(previous ? "previous.tar" : "candidate.tar", market);
    if (!updating) plugin("marketplace", "add", market);
    plugin(codex ? "add" : updating ? "update" : "install", id);
    const entries = installed();
    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.equal(entry.enabled, true);
    const dir = codex ? join(cache, entry.version) : entry.installPath;
    const source = join(market, "plugins", codex ? "ospec-workflow-codex" : "ospec-workflow");
    assert.equal(json(join(source, manifest)).version, entry.version);
    assert.equal(json(join(dir, manifest)).version, entry.version);
    assert.equal(sha256(join(dir, "scripts/ospec.js")), sha256(join(source, "scripts/ospec.js")));
    if (previous) assert.ok(entry.version.localeCompare(version, "en", { numeric: true }) < 0);
    else assert.equal(entry.version, version);
    if (codex) assert.ok(fs.readFileSync(config, "utf8").includes(other));
    else assert.equal(json(config).enabledPlugins["other@other"], false);
    if (!previous) exercise(dir, home, env, codex);
  }
  if (codex) removeInstalled(plugin, installed, version);
  else plugin("uninstall", id);
  assert.deepEqual(installed(), []);
  plugin("marketplace", "remove", "ospec-tools");
  assert.deepEqual(inventory(), before);
  if (codex) assert.equal(fs.readFileSync(config, "utf8").trim(), other);
  else {
    assert.deepEqual(json(config).enabledPlugins, other);
    assert.ok(!json(config).extraKnownMarketplaces?.["ospec-tools"]);
    // Claude defers deletion of uninstalled versions until cache collection.
    for (const name of fs.existsSync(cache) ? fs.readdirSync(cache) : []) {
      const dir = join(cache, name);
      assert.ok(fs.statSync(join(dir, ".orphaned_at")).isFile());
      fs.rmSync(dir, { recursive: true });
    }
  }
  assert.deepEqual(fs.existsSync(cache) ? fs.readdirSync(cache) : [], []);
}

function verify(identity, install = lifecycle) {
  assert.equal(sha256("candidate.tar"), identity.sha256);
  assert.equal(sha256("previous.tar"), identity.previous);
  for (const host of ["claude", "codex"]) for (const upgrade of [false, true]) {
    const temp = fs.mkdtempSync(join(require("node:os").tmpdir(), "market-"));
    withCleanup(() => install(temp, host, upgrade), () => fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 }));
  }
  fs.writeFileSync("report.json", JSON.stringify({ ...identity, os: process.platform, result: "pass" }), { flag: "wx" });
}

function stage(identity) {
  for (const [runner, os] of Object.entries({ Linux: "linux", Windows: "win32", macOS: "darwin" })) {
    assert.deepEqual(json(`verified-${runner}/report.json`), { ...identity, os, result: "pass" });
  }
  assert.equal(sha256("packages/candidate.tar"), identity.sha256);
  extract("packages/candidate.tar", "candidate");
  assert.equal(tree("candidate"), identity.tree);
}

if (require.main === module) {
  const command = process.argv[2], commit = process.env.GITHUB_SHA;
  assert.match(commit, /^[a-f0-9]{40}$/);
  if (command === "pack") console.log("identity=" + JSON.stringify(pack("dist/claude-marketplace", commit)));
  else {
    const identity = JSON.parse(process.env.IDENTITY);
    assert.equal(identity.commit, commit);
    assert.equal(identity.version, version);
    if (command === "stage") process.chdir("artifacts");
    ({ verify, stage })[command](identity);
  }
}
module.exports = { pack, verify, stage };
