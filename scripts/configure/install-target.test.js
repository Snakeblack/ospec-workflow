"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { assertSafeDest, hostBinarySuffix, copyBinaryToTree, parseArgs, main: installTarget } = require("./install-target.js");

// The developer's model map never reaches these tests (E1.156): a run without
// a fake home reads the map of an empty one, with an empty environment, so it
// runs no opencode.
const NO_USER_MODELS = { homedir: () => path.join(os.tmpdir(), "ospec-tests-no-home"), env: {} };
const testHome = fs.mkdtempSync(path.join(os.tmpdir(), "install-home-"));
test.after(() => fs.rmSync(testHome, { recursive: true, force: true }));
const main = (argv, deps = {}) => installTarget(argv, deps.homedir ? deps : { homedir: () => testHome, userModelsOptions: NO_USER_MODELS, ...deps });

test("assertSafeDest: refuses filesystem root", () => {
  const root = path.parse(process.cwd()).root;
  assert.throws(
    () => assertSafeDest(root, process.cwd()),
    /refusing to sync into.*filesystem root/i
  );
});

test("assertSafeDest: refuses home directory", () => {
  const home = os.homedir();
  if (home) {
    assert.throws(
      () => assertSafeDest(home, process.cwd()),
      /refusing to sync into.*home directory/i
    );
  }
});

test("assertSafeDest: refuses exact source repository", () => {
  const source = process.cwd();
  assert.throws(
    () => assertSafeDest(source, source),
    /refusing to sync into.*equals the source repo/i
  );
});

if (process.platform === "win32") {
  test("assertSafeDest: refuses source repository with different drive letter casing on Windows", () => {
    const source = process.cwd();
    const driveLetter = source[0];
    const toggledDrive = driveLetter === driveLetter.toUpperCase() 
      ? driveLetter.toLowerCase() 
      : driveLetter.toUpperCase();
    const toggledSource = toggledDrive + source.slice(1);

    assert.throws(
      () => assertSafeDest(toggledSource, source),
      /refusing to sync into.*equals the source repo/i
    );
  });
}

test("assertSafeDest: refuses descendant directories (nested targets)", () => {
  const source = process.cwd();
  const nestedDest = path.join(source, "dist", "opencode");
  assert.throws(
    () => assertSafeDest(nestedDest, source),
    /refusing to sync into.*inside the source repository/i
  );
});

test("assertSafeDest: refuses ancestor directories that contain the source", () => {
  const source = process.cwd();
  const parent = path.dirname(source);
  // Only test if not root (e.g. users folder containing the dev folder)
  if (parent !== path.parse(parent).root) {
    assert.throws(
      () => assertSafeDest(parent, source),
      /refusing to sync into.*contains the source repository/i
    );
  }
});

test("assertSafeDest: resolves and blocks symlinked source repositories", (t) => {
  const source = process.cwd();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-symlink-test-"));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const linkPath = path.join(tempDir, "source-link");
  try {
    fs.symlinkSync(source, linkPath, "junction");
  } catch (e) {
    // Windows developer mode might block symlink creation without admin rights;
    // skip test if link creation fails.
    return;
  }

  assert.throws(
    () => assertSafeDest(linkPath, source),
    /refusing to sync into.*equals the source repo/i
  );
});

test("assertSafeDest: allows safe unrelated directories", (t) => {
  // A directory of its own: os.tmpdir() itself contains the repo when the
  // repo lives under it, as the IDD counterproof worktree does.
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-safe-dest-"));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const source = process.cwd();
  assertSafeDest(tempDir, source);
});

test("hostBinarySuffix: returns valid object with os, arch, and ext", () => {
  const suffix = hostBinarySuffix();
  assert.equal(typeof suffix.os, "string");
  assert.equal(typeof suffix.arch, "string");
  assert.equal(typeof suffix.ext, "string");
  
  if (process.platform === "win32") {
    assert.equal(suffix.os, "windows");
    assert.equal(suffix.ext, ".exe");
  } else if (process.platform === "darwin") {
    assert.equal(suffix.os, "darwin");
    assert.equal(suffix.ext, "");
  } else {
    assert.equal(suffix.os, "linux");
    assert.equal(suffix.ext, "");
  }
});

test("parseArgs: parses commands and flags correctly", () => {
  const args = parseArgs(["opencode", "../dest", "--dry-run", "--no-validate", "--source", "/src"]);
  assert.equal(args.target, "opencode");
  assert.equal(args.dest, "../dest");
  assert.equal(args.dryRun, true);
  assert.equal(args.validate, false);
  assert.equal(args.source, "/src");
});

test("parseArgs: rejects --source without a value or followed by another flag", () => {
  assert.throws(() => parseArgs(["opencode", "../dest", "--source"]), /--source requires a value/i);
  assert.throws(
    () => parseArgs(["opencode", "../dest", "--source", "--dry-run"]),
    /--source requires a value/i,
  );
});

test("main: rejects an invalid --source before configuring", () => {
  let configured = false;
  const stderrChunks = [];
  const exitCodeTarget = { exitCode: 0 };

  main(["opencode", "../dest", "--source", "--no-validate"], {
    runConfigure() {
      configured = true;
      return { exitCode: 0 };
    },
    stderr: { write(chunk) { stderrChunks.push(chunk); } },
    exitCodeTarget,
  });

  assert.equal(configured, false);
  assert.equal(exitCodeTarget.exitCode, 2);
  assert.match(stderrChunks.join(""), /--source requires a value/i);
});

