"use strict";

// The native hooks ask for data only. They own the permission decision.
const { addSpecDrift, createWorkspaceGitRunner } = require("../session-start.js");
const workspace = process.cwd();
const runner = createWorkspaceGitRunner(workspace, Number(process.argv[3]));
const result = {};
if (process.argv[2] === "commit") {
  result.message = require("../pre-tool-use.js").commitDriftReason(workspace, runner);
} else {
  const { parseCapabilities, capabilityNames } = require("../../lib/capability-registry.js");
  result.capabilities = capabilityNames(parseCapabilities(require("node:fs").readFileSync(0, "utf8")));
  addSpecDrift(result, workspace, runner);
  result.message = result.systemMessage;
}
process.stdout.write(JSON.stringify(result));
