"use strict";

// Copied to the plugin root beside its generated CLI and hook runtime.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function inProject(dir) {
  const home = require("node:os").homedir();
  while (true) {
    const parent = path.dirname(dir);
    if (parent === dir || dir === home) return false;
    if (fs.statSync(path.join(dir, ".git"), { throwIfNoEntry: false })?.isFile() ||
      [".git/HEAD", "idd/config.yaml", "openspec/config.yaml"].some(name => fs.existsSync(path.join(dir, name)))) return true;
    dir = parent;
  }
}

function startup(root, output) {
  const router = fs.readFileSync(path.join(root, "AGENTS.md"), "utf8").split("# ospec-workflow\n").at(-1);
  const context = [
    "ospec-workflow plugin defaults. Defer to the user's and project's instructions. Never replace or edit their AGENTS.md for installation.",
    router,
    "Use the ospec-workflow: prefix for the plugin's skills. Resolve <plugin-root> to " + JSON.stringify(root) + ". Quote absolute paths.",
    "Invoke bundled scripts via <plugin-root>/bin/node. On Windows use bin/node.exe and bin/ospec.cmd.",
    "Before each idd-explorer, idd-worker or review-* launch, read skills/idd/references/delegation.md and run <plugin-root>/bin/ospec-agent --models (visible choices from codex debug models). The main session picks a current slug and one of its listed efforts for the task within the profile floors and xhigh cap. Tell the user the role, model, effort and why. Stop dispatch if the catalog is unavailable.",
    "Use <plugin-root>/bin/ospec-agent ROLE --model MODEL --effort EFFORT with the entire task on stdin (on Windows use ospec-agent.cmd). Only for a stronger model than a saved role model, add --upgrade-from FLOOR.",
    "Inside a Linux sandbox, request host-approved execution of bin/ospec-agent before the first dispatch. Keep the role's own sandbox intact. If the sandbox preflight fails the role has not started. Do not weaken permissions.",
    "Roles need network access to the configured model provider. In a restricted session request host-approved execution before dispatch. Never bypass network policy. A denied, failed or timed-out role is blocked and gives no review evidence.",
    "Distinguish a role that never started from a failed or timed-out run. Do not retry failed reviews or replace them with inline work. If the fallback in delegation.md cannot continue, record the role, cause and resume condition with ospec auto alert --reason in auto or an interactive user-decision gate with options on the open change. Stop and wait.",
    output.hookSpecificOutput?.additionalContext,
  ].filter(Boolean).join("\n");
  return { ...output, hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } };
}

function main(event) {
  process.env.OSPEC_CODEX_IDD_ONLY = "1";
  // Only the plugin's hook process skips the SDD reconciliation advisory.
  // Leave the security and git collaboration checks in the shared hooks.
  if (event === "session-start" || event === "pre-tool-use") process.env.DISABLE_SPEC_DRIFT_GUARD = "true";
  if (process.platform === "win32") process.env.PATH = path.dirname(process.execPath) + path.delimiter + process.env.PATH;
  if (event === "stop" && (!inProject(process.cwd()) || process.env.OSPEC_PLUGIN_ROLE)) return 0;
  const launcher = path.join(__dirname, "scripts/hooks/ospec-codex-hook.js");
  if (event !== "session-start") {
    process.env.OSPEC_TARGET = "codex";
    process.env.OSPEC_CODEX_WRAPPER = "1";
    return require("./scripts/hooks/ospec-hooks-launch.js").main([event]);
  }
  if (process.env.OSPEC_PLUGIN_ROLE) return 0;
  const child = spawnSync(process.execPath, [launcher, event], { input: fs.readFileSync(0), encoding: "utf8", timeout: 8000 });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error("ospec SessionStart failed");
  process.stdout.write(JSON.stringify(startup(__dirname, JSON.parse(child.stdout))));
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv[2]);
module.exports = { startup, inProject };
