"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");

const { processAlive, requestStop, stopRequested } = require("./auto-run.js");
const { addUsage, emptyUsage, runProcess, signalProcessTree, summarizeTurn, tokenTotal } = require("./headless-session.js");

const result = {
  type: "result",
  subtype: "success",
  is_error: false,
  session_id: "s-1",
  result: "¿Qué prioridad por defecto?",
  duration_ms: 1200,
  num_turns: 3,
  total_cost_usd: 0.5,
  usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 1, cache_creation_input_tokens: 1 },
  modelUsage: {
    "claude-sonnet-5-5": { inputTokens: 10, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 40, costUSD: 0.4 },
    "claude-haiku-4-5": { inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 30, cacheCreationInputTokens: 4, costUSD: 0.1 },
  },
  subagent_stats: { spawned: 2 },
};

function jsonl(...events) {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

test("summarizeTurn sums modelUsage across models, subagents included", () => {
  const turn = summarizeTurn(jsonl({ type: "system", subtype: "init", session_id: "s-1" }, result));
  assert.equal(turn.session_id, "s-1");
  assert.equal(turn.final_text, "¿Qué prioridad por defecto?");
  assert.deepEqual(turn.usage, { input: 11, output: 22, cache_read: 330, cache_creation: 44 });
  assert.equal(turn.cost_usd, 0.5);
  assert.equal(turn.duration_ms, 1200);
  assert.equal(turn.subagents, 2);
  assert.equal(turn.is_error, false);
  assert.match(turn.sha256, /^[a-f0-9]{64}$/);
});

test("a transcript without a result event is an error turn", () => {
  const turn = summarizeTurn(jsonl({ type: "system", subtype: "init", session_id: "s-2" }, "not json"));
  assert.equal(turn.is_error, true);
  assert.equal(turn.session_id, "s-2");
  assert.deepEqual(turn.usage, emptyUsage());
  assert.match(turn.error, /no result event/);
});

test("an error result keeps its usage and reports the error", () => {
  const turn = summarizeTurn(jsonl({ ...result, is_error: true, subtype: "error_max_turns" }));
  assert.equal(turn.is_error, true);
  assert.equal(turn.error, "error_max_turns");
  assert.equal(tokenTotal(turn.usage), 407);
});

test("a 429 result means the host's usage quota is exhausted", () => {
  const limit = { ...result, is_error: true, subtype: "success", api_error_status: 429, result: "You've hit your session limit · resets 11:20am (Europe/Madrid)" };
  const turn = summarizeTurn(jsonl(limit));
  assert.equal(turn.is_error, true);
  assert.equal(turn.quota_exhausted, true);
  assert.match(turn.error, /session limit/);
  assert.equal(summarizeTurn(jsonl({ ...result, is_error: true, subtype: "error_during_execution" })).quota_exhausted, false);
});

test("[REQ-idd-031] a result of error_max_budget_usd means --max-budget-usd ended the turn", () => {
  const capped = summarizeTurn(jsonl({ ...result, is_error: true, subtype: "error_max_budget_usd", result: "", errors: ["Reached maximum budget ($0.4200)"] }));
  assert.deepEqual([capped.is_error, capped.budget_exhausted, capped.quota_exhausted, capped.error], [true, true, false, "Reached maximum budget ($0.4200)"]);
  assert.equal(summarizeTurn(jsonl(result)).budget_exhausted, false);
});

test("addUsage adds field by field", () => {
  assert.deepEqual(addUsage({ input: 1, output: 2, cache_read: 3, cache_creation: 4 }, { input: 1, output: 1, cache_read: 1, cache_creation: 1 }),
    { input: 2, output: 3, cache_read: 4, cache_creation: 5 });
});

test("[REQ-idd-031] on Windows SIGKILL kills the whole process tree with taskkill hidden", () => {
  const calls = [];
  const child = { pid: 4242, kill: (signal) => { calls.push(["kill", signal]); return true; } };
  const taskkill = (command, args, options) => {
    calls.push(["taskkill", command, args, options]);
    return { status: 0 };
  };

  signalProcessTree(child, "SIGKILL", { platform: "win32", taskkill });

  assert.deepEqual(calls, [
    ["taskkill", "taskkill", ["/pid", "4242", "/t", "/f"], { stdio: "ignore", windowsHide: true }],
    ["kill", "SIGKILL"],
  ]);
});

test("POSIX and a non-forced Windows signal only signal the child", () => {
  for (const { platform, signal } of [
    { platform: "linux", signal: "SIGKILL" },
    { platform: "darwin", signal: "SIGKILL" },
    { platform: "win32", signal: "SIGTERM" },
  ]) {
    const calls = [];
    const child = { pid: 4242, kill: (value) => { calls.push(["kill", value]); return true; } };
    signalProcessTree(child, signal, { platform, taskkill: () => assert.fail("taskkill must not run") });
    assert.deepEqual(calls, [["kill", signal]], `${platform} ${signal}`);
  }
});

// El proceso anuncia su PID y escribe dos veces antes de vencer el plazo.
// Solo adelantamos el reloj del turno. Las señales y los plazos de cierre son reales.
async function activeTurn(t, code) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-turn-"));
  const pulse = path.join(cwd, "pulse");
  const controller = new AbortController();
  let expire, child;
  const running = runProcess({
    executable: process.execPath, args: ["-e", code], cwd, input: "", timeoutMs: 30000, signal: controller.signal,
    spawn: (...args) => (child = spawn(...args)),
    timers: { clearTimeout, setTimeout(fn, ms) {
      if (ms === 30000) expire = fn;
      return setTimeout(fn, ms);
    } },
  });
  t.after(async () => {
    controller.abort();
    await running;
    fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
  });
  for (let i = 0; i < 300 && !(fs.statSync(pulse, { throwIfNoEntry: false })?.size >= 2); i++) {
    if (child.exitCode !== null) assert.fail((await running).stderr);
    await delay(50);
  }
  const pid = Number(fs.readFileSync(path.join(cwd, "pid"), "utf8"));
  assert.ok(processAlive(pid));
  t.after(() => { if (processAlive(pid)) process.kill(pid, "SIGKILL"); });
  assert.ok(fs.statSync(pulse).size >= 2);
  return { running, child, expire, controller, pid, pulse };
}

