"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const test = require("node:test");
const { buildCodexMarketplace } = require("./codex-marketplace.js");
const { ensurePlugin } = require("./codex-marketplace-install.js");
const { nativePlan, migrate } = require("./codex-migration.js");
const { packNode } = require("./codex-node.js");
const api = require("./install-codex.js");

const source = path.resolve(__dirname, "../..");
const read = file => fs.readFileSync(file, "utf8");
const json = file => JSON.parse(read(file));
const pluginId = "ospec-workflow@ospec-tools";

function folder(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-codex ñ "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  return temp;
}

test("the release catalogs coexist and Codex gets just the Codex protocol and public skills", t => {
  const out = folder(t);
  const claude = path.join(out, ".claude-plugin/marketplace.json");
  fs.mkdirSync(path.dirname(claude));
  fs.writeFileSync(claude, "Claude");
  const root = buildCodexMarketplace({ out, validate: false });
  assert.equal(read(claude), "Claude");
  const market = json(path.join(out, ".agents/plugins/marketplace.json"));
  assert.equal(market.name, "ospec-tools");
  assert.deepEqual(market.plugins.map(p => p.name), ["ospec-workflow"]);
  assert.equal(path.resolve(out, market.plugins[0].source.path), root);
  const manifest = json(path.join(root, ".codex-plugin/plugin.json"));
  assert.equal(manifest.version, require("../../package.json").version);
  const config = json(path.join(root, manifest.hooks));
  assert.deepEqual(Object.keys(config), ["hooks"]);
  assert.equal(Object.keys(config.hooks).length, 6);
  const commands = Object.values(config.hooks).map(([group]) => group.hooks[0]);
  const lines = ["C:\\Codex", "C:\\Users\\Con Espacios\\Codex"].flatMap(dir =>
    commands.map(hook => hook.commandWindows.replaceAll("${PLUGIN_ROOT}", dir)));
  const windows = process.platform === "win32";
  const parsed = require("node:child_process").spawnSync(windows ? "powershell.exe" : "pwsh",
    ["-NoProfile", "-NonInteractive", "-Command",
      '$ErrorActionPreference = "Stop"; foreach ($line in $env:HOOKS.Split([char]10)) { [void][scriptblock]::Create($line) }'],
    { env: { ...process.env, HOOKS: lines.join("\n") }, stdio: ["ignore", "pipe", "pipe"], timeout: 30000, encoding: "utf8" });
  if (windows || parsed.error?.code !== "ENOENT") {
    assert.equal(parsed.status, 0, parsed.error?.message || parsed.stderr);
  }
  for (const { command, commandWindows } of commands) {
    assert.match(command, /^"\$\{PLUGIN_ROOT\}\/bin\/node" "\$\{PLUGIN_ROOT\}\/codex-plugin-runtime\.js" [a-z-]+$/);
    const event = command.split(" ").at(-1);
    assert.equal(commandWindows, '& "${PLUGIN_ROOT}\\bin\\node.exe" "${PLUGIN_ROOT}\\codex-plugin-runtime.js" ' + event);
  }
  const protocol = read(path.join(root, "skills/idd/SKILL.md")).replace(/\s+/g, " ");
  const delegation = read(path.join(root, "skills/idd/references/delegation.md"));
  assert.match(delegation.replace(/\s+/g, " "), /Only the conductor runs close/);
  for (const file of ["scripts/ospec.js", "scripts/lib/auto-conductor.js"]) {
    assert.equal(read(path.join(root, file)), read(path.join(source, file)));
  }
  assert.match(protocol, /prefer `request_user_input` or `functions\.request_user_input_async`/);
  assert.match(protocol, /outside approvals and `ospec auto`.*`open-facts` or `user-decision` with options/);
  assert.match(protocol, /Else ask in chat\. Wait for an explicit user reply\. Neither preselection nor async return counts/);
  assert.match(protocol, /For gates read `references\/approvals\.md` first and end your turn/);
  assert.doesNotMatch(protocol, /\{\{\/?[a-z-]+\}\}|not a question tool/);
  const approvals = read(path.join(root, "skills/idd/references/approvals.md")).replace(/\s+/g, " ");
  assert.match(approvals, /Discard stale replies/);
  assert.match(approvals, /A tool result alone proves no authorship\. Never claim `user-dialog` or `delegated`/);
  assert.doesNotMatch(manifest.description, /sdd|openspec/i);
  assert.doesNotMatch(read(path.join(root, "AGENTS.md")), /sdd/i);
  for (const file of fs.readdirSync(path.join(root, "skills"), { recursive: true })) {
    assert.doesNotMatch(file, /sdd-/i);
    if (path.basename(file) === "SKILL.md") {
      assert.doesNotMatch(read(path.join(root, "skills", file)), /^description:.*sdd/im);
    }
  }
  for (const file of [".codex", "skills/commands", "phase-guides", "hooks.json", ".mcp.json",
    "scripts/phase-completion-run.js", "scripts/route-dispatch-run.js", "scripts/archive-transaction-run.js", "scripts/validate-phase.js"]) {
    assert.ok(!fs.existsSync(path.join(root, file)), file);
  }
  const roles = json(path.join(root, "roles.json"));
  assert.ok(roles["idd-explorer"] && roles["idd-worker"] && roles["review-trust"]);
  assert.deepEqual(Object.keys(roles).filter(name => name.startsWith("sdd-")), []);
  assert.doesNotMatch(JSON.stringify(roles), /__OSPEC_RUNTIME_DIR__/);
  assert.doesNotMatch(read(path.join(root, "model-policy.json")), /sdd-/);
  const { roleProfile, roleCommand } = require(path.join(root, "codex-plugin-agent.js"));
  const options = { homedir: () => out, env: {} };
  require("../lib/user-models.js").writeUserModels("codex", { premium: "test-model" }, options);
  const pick = (role, ...argv) => roleProfile(role, argv, options);
  for (const role of Object.keys(roles)) {
    const selection = pick(role, "--model", "chosen", "--effort", "low");
    const args = roleCommand(role, roles, selection, root);
    assert.equal(args[args.indexOf("--model") + 1], "chosen");
    assert.ok(args.includes('model_reasoning_effort="low"'));
  }
  const role = "review-trust";
  for (const argv of [[], ["--model", "chosen"], ["--effort", "high"],
    ["--model", "chosen", "--model", "other", "--effort", "high"],
    ["--model", "chosen", "--effort", "high", "--sandbox", "workspace-write"]]) {
    assert.throws(() => pick(role, ...argv), /--model.*--effort/);
  }
  for (const model of ["", " ", "inherit", "inferido", "session", "premium", "--flag", "a\nb"]) {
    assert.throws(() => pick(role, "--model", model, "--effort", "high"), /--model/);
  }
  for (const effort of ["", "max", "ultra", "unknown"]) {
    assert.throws(() => pick(role, "--model", "chosen", "--effort", effort), /--effort/);
  }
  require("../lib/user-profiles.js").saveUserProfile("test", {
    reviewers: { model: "test-profile", effort: "medium" }, worker: { effort: "high" }, explorer: { model: "reader" },
  }, { ...options, activate: true });
  assert.throws(() => pick(role), /--model.*--effort/);
  assert.throws(() => pick("idd-worker", "--model", "chosen", "--effort", "medium"), /floor/);
  assert.throws(() => pick("idd-explorer", "--model", "chosen", "--effort", "high"), /--upgrade-from/);
  for (const name of Object.keys(roles).filter(name => name.startsWith("review-"))) {
    assert.throws(() => pick(name, "--model", "test-profile", "--effort", "low"), /floor/);
    assert.throws(() => pick(name, "--model", "other", "--effort", "high", "--upgrade-from", "stale"), /--upgrade-from/);
    const selection = pick(name, "--model", "stronger", "--effort", "xhigh", "--upgrade-from", "test-profile");
    assert.deepEqual(selection, { model: "stronger", effort: "xhigh" });
  }
  const args = roleCommand(role, roles, pick(role, "--model", "test-profile", "--effort", "medium"), root);
  assert.equal(args[args.indexOf("--model") + 1], "test-profile");
  assert.ok(args.includes('model_reasoning_effort="medium"'));
  assert.throws(() => buildCodexMarketplace({ out, validate: false }), /fresh/);
});

