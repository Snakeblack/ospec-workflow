"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const { PLUGIN_SOURCE } = require("./opencode-plugin.js");

test("the emitted plugin matches the LF golden when embedded functions use CRLF", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-plugin-crlf-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const config = fs.readFileSync(require.resolve("../opencode-config.js"), "utf8");
  fs.writeFileSync(path.join(dir, "opencode-config.js"), config.replace(/\r?\n/g, "\r\n"));
  const generator = path.join(dir, "target-profiles", "opencode-plugin.js");
  fs.mkdirSync(path.dirname(generator));
  fs.copyFileSync(require.resolve("./opencode-plugin.js"), generator);

  const golden = path.join(__dirname, "../../configure/__fixtures__/golden/opencode/.opencode/plugins/ospec.js");
  assert.equal(require(generator).PLUGIN_SOURCE, fs.readFileSync(golden, "utf8"));
});

function extractResolveBinary() {
  const { opencodeHook } = require("../opencode-config.js");
  return ({ here, extension, exists }) => opencodeHook(here, "pre-tool-use", extension, path.win32, exists);
}

function extractResolvePluginRoot() {
  const match = PLUGIN_SOURCE.match(/export function resolvePluginRoot\(([^)]*)\) \{([\s\S]*?)\n\}/);
  assert.ok(match, "plugin must export resolvePluginRoot for layout tests");
  return new Function("resolve", "join", "existsSync", `return function resolvePluginRoot(${match[1]}) {${match[2]}\n};`)(
    path.win32.resolve,
    path.win32.join,
    () => false,
  );
}

test("resolveBinary prefers the global OpenCode release directory", () => {
  const resolveBinary = extractResolveBinary();
  const pluginDir = "C:\\Users\\ManuelRetamozoGarcía\\.config\\opencode\\plugins";
  const globalBinary = "C:\\Users\\ManuelRetamozoGarcía\\.config\\opencode\\release\\dist\\ospec-hooks.exe";
  const localBinary = "C:\\Users\\ManuelRetamozoGarcía\\.config\\release\\dist\\ospec-hooks.exe";

  assert.equal(
    resolveBinary({ here: pluginDir, extension: ".exe", exists: (candidate) => candidate === globalBinary || candidate === localBinary }),
    globalBinary,
  );
});

test("resolveBinary falls back to the project-local release directory", () => {
  const resolveBinary = extractResolveBinary();
  const pluginDir = "C:\\repos\\proyecto\\.opencode\\plugins";
  const localBinary = "C:\\repos\\proyecto\\release\\dist\\ospec-hooks.exe";

  assert.equal(
    resolveBinary({ here: pluginDir, extension: ".exe", exists: (candidate) => candidate === localBinary }),
    localBinary,
  );
});

test("resolveBinary uses the local script without a binary", () => {
  const resolveBinary = extractResolveBinary();

  assert.equal(
    resolveBinary({ here: "C:\\repos\\proyecto\\.opencode\\plugins", extension: ".exe", exists: () => false }),
    "C:\\repos\\proyecto\\scripts\\hooks\\pre-tool-use.js",
  );
});

test("resolvePluginRoot prefers the global bundle root that carries skills/", () => {
  const resolvePluginRoot = extractResolvePluginRoot();
  const pluginDir = "C:\\Users\\ManuelRetamozoGarcía\\.config\\opencode\\plugins";
  const globalSkills = "C:\\Users\\ManuelRetamozoGarcía\\.config\\opencode\\skills";

  assert.equal(
    resolvePluginRoot({ here: pluginDir, exists: (candidate) => candidate === globalSkills }),
    "C:\\Users\\ManuelRetamozoGarcía\\.config\\opencode",
  );
});

test("resolvePluginRoot falls back to the project root for project plugins", () => {
  const resolvePluginRoot = extractResolvePluginRoot();
  const pluginDir = "C:\\repos\\proyecto\\.opencode\\plugins";
  const projectSkills = "C:\\repos\\proyecto\\skills";

  assert.equal(
    resolvePluginRoot({ here: pluginDir, exists: (candidate) => candidate === projectSkills }),
    "C:\\repos\\proyecto",
  );
});

test("resolvePluginRoot reports the global root when no bundle carries skills/", () => {
  const resolvePluginRoot = extractResolvePluginRoot();

  assert.equal(
    resolvePluginRoot({ here: "C:\\repos\\proyecto\\.opencode\\plugins", exists: () => false }),
    "C:\\repos\\proyecto\\.opencode",
  );
});

