#!/usr/bin/env node

"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const {
  ARTIFACT_STORE_RELATIVE_PATHS,
  createArtifactStoreFromConfig,
} = require("../lib/artifact-store.js");
const { validatePath, resolveWorkspaceCwd } = require("../lib/pathsafe.js");
const {
  appendPhaseCost,
  appendContextMeasurement,
  findActiveChanges,
  findOpenSpecRoot,
  projectPhaseCompletion,
  setPhaseSummary,
  withFileLock,
} = require("../lib/ospec-state.js");
const { normalizeContextMeasurement, validateContextMeasurement } = require("../lib/context-measurement.js");
const { extractClaudeTelemetry } = require("./lib/claude-usage.js");
const { writeFileAtomic, recoverOrphanBak } = require("../lib/atomic-write.js");
const { mkdirOspec } = require("../lib/ospec-gitignore.js");
const { extractEnvelope, envelopeFromMessage, validateEnvelope, adaptLegacyEnvelope } = require("../lib/result-envelope.js");
const { resolveModelTier } = require("./lib/model-tier.js");
const {
  UNRESOLVED,
  derivePhaseKey,
  resolveCanonicalAgent,
} = require("../lib/agent-identity.js");
const { RESULT_LISTS, buildReceipt, findReviewResult, receiptPath } = require("../lib/review-receipt.js");

const EVENT_RELATIVE_PATH = ARTIFACT_STORE_RELATIVE_PATHS.runtimeEvents;
const RESULT_FIELDS = [
  "result",
  "output",
  "response",
  "final_output",
  "final_result",
  "message",
  "content",
];

// REQ-hooks-006/033: every call site that reads the dispatch's transcript
// resolves it here. The subagent's own transcript (`agent_transcript_path`,
// the only one Codex names) wins: in Claude Code `transcript_path` is the main
// session's, whose last envelope belongs to the subagent that ran before.
// `transcript_path` counts only when the host passes no agent transcript.
function resolveTranscriptPath(input) {
  return input?.agent_transcript_path || input?.transcript_path;
}

// REQ-hooks-033: Claude Code fires SubagentStop before the subagent's
// transcript holds its final message, which it hands in
// `last_assistant_message`. When that field is a string it is the only source
// of the envelope and of skill_resolution, as for the review receipts
// (REQ-hooks-027): a transcript could still end with an older one.
function finalMessageOf(input) {
  return typeof input?.last_assistant_message === "string" ? input.last_assistant_message : null;
}

function unsupportedHostBinding(binding) {
  return { status: "unsupported-host-binding", ...binding };
}

function parseRootSessionId(prefixBytes) {
  const events = [];
  for (const line of prefixBytes.toString("utf8").split(/\r?\n/)) {
    if (!line) continue;
    try { events.push(JSON.parse(line)); }
    catch { return ""; }
  }
  const starts = events.filter((event) => event?.type === "thread.started" && typeof event.thread_id === "string" && event.thread_id.trim());
  if (starts.length !== 1) return "";
  const sessionId = starts[0].thread_id.trim();
  for (const event of events) {
    for (const key of ["thread_id", "session_id"]) {
      if (typeof event?.[key] === "string" && event[key].trim() && event[key].trim() !== sessionId) return "";
    }
  }
  return sessionId;
}

function canonicalO1Payload(record) {
  return JSON.stringify([
    record?.phase,
    record?.agent,
    record?.estimated_prompt_tokens,
    record?.estimated_artifact_tokens,
    record?.estimated_tool_output_tokens,
    record?.estimated_output_tokens,
    record?.duration_ms,
    record?.model_tier,
    record?.status,
    record?.ts,
  ]);
}

function sameFileIdentity(left, right) {
  const sameDevice = left.dev === right.dev || left.dev === 0 || right.dev === 0;
  return sameDevice && left.ino === right.ino && left.size === right.size;
}

async function readStableRootTranscript(filePath) {
  const beforePath = await fs.lstat(filePath);
  if (beforePath.isSymbolicLink()) throw new Error("root transcript path is a symlink/reparse point");
  const parentPath = path.dirname(filePath);
  const parentStat = await fs.lstat(parentPath);
  if (!parentStat.isDirectory() || parentStat.isSymbolicLink()) throw new Error("root transcript parent is a symlink/reparse point or not a directory");
  const handle = await fs.open(filePath, "r");
  try {
    const opened = await handle.stat();
    if (!sameFileIdentity(beforePath, opened)) throw new Error("root transcript identity changed before read");
    const bytes = await handle.readFile();
    const afterHandle = await handle.stat();
    const afterPath = await fs.lstat(filePath);
    if (afterPath.isSymbolicLink() || !sameFileIdentity(opened, afterHandle) || !sameFileIdentity(afterHandle, afterPath)) throw new Error("root transcript identity changed during read");
    return bytes;
  } finally {
    await handle.close();
  }
}

