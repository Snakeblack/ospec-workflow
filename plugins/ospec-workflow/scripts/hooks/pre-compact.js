#!/usr/bin/env node

"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const {
  createArtifactStoreFromConfig,
} = require("../lib/artifact-store.js");
const { writeFileAtomic } = require("../lib/atomic-write.js");
const { resolveWorkspaceCwd } = require("../lib/pathsafe.js");
const { readIddSession, renderIddSummary } = require("./lib/idd-session.js");
// The YAML-lite reader of state.yaml, shared with readStatus and mirrored from
// internal/yamllite (REQ-lifecycle-kernel-033 and -035).
const {
  extractFirstScalar,
  lineIndentation,
  opaqueScalarLines,
  stateKeyValue,
  stateScalar: parseScalar,
  trimYamlSpace,
} = require("../lib/yaml-lite.js");

const PHASE_RANKS = new Map([
  ["explore", 1],
  ["exploration", 1],
  ["propose", 2],
  ["proposal", 2],
  ["spec", 3],
  ["specs", 3],
  ["design", 3],
  ["tasks", 4],
  ["apply", 5],
  ["verify", 6],
  ["archive", 7],
]);

const ARTIFACT_CANDIDATES = [
  { relativePath: "exploration.md", rank: 1 },
  { relativePath: "proposal-lite.md", rank: 2 },
  { relativePath: "proposal.md", rank: 2 },
  { relativePath: "design.md", rank: 3 },
  { relativePath: "tasks.md", rank: 4 },
  { relativePath: "apply-progress.md", rank: 5 },
  { relativePath: "verify-report.md", rank: 6 },
  { relativePath: "archive-report.md", rank: 7 },
];

const ROUTE_PHASES = Object.freeze({
  lite: ["proposal", "tasks", "apply", "verify", "archive"],
  standard: ["proposal", "spec", "design", "tasks", "apply", "verify", "archive"],
});

const CONTINUE_OUTPUT = '{"continue":true}\n';

// "1" only for the Claude Code PreCompact, whose build passes
// --summary-instructions to the launcher (target-transform.js): that host uses
// the plain-text stdout of the hook as instructions for the compaction summary.
const SUMMARY_INSTRUCTIONS_ENV = "OSPEC_SUMMARY_INSTRUCTIONS";

// Keeps the instructions under the host's limit of 10,000 characters per hook;
// bytes never undercount characters.
const COMPACT_BUDGET = 9000;

// Mirrors compactInstructionsHead in internal/hooks/precompact.go.
const COMPACT_INSTRUCTIONS_HEAD = [
  "These instructions come from the ospec PreCompact hook. If the user gave instructions of their own for this compaction, theirs come first.",
  "",
  "Write the summary in the language of the conversation and keep what the work cannot resume without:",
  "- The user's instructions, preferences and answers, quoted word for word, each with the question it answered.",
  "- Every decision taken with its reason, and the options the user turned down.",
  "- The task in progress: the change, branch, pull request and CI state, what is done and verified, and what is still pending.",
  "- The files created or changed, and what changed in each one.",
  "- The questions still waiting for the user, and the approvals still missing.",
  "- The memory keys, issue and pull request numbers and commit hashes cited.",
  "- The errors found, and how each one was solved or that it is still open.",
  "- The exact next step.",
  "",
].join("\n");

function compareStrings(left, right) {
  if (left < right) {
    return -1;
  }

  return left > right ? 1 : 0;
}

function toPortablePath(filePath) {
  return filePath.split(path.sep).join("/");
}


function extractTopLevelSection(content, sectionName) {
  const { lines } = opaqueScalarLines(content);
  const section = [];
  let sectionIndent = -1;
  let collecting = false;

  for (const raw of lines) {
    const trimmed = trimYamlSpace(raw);
    const indent = lineIndentation(raw);

    if (!collecting) {
      if (
        indent === 0 &&
        new RegExp(`^${sectionName}:[\\t\\n\\f\\r ]*(?:#[^\\n]*)?$`).test(trimmed)
      ) {
        collecting = true;
        sectionIndent = indent;
      }
      continue;
    }

    if (trimmed && indent <= sectionIndent) {
      break;
    }

    section.push(raw);
  }

  return section;
}

