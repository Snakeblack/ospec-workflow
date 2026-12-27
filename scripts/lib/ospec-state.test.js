"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  RUNTIME_EVENT_RELATIVE_PATH,
  CONTEXT_MEASUREMENT_FILE_NAME,
  appendContextMeasurement,
  PHASE_COST_FILE_NAME,
  appendPhaseCost,
  appendRuntimeEvent,
  detectSpecDrift,
  findActiveChanges,
  findOpenSpecRoot,
  matchesGlobs,
  readBackendMode,
  readBaselineState,
  readStagedFiles,
  readState,
  projectPhaseCompletion,
  setPhaseSummary,
  withAppendLock,
  withFileLock,
  writeSessionSummary,
} = require("./ospec-state.js");

async function createWorkspace(t) {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "ospec-state-"));

  t.after(() => fs.rm(workspace, { recursive: true, force: true }));
  return workspace;
}

async function createChange(workspace, name, state) {
  const changePath = path.join(workspace, "openspec", "changes", name);

  await fs.mkdir(changePath, { recursive: true });
  await fs.writeFile(path.join(changePath, "state.yaml"), state);
  return changePath;
}

test("finds the OpenSpec root when present", async (t) => {
  const workspace = await createWorkspace(t);

  assert.equal(await findOpenSpecRoot(workspace), null);
  await fs.mkdir(path.join(workspace, "openspec"));
  assert.equal(
    await findOpenSpecRoot(workspace),
    path.join(workspace, "openspec"),
  );
});

test("reads state metadata from a change directory or state path", async (t) => {
  const workspace = await createWorkspace(t);
  const changePath = await createChange(
    workspace,
    "add-export",
    "change:\n  status: blocked\n  current_phase: apply\n",
  );
  const fromDirectory = await readState(changePath);
  const fromFile = await readState(path.join(changePath, "state.yaml"));

  assert.equal(fromDirectory.directoryName, "add-export");
  assert.equal(fromDirectory.status, "blocked");
  assert.equal(fromDirectory.content, fromFile.content);
  assert.equal(await readState(path.join(workspace, "missing")), null);
});

test("readState recovers an orphaned state.yaml.bak before reading (CRITICAL remediation)", async (t) => {
  const workspace = await createWorkspace(t);
  const changePath = path.join(workspace, "openspec", "changes", "orphan-bak-change");

  await fs.mkdir(changePath, { recursive: true });
  // Simulate a crash right after the rename-fallback's backup step: target is
  // missing, only the .bak sibling survives.
  await fs.writeFile(
    path.join(changePath, "state.yaml.bak"),
    "change: orphan-bak-change\nstatus: active\n",
  );

  const state = await readState(changePath);

  assert.ok(state, "expected readState to recover the orphaned .bak and return state");
  assert.equal(state.status, "active");
  await assert.rejects(
    fs.stat(path.join(changePath, "state.yaml.bak")),
    { code: "ENOENT" },
  );
  const recovered = await fs.readFile(path.join(changePath, "state.yaml"), "utf8");
  assert.match(recovered, /status: active/);
});

test("prefers change status over a top-level status", async (t) => {
  const workspace = await createWorkspace(t);
  const changePath = await createChange(
    workspace,
    "status-priority",
    "status: completed\nchange:\n  status: active\n",
  );

  assert.equal((await readState(changePath)).status, "active");
});

test("returns active changes newest first and excludes archive and terminal states", async (t) => {
  const workspace = await createWorkspace(t);
  const oldChange = await createChange(workspace, "old", "status: active\n");
  const completed = await createChange(
    workspace,
    "completed",
    "status: completed\n",
  );
  const recent = await createChange(
    workspace,
    "recent",
    "change:\n  status: blocked\n",
  );
  await fs.mkdir(
    path.join(workspace, "openspec", "changes", "archive", "archived"),
    { recursive: true },
  );
  const oldTime = new Date("2026-06-10T08:00:00.000Z");
  const recentTime = new Date("2026-06-10T10:00:00.000Z");

  await fs.utimes(path.join(oldChange, "state.yaml"), oldTime, oldTime);
  await fs.utimes(
    path.join(completed, "state.yaml"),
    new Date("2026-06-10T11:00:00.000Z"),
    new Date("2026-06-10T11:00:00.000Z"),
  );
  await fs.utimes(path.join(recent, "state.yaml"), recentTime, recentTime);

  const active = await findActiveChanges(
    path.join(workspace, "openspec"),
  );

  assert.deepEqual(
    active.map(({ directoryName }) => directoryName),
    ["recent", "old"],
  );
});

test("writes a change-scoped session summary and skips unchanged content", async (t) => {
  const workspace = await createWorkspace(t);
  const changePath = await createChange(
    workspace,
    "add-export",
    "status: active\n",
  );

  const first = await writeSessionSummary(changePath, "# Summary\n");
  const second = await writeSessionSummary(changePath, "# Summary\n");

  assert.equal(first.status, "written");
  assert.equal(second.status, "fresh");
  assert.equal(
    first.path,
    ".ospec/session/add-export/session-summary.md",
  );
  assert.equal(await fs.readFile(first.absolutePath, "utf8"), "# Summary\n");
});

test("appends runtime events without serializing workspace metadata", async (t) => {
  const workspace = await createWorkspace(t);
  const event = {
    workspace,
    timestamp: "2026-06-10T10:35:00+02:00",
    agent: "sdd-apply",
    skill_resolution: "fallback-registry",
    action: "refresh-registry-next-delegation",
  };

  const first = await appendRuntimeEvent(event);
  await appendRuntimeEvent({ ...event, agent: "sdd-spec" });
  const lines = (await fs.readFile(first.absolutePath, "utf8"))
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));

  assert.equal(first.path, RUNTIME_EVENT_RELATIVE_PATH);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].workspace, undefined);
  assert.equal(lines[0].agent, "sdd-apply");
  assert.equal(lines[1].agent, "sdd-spec");
});

test("appendRuntimeEvent serializes concurrent writers without corrupting lines", async (t) => {
  const workspace = await createWorkspace(t);
  const count = 40;

  // Parallel sub-agents each fire subagent-stop -> appendRuntimeEvent at once.
  // Every line must remain whole JSON and every event must survive.
  const results = await Promise.all(
    Array.from({ length: count }, (_unused, i) =>
      appendRuntimeEvent({ workspace, seq: i, payload: "x".repeat(300) }),
    ),
  );

  const lines = (await fs.readFile(results[0].absolutePath, "utf8"))
    .trim()
    .split(/\r?\n/);

  assert.equal(lines.length, count, "no line may be lost or merged");
  const seqs = lines.map((line) => JSON.parse(line).seq).sort((a, b) => a - b);
  assert.deepEqual(seqs, Array.from({ length: count }, (_unused, i) => i));
});

test("appendRuntimeEvent reclaims a stale orphaned lock instead of stalling forever", async (t) => {
  const workspace = await createWorkspace(t);
  const eventPath = path.join(workspace, ...RUNTIME_EVENT_RELATIVE_PATH.split("/"));
  await fs.mkdir(path.dirname(eventPath), { recursive: true });

  // Simulate a writer that crashed holding the lock: an old, never-released file.
  const lockPath = `${eventPath}.lock`;
  await fs.writeFile(lockPath, "");
  const past = new Date(Date.now() - 60000);
  await fs.utimes(lockPath, past, past);

  const result = await appendRuntimeEvent({ workspace, seq: 1 });

  assert.match((await fs.readFile(result.absolutePath, "utf8")).trim(), /"seq":1/);
  await assert.rejects(fs.stat(lockPath), (error) => error.code === "ENOENT");
});

