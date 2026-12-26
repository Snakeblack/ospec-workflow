"use strict";

// Contract tests for E1.1 idd-contract: the machine-readable catalog in
// idd-contract.js stays in parity with openspec/specs/idd/spec.md, and the
// reference fixtures in scripts/fixtures/idd/ only use catalog entries.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const contract = require("./idd-contract.js");

const ROOT = path.resolve(__dirname, "..", "..");
const SPEC_PATH = path.join(ROOT, "openspec", "specs", "idd", "spec.md");
const FIXTURES_DIR = path.join(ROOT, "scripts", "fixtures", "idd");

const REFERENCE_TYPES = ["typo", "bug", "internal-feature", "public-api", "migration", "auth"];
const GATE_CASES = ["ambiguous-intent", "destructive-migration", "architecture-amendment"];

function readSpec() {
  return fs.readFileSync(SPEC_PATH, "utf8");
}

function requirementSection(spec, id) {
  const start = spec.indexOf(`{#${id}}`);
  assert.ok(start !== -1, `spec must define ${id}`);
  const next = spec.indexOf("\n### Requirement:", start);
  return next === -1 ? spec.slice(start) : spec.slice(start, next);
}

function loadFixtures() {
  return fs
    .readdirSync(FIXTURES_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => ({ name, data: JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8")) }));
}

function sorted(values) {
  return [...values].sort();
}

function validState(overrides = {}) {
  return {
    schema: "idd-state/v1",
    change: "fix-pagination",
    mode: "idd",
    status: "open",
    intent: { kind: "bug", summary: "Fix the last page.", acceptance: "Two full pages." },
    signals: [
      { id: "always", reason: "every change", source: "declaration" },
      { id: "bug-fix", reason: "intent kind bug", source: "declaration" },
    ],
    obligations: [
      { id: "checks-pass", signal: "always", status: "pending", evidence: [] },
      { id: "repro-test", signal: "bug-fix", status: "pending", evidence: [] },
    ],
    gates: [],
    evidence: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Catalog parity with the spec (REQ-idd-005, REQ-idd-008)
// ---------------------------------------------------------------------------

test("catalog table in the spec matches the signal → obligation → evidence catalog", () => {
  const section = requirementSection(readSpec(), "REQ-idd-005");
  const rows = [...section.matchAll(/^\| `([a-z-]+)` \| `([a-z-]+)` \| `([a-z-]+)` \|$/gm)].map((m) => ({
    signal: m[1],
    obligation: m[2],
    evidence: m[3],
  }));
  const fromCode = contract.SIGNALS.map((signal) => ({
    signal: signal.id,
    obligation: signal.obligation,
    evidence: contract.OBLIGATIONS.find((o) => o.id === signal.obligation).evidence,
  }));
  assert.deepStrictEqual(rows, fromCode);
});

test("every evidence kind is defined in the spec and used by exactly one obligation", () => {
  const section = requirementSection(readSpec(), "REQ-idd-005");
  const defined = [...section.matchAll(/^- `([a-z-]+)`:/gm)].map((m) => m[1]);
  assert.deepStrictEqual(sorted(defined), sorted(contract.EVIDENCE_KINDS));
  assert.deepStrictEqual(sorted(contract.OBLIGATIONS.map((o) => o.evidence)), sorted(contract.EVIDENCE_KINDS));
});

test("each signal derives one distinct obligation", () => {
  const obligations = contract.SIGNALS.map((s) => s.obligation);
  assert.strictEqual(new Set(obligations).size, obligations.length);
  assert.deepStrictEqual(sorted(obligations), sorted(contract.OBLIGATIONS.map((o) => o.id)));
});

test("a path cite of a feature may keep the sha256 of its line, and only as 64 hex characters (E1.118)", () => {
  const featureState = (cite) =>
    validState({
      intent: { kind: "feature", summary: "Allow 50 per page.", acceptance: "size=50 works." },
      signals: [{ id: "always", reason: "every change", source: "declaration" }],
      obligations: [{ id: "checks-pass", signal: "always", status: "pending", evidence: [] }],
      facts: {
        coverage: [
          { category: "inputs", cite: { kind: "path", path: "src/store.js", line: 1, ...cite } },
          ...["uniqueness", "persistence", "copy", "errors"].map((category) => ({ category, cite: { kind: "request", text: `the request settles ${category}` } })),
        ],
      },
    });
  assert.deepStrictEqual(contract.validateState(featureState({})), { ok: true, errors: [] }, "a cite recorded before has none");
  assert.deepStrictEqual(contract.validateState(featureState({ sha256: "0".repeat(64) })), { ok: true, errors: [] });
  for (const sha256 of ["0".repeat(63), "G".repeat(64), "A".repeat(64), 7, null]) {
    assert.ok(contract.validateState(featureState({ sha256 })).errors.includes("facts.coverage inputs cite sha256 must be 64 hex characters"), String(sha256));
  }
});

test("[REQ-idd-018] una cita de hecho conserva su id y no cuenta como pregunta de riesgo alto", () => {
  const { citedCoverage, recordedCoverageArgs } = require("./idd-facts.js");
  const coverage = citedCoverage();
  const id = "a".repeat(64);
  coverage[0].cite = { kind: "fact", id };
  const state = validState({
    intent: { kind: "feature", summary: "Páginas", acceptance: "Dos páginas" },
    facts: { coverage },
    risk_raise: { level: "high", reason: "Datos personales" },
  });
  assert.deepStrictEqual(contract.validateState(state).errors, []);
  assert.ok(contract.unaskedRisk(state));
  assert.strictEqual(recordedCoverageArgs(coverage)[0], `--cite "inputs=fact:${id}"`);
  for (const bad of [null, 1, "abc", id.toUpperCase(), id + "a"]) {
    coverage[0].cite.id = bad;
    assert.ok(!contract.validateState(state).ok);
  }
});

test("a state keeps each move of its base, and base-moved names the move it asks about (REQ-idd-014)", () => {
  const from = "a".repeat(40);
  const to = "b".repeat(40);
  const move = { from, to, reason: "merged behind the opening", moved_at: "2026-01-03T00:00:00.000Z" };
  assert.deepStrictEqual(contract.validateState(validState({ base: to, base_moves: [move] })), { ok: true, errors: [] });
  const invalid = (overrides, message) => assert.ok(contract.validateState(validState(overrides)).errors.some((error) => error.includes(message)), message);
  invalid({ base: from, base_moves: [move] }, "base must be the commit of its last move");
  invalid({ base: to, base_moves: [{ from, to }] }, "base_moves must list each move");
  invalid({ base: to, base_moves: {} }, "base_moves must list each move");

  const gate = { id: "base-moved", status: "open", reason: "merged behind the opening", from, to, commits: 2, paths: ["src/paginate.js"], archived: [] };
  assert.deepStrictEqual(contract.validateState(validState({ base: from, gates: [gate] })), { ok: true, errors: [] });
  for (const broken of [{ to: from }, { to: undefined }, { commits: 0 }, { paths: "src" }, { archived: undefined }, { reason: undefined }]) {
    invalid({ base: from, gates: [{ ...gate, ...broken }] }, "gate base-moved must name the move it asks about");
  }
});

test("a state written before a change could be abandoned stays valid, open or closed (#409)", () => {
  const open = validState();
  const closed = validState({ status: "closed", closed_at: "2026-01-03T00:00:00.000Z" });
  for (const state of [open, closed]) {
    assert.ok(!("abandoned" in state) && state.gates.every((gate) => gate.id !== "abandon"));
    assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] });
  }
  for (const name of fs.readdirSync(FIXTURES_DIR).filter((file) => file.endsWith(".json"))) {
    const { state } = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8"));
    if (state) assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] }, name);
  }
});

test("an abandoned state holds when and why, and the answer in its resolved abandon gate (REQ-idd-028)", () => {
  const gate = { id: "abandon", status: "resolved", reason: "Delivered under another id.", superseded_by: "new-fix", answer: "Yes.", source: "user" };
  const abandoned = { at: "2026-01-03T00:00:00.000Z", reason: "Delivered under another id.", superseded_by: "new-fix" };
  const valid = (overrides) => assert.deepStrictEqual(contract.validateState(validState(overrides)), { ok: true, errors: [] });
  const invalid = (overrides, message) => assert.ok(contract.validateState(validState(overrides)).errors.some((error) => error.includes(message)), message);
  valid({ status: "abandoned", abandoned, gates: [gate] });
  valid({ status: "abandoned", abandoned: { at: abandoned.at, reason: "Discarded." }, gates: [{ ...gate, superseded_by: undefined }] });
  valid({ gates: [{ id: "abandon", status: "open", reason: "Discarded.", superseded_by: "new-fix" }] });

  invalid({ status: "abandoned", gates: [gate] }, "abandoned holds the time and the reason of an abandoned change, and only of one");
  invalid({ abandoned }, "abandoned holds the time and the reason of an abandoned change, and only of one");
  for (const broken of [{ at: "yesterday" }, { reason: " " }, { superseded_by: validState().change }, { superseded_by: "Not_An_Id" }, { answer: "Yes." }]) {
    invalid({ status: "abandoned", abandoned: { ...abandoned, ...broken }, gates: [gate] }, "abandoned must hold at");
  }
  invalid({ status: "abandoned", abandoned, gates: [] }, "an abandoned change keeps the user's answer in its resolved abandon gate");
  invalid({ status: "abandoned", abandoned, gates: [{ ...gate, status: "open", answer: undefined, source: undefined }] }, "resolved abandon gate");
  invalid({ gates: [gate] }, "a resolved abandon gate belongs to an abandoned change");
  invalid({ gates: [{ id: "abandon", status: "open" }] }, "gate abandon must name the reason");
  invalid({ gates: [{ id: "open-facts", status: "open", superseded_by: "new-fix" }] }, "superseded_by names another change, and only in the abandon gate");
});

