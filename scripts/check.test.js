"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { main, generateTarget, runStep, claudeCliAvailable, listTestFiles, releaseChanges, RELEASE_PATHS, RELEASE_TESTS, SERIAL_TESTS } = require("./check.js");

const ROOT = path.resolve(__dirname, "..");
const [CODEX_SHELL, LAUNCHER] = ["scripts/configure/codex-hook-shell.test.js", "scripts/hooks/ospec-hooks-launch.test.js"];
const TEST_FILES = ["scripts/a.test.js", CODEX_SHELL, "scripts/configure/b.test.js", LAUNCHER, "tests/c.test.js"];
const PARALLEL = ["scripts/a.test.js", "scripts/configure/b.test.js", "tests/c.test.js"];
const SERIAL = [CODEX_SHELL, LAUNCHER];

const REPORT = "--test-reporter-destination=";
const PASSING = { tests: 2, pass: 2, fail: 0, skipped: 0 };

// A runStep double: it records each step without the reporter flags and, for a
// node --test run, writes to its TAP report what `report(name)` returns, the
// summary of PASSING by default.
function recordSteps(steps, report = () => tapSummary(PASSING)) {
  return (name, args, options) => {
    const destination = args.find((arg) => arg.startsWith(REPORT) && arg !== `${REPORT}stdout`);
    steps.push({ name, args: args.filter((arg) => !arg.startsWith("--test-reporter")), ...(options ? { options } : {}) });
    if (destination) fs.writeFileSync(destination.slice(REPORT.length), report(name));
  };
}

function tapSummary(counts) {
  return `TAP version 13\n# tests 99\n${Object.entries(counts).map(([key, value]) => `# ${key} ${value}`).join("\n")}\n# duration_ms 1\n`;
}

test("runStep isolates personal Git excludes only for test repositories", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-check-ignore-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ignore = path.join(dir, "personal");
  fs.writeFileSync(ignore, "idd/\nopenspec/\n");
  fs.writeFileSync(path.join(dir, ".gitignore"), "private/\n");
  const env = { ...process.env, GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "core.excludesFile",
    GIT_CONFIG_VALUE_0: ignore, GIT_CONFIG_KEY_1: "user.name", GIT_CONFIG_VALUE_1: "Fixture" };
  const git = (settings, ...args) => require("node:child_process").execFileSync("git", args, {
    cwd: dir, env: settings, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  }).trim().split(/\r?\n/);
  git(env, "init", "-q");
  const ignored = settings => git(settings, "check-ignore", "--no-index", "idd/config.yaml", "openspec/config.yaml", "private/file");
  const personal = ["idd/config.yaml", "openspec/config.yaml", "private/file"];
  assert.deepEqual(ignored(env), personal);
  let child;
  const spawnSync = (bin, args, opts) => { child = opts.env || env; return { status: 0 }; };
  runStep("test", ["--test"], { spawnSync, env });
  assert.deepEqual(ignored(child), ["private/file"]);
  for (const file of personal) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), "");
  }
  git(child, "add", "-A");
  assert.deepEqual(git(child, "ls-files", "idd", "openspec"), personal.slice(0, 2));
  assert.deepEqual(git(child, "config", "user.name"), ["Fixture"]);
  assert.deepEqual(ignored(env), personal);
  runStep("generate", ["scripts/configure/cli.js"], { spawnSync, env });
  assert.deepEqual(ignored(child), personal);
});

test("runStep throws a clear error when spawnSync cannot start", () => {
  const stdout = [];
  const stderr = [];

  assert.throws(
    () => runStep("Native Node tests", ["--test"], {
      spawnSync: () => ({ error: new Error("boom") }),
      stdout: { write: (text) => stdout.push(text) },
      stderr: { write: (text) => stderr.push(text) },
    }),
    /Native Node tests failed to start: boom/
  );

  assert.match(stderr.join(""), /failed to start: boom/);
});

test("runStep throws a clear error when the child exits non-zero", () => {
  const stdout = [];
  const stderr = [];

  assert.throws(
    () => runStep("Native Node tests", ["--test"], {
      spawnSync: () => ({ status: 17 }),
      stdout: { write: (text) => stdout.push(text) },
      stderr: { write: (text) => stderr.push(text) },
    }),
    /Native Node tests failed with exit code 17/
  );

  assert.match(stdout.join(""), /==> Native Node tests/);
  assert.match(stderr.join(""), /failed with exit code 17/);
});

