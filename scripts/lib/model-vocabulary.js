"use strict";

// The model vocabulary of each host (E1.156, ADR 0017): the one place where
// ospec names what a host takes besides free text. ospec knows roles, not
// models (E4.12): a tier gets its model from the user's map or from a host
// alias in models.yaml. A name this data does not know never blocks: the
// generator leaves out a model it cannot write, so the agent uses the session
// model, and `ospec doctor` warns with the fix. The generator, the validators,
// the installers, the doctor and `ospec auto` read it, so it ships in the
// runtime: it requires nothing outside Node.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const SESSION_TIER = "session";
const KNOWN_TIERS = Object.freeze(["premium", "default", "cheap", SESSION_TIER]);
const LIST_TIMEOUT_MS = 30000;
const LIST_MAX_BUFFER = 16 * 1024 * 1024;
// A line of a host's list is a model only as `<provider>/<model>`, without
// spaces; the model may hold more `/` (OpenRouter's), the provider may not.
const MODEL_LINE = /^[^/\s]+\/\S+$/;

// Per host, only what it has:
// - efforts: the levels its CLI takes for a run's effort (`ospec auto
//   --effort`); a host without them carries the effort in the model's name.
// - aliases: the model aliases the host resolves itself, as known today.
// - aliasShape: the form a model must have to be written; any other value
//   leaves `model` out. sessionAlias is the alias that means "the session's".
// - list: the command that prints the models the host has today, one per
//   line, changing no host configuration and leaving no process behind, and
//   the command that adds a provider to it (login); variant is what separates
//   a model from its variant there.
// - agentEffortField: the frontmatter/TOML field the host uses for an agent's
//   reasoning effort, when it has one (E1.171, E1.172); absent where the host
//   only inherits or takes effort outside the agent definition.
// - staticOverridesLaunch: true when a static model/effort field in the agent
//   definition overrides parameters passed at subagent launch (antigravity,
//   codex), so explicit --model / --profile fix a ceiling as well as a floor.
const VOCABULARY = Object.freeze({
  // The levels `claude --help` lists for --effort.
  claude: Object.freeze({ efforts: Object.freeze(["low", "medium", "high", "xhigh", "max"]), agentEffortField: "effort" }),
  // The model_reasoning_effort levels of Codex's configuration reference,
  // which depend on the model and the client.
  codex: Object.freeze({
    efforts: Object.freeze(["minimal", "low", "medium", "high", "xhigh", "max", "ultra"]),
    // JSON for marketplace role dispatch only. The installer and doctor
    // use 'list' for hosts with provider/model lines.
    roleCatalogArgs: Object.freeze(["debug", "models"]),
    agentEffortField: "model_reasoning_effort",
    staticOverridesLaunch: true,
  }),
  // `--standalone` serves the command from a private server that ends with
  // it; plain `opencode models` starts OpenCode's background service, which
  // outlives it. Like any OpenCode command it writes OpenCode's own data.
  opencode: Object.freeze({ list: Object.freeze({ bin: "opencode", args: Object.freeze(["models", "--standalone"]), login: "opencode auth login" }), variant: "#", agentEffortField: "variant" }),
  cursor: Object.freeze({}),
  vscode: Object.freeze({}),
  // The levels `copilot --help` lists for --reasoning-effort; `copilot help
  // agents` (1.0.125) documents `reasoning-effort` in agent frontmatter.
  "github-copilot": Object.freeze({
    efforts: Object.freeze(["none", "minimal", "low", "medium", "high", "xhigh", "max"]),
    agentEffortField: "reasoning-effort",
  }),
  // Its loader skips an agent with a concrete model ID, so only an alias is
  // written; the levels are those `agy --help` lists for --effort. Static
  // `model:` in frontmatter overrides `invoke_subagent.Model`.
  antigravity: Object.freeze({
    efforts: Object.freeze(["none", "low", "medium", "high", "xhigh", "max"]),
    aliases: Object.freeze(["pro", "inherit", "flash", "flash_lite"]),
    aliasShape: /^[a-z]+(?:_[a-z]+)*$/,
    sessionAlias: "inherit",
    staticOverridesLaunch: true,
  }),
});
const NONE = Object.freeze({});

function modelVocabulary(host) {
  return Object.prototype.hasOwnProperty.call(VOCABULARY, host) ? VOCABULARY[host] : NONE;
}

// How a host's model is stored and compared: trimmed, and in lowercase on a
// host whose models are aliases.
function normalizeModel(host, value) {
  const trimmed = String(value).trim();
  return modelVocabulary(host).aliasShape ? trimmed.toLowerCase() : trimmed;
}

// The model the generator writes, or null to leave `model` out so the agent
// uses the session model: the session alias, or a value without the form of
// an alias on a host that takes only aliases.
function writableModel(host, value) {
  const vocabulary = modelVocabulary(host);
  const model = normalizeModel(host, value);
  if (!model) return null;
  if (!vocabulary.aliasShape) return model;
  return model === vocabulary.sessionAlias || !vocabulary.aliasShape.test(model) ? null : model;
}

