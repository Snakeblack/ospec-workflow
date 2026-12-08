"use strict";

// Session context report (roadmap E1.128, #599): what fills the context window
// of a Claude Code session, by origin, read from its transcript (.jsonl).
//
// The totals are exact: each API call stores its `usage`, and the context of a
// call is its input, cached or not. The split is an estimate: the tokens a call
// adds over the previous one go first to what the agent wrote (the previous
// `output_tokens`) and the rest to what the transcript shows was added in
// between, in proportion to its characters. The first call is split the same
// way among everything loaded before it. A call whose context is lower than the
// previous one is counted as a drop and attributes nothing.

const path = require("node:path");

const SCHEMA = "ospec-session-context/v1";
const GROUPS = ["system", "harness", "hooks", "skills", "bash_read", "bash_search", "bash_ospec", "bash_other", "tools", "user", "agent", "unattributed"];

// Attachments the harness keeps for itself or shows only to the user.
const SKIPPED_ATTACHMENTS = new Set(["prompt_snapshot", "deferred_tools_record", "hook_system_message", "credential_org", "command_permissions", "auto_mode"]);
const READ_COMMANDS = new Set(["sed", "cat", "head", "tail"]);
const SEARCH_COMMANDS = new Set(["grep", "rg"]);
const SETUP_COMMANDS = new Set(["cd", "export"]);
const TWO_WORD_SUBCOMMANDS = new Set(["record", "review"]);
const OSPEC_SKILL = "ospec-workflow:";

// Splits a shell command at `&&`, `||`, `;`, `|` and newlines outside quotes.
function splitCommands(command) {
  const segments = [];
  let current = "";
  let quote = null;
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index];
    if (char === "\\" && quote !== "'") {
      current += char + (command[index + 1] ?? "");
      index += 1;
    } else if (quote) {
      if (char === quote) quote = null;
      current += char;
    } else if (char === "'" || char === '"') {
      quote = char;
      current += char;
    } else if (char === ";" || char === "\n" || char === "|" || (char === "&" && command[index + 1] === "&")) {
      segments.push(current);
      current = "";
      if (command[index + 1] === char) index += 1;
    } else {
      current += char;
    }
  }
  segments.push(current);
  return segments.map((segment) => segment.trim()).filter(Boolean);
}

const unquote = (token) => token.replace(/^["']|["']$/g, "");

// The words of one command, without its leading assignments. A command named by
// a variable the same line assigned (`OSPEC=/path/bin/ospec; $OSPEC next`) is
// read as its value.
function words(segment, variables) {
  const tokens = segment.split(/\s+/).filter((token) => token && token !== "\\").map(unquote);
  while (tokens.length) {
    const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(tokens[0]);
    if (!assignment) break;
    variables.set(assignment[1], unquote(assignment[2]));
    tokens.shift();
  }
  const reference = /^\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?$/.exec(tokens[0] || "");
  if (reference && variables.has(reference[1])) tokens[0] = variables.get(reference[1]);
  return tokens;
}

function ospecSubcommand(tokens) {
  let rest = null;
  if (path.basename(tokens[0] || "") === "ospec") rest = tokens.slice(1);
  else if (tokens[0] === "node" && /^ospec(\.js)?$/.test(path.basename(tokens[1] || ""))) rest = tokens.slice(2);
  if (!rest) return null;
  const flag = rest.findIndex((token) => token.startsWith("-"));
  const positional = flag === -1 ? rest : rest.slice(0, flag);
  if (!positional.length) return "(none)";
  return TWO_WORD_SUBCOMMANDS.has(positional[0]) && positional[1] ? `${positional[0]} ${positional[1]}` : positional[0];
}

// The kind of a Bash command: `ospec <subcommand>` when any part of it runs the
// ospec CLI; otherwise `read`, `search` or `other` by its first real command.
function classifyBash(command) {
  const variables = new Map();
  const segments = splitCommands(String(command || "")).map((segment) => words(segment, variables));
  for (const tokens of segments) {
    const subcommand = ospecSubcommand(tokens);
    if (subcommand) return `ospec ${subcommand}`;
  }
  const first = segments.find((tokens) => tokens.length && !SETUP_COMMANDS.has(tokens[0]));
  if (!first) return "other";
  const name = path.basename(first[0]);
  if (READ_COMMANDS.has(name)) return "read";
  if (SEARCH_COMMANDS.has(name) || (name === "git" && first[1] === "grep")) return "search";
  return "other";
}

function item(group, name, ospec, chars) {
  return { group, name, ospec, chars };
}

function stringLeaves(value) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringLeaves);
  if (value && typeof value === "object") return Object.values(value).flatMap(stringLeaves);
  return [];
}

function chars(value) {
  return stringLeaves(value).reduce((sum, text) => sum + text.length, 0);
}