test("generateTarget removes its temp directory when generation fails", () => {
  const removed = [];

  assert.throws(
    () => generateTarget("codex", true, {
      fs: {
        mkdtempSync: () => "C:/tmp/ospec-codex-123",
        rmSync: (dir, options) => removed.push({ dir, options }),
      },
      os: { tmpdir: () => "C:/tmp" },
      path,
      runStep: () => {
        throw new Error("synthetic failure");
      },
    }),
    /synthetic failure/
  );

  assert.deepEqual(removed, [{ dir: "C:/tmp/ospec-codex-123", options: { recursive: true, force: true } }]);
});

test("main includes cursor and skips claude validation when the claude CLI is unavailable", () => {
  const generated = [];
  const steps = [];
  const stdout = [];
  let exitCode;

  main({
    listTestFiles: () => TEST_FILES,
    serialTests: SERIAL,
    runStep: recordSteps(steps),
    claudeCliAvailable: () => false,
    generateTarget: (target, validate) => generated.push({ target, validate }),
    process: {
      stdout: { write: (text) => stdout.push(text) },
      stderr: { write: () => {} },
      exit: (code) => {
        exitCode = code;
      },
    },
  });

  assert.equal(exitCode, undefined);
  assert.deepEqual(steps, [
    { name: "Native Node tests", args: ["--test", ...PARALLEL] },
    { name: "Native Node tests, one file at a time", args: ["--test", "--test-concurrency=1", CODEX_SHELL, LAUNCHER] },
  ]);
  assert.deepEqual(generated, [
    { target: "claude", validate: false },
    { target: "vscode", validate: true },
    { target: "github-copilot", validate: true },
    { target: "opencode", validate: true },
    { target: "codex", validate: true },
    { target: "cursor", validate: true },
    { target: "antigravity", validate: true },
  ]);
  assert.match(stdout.join(""), /claude CLI not found/);
  assert.doesNotMatch(stdout.join(""), /Python/);
});

function runSharded(argv, files = TEST_FILES, serialTests = SERIAL, { platform, spawnSync } = {}) {
  const steps = [];
  const generated = [];
  const stdout = [];
  const stderr = [];
  let exitCode;
  main({
    argv,
    spawnSync,
    listTestFiles: () => files,
    serialTests,
    runStep: recordSteps(steps),
    claudeCliAvailable: () => false,
    generateTarget: (target) => generated.push(target),
    process: {
      platform,
      stdout: { write: (text) => stdout.push(text) },
      stderr: { write: (text) => stderr.push(text) },
      exit: (code) => {
        exitCode = code;
      },
    },
  });
  return { steps, generated, stdout: stdout.join(""), stderr: stderr.join(""), exitCode };
}

function runLinux(argv, spawnSync) {
  return runSharded(argv, TEST_FILES, SERIAL, { platform: "linux", spawnSync });
}

test("Linux stdin errors stop the battery before tests even with exit zero or echoed input", () => {
  for (const code of ["EPERM", "ETIMEDOUT"]) {
    const spawn = (_, args, options) => {
      if (code === "EPERM") return { status: 0, error: { code } };
      if (options.input === undefined) return { status: 0 };
      return { status: null, error: { code }, stdout: options.input };
    };
    for (const argv of [[], ["--probe-stdin"]]) {
      const result = runLinux(argv, spawn);
      assert.deepEqual(result.steps, []);
      assert.deepEqual(result.generated, []);
      assert.equal(result.exitCode, 1);
      assert.match(result.stderr, new RegExp("stdin.*" + code + ".*main session"));
    }
  }
});

test("Linux stdin probes are bounded and passing them alone reports no tests", () => {
  const inputs = [];
  const spawn = (_, args, options) => {
    assert.ok(options.timeout > 0 && options.timeout <= 3000);
    assert.equal(options.killSignal, "SIGKILL");
    inputs.push(options.input);
    return { status: 0, stdout: options.input };
  };
  const probe = runLinux(["--probe-stdin"], spawn);
  assert.equal(probe.exitCode, undefined, probe.stderr);
  assert.equal(inputs.length, 2);
  assert.equal(inputs[0], undefined);
  assert.ok(inputs[1]);
  assert.deepEqual(probe.steps, []);
  assert.deepEqual(probe.generated, []);
  assert.doesNotMatch(probe.stdout, /tests|passed/i);
  const full = runLinux([], spawn);
  assert.equal(full.exitCode, undefined, full.stderr);
  assert.equal(full.steps.length, 2);
  assert.equal(full.generated.length, 7);
  assert.equal(runLinux(["--probe-stdin", "--shard", "1/2"], spawn).exitCode, 1);
});

