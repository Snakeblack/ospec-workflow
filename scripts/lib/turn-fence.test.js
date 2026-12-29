"use strict";

// E1.49 gate-turn-fence: the count of turn ends the Stop hook keeps and the
// fence it puts on the answers to the IDD gates (REQ-idd-008).

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { execFileSync } = require("node:child_process");

const { TURNS_FILE, countTurnEnd, fenceGates, fenceSignals, readTurn, uncountTurnEnd, unverifiedGateWarnings, unverifiedRetractWarnings, workspaceTurn } = require("./turn-fence.js");

function workspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "turn-fence-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function writeTurns(root, text) {
  fs.mkdirSync(path.join(root, ".ospec"), { recursive: true });
  fs.writeFileSync(path.join(root, ...TURNS_FILE.split("/")), text);
}

function state(...gates) {
  return { gates };
}

test("the turn count reads a whole number and nothing else", (t) => {
  const root = workspace(t);
  assert.strictEqual(readTurn(root), null, "no count yet");
  for (const [text, turn] of [["4\n", 4], ["0", 0], [" 12 \r\n", 12], ["-1", null], ["4.5", null], ["seven", null], ["", null], ["9007199254740993", null]]) {
    writeTurns(root, text);
    assert.strictEqual(readTurn(root), turn, JSON.stringify(text));
  }
});

test("each turn end adds one, an unreadable count starts again, and .ospec/ ignores itself", async (t) => {
  const root = workspace(t);
  assert.strictEqual(await countTurnEnd(root), 1);
  assert.strictEqual(await countTurnEnd(root), 2);
  assert.strictEqual(fs.readFileSync(path.join(root, ".ospec", "turns"), "utf8"), "2\n");
  assert.strictEqual(fs.readFileSync(path.join(root, ".ospec", ".gitignore"), "utf8"), "*\n");
  writeTurns(root, "garbage");
  assert.strictEqual(await countTurnEnd(root), 1);
});

// E1.61 turn-fence-worktree: a session whose cwd stays in the project counts
// its turn ends there, so a linked worktree adds the main repository's count.
function gitRepo(root, ...init) {
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
  git("init", "-q", ...init);
  git("-c", "user.email=t@example.invalid", "-c", "user.name=t", "commit", "-q", "--allow-empty", "--no-verify", "-m", "base");
  return git;
}

test("a Stop that asks to continue takes back the turn end it counted, and never goes below 0", async (t) => {
  const root = workspace(t);
  await uncountTurnEnd(root);
  assert.strictEqual(readTurn(root), null, "no count: nothing to take back");
  await countTurnEnd(root);
  await countTurnEnd(root);
  await uncountTurnEnd(root);
  assert.strictEqual(fs.readFileSync(path.join(root, ...TURNS_FILE.split("/")), "utf8"), "1\n");
  await uncountTurnEnd(root);
  await uncountTurnEnd(root);
  assert.strictEqual(readTurn(root), 0);
  writeTurns(root, "seven");
  await uncountTurnEnd(root);
  assert.strictEqual(fs.readFileSync(path.join(root, ...TURNS_FILE.split("/")), "utf8"), "seven", "an unreadable count is left to the next Stop");
});

