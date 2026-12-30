"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

const { isWindowsInteropPath, resolveClaudeBin, spawnCliSync } = require("./configure/cli.js");
const { runStagedChecks } = require("./hooks/lib/staged-validator.js");

function runStep(name, args, deps = {}) {
  const spawn = deps.spawnSync || spawnSync;
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;

  stdout.write(`\n==> ${name}\n`);
  const env = { ...(deps.env || process.env) };
  // Git reads the personal ignore file even with an empty global config.
  // Limit the override to the test process and keep existing Git settings.
  if (args[0] === "--test") {
    const index = Number(env.GIT_CONFIG_COUNT || 0);
    env.GIT_CONFIG_COUNT = String(index + 1);
    env[`GIT_CONFIG_KEY_${index}`] = "core.excludesFile";
    // Git for Windows accepts /dev/null, but 'git add' rejects NUL.
    env[`GIT_CONFIG_VALUE_${index}`] = "/dev/null";
  }
  const result = spawn(process.execPath, args, {
    cwd: ROOT,
    env,
    stdio: "inherit",
    shell: false,
    windowsHide: true,
  });

  if (result.error) {
    stderr.write(`${name} failed to start: ${result.error.message}\n`);
    throw new Error(`${name} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    stderr.write(`${name} failed with exit code ${result.status}\n`);
    throw new Error(`${name} failed with exit code ${result.status}`);
  }
}

// The claude profile validates with the external `claude` CLI, which is not
// guaranteed in CI. Probe for it so check.js can validate claude when present
// and fall back to generation-only; github-copilot, opencode, and codex always
// run their in-repo validators, while vscode still remains generation-only.
// A binary resolved under /mnt/<drive>/ on linux is the Windows claude reached
// through WSL interop: it cannot consume the POSIX output dirs, so it counts
// as unavailable and claude degrades to generation-only.
function claudeCliAvailable(deps = {}) {
  const spawnCli = deps.spawnCliSync || spawnCliSync;
  const resolve = deps.resolveClaudeBin || resolveClaudeBin;
  const isInterop = deps.isWindowsInteropPath || isWindowsInteropPath;
  const resolved = resolve();
  if (!resolved || isInterop(resolved)) {
    return false;
  }
  const probe = spawnCli(resolved, ["--version"], { stdio: "ignore" });
  return !probe.error && probe.status === 0;
}

function generateTarget(target, validate, deps = {}) {
  const fsImpl = deps.fs || fs;
  const osImpl = deps.os || os;
  const pathImpl = deps.path || path;
  const run = deps.runStep || runStep;
  const outDir = fsImpl.mkdtempSync(pathImpl.join(osImpl.tmpdir(), `ospec-${target}-`));
  try {
    const args = ["scripts/configure/cli.js", "--target", target, "--source", ROOT, "--out", outDir];
    if (!validate) {
      args.push("--no-validate");
    }
    const label = validate ? `Generate + validate ${target}` : `Generate ${target} (validation skipped)`;
    run(label, args);
  } finally {
    fsImpl.rmSync(outDir, { recursive: true, force: true });
  }
}

// E1.30: tests bound to a real deadline (the hook launcher's 4 s, a spawn's own
// timeout, the 1 s budget of a linear-time reader, the 15 s a bench page has to
// load) missed it under the contention of the parallel suite on CI runners.
// They run after it, one file at a time; with --shard the file at index j goes
// to shard (j mod total) + 1. scripts/check.test.js fails when a test file that
// measures wall time is missing here.
const SERIAL_TESTS = Object.freeze([
  "scripts/configure/codex-hook-shell.test.js",
  "scripts/configure/install-codex-env-isolation.test.js",
  "scripts/evals/bench/checks-greenfield.test.js",
  "scripts/hooks/ospec-hooks-launch.test.js",
  "scripts/hooks/pre-compact.test.js",
  "scripts/hooks/pre-tool-use.test.js",
  "scripts/hooks/text-arguments.test.js",
  "scripts/lib/auto-host-antigravity.test.js",
  "scripts/lib/capability-registry.test.js",
  "scripts/lib/idd-config.test.js",
  "scripts/lib/idd-store.test.js",
  "scripts/hooks/lib/idd-nudge.test.js",
  "scripts/lib/ospec-state.test.js",
  "scripts/lib/route-dispatcher.test.js",
  "scripts/lib/team-profile.test.js",
  "scripts/lib/yaml-lite.test.js",
  "scripts/route-dispatch-run.test.js",
  "scripts/hooks/pre-tool-use-auto.test.js",
  "scripts/configure/codex-marketplace.test.js",
  "scripts/configure/codex-plugin-runtime.test.js",
  "scripts/lib/headless-session.test.js",
  "scripts/lib/target-profiles/opencode-plugin.test.js",
  "scripts/hooks/pre-tool-use-auto-antigravity.test.js",
  "scripts/hooks/pre-tool-use-auto-cursor.test.js",
]);

// Added for Windows contention in 020215a7. Keep the canonical order for
// shards, platform coverage, Bun parity and release checks.
const LINUX_PARALLEL = new Set([
  "scripts/configure/install-codex-env-isolation.test.js",
  "scripts/lib/auto-host-antigravity.test.js",
  "scripts/lib/idd-store.test.js",
  "scripts/hooks/lib/idd-nudge.test.js",
]);

// The paths the release commit writes (AGENTS.md, Post-Archive Flow): the four
// version manifests, the changelog and the roadmap's reference version.
const RELEASE_PATHS = Object.freeze([
  ".claude-plugin/plugin.json",
  ".plugin.json",
  "CHANGELOG.md",
  "docs/roadmaps/harness-evolution.md",
  "openspec/config.yaml",
  "package.json",
]);

// #606: the tests that may read a release path from the repository itself.
// `--release <tree>` runs only them when, since the tree `ospec close` gave,
// only RELEASE_PATHS changed. scripts/check.test.js fails when a test that
// requires one, joins one to the repository root or names one beside it is
// missing here.
const RELEASE_TESTS = Object.freeze([
  "scripts/check.test.js",
  "scripts/compact-lite-contract.test.js",
  "scripts/configure/cli.test.js",
  "scripts/configure/codex-marketplace.test.js",
  "scripts/configure/install-codex.test.js",
  "scripts/configure/install-cursor.test.js",
  "scripts/configure/install-global-copilot.test.js",
  "scripts/configure/install-global-opencode.test.js",
  "scripts/configure/real-repo.test.js",
  "scripts/configure/setup-scripts.test.js",
  "scripts/configure/shared-dir.test.js",
  "scripts/configure/validate-phase.test.js",
  "scripts/eje-b-contract.test.js",
  "scripts/evals/bench/hosts/agy.test.js",
  "scripts/handbook.test.js",
  "scripts/hooks/ospec-hooks-launch.test.js",
  "scripts/k6b-verifier-assurance-graph-e2e.test.js",
  "scripts/lib/allowed-paths-validator.test.js",
  "scripts/lib/independent-verifier/index.test.js",
  "scripts/lib/k1-scope-guard.test.js",
  "scripts/lib/k6a-schema-fixtures.test.js",
  "scripts/lib/ospec-state.test.js",
  "scripts/lib/progress-snapshot-v3.test.js",
  "scripts/lib/route-dispatcher.test.js",
  "scripts/lib/worker-workspace.test.js",
  "scripts/manifest-sync.test.js",
  "scripts/mentor-adr-contract.test.js",
  "scripts/route-dispatch-run.test.js",
  "scripts/setup-git-hooks.test.js",
]);

// The counts of a node --test summary. check.js sums them over its phases and
// prints them last, where ospec reads what a check ran, passed and skipped.
const SUMMARY_COUNTS = Object.freeze(["tests", "pass", "fail", "skipped"]);

function readSummary(tap) {
  const counts = {};
  for (const key of SUMMARY_COUNTS) {
    const found = [...tap.matchAll(new RegExp(`^# ${key} (\\d+)\\r?$`, "gm"))].at(-1);
    if (!found) return null;
    counts[key] = Number(found[1]);
  }
  return counts;
}

// The test files of the `not ok` entries of a TAP report, by their location.
function failedFiles(tap, root = ROOT) {
  const files = new Set();
  let failing = false;
  for (const line of tap.split(/\r?\n/)) {
    const status = /^\s*(not ok|ok) \d+/.exec(line);
    if (status) failing = status[1] === "not ok";
    const location = failing && /^\s*location: '(.+):\d+:\d+'$/.exec(line);
    if (location) files.add(path.relative(root, location[1]).split(path.sep).join("/"));
  }
  return [...files].sort();
}

// Runs `node --test` on `files`, reporting to the terminal and, as TAP, to a
// temporary file it reads back: the summary of the run, or on failure the test
// files that failed.
function runNodeTests(name, { options = [], files }, deps = {}) {
  const run = deps.runStep || runStep;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-check-"));
  const report = path.join(dir, "report.tap");
  const read = () => (fs.existsSync(report) ? fs.readFileSync(report, "utf8") : "");
  try {
    try {
      run(name, ["--test", ...options, "--test-reporter=spec", "--test-reporter-destination=stdout", "--test-reporter=tap", `--test-reporter-destination=${report}`, ...files]);
    } catch (error) {
      const failed = failedFiles(read());
      throw new Error(failed.length > 0 ? `${error.message} in ${failed.join(", ")}` : error.message);
    }
    const summary = readSummary(read());
    if (!summary) throw new Error(`${name} reported no test summary`);
    return summary;
  } finally {
    const tap = deps.observe && read();
    fs.rmSync(dir, { recursive: true, force: true });
    if (deps.observe) deps.observe(tap, readSummary(tap));
  }
}

// Runs the parallel phase and then the serial one, and returns their summed
// counts.
function runNodePhases({ label, suffix = "", options = [], parallel, serial }, deps) {
  const summaries = [];
  if (parallel.length > 0) summaries.push(runNodeTests(`${label}${suffix}`, { options, files: parallel }, deps));
  if (serial.length > 0) summaries.push(runNodeTests(`${label}, one file at a time${suffix}`, { options: ["--test-concurrency=1"], files: serial }, deps));
  return Object.fromEntries(SUMMARY_COUNTS.map((key) => [key, summaries.reduce((total, summary) => total + summary[key], 0)]));
}

function writeSummary(out, label, counts) {
  out.write(`\n==> ${label}, summed over its phases\n${SUMMARY_COUNTS.map((key) => `ℹ ${key} ${counts[key]}`).join("\n")}\n`);
}

// The files `node --test scripts/**/*.test.js tests/**/*.test.js` finds: its
// glob skips node_modules and the entries whose name starts with a dot. They
// are passed explicitly so that SERIAL_TESTS stays out of the parallel phase.
function listTestFiles(root = ROOT) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const child = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() && entry.name.endsWith(".test.js")) found.push(child);
    }
  };
  for (const dir of ["scripts", "tests"]) {
    if (fs.existsSync(path.join(root, dir))) walk(dir);
  }
  return found.sort();
}

