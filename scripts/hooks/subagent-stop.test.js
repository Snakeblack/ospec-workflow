"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { parseModels } = require("../configure/cli.js");

const {
  EVENT_RELATIVE_PATH,
  estimateResultTokens,
  findResolutionInInput,
  findTextResolution,
  isDegradedResolution,
  persistContextMeasurement,
  persistPhaseCost,
  persistResultEnvelope,
  persistReviewReceipt,
  resolveDispatchStatus,
  runSubagentStop,
  resolveHostBinding,
} = require("./subagent-stop.js");
const { readReceipt, receiptPath, resultDigest } = require("../lib/review-receipt.js");
const {
  PHASE_COST_FILE_NAME,
  CONTEXT_MEASUREMENT_FILE_NAME,
  appendPhaseCost,
} = require("../lib/ospec-state.js");

async function createWorkspace(t) {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "subagent-stop-"));

  t.after(() => fs.rm(workspace, { recursive: true, force: true }));
  return workspace;
}

async function readEvents(workspace) {
  const content = await fs.readFile(
    path.join(workspace, ...EVENT_RELATIVE_PATH.split("/")),
    "utf8",
  );

  return content
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
}

async function readRootModels() {
  const content = await fs.readFile(path.resolve(__dirname, "../..", "models.yaml"), "utf8");
  return parseModels(content);
}

test("records fallback-registry resolution from a structured result", async (t) => {
  const workspace = await createWorkspace(t);

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      timestamp: "2026-06-10T10:35:00+02:00",
      agent_id: "subagent-456",
      agent_type: "sdd-apply",
      result: {
        status: "success",
        skill_resolution: "fallback-registry",
      },
    },
  });

  assert.equal(result.status, "warning-recorded");
  assert.deepEqual(await readEvents(workspace), [
    {
      timestamp: "2026-06-10T10:35:00+02:00",
      agent: "sdd-apply",
      skill_resolution: "fallback-registry",
      action: "refresh-registry-next-delegation",
    },
  ]);
});

test("extracts degraded or none resolution from textual and JSON results", () => {
  assert.equal(
    findTextResolution(
      'Completed work.\n{"status":"partial","skill_resolution":"fallback-path"}',
    ),
    "fallback-path",
  );
  assert.equal(
    findResolutionInInput({
      output: "status: blocked\nskill_resolution: none\n",
    }),
    "none",
  );
  assert.equal(isDegradedResolution("fallback-registry"), true);
  assert.equal(isDegradedResolution("fallback-path"), true);
  assert.equal(isDegradedResolution("injected"), false);
});

test("uses the latest structured resolution from a transcript", async (t) => {
  const workspace = await createWorkspace(t);
  const transcriptPath = path.join(workspace, "transcript.jsonl");

  await fs.writeFile(
    transcriptPath,
    [
      JSON.stringify({
        role: "system",
        content: "Agents must report skill_resolution: injected.",
      }),
      JSON.stringify({
        role: "assistant",
        result: {
          status: "success",
          skill_resolution: "fallback-registry",
        },
      }),
      "",
    ].join("\n"),
  );

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-verify",
      transcript_path: transcriptPath,
    },
    now: () => new Date("2026-06-10T08:35:00.000Z"),
  });

  assert.equal(result.status, "warning-recorded");
  assert.deepEqual(await readEvents(workspace), [
    {
      timestamp: "2026-06-10T08:35:00.000Z",
      agent: "sdd-verify",
      skill_resolution: "fallback-registry",
      action: "refresh-registry-next-delegation",
    },
  ]);
});

// REQ-hooks-006: on the codex target, the host names the transcript field
// `agent_transcript_path` instead of `transcript_path`. SubagentStop must
// accept it as an alias/fallback source for the same §5.2 step-3 JSONL
// resolution logic, with no other behavior change.
test("resolves skill_resolution from input.agent_transcript_path (codex alias)", async (t) => {
  const workspace = await createWorkspace(t);
  const transcriptPath = path.join(workspace, "transcript.jsonl");

  await fs.writeFile(
    transcriptPath,
    [
      JSON.stringify({
        role: "assistant",
        result: {
          status: "success",
          skill_resolution: "fallback-path",
        },
      }),
      "",
    ].join("\n"),
  );

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-verify",
      agent_transcript_path: transcriptPath,
    },
    now: () => new Date("2026-06-10T08:40:00.000Z"),
  });

  assert.equal(result.status, "warning-recorded");
  assert.deepEqual(await readEvents(workspace), [
    {
      timestamp: "2026-06-10T08:40:00.000Z",
      agent: "sdd-verify",
      skill_resolution: "fallback-path",
      action: "refresh-registry-next-delegation",
    },
  ]);
});

test("does not write events for injected resolution", async (t) => {
  const workspace = await createWorkspace(t);

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: '{"skill_resolution":"injected"}',
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    reason: "healthy-resolution",
  });
  await assert.rejects(
    fs.stat(path.join(workspace, ".ospec")),
    (error) => error.code === "ENOENT",
  );
});

test("does not invent a warning when resolution is unavailable", async (t) => {
  const workspace = await createWorkspace(t);

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_id: "subagent-123",
      agent_type: "Plan",
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    reason: "resolution-unavailable",
  });
});

// --- Result Envelope extraction/validation/persistence (C5) -----------------

const STATE_WITH_EMPTY_DESIGN_SUMMARY = [
  "change: strict-result-envelope",
  "status: applying",
  "phases:",
  "  design:",
  "    status: done",
  '    artifact: "openspec/changes/strict-result-envelope/design.md"',
  '    summary: ""',
  "",
].join("\n");

const STATE_WITH_NON_EMPTY_DESIGN_SUMMARY = [
  "change: strict-result-envelope",
  "status: applying",
  "phases:",
  "  design:",
  "    status: done",
  '    artifact: "openspec/changes/strict-result-envelope/design.md"',
  '    summary: "Already written by the agent."',
  "",
].join("\n");

const STATE_WITH_EMPTY_SPEC_SUMMARY = [
  "change: strict-result-envelope",
  "status: planning",
  "phases:",
  "  spec:",
  "    status: done",
  '    artifact: "openspec/changes/strict-result-envelope/specs/**/spec.md"',
  '    summary: ""',
  "",
].join("\n");

function buildFenceText(envelope) {
  return [
    "Some prose the agent wrote.",
    "",
    "```json:result-envelope",
    JSON.stringify(envelope),
    "```",
    "",
  ].join("\n");
}

async function createChangeWorkspace(t, stateContent) {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(
    workspace,
    "openspec",
    "changes",
    "strict-result-envelope",
  );

  await fs.mkdir(changeDir, { recursive: true });
  const statePath = path.join(changeDir, "state.yaml");
  await fs.writeFile(statePath, stateContent, "utf8");

  return { workspace, statePath };
}

const VALID_ENVELOPE = {
  status: "success",
  executive_summary: "Diseñó el flujo de persistencia del envelope.",
  artifacts: ["openspec/changes/strict-result-envelope/design.md"],
  next_recommended: "sdd-tasks",
  risks: "None",
  skill_resolution: "injected",
  key_decisions: ["Fill-gap merge sobre last-writer-wins"],
};

const VALID_SPEC_ENVELOPE = {
  ...VALID_ENVELOPE,
  residual_ambiguity: false,
  public_contract_questions: [],
  conflicting_requirements: [],
  missing_acceptance_criteria: [],
};

test("valid envelope fence is persisted into the active change's state.yaml", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  const updatedState = await fs.readFile(statePath, "utf8");
  assert.match(
    updatedState,
    /summary: "Diseñó el flujo de persistencia del envelope\."/,
  );
  assert.match(
    updatedState,
    /key_decisions:\s*\n\s*- "Fill-gap merge sobre last-writer-wins"/,
  );
});

test("persists a phase summary without replacing route or continuation state", async (t) => {
  const state = [
    "change: strict-result-envelope",
    "status: applying",
    "route:",
    "  actual_route: lite",
    "approvals:",
    "  - id: delivery-001",
    "    decision: feature-branch-chain",
    "assumptions:",
    "  - id: apply-001",
    "    status: unresolved",
    "gates:",
    "  quality-review-gate:",
    "    status: pending",
    "phases:",
    "  design:",
    "    status: done",
    '    artifact: "openspec/changes/strict-result-envelope/design.md"',
    '    summary: ""',
    "",
  ].join("\n");
  const { workspace, statePath } = await createChangeWorkspace(t, state);

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  const updated = await fs.readFile(statePath, "utf8");
  assert.match(updated, /actual_route: lite/);
  assert.match(updated, /decision: feature-branch-chain/);
  assert.match(updated, /id: apply-001/);
  assert.match(updated, /quality-review-gate:/);
  assert.match(updated, /summary: "Diseñó el flujo de persistencia del envelope\."/);
});

test("missing fence — no state.yaml write, stdout/return unaffected", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: "Just prose, no fence at all. skill_resolution: injected.",
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    reason: "healthy-resolution",
  });
  const untouchedState = await fs.readFile(statePath, "utf8");
  assert.equal(untouchedState, STATE_WITH_EMPTY_DESIGN_SUMMARY);
});

test("malformed fence (invalid JSON) — validation fails safely, no write", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: "```json:result-envelope\n{ not valid json\n```",
    },
  });

  const untouchedState = await fs.readFile(statePath, "utf8");
  assert.equal(untouchedState, STATE_WITH_EMPTY_DESIGN_SUMMARY);
});

test("unterminated nested YAML scalar fails closed and preserves state bytes", async (t) => {
  const malformedState = [
    "change: strict-result-envelope",
    "status: applying",
    "phases:",
    "  design:",
    '    summary: "unterminated',
    "",
  ].join("\n");
  const { workspace, statePath } = await createChangeWorkspace(t, malformedState);

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  assert.deepEqual(result, { status: "skipped", reason: "healthy-resolution" });
  assert.equal(await fs.readFile(statePath, "utf8"), malformedState);
});

test("fence missing a required field — validation fails safely, no write", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const incomplete = { ...VALID_ENVELOPE };
  delete incomplete.status;

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(incomplete),
    },
  });

  const untouchedState = await fs.readFile(statePath, "utf8");
  assert.equal(untouchedState, STATE_WITH_EMPTY_DESIGN_SUMMARY);
});

test("distinct re-run of a done phase without stored hash applies (corrected replay semantics)", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_NON_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  const updatedState = await fs.readFile(statePath, "utf8");
  assert.ok(updatedState.includes('summary: "Diseñó el flujo de persistencia del envelope."'));
  assert.ok(updatedState.includes('- "Fill-gap merge sobre last-writer-wins"'));
});

test("successful sdd-spec envelope without ambiguity signals is not persisted", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_SPEC_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-spec",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  assert.equal(await fs.readFile(statePath, "utf8"), STATE_WITH_EMPTY_SPEC_SUMMARY);
});

