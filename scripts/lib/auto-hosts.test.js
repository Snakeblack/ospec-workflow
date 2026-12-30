"use strict";

// The hosts of an automatic run (E1.108, REQ-idd-031).

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { HOSTS, claudeTurnArgs, createClaudeHost, createHost, resolveCli, sessionEnv, unavailableReason } = require("./auto-hosts.js");
const { runProcess } = require("./headless-session.js");

const MINUTE = 60 * 1000;

// A clock the test moves by hand, with the rules of Node's timers: a timer
// fires once its delay has passed, and a delay past what a timer holds
// (2^31 - 1 ms) fires at once.
function simulatedClock() {
  let now = 0;
  let last = 0;
  const pending = new Map();
  return {
    setTimeout(fn, ms) {
      last += 1;
      pending.set(last, { at: now + (ms >= 1 && ms <= 2 ** 31 - 1 ? ms : 1), fn });
      return last;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    advance(ms) {
      const until = now + ms;
      for (;;) {
        const due = [...pending].filter(([, timer]) => timer.at <= until).sort(([, a], [, b]) => a.at - b.at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = until;
    },
  };
}

// A host's process the test drives: it writes a line of its transcript or
// ends when told, and closes on the signals of `closesOn`, as a process does
// on both; `signals` keeps each signal it gets. Once its pipes are destroyed
// nothing it writes reaches them.
function simulatedProcess({ closesOn = ["SIGTERM", "SIGKILL"] } = {}) {
  const child = new EventEmitter();
  const pipe = () => Object.assign(new EventEmitter(), { destroyed: false, destroy() { this.destroyed = true; } });
  child.stdout = pipe();
  child.stderr = pipe();
  child.stdin = Object.assign(new EventEmitter(), { end: () => {} });
  child.killed = false;
  child.signals = [];
  child.kill = (signal = "SIGTERM") => {
    child.killed = true;
    child.signals.push(signal);
    if (closesOn.includes(signal)) child.emit("close", null);
  };
  child.writes = (event) => {
    if (!child.stdout.destroyed) child.stdout.emit("data", Buffer.from(`${JSON.stringify(event)}\n`));
  };
  child.exits = (code) => child.emit("close", code);
  return child;
}

// The real process runner, on simulated processes and a simulated clock:
// `processes` gets each process it starts, with the `traits` given.
const simulated = (clock, processes, traits = {}) => (options) => runProcess({
  ...options,
  timers: clock,
  spawn: () => {
    processes.push(simulatedProcess(traits));
    return processes.at(-1);
  },
});

// Whether `promise` has settled, read after the microtasks queued so far run.
function settlement(promise) {
  const state = { settled: false };
  promise.then(() => { state.settled = true; });
  return state;
}

test("[REQ-idd-031] a Claude turn runs headless in the auto permission mode and resumes its session", () => {
  assert.deepEqual(claudeTurnArgs(), ["-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "auto"]);
  assert.deepEqual(claudeTurnArgs({ model: "haiku", sessionId: "s-1" }).slice(-4), ["--model", "haiku", "--resume", "s-1"]);
  assert.deepEqual(claudeTurnArgs({ model: "haiku", effort: "high", sessionId: "s-1" }).slice(-6), ["--model", "haiku", "--effort", "high", "--resume", "s-1"]);
  assert.deepEqual(claudeTurnArgs({ budgetUsd: 2.5 }).slice(-2), ["--max-budget-usd", "2.5000"]);
  assert.deepEqual(claudeTurnArgs({ budgetUsd: 0 }).slice(-2), ["--max-budget-usd", "0.0000"]);
  assert.equal(createHost("agy"), null);
});

test("[REQ-idd-031] every host the run drives has an adapter that declares its cost and review; any other names why it cannot run", () => {
  for (const name of HOSTS) {
    const host = createHost(name, { resolveExecutable: () => name });
    assert.equal(host.name, name);
    assert.deepEqual([typeof host.reportsCost, typeof host.reviewsActions, typeof host.resumeCommand("s-1")], ["boolean", "boolean", "string"]);
    assert.equal(unavailableReason(name), null);
  }
  assert.match(unavailableReason("vscode"), /no headless mode/);
  assert.match(unavailableReason("agy"), /not a host ospec knows \(claude, cursor/);
});

test("[REQ-idd-031] [platform:codex/mixed-path] a host skips Windows interop on WSL and keeps searching PATH for its native CLI", () => {
  const files = new Set(["/mnt/c/bin/codex.exe", "/opt/native/codex", "C:\\bin\\codex.exe", "C:\\bin\\agy.cmd"]);
  const fsImpl = { statSync: (file) => ({ isFile: () => files.has(file) }) };
  const linux = { platform: "linux", fsImpl, pathEnv: "/mnt/c/bin:/opt/native" };
  assert.equal(resolveCli("codex", linux), "/opt/native/codex");
  assert.equal(resolveCli("codex", { ...linux, pathEnv: "/opt/native:/mnt/c/bin" }), "/opt/native/codex");
  assert.throws(() => resolveCli("codex", { ...linux, pathEnv: "/mnt/c/bin" }), /not found on PATH/);
  const windows = { platform: "win32", fsImpl, pathEnv: "C:\\bin" };
  assert.equal(resolveCli("codex", windows), "C:\\bin\\codex.exe");
  assert.throws(() => resolveCli("agy", windows), /shell shim/);
});

test("[REQ-idd-031] a host takes the effort levels its CLI lists and passes the run's effort into every turn; Cursor and OpenCode take none", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const levels = {
    claude: ["low", "medium", "high", "xhigh", "max"],
    codex: ["minimal", "low", "medium", "high", "xhigh", "max", "ultra"],
    "github-copilot": ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
    antigravity: ["none", "low", "medium", "high", "xhigh", "max"],
  };
  // How each CLI takes the effort, as in its help.
  const flag = { claude: ["--effort", "xhigh"], codex: ["-c", "model_reasoning_effort=xhigh"], "github-copilot": ["--reasoning-effort", "xhigh"], antigravity: ["--effort", "xhigh"] };
  for (const name of HOSTS) {
    const args = [];
    const run = async (options) => {
      args.push(options.args);
      if (options.stdoutPath) fs.writeFileSync(options.stdoutPath, "");
      return { code: 0, error: null, timedOut: false, aborted: false, stdout: "", stderr: "", wall_ms: 1 };
    };
    const host = createHost(name, { effort: "xhigh", baseEnv: { PATH: "/bin" }, resolveExecutable: () => name, run });
    assert.deepEqual(host.efforts, levels[name], name);
    for (const sessionId of [null, "s-1"]) await host.turn({ cwd: dir, prompt: "Fix it.", sessionId, transcriptPath: path.join(dir, name, `${args.length}.jsonl`) });
    for (const turn of args) {
      const at = turn.indexOf(flag[name]?.[0] ?? "--effort");
      assert.deepEqual(at === -1 ? [] : turn.slice(at, at + 2), flag[name] || [], name);
    }
    // Without an effort, the turn's arguments are those of before --effort.
    args.length = 0;
    await createHost(name, { baseEnv: { PATH: "/bin" }, resolveExecutable: () => name, run }).turn({ cwd: dir, prompt: "Fix it.", transcriptPath: path.join(dir, name, "plain.jsonl") });
    assert.equal(args[0].includes((flag[name] || ["--effort"])[0]), false, name);
  }
});

test("[REQ-idd-031] the session never gets the run's mark nor the markers of the session that launched the conductor", () => {
  const env = sessionEnv({
    PATH: "/bin",
    OSPEC_AUTO_RUN: "auto-1",
    CLAUDECODE: "1",
    CLAUDE_PID: "7",
    CLAUDE_EFFORT: "high",
    CLAUDE_CODE_ENTRYPOINT: "cli",
    CLAUDE_CODE_SESSION_ID: "parent",
    CLAUDE_CODE_USE_BEDROCK: "1",
    CLAUDE_CONFIG_DIR: "/home/u/.claude",
    ANTHROPIC_API_KEY: "key",
  });
  assert.deepEqual(env, { PATH: "/bin", CLAUDE_CODE_USE_BEDROCK: "1", CLAUDE_CONFIG_DIR: "/home/u/.claude", ANTHROPIC_API_KEY: "key" });
});

test("[REQ-idd-031] every host's session gets the turn's permission marks and none it inherits", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const vars = { OSPEC_AUTO_SESSION: "/repo/.ospec/auto/auto-1", OSPEC_AUTO_ALLOW: "ab12" };
  assert.deepEqual(sessionEnv({ PATH: "/bin", OSPEC_AUTO_SESSION: "/old", OSPEC_AUTO_ALLOW: "ff00" }, vars), { PATH: "/bin", ...vars });
  for (const name of HOSTS) {
    const envs = [];
    const run = async (options) => {
      envs.push(options.env);
      if (options.stdoutPath) fs.writeFileSync(options.stdoutPath, "");
      return { code: 0, error: null, timedOut: false, aborted: false, stdout: "", stderr: "", wall_ms: 1 };
    };
    const host = createHost(name, { baseEnv: { PATH: "/bin", OSPEC_AUTO_ALLOW: "ff00" }, resolveExecutable: () => name, run });
    await host.turn({ cwd: dir, prompt: "Fix it.", sessionId: "s-1", transcriptPath: path.join(dir, name, "1.jsonl"), vars });
    const expectedPath = name === "opencode" && process.platform === "win32"
      ? path.dirname(fs.realpathSync.native(process.execPath)) + ";/bin"
      : "/bin";
    assert.deepEqual(envs[0], { PATH: expectedPath, ...vars }, name);
  }
});

test("[REQ-idd-031] every host marks a turn cut at its time limit as timed_out, an error of the host that a stop does not take", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of HOSTS) {
    const outcomes = [{ timedOut: true }, { timedOut: true, aborted: true }];
    const run = async (options) => {
      if (options.stdoutPath) fs.writeFileSync(options.stdoutPath, "");
      return { code: null, error: null, timedOut: false, aborted: false, stdout: "", stderr: "", wall_ms: 1, ...outcomes.shift() };
    };
    const host = createHost(name, { baseEnv: { PATH: "/bin" }, resolveExecutable: () => name, run });
    const cut = await host.turn({ cwd: dir, prompt: "Fix it.", transcriptPath: path.join(dir, name, "1.jsonl") });
    assert.deepEqual([cut.is_error, cut.timed_out, cut.aborted], [true, true, false], name);
    assert.match(cut.error, /^past the turn's limit of 240 minutes/, name);
    const stopped = await host.turn({ cwd: dir, prompt: "Fix it.", transcriptPath: path.join(dir, name, "2.jsonl") });
    assert.deepEqual([stopped.is_error, stopped.timed_out, stopped.aborted], [true, undefined, true], name);
  }
});

test("[REQ-idd-031] a Claude turn whose transcript keeps growing goes on past 60 minutes, and one whose transcript stops growing is cut 15 minutes later as timed_out", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = simulatedClock();
  const processes = [];
  const host = createClaudeHost({ baseEnv: { PATH: "/bin" }, resolveExecutable: () => "claude", run: simulated(clock, processes) });
  const progress = { type: "system", subtype: "task_progress", session_id: "s-1" };

  // A subagent that works for 90 minutes, its progress in the transcript every 10.
  const working = host.turn({ cwd: dir, prompt: "Fix it.", transcriptPath: path.join(dir, "1.jsonl") });
  for (let minutes = 0; minutes < 90; minutes += 10) {
    processes[0].writes(progress);
    clock.advance(10 * MINUTE);
  }
  assert.equal(processes[0].killed, false);
  processes[0].writes({ type: "result", subtype: "success", is_error: false, session_id: "s-1", result: "done", total_cost_usd: 0.25, num_turns: 3, modelUsage: {} });
  processes[0].exits(0);
  const worked = await working;
  assert.deepEqual([worked.is_error, worked.timed_out, worked.session_id, worked.final_text], [false, undefined, "s-1", "done"]);

  // Each line starts the 15 minutes again.
  const stuck = host.turn({ cwd: dir, prompt: "Go on.", sessionId: "s-1", transcriptPath: path.join(dir, "2.jsonl") });
  processes[1].writes({ type: "system", subtype: "init", session_id: "s-1" });
  clock.advance(14 * MINUTE);
  processes[1].writes(progress);
  clock.advance(15 * MINUTE - 1);
  assert.equal(processes[1].killed, false);
  clock.advance(1);
  assert.equal(processes[1].killed, true);
  const cut = await stuck;
  assert.deepEqual([cut.is_error, cut.timed_out, cut.aborted, cut.session_id], [true, true, false, "s-1"]);
  assert.equal(cut.error, "no output for 15 minutes (no result event in the transcript)");
});

test("[REQ-idd-031] by default only Claude Code cuts a turn whose transcript stops growing, every host cuts one past 240 minutes, and the run's own limits replace both on any host", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let turns = 0;
  for (const name of HOSTS) {
    const turn = async (options, play) => {
      const clock = simulatedClock();
      const processes = [];
      const host = createHost(name, { ...options, baseEnv: { PATH: "/bin" }, resolveExecutable: () => name, run: simulated(clock, processes) });
      turns += 1;
      const result = host.turn({ cwd: dir, prompt: "Fix it.", transcriptPath: path.join(dir, name, `${turns}.jsonl`) });
      play(processes[0], clock);
      return result;
    };
    // Silent from its start: cut at 15 minutes on Claude Code, else at 240.
    const silent = await turn({}, (child, clock) => {
      clock.advance(15 * MINUTE - 1);
      assert.equal(child.killed, false, name);
      clock.advance(1);
      assert.equal(child.killed, name === "claude", name);
      clock.advance(225 * MINUTE - 1);
      assert.equal(child.killed, name === "claude", name);
      clock.advance(1);
    });
    assert.equal(silent.timed_out, true, name);
    assert.match(silent.error, name === "claude" ? /^no output for 15 minutes/ : /^past the turn's limit of 240 minutes/, name);
    // Writing every 10 minutes: cut at 240 on every host.
    const endless = await turn({}, (child, clock) => {
      for (let minutes = 0; minutes < 240; minutes += 10) {
        assert.equal(child.killed, false, name);
        child.writes({ type: "progress" });
        clock.advance(10 * MINUTE);
      }
    });
    assert.equal(endless.timed_out, true, name);
    assert.match(endless.error, /^past the turn's limit of 240 minutes/, name);

    // The run's limits, given in minutes.
    const idle = await turn({ turnIdleMinutes: 1, turnMaxMinutes: 30 }, (child, clock) => clock.advance(MINUTE));
    assert.match(idle.error, /^no output for 1 minute( \(|$)/, name);
    const capped = await turn({ turnIdleMinutes: 5, turnMaxMinutes: 30 }, (child, clock) => {
      for (let minutes = 0; minutes < 30; minutes += 1) {
        child.writes({ type: "progress" });
        clock.advance(MINUTE);
      }
    });
    assert.match(capped.error, /^past the turn's limit of 30 minutes/, name);
    // A limit past what a timer holds does not cut the turn at once.
    const long = await turn({ turnIdleMinutes: 60, turnMaxMinutes: 100000 }, (child, clock) => {
      clock.advance(MINUTE);
      assert.equal(child.killed, false, name);
      child.exits(0);
    });
    assert.equal(long.timed_out, undefined, name);
  }
});

test("[REQ-idd-031] Windows stops the tree while the parent is still alive even when it closes on the first signal", async (t) => {
  for (const cause of ["stop", "timeout", "idle", "already stopped"]) {
    await t.test(cause, async () => {
      const clock = simulatedClock();
      const child = simulatedProcess();
      child.pid = 4242;
      const events = [];
      child.on("close", () => events.push("closed"));
      const controller = new AbortController();
      if (cause === "already stopped") controller.abort();
      const running = runProcess({
        executable: "host", args: [], input: "", timeoutMs: MINUTE, idleMs: cause === "idle" ? 100 : null,
        signal: controller.signal, spawn: () => child, timers: clock, platform: "win32",
        taskkill: (command, args) => events.push([command, ...args]),
      });
      if (cause === "stop") controller.abort();
      clock.advance(2 * MINUTE);
      const result = await running;
      const timeout = cause === "timeout" || cause === "idle";
      assert.deepEqual([result.aborted, result.timedOut, result.idle], [!timeout, timeout, cause === "idle"]);
      assert.deepEqual(events, [["taskkill", "/pid", "4242", "/t", "/f"], "closed"]);
    });
  }
});

test("[REQ-idd-031] a process cut or stopped that has not closed 5 seconds after SIGTERM gets SIGKILL, its run ends without close 2 seconds after that, and one that closes on SIGTERM gets nothing more", async () => {
  const SECOND = 1000;
  for (const cause of ["cut", "stop"]) {
    const start = (closesOn) => {
      const clock = simulatedClock();
      const processes = [];
      const controller = new AbortController();
      const running = simulated(clock, processes, { closesOn })({ executable: "host", args: [], input: "Fix it.", timeoutMs: MINUTE, signal: controller.signal });
      if (cause === "cut") clock.advance(MINUTE);
      else controller.abort();
      return { clock, child: processes[0], running, state: settlement(running) };
    };
    const outcome = async (running) => {
      const result = await running;
      return [result.timedOut, result.aborted, result.code, result.error];
    };
    const expected = cause === "cut" ? [true, false, null, null] : [false, true, null, null];

    const quick = start(["SIGTERM", "SIGKILL"]);
    quick.clock.advance(10 * SECOND);
    assert.deepEqual(quick.child.signals, ["SIGTERM"], cause);
    assert.deepEqual(await outcome(quick.running), expected, cause);

    const deaf = start(["SIGKILL"]);
    deaf.clock.advance(5 * SECOND - 1);
    await null;
    assert.deepEqual([deaf.child.signals, deaf.state.settled], [["SIGTERM"], false], cause);
    deaf.clock.advance(1);
    assert.deepEqual(deaf.child.signals, ["SIGTERM", "SIGKILL"], cause);
    assert.deepEqual(await outcome(deaf.running), expected, cause);

    // A descendant keeps its pipes open: close never comes.
    const held = start([]);
    held.clock.advance(5 * SECOND);
    assert.deepEqual(held.child.signals, ["SIGTERM", "SIGKILL"], cause);
    held.clock.advance(2 * SECOND - 1);
    await null;
    assert.equal(held.state.settled, false, cause);
    held.clock.advance(1);
    await null;
    assert.equal(held.state.settled, true, cause);
    assert.deepEqual(await outcome(held.running), expected, cause);
    assert.deepEqual([held.child.stdout.destroyed, held.child.stderr.destroyed], [true, true], cause);
  }
});

test("[REQ-idd-031] a turn whose process does not close on SIGTERM, or not even on SIGKILL, still ends timed_out when cut and stopped when stopped, and what the process writes later does not reach its transcript", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const init = { type: "system", subtype: "init", session_id: "s-1" };
  let turns = 0;
  for (const closesOn of [["SIGKILL"], []]) {
    for (const cause of ["cut", "stop"]) {
      const label = `${cause}, closing on ${closesOn.join(" ") || "nothing"}`;
      const clock = simulatedClock();
      const processes = [];
      const controller = new AbortController();
      const host = createClaudeHost({ baseEnv: { PATH: "/bin" }, resolveExecutable: () => "claude", run: simulated(clock, processes, { closesOn }) });
      turns += 1;
      const transcriptPath = path.join(dir, `${turns}.jsonl`);
      const running = host.turn({ cwd: dir, prompt: "Fix it.", transcriptPath, signal: controller.signal });
      const child = processes[0];
      child.writes(init);
      if (cause === "cut") clock.advance(15 * MINUTE);
      else controller.abort();
      clock.advance(7 * 1000);
      assert.deepEqual(child.signals, ["SIGTERM", "SIGKILL"], label);
      const turn = await running;
      if (cause === "cut") {
        assert.deepEqual([turn.is_error, turn.timed_out, turn.aborted, turn.session_id], [true, true, false, "s-1"], label);
        assert.equal(turn.error, "no output for 15 minutes (no result event in the transcript)", label);
      } else {
        assert.deepEqual([turn.is_error, turn.timed_out, turn.aborted, turn.error], [true, undefined, true, "stopped (no result event in the transcript)"], label);
      }
      if (closesOn.length > 0) continue;
      child.writes({ type: "result", subtype: "success", is_error: false, session_id: "s-1", result: "late", modelUsage: {} });
      child.exits(0);
      await new Promise(setImmediate);
      assert.equal(fs.readFileSync(transcriptPath, "utf8"), `${JSON.stringify(init)}\n`, label);
    }
  }
});

test("[REQ-idd-031] a failed transcript replacement reports the original error without reading a stale or missing turn", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const previous = JSON.stringify({ type: "result", session_id: "old", result: "stale", total_cost_usd: 2 });
  const prior = path.join(dir, "prior.jsonl");
  fs.writeFileSync(prior, previous);
  const failure = new Error("cannot publish transcript");
  t.mock.method(fs, "renameSync", () => { throw failure; });
  const processes = [];
  const host = createClaudeHost({ resolveExecutable: () => "host", run: simulated(simulatedClock(), processes) });
  for (const transcriptPath of [prior, path.join(dir, "missing.jsonl")]) {
    const running = host.turn({ cwd: dir, prompt: "Fix it.", transcriptPath });
    processes.at(-1).writes({ type: "result", session_id: "new", result: "done" });
    processes.at(-1).exits(0);
    const turn = await running;
    assert.deepEqual([turn.is_error, turn.error], [true, failure.message]);
    assert.ok(!turn.session_id && !turn.final_text && !turn.cost_usd);
  }
  assert.equal(fs.readFileSync(prior, "utf8"), previous);
  assert.deepEqual(fs.readdirSync(dir), ["prior.jsonl"]);
});

test("[REQ-idd-031] a Claude turn reports its transcript, and a stopped or failed process as an error", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const result = { type: "result", subtype: "success", is_error: false, session_id: "s-9", result: "done", total_cost_usd: 0.25, num_turns: 3, modelUsage: {} };
  const calls = [];
  const fake = (outcome) => async (options) => {
    calls.push(options);
    fs.writeFileSync(options.stdoutPath, `${JSON.stringify(result)}\n`);
    return { code: 0, error: null, timedOut: false, aborted: false, stderr: "", wall_ms: 5, ...outcome };
  };
  const host = createClaudeHost({ model: "haiku", baseEnv: { PATH: "/bin", OSPEC_AUTO_RUN: "auto-1" }, resolveExecutable: () => "/usr/bin/claude", run: fake({}) });
  const turn = await host.turn({ cwd: dir, prompt: "Fix it.", sessionId: "s-9", transcriptPath: path.join(dir, "t", "1.jsonl") });
  assert.deepEqual([turn.session_id, turn.cost_usd, turn.is_error, turn.aborted], ["s-9", 0.25, false, false]);
  assert.deepEqual([calls[0].executable, calls[0].input, calls[0].env], ["/usr/bin/claude", "Fix it.", { PATH: "/bin" }]);
  assert.ok(calls[0].args.includes("--resume"));
  assert.equal(host.resumeCommand("s-9"), "claude --resume s-9");

  const stopped = await createClaudeHost({ resolveExecutable: () => "claude", run: fake({ aborted: true, code: null }) }).turn({ cwd: dir, prompt: "x", transcriptPath: path.join(dir, "2.jsonl") });
  assert.deepEqual([stopped.is_error, stopped.error, stopped.aborted], [true, "stopped", true]);
  const failed = await createClaudeHost({ resolveExecutable: () => "claude", run: fake({ code: 1, stderr: "not logged in\n" }) }).turn({ cwd: dir, prompt: "x", transcriptPath: path.join(dir, "3.jsonl") });
  assert.deepEqual([failed.is_error, failed.error, failed.timed_out], [true, "exit 1: not logged in", undefined]);
  assert.equal(stopped.timed_out, undefined);
  assert.equal(turn.timed_out, undefined);
  assert.throws(() => createClaudeHost({ resolveExecutable: () => { throw new Error("claude CLI not found on PATH"); } }).resolve(), /not found/);
});
