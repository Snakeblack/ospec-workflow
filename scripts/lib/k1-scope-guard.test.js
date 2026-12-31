"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..", "..");
const K1_BASELINE_PIN = "9aa6c453681f46941b8b34b89496b9aae89fa20c";
const FROZEN_CANDIDATE_INVENTORY =
  "openspec/changes/archive/2026-08-03-k1-contract-suite/.4r/paths.json";
const REMEDIATION_IMPLEMENTATION_PATHS = [
  "schemas/kernel/candidate/fixtures/v2/invalid/v2-missing-kind.json",
  "schemas/kernel/candidate/fixtures/v2/valid/v2-minimal.json",
  "schemas/kernel/candidate/v2.schema.json",
  "schemas/kernel/work-order/fixtures/v2/invalid/v2-missing-kind.json",
  "schemas/kernel/work-order/fixtures/v2/valid/v2-minimal.json",
  "schemas/kernel/work-order/v2.schema.json",
  "schemas/kernel/contract-claims.json",
  "schemas/kernel/graph-node/fixtures/invalid/partial-canonical-node.json",
  "schemas/kernel/graph-node/fixtures/valid/canonical-semantic-node.json",
  "schemas/kernel/receipt/fixtures/invalid/unbound-evaluation.json",
  "schemas/kernel/receipt/fixtures/valid/canonical-evaluation.json",
  "schemas/kernel/work-order/fixtures/invalid/partial-canonical-work-order.json",
  "schemas/kernel/work-order/fixtures/valid/canonical-bounded-work-order.json",
];

const ALLOWED_EXACT = new Set([
  "docs/architecture/harness-evolution.md",
  "openspec/specs/contract-lint/spec.md",
  "scripts/contract-lint.test.js",
  "scripts/lib/authority-canon.js",
  "scripts/lib/authority-canon.test.js",
  "scripts/lib/canonical-json.js",
  "scripts/lib/canonical-json.test.js",
  "scripts/lib/change-classification.js",
  "scripts/lib/change-classification.test.js",
  "scripts/lib/contract-lint.js",
  "scripts/lib/contract-lint.test.js",
  "scripts/lib/k1-scope-guard.test.js",
  "scripts/lib/kernel-aliases.js",
  "scripts/lib/kernel-aliases.test.js",
  "scripts/lib/kernel-schema-fixtures.test.js",
  "scripts/lib/kernel-schema-validator.js",
  "scripts/lib/kernel-schema-validator.test.js",
  "scripts/lib/next-transition.js",
  "scripts/lib/next-transition.test.js",
  "scripts/lib/transition-parity.js",
  "scripts/lib/transition-parity.test.js",
]);

const ALLOWED_PREFIXES = [
  "docs/adr/adr-20260803-",
  "openspec/changes/archive/2026-08-03-k1-contract-suite/",
  "openspec/specs/change-classification/",
  "openspec/specs/harness-authority-canon/",
  "openspec/specs/kernel-contract-schemas/",
  "openspec/specs/transition-surface-parity/",
  "schemas/kernel/",
  "scripts/lib/contract-checkers/k1-",
  "scripts/lib/emission-catalogs/",
];

/**
 * Post-K1 successor implementation (K2 and later). These paths MUST NOT be
 * treated as undeclared K1 candidate inventory, and MUST NOT become K1-allowed
 * paths.
 */