async function resolveHostBinding(input, workspace = input?.cwd, env = process.env, canonicalRecord = {}) {
  const sessionId = typeof input?.session_id === "string" && input.session_id.trim()
    ? input.session_id.trim()
    : typeof input?.thread_id === "string" && input.thread_id.trim()
      ? input.thread_id.trim()
      : "";
  const transcriptPath = resolveTranscriptPath(input);
  const binding = {};
  if (sessionId) binding.session_id = sessionId;
  const eventId = typeof input?.event_id === "string" && input.event_id.trim()
    ? input.event_id.trim()
    : typeof input?.hook_event_id === "string" && input.hook_event_id.trim()
      ? input.hook_event_id.trim()
      : "";
  if (eventId) binding.event_id = eventId;

  const rootTranscriptPath = env?.OSPEC_CODEX_EVENTS_PATH;
  if (typeof rootTranscriptPath === "string" && rootTranscriptPath) {
    const hostRunId = env?.OSPEC_BENCHMARK_RUN_ID;
    const expectedPath = typeof workspace === "string" && workspace
      ? path.resolve(workspace, ".eval-capture", "codex-events.jsonl")
      : "";
    const { cleaned, ok } = validatePath(rootTranscriptPath);
    if (!ok || !expectedPath || path.resolve(cleaned) !== expectedPath || typeof hostRunId !== "string" || !hostRunId) {
      return unsupportedHostBinding(binding);
    }
    try {
      const bytes = await readStableRootTranscript(cleaned);
      const newlineIndex = bytes.lastIndexOf(0x0a);
      if (newlineIndex < 0) return unsupportedHostBinding(binding);
      const prefix = bytes.subarray(0, newlineIndex + 1);
      const rootSessionId = parseRootSessionId(prefix);
      if (!rootSessionId || (sessionId && sessionId !== rootSessionId)) {
        return unsupportedHostBinding(binding);
      }
      const prefixHash = crypto.createHash("sha256").update(prefix).digest("hex");
      return {
        status: "supported-observable-binding",
        authentication: "none",
        session_id: rootSessionId,
        transcript_source: "codex-events",
        binding_scope: "prefix",
        transcript_prefix_bytes: prefix.length,
        transcript_prefix_sha256: prefixHash,
        host_run_id: hostRunId,
      };
    } catch {
      return unsupportedHostBinding(binding);
    }
  }

  if (!sessionId || typeof transcriptPath !== "string" || !transcriptPath) {
    return unsupportedHostBinding(binding);
  }
  const { cleaned, ok } = validatePath(transcriptPath);
  if (!ok) return unsupportedHostBinding(binding);
  try {
    const bytes = await fs.readFile(cleaned);
    return {
      ...binding,
      transcript_sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
      transcript_source: "agent-transcript",
    };
  } catch {
    return unsupportedHostBinding(binding);
  }
}

function normalizeResolution(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isDegradedResolution(resolution) {
  return ["fallback-registry", "fallback-path", "none"].includes(resolution);
}

function findStructuredResolution(value, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) {
    return "";
  }

  seen.add(value);

  if (Object.prototype.hasOwnProperty.call(value, "skill_resolution")) {
    const resolution = normalizeResolution(value.skill_resolution);

    if (resolution) {
      return resolution;
    }
  }

  const nestedValues = Array.isArray(value)
    ? [...value].reverse()
    : Object.values(value).reverse();

  for (const nestedValue of nestedValues) {
    const resolution = findStructuredResolution(nestedValue, seen);

    if (resolution) {
      return resolution;
    }
  }

  return "";
}

function parseJsonText(text) {
  const trimmed = text.trim();

  if (!trimmed) {
    return null;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function findTextResolution(text) {
  const parsed = parseJsonText(text);

  if (parsed) {
    const structured = findStructuredResolution(parsed);

    if (structured) {
      return structured;
    }
  }

  const matches = [
    ...text.matchAll(
      /(?:["'`]?skill_resolution["'`]?)\s*[:=]\s*["'`]?([a-z-]+)["'`]?/gi,
    ),
  ];

  return matches.length
    ? normalizeResolution(matches[matches.length - 1][1])
    : "";
}

function findResolutionInValue(value) {
  if (typeof value === "string") {
    return findTextResolution(value);
  }

  return findStructuredResolution(value);
}

function findResolutionInInput(input) {
  const direct = normalizeResolution(input?.skill_resolution);

  if (direct) {
    return direct;
  }

  for (const field of RESULT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(input || {}, field)) {
      continue;
    }

    const resolution = findResolutionInValue(input[field]);

    if (resolution) {
      return resolution;
    }
  }

  return "";
}

function findResolutionInJsonLines(content) {
  const lines = content.split(/\r?\n/).filter((line) => line.trim());

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const parsed = parseJsonText(lines[index]);

    if (!parsed) {
      continue;
    }

    const resolution = findStructuredResolution(parsed);

    if (resolution) {
      return resolution;
    }

    for (const field of RESULT_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(parsed, field)) {
        continue;
      }

      const nestedResolution = findResolutionInValue(parsed[field]);

      if (nestedResolution) {
        return nestedResolution;
      }
    }
  }

  return "";
}

// §5.2 order: the input's own field, then the subagent's final message alone
// when the host passes it (REQ-hooks-033), else the result fields and the
// transcript.
async function resolveSkillResolution(input) {
  const direct = normalizeResolution(input?.skill_resolution);
  if (direct) {
    return direct;
  }
  const finalMessage = finalMessageOf(input);
  if (finalMessage !== null) {
    return findTextResolution(finalMessage);
  }
  return findResolutionInInput(input) || (await findResolutionInTranscript(resolveTranscriptPath(input)));
}

async function findResolutionInTranscript(transcriptPath) {
  // Reject relative paths, ".." traversal, and filesystem roots before any read
  // (parity with internal/hooks/subagentstop.go). A rejected path is treated as
  // absent — identical degradation to ENOENT.
  const { cleaned, ok } = validatePath(transcriptPath);
  if (!ok) {
    return "";
  }

  try {
    const content = await fs.readFile(cleaned, "utf8");
    const parsed = parseJsonText(content);

    if (parsed) {
      return findStructuredResolution(parsed);
    }

    return findResolutionInJsonLines(content);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EACCES") {
      return "";
    }

    throw error;
  }
}

/**
 * Result Envelope fence extraction (C5 / strict-result-envelope). Mirrors the
 * §5.2 field-search order already used for skill_resolution (the final
 * message alone when the host passes it, else RESULT_FIELDS, then the
 * transcript fallback of resolveTranscriptPath), but looks for the strict
 * ```json:result-envelope``` fence instead of a bare skill_resolution value.
 * Every function here is fail-safe: it returns {found:false} rather than
 * throwing on any unexpected shape.
 */
function findEnvelopeInValue(value, seen = new Set()) {
  if (typeof value === "string") {
    return extractEnvelope(value);
  }

  if (!value || typeof value !== "object" || seen.has(value)) {
    return { found: false };
  }

  seen.add(value);

  // Mirrors findStructuredResolution's "last-sibling-wins" semantics: walk
  // sibling values in reverse so that when two sibling fields both carry a
  // fence, the LAST one (in object-key insertion order, or array order) wins
  // deterministically in both runtimes (parity with Go's sorted-reverse walk).
  const nestedValues = Array.isArray(value)
    ? [...value].reverse()
    : Object.values(value).reverse();

  for (const nestedValue of nestedValues) {
    const result = findEnvelopeInValue(nestedValue, seen);

    if (result.found) {
      return result;
    }
  }

  return { found: false };
}

