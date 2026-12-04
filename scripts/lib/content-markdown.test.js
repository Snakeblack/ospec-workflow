"use strict";

// The Markdown of an exported section as the blocks and runs of the content
// contract (openspec/specs/idd/spec.md, REQ-idd-033): what each construct
// becomes, what is left out and what is a problem at its line.

const test = require("node:test");
const assert = require("node:assert");

const { inlineRuns } = require("./content-inline.js");
const { markdownBlocks } = require("./content-markdown.js");

function convert(text, options = {}) {
  return markdownBlocks(text.split("\n"), { firstLine: 10, baseLevel: 2, ...options });
}

function runs(text) {
  const problems = [];
  return { runs: inlineRuns(text, { problems }), problems };
}

test("[REQ-idd-033] runs keep strong, emphasis and code marks, and only https links", () => {
  assert.deepStrictEqual(runs("Los **pedidos** van *a mano* en `estado_pedido`, y snake_case_name sigue igual.").runs, [
    { text: "Los " },
    { text: "pedidos", marks: ["strong"] },
    { text: " van " },
    { text: "a mano", marks: ["emphasis"] },
    { text: " en " },
    { text: "estado_pedido", marks: ["code"] },
    { text: ", y snake_case_name sigue igual." },
  ]);
  assert.deepStrictEqual(runs("***las dos*** y **`código` fuerte**").runs, [
    { text: "las dos", marks: ["strong", "emphasis"] },
    { text: " y " },
    { text: "código", marks: ["strong", "code"] },
    { text: " fuerte", marks: ["strong"] },
  ]);
  assert.deepStrictEqual(runs('la [guía](https://example.com/g?a=1#x "Guía"), el [ADR](../decisions/0001-a.md), [esto](http://x.es), <https://a.es/b> y <mailto:a@b.es>').runs, [
    { text: "la " },
    { text: "guía", link: "https://example.com/g?a=1#x" },
    { text: ", el ADR, esto, " },
    { text: "https://a.es/b", link: "https://a.es/b" },
    { text: " y mailto:a@b.es" },
  ]);
  assert.deepStrictEqual(runs("uno\ndos\tcon &amp; y \\*literal\\* <!-- oculto -->fin").runs, [{ text: "uno dos con & y *literal* fin" }]);
});

test("[REQ-idd-033] inline HTML, an image inside a text, strikethrough and footnotes are problems at their line", () => {
  const messages = (text) => runs(text).problems.map((problem) => `${problem.line}: ${problem.message.split(":")[0]}`);
  assert.deepStrictEqual(messages("a\n<b>c</b>"), ["2: inline HTML does not fit in the content", "2: inline HTML does not fit in the content"]);
  assert.deepStrictEqual(messages("una ![x](x.png) dentro"), ["1: an image goes alone in its paragraph, as a figure"]);
  assert.deepStrictEqual(messages("a ~~b~~ y ~5 min"), ["1: strikethrough does not fit in the content"]);
  assert.deepStrictEqual(messages("nota[^1]"), ["1: footnotes do not fit in the content"]);
});

test("[REQ-idd-033] paragraphs, nested lists, tables and code become their blocks", () => {
  const text = [
    "Un párrafo con un",
    "salto suave.",
    "",
    "- uno",
    "  - uno.a",
    "    1. profundo",
    "- dos",
    "sigue el dos",
    "",
    "| A | B |",
    "| --- | :-: |",
    "| a \\| b | `x` |",
    "| solo |",
    "| c | d | de más |",
    "",
    "```TS extra",
    "const a = 1;",
    "\tsangrado",
    "```",
    "",
    "    indentado",
    "",
    "    más",
    "",
    "```Ñandú",
    "x",
    "```",
  ].join("\n");
  const { blocks, problems } = convert(text);
  assert.deepStrictEqual(problems, []);
  assert.deepStrictEqual(blocks, [
    { type: "paragraph", content: [{ text: "Un párrafo con un salto suave." }] },
    {
      type: "list",
      ordered: false,
      items: [
        {
          content: [{ text: "uno" }],
          list: { ordered: false, items: [{ content: [{ text: "uno.a" }], list: { ordered: true, items: [{ content: [{ text: "profundo" }] }] } }] },
        },
        { content: [{ text: "dos sigue el dos" }] },
      ],
    },
    {
      type: "table",
      header: [[{ text: "A" }], [{ text: "B" }]],
      rows: [
        [[{ text: "a | b" }], [{ text: "x", marks: ["code"] }]],
        [[{ text: "solo" }], []],
        [[{ text: "c" }], [{ text: "d" }]],
      ],
    },
    { type: "code", text: "const a = 1;\n\tsangrado", language: "ts" },
    { type: "code", text: "indentado\n\nmás" },
    { type: "code", text: "x" },
  ]);
});

