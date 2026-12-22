"use strict";

// E4.21. Datos del doble y del oráculo, sin importar la implementación medida.
const cases = [];
const fixture = {
  change: "session-age", path: "policy.js", edit: "const hours = 12;\n", recordedAt: "2026-12-22T00:00:00Z",
  question: "¿Cuántas horas se admite la sesión?", answer: "Doce horas.",
  partial: { cause: "interrupted", verified: ["policy.js:1"], pending: ["revocation"] },
  session: "session-1", execution: "original", model: "sample", effort: "high",
};
const marketplace = { host: "codex", installation: "marketplace" };
const native = { host: "codex", installation: "native" };
const pending = { process: "completed", started: "yes", cause: "unknown", result: "complete", evidence: "pending" };
const clean = { ...pending, action: "record", attestation: "relayed" };
const blocked = { ...pending, action: "blocked" };
const recorded = { ...pending, action: "already-recorded", evidence: "recorded", attestation: "subagent-stop" };
const denied = { process: "denied", stage: "launch", cause: "permission-denied", first_dispatch: true };
const before = { process: "not-started", result: "unknown", started: "no", evidence: "pending", action: "blocked" };
const timeout = { process: "timed-out", result: "unknown", started: "unknown", cause: "timeout", action: "blocked" };
const complete = { stage: "result", exit_code: 0, output: "clean" };

// En Marketplace se observa también el canal de salida del lanzador. «clean»
// se sustituye por la respuesta íntegra a la petición de cada escenario.
function launch(id, child, observation, expected, message) {
  const startup = ["catalog", "launch", "preflight"].includes(observation.stage);
  cases.push({ id, family: startup ? "startup" : "termination", ...marketplace,
    input: { child, observation }, expected: { ...expected,
      launches: startup ? 0 : 1, exit: message ? 1 : 0, stdout: message ? "" : "clean", message } });
}

launch("catalog-offline", { catalog: { status: 1, stderr: "provider unavailable" } },
  { stage: "catalog", process: "not-started", cause: "catalog-unavailable" },
  { ...before, cause: "catalog-unavailable" }, "Role not started (catalog): Cannot read a usable Codex model catalog: cause unknown");
launch("model-retired", { model: "replacement" },
  { stage: "catalog", process: "not-started", cause: "model-unavailable" },
  { ...before, cause: "model-unavailable" }, "Role not started (catalog): Model unavailable");
launch("permission-denied", { error: { code: "EACCES" } }, denied,
  { ...before, process: "denied", cause: "permission-denied" }, "Role not started: spawn EACCES");
launch("sandbox", { probe: { status: 1 } },
  { stage: "preflight", process: "not-started", cause: "sandbox" },
  { ...before, cause: "sandbox" }, "Role not started (sandbox preflight (cause unknown)): Linux sandbox preflight failed");
launch("stdin-eof", { probe: { error: { code: "ETIMEDOUT" } } },
  { role: "idd-worker", stage: "preflight", process: "not-started", cause: "stdin" },
  { ...before, cause: "stdin", evidence: "unknown", action: "fallback" },
  "Role not started (sandbox preflight timed out): Linux worker sandbox stdin preflight failed");
launch("deadline", { pid: 7, error: { code: "ETIMEDOUT" } },
  { stage: "execution", process: "timed-out", cause: "timeout" },
  { ...timeout, evidence: "pending" }, "Role started (execution): Role timed out");
launch("installation-removed", { removed: true }, { stage: "installation", exit_code: 0, cause: "installation-removed" },
  { ...blocked, result: "unknown", cause: "installation-removed" }, "Role started (installation): Original plugin version unavailable");
launch("empty", {}, { ...complete, output: " " },
  { ...blocked, result: "absent", cause: "empty-result" }, "Role started (result): Role returned an empty result");
launch("invalid-json", {}, { ...complete, output: "{" },
  { ...blocked, result: "invalid", cause: "malformed-result" }, "Role started (result): Role returned a malformed result");
