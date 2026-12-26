"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const { opaqueScalarLines } = require("./yaml-lite.js");
const { classifyMember } = require("./federation-explore.js");
const { selectCandidates } = require("./federation-baseline-orchestrator.js");
const { runRecoverySuccessorRecheck } = require("./verify-lineage-recheck.js");
const { persistRecheckResultState } = require("./verify-lineage.js");
const { createArtifactStoreFromConfig } = require("./artifact-store.js");

const runners = {
  "route-dispatch": require("../route-dispatch-run.js").main,
  "validate-phase": require("../validate-phase.js").main,
  "phase-completion": require("../phase-completion-run.js").main,
  "archive-transaction": require("../archive-transaction-run.js").main,
};

const functions = new Map();
const expose = (source, ...names) => names.forEach(name => functions.set(name, source[name]));
expose(require("./route-dispatcher.js"), "parseRoutingTable", "validateRouteTable", "classifyChange");
expose(require("../route-dispatch-run.js"), "extractAttributionOverride");
expose(require("./ospec-state.js"), "detectSpecDrift", "matchesGlobs", "resolveTddMode");
expose(require("./result-envelope.js"), "validateEnvelope", "adaptLegacyEnvelope", "renderEnvelopeToMarkdown");
expose(require("./lifecycle-hooks.js"), "parseHooksBlock", "validateHooksBlock", "eventAppliesToRoute", "planExecution", "buildAuditEntry");
expose(require("./quality-gates.js"), "parseQualityGates", "validateQualityGates", "classifyGate", "enforceGate", "aggregateStatus", "buildAuditBlock");
expose(require("./review-dimensions.js"), "normalizeQualityReviewEvidence", "classifyQualityReview", "validateRouterDecision");
expose(require("./review-gate-state.js"), "planReviewGate", "planLineageGate");
expose(require("./review-lineage.js"), "startReviewLineage", "startQualityReviewLineage", "createSuccessor");
expose(require("./review-k7-binding.js"), "createK7ReviewSelection");
expose(require("./verify-lineage.js"), "getLineageNextAction", "startVerifyLineageFromWorkspace", "prepareRemediation",
  "recordRemediationAttempt", "evaluateRecheck");
expose(require("./verify-lineage-candidate-store.js"), "captureCandidateSnapshot", "recoverCandidateSnapshot");
expose(require("./apply-resume.js"), "resolveRemainingTasks");
expose(require("./strict-tdd-evidence-remediation.js"), "renderEvidenceTable", "classifyRemediation", "reduce");
expose(require("./federation-marker.js"), "enroll");
expose(require("./federation-explore.js"), "explore");
expose(require("./workspace-general-baseline.js"), "analyzeGeneralBaseline");
functions.set("findActiveChanges", async () => (await createArtifactStoreFromConfig()).findActiveChanges());
functions.set("selectCandidates", atlas => selectCandidates(atlas, {
  isBrownfield: async (_, dir) => (await classifyMember(dir)).brownfield,
  isInitDone: (_, dir) => fs.existsSync(path.join(dir, "openspec/config.yaml")),
  log: console.error,
}));

// Las recetas vienen del linaje activo. Solo el ejecutor del diario acredita sus resultados.
functions.set("persistRecheckResultState", (statePath, lineage, result, mode) => {
  if (lineage?.recovery_successor) {
    const replay = runRecoverySuccessorRecheck(lineage, {
      changeRoot: path.dirname(statePath), rootDir: process.cwd(), mode, readOnly: true,
    });
    if (!isDeepStrictEqual(replay.lineage, result)) throw new Error("directed recheck result mismatch");
  }
  return persistRecheckResultState(statePath, lineage, result);
});
functions.set("runRecoverySuccessorRecheck", (lineage, options) => {
  if (!lineage?.recovery_successor) return runRecoverySuccessorRecheck(lineage, options);
  const { lines, error } = opaqueScalarLines(fs.readFileSync(path.join(options.changeRoot, "state.yaml"), "utf8"));
  const active = lines.filter((line) => line.startsWith("verify_lineage:"));
  if (error || active.length !== 1 || !isDeepStrictEqual(JSON.parse(active[0].slice("verify_lineage:".length)), lineage)) throw new Error("verify_lineage mismatch");
  return runRecoverySuccessorRecheck(lineage, options);
});

function readArguments(args) {
  if (args.length > 1 || (args.length && !/^@./.test(args[0]))) throw new Error("expected stdin or @file");
  const input = JSON.parse(fs.readFileSync(args.length ? args[0].slice(1) : 0, "utf8"));
  if (!Array.isArray(input)) throw new Error("expected a JSON array");
  return input;
}

async function sdd([op, ...args]) {
  if (Object.hasOwn(runners, op)) {
    let status;
    await runners[op](args, { exit: (code) => { status = code; } });
    return status;
  }
  const operation = functions.get(op);
  if (!operation) {
    console.error("Usage: ospec sdd <op> [runner arguments | @file]\n" + [...Object.keys(runners), ...functions.keys()].join(", "));
    return 2;
  }
  let code = 2;
  try {
    const input = readArguments(args);
    code = 1;
    if (op === "evaluateRecheck" && input[0]?.recovery_successor) throw new Error("use runRecoverySuccessorRecheck");
    const result = await operation(...input);
    process.stdout.write(JSON.stringify(result ?? null) + "\n");
    return 0;
  } catch (error) {
    console.error("ospec sdd " + op + ": " + (error instanceof SyntaxError ? "invalid JSON" : error.message));
    return code;
  }
}

module.exports = { sdd };
