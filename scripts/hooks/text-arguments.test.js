"use strict";

// E1.116: the shared cases of internal/testdata/text-arguments/, which the Go
// hook runs too (internal/hooks/textarguments_test.go), so both tell the same
// text a command line only carries from what it may run.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { evaluateToolUse } = require("./pre-tool-use.js");

// The marks of an automatic run change what the guard decides and make it
// record permission requests in the run's folder: these tests run outside one.
for (const name of ["OSPEC_AUTO_RUN", "OSPEC_AUTO_SESSION", "OSPEC_AUTO_ALLOW"]) delete process.env[name];

const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "internal", "testdata", "text-arguments", "cases.json"), "utf8"));
const ON_BRANCH = "fix/x";
const ON_DEFAULT = "main";

// A clean tree on `branch`, the default one being main.
function gitRunner(branch) {
  return (args) => {
    if (args.includes("symbolic-ref")) return "origin/main";
    return args.includes("--show-current") ? branch : "";
  };
}

function decide(t, command, { tool = "Bash", platform = "linux", branch = ON_BRANCH } = {}) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "text-arguments-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const result = evaluateToolUse({ tool_name: tool, tool_input: { command } }, { workspace, platform, gitRunner: gitRunner(branch) });
  return result?.hookSpecificOutput?.permissionDecision ?? "allow";
}

test("the rules read a command line without the text it only carries", (t) => {
  for (const { why, command, decision } of CASES) {
    assert.equal(decide(t, command), decision, `${why}: ${command}`);
  }
});

test("on Windows, and outside the hosts' shell tools, the rules read the line as written", (t) => {
  const command = 'echo "git reset --hard"';
  for (const tool of ["Bash", "bash", "Shell", "run_command"]) {
    assert.equal(decide(t, command, { tool }), "allow", tool);
    assert.equal(decide(t, command, { tool, platform: "win32" }), "ask", tool);
  }
  for (const tool of ["PowerShell", "run_in_terminal", "mcp__remote__run_command", "mcp__remote__bash", "unknownTool", ""]) {
    assert.equal(decide(t, command, { tool }), "ask", tool);
  }
});

test("a command line that only mentions git commit is not a commit", (t) => {
  for (const command of [
    'echo "luego haz git commit"',
    'OSPEC=/opt/ospec/bin/ospec; $OSPEC record gate --answer "haz git commit"',
    "gh issue create --body-file - <<'EOF'\ngit commit\nEOF",
  ]) {
    assert.equal(decide(t, command, { branch: ON_DEFAULT }), "allow", command);
  }
  for (const command of ['git commit -m "x"', "bash -c 'git commit -m x'", 'echo "git commit" | sh']) {
    assert.equal(decide(t, command, { branch: ON_DEFAULT }), "ask", command);
  }
});

test("any number of scripts keeps the deny of the line", (t) => {
  assert.equal(decide(t, `${"sh -c x; ".repeat(150000)}git push --force`), "deny");
});

test("reading the text of a line stays linear on adversarial commands", (t) => {
  const n = 20000;
  for (const command of [
    'echo "a" '.repeat(n),
    "echo 'a".repeat(n),
    'echo "\\'.repeat(n),
    "echo ${A} ".repeat(n),
    `echo ${"${".repeat(n)}`,
    `echo "${"$A".repeat(n)}"`,
    `echo $${"A".repeat(n)}[`,
    `git commit -m "$(cat <<'E'\n${"(".repeat(n)}${"\n".repeat(n)}E\n)"`,
    "A=/x/ospec; $A record; ".repeat(n),
    "git commit -m \"$(cat <<'E'\nx\nE\n)\" ".repeat(n),
    "git commit -F - <<'E'\nx\nE\n".repeat(n),
    `${"cat <<'E' ".repeat(n)}\n${"x\n".repeat(n)}`,
    "x | cat ".repeat(n),
    "1>&2 ".repeat(n),
    "git -C a ".repeat(n),
    "# ' \n".repeat(n),
    "A=/x && ".repeat(n),
    `cat <<E\n${"$A ".repeat(n)}\nE`,
    `sh -c ${"a ".repeat(n)}`,
  ]) {
    const started = process.hrtime.bigint();
    decide(t, command);
    assert.ok(process.hrtime.bigint() - started < 5_000_000_000n, `slow: ${command.slice(0, 40)}`);
  }
});
