"use strict";

// E1.3 impact-signals: the filesystem and git side of signal derivation —
// idd/config.yaml, the stack markers at the root and the diff against a base
// (openspec/specs/idd/spec.md, REQ-idd-012, REQ-idd-013).

const test = require("node:test");
const assert = require("node:assert");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const { resolvePatterns } = require("./idd-impact.js");
const {
  EMPTY_TREE,
  IddWorkspaceError,
  changesNoProduct,
  commitTree,
  counterproofMount,
  counterproofPaths,
  mountCounterproof,
  readArchitecture,
  readCheckFingerprints,
  readCheckTreeFingerprint,
  readDecisionRecords,
  readFitnessSources,
  readGitDiff,
  readHead,
  readKnowledgeSources,
  readProjectContext,
  readTreeFingerprint,
  snapshotTree,
  treeBlobs,
  treeNumstat,
} = require("./idd-workspace.js");

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "idd-workspace-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(root, rel, content) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function git(root, ...args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function gitRepo(t) {
  const root = tempDir(t);
  git(root, "init", "-q");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "user.name", "test");
  git(root, "config", "commit.gpgsign", "false");
  return root;
}

function commitAll(root, message) {
  git(root, "add", "-A");
  git(root, "commit", "-q", "--no-verify", "-m", message);
}

test("project context without a config uses the detected stacks and the defaults", (t) => {
  const root = tempDir(t);
  write(root, "package.json", "{}");
  const context = readProjectContext(root);
  assert.strictEqual(context.mode, null);
  assert.strictEqual(context.strictTdd, false);
  assert.deepStrictEqual(context.stacks, ["node"]);
  assert.ok(context.patterns["public-contract"].includes("**/routes/**"));
});

test("project context reads mode, strict_tdd and the impact section from idd/config.yaml", (t) => {
  const root = tempDir(t);
  write(root, "idd/config.yaml", "mode: idd\nstrict_tdd: true\nimpact:\n  public_contract:\n    - cli/**\n");
  const context = readProjectContext(root);
  assert.strictEqual(context.mode, "idd");
  assert.strictEqual(context.strictTdd, true);
  assert.deepStrictEqual(context.stacks, []);
  assert.ok(context.patterns["public-contract"].includes("cli/**"));
});

test("project context adds the files a public package.json publishes", (t) => {
  const root = tempDir(t);
  write(root, "package.json", JSON.stringify({ name: "tiny", main: "index.js", types: "index.d.ts" }));
  assert.deepStrictEqual(readProjectContext(root).patterns.published, ["index.d.ts", "index.js"]);
  write(root, "package.json", JSON.stringify({ name: "app", private: true, main: "src/app.js" }));
  assert.deepStrictEqual(readProjectContext(root).patterns.published, []);
  write(root, "package.json", "{ not json");
  assert.deepStrictEqual(readProjectContext(root).patterns.published, [], "a malformed manifest publishes nothing");
});

test("openspec/config.yaml is SDD configuration and never configures IDD", (t) => {
  const root = tempDir(t);
  write(root, "openspec/config.yaml", "strict_tdd: true\nimpact:\n  public_contract:\n    - cli/**\n");
  const context = readProjectContext(root);
  assert.strictEqual(context.strictTdd, false);
  assert.ok(!context.patterns["public-contract"].includes("cli/**"));
});

test("an invalid configuration is reported with its code", (t) => {
  const root = tempDir(t);
  write(root, "idd/config.yaml", "impact:\n  stack: cobol\n");
  assert.throws(() => readProjectContext(root), (error) => error.code === "impact-config-invalid");
  write(root, "idd/config.yaml", "workflow:\n  mode: idd\n");
  assert.throws(() => readProjectContext(root), (error) => error.code === "config-invalid");
});

test("the diff holds modified, deleted and untracked paths with their added and removed lines", (t) => {
  const root = gitRepo(t);
  write(root, "src/api/orders.js", "const size = 20;\nmodule.exports = { size };\n");
  write(root, "src/legacy/fax.js", "module.exports = {};\n");
  write(root, "db/seed.sql", "-- seed v1\nSELECT 1;\n");
  commitAll(root, "base");

  write(root, "src/api/orders.js", "const size = 50;\nmodule.exports = { size };\n");
  fs.rmSync(path.join(root, "src/legacy/fax.js"));
  write(root, "db/migrations/002_drop.sql", "-- cleanup\nALTER TABLE customers DROP COLUMN fax;\n");
  write(root, "db/seed.sql", "++ counter\nSELECT 1;\n");
  write(root, "idd/c/state.yaml", "{}\n");

  const diff = readGitDiff(root);
  assert.deepStrictEqual(diff.paths, ["db/migrations/002_drop.sql", "db/seed.sql", "src/api/orders.js", "src/legacy/fax.js"]);
  assert.deepStrictEqual(diff.addedLines["src/api/orders.js"], ["const size = 50;"]);
  assert.deepStrictEqual(diff.addedLines["db/migrations/002_drop.sql"], [
    "-- cleanup",
    "ALTER TABLE customers DROP COLUMN fax;",
  ]);
  assert.ok(!("src/legacy/fax.js" in diff.addedLines));
  assert.deepStrictEqual(diff.removedLines, {
    "db/seed.sql": ["-- seed v1"],
    "src/api/orders.js": ["const size = 20;"],
    "src/legacy/fax.js": ["module.exports = {};"],
  });
  // Inside a hunk, `---` and `+++` are a removed `--` and an added `++` line.
  assert.deepStrictEqual(diff.addedLines["db/seed.sql"], ["++ counter"]);
});

test("each added line of a tracked file carries its number in the new file", (t) => {
  const root = gitRepo(t);
  write(root, "src/a.js", "one\ntwo\nthree\nfour\nfive");
  commitAll(root, "base");
  write(root, "src/a.js", "one\nTWO\nfour\nFIVE");
  write(root, "src/new.js", "x\n");

  const diff = readGitDiff(root);
  assert.deepStrictEqual(diff.addedLines["src/a.js"], ["TWO", "FIVE"]);
  assert.deepStrictEqual(diff.addedLineNumbers["src/a.js"], [2, 4], "removed lines and the no-newline marker take no number");
  assert.deepStrictEqual(diff.removedLines["src/a.js"], ["two", "three", "five"]);
  assert.deepStrictEqual(diff.removedLineNumbers["src/a.js"], [2, 3, 5], "each removed line keeps its number at the base");
  assert.deepStrictEqual(diff.addedLines["src/new.js"], ["x"]);
  assert.strictEqual(diff.addedLineNumbers["src/new.js"], undefined, "an untracked file adds all its lines");
});

test("[comment-only-product] a product file changed in place holds its lines at the base; a new, renamed or re-moded one does not", (t) => {
  const root = gitRepo(t);
  const before = "one\ntwo\nthree\nfour\nfive\nsix";
  const moved = "a\nb\nc\nd\ne\nf\ng\nh\n";
  write(root, "src/a.js", before);
  write(root, "src/old.js", moved);
  write(root, "bin/run.sh", "#!/bin/sh\n# run\necho hi\n");
  commitAll(root, "base");

  // A line added at the top, one changed, one removed, and the end changed.
  write(root, "src/a.js", "zero\none\nTWO\nthree\nfive\nsix\nseven\n");
  git(root, "mv", "src/old.js", "src/new.js");
  write(root, "src/new.js", moved.replace("h\n", "H\n"));
  write(root, "bin/run.sh", "#!/bin/sh\n# run it\necho hi\n");
  // The working tree carries the mode, and the index does where git ignores it.
  fs.chmodSync(path.join(root, "bin/run.sh"), 0o755);
  git(root, "update-index", "--chmod=+x", "bin/run.sh");
  write(root, "src/added.js", "// new\n");

  const { sources } = readGitDiff(root);
  assert.deepStrictEqual(sources["src/a.js"].base, before.split("\n"));
  assert.deepStrictEqual(sources["src/a.js"].lines, ["zero", "one", "TWO", "three", "five", "six", "seven"]);
  for (const file of ["src/new.js", "bin/run.sh", "src/added.js"]) {
    assert.ok(sources[file], file);
    assert.strictEqual(sources[file].base, undefined, file);
  }
});

// A value split by the formatter goes on in the line below it in the file,
// changed or not, never in the next added line of another hunk.
test("a sink's value goes on with the line below it in the file, not with the next added line of another hunk", (t) => {
  const { securityHits } = require("./idd-signals.js");
  const root = gitRepo(t);
  write(root, "src/render.js", [
    "function render(list, menu, total) {",
    "  list.innerHTML = '<ul></ul>';",
    "  log(total);",
    "  const sum = total",
    "    - 1;",
    "  menu.innerHTML = '<ol>'",
    '    + items + "</ol>";',
    "}",
    "",
  ].join("\n"));
  commitAll(root, "base");
  write(root, "src/render.js", [
    "function render(list, menu, total) {",
    "  list.innerHTML = ''",
    "  log(total);",
    "  const sum = total",
    "    - 2;",
    "  menu.innerHTML = '<ul>'",
    '    + items + "</ol>";',
    "  nav.innerHTML = '<p>'",
    '    + label + "</p>";',
    "}",
    "",
  ].join("\n"));

  assert.deepStrictEqual(securityHits(readGitDiff(root), []).map((hit) => hit.key), [
    "src/render.js adds unescaped HTML output (CWE-79): menu.innerHTML = '<ul>'",
    "src/render.js adds unescaped HTML output (CWE-79): nav.innerHTML = '<p>'",
  ]);
});

