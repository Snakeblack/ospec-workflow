"use strict";

// The text a command line only carries (E1.116, REQ-hooks-036): the quoted
// arguments and the quoted heredocs of a closed list of commands that never
// run them, such as a prompt, a message or a search pattern. It fails closed
// (ADR 0008): everything it accepts is a closed list, and a line with anything
// else (another command, expansion or variable) stays as written, because it
// may run a text of the line or change what a listed command does with it.
// Mirrored in internal/hooks/textarguments.go; internal/testdata/text-arguments/
// holds the shared cases.

// Where the output of a listed command may go: `echo` and `printf` print their
// text, so neither to a pipe nor to a file; grep, rg, git, gh and ospec may
// print it, so not to a file; an agent answers with its own.
const PRINTED = "printed";
const PRINTABLE = "printable";
const KEPT = "kept";
const DIALOG_PATTERN = /^--source(?:=|[ \t]+)(?:user-dialog|"user-dialog"|'user-dialog')(?:[^\w-]|$)/i;
const DOC_PATH = /^[\w./-]+\.(?:md|mdx|rst|txt)$/i;
// A command that carries no text but may share its line: it neither changes
// the shell nor runs a text or a file.
const COMPANION = "companion";
// The only programs a pipe of the line may feed: none runs what it reads.
const PIPE_READERS = new Set(["cat", "head", "tail", "wc", "cut", "tr", "grep", "jq"]);
const COMPANIONS = new Set([...PIPE_READERS, "cd", "ls", "mkdir", "pwd", "sleep", "true"]);
const GIT_COMPANIONS = new Set(["add", "branch", "diff", "fetch", "log", "pull", "push", "remote", "rev-parse", "show", "status", "switch"]);
const GIT_COMMANDS = new Set(["commit", "merge", "tag", "notes"]);
const GH_COMMANDS = new Set(["issue", "pr", "release"]);
// What gh may do with them: none writes a file (`release download`, `pr checkout`).
const GH_ACTIONS = new Set(["close", "comment", "create", "edit", "list", "merge", "ready", "reopen", "review", "status", "view"]);
// Neither `check` nor `run`, which run commands, nor `auto`, whose agents write
// files, nor one that writes a file the line names (`snapshot --out`,
// `foundation --map`).
const OSPEC_COMMANDS = new Set(["abandon", "close", "next", "record", "review", "signals", "status"]);
// The commands that may follow the prompt of an agent: none runs a file the
// agent may write, or reads it as its configuration, as ospec, git, gh or
// another agent may.
const AFTER_AGENT = new Set([...COMPANIONS, "echo", "printf", "rg"]);
// The agents whose prompt follows one of these options, or their command.
const PROMPT_AGENTS = new Set(["agy", "claude", "copilot", "cursor-agent"]);
const PROMPT_OPTIONS = new Set(["-p", "--print", "--prompt"]);
const PROMPT_COMMANDS = new Map([["codex", "exec"], ["opencode", "run"]]);
// The options grep, rg and git grep may take: another may name a program they
// run (`git grep -O`, `rg --pre`, and `--filter` when grep is ugrep).
const SEARCH_OPTION = /^-(?:[A-NP-Za-z0-9]+|-(?:(?:color|count|exclude|exclude-dir|files-with-matches|fixed-strings|glob|heading|hidden|ignore-case|include|line-number|max-count|no-heading|only-matching|regexp|type|word-regexp)(?:=.*)?)?)$/s;
// Those of a git companion: another may run a program or write a file
// (`--upload-pack`, `--receive-pack`, `--exec`, `--output`).
const GIT_OPTION = /^-(?:[A-NP-Za-z0-9]+|-(?:(?:abbrev-ref|all|branch|cached|decorate|delete|ff-only|format|graph|name-only|name-status|numstat|oneline|porcelain|pretty|prune|quiet|set-upstream|short|shortstat|show-current|show-toplevel|staged|stat|tags|verbose)(?:=.*)?)?)$/s;
// Those of an agent beside its prompt: another may read a configuration, whose
// commands the agent runs (`--mcp-config`, `--settings`, `-c`).
const AGENT_OPTION = /^-(?:-(?:format|json|max-budget-usd|max-turns|mode|model|output-format|permission-mode|verbose)(?:=.*)?)?$/s;
// zsh runs a subscript in the argument of `%n`.
const PRINTF_FORMAT = /^(?!-)(?:[^%]|%[s%])*$/;

