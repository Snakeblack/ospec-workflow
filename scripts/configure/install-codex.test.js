"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  usage,
  parseArgs,
  findCodexBin,
  resolveCodexInvocation,
  copyCodexAgents,
  installCodexHooks,
  copyCodexRuntime,
  syncCodexSkills,
  readCodexMcpDefinitions,
  ensureCodexMcps,
  assertManagedPathSafe,
  gatherCodexOwnedFiles,
  transformLegacyServiceTier,
  repairCodexConfig,
  createFilesystemTransaction,
  main: installMain,
} = require("./install-codex.js");
const { resolveModelTier } = require("../hooks/lib/model-tier.js");
const { runConfigure } = require("./cli.js");

// The developer's model map never reaches these tests (E1.156): a run without
// a fake home reads the map of an empty one, with an empty environment.
const NO_USER_MODELS = { homedir: () => path.join(os.tmpdir(), "ospec-tests-no-home"), env: {} };

function main(argv, deps = {}) {
  // Fixtures own temporary homes. The host's CODEX_HOME must never override
  // their homedir mock; tests for an active home can still inject deps.env.
  return installMain(argv, { env: {}, ...(deps.homedir ? {} : { userModelsOptions: NO_USER_MODELS }), ...deps });
}

function makeTempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function readRepoFile(...segments) {
  return fs.readFileSync(path.join(__dirname, "..", "..", ...segments), "utf8");
}

function snapshotTree(root) {
  const snapshot = [];
  const walk = (absolute, relative = "") => {
    if (!fs.existsSync(absolute)) return;
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const childRelative = relative ? path.join(relative, entry.name) : entry.name;
      const childAbsolute = path.join(absolute, entry.name);
      const stat = fs.lstatSync(childAbsolute);
      if (entry.isDirectory()) {
        snapshot.push(["dir", childRelative, stat.mode & 0o777]);
        walk(childAbsolute, childRelative);
      } else if (entry.isFile()) {
        snapshot.push(["file", childRelative, stat.mode & 0o777, fs.readFileSync(childAbsolute, "hex")]);
      } else {
        snapshot.push(["other", childRelative, stat.mode & 0o777]);
      }
    }
  };
  walk(root);
  return snapshot;
}

function failOnceFs(method, destinationPattern) {
  let failed = false;
  return new Proxy(fs, {
    get(target, property) {
      if (property !== method) return target[property];
      return (...args) => {
        const destination = method === "copyFileSync" ? args[1] : args[0];
        if (!failed && destinationPattern.test(String(destination))) {
          failed = true;
          const error = new Error(`injected ${method} failure`);
          error.code = "EIO";
          throw error;
        }
        return target[property](...args);
      };
    },
  });
}

function writeGeneratedCodexTree(root) {
  fs.mkdirSync(path.join(root, ".codex", "agents"), { recursive: true });
  fs.writeFileSync(path.join(root, ".codex", "agents", "apply.toml"), 'name = "apply"\n');
  fs.writeFileSync(path.join(root, ".codex", "agents", "verify.toml"), 'name = "verify"\n');
  fs.writeFileSync(path.join(root, ".codex", "agents", "README.md"), "ignore\n");
  fs.writeFileSync(path.join(root, "AGENTS.md"), "orchestrator instructions\n");
  fs.mkdirSync(path.join(root, "scripts", "hooks"), { recursive: true });
  fs.mkdirSync(path.join(root, "skills", "apply"), { recursive: true });
  fs.mkdirSync(path.join(root, "skills", "verify"), { recursive: true });
  fs.mkdirSync(path.join(root, "skills", "_shared"), { recursive: true });
  fs.mkdirSync(path.join(root, "skills", "standalone-tool", "references"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts", "hooks", "session-start.js"), "// runtime\n");
  fs.writeFileSync(path.join(root, "skills", "apply", "SKILL.md"), "# Apply\n");
  fs.writeFileSync(path.join(root, "skills", "verify", "SKILL.md"), "# Verify\n");
  fs.writeFileSync(path.join(root, "skills", "_shared", "shared.md"), "shared\n");
  fs.writeFileSync(path.join(root, "skills", "standalone-tool", "SKILL.md"), "# Standalone\n");
  fs.writeFileSync(path.join(root, "skills", "standalone-tool", "references", "nested.txt"), "nested\n");
  fs.writeFileSync(
    path.join(root, "hooks.json"),
    JSON.stringify({
      hooks: {
        SessionStart: [{ matcher: ".*", hooks: [{ type: "command", command: 'node "__OSPEC_RUNTIME__/scripts/hooks/ospec-codex-hook.js" session-start', commandWindows: 'node "__OSPEC_RUNTIME__\\scripts\\hooks\\ospec-codex-hook.js" session-start', timeout: 10 }] }],
      },
    }, null, 2),
  );
}

test("parseArgs parses global setup defaults and repo install flags", () => {
  assert.deepEqual(parseArgs([]), {
    dryRun: false,
    repairConfig: false,
    validate: true,
    source: undefined,
    destRepo: undefined,
  });

  assert.deepEqual(parseArgs(["../repo", "--dry-run", "--no-validate", "--source", "../src"]), {
    dryRun: true,
    repairConfig: false,
    validate: false,
    source: "../src",
    destRepo: "../repo",
  });

  assert.equal(parseArgs(["--repair-config"]).repairConfig, true);
  assert.match(parseArgs(["--unknown"]).error, /unknown option.*--unknown/i);
  assert.match(parseArgs(["repo-a", "repo-b"]).error, /only one destination/i);
  assert.match(usage(), /--repair-config/);
});

test("legacy service tier transformation is allowlisted, top-level only, and byte preserving otherwise", () => {
  const valid = Buffer.from('model = "gpt-5"\r\nservice_tier = "fast"\r\n');
  const nested = Buffer.from('[profile]\nservice_tier = "default"\n');
  const lookalikes = Buffer.from('service_tier="default" # comment\nservice_tier = \'default\'\n');

  assert.deepEqual(transformLegacyServiceTier(valid), { matched: false, bytes: valid });
  assert.deepEqual(transformLegacyServiceTier(nested), { matched: false, bytes: nested });
  assert.deepEqual(transformLegacyServiceTier(lookalikes), { matched: false, bytes: lookalikes });
});

test("legacy service tier transformation ignores assignments embedded in multiline TOML strings", () => {
  const input = Buffer.from([
    "literal = '''",
    '# this is string content, not a TOML comment',
    'service_tier = "default"',
    "'''",
    'basic = """prefix \\""" still string',
    '# still string content',
    'service_tier = "default"',
    '"""',
    '# actual top-level legacy assignment follows',
    'service_tier = "default"',
    'model = "gpt-5"',
    "",
  ].join("\r\n"));
  const expected = Buffer.from([
    "literal = '''",
    '# this is string content, not a TOML comment',
    'service_tier = "default"',
    "'''",
    'basic = """prefix \\""" still string',
    '# still string content',
    'service_tier = "default"',
    '"""',
    '# actual top-level legacy assignment follows',
    'model = "gpt-5"',
    "",
  ].join("\r\n"));

  const transformed = transformLegacyServiceTier(input);

  assert.equal(transformed.matched, true);
  assert.deepEqual(transformed.bytes, expected);
});

test("legacy service tier transformation fails closed when a multiline TOML string is unterminated", () => {
  const ambiguous = Buffer.from([
    'description = """',
    'service_tier = "default"',
    "",
  ].join("\n"));

  assert.deepEqual(transformLegacyServiceTier(ambiguous), { matched: false, bytes: ambiguous });
});

test("repairCodexConfig removes only the exact top-level legacy assignment and preserves BOM, CRLF, comments, mode, auth, and MCP state", (t) => {
  const homeDir = makeTempDir(t, "codex-config-repair-");
  const codexRoot = path.join(homeDir, ".codex");
  const configPath = path.join(codexRoot, "config.toml");
  const authPath = path.join(codexRoot, "auth.json");
  fs.mkdirSync(codexRoot, { recursive: true });
  const before = Buffer.from('\uFEFF# user comment\r\nservice_tier = "default"\r\nmodel = "gpt-5"\r\n');
  const expected = Buffer.from('\uFEFF# user comment\r\nmodel = "gpt-5"\r\n');
  fs.writeFileSync(configPath, before);
  fs.chmodSync(configPath, 0o600);
  const originalMode = fs.statSync(configPath).mode & 0o777;
  fs.writeFileSync(authPath, '{"token":"user-owned"}\n');
  const mcpState = [{ name: "user-owned" }];
  const calls = [];

  const result = repairCodexConfig(configPath, "codex", {
    fs,
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      return { status: 0, stdout: JSON.stringify(mcpState), stderr: "" };
    },
  });

  assert.equal(result.status, "repaired");
  assert.deepEqual(fs.readFileSync(configPath), expected);
  assert.equal(fs.statSync(configPath).mode & 0o777, originalMode);
  assert.deepEqual(fs.readFileSync(result.backupPath), before);
  assert.equal(fs.statSync(result.backupPath).mode & 0o777, originalMode);
  assert.equal(fs.readFileSync(authPath, "utf8"), '{"token":"user-owned"}\n');
  assert.deepEqual(mcpState, [{ name: "user-owned" }]);
  assert.deepEqual(calls, [["codex", "mcp", "list", "--json"]]);
});

test("repairCodexConfig is a no-op for no-match, dry-run, and a second idempotent run", (t) => {
  const root = makeTempDir(t, "codex-config-noop-");
  const configPath = path.join(root, "config.toml");
  const valid = Buffer.from('service_tier = "fast"\n');
  fs.writeFileSync(configPath, valid);
  let validationCalls = 0;
  assert.equal(repairCodexConfig(configPath, "codex", {
    runCodexCommand() { validationCalls += 1; },
  }).status, "no-match");
  assert.deepEqual(fs.readFileSync(configPath), valid);

  const legacy = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  fs.writeFileSync(configPath, legacy);
  assert.equal(repairCodexConfig(configPath, "codex", {
    dryRun: true,
    runCodexCommand() { validationCalls += 1; },
  }).status, "would-repair");
  assert.deepEqual(fs.readFileSync(configPath), legacy);
  assert.equal(fs.readdirSync(root).length, 1);

  const first = repairCodexConfig(configPath, "codex", {
    runCodexCommand() { validationCalls += 1; return { status: 0, stdout: "[]", stderr: "" }; },
  });
  const second = repairCodexConfig(configPath, "codex", {
    runCodexCommand() { validationCalls += 1; return { status: 0, stdout: "[]", stderr: "" }; },
  });
  assert.equal(first.status, "repaired");
  assert.equal(second.status, "no-match");
  assert.equal(validationCalls, 1);
});

test("repairCodexConfig allocates a unique backup without overwriting a collision", (t) => {
  const root = makeTempDir(t, "codex-config-backup-collision-");
  const configPath = path.join(root, "config.toml");
  const collision = `${configPath}.ospec-backup`;
  fs.writeFileSync(configPath, 'service_tier = "default"\n');
  fs.writeFileSync(collision, "keep-existing\n");

  const result = repairCodexConfig(configPath, "codex", {
    runCodexCommand() { return { status: 0, stdout: "[]", stderr: "" }; },
  });

  assert.equal(result.status, "repaired");
  assert.notEqual(result.backupPath, collision);
  assert.equal(fs.readFileSync(collision, "utf8"), "keep-existing\n");
  assert.equal(fs.readFileSync(result.backupPath, "utf8"), 'service_tier = "default"\n');
});

test("repairCodexConfig restores original bytes and mode when write, rename, or Codex validation fails", (t) => {
  for (const failure of ["write", "rename", "validation"]) {
    const root = makeTempDir(t, `codex-config-rollback-${failure}-`);
    const configPath = path.join(root, "config.toml");
    const before = Buffer.from('# keep\nservice_tier = "default"\n');
    fs.writeFileSync(configPath, before);
    fs.chmodSync(configPath, 0o600);
    const originalMode = fs.statSync(configPath).mode & 0o777;
    let failed = false;
    const failingFs = new Proxy(fs, {
      get(target, property) {
        if (failure === "write" && property === "writeFileSync") {
          return (targetPath, ...args) => {
            if (!failed && String(targetPath).includes("ospec-repair")) {
              failed = true;
              const error = new Error("injected write failure"); error.code = "EIO"; throw error;
            }
            return target.writeFileSync(targetPath, ...args);
          };
        }
        if (failure === "rename" && property === "renameSync") {
          return (from, to) => {
            if (!failed && String(from).includes("ospec-repair") && to === configPath) {
              failed = true;
              const error = new Error("injected rename failure"); error.code = "EIO"; throw error;
            }
            return target.renameSync(from, to);
          };
        }
        return target[property];
      },
    });

    assert.throws(() => repairCodexConfig(configPath, "codex", {
      fs: failingFs,
      runCodexCommand() {
        return failure === "validation"
          ? { status: 1, stdout: "", stderr: "invalid config" }
          : { status: 0, stdout: "[]", stderr: "" };
      },
    }), new RegExp(failure === "validation" ? "validation" : failure, "i"));
    assert.deepEqual(fs.readFileSync(configPath), before, failure);
    assert.equal(fs.statSync(configPath).mode & 0o777, originalMode, failure);
    assert.ok(fs.readdirSync(root).some(name => name.includes("ospec-backup")), failure);
    assert.ok(!fs.readdirSync(root).some(name => name.includes("ospec-repair")), failure);
  }
});

test("repairCodexConfig retries transient publish renames with deterministic backoff and converges", (t) => {
  const root = makeTempDir(t, "codex-config-publish-retry-");
  const configPath = path.join(root, "config.toml");
  fs.writeFileSync(configPath, 'service_tier = "default"\nmodel = "gpt-5"\n');
  let publishAttempts = 0;
  const delays = [];
  const transientFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "renameSync") return target[property];
      return (from, to) => {
        if (String(from).includes("ospec-repair") && to === configPath && publishAttempts++ < 2) {
          const error = new Error("publish locked"); error.code = "EPERM"; throw error;
        }
        return target.renameSync(from, to);
      };
    },
  });

  const result = repairCodexConfig(configPath, "codex", {
    fs: transientFs,
    retryOptions: { sleep: delay => delays.push(delay) },
    runCodexCommand() { return { status: 0, stdout: "[]", stderr: "" }; },
  });

  assert.equal(result.status, "repaired");
  assert.equal(publishAttempts, 3);
  assert.deepEqual(delays, [10, 20]);
  assert.equal(fs.readFileSync(configPath, "utf8"), 'model = "gpt-5"\n');
});

