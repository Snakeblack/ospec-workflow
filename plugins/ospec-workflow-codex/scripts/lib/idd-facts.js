"use strict";

// Feature open-facts coverage (openspec/specs/idd/spec.md, REQ-idd-018).
// A feature accounts for every category with a concrete question or a cite
// the CLI has already resolved. Whether it must ask one depends on its risk
// signals (E1.75), which idd-record.js knows. Pure: the caller reads files and
// the request.

const crypto = require("node:crypto");
const path = require("node:path");

const FEATURE_CATEGORIES = Object.freeze([
  { id: "inputs", label: "entradas y límites" },
  { id: "uniqueness", label: "unicidad y normalización" },
  { id: "persistence", label: "persistencia y datos corruptos" },
  { id: "copy", label: "textos visibles" },
  { id: "url-state", label: "estado en la URL" },
  { id: "accessibility", label: "accesibilidad" },
  { id: "errors", label: "errores" },
]);

const SCOPE = Object.freeze({ id: "scope", label: "alcance" });
const CATEGORY_IDS = Object.freeze(FEATURE_CATEGORIES.map((category) => category.id));
// The categories only a user interface has (E4.16): a feature covers them when
// it touches a UI file (E1.117), and the other five always.
const UI_CATEGORY_IDS = Object.freeze(["url-state", "accessibility"]);
const CORE_CATEGORY_IDS = Object.freeze(CATEGORY_IDS.filter((id) => !UI_CATEGORY_IDS.includes(id)));
// Markup, style sheets, components and the server templates of E1.102
// (E1.104), by their last extension.
const UI_FILE = /\.(?:html?|css|scss|sass|less|jsx|tsx|vue|svelte|astro|cshtml|razor|erb|ejs|hbs|handlebars|jinja2?|j2|twig)$/i;
const MIN_QUOTE = 12;
// The fingerprint a path cite keeps of its line (E1.118): sha256 in hex.
const CITE_SHA256 = /^[0-9a-f]{64}$/;
const FACTS_FILE = "idd/facts.yaml";

function isFactId(id) {
  return typeof id === "string" && CITE_SHA256.test(id);
}
const STOP = new Set(
  "el la los las un una de del al y o en se es son por para con sin que qué como cómo cual cuál cuando the a an of to and or is are for what how does do if when this that not".split(" "),
);

const COVERAGE_RULES = [
  "Cover each category with one or more distinct --open-fact questions naming a value, limit or format, one --cite <category>=<path:line> that exists and has a letter or digit,",
  "one --cite <category>=fact:<id> offered by ospec next --path <file> for the same component,",
  'or one --quote <category>="<a literal fragment of --request, at least 12 characters>"; no two categories share a cite or a quote.',
  "A path cite never names a manifest or a lockfile, and one outside the documentation names a file of the plan or the diff.",
  "With public-contract, persistent-data or security-boundary among its signals, at least one category is an --open-fact, so the user sees that plan before it is built.",
  "A question that only names the category is refused. Add scope questions with --open-fact \"<question>\" or --open-fact scope:\"<question>\".",
  'Add --compare <key>=<JSON|preference> per question (idd/references/approvals.md).',
  'Each --open-fact takes 2 to 4 options, --option <category>="<label>: <why>", the recommended one first.',
  "For multiple questions in a category, number every key from 1 in that category (inputs.1, inputs.2).",
].join(" ");

function isUiFile(file) {
  return UI_FILE.test(file);
}

/**
 * The categories a feature covers (E4.16). `files` lists the project's files,
 * or null when they cannot be read; `planPaths` the paths of the plan;
 * `classify(path)` is classifyPath of idd-signals.js. In a project with code,
 * a product or test file that is not a UI file, the plan decides (E1.117):
 * without a UI file it leaves out url-state and accessibility, whatever UI the
 * project has. A project without that code covers all seven.
 */
function projectCategories({ files, planPaths = [], classify }) {
  const code = Array.isArray(files) && files.some((file) => !isUiFile(file) && ["product", "test"].includes(classify(file)));
  if (!code || planPaths.some(isUiFile)) return { categories: [...CATEGORY_IDS], omitted: [] };
  return { categories: [...CORE_CATEGORY_IDS], omitted: [...UI_CATEGORY_IDS], reason: "only a change that touches a UI file covers them; a --path with a UI file adds them" };
}

