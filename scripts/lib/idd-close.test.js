"use strict";

// E1.4 (c) ospec close: settle the living document, refuse while anything is
// pending and archive the change transactionally (openspec/specs/idd/spec.md,
// REQ-idd-004, REQ-idd-009, REQ-idd-017), and derive the knowledge records a
// cross-session memory may keep (REQ-idd-024).

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { EVIDENCE_MARKERS, LOG_MARKERS, validateState } = require("./idd-contract.js");
const { archiveChange, archiveName, checksCover, closeChange, knowledgeRecords, livingDocStatus, renderEvidence, requireResumable, staleEvidence } = require("./idd-close.js");
const { IddRecordError, recordIntent, recordSignal } = require("./idd-record.js");
const { serializeState } = require("./idd-store.js");

const TREE = `sha256:${"a".repeat(64)}`;
const AT = "2026-10-05T08:00:00.000Z";

function openTypo() {
  return recordIntent(null, { change: "fix-typo", kind: "docs", summary: "Fix a typo.", acceptance: "No typo.", noOpenFacts: true, basis: "The request fixes every behavior." }).state;
}

function satisfyChecks(state) {
  const next = structuredClone(state);
  next.runs = [{ id: "run-1", purpose: "checks", name: "test", command: "npm test", exit_code: 0, output_sha256: TREE, tree: TREE, recorded_at: AT }];
  next.evidence.push({ id: "ev-1", kind: "check-run", obligation: "checks-pass", recorded_at: AT, detail: { tree: TREE, runs: ["run-1"] } });
  next.obligations[0] = { ...next.obligations[0], status: "satisfied", evidence: ["ev-1"] };
  return next;
}

function assertCode(fn, code) {
  assert.throws(fn, (error) => error instanceof IddRecordError && error.code === code);
}

const DOC = [
  "# add-paging",
  "",
  "## Intent and acceptance",
  "",
  "Page the list.",
  "",
  "## Request and answers",
  "",
  LOG_MARKERS.start,
  LOG_MARKERS.end,
  "",
  "## Plan",
  "",
  "1. Count pages.",
  "",
  "## Decisions",
  "",
  "- Round up.",
  "",
  "## Evidence",
  "",
  EVIDENCE_MARKERS.start,
  EVIDENCE_MARKERS.end,
  "",
].join("\n");

test("close settles the change and names its archive by the close date", () => {
  const { state } = closeChange(satisfyChecks(openTypo()), { closedAt: AT });
  assert.strictEqual(state.status, "closed");
  assert.strictEqual(state.closed_at, AT);
  assert.strictEqual(archiveName(state), "2026-10-05-fix-typo");
  assert.ok(validateState(state).ok, validateState(state).errors.join("; "));
});

test("close is refused while an obligation is pending or a gate is open", () => {
  assertCode(() => closeChange(openTypo(), { closedAt: AT }), "close-refused");
  const gated = satisfyChecks(openTypo());
  gated.gates.push({ id: "irreversible-operation", status: "open" });
  assert.throws(() => closeChange(gated, { closedAt: AT }), /gate:irreversible-operation/);
  let bug = recordSignal(satisfyChecks(openTypo()), { id: "bug-fix", reason: "bug", source: "declaration" }).state;
  assert.throws(() => closeChange(bug, { closedAt: AT }), /repro-test/);
  bug = { ...bug, status: "closed" };
  assertCode(() => closeChange(bug, { closedAt: AT }), "change-closed");
});

// E1.75: a feature that cited every category and then took a public
// contract, persistent data or a security boundary asks before it closes.
test("close refuses a feature that owes a question with facts-unasked", () => {
  const { citedCoverage } = require("./idd-facts.js");
  const feature = recordIntent(null, { change: "add-codes", kind: "feature", summary: "Codes.", acceptance: "VERANO10 takes 10%.", coverage: citedCoverage() }).state;
  const settled = { ...satisfyChecks(feature), change: "add-codes" };
  assert.strictEqual(closeChange(settled, { closedAt: AT }).state.status, "closed", "no risk, no question");
  const risky = recordSignal(settled, { id: "security-boundary", reason: "declared a security boundary", source: "declaration" }).state;
  // trust-review stays pending, and the owed question is named first.
  assert.throws(
    () => closeChange(risky, { closedAt: AT }),
    (error) =>
      error.code === "facts-unasked" &&
      error.message === "close refused: declared a security boundary, and the feature asks no category of open-facts" &&
      error.how === "ospec next --change add-codes prints the record intent that asks one",
  );
});