// `--shard <index>/<total>` (or `--shard=<index>/<total>`) splits the Node
// tests across CI jobs; the targets are generated once, by shard 1, so every
// check still runs exactly once across the shards. Returns null without it.
function parseShard(argv) {
  const at = argv.findIndex((arg) => arg === "--shard" || arg.startsWith("--shard="));
  if (at === -1) {
    return null;
  }
  const value = argv[at] === "--shard" ? argv[at + 1] : argv[at].slice("--shard=".length);
  const match = /^(\d+)\/(\d+)$/.exec(value || "");
  const index = match ? Number(match[1]) : 0;
  const total = match ? Number(match[2]) : 0;
  if (index < 1 || index > total) {
    throw new Error(`--shard expects <index>/<total> with 1 <= index <= total, got ${JSON.stringify(value ?? "")}`);
  }
  return { index, total };
}

// --index <path>: the index git is committing, which the pre-commit hook
// passes when it is not .git/index (`git commit -a`, or with paths).
function parseIndex(argv) {
  const at = argv.indexOf("--index");
  if (at === -1) return undefined;
  const value = argv[at + 1];
  if (!value || value.startsWith("--")) {
    throw new Error("--index expects the path of a git index");
  }
  return path.resolve(value);
}

// --release <tree>: the tree `ospec close` printed (`checks: <evidence> covers
// this tree`), which the release commit has to leave as it was but for
// RELEASE_PATHS.
function parseRelease(argv) {
  const at = argv.indexOf("--release");
  if (at === -1) return undefined;
  const value = argv[at + 1];
  if (!value || value.startsWith("--")) {
    throw new Error("--release expects the tree ospec close printed");
  }
  return value;
}

