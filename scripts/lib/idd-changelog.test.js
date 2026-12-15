"use strict";

// E3.9 the changelog entry of a closed change and the release it proposes
// (openspec/specs/idd/spec.md, REQ-idd-025).

const test = require("node:test");
const assert = require("node:assert");

const { SECTION_BY_KIND, addEntry, changelogEntry, proposeRelease, replaceUnreleasedEntry, unreleasedEntry } = require("./idd-changelog.js");

const ADDED = { section: "Added", line: "- Export to CSV (csv-export)" };

test("[REQ-idd-025] the kind gives the section and the summary the line, with the change id", () => {
  assert.deepStrictEqual(SECTION_BY_KIND, { feature: "Added", bug: "Fixed", refactor: "Changed", docs: "Changed" });
  const state = { change: "csv-export", intent: { kind: "feature", summary: "  Export to\n  CSV  " } };
  assert.deepStrictEqual(changelogEntry(state), ADDED);
  assert.strictEqual(changelogEntry({ change: "fix-it", intent: { kind: "bug", summary: "Fix it." } }).section, "Fixed");
});

test("[REQ-idd-025] the entry goes under [Unreleased], in its section", () => {
  const released = "# Changelog\n\nIntro.\n\n## [Unreleased]\n\n## [1.2.0] - 2026-10-01\n\n### Added\n- Old (old)\n";
  assert.deepStrictEqual(addEntry(released, ADDED), {
    text: "# Changelog\n\nIntro.\n\n## [Unreleased]\n\n### Added\n- Export to CSV (csv-export)\n\n## [1.2.0] - 2026-10-01\n\n### Added\n- Old (old)\n",
    written: true,
  });
  // An existing section gets the line at its end.
  const pending = "## [Unreleased]\n\n### Added\n- First (first)\n\n### Fixed\n- Bug (bug)\n\n## [1.2.0]\n";
  assert.strictEqual(
    addEntry(pending, ADDED).text,
    "## [Unreleased]\n\n### Added\n- First (first)\n- Export to CSV (csv-export)\n\n### Fixed\n- Bug (bug)\n\n## [1.2.0]\n",
  );
  // A new section keeps the Keep a Changelog order: Added, Changed, ..., Fixed.
  assert.strictEqual(addEntry("## [Unreleased]\n\n### Fixed\n- Bug (bug)\n", ADDED).text, "## [Unreleased]\n\n### Added\n- Export to CSV (csv-export)\n\n### Fixed\n- Bug (bug)\n");
  assert.strictEqual(
    addEntry("## [Unreleased]\n\n### Added\n- First (first)\n## [1.2.0]\n", { section: "Changed", line: "- Tidy (tidy)" }).text,
    "## [Unreleased]\n\n### Added\n- First (first)\n\n### Changed\n- Tidy (tidy)\n\n## [1.2.0]\n",
  );
});