test("the diff reads each changed product file with the product modules it imports by relative path", (t) => {
  const root = gitRepo(t);
  write(root, "src/store.js", "module.exports = { save };\n");
  write(root, "src/cli.ts", "export {};\n");
  write(root, "app/views.py", "x = 1\n");
  write(root, "test/cli.js", "\n");
  commitAll(root, "base");

  write(root, "src/cli.js", [
    'const store = require("./store.js");',
    'import { fmt } from "./util/format";',
    'export { parse } from "../lib/parse.mjs";',
    'const lazy = await import("./lazy.js");',
    'const helper = require("../test/helper.js");',
    'const outside = require("../../outside.js");',
    'const pkg = require("node:fs");',
    "",
  ].join("\n"));
  write(root, "src/cli.ts", 'import { save } from "./store.js";\n');
  write(root, "src/util/format/index.ts", "export const fmt = 1;\n");
  write(root, "lib/parse.mjs", "export const parse = 1;\n");
  write(root, "test/helper.js", "fs.writeFileSync('x', '');\n");
  write(root, "app/views.py", "from .models import Task\nfrom . import store, cache as c\nfrom ..shared.io import dump\nx = 2\n");
  write(root, "app/models.py", "class Task: pass\n");
  write(root, "app/store/__init__.py", "open('t', 'w')\n");
  write(root, "shared/io.py", "def dump(): pass\n");
  write(root, "test/cli.js", "fs.writeFileSync('y', '');\n");

  const { sources } = readGitDiff(root);
  assert.deepStrictEqual(Object.keys(sources["src/cli.js"].imports).sort(), [
    "lib/parse.mjs",
    "src/store.js",
    "src/util/format/index.ts",
  ]);
  assert.deepStrictEqual(sources["src/cli.js"].imports["src/store.js"], ["module.exports = { save };"]);
  assert.strictEqual(sources["src/cli.js"].lines[0], 'const store = require("./store.js");');
  assert.deepStrictEqual(Object.keys(sources["src/cli.ts"].imports), ["src/store.js"]);
  assert.deepStrictEqual(Object.keys(sources["app/views.py"].imports).sort(), ["app/models.py", "app/store/__init__.py", "shared/io.py"]);
  assert.ok(!("test/cli.js" in sources), "a test is not product");
  assert.ok(!("test/helper.js" in sources), "nor a module it imports");
  // #572: the names each import binds, with the name it takes from the module
  // (null for the module itself), none for a re-export.
  assert.deepStrictEqual(sources["src/cli.js"].names, { "lib/parse.mjs": {}, "src/store.js": { store: null }, "src/util/format/index.ts": { fmt: "fmt" } });
  assert.deepStrictEqual(sources["src/cli.ts"].names, { "src/store.js": { save: "save" } });
  assert.deepStrictEqual(sources["app/views.py"].names, { "app/models.py": { Task: "Task" }, "app/store/__init__.py": { store: null }, "shared/io.py": { dump: "dump" } });
});

// #572: what an import binds tells which calls reach the module.
test("[#572] each relative import binds its names with the name each takes, none for a side effect, and unknown where the module is used in place", (t) => {
  const root = gitRepo(t);
  write(root, "src/app.js", "module.exports = 1;\n");
  write(root, "app/views.py", "x = 1\n");
  commitAll(root, "base");
  for (const name of ["a", "b", "c", "d", "e", "f", "g", "h"]) write(root, `src/${name}.js`, "module.exports = {};\n");
  for (const name of ["m", "n", "o", "p"]) write(root, `app/${name}.py`, "x = 1\n");
  write(root, "src/app.js", [
    'const { load, save: persist, ...rest } = require("./a.js");',
    'import def, { one as uno, type Two } from "./b.js";',
    'import * as ns from "./c.js";',
    'require("./d.js");',
    'import "./e.js";',
    'require("./f.js").save(data);',
    'import("./g.js").then((m) => m.run());',
    "const lazy = await import(\"./h.js\");",
    "",
  ].join("\n"));
  write(root, "app/views.py", "from .m import a, b as c\nfrom . import n as nn\nfrom .o import *\nfrom .p import (\n    q,\n)\n");

  const { sources } = readGitDiff(root);
  assert.deepStrictEqual(sources["src/app.js"].names, {
    "src/a.js": { load: "load", persist: "save", rest: null },
    "src/b.js": { uno: "one", Two: "Two", def: null },
    "src/c.js": { ns: null },
    "src/d.js": {},
    "src/e.js": {},
    "src/f.js": null,
    "src/g.js": null,
    "src/h.js": { lazy: null },
  });
  assert.deepStrictEqual(sources["app/views.py"].names, { "app/m.py": { a: "a", c: "b" }, "app/n.py": { nn: null }, "app/o.py": null, "app/p.py": null });
});

test("the imports of a changed file never leave the repository through a symlink", (t) => {
  const root = gitRepo(t);
  const outside = tempDir(t);
  write(outside, "secret.js", "fs.writeFileSync('x', '');\n");
  write(root, "src/app.js", "module.exports = 1;\n");
  commitAll(root, "base");
  try {
    fs.symlinkSync(outside, path.join(root, "src", "linked"), "dir");
    fs.symlinkSync(path.join(outside, "secret.js"), path.join(root, "src", "secret.js"), "file");
  } catch (error) {
    t.skip(`symlink unavailable: ${error.message}`);
    return;
  }
  write(root, "src/app.js", 'require("./linked/secret.js");\nrequire("./secret.js");\n');

  const { sources } = readGitDiff(root);
  assert.deepStrictEqual(sources["src/app.js"].imports, {});
  assert.ok(!("src/secret.js" in sources), "a symlink is not read as a source");
});

test("an untracked symlink is its target, never followed, in the diff and the tree fingerprint", (t) => {
  const root = gitRepo(t);
  const outside = tempDir(t);
  write(outside, "secret.txt", "outside the repository\n");
  write(root, "src/app.js", "module.exports = 1;\n");
  commitAll(root, "base");
  try {
    fs.symlinkSync("missing/target", path.join(root, "broken"));
    fs.symlinkSync(outside, path.join(root, "linkdir"), "dir");
    fs.symlinkSync(path.join(outside, "secret.txt"), path.join(root, "linkfile"), "file");
  } catch (error) {
    t.skip(`symlink unavailable: ${error.message}`);
    return;
  }

  const diff = readGitDiff(root);
  assert.deepStrictEqual(diff.paths, ["broken", "linkdir", "linkfile"]);
  for (const link of diff.paths) {
    assert.deepStrictEqual(diff.addedLines[link], [fs.readlinkSync(path.join(root, link))], link);
  }
  assert.notDeepStrictEqual(diff.addedLines.linkfile, ["outside the repository"], "the target's content is not read");

  const before = readTreeFingerprint(root);
  write(outside, "secret.txt", "changed outside\n");
  assert.strictEqual(readTreeFingerprint(root), before, "the target's content is not read");
  // Node 24: fs.rmSync on a dangling symlink returns success and leaves the link.
  fs.unlinkSync(path.join(root, "broken"));
  fs.symlinkSync("other/target", path.join(root, "broken"));
  assert.notStrictEqual(readTreeFingerprint(root), before, "a new link target changes it");
});

// OSP-036: the bench deliveries of idd-7 derive persistent data only where the
// stored format changes (cli-local), and never from a test.
test("the bench deliveries of idd-7 derive persistent data in cli-local only, from the product", (t) => {
  const { deriveSignals } = require("./idd-signals.js");
  const bench = path.join(__dirname, "..", "evals");
  const deliveries = path.join(bench, "quality", "results", "gentle-ai-4__idd-7", "deliveries", "idd-7");
  // LF on every platform: a Windows checkout may hold CRLF copies.
  const lf = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const found = {};
  for (const name of fs.readdirSync(deliveries).sort()) {
    const scenario = name.replace(/-r\d+\.diff$/, "");
    const root = gitRepo(t);
    git(root, "config", "core.autocrlf", "false");
    const repo = path.join(bench, "bench", "scenarios", scenario, "repo");
    for (const file of fs.readdirSync(repo, { recursive: true })) {
      if (fs.statSync(path.join(repo, file)).isFile()) write(root, file, lf(path.join(repo, file)));
    }
    commitAll(root, "setup");
    execFileSync("git", ["-C", root, "apply", "--exclude=idd/*", "-"], { input: lf(path.join(deliveries, name)) });
    const diff = readGitDiff(root);
    const intent = { kind: scenario === "bugfix" ? "bug" : "feature" };
    const derivation = deriveSignals({ intent, diff, patterns: readProjectContext(root).patterns });
    const signal = derivation.signals.find((s) => s.id === "persistent-data");
    if (signal) found[name] = `${derivation.floor}: ${signal.reason}`;
  }
  const reason = "critical: persistent data: src/cli.js imports src/store.js, which uses writeFile";
  assert.deepStrictEqual(found, { "cli-local-r1.diff": reason, "cli-local-r2.diff": reason, "cli-local-r3.diff": reason });
});