// Whether a host that names its aliases knows this one; null when it names none.
function knownAlias(host, value) {
  const { aliases } = modelVocabulary(host);
  return aliases ? aliases.includes(normalizeModel(host, value)) : null;
}

// Resolves a command on the PATH of `env` as the platform would, so a test can
// put a fake executable first. On Windows an npm `.cmd` shim is found but
// cannot be run without a shell.
function findExecutable(bin, { env, platform }) {
  const windows = platform === "win32";
  const dirs = String(env.PATH || env.Path || "").split(windows ? ";" : ":").filter(Boolean);
  const extensions = windows ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of dirs) {
    for (const extension of extensions) {
      const file = path.join(dir, bin + extension);
      try {
        if (fs.statSync(file).isFile()) return file;
      } catch {
        // not in this directory
      }
    }
  }
  return null;
}

function defaultSpawn(bin, args, options) {
  return spawnSync(bin, args, { encoding: "utf8", shell: false, windowsHide: true, ...options });
}

// The models a host lists today: `{ models }` with each `<provider>/<model>`
// line of its list command, or `{ unavailable }` saying why there is no list
// (the host cannot list, its CLI is missing, is a Windows shim, fails, runs
// out of time or prints no such line).
function listHostModels(host, { env = process.env, platform = process.platform, spawn = defaultSpawn, timeoutMs = LIST_TIMEOUT_MS } = {}) {
  const { list } = modelVocabulary(host);
  if (!list) return { unavailable: "the host does not list its models from its CLI" };
  const command = `\`${[list.bin, ...list.args].join(" ")}\``;
  const bin = findExecutable(list.bin, { env, platform });
  if (!bin) return { unavailable: `${command} cannot run: ${list.bin} is not on the PATH` };
  if (platform === "win32" && /\.(?:cmd|bat)$/i.test(bin)) return { unavailable: `${command} cannot run: ${bin} is a shell shim, which ospec does not start without a shell` };
  const result = spawn(bin, [...list.args], { env, timeout: timeoutMs, killSignal: "SIGKILL", maxBuffer: LIST_MAX_BUFFER, windowsHide: true }) || {};
  if (result.error) {
    const timedOut = result.error.code === "ETIMEDOUT";
    return { unavailable: timedOut ? `${command} did not answer in ${Math.round(timeoutMs / 1000)} s` : `${command} failed: ${result.error.code || result.error.message}` };
  }
  if (result.signal) return { unavailable: `${command} was stopped by ${result.signal}` };
  if (result.status !== 0) return { unavailable: `${command} exited with ${result.status}` };
  const models = String(result.stdout || "").split(/\r?\n/).map((line) => line.trim()).filter((line) => MODEL_LINE.test(line));
  if (!models.length) return { unavailable: `${command} listed no models` };
  return { models };
}

// Each assigned tier against a host's list: the name is compared as written,
// case-sensitive, and only the part before the variant, which the list omits.
// The list names only the providers the user has configured (before
// `opencode auth login`, only the free ones), so a model is judged only when
// its provider, the part before its first `/` or the whole name without one,
// has a model in the list.
function compareEntriesWithList(host, entries, models) {
  const { variant } = modelVocabulary(host);
  const listed = new Set(models);
  const providers = new Set(models.map(providerOf));
  return entries.filter(([, model]) => typeof model === "string" && model).map(([key, model]) => {
    const base = variant ? model.split(variant)[0] : model;
    const provider = providerOf(base);
    return { key, model, provider, judged: providers.has(provider), listed: listed.has(base) };
  });
}

function compareWithList(host, assigned, models) {
  return compareEntriesWithList(host, KNOWN_TIERS.map((tier) => [tier, assigned?.[tier]]), models)
    .map(({ key: tier, ...rest }) => ({ tier, ...rest }));
}

function providerOf(model) {
  return model.split("/")[0];
}

// The tiers whose model the list lacks while it names its provider.
function unlistedModels(host, assigned, models) {
  return compareWithList(host, assigned, models).filter((entry) => entry.judged && !entry.listed).map(({ tier, model }) => ({ tier, model }));
}

// The tiers whose provider has no model in the list, so the list says nothing of them.
function unlistedProviders(host, assigned, models) {
  return compareWithList(host, assigned, models).filter((entry) => !entry.judged).map(({ tier, model, provider }) => ({ tier, model, provider }));
}

module.exports = {
  KNOWN_TIERS,
  SESSION_TIER,
  compareEntriesWithList,
  knownAlias,
  listHostModels,
  modelVocabulary,
  normalizeModel,
  unlistedModels,
  unlistedProviders,
  writableModel,
};
