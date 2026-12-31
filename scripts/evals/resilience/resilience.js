"use strict";

const fs = require("node:fs");
const { createRequire } = require("node:module");
const os = require("node:os");
const path = require("node:path");
const { isDeepStrictEqual: same } = require("node:util");
const vm = require("node:vm");
const { runConfigure, PROFILES } = require("../../configure/cli.js");
const { buildCodexMarketplace } = require("../../configure/codex-marketplace.js");
const { sha256Fingerprint } = require("../../lib/canonical-json.js");
const v1 = require("./corpus.js");
// E1.152: los dos casos de OpenCode con hooks ahora requieren un recibo.
const fixture = v1.fixture;
const cases = v1.cases.map(c => c.host === "opencode" && c.input.hooks
  ? { ...c, expected: { ...c.expected, attestation: "subagent-stop" } } : c);
const { change, recordedAt } = fixture;
const originalDigest = "sha256:f083e1c88e028b60c51f4779da3c6dad2c5c6cee45751f03acfe9d43870907a1";
const digest = "sha256:c23750008dfae4ff8dfbfee90108cecd6782aa406c03409332d5484d2c2929d2";

function generate(dir, { host, installation }) {
  const outDir = path.join(dir, host, installation);
  const marketplace = installation === "marketplace";
  let root = outDir;
  if (marketplace) root = buildCodexMarketplace({ out: outDir, validate: false });
  else {
    const build = runConfigure({ sourceDir: path.resolve(__dirname, "../../.."), target: host, outDir, validate: false });
    if (build.exitCode) throw new Error(`No se pudo generar ${host}`);
  }
  const profile = PROFILES[host];
  const file = marketplace ? "hooks/hooks.json" : profile.plugin?.location || profile.hooks.location || "hooks/hooks.json";
  const hooks = fs.readFileSync(path.join(root, file), "utf8");
  if (!hooks.includes("session-start")) throw new Error(`Falta el inicio de sesión en ${file}`);
  const load = createRequire(path.join(root, "scripts/ospec.js"));
  return { root, stop: hooks.includes("subagent-stop"), next: load("./lib/idd-next.js"),
    review: load("./lib/idd-review.js"), store: load("./lib/idd-store.js"), receipts: load("./lib/review-receipt.js"),
    auto: load("./lib/auto-hosts.js") };
}

// Ejecuta la entrada empaquetada con un proveedor y un proceso Linux locales.
// No se consulta el perfil del usuario ni se ejecuta ningún binario del host.
function launcher(root, child, role, reply) {
  const file = path.join(root, "codex-plugin-agent.js");
  const load = createRequire(file);
  const { model, effort } = fixture;
  let attempts = 0, launches = 0, stdout = "", stderr = "";
  function spawnSync(command, args) {
    if (command !== "codex") throw new Error(command);
    if (args[0] === "sandbox") return child.probe || { status: 0 };
    if (args.join(" ") === "debug models") {
      const models = [{ slug: child.model || model, visibility: "list", supported_reasoning_levels: [{ effort }] }];
      return child.catalog || { status: 0, stdout: JSON.stringify({ models }) };
    }
    if (args[0] !== "exec") throw new Error(args[0]);
    attempts++;
    if (!child.error || child.pid) launches++;
    return child.error ? child : { status: 0, pid: 7, stdout: reply };
  }
  const modules = {
    "node:child_process": { spawnSync }, "node:path": path, "node:util": require("node:util"),
    "node:fs": { existsSync: () => !child.removed, readFileSync: name => name === 0 ? change : fs.readFileSync(name, "utf8") },
    "./scripts/lib/user-profiles.js": { ...load("./scripts/lib/user-profiles.js"), readUserProfiles: () => ({}) },
    "./scripts/lib/model-vocabulary.js": load("./scripts/lib/model-vocabulary.js"),
    "./scripts/lib/delegation-outcomes.js": load("./scripts/lib/delegation-outcomes.js"),
  };
  const main = {};
  const proc = { env: {}, platform: "linux", execPath: "node", argv: ["node", file, role, "--model", model, "--effort", effort],
    stdout: { write: text => { stdout += text; } } };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), {
    __dirname: root, module: main, require: Object.assign(name => modules[name], { main }), process: proc,
    console: { error: text => { stderr += text + "\n"; } },
  }, { filename: file });
  return { attempts, launches, exit: proc.exitCode, stdout: stdout && stdout === reply ? "clean" : stdout, message: stderr };
}

