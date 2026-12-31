"use strict";

// Regresión y contrato de E1.121 (#580): descubrimiento real en OpenCode 2.x.
// Cubre instrucciones globales en AGENTS.md, limpieza del glob relativo
// instructions/*.md, skills locales en .opencode/skills/, fusión de
// opencode.json/opencode.jsonc, esquema V2 mcp.servers, frontmatter permission:
// sin name: y precedencia OPENCODE_CONFIG_DIR > XDG_CONFIG_HOME > ~/.config/opencode.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runConfigure } = require("./cli.js");
const { main: installGlobal } = require("./install-global-opencode.js");
const { main: installTarget } = require("./install-target.js");
const { validate: validateOpencode } = require("./validate-opencode.js");
const { BEGIN: ROUTER_BEGIN, END: ROUTER_END } = require("./instruction-block.js");
const { commandNames } = require("./mcp-prereqs.js");
const { runDoctor } = require("../lib/ospec-doctor.js");
const { detectEngram } = require("../lib/engram-detect.js");
const { parse, getField } = require("../lib/frontmatter.js");
const { renderRuntimeDir, runtimeDirValue } = require("./shared-dir.js");

const ROOT = path.resolve(__dirname, "..", "..");
const SOURCE_FIXTURE = path.join(__dirname, "__fixtures__", "source");

function mkBox(t, prefix = "opencode-discovery-") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function makeFakeBinary(sourceDir) {
  const platform = process.platform;
  const arch = process.arch === "x64" ? "amd64" : process.arch === "arm64" ? "arm64" : process.arch;
  const goos = platform === "win32" ? "windows" : platform === "darwin" ? "darwin" : "linux";
  const ext = platform === "win32" ? ".exe" : "";
  const bin = path.join(sourceDir, "release", "dist", `ospec-hooks-${goos}-${arch}${ext}`);
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  fs.writeFileSync(bin, "stub-binary\n");
  return bin;
}

function writeFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`, "utf8");
}

// The developer's model map never reaches these tests (E1.156): a run without
// a fake home reads the map of an empty one, with an empty environment, so it
// runs no opencode.
const NO_USER_MODELS = { homedir: () => path.join(os.tmpdir(), "ospec-tests-no-home"), env: {} };

function runGlobalInstall(sourceDir, argv, deps = {}) {
  return installGlobal(["--source", sourceDir, "--no-engram", ...argv], {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: false }),
    copyBinaryToTree() {},
    homedir: () => sourceDir, env: {},
    stdout: { write() {} },
    stderr: { write() {} },
    spawnSync: () => ({ status: 0 }),
    ...(deps.homedir ? {} : { userModelsOptions: NO_USER_MODELS }),
    ...deps,
  });
}

test("E1.147 conserva el pin V1 personalizado de MarkItDown y el de proyecto", () => {
  const { mergeOpencodeConfigDoc } = require("../lib/opencode-config.js");
  const pin = { type: "local", command: ["uvx", "markitdown-mcp@0.0.1a4"], enabled: true };
  const generated = { mcp: { servers: { markitdown: { type: "local", command: ["uvx", "markitdown-mcp@0.0.1a7"] } } } };
  for (const mode of ["global", "project"]) {
    const markitdown = mode === "global" ? { ...pin, timeout: 42 } : pin;
    const merged = mergeOpencodeConfigDoc({ mcp: { markitdown } }, generated, { mode });
    assert.deepEqual(merged.mcp.servers.markitdown.command, pin.command);
    assert.equal(merged.mcp.servers.markitdown.timeout, markitdown.timeout);
  }
});

for (const project of [true, false]) for (const filename of ["opencode.json", "opencode.jsonc"]) {
  test(`E1.147 ${project ? "proyecto" : "global"} ${filename}: copia, colisión, interrupción y propiedad`, t => {
    const home = mkBox(t);
    const source = path.join(home, "source");
    const dest = path.join(home, "dest");
    const file = path.join(dest, filename);
    const manifest = path.join(dest, project ? ".opencode" : "", ".ospec-workflow-install.json");
    const cache = path.join(home, ".cache/ospec-workflow");
    const read = () => fs.readFileSync(file, "utf8");
    const parse = () => require("./install-engine.js").safeParseJsonc(read().slice(1));
    const comment = filename.endsWith("c") ? "// usuario" : "";
    const original = '\uFEFF{\r\n' + comment + '\r\n"mcp":{"servers":{"mine":{"url":"secret"}}}}';
    writeFile(file, original);
    makeFakeBinary(source);
    const servers = { mine: { url: "default" }, stale: { url: "old" }, edit: { url: "old" } };
    let log = "", writes = 0, interrupt = true;
    const io = Object.create(fs);
    io.renameSync = (src, dst) => {
      if (dst === file) {
        writes++;
        if (interrupt) throw new Error("interrumpida");
      }
      fs.renameSync(src, dst);
    };
    function run() {
      const deps = { fs: io, homedir: () => home, env: {}, stdout: { write() {} },
        stderr: { write(msg) { log += msg; } }, exitCodeTarget: { exitCode: 0 },
        runConfigure({ outDir }) {
          writeFile(path.join(outDir, "opencode.json"), { mcp: { servers } });
          return { exitCode: 0 };
        } };
      if (!project) return runGlobalInstall(source, ["--dest", dest], deps);
      installTarget(["opencode", dest, "--source", source], deps);
      return deps.exitCodeTarget.exitCode;
    }
    assert.notEqual(run(), 0);
    assert.match(log, /interrumpida/);
    assert.equal(read(), original);
    const copies = () => fs.readdirSync(cache).filter(n => n.endsWith(".bak"));
    const copy = path.join(cache, copies()[0]);
    assert.match(copy, /\d{4}-\d\d-\d\d/);
    assert.equal(fs.readFileSync(copy, "utf8"), original);
    if (process.platform !== "win32") assert.equal(fs.statSync(copy).mode & 0o077, 0);
    interrupt = false;
    io.writeFileSync = (name, ...args) => {
      if (String(name).endsWith(".bak")) throw new Error("sin espacio");
      fs.writeFileSync(name, ...args);
    };
    assert.notEqual(run(), 0);
    assert.match(log, /sin espacio/);
    assert.equal(read(), original);
    delete io.writeFileSync;
    assert.equal(run(), 0, log);
    assert.match(log, /aviso:.*MCP.*mine/);
    assert.ok(read().startsWith("\uFEFF") && read().includes(comment));
    assert.doesNotMatch(read(), /(?<!\r)\n/);
    assert.equal(parse().mcp.servers.mine.url, "secret");
    assert.equal(parse().mcp.servers.stale.url, "old");
    assert.equal(run(), 0, log);
    assert.equal(writes, 2);
    assert.equal(copies().length, 2);
    const record = JSON.parse(fs.readFileSync(manifest));
    assert.deepEqual(Object.keys(record.mcp.servers).sort(), ["edit", "stale"]);
    if (project) {
      record.mcp.servers.mine = require("node:crypto").createHash("sha256")
        .update(JSON.stringify(parse().mcp.servers.mine)).digest("hex");
      writeFile(manifest, record);
    }
    writeFile(file, read().replace('"edit": {"url":"old"}', '"edit": {"url": "secret"}'));
    for (const name of Object.keys(servers)) delete servers[name];
    assert.equal(run(), 0, log);
    assert.deepEqual(parse().mcp.servers, { mine: { url: "secret" }, edit: { url: "secret" } });
    assert.ok(read().includes('"edit": {"url": "secret"}') && read().includes(comment));
    writeFile(file, '{"token":"secret",oops}');
    assert.notEqual(run(), 0);
    assert.doesNotMatch(log + fs.readFileSync(manifest), /secret/);
  });
}

test("setup:opencode escribe ambas reglas globales en AGENTS.md, limpia instructions/*.md y poda instructions/ previas", (t) => {
  const box = mkBox(t);
  const source = path.join(box, "source");
  const dest = path.join(box, "dest");
  fs.mkdirSync(source);
  fs.mkdirSync(dest);

  // Simula una instalación global anterior con texto propio en AGENTS.md,
  // el glob relativo roto en opencode.json y ficheros viejos en instructions/.
  writeFile(path.join(dest, "AGENTS.md"), "# Mis reglas personales\n\nNo tocar.\n");
  writeFile(path.join(dest, "instructions", "ospec-router.instructions.md"), "router antiguo\n");
  writeFile(path.join(dest, ".ospec-workflow-install.json"), {
    version: "2.192.0",
    target: "opencode",
    files: ["instructions/ospec-router.instructions.md", "opencode.json", ".ospec-workflow-install.json"],
  });
  writeFile(path.join(dest, "opencode.json"), {
    theme: "dark",
    instructions: ["instructions/*.md", "/custom/global-rule.md"],
    mcp: {
      engram: { type: "local", command: ["engram", "mcp"], enabled: true },
      disabledSrv: { type: "remote", url: "https://example.test/mcp", enabled: false },
    },
  });

  const code = runGlobalInstall(source, ["--dest", dest]);
  assert.equal(code, 0);

  const agentsMd = fs.readFileSync(path.join(dest, "AGENTS.md"), "utf8");
  assert.ok(agentsMd.includes("# Mis reglas personales"), "preserva las reglas propias en AGENTS.md");
  assert.ok(agentsMd.includes(ROUTER_BEGIN) && agentsMd.includes(ROUTER_END), "envuelve el bloque entre marcadores");
  assert.match(agentsMd, /go through IDD \(impact-driven development\) by default/, "incluye ospec-router");
  assert.match(agentsMd, /No Model Attribution/i, "incluye no-model-attribution");

  assert.equal(fs.existsSync(path.join(dest, "instructions", "ospec-router.instructions.md")), false, "poda el fichero viejo de instructions/");
  assert.ok(fs.existsSync(path.join(dest, "skills", "idd", "SKILL.md")), "remapea las skills globales a <dest>/skills/");

  const cfg = JSON.parse(fs.readFileSync(path.join(dest, "opencode.json"), "utf8"));
  assert.equal(cfg.$schema, "https://opencode.ai/config.json", "preserva/añade $schema");
  assert.equal(cfg.theme, "dark", "preserva claves ajenas del usuario");
  assert.deepEqual(cfg.instructions, ["/custom/global-rule.md"], "retira solo instructions/*.md y conserva el resto");
  assert.equal(cfg.mcp.engram, undefined, "no deja entradas V1 en el nivel superior de mcp");
  assert.equal(cfg.mcp.disabledSrv, undefined, "no deja entradas V1 desactivadas en el nivel superior de mcp");
  assert.deepEqual(cfg.mcp.servers.engram, { type: "local", command: ["engram", "mcp"] }, "migra V1 enabled:true a V2 sin enabled");
  assert.deepEqual(cfg.mcp.servers.disabledSrv, { type: "remote", url: "https://example.test/mcp", disabled: true }, "migra V1 enabled:false a V2 disabled:true");
  assert.ok(cfg.mcp.servers.markitdown, "fusiona los MCP de ospec bajo mcp.servers");
  assert.equal(cfg.mcp.servers.markitdown.enabled, undefined, "los MCP de ospec no llevan enabled");
});

test("setup:opencode edita opencode.jsonc cuando ya existe y conserva $schema en instalaciones limpias", (t) => {
  const box = mkBox(t);
  const source = path.join(box, "source");
  const freshDest = path.join(box, "fresh");
  const jsoncDest = path.join(box, "jsonc");
  fs.mkdirSync(source);
  fs.mkdirSync(freshDest);
  fs.mkdirSync(jsoncDest);

  // Instalación limpia: debe incluir $schema y sin instructions/*.md.
  assert.equal(runGlobalInstall(source, ["--dest", freshDest]), 0);
  const freshCfg = JSON.parse(fs.readFileSync(path.join(freshDest, "opencode.json"), "utf8"));
  assert.equal(freshCfg.$schema, "https://opencode.ai/config.json");
  assert.equal(freshCfg.instructions, undefined, "instalación limpia no escribe instructions vacío ni relativo");
  assert.ok(freshCfg.mcp?.servers?.markitdown, "usa mcp.servers en instalación limpia");

  // Instalación con opencode.jsonc existente (con comentarios y coma final): edita jsonc sin crear opencode.json.
  writeFile(
    path.join(jsoncDest, "opencode.jsonc"),
    '{\n  // comentario de usuario\n  "theme": "nord",\n  "instructions": ["instructions/*.md", "/keep.md",],\n  "mcp": {\n    "servers": {\n      "custom": { "type": "local", "command": ["my-mcp"], },\n    },\n  },\n}\n',
  );
  assert.equal(runGlobalInstall(source, ["--dest", jsoncDest]), 0);
  assert.equal(fs.existsSync(path.join(jsoncDest, "opencode.json")), false, "no crea un opencode.json paralelo cuando existe opencode.jsonc");
  const raw = fs.readFileSync(path.join(jsoncDest, "opencode.jsonc"), "utf8");
  assert.match(raw, /comentario de usuario/);
  const merged = require("./install-engine.js").safeParseJsonc(raw);
  assert.equal(merged.$schema, "https://opencode.ai/config.json");
  assert.equal(merged.theme, "nord");
  assert.deepEqual(merged.instructions, ["/keep.md"]);
  assert.deepEqual(merged.mcp.servers.custom, { type: "local", command: ["my-mcp"] });
  assert.ok(merged.mcp.servers.markitdown);
  const sibling = path.join(jsoncDest, "opencode.json");
  writeFile(sibling, '\uFEFF{"instructions":["instructions/*.md"],\r\n"n":9007199254740993}');
  assert.equal(runGlobalInstall(source, ["--dest", jsoncDest]), 0);
  assert.equal(fs.readFileSync(sibling, "utf8"), '\uFEFF{\r\n"n":9007199254740993}');
});

test("dist/opencode y install:opencode colocan skills en .opencode/skills/ y fusionan opencode.json/jsonc sin sobrescribir", (t) => {
  const box = mkBox(t);
  const source = path.join(box, "source");
  const repo = path.join(box, "repo");
  const repoJsonc = path.join(box, "repo-jsonc");
  const fakeHome = path.join(box, "home");
  fs.mkdirSync(source);
  fs.mkdirSync(repo);
  fs.mkdirSync(repoJsonc);
  fs.mkdirSync(fakeHome);
  makeFakeBinary(source);

  // Repo con opencode.json preexistente.
  writeFile(path.join(repo, "opencode.json"), {
    theme: "solarized",
    instructions: ["docs/local-rules.md"],
    mcp: {
      legacy: { type: "local", command: ["legacy-mcp"], enabled: true },
    },
  });

  const exitObj = { exitCode: 0 };
  installTarget(["opencode", repo, "--source", source, "--with-sdd"], {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: true }),
    homedir: () => fakeHome,
    env: {},
    stdout: { write() {} },
    stderr: { write() {} },
    exitCodeTarget: exitObj,
  });
  assert.equal(exitObj.exitCode, 0);

  assert.equal(fs.existsSync(path.join(repo, "skills")), false, "no deja skills/ en la raíz del proyecto");
  assert.ok(fs.existsSync(path.join(repo, ".opencode", "skills", "idd", "SKILL.md")), "coloca skills en .opencode/skills/");
  const orchestrator = fs.readFileSync(path.join(repo, ".opencode", "agents", "ospec-workflow.md"), "utf8");
  assert.ok(orchestrator.includes(".opencode/skills/_shared/"), "renderiza _shared relativo a .opencode/skills/_shared");

  const repoCfg = JSON.parse(fs.readFileSync(path.join(repo, "opencode.json"), "utf8"));
  assert.equal(repoCfg.theme, "solarized", "preserva claves propias del repo");
  assert.equal(repoCfg.$schema, "https://opencode.ai/config.json");
  assert.deepEqual(repoCfg.instructions, ["docs/local-rules.md", ".opencode/instructions/*.md"]);
  assert.deepEqual(repoCfg.mcp.servers.legacy, { type: "local", command: ["legacy-mcp"] }, "migra MCP V1 del repo a mcp.servers");
  assert.ok(repoCfg.mcp.servers.markitdown, "añade MCP de ospec bajo mcp.servers");

  // Repo con opencode.jsonc preexistente: fusiona en opencode.jsonc sin crear opencode.json.
  writeFile(
    path.join(repoJsonc, "opencode.jsonc"),
    '{\n  /* config del repo */\n  "username": "dev",\n}\n',
  );
  const exitObj2 = { exitCode: 0 };
  installTarget(["opencode", repoJsonc, "--source", source], {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: true }),
    homedir: () => fakeHome,
    env: {},
    stdout: { write() {} },
    stderr: { write() {} },
    exitCodeTarget: exitObj2,
  });
  assert.equal(exitObj2.exitCode, 0);
  assert.equal(fs.existsSync(path.join(repoJsonc, "opencode.json")), false, "no crea opencode.json si ya existe opencode.jsonc");
  const raw = fs.readFileSync(path.join(repoJsonc, "opencode.jsonc"), "utf8");
  assert.match(raw, /config del repo/);
  const jsoncCfg = require("./install-engine.js").safeParseJsonc(raw);
  assert.equal(jsoncCfg.username, "dev");
  assert.deepEqual(jsoncCfg.instructions, [".opencode/instructions/*.md"]);
  assert.ok(jsoncCfg.mcp.servers.markitdown);
});

test("E1.144: solo las skills necesarias y lectura externa acotada al instalar", (t) => {
  const out = mkBox(t);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true });
  const agents = path.join(out, ".opencode", "agents");
  const read = (name) => fs.readFileSync(path.join(agents, name + ".md"), "utf8");
  const worker = read("idd-worker");
  function checkDiscovery() {
    assert.doesNotMatch(read("foundation"), /^  shell:/m);
    assert.match(read("foundation"), /orchestrator runs ospec foundation next and ospec foundation record/);
    assert.match(read("ospec-workflow"), /^  shell: allow$/m);
    assert.match(read("ospec-workflow"), /ospec foundation next .*ospec foundation record for each user answer/);
  }
  assert.match(worker, /^  skill: \{"idd":"allow"\}$/m);
  assert.match(read("foundation"), /^  skill: \{"cncf-landscape":"allow"\}$/m);
  assert.match(read("handbook"), /^  skill: \{"cognitive-doc-design":"allow"\}$/m);
  for (const file of fs.readdirSync(agents).filter((name) => /^(review-|idd-explorer)/.test(name))) {
    const fm = parse(read(file.slice(0, -3))).frontmatter;
    assert.deepEqual(getField(fm, "permission").rawLines.slice(1),
      ['  "*": deny', "  read: allow", "  grep: allow", "  glob: allow"], file);
  }
  for (const [platform, dest] of [
    ["win32", "C:\\Users\\Ana María\\AppData\\Roaming\\opencode"],
    ["win32", "\\\\server\\share\\Área de trabajo"],
    ["linux", '/opt/Config #1 "dev"'],
  ]) {
    const root = runtimeDirValue(dest, { platform });
    assert.equal(root, dest.replaceAll("\\", "/"));
    const rendered = renderRuntimeDir(out, root, fs, { platform });
    checkDiscovery();
    for (const file of fs.readdirSync(agents)) {
      const edit = read(file.slice(0, -3)).match(/^  edit: (.+)$/m);
      if (edit) assert.deepEqual(JSON.parse(edit[1]), { "*": "allow", [root + "/*"]: "deny" }, file);
    }
    const text = read("idd-worker");
    const map = (action) => JSON.parse(text.match(new RegExp("^  " + action + ": (.+)$", "m"))[1]);
    assert.deepEqual(map("external_directory"), { [root + "/skills/idd/*"]: "allow", [root + "/bin/*"]: "allow" });
    assert.deepEqual(Object.entries(map("edit")), [["*", "allow"], [root + "/*", "deny"]]);
    assert.ok(text.includes(root + "/skills/idd/SKILL.md"));
    const command = platform === "win32" ? `"${root}/bin/ospec.cmd"` : `'${root}/bin/ospec'`;
    assert.ok(text.includes(command));
    if (platform === "linux" && process.platform !== "win32") {
      const { execFileSync } = require("node:child_process");
      assert.equal(execFileSync("/bin/sh", ["-c", "printf %s " + command], { encoding: "utf8" }), root + "/bin/ospec");
    }
    const orchestrator = read("ospec-workflow");
    assert.deepEqual(JSON.parse(orchestrator.match(/^  external_directory: (.+)$/m)[1]), {
      [root + "/skills/_shared/*"]: "allow",
      [root + "/bin/*"]: "allow",
    });
    assert.ok(orchestrator.includes(command));
    assert.ok(read("foundation").includes(JSON.stringify(root + "/skills/foundation/assets/scenarios/*")));
    assert.ok(read("handbook").includes(JSON.stringify(root + "/skills/handbook/assets/web-doc-template/*")));
    rendered.restore();
    assert.equal(read("idd-worker"), worker);
  }
  renderRuntimeDir(out, ".");
  checkDiscovery();
  assert.doesNotMatch(read("ospec-workflow"), /external_directory|__OSPEC_RUNTIME_DIR__/);
  assert.match(read("sdd-tasks"), /^  edit: allow$/m);
  assert.match(read("idd-worker"), /\x60\.opencode\/skills\/idd\/SKILL\.md\x60/);
  assert.doesNotMatch(read("idd-worker"), /external_directory|__OSPEC_RUNTIME_DIR__/);
  assert.match(read("idd-worker"), /^  edit: allow$/m);
  for (const role of ["foundation", "handbook"]) assert.doesNotMatch(read(role), /external_directory|__OSPEC_AGENT_ASSETS__/);
});

test("OpenCode usa rutas físicas para permisos y rechaza destinos con comodines", (t) => {
  const box = mkBox(t);
  const source = path.join(box, "source");
  const physical = path.join(box, "datos");
  const alias = path.join(box, "alias");
  fs.mkdirSync(source);
  fs.mkdirSync(physical);
  fs.symlinkSync(physical, alias, process.platform === "win32" ? "junction" : "dir");
  const dest = path.join(alias, "Open Code");
  assert.equal(runGlobalInstall(source, ["--dest", dest]), 0);
  const worker = fs.readFileSync(path.join(dest, "agents/idd-worker.md"), "utf8");
  const root = fs.realpathSync(dest).split(path.sep).join("/");
  assert.ok(worker.includes(JSON.stringify(root + "/skills/idd/*")));
  assert.ok(worker.includes(JSON.stringify(root + "/*") + ':"deny"'));
  for (const suffix of ["*", "?"]) {
    const unsafe = path.join(box, "config" + suffix);
    assert.equal(runGlobalInstall(source, ["--dest", unsafe]), 1);
    assert.equal(fs.existsSync(unsafe), false);
  }
});

test("E1.144: el validador distingue las herramientas antiguas de tareas y bloques de código", (t) => {
  const out = mkBox(t);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true, withExtras: true });
  const append = (rel, text) => fs.appendFileSync(path.join(out, ".opencode", rel), text);
  append("skills/idd/SKILL.md", "\nOne task per file.\n```bash\npwd\n```\n");
  assert.deepEqual(validateOpencode(out).errors, []);
  append("agents/idd-worker.md", '\nUse the "task" tool.\n');
  append("skills/idd/SKILL.md", '\nCall the "bash" tool.\n');
  append("commands/sdd-apply.md", "\nUse tool ‘task’.\n");
  const quoted = validateOpencode(out).errors.join("\n");
  for (const file of ["idd-worker.md", "idd/SKILL.md", "sdd-apply.md"]) assert.ok(quoted.includes(file), file);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true, withExtras: true });
  append("agents/idd-worker.md", "\nUse the **task** tool.\n");
  append("skills/idd/SKILL.md", "\nCall the **bash** tool.\n");
  append("commands/sdd-apply.md", "\nUse tool _task_.\n");
  const emphasized = validateOpencode(out).errors.join("\n");
  for (const file of ["idd-worker.md", "idd/SKILL.md", "sdd-apply.md"]) assert.ok(emphasized.includes(file), file);
  runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: false, withSdd: true, withExtras: true });
  append("agents/idd-worker.md", "\nCall `task`.\n");
  append("skills/idd/SKILL.md", "\nUse `bash`.\n");
  append("commands/sdd-apply.md", "\nUse the task tool.\n");
  writeFile(path.join(out, ".opencode/agents/legacy.md"),
    '---\nmode: subagent\npermission:\n  "*": deny\n  bash: allow\n---\n');
  const errors = validateOpencode(out).errors.join("\n");
  for (const file of ["idd-worker.md", "idd/SKILL.md", "sdd-apply.md", "legacy.md"]) assert.ok(errors.includes(file), file);
});

test("agentes de OpenCode omiten name: y tools:, emiten mapa permission: con \"*\": deny y validate-opencode lo exige", (t) => {
  const out = mkBox(t, "opencode-agents-");
  const built = runConfigure({ sourceDir: ROOT, target: "opencode", outDir: out, validate: true, withSdd: true });
  assert.equal(built.exitCode, 0, built.validation?.stderr || "");

  const trust = parse(fs.readFileSync(path.join(out, ".opencode", "agents", "review-trust.md"), "utf8")).frontmatter;
  assert.equal(getField(trust, "name"), null, "review-trust omite name:");
  assert.equal(getField(trust, "tools"), null, "review-trust omite tools:");
  const trustPerm = getField(trust, "permission");
  assert.ok(trustPerm, "review-trust declara permission:");
  assert.deepEqual(trustPerm.rawLines, [
    "permission:",
    '  "*": deny',
    "  read: allow",
    "  grep: allow",
    "  glob: allow",
  ]);

  const apply = parse(fs.readFileSync(path.join(out, ".opencode", "agents", "sdd-apply.md"), "utf8")).frontmatter;
  assert.equal(getField(apply, "name"), null);
  assert.equal(getField(apply, "tools"), null);
  assert.deepEqual(getField(apply, "permission").rawLines, [
    "permission:",
    '  "*": deny',
    "  read: allow",
    "  grep: allow",
    "  glob: allow",
    '  edit: {"*":"allow","__OSPEC_RUNTIME_DIR__/*":"deny"}',
    "  shell: allow",
    '  external_directory: {"__OSPEC_RUNTIME_DIR__/bin/*":"allow"}',
  ]);

  const orchestrator = fs.readFileSync(path.join(out, ".opencode", "agents", "ospec-workflow.md"), "utf8");
  const orch = parse(orchestrator).frontmatter;
  assert.match(orchestrator, /OpenCode 2\.3\+.*planLineageGate.*run-lenses.*dispatch.*in parallel/);
  assert.match(orchestrator, /Wait for all results.*review-correction/);
  assert.match(orchestrator, /older or unknown versions.*sequentially/);
  assert.ok(getField(orch, "permission").rawLines.includes("  subagent: allow"));
  assert.ok(getField(orch, "permission").rawLines.includes("  question: allow"));

  // El validador rechaza un agente legado con tools: o name: y una config V1 mcp.<name>.
  const bad = mkBox(t, "opencode-bad-");
  runConfigure({ sourceDir: SOURCE_FIXTURE, target: "opencode", outDir: bad, validate: false, withSdd: true });
  writeFile(
    path.join(bad, ".opencode", "agents", "legacy.md"),
    "---\nname: legacy\nmode: subagent\ntools:\n  read: true\n---\nbody\n",
  );
  writeFile(path.join(bad, "opencode.json"), {
    $schema: "https://opencode.ai/config.json",
    mcp: { "docs-api": { type: "local", command: ["npx"], enabled: true } },
  });
  const check = validateOpencode(bad);
  assert.ok(check.errors.some((e) => /tools/i.test(e)), "validate-opencode rechaza tools:");
  assert.ok(check.errors.some((e) => /name/i.test(e)), "validate-opencode rechaza name:");
  assert.ok(check.errors.some((e) => /mcp\.servers|servers/i.test(e)), "validate-opencode rechaza mcp V1 fuera de mcp.servers");
});

test("ospec doctor da error con la instalación anterior de OpenCode y pasa con la nueva, respetando OPENCODE_CONFIG_DIR y XDG_CONFIG_HOME", async (t) => {
  const box = mkBox(t);
  const home = path.join(box, "home");
  const xdg = path.join(box, "xdg");
  const customDir = path.join(box, "custom-opencode");
  const repo = path.join(box, "repo");
  fs.mkdirSync(home);
  fs.mkdirSync(repo);

  const seedCommon = (root) => {
    writeFile(path.join(root, ".ospec-workflow-install.json"), { version: "2.192.3", target: "opencode", files: [] });
    writeFile(path.join(root, "scripts", "ospec.js"), "// cli\n");
    const shim = path.join(root, "bin", process.platform === "win32" ? "ospec.cmd" : "ospec");
    writeFile(shim, "#!/bin/sh\n");
    if (process.platform !== "win32") fs.chmodSync(shim, 0o755);
    writeFile(path.join(root, "plugins", "ospec.js"), "export default { id: 'ospec' };\n");
    writeFile(path.join(root, "skills", "idd", "SKILL.md"), "---\nname: idd\ndescription: idd\n---\n");
  };

  // 1. Instalación anterior bajo XDG_CONFIG_HOME: sin AGENTS.md, solo instructions/*.md -> ERROR.
  const oldRoot = path.join(xdg, "opencode");
  seedCommon(oldRoot);
  writeFile(path.join(oldRoot, "instructions", "ospec-router.instructions.md"), "# router\n");
  writeFile(path.join(oldRoot, "opencode.json"), { instructions: ["instructions/*.md"] });

  const oldRes = await runDoctor({
    root: repo,
    home,
    env: { XDG_CONFIG_HOME: xdg },
    target: "opencode",
    spawn: () => ({ status: 1, stdout: "", stderr: "" }),
  });
  const oldRouter = oldRes.checks.find((c) => c.scope === "opencode" && c.id === "router");
  assert.equal(oldRouter?.status, "error", "la instalación anterior con instructions/*.md debe dar error");
  assert.equal(oldRes.exit_code, 1);

  // 2. Instalación nueva bajo OPENCODE_CONFIG_DIR (prevalece sobre XDG_CONFIG_HOME) -> OK.
  seedCommon(customDir);
  writeFile(path.join(customDir, "AGENTS.md"), `${ROUTER_BEGIN}\n# ospec-workflow\n${ROUTER_END}\n`);
  writeFile(path.join(customDir, "opencode.jsonc"), '{\n  // ok\n  "$schema": "https://opencode.ai/config.json",\n}\n');

  const newRes = await runDoctor({
    root: repo,
    home,
    env: { XDG_CONFIG_HOME: xdg, OPENCODE_CONFIG_DIR: customDir },
    target: "opencode",
    spawn: () => ({ status: 1, stdout: "", stderr: "" }),
  });
  const newRouter = newRes.checks.find((c) => c.scope === "opencode" && c.id === "router");
  assert.equal(newRouter?.status, "ok", "la instalación nueva en OPENCODE_CONFIG_DIR pasa el check router");

  // 3. Si queda instructions/*.md en opencode.jsonc junto al bloque de AGENTS.md -> ERROR.
  writeFile(path.join(customDir, "opencode.jsonc"), '{\n  "instructions": ["instructions/*.md"]\n}\n');
  const staleRes = await runDoctor({
    root: repo,
    home,
    env: { XDG_CONFIG_HOME: xdg, OPENCODE_CONFIG_DIR: customDir },
    target: "opencode",
    spawn: () => ({ status: 1, stdout: "", stderr: "" }),
  });
  const staleRouter = staleRes.checks.find((c) => c.scope === "opencode" && c.id === "router");
  assert.equal(staleRouter?.status, "error", "un instructions/*.md residual debe dar error");
});

