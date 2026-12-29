"use strict";

// Invoked from the installed plugin. Codex does not load plugin agents as
// native agents. Resolve the role only from the build-time allowlist.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parseArgs } = require("node:util");

const usage = "Choose a concrete model and effort for this task: ospec-agent ROLE --model MODEL --effort EFFORT";

// --ignore-user-config also drops the Windows sandbox selector. Let Codex
// enforce managed policy and prefer MXC over the provisioned legacy sandbox.
const windowsIsolation = ["-c", 'windows.sandbox="elevated"', "-c", "features.prefer_mxc=true"];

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
  if (reviewer) {
    args.push("--ignore-user-config", "-c", "mcp_servers={}");
    if (process.platform === "win32") args.push(...windowsIsolation);
  }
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

function checkWindowsReadAccess() {
  const system = process.env.SystemRoot;
  if (!system || !path.isAbsolute(system)) throw new Error("Windows sandbox requires an absolute SystemRoot");
  const powershell = path.join(system, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  // Read the working directory without printing names or executing project code.
  const probe = codexInvocation(["sandbox", ...windowsIsolation, "--include-managed-config",
    "--permission-profile", ":read-only", "--", powershell, "-NoProfile", "-NonInteractive", "-Command",
    "Get-ChildItem -LiteralPath . -Name -ErrorAction Stop | Select-Object -First 1 | Out-Null; 'ospec-read-ok'"]);
  const result = spawnSync(probe.command, probe.args, {
    shell: false, windowsHide: true, stdio: ["ignore", "pipe", "ignore"], encoding: "utf8",
    timeout: 15000, killSignal: "SIGKILL", maxBuffer: 4096,
  });
  if (result.error || result.status !== 0 || result.stdout?.trim() !== "ospec-read-ok") {
    const reason = result.error?.code === "ETIMEDOUT" ? "timed out" : "failed";
    throw new Error("Windows read-only sandbox probe " + reason +
      ". Check Codex CLI version, managed policy, MXC or elevated sandbox setup and PowerShell");
  }
}

function concreteModel(model) {
  const { isModelName } = require("./scripts/lib/user-profiles.js");
  const { KNOWN_TIERS } = require("./scripts/lib/model-vocabulary.js");
  return isModelName(model) && model === model.trim() && !model.startsWith("-") &&
    !["inherit", "inferido", ...KNOWN_TIERS].includes(model.toLowerCase());
}

// The catalog receives no task. Never echo its instructions or diagnostics.
function catalogCause(result) {
  const code = result.error?.code;
  if (code === "ETIMEDOUT") return "timed out after 30 seconds. Check connection";
  const message = result.error ? "" : result.stderr?.trim();
  if (/^(?:error: )?401 Unauthorized$/i.test(message)) return "authentication failed. Check login";
  if (["ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ENOTFOUND"].includes(code) ||
      /^(?:error: )?(?:connect (?:ECONNREFUSED|ENETUNREACH|EHOSTUNREACH)|getaddrinfo ENOTFOUND)(?: [^\s]+)?$/i.test(message)) {
    return "connectivity failure. Check connection";
  }
  return "cause unknown. Check CLI version, login and connection";
}

function roleModels() {
  const { modelVocabulary } = require("./scripts/lib/model-vocabulary.js");
  const { PROFILE_EFFORTS } = require("./scripts/lib/user-profiles.js");
  const { command, args } = codexInvocation(modelVocabulary("codex").roleCatalogArgs);
  const result = spawnSync(command, args, {
    shell: false, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8",
    timeout: 30000, killSignal: "SIGKILL", maxBuffer: 16 * 1024 * 1024, windowsHide: true,
  });
  const failed = result.error || result.status !== 0;
  const cause = failed ? catalogCause(result) : "invalid or empty catalog. Check CLI version";
  const unavailable = new Error("Cannot read a usable Codex model catalog: " + cause +
    ", then verify codex debug models and run ospec-agent --models again");
  if (failed) throw unavailable;
  let models;
  try {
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

const stop = "Do not retry reviews. Reconcile ospec next and git status before continuing";

function roleFailure(child) {
  if (!child.error && child.status === 0) return null;
  const code = child.error?.code;
  if (!child.pid && ["ENOENT", "EACCES", "EPERM", "ENOEXEC"].includes(code)) {
    return "Role not started: spawn " + code + ". Check executable and permissions before launch";
  }
  const state = child.pid || child.signal || Number.isInteger(child.status) && !child.error
    ? "Role started" : "Role start unknown";
  const reason = code === "ETIMEDOUT" ? "Role timed out" :
    "Role failed: " + (code ?? child.signal ?? child.status) + " (cause unknown)";
  return state + " (execution): " + reason + ". " + stop;
}

function resultFailure(role, stdout) {
  const { delegationOutcome } = require("./scripts/lib/delegation-outcomes.js");
  const output = stdout.toString("utf8").trim();
  const partial = ["review-trust", "review-correction"].includes(role) && /^Incomplete trust review\b/.test(output);
  const outcome = delegationOutcome({ role, stage: "result", process: "completed", output, partial });
  if (outcome.result === "complete") return null;
  if (outcome.result === "absent") return "Role returned an empty result";
  if (outcome.result === "incomplete") {
    console.error(output);
    return "Partial trust review. Leave the review pending. Do not retry";
  }
  return "Role returned a malformed result";
}

let stage = "setup";

function main(role, argv) {
  if (process.env.OSPEC_PLUGIN_ROLE) throw new Error("Recursive role invocation refused");
  if (role === "--models" && argv.length === 0) {
    stage = "catalog";
    console.log(JSON.stringify(roleModels()));
    return 0;
  }
  const rolesPath = path.join(__dirname, "roles.json");
  const roles = JSON.parse(fs.readFileSync(rolesPath, "utf8"));
  stage = "profile";
  const profile = roleProfile(role, argv);
  const args = roleCommand(role, roles, profile, __dirname);
  stage = "task input";
  const input = fs.readFileSync(0, "utf8");
  if (!input.trim()) throw new Error("Expected role task on stdin");
  const guide = roles[role].instructions.replaceAll("<plugin-root>", () => __dirname);
  stage = "executable";
  const invocation = codexInvocation(args);
  if (process.platform === "win32" && args.includes("--ignore-user-config")) {
    stage = "sandbox preflight";
    checkWindowsReadAccess();
  }
  if (process.platform === "linux") {
    // A nested sandbox can fail before the role's first tool call. Probe it
    // locally without the task or a model request, keeping the role policy intact.
    // A worker can start processes yet hang on Git's --stdin when the
    // sandbox denies shutdown(SHUT_WR). Exercise the same descriptor as Git.
    const worker = role === "idd-worker";
    const command = worker ? [process.execPath, "-e", `
      const { withGitStdin } = require(process.argv[1]);
      const child = withGitStdin("probe", options => require("node:child_process").spawnSync(process.execPath,
        ["-e", "const fs = require('node:fs'); fs.writeSync(1, fs.readFileSync(0))"],
        { ...options, encoding: "utf8", timeout: 3000, killSignal: "SIGKILL" }));
      if (child.error || child.status !== 0 || child.stdout !== "probe") process.exit(1);
    `, path.join(__dirname, "scripts/lib/git-stdin.js")] : ["/bin/true"];
    const mode = worker ? roles[role].sandbox : "read-only";
    stage = "sandbox preflight";
    const probe = spawnSync(invocation.command, ["sandbox", "-c", "sandbox_mode=" + JSON.stringify(mode), "--", ...command], {
      shell: false, stdio: "ignore", timeout: 10000, killSignal: "SIGKILL",
    });
    if (probe.error || probe.status !== 0) {
      stage += probe.error?.code === "ETIMEDOUT" ? " timed out" : " (cause unknown)";
      if (worker) throw new Error("Linux worker sandbox stdin preflight failed. Build in the main session");
      throw new Error("Linux sandbox preflight failed. Request host-approved execution " +
        "of bin/ospec-agent with its own sandbox intact.");
    }
  }
  stage = "catalog";
  const model = roleModels().find(entry => entry.slug === profile.model);
  if (!model) {
    throw new Error("Model unavailable. Check ospec-agent --models. For a saved model, justify a stronger choice " +
      "with --upgrade-from FLOOR or stop");
  }
  if (!model.efforts.includes(profile.effort)) {
    throw new Error("Unsupported effort for this model. Choose a compatible effort within the profile from ospec-agent --models");
  }
  stage = "execution";
  const child = spawnSync(invocation.command, invocation.args, {
    input: guide + "\n\n## Assigned task\n" + input, shell: false, stdio: ["pipe", "pipe", "inherit"], maxBuffer: 16 * 1024 * 1024,
    killSignal: "SIGKILL",
    env: { ...process.env, OSPEC_PLUGIN_ROLE: role },
  });
  // An update can retire the version whose paths the role received.
  const failure = roleFailure(child) ?? (fs.existsSync(rolesPath) ? null :
    "Role started (installation): Original plugin version unavailable. Discard the result. Open a new session and check ospec status and git status before continuing. Do not retry automatically");
  let problem = failure;
  if (!problem) {
    try {
      problem = resultFailure(role, child.stdout);
    } catch {
      problem = "Role finished but its result could not be checked";
    }
  }
  if (!problem) {
    process.stdout.write(child.stdout);
    return 0;
  }
  if (!failure) problem = "Role started (result): " + problem + ". " + stop;
  console.error(problem + ". No review evidence.");
  return child.status || 1;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv[2], process.argv.slice(3));
  } catch (error) {
    const message = stage === "execution" ? "Role start unknown (execution). " + stop :
      "Role not started (" + stage + "): " + error.message + ". Resolve before launch";
    console.error(message + ". No review evidence.");
    process.exitCode = 1;
  }
}
module.exports = { roleCommand, roleProfile, roleFailure };
