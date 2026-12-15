"use strict";

// E1.3 impact-signals: signals and gates derived from the declared intent, the
// planned paths and the real diff, reusing the K1 hard floors
// (openspec/specs/idd/spec.md, REQ-idd-006, REQ-idd-008, REQ-idd-012).

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const { HARD_FLOORS } = require("./change-classification.js");
const { SIGNALS } = require("./idd-contract.js");
const { IMPACT_SIGNALS, resolvePatterns } = require("./idd-impact.js");
const { recordGate, recordIntent, recordSignal } = require("./idd-record.js");
const { resolveContractPatterns } = require("./idd-contracts.js");
const { FLOOR_SIGNALS, IRREVERSIBLE_OPERATIONS, addedTests, applyDerivation, citesOutsidePlan, classifyPath, deriveSignals, kindMismatch, refactorContractWarning, removedContractHits, requireDeclaredCeremony } = require("./idd-signals.js");

const FIXTURES_DIR = path.join(__dirname, "..", "fixtures", "idd");

function readJsonDir(dir) {
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")));
}

function patternsFor(stacks = []) {
  return resolvePatterns({ stacks, impact: {} });
}

// ---------------------------------------------------------------------------
// The reference fixtures of E1.1 (REQ-idd-010) from their declaration alone
// ---------------------------------------------------------------------------

for (const fixture of readJsonDir(FIXTURES_DIR)) {
  test(`declaration of reference fixture ${fixture.id} derives its expected signals and gates`, () => {
    const { input, expected } = fixture;
    const derivation = deriveSignals({
      intent: input.intent.ambiguous ? null : input.intent,
      strictTdd: input.project.strict_tdd,
      declaration: {
        paths: input.paths,
        workUnits: input.work_units,
        nonObviousDecision: input.non_obvious_decision,
        operations: input.operations,
        adrs: input.architecture?.adrs,
        scenarios: input.architecture?.quality,
      },
      patterns: patternsFor(),
    });
    assert.deepStrictEqual(derivation.signals.map((s) => s.id).sort(), expected.signals);
    // record intent opens ambiguous-intent and record impact opens
    // adr-amend-or-contradict; no derivation does.
    assert.deepStrictEqual(
      derivation.gates.map((g) => g.id).sort(),
      expected.gates.filter((g) => !["ambiguous-intent", "adr-amend-or-contradict"].includes(g)),
    );
    for (const signal of derivation.signals) {
      assert.strictEqual(signal.source, "declaration");
      assert.ok(signal.reason.length > 0, `${signal.id} needs a reason`);
    }
  });
}

// ---------------------------------------------------------------------------
// Diff-driven cases (scripts/fixtures/idd/signals/)
// ---------------------------------------------------------------------------

for (const fixture of readJsonDir(path.join(FIXTURES_DIR, "signals"))) {
  test(`signal fixture ${fixture.id}`, () => {
    const { input, expected } = fixture;
    const derivation = deriveSignals({
      intent: input.intent,
      strictTdd: input.project.strict_tdd,
      declaration: {
        paths: input.declaration.paths,
        workUnits: input.declaration.work_units,
        nonObviousDecision: input.declaration.non_obvious_decision,
        operations: input.declaration.operations,
      },
      diff: { paths: input.diff.paths, addedLines: input.diff.added_lines, sources: input.diff.sources },
      patterns: patternsFor(input.project.stacks),
    });
    const signals = derivation.signals.map(({ id, source, reason }) => {
      const want = expected.signals.find((s) => s.id === id);
      return want && want.reason ? { id, source, reason } : { id, source };
    });
    assert.deepStrictEqual(signals, expected.signals);
    assert.deepStrictEqual(derivation.gates, expected.gates);
    assert.strictEqual(derivation.floor, expected.floor);
  });
}

test("a large mechanical refactor outside every impact pattern opens no gate", () => {
  const paths = [];
  for (let n = 0; n < 120; n += 1) paths.push(`src/lib/module-${n}.js`, `src/lib/module-${n}.test.js`);
  const derivation = deriveSignals({
    intent: { kind: "refactor", summary: "Rename the logger helpers.", acceptance: "Checks pass." },
    strictTdd: false,
    declaration: { paths, workUnits: 1, nonObviousDecision: false, operations: [] },
    diff: { paths, addedLines: Object.fromEntries(paths.map((p) => [p, ["const log = createLogger();"]])) },
    patterns: patternsFor(["node"]),
  });
  assert.deepStrictEqual(derivation.signals.map((s) => s.id), ["always"]);
  assert.deepStrictEqual(derivation.gates, []);
});

test("strict TDD owes a red test to new behavior only: not to docs or a refactor", () => {
  const derive = (kind) =>
    deriveSignals({
      intent: { kind, summary: "s", acceptance: "a" },
      strictTdd: true,
      declaration: { paths: ["src/lib/paginate.js"] },
      patterns: patternsFor(),
    }).signals.map((s) => s.id);
  assert.deepStrictEqual(derive("feature"), ["always", "strict-tdd"]);
  assert.deepStrictEqual(derive("bug"), ["always", "strict-tdd", "bug-fix"]);
  assert.deepStrictEqual(derive("refactor"), ["always"]);
  assert.deepStrictEqual(derive("docs"), ["always"]);
});

// ---------------------------------------------------------------------------
// Reasons, sources and determinism
// ---------------------------------------------------------------------------

test("every derived signal carries a reason naming why it fired", () => {
  const derivation = deriveSignals({
    intent: { kind: "bug", summary: "s", acceptance: "a" },
    strictTdd: true,
    declaration: {
      paths: ["src/api/a.js", "src/api/b.js", "src/api/c.js"],
      workUnits: 3,
      nonObviousDecision: false,
      operations: [],
    },
    patterns: patternsFor(),
  });
  const reasons = Object.fromEntries(derivation.signals.map((s) => [s.id, s.reason]));
  assert.deepStrictEqual(reasons, {
    always: "every change with a resolved intent",
    "strict-tdd": "the project declares strict_tdd",
    "bug-fix": "the intent is a bug fix",
    "multi-unit-or-decision": "declared 3 work units",
    "public-contract": "public contract: touches src/api/a.js and 2 more (matches **/api/**)",
  });
});

test("a file a public package publishes derives the public contract, naming the manifest", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: ["index.d.ts", "test/duration.js"] },
    patterns: resolvePatterns({ stacks: ["node"], impact: {}, published: ["index.js", "index.d.ts"] }),
  });
  const contract = derivation.signals.find((s) => s.id === "public-contract");
  assert.deepStrictEqual(contract, {
    id: "public-contract",
    reason: "public contract: touches index.d.ts (published by package.json)",
    source: "declaration",
  });
});

test("a non-obvious decision alone derives the living document", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: [], workUnits: 1, nonObviousDecision: true, operations: [] },
    patterns: patternsFor(),
  });
  assert.deepStrictEqual(derivation.signals.find((s) => s.id === "multi-unit-or-decision").reason, "declared a non-obvious decision");
});

test("a signal both planned and in the diff keeps the declaration as its source", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: ["src/auth/session.js"], operations: [] },
    diff: { paths: ["src/auth/session.js", "src/auth/cookie.js"], addedLines: {} },
    patterns: patternsFor(),
  });
  const signal = derivation.signals.find((s) => s.id === "security-boundary");
  assert.strictEqual(signal.source, "declaration");
});

test("declared irreversible operations open the gate; additive ones do not", () => {
  for (const operation of IRREVERSIBLE_OPERATIONS) {
    const derivation = deriveSignals({
      intent: { kind: "refactor", summary: "s", acceptance: "a" },
      declaration: { paths: [], operations: [operation] },
      patterns: patternsFor(),
    });
    assert.deepStrictEqual(derivation.gates, [
      { id: "irreversible-operation", reason: `irreversible operation: declared ${operation}` },
    ]);
  }
  const additive = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: [], operations: ["add-nullable-column"] },
    patterns: patternsFor(),
  });
  assert.deepStrictEqual(additive.gates, []);
});

test("destructive statements are read only from persistent-data files", () => {
  const statement = ["DROP TABLE customers;"];
  const outside = deriveSignals({
    intent: { kind: "docs", summary: "s", acceptance: "a" },
    diff: { paths: ["docs/runbook.md"], addedLines: { "docs/runbook.md": statement } },
    patterns: patternsFor(),
  });
  assert.deepStrictEqual(outside.gates, []);

  for (const [line, label] of [
    ["DROP TABLE customers;", "DROP TABLE"],
    ["drop table if exists customers;", "DROP TABLE"],
    ["TRUNCATE TABLE orders;", "TRUNCATE"],
    ["ALTER TABLE t DROP fax;", "DROP COLUMN"],
    ["DELETE FROM sessions;", "DELETE without WHERE"],
    ["    op.drop_column('customers', 'fax')", "DROP COLUMN"],
    ["migrationBuilder.DropTable(name: \"Fax\");", "DROP TABLE"],
    ["await queryInterface.removeColumn('customers', 'fax');", "DROP COLUMN"],
  ]) {
    const derivation = deriveSignals({
      intent: { kind: "refactor", summary: "s", acceptance: "a" },
      diff: { paths: ["db/migrations/x.sql"], addedLines: { "db/migrations/x.sql": [line] } },
      patterns: patternsFor(),
    });
    assert.deepStrictEqual(
      derivation.gates,
      [{ id: "irreversible-operation", reason: `irreversible operation: ${label} in db/migrations/x.sql` }],
      line,
    );
  }

  const safe = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    diff: {
      paths: ["db/migrations/x.sql"],
      addedLines: { "db/migrations/x.sql": ["DELETE FROM sessions WHERE expires_at < now();", "-- DROP TABLE legacy later"] },
    },
    patterns: patternsFor(),
  });
  assert.deepStrictEqual(safe.gates, []);
});

