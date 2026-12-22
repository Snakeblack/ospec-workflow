"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const {
  SUBCOMMANDS,
  hostBinarySuffix,
  binaryCandidates,
  resolveBinary,
  resolveInvocation,
  normalizeCodexHookOutput,
  normalizeAntigravityHookOutput,
  stripUtf8Bom,
  isCursorInstall,
  adaptCursorHookInput,
  normalizeCursorHookOutput,
  isCursorHost,
  isClaudeCodeHost,
} = require("./ospec-hooks-launch.js");

// The marks of an automatic run change what the guard decides and make it
// record permission requests in the run's folder: these tests run outside one.
for (const name of ["OSPEC_AUTO_RUN", "OSPEC_AUTO_SESSION", "OSPEC_AUTO_ALLOW"]) delete process.env[name];

const HOOKS_DIR = path.join("plugins", "ospec-workflow", "scripts", "hooks");

test("launcher bounds children and reports PreToolUse failures through each adapter", (t) => {
  const cp = require('node:child_process');
  const fs = require('node:fs');
  const originalSpawn = cp.spawnSync;
  const originalRead = fs.readFileSync;
  const originalWrite = process.stdout.write;
  const originalErrorWrite = process.stderr.write;
  const originalTarget = process.env.OSPEC_TARGET;
  let outcome;
  let options;
  cp.spawnSync = (_command, _args, opts) => { options = opts; return outcome; };
  fs.readFileSync = (file, encoding) => file === 0 ? '{}' : originalRead(file, encoding);
  process.stderr.write = () => true;
  t.after(() => {
    cp.spawnSync = originalSpawn;
    fs.readFileSync = originalRead;
    process.stdout.write = originalWrite;
    process.stderr.write = originalErrorWrite;
    if (originalTarget === undefined) delete process.env.OSPEC_TARGET;
    else process.env.OSPEC_TARGET = originalTarget;
    delete require.cache[require.resolve('./ospec-hooks-launch.js')];
  });
  delete require.cache[require.resolve('./ospec-hooks-launch.js')];
  const launcher = require('./ospec-hooks-launch.js');
  for (const target of ['claude', 'codex', 'cursor', 'github-copilot', 'vscode', 'opencode', 'antigravity']) {
    process.env.OSPEC_TARGET = target;
    for (const mode of ['default', 'bypassPermissions']) {
    const stdin = target === 'antigravity'
      ? JSON.stringify({ permission_mode: mode, toolCall: { name: 'view_file', args: { AbsolutePath: path.join(__dirname, 'a') } }, workspacePaths: [__dirname] })
      : JSON.stringify({ permission_mode: mode });
    fs.readFileSync = (file, encoding) => file === 0 ? stdin : originalRead(file, encoding);
    for (const failure of [
      { error: Object.assign(new Error('start failed'), { code: 'ENOENT' }), status: null },
      { error: Object.assign(new Error('deadline'), { code: 'ETIMEDOUT' }), status: null },
      { status: 7, stdout: '{"hookSpecificOutput":{"permissionDecision":"allow"}}' },
      { status: null, signal: 'SIGTERM', stdout: '' },
      { status: 0, stdout: 'invalid output' },
      { status: 0, stdout: '1' },
      { status: 0, stdout: '{"continue":true}' },
    ]) {
      outcome = failure;
      options = undefined;
      const written = [];
      process.stdout.write = (chunk) => { written.push(String(chunk)); return true; };
      assert.equal(launcher.main(['pre-tool-use'], HOOKS_DIR), 0);
      process.stdout.write = originalWrite;
      assert.ok(options.timeout > 0 && options.timeout < 5000, 'deadline must precede the host deadline');
      assert.equal(options.killSignal, 'SIGKILL', 'a child must not defeat the deadline by handling SIGTERM');
      const output = JSON.parse(written.join(''));
      if (target === 'cursor') {
        assert.equal(output.permission, 'allow');
        assert.match(output.agent_message, /could not inspect/);
      } else if (target === 'codex') {
        assert.match(output.hookSpecificOutput.additionalContext, /could not inspect/);
        assert.equal(output.hookSpecificOutput.permissionDecision, undefined);
      } else if (target === 'antigravity') {
        // agy sends no permission mode: inspection failures use force_ask so
        // cached Always Allow rules cannot bypass an uninspected call.
        assert.equal(output.decision, 'force_ask');
        assert.match(output.reason, /could not inspect/);
      } else {
        assert.equal(output.hookSpecificOutput.permissionDecision, mode === 'bypassPermissions' ? 'allow' : 'ask');
        assert.match(output.hookSpecificOutput.permissionDecisionReason, /could not inspect/);
      }
    }
    }
  }
  process.env.OSPEC_TARGET = 'claude';
  fs.readFileSync = (file, encoding) => file === 0 ? '{"permission_mode":"bypassPermissions"}' : originalRead(file, encoding);
  outcome = { error: Object.assign(new Error('deadline'), { code: 'ETIMEDOUT' }), status: null };
  const written = [];
  process.stdout.write = (chunk) => { written.push(String(chunk)); return true; };
  assert.equal(launcher.main(['pre-tool-use'], HOOKS_DIR), 0);
  process.stdout.write = originalWrite;
  const output = JSON.parse(written.join(''));
  assert.equal(output.hookSpecificOutput.permissionDecision, 'allow');
  assert.match(output.systemMessage, /ospec advisory/);
});

test('launcher timeout terminates a real child and returns a visible inspection failure', (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ospec-launch-deadline-'));
  const hook = path.join(root, 'pre-tool-use.js');
  fs.writeFileSync(hook, "process.on('SIGTERM', () => {}); setTimeout(() => process.stdout.write('completed'), 8000);");
  t.after(() => { fs.unlinkSync(hook); fs.rmdirSync(root); });
  const launcherPath = require.resolve('./ospec-hooks-launch.js');
  const env = { ...process.env, OSPEC_TARGET: 'claude' };
  const result = spawnSync(process.execPath, ['-e', 'process.exitCode = require(process.argv[1]).main(["pre-tool-use"], process.argv[2]);', launcherPath, root], {
    input: '{}', encoding: 'utf8', env, timeout: 10000, killSignal: 'SIGKILL',
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0);
  const output = JSON.parse(result.stdout);
  assert.equal(output.hookSpecificOutput.permissionDecision, 'ask');
  assert.match(output.hookSpecificOutput.permissionDecisionReason, /ETIMEDOUT/);
  assert.doesNotMatch(result.stdout, /completed/);
});

// REQ-hooks-025: a child that exits before reading an input larger than the
// pipe buffer also comes back as EPIPE. Its exit code or signal names the
// failure; after exit 0 EPIPE stays the reason, since the child decided
// without reading the whole call.
test("a child that exits without reading a large input names its exit or signal, and EPIPE only after exit 0", { skip: process.platform === "win32" }, (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-launch-unread-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const allow = JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "unread" } });
  const launcherPath = require.resolve("./ospec-hooks-launch.js");
  const large = JSON.stringify({ padding: "x".repeat(1 << 20) });
  for (const [label, hook, reason] of [
    ["exit 1", "process.exit(1);", "exit 1"],
    ["signal", "process.kill(process.pid, 'SIGKILL');", "SIGKILL"],
    ["exit 0", `process.stdout.write(${JSON.stringify(allow)});`, "EPIPE"],
  ]) {
    fs.writeFileSync(path.join(root, "pre-tool-use.js"), hook);
    const result = spawnSync(process.execPath, ["-e", "process.exitCode = require(process.argv[1]).main([\"pre-tool-use\"], process.argv[2]);", launcherPath, root], {
      input: large, encoding: "utf8", env: { ...process.env, OSPEC_TARGET: "claude" }, timeout: 10000, killSignal: "SIGKILL",
    });
    const output = JSON.parse(result.stdout).hookSpecificOutput;
    assert.equal(output.permissionDecision, "ask", label);
    assert.equal(output.permissionDecisionReason, `The safety hook could not inspect this tool call: ${reason}`, label);
  }
});

// REQ-hooks-031: a binary the system cannot start (no execute bit, another
// architecture) gives way to the Node hook; one that ran and failed does not.
test("a binary that cannot start falls back to the Node hook, and one that ran does not", { skip: process.platform === "win32" }, (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-launch-broken-bin-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const allow = { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "node hook" } };
  fs.writeFileSync(path.join(root, "pre-tool-use.js"), `require("node:fs").readFileSync(0); process.stdout.write(${JSON.stringify(JSON.stringify(allow))});`);
  const binary = path.join(root, "ospec-hooks");
  const launcherPath = require.resolve("./ospec-hooks-launch.js");
  const run = (input = "{}") => spawnSync(process.execPath, ["-e", "process.exitCode = require(process.argv[1]).main([\"pre-tool-use\"], process.argv[2]);", launcherPath, root], {
    input, encoding: "utf8", env: { ...process.env, OSPEC_TARGET: "claude" }, timeout: 10000, killSignal: "SIGKILL",
  });

  // An ELF header for a machine no system runs. macOS reports ENOEXEC; Linux
  // hands it to /bin/sh, which exits 126 under bash and 127 under dash. That
  // shell exits without reading stdin, so an input larger than the pipe
  // buffer also comes back as EPIPE.
  const foreign = Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0x99, 0x99]), Buffer.alloc(64)]);
  const large = JSON.stringify({ padding: "x".repeat(1 << 20) });
  for (const [label, content, mode, reason, input] of [
    ["no execute bit", "#!/bin/sh\nexit 0\n", 0o644, "EACCES"],
    ["foreign architecture", foreign, 0o755, "ENOEXEC|exit 126|exit 127"],
    ["foreign architecture, stdin larger than the pipe buffer", foreign, 0o755, "ENOEXEC|exit 126|exit 127", large],
  ]) {
    fs.writeFileSync(binary, content);
    fs.chmodSync(binary, mode);
    const result = run(input);
    assert.equal(result.status, 0, label);
    assert.deepEqual(JSON.parse(result.stdout), allow, label);
    assert.match(result.stderr, new RegExp(`\\[ospec warn\\] the ospec-hooks binary could not start \\((${reason})\\); ran the Node hook`), label);
  }

  fs.writeFileSync(binary, "#!/bin/sh\nexit 3\n");
  fs.chmodSync(binary, 0o755);
  const failed = run();
  const output = JSON.parse(failed.stdout);
  assert.equal(output.hookSpecificOutput.permissionDecision, "ask", "a binary that ran and failed is not retried");
  assert.match(output.hookSpecificOutput.permissionDecisionReason, /exit 3/);
  assert.doesNotMatch(failed.stderr, /ospec warn/);
  const unread = run(large);
  const unreadOutput = JSON.parse(unread.stdout).hookSpecificOutput;
  assert.equal(unreadOutput.permissionDecision, "ask", "EPIPE with another exit code is not retried");
  assert.match(unreadOutput.permissionDecisionReason, /: exit 3$/);
  assert.doesNotMatch(unread.stderr, /ospec warn/);

  // The Node hook of the retry fails the same way: its exit names the failure.
  fs.writeFileSync(binary, foreign);
  fs.chmodSync(binary, 0o755);
  fs.writeFileSync(path.join(root, "pre-tool-use.js"), "process.exit(1);");
  const retried = run(large);
  assert.match(retried.stderr, /\[ospec warn\] the ospec-hooks binary could not start/);
  assert.match(JSON.parse(retried.stdout).hookSpecificOutput.permissionDecisionReason, /: exit 1$/);
});

