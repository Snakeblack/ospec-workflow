"use strict";

const assert = require("node:assert/strict");
const child_process = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runPreCommit } = require("./pre-commit-hook.js");

function mockOpenspec(t, content) {
  const openspec = (file) => String(file).replaceAll("\\", "/").endsWith("openspec/config.yaml");
  t.mock.method(fs, "existsSync", (file) => openspec(file));
  t.mock.method(fs, "readFileSync", (file) => {
    if (openspec(file)) return content;
    throw new Error(`unexpected read ${file}`);
  });
}

test("check.js does not inherit the commit git context", (t) => {
  t.mock.method(process, "exit", () => {});
  let childEnv = null;
  t.mock.method(child_process, "spawnSync", (cmd, args, options) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      childEnv = options && options.env;
      return { status: 0, stdout: "", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });

  const keys = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_PREFIX",
  ];
  const previous = {};
  for (const key of keys) {
    previous[key] = process.env[key];
    process.env[key] = "hook-context";
  }
  try {
    runPreCommit();
    assert.ok(childEnv, "check.js must receive an explicit env");
    for (const key of keys) {
      assert.equal(childEnv[key], undefined, `${key} must not reach the test child`);
    }
    assert.equal(childEnv.Path || childEnv.PATH, process.env.Path || process.env.PATH);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  }
});

test("check.js receives the commit index as an absolute --index and no hook bypass", (t) => {
  t.mock.method(process, "exit", () => {});
  let checkCall = null;
  t.mock.method(child_process, "spawnSync", (cmd, args, options) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      checkCall = { args, env: options && options.env };
      return { status: 0, stdout: "", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });

  const keys = ["GIT_INDEX_FILE", "DISABLE_AGENT_SHIELD", "DISABLE_OSPEC_ATTRIBUTION_CHECK"];
  const previous = {};
  for (const key of keys) previous[key] = process.env[key];
  process.env.GIT_INDEX_FILE = path.join(".git", "index.lock");
  process.env.DISABLE_AGENT_SHIELD = "true";
  process.env.DISABLE_OSPEC_ATTRIBUTION_CHECK = "true";
  try {
    runPreCommit();
    assert.ok(checkCall, "check.js must run");
    const at = checkCall.args.indexOf("--index");
    assert.notEqual(at, -1, "check.js must receive --index");
    assert.equal(checkCall.args[at + 1], path.resolve(process.cwd(), ".git", "index.lock"));
    for (const key of keys) {
      assert.equal(checkCall.env[key], undefined, `${key} must not reach the test child`);
    }
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("without GIT_INDEX_FILE check.js runs on the default index", (t) => {
  t.mock.method(process, "exit", () => {});
  let checkArgs = null;
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      checkArgs = args;
      return { status: 0, stdout: "", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });
  const previous = process.env.GIT_INDEX_FILE;
  delete process.env.GIT_INDEX_FILE;
  try {
    runPreCommit();
    assert.deepEqual(checkArgs, ["scripts/check.js", "--staged"]);
  } finally {
    if (previous !== undefined) process.env.GIT_INDEX_FILE = previous;
  }
});

test.afterEach(() => {
  // En Node.js native test runner, los mocks se limpian automáticamente al terminar cada test si se registran a través de t.mock.
});

test("respects DISABLE_OSPEC_PRECOMMIT env bypass", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const oldEnv = process.env.DISABLE_OSPEC_PRECOMMIT;
  process.env.DISABLE_OSPEC_PRECOMMIT = "true";
  try {
    runPreCommit();
    assert.equal(exitCode, 0);
  } finally {
    if (oldEnv === undefined) {
      delete process.env.DISABLE_OSPEC_PRECOMMIT;
    } else {
      process.env.DISABLE_OSPEC_PRECOMMIT = oldEnv;
    }
  }
});

test("blocks commit when check.js fails", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // Mock spawnSync to return exit code 1 for check.js (pipe-mode shape)
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 1, stdout: "TAP output\n", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });

  // Silence console.error banner output in this test
  t.mock.method(console, "error", () => {});

  runPreCommit();
  assert.equal(exitCode, 1);
});