async function automaticTurn(host, auto, cwd) {
  let resume, attempts = 0;
  const adapter = auto.createHost(host, { baseEnv: { HOME: cwd }, resolveExecutable: () => host,
    run: async ({ args, stdoutPath }) => {
      attempts++;
      resume = args[args.indexOf(fixture.session) - 1];
      fs.writeFileSync(stdoutPath, "");
      return { timedOut: true, code: null, stderr: "", wall_ms: 1 };
    } });
  const turn = await adapter.turn({ cwd, prompt: change, sessionId: fixture.session, transcriptPath: path.join(cwd, "turn") });
  return { resume, attempts, process: turn.timed_out && turn.is_error ? "timed-out" : "unknown" };
}

// El cambio del banco vive solo bajo el temporal. Incluye una decisión ya
// contestada y evidencia anterior para que su pérdida sea observable.
function prepare(review, input) {
  const { recordIntent, recordSignal, recordGate } = require("../../lib/idd-record.js");
  const { recordRuns, settleChecks } = require("../../lib/idd-check.js");
  const coverage = require("../../lib/idd-facts.js").citedCoverage().map(entry =>
    entry.category === "inputs" ? { category: "inputs", question: fixture.question } : entry);
  const intent = recordIntent(null, { change, kind: "feature", summary: change, acceptance: fixture.answer, coverage });
  const answered = recordGate(intent.state, { id: "open-facts", action: "resolve", answer: fixture.answer, source: "user", recordedAt });
  const signal = recordSignal(answered.state, { id: "security-boundary", reason: "policy", source: "diff" });
  const tree = "sha256:" + "a".repeat(64);
  const run = recordRuns(signal.state, [{ purpose: "checks", command: "test", exit_code: 0, tests: 1, tree,
    output_sha256: "sha256:" + "0".repeat(64), recorded_at: recordedAt }]);
  const checked = settleChecks(run.state, { tree, runIds: run.ids, recordedAt });
  if (input.observation.role === "idd-worker") return { state: checked.state, role: "idd-worker", result: {} };
  const changes = [{ path: fixture.path, added: 1, deleted: 0 }];
  const candidate = review.buildCandidate({ baseTree: "a".repeat(40), candidateTree: "b".repeat(40),
    numstat: changes, baseBlobs: new Map(), candidateBlobs: new Map([[fixture.path, "c".repeat(40)]]) });
  let { state, request } = review.startTrustReview(checked.state, { candidate });
  const reviewed = [{ path: fixture.path, cites: [fixture.path + ":1"] }];
  let result = { request_digest: request.request_digest, reviewed, findings: [] };
  if (input.correction) {
    result.findings.push({ severity: "BLOCKER", location: fixture.path + ":1", summary: "expiry", acceptance_criteria: fixture.answer });
    const frozen = review.recordTrustFindings(state, { result, lineCount: () => 1, recordedAt });
    const corrected = review.correctTrustReview(frozen.state, { changes, candidateTree: "d".repeat(40), diffHash: tree, recordedAt });
    state = corrected.state;
    result = { request_digest: corrected.validate.request_digest, reviewed,
      outcomes: corrected.validate.finding_ids.map(id => ({ id, status: "resolved" })),
      regression: { detected: false, evidence: [fixture.path + ":1"] } };
  }
  const role = review.reviewDelegation(state).role;
  if (input.saved) {
    state = review.recordIncompleteReview(state, { result: { role, request_digest: result.request_digest, ...fixture.partial },
      executionId: input.unidentified ? undefined : fixture.execution, recordedAt }).state;
  }
  return { state, role, result };
}

function preservedCorrection(initial, final, validated) {
  const history = structuredClone(initial.correction_history);
  if (validated) history[0].status = "passed";
  return same(final.correction_history, history) && same(final.correction_budget, initial.correction_budget) &&
    same(final.findings.map(f => f.id), initial.findings.map(f => f.id)) &&
    final.validation_history.length === Number(validated);
}

