"use strict";

// The Markdown of one exported section as the blocks of the content contract
// (REQ-idd-033): paragraphs, lists, GFM tables, code, figures, and its inner
// headings as nested subsections. A thematic break and an HTML comment are
// left out. What the contract cannot hold (a blockquote, HTML, a setext
// heading, a footnote or a reference definition, a task list, a list item with
// more than one paragraph or with code) is a problem at its line. The limits
// of the contract (levels, columns, lengths) are left to its validator, which
// names the line through `where`.

const { CODE_LANGUAGE } = require("./content-contract.js");
const { inlineRuns, inlineText, linkTail } = require("./content-inline.js");

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const THEMATIC = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const BLOCKQUOTE = /^ {0,3}>/;
const COMMENT_START = /^ {0,3}<!--/;
const HTML_START = /^ {0,3}<(?:[A-Za-z][A-Za-z0-9-]*(?=[\s/>]|$)|\/[A-Za-z][A-Za-z0-9-]*\s*>|\?|![A-Za-z]|!\[CDATA\[)/;
const DEFINITION = /^ {0,3}\[[^\]]+\]:/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
const LIST_ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:([ \t]+)(.*))?$/;
const TASK = /^\[[ xX]\](?:[ \t]|$)/;
const DELIMITER_ROW = /^\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?$/;
const IMAGE = /^!\[((?:[^\]\\]|\\.)*)\]/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;

function isBlank(line) {
  return line.trim() === "";
}

// The column a line's content starts at, with tabs to the next multiple of 4.
function indentOf(line) {
  let column = 0;
  for (const char of line) {
    if (char === " ") column += 1;
    else if (char === "\t") column += 4 - (column % 4);
    else break;
  }
  return column;
}

// The line without its first `columns` columns of indentation.
function dedent(line, columns) {
  let column = 0;
  let index = 0;
  while (index < line.length && column < columns) {
    if (line[index] === " ") column += 1;
    else if (line[index] === "\t") column += 4 - (column % 4);
    else break;
    index += 1;
  }
  return " ".repeat(Math.max(0, column - columns)) + line.slice(index);
}

// The cells of a table row, split on the pipes no backslash escapes.
function cells(line) {
  const parts = line.trim().split(/(?<!\\)\|/);
  if (parts.length > 1 && parts[0].trim() === "") parts.shift();
  if (parts.length > 1 && parts[parts.length - 1].trim() === "") parts.pop();
  return parts.map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function isTableStart(lines, index) {
  const next = lines[index + 1];
  if (next === undefined || !lines[index].includes("|") || !DELIMITER_ROW.test(next.trim())) return false;
  return cells(lines[index]).length === cells(next).length;
}

function listItem(line) {
  if (THEMATIC.test(line)) return null;
  const match = LIST_ITEM.exec(line);
  if (!match) return null;
  const [, indent, marker, space, rest] = match;
  const ordered = /\d/.test(marker);
  return { indent: indentOf(indent), marker, ordered, kind: ordered ? marker.slice(-1) : marker, space: space ?? "", text: rest ?? "" };
}

// Whether a line opens another block, so it ends a paragraph or a table.
function opensBlock(line) {
  if (HEADING.test(line) || FENCE.test(line) || THEMATIC.test(line) || BLOCKQUOTE.test(line)) return true;
  if (COMMENT_START.test(line) || HTML_START.test(line)) return true;
  const item = indentOf(line) <= 3 ? listItem(line) : null;
  return item !== null && item.text.trim() !== "" && (!item.ordered || /^0*1[.)]$/.test(item.marker));
}