test("repairCodexConfig exhausts transient publish retries, then restores the original", (t) => {
  const root = makeTempDir(t, "codex-config-publish-exhaust-");
  const configPath = path.join(root, "config.toml");
  const before = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  fs.writeFileSync(configPath, before);
  let publishAttempts = 0;
  const delays = [];
  const transientFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "renameSync") return target[property];
      return (from, to) => {
        if (String(from).includes("ospec-repair") && to === configPath) {
          publishAttempts += 1;
          const error = new Error("publish still locked"); error.code = "EBUSY"; throw error;
        }
        return target.renameSync(from, to);
      };
    },
  });

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    fs: transientFs,
    retryOptions: { sleep: delay => delays.push(delay) },
    runCodexCommand() { throw new Error("validation must not run"); },
  }), error => error.code === "EBUSY");

  assert.equal(publishAttempts, 4);
  assert.deepEqual(delays, [10, 20, 30]);
  assert.deepEqual(fs.readFileSync(configPath), before);
  assert.ok(fs.readdirSync(root).some(name => name.includes("ospec-backup")));
});

test("repairCodexConfig retries transient rollback renames and restores after validation failure", (t) => {
  const root = makeTempDir(t, "codex-config-restore-retry-");
  const configPath = path.join(root, "config.toml");
  const before = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  fs.writeFileSync(configPath, before);
  let restoreAttempts = 0;
  const delays = [];
  const transientFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "renameSync") return target[property];
      return (from, to) => {
        if (String(from).includes("ospec-original") && to === configPath && restoreAttempts++ < 2) {
          const error = new Error("restore locked"); error.code = "EACCES"; throw error;
        }
        return target.renameSync(from, to);
      };
    },
  });

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    fs: transientFs,
    retryOptions: { sleep: delay => delays.push(delay) },
    runCodexCommand() { return { status: 1, stdout: "", stderr: "invalid" }; },
  }), /validation failed/i);

  assert.equal(restoreAttempts, 3);
  assert.deepEqual(delays, [10, 20]);
  assert.deepEqual(fs.readFileSync(configPath), before);
});

test("repairCodexConfig reports sanitized Codex validation diagnostics", (t) => {
  const root = makeTempDir(t, "codex-config-diagnostics-");
  const configPath = path.join(root, "config.toml");
  fs.writeFileSync(configPath, 'service_tier = "default"\n');

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    runCodexCommand() {
      return {
        status: 7,
        stdout: "  validation context\u0000  \n",
        stderr: "  invalid config at line 6\r\n  ",
      };
    },
  }), (error) => {
    assert.match(error.message, /stderr: invalid config at line 6/i);
    assert.match(error.message, /stdout: validation context/i);
    assert.doesNotMatch(error.message, /\u0000/);
    return true;
  });
});

test("repairCodexConfig fails closed without overwriting a concurrent config change", (t) => {
  const root = makeTempDir(t, "codex-config-concurrent-");
  const configPath = path.join(root, "config.toml");
  const initial = 'service_tier = "default"\nmodel = "gpt-5"\n';
  const concurrent = 'service_tier = "flex"\nmodel = "gpt-5.1"\n';
  fs.writeFileSync(configPath, initial);
  let mutated = false;
  const concurrentFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "writeFileSync") return target[property];
      return (targetPath, ...args) => {
        const result = target.writeFileSync(targetPath, ...args);
        if (!mutated && String(targetPath).includes("ospec-repair")) {
          mutated = true;
          target.writeFileSync(configPath, concurrent);
        }
        return result;
      };
    },
  });
  let validations = 0;

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    fs: concurrentFs,
    runCodexCommand() { validations += 1; return { status: 0, stdout: "[]", stderr: "" }; },
  }), /changed concurrently/i);

  assert.equal(validations, 0);
  assert.equal(fs.readFileSync(configPath, "utf8"), concurrent);
  assert.ok(fs.readdirSync(root).some(name => name.includes("ospec-backup")));
  assert.ok(!fs.readdirSync(root).some(name => name.includes("ospec-repair")));
});

test("repairCodexConfig detects bytes changed inside the config-to-recovery rename and restores them without publishing", (t) => {
  const root = makeTempDir(t, "codex-config-rename-race-");
  const configPath = path.join(root, "config.toml");
  const initial = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  const concurrent = Buffer.from('service_tier = "flex"\nmodel = "gpt-5.2"\n');
  fs.writeFileSync(configPath, initial);
  let injected = false;
  let validations = 0;
  const concurrentFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "renameSync") return target[property];
      return (from, to) => {
        if (!injected && from === configPath && String(to).includes("ospec-original")) {
          injected = true;
          target.writeFileSync(configPath, concurrent);
        }
        return target.renameSync(from, to);
      };
    },
  });

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    fs: concurrentFs,
    runCodexCommand() { validations += 1; return { status: 0, stdout: "[]", stderr: "" }; },
  }), /changed concurrently/i);

  assert.equal(injected, true);
  assert.equal(validations, 0);
  assert.deepEqual(fs.readFileSync(configPath), concurrent);
  assert.ok(fs.readdirSync(root).some(name => name.includes("ospec-backup")));
});

test("repairCodexConfig preserves a concurrent config written inside the publish rename", (t) => {
  const root = makeTempDir(t, "codex-config-publish-race-");
  const configPath = path.join(root, "config.toml");
  const initial = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  const concurrent = Buffer.from('service_tier = "flex"\nmodel = "gpt-5.2"\n');
  fs.writeFileSync(configPath, initial);
  let injected = false;
  let validations = 0;
  const concurrentFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "renameSync") return target[property];
      return (from, to) => {
        const result = target.renameSync(from, to);
        if (!injected && String(from).includes("ospec-repair") && to === configPath) {
          injected = true;
          target.writeFileSync(configPath, concurrent);
        }
        return result;
      };
    },
  });

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    fs: concurrentFs,
    runCodexCommand() { validations += 1; return { status: 0, stdout: "[]", stderr: "" }; },
  }), /changed concurrently|evidence retained/i);

  assert.equal(injected, true);
  assert.equal(validations, 0);
  assert.deepEqual(fs.readFileSync(configPath), concurrent);
  const evidence = fs.readdirSync(root);
  assert.ok(evidence.some(name => name.includes("ospec-backup")));
  assert.ok(evidence.some(name => name.includes("ospec-original")));
});

test("repairCodexConfig preserves a concurrent config written while Codex validates", (t) => {
  const root = makeTempDir(t, "codex-config-validation-race-");
  const configPath = path.join(root, "config.toml");
  const initial = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  const concurrent = Buffer.from('service_tier = "flex"\nmodel = "gpt-5.2"\n');
  fs.writeFileSync(configPath, initial);

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    runCodexCommand() {
      fs.writeFileSync(configPath, concurrent);
      return { status: 0, stdout: "[]", stderr: "" };
    },
  }), /changed concurrently|evidence retained/i);

  assert.deepEqual(fs.readFileSync(configPath), concurrent);
  const evidence = fs.readdirSync(root);
  assert.ok(evidence.some(name => name.includes("ospec-backup")));
  assert.ok(evidence.some(name => name.includes("ospec-original")));
});

test("repairCodexConfig detects a same-byte config replacement by filesystem identity", (t) => {
  const root = makeTempDir(t, "codex-config-identity-race-");
  const configPath = path.join(root, "config.toml");
  const replacementPath = path.join(root, "concurrent-replacement.toml");
  const initial = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  const transformed = Buffer.from('model = "gpt-5"\n');
  fs.writeFileSync(configPath, initial);

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    runCodexCommand() {
      fs.writeFileSync(replacementPath, transformed);
      fs.rmSync(configPath);
      fs.renameSync(replacementPath, configPath);
      return { status: 0, stdout: "[]", stderr: "" };
    },
  }), /changed concurrently|evidence retained/i);

  assert.deepEqual(fs.readFileSync(configPath), transformed);
  const evidence = fs.readdirSync(root);
  assert.ok(evidence.some(name => name.includes("ospec-backup")));
  assert.ok(evidence.some(name => name.includes("ospec-original")));
});

test("repairCodexConfig never deletes a recovery changed while Codex validates", (t) => {
  const root = makeTempDir(t, "codex-config-recovery-race-");
  const configPath = path.join(root, "config.toml");
  const initial = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  const concurrent = Buffer.from('service_tier = "flex"\nmodel = "gpt-5.2"\n');
  fs.writeFileSync(configPath, initial);

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    runCodexCommand() {
      const recoveryName = fs.readdirSync(root).find(name => name.includes("ospec-original"));
      assert.ok(recoveryName);
      fs.writeFileSync(path.join(root, recoveryName), concurrent);
      return { status: 0, stdout: "[]", stderr: "" };
    },
  }), /changed concurrently/i);

  assert.deepEqual(fs.readFileSync(configPath), concurrent);
  assert.ok(fs.readdirSync(root).some(name => name.includes("ospec-backup")));
});

test("repairCodexConfig retains both backup and recovery evidence when rollback itself cannot rename", (t) => {
  const root = makeTempDir(t, "codex-config-retained-evidence-");
  const configPath = path.join(root, "config.toml");
  const before = Buffer.from('service_tier = "default"\nmodel = "gpt-5"\n');
  fs.writeFileSync(configPath, before);
  let restoreAttempts = 0;
  const delays = [];
  const failingFs = new Proxy(fs, {
    get(target, property) {
      if (property !== "renameSync") return target[property];
      return (from, to) => {
        if (String(from).includes("ospec-original") && to === configPath) {
          restoreAttempts += 1;
          const error = new Error("injected restore rename failure"); error.code = "EBUSY"; throw error;
        }
        return target.renameSync(from, to);
      };
    },
  });

  assert.throws(() => repairCodexConfig(configPath, "codex", {
    fs: failingFs,
    retryOptions: { sleep: delay => delays.push(delay) },
    runCodexCommand() { return { status: 1, stdout: "", stderr: "invalid config" }; },
  }), error => error instanceof AggregateError && /recovery evidence retained/i.test(error.message));

  assert.equal(restoreAttempts, 4);
  assert.deepEqual(delays, [10, 20, 30]);
  const evidence = fs.readdirSync(root);
  assert.ok(evidence.some(name => name.includes("ospec-backup")));
  assert.ok(evidence.some(name => name.includes("ospec-original")));
  assert.ok(!fs.existsSync(configPath));
});

test("findCodexBin returns the first working codex executable", () => {
  const calls = [];
  const bin = findCodexBin({
    resolveBinFromPath(binName) {
      return `C:\\path\\to\\safe\\bin\\${binName}.cmd`;
    },
    spawnSync(command) {
      calls.push(command);
      return { error: undefined };
    },
  });

  assert.equal(bin, "C:\\path\\to\\safe\\bin\\codex.cmd");
  assert.deepEqual(calls, ["C:\\path\\to\\safe\\bin\\codex.cmd"]);
});

test("copyCodexAgents copies only TOML agents and preserves unrelated files", (t) => {
  const sourceDir = makeTempDir(t, "codex-source-");
  const destDir = makeTempDir(t, "codex-dest-");
  writeGeneratedCodexTree(sourceDir);
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(path.join(destDir, "notes.txt"), "keep\n");

  copyCodexAgents(sourceDir, destDir);

  assert.ok(fs.existsSync(path.join(destDir, "apply.toml")));
  assert.ok(fs.existsSync(path.join(destDir, "verify.toml")));
  assert.ok(!fs.existsSync(path.join(destDir, "README.md")));
  assert.equal(fs.readFileSync(path.join(destDir, "notes.txt"), "utf8"), "keep\n");
});

