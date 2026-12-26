"use strict";

// The inline Markdown of a paragraph, a list item, a table cell or a title, as
// the text runs of the content contract (REQ-idd-033): strong, emphasis and
// code marks, and https links. Emphasis follows the delimiter rules of
// CommonMark. A link to anything other than https keeps its text without the
// link, an HTML comment is left out, and whatever the contract cannot hold
// (inline HTML, an image inside a text, strikethrough, a footnote) is a
// problem at its line, never dropped in silence.

const PUNCTUATION = /[\p{P}\p{S}]/u;
const WHITESPACE = /\s/u;
const ESCAPABLE = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
const AUTOLINK = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^<>\u0000- ]*)>/;
const EMAIL_AUTOLINK = /^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/;
const COMMENT = /^<!--[\s\S]*?-->/;
const HTML_TAG = /^<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>/;
const ENTITY = /^&(?:#(\d{1,7})|#[xX]([0-9A-Fa-f]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/;
const NAMED_ENTITIES = Object.freeze({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " });
const MARK_ORDER = Object.freeze(["strong", "emphasis", "code"]);
const HTTPS = /^https:\/\//;

function isSpace(char) {
  return char === undefined || WHITESPACE.test(char);
}

function isPunctuation(char) {
  return char !== undefined && PUNCTUATION.test(char);
}

// The destination and title of an inline link that starts at `at`, the `(`
// right after its `]`, and the index after its `)`; null if it is not one.
function linkTail(text, at) {
  if (text[at] !== "(") return null;
  let index = at + 1;
  const skip = () => {
    while (index < text.length && /[ \t\n]/.test(text[index])) index += 1;
  };
  skip();
  let dest = "";
  if (text[index] === "<") {
    const end = text.indexOf(">", index);
    if (end === -1 || /[<\n]/.test(text.slice(index + 1, end))) return null;
    dest = text.slice(index + 1, end);
    index = end + 1;
  } else {
    let depth = 0;
    const start = index;
    while (index < text.length) {
      const char = text[index];
      if (char === "\\" && ESCAPABLE.test(text[index + 1] ?? "")) {
        index += 2;
        continue;
      }
      if (/[\s\u0000-\u001f]/.test(char)) break;
      if (char === "(") depth += 1;
      if (char === ")") {
        if (depth === 0) break;
        depth -= 1;
      }
      index += 1;
    }
    dest = text.slice(start, index);
  }
  skip();
  let title = null;
  const open = text[index];
  if (open === '"' || open === "'" || open === "(") {
    const close = open === "(" ? ")" : open;
    let end = index + 1;
    while (end < text.length && text[end] !== close) end += text[end] === "\\" ? 2 : 1;
    if (end >= text.length) return null;
    title = text.slice(index + 1, end);
    index = end + 1;
    skip();
  }
  if (text[index] !== ")") return null;
  return { dest: unescape(dest), title: title === null ? null : unescape(title), end: index + 1 };
}

function unescape(text) {
  return text.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, "$1");
}

function entity(match) {
  if (match[1] !== undefined || match[2] !== undefined) {
    const code = match[1] !== undefined ? Number(match[1]) : parseInt(match[2], 16);
    const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
    return valid ? String.fromCodePoint(code) : "�";
  }
  return Object.hasOwn(NAMED_ENTITIES, match[3]) ? NAMED_ENTITIES[match[3]] : null;
}

// The nodes of `text`: text, code and link nodes, `*`, `_` and `~` delimiter
// runs, and the brackets of links, which close as soon as their `]` comes.
function tokenize(text, problem) {
  const nodes = [];
  let plain = "";
  let plainAt = 0;
  const flush = () => {
    if (plain !== "") nodes.push({ kind: "text", text: plain, at: plainAt });
    plain = "";
  };
  const add = (char, at) => {
    if (plain === "") plainAt = at;
    plain += char;
  };
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    const rest = text.slice(index);
    if (char === "\\" && ESCAPABLE.test(text[index + 1] ?? "")) {
      add(text[index + 1], index);
      index += 2;
      continue;
    }
    if (char === "`") {
      const run = /^`+/.exec(rest)[0];
      const close = new RegExp(`(?<!\`)${run}(?!\`)`, "g");
      close.lastIndex = index + run.length;
      const found = close.exec(text);
      if (!found) {
        add(run, index);
        index += run.length;
        continue;
      }
      let code = text.slice(index + run.length, found.index).replace(/\n/g, " ");
      if (code.length > 2 && code.startsWith(" ") && code.endsWith(" ") && code.trim() !== "") code = code.slice(1, -1);
      flush();
      nodes.push({ kind: "code", text: code, at: index });
      index = found.index + run.length;
      continue;
    }
    if (char === "<") {
      const comment = COMMENT.exec(rest);
      const auto = AUTOLINK.exec(rest) || EMAIL_AUTOLINK.exec(rest);
      if (comment) {
        index += comment[0].length;
        continue;
      }
      if (auto) {
        flush();
        nodes.push({ kind: "link", href: auto[1], children: [{ kind: "text", text: auto[1], at: index }], at: index });
        index += auto[0].length;
        continue;
      }
      if (HTML_TAG.test(rest)) problem(index, "inline HTML does not fit in the content: write the text in Markdown");
      add(char, index);
      index += 1;
      continue;
    }
    if (char === "&") {
      const match = ENTITY.exec(rest);
      const decoded = match ? entity(match) : null;
      if (decoded !== null) {
        add(decoded, index);
        index += match[0].length;
        continue;
      }
    }
    if (char === "*" || char === "_" || char === "~") {
      const run = new RegExp(`^\\${char}+`).exec(rest)[0];
      const before = text[index - 1];
      const after = text[index + run.length];
      const left = !isSpace(after) && (!isPunctuation(after) || isSpace(before) || isPunctuation(before));
      const right = !isSpace(before) && (!isPunctuation(before) || isSpace(after) || isPunctuation(after));
      const canOpen = char === "_" ? left && (!right || isPunctuation(before)) : left;
      const canClose = char === "_" ? right && (!left || isPunctuation(after)) : right;
      flush();
      nodes.push({ kind: "delim", char, count: run.length, length: run.length, canOpen, canClose, at: index });
      index += run.length;
      continue;
    }
    if (char === "[" || (char === "!" && text[index + 1] === "[")) {
      const image = char === "!";
      if (!image && text[index + 1] === "^") problem(index, "footnotes do not fit in the content: write the note in the text");
      flush();
      nodes.push({ kind: "bracket", image, active: true, at: index });
      index += image ? 2 : 1;
      continue;
    }
    if (char === "]") {
      const opener = nodes.findLastIndex((node) => node.kind === "bracket");
      const tail = opener === -1 ? null : linkTail(text, index + 1);
      if (opener === -1 || !nodes[opener].active || tail === null) {
        if (opener !== -1) nodes[opener] = { kind: "text", text: nodes[opener].image ? "![" : "[", at: nodes[opener].at };
        add(char, index);
        index += 1;
        continue;
      }
      flush();
      const { image, at } = nodes[opener];
      const children = nodes.splice(opener + 1);
      nodes.pop();
      emphasis(children, problem);
      if (image) {
        problem(at, "an image goes alone in its paragraph, as a figure");
        nodes.push(...children);
      } else {
        nodes.push({ kind: "link", href: tail.dest, children, at });
        // No link inside a link: the brackets before it no longer open one.
        for (const node of nodes) if (node.kind === "bracket" && !node.image) node.active = false;
      }
      index = tail.end;
      continue;
    }
    add(char === "\t" ? " " : char, index);
    index += 1;
  }
  flush();
  for (let at = 0; at < nodes.length; at += 1) {
    if (nodes[at].kind === "bracket") nodes[at] = { kind: "text", text: nodes[at].image ? "![" : "[", at: nodes[at].at };
  }
  return nodes;
}

// CommonMark's process emphasis over `nodes`, in place: each closer takes the
// nearest opener of its character, strong for two and emphasis for one, and
// the delimiters left over turn into text. Matched tildes are strikethrough,
// which the content cannot hold.
function emphasis(nodes, problem) {
  let index = 0;
  while (index < nodes.length) {
    const closer = nodes[index];
    if (closer.kind !== "delim" || !closer.canClose) {
      index += 1;
      continue;
    }
    let found = -1;
    for (let at = index - 1; at >= 0; at -= 1) {
      const opener = nodes[at];
      if (opener.kind !== "delim" || opener.char !== closer.char || !opener.canOpen) continue;
      if (closer.char === "~") {
        if (opener.count === closer.count && closer.count <= 2) found = at;
      } else {
        const both = opener.canClose || closer.canOpen;
        const odd = both && (opener.length + closer.length) % 3 === 0 && !(opener.length % 3 === 0 && closer.length % 3 === 0);
        if (!odd) found = at;
      }
      if (found !== -1) break;
    }
    if (found === -1) {
      index += 1;
      continue;
    }
    const opener = nodes[found];
    const inner = nodes.splice(found + 1, index - found - 1);
    if (closer.char === "~") {
      problem(opener.at, "strikethrough does not fit in the content: delete the text or keep it without ~~");
      opener.count = 0;
      closer.count = 0;
      nodes.splice(found + 1, 0, ...inner.map(literal));
      index = found + 1 + inner.length;
    } else {
      const use = opener.count >= 2 && closer.count >= 2 ? 2 : 1;
      opener.count -= use;
      closer.count -= use;
      nodes.splice(found + 1, 0, { kind: use === 2 ? "strong" : "emphasis", children: inner.map(literal) });
      index = found + 2;
    }
    if (opener.count === 0) {
      nodes.splice(found, 1);
      index -= 1;
    }
    if (closer.count === 0) nodes.splice(index, 1);
  }
  for (let at = 0; at < nodes.length; at += 1) nodes[at] = literal(nodes[at]);
}

function literal(node) {
  return node.kind === "delim" ? { kind: "text", text: node.char.repeat(node.count), at: node.at } : node;
}

// The runs of a tree of nodes, each with the marks and the link around it.
function flatten(nodes, marks, link, out) {
  for (const node of nodes) {
    if (node.kind === "text" || node.kind === "code") {
      const runMarks = node.kind === "code" && !marks.includes("code") ? [...marks, "code"] : marks;
      out.push({ text: node.text, marks: runMarks, link, at: node.at });
    } else if (node.kind === "link") {
      flatten(node.children, marks, HTTPS.test(node.href) ? node.href : link, out);
    } else {
      flatten(node.children, marks.includes(node.kind) ? marks : [...marks, node.kind], link, out);
    }
  }
  return out;
}

function sameRun(left, right) {
  return left.link === right.link && left.marks.length === right.marks.length && left.marks.every((mark) => right.marks.includes(mark));
}

// The runs of one paragraph, list item, cell or title: `text` joins its lines
// with \n, `line` is the line of its first character, and each problem goes to
// `problems` with the line where it is. A line break turns into a space, the
// text loses the spaces at its ends and adjacent runs with the same marks and
// link merge. `where`, when given, takes the line of each run.
function inlineRuns(text, { line = 1, problems = [], where = null } = {}) {
  const breaks = [];
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) breaks.push(at);
  const lineOf = (at) => line + breaks.filter((offset) => offset < at).length;
  const problem = (at, message) => problems.push({ line: lineOf(at), message });
  const nodes = tokenize(text, problem);
  emphasis(nodes, problem);
  const flat = flatten(nodes, [], null, []).map((run) => ({ ...run, text: run.text.replace(/[\n\t]/g, " ") }));
  const first = flat[0];
  const last = flat[flat.length - 1];
  if (first && !first.marks.includes("code")) first.text = first.text.replace(/^\s+/u, "");
  if (last && !last.marks.includes("code")) last.text = last.text.replace(/\s+$/u, "");
  const merged = [];
  for (const run of flat) {
    if (run.text === "") continue;
    const last = merged[merged.length - 1];
    if (last && sameRun(last, run)) last.text += run.text;
    else merged.push(run);
  }
  return merged.map((run) => {
    const value = { text: run.text };
    const marks = MARK_ORDER.filter((mark) => run.marks.includes(mark));
    if (marks.length > 0) value.marks = marks;
    if (run.link !== null) value.link = run.link;
    if (where) where.set(value, lineOf(run.at));
    return value;
  });
}

// The plain text of a title: the text of its runs, without marks or links.
function inlineText(text, options) {
  return inlineRuns(text, options)
    .map((run) => run.text)
    .join("");
}

module.exports = { inlineRuns, inlineText, linkTail };
