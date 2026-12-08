"use strict";

// E1.128 (#599): the session context report splits the real usage of a
// transcript by origin. The transcripts here are synthetic.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { main } = require("./measure-session-context.js");
const { classifyBash, measureSession, ospecUnits, parseTranscript } = require("./lib/session-context.js");

const pad = (text, length) => text.padEnd(length, "x");
// A JSON array of one string, `length` characters long once serialized.
const sized = (length) => ["x".repeat(length - 4)];

function assistant(id, input, output, content, { thinking = 0, sidechain = false } = {}) {
  return content.map((block) => ({
    type: "assistant",
    isSidechain: sidechain,
    message: {
      id, model: "model-a", content: [block],
      usage: { input_tokens: 10, cache_read_input_tokens: input - 10, cache_creation_input_tokens: 0, output_tokens: output, output_tokens_details: { thinking_tokens: thinking } },
    },
  }));
}

const toolUse = (id, name, input) => ({ type: "tool_use", id, name, input });
const toolResult = (id, length) => ({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "r".repeat(length) }] } });
const hook = (event, content) => ({ type: "attachment", attachment: { type: "hook_success", hookEvent: event, content, command: "node hook.js", stdout: "ignored" } });

// Every character loaded before the first call weighs 2 tokens, and every one
// added later 1 or 2, so each expected figure can be read off the lengths.
function session() {
  return [
    { type: "api-request-shape", shape: { system: sized(200), tools: sized(300) } },
    { type: "attachment", attachment: { type: "instructions", files: [
      { path: "/home/u/.claude/rules/ospec-workflow.md", content: "r".repeat(100) },
      { path: "/repo/CLAUDE.md", content: "c".repeat(150) },
    ] } },
    { type: "attachment", attachment: { type: "skill_listing", content: `${pad("- ospec-workflow:idd: protocol", 50)}\n${pad("- other: skill", 100)}` } },
    { type: "attachment", attachment: { type: "prompt_snapshot", systemPrompt: ["never counted".repeat(50)] } },
    hook("SessionStart", pad("ospec: these IDD changes are open\n", 40)),
    hook("SessionStart", pad("# Another plugin\n", 60)),
    hook("PreToolUse", ""),
    { type: "user", message: { role: "user", content: "p".repeat(100) } },
    ...assistant("m1", 2200, 100, [{ type: "thinking", thinking: "" }, toolUse("t1", "Bash", { command: "cd /repo && sed -n 1,5p file.js" })], { thinking: 40 }),
    toolResult("t1", 300),
    { type: "attachment", attachment: { type: "hook_additional_context", hookEvent: "PostToolUse", content: [pad("Reminder\n", 100)] } },
    ...assistant("m2", 3100, 60, [{ type: "text", text: "t".repeat(30) }, toolUse("t2", "Skill", { skill: "ospec-workflow:idd" })]),
    toolResult("t2", 20),
    { type: "user", isMeta: true, sourceToolUseID: "t2", message: { role: "user", content: [{ type: "text", text: pad("Base directory for this skill: /plugins/x/skills/idd\n", 380) }] } },
    ...assistant("m3", 3560, 10, [toolUse("t3", "Bash", { command: "cd /repo && ospec next --change a-change --json | head -5" }), toolUse("t4", "Read", { file_path: "/repo/a.js" })]),
    toolResult("t3", 100),
    toolResult("t4", 100),
    ...assistant("m4", 3970, 20, [{ type: "text", text: "done" }]),
  ];
}

function origin(report, group, name) {
  const found = report.origins.find((entry) => entry.group === group && entry.name === name);
  assert.ok(found, `no origin ${group} ${name}`);
  return found;
}

test("the split by origin adds up to the real context of the session", () => {
  const report = measureSession(session());

  assert.deepEqual(
    { calls: report.calls, first: report.first_call_tokens, peak: report.peak_tokens, final: report.final_tokens, attributed: report.attributed_tokens, drops: report.drops, models: report.models },
    { calls: 4, first: 2200, peak: 3970, final: 3990, attributed: 3970, drops: 0, models: ["model-a"] },
  );
  assert.deepEqual(report.groups, {
    system: 1000, harness: 800, hooks: 400, skills: 380, bash_read: 600, bash_search: 0, bash_ospec: 200, bash_other: 0,
    tools: 220, user: 200, agent: 170, unattributed: 0,
  });
  assert.equal(Object.values(report.groups).reduce((sum, tokens) => sum + tokens, 0), report.peak_tokens);
});