test("plugin source default-exports the dual v1/v2 definition OpenCode v2 loads", () => {
  // OpenCode v2 rejects a module without a default plugin definition
  // (PluginModule.LoadError: id plus setup or effect). The server entry keeps
  // the v1 object entrypoint working on OpenCode >= 1.18.29.
  assert.match(PLUGIN_SOURCE, /export default \{/);
  assert.match(PLUGIN_SOURCE, /id: "ospec"/);
  assert.match(PLUGIN_SOURCE, /server: OspecWorkflowPlugin/);
  assert.match(PLUGIN_SOURCE, /setup: setupOspecWorkflow/);
  // The v2 setup registers the same bridge: tool hook plus session.created subscription.
  assert.match(PLUGIN_SOURCE, /ctx\.tool\.hook\("execute\.before"/);
  assert.match(PLUGIN_SOURCE, /ctx\.event\.subscribe\(/);
  assert.match(PLUGIN_SOURCE, /ctx\.location\.directory/);
});

test("the plugin hands the binary the bundle root and the workspace cwd", () => {
  // A global plugin host runs with the opencode server's cwd: session-start
  // needs plugin_root to find skills/, and both hooks need cwd pinned to the
  // session workspace for relative paths and the git collaboration guard.
  assert.match(PLUGIN_SOURCE, /plugin_root: resolvePluginRoot\(\)/);
  assert.match(PLUGIN_SOURCE, /\{ cwd: directory \}/);
  assert.match(PLUGIN_SOURCE, /hookVerdict\(input && input\.tool, output && output\.args, directory\)/);
  assert.match(PLUGIN_SOURCE, /hookVerdict\(event && event\.tool, event && event\.input, directory, true\)/);
  assert.match(PLUGIN_SOURCE, /redactedResult\(event\.tool, event\.input, event\.result, directory\)/);
});

test("the emitted plugin bounds the child without a shell or a Windows console", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-plugin-hide-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "ospec.mjs");
  fs.writeFileSync(file, PLUGIN_SOURCE.replace(
    "return spawnSync(executable, hookArgs(hook, subcommand), options);",
    "return globalThis.__ospecHideStub(options);",
  ));
  const seen = [];
  globalThis.__ospecHideStub = (options) => {
    const { windowsHide, shell, timeout, killSignal, maxBuffer } = options;
    seen.push({ windowsHide, shell, timeout, killSignal, maxBuffer });
    return { status: 0, stdout: "" };
  };
  t.after(() => {
    delete globalThis.__ospecHideStub;
  });
  const mod = await import(pathToFileURL(file).href);
  const hooks = await mod.default.server({ directory: "/repo" });
  await hooks["tool.execute.before"]({ tool: "bash" }, { args: { command: "pwd" } });

  assert.deepEqual(seen, [{ windowsHide: true, shell: false, timeout: 4000, killSignal: "SIGKILL", maxBuffer: 1048576 }]);
});

test("emitted plugin loads as ESM and exercises both the v1 and v2 entrypoints", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-plugin-load-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "ospec.mjs");
  fs.writeFileSync(file, PLUGIN_SOURCE);

  const mod = await import(pathToFileURL(file).href);

  assert.equal(mod.default.id, "ospec");
  assert.equal(typeof mod.default.server, "function");
  assert.equal(typeof mod.default.setup, "function");

  // v1 entrypoint: OpenCode 1.x calls server() and consumes the hooks object.
  const v1Hooks = await mod.default.server({ directory: "/repo" });
  assert.equal(typeof v1Hooks.event, "function");
  assert.equal(typeof v1Hooks["tool.execute.before"], "function");
  assert.equal(typeof v1Hooks["tool.execute.after"], "function");

  // v2 entrypoint: setup() registers the tool hook and the event subscription.
  const registrations = [];
  const ctx = {
    location: { directory: "/repo" },
    tool: {
      hook: async (name, callback) => {
        registrations.push({ name, callback });
      },
    },
    permission: { hook: async () => {} },
    event: { subscribe: () => (async function* () {})() },
  };
  const cleanup = await mod.default.setup(ctx);

  assert.deepEqual(registrations.map((entry) => entry.name), ["execute.before", "execute.after"]);
  assert.equal(typeof registrations[0].callback, "function");
  assert.equal(typeof cleanup, "function");
});

// --- guard verdict -> native ask (E1.26) -----------------------------------

// The emitted module is exercised with the spawnSync boundary stubbed so the
// test drives the real hook wiring and observes what the bridge asks the host.
async function loadStubbedPlugin(t, verdict) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-plugin-ask-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "ospec.mjs");
  const stubbed = PLUGIN_SOURCE.replace(
    "return spawnSync(executable, hookArgs(hook, subcommand), options);",
    "return globalThis.__ospecHookStub(options);",
  );
  assert.notEqual(stubbed, PLUGIN_SOURCE, "plugin source must spawn the hook through the stubbable call");
  globalThis.__ospecHookStub = () => ({
    status: 0,
    stdout: verdict ? JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", ...verdict } }) : "",
  });
  t.after(() => {
    delete globalThis.__ospecHookStub;
  });
  fs.writeFileSync(file, stubbed);
  return import(pathToFileURL(file).href);
}

function fakeContext({ nativeAsk = true } = {}) {
  const registrations = { tool: [], permission: [], asserts: [] };
  const ctx = {
    app: { version: "2.0.32" },
    location: { directory: "/repo" },
    registrations,
    tool: {
      hook: async (name, callback) => {
        registrations.tool.push({ name, callback });
      },
    },
    permission: {
      hook: async (name, callback) => {
        registrations.permission.push({ name, callback });
      },
    },
    event: { subscribe: () => (async function* () {})() },
  };
  if (nativeAsk) {
    ctx.permission.assert = async (input) => {
      registrations.asserts.push(input);
    };
  }
  return ctx;
}

function toolEvent() {
  return {
    tool: "bash",
    input: { command: "pwd" },
    sessionID: "ses_ask",
    agent: "build",
    messageID: "msg_ask",
    id: "call_ask",
  };
}

function findHook(ctx, domain, name) {
  const registration = ctx.registrations[domain].find((entry) => entry.name === name);
  assert.ok(registration, `setup must register ${domain} hook ${name}`);
  return registration.callback;
}