/**
 * The UI categories a recorded feature leaves out although one of `paths`,
 * its plan and its diff, is a UI file (E1.117), with the first such file, or
 * null. A state recorded before the coverage existed owes none.
 */
function missingUiCategories(facts, paths) {
  if (!Array.isArray(facts?.coverage)) return null;
  const missing = UI_CATEGORY_IDS.filter((id) => !facts.coverage.some((entry) => entry.category === id));
  const file = paths.find(isUiFile);
  return missing.length > 0 && file !== undefined ? { file, missing } : null;
}

// One shell word in bash, zsh and fish: double quotes, or single quotes for a
// value whose quotes, $, backticks or backslashes double quotes would expand.
function shellArg(value) {
  return /["$`\\]/.test(value) ? `'${value.replace(/'/g, "'\\''")}'` : `"${value}"`;
}

// The record intent that repeats the intent of a recorded feature, for the
// caller to add the coverage.
function recordedFeatureCommand({ change, intent }) {
  const request = intent.request != null ? ` --request ${shellArg(intent.request)}` : "";
  return `ospec record intent --change ${change} --kind feature --summary ${shellArg(intent.summary)} --acceptance ${shellArg(intent.acceptance)}${request}`;
}

// The arguments that declare each category of a recorded coverage again, as
// it was recorded: its question, its cite or its quote.
function recordedCoverageArgs(coverage) {
  return coverage.map(({ category, question, cite }) => {
    if (question != null) return `--open-fact ${shellArg(`${category}:${question}`)}`;
    if (cite.kind === "fact") return `--cite ${shellArg(`${category}=fact:${cite.id}`)}`;
    return cite.kind === "path" ? `--cite ${shellArg(`${category}=${cite.path}:${cite.line}`)}` : `--quote ${shellArg(`${category}=${cite.text}`)}`;
  });
}

// The record intent of a feature with one question per category, to fill in.
function featureCommand(categories = CATEGORY_IDS) {
  return [
    'ospec record intent --change <id> --kind feature --summary "<what>" --acceptance "<observable result>" --request "<the user\'s words>"',
    ...categories.map((id) => `--open-fact ${id}:"<question>"`),
  ].join(" ");
}

function featureCoverageHow(categories = CATEGORY_IDS) {
  const labels = categories.map((id) => `${id} (${categoryOf(id).label})`).join(", ");
  const omitted = CATEGORY_IDS.filter((id) => !categories.includes(id));
  const optional = omitted.length ? `; ${omitted.join(" and ")} are optional here` : "";
  return `${featureCommand(categories)} Categories: ${labels}${optional}. ${COVERAGE_RULES}`;
}

const FEATURE_COVERAGE_HOW = featureCoverageHow();

function problem(code, message) {
  return { error: { code, message } };
}

// A refusal prints the template of the categories the project covers.
function withHow(result, categories) {
  if (result.error) result.error.how = featureCoverageHow(categories);
  return result;
}

function categoryOf(id) {
  if (id === SCOPE.id) return SCOPE;
  return FEATURE_CATEGORIES.find((category) => category.id === id) || null;
}

function isConcrete(question, categoryId) {
  const category = categoryOf(categoryId);
  if (!category || typeof question !== "string" || question.trim() === "") return false;
  if (/\d/.test(question)) return true;
  const quoted = [...question.matchAll(/["'«`]([^"'»`]+)["'»`]/g)];
  if (quoted.some((match) => match[1].replace(/\s/g, "").length >= 3)) return true;
  const labelWords = new Set([...category.label.toLowerCase().split(/\s+/), ...category.id.split("-")]);
  const tokens = question
    .toLowerCase()
    .replace(/[¿?¡!.,;:()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return tokens.some((token) => token.length >= 4 && !STOP.has(token) && !labelWords.has(token));
}

// The fingerprint of a cited line (E1.118): its sha256 without the spaces at
// either end, so indenting it or a CRLF ending reads as the same line.
function citeLineHash(line) {
  return crypto.createHash("sha256").update(String(line).trim(), "utf8").digest("hex");
}

// The lines of a text file, without their endings, or null when it is not text.
function textLines(text) {
  const count = lineCount(text);
  return count == null ? null : text.replace(/\r\n/g, "\n").split("\n").slice(0, count);
}

function lineCount(text) {
  if (typeof text !== "string" || text.includes("\0")) return null;
  if (text === "") return 0;
  const normalized = text.replace(/\r\n/g, "\n");
  const parts = normalized.split("\n");
  if (normalized.endsWith("\n")) parts.pop();
  return parts.length;
}

function safeRelative(file) {
  const normalized = String(file).replace(/\\/g, "/").trim();
  if (!normalized || normalized.startsWith("/") || normalized.split("/").includes("..")) return null;
  return normalized;
}

// One spelling per file for a new cite (B6): `./a`, `a/./b`, `a//b` and a
// trailing slash name the file the rules judge. Stored states keep theirs.
function citePath(file) {
  const relative = safeRelative(file);
  if (relative === null) return null;
  const normalized = path.posix.normalize(relative).replace(/\/+$/, "");
  return normalized === "." ? null : normalized;
}

// Scope is optional and question-only. Keep each group in declaration order
// so a UI extension or a replay never moves another category's option keys.
function groupCoverage(coverage) {
  return Map.groupBy(coverage, (entry) => entry.category);
}

function featureQuestions(coverage) {
  const groups = groupCoverage(coverage);
  const positions = new Map();
  return coverage.flatMap(({ category, question }) => {
    if (!question) return [];
    const index = (positions.get(category) || 0) + 1;
    positions.set(category, index);
    const key = groups.get(category).length === 1 ? category : `${category}.${index}`;
    return [{ key, question }];
  });
}

function take(found, categoryId, entry) {
  if (!categoryOf(categoryId)) return problem("facts-undeclared", `unknown category ${JSON.stringify(categoryId)}`);
  if (categoryId === SCOPE.id && entry.cite) return problem("facts-undeclared", "scope takes only questions");
  const group = found.get(categoryId) || [];
  if (group.length && (entry.cite || group[0].cite)) {
    return problem("facts-undeclared", `category ${categoryId} takes either questions or a single cite`);
  }
  group.push(entry);
  found.set(categoryId, group);
  return null;
}

function parseOpenFact(raw, found) {
  const text = String(raw);
  const split = text.indexOf(":");
  const categoryId = split === -1 ? SCOPE.id : text.slice(0, split).trim();
  const question = text.slice(split + 1).trim();
  if (!isConcrete(question, categoryId)) {
    return problem("facts-undeclared", `the question for ${categoryId || "a category"} must name a value, limit or format`);
  }
  return take(found, categoryId, { category: categoryId, question });
}

// A manifest or a lockfile names the project, never a behavior (B6). The
// rules judge, read and store the file the cite reaches (`canonical`).
function parseCite(raw, found, { readFile, classify, canonical }) {
  const text = String(raw);
  const split = text.indexOf("=");
  if (split === -1) return problem("facts-undeclared", `--cite needs category=path:line, got ${JSON.stringify(text)}`);
  const categoryId = text.slice(0, split).trim();
  const locator = text.slice(split + 1).trim();
  if (locator.startsWith("fact:")) {
    const id = locator.slice(5);
    if (!isFactId(id)) return problem("cite-unresolved", `invalid fact id: ${locator}`);
    return take(found, categoryId, { category: categoryId, cite: { kind: "fact", id } });
  }
  const match = /^(.+):(\d+)$/.exec(locator);
  if (!match) return problem("facts-undeclared", `--cite ${categoryId || "category"} needs path:line`);
  const spelled = citePath(match[1]);
  const line = Number(match[2]);
  if (!spelled || line < 1) return problem("cite-unresolved", `${locator} is not a path inside the project`);
  const file = canonical(spelled);
  if (file === null) return problem("cite-unresolved", `${spelled} does not exist inside the project`);
  if (file === FACTS_FILE) return problem("cite-unresolved", `cite ${FACTS_FILE} by fact:<id>, not by line`);
  if (classify(file) === "manifest") {
    return problem("cite-unresolved", `${file} is a manifest: cite the documentation or the code that settles ${categoryId || "the category"}, or ask it`);
  }
  const body = readFile(file);
  if (typeof body !== "string") return problem("cite-unresolved", `${file} does not exist`);
  const lines = textLines(body);
  if (lines == null) return problem("cite-unresolved", `${file} is not text`);
  if (line > lines.length) return problem("cite-unresolved", `${file} has no line ${line}`);
  if (!/[\p{L}\p{N}]/u.test(lines[line - 1])) {
    return problem("cite-unresolved", `${file}:${line} has no letter or digit`);
  }
  return take(found, categoryId, { category: categoryId, cite: { kind: "path", path: file, line, sha256: citeLineHash(lines[line - 1]) } });
}

function parseQuote(raw, found, request) {
  const text = String(raw);
  const split = text.indexOf("=");
  if (split === -1) return problem("facts-undeclared", `--quote needs category=<fragment>, got ${JSON.stringify(text)}`);
  const categoryId = text.slice(0, split).trim();
  const fragment = text.slice(split + 1);
  if (fragment.trim().length < MIN_QUOTE) {
    return problem("facts-undeclared", `the quote for ${categoryId || "a category"} must be at least ${MIN_QUOTE} characters`);
  }
  if (typeof request !== "string" || !request.includes(fragment)) {
    return problem("cite-unresolved", `the quote for ${categoryId || "a category"} is not a fragment of --request`);
  }
  return take(found, categoryId, { category: categoryId, cite: { kind: "request", text: fragment } });
}

// One line or fragment settles one category. Options and answers use the
// question text as their identity across the whole gate.
function reusedFact(entries) {
  const used = new Map();
  for (const entry of entries) {
    if (entry.question) {
      const key = `question:${entry.question.trim()}`;
      if (used.has(key)) return problem("facts-undeclared", `each question needs distinct text: ${entry.category} repeats a question of ${used.get(key)}`);
      used.set(key, entry.category);
      continue;
    }
    const key = entry.cite.kind === "fact" ? `fact:${entry.cite.id}`
      : entry.cite.kind === "path" ? `path:${entry.cite.path}:${entry.cite.line}` : `request:${entry.cite.text.trim()}`;
    if (used.has(key)) {
      return problem("facts-undeclared", `${entry.category} reuses the cite of ${used.get(key)}; each category needs its own line, fragment or question`);
    }
    used.set(key, entry.category);
  }
  return null;
}

function finishCoverage(found, categories) {
  const coverage = [...CATEGORY_IDS, SCOPE.id].flatMap((id) => found.get(id) || []);
  const reused = reusedFact(coverage);
  if (reused) return reused;
  const missing = categories.filter((id) => !found.has(id));
  if (missing.length > 0) return problem("facts-undeclared", `a feature must cover ${missing.join(", ")}`);
  return { coverage };
}

/**
 * Turns the feature flags into resolved coverage. `readFile(path)` returns the
 * file text, or null when the path is missing; `classify(path)` is
 * classifyPath of idd-signals.js; `canonical(path)` is the file the path
 * reaches inside the project, symlinks resolved, or null. `categories` are
 * the ones the project covers (projectCategories); another category is
 * accepted when given. `recorded` is the coverage the change already has: the
 * UI categories it lacks may be given alone, and the rest stay as recorded.
 */
function resolveFeatureCoverage({ categories = CATEGORY_IDS, ...input }) {
  return withHow(coverageOf(input, categories), categories);
}

function coverageOf({ openFacts = [], cites = [], quotes = [], request, readFile, classify = () => null, canonical = (file) => file, recorded = [] }, categories) {
  const found = new Map();
  for (const raw of openFacts) {
    const failed = parseOpenFact(raw, found);
    if (failed) return failed;
  }
  for (const raw of cites) {
    const failed = parseCite(raw, found, { readFile, classify, canonical });
    if (failed) return failed;
  }
  for (const raw of quotes) {
    const failed = parseQuote(raw, found, request);
    if (failed) return failed;
  }
  // A cite already recorded keeps its entry, fingerprint included, so repeating
  // the intent never fingerprints a line that may have changed since (E1.118).
  for (const [id, [entry]] of found) {
    const stored = recorded.find((other) => other.category === id);
    if (entry.cite?.kind === "path" && stored?.cite?.kind === "path" && stored.cite.path === entry.cite.path && stored.cite.line === entry.cite.line) {
      found.set(id, [stored]);
    }
  }
  const joins = (id) => UI_CATEGORY_IDS.includes(id) && !recorded.some((entry) => entry.category === id);
  if (found.size > 0 && [...found.keys()].every(joins)) {
    for (const [id, group] of groupCoverage(recorded)) found.set(id, group);
  }
  return finishCoverage(found, categories);
}

// Stored or resolved coverage: the five core categories always, url-state and
// accessibility when they were covered (E4.16).
function factsFromCoverage(coverage) {
  return withHow(storedFacts(coverage), CATEGORY_IDS);
}

function storedFacts(coverage) {
  if (!Array.isArray(coverage)) return problem("facts-undeclared", "a feature must cover every category");
  const found = new Map();
  for (const entry of coverage) {
    if (entry == null || typeof entry !== "object") return problem("facts-undeclared", "a category coverage entry must be an object");
    if (entry.question != null && entry.cite != null) {
      return problem("facts-undeclared", `${entry.category} cannot be both a question and a cite`);
    }
    if (typeof entry.question === "string") {
      if (!isConcrete(entry.question, entry.category)) {
        return problem("facts-undeclared", `the question for ${entry.category} must name a value, limit or format`);
      }
      const failed = take(found, entry.category, { category: entry.category, question: entry.question });
      if (failed) return failed;
      continue;
    }
    const cite = entry.cite;
    // A path cite recorded before E1.118 has no fingerprint.
    const pathCite =
      cite?.kind === "path" && safeRelative(cite.path) === cite.path && Number.isInteger(cite.line) && cite.line >= 1 && (cite.sha256 === undefined || CITE_SHA256.test(cite.sha256));
    const requestCite = cite?.kind === "request" && typeof cite.text === "string" && cite.text.trim().length >= MIN_QUOTE;
    const factCite = cite?.kind === "fact" && isFactId(cite.id);
    if (!pathCite && !requestCite && !factCite) return problem("facts-undeclared", `${entry.category || "a category"} needs a question or a resolved cite`);
    const stored = factCite ? { category: entry.category, cite: { kind: "fact", id: cite.id } } : pathCite
      ? { category: entry.category, cite: { kind: "path", path: cite.path, line: cite.line, ...(cite.sha256 === undefined ? {} : { sha256: cite.sha256 }) } }
      : { category: entry.category, cite: { kind: "request", text: cite.text } };
    const failed = take(found, entry.category, stored);
    if (failed) return failed;
  }
  const result = finishCoverage(found, CORE_CATEGORY_IDS);
  return result.error ? result : { facts: result };
}

/**
 * The path cites whose line no longer reads as recorded (E1.118): `readFile`
 * returns the file as record intent read it, or null when it is missing. A
 * cite without a fingerprint, recorded before, is not compared. Each one names
 * the line where the same text is now, the nearest to the cited one and the
 * earlier on a tie, or why there is none.
 */
function changedCites(coverage, readFile) {
  const changed = [];
  for (const { category, cite } of coverage || []) {
    if (cite?.kind !== "path" || typeof cite.sha256 !== "string") continue;
    const body = readFile(cite.path);
    const lines = typeof body === "string" ? textLines(body) : null;
    if (lines && cite.line <= lines.length && citeLineHash(lines[cite.line - 1]) === cite.sha256) continue;
    const entry = { category, path: cite.path, line: cite.line };
    if (typeof body !== "string") entry.missing = "file";
    else if (lines == null) entry.missing = "text";
    else {
      const at = lines.flatMap((text, index) => (citeLineHash(text) === cite.sha256 ? [index + 1] : []));
      if (at.length > 0) entry.now = at.reduce((best, line) => (Math.abs(line - cite.line) < Math.abs(best - cite.line) ? line : best));
      else if (cite.line > lines.length) entry.missing = "line";
    }
    changed.push(entry);
  }
  return changed;
}

// What ospec check warns of a changed cite, with what to do about it.
function changedCiteWarning(change, { category, path: file, line, now, missing }) {
  const where =
    now != null ? `it is now at line ${now}`
    : missing === "file" ? `${file} is gone`
    : missing === "text" ? `${file} is not text`
    : missing === "line" ? `${file} has no line ${line}`
    : "the line holds other text";
  return (
    `cite ${category}=${file}:${line} no longer reads as recorded: ${where}; check that the code still settles ${category}, ` +
    `and if it does not, ask it with ospec record gate --change ${change} --gate user-decision --open --reason "<question>"`
  );
}

function citedCoverage(text = "the user asked for this behavior") {
  return CATEGORY_IDS.map((id) => ({ category: id, cite: { kind: "request", text: `${text}: ${id}` } }));
}

// Explicit loader diagnostics in the counterproof output, including TAP and
// pytest prefixes. An unknown failure alone says nothing about imports.
function hasLoadError(lines) {
  for (const raw of lines) {
    const line = raw.replace(/\x1b\[[0-9;]*m/g, "").trim().replace(/^(?:#|E)\s+/, "");
    if (/^(?:Error(?: \[ERR_MODULE_NOT_FOUND\])?: )?Cannot find (?:module|package) ['"]/.test(line) ||
        /^(?:code: ['"](?:ERR_)?MODULE_NOT_FOUND['"]|Error \[ERR_MODULE_NOT_FOUND\]:|(?:ImportError|ModuleNotFoundError):)/.test(line) ||
        /^(?:Caused by: )?(?:java\.lang\.)?(?:ClassNotFoundException|NoClassDefFoundError):/.test(line) ||
        /^(?:System\.IO\.File(?:NotFound|Load)Exception\s*:\s*)?Could not load file or assembly /.test(line) ||
        /(?:^|: )(?:no required module provides package |cannot find package "|error TS2307: Cannot find module |cannot load such file -- )/.test(line) ||
        /^error\[E043[23]\]: (?:unresolved import|failed to resolve)/.test(line)) return true;
  }
  return false;
}

/** A Go package result proves activity without giving a test total. */
function countTests(lines) {
  return testCounts(lines).tests ?? null;
}

// Keep the last Node summary for release figures. Go and cargo can print
// empty packages or targets alongside successful ones in either order.
function testCounts(lines) {
  const counts = {};
  let empty = false;
  let goPassed = false;
  let total = 0;
  let cargoTarget = 0;
  for (const raw of lines ?? []) {
    const line = raw.replace(/\x1b\[[0-9;]*m/g, "").trim();
    const node = /^(?:ℹ|#)?\s*(tests|pass|skipped)\s+(\d+)$/.exec(line);
    if (node) {
      if (node[1] === "tests") {
        counts.tests = Number(node[2]);
        delete counts.tests_passed;
        delete counts.tests_skipped;
      } else {
        counts[node[1] === "pass" ? "tests_passed" : "tests_skipped"] = Number(node[2]);
      }
      continue;
    }
    const suite = /^(?:running (\d+) tests?|(\d+) passing(?: \(.*\))?)$/.exec(line);
    if (suite) {
      const n = Number(suite[1] ?? suite[2]);
      if (suite[1]) cargoTarget = n;
      total += n;
      if (!n) empty = true;
    }
    const cargo = /^test result: ok\. (\d+) passed; \d+ failed; (\d+) ignored/.exec(line);
    if (cargo && cargoTarget) {
      total -= Math.min(cargoTarget, Number(cargo[2]));
      cargoTarget = 0;
      if (Number(cargo[1]) === 0) empty = true;
    }
    if (/^ok\s+\S+\s+(?:\(cached\)|[\d.]+s)(?:\s|$)/.test(line) && !line.includes("[no tests to run]")) goPassed = true;
    if (/\[no test files\]$|\[no tests to run\]$|^no (?:tests|test files) found\b|no tests ran/i.test(line) ||
        (/could not find/i.test(line) && /test/i.test(line))) empty = true;
  }
  if (counts.tests_passed === 0 && counts.tests_skipped > 0) counts.tests = 0;
  if (total) counts.tests = (counts.tests ?? 0) + total;
  if (empty && !goPassed && counts.tests == null && !counts.tests_passed) counts.tests = 0;
  return counts;
}

module.exports = {
  CATEGORY_IDS,
  CORE_CATEGORY_IDS,
  COVERAGE_RULES,
  FACTS_FILE,
  FEATURE_CATEGORIES,
  FEATURE_COVERAGE_HOW,
  MIN_QUOTE,
  UI_CATEGORY_IDS,
  changedCiteWarning,
  changedCites,
  citeLineHash,
  citePath,
  citedCoverage,
  countTests,
  factsFromCoverage,
  featureCommand,
  featureCoverageHow,
  featureQuestions,
  groupCoverage,
  hasLoadError,
  isConcrete,
  isFactId,
  lineCount,
  missingUiCategories,
  projectCategories,
  recordedCoverageArgs,
  recordedFeatureCommand,
  resolveFeatureCoverage,
  shellArg,
  testCounts,
};