test("each origin carries its name, its count and whether it is ospec's", () => {
  const report = measureSession(session());

  assert.equal(origin(report, "system", "system prompt").tokens, 400);
  assert.equal(origin(report, "system", "tool definitions").tokens, 600);
  assert.equal(origin(report, "harness", "instructions ospec-workflow.md").tokens, 200);
  assert.equal(origin(report, "harness", "instructions CLAUDE.md").ospec, false);
  assert.equal(origin(report, "harness", "skill_listing (ospec)").tokens, 100);
  assert.equal(origin(report, "harness", "skill_listing (other)").tokens, 200);
  assert.equal(origin(report, "hooks", "SessionStart: ospec: these IDD changes are open").ospec, true);
  assert.equal(origin(report, "hooks", "SessionStart: # Another plugin").tokens, 120);
  assert.equal(origin(report, "hooks", "PostToolUse: Reminder").tokens, 200);
  assert.deepEqual(origin(report, "skills", "ospec-workflow:idd"), {
    group: "skills", name: "ospec-workflow:idd", ospec: true, count: 1, tokens: 380, first_call_tokens: 0, tokens_per_unit: 380,
  });
  assert.equal(origin(report, "bash", "read").tokens, 600);
  assert.equal(origin(report, "bash", "ospec next").tokens, 200);
  assert.equal(origin(report, "tools", "Read").tokens, 200);
  assert.equal(origin(report, "tools", "Skill").tokens, 20);
  assert.equal(report.origins.some((entry) => entry.name.includes("prompt_snapshot")), false);
  assert.deepEqual(report.ospec, { tokens: 960, first_call_tokens: 380 });
});

test("what the agent wrote takes its output tokens, with the reasoning apart", () => {
  const report = measureSession(session());

  assert.equal(origin(report, "agent", "reasoning").tokens, 40);
  assert.equal(origin(report, "agent", "text").tokens, 30);
  assert.equal(origin(report, "agent", "tool arguments").tokens, 100);
});

test("a call whose context shrank is a drop and attributes nothing", () => {
  const report = measureSession([
    { type: "user", message: { role: "user", content: "p".repeat(10) } },
    ...assistant("m1", 1000, 50, [toolUse("t1", "Read", {})]),
    toolResult("t1", 100),
    ...assistant("m2", 400, 50, [toolUse("t2", "Grep", {})]),
    ...assistant("side", 9000, 50, [{ type: "text", text: "subagent" }], { sidechain: true }),
    toolResult("t2", 100),
    ...assistant("m3", 600, 5, [{ type: "text", text: "done" }]),
  ]);

  assert.deepEqual(
    { calls: report.calls, peak: report.peak_tokens, final: report.final_tokens, attributed: report.attributed_tokens, drops: report.drops, dropped: report.dropped_tokens },
    { calls: 3, peak: 1000, final: 605, attributed: 1200, drops: 1, dropped: 600 },
  );
  assert.equal(report.origins.some((entry) => entry.name === "Read"), false);
  assert.equal(origin(report, "tools", "Grep").tokens, 150);
  assert.equal(origin(report, "user", "prompts").tokens, 1000);
});

test("tokens with nothing in the transcript to explain them stay unattributed", () => {
  const report = measureSession([
    ...assistant("m1", 500, 10, [{ type: "text", text: "a" }]),
    ...assistant("m2", 700, 10, [{ type: "text", text: "b" }]),
  ]);

  assert.deepEqual({ unattributed: report.groups.unattributed, agent: report.groups.agent }, { unattributed: 690, agent: 10 });
});

test("a transcript without usage has no report", () => {
  assert.equal(measureSession([{ type: "user", message: { role: "user", content: "hello" } }, { type: "assistant", message: { id: "m1", content: [] } }]), null);
});

test("a Bash command is classified by what it runs", () => {
  const kinds = {
    "sed -n 1,20p a.js": "read",
    "cd /repo && cat a.js | head -5": "read",
    "tail -20 log.txt": "read",
    "grep -rn foo src": "search",
    "cd /repo && git grep -n foo": "search",
    "rg foo": "search",
    "grep -n \"ospec close\\|ospec next\" docs/a.md": "search",
    "grep -E 'a|ospec check' a.md": "search",
    "ospec next --change a-change": "ospec next",
    "cd /repo && ospec record gate --change a --gate open-facts --resolve | head -40": "ospec record gate",
    "ospec review start --change a": "ospec review start",
    "/plugins/ospec-workflow/2.193.0/bin/ospec check --change a --close": "ospec check",
    "node scripts/ospec.js status": "ospec status",
    "OSPEC_AUTO_RUN=1 ospec close --change a": "ospec close",
    "ospec --version": "ospec (none)",
    "ospec record \\\n  intent --change a \\\n  --kind bug": "ospec record intent",
    "OSPEC=/plugins/ospec-workflow/bin/ospec; $OSPEC status 2>&1 | head -20; $OSPEC next": "ospec status",
    "BIN='/plugins/bin/ospec' && \"${BIN}\" close --change a": "ospec close",
    "$UNSET next": "other",
    "git status --short; ls": "other",
    "node scripts/check.js": "other",
    "": "other",
  };
  for (const [command, kind] of Object.entries(kinds)) assert.equal(classifyBash(command), kind, command);
});