test("v2 bridges an ask verdict to the host's native permission surface", async (t) => {
  const mod = await loadStubbedPlugin(t, { permissionDecision: "ask", permissionDecisionReason: "aviso del guard" });
  const ctx = fakeContext();
  await mod.default.setup(ctx);

  await findHook(ctx, "tool", "execute.before")(toolEvent());

  assert.deepEqual(ctx.registrations.asserts, [
    {
      sessionID: "ses_ask",
      agent: "build",
      action: "ospec",
      resources: ["bash", "pwd"],
      metadata: { reason: "aviso del guard" },
      source: { type: "tool", messageID: "msg_ask", id: "call_ask" },
    },
  ]);
});

test("v2 escalates the ospec action to ask in the permission evaluate hook", async (t) => {
  const mod = await loadStubbedPlugin(t, null);
  const ctx = fakeContext();
  await mod.default.setup(ctx);
  const evaluate = findHook(ctx, "permission", "evaluate");

  const ospec = { sessionID: "ses_ask", action: "ospec", resources: ["bash"], metadata: { reason: "aviso del guard" }, effect: "allow" };
  await evaluate(ospec);
  assert.equal(ospec.effect, "ask");
  assert.equal(ospec.message, "aviso del guard");

  const shell = { sessionID: "ses_ask", action: "shell", resources: ["*"], effect: "allow" };
  await evaluate(shell);
  assert.equal(shell.effect, "allow");
  assert.equal(shell.message, undefined);
});

test("v2 keeps deny as a hard block and never prompts", async (t) => {
  const mod = await loadStubbedPlugin(t, { permissionDecision: "deny", permissionDecisionReason: "orden destructiva" });
  const ctx = fakeContext();
  await mod.default.setup(ctx);

  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /orden destructiva/);
  assert.deepEqual(ctx.registrations.asserts, []);
});

test("v2 blocks an ask verdict when the runtime has no permission.assert (fail closed)", async (t) => {
  const mod = await loadStubbedPlugin(t, { permissionDecision: "ask", permissionDecisionReason: "aviso del guard" });
  const ctx = fakeContext({ nativeAsk: false });
  await mod.default.setup(ctx);

  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /aviso del guard/);
  assert.deepEqual(ctx.registrations.asserts, []);
});

test("v2 setup succeeds and fails closed when ctx.permission is absent on older v2 runtimes", async (t) => {
  const mod = await loadStubbedPlugin(t, { permissionDecision: "ask", permissionDecisionReason: "aviso del guard" });
  const ctx = fakeContext({ nativeAsk: false });
  delete ctx.permission;

  await mod.default.setup(ctx);

  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /aviso del guard/);
});

test("v2 omits source when messageID or id is absent and extracts file_path/target_file details", async (t) => {
  const mod = await loadStubbedPlugin(t, { permissionDecision: "ask", permissionDecisionReason: "lectura sensible" });
  const ctx = fakeContext();
  await mod.default.setup(ctx);

  await findHook(ctx, "tool", "execute.before")({
    tool: "read",
    input: { file_path: ".env.local" },
    sessionID: "ses_ask",
  });

  assert.deepEqual(ctx.registrations.asserts, [
    {
      sessionID: "ses_ask",
      action: "ospec",
      resources: ["read", ".env.local"],
      metadata: { reason: "lectura sensible" },
    },
  ]);
});

test("v1 keeps collapsing ask to a hard block (no native surface)", async (t) => {
  const mod = await loadStubbedPlugin(t, { permissionDecision: "ask", permissionDecisionReason: "aviso del guard" });
  const hooks = await mod.default.server({ directory: "/repo" });

  await assert.rejects(hooks["tool.execute.before"]({ tool: "bash" }, { args: { command: "pwd" } }), /aviso del guard/);
});


// --- tool result redaction (E1.27) ------------------------------------------

// Drives the emitted module with a stub that answers each hook subcommand.
async function loadPluginWithStub(t, stub, source = PLUGIN_SOURCE) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-plugin-redact-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "ospec.mjs");
  fs.writeFileSync(file, source.replace(
    "return spawnSync(executable, hookArgs(hook, subcommand), options);",
    "return globalThis.__ospecRedactStub(subcommand, options);",
  ));
  const calls = [];
  globalThis.__ospecRedactStub = (subcommand, options) => {
    calls.push({ subcommand, input: JSON.parse(options.input), redaction: options.env && options.env.OSPEC_OUTPUT_REDACTION });
    return stub(subcommand, JSON.parse(options.input));
  };
  t.after(() => {
    delete globalThis.__ospecRedactStub;
  });
  return { mod: await import(pathToFileURL(file).href), calls };
}

