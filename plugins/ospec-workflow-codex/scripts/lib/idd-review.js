"use strict";

// The trust review an IDD change needs when it crosses a security boundary
// (openspec/specs/idd/spec.md, REQ-idd-016), on the bounded review lineage of
// review-lineage.js: one frozen candidate, only the `trust` lens, findings
// frozen once, at most one bounded correction validated against the frozen
// IDs. A successor review needs a changed candidate and a change runs at most
// MAX_REVIEWS of them, plus one per review-limit gate the person resolves;
// no other approval is asked (REQ-idd-008). An approved review that froze
// advisory findings and used no correction takes that one bounded correction
// for them (E1.63, #498): it lives in `advisory_corrections` of the change's
// state, beside the lineage, which stays approved and untouched. Pure: the
// CLI reads the trees from git and dispatches the reviewers.

const crypto = require("node:crypto");

const { detectSecret, redactSecrets } = require("../hooks/lib/secret-redact.js");
const { KNOWN_TOKEN_PATTERNS, MARKER_PREFIX, findGenericCredentials } = require("../hooks/lib/secret-scan.js");
const { CHANGE_ROOT, LIVING_DOC_FILE, LIVING_DOC_SECTIONS, userLog, validPartialCoverage } = require("./idd-contract.js");
const { IddRecordError } = require("./idd-record.js");
const { resultDigest } = require("./review-receipt.js");
const {
  applyTargetedValidation,
  beginCorrection,
  beginLens,
  freezeFindings,
  nextLineageAction,
  recordCorrection,
  recordLensResult,
  startQualityReviewLineage,
  terminateLineage,
} = require("./review-lineage.js");

const OBLIGATION = "trust-review";
const LENS = "trust";
const REVIEWER = "review-trust";
const VALIDATOR = "review-correction";
const MAX_REVIEWS = 3;
const LIMIT_GATE = "review-limit";
const TERMINAL = new Set(["approved", "exhausted", "escalated", "invalidated"]);
const BLOCKING = new Set(["BLOCKER", "CRITICAL"]);
const PROJECTION = "idd-tree-diff/v1";
const OUTCOMES = new Set(["resolved", "unresolved"]);
const FOLLOW_UP_OWNERS = new Set(["trust", "runtime", "evolution", "efficiency"]);
// The CLI does not see the reviewer run: it checks what the result cites and
// records that the result was relayed to it, or that the SubagentStop hook
// left a receipt of the same result (OSP-029).
const RELAYED = "relayed";
const RECEIPTED = "subagent-stop";
const CITE = /^(.+):([1-9][0-9]*)(?:-([1-9][0-9]*))?$/;
// E1.37 (#415): each contract names the format limits the CLI enforces
// (checkCoverage below, normalizeFinding, the regression and follow_ups checks
// of review-lineage.js). The CLI never rewrites a result to fit them: that
// would change its digest against the SubagentStop receipt. Once the receipt
// is checked, it only censors the secret forms of the text it keeps
// (censorReviewerText).
const CITES = "cites a non-empty list of strings \"<path>:<line>\" or \"<path>:<start>-<end>\" naming that path, "
  + "with start <= end <= its line count";
const RESULT_CONTRACT = "Return JSON {request_digest, reviewed, findings}: request_digest copied from this request; "
  + `reviewed a list with one {path, cites} entry per path of this request, ${CITES}, of lines read in that path; `
  + "findings a list in the review-judgment contract, each {severity: BLOCKER|CRITICAL|WARNING|SUGGESTION, summary, acceptance_criteria} "
  + "with summary and acceptance_criteria non-empty and at most 1000 characters, each BLOCKER or CRITICAL with a location \"<path>:<line>\".";
const VALIDATION_CONTRACT = "Return JSON {request_digest, reviewed, outcomes, regression, follow_ups}: request_digest copied from this request; "
  + `reviewed a list with one {path, cites} entry per path of this request, ${CITES}, of lines read in that path of the corrected tree; `
  + "outcomes with one {id, status: resolved|unresolved} per finding_ids entry; "
  + "regression {detected: boolean, evidence: a non-empty list of strings of at most 500 characters}; "
  + "follow_ups optional and non-blocking, a list of {owner: trust|runtime|evolution|efficiency, summary} with a summary of at most 500 characters.";

function refuse(code, message) {
  throw new IddRecordError(code, message);
}

function sha256(text) {
  return `sha256:${crypto.createHash("sha256").update(text).digest("hex")}`;
}

// Lineage invariants surface as plain errors: report them as refusals.
function lineageStep(fn) {
  try {
    return fn();
  } catch (error) {
    if (error instanceof IddRecordError) throw error;
    throw new IddRecordError("review-refused", error.message);
  }
}

function requestId(state, operation, lineage) {
  return `${state.change}:${operation}:${lineage.generation}:${lineage.revision}`;
}

function currentReview(state) {
  return (state.reviews || []).at(-1) || null;
}

/** The advisory correction of a review (E1.63), or null: a review takes one. */
function advisoryCorrection(state, lineage) {
  if (!lineage) return null;
  return (state.advisory_corrections || []).find((entry) => entry.lineage_id === lineage.lineage_id) || null;
}

function advisoryIds(lineage) {
  return lineage.findings.filter((finding) => !finding.blocking).map((finding) => finding.id).sort();
}

// An approved review can still take its one correction: it froze advisory
// findings and neither a blocking nor an advisory correction used it.
function advisoryAvailable(state, lineage) {
  return Boolean(lineage) && lineage.status === "approved" && advisoryIds(lineage).length > 0
    && lineage.correction_history.length === 0 && !advisoryCorrection(state, lineage);
}