test("copyBinaryToTree: skips copy if source binary does not exist", () => {
  const stderrChunks = [];
  const fakeFs = {
    existsSync: () => false,
  };
  const fakeStderr = {
    write: (chunk) => stderrChunks.push(chunk),
  };

  copyBinaryToTree("/out", "opencode", "/src", {
    fs: fakeFs,
    stderr: fakeStderr,
  });

  assert.match(stderrChunks.join(""), /no se encontró el binario ospec-hooks/);
});

test("copyBinaryToTree: required mode throws when the source binary is missing", () => {
  assert.throws(
    () => copyBinaryToTree("/out", "cursor", "/src", { fs: { existsSync: () => false }, required: true }),
    /no se encontró el binario ospec-hooks, obligatorio/,
  );
});

test("copyBinaryToTree: required mode propagates copy failures", () => {
  const fakeFs = {
    existsSync: () => true,
    mkdirSync() {},
    copyFileSync() {
      throw new Error("copy denied");
    },
  };
  assert.throws(
    () => copyBinaryToTree("/out", "cursor", "/src", { fs: fakeFs, required: true }),
    /copy denied/i,
  );
});

test("copyBinaryToTree: non-required mode reports copy failures and continues", () => {
  const stderrChunks = [];
  assert.doesNotThrow(() =>
    copyBinaryToTree("/out", "cursor", "/src", {
      fs: {
        existsSync: () => true,
        mkdirSync() {},
        copyFileSync() {
          throw new Error("optional copy denied");
        },
      },
      stderr: { write(chunk) { stderrChunks.push(chunk); } },
    }),
  );
  assert.match(stderrChunks.join(""), /optional copy denied.*Se continúa/is);
});

test("copyBinaryToTree: copies binary to correct destination directory", () => {
  const stdoutChunks = [];
  const createdDirs = [];
  const copiedFiles = [];
  
  const { os: goos, arch, ext } = hostBinarySuffix();
  const expectedSrc = path.join("/src", "release", "dist", `ospec-hooks-${goos}-${arch}${ext}`);
  const expectedDest = path.join("/out", "release", "dist", `ospec-hooks${ext}`);

  const fakeFs = {
    existsSync: (p) => p === expectedSrc,
    mkdirSync: (p) => createdDirs.push(p),
    copyFileSync: (src, dest) => copiedFiles.push({ src, dest }),
    chmodSync: () => {},
  };
  const fakeStdout = {
    write: (chunk) => stdoutChunks.push(chunk),
  };

  copyBinaryToTree("/out", "opencode", "/src", {
    fs: fakeFs,
    stdout: fakeStdout,
  });

  assert.equal(createdDirs.includes(path.dirname(expectedDest)), true);
  assert.equal(copiedFiles.length, 1);
  assert.equal(copiedFiles[0].src, expectedSrc);
  assert.equal(copiedFiles[0].dest, expectedDest);
});

test("main: aborts with error if arguments are invalid", () => {
  const stderrChunks = [];
  const exitObj = { exitCode: 0 };
  
  main([], {
    stderr: { write: (chunk) => stderrChunks.push(chunk) },
    exitCodeTarget: exitObj,
  });

  assert.equal(exitObj.exitCode, 2);
  assert.match(stderrChunks.join(""), /usage:/i);
});

test("main: aborts if destination directory does not exist", () => {
  const stderrChunks = [];
  const exitObj = { exitCode: 0 };
  const fakeFs = {
    existsSync: () => false,
  };

  main(["opencode", "/nonexistent"], {
    fs: fakeFs,
    stderr: { write: (chunk) => stderrChunks.push(chunk) },
    exitCodeTarget: exitObj,
  });

  assert.equal(exitObj.exitCode, 2);
  assert.match(stderrChunks.join(""), /destination is not an existing directory/i);
});

test("main: builds and syncs a generated tree into a safe destination", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-main-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  fs.mkdirSync(sourceDir);
  fs.mkdirSync(destination);
  const exitObj = { exitCode: 0 };

  main(["github-copilot", destination, "--source", sourceDir], {
    runConfigure({ outDir }) {
      fs.mkdirSync(path.join(outDir, ".github"), { recursive: true });
      fs.writeFileSync(path.join(outDir, ".github", "agent.md"), "agent\n");
      return { exitCode: 0, validation: { stdout: "0 errors, 0 warnings\n", stderr: "" } };
    },
    stdout: { write() {} },
    stderr: { write() {} },
    exitCodeTarget: exitObj,
  });

  assert.equal(exitObj.exitCode, 0);
  assert.equal(fs.readFileSync(path.join(destination, ".github", "agent.md"), "utf8"), "agent\n");
});

// The ospec-hooks binary a source checkout keeps for this platform.
function writeSourceBinary(sourceDir) {
  const { os: goos, arch, ext } = hostBinarySuffix();
  const binary = path.join(sourceDir, "release", "dist", `ospec-hooks-${goos}-${arch}${ext}`);
  fs.mkdirSync(path.dirname(binary), { recursive: true });
  fs.writeFileSync(binary, "binary\n");
}

function stageHooks(root) {
  fs.mkdirSync(path.join(root, "scripts/hooks"), { recursive: true });
  for (const name of ["session-start", "stop", "pre-tool-use", "post-tool-use", "pre-compact", "subagent-stop"]) {
    fs.writeFileSync(path.join(root, "scripts/hooks", name + ".js"), "// fixture");
  }
}