// The blocks of `lines`, the body of a section whose heading has `baseLevel`
// `#`, with `firstLine` the line number of its first line. `image(dest, line)`
// gives the { format, data } of a figure or throws its problem; each block,
// item and run takes its line in `where`.
function markdownBlocks(lines, { firstLine = 1, baseLevel = 0, image = null, where = new WeakMap() } = {}) {
  const problems = [];
  const lineAt = (index) => firstLine + index;
  const fail = (index, message) => problems.push({ line: lineAt(index), message });
  const runs = (text, index) => inlineRuns(text, { line: lineAt(index), problems, where });
  const blocks = [];
  const stack = [{ level: baseLevel, blocks }];
  const emit = (block, index) => {
    where.set(block, lineAt(index));
    stack[stack.length - 1].blocks.push(block);
  };
  // A run of lines up to the next blank one, for a block that is a problem.
  const skipBlock = (index) => {
    let at = index + 1;
    while (at < lines.length && !isBlank(lines[at])) at += 1;
    return at;
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line) || THEMATIC.test(line)) {
      index += 1;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const level = heading[1].length;
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
      const subsection = { type: "subsection", title: inlineText(heading[2] ?? "", { line: lineAt(index), problems }), blocks: [] };
      emit(subsection, index);
      stack.push({ level, blocks: subsection.blocks });
      index += 1;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence && !(fence[2][0] === "`" && fence[3].includes("`"))) {
      index = fencedCode(fence, index);
      continue;
    }
    if (indentOf(line) >= 4) {
      index = indentedCode(index);
      continue;
    }
    if (BLOCKQUOTE.test(line)) {
      fail(index, "a blockquote does not fit in the content: write it as a paragraph");
      index = skipBlock(index);
      continue;
    }
    if (COMMENT_START.test(line)) {
      let at = index;
      while (at < lines.length && !lines[at].includes("-->", at === index ? line.indexOf("<!--") + 4 : 0)) at += 1;
      index = at + 1;
      continue;
    }
    if (HTML_START.test(line)) {
      fail(index, "HTML does not fit in the content: write it in Markdown");
      index = skipBlock(index);
      continue;
    }
    if (DEFINITION.test(line)) {
      fail(index, line.trim().startsWith("[^") ? "footnotes do not fit in the content: write the note in the text" : "reference links do not fit in the content: write [text](url)");
      index += 1;
      continue;
    }
    const item = listItem(line);
    if (item && item.indent <= 3) {
      const parsed = list(index, 0);
      emit(parsed.block, index);
      index = parsed.next;
      continue;
    }
    if (isTableStart(lines, index)) {
      index = table(index);
      continue;
    }
    index = paragraph(index);
  }
  return { blocks, problems };

  function fencedCode(fence, start) {
    const [, indent, marker, info] = fence;
    const close = new RegExp(`^ {0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}[ \\t]*$`);
    const body = [];
    let at = start + 1;
    while (at < lines.length && !close.test(lines[at])) {
      body.push(dedent(lines[at], indent.length));
      at += 1;
    }
    const block = { type: "code", text: body.join("\n") };
    const language = info.trim().split(/\s+/)[0].toLowerCase();
    if (CODE_LANGUAGE.test(language)) block.language = language;
    emit(block, start);
    return at + 1;
  }

  function indentedCode(start) {
    const body = [];
    let at = start;
    while (at < lines.length && (isBlank(lines[at]) || indentOf(lines[at]) >= 4)) {
      body.push(isBlank(lines[at]) ? "" : dedent(lines[at], 4));
      at += 1;
    }
    while (body[body.length - 1] === "") body.pop();
    emit({ type: "code", text: body.join("\n") }, start);
    return at;
  }

  function table(start) {
    const header = cells(lines[start]);
    const row = (text, at) => {
      const value = text.map((cell) => runs(cell, at));
      where.set(value, lineAt(at));
      return value;
    };
    const rows = [];
    let at = start + 2;
    while (at < lines.length && !isBlank(lines[at]) && !opensBlock(lines[at])) {
      const found = cells(lines[at]).slice(0, header.length);
      while (found.length < header.length) found.push("");
      rows.push(row(found, at));
      at += 1;
    }
    emit({ type: "table", header: row(header, start), rows }, start);
    return at;
  }

  function paragraph(start) {
    const text = [lines[start]];
    let at = start + 1;
    while (at < lines.length && !isBlank(lines[at])) {
      if (SETEXT.test(lines[at])) {
        fail(at, "a heading underlined with = or - does not fit in the content: write it with #");
        return at + 1;
      }
      if (opensBlock(lines[at]) || isTableStart(lines, at)) break;
      text.push(lines[at]);
      at += 1;
    }
    const joined = text.map((part, offset) => (offset < text.length - 1 ? part.trim().replace(/\\$/, "") : part.trim())).join("\n");
    const figure = figureOf(joined, start);
    if (figure !== undefined) {
      if (figure !== null) emit(figure, start);
      return at;
    }
    emit({ type: "paragraph", content: runs(joined, start) }, start);
    return at;
  }

  // The figure of a paragraph that is one image alone, null when it is one
  // with a problem, and undefined when the paragraph is not one image.
  function figureOf(text, start) {
    const head = IMAGE.exec(text);
    const tail = head ? linkTail(text, head[0].length) : null;
    if (!tail || tail.end !== text.length) return undefined;
    if (SCHEME.test(tail.dest) || tail.dest.startsWith("//")) {
      fail(start, "a remote image does not fit in the content: save it in the project as PNG or JPEG");
      return null;
    }
    if (image === null) {
      fail(start, "an image does not fit here");
      return null;
    }
    let found;
    try {
      found = image(tail.dest, lineAt(start));
    } catch (error) {
      fail(start, error.message);
      return null;
    }
    const block = { type: "figure", format: found.format, data: found.data, alt: inlineText(head[1], { line: lineAt(start), problems }) };
    if (tail.title !== null) block.caption = tail.title;
    return block;
  }

  // The list that starts at `start`, whose items sit at a column of at least
  // `floor`, and the index after it. A deeper item opens the nested list of
  // the item above it.
  function list(start, floor) {
    const first = listItem(lines[start]);
    const block = { type: "list", ordered: first.ordered, items: [] };
    let at = start;
    while (at < lines.length) {
      const marker = listItem(lines[at]);
      if (!marker || marker.indent < floor || marker.ordered !== first.ordered || marker.kind !== first.kind) break;
      if (at !== start && marker.indent >= floor + 4) break;
      at = listEntry(marker, at, block.items);
    }
    return { block, next: at };
  }

  // One item of a list and the index after it: its text, with lazy
  // continuation lines, and at most one nested list.
  function listEntry(marker, start, items) {
    const width = indentOf(marker.space) + marker.marker.length;
    const content = marker.text === "" || indentOf(marker.space) > 4 ? marker.indent + marker.marker.length + 1 : marker.indent + width;
    if (TASK.test(marker.text)) fail(start, "a task list does not fit in the content: write the items without [ ] or [x]");
    const text = [marker.text];
    const item = { content: [] };
    where.set(item, lineAt(start));
    let nested = null;
    let blank = false;
    let at = start + 1;
    while (at < lines.length) {
      const line = lines[at];
      if (isBlank(line)) {
        blank = true;
        at += 1;
        continue;
      }
      const indent = indentOf(line);
      const inner = listItem(line);
      if (inner && indent >= content) {
        if (nested !== null) fail(at, "a list item holds one nested list: use the same marker for all its items");
        const parsed = list(at, content);
        if (nested === null) nested = parsed.block;
        where.set(parsed.block, lineAt(at));
        at = parsed.next;
        blank = false;
        continue;
      }
      if (inner || indent < content) {
        if (blank || opensBlock(line) || inner || nested !== null) break;
        text.push(line);
        at += 1;
        continue;
      }
      if (blank || nested !== null) {
        fail(at, "a list item holds one paragraph: join its text or make it another item");
        at = skipBlock(at);
        continue;
      }
      const own = dedent(line, content);
      if (FENCE.test(own) || indentOf(own) >= 4) {
        fail(at, "code does not fit in a list item: put it after the list");
        at = skipBlock(at);
        continue;
      }
      if (opensBlock(own) || DEFINITION.test(own)) {
        fail(at, "only text and a nested list fit in a list item");
        at = skipBlock(at);
        continue;
      }
      text.push(line);
      at += 1;
    }
    item.content = runs(text.map((part) => part.trim().replace(/\\$/, "")).join("\n"), start);
    if (nested !== null) item.list = { ordered: nested.ordered, items: nested.items };
    if (nested !== null) where.set(item.list, where.get(nested));
    items.push(item);
    return at;
  }
}

module.exports = { markdownBlocks };