/**
 * The tree the approval of the current review covers: its candidate, or the
 * tree of its validated advisory correction. For a blocked validation the
 * successor compares against the corrected tree. Null without a review.
 */
function reviewedTree(state) {
  const lineage = currentReview(state);
  if (!lineage) return null;
  const correction = advisoryCorrection(state, lineage);
  return correction && (correction.status === "passed" || incompleteReview(state)) ? correction.candidate_tree : lineage.current_candidate.candidate_tree;
}

// Each review-limit gate the person resolves authorizes one more review.
function allowedReviews(state) {
  return MAX_REVIEWS + state.gates.filter((gate) => gate.id === LIMIT_GATE && gate.status === "resolved").length;
}

function limitReason(state) {
  return `${(state.reviews || []).length} of ${allowedReviews(state)} trust reviews used: ospec check opens the ${LIMIT_GATE} gate, and only the person's answer authorizes one more`;
}

function trustObligation(state) {
  const target = state.obligations.find((entry) => entry.id === OBLIGATION);
  return target && target.status !== "withdrawn" ? target : null;
}

function requireReviewable(state) {
  if (state.status === "closed") refuse("change-closed", `change ${state.change} is closed`);
  if (!trustObligation(state)) refuse("unknown-obligation", `change ${state.change} has no ${OBLIGATION} obligation; derive its signals with ospec signals`);
}

/**
 * The reviewed candidate: the paths the diff changes against the base, a
 * digest of their blobs on both sides and the changed line counts.
 */
/** Digest of what the given paths hold on each side of the diff. */
function candidateDiffHash(paths, baseBlobs, candidateBlobs) {
  return sha256([...paths].sort().map((file) => `${file}\0${baseBlobs.get(file) || "-"}\0${candidateBlobs.get(file) || "-"}\n`).join(""));
}

function buildCandidate({ baseTree, candidateTree, numstat, baseBlobs, candidateBlobs }) {
  const changes = numstat.filter((entry) => entry.path);
  if (changes.length === 0) throw new IddRecordError("review-refused", "nothing to review: the diff is empty");
  const paths = changes.map((entry) => entry.path).sort();
  return {
    projection: PROJECTION,
    base_tree: baseTree,
    candidate_tree: candidateTree,
    paths,
    diff_hash: candidateDiffHash(paths, baseBlobs, candidateBlobs),
    paths_digest: sha256(paths.join("\n")),
    original_changed_lines: changes.reduce((sum, entry) => sum + entry.added + entry.deleted, 0),
    authored_lines: changes.reduce((sum, entry) => sum + entry.added, 0),
  };
}

function withReview(state, lineage) {
  const next = structuredClone(state);
  next.reviews = [...(next.reviews || [])];
  if (next.reviews.length > 0 && next.reviews.at(-1).lineage_id === lineage.lineage_id) next.reviews[next.reviews.length - 1] = lineage;
  else next.reviews.push(lineage);
  return next;
}

/** Digest of the request a result must answer: its lineage, generation, tree and paths. */
function requestDigest(lineage) {
  return sha256(JSON.stringify({
    lineage_id: lineage.lineage_id,
    generation: lineage.generation,
    candidate_tree: lineage.genesis.candidate.candidate_tree,
    paths: [...lineage.genesis.paths],
  }));
}

function correctionPaths(lineage) {
  return [...(lineage.correction_history.at(-1)?.paths || [])];
}

/** Digest of a validation request: the corrected tree, the correction's paths and the frozen IDs. */
function validationDigest(lineage, ids = unresolvedIds(lineage)) {
  return sha256(JSON.stringify({
    lineage_id: lineage.lineage_id,
    generation: lineage.generation,
    operation: "validate",
    candidate_tree: lineage.current_candidate.candidate_tree,
    paths: correctionPaths(lineage),
    finding_ids: ids,
  }));
}

// Where a reader finds the user's literal request and answers (E1.77): the
// log of change.md, only while the document exists and the log holds an
// entry. It stays outside every request digest.
function requestLog(state) {
  if (!state.obligations.some((entry) => entry.id === "living-doc" && entry.status !== "withdrawn")) return null;
  const { request, answers } = userLog(state);
  const entries = answers.length + (request ? 1 : 0);
  if (entries === 0) return null;
  return { request_log: { path: `${CHANGE_ROOT}/${state.change}/${LIVING_DOC_FILE}`, section: LIVING_DOC_SECTIONS[1], entries } };
}

// The request for the read-only validator of the one bounded correction.
function validationRequest(state, lineage) {
  return {
    lineage_id: lineage.lineage_id,
    generation: lineage.generation,
    validator: VALIDATOR,
    finding_ids: unresolvedIds(lineage),
    paths: correctionPaths(lineage),
    ...requestLog(state),
    request_digest: validationDigest(lineage),
    result_contract: VALIDATION_CONTRACT,
  };
}

/** Digest of an advisory validation request: the corrected tree, the correction's paths and the advisory IDs it fixes. */
function advisoryDigest(lineage, correction) {
  return sha256(JSON.stringify({
    lineage_id: lineage.lineage_id,
    generation: lineage.generation,
    operation: "validate-advisory",
    candidate_tree: correction.candidate_tree,
    paths: [...correction.paths],
    finding_ids: [...correction.finding_ids],
  }));
}