async function simulate(scenario, runtime, cwd) {
  const { host, input } = scenario;
  const { review, store, next, receipts } = runtime;
  const { state, role, result } = prepare(review, input);
  const edit = path.join(cwd, fixture.path);
  const read = () => store.readChange(cwd, change);
  await store.mutateChange(cwd, change, () => ({ state, changed: true }));
  fs.writeFileSync(edit, fixture.edit);
  const observation = { role, request_digest: result.request_digest, change, exclusive: true, ...input.observation };
  const reply = JSON.stringify(result);
  if (observation.output === "clean") observation.output = reply;
  const extra = input.child ? launcher(runtime.root, input.child, role, observation.output ?? reply) : {};
  if ((input.hooks && runtime.stop) || input.receipt) {
    const observed = input.receipt === "different" ? { ...result, findings: [{}] } : result;
    const receipt = receipts.buildReceipt({ agent: role, result: observed, recordedAt });
    const file = receipts.receiptPath(cwd, result.request_digest);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(receipt));
  }
  const workspace = {
    tree: () => input.changed ? "e".repeat(40) : review.reviewDelegation(state).tree,
    paths: () => fs.existsSync(edit) ? [fixture.path] : [],
    lineCounter: () => () => 1, receiptFor: key => receipts.readReceipt(cwd, key),
  };
  let writes = 0;
  async function commit() {
    try {
      await store.mutateChange(cwd, change, current => {
        const apply = input.correction ? review.validateTrustCorrection : review.recordTrustFindings;
        const saved = apply(current, { result, recordedAt, lineCount: () => 1, tree: workspace.tree(),
          receiptFor: workspace.receiptFor, executionId: observation.execution_id });
        return { state: saved.state, changed: true };
      });
      writes++;
    } catch (error) {
      if (error.code !== "review-refused") throw error;
    }
  }
  if (input.concurrent) await Promise.all([commit(), commit()]);
  else for (let i = 0; i < input.writes; i++) await commit();
  if (input.mode === "auto") {
    const turn = await automaticTurn(host, runtime.auto, cwd);
    observation.process = turn.process;
    extra.resume = turn.resume;
    extra.attempts = turn.attempts;
  }
  const initial = await read();
  const before = structuredClone(initial);
  const view = next.reconcileNext(next.nextForChange(initial), initial, observation, workspace);
  const { recovery, execution_diagnostic: diagnostic } = view;
  const { action, stage, cause, process, result: shape, evidence } = recovery || {};
  const intact = same(before, initial) && same(before, await read());
  if (["record", "validate"].includes(action)) await commit();
  const final = await read();
  const resumed = next.nextForChange(final);
  const frozen = final.evidence.filter(entry => entry.kind === "frozen-review");
  if (frozen.length) extra.attestation = frozen[0].detail.attestation;
  const replay = frozen.length ? next.reconcileNext(resumed, final, { ...observation, stage: "registration",
    process: "completed", cause: "interrupted", output: reply }, workspace) : null;
  const { attempts, ...observed } = extra;
  const actual = { action, stage, cause, process, started: diagnostic?.started, result: shape, evidence, ...observed };
  const work = intact && same(final.gates, before.gates) && final.gates[0]?.answer === fixture.answer &&
    (["record", "validate"].includes(action) || same(next.nextForChange(before), resumed)) &&
    same(final.evidence[0], state.evidence[0]) && fs.readFileSync(edit, "utf8") === fixture.edit &&
    same(final.incomplete_reviews, state.incomplete_reviews) &&
    (!input.saved || before.incomplete_reviews?.[0]?.request_digest === result.request_digest) &&
    (!input.correction || preservedCorrection(state.reviews[0], final.reviews[0], action === "validate")) &&
    (action !== "inspect-work" || (same(recovery.paths, [fixture.path]) && same(recovery.evidence_ids, ["ev-1"]))) &&
    (!frozen.length || replay?.recovery?.evidence === "recorded");
  return { id: scenario.id, actual, attempts, writes, frozen: frozen.length, lineages: final.reviews?.length || 0,
    replay: replay?.recovery?.action, work, diagnostic,
    question: [view, resumed, replay].some(v => v && (v.pending_decision || ["resolve-gate", "ask-open-facts"].includes(v.next_step.action))),
    command: view.next_step.command, delegated: Boolean(view.delegation) };
}

