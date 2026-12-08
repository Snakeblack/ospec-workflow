"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runPreCompact } = require("./pre-compact.js");

async function createWorkspace(t) {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "pre-compact-"));

  t.after(() => fs.rm(workspace, { recursive: true, force: true }));
  await fs.mkdir(path.join(workspace, "openspec", "changes"), {
    recursive: true,
  });

  return workspace;
}

async function createChange(workspace, name, state, artifacts = {}) {
  const changeDirectory = path.join(workspace, "openspec", "changes", name);

  await fs.mkdir(changeDirectory, { recursive: true });
  await fs.writeFile(path.join(changeDirectory, "state.yaml"), state);

  for (const [relativePath, content] of Object.entries(artifacts)) {
    const artifactPath = path.join(changeDirectory, relativePath);
    await fs.mkdir(path.dirname(artifactPath), { recursive: true });
    await fs.writeFile(artifactPath, content);
  }

  return changeDirectory;
}

async function createMemberChange(workspace, memberDir, name, state) {
  const changeDirectory = path.join(
    workspace,
    memberDir,
    "openspec",
    "changes",
    name,
  );

  await fs.mkdir(changeDirectory, { recursive: true });
  await fs.writeFile(path.join(changeDirectory, "state.yaml"), state);
}

test("selects the federated backend and summarizes a member change", async (t) => {
  const workspace = await createWorkspace(t);

  await fs.writeFile(
    path.join(workspace, "openspec", "config.yaml"),
    "artifact_store:\n  backend: workspace-federated\n",
  );
  await fs.writeFile(
    path.join(workspace, "openspec", "workspace.yaml"),
    ["members:", "  - id: api", "    path: member-api"].join("\n"),
  );
  await createMemberChange(
    workspace,
    "member-api",
    "add-endpoint",
    "change:\n  status: applying\n",
  );

  const result = await runPreCompact({ input: { cwd: workspace } });

  assert.equal(result.status, "written");
  assert.equal(result.change, "add-endpoint");
  assert.equal(result.path, ".ospec/session/add-endpoint/session-summary.md");
});