const SUCCESSOR_K2_EXACT = new Set([
  "scripts/lib/k21-schema-fixtures.test.js",
  "scripts/lib/k2a-schema-fixtures.test.js",
  "scripts/lib/target-profiles/claude.js",
  "scripts/lib/target-profiles/codex.js",
  "scripts/lib/target-transform.test.js",
  "scripts/lib/k3-schema-fixtures.test.js",
  "scripts/lib/k3-publication-transaction.test.js",
  "scripts/lib/archive-plan.js",
  "scripts/lib/archive-plan.test.js",
  "scripts/lib/archive-transaction.js",
  "scripts/lib/archive-transaction.test.js",
  "scripts/lib/atomic-write.js",
  "scripts/lib/atomic-write.test.js",
  "scripts/lib/ospec-state.js",
  "scripts/lib/ospec-state.test.js",
  "scripts/lib/tdd-mode.js",
  "scripts/lib/target-transform.js",
  "scripts/lib/model-resolver.js",
  "scripts/lib/model-resolver.test.js",
  "scripts/lib/verify-lineage.js",
  "scripts/lib/verify-lineage.test.js",
  "scripts/lib/verify-lineage-candidate-store.js",
  "scripts/lib/verify-lineage-candidate-store.test.js",
  "scripts/lib/verify-lineage-recovery.js",
  "scripts/lib/verify-lineage-recovery.test.js",
  "scripts/lib/verify-lineage-recheck.js",
  "scripts/lib/verify-lineage-recheck.test.js",
  "scripts/lib/apply-resume.js",
  "scripts/lib/apply-resume.test.js",
  "scripts/lib/roadmap-boundary.test.js",
  "scripts/lib/verify-evidence-classification.js",
  "scripts/lib/verify-evidence-classification.test.js",
  "scripts/lib/k4a-schema-fixtures.test.js",
  "scripts/lib/contract-checkers/k4a-checkers.test.js",
  "scripts/lib/k3-k4a-integration.test.js",
  "scripts/lib/k5-schema-fixtures.test.js",
  "scripts/lib/contract-checkers/k5-checkers.test.js",
  "skills/sdd-apply/focused-tdd.md",
  "schemas/kernel/candidate/fixtures/valid/k3-frozen.json",
  "schemas/kernel/candidate/fixtures/invalid/commit-projection.json",
  "schemas/kernel/candidate/fixtures/invalid/work-result-alias.json",
  "schemas/kernel/work-order/fixtures/invalid/malformed-dependencies-digest.json",
  "scripts/lib/allowed-paths-validator.js",
  "scripts/lib/allowed-paths-validator.test.js",
  "scripts/lib/worker-workspace.js",
  "scripts/lib/worker-workspace.test.js",
  "scripts/lib/contract-checkers/k6a-candidate-prohibition.js",
  "scripts/lib/contract-checkers/k6a-capsule-path-containment.js",
  "scripts/lib/contract-checkers/k6a-checkers.test.js",
  "scripts/lib/k6a-schema-fixtures.test.js",
  "scripts/lib/k6b-schema-fixtures.test.js",
  "scripts/k6b-verifier-assurance-graph-e2e.test.js",
  "scripts/lib/k6c-schema-fixtures.test.js",
  // K6d additive, advisory-only complexity and architecture delta implementation.
  "scripts/lib/k6d-schema-fixtures.test.js",
  // CX0 additive, advisory-only context measurement implementation.
  "scripts/lib/context-measurement.js",
  "scripts/lib/context-measurement.test.js",
  "scripts/lib/context-measurement-hypotheses.test.js",
  "scripts/lib/context-measurement-schema.test.js",
  // E0.0 static context baseline per target (roadmap harness-evolution).
  "scripts/lib/context-baseline.js",
  "scripts/lib/context-baseline.test.js",
  // E0.1 worker agents embed their skill references (roadmap harness-evolution).
  "scripts/lib/agent-embed.js",
  "scripts/lib/agent-embed.test.js",
  // E0.2 rules keep their source scope on every target (roadmap harness-evolution).
  "scripts/lib/rule-scope.js",
  "scripts/lib/rule-scope.test.js",
  // E0.3 (b2) optional extras package (roadmap harness-evolution).
  "scripts/lib/skill-extras.js",
  "scripts/lib/skill-extras.test.js",
  // E1.1 IDD contract catalog (roadmap harness-evolution).
  "scripts/lib/idd-contract.js",
  "scripts/lib/idd-contract.test.js",
  // E1.2 ospec CLI core: status, next and record (roadmap harness-evolution).
  "scripts/ospec.js",
  "scripts/ospec.test.js",
  "scripts/lib/sdd-cli.js",
  "scripts/lib/idd-next.js",
  "scripts/lib/idd-next.test.js",
  "scripts/lib/idd-record.js",
  "scripts/lib/idd-record.test.js",
  // E1.45 how to get past each refusal of the ospec CLI (roadmap harness-evolution).
  "scripts/lib/idd-refusals.js",
  "scripts/lib/idd-refusals.test.js",
  // E1.46 each atomic writer names its own temporary file (roadmap harness-evolution).
  "scripts/lib/federation-explore.test.js",
  // E1.121 OpenCode config directory, JSONC and V2 MCP helpers.
  "scripts/lib/opencode-config.js",
  // E1.151 Global OpenCode router and installation receipt.
  "scripts/lib/opencode-router.js",
  // Codex plugin tables shared by setup and Engram detection.
  "scripts/lib/codex-config.js",
  // E4.6 feature category coverage (roadmap harness-evolution).
  "scripts/lib/idd-fact-ledger.js",
  "scripts/lib/idd-facts.js",
  "scripts/lib/idd-facts.test.js",
  "scripts/lib/idd-store.js",
  "scripts/lib/idd-store.test.js",
  // E1.3 impact signals from the declaration and the diff (roadmap harness-evolution).
  "scripts/lib/idd-impact.js",
  "scripts/lib/idd-impact.test.js",
  "scripts/lib/idd-signals.js",
  "scripts/lib/idd-signals.test.js",
  "scripts/lib/idd-sinks.js",
  "scripts/lib/idd-sinks.test.js",
  "scripts/lib/idd-workspace.js",
  "scripts/lib/idd-workspace.test.js",
  // E1.196 Clasificación de resultados de las delegaciones.
  "scripts/lib/delegation-outcomes.js",
  "scripts/lib/delegation-outcomes.test.js",
  // E1.204 Entrada de Git compartida con la sonda del worker en Linux.
  "scripts/lib/git-stdin.js",
  // E1.4 (0) IDD configuration in idd/config.yaml, outside openspec/ (roadmap harness-evolution).
  "scripts/lib/idd-config.js",
  "scripts/lib/idd-config.test.js",
  // E1.21 read-only guidance for absent IDD checks (roadmap harness-evolution).
  "scripts/lib/idd-checks-config.js",
  "scripts/lib/idd-checks-config.test.js",
  // E2.1 knowledge-map contract (roadmap harness-evolution).
  "scripts/lib/knowledge-map.js",
  "scripts/lib/knowledge-map.test.js",
  // E2.2 decision-gap engine (roadmap harness-evolution).
  "scripts/lib/decision-gap.js",
  "scripts/lib/decision-gap.test.js",
  // E2.4 decision-record lint (roadmap harness-evolution).
  "scripts/lib/decision-records.js",
  "scripts/lib/decision-records.test.js",
  // E2.5 brownfield recovery: component map and repository evidence (roadmap harness-evolution).
  "scripts/lib/component-map.js",
  "scripts/lib/component-map.test.js",
  "scripts/lib/repository-evidence.js",
  "scripts/lib/repository-evidence.test.js",
  // E2.6 dogfood: this repository's ADRs lint (roadmap harness-evolution).
  "scripts/lib/architecture-decisions.test.js",
  // E3.2 knowledge by reference from the component map (roadmap harness-evolution).
  "scripts/lib/idd-knowledge.js",
  "scripts/lib/idd-knowledge.test.js",
  // E3.3 fitness functions in check, and ADR-0006's memory boundary (roadmap harness-evolution).
  "scripts/lib/idd-fitness.js",
  "scripts/lib/idd-fitness.test.js",
  "scripts/lib/memory-boundary.test.js",
  // E3.4 team profile defaults (roadmap harness-evolution).
  "scripts/lib/team-profile.js",
  "scripts/lib/team-profile.test.js",
  // E1.13 pre-commit mode source and derived .ospec/ gitignore (roadmap harness-evolution).
  "scripts/lib/precommit-strict.js",
  "scripts/lib/precommit-strict.test.js",
  "scripts/lib/ospec-gitignore.js",
  "scripts/lib/ospec-gitignore.test.js",
  // The hooks folder git runs, shared by setup:git-hooks and the doctor (attribution-guard-gaps).
  "scripts/lib/git-hooks-dir.js",
  // The YAML-lite reader of the git hooks' openspec/config.yaml keys (local-git-gates).
  "scripts/lib/yaml-lite.js",
  "scripts/lib/yaml-lite.test.js",
  // E1.4 (a) ospec check and ospec run: observed runs and their evidence (roadmap harness-evolution).
  "scripts/lib/idd-check.js",
  "scripts/lib/idd-check.test.js",
  "scripts/lib/idd-exec.js",
  "scripts/lib/idd-exec.test.js",
  // E1.4 (b1) contract documents and tests for contract evidence (roadmap harness-evolution).
  "scripts/lib/idd-contracts.js",
  "scripts/lib/idd-contracts.test.js",
  // E1.4 (b2) trust review on the bounded review lineage (roadmap harness-evolution).
  "scripts/lib/idd-review.js",
  "scripts/lib/idd-review.test.js",
  // E1.33 follow-up: the SubagentStop receipt of a trust review result (roadmap harness-evolution).
  "scripts/lib/review-receipt.js",
  "scripts/lib/review-receipt.test.js",
  // E1.49 the turn count of the Stop hook and the fence on the gate answers (roadmap harness-evolution).
  "scripts/lib/turn-fence.js",
  "scripts/lib/turn-fence.test.js",
  // The Node hooks take only an existing directory as their workspace, as the native binary does (turn-fence-robustness).
  "scripts/lib/pathsafe.js",
  // E4.12 the user's tier -> model assignment per host (roadmap harness-evolution).
  "scripts/lib/user-models.js",
  "scripts/lib/user-models.test.js",
  // E1.156 the model vocabulary of each host (roadmap harness-evolution).
  "scripts/lib/model-vocabulary.js",
  "scripts/lib/model-vocabulary.test.js",
  // E1.171 saved user agent profiles per role (roadmap harness-evolution).
  "scripts/lib/user-profiles.js",
  "scripts/lib/user-profiles.test.js",
  // E1.4 (d) runner the SDD skills cite, now distributed: its comments no
  // longer spell a Windows drive path, which the Copilot validator rejects.
  "scripts/lib/lifecycle-hooks.js",
  // E1.4 (c) ospec close with its transactional archive (roadmap harness-evolution).
  "scripts/lib/idd-close.js",
  "scripts/lib/idd-close.test.js",
  // E3.9 the changelog entry and the release proposal of ospec close.
  "scripts/lib/idd-changelog.js",
  "scripts/lib/idd-changelog.test.js",
  // E5.10 the progress snapshot that ospec snapshot exports on demand.
  "scripts/lib/progress-snapshot.js",
  "scripts/lib/progress-snapshot.test.js",
  // E5.11 the progress snapshot v2, with the groups and the progress file.
  "scripts/lib/progress-snapshot-v2.js",
  "scripts/lib/progress-snapshot-v2.test.js",
  // E5.12 the progress snapshot v3, with the delivery stage from the changelog.
  "scripts/lib/progress-snapshot-v3.js",
  "scripts/lib/progress-snapshot-v3.test.js",
  // E5.13 the progress snapshot v4, with the documentation and the decisions.
  "scripts/lib/progress-snapshot-v4.js",
  "scripts/lib/progress-snapshot-v4.test.js",
  // E5.16 the content export, in version 1 of the content contract.
  "scripts/lib/content-contract.js",
  "scripts/lib/content-contract.test.js",
  "scripts/lib/content-inline.js",
  "scripts/lib/content-markdown.js",
  "scripts/lib/content-markdown.test.js",
  "scripts/lib/content-export.js",
  "scripts/lib/content-export.test.js",
  "scripts/lib/idd-catalog.js",
  "scripts/lib/idd-catalog.test.js",
  // E1.7 (a) ospec doctor and the read-only Engram detection it shares with
  // the installers (roadmap harness-evolution).
  "scripts/lib/ospec-doctor.js",
  "scripts/lib/ospec-doctor.test.js",
  "scripts/lib/ospec-doctor-hosts.js",
  "scripts/lib/ospec-doctor-hosts.test.js",
  "scripts/lib/engram-detect.js",
  // #475: the Engram write tools that setup:claude allows for Claude Code's
  // auto mode and the doctor checks (REQ-install-046).
  "scripts/lib/engram-claude-allow.js",
  // claude-router: the Claude Code router file, its CLI and its SessionStart
  // step, with the router block helpers they share with the installers.
  "scripts/lib/claude-router.js",
  "scripts/lib/claude-router.test.js",
  "scripts/lib/claude-guard.js",
  "scripts/lib/claude-guard.test.js",
  "scripts/lib/router-block.js",
  // Quality Review Gate successor (live v2 post-verify).
  "scripts/lib/quality-review-kpis.js",
  "scripts/lib/quality-review-kpis.test.js",
  "scripts/lib/review-dimensions.js",
  "scripts/lib/review-gate-state.js",
  "scripts/lib/review-lineage.js",
  "scripts/lib/review-taxonomy.js",
  "scripts/lib/review-taxonomy.test.js",
  "scripts/lib/route-dispatcher.js",
  "scripts/lib/route-dispatcher.test.js",
  // Additive shared canonical agent-identity resolution implementation.
  "scripts/lib/agent-identity.js",
  "scripts/lib/agent-identity.test.js",
  // Skill registry runtime for globally installed Codex bundles.
  "scripts/lib/skill-registry.js",
  "scripts/lib/skill-registry.test.js",
  // `ospec registry`: the CLI entry of that runtime.
  "scripts/lib/ospec-registry.js",
  "scripts/lib/ospec-registry.test.js",
  // PP2 evolves phase-artifact validation without reopening the frozen K1 candidate.
  "scripts/lib/flow-validator.js",
  "scripts/lib/flow-validator.test.js",
  // CX1 additive result-envelope implementation.
  "scripts/lib/result-envelope.js",
  "scripts/lib/result-envelope.test.js",
  "scripts/lib/result-envelope-schema-fixtures.test.js",
  "scripts/lib/result-envelope-conformance.test.js",
  // K7-1 binds policy-selected review without reopening the frozen K1 candidate.
  "scripts/lib/review-k7-binding.js",
  "scripts/lib/review-k7-binding.test.js",
  // K8 candidate evaluation attestation schema boundary (WU1).
  "scripts/lib/k8-schema-fixtures.test.js",
  // E2.3 (rename) `sdd-foundation` became the mode-independent `foundation`:
  // the manifest checker's phase-skill roster follows the new name.
  "scripts/lib/contract-checkers/i1-manifest.js",
  "scripts/lib/contract-checkers/i1-manifest.test.js",
  // handbook replaced sdd-document and its /sdd-document command: the
  // commands<->agents checker anchors on another orchestrator-routed command.
  "scripts/lib/contract-checkers/j1-commands-agents.js",
  "scripts/lib/contract-checkers/j1-commands-agents.test.js",
  // config-yaml-opaque-scalars: the capabilities reader skips the lines of a
  // value (REQ-lifecycle-kernel-034).
  "scripts/lib/capability-registry.js",
  "scripts/lib/capability-registry.test.js",
  // PR8c: the derived atlas now consumes the federation marker reader.
  "scripts/lib/workspace-atlas.js",
  // PR8c shares file operations among the contract checkers.
  "scripts/lib/contract-checkers/files.js",
  "scripts/lib/contract-checkers/i3-budget-constant.js",
  // E1.108 auto-conductor: the conductor of ospec auto, its run record and
  // hosts, and the headless session and claude lookup it shares with the
  // bench and the generator.
  "scripts/lib/auto-conductor.js",
  "scripts/lib/auto-conductor.test.js",
  "scripts/lib/auto-start.js",
  "scripts/lib/auto-hosts.js",
  "scripts/lib/auto-hosts.test.js",
  "scripts/lib/auto-run.js",
  "scripts/lib/auto-run.test.js",
  "scripts/lib/claude-bin.js",
  "scripts/lib/claude-bin.test.js",
  "scripts/lib/headless-session.js",
  "scripts/lib/headless-session.test.js",
  // E1.109 execution-mode-choice: the queue of the roadmap that next and
  // close offer to work interactively or in an automatic run.
  "scripts/lib/auto-queue.js",
  "scripts/lib/auto-queue.test.js",
  // E1.110 auto-conductor-hosts: the adapter of each host the run drives
  // besides Claude Code.
  "scripts/lib/auto-host-cursor.js",
  "scripts/lib/auto-host-cursor.test.js",
  "scripts/lib/auto-host-opencode.js",
  "scripts/lib/auto-host-opencode.test.js",
  "scripts/lib/auto-host-codex.js",
  "scripts/lib/auto-host-codex.test.js",
  "scripts/lib/auto-host-copilot.js",
  "scripts/lib/auto-host-copilot.test.js",
  "scripts/lib/auto-host-antigravity.js",
  "scripts/lib/auto-host-antigravity.test.js",
  // E1.111 auto-run-permission-policy: what the guard and the conductor share
  // about the run's permission policy.
  "scripts/lib/auto-permission.js",
  "scripts/lib/auto-permission.test.js",
  // E1.128 context-cost-measure: the context of a session by origin, read from
  // its transcript.
  "scripts/lib/session-context.js",
]);