test("global native runtime installs hooks and keeps skills outside the runtime", (t) => {
  const outDir = makeTempDir(t, "codex-runtime-source-");
  const codexRoot = makeTempDir(t, "codex-runtime-dest-");
  writeGeneratedCodexTree(outDir);
  fs.writeFileSync(
    path.join(codexRoot, "hooks.json"),
    JSON.stringify({ hooks: { Stop: [{ matcher: "^Bash$", hooks: [{ type: "command", command: "user-hook" }] }] } }),
  );

  const runtimeDir = path.join(codexRoot, "ospec-workflow");
  const skillsRoot = path.join(codexRoot, "..", ".agents", "skills");
  copyCodexRuntime(outDir, runtimeDir);
  syncCodexSkills(outDir, skillsRoot);
  installCodexHooks(outDir, codexRoot, runtimeDir);

  const installed = JSON.parse(fs.readFileSync(path.join(codexRoot, "hooks.json"), "utf8"));
  assert.equal(installed.hooks.Stop[0].hooks[0].command, "user-hook");
  assert.match(installed.hooks.SessionStart[0].hooks[0].command, /ospec-workflow[\\/]scripts[\\/]hooks/);
  assert.doesNotMatch(installed.hooks.SessionStart[0].hooks[0].command, /__OSPEC_RUNTIME__/);
  assert.ok(fs.existsSync(path.join(runtimeDir, "scripts", "hooks", "session-start.js")));
  assert.ok(!fs.existsSync(path.join(runtimeDir, "skills")));
  assert.equal(fs.readFileSync(path.join(skillsRoot, "apply", "SKILL.md"), "utf8"), "# Apply\n");
  assert.equal(fs.readFileSync(path.join(skillsRoot, "verify", "SKILL.md"), "utf8"), "# Verify\n");
  assert.ok(fs.existsSync(path.join(skillsRoot, "_shared", "shared.md")));
  assert.equal(fs.readFileSync(path.join(skillsRoot, "standalone-tool", "SKILL.md"), "utf8"), "# Standalone\n");
  assert.equal(fs.readFileSync(path.join(skillsRoot, "standalone-tool", "references", "nested.txt"), "utf8"), "nested\n");
});

test("copyCodexRuntime refreshes changed runtime bytes and is idempotent", (t) => {
  const outDir = makeTempDir(t, "codex-runtime-sync-source-");
  const runtimeDir = makeTempDir(t, "codex-runtime-sync-dest-");
  const sourceHook = path.join(outDir, "scripts", "hooks", "subagent-stop.js");
  const installedHook = path.join(runtimeDir, "scripts", "hooks", "subagent-stop.js");
  fs.mkdirSync(path.dirname(sourceHook), { recursive: true });
  fs.writeFileSync(sourceHook, "runtime-v1\n");

  const first = copyCodexRuntime(outDir, runtimeDir);
  fs.writeFileSync(sourceHook, "runtime-v2\n");
  const second = copyCodexRuntime(outDir, runtimeDir);
  const third = copyCodexRuntime(outDir, runtimeDir);

  assert.equal(fs.readFileSync(installedHook, "utf8"), "runtime-v2\n");
  assert.ok(first.updated.some((file) => file.endsWith(path.join("scripts", "hooks", "subagent-stop.js"))));
  assert.ok(second.updated.some((file) => file.endsWith(path.join("scripts", "hooks", "subagent-stop.js"))));
  assert.equal(third.updated.length, 0);
  assert.ok(third.unchanged.some((file) => file.endsWith(path.join("scripts", "hooks", "subagent-stop.js"))));
});

test("copyCodexRuntime is a no-op when the generated runtime is absent", (t) => {
  const outDir = makeTempDir(t, "codex-runtime-absent-source-");
  const runtimeDir = makeTempDir(t, "codex-runtime-absent-dest-");

  assert.deepEqual(copyCodexRuntime(outDir, runtimeDir, { fs }), { updated: [], unchanged: [] });
  assert.deepEqual(fs.readdirSync(runtimeDir), []);
});

test("syncCodexSkills installs every generated skill recursively, preserves extras, and is idempotent", (t) => {
  const outDir = makeTempDir(t, "codex-skills-source-");
  const skillsRoot = makeTempDir(t, "codex-skills-dest-");
  writeGeneratedCodexTree(outDir);
  fs.mkdirSync(path.join(skillsRoot, "apply"), { recursive: true });
  fs.writeFileSync(path.join(skillsRoot, "apply", "SKILL.md"), "old\n");
  fs.mkdirSync(path.join(skillsRoot, "user-extra"), { recursive: true });
  fs.writeFileSync(path.join(skillsRoot, "user-extra", "SKILL.md"), "keep\n");
  fs.mkdirSync(path.join(skillsRoot, "stale-ospec"), { recursive: true });
  fs.writeFileSync(path.join(skillsRoot, "stale-ospec", "SKILL.md"), "preserve-without-manifest\n");

  const first = syncCodexSkills(outDir, skillsRoot);
  const second = syncCodexSkills(outDir, skillsRoot);

  assert.equal(fs.readFileSync(path.join(skillsRoot, "apply", "SKILL.md"), "utf8"), "# Apply\n");
  assert.equal(fs.readFileSync(path.join(skillsRoot, "standalone-tool", "SKILL.md"), "utf8"), "# Standalone\n");
  assert.equal(fs.readFileSync(path.join(skillsRoot, "standalone-tool", "references", "nested.txt"), "utf8"), "nested\n");
  assert.equal(fs.readFileSync(path.join(skillsRoot, "user-extra", "SKILL.md"), "utf8"), "keep\n");
  assert.equal(fs.readFileSync(path.join(skillsRoot, "stale-ospec", "SKILL.md"), "utf8"), "preserve-without-manifest\n");
  assert.ok(first.updated.some((file) => file.endsWith(path.join("apply", "SKILL.md"))));
  assert.equal(second.updated.length, 0);
});

test("syncCodexSkills fails closed before a nested destination symlink can escape", (t) => {
  const outDir = makeTempDir(t, "codex-skills-symlink-source-");
  const homeDir = makeTempDir(t, "codex-skills-symlink-home-");
  const outsideDir = makeTempDir(t, "codex-skills-symlink-outside-");
  const skillsRoot = path.join(homeDir, ".agents", "skills");
  writeGeneratedCodexTree(outDir);
  fs.mkdirSync(skillsRoot, { recursive: true });

  try {
    fs.symlinkSync(outsideDir, path.join(skillsRoot, "standalone-tool"), "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  assert.throws(
    () => syncCodexSkills(outDir, skillsRoot, { approvedRoot: homeDir }),
    /redirects through a symlinked or canonicalized path/i,
  );
  assert.ok(!fs.existsSync(path.join(outsideDir, "SKILL.md")));
  assert.ok(!fs.existsSync(path.join(skillsRoot, "apply", "SKILL.md")), "preflight must prevent partial skill writes");
});

test("syncCodexSkills fails closed when an ancestor of the missing destination redirects outside", (t) => {
  const outDir = makeTempDir(t, "codex-skills-ancestor-source-");
  const homeDir = makeTempDir(t, "codex-skills-ancestor-home-");
  const outsideDir = makeTempDir(t, "codex-skills-ancestor-outside-");
  writeGeneratedCodexTree(outDir);
  try {
    fs.symlinkSync(outsideDir, path.join(homeDir, ".agents"), "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  assert.throws(
    () => syncCodexSkills(outDir, path.join(homeDir, ".agents", "skills"), { approvedRoot: homeDir }),
    /escapes the approved Codex root via canonical path redirection/i,
  );
  assert.deepEqual(fs.readdirSync(outsideDir), [], "preflight must not write through the redirected ancestor");
});

test("syncCodexSkills fails closed when the generated skills root is missing or redirected", (t) => {
  const outDir = makeTempDir(t, "codex-skills-invalid-source-");
  const skillsRoot = makeTempDir(t, "codex-skills-invalid-dest-");

  assert.throws(
    () => syncCodexSkills(outDir, skillsRoot, { fs }),
    /generated Codex skills root must be a real directory/i,
  );

  const outsideDir = makeTempDir(t, "codex-skills-source-outside-");
  fs.writeFileSync(path.join(outsideDir, "SKILL.md"), "outside\n");
  try {
    fs.symlinkSync(outsideDir, path.join(outDir, "skills"), "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  assert.throws(
    () => syncCodexSkills(outDir, skillsRoot, { fs }),
    /generated Codex skills root must be a real directory/i,
  );
  assert.deepEqual(fs.readdirSync(skillsRoot), []);
});

test("syncCodexSkills rejects non-file entries in the generated skill tree", (t) => {
  const outDir = makeTempDir(t, "codex-skills-special-source-");
  const skillsRoot = makeTempDir(t, "codex-skills-special-dest-");
  const outsideDir = makeTempDir(t, "codex-skills-special-outside-");
  fs.mkdirSync(path.join(outDir, "skills"), { recursive: true });
  try {
    fs.symlinkSync(outsideDir, path.join(outDir, "skills", "redirected"), "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  assert.throws(
    () => syncCodexSkills(outDir, skillsRoot, { fs }),
    /must be a regular file or directory/i,
  );
  assert.deepEqual(fs.readdirSync(skillsRoot), []);
});



test("resolveCodexInvocation runs the npm Windows shim through node without a shell", (t) => {
  const root = makeTempDir(t, "codex-npm-shim-");
  const shim = path.join(root, "codex.cmd");
  const cli = path.join(root, "node_modules", "@openai", "codex", "bin", "codex.js");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  fs.writeFileSync(shim, "@echo off\n");
  fs.writeFileSync(cli, "// fixture\n");

  const invocation = resolveCodexInvocation(shim, ["mcp", "list", "--json"], {
    platform: "win32",
    execPath: "C:\\node\\node.exe",
  });

  assert.deepEqual(invocation, {
    command: "C:\\node\\node.exe",
    args: [cli, "mcp", "list", "--json"],
  });
});

test("ensureCodexMcps skips equivalent pre-existing servers and adds only missing definitions", () => {
  const calls = [];
  const stdout = [];
  const definitions = [
    { name: "context7", command: "npx", args: ["@upstash/context7-mcp@1.0.31"] },
    { name: "markitdown", command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
  ];

  const exitCode = ensureCodexMcps("codex", definitions, {
    stdout: { write: (chunk) => stdout.push(chunk) },
    stderr: { write() {} },
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      if (args.join(" ") === "mcp list --json") {
        return {
          status: 0,
          stdout: JSON.stringify([
            {
              name: "my-existing-doc-converter",
              transport: {
                type: "stdio",
                command: "uvx",
                args: ["markitdown-mcp@0.0.1a4"],
              },
            },
          ]),
          stderr: "",
        };
      }
      return { status: 0, stdout: "", stderr: "" };
    },
  });

  assert.equal(exitCode, 0);
  assert.deepEqual(calls, [
    ["codex", "mcp", "list", "--json"],
    ["codex", "mcp", "add", "context7", "--", "npx", "@upstash/context7-mcp@1.0.31"],
  ]);
  assert.match(stdout.join(""), /se reutiliza el MCP existente 'my-existing-doc-converter'/);
});

test("readCodexMcpDefinitions normalizes legacy slash-qualified names for Codex", (t) => {
  const sourceDir = makeTempDir(t, "codex-legacy-mcp-");
  fs.writeFileSync(
    path.join(sourceDir, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        "io.github.upstash/context7": {
          command: "npx",
          args: ["@upstash/context7-mcp@1.0.31"],
        },
        "microsoft/markitdown": {
          command: "uvx",
          args: ["markitdown-mcp@0.0.1a4"],
        },
      },
    }),
  );

  assert.deepEqual(readCodexMcpDefinitions(sourceDir), [
    { name: "context7", command: "npx", args: ["@upstash/context7-mcp@1.0.31"], env: {} },
    { name: "markitdown", command: "uvx", args: ["markitdown-mcp@0.0.1a4"], env: {} },
  ]);
});

test("readCodexMcpDefinitions rejects malformed MCP definitions without echoing untrusted values", (t) => {
  const sourceDir = makeTempDir(t, "codex-untrusted-mcp-");
  const cases = [
    { "bad-command": { command: 123, args: ["secret-arg"] } },
    { "bad-entry": "string-entry" },
  ];

  for (const mcpServers of cases) {
    fs.writeFileSync(path.join(sourceDir, ".mcp.json"), JSON.stringify({ mcpServers }));
    assert.throws(
      () => readCodexMcpDefinitions(sourceDir),
      (error) => {
        assert.match(error.message, /unsupported Codex MCP definition/i);
        assert.doesNotMatch(error.message, /secret/i);
        return true;
      },
    );
  }
});

test("ensureCodexMcps is idempotent when all required identities already exist", () => {
  const calls = [];
  const definitions = [
    { name: "markitdown", command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
  ];

  const exitCode = ensureCodexMcps("codex", definitions, {
    stdout: { write() {} },
    stderr: { write() {} },
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      return {
        status: 0,
        stdout: JSON.stringify([
          {
            name: "markitdown",
            transport: { type: "stdio", command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
          },
        ]),
        stderr: "",
      };
    },
  });

  assert.equal(exitCode, 0);
  assert.deepEqual(calls, [["codex", "mcp", "list", "--json"]]);
});

test("ensureCodexMcps removes only additions from the current attempt when a later add fails", () => {
  const calls = [];
  const definitions = [
    { name: "context7", command: "npx", args: ["@upstash/context7-mcp@1.0.31"] },
    { name: "markitdown", command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
  ];
  const exitCode = ensureCodexMcps("codex", definitions, {
    stdout: { write() {} },
    stderr: { write() {} },
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      if (args.join(" ") === "mcp list --json") {
        return {
          status: 0,
          stdout: JSON.stringify([{
            name: "user-owned",
            transport: { type: "stdio", command: "user-command", args: [] },
          }]),
          stderr: "",
        };
      }
      if (args.slice(0, 3).join(" ") === "mcp add markitdown") {
        return { status: 9, stdout: "", stderr: "add failed\n" };
      }
      return { status: 0, stdout: "", stderr: "" };
    },
  });

  assert.equal(exitCode, 9);
  assert.deepEqual(calls, [
    ["codex", "mcp", "list", "--json"],
    ["codex", "mcp", "add", "context7", "--", "npx", "@upstash/context7-mcp@1.0.31"],
    ["codex", "mcp", "add", "markitdown", "--", "uvx", "markitdown-mcp@0.0.1a4"],
    ["codex", "mcp", "remove", "context7"],
  ]);
  assert.ok(!calls.some((call) => call.slice(1).join(" ") === "mcp remove user-owned"));
});

test("ensureCodexMcps compensates prior additions when a later CLI invocation throws", () => {
  const calls = [];
  assert.equal(ensureCodexMcps("codex", [
    { name: "context7", command: "npx", args: ["@upstash/context7-mcp@1.0.31"] },
    { name: "markitdown", command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
  ], {
    stdout: { write() {} },
    stderr: { write() {} },
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      if (args.join(" ") === "mcp list --json") return { status: 0, stdout: "[]", stderr: "" };
      if (args.slice(0, 3).join(" ") === "mcp add markitdown") throw new Error("runner failed");
      return { status: 0, stdout: "", stderr: "" };
    },
  }), 1);
  assert.deepEqual(calls.at(-1), ["codex", "mcp", "remove", "context7"]);
});

test("ensureCodexMcps rejects invalid direct definitions before invoking the CLI", () => {
  const stderr = [];
  let calls = 0;
  const exitCode = ensureCodexMcps("codex", [{
    name: "invalid-name",
    command: 123,
    args: "invalid-arg",
  }], {
    stderr: { write: (chunk) => stderr.push(chunk) },
    runCodexCommand() {
      calls += 1;
      return { status: 0, stdout: "[]", stderr: "" };
    },
  });

  assert.equal(exitCode, 1);
  assert.equal(calls, 0);
  assert.match(stderr.join(""), /unsupported Codex MCP definition/i);
});

test("ensureCodexMcps fails closed on unusable list responses", () => {
  const definition = [{ name: "context7", command: "npx", args: ["@upstash/context7-mcp@1.0.31"] }];
  const stderr = [];
  const responses = [
    { status: null, stdout: "[]", stderr: "list failed\n" },
    { status: 0, stdout: "not-json", stderr: "" },
    { status: 0, stdout: "{}", stderr: "" },
  ];

  assert.equal(ensureCodexMcps("codex", [], { runCodexCommand() { throw new Error("must not run"); } }), 0);
  for (const response of responses) {
    assert.equal(ensureCodexMcps("codex", definition, {
      stderr: { write: (chunk) => stderr.push(chunk) },
      stdout: { write() {} },
      runCodexCommand: () => response,
    }), 1);
  }
  assert.match(stderr.join(""), /failed while listing|invalid JSON|unexpected JSON shape/);
});

test("installCodexHooks rejects malformed generated and existing hook maps without overwriting", (t) => {
  const outDir = makeTempDir(t, "codex-hooks-invalid-source-");
  const codexRoot = makeTempDir(t, "codex-hooks-invalid-dest-");
  const runtimeDir = path.join(codexRoot, "ospec-workflow");

  assert.equal(installCodexHooks(outDir, codexRoot, runtimeDir, { fs }), undefined);
  fs.writeFileSync(path.join(outDir, "hooks.json"), "{}\n");
  assert.throws(
    () => installCodexHooks(outDir, codexRoot, runtimeDir, { fs }),
    /generated Codex hooks\.json must contain a hooks object/i,
  );

  fs.writeFileSync(path.join(outDir, "hooks.json"), JSON.stringify({ hooks: { Stop: [] } }));
  fs.writeFileSync(path.join(codexRoot, "hooks.json"), JSON.stringify({ hooks: [] }));
  const before = fs.readFileSync(path.join(codexRoot, "hooks.json"), "utf8");
  assert.throws(
    () => installCodexHooks(outDir, codexRoot, runtimeDir, { fs }),
    /existing Codex hooks\.json must contain a hooks object/i,
  );
  assert.equal(fs.readFileSync(path.join(codexRoot, "hooks.json"), "utf8"), before);
});

test("main falls back to manual Codex commands when the CLI is unavailable", (t) => {
  const sourceDir = makeTempDir(t, "codex-main-source-");
  const homeDir = makeTempDir(t, "codex-home-");
  const stdout = [];
  const stderr = [];

  fs.writeFileSync(
    path.join(sourceDir, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        markitdown: { command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
      },
    }),
  );

  const exitCode = main([], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write: (chunk) => stdout.push(chunk) },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure({ outDir, validate }) {
      assert.equal(validate, true);
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => null,
    // Deterministic probe: uvx present, so the manual fallback stays warning-free.
    spawnSync: () => ({ status: 0 }),
  });

  assert.equal(exitCode, 0);
  assert.equal(stderr.join(""), "");
  assert.ok(fs.existsSync(path.join(homeDir, ".codex", "agents", "apply.toml")));
  assert.ok(fs.existsSync(path.join(homeDir, ".codex", "AGENTS.md")));
  assert.ok(!fs.existsSync(path.join(homeDir, ".codex", "config.toml")));
  assert.match(stdout.join(""), /codex mcp add/i);
});

test("main warns when a shipped MCP server needs uvx and the binary is missing", (t) => {
  const sourceDir = makeTempDir(t, "codex-uvx-warn-source-");
  const homeDir = makeTempDir(t, "codex-uvx-warn-home-");
  const stderr = [];

  fs.writeFileSync(
    path.join(sourceDir, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        markitdown: { command: "uvx", args: ["markitdown-mcp@0.0.1a7"] },
      },
    }),
  );

  const exitCode = main([], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure({ outDir, validate }) {
      assert.equal(validate, true);
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => null,
    spawnSync: () => ({ error: new Error("ENOENT") }),
  });

  assert.equal(exitCode, 0);
  assert.match(stderr.join(""), /uvx/);
  assert.match(stderr.join(""), /docs\.astral\.sh\/uv/);
});