// #572: persistent data comes from the writes the diff adds or removes and from
// those the code it touches reaches, never from the writes a touched file or an
// imported module already held elsewhere.
test("[#572] persistent data comes only from the writes the diff adds, removes or reaches", (t) => {
  const { persistentHits } = require("./idd-signals.js");
  const cli = [
    '"use strict";',
    "",
    'const fs = require("node:fs");',
    'const { load, save } = require("./store.js");',
    "",
    'const LOG = "tasks.log";',
    "const USAGE = `usage: tasks add <title>",
    "Options:",
    "  --priority <n>",
    "`;",
    "",
    "function add(file, title) {",
    "  const data = load(file);",
    "  data.tasks.push({ title });",
    "  save(file, data);",
    "}",
    "",
    "function log(task) {",
    "  // one entry per task",
    "  const entry = {",
    "    id: task.id,",
    "    title: task.title,",
    "  };",
    "  fs.appendFileSync(LOG, JSON.stringify(entry));",
    "}",
    "",
    "function readme(dir) {",
    "  fs.writeFileSync(dir, `# Tasks",
    "Run tasks add.",
    "`);",
    "}",
    "",
    "function help(out) {",
    "  out.write(USAGE);",
    "}",
    "",
    "module.exports = { add, help, log, readme };",
  ];
  const store = ["function save(file, data) {", "  fs.writeFileSync(file, JSON.stringify(data));", "}", "", "module.exports = { load, save };"];
  const hitsAfter = (edit) => {
    const root = gitRepo(t);
    write(root, "src/cli.js", `${cli.join("\n")}\n`);
    write(root, "src/store.js", `${store.join("\n")}\n`);
    commitAll(root, "base");
    write(root, "src/cli.js", `${edit(cli).join("\n")}\n`);
    return persistentHits(readGitDiff(root), resolvePatterns({ impact: {} })).map((hit) => hit.key);
  };
  const replace = (from, to) => (lines) => lines.map((line) => (line === from ? to : line));
  const remove = (from) => (lines) => lines.filter((line) => line !== from);
  const logWrite = "src/cli.js uses writeFile: fs.appendFileSync(LOG, JSON.stringify(entry));";

  // Text, a unit that writes nothing and a comment derive nothing.
  assert.deepStrictEqual(hitsAfter(replace("  --priority <n>", "  --priority <1-3>")), [], "the usage text");
  assert.deepStrictEqual(hitsAfter(replace("const USAGE = `usage: tasks add <title>", "const USAGE = `usage: tasks add <title> [--priority]")), [], "the usage constant");
  assert.deepStrictEqual(hitsAfter(replace("  out.write(USAGE);", "  out.write(`${USAGE}\\n`);")), [], "a unit that writes nothing");
  assert.deepStrictEqual(hitsAfter(replace("  // one entry per task", "  // an entry per task")), [], "a comment of a unit that writes");
  // A new field in a function that calls the imported save (cli-local).
  assert.deepStrictEqual(hitsAfter(replace("  data.tasks.push({ title });", "  data.tasks.push({ title, priority: 1 });")), [
    "src/cli.js imports src/store.js, which uses writeFile: fs.writeFileSync(file, JSON.stringify(data));",
  ]);
  // A field of the unit that writes, added or removed, and the constant it writes with.
  assert.deepStrictEqual(hitsAfter(replace("    title: task.title,", "    title: task.title.trim(),")), [logWrite], "a changed field");
  assert.deepStrictEqual(hitsAfter(remove("    title: task.title,")), [logWrite], "a removed field");
  assert.deepStrictEqual(hitsAfter(replace('const LOG = "tasks.log";', 'const LOG = "tasks.jsonl";')), [logWrite], "the file name it writes to");
  // Content a template literal writes, even at the start of a line.
  assert.deepStrictEqual(hitsAfter(replace("Run tasks add.", "Run tasks add <title>.")), ["src/cli.js uses writeFile: fs.writeFileSync(dir, `# Tasks"]);
  // A write the diff adds, changes or removes.
  assert.deepStrictEqual(hitsAfter(replace("  fs.appendFileSync(LOG, JSON.stringify(entry));", "  fs.appendFileSync(LOG, `${JSON.stringify(entry)}\\n`);")), [
    "src/cli.js adds writeFile: fs.appendFileSync(LOG, `${JSON.stringify(entry)}\\n`);",
    "src/cli.js removes writeFile: fs.appendFileSync(LOG, JSON.stringify(entry));",
    "src/cli.js uses writeFile: fs.appendFileSync(LOG, `${JSON.stringify(entry)}\\n`);",
  ]);
  assert.deepStrictEqual(hitsAfter(remove("  fs.appendFileSync(LOG, JSON.stringify(entry));")), ["src/cli.js removes writeFile: fs.appendFileSync(LOG, JSON.stringify(entry));"]);
});

test("the diff against a base includes committed work on the branch", (t) => {
  const root = gitRepo(t);
  write(root, "README.md", "x\n");
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();
  write(root, "src/auth/session.js", "module.exports = 1;\n");
  commitAll(root, "work");

  assert.deepStrictEqual(readGitDiff(root).paths, []);
  assert.deepStrictEqual(readGitDiff(root, { base }).paths, ["src/auth/session.js"]);
});

test("the diff is refused outside a git repository or with an unknown base", (t) => {
  const plain = tempDir(t);
  assert.throws(() => readGitDiff(plain), (error) => error instanceof IddWorkspaceError && error.code === "not-a-git-repo");

  const root = gitRepo(t);
  write(root, "a.txt", "a\n");
  commitAll(root, "base");
  assert.throws(() => readGitDiff(root, { base: "no-such-ref" }), (error) => error.code === "unknown-base");
  assert.throws(() => readGitDiff(root, { base: "--output=x" }), (error) => error.code === "unknown-base");
});

test("the head commit is the change base, and null outside git or before the first commit", (t) => {
  assert.strictEqual(readHead(tempDir(t)), null);
  const root = gitRepo(t);
  assert.strictEqual(readHead(root), null);
  write(root, "a.txt", "a\n");
  commitAll(root, "base");
  assert.strictEqual(readHead(root), git(root, "rev-parse", "HEAD").trim());
});

test("the source tree ignores the changes under idd/ and counts idd/config.yaml, and check-tree identity adds the effective checks", (t) => {
  const root = gitRepo(t);
  write(root, "src/app.js", "module.exports = 1;\n");
  write(root, "idd/config.yaml", "strict_tdd: true\n");
  commitAll(root, "base");

  const clean = readTreeFingerprint(root);
  assert.match(clean, /^sha256:[0-9a-f]{64}$/);
  assert.strictEqual(readTreeFingerprint(root), clean, "stable for the same tree");

  write(root, "idd/fix/state.yaml", "{}\n");
  write(root, "idd/fix/change.md", "# fix\n");
  write(root, "idd/archive/2026-01-01-old/state.yaml", "{}\n");
  assert.strictEqual(readTreeFingerprint(root), clean, "IDD state is not part of the tree");
  const noChecks = readCheckTreeFingerprint(root);
  assert.deepStrictEqual(readCheckFingerprints(root), { tree: clean, checkTree: noChecks });
  assert.strictEqual(readCheckTreeFingerprint(root), noChecks, "check identity is stable");
  write(root, "idd/fix/state.yaml", "{\"status\":\"closed\"}\n");
  assert.strictEqual(readCheckTreeFingerprint(root), noChecks, "CLI state writes do not invalidate check evidence");

  // E1.64: idd/config.yaml is a file of the project, tracked or not.
  write(root, "idd/config.yaml", "strict_tdd: false\n");
  const configured = readTreeFingerprint(root);
  assert.notStrictEqual(configured, clean, "a change to idd/config.yaml changes the tree");
  assert.notStrictEqual(readCheckTreeFingerprint(root), noChecks, "and the tree a check ran on");
  write(root, "idd/config.yaml", "checks:\n  test: npm test\n");
  const tree = readTreeFingerprint(root);
  const legacy = createHash("sha256").update(`check-tree\0${tree}\0[{"name":"test","command":"npm test"}]`).digest("hex");
  assert.deepStrictEqual(readCheckFingerprints(root), { tree, checkTree: `sha256:${legacy}` });
  write(root, "idd/config.yaml", "strict_tdd: true\n");
  assert.strictEqual(readTreeFingerprint(root), clean, "back to the committed configuration");
  write(root, "idd/notes.txt", "kept by the team\n");
  assert.notStrictEqual(readTreeFingerprint(root), clean, "an untracked file directly under idd/ counts too");
  fs.rmSync(path.join(root, "idd/notes.txt"));

  // The verifier list is part of a check's identity on the same tree.
  assert.strictEqual(readCheckTreeFingerprint(root, []), noChecks);
  assert.notStrictEqual(readCheckTreeFingerprint(root, [{ name: "test", command: "npm test" }]), noChecks, "adding a check changes check identity");
  assert.notStrictEqual(
    readCheckTreeFingerprint(root, [{ name: "test", command: "npm run test" }]),
    readCheckTreeFingerprint(root, [{ name: "test", command: "npm test" }]),
    "changing a command invalidates check identity",
  );

  write(root, "src/app.js", "module.exports = 2;\n");
  const edited = readTreeFingerprint(root);
  assert.notStrictEqual(edited, clean, "a tracked edit changes it");

  write(root, "src/new.js", "1\n");
  const untracked = readTreeFingerprint(root);
  assert.notStrictEqual(untracked, edited, "an untracked file changes it");
  write(root, "src/new.js", "2\n");
  assert.notStrictEqual(readTreeFingerprint(root), untracked, "untracked content counts");

  fs.rmSync(path.join(root, "src/new.js"));
  write(root, "src/app.js", "module.exports = 1;\n");
  assert.strictEqual(readTreeFingerprint(root), clean, "back to the committed tree");

  assert.throws(() => readTreeFingerprint(tempDir(t)), (error) => error.code === "not-a-git-repo");
});

