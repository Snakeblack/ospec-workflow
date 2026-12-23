"use strict";

// The content that `ospec content` exports (openspec/specs/idd/spec.md,
// REQ-idd-033): the marked sections of docs/ and the accepted or superseded
// ADRs, and every problem with its file and line, before anything is emitted.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { MAX_PROBLEMS, buildContent } = require("./content-export.js");
const { contentProblems } = require("./content-contract.js");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAMAAACeL25MAAAAA1BMVEXoXQQI81vCAAAAC0lEQVQI12NgwAQAABQAAeWGsEoAAAAASUVORK5CYII=", "base64");

function project(t, files, { language = "es" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-content-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  if (language !== null) write(root, "idd/config.yaml", `delivery:\n  language: ${language}\n`);
  for (const [file, text] of Object.entries(files)) write(root, file, text);
  return root;
}

function write(root, file, text) {
  const target = path.join(root, ...file.split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
}

function symlinkOrSkip(t, target, linkPath, type) {
  try {
    fs.symlinkSync(target, linkPath, type);
    return true;
  } catch (error) {
    if (process.platform === "win32" && (error.code === "EPERM" || error.code === "EACCES")) {
      t.skip("symbolic links require Developer Mode or administrator privileges on Windows");
      return false;
    }
    throw error;
  }
}

function adr(number, status, title = "Una decisión") {
  return `# ${number}. ${title}\n\n- Status: ${status}\n- Date: 2026-12-01\n\n## Context and drivers\n\nEl contexto.\n`;
}

function refusal(root) {
  try {
    buildContent({ root });
  } catch (error) {
    return { code: error.code, lines: error.message.split("\n") };
  }
  assert.fail("the export was not refused");
}

const BRIEF = [
  "# Brief",
  "",
  "Nota interna sin marca.",
  "",
  "<!-- ospec:section brief.problem -->",
  "## Problema",
  "",
  "Los pedidos se apuntan a mano.",
  "",
  "### Detalle",
  "",
  "Se pierden.",
  "",
  "<!-- ospec:section brief.goals -->",
  "## Objetivos",
  "",
  "- Menos errores",
  "",
  "## Restricciones",
  "",
  "Interno.",
  "",
  "```markdown",
  "<!-- ospec:section ejemplo -->",
  "## Dentro de un bloque de código",
  "```",
].join("\n");

test("[REQ-idd-033] the marked sections and the accepted or superseded ADRs are exported, and nothing else", (t) => {
  const root = project(t, {
    "docs/product/brief.md": BRIEF,
    "docs/client/guia.md": "<!-- ospec:section guide.start -->\n# Primeros pasos\n\nEntra con tu invitación.\n",
    "docs/architecture/decisions/0001-a.md": adr("0001", "accepted"),
    "docs/architecture/decisions/0002-b.md": adr("0002", "superseded by 0003"),
    "docs/architecture/decisions/0003-c.md": adr("0003", "accepted", "La **nueva**"),
    "docs/architecture/decisions/0004-d.md": adr("0004", "proposed"),
    "docs/architecture/decisions/README.md": "# Decisiones\n",
  });
  const { content, text } = buildContent({ root });
  assert.strictEqual(text, `${JSON.stringify(content, null, 2)}\n`);
  assert.deepStrictEqual(contentProblems(content), []);
  assert.deepStrictEqual(Object.keys(content), ["contract", "language", "sections"]);
  assert.deepStrictEqual([content.contract, content.language], [1, "es"]);
  assert.deepStrictEqual(Object.keys(content.sections), ["guide.start", "brief.problem", "brief.goals", "adr.0001", "adr.0002", "adr.0003"]);
  assert.deepStrictEqual(content.sections["brief.problem"], {
    title: "Problema",
    blocks: [
      { type: "paragraph", content: [{ text: "Los pedidos se apuntan a mano." }] },
      { type: "subsection", title: "Detalle", blocks: [{ type: "paragraph", content: [{ text: "Se pierden." }] }] },
    ],
  });
  assert.deepStrictEqual(content.sections["brief.goals"].blocks, [{ type: "list", ordered: false, items: [{ content: [{ text: "Menos errores" }] }] }]);
  assert.strictEqual(content.sections["adr.0003"].title, "0003. La nueva");
  assert.deepStrictEqual(content.sections["adr.0001"].blocks.map((block) => block.type), ["list", "subsection"]);
});

test("[REQ-idd-033] a figure reads a PNG or JPEG of the project, never one outside it or through a symbolic link", (t) => {
  const page = (image) => `<!-- ospec:section guide.screens -->\n## Pantallas\n\n${image}\n`;
  const root = project(t, { "docs/client/guia.md": page('![Pantalla de pedidos](img/pedidos%20hoy.png "Pedidos")') });
  write(root, "docs/client/img/pedidos hoy.png", PNG);
  const figure = buildContent({ root }).content.sections["guide.screens"].blocks[0];
  assert.deepStrictEqual(figure, { type: "figure", format: "png", data: PNG.toString("base64"), alt: "Pantalla de pedidos", caption: "Pedidos" });

  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-content-outside-"));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.writeFileSync(path.join(outside, "x.png"), PNG);
  write(root, "docs/client/plano.svg", "<svg/>");
  write(root, "docs/client/grande.png", Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]));
  const cases = {
    "![a](../../../x.png)": "the image ../../../x.png is outside the project",
    "![a](plano.svg)": "the image docs/client/plano.svg is not a PNG or a JPEG",
    "![a](grande.png)": "the image docs/client/grande.png weighs more than 2 MiB",
    "![a](falta.png)": "the image docs/client/falta.png does not exist",
    "![a](tubo.png)": "the image docs/client/tubo.png is not a file",
  };
  if (process.platform !== "win32") require("node:child_process").execFileSync("mkfifo", [path.join(root, "docs/client/tubo.png")]);
  else delete cases["![a](tubo.png)"];
  for (const [image, message] of Object.entries(cases)) {
    write(root, "docs/client/guia.md", page(image));
    assert.deepStrictEqual(refusal(root), { code: "content-invalid", lines: [`docs/client/guia.md:4: ${message}`] }, image);
  }
  write(root, "docs/client/guia.md", page("![](/docs/client/img/pedidos%20hoy.png)"));
  assert.deepStrictEqual(refusal(root).lines, ["docs/client/guia.md:4: must be a text of 1 to 1000 characters, without control characters and not only spaces (/sections/guide.screens/blocks/0/alt)"]);
});

