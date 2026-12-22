"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PLUGIN_ID } = require("./claude-router.js");
const { plainRoot } = require("./test-support/ospec-cli.js");

function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function fixture(t) {
  const home = plainRoot(t);
  const root = path.join(home, "project");
  const config = path.join(home, "custom");
  const local = path.join(root, ".claude", "settings.local.json");
  const env = { CLAUDE_CONFIG_DIR: config, PATH: process.env.PATH };
  fs.mkdirSync(root);
  write(path.join(config, "settings.json"), { enabledPlugins: { [PLUGIN_ID]: true } });
  return { home, root, config, local, env };
}

test("[REQ-idd-019] doctor identifies disabling settings without exposing other env values", async (t) => {
  const { runDoctor } = require("./ospec-doctor.js");
  const { home, root, config, local, env } = fixture(t);
  write(path.join(config, "settings.json"), { enabledPlugins: { [PLUGIN_ID]: false } });
  write(path.join(root, ".claude", "settings.json"), { disableAllHooks: true });
  write(local, { env: { DISABLE_AGENT_SHIELD: "true", OTHER: "unrelated" } });
  const result = await runDoctor({ root, home, env, target: "claude", spawn: () => ({ status: 1, stdout: "", stderr: "" }) });
  const warnings = result.checks.filter((check) => check.id === "guard-settings");
  assert.equal(warnings.length, 3);
  assert.ok(warnings.every((check) => check.status === "warn" && check.action));
  assert.match(warnings[0].cause, /enabledPlugins/);
  assert.match(warnings[1].cause, /disableAllHooks/);
  assert.match(warnings[2].cause, /settings\.local\.json.*DISABLE_AGENT_SHIELD/);
  assert.doesNotMatch(JSON.stringify(warnings), /unrelated/);
});

const command = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ospec-hooks-launch.js" pre-tool-use --output-redaction';
function installation(config) {
  const installPath = path.join(config, "plugin");
  const register = (...entries) => write(path.join(config, "plugins", "installed_plugins.json"), { version: 2, plugins: { [PLUGIN_ID]: entries } });
  const hooks = (group) => write(path.join(installPath, "hooks", "hooks.json"), { hooks: { PreToolUse: [group] } });
  const user = { scope: "user", installPath };
  register(user);
  write(path.join(installPath, ".claude-plugin", "plugin.json"), { name: "ospec-workflow" });
  hooks({ hooks: [{ type: "command", command }] });
  const launcher = path.join(installPath, "scripts", "hooks", "ospec-hooks-launch.js");
  write(launcher, "");
  return { register, hooks, user, launcher };
}

test("[REQ-idd-019] doctor reports unreadable settings even with the router installed", async (t) => {
  const { home, root, config, env } = fixture(t);
  installation(config);
  fs.mkdirSync(path.join(root, ".claude", "settings.json"), { recursive: true });
  const { runDoctor } = require("./ospec-doctor.js");
  const { checks } = await runDoctor({ home, root, env, target: "claude", spawn: () => ({ status: 1, stdout: "", stderr: "" }) });
  assert.match(checks.find((row) => row.id === "guard-settings").cause, /settings\.json/);
  assert.ok(checks.some((row) => row.id === "plugin"));
});