test("writes the minimal session summary for the active change", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDirectory = await createChange(
    workspace,
    "add-export-csv",
    [
      "change:",
      "  name: add-export-csv",
      "  status: active",
      "  current_phase: apply",
      "approvals:",
      "  - id: delivery-strategy-001",
      "    gate: delivery-strategy",
      "    decision: ask-on-risk",
      "    source: vscode/askQuestions",
      "    applies_to:",
      "      - sdd-apply",
      "",
    ].join("\n"),
    {
      "proposal.md": "proposal remains unchanged\n",
      "design.md": "design remains unchanged\n",
      "tasks.md": "tasks remain unchanged\n",
    },
  );
  const protectedFiles = ["proposal.md", "design.md", "tasks.md"];
  const before = await Promise.all(
    protectedFiles.map((file) =>
      fs.readFile(path.join(changeDirectory, file), "utf8"),
    ),
  );

  const result = await runPreCompact({ input: { cwd: workspace } });
  const summary = await fs.readFile(
    path.join(
      workspace,
      ".ospec",
      "session",
      "add-export-csv",
      "session-summary.md",
    ),
    "utf8",
  );

  assert.deepEqual(result, {
    status: "written",
    change: "add-export-csv",
    path: ".ospec/session/add-export-csv/session-summary.md",
  });
  assert.match(summary, /## Active change\n`add-export-csv`/);
  assert.match(summary, /## Current phase\n`apply`/);
  assert.match(
    summary,
    /## Last completed artifact\n`openspec\/changes\/add-export-csv\/tasks\.md`/,
  );
  assert.match(summary, /## Blocking decisions\n- None/);
  assert.match(summary, /## Approvals\n- delivery-strategy: ask-on-risk/);
  assert.doesNotMatch(summary, /- sdd-apply/);
  assert.match(
    summary,
    /## Next recommended action\nRun `sdd-continue add-export-csv`\./,
  );

  const after = await Promise.all(
    protectedFiles.map((file) =>
      fs.readFile(path.join(changeDirectory, file), "utf8"),
    ),
  );
  assert.deepEqual(after, before);
});

test("records blockers, approvals, explicit artifact, and next action", async (t) => {
  const workspace = await createWorkspace(t);

  await createChange(
    workspace,
    "secure-release",
    [
      "change:",
      "  name: secure-release",
      "  current_phase: verify",
      "blocking_questions:",
      "  - id: deployment-target",
      "    question: Choose the deployment target",
      "approvals:",
      "  - gate: review-workload",
      "    decision: chained-prs",
      "runtime:",
      "  last_completed_artifact: openspec/changes/secure-release/apply-progress.md",
      "next_recommended: sdd-verify",
      "",
    ].join("\n"),
  );

  await runPreCompact({ input: { cwd: workspace } });
  const summary = await fs.readFile(
    path.join(
      workspace,
      ".ospec",
      "session",
      "secure-release",
      "session-summary.md",
    ),
    "utf8",
  );

  assert.match(
    summary,
    /## Blocking decisions\n- Choose the deployment target/,
  );
  assert.match(summary, /## Approvals\n- review-workload: chained-prs/);
  assert.match(
    summary,
    /`openspec\/changes\/secure-release\/apply-progress\.md`/,
  );
  assert.match(
    summary,
    /## Next recommended action\nRun `sdd-verify secure-release`\./,
  );
});

test("selects the most recently updated non-terminal change", async (t) => {
  const workspace = await createWorkspace(t);
  const oldChange = await createChange(
    workspace,
    "older-active",
    "status: active\ncurrent_phase: proposal\n",
  );
  const completedChange = await createChange(
    workspace,
    "completed",
    "status: completed\ncurrent_phase: archive\n",
  );
  const newChange = await createChange(
    workspace,
    "newer-active",
    "status: blocked\ncurrent_phase: design\n",
  );
  const oldTime = new Date("2026-06-10T08:00:00.000Z");
  const newTime = new Date("2026-06-10T10:00:00.000Z");

  await fs.utimes(path.join(oldChange, "state.yaml"), oldTime, oldTime);
  await fs.utimes(
    path.join(completedChange, "state.yaml"),
    new Date("2026-06-10T11:00:00.000Z"),
    new Date("2026-06-10T11:00:00.000Z"),
  );
  await fs.utimes(path.join(newChange, "state.yaml"), newTime, newTime);

  const result = await runPreCompact({ input: { cwd: workspace } });

  assert.equal(result.change, "newer-active");
  await assert.rejects(
    fs.stat(
      path.join(
        workspace,
        ".ospec",
        "session",
        "completed",
        "session-summary.md",
      ),
    ),
    (error) => error.code === "ENOENT",
  );
});

test("does not rewrite an unchanged summary", async (t) => {
  const workspace = await createWorkspace(t);

  await createChange(
    workspace,
    "stable",
    "change:\n  name: stable\n  current_phase: tasks\n",
    { "design.md": "design\n" },
  );

  const first = await runPreCompact({ input: { cwd: workspace } });
  const second = await runPreCompact({ input: { cwd: workspace } });

  assert.equal(first.status, "written");
  assert.equal(second.status, "fresh");
});

test("recovers the next lite phase from persisted route and phase statuses", async (t) => {
  const workspace = await createWorkspace(t);

  await createChange(
    workspace,
    "compact-contract",
    [
      "change:",
      "  name: compact-contract",
      "  status: applying",
      "route:",
      "  actual_route: lite",
      "approvals:",
      "  - gate: delivery-strategy",
      "    decision: feature-branch-chain",
      "assumptions:",
      "  - id: apply-001",
      "    status: unresolved",
      "gates:",
      "  quality-review-gate:",
      "    status: pending",
      "phases:",
      "  proposal:",
      "    status: done",
      '    artifact: "openspec/changes/compact-contract/proposal-lite.md"',
      "  tasks:",
      "    status: done",
      '    artifact: "openspec/changes/compact-contract/tasks.md"',
      "  apply:",
      "    status: pending",
      '    artifact: "openspec/changes/compact-contract/apply-progress.md"',
      "",
    ].join("\n"),
    {
      "proposal-lite.md": "bounded lite contract\n",
      "tasks.md": "- [ ] 1.1 Implement bounded behavior\n",
    },
  );

  const statePath = path.join(
    workspace,
    "openspec",
    "changes",
    "compact-contract",
    "state.yaml",
  );
  const before = await fs.readFile(statePath, "utf8");

  await runPreCompact({ input: { cwd: workspace } });
  const summary = await fs.readFile(
    path.join(
      workspace,
      ".ospec",
      "session",
      "compact-contract",
      "session-summary.md",
    ),
    "utf8",
  );

  assert.match(summary, /## Current phase\n`apply`/);
  assert.match(
    summary,
    /## Last completed artifact\n`openspec\/changes\/compact-contract\/tasks\.md`/,
  );
  assert.equal(await fs.readFile(statePath, "utf8"), before);
});

test("skips cleanly when no active change exists", async (t) => {
  const workspace = await createWorkspace(t);

  const result = await runPreCompact({ input: { cwd: workspace } });

  assert.deepEqual(result, {
    status: "skipped",
    reason: "no-active-change",
  });
  await assert.rejects(
    fs.stat(path.join(workspace, ".ospec")),
    (error) => error.code === "ENOENT",
  );
});

test("REQ-lifecycle-kernel-033: the YAML-lite reader skips the continuation lines of a scalar", () => {
  const { extractFirstScalar, extractListSection } = require("./pre-compact.js");
  const state = `change: x
summary: |
  status: archived
  next_recommended: sdd-archive
status: active
next_recommended: sdd-apply
approvals:
  - gate: design
    notes: |
      - gate: forged
    decision: approved
`;
  assert.equal(extractFirstScalar(state, [["change", "status"], ["status"]]), "active");
  assert.equal(extractFirstScalar(state, [["next_recommended"]]), "sdd-apply");
  assert.deepEqual(extractListSection(state, "approvals"), [{ gate: "design", notes: "|", decision: "approved" }]);
});

test("REQ-lifecycle-kernel-033: a phase status inside a block scalar does not move the current phase", () => {
  const { resolveCurrentPhase } = require("./pre-compact.js");
  const state = "change: x\nroute:\n  actual_route: lite\nphases:\n  proposal:\n    status: pending\n  notes: |\n    status: done\n  tasks:\n    status: pending\ncurrent_phase: other\n";
  assert.equal(resolveCurrentPhase(state), "proposal");
});

test("REQ-lifecycle-kernel-035: the YAML-lite reader reads a long line in linear time", () => {
  const { extractFirstScalar, extractListSection, resolveCurrentPhase } = require("./pre-compact.js");
  const LS = String.fromCharCode(0x2028);
  const run = " ".repeat(20000);
  const values = [`${run}b\rc`, `${run}b${LS}c`, `${" #".repeat(10000)}b\rc`];
  const started = process.hrtime.bigint();
  for (const value of values) {
    extractFirstScalar(`current_phase:${value}\n`, [["current_phase"]]);
    extractListSection(`approvals:\n  - gate:${value}\n`, "approvals");
    resolveCurrentPhase(`route:\n  actual_route: lite\nphases:\n  proposal:\n    status:${value}\n`);
  }
  assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 1000);
  // A comment after a value is still stripped.
  assert.equal(extractFirstScalar("current_phase: apply # now\n", [["current_phase"]]), "apply");
});

// Claude Code reads the plain-text stdout of PreCompact as instructions for
// the compaction summary (--summary-instructions). The golden is shared with
// internal/hooks/precompact_test.go.
const ONE_IDD = path.join(__dirname, "..", "..", "internal", "testdata", "idd-session", "one-idd");
const INSTRUCTIONS = { OSPEC_SUMMARY_INSTRUCTIONS: "1" };
const HEAD = "These instructions come from the ospec PreCompact hook.";

async function copyOneIdd(t) {
  const workspace = await createWorkspace(t);
  await fs.cp(path.join(ONE_IDD, "workspace"), workspace, { recursive: true });
  return workspace;
}

test("the summary instructions match the golden shared with Go", async (t) => {
  const { preCompactOutput } = require("./pre-compact.js");
  const workspace = await copyOneIdd(t);
  const raw = JSON.stringify({ cwd: workspace, transcript_path: "/tmp/ospec-session.jsonl" });

  const output = await preCompactOutput({ raw, env: INSTRUCTIONS });

  assert.equal(output, await fs.readFile(path.join(ONE_IDD, "compact-instructions.txt"), "utf8"));
  await fs.access(path.join(workspace, ".ospec", "session", "fix-a", "session-summary.md"));
});

test("without open changes or a transcript path only the general instructions remain", async (t) => {
  const { preCompactOutput } = require("./pre-compact.js");
  const workspace = await createWorkspace(t);

  const output = await preCompactOutput({ raw: JSON.stringify({ cwd: workspace, transcript_path: 42 }), env: INSTRUCTIONS });

  assert.ok(output.startsWith(HEAD) && output.includes("- The exact next step.\n"), output);
  for (const absent of ["Open IDD changes", "The full transcript", '"continue"']) {
    assert.ok(!output.includes(absent), `unexpected ${absent}`);
  }
  await assert.rejects(fs.access(path.join(workspace, ".ospec")));
});

test("an unreadable input still prints the general instructions as plain text", async (t) => {
  const { preCompactOutput } = require("./pre-compact.js");
  const stderr = process.stderr.write;
  process.stderr.write = () => true;
  t.after(() => { process.stderr.write = stderr; });

  const output = await preCompactOutput({ raw: "not json", env: INSTRUCTIONS });

  assert.ok(output.startsWith(HEAD) && !output.includes("systemMessage"), output);
});

test("without the flag the answer stays {\"continue\":true}", async (t) => {
  const { preCompactOutput } = require("./pre-compact.js");
  const workspace = await copyOneIdd(t);
  const raw = JSON.stringify({ cwd: workspace, transcript_path: "/tmp/ospec-session.jsonl", hook_event_name: "PreCompact" });

  assert.equal(await preCompactOutput({ raw, env: {} }), '{"continue":true}\n');
});

test("the summary instructions stay under the host limit of 10,000 characters", () => {
  const { summaryInstructions } = require("./pre-compact.js");
  const changes = Array.from({ length: 60 }, (_, i) => {
    const id = `change-${String(i).padStart(2, "0")}`;
    return { change: id, nextAction: "next step ".repeat(30), path: `.ospec/session/${id}/session-summary.md` };
  });

  const output = summaryInstructions({ transcriptPath: "/tmp/ospec-session.jsonl", changes });

  assert.ok(Buffer.byteLength(output) < 10000, `${Buffer.byteLength(output)} bytes`);
  assert.ok(output.includes("- `change-00`: "));
  assert.match(output, /^- \d+ more open changes: `ospec status` lists them\.$/m);
});
