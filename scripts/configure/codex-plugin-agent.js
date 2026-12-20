"use strict";

// Invoked from the installed plugin. Codex does not load plugin agents as
// native agents. Resolve the role only from the build-time allowlist.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parseArgs } = require("node:util");

const usage = "Choose a concrete model and effort for this task: ospec-agent ROLE --model MODEL --effort EFFORT";

function roleCommand(role, roles, profile, root) {
  if (!Object.hasOwn(roles, role)) throw new Error("Unknown ospec role");
  const spec = roles[role];
  const reviewer = role.startsWith("review-") || role === "idd-explorer";
  if (reviewer && spec.sandbox !== "read-only") throw new Error("Refusing review without a read-only sandbox");
  if (!["workspace-write", "read-only"].includes(spec.sandbox)) throw new Error("Unsupported sandbox");
  // SDD procedures exceed the Windows command-line limit. Stream those on
  // stdin and bind the role and security boundary in developer instructions.
  const instructions = "Act only as the ospec-workflow " + role + " role described at the start of stdin. " +
    "Resolve plugin references from " + JSON.stringify(root) +
    ". Use bin/node, bin/ospec (Windows: bin/node.exe, bin/ospec.cmd). " +
    "Read shared guides from skills/_shared. Do not launch agents or change roles.";
  const args = ["exec", "--ephemeral", "--no-subagents", "--sandbox", spec.sandbox,
    "-c", 'approval_policy="never"', "-c", "agents.max_depth=0",
    "-c", "developer_instructions=" + JSON.stringify(instructions)];
  if (reviewer) args.push("--ignore-user-config", "-c", "mcp_servers={}");
  if (!profile?.model || !profile.effort) throw new Error(usage);
  return [...args, "--model", profile.model, "-c", "model_reasoning_effort=" + JSON.stringify(profile.effort), "-"];
}

function codexInvocation(args, platform = process.platform, searchPath = process.env.PATH) {
  if (platform === "win32") {
    for (const dir of searchPath.split(";")) {
      if (!path.isAbsolute(dir)) continue;
      const native = path.join(dir, "codex.exe");
      if (fs.existsSync(native)) return { command: native, args };
      const shim = path.join(dir, "node_modules/@openai/codex/bin/codex.js");
      if (fs.existsSync(shim)) return { command: process.execPath, args: [shim, ...args] };
    }
    throw new Error("Cannot find Codex executable or npm entry point");
  }
  return { command: "codex", args };
}

function concreteModel(model) {
  const { isModelName } = require("./scripts/lib/user-profiles.js");
  const { KNOWN_TIERS } = require("./scripts/lib/model-vocabulary.js");
  return isModelName(model) && model === model.trim() && !model.startsWith("-") &&
    !["inherit", "inferido", ...KNOWN_TIERS].includes(model.toLowerCase());
}

function roleModels() {
  const { modelVocabulary } = require("./scripts/lib/model-vocabulary.js");
  const { PROFILE_EFFORTS } = require("./scripts/lib/user-profiles.js");
  const unavailable = new Error("Cannot read a usable Codex model catalog. Check the CLI version, login and connection, " +
    "then verify codex debug models and run ospec-agent --models again");
  let models;
  try {
    const { command, args } = codexInvocation(modelVocabulary("codex").roleCatalogArgs);
    // The full catalog includes model instructions. Keep them out of the
    // session and never pass the task to the catalog command.
    const result = spawnSync(command, args, {
      shell: false, stdio: ["ignore", "pipe", "ignore"], encoding: "utf8",
      timeout: 30000, killSignal: "SIGKILL", maxBuffer: 16 * 1024 * 1024, windowsHide: true,
    });
    if (result.error || result.status !== 0) throw unavailable;
    models = JSON.parse(result.stdout)?.models;
  } catch {
    throw unavailable;
  }
  if (!Array.isArray(models)) throw unavailable;
  const choices = [];
  for (const entry of models) {
    if (entry?.visibility !== "list" || !concreteModel(entry.slug) || !Array.isArray(entry.supported_reasoning_levels)) continue;
    const efforts = PROFILE_EFFORTS.filter(effort => entry.supported_reasoning_levels.some(level => level?.effort === effort));
    if (efforts.length) {
      const description = typeof entry.description === "string" ? entry.description : "";
      choices.push({ slug: entry.slug, description, efforts });
    }
  }
  if (!choices.length) throw unavailable;
  return choices;
}

