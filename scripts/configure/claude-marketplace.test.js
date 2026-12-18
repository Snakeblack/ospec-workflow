"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { MOD_NAME, assertSafeOutDir, buildClaudeMarketplace } = require("./claude-marketplace.js");

const SOURCE = path.join(__dirname, "__fixtures__", "source");

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-marketplace-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("assertSafeOutDir refuses the filesystem root", () => {
  const root = path.parse(process.cwd()).root;
  assert.throws(() => assertSafeOutDir(root, SOURCE), /filesystem root/);
});

test("assertSafeOutDir refuses an ancestor of the source tree", () => {
  assert.throws(() => assertSafeOutDir(path.dirname(SOURCE), SOURCE), /ancestor/);
});

test("assertSafeOutDir refuses --out equal to --source", () => {
  assert.throws(() => assertSafeOutDir(SOURCE, SOURCE), /equals --source/);
});

test("assertSafeOutDir refuses a non-empty dir that is not a prior marketplace build", (t) => {
  const dir = tmp(t);
  fs.writeFileSync(path.join(dir, "important.txt"), "data");
  assert.throws(() => assertSafeOutDir(dir, SOURCE), /not a previous marketplace build/);
});

test("assertSafeOutDir allows a fresh/empty dir", (t) => {
  const dir = tmp(t);
  assert.doesNotThrow(() => assertSafeOutDir(dir, SOURCE));
});

test("assertSafeOutDir allows clobbering a prior marketplace build", (t) => {
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, ".claude-plugin"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude-plugin", "marketplace.json"), "{}");
  fs.writeFileSync(path.join(dir, "stale.txt"), "old build artifact");
  assert.doesNotThrow(() => assertSafeOutDir(dir, SOURCE));
});

test("buildClaudeMarketplace builds into a fresh dir and writes the marketplace manifest", (t) => {
  const out = path.join(tmp(t), "build");
  const result = buildClaudeMarketplace({
    source: SOURCE,
    out,
    validate: false,
    marketplaceName: "ospec-tools",
    pluginName: "ospec-workflow",
  });
  assert.ok(fs.existsSync(path.join(out, ".claude-plugin", "marketplace.json")));
  assert.equal(result.pluginDir, path.join(out, "plugins", "ospec-workflow"));
});

test("buildClaudeMarketplace refuses a destructive --out and leaves it untouched", (t) => {
  const dir = tmp(t);
  fs.writeFileSync(path.join(dir, "important.txt"), "data");
  assert.throws(
    () =>
      buildClaudeMarketplace({
        source: SOURCE,
        out: dir,
        validate: false,
        marketplaceName: "ospec-tools",
        pluginName: "ospec-workflow",
      }),
    /not a previous marketplace build/,
  );
  assert.ok(fs.existsSync(path.join(dir, "important.txt")), "pre-existing data must survive a refused build");
});

test("buildClaudeMarketplace forwards an injected generator seam", (t) => {
  const out = path.join(tmp(t), "build");
  const calls = [];
  const result = buildClaudeMarketplace(
    {
      source: SOURCE,
      out,
      validate: false,
      marketplaceName: "ospec-tools",
      pluginName: "ospec-workflow",
    },
    {
      runConfigure(options) {
        calls.push(options);
        return { exitCode: 0, validation: null };
      },
      validateAttributionSentinels: () => [],
    },
  );

  assert.equal(result.exitCode, 0);
  // REQ-install-037: the marketplace entry publishes the source manifest's description.
  const marketplace = JSON.parse(fs.readFileSync(path.join(out, ".claude-plugin", "marketplace.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(SOURCE, ".claude-plugin", "plugin.json"), "utf8"));
  assert.equal(marketplace.plugins[0].description, manifest.description);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].target, "claude");
  assert.equal(calls[0].outDir, result.pluginDir);
});

// A source tree with the manifest the build reads and the given legal files.
function legalSource(t, files) {
  const source = tmp(t);
  fs.mkdirSync(path.join(source, ".claude-plugin"), { recursive: true });
  fs.copyFileSync(path.join(SOURCE, ".claude-plugin", "plugin.json"), path.join(source, ".claude-plugin", "plugin.json"));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(source, name), content);
  return source;
}

const STUB_DEPS = Object.freeze({
  runConfigure: () => ({ exitCode: 0, validation: null }),
  validateAttributionSentinels: () => [],
});

function buildFrom(source, out) {
  return buildClaudeMarketplace({ source, out, validate: false, marketplaceName: "ospec-tools", pluginName: "ospec-workflow" }, STUB_DEPS);
}