test("main: an opencode install without the ospec-hooks binary warns and installs", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-no-binary-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  fs.mkdirSync(sourceDir);
  fs.mkdirSync(destination);
  const run = (args, omitDependency = false) => {
    const err = [];
    const exitObj = { exitCode: 0 };
    main(["opencode", destination, "--source", sourceDir, ...args], {
      runConfigure({ outDir }) {
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "opencode.json"), "{}\n");
        for (const dir of ["scripts/hooks", "scripts/lib"]) fs.mkdirSync(path.join(outDir, dir), { recursive: true });
        stageHooks(outDir);
        fs.writeFileSync(path.join(outDir, "scripts/hooks/pre-tool-use.js"), 'require("../lib/auto-permission.js")');
        const dependency = path.join(outDir, "scripts/lib/auto-permission.js");
        if (omitDependency === "stop") fs.unlinkSync(path.join(outDir, "scripts/hooks/stop.js"));
        else if (omitDependency) fs.unlinkSync(dependency);
        else fs.writeFileSync(dependency, "owned");
        return { exitCode: 0, validation: null };
      },
      stdout: { write() {} },
      stderr: { write(chunk) { err.push(chunk); } },
      exitCodeTarget: exitObj,
    });
    return { exitCode: exitObj.exitCode, stderr: err.join("") };
  };

  const dryRun = run(["--dry-run"]);
  assert.equal(dryRun.exitCode, 0, "a dry run only warns");
  assert.match(dryRun.stderr, /no se encontró el binario ospec-hooks/);
  const install = run([]);
  assert.equal(install.exitCode, 0, install.stderr);
  assert.match(install.stderr, /no se encontró el binario ospec-hooks.*Node/);
  assert.ok(fs.existsSync(path.join(destination, "opencode.json")));
  const dep = path.join(destination, "scripts/lib/auto-permission.js");
  fs.writeFileSync(dep, "modified");
  const conflict = run([]);
  assert.notEqual(conflict.exitCode, 0);
  assert.match(conflict.stderr, /Runtime ajeno o modificado: scripts\/lib\/auto-permission/);
  assert.equal(fs.readFileSync(dep, "utf8"), "modified");
  writeSourceBinary(sourceDir);
  assert.match(run([]).stderr, /Runtime ajeno o modificado: scripts\/lib\/auto-permission/);
  assert.equal(fs.readFileSync(dep, "utf8"), "modified");
  assert.equal(fs.existsSync(path.join(destination, "release/dist/ospec-hooks" + hostBinarySuffix().ext)), false);
  assert.match(run([], true).stderr, /Dependencia ausente del hook/);
  assert.match(run([], "stop").stderr, /Dependencia ausente del hook: scripts\/hooks\/stop.js/);
  assert.equal(fs.readFileSync(dep, "utf8"), "modified");
});

test("the Node fallback works in an ESM project without changing its package", t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-esm-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const source = path.join(base, "source"), root = path.join(base, "repo");
  fs.mkdirSync(source);
  fs.mkdirSync(root);
  const pkg = path.join(root, "package.json");
  fs.writeFileSync(pkg, '{"type":"module"}');
  const result = { exitCode: 0 };
  main(["opencode", root, "--source", source], {
    runConfigure: options => require("./cli.js").runConfigure({ ...options, sourceDir: path.resolve(__dirname, "../.."), validate: false }),
    exitCodeTarget: result, stdout: { write() {} }, stderr: { write() {} },
  });
  assert.equal(result.exitCode, 0);
  assert.equal(fs.readFileSync(pkg, "utf8"), '{"type":"module"}');
  const env = { PATH: path.dirname(process.execPath), SystemRoot: process.env.SystemRoot };
  assert.equal(require("../lib/auto-host-opencode.js").opencodeGuardRefusal({ root, home: base, baseEnv: env }), null);
});

test("main: an opencode install warns when a global ospec plugin shadows the project's", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-shadow-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  const home = path.join(base, "home");
  fs.mkdirSync(sourceDir);
  fs.mkdirSync(destination);
  writeSourceBinary(sourceDir);
  const runConfigure = ({ outDir }) => {
    stageHooks(outDir);
    fs.mkdirSync(path.join(outDir, ".opencode", "plugins"), { recursive: true });
    fs.writeFileSync(path.join(outDir, ".opencode", "plugins", "ospec.js"), "export default { id: \"ospec\" };\n");
    return { exitCode: 0, validation: null };
  };
  const run = (args) => {
    const err = [];
    const exitObj = { exitCode: 0 };
    main(["opencode", destination, "--source", sourceDir, ...args], {
      runConfigure,
      homedir: () => home,
      env: {},
      stdout: { write() {} },
      stderr: { write(chunk) { err.push(chunk); } },
      exitCodeTarget: exitObj,
    });
    return { exitCode: exitObj.exitCode, stderr: err.join("") };
  };

  assert.doesNotMatch(run([]).stderr, /plugin/, "without a global plugin there is nothing to say");

  const globalPlugin = path.join(home, ".config", "opencode", "plugins", "ospec.js");
  fs.mkdirSync(path.dirname(globalPlugin), { recursive: true });
  fs.writeFileSync(globalPlugin, "export default { id: \"ospec\" };\n");
  for (const args of [[], ["--dry-run"]]) {
    const { exitCode, stderr } = run(args);
    assert.equal(exitCode, 0, "a warning, never a failure");
    assert.ok(stderr.includes(globalPlugin), stderr);
    assert.match(stderr, /npm run setup:opencode/);
  }
});