test("the spec names exactly the eleven gates", () => {
  assert.deepStrictEqual(contract.GATES, ["abandon", "ambiguous-intent", "kind-change", "open-facts", "adr-amend-or-contradict", "irreversible-operation", "review-limit", "checks-changed", "contract-removal", "base-moved", "user-decision"]);
  const section = requirementSection(readSpec(), "REQ-idd-008");
  for (const gate of contract.GATES) {
    assert.ok(section.includes(`\`${gate}\``), `REQ-idd-008 must name ${gate}`);
  }
});

test("the ADR signal derives the impact declaration (E3.1)", () => {
  assert.deepStrictEqual(contract.deriveObligations(["always", "adr-or-quality-attribute"]), ["adr-impact-declaration", "checks-pass"]);
  assert.deepStrictEqual(contract.IMPACTS, ["none", "conforms", "amends", "supersedes", "contradicts"]);
  const section = requirementSection(readSpec(), "REQ-idd-005");
  for (const impact of contract.IMPACTS) {
    assert.ok(section.includes(`\`${impact}\``), `REQ-idd-005 must name impact ${impact}`);
  }
});

test("declared impacts are validated with the state", () => {
  const impacts = (entries) => contract.validateState(validState({ impacts: entries }));
  assert.ok(impacts([]).ok);
  assert.ok(impacts([{ kind: "adr", id: "0004", impact: null }]).ok);
  assert.ok(impacts([{ kind: "adr", id: "0004", impact: "amends", reason: "r", record: "docs/architecture/decisions/0012-x.md" }]).ok);
  assert.ok(impacts([{ kind: "scenario", id: "deterministic-resume", impact: "conforms", reason: "r" }]).ok);
  // E1.69: what a raised impact replaced, oldest first.
  const raised = (previous, impact = "amends") => impacts([{ kind: "adr", id: "0004", impact, reason: "r", previous }]);
  assert.ok(raised([{ impact: "conforms", reason: "a" }]).ok);
  assert.ok(raised([{ impact: "none", reason: "a" }, { impact: "conforms", reason: "b" }]).ok);
  assert.ok(raised([{ impact: "none", reason: "a" }], "conforms").ok);
  for (const previous of [[], "conforms", [{ impact: "conforms" }], [{ impact: "amends", reason: "a" }], [{ impact: "conforms", reason: "a" }, { impact: "none", reason: "b" }], [{ impact: "conforms", reason: "a", extra: 1 }]]) {
    assert.strictEqual(raised(previous).ok, false, JSON.stringify(previous));
  }
  assert.strictEqual(raised([{ impact: "conforms", reason: "a" }], "conforms").ok, false, "a raise ends higher than it started");
  assert.strictEqual(impacts([{ kind: "adr", id: "0004", impact: null, previous: [{ impact: "none", reason: "a" }] }]).ok, false);
  const rejected = [
    [{ kind: "module", id: "x", impact: null }],
    [{ kind: "adr", id: "0004", impact: "improves", reason: "r" }],
    [{ kind: "adr", id: "0004", impact: "conforms" }],
    [{ kind: "adr", id: "0004", impact: null, reason: "r" }],
    [{ kind: "adr", id: "0004", impact: "conforms", reason: "r", record: "docs/architecture/decisions/0012-x.md" }],
    [{ kind: "scenario", id: "s", impact: "amends", reason: "r", record: "docs/architecture/decisions/0012-x.md" }],
    [{ kind: "adr", id: "0004", impact: null }, { kind: "adr", id: "0004", impact: null }],
    [{ kind: "adr", id: "0004", impact: null, owner: "x" }],
  ];
  for (const entries of rejected) assert.strictEqual(impacts(entries).ok, false, JSON.stringify(entries));
});

test("[REQ-idd-022] attestations name a declared reference once, with their evidence", () => {
  const declared = [{ kind: "adr", id: "0003", impact: "conforms", reason: "r" }];
  const attest = (entries) => contract.validateState(validState({ impacts: declared, attestations: entries }));
  const entry = { kind: "adr", id: "0003", evidence: "skills/idd/SKILL.md:17", recorded_at: "2026-10-11T00:00:00.000Z" };
  assert.ok(attest([]).ok);
  assert.ok(attest([entry]).ok);
  const rejected = [
    [{ ...entry, id: "0004" }],
    [{ ...entry, evidence: " " }],
    [{ ...entry, by: "agent" }],
    [entry, entry],
    "not a list",
  ];
  for (const entries of rejected) assert.strictEqual(attest(entries).ok, false, JSON.stringify(entries));
});

test("[REQ-idd-022] impact evidence with fitness names passing fitness runs on its tree", () => {
  const tree = `sha256:${"a".repeat(64)}`;
  const base = "c".repeat(40);
  const run = (id, exit, purpose = "fitness") => ({ id, purpose, ref: "adr:0006", command: "node --test b.test.js", exit_code: exit, output_sha256: tree, tree, recorded_at: "t" });
  const withEvidence = (runs, detail) =>
    contract.validateState(
      validState({
        base,
        signals: [{ id: "adr-or-quality-attribute", reason: "ADR 0006", source: "declaration" }],
        obligations: [{ id: "adr-impact-declaration", signal: "adr-or-quality-attribute", status: "satisfied", evidence: ["ev-1"] }],
        impacts: [{ kind: "adr", id: "0006", impact: "conforms", reason: "r" }],
        runs,
        evidence: [{ id: "ev-1", kind: "adr-impact-declaration", obligation: "adr-impact-declaration", recorded_at: "t", detail: { refs: ["adr:0006 conforms"], records: [], ...detail } }],
      }),
    );
  assert.ok(withEvidence([], {}).ok);
  assert.ok(withEvidence([run("run-1", 0)], { tree, fitness: ["run-1"] }).ok);
  assert.strictEqual(withEvidence([run("run-1", 1)], { tree, fitness: ["run-1"] }).ok, false);
  assert.strictEqual(withEvidence([run("run-1", 0, "checks")], { tree, fitness: ["run-1"] }).ok, false);
  assert.strictEqual(withEvidence([run("run-1", 0)], { tree: `sha256:${"b".repeat(64)}`, fitness: ["run-1"] }).ok, false);
  assert.strictEqual(withEvidence([run("run-1", 0)], { tree, fitness: [] }).ok, false);
  const failed = run("run-1", 1);
  const prior = { base, ref: failed.ref, command: failed.command, exit_code: 1, output_sha256: tree };
  const accepts = (baseline) => withEvidence([{ ...failed, baseline }], { tree, baseline_failures: ["run-1"] }).ok;
  assert.ok(accepts(prior));
  assert.strictEqual(withEvidence([{ ...failed, baseline: prior }], { tree, fitness: ["run-1"] }).ok, false);
  for (const change of [{ base: "d".repeat(40) }, { command: "other" }, { ref: "adr:0007" }, { exit_code: 0 },
    { exit_code: 2 }, { output_sha256: `sha256:${"b".repeat(64)}` }, { error: "ETIMEDOUT" }]) {
    assert.strictEqual(accepts({ ...prior, ...change }), false, JSON.stringify(change));
  }
});

test("state schema, layout and living-doc template named in the spec match the module", () => {
  const spec = readSpec();
  assert.ok(requirementSection(spec, "REQ-idd-003").includes(`\`${contract.STATE_SCHEMA}\``));
  assert.ok(requirementSection(spec, "REQ-idd-002").includes(`\`${contract.CHANGE_ROOT}/<change-id>/\``));
  assert.ok(requirementSection(spec, "REQ-idd-002").includes(`\`${contract.ARCHIVE_ROOT}/<YYYY-MM-DD>-<change-id>/\``));
  const template = requirementSection(spec, "REQ-idd-004");
  for (const heading of contract.LIVING_DOC_SECTIONS) {
    assert.ok(template.includes(`\`${heading}\``), `REQ-idd-004 must name section ${heading}`);
  }
  assert.ok(template.includes(contract.EVIDENCE_MARKERS.start));
  assert.ok(template.includes(contract.EVIDENCE_MARKERS.end));
  const state = requirementSection(spec, "REQ-idd-003");
  for (const field of contract.STATE_FIELDS) {
    assert.ok(state.includes(`\`${field}\``), `REQ-idd-003 must name field ${field}`);
  }
});

// ---------------------------------------------------------------------------
// Mode resolution (REQ-idd-001)
// ---------------------------------------------------------------------------

