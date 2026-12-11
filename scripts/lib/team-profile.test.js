"use strict";

// Team profile defaults (openspec/specs/idd/spec.md, REQ-idd-023).

const test = require("node:test");
const assert = require("node:assert");

const { parseIddConfig } = require("./idd-config.js");
const { TeamProfileError, readOpenspecTeam, resolveTeam, teamDefaults, validateTeam } = require("./team-profile.js");

test("each size decides delivery, branching, changelog, release, review and Strict TDD", () => {
  assert.deepStrictEqual(teamDefaults({ size: "solo" }), {
    delivery_strategy: "single-pr",
    branching: "serial",
    changelog: "CHANGELOG.md",
    release: "per-change",
    review: { quality_review: false, traceability: "advisory", budget_lines: 400 },
    strict_tdd: false,
    tdd_mode: "standard",
    mentorship: "balanced",
  });
  assert.deepStrictEqual(teamDefaults({ size: "small" }), {
    delivery_strategy: "ask-on-risk",
    branching: "parallel",
    changelog: "CHANGELOG.md",
    release: "batched",
    review: { quality_review: true, traceability: "advisory", budget_lines: 400 },
    strict_tdd: true,
    tdd_mode: "focused",
    mentorship: "balanced",
  });
  assert.deepStrictEqual(teamDefaults({ size: "multi-team" }), {
    delivery_strategy: "auto-chain",
    branching: "parallel",
    changelog: "CHANGELOG.md",
    release: "batched",
    review: { quality_review: true, traceability: "required", budget_lines: 400 },
    strict_tdd: true,
    tdd_mode: "strict",
    mentorship: "balanced",
  });
});

test("experience decides mentorship, and a junior team always gets Strict TDD", () => {
  assert.strictEqual(teamDefaults({ size: "solo", experience: "senior" }).mentorship, "expert");
  assert.strictEqual(teamDefaults({ size: "solo", experience: "mixed" }).mentorship, "balanced");
  const junior = teamDefaults({ size: "solo", experience: "junior" });
  assert.strictEqual(junior.mentorship, "mentor");
  assert.strictEqual(junior.strict_tdd, true);
  assert.strictEqual(junior.tdd_mode, "strict");
  assert.strictEqual(junior.delivery_strategy, "single-pr");
});

test("a profile needs a known size and accepts only known keys", () => {
  assert.deepStrictEqual(validateTeam({ size: "small" }), { size: "small", experience: null });
  for (const [section, pattern] of [
    [{}, /team.size must be solo, small, multi-team, got nothing/],
    [{ size: "team" }, /got team/],
    [{ size: "solo", experience: "expert" }, /team.experience must be junior, mixed, senior/],
    [{ size: "solo", seniority: "senior" }, /unknown team key: seniority/],
  ]) {
    assert.throws(() => validateTeam(section), (error) => error instanceof TeamProfileError && error.code === "team-invalid" && pattern.test(error.message));
  }
});

test("openspec/config.yaml gives its top-level team section and scale only", () => {
  const text = [
    "schema: spec-driven",
    "# scale: enterprise",
    "testing:",
    "  size: ignored",
    "team:   # the team profile",
    "  size: \"multi-team\"",
    "",
    "  # comment inside",
    "  experience: junior   # new hires",
    "mentorship:",
    "  mode: expert",
    "scale: solo",
  ].join("\r\n");
  assert.deepStrictEqual(readOpenspecTeam(text), { team: { size: "multi-team", experience: "junior" }, scale: "solo" });
  assert.deepStrictEqual(readOpenspecTeam("schema: spec-driven\n"), { team: null, scale: null });
});