const SUCCESSOR_K2_PREFIXES = [
  "scripts/lib/target-profiles/",
  "scripts/lib/lifecycle-kernel/",
  "scripts/lib/test-support/",
  "scripts/lib/execution-identities/",
  "scripts/lib/execution-graph/",
  "scripts/lib/contract-checkers/k4a-",
  "scripts/lib/contract-checkers/k5-",
  "scripts/lib/contract-checkers/k6a-",
  "scripts/lib/independent-verifier/",
  "scripts/lib/assurance-graph/",
  "scripts/lib/adversarial-challenges/",
  "scripts/lib/complexity-architecture-delta/",
  "schemas/kernel/operation-permit/",
  "schemas/kernel/operation-receipt/",
  "schemas/kernel/effect-class/",
  "schemas/kernel/host-capabilities/",
  "schemas/kernel/host-adapter/",
  "schemas/kernel/execution-transport/",
  "schemas/kernel/question-transport/",
  "schemas/kernel/worker-transport/",
  "schemas/kernel/tool-execution-transport/",
  "schemas/kernel/delivery-gate-transport/",
  "schemas/kernel/capability-proof/",
  "schemas/kernel/transport-request/",
  "schemas/kernel/transport-outcome/",
  "schemas/kernel/transport-failure/",
  "schemas/kernel/source-snapshot/",
  "schemas/kernel/work-result/",
  "schemas/kernel/execution-graph/",
  "schemas/kernel/policy-snapshot/",
  "schemas/kernel/clarify-event/",
  "schemas/kernel/execution-budget/",
  "schemas/kernel/authority-effect-budget/",
  "schemas/kernel/causal-failure/",
  "schemas/kernel/failure-recovery-transition/",
  "schemas/kernel/workspace-descriptor/",
  "schemas/kernel/capsule-definition/",
  "schemas/kernel/work-result-execution-payload/",
  "schemas/kernel/containment-violation/",
  "schemas/kernel/candidate/v2.schema.json",
  "schemas/kernel/work-order/v2.schema.json",
  "schemas/kernel/candidate/fixtures/valid/v2-",
  "schemas/kernel/candidate/fixtures/invalid/v2-",
  "schemas/kernel/candidate/fixtures/identity/",
  "schemas/kernel/work-order/fixtures/valid/v2-",
  "schemas/kernel/work-order/fixtures/invalid/v2-",
  "schemas/kernel/evidence/v2.schema.json",
  "schemas/kernel/evidence/fixtures/valid/v2-",
  "schemas/kernel/evidence/fixtures/invalid/v2-",
  "schemas/kernel/verification/v2.schema.json",
  "schemas/kernel/verification/fixtures/valid/v2-",
  "schemas/kernel/verification/fixtures/invalid/v2-",
  "schemas/kernel/assurance-graph/",
  "schemas/kernel/assessment/",
  "schemas/kernel/runner-receipt/",
  "schemas/kernel/challenge-plan/",
  "schemas/kernel/challenge-result/",
  "schemas/kernel/architecture-alternative/",
  "schemas/kernel/complexity-architecture-delta/",
  "schemas/kernel/result-envelope/",
  "schemas/kernel/result-envelope.schema.json",
  // K8 candidate evaluation attestation schema family.
  "schemas/kernel/candidate-evaluation-attestation/",
];

