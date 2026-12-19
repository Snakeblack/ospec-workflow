"use strict";

// The content of a project that `ospec content` exports on demand
// (openspec/specs/idd/spec.md, REQ-idd-033), in version 1 of the content
// contract: each section of docs/ marked with `<!-- ospec:section <id> -->`
// right before its heading, from that heading to the next one of its level or
// above, and each accepted or superseded ADR whole, as `adr.NNNN`. ospec does
// not know which document takes which section: its consumer chooses them by
// id. Nothing is emitted while any problem remains, and every problem names
// its file and line.

const fs = require("node:fs");
const path = require("node:path");

const { CONTRACT, LANGUAGE, MAX, SECTION_ID, contentProblems } = require("./content-contract.js");
const { inlineText } = require("./content-inline.js");
const { markdownBlocks } = require("./content-markdown.js");
const { CONFIG_FILE, parseIddConfig } = require("./idd-config.js");
const { DECISIONS_ROOT } = require("./idd-contract.js");
const { SnapshotError } = require("./progress-snapshot.js");
const { readAdrs } = require("./progress-snapshot-v4.js");

const DOCS_ROOT = "docs";
const MARK_START = /^ {0,3}<!--[ \t]*ospec:section\b/;
const MARK = /^ {0,3}<!--[ \t]*ospec:section[ \t]+(\S+)[ \t]*-->[ \t]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const ADR_FILE = /^\d{4}-.+\.md$/;
const MAX_PROBLEMS = 50;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);

function contentInvalid(problems) {
  const shown = problems.slice(0, MAX_PROBLEMS);
  const more = problems.length - shown.length;
  return new SnapshotError("content-invalid", [...shown, ...(more > 0 ? [`and ${more} more`] : [])].join("\n"));
}