function extractListSection(content, sectionName) {
  const section = extractTopLevelSection(content, sectionName);
  const values = [];
  let current = null;
  let itemIndent = null;

  for (const raw of section) {
    const trimmed = trimYamlSpace(raw);
    const indent = lineIndentation(raw);

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    if (trimmed.startsWith("- ")) {
      if (itemIndent === null) {
        itemIndent = indent;
      }

      if (indent !== itemIndent) {
        continue;
      }

      const item = trimYamlSpace(trimmed.slice(2));
      const field = item.match(/^([^:]+):[\t\n\f\r ]*([^\n]*)$/);

      if (field) {
        current = { [trimYamlSpace(field[1])]: parseScalar(field[2]) };
        values.push(current);
      } else {
        current = null;
        values.push(parseScalar(item));
      }
      continue;
    }

    if (
      current &&
      typeof current === "object" &&
      itemIndent !== null &&
      indent === itemIndent + 2
    ) {
      const field = trimmed.match(/^([^:]+):[\t\n\f\r ]*([^\n]*)$/);

      if (field) {
        current[trimYamlSpace(field[1])] = parseScalar(field[2]);
      }
    }
  }

  return values;
}

function normalizePhase(value) {
  return String(value || "")
    .replace(/^sdd-/, "")
    .trim()
    .toLowerCase();
}

// The lines of a value are blank, so a status inside one never counts
// (REQ-lifecycle-kernel-033 and -035).
function extractPhaseStatuses(content) {
  const statuses = new Map();
  let inPhases = false;
  let phase = "";

  for (const raw of opaqueScalarLines(content).lines) {
    const trimmed = trimYamlSpace(raw);
    const indent = lineIndentation(raw);

    if (!inPhases) {
      inPhases = indent === 0 && trimmed === "phases:";
      continue;
    }

    if (trimmed && indent === 0) {
      break;
    }

    const phaseMatch = indent === 2 && trimmed.match(/^([\w-]+):$/);
    if (phaseMatch) {
      phase = normalizePhase(phaseMatch[1]);
      continue;
    }

    const field = phase && indent === 4 ? stateKeyValue(trimmed) : null;
    if (field && field.key === "status" && field.value) {
      statuses.set(phase, normalizePhase(parseScalar(field.value)));
    }
  }

  return statuses;
}

function isCompletedPhase(status) {
  return ["done", "completed", "success", "verified"].includes(status);
}

function resolveCurrentPhase(content) {
  const actualRoute = normalizePhase(
    extractFirstScalar(content, [["route", "actual_route"]]),
  );
  const statuses = extractPhaseStatuses(content);
  const declaredPhases = ROUTE_PHASES[actualRoute];

  if (declaredPhases && statuses.size) {
    for (const phase of declaredPhases) {
      const status = statuses.get(phase) || statuses.get(`${phase}s`);
      if (!isCompletedPhase(status)) {
        return phase;
      }
    }
  }

  return extractFirstScalar(content, [
    ["change", "current_phase"],
    ["current_phase"],
    ["phase"],
  ]);
}

async function findActiveChange(workspace, mode) {
  const store = await createArtifactStoreFromConfig({ mode, workspace });

  return (await store.findActiveChanges())[0] || null;
}

async function collectSpecArtifacts(changeDirectory) {
  const specsRoot = path.join(changeDirectory, "specs");
  const artifacts = [];

  async function visit(directory) {
    let entries;

    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") {
        return;
      }

      throw error;
    }

    for (const entry of entries) {
      const absolutePath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        await visit(absolutePath);
      } else if (entry.isFile() && entry.name === "spec.md") {
        artifacts.push({
          relativePath: toPortablePath(
            path.relative(changeDirectory, absolutePath),
          ),
          rank: 3,
        });
      }
    }
  }

  await visit(specsRoot);
  return artifacts.sort((left, right) =>
    compareStrings(left.relativePath, right.relativePath),
  );
}