// Reconstruct only the latest request, without starting a successor or
// spending a correction. After validation the blocking IDs may be resolved.
function reviewDelegation(state) {
  const lineage = currentReview(state);
  // idd-state/v1 also accepts review summaries without a reconstructible request.
  if (!Array.isArray(lineage?.correction_history) || !lineage.genesis?.candidate?.candidate_tree ||
      !Array.isArray(lineage.genesis.paths)) return null;
  const advisory = advisoryCorrection(state, lineage);
  if (advisory) {
    return { role: VALIDATOR, digest: advisoryDigest(lineage, advisory), tree: advisory.candidate_tree,
      pending: advisory.status === "validating" };
  }
  if (lineage.correction_history.length) {
    const ids = lineage.findings.filter(entry => entry.blocking).map(entry => entry.id);
    return { role: VALIDATOR, digest: validationDigest(lineage, ids), tree: lineage.current_candidate.candidate_tree,
      pending: lineage.status === "validating" };
  }
  return { role: REVIEWER, digest: requestDigest(lineage), tree: lineage.genesis.candidate.candidate_tree,
    pending: lineage.status === "reviewing" };
}

// A review and its one correction have distinct requests. A recovered
// report stays in history but only the outstanding request is blocked.
function incompleteReview(state) {
  if (!state.incomplete_reviews?.length) return null;
  const request = reviewDelegation(state);
  if (!request?.pending) return null;
  const lineage = currentReview(state);
  return state.incomplete_reviews.find(entry => entry.lineage_id === lineage.lineage_id && entry.role === request.role) || null;
}

function recordIncompleteReview(state, { result, executionId, recordedAt }) {
  requireReviewable(state);
  const request = reviewDelegation(state);
  if (!request?.pending || result?.request_digest !== request.digest || result.role !== request.role ||
      trustObligation(state).status !== "pending" || incompleteReview(state)) {
    refuse("review-refused", "partial coverage needs the role and request_digest of a pending request without a prior report");
  }
  if (!validPartialCoverage(result) || Object.keys(result).some(key => !["role", "request_digest", "cause", "verified", "pending"].includes(key))) {
    refuse("review-refused", "partial coverage needs a cause, a verified list and a non-empty pending list, each text one line of up to 500 characters");
  }
  if (executionId !== undefined && (typeof executionId !== "string" || !executionId.trim())) {
    refuse("review-refused", "omit --execution-id when the host supplies none");
  }
  const { lineage_id, generation } = currentReview(state);
  const censor = text => censorReviewerText(text, VALIDATION_LIMIT).text;
  const entry = {
    lineage_id, generation, role: request.role, request_digest: request.digest, candidate_tree: request.tree,
    ...(executionId === undefined ? {} : { execution_digest: sha256(executionId) }),
    cause: censor(result.cause), verified: result.verified.map(censor), pending: result.pending.map(censor), recorded_at: recordedAt,
  };
  const next = structuredClone(state);
  (next.incomplete_reviews ??= []).push(entry);
  return { state: next, evidence: null };
}

// The host supplies the execution identifier separately from the reviewer's
// unmodified reply. A receipt still has to match that reply independently.
function checkRecovery(state, { executionId, tree, result, receiptFor }) {
  const entry = incompleteReview(state);
  if (!entry) {
    if (executionId !== undefined) refuse("review-refused", "no incomplete request awaits recovery");
    return;
  }
  if (state.status !== "open" || state.pause_reason || state.gates.some(gate => gate.status === "open") ||
      typeof executionId !== "string" || sha256(executionId) !== entry.execution_digest ||
      result?.request_digest !== entry.request_digest || tree !== entry.candidate_tree) {
    refuse("review-refused", "recovery requires the same open request, execution and candidate tree");
  }
  const receipt = receiptFor?.(entry.request_digest);
  if (receipt && receipt.agent !== entry.role) refuse("review-refused", "the receipt names a different reviewer");
}

// The request for the read-only validator of an advisory correction. It
// carries the findings, which no blocking lifecycle hands to the validator.
function advisoryRequest(state, lineage, correction) {
  const ids = new Set(correction.finding_ids);
  return {
    lineage_id: lineage.lineage_id,
    generation: lineage.generation,
    validator: VALIDATOR,
    finding_ids: [...correction.finding_ids],
    findings: lineage.findings.filter((finding) => ids.has(finding.id))
      .map(({ id, severity, summary, acceptance_criteria }) => ({ id, severity, summary, acceptance_criteria })),
    paths: [...correction.paths],
    ...requestLog(state),
    request_digest: advisoryDigest(lineage, correction),
    result_contract: VALIDATION_CONTRACT,
  };
}

// A successor whose predecessor ended with unresolved blocking findings hands
// them to the reviewer, who checks them on top of the full review.
function reviewRequest(state, lineage) {
  const request = {
    lineage_id: lineage.lineage_id,
    generation: lineage.generation,
    lens: LENS,
    reviewer: REVIEWER,
    paths: [...lineage.genesis.paths],
    ...requestLog(state),
    request_digest: requestDigest(lineage),
    result_contract: RESULT_CONTRACT,
  };
  const predecessor = (state.reviews || []).find((entry) => entry.lineage_id === lineage.predecessor_lineage_id);
  const unresolved = predecessor ? predecessor.findings.filter((finding) => finding.blocking && finding.resolution === "unresolved") : [];
  if (unresolved.length > 0) {
    request.predecessor_findings = unresolved.map(({ id, severity, summary, acceptance_criteria }) => ({ id, severity, summary, acceptance_criteria }));
  }
  return request;
}

/**
 * True when the changes since the reviewed candidate do not fit the one
 * bounded correction: more lines than the budget left, or a path outside the
 * frozen ones. Such a fix needs a successor review, not a targeted validation.
 */
function exceedsBoundedCorrection(lineage, changes) {
  const lines = changes.reduce((sum, entry) => sum + entry.added + entry.deleted, 0);
  const budget = lineage.correction_budget;
  const frozen = new Set(lineage.genesis.paths);
  return lines > budget.limit_lines - budget.used_lines || changes.some((entry) => !frozen.has(entry.path));
}

