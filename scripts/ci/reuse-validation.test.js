"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { readYamlScalar } = require("../lib/yaml-lite.js");

const file = ".github/workflows/validate-harness.yml";
const workflow = fs.readFileSync(path.resolve(__dirname, "../..", file), "utf8");
const job = (name, ...keys) => readYamlScalar(workflow, ["jobs", name, ...keys]);

test("main omite la segunda matriz y su cobertura solo si hay confirmación explícita", () => {
  const fallback = "${{ !cancelled() && (github.event_name != 'push' || needs.reuse.result != 'success' || needs.reuse.outputs.confirmed != 'true') }}";
  assert.equal(job("validate", "if"), fallback, "main vuelve a ejecutar las ocho particiones pese a la validación de la PR");
  assert.equal(job("coverage", "if"), fallback);
  assert.equal(job("validate", "needs"), "reuse");
  assert.equal(job("coverage", "needs"), "[reuse, validate]");
  assert.equal(job("reuse", "if"), "github.event_name == 'push' && github.ref == 'refs/heads/main' && !github.event.forced && github.run_attempt == 1");
  assert.equal(job("reuse", "outputs", "confirmed"), "${{ steps.match.outputs.confirmed }}");
  assert.doesNotMatch(workflow, /: write\b/);
  assert.match(workflow, /git show "\$BEFORE:\.github\/reuse-validation\.js" > "\$RUNNER_TEMP\/reuse-validation\.cjs"/);
  assert.equal(workflow.split("Verify ${{ github.sha }} (${{ github.ref }} into ${{ github.base_ref }})").length, 3);
  assert.equal(workflow.split('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"').length, 3);
  assert.equal(workflow.match(/^ +- os: /gm).length, 8);
});

const [merge, tree, base, head, tested] = [..."abcde"].map(c => c.repeat(40));
const ok = { status: "completed", conclusion: "success" };
const repo = { id: 8, full_name: "owner/repo" };
const names = ["ubuntu-latest", "macos-latest 1/3", "macos-latest 2/3", "macos-latest 3/3",
  "windows-latest 1/4", "windows-latest 2/4", "windows-latest 3/4", "windows-latest 4/4"];

function decide(change = () => {}) {
  const env = { GITHUB_REPOSITORY: repo.full_name, GITHUB_REPOSITORY_ID: "8", GITHUB_RUN_ID: "11",
    GITHUB_SHA: merge, BEFORE: base, GH_TOKEN: "test" };
  const push = { id: 11, workflow_id: 7, path: file, event: "push", head_sha: merge, head_branch: "main", repository: repo };
  const pr = { number: 750, merged_at: "2026-12-27T18:00:00Z", merge_commit_sha: merge,
    head: { ref: "fix/one", sha: head, repo }, base: { ref: "main", sha: base, repo } };
  const run = { ...push, ...ok, id: 10, event: "pull_request", head_repository: repo, head_sha: head,
    head_branch: pr.head.ref, run_attempt: 1, pull_requests: [] };
  const runs = { total_count: 1, workflow_runs: [run] };
  const identity = { run_id: 10, run_attempt: 1, head_sha: head };
  const jobs = [...names, "coverage"].map((os, i) => {
    const steps = [`Verify ${tested} (refs/pull/750/merge into main)`];
    if (i === 8) steps.push("Platform coverage", "Counterproof on isolated copies");
    else steps.push("Run validation harness");
    if ([0, 1, 4].includes(i)) steps.push("Codex marketplace smoke test");
    if (!i) steps.push("Claude CLI");
    return { ...identity, ...ok, id: i + 1, name: i === 8 ? os : `Validate (${os})`,
      steps: steps.map(name => ({ name, ...ok })) };
  });
  jobs.push({ ...identity, id: 10, name: "reuse", status: "completed", conclusion: "skipped" });
  const commit = { sha: tested, tree: { sha: tree }, parents: [{ sha: base }, { sha: head }] };
  const refs = [merge, tree, tree, base, head];
  const responses = {
    "actions/runs/11": push,
    [`commits/${merge}/pulls`]: [pr],
    [`actions/workflows/7/runs?event=pull_request&head_sha=${head}`]: runs,
    "actions/runs/10/attempts/1/jobs": { jobs, total_count: jobs.length },
    [`git/commits/${tested}`]: commit,
  };
  const context = { env, push, pr, run, runs, jobs, commit, refs, responses };
  change(context);
  function git(command, ...args) {
    if (command === "rev-parse") return refs.join("\n");
    if (command !== "diff" || args.includes(context.changed)) throw Error("diff");
  }
  const { validatedRun } = require("../../.github/reuse-validation.js");
  return validatedRun(env, git, route => {
    if (!responses[route]) throw Error("403");
    return responses[route];
  });
}