test("mode resolves change > project > default idd", () => {
  assert.strictEqual(contract.DEFAULT_MODE, "idd");
  assert.strictEqual(contract.resolveMode({ changeMode: "idd", projectMode: "sdd" }), "idd");
  assert.strictEqual(contract.resolveMode({ changeMode: "sdd", projectMode: "idd" }), "sdd");
  assert.strictEqual(contract.resolveMode({ projectMode: "idd" }), "idd");
  assert.strictEqual(contract.resolveMode({}), "idd");
  assert.throws(() => contract.resolveMode({ changeMode: "lite" }), /unknown mode/);
});

// ---------------------------------------------------------------------------
// Obligation derivation (REQ-idd-005)
// ---------------------------------------------------------------------------

test("deriveObligations is sorted, deduplicated and rejects unknown signals", () => {
  assert.deepStrictEqual(contract.deriveObligations(["bug-fix", "always", "bug-fix"]), ["checks-pass", "repro-test"]);
  assert.deepStrictEqual(contract.deriveObligations([]), []);
  assert.throws(() => contract.deriveObligations(["size-large"]), /unknown signal/);
});

// ---------------------------------------------------------------------------
// Reference fixtures (REQ-idd-010)
// ---------------------------------------------------------------------------

test("fixtures cover the six reference types and the two gate cases, as the spec lists", () => {
  const ids = loadFixtures().map(({ name, data }) => {
    assert.strictEqual(`${data.id}.json`, name, `${name} must declare id ${data.id}`);
    return data.id;
  });
  assert.deepStrictEqual(sorted(ids), sorted([...REFERENCE_TYPES, ...GATE_CASES]));
  const section = requirementSection(readSpec(), "REQ-idd-010");
  for (const id of ids) {
    assert.ok(section.includes(`\`${id}\``), `REQ-idd-010 must list fixture ${id}`);
  }
});

for (const { name, data } of loadFixtures()) {
  test(`fixture ${name} is consistent with the catalog`, () => {
    const { input, expected } = data;
    assert.strictEqual(contract.resolveMode({ projectMode: input.project.mode }), "idd");
    for (const key of ["signals", "obligations", "gates"]) {
      assert.deepStrictEqual(expected[key], sorted(new Set(expected[key])), `${key} must be sorted and unique`);
    }
    for (const gate of expected.gates) {
      assert.ok(contract.GATES.includes(gate), `unknown gate ${gate}`);
    }
    assert.deepStrictEqual(expected.obligations, contract.deriveObligations(expected.signals));
    assert.strictEqual(expected.living_doc, expected.obligations.includes("living-doc"));
    assert.strictEqual(expected.signals.includes("strict-tdd"), input.project.strict_tdd === true && expected.signals.length > 0);

    if (input.intent.ambiguous) {
      assert.deepStrictEqual(expected.signals, [], "no signal while the intent is ambiguous");
      assert.ok(expected.gates.includes("ambiguous-intent"));
    } else {
      assert.ok(expected.signals.includes("always"), "always is active once the intent is resolved");
      assert.ok(contract.INTENT_KINDS.includes(input.intent.kind));
      assert.strictEqual(expected.signals.includes("bug-fix"), input.intent.kind === "bug");
      assert.ok(!expected.gates.includes("ambiguous-intent"));
    }

    assert.ok(["satisfy-obligation", "resolve-gate", "close"].includes(expected.next.action));
    assert.ok(expected.next.pending_decision === null || expected.gates.includes(expected.next.pending_decision));
    if (expected.next.obligation) assert.ok(expected.obligations.includes(expected.next.obligation));
    if (expected.next.gate) assert.ok(expected.gates.includes(expected.next.gate));
  });
}

test("typo closes with checks only, no gate and no document", () => {
  const typo = loadFixtures().find(({ data }) => data.id === "typo").data.expected;
  assert.deepStrictEqual(typo, {
    signals: ["always"],
    obligations: ["checks-pass"],
    gates: [],
    living_doc: false,
    next: { action: "satisfy-obligation", obligation: "checks-pass", pending_decision: null },
  });
});

// ---------------------------------------------------------------------------
// State validation (REQ-idd-003, REQ-idd-007)
// ---------------------------------------------------------------------------

test("a minimal open state validates", () => {
  assert.deepStrictEqual(contract.validateState(validState()), { ok: true, errors: [] });
});

test("unknown top-level fields are rejected by name", () => {
  const result = contract.validateState(validState({ route: "standard" }));
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes("route")));
});

test("a satisfied obligation needs recorded evidence of its catalog kind", () => {
  const asserted = validState();
  asserted.obligations[1] = { id: "repro-test", signal: "bug-fix", status: "satisfied", evidence: [] };
  assert.strictEqual(contract.validateState(asserted).ok, false);

  const wrongKind = validState({
    evidence: [{ id: "ev-1", kind: "check-run", obligation: "repro-test", recorded_at: "2026-10-05T08:00:00Z" }],
  });
  wrongKind.obligations[1] = { id: "repro-test", signal: "bug-fix", status: "satisfied", evidence: ["ev-1"] };
  assert.strictEqual(contract.validateState(wrongKind).ok, false);

  const recorded = validState({
    runs: [run("run-1", { exit_code: 1, tree: TREE_A }), run("run-2", { tree: TREE_B })],
    evidence: [
      {
        id: "ev-1",
        kind: "repro-run-pair",
        obligation: "repro-test",
        recorded_at: "2026-10-05T08:00:00Z",
        detail: { red: "run-1", green: "run-2" },
      },
    ],
  });
  recorded.obligations[1] = { id: "repro-test", signal: "bug-fix", status: "satisfied", evidence: ["ev-1"] };
  assert.deepStrictEqual(contract.validateState(recorded), { ok: true, errors: [] });
});

// ---------------------------------------------------------------------------
// CLI-observed runs behind run evidence (REQ-idd-014)
// ---------------------------------------------------------------------------

const TREE_A = `sha256:${"a".repeat(64)}`;
const TREE_B = `sha256:${"b".repeat(64)}`;

function run(id, overrides = {}) {
  return {
    id,
    purpose: "repro-test",
    command: "node --test test/paginate.test.js",
    exit_code: 0,
    output_sha256: `sha256:${"0".repeat(64)}`,
    tree: TREE_A,
    recorded_at: "2026-10-05T08:00:00Z",
    ...overrides,
  };
}

function pairState(runs, detail = { red: "run-1", green: "run-2" }) {
  const state = validState({
    runs,
    evidence: [{ id: "ev-1", kind: "repro-run-pair", obligation: "repro-test", recorded_at: "2026-10-05T08:00:00Z", detail }],
  });
  state.obligations[1] = { id: "repro-test", signal: "bug-fix", status: "satisfied", evidence: ["ev-1"] };
  return state;
}

test("states written before runs existed stay valid", () => {
  assert.deepStrictEqual(contract.validateState(validState()), { ok: true, errors: [] });
  assert.deepStrictEqual(contract.validateState(validState({ base: null, runs: [] })), { ok: true, errors: [] });
  assert.strictEqual(contract.validateState(validState({ runs: {} })).ok, false);
  assert.strictEqual(contract.validateState(validState({ base: 42 })).ok, false);
});

test("a run needs its purpose, command, exit code, digests and time", () => {
  const broken = validState({ runs: [{ id: "run-1", purpose: "deploy", command: "", exit_code: "0" }] });
  const { errors } = contract.validateState(broken);
  for (const part of ["unknown purpose", "needs a command", "integer exit_code", "output_sha256", "tree digest", "recorded_at"]) {
    assert.ok(errors.some((e) => e.includes(part)), `expected an error about ${part}`);
  }
  const twice = validState({ runs: [run("run-1"), run("run-1")] });
  assert.ok(contract.validateState(twice).errors.some((e) => e.includes("recorded twice")));
});

test("a red → green pair needs a failing run before a passing run of the same command on another tree", () => {
  const red = run("run-1", { exit_code: 1, tree: TREE_A });
  const green = run("run-2", { tree: TREE_B });
  assert.strictEqual(contract.validateState(pairState([red, green])).ok, true);
  assert.strictEqual(contract.validateState(pairState([green, red])).ok, false, "green before red");
  assert.strictEqual(contract.validateState(pairState([red, { ...green, tree: TREE_A }])).ok, false, "same tree");
  assert.strictEqual(contract.validateState(pairState([red, { ...green, command: "node -e 0" }])).ok, false, "other command");
  assert.strictEqual(contract.validateState(pairState([red, { ...green, exit_code: 1 }])).ok, false, "never passed");
  assert.strictEqual(contract.validateState(pairState([red, { ...green, purpose: "tdd-red-green" }])).ok, false, "other purpose");
  assert.strictEqual(contract.validateState(pairState([red, green], {})).ok, false, "no detail");
});