test("[REQ-idd-033] inner headings nest as subsections by their order, and breaks and comments are left out", () => {
  const { blocks, problems } = convert(["Intro.", "", "#### Salta un nivel", "", "Texto.", "", "---", "", "<!-- nota", "de dos líneas -->", "", "### Hermana", "", "Fin."].join("\n"));
  assert.deepStrictEqual(problems, []);
  assert.deepStrictEqual(blocks, [
    { type: "paragraph", content: [{ text: "Intro." }] },
    { type: "subsection", title: "Salta un nivel", blocks: [{ type: "paragraph", content: [{ text: "Texto." }] }] },
    { type: "subsection", title: "Hermana", blocks: [{ type: "paragraph", content: [{ text: "Fin." }] }] },
  ]);
});

test("[REQ-idd-033] an image alone in its paragraph is a figure, with its title as caption", () => {
  const asked = [];
  const image = (dest, line) => {
    asked.push([dest, line]);
    if (dest === "falta.png") throw new Error("the image falta.png does not exist");
    return { format: "png", data: "iVBORw0KGgo=" };
  };
  const { blocks, problems } = convert(['![Pantalla de *pedidos*](img/p.png "Pedidos")', "", "![](falta.png)", "", "![Remota](https://x.es/a.png)"].join("\n"), { image });
  assert.deepStrictEqual(asked, [["img/p.png", 10], ["falta.png", 12]]);
  assert.deepStrictEqual(blocks, [{ type: "figure", format: "png", data: "iVBORw0KGgo=", alt: "Pantalla de pedidos", caption: "Pedidos" }]);
  assert.deepStrictEqual(problems, [
    { line: 12, message: "the image falta.png does not exist" },
    { line: 14, message: "a remote image does not fit in the content: save it in the project as PNG or JPEG" },
  ]);
});

test("[REQ-idd-033] what the contract cannot hold is a problem at its line, never dropped in silence", () => {
  const text = [
    "> una cita",
    "",
    "<div>html</div>",
    "",
    "Título",
    "======",
    "",
    "- [ ] tarea",
    "",
    "- item",
    "",
    "  segundo párrafo",
    "",
    "- otro",
    "  ```",
    "  código",
    "  ```",
    "",
    "[ref]: https://x.es",
    "[^1]: nota",
  ].join("\n");
  const { problems } = convert(text);
  assert.deepStrictEqual(
    problems.map((problem) => `${problem.line}: ${problem.message.split(":")[0]}`),
    [
      "10: a blockquote does not fit in the content",
      "12: HTML does not fit in the content",
      "15: a heading underlined with = or - does not fit in the content",
      "17: a task list does not fit in the content",
      "21: a list item holds one paragraph",
      "24: code does not fit in a list item",
      "28: reference links do not fit in the content",
      "29: footnotes do not fit in the content",
    ],
  );
});

test("[REQ-idd-033] each block, item, row and run takes its line", () => {
  const where = new WeakMap();
  const { blocks } = convert(["Primero", "segundo **fuerte**", "", "- a", "  - b", "", "| A |", "| - |", "| x |"].join("\n"), { where });
  const [paragraph, list, table] = blocks;
  assert.deepStrictEqual([where.get(paragraph), where.get(paragraph.content[0]), where.get(paragraph.content[1])], [10, 10, 11]);
  assert.deepStrictEqual([where.get(list), where.get(list.items[0]), where.get(list.items[0].list), where.get(list.items[0].list.items[0])], [13, 13, 14, 14]);
  assert.deepStrictEqual([where.get(table), where.get(table.header), where.get(table.rows[0])], [16, 16, 18]);
});