test("SUBCOMMANDS covers exactly the six hook events", () => {
  assert.deepEqual(
    [...SUBCOMMANDS].sort(),
    ["post-tool-use", "pre-compact", "pre-tool-use", "session-start", "stop", "subagent-stop"],
  );
});

// Mocks the child and the hook stdin, runs main(argv) and returns what the
// launcher wrote plus the options it spawned the child with.
function runLauncher(t, { argv, stdin, outcome, target = "claude", scriptDir = HOOKS_DIR }) {
  const cp = require("node:child_process");
  const fs = require("node:fs");
  const saved = { spawn: cp.spawnSync, read: fs.readFileSync, write: process.stdout.write, error: process.stderr.write, target: process.env.OSPEC_TARGET };
  let options;
  cp.spawnSync = (_command, _args, opts) => {
    options = opts;
    if (outcome instanceof Error) throw outcome;
    return outcome;
  };
  fs.readFileSync = (file, encoding) => (file === 0 ? stdin : saved.read(file, encoding));
  process.stderr.write = () => true;
  if (target === null) delete process.env.OSPEC_TARGET;
  else process.env.OSPEC_TARGET = target;
  const restore = () => {
    cp.spawnSync = saved.spawn;
    fs.readFileSync = saved.read;
    process.stdout.write = saved.write;
    process.stderr.write = saved.error;
    if (saved.target === undefined) delete process.env.OSPEC_TARGET;
    else process.env.OSPEC_TARGET = saved.target;
    delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  };
  t.after(restore);
  delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  const launcher = require("./ospec-hooks-launch.js");
  const written = [];
  process.stdout.write = (chunk) => { written.push(String(chunk)); return true; };
  const code = launcher.main(argv, scriptDir);
  restore();
  return { code, written: written.join(""), options };
}

// claude-router: the Claude Code SessionStart keeps the router in the launcher.
function routerPlugin(t) {
  const fs = require("node:fs");
  const os = require("node:os");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-launch-router-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const plugin = path.join(base, "plugin");
  fs.mkdirSync(path.join(plugin, "global-instructions"), { recursive: true });
  fs.writeFileSync(path.join(plugin, "global-instructions", "CLAUDE.md"), "# ospec-workflow\n\nrouter\n");
  const saved = { config: process.env.CLAUDE_CONFIG_DIR, off: process.env.DISABLE_ROUTER_NOTICE };
  process.env.CLAUDE_CONFIG_DIR = path.join(base, "config");
  delete process.env.DISABLE_ROUTER_NOTICE;
  t.after(() => {
    for (const [name, value] of [["CLAUDE_CONFIG_DIR", saved.config], ["DISABLE_ROUTER_NOTICE", saved.off]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  return { base, scriptDir: path.join(plugin, "scripts", "hooks"), rules: path.join(base, "config", "rules", "ospec-workflow.md") };
}

test("--claude-router adds the notice to the SessionStart answer of a session without a router", (t) => {
  const { NOTICE } = require("../lib/claude-router.js");
  const plugin = routerPlugin(t);
  const outcome = { status: 0, stdout: '{"status":"ok","ospecDetected":false}\n', stderr: "" };
  const stdin = JSON.stringify({ source: "startup", cwd: plugin.base });
  const flagged = runLauncher(t, { argv: ["session-start", "--claude-router"], stdin, outcome, scriptDir: plugin.scriptDir });
  assert.equal(flagged.code, 0);
  assert.deepEqual(JSON.parse(flagged.written), { status: "ok", ospecDetected: false, systemMessage: NOTICE });

  const plain = runLauncher(t, { argv: ["session-start"], stdin, outcome, scriptDir: plugin.scriptDir });
  assert.equal(plain.written, outcome.stdout, "without the flag (VS Code) nothing is added");
  const resumed = runLauncher(t, { argv: ["session-start", "--claude-router"], stdin: JSON.stringify({ source: "resume" }), outcome, scriptDir: plugin.scriptDir });
  assert.equal(resumed.written, outcome.stdout, "only a startup is announced");
  const unreadable = runLauncher(t, { argv: ["session-start", "--claude-router"], stdin: "not json", outcome, scriptDir: plugin.scriptDir });
  assert.equal(unreadable.written, outcome.stdout, "a failed step costs the notice, not the answer");
});

test("Claude SessionStart adds local guard warnings to the child message even on resume", (t) => {
  const fs = require("node:fs");
  const plugin = routerPlugin(t);
  fs.mkdirSync(path.join(plugin.base, ".claude"));
  fs.writeFileSync(path.join(plugin.base, ".claude", "settings.local.json"), JSON.stringify({ disableAllHooks: true, env: { DISABLE_AGENT_SHIELD: "true" } }));
  const outcome = { status: 0, stdout: '{"systemMessage":"child"}', stderr: "" };
  const stdin = JSON.stringify({ source: "resume", cwd: plugin.base });
  const run = (...argv) => runLauncher(t, { argv, stdin, outcome, scriptDir: plugin.scriptDir });
  const message = JSON.parse(run("session-start", "--claude-router").written).systemMessage;
  assert.match(message, /^child\n.*settings\.local\.json.*disableAllHooks/);
  assert.match(message, /DISABLE_AGENT_SHIELD/);
  assert.equal(run("session-start").written, outcome.stdout);
  outcome.status = 3;
  const failed = JSON.parse(run("session-start", "--claude-router").written);
  assert.equal(failed.continue, true);
  assert.match(failed.systemMessage, /Hook session-start failed.*\n.*settings\.local\.json.*remove disableAllHooks/);
  outcome.status = 0;
  t.mock.method(require("../lib/claude-router.js"), "sessionStartRouter", () => { throw new Error("unavailable"); });
  assert.match(JSON.parse(run("session-start", "--claude-router").written).systemMessage, /^child\n.*settings\.local\.json.*disableAllHooks/);
});

test("--claude-router runs before the child and still refreshes when the child fails", (t) => {
  const fs = require("node:fs");
  const router = require("../lib/claude-router.js");
  const plugin = routerPlugin(t);
  const pluginRoot = path.resolve(plugin.scriptDir, "../..");
  fs.mkdirSync(path.join(pluginRoot, ".claude-plugin"), { recursive: true });
  fs.writeFileSync(path.join(pluginRoot, ".claude-plugin", "plugin.json"), JSON.stringify({ version: "1.0.0" }));
  router.install({ pluginRoot, configDir: process.env.CLAUDE_CONFIG_DIR });
  fs.writeFileSync(path.join(pluginRoot, "global-instructions", "CLAUDE.md"), "# ospec-workflow\n\nrouter v2\n");
  fs.writeFileSync(path.join(pluginRoot, ".claude-plugin", "plugin.json"), JSON.stringify({ version: "1.1.0" }));
  const failed = runLauncher(t, { argv: ["session-start", "--claude-router"], stdin: JSON.stringify({ source: "startup" }), outcome: { status: 3, stdout: "", stderr: "" }, scriptDir: plugin.scriptDir });
  assert.doesNotMatch(failed.written, /router is not installed/, "a refreshed router needs no notice");
  assert.equal(fs.readFileSync(plugin.rules, "utf8"), "# ospec-workflow\n\nrouter v2\n");
});

test("withSystemMessage joins an earlier message and leaves a non-JSON answer alone", () => {
  const { withSystemMessage } = require("./ospec-hooks-launch.js");
  assert.deepEqual(JSON.parse(withSystemMessage('{"systemMessage":"first"}', "second")), { systemMessage: "first\nsecond" });
  assert.deepEqual(JSON.parse(withSystemMessage("", "only")), { systemMessage: "only" });
  assert.equal(withSystemMessage("plain text", "lost"), "plain text");
});

test("--output-redaction tells the PreToolUse child that the host redacts reads, and only then", (t) => {
  const previous = process.env.OSPEC_OUTPUT_REDACTION;
  process.env.OSPEC_OUTPUT_REDACTION = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.OSPEC_OUTPUT_REDACTION;
    else process.env.OSPEC_OUTPUT_REDACTION = previous;
  });
  const outcome = { status: 0, stdout: "", stderr: "" };
  const flagged = runLauncher(t, { argv: ["pre-tool-use", "--output-redaction"], stdin: "{}", outcome });
  assert.equal(flagged.options.env.OSPEC_OUTPUT_REDACTION, "1");
  const plain = runLauncher(t, { argv: ["pre-tool-use"], stdin: "{}", outcome });
  assert.equal(plain.options.env.OSPEC_OUTPUT_REDACTION, "", "an inherited value never enables it");
});

test("--summary-instructions tells the PreCompact child that the host reads summary instructions, and only then", (t) => {
  const previous = process.env.OSPEC_SUMMARY_INSTRUCTIONS;
  process.env.OSPEC_SUMMARY_INSTRUCTIONS = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.OSPEC_SUMMARY_INSTRUCTIONS;
    else process.env.OSPEC_SUMMARY_INSTRUCTIONS = previous;
  });
  const outcome = { status: 0, stdout: "These instructions come from the ospec PreCompact hook.\n", stderr: "" };
  const flagged = runLauncher(t, { argv: ["pre-compact", "--summary-instructions"], stdin: "{}", outcome });
  assert.equal(flagged.options.env.OSPEC_SUMMARY_INSTRUCTIONS, "1");
  assert.equal(flagged.written, outcome.stdout, "the plain-text instructions reach Claude Code unchanged");
  const plain = runLauncher(t, { argv: ["pre-compact"], stdin: "{}", outcome: { status: 0, stdout: '{"continue":true}' } });
  assert.equal(plain.options.env.OSPEC_SUMMARY_INSTRUCTIONS, "", "an inherited value never enables it");
});

test("a failed PreCompact child still gives the summary instructions when the host reads them", (t) => {
  const outcome = { status: 1, stdout: "", stderr: "boom" };
  const flagged = runLauncher(t, { argv: ["pre-compact", "--summary-instructions"], stdin: "{}", outcome });
  assert.equal(flagged.code, 0);
  assert.equal(flagged.written, require("./pre-compact.js").summaryInstructions());
  const plain = JSON.parse(runLauncher(t, { argv: ["pre-compact"], stdin: "{}", outcome }).written);
  assert.equal(plain.continue, true);
  assert.match(plain.systemMessage, /Hook pre-compact failed/);
});

test("[REQ-hooks-035] an advisory with no decision reaches each host as no decision", (t) => {
  const outcome = { status: 0, stdout: '{"systemMessage":"[ospec advisory] El árbol de trabajo tiene cambios sin commitear."}\n' };
  assert.equal(runLauncher(t, { argv: ["pre-tool-use", "--output-redaction"], stdin: "{}", outcome }).written, outcome.stdout);
  assert.deepEqual(JSON.parse(runLauncher(t, { argv: ["pre-tool-use"], stdin: "{}", outcome, target: "cursor" }).written).permission, "allow");
  const codex = JSON.parse(runLauncher(t, { argv: ["pre-tool-use"], stdin: "{}", outcome, target: "codex" }).written);
  assert.equal(codex.hookSpecificOutput?.permissionDecision, undefined);
  const other = runLauncher(t, { argv: ["pre-tool-use"], stdin: "{}", outcome: { status: 0, stdout: '{"systemMessage":"anything else"}' } });
  assert.match(JSON.parse(other.written).hookSpecificOutput.permissionDecisionReason, /could not inspect/, "only ospec's advisory passes without a decision");
});