function findEnvelopeInInput(input) {
  for (const field of RESULT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(input || {}, field)) {
      continue;
    }

    const result = findEnvelopeInValue(input[field]);

    if (result.found) {
      return result;
    }
  }

  return { found: false };
}

async function findEnvelopeInTranscript(transcriptPath) {
  const { cleaned, ok } = validatePath(transcriptPath);

  if (!ok) {
    return { found: false };
  }

  try {
    const content = await fs.readFile(cleaned, "utf8");
    const direct = extractEnvelope(content);

    if (direct.found) {
      return direct;
    }

    const lines = content.split(/\r?\n/).filter((line) => line.trim());

    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const parsed = parseJsonText(lines[index]);

      if (!parsed) {
        continue;
      }

      const result = findEnvelopeInValue(parsed);

      if (result.found) {
        return result;
      }
    }

    return { found: false };
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EACCES") {
      return { found: false };
    }

    throw error;
  }
}

/**
 * Extracts, validates, and (fill-gap) persists the phase's Result Envelope
 * summary into the active change's state.yaml, per REQ-hooks-001. Strictly
 * additive and fail-safe: any failure at any step (no fence, malformed JSON,
 * schema-invalid, no active change, non-"sdd-" agent, lock/write failure)
 * silently no-ops without throwing and without affecting the hook's stdout.
 */
/**
 * Picks the first present §5.2 RESULT_FIELDS value from the dispatch input,
 * unresolved/raw (no stringification here) — the caller decides how to turn
 * it into an estimate string. Mirrors findEnvelopeInInput/findResolutionInInput's
 * field-search order.
 */
function resolveResultPayload(input) {
  for (const field of RESULT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(input || {}, field)) {
      return input[field];
    }
  }

  return undefined;
}

function adaptTranscriptContent(content) {
  const direct = adaptLegacyEnvelope(content);
  if (direct.ok && direct.envelope) {
    return direct;
  }

  const lines = content.split(/\r?\n/).filter((line) => line.trim());
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const parsed = parseJsonText(lines[index]);
    if (!parsed) continue;

    const payload = resolveResultPayload(parsed);
    if (payload !== undefined && payload !== null) {
      const adapted = adaptLegacyEnvelope(payload);
      if (adapted.ok && adapted.envelope) {
        return adapted;
      }
    }
  }

  return { ok: false };
}

/**
 * Resolves the Result Envelope candidate from canonical fences in input/transcript,
 * falling back to adaptLegacyEnvelope on raw payload and transcript content.
 */
async function resolveCandidateEnvelope(input) {
  const finalMessage = finalMessageOf(input);
  if (finalMessage !== null) {
    return envelopeFromMessage(finalMessage);
  }

  let envelopeResult = findEnvelopeInInput(input);

  if (!envelopeResult.found) {
    envelopeResult = await findEnvelopeInTranscript(resolveTranscriptPath(input));
  }

  if (envelopeResult.found && envelopeResult.value) {
    let candidate = envelopeResult.value;
    if (typeof candidate === "object" && candidate !== null && candidate.schema_version === undefined) {
      const adapted = adaptLegacyEnvelope(candidate);
      if (adapted.ok && adapted.envelope) {
        return adapted.envelope;
      }
    }
    return candidate;
  }

  const rawPayload = resolveResultPayload(input);
  if (rawPayload !== undefined && rawPayload !== null) {
    const adapted = adaptLegacyEnvelope(rawPayload);
    if (adapted.ok && adapted.envelope) {
      return adapted.envelope;
    }
  }

  const transcriptPath = resolveTranscriptPath(input);
  if (typeof transcriptPath === "string" && transcriptPath) {
    const { cleaned, ok } = validatePath(transcriptPath);
    if (ok) {
      try {
        const transcriptContent = await fs.readFile(cleaned, "utf8");
        const adapted = adaptTranscriptContent(transcriptContent);
        if (adapted.ok && adapted.envelope) {
          return adapted.envelope;
        }
      } catch {
        // fail-safe
      }
    }
  }

  return null;
}

/**
 * Extracts, validates, and projects the phase's Result Envelope
 * into the active change's state.yaml via projectPhaseCompletion, per REQ-hooks-001/023/015.
 * Strictly additive and fail-safe: any failure at any step silently no-ops.
 */
function logProjectionFailure(error, log = console.error) {
  try {
    log(`SubagentStop result-envelope projection failed: ${error.message}`);
  } catch {
    // Logging must not affect the hook continuation either.
  }
}

async function resolveActiveChange({
  input = {},
  workspace,
  mode,
  now = () => new Date(),
} = {}) {
  try {
    const snapshot = input?.opencode_snapshot === true;
    const bound = snapshot || Object.hasOwn(input ?? {}, "opencode_change");
    const activeChanges = bound
      ? await (await createArtifactStoreFromConfig({ workspace, mode })).findActiveChanges()
      : await findActiveChanges(await findOpenSpecRoot(workspace));

    if (activeChanges.length === 0) {
      return { status: "no-active-change" };
    }
    if (activeChanges.length === 1) {
      const activeChange = activeChanges[0];
      if (bound) {
        // Federation informs ambiguity, never grants write access outside this workspace.
        if (activeChanges.warnings?.length || path.dirname(activeChange.changePath) !== path.resolve(workspace, "openspec/changes")) {
          return { status: "no-active-change" };
        }
        const revision = require("../lib/yaml-lite.js").readYamlScalar(activeChange.content, ["revision"]);
        return { status: "single-active-change", activeChange, expectedRevision: Number(revision ?? 0) };
      }
      return { status: "single-active-change", activeChange };
    }

    if (snapshot) return { status: "ambiguous-active-change" };
    // Stop payloads do not carry an attested change identity. Do not use the
    // mtime-ordered first item as a fallback: record only this workspace-wide,
    // unauthenticated observation and leave all change-scoped lanes untouched.
    try {
      const store = await createArtifactStoreFromConfig({ mode, workspace });
      await store.appendRuntimeEvent({
        timestamp: resolveTimestamp(input, now),
        agent: resolveAgentName(input),
        event_type: "subagent-stop-audit",
        action: "skip-change-scoped-observability",
        reason: "ambiguous-active-change",
        authentication: "none",
      });
    } catch {
      // Audit transport is observable-only and cannot alter hook continuation.
    }
    return { status: "ambiguous-active-change" };
  } catch {
    return { status: "resolution-failed" };
  }
}