test("[REQ-idd-025] a missing changelog or [Unreleased] is created, and an entry is never added twice", () => {
  const created = addEntry(null, ADDED);
  assert.strictEqual(created.written, true);
  assert.match(created.text, /^# Changelog\n\n.*\n\nThe format is based on \[Keep a Changelog\]\(https:\/\/keepachangelog.com\/en\/1.1.0\/\),\n/);
  assert.ok(created.text.endsWith("\n\n## [Unreleased]\n\n### Added\n- Export to CSV (csv-export)\n"));
  // [Unreleased] goes before the latest version, or after the header without one.
  assert.strictEqual(
    addEntry("# Changelog\n\n## [1.0.0] - 2026-01-01\n- One\n", ADDED).text,
    "# Changelog\n\n## [Unreleased]\n\n### Added\n- Export to CSV (csv-export)\n\n## [1.0.0] - 2026-01-01\n- One\n",
  );
  assert.strictEqual(addEntry("# Changelog\n\nIntro.\n", ADDED).text, "# Changelog\n\nIntro.\n\n## [Unreleased]\n\n### Added\n- Export to CSV (csv-export)\n");
  // Line endings are kept.
  assert.strictEqual(addEntry("# C\r\n\r\n## [Unreleased]\r\n\r\n## [1.0.0]\r\n", ADDED).text, "# C\r\n\r\n## [Unreleased]\r\n\r\n### Added\r\n- Export to CSV (csv-export)\r\n\r\n## [1.0.0]\r\n");
  const once = addEntry("## [Unreleased]\n\n## [1.2.0]\n", ADDED).text;
  assert.deepStrictEqual(addEntry(once, ADDED), { text: once, written: false });
});

test("[REQ-idd-025] the release raises the latest version by the sections of [Unreleased], never to a major", () => {
  assert.deepStrictEqual(proposeRelease("## [Unreleased]\n\n### Added\n- Export (e)\n\n### Fixed\n- Bug (b)\n\n## [1.2.3] - 2026-10-01\n\n## [1.2.2]\n"), {
    version: "1.3.0",
    bump: "minor",
    tag: "v1.3.0",
    notes: "### Added\n- Export (e)\n\n### Fixed\n- Bug (b)",
  });
  assert.deepStrictEqual(proposeRelease("## [Unreleased]\r\n\r\n### Fixed\r\n- Bug (b)\r\n\r\n## 0.9.3\r\n"), { version: "0.9.4", bump: "patch", tag: "v0.9.4", notes: "### Fixed\n- Bug (b)" });
  // Without a plain previous version the user chooses it.
  assert.deepStrictEqual(proposeRelease("## [Unreleased]\n\n### Fixed\n- Bug (b)\n"), { version: null, bump: "patch", tag: null, notes: "### Fixed\n- Bug (b)" });
  assert.strictEqual(proposeRelease("## [Unreleased]\n\n### Fixed\n- Bug (b)\n\n## [2.0.0-rc.1]\n").version, null);
  // Nothing to release.
  assert.strictEqual(proposeRelease("## [Unreleased]\n\n## [1.2.3]\n"), null);
  assert.strictEqual(proposeRelease("# Changelog\n\n## [1.2.3]\n"), null);
});

test("[REQ-idd-025] a declared changelog line replaces the summary and keeps the section of the kind (#512)", () => {
  const state = { change: "fix-readme", intent: { kind: "bug", summary: "Fix a typo." }, changelog_line: "Fix two typos." };
  assert.deepStrictEqual(changelogEntry(state), { section: "Fixed", line: "- Fix two typos. (fix-readme)" });
});

test("[REQ-idd-025] the entry of a change is found and rewritten only under [Unreleased], by its id (#513)", () => {
  const text = "# Changelog\r\n\r\n## [Unreleased]\r\n\r\n### Fixed\r\n- Fix it. (fix-it)\r\n\r\n## [1.0.0]\r\n\r\n### Added\r\n- Pages (pages)\r\n";
  assert.deepStrictEqual(unreleasedEntry(text, "fix-it"), { section: "Fixed", line: "- Fix it. (fix-it)" });
  assert.strictEqual(unreleasedEntry(text, "pages"), null, "a version holds it");
  assert.strictEqual(unreleasedEntry(text, "it"), null, "the whole id ends the line");
  assert.strictEqual(unreleasedEntry(null, "fix-it"), null);
  const replaced = replaceUnreleasedEntry(text, "fix-it", "Fix it\n and more.");
  assert.deepStrictEqual([replaced.written, replaced.entry], [true, { section: "Fixed", line: "- Fix it and more. (fix-it)" }]);
  assert.strictEqual(replaced.text, text.replace("Fix it.", "Fix it and more."), "line endings are kept");
  assert.strictEqual(replaceUnreleasedEntry(replaced.text, "fix-it", "Fix it and more.").written, false);
  assert.deepStrictEqual(replaceUnreleasedEntry(text, "pages", "Other."), { text, written: false, entry: null });
});

test("[REQ-idd-025] a code span keeps its spaces and a line that already ends with its change id does not repeat it (#577)", () => {
  const entry = (changelog_line) => changelogEntry({ change: "fix-exit", intent: { kind: "bug", summary: "Fix it." }, changelog_line }).line;
  // Inside a code span a line break becomes a space and spaces and tabs stay; outside it every run of whitespace folds.
  assert.strictEqual(entry(" Keep  `exit 1:  (none)`\n and\r\n`a\r\nb\tc`  now. "), "- Keep `exit 1:  (none)` and `a b\tc` now. (fix-exit)");
  // As in CommonMark, a run of backticks closes only with the next run of the same length.
  assert.strictEqual(entry("Run ``a  ` b``  and `c  d``  e`"), "- Run ``a  ` b`` and `c  d``  e` (fix-exit)");
  // A run without its closing one is text, and what follows folds as text.
  assert.strictEqual(entry("A `stray  tick and ``one  more"), "- A `stray tick and ``one more (fix-exit)");
  // The id is added unless the line already ends with " (<id>)", trailing spaces aside.
  assert.strictEqual(entry("Fix the exit. (fix-exit)  "), "- Fix the exit. (fix-exit)");
  assert.strictEqual(entry("Fix the exit.(fix-exit)"), "- Fix the exit.(fix-exit) (fix-exit)");
  assert.strictEqual(entry("Fix the exit (fix-exit)."), "- Fix the exit (fix-exit). (fix-exit)");
  assert.strictEqual(entry("Fix the exit (other-change)"), "- Fix the exit (other-change) (fix-exit)");
  assert.strictEqual(changelogEntry({ change: "fix-exit", intent: { kind: "bug", summary: "Fix  `a  b` (fix-exit)" } }).line, "- Fix `a  b` (fix-exit)");

  const text = "## [Unreleased]\n\n### Fixed\n- Fix it. (fix-it)\n";
  const replaced = replaceUnreleasedEntry(text, "fix-it", "Fix `exit 1:  (none)`\n too. (fix-it)");
  assert.deepStrictEqual(replaced.entry, { section: "Fixed", line: "- Fix `exit 1:  (none)` too. (fix-it)" });
  assert.strictEqual(replaced.text, "## [Unreleased]\n\n### Fixed\n- Fix `exit 1:  (none)` too. (fix-it)\n");
  // The id of the follow-up itself is not the id of the entry, so it stays and the entry's id follows.
  assert.strictEqual(replaceUnreleasedEntry(text, "fix-it", "Fix it again. (fix-more)").entry.line, "- Fix it again. (fix-more) (fix-it)");
});