test("a failed post-tool-use child still redacts in process, or withholds, and never forwards its stdout", (t) => {
  const token = `ghp_${"aB3".repeat(12)}`;
  const secretStdin = JSON.stringify({ tool_name: "Bash", tool_response: { stdout: `token ${token}`, stderr: "" } });
  for (const outcome of [
    { error: Object.assign(new Error("start failed"), { code: "ENOENT" }), status: null },
    { error: Object.assign(new Error("deadline"), { code: "ETIMEDOUT" }), status: null },
    { status: 7, stdout: secretStdin },
    { status: 0, stdout: "invalid output" },
    { status: 0, stdout: '{"hookSpecificOutput":{"hookEventName":"PreToolUse"}}' },
  ]) {
    const { code, written } = runLauncher(t, { argv: ["post-tool-use"], stdin: secretStdin, outcome });
    assert.equal(code, 0);
    assert.equal(written.includes(token), false);
    assert.equal(JSON.parse(written).hookSpecificOutput.updatedToolOutput.stdout, "token [REDACTED:github-token]");
  }
  const clean = runLauncher(t, {
    argv: ["post-tool-use"],
    stdin: JSON.stringify({ tool_name: "Bash", tool_response: { stdout: "ok" } }),
    outcome: { status: null, signal: "SIGKILL", stdout: "" },
  });
  assert.equal(clean.written, "", "nothing to redact keeps the original output");
});

test("a launcher exception keeps the stdin's host and redaction under an inherited CURSOR_AGENT", (t) => {
  const previous = process.env.CURSOR_AGENT;
  process.env.CURSOR_AGENT = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.CURSOR_AGENT;
    else process.env.CURSOR_AGENT = previous;
  });
  const failure = Object.assign(new Error("spawn exploded"), { code: "EBOOM" });
  const claude = { session_id: "s", transcript_path: "/tmp/x.jsonl", permission_mode: "default", tool_name: "Read", tool_input: { file_path: "/repo/.env" } };
  const pre = runLauncher(t, { argv: ["pre-tool-use"], stdin: JSON.stringify({ ...claude, hook_event_name: "PreToolUse" }), outcome: failure, target: null });
  assert.equal(pre.code, 0);
  assert.equal(JSON.parse(pre.written).hookSpecificOutput.permissionDecision, "ask");

  const secret = `DB_PASSWORD=${"hunter2".repeat(2)}`;
  const post = runLauncher(t, {
    argv: ["post-tool-use"],
    stdin: JSON.stringify({ ...claude, hook_event_name: "PostToolUse", tool_response: { type: "text", file: { filePath: "/repo/.env", content: secret } } }),
    outcome: failure,
    target: null,
  });
  assert.equal(post.written.includes(secret), false);
  assert.match(post.written, /\[REDACTED:assigned-secret\]/);

  const cursor = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: JSON.stringify({ conversation_id: "c", cursor_version: "2026.10.16", hook_event_name: "preToolUse", tool_name: "Read", tool_input: { file_path: "/repo/.env" } }),
    outcome: failure,
    target: null,
  });
  assert.equal(JSON.parse(cursor.written).permission, "allow", "Cursor keeps its advisory format");
});

test("a valid post-tool-use result is forwarded, and adapted to Codex's block feedback", (t) => {
  const result = {
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      updatedToolOutput: "DB_PASSWORD=[REDACTED:assigned-secret]",
      additionalContext: "[ospec] Se censuraron secretos en esta salida (assigned-secret).",
    },
  };
  const outcome = { status: 0, stdout: `${JSON.stringify(result)}\n`, stderr: "" };
  const claude = runLauncher(t, { argv: ["post-tool-use"], stdin: "{}", outcome });
  assert.deepEqual(JSON.parse(claude.written), result);
  const codex = runLauncher(t, { argv: ["post-tool-use"], stdin: "{}", outcome, target: "codex" });
  assert.deepEqual(JSON.parse(codex.written), {
    decision: "block",
    reason: "[ospec] Se censuraron secretos en esta salida (assigned-secret).\nDB_PASSWORD=[REDACTED:assigned-secret]",
  });
  assert.deepEqual(normalizeCodexHookOutput("post-tool-use", null), {});
  assert.equal(
    normalizeCodexHookOutput("post-tool-use", { hookSpecificOutput: { hookEventName: "PostToolUse", updatedToolOutput: { stdout: "x" }, additionalContext: "note" } }).reason,
    'note\n{"stdout":"x"}',
  );
});

// Payloads captured from agy 1.4.2: it runs hooks from the directory holding
// hooks.json, so the workspace only arrives in workspacePaths.
function agyToolCall(name, args, workspace) {
  return JSON.stringify({
    conversationId: "c-1",
    stepIdx: 2,
    toolCall: { name, args: { ...args, toolAction: "a", toolSummary: "s" } },
    workspacePaths: [workspace],
  });
}

test("antigravity input reaches the shared PreToolUse contract from the workspace", (t) => {
  const workspace = path.resolve(__dirname, "..", "..");
  const outcome = { status: 0, stdout: "", stderr: "" };
  const read = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: agyToolCall("view_file", { AbsolutePath: path.join(workspace, ".env") }, workspace),
    outcome,
    target: "antigravity",
  });
  assert.equal(read.options.cwd, workspace);
  const readInput = JSON.parse(read.options.input);
  assert.equal(readInput.tool_name, "view_file");
  assert.equal(readInput.tool_input.file_path, path.join(workspace, ".env"));
  assert.equal(readInput.cwd, workspace);
  assert.equal(readInput.session_id, "c-1");

  const scripts = path.join(workspace, "scripts");
  const shell = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: agyToolCall("run_command", { CommandLine: "cat .env", Cwd: scripts }, workspace),
    outcome,
    target: "antigravity",
  });
  assert.equal(shell.options.cwd, scripts, "a shell command resolves its operands from its own Cwd");
  assert.equal(JSON.parse(shell.options.input).tool_input.command, "cat .env");
  assert.equal(shell.written, "", "no objection leaves agy's own permission flow");

  for (const [cwd, expected] of [["scripts", scripts], ["", workspace], ["no-such-dir", workspace], [path.join(workspace, "no-such-dir"), workspace]]) {
    const relative = runLauncher(t, {
      argv: ["pre-tool-use"],
      stdin: agyToolCall("run_command", { CommandLine: "cat x", Cwd: cwd }, workspace),
      outcome,
      target: "antigravity",
    });
    assert.equal(relative.options.cwd, expected, `Cwd ${JSON.stringify(cwd)} resolves inside the workspace`);
  }

  const stale = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "cat .env" } }, workspacePaths: [path.join(workspace, "gone"), workspace] }),
    outcome,
    target: "antigravity",
  });
  assert.equal(stale.options.cwd, workspace, "the first workspace that exists wins");
  // A path that exists but is not a directory is never a working directory.
  const file = path.join(workspace, "package.json");
  const fileWorkspace = runLauncher(t, {
    argv: ["stop"],
    stdin: JSON.stringify({ conversationId: "c-1", workspacePaths: [file, workspace] }),
    outcome,
    target: "antigravity",
  });
  assert.equal(fileWorkspace.options.cwd, workspace, "a file is not a workspace");
  const fileCwd = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: agyToolCall("run_command", { CommandLine: "cat x", Cwd: file }, workspace),
    outcome,
    target: "antigravity",
  });
  assert.equal(fileCwd.options.cwd, workspace, "a file is not a command's directory");
  const noWorkspace = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "cat config", Cwd: scripts } } }),
    outcome,
    target: "antigravity",
  });
  assert.equal(noWorkspace.options.cwd, scripts, "an absolute Cwd that exists stands without a workspace");
  for (const workspacePaths of [undefined, [], [path.join(workspace, "gone")], ["relative/dir"]]) {
    const lost = runLauncher(t, {
      argv: ["pre-tool-use"],
      stdin: JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "cat .env" } }, workspacePaths }),
      outcome,
      target: "antigravity",
    });
    assert.equal(lost.options, undefined, "without a directory to inspect, the policy never runs in hooks.json's");
    assert.equal(JSON.parse(lost.written).decision, "force_ask", JSON.stringify(workspacePaths));
  }

  const chunks = runLauncher(t, {
    argv: ["pre-tool-use"],
    stdin: agyToolCall("multi_replace_file_content", {
      TargetFile: path.join(workspace, "a.js"),
      ReplacementChunks: [{ TargetContent: "x", ReplacementContent: "one" }, { TargetContent: "y", ReplacementContent: "two" }],
    }, workspace),
    outcome,
    target: "antigravity",
  });
  assert.equal(JSON.parse(chunks.options.input).tool_input.content, "one\ntwo", "every written body reaches the content scan");

  for (const stdin of [
    JSON.stringify({ conversationId: "c-1", workspacePaths: [workspace] }),
    JSON.stringify({ toolCall: "view_file", workspacePaths: [workspace] }),
    JSON.stringify({ toolCall: { name: "view_file", args: '{"AbsolutePath":".env"}' }, workspacePaths: [workspace] }),
    "not json",
  ]) {
    const drift = runLauncher(t, { argv: ["pre-tool-use"], stdin, outcome, target: "antigravity" });
    assert.equal(drift.options, undefined, "an unreadable tool call never reaches the policy as an empty one");
    assert.equal(JSON.parse(drift.written).decision, "force_ask", stdin);
    assert.match(JSON.parse(drift.written).reason, /could not inspect/);
  }

  const missing = runLauncher(t, {
    argv: ["session-start"],
    stdin: JSON.stringify({ conversationId: "c-1", workspacePaths: [path.join(workspace, "no-such-dir")] }),
    outcome,
    target: "antigravity",
  });
  assert.equal(missing.options.cwd, undefined, "a workspace that does not exist is not a cwd");
});

// E1.43: each target with a hook before a file edit denies writing the state
// the ospec CLI owns, from its own tool payload and in its own output shape.
// Cursor's generated hooks have none; its installed preToolUse runs the guard
// too, and denies the write if Cursor sends the edit there (validate-cursor.js).
test("every target with a hook before an edit denies a write of idd/<change>/state.yaml", (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-owned-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const state = path.join(workspace, "idd", "fix-pagination", "state.yaml");
  const env = { ...process.env };
  for (const key of ["OSPEC_TARGET", "OSPEC_CODEX_WRAPPER", "CLAUDE_PLUGIN_ROOT", "CURSOR_AGENT"]) delete env[key];
  const run = (script, target, input) => spawnSync(process.execPath, [path.join(__dirname, script), "pre-tool-use"], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    env: target ? { ...env, OSPEC_TARGET: target } : env,
    encoding: "utf8",
    cwd: workspace,
    timeout: 10000,
  });
  const patch = `*** Begin Patch\n*** Update File: ${state}\n@@\n-"pending"\n+"withdrawn"\n*** End Patch`;
  for (const [target, script, input] of [
    ["claude", "ospec-hooks-launch.js", { tool_name: "Write", tool_input: { file_path: state, content: "{}" } }],
    ["codex", "ospec-codex-hook.js", { tool_name: "apply_patch", tool_input: { command: patch } }],
    ["vscode", "ospec-hooks-launch.js", { tool_name: "replace_string_in_file", tool_input: { filePath: state, oldString: "a", newString: "b" } }],
    ["github-copilot", "ospec-hooks-launch.js", { tool_name: "create_file", tool_input: { filePath: state, content: "{}" } }],
    ["opencode", "ospec-hooks-launch.js", { tool_name: "edit", tool_input: { filePath: state, oldString: "a", newString: "b" } }],
  ]) {
    const result = run(script, target === "codex" ? null : target, input);
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout).hookSpecificOutput;
    assert.equal(output?.permissionDecision, "deny", `${target}: ${result.stdout}`);
    assert.match(output.permissionDecisionReason, /CLI de ospec/);
  }
  const agy = run("ospec-antigravity-hook.js", null, agyToolCall("write_to_file", { TargetFile: state, CodeContent: "{}" }, workspace));
  assert.equal(agy.status, 0, agy.stderr);
  assert.equal(JSON.parse(agy.stdout).decision, "deny", agy.stdout);
  const cursor = run("ospec-hooks-launch.js", "cursor", {
    hook_event_name: "preToolUse",
    cursor_version: "1.7.0",
    conversation_id: "c-1",
    tool_name: "Write",
    tool_input: { file_path: state, content: "{}" },
  });
  assert.equal(cursor.status, 0, cursor.stderr);
  assert.equal(JSON.parse(cursor.stdout).permission, "deny", cursor.stdout);
});