test("a snapshot tree holds tracked and untracked files, idd/config.yaml among them, without touching the index, the changes under idd/, the receipts or the turn count", (t) => {
  const root = gitRepo(t);
  write(root, "src/app.js", "one\n");
  write(root, ".gitignore", "*.log\n");
  commitAll(root, "base");
  const base = commitTree(root, readHead(root));
  assert.strictEqual(commitTree(root, null), EMPTY_TREE);

  write(root, "src/app.js", "one\ntwo\n");
  write(root, "src/new.js", "fresh\n");
  write(root, "debug.log", "ignored\n");
  write(root, "idd/fix/state.yaml", "{}\n");
  write(root, "idd/archive/2026-01-01-old/change.md", "# old\n");
  write(root, "idd/config.yaml", "strict_tdd: true\n");
  write(root, ".ospec/review-receipts/abc.json", "{}\n");
  write(root, ".ospec/turns", "7\n");
  const before = git(root, "status", "--porcelain");
  const tree = snapshotTree(root);
  assert.strictEqual(git(root, "status", "--porcelain"), before, "the real index is untouched");

  const blobs = treeBlobs(root, tree);
  assert.ok(blobs.has("src/new.js"));
  assert.ok(!blobs.has("debug.log"));
  assert.deepStrictEqual([...blobs.keys()].filter((file) => file.startsWith("idd/") || file.startsWith(".ospec/")), ["idd/config.yaml"], "E1.64: of idd/, only the project's own files");
  assert.deepStrictEqual(treeNumstat(root, base, tree), [
    { path: "idd/config.yaml", added: 1, deleted: 0 },
    { path: "src/app.js", added: 1, deleted: 0 },
    { path: "src/new.js", added: 1, deleted: 0 },
  ]);
  assert.strictEqual(snapshotTree(root), tree, "the same working tree gives the same tree");
});

test("a snapshot tree works when a gitignore ignores idd", (t) => {
  const root = gitRepo(t);
  write(root, "src/app.js", "one\n");
  write(root, "idd/config.yaml", "strict_tdd: false\n");
  commitAll(root, "base");
  write(root, ".git/info/exclude", "idd/\n");
  write(root, "src/new.js", "fresh\n");
  write(root, "idd/fix/state.yaml", "{}\n");

  const tree = snapshotTree(root);
  const blobs = treeBlobs(root, tree);
  assert.ok(blobs.has("src/new.js"));
  assert.ok(!blobs.has("idd/fix/state.yaml"), "the change state stays out of the snapshot");
});

// ---------------------------------------------------------------------------
// Architecture references and new ADRs (E3.1, REQ-idd-020)
// ---------------------------------------------------------------------------

test("readArchitecture finds ADRs by id and scenarios in the knowledge map, and none without them", (t) => {
  const root = tempDir(t);
  assert.deepStrictEqual(readArchitecture(root), { adrs: new Map(), scenarios: new Set() });

  write(root, "docs/architecture/decisions/0002-sync.md", "# 0002. Integración síncrona\n\n- Status: accepted\n");
  write(root, "docs/architecture/decisions/README.md", "# Decisiones\n");
  write(root, "docs/architecture/knowledge-map.yaml", JSON.stringify({ quality_scenarios: [{ id: "deterministic-resume" }, { name: "sin id" }] }));
  const { adrs, scenarios } = readArchitecture(root);
  assert.deepStrictEqual([...adrs], [["0002", { path: "docs/architecture/decisions/0002-sync.md", status: "accepted" }]]);
  assert.deepStrictEqual([...scenarios], ["deterministic-resume"]);

  write(root, "docs/architecture/knowledge-map.yaml", "quality_scenarios:\n  - id: x\n");
  assert.throws(() => readArchitecture(root), (error) => error instanceof IddWorkspaceError && error.code === "knowledge-map-unreadable");
});

test("[REQ-idd-021] readKnowledgeSources reads the v2 map, ADR currency, scenarios, slots and glossary terms", (t) => {
  const root = tempDir(t);
  assert.deepStrictEqual(readKnowledgeSources(root), {
    map: null,
    sources: { adrs: new Map(), scenarios: new Set(), slots: new Map(), terms: null },
    warnings: [],
  });

  const map = {
    schema: "ospec-component-map/v2",
    components: [{ id: "engine", summary: "s", evidence: ["src/engine.js:1"], paths: ["src/**"], knowledge: { adrs: ["0001"] } }],
    boundaries: [],
    dependencies: [],
    divergences: [],
  };
  write(root, "src/engine.js", "module.exports = {};\n");
  write(root, "docs/architecture/component-map.yaml", JSON.stringify(map));
  write(root, "docs/architecture/decisions/0001-a.md", "# 0001. A\n\n- Status: accepted\n- Evidence: src/engine.js:1, src/engine.js:9\n");
  write(root, "docs/architecture/decisions/0002-b.md", "# 0002. B\n\n- Status: superseded by 0003\n- Evidence: src/engine.js:1\n");
  write(root, "docs/architecture/knowledge-map.yaml", JSON.stringify({ slots: [{ id: "team.shape", state: "confirmed" }], quality_scenarios: [{ id: "fast" }] }));
  write(root, "docs/product/glossary.md", "# Glossary\n\n## Change\n");
  const read = readKnowledgeSources(root);
  assert.deepStrictEqual(read.map, map);
  assert.deepStrictEqual(read.warnings, []);
  assert.deepStrictEqual([...read.sources.adrs.keys()], ["0001", "0002"]);
  assert.deepStrictEqual(read.sources.adrs.get("0001").evidence, ['"src/engine.js:9" is past the end of the file']);
  assert.deepStrictEqual(read.sources.adrs.get("0002"), { path: "docs/architecture/decisions/0002-b.md", status: "superseded", evidence: [] });
  assert.deepStrictEqual([...read.sources.scenarios], ["fast"]);
  assert.deepStrictEqual([...read.sources.slots], [["team.shape", "confirmed"]]);
  assert.deepStrictEqual([...read.sources.terms].sort(), ["change", "glossary"]);
});

test("[REQ-idd-021] an unreadable or invalid map is a warning with no map, never an error", (t) => {
  const root = tempDir(t);
  write(root, "docs/architecture/component-map.yaml", "components:\n  - id: x\n");
  write(root, "docs/architecture/knowledge-map.yaml", "slots: []\n");
  let read = readKnowledgeSources(root);
  assert.strictEqual(read.map, null);
  assert.strictEqual(read.warnings.length, 2);
  assert.match(read.warnings[0], /component-map\.yaml is not JSON text/);
  assert.match(read.warnings[1], /knowledge-map\.yaml is not JSON text/);

  write(root, "docs/architecture/component-map.yaml", JSON.stringify({ schema: "ospec-component-map/v2", components: [] }));
  write(root, "docs/architecture/knowledge-map.yaml", "{}");
  read = readKnowledgeSources(root);
  assert.strictEqual(read.map, null);
  assert.deepStrictEqual(read.warnings.length, 1);
  assert.match(read.warnings[0], /component-map\.yaml is not a valid component map: /);
});