test("two projects with different teams get different defaults without a question", () => {
  const solo = resolveTeam({ idd: parseIddConfig("team:\n  size: solo\n  experience: senior\n") });
  const multi = resolveTeam({ idd: parseIddConfig("team:\n  size: multi-team\n  experience: junior\n") });
  assert.deepStrictEqual([solo.mode, solo.source, solo.profile], ["idd", "idd/config.yaml", { size: "solo", experience: "senior" }]);
  assert.deepStrictEqual([multi.mode, multi.source], ["idd", "idd/config.yaml"]);
  for (const key of ["delivery_strategy", "review", "strict_tdd", "mentorship"]) {
    assert.notDeepStrictEqual(solo.defaults[key], multi.defaults[key], `${key} must differ`);
  }
});

test("each mode reads only its own declaration (ADR 0011)", () => {
  const openspecText = "team:\n  size: small\n";
  // IDD never reads openspec/, even when it holds a profile.
  const { branching, changelog, release, ...iddTeam } = resolveTeam({ idd: parseIddConfig("checks:\n  test: npm test\n"), openspecText });
  assert.deepStrictEqual(iddTeam, { mode: "idd", profile: null, source: null, defaults: null });
  assert.strictEqual(branching.source, "recommended");
  // SDD (mode: sdd, or no idd/config.yaml) never reads the IDD team section.
  const sdd = resolveTeam({ idd: parseIddConfig("mode: sdd\nteam:\n  size: solo\n"), openspecText });
  assert.deepStrictEqual([sdd.mode, sdd.source, sdd.profile], ["sdd", "openspec/config.yaml", { size: "small", experience: null }]);
  assert.strictEqual(resolveTeam({ openspecText }).source, "openspec/config.yaml");
  // A requested mode reads that mode's declaration whatever mode is active.
  const idd = parseIddConfig("team:\n  size: solo\n");
  assert.strictEqual(resolveTeam({ idd, openspecText, mode: "sdd" }).profile.size, "small");
  assert.strictEqual(resolveTeam({ idd: parseIddConfig("mode: sdd\nteam:\n  size: solo\n"), openspecText, mode: "idd" }).profile.size, "solo");
  assert.strictEqual(resolveTeam({ openspecText, mode: "idd" }).profile, null);
});

test("SDD falls back to the legacy scale, and no profile keeps today's behavior", () => {
  const legacy = (scale) => resolveTeam({ openspecText: `scale: ${scale}\n` });
  assert.deepStrictEqual(legacy("solo").profile, { size: "solo", experience: null });
  assert.deepStrictEqual(legacy("team").profile, { size: "small", experience: null });
  assert.deepStrictEqual(legacy("enterprise").profile, { size: "multi-team", experience: null });
  assert.strictEqual(legacy("team").source, "openspec/config.yaml scale");
  assert.strictEqual(resolveTeam({ openspecText: "team:\n  size: solo\nscale: enterprise\n" }).profile.size, "solo");
  assert.throws(() => legacy("huge"), (error) => error.code === "team-invalid" && /scale must be solo, team, enterprise/.test(error.message));
  assert.throws(() => resolveTeam({ openspecText: "team:\n  size: big\n" }), (error) => error.code === "team-invalid");
  const { branching, changelog, release, ...none } = resolveTeam({});
  assert.deepStrictEqual(none, { mode: "sdd", profile: null, source: null, defaults: null });
  assert.deepStrictEqual([branching.value, branching.source], ["serial", "recommended"]);
});