test("migration-test evidence names a passing migration run on its tree and the declared plan", () => {
  const migrationRun = (overrides) => run("run-1", { purpose: "migration-test", command: "npm run test:migrations", ...overrides });
  const settled = (runs, detail = { run: "run-1", tree: TREE_A, plan: "additive column, old readers ignore it" }) => {
    const state = validState({
      signals: [{ id: "persistent-data", reason: "touches db/migrations/004.sql", source: "diff" }],
      obligations: [{ id: "migration-compat-and-test", signal: "persistent-data", status: "satisfied", evidence: ["ev-1"] }],
      runs,
      evidence: [{ id: "ev-1", kind: "migration-test", obligation: "migration-compat-and-test", recorded_at: "2026-10-05T08:00:00Z", detail }],
    });
    return state;
  };
  assert.deepStrictEqual(contract.validateState(settled([migrationRun()])), { ok: true, errors: [] });
  assert.strictEqual(contract.validateState(settled([migrationRun({ exit_code: 1 })])).ok, false, "failing run");
  assert.strictEqual(contract.validateState(settled([migrationRun({ tree: TREE_B })])).ok, false, "other tree");
  assert.strictEqual(contract.validateState(settled([migrationRun()], { run: "run-1", tree: TREE_A, plan: " " })).ok, false, "no plan");
});

test("contract evidence names a document, a test and a passing check on its tree", () => {
  const checkRun = run("run-1", { purpose: "checks", name: "test", command: "npm test" });
  const settled = (detail) => {
    const state = validState({
      signals: [{ id: "public-contract", reason: "touches src/api/orders.js", source: "diff" }],
      obligations: [{ id: "contract-spec-and-test", signal: "public-contract", status: "satisfied", evidence: ["ev-2"] }],
      runs: [checkRun],
      evidence: [
        { id: "ev-1", kind: "check-run", obligation: "checks-pass", recorded_at: "2026-10-05T08:00:00Z", detail: { tree: TREE_A, runs: ["run-1"] } },
        { id: "ev-2", kind: "contract-spec-and-test", obligation: "contract-spec-and-test", recorded_at: "2026-10-05T08:00:00Z", detail },
      ],
    });
    return state;
  };
  const detail = { tree: TREE_A, check: "ev-1", documents: ["api/openapi.yaml"], tests: ["src/api/orders.test.js"] };
  assert.deepStrictEqual(contract.validateState(settled(detail)), { ok: true, errors: [] });
  assert.strictEqual(contract.validateState(settled({ ...detail, tree: TREE_B })).ok, false, "check on another tree");
  assert.strictEqual(contract.validateState(settled({ ...detail, documents: [] })).ok, false, "no document");
  assert.strictEqual(contract.validateState(settled({ ...detail, tests: [] })).ok, false, "no test");
  assert.strictEqual(contract.validateState(settled({ ...detail, check: "ev-9" })).ok, false, "no check");
});

test("check-run evidence names passing check runs on its own tree", () => {
  const checkRun = (overrides) => run("run-1", { purpose: "checks", name: "test", command: "npm test", ...overrides });
  const settled = (runs, detail = { tree: TREE_A, runs: ["run-1"] }) => {
    const state = validState({
      runs,
      evidence: [{ id: "ev-1", kind: "check-run", obligation: "checks-pass", recorded_at: "2026-10-05T08:00:00Z", detail }],
    });
    state.obligations[0] = { id: "checks-pass", signal: "always", status: "satisfied", evidence: ["ev-1"] };
    return state;
  };
  assert.strictEqual(contract.validateState(settled([checkRun()])).ok, true);
  assert.strictEqual(contract.validateState(settled([checkRun({ exit_code: 2 })])).ok, false, "failing check");
  assert.strictEqual(contract.validateState(settled([checkRun({ tree: TREE_B })])).ok, false, "other tree");
  assert.strictEqual(contract.validateState(settled([checkRun()], { tree: TREE_A, runs: [] })).ok, false, "no runs");
});

test("a withdrawn obligation needs a reason", () => {
  const state = validState();
  state.obligations[1] = { id: "repro-test", signal: "bug-fix", status: "withdrawn", evidence: [] };
  assert.strictEqual(contract.validateState(state).ok, false);
});

test("a resolved gate needs the user's answer and its source", () => {
  const state = validState({ gates: [{ id: "irreversible-operation", status: "resolved" }] });
  assert.strictEqual(contract.validateState(state).ok, false);
  state.gates[0] = { id: "irreversible-operation", status: "resolved", answer: "approve", source: "AskUserQuestion" };
  assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] });
});

function ambiguousState(overrides = {}) {
  return validState({
    intent: { request: "Improve the login.", kind: null, summary: null, acceptance: null },
    signals: [],
    obligations: [],
    gates: [{ id: "ambiguous-intent", status: "open" }],
    ...overrides,
  });
}

test("an open ambiguous-intent gate allows an unresolved intent that keeps the request", () => {
  assert.deepStrictEqual(contract.validateState(ambiguousState()), { ok: true, errors: [] });

  const withoutRequest = ambiguousState({ intent: { kind: null, summary: null, acceptance: null } });
  assert.ok(contract.validateState(withoutRequest).errors.some((e) => e.includes("intent.request")));
});

test("an unresolved intent is invalid once the ambiguous-intent gate is not open", () => {
  const resolvedGate = ambiguousState({
    gates: [{ id: "ambiguous-intent", status: "resolved", answer: "fix the timeout", source: "AskUserQuestion" }],
  });
  assert.ok(contract.validateState(resolvedGate).errors.some((e) => e.includes("intent.kind")));
});

test("no signal or obligation exists while the intent is ambiguous", () => {
  const signalled = ambiguousState({
    signals: [{ id: "always", reason: "every change", source: "declaration" }],
    obligations: [{ id: "checks-pass", signal: "always", status: "pending", evidence: [] }],
  });
  const { errors } = contract.validateState(signalled);
  assert.ok(errors.some((e) => e.includes("no signal")));
  assert.ok(errors.some((e) => e.includes("no obligation")));
});

test("[E1.49] a gate carries the turns of its opening and answer, and an answer before a turn end is user-unverified", () => {
  const gate = (fields) => validState({ gates: [{ id: "irreversible-operation", ...fields }] });
  const valid = [
    { status: "open", opened_turn: 3 },
    { status: "open", opened_turn: null },
    { status: "resolved", answer: "yes", source: "user", opened_turn: 3, resolved_turn: 4 },
    // A count that started again after the gate opened.
    { status: "resolved", answer: "yes", source: "user", opened_turn: 5, resolved_turn: 2 },
    { status: "resolved", answer: "yes", source: "user", opened_turn: 3 },
    { status: "resolved", answer: "yes", source: "user-unverified", declared_source: "user", unverified_reason: "no turn ended", opened_turn: 3, resolved_turn: 3 },
    { status: "resolved", answer: "yes", source: "user-unverified", opened_turn: null, resolved_turn: null },
  ];
  for (const fields of valid) assert.deepStrictEqual(contract.validateState(gate(fields)), { ok: true, errors: [] }, JSON.stringify(fields));
  const invalid = [
    [{ status: "open", opened_turn: -1 }, /opened_turn must be a turn count/],
    [{ status: "open", opened_turn: "3" }, /opened_turn must be a turn count/],
    [{ status: "open", opened_turn: 3, resolved_turn: 4 }, /turn of an answer without/],
    [{ status: "resolved", answer: "yes", source: "user", resolved_turn: 4 }, /turn of an answer without/],
    [{ status: "resolved", answer: "yes", source: "user", opened_turn: 3, resolved_turn: 3 }, /answered user without a turn end/],
    [{ status: "resolved", answer: "yes", source: "user", opened_turn: null, resolved_turn: 4 }, /answered user without a turn end/],
    [{ status: "resolved", answer: "yes", source: "user", declared_source: "user", unverified_reason: "no turn ended" }, /declared user must be recorded user-unverified/],
    [{ status: "resolved", answer: "yes", source: "user-unverified", declared_source: "user" }, /declared user must be recorded user-unverified/],
    [{ status: "resolved", answer: "yes", source: "user-unverified", unverified_reason: "no turn ended" }, /declared user must be recorded user-unverified/],
  ];
  for (const [fields, error] of invalid) {
    const { ok, errors } = contract.validateState(gate(fields));
    assert.strictEqual(ok, false, JSON.stringify(fields));
    assert.match(errors.join("; "), error);
  }
});