test("readDecisionRecords reports a missing ADR, its lint errors and the ids it cites", (t) => {
  const root = tempDir(t);
  write(root, "docs/architecture/decisions/0003-eventos.md", "# 0003. Eventos\n\nEnmienda 0002; ver ADR-0001.\n");
  const records = readDecisionRecords(root, ["docs/architecture/decisions/0003-eventos.md", "docs/architecture/decisions/0004-x.md"]);
  assert.deepStrictEqual(records["docs/architecture/decisions/0004-x.md"], { exists: false });
  const read = records["docs/architecture/decisions/0003-eventos.md"];
  assert.strictEqual(read.id, "0003");
  assert.deepStrictEqual(read.cites, ["0003", "0002", "0001"]);
  assert.ok(read.errors.some((error) => /missing required property "status"/.test(error)), read.errors.join("\n"));
});

function adrText(id, status, fitness) {
  return `# ${id}. Decisión\n\n- Status: ${status}\n- Date: 2026-10-11\n\n## Context and drivers\nX.\n\n## Fitness function\n${fitness}\n\n## Review trigger\nY.\n`;
}

test("[REQ-idd-022] readFitnessSources reads ADR checks and v2 scenario fitness from the base, not the working tree", (t) => {
  const root = gitRepo(t);
  write(root, "docs/architecture/decisions/0006-memoria.md", adrText("0006", "accepted", "Nada importa la memoria.\n- Check: `node --test boundary.test.js`"));
  write(root, "docs/architecture/decisions/0003-cli.md", adrText("0003", "accepted", "Se rechaza en revisión."));
  write(root, "docs/architecture/decisions/old/0009-x.md", adrText("0009", "accepted", "- Check: `false`"));
  write(root, "docs/architecture/knowledge-map.yaml", JSON.stringify({
    schema: "ospec-knowledge-map/v2",
    quality_scenarios: [
      { id: "latency", fitness: { description: "p95", checks: ["npm run bench"] } },
      { id: "audit", fitness: { description: "Un auditor lo lee." } },
      { id: "plain" },
    ],
  }));
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();

  // The working tree weakens the check and adds an ADR; the base still rules.
  write(root, "docs/architecture/decisions/0006-memoria.md", adrText("0006", "accepted", "Nada importa la memoria."));
  write(root, "docs/architecture/decisions/0012-nuevo.md", adrText("0012", "accepted", "- Check: `npm test`"));

  const { sources, warnings } = readFitnessSources(root, base);
  assert.deepStrictEqual(warnings, []);
  assert.deepStrictEqual([...sources.adrs], [
    ["0003", { path: "docs/architecture/decisions/0003-cli.md", status: "accepted", checks: [], fitness: "Se rechaza en revisión." }],
    ["0006", { path: "docs/architecture/decisions/0006-memoria.md", status: "accepted", checks: ["node --test boundary.test.js"], fitness: "Nada importa la memoria. - Check: `node --test boundary.test.js`" }],
  ]);
  assert.deepStrictEqual([...sources.scenarios], [
    ["latency", { path: "docs/architecture/knowledge-map.yaml", checks: ["npm run bench"], description: "p95" }],
    ["audit", { path: "docs/architecture/knowledge-map.yaml", checks: [], description: "Un auditor lo lee." }],
  ]);
});

test("[REQ-idd-022] a v1 map has no scenario fitness, and an unreadable base or map is a warning", (t) => {
  const root = gitRepo(t);
  write(root, "docs/architecture/knowledge-map.yaml", JSON.stringify({ schema: "ospec-knowledge-map/v1", quality_scenarios: [{ id: "latency", fitness: { checks: ["x"] } }] }));
  commitAll(root, "v1");
  const v1 = readFitnessSources(root, "HEAD");
  assert.deepStrictEqual([v1.sources.scenarios.size, v1.warnings], [0, []]);

  write(root, "docs/architecture/knowledge-map.yaml", "quality_scenarios:\n  - id: x\n");
  commitAll(root, "yaml");
  assert.match(readFitnessSources(root, "HEAD").warnings[0], /knowledge-map\.yaml at the base is not JSON text/);
  assert.match(readFitnessSources(root, "0000000000000000000000000000000000000000").warnings[0], /cannot be read/);
  assert.match(readFitnessSources(root, null).warnings[0], /no base commit/);
});

// E1.53: the diff the CLI reads never depends on how the repository shows a
// diff: prefixes, -diff or binary attributes and textconv drivers.
test("[E1.53] the diff reads the changed lines whatever the diff configuration of the repository", (t) => {
  const settings = {
    "diff.mnemonicPrefix": (root) => git(root, "config", "diff.mnemonicPrefix", "true"),
    "diff.noprefix": (root) => git(root, "config", "diff.noprefix", "true"),
    "diff.srcPrefix and diff.dstPrefix": (root) => {
      git(root, "config", "diff.srcPrefix", "old/");
      git(root, "config", "diff.dstPrefix", "new/");
    },
    "-diff attribute": (root) => write(root, ".gitattributes", "*.js -diff\n"),
    "binary attribute": (root) => write(root, ".gitattributes", "*.js binary\n"),
    "textconv driver": (root) => {
      write(root, ".gitattributes", "*.js diff=upper\n");
      git(root, "config", "diff.upper.textconv", "tr a-z A-Z <");
    },
  };
  for (const [name, setup] of Object.entries(settings)) {
    const root = gitRepo(t);
    setup(root);
    write(root, "src/app.js", "module.exports = 1;\n");
    commitAll(root, "base");
    write(root, "src/app.js", "module.exports = 2;\n");
    const diff = readGitDiff(root);
    assert.deepStrictEqual(diff.paths, ["src/app.js"], name);
    assert.deepStrictEqual(diff.addedLines["src/app.js"], ["module.exports = 2;"], name);
    assert.deepStrictEqual(diff.removedLines["src/app.js"], ["module.exports = 1;"], name);
  }
});

