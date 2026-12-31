"use strict";

// End-to-end contract of the ospec CLI, run as a child process against a
// temporary project root: every command that writes a change reads
// idd/config.yaml before it writes (E1.137, REQ-idd-013), so an invalid one
// refuses it with config-invalid and leaves the change as it was. The helpers
// the parts share are in scripts/lib/test-support/ospec-cli.js.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const {
  ospec,
  OPEN_BUG,
  OPEN_DOCS,
  writeFile,
  project,
  openRotation,
  review,
  answer,
  recordAnswer,
  DECLARED_DELIVERY,
  closeDocsChange,
  architectureProject,
  fitnessProject,
} = require("./lib/test-support/ospec-cli.js");

const CONFIG = "idd/config.yaml";
const BUG = OPEN_BUG.filter((arg) => arg !== "--json");
const WARNING = { severity: "WARNING", summary: "The TTL is a magic number.", acceptance_criteria: "The TTL has a name." };

const UNREADABLE_HOW = "make idd/config.yaml a readable file, or remove it for the empty configuration, then run the command again";

// Three invalid forms of a valid configuration: an unknown key, a
// delivery.order that names no file of the project, which only the disk tells,
// and a directory in place of the file, which no system can read as one (its
// code depends on the system). A null text is the directory.
function invalidConfigs(valid) {
  const order = valid.includes("delivery:\n") ? valid.replace("delivery:\n", "delivery:\n  order: AGENTS.md\n") : `${valid}delivery:\n  order: AGENTS.md\n`;
  return [
    { text: `${valid}schema: spec-driven\n`, message: /^unknown idd config key: schema$/ },
    { text: order, message: /^delivery\.order must name a file of the project, and AGENTS\.md is not one$/ },
    { text: null, message: /^idd\/config\.yaml cannot be read \([A-Z]+\)$/, how: UNREADABLE_HOW },
  ];
}

// Writes idd/config.yaml with `text`, or a directory in its place for null.
function writeConfig(root, text) {
  fs.rmSync(path.join(root, CONFIG), { recursive: true, force: true });
  if (text === null) fs.mkdirSync(path.join(root, CONFIG));
  else writeFile(root, CONFIG, text);
}

// What a write of `change` leaves on disk: whether its directory exists, its
// state and living document byte for byte, and the archive.
function snapshot(root, change) {
  const dir = path.join(root, "idd", change);
  const read = (name) => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name)) : null);
  const archive = path.join(root, "idd", "archive");
  return { dir: fs.existsSync(dir), state: read("state.yaml"), living: read("change.md"), archive: fs.existsSync(archive) ? fs.readdirSync(archive).sort() : null };
}

// The bug fix fix-pagination, open in a project with one check.
function openBug(t) {
  const { root, git } = project(t);
  ospec(root, ...BUG);
  return { root, git };
}

// The documentation change fix-readme, whose check is ready.
function readyDocs(t) {
  const { root } = project(t);
  ospec(root, ...OPEN_DOCS);
  writeFile(root, "src/pages.txt", "2");
  assert.strictEqual(ospec(root, "check", "--change", "fix-readme", "--json").json.verdict, "ready");
  return root;
}

// The rotate-tokens review approved with one advisory finding, and the code
// changed after it, so its bounded correction can start.
function advisoryReview(t) {
  const root = openRotation(t);
  review(root, "start");
  const [finding] = recordAnswer(root, [WARNING]).json.review.findings;
  writeFile(root, "src/auth/tokens.js", "const TTL = 3600; module.exports = { ttl: TTL };\n");
  return { root, finding };
}