const OVERSIZED_CORRECTION = "the correction does not fit one bounded correction (line budget or frozen paths)";

/** Ends a review whose fix does not fit one bounded correction. */
function escalateOversized(state, lineage) {
  return lineageStep(() => terminateLineage(lineage, {
    status: "escalated",
    reason: `${OVERSIZED_CORRECTION}: a successor review checks it`,
    expected_revision: lineage.revision,
    request_id: requestId(state, "terminate", lineage),
  }));
}

/**
 * Opens the trust review of the current candidate, or resumes the one in
 * progress. `reviewedChanged` says whether the reviewed paths (and any new
 * security-boundary path) differ from the last reviewed candidate.
 * `correctionChanges` are the changes since a candidate waiting for its
 * correction: when they do not fit one bounded correction, that review ends
 * as escalated and the successor opens (it counts toward the limit).
 */
function startTrustReview(state, { candidate, reviewedChanged, correctionChanges }) {
  requireReviewable(state);
  const reviews = state.reviews || [];
  let current = currentReview(state);
  const incomplete = incompleteReview(state);
  if (incomplete) {
    if (!reviewedChanged || candidate.candidate_tree === incomplete.candidate_tree || state.pause_reason ||
        state.gates.some(gate => gate.status === "open" && gate.id !== LIMIT_GATE)) {
      const error = new IddRecordError("review-refused", "incomplete coverage blocks this request");
      error.how = trustReason(state);
      throw error;
    }
    if (reviews.length >= allowedReviews(state)) refuse("review-limit", limitReason(state));
    if (!TERMINAL.has(current.status)) {
      current = lineageStep(() => terminateLineage(current, {
        status: "invalidated", reason: "reviewed code changed after partial coverage",
        expected_revision: current.revision, request_id: requestId(state, "terminate", current),
      }));
      state = withReview(state, current);
    }
  }
  if (current && current.status === "correction-required" && correctionChanges && correctionChanges.length > 0
    && exceedsBoundedCorrection(current, correctionChanges)) {
    if (reviews.length >= allowedReviews(state)) refuse("review-limit", limitReason(state));
    current = escalateOversized(state, current);
    state = withReview(state, current);
  }
  if (current && current.status === "validating") return { state, changed: false, validate: validationRequest(state, current) };
  const advisory = advisoryCorrection(state, current);
  if (!incomplete && advisory?.status === "validating") return { state, changed: false, validate: advisoryRequest(state, current, advisory) };
  if (current && !TERMINAL.has(current.status)) return { state, changed: false, request: reviewRequest(state, current) };
  if (current) {
    if (trustObligation(state).status === "satisfied") refuse("review-current", "the trust review of the current candidate is already approved");
    if (!reviewedChanged) refuse("candidate-unchanged", "the reviewed paths did not change: change the code before a successor review");
    if (reviews.length >= allowedReviews(state)) refuse("review-limit", limitReason(state));
  }
  const lineage = lineageStep(() => {
    const started = startQualityReviewLineage(
      { classification: "high-risk", evidence_fingerprint: candidate.candidate_tree, candidate, selected_domains: [LENS] },
      undefined,
      { generation: reviews.length + 1, predecessor_lineage_id: current ? current.lineage_id : undefined },
    );
    return beginLens(started, { dimension: LENS, expected_revision: started.revision, request_id: requestId(state, "lens-start", started) });
  });
  const next = withReview(state, lineage);
  return { state: next, changed: true, request: reviewRequest(next, lineage) };
}

// `correction` is the validated advisory correction the approval now covers.
function approve(state, lineage, recordedAt, attestation, correction) {
  const next = withReview(state, lineage);
  const target = trustObligation(next);
  const id = `ev-${next.evidence.length + 1}`;
  next.evidence.push({
    id,
    kind: "frozen-review",
    obligation: OBLIGATION,
    recorded_at: recordedAt,
    detail: {
      lineage_id: lineage.lineage_id,
      candidate_id: lineage.current_candidate_id,
      candidate_tree: correction ? correction.candidate_tree : lineage.current_candidate.candidate_tree,
      findings_digest: lineage.findings_digest,
      ...(correction ? { correction: "advisory" } : {}),
      ...attestation.detail,
    },
  });
  target.status = "satisfied";
  target.evidence = [id];
  return { state: next, evidence: id };
}

function unresolvedIds(lineage) {
  return lineage.findings.filter((finding) => finding.blocking && finding.resolution === "unresolved").map((finding) => finding.id);
}

/** Refuses a cite that names no lines of `file` (any file without one) in the frozen trees. */
function checkCite(cite, lineCount, file) {
  const match = typeof cite === "string" ? CITE.exec(cite) : null;
  const lines = match && (!file || match[1] === file) ? lineCount(match[1]) : null;
  const start = match ? Number(match[2]) : 0;
  const end = match && match[3] ? Number(match[3]) : start;
  if (lines == null || start > end || end > lines) {
    refuse("review-refused", `${JSON.stringify(cite)} is not a line of ${file || "a file"} in the frozen trees: cite "<path>:<line>" or "<path>:<start>-<end>"`);
  }
}

/**
 * Refuses a result that does not answer the request it names: its digest, and
 * a cited entry for every path of the request, each cite resolved by
 * `lineCount` in the frozen trees.
 */
