"use strict";

// Pure transform: reshapes the canonical VS Code-format plugin source into a
// target-native file collection. NO filesystem, network, or process side
// effects; the input `files` is never mutated. All IO lives in
// scripts/configure/cli.js. Composes the per-concern transforms below, driven
// entirely by the declarative target profile. See design.md / specs/target-generator.

const { parse, serialize, getField, stripKeys, setScalar, setArray, setBlockMap } = require("./frontmatter.js");
const { resolveModel, OMIT } = require("./model-resolver.js");
const { embedAgentReferences } = require("./agent-embed.js");
const { ruleScope } = require("./rule-scope.js");
const { isExtraSkillPath, isSddPackagePath } = require("./skill-extras.js");

// A file collection is an array of { path, content:string }.

function transform({ files: sourceFiles, profile, models, withExtras = false, withSdd = false } = {}) {
  if (!Array.isArray(sourceFiles)) {
    throw new TypeError("files must be an array of { path, content }");
  }
  if (!profile || typeof profile !== "object") {
    throw new TypeError("profile must be a non-null object");
  }
  // The optional extras (E0.3 b2) and SDD (E1.6 d2) packages ship only on request.
  const shipped = sourceFiles.filter((file) => (withExtras || !isExtraSkillPath(file.path)) && (withSdd || !isSddPackagePath(file.path)));
  const files = resolveIddProtocol(resolveOrchestratorEntry(shipped, profile), profile);
  // The inline strategy folds every non-global rule into the orchestrator
  // (Claude, Codex); scoped ones carry only the orchestrator-scoped rules, raw.
  const rulesContent = isScopedStrategy(profile.rules && profile.rules.strategy)
    ? collectOrchestratorRules(files, profile)
    : collectRules(files, profile);
  // Worker agents embed the skill files they read (E0.1), resolved against
  // the canonical source tree; LF-normalized so CRLF checkouts emit the same.
  const sources = new Map(files.map((file) => [file.path, String(file.content).replace(/\r\n/g, "\n")]));
  const out = [];

  for (const file of files) {
    const handled = handleFile(file, profile, models, rulesContent, sources, withSdd);
    if (handled === null) {
      continue; // dropped (e.g. rules inlined elsewhere, or folded into the global rules file)
    }
    out.push(resolveRuntimeDir(handled, profile));
  }

  // Files synthesized from collected source data (not 1:1 with any input): the
  // opencode.json config (schema + mcp + instructions), the plugin shim, and
  // the global rules file (Claude's CLAUDE.md, Codex's AGENTS.md; E0.4).
  for (const synthesized of synthesizeFiles(files, profile)) {
    out.push(synthesized);
  }

  // Sort by path so the output is deterministic regardless of the input's
  // filesystem-dependent read order (stable across OSes and CI runners).
  out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  return { files: out };
}

function handleFile(file, profile, models, rulesContent, sources, withSdd) {
  const { path } = file;

  if (profile.manifest && path === profile.manifest.location) {
    return reshapeManifest(file, profile);
  }

  if (isDropped(path, profile)) {
    return null; // artifact the target does not consume (e.g. plugin manifest/hooks)
  }

  if (profile.hooks && profile.hooks.shape === "nested" && path === (profile.hooks.location || "hooks/hooks.json")) {
    return nestHooks(file);
  }

  if (profile.hooks && profile.hooks.omitEvents && path === (profile.hooks.location || "hooks/hooks.json")) {
    return omitHookEvents(file, profile);
  }

  if (profile.hooks && profile.hooks.format === "copilot" && path === (profile.hooks.source || "hooks/hooks.json")) {
    return copilotHooks(file, profile);
  }

  if (profile.hooks && profile.hooks.format === "codex" && path === (profile.hooks.source || "hooks/hooks.json")) {
    return codexHooks(file, profile);
  }

  if (profile.hooks && profile.hooks.format === "cursor" && path === (profile.hooks.source || "hooks/hooks.json")) {
    return cursorHooks(file, profile);
  }

  if (profile.hooks && profile.hooks.format === "antigravity" && path === (profile.hooks.source || "hooks/hooks.json")) {
    return antigravityHooks(file, profile);
  }

  if (isRulesFile(path)) {
    if (profile.rules && isInlineStrategy(profile.rules.strategy)) {
      return null; // content folded into the orchestrator agent/skill
    }
    if (profile.rules && isScopedStrategy(profile.rules.strategy) && rulePlacement(file, profile) !== "file") {
      return null; // embedded in the orchestrator agent, or not loaded at all (E0.2)
    }
    if (profile.rules && profile.rules.strategy === "to-instructions") {
      return toInstructionFile(file, profile);
    }
    if (profile.rules && profile.rules.strategy === "to-instructions-config") {
      return toInstructionConfigFile(file, profile);
    }
    if (profile.rules && profile.rules.strategy === "to-mdc") {
      return toMdcFile(file, profile);
    }
    return { path, content: file.content };
  }

  if (isAgent(path, profile)) {
    if (profile.orchestrator && profile.orchestrator.emitAs === "skill" && agentBaseName(path, profile) === profile.orchestrator.agent) {
      return emitOrchestratorSkill(file, profile, rulesContent);
    }
    let content = embedAgentReferences({ agentPath: path, content: sources.get(path), sources, withSdd });
    if (agentBaseName(path, profile) === orchestratorAgent(profile)) {
      if (rulesContent && isScopedStrategy(profile.rules.strategy)) {
        content = content.replace(/\s*$/, "") + "\n\n" + rulesContent + "\n";
      }
      content = pointSharedRefsAtInstall(content, profile);
    }
    const selfContained = { path, content };
    if (profile.agentFile.format === "toml") {
      return handleAgentToml(selfContained, profile, models);
    }
    return handleAgent(selfContained, profile, models);
  }

  if (isCommand(path, profile)) {
    if (profile.commandFile.format === "skill") {
      return handleCommandSkill(file, profile, sources);
    }
    return handleCommand(file, profile);
  }

  // .mcp.json for profiles with MCP placeholder normalization enabled.
  // Must sit before passthrough so profiles without mcpPlaceholders fall through.
  if (profile.mcpPlaceholders && path === ".mcp.json") {
    return normalizeMcpPlaceholders(file);
  }

  // Passthrough (skills, shared docs). Tool names are still substituted so no
  // foreign namespace survives anywhere in the generated tree.
  const outPath = profile.skillDir && path.startsWith("skills/")
    ? remapDir(path, "skills/", profile.skillDir)
    : path;
  if (path.endsWith(".md")) {
    if (profile.skillFrontmatter && isSkillFile(path)) {
      const handled = handleSkill(file, profile);
      return { ...handled, path: outPath };
    }
    let content = file.content;
    if (profile.toolMap) {
      content = substituteProse(content, profile.toolMap);
    }
    content = substituteAgentNames(content, profile);
    return { path: outPath, content };
  }
  return { path: outPath, content: file.content };
}

// --- dispatch helpers ------------------------------------------------------

function isInlineStrategy(strategy) {
  return strategy === "inline-into-orchestrator";
}

// Strategies that emit one native rule file per source rule, keeping the
// scope the source declares (E0.2, rule-scope.js).
function isScopedStrategy(strategy) {
  return strategy === "to-mdc" || strategy === "to-instructions" || strategy === "to-instructions-config";
}

function orchestratorAgent(profile) {
  return (profile.orchestrator && profile.orchestrator.agent) || "sdd-orchestrator";
}

// Where a scoped strategy puts a rule: its own native file, the orchestrator
// agent, or nowhere. OpenCode has no path scope: an always-active path rule
// joins the orchestrator and a conditional one is not loaded, as on Claude
// (apply and verify embed the Strict TDD modules themselves).
function rulePlacement(file, profile) {
  const scope = ruleScope(parse(file.content).frontmatter);
  if (scope.kind === "orchestrator") return "orchestrator";
  if (scope.kind === "path" && profile.rules.strategy === "to-instructions-config") {
    return scope.conditional ? "none" : "orchestrator";
  }
  return "file";
}

// The router (E0.4) names the host's own way into SDD: a skill where the
// orchestrator is one, otherwise its agent (renamed where the host renames it).
const ORCHESTRATOR_ENTRY = "{{orchestrator-entry}}";

