"use strict";

const { execFileSync } = require("node:child_process");
const { appendFileSync } = require("node:fs");

const workflow = ".github/workflows/validate-harness.yml";
const controls = [
  ".github", ".gitattributes", "go.mod", "go.sum", "scripts/check.js", "scripts/check.test.js",
  "scripts/ci", "scripts/manifest-sync.test.js", "scripts/configure/codex-marketplace-smoke.js",
  "scripts/configure/e2e.test.js",
];
const success = item => item.status === "completed" && item.conclusion === "success";
const validId = id => Number.isSafeInteger(id) && id > 0;

// En un push se prueba head_sha. En una PR, el paso Verify de cada trabajo
// identifica el merge que Actions preparó antes de ejecutar código de la PR.
function testedCommit({ jobs, total_count }, run, number) {
  if (!Array.isArray(jobs) || total_count !== jobs.length) return null;
  const expected = new Set(["coverage", "Validate (ubuntu-latest)"]);
  for (const [os, count] of [["macos", 3], ["windows", 4]]) {
    for (let i = 1; i <= count; i++) expected.add(`Validate (${os}-latest ${i}/${count})`);
  }
  const ids = new Set();
  const push = run.event === "push";
  let sha = push ? run.head_sha : null, reuse = false;
  for (const job of jobs) {
    if (!validId(job.id) || ids.has(job.id) || job.run_id !== run.id ||
        job.run_attempt !== 1 || job.head_sha !== run.head_sha) return null;
    ids.add(job.id);
    if (job.name === "reuse" && !reuse && job.status === "completed" && job.conclusion === (push ? "success" : "skipped")) {
      reuse = true;
      continue;
    }
    if (!expected.delete(job.name) || !success(job) || !Array.isArray(job.steps)) return null;
    if (!push) {
      const checks = job.steps.filter(step => step.name.startsWith("Verify "));
      if (checks.length !== 1 || !success(checks[0])) return null;
      sha ??= /^Verify ([0-9a-f]{40}) /.exec(checks[0].name)?.[1];
      if (!sha || checks[0].name !== `Verify ${sha} (refs/pull/${number}/merge into main)`) return null;
    }
    const required = job.name === "coverage" ? ["Platform coverage", "Counterproof on isolated copies"] : ["Run validation harness"];
    if (push) {
      if (job.name === "coverage") required.push("Run actions/checkout@v7");
      else required.push("Checkout", "Setup Node", "Setup Go");
      if (job.name.includes("ubuntu")) required.push("Setup Bun for test parity");
    }
    if (/ubuntu| 1\//.test(job.name)) required.push("Codex marketplace smoke test");
    if (job.name.includes("ubuntu")) required.push("Claude CLI");
    for (const name of required) {
      const matches = job.steps.filter(step => step.name === name);
      if (matches.length !== 1 || !success(matches[0])) return null;
    }
  }
  return expected.size === 0 && (!push || reuse) ? sha : null;
}

function validatedRun(env, git, api) {
  try {
    const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: id } = env;
    if (!env.GH_TOKEN || !repo || !id) return null;
    const [sha, tree, headTree, base, head, ...extra] = git("rev-parse", "HEAD", "HEAD^{tree}", "HEAD^2^{tree}", "HEAD^@").split(/\r?\n/);
    if (extra.length || ![sha, tree, base, head].every(value => /^[0-9a-f]{40}$/.test(value)) ||
        sha !== env.GITHUB_SHA || base !== env.BEFORE || base === head) return null;
    // En una entrega serial el segundo padre ya contiene todo el árbol.
    if (headTree !== tree) return null;
    git("diff", "--quiet", "--ignore-submodules=none", base, sha, "--", ...controls);

    const push = api(`actions/runs/${id}`);
    if (String(push.id) !== id || push.path !== workflow || !validId(push.workflow_id) ||
        push.event !== "push" || push.head_branch !== "main" || push.head_sha !== sha ||
        push.repository.full_name !== repo || !validId(push.repository.id) ||
        String(push.repository.id) !== env.GITHUB_REPOSITORY_ID) return null;
    const local = source => source.id === push.repository.id && source.full_name === repo;
    const pulls = api(`commits/${sha}/pulls`);
    if (!Array.isArray(pulls) || pulls.length !== 1) return null;
    const [pr] = pulls;
    if (!validId(pr.number) || !pr.merged_at || pr.merge_commit_sha !== sha || pr.base.ref !== "main" || pr.base.sha !== base ||
        !local(pr.base.repo) || !local(pr.head.repo) || !pr.head.ref || pr.head.sha !== head) return null;

    // Tras el merge, pull_requests puede estar vacío y head_sha sigue
    // identificando la rama. Solo sirve para localizar la ejecución.
    const runs = api(`actions/workflows/${push.workflow_id}/runs?event=pull_request&head_sha=${head}`);
    if (runs.total_count !== 1 || runs.workflow_runs.length !== 1) return null;
    const [run] = runs.workflow_runs;
    if (!validId(run.id) || run.workflow_id !== push.workflow_id || run.path !== workflow ||
        run.event !== "pull_request" || run.head_sha !== head || run.head_branch !== pr.head.ref ||
        !local(run.repository) || !local(run.head_repository) || run.run_attempt !== 1 || !success(run) ||
        run.pull_requests.length > 1 || run.pull_requests.some(p =>
          p.number !== pr.number || p.base.sha !== base || p.head.sha !== head)) return null;

    const tested = testedCommit(api(`actions/runs/${run.id}/attempts/1/jobs`), run, pr.number);
    if (!tested) return null;
    const commit = api(`git/commits/${tested}`);
    if (commit.sha !== tested || commit.tree.sha !== tree || !Array.isArray(commit.parents) || commit.parents.length !== 2 ||
        commit.parents[0].sha !== base || commit.parents[1].sha !== head) return null;
    return run.id;
  } catch {
    // Un error de Git, permisos o respuesta incompleta exige la matriz.
    return null;
  }
}

module.exports = { validatedRun, testedCommit, workflow, success, validId };

if (require.main === module) {
  const exec = (command, ...args) => execFileSync(command, args, { encoding: "utf8", timeout: 10000, stdio: "pipe" }).trim();
  const run = validatedRun(process.env, (...args) => exec("git", ...args),
    path => JSON.parse(exec("gh", "api", `repos/${process.env.GITHUB_REPOSITORY}/${path}`)));
  if (run) {
    console.log(`Validación completa en ${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${run}`);
    appendFileSync(process.env.GITHUB_OUTPUT, "confirmed=true\n");
  } else console.log("Sin validación equivalente. Se ejecuta la matriz completa.");
}
