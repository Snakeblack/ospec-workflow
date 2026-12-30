"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { parse } = require("../frontmatter.js");

function toPosix(relativePath) {
  return relativePath.split(path.sep).join("/");
}

function readFrontmatter(filePath) {
  return parse(fs.readFileSync(filePath, "utf8")).frontmatter;
}

module.exports = { toPosix, readFrontmatter };