// The marketplace entry says "SEE LICENSE IN LICENSE": the published plugin
// carries that LICENSE and the NOTICE of the third-party work it derives from.
test("the marketplace plugin carries the source LICENSE and NOTICE", (t) => {
  const source = legalSource(t, { LICENSE: "MIT License + Commons Clause\n", NOTICE: "Third-party notices\n" });
  const result = buildFrom(source, path.join(tmp(t), "build"));

  assert.equal(fs.readFileSync(path.join(result.pluginDir, "LICENSE"), "utf8"), "MIT License + Commons Clause\n");
  assert.equal(fs.readFileSync(path.join(result.pluginDir, "NOTICE"), "utf8"), "Third-party notices\n");
});

test("the marketplace plugin builds without a NOTICE when the source has none", (t) => {
  const source = legalSource(t, { LICENSE: "MIT License\n" });
  const result = buildFrom(source, path.join(tmp(t), "build"));

  assert.ok(fs.existsSync(path.join(result.pluginDir, "LICENSE")));
  assert.equal(fs.existsSync(path.join(result.pluginDir, "NOTICE")), false);
});

test("the marketplace build refuses a source without LICENSE and keeps the previous build", (t) => {
  const source = legalSource(t, { NOTICE: "Third-party notices\n" });
  const out = tmp(t);
  fs.mkdirSync(path.join(out, ".claude-plugin"), { recursive: true });
  fs.writeFileSync(path.join(out, ".claude-plugin", "marketplace.json"), "{}");

  assert.throws(() => buildFrom(source, out), /LICENSE/);
  assert.equal(fs.readFileSync(path.join(out, ".claude-plugin", "marketplace.json"), "utf8"), "{}");
});

// E1.80: the optional Claude Code mod, published as a second plugin.
const MOD_SOURCE = path.join(__dirname, "..", "..", "mods", "claude", MOD_NAME);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// A source with the main manifest at `version`, the legal files and the
// repository's mod, plus the types Claude Code writes beside a mod it loads.
function modSource(t, version) {
  const source = legalSource(t, { LICENSE: "MIT License\n", NOTICE: "Third-party notices\n" });
  const manifest = path.join(source, ".claude-plugin", "plugin.json");
  fs.writeFileSync(manifest, JSON.stringify({ ...readJson(manifest), version }));
  const mod = path.join(source, "mods", "claude", MOD_NAME);
  fs.cpSync(MOD_SOURCE, mod, { recursive: true });
  fs.mkdirSync(path.join(mod, ".claude-plugin", "types", "claude-code"), { recursive: true });
  fs.writeFileSync(path.join(mod, ".claude-plugin", "types", "claude-code", "index.d.ts"), "// written by Claude Code\n");
  fs.writeFileSync(path.join(mod, "tsconfig.json"), '{ "extends": "./.claude-plugin/types/tsconfig.json" }\n');
  return source;
}

test("the marketplace publishes the mod as a second plugin with the main version and a dependency on the main plugin", (t) => {
  const source = modSource(t, "9.8.7");
  const result = buildFrom(source, path.join(tmp(t), "build"));

  const marketplace = readJson(path.join(result.outDir, ".claude-plugin", "marketplace.json"));
  assert.deepEqual(
    marketplace.plugins.map((plugin) => [plugin.name, plugin.source]),
    [["ospec-workflow", "./plugins/ospec-workflow"], [MOD_NAME, `./plugins/${MOD_NAME}`]],
  );
  const own = readJson(path.join(MOD_SOURCE, ".claude-plugin", "plugin.json"));
  assert.equal(marketplace.plugins[1].description, own.description);
  assert.equal(marketplace.plugins[1].license, "SEE LICENSE IN LICENSE");

  assert.equal(result.modDir, path.join(result.outDir, "plugins", MOD_NAME));
  const manifest = readJson(path.join(result.modDir, ".claude-plugin", "plugin.json"));
  assert.deepEqual(manifest, { ...own, version: "9.8.7", dependencies: ["ospec-workflow"] });
  // E1.81: the types contract the manifest names is published with the module.
  assert.equal(manifest.types, "./types/index.d.ts");
  for (const file of [path.join("hooks", "hooks.json"), path.join("hooks", "register.ts"), path.join("types", "index.d.ts")]) {
    assert.equal(fs.readFileSync(path.join(result.modDir, file), "utf8"), fs.readFileSync(path.join(MOD_SOURCE, file), "utf8"), file);
  }
  assert.equal(fs.readFileSync(path.join(result.modDir, "LICENSE"), "utf8"), "MIT License\n");
  assert.equal(fs.readFileSync(path.join(result.modDir, "NOTICE"), "utf8"), "Third-party notices\n");
  assert.equal(fs.existsSync(path.join(result.modDir, "tests")), false, "the mod's tests are not published");
  assert.equal(fs.existsSync(path.join(result.modDir, ".claude-plugin", "types")), false, "the types Claude Code writes are not published");
  assert.equal(fs.existsSync(path.join(result.modDir, "tsconfig.json")), false, "the tsconfig.json Claude Code writes is not published");
  assert.equal(readJson(path.join(source, "mods", "claude", MOD_NAME, ".claude-plugin", "plugin.json")).version, undefined, "the build writes nothing in the source");
});

