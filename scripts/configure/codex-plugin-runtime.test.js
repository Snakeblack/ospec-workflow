"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const test = require("node:test");
const { startup, inProject } = require("./codex-plugin-runtime.js");
const { roleCommand, roleFailure } = require("./codex-plugin-agent.js");

test("SessionStart adds defaults through a single event and names the bundled executables", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec ñ "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(temp, "AGENTS.md"), "control\n# ospec-workflow\nIDD by default");
  const { hookSpecificOutput: payload } = startup(temp, { hookSpecificOutput: { additionalContext: "existing" } });
  assert.equal(payload.hookEventName, "SessionStart");
  const text = payload.additionalContext;
  for (const word of ["IDD by default", "existing", "bin/node.exe", "bin/ospec-agent", JSON.stringify(temp)]) {
    assert.ok(text.includes(word), word);
  }
  assert.doesNotMatch(text, /control/);
  assert.match(text, /host-approved execution before dispatch/);
  assert.match(text, /no review evidence/);
  assert.match(text, /only an optional Engram memory hook fails.*continue from repository state without memory/);
  assert.match(text, /Skip memory writes without confirmed session identity/);
  assert.match(text, /Never infer the source from a timeout alone or bypass a guard/);
  assert.match(text, /ospec-agent ROLE --model MODEL --effort EFFORT/);
  assert.match(text, /ospec-agent --models/);
  assert.match(text, /codex debug models/);
  assert.match(text, /delegation.md/);
  assert.match(text, /user-decision/);
  assert.match(text, /auto alert/);
  assert.match(text, /host denial before launch.*not started.*permission/i);
  assert.match(text, /never retry failed or uncertain reviews/i);
  assert.equal(inProject(temp), false);
  fs.mkdirSync(path.join(temp, ".git"));
  fs.writeFileSync(path.join(temp, ".git/HEAD"), "ref: refs/heads/main");
  assert.equal(inProject(path.join(temp, "sub")), true);
});

test("the IDD plugin skips existing OpenSpec changes and registry writes but keeps safety notices", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec session "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = require("./codex-marketplace.js").buildCodexMarketplace({ out: temp, validate: false });
  const cwd = path.join(temp, "project");
  const change = path.join(cwd, "openspec/changes/ongoing");
  fs.mkdirSync(change, { recursive: true });
  const state = "change:\n  name: ongoing\n  status: applying\n  current_phase: apply\nnext_recommended: sdd-apply\n";
  fs.writeFileSync(path.join(change, "state.yaml"), state);
  fs.writeFileSync(path.join(cwd, "openspec/config.yaml"), "baseline:\n  status: pending\n");
  fs.writeFileSync(path.join(cwd, ".env"), "");
  const hook = event => JSON.parse(require("node:child_process").execFileSync(process.execPath,
    [path.join(root, "codex-plugin-runtime.js"), event], {
      cwd, input: JSON.stringify({ cwd }), encoding: "utf8",
      env: { ...process.env, HOME: temp, USERPROFILE: temp, DISABLE_AGENT_SHIELD: "", OSPEC_PLUGIN_ROLE: "" },
    }));
  const context = hook("session-start").hookSpecificOutput.additionalContext;
  assert.match(context, /\.env/);
  assert.doesNotMatch(context, /sdd-|registry|ospecDetected|ongoing/);
  hook("pre-compact");
  hook("stop");
  assert.doesNotMatch(fs.readFileSync(path.join(cwd, ".ospec/session/latest.md"), "utf8"), /ongoing|sdd-/);
  assert.equal(fs.existsSync(path.join(cwd, ".ospec/session/ongoing")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".ospec/cache/skill-registry.cache.json")), false);
  assert.equal(fs.readFileSync(path.join(change, "state.yaml"), "utf8"), state);
});

test("roles fail closed and prohibit nested reviews", () => {
  const root = path.join(os.tmpdir(), "plugin root");
  const roles = { "review-trust": { sandbox: "workspace-write" }, "idd-explorer": { sandbox: "read-only" },
    "idd-worker": { sandbox: "workspace-write" } };
  assert.throws(() => roleCommand("toString", roles), /Unknown/);
  assert.throws(() => roleCommand("review-trust", roles), /read-only/);
  const review = roleCommand("idd-explorer", roles, { model: "test", effort: "medium" }, root);
  for (const word of ["--no-subagents", "read-only", "--ignore-user-config", 'approval_policy="never"', "mcp_servers={}", "test"]) {
    assert.ok(review.includes(word), word);
  }
  assert.equal(review.at(-1), "-");
  assert.throws(() => roleCommand("idd-worker", roles, null, root), /--model/);
  const worker = roleCommand("idd-worker", roles, { model: "test", effort: "high" }, root);
  assert.equal(worker[worker.indexOf("--sandbox") + 1], "workspace-write");
});