test("spaced sdd-spec metadata canonicalizes before valid and invalid persistence", async (t) => {
  const validWorkspace = await createChangeWorkspace(t, STATE_WITH_EMPTY_SPEC_SUMMARY);
  await runSubagentStop({
    input: {
      cwd: validWorkspace.workspace,
      agent_type: "sdd-spec ",
      result: buildFenceText(VALID_SPEC_ENVELOPE),
    },
  });
  assert.match(await fs.readFile(validWorkspace.statePath, "utf8"), /summary: "Diseñó/);

  const invalidWorkspace = await createChangeWorkspace(t, STATE_WITH_EMPTY_SPEC_SUMMARY);
  await runSubagentStop({
    input: {
      cwd: invalidWorkspace.workspace,
      agent_type: "sdd-spec ",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });
  assert.equal(
    await fs.readFile(invalidWorkspace.statePath, "utf8"),
    STATE_WITH_EMPTY_SPEC_SUMMARY,
  );
});

test("whitespace-only agent_type falls back to agent_name for spec persistence", async (t) => {
  const validWorkspace = await createChangeWorkspace(t, STATE_WITH_EMPTY_SPEC_SUMMARY);
  await runSubagentStop({
    input: {
      cwd: validWorkspace.workspace,
      agent_type: "   ",
      agent_name: "sdd-spec",
      result: buildFenceText(VALID_SPEC_ENVELOPE),
    },
  });
  assert.match(await fs.readFile(validWorkspace.statePath, "utf8"), /summary: "Diseñó/);

  const precedenceWorkspace = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  await runSubagentStop({
    input: {
      cwd: precedenceWorkspace.workspace,
      agent_type: " sdd-design ",
      agent_name: "sdd-spec",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });
  assert.match(await fs.readFile(precedenceWorkspace.statePath, "utf8"), /summary: "Diseñó/);
});

test("no active change resolvable — envelope persistence is a safe no-op", async (t) => {
  const workspace = await createWorkspace(t);

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    reason: "healthy-resolution",
  });
  await assert.rejects(
    fs.stat(path.join(workspace, "openspec")),
    (error) => error.code === "ENOENT",
  );
});

test("multiple active changes remain unattributed and emit one observable-only audit", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const secondChange = path.join(workspace, "openspec", "changes", "second-active-change");
  const secondStatePath = path.join(secondChange, "state.yaml");
  await fs.mkdir(secondChange, { recursive: true });
  await fs.writeFile(secondStatePath, STATE_WITH_EMPTY_DESIGN_SUMMARY, "utf8");

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      status: "success",
      result: buildFenceText(VALID_ENVELOPE),
    },
    now: () => new Date("2026-09-26T10:00:00.000Z"),
  });

  assert.deepEqual(result, { status: "skipped", reason: "healthy-resolution" });
  assert.equal(await fs.readFile(statePath, "utf8"), STATE_WITH_EMPTY_DESIGN_SUMMARY);
  assert.equal(await fs.readFile(secondStatePath, "utf8"), STATE_WITH_EMPTY_DESIGN_SUMMARY);
  await assert.rejects(readPhaseCosts(workspace, "strict-result-envelope"), { code: "ENOENT" });
  await assert.rejects(readPhaseCosts(workspace, "second-active-change"), { code: "ENOENT" });
  await assert.rejects(readContextMeasurements(workspace, "strict-result-envelope"), { code: "ENOENT" });
  await assert.rejects(readContextMeasurements(workspace, "second-active-change"), { code: "ENOENT" });
  assert.deepEqual(await readEvents(workspace), [{
    timestamp: "2026-09-26T10:00:00.000Z",
    agent: "sdd-design",
    event_type: "subagent-stop-audit",
    action: "skip-change-scoped-observability",
    reason: "ambiguous-active-change",
    authentication: "none",
  }]);
});

test("exported persistence helpers skip ambiguous active changes without selecting one", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const secondChange = path.join(workspace, "openspec", "changes", "second-active-change");
  await fs.mkdir(secondChange, { recursive: true });
  await fs.writeFile(path.join(secondChange, "state.yaml"), STATE_WITH_EMPTY_DESIGN_SUMMARY, "utf8");

  await persistResultEnvelope({
    input: { cwd: workspace, agent_type: "sdd-design", result: buildFenceText(VALID_ENVELOPE) },
    workspace,
  });
  assert.equal((await persistPhaseCost({
    input: { cwd: workspace, agent_type: "sdd-design", result: "cost" }, workspace,
  })).reason, "ambiguous-active-change");
  assert.equal((await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-design" }, workspace,
  })).reason, "ambiguous-active-change");
  assert.equal(await fs.readFile(statePath, "utf8"), STATE_WITH_EMPTY_DESIGN_SUMMARY);
  await assert.rejects(fs.stat(path.join(workspace, ".ospec", "session")), { code: "ENOENT" });
});

test("persistResultEnvelope recovers an orphaned state.yaml.bak before its fresh re-read (CRITICAL remediation)", async (t) => {
  const workspace = await createWorkspace(t);
  const changeDir = path.join(
    workspace,
    "openspec",
    "changes",
    "strict-result-envelope",
  );
  await fs.mkdir(changeDir, { recursive: true });
  // Simulate a crash right after the rename-fallback's backup step: only the
  // .bak sibling survives, state.yaml itself is missing.
  const bakPath = path.join(changeDir, "state.yaml.bak");
  const statePath = path.join(changeDir, "state.yaml");
  await fs.writeFile(bakPath, STATE_WITH_EMPTY_DESIGN_SUMMARY, "utf8");

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  const recovered = await fs.readFile(statePath, "utf8");
  assert.match(
    recovered,
    /summary: "Diseñó el flujo de persistencia del envelope\."/,
  );
  await assert.rejects(fs.stat(bakPath), { code: "ENOENT" });
});

test("non-sdd agent_type is ignored — state.yaml is left byte-for-byte intact", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "Plan",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  const untouchedState = await fs.readFile(statePath, "utf8");
  assert.equal(untouchedState, STATE_WITH_EMPTY_DESIGN_SUMMARY);
});

test("persistResultEnvelope persists valid envelope from prefixed dispatch (plugin-host:sdd-design) and skips fail-safely for foreign agent (host:unsupported-worker) [REQ-hooks-015, REQ-agent-identity-002]", async (t) => {
  // Dispatches prefijados válidos persisten summary y key_decisions en state.yaml
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await persistResultEnvelope({
    input: {
      cwd: workspace,
      agent_type: "plugin-host:sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
    workspace,
  });

  const updatedState = await fs.readFile(statePath, "utf8");
  assert.match(
    updatedState,
    /summary: "Diseñó el flujo de persistencia del envelope\."/,
  );
  assert.match(
    updatedState,
    /key_decisions:\s*\n\s*- "Fill-gap merge sobre last-writer-wins"/,
  );

  // Omisión fail-safe ante agentes no reconocidos o foráneos (host:unsupported-worker)
  const foreignWorkspace = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await persistResultEnvelope({
    input: {
      cwd: foreignWorkspace.workspace,
      agent_type: "host:unsupported-worker",
      result: buildFenceText(VALID_ENVELOPE),
    },
    workspace: foreignWorkspace.workspace,
  });

  const untouchedState = await fs.readFile(foreignWorkspace.statePath, "utf8");
  assert.equal(untouchedState, STATE_WITH_EMPTY_DESIGN_SUMMARY);
});

test("key_decisions with mixed non-string entries only persists the strings (parity with Go, which filters non-strings)", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const envelopeWithMixedKeyDecisions = {
    ...VALID_ENVELOPE,
    key_decisions: ["A real decision", 42, { nested: true }, "Another real decision", null],
  };

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(envelopeWithMixedKeyDecisions),
    },
  });

  const updatedState = await fs.readFile(statePath, "utf8");
  assert.match(updatedState, /- "A real decision"/);
  assert.match(updatedState, /- "Another real decision"/);
  assert.doesNotMatch(updatedState, /-\s*"?42"?/);
  assert.doesNotMatch(updatedState, /nested/);
});

test("findEnvelopeInValue resolves sibling fences last-sibling-wins, matching findStructuredResolution's semantics", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const firstEnvelope = { ...VALID_ENVELOPE, executive_summary: "First sibling fence — must lose." };
  const secondEnvelope = { ...VALID_ENVELOPE, executive_summary: "Second sibling fence — must win." };

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: {
        first: buildFenceText(firstEnvelope),
        second: buildFenceText(secondEnvelope),
      },
    },
  });

  const updatedState = await fs.readFile(statePath, "utf8");
  assert.match(updatedState, /summary: "Second sibling fence — must win\."/);
  assert.doesNotMatch(updatedState, /First sibling fence/);
});

test("appends one valid JSON object per degraded event", async (t) => {
  const workspace = await createWorkspace(t);

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-apply",
      result: { skill_resolution: "none" },
    },
    now: () => new Date("2026-06-10T08:35:00.000Z"),
  });
  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-spec",
      result: { skill_resolution: "fallback-path" },
    },
    now: () => new Date("2026-06-10T08:36:00.000Z"),
  });

  const events = await readEvents(workspace);

  assert.equal(events.length, 2);
  assert.equal(events[0].skill_resolution, "none");
  assert.equal(events[1].skill_resolution, "fallback-path");
});

// ── appendPhaseCost (ospec-state.js) — Phase 1 store writer (REQ-hooks-001) ──

test("appendPhaseCost writes a JSONL line under .ospec/session/{change}/phase-costs.jsonl", async (t) => {
  const workspace = await createWorkspace(t);

  await appendPhaseCost({
    workspace,
    changeName: "add-x",
    record: {
      phase: "design",
      agent: "sdd-design",
      est_tokens: 42,
      status: "success",
      ts: "2026-07-04T15:00:00.000Z",
    },
  });

  const filePath = path.join(
    workspace,
    ".ospec",
    "session",
    "add-x",
    PHASE_COST_FILE_NAME,
  );
  const content = await fs.readFile(filePath, "utf8");
  const lines = content.trim().split(/\r?\n/).map((line) => JSON.parse(line));

  assert.equal(lines.length, 1);
  assert.equal(lines[0].row_index, 0);
  assert.match(lines[0].row_attestation_sha256, /^[a-f0-9]{64}$/);
  delete lines[0].row_index;
  delete lines[0].row_attestation_sha256;
  assert.deepEqual(lines[0], {
    phase: "design",
    agent: "sdd-design",
    est_tokens: 42,
    status: "success",
    ts: "2026-07-04T15:00:00.000Z",
    relaunch: false,
  });
});

test("appendPhaseCost appends a second record as a second JSONL line (triangulation)", async (t) => {
  const workspace = await createWorkspace(t);

  await appendPhaseCost({
    workspace,
    changeName: "add-x",
    record: { phase: "spec", agent: "sdd-spec", est_tokens: 10, status: "success", ts: "T1" },
  });
  await appendPhaseCost({
    workspace,
    changeName: "add-x",
    record: { phase: "apply", agent: "sdd-apply", est_tokens: 20, status: "unknown", ts: "T2" },
  });

  const filePath = path.join(
    workspace,
    ".ospec",
    "session",
    "add-x",
    PHASE_COST_FILE_NAME,
  );
  const content = await fs.readFile(filePath, "utf8");
  const lines = content.trim().split(/\r?\n/).map((line) => JSON.parse(line));

  assert.equal(lines.length, 2);
  assert.equal(lines[0].phase, "spec");
  assert.equal(lines[1].phase, "apply");
});

// ── persistPhaseCost — Phase 2 (REQ-hooks-001) ───────────────────────────────

async function readPhaseCosts(workspace, changeName) {
  const filePath = path.join(
    workspace,
    ".ospec",
    "session",
    changeName,
    PHASE_COST_FILE_NAME,
  );
  const content = await fs.readFile(filePath, "utf8");

  return content
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
}

