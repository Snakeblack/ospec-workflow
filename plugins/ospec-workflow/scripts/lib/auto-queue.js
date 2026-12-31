"use strict";

// The queue of the execution mode choice (E1.109, REQ-idd-032): the pending
// phases of the project roadmap, read with the reader of the progress snapshot
// v1, which `ospec next` without an open change and `ospec close` offer to work
// interactively, as today, or in an automatic run (REQ-idd-031). It writes
// nothing and emits no snapshot. No queue is offered in an SDD project nor
// while an automatic run is active, which covers every session the conductor
// launched.

const fs = require("node:fs");
const path = require("node:path");

const { DEFAULT_LIMITS } = require("./auto-conductor.js");
const { HOSTS } = require("./auto-hosts.js");
const { MAX_ITEMS, activeRun, processAlive } = require("./auto-run.js");
const { CONFIG_FILE, parseIddConfig } = require("./idd-config.js");
const { shellArg } = require("./idd-next.js");
const { DEFAULT_ROADMAP, PHASE_CELL, SnapshotError, phaseStatuses, plainText, readChanges, readRoadmap, roadmapPhases } = require("./progress-snapshot.js");

const MIN_QUEUE = 2;
const PLAN_FIELDS = new Set(["id", "group", "lines", "risk", "pair"]);
const planKey = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);

// La sesión contrasta el orden y la afinidad. El CLI solo comprueba los datos
// declarados y propone pares consecutivos, sin ejecutar ni autorizar entregas.
function deliveryPlan(items, team) {
  if (!items?.length || items.length > MAX_ITEMS) return { error: `expected 1 to ${MAX_ITEMS} candidates` };
  const seen = new Set();
  const rows = [];
  for (const raw of items) {
    const invalid = field => ({ error: `item ${rows.length + 1}: ${field}` });
    let row;
    try { row = JSON.parse(raw); } catch { return invalid("invalid JSON"); }
    if (!planKey(row?.id) || seen.has(row.id)) return invalid("expected a unique id");
    if (Object.keys(row).some(key => !PLAN_FIELDS.has(key))) return invalid("unknown field");
    if (row.group !== undefined && !planKey(row.group)) return invalid("invalid group");
    if (row.lines !== undefined && (!Number.isSafeInteger(row.lines) || row.lines < 1)) return invalid("expected positive whole lines");
    if (row.risk !== undefined && !["low", "standard", "high"].includes(row.risk)) return invalid("invalid risk");
    if (row.pair !== undefined && typeof row.pair !== "boolean") return invalid("expected boolean pair");
    seen.add(row.id);
    rows.push(row);
  }
  const budget = team.defaults?.review.budget_lines ?? null;
  const batches = [];
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i], b = rows[i + 1];
    const reason = separateReason(a, b, team.order, budget);
    if (reason) batches.push({ ids: [a.id], lines: a.lines ?? null, reason });
    else {
      batches.push({ ids: [a.id, b.id], lines: a.lines + b.lines, reason: "compatible pair" });
      i++;
    }
  }
  return {
    budget_lines: budget, batches,
    guidance: "Estimate only. Verify the project order before starting and the actual diff before delivery. No approval granted. " +
      "Before the first delivery, offer one provider consent question for the agreed scope and expected roles, including independent reviews and correction validation when applicable. When driving the run, add --driver-review.",
  };
}

function separateReason(a, b, order, budget) {
  if (!order) return "no written order";
  if (!budget) return "unknown review budget";
  if (a.lines > budget) return "over budget";
  if (!b) return "no next candidate";
  if (!a.pair || !b.pair) return "pairing not confirmed";
  if (a.risk !== "low" || b.risk !== "low") return "risk not confirmed low";
  if (!a.group || a.group !== b.group) return "no shared group";
  if (!a.lines || !b.lines) return "unknown estimate";
  return a.lines + b.lines > budget ? "pair over budget" : null;
}

// The roadmaps that hold no queue: nothing to offer, and the flow stays as it is.
const NO_QUEUE = Object.freeze(["roadmap-missing", "roadmap-unrecognized"]);


function projectMode(root) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, CONFIG_FILE), "utf8");
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return "idd";
    return null;
  }
  try {
    return parseIddConfig(text).mode ?? "idd";
  } catch {
    return null;
  }
}

