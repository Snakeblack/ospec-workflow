"use strict";

// Shape checks only. The CLI still checks the candidate, coverage and verdict.
function validReport(role, text) {
  const worker = role === "idd-worker";
  const required = worker ? ["status", "next", "files", "risks"]
    : ["kind", "ambiguity", "paths", "cites", "open facts", "out of scope"];
  const fields = new Map();
  let current;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^(?:[-+*]|\d+[.)]|#{1,6})\s+/, "")
      .replace(/[*_`]+/g, (marks, index, input) =>
        index && /\w/.test(input[index - 1]) && /\w/.test(input[index + marks.length] || "") ? marks : "").replace(/\s+/g, " ").trim();
    const [label, ...rest] = line.split(":");
    const key = label.trim().toLowerCase();
    if (required.includes(key)) {
      if (fields.has(key)) return false;
      current = key;
      fields.set(key, rest.join(":").trim());
    } else if (current && !fields.get(current)) {
      fields.set(current, line);
    }
  }
  return required.every(key => fields.get(key)) && (worker
    ? /^(built|review|gate|stuck)$/.test(fields.get("status"))
    : /^(bug|feature|refactor|docs)(?:$|[\s,.:;—-])/.test(fields.get("kind")));
}

const nonempty = value => typeof value === "string" && value.trim().length > 0;
const citation = value => nonempty(value) && /^.+:[1-9]\d*(?:-[1-9]\d*)?$/.test(value);
const list = (value, valid) => Array.isArray(value) && value.length > 0 && value.every(valid);

function validReview(role, result) {
  if (role === "review-change") {
    const { validateRouterDecision } = require("./review-dimensions.js");
    return result?.status === "success" && Array.isArray(result.artifacts) && !result.artifacts.length &&
      ["executive_summary", "next_recommended", "risks", "skill_resolution"].every(key => nonempty(result[key])) &&
      validateRouterDecision(result.decision).valid && !Object.hasOwn(result.decision, "resolution");
  }
  // IDD checks identity, cited lines, coverage and the frozen finding IDs.
  if (!nonempty(result?.request_digest) || !/^sha256:[a-f0-9]{64}$/.test(result.request_digest) ||
      !list(result.reviewed, entry => nonempty(entry?.path) && list(entry.cites, citation))) return false;
  if (role === "review-correction") {
    return list(result.outcomes, item => nonempty(item?.id) && ["resolved", "unresolved"].includes(item.status)) &&
      typeof result.regression?.detected === "boolean" && list(result.regression.evidence, value => nonempty(value) && value.length <= 500) &&
      (result.follow_ups === undefined || (Array.isArray(result.follow_ups) && result.follow_ups.every(item =>
        ["trust", "runtime", "evolution", "efficiency"].includes(item?.owner) && nonempty(item.summary) && item.summary.length <= 500)));
  }
  return Array.isArray(result.findings) && result.findings.every(item =>
    ["BLOCKER", "CRITICAL", "WARNING", "SUGGESTION"].includes(item?.severity) &&
    nonempty(item.summary) && item.summary.length <= 1000 &&
    nonempty(item.acceptance_criteria) && item.acceptance_criteria.length <= 1000 &&
    (!["BLOCKER", "CRITICAL"].includes(item.severity) || citation(item.location)));
}

// Only these codes cross the host boundary. Neither stdout nor a provider's
// diagnostic belongs in an outcome. A missing observation differs from "".
const STAGES = ["setup", "profile", "input", "executable", "preflight", "catalog", "launch", "execution", "installation", "result", "registration"];
const PROCESSES = ["not-started", "running", "completed", "failed", "timed-out", "denied"];
const CAUSES = ["permission-denied", "sandbox", "stdin", "catalog-unavailable", "authentication", "connectivity",
  "model-unavailable", "unsupported-effort", "spawn", "timeout", "installation-removed", "interrupted"];

function resultOf(role, output) {
  if (typeof output !== "string") return "unknown";
  const text = output.trim();
  if (!text) return "absent";
  if (["idd-explorer", "idd-worker"].includes(role)) return validReport(role, text) ? "complete" : "invalid";
  if (!["review-change", "review-trust", "review-correction", "review-efficiency", "review-runtime", "review-evolution"].includes(role)) return "unknown";
  let result;
  try {
    result = JSON.parse(text);
  } catch {
    return "invalid";
  }
  return validReview(role, result) ? "complete" : "invalid";
}

// A host can describe a process and the shape of its output. Only IDD can
// supply the evidence for the current candidate, independently of either.
function delegationOutcome({ stage, process, exit_code, cause, role, output, partial } = {}, state) {
  const result = partial === true ? "incomplete" : resultOf(role, output);
  const failure = { incomplete: "partial-coverage", absent: "empty-result", invalid: "malformed-result" };
  const exit = Number.isInteger(exit_code) ? (exit_code === 0 ? "completed" : "failed") : "unknown";
  return {
    stage: STAGES.includes(stage) ? stage : "unknown",
    process: PROCESSES.includes(process) ? process : exit,
    cause: CAUSES.includes(cause) ? cause : failure[result] ?? "unknown",
    result,
    evidence: state ? reviewEvidence(state) : "unknown",
  };
}

// Read the validated idd-state/v1 without migrating it. A running lens
// marks a request. Only the host sees the process. Old approvals survive
// in the history even after a successor or an advisory correction starts.
function reviewEvidence(state) {
  const { currentReview, advisoryCorrection, reviewedTree } = require("./idd-review.js");
  const current = currentReview(state);
  const obligation = state.obligations.find(entry => entry.id === "trust-review");
  if (!current || !obligation || obligation.status === "withdrawn") return "unknown";
  const advisory = advisoryCorrection(state, current);
  if (obligation.status === "pending") {
    const failed = advisory?.status === "failed" ||
      (Array.isArray(current.validation_history) && current.validation_history.at(-1)?.result === "failed");
    return failed ? "rejected" : "pending";
  }
  if (obligation.status !== "satisfied" || current.status !== "approved" || !current.current_candidate) return "unknown";
  const tree = reviewedTree(state);
  const recorded = tree && current.current_candidate_id && state.evidence.some(entry =>
    obligation.evidence.includes(entry.id) && entry.obligation === "trust-review" && entry.kind === "frozen-review" &&
    entry.detail?.lineage_id === current.lineage_id && entry.detail.candidate_id === current.current_candidate_id &&
    entry.detail.findings_digest === current.findings_digest &&
    entry.detail.candidate_tree === tree);
  return recorded ? "recorded" : "unknown";
}

function prelaunchFailure({ stage, process, result, cause }, { exit_code, output }) {
  return ["not-started", "denied"].includes(process) &&
    STAGES.indexOf(stage) >= 0 && STAGES.indexOf(stage) <= STAGES.indexOf("launch") &&
    exit_code === undefined && output === undefined && result === "unknown" &&
    !["interrupted", "installation-removed", "timeout"].includes(cause);
}

// Host observations live for one read. In particular, a pending lens says
// nothing about whether an earlier session actually launched its reviewer.
function reconcileDelegation(state, observation, workspace) {
  const { role, change, exclusive, first_dispatch, authorized, request_digest, output, exit_code } = observation;
  const review = role === "review-trust" || role === "review-correction";
  const outcome = delegationOutcome(observation, review ? state : null);
  const { stage, process, result, evidence } = outcome;
  const blocked = { action: "blocked", ...outcome };
  if (exclusive !== true || outcome.cause === "timeout" ||
      (observation.process !== undefined && observation.process !== process) ||
      (observation.partial !== undefined && typeof observation.partial !== "boolean") ||
      (state && (change !== state.change || state.status !== "open" ||
      state.pause_reason || state.gates.some(gate => gate.status === "open")))) return blocked;
  const prelaunch = prelaunchFailure(outcome, observation);
  if (role === "idd-explorer" && !state && prelaunch) return { action: "fallback", ...outcome };
  if (!state) return blocked;
  if (role === "idd-worker") {
    if (prelaunch) return { action: "fallback", ...outcome };
    if (["execution", "result"].includes(stage) && ["failed", "completed"].includes(process)) {
      return { action: "inspect-work", ...outcome, paths: workspace.paths(),
        evidence_ids: state.evidence.map(entry => entry.id) };
    }
    return blocked;
  }
  if (!review) return blocked;
  const { incompleteReview, reviewDelegation, recordTrustFindings, validateTrustCorrection } = require("./idd-review.js");
  const request = reviewDelegation(state);
  if (!request || role !== request.role || request_digest !== request.digest || evidence === "unknown" ||
      workspace.tree() !== request.tree) return blocked;
  const receipt = workspace.receiptFor(request.digest);
  if (!request.pending) {
    return evidence === "recorded" || evidence === "rejected" || state.reviews.at(-1).status === "correction-required"
      ? { action: "already-recorded", ...outcome } : blocked;
  }
  if (evidence !== "pending") return blocked;
  if (prelaunch && first_dispatch === true && authorized === true && !receipt && !incompleteReview(state)) {
    return { action: "first-dispatch", ...outcome };
  }
  if (!["result", "registration"].includes(stage) || process !== "completed" || result !== "complete" ||
      (outcome.cause !== "unknown" && !(stage === "registration" && outcome.cause === "interrupted")) ||
      (exit_code !== undefined && exit_code !== 0) || (receipt && receipt.agent !== role)) return blocked;

  // The same pure transition checks coverage, frozen IDs and the receipt.
  // Discard the proposed state. Only the normal locked write can commit it.
  const validate = role === "review-correction";
  const candidate = state.reviews.at(-1).genesis.candidate;
  const lineCount = workspace.lineCounter([request.tree, validate ? candidate.candidate_tree : candidate.base_tree]);
  try {
    const apply = validate ? validateTrustCorrection : recordTrustFindings;
    apply(state, { result: JSON.parse(output), lineCount, receiptFor: () => receipt,
      tree: request.tree, executionId: observation.execution_id });
    return { action: validate ? "validate" : "record", ...outcome };
  } catch (error) {
    if (error.code === "review-refused") return blocked;
    throw error;
  }
}

// Keep host text out of both renderings. Only the result of reconciliation
// can name a permitted action, even when the host claims a first dispatch.
function recoveryDiagnostic(recovery, observation, saved) {
  const { action, stage, process, cause } = recovery;
  const { role, request_digest } = observation;
  const operation = ["idd-worker", "idd-explorer", "review-trust", "review-correction"].includes(role) ? role : "unknown";
  const same = saved && operation === saved.operation && request_digest === saved.request_digest;
  if (same && saved.cause === "partial-coverage" && action === "blocked") return saved;
  const started = prelaunchFailure(recovery, observation) ? "no"
    : ["execution", "installation", "result", "registration"].includes(stage) &&
      ["running", "completed", "failed"].includes(process) ? "yes" : "unknown";
  let blocked = "confirm the role, request, candidate and original result without repeating the operation";
  if (observation.exclusive !== true || cause === "timeout" || process === "timed-out" || process === "running") {
    blocked = "rule out other sessions and outstanding writes, then reconcile the operation and its result before proceeding";
  } else if (started === "no") {
    blocked = "verify the pre-launch failure, current permission and request identity with ospec next --reconcile";
  }
  const conditions = {
    blocked,
    "inspect-work": "inspect local edits against the plan, pending obligations and evidence before continuing",
    fallback: "continue in the main session",
    "first-dispatch": "confirm the same request digest and authorization before the first dispatch",
    record: "record the unchanged reply once on the same candidate",
    validate: "validate the unchanged reply once on the same candidate",
    "already-recorded": "follow the current step without resubmitting",
  };
  const preserved = operation === "idd-worker" ? ["working tree", "IDD evidence and obligations"] : ["no confirmed result"];
  return {
    ...(same ? saved : { preserved }),
    operation, stage, started, cause, pending: !["already-recorded", "fallback"].includes(action),
    resume: conditions[action],
  };
}

module.exports = { delegationOutcome, reconcileDelegation, recoveryDiagnostic };