function resolveOrchestratorEntry(files, profile) {
  const entry = (profile.orchestrator && profile.orchestrator.entry) || `agent \`${orchestratorAgent(profile)}\``;
  return files.map((file) =>
    isRulesFile(file.path) && String(file.content).includes(ORCHESTRATOR_ENTRY)
      ? { ...file, content: String(file.content).split(ORCHESTRATOR_ENTRY).join(entry) }
      : file,
  );
}

// E1.6 (a): the router names the host's way into the IDD protocol, the `idd`
// skill, and the protocol names the installed `ospec` CLI: through a host
// substitution where the profile names one (Claude's ${CLAUDE_SKILL_DIR}),
// otherwise through a marker each installer renders to the directory that
// holds the runtime `scripts/` (scripts/configure/shared-dir.js). E1.45: it
// names the shim in `bin/` beside it, one word in any shell.
const IDD_ENTRY = "{{idd-entry}}";
// The router also names the host's way into the mode-independent foundation
// skill, which a new project runs before its first IDD change.
const FOUNDATION_ENTRY = "{{foundation-entry}}";
const OSPEC_CLI = "{{ospec-cli}}";
// Keep the chat-only instruction unless the profile supplies a gate channel.
const IDD_QUESTIONS = /\{\{idd-questions\}\}([\s\S]*?)\{\{\/idd-questions\}\}/;
const IDD_NATIVE_ANSWERS = /^\{\{idd-native-answers\}\}\r?\n([\s\S]*?)^\{\{\/idd-native-answers\}\}\r?\n/m;
const RUNTIME_DIR_MARKER = "__OSPEC_RUNTIME_DIR__";

function resolveIddProtocol(files, profile) {
  const idd = profile.idd || {};
  const entry = idd.entry || "skill `idd`";
  const foundationEntry = (profile.foundation && profile.foundation.entry) || "skill `foundation`";
  const cli = idd.ospecCli || `${RUNTIME_DIR_MARKER}/bin/ospec`;
  return files.map((file) => {
    const content = String(file.content);
    if (isRulesFile(file.path) && (content.includes(IDD_ENTRY) || content.includes(FOUNDATION_ENTRY))) {
      return { ...file, content: content.split(IDD_ENTRY).join(entry).split(FOUNDATION_ENTRY).join(foundationEntry) };
    }
    if (file.path.startsWith("skills/") && content.includes(OSPEC_CLI)) {
      const body = content.replace(IDD_QUESTIONS, (_, fallback) =>
        idd.questions ? idd.questions.join(fallback.includes("\r\n") ? "\r\n" : "\n") : fallback);
      return { ...file, content: body.split(OSPEC_CLI).join(cli) };
    }
    if (file.path === "skills/idd/references/approvals.md") {
      return { ...file, content: content.replace(IDD_NATIVE_ANSWERS, idd.questions ? "$1" : "") };
    }
    return file;
  });
}

// PR4c: the SDD prose runs the installed runtime, never a project-relative
// `scripts/`, which a global install and the Claude plugin keep outside the
// project. `{{ospec-runtime}}` names its directory: through a host
// substitution where the profile names one (Claude's ${CLAUDE_PLUGIN_ROOT}),
// otherwise through the marker each installer renders. Resolved on the
// emitted files, after the agents embed what they read: a host that
// substitutes only in the bodies it loads (`runtime.loadedBodies`) gets
// `runtime.readToken` in the files it only reads, and the orchestrator's
// `{{ospec-runtime-legend}}` line defines that token; elsewhere the line goes.
const OSPEC_RUNTIME = "{{ospec-runtime}}";
const OSPEC_RUNTIME_LEGEND = /^\{\{ospec-runtime-legend\}\}\r?\n/gm;

function resolveRuntimeDir(file, profile) {
  const content = file.content;
  if (typeof content !== "string" || !content.includes("{{ospec-runtime")) return file;
  const runtime = profile.runtime || {};
  const dir = runtime.dir || RUNTIME_DIR_MARKER;
  const loaded = !runtime.readToken || (runtime.loadedBodies || []).some((pattern) => pattern.test(file.path));
  const legend = runtime.readToken
    ? `\`${runtime.readToken}\`, in the handlers and references you read, is \`${dir}\`: the directory that holds the installed runtime \`scripts/\`.\n`
    : "";
  return {
    ...file,
    content: content.replace(OSPEC_RUNTIME_LEGEND, () => legend).split(OSPEC_RUNTIME).join(loaded ? dir : runtime.readToken),
  };
}

// The orchestrator reads its `_shared` handlers on demand (E0.4 b), and a
// consumer project has no `skills/_shared/`. Each reference is pointed at the
// installed copy: through a host substitution where the profile names one
// (Claude's ${CLAUDE_SKILL_DIR}), otherwise through a marker that the
// installer renders to the real directory (scripts/configure/shared-dir.js).
const SHARED_DIR_MARKER = "__OSPEC_SHARED_DIR__";
const SHARED_REF = /(?<![A-Za-z0-9_./-])(?:skills\/_shared\/|_shared\/(?=[A-Za-z0-9][A-Za-z0-9._-]*\.md))/g;

function pointSharedRefsAtInstall(content, profile) {
  const sharedDir = (profile.orchestrator && profile.orchestrator.sharedDir) || SHARED_DIR_MARKER;
  return String(content).replace(SHARED_REF, `${sharedDir}/`);
}

// A toolMap entry MAY be a degradation marker instead of a literal tool
// name/array: { degrade: "<fallback prose>" }. Declared for abstract tool
// names with no equivalent on a target (e.g. codex has no ask-tool).
function isDegradeMarker(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) && typeof value.degrade === "string";
}

function isDropped(path, profile) {
  return Array.isArray(profile.drop) && profile.drop.some((prefix) => path === prefix || path.startsWith(prefix));
}

function isRulesFile(path) {
  return path.startsWith("rules/");
}

// Remap a category path onto a target directory, e.g.
// remapDir("agents/sdd-apply.agent.md", "agents/", ".github/agents") ->
// ".github/agents/sdd-apply.agent.md".
function remapDir(path, sourcePrefix, targetDir) {
  return `${targetDir}/${path.slice(sourcePrefix.length)}`;
}

function isAgent(path, profile) {
  return path.startsWith("agents/") && path.endsWith(profile.agentFile.from);
}

function isCommand(path, profile) {
  return path.startsWith("commands/") && path.endsWith(profile.commandFile.from);
}

function isSkillFile(path) {
  return path.startsWith("skills/") && path.endsWith("/SKILL.md");
}

function agentBaseName(path, profile) {
  return path.slice("agents/".length, path.length - profile.agentFile.from.length);
}

function renameExtension(path, { from, to }) {
  return from === to ? path : path.slice(0, path.length - from.length) + to;
}

// Parse a tracked { path, content } file as JSON, attaching the source path to
// any syntax error so a malformed config names the offending file instead of
// aborting the whole transform with an opaque SyntaxError.
function parseJsonFile(file) {
  let obj;
  try {
    obj = JSON.parse(file.content);
  } catch (err) {
    throw new Error(`${file.path}: invalid JSON: ${err.message}`);
  }
  if (obj === null || typeof obj !== "object") {
    throw new Error(`${file.path}: JSON content must be a non-null object`);
  }
  return obj;
}

// --- manifest --------------------------------------------------------------

// ADR-001 / REQ-generator-004: rewrite a manifest component path (e.g.
// "skills/", ".mcp.json", "hooks/hooks.json") into a safe "./"-relative form.
// Rejects any ".." traversal segment or absolute filesystem path (POSIX
// leading "/" or a Windows drive letter like "C:\").
function toSafeRelativePath(file, key, value) {
  if (value.startsWith("./")) {
    return value;
  }
  const segments = value.split(/[\\/]/);
  if (segments.includes("..")) {
    throw new Error(`${file.path}: manifest field "${key}" must not contain a ".." traversal segment: ${value}`);
  }
  if (value.startsWith("/") || value.startsWith("\\") || /^[a-zA-Z]:[\\/]/.test(value)) {
    throw new Error(`${file.path}: manifest field "${key}" must be a relative path, not absolute: ${value}`);
  }
  return `./${value}`;
}

