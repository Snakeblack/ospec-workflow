"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, ospec, stateOf, writeFile } = require("./lib/test-support/ospec-cli.js");
const { factsAtSnapshot, factsOf, publishFacts } = require("./lib/idd-fact-ledger.js");

const questions = ["¿Máximo de páginas?", "¿Mínimo de páginas?"];
const rest = ["uniqueness", "persistence", "copy", "errors"].flatMap((category, i) => ["--cite", `${category}=README.md:${i + 1}`]);
const intent = (change, file = "src/pages.txt") => ["record", "intent", "--change", change, "--kind", "feature",
  "--summary", "Paginación", "--acceptance", "Muestra dos páginas", "--request", "Paginación del catálogo", "--path", file, ...rest];

function setup(t) {
  const { root, git } = project(t);
  writeFile(root, "docs/architecture/component-map.yaml", JSON.stringify({
    schema: "ospec-component-map/v2",
    components: ["pages", "orders"].map((id) => ({ id, summary: id, evidence: ["verify.js:1"], paths: [`src/${id}.txt`] })),
    boundaries: [], dependencies: [], divergences: [],
  }));
  writeFile(root, "README.md", "Claves únicas\nEn memoria\nSin texto\nLanza una excepción\n");
  git("add", "-A");
  git("commit", "-q", "--no-verify", "-m", "mapa");
  function run(...args) {
    const result = ospec(root, ...args, "--json");
    assert.equal(result.code, 0, result.stdout + result.stderr);
    return result.json;
  }
  const answer = (change, value, turn) => {
    writeFile(root, ".ospec/turns", String(turn));
    return run("record", "gate", "--change", change, "--gate", "open-facts", "--resolve", "--source", "user", "--answer", value);
  };
  return { root, git, run, answer };
}

function firstChange(t) {
  const fixture = setup(t);
  const { root, git, run, answer } = fixture;
  run(...intent("limits"), ...questions.flatMap((q) => ["--open-fact", "inputs:" + q]), "--open-fact", "¿Incluye borradores?");
  answer("limits", `${questions[1]} → 1\n¿Incluye borradores? → Todos\n${questions[0]} → 50`, 1);
  writeFile(root, "src/pages.txt", "2");
  assert.equal(run("check", "--change", "limits").verdict, "ready");
  const closed = run("close", "--change", "limits");
  assert.ok(closed.checks_cover.wrote.includes("idd/facts.yaml"));
  const file = path.join(root, "idd/facts.yaml");
  const original = fs.readFileSync(file, "utf8");
  const { facts, schema } = JSON.parse(original);
  assert.equal(schema, "idd-facts/v1");
  assert.deepEqual(facts.map((f) => [f.question, f.answer, f.change, f.gate, f.source, f.components]), [
    [questions[1], "1", "limits", 1, "user", ["pages"]],
    [questions[0], "50", "limits", 1, "user", ["pages"]],
  ]);
  assert.notEqual(facts[0].id, facts[1].id);
  run("close", "--change", "limits");
  assert.equal(fs.readFileSync(file, "utf8"), original);
  git("add", "-A");
  git("commit", "-q", "--no-verify", "-m", "límites");
  return { ...fixture, facts, file, origin: path.join(root, closed.archive.destination, "state.yaml") };
}

