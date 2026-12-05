"use strict";

// E1.111 on Antigravity: the permission policy of an automatic run through the
// Antigravity wrapper and shared launcher, with the inputs agy 1.5.25 sends
// headless. run_command carries free-text and wait fields (toolSummary,
// WaitMsBeforeAsync, NotificationTimeoutSeconds, toolAction) that a retry may
// vary, so the launcher strips them while keeping command, Cwd and IsDaemon
// bound. An explicit approval emits {decision: "allow", reason} so accounts
// with --mode auto honor it, and an inspection failure denies fail-closed
// instead of emitting force_ask (which agy --print executes without asking).

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { spawnSync } = require("node:child_process");

const { REQUESTS_FILE, callKey } = require("../lib/auto-permission.js");

const WRAPPER = path.join(__dirname, "ospec-antigravity-hook.js");
const AUTO_APPROVED_REASON = "ospec auto: the user approved this exact call for this turn.";

function agyEnv(session, allow = []) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(DISABLE_|OSPEC_|GIT_|CURSOR_|CLAUDE)/.test(key)) delete env[key];
  }
  Object.assign(env, {
    DISABLE_TOKEN_ADVISOR: "true",
    DISABLE_GIT_COLLABORATION_GUARD: "true",
    DISABLE_SPEC_DRIFT_GUARD: "true",
  });
  if (session) env.OSPEC_AUTO_SESSION = session;
  if (allow.length > 0) env.OSPEC_AUTO_ALLOW = allow.join(",");
  return env;
}

// What agy 1.5.25 sends to PreToolUse for run_command and read_file.
const basePayload = (workspace) => ({
  conversationId: "c-agy-1",
  rootConversationId: "c-agy-1",
  cwd: workspace,
  hookEventName: "PreToolUse",
  modelName: "gemini-4-carbon-low",
  stepIdx: 2,
  workspacePaths: [workspace],
});
const runCommand = (workspace, args) => ({
  ...basePayload(workspace),
  toolCall: {
    id: "call_1",
    name: "run_command",
    args: {
      WaitMsBeforeAsync: 5000,
      toolSummary: "Run shell command",
      ...args,
    },
  },
});
const readFile = (workspace, args) => ({
  ...basePayload(workspace),
  toolCall: { id: "call_2", name: "read_file", args },
});

function setup(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "auto-permission-agy-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const workspace = path.join(base, "work");
  const sub = path.join(workspace, "sub");
  const session = path.join(base, "run");
  fs.mkdirSync(path.join(workspace, "build"), { recursive: true });
  fs.mkdirSync(sub, { recursive: true });
  fs.mkdirSync(session);
  fs.writeFileSync(path.join(workspace, ".env"), "PLACEHOLDER=not-a-secret\n");
  fs.writeFileSync(path.join(workspace, ".env.local"), "PLACEHOLDER=other\n");
  const requests = () => {
    const file = path.join(session, REQUESTS_FILE);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  };
  const hook = (payload, { allow = [], withSession = true } = {}) => {
    const result = spawnSync(process.execPath, [WRAPPER, "pre-tool-use"], {
      input: JSON.stringify(payload),
      cwd: base,
      env: agyEnv(withSession ? session : null, allow),
      encoding: "utf8",
      timeout: 30000,
    });
    assert.equal(result.status, 0, `${result.stderr}${result.error || ""}`);
    const out = result.stdout.trim();
    return out ? JSON.parse(out) : null;
  };
  return { workspace, sub, requests, hook };
}

test("auto permission on Antigravity: a normal command writes nothing and leaves no request", (t) => {
  const { workspace, requests, hook } = setup(t);
  assert.equal(hook(runCommand(workspace, { CommandLine: "echo normal-ok > normal.txt" })), null);
  assert.deepEqual(requests(), []);
});

test("auto permission on Antigravity: a deny is blocked and leaves no request", (t) => {
  const { workspace, requests, hook } = setup(t);
  const answer = hook(runCommand(workspace, { CommandLine: "git push --force origin main" }));
  assert.deepEqual(answer, { decision: "deny", reason: "Force-pushing Git history is blocked." });
  assert.deepEqual(requests(), []);
});