test("a signal carries the turn of its record, and its retraction by an answer before a turn end is user-unverified", () => {
  const reason = "persistent data: src/a.js uses writeFile";
  const signal = (fields) => validState({ signals: [{ id: "always", reason: "every change", source: "declaration", ...fields }] });
  assert.deepStrictEqual(contract.validateState(signal({ recorded_turn: 0 })), { ok: true, errors: [] });
  for (const turn of [-1, "3", null, 1.5]) assert.match(contract.validateState(signal({ recorded_turn: turn })).errors.join("; "), /recorded_turn must be a turn count/);

  const base = { id: "persistent-data", reason, source: "diff", retract_reason: "no stored data", confirmed_by: reason, hits: ["src/a.js uses writeFile: w()"], answer: "No stored data.", answer_source: "user" };
  const retraction = (fields) => validState({ retracted: [{ ...base, ...fields }] });
  const valid = [
    {},
    { recorded_turn: 3, resolved_turn: 4 },
    { recorded_turn: 5, resolved_turn: 2 },
    { recorded_turn: 3 },
    { answer_source: "user-unverified", declared_source: "user", unverified_reason: "no turn ended", recorded_turn: 3, resolved_turn: 3 },
    { answer_source: "user-unverified", declared_source: "user", unverified_reason: "no count", recorded_turn: 0, resolved_turn: null },
  ];
  for (const fields of valid) assert.deepStrictEqual(contract.validateState(retraction(fields)), { ok: true, errors: [] }, JSON.stringify(fields));
  const invalid = [
    [{ recorded_turn: -1 }, /recorded_turn must be a turn count/],
    [{ recorded_turn: 3, resolved_turn: "4" }, /resolved_turn must be a turn count or null/],
    [{ resolved_turn: 4 }, /turn of an answer without/],
    [{ recorded_turn: 3, resolved_turn: 3 }, /answered user without a turn end/],
    [{ recorded_turn: 3, resolved_turn: null }, /answered user without a turn end/],
    [{ declared_source: "user", unverified_reason: "no turn ended" }, /declared user must be recorded user-unverified/],
    [{ answer_source: "user-unverified", declared_source: "user" }, /declared user must be recorded user-unverified/],
  ];
  for (const [fields, error] of invalid) {
    const { ok, errors } = contract.validateState(retraction(fields));
    assert.strictEqual(ok, false, JSON.stringify(fields));
    assert.match(errors.join("; "), error);
  }
  const plain = validState({ retracted: [{ id: "public-contract", reason: "r", source: "declaration", retract_reason: "not touched", recorded_turn: 3 }] });
  assert.match(contract.validateState(plain).errors.join("; "), /keeps the turn fence only for the user's answer/);
});

test("[REQ-idd-030] a gate keeps the recommendation of each question, and a delegated answer keeps its run, its recommendations and a turn end", () => {
  const delegated = { status: "resolved", answer: "Q? → A.", source: "delegated", run: "run-1", recommendations: [{ question: "Q?", answer: "A." }], opened_turn: 3, resolved_turn: 4 };
  const gate = (fields, id = "open-facts") => validState({ facts: { open: ["Q?", "R?"] }, gates: [{ id, ...fields }] });
  const valid = [
    { status: "open", recommendations: [{ question: "Q?", answer: "A." }, { question: "R?", none: true }] },
    { status: "open", recommendations: [] },
    { status: "resolved", answer: "yes", source: "user", recommendations: [{ question: "Q?", none: true }] },
    delegated,
    // A count that started again after the gate opened.
    { ...delegated, opened_turn: 5, resolved_turn: 2 },
  ];
  for (const fields of valid) assert.deepStrictEqual(contract.validateState(gate(fields)), { ok: true, errors: [] }, JSON.stringify(fields));
  const invalid = [
    [{ status: "open", recommendations: [{ question: "Q?", answer: "A." }, { question: "Q?", answer: "B." }] }, /recommendations must name each question once/],
    [{ status: "open", recommendations: [{ question: "Q?", answer: "A.", none: true }] }, /recommendations must name each question once/],
    [{ status: "open", recommendations: [{ question: "Q?", none: false }] }, /recommendations must name each question once/],
    [{ status: "open", recommendations: [{ question: "Q?", answer: " " }] }, /recommendations must name each question once/],
    [{ status: "open", recommendations: [{ question: "Q?", answer: "A.", why: "x" }] }, /recommendations must name each question once/],
    [{ status: "open", recommendations: { question: "Q?" } }, /recommendations must name each question once/],
    [{ status: "resolved", answer: "yes", source: "user", run: "run-1" }, /run names the automatic run of a delegated answer/],
    [{ ...delegated, run: "Run_1" }, /run names the automatic run of a delegated answer/],
    [{ ...delegated, run: "r".repeat(65) }, /run names the automatic run of a delegated answer/],
    [{ ...delegated, run: undefined }, /answered delegated must name its run/],
    [{ ...delegated, recommendations: undefined }, /keep the recommendations it was answered with/],
    [{ ...delegated, recommendations: [{ question: "Q?", none: true }] }, /keep the recommendations it was answered with/],
    [{ ...delegated, resolved_turn: undefined }, /answered delegated without a turn end/],
    [{ ...delegated, resolved_turn: 3 }, /answered delegated without a turn end/],
    [{ ...delegated, opened_turn: null, resolved_turn: null }, /answered delegated without a turn end/],
  ];
  for (const [fields, error] of invalid) {
    const { ok, errors } = contract.validateState(gate(fields));
    assert.strictEqual(ok, false, JSON.stringify(fields));
    assert.match(errors.join("; "), error);
  }
  // Only the delegable gates take it, and never a retraction.
  assert.match(contract.validateState(gate(delegated, "irreversible-operation")).errors.join("; "), /gate irreversible-operation takes no delegated answer/);
  const retraction = { id: "persistent-data", reason: "r", source: "diff", retract_reason: "no data", confirmed_by: "r", hits: ["a"], answer: "No data.", answer_source: "delegated" };
  assert.match(contract.validateState(validState({ retracted: [retraction] })).errors.join("; "), /with the user's answer needs/);
});

// The state grows without a new schema (ADR 0009): the contract published
// before delegated answers, which the CLI of that version validates every
// state with, still accepts one that holds them. CI clones the whole history.
test("[REQ-idd-030] the contract of v2.187.1 still accepts a state with recommendations and a delegated answer", (t) => {
  const tag = "v2.187.1";
  const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (git("rev-parse", "--verify", "--quiet", `${tag}^{commit}`).status !== 0) return t.skip(`${tag} is not in this clone`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "idd-contract-previous-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ["idd-contract.js", "idd-facts.js", "idd-impact.js"]) {
    const shown = git("show", `${tag}:scripts/lib/${name}`);
    assert.strictEqual(shown.status, 0, shown.stderr);
    fs.writeFileSync(path.join(dir, name), shown.stdout);
  }
  const previous = require(path.join(dir, "idd-contract.js"));
  const state = validState({
    facts: { open: ["Q?", "R?"] },
    gates: [
      { id: "open-facts", status: "resolved", opened_turn: 3, recommendations: [{ question: "Q?", answer: "A." }, { question: "R?", answer: "B." }], answer: "Q? → A.\nR? → B.", source: "delegated", run: "run-1", resolved_at: "2026-11-25T10:00:00.000Z", resolved_turn: 4 },
      { id: "irreversible-operation", status: "open", reason: "drop the old pages", operations: ["drop the old pages"], opened_turn: 4, recommendations: [{ question: contract.GATE_QUESTIONS["irreversible-operation"], none: true }] },
    ],
  });
  assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] });
  assert.deepStrictEqual(previous.validateState(state), { ok: true, errors: [] });
});

test("[REQ-idd-030] each gate has its questions, and status, close and the log name a delegated answer with its run", () => {
  assert.deepStrictEqual(Object.keys(contract.GATE_QUESTIONS).sort(), [...contract.GATES].sort());
  const state = validState({ facts: { open: ["Q?", "R?"] } });
  assert.deepStrictEqual(contract.gateQuestions(state, { id: "open-facts" }), ["Q?", "R?"]);
  assert.deepStrictEqual(contract.gateQuestions(state, { id: "contract-removal", hits: ["a.md removes route: GET /x"] }), ["a.md removes route: GET /x"]);
  assert.deepStrictEqual(contract.gateQuestions(state, { id: "review-limit" }), [contract.GATE_QUESTIONS["review-limit"]]);
  // The options of a question the gate no longer asks are left out (E1.158).
  const two = [{ label: "A", why: "a" }, { label: "B", why: "b" }];
  const gate = { id: "open-facts", options: [{ question: "R?", options: two }, { question: "Old?", options: two }, { question: "Q?", options: two }] };
  assert.deepStrictEqual(contract.currentOptions(state, gate), [{ question: "Q?", options: two }, { question: "R?", options: two }]);
  assert.strictEqual(contract.optionText(two[0]), "A: a");

  const answered = { ...state, gates: [{ id: "open-facts", status: "resolved", answer: "Q? → A.", source: "delegated", run: "run-1", resolved_at: "2026-11-25T10:00:00.000Z" }, { id: "irreversible-operation", status: "resolved", answer: "yes", source: "user" }] };
  assert.deepStrictEqual(contract.delegatedAnswers(answered), [{ gate: "open-facts", run: "run-1", at: "2026-11-25T10:00:00.000Z", answer: "Q? → A." }]);
  assert.deepStrictEqual(contract.userLog(answered).answers.map((entry) => [entry.label, entry.source]), [["irreversible-operation", "user"], ["open-facts", "delegated, run run-1"]]);
  for (const [value, ok] of [["run-1", true], ["r".repeat(64), true], ["r".repeat(65), false], ["Run-1", false], ["run--1", false], ["", false], [undefined, false]]) {
    assert.strictEqual(contract.isAutoRunId(value), ok, String(value));
  }
});