test("warns but continues when check.js throws external error", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // Mock spawnSync to throw an error for check.js
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { error: new Error("external command failure") };
    }
    // git diff
    return { status: 0, stdout: "" };
  });

  // Mock config reads to return empty/no strict tdd
  t.mock.method(fs, "existsSync", () => false);

  runPreCommit();
  assert.equal(exitCode, 0);
});

test("allows commit when strict_tdd is inactive, even if no tests staged", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // check.js passes
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0 };
    }
    if (cmd === "git" && args[0] === "diff") {
      return { status: 0, stdout: "internal/hooks/sessionstart.go\n" };
    }
    return { status: 0, stdout: "" };
  });

  // openspec has testing.tdd_mode: standard and a legacy strict_tdd flag, which the hook ignores
  mockOpenspec(t, "testing:\n  tdd_mode: standard\nstrict_tdd: true\n");

  runPreCommit();
  assert.equal(exitCode, 0);
});

test("allows commit when strict_tdd is active and no production files are staged", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // check.js passes, git diff shows only doc files
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0 };
    }
    if (cmd === "git" && args[0] === "diff") {
      return { status: 0, stdout: "README.md\nopenspec/config.yaml\n" };
    }
    return { status: 0, stdout: "" };
  });

  // config.yaml has testing.tdd_mode: strict
  mockOpenspec(t, "testing:\n  tdd_mode: strict\n");

  runPreCommit();
  assert.equal(exitCode, 0);
});

test("blocks commit when strict_tdd is active and production files have no tests or tasks staged", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // check.js passes, git diff shows prod files but no test/task
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0 };
    }
    if (cmd === "git" && args[0] === "diff") {
      return { status: 0, stdout: "internal/hooks/sessionstart.go\nscripts/hooks/session-start.js\n" };
    }
    return { status: 0, stdout: "" };
  });

  mockOpenspec(t, "testing:\n  tdd_mode: strict\n");

  runPreCommit();
  assert.equal(exitCode, 1);
});

test("allows commit when strict_tdd is active and production files are staged alongside a test file", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // check.js passes, git diff shows prod file AND test file
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0 };
    }
    if (cmd === "git" && args[0] === "diff") {
      return { status: 0, stdout: "internal/hooks/sessionstart.go\ninternal/hooks/sessionstart_test.go\n" };
    }
    return { status: 0, stdout: "" };
  });

  mockOpenspec(t, "testing:\n  tdd_mode: strict\n");

  runPreCommit();
  assert.equal(exitCode, 0);
});

test("allows commit when strict_tdd is active and production files are staged alongside tasks.md", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  // check.js passes, git diff shows prod file AND tasks.md
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0 };
    }
    if (cmd === "git" && args[0] === "diff") {
      return { status: 0, stdout: "internal/hooks/sessionstart.go\nopenspec/changes/git-precommit-hook/tasks.md\n" };
    }
    return { status: 0, stdout: "" };
  });

  mockOpenspec(t, "testing:\n  tdd_mode: strict\n");

  runPreCommit();
  assert.equal(exitCode, 0);
});

// Task 3.1 — GREEN guard: on success, captured stdout must NOT reach process.stdout
test("on check.js success, does not write captured stdout to process.stdout", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const writeCalls = [];
  t.mock.method(process.stdout, "write", (data) => {
    writeCalls.push(data);
    return true;
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0, stdout: "lots-of-tap-output\n", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });

  // No config.yaml → strict_tdd stays false → exits 0 cleanly
  t.mock.method(fs, "existsSync", () => false);

  runPreCommit();

  const leaked = writeCalls.some(
    (data) => typeof data === "string" && data.includes("lots-of-tap-output")
  );
  assert.ok(!leaked, "Expected captured stdout NOT to be written to process.stdout on success");
});

// Task 1.1 — RED: on failure, banner with === must appear in console.error
test("on check.js failure, emits === banner citing the reason", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const errorCalls = [];
  t.mock.method(console, "error", (...args) => {
    errorCalls.push(args);
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 1, stdout: "TAP output\n", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });

  runPreCommit();

  const hasBanner = errorCalls.some((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("==="))
  );
  assert.ok(hasBanner, "Expected at least one console.error call containing '==='");
});

