"use strict";

// End-to-end against the real target CLIs. The unit/golden/real-repo suites use
// the in-repo node validator; these tests instead drive the actual `claude` CLI
// against a freshly generated tree, catching drift between our assumptions and
// the tool's real loader. They self-skip when the CLI is not installed, so CI and
// laptops without the binary stay green while machines that have it get coverage.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runConfigure, isWindowsInteropPath, resolveBinFromPath, spawnCliSync } = require("./cli.js");
const { MOD_NAME, buildClaudeMarketplace } = require("./claude-marketplace.js");

const ROOT = path.resolve(__dirname, "..", "..");

function findCli(bins, args = ["--version"]) {
  for (const bin of bins) {
    // Resolve through PATH first so Windows npm shims (.cmd) spawn via cmd.exe.
    const resolved = resolveBinFromPath(bin) || bin;
    const probe = spawnCliSync(resolved, args, { stdio: "ignore" });
    if (!probe.error && probe.status === 0) {
      return resolved;
    }
  }
  return null;
}

function tmpOut(t, label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `ospec-e2e-${label}-`));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// resolveClaudeBin() already nulls interop paths, so classify from the raw PATH
// resolution to tell "not installed" apart from "Windows interop under /mnt".
const claudeRaw = resolveBinFromPath("claude");
const claudeInterop = Boolean(claudeRaw && isWindowsInteropPath(claudeRaw));
const claudeBin = claudeInterop ? null : findCli(["claude", "claude.cmd", "claude.exe"]);
const codexBin = findCli(["codex", "codex.cmd", "codex.exe"]);

// Since Claude Code 2.1.336, `plugin validate` warns that claude.ai refuses a
// plugin with files in bin/. Claude Code loads it and puts bin/ on the session
// PATH, which `! ospec router install` needs, so the plugin keeps bin/ospec
// (#590): that warning, by its `path`, is the only issue the report may carry.
function unacceptedIssues(report) {
  const issues = [];
  for (const part of [report.manifest, ...(report.contents || [])]) {
    for (const error of part?.errors || []) issues.push(`error ${error.path}: ${error.message}`);
    for (const warning of part?.warnings || []) {
      if (warning.path !== "bin") issues.push(`warning ${warning.path}: ${warning.message}`);
    }
  }
  return issues;
}

test("claude plugin validate report: the bin/ warning is the only issue accepted", () => {
  const binWarning = { path: "bin", message: "claude.ai refuses a plugin with files in its bin/ folder", code: null };
  const report = (contents) => ({ manifest: { errors: [], warnings: [] }, contents });
  assert.deepEqual(unacceptedIssues(report([])), []);
  assert.deepEqual(unacceptedIssues(report([{ errors: [], warnings: [binWarning] }])), []);
  assert.deepEqual(
    unacceptedIssues(report([{ errors: [], warnings: [binWarning, { path: "skills/idd", message: "unknown field" }] }])),
    ["warning skills/idd: unknown field"],
  );
  assert.deepEqual(unacceptedIssues(report([{ errors: [{ path: "bin", message: "not executable" }], warnings: [] }])), [
    "error bin: not executable",
  ]);
  assert.deepEqual(
    unacceptedIssues({ manifest: { errors: [], warnings: [{ path: "version", message: "missing" }] }, contents: [] }),
    ["warning version: missing"],
  );
});

// Validate Harness runs this e2e with the Claude Code it pins: from 2.1.336 on,
// that version gives the bin/ warning, so CI keeps covering its acceptance.
test("claude plugin validate in CI: Validate Harness pins Claude Code 2.1.336 or later", () => {
  const workflow = fs.readFileSync(path.join(ROOT, ".github", "workflows", "validate-harness.yml"), "utf8");
  const pins = workflow
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith("#"))
    .map((line) => /@anthropic-ai\/claude-code@(\d+)\.(\d+)\.(\d+)/.exec(line))
    .filter(Boolean);
  assert.equal(pins.length, 1, "Validate Harness installs one pinned Claude Code");
  const [major, minor, patch] = pins[0].slice(1).map(Number);
  const atLeast = major !== 2 ? major > 2 : minor !== 1 ? minor > 1 : patch >= 336;
  assert.ok(atLeast, `Validate Harness pins Claude Code ${pins[0].slice(1).join(".")}, older than 2.1.336`);
});

