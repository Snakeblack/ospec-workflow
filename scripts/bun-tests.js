"use strict";

const assert = require("node:assert/strict");
const { execFile, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const exec = require("node:util").promisify(execFile);
const ROOT = path.resolve(__dirname, "..");
const VERSION = "1.5.0";

// Counts from Node protect the fast local run. CI also checks every name
// against the same checkout's parallel Node phase, including generated cases.
const entries = `
archive-move-fingerprint-contract:2 archive-transaction-run:5 ci/reuse-validation:5 ci/windows-filesystems-wsl:2
clarify-signal-contract:5 cncf-landscape:3 commands-agents-contract:2 configure/claude-marketplace:18
configure/install-engine:24 configure/install-output:13 configure/instruction-block:7 configure/setup-scripts:7
configure/validate-antigravity:6 configure/validate-codex:16 cost-block-contract:7 delivery-skills-contract:9
design-system:2 docs-figures:9 docs-lint:4 evals/bench/checkpoint:14 evals/bench/hosts/cursor-persona:3
evals/bench/persona:7 evals/bench/record:14 evals/bench/scenarios:16 evals/bench/stats:3 evals/lib/assertions:22
evals/lib/benchmark:28 evals/lib/fixtures:13 federated-general-baseline:2 federation-baseline-contract:14
federation-derived-cache:7 foundation-discovery-rounds:8 foundation-federated:15
hooks/context-measurement-provenance:2 hooks/lib/claude-usage:17 hooks/lib/git-state:20
hooks/lib/secret-guards.corpus:326 hooks/lib/secret-redact:89 hooks/lib/shell-file-access:2
k6b-verifier-assurance-graph-e2e:1 lib/adversarial-challenges/catalog:4 lib/adversarial-challenges/integrity:3
lib/agent-identity:31 lib/allowed-paths-validator:12 lib/apply-resume:6 lib/architecture-decisions:5
lib/archive-plan:25 lib/assurance-graph/index:32 lib/auto-host-codex:4 lib/auto-host-copilot:4
lib/auto-permission:5 lib/auto-queue:8 lib/canonical-json:5 lib/change-classification:16 lib/claude-bin:1
lib/complexity-architecture-delta/index:6 lib/component-map:8 lib/content-contract:5 lib/content-markdown:7
lib/context-measurement-hypotheses:4 lib/context-measurement-schema:2 lib/context-measurement:9
lib/contract-checkers/i1-manifest:17 lib/contract-checkers/i3-budget-constant:11
lib/contract-checkers/j1-commands-agents:9 lib/contract-checkers/k1-emission:7
lib/contract-checkers/k1-prose-authority:6 lib/contract-checkers/k1-schema-compat:17
lib/contract-checkers/k6a-canonical-contracts:7 lib/decision-records:17 lib/execution-graph/clarify:8
lib/execution-graph/compiler:19 lib/execution-graph/dag:9 lib/execution-graph/index:1
lib/execution-graph/obligation-manifest:5 lib/execution-graph/policy-snapshot:11
lib/execution-graph/replay-engine:24 lib/execution-graph/shadow-comparator:9
lib/execution-graph/work-order-compiler:22 lib/execution-identities/index:67
lib/federation-baseline-orchestrator:36 lib/federation-marker:17 lib/flow-validator:5 lib/frontmatter:10
lib/idd-catalog:2 lib/idd-changelog:7 lib/idd-check:45 lib/idd-checks-config:7 lib/idd-close:24
lib/idd-contracts:6 lib/idd-facts:24 lib/idd-fitness:4 lib/idd-impact:12 lib/idd-knowledge:8 lib/idd-next:65
lib/idd-record:82 lib/idd-refusals:5 lib/idd-review:33 lib/idd-signals:71 lib/independent-verifier/assessment:6
lib/independent-verifier/evidence:8 lib/independent-verifier/index:59
lib/independent-verifier/obligation-coverage:16 lib/k21-schema-fixtures:4 lib/k2a-schema-fixtures:8
lib/k3-k4a-integration:13 lib/k3-schema-fixtures:15 lib/k4a-schema-fixtures:7 lib/k5-schema-fixtures:6
lib/k6a-schema-fixtures:6 lib/k6b-schema-fixtures:13 lib/k6c-schema-fixtures:8 lib/k6d-schema-fixtures:2
lib/k8-schema-fixtures:5 lib/kernel-schema-fixtures:9 lib/kernel-schema-validator:18 lib/knowledge-map:7
lib/lifecycle-hooks:63 lib/lifecycle-kernel/k1-compat:6 lib/lifecycle-kernel/k21-k1-compat:2
lib/lifecycle-kernel/phase-completion-reducer:16 lib/memory-boundary:2 lib/model-resolver:14
lib/precommit-strict:5 lib/progress-snapshot-v2:12 lib/progress-snapshot-v3:11 lib/progress-snapshot:10
lib/quality-gates:69 lib/quality-review-kpis:3 lib/repository-evidence:3 lib/result-envelope-conformance:9
lib/result-envelope-schema-fixtures:7 lib/result-envelope:55 lib/review-k7-binding:12 lib/review-receipt:5
lib/review-taxonomy:7 lib/roadmap-boundary:6 lib/skill-registry:28 lib/verify-evidence-classification:2
lib/verify-lineage-recovery:4 measure-context-baseline:5 measure-session-context:13 operative-memory-contract:19
phase-completion-run:5 recommendation-ambiguity-contract:25 review-change-contract:6
review-correction-contract:2 review-gate-state:22 review-lineage-o4-migration:3 sdd-init-federation:10
session-memory-contract:4 target-drop-contract:2
`.trim().split(/\s+/).map(entry => {
  const [name, tests] = entry.split(":");
  assert.match(tests, /^[1-9]\d*$/);
  return [`scripts/${name}.test.js`, Number(tests)];
});
const selection = new Map(entries);
assert.ok(selection.size && selection.size === entries.length, "Empty or duplicate Bun selection");

function select(args) {
  const files = args.length ? args.map(arg => arg.replace(/^\.\//, "")) : [...selection.keys()];
  assert.equal(new Set(files).size, files.length, "Repeated test file");
  for (const file of files) assert.ok(selection.has(file), `Outside the Bun selection: ${file}`);
  return files;
}

function available({ platform, arch } = process, probe = spawnSync) {
  if (platform !== "linux" || arch !== "x64") return false;
  const result = probe("bun", ["--version"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 5000 });
  if (result.error?.code === "ENOENT") return false;
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`bun --version failed: ${result.stderr || result.signal || result.status}`);
  return result.stdout.trim() === VERSION;
}

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

// Accept only Bun 1.5.0's flat, passing JUnit format. A skip, failure,
// unexpected file or truncated report cannot turn exit zero into a pass.
function readCases(xml, files) {
  const lines = xml.trim().split(/\r?\n/);
  let i = 0;
  assert.equal(lines[i++], '<?xml version="1.0" encoding="UTF-8"?>');
  const summary = /^<testsuites name="bun test" tests="(\d+)" assertions="0" failures="0" skipped="0" time="[.0-9]+">$/.exec(lines[i++]);
  assert.ok(summary, `Invalid Bun summary: ${lines[1]}`);
  const pending = new Set(files);
  const cases = [];
  while (pending.size) {
    const suite = /^  <testsuite name="([^"]+)" file="\1" tests="(\d+)" assertions="0" failures="0" skipped="0" time="[^"]+" hostname="[^"]*" timestamp="[^"]+">$/.exec(lines[i++]);
    assert.ok(suite && pending.delete(suite[1]), `Unexpected Bun suite: ${lines[i - 1]}`);
    const file = suite[1];
    assert.equal(Number(suite[2]), selection.get(file), `Update the Node test count for ${file} after checking parity`);
    if (lines[i] === "    <properties>") {
      const start = ++i;
      if (/^      <property name="ci" value="https?:\/\/(?:[^\s"<>&]|&(?:amp|lt|gt|quot|apos);)+" \/>$/.test(lines[i])) i++;
      if (/^      <property name="commit" value="[a-fA-F0-9]+" \/>$/.test(lines[i])) i++;
      assert.ok(i > start, "Invalid Bun properties");
      assert.equal(lines[i++], "    </properties>");
    }
    const names = new Set();
    for (let j = 0; j < selection.get(file); j++) {
      const row = /^    <testcase name="([^"]+)" classname="" time="[.0-9]+" file="([^"]+)" line="\d+" assertions="0" \/>$/.exec(lines[i++]);
      assert.ok(row && row[2] === file, `Invalid Bun case for ${file}: ${lines[i - 1]}`);
      assert.doesNotMatch(row[1], /<|&(?!(?:amp|lt|gt|quot|apos);)/);
      const name = row[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, key) => entities[key]);
      assert.ok(!names.has(name), `Repeated Bun case in ${file}: ${name}`);
      names.add(name);
      cases.push([file, name]);
    }
    assert.equal(lines[i++], "  </testsuite>");
  }
  assert.deepEqual(lines.slice(i), ["</testsuites>"]);
  assert.equal(Number(summary[1]), cases.length, "Inconsistent Bun total");
  return cases;
}