test("a linked worktree counts its own turn ends plus the main repository's", (t) => {
  const main = workspace(t);
  const git = gitRepo(main);
  const worktree = path.join(workspace(t), "wt");
  git("worktree", "add", "-q", "-b", "wt", worktree);
  assert.strictEqual(workspaceTurn(worktree), null, "no count anywhere");
  writeTurns(main, "3");
  assert.strictEqual(workspaceTurn(worktree), 3, "only the main repository's");
  assert.strictEqual(workspaceTurn(main), 3, "the main repository reads only its own");
  writeTurns(worktree, "7");
  assert.strictEqual(workspaceTurn(worktree), 10, "both");
  writeTurns(main, "garbage");
  assert.strictEqual(workspaceTurn(worktree), 7, "an unreadable count adds nothing");

  // A gitdir written relative to the worktree, as git worktree --relative-paths does.
  writeTurns(main, "3");
  const gitFile = path.join(worktree, ".git");
  const gitDir = fs.readFileSync(gitFile, "utf8").replace(/^gitdir:\s*/, "").trim();
  // In place: Git for Windows hides .git, and Windows refuses to recreate a
  // hidden file.
  const fd = fs.openSync(gitFile, "r+");
  fs.ftruncateSync(fd, 0);
  fs.writeSync(fd, `gitdir: ${path.relative(worktree, gitDir)}\n`);
  fs.closeSync(fd);
  assert.match(fs.readFileSync(gitFile, "utf8"), /^gitdir: \.\./);
  assert.strictEqual(workspaceTurn(worktree), 10);
});

test("a relative gitdir can be based on the worktree alias or its physical path", (t) => {
  const root = fs.realpathSync(workspace(t));
  const main = path.join(root, "main");
  fs.mkdirSync(main);
  const git = gitRepo(main);
  const worktree = path.join(root, "deep", "wt");
  git("worktree", "add", "-q", "-b", "wt", worktree);
  const alias = path.join(root, "alias");
  fs.symlinkSync(worktree, alias, "junction");
  writeTurns(main, "3");
  writeTurns(worktree, "7");
  const gitFile = path.join(worktree, ".git");
  const gitDir = git("-C", worktree, "rev-parse", "--absolute-git-dir").trim();
  for (const base of [alias, worktree]) {
    const fd = fs.openSync(gitFile, "r+");
    try {
      fs.ftruncateSync(fd, 0);
      fs.writeSync(fd, `gitdir: ${path.relative(base, gitDir)}\n`);
    } finally {
      fs.closeSync(fd);
    }
    assert.strictEqual(workspaceTurn(alias), 10, base);
  }
});

test("nested repositories ignore loose and sibling counts and keep the fence until a turn ends", (t) => {
  const outer = workspace(t);
  gitRepo(outer);
  const group = path.join(outer, "services");
  const inner = path.join(group, "inner");
  fs.mkdirSync(inner, { recursive: true });
  gitRepo(inner);
  writeTurns(group, "17");
  assert.strictEqual(workspaceTurn(inner), null);
  writeTurns(outer, "454");
  writeTurns(inner, "2");
  const open = state({ id: "open-facts", status: "open" });
  fenceGates(null, open, workspaceTurn(inner));
  assert.strictEqual(open.gates[0].opened_turn, 456);
  writeTurns(path.join(group, "sibling"), "1");
  const answer = state({ ...open.gates[0], status: "resolved", source: "user", answer: "Yes." });
  fenceGates(open, answer, workspaceTurn(inner));
  assert.strictEqual(answer.gates[0].source, "user-unverified");
  writeTurns(inner, "3");
  assert.strictEqual(workspaceTurn(inner), 457);
  writeTurns(outer, "broken");
  assert.strictEqual(workspaceTurn(inner), 3);
  writeTurns(outer, String(Number.MAX_SAFE_INTEGER));
  assert.strictEqual(workspaceTurn(inner), null);
});

test("a worktree nested in its main repository includes that count only once", (t) => {
  const main = workspace(t);
  const git = gitRepo(main);
  const worktree = path.join(main, "wt");
  git("worktree", "add", "-q", "-b", "wt", worktree);
  writeTurns(main, "3");
  writeTurns(worktree, "2");
  assert.strictEqual(workspaceTurn(worktree), 5);
});

test("a parent cannot redirect the count to a sibling", { skip: process.platform === "win32" }, (t) => {
  const other = workspace(t);
  writeTurns(other, "7");
  const outer = workspace(t);
  gitRepo(outer);
  const inner = path.join(outer, "inner");
  fs.mkdirSync(inner);
  fs.symlinkSync(path.join(other, ".ospec"), path.join(outer, ".ospec"));
  assert.strictEqual(workspaceTurn(inner), null);
});