// Task 1.2 — RED: on failure, captured stdout must be written to process.stdout
test("on check.js failure, writes captured stdout before exit", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const writeCalls = [];
  t.mock.method(process.stdout, "write", (data) => {
    writeCalls.push(data);
    return true;
  });

  // Silence console.error to avoid noise in test output
  t.mock.method(console, "error", () => {});

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 1, stdout: "captured-output-line\n", stderr: "" };
    }
    return { status: 0, stdout: "" };
  });

  runPreCommit();

  const hasCapture = writeCalls.some(
    (data) => typeof data === "string" && data.includes("captured-output-line")
  );
  assert.ok(hasCapture, "Expected process.stdout.write to include 'captured-output-line'");
});

test("blocks commit when sensitive file is staged (.env)", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const errorCalls = [];
  t.mock.method(console, "error", (...args) => {
    errorCalls.push(args);
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 0, stdout: ".env.production\n" };
    }
    return { status: 0, stdout: "" };
  });

  runPreCommit();
  assert.equal(exitCode, 1);

  const hasBanner = errorCalls.some((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("archivo sensible detectado"))
  );
  assert.ok(hasBanner, "Expected error banner about sensitive file");
});

test("blocks commit when file with API key secret is staged", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const errorCalls = [];
  t.mock.method(console, "error", (...args) => {
    errorCalls.push(args);
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 0, stdout: "sample.txt\n" };
    }
    if (cmd === "git" && args[0] === "show" && args[1] === ":sample.txt") {
      return { status: 0, stdout: "FAKE_" + "SECRET = 'sk-" + "x".repeat(48) + "'" };
    }
    return { status: 0, stdout: "" };
  });

  runPreCommit();
  assert.equal(exitCode, 1);

  const hasSecretBanner = errorCalls.some((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("clave secreta"))
  );
  assert.ok(hasSecretBanner, "Expected error banner about secret pattern");
});

test("respects DISABLE_AGENT_SHIELD bypass for staged sensitive file", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 0, stdout: ".env\n" };
    }
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0, stdout: "" };
    }
    return { status: 0, stdout: "" };
  });

  t.mock.method(fs, "existsSync", () => false);

  const oldEnv = process.env.DISABLE_AGENT_SHIELD;
  process.env.DISABLE_AGENT_SHIELD = "true";
  try {
    runPreCommit();
    assert.equal(exitCode, 0);
  } finally {
    if (oldEnv === undefined) {
      delete process.env.DISABLE_AGENT_SHIELD;
    } else {
      process.env.DISABLE_AGENT_SHIELD = oldEnv;
    }
  }
});

test("blocks commit when secret is staged in Git index even if file on disk is deleted or clean [REQ-agent-shield-security-001]", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const errorCalls = [];
  t.mock.method(console, "error", (...args) => {
    errorCalls.push(args);
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 0, stdout: "sample.txt\n" };
    }
    if (cmd === "git" && args[0] === "show" && args[1] === ":sample.txt") {
      return { status: 0, stdout: "FAKE_SECRET = 'sk-" + "x".repeat(48) + "'" };
    }
    return { status: 0, stdout: "" };
  });

  // Working tree has no file or has clean file
  t.mock.method(fs, "existsSync", () => false);

  runPreCommit();
  assert.equal(exitCode, 1);

  const hasSecretBanner = errorCalls.some((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("clave secreta"))
  );
  assert.ok(hasSecretBanner, "Expected error banner about secret pattern");
});

test("allows commit when secret exists in working tree but staged blob in index is clean [REQ-agent-shield-security-001]", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 0, stdout: "sample.txt\n" };
    }
    if (cmd === "git" && args[0] === "show" && args[1] === ":sample.txt") {
      return { status: 0, stdout: "const safe = 'hello world';" };
    }
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0, stdout: "" };
    }
    return { status: 0, stdout: "" };
  });

  // Working tree has a secret on disk
  t.mock.method(fs, "existsSync", () => true);
  t.mock.method(fs, "statSync", () => ({ size: 50 }));
  t.mock.method(fs, "readFileSync", () => "FAKE_SECRET = 'sk-" + "x".repeat(48) + "'");

  runPreCommit();
  assert.equal(exitCode, 0);
});

