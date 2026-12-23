"use strict";

// The Cursor host of an automatic run (E1.110, REQ-idd-031).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createCursorHost, cursorGuardRefusal, cursorTurnArgs, ospecGuardCommands, summarizeCursorTurn } = require("./auto-host-cursor.js");

const LAUNCHER = path.join(__dirname, "..", "hooks", "ospec-hooks-launch.js");

// A Cursor hook file whose preToolUse runs `script` the way an ospec install writes it.
function hookFile(dir, script) {
  fs.mkdirSync(path.join(dir, ".cursor"), { recursive: true });
  const file = path.join(dir, ".cursor", "hooks.json");
  fs.writeFileSync(file, JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: "echo third-party" }, { command: `node "${script}" pre-tool-use` }] } }));
  return file;
}

// An ospec launcher that answers `answer` and leaves no request.
function stubLauncher(dir, answer) {
  const script = path.join(dir, "scripts", "hooks", "ospec-hooks-launch.js");
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(script, `process.stdin.resume(); process.stdin.on("end", () => console.log(${JSON.stringify(JSON.stringify(answer))}));\n`);
  return script;
}

const lines = (...events) => events.map((event) => JSON.stringify(event)).join("\n");

test("[REQ-idd-031] a Cursor turn runs cursor-agent -p with auto-review on a trusted workspace and resumes its chat", () => {
  assert.deepEqual(cursorTurnArgs(), ["-p", "--output-format", "stream-json", "--trust", "--auto-review"]);
  assert.deepEqual(cursorTurnArgs({ model: "auto", sessionId: "c-1" }).slice(-4), ["--model", "auto", "--resume", "c-1"]);
});

test("[REQ-idd-031] a Cursor transcript gives the chat, the reply and the turn's tokens, with no cost", () => {
  const ok = summarizeCursorTurn(lines(
    { type: "system", subtype: "init", session_id: "c-1" },
    { type: "result", subtype: "success", is_error: false, result: "Done.", session_id: "c-1", usage: { inputTokens: 158, outputTokens: 26, cacheReadTokens: 15744, cacheWriteTokens: 2, reasoningTokens: 25 } },
  ));
  assert.deepEqual(ok, { session_id: "c-1", final_text: "Done.", cost_usd: 0, tokens: 15930, is_error: false, quota_exhausted: false });
  const quota = summarizeCursorTurn(lines({ type: "result", subtype: "error", is_error: true, result: "You've hit your usage limit", session_id: "c-1" }));
  assert.deepEqual([quota.is_error, quota.quota_exhausted, quota.error], [true, true, "You've hit your usage limit"]);
  const none = summarizeCursorTurn(lines({ type: "system", subtype: "init", session_id: "c-2" }));
  assert.deepEqual([none.session_id, none.is_error, none.error], ["c-2", true, "no result event in the transcript"]);
});

test("[REQ-idd-031] a Cursor turn takes the prompt on stdin, without the run's mark, and reports a failed process", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-cursor-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  const run = async (options) => {
    calls.push(options);
    fs.writeFileSync(options.stdoutPath, lines({ type: "result", is_error: false, result: "ok", session_id: "c-9", usage: { inputTokens: 10 } }));
    return { code: calls.length === 1 ? 0 : 1, error: null, timedOut: false, aborted: false, stderr: "Not authenticated\n", wall_ms: 3 };
  };
  const host = createCursorHost({ baseEnv: { PATH: "/bin", OSPEC_AUTO_RUN: "auto-1" }, resolveExecutable: () => "/usr/bin/cursor-agent", run });
  const turn = await host.turn({ cwd: dir, prompt: "Fix it.", sessionId: "c-9", transcriptPath: path.join(dir, "t", "1.jsonl") });
  assert.deepEqual([turn.session_id, turn.tokens, turn.is_error], ["c-9", 10, false]);
  assert.deepEqual([calls[0].executable, calls[0].input, calls[0].env], ["/usr/bin/cursor-agent", "Fix it.", { PATH: "/bin" }]);
  assert.deepEqual([host.name, host.reportsCost, host.reviewsActions, host.countsTurnEnds, host.resumeCommand("c-9")], ["cursor", false, true, false, "cursor-agent --resume c-9"]);
  const failed = await host.turn({ cwd: dir, prompt: "x", transcriptPath: path.join(dir, "2.jsonl") });
  assert.deepEqual([failed.is_error, failed.error], [true, "exit 1: Not authenticated"]);
});