test("appendPhaseCost serializes concurrent writers without corrupting lines", async (t) => {
  const workspace = await createWorkspace(t);
  const changeName = "add-change-cost-telemetry";
  const count = 40;

  // Parallel sub-agent dispatches each fire SubagentStop -> appendPhaseCost at
  // once. Every line must remain whole JSON and every record must survive.
  const results = await Promise.all(
    Array.from({ length: count }, (_unused, i) =>
      appendPhaseCost({
        workspace,
        changeName,
        record: { phase: "apply", agent: "sdd-apply", est_tokens: i, status: "success", ts: i },
      }),
    ),
  );

  const lines = (await fs.readFile(results[0].absolutePath, "utf8"))
    .trim()
    .split(/\r?\n/);

  assert.equal(lines.length, count, "no line may be lost or merged");
  const estTokens = lines
    .map((line) => JSON.parse(line).est_tokens)
    .sort((a, b) => a - b);
  assert.deepEqual(estTokens, Array.from({ length: count }, (_unused, i) => i));
});

test("appendContextMeasurement serializes concurrent immutable JSONL rows with a final newline", async (t) => {
  const workspace = await createWorkspace(t);
  const changeName = "cx0";
  await Promise.all(Array.from({ length: 20 }, (_unused, index) =>
    appendContextMeasurement({ workspace, changeName, record: { schema: "ospec-context-measurement/v1", index } }),
  ));
  const filePath = path.join(workspace, ".ospec", "session", changeName, CONTEXT_MEASUREMENT_FILE_NAME);
  const raw = await fs.readFile(filePath, "utf8");
  assert.ok(raw.endsWith("\n"));
  const rows = raw.trim().split(/\r?\n/).map((line) => JSON.parse(line));
  assert.equal(rows.length, 20);
  assert.deepEqual(rows.map((row) => row.index).sort((a, b) => a - b), Array.from({ length: 20 }, (_unused, index) => index));
});

test("appendContextMeasurement propagates a durable write failure without creating an O1 row", async (t) => {
  const workspace = await createWorkspace(t);
  const sessionPath = path.join(workspace, ".ospec", "session", "blocked");
  await fs.mkdir(path.dirname(sessionPath), { recursive: true });
  await fs.writeFile(sessionPath, "not a directory", "utf8");
  await assert.rejects(appendContextMeasurement({ workspace, changeName: "blocked", record: {} }));
});

test("appendPhaseCost reclaims a stale orphaned lock instead of stalling forever", async (t) => {
  const workspace = await createWorkspace(t);
  const changeName = "add-change-cost-telemetry";
  const costPath = path.join(
    workspace,
    ".ospec",
    "session",
    changeName,
    PHASE_COST_FILE_NAME,
  );
  await fs.mkdir(path.dirname(costPath), { recursive: true });

  // Simulate a writer that crashed holding the lock: an old, never-released file.
  const lockPath = `${costPath}.lock`;
  await fs.writeFile(lockPath, "");
  const past = new Date(Date.now() - 60000);
  await fs.utimes(lockPath, past, past);

  const result = await appendPhaseCost({
    workspace,
    changeName,
    record: { phase: "apply", agent: "sdd-apply", est_tokens: 1, status: "success", ts: 1 },
  });

  assert.match(
    (await fs.readFile(result.absolutePath, "utf8")).trim(),
    /"est_tokens":1/,
  );
  await assert.rejects(fs.stat(lockPath), (error) => error.code === "ENOENT");
});

test("readBaselineState returns null when baseline block is absent", () => {
  assert.equal(readBaselineState("strict_tdd: true\ntesting:\n  command: node --test\n"), null);
});

test("readBaselineState returns null for empty content", () => {
  assert.equal(readBaselineState(""), null);
});

test("readBaselineState parses status: pending with all inline empty lists", () => {
  const content = [
    "baseline:",
    "  status: pending",
    "  domains_pending: []",
    "  domains_done: []",
    "  stale_domains: []",
    '  last_checked: ""',
  ].join("\n");
  const result = readBaselineState(content);

  assert.equal(result.status, "pending");
  assert.deepEqual(result.domains_pending, []);
  assert.deepEqual(result.domains_done, []);
  assert.deepEqual(result.stale_domains, []);
  assert.equal(result.last_checked, "");
});

test("readBaselineState parses status: partial with indented list items", () => {
  const content = [
    "baseline:",
    "  status: partial",
    "  domains_pending:",
    "    - auth",
    "    - payments",
    "  domains_done:",
    "    - users",
    "  stale_domains: []",
    '  last_checked: ""',
  ].join("\n");
  const result = readBaselineState(content);

  assert.equal(result.status, "partial");
  assert.deepEqual(result.domains_pending, ["auth", "payments"]);
  assert.deepEqual(result.domains_done, ["users"]);
  assert.deepEqual(result.stale_domains, []);
});

test("readBaselineState parses status: done with stale_domains list", () => {
  const content = [
    "baseline:",
    "  status: done",
    "  domains_pending: []",
    "  domains_done:",
    "    - auth",
    "    - users",
    "  stale_domains:",
    "    - auth",
    "  last_checked: 2026-06-10T14:00:00Z",
  ].join("\n");
  const result = readBaselineState(content);

  assert.equal(result.status, "done");
  assert.deepEqual(result.domains_done, ["auth", "users"]);
  assert.deepEqual(result.stale_domains, ["auth"]);
  assert.equal(result.last_checked, "2026-06-10T14:00:00Z");
});

test("readBaselineState normalizes CRLF line endings", () => {
  const content = [
    "baseline:",
    "  status: pending",
    "  domains_pending: []",
    "  domains_done: []",
    "  stale_domains: []",
    '  last_checked: ""',
  ].join("\r\n");
  const result = readBaselineState(content);

  assert.equal(result.status, "pending");
  assert.deepEqual(result.domains_pending, []);
});

test("readBaselineState skips comment lines inside and outside the block", () => {
  const content = [
    "# top-level comment",
    "baseline:",
    "  # comment inside block",
    "  status: partial",
    "  domains_pending:",
    "    - auth",
    "  domains_done: []",
    "  stale_domains: []",
    '  last_checked: ""',
  ].join("\n");
  const result = readBaselineState(content);

  assert.equal(result.status, "partial");
  assert.deepEqual(result.domains_pending, ["auth"]);
});

test("readBackendMode defaults to openspec when the artifact_store block is absent", () => {
  assert.equal(readBackendMode("schema: spec-driven\n"), "openspec");
  assert.equal(readBackendMode(""), "openspec");
});

test("readBackendMode reads a configured federated backend", () => {
  const content = [
    "schema: spec-driven",
    "artifact_store:",
    "  backend: workspace-federated",
  ].join("\n");

  assert.equal(readBackendMode(content), "workspace-federated");
});

test("readBackendMode falls back to openspec for an unknown backend", () => {
  const content = ["artifact_store:", "  backend: dropbox"].join("\n");

  assert.equal(readBackendMode(content), "openspec");
});

test("readBackendMode tolerates CRLF and trailing comments", () => {
  const content = [
    "artifact_store:",
    "  backend: workspace-federated # active",
  ].join("\r\n");

  assert.equal(readBackendMode(content), "workspace-federated");
});