test("main stays silent about uvx when the binary answers", (t) => {
  const sourceDir = makeTempDir(t, "codex-uvx-silent-source-");
  const homeDir = makeTempDir(t, "codex-uvx-silent-home-");
  const stderr = [];
  const probes = [];
  const configuredMcps = [];

  fs.writeFileSync(
    path.join(sourceDir, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        markitdown: { command: "uvx", args: ["markitdown-mcp@0.0.1a7"] },
      },
    }),
  );

  const exitCode = main([], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure({ outDir, validate }) {
      assert.equal(validate, true);
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => "codex",
    runCodexCommand(bin, args) {
      if (args.join(" ") === "mcp list --json") {
        return { status: 0, stdout: JSON.stringify(configuredMcps), stderr: "" };
      }
      if (args.slice(0, 3).join(" ") === "mcp add markitdown") {
        configuredMcps.push({
          name: "markitdown",
          transport: { type: "stdio", command: args[4], args: args.slice(5) },
        });
      }
      return { status: 0, stdout: "", stderr: "" };
    },
    spawnSync(command, args) {
      probes.push([command, ...args]);
      return { status: 0 };
    },
  });

  assert.equal(exitCode, 0);
  assert.deepEqual(probes, [["uvx", "--version"]]);
  assert.doesNotMatch(stderr.join(""), /uvx/);
});

test("main installs repo-local agents without changing an existing config or copying the plugin bundle", (t) => {
  const sourceDir = makeTempDir(t, "codex-repo-source-");
  const destRepo = makeTempDir(t, "codex-repo-dest-");
  const stdout = [];
  fs.writeFileSync(path.join(destRepo, "README.md"), "keep\n");
  fs.mkdirSync(path.join(destRepo, ".codex"), { recursive: true });
  fs.writeFileSync(path.join(destRepo, ".codex", "config.toml"), "model = \"user-choice\"\n");

  const exitCode = main([destRepo, "--no-validate"], {
    cwd: sourceDir,
    stdout: { write: (chunk) => stdout.push(chunk) },
    stderr: { write() {} },
    runConfigure({ outDir, validate }) {
      assert.equal(validate, false);
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => "codex",
    runCodexCommand() {
      throw new Error("repo install must not register marketplace commands");
    },
  });

  assert.equal(exitCode, 0);
  assert.ok(fs.existsSync(path.join(destRepo, ".codex", "agents", "apply.toml")));
  assert.ok(fs.existsSync(path.join(destRepo, "AGENTS.md")));
  assert.equal(fs.readFileSync(path.join(destRepo, ".codex", "config.toml"), "utf8"), "model = \"user-choice\"\n");
  assert.ok(!fs.existsSync(path.join(destRepo, ".codex-plugin", "plugin.json")));
  assert.equal(fs.readFileSync(path.join(destRepo, "README.md"), "utf8"), "keep\n");
  assert.match(stdout.join(""), /Listo · Codex/);
});

test("main dry-run previews actions without writing files or invoking codex", (t) => {
  const sourceDir = makeTempDir(t, "codex-dry-source-");
  const homeDir = makeTempDir(t, "codex-dry-home-");
  let codexInvocations = 0;

  const exitCode = main(["--dry-run"], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write() {} },
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => "codex",
    runCodexCommand() {
      codexInvocations += 1;
      return { status: 0 };
    },
  });

  assert.equal(exitCode, 0);
  assert.equal(codexInvocations, 0);
  assert.ok(!fs.existsSync(path.join(homeDir, ".codex", "agents", "apply.toml")));
});

test("main dry-run with --repair-config previews the global repair without writing or validating", (t) => {
  const sourceDir = makeTempDir(t, "codex-repair-dry-source-");
  const homeDir = makeTempDir(t, "codex-repair-dry-home-");
  const configPath = path.join(homeDir, ".codex", "config.toml");
  const stdout = [];
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, 'service_tier = "default"\n');
  const before = snapshotTree(homeDir);
  let codexInvocations = 0;
  let builds = 0;

  const exitCode = main(["--dry-run", "--repair-config"], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write: chunk => stdout.push(chunk) },
    stderr: { write() {} },
    runConfigure() { builds += 1; throw new Error("preview must not build or publish dist"); },
    findCodexBin: () => "codex",
    runCodexCommand() { codexInvocations += 1; return { status: 0, stdout: "[]", stderr: "" }; },
  });

  assert.equal(exitCode, 0);
  assert.equal(builds, 0);
  assert.equal(codexInvocations, 0);
  assert.deepEqual(snapshotTree(homeDir), before);
  assert.equal(fs.readFileSync(configPath, "utf8"), 'service_tier = "default"\n');
  assert.match(stdout.join(""), /se quitaría la asignación exacta service_tier/);
});

test("main global --repair-config repairs before installation and retains user-owned auth", (t) => {
  const sourceDir = makeTempDir(t, "codex-repair-main-source-");
  const homeDir = makeTempDir(t, "codex-repair-main-home-");
  const codexRoot = path.join(homeDir, ".codex");
  const configPath = path.join(codexRoot, "config.toml");
  const authPath = path.join(codexRoot, "auth.json");
  fs.mkdirSync(codexRoot, { recursive: true });
  fs.writeFileSync(configPath, 'service_tier = "default"\nmodel = "gpt-5"\n');
  fs.writeFileSync(authPath, '{"token":"user-owned"}\n');
  const calls = [];
  const stdout = [];

  const exitCode = main(["--repair-config"], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write: chunk => stdout.push(chunk) },
    stderr: { write() {} },
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => "codex",
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      return { status: 0, stdout: "[]", stderr: "" };
    },
  });

  assert.equal(exitCode, 0);
  assert.equal(fs.readFileSync(configPath, "utf8"), 'model = "gpt-5"\n');
  assert.equal(fs.readFileSync(authPath, "utf8"), '{"token":"user-owned"}\n');
  assert.ok(fs.readdirSync(codexRoot).some(name => name.startsWith("config.toml.ospec-backup")));
  assert.deepEqual(calls, [["codex", "mcp", "list", "--json"]]);
  assert.match(stdout.join(""), /copia de seguridad conservada/);
});

test("main rejects --repair-config for repo-local installation before any global or repo mutation", (t) => {
  const sourceDir = makeTempDir(t, "codex-repair-repo-source-");
  const destRepo = makeTempDir(t, "codex-repair-repo-dest-");
  const homeDir = makeTempDir(t, "codex-repair-repo-home-");
  const globalConfig = path.join(homeDir, ".codex", "config.toml");
  fs.mkdirSync(path.dirname(globalConfig), { recursive: true });
  fs.writeFileSync(globalConfig, 'service_tier = "default"\n');
  let builds = 0;
  const stderr = [];

  const exitCode = main([destRepo, "--repair-config"], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write: chunk => stderr.push(chunk) },
    runConfigure() { builds += 1; throw new Error("must not build"); },
  });

  assert.equal(exitCode, 2);
  assert.equal(builds, 0);
  assert.equal(fs.readFileSync(globalConfig, "utf8"), 'service_tier = "default"\n');
  assert.ok(!fs.existsSync(path.join(destRepo, ".codex")));
  assert.match(stderr.join(""), /solo vale para la instalación global/);
});