test(
  "E2E: the real claude CLI validates the generated claude plugin tree",
  { skip: claudeBin ? false : claudeInterop ? "claude interop de Windows bajo /mnt" : "claude CLI not installed" },
  (t) => {
    const out = tmpOut(t, "claude");
    runConfigure({ sourceDir: ROOT, target: "claude", outDir: out, validate: false });

    const result = spawnCliSync(claudeBin, ["plugin", "validate", "--strict", "--json", out], {
      encoding: "utf8",
    });
    const output = `claude plugin validate failed:\n${result.stdout}\n${result.stderr}`;
    let report;
    try {
      report = JSON.parse(result.stdout);
    } catch {
      assert.fail(output);
    }

    assert.deepEqual(unacceptedIssues(report), [], output);
    if (result.status !== 0) {
      const binWarning = (report.contents || []).some((part) => (part.warnings || []).some((warning) => warning.path === "bin"));
      assert.ok(binWarning && report.success === false, output);
    }
  },
);

// E1.80: the optional mod is a second plugin of the marketplace. Claude Code
// validates the copy the build publishes, with no issue at all, and runs the
// mod's own tests from a copy of its source, since `claude plugin test` reads
// the folder it is given.
test(
  "E2E: the real claude CLI validates the published ospec-workflow-mod and passes its tests",
  { skip: claudeBin ? false : claudeInterop ? "claude interop de Windows bajo /mnt" : "claude CLI not installed" },
  (t) => {
    const out = tmpOut(t, "claude-mod");
    const build = buildClaudeMarketplace(
      { source: ROOT, out: path.join(out, "marketplace"), validate: false, marketplaceName: "ospec-tools", pluginName: "ospec-workflow" },
      { runConfigure: () => ({ exitCode: 0, validation: null }), validateAttributionSentinels: () => [] },
    );
    assert.ok(build.modDir, "the build publishes the mod");

    const validate = spawnCliSync(claudeBin, ["plugin", "validate", "--strict", "--json", build.modDir], { encoding: "utf8" });
    const validateOutput = `claude plugin validate failed:\n${validate.stdout}\n${validate.stderr}`;
    assert.equal(validate.status, 0, validateOutput);
    assert.equal(JSON.parse(validate.stdout).success, true, validateOutput);

    const source = path.join(out, MOD_NAME);
    fs.cpSync(path.join(ROOT, "mods", "claude", MOD_NAME), source, { recursive: true });
    const tests = spawnCliSync(claudeBin, ["plugin", "test", source], { encoding: "utf8" });
    assert.equal(tests.status, 0, `claude plugin test failed:\n${tests.stdout}\n${tests.stderr}`);
  },
);

// Codex has no equivalent "plugin validate" CLI subcommand documented yet
// (the installer/CLI bridge is Bloque 5.2/5.3, out of scope for 5.1); this
// entry self-skips whenever a `codex` binary is not on PATH, and otherwise
// only confirms the generated tree is at least well-formed enough for the
// binary to start against it (deep validation against the real loader is
// deferred to the installer bloque, matching validate-codex.js's own scope
// note on the hooks bridge).
test(
  "E2E: the real codex CLI is present and the generated codex tree is non-empty (deep validation deferred to 5.2/5.3)",
  { skip: codexBin ? false : "codex CLI not installed" },
  (t) => {
    const out = tmpOut(t, "codex");
    const result = runConfigure({ sourceDir: ROOT, target: "codex", outDir: out, validate: false });

    assert.ok(result.files.length > 0, "codex must generate a non-empty tree");
  },
);
