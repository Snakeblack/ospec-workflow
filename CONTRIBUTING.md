# Contributing to ospec-workflow

Thanks for your interest in improving this plugin. The repository is built
with its own workflow: every code change runs through IDD (impact-driven
development) with the `ospec` CLI, and SDD stays available on request.

## Ground rules

- **Trust surface first.** Any change to `.plugin.json`, `.claude-plugin/plugin.json`,
  `.mcp.json`, `hooks/hooks.json`, or `scripts/hooks/` changes the local execution and trust
  surface. Call it out explicitly in the PR description.
- **Single source of truth.** The README, the manifest, and the actual repo
  structure must agree. If you add a command, agent, hook, or MCP server,
  update the README and the relevant `docs/` page in the same PR.
- **The repository is the state.** An IDD change lives in `idd/<change>/`
  and is archived under `idd/archive/` by `ospec close`; an SDD change lives in
  `openspec/changes/`. `.ospec/cache` and `.ospec/session` are auxiliary hints,
  never the source of truth.

## Workflow

- Open each change with `node scripts/ospec.js record intent`, declare its plan
  with `ospec signals` and follow `ospec next` until `ospec close` succeeds
  (`skills/idd/SKILL.md` is the protocol). The obligations follow the impact:
  `idd/config.yaml` maps this repository's contract, data and hook paths.
- Use SDD (`/sdd-new`) only when you want the proposal, specs and design written
  and approved before any code.

### Local CLI

On Linux x64, the development launcher `bin/ospec` prefers Bun 1.5.0 on
`PATH` for commands beginning with `status`, `next`, `team` or `auto status`.
It disables automatic installs, Bun configuration, `BUN_OPTIONS` and dotenv
loading, then runs the CLI in your working directory. Other invocations,
platforms and failed or mismatched version probes use Node. A failed
command runs only once. The verified plugin keeps its bundled Node launcher.

With one open change and an active automatic run on Linux x64, median
times in milliseconds for `node scripts/ospec.js` (Node 26.15.1) and
`bin/ospec` (including selection) were 61.3 and 48.2 for `status`, 205.3
and 161.2 for `next`, 60.5 and 45.7 for `team`, and 59.7 and 44.9 for
`auto status`. To repeat, use `TMPDIR=/var/tmp` and `--json`, warm each
once, alternate order over 12 pairs and compare both output streams and
exit codes. These local timings depend on project state and cover only
those queries.

### Starting a batch after a green push

Follow the preflight in `AGENTS.md`, create the new branch at the freshly
fetched `origin/main` and wait for **Validate Harness** on that push. From
the clean repository root, opt in for this batch with the usual start options.

```sh
TMPDIR=/var/tmp node .github/auto-start.js --host codex --item "Describe the next change"
```

Use the official HTTPS or SSH origin ending in `.git`. The launcher reads the
latest push to `main` and its jobs with two `gh api` calls to
`github.com/Snakeblack/ospec-workflow`. It sends no request text or unverified
local SHA. The push must match HEAD and the sole check must be
`test: node scripts/check.js`. The `checks on HEAD` link points to the run
that passed all eight shards and coverage, including platform cases.

If only `reuse` passed and Actions skipped the matrix and coverage, the
launcher makes up to four more calls for the merged PR, its workflow run,
its jobs and the commit they verified. Every run used must be a successful
first attempt created within the last 24 hours.
The tested merge must match the local tree and both parents in order.
The PR head must contain that tree and validation controls must be unchanged
from the first parent. Missing access or any doubt runs the local checks.
A changed base or dirty tree stops admission. Use `bin/ospec auto status` and
`bin/ospec auto resume` as usual. Ordinary starts and change checks stay local.
A local check reporting zero tests or only skipped tests stops the batch
before its first turn. Commands such as linters can succeed without a test
count. Each change still needs its own checks before closing.

On Linux x64 with Node 22.24.0 and base `d12cc6ee`, the provider alone took
a median 8.66 ms for a direct push and 16.40 ms for PR reuse. To repeat, time
21 calls to `startEvidence` after one warm-up per route. Use real Git reads and
adapt the simulated successful responses in `scripts/ci/reuse-validation.test.js`
to the checkout's merge, tree and parents. This excludes network and host
checks and does not establish an end-to-end speedup.

## Tests

Use the same local gate as CI (`ospec check` runs it):

```powershell
node scripts/check.js
```

It runs the Node test files in parallel. Next, one file at a time, it runs the
remaining tests in `SERIAL_TESTS` of `scripts/check.js`. Many depend on a real
deadline, such as the 4 s of the hooks launcher or the 1 s budget of a
linear-time test. A new test of that kind goes in that list.
`scripts/check.test.js` fails when a test file that measures wall time with
`process.hrtime` or `performance.now` is missing from the serial phase.