test("[REQ-idd-033] a figure is never read through a symbolic link", (t) => {
  const page = (image) => `<!-- ospec:section guide.screens -->\n## Pantallas\n\n${image}\n`;
  const root = project(t, { "docs/client/guia.md": page("![a](enlace.png)") });
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-content-outside-"));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.writeFileSync(path.join(outside, "x.png"), PNG);
  if (!symlinkOrSkip(t, path.join(outside, "x.png"), path.join(root, "docs/client/enlace.png"), "file")) return;
  assert.deepStrictEqual(refusal(root), {
    code: "content-invalid",
    lines: ["docs/client/guia.md:4: the image docs/client/enlace.png is reached through a symbolic link"],
  });
});

test("[REQ-idd-033] a wrong, misplaced, nested, repeated or reserved mark is refused with its file and line", (t) => {
  const root = project(t, {
    "docs/a.md": [
      "<!-- ospec:section Brief.Problem -->",
      "## Mal id",
      "",
      "<!-- ospec:section suelta -->",
      "",
      "## Separada",
      "",
      "<!-- ospec:section fuera -->",
      "## Fuera",
      "",
      "<!-- ospec:section dentro -->",
      "### Dentro",
      "",
      "x",
      "",
      "<!-- ospec:section adr.0009 -->",
      "## Reservada",
      "",
      "x",
    ].join("\n"),
    "docs/b.md": "<!-- ospec:section fuera -->\n# Otra vez\n\nx\n",
    "docs/architecture/decisions/0001-a.md": `<!-- ospec:section en-adr -->\n${adr("0001", "accepted")}`,
  });
  const { code, lines } = refusal(root);
  assert.strictEqual(code, "content-invalid");
  assert.deepStrictEqual(lines, [
    "docs/a.md:1: a section mark is <!-- ospec:section <id> -->, with an id of lowercase letters without accents and digits, in groups joined by a dot or a hyphen, a letter first, and at most 100 characters",
    "docs/a.md:4: the mark of suelta goes on the line right before the heading of its section",
    "docs/a.md:11: the mark of dentro is inside section fuera, marked at docs/a.md:8: a marked section holds no other",
    "docs/a.md:16: the ids adr.* belong to the ADRs of docs/architecture/decisions/: give the section another id",
    "docs/architecture/decisions/0001-a.md:1: an ADR is exported whole as adr.NNNN: remove its section mark",
    "docs/b.md:1: section fuera is already marked at docs/a.md:8",
  ]);
});