async function pathIsFile(filePath) {
  try {
    return (await fs.stat(filePath)).isFile();
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

async function inferLastCompletedArtifact(workspace, activeChange, phase) {
  const explicitPath = extractFirstScalar(activeChange.content, [
    ["runtime", "last_completed_artifact"],
    ["last_completed_artifact"],
  ]);

  if (explicitPath) {
    return toPortablePath(explicitPath);
  }

  const currentRank = PHASE_RANKS.get(normalizePhase(phase)) || Infinity;
  const candidates = [
    ...ARTIFACT_CANDIDATES,
    ...(await collectSpecArtifacts(activeChange.changeDirectory)),
  ];
  const existing = [];

  for (const candidate of candidates) {
    if (
      candidate.rank < currentRank &&
      (await pathIsFile(
        path.join(activeChange.changeDirectory, candidate.relativePath),
      ))
    ) {
      existing.push(candidate);
    }
  }

  existing.sort(
    (left, right) =>
      right.rank - left.rank ||
      compareStrings(right.relativePath, left.relativePath),
  );

  if (!existing.length) {
    return "None";
  }

  return toPortablePath(
    path.relative(
      workspace,
      path.join(activeChange.changeDirectory, existing[0].relativePath),
    ),
  );
}

function formatBlockers(content) {
  for (const sectionName of ["blocking_questions", "blockers"]) {
    const values = extractListSection(content, sectionName);

    if (values.length) {
      return values.map((value) => {
        if (typeof value === "string") {
          return value;
        }

        return (
          value.question ||
          value.message ||
          value.reason ||
          value.id ||
          JSON.stringify(value)
        );
      });
    }

    const scalar = extractFirstScalar(content, [[sectionName]]);

    if (scalar && scalar.toLowerCase() !== "none") {
      return [scalar];
    }
  }

  return [];
}

function formatApprovals(content) {
  return extractListSection(content, "approvals").map((approval) => {
    if (typeof approval === "string") {
      return approval;
    }

    const gate = approval.gate || approval.id || "approval";
    const decision = approval.decision || approval.status || "recorded";

    return `${gate}: ${decision}`;
  });
}

function formatNextAction(value, changeName) {
  const next = String(value || "").trim();

  if (!next) {
    return `Run \`sdd-continue ${changeName}\`.`;
  }

  if (next.toLowerCase() === "none") {
    return "None.";
  }

  if (/^\/?sdd-[a-z-]+$/i.test(next)) {
    return `Run \`${next.replace(/^\//, "")} ${changeName}\`.`;
  }

  return next.endsWith(".") ? next : `${next}.`;
}

function renderList(values) {
  return values.length ? values.map((value) => `- ${value}`).join("\n") : "- None";
}

function renderSummary({
  approvals,
  blockers,
  changeName,
  currentPhase,
  lastCompletedArtifact,
  nextAction,
}) {
  return [
    "# Session Summary",
    "",
    "## Active change",
    `\`${changeName}\``,
    "",
    "## Current phase",
    `\`${currentPhase || "unknown"}\``,
    "",
    "## Last completed artifact",
    `\`${lastCompletedArtifact}\``,
    "",
    "## Blocking decisions",
    renderList(blockers),
    "",
    "## Approvals",
    renderList(approvals),
    "",
    "## Next recommended action",
    nextAction,
    "",
  ].join("\n");
}

// Writes a session summary unless the file already holds it (§4.6).
async function writeSummaryIfChanged(summaryPath, summary) {
  try {
    if ((await fs.readFile(summaryPath, "utf8")) === summary) {
      return "fresh";
    }
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  await writeFileAtomic(summaryPath, summary);
  return "written";
}

// E1.12: one detailed summary per open IDD change (§4.7).
async function writeIddSummaries(store, session) {
  const results = [];

  for (const { change, state, nextAction } of session) {
    const summaryPath = store.sessionSummaryPath(change);
    const status = await writeSummaryIfChanged(
      summaryPath,
      renderIddSummary(state, nextAction),
    );

    results.push({
      change,
      status,
      path: toPortablePath(path.relative(store.workspace, summaryPath)),
    });
  }

  return results;
}

// Writes the session summaries and returns the result with the open IDD
// changes, each with its next step, for the summary instructions.
async function preCompact({
  input = {},
  fallbackCwd = process.cwd(),
  mode,
} = {}) {
  const workspace = resolveWorkspaceCwd(input.cwd, fallbackCwd);
  const store = await createArtifactStoreFromConfig({ mode, workspace });
  const activeChange = (await store.findActiveChanges())[0] || null;
  const iddSession = await readIddSession(workspace);

  if (!activeChange && iddSession.length === 0) {
    return { result: { status: "skipped", reason: "no-active-change" }, changes: [] };
  }

  const sddResult = activeChange
    ? await writeSddSummary(store, workspace, activeChange)
    : null;

  if (iddSession.length === 0) {
    return { result: sddResult, changes: [] };
  }

  const idd = await writeIddSummaries(store, iddSession);
  const status = idd.some((entry) => entry.status === "written")
    ? "written"
    : "fresh";
  const changes = idd.map((entry, index) => ({ ...entry, nextAction: iddSession[index].nextAction }));

  return { result: { ...(sddResult ?? { status }), idd }, changes };
}

async function runPreCompact(options = {}) {
  return (await preCompact(options)).result;
}

// The instructions for the compaction summary: what to keep, where the
// transcript stays and the open IDD changes, within COMPACT_BUDGET.
function summaryInstructions({ transcriptPath = "", changes = [] } = {}) {
  let output = COMPACT_INSTRUCTIONS_HEAD;
  if (transcriptPath) {
    output += `\nThe full transcript stays on disk at ${transcriptPath}: name that path in the summary, so details can be read back from it.\n`;
  }
  if (changes.length === 0) {
    return output;
  }
  output += "\nOpen IDD changes, whose state stays on disk; `ospec next --change <id>` resumes each one:\n";
  for (const [index, entry] of changes.entries()) {
    const line = `- \`${entry.change}\`: ${entry.nextAction} (session summary: ${entry.path})\n`;
    if (Buffer.byteLength(output) + Buffer.byteLength(line) > COMPACT_BUDGET) {
      output += `- ${changes.length - index} more open changes: \`ospec status\` lists them.\n`;
      break;
    }
    output += line;
  }
  return output;
}

// The hook's stdout: {"continue":true}, or the summary instructions when the
// host reads them. A failure keeps the general instructions and goes to
// stderr, since Claude Code discards a PreCompact systemMessage. `raw` may be
// a promise of the input, so a failed read is answered the same way.
async function preCompactOutput({ raw = "", env = process.env, fallbackCwd = process.cwd() } = {}) {
  const instructions = env[SUMMARY_INSTRUCTIONS_ENV] === "1";
  let transcriptPath = "";
  try {
    const text = await raw;
    const input = text.trim() ? JSON.parse(text) : {};
    if (typeof input.transcript_path === "string") {
      transcriptPath = input.transcript_path;
    }
    const { changes } = await preCompact({ input, fallbackCwd });
    return instructions ? summaryInstructions({ transcriptPath, changes }) : CONTINUE_OUTPUT;
  } catch (error) {
    const message = `PreCompact could not persist the session summary: ${error.message}`;
    if (!instructions) {
      return `${JSON.stringify({ continue: true, systemMessage: message })}\n`;
    }
    process.stderr.write(`${message}\n`);
    return summaryInstructions({ transcriptPath });
  }
}

async function writeSddSummary(store, workspace, activeChange) {
  const changeName =
    extractFirstScalar(activeChange.content, [["change", "name"]]) ||
    activeChange.directoryName;
  const currentPhase = resolveCurrentPhase(activeChange.content);
  const lastCompletedArtifact = await inferLastCompletedArtifact(
    workspace,
    activeChange,
    currentPhase,
  );
  const summary = renderSummary({
    approvals: formatApprovals(activeChange.content),
    blockers: formatBlockers(activeChange.content),
    changeName,
    currentPhase,
    lastCompletedArtifact,
    nextAction: formatNextAction(
      extractFirstScalar(activeChange.content, [["next_recommended"]]),
      changeName,
    ),
  });
  const writeResult = await store.writeSessionSummary(
    activeChange.directoryName,
    summary,
  );

  return {
    status: writeResult.status,
    change: changeName,
    path: writeResult.path,
  };
}

async function readRawInput(stream = process.stdin) {
  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  process.stdout.write(await preCompactOutput({ raw: readRawInput() }));
}

if (require.main === module) {
  void main();
}

module.exports = {
  extractFirstScalar,
  extractListSection,
  findActiveChange,
  formatNextAction,
  resolveCurrentPhase,
  preCompactOutput,
  renderSummary,
  runPreCompact,
  summaryInstructions,
};
