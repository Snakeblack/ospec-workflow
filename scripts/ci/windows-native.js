"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { join } = require("node:path");
const { execFile, execFileSync, spawnSync } = require("node:child_process");
const platform = require("./platform-coverage.js");
const { setTimeout: wait } = require("node:timers/promises");
const { withFileLock } = require("../lib/ospec-state.js");
const { runProcess } = require("../lib/headless-session.js");
const { requestStop, runDir } = require("../lib/auto-run.js");
const { resolveCli } = require("../lib/auto-hosts.js");

async function cases(tests) {
  const rows = [];
  for (const [id, run] of Object.entries(tests)) {
    try {
      rows.push({ id, result: "pass", detail: await run() });
    } catch (error) {
      rows.push({ id, result: "fail", detail: error.message });
    }
  }
  return rows;
}

async function locks(root) {
  const file = join(root, "owner");
  for (let round = 0; round < 4; round++) {
    let owner = null;
    const writers = [1, 2, 3].map(id => withFileLock(file, async owned => {
      assert.equal(owner, null);
      owner = id;
      const token = fs.readFileSync(file + ".lock", "utf8");
      await assert.rejects(withFileLock(file, () => {}, { retries: 0 }), /Failed to acquire/);
      await owned();
      assert.equal(fs.readFileSync(file + ".lock", "utf8"), token);
      assert.equal(owner, id);
      fs.appendFileSync(file, String(id));
      owner = null;
    }));
    await Promise.all(writers);
    assert.ok(!fs.existsSync(file + ".lock"));
    assert.deepEqual(fs.readFileSync(file, "utf8").slice(-3).split("").sort(), ["1", "2", "3"]);
  }
}

async function replacements(root, name) {
  const dir = runDir(root, name);
  fs.mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  let previous = "initial\n";
  fs.writeFileSync(file, previous);
  for (let round = 0; round < 3; round++) {
    const payloads = ["a", "b"].map(c => round + c.repeat(131072));
    const valid = value => name === "stop" ? /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z\n$/.test(value) : payloads.includes(value);
    const writers = payloads.map(async input => {
      if (name === "stop") return require("node:util").promisify(execFile)(process.execPath, [__filename, "stop", root], { timeout: 30000 });
      const result = await runProcess({ executable: process.execPath, args: ["-e", "process.stdin.pipe(process.stdout)"],
        input, stdoutPath: file, timeoutMs: 30000 });
      if (result.error) throw result.error;
      assert.equal(result.code, 0, result.stderr);
    });
    let pending = true;
    const done = Promise.allSettled(writers).then(results => { pending = false; return results; });
    while (pending) {
      const current = fs.readFileSync(file, "utf8");
      assert.ok(current === previous || valid(current), "lectura parcial");
      await wait(1);
    }
    for (const writer of await done) if (writer.status === "rejected") throw writer.reason;
    const final = fs.readFileSync(file, "utf8");
    assert.ok(final !== previous && valid(final), "reemplazo ausente o incompleto");
    assert.deepEqual(fs.readdirSync(dir), [name]);
    previous = final;
  }
}

async function volumeCases(root) {
  const rows = await cases({ lock: () => locks(root), stop: () => replacements(root, "stop"), transcript: () => replacements(root, "transcript") });
  const tap = spawnSync(process.execPath, ["--test", "--test-reporter=tap", "--test-name-pattern=\\[platform:auto/(stop|transcript)-",
    "scripts/lib/auto-run.test.js", "scripts/lib/headless-session.test.js"], {
    env: { ...process.env, TEMP: root, TMP: root, TMPDIR: root }, encoding: "utf8", timeout: 60000,
  });
  const failure = tap.status === 0 ? undefined : tap.error?.message || tap.stderr || tap.stdout || "TAP sin salida";
  return { rows: rows.concat(platform.cases(tap.stdout || "").filter(row => /^auto\/(stop|transcript)-/.test(row.id))), failure };
}

async function pathCases(win) {
  assert.match(win, /^\/mnt\/[a-z]\/.* /);
  const linux = fs.mkdtempSync("/tmp/native cli ");
  const native = join(linux, "codex"), marker = join(win, "requests");
  fs.writeFileSync(native, '#!/bin/sh\nprintf "%s\\n" "$0"\n/bin/cat\n', { mode: 0o755 });
  const check = (...dirs) => () => {
    const pathEnv = dirs.join(":");
    const launch = () => execFileSync(resolveCli("codex", { pathEnv }), [], {
      env: { PATH: pathEnv }, input: "request", encoding: "utf8", timeout: 10000,
    });
    try {
      if (dirs.length === 1) assert.throws(launch, /CLI not found on PATH/);
      else assert.equal(launch(), native + "\nrequest");
    } finally {
      assert.equal(fs.readFileSync(marker, "utf8"), "control");
    }
    return { pathEnv, executable: dirs.length === 1 ? null : native, windowsRequests: 0 };
  };
  return cases({ "windows-first": check(win, linux), "linux-first": check(linux, win), "windows-only": check(win) });
}

module.exports = { volumeCases };
if (require.main === module) {
  if (process.argv[2] === "stop") {
    for (let i = 0; i < 50; i++) requestStop(process.argv[3], "stop");
  } else pathCases(process.argv[2]).then(rows => console.log(JSON.stringify(rows)));
}
