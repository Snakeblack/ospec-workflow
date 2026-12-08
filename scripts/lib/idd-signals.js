"use strict";

// Impact signal derivation for IDD changes (openspec/specs/idd/spec.md,
// REQ-idd-006, REQ-idd-008, REQ-idd-012). Signals come first from the declared
// intent and planned paths (source: declaration) and then from the real diff
// (source: diff); each carries the reason it fired. The path-driven signals are
// the K1 hard floors of PP1/PP2 under their IDD names, so the K1 floor is
// reported alongside. Pure: idd-workspace.js reads the diff and the config.

const crypto = require("node:crypto");
const { classifyChange } = require("./change-classification.js");
const { SIGNALS, isIntentAmbiguous } = require("./idd-contract.js");
const { classifyContractPaths } = require("./idd-contracts.js");
const { IMPACT_SIGNALS, isBuildScript, isExcluded, matchImpact, normalizePath } = require("./idd-impact.js");
const { IRREVERSIBLE_PREFIX, IddRecordError, recordGate, recordPlan, recordReferences, recordSignal } = require("./idd-record.js");
const { derivedReferences, resolveReferences } = require("./idd-knowledge.js");
const { codeLines, sinkOf } = require("./idd-sinks.js");

// K1 hard-floor evidence key → IDD signal. mechanical_no_behavior has no
// signal: a mechanical change only lowers the floor.
const FLOOR_SIGNALS = Object.freeze({
  data_migration: "persistent-data",
  auth_security: "security-boundary",
  public_api: "public-contract",
  localized_reproducible_bug: "bug-fix",
});

const IMPACT_LABELS = Object.freeze({
  "public-contract": "public contract",
  "persistent-data": "persistent data",
  "security-boundary": "security boundary",
});

const IRREVERSIBLE_OPERATIONS = Object.freeze([
  "drop-table",
  "drop-column",
  "drop-schema",
  "drop-database",
  "truncate-table",
  "delete-data",
  "rewrite-history",
]);

// Read only from added lines of persistent-data files; first match wins on
// each line.
const DESTRUCTIVE_STATEMENTS = Object.freeze([
  { label: "DROP TABLE", pattern: /\bDROP\s+TABLE\b|\bdrop_?table/i },
  { label: "DROP SCHEMA", pattern: /\bDROP\s+SCHEMA\b/i },
  { label: "DROP DATABASE", pattern: /\bDROP\s+DATABASE\b/i },
  { label: "TRUNCATE", pattern: /\bTRUNCATE\s+(TABLE\s+)?\w/i },
  {
    label: "DROP COLUMN",
    pattern:
      /\bALTER\s+TABLE\b.*\bDROP\s+(?!CONSTRAINT\b|INDEX\b|DEFAULT\b|NOT\s+NULL\b|PRIMARY\b|FOREIGN\b|CHECK\b)|\bdrop_?column\b|\bremove_?column\b/i,
  },
  // Only a complete statement on one line: a WHERE may follow on the next one.
  { label: "DELETE without WHERE", pattern: /^\s*DELETE\s+FROM\s+(?:(?!\bWHERE\b).)*;\s*$/i },
]);