function checkCoverage(result, { digest, paths, lineCount, fix }) {
  if (!result || typeof result !== "object" || result.request_digest !== digest) {
    refuse("review-refused", `the result does not carry the request_digest of this request: ${fix}`);
  }
  if (!Array.isArray(result.reviewed)) refuse("review-refused", `the result needs reviewed, one {path, cites} entry per path of the request: ${fix}`);
  const requested = new Set(paths);
  const covered = new Set();
  for (const entry of result.reviewed) {
    const file = entry && entry.path;
    if (!requested.has(file)) refuse("review-refused", `reviewed names ${JSON.stringify(file)}, a path outside the request`);
    if (!Array.isArray(entry.cites) || entry.cites.length === 0) refuse("review-refused", `reviewed ${file} needs at least one cite of the lines read`);
    for (const cite of entry.cites) checkCite(cite, lineCount, file);
    covered.add(file);
  }
  const missing = [...requested].filter((file) => !covered.has(file));
  if (missing.length > 0) refuse("review-refused", `reviewed does not cover ${missing.join(", ")}`);
}

/** Refuses a trust result that does not answer the review in progress or leaves a blocking finding without a location. */
function checkAttestation(lineage, result, lineCount) {
  const fix = "run ospec review start and hand the reviewer its request_digest and result_contract";
  checkCoverage(result, { digest: requestDigest(lineage), paths: lineage.genesis.paths, lineCount, fix });
  for (const finding of Array.isArray(result.findings) ? result.findings : []) {
    if (finding && finding.location !== undefined) checkCite(finding.location, lineCount);
    else if (finding && BLOCKING.has(finding.severity)) refuse("review-refused", `a ${finding.severity} finding needs a location "<path>:<line>"`);
  }
}

/**
 * How a result is attested: `subagent-stop` when `receiptFor(digest)` gives
 * the hook's receipt of the same result from `agent`, `relayed` with a
 * warning when there is none. A different result under that digest was
 * changed on its way to the CLI and is refused.
 */
function attest(result, { digest, agent, receiptFor }) {
  const receipt = receiptFor ? receiptFor(digest) : null;
  if (!receipt || receipt.agent !== agent) {
    return { detail: { attestation: RELAYED }, warnings: [`no SubagentStop receipt of ${agent} for this request_digest: the result is recorded as relayed`] };
  }
  if (receipt.result_digest !== resultDigest(result)) {
    refuse("review-refused", `the result differs from the one ${agent} returned (SubagentStop receipt of ${receipt.recorded_at}): pass its result unchanged`);
  }
  return {
    detail: { attestation: RECEIPTED, receipt: { agent, recorded_at: receipt.recorded_at, result_digest: receipt.result_digest } },
    warnings: [],
  };
}

// The reviewer text state.yaml keeps and the limit of each (E1.97).
const FINDING_TEXT = ["summary", "acceptance_criteria"];
const FINDING_LIMIT = 1000;
const VALIDATION_LIMIT = 500;
const GENERIC_CREDENTIAL = "generic-credential";
const TOKENS = KNOWN_TOKEN_PATTERNS.map(({ id, regex }) => ({ id, regex: new RegExp(regex.source, `g${regex.flags}`) }));

function secretMarker(kind) {
  return `${MARKER_PREFIX}${kind}]`;
}

// What the pre-commit blocks on the line of state.yaml that holds `text`: the
// store writes it as one JSON string, its quotes escaped, and the scanner
// reads state.yaml as a configuration file.
function committedSecret(text) {
  return detectSecret(JSON.stringify(text), { configFile: true });
}

/**
 * A reviewer's text as state.yaml keeps it: unchanged unless the pre-commit
 * would block its line. Then each secret form becomes the marker of its kind:
 * a credential assignment with its name and value, since a password name
 * blocks with any value, and a token, a URL password or an assigned value
 * alone. When the line would still block, or the text no longer fits `max`,
 * the whole text is the marker. A text over `max` stays as it is, for the
 * format check to refuse.
 *
 * @returns {{text: *, kinds: string[]}} the kinds censored, empty when none
 */
function censorReviewerText(text, max) {
  const detected = typeof text === "string" && text.length <= max ? committedSecret(text) : null;
  if (!detected) return { text, kinds: [] };
  const kinds = [];
  const note = (kind) => {
    if (!kinds.includes(kind)) kinds.push(kind);
  };
  let out = text;
  for (const assignment of findGenericCredentials(out)) {
    out = out.replaceAll(assignment, secretMarker(GENERIC_CREDENTIAL));
    note(GENERIC_CREDENTIAL);
  }
  const redacted = redactSecrets(out, { configFile: true, unqualifiedKeys: true });
  redacted.kinds.forEach(note);
  out = redacted.text;
  for (const { id, regex } of TOKENS) {
    out = out.replace(regex, () => {
      note(id);
      return secretMarker(id);
    });
  }
  const left = committedSecret(out);
  if (left || out.length > max) {
    note(left || detected);
    out = secretMarker(left || detected);
  }
  return { text: out, kinds };
}

function censoredWarning(what, kinds) {
  return `${what} held text the pre-commit would block (${kinds.join(", ")}): it is recorded censored`;
}

// The findings of a trust result with their text censored, and where it was.
function censorFindings(findings) {
  const censored = [];
  if (!Array.isArray(findings)) return { findings, censored };
  const kept = findings.map((finding, index) => {
    if (!finding || typeof finding !== "object") return finding;
    let next = finding;
    for (const field of FINDING_TEXT) {
      const { text, kinds } = censorReviewerText(finding[field], FINDING_LIMIT);
      if (kinds.length === 0) continue;
      next = { ...next, [field]: text };
      censored.push({ index, field, kinds });
    }
    return next;
  });
  return { findings: kept, censored };
}