test("normalizeAntigravityHookOutput speaks agy's decision and injectSteps contracts", () => {
  const ask = { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "secret" } };
  const deny = { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "blocked" } };
  const allow = { systemMessage: "[ospec advisory] x", hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "x" } };
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", ask), { decision: "ask", reason: "secret" });
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", deny), { decision: "deny", reason: "blocked" });
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", allow), {}, "an affirmative allow would skip agy's prompts");
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", null), {});

  const session = { status: "ok", ospecDetected: true, registry: { status: "reused" }, systemMessage: "Crea una rama." };
  assert.deepEqual(normalizeAntigravityHookOutput("session-start", session), {
    injectSteps: [{ systemMessage: { systemMessage: "", metadata: { user_markdown: "Crea una rama." } } }],
  });
  const withIddAndSecurity = {
    status: "ok",
    ospecDetected: true,
    registry: { status: "generated" },
    security: {
      status: "warning",
      alerts: [{ type: "unignored-env-file", file: ".env", reason: "El archivo sensible no está ignorado en Git" }],
    },
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: "ospec: open changes" },
    systemMessage: "Cuidado: .env\nospec: open IDD changes: `fix-a`.",
  };
  assert.deepEqual(normalizeAntigravityHookOutput("session-start", withIddAndSecurity), {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: "ospec: open changes\n[ospec security] .env (El archivo sensible no está ignorado en Git)",
          metadata: { user_markdown: "Cuidado: .env\nospec: open IDD changes: `fix-a`." },
        },
      },
    ],
  });
  assert.deepEqual(
    normalizeAntigravityHookOutput("session-start", { continue: true, systemMessage: "[ospec error] Hook session-start failed: ENOENT" }),
    {
      injectSteps: [
        {
          systemMessage: {
            systemMessage: "[ospec error] Hook session-start failed: ENOENT",
            metadata: { user_markdown: "[ospec error] Hook session-start failed: ENOENT" },
          },
        },
      ],
    },
  );
  assert.deepEqual(normalizeAntigravityHookOutput("session-start", { status: "error", message: "boom" }), {
    injectSteps: [{ systemMessage: { systemMessage: "[ospec error] boom" } }],
  });
  assert.deepEqual(normalizeAntigravityHookOutput("session-start", { status: "ok", ospecDetected: true, registry: { status: "reused" } }), {});
  assert.deepEqual(normalizeAntigravityHookOutput("session-start", { status: "ok" }), {});
  // Stop never blocks: only decision "continue" would keep agy running.
  assert.deepEqual(normalizeAntigravityHookOutput("stop", { continue: true, systemMessage: "x" }), {});
});

test("the antigravity wrapper asks before a .env read through view_file or run_command", (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-agy-"));
  fs.writeFileSync(path.join(workspace, ".env"), "DB_PASSWORD=hunter2hunter2\n");
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const wrapper = path.join(__dirname, "ospec-antigravity-hook.js");
  const env = { ...process.env };
  delete env.OSPEC_TARGET;
  delete env.CLAUDE_PLUGIN_ROOT;
  const token = `ghp_${"aB3".repeat(12)}`;
  for (const input of [
    agyToolCall("view_file", { AbsolutePath: path.join(workspace, ".env") }, workspace),
    agyToolCall("run_command", { CommandLine: "cat .env", Cwd: workspace }, workspace),
    agyToolCall("write_to_file", { TargetFile: path.join(workspace, "config.js"), CodeContent: `const t = "${token}";` }, workspace),
  ]) {
    const result = spawnSync(process.execPath, [wrapper, "pre-tool-use"], { input, env, encoding: "utf8", cwd: os.homedir(), timeout: 10000 });
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.decision, "ask");
    assert.match(output.reason, /secreto|credenciales|token/i);
  }

  fs.mkdirSync(path.join(workspace, ".git"));
  fs.writeFileSync(path.join(workspace, ".git", "config"), "[remote \"origin\"]\n");
  const input = agyToolCall("run_command", { CommandLine: "cat config", Cwd: ".git" }, workspace);
  const result = spawnSync(process.execPath, [wrapper, "pre-tool-use"], { input, env, encoding: "utf8", cwd: os.homedir(), timeout: 10000 });
  assert.equal(JSON.parse(result.stdout).decision, "deny", "a relative Cwd resolves against the workspace");
});

test("the antigravity wrapper writes nothing when ospec has no objection", (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-agy-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const wrapper = path.join(__dirname, "ospec-antigravity-hook.js");
  const env = { ...process.env };
  delete env.OSPEC_TARGET;
  delete env.CLAUDE_PLUGIN_ROOT;
  // agy 1.4.2 reads `{}` as an empty decision and denies the call; only an
  // empty stdout lets its own permission flow run.
  const input = agyToolCall("run_command", { CommandLine: "echo hola", Cwd: workspace }, workspace);
  const result = spawnSync(process.execPath, [wrapper, "pre-tool-use"], { input, env, encoding: "utf8", cwd: os.homedir(), timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
});

test("antigravity 1.5.14 maps Path/Content/Replacement, prefers non-root native cwd, and suppresses unsafe Stop nudges", (t) => {
  const workspace = path.resolve(__dirname, "..", "..");
  const scripts = path.join(workspace, "scripts");
  const hooks = path.join(scripts, "hooks");
  const fsRoot = path.parse(workspace).root;
  const outcome = { status: 0, stdout: "", stderr: "" };
  const agy15 = (argv, payload, out = outcome) => runLauncher(t, { argv, stdin: JSON.stringify({ conversationId: "c-15", ...payload }), outcome: out, target: "antigravity" });

  const write = agy15(["pre-tool-use"], { cwd: scripts, workspacePaths: [workspace], toolCall: { name: "write_file", args: { Path: path.join(workspace, "new.txt"), Content: "hello", Overwrite: true } } });
  assert.equal(write.options.cwd, scripts, "native cwd wins over workspacePaths[0]");
  assert.equal(JSON.parse(write.options.input).cwd, scripts);
  assert.equal(JSON.parse(write.options.input).tool_input.file_path, path.join(workspace, "new.txt"));
  assert.equal(JSON.parse(write.options.input).tool_input.content, "hello");

  const edit = agy15(["pre-tool-use"], { cwd: scripts, workspacePaths: [workspace], toolCall: { name: "edit_file", args: { Path: path.join(workspace, "a.js"), Target: "old-secret", Replacement: "clean-val" } } });
  assert.equal(JSON.parse(edit.options.input).tool_input.file_path, path.join(workspace, "a.js"));
  assert.equal(JSON.parse(edit.options.input).tool_input.content, "clean-val", "only Replacement is scanned, not Target");

  const fallbackPath = runLauncher(t, { argv: ["pre-tool-use"], stdin: agyToolCall("write_to_file", { Path: "", TargetFile: path.join(workspace, "a.js"), CodeContent: "x" }, workspace), outcome, target: "antigravity" });
  assert.equal(JSON.parse(fallbackPath.options.input).tool_input.file_path, path.join(workspace, "a.js"), "empty Path does not shadow TargetFile");

  const relCmd = agy15(["pre-tool-use"], { cwd: scripts, workspacePaths: [workspace], toolCall: { name: "run_command", args: { CommandLine: "ls", Cwd: "hooks" } } });
  assert.equal(relCmd.options.cwd, hooks, "relative args.Cwd resolves against native cwd");

  const okSession = { status: 0, stdout: '{"status":"ok"}', stderr: "" };
  assert.equal(agy15(["session-start"], { cwd: path.join(workspace, "no-such-dir"), workspacePaths: [workspace] }, okSession).options.cwd, workspace);
  assert.equal(agy15(["session-start"], { cwd: `${scripts} `, workspacePaths: [workspace] }, okSession).options.cwd, scripts, "trimmed cleaned cwd is passed to spawnSync");
  assert.equal(agy15(["session-start"], { cwd: `${scripts}${path.sep}..${path.sep}scripts`, workspacePaths: [workspace] }, okSession).options.cwd, workspace, "verbatim .. cwd falls back to workspacePaths");
  assert.equal(agy15(["stop"], { cwd: fsRoot, workspacePaths: [workspace] }, { status: 0, stdout: '{"continue":true}', stderr: "" }).options.cwd, workspace, "root cwd falls back to workspacePaths");

  const caseVariant = agy15(["pre-tool-use"], { cwd: scripts, workspacePaths: [workspace], toolCall: { name: "run_command", args: { command: "", Command: null, Commands: "x", CommandLine: "echo ok" } } });
  const caseInput = JSON.parse(caseVariant.options.input).tool_input;
  assert.equal(caseInput.command, "echo ok");
  assert.equal(Object.prototype.hasOwnProperty.call(caseInput, "Command"), false, "case-variant Command relocated");
  assert.equal(Object.prototype.hasOwnProperty.call(caseInput, "Commands"), false, "case-variant Commands relocated");

  const onlyRootPre = agy15(["pre-tool-use"], { cwd: fsRoot, workspacePaths: [fsRoot], toolCall: { name: "read_file", args: { Path: path.join(workspace, "a.txt") } } });
  assert.equal(onlyRootPre.options, undefined, "PreToolUse with only filesystem roots never spawns child");
  assert.equal(JSON.parse(onlyRootPre.written).decision, "force_ask");

  const onlyRootStop = agy15(["stop"], { cwd: fsRoot, workspacePaths: [fsRoot] }, { status: 0, stdout: '{"continue":true}', stderr: "" });
  assert.equal(onlyRootStop.options.cwd, undefined, "Stop never spawns with filesystem root cwd");
  assert.equal(JSON.parse(onlyRootStop.options.input).cwd, undefined);

  assert.deepEqual(
    normalizeAntigravityHookOutput("pre-tool-use", { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "The safety hook could not inspect this tool call: unexpected EOF" } }),
    { decision: "force_ask", reason: "The safety hook could not inspect this tool call: unexpected EOF" },
  );
  assert.deepEqual(
    normalizeAntigravityHookOutput("pre-tool-use", { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "Advertencia de seguridad: secreto" } }),
    { decision: "ask", reason: "Advertencia de seguridad: secreto" },
  );

  for (const [label, fields, expected] of [
    ["USER_CANCELED", { terminationReason: "USER_CANCELED", fullyIdle: true }, true],
    ["ERROR", { terminationReason: "ERROR", fullyIdle: true }, true],
    ["MAX_INVOCATIONS", { terminationReason: "MAX_INVOCATIONS", fullyIdle: true }, true],
    ["fullyIdle false", { terminationReason: "NO_TOOL_CALL", fullyIdle: false }, true],
    ["normal completion", { terminationReason: "NO_TOOL_CALL", fullyIdle: true }, undefined],
    ["legacy payload without fields", {}, undefined],
  ]) {
    const stop = agy15(["stop"], { cwd: scripts, workspacePaths: [workspace], ...fields }, { status: 0, stdout: '{"continue":true}', stderr: "" });
    assert.equal(stop.options.cwd, scripts, label);
    assert.equal(JSON.parse(stop.options.input).stop_hook_active, expected, label);
  }
});

