"use strict";

// A bounded operand recognizer, not a shell interpreter. Quotes keep
// separators inside data inert; variable expansion is not resolved and heredoc
// bodies are data. Mirrored in internal/hooks/shellfileaccess.go.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { classifySensitiveFile, underSshDirectory } = require('./secret-scan.js');

// Commands that print the content of their file operands.
const READERS = new Set([
  'cat', 'head', 'tail', 'less', 'more', 'type', 'get-content', 'gc', 'grep', 'sed', 'awk', 'base64', 'xxd', 'od', 'tar', 'scp', 'cp',
  'sort', 'nl', 'tac', 'rev', 'cut', 'rg', 'uniq', 'strings', 'hexdump', 'diff', 'jq', 'yq', 'bat',
]);
// Their first operand is a pattern, a program or a filter, not a file, unless
// an option already gave it (`-e pattern`, `-f file`, `--regexp=pattern`).
const PATTERN_FIRST = new Set(['grep', 'rg', 'sed', 'awk', 'jq', 'yq']);
const PATTERN_OPTION = /^(?:-[A-Za-z]*[ef]|-[ef].+|--(?:regexp|file|expression|from-file)(?:=.*)?)$/;
const PATTERN_OPTION_ALONE = /^(?:-[A-Za-z]*[ef]|--(?:regexp|file|expression|from-file))$/;
// jq and yq take their filter from a file with `-f`; their `-e` sets the exit
// status and has no value.
const FILTER_FIRST = new Set(['jq', 'yq']);
const FILTER_OPTION = /^(?:-[A-Za-z]*f|--from-file(?:=.*)?)$/;
const FILTER_OPTION_ALONE = /^(?:-[A-Za-z]*f|--from-file)$/;
const COUNT_OPTIONS = new Set(['-n', '-c', '--lines', '--bytes']);
const CONTENT_OPTIONS = new Set(['-encoding', '-totalcount', '-tail', '-readcount']);
// ssh reads the identity and options itself: their values never leave the host.
const SCP_OPTIONS = new Set(['-i', '-o']);
const VALUE_OPTIONS = new Map([['head', COUNT_OPTIONS], ['tail', COUNT_OPTIONS], ['get-content', CONTENT_OPTIONS], ['gc', CONTENT_OPTIONS], ['scp', SCP_OPTIONS]]);
// Commands that use a file a name denies without printing it.
const NAME_ONLY = new Set(['ssh', 'sftp', 'ssh-add', 'ssh-keygen', 'chmod', 'chown', 'ls', 'stat', 'test', '[', 'rm', 'touch', 'echo', 'printf', 'find', 'ssh-copy-id', 'ansible', 'ansible-playbook', 'mkdir', 'rmdir', 'cd']);
// The command is the next word that is not an option or the value of one.
const WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'exec', 'nohup', 'time', 'nice', 'timeout', 'if', 'then', 'else', 'elif', 'while', 'until', 'do', '!']);
const USER_OPTIONS = new Set([
  '-u', '-g', '-C', '-D', '-h', '-p', '-r', '-t', '-U', '-T', '-R', '-a',
  '--user', '--group', '--chdir', '--host', '--prompt', '--role', '--type', '--other-user', '--close-from', '--command-timeout', '--chroot', '--auth-type',
]);
const WRAPPER_VALUE_OPTIONS = new Map([
  ['sudo', USER_OPTIONS], ['doas', USER_OPTIONS], ['nice', new Set(['-n', '--adjustment'])],
  ['env', new Set(['-u', '-C', '--unset', '--chdir'])], ['exec', new Set(['-a'])], ['time', new Set(['-o', '-f', '--output', '--format'])],
  ['timeout', new Set(['-s', '-k', '--signal', '--kill-after'])],
]);
// The operands a wrapper takes before its command: the duration of timeout.
const WRAPPER_OPERANDS = new Map([['timeout', 1]]);
// `env -S <string>` splits its value into the command and its arguments.
const SPLIT_STRING = /^(?:-[^uCS-]*S|--split-string=?)(.*)$/s;
// `sh -c <command>` runs another command line; an interpreter runs code.
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
const SHELL_CODE_OPTION = /^-[A-Za-z]*c$/;
const INTERPRETER = /^(?:python[0-9.]*|node|nodejs|deno|bun|ruby|perl|php)$/;
// `-c`, `-e`, `-p`, `-r` and their clusters (`-pe`, `-lane`).
const CODE_OPTION = /^(?:--eval|--print|-[A-Za-z]*[ceEpr])$/;
const CODE_SPLIT = /[^A-Za-z0-9_.~/\\$*?-]+/;
const CODE_STRING = /'[^']*'|"[^"]*"|`[^`]*`/g;
// The private keys OpenSSH names by default.
const KEY_NAMES = new Set(['id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519', 'id_ecdsa_sk', 'id_ed25519_sk', 'id_xmss']);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const MAX_NESTING = 2;