test("main advises explicit --repair-config when Codex rejects legacy service_tier without mutating config, auth, or MCPs", (t) => {
  const sourceDir = makeTempDir(t, "codex-repair-advice-source-");
  const homeDir = makeTempDir(t, "codex-repair-advice-home-");
  const codexRoot = path.join(homeDir, ".codex");
  const configPath = path.join(codexRoot, "config.toml");
  const authPath = path.join(codexRoot, "auth.json");
  fs.mkdirSync(codexRoot, { recursive: true });
  fs.writeFileSync(configPath, 'service_tier = "default"\n');
  fs.writeFileSync(authPath, '{"token":"user-owned"}\n');
  fs.writeFileSync(path.join(sourceDir, ".mcp.json"), JSON.stringify({
    mcpServers: { context7: { command: "npx", args: ["context7"] } },
  }));
  const stderr = [];
  const calls = [];

  const exitCode = main([], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write: chunk => stderr.push(chunk) },
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => "codex",
    runCodexCommand(bin, args) {
      calls.push([bin, ...args]);
      return {
        status: 1,
        stdout: "",
        stderr: 'unknown variant `default`, expected `fast` or `flex` in `service_tier`\n',
      };
    },
  });

  assert.equal(exitCode, 1);
  assert.deepEqual(calls, [["codex", "mcp", "list", "--json"]]);
  assert.equal(fs.readFileSync(configPath, "utf8"), 'service_tier = "default"\n');
  assert.equal(fs.readFileSync(authPath, "utf8"), '{"token":"user-owned"}\n');
  assert.match(stderr.join(""), /npm run setup:codex:repair/i);
  assert.doesNotMatch(stderr.join(""), /npm run setup:codex -- --repair-config/i);
});

test("main rejects incomplete --source usage before build side effects", () => {
  const stderr = [];
  let runConfigureCalls = 0;

  const exitCode = main(["--source"], {
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure() {
      runConfigureCalls += 1;
      throw new Error("should not build");
    },
  });

  assert.equal(exitCode, 2);
  assert.equal(runConfigureCalls, 0);
  assert.match(stderr.join(""), /uso: install-codex/);
});

test("main rejects invalid repo destinations before build side effects", (t) => {
  const sourceDir = makeTempDir(t, "codex-invalid-dest-source-");
  const missingRepo = path.join(sourceDir, "..", "missing-repo");
  const stderr = [];
  let runConfigureCalls = 0;

  const exitCode = main([missingRepo], {
    cwd: sourceDir,
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure() {
      runConfigureCalls += 1;
      throw new Error("should not build");
    },
  });

  assert.equal(exitCode, 2);
  assert.equal(runConfigureCalls, 0);
  assert.match(stderr.join(""), /el destino no es un directorio existente/);
});



test("main rejects redirected global .codex roots before writing managed files", (t) => {
  const sourceDir = makeTempDir(t, "codex-global-link-source-");
  const homeDir = makeTempDir(t, "codex-global-link-home-");
  const redirectDir = makeTempDir(t, "codex-global-link-redirect-");
  const codexRoot = path.join(homeDir, ".codex");
  const stderr = [];

  try {
    fs.symlinkSync(redirectDir, codexRoot, "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  const exitCode = main([], {
    cwd: sourceDir,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    findCodexBin: () => null,
  });

  assert.equal(exitCode, 1);
  assert.match(stderr.join(""), /symlink|canonical|redirect/i);
  assert.deepEqual(fs.readdirSync(redirectDir), []);
});

test("main rejects redirected repo-local .codex roots before writing managed files", (t) => {
  const sourceDir = makeTempDir(t, "codex-repo-link-source-");
  const destRepo = makeTempDir(t, "codex-repo-link-dest-");
  const redirectDir = makeTempDir(t, "codex-repo-link-redirect-");
  const stderr = [];
  const codexRoot = path.join(destRepo, ".codex");

  try {
    fs.symlinkSync(redirectDir, codexRoot, "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  const exitCode = main([destRepo], {
    cwd: sourceDir,
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
  });

  assert.equal(exitCode, 1);
  assert.match(stderr.join(""), /symlink|canonical|redirect/i);
  assert.deepEqual(fs.readdirSync(redirectDir), []);
});

test("package.json exposes Codex build and install scripts", () => {
  const pkg = JSON.parse(readRepoFile("package.json"));

  assert.equal(pkg.scripts["build:codex"], "node scripts/configure/cli.js --target codex --out dist/codex");
  assert.equal(pkg.scripts["setup:codex"], "node scripts/configure/install-codex.js");
  assert.equal(pkg.scripts["setup:codex:repair"], "node scripts/configure/install-codex.js --repair-config");
  assert.equal(pkg.scripts["install:codex"], "node scripts/configure/install-codex.js");
});

test("README documents the native global Codex installation", () => {
  const readme = readRepoFile("README.md");

  assert.match(readme, /`codex` \|/);
  assert.match(readme, /npm run setup:codex/);
  assert.match(readme, /npm run install:codex --/);
  assert.match(readme, /hooks\.json/);
  assert.match(readme, /ospec-workflow/);
  assert.doesNotMatch(readme, /codex plugin marketplace add/i);
  assert.doesNotMatch(readme, /fusiona `.codex\/config\.toml`/);
  assert.match(readme, /claves no compatibles|incompatible keys/i);
  assert.match(readme, /--repair-config/i);
  assert.match(readme, /npm run setup:codex:repair/i);
  assert.doesNotMatch(readme, /npm run setup:codex -- --repair-config/i);
  assert.match(readme, /backup/i);
  assert.match(readme, /opt-in|explícit/i);
});

test("plugin-installation guide documents native global Codex hooks and runtime", () => {
  const doc = readRepoFile("docs", "plugin-installation.md");

  assert.match(doc, /Instalación global nativa|Native global installation/i);
  assert.match(doc, /hooks\.json/);
  assert.match(doc, /ospec-workflow/);
  assert.doesNotMatch(doc, /fusiona.*\.codex\/config\.toml/i);
  assert.match(doc, /claves no compatibles|unsupported keys/i);
  assert.match(doc, /--repair-config/i);
  assert.match(doc, /npm run setup:codex:repair/i);
  assert.doesNotMatch(doc, /npm run setup:codex -- --repair-config/i);
  assert.match(doc, /backup/i);
  assert.match(doc, /rollback|rolls back|restaur/i);
});

