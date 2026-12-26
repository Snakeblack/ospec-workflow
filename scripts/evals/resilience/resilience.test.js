"use strict";

const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const { measure, score } = require("./resilience.js");
const { cases } = require("./corpus.js");

let rows;
before(async () => { rows = await measure(); });

const compatibility = cases.filter(scenario => scenario.family === "compatibility");
for (const host of new Set(compatibility.map(scenario => scenario.host))) {
  test(`[platform:${host}/simulated] el adaptador generado recupera el turno con y sin hooks`, () => {
    const ids = compatibility.filter(scenario => scenario.host === host).map(scenario => scenario.id);
    assert.deepEqual(score(rows).failures.filter(failure => ids.includes(failure.id)), []);
  });
}

test("cada paquete recupera las interrupciones del corpus v1", () => {
  const report = score(rows);
  assert.deepEqual(report.failures, []);
  assert.equal(report.ok, true);
  assert.deepEqual(report.families, {
    startup: { total: 5, passed: 5 }, termination: { total: 6, passed: 6 },
    continuity: { total: 17, passed: 17 }, compatibility: { total: 30, passed: 30 },
  });
  assert.deepEqual(report.unknown.blocked, [
    "uncertain", "different-tree", "different-receipt", "two-sessions", "other-execution", "unidentified-execution",
  ]);
  assert.equal(report.unknown.other.length, 22);
  assert.deepEqual(report.counters, {
    partialAccepted: 0, duplicateReviews: 0, invalidRetries: 0, lostWork: 0, repeatedQuestions: 0, unexplainedBlocks: 0,
  });
});

test("una omisión, una repetición o un desenlace distinto impiden pasar", () => {
  const [first, ...others] = rows;
  for (const bad of [others, [first, ...rows], [others[0], ...others],
    [{ ...first, actual: { ...first.actual, cause: "unknown" } }, ...others]]) {
    const report = score(bad);
    assert.equal(report.ok, false);
    assert.ok(report.failures.some(f => f.id === first.id));
  }
});

test("los seis contadores detectan regresiones aunque coincida la acción prevista", () => {
  for (const [id, change, key] of [
    ["partial-zero", { frozen: 1 }, "partialAccepted"],
    ["concurrent-writes", { writes: 2 }, "duplicateReviews"],
    ["partial-no-retry", { command: "ospec review start" }, "invalidRetries"],
    ["worker-edits", { work: false }, "lostWork"],
    ["after-write", { question: true }, "repeatedQuestions"],
    ["uncertain", { diagnostic: { resume: "wait" } }, "unexplainedBlocks"],
    ["different-tree", { diagnostic: { cause: "unknown", resume: " " } }, "unexplainedBlocks"],
  ]) {
    const report = score(rows.map(row => row.id === id ? { ...row, ...change } : row));
    assert.equal(report.ok, false, id);
    assert.equal(report.counters[key], 1, id);
    assert.deepEqual(report.failures.map(f => f.id), [id]);
  }
});