async function persistResultEnvelope({
  input,
  workspace,
  project = projectPhaseCompletion,
  log = console.error,
  activeChangeResolution,
}) {
  try {
    const candidate = await resolveCandidateEnvelope(input);

    if (!candidate) {
      return;
    }

    const canonicalAgent = resolveCanonicalAgent(resolveAgentName(input));
    const statePhaseKey = derivePhaseKey(canonicalAgent);

    if (!statePhaseKey) {
      return;
    }

    const validation = validateEnvelope(candidate, {
      phase: canonicalAgent,
    });

    if (!validation.valid) {
      return;
    }

    const resolution = activeChangeResolution || await resolveActiveChange({ input, workspace });
    const activeChange = resolution.activeChange;

    if (!activeChange) {
      return;
    }

    const projection = await project({
      changePath: activeChange.changePath,
      phase: statePhaseKey,
      ...(resolution.expectedRevision !== undefined ? { expectedRevision: resolution.expectedRevision } : {}),
      envelope: candidate,
    });
    if (!projection?.ok) {
      logProjectionFailure(new Error(`${projection?.outcome || "projection-failed"}: ${projection?.error || "unknown error"}`), log);
    }
  } catch (error) {
    // Fully fail-safe: envelope persistence must never affect SubagentStop's
    // existing skill_resolution behavior or exit status.
    logProjectionFailure(error, log);
  }
}

/**
 * Estimates a token count for a dispatch result payload using the same
 * ~4-bytes/token heuristic as `estimateTokens` in `pre-tool-use.js`
 * (REQ-hooks-001 / design "Estimate over UTF-8 byte length"). `payload` is
 * used as-is when it is already a string, else JSON-serialized. A payload
 * that cannot be serialized (e.g. a circular structure) propagates its error
 * to the caller, which is expected to be wrapped in persistPhaseCost's own
 * fail-safe boundary.
 */
function estimateResultTokens(payload) {
  const str = typeof payload === "string" ? payload : JSON.stringify(payload) ?? "";

  return Math.round(Buffer.byteLength(str, "utf8") / 4);
}

/**
 * Resolves the dispatch's status for a phase-cost record: a valid
 * json:result-envelope fence's `status` field, else the top-level
 * `input.status`, else `"unknown"` (REQ-hooks-001 / design "Payload/status
 * resolution").
 */
async function resolveDispatchStatus(input) {
  const candidate = await resolveCandidateEnvelope(input);

  if (candidate) {
    const canonicalAgent = resolveCanonicalAgent(resolveAgentName(input));

    const validation = validateEnvelope(candidate, {
      phase: canonicalAgent,
    });

    if (validation.valid && typeof candidate.status === "string") {
      return candidate.status;
    }

    if (
      canonicalAgent === "sdd-spec" &&
      candidate.status === "success"
    ) {
      return "blocked";
    }
  }

  if (typeof input?.status === "string" && input.status.trim()) {
    return input.status;
  }

  return "unknown";
}

function getValidInt(val) {
  if (typeof val === "number" && Number.isInteger(val) && val >= 0) {
    return val;
  }
  return undefined;
}

function getNestedValue(obj, pathStr) {
  const parts = pathStr.split(".");
  let current = obj;
  for (const part of parts) {
    if (current === null || typeof current !== "object") {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function resolveIntField(input, paths) {
  for (const p of paths) {
    const val = getNestedValue(input, p);
    const num = getValidInt(val);
    if (num !== undefined) {
      return num;
    }
  }
  return undefined;
}

function resolveSegmentField(input, paths) {
  for (const p of paths) {
    const val = getNestedValue(input, p);
    if (typeof val === "string") {
      return val;
    }
  }
  return undefined;
}

const MAX_CODEX_TOKEN_COUNT = 1_000_000_000_000;
const CODEX_TOKEN_FIELDS = [
  "input_tokens",
  "cached_input_tokens",
  "output_tokens",
  "reasoning_output_tokens",
  "total_tokens",
];

function getValidCodexTokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_CODEX_TOKEN_COUNT
    ? value
    : undefined;
}

function resolveCodexTokenCountEvent(event) {
  const tokenEvent = event?.type === "event_msg" && event.payload?.type === "token_count"
    ? event.payload
    : event?.type === "token_count"
      ? event
      : undefined;
  const info = tokenEvent?.info;

  if (!info || typeof info !== "object" || Array.isArray(info)) {
    return undefined;
  }

  const usage = info.last_token_usage || info.total_token_usage;
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) {
    return undefined;
  }

  const normalized = {};
  const presence = {};
  for (const field of CODEX_TOKEN_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(usage, field)) {
      presence[field] = false;
      continue;
    }
    const value = getValidCodexTokenCount(usage[field]);
    if (value === undefined) {
      return undefined;
    }
    normalized[field] = value;
    presence[field] = true;
  }

  if (!presence.input_tokens || !presence.output_tokens) {
    return undefined;
  }

  return { ...normalized, presence, source: "codex-token-count" };
}

function resolveCodexTokenCountUsage(input) {
  for (const candidate of [input, input?.event, input?.event_msg]) {
    const usage = resolveCodexTokenCountEvent(candidate);
    if (usage) {
      return usage;
    }
  }
  return undefined;
}

