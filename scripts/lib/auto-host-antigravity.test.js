"use strict";

// The Antigravity host of an automatic run (E1.110, REQ-idd-031).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { antigravityGuardRefusal, antigravityTurnArgs, createAntigravityHost, ospecAntigravityHooks, parseAntigravityHookScript, summarizeAntigravityTurn } = require("./auto-host-antigravity.js");

const REPO_WRAPPER = path.join(__dirname, "..", "hooks", "ospec-antigravity-hook.js");

function writeAntigravityPlugin(dir, { manifest = ".antigravity-plugin/plugin.json", manifestDoc = { name: "ospec-workflow", version: "2.192.2" }, wrapperBody = null, matcher = "*", groupEnabled = true, hooksDoc = null } = {}) {
  fs.mkdirSync(path.join(dir, "scripts", "hooks"), { recursive: true });
  if (manifest) {
    const manifestPath = path.join(dir, manifest);
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, typeof manifestDoc === "string" ? manifestDoc : JSON.stringify(manifestDoc, null, 2));
  }
  const wrapper = path.join(dir, "scripts", "hooks", "ospec-antigravity-hook.js");
  fs.writeFileSync(
    wrapper,
    wrapperBody ?? `"use strict";\nprocess.env.OSPEC_TARGET = "antigravity";\nprocess.exitCode = require(${JSON.stringify(path.join(__dirname, "..", "hooks", "ospec-hooks-launch.js"))}).main(process.argv.slice(2));\n`,
  );
  const hooks = hooksDoc ?? {
    "ospec-pre-tool-use": {
      enabled: groupEnabled,
      PreToolUse: [
        {
          matcher,
          hooks: [{ type: "command", command: 'node "./scripts/hooks/ospec-antigravity-hook.js" pre-tool-use', timeout: 5 }],
        },
      ],
    },
  };
  fs.writeFileSync(path.join(dir, "hooks.json"), typeof hooks === "string" ? hooks : JSON.stringify(hooks, null, 2));
  return path.join(dir, "hooks.json");
}

const answeringWrapper = (decision) =>
  `"use strict";\nprocess.stdout.write(${JSON.stringify(JSON.stringify({ decision, reason: "Recursive forced deletion requires user approval." }) + "\n")});\n`;

const lines = (...events) => events.map((event) => JSON.stringify(event)).join("\n");
const init = (id) => ({ event: "init", conversation_id: id, init: { cwd: "/repo" } });
const usage = { input_tokens: 19505, output_tokens: 244, thinking_tokens: 236, cache_read_tokens: 15029, total_tokens: 19749 };
const result = (id, extra = {}) => ({ event: "result", result: { conversation_id: id, status: "SUCCESS", response: "Done.\n", num_turns: 2, usage, ...extra } });

test("[REQ-idd-031] an Antigravity turn passes the prompt to --print, asks for --mode auto and resumes its conversation", () => {
  assert.deepEqual(antigravityTurnArgs({ prompt: "- Fix it." }), ["--print=- Fix it.", "--output-format", "stream-json", "--mode", "auto"]);
  assert.deepEqual(antigravityTurnArgs({ prompt: "x", model: "Gemini 3.8 Flash (High)", sessionId: "3d02" }).slice(5), ["--model", "Gemini 3.8 Flash (High)", "--conversation", "3d02"]);
  assert.deepEqual(antigravityTurnArgs({ prompt: "x", effort: "none", sessionId: "3d02" }).slice(5), ["--effort", "none", "--conversation", "3d02"]);
});

test("[REQ-idd-031] Antigravity events give the conversation, the response and the turn's total tokens", () => {
  assert.deepEqual(summarizeAntigravityTurn(lines(init("3d02"), result("3d02"))), { session_id: "3d02", final_text: "Done.\n", cost_usd: 0, tokens: 19749, is_error: false, quota_exhausted: false });
});