test("v1 and v2 reject nonempty invalid decisions even during auto without echoing output", async (t) => {
  const saved = process.env.OSPEC_AUTO_SESSION;
  t.after(() => {
    if (saved === undefined) delete process.env.OSPEC_AUTO_SESSION;
    else process.env.OSPEC_AUTO_SESSION = saved;
  });
  let answer;
  const { mod } = await loadPluginWithStub(t, () => answer);
  const v1 = await mod.default.server({ directory: "/repo" });
  const ctx = fakeContext();
  t.after(await mod.default.setup(ctx));
  const before = [() => v1["tool.execute.before"]({ tool: "read" }, { args: {} }),
    () => findHook(ctx, "tool", "execute.before")(toolEvent())];
  const advisory = '{"systemMessage":"[ospec advisory] note"}';
  for (const run of before) {
    delete process.env.OSPEC_AUTO_SESSION;
    answer = { status: 0, stdout: advisory };
    await assert.rejects(run, /invalid output/);
    process.env.OSPEC_AUTO_SESSION = "test";
    for (const stdout of ["null", "{}", " ", '{"error":"private"}', '{"hookSpecificOutput":false}',
      '{"hookSpecificOutput":{"hookEventName":"Stop","permissionDecision":"allow"}}',
      '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"private"}}']) {
      answer = { status: 0, stdout };
      await assert.rejects(run, { message: "[ospec-workflow] pre-tool-use invalid output" });
    }
    for (const stdout of ["", advisory, '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"allow"}}']) {
      answer = { status: 0, stdout };
      await run();
    }
    answer = { status: null, signal: "SIGTERM", stdout: "private", stderr: "private" };
    await assert.rejects(run, /failed: SIGTERM$/);
  }
  const event = shellResult();
  await findHook(ctx, "tool", "execute.after")(event);
  assert.match(event.result.output.output, /Salida retenida.*SIGTERM/);
  assert.doesNotMatch(JSON.stringify(event.result), /private|s3cr3t-Pass/);
});

const REDACTED_RESULT = {
  output: { exit: 0, output: "DB_PASSWORD=[REDACTED:assigned-secret]\n" },
  content: [{ type: "text", text: "DB_PASSWORD=[REDACTED:assigned-secret]\n" }],
};

function redactingStub(subcommand) {
  if (subcommand !== "post-tool-use") return { status: 0, stdout: "" };
  return { status: 0, stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", updatedToolOutput: REDACTED_RESULT, additionalContext: "note" } }) };
}

function shellResult() {
  return {
    tool: "shell",
    input: { command: "cat app.conf" },
    status: "completed",
    result: {
      output: { exit: 0, output: "DB_PASSWORD=s3cr3t-Pass\n" },
      content: [{ type: "text", text: "DB_PASSWORD=s3cr3t-Pass\n" }],
    },
  };
}

// Run a fixture with a clean environment. Keep the emitted spawn limits.
async function realHookContext(t, script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec hook á-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "ospec.mjs");
  fs.writeFileSync(path.join(dir, "hook.cjs"), script);
  const source = PLUGIN_SOURCE.replace(
    "spawnSync(executable, hookArgs(hook, subcommand), options)",
    'spawnSync(process.execPath, [join(here, "hook.cjs"), subcommand], { ...options, env: { SystemRoot: process.env.SystemRoot } })',
  );
  assert.notEqual(source, PLUGIN_SOURCE);
  fs.writeFileSync(file, source);
  const mod = await import(pathToFileURL(file).href);
  const ctx = fakeContext();
  ctx.location.directory = dir;
  t.after(await mod.default.setup(ctx));
  return ctx;
}

test("v2 kills a hung hook, denies before use and withholds output after use", async (t) => {
  const ctx = await realHookContext(t, `
    process.on("SIGTERM", () => {});
    require("node:fs").writeFileSync(process.argv[2], "started");
    setTimeout(() => {}, 10000);
  `);
  const start = performance.now();
  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /pre-tool-use.*timed out/i);
  assert.ok(performance.now() - start < 10000, "pre hook ran until the fixture's safety timer");
  assert.deepEqual(ctx.registrations.asserts, []);
  const event = shellResult();
  const after = performance.now();
  await findHook(ctx, "tool", "execute.after")(event);
  assert.ok(performance.now() - after < 10000, "post hook ran until the fixture's safety timer");
  for (const hook of ["pre-tool-use", "post-tool-use"]) {
    assert.ok(fs.existsSync(path.join(ctx.location.directory, hook)));
  }
  assert.match(event.result.output.output, /Salida retenida.*timed out/i);
  assert.equal(event.result.output.exit, 0);
  assert.doesNotMatch(JSON.stringify(event.result), /s3cr3t-Pass/);
});

test("v2 rejects oversized stdout and withholds on oversized stderr even with empty stdout", async (t) => {
  const ctx = await realHookContext(t, `
    const stream = process.argv[2] === "pre-tool-use" ? process.stdout : process.stderr;
    stream.write(" ".repeat(2 * 1024 * 1024));
  `);
  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /pre-tool-use.*output limit/i);
  const event = shellResult();
  await findHook(ctx, "tool", "execute.after")(event);
  assert.match(event.result.content[0].text, /Salida retenida.*output limit/i);
  assert.doesNotMatch(JSON.stringify(event.result), /s3cr3t-Pass/);
});

test("Windows explains how to replace a .cmd when the native guard is missing", async (t) => {
  const windows = PLUGIN_SOURCE.replace('process.platform === "win32"', "true");
  const { mod } = await loadPluginWithStub(t, () => ({ error: { code: "ENOENT" }, status: null }), windows);
  const ctx = fakeContext();
  await mod.default.setup(ctx);
  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /ospec-hooks\.exe.*Node.*\.cmd/);
});

test("v2 withholds malformed redaction output without echoing parser excerpts", async (t) => {
  const { mod } = await loadPluginWithStub(t, () => ({ status: 0, stdout: "s3cr3t-Pass" }));
  const ctx = fakeContext();
  await mod.default.setup(ctx);
  const event = shellResult();
  await findHook(ctx, "tool", "execute.after")(event);
  assert.match(event.result.output.output, /Salida retenida/);
  assert.doesNotMatch(JSON.stringify(event.result), /s3cr3t-Pass/);
});