// One case per command, and per subcommand or record type, that writes a
// change: what it acts on and the call that, with a valid configuration,
// writes it. `writes: false` is a replay that changes nothing.
const CASES = [
  {
    name: "record intent of a new change",
    setup: (t) => ({ root: project(t).root, change: "fix-header", args: BUG.map((arg) => (arg === "fix-pagination" ? "fix-header" : arg)) }),
  },
  {
    name: "record assumption",
    setup: (t) => ({ root: openBug(t).root, change: "fix-pagination", args: ["record", "assumption", "--change", "fix-pagination", "--text", "Ten items fill a page."] }),
  },
  {
    name: "record changelog",
    setup: (t) => ({ root: openBug(t).root, change: "fix-pagination", args: ["record", "changelog", "--change", "fix-pagination", "--line", "Fix the last page."] }),
  },
  {
    name: "record completes",
    setup: (t) => {
      const { root } = project(t, { checks: DECLARED_DELIVERY });
      writeFile(root, "CHANGELOG.md", "# Changelog\n\n## [Unreleased]\n\n## [1.4.2] - 2026-10-01\n");
      assert.strictEqual(closeDocsChange(root).code, 0);
      ospec(root, ...BUG);
      return { root, change: "fix-pagination", args: ["record", "completes", "--change", "fix-pagination", "--of", "fix-readme"] };
    },
  },
  {
    name: "record signal",
    setup: (t) => ({ root: openBug(t).root, change: "fix-pagination", args: ["record", "signal", "--change", "fix-pagination", "--signal", "security-boundary", "--reason", "Pages read the session."] }),
  },
  {
    name: "record gate",
    setup: (t) => ({ root: openBug(t).root, change: "fix-pagination", args: ["record", "gate", "--change", "fix-pagination", "--gate", "user-decision", "--open", "--reason", "Which page size?"] }),
  },
  {
    name: "record intent giving the options of its open facts",
    setup: (t) => {
      const { root } = project(t);
      const intent = ["record", "intent", "--change", "fix-pagination", "--kind", "bug", "--summary", "Fix the last page.", "--acceptance", "Two full pages.", "--open-fact", "Is an empty last page shown?"];
      ospec(root, ...intent);
      return { root, change: "fix-pagination", args: [...intent, "--compare", "1=preference", "--option", "1=No: an empty page is the bug", "--option", "1=Yes: it marks the end"] };
    },
  },
  {
    name: "record base",
    setup: (t) => {
      const { root, git } = openBug(t);
      writeFile(root, "src/other.txt", "another change\n");
      git("add", "src/other.txt");
      git("commit", "-q", "--no-verify", "-m", "another change");
      return { root, change: "fix-pagination", args: ["record", "base", "--change", "fix-pagination", "--to", "HEAD", "--reason", "Another change merged behind the opening."] };
    },
  },
  {
    name: "record withdraw, replayed",
    writes: false,
    setup: (t) => {
      const { root } = openBug(t);
      ospec(root, "signals", "--change", "fix-pagination", "--security");
      ospec(root, "record", "retract", "--change", "fix-pagination", "--signal", "security-boundary", "--reason", "No session is read.");
      return { root, change: "fix-pagination", args: ["record", "withdraw", "--change", "fix-pagination", "--obligation", "trust-review", "--reason", "No session is read."] };
    },
  },
  {
    name: "record retract",
    setup: (t) => {
      const { root } = openBug(t);
      ospec(root, "signals", "--change", "fix-pagination", "--security");
      return { root, change: "fix-pagination", args: ["record", "retract", "--change", "fix-pagination", "--signal", "security-boundary", "--reason", "No session is read."] };
    },
  },
  {
    name: "record impact",
    setup: (t) => {
      const { root } = architectureProject(t);
      ospec(root, ...BUG);
      ospec(root, "signals", "--change", "fix-pagination", "--adr", "0002");
      return { root, change: "fix-pagination", args: ["record", "impact", "--change", "fix-pagination", "--adr", "0002", "--impact", "conforms", "--reason", "Keeps the synchronous calls."] };
    },
  },
  {
    name: "record fitness",
    setup: (t) => ({ root: fitnessProject(t).root, change: "order-events", args: ["record", "fitness", "--change", "order-events", "--adr", "0002", "--evidence", "verify.js:1 covers the integration"] }),
  },
  {
    name: "signals",
    setup: (t) => ({ root: openBug(t).root, change: "fix-pagination", args: ["signals", "--change", "fix-pagination", "--path", "src/pages.txt"] }),
  },
  {
    name: "check",
    setup: (t) => {
      const { root } = openBug(t);
      writeFile(root, "src/pages.txt", "2");
      return { root, change: "fix-pagination", args: ["check", "--change", "fix-pagination"] };
    },
  },
  {
    name: "check --close",
    setup: (t) => ({ root: readyDocs(t), change: "fix-readme", args: ["check", "--change", "fix-readme", "--close"] }),
  },
  {
    name: "run",
    setup: (t) => {
      const { root } = openBug(t);
      ospec(root, "signals", "--change", "fix-pagination", "--path", "src/pages.txt");
      return { root, change: "fix-pagination", args: ["run", "--change", "fix-pagination", "--obligation", "repro-test", "--command", "node verify.js"] };
    },
  },
  {
    name: "review start",
    setup: (t) => ({ root: openRotation(t), change: "rotate-tokens", args: ["review", "start", "--change", "rotate-tokens"] }),
  },
  {
    name: "review record",
    setup: (t) => {
      const root = openRotation(t);
      return { root, change: "rotate-tokens", args: ["review", "record", "--change", "rotate-tokens", "--result", answer(root)] };
    },
  },
  {
    name: "review correct",
    setup: (t) => {
      const { root, finding } = advisoryReview(t);
      return { root, change: "rotate-tokens", args: ["review", "correct", "--change", "rotate-tokens", "--finding", finding.id] };
    },
  },
  {
    name: "review validate",
    setup: (t) => {
      const { root, finding } = advisoryReview(t);
      const { validate } = review(root, "correct", "--finding", finding.id).json.review;
      const verdict = {
        request_digest: validate.request_digest,
        reviewed: [{ path: "src/auth/tokens.js", cites: ["src/auth/tokens.js:1"] }],
        outcomes: [{ id: finding.id, status: "resolved" }],
        regression: { detected: false, evidence: ["the exported ttl is still 3600"] },
      };
      return { root, change: "rotate-tokens", args: ["review", "validate", "--change", "rotate-tokens", "--result", JSON.stringify(verdict)] };
    },
  },
  {
    name: "abandon",
    setup: (t) => ({ root: openBug(t).root, change: "fix-pagination", args: ["abandon", "--change", "fix-pagination", "--reason", "Opened by mistake."] }),
  },
  {
    name: "abandon of a change whose archive was interrupted",
    setup: (t) => {
      const { root } = project(t);
      ospec(root, ...OPEN_DOCS);
      ospec(root, "abandon", "--change", "fix-readme", "--reason", "Discarded.");
      const answered = ospec(root, "record", "gate", "--change", "fix-readme", "--gate", "abandon", "--resolve", "--answer", "Yes, drop it.", "--source", "user", "--json");
      // The state was saved and the move never happened.
      fs.renameSync(path.join(root, answered.json.archive.destination), path.join(root, "idd", "fix-readme"));
      return { root, change: "fix-readme", args: ["abandon", "--change", "fix-readme"] };
    },
  },
  {
    name: "close",
    setup: (t) => ({ root: readyDocs(t), change: "fix-readme", args: ["close", "--change", "fix-readme"] }),
  },
];