function parseCodexTokenCountTranscript(content) {
  const lines = String(content).split(/\r?\n/);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (!lines[index].trim()) {
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(lines[index]);
    } catch {
      continue;
    }
    const usage = resolveCodexTokenCountUsage(parsed);
    if (usage) {
      return usage;
    }
  }
  return undefined;
}

async function readCodexTokenCountTranscript(transcriptPath) {
  if (typeof transcriptPath !== "string" || !transcriptPath) {
    return undefined;
  }
  const { cleaned, ok } = validatePath(transcriptPath);
  if (!ok) {
    return undefined;
  }
  try {
    const content = await fs.readFile(cleaned, "utf8");
    return parseCodexTokenCountTranscript(content);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EACCES") {
      return undefined;
    }
    throw error;
  }
}

async function resolveCodexTokenCountUsageAsync(input, workspace) {
  const direct = resolveCodexTokenCountUsage(input);
  if (direct) {
    return direct;
  }

  const paths = [];
  const transcriptPath = resolveTranscriptPath(input);
  if (transcriptPath) {
    paths.push(transcriptPath);
  }
  const rootTranscriptPath = process.env.OSPEC_CODEX_EVENTS_PATH;
  const expectedRoot = typeof workspace === "string" && workspace
    ? path.resolve(workspace, ".eval-capture", "codex-events.jsonl")
    : "";
  if (rootTranscriptPath && process.env.OSPEC_BENCHMARK_RUN_ID && expectedRoot && path.resolve(rootTranscriptPath) === expectedRoot) {
    paths.push(rootTranscriptPath);
  }

  for (const candidate of [...new Set(paths)]) {
    const usage = await readCodexTokenCountTranscript(candidate);
    if (usage) {
      return usage;
    }
  }
  return undefined;
}

function normalizeDispatchCostContext(input, tokenUsage = resolveCodexTokenCountUsage(input)) {
  // prompt
  let prompt = resolveIntField(input, [
    "telemetry.estimated_prompt_tokens",
    "estimated_prompt_tokens",
    "usage.prompt_tokens"
  ]);
  if (prompt === undefined && tokenUsage?.input_tokens !== undefined) {
    prompt = tokenUsage.input_tokens;
  }
  if (prompt === undefined) {
    const segment = resolveSegmentField(input, ["telemetry.prompt", "prompt"]);
    prompt = segment !== undefined ? Math.ceil(Buffer.byteLength(segment, "utf8") / 4) : 0;
  }

  // artifact
  let artifact = resolveIntField(input, [
    "telemetry.estimated_artifact_tokens",
    "estimated_artifact_tokens",
    "usage.artifact_tokens"
  ]);
  if (artifact === undefined) {
    const segment = resolveSegmentField(input, ["telemetry.artifact", "artifact"]);
    artifact = segment !== undefined ? Math.ceil(Buffer.byteLength(segment, "utf8") / 4) : 0;
  }

  // tool_output
  let tool_output = resolveIntField(input, [
    "telemetry.estimated_tool_output_tokens",
    "estimated_tool_output_tokens",
    "usage.tool_output_tokens"
  ]);
  if (tool_output === undefined) {
    const segment = resolveSegmentField(input, ["telemetry.tool_output", "tool_output"]);
    tool_output = segment !== undefined ? Math.ceil(Buffer.byteLength(segment, "utf8") / 4) : 0;
  }

  // output
  let output = resolveIntField(input, [
    "telemetry.estimated_output_tokens",
    "estimated_output_tokens",
    "usage.output_tokens"
  ]);
  if (output === undefined && tokenUsage?.output_tokens !== undefined) {
    output = tokenUsage.output_tokens;
  }
  if (output === undefined) {
    let segment = resolveSegmentField(input, ["telemetry.output"]);
    if (segment === undefined) {
      const payload = resolveResultPayload(input);
      if (payload !== undefined) {
        segment = typeof payload === "string" ? payload : (JSON.stringify(payload) ?? "");
      }
    }
    output = segment !== undefined ? Math.ceil(Buffer.byteLength(segment, "utf8") / 4) : 0;
  }

  // duration_ms
  let duration_ms = resolveIntField(input, ["telemetry.duration_ms", "duration_ms"]);
  if (duration_ms === undefined) {
    duration_ms = 0;
  }

  return {
    prompt,
    artifact,
    tool_output,
    output,
    duration_ms
  };
}

function resolveCostFieldPresence(input, tokenUsage = resolveCodexTokenCountUsage(input)) {
  const presence = {
    prompt: resolveIntField(input, [
      "telemetry.estimated_prompt_tokens",
      "estimated_prompt_tokens",
      "usage.prompt_tokens",
    ]) !== undefined || resolveSegmentField(input, ["telemetry.prompt", "prompt"]) !== undefined || tokenUsage?.input_tokens !== undefined,
    artifact: resolveIntField(input, [
      "telemetry.estimated_artifact_tokens",
      "estimated_artifact_tokens",
      "usage.artifact_tokens",
    ]) !== undefined || resolveSegmentField(input, ["telemetry.artifact", "artifact"]) !== undefined,
    tool_output: resolveIntField(input, [
      "telemetry.estimated_tool_output_tokens",
      "estimated_tool_output_tokens",
      "usage.tool_output_tokens",
    ]) !== undefined || resolveSegmentField(input, ["telemetry.tool_output", "tool_output"]) !== undefined,
    output: resolveIntField(input, [
      "telemetry.estimated_output_tokens",
      "estimated_output_tokens",
      "usage.output_tokens",
    ]) !== undefined || resolveSegmentField(input, ["telemetry.output"]) !== undefined || resolveResultPayload(input) !== undefined || tokenUsage?.output_tokens !== undefined,
    duration_ms: resolveIntField(input, ["telemetry.duration_ms", "duration_ms"]) !== undefined,
  };
  return presence;
}

function phaseCostDiagnostic({ phase, reason, input }) {
  return {
    status: "skipped",
    reason,
    phase: phase || null,
    field_presence: resolveCostFieldPresence(input),
  };
}