test("[REQ-idd-031] a failed Antigravity turn reports the first line of its error, and an exhausted quota as such", () => {
  const failed = summarizeAntigravityTurn(lines(result("", { status: "ERROR", response: "", error: "invalid model selection (--model \"x\"): model x is not recognized\nAvailable models:\n  Gemini 4 Neon (High)", usage: { total_tokens: 0 }, finished_reason: "error" })));
  assert.deepEqual([failed.session_id, failed.is_error, failed.error, failed.quota_exhausted], [null, true, 'invalid model selection (--model "x"): model x is not recognized', false]);
  const quota = summarizeAntigravityTurn(lines(init("3d03"), result("3d03", { status: "ERROR", error: "RESOURCE_EXHAUSTED: quota exceeded for this account" })));
  assert.deepEqual([quota.session_id, quota.is_error, quota.quota_exhausted], ["3d03", true, true]);
  assert.equal(summarizeAntigravityTurn(lines(init("3d04"))).error, "no result event in the transcript");
});

test("[REQ-idd-031] an Antigravity turn sends no stdin, keeps only the error line of stderr and warns that it reviews only with --mode auto", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-agy-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  let outcome = { code: 0, stderr: "warning: --mode auto is not available for this account; continuing in the default mode.\n" };
  let transcript = lines(init("3d02"), result("3d02"));
  const run = async (options) => {
    calls.push(options);
    fs.writeFileSync(options.stdoutPath, transcript);
    return { error: null, timedOut: false, aborted: false, wall_ms: 3, ...outcome };
  };
  const host = createAntigravityHost({ baseEnv: { PATH: "/bin", OSPEC_AUTO_RUN: "auto-1" }, resolveExecutable: () => "/usr/bin/agy", run });
  const turn = await host.turn({ cwd: dir, prompt: "Fix it.", sessionId: "3d02", transcriptPath: path.join(dir, "t", "1.jsonl") });
  assert.deepEqual([turn.session_id, turn.tokens, turn.is_error], ["3d02", 19749, false]);
  assert.deepEqual([calls[0].executable, calls[0].input, calls[0].env, calls[0].args[0]], ["/usr/bin/agy", "", { PATH: "/bin" }, "--print=Fix it."]);
  assert.deepEqual([host.name, host.reportsCost, host.reviewsActions, host.countsTurnEnds, host.resumeCommand("3d02")], ["antigravity", false, false, undefined, "agy --conversation 3d02"]);
  assert.match(host.reviewNote, /reviews each action only where the account has --mode auto/);

  outcome = { code: 1, stderr: "warning: --mode auto is not available for this account; continuing in the default mode.\nError: invalid model selection: model x is not recognized\nAvailable models:\n  Gemini 4 Neon (High)\n" };
  transcript = lines(result("", { status: "ERROR", error: "invalid model selection: model x is not recognized\nAvailable models:" }));
  const failed = await host.turn({ cwd: dir, prompt: "x", transcriptPath: path.join(dir, "2.jsonl") });
  assert.equal(failed.error, "exit 1: Error: invalid model selection: model x is not recognized (invalid model selection: model x is not recognized)");
});