test("[E1.53] a binary file brings no lines into the diff", (t) => {
  const root = gitRepo(t);
  write(root, "assets/logo.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a, 0x01]));
  commitAll(root, "base");
  write(root, "assets/logo.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a, 0x02]));
  const diff = readGitDiff(root);
  assert.deepStrictEqual(diff.paths, ["assets/logo.png"]);
  assert.deepStrictEqual(diff.addedLines["assets/logo.png"] ?? [], []);
  assert.deepStrictEqual(diff.removedLines["assets/logo.png"] ?? [], []);
});

// A rename counts by both its paths, but only the lines it changes are added or
// removed: moving a file that holds a selector or a write derives nothing by
// content, whether the move is staged, committed or left as a deleted file and
// an untracked copy of it, and whatever diff.renames says.
test("a rename brings only the lines it changes, and a pure one derives no content signal", (t) => {
  const { deriveSignals } = require("./idd-signals.js");
  const moves = [
    ["old/a.md", "new/a.md"],
    ["src/store.js", "lib/store.js"],
    ["src/keep.js", "lib/keep.js"],
  ];
  const repo = (configure) => {
    const root = gitRepo(t);
    configure?.(root);
    write(root, "old/a.md", "# Notas\n\nNo inline `#hex` color literals are permitted.\n");
    write(root, "src/store.js", 'localStorage.setItem("k", 1);\n');
    write(root, "src/keep.js", "a\nb\nc\nd\ne\nf\ng\nh\n");
    commitAll(root, "base");
    fs.mkdirSync(path.join(root, "new"));
    fs.mkdirSync(path.join(root, "lib"));
    return root;
  };
  const moveStaged = (root) => {
    for (const [from, to] of moves) git(root, "mv", from, to);
    write(root, "lib/keep.js", "a\nb\nc\nd\nE\nf\ng\nh\n");
  };
  const signalsOf = (root, diff) =>
    deriveSignals({ intent: { kind: "refactor" }, diff, patterns: readProjectContext(root).patterns }).signals.map((signal) => signal.id);
  const paths = ["lib/keep.js", "lib/store.js", "new/a.md", "old/a.md", "src/keep.js", "src/store.js"];

  const cases = {
    staged: () => {
      const root = repo();
      moveStaged(root);
      return { root, diff: readGitDiff(root) };
    },
    committed: () => {
      const root = repo();
      moveStaged(root);
      commitAll(root, "move");
      return { root, diff: readGitDiff(root, { base: "HEAD~1" }) };
    },
    "diff.renames false": () => {
      const root = repo((r) => git(r, "config", "diff.renames", "false"));
      moveStaged(root);
      return { root, diff: readGitDiff(root) };
    },
  };
  for (const [name, run] of Object.entries(cases)) {
    const { root, diff } = run();
    assert.deepStrictEqual(diff.paths, paths, name);
    assert.deepStrictEqual(diff.addedLines, { "lib/keep.js": ["E"] }, name);
    assert.deepStrictEqual(diff.removedLines, { "src/keep.js": ["e"] }, name);
    assert.deepStrictEqual(Object.keys(diff.sources), ["lib/keep.js"], name);
    assert.deepStrictEqual(signalsOf(root, diff), ["always"], name);
  }

  // Moved without git add: an untracked file with the content of a deleted
  // one is its rename, one file each; an edited one still counts whole.
  const root = repo();
  for (const [from, to] of moves) fs.renameSync(path.join(root, from), path.join(root, to));
  write(root, "lib/keep.js", "a\nb\nc\nd\nE\nf\ng\nh\n");
  let diff = readGitDiff(root);
  assert.deepStrictEqual(diff.paths, paths);
  assert.deepStrictEqual(diff.addedLines, { "lib/keep.js": ["a", "b", "c", "d", "E", "f", "g", "h"] });
  assert.deepStrictEqual(diff.removedLines, { "src/keep.js": ["a", "b", "c", "d", "e", "f", "g", "h"] });
  assert.deepStrictEqual(Object.keys(diff.sources), ["lib/keep.js"]);
  assert.deepStrictEqual(signalsOf(root, diff), ["always"]);

  write(root, "copy/a.md", fs.readFileSync(path.join(root, "new/a.md")));
  diff = readGitDiff(root);
  const copies = ["copy/a.md", "new/a.md"].filter((file) => file in diff.addedLines);
  assert.strictEqual(copies.length, 1, "one deleted file pairs with one untracked file");
  assert.deepStrictEqual(signalsOf(root, diff), ["always", "public-contract"]);
});

// E1.64 idd-config-in-diff: idd/config.yaml is a file of the project; of idd/,
// only what ospec writes stays out of the diff.
test("[E1.64] the diff holds idd/config.yaml, tracked or untracked, and nothing of a change or the archive", (t) => {
  const root = gitRepo(t);
  write(root, "src/app.js", "module.exports = 1;\n");
  write(root, "idd/config.yaml", "impact:\n  defaults: true\n");
  write(root, "idd/archive/2026-01-01-old/state.yaml", "{}\n");
  commitAll(root, "base");

  write(root, "idd/config.yaml", "impact:\n  defaults: false\n");
  write(root, "idd/fix/state.yaml", "{}\n");
  write(root, "idd/fix/change.md", "# fix\n");
  fs.rmSync(path.join(root, "idd/archive/2026-01-01-old/state.yaml"));
  write(root, "idd/archive/2026-01-02-new/state.yaml", "{}\n");
  const diff = readGitDiff(root);
  assert.deepStrictEqual(diff.paths, ["idd/config.yaml"]);
  assert.deepStrictEqual(diff.addedLines, { "idd/config.yaml": ["  defaults: false"] });
  assert.deepStrictEqual(diff.removedLines, { "idd/config.yaml": ["  defaults: true"] });

  const fresh = gitRepo(t);
  write(fresh, "README.md", "x\n");
  commitAll(fresh, "base");
  write(fresh, "idd/config.yaml", "checks:\n  test: npm test\n");
  write(fresh, "idd/fix/state.yaml", "{}\n");
  assert.deepStrictEqual(readGitDiff(fresh).paths, ["idd/config.yaml"], "untracked");
});

// E1.65 counterproof-declared-docs: a document the project declares as a
// contract or an impact path is its product.
test("[E1.65] a document the project declares in impact or in contracts.documents is product for the counterproof", () => {
  const diff = { paths: ["rules/block.md", "test/block.test.mjs"] };
  const context = (impact = {}, contracts = {}) => ({ impact, contracts, patterns: resolvePatterns({ impact }) });
  assert.strictEqual(changesNoProduct(diff), true, "an undeclared document is documentation");
  assert.strictEqual(changesNoProduct(diff, context()), true);
  for (const key of ["public_contract", "persistent_data", "security_boundary"]) {
    assert.strictEqual(changesNoProduct(diff, context({ defaults: false, [key]: ["rules/**"] })), false, key);
  }
  assert.strictEqual(changesNoProduct(diff, context({}, { documents: ["rules/**"] })), false, "a contract document");
  assert.strictEqual(changesNoProduct(diff, context({ public_contract: ["rules/**"] })), true, "the default exclude keeps *.md out of the signals");
  assert.strictEqual(changesNoProduct(diff, context({ defaults: false, public_contract: ["rules/**"], exclude: ["rules/block.md"] })), true, "impact.exclude");
  assert.strictEqual(changesNoProduct({ paths: ["README.md", "test/a.test.js"] }, context({ defaults: false, public_contract: ["rules/**"] })), true, "a document the project does not declare");
  // A default pattern never makes a document product: docs/api/** is a
  // contract document by default.
  assert.strictEqual(changesNoProduct({ paths: ["docs/api/users.md", "test/a.test.js"] }, context()), true);
  assert.strictEqual(changesNoProduct({ paths: ["rules/block.md"] }, context({ defaults: false, public_contract: ["rules/**"] })), false, "no test in the diff, as before");
});

// E1.127 counterproof-ci-paths: CI configuration changes nothing the tests
// run locally, so on the base a counterproof would run the candidate's product.
test("[E1.127] CI configuration is no product for the counterproof, unlike the code of an action or a CI path the project declares", () => {
  const context = (impact = {}, contracts = {}) => ({ impact, contracts, patterns: resolvePatterns({ impact }) });
  const beside = (file) => ({ paths: [file, "README.md", "test/a.test.js"] });
  const ci = [
    ".github/workflows/ci.yml",
    ".github/actions/setup/action.yml",
    ".github/actions/setup/Dockerfile",
    ".github/dependabot.yml",
    ".github/dependabot.yaml",
    ".gitlab-ci.yml",
    ".circleci/config.yml",
    "azure-pipelines.yml",
    "bitbucket-pipelines.yml",
    "Jenkinsfile",
  ];
  for (const file of ci) assert.strictEqual(changesNoProduct(beside(file), context()), true, file);
  // Code under .github/actions/ is product, and so is the rest of .github/
  // and any path outside the CI configuration.
  for (const file of [".github/actions/setup/index.js", ".github/actions/setup/entrypoint.sh", ".github/hooks/hooks.json", ".github/ISSUE_TEMPLATE/bug.yml", ".github/CODEOWNERS", ".gitignore"]) {
    assert.strictEqual(changesNoProduct(beside(file), context()), false, file);
  }
  assert.strictEqual(changesNoProduct(beside(".github/workflows/ci.yml"), context({ defaults: false, security_boundary: [".github/workflows/**"] })), false, "declared in impact");
  assert.strictEqual(changesNoProduct(beside(".github/workflows/ci.yml"), context({}, { documents: [".github/workflows/**"] })), false, "a contract document");
  assert.strictEqual(changesNoProduct({ paths: [".github/workflows/ci.yml"] }, context()), false, "no test in the diff");
});

// E1.48 base-counterproof: the worktree a counterproof runs on.

test("[E1.48] the counterproof takes the tests of the diff and their test data, nothing else", () => {
  const diff = {
    paths: ["marker", "config/app.yaml", "src/pages.js", "test/pages.test.js", "src/pages.spec.ts", "pkg/testdata/golden.txt", "src/__snapshots__/a.snap", "tests/fixtures/package.json", "package.json", "README.md"],
  };
  assert.deepStrictEqual(counterproofPaths(diff), ["test/pages.test.js", "src/pages.spec.ts", "pkg/testdata/golden.txt", "src/__snapshots__/a.snap", "tests/fixtures/package.json"]);
});

test("[E1.48] the mount digest follows the tests put on the base, never the product", (t) => {
  const root = tempDir(t);
  write(root, "src/pages.js", "1");
  write(root, "test/pages.test.js", "a");
  const paths = ["test/pages.test.js", "test/gone.test.js"];
  const first = counterproofMount(root, paths);
  write(root, "src/pages.js", "2");
  assert.strictEqual(counterproofMount(root, paths), first);
  assert.strictEqual(counterproofMount(root, [...paths].reverse()), first, "the order of the paths decides nothing");
  write(root, "test/pages.test.js", "b");
  assert.notStrictEqual(counterproofMount(root, paths), first);
});

test("[E1.48] a counterproof worktree holds the base product, the tests of the working tree and the ignored dependencies", (t) => {
  const repo = gitRepo(t);
  const root = path.join(repo, "app");
  write(repo, ".gitignore", "node_modules/\ndist/\n");
  write(root, "src/pages.js", "floor");
  write(root, "test/pages.test.js", "old test");
  write(root, "test/gone.test.js", "deleted by the change");
  write(root, "vendor/lib.js", "tracked vendor");
  commitAll(repo, "base");
  const base = git(repo, "rev-parse", "HEAD").trim();
  // A hook that would run on checkout runs nowhere.
  write(repo, ".git/hooks/post-checkout", "#!/bin/sh\ntouch \"$(git rev-parse --show-toplevel)/hook-ran\"\n");
  fs.chmodSync(path.join(repo, ".git/hooks/post-checkout"), 0o755);

  write(root, "src/pages.js", "ceil");
  write(root, "test/pages.test.js", "new test");
  write(root, "test/new.test.js", "added");
  fs.rmSync(path.join(root, "test/gone.test.js"));
  write(root, "node_modules/dep/index.js", "installed");
  write(repo, "node_modules/hoisted/index.js", "hoisted");
  write(root, "dist/pages.js", "built candidate");

  const mounted = mountCounterproof(root, { base, paths: ["test/pages.test.js", "test/new.test.js", "test/gone.test.js"] });
  const read = (rel) => fs.readFileSync(path.join(mounted.cwd, rel), "utf8");
  try {
    assert.strictEqual(read("src/pages.js"), "floor", "the product of the base");
    assert.deepStrictEqual([read("test/pages.test.js"), read("test/new.test.js")], ["new test", "added"]);
    assert.ok(!fs.existsSync(path.join(mounted.cwd, "test/gone.test.js")), "a test the diff deletes is absent");
    assert.strictEqual(read("node_modules/dep/index.js"), "installed");
    const copied = fs.lstatSync(path.join(mounted.cwd, "node_modules"));
    assert.ok(copied.isDirectory() && !copied.isSymbolicLink(), "a copy, never a link to the project's (#518)");
    assert.strictEqual(fs.readFileSync(path.join(mounted.cwd, "..", "node_modules/hoisted/index.js"), "utf8"), "hoisted");
    assert.ok(!fs.lstatSync(path.join(mounted.cwd, "vendor")).isSymbolicLink(), "a tracked vendor comes from the base");
    assert.ok(!fs.existsSync(path.join(mounted.cwd, "dist")), "a build output is never linked");
    assert.ok(!fs.existsSync(path.join(mounted.cwd, "..", "hook-ran")), "no hook runs");
    assert.ok(mounted.mask.includes(path.dirname(mounted.cwd)), "the worktree reads the same in the output of every mount");
  } finally {
    mounted.remove();
  }
  assert.ok(!fs.existsSync(mounted.cwd));
  assert.strictEqual(fs.readFileSync(path.join(root, "node_modules/dep/index.js"), "utf8"), "installed", "removing it never follows a link");
  assert.strictEqual(git(repo, "worktree", "list", "--porcelain").match(/^worktree /gm).length, 1, "no worktree entry is left");
  assert.strictEqual(fs.readFileSync(path.join(root, "src/pages.js"), "utf8"), "ceil", "the working tree is untouched");
});

test("[E1.48] counterproof cleanup preserves other prunable worktrees on success and mount failure", (t) => {
  const root = gitRepo(t);
  write(root, "a.js", "base");
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();
  const other = path.join(tempDir(t), "other");
  git(root, "worktree", "add", "--detach", other, base);
  fs.renameSync(other, other + "-offline");
  const list = () => git(root, "worktree", "list", "--porcelain");
  const before = list();
  assert.match(before, /^prunable /m);

  const mounted = mountCounterproof(root, { base, paths: ["a.js"] });
  write(mounted.cwd, "extra", "test output");
  mounted.remove();
  assert.strictEqual(list(), before);
  assert.ok(!fs.existsSync(mounted.cwd));

  // An invalid test path fails after Git registered the temporary worktree.
  assert.throws(() => mountCounterproof(root, { base, paths: ["bad\0path"] }),
    error => error.code === "counterproof-unmounted");
  assert.strictEqual(list(), before);
  assert.throws(() => mountCounterproof(root, { base: "0".repeat(40), paths: [] }),
    error => error.code === "counterproof-unmounted");
  assert.strictEqual(list(), before);
});

test("[E1.48] a counterproof worktree copies the ignored dependencies of Elixir, tox, nox, Dart, CocoaPods and Bower too", (t) => {
  const root = gitRepo(t);
  const dirs = ["deps", ".tox", ".nox", ".dart_tool", "Pods", "bower_components"];
  write(root, ".gitignore", `${dirs.map((dir) => `${dir}/`).join("\n")}\n`);
  write(root, "src/a.js", "1");
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();
  for (const dir of dirs) write(root, `${dir}/installed.txt`, dir);
  const mounted = mountCounterproof(root, { base, paths: [] });
  try {
    for (const dir of dirs) assert.strictEqual(fs.readFileSync(path.join(mounted.cwd, dir, "installed.txt"), "utf8"), dir, dir);
  } finally {
    mounted.remove();
  }
  for (const dir of dirs) assert.ok(fs.existsSync(path.join(root, dir, "installed.txt")), `removing it never follows ${dir}`);
});

// Every entry under `dir` with its content, or the target of a link, never followed.
function dependencySnapshot(dir) {
  const entries = {};
  const walk = (at) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      const full = path.join(at, entry.name);
      const rel = path.relative(dir, full).split(path.sep).join("/");
      if (entry.isSymbolicLink()) entries[rel] = `link ${fs.readlinkSync(full)}`;
      else if (entry.isDirectory()) {
        entries[rel] = "dir";
        walk(full);
      } else entries[rel] = `file ${fs.readFileSync(full, "utf8")}`;
    }
  };
  walk(dir);
  return entries;
}