const REDIRECTION = /<<<|<<-?|<>|<&|<|>>?&?\|?/y;
// What may make a word several, unquoted.
const LOOSE = /[*?[{]/;
const PARAMETER = /\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\}|\?)/y;
const CAT_HEREDOC = /\$\([ \t]*cat[ \t]+<<[ \t]*(?:'(\w+)'|"(\w+)"|\\(\w+))[ \t]*\n/y;
const CAT_END = /[ \t\n]*\)/y;
const ASSIGNED_NAME = /^([A-Za-z_]\w*)=/;
// The only variables a line may assign: none changes what a listed command runs.
const OWN_NAME = /^(?:[A-Z]{1,2}|OSPEC)$/;
// A value that stays one word when its variable expands without quotes.
const PLAIN_VALUE = /^[\w./~@%+:,-]+$/;
const VARIABLE = /^(?:\$(\w+)|\$\{(\w+)\}|"\$(\w+)"|"\$\{(\w+)\}")$/;

function matchAt(pattern, text, index) {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

// Where the body of a heredoc that starts at `start` ends, and the index after
// its delimiter's line; null without the delimiter.
function heredocBody(text, start, delimiter, stripTabs) {
  for (let at = start; at <= text.length; ) {
    const newline = text.indexOf("\n", at);
    const end = newline < 0 ? text.length : newline;
    const line = text.slice(at, end);
    if ((stripTabs ? line.replace(/^\t+/, "") : line) === delimiter) return { end: Math.max(start, at - 1), next: newline < 0 ? end : newline + 1 };
    if (newline < 0) return null;
    at = newline + 1;
  }
  return null;
}

// The index after the `$NAME`, `${NAME}` or `$?` at `at`, or -1 for any other
// expansion: it may run a command, keep a text or replay the last argument
// (`$_`). A subscript may split a quoted word in zsh, and a joined line may
// hide one.
function parameterEnd(text, at) {
  const found = matchAt(PARAMETER, text, at);
  if (!found || (found[1] ?? found[2]) === "_") return -1;
  const end = at + found[0].length;
  return text[end] === "[" || text.startsWith("\\\n", end) ? -1 : end;
}

// True when the body of a heredoc without quotes holds only known expansions
// and no joined line, not even with its delimiter's.
function isPlainBody(text, start, end) {
  if (text.slice(start, end).includes("\\\n")) return false;
  for (let i = start; i < end; ) {
    if (text[i] === "`") return false;
    if (text[i] === "$") {
      i = parameterEnd(text, i);
      if (i < 0) return false;
    } else {
      i += text[i] === "\\" ? 2 : 1;
    }
  }
  return true;
}

// The `$(cat <<'EOF' … EOF)` at `at`, whose body is only text: its value and
// end, -1 when it does not close; null for anything else. bash also closes the
// body at a line that starts with its delimiter and, in 3.2, the substitution
// at a parenthesis without its pair.
function catHeredoc(text, at) {
  const opening = matchAt(CAT_HEREDOC, text, at);
  if (!opening) return null;
  const start = at + opening[0].length;
  const delimiter = opening[1] ?? opening[2] ?? opening[3];
  const body = heredocBody(text, start, delimiter, false);
  const close = body && matchAt(CAT_END, text, body.next);
  if (!close || `\n${text.slice(start, body.end)}`.includes(`\n${delimiter}`)) return { end: -1, value: "" };
  let last = body.end;
  while (last > start && text[last - 1] === "\n") last -= 1;
  let depth = 0;
  for (let i = start; i < last && depth >= 0; i += 1) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")") depth -= 1;
  }
  return { end: depth === 0 ? body.next + close[0].length : -1, value: text.slice(start, last) };
}

