"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runConfigure } = require("./cli.js");
const { validate: validateCodex } = require("./validate-codex.js");
const { main: installMain } = require("./install-codex.js");
const { ospecCliValue } = require("./shared-dir.js");

const ROOT = path.resolve(__dirname, "..", "..");

function tmpDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function listFiles(root, relDir = "", files = []) {
  const absolute = path.join(root, relDir);
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    const relative = relDir ? path.join(relDir, entry.name) : entry.name;
    if (entry.isDirectory()) {
      listFiles(root, relative, files);
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files.sort();
}

test("codex smoke: output is generated and installed as a router AGENTS.md, an orchestrator skill and custom TOML agents", async (t) => {
  const sourceDir = ROOT;
  const buildOut = tmpDir(t, "ospec-codex-smoke-build-");
  const destRepo = tmpDir(t, "ospec-codex-smoke-dest-");

  // 1. Generate + validate the published payload
  const generated = runConfigure({ sourceDir, target: "codex", outDir: buildOut, validate: false, withSdd: true });
  assert.ok(generated.files.length > 0, "codex payload must be non-empty");
  const validation = validateCodex(buildOut);
  assert.deepEqual(validation.errors, [], `published payload must validate cleanly:\n${validation.errors.join("\n")}`);

  // 2. Install into a temp destination repo
  const installExit = installMain([destRepo, "--no-validate"], {
    cwd: sourceDir,
    outDir: buildOut,
    // The developer's model map never reaches the test (E1.156).
    userModelsOptions: { homedir: () => path.join(os.tmpdir(), "ospec-tests-no-home"), env: {} },
    stdout: { write() {} },
    stderr: { write() {} },
    runConfigure({ outDir, validate }) {
      assert.equal(validate, false);
      const result = runConfigure({ sourceDir, target: "codex", outDir, validate: false, withSdd: true });
      return { exitCode: 0, validation: null, files: result.files };
    },
  });
  assert.equal(installExit, 0);
  assert.ok(!fs.existsSync(path.join(destRepo, ".codex", "config.toml")));

  // 3. Root AGENTS.md carries only the router block; the orchestrator is a repo skill (E0.4)
  const agentMdPath = path.join(destRepo, "AGENTS.md");
  assert.ok(fs.existsSync(agentMdPath), "AGENTS.md must be installed at the root");
  const agentMdContent = fs.readFileSync(agentMdPath, "utf8");
  assert.match(agentMdContent, /<!-- ospec-workflow:router:begin -->/);
  assert.match(agentMdContent, /Load the skill `sdd-orchestrator`/);
  assert.doesNotMatch(agentMdContent, /^# SDD Orchestrator$/m, "the orchestrator must not be always-on");
  const skillContent = fs.readFileSync(path.join(destRepo, ".agents", "skills", "sdd-orchestrator", "SKILL.md"), "utf8");
  assert.ok(
    skillContent.includes("sdd-propose") || skillContent.includes("Propose"),
    "the orchestrator skill must contain reference to orchestrator delegation workflows",
  );

  // 4. Custom agents (excluding orchestrator) should be generated as TOML agents
  const agentsDir = path.join(destRepo, ".codex", "agents");
  assert.ok(fs.existsSync(agentsDir), "agents directory must exist");
  assert.ok(fs.existsSync(path.join(agentsDir, "sdd-apply.toml")), "custom agent toml must exist");
  assert.ok(!fs.existsSync(path.join(agentsDir, "sdd-orchestrator.toml")), "orchestrator toml must not exist");
});

test("codex smoke: global install contains every generated skill and preserves user state across two runs", (t) => {
  const sourceDir = ROOT;
  const buildOut = tmpDir(t, "ospec-codex-global-smoke-build-");
  const installSource = tmpDir(t, "ospec-codex-global-smoke-source-");
  const homeDir = tmpDir(t, "ospec-codex-global-smoke-home-");
  const generated = runConfigure({ sourceDir, target: "codex", outDir: buildOut, validate: false, withSdd: true });
  assert.ok(generated.files.length > 0);
  assert.deepEqual(validateCodex(buildOut).errors, []);

  fs.mkdirSync(path.join(homeDir, ".codex"), { recursive: true });
  fs.writeFileSync(path.join(homeDir, ".codex", "config.toml"), "model = \"user-choice\"\n");
  fs.writeFileSync(path.join(homeDir, ".codex", "auth.json"), "{\"token\":\"user-owned\"}\n");
  fs.mkdirSync(path.join(homeDir, ".agents", "skills", "user-extra"), { recursive: true });
  fs.writeFileSync(path.join(homeDir, ".agents", "skills", "user-extra", "SKILL.md"), "keep\n");

  const runInstall = () => installMain([], {
    cwd: installSource,
    env: {},
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
    runConfigure({ outDir }) {
      installOut = outDir;
      fs.cpSync(buildOut, outDir, { recursive: true, force: true });
      return { exitCode: 0, validation: null, files: generated.files };
    },
  });
  let installOut = null;

  assert.equal(runInstall(), 0);
  // The orchestrator carries both markers; the generated tree gets both back.
  const orchestratorRel = path.join("skills", "sdd-orchestrator", "SKILL.md");
  assert.equal(
    fs.readFileSync(path.join(installOut, orchestratorRel), "utf8"),
    fs.readFileSync(path.join(buildOut, orchestratorRel), "utf8"),
    "the generated orchestrator keeps its __OSPEC_SHARED_DIR__ and __OSPEC_RUNTIME_DIR__ markers",
  );
  const installedSkills = path.join(homeDir, ".agents", "skills");
  const generatedSkillFiles = listFiles(path.join(buildOut, "skills"));
  assert.ok(generatedSkillFiles.includes(path.join("commands", "sdd-apply", "SKILL.md")));
  assert.ok(generatedSkillFiles.includes(path.join("accessibility", "SKILL.md")));
  // E0.4 (b): the orchestrator skill is installed with its _shared directory rendered.
  // E1.6 (a): the IDD protocol names the Codex runtime directory, and so do the
  // SDD skills and handlers that run a runtime script (PR4c).
  const sharedDir = path.resolve(installedSkills, "_shared").split(path.sep).join("/");
  const runtimeDir = path.resolve(homeDir, ".codex", "ospec-workflow").split(path.sep).join("/");
  // E1.45: the IDD protocol and foundation name the shim of the platform.
  const renderRuntime = (text) => text.split("__OSPEC_RUNTIME_DIR__/bin/ospec").join(ospecCliValue(runtimeDir)).split("__OSPEC_RUNTIME_DIR__").join(runtimeDir);
  const rendered = (relative, bytes) => {
    const text = bytes.toString("utf8");
    if (!relative.endsWith(".md") || !text.includes("__OSPEC_")) return bytes;
    return Buffer.from(renderRuntime(text.split("__OSPEC_SHARED_DIR__").join(sharedDir)));
  };
  for (const relative of generatedSkillFiles) {
    const generatedBytes = fs.readFileSync(path.join(buildOut, "skills", relative));
    const expected = rendered(relative, generatedBytes);
    assert.ok(
      expected.equals(fs.readFileSync(path.join(installedSkills, relative))),
      `installed skill must match generated payload: ${relative}`,
    );
  }
  const firstSnapshot = generatedSkillFiles.map((relative) => [
    relative,
    fs.readFileSync(path.join(installedSkills, relative), "hex"),
  ]);

  const activeRuntime = path.join(homeDir, ".codex", "ospec-workflow");
  const staleSchema = path.join(activeRuntime, "schemas", "kernel", "obsolete-managed-schema.json");
  const externalSentinel = path.join(homeDir, ".codex", "outside-managed-runtime-sentinel.txt");
  fs.writeFileSync(staleSchema, "obsolete managed schema\n");
  fs.writeFileSync(externalSentinel, "keep outside schemas\n");

  assert.equal(runInstall(), 0);
  assert.deepEqual(
    generatedSkillFiles.map((relative) => [relative, fs.readFileSync(path.join(installedSkills, relative), "hex")]),
    firstSnapshot,
  );
  assert.equal(fs.readFileSync(path.join(installedSkills, "user-extra", "SKILL.md"), "utf8"), "keep\n");
  assert.equal(fs.readFileSync(path.join(homeDir, ".codex", "config.toml"), "utf8"), "model = \"user-choice\"\n");
  assert.equal(fs.readFileSync(path.join(homeDir, ".codex", "auth.json"), "utf8"), "{\"token\":\"user-owned\"}\n");
  assert.equal(fs.existsSync(staleSchema), false, "reinstall must prune stale schemas only inside the managed schemas tree");
  assert.equal(fs.readFileSync(externalSentinel, "utf8"), "keep outside schemas\n", "reinstall must preserve paths outside the managed schemas tree");
  assert.ok(fs.existsSync(path.join(activeRuntime, "schemas", "kernel", "manifest.json")));
  const runtime = require(path.join(activeRuntime, "scripts", "lib", "execution-identities", "index.js"));
  assert.equal(typeof runtime.validateCandidateV2, "function");
  const installedCandidate = JSON.parse(fs.readFileSync(path.join(activeRuntime, "schemas", "kernel", "candidate", "fixtures", "valid", "v2-minimal.json"), "utf8"));
  assert.equal(runtime.validateCandidateV2(installedCandidate), true, "installed runtime must load its installed schema manifest");
  const distSchemas = listFiles(path.join(buildOut, "schemas"));
  const activeSchemas = listFiles(path.join(activeRuntime, "schemas"));
  assert.deepEqual(activeSchemas, distSchemas, "installed schema inventory must equal generated Codex schemas");
  for (const relative of distSchemas) {
    assert.ok(fs.readFileSync(path.join(buildOut, "schemas", relative)).equals(fs.readFileSync(path.join(activeRuntime, "schemas", relative))), relative);
  }
});