// The user's model map and the host's list come from the injected home and
// environment, as in the other installers: a test never reads the developer's
// map nor runs their opencode.
test("main: reads the model map from the injected home and lists the models with the injected PATH", { skip: process.platform === "win32" && "a POSIX fake executable" }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-models-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  const home = path.join(base, "home");
  const bin = path.join(base, "bin");
  const calls = path.join(base, "calls.log");
  for (const dir of [sourceDir, destination, path.join(home, ".config", "ospec"), bin]) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(home, ".config", "ospec", "models.yaml"), "opencode:\n  premium: \"anthropic/claude-x\"\n  cheap: \"zai/glm-4\"\n");
  fs.writeFileSync(path.join(bin, "opencode"), `#!/bin/sh\necho "$*" >> '${calls}'\nprintf 'anthropic/claude-x\\nzai/glm-5\\n'\n`, { mode: 0o755 });
  const seen = [];
  const run = (env) => {
    const err = [];
    main(["opencode", destination, "--dry-run", "--source", sourceDir], {
      runConfigure({ outDir, userModels }) {
        seen.push(userModels);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "opencode.json"), "{}\n");
        return { exitCode: 0, validation: null };
      },
      homedir: () => home,
      env,
      stdout: { write() {} },
      stderr: { write(chunk) { err.push(chunk); } },
      exitCodeTarget: { exitCode: 0 },
    });
    return err.join("");
  };

  const stderr = run({ PATH: bin });
  assert.deepEqual(seen, [{ premium: "anthropic/claude-x" }]);
  assert.match(stderr, /aviso: `opencode models --standalone` no lista zai\/glm-4 \(tier cheap\)/);
  assert.deepEqual(fs.readFileSync(calls, "utf8").split("\n").filter(Boolean), ["models --standalone"]);

  // An empty environment has no opencode to run: every name is written as is.
  run({});
  assert.deepEqual(seen[1], { premium: "anthropic/claude-x", cheap: "zai/glm-4" });
  assert.equal(fs.readFileSync(calls, "utf8").split("\n").filter(Boolean).length, 1);
});

test("main: dry-run reports generated entries without syncing them", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-dry-run-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  fs.mkdirSync(sourceDir);
  fs.mkdirSync(destination);
  const stdoutChunks = [];

  main(["opencode", destination, "--dry-run", "--source", sourceDir], {
    runConfigure({ outDir }) {
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, "opencode.json"), "{}\n");
      return { exitCode: 0, validation: null };
    },
    stdout: { write(chunk) { stdoutChunks.push(chunk); } },
    stderr: { write() {} },
    exitCodeTarget: { exitCode: 0 },
  });

  assert.equal(fs.existsSync(path.join(destination, "opencode.json")), false);
  assert.match(stdoutChunks.join(""), /dry-run.*opencode\.json.*no files written/is);
});

test("main: validation failure forwards diagnostics and leaves destination untouched", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-build-fail-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  fs.mkdirSync(sourceDir);
  fs.mkdirSync(destination);
  const stdoutChunks = [];
  const stderrChunks = [];
  const exitCodeTarget = { exitCode: 0 };

  main(["opencode", destination, "--source", sourceDir], {
    runConfigure: () => ({
      exitCode: 7,
      validation: { stdout: "validator summary\n", stderr: "validator detail\n" },
    }),
    stdout: { write(chunk) { stdoutChunks.push(chunk); } },
    stderr: { write(chunk) { stderrChunks.push(chunk); } },
    exitCodeTarget,
  });

  assert.equal(exitCodeTarget.exitCode, 7);
  assert.match(stdoutChunks.join(""), /validator summary/);
  assert.match(stderrChunks.join(""), /validator detail.*nothing synced/is);
  assert.deepEqual(fs.readdirSync(destination), []);
});

test("main: a later sync failure rolls back replaced and new entries and cleans its backup", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-rollback-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const sourceDir = path.join(base, "source");
  const destination = path.join(base, "destination");
  fs.mkdirSync(sourceDir);
  fs.mkdirSync(path.join(destination, ".github"), { recursive: true });
  const originalAgent = path.join(destination, ".github", "agent.md");
  const preservedNestedExtra = path.join(destination, ".github", "local-only.md");
  const preservedTopLevelExtra = path.join(destination, "local-only.txt");
  main(["github-copilot", destination, "--source", sourceDir], {
    stdout: { write() {} }, stderr: { write() {} },
    runConfigure({ outDir }) {
      fs.mkdirSync(path.join(outDir, ".github"), { recursive: true });
      fs.writeFileSync(path.join(outDir, ".github", "agent.md"), Buffer.from([0x00, 0x01, 0xfe, 0xff]));
      return { exitCode: 0 };
    },
  });
  fs.writeFileSync(preservedNestedExtra, "nested extra\n");
  fs.writeFileSync(preservedTopLevelExtra, "top-level extra\n");
  fs.chmodSync(originalAgent, 0o600);
  const originalMode = fs.statSync(originalAgent).mode;

  let generatedScripts;
  const rollbackDirs = [];
  const fsImpl = Object.create(fs);
  fsImpl.cpSync = (src, dest, options) => {
    if (generatedScripts && [generatedScripts, path.join(generatedScripts, "hook.js")].includes(path.resolve(src))) {
      throw new Error("synthetic later-entry copy failure");
    }
    return fs.cpSync(src, dest, options);
  };
  fsImpl.mkdtempSync = (prefix) => {
    const created = fs.mkdtempSync(prefix);
    rollbackDirs.push(created);
    return created;
  };
  const stderrChunks = [];
  const exitCodeTarget = { exitCode: 0 };

  main(["github-copilot", destination, "--source", sourceDir], {
    fs: fsImpl,
    runConfigure({ outDir }) {
      fs.mkdirSync(path.join(outDir, ".github"), { recursive: true });
      fs.writeFileSync(path.join(outDir, ".github", "agent.md"), "replacement\n");
      fs.writeFileSync(path.join(outDir, "new-entry.txt"), "new\n");
      generatedScripts = path.join(outDir, "scripts");
      fs.mkdirSync(generatedScripts, { recursive: true });
      fs.writeFileSync(path.join(generatedScripts, "hook.js"), "hook\n");
      return { exitCode: 0, validation: null };
    },
    stdout: { write() {} },
    stderr: { write(chunk) { stderrChunks.push(chunk); } },
    exitCodeTarget,
  });

  assert.equal(exitCodeTarget.exitCode, 2);
  assert.match(stderrChunks.join(""), /synthetic later-entry copy failure.*rolled back/is);
  assert.deepEqual(fs.readFileSync(originalAgent), Buffer.from([0x00, 0x01, 0xfe, 0xff]));
  assert.equal(fs.statSync(originalAgent).mode, originalMode);
  assert.equal(fs.readFileSync(preservedNestedExtra, "utf8"), "nested extra\n");
  assert.equal(fs.readFileSync(preservedTopLevelExtra, "utf8"), "top-level extra\n");
  assert.equal(fs.existsSync(path.join(destination, "new-entry.txt")), false);
  assert.equal(fs.existsSync(path.join(destination, "scripts")), false);
  assert.ok(rollbackDirs.length > 0);
  assert.ok(rollbackDirs.every((dir) => !fs.existsSync(dir)), "all rollback directories must be cleaned");
});