test("a worktree of a bare repository, and a .git file with no commondir, read only their own count", (t) => {
  const bare = path.join(workspace(t), "repo.git");
  fs.mkdirSync(bare);
  execFileSync("git", ["-C", bare, "init", "-q", "--bare"]);
  const seed = workspace(t);
  const git = gitRepo(seed);
  git("push", "-q", bare, "HEAD:main");
  const worktree = path.join(workspace(t), "wt");
  execFileSync("git", ["-C", bare, "worktree", "add", "-q", worktree, "main"]);
  writeTurns(worktree, "2");
  writeTurns(path.dirname(bare), "5");
  assert.strictEqual(workspaceTurn(worktree), 2);

  // A submodule's .git file points into the superproject's .git/modules/,
  // which holds no commondir.
  const submodule = workspace(t);
  const modules = path.join(workspace(t), ".git", "modules", "sub");
  fs.mkdirSync(modules, { recursive: true });
  fs.writeFileSync(path.join(submodule, ".git"), `gitdir: ${modules}\n`);
  writeTurns(path.dirname(path.dirname(path.dirname(modules))), "5");
  writeTurns(submodule, "2");
  assert.strictEqual(workspaceTurn(submodule), 2);
});

test("a gate opened by the command takes the turn, one it left as it was keeps its own", () => {
  const before = state({ id: "irreversible-operation", status: "open", reason: "drop column", opened_turn: 2 });
  const after = state(
    { id: "irreversible-operation", status: "open", reason: "drop column", opened_turn: 2 },
    { id: "open-facts", status: "open" },
  );
  assert.deepStrictEqual(fenceGates(before, after, 5), []);
  assert.deepStrictEqual(after.gates.map((gate) => gate.opened_turn), [2, 5]);

  const opened = state({ id: "ambiguous-intent", status: "open" });
  fenceGates(null, opened, null);
  assert.strictEqual(opened.gates[0].opened_turn, 0, "E1.66: no count yet, so no turn has ended");
});

test("a checks-changed asked again about other checks opens again at the new turn", () => {
  const before = state({ id: "checks-changed", status: "open", reason: "test changed", checks: [{ name: "test", command: "npm test" }], opened_turn: 3 });
  const after = structuredClone(before);
  Object.assign(after.gates[0], { reason: "test changed again", checks: [{ name: "test", command: "npm run test:all" }] });
  fenceGates(before, after, 6);
  assert.strictEqual(after.gates[0].opened_turn, 6);
});

test("[REQ-idd-030] a recommendation changes no question, so the gate keeps the turn it opened in", () => {
  const before = state({ id: "open-facts", status: "open", opened_turn: 3 });
  const after = structuredClone(before);
  after.gates[0].recommendations = [{ question: "Q?", answer: "A." }];
  fenceGates(before, after, 6);
  assert.strictEqual(after.gates[0].opened_turn, 3);

  // A delegated answer takes the turn of its answer and keeps its source.
  const answered = structuredClone(after);
  Object.assign(answered.gates[0], { status: "resolved", answer: "Q? → A.", source: "delegated", run: "run-1" });
  assert.deepStrictEqual(fenceGates(after, answered, 7), []);
  assert.deepStrictEqual([answered.gates[0].resolved_turn, answered.gates[0].source], [7, "delegated"]);
});

test("an irreversible-operation that takes in another operation opens again at the new turn", () => {
  const before = state({ id: "irreversible-operation", status: "open", reason: "drop column", operations: ["drop column"], opened_turn: 3 });
  const after = structuredClone(before);
  Object.assign(after.gates[0], { reason: "irreversible operation: drop column; rewrite history", operations: ["drop column", "rewrite history"] });
  fenceGates(before, after, 6);
  assert.strictEqual(after.gates[0].opened_turn, 6);
});