/**
 * The regression and follow-ups of a validation result with their text
 * censored, and a warning per censored text. The regression keeps only the
 * fields of the contract, as the advisory verdict does; a malformed one passes
 * unchanged, for the lineage to refuse.
 */
function censorValidation(regression, followUps) {
  const warnings = [];
  const censor = (value, where) => {
    const { text, kinds } = censorReviewerText(value, VALIDATION_LIMIT);
    if (kinds.length > 0) warnings.push(censoredWarning(where, kinds));
    return text;
  };
  const kept = regression && typeof regression === "object" && Array.isArray(regression.evidence)
    ? { detected: regression.detected, evidence: regression.evidence.map((item, index) => censor(item, `regression.evidence[${index}]`)) }
    : regression;
  const followed = Array.isArray(followUps)
    ? followUps.map((entry, index) => (entry && typeof entry === "object" && typeof entry.summary === "string"
      ? { ...entry, summary: censor(entry.summary, `follow_ups[${index}].summary`) }
      : entry))
    : followUps;
  return { regression: kept, follow_ups: followed, warnings };
}

/**
 * Records the trust reviewer's findings and freezes them. `lineCount(path)`
 * gives the lines of a path in the candidate tree, or in the base tree when
 * the candidate deletes it, and null when neither holds it; `receiptFor`
 * gives the SubagentStop receipt of a request digest.
 */
function recordTrustFindings(state, input) {
  const { result, recordedAt, lineCount, receiptFor } = input;
  requireReviewable(state);
  const current = currentReview(state);
  if (!current || current.status !== "reviewing") refuse("review-refused", "no trust review is waiting for findings: run ospec review start");
  checkRecovery(state, input);
  checkAttestation(current, result, lineCount);
  const attestation = attest(result, { digest: requestDigest(current), agent: REVIEWER, receiptFor });
  const { findings, censored } = censorFindings(result.findings);
  const frozen = lineageStep(() => {
    const recorded = recordLensResult(current, {
      dimension: LENS,
      result: { ...result, findings },
      expected_revision: current.revision,
      request_id: requestId(state, "lens-result", current),
    });
    return freezeFindings(recorded, { expected_revision: recorded.revision, request_id: requestId(state, "freeze", recorded) });
  });
  // The trust lens is the only one: the frozen findings keep the result's order.
  const warnings = [
    ...attestation.warnings,
    ...censored.map(({ index, field, kinds }) => censoredWarning(`the ${field} of finding ${frozen.findings[index].id}`, kinds)),
  ];
  if (frozen.status === "approved") return { ...approve(state, frozen, recordedAt, attestation), lineage: frozen, warnings };
  return { state: withReview(state, frozen), evidence: null, lineage: frozen, warnings };
}

/**
 * Records the one bounded correction: the changes since the reviewed
 * candidate, which must stay inside the frozen paths and the line budget.
 */
function correctTrustReview(state, { changes, candidateTree, diffHash, findingIds = [], recordedAt }) {
  requireReviewable(state);
  const current = currentReview(state);
  if (current && current.status === "approved") return correctAdvisory(state, current, { changes, candidateTree, diffHash, findingIds, recordedAt });
  if (!current || current.status !== "correction-required") refuse("review-refused", "no frozen blocking finding is waiting for a correction");
  if (findingIds.length > 0) refuse("review-refused", "--finding names advisory findings of an approved review: this correction covers every frozen blocking finding");
  if (changes.length === 0) refuse("review-refused", "nothing changed since the reviewed candidate");
  if (exceedsBoundedCorrection(current, changes)) refuse("review-refused", `${OVERSIZED_CORRECTION}: run ospec review start for a successor review`);
  const paths = changes.map((entry) => entry.path).sort();
  const lines = changes.reduce((sum, entry) => sum + entry.added + entry.deleted, 0);
  const corrected = lineageStep(() => {
    const begun = beginCorrection(current, {
      finding_ids: unresolvedIds(current),
      paths,
      base_candidate_id: current.current_candidate_id,
      forecast_lines: lines,
      expected_revision: current.revision,
      request_id: requestId(state, "correction-start", current),
    });
    return recordCorrection(begun, {
      base_candidate_id: current.current_candidate_id,
      paths,
      actual_changed_lines: lines,
      corrected_candidate: { ...current.current_candidate, candidate_tree: candidateTree, diff_hash: diffHash },
      expected_revision: begun.revision,
      request_id: requestId(state, "correction-record", begun),
    });
  });
  const next = withReview(state, corrected);
  return { state: next, validate: validationRequest(next, corrected) };
}

const SUCCESSOR = "run ospec review start for a successor review";

/**
 * Records the one bounded correction of an approved review for the advisory
 * findings it froze (E1.63): `findingIds` names them, all of them by default.
 * It takes the same frozen paths and line budget as a blocking correction,
 * and the lineage stays approved: the correction waits for its validation in
 * `advisory_corrections`, and trust-review is pending until it passes.
 */
