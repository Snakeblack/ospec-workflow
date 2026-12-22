"use strict";

// Opt-in acceptance test with a real Codex CLI, a local catalog and no login.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const { buildCodexMarketplace } = require("./codex-marketplace.js");
const { findCodexBin, resolveCodexInvocation } = require("./install-codex.js");

function waitSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function removeInstalled(plugin, installed, version, platform = process.platform, wait = waitSync) {
  const remove = () => plugin("remove", "ospec-workflow@ospec-tools");
  for (let delay = 1000; ; delay *= 2) {
    try {
      remove();
      return;
    } catch (error) {
      if (delay > 8000 || platform !== "win32" || !/failed to detach plugin cache entry\b.*\(os error 5\)/.test(error.stderr)) throw error;
      wait(delay);
      const entries = installed();
      if (entries.length !== 1 || entries[0].enabled !== true || entries[0].version !== version) throw error;
    }
  }
}

function withCleanup(run, cleanup) {
  try {
    run();
  } catch (error) {
    try {
      cleanup();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], "Smoke and cleanup failed");
    }
    throw error;
  }
  cleanup();
}

function smoke() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec codex ñ "));
  const out = path.join(temp, "marketplace");
  const source = path.resolve(__dirname, "../..");
  withCleanup(() => {
    buildCodexMarketplace({ out, localRuntime: process.execPath });
    const bin = findCodexBin();
    assert.ok(bin, "Missing Codex CLI");
    for (const existing of [false, true]) {
      const home = path.join(temp, existing ? "managed home" : "clean");
      const root = path.join(home, "profile");
      fs.mkdirSync(root, { recursive: true });
      const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: root };
      const opts = { cwd: home, env, encoding: "utf8", timeout: 60000 };
      const router = path.join(root, "AGENTS.md");
      const config = path.join(root, "config.toml");
      const openspec = path.join(home, "openspec/config.yaml");
      const baseline = "baseline:\n  status: pending\n  domains_pending: []\n  domains_done: []\n  stale_domains: []\n";
      if (existing) {
        fs.mkdirSync(path.dirname(openspec));
        fs.writeFileSync(openspec, baseline);
        fs.writeFileSync(router, "My own instructions\n");
        fs.writeFileSync(config, '# user\n[plugins."other@other"]\nenabled=false\n');
      }
      const plugin = (...args) => {
        const cmd = resolveCodexInvocation(bin, ["plugin", ...args]);
        return execFileSync(cmd.command, cmd.args, opts);
      };
      const installed = () => JSON.parse(plugin("list", "--marketplace", "ospec-tools", "--json"))
        .installed.filter(p => p.pluginId === "ospec-workflow@ospec-tools");
      let version;
      for (const options of [["--marketplace", out], [], ["--no-sdd"]]) {
        execFileSync(process.execPath, [path.join(__dirname, "install-codex.js"), "--no-engram", "--source", source,
          ...options], opts);
        const entries = installed();
        assert.equal(entries.length, 1);
        assert.equal(entries[0].enabled, true);
        assert.equal(fs.existsSync(path.join(home, ".agents/skills/idd/SKILL.md")), false);
        version = entries[0].version;
        const dir = path.join(root, "plugins/cache/ospec-tools/ospec-workflow", version);
        assert.equal(fs.readdirSync(path.join(dir, "skills")).some(name => name.startsWith("sdd-") || name === "commands"), false);
        const configHooks = JSON.parse(fs.readFileSync(path.join(dir, "hooks/hooks.json"), "utf8"));
        const hook = configHooks.hooks.SessionStart[0].hooks[0];
        const windows = process.platform === "win32";
        const args = windows
          ? ["-NoProfile", "-NonInteractive", "-Command", hook.commandWindows.replaceAll("${PLUGIN_ROOT}", "${env:PLUGIN_ROOT}")]
          : ["-c", hook.command];
        const response = execFileSync(windows ? "powershell.exe" : "/bin/sh", args, {
          ...opts, input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: home }),
          env: { ...env, PLUGIN_ROOT: dir, PLUGIN_DATA: path.join(root, "plugins/data/ospec-workflow-ospec-tools") },
        });
        const output = JSON.parse(response).hookSpecificOutput;
        assert.equal(output.hookEventName, "SessionStart");
        assert.match(output.additionalContext, /bin\/ospec-agent/);
        assert.match(output.additionalContext, /## IDD by default/);
        assert.doesNotMatch(output.additionalContext, /\bsdd\b/i);
        assert.doesNotMatch(output.additionalContext, /\[ospec error\]/i);
      }
      removeInstalled(plugin, installed, version);
      assert.deepEqual(installed(), []);
      assert.equal(fs.existsSync(router), existing);
      if (existing) {
        assert.equal(fs.readFileSync(openspec, "utf8"), baseline);
        assert.equal(fs.readFileSync(router, "utf8"), "My own instructions\n");
        assert.match(fs.readFileSync(config, "utf8"), /other@other/);
      }
    }
  }, () => fs.rmSync(temp, { recursive: true, force: true }));
}
if (require.main === module) smoke();
module.exports = { removeInstalled, withCleanup };