test("blocks commit and emits error banner when getStagedContent throws during secret scanning [REQ-agent-shield-security-001]", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  const errorCalls = [];
  t.mock.method(console, "error", (...args) => {
    errorCalls.push(args);
  });

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 0, stdout: "unreadable.js\n" };
    }
    if (cmd === "git" && args[0] === "show") {
      return { status: 128, stderr: "fatal: unable to read blob" };
    }
    return { status: 0, stdout: "" };
  });

  runPreCommit();
  assert.equal(exitCode, 1);

  const hasBanner = errorCalls.some((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("OSPEC-PRECOMMIT ERROR: No se pudo inspeccionar el contenido staged de unreadable.js"))
  );
  assert.ok(hasBanner, "Expected error banner about unable to inspect staged content");

  const hasBypass = errorCalls.some((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("DISABLE_AGENT_SHIELD=true"))
  );
  assert.ok(hasBypass, "Expected bypass advice in error banner");
});

test("blocks commit when git diff fails in AgentShield secret scanning [REQ-agent-shield-security-001]", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  t.mock.method(console, "error", () => {});

  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) {
      return { status: 128, stderr: "fatal: index corrupted" };
    }
    return { status: 0, stdout: "" };
  });

  runPreCommit();
  assert.equal(exitCode, 1);
});

test("IDD strict_tdd without openspec blocks a production commit that has no test", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-precommit-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "idd"));
  fs.writeFileSync(path.join(root, "idd", "config.yaml"), "strict_tdd: true\n");

  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") return { status: 0, stdout: "", stderr: "" };
    if (cmd === "git" && args.includes("diff")) return { status: 0, stdout: "internal/hooks/sessionstart.go\n" };
    return { status: 0, stdout: "" };
  });

  const previous = process.env.DISABLE_AGENT_SHIELD;
  process.env.DISABLE_AGENT_SHIELD = "true";
  try {
    runPreCommit({ repoRoot: root });
  } finally {
    if (previous === undefined) delete process.env.DISABLE_AGENT_SHIELD;
    else process.env.DISABLE_AGENT_SHIELD = previous;
  }
  assert.equal(exitCode, 1);
});

function productionCommit(t, root) {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "node" && args[0] === "scripts/check.js") return { status: 0, stdout: "", stderr: "" };
    if (cmd === "git" && args.includes("diff")) return { status: 0, stdout: "internal/hooks/sessionstart.go\n" };
    return { status: 0, stdout: "" };
  });
  const previous = process.env.DISABLE_AGENT_SHIELD;
  process.env.DISABLE_AGENT_SHIELD = "true";
  try {
    runPreCommit({ repoRoot: root });
  } finally {
    if (previous === undefined) delete process.env.DISABLE_AGENT_SHIELD;
    else process.env.DISABLE_AGENT_SHIELD = previous;
  }
  return exitCode;
}

function tempRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-precommit-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("IDD with strict_tdd false does not block even when openspec says strict", (t) => {
  const root = tempRepo(t);
  fs.mkdirSync(path.join(root, "idd"));
  fs.mkdirSync(path.join(root, "openspec"));
  fs.writeFileSync(path.join(root, "idd", "config.yaml"), "strict_tdd: false\n");
  fs.writeFileSync(path.join(root, "openspec", "config.yaml"), "testing:\n  tdd_mode: strict\n");
  assert.equal(productionCommit(t, root), 0);
});

test("mode sdd follows openspec even when strict_tdd is true", (t) => {
  const root = tempRepo(t);
  fs.mkdirSync(path.join(root, "idd"));
  fs.mkdirSync(path.join(root, "openspec"));
  fs.writeFileSync(path.join(root, "idd", "config.yaml"), "mode: sdd\nstrict_tdd: true\n");
  fs.writeFileSync(path.join(root, "openspec", "config.yaml"), "testing:\n  tdd_mode: focused\n");
  assert.equal(productionCommit(t, root), 0);
});