test("a CRLF checkout produces an IDD-only router and model policy and a Unix launcher with LF", t => {
  const original = fs.readFileSync;
  const inputs = new Set(["rules/ospec-router.instructions.md", "models.yaml", "scripts/configure/codex-plugin-runtime.sh"]
    .map(file => path.join(source, file)));
  const files = t.mock.method(fs, "readFileSync", (file, ...args) => {
    const data = original(file, ...args);
    return typeof data === "string" && inputs.has(file) ? data.replace(/\r?\n/g, "\r\n") : data;
  });
  const root = buildCodexMarketplace({ out: folder(t), validate: false });
  files.mock.restore();
  const router = read(path.join(root, "AGENTS.md"));
  assert.match(router, /## IDD by default/);
  assert.doesNotMatch(router, /\bsdd\b/i);
  assert.doesNotMatch(read(path.join(root, "models.yaml")), /^  sdd-/m);
  assert.doesNotMatch(read(path.join(root, "model-policy.json")), /sdd-/);
  const launcher = path.join(root, "bin/node");
  assert.match(read(launcher), /^#!\/bin\/sh\n/);
  assert.doesNotMatch(read(launcher), /\r/);
  if (process.platform !== "win32") fs.accessSync(launcher, fs.constants.X_OK);
});

test("Codex trust coverage distinguishes partial checks in native and marketplace roles only", t => {
  const { runConfigure } = require("./cli.js");
  const generate = target => runConfigure({ sourceDir: source, target, outDir: folder(t), validate: false }).files;
  const native = generate("codex");
  const root = buildCodexMarketplace({ out: folder(t), validate: false });
  const roles = json(path.join(root, "roles.json"));
  assert.equal(native.some(file => file.path.endsWith("/ospec-agent") || file.path.endsWith("codex-plugin-agent.js")), false);
  const partial = /Incomplete trust review|Assess every obligation independently|cite file:line or identifiable supplied evidence|static defensive assessment|external provenance/;
  for (const name of ["review-trust", "review-correction"]) {
    const toml = native.find(file => file.path === `.codex/agents/${name}.toml`).content;
    assert.match(toml, /^sandbox_mode = "read-only"$/m);
    for (const guide of [toml, roles[name].instructions]) {
      assert.match(guide, /Complete the static defensive assessment in one pass.*every requested path/);
      assert.match(guide, /open-ended searches.*tests or scans.*external provenance.*hypothetical deployments/);
      assert.match(guide, /same file.*each.*control/i);
      assert.match(guide, /source, diff, test assertions and supplied results.*before declaring.*gap/);
      assert.match(guide, /IDD.*result_contract.*JSON.*request_digest.*reviewed.*cites/);
      assert.match(guide, /Only if.*essential evidence.*inaccessible.*required check.*undecidable/);
      if (name === "review-trust") {
        assert.match(guide, /request_log.*local contracts.*README.*exact boundaries/);
        assert.match(guide, /Trace applicable controls.*predecessor findings/);
        assert.match(guide, /complete even with blocking findings.*findings: \[\]/);
        assert.doesNotMatch(guide, /Return one outcome per frozen ID/);
      } else {
        assert.match(guide, /Return one outcome per frozen ID.*unresolved.*regression evidence/);
        assert.doesNotMatch(guide, /Trace applicable controls/);
      }
      assert.match(guide, /Incomplete trust review/);
      assert.match(guide, /Assess every obligation independently.*reading all paths.*insufficient/);
      assert.match(guide, /Identify explicit defensive requirements without narrowing scope/);
      assert.match(guide, /For each verified item cite file:line or identifiable supplied evidence/);
      assert.match(guide, /List every unchecked obligation as pending/);
      assert.match(guide, /explicit defensive requirements/);
      assert.match(guide, /verified and pending/);
      assert.match(guide, /plain text.*no approval or JSON/);
      assert.match(guide, /Include 'Show both lists to the user.*Leave the review pending/);
      assert.match(guide, /Never retry.*replace the reviewer.*review record.*review validate/);
      if (name === "review-correction") assert.match(guide, /only to IDD trust corrections.*owner.*trust.*frozen IDs and criteria/);
    }
    assert.equal(roles[name].sandbox, "read-only");
  }
  for (const file of native.filter(file => file.path.endsWith(".toml"))) {
    if (!/\/review-(trust|correction)\.toml$/.test(file.path)) assert.doesNotMatch(file.content, partial, file.path);
  }
  for (const [name, role] of Object.entries(roles)) {
    if (!["review-trust", "review-correction"].includes(name)) assert.doesNotMatch(role.instructions, partial);
  }
  for (const router of [native.find(file => file.path === "AGENTS.md").content, read(path.join(root, "AGENTS.md"))]) {
    assert.doesNotMatch(router, partial);
  }
  for (const target of ["claude", "antigravity", "cursor", "github-copilot", "opencode", "vscode"]) {
    for (const file of generate(target)) assert.doesNotMatch(file.content, partial, file.path);
  }
});

test("the packaged explorer can read files using commands without running the project", t => {
  const root = buildCodexMarketplace({ out: folder(t), validate: false });
  const explorer = json(path.join(root, "roles.json"))["idd-explorer"];
  assert.equal(explorer.sandbox, "read-only");
  assert.doesNotMatch(explorer.instructions, /never edit a file, run a command/);
  assert.match(explorer.instructions, /read-only commands/);
  assert.match(explorer.instructions, /Never edit files, run project code or tests/);
});

function packagedLauncher(t) {
  const out = folder(t);
  const root = buildCodexMarketplace({ out, validate: false });
  const shim = path.join(out, "node_modules/@openai/codex/bin/codex.js");
  fs.mkdirSync(path.dirname(shim), { recursive: true });
  fs.writeFileSync(shim, `
    const fs = require("node:fs");
    const args = process.argv.slice(2);
    if (args[0] === "sandbox") {
      if (process.platform === "win32") fs.writeFileSync(1, "ospec-read-ok\\r\\n");
      process.exit(0);
    }
    if (args.join(" ") === "debug models") {
      if (fs.readFileSync(0, "utf8")) throw Error("task leaked");
      fs.writeFileSync(2, fs.existsSync("diagnostic") ? fs.readFileSync("diagnostic") : "private diagnostic");
      fs.writeFileSync(1, fs.readFileSync("catalog"));
      process.exitCode = Number(process.env.CATALOG_STATUS);
    } else {
      fs.appendFileSync("started", JSON.stringify(args) + "\\n");
      fs.writeFileSync(2, "role diagnostic\\n");
      fs.writeFileSync(1, fs.readFileSync("answer"));
      if (fs.existsSync("move-plugin")) {
        const root = fs.readFileSync("move-plugin", "utf8");
        fs.renameSync(root, root + ".old");
      }
    }
  `);
  if (process.platform !== "win32") {
    fs.writeFileSync(path.join(out, "codex"), '#!/bin/sh\nexec "$NODE" "$SHIM" "$@"\n', { mode: 0o700 });
  }
  const profiles = path.join(out, "profiles.yaml");
  const started = path.join(out, "started");
  const catalog = path.join(out, "catalog");
  fs.writeFileSync(path.join(out, "task"), "private task");
  fs.writeFileSync(path.join(out, "answer"), "status: built\nnext: close\nfiles: a.js\nrisks: none");
  function run(args, status = 0) {
    const stdio = ["task", "output", "error"].map((file, i) => fs.openSync(path.join(out, file), i ? "w" : "r"));
    try {
      const result = require("node:child_process").spawnSync(process.execPath,
        [path.join(root, "codex-plugin-agent.js"), ...args], {
          cwd: out, stdio, env: {
            PATH: out, HOME: out, NODE: process.execPath, SHIM: shim, OSPEC_PROFILES_FILE: profiles, CATALOG_STATUS: String(status),
            SystemRoot: process.env.SystemRoot,
          },
        });
      assert.ifError(result.error);
      return { status: result.status, stdout: read(path.join(out, "output")), stderr: read(path.join(out, "error")) };
    } finally {
      stdio.forEach(fd => fs.closeSync(fd));
    }
  }
  const choice = (role, model, effort = "high", ...extra) => [role, "--model", model, "--effort", effort, ...extra];
  const visible = { slug: "fresh", description: "For coding", visibility: "list",
    supported_reasoning_levels: [{ effort: "medium" }, { effort: "high" }, { effort: "max" }],
    base_instructions: "private".repeat(160000) };
  return { out, root, run, profiles, started, catalog, choice, visible };
}

test("the launcher separates role diagnostics and rejects unusable results without retry", t => {
  const { out, run, started, catalog, choice, visible } = packagedLauncher(t);
  fs.writeFileSync(catalog, JSON.stringify({ models: [visible] }));
  const coverage = { request_digest: "sha256:" + "a".repeat(64), reviewed: [{ path: "a.js", cites: ["a.js:1"] }] };
  const clean = JSON.stringify({ ...coverage, findings: [] }, null, 2) + "\n";
  const partial = "Incomplete trust review\nLimit: cannot assess revocation\nVerified: expiry (a.js:1, supplied test rejectsExpired)\nPending: revocation in a.js";
  let count = 0;
  function check(role, answer, problem) {
    fs.writeFileSync(path.join(out, "answer"), answer);
    const result = run(choice(role, "fresh"));
    assert.equal(read(started).trim().split("\n").length, ++count);
    assert.match(result.stderr, /role diagnostic/);
    assert.equal(result.status, problem ? 1 : 0, result.stderr);
    assert.equal(result.stdout, problem ? "" : answer);
    if (problem) {
      assert.match(result.stderr, problem);
      assert.match(result.stderr, /No review evidence/);
      assert.doesNotMatch(result.stderr, /not started|private/);
    }
    return result;
  }
  check("review-trust", "  \n", /empty/i);
  for (const bad of ["private{", "{}", clean + "extra", '{"findings":[]}',
    JSON.stringify({ ...coverage, findings: [null] })]) check("review-trust", bad, /malformed/i);
  for (const role of ["review-trust", "review-correction"]) {
    assert.ok(check(role, partial, /partial/i).stderr.includes(partial));
    check(role, "Incomplete trust review\nLimit: candidate unavailable\nVerified: none\nPending: all paths", /partial/i);
  }
  for (const role of ["review-trust", "review-runtime", "review-efficiency", "review-evolution"]) {
    check(role, clean);
  }
  check("review-change", clean, /malformed/i);
  check("review-change", JSON.stringify({ status: "success", executive_summary: "Complete", artifacts: [],
    next_recommended: "none", risks: "None", skill_resolution: "injected", decision: {
      classification_status: "ambiguous", added_domains: [], reason: "ambiguity=classification-conflict;added=none",
    } }));
  check("review-trust", JSON.stringify({ ...coverage, findings: [{ severity: "BLOCKER", summary: "Fail",
    acceptance_criteria: "Fix", location: "a.js:1" }] }));
  check("review-correction", clean, /malformed/i);
  check("review-correction", JSON.stringify({ ...coverage, outcomes: [{ id: "F1", status: "resolved" }],
    regression: { detected: false, evidence: ["a.js:1"] } }));
  check("review-correction", JSON.stringify({ ...coverage,
    outcomes: [{ id: "expiry", status: "resolved" }, { id: "revocation", status: "unresolved" }],
    regression: { detected: true, evidence: ["a.js:1 now skips the revocation check"] } }));
  check("review-correction", JSON.stringify({ ...coverage, outcomes: [{ id: "expiry", status: "resolved" }],
    regression: { detected: false, evidence: [] } }), /malformed/i);
  check("idd-worker", "- **status:** `stuck`\n- next: check\n- files: none\n- risks: blocked");
  check("idd-worker", "status: built", /malformed/i);
  check("idd-explorer", "1. `kind`: bug — falla\n2. ambiguity: none\n3. paths:\n- a.js\n4. cites: a.js:1\n5. open facts: none\n6. out of scope: none");
  check("idd-explorer", "kind: invalid\nambiguity: none\npaths: a\ncites: a:1\nopen facts: none\nout of scope: none", /malformed/i);
});

test("the launcher rejects success when the plugin version disappears during a role", t => {
  const { out, root, run, started, catalog, choice, visible } = packagedLauncher(t);
  fs.writeFileSync(catalog, JSON.stringify({ models: [visible] }));
  const args = choice("idd-worker", "fresh");
  const stable = run(args);
  assert.equal(stable.status, 0, stable.stderr);
  fs.writeFileSync(path.join(out, "move-plugin"), root);
  const lost = run(args);
  assert.equal(fs.existsSync(root), false);
  assert.equal(read(started).trim().split("\n").length, 2);
  assert.equal(lost.status, 1);
  assert.equal(lost.stdout, "");
  assert.match(lost.stderr, /Role started.*installation/);
  assert.match(lost.stderr, /plugin version.*new session.*ospec status.*No review evidence/i);
  assert.doesNotMatch(lost.stderr, /not started|private/i);
});

test("catalog failures expose only confirmed causes before launch", t => {
  const { out, run, catalog, started, choice, visible } = packagedLauncher(t);
  fs.writeFileSync(catalog, JSON.stringify({ models: [visible] }));
  for (const [diagnostic, expected] of [
    ["ERROR: 401 Unauthorized", /authentication.*login/],
    ["error: connect ECONNREFUSED", /connectivity.*connection/],
    ["private 401 ECONNREFUSED", /cause unknown/],
    ["403 Forbidden", /cause unknown/],
  ]) {
    fs.writeFileSync(path.join(out, "diagnostic"), diagnostic);
    const result = run(choice("review-trust", "fresh"), 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Role not started.*catalog.*codex debug models/);
    assert.match(result.stderr, expected);
    assert.doesNotMatch(result.stderr, /private|401|ECONNREFUSED/);
    assert.equal(fs.existsSync(started), false);
  }
});

test("the packaged launcher checks each role against the current visible Codex models and efforts", t => {
  const { run, profiles, started, catalog, choice, visible } = packagedLauncher(t);
  const blocked = (args, message, status) => {
    const result = run(args, status);
    assert.equal(fs.existsSync(started), false, args.join(" "));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Role not started.*No review evidence/);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stdout + result.stderr, /private/);
  };
  fs.writeFileSync(catalog, JSON.stringify({ models: [visible, { ...visible, slug: "hidden", visibility: "hide" },
    { ...visible, slug: "unusable", supported_reasoning_levels: [{ effort: "ultra" }] }] }));
  blocked(choice("idd-explorer", "removed"), /--models/);
  blocked(choice("idd-worker", "hidden"), /--models/);
  blocked(choice("review-trust", "Fresh"), /--models/);
  blocked(choice("review-correction", "fresh", "xhigh"), /effort.*--models/);
  const list = run(["--models"]);
  assert.equal(list.status, 0, list.stderr);
  assert.deepEqual(JSON.parse(list.stdout), [{ slug: "fresh", description: "For coding", efforts: ["medium", "high"] }]);
  const args = choice("review-trust", "fresh");
  blocked(args, /codex debug models/, 1);
  for (const data of ["private invalid JSON", "{}", '{"models":[]}', '{"models":[{"slug":"fresh","visibility":"list"}]}']) {
    fs.writeFileSync(catalog, data);
    blocked(args, /codex debug models/);
  }
  fs.writeFileSync(catalog, JSON.stringify({ models: [visible] }));
  require("../lib/user-profiles.js").saveUserProfile("test", { reviewers: { model: "removed", effort: "high" } },
    { env: { OSPEC_PROFILES_FILE: profiles }, activate: true });
  blocked(choice("review-trust", "removed"), /--upgrade-from/);
  blocked(args, /--upgrade-from/);
  blocked(choice("review-trust", "fresh", "medium", "--upgrade-from", "removed"), /floor/);
  blocked(choice("review-trust", "absent", "high", "--upgrade-from", "removed"), /--models/);
});

test("Linux worker checks stdin EOF in its own sandbox before starting Codex", {
  skip: process.platform !== "linux",
}, t => {
  const out = folder(t);
  const root = buildCodexMarketplace({ out, validate: false });
  fs.writeFileSync(path.join(out, "codex"), `#!/bin/sh
echo "$*" >> calls
if [ "$1" = sandbox ]; then
  if [ "$3" != 'sandbox_mode="workspace-write"' ]; then exit 0; fi
  shift 4
  exec "$@"
fi
if [ "$*" = "debug models" ]; then
  echo '{"models":[{"slug":"selected","visibility":"list","supported_reasoning_levels":[{"effort":"high"}]}]}'
else
  printf '%s\\n' 'status: built' 'next: close' 'files: a.js' 'risks: none'
fi
`, { mode: 0o700 });
  // Simulate a child returning the expected bytes but never seeing EOF.
  fs.writeFileSync(path.join(out, "probe.cjs"), `
    if (process.execArgv.includes("-e")) {
      if (require("node:fs").realpathSync(require("node:os").tmpdir()) !== process.cwd()) process.exit(1);
      const cp = require("node:child_process");
      const spawn = cp.spawnSync;
      cp.spawnSync = (command, args, options) => {
        if (!process.env.BLOCK_ALL && options.input === undefined) {
          const stat = require("node:fs").fstatSync(options.stdio[0]);
          if (!stat.isFile() || stat.nlink || (stat.mode & 0o077)) process.exit(1);
          return spawn(command, args, options);
        }
        if (!(options.timeout > 0 && options.timeout < 10000)) process.exit(0);
        return { stdout: options.input, status: null, error: { code: "ETIMEDOUT" } };
      };
    }
  `);
  const task = path.join(out, "task");
  fs.writeFileSync(task, "private task");
  const launch = blocked => {
    const fd = fs.openSync(task, "r");
    try {
      return require("node:child_process").spawnSync(process.execPath,
        [path.join(root, "codex-plugin-agent.js"), "idd-worker", "--model", "selected", "--effort", "high"], {
          cwd: out, encoding: "utf8", stdio: [fd, "pipe", "pipe"], timeout: 20000,
          env: { PATH: out, HOME: out, TMPDIR: out, NODE_OPTIONS: "--require=./probe.cjs", BLOCK_ALL: blocked ? "1" : "" },
        });
    } finally {
      fs.closeSync(fd);
    }
  };
  const denied = launch(true);
  assert.ifError(denied.error);
  assert.match(denied.stderr, /not started.*sandbox.*stdin.*main session/);
  assert.notEqual(denied.status, 0);
  const calls = path.join(out, "calls");
  assert.doesNotMatch(read(calls), /private task|debug models|^exec /m);
  const ready = launch(false);
  assert.equal(ready.status, 0, ready.stderr);
  assert.match(read(calls), /^exec .*--sandbox workspace-write/m);
});

test("Linux checks sandbox readiness without passing the task or starting the model", {
  skip: process.platform !== "linux",
}, t => {
  const out = folder(t);
  const root = buildCodexMarketplace({ out, validate: false });
  const cli = path.join(out, "codex");
  const calls = path.join(out, "calls");
  fs.writeFileSync(cli, `#!/bin/sh
echo "$*" >> "$CALLS"
/bin/cat >> "$CALLS.$1"
if [ "$1" = sandbox ]; then exit "$PROBE_STATUS"; fi
if [ "$*" = "debug models" ]; then
  echo '{"models":[{"slug":"selected","visibility":"list","supported_reasoning_levels":[{"effort":"high"}]}]}'
  exit 0
fi
printf '%s\\n' 'kind: bug' 'ambiguity: none' 'paths: a.js' 'cites: a.js:1' 'open facts: none' 'out of scope: none'
exit "$EXEC_STATUS"
`, { mode: 0o700 });
  const launch = (status, exec = 0, choice = ["--model", "selected", "--effort", "high"]) => require("node:child_process").spawnSync(process.execPath,
    [path.join(root, "codex-plugin-agent.js"), "idd-explorer", ...choice], {
      cwd: out, encoding: "utf8", input: "read the project", env: {
        PATH: out, HOME: out, CALLS: calls, PROBE_STATUS: String(status), EXEC_STATUS: String(exec),
      },
    });
  const missing = launch(0, 0, []);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /not started.*--model.*--effort/);
  assert.equal(fs.existsSync(calls), false);
  const denied = launch(1);
  assert.match(denied.stderr, /not started/);
  assert.notEqual(denied.status, 0);
  assert.match(denied.stderr, /host-approved execution/);
  assert.equal(read(calls), 'sandbox -c sandbox_mode="read-only" -- /bin/true\n');
  const ready = launch(0);
  assert.equal(ready.status, 0, ready.stderr);
  assert.match(read(calls), /\nexec .*--sandbox read-only .*approval_policy="never"/);
  assert.match(read(calls), /--model selected -c model_reasoning_effort="high" -/);
  assert.equal(read(calls + ".sandbox"), "");
  assert.equal(read(calls + ".debug"), "");
  assert.match(read(calls + ".exec"), /\n## Assigned task\nread the project$/);
  const failed = launch(0, 17);
  assert.equal(failed.stdout, "");
  assert.equal(failed.status, 17);
  assert.match(failed.stderr, /Role failed.*17.*No review evidence/);
  assert.doesNotMatch(failed.stderr, /not started|timed out/);
  const { file } = require("../lib/user-profiles.js").saveUserProfile("test", { explorer: { model: "removed", effort: "high" } },
    { homedir: () => out, env: {}, activate: true });
  const saved = read(file);
  const upgraded = launch(0, 0, ["--model", "selected", "--effort", "high", "--upgrade-from", "removed"]);
  assert.equal(upgraded.status, 0, upgraded.stderr);
  assert.equal(read(file), saved);
});

test("Node packaging keeps license and verifies the uncompressed runtime", t => {
  const dir = folder(t);
  const license = path.join(source, "LICENSE");
  packNode(dir, "linux-x64", __filename, license);
  const archive = path.join(dir, "node-linux-x64.gz");
  const binary = require("node:zlib").gunzipSync(fs.readFileSync(archive));
  assert.deepEqual(binary, fs.readFileSync(__filename));
  assert.equal(read(archive + ".sha256").trim(), require("node:crypto").createHash("sha256").update(binary).digest("hex"));
  assert.equal(read(path.join(dir, "NODE-LICENSE")), read(license));
  assert.throws(() => packNode(dir, "../linux-x64", __filename, license), /Unsupported/);
});

function packageFixture(dir, version) {
  const archive = "bin/node-" + process.platform + "-" + process.arch + ".gz";
  for (const file of [".codex-plugin/plugin.json", "codex-plugin-runtime.js", "codex-plugin-agent.js", "roles.json",
    "skills/idd/SKILL.md", "hooks/hooks.json", "scripts/ospec.js",
    "bin/ospec", "bin/ospec-agent", "bin/node", "bin/node.exe", "bin/ospec.cmd", "bin/ospec-agent.cmd",
    archive, archive + ".sha256"]) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    const data = file === ".codex-plugin/plugin.json"
      ? { name: "ospec-workflow", version, hooks: "./hooks/hooks.json" } : {};
    fs.writeFileSync(path.join(dir, file), JSON.stringify(data), { mode: 0o755 });
  }
}