test("ensureRuntimeBinary: returns existing binary path when present", (t) => {
  const { ensureRuntimeBinary, hostBinarySuffix } = require("./install-target.js");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-binary-test-"));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const binInfo = hostBinarySuffix();
  const binDir = path.join(tempDir, "release", "dist");
  fs.mkdirSync(binDir, { recursive: true });
  const binPath = path.join(binDir, `ospec-hooks-${binInfo.os}-${binInfo.arch}${binInfo.ext}`);
  fs.writeFileSync(binPath, "dummy binary");

  const resolved = ensureRuntimeBinary(tempDir);
  assert.equal(resolved, binPath);
});

test("syncEntriesTransactional preserves recovery backup when rollback fails", (t) => {
  const { syncEntriesTransactional } = require("./install-target.js");
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-recovery-"));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  const source = path.join(sandbox, "source");
  const destination = path.join(sandbox, "destination");
  fs.mkdirSync(source);
  fs.mkdirSync(destination);
  fs.writeFileSync(path.join(source, "agent.md"), "replacement");
  fs.writeFileSync(path.join(source, "later.md"), "new file");
  fs.writeFileSync(path.join(destination, "agent.md"), "user original");

  let backupRoot;
  const fsImpl = Object.create(fs);
  fsImpl.mkdtempSync = () => {
    backupRoot = fs.mkdtempSync(path.join(sandbox, "backup-"));
    return backupRoot;
  };
  fsImpl.cpSync = (src, dest, options) => {
    if (src === path.join(source, "later.md")) throw new Error("copy failed");
    if (src === path.join(backupRoot, "agent.md")) throw new Error("restore failed");
    return fs.cpSync(src, dest, options);
  };

  let failure;
  assert.throws(
    () => syncEntriesTransactional(source, destination, ["agent.md", "later.md"], fsImpl),
    error => {
      assert.match(error.message, /rollback failed/);
      failure = error;
      return true;
    },
  );
  assert.ok(fs.existsSync(path.join(backupRoot, "agent.md")), "original file must survive failed rollback");
  assert.equal(fs.readFileSync(path.join(backupRoot, "agent.md"), "utf8"), "user original");
  assert.ok(failure.message.includes(backupRoot), "error must identify the recovery backup");
});

test("ensureRuntimeBinary: attempts compilation when binary is missing and Go is available", (t) => {
  const { ensureRuntimeBinary, hostBinarySuffix } = require("./install-target.js");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-go-test-"));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const binInfo = hostBinarySuffix();
  const cmdDir = path.join(tempDir, "cmd", "ospec-hooks");
  fs.mkdirSync(cmdDir, { recursive: true });
  const expectedBinPath = path.join(tempDir, "release", "dist", `ospec-hooks-${binInfo.os}-${binInfo.arch}${binInfo.ext}`);

  let spawnCalled = false;
  const mockSpawn = (cmd, args) => {
    if (cmd === "go" && args[0] === "version") {
      return { status: 0 };
    }
    if (cmd === "go" && args[0] === "build") {
      spawnCalled = true;
      fs.mkdirSync(path.dirname(expectedBinPath), { recursive: true });
      fs.writeFileSync(expectedBinPath, "compiled binary");
      return { status: 0 };
    }
    return { status: 1 };
  };

  const resolved = ensureRuntimeBinary(tempDir, { spawnSync: mockSpawn });
  assert.equal(spawnCalled, true);
  assert.equal(resolved, expectedBinPath);
});

test("ensureRuntimeBinary: returns null when Go is unavailable and binary missing", (t) => {
  const { ensureRuntimeBinary } = require("./install-target.js");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-nogo-test-"));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const mockSpawn = () => ({ status: 1 });
  const resolved = ensureRuntimeBinary(tempDir, { spawnSync: mockSpawn });
  assert.equal(resolved, null);
});