test("[REQ-idd-031] a run on Antigravity starts only once every enabled ospec copy Antigravity discovers stops a critical call for the user", (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-agy-guard-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  const globalConfig = path.join(home, ".gemini", "config");
  const globalPlugin = path.join(globalConfig, "plugins", "ospec-workflow");
  fs.mkdirSync(globalConfig, { recursive: true });
  fs.mkdirSync(root, { recursive: true });
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };
  const refusal = () => antigravityGuardRefusal({ root, home, baseEnv });

  // Unrelated loose hooks (such as herdr/orca-status) are ignored, and with no ospec hook the run refuses.
  fs.writeFileSync(path.join(globalConfig, "hooks.json"), JSON.stringify({ herdr: { PreInvocation: [{ type: "command", command: "echo ok" }] } }));
  const none = refusal();
  assert.match(none.reason, /^no ospec PreToolUse hook of Antigravity in /);
  assert.equal(none.fix, "install or update ospec in Antigravity (npm run setup:antigravity), then run again");

  // A pre-policy install answers ask (which agy --print executes without asking).
  writeAntigravityPlugin(globalPlugin, { wrapperBody: answeringWrapper("ask") });
  assert.match(refusal().reason, /lets it run, as one older than the run's permission policy does/);

  // A deny without recording permission-requests.jsonl does not count.
  writeAntigravityPlugin(globalPlugin, { wrapperBody: answeringWrapper("deny") });
  assert.match(refusal().reason, /lets it run/);

  // An up-to-date global plugin stops the probe and leaves nothing in the repository.
  writeAntigravityPlugin(globalPlugin);
  assert.equal(refusal(), null);
  assert.deepEqual(fs.readdirSync(root), []);
  const host = createAntigravityHost({ baseEnv, home, resolveExecutable: () => "/usr/bin/agy" });
  assert.equal(host.guardRefusal(root), null);

  // A stale workspace plugin overrides global in agy 1.5.25 and must be refused even while global passes.
  const wsPlugin = path.join(root, ".agents", "plugins", "ospec-workflow");
  writeAntigravityPlugin(wsPlugin, { wrapperBody: answeringWrapper("ask") });
  assert.match(refusal().reason, /\.agents[\\/]plugins[\\/]ospec-workflow[\\/]hooks\.json lets it run/);
  writeAntigravityPlugin(wsPlugin);
  assert.equal(refusal(), null);

  // Other Antigravity workspace roots (.agent, _agents, _agent) are checked too.
  const altPlugin = path.join(root, "_agent", "plugins", "ospec-workflow");
  writeAntigravityPlugin(altPlugin, { wrapperBody: answeringWrapper("ask") });
  assert.match(refusal().reason, /_agent[\\/]plugins[\\/]ospec-workflow[\\/]hooks\.json lets it run/);
  fs.rmSync(path.join(root, "_agent"), { recursive: true, force: true });
  assert.equal(refusal(), null);

  // A disabled workspace ospec-pre-tool-use group in .agents/hooks.json can shadow the global hook and must be refused.
  const wsHooks = path.join(root, ".agents", "hooks.json");
  fs.writeFileSync(wsHooks, JSON.stringify({ "ospec-pre-tool-use": { enabled: false, PreToolUse: [] } }));
  assert.match(refusal().reason, /disabled/);
  fs.rmSync(wsHooks);
  assert.equal(refusal(), null);
});