test("[REQ-idd-023] delivery.branching wins over the profile, and without either serial is recommended", () => {
  const explicit = resolveTeam({ idd: parseIddConfig("team:\n  size: solo\ndelivery:\n  branching: parallel\n") }).branching;
  assert.deepStrictEqual([explicit.value, explicit.source], ["parallel", "idd/config.yaml"]);
  assert.match(explicit.reasons[0], /delivery.branching is declared in idd\/config.yaml/);
  const profiled = resolveTeam({ idd: parseIddConfig("team:\n  size: multi-team\n") }).branching;
  assert.deepStrictEqual([profiled.value, profiled.source], ["parallel", "team profile"]);
  assert.match(profiled.reasons[0], /team.size multi-team recommends it/);
  const none = resolveTeam({ idd: parseIddConfig("checks:\n  test: npm test\n") }).branching;
  assert.deepStrictEqual([none.value, none.source], ["serial", "recommended"]);
  assert.match(none.how, /^before a new branch, merge the open pull request/);
  // Every answer says why it fits and what to do, and no rule rewrites pushed history.
  for (const branching of [explicit, profiled, none]) {
    assert.ok(branching.reasons.length > 1, "a source reason and the reasons of the value");
    assert.match(branching.how, /never by rewriting pushed history/);
    assert.match(branching.how, /delete the branch after its merge/);
  }
  // SDD keeps its own configuration (ADR 0011): the IDD delivery section is not read.
  const sdd = resolveTeam({ idd: parseIddConfig("mode: sdd\ndelivery:\n  branching: parallel\n"), openspecText: "team:\n  size: solo\n" });
  assert.deepStrictEqual([sdd.branching.value, sdd.branching.source], ["serial", "team profile"]);
});

test("[REQ-idd-029] a declared delivery.language gives the language of every text the project writes, and nothing recommends one", () => {
  const { language } = resolveTeam({ idd: parseIddConfig("team:\n  size: solo\ndelivery:\n  language: PT-br\n") });
  assert.deepStrictEqual([language.value, language.source], ["pt-BR", "idd/config.yaml"]);
  assert.match(language.reasons[0], /delivery.language is declared in idd\/config.yaml/);
  // What it covers, what keeps its own language, and how documentation and comments read.
  assert.match(language.how, /^write commit messages, pull request titles and bodies, changelog entries, documentation and code comments in pt-BR; /);
  assert.match(language.how, /a reply in a thread uses the language of the thread/);
  assert.match(language.how, /already written in another language keeps that one/);
  assert.match(language.how, /concise and functional: .*never the tooling that wrote them or the reasons given in the session$/);
  // No profile and no default decides a language: undeclared, the key is absent.
  for (const text of ["team:\n  size: multi-team\n", "checks:\n  test: npm test\n", "delivery:\n  branching: serial\n"]) {
    assert.ok(!("language" in resolveTeam({ idd: parseIddConfig(text) })));
  }
  assert.ok(!("language" in resolveTeam({})));
  // SDD keeps its own configuration (ADR 0011): the IDD delivery section is not read.
  assert.ok(!("language" in resolveTeam({ idd: parseIddConfig("mode: sdd\ndelivery:\n  language: es\n"), openspecText: "team:\n  size: solo\n" })));
});