function roleProfile(role, args, options) {
  const { activeRoleOverride, PROFILE_EFFORTS, readUserProfiles } = require("./scripts/lib/user-profiles.js");
  const flag = { type: "string", multiple: true };
  let values;
  try {
    ({ values } = parseArgs({ args, options: { model: flag, effort: flag, "upgrade-from": flag } }));
  } catch {
    throw new Error(usage);
  }
  if (Object.values(values).some(list => list.length !== 1)) throw new Error(usage);
  const model = values.model?.[0]?.trim();
  const effort = values.effort?.[0];
  const from = values["upgrade-from"]?.[0];
  if (!concreteModel(model) || !PROFILE_EFFORTS.includes(effort)) {
    throw new Error(usage + " (" + PROFILE_EFFORTS.join(", ") + ")");
  }
  const floor = activeRoleOverride(role, readUserProfiles(options));
  if (floor?.effort && PROFILE_EFFORTS.indexOf(effort) < PROFILE_EFFORTS.indexOf(floor.effort)) {
    throw new Error("Choose --effort at or above the saved floor " + floor.effort);
  }
  // Only the main session can rank free-form model names. Bind an explicit
  // upgrade to the floor it saw, even if the active profile has since changed.
  const upgrade = floor?.model && model !== floor.model;
  if (from !== (upgrade ? floor.model : undefined)) {
    throw new Error("Check the active profile. Use its model or declare a stronger choice with --upgrade-from FLOOR");
  }
  return { model, effort };
}

function roleFailure(child) {
  if (child.error?.code === "ETIMEDOUT") return "Role timed out after ten minutes";
  if (child.error && !child.pid) return "Role not started: " + child.error.code;
  if (child.error || child.status !== 0) return "Role failed: " + (child.error?.code ?? child.signal ?? child.status);
  return null;
}

function main(role, argv) {
  if (process.env.OSPEC_PLUGIN_ROLE) throw new Error("Recursive role invocation refused");
  if (role === "--models" && argv.length === 0) {
    console.log(JSON.stringify(roleModels()));
    return 0;
  }
  const rolesPath = path.join(__dirname, "roles.json");
  const roles = JSON.parse(fs.readFileSync(rolesPath, "utf8"));
  const profile = roleProfile(role, argv);
  const args = roleCommand(role, roles, profile, __dirname);
  const input = fs.readFileSync(0, "utf8");
  if (!input.trim()) throw new Error("Expected role task on stdin");
  const guide = roles[role].instructions.replaceAll("<plugin-root>", () => __dirname);
  const invocation = codexInvocation(args);
  if (process.platform === "linux") {
    // A nested sandbox can fail before the role's first tool call. Probe it
    // locally without the task or a model request, keeping the role policy intact.
    // A worker can start processes yet hang on Git's --stdin when the
    // sandbox denies shutdown(SHUT_WR). Exercise Node's actual input pipe.
    const worker = role === "idd-worker";
    const command = worker ? [process.execPath, "-e", `
      const child = require("node:child_process").spawnSync(process.execPath,
        ["-e", "process.stdout.write(require('node:fs').readFileSync(0))"],
        { input: "probe", encoding: "utf8", timeout: 3000, killSignal: "SIGKILL" });
      if (child.error || child.status !== 0 || child.stdout !== "probe") process.exit(1);
    `] : ["/bin/true"];
    const mode = worker ? roles[role].sandbox : "read-only";
    const probe = spawnSync(invocation.command, ["sandbox", "-c", "sandbox_mode=" + JSON.stringify(mode), "--", ...command], {
      shell: false, stdio: "ignore", timeout: 10000, killSignal: "SIGKILL",
    });
    if (probe.error || probe.status !== 0) {
      if (worker) throw new Error("Linux worker sandbox stdin preflight failed. Build in the main session");
      throw new Error("Linux sandbox preflight failed. Request host-approved execution " +
        "of bin/ospec-agent with its own sandbox intact.");
    }
  }
  const model = roleModels().find(entry => entry.slug === profile.model);
  if (!model) {
    throw new Error("Model unavailable. Check ospec-agent --models. For a saved model, justify a stronger choice " +
      "with --upgrade-from FLOOR or stop");
  }
  if (!model.efforts.includes(profile.effort)) {
    throw new Error("Unsupported effort for this model. Choose a compatible effort within the profile from ospec-agent --models");
  }
  const child = spawnSync(invocation.command, invocation.args, {
    input: guide + "\n\n## Assigned task\n" + input, shell: false, stdio: ["pipe", "inherit", "inherit"],
    timeout: 10 * 60 * 1000, killSignal: "SIGKILL",
    env: { ...process.env, OSPEC_PLUGIN_ROLE: role },
  });
  // An update can retire the version whose paths the role received.
  const failure = roleFailure(child) ?? (fs.existsSync(rolesPath) ? null :
    "Original plugin version unavailable. Discard the result. Open a new session and check ospec status and git status before continuing. Do not retry automatically");
  if (!failure) return 0;
  console.error(failure + ". No review evidence.");
  return child.status || 1;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv[2], process.argv.slice(3));
  } catch (error) {
    console.error("Role not started: " + error.message + ". No review evidence.");
    process.exitCode = 1;
  }
}
module.exports = { roleCommand, roleProfile, roleFailure };