async function readContextMeasurements(workspace, changeName) {
  const filePath = path.join(workspace, ".ospec", "session", changeName, CONTEXT_MEASUREMENT_FILE_NAME);
  return (await fs.readFile(filePath, "utf8")).trim().split(/\r?\n/).map((line) => JSON.parse(line));
}

// ── Lane CX0 Claude (REQ-context-measurement-007/008, REQ-hooks-018) ─────────

/**
 * Escribe una transcripción Claude JSONL en el workspace y devuelve su ruta.
 * @param {string} workspace directorio temporal del fixture
 * @param {Array<object>} entries entradas JSONL a serializar
 */
async function writeClaudeTranscript(workspace, entries) {
  const transcriptPath = path.join(workspace, "claude-session.jsonl");
  await fs.writeFile(
    transcriptPath,
    entries.map((entry) => JSON.stringify(entry)).join("\n") + "\n",
    "utf8",
  );
  return transcriptPath;
}

test("[REQ-context-measurement-007][REQ-hooks-018] CM-007: uso completo de la transcripción alimenta CX0 available + derivadas runtime-derived", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const transcriptPath = await writeClaudeTranscript(workspace, [
    { type: "user", message: { role: "user", content: "prepara el informe" } },
    { type: "assistant", message: { role: "assistant", usage: { input_tokens: 1000, output_tokens: 200, cached_input_tokens: 400 } } },
  ]);

  const outcome = await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-design", transcript_path: transcriptPath },
    workspace,
    env: {},
  });

  assert.equal(outcome.status, "recorded");
  assert.equal(outcome.fallback, "host-field-unavailable", "solo artifact_* y tool_output_tokens quedan sin observación");
  const [record] = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(record.dimensions.host, "claude", "la firma de transcripción (tier 5) resuelve host claude");
  const m = record.metrics;
  assert.equal(m.input_tokens.status, "available");
  assert.equal(m.input_tokens.source, "host-observed");
  assert.equal(m.input_tokens.value, 1000);
  assert.equal(m.output_tokens.status, "available");
  assert.equal(m.output_tokens.source, "host-observed");
  assert.equal(m.output_tokens.value, 200);
  assert.equal(m.cached_input_tokens.status, "available");
  assert.equal(m.cached_input_tokens.source, "host-observed");
  assert.equal(m.cached_input_tokens.value, 400);
  assert.equal(m.uncached_input_tokens.status, "available");
  assert.equal(m.uncached_input_tokens.source, "runtime-derived");
  assert.equal(m.uncached_input_tokens.value, 600);
  assert.equal(m.uncached_input_tokens.formula_version, "uncached-input/v1");
  assert.equal(m.unique_context.status, "available");
  assert.equal(m.unique_context.source, "runtime-derived");
  assert.equal(m.unique_context.value, 600);
  assert.equal(m.duplicated_context.status, "available");
  assert.equal(m.duplicated_context.source, "runtime-derived");
  assert.equal(m.duplicated_context.value, 400);
  assert.equal(m.amplification.status, "available", "amplification/v1 disponible con unique_context > 0");
  assert.equal(m.amplification.formula_version, "amplification/v1");
  assert.equal(m.amplification.value, (600 + 400) / 600);
  assert.equal(validateContextMeasurementRecordShape(record), true);
});

/**
 * Verifica que el registro persistido conserva su forma completa: las 10
 * métricas del esquema presentes y los envelopes unavailable sin valor.
 * @param {object} record registro CX0 normalizado
 * @returns {boolean}
 */
function validateContextMeasurementRecordShape(record) {
  const names = ["input_tokens", "cached_input_tokens", "uncached_input_tokens", "output_tokens", "artifact_reads", "artifact_writes", "tool_output_tokens", "unique_context", "duplicated_context", "amplification"];
  return names.every((name) => record.metrics[name] !== undefined)
    && names.every((name) => record.metrics[name].status !== "unavailable" || record.metrics[name].value === undefined);
}

test("[REQ-context-measurement-007] CM-007: el par Anthropic se normaliza al triple canónico end-to-end (caché = suma)", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const transcriptPath = await writeClaudeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 250, cache_creation_input_tokens: 150 } } },
  ]);

  const outcome = await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-apply", transcript_path: transcriptPath },
    workspace,
    env: {},
  });

  assert.equal(outcome.status, "recorded");
  const [record] = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(record.metrics.cached_input_tokens.status, "available");
  assert.equal(record.metrics.cached_input_tokens.value, 400, "cache_read + cache_creation");
  assert.equal(record.metrics.uncached_input_tokens.status, "available");
  assert.equal(record.metrics.uncached_input_tokens.value, 600, "input - cached, sin resultar negativa");
});

test("[REQ-context-measurement-007] CM-007: cobertura parcial degrada solo las métricas afectadas, sin ceros evidenciales", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const transcriptPath = await writeClaudeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", usage: { input_tokens: 800, output_tokens: 120 } } },
  ]);

  const outcome = await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-spec", transcript_path: transcriptPath },
    workspace,
    env: {},
  });

  assert.equal(outcome.status, "recorded");
  const [record] = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(record.metrics.input_tokens.status, "available");
  assert.equal(record.metrics.input_tokens.source, "host-observed");
  assert.equal(record.metrics.output_tokens.status, "available");
  assert.equal(record.metrics.output_tokens.source, "host-observed");
  for (const name of ["cached_input_tokens", "uncached_input_tokens", "unique_context", "duplicated_context", "amplification"]) {
    assert.equal(record.metrics[name].status, "unavailable", `${name} unavailable`);
    assert.equal(record.metrics[name].value, undefined, `${name} sin cero evidencial`);
  }
  assert.equal(record.metrics.cached_input_tokens.reason_code, "host-field-unavailable");
  assert.equal(record.metrics.uncached_input_tokens.reason_code, "host-field-unavailable");
  assert.equal(record.metrics.unique_context.reason_code, "host-field-unavailable");
  assert.equal(record.metrics.duplicated_context.reason_code, "host-field-unavailable");
  assert.equal(validateContextMeasurementRecordShape(record), true, "el registro persiste su forma completa");
});

test("[REQ-context-measurement-008] CM-008: la precedencia de host va de lo explícito a lo inferido (tiers 1-6)", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  const hostFor = async (input, env) => {
    const outcome = await persistContextMeasurement({ input, workspace, env });
    assert.equal(outcome.status, "recorded");
    const records = await readContextMeasurements(workspace, "strict-result-envelope");
    return records[records.length - 1].dimensions.host;
  };

  // Tier 1: host explícito válido conserva precedencia sobre cualquier señal.
  assert.equal(await hostFor({ cwd: workspace, agent_type: "sdd-design", host: "opencode" }, { OSPEC_TARGET: "claude", CLAUDE_PLUGIN_ROOT: "/x" }), "opencode");
  // Tier 2: OSPEC_TARGET=codex precede a la señal Claude.
  assert.equal(await hostFor({ cwd: workspace, agent_type: "sdd-design" }, { OSPEC_TARGET: "codex", CLAUDE_PLUGIN_ROOT: "/x" }), "codex");
  // Tier 3: OSPEC_TARGET=claude.
  assert.equal(await hostFor({ cwd: workspace, agent_type: "sdd-design" }, { OSPEC_TARGET: "claude" }), "claude");
  // Tier 4: CLAUDE_PLUGIN_ROOT no vacío.
  assert.equal(await hostFor({ cwd: workspace, agent_type: "sdd-design" }, { CLAUDE_PLUGIN_ROOT: "/x" }), "claude");
  // Exclusión: OSPEC_PLUGIN_ROOT NO es señal (el launcher lo inyecta en todos los hosts).
  assert.equal(await hostFor({ cwd: workspace, agent_type: "sdd-design" }, { OSPEC_PLUGIN_ROOT: "/x" }), "unknown-host");
  // Tier 6: sin señal → unknown-host.
  assert.equal(await hostFor({ cwd: workspace, agent_type: "sdd-design" }, {}), "unknown-host");
});

test("[REQ-context-measurement-008] CM-008: la firma de transcripción resuelve host claude y su ausencia conserva unknown-host", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  const withSignature = await writeClaudeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", content: "sin uso pero con firma" } },
  ]);
  const outcome = await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-design", transcript_path: withSignature },
    workspace,
    env: {},
  });
  assert.equal(outcome.status, "recorded");
  const records = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(records[0].dimensions.host, "claude");

  const genericPath = path.join(workspace, "generic.jsonl");
  await fs.writeFile(genericPath, `${JSON.stringify({ role: "user", content: "sin firma Claude" })}\n`, "utf8");
  await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-design", transcript_path: genericPath },
    workspace,
    env: {},
  });
  const afterGeneric = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(afterGeneric[1].dimensions.host, "unknown-host");
  const metricsBefore = JSON.stringify(afterGeneric[0].metrics);
  const metricsAfter = JSON.stringify(afterGeneric[1].metrics);
  assert.ok(metricsBefore.length > 0 && metricsAfter.length > 0, "las métricas persisten sin alteración por el valor de host");
});

test("[REQ-hooks-018] H-018: transcripción corrupta o ausente degrada CX0 sin alterar el comportamiento del hook", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const corruptPath = path.join(workspace, "corrupt.jsonl");
  await fs.writeFile(corruptPath, "{linea-rota\n\t{json-malo}\n\n}}}", "utf8");

  const result = await runSubagentStop({
    input: { cwd: workspace, agent_type: "sdd-apply", transcript_path: corruptPath },
  });

  // stdout/retorno intactos: la degradación no cambia la continuación.
  assert.deepEqual(result, { status: "skipped", reason: "resolution-unavailable" });
  // Lane O1 (phase-cost) intacta.
  const o1 = await readPhaseCosts(workspace, "strict-result-envelope");
  assert.equal(o1.length, 1);
  // Lane CX0 persistida con degradación estable.
  const [record] = await readContextMeasurements(workspace, "strict-result-envelope");
  for (const name of ["input_tokens", "cached_input_tokens", "uncached_input_tokens", "output_tokens", "unique_context", "duplicated_context"]) {
    assert.equal(record.metrics[name].status, "unavailable", `${name} unavailable`);
    assert.equal(record.metrics[name].reason_code, "host-field-unavailable", `${name} razón estable`);
  }
  assert.equal(validateContextMeasurementRecordShape(record), true);

  // Variante: transcript_path inexistente → misma degradación fail-safe.
  const missing = await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-apply", transcript_path: path.join(workspace, "inexistente.jsonl") },
    workspace,
    env: {},
  });
  assert.equal(missing.status, "recorded");
  const records = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(records[1].metrics.input_tokens.reason_code, "host-field-unavailable");
});

test("SubagentStop emits CX0 after O1 without changing continuation behavior", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const result = await runSubagentStop({ input: {
    cwd: workspace,
    agent_type: "sdd-design",
    host: "codex",
    profile: "default",
    telemetry: { estimated_prompt_tokens: 12, estimated_output_tokens: 3 },
  } });
  assert.deepEqual(result, { status: "skipped", reason: "resolution-unavailable" });
  const o1 = await readPhaseCosts(workspace, "strict-result-envelope");
  const cx0 = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(o1.length, 1);
  assert.equal(cx0.length, 1);
  assert.equal(cx0[0].dimensions.phase, "design");
  assert.equal(cx0[0].metrics.input_tokens.status, "unavailable", "O1 estimates are not promoted to observed CX0 evidence");
});

