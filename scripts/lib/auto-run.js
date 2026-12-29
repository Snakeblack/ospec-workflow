"use strict";

// The record of an automatic run (E1.108, REQ-idd-031): what `ospec auto`
// keeps in .ospec/auto/<run>/run.json, local and unversioned like the rest of
// .ospec/. The conductor writes it after every step, atomically, so `status`,
// `stop` and `resume` read the last step it took. A delegated answer is
// recorded only while its run is registered here as running (REQ-idd-030).

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const { renameRetryDelay, writeFileAtomic } = require("./atomic-write.js");
const { REQUESTS_FILE, SESSION_ENV } = require("./auto-permission.js");
const { isAutoRunId } = require("./idd-contract.js");
const { mkdirOspec } = require("./ospec-gitignore.js");

const AUTO_ROOT = ".ospec/auto";
const RUN_FILE = "run.json";
const STOP_FILE = "stop";
// The alert of the session in its turn (ospec auto alert).
const ALERT_FILE = "alert.json";
const RUN_SCHEMA = "ospec-auto-run/v1";
const RUN_STATUSES = Object.freeze(["running", "blocked", "paused", "stopped", "failed", "done"]);
// Only one run per repository is active: running, or waiting for the user.
const ACTIVE_STATUSES = Object.freeze(["running", "blocked", "paused"]);
const ITEM_STATUSES = Object.freeze(["pending", "running", "closed"]);
// What a run counts as spent: the cost its host reports, the tokens or the AI credits.
const SPEND = Object.freeze(["cost", "tokens", "credits"]);
// The time limits of a turn that ospec auto start was given, in minutes.
const TURN_LIMITS = Object.freeze(["turn_idle_minutes", "turn_max_minutes"]);
const MAX_ITEMS = 20;

class AutoError extends Error {
  constructor(code, message, how) {
    super(message);
    this.name = "AutoError";
    this.code = code;
    if (how) this.how = how;
  }
}

function autoDir(root) {
  return path.join(root, ...AUTO_ROOT.split("/"));
}

function runDir(root, id) {
  return path.join(autoDir(root), id);
}

function runFile(root, id) {
  return path.join(runDir(root, id), RUN_FILE);
}

function closeFile(root, run) {
  return path.join(runDir(root, run.id), `close-${run.current}.json`);
}

async function saveCloseTree(root, run, archive, parent, tree) {
  await writeFileAtomic(closeFile(root, run), JSON.stringify({ run: run.id, item: run.current, archive, parent, tree }));
}

function readCloseTree(root, run, archive, parent) {
  try {
    const file = closeFile(root, run);
    if (!fs.lstatSync(file).isFile()) return null;
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved.run === run.id && saved.item === run.current && saved.archive === archive && saved.parent === parent) return saved.tree;
  } catch {
    // Sin la identidad del cierre no se puede reconstruir a partir del disco.
  }
  return null;
}