test("the antigravity wrapper enforces PreToolUse guards on agy 1.5.14 tools and preserves sibling arguments", (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-agy15-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const wrapper = path.join(__dirname, "ospec-antigravity-hook.js");
  const env = { ...process.env };
  delete env.OSPEC_TARGET;
  delete env.CLAUDE_PLUGIN_ROOT;
  const token = `ghp_${"aB3".repeat(12)}`;
  const statePath = path.join(workspace, "idd", "demo", "state.yaml");
  const secretFile = path.join(workspace, "secrets.env");
  const cleanFile = path.join(workspace, "hello.txt");
  fs.writeFileSync(secretFile, `API_TOKEN=${token}\n`);
  fs.writeFileSync(cleanFile, "hello\n");
  const call = (name, args) => spawnSync(process.execPath, [wrapper, "pre-tool-use"], {
    input: JSON.stringify({ conversationId: "c-15", cwd: workspace, workspacePaths: [workspace], toolCall: { name, args } }),
    env, encoding: "utf8", cwd: os.homedir(), timeout: 10000,
  });

  for (const [label, name, args, decision, reasonRe] of [
    ["write_file state.yaml", "write_file", { Path: statePath, Content: "status: closed\n", Overwrite: true }, "deny", /CLI de ospec/],
    ["edit_file state.yaml", "edit_file", { Path: statePath, Target: "open", Replacement: "closed" }, "deny", /CLI de ospec/],
    ["write_file new .env with token", "write_file", { Path: path.join(workspace, ".env"), Content: `TOKEN=${token}\n`, Overwrite: true }, "ask", /secreto|credenciales|token/i],
    ["edit_file injects token", "edit_file", { Path: cleanFile, Target: "hello", Replacement: `const t = "${token}";` }, "ask", /secreto|credenciales|token/i],
    ["write_file overwrites secrets with marker", "write_file", { Path: secretFile, Content: "API_TOKEN=[REDACTED:assigned-secret]\n", Overwrite: true }, "deny", /REDACTED/],
    ["edit_file overwrites secrets with marker", "edit_file", { Path: secretFile, Target: "API_TOKEN=x", Replacement: "API_TOKEN=[REDACTED:assigned-secret]" }, "deny", /REDACTED/],
    ["read_file .env", "read_file", { Path: path.join(workspace, ".env") }, "ask", /secreto|credenciales|token/i],
    ["read_file id_rsa", "read_file", { Path: path.join(workspace, "id_rsa") }, "deny", /clave privada|sensible/i],
    ["benign Path + CLI-owned TargetFile", "write_to_file", { Path: cleanFile, TargetFile: statePath, CodeContent: "x" }, "deny", /CLI de ospec/],
    ["benign Path + marker TargetFile", "write_to_file", { Path: cleanFile, TargetFile: secretFile, CodeContent: "API_TOKEN=[REDACTED:assigned-secret]\n" }, "deny", /REDACTED/],
    ["lowercase file_path state.yaml + benign Path", "write_file", { file_path: statePath, Path: cleanFile, Content: "x" }, "deny", /CLI de ospec/],
    ["lowercase content secret + empty Content", "write_file", { Path: cleanFile, content: `const t = "${token}";`, Content: "" }, "ask", /secreto|credenciales|token/i],
    ["lowercase content marker + empty Content", "write_file", { Path: secretFile, content: "API_TOKEN=[REDACTED:assigned-secret]\n", Content: "" }, "deny", /REDACTED/],
    ["lowercase DENY command + empty CommandLine", "run_command", { command: "rm -rf /", CommandLine: "" }, "deny", /./],
    ["lowercase DENY command + benign CommandLine", "run_command", { command: "rm -rf /", CommandLine: "echo hi" }, "deny", /./],
    ["non-string args.command + write_file state.yaml", "write_file", { command: ["echo", "hi"], Path: statePath, Content: "x" }, "deny", /CLI de ospec/],
    ["non-array args.commands + write_file state.yaml", "write_file", { commands: "echo hi", Path: statePath, Content: "x" }, "deny", /CLI de ospec/],
    ["PascalCase Command/Commands + DENY CommandLine", "run_command", { Command: "echo ok", Commands: "x", CommandLine: "rm -rf /" }, "deny", /./],
    ["PascalCase Command/Commands + write_file state.yaml", "write_file", { Command: null, Commands: "x", Path: statePath, Content: "x" }, "deny", /CLI de ospec/],
  ]) {
    const result = call(name, args);
    assert.equal(result.status, 0, `${label}: ${result.stderr}`);
    assert.ok(result.stdout.trim(), `${label}: expected decision, got empty stdout`);
    const output = JSON.parse(result.stdout);
    assert.equal(output.decision, decision, `${label}: ${result.stdout}`);
    assert.match(output.reason, reasonRe, `${label}: ${result.stdout}`);
  }

  // Symlink + verbatim `..` in cwd must be rejected and fall back to workspacePaths.
  const subDir = path.join(workspace, "sub");
  const linkDir = path.join(workspace, "link-sub");
  fs.mkdirSync(subDir, { recursive: true });
  let linked = false;
  try { fs.symlinkSync(subDir, linkDir, "dir"); linked = true; } catch { /* skip on restricted Windows hosts */ }
  if (linked) {
    const res = spawnSync(process.execPath, [wrapper, "pre-tool-use"], {
      input: JSON.stringify({ conversationId: "c-15", cwd: `${linkDir}${path.sep}..`, workspacePaths: [workspace], toolCall: { name: "write_file", args: { Path: statePath, Content: "x" } } }),
      env, encoding: "utf8", cwd: os.homedir(), timeout: 10000,
    });
    assert.equal(res.status, 0, res.stderr);
    assert.equal(JSON.parse(res.stdout).decision, "deny", "symlink+.. cwd falls back to workspace and enforces guard");
  }

  for (const [label, name, args] of [
    ["read_file state.yaml allowed", "read_file", { Path: statePath }],
    ["edit_file removing token from Target stays allowed on clean file", "edit_file", { Path: cleanFile, Target: token, Replacement: "process.env.TOKEN" }],
  ]) {
    const result = call(name, args);
    assert.equal(result.status, 0, `${label}: ${result.stderr}`);
    assert.equal(result.stdout, "", `${label}: ${result.stdout}`);
  }
});

test("the antigravity wrapper suppresses Stop nudges on USER_CANCELED or fullyIdle false without burning asked", (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-agy15-stop-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const git = (args) => assert.equal(spawnSync("git", ["-C", workspace, ...args], { encoding: "utf8" }).status, 0);
  git(["init", "-q"]);
  git(["config", "user.email", "test@example.com"]);
  git(["config", "user.name", "Test"]);
  fs.writeFileSync(path.join(workspace, "README.md"), "init\n");
  git(["add", "README.md"]);
  git(["commit", "-q", "-m", "init"]);

  const intent = spawnSync(process.execPath, [
    path.resolve(__dirname, "..", "ospec.js"), "record", "intent", "--change", "demo", "--kind", "bug",
    "--summary", "fix demo", "--acceptance", "demo works", "--no-open-facts", "--basis", "test fixture",
  ], { cwd: workspace, encoding: "utf8" });
  assert.equal(intent.status, 0, intent.stderr);

  const wrapper = path.join(__dirname, "ospec-antigravity-hook.js");
  const env = { ...process.env };
  delete env.OSPEC_TARGET;
  delete env.CLAUDE_PLUGIN_ROOT;
  delete env.DISABLE_IDD_NUDGE;
  const runHook = (sub, payload) => spawnSync(process.execPath, [wrapper, sub], {
    input: JSON.stringify({ conversationId: "c-stop", cwd: workspace, workspacePaths: [workspace], ...payload }),
    env, encoding: "utf8", cwd: os.homedir(), timeout: 10000,
  });

  assert.equal(runHook("session-start", {}).status, 0);
  fs.writeFileSync(path.join(workspace, "app.js"), "module.exports = 1;\n");

  for (const [label, payload] of [
    ["USER_CANCELED", { terminationReason: "USER_CANCELED", fullyIdle: true, continuationActive: false }],
    ["fullyIdle: false", { terminationReason: "NO_TOOL_CALL", fullyIdle: false, continuationActive: false }],
  ]) {
    const res = runHook("stop", payload);
    assert.equal(res.status, 0, `${label}: ${res.stderr}`);
    assert.equal(res.stdout, "", `${label} must not ask to continue`);
  }

  const idle = runHook("stop", { terminationReason: "NO_TOOL_CALL", fullyIdle: true, continuationActive: false });
  assert.equal(idle.status, 0, idle.stderr);
  assert.equal(JSON.parse(idle.stdout).decision, "continue", "normal idle stop still nudges when prior stops did not burn asked");
  assert.match(JSON.parse(idle.stdout).reason, /demo/);
});

test("hostBinarySuffix maps node platform/arch to Go tuples", () => {
  assert.deepEqual(hostBinarySuffix("win32", "x64"), {
    goos: "windows",
    goarch: "amd64",
    ext: ".exe",
  });
  assert.deepEqual(hostBinarySuffix("darwin", "arm64"), {
    goos: "darwin",
    goarch: "arm64",
    ext: "",
  });
  assert.deepEqual(hostBinarySuffix("linux", "x64"), {
    goos: "linux",
    goarch: "amd64",
    ext: "",
  });
});

test("binaryCandidates lists per-platform then release/dist then generic", () => {
  const suffix = { goos: "windows", goarch: "amd64", ext: ".exe" };
  const candidates = binaryCandidates(HOOKS_DIR, suffix);
  assert.deepEqual(candidates, [
    path.join(HOOKS_DIR, "ospec-hooks-windows-amd64.exe"),
    path.join("plugins", "ospec-workflow", "release", "dist", "ospec-hooks-windows-amd64.exe"),
    path.join(HOOKS_DIR, "ospec-hooks.exe"),
  ]);
});

test("resolveBinary returns the first existing candidate", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const generic = path.join(HOOKS_DIR, "ospec-hooks");
  const exists = (p) => p === generic; // only the generic local binary is present
  assert.equal(resolveBinary(HOOKS_DIR, suffix, exists), generic);
});

test("resolveBinary returns null when no candidate exists", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  assert.equal(resolveBinary(HOOKS_DIR, suffix, () => false), null);
});

test("resolveInvocation runs the native binary when present", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const platform = path.join(HOOKS_DIR, "ospec-hooks-linux-amd64");
  const invocation = resolveInvocation("stop", HOOKS_DIR, suffix, (p) => p === platform);
  assert.deepEqual(invocation, { command: platform, args: ["stop"] });
});

test("resolveInvocation falls back to node <sub>.js when no binary ships", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const invocation = resolveInvocation("pre-tool-use", HOOKS_DIR, suffix, () => false);
  assert.deepEqual(invocation, {
    command: process.execPath,
    args: [path.join(HOOKS_DIR, "pre-tool-use.js")],
  });
});