test("v1 and v2 reject empty or non-regular local guards and withhold the result", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-empty-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "plugins/ospec.mjs");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, PLUGIN_SOURCE);
  fs.mkdirSync(path.join(root, "scripts/hooks"), { recursive: true });
  const plugin = (await import(pathToFileURL(file).href)).default;
  const v1 = await plugin.server({ directory: root });
  const ctx = fakeContext();
  ctx.location.directory = root;
  t.after(await plugin.setup(ctx));
  for (const create of [p => fs.writeFileSync(p, ""), p => fs.mkdirSync(p),
    (p, i) => fs.copyFileSync(path.join(__dirname, "../../hooks", i ? "pre-tool-use.js" : "post-tool-use.js"), p),
    p => fs.writeFileSync(p, '#!/usr/bin/env node\n\n"use strict";\n')]) {
    const files = ["pre", "post"].map(name => path.join(root, "scripts/hooks", name + "-tool-use.js"));
    files.forEach(create);
    await assert.rejects(v1["tool.execute.before"]({ tool: "read" }, {}), /invalid Node hook/);
    await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /invalid Node hook/);
    const output = { output: "private" }, event = shellResult();
    await v1["tool.execute.after"]({ tool: "read" }, output);
    await findHook(ctx, "tool", "execute.after")(event);
    assert.match(output.output, /Salida retenida/);
    assert.doesNotMatch(JSON.stringify(event.result), /s3cr3t-Pass/);
    files.forEach(p => fs.rmSync(p, { recursive: true }));
  }
});

test("v2 replaces a completed tool result with the redacted one", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, redactingStub);
  const ctx = fakeContext();
  await mod.default.setup(ctx);
  const event = shellResult();
  await findHook(ctx, "tool", "execute.after")(event);
  assert.deepEqual(event.result, REDACTED_RESULT);
  assert.deepEqual(calls[0], { subcommand: "post-tool-use", input: { tool_name: "shell", tool_input: { command: "cat app.conf" }, tool_response: shellResult().result }, redaction: undefined });
});

test("v2 tells its PreToolUse that reads come back redacted; v1 clears the flag", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, redactingStub);
  const ctx = fakeContext();
  await mod.default.setup(ctx);
  await findHook(ctx, "tool", "execute.before")(toolEvent());
  const hooks = await mod.default.server({ directory: "/repo" });
  await hooks["tool.execute.before"]({ tool: "bash" }, { args: { command: "pwd" } });
  assert.deepEqual(calls.map((call) => [call.subcommand, call.redaction]), [["pre-tool-use", "1"], ["pre-tool-use", ""]]);
});

test("v2 withholds the result when the redaction hook fails, and keeps a clean one", async (t) => {
  const failing = await loadPluginWithStub(t, () => ({ status: 1, stdout: "" }));
  const ctx = fakeContext();
  await failing.mod.default.setup(ctx);
  const event = shellResult();
  await findHook(ctx, "tool", "execute.after")(event);
  assert.equal(JSON.stringify(event.result).includes("s3cr3t-Pass"), false);
  assert.match(event.result.output.output, /Salida retenida/);
  assert.equal(event.result.output.exit, 0);

  const clean = await loadPluginWithStub(t, () => ({ status: 0, stdout: "" }));
  const cleanCtx = fakeContext();
  await clean.mod.default.setup(cleanCtx);
  const untouched = shellResult();
  await findHook(cleanCtx, "tool", "execute.after")(untouched);
  assert.deepEqual(untouched.result, shellResult().result);
  const failed = { tool: "shell", status: "error", error: new Error("x") };
  await findHook(cleanCtx, "tool", "execute.after")(failed);
  assert.equal(failed.result, undefined);
});

test("v1 rewrites the fields of the tool output in place", async (t) => {
  const { mod } = await loadPluginWithStub(t, (subcommand) => subcommand !== "post-tool-use"
    ? { status: 0, stdout: "" }
    : { status: 0, stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", updatedToolOutput: { title: "cat", output: "[REDACTED:github-token]", metadata: {} }, additionalContext: "note" } }) });
  const hooks = await mod.default.server({ directory: "/repo" });
  const output = { title: "cat", output: "token", metadata: {} };
  await hooks["tool.execute.after"]({ tool: "bash" }, output);
  assert.deepEqual(output, { title: "cat", output: "[REDACTED:github-token]", metadata: {} });
});

// --- end of turn -> Stop hook (E1.49) --------------------------------------

const ROOT_SESSION = { id: "ses_root", parentID: undefined };
const CHILD_SESSION = { id: "ses_child", parentID: "ses_root" };
const stopCalls = (calls) => calls.filter((call) => call.subcommand === "stop").map((call) => call.input);

test("v1 runs the Stop hook when the root session goes idle, never for a subagent or an unreadable session", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 0, stdout: '{"continue":true}' }));
  const sessions = { ses_root: ROOT_SESSION, ses_child: CHILD_SESSION };
  const client = {
    session: {
      get: async ({ path: { id } }) => {
        if (!sessions[id]) throw new Error("no such session");
        return { data: sessions[id] };
      },
    },
  };
  const hooks = await mod.default.server({ directory: "/repo", client });

  for (const sessionID of ["ses_child", "ses_gone", "ses_root"]) await hooks.event({ event: { type: "session.idle", properties: { sessionID } } });
  await hooks.event({ event: { type: "session.status", properties: { sessionID: "ses_root", status: { type: "idle" } } } });

  assert.deepEqual(stopCalls(calls), [{ cwd: "/repo", session_id: "ses_root", stop_hook_active: false }]);
});

