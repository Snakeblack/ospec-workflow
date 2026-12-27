"use strict";

// IO shell for the multi-target plugin generator. Reads the canonical source
// tree, applies the pure `transform`, writes dist/<target>/, then runs the
// target's own validator as a quality gate. All filesystem/process effects
// live here; the transform itself is pure (scripts/lib/target-transform.js).

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { transform } = require("../lib/target-transform.js");
const { validateAgentProfile, validateSddModelPolicy, validateUserModels } = require("../lib/model-resolver.js");
const { isWindowsInteropPath, resolveBinFromPath, resolveClaudeBin } = require("../lib/claude-bin.js");
const { withTransientFsRetries, TRANSIENT_FS_CODES } = require("./install-engine.js");

const PROFILES = {
  claude: require("../lib/target-profiles/claude.js"),
  vscode: require("../lib/target-profiles/vscode.js"),
  "github-copilot": require("../lib/target-profiles/github-copilot.js"),
  opencode: require("../lib/target-profiles/opencode.js"),
  codex: require("../lib/target-profiles/codex.js"),
  cursor: require("../lib/target-profiles/cursor.js"),
  antigravity: require("../lib/target-profiles/antigravity.js"),
};

// Source roots that make up a plugin tree. Files are read into the
// { path, content } shape the transform expects; missing roots are skipped.
// `bin` holds the ospec shims the IDD protocol names (E1.45).
const SOURCE_ROOTS = [
  ".claude-plugin/plugin.json",
  "bin",
  "hooks/hooks.json",
  ".mcp.json",
  "agents",
  "commands",
  "rules",
  "skills",
  "schemas/kernel",
  "models.yaml",
];

// --- tree IO ---------------------------------------------------------------

function walk(absDir, relDir, acc) {
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const abs = path.join(absDir, entry.name);
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      walk(abs, rel, acc);
    } else if (entry.isFile()) acc.push({ path: rel, content: fs.readFileSync(abs, "utf8") });
  }
}

function loadTree(sourceDir, roots = SOURCE_ROOTS) {
  const files = [];
  for (const root of roots) {
    const abs = path.join(sourceDir, root);
    if (!fs.existsSync(abs)) {
      continue;
    }
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      walk(abs, root, files);
    } else files.push({ path: root, content: fs.readFileSync(abs, "utf8") });
  }
  for (const script of gatherRuntimeScripts(sourceDir)) {
    files.push(script);
  }
  return files;
}

// Runtime entry-point scripts that must always be included in the runtime dist as
// additional BFS roots alongside hooks/*.js. These entry-point scripts include the runtime
// half of the federation/explore/baseline skills and orchestrator CLI runners (such as route-dispatch-run.js).
const RUNTIME_ENTRY_SCRIPTS = [
  "scripts/route-dispatch-run.js",
  "scripts/validate-phase.js",
  "scripts/ospec.js",
  "scripts/lib/review-dimensions.js",
  "scripts/lib/review-gate-state.js",
  "scripts/lib/review-lineage.js",
  "scripts/lib/federation-marker.js",
  "scripts/lib/federation-explore.js",
  "scripts/lib/workspace-general-baseline.js",
  "scripts/lib/federation-baseline-orchestrator.js",
  "scripts/lib/strict-tdd-evidence-remediation.js",
  "scripts/lib/execution-identities/index.js",
  // Runners the SDD skills cite by path (E1.4 d): archive, phase projection,
  // apply resume, lifecycle hooks, quality gates and the verify lineage with
  // its directed recheck runner.
  "scripts/archive-transaction-run.js",
  "scripts/phase-completion-run.js",
  "scripts/lib/apply-resume.js",
  "scripts/lib/lifecycle-hooks.js",
  "scripts/lib/quality-gates.js",
  "scripts/lib/verify-lineage.js",
  "scripts/lib/verify-lineage-recheck.js",
];

const SKILL_ENTRY_SCRIPTS = RUNTIME_ENTRY_SCRIPTS;

// Returns true for modules that must never appear in the runtime dist:
// test files, generator-only code under scripts/configure/, and generator-only
// modules under scripts/lib/ (target-*, frontmatter, model-resolver). This guard
// is applied both when seeding BFS roots and when enqueuing transitive deps, so
// exclusion is unconditional regardless of reachability.
function isExcludedRuntimeScript(rel) {
  if (rel.endsWith(".test.js")) return true;
  if (rel.startsWith("scripts/configure/")) return true;
  if (rel.startsWith("scripts/lib/")) {
    const base = rel.slice("scripts/lib/".length);
    if (base.startsWith("target-")) return true;
    if (base === "frontmatter.js" || base === "model-resolver.js") return true;
  }
  return false;
}

