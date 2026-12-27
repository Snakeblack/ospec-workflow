"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { safeParseJsonc } = require("./install-engine.js");

const { parseArgs, getSettingsPaths, updateSettingsJsoncPreservingComments, main } = require("./install-vscode.js");

test("parseArgs parses flags cleanly", () => {
  assert.deepEqual(parseArgs(["--dry-run"]), {
    dryRun: true,
    validate: true,
    source: undefined,
  });
  assert.deepEqual(parseArgs(["--no-validate", "--source", "/custom/src"]), {
    dryRun: false,
    validate: false,
    source: "/custom/src",
  });
});

test("getSettingsPaths returns platform-specific paths", () => {
  const winPaths = getSettingsPaths({ platform: "win32", env: { APPDATA: "C:\\Users\\User\\AppData\\Roaming" } });
  assert.ok(winPaths.length > 0);
  assert.equal(winPaths[0].name, "VS Code");
});

test("getSettingsPaths follows the doctor's absolute configuration roots for both editions", () => {
  const home = path.resolve("home");
  const config = path.resolve("config");
  for (const [platform, env, root] of [
    ["linux", { XDG_CONFIG_HOME: config }, config],
    ["linux", { XDG_CONFIG_HOME: "relative" }, path.join(home, ".config")],
    ["win32", { APPDATA: config }, config],
    ["win32", {}, path.join(home, "AppData", "Roaming")],
    ["darwin", { XDG_CONFIG_HOME: config }, path.join(home, "Library", "Application Support")],
  ]) {
    const files = getSettingsPaths({ platform, env, homedir: () => home });
    assert.deepEqual(files.map((file) => file.path),
      ["Code", "Code - Insiders"].map((dir) => path.join(root, dir, "User", "settings.json")));
  }
});

test("a location map keeps comments and disabled paths, even on reinstall", () => {
  const raw = '{ "chat.pluginLocations": {"/mine": false, // disabled\r\n "/other": true, }, "x": 1 }';
  const plugin = 'C:\\new\\$&"plugin';
  const { content, updated } = updateSettingsJsoncPreservingComments(raw, plugin);
  assert.equal(updated, true);
  assert.ok(content.includes('"/mine": false, // disabled\r\n'));
  assert.deepEqual(safeParseJsonc(content), {
    "chat.pluginLocations": { "/mine": false, "/other": true, [plugin]: true }, x: 1,
  });
  for (const entry of [plugin, "/mine"]) {
    assert.deepEqual(updateSettingsJsoncPreservingComments(content, entry), { updated: false, content });
  }
});

test("commented and nested settings never receive the root registration", () => {
  const header = '/* { */\n{ // "chat.pluginLocations": []\n';
  const nested = '"nested": {"chat.pluginLocations": ["old"]}';
  const { content } = updateSettingsJsoncPreservingComments(header + nested + "}", "/new");
  assert.ok(content.includes('// "chat.pluginLocations": []'));
  assert.ok(content.includes(nested));
  assert.deepEqual(safeParseJsonc(content), {
    nested: { "chat.pluginLocations": ["old"] }, "chat.pluginLocations": ["/new"],
  });
});

test("escaped keys, strings and comments cannot end a location list", () => {
  const raw = '{"chat\\u002epluginLocations" /* ] */ : ["a]\\"b" // last ]\n]}';
  const { content } = updateSettingsJsoncPreservingComments(raw, "/new");
  assert.deepEqual(safeParseJsonc(content), { "chat.pluginLocations": ['a]"b', "/new"] });
  assert.ok(content.includes("// last ]"));
  assert.ok(content.includes("/* ] */"));
});

test("ambiguous or malformed settings fail before editing", () => {
  for (const raw of ['{"chat.pluginLocations": [], "chat.pluginLocations": {}}', '{} /* unclosed', '[]']) {
    assert.throws(() => updateSettingsJsoncPreservingComments(raw, "/new"), /settings.json/);
  }
});

