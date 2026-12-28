"use strict";

const assert = require("node:assert/strict");
const { select, count, nodeCases } = require("./bun-tests.js");

// El reporter consume la fase paralela completa, sin lanzar otro proceso.
module.exports = async function* inventory(source, { files = select([]) } = {}) {
  const counts = new Map();
  for await (const [file] of nodeCases(source)) counts.set(file, (counts.get(file) || 0) + 1);
  for (const file of files) {
    const actual = counts.get(file) || 0;
    assert.equal(actual, count(file), `Bun inventory: ${file} expects ${count(file)} cases, Node passed ${actual}`);
  }
  yield `Bun inventory matched Node counts across ${files.length} files.\n`;
};