test("readBaselineState does not bleed into subsequent top-level blocks", () => {
  const content = [
    "baseline:",
    "  status: done",
    "  domains_pending: []",
    "  domains_done: []",
    "  stale_domains: []",
    '  last_checked: ""',
    "strict_tdd: true",
    "testing:",
    "  command: node --test",
  ].join("\n");
  const result = readBaselineState(content);

  assert.equal(result.status, "done");
});

// ---------------------------------------------------------------------------
// Domain drift primitives: matchesGlobs, readStagedFiles, detectSpecDrift
// ---------------------------------------------------------------------------

function buildManifest(domainMapLines, entryRows) {
  return [
    "# Baseline Manifest",
    "",
    "## Domain Map (batch 0 — written once, user-approved)",
    ...domainMapLines,
    "",
    "## Entries (append-only log; latest row per domain wins)",
    "| domain | status | batch | commit | timestamp (UTC) |",
    "|---|---|---|---|---|",
    ...entryRows,
  ].join("\n");
}

async function createDriftFixture(t, { domainsDone = ["hooks"], manifest }) {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "ospec-drift-"));

  t.after(() => fs.rm(workspace, { recursive: true, force: true }));

  const openspecRoot = path.join(workspace, "openspec");

  await fs.mkdir(path.join(openspecRoot, "specs", "_baseline"), { recursive: true });
  await fs.mkdir(path.join(openspecRoot, "changes"), { recursive: true });

  const configLines = [
    "baseline:",
    "  status: done",
    "  domains_pending: []",
    "  domains_done:",
    ...domainsDone.map((domain) => `    - ${domain}`),
    "  stale_domains: []",
    '  last_checked: "2026-06-14T19:00:00Z"',
  ].join("\n");

  await fs.writeFile(path.join(openspecRoot, "config.yaml"), configLines);
  await fs.writeFile(path.join(openspecRoot, "specs", "_baseline", "manifest.md"), manifest);

  return workspace;
}

async function createActiveChange(workspace, name, status, specDomain) {
  const changePath = path.join(workspace, "openspec", "changes", name);

  await fs.mkdir(changePath, { recursive: true });
  await fs.writeFile(path.join(changePath, "state.yaml"), `status: ${status}\n`);

  if (specDomain) {
    await fs.mkdir(path.join(changePath, "specs", specDomain), { recursive: true });
  }
}

// Stub gitRunner keyed on the `diff` / `--cached` args, mirroring how both
// SessionStart and PreToolUse invoke the shared drift primitives.
function stubGitRunner(rangeResponses = {}, stagedResponse = []) {
  return function gitRunner(args) {
    if (args[0] === "diff" && args.includes("--cached")) {
      if (stagedResponse instanceof Error) {
        throw stagedResponse;
      }

      return stagedResponse.join("\n");
    }

    if (args[0] === "diff") {
      const range = args[args.length - 1];
      const response = rangeResponses[range];

      if (response === undefined) {
        throw new Error(`no stub configured for range ${range}`);
      }

      if (response instanceof Error) {
        throw response;
      }

      return response.join("\n");
    }

    throw new Error(`unexpected git args: ${args.join(" ")}`);
  };
}

test("matchesGlobs matches ** across any directory depth", () => {
  assert.equal(matchesGlobs("skills/sdd-apply/nested/SKILL.md", ["skills/**/*.md"]), true);
  assert.equal(matchesGlobs("skills/SKILL.md", ["skills/**/*.md"]), false);
});

test("matchesGlobs matches * only within a single path segment", () => {
  assert.equal(matchesGlobs("scripts/hooks/session-start.js", ["scripts/hooks/*.js"]), true);
  assert.equal(matchesGlobs("scripts/hooks/lib/git-state.js", ["scripts/hooks/*.js"]), false);
});

test("matchesGlobs matches a literal path exactly", () => {
  assert.equal(matchesGlobs("hooks/hooks.json", ["hooks/hooks.json"]), true);
  assert.equal(matchesGlobs("hooks/hooks.json.bak", ["hooks/hooks.json"]), false);
});

test("matchesGlobs returns false when no glob matches", () => {
  assert.equal(
    matchesGlobs("scripts/other.js", ["scripts/hooks/*.js", "hooks/hooks.json"]),
    false,
  );
});

test("readStagedFiles parses `git diff --name-only --cached` output", () => {
  const runner = stubGitRunner({}, ["scripts/hooks/session-start.js", "docs/readme.md"]);

  assert.deepEqual(readStagedFiles(runner), [
    "scripts/hooks/session-start.js",
    "docs/readme.md",
  ]);
});

test("readStagedFiles returns null on git failure without throwing", () => {
  const runner = stubGitRunner({}, new Error("git failed"));

  assert.doesNotThrow(() => readStagedFiles(runner));
  assert.equal(readStagedFiles(runner), null);
});