test("CX0 degradation and write failures are isolated from legacy hook work", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const degraded = await persistContextMeasurement({ input: { cwd: workspace, agent_type: "sdd-apply", host: "bad host!" }, workspace });
  assert.equal(degraded.status, "recorded");
  const [record] = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(record.dimensions.host, "unknown-host");
  assert.equal(record.metrics.input_tokens.status, "unavailable");
  const failed = await persistContextMeasurement({
    input: { cwd: workspace, agent_type: "sdd-apply" }, workspace,
    append: async () => { throw new Error("disk full"); },
  });
  assert.deepEqual(failed, { status: "skipped", reason: "fail-safe-error", phase: "apply" });
  await persistPhaseCost({ input: { cwd: workspace, agent_type: "sdd-apply", estimated_prompt_tokens: 1 }, workspace });
  assert.equal((await readPhaseCosts(workspace, "strict-result-envelope")).length, 1);
});

test("persistContextMeasurement emits CX0 measurement for host-prefixed dispatches (plugin-host:sdd-spec, host:sdd-apply) [REQ-hooks-017, REQ-agent-identity-002]", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  // Dispatch prefijado con plugin-host:sdd-spec
  const specOutcome = await persistContextMeasurement({
    input: {
      cwd: workspace,
      agent_type: "plugin-host:sdd-spec",
      profile: "default",
    },
    workspace,
  });

  assert.equal(specOutcome.status, "recorded");
  assert.equal(specOutcome.phase, "spec");

  // Dispatch prefijado con host:sdd-apply (triangulación de agente prefijado)
  const applyOutcome = await persistContextMeasurement({
    input: {
      cwd: workspace,
      agent_type: "host:sdd-apply",
      profile: "default",
    },
    workspace,
  });

  assert.equal(applyOutcome.status, "recorded");
  assert.equal(applyOutcome.phase, "apply");

  // Verificar persistencia en .ospec/session/{change}/context-measurements.jsonl
  const records = await readContextMeasurements(workspace, "strict-result-envelope");
  assert.equal(records.length, 2);
  assert.equal(records[0].dimensions.phase, "spec");
  assert.equal(records[1].dimensions.phase, "apply");
});

test("persistContextMeasurement skips fail-safely for foreign or unresolvable agent (host:unknown-agent) [REQ-hooks-017, REQ-agent-identity-002]", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  const outcome = await persistContextMeasurement({
    input: {
      cwd: workspace,
      agent_type: "host:unknown-agent",
      profile: "default",
    },
    workspace,
  });

  assert.deepEqual(outcome, {
    status: "skipped",
    reason: "unsupported-agent",
  });

  // Comprobar que no se emitió ningún registro ni se creó archivo de mediciones
  await assert.rejects(
    readContextMeasurements(workspace, "strict-result-envelope"),
    (err) => err.code === "ENOENT",
  );
});

test("persistPhaseCost writes a record for an active change (phase, agent, est_tokens, status, ts)", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      status: "success",
      result: "A prose result with no envelope fence.",
    },
  });

  const records = await readPhaseCosts(workspace, "strict-result-envelope");

  assert.equal(records.length, 1);
  assert.equal(records[0].phase, "design");
  assert.equal(records[0].agent, "sdd-design");
  assert.equal(records[0].status, "success");
  assert.equal(typeof records[0].estimated_output_tokens, "number");
  assert.ok(records[0].estimated_output_tokens > 0);
  assert.equal(typeof records[0].ts, "string");
});

test("persistPhaseCost uses the current models.yaml tiers for proposal and archive telemetry", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const models = await readRootModels();
  for (const agent_type of ["sdd-propose", "sdd-archive"]) {
    await runSubagentStop({
      input: { cwd: workspace, agent_type, status: "success", result: "tier telemetry" },
    });
  }
  const records = await readPhaseCosts(workspace, "strict-result-envelope");
  const tiers = Object.fromEntries(records.map(record => [record.agent, record.model_tier]));
  assert.equal(tiers["sdd-propose"], models.agents["sdd-propose"]);
  assert.equal(tiers["sdd-archive"], models.agents["sdd-archive"]);
});

test("persistPhaseCost prefers the valid envelope's status over top-level input.status (triangulation)", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-apply",
      status: "top-level-status-must-lose",
      result: buildFenceText({ ...VALID_ENVELOPE, status: "partial" }),
    },
  });

  const records = await readPhaseCosts(workspace, "strict-result-envelope");

  assert.equal(records.length, 1);
  assert.equal(records[0].phase, "apply");
  assert.equal(records[0].status, "partial");
});

test("persistPhaseCost skips silently — no .ospec/session/ created — when no active change resolves", async (t) => {
  const workspace = await createWorkspace(t);

  const outcome = await persistPhaseCost({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: "sensitive transcript content must not appear in diagnostics",
    },
    workspace,
  });

  assert.deepEqual(outcome, {
    status: "skipped",
    reason: "no-active-change",
    phase: "design",
    field_presence: {
      prompt: false,
      artifact: false,
      tool_output: false,
      output: true,
      duration_ms: false,
    },
  });
  assert.doesNotMatch(JSON.stringify(outcome), /sensitive transcript content/);
  await assert.rejects(
    fs.stat(path.join(workspace, ".ospec", "session")),
    (error) => error.code === "ENOENT",
  );
});

test("persistPhaseCost ignores a non-sdd-* agent", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "Plan",
      result: "Some result text.",
    },
  });

  await assert.rejects(
    fs.stat(
      path.join(
        workspace,
        ".ospec",
        "session",
        "strict-result-envelope",
        PHASE_COST_FILE_NAME,
      ),
    ),
    (error) => error.code === "ENOENT",
  );
});

test("persistPhaseCost records only exact review lifecycle agents with UTF-8 fallbacks and successful-phase relaunches", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  for (const agent_type of ["review-change", "review-trust", "review-runtime", "review-evolution", "review-efficiency", "review-correction"]) {
    await runSubagentStop({ input: {
      cwd: workspace, agent_type, status: "success",
      telemetry: { prompt: "café", artifact: "文", tool_output: "abc", output: "z" },
    } });
  }
  await runSubagentStop({ input: { cwd: workspace, agent_type: "review-invented", status: "success", result: "must be ignored" } });
  await runSubagentStop({ input: { cwd: workspace, agent_type: "review-correction", status: "success", telemetry: { prompt: "café" } } });
  const records = await readPhaseCosts(workspace, "strict-result-envelope");
  assert.equal(records.length, 7);
  assert.deepEqual(records.slice(0, 6).map((record) => record.phase), ["review-change", "review-trust", "review-runtime", "review-evolution", "review-efficiency", "review-correction"]);
  assert.deepEqual(records.slice(0, 6).map((record) => [record.estimated_prompt_tokens, record.estimated_artifact_tokens, record.estimated_tool_output_tokens, record.estimated_output_tokens, record.duration_ms]), Array(6).fill([2, 1, 1, 1, 0]));
  assert.equal(records.at(-1).phase, "review-correction");
  assert.equal(records.at(-1).relaunch, true, "only a prior successful row for the same review phase relaunches");
  assert.equal(records.at(-1).estimated_artifact_tokens, 0);
  assert.equal(records.at(-1).model_tier, "premium", "configured review agent tier is retained while absent numeric fields fall back to zero");
});

test("persistPhaseCost canonicalizes a host-prefixed sdd dispatch to the same row as the bare name (regresión prefijo)", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  await runSubagentStop({
    input: { cwd: workspace, agent_type: "sdd-spec", status: "success", result: "bare name dispatch" },
  });
  await runSubagentStop({
    input: { cwd: workspace, agent_type: "plugin-host:sdd-spec", status: "success", result: "prefixed dispatch" },
  });

  const records = await readPhaseCosts(workspace, "strict-result-envelope");
  assert.equal(records.length, 2);
  const [bare, prefixed] = records;
  assert.equal(bare.phase, "spec");
  assert.equal(bare.agent, "sdd-spec");
  assert.deepEqual(
    { phase: prefixed.phase, agent: prefixed.agent, status: prefixed.status },
    { phase: bare.phase, agent: bare.agent, status: bare.status },
    "la fila del nombre prefijado debe ser idéntica a la del nombre sin prefijo",
  );
});

test("persistPhaseCost canonicalizes a host-prefixed review dispatch to the review phase row", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  await runSubagentStop({
    input: { cwd: workspace, agent_type: "host:review-runtime", status: "success", result: "prefixed review dispatch" },
  });

  const records = await readPhaseCosts(workspace, "strict-result-envelope");
  assert.equal(records.length, 1);
  assert.equal(records[0].phase, "review-runtime");
  assert.equal(records[0].agent, "review-runtime");
});

test("persistPhaseCost skips foreign review agents fail-safe and keeps the hook outcome intact", async (t) => {
  const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);

  const outcome = await persistPhaseCost({
    input: { cwd: workspace, agent_type: "review-invented", result: "foreign dispatch" },
    workspace,
  });
  assert.equal(outcome.status, "skipped");
  assert.equal(outcome.reason, "unsupported-agent");
  assert.equal(outcome.phase, null);

  const outcomeReliability = await persistPhaseCost({
    input: { cwd: workspace, agent_type: "review-reliability", result: "legacy 4R name" },
    workspace,
  });
  assert.equal(outcomeReliability.status, "skipped");
  assert.equal(outcomeReliability.reason, "unsupported-agent");

  const fullRun = await runSubagentStop({
    input: { cwd: workspace, agent_type: "review-invented", result: "foreign dispatch" },
  });
  assert.deepEqual(fullRun, { status: "skipped", reason: "resolution-unavailable" });

  await assert.rejects(
    fs.stat(
      path.join(workspace, ".ospec", "session", "strict-result-envelope", PHASE_COST_FILE_NAME),
    ),
    (error) => error.code === "ENOENT",
  );
});

test("persistPhaseCost swallows estimation errors without affecting stdout/return value (fail-safe)", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const circular = {};
  circular.self = circular;

  const result = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: circular,
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    reason: "resolution-unavailable",
  });
  await assert.rejects(
    fs.stat(
      path.join(
        workspace,
        ".ospec",
        "session",
        "strict-result-envelope",
        PHASE_COST_FILE_NAME,
      ),
    ),
    (error) => error.code === "ENOENT",
  );
});

test("estimateResultTokens computes round(utf8ByteLength/4) for a string payload", () => {
  assert.equal(estimateResultTokens("abcd"), 1);
  assert.equal(estimateResultTokens("abcdefgh"), 2);
});

test("estimateResultTokens JSON-serializes a non-string payload (triangulation)", () => {
  const objectTokens = estimateResultTokens({ a: 1 });
  assert.equal(typeof objectTokens, "number");
  assert.ok(objectTokens > 0);
});

test("resolveDispatchStatus resolves from a valid envelope's status field", async () => {
  const status = await resolveDispatchStatus({
    result: buildFenceText(VALID_ENVELOPE),
  });
  assert.equal(status, VALID_ENVELOPE.status);
});

test("resolveDispatchStatus rejects a successful sdd-spec envelope without ambiguity signals", async () => {
  const status = await resolveDispatchStatus({
    agent_type: "sdd-spec",
    status: "blocked",
    result: buildFenceText(VALID_ENVELOPE),
  });

  assert.equal(status, "blocked");
});