test("auto permission on Antigravity: a critical command stops, and once approved passes even with a different summary or wait", (t) => {
  const { workspace, sub, requests, hook } = setup(t);
  const stopped = hook(runCommand(workspace, { CommandLine: "rm -rf build", toolSummary: "Remove build directory", WaitMsBeforeAsync: 5000 }));
  assert.equal(stopped.decision, "deny");
  assert.ok(stopped.reason.startsWith("ospec auto: Recursive forced deletion requires user approval."), stopped.reason);

  const [request] = requests();
  assert.deepEqual(request, {
    tool: "run_command",
    input: { command: "rm -rf build" },
    reason: "Recursive forced deletion requires user approval.",
  });

  const key = callKey(request.tool, request.input);
  assert.deepEqual(
    hook(runCommand(workspace, { CommandLine: "rm -rf build", toolSummary: "Delete build folder", WaitMsBeforeAsync: 10000, NotificationTimeoutSeconds: 30, toolAction: "delete" }), { allow: [key] }),
    { decision: "allow", reason: AUTO_APPROVED_REASON },
  );

  // Changing Cwd, IsDaemon, the command, or smuggling non-scalar metadata still denies.
  assert.equal(hook(runCommand(workspace, { CommandLine: "rm -rf build", Cwd: sub }), { allow: [key] }).decision, "deny");
  assert.equal(hook(runCommand(workspace, { CommandLine: "rm -rf build", IsDaemon: true }), { allow: [key] }).decision, "deny");
  assert.equal(hook(runCommand(workspace, { CommandLine: "rm -rf dist" }), { allow: [key] }).decision, "deny");
  assert.equal(hook(runCommand(workspace, { CommandLine: "rm -rf build", WaitMsBeforeAsync: "5000" }), { allow: [key] }).decision, "deny");
  assert.equal(hook(runCommand(workspace, { CommandLine: "rm -rf build", toolSummary: { extra: 1 } }), { allow: [key] }).decision, "deny");
  assert.equal(requests().length, 6, "only the unapproved variations record new requests");
});

test("auto permission on Antigravity: reading a secret stops for the user, and once approved emits allow only for that path", (t) => {
  const { workspace, requests, hook } = setup(t);
  const env = path.join(workspace, ".env");
  const envLocal = path.join(workspace, ".env.local");
  const stopped = hook(readFile(workspace, { Path: env }));
  assert.equal(stopped.decision, "deny");
  assert.ok(stopped.reason.startsWith("ospec auto: "), stopped.reason);

  const [request] = requests();
  assert.equal(request.tool, "read_file");
  assert.equal(request.input.file_path, env);

  const key = callKey(request.tool, request.input);
  assert.deepEqual(hook(readFile(workspace, { Path: env }), { allow: [key] }), { decision: "allow", reason: AUTO_APPROVED_REASON });
  assert.equal(hook(readFile(workspace, { Path: envLocal }), { allow: [key] }).decision, "deny");
  assert.equal(hook(readFile(workspace, { Path: env, StartLine: 1 }), { allow: [key] }).decision, "deny");
  assert.equal(requests().length, 3);
});

test("auto permission on Antigravity: an unreadable payload denies under OSPEC_AUTO_SESSION and keeps force_ask interactively", (t) => {
  const { workspace, requests, hook } = setup(t);
  const bad = { ...basePayload(workspace), toolCall: null };
  const autoAnswer = hook(bad, { withSession: true });
  assert.equal(autoAnswer.decision, "deny");
  assert.match(autoAnswer.reason, /^The safety hook could not inspect this tool call:/);

  const interactiveAnswer = hook(bad, { withSession: false });
  assert.equal(interactiveAnswer.decision, "force_ask");
  assert.match(interactiveAnswer.reason, /^The safety hook could not inspect this tool call:/);

  // Without OSPEC_AUTO_SESSION, a critical ask stays ask and records nothing.
  const askAnswer = hook(runCommand(workspace, { CommandLine: "rm -rf build" }), { withSession: false });
  assert.equal(askAnswer.decision, "ask");
  assert.deepEqual(requests(), []);
});
