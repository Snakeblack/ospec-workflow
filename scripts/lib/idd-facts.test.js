"use strict";

const test = require("node:test");
const assert = require("node:assert");

const {
  CATEGORY_IDS,
  CORE_CATEGORY_IDS,
  COVERAGE_RULES,
  citedCoverage,
  countTests,
  factsFromCoverage,
  featureCommand,
  featureCoverageHow,
  isConcrete,
  projectCategories,
  resolveFeatureCoverage,
  testCounts,
} = require("./idd-facts.js");

const REQUEST = "Build a task list that stores items and rejects an empty title.";

function filesOf(tree) {
  return (file) => (Object.prototype.hasOwnProperty.call(tree, file) ? tree[file] : null);
}

test("a concrete question names a limit, a value or a format", () => {
  assert.strictEqual(isConcrete("¿el título admite más de 200 caracteres?", "inputs"), true);
  assert.strictEqual(isConcrete("¿se persiste en localStorage o solo en memoria?", "persistence"), true);
  assert.strictEqual(isConcrete('¿el filtro usa "todas"?', "url-state"), true);
  assert.strictEqual(isConcrete("¿accesibilidad?", "accessibility"), false);
  assert.strictEqual(isConcrete("¿errores?", "errors"), false);
  assert.strictEqual(isConcrete("¿entradas y límites?", "inputs"), false);
});

test("a feature cite must be a real line or a fragment of the request", () => {
  const tree = { "README.md": "line one\nline two\n" };
  const covered = resolveFeatureCoverage({
    openFacts: ["inputs:¿el título admite más de 200 caracteres?"],
    cites: ["persistence=README.md:2"],
    quotes: ["uniqueness=Build a task list", "copy=that stores items", "url-state=rejects an empty", "accessibility=an empty title.", "errors=task list that"],
    request: REQUEST,
    readFile: filesOf(tree),
  });
  assert.strictEqual(covered.error, undefined);
  assert.strictEqual(covered.coverage.find((entry) => entry.category === "persistence").cite.line, 2);
  assert.deepStrictEqual(resolveFeatureCoverage({ cites: ["persistence=README.md:9"], readFile: filesOf(tree) }).error.code, "cite-unresolved");
  assert.deepStrictEqual(resolveFeatureCoverage({ cites: ["persistence=../README.md:1"], readFile: filesOf(tree) }).error.code, "cite-unresolved");
  assert.deepStrictEqual(
    resolveFeatureCoverage({ quotes: [`copy=not in the request!!`], request: REQUEST, readFile: filesOf(tree) }).error.code,
    "cite-unresolved",
  );
  assert.strictEqual(resolveFeatureCoverage({ openFacts: ["inputs:¿límites?"], readFile: filesOf(tree) }).error.code, "facts-undeclared");
});

test("a quoted value needs three characters besides spaces", () => {
  assert.strictEqual(isConcrete('"x"', "inputs"), false);
  assert.strictEqual(isConcrete("¿« a »?", "uniqueness"), false);
  assert.strictEqual(isConcrete("¿el filtro usa «abc»?", "url-state"), true);
});

test("a cite must point at a line with a letter or a digit", () => {
  const tree = { "README.md": "# demo\n\n---\n```\n" };
  for (const line of [2, 3, 4]) {
    assert.strictEqual(resolveFeatureCoverage({ cites: [`copy=README.md:${line}`], readFile: filesOf(tree) }).error.code, "cite-unresolved");
  }
  assert.match(resolveFeatureCoverage({ cites: ["copy=README.md:2"], readFile: filesOf(tree) }).error.message, /README\.md:2/);
  assert.strictEqual(resolveFeatureCoverage({ cites: ["copy=README.md:1"], readFile: filesOf(tree) }).error.code, "facts-undeclared");
});

test("each category needs its own line, fragment or question", () => {
  const tree = { "README.md": "line one\nline two\n" };
  const sameLine = resolveFeatureCoverage({ cites: ["copy=README.md:1", "errors=README.md:1"], readFile: filesOf(tree) });
  assert.strictEqual(sameLine.error.code, "facts-undeclared");
  assert.match(sameLine.error.message, /errors reuses the cite of copy/);
  const sameQuote = resolveFeatureCoverage({ quotes: [`copy=${REQUEST}`, `errors= ${REQUEST} `], request: ` ${REQUEST} `, readFile: filesOf(tree) });
  assert.strictEqual(sameQuote.error.code, "facts-undeclared");
  const stored = citedCoverage().map((entry, index) => (index === 1 ? { ...entry, cite: citedCoverage()[0].cite } : entry));
  assert.strictEqual(factsFromCoverage(stored).error.code, "facts-undeclared");
  const paths = CATEGORY_IDS.map((id) => ({ category: id, cite: { kind: "path", path: "README.md", line: 1 } }));
  assert.strictEqual(factsFromCoverage(paths).error.code, "facts-undeclared");
});

