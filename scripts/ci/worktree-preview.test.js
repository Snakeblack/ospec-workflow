"use strict";

const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const github = path.resolve(__dirname, "../../.github");
if (process.platform !== "linux" || !fs.existsSync(github)) {
  test.skip("Las vistas de diagnóstico requieren Linux y el directorio .github del repositorio", () => {});
} else {
  // Register the original top-level cases in this file's TAP stream.
  require("../../.github/worktree-preview.test.js");
}
