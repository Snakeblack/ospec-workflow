"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { cases, required, report, goRows, readParts } = require("./platform-coverage.js");

test("la contraprueba pierde una partición y omite un descendiente solo en copias aisladas", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-coverage-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const summary = path.join(temp, "summary");
  const env = { RUNNER_TEMP: temp, GITHUB_STEP_SUMMARY: summary,
    GITHUB_SERVER_URL: "https://github.com", GITHUB_REPOSITORY: "test/repo", GITHUB_RUN_ID: "42" };
  const id = "auto/descendant-timeout-inherit";
  const skipped = cases(`ok 1 - [REQ-idd-031] [platform:${id}] # SKIP Windows\r\n`)[0];
  const source = process.env.PLATFORM_SOURCE;
  const parts = source ? readParts(source) : [];
  const fixtures = source ? [] : [["linux", 1], ["darwin", 3], ["win32", 4]];
  for (const [platform, total] of fixtures) {
    const rows = required(platform).map(key => ({ id: key, result: "pass" }));
    if (platform !== "win32") rows.push(skipped);
    for (let i = 1; i <= total; i++) {
      parts.push({ os: platform, arch: "x64", shard: `${i}/${total}`, job: String(parts.length + 1),
        phases: [{ tests: 100 }, { tests: 2 }], rows: rows.filter((_, n) => n % total === i - 1) });
    }
  }
  function run(input, status, expected) {
    fs.writeFileSync(summary, "");
    for (const [index, part] of input.entries()) {
      const dir = path.join(temp, "parts", String(index));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "platform.json"), JSON.stringify(part));
    }
    const result = spawnSync(process.execPath, [require.resolve("./platform-coverage.js"), "report"], { env, stdio: "ignore" });
    const text = fs.readFileSync(summary, "utf8");
    assert.equal(result.status, status, text);
    assert.ok(text.includes(expected), text);
    if (source && status) t.diagnostic(expected);
    return text;
  }
  run(parts.filter(p => p.os !== "win32" || p.shard !== "4/4"), 1, "win32 4/4: falta la partición");
  const omitted = structuredClone(parts);
  const job = omitted.find(p => p.os === "win32" && p.rows.some(r => r.id === id));
  Object.assign(job.rows.find(r => r.id === id), skipped);
  run(omitted, 1, `win32 ${id}: skip`);
  const restored = run(parts, 0, `https://github.com/test/repo/actions/runs/42/job/${job.job}) | win32 | ${job.arch} | auto | descendant-timeout-inherit | pass`);
  if (!source) assert.equal(restored.match(/skip \| Windows/g).length, 2);
  assert.match(report([...parts, parts[0]]).errors[0], /duplicada/);
});

test("ni TODO ni un fallo TAP acreditan el caso, tampoco un subcaso Go omitido", () => {
  const tap = "ok 1 - [platform:codex/simulated] # TODO\nnot ok 2 - [platform:auto/stop-write]";
  assert.deepEqual(cases(tap).map(row => row.result), ["todo", "fail"]);
  const Test = process.platform === "win32" ? "TestValidatePath_Windows" : "TestValidatePath_Posix";
  const Package = "repo/internal/hooks";
  const rows = goRows([{ Package, Test, Action: "pass" }, { Package, Test: Test + "/root", Action: "skip" }], process.platform);
  const part = { os: process.platform, arch: process.arch, shard: "1/1", job: "1", rows };
  const errors = report([part], true).errors;
  assert.ok(errors.includes(`${process.platform} hooks/${Test}/root: skip`));
  assert.ok(errors.includes(`${process.platform} store/TestWriteFileAtomicConcurrentWritersOfOneFile: ausente`));
});

test("la batería descubre una entrada para las vistas y exige siete casos distintos solo en Linux", () => {
  const files = require("../check.js").listTestFiles();
  assert.deepEqual(files.filter(file => file.endsWith("/worktree-preview.test.js")),
    ["scripts/ci/worktree-preview.test.js"]);
  const previews = os => required(os).filter(id => id.startsWith("preview/"));
  assert.equal(new Set(previews("linux")).size, 7);
  assert.deepEqual([...previews("darwin"), ...previews("win32")], []);
});