test("missing categories are refused and name the command", () => {
  const result = resolveFeatureCoverage({ request: REQUEST, readFile: () => null });
  assert.strictEqual(result.error.code, "facts-undeclared");
  assert.match(result.error.how, /--open-fact inputs:/);
  assert.match(result.error.message, /inputs/);
});

// E1.75: the question #390 asked of every feature is asked where the change
// has a public contract, persistent data or a security boundary; the record
// that knows its signals (idd-record.js) asks it.
test("cites alone cover a feature; its risk signals decide the question (E1.75)", () => {
  const tree = { "README.md": "one\ntwo\nthree\nfour\nfive\nsix\nseven\n" };
  const cites = CATEGORY_IDS.map((id, index) => `${id}=README.md:${index + 1}`);
  const cited = resolveFeatureCoverage({ cites, request: REQUEST, readFile: filesOf(tree) });
  assert.strictEqual(cited.error, undefined);
  assert.ok(cited.coverage.every((entry) => entry.cite), "every category keeps its cite");
  assert.match(COVERAGE_RULES, /With public-contract, persistent-data or security-boundary among its signals, at least one category is an --open-fact/);
  assert.doesNotMatch(COVERAGE_RULES, /At least one category is an --open-fact: the user sees the plan before it is built/);
  const asked = resolveFeatureCoverage({
    openFacts: ["inputs:¿el título admite más de 200 caracteres?"],
    cites: cites.slice(1),
    request: REQUEST,
    readFile: filesOf(tree),
  });
  assert.strictEqual(asked.error, undefined);
  assert.strictEqual(asked.coverage[0].question, "¿el título admite más de 200 caracteres?");
  // A state recorded before the rule, with every category cited, stays valid.
  assert.strictEqual(factsFromCoverage(citedCoverage()).error, undefined);
});

test("resolved coverage stores the seven categories in order", () => {
  const built = factsFromCoverage(citedCoverage());
  assert.deepStrictEqual(
    built.facts.coverage.map((entry) => entry.category),
    [...CATEGORY_IDS],
  );
  assert.strictEqual(factsFromCoverage([{ category: "inputs", question: "¿errores?" }]).error.code, "facts-undeclared");
});

test("a recognized runner reporting zero tests is not a passing count", () => {
  assert.strictEqual(countTests(["ℹ tests 0", "ℹ pass 0"]), 0);
  assert.strictEqual(countTests(["# tests 4", "# pass 4"]), 4);
  assert.strictEqual(countTests(["Could not find any test files"]), 0);
  assert.strictEqual(countTests(["no tests ran in 0.01s"]), 0);
  assert.strictEqual(countTests(["lint clean"]), null);
});

// #606: the figures a release quotes come from the run, not from a reading of
// the terminal: the last summary of the tail wins, a count it lacks is left out.
test("a run records the tests, passes and skips of the last summary in its tail", () => {
  const twoPhases = ["ℹ tests 4889", "ℹ pass 4886", "ℹ fail 0", "ℹ skipped 3", "ℹ tests 5368", "ℹ suites 0", "ℹ pass 5363", "ℹ fail 0", "ℹ skipped 5"];
  assert.deepStrictEqual(testCounts(twoPhases), { tests: 5368, tests_passed: 5363, tests_skipped: 5 });
  assert.deepStrictEqual(testCounts(["# tests 4", "# pass 3", "# fail 0", "# skipped 1"]), { tests: 4, tests_passed: 3, tests_skipped: 1 });
  assert.deepStrictEqual(testCounts(["ℹ tests 2", "ℹ pass 2"]), { tests: 2, tests_passed: 2 });
  assert.deepStrictEqual(testCounts(["5 passed, 1 skipped in 0.2s", "skipped tests: 1"]), {});
  assert.deepStrictEqual(testCounts(["lint clean"]), {});
  assert.deepStrictEqual(testCounts(undefined), {});
});

test("a cite never names a manifest or a lockfile (B6)", () => {
  const { classifyPath } = require("./idd-signals.js");
  const tree = { "package.json": '{\n  "name": "tasks"\n}\n', "pnpm-lock.yaml": "lockfileVersion: 9\n", "src/store.js": "// empty when corrupt\n" };
  for (const file of ["package.json", "pnpm-lock.yaml"]) {
    const refused = resolveFeatureCoverage({ cites: [`persistence=${file}:1`], readFile: filesOf(tree), classify: classifyPath });
    assert.strictEqual(refused.error.code, "cite-unresolved", file);
    assert.match(refused.error.message, new RegExp(`^${file.replace(".", "\\.")} is a manifest`));
  }
  const code = resolveFeatureCoverage({ cites: ["persistence=src/store.js:1"], readFile: filesOf(tree), classify: classifyPath });
  assert.notStrictEqual(code.error?.code, "cite-unresolved", "a code cite resolves; check verifies its plan");
  // A stored state keeps validating its cites as it was recorded.
  assert.strictEqual(factsFromCoverage(citedCoverage().map((entry) => (entry.category === "persistence" ? { category: "persistence", cite: { kind: "path", path: "package.json", line: 2 } } : entry))).error, undefined);
});