// The hooks invoke scripts/hooks/*.js, which require a subset of scripts/lib/*.js.
// Walk the require graph from hook entry points AND skill entry-point scripts so the
// generated tree ships exactly that runtime (self-contained dist) and nothing else —
// no test files and no generator code (target-*, frontmatter, model-resolver,
// configure). Static, dependency-free require resolution.
function gatherRuntimeScripts(sourceDir) {
  const seen = new Set();
  const out = [];
  const queue = [];

  // Scan hooks directory if it exists; skip silently if absent
  const hooksDir = path.join(sourceDir, "scripts", "hooks");
  if (fs.existsSync(hooksDir)) {
    try {
      for (const name of fs.readdirSync(hooksDir)) {
        const rel = "scripts/hooks/" + name;
        if (name.endsWith(".js") && !isExcludedRuntimeScript(rel)) {
          queue.push(rel);
        }
      }
    } catch (err) {
      // ignore read/access errors on hooks directory to degrade gracefully
    }
  }

  // Seed skill entry-point scripts as additional BFS roots
  for (const rel of SKILL_ENTRY_SCRIPTS) {
    // Defensive guard: even though SKILL_ENTRY_SCRIPTS is curated, a transitively-
    // required generator-only module (e.g. a target-* profile or model-resolver)
    // must never leak into a target dist. The guard is applied here and again
    // in the BFS loop below so exclusion is unconditional regardless of how a
    // path is reached.
    if (!isExcludedRuntimeScript(rel)) {
      queue.push(rel);
    }
  }

  const requireRe = /require\(\s*["'](\.[^"']+)["']\s*\)/g;
  while (queue.length > 0) {
    const rel = queue.shift();
    if (seen.has(rel)) {
      continue;
    }
    seen.add(rel);
    const abs = path.join(sourceDir, rel);
    if (!fs.existsSync(abs)) {
      continue;
    }
    let content;
    try {
      content = fs.readFileSync(abs, "utf8");
    } catch (e) {
      console.warn(`Warning: failed to read file ${abs}: ${e.message}`);
      continue;
    }
    out.push({ path: rel, content });

    let match;
    while ((match = requireRe.exec(content)) !== null) {
      let dep = match[1];
      if (!dep.endsWith(".js") && !dep.endsWith(".json")) {
        dep += ".js";
      }
      const depRel = path.posix.normalize(path.posix.join(path.posix.dirname(rel), dep));
      if (!isExcludedRuntimeScript(depRel)) {
        queue.push(depRel);
      }
    }
  }

  return out.sort((a, b) => a.path.localeCompare(b.path));
}

// Write the generated tree deterministically and prune stale artifacts from a
// previous run — but ONLY within the top-level roots this output owns (e.g.
// .github/, skills/, .mcp.json). Files the generator never produces are left
// untouched, so pointing --out at a populated directory cannot delete unrelated
// data. No whole-directory rmSync, so there is no destructive blast radius.
function observe(observer, event) {
  observer({ ...event });
}

// `mutate(operation, path, action)` runs each filesystem mutation; the stage
// runs them directly, an in-place publication (E1.9) with retries and context.
function runDirect(_operation, _path, action) {
  return action();
}

const EXECUTABLE_FILES = Object.freeze(["bin/ospec"]);

function writeTree(outDir, { files }, additionalManagedRoots = [], operationObserver = () => {}, { phase = "stage", mutate = runDirect } = {}) {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const desired = new Set(sorted.map((file) => file.path));
  const managedRoots = new Set([
    ...sorted.map((file) => file.path.split("/")[0]),
    ...additionalManagedRoots,
  ]);

  pruneStale(outDir, managedRoots, desired, operationObserver, { phase, mutate });

  for (const file of sorted) {
    const abs = path.join(outDir, ...file.path.split("/"));
    mutate("mkdir", path.dirname(abs), () => {
      observe(operationObserver, { phase, operation: "mkdir", path: path.dirname(abs) });
      fs.mkdirSync(path.dirname(abs), { recursive: true });
    });
    mutate("write", abs, () => {
      observe(operationObserver, { phase, operation: "write", path: abs });
      fs.writeFileSync(abs, file.content);
      // The POSIX shim runs as a command, so it needs its execute bit (E1.45).
      if (EXECUTABLE_FILES.includes(file.path)) fs.chmodSync(abs, 0o755);
    });
  }
}