test("--shard runs one shard of the Node tests and generates the targets only on the first", () => {
  const first = runSharded(["--shard", "1/2"]);
  assert.equal(first.exitCode, undefined);
  assert.deepEqual(first.steps, [
    { name: "Native Node tests (shard 1/2)", args: ["--test", "--test-shard=1/2", ...PARALLEL] },
    { name: "Native Node tests, one file at a time (shard 1/2)", args: ["--test", "--test-concurrency=1", CODEX_SHELL] },
  ]);
  assert.equal(first.generated.length, 7);

  const second = runSharded(["--shard=2/2"]);
  assert.equal(second.exitCode, undefined);
  assert.deepEqual(second.steps, [
    { name: "Native Node tests (shard 2/2)", args: ["--test", "--test-shard=2/2", ...PARALLEL] },
    { name: "Native Node tests, one file at a time (shard 2/2)", args: ["--test", "--test-concurrency=1", LAUNCHER] },
  ]);
  assert.deepEqual(second.generated, []);
  assert.match(second.stdout, /targets are generated by shard 1\/2/);
});

// E1.30: a test bound to a real deadline (the hook launcher's 4 s, a spawn's
// own timeout) missed it under the contention of the parallel suite. Those run
// after it, one file at a time, each on one shard.
test("the deadline-bound tests leave the parallel phase and run after it, one file at a time, each on one shard", () => {
  assert.deepEqual([CODEX_SHELL, LAUNCHER].filter((file) => !SERIAL_TESTS.includes(file)), []);
  const shards = [1, 2, 3].map((index) => runSharded(["--shard", `${index}/3`]));
  for (const [at, run] of shards.entries()) {
    assert.equal(run.exitCode, undefined);
    assert.deepEqual(run.steps[0].args, ["--test", `--test-shard=${at + 1}/3`, ...PARALLEL]);
  }
  assert.deepEqual(shards.map((run) => run.steps.slice(1).map((step) => step.args)), [
    [["--test", "--test-concurrency=1", CODEX_SHELL]],
    [["--test", "--test-concurrency=1", LAUNCHER]],
    [],
  ]);
});

for (const file of [
  "scripts/hooks/pre-tool-use-auto.test.js",
  "scripts/configure/codex-marketplace.test.js",
  "scripts/configure/codex-plugin-runtime.test.js",
  "scripts/lib/target-profiles/opencode-plugin.test.js",
  "scripts/hooks/pre-tool-use-auto-antigravity.test.js",
  "scripts/hooks/pre-tool-use-auto-cursor.test.js",
]) {
  test(`${file} runs once in the serial phase across four Windows shards`, () => {
    const files = listTestFiles();
    let count = 0;
    for (const index of [1, 2, 3, 4]) {
      const run = runSharded(["--shard", `${index}/4`], files, SERIAL_TESTS);
      assert.equal(run.exitCode, undefined, run.stderr);
      for (const { args } of run.steps) {
        if (!args.includes(file)) continue;
        assert.ok(args.includes("--test-concurrency=1"), `${file} ran in parallel`);
        count += args.filter((arg) => arg === file).length;
      }
    }
    assert.equal(count, 1);
  });
}

// The bench browser checks give a page 15 s to load (LOAD_TIMEOUT_MS of
// scripts/evals/bench/browser.js), a deadline the scan below cannot see: in the
// parallel phase of PR #519, receta-spa missed it on a Windows runner.
test("the deadline-bound tests include the bench browser checks, whose pages have 15 s to load", () => {
  assert.ok(SERIAL_TESTS.includes("scripts/evals/bench/checks-greenfield.test.js"), "add it to SERIAL_TESTS in scripts/check.js");
});

test("only plain Linux checks move the four Windows contention fixtures, exactly once", () => {
  const files = listTestFiles();
  const moved = [
    "scripts/configure/install-codex-env-isolation.test.js",
    "scripts/lib/auto-host-antigravity.test.js",
    "scripts/lib/idd-store.test.js",
    "scripts/hooks/lib/idd-nudge.test.js",
  ];
  const spawnSync = (_, args, options) => ({ status: 0, stdout: options.input });
  for (const platform of ["linux", "win32", "darwin"]) {
    const run = runSharded([], files, null, { platform, spawnSync });
    assert.equal(run.exitCode, undefined, run.stderr);
    const serial = SERIAL_TESTS.filter(file => platform !== "linux" || !moved.includes(file));
    assert.deepEqual(run.steps.map(step => step.args), [
      ["--test", ...files.filter(file => !serial.includes(file))],
      ["--test", "--test-concurrency=1", ...serial],
    ]);
    for (let i = 0; i < 4; i++) {
      const shard = runSharded(["--shard", (i + 1) + "/4"], files, null, { platform, spawnSync });
      assert.deepEqual(shard.steps.map(step => step.args), [
        ["--test", "--test-shard=" + (i + 1) + "/4", ...files.filter(file => !SERIAL_TESTS.includes(file))],
        ["--test", "--test-concurrency=1", ...SERIAL_TESTS.filter((_, j) => j % 4 === i)],
      ]);
    }
  }
});

