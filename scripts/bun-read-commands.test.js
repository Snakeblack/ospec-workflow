"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const shim = path.resolve(__dirname, "../bin/ospec");
const cli = path.join(__dirname, "ospec.js");
const posix = { skip: process.platform === "win32" && "El lanzador usa /bin/sh" };
const queries = [["status"], ["next"], ["team"], ["auto", "status"]];

function project(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "ospec bun "));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function run(file, args, cwd, env) {
  const outputs = ["stdout", "stderr"].map(name => path.join(cwd, name));
  const descriptors = outputs.map(name => fs.openSync(name, "w"));
  try {
    const { status, error } = spawnSync(file, args, { cwd, env, timeout: 30000, stdio: ["ignore", ...descriptors] });
    assert.ifError(error);
    const [stdout, stderr] = outputs.map(name => fs.readFileSync(name, "utf8"));
    return { status, stdout, stderr };
  } finally {
    for (const fd of descriptors) fs.closeSync(fd);
  }
}

function executable(dir, name, body) {
  fs.writeFileSync(path.join(dir, name), "#!/bin/sh\n" + body + "\n", { mode: 0o755 });
}

function fixture(t) {
  const cwd = project(t);
  const env = { PATH: cwd, PLATFORM: "Linux x86_64", VERSION: "1.5.0" };
  executable(cwd, "dirname", 'printf "%s\\n" "${2%/*}"');
  executable(cwd, "uname", 'echo "$PLATFORM"');
  executable(cwd, "node", 'echo node; shift; printf "%s\\n" "$@"');
  return { cwd, env };
}

function addBun(cwd) {
  executable(cwd, "bun", `
    echo called >> calls
    if [ "$1" = --version ]; then
      echo probe >&2
      echo "$VERSION"
      exit "\${PROBE_EXIT:-0}"
    fi
    printf '%s\\n' "$@"
    echo failure >&2
    exit 19`);
}

test("solo las cuatro consultas usan Bun y un error no se reintenta", posix, (t) => {
  const { cwd, env } = fixture(t);
  addBun(cwd);
  for (const query of queries) {
    const args = [...query, "--root", "a b", "*", "", "--json"];
    const { status, stdout, stderr } = run(shim, args, cwd, env);
    assert.equal(status, 19);
    assert.equal(stderr, "failure\n");
    assert.ok(stdout.endsWith("\n" + args.join("\n") + "\n"));
    assert.ok(stdout.split("\n").includes("--no-install"));
  }
  assert.equal(fs.readFileSync(path.join(cwd, "calls"), "utf8"), "called\n".repeat(2 * queries.length));
});

test("los demás comandos y plataformas ni siquiera prueban Bun", posix, (t) => {
  const { cwd, env } = fixture(t);
  addBun(cwd);
  for (const args of [["record", "intent"], ["check", "--close"], ["close"], ["doctor"], ["auto"],
    ["auto", "resume"], ["auto", "status-extra"], ["auto status"], ["next-step"], ["--json", "status"]]) {
    assert.equal(run(shim, args, cwd, env).stdout, "node\n" + args.join("\n") + "\n");
  }
  for (const PLATFORM of ["Linux aarch64", "Darwin x86_64"]) {
    assert.equal(run(shim, ["team"], cwd, { ...env, PLATFORM }).stdout, "node\nteam\n");
  }
  assert.equal(fs.existsSync(path.join(cwd, "calls")), false);
});

test("si falta Bun, difiere la versión o falla la sonda, Node recibe los argumentos originales", posix, (t) => {
  const { cwd, env } = fixture(t);
  const args = ["auto", "status", "--run", "a b"];
  const expected = { status: 0, stdout: "node\n" + args.join("\n") + "\n", stderr: "" };
  assert.deepEqual(run(shim, args, cwd, env), expected);
  addBun(cwd);
  assert.deepEqual(run(shim, args, cwd, { ...env, VERSION: "1.5.1" }), expected);
  assert.deepEqual(run(shim, args, cwd, { ...env, PROBE_EXIT: "1" }), expected);
});

test("Bun real conserva salida, errores, directorio y código de Node sin cargar el proyecto", (t) => {
  if (process.platform !== "linux" || process.arch !== "x64") return t.skip("Requiere Linux x64");
  const cwd = project(t);
  const env = { PATH: process.env.PATH, HOME: cwd };
  const probe = spawnSync("bun", ["--version"], {
    cwd, env, encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "pipe"],
  });
  if (probe.status !== 0 || probe.stdout.trim() !== "1.5.0") return t.skip("Requiere Bun 1.5.0");
  assert.equal(run("git", ["init", "-q"], cwd, env).status, 0);
  fs.writeFileSync(path.join(cwd, "bunfig.toml"), 'preload = ["./foreign.js"]\n');
  fs.writeFileSync(path.join(cwd, "foreign.js"), 'throw new Error("foreign preload")');
  fs.writeFileSync(path.join(cwd, ".env"), "GIT_DIR=missing\n");
  fs.writeFileSync(path.join(cwd, "tsconfig.json"), "invalid");
  env.BUN_OPTIONS = "--preload ./foreign.js";
  executable(cwd, "bun", 'echo called >> calls; PATH="$ORIGINAL_PATH" exec bun "$@"');
  const selected = { ...env, PATH: cwd + ":" + env.PATH, ORIGINAL_PATH: env.PATH };
  const cases = [...queries.map(args => [...args, "--json"]), ["team", "--mode", "bad"], ["next", "--change", "a b"]];
  for (const args of cases) {
    const baseline = run(process.execPath, [cli, ...args], cwd, env);
    assert.ok(baseline.stdout || baseline.stderr);
    assert.deepEqual(run(shim, args, cwd, selected), baseline, args.join(" "));
  }
  assert.equal(fs.readFileSync(path.join(cwd, "calls"), "utf8"), "called\n".repeat(2 * cases.length));
});
