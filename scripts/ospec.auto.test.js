"use strict";

// The contract of `ospec auto` (E1.108, REQ-idd-031) as a child process: its
// usage, its refusals and how it reports a run. The conductor itself is pinned
// in scripts/lib/auto-conductor.test.js with a scripted host.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const { ospec, ospecWith, plainRoot, project, writeFile } = require("./lib/test-support/ospec-cli.js");

const RUN = {
  schema: "ospec-auto-run/v1",
  id: "auto-20261126-090503",
  host: "claude",
  model: null,
  branch: "feat/run",
  limits: { max_turns: 30, max_cost_usd: 25 },
  status: "blocked",
  reason: "gate",
  pid: 2 ** 31 - 2,
  created_at: "2026-11-26T09:05:03.000Z",
  current: 1,
  block: { gate: "irreversible-operation", questions: ["This operation is destructive or irreversible. Approve it?"], session_id: "s-2" },
  items: [
    { text: "Fix the typo.", status: "closed", change: "fix-readme", session_id: "s-1", turns: 2, cost_usd: 0.5, delegated: 1, commit: "0123456789abcdef" },
    { text: "Drop the old pages.", status: "running", change: "drop-pages", session_id: "s-2", turns: 1, cost_usd: 0.25, delegated: 0, commit: null },
    { text: "Then the notes.", status: "pending", change: null, session_id: null, turns: 0, cost_usd: 0, delegated: 0, commit: null },
  ],
};