// A test that holds work to a wall-clock budget belongs to SERIAL_TESTS: in the
// parallel phase of PR #519, REQ-lifecycle-kernel-035 took 2.2 s against its
// 1 s on a Windows runner. A budget measured with Date.now is not caught.
test("every test file that measures wall time runs in the serial phase", () => {
  const root = path.join(__dirname, "..");
  const timed = listTestFiles(root).filter((file) => /process\.hrtime|performance\.now\(/.test(fs.readFileSync(path.join(root, file), "utf8")));
  const linux = runSharded([], listTestFiles(root), null, {
    platform: "linux", spawnSync: (_, args, options) => ({ status: 0, stdout: options.input }),
  });
  assert.deepEqual(timed.filter(file => !linux.steps[1].args.includes(file)), []);
  assert.ok(timed.length > 0, "the scan finds the timed tests");
  assert.deepEqual(timed.filter((file) => !SERIAL_TESTS.includes(file)), [], "add them to SERIAL_TESTS in scripts/check.js");
});

test("a deadline-bound test that no longer exists fails the check before running anything", () => {
  const result = runSharded([], TEST_FILES.filter((file) => file !== LAUNCHER));
  assert.equal(result.exitCode, 1);
  assert.deepEqual(result.steps, []);
  assert.deepEqual(result.generated, []);
  assert.match(result.stderr, /Check failed: the deadline-bound test scripts\/hooks\/ospec-hooks-launch\.test\.js does not exist/);
});

// check.js passes the files explicitly to keep SERIAL_TESTS out of the
// parallel phase: they must be the ones `node --test` would find with the
// patterns it ran before, or a test file would silently leave CI.
test("listTestFiles finds the *.test.js files under scripts and tests, without node_modules or dot entries, sorted", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "check-list-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of ["scripts/z.test.js", "scripts/a/b.test.js", "scripts/a/b.js", "scripts/a/test.js", "scripts/.runs/x.test.js",
    "scripts/node_modules/m.test.js", "scripts/.hidden.test.js", "tests/integration/i.test.js", "other/o.test.js"]) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), "");
  }
  assert.deepEqual(listTestFiles(root), ["scripts/a/b.test.js", "scripts/z.test.js", "tests/integration/i.test.js"]);
});

test("listTestFiles lists the repository's tests as the glob of node --test does", { skip: typeof fs.globSync !== "function" && "fs.globSync unavailable" }, () => {
  const root = path.join(__dirname, "..");
  const globbed = fs.globSync(["scripts/**/*.test.js", "tests/**/*.test.js"], { cwd: root }).map((file) => file.split(path.sep).join("/"));
  assert.deepEqual(listTestFiles(root), globbed.sort());
});

for (const shard of ["0/2", "3/2", "1/0", "a/b", "1", "", "1/2/3"]) {
  test(`--shard rejects ${JSON.stringify(shard)} before running anything`, () => {
    const result = runSharded(["--shard", shard]);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.steps, []);
    assert.deepEqual(result.generated, []);
    assert.match(result.stderr, /Check failed: --shard expects <index>\/<total> with 1 <= index <= total/);
  });
}

test("main reports generation failures and exits with status 1", () => {
  const stderr = [];
  let exitCode;

  main({
    runStep: recordSteps([]),
    claudeCliAvailable: () => true,
    generateTarget: (target) => {
      if (target === "codex") {
        throw new Error("codex exploded");
      }
    },
    process: {
      stdout: { write: () => {} },
      stderr: { write: (text) => stderr.push(text) },
      exit: (code) => {
        exitCode = code;
      },
    },
  });

  assert.equal(exitCode, 1);
  assert.match(stderr.join(""), /Check failed: codex exploded/);
});

function withPlatform(platform, fn) {
  const original = process.platform;
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
  try {
    fn();
  } finally {
    Object.defineProperty(process, "platform", { value: original, configurable: true });
  }
}

test("claudeCliAvailable rejects a WSL interop binary resolved under /mnt", () => {
  withPlatform("linux", () => {
    assert.equal(
      claudeCliAvailable({
        resolveClaudeBin: () => "/mnt/c/Program Files/nodejs/claude",
        spawnCliSync: () => ({ error: undefined, status: 0 }),
      }),
      false,
    );
  });
});

test("claudeCliAvailable returns false when no claude binary can be resolved", () => {
  assert.equal(
    claudeCliAvailable({
      resolveClaudeBin: () => null,
      spawnCliSync: () => ({ error: new Error("ENOENT") }),
    }),
    false,
  );
});

