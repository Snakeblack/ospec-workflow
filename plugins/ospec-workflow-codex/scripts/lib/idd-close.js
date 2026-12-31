"use strict";

// `ospec close` for IDD changes (openspec/specs/idd/spec.md, REQ-idd-004,
// REQ-idd-009, REQ-idd-017). Closing settles the living document, refuses
// while an obligation is pending, a gate is open or the state breaks a rule the
// commands keep (an obligation an active signal derives, withdrawn or lost, or
// tree-bound evidence of another tree), records `status: closed`
// with `closed_at` (the resume marker) and then moves idd/<id>/ to
// idd/archive/<date>-<id>/ transactionally: the inventory digest of O6A must
// match on both sides, a failed rename falls back to copy, compare and remove,
// and running close again finishes an interrupted move. Delivery stays outside.
// Close also derives from the archived change the knowledge records an agent
// may keep in cross-session memory (REQ-idd-024); it never reads that memory.
// It names the check evidence that covers the tree it leaves (#571).

const fsp = require("node:fs/promises");
const path = require("node:path");

const { computeInventory, fingerprintInventory } = require("./archive-transaction.js");
const { PAIR_OBLIGATIONS, latestPairs, stalePairTests } = require("./idd-check.js");
const {
  ARCHIVE_ROOT,
  CHANGE_ROOT,
  CLOSE_TIME,
  EVIDENCE_MARKERS,
  GATED_IMPACTS,
  LIVING_DOC_FILE,
  LIVING_DOC_SECTIONS,
  LOG_MARKERS,
  STATE_FILE,
  canClose,
  isIntentAmbiguous,
  riskLabel,
  signalGaps,
  unaskedRisk,
} = require("./idd-contract.js");
const { IddRecordError } = require("./idd-record.js");
const { renderBlock } = require("./idd-store.js");

const LIVING_DOC = "living-doc";
// The model writes these sections, and the CLI the plan and decisions it was
// declared between its markers (E4.16); they must say something at close.
const AUTHORED_SECTIONS = Object.freeze(["Plan", "Decisions"]);
const CLI_MARKER = /^<!-- ospec:[a-z]+:(?:start|end) -->$/;

function withoutMarkers(lines) {
  return lines.filter((line) => !CLI_MARKER.test(line.trim()));
}

function refuse(code, message, how) {
  const error = new IddRecordError(code, message);
  if (how) error.how = how;
  throw error;
}

function sectionsOf(text) {
  const sections = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = /^## (.+?)\s*$/.exec(line);
    if (heading) sections.push({ heading: heading[1], body: [] });
    else if (sections.length > 0) sections.at(-1).body.push(line);
  }
  return sections;
}

/**
 * Whether change.md is current enough to close (REQ-idd-004). Decisions may
 * stay empty when the plan declared no decision (`decisionRequired` false).
 */
function livingDocStatus(text, { decisionRequired = true } = {}) {
  if (typeof text !== "string") return { ok: false, reason: "change.md is missing" };
  const sections = sectionsOf(text);
  const headings = sections.map((section) => section.heading);
  if (headings.join("\n") !== LIVING_DOC_SECTIONS.join("\n")) {
    return { ok: false, reason: `change.md must keep the sections ${LIVING_DOC_SECTIONS.join(", ")} in that order` };
  }
  for (const name of AUTHORED_SECTIONS) {
    if (name === "Decisions" && !decisionRequired) continue;
    const body = withoutMarkers(sections.find((section) => section.heading === name).body).join("\n");
    if (body.trim() === "") return { ok: false, reason: `the section ${name} is empty in change.md` };
  }
  // The CLI writes the request and answers between whole marker lines (E1.77).
  const log = sections[1].body.map((line) => line.trim());
  const logStart = log.indexOf(LOG_MARKERS.start);
  if (logStart === -1 || log.indexOf(LOG_MARKERS.end, logStart + 1) === -1) {
    return { ok: false, reason: "change.md lost its log markers" };
  }
  const evidence = sections.at(-1).body.join("\n");
  const start = evidence.indexOf(EVIDENCE_MARKERS.start);
  if (start === -1 || evidence.indexOf(EVIDENCE_MARKERS.end, start) === -1) {
    return { ok: false, reason: "change.md lost its evidence markers" };
  }
  return { ok: true, reason: null };
}

/** Rewrites only the CLI-owned text between the evidence markers. */
function renderEvidence(text, state) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = state.evidence.map((entry) => {
    const attestation = entry.detail?.attestation ? `, ${entry.detail.attestation}` : "";
    return `- ${entry.id}: ${entry.kind} for ${entry.obligation} (${entry.recorded_at}${attestation})`;
  });
  return renderBlock(text, EVIDENCE_MARKERS, lines, eol);
}

