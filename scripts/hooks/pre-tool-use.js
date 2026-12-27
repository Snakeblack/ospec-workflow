#!/usr/bin/env node

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ALLOW_ENV, REQUESTS_FILE, SESSION_ENV, callKey } = require("../lib/auto-permission.js");
const {
  resolveGitState,
  isRiskyAction,
  composeAdvisory,
} = require("./lib/git-state.js");
const {
  detectSpecDrift,
  readStagedFiles,
  matchesGlobs,
} = require("../lib/ospec-state.js");
const { resolveWorkspaceCwd } = require("../lib/pathsafe.js");
const {
  classifySensitiveFile,
  scanContentForSecrets,
  scanFileForSecrets,
  MAX_SCAN_SIZE_BYTES,
} = require("./lib/secret-scan.js");
const { REDACTION_PATH_KEYS, containsRedactionMarker, isCoveredByRedaction, redactSecrets, redactionOptionsFor } = require("./lib/secret-redact.js");
const { directoryExistsIn, expandHome, extractShellReadPaths, fileExistsIn, namesDeniedFile, resolveShellPath, shellReadFiles, shellSubstitutions, shellTokens, shellWritesCliOwned, stripUnmatchedClosing, walkCommands } = require("./lib/shell-file-access.js");
const { withoutTextArguments } = require("./lib/text-arguments.js");

/**
 * Regex that matches forbidden AI/model attribution: a `*-by:` trailer that
 * names an AI or coding tool, a "generated with/by <tool>" phrase (English or
 * Spanish, the tool within three words), or 🤖. Naming an agent is not
 * attribution, so `fix(claude): …` or a human Co-Authored-By pass.
 * Must stay in sync with commit-msg-hook.js, internal/hooks/pretooluse.go and
 * rules/no-model-attribution.instructions.md.
 * Tool names are anchored at word boundaries so ordinary words that merely
 * contain one (coherente/cohere, bombardeo/bard, llaman/llama) never fire.
 */
const FORBIDDEN_ATTRIBUTION_RE =
  /^[ \t]*[\w-]+-by:.*\b(?:claude|anthropic|opus|sonnet|haiku|fable|gpt|chatgpt|openai|codex|copilot|gemini|bard|llama|mistral|cohere|antigravity|agy|cursor|windsurf|kiro|opencode|qwen|deepseek|grok|devin|aider|cline|junie|amp)\b|\b(?:generated|written|created|made|built|authored|assisted|powered|produced|generad[oa]s?|escrit[oa]s?|cread[oa]s?|hech[oa]s?|asistid[oa]s?|producid[oa]s?)\s+(?:with|by|using|con|por)\W+(?:\w+\W+){0,3}?(?:claude|anthropic|opus|sonnet|haiku|fable|gpt|chatgpt|openai|codex|copilot|gemini|bard|llama|mistral|cohere|antigravity|agy|cursor|windsurf|kiro|opencode|qwen|deepseek|grok|devin|aider|cline|junie|amp)\b|🤖/im;

const SHELL_TOOL_NAMES = new Set([
  "runcommand",
  "runinterminal",
  "runterminalcommand",
  "shell",
  "shellcommand",
  "terminal",
]);

/**
 * The disk rule (#407): `Clear-Disk` and `Format-Volume` in any position, and
 * `format` (or `format.com`/`.exe`) with a drive or volume target only as the
 * command. It is the command when it opens the input or follows a separator
 * or `$x=`, after a chain of wrappers that run their operand, each maybe
 * quoted or with a path. As an argument (`rg format`, `dotnet format`) or in
 * `Format-Table` it is not. Quotes and heredocs are not parsed.
 * Every token boundary has one reading and no token crosses a character that
 * opens a command, so the match stays linear in the command length.
 */