test("claudeCliAvailable keeps the --version probe for a usable native binary", () => {
  assert.equal(
    claudeCliAvailable({
      resolveClaudeBin: () => "/usr/bin/claude",
      spawnCliSync: () => ({ error: undefined, status: 0 }),
    }),
    true,
  );
});

for (const resolved of ["/usr/bin/claude", "C:/Users/test/WinGet/Claude/claude.exe"]) {
  test(`claudeCliAvailable probes the resolved binary ${resolved}`, () => {
    const calls = [];
    assert.equal(claudeCliAvailable({
      resolveClaudeBin: () => resolved,
      spawnCliSync: (bin, args, options) => {
        calls.push({ bin, args, options });
        return bin === resolved ? { status: 0 } : { error: new Error("ENOENT") };
      },
    }), true);
    assert.deepEqual(calls, [{ bin: resolved, args: ["--version"], options: { stdio: "ignore" } }]);
  });
}

test("claudeCliAvailable delegates the probe to spawnCliSync (Windows .cmd shims route through cmd.exe there)", () => {
  const calls = [];
  assert.equal(claudeCliAvailable({
    resolveClaudeBin: () => "C:/Program Files/nodejs/claude.cmd",
    spawnCliSync: (bin, args, options) => {
      calls.push({ bin, args, options });
      return { status: 0 };
    },
  }), true);
  assert.deepEqual(calls, [{ bin: "C:/Program Files/nodejs/claude.cmd", args: ["--version"], options: { stdio: "ignore" } }]);
});

for (const probe of [{ status: 1 }, { status: null, signal: "SIGTERM" }, { error: new Error("ENOENT") }]) {
  test(`claudeCliAvailable rejects an unsuccessful version probe (${probe.status ?? probe.error?.message ?? probe.signal})`, () => {
    assert.equal(claudeCliAvailable({
      resolveClaudeBin: () => "/usr/bin/claude",
      spawnCliSync: () => probe,
    }), false);
  });
}

test("main delegates to runStagedChecks when --staged flag is passed", () => {
  let stagedChecksCalled = false;
  let fullSuiteCalled = false;
  const stdout = [];

  main({
    argv: ["--staged"],
    runStagedChecks: () => {
      stagedChecksCalled = true;
    },
    runStep: () => {
      fullSuiteCalled = true;
    },
    process: {
      stdout: { write: (text) => stdout.push(text) },
      stderr: { write: () => {} },
      exit: () => {},
    },
  });

  assert.equal(stagedChecksCalled, true);
  assert.equal(fullSuiteCalled, false);
  assert.match(stdout.join(""), /All staged checks passed/);
});

test("main passes --index to runStagedChecks as an absolute path, and rejects it without a value", () => {
  const quiet = { stdout: { write: () => {} }, stderr: { write: () => {} }, exit: () => {} };
  let options = null;
  main({
    argv: ["--staged", "--index", ".git/index.lock"],
    claudeCliAvailable: () => false,
    runStagedChecks: (received) => {
      options = received;
    },
    process: quiet,
  });
  assert.equal(options.indexFile, path.resolve(".git/index.lock"));

  main({ argv: ["--staged"], claudeCliAvailable: () => false, runStagedChecks: (received) => { options = received; }, process: quiet });
  assert.equal(options.indexFile, undefined);

  const stderr = [];
  let exitCode;
  main({
    argv: ["--staged", "--index"],
    claudeCliAvailable: () => false,
    runStagedChecks: () => assert.fail("must not run without an index path"),
    process: { ...quiet, stderr: { write: (text) => stderr.push(text) }, exit: (code) => { exitCode = code; } },
  });
  assert.equal(exitCode, 1);
  assert.match(stderr.join(""), /--index expects the path of a git index/);
});

test("main catches runStagedChecks failure and exits 1", () => {
  const stderr = [];
  let exitCode;

  main({
    argv: ["--staged"],
    runStagedChecks: () => {
      throw new Error("Syntax error in staged files");
    },
    process: {
      stdout: { write: () => {} },
      stderr: { write: (text) => stderr.push(text) },
      exit: (code) => {
        exitCode = code;
      },
    },
  });

  assert.equal(exitCode, 1);
  assert.match(stderr.join(""), /Check failed: Syntax error in staged files/);
});