test("setup leaves disabled or compatible plugins alone and rejects an unknown Git source", t => {
  const root = folder(t);
  const version = "2.219.0";
  packageFixture(path.join(root, "plugins/cache/ospec-tools/ospec-workflow", version), version);
  for (const enabled of [true, false]) {
    const run = args => {
      assert.deepEqual(args, ["list", "--marketplace", "ospec-tools", "--json"]);
      return JSON.stringify({ installed: [{ pluginId, enabled, version }] });
    };
    const installerVersion = enabled ? version : "3.0.0";
    assert.equal(ensurePlugin({ run, root, installerVersion }), enabled ? "active" : "disabled");
  }
  const mixed = path.join(root, "plugins/cache/ospec-tools/ospec-workflow", version, "skills/sdd-orchestrator");
  fs.mkdirSync(mixed);
  fs.writeFileSync(path.join(mixed, "SKILL.md"), "legacy");
  const mixedPlugin = args => args[0] === "list" ? JSON.stringify({ installed: [{ pluginId, enabled: true, version }] }) :
    JSON.stringify({ marketplaces: [{ name: "ospec-tools", root, marketplaceSource: { sourceType: "local" } }] });
  assert.throws(() => ensurePlugin({ run: mixedPlugin, root, installerVersion: version }), /--marketplace/);
  const run = args => args[0] === "list" ? '{"installed":[]}' :
    JSON.stringify({ marketplaces: [{ name: "ospec-tools", root, marketplaceSource: { sourceType: "git", source: "other" } }] });
  assert.throws(() => ensurePlugin({ run, root }), /origen/);
});