test("resolveInvocation bypasses binary and returns node fallback for session-start when backend is workspace-federated", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const platform = path.join(HOOKS_DIR, "ospec-hooks-linux-amd64");
  const configPath = path.join(process.cwd(), "openspec", "config.yaml");
  
  const exists = (p) => p === platform || p === configPath;
  const readFileSync = (p) => {
    if (p === configPath) {
      return "artifact_store:\n  backend: workspace-federated\n";
    }
    throw new Error(`Unexpected read of: ${p}`);
  };

  const invocation = resolveInvocation("session-start", HOOKS_DIR, suffix, exists, readFileSync);
  assert.deepEqual(invocation, {
    command: process.execPath,
    args: [path.join(HOOKS_DIR, "session-start.js")],
  });
});

test("resolveInvocation does not read config and uses binary for pre-tool-use even under federated backend (hot path optimization)", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const platform = path.join(HOOKS_DIR, "ospec-hooks-linux-amd64");
  
  const exists = (p) => p === platform;
  const readFileSync = (p) => {
    throw new Error(`Should not read filesystem/config on hot path! Attempted read of: ${p}`);
  };

  const invocation = resolveInvocation("pre-tool-use", HOOKS_DIR, suffix, exists, readFileSync);
  assert.deepEqual(invocation, {
    command: platform,
    args: ["pre-tool-use"],
  });
});

test("resolveInvocation handles missing config file gracefully, defaulting to openspec backend and using Go binary", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const platform = path.join(HOOKS_DIR, "ospec-hooks-linux-amd64");
  const configPath = path.join(process.cwd(), "openspec", "config.yaml");
  
  const exists = (p) => p === platform; // configPath does not exist
  const readFileSync = (p) => {
    throw new Error(`Should not attempt read since config does not exist! Attempted read of: ${p}`);
  };

  const invocation = resolveInvocation("session-start", HOOKS_DIR, suffix, exists, readFileSync);
  assert.deepEqual(invocation, {
    command: platform,
    args: ["session-start"],
  });
});

// ── H-019: el launcher enruta subagent-stop a Node bajo hosts Claude ────────

const LINUX_SUFFIX = { goos: "linux", goarch: "amd64", ext: "" };
const LINUX_BINARY = path.join(HOOKS_DIR, "ospec-hooks-linux-amd64");
const readNoConfig = () => {
  throw new Error("no config read expected");
};

test("[REQ-hooks-019] H-019: subagent-stop bajo host Claude con binario presente se ejecuta vía Node", () => {
  const exists = (p) => p === LINUX_BINARY; // binario nativo presente

  // Señal OSPEC_TARGET=claude (tier 3 de ADR-002).
  assert.deepEqual(
    resolveInvocation("subagent-stop", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, { OSPEC_TARGET: "claude" }),
    { command: process.execPath, args: [path.join(HOOKS_DIR, "subagent-stop.js")] },
    "el binario nativo no debe ensombrecer al productor Node",
  );

  // Señal CLAUDE_PLUGIN_ROOT no vacío (tier 4 de ADR-002).
  assert.deepEqual(
    resolveInvocation("subagent-stop", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, { CLAUDE_PLUGIN_ROOT: "/plugins/claude" }),
    { command: process.execPath, args: [path.join(HOOKS_DIR, "subagent-stop.js")] },
  );

  // OSPEC_PLUGIN_ROOT NO es señal: el binario conserva el evento.
  assert.deepEqual(
    resolveInvocation("subagent-stop", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, { OSPEC_PLUGIN_ROOT: "/plugins/x" }),
    { command: LINUX_BINARY, args: ["subagent-stop"] },
  );
});

test("isClaudeCodeHost detecta hosts Claude solo por marcadores de entorno", () => {
  assert.equal(isClaudeCodeHost({ OSPEC_TARGET: "claude" }), true);
  assert.equal(isClaudeCodeHost({ CLAUDE_PLUGIN_ROOT: "/x" }), true);
  assert.equal(isClaudeCodeHost({ CLAUDE_PLUGIN_ROOT: "" }), false, "valor vacío no es señal");
  assert.equal(isClaudeCodeHost({ OSPEC_TARGET: "codex" }), false);
  assert.equal(isClaudeCodeHost({ OSPEC_TARGET: "cursor" }), false);
  assert.equal(isClaudeCodeHost({}), false);
});

test("explicit targets override inherited host markers and install paths", () => {
  for (const target of ["codex", "claude", "vscode", "github-copilot"]) {
    assert.equal(isCursorHost("/plugins/.cursor/hooks", {
      OSPEC_TARGET: target, CURSOR_AGENT: "1", VSCODE_PID: "123",
    }, JSON.stringify({ hook_event_name: "preToolUse" })), false, target);
  }
  assert.equal(isClaudeCodeHost({ OSPEC_TARGET: "cursor", CLAUDE_PLUGIN_ROOT: "/plugin" }), false);
  assert.equal(isClaudeCodeHost({ OSPEC_TARGET: "codex", CLAUDE_PLUGIN_ROOT: "/plugin" }), false);
});

test("VS Code terminal markers alone do not select Cursor's hook protocol", () => {
  assert.equal(isCursorHost(HOOKS_DIR, { VSCODE_PID: "123", VSCODE_CWD: "/workspace" }, "{}"), false);
});

test("[REQ-hooks-019] H-019: los demás eventos conservan el enrutamiento binario y sin binario manda el fallback Node", () => {
  const exists = (p) => p === LINUX_BINARY;
  const claudeEnv = { OSPEC_TARGET: "claude" };

  // pre-tool-use con binario y host Claude → binario (la rama es solo para subagent-stop).
  assert.deepEqual(
    resolveInvocation("pre-tool-use", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, claudeEnv),
    { command: LINUX_BINARY, args: ["pre-tool-use"] },
  );
  // stop con binario y host Claude → binario.
  assert.deepEqual(
    resolveInvocation("stop", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, claudeEnv),
    { command: LINUX_BINARY, args: ["stop"] },
  );
  // Cualquier subcomando sin binario → fallback Node existente.
  assert.deepEqual(
    resolveInvocation("subagent-stop", HOOKS_DIR, LINUX_SUFFIX, () => false, readNoConfig, claudeEnv),
    { command: process.execPath, args: [path.join(HOOKS_DIR, "subagent-stop.js")] },
  );
  assert.deepEqual(
    resolveInvocation("session-start", HOOKS_DIR, LINUX_SUFFIX, () => false, readNoConfig, claudeEnv),
    { command: process.execPath, args: [path.join(HOOKS_DIR, "session-start.js")] },
  );
});

test("[REQ-hooks-019] la rama codex queda intacta (byte a byte) y precede a la rama Claude", () => {
  const exists = (p) => p === LINUX_BINARY;
  const original = process.env.OSPEC_TARGET;
  process.env.OSPEC_TARGET = "codex";
  try {
    // Con OSPEC_TARGET=codex en el entorno real, subagent-stop va a Node
    // aunque el env inyectado diga claude: la rama codex conserva su
    // precedencia y su forma original.
    assert.deepEqual(
      resolveInvocation("subagent-stop", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, { OSPEC_TARGET: "claude", CLAUDE_PLUGIN_ROOT: "/x" }),
      { command: process.execPath, args: [path.join(HOOKS_DIR, "subagent-stop.js")] },
    );
    // Y para otro subcomando codex no altera el enrutamiento binario.
    assert.deepEqual(
      resolveInvocation("pre-tool-use", HOOKS_DIR, LINUX_SUFFIX, exists, readNoConfig, {}),
      { command: LINUX_BINARY, args: ["pre-tool-use"] },
    );
  } finally {
    if (original === undefined) {
      delete process.env.OSPEC_TARGET;
    } else {
      process.env.OSPEC_TARGET = original;
    }
  }
});

test("normalizeCodexHookOutput wraps SessionStart context in the native hook shape", () => {
  const output = normalizeCodexHookOutput("session-start", {
    status: "ok",
    ospecDetected: true,
    systemMessage: "Read the workspace state.",
  });

  assert.deepEqual(output, {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: 'Read the workspace state.\n{"ospecDetected":true}',
    },
  });
});

test("SessionStart advisory preserves registry and capability context for skill injection", () => {
  const registry = { status: "generated", path: ".ospec/cache/skill-registry.cache.json" };
  const capabilities = ["go", "postgres"];
  const result = normalizeCodexHookOutput("session-start", {
    status: "ok", systemMessage: "Working tree has changes.", registry, capabilities,
  });
  const context = result.hookSpecificOutput.additionalContext;
  assert.equal(context.split("\n")[0], "Working tree has changes.");
  assert.deepEqual(JSON.parse(context.split("\n").at(-1)), { registry, capabilities });
  assert.deepEqual(normalizeCodexHookOutput("session-start", { status: "ok" }), {});
  assert.deepEqual(normalizeCodexHookOutput("session-start", {
    status: "ok", systemMessage: "  Advisory only.  ",
  }).hookSpecificOutput.additionalContext, "Advisory only.");
});

test("SessionStart error envelopes keep an explicit error frame in additionalContext", () => {
  const framed = normalizeCodexHookOutput("session-start", {
    status: "error",
    message: "no SKILL.md files found in required skills root: C:\\Users\\example\\.codex\\ospec-workflow\\skills",
  });
  assert.deepEqual(framed, {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: "[ospec error] no SKILL.md files found in required skills root: C:\\Users\\example\\.codex\\ospec-workflow\\skills",
    },
  });
  assert.deepEqual(
    normalizeCodexHookOutput("session-start", { status: "error" }).hookSpecificOutput.additionalContext,
    "[ospec error] unknown session-start failure",
  );
});

test("normalizeCodexHookOutput emits PreToolUse context for advisory decisions and no allow decision", () => {
  const advisory = normalizeCodexHookOutput("pre-tool-use", {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Review this command.",
    },
  });
  const allow = normalizeCodexHookOutput("pre-tool-use", {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      permissionDecisionReason: "Safe command.",
    },
  });

  assert.deepEqual(advisory, {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      additionalContext: "Review this command.",
    },
  });
  assert.deepEqual(allow, {});
});

test("isCursorInstall detects .cursor path segments and OSPEC_TARGET=cursor", () => {
  assert.equal(isCursorInstall(path.join("C:", "Users", "me", ".cursor", "scripts", "hooks")), true);
  assert.equal(isCursorInstall(path.join("/home", "me", ".cursor", "scripts", "hooks")), true);
  assert.equal(isCursorInstall(path.join("/repo", "scripts", "hooks"), {}), false);
  assert.equal(isCursorInstall(path.join("/repo", "scripts", "hooks"), { OSPEC_TARGET: "cursor" }), true);
  assert.equal(isCursorInstall(path.join("/repo", "scripts", "hooks"), { OSPEC_TARGET: "codex" }), false);
});

test("isCursorHost detects Cursor preToolUse when stdin starts with a UTF-8 BOM", () => {
  const claudePluginDir = path.join("/home", "me", ".claude", "plugins", "cache", "ospec", "scripts", "hooks");
  const payload = `\uFEFF${JSON.stringify({ hook_event_name: "preToolUse", tool_name: "Task" })}`;
  assert.equal(stripUtf8Bom(payload).startsWith("{"), true);
  assert.equal(isCursorHost(claudePluginDir, {}, payload), true);
});