test("v2 runs the Stop hook when the root session's execution ends, never for a subagent or another event", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 0, stdout: '{"continue":true}' }));
  const sessions = { ses_root: ROOT_SESSION, ses_child: CHILD_SESSION };
  const events = [
    { type: "session.execution.started", data: { sessionID: "ses_root" } },
    { type: "session.execution.succeeded", data: { sessionID: "ses_child" } },
    { type: "session.execution.succeeded", data: { sessionID: "ses_root" } },
    { type: "session.execution.interrupted", data: { sessionID: "ses_root" } },
    { type: "session.execution.failed", data: { sessionID: "ses_gone" } },
  ];
  const ctx = {
    ...fakeContext(),
    event: { subscribe: () => (async function* () { yield* events; })() },
    session: {
      get: async ({ sessionID }) => {
        if (!sessions[sessionID]) throw new Error("no such session");
        return sessions[sessionID];
      },
    },
  };
  await mod.default.setup(ctx);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(stopCalls(calls), [
    { cwd: "/repo", session_id: "ses_root", stop_hook_active: false },
    { cwd: "/repo", session_id: "ses_root", stop_hook_active: false },
  ]);
});

// E1.51 open-change-nudge: OpenCode has no hook answer to continue a turn, so
// the plugin sends the reason as the next prompt, once, and injects the open
// IDD changes without starting a turn.
const ASK = '{"decision":"block","reason":"ospec: continue fix-a"}';

// SessionIdle reports all descendants, but only a direct child wakes its parent.
function reviewer(childSessionID, sessionID = "ses_root") {
  const agent = "review-" + childSessionID.slice(4);
  return { kind: "subagent", sessionID, childSessionID, agent, description: "Run " + agent };
}

for (const version of ["2.3.0", "2.5.1", "2.7.0", "2.10.0"]) {
  test(`OpenCode ${version} waits across two reviewers, a continuation and a later turn`, async t => {
    const sent = [], snapshots = [], hooks = {};
    const { mod, calls } = await loadPluginWithStub(t, () => ({
      status: 0, stdout: sent.length ? '{"continue":true}' : ASK,
    }));
    const first = reviewer("ses_trust"), second = reviewer("ses_runtime");
    const idle = (background, sessionID = "ses_root") => hooks["experimental.idle"]({ sessionID, background });
    const end = (sessionID, status = "succeeded") => ({ type: "session.execution." + status, data: { sessionID } });
    const snapshot = () => snapshots.push([stopCalls(calls).length, sent.length]);
    const ctx = fakeContext();
    ctx.app.version = version;
    ctx.session = {
      hook: async (name, fn) => { hooks[name] = fn; },
      get: async ({ sessionID }) => sessionID === "ses_root" ? ROOT_SESSION : { id: sessionID, parentID: "ses_root" },
      prompt: async request => { sent.push(request); },
    };
    ctx.event.subscribe = async function* () {
      await idle([first, second]);
      yield end("ses_root");
      await idle([], second.childSessionID);
      yield end(second.childSessionID);
      await idle([first]);
      yield end("ses_root");
      snapshot();
      await idle([], first.childSessionID);
      yield end(first.childSessionID);
      await idle([]);
      yield end("ses_root");
      snapshot();
      await idle([first]);
      yield end("ses_root");
      await idle([reviewer("ses_other", first.childSessionID)]);
      yield end("ses_root");
      yield end("ses_root", "interrupted");
      yield end("ses_root", "failed");
      snapshot();
      await idle([]);
      yield end("ses_root");
      snapshot();
      await idle([{ kind: "shell", sessionID: "ses_root", shellID: "sh_1", command: "pwd" }]);
      yield end("ses_root");
      snapshot();
    };
    t.after(await mod.default.setup(ctx));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(snapshots, [[0, 0], [1, 1], [1, 1], [2, 1], [3, 1]]);
    const tools = { subagent: { description: "Delegate.", input: {} } };
    const reviewerContext = { agent: "review-trust", tools };
    const empty = { agent: "ospec-workflow", tools: {} };
    const orchestrator = { agent: "ospec-workflow", tools };
    for (const context of [reviewerContext, empty, orchestrator, orchestrator]) await hooks.context(context);
    assert.equal(reviewerContext.tools.subagent.description, "Delegate.");
    assert.deepEqual(empty.tools, {});
    assert.match(orchestrator.tools.subagent.description, /^Delegate\. OpenCode 2\.3\+.*parallel/);
    assert.equal(orchestrator.tools.subagent.description.match(/OpenCode/g).length, 1);
    assert.deepEqual(sent, [{ sessionID: "ses_root", text: "ospec: continue fix-a" }]);
    assert.deepEqual(stopCalls(calls).map(s => [s.session_id, s.stop_hook_active]),
      [["ses_root", false], ["ses_root", true], ["ses_root", false]]);
  });
}