test("close refuses an obligation an active signal derives that the state withdrew or lost, before anything else (B2)", () => {
  const withdrawn = satisfyChecks(openTypo());
  Object.assign(withdrawn.obligations[0], { status: "withdrawn", evidence: [], withdrawn_reason: "edited by hand" });
  assert.throws(
    () => closeChange(withdrawn, { closedAt: AT }),
    (error) => error.code === "close-refused" && /checks-pass is withdrawn while signal always derives it/.test(error.message) && error.how === "ospec check --change fix-typo reopens it",
  );
  const lost = recordSignal(satisfyChecks(openTypo()), { id: "multi-unit-or-decision", reason: "declared 2 work units", source: "declaration" }).state;
  lost.obligations = lost.obligations.filter((entry) => entry.id !== "living-doc");
  assert.throws(() => closeChange(lost, { closedAt: AT, livingDoc: livingDocStatus(DOC) }), /living-doc is missing while signal multi-unit-or-decision derives it/);
});

test("requireResumable lets a closed change archive only while it holds what close required (B2)", () => {
  const { state: closed } = closeChange(satisfyChecks(openTypo()), { closedAt: AT });
  assert.doesNotThrow(() => requireResumable(closed));
  const forged = { ...openTypo(), status: "closed", closed_at: AT };
  forged.gates.push({ id: "irreversible-operation", status: "open" });
  assert.throws(
    () => requireResumable(forged),
    (error) => error.code === "close-refused" && /fix-typo is marked closed with checks-pass, gate:irreversible-operation/.test(error.message),
  );
  const withdrawn = structuredClone(closed);
  Object.assign(withdrawn.obligations[0], { status: "withdrawn", evidence: [], withdrawn_reason: "edited by hand" });
  assert.throws(() => requireResumable(withdrawn), /checks-pass is withdrawn while signal always derives it/);
});

test("staleEvidence names the satisfied tree-bound obligations whose last evidence proves another tree (B2)", () => {
  const OTHER = `sha256:${"b".repeat(64)}`;
  const reads = [];
  const trees = (values) => ({ tree: () => (reads.push("tree"), values.tree), checkTree: () => (reads.push("checkTree"), values.checkTree) });
  const state = satisfyChecks(openTypo());
  assert.deepStrictEqual(staleEvidence(state, trees({ tree: OTHER, checkTree: TREE })), []);
  assert.deepStrictEqual(staleEvidence(state, trees({ tree: TREE, checkTree: OTHER })), ["checks-pass"]);

  state.obligations.push(
    { id: "migration-compat-and-test", signal: "persistent-data", status: "satisfied", evidence: ["ev-2"] },
    { id: "adr-impact-declaration", signal: "adr-or-quality-attribute", status: "satisfied", evidence: ["ev-3"] },
    { id: "boundary-tests", signal: "untested-product", status: "pending", evidence: [] },
  );
  state.evidence.push(
    { id: "ev-2", kind: "migration-test", obligation: "migration-compat-and-test", recorded_at: AT, detail: { run: "run-1", tree: TREE, plan: "rollback" } },
    { id: "ev-3", kind: "adr-impact-declaration", obligation: "adr-impact-declaration", recorded_at: AT, detail: { refs: ["adr:0002 conforms"], records: [] } },
  );
  assert.deepStrictEqual(staleEvidence(state, trees({ tree: OTHER, checkTree: TREE })), ["migration-compat-and-test"], "the migration test names the source tree");
  reads.length = 0;
  assert.deepStrictEqual(staleEvidence(openTypo(), trees({ tree: OTHER, checkTree: OTHER })), []);
  assert.deepStrictEqual(reads, [], "nothing satisfied reads no tree");
});