test("[REQ-idd-031] ospec auto names its subcommands and refuses a bad call before it runs anything", (t) => {
  const { root } = project(t);
  const unknown = ospec(root, "auto", "go");
  assert.strictEqual(unknown.code, 2);
  assert.match(unknown.stderr, /auto takes one of start, status, resume, stop, alert, plan \(usage\)/);
  assert.match(unknown.stderr, /ospec auto start --item <request>/);
  assert.match(ospec(root, "auto", "start").stderr, /auto start needs --item <request>, once per request/);
  assert.match(ospec(root, "auto", "start", "--item", "x", "--max-turns", "many").stderr, /--max-turns takes a whole number, got "many"/);
  assert.match(ospec(root, "auto", "status", "--item", "x").stderr, /auto status does not take --item/);
  assert.match(ospec(root, "auto", "resume", "--driver-review").stderr, /auto resume does not take --driver-review/);
  assert.equal(ospec(root, "auto", "start", "--driver-review", "--item", "x", "--json").json.error.code, "default-branch");
  const agy = ospec(root, "auto", "start", "--item", "x", "--host", "agy", "--json");
  assert.strictEqual(agy.code, 1);
  assert.deepStrictEqual([agy.json.error.code, agy.json.error.how], ["host-unavailable", "pass --host with a host ospec auto drives (ospec --help lists them), or leave it out for claude"]);
  assert.match(agy.json.error.message, /cannot drive "agy": it is not a host ospec knows \(claude, cursor/);
  const vscode = ospec(root, "auto", "start", "--item", "x", "--host", "vscode", "--json");
  assert.match(vscode.json.error.message, /cannot drive "vscode": VS Code has no headless mode/);
  assert.match(ospec(root, "auto", "start", "--item", "x", "--max-tokens", "lots").stderr, /--max-tokens takes a whole number, got "lots"/);
  assert.match(ospec(root, "auto", "start", "--item", "x", "--max-ai-credits", "many").stderr, /--max-ai-credits takes an amount, got "many"/);
  assert.match(ospec(root, "auto", "resume", "--max-ai-credits", "many").stderr, /--max-ai-credits takes an amount, got "many"/);
  const main = ospec(root, "auto", "start", "--item", "x", "--json");
  assert.strictEqual(main.json.error.code, "default-branch");
  // --effort: a level of the host's CLI, checked before the run's other conditions; only start takes it.
  const blank = ospec(root, "auto", "start", "--item", "x", "--effort", "", "--json");
  assert.deepStrictEqual([blank.code, blank.json.error.code], [2, "usage"]);
  assert.match(blank.json.error.message, /--effort takes a level of the host's CLI, got ""/);
  const codex = ospec(root, "auto", "start", "--item", "x", "--host", "codex", "--effort", "none", "--json");
  assert.deepStrictEqual([codex.code, codex.json.error.code, codex.json.error.message], [1, "invalid-effort", 'codex takes --effort minimal, low, medium, high, xhigh, max, ultra, got "none"']);
  assert.strictEqual(ospec(root, "auto", "start", "--item", "x", "--host", "codex", "--effort", "ultra", "--json").json.error.code, "default-branch");
  const opencode = ospec(root, "auto", "start", "--item", "x", "--host", "opencode", "--effort", "high", "--json");
  assert.deepStrictEqual([opencode.json.error.code, opencode.json.error.how], ["invalid-effort", "leave --effort out and name the model with the effort you want in --model"]);
  assert.strictEqual(ospec(root, "auto", "start", "--item", "x", "--host", "github-copilot", "--effort", "none", "--json").json.error.code, "default-branch");
  assert.strictEqual(fs.existsSync(path.join(root, ".ospec", "auto")), false, "a refused start creates no run");
  assert.match(ospec(root, "auto", "resume", "--effort", "high").stderr, /auto resume does not take --effort/);
  assert.strictEqual(ospec(plainRoot(t), "auto", "start", "--item", "x", "--json").json.error.code, "not-a-git-repo");
});

test("[REQ-idd-031] ospec auto start takes the time limits of a turn in whole minutes from 1, the idle one below the hard one; resume does not take them, and a record with a broken one cannot be read", (t) => {
  const { root } = project(t);
  const usage = (...args) => {
    const result = ospec(root, "auto", ...args, "--json");
    assert.deepStrictEqual([result.code, result.json.error.code], [2, "usage"], args.join(" "));
    return result.json.error.message;
  };
  assert.strictEqual(usage("start", "--item", "x", "--turn-idle-minutes", "0"), '--turn-idle-minutes takes a whole number of minutes from 1, got "0"');
  assert.strictEqual(usage("start", "--item", "x", "--turn-max-minutes", "1.5"), '--turn-max-minutes takes a whole number of minutes from 1, got "1.5"');
  assert.strictEqual(usage("start", "--item", "x", "--turn-max-minutes", "four"), '--turn-max-minutes takes a whole number of minutes from 1, got "four"');
  assert.strictEqual(usage("start", "--item", "x", "--turn-idle-minutes", "30", "--turn-max-minutes", "30"), "--turn-idle-minutes must be less than --turn-max-minutes, got 30 and 30");
  // Accepted, the start is refused for what it always is: here, the default branch.
  assert.strictEqual(ospec(root, "auto", "start", "--item", "x", "--turn-idle-minutes", "20", "--turn-max-minutes", "300", "--json").json.error.code, "default-branch");
  assert.strictEqual(ospec(root, "auto", "start", "--item", "x", "--turn-idle-minutes", "500", "--json").json.error.code, "default-branch", "one alone is not compared with the host's other limit");
  assert.match(ospec(root, "auto", "resume", "--turn-idle-minutes", "20").stderr, /auto resume does not take --turn-idle-minutes/);
  assert.match(ospec(root, "auto", "resume", "--turn-max-minutes", "300").stderr, /auto resume does not take --turn-max-minutes/);
  assert.strictEqual(fs.existsSync(path.join(root, ".ospec", "auto")), false, "a refused start creates no run");

  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, turn_idle_minutes: 20, turn_max_minutes: 300 }));
  const read = ospec(root, "auto", "status", "--json").json.run;
  assert.deepStrictEqual([read.turn_idle_minutes, read.turn_max_minutes], [20, 300]);
  for (const broken of [{ turn_idle_minutes: 0 }, { turn_max_minutes: "240" }, { turn_max_minutes: null }]) {
    writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, ...broken }));
    const invalid = ospec(root, "auto", "status", "--json");
    assert.strictEqual(invalid.json.error.code, "run-invalid", JSON.stringify(broken));
    const [key, value] = Object.entries(broken)[0];
    assert.match(invalid.json.error.message, new RegExp(`: its ${key} ${JSON.stringify(value)} is not a whole number of minutes from 1$`));
  }
});