test("persistent data needs a call or an access, not a mention of the API", () => {
  const persistent = (line) =>
    deriveSignals({
      intent: { kind: "refactor", summary: "s", acceptance: "a" },
      diff: { paths: ["src/a.js"], addedLines: { "src/a.js": [line] } },
      patterns: patternsFor(),
    }).signals.find((s) => s.id === "persistent-data")?.reason;

  for (const line of [
    '{ label: "localStorage", pattern: /\\blocalStorage\\b/ },',
    'const { writeFileSync } = require("node:fs");',
    'const why = "indexedDB is slow";',
    "import java.io.File; // File.WriteAllText",
  ]) {
    assert.strictEqual(persistent(line), undefined, line);
  }
  for (const [line, label] of [
    ['window.localStorage["tasks"] = "[]";', "localStorage"],
    ["const request = indexedDB.open('db');", "indexedDB"],
    ["await fs.promises.writeFile (file, data);", "writeFile"],
    ["err := os.WriteFile(path, data, 0o600)", "os.WriteFile"],
    ["File.AppendAllText(path, line);", "File.WriteAllText"],
  ]) {
    assert.strictEqual(persistent(line), `persistent data: src/a.js adds ${label}`, line);
  }
});

test("impact.exclude silences persistent data from content, on the touched file and on the imported module", () => {
  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const diff = {
    paths: ["src/cli.js", "src/hosts/agy.js"],
    addedLines: { "src/cli.js": ["run();"], "src/hosts/agy.js": ["fs.writeFileSync(home, '{}');"] },
    sources: {
      "src/cli.js": { lines: ["require('./store.js');", "run();"], imports: { "src/store.js": ["fs.writeFileSync(f, d);"] } },
      "src/hosts/agy.js": { lines: ["fs.writeFileSync(home, '{}');"], imports: {} },
    },
  };
  const persistent = (exclude) =>
    deriveSignals({ intent, diff, patterns: resolvePatterns({ impact: { exclude } }) }).signals.find((s) => s.id === "persistent-data");

  assert.strictEqual(persistent([])?.reason, "persistent data: src/hosts/agy.js adds writeFile");
  assert.strictEqual(persistent(["src/hosts/**"])?.reason, "persistent data: src/cli.js imports src/store.js, which uses writeFile");
  assert.strictEqual(persistent(["src/hosts/**", "src/store.js"]), undefined);
  assert.strictEqual(persistent(["src/hosts/**", "src/cli.js"]), undefined);
});

// #572: one edit of `base` at line `at` (from 0), as readGitDiff gives it.
function editDiff(file, base, at, removed, added, source = {}) {
  const lines = [...base.slice(0, at), ...added, ...base.slice(at + removed)];
  return {
    paths: [file],
    addedLines: { [file]: added },
    addedLineNumbers: { [file]: added.map((_, index) => at + index + 1) },
    removedLines: { [file]: base.slice(at, at + removed) },
    removedLineNumbers: { [file]: base.slice(at, at + removed).map((_, index) => at + index + 1) },
    sources: { [file]: { lines, imports: {}, names: {}, base, ...source } },
  };
}

test("[#572] a changed line reaches the writes of its top-level statement, by indentation in any language", () => {
  const { persistentHits } = require("./idd-signals.js");
  const keys = (diff) => persistentHits(diff, patternsFor()).map((hit) => hit.key);
  const go = [
    "package store",
    "",
    'import "os"',
    "",
    "const (",
    '\tstateFile = "state.json"',
    "\tmode      = 0o600",
    ")",
    "",
    'var usage = "usage: tasks add"',
    "",
    "func save(data []byte) error {",
    "\t// one file per project",
    "\treturn os.WriteFile(stateFile, data, mode)",
    "}",
    "",
    "func help() string {",
    "\treturn usage",
    "}",
  ];
  const save = "store/store.go uses os.WriteFile: return os.WriteFile(stateFile, data, mode)";
  assert.deepStrictEqual(keys(editDiff("store/store.go", go, 9, 1, ['var usage = "usage: tasks add <title>"'])), [], "a constant no write names");
  assert.deepStrictEqual(keys(editDiff("store/store.go", go, 17, 1, ['\treturn usage + "\\n"'])), [], "a unit that writes nothing");
  assert.deepStrictEqual(keys(editDiff("store/store.go", go, 12, 1, ["\t// a file per project"])), [], "a comment");
  assert.deepStrictEqual(keys(editDiff("store/store.go", go, 5, 1, ['\tstateFile = "tasks.json"'])), [save], "a constant of a const block the write names");
  assert.deepStrictEqual(keys(editDiff("store/store.go", go, 12, 0, ["\tdata = append(data, '\\n')"])), [save], "a line added to the unit that writes");

  // Braces on their own line go on with the statement; a class is one unit.
  const cs = [
    "public class Store",
    "{",
    '    private const string Path = "tasks.json";',
    "",
    "    public void Save(string text)",
    "    {",
    "        File.WriteAllText(Path, text);",
    "    }",
    "",
    '    public string Help() => "usage";',
    "}",
    "",
    "public static class Usage",
    "{",
    '    public const string Text = "usage";',
    "}",
  ];
  assert.deepStrictEqual(keys(editDiff("src/Store.cs", cs, 9, 1, ['    public string Help() => "usage: tasks";'])), ["src/Store.cs uses File.WriteAllText: File.WriteAllText(Path, text);"]);
  assert.deepStrictEqual(keys(editDiff("src/Store.cs", cs, 14, 1, ['    public const string Text = "usage: tasks";'])), [], "another class");

  // Python: a triple-quoted string at the margin stays in its statement.
  const py = ["import os", "", "def readme(path):", '    os.WriteFile(path, """# Tasks', "Run tasks add.", '""")', "", 'HELP = """usage', "tasks add", '"""'];
  assert.deepStrictEqual(keys(editDiff("app/readme.py", py, 4, 1, ["Run tasks add <title>."])), ['app/readme.py uses os.WriteFile: os.WriteFile(path, """# Tasks']);
  assert.deepStrictEqual(keys(editDiff("app/readme.py", py, 8, 1, ["tasks add <title>"])), [], "the text of another statement");
});

test("[#572] the import hop needs a use of the module that writes, and the file's own text", () => {
  const { persistentHits } = require("./idd-signals.js");
  const keys = (diff) => persistentHits(diff, patternsFor()).map((hit) => hit.key);
  const cli = ['const { save } = require("./store.js");', "const store = require('./store.js');", "", "function add(data) {", "  data.n += 1;", "  save(data);", "}", "", "function list(data) {", "  return data.n;", "}", "", "function sync(data) {", "  data.n = 0;", "  store.flush?.(data);", "}"];
  const imports = { "src/store.js": ["function save(data) {", "  fs.writeFileSync(F, JSON.stringify(data));", "}"] };
  const hop = "src/cli.js imports src/store.js, which uses writeFile: fs.writeFileSync(F, JSON.stringify(data));";
  const named = { imports, names: { "src/store.js": { save: "save", store: null } } };
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 4, 1, ["  data.n += 2;"], named)), [hop], "a named import called in the unit");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 13, 1, ["  data.n = -1;"], named)), [hop], "a member the module does not define: all of it");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 9, 1, ["  return data.n + 1;"], named)), [], "a unit that calls nothing of it");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 5, 1, [], named)), [hop], "a call the diff removes");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 9, 1, ["  return data.n + 1;"], { imports, names: { "src/store.js": null } })), [hop], "names unknown: any changed code");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 9, 1, ["  return data.n + 1;"], { imports })), [hop], "names never read: any changed code");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 4, 1, ["  data.n += 2;"], { imports, names: { "src/store.js": {} } })), [], "a side-effect import");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 3, 0, ["// adds one"], { imports, names: { "src/store.js": null } })), [], "only a comment changes");

  // Without the file's text only the writes the diff adds or removes count.
  const blind = { paths: ["src/big.js", "src/gone.js"], addedLines: { "src/big.js": ["fs.writeFileSync(F, d);", "run();"] }, removedLines: { "src/gone.js": ["fs.appendFileSync(L, d);", "run();"] } };
  assert.deepStrictEqual(keys(blind), ["src/big.js adds writeFile: fs.writeFileSync(F, d);", "src/gone.js removes writeFile: fs.appendFileSync(L, d);"]);
  // A new file adds every line, so every write and every call reaches.
  const created = { paths: ["src/cli.js"], addedLines: { "src/cli.js": cli }, sources: { "src/cli.js": { lines: cli, ...named } } };
  assert.deepStrictEqual(keys(created), [hop]);
});

