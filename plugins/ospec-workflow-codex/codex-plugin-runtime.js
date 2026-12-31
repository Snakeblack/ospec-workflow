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
    "If only an optional Engram memory hook fails, report it once and continue from repository state without memory. Skip memory writes without confirmed session identity. Check /hooks for the plugin and event. Never infer the source from a timeout alone or bypass a guard, host denial or project stop rule.",
    "Use the ospec-workflow: prefix for the plugin's skills. Resolve <plugin-root> to " + JSON.stringify(root) + ". Quote absolute paths.",
    "Invoke bundled scripts via <plugin-root>/bin/node. On Windows use bin/node.exe and bin/ospec.cmd.",
    "Before each idd-explorer, idd-worker or review-* launch, read skills/idd/references/delegation.md and run <plugin-root>/bin/ospec-agent --models (visible choices from codex debug models). The main session picks a current slug and one of its listed efforts for the task within the profile floors and xhigh cap. Tell the user the role, model, effort and why. Stop dispatch if the catalog is unavailable.",
    "Use <plugin-root>/bin/ospec-agent ROLE --model MODEL --effort EFFORT with the entire task on stdin (on Windows use ospec-agent.cmd). Only for a stronger model than a saved role model, add --upgrade-from FLOOR.",
    "In Linux sandboxes or restricted sessions request host-approved execution before dispatch (bin/ospec-agent needs provider access). Keep role isolation and network policy. Only the observing session reports host denial before launch: not started, wait for permission. Failed sandbox preflight means not started.",
    "Group related diagnostics. Only confirmed pre-launch blocks leave a first launch pending. Failures give no review evidence. Never retry failed or uncertain reviews or replace them inline. If delegation.md fallback cannot continue, record role, stage, cause or uncertainty and resume condition via ospec auto alert --reason in auto or a user-decision gate with options on the open change. Stop and wait.",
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
