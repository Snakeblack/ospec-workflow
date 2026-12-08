"use strict";

// The repo ships two plugin manifests on purpose:
//   - .plugin.json                 canonical, read by VS Code / direct-load
//   - .claude-plugin/plugin.json   compatibility copy, read by the Claude
//                                  distribution and the generator (cli.js source)
// They MUST describe the same plugin (same name, version, component wiring) or a
// consumer loads stale metadata. Nothing derives one from the other, so this test
// is the contract that keeps them from drifting. If you change one, change both.
//
// The published release version is whatever .claude-plugin/plugin.json carries at
// tag time (publish-marketplace.yml reads it via cli.js). A release bump that
// touches package.json but not the manifests therefore ships a STALE plugin
// version while every cross-manifest check still passes. That actually happened
// for 2.4.8: package.json was bumped first, the manifests lagged at 2.4.7, and
// the release branch was published as 2.4.7. So this test also pins package.json
// and openspec/config.yaml to the manifest version: a partial bump now fails CI
// before a release can ship.

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const CANONICAL = path.join(ROOT, ".plugin.json");
const CLAUDE_COPY = path.join(ROOT, ".claude-plugin", "plugin.json");
const PACKAGE_JSON = path.join(ROOT, "package.json");
const OPENSPEC_CONFIG = path.join(ROOT, "openspec", "config.yaml");
const CHANGELOG = path.join(ROOT, "CHANGELOG.md");
const ROADMAP = path.join(ROOT, "docs", "roadmaps", "harness-evolution.md");

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

test("the canonical and Claude manifests stay in sync", () => {
  const canonical = readJson(CANONICAL);
  const claudeCopy = readJson(CLAUDE_COPY);

  assert.deepEqual(
    claudeCopy,
    canonical,
    ".claude-plugin/plugin.json must mirror the canonical .plugin.json (bump both together)",
  );
});

test("package.json version matches the plugin manifest version", () => {
  const manifestVersion = readJson(CANONICAL).version;
  const packageVersion = readJson(PACKAGE_JSON).version;

  assert.equal(
    packageVersion,
    manifestVersion,
    "package.json version must match .plugin.json (a release bump must update both, or the published plugin ships a stale version)",
  );
});

// REQ-install-037: IDD is the default workflow, so every published description
// leads with it and names SDD as the optional mode.
test("package.json and the plugin manifest publish one IDD-first description", () => {
  const manifestDescription = readJson(CANONICAL).description;
  const packageDescription = readJson(PACKAGE_JSON).description;

  assert.equal(packageDescription, manifestDescription, "package.json description must match .plugin.json");
  assert.match(manifestDescription, /^Impact-driven development \(IDD\)/, "the description must lead with IDD");
  assert.match(manifestDescription, /optional Spec-Driven Development \(SDD\) mode/, "the description must name SDD as optional");
});

test("openspec/config.yaml version matches the plugin manifest version", () => {
  const manifestVersion = readJson(CANONICAL).version;
  const configText = fs.readFileSync(OPENSPEC_CONFIG, "utf8");
  const match = configText.match(/^\s*version:\s*(\S+)\s*$/m);

  assert.ok(match, "openspec/config.yaml must declare a project version");
  assert.equal(
    match[1],
    manifestVersion,
    "openspec/config.yaml version must match .plugin.json (bump both together)",
  );
});

test("release version matches changelog, roadmap, verify report, and tag", () => {
  const packageVersion = readJson(PACKAGE_JSON).version;
  const changelogText = fs.readFileSync(CHANGELOG, "utf8");
  const roadmapText = fs.readFileSync(ROADMAP, "utf8");
  const latestRelease = changelogText.match(/^## \[(\d+\.\d+\.\d+)\].*$/m);
  assert.ok(latestRelease, "CHANGELOG.md must start with a semantic release section");
  assert.equal(latestRelease[1], packageVersion, "latest changelog release must match package.json");

  const nextReleaseOffset = changelogText.indexOf("\n## [", latestRelease.index + latestRelease[0].length);
  const latestSection = changelogText.slice(
    latestRelease.index,
    nextReleaseOffset === -1 ? changelogText.length : nextReleaseOffset
  );
  const archiveMatch = latestSection.match(/`(openspec\/changes\/archive\/[^`/]+)\/`/);
  const directVerification = latestSection.match(
    /\*\*Verificación directa\*\*:\s*`node scripts\/check\.js`\s*\((\d+) tests pasando, 0 fallos y (\d+) omitido(?:s)?\)/,
  );
  assert.ok(
    archiveMatch || directVerification,
    "latest changelog release must reference an archived change or declare direct full-suite verification",
  );

  let reportVersion = null;
  if (archiveMatch) {
    const verifyReport = fs.readFileSync(
      path.join(ROOT, ...archiveMatch[1].split("/"), "verify-report.md"),
      "utf8"
    );
    reportVersion = verifyReport.match(/^\*\*Version\*\*:\s*(\d+\.\d+\.\d+)\s*$/m);
    assert.ok(reportVersion, "release verify-report must declare Version");
  }

  const roadmapVersion = roadmapText.match(/^> \*\*Versión de referencia:\*\* v(\d+\.\d+\.\d+),/m);
  assert.ok(roadmapVersion, "roadmap must declare its reference version");
  if (reportVersion) {
    assert.equal(reportVersion[1], packageVersion, "release verify-report version must match package.json");
  }
  assert.equal(roadmapVersion[1], packageVersion, "roadmap reference must match package.json");

  if (process.env.GITHUB_REF_TYPE === "tag") {
    assert.equal(process.env.GITHUB_REF_NAME, `v${packageVersion}`, "published tag must match package.json");
  }
});

// #606: what the release commit writes (steps 1 and 2 of the Post-Archive Flow
// of AGENTS.md) is what `node scripts/check.js --release` accepts, and the
// figures of «Verificación directa» come from the check evidence ospec close
// names, or from the summary check.js prints last, not from a reading of the
// terminal.
test("the release commit writes the paths check.js --release accepts, and its figures come from checks_cover", () => {
  const { RELEASE_PATHS } = require("./check.js");
  const agents = fs.readFileSync(path.join(ROOT, "AGENTS.md"), "utf8");
  const start = agents.indexOf("1. **Version Update:**");
  const end = agents.indexOf("3. **Documentation Update:**");
  assert.ok(start !== -1 && end > start, "AGENTS.md must keep the version and changelog steps of the Post-Archive Flow");
  const written = [...agents.slice(start, end).matchAll(/\]\(([^)]+)\)/g)].map(([, file]) => file);
  assert.deepEqual([...new Set(written)].sort(), [...RELEASE_PATHS].sort(), "update RELEASE_PATHS in scripts/check.js with what the release commit writes");
  for (const name of ["node scripts/check.js --release <tree>", "checks_cover.runs", "tests_passed", "tests_skipped", "pass", "skipped"]) {
    assert.ok(agents.includes(`\`${name}\``), `AGENTS.md must name ${name}`);
  }
});

