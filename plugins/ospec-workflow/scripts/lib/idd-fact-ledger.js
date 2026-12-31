"use strict";

// E3.7, REQ-idd-018. El registro permite buscar por componente. La respuesta
// y los componentes que fijó el cierre se contrastan con el cambio archivado.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { writeFileAtomic } = require("./atomic-write.js");
const { withFileLock } = require("./ospec-state.js");
const { ARCHIVE_ROOT, CHANGE_ID_PATTERN, CLOSE_TIME, DIALOG_SOURCE, STATE_FILE, validateState } = require("./idd-contract.js");
const { CATEGORY_IDS, FACTS_FILE, recordedCoverageArgs, recordedFeatureCommand } = require("./idd-facts.js");
const { IddRecordError } = require("./idd-record.js");

const SCHEMA = "idd-facts/v1";
const text = (value) => typeof value === "string" && value.trim() !== "";
const direct = (source) => source === "user" || source === DIALOG_SOURCE;

function factId({ change, closed_at, gate, category, question, answer, source, components }) {
  const identity = [change, closed_at, gate, category, question, answer, source, components];
  return crypto.createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

// Una respuesta libre solo identifica una pregunta. No repartir una frase
// conjunta por posición, ni asignar una línea dudosa a varias preguntas.
function answers(questions, answer) {
  if (!text(answer) || !questions.length || new Set(questions).size !== questions.length) return [];
  if (questions.length === 1) {
    const [question] = questions;
    const prefix = question + " → ";
    const value = answer.startsWith(prefix) ? answer.slice(prefix.length) : answer;
    return text(value) ? [[question, value]] : [];
  }
  const lines = answer.trim().split(/\r?\n/);
  if (lines.length !== questions.length) return [];
  const pairs = new Map();
  for (const line of lines) {
    const matches = questions.filter((q) => line.startsWith(q + " → "));
    if (matches.length !== 1 || pairs.has(matches[0])) return [];
    const question = matches[0];
    const value = line.slice(question.length + 3);
    if (!text(value)) return [];
    pairs.set(question, value);
  }
  return pairs;
}

function factsOf(state) {
  const { change, closed_at, facts, gates } = state;
  if (state.status !== "closed" || state.intent.kind !== "feature" || !facts?.components?.length) return [];
  const batches = gates.filter((gate) => gate.id === "open-facts");
  const entries = facts.coverage.filter((entry) => entry.question);
  const result = [];
  gates.forEach((gate, index) => {
    if (gate.id !== "open-facts" || gate.status !== "resolved" || !direct(gate.source)) return;
    const questions = gate.questions ?? (batches.length === 1 ? entries.map((entry) => entry.question) : []);
    for (const [question, answer] of answers(questions, gate.answer)) {
      const group = entries.filter((entry) => entry.question === question);
      if (group.length !== 1 || !CATEGORY_IDS.includes(group[0].category)) continue;
      const fact = { change, closed_at, gate: index + 1, category: group[0].category, question, answer, source: gate.source, components: facts.components };
      result.push({ id: factId(fact), ...fact });
    }
  });
  return result;
}

function validate(ledger) {
  const ids = new Set();
  const valid = (fact) => {
    if (!fact || !text(fact.change) || !CHANGE_ID_PATTERN.test(fact.change) || !text(fact.closed_at) || !CLOSE_TIME.test(fact.closed_at) ||
        !Number.isSafeInteger(fact.gate) || fact.gate < 1 || !CATEGORY_IDS.includes(fact.category) || !direct(fact.source) ||
        !text(fact.question) || !text(fact.answer) || !Array.isArray(fact.components) || !fact.components.length || !fact.components.every(text) ||
        fact.id !== factId(fact) || ids.has(fact.id)) return false;
    ids.add(fact.id);
    return fact.retired === undefined || (text(fact.retired?.at) && CLOSE_TIME.test(fact.retired.at) && text(fact.retired.reason));
  };
  if (ledger?.schema !== SCHEMA || !Array.isArray(ledger.facts) || !ledger.facts.every(valid)) {
    throw new IddRecordError("facts-invalid", `${FACTS_FILE} must be a valid ${SCHEMA} ledger with unique fact ids`);
  }
  return ledger;
}

function readLedger(root) {
  const file = path.join(root, FACTS_FILE);
  let ledger;
  try {
    if (!fs.lstatSync(file).isFile()) throw new Error("expected a regular file");
    ledger = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { schema: SCHEMA, facts: [] };
    throw new IddRecordError("facts-invalid", `cannot read ${FACTS_FILE} as ${SCHEMA}: ${error.message}`);
  }
  return validate(ledger);
}

function activeFacts(root, components, ledger = readLedger(root)) {
  return backedFacts(ledger, components, (file) => fs.readFileSync(path.join(root, file), "utf8"));
}

// El banco aplica la misma comprobación al commit que recibió la sesión.
function backedFacts(ledger, components, read) {
  const origins = new Map();
  return ledger.facts.filter((fact) => {
    if (fact.retired || !fact.components.some((id) => components.includes(id))) return false;
    const name = `${fact.closed_at.slice(0, 10)}-${fact.change}`;
    if (!origins.has(name)) {
      let ids = [];
      try {
        const state = JSON.parse(read(`${ARCHIVE_ROOT}/${name}/${STATE_FILE}`));
        if (validateState(state).ok) ids = factsOf(state).map((entry) => entry.id);
      } catch {
        // Un archivo ausente o ilegible deja sus citas sin respaldo.
      }
      origins.set(name, new Set(ids));
    }
    return origins.get(name).has(fact.id);
  });
}

function factsAtSnapshot(components, read) {
  return backedFacts(validate(JSON.parse(read(FACTS_FILE))), components, read);
}

function factCites(coverage = []) {
  return coverage.filter((entry) => entry.cite?.kind === "fact");
}

function invalidCites(coverage, available) {
  return factCites(coverage).filter(({ category, cite }) => !available.some((fact) => fact.category === category && fact.id === cite.id));
}

function requireFacts(state, available) {
  const missing = invalidCites(state.facts?.coverage, available);
  if (!missing.length) return;
  const names = missing.map(({ category, cite }) => `${category}=fact:${cite.id}`);
  const error = new IddRecordError("cite-unresolved", `no active fact for this category and component: ${names.join(", ")}`);
  error.how = `Replace those citations with a valid cite, quote or question in ${recordedFeatureCommand(state)} ${recordedCoverageArgs(state.facts.coverage).join(" ")}`;
  throw error;
}

// El lock compartido queda dentro del archivo, fuera del diff de producto.
async function updateLedger(root, update) {
  const archive = path.join(root, ARCHIVE_ROOT);
  await fs.promises.mkdir(archive, { recursive: true });
  return withFileLock(path.join(archive, ".facts"), async (assertOwned) => {
    const ledger = readLedger(root);
    const changed = await update(ledger);
    if (changed) {
      const content = JSON.stringify(validate(ledger), null, 2) + "\n";
      await assertOwned();
      await writeFileAtomic(path.join(root, FACTS_FILE), content);
    }
    return changed;
  });
}

// El retiro no puede intercalarse entre la validación y la escritura del
// cierre. Tras una interrupción se reponen solo los ids que falten.
async function publishFacts(root, closed, save) {
  const additions = factsOf(closed);
  const citing = save && factCites(closed.facts?.coverage).length;
  if (!additions.length && !citing) {
    if (save) await save();
    return false;
  }
  return updateLedger(root, async (ledger) => {
    if (citing) requireFacts(closed, activeFacts(root, closed.facts.components, ledger));
    if (save) await save();
    const seen = new Set(ledger.facts.map((fact) => fact.id));
    const fresh = additions.filter((fact) => !seen.has(fact.id));
    ledger.facts.push(...fresh);
    return fresh.length > 0;
  });
}

async function retireFact(root, id, reason) {
  if (!text(reason)) throw new IddRecordError("reason-required", "retiring a fact needs --reason <text>");
  return updateLedger(root, (ledger) => {
    const fact = ledger.facts.find((entry) => entry.id === id);
    if (!fact) throw new IddRecordError("unknown-fact", `no such fact: ${id}`);
    if (fact.retired?.reason === reason) return false;
    if (fact.retired) throw new IddRecordError("fact-retired", `fact:${id} is already retired with another reason`);
    fact.retired = { reason, at: new Date().toISOString() };
    return true;
  });
}

module.exports = { activeFacts, factCites, factsAtSnapshot, factsOf, invalidCites, publishFacts, requireFacts, retireFact };