test("mode sdd with tdd_mode strict blocks a production commit without a test", (t) => {
  const root = tempRepo(t);
  fs.mkdirSync(path.join(root, "idd"));
  fs.mkdirSync(path.join(root, "openspec"));
  fs.writeFileSync(path.join(root, "idd", "config.yaml"), "mode: sdd\nstrict_tdd: false\n");
  fs.writeFileSync(path.join(root, "openspec", "config.yaml"), "testing:\n  tdd_mode: strict\n");
  assert.equal(productionCommit(t, root), 1);
});

test("blocks commit when git diff fails in Strict TDD verification [REQ-agent-shield-security-001]", (t) => {
  let exitCode = null;
  t.mock.method(process, "exit", (code) => {
    exitCode = code;
  });

  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});

  // check.js passes, git diff in AgentShield is bypassed or passes with 0 files
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--diff-filter=ACMR")) {
      return { status: 0, stdout: "" };
    }
    if (cmd === "node" && args[0] === "scripts/check.js") {
      return { status: 0, stdout: "" };
    }
    if (cmd === "git" && args.includes("diff") && !args.includes("--diff-filter=ACMR")) {
      return { status: 1, stderr: "fatal: git diff failed" };
    }
    return { status: 0, stdout: "" };
  });

  mockOpenspec(t, "testing:\n  tdd_mode: strict\n");

  runPreCommit();
  assert.equal(exitCode, 1);
});


// Built at runtime: the repository never holds a secret-shaped value.
const OPAQUE = "aB3xY7kM9pQ2";

function stagedBlob(t, content, file = "deploy/Dockerfile") {
  const calls = { errors: [], logs: [], exitCode: null };
  t.mock.method(process, "exit", (code) => {
    if (calls.exitCode === null) calls.exitCode = code;
  });
  t.mock.method(console, "error", (...args) => calls.errors.push(args.join(" ")));
  t.mock.method(console, "log", (...args) => calls.logs.push(args.join(" ")));
  t.mock.method(child_process, "spawnSync", (cmd, args) => {
    if (cmd === "git" && args.includes("--cached")) return { status: 0, stdout: `${file}\n` };
    if (cmd === "git" && args[0] === "show" && args[1] === `:${file}`) return { status: 0, stdout: content };
    if (cmd === "git" && args[0] === "show") return { status: 128, stdout: "", stderr: "fatal: no such path" };
    return { status: 0, stdout: "" };
  });
  return calls;
}

test("blocks a commit the output redaction would redact, with the line and without the value [REQ-agent-shield-security-001]", (t) => {
  const calls = stagedBlob(t, `FROM node:22\nENV DB_PASSWORD=${OPAQUE}\n`);
  runPreCommit();
  assert.equal(calls.exitCode, 1);
  const banner = calls.errors.join("\n");
  assert.match(banner, /Archivo: deploy\/Dockerfile/);
  assert.match(banner, /Línea: 2/);
  assert.match(banner, /Patrón detectado: assigned-secret/);
  assert.match(banner, /ospec:allow-secret/);
  assert.equal(banner.includes(OPAQUE), false, "the value never reaches the output");
});

test("blocks a camelCase credential the scanner used to miss [REQ-agent-shield-security-001]", (t) => {
  const calls = stagedBlob(t, `const dbPassword = "${"hunter".repeat(2)}";\n`);
  runPreCommit();
  assert.equal(calls.exitCode, 1);
  assert.match(calls.errors.join("\n"), /Patrón detectado: generic-credential/);
});

test("allows ordinary code with a key field [REQ-agent-shield-security-001]", (t) => {
  const calls = stagedBlob(t, 'tool.register({ key: "ospec-open-changes" });\nconst STORAGE_KEY = "app_v2_storage_state";\n');
  runPreCommit();
  assert.equal(calls.exitCode, 0);
});

