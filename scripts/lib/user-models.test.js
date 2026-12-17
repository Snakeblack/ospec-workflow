"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  formatUserModels,
  parseModelFlags,
  parseUserModels,
  prepareUserModels,
  readUserModels,
  userModelsPath,
  writeUserModels,
} = require("./user-models.js");

function home(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-user-models-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { homedir: () => dir, env: {}, platform: process.platform };
}
function file(options) {
  return userModelsPath(options);
}

test("the assignment lives in the user's config dir, never in a project", () => {
  const homedir = () => "/home/u";
  assert.equal(userModelsPath({ homedir, env: {}, platform: "linux" }), "/home/u/.config/ospec/models.yaml");
  assert.equal(userModelsPath({ homedir, env: { XDG_CONFIG_HOME: "/xdg" }, platform: "linux" }), "/xdg/ospec/models.yaml");
  assert.equal(userModelsPath({ homedir, env: { XDG_CONFIG_HOME: "relative" }, platform: "darwin" }), "/home/u/.config/ospec/models.yaml");
  assert.equal(userModelsPath({ homedir: () => "C:\\Users\\u", env: { APPDATA: "C:\\Users\\u\\AppData\\Roaming" }, platform: "win32" }), "C:\\Users\\u\\AppData\\Roaming\\ospec\\models.yaml");
  assert.equal(userModelsPath({ homedir: () => "C:\\Users\\u", env: {}, platform: "win32" }), "C:\\Users\\u\\AppData\\Roaming\\ospec\\models.yaml");
});

test("the reader takes hosts, tiers and free-text models, quoted or bare", () => {
  const models = parseUserModels([
    "# comment",
    "codex:",
    '  premium: "gpt-6.1-sol"',
    "  cheap: gpt-6-luna",
    "vscode:",
    '  default: "gpt-6 Terra (copilot)"',
    "cursor:",
    "  default: grok-4.6[fast=false]",
    "antigravity:",
    "  premium: PRO",
    "  cheap: flash_lite",
    "",
  ].join("\r\n"));
  assert.deepEqual(models, {
    codex: { premium: "gpt-6.1-sol", cheap: "gpt-6-luna" },
    vscode: { default: "gpt-6 Terra (copilot)" },
    cursor: { default: "grok-4.6[fast=false]" },
    antigravity: { premium: "pro", cheap: "flash_lite" },
  });
});

// E1.156 keeps the file's format: a map an earlier version wrote reads the
// same and is written back byte for byte.
test("a map written before E1.156 reads the same and keeps its format", () => {
  const earlier = [
    "# ospec: modelo de cada tier por host. Lo escriben `--model <tier>=<modelo>`",
    "# y el TUI del instalador; un tier sin modelo hereda el de la sesión.",
    "codex:",
    '  premium: "gpt-6.1-sol"',
    "opencode:",
    '  default: "zai-coding-plan/glm-5.3"',
    "antigravity:",
    '  premium: "pro"',
    '  cheap: "flash_lite"',
    "",
  ].join("\n");
  const models = parseUserModels(earlier);
  assert.deepEqual(models, { codex: { premium: "gpt-6.1-sol" }, opencode: { default: "zai-coding-plan/glm-5.3" }, antigravity: { premium: "pro", cheap: "flash_lite" } });
  assert.equal(formatUserModels(models), earlier);
});

test("the reader rejects the whole file on anything it does not know", () => {
  for (const [text, reason] of [
    ["unknown-host:\n  premium: x\n", /unknown host/],
    ["codex:\n  ultra: x\n", /unknown tier/],
    ["  premium: x\n", /needs its host/],
    ["codex:\n  premium: x\n  premium: y\n", /duplicate tier/],
    ["codex:\ncodex:\n", /duplicate host/],
    ["codex:\n  premium: \"\"\n", /invalid model/],
    ["codex:\n  premium: \"a\\u0007b\"\n", /invalid model/],
    ["codex:\n    premium: x\n", /expected/],
  ]) {
    assert.throws(() => parseUserModels(text), reason, text);
  }
});

test("format and parse round-trip any model name", () => {
  const models = { codex: { premium: 'a "quoted" #name' }, claude: { cheap: "fable" } };
  assert.deepEqual(parseUserModels(formatUserModels(models)), models);
});