test("OPENCODE_CONFIG_DIR y XDG_CONFIG_HOME en setup:opencode, detectEngram, mcp-prereqs y aviso de plugin global", (t) => {
  const box = mkBox(t);
  const source = path.join(box, "source");
  const home = path.join(box, "home");
  const xdg = path.join(box, "xdg");
  const customDir = path.join(box, "custom");
  const repo = path.join(box, "repo");
  fs.mkdirSync(source);
  fs.mkdirSync(home);
  fs.mkdirSync(repo);
  makeFakeBinary(source);

  // setup:opencode sin --dest usa XDG_CONFIG_HOME/opencode.
  assert.equal(runGlobalInstall(source, [], { homedir: () => home, env: { XDG_CONFIG_HOME: xdg } }), 0);
  assert.ok(fs.existsSync(path.join(xdg, "opencode", "AGENTS.md")), "instala en $XDG_CONFIG_HOME/opencode");

  // Con OPENCODE_CONFIG_DIR, prevalece sobre XDG_CONFIG_HOME.
  assert.equal(
    runGlobalInstall(source, [], { homedir: () => home, env: { XDG_CONFIG_HOME: xdg, OPENCODE_CONFIG_DIR: customDir } }),
    0,
  );
  assert.ok(fs.existsSync(path.join(customDir, "AGENTS.md")), "OPENCODE_CONFIG_DIR prevalece sobre XDG_CONFIG_HOME");

  // detectEngram lee mcp.servers.engram (V2) bajo OPENCODE_CONFIG_DIR.
  writeFile(path.join(customDir, "opencode.json"), {
    $schema: "https://opencode.ai/config.json",
    mcp: { servers: { engram: { type: "local", command: ["engram", "mcp"] } } },
  });
  writeFile(path.join(customDir, "plugins", "engram.ts"), "export default {};\n");
  const engram = detectEngram({
    target: "opencode",
    homedir: () => home,
    env: { XDG_CONFIG_HOME: xdg, OPENCODE_CONFIG_DIR: customDir },
    spawn: () => ({ status: 0, stdout: "engram 3.7.0\n", stderr: "" }),
    includeDoctor: false,
  });
  assert.equal(engram.mcp, "registered", "detectEngram reconoce mcp.servers.engram en V2 bajo OPENCODE_CONFIG_DIR");
  assert.equal(engram.protocol, "registered");

  // mcp-prereqs reconoce uvx bajo mcp.servers (V2).
  assert.deepEqual(
    commandNames({ mcp: { servers: { markitdown: { type: "local", command: ["uvx", "markitdown-mcp"] } } } }),
    ["uvx"],
  );

  // warnGlobalPluginShadow en install-target respeta OPENCODE_CONFIG_DIR.
  const stderr = [];
  const exitObj = { exitCode: 0 };
  installTarget(["opencode", repo, "--source", source, "--dry-run"], {
    runConfigure: (options) => runConfigure({ ...options, sourceDir: ROOT, validate: false }),
    homedir: () => home,
    env: { XDG_CONFIG_HOME: xdg, OPENCODE_CONFIG_DIR: customDir },
    stdout: { write() {} },
    stderr: { write: (chunk) => stderr.push(chunk) },
    exitCodeTarget: exitObj,
  });
  assert.equal(exitObj.exitCode, 0);
  assert.match(stderr.join(""), new RegExp(customDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "warnGlobalPluginShadow mira OPENCODE_CONFIG_DIR");
});

test("regenerar dist/opencode sobre un árbol anterior poda skills/ de la raíz y pasa validate-opencode", (t) => {
  const out = mkBox(t, "opencode-upgrade-dist-");
  writeFile(path.join(out, "skills", "idd", "SKILL.md"), "---\nname: idd\ndescription: legacy\n---\n");
  const result = runConfigure({ sourceDir: SOURCE_FIXTURE, target: "opencode", outDir: out, validate: true, withSdd: true });
  assert.equal(result.exitCode, 0, result.validation?.stderr || result.validation?.stdout || "");
  assert.equal(fs.existsSync(path.join(out, "skills")), false, "skills/ heredado debe podarse al regenerar");
  assert.ok(fs.existsSync(path.join(out, ".opencode", "skills")), ".opencode/skills/ debe generarse");
});