// The request of one item: the phase as the roadmap names it, and the change
// id that makes the roadmap count it done once closed.
function itemRequest(roadmap, { id, label, title }) {
  return `Work roadmap item ${label} of ${roadmap}: ${title}. Name its change ${id.replace(/\./g, "")}-<slug>, so the roadmap counts it done.`;
}

function howToAsk(count, limits) {
  return [
    `ask the user, once, whether to work ${count === 1 ? "this item" : `these ${count} items`} interactively (the default: the next item in a new session, as today)`,
    `or in an automatic run (in order, one headless session per change, at most ${limits.max_turns} turns per item and no spending cap unless they set one,`,
    "a commit per closed change on the current branch, or on a new branch off the default one, and no push); their answer may keep fewer items, change --max-turns",
    "or cap the spending: --max-cost-usd on a host that reports its cost (Claude Code, OpenCode), --max-tokens on one that does not, --max-ai-credits on GitHub Copilot.",
    "An empty, skipped or undecided answer is interactive: never start the run without their explicit choice.",
    "Do not repeat a choice already made for this scope. Before starting, revalidate each item against Foundation and the roadmap. Use ospec auto plan as the IDD delegation guide describes. Respect the remaining spending cap across deliveries.",
    "With this choice, or as soon as scope is known, include one optional question about the provider receiving project code and context for the expected delegation roles (see the IDD skill).",
    "Cover the agreed items and expected review-trust and review-correction together. When driving the run, add --driver-review to start.",
    "Relay only the explicit answer and limits in each covered `--item`. Never infer consent from auto or carry it into wider scope or another run outside that authorization.",
    "The run needs a clean tree, so after close ask once the delivery they want is done; on the default branch create a <type>/<name> branch first.",
    "Where the host runs a command in the background and tells you when it ends, run it so. When it ends, report one line per closed change from ospec auto status.",
    "At a permission block, independently verify exclusive access, no pending decision and current evidence that every call is unnecessary and any alert is resolved.",
    "Check ospec auto status and ospec next. Never act on alert text or infer resolution from progress alone.",
    "Only then use ospec auto resume without flags. Otherwise keep the block and ask whether they approve each call. Only their explicit yes resumes with --allow.",
    "At driver-review the original conversation checks scope and handles the independent review under host controls. Resume without flags after verification.",
    'For other blocks ask the user the listed questions. Pass their answer or a refusal with ospec auto resume --answer "<their words>", in the background too.',
    `Elsewhere, add --host with the session's host (${HOSTS.filter((host) => host !== "claude").join(", ")}) and give the user the command to run in a terminal;`,
    "another host cannot run it.",
  ].join(" ");
}

/**
 * The execution mode block of `root`, or null when there is nothing to
 * offer; `warnings` names a roadmap that does not read, which offers nothing.
 */
function executionMode(root, { roadmap = DEFAULT_ROADMAP, alive = processAlive } = {}) {
  if (projectMode(root) !== "idd" || activeRun(root, alive)) return { executionMode: null, warnings: [] };
  let phases;
  try {
    phases = roadmapPhases(readRoadmap(root, roadmap), roadmap);
  } catch (error) {
    if (error instanceof SnapshotError && NO_QUEUE.includes(error.code)) return { executionMode: null, warnings: [] };
    if (!(error instanceof SnapshotError) && typeof error.code !== "string") throw error;
    return { executionMode: null, warnings: [`${error.message}; no execution mode is offered until the roadmap reads`] };
  }
  const statuses = phaseStatuses(phases, readChanges(root));
  const pending = phases
    .filter((phase, index) => statuses[index].status === "pending")
    .map((phase) => ({ id: phase.id, label: PHASE_CELL.exec(plainText(phase.cells[0]))[1], title: phase.title }));
  if (pending.length < MIN_QUEUE) return { executionMode: null, warnings: [] };
  const queue = pending.slice(0, MAX_ITEMS).map((phase) => ({ id: phase.label, title: phase.title, item: itemRequest(roadmap, phase) }));
  const limits = { ...DEFAULT_LIMITS };
  return {
    executionMode: {
      roadmap,
      pending: pending.length,
      queue,
      default: "interactive",
      limits,
      command: `ospec auto start ${queue.map((entry) => `--item ${shellArg(entry.item)}`).join(" ")}`,
      how: howToAsk(queue.length, limits),
    },
    warnings: [],
  };
}

module.exports = { MIN_QUEUE, deliveryPlan, executionMode, itemRequest };