test("an answer declared user after a turn ended keeps its source", () => {
  const before = state({ id: "open-facts", status: "open", opened_turn: 3 });
  const after = state({ id: "open-facts", status: "resolved", answer: "the recommended ones", source: "user", opened_turn: 3 });
  assert.deepStrictEqual(fenceGates(before, after, 4), []);
  assert.deepStrictEqual(after.gates[0], { id: "open-facts", status: "resolved", answer: "the recommended ones", source: "user", opened_turn: 3, resolved_turn: 4 });
});

// .ospec/turns lost after the gate opened (git clean -fdX, a new worktree):
// the next Stop writes 1, and a turn did end.
test("an answer declared user after a count that started again keeps its source", () => {
  const before = state({ id: "open-facts", status: "open", opened_turn: 5 });
  const after = state({ id: "open-facts", status: "resolved", answer: "the recommended ones", source: "user", opened_turn: 5 });
  assert.deepStrictEqual(fenceGates(before, after, 1), []);
  assert.deepStrictEqual([after.gates[0].source, after.gates[0].resolved_turn], ["user", 1]);
});

test("an answer declared user without a turn end after the opening is recorded user-unverified", () => {
  const cases = [
    { opened: 3, turn: 3, reason: /^no turn ended between the gate's opening and the answer$/, remedy: /^ask the next gate by ending your turn/ },
    { opened: 3, turn: null, reason: /^no turn count in \.ospec\/turns: no end-of-turn hook ran/, remedy: /^install or repair the host's ospec hooks/ },
    { opened: 0, turn: null, reason: /^no turn count in \.ospec\/turns: no end-of-turn hook ran/, remedy: /^install or repair the host's ospec hooks/ },
    { opened: 0, turn: 0, reason: /^no turn ended between the gate's opening and the answer$/, remedy: /^ask the next gate by ending your turn/ },
  ];
  for (const { opened, turn, reason, remedy } of cases) {
    const before = state({ id: "irreversible-operation", status: "open", opened_turn: opened });
    const after = state({ id: "irreversible-operation", status: "resolved", answer: "go ahead", source: "user", opened_turn: opened });
    const unverified = fenceGates(before, after, turn);
    const [gate] = after.gates;
    assert.strictEqual(gate.source, "user-unverified", `${opened} → ${turn}`);
    assert.strictEqual(gate.declared_source, "user");
    assert.strictEqual(gate.resolved_turn, turn);
    assert.match(gate.unverified_reason, reason);
    assert.strictEqual(unverified.length, 1);
    assert.deepStrictEqual([unverified[0].gate, unverified[0].reason], ["irreversible-operation", gate.unverified_reason]);
    assert.match(unverified[0].remedy, remedy, "the remedy fits the reason");
  }
});

// E1.66 first-gate-turn-fence: .ospec/turns appears with the first turn end,
// so a gate opened before it counts from 0.
test("[E1.66] a gate opened before any turn was counted keeps user once a turn ended", () => {
  const opened = state({ id: "open-facts", status: "open" });
  fenceGates(null, opened, null);
  const after = state({ ...opened.gates[0], status: "resolved", answer: "20", source: "user" });
  assert.deepStrictEqual(fenceGates(opened, after, 1), []);
  assert.deepStrictEqual(after.gates[0], { id: "open-facts", status: "resolved", answer: "20", source: "user", opened_turn: 0, resolved_turn: 1 });

  // A gate an earlier CLI opened without a count holds null: it counts from 0 too.
  const before = state({ id: "open-facts", status: "open", opened_turn: null });
  const legacy = state({ id: "open-facts", status: "resolved", answer: "20", source: "user", opened_turn: null });
  assert.deepStrictEqual(fenceGates(before, legacy, 3), []);
  assert.deepStrictEqual([legacy.gates[0].source, legacy.gates[0].opened_turn, legacy.gates[0].resolved_turn], ["user", 0, 3]);

  // Still without a count at the answer, no hook ever ran.
  const uncounted = state({ id: "open-facts", status: "resolved", answer: "20", source: "user", opened_turn: null });
  const [fenced] = fenceGates(before, uncounted, null);
  assert.match(fenced.reason, /^no turn count in \.ospec\/turns: no end-of-turn hook ran/);
  assert.deepStrictEqual([uncounted.gates[0].source, uncounted.gates[0].opened_turn, uncounted.gates[0].resolved_turn], ["user-unverified", 0, null]);
});

test("a relayed answer, an earlier answer and a gate opened before E1.49 are left as they are", () => {
  const relayed = state({ id: "open-facts", status: "resolved", answer: "forwarded", source: "user-unverified", opened_turn: 3 });
  assert.deepStrictEqual(fenceGates(state({ id: "open-facts", status: "open", opened_turn: 3 }), relayed, 3), []);
  assert.strictEqual(relayed.gates[0].source, "user-unverified");
  assert.strictEqual(relayed.gates[0].declared_source, undefined);

  const answered = { id: "review-limit", status: "resolved", answer: "one more", source: "user", opened_turn: 1, resolved_turn: 2 };
  const again = state(structuredClone(answered), { id: "review-limit", status: "open", opened_turn: 2 });
  fenceGates(state(answered, { id: "review-limit", status: "open", opened_turn: 2 }), again, 2);
  assert.deepStrictEqual(again.gates[0], answered);

  const legacy = state({ id: "open-facts", status: "resolved", answer: "yes", source: "user" });
  assert.deepStrictEqual(fenceGates(state({ id: "open-facts", status: "open" }), legacy, 0), []);
  assert.deepStrictEqual(legacy.gates[0], { id: "open-facts", status: "resolved", answer: "yes", source: "user" });
});

test("close names every gate answered user-unverified, with the reason of a fenced one", () => {
  const closed = state(
    { id: "open-facts", status: "resolved", answer: "yes", source: "user-unverified", declared_source: "user", unverified_reason: "no turn ended between the gate's opening and the answer" },
    { id: "irreversible-operation", status: "resolved", answer: "go ahead", source: "user-unverified" },
    { id: "review-limit", status: "resolved", answer: "one more", source: "user" },
  );
  assert.deepStrictEqual(unverifiedGateWarnings(closed), [
    "gate open-facts was answered user-unverified: no turn ended between the gate's opening and the answer",
    "gate irreversible-operation was answered user-unverified: the answer was relayed",
  ]);
});

// The user's answer that retracts a signal, which next offers on every step,
// is fenced as a gate answer is.
const PERSISTENT = Object.freeze({ id: "persistent-data", reason: "persistent data: src/a.js uses writeFile", source: "diff" });

function retracted(answer, answer_source) {
  return { id: "persistent-data", reason: PERSISTENT.reason, source: "diff", retract_reason: "no stored data", confirmed_by: PERSISTENT.reason, hits: ["src/a.js uses writeFile: w()"], answer, answer_source };
}

test("a signal the command recorded takes the turn, one it left as it was keeps its own", () => {
  const before = { signals: [{ id: "always", reason: "r", source: "declaration", recorded_turn: 2 }] };
  const after = { signals: [{ id: "always", reason: "r", source: "declaration", recorded_turn: 2 }, { ...PERSISTENT }] };
  assert.deepStrictEqual(fenceSignals(before, after, 5), []);
  assert.deepStrictEqual(after.signals.map((signal) => signal.recorded_turn), [2, 5]);
  const first = { signals: [{ ...PERSISTENT }] };
  fenceSignals(null, first, null);
  assert.strictEqual(first.signals[0].recorded_turn, 0, "no count yet, so no turn has ended");
});

test("an answer that retracts a signal without a turn end after its record is user-unverified", () => {
  const cases = [
    { turn: 3, reason: "no turn ended between the signal's record and the answer", remedy: /^ask the user about the hits a retraction covers by ending your turn/ },
    { turn: null, reason: /^no turn count in \.ospec\/turns: no end-of-turn hook ran/, remedy: /^install or repair the host's ospec hooks/ },
  ];
  for (const { turn, reason, remedy } of cases) {
    const before = { signals: [{ ...PERSISTENT, recorded_turn: 3 }] };
    const after = { signals: [], retracted: [retracted("No stored data.", "user")] };
    const [warning] = fenceSignals(before, after, turn);
    assert.strictEqual(warning.retract, "persistent-data");
    assert.strictEqual(warning.obligation, "migration-compat-and-test");
    assert.match(warning.reason, reason instanceof RegExp ? reason : new RegExp(`^${reason}$`));
    assert.match(warning.remedy, remedy);
    assert.deepStrictEqual(after.retracted[0], { ...retracted("No stored data.", "user-unverified"), recorded_turn: 3, resolved_turn: turn, declared_source: "user", unverified_reason: warning.reason });
  }
});

test("an answer after a turn end, a relayed one, a plain retraction and a signal recorded before the fence keep their source", () => {
  const later = { signals: [], retracted: [retracted("No stored data.", "user")] };
  assert.deepStrictEqual(fenceSignals({ signals: [{ ...PERSISTENT, recorded_turn: 3 }] }, later, 4), []);
  assert.deepStrictEqual(later.retracted[0], { ...retracted("No stored data.", "user"), recorded_turn: 3, resolved_turn: 4 });

  const relayed = { signals: [], retracted: [retracted("forwarded", "user-unverified")] };
  assert.deepStrictEqual(fenceSignals({ signals: [{ ...PERSISTENT, recorded_turn: 3 }] }, relayed, 3), []);
  assert.strictEqual(relayed.retracted[0].declared_source, undefined);

  const plain = { signals: [], retracted: [{ id: "persistent-data", reason: PERSISTENT.reason, source: "declaration", retract_reason: "not touched" }] };
  assert.deepStrictEqual(fenceSignals({ signals: [{ ...PERSISTENT, source: "declaration", recorded_turn: 3 }] }, plain, 3), []);
  assert.deepStrictEqual(Object.keys(plain.retracted[0]), ["id", "reason", "source", "retract_reason"]);

  const legacy = { signals: [], retracted: [retracted("No stored data.", "user")] };
  assert.deepStrictEqual(fenceSignals({ signals: [{ ...PERSISTENT }] }, legacy, 0), []);
  assert.deepStrictEqual(legacy.retracted[0], retracted("No stored data.", "user"));

  // An earlier retraction is not fenced again.
  const earlier = retracted("No stored data.", "user");
  const kept = { signals: [{ ...PERSISTENT, recorded_turn: 7 }], retracted: [structuredClone(earlier)] };
  assert.deepStrictEqual(fenceSignals({ signals: [], retracted: [earlier] }, kept, 7), []);
  assert.deepStrictEqual(kept.retracted[0], earlier);
});

test("close names every retraction answered user-unverified, with the obligation it withdrew", () => {
  const closed = {
    retracted: [
      { ...retracted("No stored data.", "user-unverified"), declared_source: "user", unverified_reason: "no turn ended between the signal's record and the answer" },
      { ...retracted("forwarded", "user-unverified"), id: "security-boundary" },
      retracted("Fine.", "user"),
      { id: "public-contract", reason: "r", source: "declaration", retract_reason: "not touched" },
    ],
  };
  assert.deepStrictEqual(unverifiedRetractWarnings(closed), [
    "the retraction of persistent-data withdrew migration-compat-and-test on an answer user-unverified: no turn ended between the signal's record and the answer",
    "the retraction of security-boundary withdrew trust-review on an answer user-unverified: the answer was relayed",
  ]);
  assert.deepStrictEqual(unverifiedRetractWarnings({}), []);
});
