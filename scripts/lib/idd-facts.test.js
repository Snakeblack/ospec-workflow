"use strict";

const test = require("node:test");
const assert = require("node:assert");

const {
  CATEGORY_IDS,
  CORE_CATEGORY_IDS,
  COVERAGE_RULES,
  changedCiteWarning,
  changedCites,
  citeLineHash,
  citedCoverage,
  countTests,
  factsFromCoverage,
  featureCommand,
  featureCoverageHow,
  hasLoadError,
  isConcrete,
  missingUiCategories,
  projectCategories,
  recordedFeatureCommand,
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

test("a path cite keeps the sha256 of its line, and a cite already recorded keeps its entry (E1.118)", () => {
  const sha256 = (text) => require("node:crypto").createHash("sha256").update(text).digest("hex");
  assert.strictEqual(citeLineHash("  line two \r"), sha256("line two"), "the spaces at either end and a CR are not the line");
  const given = {
    openFacts: ["inputs:¿el título admite más de 200 caracteres?"],
    cites: ["persistence=README.md:2"],
    quotes: ["uniqueness=Build a task list", "copy=that stores items", "errors=task list that"],
    request: REQUEST,
    readFile: filesOf({ "README.md": "line one\r\n\tline two\r\n" }),
    categories: CORE_CATEGORY_IDS,
  };
  const persistence = (result) => result.coverage.find((entry) => entry.category === "persistence");
  assert.deepStrictEqual(persistence(resolveFeatureCoverage(given)).cite, { kind: "path", path: "README.md", line: 2, sha256: sha256("line two") });
  // Repeating the intent keeps the recorded entry, with its fingerprint or
  // without one; another line of the same category is fingerprinted anew.
  const recorded = (cite) => [{ category: "persistence", cite: { kind: "path", path: "README.md", ...cite } }];
  for (const cite of [{ line: 2 }, { line: 2, sha256: sha256("an older line") }]) {
    assert.deepStrictEqual(persistence(resolveFeatureCoverage({ ...given, recorded: recorded(cite) })), recorded(cite)[0]);
  }
  assert.strictEqual(persistence(resolveFeatureCoverage({ ...given, recorded: recorded({ line: 1 }) })).cite.sha256, sha256("line two"));
  // Stored coverage keeps a valid fingerprint and refuses another.
  const stored = (cite) => factsFromCoverage(citedCoverage().map((entry) => (entry.category === "persistence" ? { category: "persistence", cite: { kind: "path", path: "README.md", line: 2, ...cite } } : entry)));
  assert.strictEqual(stored({ sha256: sha256("line two") }).facts.coverage.find((entry) => entry.category === "persistence").cite.sha256, sha256("line two"));
  assert.strictEqual(stored({}).facts.coverage.find((entry) => entry.category === "persistence").cite.sha256, undefined);
  assert.strictEqual(stored({ sha256: "abc" }).error.code, "facts-undeclared");
});

test("a cite whose line no longer reads as recorded names where it is now, or why there is none (E1.118)", () => {
  const coverage = [
    { category: "inputs", cite: { kind: "path", path: "a.js", line: 3, sha256: citeLineHash("b") } },
    { category: "copy", cite: { kind: "path", path: "old.js", line: 1 } },
    { category: "errors", cite: { kind: "request", text: "the request settles errors" } },
    { category: "uniqueness", question: "¿se admiten 2 títulos iguales?" },
  ];
  const changed = (text) => changedCites(coverage, (file) => (file === "a.js" ? text : "anything"));
  const at = (extra) => [{ category: "inputs", path: "a.js", line: 3, ...extra }];
  assert.deepStrictEqual(changed("x\ny\n  b\r\n"), [], "the same line, indented and with CRLF");
  assert.deepStrictEqual(changed("b\nx\ny\nb\n"), at({ now: 4 }), "the nearest line with the same text");
  assert.deepStrictEqual(changed("b\nx\ny\nz\nb\n"), at({ now: 1 }), "on a tie, the earlier one");
  assert.deepStrictEqual(changed("x\ny\nz\n"), at({}));
  assert.deepStrictEqual(changed("x\n"), at({ missing: "line" }));
  assert.deepStrictEqual(changed(null), at({ missing: "file" }));
  assert.deepStrictEqual(changed("x\0y"), at({ missing: "text" }));

  const remedy = 'check that the code still settles inputs, and if it does not, ask it with ospec record gate --change tasks --gate user-decision --open --reason "<question>"';
  for (const [extra, where] of [
    [{ now: 4 }, "it is now at line 4"],
    [{}, "the line holds other text"],
    [{ missing: "line" }, "a.js has no line 3"],
    [{ missing: "file" }, "a.js is gone"],
    [{ missing: "text" }, "a.js is not text"],
  ]) {
    assert.strictEqual(changedCiteWarning("tasks", at(extra)[0]), `cite inputs=a.js:3 no longer reads as recorded: ${where}; ${remedy}`);
  }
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

// E4.16, E1.117: url-state and accessibility belong to a change of a user
// interface.
test("in a project with code the plan decides whether a feature covers the UI categories", () => {
  const { classifyPath } = require("./idd-signals.js");
  const covered = (files, planPaths) => projectCategories({ files, planPaths, classify: classifyPath });
  const UI = ["public/index.html", "src/App.tsx", "src/styles.scss", "src/Page.vue", "src/page.astro"];
  for (const files of [["src/cli.js", "README.md"], ["test/cli.test.js"], ["src/cli.js", ...UI]]) {
    for (const planPaths of [undefined, ["src/cli.js", "README.md"]]) {
      const cli = covered(files, planPaths);
      assert.deepStrictEqual([cli.categories, cli.omitted], [[...CORE_CATEGORY_IDS], ["url-state", "accessibility"]], `${files} with ${planPaths}`);
      assert.match(cli.reason, /a --path with a UI file adds them/);
    }
    for (const ui of UI) assert.deepStrictEqual(covered(files, ["src/cli.js", ui]), { categories: [...CATEGORY_IDS], omitted: [] }, `${files} with ${ui}`);
  }
  // A project without code, with only UI files or whose files cannot be read
  // covers all seven, whatever the plan.
  for (const files of [["README.md", "package.json"], ["index.html", "styles.css"], ["src/App.tsx", "src/App.test.tsx"], null]) {
    assert.deepStrictEqual(covered(files, ["src/cli.js"]).categories, [...CATEGORY_IDS], String(files));
  }
});

// E1.104: a server template is the view of the page it renders, so it is a UI
// file by its last extension, whatever format a dotted name puts before it.
test("a server template is a UI file", () => {
  const { classifyPath } = require("./idd-signals.js");
  const covered = (files, planPaths) => projectCategories({ files, planPaths, classify: classifyPath });
  const TEMPLATES = [
    "Views/Home/Index.cshtml",
    "Pages/Counter.razor",
    "app/views/posts/show.html.erb",
    "views/index.ejs",
    "views/layout.hbs",
    "views/card.handlebars",
    "templates/page.jinja",
    "templates/page.jinja2",
    "roles/web/templates/nginx.conf.j2",
    "templates/base.html.twig",
  ];
  for (const template of TEMPLATES) {
    assert.deepStrictEqual(covered(["src/app.py", template], ["src/app.py", template]), { categories: [...CATEGORY_IDS], omitted: [] }, template);
    assert.deepStrictEqual(missingUiCategories(citedCoverageWithout("url-state", "accessibility"), ["src/app.py", template]), { file: template, missing: ["url-state", "accessibility"] }, template);
  }
  // Templates are no other code: a project of only templates covers all seven.
  assert.deepStrictEqual(covered(["site.yml", ...TEMPLATES], ["site.yml"]).categories, [...CATEGORY_IDS]);
});

function citedCoverageWithout(...ids) {
  return { coverage: citedCoverage().filter((entry) => !ids.includes(entry.category)) };
}

test("a feature lacks the UI categories it left out once a path is a UI file (E1.117)", () => {
  const coverage = citedCoverage();
  const without = (...ids) => ({ coverage: coverage.filter((entry) => !ids.includes(entry.category)) });
  assert.deepStrictEqual(missingUiCategories(without("url-state", "accessibility"), ["src/cli.js", "web/app.css", "web/b.html"]), { file: "web/app.css", missing: ["url-state", "accessibility"] });
  assert.deepStrictEqual(missingUiCategories(without("accessibility"), ["web/app.css"]).missing, ["accessibility"]);
  assert.strictEqual(missingUiCategories(without("url-state", "accessibility"), ["src/cli.js"]), null);
  assert.strictEqual(missingUiCategories({ coverage }, ["web/app.css"]), null);
  // Another kind, and a state recorded before the coverage, owe none.
  for (const facts of [undefined, { basis: "The request fixes it." }, { open: ["Which?"] }]) assert.strictEqual(missingUiCategories(facts, ["web/app.css"]), null);
});

test("a recorded feature takes the UI categories it lacks alone, without reading its cites again (E1.117)", () => {
  const recorded = [
    { category: "inputs", question: "¿el título admite más de 200 caracteres?" },
    ...CORE_CATEGORY_IDS.slice(1).map((category, index) => ({ category, cite: { kind: "path", path: "gone.md", line: index + 1 } })),
  ];
  const readFile = filesOf({ "README.md": "one\ntwo\n" });
  const given = { openFacts: ['url-state:¿el filtro va en "?q="?'], cites: ["accessibility=README.md:1"], readFile, categories: CORE_CATEGORY_IDS };
  const joined = resolveFeatureCoverage({ ...given, recorded });
  assert.strictEqual(joined.error, undefined);
  assert.deepStrictEqual(joined.coverage.map((entry) => entry.category), [...CATEGORY_IDS]);
  assert.deepStrictEqual(joined.coverage.filter((entry) => CORE_CATEGORY_IDS.includes(entry.category)), recorded);
  // A cite the feature already uses, a core category with them and a change
  // without coverage are judged as before.
  assert.match(resolveFeatureCoverage({ ...given, recorded: recorded.map((entry) => (entry.category === "copy" ? { category: "copy", cite: { kind: "path", path: "README.md", line: 1 } } : entry)) }).error.message, /reuses the cite of/);
  assert.match(resolveFeatureCoverage({ ...given, openFacts: ["inputs:¿se admiten 0 tareas?"], recorded }).error.message, /must cover uniqueness, persistence, copy, errors$/);
  assert.match(resolveFeatureCoverage(given).error.message, /must cover inputs, uniqueness, persistence, copy, errors$/);
});

test("the record intent of a recorded feature repeats its intent as one shell word each", () => {
  const intent = { summary: "Show totals.", acceptance: 'The footer says "2 pages".' };
  assert.strictEqual(
    recordedFeatureCommand({ change: "add-totals", intent }),
    `ospec record intent --change add-totals --kind feature --summary "Show totals." --acceptance 'The footer says "2 pages".'`,
  );
  assert.ok(recordedFeatureCommand({ change: "add-totals", intent: { ...intent, request: "Show the totals." } }).endsWith(' --request "Show the totals."'));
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

test("E1.175 counts empty and mixed suites without inventing totals for Go packages", () => {
  for (const { lines, tests } of require("../../internal/testdata/check-counts.json")) {
    assert.strictEqual(countTests(lines), tests, lines.join("\n"));
    assert.strictEqual(testCounts(lines).tests ?? null, tests, lines.join("\n"));
  }
});

test("[E1.176] only explicit loading diagnostics flag a counterproof", () => {
  for (const line of [
    "# Error: Cannot find module '../src/pages'",
    "Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'pages'",
    "  code: 'MODULE_NOT_FOUND',",
    "E   \x1b[31mModuleNotFoundError: No module named 'pages'\x1b[0m",
    "ImportError: cannot import name 'pages'",
    "Caused by: java.lang.NoClassDefFoundError: app/Pages",
    "java.lang.ClassNotFoundException: app.Pages",
    "System.IO.FileNotFoundException : Could not load file or assembly 'Pages'",
    'pages.go:4:2: cannot find package "pages"',
    "pages.go:4:2: no required module provides package example.org/pages",
    "pages.ts(1,8): error TS2307: Cannot find module './pages'.",
    "pages.rb:1: cannot load such file -- pages (LoadError)",
    "error[E0432]: unresolved import `pages`",
  ]) assert.ok(hasLoadError([line, ...Array(25).fill("at ...")]), line);
  assert.ok(!hasLoadError(["AssertionError: Cannot find module 'x'", "not ok 1 - ImportError: demo", "# fail 1", "exit 1"]));
});

test("scope and repeated questions are additional to required coverage (E1.167)", () => {
  const inputs = ["inputs:Allow 0 pages?", "inputs:Limit totals to 99?"];
  const scope = ["Include drafts?", "scope:Exports: include CSV?"];
  const resolve = (openFacts, quotes = []) => resolveFeatureCoverage({ categories: ["inputs"], openFacts, quotes, request: REQUEST });
  const result = resolve([...scope, ...inputs]);
  assert.deepStrictEqual(result.coverage, [
    { category: "inputs", question: "Allow 0 pages?" }, { category: "inputs", question: "Limit totals to 99?" },
    { category: "scope", question: "Include drafts?" }, { category: "scope", question: "Exports: include CSV?" },
  ]);
  assert.match(resolve(scope).error.message, /must cover inputs/);
  for (const extra of [inputs[0], "Allow 0 pages?", "copy:Allow 0 pages?", "unknown:Allow 1 page?", "scope:¿alcance?", "inputs:", ""]) {
    assert.strictEqual(resolve([...inputs, extra]).error.code, "facts-undeclared", extra);
  }
  for (const category of ["inputs", "scope"]) {
    assert.strictEqual(resolve(inputs, [`${category}=${REQUEST}`]).error.code, "facts-undeclared");
  }
  const recorded = [...result.coverage, ...citedCoverage().filter(entry => CORE_CATEGORY_IDS.slice(1).includes(entry.category))];
  const joined = resolveFeatureCoverage({ recorded, openFacts: ["url-state:Include page 1?", "accessibility:Label page 1?"] });
  assert.deepStrictEqual(joined.coverage.filter(entry => ["inputs", "scope"].includes(entry.category)), result.coverage);
  assert.deepStrictEqual(factsFromCoverage(joined.coverage).facts.coverage, joined.coverage);
});