test("E3.7: el siguiente cambio sobre el mismo componente cierra con una cita sin preguntar", (t) => {
  const { root, run, facts, origin } = firstChange(t);
  const cite = ["--cite", `inputs=fact:${facts[0].id}`];
  assert.deepEqual(run("next", "--path", "src/pages.txt").project_facts, facts);
  assert.ok(ospec(root, "next", "--path", "src/pages.txt").stdout.includes(cite[1]));
  assert.equal(run("next", "--path", "src/orders.txt").project_facts, undefined);
  const command = intent("list");
  for (const [args, code] of [
    [[...intent("list", "src/orders.txt"), ...cite], "cite-unresolved"],
    [[...command.slice(0, -2), "--cite", "inputs=README.md:4", "--cite", `errors=fact:${facts[0].id}`], "cite-unresolved"],
    [[...command, "--cite", "inputs=fact:" + "0".repeat(64)], "cite-unresolved"],
    [[...command, "--cite", "inputs=idd/facts.yaml:2"], "cite-unresolved"],
    [[...command, ...cite, "--security"], "facts-undeclared"],
  ]) {
    assert.equal(ospec(root, ...args, "--json").json.error?.code, code, args.join(" "));
    assert.ok(!fs.existsSync(path.join(root, "idd/list/state.yaml")));
  }
  run(...command, ...cite);
  assert.deepEqual(stateOf(root, "list").gates, []);
  assert.deepEqual(run("next", "--change", "list").project_facts, facts);
  assert.equal(ospec(root, ...command, "--cite", `inputs=fact:${facts[1].id}`, "--json").json.error.code, "intent-conflict");
  const archive = fs.readFileSync(origin, "utf8");
  fs.writeFileSync(origin, archive.replace('"source": "user"', '"source": "user-unverified"'));
  assert.equal(run("next").project_facts, undefined);
  assert.equal(ospec(root, "check", "--change", "list", "--json").json.error.code, "cite-unresolved");
  fs.writeFileSync(origin, archive);
  assert.equal(run("check", "--change", "list").verdict, "ready");
  assert.equal(run("close", "--change", "list").status, "closed");
});

test("E3.7: el retiro exige motivo, sobrevive al reintento y permite sustituir solo la cita inválida", async (t) => {
  const { root, file, facts, run, answer, origin } = firstChange(t);
  const id = facts[0].id;
  const command = [...intent("list"), "--open-fact", "¿También los borradores?"];
  const cited = [...command, "--cite", `inputs=fact:${id}`];
  run(...cited);
  answer("list", "Solo publicados", 2);
  assert.equal(run("check", "--change", "list").verdict, "ready");
  const retire = ["facts", "retire", id, "--reason"];
  for (const args of [[], [" "], ["cambio", "extra"]]) assert.equal(ospec(root, ...retire, ...args).code, 2);
  assert.equal(run(...retire, "Cambió el mínimo").changed, true);
  assert.equal(run(...retire, "Cambió el mínimo").changed, false);
  assert.equal(ospec(root, ...retire, "Otro", "--json").json.error.code, "fact-retired");
  assert.equal(await publishFacts(root, JSON.parse(fs.readFileSync(origin, "utf8"))), false);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).facts[0].retired.reason, "Cambió el mínimo");
  assert.deepEqual(run("next").project_facts, [facts[1]]);
  for (const args of [cited, ["check", "--change", "list"], ["close", "--change", "list"]]) {
    assert.equal(ospec(root, ...args, "--json").json.error.code, "cite-unresolved");
  }
  const replaced = run(...command, "--open-fact", "inputs:¿Nuevo mínimo de páginas?");
  assert.deepEqual(replaced.next.pending_decision.questions, ["¿Nuevo mínimo de páginas?"]);
  assert.match(replaced.next.next_step.how, /--option inputs=/);
  answer("list", "Ahora 2", 3);
  assert.equal(run("check", "--change", "list").verdict, "ready");
  run("close", "--change", "list");
  assert.deepEqual(run("next", "--path", "src/pages.txt").project_facts.map((entry) => entry.answer), ["50", "Ahora 2"]);
});

test("E3.7: no atribuye respuestas delegadas, no verificadas, ambiguas ni sin componente", () => {
  const state = {
    change: "pages", closed_at: "2026-12-22T00:00:00Z", status: "closed", intent: { kind: "feature" },
    facts: { components: ["pages"], coverage: questions.map((question) => ({ category: "inputs", question })) },
    gates: [{ id: "open-facts", status: "resolved", questions, source: "user-dialog", answer: `${questions[0]} → 50\n${questions[1]} → 1` }],
  };
  const [gate] = state.gates;
  assert.equal(factsOf(state).length, 2);
  for (const source of ["user-unverified", "delegated"]) assert.deepEqual(factsOf({ ...state, gates: [{ ...gate, source }] }), []);
  for (const answer of ["Ambas", `${questions[0]} → 50\n${questions[0]} → 1`]) {
    assert.deepEqual(factsOf({ ...state, gates: [{ ...gate, answer }] }), []);
  }
  assert.deepEqual(factsOf({ ...state, facts: { coverage: state.facts.coverage } }), []);
});