// E1.22: a binary in release/dist older than the Go sources is stale. With Go
// available it is rebuilt; a fresh one is reused; without Go the stale one is
// used with a warning.
function staleBinaryFixture(t) {
  const { hostBinarySuffix } = require("./install-target.js");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-stale-bin-"));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const binInfo = hostBinarySuffix();
  const binPath = path.join(tempDir, "release", "dist", `ospec-hooks-${binInfo.os}-${binInfo.arch}${binInfo.ext}`);
  fs.mkdirSync(path.dirname(binPath), { recursive: true });
  fs.writeFileSync(binPath, "old binary");
  const source = path.join(tempDir, "internal", "hooks", "pretooluse.go");
  fs.mkdirSync(path.dirname(source), { recursive: true });
  fs.writeFileSync(source, "package hooks\n");
  fs.mkdirSync(path.join(tempDir, "cmd", "ospec-hooks"), { recursive: true });
  return { tempDir, binPath, source };
}

function goSpawn(binPath, calls) {
  return (cmd, args) => {
    calls.push(`${cmd} ${args[0]}`);
    if (cmd === "go" && args[0] === "version") return { status: 0 };
    if (cmd === "go" && args[0] === "build") {
      fs.writeFileSync(binPath, "new binary");
      return { status: 0 };
    }
    return { status: 1 };
  };
}

test("E1.22: ensureRuntimeBinary rebuilds a binary older than the Go sources", (t) => {
  const { ensureRuntimeBinary } = require("./install-target.js");
  const { tempDir, binPath } = staleBinaryFixture(t);
  const old = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(binPath, old, old);

  const calls = [];
  const resolved = ensureRuntimeBinary(tempDir, { spawnSync: goSpawn(binPath, calls), stdout: { write() {} } });
  assert.equal(resolved, binPath);
  assert.ok(calls.includes("go build"), "a stale binary must be rebuilt");
  assert.equal(fs.readFileSync(binPath, "utf8"), "new binary");
});

test("E1.22: ensureRuntimeBinary reuses a binary newer than the Go sources", (t) => {
  const { ensureRuntimeBinary } = require("./install-target.js");
  const { tempDir, binPath, source } = staleBinaryFixture(t);
  const old = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(source, old, old);

  const calls = [];
  const resolved = ensureRuntimeBinary(tempDir, { spawnSync: goSpawn(binPath, calls), stdout: { write() {} } });
  assert.equal(resolved, binPath);
  assert.ok(!calls.includes("go build"), "a fresh binary must not be rebuilt");
});

test("E1.22: without Go a stale binary is left out, unless the caller allows it", (t) => {
  const { ensureRuntimeBinary } = require("./install-target.js");
  const { tempDir, binPath } = staleBinaryFixture(t);
  const old = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(binPath, old, old);

  const run = (deps) => {
    const warnings = [];
    const resolved = ensureRuntimeBinary(tempDir, {
      spawnSync: () => ({ status: 1 }),
      stdout: { write() {} },
      stderr: { write: (text) => warnings.push(text) },
      ...deps,
    });
    return { resolved, warnings: warnings.join("") };
  };
  const left = run({});
  assert.equal(left.resolved, null);
  assert.match(left.warnings, /desfasado.*no se usa: los hooks usan Node/s);
  const allowed = run({ allowStale: true });
  assert.equal(allowed.resolved, binPath);
  assert.match(allowed.warnings, /desfasado.*se usa igualmente/s);
  assert.equal(fs.readFileSync(binPath, "utf8"), "old binary");
});

// REQ-install-042: a target with a Node fallback runs on Node instead of a
// stale binary.
test("copyBinaryToTree leaves a stale binary out of a tree with a Node fallback including opencode", (t) => {
  const { tempDir, binPath } = staleBinaryFixture(t);
  const old = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(binPath, old, old);
  const { ext } = hostBinarySuffix();
  const run = (target, required) => {
    const outDir = fs.mkdtempSync(path.join(tempDir, `out-${target}-`));
    const warnings = [];
    copyBinaryToTree(outDir, target, tempDir, {
      spawnSync: () => ({ status: 1 }),
      stdout: { write() {} },
      stderr: { write: (text) => warnings.push(text) },
      required,
    });
    return { outDir, warnings: warnings.join("") };
  };

  const copilot = run("github-copilot", false);
  assert.equal(fs.existsSync(path.join(copilot.outDir, "scripts", "hooks", `ospec-hooks${ext}`)), false);
  assert.match(copilot.warnings, /no se usa: los hooks usan Node/);
  assert.doesNotMatch(copilot.warnings, /no se encontró/);
  const opencode = run("opencode", false);
  assert.equal(fs.existsSync(path.join(opencode.outDir, "release", "dist", `ospec-hooks${ext}`)), false);
  assert.match(opencode.warnings, /no se usa: los hooks usan Node/);
});