// OSP-023: a changelog version is either a published tag or says it never was.
// The package.json version is exempt: its tag is created after the merge.
const UNPUBLISHED_MARKER = /^Esta versión no tiene tag ni GitHub Release\. El cambio quedó incluido en \[(\d+\.\d+\.\d+)\]\.$/m;

test("every changelog version has a tag or the unpublished marker, and every tag has a version", (t) => {
  let tags = [];
  try {
    tags = execFileSync("git", ["-C", ROOT, "tag", "--list", "v*"], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  } catch {
    tags = [];
  }
  if (tags.length === 0) {
    t.skip("no local git tags (shallow clone or git unavailable)");
    return;
  }
  const tagged = new Set(tags.map((tag) => tag.replace(/^v/, "")));
  const packageVersion = readJson(PACKAGE_JSON).version;
  const changelogText = fs.readFileSync(CHANGELOG, "utf8");
  const headers = [...changelogText.matchAll(/^## \[(\d+\.\d+\.\d+)\].*$/gm)];
  const failures = [];

  headers.forEach((header, i) => {
    const version = header[1];
    if (version === packageVersion) return;
    const end = i + 1 < headers.length ? headers[i + 1].index : changelogText.length;
    const marker = changelogText.slice(header.index, end).match(UNPUBLISHED_MARKER);
    if (tagged.has(version) && marker) failures.push(`${version}: tagged but marked as unpublished`);
    if (!tagged.has(version) && !marker) failures.push(`${version}: no tag v${version} and no unpublished marker (git fetch --tags?)`);
    if (marker && !tagged.has(marker[1])) failures.push(`${version}: shipped in ${marker[1]}, which has no tag`);
  });

  const versions = new Set(headers.map((header) => header[1]));
  for (const version of tagged) {
    if (/^\d+\.\d+\.\d+$/.test(version) && !versions.has(version)) failures.push(`v${version}: tag without a changelog section`);
  }

  for (const link of changelogText.matchAll(/^\[[^\]]+\]: (\S+)$/gm)) {
    for (const ref of link[1].matchAll(/\bv(\d+\.\d+\.\d+)\b/g)) {
      if (!tagged.has(ref[1])) failures.push(`link ${link[1]}: no tag v${ref[1]}`);
    }
  }

  assert.deepEqual(failures, [], `CHANGELOG.md disagrees with git tag:\n${failures.join("\n")}`);
});

// Nothing updates an [Unreleased] compare link on release, so it goes stale
// (it compared v2.4.5...HEAD until v2.150.5). The heading stays plain text.
test("the changelog has no [Unreleased] link definition", () => {
  const changelogText = fs.readFileSync(CHANGELOG, "utf8");
  assert.doesNotMatch(changelogText, /^\[Unreleased\]:/im, "CHANGELOG.md must not define an [Unreleased] link");
});

test("canonical specs in openspec/specs/**/spec.md contain valid content and no undefined tokens", () => {
  const specsDir = path.join(ROOT, "openspec", "specs");
  const domains = fs.readdirSync(specsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  assert.ok(domains.length > 0, "openspec/specs must contain domain directories");

  for (const domain of domains) {
    const specPath = path.join(specsDir, domain, "spec.md");
    if (!fs.existsSync(specPath)) continue;

    const content = fs.readFileSync(specPath, "utf8");

    assert.equal(
      /^\s*undefined\s*$/m.test(content),
      false,
      `canonical spec ${domain}/spec.md must not contain literal undefined tokens`,
    );

    assert.equal(
      /\[object Object\]/.test(content),
      false,
      `canonical spec ${domain}/spec.md must not contain serialized [object Object] tokens`,
    );

    assert.ok(
      content.trim().length > 0,
      `canonical spec ${domain}/spec.md must not be empty`,
    );
  }

  // The catalog requirement survives; plan selection, budgets and execution
  // (REQ-adversarial-challenges-002..004) were retired in E1.5.
  const advSpec = fs.readFileSync(path.join(specsDir, "adversarial-challenges", "spec.md"), "utf8");
  assert.ok(advSpec.includes("{#REQ-adversarial-challenges-001}"), "canonical adversarial-challenges spec must retain its catalog");
});