test("[REQ-idd-032] auto plan splits ten candidates in order without starting a run", (t) => {
  const root = plainRoot(t);
  writeFile(root, "AGENTS.md", "Allow pairs of related low-risk changes.");
  writeFile(root, "idd/config.yaml", "team:\n  size: solo\ndelivery:\n  order: AGENTS.md\n");
  const item = (id, group, lines, extra) => ({ id, group, lines, risk: "low", pair: true, ...extra });
  const items = [
    item("A1", "auto", 170), item("A2", "auto", 230),
    item("B1", "checks", 81), item("B2", "checks", 92),
    item("C1", "hooks", 1, { risk: "high" }), item("C2", "hooks", 1),
    item("D1", "docs", 200), item("D2", "docs", 201),
    item("E1", "cli", 15), item("E2", "cli", 10, { pair: false }),
  ];
  const args = items.flatMap(row => ["--item", JSON.stringify(row)]);
  const result = ospec(root, "auto", "plan", ...args, "--json");
  assert.equal(result.code, 0, result.stdout);
  const { batches, budget_lines, guidance } = result.json;
  assert.equal(budget_lines, 400);
  assert.deepStrictEqual(batches.map(b => b.ids), [["A1", "A2"], ["B1", "B2"], ["C1"], ["C2"], ["D1"], ["D2"], ["E1"], ["E2"]]);
  assert.deepStrictEqual(batches.map(b => b.lines), [400, 173, 1, 1, 200, 201, 15, 10]);
  assert.match(guidance, /actual diff/);
  assert.match(guidance, /one provider consent question.*correction validation.*--driver-review/);
  const text = ospec(root, "auto", "plan", ...args).stdout;
  assert.match(text, /A1, A2.*400.*compatible/);
  assert.match(text, /D1.*over budget/);
  assert.ok(text.includes(guidance));
  assert.deepStrictEqual(fs.readdirSync(root).sort(), ["AGENTS.md", "idd"]);
});

test("[REQ-idd-032] auto plan separates uncertain candidates and rejects invalid input", (t) => {
  const root = plainRoot(t);
  const plan = (...rows) => ospec(root, "auto", "plan", ...rows.flatMap(row => ["--item", JSON.stringify(row)]), "--json");
  const a = { id: "a", group: "x", lines: 20, risk: "low", pair: true };
  const b = { ...a, id: "b" };
  writeFile(root, "idd/config.yaml", "team:\n  size: solo\n");
  assert.equal(plan(a, b).json.batches.length, 2, "pair alone does not declare an order");
  writeFile(root, "AGENTS.md", "Allow pairs.");
  writeFile(root, "idd/config.yaml", "delivery:\n  order: AGENTS.md\n");
  assert.equal(plan(a, b).json.batches.length, 2, "no team budget");
  writeFile(root, "idd/config.yaml", "team:\n  size: solo\ndelivery:\n  order: AGENTS.md\n");
  for (const field of ["pair", "lines", "risk", "group"]) {
    assert.equal(plan({ ...a, [field]: undefined }, b).json.batches.length, 2, field);
  }
  assert.equal(plan(a, { ...b, group: "other" }).json.batches.length, 2);
  for (const bad of [a, null, [], {}, { id: "../x" }, { id: "b", pair: "yes" }, { id: "b", size: 2 },
    { id: "b", risk: "safe" }, { id: "b", lines: -1 }, { id: "b", lines: 0.1 }]) {
    assert.equal(plan(a, bad).json.error.code, "usage", JSON.stringify(bad));
  }
  assert.equal(plan().code, 2);
  assert.equal(plan(...Array.from({ length: 21 }, (_, i) => ({ id: "x" + i }))).code, 2);
  assert.equal(ospec(root, "auto", "plan", "--item", "{").code, 2);
  assert.equal(ospec(root, "auto", "plan", "--item", JSON.stringify(a), "--allow").code, 2);
  assert.equal(fs.existsSync(path.join(root, ".ospec")), false);
});

test("[REQ-idd-031] run timings in status include the current wait without changing the record", (t) => {
  const { root } = project(t);
  const file = `.ospec/auto/${RUN.id}/run.json`;
  const timings = { initial_check_ms: 17, turns_ms: null, wait_ms: 15, wait_started_ms: Date.now() - 100 };
  const stored = JSON.stringify({ ...RUN, timings });
  writeFile(root, file, stored);
  const live = ospec(root, "auto", "status", "--json").json.run.timings;
  assert.ok(live.wait_ms >= 115);
  assert.deepStrictEqual(live, { initial_check_ms: 17, turns_ms: null, wait_ms: live.wait_ms });
  assert.match(ospec(root, "auto", "status").stdout, /timings \(ms\): initial check 17, turns unknown, wait \d+/);
  assert.equal(fs.readFileSync(path.join(root, file), "utf8"), stored);
});