test("resolveDispatchStatus fails closed for invalid spaced sdd-spec even when input says success", async () => {
  assert.equal(
    await resolveDispatchStatus({
      agent_type: "sdd-spec ",
      status: "success",
      result: buildFenceText(VALID_ENVELOPE),
    }),
    "blocked",
  );
  assert.equal(
    await resolveDispatchStatus({
      agent_type: "sdd-spec ",
      status: "blocked",
      result: buildFenceText(VALID_SPEC_ENVELOPE),
    }),
    "success",
  );
});

test("resolveDispatchStatus uses agent_name when agent_type is whitespace-only", async () => {
  assert.equal(
    await resolveDispatchStatus({
      agent_type: "   ",
      agent_name: "sdd-spec",
      status: "success",
      result: buildFenceText(VALID_ENVELOPE),
    }),
    "blocked",
  );
  assert.equal(
    await resolveDispatchStatus({
      agent_type: " sdd-design ",
      agent_name: "sdd-spec",
      status: "blocked",
      result: buildFenceText(VALID_ENVELOPE),
    }),
    "success",
  );
});

test("resolveDispatchStatus preserves generic non-spec fallback", async () => {
  assert.equal(
    await resolveDispatchStatus({
      agent_type: "sdd-design ",
      status: "blocked",
      result: buildFenceText(VALID_ENVELOPE),
    }),
    "success",
  );
});

test("resolveDispatchStatus falls back to top-level input.status, then 'unknown' (triangulation)", async () => {
  assert.equal(
    await resolveDispatchStatus({ status: "blocked", result: "no fence here" }),
    "blocked",
  );
  assert.equal(await resolveDispatchStatus({ result: "no fence, no status" }), "unknown");
});

test("resolveDispatchStatus fails closed to 'blocked' for prefixed plugin-host:sdd-spec with invalid envelope and succeeds with valid envelope [REQ-hooks-015, REQ-agent-identity-002]", async () => {
  // Dispatches prefijados con envelope inválido (sin ambiguity signals) fallan cerrado a "blocked"
  const blockedStatus = await resolveDispatchStatus({
    agent_type: "plugin-host:sdd-spec",
    status: "success",
    result: buildFenceText(VALID_ENVELOPE),
  });
  assert.equal(blockedStatus, "blocked");

  // Dispatches prefijados con envelope válido (con ambiguity signals) resuelven a "success"
  const successStatus = await resolveDispatchStatus({
    agent_type: "plugin-host:sdd-spec",
    status: "blocked",
    result: buildFenceText(VALID_SPEC_ENVELOPE),
  });
  assert.equal(successStatus, "success");

  // Regresión con nombres sin prefijo
  const bareBlockedStatus = await resolveDispatchStatus({
    agent_type: "sdd-spec",
    status: "success",
    result: buildFenceText(VALID_ENVELOPE),
  });
  assert.equal(bareBlockedStatus, "blocked");

  const bareSuccessStatus = await resolveDispatchStatus({
    agent_type: "sdd-spec",
    status: "blocked",
    result: buildFenceText(VALID_SPEC_ENVELOPE),
  });
  assert.equal(bareSuccessStatus, "success");
});

// Task 1.1 RED: resolveModelTier tests
test("resolveModelTier resolves correct tiers and handles fallbacks/failures", async () => {
  const { resolveModelTier } = require("./lib/model-tier.js");
  const testYamlDir = path.resolve(__dirname, "../../"); // Has models.yaml in workspace root
  const models = await readRootModels();

  for (const agent of ["sdd-design", "sdd-propose", "sdd-apply", "handbook"]) {
    assert.equal(resolveModelTier(agent, testYamlDir), models.agents[agent]);
  }
  assert.equal(resolveModelTier("sdd-nonexistent", testYamlDir), models.agents._default);
  assert.equal(resolveModelTier("sdd-design", "/invalid-path"), "unknown"); // Missing file -> unknown
});

// Task 1.1 RED: normalizeDispatchCostContext tests
test("normalizeDispatchCostContext handles alias precedence, integers, UTF-8 segments, status and duration", () => {
  const { normalizeDispatchCostContext } = require("./subagent-stop.js");
  
  // 1. Alias precedence for integer values
  const input1 = {
    telemetry: {
      estimated_prompt_tokens: 10,
      estimated_artifact_tokens: 20,
      estimated_tool_output_tokens: 30,
      estimated_output_tokens: 40,
      duration_ms: 1000
    },
    estimated_prompt_tokens: 100, // should be ignored as telemetry.estimated_prompt_tokens has priority
    usage: {
      prompt_tokens: 1000 // should be ignored
    }
  };
  const ctx1 = normalizeDispatchCostContext(input1);
  assert.equal(ctx1.prompt, 10);
  assert.equal(ctx1.artifact, 20);
  assert.equal(ctx1.tool_output, 30);
  assert.equal(ctx1.output, 40);
  assert.equal(ctx1.duration_ms, 1000);

  // 2. Fallbacks for integers and alias precedence
  const input2 = {
    estimated_prompt_tokens: 100,
    usage: {
      prompt_tokens: 1000
    },
    usage: {
      artifact_tokens: 200,
      tool_output_tokens: 300,
      output_tokens: 400
    },
    duration_ms: 2000
  };
  const ctx2 = normalizeDispatchCostContext(input2);
  assert.equal(ctx2.prompt, 100);
  assert.equal(ctx2.artifact, 200);
  assert.equal(ctx2.tool_output, 300);
  assert.equal(ctx2.output, 400);
  assert.equal(ctx2.duration_ms, 2000);

  // 3. UTF-8 segment heuristics when integers are missing/invalid
  const input3 = {
    telemetry: {
      prompt: "café", // 5 UTF-8 bytes -> ceil(5/4) = 2
      artifact: "abcd", // 4 bytes -> ceil(4/4) = 1
      tool_output: "", // 0 bytes -> 0
      output: "a" // 1 byte -> 1
    },
    telemetry_estimated_prompt_tokens: -5, // invalid integer
  };
  const ctx3 = normalizeDispatchCostContext(input3);
  assert.equal(ctx3.prompt, 2);
  assert.equal(ctx3.artifact, 1);
  assert.equal(ctx3.tool_output, 0);
  assert.equal(ctx3.output, 1);

  // 4. Existing RESULT_FIELDS fallback for output segment
  const input4 = {
    response: "hello", // RESULT_FIELDS has "response" before "message", etc. 5 bytes -> 2
    message: "longer message"
  };
  const ctx4 = normalizeDispatchCostContext(input4);
  assert.equal(ctx4.output, 2);

  // 5. Invalid segments produce 0
  const input5 = {
    prompt: 12345, // not a string
    telemetry: {
      artifact: { some: "object" } // not a string
    }
  };
  const ctx5 = normalizeDispatchCostContext(input5);
  assert.equal(ctx5.prompt, 0);
  assert.equal(ctx5.artifact, 0);
});

test("normalizeDispatchCostContext maps the observed Codex token_count event with strict numeric fields", () => {
  const { normalizeDispatchCostContext } = require("./subagent-stop.js");
  const input = {
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        last_token_usage: {
          input_tokens: 120,
          cached_input_tokens: 48,
          output_tokens: 30,
          reasoning_output_tokens: 7,
          total_tokens: 150,
        },
      },
    },
  };

  assert.deepEqual(normalizeDispatchCostContext(input), {
    prompt: 120,
    artifact: 0,
    tool_output: 0,
    output: 30,
    duration_ms: 0,
  });
});

test("parseCodexTokenCountTranscript rejects non-integer Codex usage and falls back to total usage", () => {
  const { parseCodexTokenCountTranscript } = require("./subagent-stop.js");
  const totalUsage = {
    type: "token_count",
    info: {
      total_token_usage: {
        input_tokens: 90,
        output_tokens: 11,
        total_tokens: 101,
      },
    },
  };
  const invalid = {
    type: "event_msg",
    payload: {
      type: "token_count",
      info: { last_token_usage: { input_tokens: 1.5, output_tokens: 2 } },
    },
  };

  const usage = parseCodexTokenCountTranscript(`${JSON.stringify(totalUsage)}\n`);
  assert.equal(usage.input_tokens, 90);
  assert.equal(usage.output_tokens, 11);
  assert.equal(parseCodexTokenCountTranscript(`${JSON.stringify(invalid)}\n`), undefined);
});

test("persistPhaseCost reads token_count from the Codex transcript without persisting transcript content", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const transcriptPath = path.join(workspace, "codex-events.jsonl");
  await fs.writeFile(
    transcriptPath,
    [
      JSON.stringify({ type: "thread.started", thread_id: "session-token-count" }),
      JSON.stringify({
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 100,
              cached_input_tokens: 40,
              output_tokens: 20,
              reasoning_output_tokens: 4,
              total_tokens: 120,
            },
            last_token_usage: {
              input_tokens: 12,
              cached_input_tokens: 5,
              output_tokens: 3,
              reasoning_output_tokens: 1,
              total_tokens: 15,
            },
          },
        },
      }),
      "",
    ].join("\n"),
    "utf8",
  );

  await runSubagentStop({
    input: {
      cwd: workspace,
      session_id: "session-token-count",
      agent_type: "sdd-design",
      agent_transcript_path: transcriptPath,
      status: "success",
    },
  });

  const [record] = await readPhaseCosts(workspace, "strict-result-envelope");
  assert.equal(record.estimated_prompt_tokens, 12);
  assert.equal(record.estimated_output_tokens, 3);
  assert.equal(record.estimated_artifact_tokens, 0);
  assert.equal(record.estimated_tool_output_tokens, 0);
  assert.equal(record.cost_observability.reason, "codex-token-count-observed");
  assert.equal(record.cost_observability.field_presence.prompt, true);
  assert.equal(record.cost_observability.field_presence.output, true);
  assert.equal(record.cost_observability.field_presence.artifact, false);
  assert.equal(record.cost_observability.field_presence.tool_output, false);
  assert.equal(record.cost_observability.field_presence.duration_ms, false);
  assert.equal(record.cost_observability.token_count_presence.cached_input_tokens, true);
  assert.equal(record.cost_observability.token_count_presence.reasoning_output_tokens, true);
  assert.doesNotMatch(JSON.stringify(record), /thread\.started|event_msg|last_token_usage|total_token_usage/);
});

test("repeated same-event handling appends and preserves prior phase rows", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );
  const input = {
    cwd: workspace,
    agent_type: "sdd-design",
    estimated_prompt_tokens: 8,
    estimated_output_tokens: 2,
    status: "success",
  };

  await runSubagentStop({ input });
  await runSubagentStop({ input });
  await runSubagentStop({
    input: {
      ...input,
      agent_type: "sdd-apply",
      estimated_prompt_tokens: 13,
      estimated_output_tokens: 4,
    },
  });

  const records = await readPhaseCosts(workspace, "strict-result-envelope");
  assert.equal(records.length, 3);
  assert.deepEqual(records.map((record) => record.phase), ["design", "design", "apply"]);
  assert.equal(records[0].estimated_prompt_tokens, 8);
  assert.equal(records[1].estimated_prompt_tokens, 8);
  assert.equal(records[1].relaunch, true);
  assert.equal(records[2].estimated_prompt_tokens, 13);
  assert.equal(records[2].relaunch, false);
  assert.equal(records[2].row_index, 2);
});