for (const git of [false, true]) {
  test("setup upgrades " + (git ? "an old official Git release" : "the explicit local catalog") + " without downgrading", t => {
    const root = folder(t);
    const market = path.join(root, "catalog");
    const dir = path.join(market, "plugins/ospec-workflow-codex");
    const cache = v => path.join(root, "plugins/cache/ospec-tools/ospec-workflow", v);
    const meta = path.join(market, ".agents/plugins/marketplace.json");
    fs.mkdirSync(path.dirname(meta), { recursive: true });
    fs.writeFileSync(meta, JSON.stringify({ name: "ospec-tools", plugins: [{ name: "ospec-workflow",
      source: { source: "local", path: "./plugins/ospec-workflow-codex" } }] }));
    const marketplaceSource = git ? { sourceType: "git", source: "https://github.com/Snakeblack/ospec-workflow.git", ref: "release" }
      : { sourceType: "local", source: market };
    let version = "2.219.9";
    packageFixture(cache(version), version);
    packageFixture(dir, "2.219.10");
    const writes = [];
    function run(args) {
      if (args[0] === "list") return JSON.stringify({ installed: [{ pluginId, enabled: true, version }] });
      if (args[1] === "list") return JSON.stringify({ marketplaces: [{ name: "ospec-tools", root: market, marketplaceSource }] });
      writes.push(args);
      if (args[0] === "add") {
        version = json(path.join(dir, ".codex-plugin/plugin.json")).version;
        packageFixture(cache(version), version);
      }
    }
    const options = { run, root, local: git ? null : market, installerVersion: git ? "2.219.10" : "2.219.9" };
    if (!git) {
      const noPlugin = args => args[0] === "list" ? '{"installed":[]}' : run(args);
      assert.throws(() => ensurePlugin({ ...options, run: noPlugin, local: null }), /--marketplace/);
      assert.deepEqual(writes, []);
      assert.equal(ensurePlugin({ ...options, local: null }), "active");
    }
    assert.equal(ensurePlugin(options), "installed");
    assert.equal(version, "2.219.10");
    assert.deepEqual(writes, [...(git ? [["marketplace", "upgrade", "ospec-tools"]] : []), ["add", pluginId]]);
    writes.length = 0;
    packageFixture(dir, "2.219.8");
    assert.equal(ensurePlugin(options), "active");
    assert.deepEqual(writes, []);
    if (git) {
      delete marketplaceSource.ref;
      options.installerVersion = "2.219.11";
      assert.throws(() => ensurePlugin(options), /anterior al instalador/);
      assert.deepEqual(writes, [
        ["marketplace", "add", marketplaceSource.source, "--ref", "release"],
        ["marketplace", "upgrade", "ospec-tools"],
      ]);

      writes.length = 0;
      marketplaceSource.source = "https://github.com/snakeblack/ospec-workflow.git";
      packageFixture(dir, "2.219.11");
      assert.equal(ensurePlugin(options), "installed");
      assert.deepEqual(writes, [
        ["marketplace", "add", marketplaceSource.source, "--ref", "release"],
        ["marketplace", "upgrade", "ospec-tools"],
        ["add", pluginId],
      ]);
    }
    if (!git) {
      fs.unlinkSync(path.join(cache(version), "hooks/hooks.json"));
      assert.throws(() => ensurePlugin(options), /degradar/);
      packageFixture(dir, "2.219.11");
      fs.unlinkSync(path.join(dir, process.platform === "win32" ? "bin/node.exe" : "bin/node"));
      assert.throws(() => ensurePlugin(options), /runtime/);
      assert.deepEqual(writes, []);
    }
  });
}

