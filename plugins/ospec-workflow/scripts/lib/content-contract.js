"use strict";

// The rules of version 1 of the content contract that `ospec content` emits
// (openspec/specs/idd/spec.md, REQ-idd-033): the closed blocks of
// schemas/content/v1.schema.json, a copy of the contract its consumer,
// retama-docs, publishes. The checks follow that schema the way its own
// validator does: lengths count code points, and every problem names the JSON
// Pointer of the value, never the value itself.

const CONTRACT = 1;
const LANGUAGE = "es";
const MAX = Object.freeze({
  sectionId: 100,
  title: 200,
  caption: 300,
  alt: 1000,
  link: 2000,
  columns: 8,
  depth: 3,
  // 2 MiB in base64: 2 796 204 characters are 2 MiB or less only when they end in =.
  base64: 2_796_204,
  figureBytes: 2 * 1024 * 1024,
  fileBytes: 32 * 1024 * 1024,
});
const BLOCK_TYPES = Object.freeze(["paragraph", "list", "table", "code", "figure", "subsection"]);
const MARKS = Object.freeze(["strong", "emphasis", "code"]);
const SECTION_ID = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
const RUN_TEXT = /^[^\p{Cc}\p{Cs}]+$/u;
const LINK = /^https:\/\/[^\s/?#\p{Cc}\p{Cs}]+(?:[/?#][^\s\p{Cc}\p{Cs}]*)?$/u;
const CODE_LANGUAGE = /^[a-z0-9][a-z0-9+#.-]{0,29}$/;
const CODE_TEXT = /^[^\u0000-\u0008\u000B-\u001F\u007F-\u009F\p{Cs}]+$/u;
const NO_CONTROL = /^[^\p{Cc}\p{Cs}]*$/u;
const NOT_BLANK = /\S/u;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
// The signatures in base64: PNG takes 8 bytes, and its last character fixes
// only the first 4 bits of the eighth.
const SIGNATURE = Object.freeze({ png: /^iVBORw0KGg[o-r]/, jpeg: /^\/9j\// });

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function codePoints(text) {
  let count = 0;
  for (const _ of text) count += 1;
  return count;
}

function pointer(base, key) {
  return `${base}/${String(key).replace(/~/g, "~0").replace(/\//g, "~1")}`;
}

function isLabel(value, max) {
  return typeof value === "string" && codePoints(value) <= max && NO_CONTROL.test(value) && NOT_BLANK.test(value);
}

function labelRule(max) {
  return `must be a text of 1 to ${max} characters, without control characters and not only spaces`;
}

// The required fields that are missing and the keys that are not fields; an
// unknown key is named by its position, so no message copies it.
function checkFields(value, path, required, optional, add) {
  for (const field of required) {
    if (!Object.hasOwn(value, field)) add(pointer(path, field), "is required");
  }
  const allowed = [...required, ...optional];
  Object.keys(value).forEach((key, index) => {
    if (!allowed.includes(key)) add(path, `key ${index + 1} is not a field (${allowed.join(", ")})`);
  });
}

function label(value, max, path, add) {
  if (!isLabel(value, max)) add(path, labelRule(max));
}

function inline(value, path, add, allowEmpty = false) {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
    add(path, allowEmpty ? "must be a list of text runs" : "must hold at least one text run");
    return;
  }
  value.forEach((item, index) => run(item, pointer(path, index), add));
}

function run(value, path, add) {
  if (!isObject(value)) {
    add(path, "must be a text run, an object with text");
    return;
  }
  checkFields(value, path, ["text"], ["marks", "link"], add);
  if (Object.hasOwn(value, "text") && !(typeof value.text === "string" && RUN_TEXT.test(value.text))) {
    add(pointer(path, "text"), "must be a text of at least 1 character, without control characters");
  }
  if (Object.hasOwn(value, "marks")) marks(value.marks, pointer(path, "marks"), add);
  if (Object.hasOwn(value, "link")) {
    const link = value.link;
    if (!(typeof link === "string" && codePoints(link) <= MAX.link && LINK.test(link))) {
      add(pointer(path, "link"), `must be an https:// address of at most ${MAX.link} characters`);
    }
  }
}

function marks(value, path, add) {
  if (!Array.isArray(value) || value.length === 0) {
    add(path, `must be a list of at least one mark (${MARKS.join(", ")})`);
    return;
  }
  value.forEach((mark, index) => {
    if (typeof mark !== "string" || !MARKS.includes(mark)) add(pointer(path, index), `must be one of these marks: ${MARKS.join(", ")}`);
  });
  if (new Set(value).size !== value.length) add(path, "cannot repeat a mark");
}

function blocks(value, path, depth, add) {
  if (!Array.isArray(value) || value.length === 0) {
    add(path, "must be a list of at least one block");
    return;
  }
  value.forEach((item, index) => block(item, pointer(path, index), depth, add));
}

function block(value, path, depth, add) {
  if (!isObject(value)) {
    add(path, "must be a block, an object with its type");
    return;
  }
  if (!Object.hasOwn(value, "type")) {
    add(pointer(path, "type"), "is required");
    return;
  }
  switch (value.type) {
    case "paragraph":
      checkFields(value, path, ["type", "content"], [], add);
      if (Object.hasOwn(value, "content")) inline(value.content, pointer(path, "content"), add);
      return;
    case "list":
      checkFields(value, path, ["type", "ordered", "items"], [], add);
      listBody(value, path, 1, add);
      return;
    case "table":
      table(value, path, add);
      return;
    case "code":
      code(value, path, add);
      return;
    case "figure":
      figure(value, path, add);
      return;
    case "subsection":
      if (depth >= MAX.depth) {
        add(pointer(path, "type"), `no more than ${MAX.depth} levels of subsections fit`);
        return;
      }
      checkFields(value, path, ["type", "title", "blocks"], [], add);
      if (Object.hasOwn(value, "title")) label(value.title, MAX.title, pointer(path, "title"), add);
      if (Object.hasOwn(value, "blocks")) blocks(value.blocks, pointer(path, "blocks"), depth + 1, add);
      return;
    default:
      add(pointer(path, "type"), `is not a block of version 1 (${BLOCK_TYPES.join(", ")})`);
  }
}

// The ordered and items of a list, the one of a block or the one an item holds
// at `level`.
function listBody(value, path, level, add) {
  if (Object.hasOwn(value, "ordered") && typeof value.ordered !== "boolean") add(pointer(path, "ordered"), "must be true or false");
  if (!Object.hasOwn(value, "items")) return;
  const items = value.items;
  const itemsPath = pointer(path, "items");
  if (!Array.isArray(items) || items.length === 0) {
    add(itemsPath, "must be a list of at least one item");
    return;
  }
  items.forEach((item, index) => {
    const itemPath = pointer(itemsPath, index);
    if (!isObject(item)) {
      add(itemPath, "must be an item, an object with content");
      return;
    }
    checkFields(item, itemPath, ["content"], ["list"], add);
    if (Object.hasOwn(item, "content")) inline(item.content, pointer(itemPath, "content"), add);
    if (!Object.hasOwn(item, "list")) return;
    const nestedPath = pointer(itemPath, "list");
    if (level >= MAX.depth) {
      add(nestedPath, `no more than ${MAX.depth} levels of lists fit`);
      return;
    }
    if (!isObject(item.list)) {
      add(nestedPath, "must be a list, an object with ordered and items");
      return;
    }
    checkFields(item.list, nestedPath, ["ordered", "items"], [], add);
    listBody(item.list, nestedPath, level + 1, add);
  });
}

function table(value, path, add) {
  checkFields(value, path, ["type", "header", "rows"], ["caption"], add);
  if (Object.hasOwn(value, "caption")) label(value.caption, MAX.caption, pointer(path, "caption"), add);
  let columns = null;
  if (Object.hasOwn(value, "header")) {
    const header = value.header;
    const headerPath = pointer(path, "header");
    if (!Array.isArray(header) || header.length === 0 || header.length > MAX.columns) {
      add(headerPath, `must be a row of 1 to ${MAX.columns} cells`);
    } else {
      columns = header.length;
      header.forEach((cell, index) => inline(cell, pointer(headerPath, index), add));
    }
  }
  if (!Object.hasOwn(value, "rows")) return;
  const rows = value.rows;
  const rowsPath = pointer(path, "rows");
  if (!Array.isArray(rows) || rows.length === 0) {
    add(rowsPath, "must be a list of at least one row");
    return;
  }
  rows.forEach((row, index) => {
    const rowPath = pointer(rowsPath, index);
    if (!Array.isArray(row)) {
      add(rowPath, "must be a row, a list of cells");
      return;
    }
    if (columns !== null && row.length !== columns) add(rowPath, `must have ${columns} cells, like the header`);
    row.forEach((cell, cellIndex) => inline(cell, pointer(rowPath, cellIndex), add, true));
  });
}

function code(value, path, add) {
  checkFields(value, path, ["type", "text"], ["language"], add);
  if (Object.hasOwn(value, "language") && !(typeof value.language === "string" && CODE_LANGUAGE.test(value.language))) {
    add(pointer(path, "language"), "must be a name of 1 to 30 characters: lowercase letters without accents, digits and + # . -");
  }
  if (Object.hasOwn(value, "text") && !(typeof value.text === "string" && CODE_TEXT.test(value.text))) {
    add(pointer(path, "text"), "must be a text of at least 1 character, without control characters other than \\n and the tab");
  }
}

function figure(value, path, add) {
  checkFields(value, path, ["type", "format", "data", "alt"], ["caption"], add);
  const format = value.format === "png" || value.format === "jpeg" ? value.format : null;
  if (Object.hasOwn(value, "format") && format === null) add(pointer(path, "format"), "must be png or jpeg");
  if (Object.hasOwn(value, "data")) figureData(value.data, format, pointer(path, "data"), add);
  if (Object.hasOwn(value, "alt")) label(value.alt, MAX.alt, pointer(path, "alt"), add);
  if (Object.hasOwn(value, "caption")) label(value.caption, MAX.caption, pointer(path, "caption"), add);
}

function figureData(data, format, path, add) {
  if (typeof data !== "string") {
    add(path, "must be the image in base64");
    return;
  }
  if (data.length > MAX.base64) {
    add(path, "the image weighs more than 2 MiB");
    return;
  }
  if (data.length % 4 !== 0 || !BASE64.test(data)) {
    add(path, "must be the image in standard base64, padded and without line breaks");
    return;
  }
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  if ((data.length / 4) * 3 - padding > MAX.figureBytes) add(path, "the image weighs more than 2 MiB");
  if (format !== null && !SIGNATURE[format].test(data)) add(path, `does not start like a ${format === "png" ? "PNG" : "JPEG"} image`);
}

// Every problem of a content document against version 1 of the contract, as
// { pointer, message }, in document order; none for a valid one.
function contentProblems(content) {
  const problems = [];
  const add = (path, message) => problems.push({ pointer: path, message });
  if (!isObject(content)) {
    add("", "must be a JSON object");
    return problems;
  }
  // A contract that is not version 1 is the only problem: nothing else is read.
  if (content.contract !== CONTRACT) {
    add("/contract", Object.hasOwn(content, "contract") ? `must be ${CONTRACT}` : `is required: the version of the contract (${CONTRACT})`);
    return problems;
  }
  checkFields(content, "", ["contract", "language", "sections"], [], add);
  if (Object.hasOwn(content, "language") && content.language !== LANGUAGE) add("/language", `must be ${LANGUAGE}`);
  if (!Object.hasOwn(content, "sections")) return problems;
  const sections = content.sections;
  if (!isObject(sections)) {
    add("/sections", "must be an object with the sections by their id");
    return problems;
  }
  const ids = Object.keys(sections);
  if (ids.length === 0) add("/sections", "must hold at least one section");
  ids.forEach((id, index) => {
    if (id.length > MAX.sectionId || !SECTION_ID.test(id)) {
      add("/sections", `key ${index + 1} is not a section id: 1 to ${MAX.sectionId} characters, a letter first, then lowercase letters without accents and digits, in groups joined by a dot or a hyphen`);
      return;
    }
    const path = pointer("/sections", id);
    const section = sections[id];
    if (!isObject(section)) {
      add(path, "must be a section, an object with title and blocks");
      return;
    }
    checkFields(section, path, ["title", "blocks"], [], add);
    if (Object.hasOwn(section, "title")) label(section.title, MAX.title, pointer(path, "title"), add);
    if (Object.hasOwn(section, "blocks")) blocks(section.blocks, pointer(path, "blocks"), 0, add);
  });
  return problems;
}

module.exports = { BLOCK_TYPES, CODE_LANGUAGE, CONTRACT, LANGUAGE, MARKS, MAX, SECTION_ID, contentProblems, pointer };
