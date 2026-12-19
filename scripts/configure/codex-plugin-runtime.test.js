"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const test = require("node:test");
const { startup, inProject } = require("./codex-plugin-runtime.js");
const { roleCommand } = require("./codex-plugin-agent.js");

test("SessionStart adds defaults through a single event and names the bundled executables", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec ñ "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(temp, "AGENTS.md"), "control\n# ospec-workflow\nIDD by default");
  const { hookSpecificOutput: payload } = startup(temp, { hookSpecificOutput: { additionalContext: "existing" } });
  assert.equal(payload.hookEventName, "SessionStart");
  const text = payload.additionalContext;
  for (const word of ["IDD by default", "existing", "bin/node.exe", "bin/ospec-agent", JSON.stringify(temp)]) {
    assert.ok(text.includes(word), word);
  }
  assert.doesNotMatch(text, /control/);
  assert.match(text, /host-approved execution before dispatch/);
  assert.match(text, /no review evidence/);
  assert.equal(inProject(temp), false);
  fs.mkdirSync(path.join(temp, ".git"));
  fs.writeFileSync(path.join(temp, ".git/HEAD"), "ref: refs/heads/main");
  assert.equal(inProject(path.join(temp, "sub")), true);
});

test("the IDD plugin skips existing OpenSpec changes and registry writes but keeps safety notices", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec session "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = require("./codex-marketplace.js").buildCodexMarketplace({ out: temp, validate: false });
  const cwd = path.join(temp, "project");
  const change = path.join(cwd, "openspec/changes/ongoing");
  fs.mkdirSync(change, { recursive: true });
  const state = "change:\n  name: ongoing\n  status: applying\n  current_phase: apply\nnext_recommended: sdd-apply\n";
  fs.writeFileSync(path.join(change, "state.yaml"), state);
  fs.writeFileSync(path.join(cwd, "openspec/config.yaml"), "baseline:\n  status: pending\n");
  fs.writeFileSync(path.join(cwd, ".env"), "");
  const hook = event => JSON.parse(require("node:child_process").execFileSync(process.execPath,
    [path.join(root, "codex-plugin-runtime.js"), event], {
      cwd, input: JSON.stringify({ cwd }), encoding: "utf8",
      env: { ...process.env, HOME: temp, USERPROFILE: temp, DISABLE_AGENT_SHIELD: "", OSPEC_PLUGIN_ROLE: "" },
    }));
  const context = hook("session-start").hookSpecificOutput.additionalContext;
  assert.match(context, /\.env/);
  assert.doesNotMatch(context, /sdd-|registry|ospecDetected|ongoing/);
  hook("pre-compact");
  hook("stop");
  assert.doesNotMatch(fs.readFileSync(path.join(cwd, ".ospec/session/latest.md"), "utf8"), /ongoing|sdd-/);
  assert.equal(fs.existsSync(path.join(cwd, ".ospec/session/ongoing")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".ospec/cache/skill-registry.cache.json")), false);
  assert.equal(fs.readFileSync(path.join(change, "state.yaml"), "utf8"), state);
});

test("roles fail closed and prohibit nested reviews", () => {
  const root = path.join(os.tmpdir(), "plugin root");
  const roles = { "review-trust": { sandbox: "workspace-write" }, "idd-explorer": { sandbox: "read-only" },
    "idd-worker": { sandbox: "workspace-write" } };
  assert.throws(() => roleCommand("toString", roles), /Unknown/);
  assert.throws(() => roleCommand("review-trust", roles), /read-only/);
  const review = roleCommand("idd-explorer", roles, { model: "test", effort: "medium" }, root);
  for (const word of ["--no-subagents", "read-only", "--ignore-user-config", 'approval_policy="never"', "mcp_servers={}", "test"]) {
    assert.ok(review.includes(word), word);
  }
  assert.equal(review.at(-1), "-");
  const worker = roleCommand("idd-worker", roles, null, root);
  assert.equal(worker[worker.indexOf("--sandbox") + 1], "workspace-write");
});