test("the turn counter stays fenced until the last reviewer finishes", async t => {
  const { countTurn } = require("../../hooks/stop.js");
  const { readTurn } = require("../turn-fence.js");
  const ctx = fakeContext(), hooks = {};
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode turns á-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, ".git"));
  ctx.location.directory = root;
  ctx.app.version = "2.5.1";
  ctx.session = { hook: async (name, fn) => { hooks[name] = fn; }, get: async () => ROOT_SESSION };
  let written = Promise.resolve(null);
  const { mod } = await loadPluginWithStub(t, (command, input) => {
    if (command === "stop") written = written.then(() => countTurn(input));
    return { status: 0, stdout: '{"continue":true}' };
  });
  t.after(await mod.default.setup(ctx));
  const a = reviewer("ses_trust"), b = reviewer("ses_runtime");
  for (const [background, count] of [[[a, b], null], [[b], null], [[], 1], [[a], 1], [[], 2]]) {
    await hooks["experimental.idle"]({ sessionID: "ses_root", background });
    assert.equal(await written, null);
    assert.equal(readTurn(root), count);
  }
});

test("tool guards survive an unavailable idle hook without counting execution events", async t => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 1, stdout: "" }));
  const ctx = fakeContext();
  ctx.app.version = "2.5.1";
  ctx.session = {
    hook: async name => { if (name === "experimental.idle") throw new Error("unavailable"); },
    get: async () => ROOT_SESSION,
  };
  ctx.event.subscribe = async function* () {
    yield { type: "session.execution.succeeded", data: { sessionID: "ses_root" } };
  };
  t.after(await mod.default.setup(ctx));
  await assert.rejects(findHook(ctx, "tool", "execute.before")(toolEvent()), /pre-tool-use hook failed/);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(stopCalls(calls), []);
});

test("OpenCode waits for reliable idle data and a matching root even if execution succeeds", async t => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 0, stdout: ASK }));
  for (const version of ["2.2.1", "2.5.1", "unknown"]) {
    const ctx = fakeContext(), hooks = {};
    ctx.app.version = version;
    ctx.session = {
      hook: async (name, fn) => { hooks[name] = fn; },
      get: async ({ sessionID }) => {
        if (sessionID === "ses_gone") throw new Error("gone");
        return ROOT_SESSION;
      },
    };
    ctx.event.subscribe = async function* () {
      yield { type: "session.execution.succeeded", data: { sessionID: "ses_root" } };
    };
    t.after(await mod.default.setup(ctx));
    await new Promise(resolve => setImmediate(resolve));
    const idle = hooks["experimental.idle"];
    assert.equal(typeof hooks.context, version === "2.5.1" ? "function" : "undefined", version);
    if (version === "2.2.1") {
      assert.equal(idle, undefined);
      assert.equal(stopCalls(calls).length, 1);
      continue;
    }
    for (const background of [null, {}, undefined, [null], [{}], [{ kind: "unknown" }]]) {
      await idle({ sessionID: "ses_root", background });
    }
    for (const sessionID of ["", "ses_gone", "ses_wrong"]) await idle({ sessionID, background: [] });
    assert.equal(stopCalls(calls).length, 1);
  }
});
const CONTEXT = '{"status":"ok","hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"ospec: fix-a is open"}}';

test("session-start and stop ignore even valid JSON written before the deadline failure", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, (subcommand) => ({
    status: null, error: { code: "ETIMEDOUT" }, stdout: subcommand === "stop" ? ASK : CONTEXT,
  }));
  const prompts = [];
  const session = { get: async () => ({ data: ROOT_SESSION }), prompt: (request) => prompts.push(request) };
  const hooks = await mod.default.server({ directory: "/repo", client: { session } });
  await hooks.event({ event: { type: "session.created", properties: { info: ROOT_SESSION } } });
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: ROOT_SESSION.id } } });
  assert.deepEqual(calls.map((call) => call.subcommand), ["session-start", "stop"]);
  assert.deepEqual(prompts, []);
});

test("v1 sends the Stop hook's reason as the next prompt and marks the turn it starts", async (t) => {
  let answer = ASK;
  const { mod, calls } = await loadPluginWithStub(t, (subcommand) => ({ status: 0, stdout: subcommand === "stop" ? answer : CONTEXT }));
  const prompts = [];
  const client = {
    session: {
      get: async () => ({ data: ROOT_SESSION }),
      prompt: async (request) => { prompts.push(["prompt", request]); },
      promptAsync: async (request) => { prompts.push(["promptAsync", request]); },
    },
  };
  const hooks = await mod.default.server({ directory: "/repo", client });
  await hooks.event({ event: { type: "session.created", properties: { info: ROOT_SESSION } } });
  await hooks.event({ event: { type: "session.created", properties: { info: CHILD_SESSION } } });
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "ses_root" } } });
  answer = '{"continue":true}';
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "ses_root" } } });
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "ses_root" } } });

  assert.deepEqual(calls.filter((call) => call.subcommand === "session-start").map((call) => call.input.session_id), ["ses_root", undefined]);
  assert.deepEqual(prompts, [
    ["prompt", { path: { id: "ses_root" }, body: { noReply: true, parts: [{ type: "text", text: "ospec: fix-a is open" }] } }],
    ["promptAsync", { path: { id: "ses_root" }, body: { parts: [{ type: "text", text: "ospec: continue fix-a" }] } }],
  ]);
  assert.deepEqual(stopCalls(calls).map((input) => input.stop_hook_active), [false, true, false]);
});