test("the mod depends on the plugin the marketplace builds", (t) => {
  const source = modSource(t, "1.2.3");
  const result = buildClaudeMarketplace({ source, out: path.join(tmp(t), "build"), validate: false, marketplaceName: "m", pluginName: "p" }, STUB_DEPS);
  assert.deepEqual(readJson(path.join(result.modDir, ".claude-plugin", "plugin.json")).dependencies, ["p"]);
});

test("a source without the mod builds the marketplace with the main plugin alone", (t) => {
  const result = buildFrom(legalSource(t, { LICENSE: "MIT License\n" }), path.join(tmp(t), "build"));
  const marketplace = readJson(path.join(result.outDir, ".claude-plugin", "marketplace.json"));
  assert.deepEqual(marketplace.plugins.map((plugin) => plugin.name), ["ospec-workflow"]);
  assert.equal(result.modDir, null);
  assert.equal(fs.existsSync(path.join(result.outDir, "plugins", MOD_NAME)), false);
});

// Clients that added the marketplace before the mod read the same entry for
// ospec-workflow after it, and a build without the mod drops it again.
test("rebuilding over a marketplace without the mod keeps the ospec-workflow entry and only adds the mod", (t) => {
  const out = path.join(tmp(t), "build");
  const before = buildFrom(legalSource(t, { LICENSE: "MIT License\n" }), out);
  const [main] = readJson(path.join(before.outDir, ".claude-plugin", "marketplace.json")).plugins;

  const after = buildFrom(modSource(t, "1.0.0"), out);
  const plugins = readJson(path.join(after.outDir, ".claude-plugin", "marketplace.json")).plugins;
  assert.deepEqual(plugins[0], main);
  assert.deepEqual(plugins.map((plugin) => plugin.name), ["ospec-workflow", MOD_NAME]);

  const back = buildFrom(legalSource(t, { LICENSE: "MIT License\n" }), out);
  assert.deepEqual(readJson(path.join(back.outDir, ".claude-plugin", "marketplace.json")).plugins, [main]);
  assert.equal(fs.existsSync(path.join(out, "plugins", MOD_NAME)), false, "the rollback build leaves no mod behind");
});

// Claude Code 2.1.200 to 2.1.240 refuse a hooks.json without the `hooks`
// record and mark the plugin hook-load-failed; with an empty one they load it
// and ignore `modules` (tested live on 2026-12-17).
test("the repository's mod loads only its module, behind an empty hooks record, and has no version of its own", () => {
  assert.deepEqual(readJson(path.join(MOD_SOURCE, "hooks", "hooks.json")), { hooks: {}, modules: ["./register.ts"] });
  const own = readJson(path.join(MOD_SOURCE, ".claude-plugin", "plugin.json"));
  assert.equal(own.name, MOD_NAME);
  assert.equal(own.version, undefined, "the build gives it the main manifest's version");
  assert.deepEqual(own.dependencies, ["ospec-workflow"]);
});

test("INSTALL-026: marketplace build fails closed when attribution sentinels are stale", (t) => {
  const out = tmp(t);
  const build = buildClaudeMarketplace({ source: SOURCE, out, validate: false, marketplaceName: "ospec-tools", pluginName: "ospec-workflow" });
  const dimensions = path.join(build.pluginDir, "scripts/lib/review-dimensions.js");
  fs.writeFileSync(dimensions, fs.readFileSync(dimensions, "utf8").split("kernel-contract-change").join("STALE-SENTINEL"));

  const { validateAttributionSentinels } = require("./claude-marketplace.js");
  const errors = validateAttributionSentinels(build.pluginDir);

  assert.ok(errors.some((error) => error.includes("attribution sentinel stale in scripts/lib/review-dimensions.js: missing kernel-contract-change")));
});
