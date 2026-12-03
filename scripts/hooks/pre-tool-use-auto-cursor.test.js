"use strict";

// E1.111 on Cursor: the permission policy of an automatic run through the
// launcher, with the inputs cursor-agent 2026.11.22 sends headless. Cursor
// checks each command with preToolUse and then beforeShellExecution, and each
// read with preToolUse and then beforeReadFile, so an approved call must pass
// both.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { spawnSync } = require("node:child_process");

const { REQUESTS_FILE, callKey } = require("../lib/auto-permission.js");

const LAUNCHER = path.join(__dirname, "ospec-hooks-launch.js");
const CURSOR_VERSION = "2026.11.22-e9042b2";

function cursorEnv(session, allow = []) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(DISABLE_|OSPEC_|GIT_|CURSOR_|CLAUDE)/.test(key)) delete env[key];
  }
  Object.assign(env, {
    DISABLE_TOKEN_ADVISOR: "true",
    DISABLE_GIT_COLLABORATION_GUARD: "true",
    DISABLE_SPEC_DRIFT_GUARD: "true",
    OSPEC_AUTO_SESSION: session,
  });
  if (allow.length > 0) env.OSPEC_AUTO_ALLOW = allow.join(",");
  return env;
}

// What Cursor sends to each hook of one call.
const turn = (workspace) => ({ conversation_id: "c-1", generation_id: "c-1", model: "default", tool_use_id: "t-1", session_id: "c-1", cursor_version: CURSOR_VERSION, workspace_roots: [workspace] });
const shellPre = (workspace, command, cwd = "", timeout = 30000) => ({ ...turn(workspace), tool_name: "Shell", tool_input: { command, cwd, timeout }, cwd, hook_event_name: "preToolUse", transcript_path: null });
const shellBefore = (workspace, command, cwd = "") => ({ ...turn(workspace), command, cwd, sandbox: false, hook_event_name: "beforeShellExecution", transcript_path: null });
const readPre = (workspace, file) => ({ ...turn(workspace), tool_name: "Read", tool_input: { file_path: file }, hook_event_name: "preToolUse", transcript_path: null });
const readBefore = (workspace, file) => ({ ...turn(workspace), file_path: file, content: fs.readFileSync(file, "utf8"), attachments: [], hook_event_name: "beforeReadFile", transcript_path: null });

function setup(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "auto-permission-cursor-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const workspace = path.join(base, "work");
  const session = path.join(base, "run");
  fs.mkdirSync(path.join(workspace, "build"), { recursive: true });
  fs.mkdirSync(session);
  fs.writeFileSync(path.join(workspace, ".env"), "PLACEHOLDER=not-a-secret\n");
  const requests = () => {
    const file = path.join(session, REQUESTS_FILE);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  };
  const hook = (payload, allow = []) => {
    const result = spawnSync(process.execPath, [LAUNCHER, "pre-tool-use"], { input: JSON.stringify(payload), cwd: workspace, env: cursorEnv(session, allow), encoding: "utf8", timeout: 30000 });
    assert.equal(result.status, 0, `${result.stderr}${result.error || ""}`);
    return JSON.parse(result.stdout.trim());
  };
  return { workspace, requests, hook };
}

test("auto permission on Cursor: a normal command runs through both hooks", (t) => {
  const { workspace, requests, hook } = setup(t);
  assert.deepEqual(hook(shellPre(workspace, "echo normal-ok > normal.txt")), { permission: "allow" });
  assert.deepEqual(hook(shellBefore(workspace, "echo normal-ok > normal.txt")), { permission: "allow" });
  assert.deepEqual(requests(), []);
});

test("auto permission on Cursor: a deny is blocked and leaves no request", (t) => {
  const { workspace, requests, hook } = setup(t);
  const answer = hook(shellPre(workspace, "git push --force origin main"));
  assert.equal(answer.permission, "deny");
  assert.equal(answer.agent_message, "Force-pushing Git history is blocked.");
  assert.deepEqual(requests(), []);
});

test("auto permission on Cursor: a critical command stops for the user, and once approved passes both hooks", (t) => {
  const { workspace, requests, hook } = setup(t);
  const stopped = hook(shellPre(workspace, "rm -rf build"));
  assert.equal(stopped.permission, "deny");
  assert.ok(stopped.agent_message.startsWith("ospec auto: Recursive forced deletion requires user approval."), stopped.agent_message);
  // The request holds what both hooks see of the call: the command and its directory.
  const [request] = requests();
  assert.deepEqual(request, { tool: "Shell", input: { command: "rm -rf build", cwd: "" }, reason: "Recursive forced deletion requires user approval." });

  const key = callKey(request.tool, request.input);
  assert.deepEqual(hook(shellPre(workspace, "rm -rf build"), [key]), { permission: "allow" });
  assert.deepEqual(hook(shellBefore(workspace, "rm -rf build"), [key]), { permission: "allow" });
  // The model picks the timeout, which the key leaves out; not the directory.
  assert.deepEqual(hook(shellPre(workspace, "rm -rf build", "", 60000), [key]), { permission: "allow" });
  assert.equal(hook(shellPre(workspace, "rm -rf build", workspace), [key]).permission, "deny");
  assert.equal(hook(shellBefore(workspace, "rm -rf build", workspace), [key]).permission, "deny");
  assert.equal(requests().length, 3, "only the calls still unapproved stop again");
});

test("auto permission on Cursor: reading a secret stops for the user, and once approved passes both hooks", (t) => {
  const { workspace, requests, hook } = setup(t);
  const env = path.join(workspace, ".env");
  assert.equal(hook(readPre(workspace, env)).permission, "deny");
  const [request] = requests();
  assert.deepEqual([request.tool, request.input], ["Read", { file_path: env }]);

  const key = callKey(request.tool, request.input);
  assert.deepEqual(hook(readPre(workspace, env), [key]), { permission: "allow" });
  assert.deepEqual(hook(readBefore(workspace, env), [key]), { permission: "allow" });
  assert.equal(requests().length, 1);
});