test("a missing file is an empty assignment; a broken one is ignored with a warning", (t) => {
  const options = home(t);
  assert.deepEqual(readUserModels(options), { file: file(options), models: {}, warning: null });
  fs.mkdirSync(path.dirname(file(options)), { recursive: true });
  fs.writeFileSync(file(options), "codex:\n  ultra: x\n");
  const result = readUserModels(options);
  assert.deepEqual(result.models, {});
  assert.match(result.warning, /se ignora .*unknown tier.*heredan el modelo de la sesión/);
});

test("writing sets and clears tiers of one host and keeps the others", (t) => {
  const options = home(t);
  writeUserModels("codex", { premium: "gpt-sol", cheap: "gpt-luna" }, options);
  writeUserModels("opencode", { default: "zai/glm" }, options);
  writeUserModels("codex", { cheap: null, premium: " gpt-sol-2 " }, options);
  assert.deepEqual(readUserModels(options).models, { codex: { premium: "gpt-sol-2" }, opencode: { default: "zai/glm" } });
  writeUserModels("opencode", { default: "" }, options);
  writeUserModels("antigravity", { premium: "PRO", cheap: "FLASH_LITE" }, options);
  assert.deepEqual(readUserModels(options).models, { codex: { premium: "gpt-sol-2" }, antigravity: { premium: "pro", cheap: "flash_lite" } });
  // E1.156: a name outside the known aliases is kept, in lowercase; the
  // generator decides whether it can write it.
  writeUserModels("antigravity", { default: "Gemini-4-Neon-High" }, options);
  assert.deepEqual(readUserModels(options).models.antigravity, { premium: "pro", default: "gemini-4-neon-high", cheap: "flash_lite" });
  assert.throws(() => writeUserModels("unknown-host", { premium: "x" }, options), /hereda/);
  assert.throws(() => writeUserModels("codex", { premium: "a\nb" }, options), /no válido/);
});

test("a broken file is never overwritten", (t) => {
  const options = home(t);
  fs.mkdirSync(path.dirname(file(options)), { recursive: true });
  fs.writeFileSync(file(options), "codex:\n  ultra: x\n");
  assert.throws(() => writeUserModels("codex", { premium: "x" }, options), /corrige o borra/);
  assert.equal(fs.readFileSync(file(options), "utf8"), "codex:\n  ultra: x\n");
});

test("--model flags leave the argv and set or clear tiers", () => {
  assert.deepEqual(parseModelFlags(["--dry-run", "--model", "premium=gpt-x", "--model=cheap=", "--with-sdd"]), {
    argv: ["--dry-run", "--with-sdd"],
    updates: { premium: "gpt-x", cheap: null },
    error: null,
  });
  assert.deepEqual(parseModelFlags(["--model", "default=gpt 6 = Terra"]).updates, { default: "gpt 6 = Terra" });
  assert.match(parseModelFlags(["--model"]).error, /necesita/);
  assert.match(parseModelFlags(["--model", "ultra=x"]).error, /premium, default, cheap, session/);
  assert.match(parseModelFlags(["--model", "premium"]).error, /necesita/);
});

test("an installer saves its flags and gets the host's assignment and unassigned tiers", (t) => {
  const options = home(t);
  const prepared = prepareUserModels(["--model", "premium=gpt-x", "--with-sdd"], "codex", options);
  assert.equal(prepared.error, null);
  assert.deepEqual(prepared.argv, ["--with-sdd"]);
  assert.equal(prepared.saved, file(options));
  assert.deepEqual(prepared.userModels, { premium: "gpt-x" });
  assert.deepEqual(prepared.unassigned, ["default", "cheap"], "the session tier inherits by design: never unassigned");
  const session = prepareUserModels(["--model", "session=gpt-w"], "codex", options);
  assert.equal(session.error, null);
  assert.deepEqual(session.userModels, { premium: "gpt-x", session: "gpt-w" });
  assert.deepEqual(parseUserModels(fs.readFileSync(file(options), "utf8")).codex, { premium: "gpt-x", session: "gpt-w" });
  assert.deepEqual(prepareUserModels(["--model", "session="], "codex", options).userModels, { premium: "gpt-x" });
  assert.deepEqual(prepareUserModels([], "claude", options).unassigned, [], "Claude falls back to its aliases");
  assert.deepEqual(prepareUserModels([], "antigravity", options).unassigned, [], "Antigravity falls back to its aliases");
});