// REQ-install-042: the sync merges into the repository, so a binary an earlier
// install left would still run ahead of the Node hooks.
test("main: a repository install that ships no binary removes the one an earlier install left", (t) => {
  const { tempDir: sourceDir, binPath } = staleBinaryFixture(t);
  const old = new Date(Date.now() - 3600 * 1000);
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), "install-target-old-binary-"));
  t.after(() => fs.rmSync(destination, { recursive: true, force: true }));
  const { ext } = hostBinarySuffix();
  const leftover = path.join(destination, "scripts", "hooks", `ospec-hooks${ext}`);
  fs.mkdirSync(path.dirname(leftover), { recursive: true });
  fs.writeFileSync(path.join(destination, "scripts", "hooks", "user-note.md"), "mine\n");
  const run = (args) => {
    const out = [];
    const exitObj = { exitCode: 0 };
    main(["github-copilot", destination, "--source", sourceDir, ...args], {
      runConfigure({ outDir }) {
        fs.rmSync(outDir, { recursive: true, force: true });
        fs.mkdirSync(path.join(outDir, "scripts", "hooks"), { recursive: true });
        fs.writeFileSync(path.join(outDir, "scripts", "hooks", "stop.js"), "// stop\n");
        return { exitCode: 0, validation: null };
      },
      spawnSync: () => ({ status: 1 }),
      stdout: { write(chunk) { out.push(chunk); } },
      stderr: { write() {} },
      exitCodeTarget: exitObj,
    });
    return { exitCode: exitObj.exitCode, stdout: out.join("") };
  };

  writeSourceBinary(sourceDir);
  assert.equal(run([]).exitCode, 0);
  assert.equal(fs.readFileSync(leftover, "utf8"), "binary\n");
  fs.utimesSync(binPath, old, old);
  const dryRun = run(["--dry-run"]);
  assert.equal(dryRun.exitCode, 0);
  assert.match(dryRun.stdout, new RegExp(`would remove scripts/hooks/ospec-hooks${ext.replace(".", "\\.")}`));
  assert.equal(fs.existsSync(leftover), true, "a dry run removes nothing");
  const install = run([]);
  assert.equal(install.exitCode, 0);
  assert.equal(fs.existsSync(leftover), false);
  assert.equal(fs.readFileSync(path.join(destination, "scripts", "hooks", "stop.js"), "utf8"), "// stop\n");
  assert.equal(fs.readFileSync(path.join(destination, "scripts", "hooks", "user-note.md"), "utf8"), "mine\n");
  fs.writeFileSync(leftover, "mine");
  assert.equal(run([]).exitCode, 2);
  assert.equal(fs.readFileSync(leftover, "utf8"), "mine");
});

for (const target of ["opencode", "github-copilot"]) {
  test(`Propiedad de repositorio: ${target} conserva colisiones y retira solo el SDD propio`, t => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "repo-ownership-"));
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const source = path.join(base, "source");
    const dest = path.join(base, "repo");
    for (const rel of ["agents", "commands", "rules", "skills", "models.yaml", "scripts/archive-transaction-run.js", "scripts/hooks/ospec-hooks-launch.js", ".mcp.json", "hooks/hooks.json"]) {
      fs.cpSync(path.resolve(__dirname, "../..", rel), path.join(source, rel), { recursive: true });
    }
    writeSourceBinary(source);
    const open = target === "opencode";
    if (open) stageHooks(source);
    const root = open ? ".opencode" : ".github";
    const agent = name => root + "/agents/" + name + (open ? ".md" : ".agent.md");
    const manifest = root + "/.ospec-workflow-install.json";
    const read = rel => fs.readFileSync(path.join(dest, rel), "utf8");
    const exists = rel => fs.existsSync(path.join(dest, rel));
    const write = (rel, content) => {
      fs.mkdirSync(path.dirname(path.join(dest, rel)), { recursive: true });
      fs.writeFileSync(path.join(dest, rel), content);
    };
    const io = Object.create(fs);
    function run(args = [], expected = 0) {
      const result = { exitCode: 0 };
      let output = "";
      const stream = { write(chunk) { output += chunk; } };
      main([target, dest, "--source", source, "--no-validate", ...args], {
        fs: io, homedir: () => path.join(base, "home"), env: {}, stdout: stream, stderr: stream, exitCodeTarget: result,
      });
      assert.equal(result.exitCode, expected, output);
      return output;
    }
    const mine = ["models.yaml", "scripts/archive-transaction-run.js", agent("sdd-verify"), agent("sdd-local")];
    for (const rel of mine) write(rel, "mine");
    const notes = path.join(source, "dist", target, "NOTES.md");
    fs.mkdirSync(path.dirname(notes), { recursive: true });
    fs.writeFileSync(notes, "local");
    const { ext } = hostBinarySuffix();
    for (const rel of open ? ["release/dist/ospec-hooks" + ext, ".opencode/release/dist/ospec-hooks" + ext]
      : ["scripts/hooks/ospec-hooks-launch.js", "scripts/hooks/ospec-hooks" + ext]) {
      write(rel, "mine");
      assert.match(run(["--with-sdd"], 2), /ajeno/);
      assert.equal(read(rel), "mine");
      assert.ok(!exists(manifest));
      fs.unlinkSync(path.join(dest, rel));
    }
    assert.doesNotMatch(run(["--with-sdd", "--dry-run"]), /NOTES.md/);
    run(["--with-sdd"]);
    assert.ok(!exists("NOTES.md") && !JSON.parse(read(manifest)).hashes["NOTES.md"]);
    const owned = [agent("sdd-apply"), agent("foundation"), agent(open ? "ospec-workflow" : "sdd-orchestrator"),
      (open ? ".opencode/" : "") + "skills/sdd-apply/SKILL.md"];
    assert.ok(owned.every(exists));
    for (const rel of mine) assert.equal(read(rel), "mine", rel);
    const skill = "skills/sdd-apply/SKILL.md";
    fs.appendFileSync(path.join(source, skill), "\nNueva versión\n");
    write(agent("sdd-archive"), "edited");
    assert.match(run(), /se conserva el paquete SDD/);
    assert.match(read(owned.at(-1)), /Nueva versión/);
    assert.ok(owned.every(exists));
    assert.equal(read(agent("sdd-archive")), "edited");
    const forged = JSON.parse(read(manifest));
    for (const rel of [...mine, "../outside", "notes/sdd-local.md"]) {
      write(rel, "mine");
      forged.hashes[rel] = require("node:crypto").createHash("sha256").update("mine").digest("hex");
    }
    const before = JSON.stringify(forged);
    write(manifest, before);
    assert.match(run(["--no-sdd", "--dry-run"]), /would remove .*sdd-apply/);
    assert.equal(read(manifest), before);
    assert.ok(owned.every(exists));
    const agents = path.join(dest, root, "agents");
    const external = path.join(base, "external");
    fs.renameSync(agents, external);
    fs.symlinkSync(external, agents, "junction");
    run(["--no-sdd"], 2);
    assert.ok(owned.every(exists));
    fs.unlinkSync(agents);
    fs.renameSync(external, agents);
    io.rmSync = (file, options) => {
      if (!options.recursive && file === path.join(dest, owned[0])) throw new Error("fallo al retirar");
      return fs.rmSync(file, options);
    };
    assert.match(run(["--no-sdd"], 2), /fallo al retirar.*rolled back/);
    delete io.rmSync;
    assert.equal(read(manifest), before);
    assert.ok(owned.every(exists));
    run(["--no-sdd"]);
    assert.doesNotMatch(run(), /se conserva el paquete SDD/);
    assert.deepEqual(owned.filter(exists), []);
    assert.equal(read(agent("sdd-archive")), "edited");
    for (const rel of [...mine, "../outside", "notes/sdd-local.md"]) assert.equal(read(rel), "mine", rel);
    write(manifest, '{"target":"foreign"}');
    run(["--with-sdd"], 2);
    assert.equal(read(manifest), '{"target":"foreign"}');
    assert.deepEqual(owned.filter(exists), []);
  });
}