test("[E1.176] close refuses a stale or unbound pair even when the check tree matches", () => {
  const state = satisfyChecks(openTypo());
  const trees = { checkTree: () => TREE, tests: () => ({ "test/site.js": TREE }) };
  state.obligations.push({ id: "repro-test", signal: "bug-fix", status: "satisfied", evidence: ["ev-2"] });
  const detail = { red: "run-2", green: "run-3" };
  state.evidence.push({ id: "ev-2", kind: "repro-run-pair", obligation: "repro-test", detail });
  assert.deepStrictEqual(staleEvidence(state, trees), ["repro-test"]);
  detail.test_hashes = { "test/site.js": TREE };
  assert.deepStrictEqual(staleEvidence(state, trees), []);
  assert.deepStrictEqual(staleEvidence(state, { ...trees, tests: () => ({}) }), ["repro-test"]);
});

test("checksCover names the check evidence that covers the tree close leaves, and why it does not otherwise (#571)", () => {
  const SHA = "c".repeat(40);
  const wrote = ["idd/archive/2026-10-05-fix-typo", "CHANGELOG.md"];
  const reads = [];
  const tree = () => (reads.push("tree"), SHA);
  const state = satisfyChecks(openTypo());
  assert.deepStrictEqual(checksCover(state, { verified: true, wrote, tree }), { covered: true, evidence: "ev-1", tree: SHA, wrote, runs: [{ id: "run-1", name: "test", command: "npm test" }] });

  // #606: a covering result quotes the counts each run of the evidence
  // recorded, and nothing else of the run; a run of another evidence is not one.
  const counted = structuredClone(state);
  Object.assign(counted.runs[0], { tests: 5368, tests_passed: 5363, tests_skipped: 5 });
  counted.runs.push({ ...counted.runs[0], id: "run-2", name: "lint", command: "npm run lint", tests: 1 });
  assert.deepStrictEqual(checksCover(counted, { verified: true, wrote, tree }).runs, [
    { id: "run-1", name: "test", command: "npm test", tests: 5368, tests_passed: 5363, tests_skipped: 5 },
  ]);

  // A check the diff's paths left out never ran on the tree.
  const skipped = structuredClone(state);
  skipped.evidence[0].detail.skipped = [{ name: "e2e", reason: "no path of the diff matches its paths (web/**)" }];
  reads.length = 0;
  assert.deepStrictEqual(checksCover(skipped, { verified: true, wrote, tree }), {
    covered: false,
    evidence: "ev-1",
    tree: null,
    wrote,
    reason: "check e2e did not run in ev-1: no path of the diff matches its paths (web/**)",
  });
  // A close that finishes an earlier one compared no tree with the evidence.
  assert.match(checksCover(state, { verified: false, wrote, tree }).reason, /^this close finished an earlier one and did not compare the tree with ev-1$/);
  assert.deepStrictEqual(reads, [], "an uncovered tree is never read");
  // Without check-run evidence nothing covers it.
  const pending = checksCover(openTypo(), { verified: true, wrote: [], tree });
  assert.deepStrictEqual([pending.covered, pending.evidence, pending.reason], [false, null, "no check-run evidence satisfies checks-pass"]);
  const failing = () => {
    throw new Error("fatal: not a git repository");
  };
  assert.deepStrictEqual(checksCover(state, { verified: true, wrote, tree: failing }).reason, "git did not write the tree close leaves: fatal: not a git repository");
});

// #606: tests_passed and tests_skipped are optional fields a run gains. A state
// recorded before them stays valid as it is, and close quotes only the counts
// each run holds; nothing rewrites it.
test("a state whose runs predate the passed and skipped counts stays valid, and checks_cover quotes only what each run holds (#606)", () => {
  const tree = () => "c".repeat(40);
  const before = satisfyChecks(openTypo());
  before.runs[0].tests = 12;
  assert.ok(validateState(before).ok, validateState(before).errors.join("; "));
  assert.deepStrictEqual(JSON.parse(serializeState(before)), before);
  assert.deepStrictEqual(checksCover(before, { verified: true, wrote: [], tree }).runs, [{ id: "run-1", name: "test", command: "npm test", tests: 12 }]);

  const after = structuredClone(before);
  Object.assign(after.runs[0], { tests_passed: 11, tests_skipped: 1 });
  assert.ok(validateState(after).ok, validateState(after).errors.join("; "));
  assert.deepStrictEqual(checksCover(after, { verified: true, wrote: [], tree }).runs, [{ id: "run-1", name: "test", command: "npm test", tests: 12, tests_passed: 11, tests_skipped: 1 }]);
});

