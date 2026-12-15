"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const SKILL = path.join(ROOT, "skills", "design-system", "SKILL.md");

function read(file) {
  return fs.readFileSync(file, "utf8");
}

// The text from the heading that matches `heading` to the next heading of the
// same or a higher level.
function section(text, heading) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => heading.test(line));
  assert.notEqual(start, -1, `missing section ${heading}`);
  const level = /^#+/.exec(lines[start])[0].length;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => {
    const match = /^(#+)\s/.exec(line);
    return match && match[1].length <= level;
  });
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

test("design-system examples use only the modes the skill defines", () => {
  const text = read(SKILL);
  const modes = [...text.matchAll(/^### Mode (\d+): /gm)].map((match) => match[1]);
  assert.deepEqual(modes, ["1", "2", "3"]);

  const examples = section(text, /^## Examples$/);
  assert.doesNotMatch(examples, /^\s*\/[a-z]/m, "an example runs a slash command the skill does not define");
  assert.doesNotMatch(examples, /(^|\s)--?[a-z]/m, "an example passes an option the skill does not define");
  assert.doesNotMatch(examples, /slop-check/);

  const named = [...examples.matchAll(/^\*\*.*\(Mode (\d+)\):\*\*$/gm)].map((match) => match[1]);
  assert.deepEqual(named, modes, "every example names one defined mode, one per mode");
});

test("design-system AI slop list names the generic patterns of current models", () => {
  const list = section(read(SKILL), /^### Mode 3: AI Slop Detection$/);
  for (const kept of [
    "Gratuitous gradients on everything",
    "Purple-to-blue defaults",
    '"Glass morphism" cards with no purpose',
    "Rounded corners on things that shouldn't be rounded",
    "Excessive animations on scroll",
    "Generic hero with centered text over stock gradient",
    "Sans-serif font stack with no personality",
  ]) {
    assert.ok(list.includes(`- ${kept}`), `the list lost: ${kept}`);
  }
  for (const pattern of [
    /^- Default typography: .*Inter/m,
    /^- Default framework palette/m,
    /^- Gradient text on headings/m,
    /^- Emoji as icons/m,
    /^- Grids of identical cards/m,
    /^- Soft shadows on every surface .*accent border/m,
    /^- Decorative backgrounds: .*blobs/m,
    /^- Invented social proof: .*testimonials/m,
    /^- Filler copy: /m,
  ]) {
    assert.match(list, pattern);
  }
});