launch("partial-zero", {}, { ...complete, output: "Incomplete trust review\nVerified: expiry\nPending: revocation", partial: true },
  { ...blocked, result: "incomplete", cause: "partial-coverage" }, "Role started (result): Partial trust review");
launch("clean-zero", {}, complete, clean, "");

function continuity(id, observation, expected, setup = {}) {
  cases.push({ id, family: "continuity", ...native, input: { observation, ...setup }, expected });
}

continuity("authorized-first", { ...denied, authorized: true },
  { ...before, process: "denied", cause: "permission-denied", action: "first-dispatch" });
continuity("uncertain", {}, { ...before, started: "unknown", process: "unknown", cause: "unknown" });
continuity("different-tree", complete, blocked, { changed: true });
continuity("no-receipt", complete, clean);
continuity("different-receipt", complete, blocked, { receipt: "different" });
continuity("before-write", { ...complete, stage: "registration", cause: "interrupted" },
  { ...clean, cause: "interrupted", attestation: "subagent-stop" }, { receipt: "match" });
continuity("after-write", { ...complete, stage: "registration", cause: "interrupted" },
  { ...recorded, cause: "interrupted" }, { receipt: "match", writes: 1 });
continuity("duplicate", complete, recorded, { receipt: "match", writes: 2 });
continuity("two-sessions", { ...complete, exclusive: false }, blocked);
continuity("concurrent-writes", complete, recorded, { receipt: "match", writes: 2, concurrent: true });
continuity("worker-edits", { role: "idd-worker", stage: "execution", process: "failed", cause: "interrupted" },
  { process: "failed", cause: "interrupted", started: "yes", result: "unknown", evidence: "unknown", action: "inspect-work" });
continuity("partial-no-retry", { ...denied, authorized: true },
  { ...before, process: "denied", cause: "permission-denied", started: "unknown" }, { saved: true });
continuity("other-execution", { ...complete, execution_id: "other" },
  { ...blocked, started: "unknown" }, { saved: true });
continuity("unidentified-execution", { ...complete, execution_id: "original" },
  { ...blocked, started: "unknown" }, { saved: true, unidentified: true });
continuity("resume", { ...complete, execution_id: "original" }, clean, { saved: true });
continuity("partial-correction", { ...denied, authorized: true },
  { ...before, process: "denied", cause: "permission-denied", started: "unknown" }, { saved: true, correction: true });
continuity("resume-correction", { ...complete, execution_id: "original" },
  { ...clean, action: "validate" }, { saved: true, correction: true });

// Cada fila usa su paquete generado. El recibo simulado requiere una ruta
// SubagentStop. El turno automático expira tras una escritura confirmada.
for (const [target, stop, resume] of [
  [{ host: "claude", installation: "plugin" }, true, "--resume"],
  [native, true, "resume"],
  [marketplace, true, "resume"],
  [{ host: "antigravity", installation: "plugin" }, false, "--conversation"],
  [{ host: "opencode", installation: "plugin" }, false, "--session"],
  [{ host: "cursor", installation: "native" }, false, "--resume"],
  [{ host: "github-copilot", installation: "project" }, true, "--resume"],
  [{ host: "vscode", installation: "project" }, true, null],
]) {
  for (const hooks of [false, true]) {
    for (const mode of resume ? ["interactive", "auto"] : ["interactive"]) {
      const auto = mode === "auto";
      const id = [target.host, target.installation, hooks ? "hooks" : "no-hooks", mode].join("-");
      const observation = auto ? { stage: "execution", cause: "timeout" } : complete;
      const attestation = hooks && stop ? "subagent-stop" : "relayed";
      cases.push({ id, family: "compatibility", ...target, input: { observation, hooks, mode, writes: auto ? 1 : 0 },
        expected: auto ? { ...timeout, evidence: "recorded", attestation, resume } : { ...clean, attestation } });
    }
  }
}

module.exports = { fixture, cases };