const COMMENT_LINE = /^\s*(--|#|\/\/)/;
// Source code of the common languages, scripts (E1.53) and server templates
// (E1.102) included.
const PRODUCT_EXT =
  /\.(js|jsx|mjs|cjs|ts|tsx|py|go|java|kt|kts|cs|rb|php|rs|html|htm|css|vue|svelte|astro|cshtml|razor|erb|ejs|hbs|handlebars|jinja|jinja2|j2|twig|c|h|cc|cpp|cxx|hh|hpp|hxx|m|mm|swift|scala|groovy|dart|lua|ex|exs|erl|hrl|clj|cljs|hs|ml|fs|fsx|vb|pl|pm|r|zig|sh|bash|zsh|ps1|psm1|bat|cmd)$/i;
// Code that only counts in a test (#488): a SQL test (pgTAP, pg_prove, dbt) is
// a test, while a migration or a schema file stays outside product code.
const TEST_CODE_EXT = /\.sql$/i;
const MANIFESTS = new Set([
  "package.json",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "go.mod",
  "go.sum",
  "pyproject.toml",
  "requirements.txt",
  "pipfile",
  "setup.py",
  "setup.cfg",
  "cargo.toml",
  "cargo.lock",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "composer.json",
  "composer.lock",
  "gemfile",
  "gemfile.lock",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "bun.lockb",
  "poetry.lock",
  "pipfile.lock",
  "uv.lock",
]);
// A call or an access, never a mere mention: a label, an import or this table.
const PERSISTENCE_PATTERNS = Object.freeze([
  { label: "localStorage", pattern: /\blocalStorage\s*[.[]/ },
  { label: "indexedDB", pattern: /\bindexedDB\s*\./i },
  { label: "writeFile", pattern: /\b(?:writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream)\s*\(/ },
  { label: "os.WriteFile", pattern: /\bos\.WriteFile\s*\(/ },
  { label: "ioutil.WriteFile", pattern: /\bioutil\.WriteFile\s*\(/ },
  { label: "File.WriteAllText", pattern: /\bFile\.(?:WriteAllText|AppendAllText)\s*\(/ },
  { label: "Deno.writeFile", pattern: /\bDeno\.write(?:Text)?File\s*\(/ },
]);
const CONTRACT_PATTERNS = Object.freeze([
  { label: "selector", pattern: /\b(?:getElementById|querySelector(?:All)?)\b|data-testid|`#[A-Za-z][\w-]*`/ },
  { label: "API", pattern: /\b(?:GET|POST|PUT|PATCH|DELETE)\s+\// },
]);
const NO_RED_TEST_KINDS = Object.freeze(["docs", "refactor"]);
const ALWAYS_REASON = "every change with a resolved intent";
const SIGNAL_ORDER = SIGNALS.map((signal) => signal.id);
// Between a changed path and the fingerprint of its changes, in a path hit (#496).
const PATH_HIT = " changes: sha256:";

function sortedPaths(paths) {
  return [...new Set((paths || []).map(normalizePath))].sort();
}

// For each impact signal, the sorted paths that hit it and the first pattern.
// A published path is reported as published, not as a pattern.
function impactHits(paths, patterns) {
  const hits = new Map();
  for (const file of sortedPaths(paths)) {
    for (const { signal, pattern } of matchImpact(file, patterns)) {
      if (!hits.has(signal)) hits.set(signal, { pattern, paths: [] });
      hits.get(signal).paths.push(file);
    }
  }
  return hits;
}

function baseName(file) {
  return file.split("/").pop().toLowerCase();
}

// The top-level docs/ is documentation; under a nested docs/ only what is not
// code is (E1.53: src/docs/handler.py is product code).
function isDocumentation(file) {
  if (/^docs(?:\/|$)/.test(file) || /\.(md|mdx|rst|adoc)$/i.test(file)) return true;
  return /^.+\/docs\//.test(file) && !PRODUCT_EXT.test(file);
}

// Besides the JS, Python, Java and .NET names, the _test and _spec suffixes of
// any code (Go, pytest, rspec, ExUnit), a tests module (Django's tests.py,
// Rust's tests.rs) and rspec's spec directory hold tests (E1.48), as do SQL
// files with those suffixes (#488). The Java and
// .NET names keep their case, so Latest.java and Contests.cs stay product, and
// a spec directory below the root holds tests only for Ruby, so
// src/spec/openapi.js stays product too.
function isTestPath(file) {
  return (
    /\.(?:test|spec)\.(?:js|jsx|mjs|cjs|ts|tsx)$/i.test(file) ||
    (/(?:_(?:test|spec)|(?:^|\/)tests)\.[^./]+$/i.test(file) && (PRODUCT_EXT.test(file) || TEST_CODE_EXT.test(file))) ||
    /(?:^|\/)test_[^/]*\.py$/i.test(file) ||
    /Tests?\.java$/.test(file) ||
    /Tests\.cs$/.test(file) ||
    /(?:^|\/)(?:test|tests|__tests__)(?:\/|$)/i.test(file) ||
    /^spec(?:\/|$)/i.test(file) ||
    /(?:^|\/)spec\/.*\.rb$/i.test(file)
  );
}

function classifyPath(file) {
  const name = baseName(file);
  if (isDocumentation(file)) return "docs";
  if (MANIFESTS.has(name) || /\.(?:csproj|fsproj|vbproj|sln)$/i.test(name)) return "manifest";
  if (isTestPath(file)) return "test";
  if (PRODUCT_EXT.test(file)) return "product";
  return "other";
}

function codePortion(line) {
  if (COMMENT_LINE.test(line) || /^\s*\/\*/.test(line) || /^\s*<!--/.test(line)) return "";
  return line.replace(/<!--.*?-->/g, "").replace(/\/\*.*?\*\//g, "").replace(/\/\/.*$/, "");
}

function firstContentHit(lines, patterns) {
  for (const line of lines || []) {
    const code = codePortion(line);
    if (!code.trim()) continue;
    const hit = patterns.find((entry) => entry.pattern.test(code));
    if (hit) return hit.label;
  }
  return null;
}

// Each line of `file` outside a comment that one of `patterns` matches, as
// {file, reason, key}: the key "<reason>: <line>" ties a user's answer to the
// lines it saw (#416).
function lineHits(file, lines, patterns, reasonOf) {
  const hits = [];
  for (const line of lines || []) {
    const code = codePortion(line);
    if (!code.trim()) continue;
    const hit = patterns.find((entry) => entry.pattern.test(code));
    if (hit) hits.push({ file, reason: reasonOf(hit.label), key: `${reasonOf(hit.label)}: ${line.trim()}` });
  }
  return hits;
}

// Persistent data by content (OSP-036): only product code outside
// impact.exclude and the build scripts (#416) counts. A changed product file
// derives it when its added lines write, when it already writes, or when a
// product module it imports by relative path writes (diff.sources, read by
// idd-workspace.js). Every hit, strongest evidence first, as
// "<reason>: <line>", so a user's answer covers only the writes it saw (#416).
function persistentHits(diff, patterns) {
  const addedLines = diff.addedLines || {};
  const sources = diff.sources || {};
  const counts = (file) => classifyPath(file) === "product" && !isExcluded(file, patterns) && !isBuildScript(file, patterns);
  const files = sortedPaths([...Object.keys(addedLines), ...Object.keys(sources)]).filter(counts);
  const hits = [];
  for (const file of files) hits.push(...lineHits(file, addedLines[file], PERSISTENCE_PATTERNS, (label) => `${file} adds ${label}`));
  for (const file of files) hits.push(...lineHits(file, sources[file]?.lines, PERSISTENCE_PATTERNS, (label) => `${file} uses ${label}`));
  for (const file of files) {
    const imports = sources[file]?.imports || {};
    for (const target of sortedPaths(Object.keys(imports)).filter(counts)) {
      hits.push(...lineHits(target, imports[target], PERSISTENCE_PATTERNS, (label) => `${file} imports ${target}, which uses ${label}`));
    }
  }
  return hits;
}

// Whether one answered entry saw every hit, each as many times as it occurs.
function coveredByOne(answered, hits) {
  return answered.some((entry) => {
    const left = new Map();
    for (const key of entry.hits) left.set(key, (left.get(key) || 0) + 1);
    return hits.every(({ key }) => {
      const remaining = left.get(key) || 0;
      left.set(key, remaining - 1);
      return remaining > 0;
    });
  });
}

// The hits a user's answer retracted (#416) stay out while the diff holds no
// other: a new write, a changed one or a path it did not cover brings the
// signal back.
function userRetracted(retracted, id, hits) {
  return coveredByOne((retracted || []).filter((entry) => entry.id === id && entry.answer && Array.isArray(entry.hits)), hits);
}

// The gate whose answer keeps a refactor that removes documentation lines
// that only read like a contract (B9); ospec check opens it.
const CONTRACT_REMOVAL_GATE = "contract-removal";

function removalAnswers(gates) {
  return (gates || []).filter((gate) => gate.id === CONTRACT_REMOVAL_GATE && gate.status === "resolved" && Array.isArray(gate.hits));
}

// Public contract by content: every added line of documentation that states a
// selector or an HTTP method plus a path, as "<file> adds <label>: <line>", so
// a user's answer covers only the lines it saw (E1.58), as for writes (#416).
function contractHits(addedLines) {
  const docs = sortedPaths(Object.keys(addedLines || {})).filter(isDocumentation);
  return docs.flatMap((file) => lineHits(file, addedLines[file], CONTRACT_PATTERNS, (label) => `${file} adds ${label}`));
}

// Security boundary by content (E1.50): every line added to product code
// outside impact.exclude, build scripts included, that holds a sink of
// idd-sinks.js for the language of its file, as "<file> adds <sink>: <line>",
// so a user's answer covers only the sinks it saw (#416). A line only a
// comment, a test, documentation, the lines of a Rust inline test and what the
// file already held do not count.
function securityHits(diff, patterns) {
  const addedLines = diff.addedLines || {};
  const counts = (file) => classifyPath(file) === "product" && !isExcluded(file, patterns);
  const hits = [];
  for (const file of sortedPaths(Object.keys(addedLines)).filter(counts)) {
    const sources = /\.rs$/i.test(file) ? diff.sources?.[file]?.lines : null;
    const regions = sources ? rustTestRegions(sources) : null;
    const lines = addedLines[file] || [];
    for (const [index, line] of lines.entries()) {
      if (regions && regions.tests.has(line) && !regions.product.has(line)) continue;
      const label = sinkOf(file, line, lineBelow(diff, file, index));
      if (label) hits.push({ file, reason: `${file} adds ${label}`, key: `${file} adds ${label}: ${line.trim()}` });
    }
  }
  return hits;
}

// The line below an added line in its file, changed or not, where a value
// split by the formatter goes on. Without the file it reads the added line
// right below, if any; without line numbers (an untracked file adds all of
// its lines), the next added line.
function lineBelow(diff, file, index) {
  const lines = diff.addedLines[file];
  const numbers = diff.addedLineNumbers?.[file];
  if (!numbers) return lines[index + 1];
  const fileLines = diff.sources?.[file]?.lines;
  if (fileLines?.[numbers[index] - 1] === lines[index]) return fileLines[numbers[index]];
  return numbers[index + 1] === numbers[index] + 1 ? lines[index + 1] : undefined;
}

// The content hits of a signal the user's answer may retract (#416, E1.58,
// E1.50); none for any other signal.
function contentHits(signalId, diff, patterns) {
  if (signalId === "persistent-data") return persistentHits(diff, patterns);
  if (signalId === "public-contract") return contractHits(diff.addedLines);
  if (signalId === "security-boundary") return securityHits(diff, patterns);
  return [];
}

// Public contract by path (#496): every changed path a public-contract pattern
// matches, published ones included, as "<file> changes: sha256:<hex>", the
// SHA-256 of the lines the diff adds to and removes from it, so a user's
// answer covers only the changes it saw, as for contract lines (E1.58):
// another change to that path or a new path brings the signal back. `lines`
// says whether the diff holds any line of the path: a binary or renamed one
// has none, so nothing ties an answer to it.
function contractPathHits(diff, patterns) {
  const paths = impactHits(diff.paths, patterns).get("public-contract")?.paths || [];
  return paths.map((file) => {
    const changes = [diff.addedLines?.[file] || [], diff.removedLines?.[file] || []];
    const fingerprint = crypto.createHash("sha256").update(JSON.stringify(changes)).digest("hex");
    return { file, reason: `${file} changes`, key: `${file}${PATH_HIT}${fingerprint}`, lines: changes.some((lines) => lines.length > 0) };
  });
}

// Whether a user's answer covered a change to `file` (#496): planning that
// path again says nothing the answer did not see.
function answeredPath(retracted, file) {
  const answered = (retracted || []).filter((entry) => entry.id === "public-contract" && entry.answer && Array.isArray(entry.hits));
  return answered.some((entry) => entry.hits.some((key) => key.startsWith(`${file}${PATH_HIT}`)));
}

// The hits a user's answer covers when it retracts a signal: its content hits
// and, for public-contract, its changed paths (#496).
function answerHits(signalId, diff, patterns) {
  const hits = contentHits(signalId, diff, patterns);
  return signalId === "public-contract" ? [...contractPathHits(diff, patterns), ...hits] : hits;
}

// The lines of a Rust file inside and outside its inline test modules: from
// #[cfg(test)] before `mod <name> {` to the brace that closes it at the
// module's indentation, as rustfmt lays it out (E1.48).
function rustTestRegions(lines) {
  const tests = new Set();
  const product = new Set();
  for (let index = 0; index < lines.length; index++) {
    const attribute = /^\s*#\[cfg\(test\)\]\s*$/.test(lines[index]);
    let next = index + 1;
    while (attribute && next < lines.length && lines[next].trim() === "") next++;
    const header = attribute && /^(\s*)(?:pub(?:\([^)]*\))?\s+)?mod\s+\w+\s*\{\s*$/.exec(lines[next] || "");
    if (!header) {
      product.add(lines[index]);
      continue;
    }
    const close = lines.findIndex((line, at) => at > next && line === `${header[1]}}`);
    const end = close === -1 ? lines.length : close + 1;
    for (const line of lines.slice(index, end)) tests.add(line);
    index = end - 1;
  }
  return { tests, product };
}

// A Rust product file whose added code includes a line found only inside its
// inline test modules (E1.48). A line found outside them as well is product.
function isInlineTest(diff, file) {
  const lines = /\.rs$/i.test(file) && classifyPath(file) === "product" ? diff.sources?.[file]?.lines : null;
  if (!lines) return false;
  const { tests, product } = rustTestRegions(lines);
  return (diff.addedLines?.[file] || []).some((line) => codePortion(line).trim() !== "" && tests.has(line) && !product.has(line));
}

/** The Rust files of the diff with code added to their inline tests (E1.48). */
function inlineTests(diff) {
  return (diff.paths || []).filter((file) => isInlineTest(diff, file));
}

// The tests the diff adds code to (B3): a line that is neither blank nor only
// a comment, in a test with a code extension (E1.53) or a SQL one (#488), or in
// a Rust inline test (E1.48). A deleted or emptied test, a fixture or a golden
// file is not one, so it neither stands for a test nor satisfies boundary-tests.
function addedTests(diff) {
  return (diff.paths || []).filter(
    (file) =>
      (classifyPath(file) === "test" &&
        (PRODUCT_EXT.test(file) || TEST_CODE_EXT.test(file)) &&
        (diff.addedLines?.[file] || []).some((line) => codePortion(line).trim() !== "")) ||
      isInlineTest(diff, file),
  );
}

// Whether the diff changes the code of a product file, not only its comments
// and blank lines: without the file's lines at the base and now, it does.
function changesCode(diff, file) {
  const source = diff.sources?.[file];
  if (!source?.base) return true;
  const [before, after] = [source.base, source.lines].map((lines) => codeLines(file, lines));
  return before.length !== after.length || before.some((line, index) => line !== after[index]);
}

// The product files whose code the diff changes.
function changedProduct(diff) {
  return (diff.paths || []).filter((file) => classifyPath(file) === "product" && changesCode(diff, file));
}

function untestedProduct(intent, diff) {
  if (!["feature", "bug"].includes(intent.kind)) return null;
  const product = changedProduct(diff);
  if (product.length === 0 || addedTests(diff).length > 0) return null;
  const more = product.length > 1 ? ` and ${product.length - 1} more` : "";
  return `product code without a test: touches ${product[0]}${more}`;
}

// The removed lines a refactor may not hold (B9), unless the same text comes
// back in a contract document or in documentation (a moved line): the first
// non-blank one of a contract document, `document`, which states the contract
// itself, and every documentation line that states a contract as
// public-contract reads it, `hits`, each as "<file> removes <label>: <line>",
// so a user's answer covers only the lines it saw, as for added ones (E1.58).
function removedContractHits(diff, contractPatterns) {
  const removed = diff.removedLines || {};
  const documents = new Set(classifyContractPaths(diff.paths, contractPatterns).documents);
  const watched = (file) => documents.has(file) || isDocumentation(file);
  const kept = new Set(
    Object.entries(diff.addedLines || {})
      .filter(([file]) => watched(file))
      .flatMap(([, lines]) => lines.map((line) => line.trim())),
  );
  let document = null;
  const hits = [];
  for (const file of sortedPaths(Object.keys(removed))) {
    if (!watched(file)) continue;
    const lines = removed[file].filter((line) => line.trim() !== "" && !kept.has(line.trim()));
    if (documents.has(file)) {
      if (!document && lines.length > 0) document = { file, line: lines[0].trim() };
      continue;
    }
    for (const line of lines) {
      const code = codePortion(line);
      const hit = code.trim() && CONTRACT_PATTERNS.find((entry) => entry.pattern.test(code));
      if (hit) hits.push({ file, line: line.trim(), reason: `${file} removes ${hit.label}`, key: `${file} removes ${hit.label}: ${line.trim()}` });
    }
  }
  return { document, hits };
}

function removedLineReason({ file, line }) {
  return `kind refactor, but the diff removes a line of a contract: ${file}: ${JSON.stringify(line.slice(0, 80))}`;
}

/**
 * Why the diff contradicts the declared kind (B9), with the kinds that may
 * replace it, or null: a docs change changes the code of a product file, a
 * refactor removes a line of a contract. The kind may only rise.
 * Documentation lines that only read like a contract stop counting once a
 * resolved contract-removal entry of `gates` saw every one of them; until then
 * the mismatch is `answerable`, with the `hits` the user's answer would cover.
 */
function kindMismatch(intent, diff, contractPatterns, gates = []) {
  if (intent?.kind === "docs") {
    const product = changedProduct(diff);
    if (product.length === 0) return null;
    const more = product.length > 1 ? ` and ${product.length - 1} more` : "";
    return { reason: `kind docs, but the diff changes product code: ${product[0]}${more}`, kinds: ["refactor", "bug", "feature"] };
  }
  if (intent?.kind === "refactor") {
    const { document, hits } = removedContractHits(diff, contractPatterns);
    if (document) return { reason: removedLineReason(document), kinds: ["bug", "feature"] };
    const answered = removalAnswers(gates);
    if (hits.length === 0 || coveredByOne(answered, hits)) return null;
    const seen = new Set(answered.flatMap((gate) => gate.hits));
    const first = hits.find((hit) => !seen.has(hit.key)) ?? hits[0];
    return { reason: removedLineReason(first), kinds: ["bug", "feature"], answerable: true, first, hits: hits.map((hit) => hit.key) };
  }
  return null;
}

/**
 * The path cites of a feature outside the documentation whose file is neither
 * in the plan nor in the diff (B6): a cite settles a behavior of the code the
 * change works on.
 */
function citesOutsidePlan(state, diff) {
  const known = new Set([...(state.plan?.paths || []), ...(diff.paths || [])]);
  return (state.facts?.coverage || [])
    .filter(({ cite }) => cite?.kind === "path" && classifyPath(cite.path) !== "docs" && !known.has(cite.path))
    .map(({ category, cite }) => ({ category, path: cite.path, line: cite.line }));
}

/**
 * What `ospec check` and `ospec close` refuse before anything else (E1.44):
 * a kind the diff contradicts, then a cite outside the plan. Each refusal
 * carries the command that raises the ceremony. A refactor that only removes
 * documentation lines that read like a contract is returned as `removal`
 * when `openRemoval` lets the caller open contract-removal for the user's
 * answer, as ospec check does; otherwise it is refused, naming that check.
 */
function requireDeclaredCeremony(state, { diff, contractPatterns, openRemoval = false }) {
  const mismatch = kindMismatch(state.intent, diff, contractPatterns, state.gates);
  const removal = mismatch?.answerable && openRemoval ? mismatch : null;
  if (mismatch && !removal) {
    const error = new IddRecordError("kind-mismatch", mismatch.reason);
    error.how =
      `ospec record intent --change ${state.change} --kind <${mismatch.kinds.join("|")}> --summary "<what>" --acceptance "<observable result>" ` +
      'with its open facts (--open-fact "<question>", or --no-open-facts --basis "<why>"; a feature covers the seven categories): the kind may only rise';
    if (mismatch.answerable) {
      error.how += `. If the removed lines only read like a contract, ospec check --change ${state.change} opens contract-removal for the user's answer instead`;
    }
    // Commits another change landed behind the opening of this one count in
    // its diff until the user moves its base past them (REQ-idd-014).
    if (typeof state.base === "string") {
      error.how += `. If that part of the diff is another change's, landed behind the opening of this one, ask the user to move the base instead: ospec record base --change ${state.change} --to <rev> --reason "<why>"`;
    }
    throw error;
  }
  const outside = citesOutsidePlan(state, diff);
  if (outside.length > 0) {
    const cites = outside.map((cite) => `${cite.category}=${cite.path}:${cite.line}`).join(", ");
    const error = new IddRecordError("cite-outside-plan", `${cites} cites a file that is neither in the plan nor in the diff`);
    error.how = `ospec signals --change ${state.change} ${[...new Set(outside.map((cite) => `--path ${cite.path}`))].join(" ")}, when the change works on it`;
    throw error;
  }
  return { removal };
}

function impactReason(signal, { pattern, paths }, patterns) {
  const more = paths.length > 1 ? ` and ${paths.length - 1} more` : "";
  const why = (patterns.published || []).includes(pattern) ? "published by package.json" : `matches ${pattern}`;
  return `${IMPACT_LABELS[signal]}: touches ${paths[0]}${more} (${why})`;
}

// Every destructive statement the diff adds to a persistent-data file, once
// per statement and file: each one is an operation the user approves apart.
function destructiveStatements(diff, patterns) {
  const addedLines = diff.addedLines || {};
  const reasons = [];
  for (const file of sortedPaths(diff.paths)) {
    if (!matchImpact(file, patterns).some((hit) => hit.signal === "persistent-data")) continue;
    const lines = (addedLines[file] || []).filter((line) => !COMMENT_LINE.test(line));
    const found = new Set(lines.map((line) => DESTRUCTIVE_STATEMENTS.find(({ pattern }) => pattern.test(line))?.label));
    for (const { label } of DESTRUCTIVE_STATEMENTS) {
      if (found.has(label)) reasons.push(`${IRREVERSIBLE_PREFIX}${label} in ${file}`);
    }
  }
  return reasons;
}

// The ADRs and quality scenarios the declaration names (E3.1).
function declaredReferences(declaration) {
  const refs = [];
  for (const [kind, ids] of [
    ["adr", declaration.adrs],
    ["scenario", declaration.scenarios],
  ]) {
    for (const id of [...new Set(ids || [])].sort()) refs.push({ kind, id });
  }
  return refs;
}

// The current ADRs and quality scenarios of the components the paths touch
// (E3.2, REQ-idd-021), with the components that give them.
function mappedReferences(paths, knowledge) {
  if (!knowledge?.map || !(paths || []).length) return { refs: [], components: [] };
  const { references } = resolveReferences({ map: knowledge.map, paths, sources: knowledge.sources });
  const refs = derivedReferences(references);
  const derived = references.filter((ref) => refs.some((known) => known.kind === ref.kind && known.id === ref.id));
  return { refs, components: [...new Set(derived.flatMap((ref) => ref.components))].sort() };
}

function referencesReason(refs, prefix = "declared") {
  const named = (kind, label) => {
    const ids = refs.filter((ref) => ref.kind === kind).map((ref) => ref.id);
    return ids.length ? [`${label} ${ids.join(", ")}`] : [];
  };
  return `${prefix} ${[...named("adr", "ADR"), ...named("scenario", "quality scenario")].join(" and ")}`;
}

function byReference(left, right) {
  if (left.kind !== right.kind) return left.kind === "adr" ? -1 : 1;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function floorOf(intent, signalIds) {
  const impact = {};
  for (const [key, signal] of Object.entries(FLOOR_SIGNALS)) {
    if (signalIds.has(signal)) impact[key] = true;
  }
  if (intent.kind === "docs") impact.docs_only = true;
  return classifyChange({ impact }).risk;
}

/**
 * @param {{
 *   intent: {kind: string} | null,   null while the intent is ambiguous
 *   strictTdd?: boolean,
 *   declaration?: {paths?: string[], workUnits?: number, nonObviousDecision?: boolean, operations?: string[],
 *                  adrs?: string[], scenarios?: string[], security?: boolean},   security: --security (E1.50)
 *   diff?: {paths?: string[], addedLines?: Record<string, string[]>,
 *          sources?: Record<string, {lines: string[], imports: Record<string, string[]>, base?: string[]}>},
 *   patterns: object,                resolvePatterns() of idd-impact.js
 *   knowledge?: {map: object|null, sources: object},   readKnowledgeSources() of idd-workspace.js
 *   retracted?: object[],            the state's retracted signals
 * }} input
 */
function deriveSignals({ intent, strictTdd = false, declaration = {}, diff = {}, patterns, knowledge = null, retracted = [] }) {
  if (!intent) return { signals: [], gates: [], references: [], floor: null, floor_source: null };

  const found = new Map();
  const add = (id, reason, source) => {
    if (!found.has(id)) found.set(id, { id, reason, source });
  };

  add("always", ALWAYS_REASON, "declaration");
  // A red test describes new behavior: documentation has none to drive, and a
  // refactor keeps behavior under the tests that already pass.
  if (strictTdd && !NO_RED_TEST_KINDS.includes(intent.kind)) add("strict-tdd", "the project declares strict_tdd", "declaration");
  if (intent.kind === "bug") add("bug-fix", "the intent is a bug fix", "declaration");
  const untested = untestedProduct(intent, diff);
  if (untested) add("untested-product", untested, "diff");
  const persistent = persistentHits(diff, patterns);
  if (persistent.length > 0 && !userRetracted(retracted, "persistent-data", persistent)) {
    add("persistent-data", `persistent data: ${persistent[0].reason}`, "diff");
  }
  const contract = contractHits(diff.addedLines);
  if (contract.length > 0 && !userRetracted(retracted, "public-contract", contract)) {
    add("public-contract", `public contract: ${contract[0].reason}`, "diff");
  }
  if ((declaration.workUnits || 0) > 1) {
    add("multi-unit-or-decision", `declared ${declaration.workUnits} work units`, "declaration");
  } else if (declaration.nonObviousDecision) {
    add("multi-unit-or-decision", "declared a non-obvious decision", "declaration");
  }
  if (declaration.security) add("security-boundary", "declared a security boundary", "declaration");
  for (const [source, paths] of [
    ["declaration", declaration.paths],
    ["diff", diff.paths],
  ]) {
    const hits = impactHits(paths, patterns);
    for (const signal of IMPACT_SIGNALS) {
      if (!hits.has(signal)) continue;
      // The path changes a user's answer covered stay out, in the diff and in the plan (#496).
      if (signal === "public-contract") {
        const covered = source === "diff" ? userRetracted(retracted, signal, contractPathHits(diff, patterns)) : hits.get(signal).paths.every((file) => answeredPath(retracted, file));
        if (covered) continue;
      }
      add(signal, impactReason(signal, hits.get(signal), patterns), source);
    }
  }
  // After the paths, so a planned or matching path names the signal (E1.50).
  const security = securityHits(diff, patterns);
  if (security.length > 0 && !userRetracted(retracted, "security-boundary", security)) {
    add("security-boundary", `security boundary: ${security[0].reason}`, "diff");
  }
  // Declared references come first; then those of the components the plan
  // and the diff touch (E3.2).
  const declared = declaredReferences(declaration);
  if (declared.length > 0) add("adr-or-quality-attribute", referencesReason(declared), "declaration");
  const references = [...declared];
  for (const [source, paths] of [
    ["declaration", declaration.paths],
    ["diff", diff.paths],
  ]) {
    const mapped = mappedReferences(paths, knowledge);
    if (mapped.refs.length === 0) continue;
    const label = mapped.components.length > 1 ? "components" : "component";
    add("adr-or-quality-attribute", referencesReason(mapped.refs, `${label} ${mapped.components.join(", ")}:`), source);
    for (const ref of mapped.refs) {
      if (!references.some((known) => known.kind === ref.kind && known.id === ref.id)) references.push(ref);
    }
  }
  references.sort(byReference);

  // One gate reason per irreversible operation: recording joins the new ones
  // in a single entry (REQ-idd-008).
  const operations = IRREVERSIBLE_OPERATIONS.filter((op) => (declaration.operations || []).includes(op));
  const gates = [...operations.map((op) => `${IRREVERSIBLE_PREFIX}declared ${op}`), ...destructiveStatements(diff, patterns)]
    .map((reason) => ({ id: "irreversible-operation", reason }));

  const signals = [...found.values()].sort((a, b) => SIGNAL_ORDER.indexOf(a.id) - SIGNAL_ORDER.indexOf(b.id));
  const risk = floorOf(intent, new Set(found.keys()));
  return { signals, gates, references, floor: risk.floor, floor_source: risk.floor_source };
}

// Records what a derivation adds to the stored state, plus the declared plan
// when there is one (E1.11) and the architecture references, declared (E3.1)
// or derived from the touched components (E3.2).
// Signals and gates already recorded stay as they are, and a signal the
// derivation misses is never dropped (REQ-idd-006).
function applyDerivation(state, derivation, { plan = null } = {}) {
  if (state.status === "closed") throw new IddRecordError("change-closed", `change ${state.change} is closed`);
  if (isIntentAmbiguous(state)) {
    throw new IddRecordError("ambiguous-intent-open", "no signal is derived while the intent is ambiguous");
  }
  let current = state;
  const added = { signals: [], gates: [] };
  let planChanged = false;
  if (plan) {
    const result = recordPlan(current, plan);
    planChanged = result.changed;
    current = result.state;
  }
  for (const signal of derivation.signals) {
    const result = recordSignal(current, signal);
    if (result.changed) added.signals.push(signal.id);
    current = result.state;
  }
  for (const gate of derivation.gates) {
    const result = recordGate(current, { id: gate.id, action: "open", reason: gate.reason });
    if (result.changed) added.gates.push(gate.id);
    current = result.state;
  }
  const references = recordReferences(current, derivation.references || []);
  current = references.state;
  return { state: current, changed: planChanged || references.changed || added.signals.length + added.gates.length > 0, added };
}

module.exports = {
  DESTRUCTIVE_STATEMENTS,
  FLOOR_SIGNALS,
  IRREVERSIBLE_OPERATIONS,
  addedTests,
  CONTRACT_REMOVAL_GATE,
  answerHits,
  applyDerivation,
  citesOutsidePlan,
  classifyPath,
  contentHits,
  contractHits,
  contractPathHits,
  deriveSignals,
  floorOf,
  inlineTests,
  isTestPath,
  kindMismatch,
  persistentHits,
  removedContractHits,
  requireDeclaredCeremony,
  securityHits,
};