/**
 * Closes an open change: the living document, when active and pending, is
 * settled first; then nothing may stay pending and no gate open.
 */
function closeChange(state, { closedAt, livingDoc = null }) {
  if (state.status === "closed") refuse("change-closed", `change ${state.change} is closed`);
  if (state.status === "abandoned") refuse("change-abandoned", `change ${state.change} is abandoned`);
  if (isIntentAmbiguous(state)) refuse("ambiguous-intent-open", "a change with an ambiguous intent cannot close");
  const gaps = signalGaps(state).map((gap) => `${gap.obligation} is ${gap.status} while signal ${gap.signal} derives it`);
  if (gaps.length > 0) refuse("close-refused", `close refused: ${gaps.join(", ")}`, `ospec check --change ${state.change} reopens it`);
  // A feature that cited every category became high (E1.75, E1.79).
  const risk = unaskedRisk(state);
  if (risk) refuse("facts-unasked", `close refused: ${riskLabel(risk)}, and the feature asks no category of open-facts`, `ospec next --change ${state.change} prints the record intent that asks one`);
  const next = structuredClone(state);
  const doc = next.obligations.find((entry) => entry.id === LIVING_DOC && entry.status === "pending");
  if (doc) {
    if (!livingDoc?.ok) refuse("close-refused", `close refused: living-doc: ${livingDoc?.reason || "change.md was not read"}`);
    const id = `ev-${next.evidence.length + 1}`;
    next.evidence.push({ id, kind: "living-doc-current", obligation: LIVING_DOC, recorded_at: closedAt });
    doc.status = "satisfied";
    doc.evidence = [id];
  }
  const { ok, blocking } = canClose(next);
  if (!ok) refuse("close-refused", `close refused: ${blocking.join(", ")}`);
  next.status = "closed";
  next.closed_at = closedAt;
  return { state: next };
}

// Tree-bound evidence proves only the tree it ran on, and every check settles
// it again on its own (REQ-idd-014). The migration test names the source tree;
// the rest name the tree of the check runs.
const TREE_BOUND = Object.freeze({
  "checks-pass": "checkTree",
  "boundary-tests": "checkTree",
  "contract-spec-and-test": "checkTree",
  "adr-impact-declaration": "checkTree",
  "migration-compat-and-test": "tree",
});

/**
 * The satisfied tree-bound obligations whose last evidence names another tree
 * than the one being closed (B2). `trees` reads each fingerprint on demand.
 */
function staleEvidence(state, trees) {
  return state.obligations
    .filter((entry) => entry.status === "satisfied")
    .filter((entry) => {
      if (PAIR_OBLIGATIONS.includes(entry.id)) {
        const tests = trees.tests();
        return latestPairs(state, entry).some(({ detail }) => stalePairTests(detail, tests));
      }
      if (!(entry.id in TREE_BOUND)) return false;
      const tree = state.evidence.find((item) => item.id === entry.evidence.at(-1))?.detail?.tree;
      // An impact declaration without fitness runs is bound to no tree.
      if (entry.id === "adr-impact-declaration" && tree === undefined) return false;
      return tree !== trees[TREE_BOUND[entry.id]]();
    })
    .map((entry) => entry.id);
}

// What checksCover returns of each run: which check it was and its test counts.
const COVER_RUN_KEYS = Object.freeze(["id", "name", "command", "tests", "tests_passed", "tests_skipped"]);

/**
 * Whether the check-run evidence of checks-pass covers the tree a close
 * leaves, so the checks need not run again before the push (REQ-idd-017,
 * #571). Close refuses a tree other than the one that evidence names, so the
 * tree it leaves is that one plus what close `wrote`: the archive of the
 * change and its changelog line. The evidence covers it when every declared
 * check ran in it and this close compared the tree with it (`verified`); a
 * close that finishes an earlier one or reports an archived change did not.
 * `tree` reads the git tree of the whole working tree on demand. A covering
 * result names the runs of that evidence with the test counts each recorded,
 * which a pull request can quote in place of running the checks (#606).
 */