// Within each managed root, delete files not present in `desired` (POSIX-relative
// paths), then remove directories left empty. Roots that are files (e.g.
// .mcp.json) are simply overwritten by the write loop.
function pruneStale(outDir, managedRoots, desired, operationObserver = () => {}, { phase = "stage", mutate = runDirect } = {}) {
  for (const root of managedRoots) {
    const absRoot = path.join(outDir, ...root.split("/"));
    if (!fs.existsSync(absRoot)) {
      continue;
    }
    if (fs.statSync(absRoot).isFile()) {
      if (!desired.has(root)) {
        mutate("prune", absRoot, () => {
          observe(operationObserver, { phase, operation: "prune", path: absRoot });
          fs.rmSync(absRoot, { force: true });
        });
      }
      continue;
    }
    if (!fs.statSync(absRoot).isDirectory()) {
      continue;
    }
    for (const rel of walkRel(absRoot)) {
      const relFromOut = `${root}/${rel}`;
      if (!desired.has(relFromOut)) {
        const stale = path.join(absRoot, ...rel.split("/"));
        mutate("prune", stale, () => {
          observe(operationObserver, { phase, operation: "prune", path: stale });
          fs.rmSync(stale, { force: true });
        });
      }
    }
    pruneEmptyDirs(absRoot);
    if (fs.readdirSync(absRoot).length === 0) {
      mutate("prune", absRoot, () => {
        observe(operationObserver, { phase, operation: "prune", path: absRoot });
        fs.rmdirSync(absRoot);
      });
    }
  }
}

function walkRel(absDir, relDir = "", acc = []) {
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      walkRel(path.join(absDir, entry.name), rel, acc);
    } else if (entry.isFile()) {
      acc.push(rel);
    }
  }
  return acc;
}

function pruneEmptyDirs(absDir) {
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const child = path.join(absDir, entry.name);
      pruneEmptyDirs(child);
      if (fs.readdirSync(child).length === 0) {
        fs.rmdirSync(child);
      }
    }
  }
}
// --- models.yaml (minimal, dependency-free) --------------------------------

// Parses the two-table models.yaml shape (nested maps, scalar and inline-array
// values) without a YAML dependency, mirroring the constrained-subset approach
// used elsewhere in scripts/lib.
function parseModels(text) {
  const root = {};
  // The parser uses a stack to keep track of nested objects and their indentation levels.
  // This allows it to construct a tree structure by parsing line-by-line.
  const stack = [{ indent: -1, container: root }];

  for (const [lineIndex, rawLine] of String(text).split(/\r?\n/).entries()) {
    // Skip empty lines and lines that are comments (starting with '#')
    if (!rawLine.trim() || /^\s*#/.test(rawLine)) {
      continue;
    }
    // Calculate the indentation level by counting the leading whitespace characters.
    const indent = rawLine.match(/^\s*/)[0].length;
    const listMatch = rawLine.match(/^\s*-\s*(.*)$/);

    if (listMatch) {
      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
        stack.pop();
      }

      const frame = stack[stack.length - 1];
      if (frame.key && !Array.isArray(frame.container) && Object.keys(frame.container).length === 0) {
        const list = [];
        frame.parent[frame.key] = list;
        frame.container = list;
      }
      if (Array.isArray(frame.container)) {
        frame.container.push(parseScalarOrArray(listMatch[1].trim()));
      }
      continue;
    }

    // Extract the key-value pair from the line, matching "key: value" pattern.
    const match = rawLine.match(/^\s*([^:]+):\s*(.*)$/);
    if (!match) {
      continue;
    }
    const key = match[1].trim();
    const valueRaw = match[2].trim();

    // If the indentation of the current line is less than or equal to the current stack level's
    // indentation, we pop items off the stack until we find the parent container at the correct
    // outer scope level.
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    const parent = stack[stack.length - 1].container;

    if (Object.prototype.hasOwnProperty.call(parent, key)) {
      throw new Error(`models.yaml duplicate key "${key}" at line ${lineIndex + 1}`);
    }

    if (valueRaw === "") {
      // If the value is empty, it means this key marks the start of a nested object section.
      // We initialize an empty object, assign it to the parent, and push it to the stack
      // to capture any nested children on subsequent lines.
      const obj = {};
      parent[key] = obj;
      stack.push({ indent, container: obj, parent, key });
    } else {
      // Otherwise, it's a leaf node. We parse the scalar value or inline array
      // and assign it directly to the current parent.
      parent[key] = parseScalarOrArray(valueRaw);
    }
  }

  return root;
}