function reshapeManifest(file, profile) {
  const obj = parseJsonFile(file);
  const {
    omitFields = [],
    dropFields = [],
    keepFields,
    extraFields,
    relativePathFields = [],
    outLocation,
    interface: iface,
  } = profile.manifest;

  // Allowlist + rename branch (codex/antigravity): keep only the declared keys,
  // merge optional static fields, inject an optional `interface` block, and
  // write to a renamed output path.
  if (Array.isArray(keepFields)) {
    const kept = {};
    for (const key of keepFields) {
      if (key in obj) {
        kept[key] = obj[key];
      }
    }
    for (const key of relativePathFields) {
      if (typeof kept[key] === "string") {
        kept[key] = toSafeRelativePath(file, key, kept[key]);
      }
    }
    if (extraFields && typeof extraFields === "object") {
      Object.assign(kept, extraFields);
    }
    if (iface) {
      kept.interface = iface;
    }
    return { path: outLocation || file.path, content: JSON.stringify(kept, null, 2) + "\n" };
  }

  for (const key of omitFields) {
    if (typeof obj[key] === "string") {
      delete obj[key];
    }
  }
  for (const key of dropFields) {
    delete obj[key];
  }

  return { path: file.path, content: JSON.stringify(obj, null, 2) };
}

// --- hooks -----------------------------------------------------------------

// Claude Code rewrites tool output from PostToolUse (E1.27), so its PreToolUse
// learns that a non-shell read of a secret reaches the model redacted. Its
// SessionStart also keeps the Claude Code router (claude-router): VS Code runs
// the same launcher with no router of its own, so only this build passes it.
// Its PreCompact prints instructions for the compaction summary, which only
// Claude Code reads from plain text; VS Code runs it unflagged.
const CLAUDE_HOOK_FLAGS = {
  PreToolUse: [/ pre-tool-use$/, " pre-tool-use --output-redaction"],
  SessionStart: [/ session-start$/, " session-start --claude-router"],
  PreCompact: [/ pre-compact$/, " pre-compact --summary-instructions"],
};

function withClaudeFlags(event, entry) {
  const flag = CLAUDE_HOOK_FLAGS[event];
  if (!flag || !entry || typeof entry.command !== "string") {
    return entry;
  }
  return { ...entry, command: entry.command.replace(flag[0], flag[1]), ...(event === "PreToolUse" ? { onFailure: "block" } : {}) };
}

function nestHooks(file) {
  const obj = parseJsonFile(file);
  const events = obj.hooks || {};
  const nested = {};

  for (const [event, entries] of Object.entries(events)) {
    nested[event] = [{ hooks: entries.map((entry) => withClaudeFlags(event, entry)) }];
  }

  return { path: file.path, content: JSON.stringify({ ...obj, hooks: nested }, null, 2) };
}

// E1.51: the hosts without a marker of their own name themselves on the
// events whose answer they read in their own shape (ospec-hooks-launch.js).
const HOST_FLAG_EVENTS = new Set(["SessionStart", "Stop"]);

function withHostFlag(event, command, profile) {
  const host = profile.hooks.hostFlag;
  return host && HOST_FLAG_EVENTS.has(event) && typeof command === "string" ? `${command} --host ${host}` : command;
}

// Flat hooks without the events the host would misread (VS Code runs
// PostToolUse but ignores a rewritten output, so it would only inject the
// "redacted" note over the original).
function omitHookEvents(file, profile) {
  const obj = parseJsonFile(file);
  const hooks = {};
  for (const [event, entries] of Object.entries(obj.hooks || {})) {
    if (profile.hooks.omitEvents.includes(event)) continue;
    hooks[event] = entries.map((entry) => (entry && typeof entry === "object" ? { ...entry, command: withHostFlag(event, entry.command, profile) } : entry));
  }
  return { path: file.path, content: JSON.stringify({ ...obj, hooks }, null, 2) };
}

// Reshape the source hooks into GitHub Copilot CLI's project-hook schema at
// .github/hooks/hooks.json: { version, hooks: { <camelCaseEvent>: [ { type,
// bash, powershell, timeoutSec } ] } }. Events without a Copilot equivalent are
// dropped; the plugin-root path variable is stripped to a repo-relative command.
function copilotHooks(file, profile) {
  const obj = parseJsonFile(file);
  const events = obj.hooks || {};
  const eventMap = profile.hooks.eventMap || {};
  const stripVar = profile.hooks.stripPathVar;
  const out = {};

  for (const [event, entries] of Object.entries(events)) {
    const mapped = eventMap[event];
    if (!mapped) {
      continue; // no Copilot equivalent (e.g. PreCompact)
    }
    out[mapped] = entries.map((entry) => {
      const command = withHostFlag(event, stripVar ? entry.command.split(stripVar).join("") : entry.command, profile);
      const hook = { type: "command", bash: command, powershell: command };
      if (entry.timeout !== undefined) {
        hook.timeoutSec = entry.timeout;
      }
      return hook;
    });
  }

  return { path: profile.hooks.location, content: JSON.stringify({ version: 1, hooks: out }, null, 2) };
}

function validateHooksObject(file, hooks) {
  if (!hooks || typeof hooks !== "object" || Array.isArray(hooks)) {
    throw new Error(`${file.path}: hooks must be a non-null object`);
  }
}

function validateHookEntries(file, event, entries) {
  if (!Array.isArray(entries)) {
    throw new Error(`${file.path}: hooks.${event} must be an array`);
  }
}

function rewriteCodexCommand(file, event, index, entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new Error(`${file.path}: hooks.${event}[${index}] must be an object`);
  }
  if (typeof entry.command !== "string") {
    throw new Error(`${file.path}: hooks.${event}[${index}].command must be a string`);
  }

  const command = entry.command.split("${CLAUDE_PLUGIN_ROOT}").join("__OSPEC_RUNTIME__");
  return command.replace(/(?<!")__OSPEC_RUNTIME__\/[^^\s"]+/g, (match) => `"${match}"`);
}

// REQ-hooks-004: the exactly-six Codex hook events the wrapper supports.
// Any other event present in the source hooks.json (e.g. a future baseline
// event with no Codex equivalent yet) is silently dropped. PostToolUse (E1.27)
// redacts through Codex's `block`, which replaces the tool result.
const CODEX_WRAPPER_EVENTS = ["SessionStart", "PreToolUse", "PostToolUse", "PreCompact", "SubagentStop", "Stop"];