test("[#572] the import hop reaches only the writes of what the changed code uses of the module", () => {
  const { persistentHits } = require("./idd-signals.js");
  const keys = (diff) => persistentHits(diff, patternsFor()).map((hit) => hit.key);
  const store = [
    'const fs = require("node:fs");',
    'const F = "tasks.json";',
    "",
    "function load() {",
    '  return JSON.parse(fs.readFileSync(F, "utf8"));',
    "}",
    "",
    "function writeJson(file, data) {",
    "  fs.writeFileSync(file, JSON.stringify(data));",
    "}",
    "",
    "function save(data) {",
    "  writeJson(F, data);",
    "}",
    "",
    "function log(line) {",
    '  fs.appendFileSync("log.txt", line);',
    "}",
    "",
    "module.exports = { load, save, persist: save, log };",
  ];
  const cli = [
    'const { load, save, persist } = require("./store.js");',
    "const store = require('./store.js');",
    "",
    "function list() {",
    "  return load().n;",
    "}",
    "",
    "function add(data) {",
    "  data.n += 1;",
    "  save(data);",
    "}",
    "",
    "function keep(data) {",
    "  data.n = 0;",
    "  persist(data);",
    "}",
    "",
    "function count() {",
    "  const data = {};",
    "  return store.load().n;",
    "}",
    "",
    "function all(data) {",
    "  data.n = 3;",
    "  store(data);",
    "}",
    "",
    "function later(data, write = save) {",
    "  data.n = 6;",
    "  write(data);",
    "}",
  ];
  const source = { imports: { "src/store.js": store }, names: { "src/store.js": { load: "load", save: "save", persist: "persist", store: null } } };
  const json = "src/cli.js imports src/store.js, which uses writeFile: fs.writeFileSync(file, JSON.stringify(data));";
  const log = 'src/cli.js imports src/store.js, which uses writeFile: fs.appendFileSync("log.txt", line);';
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 4, 1, ["  return load().n + 1;"], source)), [], "a name that only reads");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 8, 1, ["  data.n += 2;"], source)), [json], "a write through a helper of the module, and no other");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 13, 1, ["  data.n = 1;"], source)), [json], "a name the module exports under another");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 18, 1, ["  const data = { n: 0 };"], source)), [], "a member of the module itself that only reads");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 23, 1, ["  data.n = 5;"], source)), [json, log], "the module itself called: all of it");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 28, 1, ["  data.n = 7;"], source)), [json], "a name passed on, not called");
  assert.deepStrictEqual(keys(editDiff("src/cli.js", cli, 0, 1, ['const { save, persist, load } = require("./store.js");'], source)), [], "only the import line changes");
});

// #572: the answers state.yaml already holds keep their keys. For the same
// diff the hits are now a subset of those the rule before recorded, so an
// answer keeps covering until the diff holds a hit it never saw.
test("[#572] an answer recorded before #572 keeps retracting persistent data, until the diff removes a write", () => {
  const { persistentHits } = require("./idd-signals.js");
  const intent = { kind: "bug", summary: "s", acceptance: "a" };
  const patterns = patternsFor();
  const base = [
    'const { save } = require("./store.js");',
    'const TITLE = "Report";',
    "function report(out) {",
    "  fs.writeFileSync(out, TITLE);",
    "}",
    "function log(line) {",
    "  fs.appendFileSync(LOG, line);",
    "}",
  ];
  const source = { imports: { "src/store.js": ["function save(d) {", "  fs.writeFileSync(F, d);", "}"] }, names: { "src/store.js": { save: "save" } } };
  // What the rule before #572 recorded for a new title: every write of the
  // file and of the module it imports.
  const recorded = [
    "src/report.js uses writeFile: fs.writeFileSync(out, TITLE);",
    "src/report.js uses writeFile: fs.appendFileSync(LOG, line);",
    "src/report.js imports src/store.js, which uses writeFile: fs.writeFileSync(F, d);",
  ];
  const retracted = [{ id: "persistent-data", reason: "persistent data: src/report.js uses writeFile", source: "diff", retract_reason: "no stored data", hits: recorded, answer: "No stored data.", answer_source: "user" }];
  const persistent = (diff) => deriveSignals({ intent, diff, patterns, retracted }).signals.find((s) => s.id === "persistent-data");

  const title = editDiff("src/report.js", base, 1, 1, ['const TITLE = "Sales";'], source);
  assert.deepStrictEqual(persistentHits(title, patterns).map((hit) => hit.key), [recorded[0]]);
  assert.strictEqual(persistent(title), undefined, "the recorded answer covers it");
  assert.ok(persistent(editDiff("src/report.js", base, 6, 1, [], source)), "a removed write it never saw brings the signal back");
});

// #416: a build script writes the build output, not persistent data.
test("a build script derives no persistent data from content unless impact.defaults is false", () => {
  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const postbuild = [
    'import { writeFile } from "node:fs/promises";',
    'const root = new URL("../dist/client/", import.meta.url).pathname;',
    "const HEADER_ONLY = [\"frame-ancestors 'none'\", \"report-uri /api/report/\"];",
    "await writeFile(`${root}_headers`, HEADER_ONLY.join('; '));",
  ];
  const persistent = (diff, impact = {}) =>
    deriveSignals({ intent, diff, patterns: resolvePatterns({ impact }) }).signals.find((s) => s.id === "persistent-data");
  const constantEdit = {
    paths: ["scripts/postbuild.mjs"],
    addedLines: { "scripts/postbuild.mjs": [postbuild[2]] },
    sources: { "scripts/postbuild.mjs": { lines: postbuild, imports: {} } },
  };
  assert.strictEqual(persistent(constantEdit), undefined, "a constant edit in a build script");
  for (const file of ["scripts/prebuild.js", "build.ts", "scripts/build.mjs", "tools/og/build.js", "packages/web/scripts/build/og.mjs", "astro.config.mjs", "vite.config.ts", "webpack.config.cjs", "rollup.config.js"]) {
    const added = { paths: [file], addedLines: { [file]: postbuild }, sources: { [file]: { lines: postbuild, imports: {} } } };
    assert.strictEqual(persistent(added), undefined, file);
  }
  const importsBuild = {
    paths: ["src/cli.js"],
    addedLines: { "src/cli.js": ["run();"] },
    sources: { "src/cli.js": { lines: ["require('../scripts/postbuild.mjs');", "run();"], imports: { "scripts/postbuild.mjs": postbuild } } },
  };
  assert.strictEqual(persistent(importsBuild), undefined, "a product file that imports a build script");
  assert.strictEqual(persistent(constantEdit, { defaults: false })?.reason, "persistent data: scripts/postbuild.mjs uses writeFile");
  // E1.68: a tool script the project declares writes no persistent data.
  const scanner = { paths: ["scripts/scan.mjs"], addedLines: { "scripts/scan.mjs": [postbuild[3]] }, sources: { "scripts/scan.mjs": { lines: postbuild, imports: {} } } };
  assert.strictEqual(persistent(scanner)?.reason, "persistent data: scripts/scan.mjs adds writeFile", "undeclared");
  assert.strictEqual(persistent(scanner, { build_scripts: ["scripts/**"] }), undefined, "declared");
  assert.strictEqual(persistent(scanner, { defaults: false, build_scripts: ["scripts/**"] }), undefined, "declared, without the defaults");
  assert.strictEqual(persistent(constantEdit, { defaults: false, build_scripts: ["tools/**"] })?.reason, "persistent data: scripts/postbuild.mjs uses writeFile", "only the declared ones");
  const guarded = deriveSignals({ intent, diff: scanner, patterns: resolvePatterns({ impact: { build_scripts: ["scripts/**"], security_boundary: ["scripts/**"] } }) }).signals;
  assert.deepStrictEqual(guarded.map((s) => s.id).filter((id) => id === "security-boundary" || id === "persistent-data"), ["security-boundary"], "the path still derives its other signals");
  const store = { ...constantEdit, paths: ["src/store.js"], addedLines: { "src/store.js": [postbuild[2]] }, sources: { "src/store.js": { lines: postbuild, imports: {} } } };
  assert.strictEqual(persistent(store)?.reason, "persistent data: src/store.js uses writeFile", "a module that is not a build script still counts");
  const productBuild = { paths: ["src/build.ts"], addedLines: { "src/build.ts": [postbuild[3]] }, sources: { "src/build.ts": { lines: postbuild, imports: {} } } };
  assert.strictEqual(persistent(productBuild)?.reason, "persistent data: src/build.ts adds writeFile", "a product module named build.* outside scripts/ and tools/");
});

// #416 trust review: the user's answer covers the writes it saw, not every
// later write under the same first reason.
test("an answered retraction holds only while the diff has no content hit beyond the answered ones", () => {
  const intent = { kind: "bug", summary: "s", acceptance: "a" };
  const patterns = resolvePatterns({ impact: {} });
  const gen = ["const fs = require('node:fs');", "fs.writeFileSync('dist/a.txt', A);"];
  const diffOf = (files) => ({
    paths: Object.keys(files),
    addedLines: Object.fromEntries(Object.entries(files).map(([file, lines]) => [file, lines.slice(-1)])),
    sources: Object.fromEntries(Object.entries(files).map(([file, lines]) => [file, { lines, imports: {} }])),
  });
  const answered = diffOf({ "src/gen.js": gen });
  const { persistentHits } = require("./idd-signals.js");
  const retracted = [{
    id: "persistent-data", reason: "r", source: "diff", retract_reason: "dist only",
    confirmed_by: "persistent data: src/gen.js adds writeFile", hits: persistentHits(answered, patterns).map((hit) => hit.key),
    answer: "Only dist/ is written.", answer_source: "user",
  }];
  const persistent = (diff) => deriveSignals({ intent, diff, patterns, retracted }).signals.find((s) => s.id === "persistent-data");

  assert.strictEqual(persistent(answered), undefined, "the answered hits stay retracted");
  assert.ok(persistent(diffOf({ "src/gen.js": [...gen, "fs.writeFileSync('data/tasks.json', T);"] })), "a second write in the same file");
  assert.ok(persistent(diffOf({ "src/gen.js": gen, "src/z-store.js": ["fs.appendFileSync(log, line);"] })), "a write in a file that sorts later");
  assert.ok(persistent(diffOf({ "src/gen.js": [gen[0], "fs.writeFileSync('data/a.txt', A);"] })), "the answered write, changed");
  assert.strictEqual(deriveSignals({ intent, diff: answered, patterns }).signals.some((s) => s.id === "persistent-data"), true, "without the retraction it derives");
});