/**
 * Appends one estimated-cost JSONL record for this dispatch to
 * `.ospec/session/{change}/phase-costs.jsonl` (REQ-hooks-001), mirroring the
 * fail-safe boundary and active-change resolution already used by
 * persistResultEnvelope. Any failure (non-"sdd-" agent, no active change,
 * estimation error, write/lock error) silently no-ops without throwing and
 * without affecting the hook's stdout.
 */
async function persistPhaseCost({ input, workspace, activeChangeResolution }) {
  const canonicalAgentPhase = resolveCanonicalAgent(resolveAgentName(input));
  const statePhaseKey = canonicalAgentPhase === UNRESOLVED
    ? ""
    : derivePhaseKey(canonicalAgentPhase);
  try {
    if (!statePhaseKey) {
      return phaseCostDiagnostic({ phase: null, reason: "unsupported-agent", input });
    }

    const resolution = activeChangeResolution || await resolveActiveChange({ input, workspace });
    const activeChange = resolution.activeChange;

    if (!activeChange) {
      return phaseCostDiagnostic({
        phase: statePhaseKey,
        reason: resolution.status === "ambiguous-active-change"
          ? "ambiguous-active-change"
          : "no-active-change",
        input,
      });
    }

    const tokenUsage = await resolveCodexTokenCountUsageAsync(input, workspace);
    const ctx = normalizeDispatchCostContext(input, tokenUsage);
    const status = await resolveDispatchStatus(input);
    const model_tier = resolveModelTier(canonicalAgentPhase, path.resolve(__dirname, "../.."));
    const field_presence = resolveCostFieldPresence(input, tokenUsage);
    const record = {
      phase: statePhaseKey,
      agent: canonicalAgentPhase,
      estimated_prompt_tokens: ctx.prompt,
      estimated_artifact_tokens: ctx.artifact,
      estimated_tool_output_tokens: ctx.tool_output,
      estimated_output_tokens: ctx.output,
      duration_ms: ctx.duration_ms,
      model_tier,
      status,
      ts: new Date().toISOString(),
    };
    record.host_binding = await resolveHostBinding(input, workspace, process.env, record);
    const fallback = Object.values(field_presence).some((present) => !present);
    record.cost_observability = {
      reason: tokenUsage
        ? "codex-token-count-observed"
        : fallback
          ? "cost-fields-unavailable"
          : "cost-fields-observed",
      field_presence,
      ...(tokenUsage ? { token_count_presence: tokenUsage.presence } : {}),
      host_binding_status: record.host_binding.status,
    };

    await appendPhaseCost({
      workspace,
      changeName: activeChange.directoryName,
      record,
    });
    return {
      status: "recorded",
      reason: record.cost_observability.reason,
      phase: statePhaseKey,
      field_presence,
      host_binding_status: record.host_binding.status,
    };
  } catch (err) {
    // Fully fail-safe: phase-cost recording must never affect SubagentStop's
    // existing skill_resolution behavior or exit status.
    return phaseCostDiagnostic({ phase: statePhaseKey, reason: "fail-safe-error", input });
  }
}