test("detectSpecDrift reports a domain as drifted when changed files match its source globs", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources: scripts/hooks/*.js, hooks/hooks.json"],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });
  const gitRunner = stubGitRunner({
    "59fbfe8..HEAD": ["scripts/hooks/session-start.js", "README.md"],
  });

  const result = detectSpecDrift({ workspace, gitRunner });

  assert.deepEqual(result, {
    status: "warning",
    domains: [
      {
        domain: "hooks",
        sinceCommit: "59fbfe8",
        sources: ["scripts/hooks/*.js", "hooks/hooks.json"],
        files: ["scripts/hooks/session-start.js"],
      },
    ],
  });
});

test("detectSpecDrift returns null when changed files do not overlap the domain's globs", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources: scripts/hooks/*.js"],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });
  const gitRunner = stubGitRunner({ "59fbfe8..HEAD": ["README.md", "package.json"] });

  assert.equal(detectSpecDrift({ workspace, gitRunner }), null);
});

test("detectSpecDrift suppresses a domain already covered by an active change's specs scope", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources: scripts/hooks/*.js"],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });

  await createActiveChange(workspace, "in-flight-hooks-change", "active", "hooks");

  const gitRunner = stubGitRunner({ "59fbfe8..HEAD": ["scripts/hooks/session-start.js"] });

  assert.equal(detectSpecDrift({ workspace, gitRunner }), null);
});

test("detectSpecDrift fails safe when the git probe throws (bad hash / no git / detached HEAD)", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources: scripts/hooks/*.js"],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });
  const gitRunner = () => {
    throw new Error("fatal: bad revision '59fbfe8..HEAD'");
  };

  assert.doesNotThrow(() => detectSpecDrift({ workspace, gitRunner }));
  assert.equal(detectSpecDrift({ workspace, gitRunner }), null);
});

test("detectSpecDrift derives source globs from the manifest's Domain Map sources: list", async (t) => {
  const manifest = buildManifest(
    [
      "- hooks: Runtime hooks | sources: scripts/hooks/*.js, hooks/hooks.json, scripts/lib/ospec-state.js",
    ],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });
  const gitRunner = stubGitRunner({ "59fbfe8..HEAD": ["scripts/lib/ospec-state.js"] });

  const result = detectSpecDrift({ workspace, gitRunner });

  assert.deepEqual(result.domains[0].sources, [
    "scripts/hooks/*.js",
    "hooks/hooks.json",
    "scripts/lib/ospec-state.js",
  ]);
});

test("detectSpecDrift uses the latest Entries row per domain (append-only log, latest wins)", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources: scripts/hooks/*.js"],
    [
      "| hooks | done | 3 | 111aaaa | 2026-06-01T00:00:00Z |",
      "| hooks | reconciled | - | 222bbbb | 2026-06-20T00:00:00Z |",
    ],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });
  const gitRunner = stubGitRunner({ "222bbbb..HEAD": ["scripts/hooks/session-start.js"] });

  const result = detectSpecDrift({ workspace, gitRunner });

  assert.equal(result.domains[0].sinceCommit, "222bbbb");
});

test("detectSpecDrift returns null when zero domains drift", async (t) => {
  const manifest = buildManifest(
    [
      "- hooks: Runtime hooks | sources: scripts/hooks/*.js",
      "- routing: Routing | sources: scripts/lib/route-dispatcher.js",
    ],
    [
      "| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |",
      "| routing | done | 2 | aaa1111 | 2026-06-14T14:00:00Z |",
    ],
  );
  const workspace = await createDriftFixture(t, {
    domainsDone: ["hooks", "routing"],
    manifest,
  });
  const gitRunner = stubGitRunner({
    "59fbfe8..HEAD": [],
    "aaa1111..HEAD": ["README.md"],
  });

  assert.equal(detectSpecDrift({ workspace, gitRunner }), null);
});

test("detectSpecDrift reports two domains drifted simultaneously", async (t) => {
  const manifest = buildManifest(
    [
      "- hooks: Runtime hooks | sources: scripts/hooks/*.js",
      "- routing: Routing | sources: scripts/lib/route-dispatcher.js",
    ],
    [
      "| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |",
      "| routing | done | 2 | aaa1111 | 2026-06-14T14:00:00Z |",
    ],
  );
  const workspace = await createDriftFixture(t, {
    domainsDone: ["hooks", "routing"],
    manifest,
  });
  const gitRunner = stubGitRunner({
    "59fbfe8..HEAD": ["scripts/hooks/session-start.js"],
    "aaa1111..HEAD": ["scripts/lib/route-dispatcher.js"],
  });

  const result = detectSpecDrift({ workspace, gitRunner });

  assert.deepEqual(result.domains.map((domain) => domain.domain).sort(), ["hooks", "routing"]);
});

test("detectSpecDrift tolerates irregular whitespace and a trailing comma in sources:", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources:   scripts/hooks/*.js ,  hooks/hooks.json ,   "],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });
  const gitRunner = stubGitRunner({ "59fbfe8..HEAD": ["hooks/hooks.json"] });

  const result = detectSpecDrift({ workspace, gitRunner });

  assert.deepEqual(result.domains[0].sources, ["scripts/hooks/*.js", "hooks/hooks.json"]);
});

test("detectSpecDrift does not suppress an unrelated domain via a different active change's specs scope", async (t) => {
  const manifest = buildManifest(
    ["- hooks: Runtime hooks | sources: scripts/hooks/*.js"],
    ["| hooks | done | 3 | 59fbfe8 | 2026-06-14T15:00:00Z |"],
  );
  const workspace = await createDriftFixture(t, { domainsDone: ["hooks"], manifest });

  await createActiveChange(workspace, "unrelated-change", "active", "routing");

  const gitRunner = stubGitRunner({ "59fbfe8..HEAD": ["scripts/hooks/session-start.js"] });
  const result = detectSpecDrift({ workspace, gitRunner });

  assert.deepEqual(result.domains.map((domain) => domain.domain), ["hooks"]);
});

// --- setPhaseSummary ---------------------------------------------------------

const STATE_WITH_EMPTY_SUMMARY = [
  "change: strict-result-envelope",
  "status: applying",
  "phases:",
  "  design:",
  "    status: done",
  '    artifact: "openspec/changes/strict-result-envelope/design.md"',
  '    summary: ""',
  "  tasks:",
  "    status: pending",
  "",
].join("\n");

const STATE_WITHOUT_SUMMARY_KEY = [
  "change: strict-result-envelope",
  "status: applying",
  "phases:",
  "  design:",
  "    status: done",
  '    artifact: "openspec/changes/strict-result-envelope/design.md"',
  "  tasks:",
  "    status: pending",
  "",
].join("\n");

const STATE_WITH_NON_EMPTY_SUMMARY = [
  "change: strict-result-envelope",
  "status: applying",
  "phases:",
  "  design:",
  "    status: done",
  '    artifact: "openspec/changes/strict-result-envelope/design.md"',
  '    summary: "Already written by the agent itself."',
  "  tasks:",
  "    status: pending",
  "",
].join("\n");

test("setPhaseSummary fills an empty summary gap and appends key_decisions", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: "JWT stateless con refresh rotativo.",
    keyDecisions: ["RS256 sobre HS256"],
  });

  assert.match(updated, /summary: "JWT stateless con refresh rotativo\."/);
  assert.match(updated, /key_decisions:\s*\n\s*- "RS256 sobre HS256"/);
});

test("setPhaseSummary fills the gap when the summary key is entirely absent", () => {
  const updated = setPhaseSummary(STATE_WITHOUT_SUMMARY_KEY, "design", {
    summary: "Filled by the hook safety net.",
    keyDecisions: [],
  });

  assert.match(updated, /summary: "Filled by the hook safety net\."/);
});

test("setPhaseSummary is a no-op when the phase summary is already non-empty", () => {
  const updated = setPhaseSummary(STATE_WITH_NON_EMPTY_SUMMARY, "design", {
    summary: "This must never appear in the output.",
    keyDecisions: ["Should also be ignored"],
  });

  assert.equal(updated, STATE_WITH_NON_EMPTY_SUMMARY);
  assert.doesNotMatch(updated, /This must never appear/);
});

test("setPhaseSummary escapes double quotes and backslashes in the summary", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: 'Uses a "quoted" value and a C:\\path\\to\\file.',
    keyDecisions: [],
  });

  assert.match(
    updated,
    /summary: "Uses a \\"quoted\\" value and a C:\\\\path\\\\to\\\\file\."/,
  );
});

test("setPhaseSummary truncates the summary to 160 characters", () => {
  const longSummary = "x".repeat(200);

  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: longSummary,
    keyDecisions: [],
  });

  const match = updated.match(/summary: "(x+)"/);
  assert.ok(match, "expected a summary line to be present");
  assert.equal(match[1].length, 160);
});

test("setPhaseSummary renders multiple key_decisions as a YAML list", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: "Multiple decisions.",
    keyDecisions: ["First decision", "Second decision"],
  });

  const lines = updated.split("\n");
  const keyDecisionsIndex = lines.findIndex((line) => line.trim() === "key_decisions:");
  assert.ok(keyDecisionsIndex >= 0);
  assert.match(lines[keyDecisionsIndex + 1], /^\s*- "First decision"$/);
  assert.match(lines[keyDecisionsIndex + 2], /^\s*- "Second decision"$/);
});

test("setPhaseSummary is a no-op when the target phase does not exist in state.yaml", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "verify", {
    summary: "Should not be written anywhere.",
    keyDecisions: [],
  });

  assert.equal(updated, STATE_WITH_EMPTY_SUMMARY);
});

test("setPhaseSummary omits key_decisions entirely when the list is empty", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: "No decisions this batch.",
    keyDecisions: [],
  });

  assert.doesNotMatch(updated, /key_decisions:/);
});

test("setPhaseSummary neutralizes an embedded newline in summary so it cannot forge a new YAML line", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: 'ok"\nstatus: done',
    keyDecisions: [],
  });

  assert.equal(
    updated.split("\n").length,
    STATE_WITH_EMPTY_SUMMARY.split("\n").length,
    "an embedded raw newline must not add a new physical line to state.yaml",
  );
  assert.match(updated, /summary: "ok\\"\\nstatus: done"/);
});

test("setPhaseSummary neutralizes an embedded CRLF in key_decisions so it cannot forge a new top-level key", () => {
  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary: "Multiple decisions.",
    keyDecisions: ["a\r\nphases:"],
  });

  const phasesLines = updated.split("\n").filter((line) => line.trim() === "phases:");
  assert.equal(
    phasesLines.length,
    1,
    "an embedded CRLF must not fabricate a second top-level phases: line",
  );
  assert.match(updated, /- "a\\r\\nphases:"/);
});

test("setPhaseSummary escapes control characters using code-point-safe truncation", () => {
  const surrogatePairEmoji = "\u{1F600}"; // 😀 — one code point, two UTF-16 code units
  const summary = surrogatePairEmoji.repeat(159) + "AB";

  const updated = setPhaseSummary(STATE_WITH_EMPTY_SUMMARY, "design", {
    summary,
    keyDecisions: [],
  });

  const match = updated.match(/summary: "([\s\S]*?)"\r?\n/);
  assert.ok(match, "expected a summary line to be present");
  const truncatedCodePoints = Array.from(match[1]);
  assert.equal(truncatedCodePoints.length, 160);
  assert.equal(truncatedCodePoints[159], "A");
});

// --- withFileLock / withAppendLock (generalized) -----------------------------

test("withFileLock serializes concurrent callers around the same lock file", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const order = [];

  await Promise.all([
    withFileLock(lockTarget, async () => {
      order.push("start-1");
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push("end-1");
    }),
    withFileLock(lockTarget, async () => {
      order.push("start-2");
      order.push("end-2");
    }),
  ]);

  // Whichever ran first must fully finish before the second one starts.
  const firstStart = order[0];
  const firstEnd = firstStart === "start-1" ? "end-1" : "end-2";
  assert.equal(order.indexOf(firstEnd), 1);
});

test("withFileLock retries transient Windows EPERM lock-open races", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows-specific lock contention test");
    return;
  }
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const originalOpen = fs.open;
  let attempts = 0;

  fs.open = async function patchedOpen(filePath, flags, ...rest) {
    if (filePath === `${lockTarget}.lock` && flags === "wx" && attempts === 0) {
      attempts += 1;
      const error = new Error("operation not permitted");
      error.code = "EPERM";
      throw error;
    }

    attempts += 1;
    return originalOpen.call(this, filePath, flags, ...rest);
  };

  t.after(() => {
    fs.open = originalOpen;
  });

  const result = await withFileLock(lockTarget, async () => "ok");

  assert.equal(result, "ok");
  assert.equal(attempts >= 2, true);
});

test("withFileLock retries transient Windows EACCES lock-open races", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows-specific lock contention test");
    return;
  }
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const originalOpen = fs.open;
  let attempts = 0;

  fs.open = async function patchedOpen(filePath, flags, ...rest) {
    if (filePath === `${lockTarget}.lock` && flags === "wx" && attempts === 0) {
      attempts += 1;
      const error = new Error("permission denied");
      error.code = "EACCES";
      throw error;
    }

    attempts += 1;
    return originalOpen.call(this, filePath, flags, ...rest);
  };

  t.after(() => {
    fs.open = originalOpen;
  });

  const result = await withFileLock(lockTarget, async () => "ok");

  assert.equal(result, "ok");
  assert.equal(attempts >= 2, true);
});

test("withFileLock survives a transient EPERM while reclaiming a stale lock", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  const originalRm = fs.rm;
  let rmAttempts = 0;

  await fs.writeFile(lockPath, "");
  const past = new Date(Date.now() - 60000);
  await fs.utimes(lockPath, past, past);

  fs.rm = async function patchedRm(filePath, options) {
    if (filePath === lockPath && rmAttempts === 0) {
      rmAttempts += 1;
      const error = new Error("operation not permitted");
      error.code = "EPERM";
      throw error;
    }

    rmAttempts += 1;
    return originalRm.call(this, filePath, options);
  };

  t.after(() => {
    fs.rm = originalRm;
  });

  const result = await withFileLock(lockTarget, async () => "ok", { retries: 3, delayMs: 0, staleMs: 0 });

  assert.equal(result, "ok");
  assert.equal(rmAttempts >= 2, true);
});

test("withFileLock survives a transient Windows EPERM or EACCES from fs.stat while reclaiming a stale lock", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows-specific lock contention test");
    return;
  }
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  const originalStat = fs.stat;
  const failures = ["EPERM", "EACCES"];
  let statAttempts = 0;

  await fs.writeFile(lockPath, "");
  const past = new Date(Date.now() - 60000);
  await fs.utimes(lockPath, past, past);

  fs.stat = async function patchedStat(filePath, ...rest) {
    if (filePath === lockPath && failures.length > 0) {
      const code = failures.shift();
      const error = new Error(code === "EPERM" ? "operation not permitted" : "permission denied");
      error.code = code;
      statAttempts += 1;
      throw error;
    }

    statAttempts += 1;
    return originalStat.call(this, filePath, ...rest);
  };

  t.after(() => {
    fs.stat = originalStat;
  });

  const result = await withFileLock(lockTarget, async () => "ok", { retries: 5, delayMs: 0, staleMs: 0 });

  assert.equal(result, "ok");
  assert.equal(statAttempts >= 3, true);
});

test("withFileLock does not fail after success when final lock cleanup hits transient EACCES", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  const originalRm = fs.rm;
  let cleanupAttempted = false;

  fs.rm = async function patchedRm(filePath, options) {
    if (filePath === lockPath && !cleanupAttempted) {
      cleanupAttempted = true;
      const error = new Error("permission denied");
      error.code = "EACCES";
      throw error;
    }

    return originalRm.call(this, filePath, options);
  };

  t.after(() => {
    fs.rm = originalRm;
  });

  const result = await withFileLock(lockTarget, async () => "ok");

  assert.equal(result, "ok");
  assert.equal(cleanupAttempted, true);
});

test("withFileLock rejects when final lock cleanup keeps failing with EACCES", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  const originalRm = fs.rm;

  fs.rm = async function patchedRm(filePath) {
    if (filePath === lockPath) {
      const error = new Error("permission denied");
      error.code = "EACCES";
      throw error;
    }

    return originalRm.apply(this, arguments);
  };

  t.after(() => {
    fs.rm = originalRm;
  });

  await assert.rejects(
    withFileLock(lockTarget, async () => "ok", { delayMs: 0 }),
    /Failed to remove lock file after retries: .*state\.yaml\.lock/,
  );
});

test("withFileLock does not fall back to unlocked execution after persistent contention", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  const originalOpen = fs.open;
  let runCalled = false;

  fs.open = async function patchedOpen(filePath, flags) {
    if (filePath === lockPath && flags === "wx") {
      const error = new Error("already exists");
      error.code = "EEXIST";
      throw error;
    }

    return originalOpen.apply(this, arguments);
  };

  t.after(() => {
    fs.open = originalOpen;
  });

  await assert.rejects(
    withFileLock(lockTarget, async () => {
      runCalled = true;
      return "ok";
    }, { retries: 1, delayMs: 0, staleMs: Number.MAX_SAFE_INTEGER }),
    /Failed to acquire lock after retries: .*state\.yaml\.lock/,
  );
  assert.equal(runCalled, false);
});

// E1.46 state-durability: the lock names its owner, who keeps it fresh while
// it runs and never removes a lock another process took over.
test("a lock taken over by another process is left to it, and its former owner learns it before writing", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  let lost;

  await withFileLock(lockTarget, async (assertOwned) => {
    await assertOwned();
    await fs.writeFile(lockPath, "4242:another-owner");
    lost = await assertOwned().then(() => null, (error) => error);
  });

  assert.equal(lost?.code, "lock-lost");
  assert.equal(await fs.readFile(lockPath, "utf8"), "4242:another-owner");
});

test("a lock an earlier version left without a token is still reclaimed once stale", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  const lockPath = `${lockTarget}.lock`;
  await fs.writeFile(lockPath, "");
  const past = new Date(Date.now() - 60000);
  await fs.utimes(lockPath, past, past);

  const result = await withFileLock(lockTarget, async (assertOwned) => {
    await assertOwned();
    return "ok";
  }, { retries: 3, delayMs: 0 });

  assert.equal(result, "ok");
  await assert.rejects(fs.stat(lockPath), { code: "ENOENT" });
});

test("an owner keeps its lock fresh while it runs, so a waiter never reclaims it", async (t) => {
  const workspace = await createWorkspace(t);
  const lockTarget = path.join(workspace, "state.yaml");
  // The owner works 1500 ms, past the 1000 ms staleness, so only its
  // heartbeat keeps the waiter out; the margin absorbs a loaded runner.
  const options = { staleMs: 1000, delayMs: 5, heartbeatMs: 50, retries: 1000 };
  const events = [];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const first = withFileLock(lockTarget, async () => {
    events.push("start-1");
    await wait(100);
    // A loaded runner pauses the event loop (E1.30): no heartbeat runs for
    // 250 ms, and the lock must outlive that pause.
    for (const until = Date.now() + 250; Date.now() < until; );
    await wait(1150);
    events.push("end-1");
  }, options);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const second = withFileLock(lockTarget, async () => {
    events.push("start-2");
  }, options);
  await Promise.all([first, second]);

  assert.deepEqual(events, ["start-1", "end-1", "start-2"]);
  await assert.rejects(fs.stat(`${lockTarget}.lock`), { code: "ENOENT" });
});

test("withAppendLock remains exported as an alias of withFileLock for existing callers", () => {
  assert.equal(withAppendLock, withFileLock);
});

// --- Lock/hook budget coherence (I3) -----------------------------------------
//
// Adapted to call the extracted I3 checker (`scripts/lib/contract-checkers/
// i3-budget-constant.js`, REQ-contract-lint-004) instead of re-implementing
// the ceiling/floor relationship assertions here. Preserves the exact ceiling
// (`<=` timeout) and floor (`>=` retry-window) semantics unchanged.

const { check: checkBudgetConstant } = require("./contract-checkers/i3-budget-constant.js");

const REPO_ROOT = path.join(__dirname, "..", "..");

test("lock stale window stays within the SessionStart hook timeout budget and above the retry floor", () => {
  assert.deepEqual(checkBudgetConstant({ root: REPO_ROOT }), []);
});

test("appendPhaseCost assigns relaunch: false on first append and relaunch: true on subsequent appends for the same phase", async (t) => {
  const workspace = await createWorkspace(t);
  
  const record1 = { phase: "apply", agent: "sdd-apply", est_tokens: 100, status: "success" };
  const res1 = await appendPhaseCost({ workspace, changeName: "test-change", record: record1 });
  assert.equal(res1.record.relaunch, false);

  const record2 = { phase: "apply", agent: "sdd-apply", est_tokens: 200, status: "success" };
  const res2 = await appendPhaseCost({ workspace, changeName: "test-change", record: record2 });
  assert.equal(res2.record.relaunch, true);

  const record3 = { phase: "design", agent: "sdd-design", est_tokens: 300, status: "success" };
  const res3 = await appendPhaseCost({ workspace, changeName: "test-change", record: record3 });
  assert.equal(res3.record.relaunch, false);

  const record4 = { phase: "apply", agent: "sdd-apply", est_tokens: 400, status: "success" };
  const res4 = await appendPhaseCost({ workspace, changeName: "test-change", record: record4 });
  assert.equal(res4.record.relaunch, true);
  assert.equal(res1.record.row_index, 0);
  assert.equal(res2.record.row_index, 1);
  assert.equal(res3.record.row_index, 2);
  assert.equal(res4.record.row_index, 3);
});

// --- projectPhaseCompletion -------------------------------------------------

test("projectPhaseCompletion: successfully projects phase completion under lock [REQ-lifecycle-kernel-029]", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "jwt-auth");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");

  const initialState = [
    "schema_version: 1",
    "change: jwt-auth",
    "status: planning",
    "revision: 1",
    "approvals:",
    "  - id: briefing-001",
    "    gate: intent-briefing",
    "    decision: accepted",
    "phases:",
    "  proposal:",
    "    status: done",
    "    artifact: proposal.md",
    "  design:",
    "    status: pending",
    "    artifact: design.md",
    "  tasks:",
    "    status: pending",
    "    artifact: tasks.md",
  ].join("\n");
  await fs.writeFile(statePath, initialState, "utf8");

  const envelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "Designed stateless JWT auth.",
    artifacts: ["openspec/changes/jwt-auth/design.md"],
    next_recommended: "sdd-tasks",
    risks: "None",
    skill_resolution: "injected",
    key_decisions: ["RS256 algorithm", "Rotate refresh tokens"],
  };

  const result = await projectPhaseCompletion({
    changePath: changeDir,
    phase: "design",
    envelope,
    expectedRevision: 1,
  });

  assert.equal(result.ok, true);
  assert.equal(result.outcome, "advanced");
  assert.equal(result.state.phases.design.status, "done");
  assert.equal(result.state.revision, 2);

  const updatedContent = await fs.readFile(statePath, "utf8");
  assert.match(updatedContent, /status: "done"|status: done/);
  assert.match(updatedContent, /summary: "Designed stateless JWT auth\."/);
  assert.match(updatedContent, /key_decisions:/);
  assert.match(updatedContent, /RS256 algorithm/);
  assert.match(updatedContent, /decision: accepted/); // approvals preserved
});

test("projectPhaseCompletion: recovers orphaned .bak file before read [REQ-lifecycle-kernel-029]", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "recovery-test");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");
  const bakPath = path.join(changeDir, "state.yaml.bak");

  const bakContent = [
    "schema_version: 1",
    "change: recovery-test",
    "status: planning",
    "revision: 1",
    "phases:",
    "  design:",
    "    status: pending",
    "    artifact: design.md",
  ].join("\n");
  // state.yaml missing, only state.yaml.bak exists
  await fs.writeFile(bakPath, bakContent, "utf8");

  const envelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "Recovered and projected.",
    artifacts: ["design.md"],
    next_recommended: "sdd-tasks",
    risks: "None",
    skill_resolution: "injected",
  };

  const result = await projectPhaseCompletion({
    changePath: changeDir,
    phase: "design",
    envelope,
  });

  assert.equal(result.ok, true);
  assert.ok(result.state);
  const stateExists = await fs.stat(statePath).then(() => true).catch(() => false);
  assert.equal(stateExists, true, "state.yaml must be recovered and written");
});

test("projectPhaseCompletion: fails closed with CAS conflict when expectedRevision mismatches [REQ-lifecycle-kernel-029]", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "cas-test");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");

  const stateContent = [
    "schema_version: 1",
    "change: cas-test",
    "status: planning",
    "revision: 3",
    "phases:",
    "  design:",
    "    status: pending",
    "    artifact: design.md",
  ].join("\n");
  await fs.writeFile(statePath, stateContent, "utf8");

  const envelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "Stale write attempt.",
    artifacts: ["design.md"],
    next_recommended: "sdd-tasks",
    risks: "None",
    skill_resolution: "injected",
  };

  const result = await projectPhaseCompletion({
    changePath: changeDir,
    phase: "design",
    envelope,
    expectedRevision: 2, // expected 2, head is 3
  });

  assert.equal(result.ok, false);
  assert.equal(result.outcome, "cas-conflict");
  assert.equal(result.code, "cas_conflict");

  const unchangedContent = await fs.readFile(statePath, "utf8");
  assert.equal(unchangedContent, stateContent, "state file must not be modified on CAS conflict");
});

test("projectPhaseCompletion: idempotent replay produces noop-replay without file mutation [REQ-lifecycle-kernel-029]", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "replay-test");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");

  const stateContent = [
    "schema_version: 1",
    "change: replay-test",
    "status: planning",
    "revision: 1",
    "phases:",
    "  design:",
    "    status: pending",
    "    artifact: design.md",
  ].join("\n");
  await fs.writeFile(statePath, stateContent, "utf8");

  const envelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "First projection run.",
    artifacts: ["design.md"],
    next_recommended: "sdd-tasks",
    risks: "None",
    skill_resolution: "injected",
  };

  const first = await projectPhaseCompletion({
    changePath: changeDir,
    phase: "design",
    envelope,
  });
  assert.equal(first.ok, true);
  assert.equal(first.outcome, "advanced");

  const contentAfterFirst = await fs.readFile(statePath, "utf8");

  // Replay identical envelope
  const replay = await projectPhaseCompletion({
    changePath: changeDir,
    phase: "design",
    envelope,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.outcome, "noop-replay");

  const contentAfterReplay = await fs.readFile(statePath, "utf8");
  assert.equal(contentAfterReplay, contentAfterFirst, "file must not change on replay");
});

test("projectPhaseCompletion: projects blocked status with blocking_questions [REQ-lifecycle-kernel-029]", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "block-test");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");

  const stateContent = [
    "schema_version: 1",
    "change: block-test",
    "status: applying",
    "phases:",
    "  apply:",
    "    status: pending",
    "    artifact: apply-progress.md",
  ].join("\n");
  await fs.writeFile(statePath, stateContent, "utf8");

  const envelope = {
    schema_version: 1,
    status: "blocked",
    executive_summary: "Blocked on user input.",
    artifacts: "inline",
    next_recommended: "sdd-tasks",
    risks: "Delays",
    skill_resolution: "injected",
    blocker_type: "needs_user_decision",
    question_gate: {
      reason: "Need user decision on database schema.",
      questions: [
        {
          header: "DB Schema",
          question: "Which database engine?",
          options: [{ label: "sqlite", description: "Embedded", recommended: true }],
        },
      ],
    },
  };

  const result = await projectPhaseCompletion({
    changePath: changeDir,
    phase: "apply",
    envelope,
  });

  assert.equal(result.ok, true);
  assert.equal(result.outcome, "blocked");
  assert.equal(result.state.status, "blocked");

  const content = await fs.readFile(statePath, "utf8");
  assert.match(content, /status: blocked/);
  assert.match(content, /blocking_questions:/);
  assert.match(content, /Which database engine\?/);
});

test("projectPhaseCompletion: repeat projection preserves non-projected phase fields [REQ-lifecycle-kernel-029]", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "preserve-test");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");
  const reportPath = "openspec/changes/preserve-test/verify-report.md";
  await fs.writeFile(statePath, [
    "schema_version: 1", "change: preserve-test", "status: ready-for-verify", "revision: 1",
    "phases:", "  verify:", "    status: pending", "    verdict: PASS",
    `    report: ${reportPath}`, `    artifacts:`, `      - ${reportPath}`,
    "    key_decisions:", '      - "Keep single reducer"',
].join("\n"), "utf8");
  const envelope = {
    schema_version: 1, status: "success", executive_summary: "Re-verified after correction.",
    artifacts: "inline", next_recommended: "sdd-archive", risks: "None", skill_resolution: "injected",
  };
  await projectPhaseCompletion({ changePath: changeDir, phase: "verify", envelope });
  const content = await fs.readFile(statePath, "utf8");
  assert.ok(content.includes("status: done"));
  assert.ok(content.includes("verdict: PASS"));
  assert.ok(content.includes("report: " + reportPath));
  assert.ok(content.includes("      - " + reportPath));
  assert.ok(content.includes('- "Keep single reducer"'));
  assert.ok(content.includes('summary: "Re-verified after correction."'));
});



// --- REQ-lifecycle-kernel-032: block and multi-line scalars ------------------

const DESIGN_ENVELOPE = {
  schema_version: 1,
  status: "success",
  executive_summary: "Designed stateless JWT auth.",
  artifacts: ["openspec/changes/jwt-auth/design.md"],
  next_recommended: "sdd-tasks",
  risks: "None",
  skill_resolution: "injected",
};

async function writeChangeState(t, content) {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(workspace, "openspec", "changes", "jwt-auth");
  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");
  await fs.writeFile(statePath, content, "utf8");
  return { changeDir, statePath };
}

test("[REQ-lifecycle-kernel-032] projectPhaseCompletion projects over block and multi-line scalars and keeps them byte for byte", async (t) => {
  const opaque = [
    "route:",
    "  actual_route: standard",
    "  route_rationale: >",
    "    The auth floor matched:",
    "    status: is part of the text, not a key",
    "",
    "    second paragraph",
    "  note: a plain scalar that",
    "    continues on the next line",
    "  quoted: \"a double-quoted scalar",
    "    that: also continues\"",
    "  single: 'it''s single-quoted",
    "    and continues'",
    "owner:",
    "  notes: |-",
    "    - not a sequence item",
    "    phases: not a key",
  ];
  const before = [
    "change: jwt-auth",
    "status: planning",
    "revision: 1",
    ...opaque,
    "phases:",
    "  design:",
    "    status: pending",
    "    notes: |",
    "      status: fake",
    "      summary: fake",
    "  tasks:",
    "    status: pending",
    "",
  ].join("\n");
  const { changeDir, statePath } = await writeChangeState(t, before);

  const result = await projectPhaseCompletion({ changePath: changeDir, phase: "design", envelope: DESIGN_ENVELOPE });

  assert.equal(result.ok, true, result.error);
  assert.equal(result.outcome, "advanced");
  const after = await fs.readFile(statePath, "utf8");
  assert.ok(after.includes(opaque.join("\n")), after);
  assert.ok(after.includes(["    notes: |", "      status: fake", "      summary: fake"].join("\n")), after);
  assert.match(after, /\n  design:\n    status: done\n/);
  assert.match(after, /summary: "Designed stateless JWT auth\."/);
  assert.match(after, /\n  tasks:\n    status: pending\n/);
});

test("[REQ-lifecycle-kernel-032] a projected key written as a block or multi-line scalar is rewritten on one line", async (t) => {
  const before = [
    "change: jwt-auth",
    "status: >",
    "  planning",
    "last_updated: \"2026-11-01",
    "  T00:00:00Z\"",
    "revision: 1",
    "phases:",
    "  design:",
    "    status: pending",
    "    summary: |",
    "      An old summary",
    "      on two lines",
    "    artifact: design.md",
    "",
  ].join("\n");
  const { changeDir, statePath } = await writeChangeState(t, before);

  const result = await projectPhaseCompletion({ changePath: changeDir, phase: "design", envelope: DESIGN_ENVELOPE });

  assert.equal(result.ok, true, result.error);
  const after = await fs.readFile(statePath, "utf8");
  const lines = after.split("\n");
  assert.equal(lines[1], "status: planning");
  assert.match(lines[2], /^last_updated: "\d{4}-/);
  assert.equal(lines[3], "revision: 2");
  assert.doesNotMatch(after, /An old summary|on two lines|T00:00:00Z"|^ {2}planning$/m);
  assert.match(after, /    summary: "Designed stateless JWT auth\."\n    artifact: design\.md\n/);
});

test("[REQ-lifecycle-kernel-032] a quoted scalar that never closes still fails closed", async (t) => {
  const cases = [
    ["at the end of the file", "change: jwt-auth\nstatus: planning\nphases:\n  design:\n    summary: \"unterminated\n"],
    ["before a less indented line", "change: jwt-auth\nstatus: planning\nphases:\n  design:\n    summary: 'open\n  tasks:\n    status: pending\n"],
    // REQ-lifecycle-kernel-033: a flow collection that never closes, too.
    ["a flow collection before a less indented line", "change: jwt-auth\nstatus: planning\nphases:\n  design:\n    notes: [one,\n  tasks:\n    status: pending\n"],
  ];
  for (const [name, before] of cases) {
    const { changeDir, statePath } = await writeChangeState(t, before);
    const result = await projectPhaseCompletion({ changePath: changeDir, phase: "design", envelope: DESIGN_ENVELOPE });
    assert.equal(result.outcome, "malformed-state", name);
    assert.equal(await fs.readFile(statePath, "utf8"), before, name);
  }
});

// --- REQ-lifecycle-kernel-033: no reader looks inside a scalar ---------------

test("[REQ-lifecycle-kernel-033] readState never reads a status inside a block scalar", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ospec-status-block-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const statusOf = async (body) => {
    await fs.writeFile(path.join(dir, "state.yaml"), body);
    return (await readState(dir)).status;
  };
  assert.equal(await statusOf("change:\n  name: x\n  notes: |\n    status: archived\n  status: active\n"), "active");
  assert.equal(await statusOf("change: x\nsummary: |\n  status: archived\nstatus: active\n"), "active");
});

test("REQ-lifecycle-kernel-034: readBackendMode reads artifact_store.backend, never a key inside a value", () => {
  assert.equal(readBackendMode("artifact_store:\n  notes: |\n    backend: workspace-federated\n  backend: openspec\n"), "openspec");
  assert.equal(readBackendMode("artifact_store:\n  notes: \"first\n    backend: workspace-federated\"\n"), "openspec");
  assert.equal(readBackendMode("artifact_store:\n  backend: workspace-federated # federated\n"), "workspace-federated");
});

test("REQ-lifecycle-kernel-034: readBaselineState skips the lines of a value", () => {
  const state = readBaselineState("baseline:\n  domains_done:\n    - auth\n    - |\n      - fake\n  status: pending\n");
  assert.deepEqual([state.domains_done, state.status], [["auth", "|"], "pending"]);
});

test("REQ-lifecycle-kernel-034: the config readers of ospec-state read a long line in linear time", () => {
  const started = process.hrtime.bigint();
  for (const value of [" ".repeat(100000), `a${" #".repeat(50000)}`].flatMap((run) => ["b", "\rb", "\u2028b", " b"].map((tail) => `a${run}${tail}`))) {
    readBackendMode(`artifact_store:\n  backend: ${value}\n`);
    readBaselineState(`baseline:\n  status: ${value}\n  domains_done:\n    - ${value}\n`);
  }
  assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 1000);
});

// --- REQ-lifecycle-kernel-035: linear readers and blank lines as in Go -------

// A run of spaces right after a key's colon followed by a lone CR or a U+2028,
// which `.` in Node does not match, and a run of ` #` pairs before a lone CR:
// with `.` each such line took time that grew with the square of its length.
function longStateValues(length) {
  const LS = String.fromCharCode(0x2028);
  return [`${" ".repeat(length)}b\rc`, `${" ".repeat(length)}b${LS}c`, `${" #".repeat(length / 2)}b\rc`];
}

test("REQ-lifecycle-kernel-035: readStatus reads a long line in linear time", () => {
  const { readStatus } = require("./ospec-state.js");
  const started = process.hrtime.bigint();
  for (const value of longStateValues(60000)) {
    readStatus(`change: x\nstatus:${value}\n`);
    readStatus(`change:\n  status:${value}\n`);
  }
  assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 1000);
});

test("REQ-lifecycle-kernel-035: readState and the projector read a long line in linear time", async (t) => {
  let elapsed = 0n;
  for (const value of longStateValues(30000)) {
    const state = [
      "change: jwt-auth",
      "status: planning",
      `classification:${value}`,
      "revision: 1",
      "approvals:",
      `  - id:${value}`,
      "phases:",
      "  design:",
      "    status: pending",
      `    summary:${value}`,
      "blocking_questions: []",
      "",
    ].join("\n");
    const { changeDir } = await writeChangeState(t, state);
    const started = process.hrtime.bigint();
    await readState(changeDir);
    await projectPhaseCompletion({ changePath: changeDir, phase: "design", envelope: DESIGN_ENVELOPE });
    elapsed += process.hrtime.bigint() - started;
  }
  assert.ok(Number(elapsed) / 1e6 < 1000, `${Number(elapsed) / 1e6} ms`);
});

test("REQ-lifecycle-kernel-035: readStatus reads a lone CR inside the value as Go does", () => {
  const { readStatus } = require("./ospec-state.js");
  assert.equal(readStatus("change: x\nstatus: a\rb\n"), "a\rb");
  assert.equal(readStatus("change: x\nstatus: active\r\n"), "active");
});

// Shared with internal/hooks/phase-completion-reducer_test.go: both projectors
// must reach the same outcome (Go/JS parity).
test("REQ-lifecycle-kernel-035: the state readers and the projector read and write as Go over the shared corpus", async (t) => {
  const { readStatus } = require("./ospec-state.js");
  const { extractFirstScalar } = require("../hooks/pre-compact.js");
  const { lowerCaseLikeGo } = require("./yaml-lite.js");
  const corpus = path.join(__dirname, "..", "..", "internal", "testdata", "state-projection", "cases.json");
  const { envelope, cases } = JSON.parse(await fs.readFile(corpus, "utf8"));
  for (const entry of cases) {
    assert.equal(readStatus(entry.input), entry.status, entry.name);
    assert.equal(lowerCaseLikeGo(extractFirstScalar(entry.input, [["change", "status"], ["status"]])), entry.status, entry.name);
    const { changeDir, statePath } = await writeChangeState(t, entry.input);
    const result = await projectPhaseCompletion({ changePath: changeDir, phase: "design", envelope });
    assert.equal(result.outcome, entry.outcome, entry.name);
    const after = await fs.readFile(statePath, "utf8");
    const expected = entry.outcome === "malformed-state" ? entry.input : entry.output;
    assert.equal(entry.outcome === "malformed-state" ? after : after.replace(/^last_updated: .*$/m, "last_updated: <now>"), expected, entry.name);
  }
});