function checksCover(state, { verified, wrote, tree }) {
  const target = state.obligations.find((entry) => entry.id === "checks-pass" && entry.status === "satisfied");
  const evidence = target ? state.evidence.find((item) => item.id === target.evidence.at(-1)) : undefined;
  const uncovered = (reason) => ({ covered: false, evidence: evidence?.id ?? null, tree: null, wrote: [...wrote], reason });
  if (evidence?.kind !== "check-run") return uncovered("no check-run evidence satisfies checks-pass");
  const skipped = evidence.detail?.skipped || [];
  if (skipped.length > 0) return uncovered(skipped.map(({ name, reason }) => `check ${name} did not run in ${evidence.id}: ${reason}`).join("; "));
  if (!verified) return uncovered(`this close finished an earlier one and did not compare the tree with ${evidence.id}`);
  let sha;
  try {
    sha = tree();
  } catch (error) {
    return uncovered(`git did not write the tree close leaves: ${error.message}`);
  }
  const runs = (evidence.detail?.runs || [])
    .map((id) => (state.runs || []).find((run) => run.id === id))
    .filter(Boolean)
    .map((run) => Object.fromEntries(COVER_RUN_KEYS.filter((key) => run[key] !== undefined).map((key) => [key, run[key]])));
  return { covered: true, evidence: evidence.id, tree: sha, wrote: [...wrote], runs };
}

/**
 * A closed change left unarchived resumes its archive (REQ-idd-017) only while
 * it holds the state rules closeChange required (B2). Tree freshness and the
 * derivation are not checked again: the close it resumes may have written the
 * changelog already, so a hand edit to `status: closed` escapes those two.
 */
function requireResumable(state) {
  const gaps = signalGaps(state).map((gap) => `${gap.obligation} is ${gap.status} while signal ${gap.signal} derives it`);
  const { blocking } = canClose(state);
  if (gaps.length + blocking.length === 0) return;
  refuse(
    "close-refused",
    `close refused: ${state.change} is marked closed with ${[...blocking, ...gaps].join(", ")}`,
    "only ospec writes state.yaml: restore the state it wrote, or ask the user",
  );
}

// When the change ended: the close of a closed one, the answer that
// abandoned an abandoned one (REQ-idd-028).
function endedAt(state) {
  if (state.status === "closed") return state.closed_at;
  return state.status === "abandoned" ? state.abandoned?.at : null;
}

function archiveName(state) {
  return `${endedAt(state).slice(0, 10)}-${state.change}`;
}

