"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const { plainRoot, writeFile } = require("./lib/test-support/ospec-cli.js");
const path = require("node:path");
const test = require("node:test");

function run(cwd, args, input = "[]", script = "ospec") {
  const file = path.join(__dirname, script + ".js");
  const { status, stdout, stderr, error } = spawnSync(process.execPath, [file, ...args], { cwd, encoding: "utf8", input });
  assert.ifError(error);
  return { status, stdout, stderr };
}

test("REQ-routing-018: los cuatro ejecutables conservan salida, errores y código", (t) => {
  const cwd = plainRoot(t);
  writeFile(cwd, "openspec/config.yaml", "project: {}\n");
  for (const [status, op, ...args] of [
    [2, "route-dispatch", "--context={}", "--workspace", cwd],
    [0, "validate-phase", "handbook", "handbook", "demo", "--workspace", cwd],
    [1, "phase-completion", "demo", "--phase", "sdd-spec", "--envelope-file", "missing.md", "--workspace", cwd],
    [1, "archive-transaction", "../bad", "--rollback", "--workspace", cwd],
  ]) {
    const direct = run(cwd, args, "", op === "validate-phase" ? op : op + "-run");
    assert.equal(direct.status, status, direct.stderr);
    assert.deepEqual(run(cwd, ["sdd", op, ...args]), direct);
  }
});

test("REQ-routing-018: argumentos ordenados, multilínea, por stdin y archivo", (t) => {
  const cwd = plainRoot(t);
  const input = JSON.stringify(["x".repeat(150000) + "\n- [ ] 1 uno\n- [ ] 2 dos", "- [x] 2 dos"]);
  const args = ["sdd", "resolveRemainingTasks"];
  const result = run(cwd, args, input);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).remaining.map((task) => task.id), ["1"]);
  writeFile(cwd, "mis tareas.json", input);
  assert.deepEqual(run(cwd, [...args, "@mis tareas.json"]), result);
  assert.equal(run(cwd, ["sdd", "detectSpecDrift"]).stdout, "null\n");
});

test("REQ-routing-018: la federación consulta el disco del proyecto", (t) => {
  const cwd = plainRoot(t);
  const atlas = { members: [{ id: "api", path: "." }] };
  writeFile(cwd, "app.js", "export default 1;");
  const candidates = () => JSON.parse(run(cwd, ["sdd", "selectCandidates"], JSON.stringify([atlas])).stdout);
  assert.deepEqual(candidates(), ["api"]);
  writeFile(cwd, "openspec/config.yaml", "project: {}");
  assert.deepEqual(candidates(), []);
});

test("REQ-routing-018: rechaza nombres ajenos, alias, argumentos e intentos de sustituir evidencia", (t) => {
  const cwd = plainRoot(t);
  for (const op of ["constructor", "__proto__", "../ospec", "main", "route-dispatch-run", "detectspecdrift", "writeSessionSummary"]) {
    assert.equal(run(cwd, ["sdd", op]).status, 2, op);
  }
  for (const [input, ...args] of [["{}"], ["["], ["[]", "@missing"], ["[]", "--json"], ["[]", "@a", "@b"]]) {
    assert.equal(run(cwd, ["sdd", "explore", ...args], input).status, 2);
  }
  const rejected = run(cwd, ["sdd", "runRecoverySuccessorRecheck"], '[{},{"recheck_results":{}}]');
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /caller-supplied/);
  assert.deepEqual(fs.readdirSync(cwd), []);
});

test("REQ-routing-018: la recuperación exige el linaje en disco y su diario", (t) => {
  const cwd = plainRoot(t);
  const input = JSON.stringify([{ recovery_successor: true, status: "recheck-pending" }, { changeRoot: cwd, durable_recheck: true }]);
  writeFile(cwd, "state.yaml", "verify_lineage: {}\n");
  for (const [op, reason] of [["runRecoverySuccessorRecheck", /verify_lineage mismatch/], ["evaluateRecheck", /use runRecoverySuccessorRecheck/]]) {
    const result = run(cwd, ["sdd", op], input);
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
  }
});