// #606: the figures «Verificación directa» quotes. check.js ends with the
// counts of its two Node phases summed, and ospec records them from the tail
// of the output it keeps, the last 20 lines (scripts/lib/idd-exec.js).
test("check.js ends with the counts of both Node phases summed, which ospec records as the run's", () => {
  const { testCounts } = require("./lib/idd-facts.js");
  const phases = { "Native Node tests": { tests: 10, pass: 9, fail: 0, skipped: 1 }, "Native Node tests, one file at a time": { tests: 5, pass: 3, fail: 0, skipped: 2 } };
  const stdout = [];
  let exitCode;
  main({
    listTestFiles: () => TEST_FILES,
    serialTests: SERIAL,
    runStep: recordSteps([], (name) => tapSummary(phases[name])),
    claudeCliAvailable: () => false,
    generateTarget: () => stdout.push("\n==> Generate\nvalid\n"),
    process: { stdout: { write: (text) => stdout.push(text) }, stderr: { write: () => {} }, exit: (code) => { exitCode = code; } },
  });
  assert.equal(exitCode, undefined);
  const lines = stdout.join("").replace(/\n+$/, "").split("\n");
  assert.deepEqual(lines.slice(-7), ["==> Native Node tests, summed over its phases", "ℹ tests 15", "ℹ pass 12", "ℹ fail 0", "ℹ skipped 3", "", "All checks passed."]);
  assert.deepEqual(testCounts(lines.slice(-20)), { tests: 15, tests_passed: 12, tests_skipped: 3 });
});

function failingStep(steps, tap) {
  const record = recordSteps(steps, () => tap);
  return (name, args, options) => {
    record(name, args, options);
    throw new Error(`${name} failed with exit code 1`);
  };
}

test("a failing Node phase names the test files that failed, and a phase without a summary fails the check", () => {
  const failed = [
    "TAP version 13",
    "# Subtest: outer",
    "    not ok 1 - inner",
    "      ---",
    `      location: '${path.join(ROOT, "scripts", "a.test.js")}:3:33'`,
    "      ...",
    "not ok 1 - outer",
    "  ---",
    `  location: '${path.join(ROOT, "scripts", "a.test.js")}:3:1'`,
    "  ...",
    "ok 2 - fine",
    "  ---",
    `  location: '${path.join(ROOT, "tests", "c.test.js")}:1:1'`,
    "  ...",
    "not ok 3 - tests/c.test.js",
    "  ---",
    `  location: '${path.join(ROOT, "tests", "c.test.js")}:1:1'`,
    "  ...",
    "# tests 3",
  ].join("\n");
  const run = (runStepDouble) => {
    const stderr = [];
    let exitCode;
    main({
      listTestFiles: () => TEST_FILES,
      serialTests: SERIAL,
      runStep: runStepDouble,
      claudeCliAvailable: () => false,
      generateTarget: () => assert.fail("nothing is generated after a failing phase"),
      process: { stdout: { write: () => {} }, stderr: { write: (text) => stderr.push(text) }, exit: (code) => { exitCode = code; } },
    });
    return { exitCode, stderr: stderr.join("") };
  };
  const failing = run(failingStep([], failed));
  assert.equal(failing.exitCode, 1);
  assert.match(failing.stderr, /Check failed: Native Node tests failed with exit code 1 in scripts\/a\.test\.js, tests\/c\.test\.js\n/);
  const silent = run(recordSteps([], () => "TAP version 13\n# tests 2\n"));
  assert.equal(silent.exitCode, 1);
  assert.match(silent.stderr, /Check failed: Native Node tests reported no test summary/);
});

// #606: the release commit only writes RELEASE_PATHS. When nothing else
// changed since the tree the check evidence covers, only the tests that read
// them run; anything else asks for the whole battery and runs nothing.
const TREE = "a".repeat(40);
const RELEASE = ["scripts/manifest-sync.test.js", LAUNCHER, "tests/c.test.js"];

function runRelease(argv, { changes = { committed: ["package.json", "CHANGELOG.md"], uncommitted: [] }, report, files = [...TEST_FILES, "scripts/manifest-sync.test.js"] } = {}) {
  const steps = [];
  const generated = [];
  const stdout = [];
  const stderr = [];
  const trees = [];
  let exitCode;
  main({
    argv,
    listTestFiles: () => files,
    serialTests: SERIAL,
    releaseTests: RELEASE,
    releaseChanges: (tree) => {
      trees.push(tree);
      if (changes instanceof Error) throw changes;
      return changes;
    },
    runStep: report === "fails" ? failingStep(steps, `not ok 1 - x\n  ---\n  location: '${path.join(ROOT, "scripts", "manifest-sync.test.js")}:9:1'\n`) : recordSteps(steps),
    claudeCliAvailable: () => assert.fail("a release check validates no target"),
    generateTarget: (target) => generated.push(target),
    process: { stdout: { write: (text) => stdout.push(text) }, stderr: { write: (text) => stderr.push(text) }, exit: (code) => { exitCode = code; } },
  });
  return { steps, generated, trees, stdout: stdout.join(""), stderr: stderr.join(""), exitCode };
}

