"use strict";

const { after } = require("node:test");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function testTempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return dir;
}

// Las pruebas del propio escenario también crean temporales en procesos hijos.
function spawnWithTestTemp(command, args, options) {
  const dir = testTempDir("bench-checks-");
  const env = { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir };
  return spawnSync(command, args, { ...options, env });
}

module.exports = { testTempDir, spawnWithTestTemp };