test("Codex maintenance guide documents scoped opt-in config repair", () => {
  const doc = readRepoFile("docs", "codex", "README.md");

  assert.match(doc, /--repair-config/i);
  assert.match(doc, /npm run setup:codex:repair/i);
  assert.doesNotMatch(doc, /npm run setup:codex -- --repair-config/i);
  assert.match(doc, /service_tier = ["`]*default/i);
  assert.match(doc, /backup/i);
  assert.match(doc, /no.*auth\.json|auth\.json.*no/i);
  assert.match(doc, /local.*no.*config|config.*local.*no/i);
});

test("install baseline specifies the native global Codex contract", () => {
  const spec = readRepoFile("openspec", "specs", "install", "spec.md");

  assert.match(spec, /hooks\.json/);
  assert.match(spec, /without a plugin or marketplace/i);
  assert.match(spec, /MUST NOT modify the destination project's `\.codex\/config\.toml`/i);
  assert.match(spec, /codex mcp add/i);
  assert.match(spec, /command plus ordered arguments/i);
  assert.match(spec, /runtime placeholder/i);
});

test("assertManagedPathSafe: accepts valid paths inside the root", (t) => {
  const root = makeTempDir(t, "codex-safe-root-");
  const managed = path.join(root, "agents", "apply.toml");
  fs.mkdirSync(path.dirname(managed), { recursive: true });
  fs.writeFileSync(managed, "");

  assert.doesNotThrow(() => assertManagedPathSafe(root, managed));
});

test("assertManagedPathSafe: accepts a legitimate destination when an existing ancestor canonicalizes through an OS alias", () => {
  const lexicalParent = path.resolve("virtual-volume", "tmp");
  const canonicalParent = path.resolve("canonical-volume", "tmp");
  const root = path.join(lexicalParent, "codex-root");
  const managedParent = path.join(root, "skills", "apply");
  const managed = path.join(managedParent, "SKILL.md");
  const missing = () => {
    const error = new Error("missing fixture path");
    error.code = "ENOENT";
    throw error;
  };
  const fsWithAncestorAlias = {
    lstatSync: missing,
    realpathSync(target) {
      if (target === root) return missing();
      if (target === lexicalParent) return canonicalParent;
      if (target === managedParent) {
        return path.join(canonicalParent, "codex-root", "skills", "apply");
      }
      throw new Error(`unexpected fixture path: ${target}`);
    },
  };

  assert.doesNotThrow(() =>
    assertManagedPathSafe(root, managed, "Codex skill destination", fsWithAncestorAlias),
  );
});

test("assertManagedPathSafe: rejects when managedPath itself is a symlink", (t) => {
  const root = makeTempDir(t, "codex-symlink-root-");
  const managed = path.join(root, "config.toml");
  const linkDest = path.join(root, "target.toml");
  fs.writeFileSync(linkDest, "");

  try {
    fs.symlinkSync(linkDest, managed, "file");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  assert.throws(
    () => assertManagedPathSafe(root, managed),
    /redirects through a symlinked or canonicalized path/i
  );
});

test("assertManagedPathSafe: rejects when rootPath is a symlink", (t) => {
  const realRoot = makeTempDir(t, "codex-real-root-");
  const linkRoot = path.join(os.tmpdir(), `codex-link-root-${Date.now()}`);
  const managed = path.join(linkRoot, "config.toml");

  try {
    fs.symlinkSync(realRoot, linkRoot, "junction");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  t.after(() => {
    try {
      fs.unlinkSync(linkRoot);
    } catch {}
  });

  assert.throws(
    () => assertManagedPathSafe(linkRoot, managed),
    /redirects through a symlinked or canonicalized root/i
  );
});

test("assertManagedPathSafe: rejects when path escapes the root via traversal", (t) => {
  const root = makeTempDir(t, "codex-traversal-root-");
  const managedOutside = path.join(root, "..", "escaped.toml");

  assert.throws(
    () => assertManagedPathSafe(root, managedOutside),
    /escapes the approved Codex root/i
  );
});

test("main repo install is idempotent: re-running twice converges without duplicating TOML entries or touching config.toml", (t) => {
  const sourceDir = makeTempDir(t, "codex-idempotent-source-");
  const destRepo = makeTempDir(t, "codex-idempotent-dest-");
  fs.mkdirSync(path.join(destRepo, ".codex"), { recursive: true });
  fs.writeFileSync(path.join(destRepo, ".codex", "config.toml"), "model = \"user-choice\"\n");

  const runOnce = () =>
    main([destRepo, "--no-validate"], {
      cwd: sourceDir,
      stdout: { write() {} },
      stderr: { write() {} },
      runConfigure({ outDir, validate }) {
        assert.equal(validate, false);
        writeGeneratedCodexTree(outDir);
        return { exitCode: 0, validation: null };
      },
      findCodexBin: () => "codex",
      runCodexCommand() {
        throw new Error("repo install must not register marketplace commands");
      },
    });

  const firstExit = runOnce();
  const agentsDir = path.join(destRepo, ".codex", "agents");
  const firstListing = fs.readdirSync(agentsDir).sort();
  const firstContent = fs.readFileSync(path.join(agentsDir, "apply.toml"), "utf8");

  const secondExit = runOnce();
  const secondListing = fs.readdirSync(agentsDir).sort();
  const secondContent = fs.readFileSync(path.join(agentsDir, "apply.toml"), "utf8");

  assert.equal(firstExit, 0);
  assert.equal(secondExit, 0);
  assert.deepEqual(secondListing, firstListing);
  assert.equal(secondContent, firstContent);
  assert.equal(
    fs.readFileSync(path.join(destRepo, ".codex", "config.toml"), "utf8"),
    "model = \"user-choice\"\n",
  );
  assert.ok(!fs.existsSync(path.join(destRepo, ".codex-plugin", "plugin.json")));
});

test("main global install is idempotent across the plugin channel and the agent channel independently", (t) => {
  const sourceDir = makeTempDir(t, "codex-idempotent-global-source-");
  const homeDir = makeTempDir(t, "codex-idempotent-global-home-");
  const codexCalls = [];
  const configuredMcps = [];
  fs.mkdirSync(path.join(homeDir, ".codex"), { recursive: true });
  fs.writeFileSync(path.join(homeDir, ".codex", "config.toml"), "model = \"user-choice\"\n");
  fs.writeFileSync(path.join(homeDir, ".codex", "auth.json"), "{\"token\":\"user-owned\"}\n");
  fs.mkdirSync(path.join(homeDir, ".agents", "skills", "user-extra"), { recursive: true });
  fs.writeFileSync(path.join(homeDir, ".agents", "skills", "user-extra", "SKILL.md"), "keep\n");
  fs.writeFileSync(
    path.join(sourceDir, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        markitdown: { command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
      },
    }),
  );

  const runOnce = () =>
    main([], {
      cwd: sourceDir,
      homedir: () => homeDir,
      stdout: { write() {} },
      stderr: { write() {} },
      runConfigure({ outDir, validate }) {
        assert.equal(validate, true);
        writeGeneratedCodexTree(outDir);
        return { exitCode: 0, validation: null };
      },
      findCodexBin: () => "codex",
      spawnSync: () => ({ status: 0 }),
      runCodexCommand(bin, args) {
        codexCalls.push([bin, ...args]);
        if (args.join(" ") === "mcp list --json") {
          return { status: 0, stdout: JSON.stringify(configuredMcps), stderr: "" };
        }
        if (args.slice(0, 3).join(" ") === "mcp add markitdown") {
          configuredMcps.push({
            name: "markitdown",
            transport: { type: "stdio", command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
          });
        }
        return { status: 0, stdout: "", stderr: "" };
      },
    });

  const firstExit = runOnce();
  const agentsDir = path.join(homeDir, ".codex", "agents");
  const firstAgents = fs.readdirSync(agentsDir).sort();
  const firstAgentMd = fs.readFileSync(path.join(homeDir, ".codex", "AGENTS.md"), "utf8");

  const secondExit = runOnce();
  const secondAgents = fs.readdirSync(agentsDir).sort();
  const secondAgentMd = fs.readFileSync(path.join(homeDir, ".codex", "AGENTS.md"), "utf8");

  assert.equal(firstExit, 0);
  assert.equal(secondExit, 0);
  assert.deepEqual(secondAgents, firstAgents);
  assert.equal(secondAgentMd, firstAgentMd);
  assert.equal(fs.readFileSync(path.join(homeDir, ".codex", "config.toml"), "utf8"), "model = \"user-choice\"\n");
  assert.equal(fs.readFileSync(path.join(homeDir, ".codex", "auth.json"), "utf8"), "{\"token\":\"user-owned\"}\n");
  assert.equal(fs.readFileSync(path.join(homeDir, ".agents", "skills", "user-extra", "SKILL.md"), "utf8"), "keep\n");
  assert.ok(fs.existsSync(path.join(homeDir, ".agents", "skills", "standalone-tool", "references", "nested.txt")));
  assert.equal(codexCalls.filter((call) => call.slice(1, 4).join(" ") === "mcp add markitdown").length, 1);
  assert.equal(codexCalls.filter((call) => call.slice(1).join(" ") === "mcp list --json").length, 2);
});

test("main rolls back managed filesystem bytes and modes after failures at every install stage", (t) => {
  const failures = [
    ["copyFileSync", /[\\/]\.codex[\\/]agents[\\/]apply\.toml$/],
    ["copyFileSync", /[\\/]\.codex[\\/]ospec-workflow[\\/]scripts[\\/]hooks[\\/]session-start\.js$/],
    ["copyFileSync", /[\\/]\.agents[\\/]skills[\\/]standalone-tool[\\/]SKILL\.md$/],
    ["writeFileSync", /[\\/]\.codex[\\/]hooks\.json$/],
    ["rmSync", /[\\/]\.codex[\\/]ospec-workflow[\\/]skills$/],
  ];

  for (const [method, pattern] of failures) {
    const sourceDir = makeTempDir(t, `codex-rollback-source-${method}-`);
    const homeDir = makeTempDir(t, `codex-rollback-home-${method}-`);
    fs.mkdirSync(path.join(homeDir, ".codex", "agents"), { recursive: true });
    fs.mkdirSync(path.join(homeDir, ".codex", "ospec-workflow", "scripts", "hooks"), { recursive: true });
    fs.mkdirSync(path.join(homeDir, ".codex", "ospec-workflow", "skills", "legacy"), { recursive: true });
    fs.mkdirSync(path.join(homeDir, ".agents", "skills", "apply"), { recursive: true });
    fs.mkdirSync(path.join(homeDir, ".agents", "skills", "user-extra"), { recursive: true });
    fs.writeFileSync(path.join(homeDir, ".codex", "AGENTS.md"), "old-agent\n");
    fs.writeFileSync(path.join(homeDir, ".codex", "agents", "apply.toml"), "old-apply\n");
    fs.chmodSync(path.join(homeDir, ".codex", "agents", "apply.toml"), 0o600);
    fs.writeFileSync(path.join(homeDir, ".codex", "ospec-workflow", "scripts", "hooks", "session-start.js"), "old-runtime\n");
    fs.writeFileSync(path.join(homeDir, ".codex", "ospec-workflow", "skills", "legacy", "SKILL.md"), "old-legacy\n");
    fs.writeFileSync(path.join(homeDir, ".agents", "skills", "apply", "SKILL.md"), "old-skill\n");
    fs.writeFileSync(path.join(homeDir, ".agents", "skills", "user-extra", "SKILL.md"), "keep-extra\n");
    fs.writeFileSync(path.join(homeDir, ".codex", "hooks.json"), JSON.stringify({ hooks: { Stop: [{ matcher: ".*", hooks: [{ command: "user-hook" }] }] } }));
    fs.writeFileSync(path.join(homeDir, ".codex", "config.toml"), "model = \"user-choice\"\n");
    fs.writeFileSync(path.join(homeDir, ".codex", "auth.json"), "{\"token\":\"user-owned\"}\n");
    const before = snapshotTree(homeDir);

    const runInstall = (fsImpl) => main([], {
      cwd: sourceDir,
      homedir: () => homeDir,
      fs: fsImpl,
      stdout: { write() {} },
      stderr: { write() {} },
      findCodexBin: () => null,
      runConfigure({ outDir }) {
        writeGeneratedCodexTree(outDir);
        return { exitCode: 0, validation: null };
      },
    });

    assert.equal(runInstall(failOnceFs(method, pattern)), 1, `${method} ${pattern} must fail the install`);
    assert.deepEqual(snapshotTree(homeDir), before, `${method} ${pattern} must restore the exact prior tree`);
    assert.equal(runInstall(fs), 0, `${method} ${pattern} must allow a clean second run`);
    assert.equal(fs.readFileSync(path.join(homeDir, ".agents", "skills", "user-extra", "SKILL.md"), "utf8"), "keep-extra\n");
    assert.equal(fs.readFileSync(path.join(homeDir, ".codex", "config.toml"), "utf8"), "model = \"user-choice\"\n");
    assert.equal(fs.readFileSync(path.join(homeDir, ".codex", "auth.json"), "utf8"), "{\"token\":\"user-owned\"}\n");
  }
});

test("main compensates allowlisted MCP additions when later install stages fail", (t) => {
  const failures = [
    ["lstatSync", /[\\/]\.codex[\\/]ospec-workflow$/],
    ["copyFileSync", /[\\/]\.codex[\\/]agents[\\/]apply\.toml$/],
    ["copyFileSync", /[\\/]\.codex[\\/]ospec-workflow[\\/]scripts[\\/]hooks[\\/]session-start\.js$/],
    ["copyFileSync", /[\\/]\.agents[\\/]skills[\\/]standalone-tool[\\/]SKILL\.md$/],
    ["writeFileSync", /[\\/]\.codex[\\/]hooks\.json$/],
  ];

  for (const [method, pattern] of failures) {
    const sourceDir = makeTempDir(t, `codex-mcp-file-rollback-source-${method}-`);
    const homeDir = makeTempDir(t, `codex-mcp-file-rollback-home-${method}-`);
    fs.writeFileSync(path.join(sourceDir, ".mcp.json"), JSON.stringify({
      mcpServers: {
        context7: { command: "npx", args: ["@upstash/context7-mcp@1.0.31"] },
        markitdown: { command: "uvx", args: ["markitdown-mcp@0.0.1a4"] },
      },
    }));
    const calls = [];
    const configured = [{
      name: "user-owned",
      transport: { type: "stdio", command: "user-command", args: [] },
    }];
    const stderr = [];

    const exitCode = main([], {
      cwd: sourceDir,
      homedir: () => homeDir,
      fs: failOnceFs(method, pattern),
      stdout: { write() {} },
      stderr: { write: (chunk) => stderr.push(chunk) },
      findCodexBin: () => "codex",
      spawnSync: () => ({ status: 0 }),
      runConfigure({ outDir }) {
        writeGeneratedCodexTree(outDir);
        return { exitCode: 0, validation: null };
      },
      runCodexCommand(bin, args) {
        calls.push([bin, ...args]);
        if (args.join(" ") === "mcp list --json") {
          return { status: 0, stdout: JSON.stringify(configured), stderr: "" };
        }
        if (args[1] === "add") {
          configured.push({
            name: args[2],
            transport: { type: "stdio", command: args[4], args: args.slice(5) },
          });
        } else if (args[1] === "remove") {
          const index = configured.findIndex((server) => server.name === args[2]);
          if (index >= 0) configured.splice(index, 1);
        }
        return { status: 0, stdout: "", stderr: "" };
      },
    });

    assert.equal(exitCode, 1, `${method} ${pattern} must preserve the original install failure`);
    assert.deepEqual(calls.filter((call) => call[2] === "remove"), [
      ["codex", "mcp", "remove", "markitdown"],
      ["codex", "mcp", "remove", "context7"],
    ]);
    assert.deepEqual(configured.map((server) => server.name), ["user-owned"]);
    assert.ok(!calls.some((call) => call.slice(1).join(" ") === "mcp remove user-owned"));
    assert.doesNotMatch(stderr.join(""), /user-command/);
  }
});

test("main reports MCP compensation failure generically without replacing the install failure", (t) => {
  const sourceDir = makeTempDir(t, "codex-mcp-remove-failure-source-");
  const homeDir = makeTempDir(t, "codex-mcp-remove-failure-home-");
  fs.writeFileSync(path.join(sourceDir, ".mcp.json"), JSON.stringify({
    mcpServers: { context7: { command: "npx", args: ["@upstash/context7-mcp@1.0.31"] } },
  }));
  const stderr = [];
  let removeCalls = 0;
  const exitCode = main([], {
    cwd: sourceDir,
    homedir: () => homeDir,
    fs: failOnceFs("copyFileSync", /[\\/]\.codex[\\/]agents[\\/]apply\.toml$/),
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    findCodexBin: () => "codex",
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
    runCodexCommand(bin, args) {
      if (args.join(" ") === "mcp list --json") return { status: 0, stdout: "[]", stderr: "" };
      if (args[1] === "remove") {
        removeCalls += 1;
        return { status: 7, stdout: "", stderr: "secret-remove-detail" };
      }
      return { status: 0, stdout: "", stderr: "" };
    },
  });

  assert.equal(exitCode, 1);
  assert.equal(removeCalls, 1);
  assert.match(stderr.join(""), /failed to roll back a newly added Codex MCP server/i);
  assert.doesNotMatch(stderr.join(""), /secret-remove-detail/);
});

test("copyCodexAgents: validates each target file individual paths with assertManagedPathSafe", (t) => {
  const outDir = makeTempDir(t, "codex-agent-out-");
  const destDir = makeTempDir(t, "codex-agent-dest-");

  fs.mkdirSync(path.join(outDir, ".codex", "agents"), { recursive: true });
  fs.writeFileSync(path.join(outDir, ".codex", "agents", "sdd-apply.toml"), "name = 'test'");

  // Create a symlinked destination file
  const linkDest = path.join(destDir, "sdd-apply.toml");
  const realTarget = path.join(destDir, "real-target.toml");
  fs.writeFileSync(realTarget, "");

  try {
    fs.symlinkSync(realTarget, linkDest, "file");
  } catch {
    t.skip("symlink creation unavailable");
    return;
  }

  assert.throws(
    () => copyCodexAgents(outDir, destDir, { fs }),
    /redirects through a symlinked or canonicalized path/i
  );
});

test("main persists .ospec-workflow-install.json and prunes stale agents/scripts", (t) => {
  const sandbox = makeTempDir(t, "codex-manifest-");
  const home = path.join(sandbox, "home");
  const codexRoot = path.join(home, ".codex");
  const source = path.join(sandbox, "source");
  const outDir = path.join(source, "dist", "codex");

  fs.mkdirSync(codexRoot, { recursive: true });
  fs.mkdirSync(path.join(codexRoot, "agents"), { recursive: true });
  fs.mkdirSync(path.join(codexRoot, "ospec-workflow", "scripts"), { recursive: true });
  fs.mkdirSync(path.join(outDir, ".codex", "agents"), { recursive: true });
  fs.mkdirSync(path.join(outDir, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(outDir, "skills"), { recursive: true });

  // Simulate previous installation with old-agent.toml and old-script.js
  fs.writeFileSync(path.join(codexRoot, "agents", "old-agent.toml"), "name = 'old'");
  fs.writeFileSync(path.join(codexRoot, "agents", "user-custom.toml"), "name = 'user-custom'");
  fs.writeFileSync(path.join(codexRoot, "ospec-workflow", "scripts", "old-script.js"), "// old");

  const prevManifest = {
    version: "2.43.0",
    target: "codex",
    installedAt: "2026-08-01T00:00:00.000Z",
    files: [
      "AGENTS.md",
      "hooks.json",
      "agents/old-agent.toml",
      "ospec-workflow/scripts/old-script.js",
    ],
  };
  fs.writeFileSync(path.join(codexRoot, ".ospec-workflow-install.json"), JSON.stringify(prevManifest, null, 2));

  // Current build contains sdd-apply.toml and new-script.js
  fs.writeFileSync(path.join(outDir, "AGENTS.md"), "# Codex Agents\n");
  fs.writeFileSync(path.join(outDir, ".codex", "agents", "sdd-apply.toml"), "name = 'sdd-apply'");
  fs.writeFileSync(path.join(outDir, "scripts", "new-script.js"), "// new");
  fs.writeFileSync(
    path.join(outDir, "hooks.json"),
    JSON.stringify({ hooks: { SessionStart: [{ command: "node test.js" }] } })
  );

  const stdout = [];
  const stderr = [];
  const exitCode = main(["--source", source, "--no-validate"], {
    fs,
    homedir: () => home,
    outDir,
    runConfigure: () => ({ exitCode: 0 }),
    findCodexBin: () => null,
    stdout: { write: (msg) => stdout.push(msg) },
    stderr: { write: (msg) => stderr.push(msg) },
  });

  assert.equal(exitCode, 0);

  // Assert stale files were pruned
  assert.equal(fs.existsSync(path.join(codexRoot, "agents", "old-agent.toml")), false);
  assert.equal(fs.existsSync(path.join(codexRoot, "ospec-workflow", "scripts", "old-script.js")), false);

  // Assert user-created file was preserved
  assert.equal(fs.existsSync(path.join(codexRoot, "agents", "user-custom.toml")), true);

  // Assert new files were installed
  assert.equal(fs.existsSync(path.join(codexRoot, "agents", "sdd-apply.toml")), true);
  assert.equal(fs.existsSync(path.join(codexRoot, "ospec-workflow", "scripts", "new-script.js")), true);

  // Assert manifest was written
  const manifest = JSON.parse(fs.readFileSync(path.join(codexRoot, ".ospec-workflow-install.json"), "utf8"));
  assert.equal(manifest.target, "codex");
  assert.ok(manifest.files.includes("agents/sdd-apply.toml"));
  assert.ok(manifest.files.includes("ospec-workflow/scripts/new-script.js"));
  assert.ok(!manifest.files.includes("agents/old-agent.toml"));
});

test("setup:codex maintains skills ownership manifest and prunes stale skills", (t) => {
  const home = makeTempDir(t, "codex-skills-ownership-home-");
  const codexRoot = path.join(home, ".codex");
  const skillsRoot = path.join(home, ".agents", "skills");
  const source = makeTempDir(t, "codex-skills-source-");
  const outDir = makeTempDir(t, "codex-skills-out-");

  fs.mkdirSync(codexRoot, { recursive: true });
  fs.mkdirSync(skillsRoot, { recursive: true });

  // Setup previous skills state
  const oldSkillDir = path.join(skillsRoot, "old-skill");
  const userCustomSkillDir = path.join(skillsRoot, "user-custom-skill");
  fs.mkdirSync(oldSkillDir, { recursive: true });
  fs.mkdirSync(userCustomSkillDir, { recursive: true });
  fs.writeFileSync(path.join(oldSkillDir, "SKILL.md"), "# Old Skill");
  fs.writeFileSync(path.join(userCustomSkillDir, "SKILL.md"), "# User Custom Skill");

  // Previous skills manifest
  fs.writeFileSync(
    path.join(skillsRoot, ".ospec-workflow-install.json"),
    JSON.stringify({
      version: "2.44.0",
      target: "codex-skills",
      installedAt: "2026-08-14T00:00:00.000Z",
      files: ["old-skill/SKILL.md"],
    }),
  );

  // New source output
  fs.writeFileSync(path.join(outDir, "AGENTS.md"), "# Codex Agents\n");
  fs.mkdirSync(path.join(outDir, ".codex", "agents"), { recursive: true });
  fs.writeFileSync(path.join(outDir, ".codex", "agents", "sdd-apply.toml"), "name = 'sdd-apply'");
  fs.mkdirSync(path.join(outDir, "skills", "sdd-apply"), { recursive: true });
  fs.writeFileSync(path.join(outDir, "skills", "sdd-apply", "SKILL.md"), "# SDD Apply Skill");
  fs.mkdirSync(path.join(outDir, "scripts"), { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "hooks.json"),
    JSON.stringify({ hooks: {} }),
  );

  const stdout = [];
  const stderr = [];
  const exitCode = main(["--source", source, "--no-validate"], {
    fs,
    homedir: () => home,
    outDir,
    runConfigure: () => ({ exitCode: 0 }),
    findCodexBin: () => null,
    stdout: { write: (msg) => stdout.push(msg) },
    stderr: { write: (msg) => stderr.push(msg) },
  });

  if (exitCode !== 0) {
    console.error("Test failed with stderr:", stderr.join("\n"), "stdout:", stdout.join("\n"));
  }
  assert.equal(exitCode, 0);

  // Assert stale skill was pruned
  assert.equal(fs.existsSync(path.join(oldSkillDir, "SKILL.md")), false);

  // Assert user custom skill was preserved
  assert.equal(fs.existsSync(path.join(userCustomSkillDir, "SKILL.md")), true);

  // Assert new skill was installed
  assert.equal(fs.existsSync(path.join(skillsRoot, "sdd-apply", "SKILL.md")), true);

  // Assert skills manifest was updated
  const skillsManifest = JSON.parse(
    fs.readFileSync(path.join(skillsRoot, ".ospec-workflow-install.json"), "utf8"),
  );
  assert.equal(skillsManifest.target, "codex-skills");
  assert.ok(skillsManifest.files.includes("sdd-apply/SKILL.md"));
  assert.ok(!skillsManifest.files.includes("old-skill/SKILL.md"));
});

for (const code of ["EPERM", "EACCES", "EBUSY"]) {
  test(`createFilesystemTransaction.rollback() recovers from transient ${code} during restoration`, (t) => {
    const root = makeTempDir(t, `codex-tx-rollback-${code}-`);
    const filePath = path.join(root, "file.txt");
    const subDirPath = path.join(root, "subdir");
    const subFilePath = path.join(subDirPath, "sub.txt");

    fs.writeFileSync(filePath, "original file content\n");
    fs.mkdirSync(subDirPath, { recursive: true });
    fs.writeFileSync(subFilePath, "original sub content\n");

    const delays = [];
    let rollingBack = false;
    let transientFailuresRemaining = 0;

    const fsImpl = new Proxy(fs, {
      get(target, property) {
        if (property === "writeFileSync" || property === "rmSync" || property === "mkdirSync" || property === "chmodSync" || property === "rmdirSync") {
          return (p, ...args) => {
            if (rollingBack && transientFailuresRemaining > 0 && typeof p === "string" && p.startsWith(root)) {
              transientFailuresRemaining -= 1;
              const err = new Error(`simulated ${code}`);
              err.code = code;
              throw err;
            }
            return target[property](p, ...args);
          };
        }
        return target[property];
      },
    });

    const tx = createFilesystemTransaction(fsImpl, {
      sleep: (d) => delays.push(d),
      retryDelay: 15,
      maxRetries: 3,
    });

    tx.fs.writeFileSync(filePath, "mutated file\n");
    tx.fs.writeFileSync(subFilePath, "mutated sub\n");
    const newFilePath = path.join(root, "created.txt");
    tx.fs.writeFileSync(newFilePath, "new file\n");

    rollingBack = true;
    transientFailuresRemaining = 2;
    const errors = tx.rollback();

    assert.deepEqual(errors, [], `rollback must recover from transient ${code}`);
    assert.equal(fs.readFileSync(filePath, "utf8"), "original file content\n");
    assert.equal(fs.readFileSync(subFilePath, "utf8"), "original sub content\n");
    assert.equal(fs.existsSync(newFilePath), false);
    assert.ok(delays.length >= 2, `sleep must be called for retries, got ${delays.length}`);
  });
}




// --- E0.4: AGENTS.md receives only the router, as a marked block ----------

const { BEGIN: ROUTER_BEGIN, END: ROUTER_END } = require("./instruction-block.js");

function writeRouterCodexTree(root) {
  writeGeneratedCodexTree(root);
  fs.writeFileSync(path.join(root, "AGENTS.md"), "# ospec-workflow\n\nrouter\n");
  fs.mkdirSync(path.join(root, "skills", "sdd-orchestrator"), { recursive: true });
  fs.writeFileSync(path.join(root, "skills", "sdd-orchestrator", "SKILL.md"), "# SDD Orchestrator\n");
}

const ROUTER_BLOCK = `${ROUTER_BEGIN}\n# ospec-workflow\n\nrouter\n${ROUTER_END}\n`;

function installRouter(t, argv, { homeDir, cwd } = {}) {
  return main(argv, {
    cwd: cwd || makeTempDir(t, "codex-router-source-"),
    homedir: () => homeDir || makeTempDir(t, "codex-router-home-"),
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
    runConfigure({ outDir }) {
      writeRouterCodexTree(outDir);
      return { exitCode: 0, validation: null };
    },
  });
}

test("global install writes the router as a block and keeps the user's AGENTS.md", (t) => {
  const homeDir = makeTempDir(t, "codex-router-home-");
  const agentsMd = path.join(homeDir, ".codex", "AGENTS.md");
  fs.mkdirSync(path.dirname(agentsMd), { recursive: true });
  fs.writeFileSync(agentsMd, "# Mine\n");

  assert.equal(installRouter(t, [], { homeDir }), 0);
  assert.equal(fs.readFileSync(agentsMd, "utf8"), `# Mine\n\n${ROUTER_BLOCK}`);
  assert.equal(installRouter(t, [], { homeDir }), 0);
  assert.equal(fs.readFileSync(agentsMd, "utf8"), `# Mine\n\n${ROUTER_BLOCK}`, "a reinstall replaces only the block");
  const manifest = JSON.parse(fs.readFileSync(path.join(homeDir, ".codex", ".ospec-workflow-install.json"), "utf8"));
  assert.ok(!manifest.files.includes("AGENTS.md"), "AGENTS.md is shared with the user, never owned");
  assert.ok(fs.existsSync(path.join(homeDir, ".agents", "skills", "sdd-orchestrator", "SKILL.md")));
});

test("global install replaces the AGENTS.md a previous install owned, instead of pruning it", (t) => {
  const homeDir = makeTempDir(t, "codex-router-home-");
  const codexRoot = path.join(homeDir, ".codex");
  fs.mkdirSync(codexRoot, { recursive: true });
  fs.writeFileSync(path.join(codexRoot, "AGENTS.md"), "63 KB of orchestrator\n");
  fs.writeFileSync(path.join(codexRoot, ".ospec-workflow-install.json"), JSON.stringify({ target: "codex", files: ["AGENTS.md", "hooks.json"] }));

  assert.equal(installRouter(t, [], { homeDir }), 0);
  assert.equal(fs.readFileSync(path.join(codexRoot, "AGENTS.md"), "utf8"), ROUTER_BLOCK);
});

test("repo install writes the router block into the repository AGENTS.md and the orchestrator skill into .agents/skills", (t) => {
  const destRepo = makeTempDir(t, "codex-router-repo-");
  fs.writeFileSync(path.join(destRepo, "AGENTS.md"), "# Project rules\n");

  assert.equal(installRouter(t, [destRepo, "--no-validate"]), 0);
  assert.equal(fs.readFileSync(path.join(destRepo, "AGENTS.md"), "utf8"), `# Project rules\n\n${ROUTER_BLOCK}`);
  assert.equal(fs.readFileSync(path.join(destRepo, ".gitignore"), "utf8"), ".ospec/\n");
  assert.equal(fs.readFileSync(path.join(destRepo, ".agents", "skills", "sdd-orchestrator", "SKILL.md"), "utf8"), "# SDD Orchestrator\n");

  const legacyRepo = makeTempDir(t, "codex-router-legacy-");
  fs.writeFileSync(path.join(legacyRepo, "AGENTS.md"), "\n# SDD Orchestrator\n\nold copy\n");
  assert.equal(installRouter(t, [legacyRepo, "--no-validate"]), 0);
  assert.equal(fs.readFileSync(path.join(legacyRepo, "AGENTS.md"), "utf8"), ROUTER_BLOCK, "the pre-E0.4 copy is replaced");
});

// E0.4 (b): the orchestrator skill names the installed _shared directory.
function installWithSharedMarker(t, argv, homeDir) {
  const cwd = makeTempDir(t, "codex-shared-source-");
  const exitCode = main(argv, {
    cwd,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
    runConfigure({ outDir }) {
      writeRouterCodexTree(outDir);
      fs.writeFileSync(path.join(outDir, "skills", "sdd-orchestrator", "SKILL.md"), "read __OSPEC_SHARED_DIR__/shared.md\n");
      return { exitCode: 0, validation: null };
    },
  });
  return { exitCode, generated: path.join(cwd, "dist", "codex", "skills", "sdd-orchestrator", "SKILL.md") };
}

test("global install points the orchestrator skill at ~/.agents/skills/_shared and leaves dist untouched", (t) => {
  const homeDir = makeTempDir(t, "codex-shared-home-");
  const { exitCode, generated } = installWithSharedMarker(t, [], homeDir);
  assert.equal(exitCode, 0);
  const skillsRoot = path.join(homeDir, ".agents", "skills");
  const expected = `${path.resolve(skillsRoot, "_shared").split(path.sep).join("/")}/shared.md`;
  assert.equal(fs.readFileSync(path.join(skillsRoot, "sdd-orchestrator", "SKILL.md"), "utf8"), `read ${expected}\n`);
  assert.equal(fs.readFileSync(generated, "utf8"), "read __OSPEC_SHARED_DIR__/shared.md\n");
});

// E1.6 (a): the IDD protocol names the ospec CLI under ~/.codex/ospec-workflow.
test("global install points the IDD protocol at the Codex runtime and leaves dist untouched", (t) => {
  const homeDir = makeTempDir(t, "codex-runtime-home-");
  const cwd = makeTempDir(t, "codex-runtime-source-");
  const exitCode = main([], {
    cwd,
    homedir: () => homeDir,
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
    runConfigure({ outDir }) {
      writeRouterCodexTree(outDir);
      fs.mkdirSync(path.join(outDir, "skills", "idd"), { recursive: true });
      fs.writeFileSync(path.join(outDir, "skills", "idd", "SKILL.md"), 'run node "__OSPEC_RUNTIME_DIR__/scripts/ospec.js"\n');
      return { exitCode: 0, validation: null };
    },
  });
  assert.equal(exitCode, 0);
  const runtime = path.resolve(homeDir, ".codex", "ospec-workflow").split(path.sep).join("/");
  assert.equal(fs.readFileSync(path.join(homeDir, ".agents", "skills", "idd", "SKILL.md"), "utf8"), `run node "${runtime}/scripts/ospec.js"\n`);
  assert.equal(fs.readFileSync(path.join(cwd, "dist", "codex", "skills", "idd", "SKILL.md"), "utf8"), 'run node "__OSPEC_RUNTIME_DIR__/scripts/ospec.js"\n');
});

test("repo install ships _shared beside the orchestrator skill and names it relative to the repository", (t) => {
  const destRepo = makeTempDir(t, "codex-shared-repo-");
  const { exitCode, generated } = installWithSharedMarker(t, [destRepo, "--no-validate"], makeTempDir(t, "codex-shared-home-"));
  assert.equal(exitCode, 0);
  const skills = path.join(destRepo, ".agents", "skills");
  assert.equal(fs.readFileSync(path.join(skills, "sdd-orchestrator", "SKILL.md"), "utf8"), "read .agents/skills/_shared/shared.md\n");
  assert.equal(fs.readFileSync(path.join(skills, "_shared", "shared.md"), "utf8"), "shared\n");
  assert.equal(fs.readFileSync(generated, "utf8"), "read __OSPEC_SHARED_DIR__/shared.md\n");
});

test("--no-router installs without the router and removes an earlier block", (t) => {
  assert.equal(parseArgs(["--no-router"]).noRouter, true);
  const destRepo = makeTempDir(t, "codex-router-off-");
  fs.writeFileSync(path.join(destRepo, "AGENTS.md"), "# Project rules\n");
  assert.equal(installRouter(t, [destRepo, "--no-validate"]), 0);
  assert.equal(installRouter(t, [destRepo, "--no-validate", "--no-router"]), 0);
  assert.equal(fs.readFileSync(path.join(destRepo, "AGENTS.md"), "utf8"), "# Project rules\n");

  const homeDir = makeTempDir(t, "codex-router-home-");
  assert.equal(installRouter(t, ["--no-router"], { homeDir }), 0);
  assert.ok(!fs.existsSync(path.join(homeDir, ".codex", "AGENTS.md")));
});

// E1.14 codex-repo-runtime: a repository-only Codex install carries the IDD
// protocol and its own runtime, so `ospec next` runs from the `idd` skill.
test("a repository install carries the IDD protocol and a relative runtime that ospec next runs from", async (t) => {
  const { spawnSync } = require("node:child_process");
  const { runDoctor } = require("../lib/ospec-doctor.js");
  const sourceDir = path.resolve(__dirname, "..", "..");
  const outDir = makeTempDir(t, "codex-repo-runtime-build-");
  const destRepo = makeTempDir(t, "codex-repo-runtime-dest-");
  const home = makeTempDir(t, "codex-repo-runtime-home-");

  const exitCode = main([destRepo, "--no-validate"], {
    cwd: sourceDir,
    outDir,
    homedir: () => home,
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
    runCodexCommand() {
      throw new Error("repo install must not run codex");
    },
  });
  assert.equal(exitCode, 0);

  const skills = path.join(destRepo, ".agents", "skills");
  const protocol = fs.readFileSync(path.join(skills, "idd", "SKILL.md"), "utf8");
  // E1.45: the shim beside the repository's runtime, one word.
  const shim = `.codex/ospec-workflow/bin/ospec${process.platform === "win32" ? ".cmd" : ""}`;
  assert.ok(protocol.includes(`\`ospec\` below means \`${shim}\``), "the protocol names the repository's shim");
  assert.doesNotMatch(protocol, /__OSPEC_[A-Z_]+__/);
  for (const skill of ["review-trust", "review-correction"]) {
    assert.ok(fs.existsSync(path.join(skills, skill, "SKILL.md")), `${skill} is installed`);
  }
  assert.ok(fs.existsSync(path.join(skills, "_shared", "review-judgment.md")), "the reviewers' _shared handlers are installed");
  assert.ok(!fs.existsSync(path.join(skills, "stack-go")), "only the IDD protocol and its reviewers are installed");

  // The command the skill names, run from the repository root as the skill says.
  // A change opens only inside a git work tree (E4.8).
  spawnSync("git", ["-C", destRepo, "init", "-q", "-b", "main"]);
  const options = { cwd: destRepo, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } };
  const next =
    process.platform === "win32"
      ? spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"${shim.split("/").join("\\")} next --json"`], { ...options, windowsVerbatimArguments: true })
      : spawnSync(shim, ["next", "--json"], options);
  assert.equal(next.status, 0, next.stderr);
  assert.equal(JSON.parse(next.stdout).next_step.action, "open-change");

  const result = await runDoctor({ root: destRepo, home, env: {}, platform: "linux", arch: "x64", spawn: () => ({ status: 1, stdout: "", stderr: "" }) });
  const check = result.checks.find((entry) => entry.scope === "project" && entry.id === "codex-repo");
  assert.equal(check?.status, "ok", JSON.stringify(check));

  // A second install converges and removes runtime files the build no longer has.
  const stale = path.join(destRepo, ".codex", "ospec-workflow", "scripts", "lib", "stale-module.js");
  fs.writeFileSync(stale, "// stale\n");
  assert.equal(main([destRepo, "--no-validate"], { cwd: sourceDir, outDir, homedir: () => home, stdout: { write() {} }, stderr: { write() {} }, findCodexBin: () => null }), 0);
  assert.ok(!fs.existsSync(stale), "the managed runtime keeps no stale file");
  assert.ok(fs.existsSync(path.join(destRepo, ".codex", "ospec-workflow", "scripts", "ospec.js")));
});

test("a repository dry run writes neither the protocol nor the runtime", (t) => {
  const sourceDir = path.resolve(__dirname, "..", "..");
  const outDir = makeTempDir(t, "codex-repo-dry-build-");
  const destRepo = makeTempDir(t, "codex-repo-dry-dest-");
  const exitCode = main([destRepo, "--no-validate", "--dry-run"], {
    cwd: sourceDir,
    outDir,
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
  });
  assert.equal(exitCode, 0);
  assert.deepEqual(fs.readdirSync(destRepo), []);
});

// The installed CLI reads each agent's floor from the models.yaml beside its
// scripts/ (REQ-idd-036): without it review-trust drops to session.
test("global and repository installs put models.yaml beside the runtime scripts/, so review-trust keeps its premium floor", (t) => {
  const sourceDir = path.resolve(__dirname, "..", "..");
  const outDir = makeTempDir(t, "codex-models-build-");
  const home = makeTempDir(t, "codex-models-home-");
  const destRepo = makeTempDir(t, "codex-models-repo-");
  const deps = { cwd: sourceDir, outDir, homedir: () => home, stdout: { write() {} }, stderr: { write() {} }, findCodexBin: () => null, spawnSync: () => ({ status: 0 }) };
  // A models.yaml ospec did not install is replaced, as any file of the runtime.
  const runtimes = [path.join(home, ".codex", "ospec-workflow"), path.join(destRepo, ".codex", "ospec-workflow")];
  for (const runtime of runtimes) {
    fs.mkdirSync(runtime, { recursive: true });
    fs.writeFileSync(path.join(runtime, "models.yaml"), "agents:\n  review-trust: cheap\ntiers:\n  cheap:\n    claude: haiku\n");
  }

  assert.equal(main(["--no-validate"], deps), 0);
  assert.equal(main([destRepo, "--no-validate"], deps), 0);
  for (const runtime of runtimes) {
    assert.equal(resolveModelTier("review-trust", runtime), "premium", runtime);
    assert.equal(fs.readFileSync(path.join(runtime, "models.yaml"), "utf8"), fs.readFileSync(path.join(outDir, "models.yaml"), "utf8"), runtime);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(home, ".codex", ".ospec-workflow-install.json"), "utf8"));
  assert.ok(manifest.files.includes("ospec-workflow/models.yaml"), "models.yaml is owned by the install");
});

// An install made before models.yaml was copied gains it, and the manifest
// prunes it once a build no longer has it, as an earlier version would.
test("a global install made without models.yaml gains it, and a build without it prunes it", (t) => {
  const sourceDir = path.resolve(__dirname, "..", "..");
  const outDir = makeTempDir(t, "codex-models-upgrade-build-");
  const home = makeTempDir(t, "codex-models-upgrade-home-");
  let withModels = true;
  const install = () => main(["--no-validate"], {
    cwd: sourceDir,
    outDir,
    homedir: () => home,
    stdout: { write() {} },
    stderr: { write() {} },
    findCodexBin: () => null,
    spawnSync: () => ({ status: 0 }),
    runConfigure(options) {
      const result = runConfigure(options);
      if (!withModels) fs.rmSync(path.join(options.outDir, "models.yaml"));
      return result;
    },
  });
  assert.equal(install(), 0);
  const runtime = path.join(home, ".codex", "ospec-workflow");
  const manifestPath = path.join(home, ".codex", ".ospec-workflow-install.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  // The layout and manifest an earlier install left behind.
  fs.rmSync(path.join(runtime, "models.yaml"));
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, files: manifest.files.filter((file) => file !== "ospec-workflow/models.yaml") }));
  assert.equal(install(), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, "utf8")).files, manifest.files);
  assert.equal(resolveModelTier("review-trust", runtime), "premium");

  withModels = false;
  assert.equal(install(), 0);
  assert.equal(fs.existsSync(path.join(runtime, "models.yaml")), false);
  assert.ok(!JSON.parse(fs.readFileSync(manifestPath, "utf8")).files.includes("ospec-workflow/models.yaml"));
});

test("global setup disables only the Claude mod in the active Codex home once", (t) => {
  const homeDir = makeTempDir(t, "codex-mod-home-");
  const active = path.join(homeDir, "active");
  fs.mkdirSync(active);
  const config = path.join(active, "config.toml");
  const mod = '[plugins."ospec-workflow-mod@ospec-tools"]';
  const original = [
    'notes = """', mod, "enabled = true", '"""',
    '[plugins."ospec-workflow@ospec-tools"]', "enabled = true",
    mod, "enabled = true # Claude only", "[other]", "enabled = true", "",
  ].join("\r\n");
  fs.writeFileSync(config, original);
  const deps = {
    cwd: makeTempDir(t, "codex-mod-source-"),
    homedir: () => homeDir, env: { CODEX_HOME: active },
    stdout: { write() {} }, stderr: { write() {} },
    runConfigure({ outDir }) {
      writeGeneratedCodexTree(outDir);
      return { exitCode: 0 };
    },
    findCodexBin: () => "codex",
    runCodexCommand: () => ({ status: 0, stdout: "[]" }),
  };
  assert.equal(main(["--dry-run"], deps), 0);
  assert.equal(fs.readFileSync(config, "utf8"), original);
  for (let i = 0; i < 2; i++) {
    assert.equal(main([], deps), 0);
    assert.equal(fs.readFileSync(config, "utf8"), original.replace("true # Claude", "false # Claude"));
  }
  assert.equal(fs.readFileSync(config + ".ospec-backup", "utf8"), original);
  assert.equal(fs.existsSync(config + ".ospec-backup.1"), false);
});

test("Codex global marketplace is dry-run safe and incompatible mode choices are rejected", t => {
  const home = makeTempDir(t, "ospec-codex-dry-");
  const output = [];
  const sink = { write: msg => output.push(msg) };
  assert.match(parseArgs(["--native", "--marketplace", "."]).error, /cannot/);
  assert.match(parseArgs(["repo", "--marketplace", "."]).error, /cannot/);
  assert.match(parseArgs(["--marketplace"]).error, /missing/);
  assert.equal(main(["--dry-run"], { marketplaceDefault: true, homedir: () => home, stdout: sink, stderr: sink }), 0);
  assert.match(output.join(""), /ospec-workflow\.git.*release/);
  const deps = { marketplaceDefault: true, homedir: () => home, stdout: sink, stderr: sink };
  output.length = 0;
  assert.equal(main(["--dry-run", "--no-sdd"], deps), 0);
  assert.match(output.join(""), /ospec-workflow\.git.*release/);
  assert.equal(main(["--dry-run", "--marketplace", ".", "--no-sdd"], deps), 0);
  assert.notEqual(main(["--dry-run", "--marketplace", ".", "--with-sdd"], deps), 0);
  assert.deepEqual(fs.readdirSync(home), []);
});