test("the living document must keep its sections with a plan and decisions", () => {
  assert.deepStrictEqual(livingDocStatus(DOC), { ok: true, reason: null });
  assert.match(livingDocStatus(DOC.replace("1. Count pages.", "")).reason, /Plan is empty/);
  assert.match(livingDocStatus(DOC.replace("- Round up.", "  ")).reason, /Decisions is empty/);
  assert.match(livingDocStatus(DOC.replace("## Plan", "## Steps")).reason, /sections .* in that order/);
  assert.match(livingDocStatus(DOC.replace(EVIDENCE_MARKERS.end, "")).reason, /evidence markers/);
  assert.match(livingDocStatus(null).reason, /change.md is missing/);
});

// E1.77: the log of the user's request and answers keeps its marker lines; a
// marker quoted inside an answer is not one.
test("the living document must keep the marker lines of its log", () => {
  assert.match(livingDocStatus(DOC.replace(`${LOG_MARKERS.end}\n`, "")).reason, /log markers/);
  assert.match(livingDocStatus(DOC.replace(`${LOG_MARKERS.start}\n`, "")).reason, /log markers/);
  const quoted = DOC.replace(`${LOG_MARKERS.start}\n${LOG_MARKERS.end}`, `> ${LOG_MARKERS.start}\n> ${LOG_MARKERS.end}`);
  assert.match(livingDocStatus(quoted).reason, /log markers/);
  assert.match(livingDocStatus(DOC.replace("## Request and answers\n\n", "")).reason, /sections .* in that order/);
});

// E4.16: the markers of the CLI say nothing; Decisions may stay empty when the
// plan declared no decision.
test("the CLI markers alone leave a section empty, and Decisions is optional without a decision", () => {
  const marked = DOC.replace("1. Count pages.", "<!-- ospec:plan:start -->\n<!-- ospec:plan:end -->")
    .replace("- Round up.", "<!-- ospec:decisions:start -->\n<!-- ospec:decisions:end -->");
  assert.match(livingDocStatus(marked).reason, /Plan is empty/);
  const planned = marked.replace("<!-- ospec:plan:start -->\n", "<!-- ospec:plan:start -->\n- Files: `src/pages.js`\n");
  assert.match(livingDocStatus(planned).reason, /Decisions is empty/);
  assert.deepStrictEqual(livingDocStatus(planned, { decisionRequired: false }), { ok: true, reason: null });
  const decided = planned.replace("<!-- ospec:decisions:start -->\n", "<!-- ospec:decisions:start -->\n- Round up.\n");
  assert.deepStrictEqual(livingDocStatus(decided), { ok: true, reason: null });
});

test("closing with living-doc records its evidence and writes only between the markers", () => {
  let state = satisfyChecks(openTypo());
  state = recordSignal(state, { id: "multi-unit-or-decision", reason: "declared 2 work units", source: "declaration" }).state;
  assertCode(() => closeChange(state, { closedAt: AT, livingDoc: livingDocStatus(DOC.replace("1. Count pages.", "")) }), "close-refused");

  const { state: closed } = closeChange(state, { closedAt: AT, livingDoc: livingDocStatus(DOC) });
  const entry = closed.evidence.find((item) => item.kind === "living-doc-current");
  assert.strictEqual(entry.obligation, "living-doc");
  assert.ok(validateState(closed).ok, validateState(closed).errors.join("; "));

  const rendered = renderEvidence(DOC, closed);
  assert.strictEqual(rendered.slice(0, rendered.indexOf(EVIDENCE_MARKERS.start)), DOC.slice(0, DOC.indexOf(EVIDENCE_MARKERS.start)));
  assert.match(rendered, /- ev-1: check-run for checks-pass/);
  assert.match(rendered, /- ev-2: living-doc-current for living-doc/);
  assert.strictEqual(renderEvidence(rendered, closed), rendered, "rendering twice changes nothing");
});

test("the evidence section says how a trust review was attested", () => {
  const state = { evidence: [{ id: "ev-1", kind: "frozen-review", obligation: "trust-review", recorded_at: AT, detail: { attestation: "relayed" } }] };
  assert.match(renderEvidence(DOC, state), new RegExp(`- ev-1: frozen-review for trust-review \\(${AT}, relayed\\)`));
});

function tempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "idd-close-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function writeChange(root, state, extra = {}) {
  const dir = path.join(root, "idd", state.change);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "state.yaml"), serializeState(state));
  for (const [name, content] of Object.entries(extra)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

test("archiving moves the closed change with the same inventory and is resumable", async (t) => {
  const root = tempRoot(t);
  const { state } = closeChange(satisfyChecks(openTypo()), { closedAt: AT });
  const origin = writeChange(root, state, { "change.md": DOC });

  const receipt = await archiveChange(root, state);
  assert.strictEqual(receipt.destination, "idd/archive/2026-10-05-fix-typo");
  assert.strictEqual(receipt.already_complete, false);
  assert.match(receipt.inventory_sha256, /^sha256:/);
  assert.strictEqual(receipt.files, 2);
  assert.ok(!fs.existsSync(origin));
  assert.strictEqual(fs.readFileSync(path.join(root, receipt.destination, "change.md"), "utf8"), DOC);

  const again = await archiveChange(root, state);
  assert.strictEqual(again.already_complete, true);
  assert.strictEqual(again.inventory_sha256, receipt.inventory_sha256);
});

test("an interrupted copy finishes by removing an identical origin and refuses a different one", async (t) => {
  const root = tempRoot(t);
  const { state } = closeChange(satisfyChecks(openTypo()), { closedAt: AT });
  writeChange(root, state);
  const destination = path.join(root, "idd", "archive", "2026-10-05-fix-typo");
  fs.mkdirSync(destination, { recursive: true });
  fs.copyFileSync(path.join(root, "idd", "fix-typo", "state.yaml"), path.join(destination, "state.yaml"));

  const resumed = await archiveChange(root, state);
  assert.strictEqual(resumed.already_complete, false);
  assert.ok(!fs.existsSync(path.join(root, "idd", "fix-typo")));

  writeChange(root, state, { "extra.txt": "different" });
  await assert.rejects(() => archiveChange(root, state), (error) => error.code === "archive-conflict");
});

test("REQ-idd-017 names the refusals, the resume marker and the archive layout", () => {
  const spec = fs.readFileSync(path.join(__dirname, "..", "..", "openspec", "specs", "idd", "spec.md"), "utf8");
  const start = spec.indexOf("{#REQ-idd-017}");
  assert.ok(start !== -1, "REQ-idd-017 is missing");
  const end = spec.indexOf("### Requirement:", start);
  const section = spec.slice(start, end === -1 ? undefined : end);
  for (const name of ["evidence-stale", "close-refused", "archive-conflict", "already_complete", "closed_at", "status: closed", "idd/archive/<YYYY-MM-DD>-<change-id>/", "checks_cover", "git rev-parse HEAD^{tree}"]) {
    assert.ok(section.includes(`\`${name}\``), `REQ-idd-017 must name ${name}`);
  }
});

test("an archive is never named by a closed_at that is not an ISO timestamp (B2)", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-archive-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "idd", "fix-typo"), { recursive: true });
  const forged = { ...openTypo(), status: "closed", closed_at: "../../../x" };
  await assert.rejects(archiveChange(root, forged), (error) => error.code === "state-invalid");
  assert.ok(fs.existsSync(path.join(root, "idd", "fix-typo")));
});

test("only a closed change is archived", async (t) => {
  const root = tempRoot(t);
  const open = satisfyChecks(openTypo());
  writeChange(root, open);
  await assert.rejects(() => archiveChange(root, open), (error) => error.code === "change-open");
});

// E3.5 knowledge records (REQ-idd-024).

const DESTINATION = "idd/archive/2026-10-05-add-paging";

function decisionsDoc(lines) {
  return DOC.replace("- Round up.", lines.join("\n"));
}

test("a decision the CLI wrote is one record, and its end marker ends it", () => {
  const livingDoc = decisionsDoc(["<!-- ospec:decisions:start -->", "- Round up.", "<!-- ospec:decisions:end -->", "A note by hand."]);
  const records = knowledgeRecords({ state: { change: "add-paging", closed_at: AT }, livingDoc, destination: DESTINATION });
  assert.deepStrictEqual(records.map((record) => record.summary), ["Round up."]);
});

