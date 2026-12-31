"use strict";

// Filesystem and git inputs of IDD signal derivation (openspec/specs/idd/spec.md,
// REQ-idd-012, REQ-idd-013): the project's idd/config.yaml, the stack markers
// at its root and the diff of the working tree against a base commit, untracked
// files included. idd-signals.js turns them into signals.

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const { withGitStdin } = require("./git-stdin.js");
const { ARCHIVE_ROOT, CHANGE_ROOT, DECISIONS_ROOT, STATE_FILE } = require("./idd-contract.js");
const { RECEIPTS_DIR } = require("./review-receipt.js");
const { TURNS_FILE } = require("./turn-fence.js");
const { CONFIG_FILE, IddConfigError, parseIddConfig } = require("./idd-config.js");
const { candidateCheckCommand } = require("./idd-checks-config.js");
const { MAP_RELATIVE } = require("./decision-gap.js");
const { lintDecisionRecord, parseAdrMarkdown, parseFitnessChecks } = require("./decision-records.js");
const { classifyContractPaths, resolveContractPatterns } = require("./idd-contracts.js");
const { validateComponentMap } = require("./component-map.js");
const { COMPONENT_MAP_RELATIVE, GLOSSARY_RELATIVE, parseGlossaryTerms } = require("./idd-knowledge.js");
const { evidenceProblem } = require("./repository-evidence.js");
const { detectStacks, matchesDeclaredImpact, normalizePath, publishedPaths, resolvePatterns } = require("./idd-impact.js");
const { classifyPath, isTestPath } = require("./idd-signals.js");

const MAX_UNTRACKED_BYTES = 1024 * 1024;
const GIT_MAX_BUFFER = 64 * 1024 * 1024;

class IddWorkspaceError extends Error {
  constructor(code, message, how) {
    super(message);
    this.name = "IddWorkspaceError";
    this.code = code;
    if (how) this.how = how;
  }
}

// package.json at the project root, or null when it is missing or malformed:
// a broken manifest only means no published surface is known.
function readManifest(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  } catch {
    return null;
  }
}

// The file delivery.order names is a file of the project (REQ-idd-023): a
// missing one, or one a symbolic link takes outside the project, is refused
// like any other delivery value.
function checkDeliveryOrder(root, config) {
  const order = config.delivery.order;
  if (order === null) return config;
  let inside = false;
  try {
    const file = fs.realpathSync(path.join(root, ...order.split("/")));
    const relative = path.relative(fs.realpathSync(root), file);
    inside = relative !== "" && relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative) && fs.statSync(file).isFile();
  } catch (error) {
    if (!["ENOENT", "ENOTDIR", "ELOOP"].includes(error.code)) throw error;
  }
  if (!inside) throw new IddConfigError(`delivery.order must name a file of the project, and ${order} is not one`);
  return config;
}

// idd/config.yaml read and validated, the file delivery.order names included;
// a missing file is the empty configuration. A command that writes a change
// reads it before the write (E1.137), so an invalid one refuses the command
// with nothing written.
function readProjectConfig(root) {
  return checkDeliveryOrder(root, parseIddConfig(readIddConfig(root) ?? ""));
}

function readProjectContext(root) {
  const { mode, strictTdd, checks, impact, contracts } = readProjectConfig(root);
  const stacks = detectStacks(fs.readdirSync(root));
  const published = publishedPaths(readManifest(root));
  return {
    mode,
    strictTdd,
    checks,
    candidateCommand: checks.length === 0 ? candidateCheckCommand(root) : null,
    impact,
    contracts,
    stacks,
    patterns: resolvePatterns({ stacks, impact, published }),
    contractPatterns: resolveContractPatterns({ stacks: impact.stack ?? stacks, contracts }),
  };
}

// The text of idd/config.yaml, or null when it is missing. A file that exists
// and cannot be read, or a directory in its place, is an invalid
// configuration whose message keeps the system's code and no path.
function readIddConfig(root) {
  try {
    return fs.readFileSync(path.join(root, CONFIG_FILE), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new IddConfigError(
      `${CONFIG_FILE} cannot be read (${error.code})`,
      `make ${CONFIG_FILE} a readable file, or remove it for the empty configuration, then run the command again`,
    );
  }
}

function readOptional(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * The architecture references a change can declare (E3.1): the ADRs under
 * docs/architecture/decisions/ by id, and the quality scenario ids of the
 * knowledge map. A project without them has none.
 */
function readArchitecture(root) {
  const dir = path.join(root, ...DECISIONS_ROOT.split("/"));
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".md")).sort() : [];
  const adrs = new Map();
  for (const name of names) {
    const record = parseAdrMarkdown(fs.readFileSync(path.join(dir, name), "utf8"));
    if (record.id && !adrs.has(record.id)) adrs.set(record.id, { path: `${DECISIONS_ROOT}/${name}`, status: record.status ?? null });
  }
  const scenarios = new Set();
  const raw = readOptional(path.join(root, ...MAP_RELATIVE.split("/")));
  if (raw != null) {
    let map;
    try {
      map = JSON.parse(raw);
    } catch (error) {
      throw new IddWorkspaceError("knowledge-map-unreadable", `${MAP_RELATIVE} is not JSON text (valid YAML 1.2): ${error.message}`);
    }
    for (const scenario of map?.quality_scenarios || []) {
      if (typeof scenario?.id === "string") scenarios.add(scenario.id);
    }
  }
  return { adrs, scenarios };
}

// A JSON-text document of the project, or null when it is missing; a document
// that does not parse adds a warning instead of stopping the caller (E3.2).
function readJsonDocument(root, relative, warnings) {
  const raw = readOptional(path.join(root, ...relative.split("/")));
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    warnings.push(`${relative} is not JSON text (valid YAML 1.2): ${error.message}`);
    return null;
  }
}

function readComponentMap(root, warnings = []) {
  let map = readJsonDocument(root, COMPONENT_MAP_RELATIVE, warnings);
  if (map != null) {
    const result = validateComponentMap(map);
    if (!result.valid) {
      const first = result.errors.slice(0, 3).map((error) => `${error.path || "/"} ${error.message}`);
      warnings.push(`${COMPONENT_MAP_RELATIVE} is not a valid component map: ${first.join("; ")}`);
      map = null;
    }
  }

  return map;
}

/**
 * The inputs of knowledge by reference (E3.2, REQ-idd-021): the component map
 * when it is valid, each ADR with its status and the evidence that no longer
 * resolves, the quality scenarios and slot states of the knowledge map and the
 * glossary terms (null without a glossary). A broken map or knowledge map is a
 * warning, never an error.
 */
