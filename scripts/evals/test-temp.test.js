"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("eval tests remove only their own temporary directories, even after a failed assertion", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "eval-cleanup-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const witness = path.join(root, "bench-margins-before");
  fs.mkdirSync(witness);
  fs.writeFileSync(path.join(witness, "keep"), "original");

  const env = { ...process.env, TMPDIR: root, TMP: root, TEMP: root };
  delete env.NODE_TEST_CONTEXT;
  const report = path.join(witness, "report");
  function run(args, expected) {
    const fd = fs.openSync(report, "w");
    let child;
    try {
      child = spawnSync(process.execPath, args, { cwd: __dirname, env, stdio: ["ignore", fd, fd] });
    } finally {
      fs.closeSync(fd);
    }
    const output = fs.readFileSync(report, "utf8");
    assert.ifError(child.error);
    assert.equal(child.status, expected, output);
    assert.deepEqual(fs.readdirSync(root), [path.basename(witness)]);
    assert.equal(fs.readFileSync(path.join(witness, "keep"), "utf8"), "original");
    return output;
  }

  const passing = run(["--test-name-pattern=validateMargins|a repetition's workspace", "-e",
    'require("./bench/checkpoint.test.js"); require("./quality/quality.test.js");'], 0);
  assert.match(passing, /validateMargins/);
  assert.match(passing, /a repetition's workspace/);
  const output = run(["-e", `
    const { testTempDir, spawnWithTestTemp } = require("./test-temp.js");
    const assert = require("node:assert/strict");
    require("node:test")("failure", () => {
      const dir = testTempDir("bench-margins-");
      require("node:fs").writeFileSync(require("node:path").join(dir, "data"), "test");
      const fixture = spawnWithTestTemp(process.execPath, ["-e",
        'require("node:fs").mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "tasks-"))',
      ], { stdio: "ignore" });
      assert.equal(fixture.status, 0);
      assert.fail("intentional failure");
    });
  `], 1);
  assert.match(output, /intentional failure/);
});