test("lines that are not JSON are skipped and counted", () => {
  const { entries, skipped } = parseTranscript('{"type":"user"}\n{not json\n\n{"type":"assistant"}\n');

  assert.deepEqual({ entries: entries.length, skipped }, { entries: 2, skipped: 1 });
});

test("the ospec units add the sessions up and give the cost of each one", () => {
  const report = measureSession(session());

  const units = ospecUnits([report, report]);

  assert.deepEqual(units.find((unit) => unit.name === "ospec next"), { group: "bash", name: "ospec next", count: 2, tokens: 400, tokens_per_unit: 200 });
  assert.equal(units.every((unit) => !unit.name.includes("CLAUDE.md")), true);
});

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-session-context-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = { stdout: "", stderr: "" };
  const write = (name, entries, extra = "") => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n${extra}`);
    return file;
  };
  const run = (argv) => main(argv, { stdout: { write: (text) => { out.stdout += text; } }, stderr: { write: (text) => { out.stderr += text; } } });
  return { dir, out, run, write };
}

test("the table has one row per session and the ospec units below", (t) => {
  const { out, run, write } = setup(t);
  const good = write("good.jsonl", session(), "{broken\n");
  const empty = write("empty.jsonl", [{ type: "user", message: { role: "user", content: "hello" } }]);

  assert.equal(run([good, empty]), 0);

  const lines = out.stdout.split("\n");
  assert.match(lines[0], /^session\s+model\s+calls\s+first call\s+peak\s+final\s+drops\s+system\s+harness\s+hooks\s+skills\s+bash read\s+bash search\s+bash ospec\s+bash other\s+tools\s+user\s+agent\s+unattributed\s+ospec$/);
  assert.match(lines[1], /^good\s+model-a\s+4\s+2\.2k\s+4\.0k\s+4\.0k\s+0\s+1\.0k 25%\s+0\.8k 20%\s+0\.4k 10%\s+0\.4k 10%\s+0\.6k 15%\s+-\s+0\.2k 5%\s+-\s+0\.2k 6%\s+0\.2k 5%\s+0\.2k 4%\s+-\s+1\.0k 24%$/);
  assert.match(lines[2], /^empty\s+no API calls$/);
  assert.match(out.stdout, /\n\nospec origin\s+count\s+tokens\s+tokens per unit\nskills ospec-workflow:idd\s+1\s+0\.4k\s+380\n/);
  assert.match(out.stderr, /good\.jsonl: skipped 1 line\(s\) that are not JSON\n/);
  assert.match(out.stderr, /empty\.jsonl: no API call with usage\n/);
});

test("--json gives the full report without the content of the session", (t) => {
  const { out, run, write } = setup(t);

  assert.equal(run([write("good.jsonl", session()), "--json"]), 0);

  const report = JSON.parse(out.stdout);
  assert.equal(report.schema, "ospec-session-context/v1");
  assert.deepEqual({ session: report.sessions[0].session, peak: report.sessions[0].peak_tokens, skipped: report.sessions[0].skipped_lines }, { session: "good", peak: 3970, skipped: 0 });
  assert.equal(report.ospec_units[0].name, "ospec-workflow:idd");
  assert.equal(out.stdout.includes("pppp"), false);
});

test("it fails when no session can be measured", (t) => {
  const { dir, out, run, write } = setup(t);
  const empty = write("empty.jsonl", [{ type: "user", message: { role: "user", content: "hello" } }]);

  assert.equal(run([empty, path.join(dir, "missing.jsonl")]), 1);

  assert.equal(out.stdout, "");
  assert.match(out.stderr, /empty\.jsonl: no API call with usage\n/);
  assert.match(out.stderr, /cannot read .*missing\.jsonl: ENOENT\n/);
});

test("it asks for a transcript and refuses an unknown option", (t) => {
  const { out, run } = setup(t);

  assert.equal(run([]), 2);
  assert.equal(run(["a.jsonl", "--update"]), 2);

  assert.match(out.stderr, /usage: a transcript is required\n/);
  assert.match(out.stderr, /usage: unknown option --update\n/);
});