Only on Linux without arguments, four files isolated for Windows contention
run in parallel with separate temporary fixtures. Check their actual limits
before extending this list. Each Git call in `idd-nudge` has 3 s, the two
writers in `idd-store` have 200 lock retries at 15 ms with a 5 s stale lock,
`auto-host-antigravity` has 30 s per probe and `install-codex-env-isolation`
has 180 s for its nested suite. On Linux x64 with Node 26.15.1, running just
these four with `node --test --test-concurrency=N` (N = 1, 4, 4, 1) took
3.12, 1.64, 1.69 and 3.14 s respectively. Four simultaneous groups of four
finished in 3.20–3.27 s each. All runs passed 47 cases. These measurements
do not establish a full-suite speedup or cover slower hosts.

Ten files retain explicit wall-clock assertions. The other seven stay serial
because they exercise the hook launcher (`codex-hook-shell`, `ospec-hooks-launch`,
`codex-plugin-runtime`), page loads (`checks-greenfield`), timed child processes
(`pre-tool-use-auto`, `codex-marketplace`) or cancellation and timeouts
(`headless-session`). Their margins under contention remain unverified.

CI splits the files across shards with `--shard <index>/<total>`.
`node --test` runs the tests of one file in sequence, so a long test file sets
the time of its shard: split it by area into `<name>.<area>.test.js` beside
the module, as `scripts/ospec.<area>.test.js` does. The pre-commit runs those
files whenever `<name>.js` changes.

For a quick local iteration on Linux x64, put Bun 1.5.0 on `PATH` and run
`node scripts/bun-tests.js`. It runs the measured selection in up to eight
groups with file isolation. To narrow it, pass exact paths such as
`scripts/lib/idd-check.test.js scripts/lib/idd-facts.test.js`. Unknown paths
and duplicates fail. With another platform or Bun version, or without Bun,
the command warns and runs the same files with Node. Use `--node` before
the paths to force that baseline. A failed Bun run stays failed.

On Linux x64 with 16 logical CPUs, the median for 152 files was 871 ms
with Node 22.24.0 and 356 ms with Bun 1.5.0. Time both commands with
`TMPDIR=/var/tmp`, capturing output, warming each once and alternating
their order over ten pairs. The sandbox grouped Node results by file.
A separate comparison of individual names matched all 2,373 cases.
These times cover only the selection.

The full local `node scripts/check.js` compares passing Node cases per file
with the same Bun inventory during the existing parallel phase. It reads
the working tree, including staged and unstaged edits and new selected
files. A missing selected file fails. A new test file stays outside the
inventory until explicitly selected. An index-only difference hidden by a
later working-tree edit is checked only when that snapshot runs.

The reporter scans Node events once and keeps one counter per selected
file. It starts no extra tests, Bun or Git processes. Source copies work
without Git. Distributions without `scripts/bun-tests.test.js`, shards,
staged-only and release-only checks omit this comparison. Equal counts
cannot detect renamed cases or runtime differences.

Validate Harness on
Ubuntu requires Bun 1.5.0 and adds `--bun-parity` to that command. One Bun
process runs alongside the parallel Node phase. Its JUnit files and case
names must match Node's passing cases exactly, without skips. Node still
supplies both TAP reports, platform coverage and all check totals.
When changing the selection, verify counts with `node --test <file>` and
update the `name:count` entries in `scripts/bun-tests.js`. Keep tests with
deadlines, shared fixtures or runtime dependencies on Node.

The Validate Harness `coverage` job combines the eight `platform-*` artifacts.
Its summary links each case to its job and shows the OS, architecture, target,
result and skip reason. Look for `simulated` for generated adapters and `cli-*`
for real CLIs. To require a new case, tag its top-level test `[platform:target/case]`
and list it in `required` in `scripts/ci/platform-coverage.js`. Run
`node --test scripts/ci/platform-coverage.test.js` to exercise missing shards
and skipped cases in temporary copies. CI repeats this test on copies of the
downloaded reports. On Linux, `scripts/ci/worktree-preview.test.js` loads the
repository's Git suite once. Coverage requires all seven `preview/*` cases.
Other platforms and plugin copies without `.github` skip that suite.
Go jobs report native path and atomic write tests.

[Windows filesystems and WSL2](.github/workflows/windows-filesystems-wsl.yml)
runs on Mondays at 05:17 UTC and from **Actions → Run workflow** on a hosted
Windows VM. It reuses mounted volumes and creates a temporary VHDX if ReFS
is missing. Each volume runs the stop and transcript failure tests alongside
concurrent writers and readers. If no v2 distribution is found, it tries Ubuntu
24.04. A WSL2 kernel boot checks nested virtualization before the PATH tests
run with the same Node version and local stand-ins. No provider credentials are needed.