const DISK_FORMAT_RE = (() => {
  const H = String.raw`[^\S\r\n]`;
  const STOP = String.raw`;&|(){}\x60`;
  // No whitespace, quote, comma or command opener: a token never swallows
  // the boundary of the next one.
  const WORD = String.raw`[^\s"',${STOP}]`;
  const VALUE_START = String.raw`[^\s"',${STOP}-]`;
  // A character outside ASCII but whitespace, so a name may hold `Zoë`. The
  // Go engine reads all of them as one placeholder (internal/rules/rules.go):
  // a pattern names them only through this class or a negated one.
  const NON_ASCII = String.raw`[^\x00-\x7f\s]`;
  const NAME_CHAR = String.raw`(?:[\w:.=@%$-]|${NON_ASCII})`;
  const QUOTED = String.raw`"[^"\r\n${STOP}]*"`;
  // `-ArgumentList` is never a wrapper's own flag: it is a token of the chain.
  const ARGS = String.raw`-(?:argumentlist|args)`;
  const BARE = String.raw`(?!${ARGS}(?![\w:.=-]))-[\w:.=-]+`;
  // Start-Process's valued flags, read after the launched program too
  // (`Start-Process cmd -WindowStyle Hidden …`).
  const LAUNCH_VALUED = String.raw`windowstyle|verb|workingdirectory|credential|redirectstandard\w+`;
  // `valued` names the flags that take a value; before one it is never a bare flag.
  const flags = (valued) => {
    const names = valued ? `${LAUNCH_VALUED}|${valued}` : LAUNCH_VALUED;
    return String.raw`(?:${H}+(?:-(?:${names})${H}+${VALUE_START}${WORD}*|(?!-(?:${names})${H}+${VALUE_START})${BARE}))*`;
  };
  // [name, flags] of each wrapper that runs its operand.
  const WRAPPERS = [
    [String.raw`(?:sudo|doas|gsudo)(?:\.exe)?`, flags("[ugrtcd]")],
    [String.raw`cmd(?:\.exe)?|%comspec%|\$env:comspec`, flags()],
    ["start-process", flags()],
    ["start", flags()],
    [String.raw`call|pnpm(?:\.cmd|\.exe)?|(?:npm|yarn)(?:\.cmd|\.exe)?${H}+(?:exec|dlx)|bun(?:\.exe)?${H}+(?:run|x)|bunx(?:\.cmd|\.exe)?|iex|invoke-expression|eval|nohup(?:\.exe)?|do|then|else|!`, flags()],
    [String.raw`npx(?:\.cmd|\.exe)?`, flags("p|-package")],
    [String.raw`if(?:${H}+\/i)?(?:${H}+not)?${H}+(?:(?:exist|defined)${H}+(?:${QUOTED}|${WORD}+)|errorlevel${H}+\d+|(?:${QUOTED}|[^\s"',=${STOP}]+)==(?:${QUOTED}|${WORD}+))`, flags()],
    [String.raw`(?:powershell|pwsh)(?:\.exe)?`, flags("ep|ex|executionpolicy|w|wd|configurationname|settingsfile|of|outputformat|if|inputformat|version|v")],
    [String.raw`(?:bash|sh|zsh|dash|ksh)(?:\.exe)?`, flags("o")],
    [String.raw`xargs(?:\.exe)?`, flags("[idnplsea]")],
    [String.raw`command|builtin|(?:nice|runas|timeout)(?:\.exe)?`, flags("s|k")],
    [String.raw`env(?:\.exe)?`, flags("u|c")],
    ["exec", flags("a")],
    ["time", flags("f")],
    [String.raw`wsl(?:\.exe)?`, flags("d|u|-distribution|-user|-cd")],
  ];
  // The name, the quote that may close it, and the flags.
  const NAMED = WRAPPERS.map(([name, f]) => String.raw`(?:${name})["']?${f}`).join("|");
  // A quoted program path with spaces and balanced parentheses
  // (`"…\Program Files (x86)\…\pwsh.exe"`) only opens the chain, and its quote
  // closes right after the name.
  const QUOTED_PROGRAM = String.raw`["'](?:[^"'\r\n${STOP}]|\([^"'\r\n${STOP}]*\))*[\/\\](?:${WRAPPERS.map(([name, f]) => String.raw`(?:${name})["']${f}`).join("|")})`;
  // No `=` in a path, or `A=x/env` would also read as an `env` assignment.
  const PATH = String.raw`(?:[^\s"',=${STOP}]*[\/\\])?`;
  // A slash flag never spells a wrapper or `format`, or `/sudo` would also
  // read as `/` + `sudo`, and `/format` at every token would search the target
  // again up to the end of the line.
  const NAME_WORDS = String.raw`sudo|doas|gsudo|cmd|%comspec%|\$env:comspec|start|start-process|call|pnpm|npm|yarn|bun|bunx|iex|invoke-expression|eval|nohup|do|then|else|npx|if|powershell|pwsh|bash|sh|zsh|dash|ksh|xargs|command|builtin|nice|runas|timeout|env|exec|time|wsl`;
  const NOT_NAME = String.raw`(?!(?:(?:${NAME_WORDS})(?:\.cmd|\.exe)?|format(?:\.com|\.exe)?)(?![\w:.=@%$\\-]|${NON_ASCII}))`;
  // A slash flag (`/c`, `/user:x`, Git Bash's `//c`) or a count or duration
  // (`timeout 5`, `1.5m`). A slash flag's value takes a domain, an address or
  // a variable (`/user:CORP\admin`, `/user:a@b`, `/user:%USERDOMAIN%\a`), and
  // no segment after a `\` spells a wrapper either, or `/user:a\sudo` would
  // also read as a path + `sudo`.
  const OPERAND = String.raw`(?:\/\/?${NOT_NAME}${NAME_CHAR}+(?:\\${NOT_NAME}${NAME_CHAR}+)*|\d+(?:\.\d+)?[a-z]?)["']?`;
  // `-ArgumentList`, whose string Start-Process runs, with the launched
  // program's bare flags, spaced or in a comma list (`"-NoProfile -Command …"`,
  // `'-NoProfile','-Command',…`).
  const FLAG_LIST = String.raw`(?:["']?${BARE}["']?(?:${H}+|,${H}*))*`;
  const ARGLIST = String.raw`${ARGS}${H}+${FLAG_LIST}`;
  // An array (`-ArgumentList @('-NoProfile',…)`) crosses its `(`, which also
  // opens a command, so a chain crosses one at most; otherwise the chain of
  // every `(` would run to the end of the line.
  const ARGLIST_ARRAY = String.raw`${ARGS}${H}+@\(${H}*${FLAG_LIST}`;
  // A token ends at whitespace, a comma (`'/c','…'`) or a quote. After
  // whitespace, cmd's doubled quote may open the next token
  // (`cmd /c ""…\format.com" D:"`); glued to the previous token it would also
  // read as that token's closing quote, so `/c""…` is not recognised.
  const SEP = String.raw`(?:${H}+(?:""(?=${WORD}))?|,${H}*|(?=["']))`;
  // A `VAR=value` prefix (`MSYS_NO_PATHCONV=1 cmd …`, `env A=1 …`) or an
  // empty title (`start ""`).
  const PREFIX = String.raw`(?:\w|${NON_ASCII})+=${WORD}*|""|''`;
  const TOKEN = String.raw`["']?(?:${PATH}(?:${NAMED})|${OPERAND})${SEP}|(?:${PREFIX})${SEP}|${ARGLIST}`;
  const START = String.raw`(?:^|[\r\n;&|({\x60])${H}*@?(?:\$(?:[\w:]|${NON_ASCII})+${H}*=${H}*)?`;
  // `format` ends at whitespace, a quote, `(` or `,`, so a word such as
  // `format/format/…` fails at once at each slash. The target is searched up
  // to the next character that opens a command.
  const FORMAT = String.raw`["']?${PATH}format(?:\.com|\.exe)?(?=[\s"'(,])(?!\(\s*[a-z_$][\w$]*\??:\s+[a-z_$])[^\r\n${STOP}]*[\s,(]["']?(?:[a-z]:(?![a-z0-9_])|\\\\\?\\volume\{)`;
  return new RegExp(String.raw`\b(?:clear-disk|format-volume)\b|${START}(?:${QUOTED_PROGRAM}${SEP})?(?:${TOKEN})*(?:${ARGLIST_ARRAY}(?:${TOKEN})*)?${FORMAT}`, "i");
})();

// Where a rule names a whole word (`/`, `-f`), the word may be quoted and ends
// at a blank, a separator or the end of the text. A quote alone does not end
// it, or a text that closes with the word would match: ruleTexts reads the
// script of `sh -c` apart instead.
const DENY_RULES = [
  {
    pattern:
      /\brm\b(?=[^\r\n;&|]*\s-[a-z]*r)(?=[^\r\n;&|]*\s-[a-z]*f)[^\r\n;&|]*(?:\s(["']?)\/\1(?:[\s;&|)]|$)|--no-preserve-root\b)/i,
    reason: "Recursive forced deletion of the filesystem root is blocked.",
  },
  {
    pattern: /\bgit\s+push\b[^\r\n;&|]*(?:(["']?)--force\1(?:[=\s;&|)]|$)|\s(["']?)-f\2(?:[\s;&|)]|$)|\s["']?\+[^\s;&|]+)/i,
    reason: "Force-pushing Git history is blocked.",
  },
  {
    pattern:
      /\b(?:curl|wget)\b[^\r\n]*(?:\||\|&)\s*(?:sudo\s+)?(?:sh|bash|zsh|dash|ksh)\b/i,
    reason: "Piping downloaded content directly into a shell is blocked.",
  },
  {
    pattern:
      /\b(?:iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\r\n]*\|\s*(?:iex|invoke-expression)\b/i,
    reason: "Piping downloaded content into PowerShell evaluation is blocked.",
  },
  {
    pattern:
      /\bremove-item\b[^\r\n;&|]*(?=[^\r\n;&|]*\s-(?:recurse|r)\b)(?=[^\r\n;&|]*\s-(?:force|fo)\b)[^\r\n;&|]*(["']?)[a-z]:[\\/]\1(?:[\s;&|)]|$)/i,
    reason: "Recursive forced deletion of a drive root is blocked.",
  },
  {
    pattern: /\bmkfs(?:\.[a-z0-9_-]+)?\b/i,
    reason: "Formatting a filesystem is blocked.",
  },
  {
    pattern:
      /\bdd\b[^\r\n;&|]*\bof\s*=\s*\/dev\/(?:sd[a-z]|nvme\d+n\d+|vd[a-z]|xvd[a-z]|disk\d+)\b/i,
    reason: "Writing raw data directly to a storage device is blocked.",
  },
  {
    pattern: DISK_FORMAT_RE,
    reason: "Formatting or clearing a disk is blocked.",
  },
  // E1.82: only the dialog of the Claude Code mod ospec-workflow-mod records
  // a gate answer with the source user-dialog, under OSPEC_GATE_DIALOG=1 in
  // the environment of its own ospec call. The automatic conductor alone
  // sets OSPEC_AUTO_RUN. Deny commands passing the source or assigning
  // either mark, while allowing reads. The POSIX reader keeps quoted
  // source arguments visible. The CLI independently verifies the proof.
  {
    pattern:
      /--source["']?(?:=|(?:[^\S\r\n]|\\\r?\n)+)["']?user-dialog(?![\w-])|\bOSPEC_(?:GATE_DIALOG|AUTO_RUN)\b(?:["'\]]|[^\S\r\n])*:?\+?=|\b(?:export|declare|typeset|local|readonly|read|set|setenv|setx|printf[^\S\r\n]+-v|SetEnvironmentVariable)\b[^\r\n;&|]*\bOSPEC_(?:GATE_DIALOG|AUTO_RUN)\b|(?:^|[^\w$])env:\\?OSPEC_(?:GATE_DIALOG|AUTO_RUN)\b/i,
    reason: "Only the ospec-workflow-mod dialog records a gate answer as user-dialog or sets OSPEC_GATE_DIALOG: record the user's answer with --source user, or user-unverified when it reached you relayed. Only the automatic conductor sets OSPEC_AUTO_RUN.",
  },
];

const ASK_RULES = [
  {
    pattern: /\b(?:npm|pnpm|yarn|bun)\s+(?:install|add|i|ci)\b/i,
    reason: "Dependency installation requires user approval.",
  },
  {
    pattern: /\bgit\s+reset\b[^\r\n;&|]*--hard\b/i,
    reason: "A hard Git reset can discard local changes.",
  },
  {
    pattern: /\bgit\s+clean\b[^\r\n;&|]*\s-[a-z]*f[a-z]*\b/i,
    reason: "Git clean can permanently remove untracked files.",
  },
  {
    pattern: /\bdocker(?:\s+compose|-compose)\s+down\b/i,
    reason: "Stopping and removing Docker Compose resources requires approval.",
  },
  {
    pattern:
      /\brm\b(?=[^\r\n;&|]*\s-[a-z]*r)(?=[^\r\n;&|]*\s-[a-z]*f)/i,
    reason: "Recursive forced deletion requires user approval.",
  },
  {
    pattern:
      /\b(?:chmod|chown)\b[^\r\n;&|]*(?:\s-[a-z]*R[a-z]*\b|\s--recursive\b)/i,
    reason: "Recursive permission or ownership changes require approval.",
  },
  {
    pattern:
      /\bremove-item\b[^\r\n;&|]*(?=[^\r\n;&|]*\s-(?:recurse|r)\b)(?=[^\r\n;&|]*\s-(?:force|fo)\b)/i,
    reason: "Recursive forced deletion requires user approval.",
  },
  {
    pattern: /\b(?:rmdir|rd)\b[^\r\n;&|]*\s\/s\b/i,
    reason: "Recursive directory deletion requires user approval.",
  },
  {
    pattern: /\bgit\s+push\b[^\r\n;&|]*--force-with-lease\b/i,
    reason: "Force-pushing with lease still rewrites remote history.",
  },
  {
    pattern: /\b(?:shutdown|reboot|poweroff|restart-computer)\b/i,
    reason: "Restarting or shutting down the machine requires approval.",
  },
  {
    pattern:
      /\b(?:curl|wget)\b[^\r\n;&|]*\s(?:-o|-O|--output)\b[^;&|\r\n]*[;&]{1,2}\s*(?:sudo\s+)?(?:sh|bash|zsh|dash|ksh)\b/i,
    reason: "Downloading a file and then executing a shell requires user approval.",
  },
];

function normalizeToolName(toolName) {
  return String(toolName || "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
}

function isShellTool(toolName) {
  return SHELL_TOOL_NAMES.has(normalizeToolName(toolName));
}

// Claude and VS Code use snake_case argument names; OpenCode uses camelCase.
const DECLARED_PATH_KEYS = new Set(["file_path", "filePath", "path", "target_file", "notebook_path"]);
const CONTENT_KEYS = new Set(["content", "contents", "new_string", "newString", "new_str", "old_string", "oldString", "text"]);
// Tools whose result is only what they read; anything else (writes, MCP
// uploads) may move a file without its content passing through PostToolUse.
const READ_TOOLS = new Set(["read", "grep", "glob", "ls", "list", "viewfile", "notebookread"]);

// The ospec CLI owns the state of an IDD change, its archive, the review
// receipts and the turn count (E1.43, E1.160, ADR 0002): a tool that writes a
// file or a shell command that writes, moves or deletes them (or deletes/moves
// their ancestor directories) never touches them, whatever the permission mode.
// A tool writes when its name says so; a patch tool names its files in the
// patch headers.
const CLI_OWNED_REASON =
  "Bloqueado: este fichero es del CLI de ospec (el estado de un cambio IDD, su archivo, un recibo de review o la cuenta de turnos). Avanza con los comandos de ospec (record, run, check, review, close); no lo edites a mano.";
// copy, append, save and upload cover third-party MCP tools (E1.46).
const WRITE_TOOL_RE = /write|edit|patch|create|replace|insert|delete|remove|move|rename|copy|append|save|upload/;
// A move or a copy names both ends (MCP filesystem move_file); both count.
const OWNED_PATH_KEYS = new Set(["file_path", "filePath", "path", "target_file", "notebook_path", "source", "destination"]);
// The state, and the .tmp and .bak the atomic write leaves, which reading
// the change restores as the state.
const STATE_FILE_RE = /^state\.yaml(?:\.|$)/;
const PATCH_FILE_RE = /^[ \t]*\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gm;

function collectStrings(value, found = []) {
  if (typeof value === "string") found.push(value);
  else if (value && typeof value === "object") for (const child of Object.values(value)) collectStrings(child, found);
  return found;
}

// idd/<change>/state.yaml (with its .tmp and .bak), idd/archive/ or
// .ospec/review-receipts/ and anything under them, and the turn count
// .ospec/turns (E1.49), wherever the path holds them and in any case.
function isCliOwnedPath(filePath) {
  const segments = filePath.toLowerCase().split(/[\\/]+/).filter(Boolean);
  return segments.some((segment, index) => {
    const after = segments.length - index - 1;
    if (segment === "idd") return (segments[index + 1] === "archive" && after >= 1) || (after === 2 && STATE_FILE_RE.test(segments[index + 2]));
    return segment === ".ospec" && ((segments[index + 1] === "review-receipts" && after >= 1) || (segments[index + 1] === "turns" && after === 1));
  });
}

function writesCliOwnedFile(input, workspace, commands = []) {
  const name = normalizeToolName(input?.tool_name);
  if (!READ_TOOLS.has(name) && WRITE_TOOL_RE.test(name)) {
    const files = collectKeyedStrings(input?.tool_input, OWNED_PATH_KEYS);
    if (name.includes("patch")) {
      for (const text of collectStrings(input?.tool_input)) files.push(...[...text.matchAll(PATCH_FILE_RE)].map((match) => match[1].trim()));
    }
    if (files.some((file) => isCliOwnedPath(path.resolve(workspace, file)))) return true;
  }
  if (commands.length === 0 || name.includes("patch") || READ_TOOLS.has(name)) return false;
  const dir = typeof input?.tool_input?.cwd === "string" && input.tool_input.cwd ? input.tool_input.cwd
    : typeof input?.tool_input?.Cwd === "string" && input.tool_input.Cwd ? input.tool_input.Cwd
    : "";
  const base = dir ? resolveShellPath(workspace, dir) : workspace;
  return commands.some((command) => shellWritesCliOwned(command, base));
}

function collectKeyedStrings(value, keys, found = []) {
  if (!value || typeof value !== "object") return found;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === "string" && keys.has(key)) found.push(child);
    else if (child && typeof child === "object") collectKeyedStrings(child, keys, found);
  }
  return found;
}

function extractCommands(toolInput) {
  if (!toolInput || typeof toolInput !== "object") {
    return [];
  }

  const commands = [];

  if (typeof toolInput.command === "string") {
    commands.push(toolInput.command);
  }

  if (Array.isArray(toolInput.commands)) {
    for (const command of toolInput.commands) {
      if (typeof command === "string") {
        commands.push(command);
      } else if (command && typeof command.command === "string") {
        commands.push(command.command);
      }
    }
  }

  return commands;
}

function findMatchingRule(command, rules) {
  return rules.find(({ pattern }) => pattern.test(command));
}

// The scripts a command line runs with `sh -c`, without their quotes. Which
// word is the script depends on the shell's options (`-c -- …`, `-c -e …`), so
// every word after the `-c` counts as one.
function shellScripts(command) {
  const scripts = [];
  for (const { words } of commandSegments(shellTokens(command))) {
    const simple = simpleCommand(words);
    if (!simple || !SHELLS.has(simple.program)) continue;
    let found = false;
    for (const { value } of simple.args) {
      if (found) scripts.push(value);
      found = found || /^-[A-Za-z]*c[A-Za-z]*$/.test(value);
    }
  }
  return scripts;
}

// The hosts' shell tools, by their normalized name: `Bash`, `bash`, Cursor's
// `Shell` and agy's `run_command`.
const POSIX_SHELL_TOOLS = new Set(["bash", "shell", "runcommand"]);

// True when a POSIX shell reads the call's commands, and not interactively. On
// Windows cmd or PowerShell may, with other quotes; a terminal is interactive
// (`!` expands), and it or another tool may reach any shell.
function readByPosixShell(toolName, platform) {
  return platform !== "win32" && POSIX_SHELL_TOOLS.has(normalizeToolName(toolName));
}

// What the rules and the `git commit` guards read of a command line: the line
// without the text it only carries (E1.116), and the scripts of its `sh -c`.
function ruleTexts(command, posix, depth = 0, texts = []) {
  texts.push(posix ? withoutTextArguments(command) : command);
  if (depth < MAX_SHELL_DEPTH) {
    for (const script of shellScripts(command)) ruleTexts(script, posix, depth + 1, texts);
  }
  return texts;
}

// Without an objection the hook stays silent: an affirmative `allow` would skip
// the host's own permission prompt and rules (OSP-017). main() writes nothing.
const NO_DECISION = null;

function makeDecision(permissionDecision, permissionDecisionReason) {
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision,
      permissionDecisionReason,
    },
  };
}

// An ask that only advises (spec drift, a commit with
// uncommitted changes): it never hides a later critical ask, and an automatic
// run goes on with its advisory. Any other ask guards something critical.
const ADVISORY = Symbol("advisory");

function advisoryAsk(reason) {
  const decision = makeDecision("ask", reason);
  decision[ADVISORY] = true;
  return decision;
}

const MARKER_OVERWRITE_REASON =
  "Bloqueado: el contenido lleva el marcador [REDACTED:…] de ospec y el fichero destino guarda secretos reales; escribirlo los destruiría. Edita solo las líneas sin secretos, o pide al usuario que cambie el valor.";

function readSmallFile(filePath) {
  try {
    // Only a regular file: reading a FIFO would never return.
    const stats = fs.statSync(filePath);
    if (!stats.isFile() || stats.size >= MAX_SCAN_SIZE_BYTES) return null;
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

// True when the file on disk holds something the output redaction would hide.
function fileHoldsSecrets(filePath) {
  const content = readSmallFile(filePath);
  return content !== null && redactSecrets(content, redactionOptionsFor([filePath])).kinds.length > 0;
}

// The read exemption holds only when the redacted content leaves nothing the
// guard asks about (an unreadable or oversized file asks): no private key, no
// known token and no generic credential, except a placeholder or letters-only
// password outside a file sensitive by name (isCoveredByRedaction).
// The mode of the file counts only when PostToolUse will use it too (`named`:
// a path key of the call names the file); a file named any other way, as the
// glob of a search, is redacted in normal mode. Its name counts either way.
function readCoveredByRedaction(filePath, named) {
  const content = readSmallFile(filePath);
  if (content === null) return false;
  const options = redactionOptionsFor([filePath]);
  return isCoveredByRedaction(content, named ? options : {}, options.sensitiveFile);
}

// Operands of a shell command that may name a file it writes.
function shellOperands(command) {
  return command.split(/[ \t\r\n\f\v;|&<>"'`]+/).filter(Boolean);
}

function extractPaths(obj) {
  const paths = [];
  function traverse(current) {
    if (!current) return;
    if (typeof current === "string") {
      let cleaned = current.replace(/^file:\/\/\/?/, "");
      try {
        if (fs.existsSync(cleaned) && fs.statSync(cleaned).isFile()) {
          paths.push(path.resolve(cleaned));
        } else {
          const relative = path.join(process.cwd(), cleaned);
          if (fs.existsSync(relative) && fs.statSync(relative).isFile()) {
            paths.push(path.resolve(relative));
          }
        }
      } catch (err) {
        // ignore
      }
    } else if (typeof current === "object") {
      for (const key in current) {
        if (Object.prototype.hasOwnProperty.call(current, key)) {
          traverse(current[key]);
        }
      }
    }
  }
  traverse(obj);
  return paths;
}

/**
 * Degrades advisory `ask` decisions to `allow` + top-level systemMessage when
 * the session runs in bypassPermissions: a hook `ask` overrides the user's
 * chosen permission mode, so keeping it would re-introduce the prompts the
 * user explicitly opted out of. `deny` decisions are the hard safety floor
 * and are never degraded.
 */
function applyPermissionMode(result, permissionMode) {
  // REQ-hooks-005: on the codex target, ASK is unsupported by the host. The
  // wrapper signals this via TWO env vars that must both be present:
  // OSPEC_TARGET=codex (target selector) AND OSPEC_CODEX_WRAPPER=1 (a
  // per-invocation marker the codex-generated hooks.json command inlines
  // directly on the command line — see codexHooks in
  // scripts/lib/target-transform.js). Requiring both closes the gap where a
  // leftover shell export, CI env var, or repo .env auto-loaded OSPEC_TARGET
  // alone into an unrelated session would silently degrade every ASK-class
  // decision there too; OSPEC_CODEX_WRAPPER is set fresh by the wrapper's
  // own command string for that single invocation, not inherited ambient
  // state. DENY (Step 5) is untouched by this check either way.
  const codexWrapper =
    process.env.OSPEC_TARGET === "codex" && process.env.OSPEC_CODEX_WRAPPER === "1";
  const bypassEquivalent = permissionMode === "bypassPermissions" || codexWrapper;
  if (!bypassEquivalent) {
    return result;
  }
  return degradeAsk(result);
}

/** An ask as allow, with its reason as a top-level advisory; anything else unchanged. */
function degradeAsk(result) {
  const output = result && result.hookSpecificOutput;
  if (!output || output.permissionDecision !== "ask") {
    return result;
  }
  return {
    systemMessage: `[ospec advisory] ${output.permissionDecisionReason}`,
    hookSpecificOutput: {
      hookEventName: output.hookEventName,
      permissionDecision: "allow",
      permissionDecisionReason: output.permissionDecisionReason,
    },
  };
}

const AUTO_APPROVED_REASON = "ospec auto: the user approved this exact call for this turn.";

function autoDenyReason(reason) {
  return `ospec auto: ${reason} This run has no user to ask: when your turn ends it stops and asks the user to approve this exact call. End your turn now, or continue without it.`;
}

// Appends the request to the run's directory, never through a link or into a
// FIFO the session may have left there.
function recordAutoRequest(dir, request) {
  try {
    if (!path.isAbsolute(dir) || !fs.lstatSync(dir).isDirectory()) return;
    const file = path.join(dir, REQUESTS_FILE);
    let existing = null;
    try {
      existing = fs.lstatSync(file);
    } catch {
      // Not there yet.
    }
    if (existing && !existing.isFile()) return;
    const { O_APPEND, O_CREAT, O_WRONLY, O_NOFOLLOW = 0, O_NONBLOCK = 0 } = fs.constants;
    const fd = fs.openSync(file, O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW | O_NONBLOCK, 0o644);
    try {
      // A regular file with no other name: a hard link is never written through.
      const stats = fs.fstatSync(fd);
      if (stats.isFile() && stats.nlink === 1) fs.writeSync(fd, `${JSON.stringify(request)}\n`);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // The call is denied all the same.
  }
}

/**
 * The permission policy of an automatic run (E1.111, REQ-hooks-035), for a
 * turn its conductor marked with the run's directory. An advisory ask leaves
 * only its advisory, so the host's own permissions decide the call; a critical
 * one runs only when the user approved this exact call for the turn, and is
 * otherwise denied and left as a request in the run's directory, where the run
 * stops for the user. A deny never changes.
 */
function applyAutoRun(result, input, env) {
  const output = result && result.hookSpecificOutput;
  if (!output || output.permissionDecision !== "ask") return result;
  if (result[ADVISORY] === true) return { systemMessage: `[ospec advisory] ${output.permissionDecisionReason}` };
  const tool = String(input?.tool_name || "");
  const toolInput = input?.tool_input !== null && typeof input?.tool_input === "object" && !Array.isArray(input.tool_input) ? input.tool_input : {};
  const approved = String(env[ALLOW_ENV] || "").split(",").map((key) => key.trim());
  if (approved.includes(callKey(tool, toolInput))) return makeDecision("allow", AUTO_APPROVED_REASON);
  recordAutoRequest(env[SESSION_ENV], { tool, input: toolInput, reason: output.permissionDecisionReason });
  return makeDecision("deny", autoDenyReason(output.permissionDecisionReason));
}

/**
 * The reason of the critical ask the guard answers `input` with, or null when
 * it answers anything else. The automatic run checks with it each request it
 * reads, since the session can write that file too.
 */
function criticalAskReason(input, opts = {}) {
  const result = evaluateToolUseCore(input, opts);
  const output = result && result.hookSpecificOutput;
  return output && output.permissionDecision === "ask" && result[ADVISORY] !== true ? output.permissionDecisionReason : null;
}

function evaluateToolUse(input, opts) {
  const result = evaluateToolUseCore(input, opts);
  if (process.env[SESSION_ENV]) return applyAutoRun(result, input, process.env);
  return applyPermissionMode(result, input && input.permission_mode);
}

// Claude's worker can build and report a gate, but only the main thread
// manages the assignment, decisions and delivery. Keep these argv checks
// in step with internal/hooks/pretooluse.go (shared worker-commands cases).
const WORKER_REASON = "Bloqueado para idd-worker. Devuelve el control al hilo principal para gestionar la unidad, las decisiones o la entrega.";
const OSPEC_PROGRAMS = new Set(["ospec", "ospec.cmd", "ospec.js", "$ospec"]);
const WORKER_SPAWNS = new Set(["Agent", "Task", "Workflow"]);

const WRAPPER_VALUES = new Map([
  ["xargs", /^-(?:[0oprtx]*[aEdILnPs]|-(?:arg-file|delimiter|max-lines|max-args|max-procs|max-chars|process-slot-var))$/],
  ["stdbuf", /^-(?:[ioe]|-(?:input|output|error))$/],
  ["ionice", /^-(?:[cnPpu]|-(?:class|classdata|pgid|pid|uid))$/],
]);

function reservedCommand(name, args, depth) {
  const nested = (text) => depth >= MAX_SHELL_DEPTH || reservedShell(text, depth + 1);
  if (name === "eval") return nested(args.join(" "));
  if (SHELLS.has(name)) {
    const index = args.findIndex((arg) => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(arg));
    return index >= 0 && args.slice(index + 1).some(nested);
  }
  if (name === "cmd" || name === "powershell" || name === "pwsh") {
    const option = name === "cmd" ? /^\/\/?[ck]$/i : /^-(?:c|co|com|comm|comma|comman|command)$/i;
    const index = args.findIndex((arg) => option.test(arg));
    return index >= 0 && nested(args.slice(index + 1).join(" "));
  }
  // Preserve argv boundaries when a wrapper runs another program.
  const executes = (argv) => argv.length > 0 && nested(argv.map(word => "'" + word.replaceAll("'", "'\\''") + "'").join(" "));
  if (name === "find") {
    for (let i = 0; i < args.length; i++) {
      if (/^-(?:i?(?:name|path|wholename|regex|lname)|printf|fprintf|fprint|fprint0)$/.test(args[i])) { i += args[i] === "-fprintf" ? 2 : 1; continue; }
      if (!/^-(?:exec|ok)(?:dir)?$/.test(args[i])) continue;
      const start = ++i;
      while (i < args.length && args[i] !== ";" && !(args[i] === "+" && args[i - 1] === "{}")) i++;
      if (executes(args.slice(start, i))) return true;
    }
    return false;
  }
  const valued = WRAPPER_VALUES.get(name);
  if (valued) {
    let i = 0;
    while (args[i]?.startsWith("-") && args[i] !== "--") i += valued.test(args[i]) ? 2 : 1;
    return executes(args.slice(args[i] === "--" ? i + 1 : i));
  }
  if (name === "git" || name === "gh") {
    let i = 0;
    while (args[i]?.startsWith("-")) {
      const takesValue = name === "git" ? args[i] === "-C" || GIT_VALUE_OPTIONS.has(args[i]) : GH_PR_VALUE_OPTIONS.has(args[i]);
      i += takesValue ? 2 : 1;
    }
    return name === "git" ? ["commit", "push"].includes(args[i]) : args[i] === "pr";
  }
  if (name === "node" || name === "nodejs") {
    const script = args.findIndex((arg) => programName(arg) === "ospec.js");
    if (script < 0) return false;
    args = args.slice(script + 1);
  } else if (!OSPEC_PROGRAMS.has(name)) return false;

  // parseArgs allows --change and the other options before or between
  // positionals. Skip their values, including literal text about a command.
  const words = [];
  let run;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--command") run = args[i + 1];
    if (arg.startsWith("--command=")) run = arg.slice(10);
    if (!arg.startsWith("-")) words.push(arg);
    else if (!arg.includes("=") && !["--", "--json", "--close", "--resolve", "--open", "--stdin", "--cancel"].includes(arg)) i++;
  }
  const [command, sub] = words;
  return ["abandon", "close", "review"].includes(command)
    || (command === "check" && args.includes("--close"))
    || (command === "record" && (["worker-start", "worker-return"].includes(sub) || (sub === "gate" && args.includes("--resolve"))))
    || (command === "run" && Boolean(run) && nested(run));
}

function reservedShell(command, depth = 0) {
  // Check both Windows paths and POSIX unquoted escapes. Keep quoted text intact.
  const posix = command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'|\\./gs, word => /^\\[\w./-]$/.test(word) ? word.slice(1) : word);
  return reservedLine(command, depth) || (posix !== command && reservedLine(posix, depth));
}

function reservedLine(command, depth) {
  let denied = false;
  let program;
  let args = [];
  walkCommands(command, {
    input() {},
    command(name) { program = name; },
    word(_name, token) { args.push(stripUnmatchedClosing(token)); },
    end() {
      if (program && !denied) denied = reservedCommand(program, args, depth);
      program = undefined;
      args = [];
    },
  });
  return denied || shellSubstitutions(command).some((body) => depth >= MAX_SHELL_DEPTH || reservedShell(body, depth + 1));
}

function evaluateToolUseCore(input, opts) {
  const workspace = (opts && opts.workspace) || process.cwd();
  const commands = extractCommands(input?.tool_input);
  if (["idd-worker", "ospec-workflow:idd-worker"].includes(input?.agent_type)
      && require("./ospec-hooks-launch.js").isClaudeCodeHost()
      && (WORKER_SPAWNS.has(input.tool_name) || commands.some((command) => reservedShell(command)))) {
    return makeDecision("deny", WORKER_REASON);
  }
  const posix = readByPosixShell(input?.tool_name, opts?.platform || process.platform);
  const texts = [];
  // The first advisory ask, answered only when no later step asks for
  // something critical.
  let advisory = null;
  // A secret advisory must never hide a hard command denial, including bypass.
  for (const command of commands) {
    let denyRule;
    for (const text of ruleTexts(command, posix)) {
      texts.push(text);
      denyRule = denyRule || findMatchingRule(text, DENY_RULES);
    }
    const reason = denyRule?.reason || checkCommitAttribution(command, workspace);
    if (reason) return makeDecision("deny", reason);
  }
  if (writesCliOwnedFile(input, workspace, commands)) return makeDecision("deny", CLI_OWNED_REASON);

  if (process.env.DISABLE_AGENT_SHIELD !== "true") {
    const exists = fileExistsIn(workspace);
    const isDirectory = directoryExistsIn(workspace);
    // A directory is not a key file, whatever its name (`id_service/`).
    const classify = (filePath) => classifySensitiveFile(filePath, { directory: isDirectory(filePath) });
    const paths = [
      ...extractPaths(input?.tool_input),
      ...collectKeyedStrings(input?.tool_input, DECLARED_PATH_KEYS).map((file) => path.resolve(workspace, file)),
      ...commands.flatMap((command) => shellReadFiles(command, exists)).map((file) => path.resolve(workspace, expandHome(file))),
    ];
    // Evaluate every hard file denial before any secret advisory. A shell
    // command is denied when it reads such a file, or when any of its words
    // names an SSH private key, except in the commands that use the key
    // without printing it.
    if (paths.some((filePath) => classify(filePath)?.action === "deny") || commands.some((command) => namesDeniedFile(command, exists, isDirectory))) {
      return makeDecision("deny", "Acceso denegado: El archivo es una clave privada o configuración sensible del sistema y no puede ser leído por el agente.");
    }
    const bodies = collectKeyedStrings(input?.tool_input, CONTENT_KEYS);
    // A redaction marker copied back over a file that keeps real secrets
    // would destroy them: a hard denial, never degraded.
    const targets = [
      ...(bodies.some(containsRedactionMarker) ? collectKeyedStrings(input?.tool_input, DECLARED_PATH_KEYS) : []),
      ...commands.filter(containsRedactionMarker).flatMap(shellOperands),
    ];
    for (const file of targets) {
      if (fileHoldsSecrets(path.resolve(workspace, file))) {
        return makeDecision("deny", MARKER_OVERWRITE_REASON);
      }
    }
    // With output redaction (the launcher's --output-redaction flag) the
    // model only ever sees the redacted result of a read tool, so a read
    // whose redacted content leaves nothing to ask about needs no prompt
    // (readCoveredByRedaction). A shell command keeps it: its output may
    // leave the machine instead of reaching the model.
    const readsRedacted = process.env.OSPEC_OUTPUT_REDACTION === "1"
      && process.env.DISABLE_SECRET_REDACTION !== "true"
      && commands.length === 0
      && READ_TOOLS.has(normalizeToolName(input?.tool_name));
    const named = new Set(REDACTION_PATH_KEYS.map((key) => input?.tool_input?.[key]).filter((file) => typeof file === "string").map((file) => path.resolve(workspace, file)));
    for (const filePath of paths) {
      if (readsRedacted && readCoveredByRedaction(filePath, named.has(filePath))) continue;
      // Bloqueo/advertencia por nombre de archivo
      const classification = classify(filePath);
      if (classification && classification.action === "ask") {
        return makeDecision(
          "ask",
          `Advertencia de seguridad: Se detectó un posible archivo de entorno o secreto. ¿Está seguro de permitir su lectura?`
        );
      }

      // Escaneo de contenido (tokens conocidos + credenciales genéricas)
      if (scanFileForSecrets(filePath).matched) {
        return makeDecision(
          "ask",
          `Advertencia de seguridad: El contenido de este archivo parece contener credenciales o tokens. ¿Está seguro de permitir su lectura?`
        );
      }
    }
    for (const body of bodies) {
      if (scanContentForSecrets(body).matched) {
        return makeDecision(
          "ask",
          `Advertencia de seguridad: El contenido de este archivo parece contener credenciales o tokens. ¿Está seguro de permitir su lectura?`
        );
      }
    }
  }

  // Step 5b — Git collaboration guard (fires only for git commit commands;
  // file-write tools no longer trigger it on their own — see git-state.js).
  if (isRiskyAction(texts)) {
    const gitDir = resolveWorkspaceCwd(input?.cwd, workspace);
    const runner = opts?.gitRunner || require("./session-start.js").createWorkspaceGitRunner(gitDir);
    if (process.env.DISABLE_GIT_COLLABORATION_GUARD !== "true") {
      const gitState = resolveGitState(runner, 3000);
      const onDefault =
        gitState.defaultBranch !== null &&
        gitState.currentBranch !== null &&
        gitState.defaultBranch === gitState.currentBranch;
      if (onDefault || gitState.dirty === true) {
        const text = composeAdvisory(
          onDefault,
          gitState.dirty,
          gitState.currentBranch
        );
        // A commit on the default branch is critical; one with uncommitted
        // changes only advises.
        if (onDefault) return makeDecision("ask", text);
        advisory = advisory || advisoryAsk(text);
      }
    }
    // Step 5c only advises. A later critical ask still wins.
    if (!advisory) {
      const reason = commitDriftReason(gitDir, runner);
      if (reason) advisory = advisoryAsk(reason);
    }
  }

  // No commands present — no objection, so no decision (OSP-017).
  // Step 5b only ever fires for commands matching `git commit`, so tools with
  // no command payload (Edit, Write, etc.) always fall through to here.
  if (commands.length === 0) {
    return advisory || NO_DECISION;
  }

  // Step 6 — ASK rules.
  for (const text of texts) {
    const askRule = findMatchingRule(text, ASK_RULES);
    if (askRule) {
      return makeDecision("ask", askRule.reason);
    }
  }

  return advisory || NO_DECISION;
}

function commitDriftReason(workspace, injectedGitRunner) {
  // Step 5c — Spec drift advisory (always `ask`, never `deny`). Independently
  // gated by DISABLE_SPEC_DRIFT_GUARD — the same single kill switch shared
  // with SessionStart's specDrift block (see specs/hooks/spec.md). Hooks are
  // stateless per-invocation processes, so this step independently invokes
  // detectSpecDrift/readStagedFiles rather than reusing SessionStart's result.
  // Wrapped so any git/manifest failure is advisory-only and falls through to
  // Step 6 instead of blocking the tool call.
  if (process.env.DISABLE_SPEC_DRIFT_GUARD !== "true") {
    const manifest = path.join(workspace, "openspec", "specs", "_baseline", "manifest.md");
    try {
      if (fs.statSync(manifest).isFile()) {
        const drift = detectSpecDrift({ workspace, gitRunner: injectedGitRunner });

        if (drift) {
          // Best-effort: when staged-file resolution fails, treat it as an
          // empty set (no overlap ⇒ no false fire) rather than throwing.
          const staged = readStagedFiles(injectedGitRunner) ?? [];
          const hits = drift.domains.filter((domain) =>
            staged.some((file) => matchesGlobs(file, domain.sources))
          );

          if (hits.length > 0) {
            const names = hits.map((domain) => domain.domain).join(", ");
            return `Vas a commitear con dominios de especificación derivados: ${names}. Considera ejecutar /sdd-reconcile antes de continuar.`;
          }
        }
      }
    } catch {
      // Advisory only — fall through to Step 6 on any failure.
    }
  }
}

async function readJsonInput(stream = process.stdin) {
  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const input = Buffer.concat(chunks).toString("utf8").trim();
  return input ? JSON.parse(input) : {};
}

async function main() {
  try {
    const decision = evaluateToolUse(await readJsonInput());
    if (decision !== NO_DECISION) {
      process.stdout.write(`${JSON.stringify(decision)}\n`);
    }
  } catch (error) {
    // An automatic run has no user to ask: the call is denied.
    process.stdout.write(
      `${JSON.stringify(
        makeDecision(
          process.env[SESSION_ENV] ? "deny" : "ask",
          `The safety hook could not inspect this tool call: ${error.message}`,
        ),
      )}\n`,
    );
  }
}

const ATTRIBUTION_REASON =
  "Bloqueado: el commit o la PR atribuye el trabajo a una IA o herramienta (trailer *-by: que la nombra, «generated with/by …» o 🤖). Nombrar un agente sí está permitido: quita solo la atribución. Consulta rules/no-model-attribution.instructions.md.";

// The guard reads a message before the command runs, so a body another command
// of the same line generates cannot be checked: it goes in an earlier call.
const GENERATED_MESSAGE_HINT =
  "Si otra orden genera el texto, haz que lo escriba en un fichero en una llamada anterior y pasa después ese fichero por su ruta literal (-F <fichero> o --body-file <fichero>).";

function unreadableStdinReason(program) {
  return `Bloqueado: el mensaje llega por stdin desde \`${program}\`, cuya salida el guard no puede leer para comprobar que el commit o la PR no atribuye el trabajo a una IA o herramienta. Pasa el texto en la propia orden: -m o --body, o -F - / --body-file - con un heredoc. ${GENERATED_MESSAGE_HINT}`;
}

function unreadableMessageReason(file) {
  return `Bloqueado: no se pudo leer \`${file}\` para comprobar que el commit o la PR no atribuye el trabajo a una IA o herramienta (no existe, no es un fichero, supera 1 MiB o depende de una variable). Pasa el texto en la propia orden: -m o --body, o -F - / --body-file - con un heredoc. ${GENERATED_MESSAGE_HINT}`;
}

// What may come before the program of a simple command: environment
// assignments and reserved words or groups, which the program follows, and
// wrappers, whose options and values end at the first git, gh or shell word.
const ENV_ASSIGNMENT_RE = /^[A-Za-z_][A-Za-z0-9_]*=/;
const RESERVED_WORDS = new Set(["if", "then", "elif", "else", "do", "while", "until", "!", "{", "("]);
const COMMAND_WRAPPERS = new Set(["env", "command", "exec", "sudo", "doas", "nohup", "time", "timeout", "nice", "ionice", "stdbuf", "xargs"]);
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const DIRECTORY_COMMANDS = new Set(["cd", "pushd", "popd"]);
// git options before the subcommand that take the next word (-C moves the directory).
const GIT_VALUE_OPTIONS = new Set(["-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix"]);
const GH_PR_VALUE_OPTIONS = new Set(["-R", "--repo"]);
const STDIN_FILES = new Set(["-", "/dev/stdin"]);
// Programs piped into a message read from stdin: file readers, whose files are
// read (with the options that take a value), and printers, whose text is the
// command's own.
const READER_COUNT_OPTIONS = new Set(["-n", "-c", "--lines", "--bytes"]);
const READER_CONTENT_OPTIONS = new Set(["-encoding", "-totalcount", "-tail", "-readcount"]);
const FILE_READERS = new Map([
  ["cat", new Set()], ["tac", new Set()], ["type", new Set()],
  ["head", READER_COUNT_OPTIONS], ["tail", READER_COUNT_OPTIONS],
  ["get-content", READER_CONTENT_OPTIONS], ["gc", READER_CONTENT_OPTIONS],
]);
const PRINTERS = new Set(["echo", "printf"]);
const MAX_SHELL_DEPTH = 2;

/**
 * The commands whose text carries a commit message or a pull request's title,
 * body or comment (attribution-guard-gaps), with the options whose value is message text
 * (skipped when looking for a file) and those whose value names the file that
 * holds it. git takes a unique abbreviation of a long option (`--fil`), gh
 * does not.
 */
const GH_PR_MESSAGE = { text: ["-t", "--title", "-b", "--body", "--subject", "-R", "--repo"], short: ["-F", "-T"], long: ["--body-file", "--template"], abbreviate: false };
const MESSAGE_COMMANDS = new Map([
  ["git commit", { text: ["-m", "--message", "-c", "-C", "--reuse-message", "--reedit-message"], short: ["-F", "-t"], long: ["--file", "--template"], abbreviate: true }],
  ["git merge", { text: ["-m", "--message"], short: ["-F"], long: ["--file"], abbreviate: true }],
  ...["create", "new", "edit", "comment", "review", "merge"].map((sub) => [`gh pr ${sub}`, GH_PR_MESSAGE]),
  // Closing or reopening a pull request posts its -c/--comment.
  ...["close", "reopen"].map((sub) => [`gh pr ${sub}`, { text: ["-c", "--comment"], short: [], long: [], abbreviate: false }]),
]);

// Every quoted string, read apart from the tokenizer.
const QUOTED_RE = /"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'/g;

// The simple commands of a command line: its words split at `;`, `&`, `|` and
// line breaks, without the `)` that closes a subshell on the last word. Each
// keeps apart the files its `<` redirections read, whether a heredoc or a
// here-string feeds it (`stdinText`), and whether a pipe (`|` or `|&`, also
// broken by a line) feeds it the previous one. An `&` after a redirection
// (`>&`, `<&`) or before `>` (`&>`) belongs to the redirection, and a word of
// digits right before one is its descriptor, not an operand.
function commandSegments(tokens, groups = false) {
  let segments = [];
  const parents = [];
  let current = null;
  let between = "";
  let redirect = null;
  let descriptor = null;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const brace = groups && !redirect && token.end === token.pos + 1 &&
      (!current || (token.value === "{" && !current.group && !simpleCommand(current.words)));
    if (parents.length && ((token.operator && token.value === ")") || (brace && token.value === "}"))) {
      segments = parents.pop();
      current = segments.at(-1); // Redirections after the close apply to the group.
      between = "";
      continue;
    }
    if ((token.operator && token.value === "(") || (brace && token.value === "{")) {
      const group = { group: token.value, body: [], words: [], inputs: [], piped: /^\|&?$/.test(between.replace(/\n/g, "")) };
      segments.push(group);
      parents.push(segments);
      segments = group.body;
      current = null;
      between = "";
      continue;
    }
    if (token.operator) {
      if (redirect === "<" && token.value === ">" && tokens[i - 1].end === token.pos) continue;
      if ((token.value === "&" && redirect !== null) || (token.value === "|" && redirect === ">")) continue;
      if (token.value === "&" && tokens[i + 1]?.operator && tokens[i + 1].value === ">") {
        redirect = ">";
        i += 1;
      } else if (";&|\n".includes(token.value)) {
        current = null;
        between += token.value;
        redirect = null;
      } else {
        if (redirect === null) {
          const last = current?.words[current.words.length - 1]?.value ?? "";
          descriptor = tokens[i - 1]?.descriptor && /^\d+$/.test(last) ? last : null;
          if (descriptor !== null) current.words.pop();
        }
        redirect = token.value;
      }
      continue;
    }
    if (!current) {
      const pipe = between.replace(/\n/g, "");
      current = { words: [], inputs: [], stdinText: false, piped: pipe === "|" || pipe === "|&" };
      segments.push(current);
      between = "";
    }
    // `N<` with another descriptor than 0 is not stdin.
    const stdin = !descriptor || /^0+$/.test(descriptor);
    if (redirect === null) current.words.push(token);
    else if (stdin && redirect === "<") current.inputs.push(token);
    else if (stdin && redirect.startsWith("<<")) current.stdinText = true;
    else if (redirect === ">" && (!descriptor || /^0*1$/.test(descriptor))) current.discard = token.literal && token.value === "/dev/null";
    redirect = null;
    descriptor = null;
  }
  if (groups) return parents[0] ?? segments;
  for (const { words } of segments) {
    const last = words[words.length - 1];
    if (last && !last.value.includes("(") && last.value.endsWith(")")) words[words.length - 1] = { ...last, value: last.value.replace(/\)+$/, "") };
  }
  return segments;
}

// A command line that only mentions one of those commands, wherever it sits
// (`git … commit|merge`, `gh … pr … <sub>`), still has its text checked
// (decision 1a of attribution-guard-gaps). Searched from the first match on, in linear time.
function mentionsMessageCommand(command) {
  const git = command.search(/\bgit\b/i);
  if (git >= 0 && /\b(?:commit|merge)\b/i.test(command.slice(git))) return true;
  const gh = command.search(/\bgh\b/i);
  if (gh < 0) return false;
  const rest = command.slice(gh);
  const pr = rest.search(/\bpr\b/i);
  return pr >= 0 && /\b(?:create|new|edit|comment|review|merge|close|reopen)\b/i.test(rest.slice(pr));
}

// A program word without its path, a leading `\`, `(`, `{` or `$(`, and `.exe`.
function programName(value) {
  return value.replace(/^[\\$({]+/, "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
}

// The program of a simple command and the words after it, or null. A
// wrapper's options and values end at the first git, gh, shell, file reader or
// printer word; without one the wrapper is the program, and xargs, which turns
// its stdin into arguments, only leads to git, gh or a shell.
function simpleCommand(words) {
  let i = 0;
  while (i < words.length && (ENV_ASSIGNMENT_RE.test(words[i].value) || RESERVED_WORDS.has(words[i].value))) i += 1;
  if (i >= words.length) return null;
  const wrapper = programName(words[i].value);
  if (COMMAND_WRAPPERS.has(wrapper)) {
    const leads = (name) => name === "git" || name === "gh" || SHELLS.has(name) || (wrapper !== "xargs" && (FILE_READERS.has(name) || PRINTERS.has(name)));
    let j = i + 1;
    while (j < words.length && !leads(programName(words[j].value))) j += 1;
    if (j >= words.length) return { program: wrapper, args: words.slice(i + 1) };
    i = j;
  }
  return { program: programName(words[i].value), args: words.slice(i + 1) };
}

// The directory a `cd`, `pushd` or `git -C` operand names from `base`, or null
// when it cannot be told (an expansion or an unknown base).
function resolveDirectory(base, word) {
  if (base === null || !word || !word.literal || !word.value) return null;
  const value = word.value === "~" ? os.homedir() : /^~[\\/]/.test(word.value) ? path.join(os.homedir(), word.value.slice(2)) : word.value;
  return path.resolve(base, value);
}

// The directory after a `cd`, `pushd` or `popd` simple command.
function changeDirectory(base, program, args) {
  if (program === "popd") return null;
  const operands = args.filter((word) => !/^-[LPe@]+$/.test(word.value));
  if (operands.length === 0) return program === "cd" ? os.homedir() : null;
  if (operands.length > 1 || operands[0].value === "-") return null;
  return resolveDirectory(base, operands[0]);
}

// The files a file reader reads: its operands (`-` for stdin included),
// without options and their values.
function readerFiles({ program, args }) {
  const valueOptions = FILE_READERS.get(program);
  const files = [];
  for (let i = 0; i < args.length; i += 1) {
    if (valueOptions.has(args[i].value.toLowerCase())) i += 1;
    else if (!args[i].value.startsWith("-") || args[i].value === "-") files.push(args[i]);
  }
  return files;
}

// Where a message read from stdin comes from, for a simple command and what
// feeds it: { files } to read (none when the command line holds the text), or
// { deny } naming a program whose output cannot be read. A command's own `<`
// wins over a heredoc and a pipe; a file reader reads its operands, and without
// them its own stdin; echo and printf print their own text.
function stdinOf(node, base) {
  if (node.inputs.length > 0) return { files: node.inputs.map((file) => ({ file, base })) };
  if (node.stdinText) return { files: [] };
  return node.feeder ? fedBy(node.feeder) : null;
}

function fedBy(feeder) {
  if (feeder.source) return feeder.source;
  if (PRINTERS.has(feeder.program)) return { files: [] };
  if (!FILE_READERS.has(feeder.program)) return { deny: feeder.program };
  const operands = readerFiles(feeder);
  const isStdin = (file) => file.literal && STDIN_FILES.has(file.value);
  const files = operands.filter((file) => !isStdin(file)).map((file) => ({ file, base: feeder.cwd }));
  if (files.length > 0 && !operands.some(isStdin)) return { files };
  // Without operands, or with a `-` among them, the reader reads its own stdin;
  // with nothing feeding it, the terminal.
  const own = stdinOf(feeder, feeder.cwd);
  if (!own) return { deny: feeder.program };
  return own.deny ? own : { files: [...files, ...own.files] };
}

// The script word of `sh|bash|zsh|dash|ksh [options] -c <script>`, or null.
function shellScript(args) {
  for (let i = 0; i < args.length; i += 1) {
    const { value } = args[i];
    if (value === "+o" || (/^-[A-Za-z]*o$/.test(value) && !value.includes("c"))) {
      i += 1;
      continue;
    }
    if (!/^-[A-Za-z]+$/.test(value)) return null;
    if (value.includes("c")) return args[i + (args[i + 1]?.value === "--" ? 2 : 1)] || null;
  }
  return null;
}

// The message options of a `git commit|merge` or `gh pr <sub>` simple command,
// with the directory git reads its files from (`git -C <dir>`), or null.
function messageTarget({ program, args }, cwd) {
  let i = 0;
  let base = cwd;
  let key = null;
  if (program === "git") {
    while (i < args.length && args[i].value.startsWith("-")) {
      if (args[i].value === "-C") {
        base = resolveDirectory(base, args[i + 1]);
        i += 2;
      } else {
        i += GIT_VALUE_OPTIONS.has(args[i].value) ? 2 : 1;
      }
    }
    key = `git ${args[i]?.value}`;
  } else if (program === "gh" && args[0]?.value === "pr") {
    i = 1;
    while (i < args.length && args[i].value.startsWith("-")) i += GH_PR_VALUE_OPTIONS.has(args[i].value) ? 2 : 1;
    key = `gh pr ${args[i]?.value}`;
  }
  const options = key && MESSAGE_COMMANDS.get(key);
  return options ? { ...options, args: args.slice(i + 1), cwd: base } : null;
}

// The long option of `names` a word names, as written (`--name`, `--name=…`,
// or with `abbreviate` a prefix of at least `--xy` such as `--fil`), or null.
function longOption(value, names, abbreviate) {
  if (!value.startsWith("--")) return null;
  const name = value.split("=", 1)[0];
  const known = names.some((option) => option.startsWith("--") && (option === name || (abbreviate && name.length >= 4 && option.startsWith(name))));
  return known ? name : null;
}

// The words a message option names as its file; a missing value is null.
function messageFiles({ args, text, short, long, abbreviate }) {
  const files = [];
  for (let i = 0; i < args.length; i += 1) {
    const { value, literal } = args[i];
    if (value === "--") break;
    const textOption = text.includes(value) ? value : longOption(value, text, abbreviate);
    if (textOption) {
      if (value === textOption) i += 1;
      continue;
    }
    const option = longOption(value, long, abbreviate) || short.find((name) => value.startsWith(name));
    if (!option) continue;
    if (value === option) {
      files.push(args[i + 1] || null);
      i += 1;
    } else {
      files.push({ value: value.slice(option.length + (option.startsWith("--") ? 1 : 0)), literal });
    }
  }
  return files;
}

// A regular file under 1 MiB, its path resolved against `base` (the directory
// git reads it from; null when unknown) and ~/ against the home directory;
// anything else is null.
function readMessageFile(file, base) {
  if (!file || !file.literal || !file.value) return null;
  const name = /^~[\\/]/.test(file.value) ? path.join(os.homedir(), file.value.slice(2)) : file.value;
  const target = path.isAbsolute(name) ? name : base === null ? null : path.resolve(base, name);
  if (target === null) return null;
  try {
    const stat = fs.statSync(target);
    if (!stat.isFile() || stat.size >= MAX_SCAN_SIZE_BYTES) return null;
    return fs.readFileSync(target, "utf8");
  } catch {
    return null;
  }
}

// printf, echo -e and $'…' escapes: \n, \t, \r, \xHH, \uHHHH, \UHHHHHHHH, \NNN.
const ESCAPE_RE = /\\(?:x([0-9A-Fa-f]{1,2})|u([0-9A-Fa-f]{1,4})|U([0-9A-Fa-f]{1,8})|0?([0-7]{1,3})|([ntr]))/g;

function decodeEscapes(text) {
  return text.replace(ESCAPE_RE, (all, hex, u4, u8, octal, letter) => {
    if (letter) return letter === "n" ? "\n" : letter === "t" ? "\t" : "\r";
    const code = hex !== undefined ? parseInt(hex, 16) : u4 !== undefined ? parseInt(u4, 16) : u8 !== undefined ? parseInt(u8, 16) : parseInt(octal, 8);
    // A surrogate or a code point past Unicode stays as written, as in the Go hook.
    return code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : all;
  });
}

// A text as written and as the shell or git reads it: escapes decoded, the
// backslashes an unquoted word drops dropped, and a `--trailer token=value`
// read as `token: value`.
function hasAttribution(text) {
  return [text, decodeEscapes(text), text.replace(/\\([\s\S])/g, "$1")]
    .some((spelling) => FORBIDDEN_ATTRIBUTION_RE.test(spelling.replace(/^([ \t]*[\w-]+-by)[ \t]*=/gim, "$1:")));
}

/**
 * Checks the message of a `git commit|merge` and the title, body or comment of
 * a `gh pr create|new|edit|comment|review|merge` for forbidden AI/model
 * attribution, wherever it travels (attribution-guard-gaps): the whole command text (heredocs
 * included), its quoted strings and words, the scripts of `sh -c`, the files
 * the message options name, read from the directory git uses (`cd`,
 * `git -C`), and, for a message read from stdin, the file of its `<` or of a
 * file reader piped into it (other programs but echo and printf deny).
 * A bounded literal recognizer, not a shell interpreter: command substitution
 * and variables are not followed, and a file it cannot read is denied
 * (ADR 0008). Returns a denial reason string, or null if clean or not such a
 * command.
 */
function checkCommitAttribution(command, workspace = process.cwd(), depth = 0, inherited = null) {
  if (!/\b(?:git|gh)\b/i.test(command)) return null;
  const tokens = shellTokens(command, { groups: true });
  const targets = [];
  const scripts = [];
  // Only the last command of each pipeline contributes to a group's output.
  let cwd = workspace;
  function scan(segments, input, level) {
    let previous = null;
    const output = { files: [] };
    for (const [i, segment] of segments.entries()) {
      const feeder = segment.piped ? previous : input;
      const pipesOut = segments[i + 1]?.piped;
      if (segment.group) {
        if (level >= 32) return null;
        const base = cwd;
        const source = stdinOf({ ...segment, feeder }, cwd);
        const group = scan(segment.body, source && { source }, level + 1);
        if (!group) return null;
        if (segment.group === "(" || segment.piped || pipesOut) cwd = base;
        previous = segment.group === "(" ? { source: group } : { program: "}" };
      } else {
        previous = inspect(segment, feeder);
      }
      if (level && !pipesOut && !segment.discard && !output.deny) {
        const part = fedBy(previous);
        // Repeated reads of inherited input must not multiply without bound.
        if (part.deny || output.files.length + part.files.length > tokens.length) output.deny = part.deny || "(…)";
        else output.files.push(...part.files);
      }
    }
    return output;
  }
  function inspect(segment, feeder) {
    const simple = simpleCommand(segment.words);
    // A piped segment always feeds something: one with no program feeds what cannot be read.
    if (!simple?.program) return { program: segment.words[0]?.value || "?" };
    const node = { ...simple, cwd, inputs: segment.inputs, stdinText: segment.stdinText, feeder };
    if (DIRECTORY_COMMANDS.has(simple.program)) {
      cwd = changeDirectory(cwd, simple.program, simple.args);
    } else if (SHELLS.has(simple.program)) {
      const script = shellScript(simple.args);
      if (script) scripts.push({ script: script.value, cwd, source: stdinOf(node, cwd) });
    } else {
      const target = messageTarget(simple, cwd);
      if (target) targets.push({ ...target, shellCwd: cwd, inputs: segment.inputs, stdinText: segment.stdinText, feeder });
    }
    return node;
  }
  if (!scan(commandSegments(tokens, true), inherited, 0)) return unreadableStdinReason("(…)");
  if (targets.length === 0 && scripts.length === 0 && !mentionsMessageCommand(command)) return null;

  const texts = [command];
  for (const match of command.matchAll(QUOTED_RE)) texts.push(match[1] ?? match[2]);
  for (const token of tokens) {
    if (token.operator) continue;
    texts.push(token.value);
    const equals = token.value.indexOf("=");
    if (token.value.startsWith("-") && equals > 0) texts.push(token.value.slice(equals + 1));
  }
  if (texts.some(hasAttribution)) return ATTRIBUTION_REASON;

  if (depth < MAX_SHELL_DEPTH) {
    for (const { script, cwd: directory, source } of scripts) {
      const reason = checkCommitAttribution(script, directory, depth + 1, source && { source });
      if (reason) return reason;
    }
  }
  const fromStdin = (file) => Boolean(file && file.literal && STDIN_FILES.has(file.value));
  for (const target of targets) {
    const files = messageFiles(target);
    // Message files are read where git runs (git -C); what feeds stdin, where
    // the shell runs.
    const toRead = files.filter((file) => !fromStdin(file)).map((file) => ({ file, base: target.cwd }));
    if (files.some(fromStdin)) {
      const source = stdinOf(target, target.shellCwd);
      if (source?.deny) return unreadableStdinReason(source.deny);
      if (source) toRead.push(...source.files);
    }
    for (const { file, base } of toRead) {
      const content = readMessageFile(file, base);
      if (content === null) return unreadableMessageReason(file?.value || "");
      if (FORBIDDEN_ATTRIBUTION_RE.test(content)) return ATTRIBUTION_REASON;
    }
  }
  return null;
}

if (require.main === module) {
  void main();
}

module.exports = {
  ASK_RULES,
  DENY_RULES,
  FORBIDDEN_ATTRIBUTION_RE,
  checkCommitAttribution,
  commitDriftReason,
  criticalAskReason,
  evaluateToolUse,
  extractCommands,
  isShellTool,
  isRiskyAction,
  normalizeToolName,
};