// A link or junction to a directory, which Windows creates without privileges.
function linkDir(target, link) {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link, "junction");
}

function unlinkDir(link) {
  try {
    fs.unlinkSync(link);
  } catch {
    fs.rmdirSync(link);
  }
}

test("[#518] a counterproof worktree copies the ignored dependencies: a command that reinstalls them leaves the project's as they were", (t) => {
  const repo = gitRepo(t);
  const root = path.join(repo, "app");
  write(repo, ".gitignore", "node_modules/\n.venv/\n");
  write(root, "src/pages.js", "floor");
  write(root, "packages/ui/index.js", "base ui");
  commitAll(repo, "base");
  const base = git(repo, "rev-parse", "HEAD").trim();
  write(root, "packages/ui/index.js", "candidate ui");
  // A pnpm install of the candidate, a hoisted one at the repository root and a virtualenv.
  write(root, "node_modules/.pnpm/dep@2/node_modules/dep/index.js", "candidate");
  write(root, "node_modules/.modules.yaml", "dep@2");
  linkDir(".pnpm/dep@2/node_modules/dep", path.join(root, "node_modules/dep"));
  // A workspace package linked relative (a junction, absolute, on Windows) and absolute.
  linkDir("../packages/ui", path.join(root, "node_modules/ui"));
  linkDir(path.join(root, "packages/ui"), path.join(root, "node_modules/ui-absolute"));
  // A package linked from outside the repository, as npm link leaves it.
  const outside = tempDir(t);
  write(outside, "index.js", "outside");
  linkDir(outside, path.join(root, "node_modules/linked"));
  write(repo, "node_modules/hoisted/index.js", "hoisted");
  write(root, ".venv/lib/site.py", "candidate");
  const places = [path.join(root, "node_modules"), path.join(repo, "node_modules"), path.join(root, ".venv")];
  const before = places.map(dependencySnapshot);

  for (const paths of [["test/pages.test.js"], []]) {
    const mounted = mountCounterproof(root, { base, paths });
    try {
      const deps = path.join(mounted.cwd, "node_modules");
      assert.strictEqual(fs.readFileSync(path.join(deps, "dep/index.js"), "utf8"), "candidate", "the install of the project");
      const read = (rel) => fs.readFileSync(path.join(deps, rel, "index.js"), "utf8");
      assert.deepStrictEqual([read("ui"), read("ui-absolute")], ["base ui", "base ui"], "a workspace package is the base's");
      assert.strictEqual(fs.realpathSync(path.join(deps, "linked")), fs.realpathSync(outside), "a link out of the repository keeps its target");
      // pnpm reinstalls the base: a new version, the link moved, the old one pruned.
      write(mounted.cwd, "node_modules/.pnpm/dep@1/node_modules/dep/index.js", "base");
      unlinkDir(path.join(deps, "dep"));
      linkDir(".pnpm/dep@1/node_modules/dep", path.join(deps, "dep"));
      fs.rmSync(path.join(deps, ".pnpm/dep@2"), { recursive: true, force: true });
      fs.writeFileSync(path.join(deps, ".modules.yaml"), "dep@1");
      fs.writeFileSync(path.join(mounted.cwd, "..", "node_modules/hoisted/index.js"), "base");
      fs.writeFileSync(path.join(mounted.cwd, ".venv/lib/site.py"), "base");
      fs.writeFileSync(path.join(mounted.cwd, ".venv/lib/added.py"), "base");
    } finally {
      mounted.remove();
    }
    assert.deepStrictEqual(places.map(dependencySnapshot), before, `the mount of ${paths.length} paths writes nothing in the project`);
    assert.strictEqual(fs.readFileSync(path.join(outside, "index.js"), "utf8"), "outside", "removing it never follows a link");
  }
});