test("una sola PR local con los nueve checkouts verificados basta aunque pull_requests quede vacío", () => {
  assert.equal(decide(), 10);
  assert.equal(decide(({ jobs }) => jobs.reverse()), 10);
  assert.equal(decide(({ run, pr }) => run.pull_requests.push(pr)), 10);
});

test("cualquier duda sobre el contexto o los controles conserva la batería", () => {
  for (const change of [
    c => delete c.env.GH_TOKEN, c => c.env.BEFORE = head, c => c.refs.pop(), c => c.refs.push(tree),
    c => c.refs[2] = head, c => c.push.head_sha = tested, c => c.push.head_branch = "release",
    c => c.pr.base.sha = tree, c => c.env.GITHUB_REPOSITORY_ID = "9",
    c => c.pr.merged_at = null, c => c.pr.merge_commit_sha = head, c => c.pr.head.sha = merge,
    c => c.pr.base.ref = "other", c => c.pr.head.repo = { ...repo, id: 9 },
    c => c.run.repository = { ...repo, id: 9 }, c => c.run.head_repository = { ...repo, full_name: "fork/repo" },
    c => c.run.workflow_id++, c => c.run.path = "other.yml", c => c.run.event = "push",
    c => c.run.head_sha = merge, c => c.run.head_branch = "other", c => c.run.pull_requests.push({ number: 751 }),
    c => c.run.run_attempt++, c => c.runs.total_count++, c => c.runs.workflow_runs.push(c.run),
    c => c.run.status = "in_progress", c => c.run.conclusion = "failure", c => delete c.responses["actions/runs/11"],
    c => delete c.responses[`git/commits/${tested}`],
  ]) assert.equal(decide(change), null, String(change));
  for (const changed of [".github", "scripts/check.js", "scripts/ci", "scripts/configure/codex-marketplace-smoke.js"]) {
    assert.equal(decide(c => c.changed = changed), null, changed);
  }
});

test("ni el head ni los nombres de trabajos acreditan el árbol, los padres ni la ejecución completa", () => {
  for (const change of [
    c => c.commit.sha = merge, c => c.commit.tree.sha = base, c => c.commit.parents.reverse(),
    c => c.commit.parents[0].sha = tree, c => c.commit.parents[1].sha = tree, c => c.commit.parents.push({ sha: tree }),
    c => c.jobs.splice(8, 1), c => c.jobs[3].name = c.jobs[2].name, c => c.jobs[4].id = 1,
    c => c.jobs[0].run_attempt++, c => c.jobs[1].run_id++, c => c.jobs[5].head_sha = tested,
    c => c.jobs[4].conclusion = "cancelled", c => c.jobs[8].conclusion = "skipped",
    c => c.jobs[2].steps.shift(), c => c.jobs[4].steps.pop(), c => c.jobs[8].steps.pop(),
    c => c.jobs[0].steps[1].conclusion = "skipped", c => c.jobs[7].steps[0].conclusion = "failure",
    c => c.jobs[3].steps[0].name = `Verify ${head} (refs/pull/750/merge into main)`,
    c => c.jobs[8].steps[0].name = `Verify ${tested} (refs/pull/750/merge into other)`,
  ]) assert.equal(decide(change), null, String(change));
});