test("a line with the allow marker is not scanned and is reported [REQ-agent-shield-security-001]", (t) => {
  const calls = stagedBlob(t, `ENV DB_PASSWORD=${OPAQUE} # ospec:allow-secret\n`);
  runPreCommit();
  assert.equal(calls.exitCode, 0);
  assert.ok(calls.logs.some((line) => /deploy\/Dockerfile: 1 línea\(s\) con ospec:allow-secret/.test(line)), calls.logs.join("\n"));
});

test("the allow marker covers only its own line [REQ-agent-shield-security-001]", (t) => {
  const calls = stagedBlob(t, `ENV A=${OPAQUE} # ospec:allow-secret\nENV API_TOKEN=${OPAQUE}\n`);
  runPreCommit();
  assert.equal(calls.exitCode, 1);
  assert.match(calls.errors.join("\n"), /Línea: 2/);
});

test("blocks an unquoted or letters-only password a configuration file adds [REQ-agent-shield-security-001]", (t) => {
  const letters = "hunter".repeat(2);
  const calls = stagedBlob(t, `db:\n  host: db.internal\n  password: ${letters}\n`, "config/database.yml");
  runPreCommit();
  assert.equal(calls.exitCode, 1);
  const banner = calls.errors.join("\n");
  assert.match(banner, /Archivo: config\/database\.yml/);
  assert.match(banner, /Línea: 3/);
  assert.match(banner, /Patrón detectado: assigned-secret/);
  assert.equal(banner.includes(letters), false, "the value never reaches the output");
});

test("the same line outside a configuration file, a reference or the allow marker pass [REQ-agent-shield-security-001]", (t) => {
  const letters = "hunter".repeat(2);
  for (const [content, file] of [
    [`  password: ${letters}\n`, "docs/setup.md"],
    ["  password: ${DB_PASSWORD}\n  id-token: write\n  existingSecret: redis-auth\n", "deploy/values.yaml"],
    [`  password: ${letters} # ospec:allow-secret\n`, "docker-compose.yml"],
    [`{ "password": "${letters}" }\n`, "locales/en.json"],
  ]) {
    const calls = stagedBlob(t, content, file);
    runPreCommit();
    assert.equal(calls.exitCode, 0, file);
    t.mock.restoreAll();
  }
  const calls = stagedBlob(t, `{ "Password": "${letters}" }\n`, "appsettings.json");
  runPreCommit();
  assert.equal(calls.exitCode, 1, "a configuration JSON blocks a letters-only password under a quoted key");
});

test("findAddedSecret returns the first finding and the lines it skipped", () => {
  const { findAddedSecret } = require("./pre-commit-hook.js");
  assert.deepEqual(
    findAddedSecret([
      { number: 3, text: "plain" },
      { number: 7, text: `token: "${OPAQUE}" // ospec:allow-secret` },
      { number: 9, text: `Authorization: Bearer ${OPAQUE.repeat(2)}` },
      { number: 12, text: `password: "${"hunter".repeat(2)}"` },
    ]),
    { finding: { line: 9, patternId: "bearer-token" }, allowed: 1 },
  );
  assert.deepEqual(findAddedSecret([{ number: 1, text: "plain" }]), { finding: null, allowed: 0 });
});

test("blocks a vendor key under an unqualified name in every way of writing it [REQ-agent-shield-security-001]", (t) => {
  const { findAddedSecret } = require("./pre-commit-hook.js");
  const opaque = OPAQUE.repeat(3);
  for (const text of [
    `azure_openai_key = "${opaque}"`,
    `  "azure_openai_key": "${opaque}",`,
    `ENV AZURE_OPENAI_KEY=${opaque}`,
    `  AZURE_OPENAI_KEY: ${opaque}`,
  ]) {
    assert.notEqual(findAddedSecret([{ number: 1, text }]).finding, null, text.replace(opaque, "<opaque>"));
  }
  for (const text of [`  "diff_cache_key": "${opaque}",`, `CACHE_KEY=${opaque}`, `root_cause_key: "${opaque}"`, '  "storage_key": "app_v2_storage_state",']) {
    assert.equal(findAddedSecret([{ number: 1, text }]).finding, null, text.replace(opaque, "<opaque>"));
  }
});