function readKnowledgeSources(root) {
  const warnings = [];
  const map = readComponentMap(root, warnings);
  const adrs = new Map();
  const dir = path.join(root, ...DECISIONS_ROOT.split("/"));
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".md")).sort() : [];
  for (const name of names) {
    const record = parseAdrMarkdown(fs.readFileSync(path.join(dir, name), "utf8"));
    if (!record.id || adrs.has(record.id)) continue;
    const evidence = (record.evidence || []).map((ref) => evidenceProblem(root, ref)).filter(Boolean);
    adrs.set(record.id, { path: `${DECISIONS_ROOT}/${name}`, status: record.status ?? null, evidence });
  }

  const knowledge = readJsonDocument(root, MAP_RELATIVE, warnings);
  const scenarios = new Set();
  for (const scenario of knowledge?.quality_scenarios || []) {
    if (typeof scenario?.id === "string") scenarios.add(scenario.id);
  }
  const slots = new Map();
  for (const slot of knowledge?.slots || []) {
    if (typeof slot?.id === "string" && typeof slot.state === "string" && !slots.has(slot.id)) slots.set(slot.id, slot.state);
  }

  const glossary = readOptional(path.join(root, ...GLOSSARY_RELATIVE.split("/")));
  const terms = glossary == null ? null : parseGlossaryTerms(glossary);
  return { map, sources: { adrs, scenarios, slots, terms }, warnings };
}

/**
 * What the CLI reads of each new ADR a declared impact names (E3.1): whether
 * it exists, its decision-record lint errors (evidence resolved against the
 * project), its id and every ADR id its text cites.
 */
function readDecisionRecords(root, files) {
  const records = {};
  for (const file of files) {
    const text = readOptional(path.join(root, ...file.split("/")));
    if (text == null) {
      records[file] = { exists: false };
      continue;
    }
    const record = parseAdrMarkdown(text);
    const lint = lintDecisionRecord(record, { root });
    records[file] = {
      exists: true,
      errors: lint.errors.map((error) => `${error.path || "/"}: ${error.message}`),
      id: record.id ?? null,
      cites: [...new Set([...text.matchAll(/(?<![0-9])([0-9]{4})(?![0-9])/g)].map((match) => match[1]))],
    };
  }
  return records;
}

function git(root, args, { env, input, stdio = ["ignore", "pipe", "pipe"] } = {}) {
  return execFileSync("git", ["-C", root, "-c", "core.quotePath=false", ...args], {
    encoding: "utf8",
    maxBuffer: GIT_MAX_BUFFER,
    input,
    stdio,
    env: env ? { ...process.env, ...env } : process.env,
    windowsHide: true,
  });
}

function nulList(output) {
  return output.split("\0").filter(Boolean);
}

// Never part of a change's diff: what ospec writes. Under idd/ that is each
// change and the archive, a directory apiece; a file directly under idd/, as
// idd/config.yaml, is the project's (E1.64). Outside it, the review receipts
// the SubagentStop hook writes (REQ-hooks-027) and the turn count of the Stop
// hook (E1.49), even where .ospec/ is not ignored.
const OWN_ROOTS = [RECEIPTS_DIR, TURNS_FILE];
const CHANGE_DIRS = `:(exclude,glob)${CHANGE_ROOT}/*/**`;
const OWN_EXCLUDES = [CHANGE_DIRS, ...OWN_ROOTS.map((own) => `:(exclude)${own}`)];

function isIddState(file) {
  if (file.startsWith(`${CHANGE_ROOT}/`) && file.includes("/", CHANGE_ROOT.length + 1)) return true;
  return OWN_ROOTS.some((own) => file === own || file.startsWith(`${own}/`));
}

// The project's files under root that git sees, tracked or untracked and not
// ignored, without its own state (E4.10). Null when git cannot list them: the
// foundation suggestion it feeds never fails a command.
function readProjectFiles(root) {
  try {
    return nulList(git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ".", ...OWN_EXCLUDES])).map(normalizePath);
  } catch {
    return null;
  }
}

function headerPath(line, prefix) {
  const target = line.slice(4).replace(/\t.*$/, "");
  return target === "/dev/null" ? null : normalizePath(target.startsWith(prefix) ? target.slice(prefix.length) : target);
}

// The added lines of each file by its new path, with the number each one has
// in the new file, and the removed ones by its old path (B9), with the number
// each one had in the old file. Headers come
// before the first hunk of a file, so a `+++` or `---` inside a hunk is an
// added `++` or a removed `--` line. A file changed in place, keeping its path
// and its mode, also gives its hunks: where each starts in the new file (from
// 0), with the lines it adds and removes.
function changedLinesByFile(patch) {
  const added = {};
  const addedNumbers = {};
  const removed = {};
  const removedNumbers = {};
  const hunks = {};
  let oldPath = null;
  let newPath = null;
  let modeChanged = false;
  let inHunk = false;
  let hunk = null;
  let newLine = 0;
  let oldLine = 0;
  for (const line of patch.split("\n")) {
    if (line.startsWith("diff --git ")) {
      oldPath = null;
      newPath = null;
      modeChanged = false;
      inHunk = false;
    } else if (!inHunk && line.startsWith("old mode ")) {
      modeChanged = true;
    } else if (!inHunk && line.startsWith("--- ")) {
      oldPath = headerPath(line, "a/");
    } else if (!inHunk && line.startsWith("+++ ")) {
      newPath = headerPath(line, "b/");
      if (newPath && !added[newPath]) {
        added[newPath] = [];
        addedNumbers[newPath] = [];
      }
    } else if (line.startsWith("@@")) {
      inHunk = true;
      const [, from = "0", start = "0", count = "1"] = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,(\d+))?/.exec(line) ?? [];
      oldLine = Number(from);
      newLine = Number(start);
      hunk = null;
      if (newPath && newPath === oldPath && !modeChanged) {
        // A hunk that adds nothing goes after line `start`.
        hunk = { start: Number(count) === 0 ? newLine : newLine - 1, added: [], removed: [] };
        (hunks[newPath] ||= []).push(hunk);
      }
    } else if (inHunk && newPath && line.startsWith("+")) {
      const text = line.slice(1).replace(/\r$/, "");
      added[newPath].push(text);
      addedNumbers[newPath].push(newLine++);
      hunk?.added.push(text);
    } else if (inHunk && oldPath && line.startsWith("-")) {
      const text = line.slice(1).replace(/\r$/, "");
      (removed[oldPath] ||= []).push(text);
      (removedNumbers[oldPath] ||= []).push(oldLine++);
      hunk?.removed.push(text);
    } else if (inHunk && line.startsWith(" ")) {
      newLine++;
      oldLine++;
    }
  }
  return { added, addedNumbers, removed, removedNumbers, hunks };
}