// The language of the content: delivery.language of idd/config.yaml, which
// version 1 of the contract takes only as es.
function contentLanguage(root) {
  let text = null;
  try {
    text = fs.readFileSync(path.join(root, CONFIG_FILE), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const language = text === null ? null : parseIddConfig(text).delivery.language;
  if (language === null) {
    throw new SnapshotError("content-language", `${CONFIG_FILE} declares no delivery.language: the content contract v${CONTRACT} takes ${LANGUAGE}`);
  }
  if (language.split("-")[0] !== LANGUAGE) {
    throw new SnapshotError("content-language", `delivery.language is ${language}, and the content contract v${CONTRACT} takes only ${LANGUAGE}`);
  }
  return LANGUAGE;
}

// The Markdown files of docs/, by path, without following a symbolic link.
function markdownFiles(root) {
  const found = [];
  const walk = (relative) => {
    let entries;
    try {
      entries = fs.readdirSync(path.join(root, ...relative.split("/")), { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return;
      throw error;
    }
    for (const entry of entries) {
      const child = `${relative}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() && entry.name.endsWith(".md")) found.push(child);
    }
  };
  walk(DOCS_ROOT);
  return found.sort();
}

function lines(text) {
  return text.replace(/^﻿/, "").split(/\r\n|\r|\n/);
}

// The headings and marks of a file outside its code fences.
function outline(fileLines) {
  const headings = [];
  const marks = [];
  let fence = null;
  fileLines.forEach((line, index) => {
    const open = FENCE.exec(line)?.[1];
    if (open && (fence === null || (open[0] === fence[0] && open.length >= fence.length && line.trim() === open))) {
      fence = fence === null ? open : null;
      return;
    }
    if (fence !== null) return;
    const heading = HEADING.exec(line);
    if (heading) headings.push({ index, level: heading[1].length, text: heading[2] ?? "" });
    else if (MARK_START.test(line)) marks.push({ index, match: MARK.exec(line) });
  });
  return { headings, marks };
}

// The index after the section whose heading is `heading`: the next heading
// of its level or above, less the mark right before it, or the end.
function sectionEnd(heading, headings, marks, total) {
  const next = headings.find((other) => other.index > heading.index && other.level <= heading.level);
  if (!next) return total;
  return marks.some((mark) => mark.index === next.index - 1) ? next.index - 1 : next.index;
}

// The { format, data } of the image a figure names: a PNG or a JPEG of the
// project, by its signature, reached without a symbolic link.
function imageReader(root, file) {
  const realRoot = fs.realpathSync(root);
  return (dest) => {
    let decoded;
    try {
      decoded = decodeURIComponent(dest);
    } catch {
      throw new Error(`the image path ${dest} is not valid`);
    }
    const base = decoded.startsWith("/") ? root : path.dirname(path.join(root, file));
    const target = path.resolve(base, decoded.replace(/^\/+/, ""));
    const relative = path.relative(root, target);
    if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error(`the image ${dest} is outside the project`);
    const shown = relative.split(path.sep).join("/");
    let real;
    try {
      real = fs.realpathSync(target);
    } catch {
      throw new Error(`the image ${shown} does not exist`);
    }
    if (real !== path.join(realRoot, relative)) throw new Error(`the image ${shown} is reached through a symbolic link`);
    if (!fs.statSync(real).isFile()) throw new Error(`the image ${shown} is not a file`);
    // Without blocking on a FIFO swapped in after the check.
    const fd = fs.openSync(real, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    let data;
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile()) throw new Error(`the image ${shown} is not a file`);
      if (stat.size > MAX.figureBytes) throw new Error(`the image ${shown} weighs more than 2 MiB`);
      data = Buffer.alloc(stat.size);
      let read = 0;
      while (read < data.length) {
        const count = fs.readSync(fd, data, read, data.length - read, read);
        if (count === 0) break;
        read += count;
      }
      data = data.subarray(0, read);
    } finally {
      fs.closeSync(fd);
    }
    const format = data.subarray(0, PNG.length).equals(PNG) ? "png" : data.subarray(0, JPEG.length).equals(JPEG) ? "jpeg" : null;
    if (format === null) throw new Error(`the image ${shown} is not a PNG or a JPEG`);
    return { format, data: data.toString("base64") };
  };
}

// The line of the value a JSON Pointer names: that of the deepest value on
// its path that has one.
function locate(content, pointer, where, origins) {
  const parts = pointer.split("/").slice(1).map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
  if (parts[0] !== "sections" || parts.length < 2 || !origins.has(parts[1])) return null;
  let node = content.sections[parts[1]];
  let line = where.get(node);
  for (const part of parts.slice(2)) {
    node = node !== null && typeof node === "object" ? node[part] : undefined;
    if (node !== null && typeof node === "object" && where.has(node)) line = where.get(node);
  }
  return `${origins.get(parts[1])}:${line}`;
}

// The content of the project at `root`, and its text: the JSON emitted.
function buildContent({ root }) {
  const language = contentLanguage(root);
  const problems = [];
  const where = new WeakMap();
  const sections = {};
  const origins = new Map();
  const at = (file, index) => `${file}:${index + 1}`;
  const addSection = (id, file, fileLines, heading) => {
    const line = heading.index + 1;
    const local = [];
    const title = inlineText(heading.text, { line, problems: local });
    const end = heading.end;
    const { blocks, problems: found } = markdownBlocks(fileLines.slice(heading.index + 1, end), {
      firstLine: line + 1,
      baseLevel: heading.level,
      image: imageReader(root, file),
      where,
    });
    for (const problem of [...local, ...found]) problems.push(`${file}:${problem.line}: ${problem.message}`);
    sections[id] = { title, blocks };
    where.set(sections[id], line);
    origins.set(id, file);
  };

  const marked = new Map();
  const adrDir = `${DECISIONS_ROOT}/`;
  for (const file of markdownFiles(root)) {
    const fileLines = lines(fs.readFileSync(path.join(root, ...file.split("/")), "utf8"));
    const { headings, marks } = outline(fileLines);
    const isAdr = file.startsWith(adrDir) && !file.slice(adrDir.length).includes("/") && ADR_FILE.test(path.posix.basename(file));
    let open = null;
    for (const mark of marks) {
      const place = at(file, mark.index);
      if (isAdr) {
        problems.push(`${place}: an ADR is exported whole as adr.NNNN: remove its section mark`);
        continue;
      }
      const id = mark.match?.[1];
      if (!mark.match || id.length > MAX.sectionId || !SECTION_ID.test(id)) {
        problems.push(`${place}: a section mark is <!-- ospec:section <id> -->, with an id of lowercase letters without accents and digits, in groups joined by a dot or a hyphen, a letter first, and at most ${MAX.sectionId} characters`);
        continue;
      }
      if (id === "adr" || id.startsWith("adr.") || id.startsWith("adr-")) {
        problems.push(`${place}: the ids adr.* belong to the ADRs of ${DECISIONS_ROOT}/: give the section another id`);
        continue;
      }
      const heading = headings.find((candidate) => candidate.index === mark.index + 1);
      if (!heading) {
        problems.push(`${place}: the mark of ${id} goes on the line right before the heading of its section`);
        continue;
      }
      if (open !== null && mark.index > open.heading && mark.index < open.end) {
        problems.push(`${place}: the mark of ${id} is inside section ${open.id}, marked at ${open.place}: a marked section holds no other`);
        continue;
      }
      if (marked.has(id)) {
        problems.push(`${place}: section ${id} is already marked at ${marked.get(id)}`);
        continue;
      }
      marked.set(id, place);
      heading.end = sectionEnd(heading, headings, marks, fileLines.length);
      open = { id, place, heading: heading.index, end: heading.end };
      addSection(id, file, fileLines, heading);
    }
  }

  for (const adr of (readAdrs(root) ?? new Map()).values()) {
    if (adr.state !== "accepted" && adr.state !== "superseded") continue;
    const fileLines = lines(fs.readFileSync(path.join(root, ...adr.file.split("/")), "utf8"));
    const { headings, marks } = outline(fileLines);
    const heading = headings.find((candidate) => candidate.index === adr.line - 1);
    if (!heading) {
      problems.push(`${adr.file}:${adr.line}: the heading of ADR ${adr.id} is inside a code block`);
      continue;
    }
    heading.end = sectionEnd(heading, headings, marks, fileLines.length);
    addSection(`adr.${adr.id}`, adr.file, fileLines, heading);
  }

  if (problems.length === 0 && Object.keys(sections).length === 0) {
    problems.push(`${DOCS_ROOT}/: nothing to export: mark a section with <!-- ospec:section <id> --> right before its heading, or accept an ADR`);
  }
  if (problems.length > 0) throw contentInvalid(problems);

  const content = { contract: CONTRACT, language, sections };
  const invalid = contentProblems(content).map(({ pointer, message }) => `${locate(content, pointer, where, origins) ?? "content"}: ${message} (${pointer})`);
  if (invalid.length > 0) throw contentInvalid(invalid);
  const text = `${JSON.stringify(content, null, 2)}\n`;
  if (Buffer.byteLength(text) > MAX.fileBytes) throw contentInvalid([`content: the export weighs more than ${MAX.fileBytes / 1024 / 1024} MiB`]);
  return { content, text };
}

module.exports = { DOCS_ROOT, MAX_PROBLEMS, buildContent };