// The words and operators of a command line, quotes removed. A word with an
// expansion is not literal, and heredoc bodies are skipped as data. With
// `emptyWords`, a quoted empty word (`grep '' file`) is a word too.
function shellTokens(command, { emptyWords = false, groups = false } = {}) {
  const tokens = [];
  let word = '', quote = '', literal = true, heredoc = '', stripTabs = false, ansi = false, quoted = false, start = -1, opens = 0, closes = 0, substDepth = 0;
  const flush = (descriptor = false, endPos = command.length) => {
    if (word || (emptyWords && quoted)) {
      const last = tokens.length - 1;
      if (tokens[last]?.operator && ['<<', '<<-'].includes(tokens[last].value)) {
        heredoc = word; stripTabs = tokens[last].value === '<<-';
      }
      const token = { value: word, literal, pos: start < 0 ? 0 : start, end: endPos };
      if (descriptor) token.descriptor = true;
      if (opens > 0) token.opens = opens;
      if (closes > 0) token.closes = closes;
      tokens.push(token);
    }
    word = ''; literal = true; quoted = false; start = -1; opens = 0; closes = 0;
  };
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    // $'…' (ANSI-C quoting): a backslash escapes the next character, so \' does
    // not close it; other escapes stay as written.
    if (ansi) {
      if (ch === '\\' && i + 1 < command.length) { const next = command[++i]; word += next === "'" ? "'" : `\\${next}`; }
      else if (ch === "'") { ansi = false; quoted = true; }
      else word += ch;
      closes = 0; continue;
    }
    if (!quote && ch === '$' && command[i + 1] === "'") { if (start < 0) start = i; ansi = true; literal = false; closes = 0; i += 1; continue; }
    if (ch === quote) { quote = ''; quoted = true; continue; }
    if (!quote && (ch === '"' || ch === "'")) { if (start < 0) start = i; quote = ch; closes = 0; continue; }
    if (!quote && ch === '<' && command[i + 1] === '<') {
      flush(!quoted && /^(?:\d+|\*)$/.test(word), i); i += 1;
      let value = '<<';
      if (command[i + 1] === '-' || command[i + 1] === '<') value += command[++i];
      tokens.push({ value, operator: true, pos: i, end: i + 1 }); continue;
    }
    if (!quote && ch === '#' && !word) {
      while (i + 1 < command.length && command[i + 1] !== '\n') i += 1;
      continue;
    }
    // A backslash before a line break continues the line: both go.
    if (quote !== "'" && ch === '\\' && (command[i + 1] === '\n' || (command[i + 1] === '\r' && command[i + 2] === '\n'))) {
      const last = tokens.at(-1), startBreak = i;
      i += command[i + 1] === '\r' ? 2 : 1;
      if (groups && last?.operator && last.end === startBreak) last.end = i + 1;
      continue;
    }
    const escapedGroup = groups && !quote && /[()]/.test(command[i + 1]);
    if (quote !== "'" && (ch === '`' || (ch === '\\' && (escapedGroup || /[ \t\r\n"';&|<>\\`]/.test(command[i + 1] || ''))))) {
      if (start < 0) start = i;
      closes = 0;
      word += command[++i] || ''; continue;
    }
    // Attribution and directory changes need unquoted parentheses as operators.
    if (groups && !quote && !substDepth && (ch === ')' || (ch === '(' && !(i && '$<>'.includes(command[i - 1]))))) {
      flush(false, i);
      tokens.push({ value: ch, operator: true, pos: i, end: i + 1 });
      continue;
    }
    if (!quote && /[ \t\r\n;&|<>]/.test(ch)) {
      flush((ch === '>' || ch === '<') && !quoted && /^(?:\d+|\*)$/.test(word), i);
      if (!/[ \t\r\n]/.test(ch) || ch === '\n') tokens.push({ value: ch, operator: true, pos: i, end: i + 1 });
      // Heredoc bodies are data, not command segments. Skip until the literal
      // delimiter, without parsing quotes or apparent readers inside the body.
      // Without that delimiter (`$((1<<2))` is no heredoc) nothing is skipped.
      if (ch === '\n' && heredoc) {
        let offset = i + 1;
        while (offset < command.length) {
          const newline = command.indexOf('\n', offset);
          const end = newline < 0 ? command.length : newline;
          const line = command.slice(offset, end).replace(/\r$/, '');
          if ((stripTabs ? line.replace(/^\t+/, '') : line) === heredoc) { i = end; break; }
          offset = end + 1;
        }
        heredoc = '';
      }
      continue;
    }
    if (start < 0) start = i;
    if (quote !== "'" && /[$*?()]/.test(ch)) literal = false;
    if (!quote) {
      if (ch === '(') {
        if (substDepth > 0 || (i > 0 && '$<>'.includes(command[i - 1]))) substDepth += 1;
        else if (!quoted && word.length === opens) opens += 1;
        closes = 0;
      } else if (ch === ')') {
        if (substDepth > 0) { substDepth -= 1; closes = 0; }
        else closes += 1;
      } else {
        closes = 0;
      }
    } else {
      closes = 0;
    }
    word += ch;
  }
  if (!quote && !ansi) flush(false, command.length);
  return tokens;
}

// Grouping characters around a word: `(cat`, `id_rsa)`.
function ungroup(word) {
  return word.replace(/^[({`]+|[)}`;]+$/g, '');
}

// A word without the parentheses of a subshell around it: `(cat`, `.npmrc)`.
function unparenthesized(word) {
  return word.replace(/^\(+|\)+$/g, '');
}

// The parentheses a word opens minus the ones it closes.
function openParentheses(word) {
  return word.split('(').length - word.split(')').length;
}

const CMD_GLUED_RE = /^(del|erase|rd|rmdir|copy|move|ren|rename|cd|chdir)(?:\.exe)?(?:\/(?:-?[a-z]|[a-z]:[^\s/\\]*))+$/i;

function commandName(word) {
  const clean = ungroup(word);
  const glued = CMD_GLUED_RE.exec(clean);
  if (glued) return glued[1].toLowerCase();
  return clean.split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
}

function parseWrapperCluster(wrapper, val) {
  if (val.length <= 2 || val[1] === '-') return null;
  const opts = WRAPPER_VALUE_OPTIONS.get(wrapper);
  const cd = wrapper === 'env' ? 'C' : (wrapper === 'sudo' || wrapper === 'doas') ? 'D' : '';
  for (let k = 1; k < val.length; k += 1) {
    const ch = val[k], tail = val.slice(k + 1);
    if (ch === cd) return tail ? { chdir: tail } : { valueNext: true, chdirNext: true };
    if (opts?.has(`-${ch}`)) return { valueNext: !tail };
  }
  return null;
}

// Unmatched unquoted leading `(` or trailing `)` that open or close a subshell
// around a token, leaving quoted and balanced parentheses intact.
function subshellOpens(token) {
  return token.opens ? Math.min(token.opens, Math.max(0, openParentheses(token.value))) : 0;
}

function subshellCloses(token) {
  return token.closes ? Math.min(token.closes, Math.max(0, -openParentheses(token.value))) : 0;
}

// Walks the simple commands of a command line. `visit.command(name, token, chdir)`
// names each one, `visit.word(name, token)` receives its other words,
// `visit.input(token)` the target of a `<` redirection and `visit.output(token)`
// the target of an output redirection (`>`, `>>`, `>|`, `&>`, `<>`, `>&file`).
function walkCommands(command, visit) {
  let name = '', redirect = '', wrapper = '', wrapperValue = false, wrapperChdirNext = false, wrapperChdir = '', operands = 0, split = false, group = 0;
  const tokens = shellTokens(command, { emptyWords: true, groups: visit.directoryChanges });
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    // The body of a process substitution (`<(cat a | sort)`) is walked as a
    // command substitution: here its words are not operands.
    if (group > 0) {
      if (!token.operator) group = Math.max(0, group + openParentheses(token.value));
      continue;
    }
    if (token.operator) {
      if (redirect !== '') {
        if (token.value === '&' && (redirect === '>' || redirect === '<')) { redirect += '&'; continue; }
        if (token.value === '>' && (redirect === '>' || redirect === '<')) { redirect = '>'; continue; }
        if (token.value === '|' && redirect === '>') continue;
      }
      if (token.value === '&' && tokens[index + 1]?.operator && tokens[index + 1].value === '>') {
        redirect = '>'; index += 1; continue;
      }
      // A function signature or case pattern ends at an unquoted right parenthesis.
      if (';&|\n)'.includes(token.value)) {
        visit.end?.(token.value);
        name = ''; wrapper = ''; wrapperValue = false; wrapperChdirNext = false; wrapperChdir = ''; operands = 0; split = false; redirect = '';
        continue;
      }
      if (token.value === '>') redirect = '>';
      else if (token.value === '<') redirect = '<';
      else if (token.value.startsWith('<<')) redirect = '<<';
      continue;
    }
    if (redirect !== '') {
      const closes = subshellCloses(token);
      if (token.value.startsWith('(')) group = Math.max(0, openParentheses(token.value));
      else if (redirect === '<') visit.input(token);
      else if (redirect === '>' || (redirect === '>&' && !/^(?:\d+|-)$/.test(token.value))) visit.output?.(token);
      redirect = '';
      if (closes > 0) {
        visit.end?.(')');
        visit.closeSubshell?.(closes, token.end ?? token.pos ?? 0);
        name = ''; wrapper = ''; wrapperValue = false; wrapperChdirNext = false; wrapperChdir = ''; operands = 0; split = false;
      }
      continue;
    }
    if (token.descriptor && tokens[index + 1]?.operator && (tokens[index + 1].value === '>' || tokens[index + 1].value === '<')) {
      continue;
    }
    const opens = subshellOpens(token);
    const closes = subshellCloses(token);
    if (opens > 0) visit.openSubshell?.(opens);
    if (closes > 0 && closes === token.value.length) {
      visit.end?.(')');
      visit.closeSubshell?.(closes, token.end ?? token.pos ?? 0);
      name = ''; wrapper = ''; wrapperValue = false; wrapperChdirNext = false; wrapperChdir = ''; operands = 0; split = false;
      continue;
    }
    if (name) {
      visit.word(name, token);
      if (closes > 0) {
        visit.end?.(')');
        visit.closeSubshell?.(closes, token.end ?? token.pos ?? 0);
        name = ''; wrapper = ''; wrapperValue = false; wrapperChdirNext = false; wrapperChdir = ''; operands = 0; split = false;
      }
      continue;
    }
    if (wrapperValue) {
      if (wrapperChdirNext) { wrapperChdir = token.value; wrapperChdirNext = false; }
      wrapperValue = false;
      continue;
    }
    const splitString = wrapper === 'env' ? (split ? ['', token.value] : SPLIT_STRING.exec(token.value)) : null;
    if (splitString) {
      split = splitString[1] === '';
      if (!split) tokens.splice(index + 1, 0, ...shellTokens(splitString[1], { emptyWords: true }).map((t) => ({ ...t, pos: token.pos, end: token.end })));
      continue;
    }
    if (token.value.startsWith('-')) {
      if ((wrapper === 'env' || wrapper === 'sudo' || wrapper === 'doas') && token.value.startsWith('--chdir=')) {
        wrapperChdir = token.value.slice('--chdir='.length); continue;
      }
      if (wrapper === 'env' && token.value.startsWith('-C') && token.value.length > 2) {
        wrapperChdir = token.value.slice(2); continue;
      }
      if ((wrapper === 'sudo' || wrapper === 'doas') && token.value.startsWith('-D') && token.value.length > 2) {
        wrapperChdir = token.value.slice(2); continue;
      }
      const cl = parseWrapperCluster(wrapper, token.value);
      if (cl) { if (cl.chdir) wrapperChdir = cl.chdir; wrapperValue = !!cl.valueNext; wrapperChdirNext = !!cl.chdirNext; continue; }
      wrapperValue = WRAPPER_VALUE_OPTIONS.get(wrapper)?.has(token.value) === true;
      wrapperChdirNext = wrapperValue && (
        (wrapper === 'env' && (token.value === '-C' || token.value === '--chdir'))
        || ((wrapper === 'sudo' || wrapper === 'doas') && (token.value === '-D' || token.value === '--chdir'))
      );
      continue;
    }
    if (token.value === '') continue;
    if (operands > 0) { operands -= 1; continue; }
    if (ASSIGNMENT.test(token.value)) { visit.assignment?.(token); continue; }
    const candidate = commandName(token.value);
    // Skip only complete case patterns. A | in an ordinary pipeline
    // must still expose the next command to the directory guard.
    if (visit.directoryChanges && token.value === 'case' && token.end - token.pos === 4 &&
        !tokens[index + 1]?.operator && tokens[index + 2]?.value === 'in') {
      let j = index + 3;
      while (tokens[j]?.operator && tokens[j].value === '\n') j++;
      if (tokens[j]?.operator && tokens[j].value === '(') j++;
      while (tokens[j] && !tokens[j].operator) {
        const separator = tokens[++j];
        if (!separator?.operator) break;
        if (separator.value === ')') index = j - 1;
        if (separator.value !== '|') break;
        j++;
      }
    }
    // Bash also accepts function declarations without parentheses.
    if (visit.directoryChanges && candidate === 'function' && tokens[index + 2]?.value === '{') {
      index += 1;
      continue;
    }
    if (WRAPPERS.has(candidate)) { wrapper = candidate; operands = WRAPPER_OPERANDS.get(candidate) || 0; continue; }
    // A grouping word alone (`(`, `{`) names no command: the next word does.
    if (candidate === '') continue;
    name = candidate;
    visit.command(name, token, wrapperChdir);
    wrapperChdir = '';
    if (closes > 0) {
      visit.end?.(')');
      visit.closeSubshell?.(closes, token.end ?? token.pos ?? 0);
      name = ''; wrapper = ''; wrapperValue = false; wrapperChdirNext = false; wrapperChdir = ''; operands = 0; split = false;
    }
  }
  visit.end?.('');
}

// If a command substitution starts at `index`, adds its body and returns the
// index of its last character; otherwise returns `index`.
function substitutionAt(text, index, bodies, process = false) {
  if (text[index] === '`') {
    const end = text.indexOf('`', index + 1);
    if (end < 0) return text.length;
    bodies.push({ body: text.slice(index + 1, end), offset: index });
    return end;
  }
  if ((text[index] === '$' || (process && '<>'.includes(text[index]))) && text[index + 1] === '(' && text[index + 2] !== '(') {
    let depth = 1, end = index + 2, q = '';
    while (end < text.length && depth > 0) {
      const c = text[end];
      if (q === "'") { if (c === "'") q = ''; }
      else if (q === "$'") { if (c === '\\') end += 1; else if (c === "'") q = ''; }
      else if (q === '"') { if (c === '\\') end += 1; else if (c === '"') q = ''; }
      else if (c === '\\') { end += 1; }
      else if (c === "'") { q = "'"; }
      else if (c === '$' && text[end + 1] === "'") { q = "$'"; end += 1; }
      else if (c === '"') { q = '"'; }
      else if (c === '(') { depth += 1; }
      else if (c === ')') { depth -= 1; }
      end += 1;
    }
    bodies.push({ body: text.slice(index + 2, depth === 0 ? end - 1 : end), offset: index });
    return end - 1;
  }
  return index;
}

// The body of a heredoc that starts at `start`, up to the line that is its
// delimiter; null without that line.
function heredocBody(command, start, { word, stripTabs }) {
  let offset = start;
  while (offset <= command.length) {
    const newline = command.indexOf('\n', offset);
    const end = newline < 0 ? command.length : newline;
    const line = command.slice(offset, end).replace(/\r$/, '');
    if ((stripTabs ? line.replace(/^\t+/, '') : line) === word) return { text: command.slice(start, offset), end };
    if (newline < 0) return null;
    offset = end + 1;
  }
  return null;
}

const HEREDOC_START = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|(\\?)([^ \t\n;&|<>()'"]+))/;

// The command lines a command substitution runs, with their character offset
// in `command`. It follows the quoting of shellTokens: nothing runs inside
// single quotes, `$'…'`, a comment or the body of a heredoc with a quoted
// delimiter; in the body of any other heredoc quotes are text and substitutions
// run. `$((…))` is arithmetic.
function shellSubstitutionsWithOffsets(command) {
  const bodies = [];
  let quote = '', heredoc = null, wordStart = true;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (quote === "'") { if (ch === "'") quote = ''; continue; }
    if (quote === "$'") { if (ch === '\\') i += 1; else if (ch === "'") quote = ''; continue; }
    if (ch === '\\') { i += 1; wordStart = false; continue; }
    if (!quote) {
      if (ch === '#' && wordStart) {
        while (i + 1 < command.length && command[i + 1] !== '\n') i += 1;
        continue;
      }
      if (ch === "'") { quote = "'"; wordStart = false; continue; }
      if (ch === '$' && command[i + 1] === "'") { quote = "$'"; i += 1; wordStart = false; continue; }
      if (ch === '<' && command[i + 1] === '<') {
        const found = command[i + 2] === '<' ? null : HEREDOC_START.exec(command.slice(i));
        if (found) heredoc = { word: found[2] ?? found[3] ?? found[5], quoted: found[5] === undefined || found[4] !== '', stripTabs: found[1] === '-' };
        i += found ? found[0].length - 1 : 2;
        wordStart = false;
        continue;
      }
      if (ch === '\n' && heredoc) {
        const body = heredocBody(command, i + 1, heredoc);
        if (body) {
          if (!heredoc.quoted) {
            const bodyStart = i + 1;
            const inner = [];
            for (let at = 0; at < body.text.length; at += 1) {
              if (body.text[at] === '\\') at += 1;
              else at = substitutionAt(body.text, at, inner);
            }
            for (const item of inner) bodies.push({ body: item.body, offset: bodyStart + item.offset });
          }
          i = body.end;
        }
        heredoc = null; wordStart = true;
        continue;
      }
    }
    if (ch === '"') { quote = quote ? '' : '"'; wordStart = false; continue; }
    const end = substitutionAt(command, i, bodies, !quote);
    if (end !== i) { i = end; wordStart = false; continue; }
    wordStart = !quote && /[ \t\r\n;&|(]/.test(ch);
  }
  return bodies;
}

function shellSubstitutions(command) {
  return shellSubstitutionsWithOffsets(command).map((entry) => entry.body);
}

// The files a command line reads: the operands of the READERS and the targets
// of `<`. Only literal words count, unless `expansions` asks for more: the
// words with an expansion or a glob (their name still classifies the file)
// and the command lines of a command substitution.
function extractShellReadPaths(command, { expansions = false, depth = 0 } = {}) {
  const paths = [];
  let reader = false, skipValue = false, codeNext = false, pattern = false;
  walkCommands(command, {
    input(token) { if (token.literal || expansions) paths.push(token.value); },
    command(name, token) { reader = READERS.has(name) && (token.literal || !/[$*?]/.test(token.value)); skipValue = false; codeNext = false; pattern = PATTERN_FIRST.has(name); },
    word(name, token) {
      if (SHELLS.has(name)) {
        if (codeNext && depth < MAX_NESTING) paths.push(...extractShellReadPaths(token.value, { expansions, depth: depth + 1 }));
        codeNext = !codeNext && SHELL_CODE_OPTION.test(token.value);
        return;
      }
      if (!reader) return;
      if (skipValue) { skipValue = false; return; }
      if (VALUE_OPTIONS.get(name)?.has(token.value.toLowerCase())) { skipValue = true; return; }
      if (PATTERN_FIRST.has(name) && (FILTER_FIRST.has(name) ? FILTER_OPTION : PATTERN_OPTION).test(token.value)) {
        pattern = false; skipValue = (FILTER_FIRST.has(name) ? FILTER_OPTION_ALONE : PATTERN_OPTION_ALONE).test(token.value); return;
      }
      if (token.value.startsWith('-')) return;
      if (pattern) { pattern = false; return; }
      const operand = token.literal ? token.value : unparenthesized(token.value);
      if (operand !== '' && (token.literal || expansions)) paths.push(operand);
    },
  });
  if (expansions && depth < MAX_NESTING) {
    for (const body of shellSubstitutions(command)) paths.push(...extractShellReadPaths(body, { expansions, depth: depth + 1 }));
  }
  return paths;
}

// The file names an interpreter with inline code may open: the string
// literals of the code (`open('id_rsa')`), cut into path-shaped pieces, and
// the operands after it (`perl -pe 1 .env`). An identifier of the code is not
// a file name. Nested shells and command substitutions are walked too.
function extractShellCodeFiles(command, depth = 0) {
  const files = [];
  let codeNext = false, code = false;
  walkCommands(command, {
    input() {},
    command() { codeNext = false; code = false; },
    word(name, token) {
      if (SHELLS.has(name)) {
        if (codeNext && depth < MAX_NESTING) files.push(...extractShellCodeFiles(token.value, depth + 1));
        codeNext = !codeNext && SHELL_CODE_OPTION.test(token.value);
        return;
      }
      if (!INTERPRETER.test(name)) return;
      if (codeNext) {
        codeNext = false; code = true;
        for (const literal of token.value.match(CODE_STRING) || []) files.push(...literal.slice(1, -1).split(CODE_SPLIT).filter(Boolean));
      } else if (CODE_OPTION.test(token.value)) codeNext = true;
      else if (code && token.value !== '' && !token.value.startsWith('-') && !/[ \t\r\n]/.test(token.value)) files.push(token.literal ? token.value : unparenthesized(token.value));
    },
  });
  if (depth < MAX_NESTING) {
    for (const body of shellSubstitutions(command)) files.push(...extractShellCodeFiles(body, depth + 1));
  }
  return files;
}

// The words of a command line that may name a file, whatever the command:
// every word without blanks, and what follows its `=`. NAME_ONLY commands are
// left out, and a nested shell or a command substitution is walked as another
// command line. A quoted text with blanks is not an operand: a message or a
// nested ssh command names no file the command reads.
function extractShellNamedFiles(command, depth = 0) {
  const files = [];
  const add = (word) => {
    if (word === '' || /[ \t\r\n]/.test(word)) return;
    files.push(ungroup(word));
    const equals = word.indexOf('=');
    if (equals > 0) files.push(ungroup(word.slice(equals + 1)));
  };
  let skipValue = false, codeNext = false;
  walkCommands(command, {
    input(token) { add(token.value); },
    assignment(token) { add(token.value); },
    command(name, token) { skipValue = false; codeNext = false; if (!NAME_ONLY.has(name)) add(token.value); },
    word(name, token) {
      if (NAME_ONLY.has(name)) return;
      if (skipValue) { skipValue = false; return; }
      if (SHELLS.has(name)) {
        if (codeNext && depth < MAX_NESTING) files.push(...extractShellNamedFiles(token.value, depth + 1));
        else if (!codeNext) add(token.value);
        codeNext = !codeNext && SHELL_CODE_OPTION.test(token.value);
        return;
      }
      if (name === 'scp' && SCP_OPTIONS.has(token.value.toLowerCase())) { skipValue = true; return; }
      add(token.value);
    },
  });
  if (depth < MAX_NESTING) {
    for (const body of shellSubstitutions(command)) files.push(...extractShellNamedFiles(body, depth + 1));
  }
  return files;
}

function baseName(file) {
  return file.split(/[\\/]/).pop().toLowerCase();
}

// The classification of a string of inline code that may not be a file: a
// dictionary key, a property name. A name that only looks like a private key
// (`id_token`, `ssl.key`) counts when it is one of the OpenSSH names, has an
// `id_` prefix and a `.key` or `.pem` extension, lives under a `.ssh`
// directory or exists on disk; a bare `credentials`, when it exists.
function classifyNamedFile(file, exists = () => false) {
  const found = classifySensitiveFile(file);
  if (!found) return null;
  const base = baseName(file);
  if (found.kind === 'private-key') {
    const sure = KEY_NAMES.has(base) || (base.startsWith('id_') && /\.(?:key|pem)$/.test(base)) || underSshDirectory(file);
    return sure || exists(file) ? found : null;
  }
  if (base === 'credentials' && !/[\\/]/.test(file)) return exists(file) ? found : null;
  return found;
}

// True when a word of any command names an SSH private key: a file under a
// `.ssh` directory that the classifier denies (any name but the public ones,
// a glob or an expansion included), an OpenSSH name with a directory, or an
// `id_` name that exists on disk. A bare word is not enough (`gh search code
// id_rsa`), and neither is a `.key` extension: `--key=tls.key`, `{.data.key}`
// and `slides.key` are ordinary arguments, and curl or openssl use a key
// without printing it.
function namesSshKey(file, exists = () => false) {
  if (classifySensitiveFile(file)?.kind !== 'private-key') return false;
  const base = baseName(file);
  if (underSshDirectory(file)) return true;
  if (!base.startsWith('id_')) return false;
  return (KEY_NAMES.has(base) && /[\\/]/.test(file)) || exists(file);
}

// The files a command line reads, for the read guards: the operands of the
// readers and the files its inline code names.
function shellReadFiles(command, exists) {
  return [
    ...extractShellReadPaths(command, { expansions: true }),
    ...extractShellCodeFiles(command).filter((file) => classifyNamedFile(file, exists) !== null),
  ];
}

const CHDIR_COMMANDS = new Set(['cd', 'pushd', 'popd']);
const CHDIR_OPTION = /(?:^|\s)--chdir(?:[\s=]|$)|\benv\b[^\n;&|]*\s-C|\bsudo\b[^\n;&|]*\s-D/;

// True when a command line changes directory: `cd`, `pushd` or `popd` as a
// command (behind a wrapper or a keyword, in a nested shell or a
// substitution), or the chdir option of a wrapper.
function changesDirectory(command, depth = 0) {
  let found = CHDIR_OPTION.test(command), codeNext = false;
  walkCommands(command, {
    directoryChanges: true,
    input() {},
    command(name) { codeNext = false; found = found || CHDIR_COMMANDS.has(name); },
    word(name, token) {
      if (!SHELLS.has(name)) return;
      if (codeNext && depth < MAX_NESTING) found = found || changesDirectory(token.value, depth + 1);
      codeNext = !codeNext && SHELL_CODE_OPTION.test(token.value);
    },
  });
  return found || (depth < MAX_NESTING && shellSubstitutions(command).some((body) => changesDirectory(body, depth + 1)));
}

// True when the command line names a file the classifier denies by name: a
// file it reads (an operand of a reader, a `<` target, a string of inline
// code), or an SSH private key named by a word of any other command. A
// directory a reader walks is not a key file, whatever its name; after a
// change of directory the disk of the workspace says nothing about an operand.
function namesDeniedFile(command, exists, isDirectory = () => false) {
  const moved = changesDirectory(command);
  const directory = (file) => !moved && isDirectory(file);
  return shellReadFiles(command, exists).some((file) => classifySensitiveFile(file, { directory: directory(file) })?.action === 'deny')
    || extractShellNamedFiles(command).some((file) => namesSshKey(file, exists));
}

// A path with its leading tilde replaced by the home directory.
function expandHome(file) {
  return file.replace(/^~(?=$|[\\/])/, os.homedir());
}

// Whether a word of a command line exists as a file of the workspace.
function fileExistsIn(workspace) {
  return (file) => {
    try {
      return fs.statSync(path.resolve(workspace, expandHome(file))).isFile();
    } catch {
      return false;
    }
  };
}

// Whether a word of a command line exists as a directory of the workspace.
function directoryExistsIn(workspace) {
  return (file) => {
    try {
      return fs.statSync(path.resolve(workspace, expandHome(file))).isDirectory();
    } catch {
      return false;
    }
  };
}

// --- CLI-owned shell mutation guard (E1.160, REQ-hooks-029) ---
// Bounded literal recognizer over shell commands: detects output redirections
// and POSIX / cmd / PowerShell mutating commands targeting idd/<id>/state.yaml
// (and its .tmp/.bak), idd/archive/**, .ospec/review-receipts/**, .ospec/turns,
// or deleting/moving their ancestor directories (idd, idd/<id>, .ospec).
// Mirrored in internal/hooks/shellfileaccess.go.

const CLI_STATE_FILE_RE = /^state\.yaml(?:\.|$)/;
const POSIX_SHELL_CODE_RE = /^-[A-Za-z]*c[A-Za-z]*$/;
const PWSH_CODE_OPT_RE = /^-(?:c|co|com|comm|comma|comman|command)$/i;
const CMD_CODE_OPT_RE = /^(?:\/\/?[a-bd-jl-z](?::(?:on|off|[0-9a-f]{1,2}))?)*\/\/?[ck](.*)$/is;
const CMD_SWITCH_RE = /^\/(?:-?[a-z]|[a-z]:[^\s/\\]*)$/i;
const CD_POSIX_FLAG_RE = /^-[LPe@]+$/;

const PWSH_SHELLS = new Set(['pwsh', 'powershell']);
const PWSH_VALUED_OPTS = new Set([
  '-executionpolicy', '-ep', '-ex', '-windowstyle', '-w', '-workingdirectory', '-wd',
  '-configurationname', '-settingsfile', '-outputformat', '-of', '-inputformat', '-if', '-version', '-v',
]);
const CLI_DIR_COMMANDS = new Set(['cd', 'chdir', 'set-location', 'sl', 'pushd', 'push-location', 'popd', 'pop-location']);
const CLI_DELETE_COMMANDS = new Set(['rm', 'rmdir', 'rd', 'unlink', 'del', 'erase', 'remove-item', 'ri']);
const CLI_CMD_DELETE = new Set(['del', 'erase', 'rd', 'rmdir']);
const CLI_MOVE_COMMANDS = new Set(['mv', 'move', 'move-item', 'mi']);
const CLI_RENAME_COMMANDS = new Set(['ren', 'rename', 'rename-item', 'rni']);
const CLI_COPY_COMMANDS = new Set(['cp', 'copy', 'copy-item', 'ci', 'install']);
const GIT_GLOBAL_VALUED = new Set(['-c', '--git-dir', '--work-tree', '--namespace', '--config-env', '--super-prefix']);
const PS_COMMON_VALUED = new Set([
  '-filter', '-include', '-exclude', '-stream', '-credential',
  '-erroraction', '-warningaction', '-informationaction', '-outvariable', '-errorvariable', '-ea', '-wa',
]);

function cliCommandName(name) {
  return name.replace(/\.(?:exe|cmd|bat)$/, '');
}

// Strips unmatched trailing `)` or `}` left by subshell or brace grouping,
// keeping balanced parentheses inside quoted paths (e.g. `Program Files (x86)`).
function stripUnmatchedClosing(token) {
  let value = token.value;
  if (token.literal) return value;
  const closes = subshellCloses(token);
  if (closes > 0) value = value.slice(0, -closes);
  let braces = value.split('{').length - value.split('}').length;
  while (braces < 0 && value.endsWith('}')) {
    value = value.slice(0, -1);
    braces += 1;
  }
  return value;
}

// Linear-time glob match for a single path segment (*, ?, [...]) against a
// short ASCII literal target (no backtracking).
function globMatchesSegment(pattern, target) {
  let dp = new Array(target.length + 1).fill(false);
  dp[0] = true;
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    const next = new Array(target.length + 1).fill(false);
    if (ch === '*') {
      let seen = false;
      for (let j = 0; j <= target.length; j += 1) {
        seen = seen || dp[j];
        next[j] = seen;
      }
    } else if (ch === '?') {
      for (let j = 0; j < target.length; j += 1) {
        if (dp[j]) next[j + 1] = true;
      }
    } else if (ch === '[') {
      const close = pattern.indexOf(']', i + 1);
      if (close > i + 1) {
        const spec = pattern.slice(i + 1, close);
        const negate = spec[0] === '!' || spec[0] === '^';
        const body = negate ? spec.slice(1) : spec;
        for (let j = 0; j < target.length; j += 1) {
          if (!dp[j]) continue;
          const c = target[j];
          let hit = false;
          for (let k = 0; k < body.length; k += 1) {
            if (k + 2 < body.length && body[k + 1] === '-') {
              if (c >= body[k] && c <= body[k + 2]) hit = true;
              k += 2;
            } else if (body[k] === c) {
              hit = true;
            }
          }
          if (negate ? !hit : hit) next[j + 1] = true;
        }
        i = close;
      } else {
        for (let j = 0; j < target.length; j += 1) {
          if (dp[j] && target[j] === '[') next[j + 1] = true;
        }
      }
    } else {
      for (let j = 0; j < target.length; j += 1) {
        if (dp[j] && target[j] === ch) next[j + 1] = true;
      }
    }
    dp = next;
  }
  return dp[target.length];
}

function segmentMatches(segment, literal) {
  if (segment === literal) return true;
  if (!/[*?[]/.test(segment)) return false;
  return globMatchesSegment(segment, literal);
}

// Platform-independent lexical path cleaner using `/` separators so Windows
// backslashes and `..` normalize identically on Linux and Windows.
function cleanSlashPath(raw) {
  const slash = raw.replace(/\\/g, '/');
  let prefix = '';
  let rest = slash;
  if (/^[A-Za-z]:/.test(slash)) {
    prefix = `${slash.slice(0, 2)}/`;
    rest = slash.slice(2).replace(/^\/+/, '');
  } else if (slash.startsWith('/')) {
    prefix = '/';
    rest = slash.slice(1);
  }
  const parts = [];
  for (const seg of rest.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop();
      else if (!prefix) parts.push('..');
    } else {
      parts.push(seg);
    }
  }
  return prefix + parts.join('/');
}

function isAbsoluteSlashPath(raw) {
  const slash = raw.replace(/\\/g, '/');
  return slash.startsWith('/') || /^[A-Za-z]:/.test(slash);
}

function resolveShellPath(base, raw) {
  if (!raw) return '';
  const expanded = expandHome(raw);
  if (isAbsoluteSlashPath(expanded) || !base) return cleanSlashPath(expanded);
  return cleanSlashPath(`${base.replace(/\\/g, '/')}/${expanded.replace(/\\/g, '/')}`);
}

function pathBaseName(raw) {
  const cleaned = cleanSlashPath(raw).replace(/\/+$/, '');
  const slash = cleaned.lastIndexOf('/');
  const base = slash >= 0 ? cleaned.slice(slash + 1) : cleaned;
  return base === '' || base === '.' || base === '..' || /^[A-Za-z]:$/.test(base) ? '' : base;
}

function pathDirName(resolved) {
  const cleaned = resolved.replace(/\/+$/, '');
  const slash = cleaned.lastIndexOf('/');
  if (slash < 0) return '';
  if (slash === 0) return '/';
  if (slash === 2 && /^[A-Za-z]:$/.test(cleaned.slice(0, 2))) return cleaned.slice(0, 3);
  return cleaned.slice(0, slash);
}

// Matches `idd` or `.ospec` literally or via a specific glob (with at least
// one alphanumeric character so bare `*` or `.*` never matches unrelated dirs).
function specificSegmentMatches(segment, literal) {
  return segment === literal || (/[a-z0-9]/.test(segment) && segmentMatches(segment, literal));
}

function isCliOwnedShellPath(filePath) {
  if (!filePath) return false;
  const segments = filePath.toLowerCase().split(/[\\/]+/).filter(Boolean);
  return segments.some((segment, index) => {
    const after = segments.length - index - 1;
    if (specificSegmentMatches(segment, 'idd')) {
      if (after >= 1 && segmentMatches(segments[index + 1], 'archive')) return true;
      if (after === 2) {
        const leaf = segments[index + 2];
        return CLI_STATE_FILE_RE.test(leaf)
          || segmentMatches(leaf, 'state.yaml')
          || segmentMatches(leaf, 'state.yaml.bak')
          || segmentMatches(leaf, 'state.yaml.tmp');
      }
      return false;
    }
    if (specificSegmentMatches(segment, '.ospec')) {
      if (after >= 1 && segmentMatches(segments[index + 1], 'review-receipts')) return true;
      if (after === 1 && segmentMatches(segments[index + 1], 'turns')) return true;
    }
    return false;
  });
}

function isCliOwnedShellAncestor(filePath) {
  if (!filePath) return false;
  const segments = filePath.toLowerCase().split(/[\\/]+/).filter(Boolean);
  return segments.some((segment, index) => {
    const after = segments.length - index - 1;
    if (specificSegmentMatches(segment, 'idd')) {
      if (after === 0) return segment === 'idd' || !segment.includes('*');
      if (after === 1) {
        const child = segments[index + 1];
        return !child.includes('.') || segmentMatches(child, 'archive');
      }
      return false;
    }
    if (specificSegmentMatches(segment, '.ospec') && after === 0) {
      return segment === '.ospec' || !segment.includes('*') || segment.startsWith('.osp');
    }
    return false;
  });
}

function isCliOwnedOrAncestor(filePath) {
  return isCliOwnedShellPath(filePath) || isCliOwnedShellAncestor(filePath);
}

function expandCommaTargets(value) {
  if (!value.includes(',')) return [value];
  const parts = value.split(',').map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? [value, ...parts] : parts.length === 1 ? parts : [value];
}

function splitPsOption(word) {
  const match = /^(-[A-Za-z][A-Za-z0-9_-]*):(.*)$/s.exec(word);
  return match
    ? { opt: match[1].toLowerCase(), value: match[2], hasValue: true }
    : { opt: word.toLowerCase(), value: '', hasValue: false };
}

// Consumes one PowerShell parameter value (and any comma-continued next tokens).
function consumePsValues(args, index, inlineValue, hasInline, out) {
  let i = index;
  let val = hasInline ? inlineValue : (i + 1 < args.length ? stripUnmatchedClosing(args[++i]) : '');
  if (val) out.push(val);
  while (val.endsWith(',') && i + 1 < args.length) {
    val = stripUnmatchedClosing(args[++i]);
    if (val) out.push(val);
  }
  return i;
}

function checkTargets(targets, cwd, match) {
  for (const raw of targets) {
    for (const part of expandCommaTargets(raw)) {
      if (match(resolveShellPath(cwd, part))) return true;
    }
  }
  return false;
}

function splitDestAndSources(dest, sources, positionals, singleIntoCwd, cwd) {
  if (dest) return { srcs: [...sources, ...positionals], dests: [dest] };
  if (sources.length > 0) return { srcs: sources, dests: positionals };
  if (positionals.length >= 2) return { srcs: positionals.slice(0, -1), dests: [positionals[positionals.length - 1]] };
  if (singleIntoCwd && positionals.length === 1) return { srcs: positionals, dests: [cwd] };
  return { srcs: positionals, dests: [] };
}

function checkDestWrite(srcs, dests, cwd, match) {
  for (const d of dests) {
    for (const dPart of expandCommaTargets(d)) {
      const rd = resolveShellPath(cwd, dPart);
      if (match(rd)) return true;
      for (const s of srcs) {
        for (const sPart of expandCommaTargets(s)) {
          const base = pathBaseName(sPart);
          if (base && match(resolveShellPath(rd, base))) return true;
        }
      }
    }
  }
  return false;
}

const DELETE_VALUED = new Set(['--pathspec-from-file']);
const SUFFIX_VALUED = new Set(['-S', '--suffix']);
const RENAME_VALUED = new Set(['-e', '-E']);
const COPY_VALUED = new Set(['-S', '--suffix', '-fromsession', '-tosession']);
const INSTALL_VALUED = new Set(['-g', '--group', '-m', '--mode', '-o', '--owner', '-S', '--suffix']);
const TEE_VALUED = new Set(['-variable', '-inputobject', '-encoding', '--output-error']);
const TOUCH_VALUED = new Set(['-d', '--date', '-r', '--reference', '-t', '--time']);
const TRUNCATE_VALUED = new Set(['-s', '--size', '-r', '--reference']);
const PS_WRITE_VALUED = new Set(['-value', '-encoding', '-delimiter', '-width', '-inputobject', '-itemtype', '-type', '-target']);

function parseCommandArgs(args, spec) {
  const paths = [];
  const positionals = [];
  let dest = '', newName = '', itemName = '';
  let recursive = false, isInstallDir = false, endOpts = false;
  for (let i = 0; i < args.length; i += 1) {
    const val = stripUnmatchedClosing(args[i]);
    if (!endOpts) {
      if (val === '--') { endOpts = true; continue; }
      if (spec.cmdSwitches && CMD_SWITCH_RE.test(val)) continue;
      if (spec.targetDir) {
        if (val.startsWith('--target-directory=')) { dest = val.slice('--target-directory='.length); continue; }
        if (val === '--target-directory') {
          if (i + 1 < args.length) dest = stripUnmatchedClosing(args[++i]);
          continue;
        }
      }
      if (val.startsWith('-') && val.length > 1) {
        const ps = splitPsOption(val);
        if (spec.targetDir && ps.opt === '-destination') {
          dest = ps.hasValue ? ps.value : (i + 1 < args.length ? stripUnmatchedClosing(args[++i]) : '');
          continue;
        }
        if (spec.psPath && (ps.opt === '-path' || ps.opt === '-literalpath' || ps.opt === '-lp')) {
          i = consumePsValues(args, i, ps.value, ps.hasValue, paths);
          continue;
        }
        if (spec.psFilePath && ps.opt === '-filepath') {
          i = consumePsValues(args, i, ps.value, ps.hasValue, paths);
          continue;
        }
        if (spec.psNewName && ps.opt === '-newname') {
          newName = ps.hasValue ? ps.value : (i + 1 < args.length ? stripUnmatchedClosing(args[++i]) : '');
          continue;
        }
        if (spec.psName && ps.opt === '-name') {
          itemName = ps.hasValue ? ps.value : (i + 1 < args.length ? stripUnmatchedClosing(args[++i]) : '');
          continue;
        }
        if (spec.cpFlags && (ps.opt === '--recursive' || ps.opt === '--archive' || ps.opt === '-recurse')) {
          recursive = true; continue;
        }
        if (spec.installDir && val === '--directory') { isInstallDir = true; continue; }
        if (spec.shortT && !val.startsWith('--') && (!ps.hasValue || /^-[A-Za-z]*t[A-Za-z]:[\\/]/.test(val)) && !PS_COMMON_VALUED.has(ps.opt)
          && ps.opt !== '-whatif' && ps.opt !== '-confirm' && ps.opt !== '-passthru' && ps.opt !== '-container') {
          for (let k = 1; k < val.length; k += 1) {
            const ch = val[k];
            if (spec.shortCpCluster && (ch === 'r' || ch === 'R' || ch === 'a')) recursive = true;
            if (spec.installDir && ch === 'd') isInstallDir = true;
            if (spec.valued?.has(`-${ch}`)) { if (k === val.length - 1) i += 1; break; }
            if (ch === 't') {
              if (k < val.length - 1) dest = val.slice(k + 1);
              else if (i + 1 < args.length) dest = stripUnmatchedClosing(args[++i]);
              break;
            }
          }
          continue;
        }
        const isValued = (spec.valued && (spec.valued.has(val) || (ps.opt.length > 2 && spec.valued.has(ps.opt))))
          || (spec.psCommon && PS_COMMON_VALUED.has(ps.opt));
        if (isValued && !ps.hasValue && !val.includes('=')) i += 1;
        continue;
      }
    }
    if (val && (!spec.skipDash || val !== '-')) positionals.push(val);
  }
  return { paths, positionals, dest, newName, itemName, recursive, isInstallDir };
}

function evalDelete(name, args, cwd) {
  const p = parseCommandArgs(args, { cmdSwitches: CLI_CMD_DELETE.has(name), psPath: true, psCommon: true, valued: DELETE_VALUED });
  return checkTargets([...p.paths, ...p.positionals], cwd, isCliOwnedOrAncestor);
}

function evalMove(name, args, cwd) {
  const p = parseCommandArgs(args, { cmdSwitches: name === 'move', targetDir: true, shortT: name === 'mv', psPath: true, psCommon: true, valued: SUFFIX_VALUED });
  const { srcs, dests } = splitDestAndSources(p.dest, p.paths, p.positionals, false, cwd);
  return checkTargets(srcs, cwd, isCliOwnedOrAncestor) || checkDestWrite(srcs, dests, cwd, isCliOwnedOrAncestor);
}

function evalRename(name, args, cwd) {
  const p = parseCommandArgs(args, { cmdSwitches: name === 'ren' || name === 'rename', psPath: true, psNewName: true, psCommon: true, valued: RENAME_VALUED });
  if (p.paths.length > 0 || p.newName) {
    const srcs = p.paths.length > 0 ? p.paths : p.positionals.splice(0, 1);
    const next = p.newName || p.positionals.shift() || '';
    for (const s of srcs) {
      for (const part of expandCommaTargets(s)) {
        const rs = resolveShellPath(cwd, part);
        if (isCliOwnedOrAncestor(rs)) return true;
        if (next && (isCliOwnedOrAncestor(resolveShellPath(pathDirName(rs), next)) || isCliOwnedOrAncestor(resolveShellPath(cwd, next)))) return true;
      }
    }
    return false;
  }
  if (p.positionals.length === 2) {
    const rs = resolveShellPath(cwd, p.positionals[0]);
    return isCliOwnedOrAncestor(rs)
      || isCliOwnedOrAncestor(resolveShellPath(pathDirName(rs), p.positionals[1]))
      || isCliOwnedOrAncestor(resolveShellPath(cwd, p.positionals[1]));
  }
  return checkTargets(p.positionals, cwd, isCliOwnedOrAncestor);
}

function evalCopy(name, args, cwd) {
  const p = parseCommandArgs(args, {
    cmdSwitches: name === 'copy', targetDir: true, shortT: name === 'cp' || name === 'install',
    psPath: true, psCommon: true, cpFlags: name !== 'install', shortCpCluster: name === 'cp',
    installDir: name === 'install', valued: name === 'install' ? INSTALL_VALUED : COPY_VALUED,
  });
  if (p.isInstallDir) return checkTargets(p.positionals, cwd, isCliOwnedShellPath);
  const { srcs, dests } = splitDestAndSources(p.dest, p.paths, p.positionals, name === 'copy', cwd);
  return checkDestWrite(srcs, dests, cwd, p.recursive ? isCliOwnedOrAncestor : isCliOwnedShellPath);
}

function evalLn(args, cwd) {
  const p = parseCommandArgs(args, { targetDir: true, shortT: true, valued: SUFFIX_VALUED });
  const { srcs, dests } = splitDestAndSources(p.dest, [], p.positionals, true, cwd);
  return checkDestWrite(srcs, dests, cwd, isCliOwnedOrAncestor);
}

function evalSed(args, cwd) {
  let inPlace = false;
  let inPlaceNext = false;
  let hasScriptOpt = false;
  let endOpts = false;
  const operands = [];
  for (let i = 0; i < args.length; i += 1) {
    const val = stripUnmatchedClosing(args[i]);
    if (endOpts) { operands.push(val); continue; }
    if (inPlaceNext) {
      inPlaceNext = false;
      if (val === '') continue;
      if (!val.startsWith('-') && val.startsWith('.') && !/[\\/]/.test(val) && i + 2 < args.length) continue;
    }
    if (val === '--') { endOpts = true; continue; }
    if (val === '--in-place' || val.startsWith('--in-place=')) { inPlace = true; continue; }
    if (val === '--expression' || val === '--file') { hasScriptOpt = true; i += 1; continue; }
    if (val.startsWith('--expression=') || val.startsWith('--file=')) { hasScriptOpt = true; continue; }
    if (val.startsWith('--')) continue;
    if (val.startsWith('-') && val.length > 1) {
      for (let k = 1; k < val.length; k += 1) {
        const ch = val[k];
        if (ch === 'e' || ch === 'f') {
          hasScriptOpt = true;
          if (k === val.length - 1) i += 1;
          break;
        }
        if (ch === 'i') {
          inPlace = true;
          if (k === val.length - 1) inPlaceNext = true;
          break;
        }
      }
      continue;
    }
    operands.push(val);
  }
  if (!inPlace) return false;
  const files = hasScriptOpt ? operands : operands.slice(1);
  return files.some((file) => file && isCliOwnedShellPath(resolveShellPath(cwd, file)));
}

function evalTee(args, cwd) {
  const p = parseCommandArgs(args, { psPath: true, psFilePath: true, psCommon: true, skipDash: true, valued: TEE_VALUED });
  return checkTargets([...p.paths, ...p.positionals].filter((t) => t !== '-'), cwd, isCliOwnedShellPath);
}

function evalTouchOrTruncate(name, args, cwd) {
  const p = parseCommandArgs(args, { valued: name === 'touch' ? TOUCH_VALUED : TRUNCATE_VALUED });
  return checkTargets(p.positionals, cwd, isCliOwnedShellPath);
}

function evalDd(args, cwd) {
  for (const arg of args) {
    const val = stripUnmatchedClosing(arg);
    if (val.slice(0, 3).toLowerCase() === 'of=') {
      const target = val.slice(3);
      if (target && isCliOwnedShellPath(resolveShellPath(cwd, target))) return true;
    }
  }
  return false;
}

function evalGit(args, cwd) {
  let gitCwd = cwd;
  let i = 0;
  while (i < args.length) {
    const val = stripUnmatchedClosing(args[i]);
    if (!val.startsWith('-')) break;
    if (val === '-C' || val === '--work-tree') {
      if (i + 1 < args.length) gitCwd = resolveShellPath(gitCwd, stripUnmatchedClosing(args[i + 1]));
      i += 2; continue;
    }
    if (val.startsWith('--work-tree=')) { gitCwd = resolveShellPath(gitCwd, val.slice(12)); i += 1; continue; }
    if (val.startsWith('-C') && val.length > 2) {
      gitCwd = resolveShellPath(gitCwd, val.slice(2));
      i += 1; continue;
    }
    if (GIT_GLOBAL_VALUED.has(val)) { i += 2; continue; }
    i += 1;
  }
  if (i >= args.length) return false;
  const sub = stripUnmatchedClosing(args[i]).toLowerCase();
  const rest = args.slice(i + 1);
  if (sub === 'rm') return evalDelete('rm', rest, gitCwd);
  if (sub === 'mv') return evalMove('mv', rest, gitCwd);
  return false;
}

function evalFind(args, cwd, depth) {
  const startPaths = [];
  let i = 0;
  while (i < args.length) {
    const val = stripUnmatchedClosing(args[i]);
    if (val === '-H' || val === '-L' || val === '-P' || val.startsWith('-O')) { i += 1; continue; }
    if (val === '-D') { i += 2; continue; }
    break;
  }
  while (i < args.length) {
    const val = stripUnmatchedClosing(args[i]);
    if (!val || val.startsWith('-') || val === '(' || val === ')' || val === '!' || val === ',') break;
    startPaths.push(val);
    i += 1;
  }
  if (startPaths.length === 0) startPaths.push('.');
  let hasDelete = false;
  const pathFilters = [];
  const execCalls = [];
  for (; i < args.length; i += 1) {
    const val = stripUnmatchedClosing(args[i]);
    if (val === '-delete') { hasDelete = true; continue; }
    if ((val === '-path' || val === '-ipath' || val === '-wholename' || val === '-iwholename') && i + 1 < args.length) {
      pathFilters.push(stripUnmatchedClosing(args[++i]));
      continue;
    }
    if ((val === '-exec' || val === '-execdir' || val === '-ok' || val === '-okdir') && i + 1 < args.length) {
      const execDir = val === '-execdir' || val === '-okdir';
      const execTokens = [];
      while (i + 1 < args.length) {
        const next = args[++i];
        if (next.value === ';' || next.value === '+') break;
        execTokens.push(next);
      }
      if (execTokens.length > 0) execCalls.push({ execTokens, execDir });
    }
  }
  const normalizedFilters = pathFilters.map((f) => f.replace(/\*+(idd|\.ospec)([\\/]|$)/gi, '/$1$2'));
  for (const { execTokens, execDir } of execCalls) {
    if (evalTokenCommand(execTokens, cwd, depth)) return true;
    const candidates = [...startPaths, ...normalizedFilters];
    for (const p of candidates) {
      const rp = resolveShellPath(cwd, p);
      const reps = execDir ? ['.', '*'] : (isCliOwnedShellAncestor(rp) ? [p, `${p}/*`] : [p]);
      const execCwd = execDir ? rp : cwd;
      for (const rep of reps) {
        const sub = execTokens.map((t) => (t.value.includes('{}') ? { ...t, value: t.value.replaceAll('{}', rep) } : t));
        if (evalTokenCommand(sub, execCwd, depth)) return true;
      }
    }
  }
  if (!hasDelete) return false;
  return startPaths.some((p) => isCliOwnedOrAncestor(resolveShellPath(cwd, p)))
    || normalizedFilters.some((f) => isCliOwnedOrAncestor(resolveShellPath(cwd, f)));
}

function evalPsWrite(name, args, cwd) {
  const p = parseCommandArgs(args, {
    psPath: true, psFilePath: name === 'out-file', psName: name === 'new-item' || name === 'ni',
    psCommon: true, valued: PS_WRITE_VALUED,
  });
  const targets = p.paths.length > 0 ? p.paths
    : p.positionals.length > 0 ? (name === 'clear-content' || name === 'clc' ? p.positionals : [p.positionals[0]])
    : [];
  if (p.itemName) {
    if (targets.length === 0) return isCliOwnedShellPath(resolveShellPath(cwd, p.itemName));
    for (const raw of targets) {
      for (const part of expandCommaTargets(raw)) {
        const rp = resolveShellPath(cwd, part);
        if (isCliOwnedShellPath(rp) || isCliOwnedShellPath(resolveShellPath(rp, p.itemName))) return true;
      }
    }
    return false;
  }
  return checkTargets(targets, cwd, isCliOwnedShellPath);
}

// Evaluates a slice of remaining tokens (e.g. unquoted `cmd /c del ...` or
// `pwsh -Command Remove-Item ...`) as a simple command, stripping wrappers.
function evalTokenCommand(tokens, cwd, depth) {
  let i = 0, wrapper = '', wrapperValue = false, wrapperChdirNext = false, wrapperChdir = '', operands = 0, split = false;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (wrapperValue) {
      if (wrapperChdirNext) { wrapperChdir = tok.value; wrapperChdirNext = false; }
      wrapperValue = false; i += 1; continue;
    }
    if (wrapper === 'env') {
      const splitString = split ? ['', tok.value] : SPLIT_STRING.exec(tok.value);
      if (splitString) {
        split = splitString[1] === '';
        if (!split) tokens = [...tokens.slice(0, i + 1), ...shellTokens(splitString[1], { emptyWords: true }), ...tokens.slice(i + 1)];
        i += 1; continue;
      }
    }
    if (tok.value.startsWith('-')) {
      if ((wrapper === 'env' || wrapper === 'sudo' || wrapper === 'doas') && tok.value.startsWith('--chdir=')) {
        wrapperChdir = tok.value.slice('--chdir='.length); i += 1; continue;
      }
      if (wrapper === 'env' && tok.value.startsWith('-C') && tok.value.length > 2) {
        wrapperChdir = tok.value.slice(2); i += 1; continue;
      }
      if ((wrapper === 'sudo' || wrapper === 'doas') && tok.value.startsWith('-D') && tok.value.length > 2) {
        wrapperChdir = tok.value.slice(2); i += 1; continue;
      }
      const cl = parseWrapperCluster(wrapper, tok.value);
      if (cl) { if (cl.chdir) wrapperChdir = cl.chdir; wrapperValue = !!cl.valueNext; wrapperChdirNext = !!cl.chdirNext; i += 1; continue; }
      wrapperValue = WRAPPER_VALUE_OPTIONS.get(wrapper)?.has(tok.value) === true;
      wrapperChdirNext = wrapperValue && (
        (wrapper === 'env' && (tok.value === '-C' || tok.value === '--chdir'))
        || ((wrapper === 'sudo' || wrapper === 'doas') && (tok.value === '-D' || tok.value === '--chdir'))
      );
      i += 1; continue;
    }
    if (operands > 0) { operands -= 1; i += 1; continue; }
    if (ASSIGNMENT.test(tok.value)) { i += 1; continue; }
    const candidate = cliCommandName(commandName(tok.value));
    if (WRAPPERS.has(candidate)) { wrapper = candidate; operands = WRAPPER_OPERANDS.get(candidate) || 0; i += 1; continue; }
    if (candidate === '') { i += 1; continue; }
    const cmdCwd = wrapperChdir ? resolveShellPath(cwd, wrapperChdir) : cwd;
    return commandMutatesCliOwned(candidate, tokens.slice(i + 1), cmdCwd, depth);
  }
  return false;
}

function evalNestedShell(name, args, cwd, depth) {
  if (depth >= MAX_NESTING) return false;
  if (SHELLS.has(name)) {
    for (let i = 0; i < args.length; i += 1) {
      const val = stripUnmatchedClosing(args[i]);
      if (val === '--rcfile' || val === '--init-file') { i += 1; continue; }
      if (/^[+-][A-Za-z]+$/.test(val)) {
        const opts = (val.match(/[oO]/g) || []).length;
        if (val[0] === '-' && val.includes('c')) {
          let next = i + 1 + opts;
          if (next < args.length && args[next].value === '--') next += 1;
          return next < args.length && shellWritesCliOwnedIn(args[next].value, cwd, depth + 1);
        }
        i += opts; continue;
      }
      if (val === '--' || !val.startsWith('--')) return false;
    }
    return false;
  }
  if (PWSH_SHELLS.has(name)) {
    let psCwd = cwd;
    for (let i = 0; i < args.length; i += 1) {
      const val = stripUnmatchedClosing(args[i]);
      if (!val.startsWith('-')) return false;
      const ps = splitPsOption(val);
      if (ps.opt === '-workingdirectory' || ps.opt === '-wd') {
        const dir = ps.hasValue ? ps.value : (i + 1 < args.length ? stripUnmatchedClosing(args[++i]) : '');
        if (dir) psCwd = resolveShellPath(psCwd, dir);
        continue;
      }
      if (PWSH_CODE_OPT_RE.test(ps.opt)) {
        if (ps.hasValue) return shellWritesCliOwnedIn(ps.value, psCwd, depth + 1);
        const rest = args.slice(i + 1);
        if (rest.length === 1) return shellWritesCliOwnedIn(rest[0].value, psCwd, depth + 1);
        if (rest.length > 1) {
          return shellWritesCliOwnedIn(rest[0].value, psCwd, depth + 1) || evalTokenCommand(rest, psCwd, depth + 1);
        }
        return false;
      }
      if (PWSH_VALUED_OPTS.has(ps.opt) && !ps.hasValue) i += 1;
    }
    return false;
  }
  if (name === 'cmd') {
    for (let i = 0; i < args.length; i += 1) {
      const val = stripUnmatchedClosing(args[i]);
      const match = CMD_CODE_OPT_RE.exec(val);
      if (match) {
        const inline = match[1];
        const rest = args.slice(i + 1);
        if (inline) {
          if (shellWritesCliOwnedIn(inline, cwd, depth + 1)) return true;
          return rest.length > 0 && evalTokenCommand([{ ...args[i], value: inline }, ...rest], cwd, depth + 1);
        }
        if (rest.length === 1) return shellWritesCliOwnedIn(rest[0].value, cwd, depth + 1);
        if (rest.length > 1) {
          return shellWritesCliOwnedIn(rest[0].value, cwd, depth + 1) || evalTokenCommand(rest, cwd, depth + 1);
        }
        return false;
      }
      if (/^\/\/?[a-z]/i.test(val)) continue;
      return false;
    }
  }
  return false;
}

function commandMutatesCliOwned(name, args, cmdCwd, depth) {
  if (SHELLS.has(name) || PWSH_SHELLS.has(name) || name === 'cmd') {
    return evalNestedShell(name, args, cmdCwd, depth);
  }
  if (CLI_DELETE_COMMANDS.has(name)) return evalDelete(name, args, cmdCwd);
  if (CLI_MOVE_COMMANDS.has(name)) return evalMove(name, args, cmdCwd);
  if (CLI_RENAME_COMMANDS.has(name)) return evalRename(name, args, cmdCwd);
  if (CLI_COPY_COMMANDS.has(name)) return evalCopy(name, args, cmdCwd);
  if (name === 'ln') return evalLn(args, cmdCwd);
  if (name === 'sed') return evalSed(args, cmdCwd);
  if (name === 'tee' || name === 'tee-object') return evalTee(args, cmdCwd);
  if (name === 'touch' || name === 'truncate') return evalTouchOrTruncate(name, args, cmdCwd);
  if (name === 'dd') return evalDd(args, cmdCwd);
  if (name === 'git') return evalGit(args, cmdCwd);
  if (name === 'find') return evalFind(args, cmdCwd, depth);
  if (name === 'set-content' || name === 'sc' || name === 'add-content' || name === 'ac'
    || name === 'out-file' || name === 'clear-content' || name === 'clc' || name === 'new-item' || name === 'ni') {
    return evalPsWrite(name, args, cmdCwd);
  }
  return false;
}

function applyDirChange(name, args, cwd, dirStack) {
  if (name === 'popd' || name === 'pop-location') {
    return dirStack.length > 0 ? dirStack.pop() : '';
  }
  let target = null;
  let endOpts = false;
  for (let i = 0; i < args.length; i += 1) {
    const val = stripUnmatchedClosing(args[i]);
    if (!endOpts) {
      if (val === '--') { endOpts = true; continue; }
      if (/^\/d$/i.test(val)) continue;
      if (CD_POSIX_FLAG_RE.test(val)) continue;
      if (val.startsWith('-') && val.length > 1) {
        const ps = splitPsOption(val);
        if (ps.opt === '-path' || ps.opt === '-literalpath' || ps.opt === '-lp') {
          if (ps.hasValue) target = { value: ps.value, literal: args[i].literal };
          else if (i + 1 < args.length) { i += 1; target = { value: stripUnmatchedClosing(args[i]), literal: args[i].literal }; }
          continue;
        }
        if (PS_COMMON_VALUED.has(ps.opt) && !ps.hasValue) i += 1;
        continue;
      }
    }
    if (target === null) target = { value: val, literal: args[i].literal };
    else return '';
  }
  if (name === 'pushd' || name === 'push-location') dirStack.push(cwd);
  if (target === null) return name === 'cd' ? resolveShellPath('', '~') : '';
  if (!target.literal || !target.value || target.value === '-') return '';
  return resolveShellPath(cwd, target.value);
}

function shellWritesCliOwnedIn(command, workspace, depth) {
  let cwd = workspace ? cleanSlashPath(workspace) : '';
  const dirStack = [];
  const subshellStack = [];
  const cwdHistory = [{ offset: -1, cwd }];
  let found = false;
  let current = null;

  const flushCommand = () => {
    if (!current || found) { current = null; return; }
    const { name, args, chdir, pos } = current;
    current = null;
    if (CLI_DIR_COMMANDS.has(name)) {
      cwd = applyDirChange(name, args, cwd, dirStack);
      cwdHistory.push({ offset: pos, cwd });
      return;
    }
    const cmdCwd = chdir ? resolveShellPath(cwd, chdir) : cwd;
    if (commandMutatesCliOwned(name, args, cmdCwd, depth)) found = true;
  };

  walkCommands(command, {
    input() {},
    output(token) {
      if (found) return;
      const target = stripUnmatchedClosing(token);
      if (target && isCliOwnedShellPath(resolveShellPath(cwd, target))) found = true;
    },
    openSubshell(count) {
      for (let k = 0; k < count; k += 1) subshellStack.push({ cwd, dirDepth: dirStack.length });
    },
    closeSubshell(count, pos) {
      flushCommand();
      for (let k = 0; k < count; k += 1) {
        if (subshellStack.length > 0) {
          const saved = subshellStack.pop();
          cwd = saved.cwd;
          dirStack.length = Math.min(dirStack.length, saved.dirDepth);
          cwdHistory.push({ offset: pos, cwd });
        }
      }
    },
    command(name, token, chdir) {
      flushCommand();
      current = { name: cliCommandName(name), args: [], chdir: chdir || '', pos: token.pos ?? 0 };
    },
    word(_name, token) {
      if (current) current.args.push(token);
    },
    end() {
      flushCommand();
    },
  });

  if (found) return true;
  if (depth < MAX_NESTING) {
    for (const { body, offset } of shellSubstitutionsWithOffsets(command)) {
      let subCwd = cwdHistory[0].cwd;
      for (const entry of cwdHistory) {
        if (entry.offset < offset) subCwd = entry.cwd;
        else break;
      }
      if (shellWritesCliOwnedIn(body, subCwd, depth + 1)) return true;
    }
  }
  return false;
}

// True when a shell command writes, moves or deletes a file the ospec CLI owns
// (idd/<id>/state.yaml, idd/archive/**, .ospec/review-receipts/**, .ospec/turns)
// or deletes/moves an ancestor directory (idd, idd/<id>, .ospec).
function shellWritesCliOwned(command, workspace = process.cwd()) {
  if (!command || typeof command !== 'string') return false;
  return shellWritesCliOwnedIn(command, workspace, 0);
}

module.exports = {
  classifyNamedFile,
  directoryExistsIn,
  expandHome,
  namesSshKey,
  extractShellCodeFiles,
  extractShellNamedFiles,
  extractShellReadPaths,
  fileExistsIn,
  namesDeniedFile,
  resolveShellPath,
  shellReadFiles,
  shellSubstitutions,
  shellTokens,
  shellWritesCliOwned,
  stripUnmatchedClosing,
  walkCommands,
};