test("isCursorHost detects Cursor-native stdin even from Claude plugin paths", () => {
  const claudePluginDir = path.join("/home", "me", ".claude", "plugins", "cache", "ospec", "scripts", "hooks");
  assert.equal(isCursorHost(claudePluginDir, {}, JSON.stringify({ hook_event_name: "preToolUse", tool_name: "Task" })), true);
  assert.equal(isCursorHost(claudePluginDir, {}, JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash" })), false);
  assert.equal(isCursorHost(claudePluginDir, { CURSOR_AGENT: "1" }, "{}"), true);
  assert.equal(
    isCursorHost(
      claudePluginDir,
      {},
      JSON.stringify({ command: "npm install", cwd: "/repo", sandbox: true }),
    ),
    true,
  );
});

// OSP-031: the payload names its caller; inherited CURSOR_* markers only
// decide when it does not. Cursor's shape is the one cursor-agent sends to
// third-party hooks (measured with 2026.10.16).
test("isCursorHost lets a Claude-shaped stdin win over inherited Cursor markers", () => {
  const claudePluginDir = path.join("/home", "me", ".claude", "plugins", "cache", "ospec", "scripts", "hooks");
  const claude = JSON.stringify({ session_id: "s", transcript_path: "/tmp/x.jsonl", permission_mode: "default", hook_event_name: "PreToolUse", tool_name: "Read" });
  const cursor = JSON.stringify({ conversation_id: "c", session_id: "c", hook_event_name: "preToolUse", cursor_version: "2026.10.16", tool_name: "Read" });
  for (const marker of ["CURSOR_AGENT", "CURSOR_SESSION_ID", "CURSOR_HOOK"]) {
    assert.equal(isCursorHost(claudePluginDir, { [marker]: "1" }, claude), false, marker);
    assert.equal(isCursorHost(claudePluginDir, { [marker]: "1" }, cursor), true, marker);
  }
  assert.equal(isCursorHost(claudePluginDir, {}, cursor), true);
  assert.equal(isCursorHost(claudePluginDir, {}, JSON.stringify({ cursor_version: "2026.10.16", hook_event_name: "PreToolUse" })), true);
  assert.equal(isCursorHost(claudePluginDir, { OSPEC_TARGET: "cursor" }, claude), true, "an explicit target still wins");
});

test("a Claude Code process that inherits CURSOR_AGENT keeps its ask and its redaction", (t) => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-launch-cursor-env-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const envFile = path.join(root, ".env");
  const secret = `DB_PASSWORD=${"hunter2".repeat(2)}`;
  const env = { ...process.env, CURSOR_AGENT: "1", CLAUDECODE: "1" };
  for (const key of ["OSPEC_TARGET", "CURSOR_SESSION_ID", "CURSOR_HOOK", "OSPEC_OUTPUT_REDACTION"]) delete env[key];
  const base = { session_id: "s", transcript_path: path.join(root, "x.jsonl"), cwd: root, permission_mode: "default", tool_name: "Read", tool_input: { file_path: envFile } };
  const run = (sub, payload) => spawnSync(process.execPath, [require.resolve("./ospec-hooks-launch.js"), sub], {
    input: JSON.stringify(payload), env, cwd: root, encoding: "utf8", timeout: 20000,
  });

  const pre = run("pre-tool-use", { ...base, hook_event_name: "PreToolUse" });
  assert.equal(pre.status, 0, pre.stderr);
  assert.equal(JSON.parse(pre.stdout).hookSpecificOutput.permissionDecision, "ask");

  const post = run("post-tool-use", {
    ...base,
    hook_event_name: "PostToolUse",
    tool_response: { type: "text", file: { filePath: envFile, content: `${secret}\n`, numLines: 1, startLine: 1, totalLines: 1 } },
  });
  assert.equal(post.status, 0, post.stderr);
  assert.equal(post.stdout.includes(secret), false);
  assert.match(JSON.stringify(JSON.parse(post.stdout).hookSpecificOutput.updatedToolOutput), /\[REDACTED:assigned-secret\]/);
});

test("adaptCursorHookInput maps beforeShellExecution and beforeReadFile shapes", () => {
  const shell = JSON.parse(
    adaptCursorHookInput(
      "pre-tool-use",
      JSON.stringify({ command: "npm install", cwd: "/repo", sandbox: true }),
    ).input,
  );
  assert.equal(shell.tool_name, "Shell");
  assert.deepEqual(shell.tool_input, { command: "npm install", cwd: "/repo" });

  const read = JSON.parse(
    adaptCursorHookInput(
      "pre-tool-use",
      JSON.stringify({ file_path: "/repo/.env", content: "SECRET=1" }),
    ).input,
  );
  assert.equal(read.tool_name, "Read");
  assert.deepEqual(read.tool_input, { file_path: "/repo/.env" });
});

// E1.111: preToolUse and beforeShellExecution see the same command, so an
// approval's key matches both; beforeShellExecution never gets the timeout.
test("adaptCursorHookInput gives preToolUse the input beforeShellExecution gets for the same command", () => {
  const adapt = (payload) => JSON.parse(adaptCursorHookInput("pre-tool-use", JSON.stringify(payload)).input);
  const pre = adapt({ hook_event_name: "preToolUse", tool_name: "Shell", tool_input: { command: "rm -rf build", cwd: "", timeout: 30000 }, cwd: "" });
  const before = adapt({ hook_event_name: "beforeShellExecution", command: "rm -rf build", cwd: "", sandbox: false });
  assert.deepEqual([pre.tool_name, pre.tool_input], ["Shell", { command: "rm -rf build", cwd: "" }]);
  assert.deepEqual([before.tool_name, before.tool_input], [pre.tool_name, pre.tool_input]);
  const read = adapt({ hook_event_name: "preToolUse", tool_name: "Read", tool_input: { file_path: "/repo/.env" } });
  assert.deepEqual(read.tool_input, { file_path: "/repo/.env" }, "another tool keeps its input");
});

test("normalizeCursorHookOutput degrades ask to allow and maps deny", () => {
  const ask = normalizeCursorHookOutput("pre-tool-use", {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Vas a commitear con dominios derivados.",
    },
  });
  assert.equal(ask.permission, "allow");
  assert.match(ask.user_message, /ospec advisory/);
  assert.match(ask.agent_message, /dominios derivados/);

  const deny = normalizeCursorHookOutput("pre-tool-use", {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Blocked.",
    },
  });
  assert.deepEqual(deny, {
    permission: "deny",
    user_message: "Blocked.",
    agent_message: "Blocked.",
  });

  const allow = normalizeCursorHookOutput("pre-tool-use", {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      permissionDecisionReason: "ok",
    },
  });
  assert.deepEqual(allow, { permission: "allow" });
});

// OSP-017: a neutral PreToolUse call writes nothing. Each target keeps its own
// "no objection" shape: Claude-format hosts get no output, Codex `{}` and
// Cursor `permission: "allow"` (its contract only accepts allow|deny).
test("neutral pre-tool-use output keeps each target's no-objection shape", (t) => {
  assert.deepEqual(normalizeCodexHookOutput("pre-tool-use", null), {});
  assert.deepEqual(normalizeCursorHookOutput("pre-tool-use", null), { permission: "allow" });

  const cp = require("node:child_process");
  const fs = require("node:fs");
  const origSpawnSync = cp.spawnSync;
  const origReadFileSync = fs.readFileSync;
  const origWrite = process.stdout.write;
  const origTarget = process.env.OSPEC_TARGET;
  cp.spawnSync = () => ({ status: 0, stdout: "", stderr: "" });
  fs.readFileSync = (fd, encoding) =>
    fd === 0 ? '{"tool_name":"Write","tool_input":{"file_path":"probe.txt"}}' : origReadFileSync(fd, encoding);
  process.env.OSPEC_TARGET = "claude";
  const written = [];
  t.after(() => {
    cp.spawnSync = origSpawnSync;
    fs.readFileSync = origReadFileSync;
    process.stdout.write = origWrite;
    if (origTarget === undefined) delete process.env.OSPEC_TARGET;
    else process.env.OSPEC_TARGET = origTarget;
    delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  });

  delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  const launcher = require("./ospec-hooks-launch.js");
  process.stdout.write = (chunk) => {
    written.push(String(chunk));
    return true;
  };
  const code = launcher.main(["pre-tool-use"], __dirname);
  process.stdout.write = origWrite;

  assert.equal(code, 0);
  assert.deepEqual(written, []);
});

test("normalizeCursorHookOutput maps session-start to beforeSubmitPrompt continue", () => {
  assert.deepEqual(
    normalizeCursorHookOutput("session-start", { systemMessage: "Drift warning" }),
    { continue: true, user_message: "Drift warning" },
  );
  assert.deepEqual(normalizeCursorHookOutput("stop", { continue: true }), { continue: true });
});

test("main passes OSPEC_PLUGIN_ROOT env var when spawning", (t) => {
  const cp = require("node:child_process");
  const origSpawnSync = cp.spawnSync;
  
  let spawnedOptions = null;
  cp.spawnSync = (command, args, options) => {
    spawnedOptions = options;
    return { status: 0, stdout: '{"continue":true}', stderr: "" };
  };
  
  t.after(() => {
    cp.spawnSync = origSpawnSync;
  });

  // Clear require cache so it re-reads the mocked spawnSync
  delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  const { main } = require("./ospec-hooks-launch.js");
  const fs = require("node:fs");
  const origReadFileSync = fs.readFileSync;
  fs.readFileSync = (fd, encoding) => {
    if (fd === 0) return '{"cwd":"/workspace"}';
    return origReadFileSync(fd, encoding);
  };
  t.after(() => {
    fs.readFileSync = origReadFileSync;
    delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  });

  main(["stop"], __dirname);

  assert.ok(spawnedOptions);
  assert.ok(spawnedOptions.env);
  assert.equal(spawnedOptions.env.OSPEC_PLUGIN_ROOT, path.resolve(__dirname, "../.."));
});




// Cursor runs user hooks from ~/.cursor and names the workspace only in
// workspace_roots: every hook runs from the first root that exists, so the
// end of a turn is counted in the repository (E1.49).
test("cursor hooks run from the first workspace root that exists", (t) => {
  const workspace = path.resolve(__dirname, "..", "..");
  const missing = path.join(workspace, "no-such-dir");
  const outcome = { status: 0, stdout: '{"continue":true}', stderr: "" };
  const cursor = (fields) => JSON.stringify({ conversation_id: "c-1", cursor_version: "1.7", workspace_roots: [missing, workspace], ...fields });
  for (const [sub, fields] of [["stop", { hook_event_name: "stop", status: "completed" }], ["session-start", { hook_event_name: "beforeSubmitPrompt" }], ["pre-compact", { hook_event_name: "afterFileEdit", file_path: path.join(workspace, "a.js") }]]) {
    const { options } = runLauncher(t, { argv: [sub], stdin: cursor(fields), outcome, target: null });
    assert.equal(options.cwd, workspace, sub);
    assert.equal(JSON.parse(options.input).cwd, workspace, sub);
  }

  const allow = { status: 0, stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "" } }), stderr: "" };
  const read = runLauncher(t, { argv: ["pre-tool-use"], stdin: cursor({ hook_event_name: "beforeReadFile", file_path: path.join(workspace, "a.js"), content: "" }), outcome: allow, target: null });
  assert.equal(read.options.cwd, workspace);
  assert.equal(JSON.parse(read.options.input).tool_input.file_path, path.join(workspace, "a.js"));
  const scripts = path.join(workspace, "scripts");
  const shell = runLauncher(t, { argv: ["pre-tool-use"], stdin: cursor({ hook_event_name: "beforeShellExecution", command: "ls", cwd: scripts, sandbox: false }), outcome: allow, target: null });
  assert.equal(shell.options.cwd, scripts, "a shell command keeps its own directory");
  assert.equal(JSON.parse(shell.options.input).cwd, scripts);

  // A path that exists but is not a directory is never a working directory.
  const file = path.join(workspace, "package.json");
  const fileShell = runLauncher(t, { argv: ["pre-tool-use"], stdin: JSON.stringify({ conversation_id: "c-1", cursor_version: "1.7", workspace_roots: [file, workspace], command: "ls", cwd: file, sandbox: false }), outcome: allow, target: null });
  assert.equal(fileShell.options.cwd, workspace);
  assert.equal(JSON.parse(fileShell.options.input).cwd, workspace);

  const rootless = runLauncher(t, { argv: ["stop"], stdin: JSON.stringify({ conversation_id: "c-1", cursor_version: "1.7", workspace_roots: [missing, file] }), outcome, target: null });
  assert.equal(rootless.options.cwd, undefined, "without a root that exists the hook keeps its own directory");
});

