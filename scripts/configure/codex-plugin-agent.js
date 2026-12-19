"use strict";

// Invoked from the installed plugin. Codex does not load plugin agents as
// native agents. Resolve the role only from the build-time allowlist.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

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
  if (profile?.model) args.push("--model", profile.model);
  if (profile?.effort) args.push("-c", "model_reasoning_effort=" + JSON.stringify(profile.effort));
  return [...args, "-"];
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

function roleProfile(role, options) {
  const { readUserProfiles } = require("./scripts/lib/user-profiles.js");
  const { readUserModels } = require("./scripts/lib/user-models.js");
  const { resolveModel } = require("./scripts/lib/model-resolver.js");
  const { profiles, active } = readUserProfiles(options);
  const policy = require("./model-policy.json");
  const model = resolveModel(role, "codex", {
    ...policy, userModels: readUserModels(options).models.codex, agentProfile: profiles[active],
  });
  return typeof model === "string" ? { model } : { model: model?.model, effort: model?.model_reasoning_effort };
}

function main(role) {
  if (process.env.OSPEC_PLUGIN_ROLE) throw new Error("Recursive role invocation refused");
  const roles = JSON.parse(fs.readFileSync(path.join(__dirname, "roles.json"), "utf8"));
  const args = roleCommand(role, roles, roleProfile(role), __dirname);
  const input = fs.readFileSync(0, "utf8");
  if (!input.trim()) throw new Error("Expected role task on stdin");
  const guide = roles[role].instructions.replaceAll("<plugin-root>", () => __dirname);
  const invocation = codexInvocation(args);
  if (process.platform === "linux") {
    // A nested sandbox can fail before the role's first tool call. Probe it
    // locally without the task or a model request, keeping the role policy intact.
    const probe = spawnSync(invocation.command, ["sandbox", "-c", 'sandbox_mode="read-only"', "--", "/bin/true"], {
      shell: false, stdio: "ignore", timeout: 10000, killSignal: "SIGKILL",
    });
    if (probe.error || probe.status !== 0) {
      throw new Error("Linux sandbox preflight failed. Role not started. Request host-approved execution " +
        "of bin/ospec-agent with its own sandbox intact. No review evidence.");
    }
  }
  const child = spawnSync(invocation.command, invocation.args, {
    input: guide + "\n\n## Assigned task\n" + input, shell: false, stdio: ["pipe", "inherit", "inherit"],
    timeout: 10 * 60 * 1000, killSignal: "SIGKILL",
    env: { ...process.env, OSPEC_PLUGIN_ROLE: role },
  });
  if (child.error?.code === "ETIMEDOUT") throw new Error("Role timed out after ten minutes. No review evidence.");
  if (child.error) throw child.error;
  return child.status ?? 1;
}

if (require.main === module) process.exitCode = main(process.argv[2]);
module.exports = { roleCommand, roleProfile };