async function batch(files, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-bun-"));
  const report = path.join(dir, "report.xml");
  try {
    await run("bun", ["test", "--no-install", "--isolate", "--only-failures", "--reporter=junit",
      `--reporter-outfile=${report}`, ...files.map(file => "./" + file)], { cwd: ROOT, timeout: 60000, killSignal: "SIGKILL" });
    return readCases(fs.readFileSync(report, "utf8"), files);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function runBun(files, workers, run = exec) {
  const groups = Array.from({ length: Math.min(files.length, workers) }, () => []);
  files.forEach((file, i) => groups[i % groups.length].push(file));
  const results = await Promise.allSettled(groups.map(group => batch(group, run)));
  const failures = results.filter(r => r.status === "rejected");
  if (failures.length) throw new Error(failures.map(r => r.reason.message).join("\n"));
  return results.flatMap(r => r.value);
}

async function local(argv, hasBun = available, run = runBun, node = spawnSync) {
  const baseline = argv[0] === "--node";
  const files = select(baseline ? argv.slice(1) : argv);
  if (baseline || !hasBun()) {
    if (!baseline) console.warn(`Bun ${VERSION} for Linux x64 unavailable. Running the selection with Node.`);
    const result = node(process.execPath, ["--test", ...files], { cwd: ROOT, stdio: "inherit" });
    if (result.error) throw result.error;
    return result.status ?? 1;
  }
  const cases = await run(files, Math.min(8, os.availableParallelism()));
  console.log(`Bun ${VERSION}: ${cases.length} passed in ${files.length} files`);
  return 0;
}

async function* nodeCases(source) {
  for await (const { type, data } of source) {
    if (type !== "test:pass" || !data.file) continue;
    const file = path.relative(ROOT, data.file).split(path.sep).join("/");
    if (!selection.has(file)) continue;
    assert.ok(data.skip == null && data.todo == null, `Unexpected Node skip: ${file} ${data.name}`);
    yield [file, data.name];
  }
}

// A third Node reporter on Ubuntu. The Bun run overlaps discovery and
// execution. Only Node contributes to TAP, platform coverage and check totals.
async function* parity(source, { hasBun = available, run = runBun } = {}) {
  if (!hasBun()) throw new Error(`Expected Bun ${VERSION} on Linux x64`);
  const bun = run(select([]), 1).catch(error => error);
  const actual = [];
  for await (const entry of nodeCases(source)) actual.push(entry);
  const expected = await bun;
  if (expected instanceof Error) throw expected;
  assert.deepEqual(actual.sort(), expected.sort());
  yield `Bun ${VERSION} matched ${actual.length} Node cases across ${selection.size} files.\n`;
}

module.exports = Object.assign(parity, { select, available, readCases, runBun, local, nodeCases, count: file => selection.get(file) });
if (require.main === module) {
  local(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