// Windows adapter (REQ-hooks-004): keep the quoted runtime path and render
// its separators; no shell-specific variable assignments belong here.
// Runs on the already-quoted POSIX command so quoting is reused verbatim.
function toCodexWindowsCommand(command) {
  return command.replace(/__OSPEC_RUNTIME__\/([^\s"]+)/g, (_match, rest) => `__OSPEC_RUNTIME__\\${rest.split("/").join("\\")}`);
}

// The Node entry point owns BOTH per-invocation Codex markers (ADR-003).
// Neither POSIX assignments nor cmd's `set ...&&` work in every host shell.
// Accept the legacy binary source too: the shared launcher still selects
// the native binary when installed, after applying the Codex host contract.
function withCodexWrapperMarker(command) {
  return command.replace(
    /(?:node\s+)?"__OSPEC_RUNTIME__\/scripts\/hooks\/ospec-hooks(?:-launch\.js)?"/,
    'node "__OSPEC_RUNTIME__/scripts/hooks/ospec-codex-hook.js"',
  );
}

// Reshape the source hooks for Codex (REQ-hooks-004 / ADR-003): per-event
// wrapper group { matcher: ".*", hooks: [ { type, command, commandWindows,
// timeout } ] } instead of the base target's flat 1:1 shape. `command` keeps
// the POSIX $PLUGIN_ROOT/... form (quoted), `commandWindows` is the
// backslash/%PLUGIN_ROOT% variant, and `timeout` is normalized to the fixed
// Codex-side value (10s) regardless of the source event's declared timeout.
function codexHooks(file, profile) {
  const obj = parseJsonFile(file);
  const events = obj.hooks;
  validateHooksObject(file, events);
  const out = {};

  for (const [event, entries] of Object.entries(events)) {
    if (!CODEX_WRAPPER_EVENTS.includes(event)) {
      continue;
    }
    validateHookEntries(file, event, entries);
    const wrappedHooks = entries.map((entry, index) => {
      const command = withCodexWrapperMarker(rewriteCodexCommand(file, event, index, entry));
      return {
        type: (entry && entry.type) || "command",
        command,
        commandWindows: toCodexWindowsCommand(command),
        timeout: 10,
      };
    });
    out[event] = [{ matcher: ".*", hooks: wrappedHooks }];
  }

  return { path: profile.hooks.location || file.path, content: JSON.stringify({ hooks: out }, null, 2) + "\n" };
}

// Reshape source hooks into Cursor's { version: 1, hooks: { <camelCase>: [{ command }] } }
// schema. eventMap values MAY be arrays (PreToolUse fans out to two events).
// Unmapped events (including SubagentStop) are dropped; type/timeout are omitted.
function cursorHooks(file, profile) {
  const obj = parseJsonFile(file);
  const events = obj.hooks || {};
  const eventMap = profile.hooks.eventMap || {};
  const placeholder = profile.hooks.runtimePlaceholder || "__OSPEC_CURSOR_ROOT__";
  const out = {};

  for (const [event, entries] of Object.entries(events)) {
    const mapped = eventMap[event];
    if (!mapped) {
      continue;
    }
    validateHookEntries(file, event, entries);
    const targets = Array.isArray(mapped) ? mapped : [mapped];
    const hooks = entries.map((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${file.path}: hooks.${event}[${index}] must be an object`);
      }
      if (typeof entry.command !== "string") {
        throw new Error(`${file.path}: hooks.${event}[${index}].command must be a string`);
      }
      return {
        command: entry.command.split("${CLAUDE_PLUGIN_ROOT}").join(placeholder),
        ...(event === "PreToolUse" ? { failClosed: true } : {}),
      };
    });
    for (const target of targets) {
      out[target] = hooks;
    }
  }

  return {
    path: profile.hooks.location || "hooks.json",
    content: JSON.stringify({ version: 1, hooks: out }, null, 2) + "\n",
  };
}

function antigravityHooks(file, profile) {
  const obj = parseJsonFile(file);
  const events = obj.hooks || {};
  const placeholder = profile.hooks.runtimePlaceholder || "__OSPEC_ANTIGRAVITY_ROOT__";
  const out = {};

  // agy 1.4.2 has no PreCompact or SubagentStop event, and runs PostToolUse
  // without the tool result, ignoring an overwritten one: redaction is not
  // possible there (E1.27). SessionStart and Stop take a flat handler list;
  // only tool events take a matcher group, and agy discards the whole file
  // when a flat event holds one.
  const groupMapping = {
    SessionStart: "ospec-session-start",
    PreToolUse: "ospec-pre-tool-use",
    Stop: "ospec-stop",
  };
  const toolEvents = new Set(["PreToolUse"]);

  for (const [event, entries] of Object.entries(events)) {
    const groupName = groupMapping[event];
    if (!groupName) {
      continue;
    }
    validateHookEntries(file, event, entries);
    const hooks = entries.map((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${file.path}: hooks.${event}[${index}] must be an object`);
      }
      if (typeof entry.command !== "string") {
        throw new Error(`${file.path}: hooks.${event}[${index}].command must be a string`);
      }
      // The wrapper marks the host so the launcher speaks agy's protocol.
      const command = entry.command
        .split("${CLAUDE_PLUGIN_ROOT}").join(placeholder)
        .replace("/scripts/hooks/ospec-hooks-launch.js\"", "/scripts/hooks/ospec-antigravity-hook.js\"");
      const res = {
        type: entry.type || "command",
        command,
      };
      if (typeof entry.timeout === "number") {
        res.timeout = entry.timeout;
      }
      return res;
    });

    out[groupName] = {
      enabled: true,
      [event]: toolEvents.has(event) ? [{ matcher: "*", hooks }] : hooks,
    };
  }

  return {
    path: profile.hooks.location || "hooks.json",
    content: JSON.stringify(out, null, 2) + "\n",
  };
}

// --- rules inlining --------------------------------------------------------

// Inline strategy (Claude, Codex): every always-active rule joins the
// orchestrator, except global ones when the profile gives them their own
// always-on file (`rules.globalFile`, E0.4).
function collectRules(files, profile) {
  if (!profile.rules || !isInlineStrategy(profile.rules.strategy)) {
    return "";
  }
  const separate = Boolean(profile.rules.globalFile);
  return activeRuleBodies(files, profile, (scope) => !separate || scope.kind !== "global");
}

function collectGlobalRules(files, profile) {
  return activeRuleBodies(files, profile, (scope) => scope.kind === "global");
}

function activeRuleBodies(files, profile, wanted) {
  const parts = [];
  for (const file of files) {
    if (isRulesFile(file.path)) {
      if (isDropped(file.path, profile)) {
        continue; // target-confined rule (e.g. Claude-only addendum), ADR-001
      }
      const parsed = parse(file.content);
      const activationField = getField(parsed.frontmatter, "activation");
      const activation = activationField ? activationField.value : "always";
      if (activation !== "always" || !wanted(ruleScope(parsed.frontmatter))) {
        continue;
      }
      let body = parsed.body.trim();
      if (profile.toolMap) {
        body = substituteProse(body, profile.toolMap);
      }
      body = substituteAgentNames(body, profile);
      parts.push(body);
    }
  }

  return parts.join("\n\n");
}

// Raw bodies: the orchestrator agent goes through tool and agent-name
// substitution as a whole, so substituting here would apply it twice.
function collectOrchestratorRules(files, profile) {
  return files
    .filter((file) => isRulesFile(file.path) && !isDropped(file.path, profile) && rulePlacement(file, profile) === "orchestrator")
    .map((file) => parse(file.content).body.trim())
    .join("\n\n");
}

// --- orchestrator-as-skill (claude) ----------------------------------------

function emitOrchestratorSkill(file, profile, rulesContent) {
  const parsed = parse(file.content);
  let body = parsed.body;

  if (profile.toolMap) {
    body = substituteProse(body, profile.toolMap);
  }
  if (rulesContent && profile.rules && isInlineStrategy(profile.rules.strategy)) {
    body = body.replace(/\s*$/, "") + "\n\n" + rulesContent + "\n";
  }
  body = pointSharedRefsAtInstall(substituteAgentNames(body, profile), profile);

  const nameField = getField(parsed.frontmatter, "name");
  const name = (nameField && nameField.value) || profile.orchestrator.agent;
  const descField = getField(parsed.frontmatter, "description");
  let description = profile.orchestrator.description || (descField && descField.value) || "";
  description = substituteAgentNames(description, profile);

  const frontmatter = [
    { key: "name", value: name, rawLines: [`name: ${name}`] },
    { "key": "description", value: description, rawLines: [`description: ${JSON.stringify(description)}`] },
  ];

  return { path: profile.orchestrator.skillPath, content: serialize({ frontmatter, body }) };
}

// --- agents ----------------------------------------------------------------

function handleAgent(file, profile, models) {
  let { frontmatter, body } = parse(file.content);
  const nameField = getField(frontmatter, "name");
  const originalAgentName = nameField ? nameField.value : undefined;
  let agentName = originalAgentName;

  if (profile.orchestrator && profile.orchestrator.renameTo && originalAgentName === profile.orchestrator.agent) {
    agentName = profile.orchestrator.renameTo;
    frontmatter = setScalar(frontmatter, "name", agentName);
  }

  let newPath = renameExtension(file.path, profile.agentFile);
  if (profile.orchestrator && profile.orchestrator.renameTo && agentBaseName(file.path, profile) === profile.orchestrator.agent) {
    const ext = profile.agentFile.to;
    newPath = `agents/${profile.orchestrator.renameTo}${ext}`;
  }
  if (profile.agentDir) {
    newPath = remapDir(newPath, "agents/", profile.agentDir);
  }

  // Capture pre-strip capabilities and visibility from canonical frontmatter.
  const invocable = getField(frontmatter, "user-invocable");
  const isNonUserInvocable = Boolean(invocable && invocable.value === "false");
  const sourceToolsField = getField(frontmatter, "tools");
  const sourceTools = sourceToolsField && Array.isArray(sourceToolsField.value) ? sourceToolsField.value : null;

  // Capture mode from user-invocable before it is stripped: the user-invocable
  // entry agent becomes a `primary` agent, every worker a `subagent`.
  let mode;
  if (profile.agentMode) {
    mode = isNonUserInvocable ? profile.agentMode.subagent : profile.agentMode.primary;
  }

  if (profile.frontmatter && profile.frontmatter.stripKeys) {
    frontmatter = stripKeys(frontmatter, profile.frontmatter.stripKeys);
  }

  if (mode) {
    frontmatter = setScalar(frontmatter, "mode", mode);
  }

  if (profile.agentSubagentFields && isNonUserInvocable) {
    for (const [key, value] of Object.entries(profile.agentSubagentFields)) {
      frontmatter = setScalar(frontmatter, key, value);
    }
  }

  if (profile.setAgentFrontmatter) {
    for (const [key, value] of Object.entries(profile.setAgentFrontmatter)) {
      frontmatter = setScalar(frontmatter, key, value);
    }
  }

  if (profile.toolMap) {
    frontmatter = profile.toolsAsPermissionMap
      ? mapToolsFrontmatterAsPermissionMap(frontmatter, profile, agentName, body)
      : profile.toolsAsMap
        ? mapToolsFrontmatterAsMap(frontmatter, profile.toolMap, profile.dropTools)
        : mapToolsFrontmatter(frontmatter, profile.toolMap, profile.dropTools);
    const handoff = profile.agentRuntime?.[agentName]?.handoff;
    if (handoff && (agentName === "foundation" || sourceTools?.includes("execute"))) body += "\n" + handoff + "\n";
    body = substituteProse(body, profile.toolMap);
  }

  body = substituteAgentNames(body, profile);

  if (profile.model && originalAgentName) {
    const resolved = resolveModel(originalAgentName, profile.id, models);
    if (resolved !== OMIT) {
      // These fields are target-owned. Remove stale source metadata before
      // emitting the profile's explicit allowlist.
      const staleNativeFields = new Set(
        ["effort", "model_reasoning_effort", "model_verbosity", "variant", "reasoning-effort"].filter(field => getField(frontmatter, field) !== null)
      );
      frontmatter = stripKeys(frontmatter, ["effort", "model_reasoning_effort", "model_verbosity", "variant", "reasoning-effort"]);
      const model = resolved && typeof resolved === "object" && !Array.isArray(resolved) ? resolved.model : resolved;
      if (model !== undefined && model !== null) {
        frontmatter = Array.isArray(model)
          ? setArray(frontmatter, "model", model)
          : setScalar(frontmatter, "model", model);
      }
      if (resolved && typeof resolved === "object" && !Array.isArray(resolved)) {
        for (const field of profile.nativeModelFields || []) {
          if (Object.prototype.hasOwnProperty.call(resolved, field)) frontmatter = setScalar(frontmatter, field, resolved[field]);
          else if (staleNativeFields.has(field) && Object.prototype.hasOwnProperty.call(profile.nativeModelDefaults || {}, field)) frontmatter = setScalar(frontmatter, field, profile.nativeModelDefaults[field]);
        }
      } else {
        for (const [field, defaultValue] of Object.entries(profile.nativeModelDefaults || {})) if (staleNativeFields.has(field)) frontmatter = setScalar(frontmatter, field, defaultValue);
      }
    }
  }

  // ADR-003 / REQ-generator-008: emit readonly:true only for explicitly listed
  // reviewer ids; omit the key entirely for every other agent.
  if (profile.agentReadonly && Array.isArray(profile.agentReadonly.agents)) {
    const readonlyName = agentName || originalAgentName;
    if (readonlyName && profile.agentReadonly.agents.includes(readonlyName)) {
      frontmatter = setScalar(frontmatter, "readonly", "true");
    }
  }

  if (profile.commandExecutionPolicyByCapability && Array.isArray(sourceTools)) {
    const { executeTool = "execute", withExecute, withoutExecute } = profile.commandExecutionPolicyByCapability;
    const policy = sourceTools.includes(executeTool) ? withExecute : withoutExecute;
    if (policy) {
      frontmatter = setScalar(frontmatter, "commandExecutionPolicy", policy);
    }
  }

  if (profile.agentIsolatedMcp && Array.isArray(profile.agentIsolatedMcp.agents)) {
    const isolatedName = agentName || originalAgentName;
    if (isolatedName && profile.agentIsolatedMcp.agents.includes(isolatedName)) {
      frontmatter = setScalar(frontmatter, "inheritMcp", "false");
    }
  }

  return { path: newPath, content: serialize({ frontmatter, body }) };
}

function handleSkill(file, profile) {
  let { frontmatter, body } = parse(file.content);
  const cfg = profile.skillFrontmatter;
  let changed = false;

  if (cfg.nonUserInvocableField) {
    const invocable = getField(frontmatter, "user-invocable");
    if (invocable && invocable.value === "false") {
      frontmatter = setScalar(frontmatter, cfg.nonUserInvocableField, "true");
      changed = true;
    }
  }
  if (Array.isArray(cfg.stripKeys) && cfg.stripKeys.some((key) => getField(frontmatter, key) !== null)) {
    frontmatter = stripKeys(frontmatter, cfg.stripKeys);
    changed = true;
  }

  if (!changed) {
    let content = file.content;
    if (profile.toolMap) {
      content = substituteProse(content, profile.toolMap);
    }
    content = substituteAgentNames(content, profile);
    return { path: file.path, content };
  }

  if (profile.toolMap) {
    body = substituteProse(body, profile.toolMap);
  }
  body = substituteAgentNames(body, profile);
  return { path: file.path, content: serialize({ frontmatter, body }) };
}

// --- agents: TOML emission (codex-style profiles, agentFile.format:"toml") -

// Derive sandbox_mode from the agent's existing `tools` capability declaration
// (read pre-strip, like the `mode` derivation from user-invocable above): a
// grant that includes the write-capable tool (default "edit") is
// workspace-write; every other agent (the 4R reviewers, read-only workers) is
// read-only. No new frontmatter field is introduced solely for this purpose
// (REQ-codex-target-003).
function deriveSandboxMode(tools, profile) {
  const config = profile.sandboxByCapability || {};
  const writeTool = config.writeTool || "edit";
  const write = config.write || "workspace-write";
  const read = config.read || "read-only";
  return Array.isArray(tools) && tools.includes(writeTool) ? write : read;
}

// agents/<name>.agent.md -> profile.agentFile.to (e.g. .codex/agents/<name>.toml).
// Frontmatter name/description become top-level TOML keys, the body folds into
// `developer_instructions`, sandbox_mode derives from tools[], and model/
// model_reasoning_effort resolve via the existing fail-soft resolveModel (OMIT
// when models.yaml has no column for this target — 5.1 has none for codex, so
// both keys are simply absent). The emitted file is excluded from the profile's
// plugin manifest bundle: reshapeManifest's keepFields allowlist never
// references agents, so this exclusion falls out of that allowlist naturally.
function handleAgentToml(file, profile, models) {
  const { frontmatter, body } = parse(file.content);
  const nameField = getField(frontmatter, "name");
  const name = nameField ? nameField.value : undefined;
  const descField = getField(frontmatter, "description");
  const description = descField ? descField.value : "";
  const toolsField = getField(frontmatter, "tools");
  const tools = toolsField && Array.isArray(toolsField.value) ? toolsField.value : [];

  const fields = {
    name,
    description,
    sandbox_mode: deriveSandboxMode(tools, profile),
  };

  if (name) {
    const resolved = resolveModel(name, profile.id, models);
    if (resolved !== OMIT) {
      const isObject = typeof resolved === "object" && resolved !== null && !Array.isArray(resolved);
      fields.model = isObject ? resolved.model : (Array.isArray(resolved) ? resolved[0] : resolved);
      if (isObject) {
        if (resolved.model_reasoning_effort) {
          fields.model_reasoning_effort = resolved.model_reasoning_effort;
        }
        if (resolved.model_verbosity) {
          fields.model_verbosity = resolved.model_verbosity;
        }
      }
    }

    if (name.startsWith("review-")) {
      fields.approval_policy = "never";
    }

    if (name === "sdd-apply" || name === "sdd-verify") {
      fields.sandbox_workspace_write = {
        network_access: false,
      };
    }
  }

  let devInstructions = body;
  if (profile.toolMap) {
    devInstructions = substituteProse(devInstructions, profile.toolMap);
  }
  devInstructions = substituteAgentNames(devInstructions, profile);
  if (profile.agentInstructions && Object.hasOwn(profile.agentInstructions, name)) {
    devInstructions = devInstructions.trimEnd() + "\n\n" + profile.agentInstructions[name];
  }
  fields.developer_instructions = devInstructions.replace(/\s+$/, "") + "\n";
  fields.agent_settings = profile.agentSettings;

  let newPath = renameExtension(file.path, profile.agentFile);
  if (profile.agentDir) {
    newPath = remapDir(newPath, "agents/", profile.agentDir);
  }

  return { path: newPath, content: serializeAgentToml(fields) };
}

// Escape a TOML basic string scalar: backslash then double quote.
function tomlEscapeScalar(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

// Escape a TOML multi-line basic string body: backslash, then any `"""` run
// (which would otherwise prematurely close the block) split with an escaped
// quote so it can never be mistaken for the closing delimiter.
function tomlEscapeMultiline(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"""/g, '""\\"');
}

// Minimal, dependency-free TOML serializer for the flat agent shape: scalar
// `key = "…"` lines plus a trailing `developer_instructions` multiline basic
// string. Node 22 ships no core TOML writer and the project forbids runtime
// dependencies (CommonJS pure), so this mirrors the constrained-subset
// `parseModels` approach already used in cli.js.
function serializeAgentToml(fields) {
  const lines = [];
  for (const [key, value] of Object.entries(fields)) {
    if (
      key === "developer_instructions" ||
      key === "agent_settings" ||
      key === "sandbox_workspace_write" ||
      value === undefined ||
      value === null
    ) {
      continue;
    }
    lines.push(`${key} = "${tomlEscapeScalar(value)}"`);
  }
  if (fields.developer_instructions !== undefined) {
    lines.push(`developer_instructions = """\n${tomlEscapeMultiline(fields.developer_instructions)}"""`);
  }
  if (fields.agent_settings && typeof fields.agent_settings === "object") {
    lines.push("", "[agents]");
    for (const [key, value] of Object.entries(fields.agent_settings)) {
      if (!Number.isInteger(value) || value < 0) {
        throw new TypeError(`agent_settings.${key} must be a non-negative integer`);
      }
      lines.push(`${key} = ${value}`);
    }
  }
  if (fields.sandbox_workspace_write && typeof fields.sandbox_workspace_write === "object") {
    lines.push("", "[sandbox_workspace_write]");
    for (const [key, value] of Object.entries(fields.sandbox_workspace_write)) {
      lines.push(`${key} = ${value}`);
    }
  }
  return lines.join("\n") + "\n";
}

// --- commands --------------------------------------------------------------

const COMMAND_INPUT = /\$\{input:([A-Za-z0-9_-]+)\}/g;

// Distinct named ${input:x} variables of a command body, by first appearance.
function commandInputNames(body) {
  return [...new Set(Array.from(body.matchAll(COMMAND_INPUT), (match) => match[1]))];
}

// A command with a single named input receives the whole argument string
// ($ARGUMENTS): hosts give named and positional arguments one word each, so a
// free-text request would lose everything after its first word (E1.8,
// REQ-generator-026). Several named inputs keep their positions through
// `placeholder(name, index)`. Bare ${input} is always $ARGUMENTS.
function rewriteCommandInputs(body, placeholder) {
  const names = commandInputNames(body);
  return body
    .replace(COMMAND_INPUT, (_match, name) => (names.length === 1 ? "$ARGUMENTS" : placeholder(name, names.indexOf(name))))
    .replace(/\$\{input\}/g, "$ARGUMENTS");
}

function handleCommand(file, profile) {
  let newPath = renameExtension(file.path, profile.commandFile);
  if (profile.commandDir) {
    newPath = remapDir(newPath, "commands/", profile.commandDir);
  }
  let { frontmatter, body } = parse(file.content);

  if (profile.frontmatter) {
    const strip = [
      ...(profile.frontmatter.stripKeys || []),
      ...(profile.frontmatter.commandStripKeys || []),
    ];
    if (strip.length > 0) {
      frontmatter = stripKeys(frontmatter, strip);
    }
  }

  if (profile.toolMap) {
    frontmatter = mapToolsFrontmatter(frontmatter, profile.toolMap, profile.dropTools);
    body = substituteProse(body, profile.toolMap);
  }

  if (profile.commandVars && profile.commandVars.style === "positional") {
    // opencode has no named arguments: several ${input:name} become positional
    // $1/$2 (by first appearance).
    body = rewriteCommandInputs(body, (_name, index) => "$" + (index + 1));
  } else if (profile.commandVars) {
    const names = commandInputNames(body);
    body = rewriteCommandInputs(body, (name) => "$" + name);
    if (names.length > 1) {
      // `arguments` (space-separated names) is what actually enables `$name`
      // substitution in Claude.
      frontmatter = setScalar(frontmatter, "arguments", names.join(" "));
    }
    if (names.length > 0) {
      // Plain names (no [..] — that parses as a YAML array). argument-hint is only the
      // autocomplete hint; `arguments` is what enables substitution.
      frontmatter = setScalar(frontmatter, "argument-hint", names.join(" "));
    }
  }

  if (profile.frontmatter && profile.frontmatter.commandRouting) {
    const addKeys = profile.frontmatter.commandRouting.addKeys || {};
    for (const [key, value] of Object.entries(addKeys)) {
      frontmatter = setScalar(frontmatter, key, value);
    }
  }

  // Update command routing if orchestrator is renamed:
  if (profile.orchestrator && profile.orchestrator.renameTo) {
    const agentField = getField(frontmatter, "agent");
    if (agentField && agentField.value === profile.orchestrator.agent) {
      frontmatter = setScalar(frontmatter, "agent", profile.orchestrator.renameTo);
    }
  }

  body = substituteAgentNames(body, profile);
  const descField = getField(frontmatter, "description");
  if (descField && descField.value) {
    frontmatter = setScalar(frontmatter, "description", substituteAgentNames(descField.value, profile));
  }

  return { path: newPath, content: serialize({ frontmatter, body }) };
}

// --- commands: invocable skill emission (codex-style profiles) -------------

// Front-load the trigger phrase within the first 80 characters of a skill
// description. Codex truncates descriptions under progressive disclosure once
// many skills are installed, so the invocable name must not be buried behind a
// preamble. If the command's bare name does not appear in the description at
// all, or already appears within the budget, the description is returned
// unchanged (covers the common case where the description already opens with
// an action verb, e.g. "Create implementation tasks…").
function frontLoadDescription(description, name, limit = 80) {
  const idx = description.toLowerCase().indexOf(name.toLowerCase());
  if (idx === -1 || idx < limit) {
    return description;
  }
  return `$${name}: ${description}`;
}

// commands/<name>.prompt.md -> skills/commands/<name>/SKILL.md, invocable as
// $<name> via the frontmatter `name:` field (the invocation name is
// unaffected by the `commands/` output directory prefix). The `commands/`
// namespace is REQUIRED — never the bare skills/<name>/SKILL.md path — because
// that bare path is already the established output for pre-existing
// context-doc skills (phase-agent docs referenced by literal path from agent
// prose); most SDD commands share a base name with one of those, so emitting
// at the bare path would silently collide (REQ-codex-target-004,
// REQ-generator-002). Named ${input:x} variables rewrite to positional
// $1/$ARGUMENTS (the same substitution style already used by the opencode
// profile), the `agent:` routing key becomes an explicit prose spawn
// instruction (the key itself is dropped from the emitted frontmatter — Codex
// skills have no routing key), and the description is front-loaded for
// progressive disclosure.
function handleCommandSkill(file, profile, sources) {
  const base = file.path.slice("commands/".length, file.path.length - profile.commandFile.from.length);
  const skillDir = profile.commandFile.dir || "skills/commands";
  const newPath = `${skillDir}/${base}/SKILL.md`;
  if (profile.commandFile.skipCollidingSkills && sources && sources.has(newPath)) {
    return null;
  }
  let { frontmatter, body } = parse(file.content);

  const agentField = getField(frontmatter, "agent");
  frontmatter = stripKeys(frontmatter, ["agent", "target", "tools", "argument-hint"]);

  // Where the orchestrator is a skill (Codex, E0.4) there is no agent to spawn.
  const viaOrchestratorSkill = Boolean(agentField) && agentField.value === orchestratorAgent(profile) &&
    Boolean(profile.orchestrator) && profile.orchestrator.emitAs === "skill";
  if (viaOrchestratorSkill) {
    const skill = `\`${agentField.value}\` skill`;
    body = `\nLoad the ${skill} once and carry out this command through it.\n` + body.split(`\`${agentField.value}\` custom agent`).join(skill);
  } else if (agentField && agentField.value) {
    body = `\nSpawn the \`${agentField.value}\` agent to carry out this skill.\n` + body;
  }

  body = rewriteCommandInputs(body, (_name, index) => "$" + (index + 1));

  if (profile.toolMap) {
    body = substituteProse(body, profile.toolMap);
  }
  body = substituteAgentNames(body, profile);

  frontmatter = setScalar(frontmatter, "name", base);
  if (profile.commandFile.disableModelInvocation) {
    frontmatter = setScalar(frontmatter, "disable-model-invocation", "true");
  }
  const descField = getField(frontmatter, "description");
  if (descField && descField.value) {
    const description = substituteAgentNames(descField.value, profile);
    const finalDescription =
      profile.commandFile.frontLoadDescription === false
        ? description
        : frontLoadDescription(description, base);
    frontmatter = setScalar(frontmatter, "description", finalDescription);
  }

  return { path: newPath, content: serialize({ frontmatter, body }) };
}

// --- tool-name substitution ------------------------------------------------

function mapToolsFrontmatter(frontmatter, toolMap, dropTools) {
  const field = getField(frontmatter, "tools");
  if (!field || !Array.isArray(field.value)) {
    return frontmatter;
  }

  const drop = new Set(dropTools || []);
  const mapped = [];
  for (const tool of field.value) {
    if (drop.has(tool)) {
      continue; // tool has no equivalent on this target; remove from the grant
    }
    const replacement = toolMap[tool];
    if (isDegradeMarker(replacement)) {
      continue; // degraded ask-tool: no tool name is emitted for it
    }
    if (replacement === undefined) {
      mapped.push(tool);
    } else if (Array.isArray(replacement)) {
      mapped.push(...replacement);
    } else {
      mapped.push(replacement);
    }
  }

  return setArray(frontmatter, "tools", mapped);
}

// Like mapToolsFrontmatter, but emits the opencode `tools:` MAP shape (tool ->
// true) instead of an array. Abstract tools expand to their built-in name(s);
// duplicates (e.g. read -> read appearing twice) collapse to one entry.
function mapToolsFrontmatterAsMap(frontmatter, toolMap, dropTools) {
  const field = getField(frontmatter, "tools");
  if (!field || !Array.isArray(field.value)) {
    return frontmatter;
  }

  const drop = new Set(dropTools || []);
  const seen = new Set();
  const entries = [];
  for (const tool of field.value) {
    if (drop.has(tool)) {
      continue;
    }
    const replacement = toolMap[tool];
    if (isDegradeMarker(replacement)) {
      continue; // degraded ask-tool: no tool name is emitted for it
    }
    const names = replacement === undefined ? [tool] : Array.isArray(replacement) ? replacement : [replacement];
    for (const name of names) {
      if (!seen.has(name)) {
        seen.add(name);
        entries.push([name, true]);
      }
    }
  }

  return setBlockMap(frontmatter, "tools", entries);
}

// Keep the OpenCode 1.x map syntax with the action names of OpenCode 2.
// Start with a blanket denial and add only the role's capabilities.
function mapToolsFrontmatterAsPermissionMap(frontmatter, profile, agentName, body) {
  const { permissionMap = profile.toolMap, dropTools } = profile;
  const field = getField(frontmatter, "tools");
  if (!field || !Array.isArray(field.value)) {
    return frontmatter;
  }

  const drop = new Set(dropTools || []);
  const seen = new Set();
  const entries = [['"*"', "deny"]];
  for (const tool of field.value) {
    if (drop.has(tool)) {
      continue;
    }
    const replacement = permissionMap[tool];
    if (isDegradeMarker(replacement)) {
      continue;
    }
    const names = replacement === undefined ? [tool] : Array.isArray(replacement) ? replacement : [replacement];
    for (const name of names) {
      if (!seen.has(name)) {
        seen.add(name);
        entries.push([name, "allow"]);
      }
    }
  }

  const runtime = profile.agentRuntime?.[agentName];
  if (runtime?.skill) entries.push(["skill", JSON.stringify({ [runtime.skill]: "allow" })]);
  const directories = [...(runtime?.directories || [])];
  if (seen.has("shell") && body.includes(`${OSPEC_RUNTIME}/bin/ospec`)) directories.push("bin");
  if (directories.length || runtime?.assets) {
    // external_directory also gates writes. Keep the installed tree read-only
    // even for agents which edit the project. OpenCode uses the last match.
    const edit = entries.find(([key]) => key === "edit");
    if (edit) edit[1] = JSON.stringify({ "*": "allow", [`${RUNTIME_DIR_MARKER}/*`]: "deny" });
    const allowed = directories.map((dir) => [`${RUNTIME_DIR_MARKER}/${dir}/*`, "allow"]);
    if (runtime?.assets) allowed.push([`__OSPEC_AGENT_ASSETS__/${runtime.assets}/*`, "allow"]);
    entries.push(["external_directory", JSON.stringify(Object.fromEntries(allowed))]);
  }
  return setBlockMap(stripKeys(frontmatter, ["tools"]), "permission", entries);
}

// rules/<name>.instructions.md -> <profile.rules.dir>/<base>.mdc. A global
// rule is alwaysApply; a path rule auto-attaches through its globs. applyTo
// is dropped.
function toMdcFile(file, profile) {
  const { frontmatter: srcFm, body: rawBody } = parse(file.content);
  let body = rawBody;
  if (profile.toolMap) {
    body = substituteProse(body, profile.toolMap);
  }
  body = substituteAgentNames(body, profile);

  const base = file.path
    .slice("rules/".length)
    .replace(/\.instructions\.md$/, "")
    .replace(/\.md$/, "");
  const descField = getField(srcFm, "description");
  const description = (descField && descField.value) || base;
  const { globs } = ruleScope(srcFm);
  const alwaysApply = globs.length === 0;

  const frontmatter = [
    {
      "key": "description",
      value: description,
      rawLines: [`description: ${JSON.stringify(description)}`],
    },
  ];
  if (!alwaysApply) {
    frontmatter.push({ key: "globs", value: globs.slice(), rawLines: [`globs: ${JSON.stringify(globs)}`] });
  }
  frontmatter.push({
    "key": "alwaysApply",
    value: String(alwaysApply),
    rawLines: [`alwaysApply: ${alwaysApply ? "true" : "false"}`],
  });

  const dir = profile.rules.dir || "rules";
  return { path: `${dir}/${base}.mdc`, content: serialize({ frontmatter, body }) };
}

function toAbsoluteRuleGlob(glob) {
  const normalized = glob.startsWith("./") ? glob.slice(2) : glob;
  if (
    !normalized ||
    normalized === "**" ||
    normalized.startsWith("**/") ||
    normalized.startsWith("/") ||
    /^[a-zA-Z]:[\\/]/.test(normalized)
  ) {
    return normalized || glob;
  }
  return `**/${normalized}`;
}

// rules/<name>.instructions.md -> <profile.rules.dir>/<name>.instructions.md
// with the host's scope field: `applyTo` (Copilot, comma-separated globs) or
// `trigger` + `globs` (Antigravity).
function toInstructionFile(file, profile) {
  let { frontmatter, body } = parse(file.content);
  if (profile.toolMap) {
    body = substituteProse(body, profile.toolMap);
  }
  body = substituteAgentNames(body, profile);
  const { globs } = ruleScope(frontmatter);
  if (profile.rules.scopeField === "trigger") {
    frontmatter = stripKeys(frontmatter, ["applyTo", "activation"]);
    frontmatter = setScalar(frontmatter, "trigger", globs.length === 0 ? "always_on" : "glob");
    if (globs.length > 0) {
      const formatted = profile.rules.prefixRelativeGlobs ? globs.map(toAbsoluteRuleGlob) : globs;
      frontmatter = setScalar(frontmatter, "globs", formatted.join(", "));
    }
  } else {
    // setScalar quotes the glob itself ("**" starts with a YAML indicator);
    // passing the raw value avoids double-quoting it.
    frontmatter = setScalar(frontmatter, "applyTo", globs.length === 0 ? "**" : globs.join(","));
  }
  const base = file.path.slice("rules/".length);
  return { path: `${profile.rules.dir}/${base}`, content: serialize({ frontmatter, body }) };
}

// rules/<name>.instructions.md -> <profile.rules.dir>/<name>.instructions.md as
// PLAIN markdown (frontmatter dropped): opencode injects the whole file as
// instruction text via opencode.json "instructions", so VS Code-only frontmatter
// (applyTo/description) would just be noise. The file is wired in by
// synthesizeConfig's instructions glob.
function toInstructionConfigFile(file, profile) {
  let { body } = parse(file.content);
  if (profile.toolMap) {
    body = substituteProse(body, profile.toolMap);
  }
  body = substituteAgentNames(body, profile);
  const base = file.path.slice("rules/".length);
  return { path: `${profile.rules.dir}/${base}`, content: body.replace(/^\s+/, "") };
}

// --- synthesized files (opencode.json + plugin) ----------------------------

// Files built from collected source data rather than mapped 1:1 from an input.
function synthesizeFiles(files, profile) {
  const out = [];

  if (profile.config) {
    out.push(synthesizeConfig(files, profile));
  }
  if (profile.plugin) {
    out.push({ path: profile.plugin.location, content: profile.plugin.source });
  }
  if (Array.isArray(profile.extraFiles)) {
    for (const entry of profile.extraFiles) {
      out.push({ path: entry.path, content: entry.content });
    }
  }
  if (profile.rules && profile.rules.globalFile) {
    const globalRules = collectGlobalRules(files, profile);
    if (globalRules) {
      out.push({ path: profile.rules.globalFile, content: globalRules + "\n" });
    }
  }

  return out;
}

// Build the root opencode.json: $schema + mcp (transformed from the source
// .mcp.json) + instructions glob. opencode does NOT read .mcp.json, so its server
// definitions are folded in here under the opencode `mcp` schema.
function synthesizeConfig(files, profile) {
  const config = { $schema: profile.config.schema };

  if (profile.config.mcpFrom) {
    const mcpFile = files.find((file) => file.path === profile.config.mcpFrom);
    if (mcpFile) {
      const format = profile.config.mcpFormat || "v1";
      const servers = transformMcpServers(parseJsonFile(mcpFile).mcpServers, { format });
      if (Object.keys(servers).length > 0) {
        config.mcp = format === "v2" ? { servers } : servers;
      }
    }
  }

  if (profile.config.instructionsGlob && files.some((file) => isRulesFile(file.path))) {
    config.instructions = [profile.config.instructionsGlob];
  }

  return { path: profile.config.location, content: JSON.stringify(config, null, 2) };
}

// .mcp.json {mcpServers:{name:{command,args,env}|{url,headers}}} -> opencode `mcp`
// V2 ({servers:{name:{type:"local",command:[cmd,...args],environment}}}) or legacy
// V1 ({name:{...,enabled:true}}).
function transformMcpServers(mcpServers, { format = "v1" } = {}) {
  const out = {};
  const isV2 = format === "v2";
  for (const [name, server] of Object.entries(mcpServers || {})) {
    if (!server || typeof server !== "object") {
      continue;
    }
    if (typeof server.url === "string" && server.url) {
      const remote = isV2 ? { type: "remote", url: server.url } : { type: "remote", url: server.url, enabled: true };
      if (server.headers && Object.keys(server.headers).length > 0) {
        remote.headers = mapVarValues(server.headers);
      }
      out[name] = remote;
    } else if (typeof server.command === "string" && server.command) {
      const command = [server.command, ...(Array.isArray(server.args) ? server.args : [])];
      const local = isV2 ? { type: "local", command } : { type: "local", command, enabled: true };
      if (server.env && Object.keys(server.env).length > 0) {
        local.environment = mapVarValues(server.env);
      }
      out[name] = local;
    }
  }
  return out;
}

// Rewrite VS Code-style placeholders in config string values to opencode's
// {env:NAME} interpolation: ${input:NAME}, ${env:NAME}, and bare ${NAME} all
// become {env:NAME}. opencode has no input-prompt placeholder, so a secret that
// VS Code would prompt for is sourced from the environment instead.
function toOpencodeVars(value) {
  if (typeof value !== "string") {
    return value;
  }
  return value.replace(/\$\{(?:input:|env:)?([A-Za-z_][A-Za-z0-9_]*)\}/g, "{env:$1}");
}

function mapVarValues(obj) {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    out[key] = toOpencodeVars(value);
  }
  return out;
}

// Rewrite VS Code input placeholders to the env-expansion form Claude Code and
// Copilot CLI both understand: ${input:NAME} -> ${NAME:-} (empty default keeps
// host config parseable when NAME is unset). Mirrors toOpencodeVars.
// Function replacer avoids any $-token ambiguity in the replacement string.
function toEnvExpansion(value) {
  if (typeof value !== "string") return value;
  return value.replace(/\$\{input:([A-Za-z_][A-Za-z0-9_]*)\}/g, (_m, name) => "${" + name + ":-}");
}

// Like mapVarValues but accepts a mapper fn instead of always using toOpencodeVars.
// Allows normalizeMcpPlaceholders to reuse the object-walk pattern with toEnvExpansion.
function mapVarValuesWith(obj, fn) {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    out[key] = fn(value);
  }
  return out;
}

// Parse .mcp.json, rewrite only env/args/url/headers string values via
// toEnvExpansion, reserialize. command is intentionally NOT rewritten
// (it is an executable path, not a secret value — ${input:…} placeholders
// are not expected there). Returns a fresh { path, content } — input file
// is never mutated.
function normalizeMcpPlaceholders(file) {
  const obj = parseJsonFile(file);
  for (const server of Object.values(obj.mcpServers || {})) {
    if (!server || typeof server !== "object") continue;
    if (server.env) server.env = mapVarValuesWith(server.env, toEnvExpansion);
    if (Array.isArray(server.args)) server.args = server.args.map(toEnvExpansion);
    if (typeof server.url === "string") server.url = toEnvExpansion(server.url);
    if (server.headers) server.headers = mapVarValuesWith(server.headers, toEnvExpansion);
  }
  return { path: file.path, content: JSON.stringify(obj, null, 2) };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

// Match a tool name as a distinct token: not flanked by word chars or a slash.
function tokenRegExp(key) {
  return new RegExp(`(?<![\\w/])${escapeRegExp(key)}(?![\\w/])`, "g");
}

// Substitute tool names in prose. Namespaced names (containing `/`) are
// unambiguous tool references and are replaced everywhere — this is what keeps a
// generated tree free of `vscode/` strings. Generic names (read, edit, agent)
// collide with ordinary English, so they are replaced ONLY inside backtick code
// spans, where they are explicit tool references — never in bare prose.
function substituteProse(body, toolMap) {
  let out = body;
  if (toolMap.task === "subagent" && toolMap.bash === "shell") {
    out = out.replace(/\btool\s+["'“‘]?(task|bash)\b|\b(task|bash)\b["'”’]?\s+tool\b/gi,
      (match) => match.replace(/task|bash/i, (name) => toolMap[name.toLowerCase()]));
  }
  const keys = Object.keys(toolMap).sort((a, b) => b.length - a.length);

  for (const key of keys) {
    const replacement = toolMap[key];

    if (isDegradeMarker(replacement)) {
      // Degradation marker (e.g. codex's askQuestions / AskUserQuestion -> chat
      // protocol): replace every distinct tool-token occurrence with the
      // declared fallback instruction text, never with a bare tool-name
      // substitution. This intentionally covers plain prose tokens too, not
      // only backticked ones, because cross-target docs often mention the
      // abstract AskUserQuestion alias without code formatting.
      out = out.replace(tokenRegExp(key), replacement.degrade);
      continue;
    }

    const primary = Array.isArray(replacement) ? replacement[0] : replacement;
    if (key.includes("/")) {
      out = out.replace(tokenRegExp(key), primary);
    } else {
      out = out.replace(new RegExp("`" + escapeRegExp(key) + "`", "g"), "`" + primary + "`");
    }
  }

  return out;
}

function substituteAgentNames(body, profile) {
  if (profile.orchestrator && profile.orchestrator.renameTo) {
    const from = profile.orchestrator.agent;
    const to = profile.orchestrator.renameTo;
    return body.replace(new RegExp(escapeRegExp(from), "g"), to);
  }
  return body;
}

module.exports = { transform, serializeAgentToml, RUNTIME_DIR_MARKER, SHARED_DIR_MARKER };