test("Windows isolated roles verify read access before dispatch with the native CLI and npm shim", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec windows ñ "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = require("./codex-marketplace.js").buildCodexMarketplace({ out: temp, validate: false });
  const native = path.join(temp, "codex.exe");
  const shim = path.join(temp, "node_modules/@openai/codex/bin/codex.js");
  const preload = path.join(temp, "simulate.cjs");
  const log = path.join(temp, "calls");
  fs.writeFileSync(preload, `
    Object.defineProperty(process, "platform", { value: "win32" });
    require("node:child_process").spawnSync = (command, args, options) => {
      const { input, stdio, shell, timeout } = options;
      require("node:fs").appendFileSync("calls", JSON.stringify({command,args,input,stdio,shell,timeout}) + "\\n");
      if (args.includes("sandbox")) {
        if (process.env.PROBE === "timeout") return { error: { code: "ETIMEDOUT" } };
        return { status: process.env.PROBE === "denied" ? 1 : 0,
          stdout: process.env.PROBE === "empty" ? "" : "ospec-read-ok\\r\\n", stderr: "private diagnostic" };
      }
      if (args.includes("debug")) return { status: 0, stdout: JSON.stringify({ models: [{
        slug: "chosen", visibility: "list", supported_reasoning_levels: [{ effort: "high" }]
      }] }) };
      if (options.env.OSPEC_PLUGIN_ROLE === "review-trust") return { status: 0, stdout: Buffer.from(JSON.stringify({
        request_digest: "sha256:" + "a".repeat(64), reviewed: [{ path: "a.js", cites: ["a.js:1"] }], findings: []
      })) };
      return { status: 0, stdout: Buffer.from("kind: bug\\nambiguity: none\\npaths: a.js\\ncites: a.js:1\\nopen facts: none\\nout of scope: none") };
    };
  `);
  const launch = (role, probe) => {
    fs.writeFileSync(log, "");
    const fd = fs.openSync(preload, "r");
    try {
      const result = require("node:child_process").spawnSync(process.execPath,
        ["-r", preload, path.join(root, "codex-plugin-agent.js"), role, "--model", "chosen", "--effort", "high"],
        { cwd: temp, stdio: [fd, "pipe", "pipe"], encoding: "utf8",
          env: { PATH: temp, HOME: temp, USERPROFILE: temp, XDG_CONFIG_HOME: temp,
            SystemRoot: process.env.SystemRoot || temp, PROBE: probe } });
      assert.ifError(result.error);
      return { ...result, calls: fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) };
    } finally {
      fs.closeSync(fd);
    }
  };
  fs.writeFileSync(native, "");
  for (const [role, failure] of [["review-trust", "denied"], ["review-correction", "timeout"], ["idd-explorer", "empty"]]) {
    const result = launch(role, failure);
    assert.equal(result.calls.length, 1, result.stderr);
    assert.equal(result.calls[0].args[0], "sandbox");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /not started.*sandbox.*Windows.*No review evidence/i);
    assert.doesNotMatch(result.stderr, /private diagnostic/);
    assert.equal(result.stdout, "");
  }
  fs.mkdirSync(path.dirname(shim), { recursive: true });
  fs.writeFileSync(shim, "");
  for (const npm of [false, true]) {
    if (npm) fs.unlinkSync(native);
    const result = launch(npm ? "idd-explorer" : "review-trust", "ready");
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.calls.map(c => c.args[npm ? 1 : 0]), ["sandbox", "debug", "exec"]);
    const [probe, catalog, exec] = result.calls;
    for (const call of [probe, exec]) {
      assert.equal(call.shell, false);
      assert.equal(call.command, npm ? process.execPath : native);
      if (npm) assert.equal(call.args[0], shim);
      assert.ok(call.args.includes('windows.sandbox="elevated"'));
      assert.ok(call.args.includes("features.prefer_mxc=true"));
      assert.doesNotMatch(call.args.join(" "), /unelevated|workspace-write|danger-full-access|bypass/i);
    }
    assert.equal(probe.input, undefined);
    assert.equal(probe.stdio[0], "ignore");
    assert.equal(probe.timeout, 15_000);
    assert.ok(probe.args.includes("--include-managed-config"));
    assert.equal(probe.args[probe.args.indexOf("--permission-profile") + 1], ":read-only");
    assert.match(probe.args[probe.args.indexOf("--") + 1], /[\\/]powershell\.exe$/i);
    assert.ok(probe.args.includes("-NoProfile") && probe.args.includes("-NonInteractive"));
    assert.match(probe.args.at(-1), /Get-ChildItem -LiteralPath \./);
    if (!npm && process.platform === "win32") {
      const [command, ...args] = probe.args.slice(probe.args.indexOf("--") + 1);
      const runPowerShell = (phase, argv, timeout, marker) => {
        const start = performance.now();
        const { error, status, signal, stdout } = require("node:child_process").spawnSync(command, argv, {
          cwd: temp, encoding: "utf8", timeout, stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
        });
        const elapsed = Math.round(performance.now() - start);
        const matched = stdout?.trim() === marker;
        const detail = `PowerShell ${phase}: ${elapsed}ms (limit ${timeout}ms), status=${status}, ` +
          `signal=${signal ?? "none"}, error=${error?.code ?? "none"}, marker=${matched}`;
        t.diagnostic(detail);
        assert.ok(!error && status === 0 && !signal && matched, detail);
      };
      // Pay the cold start separately. Only the original command gets to prove read access.
      runPowerShell("cold start", [...args.slice(0, -1), "'ospec-start-ok'"], 60_000, "ospec-start-ok");
      runPowerShell("read probe", args, probe.timeout, "ospec-read-ok");
    }
    assert.equal(catalog.input, undefined);
    assert.match(exec.input, /## Assigned task/);
    for (const flag of ["read-only", "--ignore-user-config", "--no-subagents", 'approval_policy="never"', "mcp_servers={}"]) {
      assert.ok(exec.args.includes(flag), flag);
    }
  }
});