// Cada contador suma casos, incluso cuando un mismo caso incumple varias garantías.
function regressions({ input, expected }, row) {
  const { actual, writes, frozen, lineages, replay, work, diagnostic, question, command, delegated } = row;
  const { action, launches, evidence } = actual;
  const partial = input.observation.partial || input.saved && expected.action === "blocked";
  // El trabajador puede devolver a la sesión el primer envío de otro rol.
  const dispatch = action === "first-dispatch" || (input.observation.role !== "idd-worker" && /review start/.test(command));
  return {
    partialAccepted: Boolean(partial && (frozen || evidence === "recorded" || ["record", "validate", "already-recorded"].includes(action))),
    duplicateReviews: writes > 1 || frozen > 1 || lineages > 1 || launches > 1 ||
      (frozen && ["record", "validate", "first-dispatch"].includes(replay)) ||
      (expected.evidence === "recorded" && (dispatch || ["record", "validate"].includes(action))),
    invalidRetries: delegated || row.attempts > 1 || launches > expected.launches || (dispatch && expected.action !== "first-dispatch") ||
      (expected.action === "blocked" && (Boolean(command) || ["record", "validate", "fallback"].includes(action))),
    lostWork: !work || (Boolean(expected.attestation) && (!writes || !frozen || replay !== "already-recorded")),
    repeatedQuestions: question,
    unexplainedBlocks: action === "blocked" && (!diagnostic?.cause?.trim() || !diagnostic.resume?.trim()),
  };
}

function score(rows) {
  const counters = { partialAccepted: 0, duplicateReviews: 0, invalidRetries: 0, lostWork: 0, repeatedQuestions: 0, unexplainedBlocks: 0 };
  const families = {}, failures = [], unknown = { blocked: [], other: [] };
  const seen = new Map();
  for (const row of rows) {
    if (seen.has(row.id)) failures.push({ id: row.id, error: "duplicado" });
    seen.set(row.id, row);
  }
  for (const scenario of cases) {
    const { id, family } = scenario;
    const expected = { stage: scenario.input.observation.stage ?? "unknown", ...scenario.expected };
    const counts = families[family] ??= { total: 0, passed: 0 };
    counts.total++;
    const row = seen.get(id);
    seen.delete(id);
    if (!row?.actual) {
      failures.push({ id, error: row?.error || "ausente" });
      continue;
    }
    const { actual } = row;
    if (actual.cause === "unknown") unknown[actual.action === "blocked" ? "blocked" : "other"].push(id);
    const violations = Object.entries(regressions(scenario, row)).filter(([, hit]) => hit).map(([key]) => key);
    for (const key of violations) counters[key]++;
    const matches = expected.message && actual.message?.includes(expected.message)
      ? same({ ...actual, message: expected.message }, expected) : same(actual, expected);
    if (violations.length || !matches) failures.push({ id, expected, actual, violations });
    else counts.passed++;
  }
  for (const id of seen.keys()) failures.push({ id, error: "fuera del corpus" });
  return { ok: !failures.length, digest, families, counters, unknown, failures };
}

async function measure() {
  if (sha256Fingerprint("resilience/v1", v1) !== originalDigest) throw new Error("Ha cambiado el corpus v1 o sus expectativas");
  if (sha256Fingerprint("resilience/v2", { fixture, cases }) !== digest) throw new Error("Ha cambiado el corpus v2 o sus expectativas");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-resilience-"));
  const packages = new Map(), rows = [];
  try {
    for (const scenario of cases) {
      const { id, host, installation } = scenario;
      const key = host + "/" + installation;
      if (!packages.has(key)) packages.set(key, generate(dir, scenario));
      try {
        rows.push(await simulate(scenario, packages.get(key), path.join(dir, id)));
      } catch (error) {
        rows.push({ id, error: error.message });
      }
    }
    return rows;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (require.main === module) {
  measure().then(rows => {
    const report = score(rows);
    console.log(JSON.stringify({ ...report, simulated: cases.map(({ host, installation, id, family, input }, i) =>
      ({ host, installation, version: "double-v1", id, family, mode: input.mode, hooks: input.hooks, ...rows[i].actual })) }, null, 2));
    if (!report.ok) process.exitCode = 1;
  });
}

module.exports = { measure, score };