test("[REQ-idd-031] ospec auto status reports the latest run, its block and each item; stop stops a run waiting for the user", (t) => {
  const { root } = project(t);
  const none = ospec(root, "auto", "status", "--json");
  assert.deepStrictEqual([none.code, none.json.error.code], [1, "no-run"]);

  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, driver_review: "true" }));
  assert.equal(ospec(root, "auto", "status", "--json").json.error.code, "run-invalid");
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify(RUN));
  const status = ospec(root, "auto", "status");
  assert.strictEqual(status.code, 0, status.stderr);
  assert.deepStrictEqual(status.stdout.trimEnd().split("\n"), [
    "run auto-20261126-090503: blocked at item 2/3, 1/3 closed, $0.75 on claude",
    "blocked at irreversible-operation",
    "  - This operation is destructive or irreversible. Approve it?",
    "answer with: ospec auto resume --answer \"<your answer>\"",
    "item 1/3 closed: fix-readme (2 turns, $0.50), commit 0123456, open-facts delegated 1",
    "item 2/3 running: drop-pages (1 turns, $0.25), session s-2",
    "item 3/3 pending: Then the notes.",
  ]);
  assert.strictEqual(ospec(root, "auto", "status", "--run", RUN.id, "--json").json.run.block.gate, "irreversible-operation");

  const stopped = ospec(root, "auto", "stop");
  assert.strictEqual(stopped.stdout, `run ${RUN.id}: stopped\n`);
  assert.strictEqual(ospec(root, "auto", "status", "--json").json.run.status, "stopped");
  assert.strictEqual(ospec(root, "auto", "stop", "--json").json.error.code, "run-not-active");

  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify(RUN));
  const notPermission = ospec(root, "auto", "resume", "--allow", "--json");
  assert.deepStrictEqual([notPermission.json.error.code, notPermission.json.error.how], ["invalid-allow", "resume without --allow"]);
  const request = { tool: "Bash", subject: "npm install", reason: "Dependency installation requires user approval.", sha256: "a".repeat(64) };
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, reason: "permission", block: { gate: "permission", questions: ["npm install (Dependency installation requires user approval.)"], requests: [request], file: `.ospec/auto/${RUN.id}/permission-block.json`, session_id: "s-2" } }));
  assert.deepStrictEqual(ospec(root, "auto", "status").stdout.split("\n").slice(0, 7), [
    "run auto-20261126-090503: blocked at item 2/3, 1/3 closed, $0.75 on claude",
    "blocked at permission",
    "  - npm install (Dependency installation requires user approval.)",
    `each call in full: .ospec/auto/${RUN.id}/permission-block.json`,
    "approve with: ospec auto resume --allow",
    "or answer with: ospec auto resume --answer \"<your answer>\"",
    "or, only if all calls are unnecessary and any alert is resolved: ospec auto resume",
  ]);

  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, reason: "alert", block: { gate: "alert", questions: ["The hooks tests fail: they inherit OSPEC_AUTO_SESSION."], session_id: "s-2" } }));
  assert.deepStrictEqual(ospec(root, "auto", "status").stdout.split("\n").slice(0, 5), [
    "run auto-20261126-090503: blocked at item 2/3, 1/3 closed, $0.75 on claude",
    "blocked at alert",
    "  - The hooks tests fail: they inherit OSPEC_AUTO_SESSION.",
    "answer with: ospec auto resume --answer \"<your answer>\"",
    "or, once the problem is solved: ospec auto resume",
  ]);
  // A block on a question with options shows them under it, the recommended
  // one first, so the user knows what to name in resume --answer (E1.158).
  const options = [{ question: "Ship it today?", options: [{ label: "Today", why: "the fix is ready" }, { label: "Tomorrow", why: "after the review" }] }];
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, block: { gate: "user-decision", questions: ["Ship it today?"], options, session_id: "s-2" } }));
  assert.deepStrictEqual(ospec(root, "auto", "status").stdout.split("\n").slice(0, 6), [
    "run auto-20261126-090503: blocked at item 2/3, 1/3 closed, $0.75 on claude",
    "blocked at user-decision",
    "  - Ship it today?",
    "      (recommended) Today: the fix is ready",
    "      Tomorrow: after the review",
    "answer with: ospec auto resume --answer \"<your answer>\"",
  ]);
  assert.deepStrictEqual(ospec(root, "auto", "status", "--json").json.run.block.options, options);
  const { block: _block, ...unblocked } = RUN;
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...unblocked, status: "failed", reason: "no-progress", detail: "two turns in a row changed neither the change nor the tree", reply: "…Which branch should the notes go to?" }));
  assert.deepStrictEqual(ospec(root, "auto", "status").stdout.split("\n").slice(0, 3), [
    "run auto-20261126-090503: failed (no-progress: two turns in a row changed neither the change nor the tree) at item 2/3, 1/3 closed, $0.75 on claude",
    "last reply: …Which branch should the notes go to?",
    "item 1/3 closed: fix-readme (2 turns, $0.50), commit 0123456, open-facts delegated 1",
  ]);

  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, "{");
  const invalid = ospec(root, "auto", "status", "--json");
  assert.deepStrictEqual([invalid.json.error.code, invalid.json.error.how], ["run-invalid", `nothing was changed; remove .ospec/auto/${RUN.id} to forget this run`]);
});