async function exists(file) {
  try {
    await fsp.stat(file);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function inventoryOf(dir) {
  const inventory = await computeInventory(dir);
  return { files: inventory.length, digest: fingerprintInventory(inventory) };
}

/**
 * Moves a closed or abandoned change to idd/archive/<date>-<id>/
 * (REQ-idd-017, REQ-idd-028). Safe to run again after an interruption at any
 * point.
 */
async function archiveChange(root, state) {
  const ended = endedAt(state);
  if (!ended) {
    throw new IddRecordError("change-open", `change ${state.change} must be closed or abandoned before it is archived`);
  }
  // The time names the archive, also when it comes from an archived state
  // that no validation read: a path in it must never leave idd/archive/.
  if (typeof ended !== "string" || !CLOSE_TIME.test(ended)) {
    const field = state.status === "closed" ? "closed_at" : "abandoned.at";
    throw new IddRecordError("state-invalid", `change ${state.change} has ${field} ${JSON.stringify(ended)}, not an ISO 8601 UTC timestamp`);
  }
  const relative = `${ARCHIVE_ROOT}/${archiveName(state)}`;
  const origin = path.join(root, CHANGE_ROOT, state.change);
  const destination = path.join(root, ...relative.split("/"));
  const receipt = (inventory, alreadyComplete) => ({
    change: state.change,
    destination: relative,
    files: inventory.files,
    inventory_sha256: inventory.digest,
    already_complete: alreadyComplete,
  });

  const hasOrigin = await exists(origin);
  const hasDestination = await exists(destination);
  if (!hasOrigin && hasDestination) return receipt(await inventoryOf(destination), true);
  if (!hasOrigin) throw new IddRecordError("unknown-change", `change ${state.change} is neither open nor archived`);

  const expected = await inventoryOf(origin);
  if (hasDestination) {
    // A copy finished before the origin was removed: finish only if identical.
    const copied = await inventoryOf(destination);
    if (copied.digest !== expected.digest) {
      throw new IddRecordError("archive-conflict", `${relative} already exists with other content`);
    }
    await fsp.rm(origin, { recursive: true, force: true });
    return receipt(copied, false);
  }

  await fsp.mkdir(path.dirname(destination), { recursive: true });
  try {
    await fsp.rename(origin, destination);
  } catch (error) {
    if (!["EPERM", "EXDEV", "EBUSY", "EACCES"].includes(error.code)) throw error;
    const staging = `${destination}.partial`;
    await fsp.rm(staging, { recursive: true, force: true });
    await fsp.cp(origin, staging, { recursive: true });
    if ((await inventoryOf(staging)).digest !== expected.digest) {
      await fsp.rm(staging, { recursive: true, force: true });
      throw new IddRecordError("archive-failed", `copying ${state.change} to ${relative} changed its content`);
    }
    await fsp.rename(staging, destination);
    await fsp.rm(origin, { recursive: true, force: true });
  }
  const moved = await inventoryOf(destination);
  if (moved.digest !== expected.digest) {
    throw new IddRecordError("archive-failed", `${relative} does not hold what ${CHANGE_ROOT}/${state.change} held`);
  }
  return receipt(moved, false);
}

// --- knowledge records (REQ-idd-024) ----------------------------------------

const TITLE_LENGTH = 80;

/**
 * The top-level bullets of the Decisions section, each with its continuation
 * lines joined. A marker of the CLI ends the bullet before it.
 */
// A decision ends where Markdown ends a list item: its indented lines and the
// lines right below it go on with it, while a heading, a thematic break or a
// fence end it, and so does an unindented line after a blank one. A fenced
// line is code, never a decision.
const BLOCK_START = /^ {0,3}(?:#{1,6}(?:[ \t]|$)|(?:-[ \t]*){3,}$|(?:\*[ \t]*){3,}$|(?:_[ \t]*){3,}$)/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function decisionBullets(text) {
  const decisions = typeof text === "string" ? sectionsOf(text).find((section) => section.heading === "Decisions") : null;
  const bullets = [];
  let open = false;
  let blank = false;
  let fence = null;
  for (const line of decisions?.body || []) {
    if (fence) {
      if (line.trim().startsWith(fence)) fence = null;
      continue;
    }
    const afterBlank = blank;
    blank = line.trim() === "";
    const opening = FENCE.exec(line);
    if (opening) fence = opening[1];
    if (opening || CLI_MARKER.test(line.trim()) || BLOCK_START.test(line)) open = false;
    else if (/^[-*] /.test(line)) {
      bullets.push(line.slice(2));
      open = true;
    }
    else if (blank) continue;
    else if (open && (!afterBlank || /^\s/.test(line))) bullets[bullets.length - 1] += ` ${line.trim()}`;
    else open = false;
  }
  return bullets.map((bullet) => bullet.replace(/\s+/g, " ").trim()).filter(Boolean);
}

// A bold label names the decision; without one, its first sentence does.
function decisionTitle(bullet) {
  const label = /^\*\*(.+?)\*\*/.exec(bullet);
  const title = label ? label[1].replace(/[\s:.]+$/, "") : bullet.split(/(?<=\.)\s/)[0];
  return title.length > TITLE_LENGTH ? `${title.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : title;
}

function adrId(record) {
  const name = record.split("/").at(-1).replace(/\.md$/, "");
  return /^\d{4}/.exec(name)?.[0] || name;
}

/**
 * The knowledge records of a closed change, derived from the disk with their
 * provenance: one per decision of change.md, one per declared impact that
 * departs from its reference (amends, supersedes or contradicts) and one per
 * new ADR. An impact that conforms stays in state.yaml only. Each names the stable topic under which a
 * memory keeps it, so saving it again updates the same entry.
 *
 * @param {{state: object, livingDoc: string|null, destination: string, adrTitles?: Map<string, string>}} input
 */
function knowledgeRecords({ state, livingDoc, destination, adrTitles = new Map() }) {
  const base = { change: state.change, date: state.closed_at.slice(0, 10) };
  const records = decisionBullets(livingDoc).map((bullet, index) => ({
    kind: "dc",
    topic: `knowledge/dc/${state.change}/${index + 1}`,
    title: decisionTitle(bullet),
    summary: bullet,
    source: `${destination}/${LIVING_DOC_FILE}`,
    ...base,
  }));
  for (const entry of state.impacts || []) {
    if (!GATED_IMPACTS.includes(entry.impact)) continue;
    const label = entry.kind === "adr" ? "ADR" : "quality scenario";
    records.push({
      kind: "impact",
      topic: `knowledge/impact/${state.change}/${entry.kind}-${entry.id}`,
      title: `${entry.impact} ${label} ${entry.id}`,
      summary: entry.reason,
      source: `${destination}/${STATE_FILE}`,
      ...base,
    });
    if (entry.record) {
      records.push({
        kind: "adr",
        topic: `knowledge/adr/${adrId(entry.record)}`,
        title: adrTitles.get(entry.record) || adrId(entry.record),
        summary: `${entry.impact} ADR ${entry.id}: ${entry.reason}`,
        source: entry.record,
        ...base,
      });
    }
  }
  return records;
}

module.exports = {
  archiveChange,
  archiveName,
  checksCover,
  closeChange,
  knowledgeRecords,
  livingDocStatus,
  renderEvidence,
  requireResumable,
  staleEvidence,
};