test("role outcomes distinguish startup, failure and timeout even with partial output", () => {
  assert.equal(roleFailure({ status: 0 }), null);
  assert.match(roleFailure({ error: { code: "ENOENT" } }), /not started.*ENOENT/);
  assert.match(roleFailure({ signal: "SIGTERM" }), /failed.*SIGTERM/);
  assert.match(roleFailure({ pid: 10, error: { code: "EPIPE" } }), /failed.*EPIPE/);
  assert.match(roleFailure({ pid: 10, error: { code: "ETIMEDOUT" } }), /Role started.*Role timed out\. Do not retry/);
  assert.match(roleFailure({ error: { code: "EPIPE" } }), /start unknown.*Do not retry/);
  assert.match(roleFailure({ pid: 10, status: 17 }), /Role started.*cause unknown.*Do not retry/);
});

test("a blocked review waits for a decision without losing the obligation or nudging Stop", async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ospec gate "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = require("./codex-marketplace.js").buildCodexMarketplace({ out: temp, validate: false });
  const { recordGate, recordIntent, recordSignal } = require(path.join(root, "scripts/lib/idd-record.js"));
  const { readIddSession } = require(path.join(root, "scripts/hooks/lib/idd-session.js"));
  const { stopNudge } = require(path.join(root, "scripts/hooks/lib/idd-nudge.js"));
  const opened = recordIntent(null, { change: "waiting", kind: "bug", summary: "Fix", acceptance: "Works",
    noOpenFacts: true, basis: "Known behavior" }).state;
  const before = recordSignal(opened, { id: "security-boundary", reason: "Guard", source: "declaration" }).state;
  const reason = "Host denied review-trust before launch. Resume once the host permits it?";
  const { state } = recordGate(before, { id: "user-decision", action: "open", reason, compare: ["permission"],
    options: ["Wait: keep review pending", "Resume: host now permits launch"] });
  assert.deepEqual(state.obligations, before.obligations);
  assert.ok(state.obligations.some(o => o.id === "trust-review" && o.status === "pending"));
  assert.deepEqual(state.evidence, before.evidence);
  const workspace = path.join(temp, "project");
  const dir = path.join(workspace, "idd", state.change);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "state.yaml"), JSON.stringify(state));
  const entries = await readIddSession(workspace);
  assert.equal(entries[0].action, "resolve-gate");
  assert.equal(entries[0].state.gates[0].reason, reason);
  assert.equal(await stopNudge({ workspace, input: {}, env: {}, entries }), null);
});

const { removeInstalled, withCleanup } = require("./codex-marketplace-smoke.js");