test("[REQ-idd-031] a run recorded before alerts and last replies keeps its schema and reads as before", (t) => {
  const { root } = project(t);
  const { block: _block, ...unblocked } = RUN;
  const old = { ...unblocked, status: "failed", reason: "no-progress", detail: "two turns in a row changed neither the change nor the tree" };
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify(old));
  assert.deepStrictEqual(ospec(root, "auto", "status").stdout.trimEnd().split("\n"), [
    "run auto-20261126-090503: failed (no-progress: two turns in a row changed neither the change nor the tree) at item 2/3, 1/3 closed, $0.75 on claude",
    "item 1/3 closed: fix-readme (2 turns, $0.50), commit 0123456, open-facts delegated 1",
    "item 2/3 running: drop-pages (1 turns, $0.25), session s-2",
    "item 3/3 pending: Then the notes.",
  ]);
  const read = ospec(root, "auto", "status", "--json").json.run;
  assert.deepStrictEqual([read.schema, read.reply, fs.existsSync(path.join(root, ".ospec", "auto", RUN.id, "alert.json"))], ["ospec-auto-run/v1", undefined, false]);
  // One with an alert and a reply keeps the same schema.
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...old, reply: "…done?" }));
  assert.strictEqual(ospec(root, "auto", "status", "--json").json.run.schema, "ospec-auto-run/v1");
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, reason: "alert", block: { gate: "alert", questions: ["x"], session_id: "s-2" } }));
  assert.strictEqual(ospec(root, "auto", "status", "--json").json.run.block.gate, "alert");
});

test("[REQ-idd-031] ospec auto alert records a reason only in a session of a run in progress, and writes nothing otherwise", (t) => {
  const { root } = project(t);
  const { OSPEC_AUTO_RUN: _run, OSPEC_AUTO_SESSION: _session, OSPEC_AUTO_ALLOW: _allow, ...env } = process.env;
  const dir = path.join(root, ".ospec", "auto", RUN.id);
  const alert = (session, ...args) => ospecWith(session === undefined ? env : { ...env, OSPEC_AUTO_SESSION: session }, root, "auto", "alert", ...args, "--json");
  const refused = (result, code) => {
    assert.deepStrictEqual([result.code, result.json.error.code], [code === "usage" ? 2 : 1, code]);
    assert.strictEqual(fs.existsSync(path.join(dir, "alert.json")), false, "nothing is written");
    return result.json.error;
  };

  const outside = refused(alert(undefined, "--reason", "The key is missing."), "not-in-run");
  assert.match(outside.message, /OSPEC_AUTO_SESSION is not set/);
  assert.strictEqual(outside.how, "only a session of an automatic run in progress raises an alert: outside one, say the problem in your reply to the user");
  // A run waiting for the user, one whose conductor is gone and a directory that is no run.
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify(RUN));
  assert.match(refused(alert(dir, "--reason", "x"), "not-in-run").message, /names no automatic run in progress/);
  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, status: "running", reason: null }));
  refused(alert(dir, "--reason", "x"), "not-in-run");
  refused(alert(path.join(root, ".ospec", "auto"), "--reason", "x"), "not-in-run");

  writeFile(root, `.ospec/auto/${RUN.id}/run.json`, JSON.stringify({ ...RUN, status: "running", reason: null, pid: process.pid }));
  assert.match(refused(alert(dir), "usage").message, /auto alert needs --reason/);
  refused(alert(dir, "--reason", "  "), "usage");
  const recorded = alert(dir, "--reason", "  The key is missing.  ");
  assert.deepStrictEqual([recorded.code, recorded.json.run, recorded.json.reason], [0, RUN.id, "The key is missing."]);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, "alert.json"), "utf8")).reason, "The key is missing.");
  assert.strictEqual(alert(dir, "--reason", "The tool is missing.").code, 0);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, "alert.json"), "utf8")).reason, "The tool is missing.", "each alert replaces the one before");
});