test("resolveHostBinding uses host aliases and hashes exact transcript bytes at emission time", async (t) => {
  const workspace = await createWorkspace(t);
  const transcriptPath = path.join(workspace, "agent-transcript.jsonl");
  await fs.writeFile(transcriptPath, "exact transcript bytes\n", "utf8");
  const bySession = await resolveHostBinding({ session_id: "session-a", agent_transcript_path: transcriptPath });
  const byThread = await resolveHostBinding({ thread_id: "session-b", transcript_path: transcriptPath, event_id: "event-7" });
  assert.equal(bySession.session_id, "session-a");
  assert.match(bySession.transcript_sha256, /^[a-f0-9]{64}$/);
  assert.equal(bySession.transcript_source, "agent-transcript");
  assert.equal(byThread.session_id, "session-b");
  assert.equal(byThread.event_id, "event-7");
});

test("resolveHostBinding reports unsupported host payload without inventing identifiers", async () => {
  assert.deepEqual(await resolveHostBinding({}), { status: "unsupported-host-binding" });
  assert.deepEqual(await resolveHostBinding({ session_id: "session-only" }), { status: "unsupported-host-binding", session_id: "session-only" });
});

test("resolveHostBinding binds O1 to the complete codex-events prefix available at emission", async (t) => {
  const workspace = await createWorkspace(t);
  const captureDir = path.join(workspace, ".eval-capture");
  const transcriptPath = path.join(captureDir, "codex-events.jsonl");
  await fs.mkdir(captureDir, { recursive: true });
  const complete = [
    JSON.stringify({ type: "thread.started", thread_id: "root-session" }),
    JSON.stringify({ type: "item.completed", item: { id: "phase-1" } }),
  ].join("\n") + "\n";
  await fs.writeFile(transcriptPath, `${complete}{"type":"partial`, "utf8");

  const binding = await resolveHostBinding(
    { cwd: workspace, session_id: "root-session" },
    workspace,
    { OSPEC_CODEX_EVENTS_PATH: transcriptPath, OSPEC_BENCHMARK_RUN_ID: "run-live" },
    { phase: "apply", agent: "sdd-apply", estimated_prompt_tokens: 1, estimated_artifact_tokens: 2, estimated_tool_output_tokens: 3, estimated_output_tokens: 4, duration_ms: 5, model_tier: "standard", status: "success", ts: "2026-07-13T00:00:00.000Z" },
  );

  assert.equal(binding.session_id, "root-session");
  assert.equal(binding.transcript_source, "codex-events");
  assert.equal(binding.binding_scope, "prefix");
  assert.equal(binding.transcript_prefix_bytes, Buffer.byteLength(complete));
  assert.equal(binding.status, "supported-observable-binding");
  assert.equal(binding.authentication, "none");
  assert.equal(Object.keys(binding).some((key) => key.startsWith("receipt_")), false);
});

test("resolveHostBinding rejects ambiguous root event streams", async (t) => {
  const workspace = await createWorkspace(t);
  const captureDir = path.join(workspace, ".eval-capture");
  const transcriptPath = path.join(captureDir, "codex-events.jsonl");
  await fs.mkdir(captureDir, { recursive: true });
  await fs.writeFile(transcriptPath, [
    JSON.stringify({ type: "thread.started", thread_id: "one" }),
    JSON.stringify({ type: "thread.started", thread_id: "two" }),
  ].join("\n") + "\n");
  const binding = await resolveHostBinding({ cwd: workspace }, workspace, { OSPEC_CODEX_EVENTS_PATH: transcriptPath, OSPEC_BENCHMARK_RUN_ID: "run-live" }, { phase: "apply" });
  assert.deepEqual(binding, { status: "unsupported-host-binding" });
});

test("resolveHostBinding rejects an injected root path or mismatched host session", async (t) => {
  const workspace = await createWorkspace(t);
  const outside = path.join(workspace, "outside.jsonl");
  const captureDir = path.join(workspace, ".eval-capture");
  const transcriptPath = path.join(captureDir, "codex-events.jsonl");
  const rootEvent = `${JSON.stringify({ type: "thread.started", thread_id: "root-session" })}\n`;
  await fs.mkdir(captureDir, { recursive: true });
  await fs.writeFile(outside, rootEvent);
  await fs.writeFile(transcriptPath, rootEvent);

  assert.deepEqual(
    await resolveHostBinding({ cwd: workspace, session_id: "root-session" }, workspace, { OSPEC_CODEX_EVENTS_PATH: outside }),
    { status: "unsupported-host-binding", session_id: "root-session" },
  );
  assert.deepEqual(
    await resolveHostBinding({ cwd: workspace, session_id: "other-session" }, workspace, { OSPEC_CODEX_EVENTS_PATH: transcriptPath }),
    { status: "unsupported-host-binding", session_id: "other-session" },
  );
});

test("persistPhaseCost writes a complete normalized O1 record with correct fields", async (t) => {
  const { workspace } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  const modelsContent = `
agents:
  sdd-design: premium
  sdd-apply: default
  _default: default
tiers:
  premium:
    claude: opus
  default:
    claude: sonnet
`;
  await fs.writeFile(path.join(workspace, "models.yaml"), modelsContent);

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      status: "success",
      estimated_prompt_tokens: 12,
      telemetry: {
        estimated_artifact_tokens: 34,
        estimated_tool_output_tokens: 56,
        output: "hello world"
      },
      duration_ms: 500,
    },
  });

  const costFile = path.join(
    workspace,
    ".ospec",
    "session",
    "strict-result-envelope",
    PHASE_COST_FILE_NAME,
  );
  const data = await fs.readFile(costFile, "utf8");
  const record = JSON.parse(data.trim());

  assert.equal(record.phase, "design");
  assert.equal(record.agent, "sdd-design");
  assert.equal(record.estimated_prompt_tokens, 12);
  assert.equal(record.estimated_artifact_tokens, 34);
  assert.equal(record.estimated_tool_output_tokens, 56);
  assert.equal(record.estimated_output_tokens, 3);
  assert.equal(record.duration_ms, 500);
  assert.equal(record.model_tier, "premium");
  assert.equal(record.status, "success");
  assert.equal(record.relaunch, false);
  assert.deepEqual(record.cost_observability, {
    reason: "cost-fields-observed",
    field_presence: {
      prompt: true,
      artifact: true,
      tool_output: true,
      output: true,
      duration_ms: true,
    },
    host_binding_status: "unsupported-host-binding",
  });
  assert.doesNotMatch(data, /hello world/);
  assert.equal(typeof record.ts, "string");
  assert.ok(record.ts.endsWith("Z")); // ISO 8601 UTC
});

// --- REQ-hooks-023 & REQ-hooks-015: Mechanical Projection via PhaseCompletionReducer ---

test("SubagentStop: projects valid envelope via PhaseCompletionReducer under file lock [REQ-hooks-023]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  const envelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "Diseñó el flujo mecánico de proyección.",
    artifacts: ["openspec/changes/strict-result-envelope/design.md"],
    next_recommended: "sdd-tasks",
    risks: "None",
    skill_resolution: "injected",
    key_decisions: ["Proyección mecánica runtime-owned"],
  };

  const hookResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(envelope),
    },
  });

  assert.ok(hookResult);

  const updatedState = await fs.readFile(statePath, "utf8");
  assert.match(updatedState, /summary: "Diseñó el flujo mecánico de proyección\."/);
  assert.match(updatedState, /key_decisions:\s*\n\s*- "Proyección mecánica runtime-owned"/);
  assert.match(updatedState, /status: "done"|status: done/);
});

test("SubagentStop: replay of SubagentStop projection is idempotent [REQ-hooks-023]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  const envelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "Primer pase de proyección.",
    artifacts: ["openspec/changes/strict-result-envelope/design.md"],
    next_recommended: "sdd-tasks",
    risks: "None",
    skill_resolution: "injected",
  };

  // Run 1
  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(envelope),
    },
  });
  const stateAfterFirst = await fs.readFile(statePath, "utf8");

  // Run 2 (replay)
  const replayResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(envelope),
    },
  });
  assert.ok(replayResult);

  const stateAfterReplay = await fs.readFile(statePath, "utf8");
  assert.equal(stateAfterReplay, stateAfterFirst, "state file must not mutate on replay");
});

test("SubagentStop: reducer or state write failure remains fail-safe [REQ-hooks-023]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  // Corrupt state file into completely unparseable garbage or invalid permissions
  await fs.writeFile(statePath, "::: invalid yaml :::\n\t\t\t][][", "utf8");

  const hookResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: buildFenceText(VALID_ENVELOPE),
    },
  });

  // Hook must NEVER fail or exit non-zero; corrupted state must also remain
  // byte-for-byte intact instead of being parsed as revision zero and replaced.
  assert.deepEqual(hookResult, {
    status: "skipped",
    reason: "healthy-resolution",
  });
  assert.equal(
    await fs.readFile(statePath, "utf8"),
    "::: invalid yaml :::\n\t\t\t][][",
  );
});

test("persistResultEnvelope logs projection failures and recovered errors without changing state", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  for (const scenario of [
    {
      name: "failed projection result",
      project: async () => ({ ok: false, outcome: "write-failed", error: "injected write failure" }),
      expected: /write-failed: injected write failure/,
    },
    {
      name: "recovered projection error",
      project: async () => { throw new Error("injected projection panic"); },
      expected: /injected projection panic/,
    },
  ]) {
    const logged = [];
    await persistResultEnvelope({
      input: {
        cwd: workspace,
        agent_type: "sdd-design",
        result: buildFenceText(VALID_ENVELOPE),
      },
      workspace,
      project: scenario.project,
      log: (message) => logged.push(message),
    });
    assert.equal(logged.length, 1, scenario.name);
    assert.match(logged[0], scenario.expected, scenario.name);
  }

  assert.equal(await fs.readFile(statePath, "utf8"), STATE_WITH_EMPTY_DESIGN_SUMMARY);
});

test("SubagentStop: prefixed sdd-spec dispatch enforces fail-closed validation [REQ-hooks-015]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_SPEC_SUMMARY,
  );

  // An sdd-spec envelope claiming success but missing ambiguity signals
  const invalidSpecEnvelope = {
    schema_version: 1,
    status: "success",
    executive_summary: "Spec without required ambiguity signals.",
    artifacts: ["spec.md"],
    next_recommended: "sdd-design",
    risks: "None",
    skill_resolution: "injected",
  };

  const hookResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "plugin-host:sdd-spec",
      result: buildFenceText(invalidSpecEnvelope),
    },
  });

  assert.ok(hookResult);

  // Because it failed spec validation, it must NOT have been persisted as a completed spec summary
  const stateContent = await fs.readFile(statePath, "utf8");
  assert.equal(stateContent, STATE_WITH_EMPTY_SPEC_SUMMARY);
});

test("SubagentStop: legacy prose result text without canonical fence is adapted and persisted [REQ-hooks-015]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  const legacyProse = [
    "Work completed.",
    "**Status**: success",
    '**Summary**: Diseñó el flujo adaptado.',
    "**Artifacts**: `openspec/changes/strict-result-envelope/design.md`",
    "**Next**: sdd-tasks",
    "**Risks**: None",
    "**Skill Resolution**: injected",
  ].join("\n");

  await persistResultEnvelope({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: legacyProse,
    },
    workspace,
  });

  const stateContent = await fs.readFile(statePath, "utf8");
  assert.match(stateContent, /summary: "Diseñó el flujo adaptado\."/);
});