const PROTECTED_BASELINE_PATHS = [
  "openspec/config.yaml",
  "scripts/configure/validate-phase.js",
];

/**
 * A protected K1 path may evolve only through a named post-K1 contract with
 * direct regression coverage below. This is deliberately narrower than a
 * general prefix exemption: it preserves the K1 baseline lock everywhere else.
 */
const APPROVED_PROTECTED_SUCCESSOR_EVOLUTIONS = new Set([
  "scripts/configure/validate-phase.js",
]);

function git(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    ...options,
  });
  if (result.error) throw result.error;
  return result;
}

function resolveK1Baseline() {
  const candidates = [
    K1_BASELINE_PIN,
    "origin/main",
    "main",
    "refs/remotes/origin/main",
  ];
  for (const candidate of candidates) {
    const probe = git(["cat-file", "-e", `${candidate}^{commit}`]);
    if (probe.status === 0) return candidate;
  }
  const mergeBase = git(["merge-base", "HEAD", "origin/main"]);
  if (mergeBase.status === 0 && mergeBase.stdout.trim()) {
    return mergeBase.stdout.trim();
  }
  throw new Error(
    `K1 baseline commit is unavailable (tried ${candidates.join(", ")}): ${mergeBase.stderr}`
  );
}

const K1_BASELINE = resolveK1Baseline();

