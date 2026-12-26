"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { pack, verify, stage } = require("./marketplace-artifact.js");

function fixture(t) {
  const cwd = process.cwd();
  const temp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "artifact-"));
  process.chdir(temp);
  t.after(() => {
    process.chdir(cwd);
    fs.rmSync(temp, { recursive: true, force: true });
  });
  fs.mkdirSync("plugins/bin", { recursive: true });
  fs.writeFileSync("plugins/bin/ospec", "cli", { mode: 0o755 });
  fs.writeFileSync("plugins/.manifest", "version");
  fs.writeFileSync("previous.tar", "previous");
  return pack("plugins", "a".repeat(40));
}

test("no report on failed upgrade or altered input, checked before installation", t => {
  const identity = fixture(t);
  assert.throws(() => verify(identity, (_, host, upgrade) => {
    if (host === "codex" && upgrade) throw new Error("failed upgrade");
  }), /failed upgrade/);
  for (const file of ["previous.tar", "candidate.tar"]) {
    fs.appendFileSync(file, "!");
    assert.throws(() => verify(identity, () => assert.fail("installed")), { operator: "strictEqual" });
    fs.truncateSync(file, fs.statSync(file).size - 1);
  }
  assert.ok(!fs.existsSync("report.json"));
});

test("only three matching successful reports admit the original Git tree", t => {
  const identity = fixture(t);
  verify(identity, () => {});
  const report = JSON.parse(fs.readFileSync("report.json"));
  fs.mkdirSync("packages");
  fs.renameSync("candidate.tar", "packages/candidate.tar");
  for (const [runner, os] of [["Linux", "linux"], ["Windows", "win32"], ["macOS", "darwin"]]) {
    fs.mkdirSync("verified-" + runner);
    const file = `verified-${runner}/report.json`;
    assert.throws(() => stage(identity), /ENOENT/);
    for (const key of ["commit", "sha256", "os", "result"]) {
      fs.writeFileSync(file, JSON.stringify({ ...report, os, [key]: "wrong" }));
      assert.throws(() => stage(identity), { operator: "deepStrictEqual" });
    }
    fs.writeFileSync(file, JSON.stringify({ ...report, os }));
  }
  assert.ok(!fs.existsSync("candidate"));
  fs.appendFileSync("packages/candidate.tar", "!");
  assert.throws(() => stage(identity), { operator: "strictEqual" });
  fs.truncateSync("packages/candidate.tar", fs.statSync("packages/candidate.tar").size - 1);
  stage(identity);
  assert.equal(fs.readFileSync("candidate/.manifest", "utf8"), "version");
  assert.equal(fs.readFileSync("candidate/bin/ospec", "utf8"), "cli");
  if (process.platform === "win32") return;
  assert.equal(fs.statSync("candidate/bin/ospec").mode & 0o111, fs.statSync("plugins/bin/ospec").mode & 0o111);
  fs.renameSync("candidate/.git", "metadata");
  fs.renameSync("candidate", "changed");
  fs.chmodSync("changed/bin/ospec", 0o644);
  identity.sha256 = pack("changed", identity.commit).sha256;
  fs.renameSync("candidate.tar", "packages/candidate.tar");
  for (const dir of fs.readdirSync(".").filter(name => name.startsWith("verified-"))) {
    const file = path.join(dir, "report.json");
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file)), ...identity }));
  }
  assert.throws(() => stage(identity), { operator: "strictEqual" });
});