// E1.58: the user's answer covers the contract lines of documentation it saw,
// API and selector alike, not every later line under the same first reason.
test("an answered contract retraction holds only while the docs add no contract line beyond the answered ones", () => {
  const intent = { kind: "docs", summary: "s", acceptance: "a" };
  const patterns = resolvePatterns({ impact: {} });
  const policy = ["# Security", "Report it through `POST /api/contact/`.", "Colors come from tokens, never `#hex` literals."];
  const diffOf = (addedLines) => ({ paths: Object.keys(addedLines), addedLines });
  const answered = diffOf({ "SECURITY.md": policy });
  const { contractHits } = require("./idd-signals.js");
  const hits = contractHits(answered.addedLines).map((hit) => hit.key);
  assert.deepStrictEqual(hits, [
    "SECURITY.md adds API: Report it through `POST /api/contact/`.",
    "SECURITY.md adds selector: Colors come from tokens, never `#hex` literals.",
  ]);
  const retracted = [{
    id: "public-contract", reason: "r", source: "diff", retract_reason: "cited",
    confirmed_by: "public contract: SECURITY.md adds API", hits, answer: "It is the existing form.", answer_source: "user",
  }];
  const contract = (diff) => deriveSignals({ intent, diff, patterns, retracted }).signals.find((s) => s.id === "public-contract");

  assert.strictEqual(contract(answered), undefined, "the answered lines stay retracted");
  assert.ok(contract(diffOf({ "SECURITY.md": [...policy, "Poll `GET /api/reports`."] })), "a new endpoint in the same doc");
  assert.ok(contract(diffOf({ "SECURITY.md": policy, "docs/runbook.md": ["Restart it with `POST /api/restart`."] })), "a contract line in another doc");
  assert.ok(contract(diffOf({ "SECURITY.md": [policy[0], "Report it through `POST /api/contact/v2`.", policy[2]] })), "the answered line, changed");
  assert.ok(contract({ paths: ["SECURITY.md", "src/api/contact.js"], addedLines: { "SECURITY.md": policy } }), "a path brings it back");
  assert.strictEqual(
    deriveSignals({ intent, diff: answered, patterns }).signals.find((s) => s.id === "public-contract")?.reason,
    "public contract: SECURITY.md adds API",
    "without the retraction it derives, named after the first line",
  );
});

// E1.50: a sink in a line added to product code derives security-boundary
// outside any security path; what is not product code, or not added, does not.
test("a sink added to product code derives the security boundary, and a comment, a test, a doc or an excluded path does not", () => {
  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const security = (diff, impact = {}) =>
    deriveSignals({ intent, diff, patterns: resolvePatterns({ impact }) }).signals.find((s) => s.id === "security-boundary");
  const added = (file, lines, sources) => ({ paths: [file], addedLines: { [file]: lines }, ...(sources ? { sources: { [file]: { lines: sources, imports: {} } } } : {}) });

  assert.deepStrictEqual(security(added("src/report.js", ["const x = 1;", "const total = eval(formula);"])), {
    id: "security-boundary",
    reason: "security boundary: src/report.js adds code evaluation (CWE-94)",
    source: "diff",
  });
  assert.strictEqual(security(added("scripts/build.mjs", ["execSync(`tar czf ${out} dist`);"]))?.reason, "security boundary: scripts/build.mjs adds composed shell command (CWE-78)", "a build script counts");
  assert.strictEqual(security(added("src/report.js", ["// const total = eval(formula);"])), undefined, "a comment");
  assert.strictEqual(security(added("src/report.test.js", ["const total = eval(formula);"])), undefined, "a test");
  assert.strictEqual(security(added("tests/fixtures/sinks.py", ["data = pickle.loads(blob)"])), undefined, "a file under tests/");
  assert.strictEqual(security(added("docs/security.md", ["Never call `eval(input)`."])), undefined, "documentation");
  assert.strictEqual(security(added("src/report.js", ["const total = eval(formula);"]), { exclude: ["src/report.js"] }), undefined, "impact.exclude");
  assert.strictEqual(security({ paths: ["src/report.js"], addedLines: { "src/report.js": ["run();"] }, sources: { "src/report.js": { lines: ["eval(formula);", "run();"], imports: {} } } }), undefined, "a sink the file already held");

  const rust = ["pub fn fetch() {}", "", "#[cfg(test)]", "mod tests {", "    fn insecure() { Client::builder().danger_accept_invalid_certs(true); }", "}"];
  assert.strictEqual(security(added("src/client.rs", [rust[4]], rust)), undefined, "a line of a Rust inline test");
  const product = ["pub fn fetch() { Client::builder().danger_accept_invalid_certs(true); }"];
  assert.strictEqual(security(added("src/client.rs", product, product))?.reason, "security boundary: src/client.rs adds disabled TLS verification (CWE-295)");
});

test("a security path or --security names the signal before a sink does", () => {
  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const patterns = resolvePatterns({ impact: {} });
  const diff = { paths: ["src/auth/login.js", "src/report.js"], addedLines: { "src/auth/login.js": ["login();"], "src/report.js": ["eval(formula);"] } };
  const reason = (input) => deriveSignals({ intent, patterns, ...input }).signals.find((s) => s.id === "security-boundary");

  assert.match(reason({ diff }).reason, /^security boundary: .*src\/auth\/login\.js/);
  assert.deepStrictEqual(reason({ declaration: { security: true } }), { id: "security-boundary", reason: "declared a security boundary", source: "declaration" });
  assert.strictEqual(reason({ declaration: { security: true }, diff }).source, "declaration", "a declared signal keeps its source");
  assert.strictEqual(reason({ declaration: { security: false } }), undefined);
});

// E1.50: the user's answer covers the sinks it saw, as for writes (#416).
test("an answered security retraction holds only while the diff adds no sink beyond the answered ones", () => {
  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const patterns = resolvePatterns({ impact: {} });
  const diffOf = (addedLines) => ({ paths: Object.keys(addedLines), addedLines });
  const answered = diffOf({ "src/report.js": ["const total = eval(FORMULA);"] });
  const { securityHits } = require("./idd-signals.js");
  const hits = securityHits(answered, patterns).map((hit) => hit.key);
  assert.deepStrictEqual(hits, ["src/report.js adds code evaluation (CWE-94): const total = eval(FORMULA);"]);
  const retracted = [{
    id: "security-boundary", reason: "r", source: "diff", retract_reason: "constant", confirmed_by: "security boundary: src/report.js adds code evaluation (CWE-94)",
    hits, answer: "FORMULA is a constant.", answer_source: "user",
  }];
  const security = (diff) => deriveSignals({ intent, diff, patterns, retracted }).signals.find((s) => s.id === "security-boundary");

  assert.strictEqual(security(answered), undefined, "the answered sink stays retracted");
  assert.ok(security(diffOf({ "src/report.js": ["const total = eval(FORMULA);", "const rows = db.query(`SELECT * FROM t WHERE id = ${id}`);"] })), "a second sink in the same file");
  assert.ok(security(diffOf({ "src/report.js": ["const total = eval(input);"] })), "the answered sink, changed");
  assert.ok(security({ ...answered, paths: ["src/report.js", "src/auth/session.js"] }), "a security path brings it back");
});

test("no signal is derived while the intent is ambiguous", () => {
  const derivation = deriveSignals({
    intent: null,
    declaration: { paths: ["src/api/a.js"], operations: ["drop-table"], adrs: ["0004"] },
    patterns: patternsFor(),
  });
  assert.deepStrictEqual(derivation, { signals: [], gates: [], references: [], floor: null, floor_source: null });
});