// The paths that differ between `tree` and HEAD, and the tracked paths with
// changes HEAD lacks, which the push would not send.
function releaseChanges(tree, deps = {}) {
  const spawn = deps.spawnSync || spawnSync;
  const git = (args) => {
    const result = spawn("git", args, { cwd: deps.cwd || ROOT, encoding: "utf8", shell: false });
    if (result.error || result.status !== 0) {
      throw new Error(`git ${args.join(" ")} failed: ${(result.stderr || result.error?.message || "").trim()}`);
    }
    return result.stdout;
  };
  let type = "";
  if (/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(tree)) {
    try {
      type = git(["cat-file", "-t", tree]).trim();
    } catch {
      // An object git does not have is no tree of this repository.
    }
  }
  if (type !== "tree") {
    throw new Error(`${tree} is not a tree of this repository: pass the one ospec close printed`);
  }
  const names = (output) => output.split("\0").filter(Boolean);
  return {
    committed: names(git(["diff", "--name-only", "--no-renames", "-z", tree, "HEAD"])),
    uncommitted: names(git(["diff", "--name-only", "--no-renames", "-z", "HEAD"])),
  };
}

// #606: validates a release commit without the whole battery. The check-run
// evidence of `ospec check` covers `tree`; when the commits since then changed
// only RELEASE_PATHS, the tests that read them are what can break. Anything
// else fails, naming the path, the tree or the failing tests, and the whole
// battery runs before the push.
function checkRelease(tree, files, deps, proc) {
  const changes = (deps.releaseChanges || releaseChanges)(tree);
  if (changes.uncommitted.length > 0) {
    throw new Error(`${changes.uncommitted.join(", ")} differ from HEAD, and the push sends HEAD: commit or restore them`);
  }
  const outside = changes.committed.filter((file) => !RELEASE_PATHS.includes(file));
  if (outside.length > 0) {
    throw new Error(`${outside.join(", ")} changed since ${tree}, and the release commit writes none of them`);
  }
  const releaseTests = deps.releaseTests || RELEASE_TESTS;
  const serialTests = deps.serialTests || SERIAL_TESTS;
  const missing = releaseTests.find((file) => !files.includes(file));
  if (missing) {
    throw new Error(`the release test ${missing} does not exist: update RELEASE_TESTS in scripts/check.js`);
  }
  proc.stdout.write(`\n(note) changed since ${tree}: ${changes.committed.join(", ") || "nothing"}\n`);
  const serial = serialTests.filter((file) => releaseTests.includes(file));
  const counts = runNodePhases({ label: "Release tests", parallel: releaseTests.filter((file) => !serial.includes(file)), serial }, deps);
  writeSummary(proc.stdout, "Release tests", counts);
  proc.stdout.write("\nRelease checks passed.\n");
}

