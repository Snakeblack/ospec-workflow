"use strict";

// E1.156: each host's model vocabulary is data, and a name it does not know
// never blocks. The list command runs against a fake executable, never the
// host's own CLI.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { KNOWN_TIERS, SESSION_TIER, knownAlias, listHostModels, modelVocabulary, normalizeModel, unlistedModels, unlistedProviders, writableModel } = require("./model-vocabulary.js");

const HOSTS = ["claude", "codex", "opencode", "cursor", "vscode", "github-copilot", "antigravity"];
const POSIX_ONLY = { skip: process.platform === "win32" && "a POSIX fake executable" };

function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fakeBin(t, name, script) {
  const dir = tempDir(t, "ospec-fake-bin-");
  fs.writeFileSync(path.join(dir, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return dir;
}

test("every host has one entry, and the tiers are the policy's", () => {
  for (const host of HOSTS) assert.equal(typeof modelVocabulary(host), "object", host);
  assert.deepEqual(modelVocabulary("unknown"), {});
  assert.deepEqual(KNOWN_TIERS, ["premium", "default", "cheap", "session"]);
  assert.equal(SESSION_TIER, "session");
  // Only OpenCode lists its models from its CLI.
  assert.deepEqual(HOSTS.filter((host) => modelVocabulary(host).list), ["opencode"]);
  // Claude, Codex, OpenCode and GitHub Copilot carry an effort field in agent definitions (E1.171, E1.172).
  assert.deepEqual(
    Object.fromEntries(HOSTS.filter((host) => modelVocabulary(host).agentEffortField).map((host) => [host, modelVocabulary(host).agentEffortField])),
    { claude: "effort", codex: "model_reasoning_effort", opencode: "variant", "github-copilot": "reasoning-effort" },
  );
  // Antigravity and Codex static agent fields override launch parameters (E1.172).
  assert.deepEqual(
    HOSTS.filter((host) => modelVocabulary(host).staticOverridesLaunch),
    ["codex", "antigravity"],
  );
  assert.ok(Object.isFrozen(modelVocabulary("antigravity").aliases));
});

test("an alias host writes any name with the form of an alias and leaves out the rest", () => {
  assert.equal(writableModel("antigravity", " PRO "), "pro");
  assert.equal(writableModel("antigravity", "flash_ultra"), "flash_ultra", "a new alias needs no code change");
  for (const value of ["inherit", "INHERIT", "gemini-4-neon-high", "gemini4", "pro.1", "_pro", "pro_", "flash__lite", ""]) {
    assert.equal(writableModel("antigravity", value), null, JSON.stringify(value));
  }
  // Every other host writes the model as the user spelled it.
  assert.equal(writableModel("opencode", " Zai/GLM-5#high "), "Zai/GLM-5#high");
  assert.equal(normalizeModel("cursor", " Composer "), "Composer");
  assert.equal(normalizeModel("antigravity", " Pro "), "pro");
});

test("known aliases are compared without case, and a host without them answers null", () => {
  assert.equal(knownAlias("antigravity", "FLASH_LITE"), true);
  assert.equal(knownAlias("antigravity", "flash_ultra"), false);
  assert.equal(knownAlias("codex", "anything"), null);
});

test("a model is listed by its exact name, without its variant", () => {
  const listed = ["anthropic/claude-x", "zai/glm-5", "Zai/glm-9"];
  assert.deepEqual(unlistedModels("opencode", { premium: "anthropic/claude-x#high", default: "zai/glm-5", cheap: "Zai/glm-5", session: "zai/glm-4" }, listed), [
    { tier: "cheap", model: "Zai/glm-5" },
    { tier: "session", model: "zai/glm-4" },
  ]);
  assert.deepEqual(unlistedModels("opencode", {}, listed), []);
});

test("a model whose provider has no model in the list is not judged", () => {
  // Before `opencode auth login` the list holds only the free opencode/* models.
  const listed = ["opencode/free-a", "openrouter/meta/llama-x"];
  const assigned = { premium: "anthropic/claude-x#high", default: "opencode/gone", cheap: "openrouter/meta/llama-y", session: "glm-local" };
  assert.deepEqual(unlistedModels("opencode", assigned, listed), [
    { tier: "default", model: "opencode/gone" },
    { tier: "cheap", model: "openrouter/meta/llama-y" },
  ]);
  // The provider is the part before the first `/`, or the whole name without one.
  assert.deepEqual(unlistedProviders("opencode", assigned, listed), [
    { tier: "premium", model: "anthropic/claude-x#high", provider: "anthropic" },
    { tier: "session", model: "glm-local", provider: "glm-local" },
  ]);
  assert.deepEqual(unlistedProviders("opencode", { premium: "opencode/free-a" }, listed), []);
});

test("listing reads one <provider>/<model> per line from the host's list command", POSIX_ONLY, (t) => {
  const dir = fakeBin(t, "opencode", "[ \"$1 $2\" = \"models --standalone\" ] || exit 3\nprintf 'anthropic/claude-x\\r\\n\\n  zai/glm-5  \\nnot a model line\\nWARNING\\n/no-provider\\nno-model/\\nopenrouter/meta/llama-x\\na/b c\\n'");
  assert.deepEqual(listHostModels("opencode", { env: { PATH: dir }, platform: "linux" }), { models: ["anthropic/claude-x", "zai/glm-5", "openrouter/meta/llama-x"] });
});

test("listing is unavailable when the host cannot list, its CLI is missing, fails, stops or prints nothing", POSIX_ONLY, (t) => {
  assert.match(listHostModels("codex").unavailable, /does not list/);
  assert.match(listHostModels("opencode", { env: {}, platform: "linux" }).unavailable, /not on the PATH/);
  const failing = fakeBin(t, "opencode", "exit 2");
  assert.match(listHostModels("opencode", { env: { PATH: failing }, platform: "linux" }).unavailable, /exited with 2/);
  const silent = fakeBin(t, "opencode", "exit 0");
  assert.match(listHostModels("opencode", { env: { PATH: silent }, platform: "linux" }).unavailable, /listed no models/);
  // Text without a single <provider>/<model> line is not a list.
  const chatty = fakeBin(t, "opencode", "printf 'Database migration complete.\\nWARNING no providers\\n'");
  assert.match(listHostModels("opencode", { env: { PATH: chatty }, platform: "linux" }).unavailable, /`opencode models --standalone` listed no models/);
  const slow = fakeBin(t, "opencode", "while :; do :; done");
  assert.match(listHostModels("opencode", { env: { PATH: slow }, platform: "linux", timeoutMs: 1000 }).unavailable, /did not answer in 1 s/);
});

test("on Windows an npm .cmd shim is never started without a shell", (t) => {
  const dir = tempDir(t, "ospec-fake-shim-");
  fs.writeFileSync(path.join(dir, "opencode.cmd"), "@echo off\r\n");
  let spawned = false;
  const listing = listHostModels("opencode", { env: { Path: dir }, platform: "win32", spawn: () => { spawned = true; return { status: 0, stdout: "a/b\n" }; } });
  assert.match(listing.unavailable, /shell shim/);
  assert.equal(spawned, false);
});

test("the list command runs the binary found on the PATH, within its time limit", (t) => {
  const dir = tempDir(t, "ospec-fake-spawn-");
  fs.writeFileSync(path.join(dir, "opencode"), "");
  const calls = [];
  const spawn = (bin, args, options) => { calls.push({ bin, args, options }); return { status: 0, stdout: "a/b\n" }; };
  // The PATH holds a real directory, so it is split as on the platform that
  // runs the test: a Windows drive letter carries a ':'.
  assert.deepEqual(listHostModels("opencode", { env: { PATH: dir }, platform: process.platform, spawn }), { models: ["a/b"] });
  assert.equal(calls[0].bin, path.join(dir, "opencode"));
  // `--standalone` runs a private server that ends with the command; plain
  // `opencode models` starts a background service that outlives it.
  assert.deepEqual(calls[0].args, ["models", "--standalone"]);
  assert.equal(calls[0].options.timeout, 30000);
  const timedOut = listHostModels("opencode", { env: { PATH: dir }, platform: process.platform, spawn: () => ({ error: Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }) }) });
  assert.match(timedOut.unavailable, /did not answer in 30 s/);
});