test("shared skills stay inside the home both before activation and during migration", t => {
  const dir = folder(t);
  const home = path.join(dir, "home");
  const root = path.join(home, ".codex");
  const agents = path.join(home, ".agents");
  const external = path.join(dir, "external");
  const sink = { write() {} };
  fs.mkdirSync(home);
  const deps = { cwd: source, outDir: path.join(dir, "dist"), env: { CODEX_HOME: root }, homedir: () => home,
    findCodexBin: () => null, stdout: sink, stderr: sink };
  assert.equal(api.main(["--native", "--no-validate"], deps), 0);
  const plan = () => nativePlan({ root, home, source, api });
  const pending = plan();
  const changes = pending.changes.filter(item => item.backup.startsWith("skills" + path.sep));
  assert.ok(changes.some(item => item.file.endsWith("SKILL.md")));
  assert.ok(changes.some(item => item.file.endsWith(".ospec-workflow-install.json")));
  fs.renameSync(agents, external);
  fs.symlinkSync(external, agents, process.platform === "win32" ? "junction" : "dir");
  assert.throws(plan, /escapes target root|symlinked/);
  assert.throws(() => migrate(root, { changes }, api), /escapes target root|symlinked/);
  for (const item of changes) assert.deepEqual(fs.readFileSync(item.file), item.original);
});