function hookItem(event, text) {
  const title = text.split("\n").map((line) => line.trim()).find(Boolean) || "";
  return item("hooks", `${event}: ${title.slice(0, 40)}`, /^\[?ospec\b/i.test(title), text.length);
}

// A listing (skills, agents) is one line per entry: ospec's entries count apart.
function listingItems(name, lines) {
  let own = 0;
  let other = 0;
  for (const line of lines) {
    if (/^(- )?ospec-workflow:/.test(line)) own += line.length;
    else other += line.length;
  }
  return [item("harness", `${name} (ospec)`, true, own), item("harness", `${name} (other)`, false, other)];
}

function attachmentItems(attachment) {
  const type = attachment.type;
  if (!type || SKIPPED_ATTACHMENTS.has(type)) return [];
  if (type.startsWith("hook_")) {
    const text = stringLeaves(attachment.content ?? attachment.blockingError?.blockingError ?? "").join("\n");
    return [hookItem(attachment.hookEvent || "hook", text)];
  }
  if (type === "instructions") {
    return (attachment.files || []).map((file) => {
      const name = path.basename(String(file.path || ""));
      return item("harness", `instructions ${name}`, name === "ospec-workflow.md", chars(file.content));
    });
  }
  if (type === "skill_listing") return listingItems(type, String(attachment.content || "").split("\n"));
  if (Array.isArray(attachment.addedLines)) return listingItems(type, stringLeaves(attachment.addedLines));
  if (type === "queued_command") return [item("harness", type, false, chars(attachment.prompt))];
  // A delta names what it adds and may carry its text: the text when it is there.
  const rest = { ...attachment, type: null, addedNames: null, addedBlocks: null };
  return [item("harness", type, false, chars(attachment.addedBlocks) || chars(rest) || chars(attachment.addedNames))];
}

function resultChars(content) {
  if (typeof content === "string") return content.length;
  if (!Array.isArray(content)) return 0;
  return content.reduce((sum, block) => sum + String(block?.text ?? block?.tool_name ?? "").length, 0);
}

function toolResultItem(block, toolUses) {
  const use = toolUses.get(block.tool_use_id);
  const size = resultChars(block.content);
  if (!use) return item("tools", "unknown", false, size);
  if (use.name !== "Bash") return item("tools", use.name, false, size);
  const kind = classifyBash(use.input?.command);
  return item("bash", kind, kind.startsWith("ospec "), size);
}

function textItem(entry, text, toolUses) {
  const skill = /^Base directory for this skill: (\S+)/.exec(text);
  if (skill) {
    const name = toolUses.get(entry.sourceToolUseID)?.input?.skill || path.basename(skill[1]);
    return item("skills", name, name.startsWith(OSPEC_SKILL) || skill[1].includes("/ospec-workflow/"), text.length);
  }
  if (!entry.isMeta) return item("user", "prompts", false, text.length);
  const feedback = /^(\w+) hook feedback:\s*/.exec(text);
  if (feedback) return hookItem(feedback[1], text.slice(feedback[0].length));
  return item("harness", "meta messages", false, text.length);
}

function userItems(entry, toolUses) {
  const content = entry.message?.content;
  if (typeof content === "string") return [textItem(entry, content, toolUses)];
  if (!Array.isArray(content)) return [];
  return content.flatMap((block) => {
    if (block?.type === "tool_result") return [toolResultItem(block, toolUses)];
    if (block?.type === "text") return [textItem(entry, String(block.text || ""), toolUses)];
    return [];
  });
}

function inputTokens(usage) {
  return (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
}

// One call per API message: the transcript repeats a message, with the same
// usage, once per content block.
function readCalls(entries) {
  const toolUses = new Map();
  const byId = new Map();
  const calls = [];
  let pending = [];
  let shape = null;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || entry.isSidechain === true) continue;
    if (entry.type === "api-request-shape" && !shape && !calls.length) shape = entry.shape;
    else if (entry.type === "attachment") pending.push(...attachmentItems(entry.attachment || {}));
    else if (entry.type === "user") pending.push(...userItems(entry, toolUses));
    else if (entry.type === "assistant") {
      const message = entry.message || {};
      const input = message.usage ? inputTokens(message.usage) : 0;
      if (!input) continue;
      let call = message.id ? byId.get(message.id) : null;
      if (!call) {
        call = { input, output: 0, thinking: 0, model: message.model, textChars: 0, argumentChars: 0, added: pending };
        pending = [];
        calls.push(call);
        if (message.id) byId.set(message.id, call);
      }
      call.output = Math.max(call.output, message.usage.output_tokens || 0);
      call.thinking = Math.max(call.thinking, message.usage.output_tokens_details?.thinking_tokens || 0);
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block?.type === "text") call.textChars += String(block.text || "").length;
        if (block?.type !== "tool_use") continue;
        toolUses.set(block.id, block);
        call.argumentChars += JSON.stringify(block.input ?? {}).length;
      }
    }
  }
  const system = shape ? [item("system", "system prompt", false, JSON.stringify(shape.system ?? "").length), item("system", "tool definitions", false, JSON.stringify(shape.tools ?? "").length)] : [];
  if (calls.length) calls[0].added = [...system, ...calls[0].added];
  return calls;
}

