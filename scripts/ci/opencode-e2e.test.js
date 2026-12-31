"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const github = path.resolve(__dirname, "../../.github");
const check = path.join(github, "opencode-e2e.js");

test("OpenCode CI requires the active local plugin from the isolated profile", { skip: !fs.existsSync(github) }, () => {
  assert.ok(fs.existsSync(check), "missing OpenCode CI probe");
  const { activePlugin } = require(check);
  const file = path.join(os.tmpdir(), "test home", "plugins", "ospec.js");
  const entry = { id: "ospec", source: { type: "local", path: file }, state: { status: "active" } };
  assert.ok(activePlugin(entry, file));
  for (const patch of [
    { state: { status: "failed" } }, { id: "other" },
    { source: { type: "package", path: file } },
    { source: { type: "local", path: path.join(os.tmpdir(), "other", "ospec.js") } },
    { source: { type: "local", path: "plugins/ospec.js" } },
    { source: { type: "local" } },
  ]) assert.equal(activePlugin({ ...entry, ...patch }, file), false);
});

test("OpenCode CI isolates home, config, project and model settings", { skip: !fs.existsSync(github) }, t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode profile-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { isolated } = require(check);
  const { env, cwd } = isolated(root);
  for (const dir of [cwd, env.HOME, env.USERPROFILE, env.XDG_CONFIG_HOME, env.APPDATA, env.LOCALAPPDATA]) {
    assert.ok(dir.startsWith(root + path.sep));
  }
  assert.deepEqual(fs.readdirSync(cwd), []);
  for (const name of ["OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT", "NODE_OPTIONS", "OPENAI_API_KEY"]) {
    assert.equal(Object.hasOwn(env, name), false);
  }
  assert.equal(env.OPENCODE_DISABLE_MODELS_FETCH, "1");
});