// The lines a file held at the base: its lines now with each hunk undone, or
// null when they do not hold what the hunks added.
function baseLines(lines, hunks) {
  const base = [];
  let at = 0;
  for (const { start, added, removed } of hunks) {
    if (start < at || start + added.length > lines.length) return null;
    if (added.some((line, index) => lines[start + index] !== line)) return null;
    base.push(...lines.slice(at, start), ...removed);
    at = start + added.length;
  }
  return [...base, ...lines.slice(at)];
}

// git's own test for a binary file: a NUL byte in its first 8000 bytes. A
// symlink is never followed.
const BINARY_PROBE_BYTES = 8000;

function isBinaryFile(root, file) {
  const full = path.join(root, file);
  let fd;
  try {
    if (!fs.lstatSync(full).isFile()) return false;
    fd = fs.openSync(full, "r");
    const probe = Buffer.alloc(BINARY_PROBE_BYTES);
    return probe.subarray(0, fs.readSync(fd, probe, 0, BINARY_PROBE_BYTES, 0)).includes(0);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
    throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function readUntracked(root, file) {
  const full = path.join(root, file);
  const stat = fs.lstatSync(full);
  // A symlink is its target, as git stores it; it is never followed.
  if (stat.isSymbolicLink()) return [fs.readlinkSync(full)];
  if (!stat.isFile() || stat.size > MAX_UNTRACKED_BYTES) return [];
  const content = fs.readFileSync(full, "utf8");
  if (content.includes("\0")) return [];
  return content.replace(/\r?\n$/, "").split(/\r?\n/);
}

// Relative imports of a product file (E1.36, OSP-036): JS/TS `require`,
// `import`, `export ... from` and `import()`, and Python relative
// `from ... import`. Each specifier gives its candidate files in resolution
// order; packages and namespaces are never followed.
const JS_SOURCE = /\.[cm]?[jt]sx?$/i;
const JS_IMPORTS = [
  /\brequire\(\s*["'](\.\.?\/[^"']+)["']\s*\)/g,
  /\b(?:import|export)\b[^"';]*?\bfrom\s*["'](\.\.?\/[^"']+)["']/g,
  /\bimport\s*\(?\s*["'](\.\.?\/[^"']+)["']/g,
];
const JS_SUFFIXES = ["", ".js", ".ts", ".tsx", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];
const PY_FROM = /^\s*from\s+(\.+)([\w.]*)\s+import\s+\(?([^#)]*)/;

function jsCandidates(target) {
  const found = JS_SUFFIXES.map((suffix) => `${target}${suffix}`);
  // TypeScript ESM names the emitted .js file of a .ts source.
  if (/\.[cm]?js$/i.test(target)) found.push(...[".ts", ".tsx", ".mts", ".cts"].map((ext) => target.replace(/\.[cm]?js$/i, ext)));
  found.push(...JS_SUFFIXES.slice(1).map((ext) => `${target}/index${ext}`));
  return found;
}

// The names an import clause binds, each with the name it takes from the
// module, or null when it binds the module itself: `{ a, b as c }`, a
// destructuring `{ a, b: c, ...rest }` (`rest` binds the module), `* as ns`,
// and a bare `a`, which binds the module in JS (`members` false) and a name
// of it in a Python `a, b as c` (`members` true).
function boundNames(clause, members) {
  const names = {};
  const braces = /\{([^}]*)\}/.exec(clause);
  const entries = braces ? braces[1].split(",").map((entry) => [entry, true]) : [];
  for (const entry of clause.replace(/\{[^}]*\}/, "").split(",")) entries.push([entry, members]);
  for (const [entry, member] of entries) {
    const text = entry.split("=")[0].trim().replace(/^type\s+/, "");
    const whole = /^(?:\.\.\.|\*)/.test(text);
    const parts = text.replace(/^(?:\.\.\.|\*\s*as\s+)/, "").split(/\s*:\s*|\s+as\s+/);
    const name = parts.pop();
    if (/^[A-Za-z_$][\w$]*$/.test(name)) names[name] = member && !whole ? parts[0] || name : null;
  }
  return names;
}

// What a JS import of `match` binds in the importing file: its names, none for
// a re-export or an import that is a statement of its own, or null when the
// module is used right where it is imported.
const JS_BINDING = /\b(?:const|let|var)\s+(\{[^}]*\}|[A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?$/;
const JS_BINDING_WINDOW = 4000;

function jsBindings(text, match) {
  const [statement] = match;
  if (/^export\b/.test(statement)) return {};
  if (/\bfrom\s*["']/.test(statement)) return boundNames(statement.replace(/^import\s+/, "").replace(/\bfrom\s*["'][^"']*["']$/, ""), false);
  const before = text.slice(Math.max(0, match.index - JS_BINDING_WINDOW), match.index);
  const bound = JS_BINDING.exec(before);
  if (bound) return boundNames(bound[1], false);
  const after = text.slice(match.index + statement.length);
  return /(?:^|[;{}\n])\s*$/.test(before) && /^\s*\)?\s*;?[^\S\n]*(?:\n|$)/.test(after) ? {} : null;
}

// Relative imports of a product file, each as its candidate files and the
// names it binds, as boundNames gives them (null when it cannot tell).
function relativeImports(file, lines) {
  const dir = path.posix.dirname(file);
  const specifiers = [];
  if (JS_SOURCE.test(file)) {
    const text = lines.join("\n");
    for (const pattern of JS_IMPORTS) {
      for (const match of text.matchAll(pattern)) specifiers.push({ candidates: jsCandidates(path.posix.join(dir, match[1])), names: jsBindings(text, match) });
    }
  } else if (/\.py$/i.test(file)) {
    for (const line of lines) {
      const match = PY_FROM.exec(line);
      if (!match) continue;
      let base = dir;
      for (let level = 1; level < match[1].length; level += 1) base = path.posix.join(base, "..");
      if (match[2]) base = path.posix.join(base, ...match[2].split("."));
      // `from .m import (` goes on in the lines below, and `*` binds what m defines.
      const clause = match[3].trim();
      const bound = clause === "" || clause.includes("*") ? null : boundNames(clause, true);
      if (match[2]) {
        specifiers.push({ candidates: [`${base}.py`, `${base}/__init__.py`], names: bound });
        continue;
      }
      for (const entry of clause.split(",")) {
        const name = entry.trim().split(/\s+/)[0];
        if (!/^\w+$/.test(name)) continue;
        const target = path.posix.join(base, name);
        // `from . import m as n` binds the module m.
        specifiers.push({ candidates: [`${target}.py`, `${target}/__init__.py`], names: boundNames(entry, false) });
      }
    }
  }
  return specifiers.map(({ candidates, names }) => ({ candidates: candidates.map((candidate) => path.posix.normalize(candidate)), names }));
}

// The lines of a regular text file inside `root`, or null. A symlink, or a
// path through one, is never read.
function readSourceLines(root, file) {
  if (file === ".." || file.startsWith("../") || path.posix.isAbsolute(file)) return null;
  const full = path.join(root, file);
  try {
    if (fs.realpathSync(full) !== path.join(fs.realpathSync(root), file)) return null;
    const stat = fs.lstatSync(full);
    if (!stat.isFile() || stat.size > MAX_UNTRACKED_BYTES) return null;
    const content = fs.readFileSync(full, "utf8");
    if (content.includes("\0")) return null;
    return content.replace(/\r?\n$/, "").split(/\r?\n/);
  } catch {
    return null;
  }
}

// Each changed product file with the product modules it imports by relative
// path, as the working tree holds them, and the names each import binds
// (`names`, null when some import of the module cannot tell).
function readSources(root, paths) {
  const cache = new Map();
  const read = (file) => {
    if (!cache.has(file)) cache.set(file, readSourceLines(root, file));
    return cache.get(file);
  };
  const sources = {};
  for (const file of paths) {
    if (classifyPath(file) !== "product") continue;
    const lines = read(file);
    if (!lines) continue;
    const imports = {};
    const names = {};
    for (const { candidates, names: bound } of relativeImports(file, lines)) {
      const target = candidates.find((candidate) => read(candidate));
      if (!target || target === file || classifyPath(target) !== "product") continue;
      imports[target] = read(target);
      names[target] = names[target] === null || bound === null ? null : { ...names[target], ...bound };
    }
    sources[file] = { lines, imports, names };
  }
  return sources;
}

// The tracked paths of the diff against `base`, a rename by both its paths,
// with the new path of each rename that keeps the content (R100) and the blob
// of each deleted file. Renames are found whatever diff.renames says.
function readTrackedChanges(root, base) {
  const fields = nulList(git(root, ["diff", "--relative", "--find-renames", "--raw", "--no-abbrev", "-z", base, "--"]));
  const paths = [];
  const pureRenames = new Set();
  const deleted = new Map();
  for (let at = 0; at < fields.length; ) {
    const [, , blob, , status] = fields[at++].split(" ");
    const sides = /^[RC]/.test(status) ? 2 : 1;
    const files = fields.slice(at, at + sides).map(normalizePath);
    at += sides;
    paths.push(...files);
    if (status === "R100") pureRenames.add(files[1]);
    if (status === "D" && !isIddState(files[0])) deleted.set(files[0], blob);
  }
  return { paths, pureRenames, deleted };
}

// A file moved without git add: an untracked regular file with the content
// (the blob git would store) of a file the diff deletes, one untracked file
// for each deleted one. Untracked → deleted path. Hashing that fails pairs
// nothing, so the files count as they did.
function untrackedMoves(root, untracked, deleted) {
  const moves = new Map();
  if (deleted.size === 0) return moves;
  const candidates = untracked.filter((file) => {
    if (/[\r\n]/.test(file) || file.startsWith('"')) return false;
    const stat = fs.lstatSync(path.join(root, file), { throwIfNoEntry: false });
    return Boolean(stat?.isFile() && stat.size <= MAX_UNTRACKED_BYTES);
  });
  if (candidates.length === 0) return moves;
  const blobs = withGitStdin(`${candidates.join("\n")}\n`, options => {
    try {
      return git(root, ["hash-object", "--stdin-paths"], options).split("\n");
    } catch {
      return null;
    }
  });
  if (!blobs) return moves;
  const byBlob = new Map();
  for (const [file, blob] of [...deleted].sort()) byBlob.set(blob, [...(byBlob.get(blob) || []), file]);
  candidates.forEach((file, index) => {
    const from = byBlob.get(blobs[index])?.shift();
    if (from) moves.set(file, from);
  });
  return moves;
}

/**
 * Paths changed between `base` and the working tree (staged, unstaged and
 * untracked), relative to `root`, with the lines each one adds, the number
 * of each in the tracked file it changes (`addedLineNumbers`; an untracked
 * file adds all its lines and has none), the lines each one removes with the
 * number each had at the base (`removedLineNumbers`) and the sources of the product files
 * among them; a source the diff changes in place, keeping its path and mode,
 * also holds its lines at the base (`base`). A rename counts by both its paths
 * and brings only the lines it changes; one that keeps the content, staged,
 * committed or moved without git add, brings no lines and no sources.
 */
function readGitDiff(root, { base = "HEAD" } = {}) {
  requireWorkTree(root);
  // A leading dash would turn the base into a git option.
  if (typeof base !== "string" || base === "" || base.startsWith("-")) {
    throw new IddWorkspaceError("unknown-base", `unknown diff base: ${JSON.stringify(base)}`);
  }
  if (base !== EMPTY_TREE) {
    try {
      git(root, ["rev-parse", "--verify", "--quiet", `${base}^{commit}`]);
    } catch {
      throw new IddWorkspaceError("unknown-base", `unknown diff base: ${base}`);
    }
  }

  const { paths: tracked, pureRenames, deleted } = readTrackedChanges(root, base);
  const untracked = nulList(git(root, ["ls-files", "--others", "--exclude-standard", "-z"])).map(normalizePath).filter((file) => !isIddState(file));
  // The repository's diff settings never hide a line (E1.53): fixed prefixes
  // over diff.mnemonicPrefix, diff.noprefix and diff.srcPrefix, and raw text
  // over -diff, binary and textconv attributes.
  const patch = git(root, ["diff", "--relative", "--find-renames", "--no-color", "--no-ext-diff", "--no-textconv", "--text", "--src-prefix=a/", "--dst-prefix=b/", "--unified=0", base, "--"]);

  const { added: addedLines, addedNumbers: addedLineNumbers, removed: removedLines, removedNumbers: removedLineNumbers, hunks } = changedLinesByFile(patch);
  // A binary file read as text has no lines, as an untracked one has none.
  for (const file of new Set([...Object.keys(addedLines), ...Object.keys(removedLines)])) {
    if (isBinaryFile(root, file) || [addedLines[file], removedLines[file]].some((lines) => lines?.some((line) => line.includes("\0")))) {
      delete addedLines[file];
      delete addedLineNumbers[file];
      delete removedLines[file];
      delete removedLineNumbers[file];
      delete hunks[file];
    }
  }
  const moves = untrackedMoves(root, untracked, deleted);
  for (const file of untracked) {
    if (moves.has(file)) {
      delete removedLines[moves.get(file)];
      delete removedLineNumbers[moves.get(file)];
      pureRenames.add(file);
    } else {
      addedLines[file] = readUntracked(root, file);
    }
  }
  const paths = [...new Set([...tracked, ...untracked])].filter((file) => !isIddState(file)).sort();
  for (const lines of [addedLines, addedLineNumbers, removedLines, removedLineNumbers]) {
    for (const file of Object.keys(lines)) {
      if (!paths.includes(file)) delete lines[file];
    }
  }
  const sources = readSources(root, paths.filter((file) => !pureRenames.has(file)));
  for (const [file, source] of Object.entries(sources)) {
    const base = hunks[file] ? baseLines(source.lines, hunks[file]) : null;
    if (base) source.base = base;
  }
  return { paths, addedLines, addedLineNumbers, removedLines, removedLineNumbers, sources };
}

// What to do when there is no project to work in (E4.8): IDD needs a git work
// tree, and the router sends a system fix or a loose script to direct work.
const NO_REPO_HOW =
  "IDD works only inside a project, a git work tree. For a system fix or a loose script, work directly without IDD. " +
  "To build or change a project, set up its repository first: git init -b main here or in a new project folder, " +
  "and with existing code commit a baseline once the user approves it; then open the change again.";
const NO_GIT_HOW = "git is not installed or not on PATH. For a system fix, work directly without IDD; to build a project, install git first.";

function requireWorkTree(root) {
  try {
    git(root, ["rev-parse", "--is-inside-work-tree"]);
  } catch (error) {
    if (error.code === "ENOENT") throw new IddWorkspaceError("git-not-found", "git is not installed or not on PATH", NO_GIT_HOW);
    throw new IddWorkspaceError("not-a-git-repo", `${root} is not inside a git work tree`, NO_REPO_HOW);
  }
}

function tryHead(root) {
  try {
    return git(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]).trim() || null;
  } catch {
    return null;
  }
}

/** The commit a change starts from: HEAD, or null outside git or before the first commit. */
function readHead(root) {
  try {
    requireWorkTree(root);
  } catch {
    return null;
  }
  return tryHead(root);
}

// The tree `git hash-object -t tree /dev/null` names: what a repository
// without commits is compared against.
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

/**
 * Digest of the working tree a run executed on (REQ-idd-014): HEAD, the binary
 * diff of tracked files against it and the content of every untracked file.
 * The changes and the archive under idd/, the review receipts and the turn
 * count never count; idd/config.yaml does (E1.64).
 */
function readTreeFingerprint(root) {
  requireWorkTree(root);
  const head = tryHead(root);
  const hash = crypto.createHash("sha256");
  hash.update(`head\0${head ?? "none"}\0`);
  hash.update(git(root, ["diff", "--binary", "--no-color", "--no-ext-diff", "--no-renames", head ?? EMPTY_TREE, "--", ".", ...OWN_EXCLUDES]));
  const untracked = nulList(git(root, ["ls-files", "--others", "--exclude-standard", "-z", "--", ".", ...OWN_EXCLUDES]))
    .map(normalizePath)
    .sort();
  for (const file of untracked) {
    const full = path.join(root, file);
    const link = fs.lstatSync(full).isSymbolicLink();
    const content = link ? fs.readlinkSync(full) : fs.readFileSync(full);
    const kind = link ? "untracked-symlink" : "untracked";
    hash.update(`\0${kind}\0${file}\0${crypto.createHash("sha256").update(content).digest("hex")}`);
  }
  return `sha256:${hash.digest("hex")}`;
}

/**
 * idd/config.yaml as the change's `base` declared it (B7, E1.53): the empty
 * configuration before the first commit, without the file or when it cannot
 * be parsed.
 */
function readBaseConfig(root, base) {
  const none = parseIddConfig("");
  if (!base || base === EMPTY_TREE) return none;
  let text;
  try {
    text = git(root, ["show", `${base}:./${CONFIG_FILE}`]);
  } catch {
    return none;
  }
  try {
    return parseIddConfig(text);
  } catch {
    return none;
  }
}

/** Identity for a check run: the source tree plus the effective verifier list. */
function readCheckFingerprints(root, checks = parseIddConfig(readIddConfig(root) ?? "").checks) {
  const tree = readTreeFingerprint(root);
  const hash = crypto.createHash("sha256");
  hash.update(`check-tree\0${tree}\0${JSON.stringify(checks)}`);
  return { tree, checkTree: `sha256:${hash.digest("hex")}` };
}

function readCheckTreeFingerprint(root, checks) {
  return readCheckFingerprints(root, checks).checkTree;
}

/**
 * The working tree as a git tree object (REQ-idd-016): tracked and untracked
 * files, never ignored ones, the changes and the archive under idd/, the
 * review receipts nor the turn count. A throwaway index keeps the real index
 * untouched; the tree lands in the object store, so a later diff can compare
 * the reviewed candidate with the current tree. With `state`, the changes and
 * the archive under idd/ stay in it: the tree a commit of the whole working
 * tree records, which `git rev-parse HEAD^{tree}` prints (REQ-idd-017).
 */
function snapshotTree(root, { state = false } = {}) {
  requireWorkTree(root);
  const head = tryHead(root);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-index-"));
  const env = { GIT_INDEX_FILE: path.join(dir, "index") };
  try {
    git(root, head ? ["read-tree", head] : ["read-tree", "--empty"], { env });
    git(root, ["add", "-A", "--", "."], { env });
    // The changes under idd/, the receipts and the turn count go back to their
    // HEAD state in the throwaway index instead of with an exclude pathspec,
    // which git refuses when a global gitignore ignores idd/.
    const own = [...(state ? [] : [`:(glob)${CHANGE_ROOT}/*/**`]), RECEIPTS_DIR, TURNS_FILE];
    git(root, head ? ["reset", "-q", head, "--", ...own] : ["rm", "--cached", "-r", "-q", "--ignore-unmatch", "--", ...own], { env });
    return git(root, ["write-tree"], { env }).trim();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The tree of a commit, or the empty tree for a change opened without one. */
function commitTree(root, commit) {
  if (!commit) return EMPTY_TREE;
  try {
    return git(root, ["rev-parse", "--verify", "--quiet", `${commit}^{tree}`]).trim();
  } catch {
    throw new IddWorkspaceError("unknown-base", `unknown diff base: ${commit}`);
  }
}

/**
 * What moving the base of a change from `base` to the revision `rev` leaves
 * out of its diff (REQ-idd-014): the commit `rev` names, the count of commits
 * in between, the paths they change and the changes they archive. `rev` must
 * descend from `base` and be HEAD or one of its ancestors, so the diff only
 * narrows and never reads a commit outside the branch.
 */
function readBaseMove(root, base, rev) {
  requireWorkTree(root);
  const unknown = () => new IddWorkspaceError("unknown-base", `unknown base: ${JSON.stringify(rev)}`);
  // A leading dash would turn the revision into a git option.
  if (typeof rev !== "string" || rev === "" || rev.startsWith("-")) throw unknown();
  let to;
  try {
    to = git(root, ["rev-parse", "--verify", "--quiet", `${rev}^{commit}`]).trim();
  } catch {
    throw unknown();
  }
  if (to === base) return { to, commits: 0, paths: [], archived: [] };
  const within = (ancestor, commit) => {
    try {
      git(root, ["merge-base", "--is-ancestor", ancestor, commit]);
      return true;
    } catch {
      return false;
    }
  };
  if (!within(base, to)) {
    throw new IddWorkspaceError("base-not-descendant", `${rev} does not descend from the change's base ${base.slice(0, 12)}`);
  }
  const head = tryHead(root);
  if (!head || !within(to, head)) throw new IddWorkspaceError("base-not-descendant", `${rev} is neither HEAD nor one of its ancestors`);
  const changed = (...filter) => nulList(git(root, ["diff", "--relative", "--name-only", "--no-renames", "-z", ...filter, base, to, "--"])).map(normalizePath);
  // The archive a close adds: idd/archive/<name>/state.yaml.
  const archiveOf = (file) => {
    const [name, state, ...rest] = file.startsWith(`${ARCHIVE_ROOT}/`) ? file.slice(ARCHIVE_ROOT.length + 1).split("/") : [];
    return state === STATE_FILE && rest.length === 0 ? [name] : [];
  };
  return {
    to,
    commits: Number(git(root, ["rev-list", "--count", `${base}..${to}`]).trim()),
    paths: changed().filter((file) => !isIddState(file)).sort(),
    archived: changed("--diff-filter=A").flatMap(archiveOf).sort(),
  };
}

// Exact Git names, including both ends of a move and mode-only changes.
function workerOutside(root, { groups, unit, tree }) {
  const allowed = new Set(groups[unit - 1]);
  const current = snapshotTree(root);
  const names = git(root, ["diff", "--no-renames", "--name-only", "-z", tree, current, "--"]);
  return nulList(names).filter(file => !allowed.has(file));
}

/** Path → blob id of every file in a tree. */
function treeBlobs(root, tree) {
  const blobs = new Map();
  for (const entry of nulList(git(root, ["ls-tree", "-r", "-z", tree]))) {
    const match = /^\d+ \w+ ([0-9a-f]+)\t(.*)$/s.exec(entry);
    if (match) blobs.set(normalizePath(match[2]), match[1]);
  }
  return blobs;
}

/**
 * The line count of a path in the first of the trees that holds it, or null
 * when none does. An empty file has the one line an editor shows.
 */
function treeLineCounter(root, trees) {
  const blobs = trees.map((tree) => treeBlobs(root, tree));
  return (file) => {
    const id = blobs.map((entries) => entries.get(file)).find(Boolean);
    if (!id) return null;
    const text = git(root, ["cat-file", "blob", id]);
    return text === "" ? 1 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  };
}

/**
 * The fitness functions at a change's base commit (E3.3, REQ-idd-022), never
 * the working tree, so the change cannot weaken them: each ADR directly under
 * docs/architecture/decisions/ with its status, its `Check:` commands and its
 * Fitness function prose, and each quality scenario of a v2 knowledge map that
 * declares `fitness`. A base that cannot be read, or a knowledge map that does
 * not parse, is a warning; a v1 map declares none.
 */
function readFitnessSources(root, base) {
  const adrs = new Map();
  const scenarios = new Map();
  const warnings = [];
  const result = { sources: { adrs, scenarios }, warnings };
  if (!base || base.startsWith("-")) {
    warnings.push("no fitness check runs: the change has no base commit to read them from");
    return result;
  }
  let entries;
  try {
    git(root, ["rev-parse", "--verify", "--quiet", `${base}^{commit}`]);
    entries = nulList(git(root, ["ls-tree", "-r", "-z", base, "--", DECISIONS_ROOT, MAP_RELATIVE]));
  } catch {
    warnings.push(`no fitness check runs: the change's base ${base} cannot be read`);
    return result;
  }
  const blobs = new Map();
  for (const entry of entries) {
    const match = /^\d+ blob ([0-9a-f]+)\t(.*)$/s.exec(entry);
    if (match) blobs.set(normalizePath(match[2]), match[1]);
  }
  const blob = (id) => git(root, ["cat-file", "blob", id]);
  const decisions = [...blobs.keys()].filter((file) => file.startsWith(`${DECISIONS_ROOT}/`) && file.endsWith(".md") && !file.slice(DECISIONS_ROOT.length + 1).includes("/"));
  for (const file of decisions.sort()) {
    const text = blob(blobs.get(file));
    const record = parseAdrMarkdown(text);
    if (!record.id || adrs.has(record.id)) continue;
    adrs.set(record.id, { path: file, status: record.status ?? null, checks: parseFitnessChecks(text), fitness: record.fitness_function ?? null });
  }
  if (!blobs.has(MAP_RELATIVE)) return result;
  let map;
  try {
    map = JSON.parse(blob(blobs.get(MAP_RELATIVE)));
  } catch (error) {
    warnings.push(`no quality scenario fitness: ${MAP_RELATIVE} at the base is not JSON text (valid YAML 1.2): ${error.message}`);
    return result;
  }
  if (map?.schema !== "ospec-knowledge-map/v2") return result;
  for (const scenario of map.quality_scenarios || []) {
    if (typeof scenario?.id !== "string" || !scenario.fitness || scenarios.has(scenario.id)) continue;
    const checks = Array.isArray(scenario.fitness.checks) ? scenario.fitness.checks.filter((command) => typeof command === "string" && command.trim() !== "") : [];
    const description = typeof scenario.fitness.description === "string" && scenario.fitness.description.trim() !== "" ? scenario.fitness.description : null;
    scenarios.set(scenario.id, { path: MAP_RELATIVE, checks, description });
  }
  return result;
}

// The test side of a counterproof (E1.48): the tests of the diff and the test
// data beside them. Every other path stays as the change's base holds it.
const TEST_DATA = /(?:^|\/)(?:testdata|__snapshots__|fixtures|__fixtures__)\//i;
// Ignored dependency directories a counterproof copies in from the project, so
// a missing install never stands for a red: Node, Python virtualenvs, tox and
// nox, PHP, Go and Ruby vendoring, Elixir, Dart, CocoaPods and Bower. Build
// outputs (dist, build, target, _build) hold the candidate's product and are
// never copied.
const DEPENDENCY_DIRS = Object.freeze(["node_modules", ".venv", "venv", ".tox", ".nox", "vendor", "deps", ".dart_tool", "Pods", "bower_components"]);

/** The paths of the diff a counterproof takes from the working tree. */
function counterproofPaths(diff) {
  return (diff.paths || []).filter((file) => isTestPath(file) || TEST_DATA.test(file));
}

// A document the project declares as its product (E1.65): one of its
// contracts.documents, or a path one of its own impact patterns derives a
// signal from. The default patterns declare nothing.
function isDeclaredProduct(file, { impact, patterns, contracts } = {}) {
  if (classifyContractPaths([file], { documents: contracts?.documents || [], tests: [] }).documents.length > 0) return true;
  return Boolean(patterns) && matchesDeclaredImpact(file, impact, patterns);
}

// CI configuration (E1.127): what a CI service reads from the repository
// root, never what the tests run locally. Code under it stays product.
const CI_CONFIG = /^(?:\.github\/(?:workflows|actions)\/|\.github\/dependabot\.ya?ml$|\.gitlab-ci\.yml$|\.circleci\/|azure-pipelines\.yml$|bitbucket-pipelines\.yml$|Jenkinsfile$)/;

/**
 * Whether the diff changes only tests, test data, documentation and CI
 * configuration: on the base, a counterproof would run the candidate's own
 * product. `context` is the project context, whose declared documents and CI
 * paths are product.
 */
function changesNoProduct(diff, context) {
  const tests = new Set(counterproofPaths(diff));
  const noProduct = (file) => {
    const kind = classifyPath(file);
    return (kind === "docs" || (kind !== "product" && CI_CONFIG.test(file))) && !isDeclaredProduct(file, context);
  };
  return tests.size > 0 && (diff.paths || []).every((file) => tests.has(file) || noProduct(file));
}

/**
 * Digest of what a counterproof puts on the base: each path's content, the
 * target of a symlink, or its absence where the diff deletes it.
 */
function counterproofMount(root, paths) {
  const hash = crypto.createHash("sha256");
  for (const file of [...paths].sort()) {
    const full = path.join(root, file);
    let entry = "deleted";
    try {
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) entry = `symlink\0${fs.readlinkSync(full)}`;
      else if (stat.isFile()) entry = `file\0${crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex")}`;
      else entry = "other";
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    hash.update(`${file}\0${entry}\0`);
  }
  return `sha256:${hash.digest("hex")}`;
}

function isIgnored(top, full) {
  try {
    git(top, ["check-ignore", "-q", "--", full]);
    return true;
  } catch {
    return false;
  }
}

// A copy of an ignored dependency directory for a counterproof (#518): a
// command that reinstalls or caches in the worktree never writes in the
// project's. A file is cloned where the file system can and copied where not.
// A link keeps its target, except an absolute one into the repository, which
// points to the same path in `tree`, so a workspace package is the base's too.
// On Windows a link to a directory is a junction, which needs no privilege;
// pnpm makes its links junctions there. The files through which Python finds
// an editable install or its interpreter are rewritten the same way (#523).
function copyDependencies(source, target, context, place = null) {
  fs.mkdirSync(target);
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isSymbolicLink()) copyLink(from, to, context);
    else if (entry.isDirectory()) copyDependencies(from, to, context, pythonPlace(source, entry.name));
    else if (entry.isFile()) {
      fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE);
      if (place && PYTHON_PATH_FILES[place](entry.name)) rebaseFileContent(to, place, context);
    }
  }
}

// Where Python keeps absolute paths in files (#523): the top level of a
// site-packages, whose .pth and .egg-link files and editable finders
// (setuptools, hatchling, pdm) name the project's code, and the scripts of a
// virtualenv, whose shebang names its interpreter. The .exe launchers of
// Windows hold that path inside the binary and stay as they are.
const PYTHON_PATH_FILES = Object.freeze({
  "site-packages": (name) => /\.(?:pth|egg-link|py)$/.test(name),
  scripts: () => true,
});

function pythonPlace(parent, name) {
  if (name === "site-packages") return "site-packages";
  if ((name === "bin" || name === "Scripts") && fs.existsSync(path.join(parent, "pyvenv.cfg"))) return "scripts";
  return null;
}

// Each whole repository path in a copied file, in any spelling of `tops`,
// replaced by the same path in `tree`. The bytes are read as latin1, so the
// encoding and the line endings of the file stay; a script without a shebang
// is left as it is.
function rebaseFileContent(file, place, { rebaseText }) {
  const bytes = fs.readFileSync(file);
  if (place === "scripts" && !(bytes[0] === 0x23 && bytes[1] === 0x21)) return;
  const text = bytes.toString("latin1");
  const rebased = rebaseText(text);
  if (rebased !== text) fs.writeFileSync(file, Buffer.from(rebased, "latin1"));
}

/**
 * A function that replaces each whole path into the repository in a latin1
 * text by the same path in `tree`: each spelling of `tops`, and on Windows
 * with forward slashes and with the doubled backslashes of a Python literal,
 * whatever their case. A path only matches whole: `/repo` never matches in
 * `/repo2` nor in `/mnt/repo`.
 */
function repositoryTextRebaser(tops, tree) {
  const windows = process.platform === "win32";
  const latin = (text) => Buffer.from(text, "utf8").toString("latin1");
  const fold = (text) => (windows ? text.toLowerCase() : text);
  const forms = new Map();
  for (const top of tops) {
    const pairs = windows
      ? [
          [top.replace(/\//g, "\\"), tree],
          [top.replace(/\\/g, "/"), tree.replace(/\\/g, "/")],
          [top.replace(/[\\/]/g, "\\\\"), tree.replace(/\\/g, "\\\\")],
        ]
      : [[top, tree]];
    for (const [from, to] of pairs) forms.set(fold(latin(from)), latin(to));
  }
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const alternatives = [...forms.keys()].sort((left, right) => right.length - left.length).map(escape);
  const name = "\\w.~\\x80-\\xff-";
  const pattern = new RegExp(`(?<![${name}])(?:${alternatives.join("|")})(?![${name}])`, windows ? "gi" : "g");
  return (text) => text.replace(pattern, (match) => forms.get(fold(match)));
}

// The environment variables whose entries a counterproof command resolves
// paths through (#523): an activated virtualenv puts the project's on PATH.
const ENV_PATH_LISTS = Object.freeze(["PATH", "VIRTUAL_ENV", "PYTHONPATH"]);

/**
 * `env` with each absolute entry of PATH, VIRTUAL_ENV and PYTHONPATH that
 * points into the repository pointing to the same path in `tree`, the way an
 * absolute link does; every other variable and entry stays.
 */
function rebaseEnvironment(env, context) {
  const result = { ...env };
  for (const key of Object.keys(result)) {
    if (!ENV_PATH_LISTS.includes(process.platform === "win32" ? key.toUpperCase() : key)) continue;
    result[key] = String(result[key])
      .split(path.delimiter)
      .map((entry) => (path.isAbsolute(entry) ? rebaseIntoTree(entry, entry, context) : entry))
      .join(path.delimiter);
  }
  return result;
}

// The same path in `tree` for an absolute link target inside the repository
// (`tops`, as spelled and resolved), read as written or resolved: macOS spells
// its temporary directory both ways. Any other target stays.
function rebaseIntoTree(target, link, { tops, tree }) {
  const spellings = [target];
  try {
    spellings.push(fs.realpathSync(link));
  } catch {
    // A dangling link keeps its target.
  }
  for (const spelling of spellings) {
    for (const top of tops) {
      const inside = path.relative(top, spelling);
      if (inside !== ".." && !inside.startsWith(`..${path.sep}`) && !path.isAbsolute(inside)) return path.join(tree, inside);
    }
  }
  return target;
}

function copyLink(from, to, { tops, tree }) {
  let target = fs.readlinkSync(from);
  if (path.isAbsolute(target)) target = rebaseIntoTree(target, from, { tops, tree });
  if (process.platform === "win32" && fs.statSync(from, { throwIfNoEntry: false })?.isDirectory()) {
    fs.symlinkSync(path.resolve(path.dirname(to), target), to, "junction");
  } else {
    fs.symlinkSync(target, to);
  }
}

/**
 * A temporary worktree of `base` for a counterproof (E1.48): the counterproof
 * paths as the working tree holds them, absent where the diff deletes them,
 * and a copy of the ignored dependency directories of the project and of the
 * repository root (#518). No hook runs and no LFS object is downloaded. `cwd`
 * is the project root inside it; `mask` lists the paths of the worktree, which
 * runCommand masks in every spelling a command may print them so that two
 * worktrees compare;
 * `env` is `env` with its repository paths pointing into the worktree (#523);
 * `remove` deletes it, never following a link, and unregisters only that worktree.
 */
function mountCounterproof(root, { base, paths, env = process.env }) {
  requireWorkTree(root);
  if (typeof base !== "string" || base === "" || base.startsWith("-")) {
    throw new IddWorkspaceError("counterproof-unmounted", `unknown counterproof base: ${JSON.stringify(base)}`);
  }
  const top = git(root, ["rev-parse", "--show-toplevel"]).trim();
  const prefix = git(root, ["rev-parse", "--show-prefix"]).trim();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-counterproof-"));
  const tree = path.join(dir, "tree");
  // Remember Git's absolute path before removing the temporary directory
  // (on macOS, the spelling of the temporary root can include a symlink).
  const registered = path.join(fs.realpathSync(dir), "tree");
  const hooks = path.join(dir, "hooks");
  const remove = () => {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    try {
      // The private files are gone, so removal needs no force even after
      // tests changed tracked files or created untracked output.
      git(top, ["-c", `core.hooksPath=${hooks}`, "worktree", "remove", "--", registered]);
    } catch {
      // A failed add may have left no entry. Never prune other worktrees.
    }
  };
  try {
    fs.mkdirSync(hooks);
    git(top, ["-c", `core.hooksPath=${hooks}`, "-c", "core.longpaths=true", "worktree", "add", "--detach", tree, base], { env: { GIT_LFS_SKIP_SMUDGE: "1" } });
    // A project root the base lacks still runs the command, against nothing.
    const cwd = path.join(tree, prefix);
    fs.mkdirSync(cwd, { recursive: true });
    for (const file of paths) {
      const from = path.join(root, file);
      const to = path.join(cwd, file);
      fs.rmSync(to, { recursive: true, force: true });
      let stat = null;
      try {
        stat = fs.lstatSync(from);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      if (!stat || !(stat.isFile() || stat.isSymbolicLink())) continue;
      fs.mkdirSync(path.dirname(to), { recursive: true });
      if (stat.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), to);
      else fs.copyFileSync(from, to);
    }
    // The repository as git spells it, resolved, and as the project root spells
    // it: macOS spells its temporary directory both ways.
    const spelled = path.resolve(root, ...prefix.split("/").filter(Boolean).map(() => ".."));
    const tops = [...new Set([top, fs.realpathSync(top), spelled])];
    const context = { tops, tree, rebaseText: repositoryTextRebaser(tops, tree) };
    const places = [[root, cwd], [top, tree]];
    for (const [from, to] of places) {
      for (const name of DEPENDENCY_DIRS) {
        const source = path.join(from, name);
        const target = path.join(to, name);
        if (!fs.statSync(source, { throwIfNoEntry: false })?.isDirectory() || fs.lstatSync(target, { throwIfNoEntry: false })) continue;
        if (!isIgnored(top, source)) continue;
        copyDependencies(source, target, context);
      }
    }
    const realTree = fs.realpathSync(tree);
    const mask = [...new Set([tree, realTree])];
    return { cwd, mask, env: rebaseEnvironment(env, context), remove };
  } catch (error) {
    remove();
    const detail = String(error.stderr || error.message || error).trim().split("\n")[0];
    throw new IddWorkspaceError("counterproof-unmounted", `the base ${base.slice(0, 12)} cannot be mounted: ${detail}`);
  }
}

/** Changed paths between two trees with their added and deleted line counts. */
function treeNumstat(root, from, to) {
  const fields = nulList(git(root, ["diff-tree", "-r", "--no-renames", "--numstat", "-z", from, to]));
  const changes = [];
  for (const field of fields) {
    const match = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(field);
    if (!match) continue;
    const file = normalizePath(match[3]);
    if (isIddState(file)) continue;
    changes.push({ path: file, added: match[1] === "-" ? 0 : Number(match[1]), deleted: match[2] === "-" ? 0 : Number(match[2]) });
  }
  return changes.sort((left, right) => (left.path < right.path ? -1 : 1));
}

module.exports = {
  DEPENDENCY_DIRS,
  EMPTY_TREE,
  GIT_MAX_BUFFER,
  IddWorkspaceError,
  changesNoProduct,
  checkDeliveryOrder,
  commitTree,
  counterproofMount,
  counterproofPaths,
  mountCounterproof,
  readArchitecture,
  readBaseConfig,
  readCheckFingerprints,
  readCheckTreeFingerprint,
  readComponentMap,
  readDecisionRecords,
  readFitnessSources,
  readGitDiff,
  readBaseMove,
  readHead,
  readIddConfig,
  readKnowledgeSources,
  readProjectConfig,
  readProjectContext,
  readProjectFiles,
  readTreeFingerprint,
  requireWorkTree,
  snapshotTree,
  treeBlobs,
  treeLineCounter,
  treeNumstat,
  workerOutside,
};
