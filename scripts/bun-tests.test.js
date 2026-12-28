"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const parity = require("./bun-tests.js");
const { select, available, readCases, local, runBun } = parity;
const { main, listTestFiles, SERIAL_TESTS } = require("./check.js");
const file = "scripts/archive-move-fingerprint-contract.test.js";
const cases = [[file, "one & two"], [file, "three"]];

test("the Bun selection is a nonempty subset of the parallel phase with exact paths", () => {
  const parallel = listTestFiles().filter(f => !SERIAL_TESTS.includes(f));
  assert.ok(select([]).length > 0);
  assert.deepEqual(select([]).filter(f => !parallel.includes(f)), []);
  assert.deepEqual(select(["./" + file]), [file]);
  for (const bad of [[file, "./" + file], ["--only"], ["scripts"], [SERIAL_TESTS[0]]]) {
    assert.throws(() => select(bad));
  }
});

test("only Linux x64 and the measured Bun qualify, and a broken probe fails", () => {
  const linux = { platform: "linux", arch: "x64" };
  const probe = result => available(linux, () => result);
  assert.ok(probe({ status: 0, stdout: "1.5.0\n" }));
  assert.equal(available({ platform: "darwin", arch: "x64" }, assert.fail), false);
  assert.equal(probe({ status: 0, stdout: "1.5.1" }), false);
  assert.equal(probe({ error: { code: "ENOENT" } }), false);
  assert.throws(() => probe({ status: 2, stderr: "broken" }), /broken/);
  assert.throws(() => probe({ error: Error("permission") }), /permission/);
});

test("el check local detecta casos añadidos, eliminados y archivos ausentes sin Bun", async () => {
  const events = cases.map(([f, name]) => ({ type: "test:pass", data: { file: path.resolve(__dirname, "..", f), name } }));
  const inventory = require("./bun-inventory.js");
  const check = source => inventory(source, { files: [file] }).next();
  await check(events);
  for (const source of [[], events.slice(1), [...events, { type: "test:pass", data: { ...events[0].data, name: "extra" } }]]) {
    await assert.rejects(check(source), error => error.message.includes(file));
  }
});

test("local fallback keeps the files and Node failure, Bun failures never retry on Node", async t => {
  const warnings = [];
  t.mock.method(console, "warn", text => warnings.push(text));
  const node = (_, args) => {
    assert.deepEqual(args, ["--test", file]);
    return { status: 7 };
  };
  assert.equal(await local([file], () => false, assert.fail, node), 7);
  assert.match(warnings.join(""), /1\.5\.0.*Node/);
  assert.equal(await local(["--node", file], assert.fail, assert.fail, node), 7);
  await assert.rejects(local([file], () => true, async () => { throw Error("failed"); }, assert.fail), /failed/);
});

const junit = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="bun test" tests="2" assertions="0" failures="0" skipped="0" time="1">
  <testsuite name="${file}" file="${file}" tests="2" assertions="0" failures="0" skipped="0" time="1" hostname="linux" timestamp="now">
    <testcase name="one &amp; two" classname="" time="1" file="${file}" line="15" assertions="0" />
    <testcase name="three" classname="" time="0" file="${file}" line="16" assertions="0" />
  </testsuite>