Check the job summary and `windows-native` artifact for the commit, system,
volumes, cases and missing prerequisites. A failed or unavailable environment
keeps the job red. Run `node --test scripts/ci/windows-filesystems-wsl.test.js`
to check report validation locally. Native coverage requires all three results
from the hosted job.

Publish Marketplace rehearses delivery on PRs that change the version in
`package.json`. Its three `verified-*` reports must identify the same commit,
SHA-256, Git tree and previous package from `release`. Each runner uses local
catalogs and temporary homes to install, upgrade and remove both plugins
without signing in. The test isolates Codex runtime data and collects only
cache entries Claude has marked as orphaned. Run
`node --test scripts/ci/marketplace-artifact.test.js` for offline failure cases.
The `stage` job compares paths, bytes and executable bits before bundling the
commit. On releases and manual runs, `wait` runs in parallel with `build`,
`verify` and `stage`. It waits for Validate Harness and Build ospec-hooks on
the same SHA and branch (`main` for releases, the selected branch for manual
runs). Only `publish` can push the staged commit, and only after both `stage`
and `wait` succeed. PRs skip `wait` and `publish`.

A change to `cmd/` or `internal/` also runs the Go gate of the `build-hooks`
workflow, which `ospec check` does not run. CI runs that gate on every pull
request, because the Go tests also read JS and YAML sources:

```powershell
gofmt -l cmd internal
go vet ./...
go test ./...
```

Choose tests by risk, as `skills/_shared/engineering-judgment.md` describes:
cover the behavior that could break, keep unit tests deterministic and offline,
and skip code with nothing to get wrong.

Hook scripts use CommonJS `require` and `node:*` builtins only — no
third-party runtime dependencies.

## Commits and versioning

- Use conventional-commit style prefixes (`feat:`, `fix:`, `docs:`, `chore:`,
  `refactor:`) — the history already follows this.
- **No model/tool attribution.** Commit messages and pull requests (title, body,
  comments) MUST NOT credit an AI model or coding tool: no `*-by:` trailer naming
  one, no "Generated with/by <tool>" line, no 🤖 footer. Naming the agent a change
  is about is fine (`fix(claude): …`), and so is a human `Co-Authored-By:`.
  This applies to human and AI contributors alike — see
  `rules/no-model-attribution.instructions.md`.
- **Git hooks.** Run `npm install` once after cloning (or
  `npm run setup:git-hooks`): it installs the `pre-commit` hook (staged checks,
  Strict TDD) and the `commit-msg` hook that rejects model attribution, in the
  hooks folder git uses, which a linked worktree shares with the main
  repository. With `core.hooksPath` set, setup writes nothing there and prints
  the two lines to add. `ospec doctor` warns while either hook is missing; CI
  checks the PR commits, title and body either way.
- Bump the version in `package.json`, `openspec/config.yaml`, `.plugin.json`
  and `.claude-plugin/plugin.json` together (`scripts/manifest-sync.test.js`
  keeps them equal) per [SemVer](https://semver.org/): patch for non-behavioral fixes, minor for
  backward-compatible capability, major for breaking the trust surface or phase
  contracts. Record the change in `CHANGELOG.md`.
- **One delivery at a time.** By default, group two small, related, low-risk
  changes in one `ospec auto` run with one commit per change, one PR and at
  most one version. Keep each change's checks and approvals. Deliver large,
  sensitive or unrelated changes separately, following [AGENTS.md](AGENTS.md).
- **400 lines per delivery.** Before the release commit, add up the additions
  and deletions in the combined diff against the base. Exclude only generated
  files and lockfiles and list them in the PR. If the work exceeds 400 lines,
  ask the user to choose a split or a documented `size:exception` per
  `chained-pr`. If only a purely mechanical release commit pushes it over 400
  and `node scripts/check.js --release <tree>` passes, keep one PR without
  `size:exception` or a chain. Substantive edits always count.
- **Outside a run, one commit per work unit.** A unit is the smallest part of
  a change that reverts alone and passes the checks. Add another commit only
  for a second unit, never per file or per step.
- **Not every PR publishes a version.** Only a PR that changes what the plugin
  delivers carries the release commit, and its version includes every change
  merged since the previous one. A PR of documentation, roadmap, CI, tests or
  bench merges without a version and leaves its line under `## [Unreleased]`.
  [AGENTS.md](AGENTS.md) lists the paths.

## Reporting issues

Open a GitHub issue with the plugin version, your VS Code version, and whether
hooks/MCP were enabled. For security-sensitive reports, follow
[`SECURITY.md`](SECURITY.md) instead of opening a public issue.