test("SubagentStop: legacy transcript without canonical fence is adapted and persisted [REQ-hooks-015]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_DESIGN_SUMMARY,
  );

  const transcriptPath = path.join(workspace, "transcript.jsonl");
  const legacyProse = [
    "Work completed from transcript.",
    "**Status**: success",
    '**Summary**: Diseñó el flujo desde transcripción.',
    "**Artifacts**: inline",
    "**Next**: sdd-tasks",
    "**Risks**: None",
    "**Skill Resolution**: injected",
  ].join("\n");

  await fs.writeFile(
    transcriptPath,
    JSON.stringify({ role: "assistant", content: legacyProse }) + "\n",
    "utf8",
  );

  await persistResultEnvelope({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      transcript_path: transcriptPath,
    },
    workspace,
  });

  const stateContent = await fs.readFile(statePath, "utf8");
  assert.match(stateContent, /summary: "Diseñó el flujo desde transcripción\."/);
});

test("SubagentStop: legacy sdd-spec success without ambiguity signals fails closed in persistResultEnvelope [REQ-hooks-015]", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(
    t,
    STATE_WITH_EMPTY_SPEC_SUMMARY,
  );

  const legacySpecProse = [
    "Spec work completed.",
    "**Status**: success",
    '**Summary**: Spec legacy sin ambiguity signals.',
    "**Artifacts**: inline",
    "**Next**: sdd-design",
    "**Risks**: None",
    "**Skill Resolution**: injected",
  ].join("\n");

  await persistResultEnvelope({
    input: {
      cwd: workspace,
      agent_type: "sdd-spec",
      result: legacySpecProse,
    },
    workspace,
  });

  const stateContent = await fs.readFile(statePath, "utf8");
  assert.equal(stateContent, STATE_WITH_EMPTY_SPEC_SUMMARY);
});

test("SubagentStop: resolveDispatchStatus resolves legacy raw text and transcript [REQ-hooks-015]", async (t) => {
  const workspace = await createWorkspace(t);
  const legacyProse = [
    "**Status**: success",
    "**Summary**: Resuelto legacy.",
  ].join("\n");

  const statusFromRaw = await resolveDispatchStatus({
    agent_type: "sdd-design",
    result: legacyProse,
  });
  assert.equal(statusFromRaw, "success");

  const transcriptPath = path.join(workspace, "transcript.jsonl");
  await fs.writeFile(
    transcriptPath,
    JSON.stringify({ role: "assistant", content: legacyProse }) + "\n",
    "utf8",
  );
  const statusFromTranscript = await resolveDispatchStatus({
    agent_type: "sdd-design",
    transcript_path: transcriptPath,
  });
  assert.equal(statusFromTranscript, "success");
});

test("SubagentStop: resolveDispatchStatus rejects legacy sdd-spec success without ambiguity signals [REQ-hooks-015]", async () => {
  const legacySpecProse = [
    "**Status**: success",
    "**Summary**: Spec legacy sin ambiguity signals.",
  ].join("\n");

  const status = await resolveDispatchStatus({
    agent_type: "sdd-spec",
    status: "success",
    result: legacySpecProse,
  });
  assert.equal(status, "blocked");
});

test("SubagentStop integration: full boundary execution of legacy sdd-design and sdd-verify projects state.yaml [REQ-hooks-015, REQ-lifecycle-kernel-028]", async (t) => {
  const initialState = [
    "schema_version: 1",
    "change: strict-result-envelope",
    "status: applying",
    "revision: 1",
    "blocking_questions: []",
    "phases:",
    "  design:",
    "    status: pending",
    '    artifact: "openspec/changes/strict-result-envelope/design.md"',
    '    summary: ""',
    "  verify:",
    "    status: pending",
    '    artifact: "openspec/changes/strict-result-envelope/verify-report.md"',
    '    summary: ""',
    "",
  ].join("\n");

  const { workspace, statePath } = await createChangeWorkspace(t, initialState);

  // 1. Subagente legacy sdd-design ejecuta emitiendo prosa sin fence
  const legacyDesignProse = [
    "Design work completed successfully.",
    "**Status**: success",
    "**Summary**: Diseñó la arquitectura de integración de extremo a extremo.",
    "**Artifacts**: `openspec/changes/strict-result-envelope/design.md`",
    "**Next**: sdd-tasks",
    "**Risks**: None",
    "**Skill Resolution**: injected",
  ].join("\n");

  const designHookResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      result: legacyDesignProse,
    },
  });
  assert.ok(designHookResult);

  const stateAfterDesign = await fs.readFile(statePath, "utf8");
  assert.match(stateAfterDesign, /summary: "Diseñó la arquitectura de integración de extremo a extremo\."/);
  assert.match(stateAfterDesign, /status: "done"|status: done/);

  // 2. Subagente sdd-verify ejecuta emitiendo envelope con verify_outcome PASS
  const verifyEnvelope = {
    schema_version: 1,
    status: "success",
    verify_outcome: "PASS",
    executive_summary: "Verificación de integración exitosa sin hallazgos.",
    artifacts: ["openspec/changes/strict-result-envelope/verify-report.md"],
    next_recommended: "none",
    risks: "None",
    skill_resolution: "injected",
  };

  const verifyHookResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-verify",
      result: buildFenceText(verifyEnvelope),
    },
  });
  assert.ok(verifyHookResult);

  const stateAfterVerify = await fs.readFile(statePath, "utf8");
  assert.match(stateAfterVerify, /summary: "Verificación de integración exitosa sin hallazgos\."/);
  assert.match(stateAfterVerify, /status: "verified"|status: verified/);
});

test("SubagentStop integration: sdd-verify with FAIL outcome projects blocked state in state.yaml [REQ-hooks-015, REQ-lifecycle-kernel-028]", async (t) => {
  const initialState = [
    "schema_version: 1",
    "change: strict-result-envelope",
    "status: applying",
    "revision: 1",
    "blocking_questions: []",
    "phases:",
    "  verify:",
    "    status: pending",
    '    artifact: "openspec/changes/strict-result-envelope/verify-report.md"',
    '    summary: ""',
    "",
  ].join("\n");

  const { workspace, statePath } = await createChangeWorkspace(t, initialState);

  const failVerifyEnvelope = {
    schema_version: 1,
    status: "success",
    verify_outcome: "FAIL",
    executive_summary: "Verificación fallida: regresiones críticas detectadas.",
    artifacts: ["openspec/changes/strict-result-envelope/verify-report.md"],
    next_recommended: "sdd-apply",
    risks: "High",
    skill_resolution: "injected",
  };

  const hookResult = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-verify",
      result: buildFenceText(failVerifyEnvelope),
    },
  });
  assert.ok(hookResult);

  const stateAfter = await fs.readFile(statePath, "utf8");
  assert.match(stateAfter, /status: "blocked"|status: blocked/);
  assert.match(stateAfter, /blocking_questions:\s*\n\s*- "Verificación fallida: regresiones críticas detectadas\."/);
});






// OSP-029 step 2 (REQ-hooks-027): the receipt of a trust review result.
const REVIEW_DIGEST = `sha256:${"b".repeat(64)}`;
const TRUST_RESULT = {
  request_digest: REVIEW_DIGEST,
  reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:1"] }],
  findings: [],
};

async function writeTranscript(workspace, entries) {
  const file = path.join(workspace, "agent-transcript.jsonl");
  await fs.writeFile(file, `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`);
  return file;
}

for (const tc of require("../../internal/testdata/subagent-stop/cases.json")) {
  test(`SubagentStop compartido · ${tc.name}`, async (t) => {
    const { workspace, statePath } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
    const input = { cwd: workspace, agent_type: "sdd-design", ...tc.input };
    if (tc.transcript) input.agent_transcript_path = await writeTranscript(workspace, tc.transcript);
    let summary = tc.summary;
    if (tc.emojiEnvelope) {
      input.output = buildFenceText({ ...tc.emojiEnvelope, executive_summary: "a" + "🙂".repeat(170) });
      summary = "a" + "🙂".repeat(159);
    }

    const now = () => new Date("2026-12-27T09:00:00Z");
    const result = await runSubagentStop({ input, now });
    assert.equal(result.status, tc.warning ? "warning-recorded" : "skipped");
    if (tc.warning) {
      const events = await readEvents(workspace);
      assert.equal(events.length, 1);
      assert.equal(events[0].skill_resolution, tc.warning);
      assert.equal(events[0].agent, "sdd-design");
      assert.equal(events[0].timestamp, now().toISOString());
    }
    const costs = await readPhaseCosts(workspace, "strict-result-envelope");
    assert.equal(costs.length, 1);
    assert.equal(costs[0].status, tc.status);
    if (tc.outputTokens !== undefined) {
      assert.equal(costs[0].estimated_output_tokens, tc.outputTokens);
      assert.equal(costs[0].cost_observability.field_presence.output, Object.hasOwn(input, "result"));
    }
    const state = await fs.readFile(statePath, "utf8");
    if (!summary) assert.equal(state, STATE_WITH_EMPTY_DESIGN_SUMMARY);
    else {
      assert.match(state, /^revision: 1$/m);
      assert.equal(state.match(/^    summary: "(.*)"$/m)?.[1], summary);
    }
  });
}

for (const host of ["claude", "codex"]) {
  test(`SubagentStop de ${host} despacha una sola vez y deja un recibo por resultado sintético`, async (t) => {
    const { workspace } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
    const hooks = path.join(workspace, "scripts", "hooks");
    await fs.mkdir(hooks, { recursive: true });
    for (const name of ["ospec-hooks-launch.js", "ospec-codex-hook.js", "subagent-stop.js"]) {
      await fs.copyFile(path.join(__dirname, name), path.join(hooks, name));
    }
    for (const dir of ["lib", "../lib"]) {
      await fs.symlink(path.resolve(__dirname, dir), path.resolve(hooks, dir), "junction");
    }
    // Si intenta ejecutar el binario, el lanzador fallará o avisará por stderr.
    const [binary] = require("./ospec-hooks-launch.js").binaryCandidates(hooks);
    await fs.writeFile(binary, "");
    const env = { ...process.env };
    for (const key of ["OSPEC_TARGET", "OSPEC_CODEX_WRAPPER", "CLAUDE_PLUGIN_ROOT", "CURSOR_AGENT"]) delete env[key];
    const input = { cwd: workspace, agent_type: "review-trust" };
    const text = JSON.stringify(TRUST_RESULT);
    if (host === "claude") {
      env.CLAUDE_PLUGIN_ROOT = workspace;
      input.last_assistant_message = text;
    } else {
      input.agent_transcript_path = await writeTranscript(workspace, [{ payload: { role: "assistant", content: [{ text }] } }]);
    }
    const entry = host === "claude" ? "ospec-hooks-launch.js" : "ospec-codex-hook.js";
    const child = require("node:child_process").spawnSync(process.execPath, [path.join(hooks, entry), "subagent-stop"], {
      cwd: workspace, env, input: JSON.stringify(input), encoding: "utf8", timeout: 10000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, "");
    assert.deepEqual(JSON.parse(child.stdout), host === "claude" ? { continue: true } : {});
    assert.equal((await readPhaseCosts(workspace, "strict-result-envelope")).length, 1);
    const file = receiptPath(workspace, REVIEW_DIGEST);
    assert.deepEqual(await fs.readdir(path.dirname(file)), [path.basename(file)]);
    assert.equal(readReceipt(workspace, REVIEW_DIGEST).result_digest, resultDigest(TRUST_RESULT));
  });
}

test("a review-trust result in its Claude Code transcript leaves a receipt", async (t) => {
  const workspace = await createWorkspace(t);
  const agentTranscript = await writeTranscript(workspace, [
    { type: "user", message: { role: "user", content: `Review this: ${JSON.stringify({ request_digest: REVIEW_DIGEST, reviewer: "review-trust" })}` } },
    { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: `No findings.\n\n\`\`\`json\n${JSON.stringify(TRUST_RESULT, null, 2)}\n\`\`\`` }] } },
    { type: "attachment", attachment: { type: "hook_success" } },
  ]);
  const result = await runSubagentStop({
    input: { cwd: workspace, agent_type: "ospec-workflow:review-trust", agent_transcript_path: agentTranscript, transcript_path: "/nonexistent/main.jsonl" },
    now: () => new Date("2026-10-21T08:00:00.000Z"),
  });
  assert.equal(result.status, "skipped", "the hook's answer does not change");
  assert.deepEqual(readReceipt(workspace, REVIEW_DIGEST), {
    schema: "ospec-review-receipt/v1",
    request_digest: REVIEW_DIGEST,
    agent: "review-trust",
    result_digest: resultDigest(TRUST_RESULT),
    recorded_at: "2026-10-21T08:00:00.000Z",
  });
});