function correctAdvisory(state, lineage, { changes, candidateTree, diffHash, findingIds, recordedAt }) {
  if (lineage.correction_history.length > 0 || advisoryCorrection(state, lineage)) {
    refuse("review-refused", `this review already used its one bounded correction: ${SUCCESSOR}`);
  }
  const advisory = advisoryIds(lineage);
  if (advisory.length === 0) refuse("review-refused", `the approved review froze no advisory finding to correct: ${SUCCESSOR}`);
  if (changes.length === 0) refuse("review-refused", "nothing changed since the reviewed candidate");
  const ids = findingIds.length > 0 ? [...new Set(findingIds)].sort() : advisory;
  const unknown = ids.filter((id) => !advisory.includes(id));
  if (unknown.length > 0) {
    refuse("review-refused", `${unknown.join(", ")} is not an advisory finding of the approved review: it froze ${advisory.join(", ")}`);
  }
  if (exceedsBoundedCorrection(lineage, changes)) refuse("review-refused", `${OVERSIZED_CORRECTION}: ${SUCCESSOR}`);
  const correction = {
    lineage_id: lineage.lineage_id,
    status: "validating",
    finding_ids: ids,
    paths: changes.map((entry) => entry.path).sort(),
    changed_lines: changes.reduce((sum, entry) => sum + entry.added + entry.deleted, 0),
    candidate_tree: candidateTree,
    diff_hash: diffHash,
    recorded_at: recordedAt,
  };
  const next = structuredClone(state);
  next.advisory_corrections = [...(next.advisory_corrections || []), correction];
  const target = trustObligation(next);
  target.status = "pending";
  target.evidence = [];
  return { state: next, validate: advisoryRequest(next, lineage, correction) };
}

// The verdict of an advisory validation, in the shape the lineage asks of a
// blocking one: an outcome per requested ID, the regression and follow-ups.
function advisoryVerdict(result, findingIds) {
  const bad = (what) => refuse("review-refused", `the validation result ${what}`);
  if (!Array.isArray(result.outcomes)) bad("needs outcomes, one {id, status} per finding_ids entry");
  const outcomes = result.outcomes.map((outcome) => {
    if (!outcome || Object.keys(outcome).sort().join(",") !== "id,status" || typeof outcome.id !== "string" || !OUTCOMES.has(outcome.status)) {
      bad("needs each outcome as exactly {id, status: resolved|unresolved}");
    }
    return { id: outcome.id, status: outcome.status };
  });
  const answered = outcomes.map((outcome) => outcome.id).sort();
  if (new Set(answered).size !== answered.length || answered.join("\n") !== [...findingIds].sort().join("\n")) {
    bad("must cover every finding_ids entry exactly once");
  }
  const regression = result.regression;
  const text = (item) => typeof item === "string" && item.length > 0 && item.length <= 500;
  if (!regression || typeof regression.detected !== "boolean" || !Array.isArray(regression.evidence) || regression.evidence.length === 0 || !regression.evidence.every(text)) {
    bad("needs regression {detected, evidence}, with a non-empty list of strings of at most 500 characters");
  }
  const followUps = result.follow_ups === undefined ? [] : result.follow_ups;
  if (!Array.isArray(followUps) || followUps.some((entry) => !entry || Object.keys(entry).sort().join(",") !== "owner,summary"
    || !FOLLOW_UP_OWNERS.has(entry.owner) || !text(entry.summary) || entry.summary.trim().length === 0)) {
    bad("needs follow_ups as a list of {owner: trust|runtime|evolution|efficiency, summary} with a summary of at most 500 characters");
  }
  return {
    outcomes,
    regression: { detected: regression.detected, evidence: [...regression.evidence] },
    follow_ups: followUps.map((entry) => ({ owner: entry.owner, summary: entry.summary.trim() })),
  };
}

/**
 * Applies the validator's verdict on an advisory correction: it passes when
 * every named finding is resolved and no regression is detected, and then the
 * approval covers the corrected tree. A failure leaves trust-review pending:
 * a review takes one correction, so a successor review checks the change.
 */
function validateAdvisory(state, lineage, correction, { result, recordedAt, lineCount, receiptFor }) {
  const digest = advisoryDigest(lineage, correction);
  const fix = `hand ${VALIDATOR} the request_digest and result_contract of ospec review correct (ospec review start returns them again)`;
  checkCoverage(result, { digest, paths: correction.paths, lineCount, fix });
  const verdict = advisoryVerdict(result, correction.finding_ids);
  const attestation = attest(result, { digest, agent: VALIDATOR, receiptFor });
  const { warnings: censored, ...texts } = censorValidation(verdict.regression, verdict.follow_ups);
  const warnings = [...attestation.warnings, ...censored];
  const passed = !verdict.regression.detected && verdict.outcomes.every((outcome) => outcome.status === "resolved");
  const next = structuredClone(state);
  const stored = advisoryCorrection(next, lineage);
  Object.assign(stored, { status: passed ? "passed" : "failed", validation: { recorded_at: recordedAt, ...verdict, ...texts } });
  if (!passed) return { state: next, evidence: null, lineage, warnings };
  return { ...approve(next, lineage, recordedAt, attestation, stored), lineage, warnings };
}

/**
 * Applies the correction validator's verdict on the frozen IDs, once the
 * result answers the validation request and cites the corrected paths
 * (`lineCount` reads the corrected tree, then the reviewed one). A failure
 * ends the lineage: IDD allows one bounded correction per review.
 */
function validateTrustCorrection(state, input) {
  const { result, recordedAt, lineCount, receiptFor } = input;
  requireReviewable(state);
  checkRecovery(state, input);
  const current = currentReview(state);
  const advisory = advisoryCorrection(state, current);
  if (advisory && advisory.status === "validating") return validateAdvisory(state, current, advisory, { result, recordedAt, lineCount, receiptFor });
  if (!current || current.status !== "validating") refuse("review-refused", "no correction is waiting for validation");
  const digest = validationDigest(current);
  const fix = `hand ${VALIDATOR} the request_digest and result_contract of ospec review correct (ospec review start returns them again)`;
  checkCoverage(result, { digest, paths: correctionPaths(current), lineCount, fix });
  const attestation = attest(result, { digest, agent: VALIDATOR, receiptFor });
  const texts = censorValidation(result.regression, result.follow_ups || []);
  const warnings = [...attestation.warnings, ...texts.warnings];
  const validated = lineageStep(() =>
    applyTargetedValidation(current, {
      outcomes: result.outcomes,
      regression: texts.regression,
      follow_ups: texts.follow_ups,
      expected_revision: current.revision,
      request_id: requestId(state, "validation", current),
    }),
  );
  if (validated.status === "approved") return { ...approve(state, validated, recordedAt, attestation), lineage: validated, warnings };
  const ended = TERMINAL.has(validated.status)
    ? validated
    : lineageStep(() =>
        terminateLineage(validated, {
          status: "escalated",
          reason: "the one bounded correction did not resolve the frozen findings",
          expected_revision: validated.revision,
          request_id: requestId(state, "terminate", validated),
        }),
      );
  return { state: withReview(state, ended), evidence: null, lineage: ended, warnings };
}