test("signals follow the catalog order whatever the input order", () => {
  const input = {
    intent: { kind: "bug", summary: "s", acceptance: "a" },
    strictTdd: true,
    declaration: { paths: ["src/auth/a.js", "db/migrations/1.sql", "src/api/x.js"], workUnits: 2, operations: [] },
    patterns: patternsFor(),
  };
  const reversed = { ...input, declaration: { ...input.declaration, paths: [...input.declaration.paths].reverse() } };
  const order = SIGNALS.map((s) => s.id);
  const ids = deriveSignals(input).signals.map((s) => s.id);
  assert.deepStrictEqual(ids, [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  assert.deepStrictEqual(deriveSignals(reversed), deriveSignals(input));
});

// ---------------------------------------------------------------------------
// Reuse of the K1 hard floors (PP1/PP2)
// ---------------------------------------------------------------------------

test("every K1 hard floor but the mechanical one maps to an IDD signal, and back", () => {
  const keys = HARD_FLOORS.map((rule) => rule.evidenceKey).filter((key) => key !== "mechanical_no_behavior");
  assert.deepStrictEqual(Object.keys(FLOOR_SIGNALS).sort(), keys.sort());
  for (const signal of IMPACT_SIGNALS) {
    assert.ok(Object.values(FLOOR_SIGNALS).includes(signal), `${signal} has no K1 floor`);
  }
});

test("the K1 floor comes from the derived signals", () => {
  const floorOf = (kind, paths) =>
    deriveSignals({ intent: { kind, summary: "s", acceptance: "a" }, declaration: { paths }, patterns: patternsFor() });
  assert.deepStrictEqual(
    (({ floor, floor_source }) => ({ floor, floor_source }))(floorOf("feature", ["src/auth/a.js"])),
    { floor: "critical", floor_source: "hard_floor.auth_security" },
  );
  assert.strictEqual(floorOf("feature", ["src/api/a.js"]).floor, "planned");
  assert.strictEqual(floorOf("bug", ["src/lib/a.js"]).floor, "repair");
  assert.strictEqual(floorOf("docs", ["README.md"]).floor, "direct");
  assert.strictEqual(floorOf("feature", ["src/lib/a.js"]).floor, "bounded");
});

// ---------------------------------------------------------------------------
// Applying a derivation to the stored state
// ---------------------------------------------------------------------------

function openChange(kind = "feature") {
  const input = { change: "c", kind, summary: "s", acceptance: "a", noOpenFacts: true, basis: "The request fixes every behavior." };
  if (kind === "feature") {
    input.coverage = require("./idd-facts.js").citedCoverage();
    delete input.noOpenFacts;
    delete input.basis;
  }
  return recordIntent(null, input).state;
}

// E1.117: what a feature left out of its coverage is owed once its plan or
// its diff touches a UI file.
test("a feature without the UI categories is refused once its plan or its diff touches a UI file", () => {
  const contractPatterns = resolveContractPatterns({});
  const refusal = (state, paths) => {
    try {
      requireDeclaredCeremony(state, { diff: { paths, addedLines: {}, removedLines: {} }, contractPatterns });
      return null;
    } catch (error) {
      return error;
    }
  };
  const all = openChange();
  const core = structuredClone(all);
  core.facts.coverage = core.facts.coverage.filter((entry) => !["url-state", "accessibility"].includes(entry.category));
  const planned = { ...core, plan: { paths: ["src/cli.js", "web/app.css"], work_units: 1, decision: false, operations: [] } };

  for (const refused of [refusal(core, ["src/cli.js", "web/app.css"]), refusal(planned, ["src/cli.js"])]) {
    assert.deepStrictEqual([refused?.code, refused?.message], ["facts-undeclared", "web/app.css is a UI file: the feature must cover url-state, accessibility"]);
    assert.ok(refused.how.startsWith('ospec record intent --change c --kind feature --summary "s" --acceptance "a" --open-fact url-state:"<question>" --open-fact accessibility:"<question>": '), refused.how);
  }
  assert.strictEqual(refusal(core, ["src/cli.js", "README.md"]), null);
  assert.strictEqual(refusal(all, ["web/app.css"]), null);
  assert.strictEqual(refusal(openChange("bug"), ["web/app.css"]), null);
});

test("applyDerivation records new signals and gates and is idempotent", () => {
  const derivation = deriveSignals({
    intent: { kind: "refactor", summary: "s", acceptance: "a" },
    diff: { paths: ["db/migrations/x.sql"], addedLines: { "db/migrations/x.sql": ["DROP TABLE t;"] } },
    patterns: patternsFor(),
  });
  const first = applyDerivation(openChange("refactor"), derivation);
  assert.strictEqual(first.changed, true);
  assert.deepStrictEqual(first.added, { signals: ["persistent-data"], gates: ["irreversible-operation"] });
  assert.deepStrictEqual(first.state.signals.find((s) => s.id === "persistent-data").source, "diff");
  assert.ok(first.state.obligations.some((o) => o.id === "migration-compat-and-test" && o.status === "pending"));

  const again = applyDerivation(first.state, derivation);
  assert.strictEqual(again.changed, false);
  assert.deepStrictEqual(again.added, { signals: [], gates: [] });
  assert.strictEqual(JSON.stringify(again.state), JSON.stringify(first.state));
});

test("applyDerivation never drops a recorded signal the new derivation misses", () => {
  let state = openChange();
  state = recordSignal(state, { id: "security-boundary", reason: "declared", source: "declaration" }).state;
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: ["src/lib/a.js"] },
    patterns: patternsFor(),
  });
  const result = applyDerivation(state, derivation);
  assert.strictEqual(result.changed, false);
  assert.ok(result.state.signals.some((s) => s.id === "security-boundary"));
  assert.ok(result.state.obligations.some((o) => o.id === "trust-review" && o.status === "pending"));
});

test("applyDerivation leaves a resolved irreversible gate resolved", () => {
  let state = openChange("refactor");
  const derive = (operations) => deriveSignals({
    intent: { kind: "refactor", summary: "s", acceptance: "a" },
    declaration: { paths: [], operations },
    patterns: patternsFor(),
  });
  state = applyDerivation(state, derive(["drop-column"])).state;
  state = recordGate(state, { id: "irreversible-operation", action: "resolve", answer: "approved", source: "user" }).state;
  const result = applyDerivation(state, derive(["drop-column"]));
  assert.strictEqual(result.state.gates.find((g) => g.id === "irreversible-operation").status, "resolved");
  assert.deepStrictEqual(result.added.gates, []);
});

test("every declared irreversible operation and every destructive statement per file derives the gate (gate bypass)", () => {
  const derivation = deriveSignals({
    intent: { kind: "refactor", summary: "s", acceptance: "a" },
    declaration: { paths: [], operations: ["rewrite-history", "drop-table", "drop-table", "add-nullable-column"] },
    diff: {
      paths: ["db/migrations/b.sql", "db/migrations/a.sql"],
      addedLines: {
        "db/migrations/a.sql": ["ALTER TABLE t DROP fax;", "DROP TABLE legacy;", "ALTER TABLE t DROP phone;"],
        "db/migrations/b.sql": ["ALTER TABLE u DROP fax;"],
      },
    },
    patterns: patternsFor(),
  });
  assert.deepStrictEqual(derivation.gates.map((gate) => gate.reason), [
    "irreversible operation: declared drop-table",
    "irreversible operation: declared rewrite-history",
    "irreversible operation: DROP TABLE in db/migrations/a.sql",
    "irreversible operation: DROP COLUMN in db/migrations/a.sql",
    "irreversible operation: DROP COLUMN in db/migrations/b.sql",
  ]);
  assert.ok(derivation.gates.every((gate) => gate.id === "irreversible-operation"));
});

test("applyDerivation asks every new irreversible operation in one entry, and an approved one never again (gate bypass)", () => {
  const derive = (operations, addedLines = {}) => deriveSignals({
    intent: { kind: "refactor", summary: "s", acceptance: "a" },
    declaration: { paths: [], operations },
    diff: { paths: Object.keys(addedLines), addedLines },
    patterns: patternsFor(),
  });
  const first = applyDerivation(openChange("refactor"), derive(["drop-table", "rewrite-history"]));
  assert.deepStrictEqual(first.state.gates, [{
    id: "irreversible-operation",
    status: "open",
    reason: "irreversible operation: declared drop-table; declared rewrite-history",
    operations: ["declared drop-table", "declared rewrite-history"],
  }]);
  const answered = recordGate(first.state, { id: "irreversible-operation", action: "resolve", answer: "Approved.", source: "user" }).state;

  const same = applyDerivation(answered, derive(["rewrite-history"]));
  assert.strictEqual(same.changed, false);

  const statement = applyDerivation(answered, derive(["drop-table"], { "db/migrations/b.sql": ["DROP TABLE legacy;"] }));
  assert.deepStrictEqual(statement.added.gates, ["irreversible-operation"]);
  assert.deepStrictEqual(statement.state.gates.map(({ status, reason }) => [status, reason]), [
    ["resolved", "irreversible operation: declared drop-table; declared rewrite-history"],
    ["open", "irreversible operation: DROP TABLE in db/migrations/b.sql"],
  ]);
});

// ---------------------------------------------------------------------------
// Parity with the spec (REQ-idd-012)
// ---------------------------------------------------------------------------

test("REQ-idd-012 names every operation, stack, config key, exclusion and K1 floor", () => {
  const { CONFIG_KEYS, DEFAULT_EXCLUDE, STACKS } = require("./idd-impact.js");
  const spec = fs.readFileSync(path.join(__dirname, "..", "..", "openspec", "specs", "idd", "spec.md"), "utf8");
  const start = spec.indexOf("{#REQ-idd-012}");
  assert.ok(start !== -1, "REQ-idd-012 is missing");
  const end = spec.indexOf("\n### Requirement:", start);
  const section = spec.slice(start, end === -1 ? undefined : end);
  const named = [...IRREVERSIBLE_OPERATIONS, ...STACKS, ...Object.keys(CONFIG_KEYS), ...DEFAULT_EXCLUDE, ...Object.keys(FLOOR_SIGNALS)];
  for (const name of named) {
    assert.ok(section.includes(`\`${name}\``), `REQ-idd-012 must name ${name}`);
  }
});

// ---------------------------------------------------------------------------
// Declared architecture references (E3.1, REQ-idd-020)
// ---------------------------------------------------------------------------

test("declared ADRs and quality scenarios activate the ADR signal with a reason naming them", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { adrs: ["0004", "0002", "0004"], scenarios: ["deterministic-resume"] },
    patterns: patternsFor(),
  });
  const signal = derivation.signals.find((s) => s.id === "adr-or-quality-attribute");
  assert.deepStrictEqual(signal, {
    id: "adr-or-quality-attribute",
    reason: "declared ADR 0002, 0004 and quality scenario deterministic-resume",
    source: "declaration",
  });
  assert.deepStrictEqual(derivation.references, [
    { kind: "adr", id: "0002" },
    { kind: "adr", id: "0004" },
    { kind: "scenario", id: "deterministic-resume" },
  ]);
  assert.deepStrictEqual(derivation.gates, []);
});

test("paths without a component map never activate the ADR signal", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: ["docs/architecture/decisions/0002-x.md", "src/api/orders.js"] },
    diff: { paths: ["src/orders/place-order.js"] },
    patterns: patternsFor(),
  });
  assert.ok(!derivation.signals.some((s) => s.id === "adr-or-quality-attribute"));
  assert.deepStrictEqual(derivation.references, []);
});