/** The id of a run started at `date`, in UTC: auto-<YYYYMMDD>-<HHMMSS>. */
function newRunId(date) {
  const iso = date.toISOString();
  return `auto-${iso.slice(0, 10).replace(/-/g, "")}-${iso.slice(11, 19).replace(/:/g, "")}`;
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// Every rule a run record keeps; the first broken one, or null.
function runProblem(run, id) {
  if (!isObject(run)) return "it is not a JSON object";
  if (run.driver_review !== undefined && typeof run.driver_review !== "boolean") return "invalid driver_review flag";
  if (run.schema !== RUN_SCHEMA) return `its schema is ${JSON.stringify(run.schema)}, not ${RUN_SCHEMA}`;
  if (run.id !== id) return `it names the run ${JSON.stringify(run.id)}`;
  if (!RUN_STATUSES.includes(run.status)) return `its status ${JSON.stringify(run.status)} is none of ${RUN_STATUSES.join(", ")}`;
  // Absent in a run from before E1.110, which counts its cost.
  if (run.spend !== undefined && !SPEND.includes(run.spend)) return `its spend ${JSON.stringify(run.spend)} is none of ${SPEND.join(", ")}`;
  // Absent in a run that takes its host's time limits of a turn.
  const limit = TURN_LIMITS.find((key) => run[key] !== undefined && (!Number.isSafeInteger(run[key]) || run[key] < 1));
  if (limit) return `its ${limit} ${JSON.stringify(run[limit])} is not a whole number of minutes from 1`;
  if (!Array.isArray(run.items) || run.items.length === 0 || run.items.length > MAX_ITEMS) return `it holds no list of 1 to ${MAX_ITEMS} items`;
  const item = run.items.findIndex((entry) => !isObject(entry) || typeof entry.text !== "string" || !ITEM_STATUSES.includes(entry.status));
  if (item !== -1) return `item ${item + 1} has no text or a status other than ${ITEM_STATUSES.join(", ")}`;
  if (!Number.isSafeInteger(run.current) || run.current < 0 || run.current > run.items.length) return "its current item is out of range";
  return null;
}

/** The run `id`; refused when it does not exist or its record is unreadable. */
function readRun(root, id) {
  if (!isAutoRunId(id)) throw new AutoError("no-run", `no automatic run ${JSON.stringify(id)}: a run id is kebab-case, as ospec auto status lists it`);
  let text;
  try {
    text = fs.readFileSync(runFile(root, id), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") throw new AutoError("no-run", `no automatic run ${id} in ${AUTO_ROOT}`);
    throw error;
  }
  let run;
  try {
    run = JSON.parse(text);
  } catch {
    run = undefined;
  }
  const problem = runProblem(run, id);
  if (problem) {
    throw new AutoError("run-invalid", `${AUTO_ROOT}/${id}/${RUN_FILE} is not a run record ospec can read: ${problem}`, `nothing was changed; remove ${AUTO_ROOT}/${id} to forget this run`);
  }
  return run;
}

async function writeRun(root, run) {
  mkdirOspec(runDir(root, run.id));
  await writeFileAtomic(runFile(root, run.id), `${JSON.stringify(run, null, 2)}\n`);
}

/** The ids of the runs of `root`, oldest first. */
function listRunIds(root) {
  let entries;
  try {
    entries = fs.readdirSync(autoDir(root), { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return [];
    throw error;
  }
  return entries.filter((entry) => entry.isDirectory() && isAutoRunId(entry.name) && fs.existsSync(runFile(root, entry.name))).map((entry) => entry.name).sort();
}

function processAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** A run marked running whose conductor process is gone: it crashed or was killed. */
function isStale(run, alive = processAlive) {
  return run.status === "running" && !alive(run.pid);
}

/** The active run of `root` (running with a live conductor, blocked or paused), or null. */
function activeRun(root, alive = processAlive) {
  for (const id of listRunIds(root).reverse()) {
    let run;
    try {
      run = readRun(root, id);
    } catch {
      continue;
    }
    if (ACTIVE_STATUSES.includes(run.status) && !isStale(run, alive)) return run;
  }
  return null;
}

/** The run `id`, or the latest one when no id is given. */
function selectRun(root, id) {
  if (id !== undefined) return readRun(root, id);
  const ids = listRunIds(root);
  if (ids.length === 0) throw new AutoError("no-run", `no automatic run in ${AUTO_ROOT}`, "start one with ospec auto start --item \"<request>\"");
  return readRun(root, ids.at(-1));
}

/**
 * Whether `id` names a run registered as running in `root` with its conductor
 * alive, the condition of a delegated answer (REQ-idd-030).
 */
function runIsRunning(root, id, alive = processAlive) {
  try {
    const run = readRun(root, id);
    return run.status === "running" && !isStale(run, alive);
  } catch {
    return false;
  }
}

function stopPath(root, id) {
  return path.join(runDir(root, id), STOP_FILE);
}

function checkStopTarget(target) {
  const existing = fs.lstatSync(target, { throwIfNoEntry: false });
  if (existing?.isSymbolicLink()) {
    const error = new Error(`the stop request path is a symbolic link: ${target}`);
    error.code = "ELOOP";
    throw error;
  }
  if (existing && !existing.isFile()) {
    const error = new Error(`the stop request path is not a regular file: ${target}`);
    error.code = existing.isDirectory() ? "EISDIR" : "EINVAL";
    throw error;
  }
}

function publishStop(temp, target) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return fs.renameSync(temp, target);
    } catch (error) {
      if (process.platform !== "win32") throw error;
      const delay = renameRetryDelay(error, attempt);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
      checkStopTarget(target);
    }
  }
}

function requestStop(root, id) {
  const target = stopPath(root, id);
  checkStopTarget(target);
  mkdirOspec(runDir(root, id));
  const temp = `${target}.${process.pid}-${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, `${new Date().toISOString()}\n`, { flag: "wx" });
    publishStop(temp, target);
  } catch (error) {
    try { fs.rmSync(temp, { force: true }); } catch { /* Keep the original error. */ }
    throw error;
  }
}

function stopRequested(root, id) {
  return fs.existsSync(stopPath(root, id));
}

function clearStop(root, id) {
  fs.rmSync(stopPath(root, id), { force: true });
}

/**
 * The lines of the run's permission requests (E1.111) that name a call: its
 * tool, its input and the reason given. The session can write that file too,
 * so the conductor checks each one with ospec's guard before it shows it.
 */
function permissionRequests(root, id) {
  const file = path.join(runDir(root, id), REQUESTS_FILE);
  let text;
  try {
    // Only a regular file: the session could leave a FIFO there, and reading
    // it would never return.
    if (!fs.lstatSync(file).isFile()) return [];
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const requests = [];
  for (const line of text.split(/\r?\n/)) {
    let request;
    try {
      request = JSON.parse(line);
    } catch {
      continue;
    }
    if (isObject(request) && typeof request.tool === "string" && isObject(request.input)) requests.push({ tool: request.tool, input: request.input });
  }
  return requests;
}

function clearPermissionRequests(root, id) {
  fs.rmSync(path.join(runDir(root, id), REQUESTS_FILE), { force: true });
}

/**
 * Records the alert of a session of the run in progress whose directory
 * `sessionDir` names (SESSION_ENV): a problem of the task or the environment
 * it cannot solve. Each alert replaces the one before; the conductor reads it
 * when the turn ends. Refused, writing nothing, outside such a session.
 */
async function recordAlert(sessionDir, reason, { alive = processAlive, now = new Date() } = {}) {
  const dir = typeof sessionDir === "string" && sessionDir !== "" ? path.resolve(sessionDir) : null;
  const id = dir ? path.basename(dir) : null;
  const root = dir ? path.resolve(dir, "..", "..", "..") : null;
  if (!dir || runDir(root, id) !== dir || !runIsRunning(root, id, alive)) {
    throw new AutoError("not-in-run", dir ? `${SESSION_ENV} names no automatic run in progress: ${dir}` : `${SESSION_ENV} is not set: ospec auto alert works only in a session of an automatic run`);
  }
  // Replaced by rename, so a link or FIFO left there is never written through.
  await writeFileAtomic(path.join(dir, ALERT_FILE), `${JSON.stringify({ reason, at: now.toISOString() })}\n`);
  return { id, reason };
}

/** The reason of the alert the session left in the run, or null; the alert is cleared either way. */
function takeAlert(root, id) {
  const file = path.join(runDir(root, id), ALERT_FILE);
  let reason = null;
  try {
    // Only a regular file, as the permission requests.
    if (fs.lstatSync(file).isFile()) {
      const alert = JSON.parse(fs.readFileSync(file, "utf8"));
      if (isObject(alert) && typeof alert.reason === "string" && alert.reason.trim() !== "") reason = alert.reason;
    }
  } catch {
    reason = null;
  }
  clearAlert(root, id);
  return reason;
}

function clearAlert(root, id) {
  fs.rmSync(path.join(runDir(root, id), ALERT_FILE), { recursive: true, force: true });
}

module.exports = {
  ACTIVE_STATUSES,
  AUTO_ROOT,
  AutoError,
  ALERT_FILE,
  ITEM_STATUSES,
  MAX_ITEMS,
  RUN_SCHEMA,
  RUN_STATUSES,
  activeRun,
  clearAlert,
  clearPermissionRequests,
  clearStop,
  isStale,
  listRunIds,
  newRunId,
  permissionRequests,
  processAlive,
  readCloseTree,
  readRun,
  recordAlert,
  requestStop,
  runDir,
  runIsRunning,
  saveCloseTree,
  selectRun,
  stopRequested,
  takeAlert,
  writeRun,
};