for (const filename of ["opencode.json", "opencode.jsonc", ".mcp.json"]) {
  test(`MCP de proyecto: ${filename} conserva personalizaciones y revierte errores`, (t) => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "project-mcp-"));
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const [source, dest, home] = ["source", "dest", "home"].map(name => path.join(base, name));
    for (const dir of [source, dest, home]) fs.mkdirSync(dir);
    const bin = hostBinarySuffix();
    fs.mkdirSync(path.join(source, "release/dist"), { recursive: true });
    fs.writeFileSync(path.join(source, "release/dist", `ospec-hooks-${bin.os}-${bin.arch}${bin.ext}`), "fake");
    const copilot = filename === ".mcp.json";
    const jsonc = filename.endsWith(".jsonc");
    const file = path.join(dest, filename);
    const other = path.join(dest, "other");
    const read = () => fs.readFileSync(file, "utf8");
    const servers = { markitdown: { command: "default" }, extra: { command: "extra" } };
    const generated = copilot ? { mcpServers: servers } : { mcp: { servers }, instructions: ["new"] };
    function run(...args) {
      const result = { exitCode: 0 };
      main([copilot ? "github-copilot" : "opencode", dest, "--source", source, ...args], {
        homedir: () => home, env: {}, exitCodeTarget: result, stdout: { write() {} }, stderr: { write() {} },
        runConfigure({ outDir }) {
          fs.mkdirSync(outDir, { recursive: true });
          fs.writeFileSync(path.join(outDir, copilot ? filename : "opencode.json"), JSON.stringify(generated));
          fs.writeFileSync(path.join(outDir, "other"), "replacement");
          return { exitCode: 0 };
        },
      });
      return result.exitCode;
    }
    fs.writeFileSync(other, "original");
    for (const bad of ["{", "null", "[]", ...(copilot ? ['{"mcpServers":false}']
      : ['{"mcp":[]}', '{"mcp":{"servers":null}}', '{"instructions":{}}'])]) {
      fs.writeFileSync(file, bad);
      assert.equal(run(), 2, bad);
      assert.equal(read(), bad);
      assert.equal(fs.readFileSync(other, "utf8"), "original");
      assert.deepEqual(fs.readdirSync(dest).sort(), [filename, "other"].sort());
    }
    const custom = { markitdown: { url: "https://mine/*literal*/", disabled: true }, mine: { command: "mine" } };
    const config = copilot ? { mcpServers: custom } : { mcp: { timeout: 42, servers: custom }, instructions: ["mine"] };
    const initial = JSON.stringify({ model: "mine", ...config });
    const raw = jsonc ? '// personal\n' + initial.slice(0, -1) + ', /* fin */}' : initial;
    fs.writeFileSync(file, raw);
    assert.equal(run("--dry-run"), 0);
    assert.equal(read(), raw);
    assert.equal(fs.readFileSync(other, "utf8"), "original");
    assert.equal(run(), 0);
    const first = read();
    if (jsonc) {
      assert.ok(first.includes("// personal") && first.includes("/* fin */"));
      assert.ok(!fs.existsSync(path.join(dest, "opencode.json")));
    }
    const doc = jsonc ? require("./install-engine.js").safeParseJsonc(first) : JSON.parse(first);
    assert.equal(doc.model, "mine");
    assert.deepEqual(copilot ? doc.mcpServers : doc.mcp.servers, { ...servers, ...custom });
    if (!copilot) {
      assert.equal(doc.mcp.timeout, 42);
      assert.deepEqual(doc.instructions, ["mine", "new"]);
    }
    assert.equal(run(), 0);
    assert.equal(read(), first);
    if (jsonc) {
      fs.writeFileSync(file, '{"mcp":{"markitdown":{/* remoto */"url":"mine","enabled":false}},}');
      assert.equal(run(), 0);
      assert.ok(read().includes("/* remoto */"));
      const migrated = require("./install-engine.js").safeParseJsonc(read());
      assert.deepEqual(migrated.mcp.servers.markitdown, { url: "mine", disabled: true });
      assert.equal(migrated.mcp.markitdown, undefined);
    }
  });
}