test("[REQ-idd-025] delivery.changelog and delivery.release win over the profile, which only recommends them", () => {
  const explicit = resolveTeam({ idd: parseIddConfig("team:\n  size: small\ndelivery:\n  changelog: docs/HISTORY.md\n  release: per-change\n") });
  assert.deepStrictEqual([explicit.changelog.value, explicit.changelog.source], ["docs/HISTORY.md", "idd/config.yaml"]);
  assert.match(explicit.changelog.reasons[0], /delivery.changelog is declared in idd\/config.yaml/);
  assert.match(explicit.changelog.how, /under ## \[Unreleased\] of docs\/HISTORY.md/);
  assert.deepStrictEqual([explicit.release.value, explicit.release.source], ["per-change", "idd/config.yaml"]);
  // Two sizes recommend different cadences, each with its reasons.
  const solo = resolveTeam({ idd: parseIddConfig("team:\n  size: solo\n") });
  const multi = resolveTeam({ idd: parseIddConfig("team:\n  size: multi-team\n") });
  assert.deepStrictEqual([solo.release.value, solo.release.source, multi.release.value], ["per-change", "team profile", "batched"]);
  assert.match(multi.release.reasons[0], /team.size multi-team recommends it/);
  assert.match(multi.release.how, /only when the user asks/);
  assert.deepStrictEqual([multi.changelog.value, multi.changelog.source], ["CHANGELOG.md", "team profile"]);
  const none = resolveTeam({ idd: parseIddConfig("checks:\n  test: npm test\n") });
  assert.deepStrictEqual([none.changelog.value, none.changelog.source, none.release.value], ["CHANGELOG.md", "recommended", "per-change"]);
  assert.match(none.release.reasons[0], /no team profile or delivery.release is declared/);
  // Every cadence that proposes a release leaves it to the user's OK.
  for (const release of [solo.release, multi.release]) assert.match(release.how, /user's OK/);
  const off = resolveTeam({ idd: parseIddConfig("delivery:\n  changelog: none\n  release: none\n") });
  assert.deepStrictEqual([off.changelog.how, off.release.how], ["no changelog entry is written", "no release is proposed"]);
  // SDD does not read the IDD delivery section (ADR 0011).
  const sdd = resolveTeam({ idd: parseIddConfig("mode: sdd\ndelivery:\n  release: none\n"), openspecText: "team:\n  size: solo\n" });
  assert.deepStrictEqual([sdd.release.value, sdd.release.source], ["per-change", "team profile"]);
});

test("[REQ-idd-023] an integration branch moves work branches to it and cuts a version on each promotion", () => {
  const team = (delivery) => resolveTeam({ idd: parseIddConfig(`team:\n  size: solo\ndelivery:\n${delivery}`) });
  const serial = team("  branching: serial\n  integration_branch: dev\n  production_branch: main\n");
  assert.match(serial.branching.how, /branch from the up-to-date integration branch dev; if it moved/);
  assert.match(serial.branching.reasons[2], /starts from the integration branch dev that already holds the previous merge/);
  const parallel = team("  branching: parallel\n  integration_branch: dev\n");
  assert.match(parallel.branching.how, /^branch from the up-to-date integration branch dev; before each merge, integrate the integration branch dev by merge/);
  // The rules: work branches, pull request target, promotion, release/x.y and the merge back.
  assert.deepStrictEqual([serial.integration.value, serial.integration.production, serial.integration.source], ["dev", "main", "idd/config.yaml"]);
  assert.match(serial.integration.reasons[0], /delivery.integration_branch is declared in idd\/config.yaml/);
  for (const rule of [
    /work branches start from the up-to-date dev and their pull requests target dev/,
    /its entry reaches \[Unreleased\] of dev with the merge/,
    /holding only idd\/<change>\/, goes to dev/,
    /main receives merges only from dev or a release\/x.y, each one a version with its tag/,
    /it starts from dev, takes only fixes, may carry x.y.z-rc.N versions, merges into main with its tag and back into dev, and is then deleted/,
    /reaches dev by merging main or the release\/x.y back into it/,
    /never rewriting published history/,
  ]) {
    assert.match(serial.integration.how, rule);
  }
  // Without production_branch the rules name the default branch.
  assert.strictEqual(parallel.integration.production, null);
  assert.match(parallel.integration.how, /the default branch receives merges only from dev/);
  // The solo profile recommends per-change, but only batched fits: the version is proposed on promotion.
  assert.deepStrictEqual([serial.release.value, serial.release.source], ["batched", "recommended"]);
  assert.match(serial.release.reasons[0], /delivery.integration_branch is declared, and batched cuts a version on each promotion/);
  assert.match(serial.release.how, /propose a release when dev is promoted to main or a release\/x.y is cut from it/);
  assert.match(serial.release.how, /user's OK/);
  const declared = team("  integration_branch: dev\n  release: batched\n");
  assert.deepStrictEqual([declared.release.value, declared.release.source], ["batched", "idd/config.yaml"]);
  assert.match(declared.release.how, /when dev is promoted to the default branch/);
  assert.strictEqual(team("  integration_branch: dev\n  release: none\n").release.how, "no release is proposed");
  // Without it nothing changes: no integration block, and the rules name the default branch.
  const plain = team("  branching: serial\n");
  assert.ok(!("integration" in plain));
  assert.match(plain.branching.how, /branch from the up-to-date default branch; if it moved/);
  assert.match(plain.branching.reasons[2], /starts from a default branch that already holds/);
  // SDD does not read it (ADR 0011).
  const sdd = resolveTeam({ idd: parseIddConfig("mode: sdd\ndelivery:\n  integration_branch: dev\n"), openspecText: "team:\n  size: solo\n" });
  assert.deepStrictEqual(["integration" in sdd, sdd.release.value], [false, "per-change"]);
});

test("[REQ-idd-023] a written delivery order gives its rules, and the release defers to it for what it decides", () => {
  const team = (delivery) => resolveTeam({ idd: parseIddConfig(`team:\n  size: solo\ndelivery:\n${delivery}`) });
  const ordered = team("  release: batched\n  order: AGENTS.md\n");
  assert.deepStrictEqual([ordered.order.value, ordered.order.source], ["AGENTS.md", "idd/config.yaml"]);
  assert.match(ordered.order.reasons[0], /delivery.order is declared in idd\/config.yaml/);
  assert.match(ordered.order.reasons[1], /no delivery strategy is proposed and the steps it decides are not asked again/);
  for (const rule of [
    /^read AGENTS.md before the branch and again after ospec close, and follow its steps from the branch to the release without asking what it already decides; /,
    /ask the user only what it reserves to them, and what it leaves unsaid as the other delivery rules say/,
    /the gates of a change still stop for the user/,
    /where it contradicts idd\/config.yaml, follow idd\/config.yaml and tell the user about the contradiction$/,
  ]) {
    assert.match(ordered.order.how, rule);
  }
  // The release rules defer to the order and keep their own for what it leaves unsaid.
  assert.match(ordered.release.how, /^cut versions as AGENTS.md says, asking the user only what it reserves to them; where it says nothing, entries accumulate under \[Unreleased\]; /);
  assert.match(ordered.release.reasons.at(-1), /delivery.order names AGENTS.md, which decides how a version is cut/);
  assert.match(team("  order: docs/delivery.md\n").release.how, /^cut versions as docs\/delivery.md says, .*where it says nothing, after the merge, propose the release ospec close returned/);
  // idd/config.yaml wins over the order: a project without versions keeps none.
  assert.strictEqual(team("  release: none\n  order: AGENTS.md\n").release.how, "no release is proposed");
  // The branching and the changelog keep their rules.
  assert.strictEqual(ordered.branching.how, team("  release: batched\n").branching.how);
  // Without it nothing changes, and SDD does not read it (ADR 0011).
  const plain = team("  release: batched\n");
  assert.ok(!("order" in plain));
  assert.match(plain.release.how, /^entries accumulate under \[Unreleased\]/);
  const sdd = resolveTeam({ idd: parseIddConfig("mode: sdd\ndelivery:\n  order: AGENTS.md\n"), openspecText: "team:\n  size: solo\n" });
  assert.deepStrictEqual(["order" in sdd, sdd.release.how.startsWith("cut versions")], [false, false]);
});

test("REQ-lifecycle-kernel-034: readOpenspecTeam skips the lines of a value", () => {
  assert.equal(readOpenspecTeam("team:\n  notes: |\n    size: multi-team\n  size: solo\n").team.size, "solo");
  assert.equal(readOpenspecTeam("team:\n  size: solo\n  notes: |\n    size: multi-team\n").team.size, "solo");
  assert.deepStrictEqual(readOpenspecTeam("team:\n  size: \"solo\" # one\n  experience: senior\n").team, { size: "solo", experience: "senior" });
  const started = process.hrtime.bigint();
  for (const tail of ["b c", "b\rc", "b\u2028c"]) readOpenspecTeam(`team:\n  size:${" ".repeat(100000)}${tail}\n`);
  assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 1000);
});
