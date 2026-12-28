"use strict";

const { execFileSync } = require("node:child_process");
const { realpathSync } = require("node:fs");
const path = require("node:path");
const { testedCommit, workflow, success, validId } = require("./reuse-validation.js");

const repo = "Snakeblack/ospec-workflow";
const official = value => value.id === 1249002903 && value.full_name === repo;
const workflowId = 294649841;
const timestamp = value => new Date(value).toISOString().replace(".000Z", "Z") === value ? Date.parse(value) : NaN;

function startEvidence({ root, git, head, tree, checks, onEvent }, exec = execFileSync, now = Date.now) {
  try {
    if (checks.length !== 1 || checks[0].name !== "test" || checks[0].command !== "node scripts/check.js" ||
        checks[0].paths || realpathSync(root) !== realpathSync(path.join(__dirname, ".."))) return false;
    const read = (...args) => {
      const result = git(args);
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

    // Solo rutas fijas y el id devuelto por Actions. Ningún dato del checkout.
    const api = route => JSON.parse(exec("gh", ["api", "--hostname", "github.com", `repos/${repo}/actions/${route}`],
      { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "pipe"] }));
    const runs = api(`workflows/${workflowId}/runs?event=push&branch=main&per_page=1`);
    if (!validId(runs.total_count) || !Array.isArray(runs.workflow_runs) || runs.workflow_runs.length !== 1) return false;
    const [run] = runs.workflow_runs;
    if (!validId(run.id) || !official(run.repository) || !official(run.head_repository) ||
        run.workflow_id !== workflowId || run.path !== workflow || run.run_attempt !== 1 ||
        run.event !== "push" || run.head_branch !== "main" || run.head_sha !== head || !success(run)) return false;
    const created = timestamp(run.created_at), updated = timestamp(run.updated_at);
    const expires = created + 24 * 60 * 60 * 1000;
    const time = now();
    if (!(created <= updated && updated <= time && time <= expires)) return false;
    const jobs = api(`runs/${run.id}/attempts/1/jobs`);
    if (testedCommit(jobs, run) !== head || now() > expires) return false;
    onEvent(`checks on HEAD: https://github.com/${repo}/actions/runs/${run.id}`);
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