function toPosix(relativePath) {
  return relativePath.replace(/\\/g, "/");
}

function changedPathsSinceBaseline() {
  const tracked = git([
    "diff",
    "--name-only",
    "--diff-filter=ACDMRTUXB",
    K1_BASELINE,
    "--",
  ]);
  assert.equal(tracked.status, 0, tracked.stderr);
  const untracked = git(["ls-files", "--others", "--exclude-standard"]);
  assert.equal(untracked.status, 0, untracked.stderr);
  return new Set(
    `${tracked.stdout}\n${untracked.stdout}`
      .split(/\r?\n/)
      .map((entry) => toPosix(entry.trim()))
      .filter(Boolean)
  );
}

function isAllowedK1Path(relativePath) {
  const normalized = toPosix(relativePath);
  if (ALLOWED_EXACT.has(normalized)) return true;
  if (ALLOWED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    if (normalized.startsWith("docs/adr/adr-20260803-")) {
      return /^docs\/adr\/adr-20260803-00[1-4]-[a-z0-9-]+\.md$/.test(normalized);
    }
    return true;
  }
  return false;
}

function isSuccessorK2Path(relativePath) {
  const normalized = toPosix(relativePath);
  if (SUCCESSOR_K2_EXACT.has(normalized)) return true;
  return SUCCESSOR_K2_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function isApprovedProtectedSuccessorEvolution(relativePath) {
  return APPROVED_PROTECTED_SUCCESSOR_EVOLUTIONS.has(toPosix(relativePath));
}

function isImplementationPath(relativePath) {
  return (
    relativePath === "docs/architecture/harness-evolution.md" ||
    relativePath === "scripts/contract-lint.test.js" ||
    relativePath.startsWith("schemas/kernel/") ||
    relativePath.startsWith("scripts/lib/")
  );
}

function isK1GovernedImplementationPath(relativePath) {
  return isImplementationPath(relativePath) && !isSuccessorK2Path(relativePath);
}

function loadCandidateImplementationPaths() {
  const inventoryPath = path.join(ROOT, FROZEN_CANDIDATE_INVENTORY);
  const inventory = JSON.parse(fs.readFileSync(inventoryPath, "utf8"));
  assert.ok(Array.isArray(inventory), `${FROZEN_CANDIDATE_INVENTORY} must contain a path array`);
  const normalized = inventory.map((entry) => {
    assert.equal(typeof entry, "string", "candidate inventory entries must be strings");
    const relativePath = toPosix(entry);
    assert.equal(path.isAbsolute(relativePath), false, `candidate path must be relative: ${relativePath}`);
    assert.equal(
      relativePath === ".." || relativePath.startsWith("../"),
      false,
      `candidate path escapes the repository: ${relativePath}`
    );
    return relativePath;
  });
  assert.equal(new Set(normalized).size, normalized.length, "candidate inventory paths must be unique");
  return new Set(
    [...normalized.filter(isImplementationPath), ...REMEDIATION_IMPLEMENTATION_PATHS].sort()
  );
}

function readChangedProductionSource(relativePath) {
  const absolute = path.join(ROOT, relativePath);
  return fs.existsSync(absolute) && fs.statSync(absolute).isFile()
    ? fs.readFileSync(absolute, "utf8")
    : "";
}

test("K1 scope guard classifies representative in-scope and out-of-scope paths", () => {
  assert.equal(isAllowedK1Path("schemas/kernel/event/v1.schema.json"), true);
  assert.equal(isAllowedK1Path("scripts/lib/contract-checkers/k1-emission.js"), true);
  assert.equal(isAllowedK1Path("scripts/lib/lifecycle-reducer.js"), false);
  assert.equal(isAllowedK1Path("openspec/config.yaml"), false);
  assert.equal(isAllowedK1Path("docs/roadmaps/future.md"), false);
  assert.equal(isAllowedK1Path("docs/adr/adr-20260803-999-unplanned.md"), false);
});

test("K1 scope guard: K2 successor paths are excluded from K1 inventory governance without becoming K1-allowed", () => {
  assert.equal(isSuccessorK2Path("scripts/lib/lifecycle-kernel/reducer.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/verify-lineage-recovery.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/verify-lineage-recovery.test.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/verify-lineage-recheck.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/flow-validator.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/flow-validator.test.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/idd-signals.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/idd-checks-config.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/idd-checks-config.test.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/knowledge-map.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/knowledge-map.test.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/decision-records.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/decision-records.test.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/component-map.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/repository-evidence.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/precommit-strict.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/ospec-gitignore.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/workspace-atlas.js"), true);
  assert.equal(isAllowedK1Path("scripts/lib/workspace-atlas.js"), false);
  assert.equal(isSuccessorK2Path("scripts/lib/workspace-atlas-extra.js"), false);
  for (const file of ["files.js", "i3-budget-constant.js"]) {
    assert.equal(isSuccessorK2Path(`scripts/lib/contract-checkers/${file}`), true);
    assert.equal(isAllowedK1Path(`scripts/lib/contract-checkers/${file}`), false);
  }
  assert.equal(isAllowedK1Path("scripts/lib/idd-checks-config.js"), false);
  assert.equal(isSuccessorK2Path("scripts/lib/verify-lineage-recheck.test.js"), true);
  assert.equal(isSuccessorK2Path("scripts/lib/transition-parity.js"), false);
  assert.equal(isSuccessorK2Path("scripts/lib/canonical-json.js"), false);

  // Successor exclusion must not expand K1 allowlist confinement.
  assert.equal(isAllowedK1Path("scripts/lib/lifecycle-kernel/reducer.js"), false);
  assert.equal(isAllowedK1Path("scripts/lib/verify-lineage-recovery.js"), false);
  assert.equal(isAllowedK1Path("scripts/lib/verify-lineage-recheck.js"), false);
  assert.equal(isAllowedK1Path("scripts/lib/flow-validator.js"), false);
  assert.equal(isK1GovernedImplementationPath("scripts/lib/lifecycle-kernel/reducer.js"), false);
  assert.equal(isK1GovernedImplementationPath("scripts/lib/flow-validator.js"), false);
  assert.equal(isK1GovernedImplementationPath("scripts/lib/canonical-json.js"), true);
});

test("K1 scope guard: the frozen candidate implementation inventory is confined to design", () => {
  const baseline = git(["cat-file", "-e", `${K1_BASELINE}^{commit}`]);
  assert.equal(baseline.status, 0, `K1 baseline commit is unavailable (${K1_BASELINE}): ${baseline.stderr}`);

  const candidatePaths = [...loadCandidateImplementationPaths()].sort();
  assert.ok(candidatePaths.length > 0, "K1 candidate inventory must contain implementation paths");
  const outside = candidatePaths.filter((relativePath) => !isAllowedK1Path(relativePath));
  assert.deepEqual(outside, [], `K1 candidate paths outside its design allocation:\n${outside.join("\n")}`);

  // Only K1-governed implementation paths must appear in the frozen inventory.
  // Post-K1 successor modules (K2) are excluded from this confinement check.
  const governedChanges = [...changedPathsSinceBaseline()]
    .filter(isK1GovernedImplementationPath)
    .sort();
  const unmanifested = governedChanges.filter((relativePath) => !candidatePaths.includes(relativePath));
  assert.deepEqual(
    unmanifested,
    [],
    `K1 implementation changes absent from its frozen/remediation inventory:\n${unmanifested.join("\n")}`
  );
});

test("K1 scope guard: fixed routing and phase validation remain byte-equivalent except named successor contracts", () => {
  for (const relativePath of PROTECTED_BASELINE_PATHS) {
    if (relativePath === "openspec/config.yaml") {
      const baseline = git(["show", `${K1_BASELINE}:openspec/config.yaml`]);
      assert.equal(baseline.status, 0, "unable to read baseline openspec/config.yaml");
      const current = fs.readFileSync(path.join(ROOT, relativePath), "utf8");
      const normalizeConfig = (text) =>
        text
          .replace(/\r\n/g, "\n")
          .replace(/^(\s*version:\s*)\S+$/m, "$1<release-version>")
          .replace(/quality-review-gate/g, "4r-review-gate")
          .replace(/^strict_tdd:\s*true\n?/gm, "")
          .replace(/^\s*tdd_mode:\s*focused\n?/gm, "")
          .replace(/^  last_checked: ".*"$/m, '  last_checked: "<checked>"')
          .replace(/(domains_done:\n)(?:    - .+\n)+/, "$1    - <domains>\n")
          .replace(
            /(\s*name:\s*(?:foundation|federated|brownfield)\n\s*classification:\s*)\[trivial, small, normal, high-risk\]/g,
            "$1[normal, high-risk]"
          )
          .replace(
            /(\s*name:\s*lite\n\s*classification:\s*\[trivial, small\]\n\s*conditions:\n\s*)project\.status:\s*active/g,
            "$1change.classification: small"
          )
          // Sanctioned successor evolution (FU1, fix-fu1-review-gate-attribution-gap):
          // the commented-out `quality_review.attribution_override` block is a strict
          // no-op, so only its commented form (including its leading separator pair)
          // is normalized away. An uncommented (active) block does not match and
          // correctly fails the guard.
          .replace(
            /# -{20,}\n#\n# -{20,}\n# quality_review\.attribution_override:.*?- "public-kernel-contract-unattributed"\n/gs,
            ""
          )
          // Sanctioned successor evolution (E2.3 rename, foundation-architect): the
          // foundation route's phase is `foundation` and it asks in rounds.
          .replace(/^(\s*phases:\s*)\[foundation\]$/m, "$1[sdd-foundation]")
          .replace(
            /^(\s*- )Ask at most four questions per round, each with a recommended answer$/m,
            "$1Ask one blocking question at a time"
          )
          // Sanctioned successor evolution (E3.4 team-context-defaults): the
          // commented-out `team:` block replaces the commented-out `scale:` block.
          // Both are strict no-ops; an uncommented block does not match.
          .replace(/^# team: \(OPTIONAL.*?\n#   experience: mixed\n/ms, "<scale-or-team>\n")
          .replace(/^# scale: \(OPTIONAL.*?\n# scale: team\n/ms, "<scale-or-team>\n")
          // Sanctioned successor evolution (PR4c, sdd-runtime-prose): the
          // explicit-only `handbook` route, the SDD delegation of the handbook skill.
          .replace(/\n  - name: handbook\n(?: {4}.*\n)+/, "\n")
          .replace(/\n{3,}/g, "\n\n");
      assert.equal(
        normalizeConfig(baseline.stdout),
        normalizeConfig(current),
        "openspec/config.yaml changed beyond project.version relative to the fixed K1 baseline"
      );
      continue;
    }
    if (isApprovedProtectedSuccessorEvolution(relativePath)) continue;
    const result = git(["diff", "--quiet", K1_BASELINE, "--", relativePath]);
    assert.equal(result.status, 0, `${relativePath} changed relative to the fixed K1 baseline`);
  }
});

test("K1 scope guard: the PP2 phase-validator successor is narrow and preserves the standard gate", () => {
  assert.deepEqual(
    [...APPROVED_PROTECTED_SUCCESSOR_EVOLUTIONS].sort(),
    ["scripts/configure/validate-phase.js"],
    "the protected-path exception must stay limited to the PP2 validator contract",
  );

  // The change lives in a project outside the repository, with a copy of its
  // openspec/config.yaml: one written into the repository's openspec/changes
  // raced contract-lint, which walks it while the other test files run.
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "k1-validator-"));
  const changeName = "k1-validator";
  const changeDir = path.join(project, "openspec", "changes", changeName);
  fs.mkdirSync(changeDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, "openspec", "config.yaml"), path.join(project, "openspec", "config.yaml"));
  const validator = path.join(ROOT, "scripts", "configure", "validate-phase.js");
  const run = (routeName) =>
    spawnSync(process.execPath, [validator, "sdd-tasks", routeName, changeName], {
      cwd: project,
      encoding: "utf8",
    });

  try {
    const missingStandardDesign = run("standard");
    assert.equal(missingStandardDesign.status, 1);
    assert.match(missingStandardDesign.stderr, /Falta el documento de diseño/);

    fs.writeFileSync(path.join(changeDir, "design.md"), "# Design");
    const validStandard = run("standard");
    assert.equal(validStandard.status, 0, validStandard.stderr);

    fs.rmSync(path.join(changeDir, "design.md"));
    fs.writeFileSync(path.join(changeDir, "proposal-lite.md"), "# Lite proposal");
    fs.writeFileSync(path.join(changeDir, "state.yaml"), "route:\n  actual_route: lite\n");
    const validLite = run("lite");
    assert.equal(validLite.status, 0, validLite.stderr);

    const conflictingRoute = run("standard");
    assert.equal(conflictingRoute.status, 1);
    assert.match(conflictingRoute.stderr, /no coincide con la ruta persistida/);
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
});

test("K1 scope guard: changed productive modules expose contracts but no lifecycle reducer", () => {
  const candidatePaths = loadCandidateImplementationPaths();
  const changedProduction = [...changedPathsSinceBaseline()].filter(
    (relativePath) =>
      candidatePaths.has(relativePath) &&
      relativePath.startsWith("scripts/lib/") &&
      relativePath.endsWith(".js") &&
      !relativePath.endsWith(".test.js") &&
      relativePath !== "scripts/lib/contract-lint.js" &&
      !relativePath.startsWith("scripts/lib/contract-checkers/")
  );
  assert.deepEqual(
    changedProduction.filter((relativePath) => !isAllowedK1Path(relativePath)),
    [],
    "an undeclared productive runtime module was added by K1"
  );

  const forbiddenSymbols = /\b(?:reduceStatusToNextTransition|deriveNextTransitionFromStatus|nextTransitionForStatus|executeAdaptiveRoute|runLifecycleReducer|dispatchKernelTransition)\b/;
  for (const relativePath of changedProduction) {
    assert.doesNotMatch(
      readChangedProductionSource(relativePath),
      forbiddenSymbols,
      `${relativePath} must not implement or dispatch the K2 lifecycle reducer`
    );
  }
});