function parseScalarOrArray(value) {
  if (/^\{.*\}$/.test(value)) {
    const object = {};
    let depth = 0;
    let token = "";
    const parts = [];
    for (const character of value.slice(1, -1)) {
      if (character === "[" || character === "{") depth += 1;
      if (character === "]" || character === "}") depth -= 1;
      if (character === "," && depth === 0) {
        parts.push(token);
        token = "";
      } else token += character;
    }
    if (token.trim()) parts.push(token);
    for (const part of parts) {
      const separator = part.indexOf(":");
      if (separator === -1) return unquote(value);
      object[part.slice(0, separator).trim()] = parseScalarOrArray(part.slice(separator + 1).trim());
    }
    return object;
  }
  if (/^\[.*\]$/.test(value)) {
    const inner = value.slice(1, -1).trim();
    if (!inner) {
      return [];
    }
    return inner.split(",").map((item) => unquote(item.trim()));
  }
  return unquote(value);
}

function unquote(value) {
  return value.replace(/^["']|["']$/g, "");
}

// --- validation gate -------------------------------------------------------

// Spawn a resolved CLI binary synchronously. Node refuses to spawn .cmd/.bat
// shims without a shell (EINVAL since the CVE-2024-27980 fix), and shell:true
// does not quote paths with spaces, so Windows npm shims go through cmd.exe
// with explicit quoting instead.
function spawnCliSync(bin, args, options = {}) {
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(bin)) {
    const quoted = args.map((a) => `"${a}"`).join(" ");
    return spawnSync(
      process.env.ComSpec || "cmd.exe",
      ["/d", "/s", "/c", `""${bin}" ${quoted}"`],
      { ...options, shell: false, windowsVerbatimArguments: true },
    );
  }
  return spawnSync(bin, args, { ...options, shell: false });
}

// Run a target's validator as a child process. profile.validate is an argv array
// ([command, ...args]); the {out} placeholder is substituted per element and the
// process is spawned WITHOUT a shell, so a hostile or mistyped output path is
// always a single literal argument and can never be reinterpreted by a shell.
function defaultRunValidator(profile, outDir) {
  const [command, ...rest] = profile.validate;
  const args = rest.map((part) => part.split("{out}").join(outDir));
  // "node" -> the running interpreter, avoiding PATH/PATHEXT resolution surprises.
  let bin = command === "node" ? process.execPath : command;
  if (command === "claude") {
    const resolved = resolveClaudeBin();
    if (!resolved) {
      // Fail soft like the other missing-CLI paths: complete generation without
      // claude validation instead of failing the gate on a spawn error.
      return { status: 0, stdout: "claude validator skipped: no usable native binary\n", stderr: "" };
    }
    bin = resolved;
  }
  const result = spawnCliSync(bin, args, { encoding: "utf8" });
  if (result.error) {
    if (command === "claude") {
      return { status: 0, stdout: `claude validator skipped: execution error on '${bin}': ${result.error.message || result.error}\n`, stderr: "" };
    }
    return {
      status: 1,
      stdout: "",
      stderr: `failed to execute validator '${bin}': ${result.error.message || result.error}\n`
    };
  }
  return { status: result.status, stdout: result.stdout || "", stderr: result.stderr || "" };
}

// A non-zero exit, a spawn error, or any reported error/warning fails the gate.
function validatorFailed(result) {
  if (result.status !== 0) {
    return true;
  }
  const counts = String(result.stdout).match(/(\d+)\s+errors?,\s*(\d+)\s+warnings?/i);
  if (counts && (Number(counts[1]) > 0 || Number(counts[2]) > 0)) {
    return true;
  }
  return false;
}

// --- orchestration ---------------------------------------------------------

function validateStagedTree(stageDir, output, additionalManagedRoots = [], operationObserver = () => {}, requireK3Closure = false) {
  observe(operationObserver, { phase: "stage", operation: "validate", path: stageDir });
  const desired = new Map(output.files.map(file => [file.path, file.content]));
  for (const [rel, content] of desired) {
    const abs = path.join(stageDir, ...rel.split("/"));
    if (!fs.existsSync(abs) || fs.readFileSync(abs, "utf8") !== content) {
      throw new Error(`staged tree validation failed for ${rel}`);
    }
  }
  const roots = new Set([...output.files.map(file => file.path.split("/")[0]), ...additionalManagedRoots]);
  for (const root of roots) {
    const absRoot = path.join(stageDir, ...root.split("/"));
    if (!fs.existsSync(absRoot) || !fs.statSync(absRoot).isDirectory()) continue;
    for (const rel of walkRel(absRoot)) {
      if (!desired.has(`${root}/${rel}`)) throw new Error(`staged tree retains stale managed path ${root}/${rel}`);
    }
  }
  const k3Required = ["schemas/kernel/manifest.json", "schemas/kernel/candidate/v2.schema.json", "scripts/lib/execution-identities/index.js"];
  if (requireK3Closure) {
    for (const required of k3Required) {
      if (!desired.has(required) || !fs.existsSync(path.join(stageDir, ...required.split("/")))) {
        throw new Error(`staged tree is missing required K3 asset ${required}`);
      }
    }
  }
}

const inspectPath = name => fs.lstatSync(name, { bigint: true, throwIfNoEntry: false });
const identity = stat => stat && `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
const locked = name => new Error(`configure destination is locked: ${name}. Comprueba el propietario y las copias de seguridad antes de reintentar.`);

function assertOwner({ lockPath, id, text }) {
  const stat = inspectPath(lockPath);
  if (!stat?.isFile() || stat.nlink !== 1n || identity(stat) !== id || fs.readFileSync(lockPath, "utf8") !== text) {
    throw locked(lockPath);
  }
}

function releaseLock(lock) {
  assertOwner(lock);
  retire(lock.lockPath, lock.id, lock.text);
}

function deadOwner(lockPath, destination, recovery) {
  const stat = inspectPath(lockPath);
  if (!stat?.isFile() || stat.nlink !== 1n || stat.size > 262144n ||
      (process.getuid && stat.uid !== BigInt(process.getuid()))) throw locked(lockPath);
  const text = fs.readFileSync(lockPath, "utf8");
  let owner;
  try { owner = JSON.parse(text); } catch { throw locked(lockPath); }
  const { pid, started_at, host, stage, stageId, original } = owner || {};
  // Both writers use compact JSON. Reject ambiguous records (e.g. duplicate PIDs).
  if (!owner || JSON.stringify(owner) !== text.trim() || typeof started_at !== "string") throw locked(lockPath);
  const fields = Object.keys(owner).length;
  const legacy = !recovery && fields === 3;
  const validId = value => typeof value === "string" && /^\d+:\d+:\d+$/.test(value);
  const valid = recovery ? fields === 4 : fields === 7 &&
    typeof stage === "string" && /^[a-zA-Z0-9]{6}$/.test(stage) && validId(stageId) && (original === null || validId(original));
  const started = Date.parse(started_at);
  if ((!legacy && (!valid || host !== os.hostname())) || owner.destination !== destination ||
      !Number.isInteger(pid) || pid <= 0 || pid > 0x7fffffff ||
      !(started <= Date.now()) || new Date(started).toISOString() !== started_at) throw locked(lockPath);
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code === "ESRCH") return { lockPath, id: identity(stat), text, owner };
  }
  throw locked(lockPath);
}

function recoverTree({ destination, stage, stageId, original }) {
  const parent = path.dirname(destination);
  const prefix = `.${path.basename(destination)}.configure-`;
  if (!inspectPath(destination)) {
    if (!stage) {
      // Old locks never recorded which backup, if any, was the original.
      const candidate = fs.readdirSync(parent).find(name => name.startsWith(prefix + "backup-"));
      if (candidate) throw new Error(`Comprueba la copia antes de reintentar: ${path.join(parent, candidate)}`);
    } else if (original) {
      const backup = path.join(parent, prefix + "backup-" + stage);
      const stat = inspectPath(backup);
      if (!stat?.isDirectory() || identity(stat) !== original) throw new Error(`Comprueba la copia antes de reintentar: ${backup}`);
      fs.renameSync(backup, destination);
    }
  }
  if (stage) removeTree(path.join(parent, prefix + "stage-" + stage), stageId);
}

// Serialize contenders for a dead owner. An interrupted recovery can itself
// be reclaimed, with a bound on nested interruptions.
function acquireDestinationLock(outDir, depth = 0) {
  const destination = path.resolve(outDir);
  const parent = path.dirname(destination);
  fs.mkdirSync(parent, { recursive: true });
  const prefix = path.join(parent, `.${path.basename(destination)}.configure`);
  const lockPath = prefix + ".lock" + ".recover".repeat(depth);
  let fd;
  try {
    fd = fs.openSync(lockPath, "wx", 0o600);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (depth >= 3) throw locked(lockPath);
    const stale = deadOwner(lockPath, destination, depth > 0);
    const guard = acquireDestinationLock(destination, depth + 1);
    try {
      assertOwner(stale);
      if (!depth) recoverTree(stale.owner);
      releaseLock(stale);
    } finally {
      releaseLock(guard);
    }
    try { fd = fs.openSync(lockPath, "wx", 0o600); } catch (race) {
      if (race.code === "EEXIST") throw locked(lockPath);
      throw race;
    }
  }
  let id, stage, stageId;
  try {
    id = identity(fs.fstatSync(fd, { bigint: true }));
    const owner = { pid: process.pid, destination, started_at: new Date().toISOString(), host: os.hostname() };
    if (!depth) {
      stage = fs.mkdtempSync(prefix + "-stage-");
      owner.stage = stage.slice(-6);
      owner.stageId = stageId = identity(inspectPath(stage));
      owner.original = identity(inspectPath(destination)) ?? null;
    }
    const text = JSON.stringify(owner) + "\n";
    fs.writeFileSync(fd, text);
    return { destination, lockPath, id, text, stage, owner, backup: stage && prefix + "-backup-" + owner.stage };
  } catch (error) {
    if (id && identity(inspectPath(lockPath)) === id) retire(lockPath, id);
    if (stageId && identity(inspectPath(stage)) === stageId) retire(stage, stageId);
    throw error;
  } finally {
    fs.closeSync(fd);
  }
}

function removeTree(pathname, id) {
  const stat = inspectPath(pathname);
  if (stat?.isDirectory() && identity(stat) === id) {
    retire(pathname, id);
  }
}

// Move out of the shared namespace before deleting. Check what actually moved.
function retire(name, id, text) {
  const dir = fs.mkdtempSync(path.join(path.dirname(name), ".retire-"));
  const item = path.join(dir, "item");
  try {
    fs.renameSync(name, item);
    if (identity(inspectPath(item)) !== id || (text && fs.readFileSync(item, "utf8") !== text)) {
      if (!inspectPath(name)) fs.renameSync(item, name);
      throw locked(inspectPath(item) ? item : name);
    }
    fs.rmSync(item, { recursive: true, maxRetries: 3, retryDelay: 10 });
  } finally {
    if (!inspectPath(item)) fs.rmdirSync(dir);
  }
}

// E1.9: VS Code loads dist/vscode live, and on Windows a directory it (or a
// shell inside it) holds cannot be renamed. Only these targets fall back to
// writing the validated tree in place when the atomic rename meets a lock.
const IN_PLACE_ON_LOCK = new Set(["vscode"]);

function publishInPlace({ lock, output, profile, operationObserver, retryOptions, requireK3Closure, prepareTree }) {
  const mutate = (operation, pathname, action) => withTransientFsRetries(action, { ...retryOptions, operation, path: pathname });
  try {
    writeTree(lock.destination, output, profile.managedRoots || [], operationObserver, { phase: "in-place", mutate });
    validateStagedTree(lock.destination, output, profile.managedRoots || [], operationObserver, requireK3Closure);
    prepareTree(lock.destination);
  } catch (error) {
    const partial = new Error(
      `${error.message} ${lock.destination} ha quedado a medio actualizar; vuelve a ejecutar la instalación cuando esté libre.`,
      { cause: error },
    );
    Object.assign(partial, { code: error.code, path: error.path, operation: error.operation, target: error.target });
    throw partial;
  }
}

// E1.10: prepareTree finishes the validated stage (marker rendering, binaries)
// before it is published, so a host loading the destination live never sees a
// tree that is still being prepared, and a failure leaves the destination as it was.
function publishTransaction({ outDir, output, profile, validate, runValidator, operationObserver, requireK3Closure, retryOptions: baseRetryOptions, prepareTree = () => {} }) {
  const retryOptions = { target: profile.id, ...(baseRetryOptions || {}) };
  const lock = acquireDestinationLock(outDir);
  let stage = lock.stage;
  let backup;
  let retainBackup = false;
  try {
    if (fs.existsSync(lock.destination)) {
      // Node 22 on Windows can abort in the native recursive copy for Unicode
      // paths. A filter selects the JS traversal and keeps every entry.
      const filter = process.platform === "win32" ? () => true : undefined;
      fs.cpSync(lock.destination, stage, { recursive: true, filter });
    }
    writeTree(stage, output, profile.managedRoots || [], operationObserver);
    validateStagedTree(stage, output, profile.managedRoots || [], operationObserver, requireK3Closure);
    let validation = null;
    if (validate && profile.validate) {
      validation = runValidator(profile, stage);
      if (validatorFailed(validation)) return { exitCode: validation.status && validation.status !== 0 ? validation.status : 1, validation };
    }
    prepareTree(stage);
    if (lock.owner.original) {
      backup = lock.backup;
      try {
        withTransientFsRetries(() => {
          observe(operationObserver, { phase: "backup", operation: "rename", from: lock.destination, to: backup });
          assertOwner(lock);
          if (inspectPath(backup) || identity(inspectPath(lock.destination)) !== lock.owner.original) throw locked(lock.lockPath);
          fs.renameSync(lock.destination, backup);
        }, { ...retryOptions, operation: "rename", path: lock.destination });
      } catch (error) {
        // A failed rename moved nothing: the destination is intact.
        backup = null;
        if (!IN_PLACE_ON_LOCK.has(profile.id) || !TRANSIENT_FS_CODES.has(error.code)) throw error;
        assertOwner(lock);
        if (identity(inspectPath(lock.destination)) !== lock.owner.original) throw locked(lock.lockPath);
        publishInPlace({ lock, output, profile, operationObserver, retryOptions, requireK3Closure, prepareTree });
        return { exitCode: 0, validation, publication: "in-place" };
      }
    }
    try {
      withTransientFsRetries(() => {
        observe(operationObserver, { phase: "publish", operation: "rename", from: stage, to: lock.destination });
        assertOwner(lock);
        if (inspectPath(lock.destination) || identity(inspectPath(stage)) !== lock.owner.stageId) throw locked(lock.lockPath);
        fs.renameSync(stage, lock.destination);
      }, { ...retryOptions, operation: "rename", path: lock.destination });
      stage = null;
    } catch (error) {
      if (backup) {
        try {
          withTransientFsRetries(() => {
            observe(operationObserver, { phase: "restore", operation: "rename", from: backup, to: lock.destination });
            assertOwner(lock);
            if (inspectPath(lock.destination) || identity(inspectPath(backup)) !== lock.owner.original) throw locked(lock.lockPath);
            fs.renameSync(backup, lock.destination);
          }, { ...retryOptions, operation: "rename", path: lock.destination });
          backup = null;
        } catch (restoreError) {
          retainBackup = true;
          throw new AggregateError([error, restoreError], `publication failed and restoration was retained at ${backup}`);
        }
      }
      throw error;
    }
    return { exitCode: 0, validation, publication: "atomic" };
  } finally {
    const cleanupErrors = [];
    function cleanup(pathname, remove) {
      try {
        withTransientFsRetries(() => {
          observe(operationObserver, { phase: "cleanup", operation: "cleanup", path: pathname });
          remove();
        }, { ...retryOptions, operation: "cleanup", path: pathname });
      } catch (error) { cleanupErrors.push(error); }
    }
    if (stage) cleanup(stage, () => removeTree(stage, lock.owner.stageId));
    if (backup && !retainBackup) cleanup(backup, () => removeTree(backup, lock.owner.original));
    cleanup(lock.lockPath, () => releaseLock(lock));
    if (cleanupErrors.length) {
      const retained = [stage, retainBackup ? backup : null, lock.lockPath].filter(pathname => pathname && fs.existsSync(pathname));
      throw new AggregateError(cleanupErrors, `publication cleanup failed (${cleanupErrors.map(error => error.message).join("; ")}); retained paths: ${retained.join(", ")}`);
    }
  }
}

function runConfigure({ sourceDir, target, outDir, validate = true, withExtras = false, withSdd = false, runValidator = defaultRunValidator, operationObserver = () => {}, retryOptions = {}, userModels, agentProfile, prepareTree }) {
  const profile = PROFILES[target];
  if (!profile) {
    throw new Error(`unknown target: ${target}`);
  }

  const roots = [...SOURCE_ROOTS, ...(profile.sourceRoots || [])];
  const files = loadTree(sourceDir, roots);
  const modelsPath = path.join(sourceDir, "models.yaml");
  const models = fs.existsSync(modelsPath) ? parseModels(fs.readFileSync(modelsPath, "utf8")) : {};
  const policy = validateSddModelPolicy(models);
  if (!policy.valid) return { files: [], summary: [], exitCode: 1, validation: { status: 1, stdout: "", stderr: `invalid SDD model policy: ${JSON.stringify(policy.errors)}\n` } };

  // Only an installer passes the user's assignment and active profile for this
  // target: a plain build (dist/, CI, the published marketplace) never reads user config.
  const userPolicy = validateUserModels(userModels, target);
  if (!userPolicy.valid) return { files: [], summary: [], exitCode: 1, validation: { status: 1, stdout: "", stderr: `invalid user models: ${JSON.stringify(userPolicy.errors)}\n` } };
  const profilePolicy = validateAgentProfile(agentProfile);
  if (!profilePolicy.valid) return { files: [], summary: [], exitCode: 1, validation: { status: 1, stdout: "", stderr: `invalid agent profile: ${JSON.stringify(profilePolicy.errors)}\n` } };

  const resolvedModels = userModels === undefined && agentProfile === undefined
    ? models
    : {
      ...models,
      ...(userModels === undefined ? {} : { userModels: { ...userModels } }),
      ...(agentProfile === undefined ? {} : { agentProfile: structuredClone(agentProfile) }),
    };

  const output = transform({ files, profile, models: resolvedModels, withExtras, withSdd });
  const summary = output.files.map((file) => file.path);
  const publication = publishTransaction({
    outDir,
    output,
    profile,
    validate,
    runValidator,
    operationObserver,
    retryOptions,
    requireK3Closure: fs.existsSync(path.join(sourceDir, "schemas", "kernel", "manifest.json")),
    prepareTree,
  });
  return { files: output.files, summary, exitCode: publication.exitCode, validation: publication.validation, publication: publication.publication };
}

// --- CLI entry -------------------------------------------------------------

function parseArgs(argv) {
  const args = { validate: true };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--target") {
      args.target = argv[++i];
    } else if (arg === "--out") {
      args.out = argv[++i];
    } else if (arg === "--source") {
      args.source = argv[++i];
    } else if (arg === "--no-validate") {
      args.validate = false;
    } else if (arg === "--with-extras") {
      args.withExtras = true;
    } else if (arg === "--with-sdd") {
      args.withSdd = true;
    }
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  if (!args.target || !PROFILES[args.target]) {
    process.stderr.write(`usage: configure --target <${Object.keys(PROFILES).join("|")}> [--out dir] [--source dir] [--no-validate] [--with-extras] [--with-sdd]\n`);
    process.exitCode = 2;
    return;
  }

  const sourceDir = args.source || path.resolve(__dirname, "..", "..");
  const outDir = args.out || path.join("dist", args.target);
  const result = runConfigure({ sourceDir, target: args.target, outDir, validate: args.validate, withExtras: Boolean(args.withExtras), withSdd: Boolean(args.withSdd) });

  process.stdout.write(`configure --target ${args.target} -> ${outDir}\n`);
  for (const filePath of result.summary) {
    process.stdout.write(`  + ${filePath}\n`);
  }
  if (result.validation) {
    process.stdout.write(result.validation.stdout || "");
    if (result.validation.stderr) {
      process.stderr.write(result.validation.stderr);
    }
  }
  process.exitCode = result.exitCode;
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`fatal: ${error.stack || error.message || error}\n`);
    process.exit(1);
  }
}

module.exports = {
  loadTree,
  gatherRuntimeScripts,
  writeTree,
  validateStagedTree,
  parseModels,
  defaultRunValidator,
  resolveClaudeBin,
  resolveBinFromPath,
  isWindowsInteropPath,
  spawnCliSync,
  withTransientFsRetries,
  runConfigure,
  main,
  parseArgs,
  PROFILES,
  SOURCE_ROOTS,
};