test("E3.7: un archivo v1 anterior al registro sigue siendo válido y no se indexa retroactivamente", async (t) => {
  const { root, run } = setup(t);
  const { validateState } = require("./lib/idd-contract.js");
  const coverage = require("./lib/idd-facts.js").citedCoverage();
  coverage[0] = { category: "inputs", question: questions[0] };
  const legacy = {
    schema: "idd-state/v1", mode: "idd", change: "old", closed_at: "2026-12-01T00:00:00Z", status: "closed",
    intent: { kind: "feature", summary: "Páginas", acceptance: "Dos páginas" },
    signals: [], obligations: [], evidence: [], facts: { coverage },
    gates: [{ id: "open-facts", status: "resolved", source: "user", answer: "1 → 50" }],
  };
  assert.deepEqual(validateState(legacy).errors, []);
  assert.equal(await publishFacts(root, legacy), false);
  assert.equal(run("next", "--path", "src/pages.txt").project_facts, undefined);
  assert.equal(fs.existsSync(path.join(root, "idd/facts.yaml")), false);
  const current = { ...legacy, facts: { coverage, components: ["pages"] } };
  assert.equal(factsOf(current)[0].answer, "1 → 50");
});

test("E3.7: una cita necesita la respuesta y los componentes originales incluso con un índice válido", () => {
  const { citedCoverage } = require("./lib/idd-facts.js");
  const coverage = citedCoverage();
  coverage[0] = { category: "inputs", question: questions[0] };
  const state = {
    schema: "idd-state/v1", mode: "idd", change: "pages", closed_at: "2026-12-22T00:00:00Z", status: "closed",
    intent: { kind: "feature", summary: "Páginas", acceptance: "Dos páginas" },
    signals: [], obligations: [], evidence: [], facts: { components: ["pages"], coverage },
    gates: [{ id: "open-facts", status: "resolved", questions: [questions[0]], source: "user", answer: "50" }],
  };
  const ledger = { schema: "idd-facts/v1", facts: factsOf(state) };
  const read = (file) => {
    if (file === "idd/facts.yaml") return JSON.stringify(ledger);
    assert.equal(file, "idd/archive/2026-12-22-pages/state.yaml");
    return JSON.stringify(state);
  };
  assert.equal(factsAtSnapshot(["pages"], read).length, 1);
  assert.deepEqual(factsAtSnapshot(["orders"], read), []);
  state.gates[0].answer = "60";
  assert.deepEqual(factsAtSnapshot(["pages"], read), []);
  ledger.facts[0].answer = "60";
  assert.throws(() => factsAtSnapshot(["pages"], read), { code: "facts-invalid" });
});

test("E3.7: un registro dañado se conserva y no deja un cierre a medias", (t) => {
  const { root, run, answer } = setup(t);
  run(...intent("list"), "--open-fact", "inputs:" + questions[0]);
  answer("list", "Máximo 10", 1);
  writeFile(root, "src/pages.txt", "2");
  const bad = JSON.stringify({ schema: "idd-facts/v1", facts: [{ source: "delegated" }] });
  writeFile(root, "idd/facts.yaml", bad);
  assert.equal(run("check", "--change", "list").verdict, "ready");
  assert.equal(ospec(root, "close", "--change", "list", "--json").json.error.code, "facts-invalid");
  assert.equal(stateOf(root, "list").status, "open");
  assert.equal(fs.readFileSync(path.join(root, "idd/facts.yaml"), "utf8"), bad);
});
