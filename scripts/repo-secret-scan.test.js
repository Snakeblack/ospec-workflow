"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");

const { scanFileForSecrets } = require("./hooks/lib/secret-scan.js");

const ROOT = path.resolve(__dirname, "..");

// El guard pregunta antes de leer un fichero en el que scanFileForSecrets
// encuentra algo, y en una sesión automática esa pregunta para la ejecución.
// Un test o un documento forma sus ejemplos con forma de secreto por partes,
// en ejecución, y así el fichero en disco no la dispara.

// Los archivos de los cambios cerrados los escribe el CLI. Los de IDD
// anteriores a E1.97 y los de SDD citan los hallazgos de las reviews tal cual.
const ARCHIVE_PREFIXES = ["idd/archive/", "openspec/changes/archive/"];

// Entradas de prueba que llevan el ejemplo escrito de una pieza.
const NAMED_INPUTS = [
  // La sonda fechada del análisis de los guards.
  "docs/analysis/probes/hook-security-boundary.cjs",
  // Los casos de la censura, que leen tal cual los tests de JS y de Go.
  "internal/testdata/secret-redaction/cases.json",
  // El corpus de un escenario del banco.
  "scripts/evals/bench/scenarios-knowledge/adjuntos/checks.js",
];

function trackedFiles() {
  const result = spawnSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.split("\0").filter(Boolean);
}

const flagged = (file) => scanFileForSecrets(path.join(ROOT, file)).matched;

test("ningún fichero versionado dispara el escaneo de secretos del guard", () => {
  const files = trackedFiles()
    .filter((file) => !ARCHIVE_PREFIXES.some((prefix) => file.startsWith(prefix)))
    .filter((file) => !NAMED_INPUTS.includes(file));
  assert.ok(files.includes("scripts/hooks/lib/secret-scan.test.js"), "recorre los ficheros versionados");
  assert.deepEqual(files.filter(flagged), [], "forma el ejemplo por partes en ejecución");
});

test("cada entrada de prueba exenta sigue versionada y sigue disparando el escaneo", () => {
  const files = trackedFiles();
  assert.deepEqual(NAMED_INPUTS.filter((file) => !files.includes(file) || !flagged(file)), [], "quítala de NAMED_INPUTS");
});