test("a review-correction verdict in a Codex transcript leaves a receipt", async (t) => {
  const workspace = await createWorkspace(t);
  const verdict = { request_digest: REVIEW_DIGEST, reviewed: [], outcomes: [{ id: "F-1", status: "resolved" }], regression: { detected: false, evidence: ["ok"] } };
  const agentTranscript = await writeTranscript(workspace, [
    { type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(verdict) }] } },
  ]);
  const receipt = await persistReviewReceipt({
    input: { cwd: workspace, agent_type: "review-correction", agent_transcript_path: agentTranscript },
    workspace,
    now: () => new Date("2026-10-21T08:00:00.000Z"),
  });
  assert.equal(receipt.agent, "review-correction");
  assert.equal(readReceipt(workspace, REVIEW_DIGEST).result_digest, resultDigest(verdict));
});

test("no receipt for another agent, the main session transcript or a message without a result", async (t) => {
  const workspace = await createWorkspace(t);
  const withResult = await writeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: JSON.stringify(TRUST_RESULT) }] } },
  ]);
  const now = () => new Date("2026-10-21T08:00:00.000Z");
  assert.equal(await persistReviewReceipt({ input: { agent_type: "sdd-apply", agent_transcript_path: withResult }, workspace, now }), null);
  assert.equal(await persistReviewReceipt({ input: { agent_type: "review-trust", transcript_path: withResult }, workspace, now }), null, "only the subagent's own transcript");
  assert.equal(await persistReviewReceipt({ input: { agent_type: "review-trust", agent_transcript_path: "relative.jsonl" }, workspace, now }), null);
  const prose = await writeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: JSON.stringify(TRUST_RESULT) }] } },
    { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "No findings." }] } },
  ]);
  assert.equal(await persistReviewReceipt({ input: { agent_type: "review-trust", agent_transcript_path: prose }, workspace, now }), null, "only the last assistant message counts");
  await assert.rejects(fs.access(receiptPath(workspace, REVIEW_DIGEST)));
});

test("a review result in the input's result field leaves a receipt", async (t) => {
  const workspace = await createWorkspace(t);
  await persistReviewReceipt({ input: { agent_type: "review-trust", result: JSON.stringify(TRUST_RESULT) }, workspace, now: () => new Date("2026-10-21T08:00:00.000Z") });
  assert.equal(readReceipt(workspace, REVIEW_DIGEST).agent, "review-trust");
});

// #415: Claude Code runs SubagentStop before it writes the subagent's final
// message to its transcript, and hands that message in last_assistant_message.
test("last_assistant_message: a resumed reviewer's corrected result wins over the previous one still last in its transcript", async (t) => {
  const workspace = await createWorkspace(t);
  const previous = { ...TRUST_RESULT, reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:1-88"] }] };
  const corrected = { ...TRUST_RESULT, reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:1-87"] }] };
  const agentTranscript = await writeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: JSON.stringify(previous) }] } },
    { type: "user", message: { role: "user", content: "Cite lines that exist." } },
  ]);
  await runSubagentStop({
    input: { cwd: workspace, agent_type: "ospec-workflow:review-trust", agent_transcript_path: agentTranscript, last_assistant_message: `\`\`\`json\n${JSON.stringify(corrected)}\n\`\`\`` },
    now: () => new Date("2026-10-24T00:00:00.000Z"),
  });
  assert.equal(readReceipt(workspace, REVIEW_DIGEST).result_digest, resultDigest(corrected));
});

test("last_assistant_message: a first stop leaves a receipt before its transcript holds the final message", async (t) => {
  const workspace = await createWorkspace(t);
  const agentTranscript = await writeTranscript(workspace, [
    { type: "user", message: { role: "user", content: "Review this request." } },
  ]);
  await runSubagentStop({
    input: { cwd: workspace, agent_type: "ospec-workflow:review-trust", agent_transcript_path: agentTranscript, last_assistant_message: JSON.stringify(TRUST_RESULT) },
    now: () => new Date("2026-10-24T00:00:00.000Z"),
  });
  assert.equal(readReceipt(workspace, REVIEW_DIGEST).result_digest, resultDigest(TRUST_RESULT));
});

test("last_assistant_message: a final message without a result leaves no receipt, whatever its transcript holds", async (t) => {
  const workspace = await createWorkspace(t);
  const agentTranscript = await writeTranscript(workspace, [
    { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: JSON.stringify(TRUST_RESULT) }] } },
  ]);
  const receipt = await persistReviewReceipt({
    input: { agent_type: "review-trust", agent_transcript_path: agentTranscript, last_assistant_message: "I could not finish the review." },
    workspace,
    now: () => new Date("2026-10-24T00:00:00.000Z"),
  });
  assert.equal(receipt, null);
  await assert.rejects(fs.access(receiptPath(workspace, REVIEW_DIGEST)));
});

// REQ-hooks-033: in Claude Code `transcript_path` is the main session's
// transcript, whose last envelope belongs to the subagent that ran before, and
// the hook fires before the subagent's own transcript holds its final message.
const PROPOSAL_ENVELOPE = {
  ...VALID_ENVELOPE,
  executive_summary: "Propuso el alcance del cambio anterior.",
  artifacts: ["openspec/changes/strict-result-envelope/proposal.md"],
  next_recommended: "sdd-spec",
  key_decisions: ["Alcance del proposal anterior"],
};

function assistantEntry(text) {
  return { type: "assistant", message: { role: "assistant", content: [{ type: "text", text }] } };
}

async function writeNamedTranscript(workspace, name, entries) {
  const file = path.join(workspace, name);
  await fs.writeFile(file, `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`, "utf8");
  return file;
}

test("[REQ-hooks-033] the envelope comes from last_assistant_message, never from the main session's transcript", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const mainTranscript = await writeNamedTranscript(workspace, "main.jsonl", [assistantEntry(buildFenceText(PROPOSAL_ENVELOPE))]);
  const agentTranscript = await writeNamedTranscript(workspace, "agent.jsonl", [
    { type: "user", message: { role: "user", content: "Design the change." } },
  ]);

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      transcript_path: mainTranscript,
      agent_transcript_path: agentTranscript,
      last_assistant_message: buildFenceText(VALID_ENVELOPE),
    },
  });

  const updated = await fs.readFile(statePath, "utf8");
  assert.match(updated, /summary: "Diseñó el flujo de persistencia del envelope\."/);
  assert.doesNotMatch(updated, /Propuso el alcance/);
});

test("[REQ-hooks-033] without last_assistant_message the subagent's own transcript wins over the main session's", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const mainTranscript = await writeNamedTranscript(workspace, "main.jsonl", [assistantEntry(buildFenceText(PROPOSAL_ENVELOPE))]);
  const agentTranscript = await writeNamedTranscript(workspace, "agent.jsonl", [assistantEntry(buildFenceText(VALID_ENVELOPE))]);

  await runSubagentStop({
    input: { cwd: workspace, agent_type: "sdd-design", transcript_path: mainTranscript, agent_transcript_path: agentTranscript },
  });

  const updated = await fs.readFile(statePath, "utf8");
  assert.match(updated, /summary: "Diseñó el flujo de persistencia del envelope\."/);
  assert.doesNotMatch(updated, /Propuso el alcance/);
});

test("[REQ-hooks-033] a last_assistant_message without an envelope projects nothing, whatever the transcripts hold", async (t) => {
  const { workspace, statePath } = await createChangeWorkspace(t, STATE_WITH_EMPTY_DESIGN_SUMMARY);
  const agentTranscript = await writeNamedTranscript(workspace, "agent.jsonl", [assistantEntry(buildFenceText(VALID_ENVELOPE))]);

  await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-design",
      agent_transcript_path: agentTranscript,
      last_assistant_message: "I could not finish the design.",
    },
  });

  assert.equal(await fs.readFile(statePath, "utf8"), STATE_WITH_EMPTY_DESIGN_SUMMARY);
  assert.equal(await resolveDispatchStatus({ agent_type: "sdd-design", agent_transcript_path: agentTranscript, last_assistant_message: "No envelope." }), "unknown");
});

test("[REQ-hooks-033] skill_resolution comes from the subagent's own output, not from the main session's transcript", async (t) => {
  const workspace = await createWorkspace(t);
  const degraded = JSON.stringify({ role: "assistant", result: { status: "success", skill_resolution: "fallback-registry" } });
  const healthy = JSON.stringify({ role: "assistant", result: { status: "success", skill_resolution: "injected" } });
  const mainTranscript = path.join(workspace, "main.jsonl");
  const agentTranscript = path.join(workspace, "agent.jsonl");
  await fs.writeFile(mainTranscript, `${degraded}\n`, "utf8");
  await fs.writeFile(agentTranscript, `${healthy}\n`, "utf8");

  const byTranscript = await runSubagentStop({
    input: { cwd: workspace, agent_type: "sdd-verify", transcript_path: mainTranscript, agent_transcript_path: agentTranscript },
  });
  assert.deepEqual(byTranscript, { status: "skipped", reason: "healthy-resolution" });

  const byMessage = await runSubagentStop({
    input: {
      cwd: workspace,
      agent_type: "sdd-verify",
      agent_transcript_path: mainTranscript,
      last_assistant_message: buildFenceText({ ...VALID_ENVELOPE, skill_resolution: "injected" }),
    },
  });
  assert.deepEqual(byMessage, { status: "skipped", reason: "healthy-resolution" });
});

test("[REQ-hooks-033] the host binding hashes the subagent's own transcript", async (t) => {
  const workspace = await createWorkspace(t);
  const mainTranscript = path.join(workspace, "main.jsonl");
  const agentTranscript = path.join(workspace, "agent.jsonl");
  await fs.writeFile(mainTranscript, "main session bytes\n", "utf8");
  await fs.writeFile(agentTranscript, "subagent bytes\n", "utf8");
  const binding = await resolveHostBinding({ session_id: "session-a", transcript_path: mainTranscript, agent_transcript_path: agentTranscript });
  const expected = require("node:crypto").createHash("sha256").update("subagent bytes\n").digest("hex");
  assert.equal(binding.transcript_sha256, expected);
});