const writer = `
  const fs = require("node:fs");
  fs.writeFileSync("pid", String(process.pid));
  setInterval(() => fs.appendFileSync("pulse", "."), 30);
  setTimeout(() => process.exit(1), 60000);
`;
for (const cause of ["abort", "timeout"]) {
  for (const pipes of ["ignore", "inherit"]) {
    test(`[REQ-idd-031] [platform:auto/descendant-${cause}-${pipes}]`, { skip: process.platform !== "win32" && "requiere Windows" }, async (t) => {
      const parent = `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(writer)}],
        { stdio: "${pipes}", windowsHide: true })`;
      const { running, child, expire, controller, pid, pulse } = await activeTurn(t, parent);
      assert.notEqual(child.pid, pid);
      if (cause === "abort") controller.abort();
      else expire();
      const result = await running;
      assert.deepEqual([result.aborted, result.timedOut], [cause === "abort", cause === "timeout"]);
      for (let i = 0; i < 40 && processAlive(pid); i++) await delay(50);
      assert.equal(processAlive(pid), false, "the descendant survived its parent");
      const size = fs.statSync(pulse).size;
      await delay(150);
      assert.equal(fs.statSync(pulse).size, size);
    });
  }
}

for (const mode of ["graceful", "forced"]) {
  test(`[REQ-idd-031] [platform:auto/posix-${mode}]`, { skip: process.platform === "win32" && "requiere POSIX" }, async (t) => {
    const handler = `process.on("SIGTERM", () => { fs.writeFileSync("term", "yes"); if (${mode === "graceful"}) process.exit(0); });`;
    const { running, expire, child, pulse } = await activeTurn(t, handler + writer);
    expire();
    const result = await running;
    assert.equal(result.timedOut, true);
    assert.equal(fs.readFileSync(path.join(path.dirname(pulse), "term"), "utf8"), "yes");
    assert.deepEqual([result.code, child.signalCode], mode === "graceful" ? [0, null] : [null, "SIGKILL"]);
  });
}