// ---------------------------------------------------------------------------
// References derived from the touched components (E3.2, REQ-idd-021)
// ---------------------------------------------------------------------------

const KNOWLEDGE = {
  map: {
    schema: "ospec-component-map/v2",
    components: [
      { id: "orders", summary: "s", evidence: ["src/orders/a.js:1"], paths: ["src/orders/**"], knowledge: { adrs: ["0002", "0007"], scenarios: ["fast"] } },
      { id: "api", summary: "s", evidence: ["src/api/a.js:1"], paths: ["src/api/**"], knowledge: { adrs: ["0003"] } },
    ],
    boundaries: [],
    dependencies: [],
    divergences: [],
  },
  sources: {
    adrs: new Map([
      ["0002", { path: "docs/architecture/decisions/0002-x.md", status: "accepted", evidence: [] }],
      ["0003", { path: "docs/architecture/decisions/0003-y.md", status: "accepted", evidence: [] }],
    ]),
    scenarios: new Set(["fast"]),
    slots: new Map(),
    terms: null,
  },
};

test("[REQ-idd-021] touched components derive the ADR signal from their current references only", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: ["src/orders/place-order.js"] },
    patterns: patternsFor(),
    knowledge: KNOWLEDGE,
  });
  assert.deepStrictEqual(derivation.signals.find((s) => s.id === "adr-or-quality-attribute"), {
    id: "adr-or-quality-attribute",
    reason: "component orders: ADR 0002 and quality scenario fast",
    source: "declaration",
  });
  assert.deepStrictEqual(derivation.references, [
    { kind: "adr", id: "0002" },
    { kind: "scenario", id: "fast" },
  ]);
});

test("[REQ-idd-021] the diff derives the signal too, and declared references come first", () => {
  const fromDiff = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    diff: { paths: ["src/api/routes.js"] },
    patterns: patternsFor(),
    knowledge: KNOWLEDGE,
  });
  assert.deepStrictEqual(fromDiff.signals.find((s) => s.id === "adr-or-quality-attribute"), {
    id: "adr-or-quality-attribute",
    reason: "component api: ADR 0003",
    source: "diff",
  });

  const both = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { adrs: ["0003"] },
    diff: { paths: ["src/orders/a.js", "src/api/a.js"] },
    patterns: patternsFor(),
    knowledge: KNOWLEDGE,
  });
  assert.strictEqual(both.signals.find((s) => s.id === "adr-or-quality-attribute").reason, "declared ADR 0003");
  assert.deepStrictEqual(both.references, [
    { kind: "adr", id: "0002" },
    { kind: "adr", id: "0003" },
    { kind: "scenario", id: "fast" },
  ]);
});

test("[REQ-idd-021] a component whose references are all stale or absent derives no signal", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { paths: ["src/orders/a.js"] },
    patterns: patternsFor(),
    knowledge: { ...KNOWLEDGE, sources: { ...KNOWLEDGE.sources, adrs: new Map(), scenarios: new Set() } },
  });
  assert.ok(!derivation.signals.some((s) => s.id === "adr-or-quality-attribute"));
  assert.deepStrictEqual(derivation.references, []);
});

test("applyDerivation records the declared references with the signal and its obligation", () => {
  const derivation = deriveSignals({
    intent: { kind: "feature", summary: "s", acceptance: "a" },
    declaration: { adrs: ["0002"] },
    patterns: patternsFor(),
  });
  const first = applyDerivation(openChange(), derivation);
  assert.strictEqual(first.changed, true);
  assert.deepStrictEqual(first.added.signals, ["adr-or-quality-attribute"]);
  assert.deepStrictEqual(first.state.impacts, [{ kind: "adr", id: "0002", impact: null }]);
  assert.ok(first.state.obligations.some((o) => o.id === "adr-impact-declaration" && o.status === "pending"));

  const widened = applyDerivation(first.state, deriveSignals({ intent: { kind: "feature" }, declaration: { scenarios: ["target-parity"] }, patterns: patternsFor() }));
  assert.strictEqual(widened.changed, true);
  assert.deepStrictEqual(widened.added.signals, []);
  assert.deepStrictEqual(widened.state.impacts.map((entry) => entry.id), ["0002", "target-parity"]);
  assert.strictEqual(applyDerivation(widened.state, derivation).changed, false);
});

// ---------------------------------------------------------------------------
// E1.44: the declared kind and the feature cites against the diff (B6, B9)
// ---------------------------------------------------------------------------

const CONTRACTS = resolveContractPatterns({ contracts: { documents: ["specs/**"] } });

test("a docs change that touches product code contradicts its kind; tests and manifests do not", () => {
  const docs = { kind: "docs" };
  const mismatch = kindMismatch(docs, { paths: ["README.md", "src/a.js", "src/b.py"] }, CONTRACTS);
  assert.deepStrictEqual(mismatch, { reason: "kind docs, but the diff changes product code: src/a.js and 1 more", kinds: ["refactor", "bug", "feature"] });
  assert.strictEqual(kindMismatch(docs, { paths: ["README.md", "scripts/manifest-sync.test.js", "package.json", "idd/config.yaml"] }, CONTRACTS), null);
  for (const kind of ["bug", "feature"]) assert.strictEqual(kindMismatch({ kind }, { paths: ["src/a.js"] }, CONTRACTS), null, kind);
});

test("[comment-only-product] a product file whose code stays the same is no product change for untested-product and a docs kind", () => {
  const file = "src/compose/documents.ts";
  const base = ["// Provisional ids.", "/**", " * The marks of a document.", " */", "export const ids = ['a'];"];
  const diffOf = (lines, source = { lines, imports: {}, base }) => ({ paths: [file], addedLines: { [file]: lines }, sources: { [file]: source } });
  const untested = (diff, kind = "feature") => deriveSignals({ intent: { kind }, diff, patterns: patternsFor() }).signals.some((signal) => signal.id === "untested-product");
  const docs = (diff) => kindMismatch({ kind: "docs" }, diff, CONTRACTS);

  const comments = diffOf(["// The ids the foundation writes.", "", "/**", " * The marks the foundation writes.", " *", " */", "export const ids = ['a'];"]);
  for (const kind of ["feature", "bug"]) assert.strictEqual(untested(comments, kind), false, kind);
  assert.strictEqual(docs(comments), null);

  const changed = {
    "a line of code": [...base.slice(0, 4), "export const ids = ['b'];"],
    "its indentation": [...base.slice(0, 4), "  export const ids = ['a'];"],
    "a block that comments the code out": [...base.slice(0, 4), "/*", "export const ids = ['a'];"],
    "a block left open by removing its close": [...base.slice(0, 3), "export const ids = ['a'];"],
    "a directive written as a comment": ["/** @jsx h */", ...base],
  };
  for (const [what, lines] of Object.entries(changed)) {
    assert.strictEqual(untested(diffOf(lines)), true, what);
    assert.match(docs(diffOf(lines))?.reason ?? "", /changes product code: src\/compose\/documents\.ts/, what);
  }
  const unknownBase = diffOf(comments.sources[file].lines, { lines: comments.sources[file].lines, imports: {} });
  assert.strictEqual(untested(unknownBase), true, "without the lines at the base the file counts");
  assert.notStrictEqual(docs(unknownBase), null);
});

test("a refactor that removes a contract line contradicts its kind, a moved or blank line does not", () => {
  const refactor = { kind: "refactor" };
  const diff = (removedLines, addedLines = {}) => ({ paths: [...new Set([...Object.keys(removedLines), ...Object.keys(addedLines)])], removedLines, addedLines });
  assert.deepStrictEqual(kindMismatch(refactor, diff({ "specs/orders.md": ["Orders MUST list 50 per page."] }), CONTRACTS), {
    reason: 'kind refactor, but the diff removes a line of a contract: specs/orders.md: "Orders MUST list 50 per page."',
    kinds: ["bug", "feature"],
  });
  assert.match(kindMismatch(refactor, diff({ "api/openapi.yaml": ["  /pages: {}"] }), CONTRACTS).reason, /api\/openapi\.yaml/, "the base patterns count too");
  assert.match(kindMismatch(refactor, diff({ "README.md": ["`GET /orders` lists the orders."] }), CONTRACTS).reason, /README\.md/, "documentation that states a contract");
  assert.strictEqual(kindMismatch(refactor, diff({ "README.md": ["Run the tests first."] }), CONTRACTS), null, "documentation without a contract");
  assert.strictEqual(kindMismatch(refactor, diff({ "specs/orders.md": ["   "] }), CONTRACTS), null, "a blank line");
  assert.strictEqual(kindMismatch(refactor, diff({ "specs/orders.md": ["Orders MUST list 50."] }, { "specs/pages.md": ["  Orders MUST list 50."] }), CONTRACTS), null, "a line moved to another contract");
  assert.notStrictEqual(kindMismatch(refactor, diff({ "specs/orders.md": ["Orders MUST list 50."] }, { "test/fixture.txt": ["Orders MUST list 50."] }), CONTRACTS), null, "a copy outside the contracts is no move");
  assert.strictEqual(kindMismatch(refactor, diff({ "src/api/orders.js": ["const size = 20;"] }), CONTRACTS), null, "code is not a contract document");
});