for (const { name, setup, writes = true } of CASES) {
  test(`[REQ-idd-013] ${name} reads idd/config.yaml before it writes: an invalid one refuses it and leaves the change byte for byte`, (t) => {
    const { root, change, args } = setup(t);
    const valid = fs.readFileSync(path.join(root, CONFIG), "utf8");
    for (const { text, message, how } of invalidConfigs(valid)) {
      writeConfig(root, text);
      const before = snapshot(root, change);
      const refused = ospec(root, ...args, "--json");
      assert.deepStrictEqual([refused.code, refused.json.ok, refused.json.error?.code], [1, false, "config-invalid"], refused.stdout);
      assert.match(refused.json.error.message, message);
      if (how) assert.strictEqual(refused.json.error.how, how);
      assert.deepStrictEqual(snapshot(root, change), before, "a refused command writes nothing");
    }
    // The same call writes once the configuration is valid again.
    writeConfig(root, valid);
    const before = snapshot(root, change);
    const done = ospec(root, ...args, "--json");
    assert.strictEqual(done.json.ok, true, done.stdout);
    if (writes) assert.notDeepStrictEqual(snapshot(root, change), before, `${name} writes with a valid configuration`);
    else assert.strictEqual(done.json.changed, false);
  });
}

test("[REQ-idd-013] config-invalid comes after the usage errors and before the refusals of the change", (t) => {
  const { root } = project(t);
  ospec(root, "record", "intent", "--change", "fix-vague", "--ambiguous", "--request", "Make the pages better.");
  // An unknown key, and a directory in place of the file.
  for (const text of ["schema: spec-driven\n", null]) {
    writeConfig(root, text);
    for (const args of [
      ["record", "assumption", "--change", "nope", "--text", "Ten items fill a page."],
      ["signals", "--change", "nope", "--path", "src/pages.txt"],
      ["check", "--change", "nope"],
      ["run", "--change", "nope", "--obligation", "repro-test", "--command", "node verify.js"],
      ["review", "start", "--change", "nope"],
      ["abandon", "--change", "nope", "--reason", "Opened by mistake."],
      ["close", "--change", "nope"],
      // An ambiguous intent: check answered it without writing, run refused it.
      ["check", "--change", "fix-vague"],
      ["run", "--change", "fix-vague", "--obligation", "repro-test", "--command", "node verify.js"],
    ]) {
      assert.strictEqual(ospec(root, ...args, "--json").json.error?.code, "config-invalid", `${args.join(" ")} (${text === null ? "a directory" : text.trim()})`);
    }
    assert.ok(!fs.existsSync(path.join(root, "idd", "nope")), "no directory for a change that does not exist");
    assert.ok(!fs.existsSync(path.join(root, "idd", "archive")));
    assert.strictEqual(ospec(root, "check", "--json").code, 2, "a usage error comes first");
    assert.strictEqual(ospec(root, "record", "assumption", "--change", "nope", "--json").code, 2);
  }
});