test("--release runs only the release tests when only the release paths changed since the tree", () => {
  const result = runRelease(["--release", TREE, "--shard", "2/2"]);
  assert.equal(result.exitCode, undefined, result.stderr);
  assert.deepEqual(result.trees, [TREE]);
  assert.deepEqual(result.steps, [
    { name: "Release tests", args: ["--test", "scripts/manifest-sync.test.js", "tests/c.test.js"] },
    { name: "Release tests, one file at a time", args: ["--test", "--test-concurrency=1", LAUNCHER] },
  ]);
  assert.deepEqual(result.generated, []);
  assert.match(result.stdout, /changed since a{40}: package\.json, CHANGELOG\.md\n/);
  assert.match(result.stdout, /==> Release tests, summed over its phases\nℹ tests 4\nℹ pass 4\nℹ fail 0\nℹ skipped 0\n\nRelease checks passed\.\n$/);
});

test("--release fails and asks for the whole battery when a path outside the release changed, HEAD lacks a change, or the tree is unknown", () => {
  const cases = [
    [{ committed: ["package.json", "scripts/check.js", "docs/x.md"], uncommitted: [] }, /Check failed: scripts\/check\.js, docs\/x\.md changed since a{40}, and the release commit writes none of them\n/],
    [{ committed: ["package.json"], uncommitted: ["CHANGELOG.md"] }, /Check failed: CHANGELOG\.md differ from HEAD, and the push sends HEAD: commit or restore them\n/],
    [new Error(`${TREE} is not a tree of this repository: pass the one ospec close printed`), /Check failed: a{40} is not a tree of this repository/],
  ];
  for (const [changes, message] of cases) {
    const result = runRelease(["--release", TREE], { changes });
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.steps, []);
    assert.match(result.stderr, message);
    assert.match(result.stderr, /Run the whole battery before the push: node scripts\/check\.js\n$/);
  }
});

test("--release names the release test that fails, and a missing one, and asks for the whole battery", () => {
  const failing = runRelease(["--release", TREE], { report: "fails" });
  assert.equal(failing.exitCode, 1);
  assert.equal(failing.steps.length, 1, "the serial phase does not run after a failure");
  assert.match(failing.stderr, /Check failed: Release tests failed with exit code 1 in scripts\/manifest-sync\.test\.js\nRun the whole battery before the push: node scripts\/check\.js\n$/);

  const missing = runRelease(["--release", TREE], { files: TEST_FILES });
  assert.equal(missing.exitCode, 1);
  assert.deepEqual(missing.steps, []);
  assert.match(missing.stderr, /Check failed: the release test scripts\/manifest-sync\.test\.js does not exist: update RELEASE_TESTS in scripts\/check\.js/);

  const bare = runRelease(["--release"]);
  assert.equal(bare.exitCode, 1);
  assert.deepEqual(bare.trees, []);
  assert.match(bare.stderr, /Check failed: --release expects the tree ospec close printed/);
});