test("[B9] the user's answer covers the documentation lines a refactor removes that read like a contract, never a contract document", () => {
  const refactor = { kind: "refactor" };
  const readme = { "README.md": ["`GET /orders` lists the orders.", "Run the tests first.", "Call `POST /pages` to add one."] };
  const diff = { paths: ["README.md"], removedLines: readme, addedLines: {} };
  const keys = removedContractHits(diff, CONTRACTS).hits.map((hit) => hit.key);
  assert.deepStrictEqual(keys, ["README.md removes API: `GET /orders` lists the orders.", "README.md removes API: Call `POST /pages` to add one."]);
  assert.deepStrictEqual(kindMismatch(refactor, diff, CONTRACTS), {
    reason: 'kind refactor, but the diff removes a line of a contract: README.md: "`GET /orders` lists the orders."',
    kinds: ["bug", "feature"],
    answerable: true,
    first: { file: "README.md", line: "`GET /orders` lists the orders.", reason: "README.md removes API", key: keys[0] },
    hits: keys,
  });
  const answered = (hits) => [{ id: "contract-removal", status: "resolved", answer: "Examples.", hits }];
  assert.strictEqual(kindMismatch(refactor, diff, CONTRACTS, answered(keys)), null, "an answer that saw every line");
  assert.match(kindMismatch(refactor, diff, CONTRACTS, answered([keys[0]])).reason, /POST \/pages/, "the first line the answer did not see");
  assert.notStrictEqual(kindMismatch(refactor, diff, CONTRACTS, [{ id: "contract-removal", status: "open", hits: keys }]), null, "an entry nobody answered");
  const withSpec = { paths: ["README.md", "specs/orders.md"], removedLines: { ...readme, "specs/orders.md": ["Orders MUST list 50 per page."] }, addedLines: {} };
  assert.deepStrictEqual(kindMismatch(refactor, withSpec, CONTRACTS, answered(keys)), {
    reason: 'kind refactor, but the diff removes a line of a contract: specs/orders.md: "Orders MUST list 50 per page."',
    kinds: ["bug", "feature"],
  }, "a contract document states the contract itself");
});

test("[E1.91] a refactor whose plan declares a contract document is warned of B9, with the record intent that raises the kind", () => {
  const state = (kind, paths) => ({ change: "tidy-api", intent: { kind }, plan: { paths } });
  const warning = refactorContractWarning(state("refactor", ["src/api.js", "specs/orders.md", "API/OpenAPI.yaml", "./specs/orders.md"]), CONTRACTS);
  assert.ok(
    warning.startsWith(
      "kind refactor, but the plan declares a contract document: API/OpenAPI.yaml, specs/orders.md; " +
        "ospec check and ospec close refuse removing a line of it with kind-mismatch (B9); if the change may remove one, raise the kind now: ",
    ),
    warning,
  );
  let how;
  try {
    requireDeclaredCeremony(state("refactor", []), { diff: { paths: ["specs/orders.md"], removedLines: { "specs/orders.md": ["Orders MUST list 50."] }, addedLines: {} }, contractPatterns: CONTRACTS });
  } catch (error) {
    assert.strictEqual(error.code, "kind-mismatch");
    how = error.how;
  }
  assert.ok(how && warning.endsWith(`raise the kind now: ${how}`), "the same command as the how of kind-mismatch");
  assert.match(how, /^ospec record intent --change tidy-api --kind <bug\|feature> /);

  for (const kind of ["docs", "bug", "feature"]) assert.strictEqual(refactorContractWarning(state(kind, ["specs/orders.md"]), CONTRACTS), null, kind);
  assert.strictEqual(refactorContractWarning(state("refactor", ["src/api.js", "README.md", "specs.md"]), CONTRACTS), null, "no contract document");
  assert.strictEqual(refactorContractWarning({ change: "tidy-api", intent: { kind: "refactor" } }, CONTRACTS), null, "no plan");
  assert.strictEqual(refactorContractWarning({ change: "tidy-api", intent: { ambiguous: true } }, CONTRACTS), null, "an ambiguous intent");
  const off = resolveContractPatterns({ contracts: { defaults: false } });
  assert.strictEqual(refactorContractWarning(state("refactor", ["api/openapi.yaml"]), off), null, "contracts.documents decides");
});

test("a feature cite outside the documentation names a file of the plan or the diff", () => {
  const coverage = [
    { category: "inputs", question: "Is a size above 100 refused?" },
    { category: "persistence", cite: { kind: "path", path: "src/store.js", line: 1 } },
    { category: "copy", cite: { kind: "path", path: "README.md", line: 2 } },
    { category: "errors", cite: { kind: "request", text: "the request fixes it" } },
  ];
  const state = { facts: { coverage }, plan: { paths: [] } };
  assert.deepStrictEqual(citesOutsidePlan(state, { paths: ["src/paginate.js"] }), [{ category: "persistence", path: "src/store.js", line: 1 }]);
  assert.deepStrictEqual(citesOutsidePlan(state, { paths: ["src/store.js"] }), [], "in the diff");
  assert.deepStrictEqual(citesOutsidePlan({ ...state, plan: { paths: ["src/store.js"] } }, { paths: [] }), [], "in the plan");
  assert.deepStrictEqual(citesOutsidePlan({ facts: { open: ["Does case matter?"] } }, { paths: [] }), [], "only a feature cites");
});

test("untested-product needs a test the diff adds a line to, not a deleted or emptied one (B3)", () => {
  const derive = (diff) => deriveSignals({ intent: { kind: "feature" }, diff, patterns: patternsFor() }).signals.some((signal) => signal.id === "untested-product");
  const product = { "src/a.js": ["module.exports = 1;"] };
  assert.strictEqual(derive({ paths: ["src/a.js", "test/a.test.js"], addedLines: { ...product, "test/a.test.js": ["assert(1);"] } }), false);
  assert.strictEqual(derive({ paths: ["src/a.js", "test/old.test.js"], addedLines: product }), true, "a deleted test");
  assert.strictEqual(derive({ paths: ["src/a.js", "test/empty.test.js"], addedLines: { ...product, "test/empty.test.js": ["", "  "] } }), true, "an emptied test");
});

// E1.53: the residues of the E1.44 reviews in the path classes.
test("[E1.53] classifyPath knows more code extensions, and code under a nested docs/ is product", () => {
  const product = ["src/main.c", "include/page.h", "src/page.cpp", "App/View.swift", "scripts/deploy.sh", "tools/build.ps1", "lib/page.scala", "lib/main.dart", "src/page.lua", "lib/page.ex", "src/docs/handler.py", "pkg/docs/render.go"];
  for (const file of product) assert.strictEqual(classifyPath(file), "product", file);
  for (const file of ["docs/conf.py", "docs/guide.md", "src/docs/guide.md", "README.md"]) assert.strictEqual(classifyPath(file), "docs", file);
});

// E1.102: a server template renders the app's HTML, as a .vue or an .html does.
test("[E1.102] server templates are product code, so HTML they write without escaping derives the security boundary", () => {
  const templates = ["Views/Home/Index.cshtml", "Pages/Post.razor", "app/views/posts/show.html.erb", "views/post.ejs", "views/post.hbs", "views/post.handlebars", "templates/post.jinja", "templates/post.jinja2", "templates/post.j2", "templates/post.html.twig"];
  for (const file of templates) assert.strictEqual(classifyPath(file), "product", file);
  assert.strictEqual(classifyPath("spec/views/posts/show.html.erb"), "test", "under the root's spec/");

  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const signals = (file, lines) => deriveSignals({ intent, diff: { paths: [file], addedLines: { [file]: lines } }, patterns: resolvePatterns({}) }).signals;
  const security = (file, lines) => signals(file, lines).find((s) => s.id === "security-boundary")?.reason;

  assert.strictEqual(security("src/table.js", ["row.innerHTML = `<td>${user.name}</td>`;"]), "security boundary: src/table.js adds unescaped HTML output (CWE-79)");
  assert.strictEqual(security("src/table.js", ["row.innerHTML = `<td>${esc(user.name)}</td>`;", "list.innerHTML = '';"]), undefined, "a value the line shows safe");
  assert.strictEqual(security("src/table.js", ["list.innerHTML = '<ul>'", '  + items + "</ul>";']), "security boundary: src/table.js adds unescaped HTML output (CWE-79)", "a value the next added line goes on with");
  assert.strictEqual(security("src/table.js", ["list.innerHTML = ''", "render(list);"]), undefined);
  // Without the file, only an added line right below goes on with the value.
  const split = (numbers) => deriveSignals({ intent, diff: { paths: ["src/table.js"], addedLines: { "src/table.js": ["list.innerHTML = ''", "  - 2;"] }, addedLineNumbers: { "src/table.js": numbers } }, patterns: resolvePatterns({}) })
    .signals.find((s) => s.id === "security-boundary")?.reason;
  assert.strictEqual(split([2, 3]), "security boundary: src/table.js adds unescaped HTML output (CWE-79)");
  assert.strictEqual(split([2, 5]), undefined, "the next added line sits in another hunk");
  const template = signals("Views/Post/Show.cshtml", ["<h1>@Model.Title</h1>", "<div>@Html.Raw(Model.Body)</div>"]);
  assert.strictEqual(template.find((s) => s.id === "security-boundary")?.reason, "security boundary: Views/Post/Show.cshtml adds unescaped HTML output (CWE-79)");
  assert.ok(template.some((s) => s.id === "untested-product"), "a template changed without a test, as a .vue would be");
});

