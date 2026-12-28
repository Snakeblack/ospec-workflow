"use strict";

const { execFileSync } = require("node:child_process");
const { realpathSync } = require("node:fs");
const path = require("node:path");
const { testedCommit, validatedRun, workflow, success, validId } = require("./reuse-validation.js");

const repo = "Snakeblack/ospec-workflow";
const official = value => value.id === 1249002903 && value.full_name === repo;
const workflowId = 294649841;
const timestamp = value => new Date(value).toISOString().replace(".000Z", "Z") === value ? Date.parse(value) : NaN;

function recent(run, time) {
  const created = timestamp(run.created_at), updated = timestamp(run.updated_at);
  return created <= updated && updated <= time && time <= created + 24 * 60 * 60 * 1000;
}

// Actions deja el nombre de la matriz sin expandir cuando omite el job.
function skippedMatrix({ jobs, total_count }, push) {
  const expected = new Map([
    ["reuse", "success"], ["coverage", "skipped"],
    ["Validate (${{ matrix.os }}${{ ((matrix.shard && format(' {0}', matrix.shard)) || '') }})", "skipped"],
  ]);
  if (!Array.isArray(jobs) || total_count !== jobs.length || jobs.length !== expected.size) return false;
  const ids = new Set();
  for (const job of jobs) {
    if (!validId(job.id) || ids.has(job.id) || job.run_id !== push.id || job.head_sha !== push.head_sha ||
        job.run_attempt !== 1 || job.status !== "completed" || job.conclusion !== expected.get(job.name) ||
        !expected.delete(job.name)) return false;
    ids.add(job.id);
  }
  return true;
}

// testedCommit exige Verify en la PR. Conservamos además los pasos de
// preparación que comprueba en un push directo.
function prepared({ jobs }) {
  return Array.isArray(jobs) && jobs.length === 10 && jobs.every(job => {
    if (job.name === "reuse") return true;
    const required = job.name === "coverage" ? ["Run actions/checkout@v7"] : ["Checkout", "Setup Node", "Setup Go"];
    if (job.name.includes("ubuntu")) required.push("Setup Bun for test parity");
    return required.every(name => {
      const matches = job.steps.filter(step => step.name === name);
      return matches.length === 1 && success(matches[0]);
    });
  });
}

function originalRun(push, tree, read, api, now) {
  const git = (...args) => read("--no-replace-objects", ...args);
  const env = {
    GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_ID: String(push.repository.id),
    GITHUB_RUN_ID: String(push.id), GITHUB_SHA: push.head_sha, BEFORE: git("rev-parse", "HEAD^1"),
    GH_TOKEN: true, // gh gestiona la autenticación fuera del comparador.
  };
  let original;
  const id = validatedRun(env, git, route => {
    if (route === `actions/runs/${push.id}`) return push;
    // validatedRun contrasta el SHA del merge con el push y el segundo
    // padre con la PR oficial antes de usarlos en cada consulta.
    const data = api(route);
    if (route.startsWith("actions/workflows/")) {
      if (!Array.isArray(data.workflow_runs)) return null;
      [original] = data.workflow_runs;
      if (!recent(original, now()) || original.id === push.id || !Array.isArray(original.pull_requests) ||
          timestamp(original.updated_at) > timestamp(push.updated_at)) return null;
    }
    if (route.startsWith("actions/runs/") && !prepared(data)) return null;
    if (route.startsWith("git/commits/") && data.tree.sha !== tree) return null;
    return data;
  });
  return id && recent(original, now()) ? id : null;
}

function startEvidence({ root, git, head, tree, checks, onEvent }, exec = execFileSync, now = Date.now) {
  try {
    if (checks.length !== 1 || checks[0].name !== "test" || checks[0].command !== "node scripts/check.js" ||
        checks[0].paths || realpathSync(root) !== realpathSync(path.join(__dirname, ".."))) return false;
    const read = (...args) => {
      // En un clon parcial los objetos ausentes obligan a comprobar en local.
      const result = git(args, { GIT_NO_LAZY_FETCH: "1" });
      if (result.status !== 0) throw Error("git");
      return result.stdout.trimEnd();
    };
    const origin = read("remote", "get-url", "--all", "origin");
    if (![`https://github.com/${repo}.git`, `git@github.com:${repo}.git`].includes(origin)) return false;
    const [top, main, original, ...extra] = read("--no-replace-objects", "rev-parse", "--show-toplevel",
      "refs/remotes/origin/main", "HEAD^{tree}").split(/\r?\n/);
    if (extra.length || realpathSync(top) !== realpathSync(root) || main !== head || original !== tree ||
        ![head, tree].every(id => /^[0-9a-f]{40}$/.test(id))) return false;
    // status puede ocultar cambios con assume-unchanged o skip-worktree.
    const files = read("ls-files", "-v", "-z");
    if (!files.startsWith("H ") || /\0(?!H |$)/.test(files)) return false;

    const api = route => JSON.parse(exec("gh", ["api", "--hostname", "github.com", `repos/${repo}/${route}`],
      { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "pipe"] }));
    const runs = api(`actions/workflows/${workflowId}/runs?event=push&branch=main&per_page=1`);
    if (!validId(runs.total_count) || !Array.isArray(runs.workflow_runs) || runs.workflow_runs.length !== 1) return false;
    const [run] = runs.workflow_runs;
    if (!validId(run.id) || !official(run.repository) || !official(run.head_repository) ||
        run.workflow_id !== workflowId || run.path !== workflow || run.run_attempt !== 1 ||
        run.event !== "push" || run.head_branch !== "main" || run.head_sha !== head || !success(run)) return false;
    if (!recent(run, now())) return false;
    const jobs = api(`actions/runs/${run.id}/attempts/1/jobs`);
    let id = run.id;
    if (testedCommit(jobs, run) !== head) {
      if (!skippedMatrix(jobs, run)) return false;
      id = originalRun(run, tree, read, api, now);
    }
    if (!id || !recent(run, now())) return false;
    onEvent(`checks on HEAD: https://github.com/${repo}/actions/runs/${id}`);
    return true;
  } catch {
    return false;
  }
}

module.exports = { startEvidence };

if (require.main === module) {
  require("../scripts/ospec.js").main(["auto", "start", ...process.argv.slice(2)], startEvidence)
    .then(code => { process.exitCode = code; });
}