// E1.97: the state.yaml of an IDD change keeps what its reviewers returned.
// When a review of the secret guards quotes an example with the shape of a
// secret, the archive must still commit without skipping the scanner, and a
// real secret added to that file must still block.
test("the archive of a change whose reviewers quote secret-shaped examples commits, and a real secret in it still blocks [REQ-agent-shield-security-001]", (t) => {
  const { recordIntent, recordSignal } = require("../lib/idd-record.js");
  const { citedCoverage } = require("../lib/idd-facts.js");
  const { buildCandidate, correctTrustReview, recordTrustFindings, startTrustReview, validateTrustCorrection } = require("../lib/idd-review.js");
  const { serializeState } = require("../lib/idd-store.js");

  const file = "src/auth/guard.js";
  const assign = (name, value, quote = "'") => [name, ": ", quote, value, quote].join("");
  const password = assign("password", "hunter".repeat(2));
  const token = ["gh", "p_", OPAQUE.repeat(3)].join("");
  const envLine = ['"API_KEY', "=", OPAQUE, '"'].join("");

  let { state } = recordIntent(null, { change: "guard-review", kind: "feature", summary: "Guard reads.", acceptance: "Secrets are asked.", coverage: citedCoverage() });
  ({ state } = recordSignal(state, { id: "security-boundary", reason: `touches ${file}`, source: "diff" }));
  const candidate = (tree) => buildCandidate({
    baseTree: "b".repeat(40),
    candidateTree: tree,
    numstat: [{ path: file, added: 4, deleted: 0 }],
    baseBlobs: new Map(),
    candidateBlobs: new Map([[file, tree.slice(0, 1).repeat(40)]]),
  });
  const lineCount = (cited) => (cited === file ? 20 : null);
  const started = startTrustReview(state, { candidate: candidate("c".repeat(40)), reviewedChanged: true });
  const findings = [
    { severity: "BLOCKER", summary: `A glob gets normal mode, so ${password} is not covered.`, acceptance_criteria: `A read of ${token} asks first.`, location: `${file}:3` },
    { severity: "WARNING", summary: `The corpus has no case for ${envLine}.`, acceptance_criteria: "A case covers it." },
  ];
  const recorded = recordTrustFindings(started.state, {
    result: { request_digest: started.request.request_digest, reviewed: [{ path: file, cites: [`${file}:1-20`] }], findings },
    recordedAt: "2026-12-15T10:00:00.000Z",
    lineCount,
  });
  const corrected = correctTrustReview(recorded.state, { changes: [{ path: file, added: 2, deleted: 0 }], candidateTree: "d".repeat(40), diffHash: `sha256:${"9".repeat(64)}` });
  const { validate } = corrected;
  const approved = validateTrustCorrection(corrected.state, {
    result: {
      request_digest: validate.request_digest,
      reviewed: [{ path: file, cites: [`${file}:1`] }],
      outcomes: validate.finding_ids.map((id) => ({ id, status: "resolved" })),
      regression: { detected: false, evidence: [`The test reads ${password} through a glob and asks.`] },
      follow_ups: [{ owner: "trust", summary: `Cover ${envLine} in Go too.` }],
    },
    recordedAt: "2026-12-15T10:05:00.000Z",
    lineCount,
  });
  const archived = serializeState({ ...approved.state, status: "closed" });
  const archive = "idd/archive/2026-12-15-guard-review/state.yaml";

  const clean = stagedBlob(t, archived, archive);
  runPreCommit();
  assert.equal(clean.exitCode, 0, clean.errors.join("\n"));
  t.mock.restoreAll();

  const lines = archived.split("\n");
  lines.splice(1, 0, `  "db_password": "${OPAQUE}",`);
  const leaked = stagedBlob(t, lines.join("\n"), archive);
  runPreCommit();
  assert.equal(leaked.exitCode, 1);
  const banner = leaked.errors.join("\n");
  assert.match(banner, /Línea: 2\n/);
  assert.match(banner, /Patrón detectado: assigned-secret/);
});
