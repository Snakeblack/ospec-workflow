"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const test = require("node:test");
const { buildCodexMarketplace } = require("./codex-marketplace.js");
const { packNode } = require("./codex-node.js");

const source = path.resolve(__dirname, "../..");
const read = file => fs.readFileSync(file, "utf8");
const json = file => JSON.parse(read(file));

function folder(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-codex ñ "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  return temp;
}

test("the release catalogs coexist and Codex gets just the Codex protocol and public skills", t => {
  const out = folder(t);
  const claude = path.join(out, ".claude-plugin/marketplace.json");
  fs.mkdirSync(path.dirname(claude));
  fs.writeFileSync(claude, "Claude");
  const root = buildCodexMarketplace({ out, validate: false });
  assert.equal(read(claude), "Claude");
  const market = json(path.join(out, ".agents/plugins/marketplace.json"));
  assert.equal(market.name, "ospec-tools");
  assert.deepEqual(market.plugins.map(p => p.name), ["ospec-workflow"]);
  assert.equal(path.resolve(out, market.plugins[0].source.path), root);
  const manifest = json(path.join(root, ".codex-plugin/plugin.json"));
  assert.equal(manifest.version, require("../../package.json").version);
  const config = json(path.join(root, manifest.hooks));
  assert.deepEqual(Object.keys(config), ["hooks"]);
  assert.equal(Object.keys(config.hooks).length, 6);
  for (const [group] of Object.values(config.hooks)) {
    assert.match(group.hooks[0].command, /"\$\{PLUGIN_ROOT\}\/bin\/node"/);
    assert.match(group.hooks[0].commandWindows, /node\.exe"/);
  }
  assert.ok(fs.existsSync(path.join(root, "skills/idd/SKILL.md")));
  assert.doesNotMatch(manifest.description, /sdd|openspec/i);
  assert.doesNotMatch(read(path.join(root, "AGENTS.md")), /sdd/i);
  for (const file of fs.readdirSync(path.join(root, "skills"), { recursive: true })) {
    assert.doesNotMatch(file, /sdd-/i);
    if (path.basename(file) === "SKILL.md") {
      assert.doesNotMatch(read(path.join(root, "skills", file)), /^description:.*sdd/im);
    }
  }
  for (const file of [".codex", "skills/commands", "phase-guides", "hooks.json", ".mcp.json",
    "scripts/phase-completion-run.js", "scripts/route-dispatch-run.js", "scripts/archive-transaction-run.js", "scripts/validate-phase.js"]) {
    assert.ok(!fs.existsSync(path.join(root, file)), file);
  }
  const roles = json(path.join(root, "roles.json"));
  assert.ok(roles["idd-explorer"] && roles["idd-worker"] && roles["review-trust"]);
  assert.deepEqual(Object.keys(roles).filter(name => name.startsWith("sdd-")), []);
  assert.doesNotMatch(JSON.stringify(roles), /__OSPEC_RUNTIME_DIR__/);
  assert.doesNotMatch(read(path.join(root, "model-policy.json")), /sdd-/);
  const { roleProfile, roleCommand } = require(path.join(root, "codex-plugin-agent.js"));
  const options = { homedir: () => out, env: {} };
  require("../lib/user-models.js").writeUserModels("codex", { premium: "test-model" }, options);
  const role = "review-trust";
  assert.equal(roleProfile(role, options).model, "test-model");
  require("../lib/user-profiles.js").saveUserProfile("test", { reviewers: { model: "test-profile", effort: "medium" } },
    { ...options, activate: true });
  const args = roleCommand(role, roles, roleProfile(role, options), root);
  assert.equal(args[args.indexOf("--model") + 1], "test-profile");
  assert.ok(args.includes('model_reasoning_effort="medium"'));
  assert.throws(() => buildCodexMarketplace({ out, validate: false }), /fresh/);
});

test("a CRLF checkout produces an IDD-only router and model policy and a Unix launcher with LF", t => {
  const original = fs.readFileSync;
  const inputs = new Set(["rules/ospec-router.instructions.md", "models.yaml", "scripts/configure/codex-plugin-runtime.sh"]
    .map(file => path.join(source, file)));
  const files = t.mock.method(fs, "readFileSync", (file, ...args) => {
    const data = original(file, ...args);
    return typeof data === "string" && inputs.has(file) ? data.replace(/\r?\n/g, "\r\n") : data;
  });
  const root = buildCodexMarketplace({ out: folder(t), validate: false });
  files.mock.restore();
  const router = read(path.join(root, "AGENTS.md"));
  assert.match(router, /## IDD by default/);
  assert.doesNotMatch(router, /\bsdd\b/i);
  assert.doesNotMatch(read(path.join(root, "models.yaml")), /^  sdd-/m);
  assert.doesNotMatch(read(path.join(root, "model-policy.json")), /sdd-/);
  const launcher = path.join(root, "bin/node");
  assert.match(read(launcher), /^#!\/bin\/sh\n/);
  assert.doesNotMatch(read(launcher), /\r/);
  if (process.platform !== "win32") fs.accessSync(launcher, fs.constants.X_OK);
});

test("the packaged explorer can read files using commands without running the project", t => {
  const root = buildCodexMarketplace({ out: folder(t), validate: false });
  const explorer = json(path.join(root, "roles.json"))["idd-explorer"];
  assert.equal(explorer.sandbox, "read-only");
  assert.doesNotMatch(explorer.instructions, /never edit a file, run a command/);
  assert.match(explorer.instructions, /read-only commands/);
  assert.match(explorer.instructions, /Never edit files, run project code or tests/);
});

test("Linux checks sandbox readiness without passing the task or starting the model", {
  skip: process.platform !== "linux",
}, t => {
  const out = folder(t);
  const root = buildCodexMarketplace({ out, validate: false });
  const cli = path.join(out, "codex");
  const calls = path.join(out, "calls");
  fs.writeFileSync(cli, '#!/bin/sh\necho "$*" >> "$CALLS"\n/bin/cat >> "$CALLS.$1"\nif [ "$1" = sandbox ]; then exit "$PROBE_STATUS"; fi\n', { mode: 0o700 });
  const launch = status => require("node:child_process").spawnSync(process.execPath,
    [path.join(root, "codex-plugin-agent.js"), "idd-explorer"], {
      cwd: out, encoding: "utf8", input: "read the project", env: {
        PATH: out, HOME: out, CALLS: calls, PROBE_STATUS: String(status),
      },
    });
  const denied = launch(1);
  assert.notEqual(denied.status, 0);
  assert.match(denied.stderr, /host-approved execution/);
  assert.equal(read(calls), 'sandbox -c sandbox_mode="read-only" -- /bin/true\n');
  const ready = launch(0);
  assert.equal(ready.status, 0, ready.stderr);
  assert.match(read(calls), /\nexec .*--sandbox read-only .*approval_policy="never"/);
  assert.equal(read(calls + ".sandbox"), "");
  assert.match(read(calls + ".exec"), /\n## Assigned task\nread the project$/);
});

test("Node packaging keeps license and verifies the uncompressed runtime", t => {
  const dir = folder(t);
  const license = path.join(source, "LICENSE");
  packNode(dir, "linux-x64", __filename, license);
  const archive = path.join(dir, "node-linux-x64.gz");
  const binary = require("node:zlib").gunzipSync(fs.readFileSync(archive));
  assert.deepEqual(binary, fs.readFileSync(__filename));
  assert.equal(read(archive + ".sha256").trim(), require("node:crypto").createHash("sha256").update(binary).digest("hex"));
  assert.equal(read(path.join(dir, "NODE-LICENSE")), read(license));
  assert.throws(() => packNode(dir, "../linux-x64", __filename, license), /Unsupported/);
});
