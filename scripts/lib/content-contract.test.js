"use strict";

// The rules of version 1 of the content contract (openspec/specs/idd/spec.md,
// REQ-idd-033): the examples its consumer publishes, each invalid one with the
// single problem it names, and the limits its schema sets.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const { MAX, SECTION_ID, contentProblems } = require("./content-contract.js");

const ROOT = path.resolve(__dirname, "../..");
const SCHEMA = path.join(ROOT, "schemas", "content", "v1.schema.json");
const EXAMPLES = path.join(ROOT, "schemas", "content", "fixtures", "v1");

function examples(kind) {
  const dir = path.join(EXAMPLES, kind);
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => ({ name: name.slice(0, -5), value: JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")) }));
}

function pointers(value) {
  return contentProblems(value).map((problem) => problem.pointer);
}

function withSection(blocks, title = "Sección") {
  return { contract: 1, language: "es", sections: { "brief.problem": { title, blocks } } };
}

function paragraph(run) {
  return { type: "paragraph", content: [run] };
}

function pngFigure(data, alt = "Figura de muestra.") {
  return { type: "figure", format: "png", data, alt };
}

const accepts = (value) => contentProblems(value).length === 0;

test("[REQ-idd-033] the valid examples of the contract hold no problem", () => {
  const valid = examples("valid");
  assert.ok(valid.length >= 3);
  for (const { name, value } of valid) assert.deepStrictEqual(pointers(value), [], name);
});

test("[REQ-idd-033] each invalid example of the contract has exactly its one problem", () => {
  const section = "/sections/brief.problema";
  const deep = `${section}/blocks/1/blocks`;
  const adr = "/sections/adr.0002/blocks";
  const figure = "/sections/functional-scope.pantallas/blocks/0";
  const expected = {
    "blank-section-title": `${section}/title`,
    "block-without-type": `${section}/blocks/0/type`,
    "code-carriage-return": `${adr}/1/text`,
    "code-invalid-language": `${adr}/1/language`,
    "contract-as-text": "/contract",
    "empty-blocks": `${section}/blocks`,
    "empty-paragraph": `${section}/blocks/0/content`,
    "figure-blank-alt": `${figure}/alt`,
    "figure-line-breaks": `${figure}/data`,
    "figure-svg": `${figure}/format`,
    "figure-without-alt": `${figure}/alt`,
    "figure-without-padding": `${figure}/data`,
    "figure-wrong-signature": `${figure}/data`,
    "invalid-section-id": "/sections",
    "link-not-https": `${section}/blocks/0/content/0/link`,
    "link-without-host": `${section}/blocks/0/content/0/link`,
    "list-too-deep": `${deep}/0/items/0/list/items/0/list/items/0/list`,
    "list-without-ordered": `${deep}/0/ordered`,
    "missing-contract": "/contract",
    "no-sections": "/sections",
    "other-language": "/language",
    "run-control-character": `${section}/blocks/0/content/0/text`,
    "run-repeated-mark": `${section}/blocks/0/content/0/marks`,
    "run-unknown-mark": `${section}/blocks/0/content/0/marks/0`,
    "section-unknown-field": section,
    "subsection-too-deep": `${deep}/1/blocks/0/blocks/1/type`,
    "table-empty-header-cell": `${adr}/0/header/1`,
    "table-ragged-row": `${adr}/0/rows/1`,
    "table-too-many-columns": `${section}/blocks/0/header`,
    "table-without-rows": `${adr}/0/rows`,
    "unknown-block": `${section}/blocks/0/type`,
    "unsupported-contract": "/contract",
  };
  const invalid = examples("invalid");
  assert.deepStrictEqual(
    invalid.map(({ name }) => name),
    Object.keys(expected).sort(),
  );
  for (const { name, value } of invalid) assert.deepStrictEqual(pointers(value), [expected[name]], name);
});

test("[REQ-idd-033] a figure of 2 MiB fits and one of a byte more does not; the PNG signature is checked whole", () => {
  const length = MAX.base64;
  const head = "iVBORw0KGgo";
  assert.strictEqual(accepts(withSection([pngFigure(`${head}${"A".repeat(length - head.length - 1)}=`)])), true);
  assert.strictEqual(accepts(withSection([pngFigure(`${head}${"A".repeat(length - head.length - 2)}==`)])), true);
  assert.strictEqual(accepts(withSection([pngFigure(`${head}${"A".repeat(length - head.length)}`)])), false);
  assert.strictEqual(accepts(withSection([pngFigure(`${head}${"A".repeat(length + 4 - head.length - 1)}=`)])), false);
  const signature = (bytes) => Buffer.from([...bytes, 0, 0, 0, 13]).toString("base64");
  assert.strictEqual(accepts(withSection([pngFigure(signature([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))])), true);
  assert.strictEqual(accepts(withSection([pngFigure(signature([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b]))])), false);
  assert.strictEqual(accepts(withSection([pngFigure("")])), false);
});

test("[REQ-idd-033] lengths count code points, and no message copies a value", () => {
  assert.strictEqual(accepts(withSection([paragraph({ text: "x" })], "😀".repeat(200))), true);
  assert.strictEqual(accepts(withSection([paragraph({ text: "x" })], "😀".repeat(201))), false);
  assert.strictEqual(accepts(withSection([{ type: "figure", format: "jpeg", data: "/9j/", alt: "á".repeat(1000) }])), true);
  assert.strictEqual(accepts(withSection([{ type: "figure", format: "jpeg", data: "/9j/", alt: "á".repeat(1001) }])), false);
  const id = (count) => `a${".b".repeat((count - 1) / 2)}`;
  const section = { title: "Sección", blocks: [paragraph({ text: "x" })] };
  assert.strictEqual(accepts({ contract: 1, language: "es", sections: { [id(99)]: section } }), true);
  assert.strictEqual(accepts({ contract: 1, language: "es", sections: { [id(101)]: section } }), false);
  const value = "valor-que-no-sale";
  const messages = contentProblems({ contract: 1, language: "es", sections: { "brief.problem": { title: value, [value]: 1, blocks: [paragraph({ text: "\u0007", link: value })] } } })
    .map((problem) => problem.message)
    .join("\n");
  assert.ok(messages.length > 0);
  assert.ok(!messages.includes(value));
});

test("[REQ-idd-033] the published schema is the contract of its consumer with the $id of ospec", () => {
  const schema = JSON.parse(fs.readFileSync(SCHEMA, "utf8"));
  assert.strictEqual(schema.$id, "ospec://schemas/content/v1");
  assert.deepStrictEqual(schema.properties.contract, { description: "La versión del contrato.", const: 1 });
  assert.strictEqual(schema.properties.language.const, "es");
  const defs = schema.$defs;
  assert.strictEqual(defs.sectionId.pattern, SECTION_ID.source);
  assert.strictEqual(defs.sectionId.maxLength, MAX.sectionId);
  assert.strictEqual(defs.title.maxLength, MAX.title);
  assert.strictEqual(defs.caption.maxLength, MAX.caption);
  assert.strictEqual(defs.alt.maxLength, MAX.alt);
  assert.strictEqual(defs.run.properties.link.maxLength, MAX.link);
  assert.strictEqual(defs.base64.maxLength, MAX.base64);
  assert.strictEqual(defs.table.properties.header.maxItems, MAX.columns);
  assert.ok(!Object.hasOwn(defs, "subsection4") && Object.hasOwn(defs, "subsection3"));
  assert.ok(!Object.hasOwn(defs, "list4") && Object.hasOwn(defs, "list3"));
});