function gitRepo(t) {
  const { spawnSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "check-release-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  git("init", "-q");
  git("config", "user.email", "check@example.com");
  git("config", "user.name", "check");
  git("config", "commit.gpgsign", "false");
  return { root, git, write };
}

test("releaseChanges lists what changed between the tree and HEAD, renames as both paths, and what HEAD lacks", (t) => {
  const { root, git, write } = gitRepo(t);
  write("package.json", '{"version":"1.0.0"}\n');
  write("src/old.js", "1\n");
  write("src/a.js", "1\n");
  git("add", "-A");
  git("commit", "-q", "--no-verify", "-m", "base");
  const tree = git("rev-parse", "HEAD^{tree}").trim();
  assert.deepEqual(releaseChanges(tree, { cwd: root }), { committed: [], uncommitted: [] });

  write("package.json", '{"version":"1.1.0"}\n');
  write("CHANGELOG.md", "# Changelog\n");
  fs.mkdirSync(path.join(root, "docs"));
  git("mv", "src/old.js", "docs/new.js");
  git("add", "-A");
  git("commit", "-q", "--no-verify", "-m", "release");
  write("src/a.js", "2\n");
  assert.deepEqual(releaseChanges(tree, { cwd: root }), { committed: ["CHANGELOG.md", "docs/new.js", "package.json", "src/old.js"], uncommitted: ["src/a.js"] });

  // Only a tree of this repository, given whole, is compared: not a commit,
  // not an unknown object, and never an argument git would read as an option.
  for (const other of [git("rev-parse", "HEAD").trim(), "f".repeat(40), "--output=x", "HEAD"]) {
    assert.throws(() => releaseChanges(other, { cwd: root }), new RegExp(`^Error: ${other.replace(/[-]/g, "\\-")} is not a tree of this repository: pass the one ospec close printed$`));
  }
});

// #606: a test reads a release path from the repository itself when it
// requires one by a relative path, joins one to an anchor built from
// __dirname, or binds the repository root and names one whole in a string.
// The scan over-approximates on purpose: a test that names one beside the root
// without reading it only costs its run in the release check.
function releaseReads(file, source, root = ROOT) {
  const literal = String.raw`(?:"[^"\n]*"|'[^'\n]*'|\x60[^\x60$\n]*\x60)`;
  const strings = (text) => [...text.matchAll(new RegExp(literal, "g"))].map(([quoted]) => quoted.slice(1, -1));
  const dir = path.dirname(path.join(root, file));
  const inRepo = (absolute) => path.relative(root, absolute).split(path.sep).join("/");
  const found = new Set();
  for (const [, spec] of source.matchAll(new RegExp(String.raw`require\(\s*(${literal})\s*\)`, "g"))) {
    const [target] = strings(spec);
    if (target.startsWith(".")) found.add(inRepo(path.resolve(dir, target)));
  }
  const anchors = new Map([["__dirname", dir]]);
  for (const [, name, segments] of source.matchAll(new RegExp(String.raw`(?:const|let|var)\s+(\w+)\s*=\s*path\.(?:resolve|join)\(\s*__dirname((?:\s*,\s*${literal})*)\s*\)`, "g"))) {
    anchors.set(name, path.resolve(dir, ...strings(segments)));
  }
  for (const [, name, segments] of source.matchAll(new RegExp(String.raw`path\.(?:resolve|join)\(\s*(\w+)((?:\s*,\s*${literal})+)`, "g"))) {
    if (anchors.has(name)) found.add(inRepo(path.resolve(anchors.get(name), ...strings(segments))));
  }
  const rootBound = [...anchors.values()].includes(root);
  return RELEASE_PATHS.filter((release) => found.has(release) || (rootBound && ['"', "'", "`"].some((quote) => source.includes(`${quote}${release}${quote}`))));
}

test("the release scan finds a release path required, joined to the root or named beside it, and no fixture", () => {
  assert.deepEqual(releaseReads("scripts/configure/x.test.js", 'const { scripts } = require("../../package.json");'), ["package.json"]);
  assert.deepEqual(releaseReads("scripts/x.test.js", 'const ROOT = path.resolve(__dirname, "..");\nconst C = path.join(ROOT, "openspec", "config.yaml");'), ["openspec/config.yaml"]);
  assert.deepEqual(releaseReads("scripts/x.test.js", 'fs.readFileSync(path.join(__dirname, "..", "docs", "roadmaps", "harness-evolution.md"));'), ["docs/roadmaps/harness-evolution.md"]);
  assert.deepEqual(releaseReads("scripts/lib/x.test.js", 'const ROOT = path.resolve(__dirname, "../..");\nfor (const rel of [".claude-plugin/plugin.json", \'CHANGELOG.md\']) read(path.join(ROOT, rel));'), [".claude-plugin/plugin.json", "CHANGELOG.md"]);
  // A fixture in a directory that is not the repository's root is none of them.
  assert.deepEqual(releaseReads("scripts/lib/x.test.js", 'fs.writeFileSync(path.join(tmp, "package.json"), "{}");\nconst x = require("./package.json");'), []);
  assert.deepEqual(releaseReads("scripts/lib/x.test.js", 'const FIXTURES = path.join(__dirname, "fixtures");\nread(path.join(FIXTURES, "package.json"));'), []);
});

test("every test that may read a path of the release commit runs in the release check, and every release test exists", () => {
  assert.deepEqual([...RELEASE_PATHS].sort(), [...RELEASE_PATHS]);
  const files = listTestFiles(ROOT);
  const readers = files.filter((file) => releaseReads(file, fs.readFileSync(path.join(ROOT, file), "utf8")).length > 0);
  assert.ok(readers.includes("scripts/manifest-sync.test.js") && readers.includes("scripts/configure/setup-scripts.test.js"), "the scan finds the readers");
  assert.deepEqual(readers.filter((file) => !RELEASE_TESTS.includes(file)), [], "add them to RELEASE_TESTS in scripts/check.js");
  assert.deepEqual(RELEASE_TESTS.filter((file) => !files.includes(file)), [], "remove them from RELEASE_TESTS in scripts/check.js");
});