// A Python 3 interpreter on this host, or null.
function python3() {
  for (const command of ["python3", "python"]) {
    const result = spawnSync(command, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
    if (result.status === 0 && result.stdout.trim() === "3") return command;
  }
  return null;
}

test("[#523] with an editable install in .venv and a src/ layout, a counterproof imports the base product", (t) => {
  const python = python3();
  if (!python) return t.skip("no Python 3 on this host");
  const root = gitRepo(t);
  write(root, ".gitignore", ".venv/\n");
  write(root, "src/demo/__init__.py", "VALUE = 'base'\n");
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();
  write(root, "src/demo/__init__.py", "VALUE = 'candidate'\n");
  execFileSync(python, ["-m", "venv", "--without-pip", path.join(root, ".venv")]);
  const windows = process.platform === "win32";
  const scripts = path.join(root, ".venv", windows ? "Scripts" : "bin");
  const interpreter = path.join(scripts, windows ? "python.exe" : "python");
  const purelib = execFileSync(interpreter, ["-c", "import sysconfig; print(sysconfig.get_paths()['purelib'])"], { encoding: "utf8" }).trim();
  // What pip install -e . leaves with setuptools or hatchling, and a console
  // script with the /bin/sh trampoline pip writes for a long interpreter path.
  const pth = path.join(purelib, "__editable__.demo-0.1.0.pth");
  fs.writeFileSync(pth, `${path.join(root, "src")}\n`);
  const script = path.join(scripts, "demo-value");
  fs.writeFileSync(script, `#!/bin/sh\n'''exec' '${interpreter}' "$0" "$@"\n' '''\nimport demo\nprint(demo.VALUE)\n`, { mode: 0o755 });
  const value = (file, args) => execFileSync(file, args, { cwd: root, encoding: "utf8" }).trim();
  assert.strictEqual(value(interpreter, ["-c", "import demo; print(demo.VALUE)"]), "candidate", "the project imports its working tree");

  const mounted = mountCounterproof(root, { base, paths: [] });
  try {
    const copy = path.join(mounted.cwd, ".venv", windows ? "Scripts" : "bin");
    const run = (file, args) => execFileSync(file, args, { cwd: mounted.cwd, env: mounted.env, encoding: "utf8" }).trim();
    assert.strictEqual(run(path.join(copy, windows ? "python.exe" : "python"), ["-c", "import demo; print(demo.VALUE)"]), "base", "the interpreter of the copy imports the base product");
    if (!windows) assert.strictEqual(run(path.join(copy, "demo-value"), []), "base", "a script of the copy runs the interpreter of the copy");
  } finally {
    mounted.remove();
  }
  assert.strictEqual(fs.readFileSync(pth, "utf8"), `${path.join(root, "src")}\n`, "the project's install is untouched");
});

test("[#523] a counterproof points into the worktree the repository paths of a copied virtualenv and of the inherited environment", (t) => {
  const root = gitRepo(t);
  write(root, ".gitignore", ".venv/\nnode_modules/\n");
  write(root, "src/demo/__init__.py", "");
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();
  // A Python string literal, as setuptools writes the MAPPING of its finder.
  const literal = (file) => `'${file.replace(/\\/g, "\\\\")}'`;
  const site = ".venv/lib/python3.12/site-packages";
  write(root, ".venv/pyvenv.cfg", "home = /usr/bin\n");
  write(root, `${site}/__editable__.demo-0.1.0.pth`, `${path.join(root, "src")}\r\n${root}2${path.sep}src\r\n${path.join(os.tmpdir(), "elsewhere")}\r\n`);
  write(root, `${site}/__editable___demo_0_1_0_finder.py`, `MAPPING: dict[str, str] = {'demo': ${literal(path.join(root, "demo"))}}\n`);
  write(root, `${site}/demo.egg-link`, `${path.join(root, "src")}\n.\n`);
  write(root, `${site}/demo-0.1.0.dist-info/direct_url.json`, `{"url": "file://${root}"}`);
  write(root, `${site}/notes.txt`, root);
  write(root, ".venv/bin/pytest", `#!${path.join(root, ".venv/bin/python")}\nimport sys\n`);
  fs.chmodSync(path.join(root, ".venv/bin/pytest"), 0o755);
  write(root, ".venv/bin/activate", `VIRTUAL_ENV=${root}\n`);
  write(root, "node_modules/tool/bin/cli", `#!${path.join(root, "node_modules/.bin/node")}\n`);
  const env = {
    PATH: [path.join(root, ".venv/bin"), "relative/bin", path.join(os.tmpdir(), "elsewhere")].join(path.delimiter),
    VIRTUAL_ENV: path.join(root, ".venv"),
    PYTHONPATH: path.join(root, "src"),
    OSPEC_OTHER: root,
  };

  const mounted = mountCounterproof(root, { base, paths: [], env });
  try {
    const tree = mounted.cwd;
    const read = (rel) => fs.readFileSync(path.join(tree, rel), "utf8");
    assert.strictEqual(read(`${site}/__editable__.demo-0.1.0.pth`), `${path.join(tree, "src")}\r\n${root}2${path.sep}src\r\n${path.join(os.tmpdir(), "elsewhere")}\r\n`, "only whole repository paths, line endings kept");
    assert.strictEqual(read(`${site}/__editable___demo_0_1_0_finder.py`), `MAPPING: dict[str, str] = {'demo': ${literal(path.join(tree, "demo"))}}\n`);
    assert.strictEqual(read(`${site}/demo.egg-link`), `${path.join(tree, "src")}\n.\n`);
    assert.strictEqual(read(".venv/bin/pytest"), `#!${path.join(tree, ".venv/bin/python")}\nimport sys\n`);
    if (process.platform !== "win32") assert.ok(fs.statSync(path.join(tree, ".venv/bin/pytest")).mode & 0o100, "the script stays executable");
    // Nothing else is rewritten: package data, text files, scripts without a
    // shebang and the bin/ of a package that is not a virtualenv.
    assert.strictEqual(read(`${site}/demo-0.1.0.dist-info/direct_url.json`), `{"url": "file://${root}"}`);
    assert.strictEqual(read(`${site}/notes.txt`), root);
    assert.strictEqual(read(".venv/bin/activate"), `VIRTUAL_ENV=${root}\n`);
    assert.strictEqual(read("node_modules/tool/bin/cli"), `#!${path.join(root, "node_modules/.bin/node")}\n`);
    assert.deepStrictEqual(mounted.env, {
      PATH: [path.join(tree, ".venv/bin"), "relative/bin", path.join(os.tmpdir(), "elsewhere")].join(path.delimiter),
      VIRTUAL_ENV: path.join(tree, ".venv"),
      PYTHONPATH: path.join(tree, "src"),
      OSPEC_OTHER: root,
    });
  } finally {
    mounted.remove();
  }
  assert.strictEqual(fs.readFileSync(path.join(root, site, "__editable__.demo-0.1.0.pth"), "utf8").split("\r\n")[0], path.join(root, "src"), "the project's copy is untouched");
});

test("[E1.48] a counterproof worktree takes a test whose path is longer than 260 characters", (t) => {
  const root = gitRepo(t);
  git(root, "config", "core.longpaths", "true");
  const deep = `test/${["a", "b", "c", "d"].map((letter) => letter.repeat(60)).join("/")}/pages.test.js`;
  write(root, deep, "base");
  commitAll(root, "base");
  const base = git(root, "rev-parse", "HEAD").trim();
  write(root, deep, "candidate");
  const mounted = mountCounterproof(root, { base, paths: [deep] });
  try {
    assert.ok(path.join(mounted.cwd, deep).length > 260);
    assert.strictEqual(fs.readFileSync(path.join(mounted.cwd, deep), "utf8"), "candidate");
  } finally {
    mounted.remove();
  }
  assert.ok(!fs.existsSync(mounted.cwd));
});

test("[E1.48] a base that cannot be mounted is refused with counterproof-unmounted and leaves no worktree", (t) => {
  const root = gitRepo(t);
  write(root, "a.js", "1");
  commitAll(root, "base");
  assert.throws(
    () => mountCounterproof(root, { base: "0".repeat(40), paths: [] }),
    (error) => error instanceof IddWorkspaceError && error.code === "counterproof-unmounted" && /cannot be mounted/.test(error.message),
  );
  assert.throws(() => mountCounterproof(root, { base: "--orphan", paths: [] }), (error) => error.code === "counterproof-unmounted");
  assert.strictEqual(git(root, "worktree", "list", "--porcelain").match(/^worktree /gm).length, 1);
});

test("hash-object --stdin-paths distingue un traslado sin preparar de un archivo nuevo", t => {
  const root = gitRepo(t);
  write(root, "old.js", "const value = 42;\n");
  commitAll(root, "base");
  fs.renameSync(path.join(root, "old.js"), path.join(root, "nuevo nombre.js"));
  write(root, "added.js", "const other = 1;\n");
  const diff = readGitDiff(root);
  assert.deepStrictEqual(diff.addedLines, { "added.js": ["const other = 1;"] });
  assert.deepStrictEqual(diff.removedLines, {});
});