test("[REQ-idd-031] [platform:auto/transcript-rename] a transcript replaces a regular file only after the output is complete", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-transcript-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stdoutPath = path.join(dir, "turn.jsonl");
  fs.writeFileSync(stdoutPath, "old");
  const run = () => runProcess({
    executable: process.execPath, args: ["-e", "require('node:fs').writeSync(1, 'new')"], input: "", stdoutPath, timeoutMs: 10000,
  });
  const failure = new Error("cannot rename transcript");
  const rename = t.mock.method(fs, "renameSync", () => { throw failure; });
  assert.equal((await run()).error, failure);
  assert.equal(fs.readFileSync(stdoutPath, "utf8"), "old");
  assert.deepEqual(fs.readdirSync(dir), ["turn.jsonl"]);
  rename.mock.restore();
  const publish = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    assert.equal(fs.readFileSync(stdoutPath, "utf8"), "old");
    assert.equal(fs.readFileSync(from, "utf8"), "new");
    publish(from, to);
  });
  assert.equal((await run()).error, null);
  assert.equal(fs.readFileSync(stdoutPath, "utf8"), "new");
  assert.deepEqual(fs.readdirSync(dir), ["turn.jsonl"]);
});

test("[REQ-idd-031] [platform:auto/transcript-write] a failed transcript write never publishes partial output", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-transcript-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stdoutPath = path.join(dir, "turn.jsonl");
  fs.writeFileSync(stdoutPath, "old");
  const failure = new Error("disk full");
  const create = fs.createWriteStream;
  t.mock.method(fs, "createWriteStream", (file, options) => {
    const stream = create(file, options);
    stream.once("open", fd => { fs.writeSync(fd, "partial"); stream.destroy(failure); });
    return stream;
  });
  const result = await runProcess({
    executable: process.execPath, args: ["-e", "require('node:fs').writeSync(1, 'new')"], input: "", stdoutPath, timeoutMs: 10000,
  });
  assert.equal(result.error, failure);
  assert.equal(fs.readFileSync(stdoutPath, "utf8"), "old");
  assert.deepEqual(fs.readdirSync(dir), ["turn.jsonl"]);
});

test("[REQ-idd-031] a transcript path that is a symbolic link is refused and the link target stays intact", async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-transcript-link-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const outside = path.join(base, "outside.txt");
  fs.writeFileSync(outside, "keep\n");
  const transcript = path.join(base, "item-1-turn-01.jsonl");
  try {
    fs.symlinkSync(outside, transcript, "file");
  } catch (error) {
    if (process.platform === "win32" && (error.code === "EPERM" || error.code === "EACCES")) {
      t.skip("symbolic links require Developer Mode or administrator privileges on Windows");
      return;
    }
    throw error;
  }

  await assert.rejects(
    runProcess({
      executable: process.execPath,
      args: ["-e", "process.stdout.write('new transcript\\n')"],
      cwd: base,
      env: process.env,
      input: "",
      stdoutPath: transcript,
      timeoutMs: 10000,
    }),
    /symbolic link/,
  );
  assert.equal(fs.readFileSync(outside, "utf8"), "keep\n");
  assert.equal(fs.lstatSync(transcript).isSymbolicLink(), true);
});

test("[REQ-idd-031] a stop request never writes through a symbolic link and regular stop requests still work", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-stop-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const outside = path.join(root, "outside.txt");
  fs.writeFileSync(outside, "keep\n");
  const dir = path.join(root, ".ospec", "auto", "auto-1");
  fs.mkdirSync(dir, { recursive: true });
  const stop = path.join(dir, "stop");
  try {
    fs.symlinkSync(outside, stop, "file");
  } catch (error) {
    if (process.platform === "win32" && (error.code === "EPERM" || error.code === "EACCES")) {
      t.skip("symbolic links require Developer Mode or administrator privileges on Windows");
      return;
    }
    throw error;
  }

  assert.throws(() => requestStop(root, "auto-1"), /symbolic link/);
  assert.equal(fs.readFileSync(outside, "utf8"), "keep\n");
  fs.rmSync(stop, { force: true });
  requestStop(root, "auto-1");
  assert.equal(stopRequested(root, "auto-1"), true);
});