test("[E1.158] only open-facts and user-decision hold options: each question once, 2 to 4 options, each a label unique in it and its why on one line", () => {
  const two = [{ label: "Sí", why: "lo recomendado" }, { label: "No", why: "deja todo como está" }];
  const gate = (options, id = "open-facts", fields = {}) => validState({ ...(id === "open-facts" ? { facts: { open: ["Q?", "R?"] } } : {}), gates: [{ id, status: "open", ...fields, options }] });
  const valid = [
    gate([{ question: "Q?", options: two }]),
    gate([{ question: "Q?", options: two }, { question: "R?", options: [...two, { label: "Otra", why: "x" }, { label: "Y otra", why: "y" }] }]),
    gate([], "open-facts"),
    gate([{ question: "Ask?", options: two }], "user-decision", { reason: "Ask?" }),
    // An answered gate keeps the options it was asked with.
    gate([{ question: "Q?", options: two }], "open-facts", { status: "resolved", answer: "Q? → Sí: lo recomendado", source: "user" }),
  ];
  for (const state of valid) assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] }, JSON.stringify(state.gates));
  const shape = /gate open-facts options must name each question once, with 2 to 4 options of one line each/;
  const invalid = [
    [gate([{ question: "Q?", options: two }], "irreversible-operation", { reason: "drop" }), /gate irreversible-operation: only open-facts and user-decision hold options/],
    [gate({ question: "Q?", options: two }), shape],
    [gate([{ question: "Q?", options: [two[0]] }]), shape],
    [gate([{ question: "Q?", options: [...two, ...two.map((option) => ({ ...option, label: `${option.label}!` })), { label: "5", why: "5" }] }]), shape],
    [gate([{ question: "Q?", options: [two[0], { label: "sí", why: "otra" }] }]), shape],
    [gate([{ question: "Q?", options: two }, { question: "Q?", options: two }]), shape],
    [gate([{ question: " ", options: two }]), shape],
    [gate([{ question: "Q?", options: two, recommended: 0 }]), shape],
    [gate([{ question: "Q?", options: [two[0], { label: "No", why: "deja\ntodo" }] }]), shape],
    [gate([{ question: "Q?", options: [two[0], { label: "No", why: " " }] }]), shape],
    [gate([{ question: "Q?", options: [two[0], { label: "No", why: "x", recommended: true }] }]), shape],
  ];
  for (const [state, error] of invalid) {
    const { ok, errors } = contract.validateState(state);
    assert.strictEqual(ok, false, JSON.stringify(state.gates));
    assert.match(errors.join("; "), error);
  }
});

// The state grows without a new schema (ADR 0009): the contract published
// before the options of a gate still accepts a state that holds them, so the
// CLI of that version reads a change this one asked. CI clones the whole
// history.
test("[E1.158] the contract of v2.214.0 still accepts a state with the options of its questions", (t) => {
  const tag = "v2.214.0";
  const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (git("rev-parse", "--verify", "--quiet", `${tag}^{commit}`).status !== 0) return t.skip(`${tag} is not in this clone`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "idd-contract-options-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ["idd-contract.js", "idd-facts.js", "idd-impact.js"]) {
    const shown = git("show", `${tag}:scripts/lib/${name}`);
    assert.strictEqual(shown.status, 0, shown.stderr);
    fs.writeFileSync(path.join(dir, name), shown.stdout);
  }
  const previous = require(path.join(dir, "idd-contract.js"));
  const two = [{ label: "Sí", why: "lo recomendado" }, { label: "No", why: "deja todo como está" }];
  const state = validState({
    facts: { open: ["Q?", "R?"] },
    gates: [
      { id: "open-facts", status: "resolved", options: [{ question: "Q?", options: two }, { question: "R?", options: two }], opened_turn: 3, recommendations: [{ question: "Q?", answer: "Sí: lo recomendado" }, { question: "R?", answer: "Sí: lo recomendado" }], answer: "Q? → Sí: lo recomendado\nR? → Sí: lo recomendado", source: "delegated", run: "run-1", resolved_at: "2026-11-25T10:00:00.000Z", resolved_turn: 4 },
      { id: "user-decision", status: "open", reason: "Ask?", options: [{ question: "Ask?", options: two }], opened_turn: 4 },
    ],
  });
  assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] });
  assert.deepStrictEqual(previous.validateState(state), { ok: true, errors: [] });
});

test("a gate may carry a reason, which must be text", () => {
  const state = validState({ gates: [{ id: "irreversible-operation", status: "open", reason: "drops customers.fax_number" }] });
  assert.deepStrictEqual(contract.validateState(state), { ok: true, errors: [] });
  state.gates[0].reason = 42;
  assert.strictEqual(contract.validateState(state).ok, false);
});

test("an irreversible-operation entry lists the operations it asks about as text (gate bypass)", () => {
  const gate = (operations) => validState({ gates: [{ id: "irreversible-operation", status: "open", reason: "irreversible operation: declared drop-table", operations }] });
  assert.deepStrictEqual(contract.validateState(gate(["declared drop-table"])), { ok: true, errors: [] });
  for (const operations of [[], "declared drop-table", ["declared drop-table", 3], [""]]) {
    const { ok, errors } = contract.validateState(gate(operations));
    assert.strictEqual(ok, false, JSON.stringify(operations));
    assert.match(errors.join("; "), /irreversible-operation must list the operations it asks about/);
  }
  const other = validState({ gates: [{ id: "adr-amend-or-contradict", status: "open", operations: ["x"] }] });
  assert.match(contract.validateState(other).errors.join("; "), /only irreversible-operation lists operations/);
});

// ---------------------------------------------------------------------------
// Withdrawal and close (REQ-idd-006, REQ-idd-009)
// ---------------------------------------------------------------------------

test("withdrawal is refused while an active signal still derives the obligation", () => {
  assert.deepStrictEqual(contract.canWithdraw(validState(), "repro-test"), {
    ok: false,
    reason: "signal bug-fix still derives repro-test",
  });
  const recomputed = validState();
  recomputed.signals = recomputed.signals.filter((s) => s.id !== "bug-fix");
  assert.deepStrictEqual(contract.canWithdraw(recomputed, "repro-test"), { ok: true });
});

test("close is refused while an obligation is pending or a gate is open", () => {
  assert.deepStrictEqual(contract.canClose(validState()), { ok: false, blocking: ["checks-pass", "repro-test"] });

  const gated = validState({
    obligations: [],
    signals: [],
    gates: [{ id: "irreversible-operation", status: "open" }],
  });
  assert.deepStrictEqual(contract.canClose(gated), { ok: false, blocking: ["gate:irreversible-operation"] });

  const settled = validState({
    evidence: [{ id: "ev-1", kind: "check-run", obligation: "checks-pass", recorded_at: "2026-10-05T08:00:00Z" }],
  });
  settled.obligations = [
    { id: "checks-pass", signal: "always", status: "satisfied", evidence: ["ev-1"] },
    { id: "repro-test", signal: "bug-fix", status: "withdrawn", evidence: [], withdrawn_reason: "not a bug after all" },
  ];
  assert.deepStrictEqual(contract.canClose(settled), { ok: true, blocking: [] });
});

test("closed_at must be the ISO 8601 UTC close time, since it names the archive", () => {
  const closed = (closedAt) => validState({ status: "closed", closed_at: closedAt });
  assert.deepStrictEqual(contract.validateState(closed("2026-10-26T10:00:00.000Z")).errors, []);
  for (const closedAt of ["../../../x", "2026-10-26", "2026-10-26T10:00:00+02:00"]) {
    assert.ok(contract.validateState(closed(closedAt)).errors.includes("closed_at is the close time of a closed change, as an ISO 8601 UTC timestamp"), closedAt);
  }
});

test("signalGaps names each obligation an active signal derives that the state withdrew or lost (B2)", () => {
  assert.deepStrictEqual(contract.signalGaps(validState()), []);
  const edited = validState();
  edited.obligations = [{ id: "repro-test", signal: "bug-fix", status: "withdrawn", evidence: [], withdrawn_reason: "edited by hand" }];
  assert.deepStrictEqual(contract.signalGaps(edited), [
    { obligation: "checks-pass", signal: "always", status: "missing" },
    { obligation: "repro-test", signal: "bug-fix", status: "withdrawn" },
  ]);
  edited.signals = edited.signals.filter((signal) => signal.id === "bug-fix");
  edited.obligations[0].status = "pending";
  assert.deepStrictEqual(contract.signalGaps(edited), [], "an obligation no active signal derives is no gap");
});

test("checks-changed names the checks it approves (E1.44, B7)", () => {
  const checks = [{ name: "test", command: "npm test" }];
  assert.ok(contract.validateState(validState({ gates: [{ id: "checks-changed", status: "open", reason: "r", checks }] })).ok);
  // A scoped check carries its paths (E1.67).
  const scoped = [...checks, { name: "e2e", command: "npm run e2e", paths: ["src/**"] }];
  assert.ok(contract.validateState(validState({ gates: [{ id: "checks-changed", status: "open", reason: "r", checks: scoped }] })).ok);
  const e2e = (paths) => [{ name: "e2e", command: "npm run e2e", paths }];
  for (const bad of [undefined, [{ name: "test" }], [{ name: "test", command: "" }], [{ name: "test", command: "x", extra: 1 }], e2e([]), e2e([""]), e2e("src/**"), [{ name: "e2e", command: "x", paths: ["a"], extra: 1 }]]) {
    const result = contract.validateState(validState({ gates: [{ id: "checks-changed", status: "open", checks: bad }] }));
    assert.ok(result.errors.some((error) => error.includes("checks-changed must list the checks")), JSON.stringify(bad));
  }
});