function readChangeClassification(content) {
  const match = String(content || "").match(/^classification:\s*([^\s#]+)/m);
  return match ? match[1].trim().toLowerCase() : "unknown-classification";
}

/**
 * Envelope CX0 `unavailable` runtime-derived con código de razón estable
 * (REQ-context-measurement-007): sin valor, sin ceros evidenciales.
 * @param {"host-field-unavailable"|"incompatible-components"} reasonCode código estable de degradación
 */
function unavailableDerivedObservation(reasonCode) {
  return {
    status: "unavailable",
    source: "runtime-derived",
    coverage: { state: "unavailable", observed: 0, expected: 0, ratio: 0 },
    reason_code: reasonCode,
  };
}

/**
 * Envelope CX0 `available` runtime-derived para un componente observado
 * (unique_context ← componente uncached; duplicated_context ← componente cached).
 * @param {number} value valor del componente
 */
function derivedObservation(value) {
  return {
    status: "available",
    value,
    unit: "count",
    source: "runtime-derived",
    coverage: { state: "complete", observed: 1, expected: 1, ratio: 1 },
  };
}

function contextMetricObservations(input, tokenUsage, ctx) {
  const usage = tokenUsage?.usage || tokenUsage || {};
  const inputTokens = Number.isSafeInteger(usage.input_tokens) ? usage.input_tokens : undefined;
  const cached = Number.isSafeInteger(usage.cached_input_tokens) ? usage.cached_input_tokens : undefined;
  // REQ-context-measurement-007: uncached = input - cached bajo
  // uncached-input/v1; disponible solo si ambos presentes y cached <= input.
  // cached > input (varianza semántica de endpoints) → incompatible-components
  // en vez de inventar negativos; contador faltante → host-field-unavailable.
  const uncached = inputTokens !== undefined && cached !== undefined
    ? cached <= inputTokens
      ? {
          status: "available",
          value: inputTokens - cached,
          unit: "count",
          source: "runtime-derived",
          coverage: { state: "complete", observed: 2, expected: 2, ratio: 1 },
          formula_version: "uncached-input/v1",
        }
      : unavailableDerivedObservation("incompatible-components")
    : unavailableDerivedObservation("host-field-unavailable");
  // Los valores explícitos de context_measurement del host conservan
  // precedencia; en su ausencia las componentes se emiten como envelopes.
  const explicitUnique = input?.context_measurement?.unique_context;
  const explicitDuplicated = input?.context_measurement?.duplicated_context;
  return {
    input_tokens: inputTokens,
    cached_input_tokens: cached,
    uncached_input_tokens: uncached,
    output_tokens: Number.isSafeInteger(usage.output_tokens) ? usage.output_tokens : undefined,
    artifact_reads: input?.context_measurement?.artifact_reads,
    artifact_writes: input?.context_measurement?.artifact_writes,
    tool_output_tokens: Number.isSafeInteger(input?.context_measurement?.tool_output_tokens) ? input.context_measurement.tool_output_tokens : undefined,
    unique_context: explicitUnique !== undefined
      ? explicitUnique
      : uncached.status === "available"
        ? derivedObservation(uncached.value)
        : unavailableDerivedObservation(uncached.reason_code),
    duplicated_context: explicitDuplicated !== undefined
      ? explicitDuplicated
      : cached !== undefined
        ? derivedObservation(cached)
        : unavailableDerivedObservation("host-field-unavailable"),
    // Legacy estimated values are deliberately not copied as observed input.
    // `ctx` is retained to document that the old O1 lane was considered but
    // was not promoted to CX0 evidence.
    legacy_o1_present: Boolean(ctx),
  };
}

/**
 * Valida un marcador de entorno no vacío (solo strings con contenido).
 * @param {unknown} value valor de process.env / env inyectado
 */
function isNonEmptyEnvMarker(value) {
  return typeof value === "string" && value.length > 0;
}

/**
 * Resuelve la dimensión `host` del registro CX0 por precedencia de lo
 * explícito a lo inferido (ADR-002, REQ-context-measurement-008):
 * (1) input.host explícito válido; (2) OSPEC_TARGET=codex; (3)
 * OSPEC_TARGET=claude; (4) CLAUDE_PLUGIN_ROOT no vacío; (5) firma de
 * transcripción (type assistant + message objeto en la ventana leída);
 * (6) unknown-host. OSPEC_PLUGIN_ROOT NO es señal: el launcher lo inyecta
 * en todos los hosts.
 * @param {object} input dispatch crudo del host
 * @param {NodeJS.ProcessEnv} env entorno inyectado (default process.env)
 * @param {{isClaudeTranscript?: boolean}|undefined} claudeTelemetry resultado del tail-read
 * @returns {string} dimensión host
 */
function resolveContextHost(input, env, claudeTelemetry) {
  if (typeof input?.host === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(input.host)) {
    return input.host.toLowerCase();
  }
  if (env?.OSPEC_TARGET === "codex") return "codex";
  if (env?.OSPEC_TARGET === "claude") return "claude";
  if (isNonEmptyEnvMarker(env?.CLAUDE_PLUGIN_ROOT)) return "claude";
  if (claudeTelemetry?.isClaudeTranscript) return "claude";
  return "unknown-host";
}

/**
 * Emits the additive CX0 lane after O1.  It owns a separate fail-safe boundary
 * so host parsing, normalization, or durable writes cannot change the hook
 * result, routing, authority, or the legacy phase-cost stream.
 * REQ-hooks-018: compone `tokenUsage = codex || claude` (Codex primero, byte a
 * byte; extractor Claude solo en cortocircuito, de modo que un solo tail-read
 * alimenta uso + firma). REQ-context-measurement-008: host por precedencia
 * ADR-002 con `env` inyectable.
 */
async function persistContextMeasurement({
  input,
  workspace,
  append = appendContextMeasurement,
  env = process.env,
  activeChangeResolution,
}) {
  const canonicalAgent = resolveCanonicalAgent(resolveAgentName(input));
  const phase = derivePhaseKey(canonicalAgent);
  try {
    if (!phase) return { status: "skipped", reason: "unsupported-agent" };
    const resolution = activeChangeResolution || await resolveActiveChange({ input, workspace });
    const activeChange = resolution.activeChange;
    if (!activeChange) {
      return {
        status: "skipped",
        reason: resolution.status === "ambiguous-active-change"
          ? "ambiguous-active-change"
          : "no-active-change",
        phase,
      };
    }
    const codexUsage = await resolveCodexTokenCountUsageAsync(input, workspace);
    const claudeTelemetry = codexUsage ? undefined : await extractClaudeTelemetry(input);
    const tokenUsage = codexUsage || claudeTelemetry?.usage;
    const ctx = normalizeDispatchCostContext(input, tokenUsage);
    const host = resolveContextHost(input, env, claudeTelemetry);
    const record = normalizeContextMeasurement({
      observed_at: new Date().toISOString(),
      candidate_id: input?.candidate_id,
      dimensions: {
        phase,
        classification: readChangeClassification(activeChange.content),
        profile: typeof input?.profile === "string" ? input.profile : "unknown-profile",
        host,
      },
      observations: contextMetricObservations(input, tokenUsage, ctx),
    });
    const validation = validateContextMeasurement(record);
    if (!validation.valid) return { status: "skipped", reason: "invalid-normalized-record", phase };
    await append({ workspace, changeName: activeChange.directoryName, record });
    return { status: "recorded", phase, change: activeChange.directoryName, fallback: record.fallback.reason_code };
  } catch {
    return { status: "skipped", reason: "fail-safe-error", phase: phase || null };
  }
}

function resolveAgentName(input) {
  for (const candidate of [
    input?.agent_type,
    input?.agent_name,
    input?.agent,
    input?.agent_id,
  ]) {
    if (!candidate) {
      continue;
    }
    const canonicalName = String(candidate).trim();
    if (canonicalName) {
      return canonicalName;
    }
  }
  return "unknown";
}

function resolveTimestamp(input, now) {
  const timestamp =
    typeof input?.timestamp === "string" ? input.timestamp.trim() : "";

  return timestamp || now().toISOString();
}

// The text of the last assistant message of a JSONL transcript: Claude Code
// writes {type: "assistant", message: {role, content}}, Codex
// {payload: {role, content}}.
function lastAssistantText(content) {
  const lines = content.split(/\r?\n/).filter((line) => line.trim());
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const entry = parseJsonText(lines[index]);
    const message = entry && (entry.message || entry.payload);
    if (!message || message.role !== "assistant") continue;
    if (typeof message.content === "string") return message.content;
    if (!Array.isArray(message.content)) continue;
    const text = message.content.filter((block) => typeof block?.text === "string").map((block) => block.text).join("\n");
    if (text) return text;
  }
  return null;
}

/**
 * OSP-029 step 2 (REQ-hooks-027): when review-trust or review-correction ends
 * with a result that carries a request_digest, writes its receipt under
 * .ospec/review-receipts/ for ospec review record and validate. The result
 * comes from `last_assistant_message` when the host passes it (#415: Claude
 * Code fires SubagentStop before the transcript holds the final message, so
 * the transcript is then never read), else from the input's result fields,
 * else from the last assistant message of the subagent's own transcript
 * (`agent_transcript_path`): in Claude Code `transcript_path` is the main
 * session's, whose text the main agent writes.
 * Fail-safe: a failure writes nothing and never alters the hook's output.
 */
async function persistReviewReceipt({ input, workspace, now }) {
  try {
    const agent = resolveCanonicalAgent(resolveAgentName(input));
    if (!Object.hasOwn(RESULT_LISTS, agent)) return null;
    let result = null;
    if (typeof input?.last_assistant_message === "string") {
      result = findReviewResult(input.last_assistant_message, agent);
    } else {
      for (const field of RESULT_FIELDS) {
        result = findReviewResult(input?.[field], agent);
        if (result) break;
      }
      if (!result) {
        const { cleaned, ok } = validatePath(input?.agent_transcript_path);
        if (!ok) return null;
        result = findReviewResult(lastAssistantText(await fs.readFile(cleaned, "utf8")), agent);
      }
    }
    if (!result) return null;
    const receipt = buildReceipt({ agent, result, recordedAt: resolveTimestamp(input, now) });
    const file = receiptPath(workspace, receipt.request_digest);
    mkdirOspec(path.dirname(file));
    await writeFileAtomic(file, `${JSON.stringify(receipt, null, 2)}\n`);
    return receipt;
  } catch {
    return null;
  }
}

// A background result may arrive after the active SDD change was replaced.
// Use the same resolver for both observations, independent of review receipts.
async function changeIdentity(resolution) {
  const change = resolution.activeChange;
  if (!change) return null;
  try {
    const stat = await fs.lstat(change.changePath, { bigint: true });
    if (!stat.isDirectory()) return null;
    return crypto.createHash("sha256").update(JSON.stringify([
      change.directoryName, change.content, String(stat.dev), String(stat.ino), String(stat.birthtimeNs),
    ])).digest("hex");
  } catch { return null; }
}

async function runSubagentStop({
  input = {},
  fallbackCwd = process.cwd(),
  mode,
  now = () => new Date(),
} = {}) {
  const workspace = resolveWorkspaceCwd(input.cwd, fallbackCwd);
  let activeChangeResolution = await resolveActiveChange({ input, workspace, mode, now });
  if (Object.hasOwn(input, "opencode_change") &&
      (!input.opencode_change || input.opencode_change !== await changeIdentity(activeChangeResolution))) {
    activeChangeResolution = { status: "no-active-change" };
  }

  // REQ-hooks-001: attempt the strict result-envelope fence extract/validate/
  // persist step BEFORE the existing skill_resolution evaluation below. This
  // is a pure side effect (state.yaml write) and never alters this function's
  // return value or the hook's stdout.
  await persistResultEnvelope({ input, workspace, activeChangeResolution });

  // REQ-hooks-001: per-dispatch phase-cost recording. Same fail-safe/ordering
  // contract as persistResultEnvelope above — pure side effect, never alters
  // this function's return value or the hook's stdout.
  await persistPhaseCost({ input, workspace, activeChangeResolution });

  // CX0 is intentionally post-O1 and independently fail-safe.  Its return
  // value is diagnostic-only and never participates in the hook's stdout.
  await persistContextMeasurement({ input, workspace, activeChangeResolution });

  // REQ-hooks-027: receipt of a trust review result, fail-safe like the above.
  await persistReviewReceipt({ input, workspace, now });

  const resolution = await resolveSkillResolution(input);

  if (!isDegradedResolution(resolution)) {
    return {
      status: "skipped",
      reason: resolution ? "healthy-resolution" : "resolution-unavailable",
    };
  }

  const event = {
    timestamp: resolveTimestamp(input, now),
    agent: resolveAgentName(input),
    skill_resolution: resolution,
    action: "refresh-registry-next-delegation",
  };

  const store = await createArtifactStoreFromConfig({ mode, workspace });
  await store.appendRuntimeEvent(event);

  return {
    status: "warning-recorded",
    path: EVENT_RELATIVE_PATH,
    event,
  };
}

async function readJsonInput(stream = process.stdin) {
  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const input = Buffer.concat(chunks).toString("utf8").trim();
  if (!input) {
    return {};
  }
  try {
    return JSON.parse(input);
  } catch {
    // Invalid host input has no safe projection path; preserve the hook's
    // fail-safe continuation rather than letting parsing throw at the boundary.
    return {};
  }
}

async function main() {
  try {
    const input = await readJsonInput();
    if (input?.opencode_snapshot === true) {
      const workspace = resolveWorkspaceCwd(input.cwd, process.cwd());
      const change = await changeIdentity(await resolveActiveChange({ input, workspace }));
      process.stdout.write(JSON.stringify({ change }));
      return;
    }
    const result = await runSubagentStop({ input });

    process.stdout.write(
      `${JSON.stringify(
        result.status === "warning-recorded"
          ? {
              continue: true,
              systemMessage:
                "Subagent skill resolution degraded; refresh the skill registry before the next delegation.",
            }
          : { continue: true },
      )}\n`,
    );
  } catch (error) {
    process.stdout.write(
      `${JSON.stringify({
        continue: true,
        systemMessage: `SubagentStop observability failed: ${error.message}`,
      })}\n`,
    );
  }
}

if (require.main === module) {
  void main();
}

module.exports = {
  EVENT_RELATIVE_PATH,
  estimateResultTokens,
  findEnvelopeInInput,
  findEnvelopeInTranscript,
  findResolutionInInput,
  findResolutionInJsonLines,
  findResolutionInTranscript,
  findStructuredResolution,
  findTextResolution,
  isDegradedResolution,
  persistPhaseCost,
  persistContextMeasurement,
  persistReviewReceipt,
  contextMetricObservations,
  resolveCostFieldPresence,
  persistResultEnvelope,
  resolveDispatchStatus,
  resolveHostBinding,
  resolveActiveChange,
  runSubagentStop,
  normalizeDispatchCostContext,
  parseCodexTokenCountTranscript,
  resolveCodexTokenCountUsage,
};