test("updateSettingsJsoncPreservingComments preserves comments and structure", () => {
  const initialJsonc = `// Custom user configuration
{
  /* Primary theme */
  "workbench.colorTheme": "Default Dark+",
  "editor.fontSize": 14, // Line comment
}
`;
  const pluginPath = "C:/dev/ospec-workflow/dist/vscode";
  const { content, updated } = updateSettingsJsoncPreservingComments(initialJsonc, pluginPath);
  assert.equal(updated, true);
  assert.match(content, /\/\/ Custom user configuration/);
  assert.match(content, /\/\* Primary theme \*\//);
  assert.match(content, /\/\/ Line comment/);
  assert.match(content, /"chat\.pluginLocations": \[\s*"C:\/dev\/ospec-workflow\/dist\/vscode"\s*\]/);

  // Idempotency: second run does not modify
  const secondRun = updateSettingsJsoncPreservingComments(content, pluginPath);
  assert.equal(secondRun.updated, false);
  assert.equal(secondRun.content, content);
});

test("updateSettingsJsoncPreservingComments throws on invalid JSONC", () => {
  const invalidJsonc = `{\n  "unclosed": "missing quote\n}`;
  assert.throws(
    () => updateSettingsJsoncPreservingComments(invalidJsonc, "/some/path"),
    /Failed to parse JSONC/,
  );
});

test("main returns non-zero when settings file is corrupt", () => {
  const mockFs = {
    lstatSync: () => ({ isFile: () => true, nlink: 1 }),
    existsSync: (p) => p.includes("settings.json"),
    readFileSync: () => "{ corrupt json syntax",
    writeFileSync: () => {},
  };
  const exitCode = main([], {
    fs: mockFs,
    runConfigure: () => ({ exitCode: 0 }),
    copyBinaryToTree: () => {},
    homedir: () => "/home/user",
    env: { APPDATA: "C:/fake" },
    platform: "win32",
    stdout: { write: () => {} },
    stderr: { write: () => {} },
  });
  assert.equal(exitCode, 1);
});

test("updateSettingsJsoncPreservingComments converts scalar pluginLocations without duplication", () => {
  const initialJsonc = `{\n  "editor.fontSize": 14,\n  "chat.pluginLocations": "C:/other-plugin"\n}`;
  const pluginPath = "C:/dev/ospec-workflow/dist/vscode";
  const { content, updated } = updateSettingsJsoncPreservingComments(initialJsonc, pluginPath);
  assert.equal(updated, true);
  assert.match(content, /"chat\.pluginLocations": \[\s*"C:\/other-plugin",\s*"C:\/dev\/ospec-workflow\/dist\/vscode"\s*\]/);

  // Check no duplicate key was created
  const matches = content.match(/"chat\.pluginLocations"/g);
  assert.equal(matches.length, 1);
});

test("main creates settings.json when user settings directory exists", t => {
  const deps = installDeps(t, { spawnSync: () => ({ status: 0 }) });
  assert.equal(main([], deps), 0);
  for (const { path: file } of getSettingsPaths(deps)) {
    assert.deepEqual(JSON.parse(fs.readFileSync(file))["chat.pluginLocations"], [path.join(deps.cwd, "dist", "vscode")]);
  }
});

test("main returns 1 when no VS Code settings directory exists", () => {
  const mockFs = {
    existsSync: () => false,
    readFileSync: () => "",
    writeFileSync: () => {},
  };
  const exitCode = main([], {
    fs: mockFs,
    runConfigure: () => ({ exitCode: 0 }),
    copyBinaryToTree: () => {},
    homedir: () => "/home/user",
    env: { APPDATA: "C:/fake" },
    platform: "win32",
    stdout: { write: () => {} },
    stderr: { write: () => {} },
  });
  assert.equal(exitCode, 1);
});

test("updateSettingsJsoncPreservingComments handles array with trailing comma and comments", () => {
  const initialJsonc = `{\n  "chat.pluginLocations": [\n    "/existing/one", // first plugin\n    "/existing/two",\n  ],\n}`;
  const pluginPath = "/new/plugin";
  const { content, updated } = updateSettingsJsoncPreservingComments(initialJsonc, pluginPath);
  assert.equal(updated, true);
  assert.match(content, /"\/existing\/one"/);
  assert.match(content, /"\/existing\/two"/);
  assert.match(content, /"\/new\/plugin"/);
  assert.match(content, /\/\/ first plugin/);
});

test("main preflight aborts before any writes when one settings file is corrupt", () => {
  const written = {};
  const mockFs = {
    lstatSync: () => ({ isFile: () => true, nlink: 1 }),
    existsSync: (p) => p.includes("settings.json"),
    readFileSync: (p) => {
      if (p.includes("Insiders")) return "{ corrupt json syntax";
      return '{\n  "editor.fontSize": 14\n}';
    },
    writeFileSync: (p, data) => { written[p] = data; },
  };
  const exitCode = main([], {
    fs: mockFs,
    runConfigure: () => ({ exitCode: 0 }),
    copyBinaryToTree: () => {},
    homedir: () => "/home/user",
    env: { APPDATA: "C:/fake" },
    platform: "win32",
    stdout: { write: () => {} },
    stderr: { write: () => {} },
  });
  assert.equal(exitCode, 1);
  assert.equal(Object.keys(written).length, 0, "No files must be written if any settings file fails preflight");
});

// --- uvx prerequisite warning (foundation document conversion) -------------

const UVX_MCP_CONFIG = JSON.stringify({
  mcpServers: { markitdown: { command: "uvx", args: ["markitdown-mcp@0.0.1a7"] } },
});

function installDeps(t, overrides = {}) {
  const cwd = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "ospec-vscode-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const settings = { cwd, homedir: () => cwd, platform: "linux", env: {} };
  for (const file of getSettingsPaths(settings)) fs.mkdirSync(path.dirname(file.path), { recursive: true });
  fs.writeFileSync(path.join(cwd, ".mcp.json"), UVX_MCP_CONFIG);
  return {
    ...settings,
    runConfigure: () => ({ exitCode: 0 }),
    copyBinaryToTree: () => {},
    stdout: { write: () => {} },
    ...overrides,
  };
}

test("VS Code detecta una edición entre la validación de las dos ediciones y la publicación", t => {
  const deps = installDeps(t, { fs: Object.create(fs), stderr: { write() {} } });
  const [stable, insiders] = getSettingsPaths(deps).map(f => f.path);
  for (const file of [stable, insiders]) fs.writeFileSync(file, "{}");
  deps.fs.readFileSync = (p, ...args) => {
    if (p === insiders) fs.writeFileSync(stable, '{"local":true}');
    return fs.readFileSync(p, ...args);
  };
  assert.equal(main([], deps), 1);
  assert.equal(fs.readFileSync(stable, "utf8"), '{"local":true}');
  assert.equal(fs.readFileSync(insiders, "utf8"), "{}");
});

test("main warns when the shipped MCP config needs uvx and the binary is missing", t => {
  const stderr = [];
  const exitCode = main([], installDeps(t, {
    spawnSync: () => ({ error: new Error("ENOENT") }),
    stderr: { write: (chunk) => stderr.push(chunk) },
  }));
  assert.equal(exitCode, 0);
  assert.match(stderr.join(""), /uvx/);
  assert.match(stderr.join(""), /docs\.astral\.sh\/uv/);
});

test("main stays silent when uvx answers", t => {
  const stderr = [];
  const probes = [];
  const exitCode = main([], installDeps(t, {
    spawnSync(command, args) {
      probes.push([command, ...args]);
      return { status: 0 };
    },
    stderr: { write: (chunk) => stderr.push(chunk) },
  }));
  assert.equal(exitCode, 0);
  assert.deepEqual(probes, [["uvx", "--version"]]);
  assert.doesNotMatch(stderr.join(""), /uvx/);
});