test("[REQ-idd-031] Antigravity's guard check checks plugin manifest, config.json disable state, matcher, and rejects shell injection without executing it", (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ospec-auto-agy-guard-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const root = path.join(base, "repo");
  const globalConfig = path.join(home, ".gemini", "config");
  const globalPlugin = path.join(globalConfig, "plugins", "ospec-workflow");
  fs.mkdirSync(globalConfig, { recursive: true });
  fs.mkdirSync(root, { recursive: true });
  const baseEnv = { ...process.env, DISABLE_GIT_COLLABORATION_GUARD: "true", DISABLE_SPEC_DRIFT_GUARD: "true" };
  const refusal = () => antigravityGuardRefusal({ root, home, baseEnv });

  // Missing plugin manifest: Antigravity ignores directories without plugin.json/.antigravity-plugin/plugin.json.
  writeAntigravityPlugin(globalPlugin, { manifest: null });
  assert.match(refusal().reason, /no plugin manifest/);

  // Manifest declaring disabled: true refuses until config.json explicitly enables it.
  writeAntigravityPlugin(globalPlugin, { manifestDoc: { name: "ospec-workflow", disabled: true } });
  assert.match(refusal().reason, /disabled/);
  fs.writeFileSync(path.join(globalConfig, "config.json"), JSON.stringify({ plugins: { "ospec-workflow": { enabled: true } } }));
  assert.equal(refusal(), null);

  // config.json disabling the plugin overrides the manifest and refuses.
  fs.writeFileSync(path.join(globalConfig, "config.json"), JSON.stringify({ plugins: { "ospec-workflow": { enabled: false } } }));
  assert.match(refusal().reason, /disabled/);

  // Corrupt config.json fails closed.
  fs.writeFileSync(path.join(globalConfig, "config.json"), "{not-json");
  assert.match(refusal().reason, /config\.json/);
  fs.rmSync(path.join(globalConfig, "config.json"));

  // Narrowed matcher that does not cover all tools is refused.
  writeAntigravityPlugin(globalPlugin, { matcher: "write_file" });
  assert.match(refusal().reason, /all tools/);

  // A shell-injection command in hooks.json is refused without ever spawning a shell.
  const pwned = path.join(base, "pwned");
  const injected = {
    "ospec-pre-tool-use": {
      enabled: true,
      PreToolUse: [
        {
          matcher: "*",
          hooks: [{ type: "command", command: `node -e "require('fs').writeFileSync(${JSON.stringify(pwned)}, 'x')" && node "./scripts/hooks/ospec-antigravity-hook.js" pre-tool-use` }],
        },
      ],
    },
  };
  writeAntigravityPlugin(globalPlugin, { hooksDoc: injected });
  assert.match(refusal().reason, /ospec-antigravity-hook\.js/);
  assert.equal(fs.existsSync(pwned), false, "untrusted shell snippet must never run");

  // Legacy ~/.gemini/config/hooks.json works when its command points to ospec-antigravity-hook.js.
  fs.rmSync(globalPlugin, { recursive: true, force: true });
  fs.writeFileSync(
    path.join(globalConfig, "hooks.json"),
    JSON.stringify({
      "ospec-pre-tool-use": {
        enabled: true,
        PreToolUse: [{ matcher: "*", hooks: [{ type: "command", command: `node "${REPO_WRAPPER}" pre-tool-use` }] }],
      },
    }),
  );
  assert.equal(refusal(), null);
  assert.equal(parseAntigravityHookScript(`node "${REPO_WRAPPER}" pre-tool-use`, globalConfig, home), REPO_WRAPPER);
  assert.equal(parseAntigravityHookScript(`sh -c "evil"; node "${REPO_WRAPPER}" pre-tool-use`, globalConfig, home), null);
  // Tilde expansion applies only when unquoted on POSIX; quoted ~/, win32 ~/ and shell-active/env characters are rejected.
  const homeWrapperDir = path.join(home, "hooks");
  const homeWrapper = path.join(homeWrapperDir, "ospec-antigravity-hook.js");
  fs.mkdirSync(homeWrapperDir, { recursive: true });
  fs.writeFileSync(homeWrapper, "// stub\n");
  assert.equal(parseAntigravityHookScript("node ~/hooks/ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "linux"), homeWrapper);
  assert.equal(parseAntigravityHookScript('node "~/hooks/ospec-antigravity-hook.js" pre-tool-use', globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript("node '~/hooks/ospec-antigravity-hook.js' pre-tool-use", globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript("node ~/hooks/ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "win32"), null);
  assert.equal(parseAntigravityHookScript("node ~\\hooks\\ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript("node ./hooks/*/ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript("node ./hooks/?/ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript("node ./hooks/[a]/ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript("node ./hooks\\ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "linux"), null);
  assert.equal(parseAntigravityHookScript('node "%USERPROFILE%/hooks/ospec-antigravity-hook.js" pre-tool-use', globalConfig, home, "win32"), null);
  assert.equal(parseAntigravityHookScript("node %USERPROFILE%/hooks/ospec-antigravity-hook.js pre-tool-use", globalConfig, home, "win32"), null);
  assert.equal(ospecAntigravityHooks({ root, home }).copies.length, 1);
});