// The Linux sandbox can deny closing stdin even when the child exits with
// status 0. Tests also send input to children that read until EOF.
function probeStdin(spawn = spawnSync) {
  const options = { timeout: 3000, killSignal: "SIGKILL", encoding: "utf8" };
  for (const input of [undefined, "probe"]) {
    const script = input === undefined ? "" : "const fs = require('node:fs'); fs.writeSync(1, fs.readFileSync(0))";
    const child = spawn(process.execPath, ["-e", script], { ...options, input });
    if (child.error || child.status !== 0 || (input !== undefined && child.stdout !== input)) {
      const cause = child.error?.code || child.signal || (child.status ? `exit ${child.status}` : "unexpected output");
      throw new Error(`Linux stdin ${input === undefined ? "default" : "EOF"} probe failed (${cause}). ` +
        "Leave the full check to the main session with host permissions. Do not retry in this sandbox.");
    }
  }
}

function main(deps = {}) {
  const proc = deps.process || process;
  const run = deps.runStep || runStep;
  const hasClaudeCli = deps.claudeCliAvailable || claudeCliAvailable;
  const generate = deps.generateTarget || generateTarget;
  const runStaged = deps.runStagedChecks || runStagedChecks;
  const listTests = deps.listTestFiles || listTestFiles;
  const serialTests = deps.serialTests || SERIAL_TESTS;

  const argv = deps.argv || (proc.argv ? proc.argv.slice(2) : []);
  const isStaged = argv.includes("--staged");
  let releaseTree;

  try {
    const probeOnly = argv.includes("--probe-stdin");
    if (probeOnly && argv.length !== 1) throw new Error("--probe-stdin must run alone");
    const parity = argv.includes("--bun-parity");
    if (parity && (isStaged || argv.includes("--release") || parseShard(argv))) {
      throw new Error("--bun-parity requires the full unsharded check");
    }
    if (!isStaged && proc.platform === "linux") probeStdin(deps.spawnSync);
    if (probeOnly) return;
    if (isStaged) {
      const indexFile = parseIndex(argv);
      const claudeOk = hasClaudeCli();
      runStaged(
        {
          repoRoot: ROOT,
          indexFile,
          runStep: run,
          generateTarget: (target, validate, d) =>
            generate(target, target === "claude" ? claudeOk && validate : validate, d),
        },
        deps,
      );
      proc.stdout.write("\nAll staged checks passed.\n");
      return;
    }

    releaseTree = parseRelease(argv);
    const shard = releaseTree === undefined ? parseShard(argv) : null;
    const files = listTests();
    const missing = serialTests.find((file) => !files.includes(file));
    if (missing) {
      throw new Error(`the deadline-bound test ${missing} does not exist: update SERIAL_TESTS in scripts/check.js`);
    }
    if (releaseTree !== undefined) {
      checkRelease(releaseTree, files, deps, proc);
      return;
    }
    const scheduledSerial = proc.platform === "linux" && argv.length === 0
      ? serialTests.filter(file => !LINUX_PARALLEL.has(file))
      : serialTests;
    const parallel = files.filter((file) => !scheduledSerial.includes(file));
    const suffix = shard ? ` (shard ${shard.index}/${shard.total})` : "";
    const label = `Native Node tests${suffix}`;
    const serial = shard ? serialTests.filter((_, at) => at % shard.total === shard.index - 1) : scheduledSerial;
    const options = shard ? [`--test-shard=${shard.index}/${shard.total}`] : [];
    if (parity) options.push("--test-reporter=./scripts/bun-tests.js", "--test-reporter-destination=stdout");
    // Las distribuciones sin la suite del repositorio no tienen inventario que validar.
    else if (!shard && files.includes("scripts/bun-tests.test.js")) {
      options.push("--test-reporter=./scripts/bun-inventory.js", "--test-reporter-destination=stdout");
    }
    const observe = argv.includes("--platform-report") && require("./ci/platform-coverage.js").observer(shard);
    const counts = runNodePhases({ label: "Native Node tests", suffix, options, parallel, serial }, { ...deps, observe });
    if (shard && shard.index !== 1) {
      writeSummary(proc.stdout, label, counts);
      proc.stdout.write(`\n(note) the targets are generated by shard 1/${shard.total}.\n\nAll checks passed.\n`);
      return;
    }

    const claudeOk = hasClaudeCli();
    if (!claudeOk) {
      proc.stdout.write("\n(note) claude CLI not found — generating the claude target without its validator.\n");
    }

    // github-copilot, opencode, and codex always validate (local node validators);
    // vscode is an identity transform with no validator; claude validates only
    // when its CLI is installed.
    const targets = [
      { target: "claude", validate: claudeOk },
      { target: "vscode", validate: true },
      { target: "github-copilot", validate: true },
      { target: "opencode", validate: true },
      { target: "codex", validate: true },
      { target: "cursor", validate: true },
      { target: "antigravity", validate: true },
    ];

    for (const { target, validate } of targets) {
      generate(target, validate);
    }

    // Last, so that the tail of the output ospec keeps holds it.
    writeSummary(proc.stdout, label, counts);
    proc.stdout.write("\nAll checks passed.\n");
  } catch (err) {
    proc.stderr.write(`\nCheck failed: ${err.message}\n`);
    if (releaseTree !== undefined) {
      proc.stderr.write("Run the whole battery before the push: node scripts/check.js\n");
    }
    proc.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  main,
  runStep,
  claudeCliAvailable,
  generateTarget,
  runStagedChecks,
  listTestFiles,
  releaseChanges,
  RELEASE_PATHS,
  RELEASE_TESTS,
  SERIAL_TESTS,
};