</testsuites>`;

test("Bun suite properties precede the cases and cannot hide invalid results", () => {
  const ci = '      <property name="ci" value="https://github.com/org/repo/actions/runs/123" />';
  const commit = '      <property name="commit" value="abc" />';
  const report = (...rows) => junit.replace("    <testcase", [
    "    <properties>", ...rows, "    </properties>", "    <testcase",
  ].join("\n"));
  for (const xml of [report(commit), report(ci), report(ci, commit)]) {
    assert.deepEqual(readCases(xml, [file]), cases);
  }
  const valid = report(ci, commit);
  for (const bad of [report(), report(commit, commit), report(commit, ci), report(ci, ci),
    report(commit.replace("commit", "branch")), report(commit.replace("abc", "")),
    report(commit.replace("abc", "abc&")), report(ci.replace("https://", "")),
    report(commit.replace(" />", ">")), report("    <testcase />"),
    valid.replace("    </properties>\n", ""), valid.replace(/^.*three.*\n/m, ""),
    valid.replace("three", "one &amp; two"), valid.replace("three", "bad<name"),
    valid.replace("three", "&unknown;"), valid.replace(" />\n  </testsuite>", "><failure/></testcase>\n  </testsuite>"),
    valid.replace('skipped="0"', 'skipped="1"'), valid.slice(0, valid.indexOf("three"))]) {
    assert.throws(() => readCases(bad, [file]), bad);
  }
});

test("even with exit zero, JUnit must account for every file and passing case exactly once", async () => {
  assert.deepEqual(readCases(junit, [file]), cases);
  for (const bad of ["", junit.slice(0, -1), junit.replace("three", "one &amp; two"),
    junit.replaceAll(file, "other.test.js"), junit.replace("skipped=\"0", "skipped=\"1"),
    junit.replace("failures=\"0", "failures=\"1"), junit.replace('tests="2"', 'tests="0"'),
    junit.replace(/^.*three.*\n/m, ""), junit.replace("</testsuites>", "<testsuite/>\n</testsuites>")]) {
    assert.throws(() => readCases(bad, [file]));
  }
  let report;
  await assert.rejects(runBun([file], 1, async (_, args) => {
    report = args.find(arg => arg.startsWith("--reporter-outfile=")).slice("--reporter-outfile=".length);
  }), /ENOENT/);
  assert.equal(fs.existsSync(path.dirname(report)), false);
});

test("all failed batches reach the caller", async () => {
  const files = select([]).slice(0, 3);
  await assert.rejects(runBun(files, 2, async (_, args) => {
    throw Error(args.filter(arg => arg.startsWith("./")).join(" "));
  }), error => files.every(f => error.message.includes("./" + f)));
});

test("CI compares names within each file, refuses missing Bun and propagates errors", async () => {
  const events = cases.map(([f, name]) => ({ type: "test:pass", data: { file: path.resolve(__dirname, "..", f), name } }));
  const compare = (source, run = async () => cases) => parity(source, { hasBun: () => true, run }).next();
  assert.match((await compare([...events].reverse())).value, /matched 2 Node cases/);
  await assert.rejects(parity(events, { hasBun: () => false }).next(), /Expected Bun/);
  await assert.rejects(compare(events, async () => { throw Error("Bun failed"); }), /Bun failed/);
  await assert.rejects(compare([events[0], events[0]]));
  await assert.rejects(compare(events.slice(1)));
  for (const patch of [{ name: "different" }, { file: __filename }, { skip: true }, { todo: "later" }]) {
    await assert.rejects(compare([events[0], { type: "test:pass", data: { ...events[1].data, ...patch } }]));
  }
});

test("parity leaves both Node phases and the check totals intact, and refuses a partial run", () => {
  const steps = [];
  let stdout = "", stderr = "", status = 0;
  const check = (argv, files = [file, SERIAL_TESTS[0]]) => main({
    argv, listTestFiles: () => files, serialTests: [SERIAL_TESTS[0]],
    process: { stdout: { write: s => stdout += s }, stderr: { write: s => stderr += s }, exit: code => status = code },
    claudeCliAvailable: () => false, generateTarget: () => {},
    runStep(_, args) {
      steps.push(args);
      const report = args.find(arg => arg.startsWith("--test-reporter-destination=") && !arg.endsWith("=stdout"));
      fs.writeFileSync(report.slice("--test-reporter-destination=".length), "# tests 2\n# pass 2\n# fail 0\n# skipped 0\n");
    },
  });
  check(["--bun-parity"]);
  assert.equal(status, 0, stderr);
  assert.deepEqual(steps.map(args => args.at(-1)), [file, SERIAL_TESTS[0]]);
  assert.deepEqual(steps.map(args => args.includes("--test-reporter=./scripts/bun-tests.js")), [true, false]);
  assert.match(stdout, /ℹ tests 4\nℹ pass 4/);
  const reporter = "--test-reporter=./scripts/bun-inventory.js";
  const checkout = [file, "scripts/bun-tests.test.js", SERIAL_TESTS[0]];
  check([], checkout);
  check([]);
  check(["--shard=1/2"], checkout);
  assert.deepEqual(steps.map(args => args.includes(reporter)), [false, false, true, false, false, false, false, false]);
  check(["--bun-parity", "--shard=1/2"]);
  assert.equal(status, 1);
  assert.match(stderr, /unsharded/);
});