/**
 * An approved review proves only the candidate it reviewed: trust-review
 * leaves it when the reviewed paths change and returns when they come back.
 * Once the reviews are used up, the review-limit gate asks the person: also
 * when the last one waits for a correction that does not fit one bounded
 * correction (`correctionChanges`, the changes since its candidate), which
 * ends it as escalated here because ospec review start has no review left to
 * open. `reviewedChanged` compares with `reviewedTree`, so a validated
 * advisory correction keeps the review current. The gate waits while the
 * approved review can still take its advisory correction for those changes,
 * or while that correction waits for its validation: neither uses a review.
 */
function settleReviewFreshness(state, { reviewedChanged, correctionChanges }) {
  const next = structuredClone(state);
  const target = trustObligation(next);
  if (!target) return next;
  let current = currentReview(next);
  if (current?.status === "correction-required" && correctionChanges?.length > 0
    && next.reviews.length >= allowedReviews(next) && exceedsBoundedCorrection(current, correctionChanges)) {
    current = escalateOversized(next, current);
    next.reviews[next.reviews.length - 1] = current;
  }
  const incomplete = incompleteReview(next);
  if (target.status === "satisfied" && reviewedChanged) {
    target.status = "pending";
    target.evidence = [];
  } else if (target.status === "pending" && !reviewedChanged && current?.status === "approved" && !incomplete) {
    const tree = reviewedTree(next);
    const approval = next.evidence.find((entry) =>
      entry.kind === "frozen-review" && entry.obligation === OBLIGATION && entry.detail?.lineage_id === current.lineage_id
      && entry.detail.candidate_tree === tree);
    if (approval) {
      target.status = "satisfied";
      target.evidence = [approval.id];
    }
  }
  const asking = next.gates.some((gate) => gate.id === LIMIT_GATE && gate.status === "open");
  const correctable = advisoryCorrection(next, current)?.status === "validating"
    || (advisoryAvailable(next, current) && correctionChanges?.length > 0 && !exceedsBoundedCorrection(current, correctionChanges));
  const needsSuccessor = incomplete ? reviewedChanged : current && TERMINAL.has(current.status) && !correctable;
  if (target.status === "pending" && needsSuccessor && !asking
    && next.reviews.length >= allowedReviews(next)) {
    next.gates.push({ id: LIMIT_GATE, status: "open", reason: limitReason(next) });
  }
  return next;
}

/** Why trust-review is still pending, and the command that moves it on. */
function trustReason(state) {
  const reviews = state.reviews || [];
  const current = currentReview(state);
  if (!current) return `no trust review yet: run ospec review start, dispatch ${REVIEWER} and record its findings`;
  const incomplete = incompleteReview(state);
  if (incomplete) {
    const recovery = incomplete.execution_digest ? "use ospec next --reconcile only with the complete reply from the same execution"
      : "the original execution cannot be identified";
    return `incomplete ${incomplete.role} coverage, do not repeat or replace the reviewer. ${recovery}. A successor requires changed reviewed code and available review budget`;
  }
  const action = nextLineageAction(current);
  if (action.type === "run-lenses" || action.type === "await-lenses") {
    return `dispatch ${REVIEWER} on the frozen candidate and record its findings with ospec review record`;
  }
  if (action.type === "correct") return `fix the frozen blocking findings ${action.finding_ids.join(", ")} and run ospec review correct`;
  if (action.type === "targeted-validation") {
    return `dispatch ${VALIDATOR} for ${action.finding_ids.join(", ")} with the request ospec review start returns, and record its verdict with ospec review validate`;
  }
  const advisory = advisoryCorrection(state, current);
  if (advisory && advisory.status === "validating") {
    return `dispatch ${VALIDATOR} for ${advisory.finding_ids.join(", ")} with the request ospec review start returns, and record its verdict with ospec review validate`;
  }
  // The one correction an approved review still has for its advisory findings.
  const correct = advisoryAvailable(state, current)
    ? "a fix of its advisory findings inside the frozen paths and the line budget takes ospec review correct (--finding <id> names some of them), then its validation; otherwise "
    : "";
  if (reviews.length >= allowedReviews(state)) return `${correct}${limitReason(state)}`;
  const why = current.status === "approved" ? "the reviewed paths changed after the review" : "the review was not approved";
  return `${why}: ${correct}change the code and run ospec review start for a successor review (${reviews.length + 1} of ${allowedReviews(state)})`;
}

module.exports = {
  LENS,
  MAX_REVIEWS,
  REVIEWER,
  VALIDATOR,
  advisoryCorrection,
  buildCandidate,
  candidateDiffHash,
  correctTrustReview,
  currentReview,
  incompleteReview,
  recordIncompleteReview,
  recordTrustFindings,
  requestLog,
  reviewDelegation,
  reviewedTree,
  settleReviewFreshness,
  startTrustReview,
  trustReason,
  validateTrustCorrection,
};