test("a manifest cite is refused however its path is spelled (B6)", () => {
  const { classifyPath } = require("./idd-signals.js");
  const tree = { "package.json": '{\n  "name": "tasks"\n}\n' };
  for (const spelling of ["package.json/", "package.json/.", "./package.json", "docs/../package.json"]) {
    const refused = resolveFeatureCoverage({ cites: [`persistence=${spelling}:2`], readFile: filesOf(tree), classify: classifyPath });
    assert.strictEqual(refused.error?.code, "cite-unresolved", spelling);
  }
  const canonical = resolveFeatureCoverage({ cites: ["persistence=./README.md:1"], readFile: filesOf({ "README.md": "line one\n" }), classify: classifyPath });
  assert.notStrictEqual(canonical.error?.code, "cite-unresolved", "a leading ./ still names the file");
});

// E4.16: url-state and accessibility belong to a user interface.
test("a project with code and no UI file covers the five core categories", () => {
  const { classifyPath } = require("./idd-signals.js");
  const cli = projectCategories({ files: ["src/cli.js", "test/cli.test.js", "README.md"], classify: classifyPath });
  assert.deepStrictEqual(cli.categories, [...CORE_CATEGORY_IDS]);
  assert.deepStrictEqual(cli.omitted, ["url-state", "accessibility"]);
  assert.match(cli.reason, /no UI file/);
  for (const ui of ["public/index.html", "src/App.tsx", "src/styles.scss", "src/Page.vue", "src/page.astro"]) {
    assert.deepStrictEqual(projectCategories({ files: ["src/cli.js", ui], classify: classifyPath }).categories, [...CATEGORY_IDS], ui);
  }
  // A UI file the plan declares brings them back; a project without code,
  // or whose files cannot be read, covers all seven.
  assert.deepStrictEqual(projectCategories({ files: ["src/cli.js"], planPaths: ["src/view.jsx"], classify: classifyPath }).categories, [...CATEGORY_IDS]);
  assert.deepStrictEqual(projectCategories({ files: ["README.md", "package.json"], classify: classifyPath }).categories, [...CATEGORY_IDS]);
  assert.deepStrictEqual(projectCategories({ files: null, classify: classifyPath }).categories, [...CATEGORY_IDS]);
});

test("the template asks every category the project covers, and its refusal names it", () => {
  const command = featureCommand(CORE_CATEGORY_IDS);
  for (const id of CORE_CATEGORY_IDS) assert.ok(command.includes(`--open-fact ${id}:"<question>"`), id);
  assert.doesNotMatch(command, /url-state|accessibility/);
  const refused = resolveFeatureCoverage({ openFacts: ["¿Qué prioridad recibe una tarea creada sin --priority?"], categories: CORE_CATEGORY_IDS, readFile: () => null });
  assert.strictEqual(refused.error.code, "facts-undeclared");
  assert.strictEqual(refused.error.how, featureCoverageHow(CORE_CATEGORY_IDS));
  assert.ok(refused.error.how.startsWith(command));
  assert.match(refused.error.how, /url-state and accessibility are optional here/);
});

test("the core categories cover a feature without a UI; the others are accepted when given", () => {
  const asked = (ids) => ids.map((id, index) => `${id}:¿se admiten más de ${index + 2} valores?`);
  const core = resolveFeatureCoverage({ openFacts: asked(CORE_CATEGORY_IDS), categories: CORE_CATEGORY_IDS, readFile: () => null });
  assert.strictEqual(core.error, undefined);
  assert.deepStrictEqual(core.coverage.map((entry) => entry.category), [...CORE_CATEGORY_IDS]);
  const all = resolveFeatureCoverage({ openFacts: asked(CATEGORY_IDS), categories: CORE_CATEGORY_IDS, readFile: () => null });
  assert.deepStrictEqual(all.coverage.map((entry) => entry.category), [...CATEGORY_IDS]);
  // A UI project still needs all seven.
  const ui = resolveFeatureCoverage({ openFacts: asked(CORE_CATEGORY_IDS), readFile: () => null });
  assert.strictEqual(ui.error.message, "a feature must cover url-state, accessibility");
  // The stored coverage keeps the core five and refuses less.
  assert.deepStrictEqual(factsFromCoverage(core.coverage).facts.coverage, core.coverage);
  assert.strictEqual(factsFromCoverage(core.coverage.slice(1)).error.message, "a feature must cover inputs");
});
