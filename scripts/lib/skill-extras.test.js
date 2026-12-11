"use strict";

// Roadmap E0.3 (b2): five collaboration and niche skills ship only in the
// optional extras package. Every target leaves them out by default and
// installs them with `--with-extras`.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { EXTRA_SKILLS, isExtraSkillPath } = require("./skill-extras.js");
const { transform } = require("./target-transform.js");
const { loadTree, parseModels, PROFILES, SOURCE_ROOTS } = require("../configure/cli.js");

const ROOT = path.resolve(__dirname, "..", "..");
const MODELS = parseModels(fs.readFileSync(path.join(ROOT, "models.yaml"), "utf8"));

function build(target, options = {}) {
  const profile = PROFILES[target];
  const files = loadTree(ROOT, [...SOURCE_ROOTS, ...(profile.sourceRoots || [])]);
  return transform({ files, profile, models: MODELS, ...options }).files.map((file) => file.path);
}

function extrasIn(paths) {
  return EXTRA_SKILLS.filter((name) => paths.some((p) => p.startsWith(`skills/${name}/`) || p.startsWith(`.opencode/skills/${name}/`)));
}

test("the extras package lists the five skills of the audit, each present in the source", () => {
  assert.deepEqual([...EXTRA_SKILLS].sort(), [
    "comment-writer",
    "gh-release-notes",
    "issue-creation",
    "judgment-day",
    "stack-webmcp",
  ]);
  for (const name of EXTRA_SKILLS) {
    assert.ok(fs.existsSync(path.join(ROOT, "skills", name, "SKILL.md")), `skills/${name}/SKILL.md must exist`);
  }
});

test("isExtraSkillPath matches whole skill directories only", () => {
  assert.equal(isExtraSkillPath("skills/judgment-day/SKILL.md"), true);
  assert.equal(isExtraSkillPath("skills/stack-webmcp/references/spec-and-security.md"), true);
  assert.equal(isExtraSkillPath("skills/judgment/SKILL.md"), false);
  assert.equal(isExtraSkillPath("skills/judgment-day-extra/SKILL.md"), false);
  assert.equal(isExtraSkillPath("agents/judgment-day/SKILL.md"), false);
});

for (const target of Object.keys(PROFILES)) {
  test(`${target}: a default build leaves the extras out and --with-extras ships all five`, () => {
    assert.deepEqual(extrasIn(build(target)), []);
    assert.deepEqual(extrasIn(build(target, { withExtras: true })).sort(), [...EXTRA_SKILLS].sort());
  });

  test(`${target}: no build ships the retired caveman and caveman-compress skills`, () => {
    const retired = build(target, { withExtras: true, withSdd: true }).filter((p) => /(^|\/)skills\/caveman(-compress)?\//.test(p));
    assert.deepEqual(retired, []);
  });
}