// E1.103: TypeScript's ES module and CommonJS extensions, as .mjs and .cjs.
test("[E1.103] .mts and .cts are product code, named as a JS test they are tests, and their content derives the signals with the rules of JS", () => {
  for (const file of ["src/a.mts", "src/a.cts", "src/docs/handler.mts"]) assert.strictEqual(classifyPath(file), "product", file);
  for (const file of ["src/a.test.mts", "src/a.spec.mts", "src/a.test.cts", "src/a.spec.cts"]) assert.strictEqual(classifyPath(file), "test", file);

  const intent = { kind: "feature", summary: "s", acceptance: "a" };
  const reasons = (diff) => Object.fromEntries(deriveSignals({ intent, diff, patterns: resolvePatterns({}) }).signals.map((s) => [s.id, s.reason]));
  const added = (file, lines) => ({ paths: [file], addedLines: { [file]: lines }, sources: { [file]: { lines, imports: {} } } });

  const run = reasons(added("src/run.mts", ["execSync(`git log ${branch}`);"]));
  assert.strictEqual(run["security-boundary"], "security boundary: src/run.mts adds composed shell command (CWE-78)");
  assert.strictEqual(run["untested-product"], "product code without a test: touches src/run.mts");
  const store = reasons(added("src/store.cts", ["fs.writeFileSync(file, data);"]));
  assert.strictEqual(store["persistent-data"], "persistent data: src/store.cts adds writeFile");
  assert.strictEqual(reasons(added("src/run.mts", ["// execSync(`git log ${branch}`);"]))["security-boundary"], undefined, "a comment in the syntax of JS");

  const tested = { paths: ["src/run.mts", "src/run.test.mts"], addedLines: { "src/run.mts": ["export const run = () => 1;"], "src/run.test.mts": ["assert.equal(run(), 1);"] } };
  assert.deepStrictEqual(addedTests(tested), ["src/run.test.mts"]);
  assert.strictEqual(reasons(tested)["untested-product"], undefined, "a test the diff adds code to");
});

test("[E1.53] a comment-only line, or a file without a code extension under a test directory, is not a test the diff adds", () => {
  const diff = {
    paths: ["src/b.test.js", "test/a.test.js", "test/fixtures/page.json", "test/helper.js", "tests/golden.txt"],
    addedLines: {
      "src/b.test.js": ["/* size=50 */", "# size=50"],
      "test/a.test.js": ["// size=50", "  "],
      "test/fixtures/page.json": ['{"size": 50}'],
      "test/helper.js": ["module.exports = 50; // size"],
      "tests/golden.txt": ["50"],
    },
  };
  assert.deepStrictEqual(addedTests(diff), ["test/helper.js"]);
});

// #488: a SQL test (pgTAP, pg_prove, dbt) is code, so it closes a pair like
// any other test, while a migration stays neither test nor product.
test("[#488] a SQL test under a test directory or with a test suffix is a test the diff adds; a migration is not", () => {
  const migration = "supabase/migrations/20260101000000_fix.sql";
  const diff = {
    paths: ["supabase/tests/foo_test.sql", "tests/timeline.sql", "db/approval_test.sql", "supabase/tests/notes.sql", migration],
    addedLines: {
      "supabase/tests/foo_test.sql": ["SELECT plan(1);", "SELECT ok(true);"],
      "tests/timeline.sql": ["select is(1, 1);"],
      "db/approval_test.sql": ["SELECT ok(true);"],
      "supabase/tests/notes.sql": ["-- only a comment", "  "],
      [migration]: ["CREATE OR REPLACE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;"],
    },
  };
  assert.deepStrictEqual(addedTests(diff), ["supabase/tests/foo_test.sql", "tests/timeline.sql", "db/approval_test.sql"]);
  assert.strictEqual(classifyPath("db/approval_test.sql"), "test");
  assert.strictEqual(classifyPath(migration), "other", "a migration is not a test");
  assert.strictEqual(classifyPath("db/schema.sql"), "other", "nor product code");
});

// E1.48: the tests of rspec, pytest and the like, and Rust's inline tests,
// close a pair or boundary-tests like any other test.
test("[E1.48] classifyPath knows spec/, the _test and _spec suffixes of any code and a tests module", () => {
  const tests = ["spec/models/user_spec.rb", "engines/billing/spec/invoice.rb", "app/pages_test.py", "lib/page_test.rb", "src/page_test.cc", "src/page_spec.lua", "test/page_test.exs", "app/tests.py", "src/parser/tests.rs"];
  for (const file of tests) assert.strictEqual(classifyPath(file), "test", file);
  for (const file of ["src/latest.py", "src/contest.rb", "src/spec.rb", "src/specs/page.rb", "app/test.py", "src/page_test.txt", "openspec/specs/idd/spec.md"]) {
    assert.notStrictEqual(classifyPath(file), "test", file);
  }
});

// The Java and C# names matched in any case, so Latest.java and Contests.cs
// were tests, and spec/ at any depth made src/spec/openapi.js one: none
// derived untested-product, and the counterproof mounted them as tests.
test("classifyPath reads the Java and C# test names in their case, and spec/ below the root only for Ruby", () => {
  const tests = ["src/LatestTest.java", "src/PageTests.java", "src/ApplicationTests.java", "src/PageTests.cs", "spec/support/helpers.js", "spec/spec_helper.rb", "engines/billing/spec/support/factories.rb"];
  for (const file of tests) assert.strictEqual(classifyPath(file), "test", file);
  for (const file of ["src/Latest.java", "src/Contest.java", "src/Contests.cs", "src/spec/openapi.js", "lib/spec/parser.ts"]) {
    assert.strictEqual(classifyPath(file), "product", file);
  }
});

test("[E1.48] code added inside a Rust #[cfg(test)] module is a test the diff adds, and code added outside it is not", () => {
  const lines = [
    "pub fn page(n: u32) -> u32 {",
    "    n.max(1)",
    "}",
    "",
    "#[cfg(test)]",
    "mod tests {",
    "    use super::*;",
    "",
    "    #[test]",
    "    fn page_zero_is_one() {",
    "        assert_eq!(page(0), 1);",
    "    }",
    "}",
    "",
    "pub fn last() -> u32 {",
    "    9",
    "}",
  ];
  const diff = (added) => ({ paths: ["src/lib.rs"], addedLines: { "src/lib.rs": added }, sources: { "src/lib.rs": { lines, imports: {} } } });
  assert.deepStrictEqual(addedTests(diff(["    n.max(1)", "    #[test]", "    fn page_zero_is_one() {", "        assert_eq!(page(0), 1);", "    }"])), ["src/lib.rs"]);
  assert.deepStrictEqual(addedTests(diff(["    n.max(1)"])), [], "product code only");
  assert.deepStrictEqual(addedTests(diff(["pub fn last() -> u32 {", "    9"])), [], "after the module closes");
  assert.deepStrictEqual(addedTests(diff(["", "    // page zero"])), [], "a blank or comment line");
  const untested = (added) => deriveSignals({ intent: { kind: "bug" }, diff: diff(added), patterns: patternsFor() }).signals.some((signal) => signal.id === "untested-product");
  assert.deepStrictEqual([untested(["    n.max(1)", "        assert_eq!(page(0), 1);"]), untested(["    n.max(1)"])], [false, true]);
});

// #496: a path that derives public-contract is a hit the user's answer may
// cover, tied to the lines the diff changes in it.
test("[#496] a contract path the user's answer covered stays out until it changes again or another path joins", () => {
  const { contractPathHits } = require("./idd-signals.js");
  const patterns = patternsFor();
  const diffOf = (files) => ({ paths: Object.keys(files), addedLines: Object.fromEntries(Object.entries(files).map(([file, [added]]) => [file, added])), removedLines: Object.fromEntries(Object.entries(files).map(([file, [, removed]]) => [file, removed])) });
  const seen = diffOf({ "src/api/search.js": [['import x from "npm:x";'], ['import x from "https://cdn/x";']], "src/util.js": [["const a = 1;"], []] });
  const hits = contractPathHits(seen, patterns);
  assert.deepStrictEqual(hits.map((hit) => [hit.file, hit.lines]), [["src/api/search.js", true]]);
  assert.match(hits[0].key, /^src\/api\/search\.js changes: sha256:[0-9a-f]{64}$/);
  assert.deepStrictEqual(contractPathHits({ paths: ["src/api/logo.png"] }, patterns).map((hit) => hit.lines), [false], "no line of a binary or renamed path");

  const retracted = [{ id: "public-contract", answer: "No route changes.", hits: hits.map((hit) => hit.key) }];
  const contract = (input) => deriveSignals({ intent: { kind: "bug" }, patterns, retracted, ...input }).signals.find((signal) => signal.id === "public-contract");
  assert.strictEqual(contract({ diff: seen }), undefined, "the answered changes");
  assert.strictEqual(contract({ diff: seen, declaration: { paths: ["src/api/search.js"] } }), undefined, "the answered path, planned again");
  assert.strictEqual(contract({ diff: seen, declaration: { paths: ["src/api/users.js"] } }).source, "declaration", "a planned path the answer did not see");
  const edited = diffOf({ "src/api/search.js": [['import x from "npm:x";', 'app.get("/gone", gone);'], ['import x from "https://cdn/x";']] });
  assert.strictEqual(contract({ diff: edited }).source, "diff", "another change to the answered path");
  const joined = diffOf({ "src/api/search.js": [['import x from "npm:x";'], ['import x from "https://cdn/x";']], "src/api/users.js": [["// sorted"], []] });
  assert.strictEqual(contract({ diff: joined }).reason, "public contract: touches src/api/search.js and 1 more (matches **/api/**)");
  assert.strictEqual(deriveSignals({ intent: { kind: "bug" }, patterns, diff: seen, retracted: [{ id: "public-contract", retract_reason: "no API change" }] }).signals.some((signal) => signal.id === "public-contract"), true, "a plain retraction covers no path");
});