test("Windows smoke removal retries after confirming the same active version each time", () => {
  const entry = { version: "1.0", enabled: true };
  const denied = "failed to detach plugin cache entry: Access is denied. (os error 5)";
  function attempt({ platform = "win32", stderr = denied, entries = [entry], lockedUntil = 1000, changedAt = 1000 } = {}) {
    const events = [];
    let elapsed = 0;
    const failure = Object.assign(new Error(denied), { stderr });
    const plugin = (...args) => {
      assert.deepEqual(args, ["remove", "ospec-workflow@ospec-tools"]);
      events.push("remove");
      if (elapsed < lockedUntil) throw failure;
    };
    const installed = () => {
      events.push("list");
      return elapsed < changedAt ? [entry] : entries;
    };
    const wait = ms => {
      events.push(ms);
      elapsed += ms;
    };
    const run = () => removeInstalled(plugin, installed, entry.version, platform, wait);
    return { events, failure, run };
  }
  const success = attempt({ lockedUntil: 0 });
  success.run();
  assert.deepEqual(success.events, ["remove"]);
  const retry = attempt();
  retry.run();
  assert.deepEqual(retry.events, ["remove", 1000, "list", "remove"]);
  const delayed = attempt({ lockedUntil: 3000 });
  delayed.run();
  assert.deepEqual(delayed.events, [...retry.events, 2000, "list", "remove"]);
  const persistent = attempt({ lockedUntil: Infinity });
  assert.throws(persistent.run, error => error === persistent.failure);
  assert.deepEqual(persistent.events, [...delayed.events, 4000, "list", "remove", 8000, "list", "remove"]);
  for (const options of [{ platform: "linux" }, { stderr: "other (os error 5)" }, { stderr: denied.replace("5", "50") }]) {
    const result = attempt(options);
    assert.throws(result.run, error => error === result.failure);
    assert.deepEqual(result.events, ["remove"]);
  }
  for (const entries of [[], [entry, entry], [{ ...entry, enabled: false }], [{ ...entry, version: "2.0" }]]) {
    const result = attempt({ entries });
    assert.throws(result.run, error => error === result.failure);
    assert.deepEqual(result.events, ["remove", 1000, "list"]);
    const later = attempt({ entries, lockedUntil: Infinity, changedAt: 3000 });
    assert.throws(later.run, error => error === later.failure);
    assert.deepEqual(later.events, [...retry.events, 2000, "list"]);
  }
});
test("Smoke cleanup preserves both failures and still reports cleanup-only failures", () => {
  const removal = new Error("detach failed");
  const cleanup = new Error("EBUSY");
  const fail = () => { throw removal; };
  const clean = () => { throw cleanup; };
  assert.throws(() => withCleanup(fail, clean), error => error.errors?.[0] === removal && error.errors[1] === cleanup);
  assert.throws(() => withCleanup(fail, () => {}), error => error === removal);
  assert.throws(() => withCleanup(() => {}, clean), error => error === cleanup);
});

test("generated launcher accepts a role after eleven simulated minutes", t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "role duration "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = require("./codex-marketplace.js").buildCodexMarketplace({ out: temp, validate: false });
  const answer = "status: built\nnext: close\nfiles: a.js\nrisks: none";
  const preload = path.join(temp, "simulate.cjs");
  fs.writeFileSync(path.join(temp, "codex.exe"), "");
  fs.writeFileSync(preload, `
    require("node:child_process").spawnSync = (command, args, options) => {
      if (options.env?.OSPEC_PLUGIN_ROLE) {
        if (options.timeout && options.timeout < 660000) {
          return { pid: 12, error: { code: "ETIMEDOUT" } };
        }
        return { status: 0, stdout: Buffer.from(${JSON.stringify(answer)}) };
      }
      if (options.stdio === "ignore") return { status: 0 };
      return { status: 0, stdout: JSON.stringify({ models: [{
        slug: "gpt-5", visibility: "list", supported_reasoning_levels: [{ effort: "medium" }]
      }] }) };
    };
  `);
  const input = fs.openSync(preload, "r");
  t.after(() => fs.closeSync(input));
  const result = require("node:child_process").spawnSync(process.execPath,
    ["-r", preload, path.join(root, "codex-plugin-agent.js"), "idd-worker", "--model", "gpt-5", "--effort", "medium"],
    { cwd: temp, stdio: [input, "pipe", "pipe"], encoding: "utf8",
      env: { PATH: temp, HOME: temp, USERPROFILE: temp, XDG_CONFIG_HOME: temp } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, answer);
});