test("native setup without the CLI cannot overlay an active or unverified marketplace plugin", t => {
  const home = folder(t);
  const root = path.join(home, "profile");
  fs.mkdirSync(root);
  const config = path.join(root, "config.toml");
  const entry = '[plugins."' + pluginId + '"]\nenabled = ';
  let output = "";
  const sink = { write: msg => { output += msg; } };
  const deps = { cwd: source, outDir: path.join(home, "dist"), env: { CODEX_HOME: root }, homedir: () => home,
    findCodexBin: () => null, stdout: sink, stderr: sink, marketplaceDefault: true };
  const install = option => api.main(["--no-validate", option], deps);
  fs.writeFileSync(config, entry + "true\n");
  assert.equal(install("--with-sdd"), 1, output);
  assert.match(output, /plugin ospec-workflow/);
  assert.deepEqual(fs.readdirSync(root), ["config.toml"]);
  assert.equal(read(config), entry + "true\n");
  fs.writeFileSync(config, "# personal\n");
  const cache = path.join(root, "plugins/cache/ospec-tools/ospec-workflow");
  fs.mkdirSync(cache, { recursive: true });
  assert.equal(install("--native"), 1, output);
  assert.deepEqual(fs.readdirSync(root).sort(), ["config.toml", "plugins"]);
  assert.equal(fs.existsSync(path.join(home, ".agents/skills")), false);
  fs.rmdirSync(cache);
  fs.writeFileSync(config, entry + "false\n");
  assert.equal(install("--with-sdd"), 0, output);
  assert.ok(fs.existsSync(path.join(home, ".agents/skills/sdd-orchestrator/SKILL.md")));
});