test("v2 sends the Stop hook's reason as the next prompt and injects the open changes as instructions", async (t) => {
  // Like the hook, it asks nothing in a turn that already continues one.
  const { mod, calls } = await loadPluginWithStub(t, (subcommand, input) => ({ status: 0, stdout: subcommand !== "stop" ? CONTEXT : input.stop_hook_active ? '{"continue":true}' : ASK }));
  const sent = [];
  const events = [
    { type: "session.created", data: { sessionID: "ses_root" } },
    { type: "session.created", data: { sessionID: "ses_child", parentID: "ses_root" } },
    { type: "session.execution.succeeded", data: { sessionID: "ses_root" } },
    { type: "session.execution.succeeded", data: { sessionID: "ses_root" } },
  ];
  const ctx = {
    ...fakeContext(),
    event: { subscribe: () => (async function* () { yield* events; })() },
    session: {
      get: async () => ROOT_SESSION,
      prompt: async (request) => { sent.push(["prompt", request]); },
      instructions: { entry: { put: async (request) => { sent.push(["instructions", request]); } } },
    },
  };
  await mod.default.setup(ctx);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(sent, [
    ["instructions", { sessionID: "ses_root", key: "ospec-open-changes", value: "ospec: fix-a is open" }],
    ["prompt", { sessionID: "ses_root", text: "ospec: continue fix-a" }],
  ]);
  assert.deepEqual(stopCalls(calls).map((input) => input.stop_hook_active), [false, true], "the turn the plugin started tells the hook");
  assert.deepEqual(calls.filter((call) => call.subcommand === "session-start").map((call) => call.input.session_id), ["ses_root", undefined]);
});

test("v2 without instructions entries injects the open changes as a synthetic message", async (t) => {
  const { mod } = await loadPluginWithStub(t, () => ({ status: 0, stdout: CONTEXT }));
  const sent = [];
  const ctx = {
    ...fakeContext(),
    event: { subscribe: () => (async function* () { yield { type: "session.created", data: { sessionID: "ses_root" } }; })() },
    session: { get: async () => ROOT_SESSION, synthetic: async (request) => { sent.push(request); } },
  };
  await mod.default.setup(ctx);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(sent, [{ sessionID: "ses_root", text: "ospec: fix-a is open" }]);
});

// E1.143: in a cold `opencode run --standalone` (OpenCode 2.5.1) the plugin
// subscribes after session.created is published, so the first prompt of each
// root session carries the open changes instead.
function promptContext({ events = [], sessions = { ses_root: ROOT_SESSION, ses_child: CHILD_SESSION }, entries = true } = {}) {
  const sent = [];
  const prompts = [];
  const session = {
    hook: async (name, callback) => {
      if (name === "prompt") prompts.push(callback);
    },
    get: async ({ sessionID }) => {
      if (!sessions[sessionID]) throw new Error("no such session");
      return sessions[sessionID];
    },
    synthetic: async (request) => { sent.push(["synthetic", request]); },
  };
  if (entries) {
    session.instructions = { entry: { put: async (request) => { sent.push(["instructions", request]); } } };
  }
  const ctx = { ...fakeContext(), event: { subscribe: () => (async function* () { yield* events; })() }, session };
  const prompt = (sessionID) => {
    assert.equal(prompts.length, 1, "setup must register one session prompt hook");
    return prompts[0]({ sessionID, messageID: `msg_${sessionID}`, prompt: { text: "hi" }, delivery: "immediate" });
  };
  return { ctx, sent, prompt };
}

const sessionStartCalls = (calls) => calls.filter((call) => call.subcommand === "session-start").map((call) => call.input.session_id);

test("v2 injects the open changes at the first prompt of a root session whose session.created never reached the plugin", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 0, stdout: CONTEXT }));
  const { ctx, sent, prompt } = promptContext();
  await mod.default.setup(ctx);

  for (const sessionID of ["ses_root", "ses_child", "ses_gone", "ses_root"]) await prompt(sessionID);

  assert.deepEqual(sent, [["instructions", { sessionID: "ses_root", key: "ospec-open-changes", value: "ospec: fix-a is open" }]]);
  assert.deepEqual(sessionStartCalls(calls), ["ses_root"], "a subagent or an unreadable session gets nothing, and a root session only once");
});

test("v2 injects once per root session when both session.created and the first prompt reach the plugin, in either order", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 0, stdout: CONTEXT }));
  let release;
  const late = new Promise((resolve) => { release = resolve; });
  const sessions = { ses_early: { id: "ses_early" }, ses_late: { id: "ses_late" } };
  const { ctx, sent, prompt } = promptContext({ sessions });
  ctx.event = {
    subscribe: () => (async function* () {
      yield { type: "session.created", data: { sessionID: "ses_early" } };
      await late;
      yield { type: "session.created", data: { sessionID: "ses_late" } };
    })(),
  };
  await mod.default.setup(ctx);
  await new Promise((resolve) => setImmediate(resolve));

  await prompt("ses_early");
  await prompt("ses_late");
  release();
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(sent.map(([, request]) => request.sessionID), ["ses_early", "ses_late"]);
  assert.deepEqual(sessionStartCalls(calls), ["ses_early", "ses_late"]);
});

test("v2 leaves the first prompt alone on a runtime without instructions entries, so a resumed session gets no second synthetic message", async (t) => {
  const { mod, calls } = await loadPluginWithStub(t, () => ({ status: 0, stdout: CONTEXT }));
  const { ctx, sent, prompt } = promptContext({ entries: false });
  await mod.default.setup(ctx);

  await prompt("ses_root");

  assert.deepEqual(sent, []);
  assert.deepEqual(sessionStartCalls(calls), []);
});