// The double-quoted string whose text starts at `start`, with whether it is
// plain and whether it starts with its own text (`literal`), or null when
// something in it may run or it does not close.
function doubleQuoted(text, start) {
  let value = "";
  let plain = true;
  let literal = true;
  for (let i = start; i < text.length; ) {
    const ch = text[i];
    if (ch === '"') return { end: i, value, plain, literal };
    if (ch === "`") return null;
    if (ch === "\\") {
      if (i + 1 >= text.length) return null;
      const next = text[i + 1];
      if (next !== "\n") value += '$`"\\'.includes(next) ? next : ch + next;
      i += 2;
    } else if (ch === "$" && ['"', "|", ")"].includes(text[i + 1])) {
      // It expands nothing: the end of a pattern (`"^a$|b$"`).
      value += ch;
      i += 1;
    } else if (ch === "$") {
      const heredoc = catHeredoc(text, i);
      const end = heredoc ? heredoc.end : parameterEnd(text, i);
      if (end < 0) return null;
      if (!heredoc && value === "") literal = false;
      plain = false;
      value += heredoc ? heredoc.value : text.slice(i, end);
      i = end;
    } else {
      value += ch;
      i += 1;
    }
  }
  return null;
}

// True when a redirection may write a file: not to /dev/null nor, with `>&`,
// another descriptor (zsh reads `>>&1` and `>&1-` as files).
function writes(operator, target) {
  if (operator.startsWith("<") && operator !== "<>") return false;
  return target !== "/dev/null" && !(operator === ">&" && /^(?:\d+|-)$/.test(target));
}

/**
 * The simple commands of a line, and whether any of it may write a file; null
 * when the reader is not sure about the line. Each word keeps its value
 * without quotes, how much of it precedes its first quote or escape
 * (`unquoted`, -1 without any), whether it is `plain` (no expansion nor glob)
 * and `fixed` (the shell keeps it one word that starts as its value does),
 * and the span of each quoted text in it. A redirection's target is no word.
 */
