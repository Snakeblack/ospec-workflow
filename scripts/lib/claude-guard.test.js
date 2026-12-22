"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHost } = require("./auto-hosts.js");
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
  const host = createHost("claude", { baseEnv: env });
  fs.mkdirSync(root);
  write(path.join(config, "settings.json"), { enabledPlugins: { [PLUGIN_ID]: true } });
  return { home, root, config, local, env, refusal: () => host.guardRefusal?.(root) };
}

test("[REQ-idd-031] Claude refuses a locally disabled plugin despite user enablement", (t) => {
  const { local, refusal } = fixture(t);
  write(local, { enabledPlugins: { [PLUGIN_ID]: false } });
  const result = refusal();
  assert.ok(result, "Claude must refuse before running a turn");
  assert.match(result.reason, /settings\.local\.json.*enabledPlugins/);
  assert.match(result.fix, /enable/i);
});

test("[REQ-idd-019] doctor and auto identify disabling settings without exposing other env values", async (t) => {
  const { runDoctor } = require("./ospec-doctor.js");
  const { home, root, config, local, env, refusal } = fixture(t);
  write(path.join(config, "settings.json"), { enabledPlugins: { [PLUGIN_ID]: false } });
  write(path.join(root, ".claude", "settings.json"), { disableAllHooks: true });
  write(local, { env: { DISABLE_AGENT_SHIELD: "true", OTHER: "unrelated" } });
  const result = await runDoctor({ root, home, env, target: "claude", spawn: () => ({ status: 1, stdout: "", stderr: "" }) });
  const warnings = result.checks.filter((check) => check.id === "guard-settings");
  assert.equal(warnings.length, 3);
  assert.ok(warnings.every((check) => check.status === "warn" && check.action));
  assert.equal(warnings[0].cause, refusal().reason);
  assert.match(warnings[0].cause, /enabledPlugins/);
  assert.match(warnings[1].cause, /disableAllHooks/);
  assert.match(warnings[2].cause, /settings\.local\.json.*DISABLE_AGENT_SHIELD/);
  assert.doesNotMatch(JSON.stringify(warnings), /unrelated/);
  fs.rmSync(path.join(config, "settings.json"));
  assert.match(refusal().reason, /disableAllHooks/);
  fs.rmSync(path.join(root, ".claude", "settings.json"));
  assert.match(refusal().reason, /DISABLE_AGENT_SHIELD/);
  fs.writeFileSync(local, '{"broken":"unrelated"');
  assert.match(refusal().reason, /cannot verify/);
  assert.doesNotMatch(refusal().reason, /unrelated/);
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

test("[REQ-idd-031] relative settings follow the turn cwd and canonical paths on case-insensitive volumes", (t) => {
  const { root, local, env, refusal } = fixture(t);
  env.CLAUDE_CONFIG_DIR = "custom";
  const config = path.join(root, "custom");
  installation(config);
  write(path.join(config, "settings.backup.json"), { enabledPlugins: { [PLUGIN_ID]: true } });
  assert.match(refusal().reason, /enabledPlugins/);
  write(path.join(config, "settings.json"), { enabledPlugins: { [PLUGIN_ID]: true } });
  write(local, { disableAllHooks: true });
  // Directory entries preserve the original spelling, canonical opens still succeed.
  const read = fs.readdirSync;
  t.mock.method(fs, "readdirSync", (dir, ...args) => {
    const names = read(dir, ...args);
    return [config, path.dirname(local)].includes(dir) ? names.map(name => name.toUpperCase()) : names;
  });
  assert.match(refusal().reason, /settings\.local\.json.*disableAllHooks/);
  write(local, {});
  const { claudeGuardRefusal } = require("./claude-guard.js");
  assert.equal(claudeGuardRefusal(root, env, () => true), null);
});

test("[REQ-idd-031] a symlinked root checks both user and physical project installations", (t) => {
  const { home, root, config, env } = fixture(t);
  const { register, user } = installation(config);
  const alias = path.join(home, "alias");
  fs.symlinkSync(root, alias, "junction");
  const { claudeGuardRefusal } = require("./claude-guard.js");
  const project = { ...user, scope: "project", projectPath: root };
  register(user, { ...project, installPath: path.join(home, "missing") });
  assert.match(claudeGuardRefusal(alias, env, () => true).reason, /invalid PreToolUse/);
  register(user, project);
  assert.equal(claudeGuardRefusal(alias, env, () => true), null);
});

test("[REQ-idd-031] Claude requires an enabled installation for this project and an unconditional guard", (t) => {
  const { root, config, local, refusal } = fixture(t);
  assert.match(refusal().reason, /installed_plugins/);
  const { register, hooks, user, launcher } = installation(config);
  const other = { ...user, scope: "project", projectPath: path.join(root, "other") };
  register(other);
  assert.match(refusal().reason, /no installation/);
  register(user);
  write(path.join(config, "settings.json"), { enabledPlugins: { "other@ospec-tools": true } });
  assert.match(refusal().reason, /enabledPlugins/);
  write(local, { enabledPlugins: { [PLUGIN_ID]: true } });
  const handler = { type: "command", command };
  const spawn = t.mock.method(require("node:child_process"), "spawnSync", () => assert.fail("unexpected launch"));
  for (const group of [
    {}, { matcher: "Read", hooks: [handler] }, { hooks: [{ ...handler, async: true }] },
    { hooks: [{ ...handler, command: command + " && echo injected" }] },
  ]) {
    hooks(group);
    assert.match(refusal().reason, /invalid PreToolUse/);
  }
  hooks({ hooks: [handler] });
  fs.rmSync(launcher);
  assert.match(refusal().reason, /invalid PreToolUse/);
  assert.equal(spawn.mock.callCount(), 0);
});

test("[REQ-idd-031] Claude needs both the denial and request of each applicable guard", (t) => {
  const { root, config, refusal } = fixture(t);
  const { register, user, launcher } = installation(config);
  const { REQUESTS_FILE } = require("./auto-permission.js");
  const local = { ...user, scope: "local", projectPath: root };
  register(local, { scope: "project", projectPath: config });
  let record;
  let decision = "deny";
  let status = 0;
  let probe;
  t.mock.method(require("node:child_process"), "spawnSync", (bin, args, options) => {
    probe = { bin, args, options };
    if (record) record(path.join(options.env.OSPEC_AUTO_SESSION, REQUESTS_FILE));
    const stdout = JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision } });
    return { status, stdout, stderr: "" };
  });
  assert.match(refusal().reason, /did not deny/);
  const valid = { tool: "Bash", input: JSON.parse(probe.options.input).tool_input, reason: "needs approval" };
  for (const bad of [{ input: valid.input }, { ...valid, tool: "Read" }, { ...valid, reason: "" },
    { ...valid, input: { ...valid.input, extra: true } }]) {
    record = (file) => write(file, bad);
    assert.match(refusal().reason, /did not deny/);
  }
  if (process.platform !== "win32") {
    const target = path.join(config, "request");
    write(target, valid);
    record = (file) => fs.symlinkSync(target, file);
    assert.match(refusal().reason, /did not deny/);
  }
  record = (file) => write(file, valid);
  decision = "allow";
  assert.match(refusal().reason, /did not deny/);
  decision = "deny";
  status = 1;
  assert.match(refusal().reason, /did not deny/);
  status = 0;
  assert.equal(refusal(), null);
  const { bin, args, options } = probe;
  assert.equal(bin, "node");
  assert.deepEqual(args, [launcher, "pre-tool-use", "--output-redaction"]);
  assert.equal(fs.existsSync(options.env.OSPEC_AUTO_SESSION), false);
  assert.equal(JSON.parse(options.input).tool_name, "Bash");
  register(user, { ...local, installPath: path.join(config, "broken") });
  assert.match(refusal().reason, /invalid PreToolUse/);
});