test("[B9] contract-removal lists the removed lines it asks about", () => {
  const hits = ["docs/guide.md removes API: Test: `POST /login` returns 401"];
  assert.ok(contract.validateState(validState({ gates: [{ id: "contract-removal", status: "open", reason: "r", hits }] })).ok);
  for (const bad of [undefined, [], [""], "docs/guide.md removes API: x", [1]]) {
    const result = contract.validateState(validState({ gates: [{ id: "contract-removal", status: "open", reason: "r", hits: bad }] }));
    assert.ok(result.errors.some((error) => error.includes("contract-removal must list the removed lines")), JSON.stringify(bad));
  }
  const elsewhere = contract.validateState(validState({ gates: [{ id: "open-facts", status: "open", hits }] }));
  assert.ok(elsewhere.errors.some((error) => error.includes("only contract-removal lists hits")), JSON.stringify(elsewhere.errors));
});

test("[E1.53] checks-changed may name the ceremony settings it approves", () => {
  const checks = [{ name: "test", command: "npm test" }];
  const config = { strict_tdd: false, impact: { exclude: ["src/auth/**"] }, contracts: {} };
  assert.ok(contract.validateState(validState({ gates: [{ id: "checks-changed", status: "open", reason: "r", checks, config }] })).ok);
  for (const bad of [null, [], { strict_tdd: "false", impact: {}, contracts: {} }, { strict_tdd: false, impact: [], contracts: {} }, { strict_tdd: false, impact: {} }, { ...config, mode: "idd" }]) {
    const result = contract.validateState(validState({ gates: [{ id: "checks-changed", status: "open", checks, config: bad }] }));
    assert.ok(result.errors.some((error) => error.includes("checks-changed must name the settings")), JSON.stringify(bad));
  }
});

test("an answered open-facts entry may outlive the facts a raised intent replaced, an open one may not (E1.44)", () => {
  const answered = { id: "open-facts", status: "resolved", answer: "No.", source: "user" };
  assert.ok(contract.validateState(validState({ facts: { basis: "Nothing is open." }, gates: [answered] })).ok);
  const asking = contract.validateState(validState({ facts: { basis: "Nothing is open." }, gates: [{ id: "open-facts", status: "open" }] }));
  assert.ok(asking.errors.includes("the open-facts gate needs open facts, not a basis"));
  assert.ok(!contract.validateState(validState({ gates: [answered] })).ok, "a gate still needs facts");
});