test("a dry run applies the flags to this run only", (t) => {
  const options = home(t);
  const prepared = prepareUserModels(["--model", "cheap=gpt-luna"], "cursor", { ...options, persist: false });
  assert.deepEqual(prepared.userModels, { cheap: "gpt-luna" });
  assert.equal(prepared.saved, null);
  assert.equal(fs.existsSync(file(options)), false);
  const agyDry = prepareUserModels(["--model", "cheap=FLASH_LITE"], "antigravity", { ...options, persist: false });
  assert.equal(agyDry.error, null);
  assert.deepEqual(agyDry.userModels, { cheap: "flash_lite" });
  const concrete = prepareUserModels(["--model", "premium=gemini-4-neon-high"], "antigravity", { ...options, persist: false });
  assert.equal(concrete.error, null);
  assert.deepEqual(concrete.userModels, { premium: "gemini-4-neon-high" });
});

test("an inherited host refuses --model and takes no assignment", (t) => {
  const options = home(t);
  assert.match(prepareUserModels(["--model", "premium=x"], "unknown-host", options).error, /hereda/);
  assert.deepEqual(prepareUserModels([], "unknown-host", options), { argv: [], userModels: {}, saved: null, warning: null, unassigned: [], unlisted: [], file: file(options), error: null });
});

// A fake `opencode` first on the PATH: `opencode models --standalone` prints
// one line each, and any other call fails.
function fakeOpencode(t, lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-fake-opencode-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "opencode"), `#!/bin/sh\n[ "$1 $2" = "models --standalone" ] || exit 3\nprintf '%s\\n' ${lines.map((line) => `'${line}'`).join(" ")}\n`, { mode: 0o755 });
  return dir;
}

// E1.156: an OpenCode installer writes only the models `opencode models --standalone` lists.
test("on OpenCode, a model the host does not list inherits and is named; one with a variant is compared without it", { skip: process.platform === "win32" && "a POSIX fake executable" }, (t) => {
  const options = { ...home(t), env: { PATH: fakeOpencode(t, ["anthropic/claude-x", "zai/glm-5", "Zai/glm-9"]) } };
  const prepared = prepareUserModels(["--model", "premium=anthropic/claude-x#high", "--model", "cheap=zai/glm-4", "--model", "default=Zai/glm-5"], "opencode", options);
  assert.equal(prepared.error, null);
  assert.deepEqual(prepared.userModels, { premium: "anthropic/claude-x#high" });
  assert.deepEqual(prepared.unlisted, [{ tier: "default", model: "Zai/glm-5" }, { tier: "cheap", model: "zai/glm-4" }]);
  // The map keeps what the user chose; only this install leaves it out.
  assert.deepEqual(readUserModels(options).models.opencode, { premium: "anthropic/claude-x#high", default: "Zai/glm-5", cheap: "zai/glm-4" });
  // Another host never runs the command.
  assert.deepEqual(prepareUserModels(["--model", "cheap=zai/glm-4"], "cursor", options).unlisted, []);
});

// Before `opencode auth login` the list holds only the free opencode/* models:
// the list says nothing of a provider it does not name.
test("on OpenCode, a model whose provider the list does not name is written as is", { skip: process.platform === "win32" && "a POSIX fake executable" }, (t) => {
  const options = { ...home(t), env: { PATH: fakeOpencode(t, ["opencode/free-a", "opencode/free-b"]) }, persist: false };
  const prepared = prepareUserModels(["--model", "premium=anthropic/claude-x#high", "--model", "default=glm-local", "--model", "cheap=opencode/gone"], "opencode", options);
  assert.equal(prepared.error, null);
  assert.deepEqual(prepared.userModels, { premium: "anthropic/claude-x#high", default: "glm-local" });
  assert.deepEqual(prepared.unlisted, [{ tier: "cheap", model: "opencode/gone" }]);
});

test("when OpenCode cannot list its models, every name is written as is", (t) => {
  const options = home(t);
  const shim = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-opencode-shim-"));
  t.after(() => fs.rmSync(shim, { recursive: true, force: true }));
  fs.writeFileSync(path.join(shim, "opencode.cmd"), "@echo off\r\n");
  const extras = [{}, { env: { PATH: shim }, platform: "win32" }];
  // Output without a single <provider>/<model> line is no list either.
  if (process.platform !== "win32") extras.push({ env: { PATH: fakeOpencode(t, ["Database migration complete.", "no-provider"]) } });
  for (const extra of extras) {
    const prepared = prepareUserModels(["--model", "cheap=zai/glm-4"], "opencode", { ...options, ...extra, persist: false });
    assert.deepEqual(prepared.userModels, { cheap: "zai/glm-4" });
    assert.deepEqual(prepared.unlisted, []);
  }
});
