"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { classifySensitiveFile, isConfigFile, scanContentForSecrets } = require("./secret-scan.js");
const redact = require("./secret-redact.js");
const shell = require("./shell-file-access.js");

// Shared with internal/hooks/secretguards_corpus_test.go: both sides expand the
// templates of the redaction corpus and must give the same answers.
const CORPUS = path.join(__dirname, "..", "..", "..", "internal", "testdata", "secret-guards", "cases.json");

const CYCLES = {
  fill: "aB3xY7kM9pQ2wE5rT8uI1oP4",
  alpha: "aBxYkMpQwErTuIoP",
  upper: "AB3XY7KM9PQ2WE5R",
};

function expand(text) {
  return text
    .replace(/\{\{(fill|alpha|upper):(\d+)\}\}/g, (_m, kind, n) => CYCLES[kind].repeat(Math.ceil(n / CYCLES[kind].length)).slice(0, Number(n)))
    .replace(/\{\{dash5\}\}/g, "-----")
    .replace(/\{\{sq\}\}/g, "'");
}

const raw = fs.readFileSync(CORPUS, "utf8");
const corpus = JSON.parse(raw);

for (const entry of corpus.content) {
  test(`secret guards: ${entry.name}`, () => {
    const input = expand(entry.input);
    const scanner = entry.scanner || null;
    const redaction = entry.redaction || [];
    assert.equal(scanContentForSecrets(input).patternId, scanner, "scanner");
    assert.deepEqual(redact.redactSecrets(input).kinds, redaction, "redaction");
    // The pre-commit blocks what either guard sees, and what `commit` names
    // when neither does.
    assert.equal(redact.detectSecret(input), scanner || redaction[0] || entry.commit || null, "commit");
    // In a configuration file the redaction sees more, and the pre-commit
    // blocks it too.
    const config = entry.config || redaction;
    assert.deepEqual(redact.redactSecrets(input, { configFile: true }).kinds, config, "config file");
    assert.equal(redact.detectSecret(input, { configFile: true }), scanner || config[0] || entry.commit || null, "commit of a config file");
  });
}

for (const entry of corpus.files) {
  test(`file kind: ${entry.path}`, () => {
    assert.equal(isConfigFile(entry.path), entry.config === true, "config");
    assert.equal(classifySensitiveFile(entry.path)?.action === "deny", entry.deny === true, "deny");
  });
}

for (const entry of corpus.shell) {
  test(`shell guard: ${entry.name}`, () => {
    const isDirectory = (file) => file === entry.directory;
    assert.equal(shell.namesDeniedFile(entry.command, undefined, isDirectory), entry.deny, "deny");
    if (entry.reads) {
      assert.deepEqual(shell.shellReadFiles(entry.command), entry.reads, "reads");
    }
  });
}

// The read exemption of a file a path key names: the redaction runs in the
// mode of the file, and a placeholder or letters-only password counts only in
// a file sensitive by name.
for (const entry of corpus.read) {
  test(`read exemption: ${entry.name}`, () => {
    const options = redact.redactionOptionsFor([entry.file]);
    assert.equal(redact.isCoveredByRedaction(expand(entry.input), options, options.sensitiveFile), entry.covered);
  });
}

test("secret guards: the corpus file holds nothing the pre-commit would block", () => {
  raw.split("\n").forEach((line, index) => {
    assert.equal(redact.detectSecret(line), null, `line ${index + 1}`);
  });
});