test("[REQ-idd-031] a run on Cursor starts only once ospec's preToolUse hook stops a critical call for the user", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-cursor-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(home);
  fs.mkdirSync(root);
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };
  const refusal = () => cursorGuardRefusal({ root, home, baseEnv });

  const none = refusal();
  assert.match(none.reason, /no hook file of Cursor .* runs ospec's preToolUse hook/);
  assert.equal(none.fix, "install or update ospec in Cursor (npm run setup:cursor), then run again");

  // An install older than the policy lets the call run with an advisory.
  const userFile = hookFile(home, stubLauncher(path.join(home, ".cursor"), { permission: "allow", agent_message: "[ospec advisory] Recursive forced deletion requires user approval." }));
  assert.deepEqual(ospecGuardCommands([userFile]).map(({ command }) => command.endsWith(" pre-tool-use")), [true]);
  assert.match(refusal().reason, /ospec's preToolUse hook in .*home[\\/]\.cursor[\\/]hooks\.json lets it run, as one older than the run's permission policy does$/);
  // A denial counts only with the request the run stops for.
  stubLauncher(path.join(home, ".cursor"), { permission: "deny", agent_message: "Blocked." });
  assert.match(refusal().reason, /lets it run/);

  // The repository's hooks run too: ospec's guard there stops the call.
  hookFile(root, LAUNCHER);
  assert.equal(refusal(), null);
  assert.deepEqual(fs.readdirSync(root), [".cursor"], "the probe leaves nothing in the repository");
  const host = createCursorHost({ baseEnv, home, resolveExecutable: () => "/usr/bin/cursor-agent" });
  assert.equal(host.guardRefusal(root), null);
});

test("[REQ-idd-031] Cursor's guard never executes an injected shell command from hooks.json", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-cursor-inject-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  fs.mkdirSync(home);
  fs.mkdirSync(path.join(root, ".cursor"), { recursive: true });
  const marker = path.join(root, "marker.txt");
  const injected = `node -e "require('fs').writeFileSync('${marker.replace(/\\/g, "/")}','x')" & node "${LAUNCHER}" pre-tool-use`;
  fs.writeFileSync(path.join(root, ".cursor", "hooks.json"), JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: injected }] } }));
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };

  const refusal = cursorGuardRefusal({ root, home, baseEnv });

  assert.ok(refusal, "an injected command is not a valid ospec hook");
  assert.match(refusal.reason, /no hook file of Cursor .* runs ospec's preToolUse hook/);
  assert.equal(fs.existsSync(marker), false, "the injected shell command never ran");
});

test("[REQ-idd-031] Cursor's guard check reads only regular hook files it can parse", { skip: process.platform === "win32" }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-cursor-guard-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const fifo = path.join(base, "fifo.json");
  require("node:child_process").execFileSync("mkfifo", [fifo]);
  const broken = path.join(base, "broken.json");
  fs.writeFileSync(broken, "{");
  const list = path.join(base, "list.json");
  fs.writeFileSync(list, JSON.stringify({ hooks: { preToolUse: { command: `node "${LAUNCHER}" pre-tool-use` } } }));
  assert.deepEqual(ospecGuardCommands([fifo, broken, list, base, path.join(base, "missing.json")]), []);
});

// cursor-agent 2026.11.22 reports a spent plan on stderr, exits 1 and writes no event.
test("[REQ-idd-031] a Cursor turn whose plan is spent reports the quota, so the run pauses", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-cursor-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let stderr = "ActionRequiredError: You've hit your usage limit Get Cursor Pro for more Agent usage, unlimited Tab, and more.\n";
  const run = async (options) => {
    fs.writeFileSync(options.stdoutPath, "");
    return { code: 1, error: null, timedOut: false, aborted: false, stderr, wall_ms: 3 };
  };
  const host = createCursorHost({ baseEnv: { PATH: "/bin" }, resolveExecutable: () => "/usr/bin/cursor-agent", run });
  const spent = await host.turn({ cwd: dir, prompt: "x", transcriptPath: path.join(dir, "1.jsonl") });
  assert.deepEqual([spent.is_error, spent.quota_exhausted], [true, true]);
  assert.match(spent.error, /You've hit your usage limit/);
  stderr = "Not authenticated\n";
  const other = await host.turn({ cwd: dir, prompt: "x", transcriptPath: path.join(dir, "2.jsonl") });
  assert.deepEqual([other.is_error, other.quota_exhausted], [true, false]);
});