test("native migration compares real generated bytes, keeps foreign hooks and backs up only owned changes", t => {
  const home = folder(t);
  const root = path.join(home, "custom home");
  const router = path.join(root, "AGENTS.md");
  const hooks = path.join(root, "hooks.json");
  const skills = path.join(home, ".agents/skills");
  fs.mkdirSync(root);
  fs.mkdirSync(skills, { recursive: true });
  const shared = path.join(home, ".agents/AGENTS.md");
  if (process.platform !== "win32") {
    fs.writeFileSync(shared, "user");
    fs.symlinkSync(shared, router);
  } else fs.writeFileSync(router, "user");
  const unrelated = { hooks: { SessionStart: [{ matcher: ".*", hooks: [{ type: "command", command: "echo user" }] }] } };
  fs.writeFileSync(hooks, JSON.stringify(unrelated));
  let output = "";
  const sink = { write: msg => { output += msg; } };
  const deps = { cwd: source, outDir: path.join(home, "dist"), env: { CODEX_HOME: root }, homedir: () => home,
    findCodexBin: () => null, stdout: sink, stderr: sink };
  assert.equal(api.main(["--no-validate", "--with-sdd"], { ...deps, marketplaceDefault: true }), 0, output);
  const phase = path.join(skills, "sdd-orchestrator/SKILL.md");
  assert.ok(fs.existsSync(phase));
  const pluginDeps = { ...deps, marketplaceDefault: true, findCodexBin: () => "codex",
    spawnSync: () => ({ status: 0, stdout: '{"installed":[]}' }) };
  assert.equal(api.main([], pluginDeps), 1);
  assert.match(output, /--no-sdd/);
  assert.ok(fs.existsSync(phase));
  const skill = path.join(skills, "idd/SKILL.md");
  const initial = read(skill);
  const oldRouter = read(router);
  fs.appendFileSync(skill, "edit");
  const plan = () => nativePlan({ root, home, source, api });
  assert.deepEqual(plan().blocking, [skill]);
  const spawnSync = (command, args) => {
    assert.deepEqual(args, ["plugin", "list", "--marketplace", "ospec-tools", "--json"]);
    return { status: 0, stdout: '{"installed":[]}' };
  };
  assert.equal(api.main(["--no-sdd"], { ...pluginDeps, spawnSync }), 1);
  assert.match(output, /Conflicto/);
  assert.equal(read(skill), initial + "edit");
  fs.writeFileSync(skill, initial);
  const runtime = path.join(root, "ospec-workflow/bin/ospec");
  fs.appendFileSync(runtime, "edit");
  const pending = plan();
  assert.deepEqual(pending.blocking, []);
  assert.deepEqual(pending.conflicts, [runtime]);
  const backup = migrate(root, pending, api);
  assert.equal(read(path.join(backup, "skills/idd/SKILL.md")), initial);
  assert.ok(fs.existsSync(path.join(backup, "skills/sdd-orchestrator/SKILL.md")));
  assert.ok(!fs.existsSync(phase));
  assert.equal(read(path.join(backup, "codex/AGENTS.md")), oldRouter);
  assert.equal(read(router).trim(), "user");
  if (process.platform !== "win32") assert.ok(fs.lstatSync(router).isSymbolicLink());
  assert.deepEqual(json(hooks), unrelated);
  assert.ok(!fs.existsSync(skill));
  assert.match(read(runtime), /edit$/);
  assert.equal(migrate(root, plan(), api), null);
});