test("[E1.53] REQ-idd-014 contrasts the checks and the ceremony settings with the base, and names no open limit", () => {
  const section = requirementSection(readSpec(), "REQ-idd-014").replace(/\s+/g, " ");
  assert.match(section, /in its checks \(name, command, paths or order\) or in its ceremony settings/);
  assert.match(section, /What the configuration declares therefore cannot lower the derived obligations without the user's answer/);
  assert.doesNotMatch(section, /read from the working tree/);
});

test("[REQ-idd-003] changelog_line is optional and one line of text (#512)", () => {
  assert.deepStrictEqual(contract.validateState(validState({ changelog_line: "Fix two typos." })), { ok: true, errors: [] });
  for (const bad of ["", "  ", "two\nlines", 3, null]) {
    assert.strictEqual(contract.validateState(validState({ changelog_line: bad })).ok, false, JSON.stringify(bad));
  }
});

test("[REQ-idd-003] commit_message is optional, a subject of one line and an optional body (E1.140)", () => {
  for (const good of [{ subject: "fix(idd): confirmar" }, { subject: "fix(idd): confirmar", body: "Por qué.\n\n- Qué." }]) {
    assert.deepStrictEqual(contract.validateState(validState({ commit_message: good })), { ok: true, errors: [] });
  }
  for (const bad of ["fix: confirmar", null, [], {}, { subject: " " }, { subject: "fix: a\nb" }, { subject: "fix: a", body: "" }, { subject: "fix: a", body: 3 }, { subject: "fix: a", trailer: "x" }]) {
    assert.strictEqual(contract.validateState(validState({ commit_message: bad })).ok, false, JSON.stringify(bad));
  }
});

test("[REQ-idd-003] completes is optional and names another change (#513)", () => {
  assert.deepStrictEqual(contract.validateState(validState({ completes: "other-change" })), { ok: true, errors: [] });
  for (const bad of ["", 3, null, validState().change]) {
    assert.strictEqual(contract.validateState(validState({ completes: bad })).ok, false, JSON.stringify(bad));
  }
});

test("[E1.112] every archived state still validates once user-decision joins the gates", () => {
  const archive = path.join(ROOT, contract.ARCHIVE_ROOT);
  const states = fs.readdirSync(archive, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(archive, entry.name, contract.STATE_FILE))
    .filter((file) => fs.existsSync(file));
  assert.ok(states.length > 0, "the repository keeps archived changes");
  for (const file of states) {
    assert.deepStrictEqual(contract.validateState(JSON.parse(fs.readFileSync(file, "utf8"))), { ok: true, errors: [] }, path.relative(ROOT, file));
  }
});

// Risk level (E1.79, REQ-idd-035)

const RISK_CASES = path.join(ROOT, "internal", "testdata", "risk-level", "cases.json");

function riskState({ kind, signals, raise }) {
  const state = validState({
    intent: kind === null ? { kind: null, summary: null, acceptance: null, request: "improve it" } : { kind, summary: "S.", acceptance: "A." },
    signals: signals.map((id) => ({ id, reason: `reason of ${id}`, source: "declaration" })),
  });
  if (raise) state.risk_raise = { level: raise, reason: `raised to ${raise}` };
  return state;
}

test("[REQ-idd-035] the shared corpus fixes the level of each kind of change", () => {
  const { cases } = JSON.parse(fs.readFileSync(RISK_CASES, "utf8"));
  assert.ok(cases.length > 0);
  for (const entry of cases) {
    assert.strictEqual(contract.riskOf(riskState(entry))?.level ?? null, entry.level, entry.name);
  }
  // Every kind has its level, and every signal that raises one is a K1 floor signal.
  assert.deepStrictEqual(Object.keys(contract.RISK_TABLE.kinds).sort(), [...contract.INTENT_KINDS].sort());
  assert.deepStrictEqual(Object.keys(contract.RISK_TABLE.signals), ["public-contract", "persistent-data", "security-boundary"]);
  const named = new Set(cases.flatMap((entry) => [entry.kind, ...entry.signals]));
  for (const id of [...contract.INTENT_KINDS, ...contract.SIGNALS.map((signal) => signal.id)]) assert.ok(named.has(id), `the corpus covers ${id}`);
});

test("[REQ-idd-035] the level names what sustains it, and the table wins a tie with the raise", () => {
  assert.deepStrictEqual(contract.riskOf(riskState({ kind: "docs", signals: ["always"] })), {
    level: "passive",
    source: "kind",
    reason: "kind docs",
  });
  // The first high signal recorded sustains it.
  assert.deepStrictEqual(contract.riskOf(riskState({ kind: "bug", signals: ["always", "security-boundary", "public-contract"] })), {
    level: "high",
    source: "signal",
    signal: "security-boundary",
    reason: "reason of security-boundary",
  });
  assert.deepStrictEqual(contract.riskOf(riskState({ kind: "docs", signals: ["always"], raise: "high" })), { level: "high", source: "model", reason: "raised to high" });
  assert.strictEqual(contract.riskOf(riskState({ kind: "refactor", signals: ["always"], raise: "standard" })).source, "kind");
  assert.strictEqual(contract.riskOf(riskState({ kind: "feature", signals: ["public-contract"], raise: "high" })).source, "signal");
});

test("pause_reason is optional and must be nonblank text", () => {
  assert.ok(contract.validateState(validState()).ok);
  assert.ok(contract.validateState(validState({ pause_reason: "Until Friday" })).ok);
  for (const pause_reason of [null, true, {}, "  "]) {
    assert.ok(contract.validateState(validState({ pause_reason })).errors.includes("pause_reason must be non-empty text"));
  }
});

test("[REQ-idd-035] risk_raise holds a level above passive and its reason, and a state without it stays valid", () => {
  assert.deepStrictEqual(contract.validateState(validState()).errors, []);
  assert.deepStrictEqual(contract.validateState(validState({ risk_raise: { level: "high", reason: "touches billing" } })).errors, []);
  const message = "risk_raise must hold a level, standard or high, and its reason";
  for (const raise of [{ level: "passive", reason: "r" }, { level: "critical", reason: "r" }, { level: "high", reason: " " }, { level: "high" }, { level: "high", reason: "r", at: "now" }, null, "high"]) {
    assert.ok(contract.validateState(validState({ risk_raise: raise })).errors.includes(message), JSON.stringify(raise));
  }
  assert.ok(requirementSection(readSpec(), "REQ-idd-035").includes("`risk_raise`"));
});

// Execution profile (E1.94, REQ-idd-036)

const PROFILE_CASES = path.join(ROOT, "internal", "testdata", "execution-profile", "cases.json");

test("[REQ-idd-036] the shared corpus fixes the profile of each agent ospec hands work to, never below its floor in models.yaml", () => {
  const { parseModelsYaml } = require("../hooks/lib/model-tier.js");
  const { KNOWN_TIERS } = require("./model-resolver.js");
  const models = parseModelsYaml(fs.readFileSync(path.join(ROOT, "models.yaml"), "utf8"));
  const { cases } = JSON.parse(fs.readFileSync(PROFILE_CASES, "utf8"));
  assert.ok(cases.length > 0);
  for (const entry of cases) {
    if (entry.agent) assert.strictEqual(entry.floor, models.agents[entry.agent], `${entry.name}: the floor is the agent's tier in models.yaml`);
    const profile = contract.executionProfile({ level: entry.level, floor: entry.floor, files: entry.files, lines: entry.lines });
    if (entry.profile === null) {
      assert.strictEqual(profile, null, entry.name);
      continue;
    }
    const { reason, ...computed } = profile;
    assert.deepStrictEqual(computed, entry.profile, entry.name);
    assert.ok(reason.startsWith(`risk ${entry.level}, `), `${entry.name}: ${reason}`);
    assert.ok(contract.PROFILE_TIERS.indexOf(profile.tier) >= contract.PROFILE_TIERS.indexOf(entry.floor), `${entry.name}: below the floor`);
  }
  // The corpus covers each agent IDD hands work to, every level and both sizes.
  for (const agent of ["idd-worker", "review-trust", "review-correction"]) assert.ok(cases.some((entry) => entry.agent === agent), `the corpus covers ${agent}`);
  const { large } = contract.EXECUTION_PROFILE;
  const isLarge = (entry) => entry.files > large.files || entry.lines > large.lines;
  for (const level of contract.RISK_LEVELS) {
    for (const size of [false, true]) assert.ok(cases.some((entry) => entry.level === level && isLarge(entry) === size), `${level}${size ? ", large" : ""}`);
  }
  // The table ranks the tiers of models.yaml, names only known tiers, only raises the tier and caps the effort at xhigh, never max.
  assert.deepStrictEqual([...contract.PROFILE_TIERS].sort(), [...KNOWN_TIERS].sort());
  assert.deepStrictEqual(Object.keys(contract.EXECUTION_PROFILE.levels), [...contract.RISK_LEVELS]);
  for (const raise of Object.values(contract.EXECUTION_PROFILE.levels)) {
    assert.deepStrictEqual(Object.keys(raise).filter((key) => key !== "tier"), []);
    if (raise.tier) assert.ok(contract.PROFILE_TIERS.includes(raise.tier), raise.tier);
  }
  assert.strictEqual(contract.EXECUTION_PROFILE.effort_cap, "xhigh");
  assert.strictEqual(contract.EFFORT_LEVELS.at(-1), contract.EXECUTION_PROFILE.effort_cap);
  assert.ok(!contract.EFFORT_LEVELS.includes("max"));
  for (const entry of cases) assert.notStrictEqual(entry.profile?.effort_cap, "max", entry.name);
});

test("[REQ-idd-036] a large change keeps the bounds of a small one and only names its size in the reason", () => {
  for (const level of ["passive", "standard", "high"]) {
    for (const floor of ["session", "premium"]) {
      const small = contract.executionProfile({ level, floor, files: 1, lines: 1 });
      const large = contract.executionProfile({ level, floor, files: 40, lines: 5000 });
      assert.deepStrictEqual({ ...large, reason: "" }, { ...small, reason: "" }, `${level} on ${floor}`);
      assert.strictEqual(large.effort_cap, "xhigh");
      assert.ok(!("effort" in large), `${level} on ${floor} suggests no effort`);
      assert.match(large.reason, /, large: /);
    }
  }
});

test("[REQ-idd-036] the profile names its reason, and the size of a change counts its plan and its diff once", () => {
  assert.deepStrictEqual(contract.executionProfile({ level: "high", floor: "session", files: 22, lines: 900 }), {
    tier: "premium",
    effort_cap: "xhigh",
    reason: "risk high, 22 files and 900 lines, large: premium above the floor session",
  });
  assert.deepStrictEqual(contract.executionProfile({ level: "standard", floor: "premium", files: 1, lines: 1 }), {
    tier: "premium",
    effort_cap: "xhigh",
    reason: "risk standard, 1 file and 1 line: the floor premium",
  });
  const state = validState({ plan: { paths: ["src/a.js", "src/b.js"], work_units: 1, decision: false, operations: [] } });
  assert.deepStrictEqual(contract.changeSize(state, { paths: ["src/b.js", "test/b.test.js"], lines: 42 }), { files: 3, lines: 42 });
  assert.deepStrictEqual(contract.changeSize(state), { files: 2, lines: 0 });
});

test("[REQ-idd-036] the size of a change counts a file once in any spelling of it the plan keeps", () => {
  const planned = (...paths) => validState({ plan: { paths, work_units: 1, decision: false, operations: [] } });
  assert.deepStrictEqual(contract.changeSize(planned("src//util.js"), { paths: ["src/util.js"], lines: 3 }), { files: 1, lines: 3 });
  const spellings = planned("./src/a.js", "src/./b.js", "src//c.js", "src/d/", "src/d");
  assert.deepStrictEqual(contract.changeSize(spellings, { paths: ["src/a.js", "src/b.js", "src/c.js"] }), { files: 4, lines: 0 });
  // Neither `..`, an absolute path nor the case is resolved, and the state keeps its spellings.
  const kept = planned("src/../src/util.js", "/abs/src/util.js", "SRC/util.js");
  assert.deepStrictEqual(contract.changeSize(kept, { paths: ["src/util.js"] }), { files: 4, lines: 0 });
  assert.deepStrictEqual(kept.plan.paths, ["src/../src/util.js", "/abs/src/util.js", "SRC/util.js"]);
});

test("[REQ-idd-036] a saved user profile adds model and effort_floor as floors while keeping tier and effort_cap xhigh (E1.171)", () => {
  const custom = contract.executionProfile({
    level: "standard",
    floor: "session",
    files: 2,
    lines: 10,
    userProfile: { name: "rapido", model: "sonnet", effort: "low" },
  });
  assert.deepStrictEqual(custom, {
    tier: "session",
    effort_cap: "xhigh",
    saved_profile: "rapido",
    model: "sonnet",
    effort_floor: "low",
    reason: "risk standard, 2 files and 10 lines: the floor session; profile rapido (model sonnet, effort floor low)",
  });

  // High risk still enforces tier premium, and max effort is ignored.
  const highWithMax = contract.executionProfile({
    level: "high",
    floor: "session",
    files: 1,
    lines: 1,
    userProfile: { name: "bad", model: "sonnet", effort: "max" },
  });
  assert.strictEqual(highWithMax.tier, "premium");
  assert.strictEqual(highWithMax.effort_cap, "xhigh");
  assert.strictEqual(highWithMax.effort_floor, undefined);
  assert.strictEqual(highWithMax.model, "sonnet");

  // Explorer profile returns null when inferred and floors when configured.
  assert.strictEqual(contract.explorerProfile({ floor: "session" }), null);
  assert.deepStrictEqual(contract.explorerProfile({ floor: "session", userProfile: { name: "rapido", model: "haiku", effort: "low" } }), {
    tier: "session",
    effort_cap: "xhigh",
    saved_profile: "rapido",
    model: "haiku",
    effort_floor: "low",
    reason: "explorer: profile rapido (model haiku, effort floor low)",
  });
});

test("coverage permits distinct questions but never a mixed category or a scope cite (E1.167)", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const inputs = { category: "inputs", question: "Allow 0 pages?" };
  const scope = { category: "scope", question: "Include draft pages?" };
  const valid = (...entries) => contract.validateState(validState({
    intent: { kind: "feature", summary: "Show totals.", acceptance: "Shows 2 pages." },
    gates: [{ id: "open-facts", status: "open" }],
    facts: { coverage: [inputs, ...citedCoverage().slice(1), ...entries] },
  })).ok;
  assert.ok(valid({ ...inputs, question: "Limit totals to 99?" }, scope));
  assert.ok(!valid(inputs));
  assert.ok(!valid({ ...inputs, category: "scope" }));
  assert.ok(!valid(citedCoverage()[0]));
  assert.ok(!valid({ ...citedCoverage()[0], category: "scope" }));
  assert.ok(!valid({ ...scope, category: "unknown" }));
  const legacy = validState({
    intent: { kind: "feature", summary: "Show totals.", acceptance: "Shows 2 pages." },
    gates: [{ id: "open-facts", status: "open" }],
    facts: { coverage: [inputs, { ...inputs, category: "uniqueness" }, ...citedCoverage().slice(2)] },
  });
  assert.ok(contract.validateState(legacy).ok);
});