test(
  "[REQ-idd-013] an idd/config.yaml without read permission refuses a write with config-invalid and EACCES",
  { skip: (process.platform === "win32" && "Windows has no read bit") || (process.getuid?.() === 0 && "root reads any file") },
  (t) => {
    const { root } = project(t);
    const args = BUG.map((arg) => (arg === "fix-pagination" ? "fix-header" : arg));
    fs.chmodSync(path.join(root, CONFIG), 0o000);
    const before = snapshot(root, "fix-header");
    const refused = ospec(root, ...args, "--json");
    assert.deepStrictEqual([refused.code, refused.json.ok, refused.json.error?.code], [1, false, "config-invalid"], refused.stdout);
    assert.deepStrictEqual([refused.json.error.message, refused.json.error.how], ["idd/config.yaml cannot be read (EACCES)", UNREADABLE_HOW]);
    assert.deepStrictEqual(snapshot(root, "fix-header"), before, "a refused command writes nothing");
  },
);

test("[REQ-idd-025] the close that resumes a closed change still skips an invalid configuration", (t) => {
  const root = readyDocs(t);
  const closed = ospec(root, "close", "--change", "fix-readme", "--json");
  assert.strictEqual(closed.code, 0, closed.stdout);
  const valid = fs.readFileSync(path.join(root, CONFIG), "utf8");
  for (const { text } of invalidConfigs(valid)) {
    writeConfig(root, text);
    const again = ospec(root, "close", "--change", "fix-readme", "--json");
    assert.strictEqual(again.json.archive?.already_complete, true, again.stdout);
  }
  // An interrupted archive: the closed state was saved, the move never happened.
  fs.renameSync(path.join(root, closed.json.archive.destination), path.join(root, "idd", "fix-readme"));
  const resumed = ospec(root, "close", "--change", "fix-readme", "--json");
  assert.strictEqual(resumed.code, 0, resumed.stdout);
  assert.ok(!fs.existsSync(path.join(root, "idd", "fix-readme")));
});