function writtenItems(call) {
  const thinking = call.output ? Math.min(call.thinking, call.output) / call.output : 0;
  const written = call.textChars + call.argumentChars;
  const text = written ? (1 - thinking) * call.textChars / written : 1 - thinking;
  return [item("agent", "reasoning", false, thinking), item("agent", "text", false, text), item("agent", "tool arguments", false, 1 - thinking - text)];
}

function groupOf(origin) {
  if (origin.group !== "bash") return origin.group;
  return origin.name.startsWith("ospec ") ? "bash_ospec" : `bash_${origin.name}`;
}

// The report of one session, or null when the transcript holds no API call.
function measureSession(entries) {
  const calls = readCalls(entries);
  if (!calls.length) return null;
  const origins = new Map();
  const share = (tokens, items, first) => {
    const total = items.reduce((sum, entry) => sum + entry.chars, 0);
    const parts = total > 0 ? items : [item("unattributed", "not in the transcript", false, 1)];
    for (const part of parts) {
      if (!part.chars) continue;
      const key = `${part.group}\0${part.name}`;
      const origin = origins.get(key) || { group: part.group, name: part.name, ospec: part.ospec, count: 0, tokens: 0, first_call_tokens: 0 };
      const amount = tokens * part.chars / (total || 1);
      origin.count += 1;
      origin.tokens += amount;
      if (first) origin.first_call_tokens += amount;
      origins.set(key, origin);
    }
  };
  let drops = 0;
  let dropped = 0;
  let attributed = calls[0].input;
  share(calls[0].input, calls[0].added, true);
  for (let index = 1; index < calls.length; index += 1) {
    const previous = calls[index - 1];
    const rise = calls[index].input - previous.input;
    if (rise < 0) {
      drops += 1;
      dropped -= rise;
      continue;
    }
    if (!rise) continue;
    attributed += rise;
    const written = Math.min(previous.output, rise);
    if (written) share(written, writtenItems(previous), false);
    if (rise > written) share(rise - written, calls[index].added, false);
  }

  const peak = Math.max(...calls.map((call) => call.input));
  const last = calls[calls.length - 1];
  const list = [...origins.values()].sort((a, b) => b.tokens - a.tokens || a.name.localeCompare(b.name));
  const groups = Object.fromEntries(GROUPS.map((group) => [group, 0]));
  for (const origin of list) groups[groupOf(origin)] = (groups[groupOf(origin)] || 0) + origin.tokens;
  const own = list.filter((origin) => origin.ospec);
  const sum = (rows, field) => Math.round(rows.reduce((total, row) => total + row[field], 0));
  return {
    models: [...new Set(calls.map((call) => call.model).filter(Boolean))],
    calls: calls.length,
    first_call_tokens: calls[0].input,
    peak_tokens: peak,
    final_tokens: last.input + last.output,
    attributed_tokens: attributed,
    drops,
    dropped_tokens: dropped,
    groups: Object.fromEntries(Object.entries(groups).map(([group, tokens]) => [group, Math.round(tokens)])),
    ospec: { tokens: sum(own, "tokens"), first_call_tokens: sum(own, "first_call_tokens") },
    origins: list.map((origin) => ({
      ...origin,
      tokens: Math.round(origin.tokens),
      first_call_tokens: Math.round(origin.first_call_tokens),
      tokens_per_unit: Math.round(origin.tokens / origin.count),
    })),
  };
}

// The transcript's entries, and how many lines were not JSON.
function parseTranscript(text) {
  const entries = [];
  let skipped = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      skipped += 1;
    }
  }
  return { entries, skipped };
}

// What ospec costs per unit over several sessions: the figure a later measure
// compares, since the peak of a session follows the size of its change.
function ospecUnits(sessions) {
  const units = new Map();
  for (const session of sessions) {
    for (const origin of session.origins.filter((entry) => entry.ospec)) {
      const key = `${origin.group}\0${origin.name}`;
      const unit = units.get(key) || { group: origin.group, name: origin.name, count: 0, tokens: 0 };
      unit.count += origin.count;
      unit.tokens += origin.tokens;
      units.set(key, unit);
    }
  }
  return [...units.values()]
    .map((unit) => ({ ...unit, tokens_per_unit: Math.round(unit.tokens / unit.count) }))
    .sort((a, b) => b.tokens - a.tokens || a.name.localeCompare(b.name));
}

module.exports = { GROUPS, SCHEMA, classifyBash, measureSession, ospecUnits, parseTranscript };