function readLine(text) {
  const segments = [];
  let segment = { words: [], heredocs: [], piped: false, redirected: false, end: "" };
  let pending = [];
  let word = null;
  let redirection = "";
  let writesFile = false;

  const open = (at) => {
    word = word || { start: at, end: at, value: "", unquoted: -1, plain: true, fixed: true, texts: [] };
    return word;
  };
  const quote = (at) => {
    open(at);
    if (word.unquoted < 0) word.unquoted = word.value.length;
    return word;
  };
  // A quoted text at [start, end); a line break in one before the body of a
  // heredoc is read differently by each shell.
  const quoted = (start, end) => {
    if (pending.length > 0 && text.slice(start, end).includes("\n")) return false;
    word.texts.push([start, end]);
    return true;
  };
  const closeWord = (at) => {
    if (!word) return true;
    const done = word;
    done.end = at;
    word = null;
    if (redirection === "") {
      segment.words.push(done);
      return true;
    }
    const operator = redirection;
    redirection = "";
    segment.redirected = true;
    if (operator === "<<" || operator === "<<-") {
      const heredoc = { delimiter: done.value, stripTabs: operator === "<<-", quoted: done.unquoted >= 0, start: 0, end: 0 };
      segment.heredocs.push(heredoc);
      pending.push(heredoc);
      return /^\w+$/.test(done.value);
    }
    segment.doc = segment.doc === undefined && (operator === ">" || operator === ">>") && done.plain && DOC_PATH.test(done.value);
    writesFile = writesFile || writes(operator, done.value);
    return true;
  };
  const closeSegment = (at, operator) => {
    if (!closeWord(at) || redirection !== "") return false;
    const piped = operator === "|" || operator === "|&";
    if (segment.words.length > 0 || segment.redirected) {
      segment.end = operator;
      segments.push(segment);
      segment = { words: [], heredocs: [], piped, redirected: false, end: "" };
    } else if (piped) {
      segment.piped = true;
    }
    return true;
  };

  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (ch === "\\") {
      const next = text[i + 1];
      if (next === "\n") {
        // Inside a word or an operator, each shell joins the lines differently.
        if (word || !" \t".includes(text[i - 1] ?? ";")) return null;
      } else {
        // In fish an escaped letter or digit may be another character.
        if (!next || !/[!-/:-@[-`{-~ \t]/.test(next)) return null;
        quote(i).value += next;
      }
      i += 2;
    } else if (ch === "'") {
      const end = text.indexOf("'", i + 1);
      // In fish a backslash escapes this quote.
      if (end < 0 || text[end - 1] === "\\") return null;
      quote(i).value += text.slice(i + 1, end);
      if (!quoted(i + 1, end)) return null;
      i = end + 1;
    } else if (ch === '"') {
      const found = doubleQuoted(text, i + 1);
      if (!found) return null;
      quote(i);
      word.fixed = word.fixed && (word.value !== "" || found.literal);
      word.value += found.value;
      word.plain = word.plain && found.plain;
      if (!quoted(i + 1, found.end)) return null;
      i = found.end + 1;
    } else if (ch === "$") {
      const end = parameterEnd(text, i);
      if (end < 0) return null;
      open(i).value += text.slice(i, end);
      word.plain = false;
      word.fixed = false;
      i = end;
    } else if (ch === "`" || ch === "(" || ch === ")" || (ch === "&" && text[i + 1] === ">")) {
      // A substitution, a subshell, a function, an array or a case pattern;
      // dash reads `&>` as the end of a command and a redirection.
      return null;
    } else if (ch === "#" && !word) {
      const end = text.indexOf("\n", i);
      i = end < 0 ? text.length : end;
    } else if (ch === " " || ch === "\t") {
      if (!closeWord(i)) return null;
      i += 1;
    } else if (ch === "\n") {
      if (!closeSegment(i, ch)) return null;
      i += 1;
      for (const heredoc of pending) {
        const body = heredocBody(text, i, heredoc.delimiter, heredoc.stripTabs);
        if (!body || (!heredoc.quoted && !isPlainBody(text, i, body.next))) return null;
        heredoc.start = i;
        heredoc.end = body.end;
        i = body.next;
      }
      pending = [];
    } else if (ch === "<" || ch === ">") {
      // A digit right before it is its descriptor; zsh reads two as a word.
      if (word && word.unquoted < 0 && /^\d+$/.test(word.value)) {
        if (word.value.length > 1 || redirection !== "") return null;
        word = null;
      }
      if (!closeWord(i) || redirection !== "") return null;
      redirection = matchAt(REDIRECTION, text, i)[0];
      i += redirection.length;
      // zsh reads `>! file` as one redirection.
      if (text[i] === "!") return null;
    } else if (ch === ";" || ch === "&" || ch === "|") {
      const operator = text[i + 1] === ch || (ch === "|" && text[i + 1] === "&") ? text.slice(i, i + 2) : ch;
      // In fish a `&` between two characters of a word is one more of them.
      if (operator === "&" && word && !" \t\n".includes(text[i + 1] ?? " ")) return null;
      if (!closeSegment(i, operator)) return null;
      i += operator.length;
    } else if (ch < "!" || ch > "~") {
      // It may be a blank in some shell or system; fish splits at a carriage return.
      return null;
    } else {
      open(i).value += ch;
      if (LOOSE.test(ch)) {
        word.plain = false;
        word.fixed = false;
      }
      i += 1;
    }
  }
  if (!closeSegment(text.length, "") || pending.length > 0) return null;
  return { segments, writesFile };
}

// How often each name of the line appears other than to be read (`$NAME`, `${NAME}`).
function writtenNames(text) {
  const counts = new Map();
  for (const { 0: name, index } of text.matchAll(/\w+/g)) {
    const read = text[index - 1] === "$" || (text[index - 1] === "{" && text[index - 2] === "$" && text[index + name.length] === "}");
    if (!read) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return counts;
}

function baseName(value) {
  return value.slice(value.lastIndexOf("/") + 1);
}

// True when a word is an option only if its value is, and then that one.
function isFixed({ fixed, plain, value }) {
  return fixed && (plain || !value.startsWith("-"));
}

// True when every word is fixed and, if it is an option, one of `options`.
function areKnown(words, options) {
  return words.every((word) => isFixed(word) && (!word.value.startsWith("-") || options.test(word.value)));
}

// The words of a search (grep, rg or git grep), or null when one may be
// another option.
function searchWords(words) {
  const known = words.every((word, i) => isFixed(word) && (!word.value.startsWith("-") || SEARCH_OPTION.test(word.value) ||
    (DIALOG_PATTERN.test(word.value) && ["--", "-e", "--regexp"].includes(words[i - 1]?.value))));
  return known ? { kind: PRINTABLE, words } : null;
}

// The words of a listed command that hold its text, and where its output may
// go; null for any other command. `resolve` gives the value of a word, or null;
// with `skippable`, also of a variable whose assignment may not run.
function textWords(words, resolve) {
  const limited = words[0].plain && words[0].value === "timeout" && /^\d+(?:\.\d+)?[smhd]?$/.test(words[1]?.value ?? "");
  const [first, ...rest] = limited ? words.slice(2) : words;
  const program = first ? resolve(first) : null;
  if (program === null) return null;
  const [command] = rest;

  // Without its script, node takes the ospec command as a file and runs no text.
  const script = program === "node" && command ? resolve(command, true) : null;
  if (baseName(program) === "ospec" || (script !== null && baseName(script) === "ospec.js")) {
    const args = script === null ? rest : rest.slice(1);
    // The shell removes quotes before passing the option to ospec.
    for (const [i, { value }] of args.entries()) {
      if (/^--source[=]user-dialog$/i.test(value)) return { source: value };
      if (/^--source$/i.test(value) && /^user-dialog$/i.test(args[i + 1]?.value)) return { source: value + " " + args[i + 1].value };
    }
    // Its command comes first, or `run` might follow an option.
    return args[0]?.plain && OSPEC_COMMANDS.has(args[0].value) ? { kind: PRINTABLE, words: args.slice(1) } : null;
  }
  if (program === "echo") return { kind: PRINTED, words: rest };
  // Its first word is a literal format, not `-v`, which stores the text.
  if (program === "printf") return command?.plain && PRINTF_FORMAT.test(command.value) ? { kind: PRINTED, words: rest } : null;
  if (program === "grep" || program === "rg") return searchWords(rest);
  if (program === "gh") {
    const listed = command?.plain && GH_COMMANDS.has(command.value) && rest[1]?.plain && GH_ACTIONS.has(rest[1].value);
    return listed ? { kind: PRINTABLE, words: rest.slice(2) } : null;
  }
  if (program === "git") return gitWords(rest, resolve);
  if (COMPANIONS.has(program)) return { kind: COMPANION, words: [] };
  // The prompt of an agent, right after its option or command, which come first.
  if (!command || !isFixed(command) || !areKnown(rest.slice(1), AGENT_OPTION)) return null;
  if (PROMPT_AGENTS.has(program) && /^--(?:print|prompt)=/.test(command.value)) return { kind: KEPT, words: [command] };
  if (PROMPT_AGENTS.has(program) ? PROMPT_OPTIONS.has(command.value) : PROMPT_COMMANDS.get(program) === command.value) {
    return { kind: KEPT, words: rest.slice(1, 2).filter(({ value }) => !value.startsWith("-")) };
  }
  return null;
}

function gitWords(rest, resolve) {
  let at = 0;
  while (rest[at]?.value === "--no-pager" || (rest[at]?.value === "-C" && rest[at + 1] && resolve(rest[at + 1]) !== null)) {
    at += rest[at].value === "-C" ? 2 : 1;
  }
  const sub = rest[at];
  const words = rest.slice(at + 1);
  if (!sub?.plain) return null;
  if (GIT_COMPANIONS.has(sub.value)) return areKnown(words, GIT_OPTION) ? { kind: COMPANION, words: [] } : null;
  if (sub.value === "grep") return searchWords(words);
  return GIT_COMMANDS.has(sub.value) ? { kind: PRINTABLE, words } : null;
}

// E1.207. A narrower fallback for a decision followed by diagnostics. Never
// add sed or node to the general companions: both can run arbitrary code.
function diagnosticDecision(text, segments) {
  if (!text.includes("--decision")) return text;
  const bindings = new Map();
  const raw = (word) => text.slice(word.start, word.end);
  const resolve = (word) => {
    if (word.plain) return word.value;
    const match = /^"\$([A-Z]{1,2}|OSPEC)(\/bin\/(?:ospec|node))?"$/.exec(raw(word));
    if (!match || !bindings.has(match[1])) return null;
    return bindings.get(match[1]) + (match[2] || "");
  };
  let decision;
  for (const { words, end, redirected, piped } of segments) {
    if (redirected || piped || !["", ";", "\n"].includes(end)) return text;
    const [first, ...args] = words;
    const assignment = /^([A-Z]{1,2}|OSPEC)=/.exec(raw(first));
    if (!decision && assignment && !args.length) {
      const name = assignment[1];
      if (bindings.has(name)) return text;
      const value = resolve({ ...first, start: first.start + name.length + 1, value: first.value.slice(name.length + 1) });
      if (!value || !PLAIN_VALUE.test(value)) return text;
      bindings.set(name, value);
      continue;
    }
    const assigned = ASSIGNED_NAME.exec(first.value);
    if (assigned && (first.unquoted < 0 || first.unquoted >= assigned[0].length)) return text;
    const program = resolve(first);
    if (!program) return text;
    if (!decision) {
      if (baseName(program) !== "ospec" || raw(args[0] || first) !== "signals") return text;
      for (let i = 1; i < args.length; i += 2) {
        const flag = raw(args[i]);
        const value = args[i + 1];
        if (!value) return text;
        if (flag === "--decision" && !decision && value.plain && /^('[^']*'|"[^"]*")$/.test(raw(value))) decision = value;
        else if (!["--change", "--path"].includes(flag) || !PLAIN_VALUE.test(resolve(value) || "")) return text;
      }
      if (!decision) return text;
      continue;
    }
    if (!args.every((word) => word.plain)) return text;
    const values = args.map((word) => word.value);
    if (program === "sed" && values.length === 3 && values[0] === "-n" && /^\d+(,\d+)?p$/.test(values[1]) && !values[2].startsWith("-")) continue;
    if (program === "rg" && searchWords(args)) continue;
    if (baseName(program) === "node" && values.length === 2 && values[0] === "-p" && values[1] === "process.execPath") continue;
    return text;
  }
  if (!decision) return text;
  return text.slice(0, decision.start) + raw(decision).replace(/\bshutdown\b/gi, "_") + text.slice(decision.end);
}

/**
 * A command line with each text it only carries replaced by `_`, or as
 * written when the reader is not sure about it, one of its pipes feeds a
 * program outside PIPE_READERS, or it holds a command outside the lists or an
 * assignment of another name than OWN_NAME.
 */
function withoutTextArguments(text) {
  const line = readLine(text);
  if (!line) return text;
  // Redirections split the raw spelling. Inspect literal arguments before
  // an unrelated command can force the fallback to the original text.
  for (const { words, redirected } of line.segments) {
    if (!redirected || !words.length) continue;
    const found = textWords(words, word => word.plain ? word.value : null);
    if (found?.source) return text + "\n" + found.source;
  }
  const piped = line.segments.filter((segment) => segment.piped);
  if (piped.some(({ words }) => !words[0]?.plain || !PIPE_READERS.has(words[0].value))) return text;

  // A variable assigned with a literal before its use, whose name appears
  // nowhere else but to read it. After `&&` or `||` its assignment may not run,
  // and then, without quotes, the variable leaves no word.
  const variables = new Map();
  let written = null;
  const resolve = (word, skippable = false) => {
    if (word.plain) return word.value;
    const found = VARIABLE.exec(text.slice(word.start, word.end));
    const variable = found && variables.get(found[1] ?? found[2] ?? found[3] ?? found[4]);
    if (!variable || (variable.skippable && !skippable)) return null;
    written = written || writtenNames(text);
    return written.get(variable.name) === 1 ? variable.value : null;
  };

  const spans = [];
  let before = "";
  // Whether an earlier command may run in the background, and an agent before.
  let background = false;
  let agent = false;
  for (const { words, heredocs, piped: fed, redirected, end, doc } of line.segments) {
    const skippable = before === "&&" || before === "||";
    background = background || before === "&";
    before = end;
    if (words.length === 0) continue;
    const names = words.map((word) => {
      const found = ASSIGNED_NAME.exec(word.value);
      return found && (word.unquoted < 0 || word.unquoted >= found[0].length) ? found[1] : null;
    });
    if (names.every((name) => name !== null)) {
      if (!names.every((name) => OWN_NAME.test(name))) return text;
      // As the end of its list, no later `&` sends it to the background.
      const inThisShell = !fed && !redirected && ["", ";", "\n"].includes(end);
      words.forEach((word, index) => {
        const name = names[index];
        const value = word.value.slice(name.length + 1);
        if (inThisShell && word.plain && PLAIN_VALUE.test(value)) variables.set(name, { name, value, skippable });
      });
      continue;
    }
    const found = textWords(words, resolve);
    if (!found) return diagnosticDecision(text, line.segments);
    if (found.source) return text + "\n" + found.source;
    // Only the source citation is inert in a standalone literal doc write.
    // Keep every other rule active, including those for environment marks.
    if (doc && line.segments.length === 1 && words.every(word => word.plain) &&
      ((found.kind === PRINTED && !heredocs.length) ||
       (words.length === 1 && words[0].value === "cat" && heredocs.length === 1 && heredocs[0].quoted))) {
      // One citation can span two literal arguments, as in echo with a
      // separately quoted option and value. Mask only the matched pair.
      const ranges = found.kind === PRINTED && found.words.length ? [[found.words[0].start, found.words.at(-1).end]] : [];
      for (const { start, end } of heredocs) ranges.push([start, end]);
      for (const [start, end] of ranges) {
        for (const match of text.slice(start, end).matchAll(/--source["']?(?:=|(?:[ \t]|\\\r?\n)+)["']?user-dialog\b/gi)) {
          spans.push([start + match.index, start + match.index + match[0].length]);
        }
      }
    }
    // What an agent writes, or its answer in a file, may be what a later
    // command runs, and a command in the background may run after it.
    if (agent && !(words[0].plain && AFTER_AGENT.has(words[0].value))) return text;
    if (found.kind === KEPT) {
      if (background) return text;
      agent = true;
    }
    if (found.kind === COMPANION || (found.kind !== KEPT && line.writesFile) || (found.kind === PRINTED && piped.length > 0)) continue;
    for (const { texts } of found.words) for (const span of texts) spans.push(span);
    for (const heredoc of heredocs) if (heredoc.quoted) spans.push([heredoc.start, heredoc.end]);
  }

  spans.sort((a, b) => a[0] - b[0]);
  let out = "";
  let at = 0;
  for (const [start, end] of spans) {
    if (end > start) {
      out += `${text.slice(at, start)}_`;
      at = end;
    }
  }
  return out + text.slice(at);
}

module.exports = { withoutTextArguments };