test("[REQ-idd-031] el push oficial reciente exige las ocho particiones y cobertura propias o de su PR", () => {
  const head = "a".repeat(40), tree = "b".repeat(40);
  const { startEvidence } = require("../../.github/auto-start.js");
  const root = fs.realpathSync(path.resolve(__dirname, "../.."));
  const repo = { id: 1249002903, full_name: "Snakeblack/ospec-workflow" };
  const now = Date.parse("2026-12-28T02:00:00Z");
  const ok = { status: "completed", conclusion: "success" };
  const run = { ...ok, id: 123, workflow_id: 294649841, path: ".github/workflows/validate-harness.yml",
    repository: repo, head_repository: repo, head_sha: head, head_branch: "main", event: "push",
    run_attempt: 1, created_at: "2026-12-27T02:00:00Z", updated_at: "2026-12-27T02:10:00Z" };
  const names = ["ubuntu-latest", "macos-latest 1/3", "macos-latest 2/3", "macos-latest 3/3",
    "windows-latest 1/4", "windows-latest 2/4", "windows-latest 3/4", "windows-latest 4/4"];
  const jobs = [...names.map(n => `Validate (${n})`), "coverage", "reuse"].map((name, i) => {
    const steps = i === 9 ? [] : i === 8 ? ["Run actions/checkout@v7", "Platform coverage", "Counterproof on isolated copies"]
      : ["Checkout", "Setup Node", "Setup Go", "Run validation harness"];
    if (!i) steps.push("Setup Bun for test parity", "Claude CLI");
    if ([0, 1, 4].includes(i)) steps.push("Codex marketplace smoke test");
    return { ...ok, name, id: i + 1, run_id: 123, head_sha: head, run_attempt: 1, steps: steps.map(name => ({ ...ok, name })) };
  });
  const requests = [];
  const events = [];
  function decide(change = () => {}) {
    requests.length = 0;
    events.length = 0;
    const data = structuredClone({ run, jobs, count: jobs.length, origin: "https://github.com/Snakeblack/ospec-workflow.git",
      refs: [root, head, tree], files: "H scripts/check.js\0", checks: [{ name: "test", command: "node scripts/check.js" }] });
    change(data);
    const git = ([cmd, op, arg, ...rest]) => {
      if (cmd === "--no-replace-objects" && op === "diff") {
        return { status: rest.includes(data.changed) ? 1 : 0, stdout: "" };
      }
      if (cmd === "--no-replace-objects" && arg !== "--show-toplevel") {
        return { status: 0, stdout: arg === "HEAD" ? data.merge.join("\n") : data.merge[3] };
      }
      return { status: 0, stdout: { remote: data.origin, "--no-replace-objects": data.refs.join("\n"), "ls-files": data.files }[cmd] };
    };
    return startEvidence({ root, head, tree, checks: data.checks, git, onEvent: e => events.push(e) }, (cmd, args) => {
      requests.push([cmd, ...args].join(" "));
      if (data.unavailable) throw Error("offline");
      if (data.malformed) return "{";
      if (requests.length > 2) return JSON.stringify(data.responses[args.at(-1)]);
      return JSON.stringify(requests.length === 1 ? { total_count: 7, workflow_runs: data.runs || [data.run] } : { total_count: data.count, jobs: data.jobs });
    }, () => now + (requests.length === (data.expireAt || 2) && data.expires ? 1 : 0));
  }
  assert.equal(decide(), true);
  assert.deepEqual(requests, [
    "gh api --hostname github.com repos/Snakeblack/ospec-workflow/actions/workflows/294649841/runs?event=push&branch=main&per_page=1",
    "gh api --hostname github.com repos/Snakeblack/ospec-workflow/actions/runs/123/attempts/1/jobs",
  ]);
  for (const change of [
    c => c.origin = "https://github.com/fork/ospec-workflow.git", c => c.refs[1] = tree, c => c.refs[2] = head,
    c => c.files = "h scripts/check.js\0", c => c.files += "S skipped\0", c => c.checks.pop(),
    c => c.checks[0].paths = ["src/**"], c => c.refs[0] = path.dirname(root),
    c => c.checks.push(c.checks[0]), c => c.checks[0].name = "other", c => c.checks[0].command += " --release",
  ]) {
    assert.equal(decide(change), false, String(change));
    assert.deepEqual(requests, []);
  }
  for (const change of [
    c => c.unavailable = true, c => c.malformed = true, c => c.runs = [], c => c.runs = [run, run],
    c => c.run.id = "../other", c => c.run.event = "pull_request", c => c.expires = true,
    c => c.run.head_sha = tree, c => c.run.head_branch = "release", c => c.run.workflow_id++,
    c => c.run.path = "other", c => c.run.repository.id++, c => c.run.head_repository = { ...repo, full_name: "fork/repo" },
    c => c.run.conclusion = "failure", c => c.run.status = "in_progress", c => c.run.run_attempt++,
    c => c.run.created_at = "2026-12-27T01:59:59Z", c => delete c.run.created_at, c => c.run.created_at = [run.created_at],
    c => c.run.updated_at = "2026-12-28T02:00:01Z", c => c.count++, c => c.jobs = [],
    c => { c.jobs.splice(2, 1); c.count--; }, c => c.jobs[0].head_sha = tree, c => c.jobs[1].run_id++,
    c => c.jobs[4].name = c.jobs[5].name, c => c.jobs[6].id = 2, c => c.jobs[2].run_attempt++,
    c => c.jobs.forEach(j => j.conclusion = "skipped"), c => c.jobs[8].conclusion = "skipped",
    c => c.jobs[0].steps.pop(), c => c.jobs[8].steps.pop(), c => c.jobs[3].steps.at(-1).conclusion = "skipped",
  ]) assert.equal(decide(change), false, String(change));

  const prHead = "d".repeat(40);
  const routes = [`commits/${head}/pulls`, `actions/workflows/294649841/runs?event=pull_request&head_sha=${prHead}`,
    "actions/runs/122/attempts/1/jobs", `git/commits/${tested}`].map(route => `repos/${repo.full_name}/${route}`);
  function reused(change = () => {}) {
    return decide(c => {
      c.run.created_at = "2026-12-27T02:09:00Z";
      c.merge = [head, tree, tree, base, prHead];
      c.pr = { number: 762, merged_at: c.run.created_at, merge_commit_sha: head,
        head: { ref: "fix/one", sha: prHead, repo }, base: { ref: "main", sha: base, repo } };
      c.original = { ...run, id: 122, event: "pull_request", head_branch: "fix/one", head_sha: prHead,
        updated_at: "2026-12-27T02:08:00Z", pull_requests: [] };
      c.runsPR = { total_count: 1, workflow_runs: [c.original] };
      c.matrix = c.jobs.map(job => ({ ...job, run_id: 122, head_sha: prHead,
        conclusion: job.name === "reuse" ? "skipped" : "success",
        steps: job.name === "reuse" ? [] : [...job.steps, { ...ok, name: `Verify ${tested} (refs/pull/762/merge into main)` }] }));
      c.commit = { sha: tested, tree: { sha: tree }, parents: [{ sha: base }, { sha: prHead }] };
      c.responses = { [routes[0]]: [c.pr], [routes[1]]: c.runsPR,
        [routes[2]]: { total_count: 10, jobs: c.matrix }, [routes[3]]: c.commit };
      const skipped = { ...c.jobs[0], conclusion: "skipped", steps: [] };
      c.jobs = [c.jobs[9], { ...skipped, name: "Validate (${{ matrix.os }}${{ ((matrix.shard && format(' {0}', matrix.shard)) || '') }})" },
        { ...skipped, id: 9, name: "coverage" }];
      c.count = 3;
      change(c);
    });
  }
  assert.equal(reused(), true, "el push reutilizó la validación completa de la PR");
  assert.deepEqual(events, [`checks on HEAD: https://github.com/${repo.full_name}/actions/runs/122`]);
  assert.deepEqual(requests.slice(2), routes.map(route => `gh api --hostname github.com ${route}`));
  for (const change of [
    c => c.count++, c => c.jobs[0].conclusion = "skipped", c => c.jobs[1].name = "other",
    c => c.jobs[2].conclusion = "failure", c => c.jobs[1].run_attempt++, c => c.jobs[2].id = 1,
    c => c.jobs[2].run_id++, c => c.jobs[0].head_sha = tested, c => c.changed = ".github",
    c => c.merge.push(head), c => c.merge[2] = head, c => c.merge[3] = tree,
    c => c.responses[routes[0]].push(c.pr), c => c.pr.head.repo = { ...repo, id: 8 },
    c => c.original.created_at = "2026-12-27T01:59:59Z", c => delete c.original.updated_at,
    c => c.original.updated_at = "2026-12-27T02:11:00Z", c => c.original.pull_requests = {},
    c => { c.expires = true; c.expireAt = 6; }, c => c.original.run_attempt++, c => c.runsPR.total_count++,
    c => c.original.workflow_id++, c => c.original.conclusion = "failure", c => c.original.head_sha = tested,
    c => c.matrix[0].steps.pop(), c => c.matrix[8].conclusion = "skipped", c => c.matrix[1].run_attempt++,
    c => c.matrix[3].steps.shift(), c => c.matrix[8].steps.shift(), c => c.matrix[0].steps.shift(),
    c => c.matrix[0].steps[4].conclusion = "skipped", c => c.matrix[1].steps.splice(2, 1),
    c => { c.matrix.pop(); c.responses[routes[2]].total_count--; },
    c => c.commit.tree.sha = base, c => c.commit.parents.reverse(), c => delete c.responses[routes[3]],
  ]) {
    assert.equal(reused(change), false, String(change));
    assert.deepEqual(events, []);
  }
  assert.equal(reused(c => c.merge[4] = "f".repeat(40)), false);
  assert.equal(requests.length, 3, "no consultar un segundo padre sin confirmar");
  assert.equal(reused(c => c.run.head_sha = tree), false);
  assert.equal(requests.length, 1, "no consultar el SHA local sin confirmar");
});