test("[REQ-idd-033] a limit of the contract is refused at the line of the source, and at most 50 problems are listed", (t) => {
  const long = "x".repeat(201);
  const columns = `| ${"c | ".repeat(9)}\n|${" --- |".repeat(9)}\n| ${"v | ".repeat(9)}\n`;
  const root = project(t, {
    "docs/a.md": [`<!-- ospec:section a -->`, `## ${long}`, "", "texto", "", `<!-- ospec:section b -->`, "## B", "", columns, "<!-- ospec:section c -->", "## C", "", "- 1", "  - 2", "    - 3", "      - 4", "", "<!-- ospec:section d -->", "## D", ""].join("\n"),
  });
  assert.deepStrictEqual(refusal(root).lines, [
    "docs/a.md:2: must be a text of 1 to 200 characters, without control characters and not only spaces (/sections/a/title)",
    "docs/a.md:9: must be a row of 1 to 8 cells (/sections/b/blocks/0/header)",
    "docs/a.md:19: no more than 3 levels of lists fit (/sections/c/blocks/0/items/0/list/items/0/list/items/0/list)",
    "docs/a.md:22: must be a list of at least one block (/sections/d/blocks)",
  ]);
  const many = Array.from({ length: 60 }, (_, index) => `<!-- ospec:section s${index} -->\n## S${index}\n\n> cita\n`).join("\n");
  write(root, "docs/a.md", many);
  const { lines } = refusal(root);
  assert.strictEqual(lines.length, MAX_PROBLEMS + 1);
  assert.strictEqual(lines.at(-1), "and 10 more");
});

test("[REQ-idd-033] the language comes from delivery.language and must be es, and an empty export is refused", (t) => {
  const files = { "docs/a.md": "<!-- ospec:section a -->\n## A\n\nx\n" };
  assert.deepStrictEqual(refusal(project(t, files, { language: null })), {
    code: "content-language",
    lines: ["idd/config.yaml declares no delivery.language: the content contract v1 takes es"],
  });
  assert.deepStrictEqual(refusal(project(t, files, { language: "en" })), {
    code: "content-language",
    lines: ["delivery.language is en, and the content contract v1 takes only es"],
  });
  assert.strictEqual(buildContent({ root: project(t, files, { language: "es-ES" }) }).content.language, "es");
  assert.deepStrictEqual(refusal(project(t, { "docs/a.md": "# Sin marcas\n" })), {
    code: "content-invalid",
    lines: ["docs/: nothing to export: mark a section with <!-- ospec:section <id> --> right before its heading, or accept an ADR"],
  });
});

test("[REQ-idd-033] a Markdown file or directory reached through a symbolic link is not read", (t) => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-content-outside-"));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  write(outside, "fuera.md", "<!-- ospec:section fuera -->\n## Fuera\n\nx\n");
  const root = project(t, { "docs/a.md": "<!-- ospec:section a -->\n## A\n\nx\n" });
  if (!symlinkOrSkip(t, path.join(outside, "fuera.md"), path.join(root, "docs", "fuera.md"), "file")) return;
  if (!symlinkOrSkip(t, outside, path.join(root, "docs", "carpeta"), "dir")) return;
  assert.deepStrictEqual(Object.keys(buildContent({ root }).content.sections), ["a"]);
});