// A bullet ends where Markdown ends a list item; the bullets of a subsection
// still count, and a fenced line is code.
test("a heading, a rule, a fence or an unindented paragraph ends a decision", () => {
  const livingDoc = decisionsDoc([
    "- Pages round up.",
    "### Follow-ups",
    "Measure the last page.",
    "- Empty lists have zero pages.",
    "  Not one.",
    "lazily continued.",
    "",
    "Answers of the user:",
    "* Totals stay exact.",
    "---",
    "- Cursors stay opaque.",
    "```",
    "- not a decision but code",
    "```",
    "- Limits cap at 100.",
    "",
    "  An indented paragraph keeps it open.",
  ]);
  const records = knowledgeRecords({ state: { change: "add-paging", closed_at: AT }, livingDoc, destination: DESTINATION });
  assert.deepStrictEqual(records.map((record) => record.summary), [
    "Pages round up.",
    "Empty lists have zero pages. Not one. lazily continued.",
    "Totals stay exact.",
    "Cursors stay opaque.",
    "Limits cap at 100. An indented paragraph keeps it open.",
  ]);
  assert.deepStrictEqual(records.map((record) => record.topic), [1, 2, 3, 4, 5].map((n) => `knowledge/dc/add-paging/${n}`));
});

test("each decision of change.md is a record with its provenance and stable topic", () => {
  const livingDoc = decisionsDoc([
    "- **Pages round up:** a partial page counts as a page.",
    "  The last page may hold one item.",
    "",
    "* Empty lists have zero pages. Not one.",
    "- A plain decision whose first sentence is far too long to be a title, because it keeps going well beyond eighty characters",
  ]);
  const state = { change: "add-paging", closed_at: AT };
  const records = knowledgeRecords({ state, livingDoc, destination: DESTINATION });
  assert.deepStrictEqual(records[0], {
    kind: "dc",
    topic: "knowledge/dc/add-paging/1",
    title: "Pages round up",
    summary: "**Pages round up:** a partial page counts as a page. The last page may hold one item.",
    source: `${DESTINATION}/change.md`,
    change: "add-paging",
    date: "2026-10-05",
  });
  assert.strictEqual(records[1].title, "Empty lists have zero pages.");
  assert.strictEqual(records[1].topic, "knowledge/dc/add-paging/2");
  assert.strictEqual(records[2].title.length, 80);
  assert.ok(records[2].title.endsWith("…"));
  assert.strictEqual(records.length, 3);
});

test("only impacts that depart from a reference and the new ADRs they attach are records", () => {
  const state = {
    change: "async-events",
    closed_at: AT,
    impacts: [
      { kind: "adr", id: "0002", impact: "none", reason: "No state change." },
      { kind: "scenario", id: "offline-operation", impact: "conforms", reason: "Works offline." },
      { kind: "adr", id: "0004", impact: null },
      { kind: "adr", id: "0003", impact: "amends", reason: "Events cross modules.", record: "docs/architecture/decisions/0012-async-events.md" },
      { kind: "adr", id: "0005", impact: "contradicts", reason: "Closes without a check." },
    ],
  };
  const adrTitles = new Map([["docs/architecture/decisions/0012-async-events.md", "0012. Async events between modules"]]);
  const records = knowledgeRecords({ state, livingDoc: null, destination: "idd/archive/2026-10-05-async-events", adrTitles });
  assert.deepStrictEqual(
    records.map(({ kind, topic, title, source }) => ({ kind, topic, title, source })),
    [
      { kind: "impact", topic: "knowledge/impact/async-events/adr-0003", title: "amends ADR 0003", source: "idd/archive/2026-10-05-async-events/state.yaml" },
      { kind: "adr", topic: "knowledge/adr/0012", title: "0012. Async events between modules", source: "docs/architecture/decisions/0012-async-events.md" },
      { kind: "impact", topic: "knowledge/impact/async-events/adr-0005", title: "contradicts ADR 0005", source: "idd/archive/2026-10-05-async-events/state.yaml" },
    ],
  );
  assert.strictEqual(records[1].summary, "amends ADR 0003: Events cross modules.");
  const untitled = knowledgeRecords({ state, livingDoc: null, destination: "x" });
  assert.strictEqual(untitled[1].title, "0012");
});

test("a change without decisions or impacts has no records", () => {
  const state = { change: "fix-typo", closed_at: AT };
  assert.deepStrictEqual(knowledgeRecords({ state, livingDoc: DOC.replace("- Round up.", ""), destination: DESTINATION }), []);
  assert.deepStrictEqual(knowledgeRecords({ state, livingDoc: null, destination: DESTINATION }), []);
});
