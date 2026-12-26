"use strict";

// E1.4 (a): the CLI runs check and test commands itself, so their outcome is
// observed, never asserted (openspec/specs/idd/spec.md, REQ-idd-007, REQ-idd-014).

const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { OUTPUT_TAIL_LINES, TIMED_OUT_EXIT, captureCommand, masked, runCommand } = require("./idd-exec.js");

const node = JSON.stringify(process.execPath);

test("a command reports its exit code and the digest of its output", () => {
  const ok = runCommand(`${node} -e "process.stdout.write('hello')"`, { cwd: process.cwd() });
  assert.strictEqual(ok.exit_code, 0);
  assert.strictEqual(ok.output_sha256, `sha256:${crypto.createHash("sha256").update("hello").digest("hex")}`);
  assert.deepStrictEqual(ok.output_tail, ["hello"]);

  const failing = runCommand(`${node} -e "console.error('boom'); process.exit(3)"`, { cwd: process.cwd() });
  assert.strictEqual(failing.exit_code, 3);
  assert.deepStrictEqual(failing.output_tail, ["boom"]);
});

test("the command runs in the project root and only the tail of a long output is kept", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "idd-exec-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "marker.txt"), "here");
  const script = "const fs=require('fs');for(let i=1;i<=50;i++)console.log(i);console.log(fs.readFileSync('marker.txt','utf8'))";
  const result = runCommand(`${node} -e "${script}"`, { cwd: root });
  assert.strictEqual(result.exit_code, 0);
  assert.strictEqual(result.output_tail.length, OUTPUT_TAIL_LINES);
  assert.strictEqual(result.output_tail.at(-1), "here");
});

test("a command that cannot start fails instead of passing", () => {
  const result = runCommand("ospec-no-such-command-xyz", { cwd: process.cwd() });
  assert.notStrictEqual(result.exit_code, 0);
});

test("a command past its timeout is killed and fails, marked timed_out (E1.48)", () => {
  const started = Date.now();
  const { result, interrupted } = captureCommand(`${node} -e "setTimeout(() => {}, 60000)"`, { cwd: process.cwd(), timeoutMs: 300 });
  assert.strictEqual(interrupted, "ETIMEDOUT");
  assert.ok(Date.now() - started < 30000, "it does not wait for the command");
  assert.deepStrictEqual([result.exit_code, result.timed_out], [TIMED_OUT_EXIT, true]);
  const quick = runCommand(`${node} -e 0`, { cwd: process.cwd(), timeoutMs: 30000 });
  assert.deepStrictEqual([quick.exit_code, quick.timed_out], [0, undefined]);
});

test("[E1.48] a masked path reads as <worktree> in the digest and the tail, so runs in two worktrees compare", (t) => {
  const run = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "idd-exec-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    return runCommand(`${node} -e "console.log(process.cwd() + '/marker')"`, { cwd: root, mask: [root, fs.realpathSync(root)] });
  };
  const [first, second] = [run(), run()];
  assert.deepStrictEqual(first.output_tail, ["<worktree>/marker"]);
  assert.strictEqual(first.output_sha256, second.output_sha256);
  assert.strictEqual(first.output_sha256, `sha256:${crypto.createHash("sha256").update("<worktree>/marker\n").digest("hex")}`);
});

test("[E1.90] a Windows worktree reads as <worktree> as it is, with / and with each \\ escaped once or twice", () => {
  const tree = String.raw`R:\tmp\ospec-counterproof-XXXX\tree`;
  const spellings = [
    tree,
    tree.replace(/\\/g, "/"),
    tree.replace(/\\/g, "\\\\"),
    tree.replace(/\\/g, "\\\\\\\\"),
    String.raw`R:\\tmp/ospec-counterproof-XXXX\tree`,
  ];
  const output = masked(Buffer.from(spellings.map((spelling) => `${spelling}\\test.js failed\n`).join(""), "utf8"), [tree]);
  assert.ok(Buffer.isBuffer(output));
  assert.deepStrictEqual(output.toString("utf8").split("\n").slice(0, -1), spellings.map(() => String.raw`<worktree>\test.js failed`));

  const other = String.raw`r:\tmp\ospec-counterproof-XXXX\tree`;
  assert.strictEqual(masked(Buffer.from(other), [tree]).toString("utf8"), other, "the drive letter keeps its case");
  assert.strictEqual(
    masked(Buffer.from(String.raw`/private/var/x/a /var/x/b \var\x`), ["/var/x", "/private/var/x"]).toString("utf8"),
    String.raw`<worktree>/a <worktree>/b \var\x`,
    "a POSIX path masks as it is, the longest first",
  );
});