test("REQ-lifecycle-kernel-034: resolveInvocation ignores a backend written inside a value of artifact_store", () => {
  const suffix = { goos: "linux", goarch: "amd64", ext: "" };
  const platform = path.join(HOOKS_DIR, "ospec-hooks-linux-amd64");
  const configPath = path.join(process.cwd(), "openspec", "config.yaml");
  const exists = (p) => p === platform || p === configPath;
  const readFileSync = () => "artifact_store:\n  notes: |\n    backend: workspace-federated\n  backend: openspec\n";
  assert.deepEqual(resolveInvocation("session-start", HOOKS_DIR, suffix, exists, readFileSync, {}), { command: platform, args: ["session-start"] });
});

// E1.51 open-change-nudge: the request to continue and the session context in
// each host's shape.
test("the Stop request to continue reaches each target in its host's shape", (t) => {
  const asked = { status: 0, stdout: '{"decision":"block","reason":"go on"}\n', stderr: "" };
  const cases = [
    ["claude", ["stop"], { decision: "block", reason: "go on" }],
    ["codex", ["stop"], { decision: "block", reason: "go on" }],
    [null, ["stop", "--host", "github-copilot"], { decision: "block", reason: "go on" }],
    [null, ["stop", "--host", "vscode"], { hookSpecificOutput: { hookEventName: "Stop", decision: "block", reason: "go on" } }],
    ["cursor", ["stop"], { followup_message: "go on" }],
    ["antigravity", ["stop"], { decision: "continue", reason: "go on" }],
  ];
  for (const [target, argv, expected] of cases) {
    const { written } = runLauncher(t, { argv, stdin: '{"session_id":"s1"}', outcome: asked, target });
    assert.deepEqual(JSON.parse(written), expected, `${target ?? argv[2]}`);
  }
  const { CONTINUATION } = require("./ospec-hooks-launch.js");
  assert.deepEqual(Object.keys(CONTINUATION).sort(), ["antigravity", "claude", "codex", "cursor", "github-copilot", "vscode"]);
});

test("a Stop that asks nothing keeps each target's no-objection answer", (t) => {
  const quiet = { status: 0, stdout: '{"continue":true}\n', stderr: "" };
  const cases = [
    ["codex", ["stop"], {}],
    [null, ["stop", "--host", "vscode"], { continue: true }],
    ["cursor", ["stop"], { continue: true }],
  ];
  for (const [target, argv, expected] of cases) {
    const { written } = runLauncher(t, { argv, stdin: "{}", outcome: quiet, target });
    assert.deepEqual(JSON.parse(written), expected, `${target ?? argv[2]}`);
  }
  const { written } = runLauncher(t, { argv: ["stop"], stdin: "{}", outcome: quiet, target: "antigravity" });
  assert.equal(written, "", "agy gets nothing at all");
});

test("Codex keeps only the keys its Stop parser knows", () => {
  assert.deepEqual(
    normalizeCodexHookOutput("stop", { decision: "block", reason: "go on", systemMessage: "warn", hookSpecificOutput: { hookEventName: "Stop" } }),
    { decision: "block", reason: "go on", systemMessage: "warn" },
  );
  assert.deepEqual(normalizeCodexHookOutput("stop", { decision: "block", reason: " " }), {});
});

test("the open IDD changes lead the SessionStart context of every target", (t) => {
  const child = {
    status: "ok",
    ospecDetected: false,
    registry: { status: "skipped" },
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: "ospec: open changes" },
    systemMessage: "ospec: open IDD changes: `fix-a`.",
  };
  assert.deepEqual(normalizeCodexHookOutput("session-start", child), {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: 'ospec: open changes\nospec: open IDD changes: `fix-a`.\n{"ospecDetected":false,"registry":{"status":"skipped"}}',
    },
  });
  assert.equal(normalizeAntigravityHookOutput("session-start", child).injectSteps[0].systemMessage.systemMessage.split("\n")[0], "ospec: open changes");
  assert.deepEqual(normalizeCursorHookOutput("session-start", child), {
    continue: true,
    user_message: "ospec: open IDD changes: `fix-a`.",
    additional_context: "ospec: open changes",
  });
  const outcome = { status: 0, stdout: `${JSON.stringify(child)}\n`, stderr: "" };
  const copilot = JSON.parse(runLauncher(t, { argv: ["session-start", "--host", "github-copilot"], stdin: "{}", outcome, target: null }).written);
  assert.equal(copilot.additionalContext, "ospec: open changes");
  assert.equal(copilot.hookSpecificOutput, undefined, "one copy of the context");
  const vscode = JSON.parse(runLauncher(t, { argv: ["session-start", "--host", "vscode"], stdin: "{}", outcome, target: null }).written);
  assert.deepEqual(vscode.hookSpecificOutput, child.hookSpecificOutput);
  const claude = JSON.parse(runLauncher(t, { argv: ["session-start"], stdin: "{}", outcome, target: "claude" }).written);
  assert.deepEqual(claude, child);
});

test("only a known host name after --host selects a host", () => {
  const { hostFlag } = require("./ospec-hooks-launch.js");
  assert.equal(hostFlag(["stop", "--host", "vscode"]), "vscode");
  assert.equal(hostFlag(["session-start", "--host", "github-copilot"]), "github-copilot");
  assert.equal(hostFlag(["stop", "--host", "cursor"]), null);
  assert.equal(hostFlag(["stop", "--host"]), null);
  assert.equal(hostFlag(["stop"]), null);
});

test("under OSPEC_AUTO_SESSION, launcher PreToolUse inspection failures deny fail-closed on every target", (t) => {
  const cp = require("node:child_process");
  const fs = require("node:fs");
  const originalSpawn = cp.spawnSync;
  const originalRead = fs.readFileSync;
  const originalWrite = process.stdout.write;
  const originalErrorWrite = process.stderr.write;
  const originalTarget = process.env.OSPEC_TARGET;
  const originalAuto = process.env.OSPEC_AUTO_SESSION;
  cp.spawnSync = () => ({ status: 7, stdout: '{"hookSpecificOutput":{"permissionDecision":"allow"}}', stderr: "" });
  process.stderr.write = () => true;
  t.after(() => {
    cp.spawnSync = originalSpawn;
    fs.readFileSync = originalRead;
    process.stdout.write = originalWrite;
    process.stderr.write = originalErrorWrite;
    if (originalTarget === undefined) delete process.env.OSPEC_TARGET;
    else process.env.OSPEC_TARGET = originalTarget;
    if (originalAuto === undefined) delete process.env.OSPEC_AUTO_SESSION;
    else process.env.OSPEC_AUTO_SESSION = originalAuto;
    delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  });
  delete require.cache[require.resolve("./ospec-hooks-launch.js")];
  const launcher = require("./ospec-hooks-launch.js");
  process.env.OSPEC_AUTO_SESSION = "/tmp/ospec-auto-run";

  for (const target of ["claude", "codex", "cursor", "github-copilot", "vscode", "opencode", "antigravity"]) {
    process.env.OSPEC_TARGET = target;
    const stdin = target === "antigravity"
      ? JSON.stringify({ permission_mode: "bypassPermissions", toolCall: { name: "run_command", args: { CommandLine: "echo hi" } }, workspacePaths: [__dirname] })
      : JSON.stringify({ permission_mode: "bypassPermissions" });
    fs.readFileSync = (file, encoding) => (file === 0 ? stdin : originalRead(file, encoding));
    const written = [];
    process.stdout.write = (chunk) => { written.push(String(chunk)); return true; };
    assert.equal(launcher.main(["pre-tool-use"], HOOKS_DIR), 0);
    process.stdout.write = originalWrite;
    const output = JSON.parse(written.join(""));
    if (target === "cursor") {
      assert.equal(output.permission, "deny");
      assert.match(output.agent_message, /could not inspect/);
    } else if (target === "antigravity") {
      assert.equal(output.decision, "deny");
      assert.match(output.reason, /could not inspect/);
    } else {
      assert.equal(output.hookSpecificOutput.permissionDecision, "deny");
      assert.match(output.hookSpecificOutput.permissionDecisionReason, /could not inspect/);
    }
  }
});

test("normalizeAntigravityHookOutput emits allow only for explicit ospec auto approval and denies inspection failures under OSPEC_AUTO_SESSION", () => {
  const autoApproved = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      permissionDecisionReason: "ospec auto: the user approved this exact call for this turn.",
    },
  };
  const plainAllow = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      permissionDecisionReason: "safe",
    },
  };
  const inspectFail = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "The safety hook could not inspect this tool call: unexpected EOF",
    },
  };
  const policyAsk = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Recursive forced deletion requires user approval.",
    },
  };
  const autoEnv = { OSPEC_AUTO_SESSION: "/tmp/ospec-auto-run" };
  const interactiveEnv = {};

  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", autoApproved, autoEnv), {
    decision: "allow",
    reason: "ospec auto: the user approved this exact call for this turn.",
  });
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", autoApproved, interactiveEnv), {});
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", plainAllow, autoEnv), {});
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", inspectFail, autoEnv), {
    decision: "deny",
    reason: "The safety hook could not inspect this tool call: unexpected EOF",
  });
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", inspectFail, interactiveEnv), {
    decision: "force_ask",
    reason: "The safety hook could not inspect this tool call: unexpected EOF",
  });
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", policyAsk, autoEnv), {
    decision: "deny",
    reason: "Recursive forced deletion requires user approval.",
  });
  assert.deepEqual(normalizeAntigravityHookOutput("pre-tool-use", policyAsk, interactiveEnv), {
    decision: "ask",
    reason: "Recursive forced deletion requires user approval.",
  });
});

test("E1.173: PostToolUse with a missing redactor withholds output", (t) => {
  const fs = require("node:fs");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "ospec-withhold-"));
  const file = path.join(dir, "ospec-hooks-launch.js");
  fs.copyFileSync(require.resolve("./ospec-hooks-launch.js"), file);
  t.after(() => { fs.unlinkSync(file); fs.rmdirSync(dir); });
  const result = require("node:child_process").spawnSync(process.execPath, [file, "post-tool-use"], {
    env: { ...process.env, OSPEC_TARGET: "claude" }, encoding: "utf8", timeout: 8000,
    input: JSON.stringify({ tool_response: { lines: ["private content"], ok: true } }),
  });
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout).hookSpecificOutput.updatedToolOutput;
  assert.equal(output.ok, true);
  assert.match(output.lines[0], /Salida retenida/);
  assert.doesNotMatch(result.stdout, /private content/);
});
